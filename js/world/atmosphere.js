// miniGhost · js/world/atmosphere.js
// Воздух замка: лучи из окон, пылинки в свете, искры каминов. Только аддитивные меши и
// точки — ни одного источника света и ни одной тени.
import * as THREE from 'three';
import { makeRng } from './kit.js';

const RAY_VERT = `
attribute float aFade; attribute float aSide;
varying float vF, vS; varying vec3 vP;
void main() { vF = aFade; vS = aSide; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
const RAY_FRAG = `
uniform vec3 uColor; uniform float uTime, uK;
varying float vF, vS; varying vec3 vP;
void main() {
  float f = clamp(vF, 0.0, 1.0), s = clamp(vS, 0.0, 1.0);
  float edge = smoothstep(0.0, 0.28, s) * (1.0 - smoothstep(0.72, 1.0, s));
  float drift = 0.72 + 0.28 * sin(vP.x * 2.1 + vP.y * 1.4 + uTime * 0.22) * sin(vP.z * 1.7 - uTime * 0.17);
  float a = edge * pow(max(1.0 - f, 0.0001), 1.35) * smoothstep(0.0, 0.05, f) * drift * uK;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;

// Луч: пучок из трёх скрещённых полос от окна вдоль направления света.
function shaft(out, win, dir, len, spread) {
  const [cx, cy, cz, half, high, ax] = win; // ax: 'x' — окно тянется по X, 'z' — по Z
  const strips = [[-half, 0, half, 0], [0, -high, 0, high], [-half * 0.8, -high * 0.8, half * 0.8, high * 0.8]];
  for (const [u0, v0, u1, v1] of strips) {
    const p = (u, v, k) => {
      const s = 1 + spread * k;
      const x = cx + (ax === 'x' ? u * s : 0) + dir[0] * len * k;
      const z = cz + (ax === 'z' ? u * s : 0) + dir[2] * len * k;
      return [x, cy + v * s + dir[1] * len * k, z];
    };
    const q = [[p(u0, v0, 0), 0, 0], [p(u1, v1, 0), 0, 1], [p(u1, v1, 1), 1, 1], [p(u0, v0, 1), 1, 0]];
    for (const i of [0, 1, 2, 0, 2, 3]) { out.pos.push(...q[i][0]); out.fade.push(q[i][1]); out.side.push(q[i][2]); }
  }
}

// Частица у самой камеры не должна превращаться в квадрат во весь экран.
export function clampPoints(mat, max) {
  if (mat.userData.clamped) return;
  mat.userData.clamped = true;
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = clamp(gl_PointSize, 1.0, ' + max.toFixed(1) + ');\n#include <logdepthbuf_vertex>');
  };
  mat.customProgramCacheKey = () => 'pts' + max;
}

