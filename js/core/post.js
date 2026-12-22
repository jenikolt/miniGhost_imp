// miniGhost · js/core/post.js
// Шейдеры и проходы пост-обработки: SSAO, мягкое свечение (bloom), пиксельная
// цветокоррекция с дизерингом и финальный вывод с ровными пикселями при любом масштабе.
import * as THREE from 'three';

const VERT = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Затенение в углах: 10 выборок по спирали, поворот задаётся матрицей 4×4, поэтому
// последующее усреднение 4×4 убирает рисунок без отдельного широкого размытия.
const AO_FRAG = `
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform vec2 uNearFar;
uniform vec2 uProj; // 1/proj[0][0], 1/proj[1][1]
uniform float uRadius;
varying vec2 vUv;
float viewZ(vec2 uv) {
  float d = texture2DLodEXT(tDepth, uv, 0.0).x;
  float n = uNearFar.x, f = uNearFar.y;
  return (n * f) / (f - d * (f - n));
}
vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * uProj * z, -z); }
void main() {
  vec3 p = viewPos(vUv);
  if (-p.z > 24.0) { gl_FragColor = vec4(1.0); return; }
  vec2 t = 1.0 / uRes;
  // Нормаль по меньшей из двух соседних разностей: без ореолов на краях предметов.
  vec3 r = viewPos(vUv + vec2(t.x, 0.0)) - p, l = p - viewPos(vUv - vec2(t.x, 0.0));
  vec3 u = viewPos(vUv + vec2(0.0, t.y)) - p, b = p - viewPos(vUv - vec2(0.0, t.y));
  vec3 dx = abs(r.z) < abs(l.z) ? r : l;
  vec3 dy = abs(u.z) < abs(b.z) ? u : b;
  vec3 n = normalize(cross(dx, dy));
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float a0 = (cell.x * 4.0 + cell.y) * 0.3927 + mod(cell.x + cell.y * 2.0, 4.0) * 1.7;
  float rad = uRadius / (-p.z);
  float occ = 0.0;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + 0.6) / 10.0;
    float a = a0 + float(i) * 2.399963;
    vec2 off = vec2(cos(a), sin(a)) * rad * k / uProj * 0.5;
    vec3 q = viewPos(vUv + off) - p;
    float d2 = dot(q, q);
    float fall = max(0.0, 1.0 - d2 / (uRadius * uRadius * 1.6));
    occ += max(0.0, dot(n, q) / sqrt(d2 + 1e-4) - 0.12) * fall;
  }
  float ao = clamp(1.0 - occ * 0.24, 0.0, 1.0);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(12.0, 24.0, -p.z)));
}
`;

const BRIGHT_FRAG = `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 b(vec2 o) {
  vec3 c = min(texture2D(tDiffuse, vUv + o * uTexel).rgb, vec3(3.0));
  float l = max(c.r, max(c.g, c.b));
  return c * smoothstep(0.42, 1.05, l);
}
void main() {
  gl_FragColor = vec4((b(vec2(-1.0,-1.0)) + b(vec2(1.0,-1.0)) + b(vec2(-1.0,1.0)) + b(vec2(1.0,1.0))) * 0.25, 1.0);
}
`;

const BLUR_FRAG = `
uniform sampler2D tDiffuse;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb * 0.204;
  c += (texture2D(tDiffuse, vUv + uDir * 1.41).rgb + texture2D(tDiffuse, vUv - uDir * 1.41).rgb) * 0.304;
  c += (texture2D(tDiffuse, vUv + uDir * 3.3).rgb + texture2D(tDiffuse, vUv - uDir * 3.3).rgb) * 0.094;
  gl_FragColor = vec4(c, 1.0);
}
`;

