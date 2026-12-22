// miniGhost · js/world/castle.js
// Оболочка замка Чёрного Вереска: полы, стены с проёмами, потолки и балки, стеклянный
// зимний сад, коллизии стен и колонн, шесть комнатных PointLight и мерцание огней.
// Декор (порталы, врата, панели, окна, светильники) — в castle-decor.js.
import * as THREE from 'three';
import { BuildKit, addCollider, clamp, damp, lerp, flickerFlame } from './kit.js';
import { buildAnnex } from './castle-v2.js';
import { buildDecor, archOutline, addArchBand, addKeystone, boxUV } from './castle-decor.js';

const ROOM_IDS = ['hall', 'library', 'dining', 'kitchen', 'chapel', 'orangery', 'cellar', 'observatory'];
const T = 0.3;             // толщина каменных стен
const EAVE = 4.42;         // верх стен зимнего сада и плоскость стеклянной кровли

// ============================================================================
// 1. Данные мира: порталы, стены, окна, потолки, свет
// ============================================================================

// Четыре двери галереи. side: -1 — север (z<0), +1 — юг (z>0).
// faceHall/dirHall — лицо перегородки со стороны галереи и нормаль в галерею;
// faceRoom/dirRoom — то же со стороны комнаты.
const PORTALS = [
  { id: 'library', room: 'library', side: -1, cx: -7.2, style: 'round', halfW: 1.2, spring: 1.7, rise: 1.2, faceHall: -3.15, dirHall: 1, faceRoom: -3.45, dirRoom: -1 },
  { id: 'chapel', room: 'chapel', side: -1, cx: 7.2, style: 'gothic', halfW: 1.2, spring: 1.4, rise: 1.5, faceHall: -3.15, dirHall: 1, faceRoom: -3.45, dirRoom: -1 },
  { id: 'dining', room: 'dining', side: 1, cx: -7.2, style: 'round', halfW: 1.2, spring: 1.7, rise: 1.2, faceHall: 3.15, dirHall: -1, faceRoom: 3.45, dirRoom: 1 },
  { id: 'kitchen', room: 'kitchen', side: 1, cx: 7.2, style: 'round', halfW: 1.2, spring: 1.7, rise: 1.2, faceHall: 3.15, dirHall: -1, faceRoom: 3.45, dirRoom: 1 },
];
const doorHole = (p) => ({ kind: 'door', pass: true, cx: p.cx, halfW: p.halfW, sill: 0, spring: p.spring, rise: p.rise, style: p.style });
const moonHole = (cx, halfW, sill, spring, rise) => ({ kind: 'window', win: 'moon', cx, halfW, sill, spring, rise, style: 'gothic' });

// Все каменные стены. along — диапазон вдоль стены, at — толщина поперёк.
// Для стен с окнами face/dir/room описывают внутреннее лицо и нормаль в комнату.
// tag попадает в коллизии; проёмы с pass:true разрывают AABB стены (в проёме коллизий нет).
const WALLS = [
  // --- Перегородки галереи (z=±3.3, толщина 0.3). Верх 5.2 — под потолок часовни. ---
  { tag: 'wall:partition-north', axis: 'x', along: [-11.8, 12.1], at: [-3.45, -3.15], top: 5.2, mat: 'wallStone', holes: [doorHole(PORTALS[0]), { kind: 'door', pass: true, cx: 0, halfW: 0.8, sill: 0, spring: 1.75, rise: 1.0, style: 'gothic' }, doorHole(PORTALS[1])] },
  { tag: 'wall:partition-south', axis: 'x', along: [-11.8, 12.1], at: [3.15, 3.45], top: 5.2, mat: 'wallStone', holes: [doorHole(PORTALS[2]), doorHole(PORTALS[3])] },
  // --- Галерея: запад (тёмный камень под вратами) и восток (арка в сад). ---
  // Торцы западной стены убраны внутрь перегородок (z=±3.3), чтобы не было совпадающих граней.
  { tag: 'wall:hall-west', axis: 'z', along: [-3.3, 3.3], at: [-11.3, -11.0], top: EAVE, mat: 'wallStoneDark' },
  { tag: 'wall:hall-east', axis: 'z', along: [-3.45, 3.45], at: [10.85, 11.15], top: EAVE, mat: 'wallStone',
    holes: [{ kind: 'door', pass: true, cx: 0, halfW: 1.3, sill: 0, spring: 1.5, rise: 1.3, style: 'round' }] },
  // --- Библиотека: зелёная штукатурка; три ланцета на северной стене. ---
  { tag: 'wall:library-west', axis: 'z', along: [-14.1, -3.0], at: [-12.1, -11.8], top: 4.1, mat: 'wallPlasterGreen' },
  { tag: 'wall:library-north', axis: 'x', along: [-12.1, -2.3], at: [-14.1, -13.8], top: 4.1, mat: 'wallPlasterGreen',
    holes: [moonHole(-9.6, 0.55, 2.05, 2.9, 0.8), moonHole(-7.2, 0.55, 2.05, 2.9, 0.8), moonHole(-4.8, 0.55, 2.05, 2.9, 0.8)],
    face: -13.8, dir: 1, room: 'library' },
  { tag: 'wall:library-east', axis: 'z', along: [-14.9, -3.45], at: [-2.6, -2.3], top: 5.2, mat: 'wallPlasterGreen' },
  // --- Трапезная: тёплая штукатурка; три ланцета на южной стене. ---
  { tag: 'wall:dining-west', axis: 'z', along: [3.15, 13.5], at: [-12.1, -11.8], top: 4.2, mat: 'wallPlaster' },
  { tag: 'wall:dining-south', axis: 'x', along: [-12.1, -2.3], at: [13.2, 13.5], top: 4.2, mat: 'wallPlaster',
    holes: [moonHole(-9.6, 0.55, 1.95, 2.85, 0.8), moonHole(-7.2, 0.55, 1.95, 2.85, 0.8), moonHole(-4.8, 0.55, 1.95, 2.85, 0.8)],
    face: 13.2, dir: -1, room: 'dining' },
  { tag: 'wall:dining-east', axis: 'z', along: [3.15, 13.5], at: [-2.6, -2.3], top: 4.2, mat: 'wallPlaster',
    holes: [{ kind: 'door', pass: true, cx: 11.2, halfW: 0.6, sill: 0, spring: 1.6, rise: 0.6, style: 'round' }] },
  // --- Кухня: тёплый кирпич; два окна на юге и одно на востоке, севернее очага. ---
  { tag: 'wall:kitchen-west', axis: 'z', along: [3.45, 13.5], at: [2.3, 2.6], top: 3.8, mat: 'brick',
    holes: [{ kind: 'door', pass: true, cx: 4.62, halfW: 0.6, sill: 0, spring: 1.6, rise: 0.6, style: 'round' }] },
  { tag: 'wall:kitchen-south', axis: 'x', along: [2.3, 12.1], at: [13.2, 13.5], top: 3.8, mat: 'brick',
    holes: [moonHole(5.4, 0.5, 1.85, 2.65, 0.68), moonHole(9.3, 0.5, 1.85, 2.65, 0.68)],
    face: 13.2, dir: -1, room: 'kitchen' },
  { tag: 'wall:kitchen-east', axis: 'z', along: [3.15, 13.5], at: [11.8, 12.1], top: EAVE, mat: 'brick',
    holes: [moonHole(6.3, 0.5, 1.85, 2.65, 0.68)], face: 11.8, dir: -1, room: 'kitchen' },
  // --- Часовня: камень; три ланцета на западе, один на востоке, витраж на севере. ---
  { tag: 'wall:chapel-west', axis: 'z', along: [-14.9, -3.45], at: [2.3, 2.6], top: 5.2, mat: 'wallStone',
    holes: [moonHole(-6.85, 0.575, 2.15, 3.1, 0.85), moonHole(-9.35, 0.575, 2.15, 3.1, 0.85), moonHole(-11.85, 0.575, 2.15, 3.1, 0.85)],
    face: 2.6, dir: 1, room: 'chapel' },
  { tag: 'wall:chapel-north', axis: 'x', along: [2.3, 12.1], at: [-14.9, -14.6], top: 5.2, mat: 'wallStone',
    holes: [{ kind: 'window', win: 'stained', cx: 7.2, halfW: 1.3, sill: 0.72, spring: 2.98, rise: 1.64, style: 'gothic' }],
    face: -14.6, dir: 1, room: 'chapel' },
  { tag: 'wall:chapel-east', axis: 'z', along: [-14.9, -3.45], at: [11.8, 12.1], top: 5.2, mat: 'wallStone',
    holes: [moonHole(-11.85, 0.575, 2.15, 3.1, 0.85)], face: 11.8, dir: -1, room: 'chapel' },
];

