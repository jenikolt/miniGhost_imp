// miniGhost · js/world/props-library.js
// Реквизит Библиотеки: книжные шкафы с разноцветными корешками, лестница-стремянка,
// письменный стол с раскрытым томом, перьями, свитками и чернильницей, стул,
// стоячий глобус, кресло, боковой столик, ковры, портреты, бюст и висящие фонари.
// Статика сливается через BuildKit; динамика (глобус, стремянка, страницы, пламя) — отдельно.
// PointLight не создаём: свет комнаты задаёт castle.js.
import * as THREE from 'three';
import {
  BuildKit, addCollider, makeRng, clamp, damp,
  createFlame, createGlow, flickerFlame,
} from './kit.js';

const ROOM = 'library';
const DOOR_Z = -3.45; // южное лицо стены библиотеки

// Точки прицеливания строго из docs/CONTRACT.md; range — только у стремянки.
const HOTSPOT_DEFS = [
  { id: 'library-candle', verb: 'Зажечь', label: 'свечу памяти', point: [-8.08, 1.15, -7.35] },
  { id: 'library-tome', verb: 'Прочитать', label: 'раскрытый том', point: [-6.95, 1.07, -7.28] },
  { id: 'library-globe', verb: 'Покрутить', label: 'старый глобус', point: [-9.72, 1.10, -5.20] },
  { id: 'library-ladder', verb: 'Тронуть', label: 'библиотечную стремянку', point: [-10.26, 1.80, -8.70], range: 3.0 },
];

const BOOK_MATS = ['booksWarm', 'booksRed', 'booksGreen', 'booksOld', 'booksWarm', 'booksRed',
  'booksGreen', 'booksOld', 'fabricRed', 'fabricGreen', 'fabricBlue', 'accentBone'];

