// miniGhost · js/world/props-chapel.js
// Часовня: алтарь с резным покровом под витражом (витраж — архитектора), свеча памяти,
// подсвечники, орган с трубами, мехами, клавишами и нотами, два блока скамей, аналой,
// старые книги, статуи, боковые витражные мотивы, кадило. Центральный проход свободен.
import * as THREE from 'three';
import { CANDLES } from '../core/config.js';
import { BuildKit, addCollider, createFlame, createGlow, flickerFlame, makeRng, damp, clamp } from './kit.js';

const ROOM = 'chapel';
const ALTAR = { x: 7.2, z: -13.55, top: 1.016 };
const CANDLE = CANDLES.chapel.point; // [6.30, 1.28, -13.55]
const PULSE_DUR = 2.4;
const ORGAN_DUR = 7.2;
const KEY_STEP = 0.235;
const KEY_SEQ = [0, 4, 7, 9, 7, 4, 2, 5, 9, 11, 9, 7, 5, 4, 2, 0, 2, 4, 7, 11, 12, 11, 9, 7, 4, 2, 0, 4, 7, 9, 12, 14, 12, 9, 7, 4, 0];

const HOTSPOTS = [
  { id: CANDLES.chapel.hotspot, room: ROOM, verb: 'Зажечь', label: 'свечу памяти', point: [...CANDLE] },
  { id: 'chapel-organ', room: ROOM, verb: 'Сыграть на', label: 'старом органе', point: [10.72, 1.35, -8.35] },
  { id: 'chapel-window', room: ROOM, verb: 'Рассмотреть', label: 'витраж', point: [7.20, 2.35, -13.75], range: 5.2 },
];

function matOf(mats, key, color) {
  if (!mats[key]) mats[key] = new THREE.MeshLambertMaterial({ color });
  return mats[key];
}

// Старая книга: обложка, блок страниц, застёжка/лента.
function oldBook(kit, x, y, z, o = {}) {
  const w = o.w ?? 0.24, d = o.d ?? 0.17, h = o.h ?? 0.045, m = o.mat || 'booksOld', ry = o.ry || 0;
  kit.box(m, w, h, d, x, y + h / 2, z, { ry, uv: [0.3, 0.15] });
  kit.box('paper', w * 0.9, h * 0.62, d * 0.9, x + 0.006, y + h / 2, z - 0.008, { ry });
  if (o.clasp) kit.box('accentGold', 0.035, h * 0.9, d * 0.26, x + (w * 0.5 - 0.01) * Math.cos(ry), y + h / 2, z - (w * 0.5 - 0.01) * Math.sin(ry), { ry });
  if (o.ribbon) kit.box('fabricRed', 0.022, 0.012, d * 0.55, x + 0.03, y + h + 0.006, z + d * 0.38, { ry: ry + 0.2 });
}