// Полы: базовая заливка каждой комнаты (в проёмах стык закрывают каменные пороги декора).
const FLOORS = [
  { mat: 'stoneFloor', room: 'hall', x: [-11.0, 10.85], z: [-3.15, 3.15] },
  { mat: 'woodFloor', room: 'library', x: [-11.8, -2.6], z: [-13.8, -3.45] },
  { mat: 'woodFloor', room: 'dining', x: [-11.8, -2.6], z: [3.45, 13.2] },
  { mat: 'stoneFloor', room: 'kitchen', x: [2.6, 11.8], z: [3.45, 13.2] },
  { mat: 'stoneFloor', room: 'chapel', x: [2.6, 11.8], z: [-14.6, -3.45] },
  { mat: 'stoneFloor', room: 'orangery', x: [12.1, 20.6], z: [-4.8, 4.8] },
  { mat: 'stoneFloor', room: 'orangery', x: [11.15, 12.1], z: [-3.15, 3.15] },
];

// Потолки комнат (кроме стеклянной кровли сада): материал, границы, высота.
const CEILINGS = [
  { mat: 'woodDark', x: [-11.0, 10.85], z: [-3.15, 3.15], y: 4.2 },
  { mat: 'woodDark', x: [-11.8, -2.6], z: [-13.8, -3.45], y: 3.9 },
  { mat: 'woodDark', x: [-11.8, -2.6], z: [3.45, 13.2], y: 4.0 },
  { mat: 'wallPlaster', x: [2.6, 11.8], z: [3.45, 13.2], y: 3.6 },
  { mat: 'wallStoneDark', x: [2.6, 11.8], z: [-14.6, -3.45], y: 5.0 },
];

// Позиции нервюр свода часовни и пристенных респондов под ними.
// Обход органа (z -10.2…-6.5), статуй (z -14.0…-13.36), купели (z -4.96…-4.28) и окон.
const CHAPEL_RIBS = [-5.5, -10.7, -13.05];
const CHAPEL_RESPONDS = { west: [-5.5, -10.7, -13.05], east: [-5.5, -10.7] };

// Шесть комнатных источников. lit/unlit — цвет и интенсивность; hall всегда тёплый.
const LIGHTS = {
  hall: { pos: [-1.1, 3.0, 0.0], lit: [0xffc57c, 52], unlit: [0xffc57c, 52], distance: 15.0, decay: 1.6 },
  library: { pos: [-7.2, 2.45, -8.0], lit: [0xffd28a, 27], unlit: [0x9db7d6, 14.5], distance: 10.5, decay: 1.72 },
  dining: { pos: [-7.0, 2.6, 8.0], lit: [0xffbf76, 28], unlit: [0xa8b5cf, 15], distance: 10.8, decay: 1.74 },
  kitchen: { pos: [8.2, 2.1, 8.9], lit: [0xff9e55, 27], unlit: [0xb3aab2, 14], distance: 10.2, decay: 1.78 },
  chapel: { pos: [7.2, 3.1, -10.3], lit: [0xc9dcff, 33], unlit: [0x7e9bd2, 17], distance: 12.0, decay: 1.7 },
  cellar: { pos: [0.0, 2.35, 7.6], lit: [0xffa860, 15], unlit: [0xffa860, 15], distance: 9.0, decay: 1.7 },
  observatory: { pos: [-0.2, 3.6, -8.6], lit: [0xffd9a0, 24], unlit: [0x8fa6e6, 13], distance: 11.0, decay: 1.7 },
  orangery: { pos: [16.0, 3.0, 0.0], lit: [0xa9e4d6, 29], unlit: [0x769fbb, 15.5], distance: 12.0, decay: 1.7 },
};

