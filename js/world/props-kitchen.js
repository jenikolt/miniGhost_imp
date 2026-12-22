// miniGhost · js/world/props-kitchen.js
// Кухня: очаг с подвесным котлом, разделочный стол, буфеты и полки с утварью,
// бочки, миска Уголька, мышиные норки. Статика сливается через BuildKit,
// динамика (пламя, котёл, пар, половник, сыр, пучки трав) — отдельными мешами.
import * as THREE from 'three';
import { CANDLES, CAT, MICE } from '../core/config.js';
import { BuildKit, addCollider, createFlame, createGlow, flickerFlame, makeRng, damp } from './kit.js';
const ROOM = 'kitchen';
// Габариты ключевых предметов (метры). Точки Interaction — строго из контракта.
const TABLE = { x0: 5.10, x1: 7.60, z0: 8.10, z1: 9.40 };
const CAULDRON = { x: 9.75, z: 10.50 };
const EMBER = { x: 9.98, z: 10.52, r: 0.31 };
const BOWL = { x: CAT.bowl.x, z: CAT.bowl.z }; // (6.20, 3.84)
const HOTSPOTS = [
  { id: CANDLES.kitchen.hotspot, room: ROOM, verb: 'Зажечь', label: 'свечу памяти', point: [...CANDLES.kitchen.point] },
  { id: 'kitchen-cheese', room: ROOM, verb: 'Взять', label: 'кусок сыра', point: [5.72, 1.02, 8.60] },
  { id: 'kitchen-cauldron', room: ROOM, verb: 'Заглянуть в', label: 'старый котёл', point: [9.55, 1.25, 10.35], range: 3.0 },
  { id: 'kitchen-catbowl', room: ROOM, verb: 'Осмотреть', label: 'миску Уголька', point: [6.20, 0.38, 3.86] },
];
// Страховочный материал: в собранной игре ключи приходят из art/materials.js.
function matOf(mats, key, color) {
  if (!mats[key]) mats[key] = new THREE.MeshLambertMaterial({ color });
  return mats[key];
}
// --- Мелкая утварь для полок (ставится пачками, чтобы не раздувать код). ---
function jar(kit, x, y, z, o = {}) {
  const r = o.r ?? 0.065, h = o.h ?? 0.16, body = o.body || 'stoneLight';
  kit.cyl(body, r, r * 0.92, h, x, y + h / 2, z, { seg: 10 });
  kit.torus(body, r * 0.98, 0.012, x, y + h * 0.9, z, { rx: Math.PI / 2, tubular: 10, radial: 4 });
  kit.cyl(o.lid || 'brass', r * 0.8, r * 0.86, 0.028, x, y + h + 0.014, z, { seg: 10 }); kit.sphere('brass', 0.018, x, y + h + 0.038, z, { ws: 6, hs: 4 });
  if (o.label) { if (o.faceX) kit.box(o.label, 0.012, h * 0.4, r * 1.1, x + r * 0.96, y + h * 0.45, z); else kit.box(o.label, r * 1.1, h * 0.4, 0.012, x, y + h * 0.45, z - r * 0.96); }
}
function bottle(kit, x, y, z, o = {}) {
  const r = o.r ?? 0.044, h = o.h ?? 0.18, body = o.body || 'accentGreen';
  kit.cyl(body, r * 0.92, r, h, x, y + h / 2, z, { seg: 9 });
  kit.cyl(body, r * 0.42, r * 0.92, 0.07, x, y + h + 0.035, z, { seg: 9 });
  kit.cyl(body, r * 0.36, r * 0.36, 0.08, x, y + h + 0.105, z, { seg: 8 }); kit.cyl('woodLight', r * 0.33, r * 0.36, 0.03, x, y + h + 0.158, z, { seg: 8 });
}
function stackPlates(kit, x, y, z, o = {}) { const r = o.r ?? 0.1, n = o.n ?? 4, m = o.mat || 'accentBone';
  for (let i = 0; i < n; i++) kit.cyl(m, r, r * 0.9, 0.016, x, y + 0.01 + i * 0.019, z, { seg: 12 });
  kit.cyl(m, r * 0.66, r * 0.66, 0.008, x, y + 0.014 + n * 0.019, z, { seg: 12 });
}
function crock(kit, x, y, z, o = {}) { const r = o.r ?? 0.11, h = o.h ?? 0.24, m = o.mat || 'stoneLight';
  kit.cyl(m, r * 0.88, r, h, x, y + h / 2, z, { seg: 12 });
  kit.torus(m, r * 0.9, 0.018, x, y + h, z, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.cyl('woodDark', r * 0.84, r * 0.9, 0.03, x, y + h + 0.015, z, { seg: 10 });
  kit.sphere(o.knob || 'brass', 0.024, x, y + h + 0.05, z, { ws: 6, hs: 4 }); if (o.band) kit.box(o.band, r * 1.6, 0.05, 0.014, x, y + h * 0.48, z - r * 0.93);
}
// Сухой пучок трав, подвешенный за верхнюю точку (x, y, z).
function hangHerbStatic(kit, x, y, z, len, rng, spread = 0.09) {
  kit.cyl('woodDark', 0.009, 0.012, 0.16, x, y - 0.08, z, { seg: 5 });
  kit.torus('fabricRed', 0.032, 0.012, x, y - 0.16, z, { rx: Math.PI / 2, tubular: 8, radial: 4 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + rng() * 0.6, rr = spread * (0.3 + rng() * 0.7), bh = len * (0.55 + rng() * 0.45);
    kit.cone(i % 3 === 0 ? 'woodLight' : 'accentGreen', 0.026 + rng() * 0.012, bh,
      x + Math.cos(a) * rr, y - 0.16 - bh / 2, z + Math.sin(a) * rr,
      { seg: 5, rz: (rng() - 0.5) * 0.5, rx: (rng() - 0.5) * 0.45 });
  }
}
// Качающийся пучок: отдельная группа из слитых BuildKit мешей, начало — крюк сверху.
function makeSwayHerb(mats, len, seed) {
  const rng = makeRng(seed), b = new BuildKit(mats);
  b.cyl('woodDark', 0.009, 0.013, 0.2, 0, -0.1, 0, { seg: 5 });
  b.torus('fabricRed', 0.034, 0.013, 0, -0.21, 0, { rx: Math.PI / 2, tubular: 8, radial: 4 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.4, rr = 0.035 + rng() * 0.055, bh = len * (0.6 + rng() * 0.4);
    b.cone(i % 3 === 0 ? 'woodLight' : (i % 3 === 1 ? 'accentGreen' : 'fabricGreen'), 0.025 + rng() * 0.013, bh,
      Math.cos(a) * rr, -0.2 - bh / 2, Math.sin(a) * rr, { seg: 5, rz: (rng() - 0.5) * 0.6, rx: (rng() - 0.5) * 0.5 });
  }
  const g = new THREE.Group(); g.name = 'sway-herb'; b.flush(g); return g;
}
// Тёмная арка мышиной норы. axis='x' — восточная стена, 'z' — южная; без коллизий.
// У восточной норы сзади кирпичная щека: портал очага кончается на z=11.35, нора — на 11.45.
function addMouseHole(kit, axis, x, z, rng) {
  if (axis === 'x') {
    kit.box('brick', 0.05, 0.62, 0.8, x + 0.03, 0.31, z);
    kit.box('ink', 0.02, 0.27, 0.38, x, 0.135, z);
    kit.cyl('ink', 0.19, 0.19, 0.02, x, 0.26, z, { rz: Math.PI / 2, seg: 16 });
    for (const s of [-1, 1]) {
      kit.box(s < 0 ? 'stone' : 'stoneLight', 0.075, 0.32, 0.1, x - 0.01, 0.16, z + s * 0.245, { ry: s * 0.04 });
      kit.box('stone', 0.085, 0.07, 0.16, x - 0.012, 0.035, z + s * 0.3);
    }
    kit.torus('stoneLight', 0.235, 0.058, x - 0.012, 0.26, z, { ry: Math.PI / 2, arc: Math.PI, radial: 5, tubular: 14 });
    kit.box('stoneLight', 0.09, 0.14, 0.11, x - 0.014, 0.525, z);
    kit.box('mossStone', 0.09, 0.05, 0.09, x - 0.076, 0.05, z - 0.24, { rz: 0.3 });
    kit.box('stone', 0.05, 0.03, 0.62, x - 0.02, 0.016, z);
    for (let i = 0; i < 3; i++) kit.crystal(i === 0 ? 'accentGold' : 'accentBone', 0.018 + rng() * 0.01, 0.018, x - 0.12 - rng() * 0.08, 0.014, z - 0.34 + rng() * 0.26);
  } else {
    kit.box('brick', 0.8, 0.62, 0.05, x, 0.31, z + 0.035);
    kit.box('ink', 0.38, 0.27, 0.02, x, 0.135, z);
    kit.cyl('ink', 0.19, 0.19, 0.02, x, 0.26, z, { rx: Math.PI / 2, seg: 16 });
    for (const s of [-1, 1]) {
      kit.box(s < 0 ? 'stoneLight' : 'stone', 0.1, 0.32, 0.075, x + s * 0.245, 0.16, z - 0.01, { ry: s * 0.04 });
      kit.box('stone', 0.16, 0.07, 0.085, x + s * 0.3, 0.035, z - 0.012);
    }
    kit.torus('stoneLight', 0.235, 0.058, x, 0.26, z - 0.012, { arc: Math.PI, radial: 5, tubular: 14 });
    kit.box('stoneLight', 0.11, 0.14, 0.09, x, 0.525, z - 0.014);
    kit.box('mossStone', 0.09, 0.05, 0.09, x + 0.24, 0.05, z - 0.065, { rz: 0.35 });
    kit.box('stone', 0.62, 0.03, 0.05, x, 0.016, z - 0.02);
    for (let i = 0; i < 3; i++) kit.crystal(i === 0 ? 'accentBone' : 'accentGold', 0.018 + rng() * 0.01, 0.018, x - 0.18 + rng() * 0.3, 0.014, z - 0.14 - rng() * 0.07);
  }
}
export function buildKitchenProps(mats, textures) {
  const group = new THREE.Group();
  group.name = 'props-kitchen';
  const kit = new BuildKit(mats);
  const colliders = [];
  const rng = makeRng(0x4b17c4e);
  const hotspots = HOTSPOTS.map((h) => ({ ...h, point: [...h.point] }));
  const goldMat = matOf(mats, 'accentGold', 0xd9a441);
  // 1. Пол и разделочный стол [5.10…7.60, 8.10…9.40]
  // Тканый половик перед столом (плоский, без коллизии).
  kit.plane('fabricRed', 1.9, 0.78, 6.38, 0.012, 7.58, { rx: -Math.PI / 2, uv: [1.2, 0.5] });
  for (const s of [-1, 1]) { kit.box('fabricCream', 1.9, 0.012, 0.055, 6.38, 0.015, 7.58 + s * 0.34); for (let i = 0; i < 9; i++) kit.box('fabricCream', 0.035, 0.012, 0.09, 5.55 + i * 0.21, 0.014, 7.58 + s * 0.43); }
  const TX = 6.35, TZ = 8.75;
  kit.box('wood', 2.54, 0.085, 1.34, TX, 0.9375, TZ, { uv: [1.7, 0.9] });
  for (const s of [-1, 1]) {
    kit.box('woodDark', 0.085, 0.115, 1.36, TX + s * 1.27, 0.94, TZ, { uv: [0.1, 0.9] });
    for (const t of [-1, 1]) kit.box('woodDark', 0.07, 0.004, 1.14, TX + t * 0.9, 0.982, TZ);
  }
  for (const dz of [-0.41, 0, 0.41]) kit.box('woodDark', 2.38, 0.004, 0.012, TX, 0.982, TZ + dz);
  // Ножки, царги и ящики с латунными ручками (лицевая сторона — к двери, на север).
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = TX + sx * 1.15, lz = TZ + sz * 0.55;
    kit.cyl('woodDark', 0.06, 0.07, 0.82, lx, 0.46, lz, { seg: 10 });
    kit.box('woodDark', 0.17, 0.055, 0.17, lx, 0.03, lz);
    kit.box('woodDark', 0.15, 0.09, 0.15, lx, 0.84, lz);
    for (const ry of [0.24, 0.62]) kit.torus('wood', 0.075, 0.02, lx, ry, lz, { rx: Math.PI / 2, tubular: 10, radial: 4 });
  }
  kit.box('woodDark', 2.24, 0.15, 0.055, TX, 0.82, TZ - 0.57, { uv: [1.5, 0.1] });
  kit.box('woodDark', 2.24, 0.15, 0.055, TX, 0.82, TZ + 0.57, { uv: [1.5, 0.1] });
  for (const sx of [-1, 1]) kit.box('woodDark', 0.055, 0.15, 1.08, TX + sx * 1.17, 0.82, TZ);
  for (const dx of [-0.68, 0, 0.68]) {
    kit.box('wood', 0.62, 0.125, 0.03, TX + dx, 0.82, TZ - 0.605, { uv: [0.42, 0.1] });
    kit.box('woodLight', 0.52, 0.075, 0.018, TX + dx, 0.82, TZ - 0.622);
    kit.sphere('brass', 0.026, TX + dx, 0.82, TZ - 0.645, { ws: 8, hs: 6 });
  }
  // Полотенце на ручке правого ящика.
  kit.box('fabricCream', 0.19, 0.32, 0.022, TX + 0.68, 0.665, TZ - 0.655, { rz: 0.035 });
  kit.box('fabricRed', 0.195, 0.045, 0.026, TX + 0.674, 0.525, TZ - 0.657, { rz: 0.035 });
  for (let i = 0; i < 4; i++) kit.box('fabricCream', 0.02, 0.06, 0.02, TX + 0.59 + i * 0.05, 0.48, TZ - 0.657);
  // Нижняя полка и припасы под столом.
  for (const sx of [-1, 1]) kit.box('woodDark', 0.07, 0.06, 1.06, TX + sx * 1.15, 0.21, TZ);
  kit.box('woodDark', 2.3, 0.06, 0.07, TX, 0.21, TZ);
  kit.box('wood', 2.0, 0.035, 0.9, TX, 0.255, TZ, { uv: [1.3, 0.6] });
  kit.cyl('woodLight', 0.23, 0.18, 0.24, 5.70, 0.395, 8.82, { seg: 12 });
  for (const ry of [0.31, 0.36, 0.47]) kit.torus('woodDark', 0.205 + (ry - 0.31) * 0.25, 0.012, 5.70, ry, 8.82, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    kit.sphere(i % 2 ? 'accentGold' : 'woodLight', 0.07, 5.70 + Math.cos(a) * 0.09, 0.57, 8.82 + Math.sin(a) * 0.09, { ws: 7, hs: 5, sy: 0.85 });
  }
  kit.sphere('accentGreen', 0.095, 5.62, 0.62, 8.9, { ws: 8, hs: 6, sy: 0.88 });
  kit.cyl('fabricCream', 0.17, 0.23, 0.44, 6.98, 0.50, 8.82, { seg: 10 });
  kit.sphere('fabricCream', 0.17, 6.98, 0.72, 8.82, { ws: 8, hs: 5, sy: 0.5 });
  kit.torus('woodLight', 0.11, 0.02, 6.98, 0.71, 8.82, { rx: Math.PI / 2, tubular: 10, radial: 4 });
  addCollider(colliders, TABLE.x0, TABLE.x1, TABLE.z0, TABLE.z1, 'kitchen-table');
  // --- Столешница: доска, сыр, нож, овощи, хлеб, свеча ---
  const BOARD = { x: 6.15, z: 8.72, top: 1.015 };
  kit.box('woodLight', 1.25, 0.035, 0.52, BOARD.x, 0.9975, BOARD.z, { uv: [1.15, 0.5] });
  for (const s of [-1, 1]) { kit.box('woodDark', 0.022, 0.006, 0.4, BOARD.x + s * 0.47, 1.017, BOARD.z); kit.box('woodDark', 0.7, 0.006, 0.022, BOARD.x + 0.1, 1.017, BOARD.z + s * 0.18); }
  kit.cyl('woodLight', 0.05, 0.05, 0.036, 5.54, 0.998, BOARD.z, { rz: Math.PI / 2, seg: 10 });
  // Сыр: колесо с вынутым сектором (статика) + сектор-кусок (динамика).
  const CHEESE = { x: 5.76, y: 1.09, z: 8.66, r: 0.19, h: 0.15 };
  kit.addGeo('accentGold', new THREE.CylinderGeometry(CHEESE.r, CHEESE.r, CHEESE.h, 10, 1, false, -Math.PI / 4, Math.PI * 1.5),
    { x: CHEESE.x, y: CHEESE.y, z: CHEESE.z });
  for (const th of [-Math.PI / 4, Math.PI * 5 / 4]) {
    kit.box('accentGold', CHEESE.r, CHEESE.h, 0.008, CHEESE.x + Math.sin(th) * CHEESE.r * 0.5, CHEESE.y, CHEESE.z + Math.cos(th) * CHEESE.r * 0.5, { ry: th - Math.PI / 2 });
  }
  for (const [hx, hz] of [[0.06, 0.07], [0.1, -0.02], [0.03, -0.08], [0.12, 0.05]]) kit.cyl('ink', 0.016, 0.016, 0.005, CHEESE.x + hx, 1.167, CHEESE.z + hz, { seg: 8 });
  kit.cyl('accentBone', 0.21, 0.21, 0.012, CHEESE.x, 1.012, CHEESE.z, { seg: 14 });
  // Нож на доске.
  kit.box('metal', 0.27, 0.012, 0.055, 6.43, 1.028, 8.865, { ry: 0.1, uv: [0.3, 0.1] });
  kit.box('metal', 0.085, 0.011, 0.05, 6.6, 1.028, 8.885, { ry: 0.6 });
  kit.box('brass', 0.022, 0.02, 0.05, 6.272, 1.028, 8.848, { ry: 0.1 });
  kit.box('woodDark', 0.14, 0.032, 0.042, 6.19, 1.034, 8.84, { ry: 0.1 });
  for (const rx of [6.15, 6.22]) kit.sphere('brass', 0.009, rx, 1.051, 8.846 + (rx - 6.19) * 0.1, { ws: 6, hs: 4 });
  // Морковь, зелень и ломтики.
  for (const [cx, cz, len, rz] of [[6.50, 8.50, 0.27, Math.PI / 2 + 0.04], [6.57, 8.56, 0.2, Math.PI / 2 - 0.12]]) {
    kit.cone('accentGold', 0.036, len, cx, 1.04, cz, { rz, seg: 7 });
    for (let i = 0; i < 3; i++) kit.cone('accentGreen', 0.02, 0.14, cx + len * 0.5 + 0.035, 1.06 + i * 0.012, cz + (i - 1) * 0.025, { rz: -0.95 + i * 0.22, rx: (i - 1) * 0.2, seg: 5 });
  }
  for (const [sx, sz] of [[6.34, 8.56], [6.28, 8.52], [6.36, 8.5], [6.3, 8.59]]) {
    kit.cyl('accentGold', 0.034, 0.034, 0.018, sx, 1.035, sz, { rz: 1.35, seg: 9 });
    kit.cyl('accentBone', 0.02, 0.02, 0.02, sx, 1.035, sz, { rz: 1.35, seg: 8 });
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    kit.crystal(i % 2 ? 'accentGreen' : 'woodLight', 0.032, 0.045, 6.0 + Math.cos(a) * 0.045, 1.035, 8.84 + Math.sin(a) * 0.04, { rz: a, sy: 0.4 });
  }
  // Грибы, хлеб на салфетке, скалка.
  for (const [mx, mz, s] of [[6.67, 9.06, 1], [6.75, 9.12, 0.78]]) {
    kit.cyl('accentBone', 0.02 * s, 0.026 * s, 0.07 * s, mx, 1.005 + 0.035 * s, mz, { seg: 7 });
    kit.sphere('woodLight', 0.055 * s, mx, 1.045 + 0.06 * s, mz, { ws: 8, hs: 5, sy: 0.55 });
  }
  kit.box('fabricCream', 0.46, 0.012, 0.34, 6.98, 0.986, 9.07, { ry: 0.12 });
  kit.sphere('accentGold', 0.13, 6.98, 1.065, 9.07, { ws: 12, hs: 8, sx: 1.32, sy: 0.66, sz: 0.82, ry: 0.2 });
  for (const off of [-0.07, 0, 0.07]) kit.box('woodDark', 0.018, 0.014, 0.13, 6.98 + off, 1.148 - Math.abs(off) * 0.16, 9.07, { ry: 0.2, rz: 0.5 });
  for (let i = 0; i < 5; i++) kit.sphere('accentBone', 0.011, 6.86 + rng() * 0.26, 0.995, 8.93 + rng() * 0.22, { ws: 5, hs: 4 });
  kit.cyl('woodLight', 0.036, 0.036, 0.44, 6.56, 1.02, 9.27, { rz: Math.PI / 2, seg: 10 });
  for (const s of [-1, 1]) kit.cyl('woodDark', 0.02, 0.024, 0.11, 6.56 + s * 0.275, 1.02, 9.27, { rz: Math.PI / 2, seg: 8 });
  // Миска с томатами и огурцом, пара луковиц, соль, кувшин.
  kit.cyl('woodLight', 0.17, 0.11, 0.1, 5.42, 1.03, 8.27, { seg: 12 });
  kit.torus('woodLight', 0.17, 0.014, 5.42, 1.08, 8.27, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  for (const [tx, tz] of [[5.37, 8.25], [5.47, 8.3], [5.4, 8.34]]) kit.sphere('accentRed', 0.055, tx, 1.1, tz, { ws: 8, hs: 6, sy: 0.9 });
  kit.cyl('accentGreen', 0.032, 0.032, 0.21, 5.49, 1.115, 8.2, { rz: 1.2, ry: 0.5, seg: 7 });
  for (const [ox, oz] of [[5.64, 8.22], [5.72, 8.26]]) {
    kit.sphere('accentGold', 0.058, ox, 1.04, oz, { ws: 8, hs: 6, sy: 0.9 });
    kit.cone('woodLight', 0.02, 0.07, ox + 0.01, 1.105, oz, { rz: 0.35, seg: 5 });
  }
  kit.cyl('woodLight', 0.062, 0.048, 0.075, 6.91, 1.03, 8.6, { seg: 10 });
  kit.sphere('accentBone', 0.05, 6.91, 1.065, 8.6, { ws: 8, hs: 5, sy: 0.55 });
  kit.cyl('stoneLight', 0.065, 0.08, 0.22, 7.35, 1.09, 8.74, { seg: 10 });
  kit.cyl('stoneLight', 0.045, 0.066, 0.06, 7.35, 1.23, 8.74, { seg: 10 });
  kit.torus('woodDark', 0.058, 0.014, 7.405, 1.12, 8.74, { ry: 0.2, arc: Math.PI * 1.1, tubular: 10, radial: 4 });
  kit.cyl('woodLight', 0.032, 0.04, 0.03, 7.35, 1.27, 8.74, { seg: 8 });
  // --- Свеча памяти на столе (точка из CANDLES.kitchen.point) ---
  const C = [CANDLES.kitchen.point[0], 0.98, CANDLES.kitchen.point[2]];
  kit.cyl('brass', 0.085, 0.095, 0.028, C[0], C[1] + 0.014, C[2], { seg: 14 });
  kit.torus('brass', 0.088, 0.014, C[0], C[1] + 0.028, C[2], { rx: Math.PI / 2, tubular: 14, radial: 5 });
  kit.cyl('brass', 0.026, 0.05, 0.07, C[0], C[1] + 0.066, C[2], { seg: 10 });
  kit.sphere('brass', 0.035, C[0], C[1] + 0.1, C[2], { ws: 8, hs: 5 });
  kit.cyl('brass', 0.06, 0.032, 0.055, C[0], C[1] + 0.135, C[2], { seg: 10 });
  kit.cyl('candleWax', 0.029, 0.034, 0.15, C[0], C[1] + 0.225, C[2], { seg: 10 });
  kit.sphere('candleWax', 0.02, C[0] + 0.028, C[1] + 0.205, C[2] + 0.012, { ws: 6, hs: 4, sy: 1.6 });
  kit.box('ink', 0.008, 0.045, 0.008, C[0], C[1] + 0.318, C[2]);
  const candleFlame = createFlame(mats, C[0], C[1] + 0.33, C[2], 1.0);
  const candleGlow = createGlow(mats, C[0], C[1] + 0.42, C[2], 0.9, 0.58, 'warm');
  group.add(candleFlame, candleGlow);
  // Динамический кусок сыра: при takeCheese() растворяется в руке.
  const cheeseGroup = new THREE.Group();
  cheeseGroup.name = 'cheese-wedge';
  cheeseGroup.position.set(CHEESE.x, CHEESE.y, CHEESE.z);
  const wedge = new THREE.Mesh(new THREE.CylinderGeometry(CHEESE.r + 0.002, CHEESE.r + 0.002, CHEESE.h, 6, 1, false, -Math.PI * 0.75, Math.PI * 0.5), goldMat);
  cheeseGroup.add(wedge);
  for (const th of [-Math.PI * 0.75, -Math.PI * 0.25]) {
    const face = new THREE.Mesh(new THREE.BoxGeometry(CHEESE.r, CHEESE.h, 0.008), goldMat);
    face.position.set(Math.sin(th) * CHEESE.r * 0.5, 0, Math.cos(th) * CHEESE.r * 0.5);
    face.rotation.y = th - Math.PI / 2;
    cheeseGroup.add(face);
  }
  group.add(cheeseGroup);
  // 2. Очаг на восточной стене [10.80…11.80, 8.60…11.10] и котёл
  kit.box('stone', 0.98, 0.10, 2.56, 11.31, 0.05, 9.85, { uv: [0.5, 1.3] });
  const courses = [[0.16, 0.32, 10.84, 'stone'], [0.47, 0.30, 10.90, 'stoneLight'], [0.78, 0.32, 10.86, 'stone'], [1.09, 0.30, 10.92, 'brick'], [1.39, 0.30, 10.86, 'stone'], [1.68, 0.28, 10.90, 'stoneLight']];
  for (const side of [-1, 1]) {
    const zc = side < 0 ? 8.92 : 10.78;
    for (const [cy, ch, x0, mk] of courses) kit.box(mk, 11.78 - x0, ch, 0.64 - (x0 - 10.84) * 0.7, (x0 + 11.78) / 2, cy, zc, { uv: [0.46, 0.3] });
    for (let i = 0; i < 6; i++) kit.box(i % 2 ? 'stoneLight' : 'stone', 0.2, 0.23, 0.15, 10.87, 0.19 + i * 0.31, zc + side * 0.25, { ry: side * 0.05 });
  }
  // Топка: тёмная ниша, сводчатая арка из клинчатых камней.
  kit.box('stone', 0.1, 1.8, 1.22, 11.72, 0.95, 9.85, { uv: [0.5, 0.9] });
  kit.box('ink', 0.02, 1.26, 0.88, 11.665, 0.77, 9.85);
  for (const s of [-1, 1]) kit.box('stone', 0.82, 1.78, 0.085, 11.33, 0.95, 9.85 + s * 0.575, { uv: [0.4, 0.85] });
  kit.box('stone', 0.82, 0.1, 1.24, 11.33, 1.86, 9.85);
  kit.box('stone', 0.86, 0.26, 1.5, 11.37, 1.87, 9.85, { uv: [0.43, 0.13] });
  kit.torus('brick', 0.61, 0.085, 10.88, 1.22, 9.85, { ry: Math.PI / 2, arc: Math.PI, radial: 6, tubular: 18 });
  for (let i = 0; i < 7; i++) {
    const a = 0.2 + i * (Math.PI - 0.4) / 6;
    kit.box(i % 2 ? 'stoneLight' : 'stone', 0.17, 0.19, 0.155, 10.87, 1.22 + Math.sin(a) * 0.61, 9.85 - Math.cos(a) * 0.61, { rx: a - Math.PI / 2 });
  }
  kit.box('stoneLight', 0.24, 0.24, 0.22, 10.85, 1.87, 9.85, { rx: 0.02 });
  kit.crystal('stoneLight', 0.08, 0.12, 10.84, 2.0, 9.85, { sy: 1, rz: 0.2 });
  // Топка изнутри: поленья и угли.
  for (const [lz, ly, lr] of [[9.5, 0.22, 0.062], [9.72, 0.24, 0.068], [10.02, 0.2, 0.058], [10.24, 0.24, 0.064], [9.86, 0.34, 0.06]]) {
    kit.cyl('woodDark', lr, lr * 0.9, 0.64, 11.28, ly, lz, { rz: Math.PI / 2, seg: 8, uv: [0.4, 0.2] });
    kit.cyl('ink', lr * 0.92, lr * 0.92, 0.012, 10.955, ly, lz, { rz: Math.PI / 2, seg: 8 });
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.2 + 0.4, rr = 0.12 + (i % 4) * 0.1;
    kit.crystal('ember', 0.045 + (i % 3) * 0.015, 0.07, 11.3 + Math.cos(a) * rr * 0.7, 0.205, 9.85 + Math.sin(a) * rr * 1.2, { rz: a });
  }
  // Каминная полка, резные консоли и дымоход.
  for (const cz of [8.76, 10.94]) kit.box('woodDark', 0.22, 0.22, 0.16, 10.85, 1.83, cz);
  kit.box('woodDark', 1.16, 0.14, 2.74, 11.25, 2.02, 9.85, { uv: [0.58, 1.37] });
  kit.box('wood', 0.07, 0.1, 2.66, 10.7, 1.975, 9.85, { uv: [0.1, 1.3] });
  kit.box('woodDark', 0.84, 0.62, 2.22, 11.38, 2.4, 9.85, { uv: [0.42, 1.11] });
  kit.box('stoneLight', 0.9, 0.1, 2.3, 11.35, 2.76, 9.85, { uv: [0.45, 1.15] });
  kit.box('brick', 0.62, 0.79, 1.56, 11.49, 3.205, 9.85, { uv: [0.31, 0.4] });
  kit.box('stone', 0.08, 0.35, 0.16, 11.06, 2.9, 9.85);
  // Медные сковороды на крюках перед дымоходом.
  for (const [pz, pr, py] of [[9.16, 0.16, 2.33], [9.72, 0.2, 2.28], [10.3, 0.145, 2.35]]) {
    kit.cyl('brass', pr, pr, 0.035, 10.93, py, pz, { rz: Math.PI / 2, seg: 14 });
    kit.torus('brass', pr, 0.016, 10.94, py, pz, { ry: Math.PI / 2, radial: 5, tubular: 16 });
    kit.cyl('metal', pr * 0.7, pr * 0.7, 0.038, 10.925, py, pz, { rz: Math.PI / 2, seg: 12 });
    kit.box('metal', 0.028, 0.24, 0.045, 10.93, py + pr + 0.14, pz);
    kit.torus('metal', 0.032, 0.01, 10.93, py + pr + 0.27, pz, { tubular: 8, radial: 4 });
    kit.cyl('metal', 0.012, 0.012, 0.09, 10.95, py + pr + 0.33, pz, { seg: 5 });
  }
  // Утварь на каминной полке (y = 2.09).
  kit.cyl('brass', 0.075, 0.085, 0.025, 10.93, 2.105, 8.72, { seg: 12 });
  kit.cyl('brass', 0.02, 0.04, 0.1, 10.93, 2.16, 8.72, { seg: 8 });
  kit.cyl('brass', 0.05, 0.026, 0.045, 10.93, 2.23, 8.72, { seg: 8 });
  kit.cyl('candleWax', 0.027, 0.032, 0.15, 10.93, 2.32, 8.72, { seg: 9 });
  crock(kit, 11.14, 2.09, 9.16, { r: 0.11, h: 0.27, mat: 'stoneLight', band: 'fabricBlue' });
  kit.sphere('metal', 0.15, 11.05, 2.24, 9.86, { ws: 12, hs: 8, sy: 0.85 });
  kit.cyl('metal', 0.075, 0.11, 0.05, 11.05, 2.37, 9.86, { seg: 10 });
  kit.sphere('brass', 0.028, 11.05, 2.41, 9.86, { ws: 8, hs: 5 });
  kit.torus('metal', 0.12, 0.018, 11.05, 2.45, 9.86, { arc: Math.PI, tubular: 12, radial: 5 });
  kit.beam('metal', 10.95, 2.25, 9.86, 10.78, 2.34, 9.86, 0.05, { depth: 0.045 });
  kit.beam('metal', 10.78, 2.34, 9.86, 10.74, 2.4, 9.86, 0.04, { depth: 0.04 });
  for (const [jx, jz, jh, jc] of [[11.15, 10.42, 0.22, 'stoneLight'], [11.0, 10.7, 0.17, 'accentGold'], [11.26, 10.76, 0.2, 'stoneLight']]) {
    kit.cyl(jc, 0.05, 0.07, jh, jx, 2.09 + jh / 2, jz, { seg: 9 });
    kit.cyl('woodLight', 0.035, 0.045, 0.03, jx, 2.09 + jh + 0.015, jz, { seg: 8 });
    kit.box('paper', 0.075, 0.055, 0.012, jx - 0.065, 2.09 + jh * 0.55, jz);
  }
  // Поленница к северу от очага (вне маршрута мышей).
  for (const [lz, ly, lr] of [[8.24, 0.075, 0.062], [8.38, 0.075, 0.058], [8.52, 0.075, 0.06], [8.31, 0.19, 0.058], [8.45, 0.19, 0.06], [8.38, 0.3, 0.055]]) {
    kit.cyl(lr > 0.059 ? 'wood' : 'woodDark', lr, lr * 0.93, 0.62, 11.42, ly, lz, { rz: Math.PI / 2, seg: 8, uv: [0.45, 0.2] });
    kit.cyl('woodLight', lr * 0.82, lr * 0.82, 0.016, 11.105, ly, lz, { rz: Math.PI / 2, seg: 8 });
  }
  for (const [kx, kz] of [[11.14, 8.17], [11.3, 8.15], [11.58, 8.16]]) kit.cyl('woodDark', 0.015, 0.018, 0.4, kx, 0.06, kz, { rz: 1.15, ry: 0.4, seg: 5 });
  addCollider(colliders, 10.80, 11.8, 8.60, 9.62, 'kitchen-hearth-n'); addCollider(colliders, 10.86, 11.8, 10.90, 11.10, 'kitchen-hearth-s'); addCollider(colliders, 10.96, 11.8, 9.62, 10.90, 'kitchen-hearth-mouth'); // проём топки и южный угол утоплены: маршрут kitchen-east проходит с зазором ≥0.11 м
  addCollider(colliders, 11.06, 11.8, 8.12, 8.6, 'kitchen-logs');
  // --- Котёл на крюке ---
  const CX = CAULDRON.x, CZ = CAULDRON.z;
  kit.box('metal', 0.07, 0.38, 0.24, 10.93, 2.46, CZ);
  kit.box('metal', 0.05, 0.07, 0.34, 10.89, 2.61, CZ);
  kit.beam('metal', 10.92, 2.6, CZ, 9.72, 2.26, CZ, 0.065, { depth: 0.062 });
  kit.beam('metal', 10.92, 2.1, CZ, 10.48, 2.5, CZ, 0.035, { depth: 0.04 });
  kit.torus('metal', 0.07, 0.02, 9.71, 2.24, CZ, { tubular: 12, radial: 5 });
  kit.cyl('metal', 0.022, 0.022, 0.09, 9.73, 2.22, CZ, { seg: 7 });
  for (let i = 0; i < 8; i++) {
    const ly = 2.165 - i * 0.07;
    kit.torus('metal', 0.042, 0.012, 9.75, ly, CZ, i % 2 ? { ry: Math.PI / 2, tubular: 10, radial: 4 } : { tubular: 10, radial: 4 });
  }
  kit.torus('metal', 0.038, 0.011, 9.75, 1.6, CZ, { ry: Math.PI / 2, tubular: 10, radial: 4 });
  kit.torus('metal', 0.37, 0.023, CX, 1.17, CZ, { arc: Math.PI, tubular: 16, radial: 5 });
  kit.cyl('metal', 0.37, 0.29, 0.42, CX, 0.96, CZ, { seg: 18, uv: [1.2, 0.4] });
  kit.sphere('metal', 0.29, CX, 0.755, CZ, { ws: 16, hs: 8, sy: 0.5 });
  kit.torus('metal', 0.375, 0.032, CX, 1.17, CZ, { rx: Math.PI / 2, tubular: 20, radial: 5 });
  kit.torus('metal', 0.35, 0.018, CX, 0.98, CZ, { rx: Math.PI / 2, tubular: 20, radial: 4 });
  kit.torus('metal', 0.305, 0.014, CX, 0.83, CZ, { rx: Math.PI / 2, tubular: 18, radial: 4 });
  for (const a of [0.5, 2.6, 4.7]) kit.box('metal', 0.06, 0.07, 0.05, CX + Math.cos(a) * 0.35, 1.13, CZ + Math.sin(a) * 0.35, { ry: -a });
  // Варево: тёмная поверхность и плавающие кусочки.
  const soup = kit.mesh('accentGreen', new THREE.CircleGeometry(0.338, 20), CX, 1.158, CZ, { rx: -Math.PI / 2 });
  group.add(soup);
  for (const [ox, oz, m, hh] of [[-0.12, 0.05, 'accentGold', 0.05], [0.1, -0.08, 'accentBone', 0.045], [0.03, 0.14, 'accentRed', 0.04], [0.16, 0.1, 'fabricGreen', 0.04], [-0.06, -0.15, 'accentGold', 0.045], [-0.19, -0.08, 'accentGreen', 0.045]]) {
    kit.crystal(m, 0.032, hh, CX + ox, 1.162, CZ + oz, { sy: 0.55, rz: ox * 3 });
  }
  // Угли и камни под котлом.
  kit.cyl('stone', 0.26, 0.31, 0.03, EMBER.x, 0.015, EMBER.z, { seg: 14 });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + 0.25;
    kit.crystal(i % 3 === 0 ? 'stoneLight' : (i % 3 === 1 ? 'stone' : 'mossStone'), 0.075 + (i % 3) * 0.012, 0.1, EMBER.x + Math.cos(a) * EMBER.r, 0.045, EMBER.z + Math.sin(a) * EMBER.r, { sy: 0.8, rz: a + i, sx: 1.15 });
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3, rr = 0.08 + (i % 4) * 0.052;
    kit.crystal('ember', 0.042 + (i % 3) * 0.012, 0.065, EMBER.x + Math.cos(a) * rr, 0.052, EMBER.z + Math.sin(a) * rr, { rz: a, sy: 0.7 });
  }
  addCollider(colliders, 9.66, 10.30, 10.20, 10.84, 'kitchen-ember-bed');
  // 3. Динамика огня, котла, пара и половника
  const fires = [];
  const addFire = (x, y, z, scale, strength, phase, glowSize, glowOpacity, glowY) => {
    const fl = createFlame(mats, x, y, z, scale);
    const gl = createGlow(mats, x, y + (glowY ?? 0.12), z, glowSize ?? 0.7, glowOpacity ?? 0.3, 'warm');
    group.add(fl, gl);
    fires.push({ fl, gl, strength, phase });
  };
  addFire(11.14, 0.25, 9.48, 0.9, 1.0, 0.3, 1.2, 0.26, 0.25);
  addFire(11.2, 0.27, 9.72, 1.15, 1.05, 1.7, 1.5, 0.3, 0.25);
  addFire(11.12, 0.25, 9.94, 1.0, 1.0, 2.9, 1.4, 0.28, 0.25);
  addFire(11.22, 0.25, 10.16, 1.2, 1.08, 4.1, 1.5, 0.3, 0.25);
  addFire(11.13, 0.25, 10.36, 0.85, 0.95, 5.3, 1.1, 0.25, 0.25);
  const hearthHalo = createGlow(mats, 10.8, 1.02, 9.85, 2.3, 0.28, 'warm');
  group.add(hearthHalo);
  addFire(9.9, 0.16, 10.43, 0.72, 0.85, 1.1, 0.9, 0.26, 0.15);
  addFire(10.03, 0.16, 10.56, 0.9, 0.9, 2.5, 1.1, 0.28, 0.15);
  addFire(9.96, 0.15, 10.65, 0.62, 0.8, 4.0, 0.8, 0.22, 0.15);
  const potHalo = createGlow(mats, 9.96, 0.5, 10.5, 1.7, 0.3, 'warm');
  group.add(potHalo);
  const mantelCandle = createFlame(mats, 10.93, 2.405, 8.72, 0.82);
  const mantelGlow = createGlow(mats, 10.93, 2.48, 8.72, 0.7, 0.42, 'warm');
  group.add(mantelCandle, mantelGlow);
  // Пар: пул спрайтов (каждый со своим клоном материала из createGlow).
  const steam = [], steamBase = 0.15;
  for (let i = 0; i < 12; i++) {
    const s = createGlow(mats, CX, 1.2, CZ, 0.3, steamBase, 'warm');
    s.renderOrder = 6;
    group.add(s);
    steam.push({ sp: s, phase: i / 12 + rng() * 0.05, period: 3.0 + (i % 4) * 0.42, dx: (rng() - 0.5) * 0.42, dz: -0.2 - rng() * 0.35, size: 0.24 + rng() * 0.14 });
  }
  // Пузыри на поверхности варева.
  const bubbleGeo = new THREE.SphereGeometry(1, 7, 5);
  const bubbles = [];
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, rr = 0.05 + rng() * 0.22;
    const bm = new THREE.Mesh(bubbleGeo, i % 3 === 0 ? matOf(mats, 'accentBone', 0xe6d6a8) : goldMat);
    bm.name = 'cauldron-bubble';
    group.add(bm);
    bubbles.push({ m: bm, phase: rng(), period: 1.1 + rng() * 1.4, ox: Math.cos(a) * rr, oz: Math.sin(a) * rr, size: 0.024 + rng() * 0.028 });
  }
  // Половник: деревянная ручка, латунная обойма, железный черпак.
  const ladle = new THREE.Group();
  ladle.name = 'ladle';
  const woodDarkMat = matOf(mats, 'woodDark', 0x3a2418);
  const ladleHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.026, 0.62, 8), woodDarkMat);
  ladleHandle.position.y = 0.29;
  const ladleFerrule = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.05, 8), matOf(mats, 'brass', 0xb08d3f));
  ladleFerrule.position.y = 0.02;
  const ladleBowl = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 6, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), matOf(mats, 'metal', 0x6f777b));
  ladleBowl.position.y = -0.006;
  ladleBowl.rotation.x = Math.PI;
  ladle.add(ladleHandle, ladleFerrule, ladleBowl);
  group.add(ladle);
  const LADLE_REST = { x: 9.92, y: 1.115, z: 10.4 }, LADLE_ROT = { x: -0.3, z: -0.62 };
  // 4. Буфет у западной стены (2.60…3.30, 5.60…8.10)
  kit.box('woodDark', 0.62, 0.1, 2.38, 2.92, 0.05, 6.85);
  kit.box('wood', 0.58, 0.82, 2.32, 2.9, 0.51, 6.85, { uv: [0.3, 1.16] });
  kit.box('woodDark', 0.68, 0.075, 2.46, 2.94, 0.9575, 6.85, { uv: [0.34, 1.23] });
  for (const dz of [-0.62, 0, 0.62]) {
    kit.box('wood', 0.035, 0.62, 0.56, 3.2, 0.52, 6.85 + dz);
    kit.box('woodLight', 0.025, 0.48, 0.44, 3.223, 0.52, 6.85 + dz);
    kit.box('wood', 0.03, 0.34, 0.32, 3.238, 0.52, 6.85 + dz);
    kit.sphere('brass', 0.025, 3.245, 0.52, 6.85 + dz + 0.22, { ws: 8, hs: 5 });
    kit.box('ink', 0.012, 0.045, 0.022, 3.24, 0.42, 6.85 + dz + 0.22);
    for (const hy of [0.3, 0.74]) kit.box('metal', 0.025, 0.09, 0.03, 3.225, hy, 6.85 + dz - 0.27);
  }
  kit.box('woodDark', 0.05, 1.74, 2.34, 2.65, 1.865, 6.85);
  for (const sz of [5.7, 8.0]) kit.box('woodDark', 0.34, 1.74, 0.05, 2.84, 1.865, sz);
  for (const sy of [1.48, 1.96, 2.44]) kit.box('wood', 0.34, 0.045, 2.3, 2.83, sy, 6.85, { uv: [0.17, 1.15] });
  kit.box('woodDark', 0.44, 0.08, 2.46, 2.87, 2.7, 6.85, { uv: [0.22, 1.2] });
  kit.box('wood', 0.46, 0.03, 2.5, 2.88, 2.75, 6.85);
  for (const bz of [5.78, 7.92]) { kit.box('woodDark', 0.28, 0.035, 0.05, 2.78, 1.455, bz); kit.box('woodDark', 0.28, 0.035, 0.05, 2.78, 1.935, bz); }
  const S1 = 1.5025, S2 = 1.9825, S3 = 2.4625, DX = 2.85;
  jar(kit, DX, S1, 5.92, { r: 0.072, h: 0.17, body: 'stoneLight', lid: 'brass', label: 'paper', faceX: true });
  jar(kit, DX, S1, 6.1, { r: 0.058, h: 0.14, body: 'accentBone', lid: 'woodDark', faceX: true });
  bottle(kit, DX, S1, 6.3, { r: 0.04, h: 0.17, body: 'accentGreen' });
  bottle(kit, DX, S1, 6.43, { r: 0.036, h: 0.2, body: 'woodDark' });
  jar(kit, DX, S1, 6.64, { r: 0.064, h: 0.19, body: 'accentGold', lid: 'woodDark', label: 'paper', faceX: true });
  stackPlates(kit, DX, S1, 6.9, { r: 0.105, n: 4, mat: 'accentBone' });
  stackPlates(kit, DX, S1, 7.14, { r: 0.088, n: 3, mat: 'stoneLight' });
  jar(kit, DX, S1, 7.37, { r: 0.06, h: 0.15, body: 'accentBone', lid: 'brass', faceX: true });
  bottle(kit, DX, S1, 7.56, { r: 0.038, h: 0.18, body: 'fabricGreen' });
  stackPlates(kit, DX, S1, 7.78, { r: 0.075, n: 4, mat: 'accentBone' });
  crock(kit, DX, S2, 5.98, { r: 0.09, h: 0.27, mat: 'stoneLight', band: 'fabricRed' });
  jar(kit, DX, S2, 6.22, { r: 0.07, h: 0.2, body: 'accentGold', lid: 'brass', label: 'paper', faceX: true });
  bottle(kit, DX, S2, 6.43, { r: 0.04, h: 0.21, body: 'woodDark' });
  bottle(kit, DX, S2, 6.56, { r: 0.034, h: 0.18, body: 'accentGreen' });
  kit.cyl('fabricBlue', 0.062, 0.066, 0.19, DX, S2 + 0.095, 6.77, { seg: 10 });
  kit.cyl('brass', 0.06, 0.067, 0.03, DX, S2 + 0.2, 6.77, { seg: 10 });
  kit.box('paper', 0.012, 0.08, 0.08, DX + 0.064, S2 + 0.09, 6.77);
  crock(kit, DX, S2, 7.02, { r: 0.075, h: 0.2, mat: 'accentBone', knob: 'woodDark' });
  jar(kit, DX, S2, 7.25, { r: 0.068, h: 0.16, body: 'stoneLight', lid: 'woodDark', faceX: true });
  stackPlates(kit, DX, S2, 7.5, { r: 0.095, n: 5, mat: 'accentBone' });
  jar(kit, DX, S2, 7.75, { r: 0.06, h: 0.14, body: 'accentGold', lid: 'brass', faceX: true });
  hangHerbStatic(kit, 3.0, S2 - 0.02, 7.9, 0.27, rng, 0.07);
  kit.cyl('woodLight', 0.17, 0.13, 0.15, DX, S3 + 0.075, 6.06, { seg: 12 });
  kit.torus('woodDark', 0.17, 0.014, DX, S3 + 0.15, 6.06, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.torus('woodDark', 0.13, 0.014, DX, S3 + 0.03, 6.06, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.torus('woodLight', 0.14, 0.016, DX, S3 + 0.25, 6.06, { ry: 0.2, arc: Math.PI, tubular: 12, radial: 4 });
  kit.box('fabricCream', 0.06, 0.12, 0.12, DX + 0.07, S3 + 0.18, 6.0, { rz: 0.4 });
  kit.cyl('stoneLight', 0.055, 0.075, 0.25, DX, S3 + 0.125, 6.5, { seg: 10 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.3;
    kit.beam('woodDark', DX, S3 + 0.24, 6.5, DX + Math.cos(a) * 0.13, S3 + 0.52 + (i % 2) * 0.06, 6.5 + Math.sin(a) * 0.11, 0.014, { depth: 0.014 });
    kit.crystal(i % 2 ? 'accentGold' : 'woodLight', 0.04, 0.09, DX + Math.cos(a) * 0.14, S3 + 0.54 + (i % 2) * 0.06, 6.5 + Math.sin(a) * 0.12, { rz: a });
  }
  crock(kit, DX, S3, 6.9, { r: 0.105, h: 0.25, mat: 'stoneLight', band: 'fabricGreen' });
  jar(kit, DX, S3, 7.16, { r: 0.068, h: 0.17, body: 'accentGold', lid: 'woodDark', faceX: true });
  stackPlates(kit, DX, S3, 7.42, { r: 0.1, n: 3, mat: 'stoneLight' });
  crock(kit, DX, S3, 7.72, { r: 0.08, h: 0.2, mat: 'accentBone', knob: 'brass' });
  // Столешница буфета (y = 0.995).
  kit.box('fabricCream', 0.34, 0.012, 1.2, 2.95, 1.0, 6.75);
  kit.box('fabricRed', 0.345, 0.014, 0.07, 2.948, 1.002, 6.24);
  kit.cyl('stoneLight', 0.1, 0.09, 0.25, 2.95, 1.13, 6.02, { seg: 12 });
  kit.torus('stoneLight', 0.095, 0.016, 2.95, 1.255, 6.02, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  for (const [ex, ez] of [[0.06, -0.1], [-0.05, 0.09]]) {
    kit.beam('woodLight', 2.95, 1.12, 6.02, 2.95 - ex, 1.56, 6.02 + ez, 0.03, { depth: 0.03 });
    kit.sphere('woodLight', 0.045, 2.95 - ex, 1.58, 6.02 + ez, { ws: 7, hs: 5, sy: 0.5, rz: 0.4 });
  }
  kit.beam('metal', 2.95, 1.12, 6.0, 2.9, 1.52, 5.96, 0.014, { depth: 0.022 });
  kit.cyl('woodLight', 0.19, 0.11, 0.13, 2.95, 1.065, 6.48, { seg: 14 });
  for (const [ax, az] of [[2.88, 6.42], [3.02, 6.45], [2.96, 6.55], [2.87, 6.52], [3.03, 6.54]]) kit.sphere('accentRed', 0.06, ax, 1.14, az, { ws: 8, hs: 6, sy: 0.9 });
  for (const [ax, az] of [[2.9, 6.39], [2.96, 6.55]]) kit.sphere('accentGold', 0.055, ax, 1.155, az, { ws: 8, hs: 6, sy: 0.92 });
  kit.cyl('stoneLight', 0.17, 0.13, 0.07, 2.95, 1.035, 6.94, { seg: 14 });
  kit.sphere('accentGold', 0.14, 2.95, 1.075, 6.94, { ws: 12, hs: 6, sy: 0.42 });
  for (let i = 0; i < 4; i++) kit.box('woodDark', 0.022, 0.014, 0.14, 2.95 + (i - 1.5) * 0.05, 1.127 - Math.abs(i - 1.5) * 0.012, 6.94, { rz: 0.5, ry: 0.25 });
  stackPlates(kit, 2.95, 1.0, 7.36, { r: 0.13, n: 5, mat: 'accentBone' });
  jar(kit, 2.94, 1.0, 7.64, { r: 0.062, h: 0.16, body: 'stoneLight', lid: 'brass', label: 'paper', faceX: true });
  kit.cyl('accentGold', 0.045, 0.07, 0.2, 2.95, 1.1, 7.84, { seg: 9 });
  kit.cyl('woodLight', 0.03, 0.04, 0.035, 2.95, 1.215, 7.84, { seg: 8 });
  addCollider(colliders, 2.6, 3.3, 5.6, 8.1, 'kitchen-dresser');
  // =====================================================================
  // 5. Южная стена: буфеты под окнами (x≈5.4 и x≈9.3) и полки в простенках.
  //    Верхние полки не поднимаются в зоны окон (y 1.85…3.35).
  // =====================================================================
  // --- Юго-западный буфет: база 3.08…5.98, верхние полки 3.12…4.68 ---
  kit.box('woodDark', 2.86, 0.1, 0.44, 4.53, 0.05, 13.0);
  kit.box('wood', 2.82, 0.8, 0.42, 4.53, 0.5, 13.01, { uv: [1.41, 0.4] });
  kit.box('woodDark', 2.94, 0.07, 0.5, 4.53, 0.935, 12.985, { uv: [1.47, 0.25] });
  for (const dx of [-0.66, 0.66]) {
    kit.box('wood', 0.94, 0.58, 0.035, 4.53 + dx, 0.49, 12.79);
    kit.box('woodLight', 0.72, 0.4, 0.022, 4.53 + dx, 0.49, 12.77);
    kit.box('wood', 0.54, 0.26, 0.026, 4.53 + dx, 0.49, 12.757);
    kit.sphere('brass', 0.026, 4.53 + dx * 0.28, 0.49, 12.742, { ws: 8, hs: 5 });
    for (const hy of [0.28, 0.7]) kit.box('metal', 0.03, 0.09, 0.03, 4.53 + dx * 1.36, hy, 12.77);
  }
  kit.box('woodDark', 1.56, 1.72, 0.045, 3.9, 1.86, 13.175);
  for (const sx of [3.12, 4.68]) kit.box('woodDark', 0.05, 1.72, 0.34, sx, 1.86, 13.02);
  for (const sy of [1.48, 1.96, 2.44]) kit.box('wood', 1.54, 0.045, 0.32, 3.9, sy, 13.015, { uv: [0.77, 0.16] });
  kit.box('woodDark', 1.68, 0.075, 0.38, 3.9, 2.68, 13.0, { uv: [0.84, 0.19] });
  const A1 = 1.5025, A2 = 1.9825, A3 = 2.4625, AZ = 13.0;
  jar(kit, 3.3, A1, AZ, { r: 0.07, h: 0.17, body: 'stoneLight', lid: 'brass', label: 'paper' });
  jar(kit, 3.48, A1, AZ, { r: 0.058, h: 0.14, body: 'accentBone', lid: 'woodDark' });
  bottle(kit, 3.64, A1, AZ, { r: 0.04, h: 0.18, body: 'accentGreen' });
  bottle(kit, 3.76, A1, AZ, { r: 0.035, h: 0.2, body: 'woodDark' });
  jar(kit, 3.96, A1, AZ, { r: 0.066, h: 0.19, body: 'accentGold', lid: 'woodDark', label: 'paper' });
  stackPlates(kit, 4.2, A1, AZ, { r: 0.1, n: 4, mat: 'accentBone' });
  jar(kit, 4.42, A1, AZ, { r: 0.062, h: 0.15, body: 'accentBone', lid: 'brass' });
  bottle(kit, 4.57, A1, AZ, { r: 0.036, h: 0.17, body: 'fabricGreen' });
  crock(kit, 3.34, A2, AZ, { r: 0.11, h: 0.26, mat: 'stoneLight', band: 'fabricRed' });
  jar(kit, 3.6, A2, AZ, { r: 0.072, h: 0.2, body: 'accentGold', lid: 'brass', label: 'paper' });
  kit.cyl('fabricBlue', 0.065, 0.07, 0.2, 3.82, A2 + 0.1, AZ, { seg: 10 });
  kit.cyl('brass', 0.068, 0.07, 0.03, 3.82, A2 + 0.21, AZ, { seg: 10 });
  bottle(kit, 4.0, A2, AZ, { r: 0.042, h: 0.2, body: 'woodDark' });
  bottle(kit, 4.13, A2, AZ, { r: 0.036, h: 0.17, body: 'accentGreen' });
  stackPlates(kit, 4.36, A2, AZ, { r: 0.1, n: 5, mat: 'accentBone' });
  jar(kit, 4.57, A2, AZ, { r: 0.06, h: 0.16, body: 'accentGold', lid: 'woodDark', label: 'paper' });
  hangHerbStatic(kit, 3.74, A2 - 0.02, 12.86, 0.28, rng, 0.07);
  kit.cyl('woodLight', 0.17, 0.13, 0.15, 3.32, A3 + 0.075, AZ, { seg: 12 });
  kit.torus('woodDark', 0.17, 0.014, 3.32, A3 + 0.15, AZ, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.torus('woodLight', 0.14, 0.016, 3.32, A3 + 0.25, AZ, { ry: 0.15, arc: Math.PI, tubular: 12, radial: 4 });
  kit.box('fabricRed', 0.18, 0.1, 0.14, 3.3, A3 + 0.2, 12.98, { rz: 0.18 });
  crock(kit, 3.64, A3, AZ, { r: 0.095, h: 0.25, mat: 'accentBone', band: 'fabricBlue' });
  for (let i = 0; i < 4; i++) {
    kit.box(i % 2 ? 'booksOld' : 'booksWarm', 0.28, 0.05, 0.2, 3.96 + (i % 2) * 0.015, A3 + 0.03 + i * 0.052, AZ, { ry: (i - 1.5) * 0.1 });
    kit.box('paper', 0.25, 0.036, 0.18, 3.955 + (i % 2) * 0.02, A3 + 0.03 + i * 0.052, AZ - 0.01, { ry: (i - 1.5) * 0.1 });
  }
  jar(kit, 4.34, A3, AZ, { r: 0.068, h: 0.18, body: 'accentGold', lid: 'woodDark' });
  kit.cyl('stoneLight', 0.058, 0.078, 0.24, 4.55, A3 + 0.12, AZ, { seg: 10 });
  for (let i = 0; i < 4; i++) kit.beam('woodDark', 4.55, A3 + 0.23, AZ, 4.55 + (i - 1.5) * 0.06, A3 + 0.48 + (i % 2) * 0.05, 12.98 + (i % 2) * 0.05, 0.012, { depth: 0.012 });
  // Столешница юго-западного буфета (y = 0.97), всё низкое — над ней окно.
  crock(kit, 3.36, 0.97, 12.98, { r: 0.12, h: 0.28, mat: 'stoneLight', band: 'fabricGreen' });
  kit.cyl('woodLight', 0.2, 0.15, 0.14, 3.8, 1.04, 12.98, { seg: 12 });
  for (const [ox, oz] of [[3.74, 12.94], [3.86, 12.97], [3.8, 13.04], [3.73, 13.02]]) kit.sphere('accentGold', 0.065, ox, 1.135, oz, { ws: 8, hs: 5, sy: 0.9 });
  stackPlates(kit, 4.2, 0.97, 12.98, { r: 0.12, n: 5, mat: 'accentBone' });
  kit.box('woodLight', 0.4, 0.035, 0.28, 4.64, 0.99, 12.98, { uv: [0.35, 0.25] });
  kit.sphere('accentGold', 0.11, 4.58, 1.07, 12.98, { ws: 12, hs: 7, sx: 1.35, sy: 0.6, sz: 0.8 });
  kit.sphere('accentGold', 0.09, 4.74, 1.055, 12.97, { ws: 10, hs: 6, sx: 1.2, sy: 0.6, sz: 0.8 });
  crock(kit, 5.1, 0.97, 12.98, { r: 0.065, h: 0.24, mat: 'accentBone', knob: 'brass' });
  bottle(kit, 5.32, 0.97, 12.98, { r: 0.045, h: 0.2, body: 'accentGreen' });
  kit.cyl('stoneLight', 0.075, 0.1, 0.23, 5.6, 1.085, 12.98, { seg: 10 });
  kit.torus('stoneLight', 0.07, 0.016, 5.6, 1.205, 12.98, { rx: Math.PI / 2, tubular: 10, radial: 4 });
  addCollider(colliders, 3.06, 6.0, 12.7, 13.2, 'kitchen-cupboard-sw');
  // --- Юго-восточный буфет: база 9.0…11.32 под окном, верхние полки 10.05…11.30 ---
  kit.box('woodDark', 2.34, 0.09, 0.36, 10.16, 0.045, 13.03);
  kit.box('wood', 2.28, 0.76, 0.32, 10.16, 0.46, 13.04, { uv: [1.14, 0.38] });
  kit.box('woodDark', 2.4, 0.07, 0.4, 10.16, 0.875, 13.01, { uv: [1.2, 0.2] });
  for (const dx of [-0.58, 0.58]) {
    kit.box('wood', 0.86, 0.54, 0.035, 10.16 + dx, 0.47, 12.875);
    kit.box('woodLight', 0.64, 0.36, 0.022, 10.16 + dx, 0.47, 12.856);
    kit.box('wood', 0.46, 0.22, 0.026, 10.16 + dx, 0.47, 12.845);
    kit.sphere('brass', 0.024, 10.16 + dx * 0.3, 0.47, 12.836, { ws: 8, hs: 5 });
    for (const hy of [0.28, 0.66]) kit.box('metal', 0.028, 0.08, 0.028, 10.16 + dx * 1.27, hy, 12.855);
  }
  kit.box('woodDark', 1.25, 1.68, 0.045, 10.675, 1.8, 13.175);
  for (const sx of [10.05, 11.3]) kit.box('woodDark', 0.05, 1.68, 0.3, sx, 1.8, 13.03);
  for (const sy of [1.38, 1.84, 2.3]) kit.box('wood', 1.23, 0.045, 0.28, 10.675, sy, 13.04, { uv: [0.62, 0.14] });
  kit.box('woodDark', 1.36, 0.07, 0.34, 10.675, 2.6, 13.02, { uv: [0.68, 0.17] });
  const B1 = 1.4025, B2 = 1.8625, B3 = 2.3225, BZ = 13.04;
  jar(kit, 10.16, B1, BZ, { r: 0.066, h: 0.17, body: 'stoneLight', lid: 'brass', label: 'paper' });
  bottle(kit, 10.32, B1, BZ, { r: 0.036, h: 0.18, body: 'accentGreen' });
  jar(kit, 10.5, B1, BZ, { r: 0.058, h: 0.15, body: 'accentBone', lid: 'woodDark' });
  jar(kit, 10.68, B1, BZ, { r: 0.064, h: 0.2, body: 'accentGold', lid: 'brass', label: 'paper' });
  stackPlates(kit, 10.86, B1, BZ, { r: 0.078, n: 3, mat: 'accentBone' });
  bottle(kit, 11.02, B1, BZ, { r: 0.038, h: 0.2, body: 'woodDark' });
  jar(kit, 11.18, B1, BZ, { r: 0.058, h: 0.16, body: 'fabricRed', lid: 'woodDark' });
  crock(kit, 10.17, B2, BZ, { r: 0.085, h: 0.24, mat: 'stoneLight', band: 'fabricRed' });
  jar(kit, 10.37, B2, BZ, { r: 0.06, h: 0.18, body: 'accentGold', lid: 'woodDark' });
  kit.cyl('fabricGreen', 0.062, 0.064, 0.18, 10.56, B2 + 0.09, BZ, { seg: 10 });
  kit.cyl('brass', 0.066, 0.066, 0.028, 10.56, B2 + 0.19, BZ, { seg: 10 });
  crock(kit, 10.79, B2, BZ, { r: 0.08, h: 0.22, mat: 'accentBone', knob: 'brass', band: 'fabricBlue' });
  jar(kit, 10.99, B2, BZ, { r: 0.058, h: 0.14, body: 'stoneLight', lid: 'brass' });
  jar(kit, 11.15, B2, BZ, { r: 0.052, h: 0.17, body: 'accentGold', lid: 'woodDark' });
  hangHerbStatic(kit, 10.74, B2 - 0.02, 12.9, 0.25, rng, 0.07);
  kit.cyl('woodLight', 0.155, 0.12, 0.15, 10.16, B3 + 0.075, BZ, { seg: 12 });
  kit.torus('woodDark', 0.155, 0.014, 10.16, B3 + 0.15, BZ, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.torus('woodLight', 0.13, 0.016, 10.16, B3 + 0.25, BZ, { ry: 0.15, arc: Math.PI, tubular: 12, radial: 4 });
  for (let i = 0; i < 4; i++) {
    kit.box(i % 2 ? 'booksOld' : 'booksGreen', 0.26, 0.05, 0.19, 10.48 + (i % 2) * 0.015, B3 + 0.03 + i * 0.052, BZ, { ry: (i - 1.5) * 0.08 });
    kit.box('paper', 0.23, 0.036, 0.17, 10.475 + (i % 2) * 0.02, B3 + 0.03 + i * 0.052, BZ - 0.01, { ry: (i - 1.5) * 0.08 });
  }
  crock(kit, 10.82, B3, BZ, { r: 0.085, h: 0.25, mat: 'stoneLight', band: 'fabricGreen' });
  jar(kit, 11.03, B3, BZ, { r: 0.06, h: 0.18, body: 'accentGold', lid: 'brass', label: 'paper' });
  kit.cyl('stoneLight', 0.05, 0.068, 0.22, 11.2, B3 + 0.11, BZ, { seg: 10 });
  for (let i = 0; i < 3; i++) kit.beam('woodDark', 11.2, B3 + 0.21, BZ, 11.2 + (i - 1) * 0.06, B3 + 0.44 + (i % 2) * 0.04, BZ - 0.02, 0.012, { depth: 0.012 });
  // Столешница юго-восточного буфета (y = 0.91).
  kit.box('fabricCream', 0.58, 0.012, 0.3, 9.5, 0.918, 12.98, { ry: 0.05 });
  kit.sphere('accentBone', 0.14, 9.5, 0.965, 12.98, { ws: 12, hs: 7, sx: 1.2, sy: 0.55, sz: 0.9 });
  kit.cyl('woodLight', 0.03, 0.03, 0.4, 9.74, 0.95, 12.96, { rz: Math.PI / 2, ry: 0.2, seg: 8 });
  for (const s of [-1, 1]) kit.cyl('woodDark', 0.017, 0.02, 0.1, 9.74 + s * 0.25 * Math.cos(0.2), 0.95, 12.96 - s * 0.25 * Math.sin(0.2), { rz: Math.PI / 2, seg: 7 });
  kit.cyl('woodLight', 0.15, 0.11, 0.13, 9.98, 0.975, 12.99, { seg: 12 });
  for (const [ox, oz, oc] of [[9.92, 12.95, 'accentGold'], [10.04, 12.98, 'accentRed'], [9.98, 13.04, 'accentGold'], [10.06, 13.05, 'accentGreen']]) kit.sphere(oc, 0.055, ox, 1.05, oz, { ws: 8, hs: 5, sy: 0.9 });
  crock(kit, 10.3, 0.91, 12.99, { r: 0.065, h: 0.24, mat: 'accentBone', knob: 'brass' });
  bottle(kit, 10.52, 0.91, 12.99, { r: 0.044, h: 0.21, body: 'accentGreen' });
  jar(kit, 10.75, 0.91, 12.99, { r: 0.06, h: 0.17, body: 'stoneLight', lid: 'brass', label: 'paper' });
  stackPlates(kit, 10.98, 0.91, 12.99, { r: 0.09, n: 4, mat: 'accentBone' });
  kit.cyl('stoneLight', 0.06, 0.08, 0.22, 11.2, 1.02, 12.99, { seg: 10 });
  addCollider(colliders, 8.98, 11.32, 12.82, 13.2, 'kitchen-cupboard-se');
  // 6. Бочки, мешок, метла, ведро у очага
  const barrel = (bx, bz, r, h, lids) => {
    kit.cyl('wood', r * 0.86, r * 0.82, h, bx, 0.03 + h / 2, bz, { seg: 16, uv: [1.2, h * 0.6] });
    kit.cyl('wood', r, r, h * 0.42, bx, 0.03 + h * 0.5, bz, { seg: 16, uv: [1.3, h * 0.25] });
    for (const hy of [0.08 + (h - 0.08) * 0.16, 0.03 + h * 0.5, 0.03 + h * 0.84]) {
      kit.torus('metal', r * (Math.abs(hy - (0.03 + h * 0.5)) < 0.02 ? 1.005 : 0.92), 0.02, bx, hy, bz, { rx: Math.PI / 2, tubular: 18, radial: 4 });
    }
    kit.cyl('woodDark', r * 0.82, r * 0.82, 0.035, bx, 0.03 + h + 0.005, bz, { seg: 16, uv: [0.8, 0.4] });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.2;
      kit.box('woodDark', 0.035, 0.012, r * 1.5, bx + Math.cos(a) * r * 0.38, 0.03 + h + 0.024, bz + Math.sin(a) * r * 0.38, { ry: -a + 0.6 });
    }
    if (lids) lids(bx, 0.03 + h + 0.025, bz);
  };
  barrel(3.08, 9.62, 0.38, 0.86, (bx, ty, bz) => {
    kit.box('fabricRed', 0.42, 0.025, 0.32, bx, ty + 0.012, bz, { ry: 0.2 });
    kit.box('fabricCream', 0.44, 0.016, 0.05, bx, ty + 0.022, bz - 0.11, { ry: 0.2 });
    kit.cyl('stoneLight', 0.07, 0.085, 0.16, bx + 0.04, ty + 0.1, bz + 0.02, { seg: 10 });
    kit.cyl('woodLight', 0.045, 0.06, 0.025, bx + 0.04, ty + 0.19, bz + 0.02, { seg: 9 });
  });
  barrel(3.12, 10.62, 0.34, 0.72, (bx, ty, bz) => {
    kit.cyl('woodLight', 0.23, 0.18, 0.11, bx, ty + 0.055, bz, { seg: 12 });
    for (const [ox, oz, oc] of [[-0.08, 0.04, 'accentGold'], [0.07, 0.05, 'accentGold'], [0, -0.07, 'woodLight']]) kit.sphere(oc, 0.065, bx + ox, ty + 0.13, bz + oz, { ws: 8, hs: 5, sy: 0.9 });
  });
  addCollider(colliders, 2.68, 3.48, 9.22, 10.02, 'kitchen-barrel-1');
  addCollider(colliders, 2.76, 3.48, 10.28, 10.98, 'kitchen-barrel-2');
  // Мешок муки в углу.
  kit.cyl('fabricCream', 0.2, 0.28, 0.52, 3.05, 0.26, 12.28, { seg: 12, uv: [1, 0.8] });
  kit.sphere('fabricCream', 0.2, 3.05, 0.52, 12.28, { ws: 12, hs: 6, sy: 0.55 });
  kit.torus('woodLight', 0.115, 0.024, 3.05, 0.68, 12.28, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.cyl('fabricCream', 0.135, 0.1, 0.12, 3.06, 0.75, 12.27, { seg: 10 });
  kit.box('fabricRed', 0.2, 0.12, 0.02, 3.05, 0.32, 12.0, { rz: 0.06 });
  kit.box('paper', 0.15, 0.08, 0.014, 3.05, 0.32, 11.985, { rz: 0.06 });
  kit.cyl('fabricCream', 0.15, 0.19, 0.34, 3.42, 0.17, 12.6, { seg: 10 });
  kit.sphere('fabricCream', 0.15, 3.42, 0.35, 12.6, { ws: 10, hs: 5, sy: 0.6 });
  addCollider(colliders, 2.72, 3.42, 11.96, 12.58, 'kitchen-sacks');
  // Метла у западной стены.
  kit.beam('woodLight', 2.86, 0.08, 12.02, 2.77, 1.62, 11.72, 0.045, { depth: 0.045 });
  kit.cyl('woodLight', 0.05, 0.075, 0.12, 2.855, 0.26, 11.99, { rz: 0.06, rx: 0.12, seg: 8 });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698;
    kit.beam(i % 3 ? 'accentGold' : 'woodLight', 2.86 + Math.cos(a) * 0.05, 0.22, 12.0 + Math.sin(a) * 0.05, 2.83 + Math.cos(a) * 0.16, 0.03, 12.02 + Math.sin(a) * 0.16, 0.022, { depth: 0.026 });
  }
  kit.torus('fabricRed', 0.06, 0.016, 2.86, 0.36, 11.98, { rx: Math.PI / 2, tubular: 10, radial: 4 });
  addCollider(colliders, 2.6, 2.98, 11.68, 11.96, 'kitchen-broom');
  // Ведро с тряпкой у очага.
  const WBX = 10.15, WBZ = 8.08;
  kit.cyl('woodLight', 0.2, 0.16, 0.31, WBX, 0.165, WBZ, { seg: 14, uv: [1.1, 0.4] });
  for (const hy of [0.08, 0.25]) kit.torus('metal', 0.185 + (hy - 0.08) * 0.06, 0.014, WBX, hy, WBZ, { rx: Math.PI / 2, tubular: 16, radial: 4 });
  kit.cyl('water', 0.178, 0.178, 0.02, WBX, 0.29, WBZ, { seg: 14 });
  kit.torus('metal', 0.2, 0.012, WBX, 0.32, WBZ, { arc: Math.PI, tubular: 14, radial: 4 });
  for (const lx of [-0.2, 0.2]) kit.box('metal', 0.03, 0.06, 0.035, WBX + lx, 0.33, WBZ);
  kit.box('fabricCream', 0.24, 0.22, 0.03, WBX - 0.1, 0.34, WBZ - 0.19, { rz: 0.22, rx: -0.3 });
  kit.box('fabricBlue', 0.24, 0.05, 0.034, WBX - 0.1, 0.27, WBZ - 0.22, { rz: 0.22, rx: -0.3 });
  addCollider(colliders, 9.92, 10.38, 7.86, 8.3, 'kitchen-bucket');
  // 7. Миска Уголька с подстилкой (6.20, 3.84) и мышиные норки
  kit.plane('fabricGreen', 0.98, 0.68, BOWL.x, 0.012, BOWL.z + 0.03, { rx: -Math.PI / 2, uv: [0.65, 0.45] });
  for (const s of [-1, 1]) {
    kit.box('fabricCream', 0.98, 0.014, 0.05, BOWL.x, 0.015, BOWL.z + 0.03 + s * 0.31);
    kit.box('fabricRed', 0.05, 0.014, 0.68, BOWL.x + s * 0.44, 0.015, BOWL.z + 0.03);
    for (let i = 0; i < 7; i++) kit.box('fabricCream', 0.025, 0.012, 0.075, BOWL.x + s * 0.52, 0.013, BOWL.z - 0.23 + i * 0.087);
  }
  kit.box('wood', 0.64, 0.06, 0.48, BOWL.x, 0.19, BOWL.z, { uv: [0.42, 0.32] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    kit.box('woodDark', 0.075, 0.16, 0.075, BOWL.x + sx * 0.24, 0.085, BOWL.z + sz * 0.17);
    kit.sphere('brass', 0.012, BOWL.x + sx * 0.24, 0.215, BOWL.z + sz * 0.17, { ws: 5, hs: 4 });
  }
  kit.box('woodDark', 0.5, 0.035, 0.03, BOWL.x, 0.1, BOWL.z - 0.17);
  kit.cyl('stoneLight', 0.2, 0.125, 0.145, BOWL.x, 0.2925, BOWL.z, { seg: 16 });
  kit.torus('stoneLight', 0.2, 0.024, BOWL.x, 0.365, BOWL.z, { rx: Math.PI / 2, tubular: 18, radial: 5 });
  kit.torus('fabricRed', 0.168, 0.014, BOWL.x, 0.325, BOWL.z, { rx: Math.PI / 2, tubular: 18, radial: 4 });
  kit.cyl('ink', 0.174, 0.174, 0.012, BOWL.x, 0.34, BOWL.z, { seg: 16 });
  kit.box('accentBone', 0.085, 0.028, 0.018, BOWL.x, 0.235, BOWL.z - 0.168);
  for (const s of [-1, 1]) {
    kit.sphere('accentBone', 0.022, BOWL.x + s * 0.05, 0.243, BOWL.z - 0.173, { ws: 6, hs: 4 });
    kit.sphere('accentBone', 0.022, BOWL.x + s * 0.05, 0.228, BOWL.z - 0.173, { ws: 6, hs: 4 });
  }
  addCollider(colliders, 5.94, 6.46, 3.58, 4.1, 'kitchen-cat-bowl');
  // Сыр в миске (динамика: setBowlCheese).
  const bowlFood = new THREE.Group();
  bowlFood.name = 'bowl-cheese';
  bowlFood.position.set(BOWL.x, 0.35, BOWL.z);
  for (const [ox, oz, key, w, h, d, ry] of [[-0.055, 0.0, 'accentGold', 0.055, 0.04, 0.05, 0.3], [0.035, -0.03, 'accentGold', 0.048, 0.035, 0.042, -0.4], [0.02, 0.055, 'accentBone', 0.05, 0.03, 0.038, 0.7], [-0.03, -0.075, 'accentBone', 0.04, 0.028, 0.036, 0.1]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matOf(mats, key, key === 'accentGold' ? 0xd9a441 : 0xe6d6a8));
    m.position.set(ox, 0.028, oz + 0.01); m.rotation.y = ry; bowlFood.add(m);
  }
  bowlFood.scale.setScalar(0.001); bowlFood.visible = false; group.add(bowlFood);
  // Декоративные норы в согласованных местах MICE.holes (без коллизий).
  for (const h of MICE.holes) {
    if (h.room !== 'kitchen') continue;
    if (h.id === 'kitchen-east') addMouseHole(kit, 'x', 11.62, h.z, rng);
    else if (h.id === 'kitchen-south') addMouseHole(kit, 'z', h.x, 13.155, rng);
  }
  // 8. Подвесной стеллаж над столом: утварь, чеснок и качающиеся травы.
  kit.box('woodDark', 2.0, 0.06, 0.075, 6.45, 2.92, 9.2, { uv: [1.2, 0.08] });
  for (const rx of [5.55, 7.35]) {
    kit.cyl('metal', 0.013, 0.013, 0.62, rx, 3.27, 9.2, { seg: 6 });
    kit.torus('metal', 0.035, 0.012, rx, 2.87, 9.2, { tubular: 10, radial: 4 });
  }
  for (const hx of [5.74, 6.08, 6.42, 6.82, 7.16]) kit.torus('metal', 0.032, 0.012, hx, 2.86, 9.2, { tubular: 10, radial: 4 });
  // Медная сковорода, связка чеснока и медный ковшик.
  kit.box('metal', 0.03, 0.29, 0.045, 5.74, 2.71, 9.2);
  kit.cyl('brass', 0.16, 0.16, 0.04, 5.74, 2.4, 9.2, { rz: Math.PI / 2, seg: 16 });
  kit.torus('brass', 0.16, 0.016, 5.76, 2.4, 9.2, { ry: Math.PI / 2, radial: 5, tubular: 16 });
  kit.cyl('metal', 0.11, 0.11, 0.044, 5.735, 2.4, 9.2, { rz: Math.PI / 2, seg: 14 });
  kit.cyl('woodLight', 0.014, 0.018, 0.46, 6.42, 2.66, 9.2, { seg: 6 });
  for (const [gy, gs] of [[2.74, 1], [2.6, 0.9], [2.47, 0.85]]) kit.sphere('accentBone', 0.062 * gs, 6.42 + (gy - 2.6) * 0.09, gy, 9.2 + (gy - 2.6) * 0.06, { ws: 8, hs: 6, sy: 0.92 });
  kit.torus('fabricRed', 0.03, 0.012, 6.42, 2.84, 9.2, { rx: Math.PI / 2, tubular: 8, radial: 4 });
  kit.cone('woodLight', 0.02, 0.08, 6.44, 2.44, 9.17, { seg: 5, rz: 0.3 });
  kit.box('metal', 0.028, 0.26, 0.042, 6.82, 2.72, 9.2);
  kit.sphere('brass', 0.115, 6.82, 2.48, 9.2, { ws: 12, hs: 7, sy: 0.7 });
  kit.torus('brass', 0.105, 0.016, 6.82, 2.53, 9.2, { rx: Math.PI / 2, tubular: 14, radial: 4 });
  // Качающиеся пучки трав (динамика).
  const herbs = [];
  for (const [hx, hy, hz, hl, seed] of [[6.08, 2.875, 9.2, 0.46, 11], [7.16, 2.875, 9.2, 0.5, 23], [4.04, 3.52, 12.27, 0.52, 37]]) {
    const g = makeSwayHerb(mats, hl, seed * 977 + 5);
    g.position.set(hx, hy, hz); group.add(g);
    herbs.push({ g, phase: seed * 0.37, amp: 0.035 + (seed % 5) * 0.006 });
  }
  kit.cyl('metal', 0.012, 0.012, 0.08, 4.04, 3.54, 12.27, { seg: 5 });
  kit.torus('metal', 0.03, 0.011, 4.04, 3.5, 12.27, { tubular: 8, radial: 4 });
  // Сливаем всю статику в group (по одному мешу на материал).
  kit.flush(group);
  // 9. API и анимация.
  let candleLit = false, cheeseTaken = false, bowlCheese = false;
  let cheeseAmt = 1, bowlAmt = 0, stirT = 0, stirAmt = 0, stirAngle = 0.4;
  function setCandleLit(lit) {
    const next = !!lit;
    if (next === candleLit) return candleLit;
    candleLit = next; candleFlame.visible = next; candleGlow.visible = next;
    return candleLit;
  }
  function stirCauldron() { stirT = 2.8; return true; }
  function takeCheese() { if (cheeseTaken) return false; cheeseTaken = true; return true; }
  function setBowlCheese(has) { const next = !!has; if (next === bowlCheese) return bowlCheese; bowlCheese = next; return bowlCheese; }
  function update(dt, time) {
    const d = Math.min(Math.max(dt, 0), 0.05), t = time || 0;
    // Свеча памяти и декоративные огни.
    flickerFlame(candleFlame, candleGlow, t, 1, 0.35, candleLit);
    for (let i = 0; i < fires.length; i++) flickerFlame(fires[i].fl, fires[i].gl, t, fires[i].strength, fires[i].phase, true);
    flickerFlame(mantelCandle, mantelGlow, t, 0.85, 2.1, true);
    hearthHalo.material.opacity = 0.28 * (0.86 + 0.09 * Math.sin(t * 6.3) + 0.05 * Math.sin(t * 14.7 + 1.3));
    potHalo.material.opacity = (0.26 + 0.07 * stirAmt) * (0.85 + 0.15 * Math.sin(t * 7.1 + 0.6));
    // Котёл: половник, пузыри, пар.
    stirT = Math.max(0, stirT - d);
    const wantStir = stirT > 0 ? 1 : 0;
    stirAmt = damp(stirAmt, wantStir, wantStir > 0 ? 9 : 3.2, d);
    if (stirAmt > 0.015) stirAngle += d * (2.0 + 4.6 * stirAmt);
    const mix = stirAmt;
    ladle.position.set(LADLE_REST.x + (CX + Math.cos(stirAngle) * 0.115 - LADLE_REST.x) * mix, LADLE_REST.y + (1.15 + 0.03 * Math.sin(stirAngle * 2) - LADLE_REST.y) * mix, LADLE_REST.z + (CZ + Math.sin(stirAngle) * 0.115 - LADLE_REST.z) * mix);
    ladle.rotation.set(LADLE_ROT.x * (1 - mix) - 0.16 * mix, -stirAngle * mix, LADLE_ROT.z * (1 - mix) + (-0.58 + 0.1 * Math.sin(stirAngle * 2)) * mix);
    soup.scale.set(1 + 0.014 * Math.sin(t * 2.1 + stirAngle), 1 + 0.014 * Math.cos(t * 1.7 + stirAngle), 1); soup.rotation.z = 0.05 * Math.sin(t * 0.8);
    const stirSpeed = 1 + 0.9 * stirAmt;
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i], tt = ((t * stirSpeed) / b.period + b.phase) % 1;
      b.m.visible = tt < 0.86;
      if (!b.m.visible) continue;
      const k = tt / 0.86, s = b.size * (0.35 + 0.85 * Math.sin(k * Math.PI));
      b.m.scale.set(s, s * (0.65 + 0.35 * Math.sin(k * Math.PI + 0.4)), s);
      b.m.position.set(CX + b.ox * (0.9 + 0.25 * k), 1.16 + 0.04 * Math.sin(k * Math.PI) + 0.016 * k, CZ + b.oz * (0.9 + 0.25 * k));
    }
    for (let i = 0; i < steam.length; i++) {
      const p = steam[i], tt = ((t * (0.82 + 0.35 * stirAmt)) / p.period + p.phase) % 1;
      const s = 0.26 + tt * (0.86 + 0.25 * stirAmt) + p.size;
      p.sp.scale.set(s, s, 1);
      p.sp.position.set(CX + p.dx * tt + Math.sin(t * 0.9 + p.phase * 9) * 0.09 * tt, 1.17 + tt * (1.0 + 0.22 * stirAmt), CZ + p.dz * tt + Math.cos(t * 0.7 + p.phase * 7) * 0.07 * tt);
      if (p.sp.material) {
        const env = Math.sin(Math.min(1, tt * 1.12) * Math.PI);
        p.sp.material.opacity = steamBase * env * (0.72 + 0.75 * stirAmt) * (0.85 + 0.15 * Math.sin(t * 1.4 + p.phase * 13));
      }
    }
    // Сыр на столе и сыр в миске Уголька.
    const wantCheese = cheeseTaken ? 0 : 1;
    cheeseAmt = damp(cheeseAmt, wantCheese, 10, d);
    if (Math.abs(cheeseAmt - wantCheese) < 0.006) cheeseAmt = wantCheese;
    cheeseGroup.visible = cheeseAmt > 0.012;
    if (cheeseGroup.visible) {
      const cs = cheeseAmt;
      cheeseGroup.scale.set(cs, cs, cs);
      cheeseGroup.position.y = CHEESE.y + (1 - cs) * 0.22;
      cheeseGroup.rotation.y = (1 - cs) * 0.9;
    }
    const wantBowl = bowlCheese ? 1 : 0;
    bowlAmt = damp(bowlAmt, wantBowl, 11, d);
    if (Math.abs(bowlAmt - wantBowl) < 0.006) bowlAmt = wantBowl;
    bowlFood.visible = bowlAmt > 0.012;
    if (bowlFood.visible) {
      const bs = bowlAmt;
      bowlFood.scale.set(bs, bs * (0.9 + 0.1 * bs), bs);
      bowlFood.rotation.y = (1 - bs) * 0.7;
    }
    // Травы под потолком чуть покачиваются.
    for (let i = 0; i < herbs.length; i++) {
      const h = herbs[i];
      h.g.rotation.z = Math.sin(t * 1.12 + h.phase) * h.amp + Math.sin(t * 0.57 + h.phase * 2.3) * h.amp * 0.5;
      h.g.rotation.x = Math.sin(t * 0.86 + h.phase * 1.7) * h.amp * 0.7;
    }
  }
  return { group, colliders, hotspots, api: { setCandleLit, stirCauldron, takeCheese, setBowlCheese }, update };
}
