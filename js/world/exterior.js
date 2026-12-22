// miniGhost · js/world/exterior.js
// Ночь за стеклом: небесный купол с луной, звёздами и облаками (шейдер), дальние холмы и
// лес, сад вокруг оранжереи, туман и светлячки. На рассвете (setDawn) всё это светлеет.
import * as THREE from 'three';
import { BuildKit, makeRng } from './kit.js';

const SKY_FRAG = `
uniform float uTime, uDawn, uFlash;
varying vec3 vDir;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.1 + 7.0) * 0.28 + n(p * 4.3 + 3.0) * 0.17; }
void main() {
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0);
  vec3 night = mix(vec3(0.030, 0.062, 0.098), vec3(0.007, 0.013, 0.036), pow(y, 0.55));
  vec3 morn = mix(vec3(1.0, 0.46, 0.20), vec3(0.20, 0.27, 0.46), pow(y, 0.42));
  vec3 col = mix(night, morn, uDawn);
  // Звёзды: сетка по направлению, мерцание.
  vec2 g = vec2(atan(d.z, d.x) * 22.0, d.y * 30.0);
  vec2 c = floor(g); float r = h(c);
  vec2 o = fract(g) - vec2(0.2 + 0.6 * h(c + 3.1), 0.2 + 0.6 * h(c + 9.7));
  float st = step(0.80, r) * smoothstep(0.085, 0.0, length(o)) * (0.55 + 0.45 * sin(uTime * (1.0 + r * 3.0) + r * 40.0));
  col += vec3(0.75, 0.86, 1.0) * st * (0.35 + r * 0.6) * (1.0 - uDawn) * smoothstep(0.02, 0.25, d.y);
  // Луна (на рассвете — солнце) там же, откуда светит DirectionalLight.
  vec3 m = normalize(vec3(-0.36, 0.78, -0.72));
  float md = distance(d, m);
  float disc = smoothstep(0.108, 0.098, md);
  float crater = 0.82 + 0.18 * n((d.xz - m.xz) * 46.0);
  col = mix(col, mix(vec3(0.90, 0.94, 0.86) * crater, vec3(1.8, 1.3, 0.7), uDawn), disc);
  col += mix(vec3(0.10, 0.15, 0.21), vec3(0.7, 0.36, 0.12), uDawn) * exp(-md * 3.6) * 0.8;
  // Рваные облака.
  vec2 cp = d.xz / (d.y + 0.22) * 1.25 + vec2(uTime * 0.012, uTime * 0.005);
  float cl = smoothstep(0.50, 0.86, fbm(cp)) * smoothstep(0.0, 0.22, d.y);
  col = mix(col, mix(vec3(0.045, 0.068, 0.098) + 0.16 * exp(-md * 2.6), vec3(0.95, 0.50, 0.36), uDawn), cl * 0.72);
  col += vec3(0.5, 0.6, 0.9) * uFlash * (0.25 + cl);
  gl_FragColor = vec4(col, 1.0);
}
`;

function flat(color) { return new THREE.MeshLambertMaterial({ color, fog: true, flatShading: true }); }