// ============================================================================
// 2. Вспомогательные функции геометрии
// ============================================================================

// Коробка с UV под тайл 2×2 м по самой длинной стороне (для балок, колонн, обрамлений).
function fbox(kit, mat, w, h, d, x, y, z, uv, extra) {
  const opts = { uv: uv || [Math.max(w, d) / 2, h / 2] };
  if (extra) Object.assign(opts, extra);
  return kit.box(mat, w, h, d, x, y, z, opts);
}

// Контур проёма для THREE.Shape.holes(): низ от sill, дуга round/gothic, верх по вершине.
function holePath(op) {
  const a = op.halfW, c = op.cx;
  const pts = [[c - a, op.sill], [c + a, op.sill]];
  if (op.style === 'rect') {
    pts.push([c + a, op.spring], [c - a, op.spring]);
  } else {
    const arch = archOutline(op.style, a, op.rise, op.style === 'gothic' ? 7 : 10);
    for (const [dx, dy] of arch) pts.push([c + dx, op.spring + dy]);
  }
  const path = new THREE.Path();
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]);
  path.closePath();
  return path;
}

// Локальная плита пола: plane с rx=-PI/2 (нормаль вверх). unique=true — UV 0..1 (ковры).
function addFloorRect(ctx, mat, x0, x1, z0, z1, y = 0, unique = false) {
  const w = x1 - x0, d = z1 - z0;
  const opts = { rx: -Math.PI / 2 };
  if (!unique) opts.uv = [w / 2, d / 2];
  ctx.kit.plane(mat, w, d, (x0 + x1) / 2, y, (z0 + z1) / 2, opts);
}

// ============================================================================
// 3. Сборка оболочки: полы, стены, потолки, зимний сад
// ============================================================================

function buildFloors(ctx) {
  const { kit } = ctx;
  for (const f of FLOORS) addFloorRect(ctx, f.mat, f.x[0], f.x[1], f.z[0], f.z[1], 0);
  // --- Галерея: каменный бордюр по периметру и светлые вставки. ---
  addFloorRect(ctx, 'stone', -11.0, 10.85, -3.15, -2.72, 0.006);
  addFloorRect(ctx, 'stone', -11.0, 10.85, 2.72, 3.15, 0.006);
  addFloorRect(ctx, 'stone', -11.0, -10.58, -2.72, 2.72, 0.006);
  addFloorRect(ctx, 'stone', 10.43, 10.85, -2.72, 2.72, 0.006);
  for (const x of [-9.75, -6.5, -3.25, 0, 3.25, 6.5, 9.75]) {
    addFloorRect(ctx, 'stoneLight', x - 0.13, x + 0.13, -3.065, -2.805, 0.011);
    addFloorRect(ctx, 'stoneLight', x - 0.13, x + 0.13, 2.805, 3.065, 0.011);
  }
  for (const z of [-1.55, 1.55]) {
    addFloorRect(ctx, 'stoneLight', -10.925, -10.665, z - 0.13, z + 0.13, 0.011);
    addFloorRect(ctx, 'stoneLight', 10.565, 10.825, z - 0.13, z + 0.13, 0.011);
  }
  // --- Библиотека: тёмно-дубовый бордюр и угловые вставки. ---
  addFloorRect(ctx, 'woodDark', -11.8, -2.6, -13.8, -13.54, 0.006);
  addFloorRect(ctx, 'woodDark', -11.8, -2.6, -3.71, -3.45, 0.006);
  addFloorRect(ctx, 'woodDark', -11.8, -11.54, -13.54, -3.71, 0.006);
  addFloorRect(ctx, 'woodDark', -2.86, -2.6, -13.54, -3.71, 0.006);
  for (const [ix, iz] of [[-11.67, -13.67], [-2.73, -13.67], [-11.67, -3.58], [-2.73, -3.58]]) {
    addFloorRect(ctx, 'woodLight', ix - 0.09, ix + 0.09, iz - 0.09, iz + 0.09, 0.011);
  }
  // --- Трапезная: дубовый бордюр, вставки по углам и у двери. ---
  addFloorRect(ctx, 'woodDark', -11.8, -2.6, 13.2 - 0.28, 13.2, 0.006);
  addFloorRect(ctx, 'woodDark', -11.8, -2.6, 3.45, 3.73, 0.006);
  addFloorRect(ctx, 'woodDark', -11.8, -11.52, 3.73, 12.92, 0.006);
  addFloorRect(ctx, 'woodDark', -2.88, -2.6, 3.73, 12.92, 0.006);
  for (const [ix, iz] of [[-11.66, 3.59], [-2.74, 3.59], [-11.66, 13.06], [-2.74, 13.06], [-7.2, 13.06]]) {
    addFloorRect(ctx, 'woodLight', ix - 0.10, ix + 0.10, iz - 0.10, iz + 0.10, 0.011);
  }
  // --- Кухня: каменный бордюр и кирпичный настил перед очагом. ---
  addFloorRect(ctx, 'stone', 2.6, 11.8, 12.98, 13.2, 0.006);
  addFloorRect(ctx, 'stone', 2.6, 11.8, 3.45, 3.67, 0.006);
  addFloorRect(ctx, 'stone', 2.6, 2.82, 3.67, 12.98, 0.006);
  addFloorRect(ctx, 'stone', 11.58, 11.8, 3.67, 12.98, 0.006);
  addFloorRect(ctx, 'brick', 10.14, 11.8, 8.32, 11.36, 0.008);
  // --- Часовня: каменный бордюр и синий ковёр из четырёх полотнищ в центральном проходе. ---
  addFloorRect(ctx, 'stone', 2.6, 11.8, -14.6, -14.34, 0.006);
  addFloorRect(ctx, 'stone', 2.6, 11.8, -3.71, -3.45, 0.006);
  addFloorRect(ctx, 'stone', 2.6, 2.86, -14.34, -3.71, 0.006);
  addFloorRect(ctx, 'stone', 11.54, 11.8, -14.34, -3.71, 0.006);
  for (const zc of [-4.95, -7.0, -9.05, -11.1]) {
    addFloorRect(ctx, 'rugBlue', 6.55, 7.85, zc - 0.975, zc + 0.975, 0.02, true);
  }
  // --- Зимний сад: шашечный пол вокруг фонтана (белая плитка/камень). ---
  const tile = 0.84;
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 7; j++) {
      const x0 = 12.1 + i * tile, z0 = -2.94 + j * tile;
      addFloorRect(ctx, (i + j) % 2 === 0 ? 'whiteTile' : 'stone', x0, x0 + tile, z0, z0 + tile, 0.007);
    }
  }
  // Тёмная кайма вокруг шахматного поля.
  addFloorRect(ctx, 'stone', 12.1, 20.6, -3.15, -2.94, 0.006);
  addFloorRect(ctx, 'stone', 12.1, 20.6, 2.94, 3.15, 0.006);
  addFloorRect(ctx, 'stone', 20.5, 20.6, -2.94, 2.94, 0.006);
  void kit;
}