export function buildAtmosphere() {
  const group = new THREE.Group(); group.name = 'atmosphere';
  const byRoom = {}; const mats = [];
  const roomGroup = (id) => {
    if (!byRoom[id]) { byRoom[id] = new THREE.Group(); group.add(byRoom[id]); }
    return byRoom[id];
  };
  const rays = (room, color, k, list) => {
    const out = { pos: [], fade: [], side: [] };
    for (const [win, dir, len, spread] of list) shaft(out, win, dir, len, spread);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
    g.setAttribute('aFade', new THREE.Float32BufferAttribute(out.fade, 1));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(out.side, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uK: { value: k } },
      vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    });
    m.userData = { k, room, night: new THREE.Color(color) }; mats.push(m);
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 6; mesh.frustumCulled = false;
    roomGroup(room).add(mesh);
  };
  const M = [0.30, -0.66, 0.68];
  rays('library', 0x86aee0, 0.075, [-9.6, -7.2, -4.8].map((x) => [[x, 2.85, -13.75, 0.5, 0.72, 'x'], M, 3.9, 0.12]));
  rays('chapel', 0xb9a8ff, 0.085, [[[6.75, 2.9, -14.5, 0.6, 1.5, 'x'], [0, -0.45, 0.89], 6.2, 0.2], [[7.75, 2.6, -14.5, 0.55, 1.4, 'x'], [0, -0.45, 0.89], 5.6, 0.25]]);
  rays('observatory', 0x9cbcf0, 0.085, [[[0, 2.7, -14.5, 1.3, 1.4, 'x'], M, 4.4, 0.05], [[-0.4, 4.95, -10.6, 1.4, 0.5, 'x'], [0.2, -0.85, 0.45], 4.8, 0.1]]);
  rays('orangery', 0x8fc4d8, 0.05, [[[14.2, 4.4, -2.4, 0.8, 0.5, 'x'], [0.3, -0.8, 0.5], 4.6, 0.1], [[17.4, 4.4, -1.2, 0.9, 0.5, 'x'], [0.3, -0.8, 0.5], 4.6, 0.1]]);

  // Пылинки: 8 облачков по комнатам, один материал.
  const dustMat = new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.011, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  clampPoints(dustMat, 1.6);
  const dustBox = {
    hall: [-10, 0.4, -2.8, 10, 3.4, 2.8, 90], library: [-11, 0.4, -13, -3.2, 3.4, -4, 70], dining: [-11, 0.4, 4, -3.2, 3.4, 12.6, 60],
    kitchen: [3.2, 0.4, 4, 11.2, 3.0, 12.6, 50], chapel: [3.2, 0.4, -14, 11.2, 4.4, -4, 90], orangery: [12.4, 0.4, -4.4, 20, 4, 4.4, 60],
    cellar: [-2, 0.3, 3.8, 2, 2.6, 12.8, 40], observatory: [-2, 0.3, -14.2, 2, 4.6, -3.8, 80],
  };
  const clouds = [];
  const rng = makeRng(404);
  for (const [room, [x0, y0, z0, x1, y1, z1, n]] of Object.entries(dustBox)) {
    const base = new Float32Array(n * 4), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      base[i * 4] = x0 + rng() * (x1 - x0); base[i * 4 + 1] = y0 + rng() * (y1 - y0); base[i * 4 + 2] = z0 + rng() * (z1 - z0); base[i * 4 + 3] = rng() * 6.28;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, dustMat); p.frustumCulled = false; p.renderOrder = 7;
    const grp = roomGroup(room); grp.add(p);
    clouds.push({ room, base, pos, attr: g.attributes.position, n, grp });
  }

  // Искры трёх каминов.
  const sparkMat = new THREE.PointsMaterial({ color: 0xff9a3d, size: 0.034, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  clampPoints(sparkMat, 3.2);
  const hearths = [['hall', 0.15, 0.45, 2.86, 0, -1], ['dining', -11.15, 0.5, 8.0, 1, 0], ['kitchen', 11.1, 0.5, 10.2, -1, 0]].map(([room, x, y, z, nx, nz]) => {
    const n = 14, pos = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, sparkMat); pts.frustumCulled = false; pts.renderOrder = 8;
    const grp = roomGroup(room); grp.add(pts);
    return { x, y, z, nx, nz, n, pos, attr: g.attributes.position, grp };
  });

  const gold = new THREE.Color(0xffb870);
  let dawn = 0;
  function update(dt, time) {
    for (const m of mats) m.uniforms.uTime.value = time;
    for (const c of clouds) {
      if (!c.grp.visible) continue;
      for (let i = 0; i < c.n; i++) {
        const b = i * 4, f = c.base[b + 3];
        c.pos[i * 3] = c.base[b] + Math.sin(time * 0.13 + f) * 0.4;
        c.pos[i * 3 + 1] = c.base[b + 1] + Math.sin(time * 0.19 + f * 2) * 0.22;
        c.pos[i * 3 + 2] = c.base[b + 2] + Math.cos(time * 0.11 + f * 3) * 0.4;
      }
      c.attr.needsUpdate = true;
    }
    for (const h of hearths) {
      if (!h.grp.visible) continue;
      for (let i = 0; i < h.n; i++) {
        const t = (time * (0.42 + (i % 5) * 0.09) + i * 0.37) % 1, s = Math.sin(i * 12.9 + Math.floor(time * 0.42 + i * 0.37) * 3.7);
        h.pos[i * 3] = h.x + (h.nx ? h.nx * t * 0.32 : s * 0.34) + Math.sin(time * 5 + i) * 0.02;
        h.pos[i * 3 + 1] = h.y + t * 0.75 - 0.1;
        h.pos[i * 3 + 2] = h.z + (h.nz ? h.nz * t * 0.32 : s * 0.34);
      }
      h.attr.needsUpdate = true;
    }
  }
  function setDawn(k) {
    dawn = k;
    for (const m of mats) { m.uniforms.uColor.value.copy(m.userData.night).lerp(gold, k); m.uniforms.uK.value = m.userData.k * (1 + k * 1.9); }
  }
  function setVisible(vis) { for (const id in byRoom) byRoom[id].visible = vis.has(id); }
  return { group, update, setDawn, setVisible, get dawn() { return dawn; } };
}
