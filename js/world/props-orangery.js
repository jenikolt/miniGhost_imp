// miniGhost · js/world/props-orangery.js
// Зимний сад: фонтан с чашей, водой и светом (startFountain), качели на верёвках (pushSwing),
// каменный пьедестал со свечой памяти, увитые плющом колонны, кадки и горшки, скамья,
// лейка, фонари. Каркас, стеклянные стены и кровлю строит архитектор; здесь только реквизит.
import * as THREE from 'three';
import { CANDLES } from '../core/config.js';
import { BuildKit, addCollider, createFlame, createGlow, flickerFlame, makeRng, damp, clamp } from './kit.js';

const ROOM = 'orangery';
const FOUNTAIN = { x: 16.0, z: 0.2 };
const PEDESTAL = { x: 18.55, z: -3.3 };
const SWING = { x: 14.05, z: 2.92 };

const HOTSPOTS = [
  { id: CANDLES.orangery.hotspot, room: ROOM, verb: 'Зажечь', label: 'свечу памяти', point: [...CANDLES.orangery.point] },
  { id: 'orangery-fountain', room: ROOM, verb: 'Осмотреть', label: 'сухой фонтан', point: [16.00, 0.95, 0.20], range: 3.2 },
  { id: 'orangery-swing', room: ROOM, verb: 'Толкнуть', label: 'старые качели', point: [14.05, 1.22, 2.75] },
];

const _UP = new THREE.Vector3(0, 1, 0);
const _DIR = new THREE.Vector3();

function matOf(mats, key, color) {
  if (!mats[key]) mats[key] = new THREE.MeshLambertMaterial({ color });
  return mats[key];
}

// Крона из низкополигональных «листьев»-кристаллов. b — BuildKit (основной или отдельной группы).
function foliage(b, rng, cx, cy, cz, sx, sy, sz, count, keys, size = 0.13) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * (0.55 + rng() * 0.45);
    const px = cx + Math.cos(a) * rr * sx, py = cy + (rng() - 0.5) * 2 * sy, pz = cz + Math.sin(a) * rr * sz;
    const key = keys[Math.floor(rng() * keys.length) % keys.length];
    b.crystal(key, size * (0.8 + rng() * 0.6), size * (2.0 + rng() * 1.2), px, py, pz,
      { rz: (rng() - 0.5) * 2.0, rx: (rng() - 0.5) * 1.3, sy: 0.9, sx: 0.82 });
  }
}

// Качающееся растение: ствол, ветви, крона, плоды. Начало координат — на поверхности кадки.
function makeTree(mats, seed, o = {}) {
  const rng = makeRng(seed), b = new BuildKit(mats), g = new THREE.Group();
  const th = o.trunkH ?? 1.2, tr = o.trunkR ?? 0.085, sp = o.spread ?? 0.55;
  b.cyl('woodDark', tr * 0.66, tr, th, 0, th / 2, 0, { seg: 8, uv: [0.4, th * 0.6] });
  for (let i = 0; i < (o.branches ?? 5); i++) {
    const a = i * (Math.PI * 2 / (o.branches ?? 5)) + rng() * 0.5, rr = sp * (0.55 + rng() * 0.35);
    b.beam('woodDark', 0, th * (0.55 + rng() * 0.18), 0, Math.cos(a) * rr, th * (0.98 + rng() * 0.25), Math.sin(a) * rr, 0.045, { depth: 0.045 });
  }
  foliage(b, rng, 0, th * 1.22, 0, sp, sp * 0.72, sp, o.leaves ?? 26, o.keys || ['accentGreen', 'fabricGreen'], o.leafSize ?? 0.13);
  if (o.fruit) {
    for (let i = 0; i < o.fruit[1]; i++) {
      const a = rng() * Math.PI * 2, rr = sp * (0.25 + rng() * 0.62);
      b.sphere(o.fruit[0], o.fruit[2] ?? 0.06, Math.cos(a) * rr, th * 1.2 + (rng() - 0.5) * sp * 0.85, Math.sin(a) * rr, { ws: 8, hs: 5 });
    }
  }
  b.flush(g);
  g.name = 'sway-plant';
  return g;
}

// Свисающий плющ на вершине колонны (качается как маятник).
function makeIvyCrown(mats, seed) {
  const rng = makeRng(seed), b = new BuildKit(mats), g = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, rr = 0.16 + rng() * 0.3, len = 0.34 + rng() * 0.5;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    b.beam(i % 2 ? 'woodDark' : 'fabricGreen', 0, 0.02, 0, x, -len * 0.7, z, 0.022, { depth: 0.02 });
    for (let k = 0; k < 2; k++) {
      b.crystal(k ? 'accentGreen' : 'fabricGreen', 0.07 + rng() * 0.03, 0.19 + rng() * 0.08, x * (0.6 + k * 0.4), -len * (0.45 + k * 0.35), z * (0.6 + k * 0.4), { rz: a + k, rx: rng() - 0.5, sy: 0.9, sx: 0.82 });
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + rng() * 0.4;
    b.crystal(i % 2 ? 'accentGreen' : 'fabricGreen', 0.08, 0.22, Math.cos(a) * 0.24, 0.07 + rng() * 0.1, Math.sin(a) * 0.24, { rz: a + 0.9, sy: 0.9, sx: 0.82 });
  }
  b.flush(g);
  g.name = 'sway-ivy';
  return g;
}

// Отрезок трубы/струи между двумя точками.
function tube(parent, ax, ay, az, bx, by, bz, r1, r2, mat, store) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 0.001;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 6, 1), mat);
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.quaternion.setFromUnitVectors(_UP, _DIR.set(dx / len, dy / len, dz / len));
  m.renderOrder = 3;
  parent.add(m);
  if (store) store.push(m);
  return m;
}

// Терракотовый горшок или деревянная кадка (без растения).
function pot(kit, x, z, r, h, mat = 'woodRed', tub = false) {
  kit.cyl(mat, r, r * (tub ? 0.84 : 0.72), h, x, h / 2, z, { seg: 12, uv: [r * 2.4, h * 0.9] });
  kit.torus(tub ? 'woodLight' : mat, r, tub ? 0.04 : 0.035, x, h - 0.025, z, { rx: Math.PI / 2, tubular: 16, radial: 5 });
  kit.torus(mat, r * 0.84, 0.028, x, h * 0.34, z, { rx: Math.PI / 2, tubular: 16, radial: 4 });
  kit.cyl('ink', r * 0.84, r * 0.84, 0.03, x, h - 0.045, z, { seg: 12 });
  if (tub) for (const hy of [h * 0.2, h * 0.72]) kit.torus('metal', r * (hy > h * 0.5 ? 0.985 : 0.92), 0.018, x, hy, z, { rx: Math.PI / 2, tubular: 16, radial: 4 });
}

