// miniGhost · js/entities/ghost-material.js
// Шейдеры призраков. Три программы на всех персонажей:
//   depth — предварительный проход глубины (colorWrite:false), чтобы сквозь ткань не просвечивали внутренности;
//   body  — ткань: имитация света, френелевая кромка, дымка, растворяющийся подол, «золотой рассвет»;
//   fx    — один меш билбордов: туман у подола со шлейфом, искры, ореолы глаз/фонарей, пятно на полу.
// Все юниформы трёх материалов призрака общие (одни и те же объекты { value }).
import * as THREE from 'three';
import { MAX_BONES, TAU, rgb } from './ghost-kit.js';

const NOISE = `
float gh(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float gn(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

const BODY_VERT = `
invariant gl_Position;
attribute vec3 aCol; attribute vec4 aSkin; attribute vec4 aFx;
uniform mat4 uBones[${MAX_BONES}];
uniform float uTime; uniform vec3 uVel; uniform float uPhase; uniform float uWind;
varying vec3 vCol; varying vec4 vFx; varying vec3 vP; varying vec3 vB; varying vec3 vN; varying vec3 vV;
#include <fog_pars_vertex>
void main(){
  mat4 B = uBones[int(aSkin.x + 0.5)] * (1.0 - aSkin.z) + uBones[int(aSkin.y + 0.5)] * aSkin.z;
  vec4 p = B * vec4(position, 1.0);
  vec3 n = mat3(B) * normal;
  // Колыхание: две бегущие волны вдоль ткани + отставание края от движения.
  float s = aSkin.w; float t = uTime + uPhase;
  if (s > 0.0) {
    float a = sin(position.y * 4.2 - t * 1.9 + position.x * 3.0) + 0.5 * sin(position.y * 7.5 - t * 2.7 + position.z * 5.0);
    float b = cos(position.y * 3.7 - t * 1.6 + position.z * 3.4) + 0.5 * sin(position.x * 8.0 + t * 2.3);
    p.xz += s * uWind * 0.03 * vec2(a, b) - uVel.xz * s * 0.2;
    p.y += s * uWind * 0.014 * sin(position.x * 6.0 + position.z * 4.0 + t * 1.8) + s * dot(uVel.xz, uVel.xz) * 0.03;
    n.xz += s * uWind * 0.22 * vec2(a, b) * 0.5;
  }
  vCol = aCol; vFx = aFx; vP = p.xyz; vB = position;
  vec4 mvPosition = modelViewMatrix * p;
  vN = normalize(normalMatrix * n); vV = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

// Общая для обоих проходов маска: рваный подол и растворение по шуму.
const CUT = `
uniform float uTime; uniform vec2 uHem; uniform float uDis; uniform float uPhase; uniform float uTop;
varying vec3 vCol; varying vec4 vFx; varying vec3 vP; varying vec3 vB; varying vec3 vN; varying vec3 vV;
${NOISE}
float gHem, gEdge, gFog;
void ghostCut(){
  float n1 = gn(vec3(vB.x * 7.0, vB.y * 4.0 - uTime * 0.38, vB.z * 7.0) + uPhase);
  gFog = n1;
  gHem = smoothstep(uHem.x, uHem.y, vP.y + (n1 - 0.5) * (uHem.y - uHem.x) * 0.7);
  if (gHem < 0.035) discard;
  gEdge = 0.0;
  if (uDis > 0.001) {
    // Глаза и огни появляются первыми и гаснут последними; тело собирается от подола вверх.
    float n2 = gn(vB * 15.0 + uPhase) * 0.6 + gn(vB * 38.0) * 0.4;
    float d = n2 * 0.75 + 0.45 * (1.0 - clamp(vP.y / uTop, 0.0, 1.0)) + vFx.x * 0.5 - uDis * 1.42 + 0.1;
    if (d < 0.0) discard;
    gEdge = 1.0 - smoothstep(0.0, 0.16, d);
  }
}`;

const DEPTH_FRAG = `${CUT}
float b2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
void main(){
  ghostCut(); float th = b2(gl_FragCoord.xy * 0.5) * 0.25 + b2(gl_FragCoord.xy); // мягкая граница глубины — упорядоченный дизеринг
  if (gHem < 0.2 + th * 0.3) discard; gl_FragColor = vec4(1.0); }`;

const BODY_FRAG = `${CUT}
uniform vec3 uGlow; uniform float uTint; uniform float uPulse; uniform float uLamp; uniform float uReveal; uniform float uWarm; uniform float uSad; uniform float uAlpha;
#include <fog_pars_fragment>
void main(){
  ghostCut();
  vec3 N = normalize(vN); vec3 V = normalize(-vV); float nv = dot(N, V); float inside = step(nv, 0.0);
  if (nv < 0.0) { N = -N; nv = -nv; }
  vec3 G = mix(uGlow, vec3(1.0, 0.62, 0.26), clamp(uTint + uWarm * 0.8, 0.0, 1.0)); // свечение теплеет вместе с тканью
  float fres = pow(1.0 - clamp(nv, 0.0, 1.0), 2.4);
  float e = vFx.x; vec3 base = vCol;
  // «Вуаль»: лицо в тени шляпы, пока странник не вспомнит себя.
  base *= mix(1.0, mix(0.07, 1.0, uReveal), vFx.z) * mix(1.0, 0.1 + 0.9 * uLamp, vFx.w);
  // Спектральный оттенок: всё вещество призрака чуть окрашено его свечением.
  float bl = dot(base, vec3(0.3, 0.55, 0.15)); base = mix(base, G * bl * 1.35, 0.3 * (1.0 - e));
  // Имитация света: холодный верхний ключ, слабый отражённый снизу и тёплый фонарь зрителя.
  float key = dot(N, normalize(vec3(-0.45, 0.8, 0.4))) * 0.5 + 0.5; key *= key;
  float dist = length(vV); float lamp = nv / (1.0 + dist * dist * 0.16);
  vec3 lit = base * (0.13 + key * vec3(0.52, 0.62, 0.72) + lamp * vec3(0.44, 0.34, 0.22));
  lit = mix(lit, lit * 0.32 + G * 0.02, inside);
  // Внутреннее свечение и бегущая дымка.
  float haze = smoothstep(0.45, 0.85, gFog);
  float k = 1.0 - vFx.z * 0.85 * (1.0 - uReveal);
  lit += G * (fres * (0.36 + 0.2 * uPulse) * mix(0.08, 1.0, smoothstep(0.004, 0.06, bl)) + haze * 0.045) * k;
  lit += base * (0.06 + 0.2 * uPulse);
  // Рассвет: цвет плавно уходит в тёплое золото, сохраняя светотень.
  float lum = dot(lit, vec3(0.3, 0.55, 0.15));
  vec3 gold = vec3(1.0, 0.68, 0.30) * (lum * 1.8 + 0.04) + vec3(1.0, 0.6, 0.22) * fres * 0.22;
  lit = mix(lit, mix(gold, lit * vec3(1.4, 1.1, 0.75), 0.4), clamp(uTint + uWarm * 0.8, 0.0, 1.0));
  lit = mix(lit, vec3(lum) * vec3(0.62, 0.72, 0.9), uSad * 0.45);
  float en = e * mix(1.0, uLamp, vFx.w);
  lit = mix(lit, vCol * (1.0 + 0.35 * uPulse) * (0.92 + 0.08 * sin(uTime * 5.0 + uPhase)), en);
  // Подол растворяется в светлый туман.
  lit = mix(G * 0.42 + lit * 0.35, lit, smoothstep(0.1, 0.95, gHem));
  lit += G * gEdge * 0.9;
  float a = uAlpha * smoothstep(1.0, 0.86, uDis) * vFx.y * mix(0.88, 1.0, max(fres, e)) * gHem;
  // Кадр в HDR: яркий пол просвечивал бы сквозь тёмную ткань даже при 10 % прозрачности, поэтому кривая круче.
  a = clamp(a, 0.0, 1.0); a = 1.0 - (1.0 - a) * (1.0 - a);
  gl_FragColor = vec4(lit, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const FX_VERT = `
attribute vec2 aCorner; attribute vec4 aP; attribute vec3 aCol; attribute vec3 aQ;
uniform mat4 uBones[${MAX_BONES}];
uniform float uTime; uniform vec3 uVel; uniform float uPhase; uniform float uFloor; uniform float uLamp; uniform float uPulse; uniform float uBurst; uniform float uDis; uniform float uRadius; uniform float uTop;
varying vec2 vC; varying vec4 vK; varying vec3 vCol; varying float vDepth;
void main(){
  float type = aP.x, size = aP.y, al = aP.z, seed = aP.w; vec3 c; float t; vK = vec4(type, 1.0, seed, 0.0);
  float live = 1.0 - uDis; vCol = aCol; vC = aCorner;
  if (type < 0.5) {            // туман у подола, тянется за движением
    t = fract(uTime * (0.10 + 0.07 * seed) + seed * 7.3); float an = seed * 40.0 + uTime * 0.12;
    float r = uRadius * (0.55 + 0.75 * t);
    c = vec3(sin(an) * r, 0.02 + t * 0.26, cos(an) * r) - uVel * t * 1.05; size *= 0.6 + t; al *= sin(t * 3.1416) * (0.35 + 0.65 * live);
  } else if (type < 1.5) {     // искры
    t = fract(uTime * (0.07 + 0.09 * seed) * (1.0 + uBurst) + seed * 13.7); float an = seed * 91.0 + uTime * (seed - 0.5) * 1.6;
    float r = uRadius * (0.75 + 0.55 * sin(t * 3.1416 + seed * 5.0)) * (1.0 + uBurst * 0.8);
    c = vec3(sin(an) * r, 0.08 + t * uTop * 1.08, cos(an) * r) - uVel * t * 1.1;
    size *= 1.0 + uBurst * 0.7 + 0.35 * sin(uTime * 6.0 + seed * 50.0);
    al *= sin(t * 3.1416) * (0.45 + uBurst * 0.9 + 0.8 * uDis * (1.0 - uDis) * 4.0);
  } else if (type < 2.5) {     // блик на кости
    c = (uBones[int(aQ.x + 0.5)] * vec4(position, 1.0)).xyz;
    al *= mix(1.0, uLamp, aQ.y) * (0.82 + 0.3 * uPulse + 0.12 * sin(uTime * 4.0 + seed * 30.0)) * smoothstep(0.0, 0.5, live);
  } else if (type < 3.5) {     // мягкая аура вокруг фигуры
    c = vec3(0.0, uTop * 0.55, 0.0); al *= live * (1.0 + 0.8 * uPulse + uBurst);
  } else {                     // свет на полу
    c = vec3(0.0, uFloor + 0.025, 0.0); al *= live * (1.0 + 0.5 * uPulse + uBurst * 0.6);
  }
  vK.y = al; vec4 mv;
  if (type > 3.5) { c.xz += aCorner * size; mv = modelViewMatrix * vec4(c, 1.0); }
  else {
    mv = modelViewMatrix * vec4(c, 1.0);
    vec2 sc = vec2(size); if (type > 2.5) { sc = vec2(size * 0.62, size); mv.z -= 0.35; } else if (type > 1.5) mv.xyz += normalize(-mv.xyz) * 0.03; else if (type < 0.5) mv.z += uRadius * 0.7;
    mv.xy += aCorner * sc;
  }
  vDepth = -mv.z; gl_Position = projectionMatrix * mv;
}`;

const FX_FRAG = `
uniform float uTime; uniform float uTint; uniform float uWarm;
varying vec2 vC; varying vec4 vK; varying vec3 vCol; varying float vDepth;
#ifdef USE_FOG
uniform float fogDensity;
#endif
${NOISE}
void main(){
  float d2 = dot(vC, vC); if (d2 > 1.0) discard; float type = vK.x;
  float k = type < 0.5 ? 2.6 : type < 1.5 ? 4.5 : type < 2.5 ? 5.0 : 3.2;
  float g = (exp(-d2 * k) - exp(-k)) / (1.0 - exp(-k));
  if (type < 0.5) g *= 0.35 + 0.95 * gn(vec3(vC * 1.9 + vK.z * 20.0, uTime * 0.35 + vK.z * 9.0));
  else if (type > 3.5) g *= 0.75 + 0.35 * gn(vec3(vC * 2.6, uTime * 0.3));
  vec3 col = mix(vCol, dot(vCol, vec3(0.4, 0.5, 0.1)) * vec3(1.35, 0.92, 0.45), clamp(uTint * 0.9 + uWarm * 0.8, 0.0, 1.0));
  float a = g * vK.y;
  #ifdef USE_FOG
  a *= exp(-fogDensity * fogDensity * vDepth * vDepth);
  #endif
  gl_FragColor = vec4(col * a, 1.0);
  #include <colorspace_fragment>
}`;

// Комплект материалов одного персонажа; программы Three.js делит между всеми по исходнику.
export function createGhostMaterials(look) {
  const u = {
    uBones: { value: new Float32Array(MAX_BONES * 16) }, uTime: { value: 0 }, uPhase: { value: 0 },
    uVel: { value: new THREE.Vector3() }, uWind: { value: look.wind || 1 }, uHem: { value: new THREE.Vector2(look.hem[0], look.hem[1]) },
    uDis: { value: 1 }, uTop: { value: look.top }, uGlow: { value: new THREE.Color(look.glow) }, uTint: { value: 0 }, uPulse: { value: 0 },
    uLamp: { value: 1 }, uReveal: { value: 0 }, uWarm: { value: 0 }, uSad: { value: 0 }, uAlpha: { value: look.alpha || 0.96 },
    uFloor: { value: 0 }, uBurst: { value: 0 }, uRadius: { value: look.radius || 0.42 },
  };
  for (let i = 0; i < MAX_BONES; i++) { const m = u.uBones.value; m[i * 16] = m[i * 16 + 5] = m[i * 16 + 10] = m[i * 16 + 15] = 1; }
  const fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const depth = new THREE.ShaderMaterial({
    name: 'ghost-depth', uniforms: u, vertexShader: BODY_VERT.replace(/#include <fog_\w+>/g, ''), fragmentShader: DEPTH_FRAG,
    side: THREE.DoubleSide, transparent: true, depthWrite: true, colorWrite: false, toneMapped: false,
  });
  const body = new THREE.ShaderMaterial({
    name: 'ghost-body', uniforms: Object.assign(fogU(), u), vertexShader: BODY_VERT, fragmentShader: BODY_FRAG,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: true, toneMapped: false,
  });
  const fx = new THREE.ShaderMaterial({
    name: 'ghost-fx', uniforms: Object.assign(fogU(), u), vertexShader: FX_VERT, fragmentShader: FX_FRAG,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: true, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  return { u, depth, body, fx };
}

// Геометрия эффектов: туман, искры, аура, пятно на полу и блики костей из ghost-kit.
export function createFxGeometry(look, quads) {
  const list = quads.slice(); const glow = rgb(look.glow); const spark = rgb(look.spark || look.glow);
  const R = look.radius || 0.42; const mist = look.mist == null ? 9 : look.mist; const sparks = look.sparks == null ? 14 : look.sparks;
  list.push({ type: 4, x: 0, y: 0, z: 0, size: R * 2.3, alpha: 0.12, color: glow, bone: 0, lamp: 0, seed: 0.5 });
  list.push({ type: 3, x: 0, y: 0, z: 0, size: look.top * 0.86, alpha: 0.055, color: glow, bone: 0, lamp: 0, seed: 0.5 });
  for (let i = 0; i < mist; i++) list.push({ type: 0, x: 0, y: 0, z: 0, size: R * 0.62, alpha: 0.075, color: glow, bone: 0, lamp: 0, seed: (i + 0.5) / mist });
  for (let i = 0; i < sparks; i++) list.push({ type: 1, x: 0, y: 0, z: 0, size: 0.014 + 0.012 * ((i * 0.618) % 1), alpha: 0.9, color: spark, bone: 0, lamp: 0, seed: (i * 0.618034 + 0.11) % 1 });
  const n = list.length; const pos = new Float32Array(n * 12), cor = new Float32Array(n * 8), aP = new Float32Array(n * 16), col = new Float32Array(n * 12), aQ = new Float32Array(n * 12);
  const idx = new Uint16Array(n * 6); const C = [-1, -1, 1, -1, 1, 1, -1, 1];
  for (let i = 0; i < n; i++) {
    const q = list[i];
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k; pos.set([q.x, q.y, q.z], v * 3); cor.set([C[k * 2], C[k * 2 + 1]], v * 2);
      aP.set([q.type, q.size, q.alpha, q.seed], v * 4); col.set(q.color, v * 3); aQ.set([q.bone, q.lamp, 0], v * 3);
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCorner', new THREE.BufferAttribute(cor, 2));
  g.setAttribute('aP', new THREE.BufferAttribute(aP, 4)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(aQ, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.6);
  return g;
}
export { TAU };