// Стена с проёмами: ExtrudeGeometry из прямоугольника с дырами; UV мировые (тайл 2 м).
function addWallCollider(ctx, w, s0, s1) {
  const [b0, b1] = w.at;
  if (w.axis === 'x') addCollider(ctx.colliders, s0, s1, b0, b1, w.tag);
  else addCollider(ctx.colliders, b0, b1, s0, s1, w.tag);
}

function buildWalls(ctx) {
  for (const w of WALLS) {
    const [a0, a1] = w.along, [b0, b1] = w.at;
    const shape = new THREE.Shape();
    shape.moveTo(a0, 0);
    shape.lineTo(a1, 0);
    shape.lineTo(a1, w.top);
    shape.lineTo(a0, w.top);
    shape.closePath();
    for (const op of w.holes || []) {
      shape.holes.push(holePath(op));
      if (op.kind === 'window') {
        ctx.windows.push({
          kind: op.win, room: w.room, axis: w.axis, center: op.cx, halfW: op.halfW,
          sill: op.sill, spring: op.spring, rise: op.rise,
          face: w.face, dir: w.dir, thickness: b1 - b0,
        });
      }
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: b1 - b0, bevelEnabled: false, steps: 1, curveSegments: 1 });
    if (w.axis === 'x') ctx.kit.addGeo(w.mat, geo, { z: b0, uv: [0.5, 0.5] });
    else ctx.kit.addGeo(w.mat, geo, { x: b1, ry: -Math.PI / 2, uv: [0.5, 0.5] });
    // Коллизии: сплошные участки вдоль стены, кроме проходов (pass:true).
    const passes = (w.holes || []).filter((o) => o.pass).sort((p, q) => p.cx - q.cx);
    let cur = a0;
    for (const op of passes) {
      const l = op.cx - op.halfW, r = op.cx + op.halfW;
      if (l - cur > 0.01) addWallCollider(ctx, w, cur, l);
      cur = Math.max(cur, r);
    }
    if (a1 - cur > 0.01) addWallCollider(ctx, w, cur, a1);
  }
}

// Плоскость потолка (нормаль вниз), слегка заведена под стены, чтобы не было щелей.
function addCeilPlane(ctx, mat, x0, x1, z0, z1, y) {
  const ex = 0.08;
  const w = (x1 - x0) + ex * 2, d = (z1 - z0) + ex * 2;
  ctx.kit.plane(mat, w, d, (x0 + x1) / 2, y, (z0 + z1) / 2, { rx: Math.PI / 2, uv: [w / 2, d / 2] });
}

function buildCeilings(ctx) {
  const { kit } = ctx;
  for (const c of CEILINGS) addCeilPlane(ctx, c.mat, c.x[0], c.x[1], c.z[0], c.z[1], c.y);
  // --- Галерея: восемь мощных поперечных балок с каменными консолями. ---
  for (const bx of [-9.8, -7.2, -4.6, -2.0, 0.6, 3.2, 5.8, 8.4]) {
    fbox(kit, 'woodDark', 0.26, 0.30, 6.30, bx, 4.05, 0, [3.15, 0.15]);
    fbox(kit, 'woodLight', 0.30, 0.04, 6.30, bx, 3.878, 0, [3.15, 0.02]);
    for (const s of [-1, 1]) {
      fbox(kit, 'stone', 0.36, 0.16, 0.30, bx, 3.80, s * 3.00, [0.18, 0.08]);
      fbox(kit, 'stoneLight', 0.27, 0.12, 0.22, bx, 3.67, s * 3.06, [0.135, 0.06]);
    }
  }
  // --- Библиотека: пять балок по ширине комнаты. ---
  for (const bz of [-5.2, -7.2, -9.2, -11.2, -13.0]) {
    fbox(kit, 'woodDark', 9.20, 0.24, 0.20, -7.2, 3.78, bz, [4.6, 0.12]);
    fbox(kit, 'stone', 0.28, 0.16, 0.30, -11.64, 3.66, bz, [0.15, 0.08]);
    fbox(kit, 'stone', 0.28, 0.16, 0.30, -2.76, 3.66, bz, [0.15, 0.08]);
  }
  // --- Трапезная: шесть балок; к балке z=8.1 крепится люстра. ---
  for (const bz of [4.9, 6.5, 8.1, 9.7, 11.3, 12.7]) {
    fbox(kit, 'woodDark', 9.20, 0.26, 0.22, -7.2, 3.87, bz, [4.6, 0.13]);
    fbox(kit, 'stone', 0.28, 0.16, 0.32, -11.64, 3.72, bz, [0.15, 0.08]);
    fbox(kit, 'stone', 0.28, 0.16, 0.32, -2.76, 3.72, bz, [0.15, 0.08]);
  }
  // --- Кухня: тёмные стропила по штукатурному потолку. ---
  for (const bz of [5.0, 6.7, 8.4, 10.1, 11.8, 12.8]) {
    fbox(kit, 'woodDark', 9.20, 0.24, 0.20, 7.2, 3.48, bz, [4.6, 0.12]);
    fbox(kit, 'stone', 0.28, 0.16, 0.30, 2.76, 3.34, bz, [0.15, 0.08]);
    fbox(kit, 'stone', 0.28, 0.16, 0.30, 11.64, 3.34, bz, [0.15, 0.08]);
  }
  // --- Часовня: каменные стрельчатые нервюры, продольное ребро и замковые розетки. ---
  for (const zi of CHAPEL_RIBS) {
    addArchBand(ctx, {
      material: 'stone', style: 'gothic', halfW: 4.38, rise: 2.04, spring: 2.7, inner: 0, thickness: 0.22,
      depth: 0.20, axis: 'z', face: zi - 0.10, dir: 1, center: 7.2, steps: 14,
    });
    fbox(kit, 'stoneLight', 0.30, 0.10, 0.26, 7.2, 4.87, zi, [0.15, 0.05]);
    kit.crystal('stoneLight', 0.115, 0.20, 7.2, 4.79, zi);
  }
  fbox(kit, 'stone', 0.22, 0.16, 11.0, 7.2, 4.92, -9.0, [5.5, 0.08]);
  for (let i = CHAPEL_RIBS.length - 1; i >= 0; i--) {
    fbox(kit, 'stoneLight', 0.16, 0.10, 0.36, 7.2, 4.82, CHAPEL_RIBS[i], [0.18, 0.05]);
  }
}