export function buildLibraryProps(mats, textures) {
  mats = mats || {};
  void textures;
  const group = new THREE.Group();
  group.name = 'props-library';
  const kit = new BuildKit(mats);
  const colliders = [];
  const hotspots = HOTSPOT_DEFS.map((h) => ({ ...h, room: ROOM, point: h.point.slice() }));
  const rng = makeRng(0x11b2);
  const flames = [];

  // --- состояние анимаций ---
  let candleLit = false;
  let globeVel = 0;
  let globeAngle = 0;
  let ladderKick = 0;
  let tomeFlip = -1;
  let tomeLeaf = null;
  let globeSpin = null;
  let ladderGroup = null;
  let memFlame = null;
  let memGlow = null;

  // Пламя декоративного светильника (свечи памяти создаются отдельно).
  function registerFlame(x, y, z, scale, phase, opts = {}) {
    const flame = createFlame(mats, x, y, z, scale);
    const gs = (opts.glowSize ?? 0.9) * scale;
    const glow = createGlow(mats, x, y + 0.07 * scale, z, gs, opts.glowOpacity ?? 0.5, 'warm');
    group.add(flame);
    group.add(glow);
    const entry = { flame, glow, phase, strength: opts.strength ?? 0.85, lit: true };
    flames.push(entry);
    return entry;
  }

  // =========================================================================
  // 1. КНИЖНЫЕ ШКАФЫ ВДОЛЬ ЗАПАДНОЙ, СЕВЕРНОЙ И ВОСТОЧНОЙ СТЕН (глубина 0.55)
  // =========================================================================
  // Локальные координаты шкафа: u — вдоль ширины, v — от задней стенки в комнату.
  function bcBox(wall, cx, cz, key, w, h, d, u, y, v, opts = {}) {
    if (wall === 'north') return kit.box(key, w, h, d, cx + u, y, -13.8 + v, opts);
    const x = wall === 'west' ? -11.8 + v : -2.6 - v;
    return kit.box(key, d, h, w, x, y, cz + u, opts);
  }

  function pickBook() { return BOOK_MATS[Math.floor(rng() * BOOK_MATS.length) % BOOK_MATS.length]; }

  // Ряд корешков на полке: разная ширина/высота, наклоны, стопки, золотые тиснения.
  function fillShelf(wall, cx, cz, w, y0, depth) {
    let u = -w / 2 + 0.05;
    const uEnd = w / 2 - 0.05;
    while (u < uEnd - 0.05) {
      const roll = rng();
      if (roll < 0.07) { u += 0.05 + rng() * 0.1; continue; }
      if (roll > 0.955) {
        const bw = 0.2 + rng() * 0.05;
        if (u + bw > uEnd) break;
        const b1 = pickBook(), b2 = pickBook();
        bcBox(wall, cx, cz, b1, bw, 0.045, 0.18, u + bw / 2, y0 + 0.023, depth - 0.14, { ry: (rng() - 0.5) * 0.22 });
        bcBox(wall, cx, cz, b2, bw - 0.03, 0.04, 0.16, u + bw / 2 + 0.01, y0 + 0.066, depth - 0.14, { ry: (rng() - 0.5) * 0.3 });
        u += bw + 0.015;
        continue;
      }
      const bw = 0.034 + rng() * 0.034;
      if (u + bw > uEnd) break;
      const bh = 0.21 + rng() * 0.14;
      const mat = pickBook();
      const v = depth - 0.1 - rng() * 0.04;
      const lean = rng() < 0.12 ? (rng() < 0.5 ? -1 : 1) * (0.08 + rng() * 0.1) : 0;
      const opt = lean ? (wall === 'north' ? { rz: lean } : { rx: lean }) : {};
      bcBox(wall, cx, cz, mat, bw - 0.004, bh, 0.17, u + bw / 2, y0 + bh / 2, v, opt);
      if (rng() < 0.25) {
        bcBox(wall, cx, cz, 'accentGold', bw * 0.78, 0.016, 0.018, u + bw / 2, y0 + bh * (0.28 + rng() * 0.45), v + 0.09, {});
      }
      u += bw + 0.002;
    }
  }

  function addBookcase(wall, cx, cz, w, depth = 0.55, height = 3.15) {
    // Задняя стенка, боковины, цоколь, карниз
    bcBox(wall, cx, cz, 'woodDark', w, height, 0.04, 0, height / 2, 0.02, { uv: [w / 2, height / 2] });
    for (const s of [-1, 1]) {
      bcBox(wall, cx, cz, 'woodDark', 0.085, height, depth, s * (w / 2 - 0.0425), height / 2, depth / 2, { uv: [0.25, height / 2] });
      bcBox(wall, cx, cz, 'woodRed', 0.05, height - 0.34, 0.04, s * (w / 2 - 0.085), height / 2 + 0.04, depth - 0.005, {});
      bcBox(wall, cx, cz, 'brass', 0.065, 0.055, 0.045, s * (w / 2 - 0.085), 0.4, depth - 0.005, {});
      bcBox(wall, cx, cz, 'brass', 0.065, 0.055, 0.045, s * (w / 2 - 0.085), height - 0.36, depth - 0.005, {});
    }
    bcBox(wall, cx, cz, 'woodDark', w + 0.06, 0.1, depth + 0.05, 0, height + 0.02, depth / 2 + 0.02, { uv: [w / 2, 0.12] });
    bcBox(wall, cx, cz, 'woodRed', w + 0.14, 0.055, depth + 0.1, 0, height + 0.1, depth / 2 + 0.04, {});
    bcBox(wall, cx, cz, 'woodDark', w + 0.04, 0.16, depth + 0.03, 0, 0.08, depth / 2 + 0.015, { uv: [w / 2, 0.2] });
    bcBox(wall, cx, cz, 'woodRed', w + 0.06, 0.035, depth + 0.05, 0, 0.178, depth / 2 + 0.02, {});
    bcBox(wall, cx, cz, 'brass', 0.12, 0.1, 0.03, 0, height + 0.02, depth + 0.055, {});
    // Полки и книги
    const shelfYs = [0.2, 0.7, 1.2, 1.7, 2.2, 2.7];
    for (const sy of shelfYs) {
      bcBox(wall, cx, cz, 'woodDark', w - 0.13, 0.045, depth - 0.04, 0, sy, depth / 2 - 0.02, { uv: [w / 2, 0.05] });
      bcBox(wall, cx, cz, 'woodRed', w - 0.22, 0.02, 0.03, 0, sy - 0.032, depth - 0.035, {});
      fillShelf(wall, cx, cz, w - 0.17, sy + 0.027, depth);
    }
  }

  // Западная стена: пять шкафов (стремянка стоит у среднего, z ~ -8.7)
  for (const z of [-12.62, -10.72, -8.82, -6.92, -5.02]) addBookcase('west', 0, z, 1.86, 0.55, 3.15);
  // Восточная стена: четыре шкафа; юго-восточный угол оставлен под кресло и столик
  for (const z of [-12.62, -10.72, -8.82, -6.92]) addBookcase('east', 0, z, 1.86, 0.55, 3.15);
  // Северная стена: три шкафа; проём x -5.6..-3.15 оставлен для мышиной норы
  for (const x of [-10.32, -8.42, -6.52]) addBookcase('north', x, 0, 1.86, 0.55, 3.15);
  addCollider(colliders, -11.8, -11.24, -13.56, -4.08, 'library-shelves-west');
  addCollider(colliders, -3.16, -2.6, -13.56, -5.98, 'library-shelves-east');
  addCollider(colliders, -11.26, -5.57, -13.8, -13.24, 'library-shelves-north');

  // =========================================================================
  // 2. КОВРЫ: зелёный под письменным столом и синий в читальном уголке
  // =========================================================================
  kit.plane('rugGreen', 3.6, 2.9, -7.15, 0.013, -7.9, { rx: -Math.PI / 2 });
  kit.plane('rugBlue', 2.6, 2.2, -4.9, 0.013, -5.35, { rx: -Math.PI / 2 });

  // =========================================================================
  // 3. ПИСЬМЕННЫЙ СТОЛ (x -8.25..-6.05, z -8.55..-7.15), СТУЛ, ТОМ, СВЕЧА, ПЕРЬЯ
  // =========================================================================
  {
    const cx = -7.15, cz = -7.85;
    // Столешница с резным краем и филёнкой
    kit.box('woodDark', 2.2, 0.075, 1.32, cx, 0.825, cz, { uv: [1.1, 0.66] });
    kit.box('woodRed', 2.26, 0.045, 1.38, cx, 0.875, cz, {});
    kit.box('woodDark', 2.02, 0.13, 1.12, cx, 0.735, cz, { uv: [1, 0.3] });
    for (const sx of [-1, 1]) {
      kit.box('woodDark', 0.13, 0.72, 0.13, cx + sx * 0.98, 0.36, cz - 0.54, {});
      kit.box('woodDark', 0.13, 0.72, 0.13, cx + sx * 0.98, 0.36, cz + 0.54, {});
      kit.cyl('woodRed', 0.09, 0.11, 0.1, cx + sx * 0.98, 0.07, cz - 0.54, { seg: 8 });
      kit.cyl('woodRed', 0.09, 0.11, 0.1, cx + sx * 0.98, 0.07, cz + 0.54, { seg: 8 });
      kit.box('woodRed', 0.07, 0.56, 0.1, cx + sx * 0.985, 0.38, cz, {});
      kit.sphere('brass', 0.05, cx + sx * 1.02, 0.62, cz - 0.42, { ws: 7, hs: 5 });
    }
    // Три ящика с латунными ручками (лицом к входящему, на юг)
    for (let i = 0; i < 3; i++) {
      const dx = cx - 0.62 + i * 0.62;
      kit.box('woodRed', 0.54, 0.12, 0.03, dx, 0.745, cz + 0.57, {});
      kit.box('woodDark', 0.46, 0.09, 0.02, dx, 0.745, cz + 0.59, {});
      kit.sphere('brass', 0.032, dx, 0.745, cz + 0.61, { ws: 7, hs: 5 });
    }
    kit.box('woodDark', 1.8, 0.045, 0.16, cx, 0.22, cz - 0.05, {});
    // Стопка книг слева
    kit.box('booksOld', 0.36, 0.06, 0.28, cx - 0.68, 0.915, cz - 0.2, { ry: 0.12 });
    kit.box('booksRed', 0.32, 0.055, 0.25, cx - 0.67, 0.972, cz - 0.19, { ry: -0.08 });
    kit.box('booksGreen', 0.29, 0.05, 0.23, cx - 0.66, 1.024, cz - 0.18, { ry: 0.06 });
    kit.box('brass', 0.035, 0.075, 0.02, cx - 0.79, 1.025, cz - 0.07, {});
    // Россыпь листов и пергаментный свиток
    kit.plane('paper', 0.34, 0.44, cx - 0.34, 0.899, cz + 0.3, { rx: -Math.PI / 2, rz: 0.22 });
    for (let i = 0; i < 4; i++) kit.box('ink', 0.22, 0.004, 0.012, cx - 0.34, 0.904, cz + 0.2 + i * 0.055, { rz: 0.22 });
    kit.cyl('paper', 0.036, 0.036, 0.36, cx - 0.48, 0.9, cz + 0.48, { rz: Math.PI / 2, ry: 0.35, seg: 8 });
    kit.cyl('fabricRed', 0.039, 0.039, 0.05, cx - 0.48, 0.9, cz + 0.48, { rz: Math.PI / 2, ry: 0.35, seg: 8 });
    kit.cyl('paper', 0.028, 0.028, 0.3, cx - 0.42, 0.94, cz + 0.43, { rz: Math.PI / 2, ry: 0.2, seg: 7 });
    // Чернильница и два пера в ней
    kit.cyl('ink', 0.05, 0.062, 0.1, cx + 0.74, 0.915, cz + 0.08, { seg: 9 });
    kit.cyl('brass', 0.058, 0.058, 0.022, cx + 0.74, 0.975, cz + 0.08, { seg: 9 });
    kit.cyl('ink', 0.03, 0.035, 0.03, cx + 0.74, 0.99, cz + 0.08, { seg: 8 });
    kit.beam('accentBone', cx + 0.74, 0.99, cz + 0.08, cx + 0.6, 1.36, cz - 0.04, 0.018, {});
    kit.box('accentBone', 0.075, 0.24, 0.012, cx + 0.58, 1.34, cz - 0.06, { rz: 0.42, rx: 0.2 });
    kit.box('accentBone', 0.05, 0.17, 0.01, cx + 0.63, 1.27, cz - 0.02, { rz: 0.62 });
    kit.beam('accentBone', cx + 0.72, 0.99, cz + 0.13, cx + 0.86, 1.25, cz + 0.2, 0.016, {});
    kit.box('accentBone', 0.06, 0.18, 0.01, cx + 0.87, 1.28, cz + 0.21, { rz: -0.3, rx: 0.15 });
    // Лупа, восковая печать, нож для бумаг
    kit.torus('brass', 0.07, 0.014, cx + 0.26, 0.905, cz + 0.36, { rx: -Math.PI / 2, tubular: 12, radial: 5 });
    kit.box('woodDark', 0.045, 0.03, 0.2, cx + 0.3, 0.902, cz + 0.47, { ry: 0.4 });
    kit.cyl('accentRed', 0.04, 0.04, 0.016, cx + 0.03, 0.9, cz + 0.52, { seg: 9 });
    kit.box('metal', 0.035, 0.012, 0.3, cx + 0.42, 0.9, cz - 0.35, { ry: -0.5 });
    kit.sphere('brass', 0.03, cx + 0.42, 0.9, cz - 0.35, { ws: 6, hs: 4 });
    // Пюпитр и раскрытый том (том — динамический: переворачивается лист)
    const bx = -6.95, bz = -7.4;
    kit.box('woodDark', 0.72, 0.04, 0.46, bx, 0.9, bz - 0.02, { uv: [0.4, 0.2] });
    kit.box('woodDark', 0.68, 0.035, 0.44, bx, 1.055, bz, { rx: -0.5 });
    kit.box('woodDark', 0.52, 0.24, 0.06, bx, 0.97, bz - 0.16, {});
    kit.box('woodRed', 0.56, 0.045, 0.05, bx, 0.888, bz + 0.13, {});
    kit.box('brass', 0.06, 0.045, 0.06, bx, 0.94, bz + 0.16, {});
    const tomeGroup = new THREE.Group();
    const bk = new BuildKit(mats);
    bk.box('woodRed', 0.68, 0.46, 0.03, 0, 0, -0.03, {});
    bk.box('woodDark', 0.7, 0.028, 0.05, 0, 0, -0.047, {});
    bk.plane('paper', 0.31, 0.42, -0.165, 0, 0.004, {});
    bk.plane('paper', 0.31, 0.42, 0.165, 0, 0.004, {});
    for (let s = 0; s < 2; s++) {
      const px = s === 0 ? -0.165 : 0.165;
      for (let i = 0; i < 6; i++) {
        const lw = i === 5 ? 0.14 : 0.2 + (i % 2) * 0.03;
        bk.box('ink', lw, 0.012, 0.003, px - 0.02, 0.13 - i * 0.047, 0.008, {});
      }
      bk.box('accentGold', 0.04, 0.04, 0.004, px - 0.11, 0.155, 0.009, {});
    }
    bk.box('fabricRed', 0.024, 0.3, 0.004, 0.01, -0.2, 0.011, {});
    tomeGroup.add(bk.flush().group);
    const leafMats = { ...mats };
    if (mats.paper) { leafMats.paper = mats.paper.clone(); leafMats.paper.side = THREE.DoubleSide; }
    const lk = new BuildKit(leafMats);
    lk.plane('paper', 0.31, 0.42, 0.155, 0, 0.001, {});
    for (let i = 0; i < 6; i++) lk.box('ink', i === 5 ? 0.14 : 0.2, 0.012, 0.003, 0.155 - 0.02, 0.13 - i * 0.047, 0.004, {});
    tomeLeaf = lk.flush().group;
    tomeLeaf.position.set(0, 0, 0.012);
    tomeLeaf.visible = false;
    tomeGroup.add(tomeLeaf);
    tomeGroup.position.set(bx, 1.06, bz + 0.01);
    tomeGroup.rotation.x = -0.5;
    group.add(tomeGroup);
    // Свеча памяти на краю стола (левая часть, hotspot -8.08,1.15,-7.35)
    const mx = -8.08, mz = -7.35;
    kit.cyl('brass', 0.09, 0.115, 0.025, mx, 0.885, mz, { seg: 12 });
    kit.cyl('brass', 0.032, 0.024, 0.075, mx, 0.935, mz, { seg: 8 });
    kit.sphere('brass', 0.042, mx, 0.975, mz, { ws: 8, hs: 5, sy: 0.55 });
    kit.cyl('brass', 0.075, 0.034, 0.035, mx, 1.005, mz, { seg: 10 });
    kit.torus('brass', 0.06, 0.012, mx, 0.91, mz, { rx: Math.PI / 2, tubular: 10, radial: 5 });
    kit.cyl('candleWax', 0.031, 0.036, 0.18, mx, 1.11, mz, { seg: 9 });
    kit.cyl('candleWax', 0.025, 0.031, 0.018, mx, 1.208, mz, { seg: 8 });
    kit.box('ink', 0.006, 0.032, 0.006, mx, 1.232, mz, {});
    kit.sphere('candleWax', 0.013, mx + 0.024, 1.16, mz + 0.012, { ws: 5, hs: 4 });
    kit.sphere('candleWax', 0.01, mx - 0.026, 1.1, mz - 0.008, { ws: 5, hs: 4 });
    memFlame = createFlame(mats, mx, 1.238, mz, 1.18);
    memGlow = createGlow(mats, mx, 1.3, mz, 1.0, 0.55, 'warm');
    memFlame.visible = false;
    memGlow.visible = false;
    group.add(memFlame);
    group.add(memGlow);
    // Песочные часы в латунной оправе
    const hx = -7.72, hz = -7.42;
    kit.box('brass', 0.16, 0.02, 0.16, hx, 0.885, hz, {});
    kit.box('brass', 0.16, 0.02, 0.16, hx, 1.085, hz, {});
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.cyl('brass', 0.012, 0.012, 0.2, hx + sx * 0.065, 0.985, hz + sz * 0.065, { seg: 5 });
    kit.cone('accentBone', 0.055, 0.09, hx, 1.03, hz, { seg: 10 });
    kit.cone('accentBone', 0.055, 0.09, hx, 0.94, hz, { rx: Math.PI, seg: 10 });
    kit.cyl('accentGold', 0.016, 0.016, 0.07, hx, 0.91, hz, { seg: 6 });
    addCollider(colliders, -8.25, -6.05, -8.55, -7.15, 'library-desk');
  }
  // Стул с высокой спинкой за столом (с севера, лицом к столу и входящему)
  {
    const ck = new BuildKit(mats);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ck.box('woodDark', 0.06, 0.46, 0.06, sx * 0.21, 0.23, sz * 0.2, {});
    ck.box('woodDark', 0.52, 0.07, 0.5, 0, 0.47, 0, {});
    ck.box('fabricGreen', 0.46, 0.07, 0.42, 0, 0.535, 0.01, { uv: [0.6, 0.5] });
    ck.box('woodDark', 0.07, 0.95, 0.07, -0.22, 0.95, -0.22, { rz: 0.04 });
    ck.box('woodDark', 0.07, 0.95, 0.07, 0.22, 0.95, -0.22, { rz: -0.04 });
    ck.box('woodRed', 0.56, 0.1, 0.07, 0, 1.43, -0.23, {});
    ck.box('fabricGreen', 0.38, 0.42, 0.045, 0, 1.04, -0.22, { uv: [0.6, 0.6] });
    for (const s of [-1, 1]) ck.sphere('brass', 0.03, s * 0.26, 1.45, -0.2, { ws: 6, hs: 4 });
    ck.sphere('brass', 0.028, 0, 1.49, -0.23, { ws: 6, hs: 4 });
    ck.box('woodDark', 0.46, 0.05, 0.05, 0, 0.2, 0.2, {});
    ck.box('woodDark', 0.46, 0.05, 0.05, 0, 0.2, -0.2, {});
    const chair = ck.flush().group;
    chair.position.set(-7.3, 0, -9.0);
    group.add(chair);
    addCollider(colliders, -7.6, -7.0, -9.3, -8.72, 'library-chair');
  }

  // =========================================================================
  // 4. СТОЯЧИЙ ГЛОБУС У (-9.95, -5.2): ВРАЩАЮЩАЯСЯ СФЕРА В ЛАТУННОМ МЕРИДИАНЕ
  // =========================================================================
  {
    const gx = -9.95, gz = -5.2;
    // Постамент и колонна
    kit.cyl('woodDark', 0.34, 0.37, 0.08, gx, 0.04, gz, { seg: 16, uv: [0.6, 0.1] });
    kit.cyl('woodRed', 0.27, 0.3, 0.05, gx, 0.105, gz, { seg: 14 });
    kit.cyl('woodDark', 0.065, 0.09, 0.62, gx, 0.44, gz, { seg: 10 });
    kit.sphere('brass', 0.075, gx, 0.25, gz, { ws: 9, hs: 6, sy: 0.55 });
    kit.sphere('brass', 0.06, gx, 0.68, gz, { ws: 9, hs: 6, sy: 0.55 });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5 + 0.4;
      kit.beam('brass', gx, 0.7, gz, gx + Math.cos(a) * 0.33, 0.9, gz + Math.sin(a) * 0.33, 0.028, {});
    }
    kit.torus('woodRed', 0.38, 0.035, gx, 0.9, gz, { rx: Math.PI / 2, tubular: 20, radial: 6 });
    kit.torus('brass', 0.4, 0.014, gx, 0.9, gz, { rx: Math.PI / 2, tubular: 20, radial: 4 });
    // Наклонная ось с меридианным кольцом
    const tilt = new THREE.Group();
    tilt.position.set(gx, 1.09, gz);
    tilt.rotation.z = 0.41;
    const tk = new BuildKit(mats);
    tk.torus('brass', 0.345, 0.022, 0, 0, 0, { tubular: 22, radial: 5 });
    tk.cyl('brass', 0.016, 0.016, 0.9, 0, 0, 0, { seg: 6 });
    tk.sphere('accentGold', 0.045, 0, 0.45, 0, { ws: 8, hs: 6 });
    tk.sphere('accentGold', 0.045, 0, -0.45, 0, { ws: 8, hs: 6 });
    tilt.add(tk.flush().group);
    // Вращающаяся сфера: океан + материки + экватор
    const gk = new BuildKit(mats);
    gk.sphere('water', 0.31, 0, 0, 0, { ws: 18, hs: 12, uv: [2, 1] });
    const lands = [[0.25, 0.5, 0.1, 0.07], [-0.32, 1.45, 0.095, 0.06], [0.5, 2.5, 0.085, 0.07],
      [-0.48, 3.7, 0.1, 0.06], [0.08, 4.7, 0.09, 0.065], [-0.2, 5.65, 0.075, 0.055], [0.62, 5.2, 0.06, 0.04]];
    for (const [lat, lon, sz, sy] of lands) {
      const cl = Math.cos(lat), sl = Math.sin(lat);
      gk.sphere('accentGreen', sz, Math.cos(lon) * cl * 0.3, sl * 0.3, Math.sin(lon) * cl * 0.3,
        { ws: 7, hs: 5, sx: 1.05, sy: sy / sz, sz: 0.62, ry: -lon });
    }
    gk.torus('accentGold', 0.312, 0.008, 0, 0, 0, { rx: Math.PI / 2, tubular: 24, radial: 4 });
    gk.sphere('accentGold', 0.018, 0.12, 0.06, 0.26, { ws: 5, hs: 4 });
    gk.sphere('accentGold', 0.016, -0.18, 0.11, 0.23, { ws: 5, hs: 4 });
    globeSpin = gk.flush().group;
    tilt.add(globeSpin);
    group.add(tilt);
    addCollider(colliders, -10.35, -9.55, -5.6, -4.8, 'library-globe');
  }

  // =========================================================================
  // 5. ЛЕСТНИЦА-СТРЕМЯНКА У ЗАПАДНОЙ СТЕНЫ (z ~ -8.7): НАКЛОН, КОЛЁСИКИ, КРЮКИ
  // =========================================================================
  {
    const lk = new BuildKit(mats);
    for (const sz of [-1, 1]) {
      lk.box('woodDark', 0.07, 2.96, 0.07, 0, 1.5, sz * 0.28, { uv: [0.08, 1.4] });
      lk.box('woodRed', 0.02, 2.4, 0.04, 0.038, 1.48, sz * 0.28, {});
      lk.cyl('metal', 0.085, 0.085, 0.06, 0, 0.085, sz * 0.28, { rz: Math.PI / 2, seg: 12 });
      lk.cyl('brass', 0.035, 0.035, 0.075, 0, 0.085, sz * 0.28, { rz: Math.PI / 2, seg: 8 });
      lk.box('brass', 0.2, 0.045, 0.06, -0.1, 2.94, sz * 0.28, {});
      lk.box('brass', 0.055, 0.06, 0.09, 0, 2.99, sz * 0.28, {});
      lk.sphere('brass', 0.04, 0.02, 0.28, sz * 0.28, { ws: 6, hs: 4 });
    }
    for (let i = 0; i < 9; i++) {
      const y = 0.34 + i * 0.3;
      lk.box('wood', 0.065, 0.05, 0.58, 0, y, 0, { uv: [0.4, 0.1] });
      lk.box('woodRed', 0.075, 0.018, 0.62, 0, y + 0.03, 0, {});
    }
    ladderGroup = lk.flush().group;
    ladderGroup.position.set(-10.3, 0, -8.7);
    ladderGroup.rotation.z = 0.3;
    group.add(ladderGroup);
    addCollider(colliders, -10.75, -9.95, -9.05, -8.35, 'library-ladder');
  }

  // =========================================================================
  // 6. ЧИТАЛЬНЫЙ УГОЛОК: КРЕСЛО, БОКОВОЙ СТОЛИК, КОВЁР; БЮСТ; ПОРТРЕТЫ
  // =========================================================================
  {
    const ak = new BuildKit(mats);
    for (const sx of [-1, 1]) {
      ak.box('woodDark', 0.09, 0.26, 0.09, sx * 0.35, 0.13, 0.3, {});
      ak.box('woodDark', 0.09, 0.26, 0.09, sx * 0.35, 0.13, -0.3, {});
    }
    ak.box('woodDark', 0.86, 0.18, 0.8, 0, 0.36, 0, { uv: [0.8, 0.4] });
    ak.box('fabricRed', 0.74, 0.14, 0.68, 0, 0.52, 0.02, { uv: [0.8, 0.8] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ak.sphere('brass', 0.025, sx * 0.22, 0.595, sz * 0.2 + 0.02, { ws: 5, hs: 4 });
    for (const sx of [-1, 1]) {
      ak.box('woodDark', 0.15, 0.34, 0.76, sx * 0.47, 0.66, 0.02, {});
      ak.box('fabricRed', 0.18, 0.09, 0.66, sx * 0.47, 0.87, 0.03, {});
      ak.cyl('woodDark', 0.09, 0.09, 0.15, sx * 0.47, 0.86, 0.37, { rz: Math.PI / 2, seg: 8 });
      ak.box('fabricRed', 0.14, 0.66, 0.3, sx * 0.42, 1.06, -0.16, { ry: sx * 0.3 });
      ak.sphere('brass', 0.045, sx * 0.47, 0.92, 0.42, { ws: 6, hs: 4 });
    }
    ak.box('woodDark', 0.9, 1.18, 0.14, 0, 1.05, -0.38, { uv: [0.8, 1] });
    ak.box('fabricRed', 0.72, 0.96, 0.1, 0, 1.02, -0.3, { uv: [0.8, 0.8] });
    for (const sx of [-1, 1]) for (const sy of [0.72, 1.02, 1.32]) ak.sphere('brass', 0.024, sx * 0.18, sy, -0.245, { ws: 5, hs: 4 });
    ak.box('woodDark', 0.94, 0.12, 0.2, 0, 1.68, -0.38, {});
    ak.sphere('brass', 0.055, -0.45, 1.76, -0.38, { ws: 7, hs: 5 });
    ak.sphere('brass', 0.055, 0.45, 1.76, -0.38, { ws: 7, hs: 5 });
    ak.cone('woodRed', 0.07, 0.14, 0, 1.81, -0.38, { seg: 6 });
    const armchair = ak.flush().group;
    armchair.position.set(-4.35, 0, -5.2);
    armchair.rotation.y = -2.31;
    group.add(armchair);
    addCollider(colliders, -4.95, -3.75, -5.85, -4.55, 'library-armchair');
  }
  // Боковой столик у кресла
  {
    const sx = -5.5, sz = -4.55;
    kit.cyl('woodDark', 0.3, 0.3, 0.045, sx, 0.62, sz, { seg: 16, uv: [0.6, 0.6] });
    kit.cyl('woodRed', 0.32, 0.32, 0.025, sx, 0.652, sz, { seg: 16 });
    kit.cyl('woodDark', 0.04, 0.065, 0.56, sx, 0.32, sz, { seg: 8 });
    kit.sphere('woodDark', 0.07, sx, 0.3, sz, { ws: 8, hs: 5, sy: 0.6 });
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.4;
      kit.beam('woodDark', sx, 0.26, sz, sx + Math.cos(a) * 0.26, 0.04, sz + Math.sin(a) * 0.26, 0.04, {});
      kit.sphere('brass', 0.04, sx + Math.cos(a) * 0.26, 0.05, sz + Math.sin(a) * 0.26, { ws: 6, hs: 4 });
    }
    kit.box('booksRed', 0.24, 0.05, 0.18, sx - 0.04, 0.69, sz + 0.04, { ry: 0.25 });
    kit.box('paper', 0.21, 0.03, 0.15, sx - 0.04, 0.692, sz + 0.04, { ry: 0.25 });
    kit.cyl('whiteTile', 0.045, 0.035, 0.08, sx + 0.12, 0.705, sz - 0.07, { seg: 8 });
    kit.cyl('whiteTile', 0.07, 0.07, 0.015, sx + 0.12, 0.665, sz - 0.07, { seg: 10 });
    kit.torus('whiteTile', 0.03, 0.01, sx + 0.17, 0.705, sz - 0.07, { tubular: 8, radial: 4 });
    kit.cyl('brass', 0.05, 0.06, 0.02, sx - 0.14, 0.665, sz - 0.1, { seg: 8 });
    kit.cyl('candleWax', 0.026, 0.03, 0.11, sx - 0.14, 0.73, sz - 0.1, { seg: 7 });
    kit.box('ink', 0.006, 0.026, 0.006, sx - 0.14, 0.797, sz - 0.1, {});
    registerFlame(sx - 0.14, 0.805, sz - 0.1, 0.95, 3.3, { strength: 0.85, glowOpacity: 0.45, glowSize: 0.85 });
    addCollider(colliders, -5.8, -5.2, -4.85, -4.25, 'library-sidetable');
  }
  // Мраморный бюст на пьедестале у юго-восточного угла
  {
    const bx = -3.35, bz = -3.75;
    kit.box('stone', 0.44, 0.92, 0.44, bx, 0.46, bz, { uv: [0.3, 0.5] });
    kit.box('woodDark', 0.5, 0.05, 0.5, bx, 0.9, bz, {});
    kit.box('stoneLight', 0.52, 0.07, 0.52, bx, 0.955, bz, {});
    kit.box('accentGold', 0.24, 0.07, 0.025, bx, 0.62, bz + 0.225, {});
    kit.sphere('accentBone', 0.24, bx, 1.17, bz, { ws: 10, hs: 7, sx: 1.15, sy: 0.62, sz: 0.72 });
    kit.cyl('accentBone', 0.075, 0.09, 0.16, bx, 1.37, bz, { seg: 8 });
    kit.sphere('accentBone', 0.155, bx, 1.55, bz + 0.01, { ws: 12, hs: 9, sx: 0.9, sy: 1.1, sz: 0.95 });
    kit.cone('accentBone', 0.035, 0.09, bx, 1.53, bz + 0.15, { rx: Math.PI / 2, seg: 6 });
    kit.sphere('stone', 0.17, bx, 1.6, bz - 0.04, { ws: 10, hs: 7, sx: 0.95, sy: 0.8, sz: 0.9 });
    kit.box('ink', 0.035, 0.012, 0.02, bx - 0.055, 1.57, bz + 0.145, {});
    kit.box('ink', 0.035, 0.012, 0.02, bx + 0.055, 1.57, bz + 0.145, {});
    kit.box('stone', 0.07, 0.018, 0.02, bx, 1.47, bz + 0.15, {});
    addCollider(colliders, -3.65, -3.05, -3.98, -3.5, 'library-bust');
  }

  // Портреты в резных рамах: основатель над мышиным проёмом и лорд у входа
  function addPortrait(key, x, y, z, ry, w, h) {
    const pk = new BuildKit(mats);
    pk.box('woodDark', w + 0.18, h + 0.18, 0.06, 0, 0, 0, { uv: [w / 2, h / 2] });
    pk.box('woodRed', w + 0.1, 0.06, 0.08, 0, h / 2 + 0.04, 0.02, {});
    pk.box('woodRed', w + 0.1, 0.06, 0.08, 0, -h / 2 - 0.04, 0.02, {});
    pk.box('woodRed', 0.06, h + 0.1, 0.08, -w / 2 - 0.04, 0, 0.02, {});
    pk.box('woodRed', 0.06, h + 0.1, 0.08, w / 2 + 0.04, 0, 0.02, {});
    pk.box('accentGold', w + 0.02, 0.022, 0.03, 0, h / 2 - 0.015, 0.06, {});
    pk.box('accentGold', w + 0.02, 0.022, 0.03, 0, -h / 2 + 0.015, 0.06, {});
    pk.plane(key, w - 0.02, h - 0.02, 0, 0, 0.035, {});
    pk.box('woodRed', w * 0.5, 0.08, 0.07, 0, h / 2 + 0.11, 0.02, {});
    pk.sphere('brass', 0.05, 0, h / 2 + 0.16, 0.04, { ws: 7, hs: 5 });
    pk.sphere('brass', 0.035, -w / 2 - 0.02, h / 2 + 0.02, 0.06, { ws: 6, hs: 4 });
    pk.sphere('brass', 0.035, w / 2 + 0.02, h / 2 + 0.02, 0.06, { ws: 6, hs: 4 });
    const part = pk.flush().group;
    part.position.set(x, y, z);
    part.rotation.y = ry;
    group.add(part);
  }
  addPortrait('portraitFounder', -4.2, 2.42, -13.77, 0, 0.82, 1.06);
  addPortrait('portraitLord', -5.2, 2.4, -3.4, Math.PI, 0.72, 0.96);

  // =========================================================================
  // 8. ВИСЯЩИЕ СВЕТИЛЬНИКИ-ДЕКОР (без PointLight): над креслом и у северных шкафов
  // =========================================================================
  function addHangingLamp(x, z, phase) {
    kit.cyl('metal', 0.012, 0.012, 0.14, x, 3.84, z, { seg: 5 });
    for (let i = 0; i < 5; i++) {
      kit.torus('metal', 0.035, 0.012, x, 3.7 - i * 0.13, z, { ry: i % 2 ? Math.PI / 2 : 0, tubular: 8, radial: 4 });
    }
    kit.cone('metal', 0.21, 0.13, x, 3.05, z, { seg: 8 });
    kit.cyl('metal', 0.035, 0.035, 0.06, x, 3.13, z, { seg: 6 });
    kit.sphere('brass', 0.045, x, 3.18, z, { ws: 7, hs: 5 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('metal', 0.026, 0.36, 0.026, x + sx * 0.12, 2.82, z + sz * 0.12, {});
    kit.box('metal', 0.3, 0.035, 0.3, x, 3.0, z, {});
    kit.box('metal', 0.28, 0.035, 0.28, x, 2.64, z, {});
    kit.cone('metal', 0.07, 0.1, x, 2.57, z, { seg: 6 });
    kit.sphere('brass', 0.032, x, 2.51, z, { ws: 6, hs: 4 });
    kit.cyl('brass', 0.065, 0.04, 0.035, x, 2.675, z, { seg: 8 });
    kit.cyl('candleWax', 0.028, 0.032, 0.15, x, 2.765, z, { seg: 7 });
    kit.box('ink', 0.006, 0.028, 0.006, x, 2.855, z, {});
    registerFlame(x, 2.86, z, 1.0, phase, { strength: 0.9, glowOpacity: 0.48, glowSize: 0.9 });
  }
  addHangingLamp(-4.55, -5.2, 1.4);
  addHangingLamp(-8.6, -11.8, 3.7);

  // =========================================================================
  // 7. ДОПОЛНИТЕЛЬНЫЙ ДЕКОР: РЕЛЬС СТРЕМЯНКИ, ВЕРХ ШКАФОВ, КНИЖНАЯ ГОРКА, ПОЛКА
  // =========================================================================
  // Латунный рельс для стремянки вдоль западных шкафов
  kit.cyl('brass', 0.02, 0.02, 9.1, -11.19, 2.98, -8.82, { rx: Math.PI / 2, seg: 8 });
  for (const z of [-13.1, -11.3, -9.5, -7.7, -5.9, -4.4]) {
    kit.box('brass', 0.1, 0.05, 0.04, -11.23, 2.98, z, {});
    kit.box('metal', 0.07, 0.2, 0.05, -11.23, 2.88, z, {});
  }
  // Декор на карнизах шкафов: книги, подсвечник, мини-глобус, свитки, сова
  {
    kit.box('booksOld', 0.34, 0.06, 0.26, -11.48, 3.33, -10.9, { ry: 0.15 });
    kit.box('booksRed', 0.3, 0.055, 0.23, -11.48, 3.39, -10.88, { ry: -0.1 });
    kit.cyl('brass', 0.07, 0.09, 0.03, -11.5, 3.31, -10.45, { seg: 9 });
    kit.cyl('brass', 0.025, 0.035, 0.14, -11.5, 3.39, -10.45, { seg: 7 });
    kit.cyl('candleWax', 0.03, 0.035, 0.16, -11.5, 3.54, -10.45, { seg: 7 });
    kit.box('ink', 0.006, 0.03, 0.006, -11.5, 3.64, -10.45, {});
    kit.cyl('brass', 0.09, 0.12, 0.03, -2.92, 3.32, -10.72, { seg: 10 });
    kit.cyl('brass', 0.02, 0.03, 0.16, -2.92, 3.4, -10.72, { seg: 7 });
    kit.sphere('water', 0.13, -2.92, 3.58, -10.72, { ws: 12, hs: 8 });
    kit.torus('brass', 0.145, 0.012, -2.92, 3.58, -10.72, { rx: Math.PI / 2, tubular: 16, radial: 4 });
    kit.cyl('paper', 0.04, 0.04, 0.34, -2.92, 3.35, -8.5, { rz: Math.PI / 2, ry: 0.4, seg: 8 });
    kit.box('booksGreen', 0.4, 0.065, 0.3, -8.42, 3.33, -13.5, { ry: 0.08 });
    kit.box('booksOld', 0.36, 0.06, 0.27, -8.42, 3.39, -13.49, { ry: -0.06 });
    kit.sphere('stone', 0.14, -8.42, 3.57, -13.47, { ws: 10, hs: 7, sx: 0.9, sy: 1.15, sz: 0.85 });
    kit.sphere('accentBone', 0.085, -8.42, 3.53, -13.36, { ws: 8, hs: 6, sy: 0.8, sz: 0.5 });
    kit.sphere('accentGold', 0.035, -8.48, 3.61, -13.34, { ws: 7, hs: 5 });
    kit.sphere('accentGold', 0.035, -8.36, 3.61, -13.34, { ws: 7, hs: 5 });
    kit.cone('ink', 0.02, 0.05, -8.42, 3.52, -13.32, { rx: Math.PI / 2, seg: 5 });
    kit.cone('stone', 0.045, 0.08, -8.54, 3.7, -13.47, { rz: 0.3, seg: 5 });
    kit.cone('stone', 0.045, 0.08, -8.3, 3.7, -13.47, { rz: -0.3, seg: 5 });
  }
  // Книжная горка и свёрнутые карты в юго-западном углу
  {
    kit.box('woodDark', 0.6, 0.05, 0.5, -10.85, 0.025, -4.4, {});
    kit.box('booksOld', 0.44, 0.07, 0.34, -10.85, 0.085, -4.4, { ry: 0.12 });
    kit.box('booksRed', 0.4, 0.065, 0.31, -10.83, 0.152, -4.42, { ry: -0.08 });
    kit.box('booksGreen', 0.36, 0.06, 0.28, -10.86, 0.215, -4.38, { ry: 0.2 });
    kit.box('booksWarm', 0.32, 0.055, 0.25, -10.84, 0.272, -4.4, { ry: 0.05 });
    kit.cyl('paper', 0.045, 0.045, 0.42, -10.58, 0.06, -4.6, { rz: Math.PI / 2, ry: 0.5, seg: 8 });
    kit.cyl('fabricRed', 0.048, 0.048, 0.05, -10.58, 0.06, -4.6, { rz: Math.PI / 2, ry: 0.5, seg: 8 });
    kit.cyl('paper', 0.04, 0.04, 0.36, -10.6, 0.14, -4.55, { rz: Math.PI / 2, ry: 0.2, seg: 8 });
    addCollider(colliders, -11.2, -10.5, -4.7, -4.0, 'library-bookpile');
  }
  // Полка на восточной стене в читальном уголке: свитки, чернила, книга
  {
    kit.box('woodDark', 0.26, 0.045, 1.0, -2.74, 1.78, -4.75, { uv: [0.2, 0.5] });
    kit.box('woodRed', 0.3, 0.03, 1.04, -2.73, 1.81, -4.75, {});
    for (const z of [-5.15, -4.35]) {
      kit.box('woodDark', 0.1, 0.16, 0.07, -2.78, 1.68, z, {});
      kit.torus('woodRed', 0.06, 0.022, -2.75, 1.65, z, { ry: Math.PI / 2, tubular: 8, radial: 4 });
    }
    kit.cyl('paper', 0.045, 0.045, 0.4, -2.74, 1.9, -4.95, { rz: Math.PI / 2, ry: 0.15, seg: 8 });
    kit.cyl('fabricRed', 0.048, 0.048, 0.05, -2.74, 1.9, -4.95, { rz: Math.PI / 2, ry: 0.15, seg: 8 });
    kit.cyl('paper', 0.035, 0.035, 0.3, -2.74, 1.87, -4.6, { rz: Math.PI / 2, ry: -0.2, seg: 7 });
    kit.cyl('ink', 0.05, 0.06, 0.12, -2.74, 1.9, -4.35, { seg: 8 });
    kit.cyl('brass', 0.035, 0.035, 0.02, -2.74, 1.97, -4.35, { seg: 8 });
    kit.box('booksOld', 0.2, 0.045, 0.28, -2.74, 1.87, -5.2, { ry: 0.1 });
  }

  // Слить статику по материалам; динамика уже лежит в group отдельными мешами.
  kit.flush(group);

  // =========================================================================
  // API ВЗАИМОДЕЙСТВИЙ
  // =========================================================================
  const api = {
    setCandleLit(lit) {
      const v = !!lit;
      if (candleLit === v) return candleLit;
      candleLit = v;
      if (memFlame) memFlame.visible = v;
      if (memGlow) memGlow.visible = v;
      return candleLit;
    },
    openTome() {
      tomeFlip = 0;
      if (tomeLeaf) { tomeLeaf.visible = true; tomeLeaf.rotation.y = 0; }
      return true;
    },
    spinGlobe() {
      globeVel = Math.min(8.5, globeVel + 5.8);
      return true;
    },
    nudgeLadder() {
      ladderKick = Math.min(1.3, ladderKick + 1);
      return true;
    },
  };

  // =========================================================================
  // UPDATE: пламя свечи памяти и фонарей, глобус, стремянка, перелистывание тома
  // =========================================================================
  function update(dt, time) {
    const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    const t = Number.isFinite(time) ? time : 0;
    // Свеча памяти (пока не зажжена — пламя скрыто)
    flickerFlame(memFlame, memGlow, t, 0.95, 0.7, candleLit);
    // Фонари и свеча на столике
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      flickerFlame(f.flame, f.glow, t, f.strength, f.phase, f.lit);
    }
    // Глобус: медленный дрейф + затухающее вращение после spinGlobe()
    globeVel *= Math.exp(-step * 0.85);
    if (globeVel < 0.002) globeVel = 0;
    globeAngle += (0.045 + globeVel) * step;
    if (globeSpin) globeSpin.rotation.y = globeAngle;
    // Стремянка: затухающая раскачка и лёгкий сдвиг после nudgeLadder()
    ladderKick = Math.max(0, ladderKick - step * 0.55);
    if (ladderGroup) {
      const k = ladderKick;
      ladderGroup.rotation.x = Math.sin(t * 7.4) * 0.034 * k;
      ladderGroup.rotation.z = 0.3 + Math.sin(t * 5.2) * 0.02 * k;
      ladderGroup.position.z = -8.7 + Math.sin(t * 4.3) * 0.075 * k;
      ladderGroup.position.x = -10.3 - 0.02 * k;
    }
    // Перелистывание раскрытого тома
    if (tomeFlip >= 0) {
      tomeFlip += step / 0.85;
      const k = clamp(tomeFlip, 0, 1);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      if (tomeLeaf) {
        tomeLeaf.visible = k < 1;
        tomeLeaf.rotation.y = -Math.PI * e;
      }
      if (tomeFlip >= 1) { tomeFlip = -1; if (tomeLeaf) tomeLeaf.visible = false; }
    }
  }

  return { group, colliders, hotspots, api, update };
}