const GRADE_FRAG = `
uniform sampler2D tDiffuse;
uniform sampler2D tAO;
uniform sampler2D tBloom;
uniform vec2 uResolution;
uniform float uTime, uGhost, uFlash, uFade, uGrain, uVignette, uDawn, uAO, uBloom;
varying vec2 vUv;
float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
vec3 lin2srgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Мягкое «плечо» вместо обрезки: огонь и окна сохраняют цвет.
vec3 shoulder(vec3 c) { vec3 x = max(c - 0.6, 0.0); return min(c, vec3(0.6)) + 0.4 * (1.0 - exp(-x / 0.4)); }
void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float aspect = uResolution.x / uResolution.y;
  vec2 ca = vec2(c.x * aspect, c.y);
  float edge = smoothstep(0.18, 0.64, length(ca));
  vec3 col = texture2D(tDiffuse, uv).rgb;
  if (uGhost > 0.002) {
    float sh = uGhost * (0.0008 + edge * 0.0060);
    col.r = texture2D(tDiffuse, uv + c * sh).r;
    col.b = texture2D(tDiffuse, uv - c * sh).b;
  }
  if (uAO > 0.0) {
    vec2 t = 1.0 / uResolution;
    float ao = 0.0;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) ao += texture2D(tAO, uv + (vec2(float(x), float(y)) * 2.0 - 1.0) * t).r;
    ao = mix(1.0, ao * 0.25, uAO);
    // Яркие источники не темнеют; тень в углу слегка холоднее.
    float l = max(col.r, max(col.g, col.b));
    ao = mix(ao, 1.0, smoothstep(0.45, 1.1, l));
    col *= mix(vec3(ao * 0.94, ao * 0.97, ao), vec3(1.0), ao);
  }
  col += texture2D(tBloom, uv).rgb * uBloom;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(lum), clamp(0.02 + 0.26 * uGhost, 0.0, 0.5));
  col += vec3(-0.006, 0.010, 0.018) * uGhost;
  col *= 1.0 - edge * 0.16 * uGhost;
  col *= mix(vec3(1.035, 1.0, 0.955), vec3(1.12, 1.02, 0.90), uDawn);
  col += mix(vec3(0.0016, 0.0036, 0.0072), vec3(0.012, 0.007, 0.004), uDawn);
  col += vec3(1.0, 0.80, 0.52) * uFlash;
  float vig = smoothstep(1.24, 0.36, length(ca) * 1.12);
  col *= mix(1.0 - 0.40 * uVignette, 1.0, vig);
  vec3 srgb = lin2srgb(shoulder(max(col, 0.0)));
  // 40 ступеней: дизеринг остаётся видимой фактурой, но не «решёткой» поверх кадра.
  const float LEVELS = 40.0;
  srgb = floor(srgb * LEVELS + bayer4(gl_FragCoord.xy)) / LEVELS;
  float n = hash12(gl_FragCoord.xy + floor(uTime * 12.0) * vec2(13.0, 29.0));
  srgb += (n - 0.5) * 0.020 * uGrain;
  srgb *= 1.0 - clamp(uFade, 0.0, 1.0);
  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

// Вывод на экран: внутри пикселя цвет ровный, граница сглажена ровно на один экранный
// пиксель. Поэтому все «крупные» пиксели одинаковой ширины и при дробном масштабе.
const BLIT_FRAG = `
uniform sampler2D tDiffuse;
uniform vec2 uSrc;
varying vec2 vUv;
void main() {
  vec2 px = vUv * uSrc;
  vec2 seam = floor(px + 0.5);
  vec2 w = max(fwidth(px), vec2(1e-5));
  px = seam + clamp((px - seam) / w, -0.5, 0.5);
  gl_FragColor = vec4(texture2D(tDiffuse, px / uSrc).rgb, 1.0);
}
`;

const pass = (frag, uniforms) => new THREE.ShaderMaterial({
  uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false,
});
function target(w, h, linear, type) {
  const f = linear ? THREE.LinearFilter : THREE.NearestFilter;
  const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: f, magFilter: f, type, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  rt.texture.colorSpace = THREE.NoColorSpace;
  return rt;
}

export class PostChain {
  constructor(opts = {}) {
    const HF = THREE.HalfFloatType, U8 = THREE.UnsignedByteType;
    this.sceneRT = new THREE.WebGLRenderTarget(640, 360, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: HF, depthBuffer: true, stencilBuffer: false,
      samples: opts.samples ?? 4,
    });
    this.sceneRT.texture.colorSpace = THREE.NoColorSpace;
    this.sceneRT.depthTexture = new THREE.DepthTexture(640, 360, THREE.UnsignedIntType);
    this.aoRT = target(640, 360, true, U8);
    this.bloomA = target(320, 180, true, HF);
    this.bloomB = target(160, 90, true, HF);
    this.bloomC = target(160, 90, true, HF);
    this.gradeRT = target(640, 360, true, U8);
    this.uniforms = {
      tDiffuse: { value: this.sceneRT.texture }, tAO: { value: this.aoRT.texture }, tBloom: { value: this.bloomB.texture },
      uResolution: { value: new THREE.Vector2(640, 360) },
      uTime: { value: 0 }, uGhost: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 }, uGrain: { value: 1 },
      uVignette: { value: 1 }, uDawn: { value: 0 }, uAO: { value: 0.9 }, uBloom: { value: 0.5 },
    };
    this.ao = pass(AO_FRAG, {
      tDepth: { value: this.sceneRT.depthTexture }, uRes: { value: new THREE.Vector2(640, 360) },
      uNearFar: { value: new THREE.Vector2(0.06, 42) }, uProj: { value: new THREE.Vector2(1, 1) }, uRadius: { value: 0.46 },
    });
    this.bright = pass(BRIGHT_FRAG, { tDiffuse: { value: this.sceneRT.texture }, uTexel: { value: new THREE.Vector2() } });
    this.blur = pass(BLUR_FRAG, { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.grade = pass(GRADE_FRAG, this.uniforms);
    this.blit = pass(BLIT_FRAG, { tDiffuse: { value: this.gradeRT.texture }, uSrc: { value: new THREE.Vector2(640, 360) } });
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.grade);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(w, h) {
    this.sceneRT.setSize(w, h);
    this.aoRT.setSize(w, h); this.gradeRT.setSize(w, h);
    const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), w4 = Math.ceil(w / 4), h4 = Math.ceil(h / 4);
    this.bloomA.setSize(w2, h2); this.bloomB.setSize(w4, h4); this.bloomC.setSize(w4, h4);
    this.uniforms.uResolution.value.set(w, h);
    this.ao.uniforms.uRes.value.set(w, h);
    this.bright.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.blit.uniforms.uSrc.value.set(w, h);
  }

  _draw(r, material, rt) {
    this.quad.material = material;
    r.setRenderTarget(rt);
    r.render(this.scene, this.camera);
  }

  // Сцена уже отрисована в sceneRT. Выполнить все проходы и вывести кадр на канвас.
  run(r, camera) {
    if (this.uniforms.uAO.value > 0) {
      const e = camera.projectionMatrix.elements;
      this.ao.uniforms.uNearFar.value.set(camera.near, camera.far);
      this.ao.uniforms.uProj.value.set(1 / e[0], 1 / e[5]);
      this._draw(r, this.ao, this.aoRT);
    }
    this._draw(r, this.bright, this.bloomA);
    const b = this.blur.uniforms, w = this.bloomB.width, h = this.bloomB.height;
    b.tDiffuse.value = this.bloomA.texture; b.uDir.value.set(1 / w, 0); this._draw(r, this.blur, this.bloomC);
    b.tDiffuse.value = this.bloomC.texture; b.uDir.value.set(0, 1 / h); this._draw(r, this.blur, this.bloomB);
    b.tDiffuse.value = this.bloomB.texture; b.uDir.value.set(2.1 / w, 0); this._draw(r, this.blur, this.bloomC);
    b.tDiffuse.value = this.bloomC.texture; b.uDir.value.set(0, 2.1 / h); this._draw(r, this.blur, this.bloomB);
    this._draw(r, this.grade, this.gradeRT);
    this._draw(r, this.blit, null);
  }

  dispose() {
    for (const rt of [this.sceneRT, this.aoRT, this.bloomA, this.bloomB, this.bloomC, this.gradeRT]) rt.dispose();
    for (const m of [this.ao, this.bright, this.blur, this.grade, this.blit]) m.dispose();
    this.quad.geometry.dispose();
  }
}