// Зимний сад: цоколь, стеклянные стены и кровля, железные переплёты и фермы.
function buildGlasshouse(ctx) {
  const { kit, colliders } = ctx;
  const XB = [12.1, 13.8, 15.5, 17.2, 18.9, 20.6]; // границы застекления по X
  const ZB = [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8];  // границы по Z (восточная стена)
  const GY0 = 1.02, GY1 = EAVE, ROWS = 3;
  const rowH = (GY1 - GY0) / ROWS;
  // --- Каменный цоколь 0.95 м с плитой и карнизом. ---
  fbox(kit, 'mossStone', 8.5, 0.95, 0.16, 16.35, 0.475, -4.88, [4.25, 0.475]);
  fbox(kit, 'mossStone', 8.5, 0.95, 0.16, 16.35, 0.475, 4.88, [4.25, 0.475]);
  fbox(kit, 'mossStone', 0.16, 0.95, 9.6, 20.68, 0.475, 0, [4.8, 0.475]);
  for (const s of [-1, 1]) {
    fbox(kit, 'stone', 8.5, 0.16, 0.20, 16.35, 0.08, s * 4.88, [4.25, 0.08]);
    fbox(kit, 'stone', 8.5, 0.07, 0.24, 16.35, 0.985, s * 4.86, [4.25, 0.035]);
  }
  fbox(kit, 'stone', 0.20, 0.16, 9.6, 20.68, 0.08, 0, [4.8, 0.08]);
  fbox(kit, 'stone', 0.24, 0.07, 9.6, 20.66, 0.985, 0, [4.8, 0.035]);
  // --- Угловые и средние каменные пилоны (колонны сада). ---
  const piers = [[12.32, -4.58], [20.38, -4.58], [20.38, 4.58], [12.32, 4.58]];
  for (const [px, pz] of piers) {
    fbox(kit, 'stone', 0.50, 0.22, 0.50, px, 0.11, pz, [0.25, 0.11]);
    fbox(kit, 'stone', 0.40, EAVE - 0.38, 0.40, px, 0.22 + (EAVE - 0.38) / 2, pz, [0.20, (EAVE - 0.38) / 2]);
    fbox(kit, 'stoneLight', 0.50, 0.16, 0.50, px, EAVE - 0.08, pz, [0.25, 0.08]);
    addCollider(colliders, px - 0.27, px + 0.27, pz - 0.27, pz + 0.27, 'column:orangery-pier');
  }
  for (const s of [-1, 1]) {
    fbox(kit, 'stone', 0.42, 0.22, 0.30, 16.35, 0.11, s * 4.66, [0.21, 0.11]);
    fbox(kit, 'stone', 0.34, EAVE - 0.38, 0.24, 16.35, 0.22 + (EAVE - 0.38) / 2, s * 4.68, [0.17, (EAVE - 0.38) / 2]);
    fbox(kit, 'stoneLight', 0.44, 0.16, 0.30, 16.35, EAVE - 0.08, s * 4.66, [0.22, 0.08]);
    addCollider(colliders, 16.13, 16.57, s > 0 ? 4.53 : -4.8, s > 0 ? 4.8 : -4.53, 'column:orangery-pier');
  }
  // --- Стеклянные стены: 3 яруса панелей, железные стойки и ригели. ---
  for (let r = 0; r < ROWS; r++) {
    const yc = GY0 + rowH * (r + 0.5);
    for (let i = 0; i < XB.length - 1; i++) {
      const w = XB[i + 1] - XB[i] - 0.03, xc = (XB[i] + XB[i + 1]) / 2;
      kit.plane('glass', w, rowH - 0.03, xc, yc, -4.86, { uv: [w / 2, rowH / 2] });
      kit.plane('glass', w, rowH - 0.03, xc, yc, 4.86, { uv: [w / 2, rowH / 2] });
    }
    for (let i = 0; i < ZB.length - 1; i++) {
      const w = ZB[i + 1] - ZB[i] - 0.03, zc = (ZB[i] + ZB[i + 1]) / 2;
      kit.plane('glass', w, rowH - 0.03, 20.68, yc, zc, { ry: -Math.PI / 2, uv: [w / 2, rowH / 2] });
    }
  }
  const wallH = GY1 - GY0 + 0.05, wallY = (GY0 + GY1) / 2;
  for (const bx of XB) {
    fbox(kit, 'metal', 0.075, wallH, 0.09, bx, wallY, -4.86);
    fbox(kit, 'metal', 0.075, wallH, 0.09, bx, wallY, 4.86);
  }
  for (const bz of ZB) fbox(kit, 'metal', 0.09, wallH, 0.075, 20.68, wallY, bz);
  for (let r = 0; r <= ROWS; r++) {
    const ty = GY0 + rowH * r;
    fbox(kit, 'metal', 8.5, 0.075, 0.085, 16.35, ty, -4.86);
    fbox(kit, 'metal', 8.5, 0.075, 0.085, 16.35, ty, 4.86);
    fbox(kit, 'metal', 0.085, 0.075, 9.6, 20.68, ty, 0);
  }
  // --- Стеклянная кровля: основной скат (12.1…20.6 × -4.8…4.8) и западный примыкающий участок. ---
  for (let i = 0; i < XB.length - 1; i++) {
    for (let j = 0; j < ZB.length - 1; j++) {
      const w = XB[i + 1] - XB[i] - 0.03, d = ZB[j + 1] - ZB[j] - 0.03;
      kit.plane('glass', w, d, (XB[i] + XB[i + 1]) / 2, EAVE + 0.02, (ZB[j] + ZB[j + 1]) / 2, { rx: Math.PI / 2, uv: [w / 2, d / 2] });
    }
  }
  const tabBays = 4, tabD = 6.3 / tabBays;
  for (let j = 0; j < tabBays; j++) {
    kit.plane('glass', 0.93, tabD - 0.03, 11.625, EAVE + 0.02, -3.15 + (j + 0.5) * tabD, { rx: Math.PI / 2, uv: [0.465, tabD / 2] });
  }
  // Железные рёбра кровли.
  for (const bx of XB) fbox(kit, 'metal', 0.07, 0.085, 9.6, bx, EAVE - 0.02, 0);
  for (const bz of ZB) fbox(kit, 'metal', 8.5, 0.085, 0.07, 16.35, EAVE - 0.02, bz);
  fbox(kit, 'metal', 0.09, 0.12, 6.3, 11.15, EAVE - 0.02, 0);
  fbox(kit, 'metal', 0.10, 0.16, 6.30, 11.15, EAVE - 0.03, 0);
  for (const tz of [-3.15, -1.575, 0, 1.575, 3.15]) {
    fbox(kit, 'metal', 0.95, 0.085, 0.065, 11.625, EAVE - 0.02, tz);
  }
  // Венчающие балки по периметру.
  fbox(kit, 'metal', 8.5, 0.16, 0.14, 16.35, EAVE - 0.10, -4.86);
  fbox(kit, 'metal', 8.5, 0.16, 0.14, 16.35, EAVE - 0.10, 4.86);
  fbox(kit, 'metal', 0.14, 0.16, 9.6, 20.68, EAVE - 0.10, 0);
  // --- Железные фермы с нижним поясом и решёткой (4 шт.). ---
  for (const tx of [13.8, 15.5, 17.2, 18.9]) {
    fbox(kit, 'metal', 0.10, 0.12, 9.40, tx, 3.92, 0, [4.7, 0.06]);
    for (const vz of [-4.66, -2.4, 0, 2.4, 4.66]) fbox(kit, 'metal', 0.075, 0.50, 0.075, tx, 4.17, vz);
    const zs = [-4.66, -2.4, 0, 2.4, 4.66];
    for (let i = 0; i < zs.length - 1; i++) {
      kit.beam('metal', tx, 3.985, zs[i], tx, 4.385, zs[i + 1], 0.044);
      kit.beam('metal', tx, 4.385, zs[i], tx, 3.985, zs[i + 1], 0.044);
    }
    kit.sphere('brass', 0.058, tx, 3.895, 0, { ws: 8, hs: 6 });
  }
  // --- Коллизии стеклянных стен (арка в галерею остаётся свободной). ---
  addCollider(colliders, 12.1, 20.6, -4.96, -4.8, 'wall:orangery-north');
  addCollider(colliders, 20.6, 20.76, -4.96, 4.96, 'wall:orangery-east');
  addCollider(colliders, 12.1, 20.6, 4.8, 4.96, 'wall:orangery-south');
}