// Увитая плющом колонна (статика; плющ спиралью, верхний пучок — динамика).
function ivyColumn(kit, rng, x, z) {
  kit.box('stone', 0.52, 0.2, 0.52, x, 0.1, z, { uv: [0.26, 0.1] });
  kit.box('stoneLight', 0.44, 0.1, 0.44, x, 0.25, z);
  kit.torus('stone', 0.2, 0.035, x, 0.33, z, { rx: Math.PI / 2, tubular: 16, radial: 4 });
  kit.cyl('stoneLight', 0.16, 0.195, 3.08, x, 1.9, z, { seg: 14, uv: [0.5, 1.55] });
  for (const by of [0.65, 1.5, 2.4, 3.12]) kit.torus('stone', 0.18 - (by - 0.65) * 0.008, 0.024, x, by, z, { rx: Math.PI / 2, tubular: 16, radial: 4 });
  kit.box('stoneLight', 0.44, 0.12, 0.44, x, 3.48, z);
  kit.box('stone', 0.54, 0.08, 0.54, x, 3.58, z);
  kit.box('woodDark', 0.18, 0.66, 0.18, x, 3.95, z);
  for (const s of [-1, 1]) kit.beam('woodDark', x, 3.64, z + s * 0.08, x, 4.36, z + s * 0.34, 0.065, { depth: 0.075 });
  kit.box('wood', 0.38, 0.06, 0.38, x, 4.37, z);
  // Спираль плюща.
  let px = x + 0.205, py = 0.42, pz = z;
  for (let i = 1; i <= 28; i++) {
    const tt = i / 28, a = tt * 2.7 * Math.PI * 2 + 0.6;
    const nx = x + Math.cos(a) * 0.205, ny = 0.42 + (3.36 - 0.42) * tt, nz = z + Math.sin(a) * 0.205;
    kit.beam(i % 4 === 0 ? 'fabricGreen' : 'woodDark', px, py, pz, nx, ny, nz, 0.03, { depth: 0.026 });
    if (i % 2 === 0) {
      const la = rng() * Math.PI * 2;
      kit.crystal(i % 4 ? 'accentGreen' : 'fabricGreen', 0.075 + rng() * 0.035, 0.2 + rng() * 0.08, nx + Math.cos(la) * 0.07, ny + (rng() - 0.5) * 0.09, nz + Math.sin(la) * 0.07, { rz: la + 0.7, rx: (rng() - 0.5) * 1.1, sy: 0.9, sx: 0.82 });
    }
    px = nx; py = ny; pz = nz;
  }
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, yy = 0.3 + rng() * 0.55;
    kit.crystal(i % 3 ? 'accentGreen' : 'fabricGreen', 0.07 + rng() * 0.03, 0.2 + rng() * 0.07, x + Math.cos(a) * (0.23 + rng() * 0.07), yy, z + Math.sin(a) * (0.23 + rng() * 0.07), { rz: a, rx: -0.5 + rng(), sy: 0.9, sx: 0.82 });
  }
}