export function buildExterior() {
  const group = new THREE.Group(); group.name = 'exterior';
  const u = { uTime: { value: 0 }, uDawn: { value: 0 }, uFlash: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(39, 32, 20), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SKY_FRAG,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  group.add(sky);
  // Силуэты холмов и леса: два кольца без освещения.
  const hillMats = [];
  const ring = (rad, base, amp, color, seed) => {
    const rng = makeRng(seed), N = 220, pos = [], idx = [];
    const ph = [rng() * 9, rng() * 9, rng() * 9];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const tooth = i % 2 ? rng() * amp * 0.55 : 0;
      const y = base + Math.sin(a * 3 + ph[0]) * amp + Math.sin(a * 7 + ph[1]) * amp * 0.5 + tooth;
      pos.push(Math.cos(a) * rad, -3, Math.sin(a) * rad, Math.cos(a) * rad, y, Math.sin(a) * rad);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false });
    m.userData.night = new THREE.Color(color);
    hillMats.push(m);
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -9;
    group.add(mesh);
  };
  ring(37, 2.6, 1.5, 0x0c1a24, 5);
  ring(35, 1.0, 1.1, 0x08121a, 11);

  // Сад за стеклом: земля, кусты, голые деревья, ограда, статуи-силуэты.
  const kit = new BuildKit({
    grass: flat(0x1f3328), path: flat(0x4a5350), bark: flat(0x2a2320), leaf: flat(0x24402f), leaf2: flat(0x31523a),
    stone: flat(0x5f6d6c), iron: flat(0x20262a), bloom: flat(0x8b5a78), roof: flat(0x27323a),
  });
  const rng = makeRng(77);
  kit.box('grass', 40, 0.2, 44, 32.8, -0.16, 0);
  kit.box('grass', 40, 0.2, 14, 0.5, -0.16, -22.2);
  for (let i = 0; i < 9; i++) kit.cyl('path', 0.5, 0.55, 0.05, 22 + i * 1.05, -0.03, Math.sin(i * 0.7) * 0.9, { seg: 7, ry: i });
  const free = (x, z) => x > 21.9 || (x > 12.6 && Math.abs(z) > 6.0);
  let placed = 0;
  for (let i = 0; i < 400 && placed < 120; i++) {
    const x = 12.6 + rng() * 21, z = -17 + rng() * 34;
    if (!free(x, z) || (x > 21 && Math.abs(z) < 1.7)) continue;
    if (x < 14 && z > 0 && z < 14.4) continue;
    placed += 1;
    const s = 0.25 + rng() * 0.55;
    if (placed % 8 === 0) {
      // Голое дерево.
      const h = 3.2 + rng() * 2.6, lean = (rng() - 0.5) * 0.7;
      kit.beam('bark', x, -0.1, z, x + lean, h, z + lean, 0.2);
      for (let b = 0; b < 9; b++) {
        const t = 0.4 + b * 0.065, a = b * 2.4 + rng(), L = (1.25 - t * 0.7) * (0.8 + rng() * 0.6);
        const bx = x + lean * t, by = h * t, bz = z + lean * t;
        const ex = bx + Math.cos(a) * L, ey = by + L * 0.75, ez = bz + Math.sin(a) * L;
        kit.beam('bark', bx, by, bz, ex, ey, ez, 0.075);
        kit.beam('bark', ex, ey, ez, ex + Math.cos(a + 0.8) * L * 0.5, ey + 0.35, ez + Math.sin(a + 0.8) * L * 0.5, 0.045);
      }
    } else {
      const key = rng() < 0.5 ? 'leaf' : 'leaf2';
      kit.addGeo(key, new THREE.IcosahedronGeometry(s, 1), { x, y: s * 0.55, z, sy: 0.8 + rng() * 0.5, ry: rng() * 6 });
      if (rng() < 0.4) for (let b = 0; b < 4; b++) kit.crystal('bloom', 0.05, 0.1, x + (rng() - 0.5) * s * 1.5, s * (0.9 + rng() * 0.4), z + (rng() - 0.5) * s * 1.5);
    }
  }
  // Ограда с пиками.
  for (let z = -16; z <= 16; z += 0.42) {
    if (Math.abs(z) < 1.1) continue;
    kit.box('iron', 0.045, 1.7, 0.045, 30.4, 0.8, z); kit.cone('iron', 0.05, 0.16, 30.4, 1.72, z, { seg: 4 });
  }
  for (const y of [0.35, 1.45]) for (const s of [-1, 1]) kit.box('iron', 0.05, 0.06, 15, 30.4, y, s * 8.6);
  for (const s of [-1, 1]) { kit.box('stone', 0.6, 2.3, 0.6, 30.4, 1.1, s * 1.35); kit.addGeo('stone', new THREE.IcosahedronGeometry(0.33, 1), { x: 30.4, y: 2.5, z: s * 1.35 }); }
  // Две статуи-плакальщицы и старые надгробия.
  for (const [x, z] of [[24.4, -3.4], [24.9, 3.9]]) {
    kit.box('stone', 0.75, 0.6, 0.75, x, 0.3, z); kit.cyl('stone', 0.13, 0.34, 1.25, x, 1.2, z, { seg: 9 });
    kit.sphere('stone', 0.17, x - 0.05, 1.92, z, { ws: 8, hs: 6 }); kit.cone('stone', 0.24, 0.42, x + 0.03, 1.98, z, { seg: 8 });
  }
  for (let i = 0; i < 11; i++) kit.box('stone', 0.16, 0.55 + rng() * 0.4, 0.46, 25 + rng() * 4.4, 0.3, (i - 5) * 1.25 + (Math.abs(i - 5) < 2 ? 5 : 0), { rz: (rng() - 0.5) * 0.35, ry: (rng() - 0.5) * 0.5 });
  kit.flush(group);

  // Полосы тумана над травой и светлячки.
  const fogMat = new THREE.MeshBasicMaterial({ color: 0x6f93a4, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mist = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.3 + i * 0.25), fogMat);
    m.position.set(22.6 + i * 1.7, 0.55 + i * 0.07, 0); m.rotation.y = -Math.PI / 2; mist.push(m); group.add(m);
  }
  const FN = 46, fp = new Float32Array(FN * 3), seeds = [];
  for (let i = 0; i < FN; i++) seeds.push([13 + rng() * 14, 0.3 + rng() * 1.7, -9 + rng() * 18, rng() * 9]);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const fm = new THREE.PointsMaterial({ color: 0xc9ff7a, size: 0.05, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flies = new THREE.Points(fg, fm); flies.frustumCulled = false; group.add(flies);

  const dawnHill = new THREE.Color(0x4a3344);
  function update(dt, time, flash = 0) {
    u.uTime.value = time; u.uFlash.value = flash;
    for (let i = 0; i < mist.length; i++) mist[i].position.z = Math.sin(time * 0.05 + i * 1.3) * 3;
    for (let i = 0; i < FN; i++) {
      const s = seeds[i], blink = Math.sin(time * 1.3 + s[3] * 5) > -0.2;
      fp[i * 3] = s[0] + Math.sin(time * 0.31 + s[3]) * 1.1;
      fp[i * 3 + 1] = blink ? s[1] + Math.sin(time * 0.53 + s[3] * 2) * 0.35 : -5;
      fp[i * 3 + 2] = s[2] + Math.cos(time * 0.27 + s[3] * 3) * 1.1;
    }
    fg.attributes.position.needsUpdate = true;
  }
  function setDawn(k) {
    u.uDawn.value = k;
    for (const m of hillMats) m.color.copy(m.userData.night).lerp(dawnHill, k);
    fogMat.color.set(0x6f93a4).lerp(new THREE.Color(0xffc18a), k); fm.opacity = 0.9 * (1 - k);
  }
  return { group, update, setDawn };
}