// ============================================================================
// 4. Главные врата на западе галереи (заперты, декоративны)
// ============================================================================

// Высота стрельчатой арки врат в точке |z| (интрадос): halfW=1.5, spring=1.42, rise=1.95.
function gateArchY(az) {
  const h = (1.5 * 1.5 - 1.95 * 1.95) / 3.0; // -0.5175
  const R = 1.5 - h;
  const d = az - h;
  return 1.42 + Math.sqrt(Math.max(0.0004, R * R - d * d));
}

// Створка врат: деревянное полотно, повторяющее контур арки, выдавливается по X.
function addGateLeaf(ctx, sign) {
  const { kit } = ctx;
  const edge = 0.025, outer = 1.485, gap = 0.035, steps = 12;
  const pts = [];
  pts.push([sign * edge, 0.035]);
  pts.push([sign * outer, 0.035]);
  pts.push([sign * outer, gateArchY(outer) - gap]);
  for (let i = 1; i <= steps; i++) {
    const a = outer + (edge - outer) * (i / steps);
    pts.push([sign * a, gateArchY(a) - gap]);
  }
  pts.push([sign * edge, 0.035]);
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.075, bevelEnabled: false, steps: 1, curveSegments: 1 });
  // Стена x=-11.0; полотно занимает x от -10.975 до -10.90.
  kit.addGeo('woodDark', geo, { x: -10.90, ry: -Math.PI / 2, uv: [0.5, 0.5] });
}