export function buildOrangeryProps(mats, textures) {
  const group = new THREE.Group();
  group.name = 'props-orangery';
  const kit = new BuildKit(mats);
  const colliders = [];
  const rng = makeRng(0x0a6e21);
  const hotspots = HOTSPOTS.map((h) => ({ ...h, point: [...h.point] }));
  const fires = [], sways = [];

  // =====================================================================
  // 1. Дорожка от арки к фонтану и табличка-план сада на полу (плоско)
  // =====================================================================
  kit.plane('fabricGreen', 1.3, 3.5, 12.35, 0.012, 0.2, { rx: -Math.PI / 2, uv: [0.65, 1.75] });
  for (const s of [-1, 1]) {
    kit.box('fabricCream', 0.06, 0.008, 3.5, 12.35 + s * 0.61, 0.015, 0.2);
    for (let i = 0; i < 8; i++) kit.box('fabricCream', 0.09, 0.01, 0.035, 12.35 + s * 0.68, 0.012, -1.3 + i * 0.44);
  }
  kit.plane('fabricRed', 2.6, 2.2, 14.02, 0.012, 0.3, { rx: -Math.PI / 2, uv: [0.9, 0.8], ry: 0.0 });
  kit.box('accentGold', 2.64, 0.006, 0.05, 14.02, 0.014, -0.8);
  kit.box('accentGold', 2.64, 0.006, 0.05, 14.02, 0.014, 1.4);
  kit.cyl('fabricCream', 0.9, 0.9, 0.008, 14.02, 0.016, 0.3, { seg: 24 });
  kit.torus('accentGold', 0.62, 0.025, 14.02, 0.022, 0.3, { rx: Math.PI / 2, tubular: 24, radial: 4 });
  kit.crystal('accentGold', 0.17, 0.34, 14.02, 0.03, 0.3, { rz: 0.7, sy: 0.3 });
  for (let i = 0; i < 4; i++) kit.crystal('accentGreen', 0.09, 0.24, 14.02 + Math.cos(i * 1.571 + 0.6) * 1.0, 0.03, 0.3 + Math.sin(i * 1.571 + 0.6) * 0.82, { rz: i * 1.571, sy: 0.25 });

  // =====================================================================
  // 2. Фонтан (16.0, 0.20): каменная чаша, бронзовая верхняя чаша, сухие струи
  // =====================================================================
  const FX = FOUNTAIN.x, FZ = FOUNTAIN.z;
  kit.cyl('stone', 1.28, 1.34, 0.12, FX, 0.06, FZ, { seg: 18, uv: [2.2, 0.18] });
  kit.cyl('stoneLight', 1.15, 1.22, 0.09, FX, 0.165, FZ, { seg: 18, uv: [2.0, 0.14] });
  kit.cyl('stoneLight', 1.06, 0.98, 0.44, FX, 0.42, FZ, { seg: 20, open: true, uv: [2.2, 0.26] });
  kit.cyl('stone', 0.99, 0.92, 0.42, FX, 0.41, FZ, { seg: 20, open: true });
  kit.torus('stoneLight', 1.025, 0.072, FX, 0.645, FZ, { rx: Math.PI / 2, tubular: 22, radial: 6 });
  kit.cyl('stone', 0.9, 0.9, 0.04, FX, 0.29, FZ, { seg: 18 });
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + 0.2;
    kit.sphere(i % 2 ? 'brass' : 'stoneLight', 0.07, FX + Math.cos(a) * 1.035, 0.43, FZ + Math.sin(a) * 1.035, { ws: 8, hs: 5, sz: 0.45, rz: -a });
    kit.box(i % 2 ? 'stone' : 'mossStone', 0.16, 0.05, 0.08, FX + Math.cos(a + 0.31) * 1.04, 0.27, FZ + Math.sin(a + 0.31) * 1.04, { ry: -a - 0.31 });
  }
  // Сухие листья и пыль на дне чаши (вода закроет их при запуске).
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, rr = 0.15 + rng() * 0.72;
    kit.crystal(i % 3 ? 'woodLight' : (i % 5 ? 'accentGold' : 'accentRed'), 0.055 + rng() * 0.035, 0.03, FX + Math.cos(a) * rr, 0.32, FZ + Math.sin(a) * rr, { rz: a, sy: 0.7, sx: 1.2 });
  }
  kit.beam('woodDark', FX - 0.4, 0.32, FZ - 0.2, FX + 0.1, 0.34, FZ + 0.3, 0.025, { depth: 0.025 });
  kit.beam('woodDark', FX + 0.1, 0.34, FZ + 0.3, FX + 0.34, 0.33, FZ + 0.1, 0.02, { depth: 0.02 });
  // Центральная колонна и бронзовая чаша.
  kit.cyl('metal', 0.2, 0.33, 0.72, FX, 0.95, FZ, { seg: 14, uv: [1.3, 0.55] });
  for (const by of [0.7, 0.94, 1.24]) kit.torus('brass', 0.26 - (by - 0.7) * 0.08, 0.035, FX, by, FZ, { rx: Math.PI / 2, tubular: 18, radial: 5 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785;
    kit.crystal('brass', 0.09, 0.34, FX + Math.cos(a) * 0.24, 0.86, FZ + Math.sin(a) * 0.24, { rz: a + 0.4, sy: 1.2, sx: 0.55 });
  }
  kit.cyl('brass', 0.7, 0.24, 0.24, FX, 1.42, FZ, { seg: 20, open: true, uv: [1.6, 0.22] });
  kit.cyl('stone', 0.64, 0.2, 0.2, FX, 1.43, FZ, { seg: 20, open: true });
  kit.torus('brass', 0.7, 0.05, FX, 1.545, FZ, { rx: Math.PI / 2, tubular: 22, radial: 6 });
  kit.cyl('brass', 0.6, 0.6, 0.03, FX, 1.335, FZ, { seg: 18 });
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + 0.3;
    kit.beam('brass', FX + Math.cos(a) * 0.22, 1.33, FZ + Math.sin(a) * 0.22, FX + Math.cos(a) * 0.62, 1.48, FZ + Math.sin(a) * 0.62, 0.04, { depth: 0.05 });
  }
  // Носики-водомёты вокруг верхней чаши.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.35, ca = Math.cos(a), sa = Math.sin(a);
    kit.beam('brass', FX + ca * 0.62, 1.5, FZ + sa * 0.62, FX + ca * 0.82, 1.45, FZ + sa * 0.82, 0.055, { depth: 0.065 });
    kit.box('ink', 0.06, 0.035, 0.035, FX + ca * 0.84, 1.445, FZ + sa * 0.84, { ry: -a });
    kit.sphere('brass', 0.055, FX + ca * 0.64, 1.53, FZ + sa * 0.64, { ws: 8, hs: 5 });
  }
  // Верхний шпиль с «ананасом».
  kit.cyl('brass', 0.065, 0.11, 0.52, FX, 1.78, FZ, { seg: 10 });
  kit.torus('brass', 0.12, 0.03, FX, 1.62, FZ, { rx: Math.PI / 2, tubular: 14, radial: 5 });
  kit.sphere('brass', 0.11, FX, 2.1, FZ, { ws: 10, hs: 7, sy: 0.95 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    kit.crystal(i % 2 ? 'brass' : 'metal', 0.045, 0.2, FX + Math.cos(a) * 0.07, 2.16, FZ + Math.sin(a) * 0.07, { rz: Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 });
  }
  kit.crystal('brass', 0.05, 0.18, FX, 2.27, FZ);
  addCollider(colliders, 14.75, 17.25, -1.05, 1.45, 'orangery-fountain');

  // --- Динамика фонтана ---
  const waterSource = mats.water || new THREE.MeshLambertMaterial({ color: 0x4d7f92 });
  const waterMat = waterSource.clone();
  waterMat.transparent = true; waterMat.opacity = 0; waterMat.depthWrite = false;
  if (waterMat.emissive) waterMat.emissive.setHex(0x18343e);
  const waterBasin = new THREE.Mesh(new THREE.CircleGeometry(0.935, 30), waterMat);
  waterBasin.rotation.x = -Math.PI / 2; waterBasin.position.set(FX, 0.485, FZ); waterBasin.renderOrder = 2; waterBasin.visible = false;
  group.add(waterBasin);
  const waterUpper = new THREE.Mesh(new THREE.CircleGeometry(0.615, 24), waterMat);
  waterUpper.rotation.x = -Math.PI / 2; waterUpper.position.set(FX, 1.553, FZ); waterUpper.renderOrder = 2; waterUpper.visible = false;
  group.add(waterUpper);
  // Сухие струи (скульптурные русла), прячутся при запуске воды.
  const dryGroup = new THREE.Group();
  dryGroup.name = 'fountain-dry-streams';
  {
    const db = new BuildKit(mats);
    const P = [[0.83, 1.45], [1.01, 1.2], [0.98, 0.86], [0.95, 0.56]];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.35, ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 0; k < 3; k++) db.beam(k === 1 ? 'stoneLight' : 'metal', FX + ca * P[k][0], P[k][1], FZ + sa * P[k][0], FX + ca * P[k + 1][0], P[k + 1][1], FZ + sa * P[k + 1][0], 0.03, { depth: 0.028 });
    }
    db.flush(dryGroup);
  }
  group.add(dryGroup);
  // Водяные струи: 6 дуг и центральный столб (видны при startFountain).
  const jets = new THREE.Group();
  jets.name = 'fountain-jets';
  jets.visible = false;
  group.add(jets);
  const jetSegs = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.35, ca = Math.cos(a), sa = Math.sin(a);
    const P = [[0.8, 1.46], [1.02, 1.21], [0.99, 0.87], [0.95, 0.5]];
    for (let k = 0; k < 3; k++) tube(jets, FX + ca * P[k][0], P[k][1], FZ + sa * P[k][0], FX + ca * P[k + 1][0], P[k + 1][1], FZ + sa * P[k + 1][0], 0.022 - k * 0.004, 0.028 - k * 0.004, waterMat, jetSegs);
  }
  tube(jets, FX, 2.2, FZ, FX, 2.74, FZ, 0.042, 0.02, waterMat, jetSegs);
  const jetCap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 5), waterMat);
  jetCap.position.set(FX, 2.76, FZ); jetCap.renderOrder = 3;
  jets.add(jetCap); jetSegs.push(jetCap);
  // Капли: 6 из центрального столба (падают в верхнюю чашу) и 8 с носиков (в нижнюю).
  const drops = [];
  const dropGeo = new THREE.SphereGeometry(0.032, 6, 4);
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(dropGeo, waterMat);
    m.position.set(FX, 0.5, FZ); m.visible = false; m.renderOrder = 4;
    group.add(m);
    if (i < 6) {
      drops.push({ m, a: i * 1.047 + 0.25, r0: 0.03, vr: 0.2, y0: 2.34, vy: 0.52, g: 2.0, floor: 1.59, phase: i / 6 + rng() * 0.04, speed: 1.15 + rng() * 0.2, size: 0.85 + rng() * 0.35 });
    } else {
      drops.push({ m, a: (i - 6) * 0.785 + 0.2, r0: 0.8, vr: 0.13, y0: 1.43, vy: 0.32, g: 1.7, floor: 0.5, phase: (i - 6) / 8 + rng() * 0.05, speed: 1.5 + rng() * 0.3, size: 0.7 + rng() * 0.35 });
    }
  }
  // Круги на воде (аддитивные кольца).
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const rm = new THREE.MeshBasicMaterial({ color: 0xbfe9f0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 28), rm);
    r.rotation.x = -Math.PI / 2; r.position.set(FX, 0.491, FZ); r.visible = false; r.renderOrder = 3;
    group.add(r);
    ripples.push(r);
  }
  const fountainGlowTop = createGlow(mats, FX, 1.8, FZ, 2.5, 0.3, 'cold');
  const fountainGlowBase = createGlow(mats, FX, 0.7, FZ, 3.1, 0.2, 'cold');
  fountainGlowTop.material.opacity = 0; fountainGlowBase.material.opacity = 0;
  group.add(fountainGlowTop, fountainGlowBase);

  // =====================================================================
  // 3. Качели (13.5…14.7, 2.2…3.3): рама, верёвки, сиденье; pushSwing()
  // =====================================================================
  for (const sx of [13.58, 14.52]) {
    kit.beam('woodDark', sx, 0.02, 2.54, sx, 2.74, SWING.z, 0.09, { depth: 0.09 });
    kit.beam('woodDark', sx, 0.02, 3.3, sx, 2.74, SWING.z, 0.09, { depth: 0.09 });
    kit.beam('woodDark', sx, 0.86, 2.66, sx, 0.86, 3.18, 0.055, { depth: 0.06 });
    kit.box('stone', 0.22, 0.07, 0.24, sx, 0.035, 2.54, { uv: [0.12, 0.04] });
    kit.box('stone', 0.22, 0.07, 0.24, sx, 0.035, 3.3, { uv: [0.12, 0.04] });
    kit.sphere('brass', 0.05, sx, 2.76, SWING.z, { ws: 8, hs: 5 });
  }
  kit.beam('woodDark', 13.42, 2.78, SWING.z, 14.68, 2.78, SWING.z, 0.1, { depth: 0.11 });
  for (const s of [-1, 1]) {
    kit.sphere('woodLight', 0.065, SWING.x + s * 0.66, 2.78, SWING.z, { ws: 8, hs: 6 });
    kit.crystal('brass', 0.035, 0.11, SWING.x + s * 0.68, 2.86, SWING.z);
    kit.torus('brass', 0.038, 0.013, SWING.x + s * 0.33, 2.71, SWING.z, { tubular: 10, radial: 4 });
  }
  addCollider(colliders, 13.44, 13.72, 2.44, 3.4, 'orangery-swing-frame-w');
  addCollider(colliders, 14.38, 14.66, 2.44, 3.4, 'orangery-swing-frame-e');
  addCollider(colliders, 13.7, 14.4, 2.66, 3.22, 'orangery-swing-seat');
  // Подвижная часть: точка подвеса (14.05, 2.78, 2.92), вниз — верёвки и сиденье.
  const swingPivot = new THREE.Group();
  swingPivot.name = 'swing-pivot';
  swingPivot.position.set(SWING.x, 2.78, SWING.z);
  {
    const b = new BuildKit(mats);
    for (const s of [-1, 1]) {
      b.cyl('fabricCream', 0.019, 0.019, 2.08, s * 0.33, -1.05, 0, { seg: 7 });
      for (const ky of [-0.16, -1.0, -1.72]) b.sphere('accentBone', 0.032, s * 0.33, ky, 0, { ws: 7, hs: 5, sy: 0.8 });
      b.sphere('brass', 0.04, s * 0.33, -2.06, 0, { ws: 7, hs: 5 });
    }
    for (let i = 0; i < 4; i++) {
      const sz = -0.155 + i * 0.1;
      b.box('wood', 0.64, 0.035, 0.078, 0, -2.12, sz, { uv: [0.4, 0.05] });
    }
    for (const s of [-1, 1]) b.box('woodDark', 0.055, 0.08, 0.44, s * 0.325, -2.09, -0.01);
    b.box('fabricRed', 0.52, 0.05, 0.33, 0, -2.085, -0.015);
    b.box('fabricCream', 0.52, 0.012, 0.06, 0, -2.057, -0.1);
    // Спинка из двух перекладин и стоек.
    for (const s of [-1, 1]) {
      b.box('woodDark', 0.05, 0.44, 0.05, s * 0.325, -1.94, 0.18);
      b.box('wood', 0.6, 0.085, 0.035, 0, -1.92, 0.18, { uv: [0.4, 0.06] });
      b.box('wood', 0.6, 0.075, 0.035, 0, -1.77, 0.18, { uv: [0.4, 0.05] });
      b.sphere('brass', 0.035, s * 0.325, -1.7, 0.18, { ws: 7, hs: 5 });
    }
    b.box('fabricBlue', 0.24, 0.035, 0.3, -0.12, -2.05, -0.02, { rz: 0.05 });
    b.box('fabricCream', 0.22, 0.03, 0.26, -0.13, -2.025, -0.02, { rz: 0.05 });
    b.box('fabricRed', 0.08, 0.032, 0.3, -0.25, -2.03, -0.02, { rz: 0.05 });
    b.flush(swingPivot);
  }
  group.add(swingPivot);

  // =====================================================================
  // 4. Каменный пьедестал со свечой памяти (18.55, -3.30)
  // =====================================================================
  const PX = PEDESTAL.x, PZ = PEDESTAL.z;
  kit.box('stone', 0.56, 0.1, 0.56, PX, 0.05, PZ, { uv: [0.28, 0.05] });
  kit.box('stoneLight', 0.48, 0.08, 0.48, PX, 0.14, PZ);
  kit.cyl('stoneLight', 0.16, 0.2, 0.58, PX, 0.47, PZ, { seg: 12, uv: [0.55, 0.3] });
  for (const by of [0.24, 0.7]) kit.torus('stone', 0.195 - (by - 0.24) * 0.06, 0.025, PX, by, PZ, { rx: Math.PI / 2, tubular: 16, radial: 4 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.785;
    kit.box('woodRed', 0.085, 0.34, 0.035, PX + Math.cos(a) * 0.152, 0.47, PZ + Math.sin(a) * 0.152, { ry: -a + Math.PI / 2 });
    kit.crystal('brass', 0.032, 0.08, PX + Math.cos(a) * 0.16, 0.47, PZ + Math.sin(a) * 0.16, { rz: a });
  }
  kit.box('stoneLight', 0.44, 0.07, 0.44, PX, 0.775, PZ);
  kit.box('stone', 0.52, 0.05, 0.52, PX, 0.835, PZ);
  kit.box('stoneLight', 0.34, 0.08, 0.34, PX, 0.895, PZ);
  kit.box('stone', 0.4, 0.04, 0.4, PX, 0.945, PZ);
  // Плющ, обвивающий пьедестал.
  let ipx = PX + 0.21, ipy = 0.18, ipz = PZ;
  for (let i = 1; i <= 9; i++) {
    const tt = i / 9, a = tt * 1.9 * Math.PI * 2 + 1.1, rr = 0.215 + Math.sin(tt * Math.PI) * 0.02;
    const nx = PX + Math.cos(a) * rr, ny = 0.18 + 0.74 * tt, nz = PZ + Math.sin(a) * rr;
    kit.beam('woodDark', ipx, ipy, ipz, nx, ny, nz, 0.024, { depth: 0.022 });
    if (i % 2 === 0) {
      const la = a + 1.1;
      kit.crystal(i % 4 ? 'accentGreen' : 'fabricGreen', 0.07 + rng() * 0.025, 0.19 + rng() * 0.05, nx + Math.cos(la) * 0.05, ny + 0.03, nz + Math.sin(la) * 0.05, { rz: la + 0.7, rx: (rng() - 0.5) * 0.9, sy: 0.9, sx: 0.82 });
    }
    ipx = nx; ipy = ny; ipz = nz;
  }
  for (let i = 0; i < 5; i++) kit.crystal(i % 2 ? 'accentGreen' : 'fabricGreen', 0.07, 0.19, PX + Math.cos(i * 1.257) * 0.2, 0.13, PZ + Math.sin(i * 1.257) * 0.2, { rz: i * 1.257, rx: -0.6, sy: 0.9, sx: 0.82 });
  // Подсвечник и свеча (верх пьедестала y = 0.965).
  kit.cyl('brass', 0.095, 0.105, 0.025, PX, 0.9775, PZ, { seg: 14 });
  kit.torus('brass', 0.095, 0.015, PX, 0.99, PZ, { rx: Math.PI / 2, tubular: 14, radial: 5 });
  kit.cyl('brass', 0.022, 0.045, 0.075, PX, 1.0275, PZ, { seg: 10 });
  kit.sphere('brass', 0.036, PX, 1.045, PZ, { ws: 8, hs: 5 });
  kit.cyl('brass', 0.062, 0.03, 0.05, PX, 1.085, PZ, { seg: 10 });
  kit.cyl('candleWax', 0.032, 0.037, 0.105, PX, 1.1625, PZ, { seg: 10 });
  for (const [wx, wz, ws] of [[0.03, 0.01, 1.5], [-0.025, 0.02, 1.1], [0.004, -0.03, 1.3]]) kit.sphere('candleWax', 0.017, PX + wx, 1.115, PZ + wz, { ws: 6, hs: 4, sy: ws });
  kit.box('ink', 0.008, 0.04, 0.008, PX, 1.232, PZ);
  const candleFlame = createFlame(mats, PX, 1.24, PZ, 1.05);
  const candleGlow = createGlow(mats, PX, 1.33, PZ, 1.0, 0.64, 'warm');
  candleFlame.visible = false; candleGlow.visible = false;
  group.add(candleFlame, candleGlow);
  // Садовая мелочь у подножия: лопатка и горшок с сухими розами.
  kit.beam('woodLight', PX - 0.36, 0.03, PZ + 0.34, PX - 0.2, 0.22, PZ + 0.3, 0.03, { depth: 0.03 });
  kit.crystal('metal', 0.055, 0.16, PX - 0.4, 0.035, PZ + 0.35, { rz: 1.15, sy: 0.65, sx: 1.2 });
  addCollider(colliders, PX - 0.29, PX + 0.29, PZ - 0.29, PZ + 0.29, 'orangery-pedestal');

  // =====================================================================
  // 5. Увитые плющом колонны (свободные места по разметке архитектора)
  // =====================================================================
  const COLS = [[13.3, -2.6], [18.7, -2.6], [13.3, 2.2], [18.7, 2.8]];
  for (let i = 0; i < COLS.length; i++) {
    const [cx, cz] = COLS[i];
    ivyColumn(kit, rng, cx, cz);
    addCollider(colliders, cx - 0.21, cx + 0.21, cz - 0.21, cz + 0.21, 'orangery-column-' + (i + 1));
    const crown = makeIvyCrown(mats, 300 + i * 37);
    crown.position.set(cx, 3.56, cz);
    group.add(crown);
    sways.push({ g: crown, phase: 0.7 + i * 1.3, amp: 0.045 + (i % 2) * 0.012 });
  }

  // =====================================================================
  // 6. Кадки и горшки с растениями; крупные растения качаются (листва)
  // =====================================================================
  // Северо-запад: лимонное деревце в кадке у крыла.
  pot(kit, 13.2, -4.02, 0.38, 0.58, 'woodDark', true);
  { const t = makeTree(mats, 401, { trunkH: 1.3, trunkR: 0.09, spread: 0.5, leaves: 30, leafSize: 0.13, fruit: ['accentGold', 6, 0.062] }); t.position.set(13.2, 0.54, -4.02); group.add(t); sways.push({ g: t, phase: 0.4, amp: 0.018 }); }
  addCollider(colliders, 12.81, 13.59, -4.43, -3.61, 'orangery-tree-nw');
  // Северо-восток: апельсиновое деревце.
  pot(kit, 19.42, -3.92, 0.38, 0.58, 'woodDark', true);
  { const t = makeTree(mats, 402, { trunkH: 1.36, trunkR: 0.09, spread: 0.56, leaves: 32, leafSize: 0.135, fruit: ['accentGold', 7, 0.062] }); t.position.set(19.42, 0.54, -3.92); group.add(t); sways.push({ g: t, phase: 1.2, amp: 0.016 }); }
  addCollider(colliders, 19.03, 19.81, -4.32, -3.52, 'orangery-tree-ne');
  // Юго-запад: высокий папоротник в кадке.
  pot(kit, 13.42, 3.9, 0.37, 0.56, 'woodDark', true);
  { const t = makeTree(mats, 403, { trunkH: 0.74, trunkR: 0.075, spread: 0.56, leaves: 34, leafSize: 0.16, keys: ['accentGreen', 'fabricGreen', 'woodLight'], branches: 6 }); t.position.set(13.42, 0.52, 3.9); group.add(t); sways.push({ g: t, phase: 2.1, amp: 0.022 }); }
  addCollider(colliders, 13.03, 13.81, 3.51, 4.29, 'orangery-tree-sw');
  // Юго-восток: пальма в кадке.
  pot(kit, 19.52, 3.62, 0.35, 0.54, 'woodDark', true);
  { const t = makeTree(mats, 404, { trunkH: 0.9, trunkR: 0.07, spread: 0.52, leaves: 30, leafSize: 0.15, keys: ['accentGreen', 'fabricGreen'], branches: 6 }); t.position.set(19.52, 0.5, 3.62); group.add(t); sways.push({ g: t, phase: 2.9, amp: 0.02 }); }
  addCollider(colliders, 19.15, 19.89, 3.25, 3.99, 'orangery-tree-se');

  // Горшок с папоротником у арки (север) и с плющом (юг).
  const addStaticPlant = (x, z, r, h, o) => {
    pot(kit, x, z, r, h, 'woodRed', false);
    foliage(kit, rng, x, h + (o.lift ?? 0.16), z, o.sx ?? 0.3, o.sy ?? 0.28, o.sz ?? 0.3, o.count ?? 16, o.keys || ['accentGreen', 'fabricGreen'], o.size ?? 0.105);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.3;
      kit.beam('woodDark', x + Math.cos(a) * r * 0.4, h - 0.04, z + Math.sin(a) * r * 0.4, x + Math.cos(a) * (r * 0.9 + 0.16), h + 0.08 + (i % 2) * 0.12, z + Math.sin(a) * (r * 0.9 + 0.16), 0.02, { depth: 0.02 });
    }
  };
  addStaticPlant(11.64, -2.45, 0.25, 0.42, { sx: 0.34, sy: 0.34, count: 20, size: 0.11 });
  addCollider(colliders, 11.38, 11.9, -2.71, -2.19, 'orangery-pot-arch-n');
  addStaticPlant(11.64, 2.45, 0.25, 0.42, { sx: 0.34, sy: 0.3, count: 18, size: 0.105, keys: ['accentGreen', 'woodLight', 'fabricGreen'] });
  addCollider(colliders, 11.38, 11.9, 2.19, 2.71, 'orangery-pot-arch-s');
  // У восточной стеклянной стены: два горшка на низких подставках.
  for (const [ez, seed] of [[-1.9, 0], [2.1, 1]]) {
    pot(kit, 20.04, ez, 0.28, 0.5, 'woodRed', false);
    kit.cyl('woodDark', 0.23, 0.26, 0.16, 20.04, 0.08, ez, { seg: 10 });
    foliage(kit, rng, 20.04, 0.86, ez, 0.3, 0.34, 0.3, 22, seed ? ['accentGreen', 'fabricGreen', 'accentGold'] : ['accentGreen', 'fabricGreen'], 0.115);
    addCollider(colliders, 19.74, 20.34, ez - 0.31, ez + 0.31, 'orangery-pot-east' + (seed ? '2' : '1'));
  }
  // У южной стены: куст сухих роз (низкий, с цветами).
  pot(kit, 14.05, 4.36, 0.26, 0.4, 'woodRed', false);
  foliage(kit, rng, 14.05, 0.68, 4.36, 0.3, 0.28, 0.26, 16, ['accentGreen', 'woodLight', 'fabricGreen'], 0.1);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.2, rr = 0.1 + (i % 3) * 0.08;
    kit.beam('woodDark', 14.05, 0.42, 4.36, 14.05 + Math.cos(a) * rr, 0.72 + (i % 2) * 0.1, 4.36 + Math.sin(a) * rr * 0.8, 0.018, { depth: 0.018 });
    kit.sphere(i % 2 ? 'accentRed' : 'accentGold', 0.04 + (i % 2) * 0.01, 14.05 + Math.cos(a) * rr * 1.15, 0.76 + (i % 2) * 0.1, 4.36 + Math.sin(a) * rr * 0.85, { ws: 7, hs: 5, sy: 0.85 });
  }
  addCollider(colliders, 13.79, 14.31, 4.1, 4.62, 'orangery-pot-roses');
  // Небольшой горшок у северной скамьи.
  addStaticPlant(17.65, -4.38, 0.21, 0.36, { sx: 0.26, sy: 0.28, count: 14, size: 0.095 });
  addCollider(colliders, 17.43, 17.87, -4.6, -4.16, 'orangery-pot-north');

  // =====================================================================
  // 7. Скамья у северной стены и столик садовника с лейкой у южной
  // =====================================================================
  // Скамья у северной стены: между угловой пальмой и средним пилоном (13.76…15.94).
  const BN = { cx: 14.85, z: -4.44 };
  for (const sx of [13.82, 15.88]) {
    kit.box('metal', 0.07, 0.07, 0.54, sx, 0.06, BN.z);
    kit.cyl('metal', 0.034, 0.045, 0.42, sx, 0.27, BN.z + 0.2, { seg: 8 });
    kit.cyl('metal', 0.034, 0.045, 0.98, sx, 0.53, BN.z - 0.2, { seg: 8 });
    kit.beam('metal', sx, 0.67, BN.z - 0.22, sx, 0.67, BN.z + 0.24, 0.052, { depth: 0.06 });
    kit.torus('metal', 0.11, 0.026, sx, 0.72, BN.z - 0.2, { arc: Math.PI * 1.1, rz: 0.3, tubular: 12, radial: 4 });
    kit.sphere('brass', 0.05, sx, 1.04, BN.z - 0.2, { ws: 8, hs: 5 });
    kit.sphere('brass', 0.035, sx, 0.62, BN.z + 0.24, { ws: 7, hs: 5 });
  }
  for (let i = 0; i < 5; i++) kit.box('wood', 2.18, 0.035, 0.072, BN.cx, 0.445, BN.z - 0.19 + i * 0.095, { uv: [1.1, 0.08] });
  for (let i = 0; i < 3; i++) kit.box('wood', 2.18, 0.085, 0.04, BN.cx, 0.66 + i * 0.14, BN.z - 0.225, { rx: -0.08, uv: [1.1, 0.08] });
  kit.box('woodDark', 2.24, 0.06, 0.09, BN.cx, 1.02, BN.z - 0.225);
  kit.box('fabricGreen', 0.94, 0.075, 0.36, BN.cx - 0.5, 0.5, BN.z + 0.02);
  kit.box('fabricGreen', 0.94, 0.075, 0.36, BN.cx + 0.5, 0.5, BN.z + 0.02);
  kit.box('fabricCream', 0.05, 0.08, 0.37, BN.cx - 0.5, 0.5, BN.z + 0.02);
  kit.box('fabricCream', 0.05, 0.08, 0.37, BN.cx + 0.5, 0.5, BN.z + 0.02);
  kit.box('fabricRed', 0.32, 0.13, 0.3, BN.cx + 0.86, 0.59, BN.z - 0.1, { ry: 0.3, rz: 0.12 });
  kit.box('accentGold', 0.34, 0.03, 0.06, BN.cx + 0.86, 0.65, BN.z - 0.1, { ry: 0.3, rz: 0.12 });
  kit.box('booksOld', 0.24, 0.05, 0.18, BN.cx - 0.86, 0.49, BN.z + 0.14, { ry: -0.25 });
  kit.box('paper', 0.22, 0.038, 0.16, BN.cx - 0.86, 0.49, BN.z + 0.13, { ry: -0.25 });
  addCollider(colliders, 13.68, 16.02, -4.74, -4.08, 'orangery-bench');

  // Столик садовника (16.71…19.09, 4.13…4.73) — восточнее среднего пилона.
  const TBX = 17.9, TBZ = 4.43, TB_TOP = 0.88;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('woodDark', 0.08, 0.86, 0.08, TBX + sx * 1.06, 0.43, TBZ + sz * 0.22);
  for (const sz of [-1, 1]) kit.box('woodDark', 2.18, 0.09, 0.05, TBX, 0.78, TBZ + sz * 0.24);
  for (const sx of [-1, 1]) kit.box('woodDark', 0.05, 0.09, 0.5, TBX + sx * 1.06, 0.78, TBZ);
  kit.box('wood', 2.38, 0.07, 0.6, TBX, 0.845, TBZ - 0.01, { uv: [1.2, 0.3] });
  for (let i = 0; i < 4; i++) kit.box('wood', 2.34, 0.012, 0.07, TBX, 0.882, TBZ - 0.22 + i * 0.13);
  kit.box('wood', 2.18, 0.035, 0.48, TBX, 0.3, TBZ);
  kit.box('woodDark', 2.36, 0.42, 0.055, TBX, 1.1, TBZ + 0.27, { uv: [1.2, 0.21] });
  kit.box('woodLight', 2.4, 0.06, 0.09, TBX, 1.33, TBZ + 0.27);
  // Инструменты на задней стойке.
  for (const hx of [TBX - 0.84, TBX - 0.38, TBX + 0.78]) kit.torus('metal', 0.03, 0.011, hx, 1.16, TBZ + 0.22, { tubular: 8, radial: 4 });
  kit.beam('woodLight', TBX - 0.84, 1.14, TBZ + 0.22, TBX - 0.84, 0.94, TBZ + 0.2, 0.035, { depth: 0.03 });
  kit.crystal('metal', 0.06, 0.19, TBX - 0.84, 0.86, TBZ + 0.2, { sy: 0.6, sx: 1.15, rz: 0.06 });
  kit.beam('woodLight', TBX + 0.78, 1.14, TBZ + 0.22, TBX + 0.74, 0.86, TBZ + 0.16, 0.03, { depth: 0.03 });
  for (let i = -1; i <= 1; i++) kit.crystal('metal', 0.03, 0.12, TBX + 0.72 + i * 0.04, 0.8, TBZ + 0.15 + Math.abs(i) * 0.02, { sy: 0.7, sx: 1.0, rz: 0.25 + i * 0.2 });
  // Терракотовые горшки и блюдца на столе.
  for (const [px, pr, ph] of [[TBX - 0.94, 0.13, 0.6], [TBX - 0.72, 0.1, 0.6], [TBX - 0.82, 0.085, 0.04]]) {
    const pz = 4.42;
    kit.cyl('woodRed', pr, pr * (ph < 0.1 ? 0.7 : 0.78), ph, px, TB_TOP + 0.01 + ph / 2, pz, { seg: 10 });
    kit.torus('woodRed', pr, 0.025, px, TB_TOP + 0.01 + ph, pz, { rx: Math.PI / 2, tubular: 14, radial: 4 });
    kit.cyl('ink', pr * 0.8, pr * 0.8, 0.02, px, TB_TOP + 0.01 + ph - 0.02, pz, { seg: 10 });
  }
  // Мешок с землёй и рассада в ящике.
  kit.cyl('fabricCream', 0.14, 0.17, 0.3, TBX + 0.9, TB_TOP + 0.15, 4.44, { seg: 10 });
  kit.sphere('fabricCream', 0.13, TBX + 0.9, TB_TOP + 0.3, 4.44, { ws: 10, hs: 5, sy: 0.45 });
  kit.torus('woodLight', 0.075, 0.02, TBX + 0.9, TB_TOP + 0.34, 4.44, { rx: Math.PI / 2, tubular: 10, radial: 4 });
  kit.box('fabricGreen', 0.14, 0.09, 0.02, TBX + 0.9, TB_TOP + 0.15, 4.27);
  kit.box('paper', 0.11, 0.065, 0.014, TBX + 0.9, TB_TOP + 0.15, 4.258);
  kit.box('woodLight', 0.44, 0.07, 0.28, TBX + 0.46, TB_TOP + 0.035, 4.4);
  kit.box('ink', 0.38, 0.02, 0.22, TBX + 0.46, TB_TOP + 0.07, 4.4);
  for (let i = 0; i < 8; i++) {
    const sx = TBX + 0.32 + (i % 4) * 0.09, sz = 4.34 + Math.floor(i / 4) * 0.1;
    kit.cyl('accentGreen', 0.008, 0.012, 0.08 + (i % 3) * 0.02, sx, TB_TOP + 0.11 + (i % 3) * 0.01, sz, { seg: 5 });
    kit.crystal('accentGreen', 0.03, 0.08, sx + 0.015, TB_TOP + 0.155 + (i % 3) * 0.015, sz, { rz: 0.6 + i, rx: 0.3, sy: 0.9, sx: 0.8 });
    kit.crystal('accentGreen', 0.028, 0.075, sx - 0.015, TB_TOP + 0.145 + (i % 3) * 0.015, sz + 0.01, { rz: -0.6 - i, rx: 0.2, sy: 0.9, sx: 0.8 });
  }
  // Лейка: медный корпус, длинный носик с ситечком, ручки.
  const WX = TBX - 0.18;
  kit.cyl('metal', 0.11, 0.14, 0.25, WX, TB_TOP + 0.125, 4.41, { seg: 12, uv: [0.8, 0.3] });
  kit.torus('brass', 0.112, 0.022, WX, TB_TOP + 0.25, 4.41, { rx: Math.PI / 2, tubular: 16, radial: 4 });
  kit.cyl('brass', 0.085, 0.11, 0.015, WX, TB_TOP + 0.252, 4.41, { seg: 12 });
  kit.beam('metal', WX + 0.09, TB_TOP + 0.1, 4.4, WX + 0.38, TB_TOP + 0.36, 4.31, 0.05, { depth: 0.05 });
  kit.cyl('metal', 0.05, 0.065, 0.03, WX + 0.39, TB_TOP + 0.37, 4.3, { rz: -0.3, rx: -0.2, seg: 10 });
  kit.cyl('brass', 0.062, 0.062, 0.012, WX + 0.405, TB_TOP + 0.377, 4.295, { rz: -0.3, rx: -0.2, seg: 10 });
  kit.torus('metal', 0.115, 0.02, WX - 0.11, TB_TOP + 0.17, 4.41, { arc: Math.PI * 1.05, rz: 0.15, tubular: 14, radial: 4 });
  kit.torus('metal', 0.085, 0.018, WX - 0.13, TB_TOP + 0.14, 4.41, { arc: Math.PI * 1.1, rz: 0.1, tubular: 14, radial: 4 });
  addCollider(colliders, 16.68, 19.12, 4.08, 4.77, 'orangery-potting-bench');

  // =====================================================================
  // 8. Садовые фонари у арки (декор; тёплые огни, без PointLight)
  // =====================================================================
  for (const s of [-1, 1]) {
    const lx = 12.6, lz = s * 1.86;
    kit.box('stone', 0.36, 0.1, 0.36, lx, 0.05, lz, { uv: [0.18, 0.05] });
    kit.cyl('metal', 0.055, 0.08, 0.16, lx, 0.18, lz, { seg: 10 });
    kit.cyl('metal', 0.03, 0.042, 1.54, lx, 1.02, lz, { seg: 8 });
    for (const [by, br] of [[0.56, 0.052], [1.22, 0.045]]) kit.torus('metal', br, 0.016, lx, by, lz, { rx: Math.PI / 2, tubular: 10, radial: 4 });
    kit.beam('metal', lx, 1.76, lz, lx + 0.32, 1.88, lz, 0.045, { depth: 0.045 });
    kit.beam('metal', lx, 1.6, lz, lx + 0.2, 1.78, lz, 0.028, { depth: 0.03 });
    kit.torus('metal', 0.07, 0.017, lx + 0.345, 1.85, lz, { tubular: 12, radial: 4 });
    const gx = lx + 0.34, gz = lz;
    kit.cyl('metal', 0.012, 0.012, 0.14, gx, 1.88, gz, { seg: 5 });
    kit.cone('metal', 0.16, 0.14, gx, 1.75, gz, { seg: 6 });
    kit.torus('brass', 0.035, 0.012, gx, 1.83, gz, { tubular: 8, radial: 4 });
    for (const ax of [-1, 1]) for (const az of [-1, 1]) kit.box('metal', 0.024, 0.28, 0.024, gx + ax * 0.085, 1.58, gz + az * 0.085);
    for (const ay of [1.43, 1.72]) kit.box('brass', 0.21, 0.035, 0.21, gx, ay, gz);
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) kit.box('metal', ax ? 0.018 : 0.17, 0.02, az ? 0.018 : 0.17, gx + ax * 0.086, 1.58, gz + az * 0.086);
    kit.box('metal', 0.17, 0.025, 0.17, gx, 1.43, gz);
    kit.cyl('candleWax', 0.027, 0.032, 0.085, gx, 1.475, gz, { seg: 8 });
    kit.box('ink', 0.008, 0.028, 0.008, gx, 1.532, gz);
    kit.crystal('brass', 0.025, 0.07, gx, 1.4, gz, { sy: 1 });
    const fl = createFlame(mats, gx, 1.538, gz, 0.82), gl = createGlow(mats, gx, 1.62, gz, 0.9, 0.42, 'warm');
    group.add(fl, gl);
    fires.push({ fl, gl, strength: 0.92, phase: 0.8 + s * 0.9 });
    addCollider(colliders, lx - 0.18, lx + 0.18, lz - 0.18, lz + 0.18, 'orangery-lantern-post');
  }

  // Сливаем статику в group (по одному мешу на материал).
  kit.flush(group);

  // =====================================================================
  // 9. API и анимация
  // =====================================================================
  let candleLit = false, fountainOn = false, fountainAmt = 0, swingA = 0, swingW = 0;

  function setCandleLit(lit) {
    const next = !!lit;
    if (next === candleLit) return candleLit;
    candleLit = next;
    candleFlame.visible = next;
    candleGlow.visible = next;
    return candleLit;
  }
  function startFountain() { fountainOn = true; return true; }
  function pushSwing() {
    if (Math.abs(swingW) < 0.08) swingW = (swingA > 0 ? -1 : 1) * 0.86;
    else swingW = clamp(swingW + Math.sign(swingW) * 0.48, -1.0, 1.0);
    return true;
  }

  function update(dt, time) {
    const d = Math.min(Math.max(dt, 0), 0.05), t = time || 0;
    // Свеча памяти и садовые фонари.
    flickerFlame(candleFlame, candleGlow, t, 1, 0.5, candleLit);
    for (let i = 0; i < fires.length; i++) flickerFlame(fires[i].fl, fires[i].gl, t, fires[i].strength, fires[i].phase, true);
    // Фонтан: плавный пуск, вода, струи, капли, круги, холодное свечение.
    fountainAmt = damp(fountainAmt, fountainOn ? 1 : 0, 2.4, d);
    const fa = Math.min(1, fountainAmt), on = fa > 0.012;
    dryGroup.visible = fa < 0.55;
    waterBasin.visible = on; waterUpper.visible = on; jets.visible = on;
    waterMat.opacity = on ? fa * (0.84 + 0.05 * Math.sin(t * 2.3)) : 0;
    waterBasin.rotation.z = t * 0.06;
    waterBasin.scale.set(0.5 + 0.5 * fa, 0.5 + 0.5 * fa, 1);
    waterUpper.rotation.z = -t * 0.15;
    waterUpper.scale.set(0.35 + 0.65 * fa, 0.35 + 0.65 * fa, 1);
    fountainGlowTop.material.opacity = 0.3 * fa * (0.86 + 0.14 * Math.sin(t * 2.7));
    fountainGlowBase.material.opacity = 0.2 * fa * (0.88 + 0.12 * Math.sin(t * 1.9 + 1));
    for (let i = 0; i < jetSegs.length; i++) jetSegs[i].scale.y = 0.92 + 0.08 * Math.sin(t * 9 + i * 1.3);
    for (let i = 0; i < drops.length; i++) {
      const p = drops[i], tt = (t * p.speed + p.phase) % 1;
      const yy = p.y0 + p.vy * tt - p.g * tt * tt;
      p.m.visible = on && yy > p.floor;
      if (!p.m.visible) continue;
      const rr = p.r0 + p.vr * tt, sc = p.size * (0.7 + 0.55 * tt);
      p.m.position.set(FX + Math.cos(p.a) * rr, yy, FZ + Math.sin(p.a) * rr);
      p.m.scale.set(sc, sc * 1.25, sc);
    }
    for (let i = 0; i < ripples.length; i++) {
      const r = ripples[i], tt = (t * 0.44 + i / ripples.length) % 1;
      r.visible = on;
      const sc = 0.28 + 0.72 * tt;
      r.scale.set(sc, sc, 1);
      r.material.opacity = 0.34 * fa * (1 - tt) * (1 - tt);
    }
    // Качели: маятник с затуханием; толчок добавляет энергии.
    swingW += (-(9.81 / 2.08) * Math.sin(swingA) - 0.24 * swingW) * d;
    swingA += swingW * d;
    if (swingA > 0.5) { swingA = 0.5; swingW = -Math.abs(swingW) * 0.2; }
    else if (swingA < -0.5) { swingA = -0.5; swingW = Math.abs(swingW) * 0.2; }
    if (Math.abs(swingA) < 0.0015 && Math.abs(swingW) < 0.004) { swingA = 0; swingW = 0; }
    swingPivot.rotation.x = swingA;
    // Листва: деревья, верхушки колонн.
    for (let i = 0; i < sways.length; i++) {
      const s = sways[i];
      s.g.rotation.z = Math.sin(t * 0.62 + s.phase) * s.amp + Math.sin(t * 1.07 + s.phase * 2.1) * s.amp * 0.4;
      s.g.rotation.x = Math.sin(t * 0.48 + s.phase * 1.6) * s.amp * 0.55;
    }
  }

  return {
    group, colliders, hotspots,
    api: { setCandleLit, startFountain, pushSwing },
    update,
  };
}
