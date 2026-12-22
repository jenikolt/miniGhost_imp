// miniGhost · js/core/engine.js
// Низкополигональный рендер + низкое внутреннее разрешение + пиксельный пост-шейдер.
// Один рендер сцены в маленький RenderTarget, затем полноэкранный проход:
// цветокоррекция, холодный «призрачный» сдвиг, дизеринг, постеризация, зерно и виньетка.
import * as THREE from 'three';
import { QUALITY } from './config.js';

const POST_VERT = [
  'varying vec2 vUv;',
  'void main() {',
  '  vUv = uv;',
  '  gl_Position = vec4(position.xy, 0.0, 1.0);',
  '}',
].join('\n');

const POST_FRAG = [
  'uniform sampler2D tDiffuse;',
  'uniform vec2 uResolution;',
  'uniform float uTime;',
  'uniform float uGhost;',
  'uniform float uFlash;',
  'uniform float uFade;',
  'uniform float uGrain;',
  'uniform float uVignette;',
  'varying vec2 vUv;',
  '',
  '// Быстрый 4x4 Bayer без таблиц и динамических индексов.',
  'float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }',
  'float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }',
  '',
  'vec3 lin2srgb(vec3 c) {',
  '  vec3 lo = c * 12.92;',
  '  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;',
  '  return mix(lo, hi, step(vec3(0.0031308), c));',
  '}',
  '',
  'float hash12(vec2 p) {',
  '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
  '  p3 += dot(p3, p3.yzx + 33.33);',
  '  return fract((p3.x + p3.y) * p3.z);',
  '}',
  '',
  'void main() {',
  '  vec2 uv = vUv;',
  '  vec2 c = uv - 0.5;',
  '  float aspect = uResolution.x / uResolution.y;',
  '  vec2 ca = vec2(c.x * aspect, c.y);',
  '  float edge = smoothstep(0.18, 0.64, length(ca));',
  '  vec3 col;',
  '  if (uGhost > 0.002) {',
  '    float sh = uGhost * (0.0015 + edge * 0.0090);',
  '    col.r = texture2D(tDiffuse, uv + c * sh).r;',
  '    col.g = texture2D(tDiffuse, uv).g;',
  '    col.b = texture2D(tDiffuse, uv - c * sh).b;',
  '  } else {',
  '    col = texture2D(tDiffuse, uv).rgb;',
  '  }',
  '  // Холодное присутствие рядом с призраком: меньше цвета, сильнее края.',
  '  float lum = dot(col, vec3(0.299, 0.587, 0.114));',
  '  col = mix(col, vec3(lum), clamp(0.045 + 0.30 * uGhost, 0.0, 0.55));',
  '  col += vec3(-0.008, 0.018, 0.032) * uGhost;',
  '  col *= 1.0 - edge * 0.16 * uGhost;',
  '  // Тёплый сдвиг: янтарь в светах, синева в тенях.',
  '  col *= vec3(1.035, 1.0, 0.945);',
  '  col += vec3(0.002, 0.005, 0.011);',
  '  // Тёплая вспышка колокола / свечи.',
  '  col += vec3(1.0, 0.80, 0.52) * uFlash;',
  '  // Виньетка.',
  '  float vig = smoothstep(1.22, 0.36, length(ca) * 1.16);',
  '  col *= mix(1.0 - 0.42 * uVignette, 1.0, vig);',
  '  vec3 srgb = lin2srgb(clamp(col, 0.0, 1.0));',
  '  // Постеризация с упорядоченным дизерингом: 27 ступеней на канал.',
  '  const float LEVELS = 27.0;',
  '  float d = bayer4(gl_FragCoord.xy);',
  '  srgb = floor(srgb * LEVELS + d) / LEVELS;',
  '  // Плёночное зерно, обновляется 12 раз в секунду.',
  '  float n = hash12(gl_FragCoord.xy + floor(uTime * 12.0) * vec2(13.0, 29.0));',
  '  srgb += (n - 0.5) * 0.032 * uGrain;',
  '  // Затемнение при переходах.',
  '  srgb *= (1.0 - clamp(uFade, 0.0, 1.0));',
  '  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);',
  '}',
].join('\n');

export class PixelEngine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.mode = opts.quality || 'auto';
    this.autoSteps = [QUALITY.auto.max || 270, 216, QUALITY.auto.min || 180];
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
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x060a0d, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false;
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
    this.rt = new THREE.WebGLRenderTarget(480, 270, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    this.rt.texture.colorSpace = THREE.NoColorSpace;
    this.rt.texture.generateMipmaps = false;
    this.rt.texture.minFilter = THREE.NearestFilter;
    this.rt.texture.magFilter = THREE.NearestFilter;

    this.uniforms = {
      tDiffuse: { value: this.rt.texture },
      uResolution: { value: new THREE.Vector2(480, 270) },
      uTime: { value: 0 },
      uGhost: { value: 0 },
      uFlash: { value: 0 },
      uFade: { value: 0 },
      uGrain: { value: 1 },
      uVignette: { value: 1 },
    };
    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    quad.frustumCulled = false;
    this.postScene.add(quad);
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
    const h = this._targetHeight();
    const w = Math.max(160, Math.round((h * this.aspect) / 2) * 2);
    if (w === this.width && h === this.height) return false;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.rt.setSize(w, h);
    this.uniforms.uResolution.value.set(w, h);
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

    r.info.reset();
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, camera);
    const sceneCalls = r.info.render.calls;
    const sceneTris = r.info.render.triangles;
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCamera);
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
    if (this.rt) this.rt.dispose();
    if (this.postMaterial) this.postMaterial.dispose();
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