// Кованые накладки, засов с замком, кольца и портал главных врат.
function buildGate(ctx) {
  const { kit } = ctx;
  addGateLeaf(ctx, 1);
  addGateLeaf(ctx, -1);
  // Стёганые доски-накладки на полотнах (ниже линии арки).
  for (const s of [-1, 1]) {
    for (const zAbs of [0.44, 1.06]) {
      const top = gateArchY(zAbs) - 0.16;
      boxUV(kit, 'wood', 0.028, top - 0.10, 0.075, -10.884, (top + 0.10) / 2, s * zAbs);
      boxUV(kit, 'woodLight', 0.02, 0.05, 0.085, -10.878, top - 0.03, s * zAbs);
    }
    // Железные полосы с заклёпками.
    for (const y of [0.56, 1.98]) {
      boxUV(kit, 'metal', 0.032, 0.10, 1.22, -10.874, y, s * 0.66);
      for (const dz of [0.16, 0.66, 1.14]) {
        kit.crystal('brass', 0.038, 0.075, -10.862, y, s * dz, { ry: Math.PI / 4 });
      }
    }
    // Верхняя короткая полоса у пят арки.
    boxUV(kit, 'metal', 0.032, 0.09, 0.86, -10.874, 2.62, s * 0.52);
    kit.crystal('brass', 0.036, 0.07, -10.862, 2.62, s * 0.52, { ry: Math.PI / 4 });
  }
  // Центральный нащёльник, закрывающий стык створок.
  boxUV(kit, 'woodDark', 0.07, 3.02, 0.13, -10.862, 1.56, 0);
  boxUV(kit, 'brass', 0.035, 0.08, 0.165, -10.83, 0.10, 0);
  boxUV(kit, 'brass', 0.035, 0.08, 0.165, -10.83, 3.02, 0);
  // Засов поперёк обеих створок с навесным замком.
  boxUV(kit, 'metal', 0.055, 0.115, 1.62, -10.842, 1.36, 0);
  for (const s of [-1, 1]) {
    boxUV(kit, 'metal', 0.08, 0.22, 0.11, -10.84, 1.36, s * 0.72);
    boxUV(kit, 'brass', 0.09, 0.045, 0.13, -10.84, 1.47, s * 0.72);
  }
  // Замок: корпус, дужка вокруг засова, скважина.
  boxUV(kit, 'brass', 0.11, 0.18, 0.155, -10.795, 1.205, 0);
  boxUV(kit, 'metal', 0.08, 0.035, 0.17, -10.795, 1.30, 0);
  kit.torus('metal', 0.068, 0.018, -10.795, 1.305, 0, { ry: Math.PI / 2, radial: 6, tubular: 12 });
  boxUV(kit, 'ink', 0.012, 0.055, 0.03, -10.735, 1.20, 0);
  // Кольца-рукояти на латунных бляхах.
  for (const s of [-1, 1]) {
    kit.cyl('brass', 0.062, 0.062, 0.028, -10.862, 1.10, s * 0.36, { rz: Math.PI / 2, seg: 10 });
    kit.torus('metal', 0.10, 0.022, -10.845, 1.05, s * 0.36, { ry: Math.PI / 2, radial: 6, tubular: 14 });
  }
  // --- Каменный стрельчатый портал на лице западной стены ---
  addArchBand(ctx, {
    material: 'stone', style: 'gothic', halfW: 1.5, rise: 1.95, spring: 1.42, inner: 0, thickness: 0.17,
    depth: 0.115, axis: 'x', face: -11.0, dir: 1, center: 0, steps: 12,
  });
  addArchBand(ctx, {
    material: 'stoneLight', style: 'gothic', halfW: 1.5, rise: 1.95, spring: 1.42, inner: 0.17, thickness: 0.055,
    depth: 0.08, axis: 'x', face: -11.0, dir: 1, center: 0, steps: 12,
  });
  // Стойки порога врат.
  for (const s of [-1, 1]) {
    boxUV(kit, 'stone', 0.115, 1.42, 0.15, -10.9425, 0.71, s * 1.585);
    boxUV(kit, 'mossStone', 0.135, 0.17, 0.24, -10.9325, 0.085, s * 1.60);
    boxUV(kit, 'stoneLight', 0.13, 0.11, 0.23, -10.935, 1.37, s * 1.60);
  }
  addKeystone(ctx, {
    axis: 'x', lateral: 0, face: -11.0, dir: 1, apex: 3.37, depthProud: 0.185, w: 0.265, h: 0.52, offsetY: 0.20,
  });
  // Порог-ступень перед вратами (визуальный, невысокий).
  boxUV(kit, 'stone', 0.42, 0.03, 3.30, -10.79, 0.015, 0);
  boxUV(kit, 'stoneLight', 0.20, 0.012, 2.72, -10.72, 0.034, 0);
}

// ============================================================================
// 5. Пристенные колонны часовни (респонды под нервюры свода)
// ============================================================================


function addRespond(ctx, o) {
  const { kit, colliders } = ctx;
  const dir = o.dir, face = o.face, z = o.z, spring = 2.70, top = 5.0;
  const bx = (mat, wZ, h, dX, y, perp, uv) => kit.box(mat, dX, h, wZ, face + dir * perp, y, z, { uv: uv || [Math.max(wZ, dX) / 2, h / 2] });
  // База.
  bx('mossStone', 0.46, 0.20, 0.32, 0.10, 0.16);
  bx('stone', 0.38, 0.11, 0.27, 0.205, 0.135);
  kit.torus('stone', 0.168, 0.040, face + dir * 0.17, 0.275, z, { rx: Math.PI / 2, radial: 5, tubular: 12 });
  // Ствол.
  const y0 = 0.29, y1 = spring - 0.15;
  kit.cyl('stone', 0.148, 0.172, y1 - y0, face + dir * 0.17, (y0 + y1) / 2, z, { seg: 10 });
  // Капитель.
  kit.torus('stoneLight', 0.17, 0.038, face + dir * 0.17, spring - 0.145, z, { rx: Math.PI / 2, radial: 5, tubular: 12 });
  bx('stoneLight', 0.46, 0.13, 0.34, spring - 0.065, 0.17);
  // Пилястра над капителью до потолка — визуально держит нервюру.
  const hRib = top - spring;
  bx('stone', 0.28, hRib, 0.075, spring + hRib / 2, 0.0375, [0.14, hRib / 2]);
  bx('stoneLight', 0.34, 0.10, 0.11, spring + 0.05, 0.055, [0.17, 0.05]);
  addCollider(
    colliders,
    dir > 0 ? face : face - 0.36, dir > 0 ? face + 0.36 : face,
    z - 0.24, z + 0.24, 'column:chapel-respond',
  );
}

export function buildColumns(ctx) {
  // Западная стена: три респонда; восточная — два (северный угол занят статуей и вотивной стойкой).
  for (const z of CHAPEL_RESPONDS.west) addRespond(ctx, { face: 2.6, dir: 1, z });
  for (const z of CHAPEL_RESPONDS.east) addRespond(ctx, { face: 11.8, dir: -1, z });
  // Кирпичный задник очага на восточной стене кухни (очаг ставится перед ним).
  const { kit } = ctx;
  boxUV(kit, 'brick', 0.12, 2.62, 3.05, 11.74, 1.31, 9.825, { uv: [1.525, 1.31] });
  boxUV(kit, 'stone', 0.22, 0.16, 3.30, 11.70, 2.70, 9.825);
  boxUV(kit, 'stone', 0.16, 2.62, 0.28, 11.72, 1.31, 8.32);
  boxUV(kit, 'stone', 0.16, 2.62, 0.28, 11.72, 1.31, 11.33);
  boxUV(kit, 'stoneLight', 0.18, 0.10, 0.36, 11.71, 0.05, 8.32);
  boxUV(kit, 'stoneLight', 0.18, 0.10, 0.36, 11.71, 0.05, 11.33);
}

