// miniGhost · js/core/engine.js
// Рендер сцены в маленький HDR-буфер (MSAA внутри «крупного» пикселя, карты теней),
// затем проходы из post.js: SSAO, свечение, цветокоррекция с дизерингом и ровный вывод.
import * as THREE from 'three';
import { QUALITY } from './config.js';
import { PostChain } from './post.js';

export class PixelEngine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.mode = opts.quality || 'auto';
    this.autoSteps = [QUALITY.auto.max, 300, QUALITY.auto.min];
    this.autoIndex = 0;
    this.width = 0;
    this.height = 0;
    this.aspect = 16 / 9;
    this.time = 0;
    this.ready = false;
    this.contextLost = false;
    this.onQualityChange = opts.onQualityChange || null;
    this.onContextLost = opts.onContextLost || null;

    // Визуальные параметры пост-прохода. Их можно менять каждый кадр.
    this.ghost = 0;
    this.flash = 0;
    this.fade = 0;
    this.grain = 1.0;
    this.vignette = 1.0;
    this.dawn = 0;
    this.shadows = opts.shadows !== false;

    // Статистика.
    this.emaMs = 16.7;
    this.fps = 60;
    this.frameCount = 0;
    this.badFrames = 0;
    this.fpsCap = 60;
    this.stats = { calls: 0, triangles: 0, width: 0, height: 0 };
  }

  init() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer = renderer;
    // Проверка журнала каждой программы заставляет драйвер собирать шейдеры строго по одной.
    // Сломанный шейдер всё равно виден в консоли как ошибка WebGL — её ловит QA.
    renderer.debug.checkShaderErrors = !!window.__MINIGHOST_SHADER_LOG__;
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x060a0d, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = this.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;

    const gl = renderer.getContext();
    this.glInfo = {
      webgl2: (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext),
      renderer: 'unknown',
    };
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.glInfo.renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).slice(0, 120) : 'WebGL';
    } catch (e) { /* нет расширения — не страшно */ }

    this._setupPost();
    this.resize();
    this.ready = true;

    this._onLost = (event) => {
      event.preventDefault();
      this.contextLost = true;
      if (this.onContextLost) this.onContextLost(true);
    };
    this._onRestored = () => {
      this.contextLost = false;
      if (this.onContextLost) this.onContextLost(false);
    };
    this.canvas.addEventListener('webglcontextlost', this._onLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onRestored, false);
    return this;
  }

  _setupPost() {
    this.post = new PostChain({ samples: 4 });
    this.rt = this.post.sceneRT;
    this.uniforms = this.post.uniforms;
  }

  // Высота внутреннего буфера для текущего режима качества.
  _targetHeight() {
    if (this.mode === 'auto') return this.autoSteps[this.autoIndex];
    return (QUALITY[this.mode] || QUALITY.medium).height;
  }

  setQuality(mode, opts = {}) {
    if (!QUALITY[mode]) mode = 'auto';
    const changed = this.mode !== mode;
    this.mode = mode;
    this.autoIndex = 0;
    this.badFrames = 0;
    const changedSize = this.resize();
    if ((changed || changedSize) && !opts.silent && this.onQualityChange) {
      this.onQualityChange({ mode: this.mode, height: this.height, width: this.width });
    }
    return this.getInfo();
  }

  resize() {
    if (!this.renderer) return false;
    const cssW = Math.max(1, window.innerWidth || 1280);
    const cssH = Math.max(1, window.innerHeight || 720);
    this.aspect = cssW / cssH;
    // Качество задаёт короткую сторону кадра, иначе в портрете остаётся ~160 пикселей по ширине.
    const q = this._targetHeight();
    const h = this.aspect >= 1 ? q : Math.round(Math.min(q / this.aspect, q * 2.2) / 2) * 2;
    const w = Math.max(160, Math.round((h * this.aspect) / 2) * 2);
    // Канвас — в физических пикселях экрана (не больше 2560 по ширине): крупные пиксели рисует blit.
    const k = Math.min(window.devicePixelRatio || 1, 2560 / cssW, 2);
    const outW = Math.max(w, Math.round(cssW * k)), outH = Math.max(h, Math.round(cssH * k));
    if (outW !== this.outW || outH !== this.outH) {
      this.outW = outW; this.outH = outH;
      this.renderer.setSize(outW, outH, false);
    }
    if (w === this.width && h === this.height) return false;
    this.width = w;
    this.height = h;
    this.post.setSize(w, h);
    this.stats.width = w;
    this.stats.height = h;
    return true;
  }

  // Учитываем реальные интервалы rAF; при просадках auto-режим опускает разрешение.
  recordFrame(frameSeconds) {
    if (!(frameSeconds > 0) || frameSeconds > 0.25) return;
    const ms = frameSeconds * 1000;
    this.emaMs = this.emaMs * 0.92 + ms * 0.08;
    this.fps = 1000 / Math.max(this.emaMs, 0.01);
    this.frameCount += 1;
    if (this.mode !== 'auto') return;
    if (this.frameCount < 20) return; // не реагируем на прогрев/загрузку

    if (this.emaMs > 27.0) {
      this.badFrames += 1;
      if (this.badFrames >= 24 && this.autoIndex < this.autoSteps.length - 1) {
        this.autoIndex += 1;
        this.badFrames = 0;
        this.resize();
        if (this.onQualityChange) {
          this.onQualityChange({ mode: this.mode, height: this.height, width: this.width, auto: true });
        }
      }
    } else if (this.emaMs < 22.0) {
      this.badFrames = Math.max(0, this.badFrames - 2);
    }
  }

  render(scene, camera, time) {
    if (!this.ready || !this.renderer || this.contextLost) return;
    const r = this.renderer;
    this.uniforms.uTime.value = time;
    this.uniforms.uGhost.value = THREE.MathUtils.clamp(this.ghost, 0, 1);
    this.uniforms.uFlash.value = THREE.MathUtils.clamp(this.flash, 0, 1);
    this.uniforms.uFade.value = THREE.MathUtils.clamp(this.fade, 0, 1);
    this.uniforms.uGrain.value = this.grain;
    this.uniforms.uVignette.value = this.vignette;
    this.uniforms.uDawn.value = this.dawn;

    r.info.reset();
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, camera);
    const sceneCalls = r.info.render.calls;
    const sceneTris = r.info.render.triangles;
    this.post.run(r, camera);
    this.stats.calls = sceneCalls;
    this.stats.triangles = sceneTris;
  }

  getInfo() {
    return {
      mode: this.mode,
      qualityLabel: this.mode === 'auto' ? 'Авто' : QUALITY[this.mode].label,
      width: this.width,
      height: this.height,
      calls: this.stats.calls,
      triangles: this.stats.triangles,
      fps: Math.round(this.fps),
      frameMs: Math.round(this.emaMs * 10) / 10,
      autoIndex: this.autoIndex,
      gl: this.glInfo,
    };
  }

  dispose() {
    if (this.canvas) {
      if (this._onLost) this.canvas.removeEventListener('webglcontextlost', this._onLost);
      if (this._onRestored) this.canvas.removeEventListener('webglcontextrestored', this._onRestored);
    }
    if (this.post) this.post.dispose();
    if (this.renderer) this.renderer.dispose();
    this.ready = false;
  }
}

// Проверка доступности WebGL до создания игры — чтобы показать понятную ошибку.
export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}