export function buildChapelProps(mats, textures) {
  const group = new THREE.Group();
  group.name = 'props-chapel';
  const kit = new BuildKit(mats);
  const colliders = [];
  const rng = makeRng(0x7a9e11);
  const hotspots = HOTSPOTS.map((h) => ({ ...h, point: [...h.point] }));
  const fires = [], firesVotive = [];

  // =====================================================================
  // 1. Пол: ковровая дорожка к алтарю (плоская, без коллизии)
  // =====================================================================
  kit.plane('fabricRed', 1.72, 8.74, 7.2, 0.012, -8.01, { rx: -Math.PI / 2, uv: [0.86, 4.37] });
  for (const s of [-1, 1]) {
    kit.box('accentGold', 0.045, 0.006, 8.74, 7.2 + s * 0.8, 0.016, -8.01);
    kit.box('fabricCream', 0.09, 0.006, 8.74, 7.2 + s * 0.72, 0.015, -8.01);
    for (let i = 0; i < 15; i++) kit.box('fabricCream', 0.04, 0.008, 0.12, 7.2 + s * 0.89, 0.011, -12.25 + i * 0.61);
  }
  for (const s of [-1, 1]) kit.box('accentGold', 0.5, 0.006, 0.06, 7.2 + s * 0.58, 0.016, -3.72);

  // =====================================================================
  // 2. Алтарь и даис (северная часть: z -14.1…-12.9, x 5.4…9.0)
  // =====================================================================
  kit.box('stone', 4.3, 0.14, 1.55, 7.2, 0.07, -13.825, { uv: [2.15, 0.78] });
  kit.box('stoneLight', 3.9, 0.07, 0.38, 7.2, 0.035, -12.87, { uv: [1.95, 0.2] });
  kit.box('fabricRed', 1.62, 0.012, 0.36, 7.2, 0.078, -12.88, { uv: [0.8, 0.2] });
  kit.box('accentGold', 1.62, 0.006, 0.035, 7.2, 0.086, -13.0);
  for (const s of [-1, 1]) kit.box('stoneLight', 0.16, 0.2, 0.16, 7.2 + s * 2.02, 0.24, -13.08, { rx: 0.1 });
  // Тело алтаря и столешница (верх y = 1.01).
  kit.box('woodDark', 2.9, 0.82, 0.86, ALTAR.x, 0.55, ALTAR.z, { uv: [1.45, 0.42] });
  kit.box('wood', 3.3, 0.08, 1.06, ALTAR.x, 0.97, -13.52, { uv: [1.65, 0.55] });
  kit.box('woodDark', 3.36, 0.05, 1.1, ALTAR.x, 0.923, -13.52, { uv: [1.7, 0.55] });
  // Резной перед алтаря: три стрельчатые арки, розетки, листва.
  for (const cx of [6.36, 7.2, 8.04]) {
    for (const s of [-1, 1]) kit.box('woodLight', 0.075, 0.52, 0.06, cx + s * 0.245, 0.56, -13.09);
    kit.torus('woodLight', 0.245, 0.036, cx, 0.8, -13.1, { arc: Math.PI, tubular: 14, radial: 5 });
    kit.sphere('brass', 0.07, cx, 0.62, -13.06, { ws: 10, hs: 6, sz: 0.35 });
    kit.torus('brass', 0.07, 0.014, cx, 0.62, -13.055, { tubular: 12, radial: 4 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.785;
      kit.crystal('woodLight', 0.045, 0.1, cx + Math.cos(a) * 0.07, 0.62 + Math.sin(a) * 0.07, -13.055, { rz: a, sy: 0.6 });
    }
  }
  kit.box('woodDark', 3.02, 0.09, 0.12, ALTAR.x, 0.19, -13.07);
  kit.box('woodDark', 3.02, 0.09, 0.12, ALTAR.x, 0.905, -13.07);
  for (let i = 0; i < 7; i++) kit.crystal('accentGold', 0.035, 0.07, 6.0 + i * 0.4, 0.29, -13.03, { rz: 0.3 + i * 0.4, sy: 0.55 });
  // Расшитый покров (передник) и дорожка на столешнице.
  kit.box('fabricCream', 1.4, 0.5, 0.035, ALTAR.x, 0.65, -13.035);
  kit.box('fabricRed', 1.12, 0.44, 0.036, ALTAR.x, 0.64, -13.02);
  for (const s of [-1, 1]) {
    kit.box('accentGold', 0.035, 0.42, 0.012, ALTAR.x + s * 0.5, 0.64, -13.0);
    kit.box('fabricCream', 0.07, 0.42, 0.02, ALTAR.x + s * 0.56, 0.64, -13.0);
  }
  kit.box('accentGold', 0.055, 0.3, 0.014, ALTAR.x, 0.68, -12.996);
  kit.box('accentGold', 0.22, 0.055, 0.014, ALTAR.x, 0.74, -12.996);
  for (let i = 0; i < 11; i++) {
    kit.box('fabricCream', 0.04, 0.085, 0.03, ALTAR.x - 0.56 + i * 0.112, 0.41, -13.01);
    kit.sphere('accentGold', 0.02, ALTAR.x - 0.56 + i * 0.112, 0.46, -12.995, { ws: 5, hs: 4 });
  }
  kit.box('fabricCream', 2.45, 0.012, 0.66, ALTAR.x, 1.018, -13.5, { uv: [1.6, 0.4] });
  for (const s of [-1, 1]) kit.box('fabricRed', 0.07, 0.012, 0.66, ALTAR.x + s * 1.16, 1.02, -13.5);
  for (const s of [-1, 1]) kit.box('accentGold', 0.022, 0.012, 0.5, ALTAR.x + s * 0.52, 1.022, -13.5);
  for (let i = 0; i < 9; i++) kit.box('fabricCream', 0.035, 0.07, 0.02, ALTAR.x - 0.48 + i * 0.12, 0.985, -13.17);
  addCollider(colliders, 5.2, 9.2, -14.6, -13.08, 'chapel-altar');

  // --- Свеча памяти на алтаре слева (точка CANDLES.chapel.point) ---
  const C = [CANDLE[0], CANDLE[2]];
  const ATOP = 1.022;
  kit.cyl('brass', 0.09, 0.1, 0.03, C[0], ATOP + 0.015, C[1], { seg: 14 });
  kit.torus('brass', 0.088, 0.016, C[0], ATOP + 0.03, C[1], { rx: Math.PI / 2, tubular: 14, radial: 5 });
  kit.cyl('brass', 0.024, 0.048, 0.09, C[0], ATOP + 0.082, C[1], { seg: 10 });
  kit.sphere('brass', 0.038, C[0], ATOP + 0.125, C[1], { ws: 8, hs: 5 });
  kit.cyl('brass', 0.058, 0.03, 0.055, C[0], ATOP + 0.165, C[1], { seg: 10 });
  kit.cyl('candleWax', 0.03, 0.035, 0.15, C[0], ATOP + 0.262, C[1], { seg: 10 });
  for (const [wx, wz, ws] of [[0.03, 0.012, 1.5], [-0.026, 0.018, 1.1], [0.004, -0.03, 1.3]]) kit.sphere('candleWax', 0.018, C[0] + wx, ATOP + 0.205, C[1] + wz, { ws: 6, hs: 4, sy: ws });
  kit.box('ink', 0.008, 0.045, 0.008, C[0], ATOP + 0.352, C[1]);
  const candleFlame = createFlame(mats, C[0], ATOP + 0.365, C[1], 1.05);
  const candleGlow = createGlow(mats, C[0], ATOP + 0.46, C[1], 1.0, 0.62, 'warm');
  candleFlame.visible = false;
  candleGlow.visible = false;
  group.add(candleFlame, candleGlow);

  // --- Утварь алтаря (всё низкое: витраж над алтарём должен читаться) ---
  // Потир.
  kit.cyl('brass', 0.07, 0.075, 0.022, 6.74, ATOP + 0.011, -13.58, { seg: 12 });
  kit.cyl('brass', 0.017, 0.03, 0.1, 6.74, ATOP + 0.07, -13.58, { seg: 9 });
  kit.sphere('brass', 0.032, 6.74, ATOP + 0.095, -13.58, { ws: 8, hs: 5 });
  kit.cyl('brass', 0.068, 0.03, 0.095, 6.74, ATOP + 0.16, -13.58, { seg: 12 });
  kit.cyl('accentRed', 0.058, 0.058, 0.008, 6.74, ATOP + 0.205, -13.58, { seg: 12 });
  // Распятие на ступенчатом основании (не выше 1.3 м).
  kit.box('woodDark', 0.22, 0.035, 0.16, ALTAR.x, ATOP + 0.018, -13.84);
  kit.box('brass', 0.045, 0.22, 0.035, ALTAR.x, ATOP + 0.14, -13.84);
  kit.box('brass', 0.15, 0.045, 0.035, ALTAR.x, ATOP + 0.185, -13.84);
  kit.sphere('accentBone', 0.03, ALTAR.x, ATOP + 0.18, -13.815, { ws: 7, hs: 5 });
  for (const s of [-1, 1]) kit.box('brass', 0.085, 0.026, 0.03, ALTAR.x + s * 0.062, ATOP + 0.187, -13.83, { rz: s * 0.08 });
  // Раскрытая книга на подставке.
  kit.box('woodDark', 0.6, 0.035, 0.38, 7.62, ATOP + 0.03, -13.42, { rx: 0.18 });
  for (const s of [-1, 1]) {
    kit.box('fabricCream', 0.255, 0.028, 0.32, 7.62 + s * 0.128, ATOP + 0.068, -13.415, { rx: 0.18 });
    kit.box('fabricCream', 0.05, 0.016, 0.36, 7.62 + s * 0.26, ATOP + 0.06, -13.42, { rx: 0.18 });
    for (let i = 0; i < 4; i++) kit.box('ink', 0.16, 0.004, 0.008, 7.62 + s * 0.13, ATOP + 0.087 - i * 0.006, -13.5 + i * 0.05, { rx: 0.18 });
  }
  kit.box('fabricRed', 0.022, 0.012, 0.36, 7.62, ATOP + 0.056, -13.42, { rx: 0.18 });
  kit.box('booksOld', 0.58, 0.03, 0.38, 7.62, ATOP + 0.032, -13.42, { rx: 0.18 });
  // Реликварий-ковчежец.
  kit.box('woodDark', 0.26, 0.08, 0.15, 8.02, ATOP + 0.04, -13.82, { ry: -0.08 });
  kit.box('accentGold', 0.265, 0.018, 0.035, 8.02, ATOP + 0.085, -13.82, { ry: -0.08 });
  kit.box('accentGold', 0.035, 0.018, 0.155, 8.02, ATOP + 0.085, -13.82, { ry: -0.08 });
  kit.sphere('brass', 0.022, 8.02, ATOP + 0.065, -13.73, { ws: 6, hs: 4 });
  // Два малых подсвечника справа (декоративные, горят).
  for (const [sx, sz, ch] of [[8.2, -13.66, 0.13], [8.46, -13.5, 0.1]]) {
    kit.cyl('brass', 0.07, 0.078, 0.025, sx, ATOP + 0.012, sz, { seg: 12 });
    kit.cyl('brass', 0.018, 0.04, 0.085, sx, ATOP + 0.065, sz, { seg: 9 });
    kit.cyl('brass', 0.052, 0.026, 0.045, sx, ATOP + 0.128, sz, { seg: 9 });
    kit.cyl('candleWax', 0.024, 0.028, ch, sx, ATOP + 0.15 + ch / 2, sz, { seg: 9 });
  }

  // =====================================================================
  // 3. Скамьи двумя блоками: западный x 3.6…5.6 (7 рядов), восточный x 8.7…10.3 (6 рядов)
  // =====================================================================
  const pewRow = (x0, x1, zc) => {
    const cx = (x0 + x1) / 2, w = x1 - x0;
    kit.box('wood', w, 0.07, 0.42, cx, 0.475, zc, { uv: [w / 1.5, 0.28] });
    kit.box('wood', w, 0.1, 0.08, cx, 0.4, zc - 0.2, { uv: [w / 1.5, 0.1] });
    for (const s of [-1, 1]) kit.box('woodDark', 0.12, 0.46, 0.46, cx + s * (w * 0.5 - 0.09), 0.25, zc);
    kit.box('woodDark', w, 0.86, 0.09, cx, 0.58, zc + 0.23, { uv: [w / 1.4, 0.5] });
    kit.box('woodDark', w + 0.06, 0.07, 0.15, cx, 1.03, zc + 0.23);
    kit.box('wood', w - 0.1, 0.05, 0.05, cx, 0.96, zc + 0.16);
    for (const off of [-0.28, 0, 0.28]) {
      kit.cyl('wood', 0.075, 0.075, 0.028, cx + off, 0.76, zc + 0.178, { rx: Math.PI / 2, seg: 12 });
      kit.box('woodLight', 0.04, 0.14, 0.03, cx + off, 0.7, zc + 0.175);
      kit.box('woodDark', 0.02, 0.16, 0.04, cx + off, 0.75, zc + 0.172);
    }
    for (const ex of [x0, x1]) {
      kit.box('woodDark', 0.09, 1.0, 0.5, ex, 0.5, zc, { uv: [0.08, 0.5] });
      kit.box('wood', 0.14, 0.06, 0.56, ex, 1.03, zc);
      kit.cyl('woodDark', 0.06, 0.075, 0.1, ex, 1.1, zc, { seg: 10 });
      kit.sphere('woodLight', 0.07, ex, 1.19, zc, { ws: 8, hs: 6 });
      kit.crystal('brass', 0.035, 0.12, ex, 1.29, zc, { sy: 1 });
      kit.box('woodLight', 0.1, 0.3, 0.34, ex, 0.62, zc, { ry: 0 });
    }
    kit.box('woodDark', w - 0.18, 0.05, 0.32, cx, 0.14, zc - 0.32);
    for (const s of [-1, 1]) kit.box('wood', 0.07, 0.12, 0.34, cx + s * (w * 0.5 - 0.12), 0.075, zc - 0.31);
  };
  const rowsW = [-11.64, -10.81, -9.98, -9.15, -8.32, -7.49, -6.66];
  const rowsE = [-11.64, -10.81, -9.98, -9.15, -7.49, -6.66];
  for (const zc of rowsW) pewRow(3.6, 5.6, zc);
  for (const zc of rowsE) pewRow(8.7, 10.3, zc);
  addCollider(colliders, 3.6, 5.6, -11.9, -6.4, 'chapel-pews-west');
  addCollider(colliders, 8.7, 10.3, -11.9, -6.4, 'chapel-pews-east');
  // Старые книги и ленты на скамьях.
  oldBook(kit, 5.22, 0.51, -9.86, { mat: 'booksOld', w: 0.26, d: 0.18, h: 0.05, ry: 0.25, clasp: true });
  oldBook(kit, 5.25, 0.56, -9.84, { mat: 'booksWarm', w: 0.23, d: 0.16, h: 0.04, ry: -0.15 });
  kit.box('fabricRed', 0.035, 0.01, 0.26, 5.16, 0.565, -9.78, { ry: 0.25 });
  oldBook(kit, 4.9, 0.51, -7.42, { mat: 'booksGreen', w: 0.24, d: 0.17, h: 0.045, ry: -0.3, ribbon: true });
  oldBook(kit, 5.1, 0.51, -10.74, { mat: 'booksRed', w: 0.22, d: 0.16, h: 0.04, ry: 0.1, clasp: true });
  oldBook(kit, 4.55, 0.51, -6.68, { mat: 'booksOld', w: 0.23, d: 0.165, h: 0.04, ry: 0.4 });
  oldBook(kit, 8.98, 0.51, -10.76, { mat: 'booksWarm', w: 0.25, d: 0.17, h: 0.048, ry: -0.2, ribbon: true });
  oldBook(kit, 9.02, 0.565, -10.74, { mat: 'booksOld', w: 0.22, d: 0.15, h: 0.038, ry: 0.12 });
  oldBook(kit, 9.08, 0.51, -7.42, { mat: 'booksGreen', w: 0.24, d: 0.17, h: 0.045, ry: 0.3, clasp: true });
  oldBook(kit, 9.0, 0.51, -6.68, { mat: 'booksOld', w: 0.22, d: 0.16, h: 0.04, ry: -0.35 });
  kit.box('paper', 0.16, 0.008, 0.11, 5.42, 0.515, -8.3, { ry: 0.5 });
  kit.box('paper', 0.15, 0.008, 0.1, 8.95, 0.515, -9.2, { ry: -0.35 });

  // =====================================================================
  // 4. Орган у восточной стены (x 10.45…11.78, z -10.2…-6.5)
  // =====================================================================
  const OX = 11.12;
  kit.box('woodDark', 1.34, 0.16, 3.58, OX, 0.08, -8.35, { uv: [0.67, 1.8] });
  kit.box('wood', 1.26, 0.92, 3.46, 11.14, 0.62, -8.35, { uv: [0.63, 1.73] });
  kit.box('woodDark', 1.3, 0.1, 3.56, 11.16, 1.1, -8.35, { uv: [0.65, 1.78] });
  for (const pz of [-9.5, -8.35, -7.2]) {
    kit.box('woodDark', 0.045, 0.68, 0.92, 10.495, 0.62, pz);
    kit.box('wood', 0.035, 0.52, 0.72, 10.475, 0.62, pz);
    kit.box('woodLight', 0.03, 0.08, 0.5, 10.46, 0.86, pz);
    kit.box('woodLight', 0.03, 0.08, 0.5, 10.46, 0.38, pz);
    kit.cyl('wood', 0.07, 0.07, 0.03, 10.47, 0.62, pz - 0.36, { rz: Math.PI / 2, seg: 10 });
    kit.cyl('wood', 0.07, 0.07, 0.03, 10.47, 0.62, pz + 0.36, { rz: Math.PI / 2, seg: 10 });
  }
  // Клавиатура: полка, белые и чёрные клавиши (динамика), регистры.
  kit.box('woodDark', 0.22, 0.06, 1.48, 10.5, 1.13, -8.35);
  kit.box('wood', 0.08, 0.13, 1.74, 10.49, 1.34, -8.35, { uv: [0.05, 0.85] });
  for (let i = 0; i < 8; i++) {
    kit.sphere('brass', 0.03, 10.43, 1.34, -9.1 + i * 0.214, { ws: 8, hs: 5 });
    kit.cyl('brass', 0.013, 0.016, 0.045, 10.455, 1.34, -9.1 + i * 0.214, { rz: Math.PI / 2, seg: 7 });
  }
  for (const ez of [-9.18, -7.52]) {
    kit.box('woodDark', 0.3, 0.26, 0.09, 10.48, 1.28, ez, { uv: [0.15, 0.13] });
    kit.crystal('woodLight', 0.05, 0.12, 10.44, 1.44, ez);
    kit.cyl('wood', 0.06, 0.06, 0.03, 10.36, 1.25, ez, { rz: Math.PI / 2, seg: 10 });
  }
  // Пюпитр с раскрытыми нотами.
  kit.box('woodDark', 0.045, 0.42, 1.16, 10.63, 1.52, -8.35, { rz: 0.2 });
  kit.box('wood', 0.035, 0.36, 1.0, 10.6, 1.52, -8.35, { rz: 0.2 });
  kit.box('booksOld', 0.028, 0.34, 1.0, 10.575, 1.54, -8.35, { rz: 0.2 });
  for (const s of [-1, 1]) {
    kit.box('fabricCream', 0.024, 0.29, 0.45, 10.55, 1.55, -8.35 + s * 0.235, { rz: 0.2 });
    for (let i = 0; i < 4; i++) kit.box('ink', 0.008, 0.006, 0.36, 10.535, 1.608 - i * 0.022, -8.35 + s * 0.235, { rz: 0.2 });
    for (let i = 0; i < 5; i++) kit.box('ink', 0.01, 0.018, 0.02, 10.533, 1.6 - i * 0.022, -8.35 + s * 0.235 + (i % 2 ? 0.08 : -0.07), { rz: 0.2 });
  }
  kit.box('fabricRed', 0.016, 0.3, 0.03, 10.54, 1.51, -8.05, { rz: 0.2 });
  // Импост, корпус, башенки и резной верх.
  kit.box('woodDark', 1.32, 0.16, 3.68, 11.16, 2.2, -8.35, { uv: [0.66, 1.84] });
  kit.box('woodLight', 0.08, 0.06, 3.5, 10.53, 2.26, -8.35);
  kit.box('woodDark', 0.16, 2.12, 3.3, 11.7, 3.32, -8.35, { uv: [0.5, 1.5] });
  kit.box('woodDark', 0.34, 2.05, 0.52, 11.5, 3.3, -9.84, { uv: [0.17, 1.0] });
  kit.box('woodDark', 0.34, 2.05, 0.52, 11.5, 3.3, -6.86, { uv: [0.17, 1.0] });
  for (const tz of [-10.08, -9.6, -7.1, -6.62]) {
    kit.box('wood', 0.36, 2.0, 0.1, 11.42, 3.3, tz, { uv: [0.2, 1.0] });
    kit.crystal('woodLight', 0.06, 0.16, 11.42, 4.38, tz);
    kit.crystal('brass', 0.035, 0.1, 11.42, 4.5, tz);
  }
  kit.box('woodDark', 0.52, 0.16, 3.64, 11.52, 4.36, -8.35, { uv: [0.26, 1.8] });
  kit.box('wood', 0.56, 0.06, 3.72, 11.5, 4.29, -8.35);
  for (const [fz, fh] of [[-9.85, 0.34], [-8.35, 0.44], [-6.85, 0.34]]) {
    kit.crystal('woodLight', 0.09, fh, 11.48, 4.5 + fh * 0.4, fz);
    kit.crystal('brass', 0.04, 0.14, 11.48, 4.62 + fh * 0.45, fz);
  }
  // Резная роза и стрельчатые арки над трубами.
  kit.cyl('wood', 0.26, 0.26, 0.06, 11.17, 4.06, -8.35, { rz: Math.PI / 2, seg: 16 });
  kit.torus('brass', 0.26, 0.035, 11.14, 4.06, -8.35, { ry: Math.PI / 2, tubular: 20, radial: 5 });
  kit.torus('woodLight', 0.15, 0.03, 11.13, 4.06, -8.35, { ry: Math.PI / 2, tubular: 16, radial: 4 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047;
    kit.crystal('woodLight', 0.07, 0.14, 11.12, 4.06 + Math.sin(a) * 0.11, -8.35 + Math.cos(a) * 0.11, { rz: a + 0.6, sy: 0.6 });
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const az = -8.35 + s * (0.62 + i * 0.36);
      kit.box('woodLight', 0.07, 0.44, 0.07, 10.83, 3.92, az, { rx: s * (0.45 + i * 0.1) });
    }
  }
  // Трубы органа (19 шт.): три башни, латунные раструбы и устья.
  for (let i = 0; i < 19; i++) {
    const z = -10.02 + i * 0.186, off = z + 8.35, a = Math.abs(off);
    const r = 0.04 + 0.03 * Math.exp(-Math.pow((a - 1.45) / 0.5, 2)) + 0.018 * Math.exp(-Math.pow(off / 0.42, 2));
    const h = 1.1 + 0.68 * Math.exp(-Math.pow(off / 0.5, 2)) + 0.6 * Math.exp(-Math.pow((a - 1.45) / 0.3, 2));
    const x = 11.02 - 0.06 * Math.cos((off / 1.8) * Math.PI * 0.5), base = 2.28;
    kit.cyl(i % 2 ? 'metal' : 'brass', r, r, h, x, base + h / 2, z, { seg: 10, uv: [0.35, 1.4] });
    kit.cyl('brass', r * 1.28, r * 1.42, 0.15, x, base + 0.075, z, { seg: 10 });
    kit.box('ink', 0.02, 0.14, r * 1.05, x - r * 0.95, base + 0.23, z);
    kit.torus('brass', r * 1.04, 0.013, x, base + 0.31, z, { rx: Math.PI / 2, tubular: 12, radial: 4 });
    kit.torus('metal', r * 1.06, 0.015, x, base + h - 0.04, z, { rx: Math.PI / 2, tubular: 12, radial: 4 });
    if (i % 3 === 1) kit.cone('brass', r * 1.28, 0.2, x, base + h + 0.1, z, { seg: 10 });
  }
  // Скамья органиста.
  kit.box('woodDark', 0.48, 0.09, 0.84, 10.21, 0.5, -8.32, { uv: [0.24, 0.42] });
  kit.box('fabricRed', 0.42, 0.06, 0.72, 10.21, 0.575, -8.32);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    kit.cyl('woodDark', 0.04, 0.055, 0.46, 10.21 + sx * 0.19, 0.23, -8.32 + sz * 0.34, { seg: 9 });
    kit.sphere('wood', 0.06, 10.21 + sx * 0.19, 0.46, -8.32 + sz * 0.34, { ws: 7, hs: 5 });
  }
  kit.box('woodDark', 0.05, 0.05, 0.72, 10.21, 0.2, -8.32);
  addCollider(colliders, 10.44, 11.8, -10.2, -6.5, 'chapel-organ');
  addCollider(colliders, 9.98, 10.46, -8.74, -7.9, 'chapel-organ-bench');

  // Динамика органа: клавиши, меха, ноты, свечение труб.
  const whiteMat = matOf(mats, 'accentBone', 0xe8dcc0), blackMat = matOf(mats, 'woodDark', 0x2a1c14);
  const whiteGeo = new THREE.BoxGeometry(0.17, 0.03, 0.082), blackGeo = new THREE.BoxGeometry(0.105, 0.038, 0.05);
  const whiteKeys = [], blackKeys = [];
  for (let i = 0; i < 15; i++) {
    const m = new THREE.Mesh(whiteGeo, whiteMat);
    m.position.set(10.44, 1.18, -9.008 + i * 0.094);
    group.add(m);
    whiteKeys.push({ m, baseY: 1.18, press: 0 });
  }
  for (let i = 0; i < 14; i++) {
    if (i % 7 === 2 || i % 7 === 6) continue;
    const m = new THREE.Mesh(blackGeo, blackMat);
    m.position.set(10.47, 1.222, -9.008 + (i + 0.5) * 0.094);
    group.add(m);
    blackKeys.push({ m, baseY: 1.222, press: 0 });
  }
  const whiteT = new Float32Array(15), blackT = new Float32Array(10);
  const bellows = [];
  for (const bz of [-9.72, -6.98]) {
    const b = new BuildKit(mats), bg = new THREE.Group();
    b.box('fabricRed', 0.27, 0.52, 0.38, 0, 0.3, 0);
    for (const sy of [0.07, 0.2, 0.33, 0.46]) {
      b.box('fabricCream', 0.29, 0.025, 0.4, 0, sy, 0);
      b.box('woodDark', 0.34, 0.045, 0.46, 0, sy - 0.03, 0);
    }
    b.box('wood', 0.36, 0.055, 0.48, 0, 0.56, 0);
    b.box('woodDark', 0.32, 0.05, 0.44, 0, 0.02, 0);
    b.cyl('brass', 0.028, 0.05, 0.16, -0.24, 0.28, 0, { rz: Math.PI / 2, seg: 9 });
    b.torus('brass', 0.04, 0.012, -0.32, 0.28, 0, { ry: Math.PI / 2, tubular: 10, radial: 4 });
    b.sphere('brass', 0.028, 0, 0.6, 0, { ws: 7, hs: 5 });
    b.flush(bg);
    bg.position.set(10.7, 2.3, bz);
    group.add(bg);
    bellows.push(bg);
  }
  const noteMat = new THREE.MeshBasicMaterial({ color: 0xffe3a8, transparent: true, opacity: 0.92, fog: false, depthWrite: false });
  const notes = [], noteHead = new THREE.SphereGeometry(0.058, 8, 6), noteStem = new THREE.BoxGeometry(0.016, 0.24, 0.016), noteFlag = new THREE.BoxGeometry(0.075, 0.03, 0.016);
  for (let i = 0; i < 9; i++) {
    const n = new THREE.Group();
    const h = new THREE.Mesh(noteHead, noteMat); h.scale.set(1, 0.72, 0.5); h.position.set(0, 0, 0);
    const st = new THREE.Mesh(noteStem, noteMat); st.position.set(0.05, 0.12, 0);
    const fl = new THREE.Mesh(noteFlag, noteMat); fl.position.set(0.085, 0.23, 0); fl.rotation.z = -0.45;
    n.add(h, st, fl);
    n.visible = false;
    n.renderOrder = 6;
    group.add(n);
    notes.push(n);
  }
  const organGlows = [];
  for (const gz of [-9.55, -7.15]) {
    const g = createGlow(mats, 10.9, 3.5, gz, 2.0, 0.2, 'warm');
    g.renderOrder = 6;
    group.add(g);
    organGlows.push(g);
  }

  // =====================================================================
  // 5. Витражные мотивы на боковых стенах, баннеры, гимновая доска
  // =====================================================================
  const glassMat = mats.stainedGlass ? mats.stainedGlass.clone() : new THREE.MeshBasicMaterial({ color: 0x4f7f98 });
  if (glassMat.color) glassMat.color = glassMat.color.clone();
  const lancetGlows = [];
  const addLancet = (side, z) => {
    const west = side < 0;
    const x = west ? 2.645 : 11.755, fx = west ? 2.685 : 11.715;
    const ry = west ? Math.PI / 2 : -Math.PI / 2;
    for (const [py, ph] of [[2.72, 1.5], [3.47, 0.44]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, ph), glassMat);
      m.position.set(x, py, z);
      m.rotation.set(0, ry, 0);
      if (py > 3) m.rotation.z = Math.PI / 4;
      group.add(m);
    }
    for (const s of [-1, 1]) kit.box('stoneLight', 0.11, 1.62, 0.075, fx, 2.72, z + s * 0.345, { uv: [0.05, 0.8] });
    for (const s of [-1, 1]) kit.box('stoneLight', 0.11, 0.86, 0.075, fx, 3.28, z + s * 0.21, { rz: s * 0.66 });
    kit.box('stoneLight', 0.15, 0.08, 0.9, fx - (west ? -0.015 : 0.015), 1.93, z);
    kit.box('mossStone', 0.08, 0.05, 0.5, fx, 1.985, z, { rz: 0.02 });
    kit.crystal('stoneLight', 0.07, 0.14, fx, 3.8, z);
    const g = createGlow(mats, west ? 2.95 : 11.45, 2.85, z, 1.5, 0.16, 'cold');
    group.add(g);
    lancetGlows.push(g);
  };
  // Свои витражные мотивы — только в свободных простенках (окна архитектора не трогаем).
  addLancet(1, -4.42);
  // Баннеры на западной стене (между пилястрами).
  const banner = (z, cloth, trim) => {
    kit.cyl('woodDark', 0.035, 0.035, 0.92, 2.7, 3.78, z, { rx: Math.PI / 2, seg: 8 });
    for (const s of [-1, 1]) kit.sphere('brass', 0.055, 2.7, 3.78, z + s * 0.47, { ws: 7, hs: 5 });
    kit.box(cloth, 0.03, 1.95, 0.68, 2.66, 2.79, z, { uv: [0.35, 1.0] });
    kit.box(trim, 0.036, 0.085, 0.72, 2.685, 3.74, z);
    kit.box(trim, 0.036, 0.085, 0.72, 2.685, 1.86, z);
    for (const s of [-1, 1]) kit.box(trim, 0.036, 1.9, 0.06, 2.685, 2.79, z + s * 0.31);
    kit.cyl('accentGold', 0.2, 0.2, 0.022, 2.7, 2.86, z, { rz: Math.PI / 2, seg: 18 });
    kit.torus('accentGold', 0.2, 0.022, 2.71, 2.86, z, { ry: Math.PI / 2, tubular: 18, radial: 4 });
    kit.box('accentGold', 0.03, 0.3, 0.055, 2.715, 2.86, z);
    kit.box('accentGold', 0.03, 0.055, 0.2, 2.715, 2.9, z);
    for (let i = 0; i < 6; i++) kit.box('accentGold', 0.03, 0.11, 0.035, 2.69, 1.77, z - 0.255 + i * 0.102);
    for (let i = 0; i < 7; i++) kit.crystal('accentGold', 0.028, 0.09, 2.69, 3.66, z - 0.27 + i * 0.09, { rz: 0.25 });
  };
  banner(-4.42, 'fabricRed', 'accentGold');
  // Два розеточных витражных мотива на южной стене (западнее входа; окна архитектора на зап./вост. стенах не трогаем).
  for (const [mx, my] of [[3.45, 2.6], [4.15, 2.6]]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.25, 24), glassMat);
    m.position.set(mx, my, -3.475); m.rotation.y = Math.PI; group.add(m);
    kit.torus('stoneLight', 0.27, 0.05, mx, my, -3.51, { tubular: 24, radial: 5 });
    kit.torus('stone', 0.205, 0.022, mx, my, -3.5, { tubular: 20, radial: 4 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + 0.39;
      kit.crystal(i % 2 ? 'stoneLight' : 'stone', 0.045, 0.13, mx + Math.cos(a) * 0.31, my + Math.sin(a) * 0.31, -3.51, { rz: a - Math.PI / 2, sy: 0.8 });
    }
    kit.sphere('brass', 0.045, mx, my, -3.526, { ws: 8, hs: 5, sz: 0.4 });
    const g = createGlow(mats, mx, my, -3.62, 0.95, 0.14, 'cold');
    group.add(g); lancetGlows.push(g);
  }
  // Гимновая доска на южной стене (западнее входа, правее бра архитектора).
  const HBX = 5.5, HBY = 2.56;
  kit.box('woodDark', 0.84, 1.0, 0.07, HBX, HBY, -3.51, { uv: [0.42, 0.5] });
  kit.box('wood', 0.7, 0.86, 0.035, HBX, HBY, -3.55);
  kit.box('woodDark', 0.94, 0.09, 0.11, HBX, HBY + 0.55, -3.525);
  for (const s of [-1, 1]) kit.sphere('brass', 0.05, HBX + s * 0.44, HBY + 0.55, -3.565, { ws: 7, hs: 5 });
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    kit.box(col === 0 ? 'accentGold' : 'accentBone', 0.09, 0.085, 0.018, HBX - 0.24 + col * 0.12, HBY + 0.3 - row * 0.19, -3.578);
    kit.box('ink', 0.05, 0.032, 0.012, HBX - 0.24 + col * 0.12, HBY + 0.3 - row * 0.19, -3.592, { rz: (row + col) % 3 === 0 ? 0.25 : 0 });
  }

  // =====================================================================
  // 6. Аналой, статуи, купель, свечная лавка, столик у южной стены
  // =====================================================================
  // Аналой (4.75, -12.35).
  const LX = 4.75, LZ = -12.35;
  kit.box('woodDark', 0.56, 0.09, 0.5, LX, 0.045, LZ);
  for (const s of [-1, 1]) kit.box('wood', 0.4, 0.07, 0.08, LX, 0.02, LZ + s * 0.2, { ry: 0.0 });
  kit.cyl('woodDark', 0.075, 0.095, 0.1, LX, 0.13, LZ, { seg: 10 });
  kit.cyl('wood', 0.05, 0.065, 0.8, LX, 0.56, LZ, { seg: 10 });
  kit.sphere('woodLight', 0.09, LX, 0.55, LZ, { ws: 10, hs: 6, sy: 0.7 });
  kit.torus('woodDark', 0.075, 0.022, LX, 0.66, LZ, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.torus('woodDark', 0.065, 0.02, LX, 0.26, LZ, { rx: Math.PI / 2, tubular: 12, radial: 4 });
  kit.box('woodDark', 0.64, 0.055, 0.56, LX, 1.13, LZ, { rx: 0.42 });
  kit.box('wood', 0.56, 0.03, 0.48, LX, 1.16, LZ, { rx: 0.42 });
  for (const s of [-1, 1]) {
    kit.box('woodDark', 0.055, 0.3, 0.46, LX + s * 0.3, 1.12, LZ, { rx: 0.42 });
    kit.sphere('woodLight', 0.05, LX + s * 0.3, 1.31, LZ - 0.1, { ws: 7, hs: 5 });
    kit.box('booksOld', 0.26, 0.032, 0.36, LX + s * 0.132, 1.186, LZ - 0.015, { rx: 0.42 });
    kit.box('fabricCream', 0.235, 0.028, 0.33, LX + s * 0.132, 1.2, LZ - 0.015, { rx: 0.42 });
    for (let i = 0; i < 4; i++) kit.box('ink', 0.15, 0.005, 0.008, LX + s * 0.132, 1.232 - i * 0.019, LZ - 0.02 + i * 0.013, { rx: 0.42 });
  }
  kit.box('accentGold', 0.04, 0.03, 0.35, LX, 1.13, LZ + 0.01, { rx: 0.42 });
  kit.box('fabricRed', 0.03, 0.012, 0.38, LX + 0.12, 1.2, LZ + 0.05, { rx: 0.42, ry: 0.12 });
  addCollider(colliders, 4.42, 5.08, -12.68, -12.02, 'chapel-lectern');

  // Статуя слева (северо-западный угол): святая с книгой.
  const statueBase = (sx, sz) => {
    kit.box('stone', 0.64, 0.12, 0.64, sx, 0.06, sz, { uv: [0.32, 0.32] });
    kit.box('stoneLight', 0.5, 0.6, 0.5, sx, 0.42, sz, { uv: [0.25, 0.3] });
    for (const ax of [-1, 1]) for (const az of [-1, 1]) kit.cyl('stoneLight', 0.04, 0.05, 0.62, sx + ax * 0.22, 0.42, sz + az * 0.22, { seg: 7 });
    kit.box('stoneLight', 0.62, 0.1, 0.62, sx, 0.77, sz);
    kit.box('stone', 0.56, 0.07, 0.56, sx, 0.855, sz);
    kit.box('mossStone', 0.3, 0.06, 0.3, sx - 0.14, 0.14, sz + 0.26, { rz: 0.2 });
    kit.box('woodDark', 0.38, 0.22, 0.03, sx, 0.44, sz + 0.256);
    kit.torus('woodLight', 0.09, 0.018, sx, 0.44, sz + 0.28, { tubular: 12, radial: 4 });
  };
  statueBase(3.14, -13.68);
  {
    const sx = 3.14, sz = -13.68, by = 0.89;
    kit.cone('stoneLight', 0.25, 0.95, sx, by + 0.475, sz, { seg: 12, rx: 0.03 });
    kit.sphere('stoneLight', 0.2, sx, by + 0.9, sz, { ws: 10, hs: 7, sy: 0.8 });
    kit.cyl('stoneLight', 0.16, 0.2, 0.3, sx, by + 1.0, sz, { seg: 10 });
    kit.sphere('accentBone', 0.105, sx, by + 1.12, sz - 0.02, { ws: 10, hs: 7, sy: 1.08 });
    kit.cyl('stone', 0.16, 0.2, 0.22, sx, by + 1.14, sz + 0.035, { seg: 10 });
    kit.cone('stoneLight', 0.14, 0.28, sx, by + 1.27, sz - 0.03, { seg: 9, rx: -0.25 });
    kit.torus('brass', 0.17, 0.02, sx, by + 1.18, sz + 0.11, { tubular: 16, radial: 5 });
    for (const s of [-1, 1]) {
      kit.beam('stoneLight', sx + s * 0.17, by + 0.9, sz, sx + s * 0.08, by + 0.62, sz - 0.14, 0.09, { depth: 0.1 });
      kit.sphere('accentBone', 0.045, sx + s * 0.075, by + 0.6, sz - 0.16, { ws: 7, hs: 5 });
    }
    kit.box('woodDark', 0.16, 0.2, 0.055, sx, by + 0.58, sz - 0.17, { rx: 0.2 });
    kit.box('paper', 0.12, 0.16, 0.012, sx, by + 0.58, sz - 0.2, { rx: 0.2 });
    kit.box('accentGold', 0.022, 0.1, 0.016, sx, by + 0.58, sz - 0.207, { rx: 0.2 });
    kit.box('fabricRed', 0.3, 0.24, 0.04, sx - 0.1, by + 0.38, sz - 0.13, { rz: 0.2, ry: 0.15 });
  }
  addCollider(colliders, 2.82, 3.46, -14.0, -13.36, 'chapel-statue-west');

  // Статуя справа (северо-восточный угол): ангел с державой.
  statueBase(11.1, -13.68);
  {
    const sx = 11.1, sz = -13.68, by = 0.89;
    kit.cone('accentBone', 0.24, 0.95, sx, by + 0.475, sz, { seg: 12 });
    kit.sphere('accentBone', 0.19, sx, by + 0.9, sz, { ws: 10, hs: 7, sy: 0.8 });
    kit.cyl('accentBone', 0.15, 0.19, 0.28, sx, by + 1.0, sz, { seg: 10 });
    kit.sphere('stoneLight', 0.1, sx, by + 1.13, sz - 0.02, { ws: 10, hs: 7, sy: 1.06 });
    kit.torus('brass', 0.15, 0.018, sx, by + 1.2, sz + 0.1, { tubular: 16, radial: 5 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        kit.crystal('stoneLight', 0.07, 0.46 - i * 0.09, sx + s * (0.2 + i * 0.07), by + 0.98 - i * 0.05, sz + 0.12, { rz: s * (0.55 + i * 0.26), sy: 0.5, sx: 1.1 });
      }
      kit.beam('accentBone', sx + s * 0.16, by + 0.88, sz, sx + s * 0.06, by + 0.66, sz - 0.15, 0.085, { depth: 0.09 });
      kit.sphere('accentBone', 0.045, sx + s * 0.055, by + 0.65, sz - 0.17, { ws: 7, hs: 5 });
    }
    kit.sphere('brass', 0.075, sx, by + 0.66, sz - 0.2, { ws: 10, hs: 7 });
    kit.torus('brass', 0.085, 0.018, sx, by + 0.66, sz - 0.2, { tubular: 12, radial: 4 });
    kit.box('brass', 0.025, 0.1, 0.025, sx, by + 0.78, sz - 0.2);
    kit.box('brass', 0.08, 0.025, 0.025, sx, by + 0.8, sz - 0.2);
  }
  addCollider(colliders, 10.78, 11.42, -14.0, -13.36, 'chapel-statue-east');

  // Купель у входа (слева).
  kit.cyl('stone', 0.27, 0.31, 0.1, 3.08, 0.05, -4.62, { seg: 12 });
  kit.cyl('stoneLight', 0.13, 0.19, 0.5, 3.08, 0.35, -4.62, { seg: 10 });
  kit.torus('stone', 0.17, 0.035, 3.08, 0.6, -4.62, { rx: Math.PI / 2, tubular: 14, radial: 5 });
  kit.cyl('stoneLight', 0.34, 0.19, 0.24, 3.08, 0.74, -4.62, { seg: 14 });
  kit.torus('stoneLight', 0.34, 0.04, 3.08, 0.865, -4.62, { rx: Math.PI / 2, tubular: 18, radial: 5 });
  kit.cyl('water', 0.3, 0.3, 0.012, 3.08, 0.85, -4.62, { seg: 16 });
  kit.box('accentGold', 0.035, 0.13, 0.02, 3.08, 0.34, -4.42);
  kit.box('accentGold', 0.09, 0.035, 0.02, 3.08, 0.37, -4.42);
  for (let i = 0; i < 4; i++) kit.sphere('accentBone', 0.035, 3.08 + (i - 1.5) * 0.06, 0.9, -4.6 + (i % 2) * 0.05, { ws: 6, hs: 4 });
  addCollider(colliders, 2.74, 3.42, -4.96, -4.28, 'chapel-font');

  // Свечная лавка у восточной стены (11.24…11.8, -12.84…-11.26); ниже окна архитектора (sill 2.15).
  const VX = 11.52, VZ = -12.05;
  kit.box('woodDark', 0.56, 0.07, 1.5, VX, 0.8, VZ, { uv: [0.28, 0.75] });
  kit.box('wood', 0.5, 0.08, 1.4, VX, 0.74, VZ);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('woodDark', 0.07, 0.72, 0.07, VX + sx * 0.23, 0.36, VZ + sz * 0.67);
  kit.box('woodDark', 0.46, 0.05, 1.34, VX, 0.24, VZ);
  kit.box('woodDark', 0.05, 1.16, 1.5, 11.775, 1.38, VZ, { uv: [0.04, 0.75] });
  kit.box('woodLight', 0.1, 0.08, 1.58, 11.74, 1.99, VZ);
  for (const s of [-1, 1]) kit.crystal('woodLight', 0.06, 0.14, 11.74, 2.07, VZ + s * 0.72);
  kit.box('fabricRed', 0.05, 0.18, 0.8, 11.745, 1.68, VZ);
  kit.cyl('accentGold', 0.13, 0.13, 0.025, 11.72, 1.68, VZ, { rz: Math.PI / 2, seg: 14 });
  for (let tier = 0; tier < 3; tier++) {
    const tx = 11.42 + tier * 0.13, ty = 0.9 + tier * 0.16;
    kit.box('woodDark', 0.22, 0.045, 1.34, tx, ty, VZ);
    kit.box('wood', 0.05, 0.16, 1.34, tx + 0.1, ty - 0.075, VZ);
    for (let i = 0; i < 5; i++) {
      const cz = -12.64 + i * 0.295, red = (tier + i) % 4 === 0, lit = (tier + i) % 3 !== 1 && !(tier === 1 && i === 0);
      const top = ty + 0.0225;
      kit.cyl('brass', 0.05, 0.06, 0.03, tx, top + 0.015, cz, { seg: 10 });
      if (red) {
        kit.cyl('accentRed', 0.036, 0.042, 0.1, tx, top + 0.08, cz, { seg: 9 });
        kit.torus('brass', 0.04, 0.011, tx, top + 0.13, cz, { rx: Math.PI / 2, tubular: 10, radial: 4 });
      } else {
        kit.cyl('candleWax', 0.023, 0.028, 0.085 + (i % 3) * 0.018, tx, top + 0.07 + (i % 3) * 0.009, cz, { seg: 9 });
      }
      if (lit) {
        const fy = top + (red ? 0.13 : 0.115 + (i % 3) * 0.018);
        firesVotive.push([tx, fy, cz, 0.56 + (i % 2) * 0.1, (tier * 1.7 + i * 0.83) % 6.28]);
      }
    }
  }
  for (let i = 0; i < 4; i++) oldBook(kit, 11.36, 0.86 + i * 0.05, -12.3 - (i % 2) * 0.03, { mat: i % 2 ? 'booksOld' : 'booksWarm', w: 0.22, d: 0.16, h: 0.042, ry: 0.1 * i });
  addCollider(colliders, 11.24, 11.8, -12.84, -11.26, 'chapel-votive');

  // Столик-креденция у южной стены (восточнее входа).
  kit.box('woodDark', 1.86, 0.06, 0.38, 9.95, 0.88, -3.64, { uv: [0.93, 0.19] });
  kit.box('wood', 1.74, 0.07, 0.32, 9.95, 0.815, -3.64);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    kit.cyl('woodDark', 0.035, 0.045, 0.8, 9.95 + sx * 0.8, 0.4, -3.64 + sz * 0.13, { seg: 9 });
    kit.sphere('wood', 0.055, 9.95 + sx * 0.8, 0.79, -3.64 + sz * 0.13, { ws: 7, hs: 5 });
  }
  kit.box('woodDark', 1.64, 0.04, 0.26, 9.95, 0.26, -3.64);
  for (let i = 0; i < 3; i++) oldBook(kit, 9.3, 0.91 + i * 0.048, -3.64, { mat: i === 1 ? 'booksGreen' : 'booksOld', w: 0.25, d: 0.17, h: 0.046, ry: 0.18 * i, clasp: i === 2 });
  // Кружка для пожертвований.
  kit.box('woodDark', 0.26, 0.2, 0.2, 9.75, 1.01, -3.62);
  kit.box('brass', 0.27, 0.03, 0.21, 9.75, 1.12, -3.62);
  kit.box('ink', 0.1, 0.01, 0.025, 9.75, 1.137, -3.62);
  kit.sphere('brass', 0.025, 9.75, 1.04, -3.515, { ws: 7, hs: 5 });
  // Кувшин и чаша для омовения.
  kit.cyl('stoneLight', 0.09, 0.12, 0.22, 10.24, 1.02, -3.64, { seg: 10 });
  kit.cyl('stoneLight', 0.05, 0.085, 0.07, 10.24, 1.165, -3.64, { seg: 10 });
  kit.torus('stoneLight', 0.08, 0.016, 10.32, 1.06, -3.64, { ry: 0.1, arc: Math.PI * 1.15, tubular: 10, radial: 4 });
  kit.cyl('brass', 0.16, 0.1, 0.07, 10.56, 0.945, -3.64, { seg: 12 });
  kit.torus('brass', 0.16, 0.016, 10.56, 0.985, -3.64, { rx: Math.PI / 2, tubular: 14, radial: 4 });
  kit.cyl('water', 0.13, 0.13, 0.01, 10.56, 0.984, -3.64, { seg: 12 });
  addCollider(colliders, 8.98, 10.92, -3.84, -3.45, 'chapel-credence');

  // =====================================================================
  // 7. Кадило под потолком слева от алтаря (маятник + дым)
  // =====================================================================
  const CEN = { x: 4.72, y: 4.98, z: -12.55 };
  const censer = new THREE.Group();
  censer.name = 'censer';
  censer.position.set(CEN.x, CEN.y, CEN.z);
  {
    const b = new BuildKit(mats);
    b.cyl('metal', 0.075, 0.09, 0.035, 0, -0.02, 0, { seg: 10 });
    b.torus('metal', 0.045, 0.012, 0, -0.055, 0, { tubular: 10, radial: 4 });
    for (let i = 0; i < 12; i++) {
      const ly = -0.12 - i * 0.14;
      b.torus('metal', 0.036, 0.011, 0, ly, 0, i % 2 ? { ry: Math.PI / 2, tubular: 10, radial: 4 } : { tubular: 10, radial: 4 });
    }
    b.torus('brass', 0.05, 0.014, 0, -1.82, 0, { tubular: 10, radial: 4 });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.4;
      b.beam('metal', 0, -1.84, 0, Math.cos(a) * 0.115, -2.02, Math.sin(a) * 0.115, 0.016, { depth: 0.016 });
    }
    b.sphere('brass', 0.12, 0, -2.08, 0, { ws: 12, hs: 8, sy: 0.85 });
    b.torus('brass', 0.118, 0.022, 0, -2.02, 0, { rx: Math.PI / 2, tubular: 16, radial: 5 });
    b.cyl('brass', 0.035, 0.15, 0.1, 0, -1.95, 0, { seg: 12 });
    b.cone('brass', 0.115, 0.14, 0, -1.88, 0, { seg: 10 });
    b.sphere('brass', 0.035, 0, -1.8, 0, { ws: 8, hs: 5 });
    b.crystal('brass', 0.04, 0.12, 0, -2.22, 0);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      b.box('ink', 0.035, 0.045, 0.02, Math.cos(a) * 0.112, -2.07, Math.sin(a) * 0.112, { ry: -a + Math.PI / 2 });
    }
    b.flush(censer);
  }
  const censerGlow = createGlow(mats, 0, -2.02, 0, 0.55, 0.24, 'warm');
  censer.add(censerGlow);
  group.add(censer);
  const smoke = [];
  for (let i = 0; i < 5; i++) {
    const s = createGlow(mats, CEN.x, 2.9, CEN.z, 0.3, 0.085, 'cold');
    s.renderOrder = 6;
    group.add(s);
    smoke.push({ spr: s, phase: i / 5 + rng() * 0.04, dx: (rng() - 0.5) * 0.28, dz: (rng() - 0.5) * 0.24 });
  }

  // =====================================================================
  // 8. Пламя, свечение, витражная вспышка (без PointLight!)
  // =====================================================================
  const addFire = (x, y, z, scale, strength, phase, glowSize, glowOpacity, glowY) => {
    const fl = createFlame(mats, x, y, z, scale), gl = createGlow(mats, x, y + (glowY ?? 0.12), z, glowSize ?? 0.6, glowOpacity ?? 0.36, 'warm');
    group.add(fl, gl);
    fires.push({ fl, gl, strength, phase });
  };
  for (const [sx, sz, ch, ph] of [[8.2, -13.66, 0.13, 0.7], [8.46, -13.5, 0.1, 2.4]]) addFire(sx, ATOP + 0.15 + ch + 0.012, sz, 0.82, 0.9, ph, 0.7, 0.42, 0.1);
  for (const [fx, fy, fz, fs, ph] of firesVotive) addFire(fx, fy, fz, fs, 0.82, ph, 0.55, 0.34, 0.09);
  // Витражная вспышка: свечение, три луча и подсветка боковых витражей.
  const windowGlow = createGlow(mats, 7.2, 2.9, -13.6, 2.6, 0.62, 'warm');
  windowGlow.renderOrder = 6;
  windowGlow.visible = false;
  group.add(windowGlow);
  const shafts = [];
  for (const [sx, sw, base] of [[6.65, 1.05, 0.24], [7.2, 1.35, 0.34], [7.72, 1.05, 0.24]]) {
    const s = createGlow(mats, sx, 2.3, -13.15, sw, base, 'warm');
    s.scale.set(sw, 3.3, 1);
    s.renderOrder = 5;
    s.visible = false;
    group.add(s);
    shafts.push(s);
  }

  // Сливаем статику (если бы firesVotive объявлялся выше — порядок не важен: статика уже в kit).
  kit.flush(group);

  // =====================================================================
  // 9. API и анимация
  // =====================================================================
  let candleLit = false, organT = 0, organElapsed = 0, pulseT = 0, organAmt = 0, pumpAmt = 0;

  function setCandleLit(lit) {
    const next = !!lit;
    if (next === candleLit) return candleLit;
    candleLit = next;
    candleFlame.visible = next;
    candleGlow.visible = next;
    return candleLit;
  }
  function playOrgan() { organT = ORGAN_DUR; organElapsed = 0; return true; }
  function pulseWindow() { pulseT = PULSE_DUR; return true; }

  function update(dt, time) {
    const d = Math.min(Math.max(dt, 0), 0.05), t = time || 0;
    flickerFlame(candleFlame, candleGlow, t, 1, 0.45, candleLit);
    for (let i = 0; i < fires.length; i++) flickerFlame(fires[i].fl, fires[i].gl, t, fires[i].strength, fires[i].phase, true);
    // Кадило: маятник и дымок.
    const rz = 0.06 * Math.sin(t * 0.72 + 0.4) + 0.025 * Math.sin(t * 0.31), rx = 0.045 * Math.sin(t * 0.56 + 1.2);
    censer.rotation.z = rz; censer.rotation.x = rx;
    censerGlow.material.opacity = 0.22 + 0.06 * Math.sin(t * 5.2);
    const cx = CEN.x + 2.05 * Math.sin(rz), cy = CEN.y - 2.05 * Math.cos(rz) * Math.cos(rx), cz = CEN.z - 2.05 * Math.sin(rx);
    for (let i = 0; i < smoke.length; i++) {
      const p = smoke[i], tt = (t * (0.2 + i * 0.012) + p.phase) % 1;
      const s = 0.24 + tt * 0.65;
      p.spr.scale.set(s, s, 1);
      p.spr.position.set(cx + p.dx * tt + Math.sin(t * 0.8 + p.phase * 9) * 0.07, cy + 0.08 + tt * 0.75, cz + 0.02 + p.dz * tt);
      if (p.spr.material) p.spr.material.opacity = 0.085 * Math.sin(Math.PI * tt) * (0.78 + 0.22 * Math.sin(t * 1.3 + p.phase * 11));
    }
    // Орган: таймер, клавиши, меха, ноты, свечение труб.
    organT = Math.max(0, organT - d);
    const playing = organT > 0;
    organAmt = damp(organAmt, playing ? 1 : 0, playing ? 8 : 3, d);
    if (playing) organElapsed += d;
    pumpAmt = damp(pumpAmt, playing ? 1 : 0, 7, d);
    const pump = 0.5 + 0.5 * Math.sin(organElapsed * 7.6);
    for (let i = 0; i < bellows.length; i++) bellows[i].scale.y = 0.56 + 0.44 * pumpAmt * (0.55 + 0.45 * pump);
    whiteT.fill(0); blackT.fill(0);
    if (playing) {
      const step = organElapsed / KEY_STEP, idx = Math.floor(step) % KEY_SEQ.length, frac = step - Math.floor(step);
      const cur = KEY_SEQ[idx], prev = KEY_SEQ[(idx + KEY_SEQ.length - 1) % KEY_SEQ.length];
      whiteT[cur] = 1;
      if (cur + 2 < 15) whiteT[cur + 2] = 1;
      if (idx % 4 === 3 && cur + 4 < 15) whiteT[cur + 4] = 1;
      if (frac < 0.42) whiteT[prev] = Math.max(whiteT[prev], 0.65);
      const bl = (cur * 3 + idx) % 10;
      if (idx % 2 === 0) blackT[bl] = 1;
      if (idx % 5 === 2) blackT[(bl + 3) % 10] = 1;
    }
    for (let i = 0; i < whiteKeys.length; i++) {
      const k = whiteKeys[i];
      k.press = damp(k.press, whiteT[i], whiteT[i] > k.press ? 22 : 10, d);
      k.m.position.y = k.baseY - 0.022 * k.press;
    }
    for (let i = 0; i < blackKeys.length; i++) {
      const k = blackKeys[i];
      k.press = damp(k.press, blackT[i], blackT[i] > k.press ? 22 : 10, d);
      k.m.position.y = k.baseY - 0.02 * k.press;
    }
    for (let i = 0; i < organGlows.length; i++) organGlows[i].material.opacity = 0.2 * organAmt * (0.82 + 0.18 * Math.sin(t * 3.1 + i * 1.7));
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], tt = (organElapsed * 0.46 + i / notes.length) % 1;
      n.visible = playing && organAmt > 0.03;
      if (!n.visible) continue;
      const env = Math.sin(Math.PI * Math.min(1, tt * 1.06)), s = 0.35 + 1.0 * env;
      n.scale.set(s, s, s);
      n.position.set(10.74 - tt * 0.5 + Math.sin(tt * 5 + i) * 0.06, 3.02 + tt * 1.35, -9.35 + i * 0.24 + Math.sin(tt * 6.3 + i * 1.9) * 0.14);
      n.rotation.set(0.25 * Math.sin(tt * 4 + i), 0.5 * Math.sin(tt * 3 + i), 0.35 * Math.sin(tt * 5 + i * 0.7));
    }
    // Витражная вспышка (сам витраж архитектора не трогаем — только своё свечение и мотивы).
    pulseT = Math.max(0, pulseT - d);
    const pp = pulseT > 0 ? Math.pow(Math.sin(Math.min(1, (PULSE_DUR - pulseT) / PULSE_DUR) * Math.PI), 1.25) : 0;
    windowGlow.visible = pp > 0.004;
    windowGlow.material.opacity = 0.62 * pp;
    const ws = 2.2 + 0.9 * pp;
    windowGlow.scale.set(ws, ws, 1);
    for (let i = 0; i < shafts.length; i++) {
      shafts[i].visible = pp > 0.004;
      shafts[i].material.opacity = (i === 1 ? 0.34 : 0.24) * pp * (0.9 + 0.1 * Math.sin(t * 11 + i * 2.1));
    }
    for (let i = 0; i < lancetGlows.length; i++) lancetGlows[i].material.opacity = 0.13 + 0.5 * pp;
    if (glassMat.color) glassMat.color.setRGB(1 + 0.35 * pp, 1 + 0.26 * pp, 1 + 0.14 * pp);
  }

  return {
    group, colliders, hotspots,
    api: { setCandleLit, playOrgan, pulseWindow },
    update,
  };
}