// ============================================================================
// 6. Свет: шесть PointLight, плавное зажжение и мерцание
// ============================================================================

function makeGlassMaterial() {
  // Локальный запасной материал стекла: если painter положит mats.glass, используется он.
  return new THREE.MeshBasicMaterial({
    color: 0x86b4c4, transparent: true, opacity: 0.035, side: THREE.DoubleSide,
    depthWrite: false, fog: true,
  });
}

function buildLights(ctx, lights) {
  const states = {};
  void ctx;
  ROOM_IDS.forEach((room, i) => {
    const spec = LIGHTS[room];
    const light = new THREE.PointLight(new THREE.Color(spec.lit[0]), spec.lit[1], spec.distance, spec.decay);
    light.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    light.name = 'room-light:' + room;
    // В сцену свет не добавляется: его параметры читает LightRig (lighting.js) для источников с тенями.
    lights.rooms[room] = light;
    states[room] = {
      light, spec,
      cur: room === 'hall' ? 1 : 0,
      target: room === 'hall' ? 1 : 0,
      litColor: new THREE.Color(spec.lit[0]),
      unlitColor: new THREE.Color(spec.unlit[0]),
      phase: 0.9 + i * 1.73,
    };
  });
  return states;
}

// ============================================================================
// 7. Точка входа
// ============================================================================

// buildCastle(mats, textures) → { group, colliders, lights, setRoomLit, update }.
// mats — материалы из art/materials.js; textures не обязательны (вся геометрия процедурная).
export function buildCastle(mats, textures) {
  const srcMats = mats || {};
  // Копия материалов с локальным стеклом, если художник не дал ключ glass.
  const kitMats = srcMats.glass ? srcMats : { ...srcMats, glass: makeGlassMaterial() };
  const kit = new BuildKit(kitMats);
  const group = new THREE.Group();
  group.name = 'castle';
  const dynamic = new THREE.Group();
  dynamic.name = 'castle-dynamic';
  group.add(dynamic);
  const ctx = {
    mats: srcMats, kit, textures, group, dynamic,
    colliders: [], windows: [], portals: PORTALS,
    flames: [], softGlows: [],
  };
  buildFloors(ctx);
  buildWalls(ctx);
  buildCeilings(ctx);
  buildGlasshouse(ctx);
  buildGate(ctx);
  buildColumns(ctx);
  buildDecor(ctx);
  const annex = buildAnnex(ctx);
  // Слияние статики по материалам (1 draw call на материал). Kit сам приводит геометрии
  // к неиндексированному виду (position/normal/uv), поэтому Extrude и Box/Plane сливаются вместе.
  const merged = kit.flush(group);
  merged.group.traverse((o) => {
    if (o.isMesh && o.name === 'merged:glass') o.renderOrder = 2;
  });
  // --- Свет ---
  const lights = { rooms: {} };
  const states = buildLights(ctx, lights);
  const _mix = new THREE.Color();
  const FLICKER = 1; // общий множитель силы мерцания (можно приглушить при интеграции)

  // Применить состояние комнаты к её PointLight (без аллокаций).
  function applyLight(room, time, dt) {
    const st = states[room];
    if (dt > 0 && st.cur !== st.target) {
      st.cur = damp(st.cur, st.target, 2.4, dt);
      if (Math.abs(st.cur - st.target) < 0.002) st.cur = st.target;
    }
    const k = st.cur;
    const spec = st.spec;
    const fl = 1 + FLICKER * (
      0.045 * Math.sin(time * 6.9 + st.phase) +
      0.028 * Math.sin(time * 13.3 + st.phase * 2.1) +
      0.016 * Math.sin(time * 23.7 + st.phase * 0.7)
    );
    st.light.intensity = lerp(spec.unlit[1], spec.lit[1], k) * fl;
    _mix.copy(st.unlitColor).lerp(st.litColor, k);
    st.light.color.copy(_mix);
  }

  // setRoomLit(room, lit, instant): плавно (или мгновенно) меняет яркость и цвет комнаты.
  // Галерея всегда тёплая: для 'hall' вызов игнорируется. Идемпотентно.
  function setRoomLit(room, lit, instant) {
    if (room === 'hall') return;
    const st = states[room];
    if (!st) return;
    st.target = lit ? 1 : 0;
    if (instant) {
      st.cur = st.target;
      applyLight(room, 0, 0);
    }
  }

  // Начальное состояние: галерея тёплая, комнаты — сумерки (unlit).
  for (const room of ROOM_IDS) applyLight(room, 0, 0);

  // --- update: мерцание огней и света, лёгкий отклик пламени на движение игрока. ---
  let lastPX = null, lastPZ = null, breeze = 0, elapsed = 0;
  function update(dt, time, playerPos) {
    dt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    if (!Number.isFinite(time)) time = elapsed;
    elapsed = time;
    // Скорость игрока рождает слабый сквозняк: пламя чуть сильнее колеблется рядом.
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      if (lastPX !== null) {
        const moved = Math.hypot(playerPos.x - lastPX, playerPos.z - lastPZ);
        const speed = moved / Math.max(dt, 0.001);
        breeze = damp(breeze, clamp(speed / 4.2, 0, 1), 3.4, dt);
      }
      lastPX = playerPos.x; lastPZ = playerPos.z;
    } else {
      breeze = damp(breeze, 0, 1.6, dt);
    }
    for (const room of ROOM_IDS) applyLight(room, time, dt);
    annex.update(dt, time);
    const gust = 1 + 0.30 * breeze;
    for (const f of ctx.flames) {
      if (f.flame) flickerFlame(f.flame, f.glow, time, f.strength * gust, f.phase, true);
    }
    for (const g of ctx.softGlows) {
      if (g.sprite && g.sprite.material) {
        g.sprite.material.opacity = g.baseOpacity * (0.86 + 0.14 * Math.sin(time * g.speed + g.phase));
      }
    }
  }

  return { group, colliders: ctx.colliders, lights, setRoomLit, update, annex };
}