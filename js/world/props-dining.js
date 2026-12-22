// miniGhost · js/world/props-dining.js
// Трапезная Чёрного Вереска: длинный стол со скатертью и дорожкой, приборы и блюда,
// резные стулья, камин с портретом хозяйки, буфет с музыкальной шкатулкой, шкаф
// с посудой, ковёр, гобелены, бра и свеча памяти. Статика сливается через BuildKit;
// динамика (огонь, свечи, крышка, валик, ручка, нотки, глаза портрета, гобелены,
// пыль) — отдельными мешами. PointLight не создаём: свет комнаты задаёт castle.js.
import * as THREE from 'three';
import { CANDLES } from '../core/config.js';
import {
  BuildKit, addCollider, makeRng, clamp, damp,
  createFlame, createGlow, flickerFlame,
} from './kit.js';
const ROOM = 'dining';
const TWO_PI = Math.PI * 2;
const MUSIC_TIME = 9.5;
const LID_OPEN = 1.78;
const TY = 0.832;                       // верх скатерти и дорожки
const TABLE = { x0: -7.8, x1: -6.0, z0: 5.15, z1: 10.05 };
const MUSIC = { x: -3.38, z: 8.15, hingeX: -3.16 };
const PORTRAIT = { x: -11.06, y: 2.08, z: 8.0, w: 1.04, h: 1.38 };
// Точки прицеливания — строго из задания и core/config.js. verb/label — fallback для HUD.
const HOTSPOT_DEFS = [
  { id: CANDLES.dining.hotspot, verb: 'Зажечь', label: 'свечу памяти', point: [...CANDLES.dining.point] },
  { id: 'dining-musicbox', verb: 'Завести', label: 'музыкальную шкатулку', point: [-3.52, 1.30, 8.15] },
  { id: 'dining-portrait', verb: 'Рассмотреть', label: 'портрет хозяйки', point: [-11.20, 2.05, 8.00], range: 3.2 },
];
export function buildDiningProps(mats, textures) {
  mats = mats || {};
  void textures;
  const group = new THREE.Group();
  group.name = 'props-dining';
  const kit = new BuildKit(mats);
  const colliders = [];
  const hotspots = HOTSPOT_DEFS.map((h) => ({ ...h, room: ROOM, point: h.point.slice() }));
  const rng = makeRng(0xd1e7);
  const sparkRng = makeRng(0x5d1e);
  const flames = [];
  const fireGlows = [];
  const tapestries = [];
  const notes = [];
  const sparks = [];
  // --- состояние анимаций (без аллокаций в update) ---
  let candleLit = false, candleEntry = null, candleHalo = null, fireBoost = 0;
  let eyeFlash = 0, eyeOn = false, glareSprite = null, eyeSprites = [];
  let musicPlaying = false, musicClock = 0, musicTimer = 0, lidT = 0;
  let crankAngle = 0, drumAngle = 0, lidPivot = null, crank = null, drum = null;
  // --- огонь и свечи ---
  function registerFlame(x, y, z, scale, phase, opts = {}) {
    const flame = createFlame(mats, x, y, z, scale);
    const entry = { flame, glow: null, phase, lit: opts.lit !== false, fire: !!opts.fire, baseY: y, strength: opts.strength ?? 0.85 };
    if (!entry.lit) flame.visible = false;
    group.add(flame);
    if (!opts.noGlow) {
      const glow = createGlow(mats, x, y + 0.07 * scale, z, (opts.glowSize ?? 0.9) * scale, opts.glowOpacity ?? 0.45, 'warm');
      if (!entry.lit) glow.visible = false;
      group.add(glow);
      entry.glow = glow;
    }
    flames.push(entry);
    return entry;
  }
  function addWax(x, baseY, z, h = 0.17, r = 0.032) {
    kit.cyl('candleWax', r * 0.9, r, h, x, baseY + h * 0.5, z, { seg: 8 });
    kit.cyl('candleWax', r * 0.72, r * 0.88, 0.018, x, baseY + h + 0.008, z, { seg: 8 });
    kit.box('ink', 0.006, 0.03, 0.006, x, baseY + h + 0.03, z, {});
    kit.sphere('candleWax', r * 0.36, x + r * 0.72, baseY + h - 0.035, z + r * 0.32, { ws: 5, hs: 4 });
    kit.sphere('candleWax', r * 0.5, x - r * 0.8, baseY + 0.012, z + r * 0.3, { ws: 5, hs: 4, sy: 0.35 });
    return baseY + h + 0.022;
  }
  function addCandleStub(x, baseY, z, h = 0.08, r = 0.027) {
    kit.cyl('brass', 0.075, 0.085, 0.016, x, baseY + 0.008, z, { seg: 10 });
    kit.cyl('candleWax', r, r * 1.05, h, x, baseY + 0.016 + h * 0.5, z, { seg: 8 });
    kit.sphere('candleWax', r * 0.75, x + r * 0.55, baseY + 0.024, z, { ws: 6, hs: 4, sy: 0.4 });
    kit.box('ink', 0.006, 0.025, 0.006, x, baseY + 0.016 + h + 0.012, z, {});
  }
  function addCandlestick(x, y, z, phase, opts = {}) {
    const h = opts.h ?? 0.17, r = opts.r ?? 0.032;
    kit.cyl('brass', 0.085, 0.105, 0.022, x, y + 0.011, z, { seg: 10 });
    kit.cyl('brass', 0.03, 0.022, 0.07, x, y + 0.06, z, { seg: 8 });
    kit.sphere('brass', 0.04, x, y + 0.095, z, { ws: 8, hs: 5, sy: 0.55 });
    kit.cyl('brass', 0.07, 0.032, 0.035, x, y + 0.125, z, { seg: 10 });
    kit.torus('brass', 0.055, 0.011, x, y + 0.036, z, { rx: Math.PI / 2, tubular: 10, radial: 5 });
    const top = addWax(x, y + 0.142, z, h, r);
    return registerFlame(x, top, z, opts.scale ?? 1.08, phase, { strength: 0.85, glowSize: opts.glowSize ?? 0.9, glowOpacity: opts.glowOpacity ?? 0.42 });
  }
  function addSconce(x, y, z, ry, phase) {
    const sk = new BuildKit(mats);
    sk.box('woodDark', 0.16, 0.36, 0.04, 0, 0, 0.02, { uv: [0.2, 0.2] });
    sk.box('woodRed', 0.19, 0.05, 0.05, 0, 0.14, 0.045, {});
    sk.box('woodRed', 0.19, 0.05, 0.05, 0, -0.14, 0.045, {});
    sk.box('metal', 0.035, 0.035, 0.22, 0, 0.02, 0.15, {});
    sk.torus('metal', 0.06, 0.014, 0, -0.025, 0.11, { rx: Math.PI / 2, tubular: 8, radial: 4 });
    sk.cyl('brass', 0.07, 0.04, 0.05, 0, 0.065, 0.26, { seg: 8 });
    sk.cyl('brass', 0.03, 0.06, 0.025, 0, 0.1, 0.26, { seg: 8 });
    sk.cyl('candleWax', 0.027, 0.032, 0.17, 0, 0.195, 0.26, { seg: 7 });
    sk.box('ink', 0.006, 0.03, 0.006, 0, 0.295, 0.26, {});
    sk.sphere('candleWax', 0.012, 0.024, 0.25, 0.27, { ws: 5, hs: 4 });
    const part = sk.flush().group;
    part.position.set(x, y, z);
    part.rotation.y = ry;
    group.add(part);
    registerFlame(x + Math.sin(ry) * 0.26, y + 0.31, z + Math.cos(ry) * 0.26, 1.02, phase, { strength: 0.8, glowOpacity: 0.42, glowSize: 0.85 });
  }
  // Портрет в резной золочёной раме. ry: 0 — северная стена, PI/2 — западная (смотрит на восток).
  function addPortrait(key, x, y, z, w, h, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
    const B = (k, bw, bh, bd, lx, ly, lz, ex) => { const p = P(lx, lz); kit.box(k, bw, bh, bd, p[0], ly, p[1], ex ? { ...ex, ry } : { ry }); };
    kit.plane(key, w, h, x + Math.sin(ry) * 0.012, y, z + Math.cos(ry) * 0.012, { ry });
    B('woodDark', w + 0.26, h + 0.26, 0.05, 0, y, -0.035, { uv: [(w + 0.26) / 1.2, (h + 0.26) / 0.9] });
    B('woodDark', w + 0.24, 0.11, 0.09, 0, y + h / 2 + 0.075, 0.025, {});
    B('woodDark', w + 0.24, 0.11, 0.09, 0, y - h / 2 - 0.075, 0.025, {});
    B('woodDark', 0.11, h + 0.05, 0.09, -(w / 2 + 0.075), y, 0.025, {});
    B('woodDark', 0.11, h + 0.05, 0.09, w / 2 + 0.075, y, 0.025, {});
    B('woodRed', w + 0.05, 0.03, 0.05, 0, y + h / 2 + 0.075, 0.07, {});
    B('woodRed', w + 0.05, 0.03, 0.05, 0, y - h / 2 - 0.075, 0.07, {});
    B('accentGold', w + 0.02, 0.026, 0.02, 0, y + h / 2 + 0.012, 0.075, {});
    B('accentGold', w + 0.02, 0.026, 0.02, 0, y - h / 2 - 0.012, 0.075, {});
    B('accentGold', 0.026, h + 0.02, 0.02, -(w / 2 + 0.012), y, 0.075, {});
    B('accentGold', 0.026, h + 0.02, 0.02, w / 2 + 0.012, y, 0.075, {});
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const p = P(sx * (w / 2 + 0.08), 0.07);
      kit.sphere('brass', 0.044, p[0], y + sy * (h / 2 + 0.07), p[1], { ws: 7, hs: 5, sz: 0.6 });
    }
    B('accentGold', 0.16, 0.1, 0.035, 0, y + h / 2 + 0.2, 0.055, {});
    const pc = P(0, 0.06);
    kit.torus('brass', 0.13, 0.024, pc[0], y + h / 2 + 0.2, pc[1], { arc: Math.PI, tubular: 10, radial: 4, ry });
    kit.sphere('brass', 0.05, pc[0], y + h / 2 + 0.34, pc[1], { ws: 8, hs: 6 });
  }
  // Стул с высокой резной спинкой; лицо — в локальный +Z.
  function addChair(ox, oz, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, lz) => [ox + c * lx + s * lz, oz - s * lx + c * lz];
    const B = (k, w, h, d, lx, ly, lz, ex) => { const p = P(lx, lz); kit.box(k, w, h, d, p[0], ly, p[1], ex ? { ...ex, ry } : { ry }); };
    for (const sx of [-1, 1]) {
      const pf = P(sx * 0.19, 0.2), pb = P(sx * 0.2, -0.2);
      kit.cyl('woodDark', 0.028, 0.04, 0.46, pf[0], 0.23, pf[1], { seg: 8 });
      kit.box('woodDark', 0.058, 0.46, 0.058, pb[0], 0.23, pb[1], { ry });
      kit.sphere('woodDark', 0.035, pf[0], 0.04, pf[1], { ws: 6, hs: 4 }); kit.sphere('brass', 0.03, pf[0], 0.46, pf[1], { ws: 6, hs: 4 });
    }
    B('woodDark', 0.48, 0.06, 0.44, 0, 0.48, 0, {});
    B('fabricRed', 0.42, 0.055, 0.36, 0, 0.538, 0.01, { uv: [0.6, 0.4] });
    B('woodDark', 0.46, 0.07, 0.05, 0, 0.44, 0.215, {});
    for (const sx of [-1, 1]) { B('woodDark', 0.065, 0.94, 0.065, sx * 0.21, 0.95, -0.215, { rx: 0.07 }); B('woodRed', 0.035, 0.72, 0.035, sx * 0.175, 0.93, -0.24, { rx: 0.07 }); B('brass', 0.05, 0.05, 0.05, sx * 0.21, 0.3, 0.2, {}); }
    B('woodDark', 0.38, 0.42, 0.05, 0, 0.9, -0.235, { rx: 0.07 });
    B('fabricRed', 0.28, 0.3, 0.02, 0, 0.9, -0.266, { rx: 0.07, uv: [0.5, 0.5] });
    B('accentGold', 0.30, 0.03, 0.02, 0, 0.9, -0.282, { rx: 0.07 });
    B('woodDark', 0.52, 0.13, 0.075, 0, 1.35, -0.27, { rx: 0.07 });
    B('woodRed', 0.22, 0.055, 0.03, 0, 1.34, -0.315, { rx: 0.07 });
    B('accentGold', 0.1, 0.035, 0.025, 0, 1.34, -0.335, { rx: 0.07 });
    const fc = P(0, -0.31);
    kit.sphere('brass', 0.05, fc[0], 1.44, fc[1], { ws: 8, hs: 6 });
    kit.cone('brass', 0.03, 0.09, fc[0], 1.5, fc[1], { seg: 6 });
    B('woodDark', 0.42, 0.045, 0.04, 0, 0.3, -0.2, {});
    B('woodDark', 0.42, 0.045, 0.035, 0, 0.2, 0.2, {});
    B('woodDark', 0.035, 0.14, 0.035, 0, 0.25, 0.2, {});
    B('woodDark', 0.04, 0.62, 0.03, 0, 0.84, -0.225, { rx: 0.07 });
  }
  // Прибор: тарелка, столовые приборы, бокал, салфетка, кусочек еды.
  function addSetting(x, z, ry, idx) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
    const B = (k, w, h, d, lx, ly, lz, ex) => { const p = P(lx, lz); kit.box(k, w, h, d, p[0], ly, p[1], ex ? { ...ex, ry } : { ry }); };
    kit.cyl('accentBone', 0.135, 0.1, 0.016, x, TY + 0.008, z, { seg: 16 });
    kit.cyl('accentBone', 0.108, 0.095, 0.014, x, TY + 0.019, z, { seg: 16 });
    kit.torus('accentGold', 0.125, 0.007, x, TY + 0.019, z, { rx: Math.PI / 2, tubular: 16, radial: 4 });
    kit.torus('brass', 0.1, 0.005, x, TY + 0.027, z, { rx: Math.PI / 2, tubular: 14, radial: 4 });
    if (idx % 4 === 0) kit.sphere('woodLight', 0.045, x - 0.02, TY + 0.045, z + 0.01, { ws: 8, hs: 5, sx: 1.4, sy: 0.55, sz: 0.9 });
    else if (idx % 4 === 1) { kit.sphere('accentRed', 0.035, x + 0.02, TY + 0.04, z - 0.01, { ws: 8, hs: 6 }); kit.box('woodDark', 0.008, 0.03, 0.008, x + 0.02, TY + 0.075, z - 0.01, {}); }
    else if (idx % 4 === 2) kit.sphere('accentGold', 0.034, x - 0.01, TY + 0.04, z + 0.02, { ws: 7, hs: 5, sy: 0.85 });
    else for (let i = 0; i < 4; i++) kit.sphere('accentBone', 0.012, x + (rng() - 0.5) * 0.12, TY + 0.034, z + (rng() - 0.5) * 0.12, { ws: 5, hs: 4 });
    // вилка слева, нож справа (локальные оси)
    B('metal', 0.016, 0.008, 0.13, -0.215, TY + 0.012, -0.04); B('metal', 0.03, 0.006, 0.03, -0.215, TY + 0.012, 0.05);
    for (const dx of [-0.012, 0, 0.012]) B('metal', 0.007, 0.006, 0.045, -0.215 + dx, TY + 0.012, 0.085);
    B('metal', 0.018, 0.01, 0.12, 0.215, TY + 0.014, -0.05); B('metal', 0.028, 0.006, 0.15, 0.215, TY + 0.012, 0.055);
    B('woodDark', 0.022, 0.012, 0.06, 0.215, TY + 0.014, -0.105);
    // бокал
    const g = P(0.2, -0.11);
    kit.cyl('metal', 0.038, 0.045, 0.01, g[0], TY + 0.006, g[1], { seg: 10 }); kit.cyl('metal', 0.011, 0.016, 0.055, g[0], TY + 0.04, g[1], { seg: 8 });
    kit.sphere(idx % 2 ? 'brass' : 'metal', 0.045, g[0], TY + 0.105, g[1], { ws: 10, hs: 6, sy: 0.9 });
    kit.torus('brass', 0.038, 0.007, g[0], TY + 0.145, g[1], { rx: Math.PI / 2, tubular: 12, radial: 4 });
    // салфетка и булочка
    B('fabricCream', 0.11, 0.018, 0.15, -0.01, TY + 0.037, 0.0, { rz: 0.12 });
    B('fabricRed', 0.12, 0.018, 0.035, -0.01, TY + 0.048, 0.0, { rz: 0.12 });
    const rp = P(-0.15, 0.14); kit.sphere('accentGold', 0.036, rp[0], TY + 0.036, rp[1], { ws: 7, hs: 5, sy: 0.78 });
  }
  function addBottle(x, y, z, r = 0.04, h = 0.2, body = 'accentGreen') {
    kit.cyl(body, r * 0.9, r, h, x, y + h / 2, z, { seg: 10 });
    kit.cyl(body, r * 0.38, r * 0.9, 0.07, x, y + h + 0.03, z, { seg: 9 });
    kit.cyl(body, r * 0.32, r * 0.32, 0.08, x, y + h + 0.1, z, { seg: 8 });
    kit.cyl('woodLight', r * 0.33, r * 0.36, 0.03, x, y + h + 0.15, z, { seg: 8 });
    kit.cyl('accentBone', r * 0.28, r * 0.3, 0.035, x, y + h + 0.155, z, { seg: 8 });
    kit.box('paper', r * 0.9, h * 0.28, 0.006, x, y + h * 0.55, z + r * 0.92, {});
  }
  // Тарелка на ребре в шкафу с посудой (смотрит на север).
  function addUprightPlate(x, y, r, key = 'accentBone', z = 13.0) {
    kit.cyl(key, r, r, 0.018, x, y, z, { rx: Math.PI / 2, seg: 18 });
    kit.torus('brass', r * 0.95, 0.008, x, y, z - 0.011, { tubular: 18, radial: 4 });
    kit.torus('accentGold', r * 0.68, 0.006, x, y, z - 0.016, { tubular: 16, radial: 4 });
    kit.cyl('fabricBlue', r * 0.32, r * 0.32, 0.006, x, y, z - 0.018, { rx: Math.PI / 2, seg: 12 });
  }
  // Гобелен на карнизе: полотно и бахрома — отдельная группа, чуть покачивается.
  function addTapestry(key, x, y, z, w, h, ry, phase) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const rodY = y + h / 2 + 0.09;
    kit.cyl('woodDark', 0.028, 0.028, w + 0.3, x + s * 0.07, rodY, z + c * 0.07, { rz: Math.PI / 2, ry, seg: 7 });
    kit.sphere('brass', 0.055, x + c * (w / 2 + 0.17) + s * 0.07, rodY, z - s * (w / 2 + 0.17) + c * 0.07, { ws: 8, hs: 6 });
    kit.sphere('brass', 0.055, x - c * (w / 2 + 0.17) + s * 0.07, rodY, z + s * (w / 2 + 0.17) + c * 0.07, { ws: 8, hs: 6 });
    for (const sx of [-1, 1]) kit.box('metal', 0.04, 0.16, 0.05, x + c * sx * (w / 2 + 0.06) + s * 0.05, rodY - 0.1, z - s * sx * (w / 2 + 0.06) + c * 0.05, { ry });
    const g = new THREE.Group();
    g.position.set(x + s * 0.055, rodY - 0.03, z + c * 0.055); g.rotation.y = ry;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats[key] || new THREE.MeshBasicMaterial({ color: 0x6b2e36 }));
    mesh.position.set(0, -h / 2, 0); g.add(mesh);
    const fk = new BuildKit(mats);
    for (let i = 0; i < 8; i++) fk.box('accentGold', 0.028, 0.075 + (i % 2) * 0.02, 0.012, (i / 7 - 0.5) * (w - 0.08), -h - 0.035, 0.016, {});
    fk.box('accentGold', w, 0.022, 0.012, 0, -h + 0.02, 0.01, {});
    fk.flush(g);
    group.add(g);
    tapestries.push({ g, phase, amp: 0.012 + (phase % 0.011) });
  }
  // 1. КОВЁР И ДЛИННЫЙ ОБЕДЕННЫЙ СТОЛ (центр -6.9, 7.6; 1.8 × 4.9)
  kit.plane('rugRed', 3.3, 6.3, -6.9, 0.012, 7.6, { rx: -Math.PI / 2 });
  kit.box('accentGold', 0.035, 0.006, 6.1, -8.62, 0.012, 7.6, {});
  kit.box('accentGold', 0.035, 0.006, 6.1, -5.18, 0.012, 7.6, {});
  for (const fz of [4.42, 10.78]) {
    for (let i = 0; i < 12; i++) kit.box('fabricCream', 0.045, 0.005, 0.12 + (i % 3) * 0.02, -8.5 + i * 0.29, 0.011, fz, { ry: (i % 2 ? 0.1 : -0.1) });
  }
  {
    const cx = -6.9, cz = 7.6;
    // Столешница, царга и точёные ножки
    kit.box('woodDark', 1.8, 0.07, 4.9, cx, 0.765, cz, { uv: [0.9, 2.45] });
    kit.box('woodRed', 1.74, 0.02, 4.84, cx, 0.808, cz, {});
    kit.box('woodDark', 0.07, 0.15, 4.5, -7.72, 0.68, cz, {});
    kit.box('woodDark', 0.07, 0.15, 4.5, -6.08, 0.68, cz, {});
    kit.box('woodDark', 1.6, 0.15, 0.07, cx, 0.68, 5.24, {});
    kit.box('woodDark', 1.6, 0.15, 0.07, cx, 0.68, 9.96, {});
    for (const lx of [-7.63, -6.17]) for (const lz of [5.39, 9.81]) {
      kit.cyl('woodDark', 0.07, 0.09, 0.5, lx, 0.3, lz, { seg: 10 });
      kit.sphere('woodDark', 0.085, lx, 0.42, lz, { ws: 9, hs: 6, sy: 0.5 });
      kit.cyl('woodDark', 0.09, 0.06, 0.11, lx, 0.11, lz, { seg: 10 });
      kit.box('woodDark', 0.22, 0.05, 0.22, lx, 0.035, lz, {});
      kit.box('brass', 0.085, 0.03, 0.085, lx, 0.58, lz, {});
    }
    kit.box('woodDark', 0.07, 0.07, 3.9, cx, 0.2, cz, {});
    kit.sphere('brass', 0.06, cx, 0.21, cz, { ws: 8, hs: 6 });
    // Скатерть: верх, свесы по бокам и торцам, красная кайма
    kit.box('fabricCream', 1.94, 0.014, 4.98, cx, 0.812, cz, { uv: [2.6, 6.6] });
    for (const lx of [-7.86, -5.94]) kit.box('fabricCream', 0.018, 0.36, 5.02, lx, 0.635, cz, { uv: [0.3, 2.4] });
    for (const lz of [5.09, 10.11]) kit.box('fabricCream', 1.94, 0.36, 0.018, cx, 0.635, lz, { uv: [2.2, 0.3] });
    for (const lx of [-7.872, -5.928]) kit.box('fabricRed', 0.02, 0.03, 5.02, lx, 0.46, cz, {});
    for (const lz of [5.078, 10.122]) kit.box('fabricRed', 1.94, 0.03, 0.02, cx, 0.46, lz, {});
    // Дорожка с золотыми кантами и кистями
    kit.box('fabricRed', 0.62, 0.012, 5.16, cx, 0.826, cz, { uv: [0.5, 4.0] });
    for (const sx of [-1, 1]) kit.box('accentGold', 0.024, 0.012, 5.1, cx + sx * 0.29, 0.833, cz, {});
    for (const sz of [-1, 1]) {
      kit.box('accentGold', 0.62, 0.012, 0.024, cx, 0.833, cz + sz * 2.57, {});
      for (let i = 0; i < 3; i++) {
        kit.cyl('accentGold', 0.02, 0.03, 0.07, cx - 0.22 + i * 0.22, 0.795, cz + sz * 2.64, { seg: 6 });
        kit.sphere('fabricRed', 0.026, cx - 0.22 + i * 0.22, 0.76, cz + sz * 2.64, { ws: 6, hs: 4 });
      }
    }
  }
  addCollider(colliders, -7.86, -5.94, 5.12, 10.08, 'dining-table');
  // 2. ПРИБОРЫ, БЛЮДА, КАНДЕЛЯБР И СВЕЧА ПАМЯТИ
  {
    for (const [z, idx] of [[5.95, 0], [6.95, 1], [8.55, 2], [9.5, 3]]) addSetting(-7.42, z, Math.PI / 2, idx);
    for (const [z, idx] of [[5.95, 4], [6.95, 5], [8.05, 6], [9.05, 7]]) addSetting(-6.38, z, -Math.PI / 2, idx);
    addSetting(-6.9, 5.42, 0, 8);
    addSetting(-6.9, 9.8, Math.PI, 9);
    // Северный конец стола: хлебная корзина с полотном
    const bz = 6.2;
    kit.box('fabricCream', 0.38, 0.014, 0.28, -6.9, TY + 0.007, bz, { uv: [0.4, 0.3] });
    kit.torus('woodLight', 0.165, 0.028, -6.9, TY + 0.075, bz, { rx: Math.PI / 2, tubular: 18, radial: 5 });
    kit.sphere('woodLight', 0.17, -6.9, TY + 0.045, bz, { ws: 14, hs: 6, sy: 0.28 });
    for (let i = 0; i < 5; i++) kit.box('woodLight', 0.02, 0.012, 0.3, -7.04 + i * 0.07, TY + 0.075, bz, { ry: 0.1 });
    kit.sphere('accentGold', 0.075, -7.02, TY + 0.115, bz - 0.02, { ws: 9, hs: 6, sx: 1.35, sy: 0.72, sz: 0.85 });
    kit.sphere('woodLight', 0.07, -6.84, TY + 0.12, bz + 0.03, { ws: 9, hs: 6, sx: 1.3, sy: 0.8, sz: 0.85 });
    kit.sphere('accentGold', 0.06, -6.93, TY + 0.14, bz - 0.07, { ws: 8, hs: 5, sy: 0.8 });
    for (const bx of [-7.05, -6.82, -6.95]) kit.box('woodDark', 0.085, 0.012, 0.018, bx, TY + 0.178, bz - 0.025, { ry: 0.4 });
    // Фруктовая чаша
    const fz = 7.05;
    kit.cyl('brass', 0.195, 0.09, 0.085, -6.9, TY + 0.045, fz, { seg: 16 });
    kit.torus('brass', 0.19, 0.015, -6.9, TY + 0.088, fz, { rx: Math.PI / 2, tubular: 18, radial: 4 });
    kit.cyl('brass', 0.07, 0.1, 0.03, -6.9, TY + 0.008, fz, { seg: 12 });
    for (const [fx, fy, fr, fm] of [[-0.11, 0.11, 0.055, 'accentRed'], [0.05, 0.13, 0.06, 'accentRed'], [0.14, 0.1, 0.05, 'accentGold'], [-0.03, 0.15, 0.055, 'accentGold'], [-0.16, 0.12, 0.045, 'accentGreen'], [0.1, 0.15, 0.045, 'accentRed']]) {
      kit.sphere(fm, fr, -6.9 + fx, TY + fy, fz + (fx < 0 ? 0.035 : -0.03), { ws: 9, hs: 6 });
      kit.box('woodDark', 0.008, 0.035, 0.008, -6.9 + fx, TY + fy + fr + 0.012, fz + 0.01, { rz: fx * 0.6 });
    }
    // Остывшее жаркое на овальном блюде
    const rz = 7.95;
    kit.cyl('accentBone', 0.26, 0.24, 0.022, -6.9, TY + 0.012, rz, { seg: 20, sx: 1.25, sz: 0.82 });
    kit.torus('accentGold', 0.245, 0.009, -6.9, TY + 0.024, rz, { rx: Math.PI / 2, tubular: 22, radial: 4 });
    kit.sphere('woodLight', 0.15, -6.9, TY + 0.085, rz, { ws: 14, hs: 8, sx: 1.6, sy: 0.62, sz: 0.9 });
    kit.sphere('woodDark', 0.135, -6.88, TY + 0.12, rz + 0.01, { ws: 12, hs: 7, sx: 1.35, sy: 0.42, sz: 0.82 });
    for (const sx of [-1, 1]) kit.cone('accentBone', 0.035, 0.2, -6.9 + sx * 0.27, TY + 0.1, rz + sx * 0.02, { rz: sx * 1.35, seg: 7 });
    for (let i = 0; i < 4; i++) kit.box('accentRed', 0.085, 0.02, 0.11, -7.02 + i * 0.07, TY + 0.11, rz + 0.14, { ry: 0.2 + i * 0.15 });
    for (let i = 0; i < 5; i++) kit.sphere('accentGreen', 0.024, -7.08 + i * 0.09, TY + 0.05, rz - 0.16 + (i % 2) * 0.03, { ws: 6, hs: 4, sy: 0.7 });
    kit.box('metal', 0.02, 0.006, 0.3, -6.6, TY + 0.032, rz + 0.1, { ry: -0.3 });
    kit.sphere('woodDark', 0.025, -6.45, TY + 0.035, rz + 0.16, { ws: 6, hs: 4, sy: 0.5 });
    // Канделябр на три свечи (плюс центральная)
    const kz = 8.95;
    kit.cyl('brass', 0.085, 0.125, 0.03, -6.9, TY + 0.015, kz, { seg: 14 });
    kit.cyl('brass', 0.03, 0.055, 0.13, -6.9, TY + 0.1, kz, { seg: 10 });
    kit.sphere('brass', 0.05, -6.9, TY + 0.17, kz, { ws: 10, hs: 6, sy: 0.6 });
    kit.cyl('brass', 0.022, 0.03, 0.3, -6.9, TY + 0.34, kz, { seg: 8 });
    kit.sphere('brass', 0.042, -6.9, TY + 0.48, kz, { ws: 9, hs: 6 });
    kit.torus('brass', 0.09, 0.012, -6.9, TY + 0.27, kz, { rx: Math.PI / 2, tubular: 14, radial: 4 });
    for (let i = 0; i < 3; i++) {
      const a = i * TWO_PI / 3 + Math.PI / 2;
      const ex = -6.9 + Math.cos(a) * 0.2, ez = kz + Math.sin(a) * 0.2;
      kit.beam('brass', -6.9, TY + 0.42, kz, ex, TY + 0.48, ez, 0.028, {});
      kit.sphere('brass', 0.03, ex, TY + 0.48, ez, { ws: 7, hs: 5 });
      kit.cyl('brass', 0.055, 0.032, 0.04, ex, TY + 0.5, ez, { seg: 10 });
      const t1 = addWax(ex, TY + 0.52, ez, 0.15, 0.024);
      registerFlame(ex, t1, ez, 0.98, 1.2 + i * 1.9, { strength: 0.82, glowSize: 0.8, glowOpacity: 0.4 });
    }
    kit.cyl('brass', 0.055, 0.032, 0.04, -6.9, TY + 0.505, kz, { seg: 10 });
    const ct = addWax(-6.9, TY + 0.525, kz, 0.17, 0.025);
    registerFlame(-6.9, ct, kz, 1.02, 0.7, { strength: 0.85, glowSize: 0.82, glowOpacity: 0.4 });
    // Винные бутылки на столе
    addBottle(-7.63, TY, 5.52, 0.04, 0.2, 'accentGreen');
    addBottle(-6.2, TY, 9.93, 0.042, 0.22, 'accentGreen');
    addBottle(-6.2, TY, 5.55, 0.036, 0.18, 'accentRed');
    // --- Свеча памяти у западного края стола (hotspot [-7.92, 1.18, 7.55]) ---
    {
      const x = -7.82, z = 7.55;
      kit.cyl('brass', 0.085, 0.105, 0.025, x, TY + 0.0125, z, { seg: 12 });
      kit.torus('brass', 0.085, 0.014, x, TY + 0.027, z, { rx: Math.PI / 2, tubular: 16, radial: 4 });
      kit.torus('brass', 0.055, 0.012, x - 0.1, TY + 0.03, z, { tubular: 10, radial: 4 });
      kit.cyl('brass', 0.035, 0.06, 0.05, x, TY + 0.045, z, { seg: 10 });
      kit.cyl('candleWax', 0.036, 0.043, 0.21, x, TY + 0.175, z, { seg: 10 });
      kit.cyl('candleWax', 0.03, 0.037, 0.025, x, TY + 0.292, z, { seg: 10 });
      kit.sphere('candleWax', 0.018, x + 0.032, TY + 0.24, z + 0.02, { ws: 6, hs: 4, sy: 1.5 });
      kit.sphere('candleWax', 0.016, x - 0.026, TY + 0.21, z - 0.02, { ws: 6, hs: 4, sy: 1.7 });
      kit.box('ink', 0.006, 0.034, 0.006, x, TY + 0.318, z, {});
      candleEntry = registerFlame(x, TY + 0.338, z, 1.15, 0.35, { lit: false, strength: 0.95, glowSize: 1.0, glowOpacity: 0.55 });
      candleHalo = createGlow(mats, x, TY + 0.42, z, 1.9, 0.0, 'warm');
      candleHalo.visible = false;
      group.add(candleHalo);
    }
    // Погасшие огарки среди тарелок
    addCandleStub(-7.66, TY, 6.25, 0.075, 0.025);
    addCandleStub(-6.12, TY, 7.35, 0.06, 0.022);
  }
  // 3. СТУЛЬЯ С ВЫСОКИМИ РЕЗНЫМИ СПИНКАМИ (без коллизий, по краям стола)
  for (const z of [5.95, 6.95, 8.5, 9.45]) addChair(-8.0, z, Math.PI / 2);
  for (const z of [5.95, 6.95, 8.05, 9.05]) addChair(-5.8, z, -Math.PI / 2);
  addChair(-6.9, 10.44, Math.PI);
  // 4. КАМИН ЗАПАДНОЙ СТЕНЫ (z 6.4…9.6), ОГОНЬ, ЭКРАН, ДРОВА И ПОРТРЕТ
  {
    // Подиум-очаг, пилоны с рустом и цоколем
    kit.box('stone', 1.2, 0.1, 3.44, -11.2, 0.05, 8.0, { uv: [0.6, 1.7] });
    kit.box('stoneLight', 1.22, 0.025, 3.5, -11.19, 0.105, 8.0, { uv: [0.6, 1.7] });
    for (const sz of [6.67, 9.33]) {
      kit.box('stone', 0.82, 0.86, 0.72, -11.39, 0.53, sz, { uv: [0.4, 0.43] });
      for (let i = 0; i < 4; i++) kit.box('stoneLight', 0.055, 0.15, 0.56, -10.965, 0.22 + i * 0.19, sz, { uv: [0.3, 0.08] });
      kit.box('stoneLight', 0.9, 0.09, 0.78, -11.36, 0.135, sz, {});
      kit.box('woodDark', 0.84, 0.045, 0.74, -11.38, 0.975, sz, {});
    }
    // Топка: тёмная кладка, под, дымовая плита
    kit.plane('stoneWallDark', 1.92, 0.84, -11.79, 0.56, 8.0, { ry: Math.PI / 2, uv: [0.96, 0.42] });
    kit.plane('stoneWallDark', 0.78, 0.84, -11.39, 0.56, 7.055, { uv: [0.4, 0.42] });
    kit.plane('stoneWallDark', 0.78, 0.84, -11.39, 0.56, 8.945, { ry: Math.PI, uv: [0.4, 0.42] });
    kit.box('stone', 0.8, 0.08, 1.92, -11.39, 0.16, 8.0, { uv: [0.4, 0.96] });
    kit.box('stoneWallDark', 0.8, 0.06, 1.94, -11.39, 0.955, 8.0, {});
    for (let i = 0; i < 10; i++) kit.crystal('ember', 0.04 + (i % 3) * 0.012, 0.07, -11.36 + (rng() - 0.5) * 0.3, 0.205, 7.15 + rng() * 1.7, { rz: rng() * 6 });
    // Дрова в топке
    for (const [lx, ly, lz, lr, len, ry] of [[-11.33, 0.24, 7.55, 0.07, 0.82, 0.15], [-11.25, 0.25, 8.1, 0.075, 0.92, -0.1], [-11.39, 0.35, 8.0, 0.06, 0.8, 0.25], [-11.22, 0.36, 8.5, 0.058, 0.68, -0.35], [-11.38, 0.2, 8.6, 0.065, 0.56, 0.3]]) {
      kit.cyl('woodDark', lr, lr * 0.92, len, lx, ly, lz, { rz: Math.PI / 2, ry, seg: 8, uv: [0.4, 0.2] });
      kit.cyl('ink', lr * 0.9, lr * 0.9, 0.012, lx + Math.cos(ry) * len * 0.49, ly, lz - Math.sin(ry) * len * 0.49, { rz: Math.PI / 2, ry, seg: 8 });
    }
    // Таганы и решётка
    for (const sz of [7.2, 8.8]) {
      kit.box('metal', 0.045, 0.44, 0.045, -11.15, 0.42, sz, {});
      kit.sphere('brass', 0.05, -11.15, 0.66, sz, { ws: 8, hs: 6 });
      kit.box('metal', 0.22, 0.035, 0.035, -11.15, 0.2, sz, {});
      kit.sphere('metal', 0.04, -11.05, 0.2, sz, { ws: 6, hs: 4 });
    }
    for (let i = 0; i < 5; i++) kit.box('metal', 0.014, 0.014, 1.5, -11.15, 0.225, 8.0 + (i - 2) * 0.16, {});
    // Перемычка, замковый камень и каминная полка
    kit.box('stone', 0.86, 0.21, 3.38, -11.39, 1.065, 8.0, { uv: [0.43, 1.69] });
    kit.box('stoneLight', 0.16, 0.3, 0.34, -10.94, 1.07, 8.0, { uv: [0.12, 0.15] });
    kit.sphere('brass', 0.05, -10.92, 1.07, 8.0, { ws: 8, hs: 6 });
    kit.box('woodDark', 1.18, 0.13, 3.72, -11.21, 1.245, 8.0, { uv: [0.62, 0.12] });
    kit.box('woodRed', 0.06, 0.045, 3.76, -10.62, 1.245, 8.0, {});
    for (const sz of [6.58, 9.42]) { kit.box('woodDark', 0.16, 0.24, 0.16, -10.95, 1.08, sz, {}); kit.torus('woodRed', 0.07, 0.024, -10.9, 1.06, sz, { tubular: 8, radial: 4 }); }
    // Простенок-дымоход с деревянной панелью и гербовой розеткой
    kit.box('stone', 0.66, 2.69, 2.9, -11.47, 2.655, 8.0, { uv: [0.33, 1.36] });
    kit.box('stoneLight', 0.7, 0.12, 2.94, -11.46, 1.36, 8.0, { uv: [0.35, 1.4] });
    for (const sz of [6.58, 9.42]) kit.box('stoneLight', 0.1, 2.5, 0.16, -11.13, 2.7, sz, { uv: [0.08, 0.9] });
    kit.box('woodDark', 0.05, 1.72, 1.46, -11.125, 2.08, 8.0, { uv: [0.72, 0.85] });
    kit.box('woodRed', 0.03, 0.07, 1.54, -11.095, 2.96, 8.0, {});
    for (const sz of [7.3, 8.7]) kit.box('woodRed', 0.03, 1.7, 0.07, -11.095, 2.1, sz, {});
    kit.cyl('woodDark', 0.09, 0.11, 0.05, -11.08, 3.13, 8.0, { rz: Math.PI / 2, seg: 12 });
    kit.torus('brass', 0.16, 0.028, -11.07, 3.13, 8.0, { ry: Math.PI / 2, tubular: 16, radial: 4 });
    kit.crystal('accentGold', 0.08, 0.18, -11.07, 3.13, 8.0, { sz: 0.35 });
    // Портрет хозяйки над камином (hotspot [-11.20, 2.05, 8.00])
    addPortrait('portraitLady', PORTRAIT.x, PORTRAIT.y, PORTRAIT.z, PORTRAIT.w, PORTRAIT.h, Math.PI / 2);
    const ey = PORTRAIT.y + 0.13;
    const eyeA = createGlow(mats, -11.035, ey, 8.055, 0.16, 0.0, 'cold');
    const eyeB = createGlow(mats, -11.035, ey, 7.925, 0.16, 0.0, 'cold');
    eyeSprites = [eyeA, eyeB];
    for (const sp of eyeSprites) { sp.visible = false; sp.userData.baseOpacity = 0.95; group.add(sp); }
    glareSprite = createGlow(mats, -11.0, PORTRAIT.y + 0.1, PORTRAIT.z, 1.15, 0.0, 'warm');
    glareSprite.visible = false;
    group.add(glareSprite);
    // Свечи на каминной полке (y = 1.31)
    addCandlestick(-10.98, 1.31, 6.68, 1.6, { h: 0.19, r: 0.035, scale: 1.12, glowOpacity: 0.42 });
    addCandlestick(-10.98, 1.31, 9.32, 3.3, { h: 0.19, r: 0.035, scale: 1.12, glowOpacity: 0.42 });
    kit.cyl('brass', 0.08, 0.1, 0.03, -11.02, 1.325, 7.03, { seg: 12 });
    kit.cyl('accentBone', 0.065, 0.045, 0.1, -11.02, 1.39, 7.03, { seg: 10 });
    kit.sphere('accentRed', 0.03, -11.02, 1.44, 7.03, { ws: 6, hs: 4 });
    // Каминный экран: железные стойки, прутья, латунные навершия
    for (const sz of [7.05, 8.95]) { kit.box('metal', 0.03, 0.98, 0.03, -10.68, 0.51, sz, {}); kit.sphere('brass', 0.048, -10.68, 1.02, sz, { ws: 8, hs: 6 }); kit.sphere('metal', 0.04, -10.68, 0.045, sz, { ws: 6, hs: 4 }); }
    kit.box('metal', 0.035, 0.035, 1.94, -10.68, 0.985, 8.0, {});
    kit.box('metal', 0.04, 0.04, 1.94, -10.68, 0.13, 8.0, {});
    for (let i = 0; i < 8; i++) kit.box('metal', 0.012, 0.8, 0.012, -10.68, 0.55, 7.22 + i * 0.223, {});
    for (let i = 0; i < 3; i++) kit.box('metal', 0.018, 0.018, 1.86, -10.68, 0.34 + i * 0.24, 8.0, {});
    kit.torus('brass', 0.2, 0.016, -10.68, 0.98, 8.0, { ry: Math.PI / 2, arc: Math.PI, tubular: 12, radial: 4 });
    // Пламя: пять языков и большие ореолы-спрайты (без PointLight)
    registerFlame(-11.32, 0.32, 7.42, 1.9, 0.3, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(-11.26, 0.33, 7.72, 2.4, 1.7, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(-11.3, 0.34, 8.02, 2.7, 2.9, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(-11.25, 0.32, 8.35, 2.1, 4.1, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(-11.33, 0.3, 8.7, 1.8, 5.3, { fire: true, noGlow: true, strength: 1.0 });
    for (const g of [[-11.02, 0.68, 8.0, 3.1, 0.3], [-10.94, 0.34, 8.0, 1.9, 0.28], [-10.72, 1.3, 8.0, 2.4, 0.1]]) {
      const sprite = createGlow(mats, g[0], g[1], g[2], g[3], g[4], 'warm');
      group.add(sprite);
      fireGlows.push({ sprite, size: g[3], baseOpacity: g[4] });
    }
  }
  addCollider(colliders, -11.8, -10.66, 6.28, 9.72, 'dining-fireplace');
  // Поленница к северу от камина
  {
    kit.box('metal', 0.035, 0.5, 0.035, -11.12, 0.27, 5.47, {});
    kit.box('metal', 0.035, 0.5, 0.035, -11.12, 0.27, 6.23, {});
    kit.box('metal', 0.035, 0.035, 0.8, -11.12, 0.04, 5.85, {});
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const lr = 0.062 + ((r + c) % 2) * 0.008;
      kit.cyl(r === 1 && c === 1 ? 'wood' : 'woodDark', lr, lr * 0.94, 0.56, -11.43, 0.09 + r * 0.125, 5.56 + c * 0.27, { rz: Math.PI / 2, seg: 8, uv: [0.4, 0.2] });
      kit.cyl('woodLight', lr * 0.78, lr * 0.78, 0.016, -11.145, 0.09 + r * 0.125, 5.56 + c * 0.27, { rz: Math.PI / 2, seg: 8 });
    }
  }
  addCollider(colliders, -11.8, -11.08, 5.34, 6.3, 'dining-logs');
  // Ящик с вином к югу от камина
  {
    kit.box('woodDark', 0.56, 0.05, 0.68, -11.36, 0.03, 10.25, { uv: [0.3, 0.34] });
    kit.box('woodDark', 0.05, 0.3, 0.68, -11.64, 0.18, 10.25, { uv: [0.03, 0.3] });
    kit.box('woodDark', 0.05, 0.3, 0.68, -11.08, 0.18, 10.25, { uv: [0.03, 0.3] });
    kit.box('woodDark', 0.54, 0.3, 0.045, -11.36, 0.18, 9.92, { uv: [0.3, 0.15] });
    kit.box('woodDark', 0.54, 0.3, 0.045, -11.36, 0.18, 10.58, { uv: [0.3, 0.15] });
    for (const [bx, bz] of [[-11.5, 10.08], [-11.25, 10.1], [-11.47, 10.4], [-11.22, 10.44]]) addBottle(bx, 0.06, bz, 0.044, 0.23, (bx + bz) % 2 > 0.1 ? 'accentGreen' : 'accentRed');
    for (let i = 0; i < 5; i++) kit.box('accentGold', 0.45, 0.01, 0.02, -11.36, 0.08 + i * 0.01, 10.04 + i * 0.09, { ry: 0.2 * (i - 2) });
  }
  addCollider(colliders, -11.8, -10.94, 9.84, 10.64, 'dining-winecrate');
  // 5. БУФЕТ У ВОСТОЧНОЙ СТЕНЫ И МУЗЫКАЛЬНАЯ ШКАТУЛКА (z 7.4…8.9)
  {
    // Корпус буфета с ящиками и филёнчатыми дверцами
    kit.box('woodDark', 0.92, 0.9, 1.5, -3.14, 0.55, 8.15, { uv: [0.46, 0.75] });
    kit.box('woodDark', 1.0, 0.1, 1.6, -3.14, 0.05, 8.15, { uv: [0.5, 0.05] });
    kit.box('woodRed', 0.96, 0.04, 1.56, -3.14, 0.105, 8.15, {});
    kit.box('woodDark', 1.04, 0.07, 1.62, -3.14, 1.035, 8.15, { uv: [0.52, 0.81] });
    kit.box('woodRed', 0.05, 0.06, 1.62, -3.64, 1.035, 8.15, {});
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      kit.cyl('woodDark', 0.05, 0.065, 0.13, -3.14 + sx * 0.38, 0.07, 8.15 + sz * 0.68, { seg: 8 });
      kit.sphere('brass', 0.035, -3.14 + sx * 0.38, 0.04, 8.15 + sz * 0.68, { ws: 6, hs: 4 });
    }
    for (let i = 0; i < 3; i++) {
      const pz = 7.62 + i * 0.53;
      kit.box('woodRed', 0.028, 0.64, 0.46, -3.61, 0.56, pz, { uv: [0.25, 0.35] });
      kit.box('woodDark', 0.015, 0.5, 0.36, -3.628, 0.56, pz, {});
      kit.box('woodRed', 0.02, 0.12, 0.46, -3.61, 0.258, pz, {});
      kit.sphere('brass', 0.028, -3.645, 0.6, pz + 0.15, { ws: 7, hs: 5 });
      kit.sphere('brass', 0.028, -3.645, 0.6, pz - 0.15, { ws: 7, hs: 5 });
    }
    kit.box('woodRed', 0.028, 0.13, 1.46, -3.61, 0.82, 8.15, {});
    for (const pz of [7.78, 8.52]) { kit.torus('brass', 0.045, 0.01, -3.64, 0.82, pz, { ry: Math.PI / 2, tubular: 12, radial: 4 }); kit.sphere('brass', 0.024, -3.655, 0.83, pz, { ws: 6, hs: 4 }); }
    // Салфетка, стопка тарелок, супница, бутылка и подсвечник на столешнице
    kit.box('fabricCream', 0.6, 0.012, 0.52, -3.4, 1.076, 8.15, { uv: [0.5, 0.4] });
    for (let i = 0; i < 5; i++) kit.cyl('accentBone', 0.125 - (i % 2) * 0.008, 0.12, 0.012, -3.38, 1.082 + i * 0.014, 7.58, { seg: 14 });
    kit.torus('brass', 0.1, 0.006, -3.38, 1.158, 7.58, { rx: Math.PI / 2, tubular: 14, radial: 4 });
    kit.sphere('metal', 0.15, -3.04, 1.16, 8.72, { ws: 12, hs: 7, sy: 0.6 });
    kit.cyl('metal', 0.115, 0.095, 0.06, -3.04, 1.25, 8.72, { seg: 12 });
    kit.sphere('brass', 0.03, -3.04, 1.295, 8.72, { ws: 6, hs: 4 });
    kit.torus('brass', 0.04, 0.009, -3.04, 1.275, 8.86, { tubular: 10, radial: 4 });
    addBottle(-3.43, 1.07, 8.78, 0.04, 0.21, 'accentGreen');
    addCandlestick(-2.9, 1.07, 7.55, 2.2, { h: 0.16, r: 0.03, scale: 1.0, glowOpacity: 0.4 });
    // --- Музыкальная шкатулка (hotspot [-3.52, 1.30, 8.15]) ---
    const mx = MUSIC.x, mz = MUSIC.z;
    // Корпус: дно, стенки, передняя панель с инкрустацией
    kit.box('woodRed', 0.44, 0.045, 0.36, mx, 1.115, mz, {});
    kit.box('woodDark', 0.44, 0.13, 0.035, mx, 1.2, mz + 0.165, {});
    kit.box('woodDark', 0.44, 0.13, 0.035, mx, 1.2, mz - 0.165, {});
    kit.box('woodDark', 0.035, 0.13, 0.33, mx - 0.2, 1.2, mz, {});
    kit.box('woodDark', 0.035, 0.13, 0.33, mx + 0.2, 1.2, mz, {});
    kit.box('woodRed', 0.026, 0.12, 0.3, mx - 0.222, 1.2, mz, { uv: [0.25, 0.1] });
    kit.box('accentGold', 0.01, 0.085, 0.22, mx - 0.238, 1.2, mz, {});
    kit.torus('brass', 0.052, 0.01, mx - 0.244, 1.2, mz, { ry: Math.PI / 2, tubular: 14, radial: 4 });
    kit.cyl('brass', 0.044, 0.044, 0.012, mx - 0.246, 1.2, mz, { rz: Math.PI / 2, seg: 12 });
    kit.cyl('fabricRed', 0.03, 0.03, 0.008, mx - 0.252, 1.2, mz, { rz: Math.PI / 2, seg: 12 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.sphere('brass', 0.028, mx + sx * 0.17, 1.09, mz + sz * 0.13, { ws: 7, hs: 5, sy: 0.8 });
    // Валик с булавками, гребёнка и внутреннее дно
    kit.box('ink', 0.38, 0.012, 0.3, mx, 1.145, mz, {});
    { const g = new THREE.CylinderGeometry(0.024, 0.024, 0.26, 10, 1); g.rotateX(Math.PI / 2); drum = new THREE.Mesh(g, mats.brass || mats.metal); drum.position.set(mx, 1.225, mz); group.add(drum); }
    kit.box('brass', 0.17, 0.012, 0.02, mx - 0.06, 1.262, mz + 0.02, {});
    for (let i = 0; i < 9; i++) kit.box('metal', 0.008, 0.009, 0.024, mx - 0.135 + i * 0.017, 1.271, mz + 0.02, {});
    for (let i = 0; i < 6; i++) kit.sphere('brass', 0.008, mx - 0.1 + i * 0.04, 1.251, mz - 0.03, { ws: 5, hs: 4 });
    // Крышка (динамика): шарнир у восточной кромки, открывается на запад
    lidPivot = new THREE.Group();
    lidPivot.position.set(MUSIC.hingeX, 1.268, mz);
    const lkk = new BuildKit(mats);
    lkk.box('woodRed', 0.44, 0.032, 0.36, -0.22, 0.03, 0, { uv: [0.25, 0.18] });
    lkk.box('woodDark', 0.022, 0.05, 0.37, -0.452, 0.028, 0, {});
    for (const sz of [-1, 1]) lkk.box('brass', 0.44, 0.012, 0.014, -0.22, 0.05, sz * 0.17, {});
    lkk.box('accentGold', 0.3, 0.01, 0.014, -0.22, 0.052, 0, {});
    lkk.box('accentGold', 0.014, 0.01, 0.25, -0.22, 0.052, 0, {});
    lkk.cyl('brass', 0.055, 0.055, 0.012, -0.22, 0.053, 0, { seg: 14 });
    lkk.cyl('fabricRed', 0.032, 0.032, 0.01, -0.22, 0.06, 0, { seg: 12 });
    lkk.sphere('brass', 0.03, -0.452, 0.03, 0, { ws: 8, hs: 6 });
    const lid = lkk.flush().group;
    lidPivot.add(lid);
    lidPivot.rotation.z = 0;
    group.add(lidPivot);
    // Ручка-завод: ось вдоль X, вращается вокруг X
    crank = new THREE.Group();
    crank.position.set(mx - 0.24, 1.17, mz);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.08, 8), mats.brass || mats.metal); shaft.rotation.z = Math.PI / 2; shaft.position.x = -0.03; crank.add(shaft);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.02), mats.brass || mats.metal); arm.position.set(-0.07, 0.05, 0); crank.add(arm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), mats.woodDark || mats.wood); knob.position.set(-0.07, 0.11, 0); crank.add(knob);
    group.add(crank);
    // Нотки: маленькие объёмные «восьмые» + искорки-ореолы; пул фиксированного размера.
    const nk = new BuildKit(mats);
    nk.sphere('accentGold', 0.026, 0, 0, 0, { ws: 8, hs: 5, sx: 1.15, sy: 0.72, sz: 0.5, rz: -0.35 });
    nk.box('accentGold', 0.011, 0.125, 0.01, 0.026, 0.055, 0, { rz: -0.16 });
    nk.box('accentGold', 0.045, 0.018, 0.01, 0.05, 0.115, 0, { rz: -0.5 });
    const nproto = nk.flush().group;
    const noteGeo = nproto.children[0].geometry, noteMat = nproto.children[0].material;
    for (let i = 0; i < 11; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(noteGeo, noteMat));
      const sp = createGlow(mats, 0, 0, 0, 0.3, 0.32, 'warm'); g.add(sp);
      g.position.set(MUSIC.x, 1.4, MUSIC.z); g.visible = false; group.add(g);
      notes.push({ g, sp, delay: i * 0.52, life: 2.1 + (i % 3) * 0.28, dx: -0.5 - (i % 4) * 0.14, dz: ((i * 7) % 5 - 2) * 0.14, ph: i * 1.27, sc: 0.85 + (i % 3) * 0.22 });
    }
  }
  addCollider(colliders, -3.72, -2.6, 7.28, 9.02, 'dining-buffet');
  // 6. ШКАФ С ПОСУДОЙ У ЮЖНОЙ СТЕНЫ
  {
    const hx = -11.02, hz = 12.9;
    kit.box('woodDark', 1.46, 0.82, 0.5, hx, 0.5, hz, { uv: [0.73, 0.6] });
    kit.box('woodDark', 1.54, 0.1, 0.56, hx, 0.06, hz, { uv: [0.77, 0.05] });
    kit.box('woodRed', 1.56, 0.05, 0.58, hx, 0.9, hz, {});
    kit.box('woodDark', 1.56, 0.06, 0.58, hx, 0.945, hz, { uv: [0.78, 0.04] });
    for (let i = 0; i < 3; i++) {
      const dx = hx - 0.48 + i * 0.48;
      kit.box('woodRed', 0.4, 0.6, 0.025, dx, 0.5, hz - 0.26, { uv: [0.2, 0.3] });
      kit.box('woodDark', 0.32, 0.5, 0.012, dx, 0.5, hz - 0.276, {});
      kit.sphere('brass', 0.028, dx + 0.15, 0.55, hz - 0.288, { ws: 7, hs: 5 });
    }
    // Верхний шкаф: задник, стойки, полки, карниз
    kit.box('woodDark', 1.4, 1.62, 0.06, hx, 1.77, 13.1, { uv: [0.7, 0.8] });
    for (const sx of [-1, 1]) {
      kit.box('woodDark', 0.08, 1.62, 0.4, hx + sx * 0.68, 1.77, hz, { uv: [0.08, 0.8] });
      kit.box('woodRed', 0.03, 1.52, 0.03, hx + sx * 0.68, 1.77, hz - 0.21, {});
    }
    for (let k = 0; k < 4; k++) {
      const sy = 1.05 + k * 0.36;
      kit.box('woodDark', 1.3, 0.045, 0.36, hx, sy, hz, { uv: [0.65, 0.03] });
      kit.box('woodRed', 1.34, 0.02, 0.04, hx, sy + 0.02, hz - 0.2, {});
    }
    kit.box('woodDark', 1.5, 0.07, 0.5, hx, 2.6, hz, { uv: [0.75, 0.05] });
    kit.box('woodRed', 1.56, 0.035, 0.54, hx, 2.65, hz, {});
    kit.torus('woodRed', 0.34, 0.045, hx, 2.665, hz, { arc: Math.PI, tubular: 16, radial: 5 });
    kit.sphere('brass', 0.05, hx, 2.99, hz - 0.02, { ws: 8, hs: 6 });
    // Тарелки на ребре — рядами по полкам
    const rows = [
      [1.05, [[-11.56, 0.115], [-11.3, 0.102], [-11.02, 0.132], [-10.74, 0.108], [-10.49, 0.118]]],
      [1.41, [[-11.52, 0.128], [-11.22, 0.113], [-10.88, 0.108], [-10.55, 0.104]]],
      [1.77, [[-11.46, 0.113], [-11.05, 0.138], [-10.63, 0.118]]],
    ];
    for (const [sy, list] of rows) for (const [px, pr] of list) addUprightPlate(px, sy + 0.0225 + pr, pr, (px * 10 | 0) % 2 ? 'stoneLight' : 'accentBone');
    for (let i = 0; i < 3; i++) kit.cyl('accentBone', 0.085 - i * 0.012, 0.065 - i * 0.008, 0.03, -10.38, 1.815 + i * 0.034, 12.95, { seg: 12 });
    kit.sphere('stoneLight', 0.1, -11.5, 2.16, 12.97, { ws: 10, hs: 7, sy: 1.1 });
    kit.cyl('stoneLight', 0.055, 0.075, 0.12, -11.5, 2.29, 12.97, { seg: 10 });
    kit.cyl('stoneLight', 0.085, 0.055, 0.03, -11.5, 2.36, 12.97, { seg: 10 });
    kit.torus('woodRed', 0.075, 0.016, -11.42, 2.22, 12.97, { arc: Math.PI * 0.9, tubular: 10, radial: 4, ry: Math.PI / 2 });
    for (let i = 0; i < 4; i++) kit.sphere('accentBone', 0.037, -10.82 + i * 0.09, 2.17, 12.97, { ws: 7, hs: 5, sy: 0.85 });
    for (let i = 0; i < 4; i++) kit.cyl('metal', 0.03, 0.025, 0.08, -10.82 + i * 0.09, 2.215, 12.97, { seg: 8 });
    // Корзина с яблоками на полу перед шкафом не ставим: проход к мышиной норе свободен.
  }
  addCollider(colliders, -11.8, -10.2, 12.56, 13.2, 'dining-hutch');
  // 7. ГОБЕЛЕНЫ, БРА, ПЫЛИНКИ
  addTapestry('tapestryA', -11.79, 2.36, 4.55, 1.2, 2.0, Math.PI / 2, 0.4);
  addTapestry('tapestryB', -2.61, 2.38, 5.35, 1.18, 2.05, -Math.PI / 2, 1.7);
  addTapestry('tapestryA', -2.61, 2.38, 10.85, 1.18, 2.05, -Math.PI / 2, 3.1);
  addSconce(-11.125, 2.15, 7.02, Math.PI / 2, 1.2);
  addSconce(-11.125, 2.15, 8.98, Math.PI / 2, 3.6);
  // Пылинки: Points с фиксированным буфером; координаты меняются на месте.
  const DUST_N = 48;
  const dustBase = new Float32Array(DUST_N * 3);
  const dustPhase = new Float32Array(DUST_N * 2);
  const dustPos = new Float32Array(DUST_N * 3);
  for (let i = 0; i < DUST_N; i++) {
    dustBase[i * 3] = -11.3 + rng() * 8.2;
    dustBase[i * 3 + 1] = 0.45 + rng() * 3.0;
    dustBase[i * 3 + 2] = 3.8 + rng() * 9.0;
    dustPhase[i * 2] = rng() * TWO_PI;
    dustPhase[i * 2 + 1] = 0.22 + rng() * 0.5;
    dustPos[i * 3] = dustBase[i * 3];
    dustPos[i * 3 + 1] = dustBase[i * 3 + 1];
    dustPos[i * 3 + 2] = dustBase[i * 3 + 2];
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xe6d7b0, size: 0.028, sizeAttenuation: true, transparent: true, opacity: 0.4,
    depthWrite: false, blending: THREE.AdditiveBlending, map: (mats.glowWarm && mats.glowWarm.map) || null,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.name = 'dining-dust';
  dust.frustumCulled = false;
  group.add(dust);
  // Искры камина: пул фиксированного размера (без аллокаций в update).
  if (mats.ember) {
    const sparkGeo = new THREE.OctahedronGeometry(0.017, 0);
    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(sparkGeo, mats.ember);
      mesh.renderOrder = 4;
      group.add(mesh);
      const s = { mesh, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 };
      sparks.push(s);
    }
  }
  function respawnSpark(s, initial) {
    s.x = -11.33 + (sparkRng() - 0.5) * 0.54;
    s.y = 0.3 + sparkRng() * 0.2;
    s.z = 7.48 + sparkRng() * 1.12;
    s.vx = (sparkRng() - 0.5) * 0.16;
    s.vy = 0.3 + sparkRng() * 0.34 + fireBoost * 0.35;
    s.vz = (sparkRng() - 0.5) * 0.08;
    s.life = initial ? sparkRng() * 1.2 : 0.8 + sparkRng() * 1.1;
    s.maxLife = s.life + 0.001;
  }
  for (const s of sparks) { respawnSpark(s, true); s.mesh.position.set(s.x, s.y, s.z); s.mesh.visible = false; }
  // Сливаем всю статику по материалам; динамика уже лежит в group отдельными мешами.
  kit.flush(group);
  // API ВЗАИМОДЕЙСТВИЙ
  const api = {
    setCandleLit(lit) {
      const next = !!lit;
      if (next === candleLit) return candleLit;
      candleLit = next; if (candleEntry) candleEntry.lit = next;
      return candleLit;
    },
    playMusicBox() { musicPlaying = true; musicClock = 0; musicTimer = MUSIC_TIME; return true; },
    disturbPortrait() {
      eyeFlash = 1; fireBoost = Math.min(1.8, fireBoost + 1.0);
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.life = 0.3 + sparkRng() * 0.6;
        s.y = 0.36 + sparkRng() * 0.2;
        s.vy = 0.55 + sparkRng() * 0.5;
      }
      return true;
    },
  };
  // UPDATE: огонь, свечи, шкатулка, нотки, портрет, гобелены, пыль, искры
  function update(dt, time) {
    const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    const t = Number.isFinite(time) ? time : 0;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      if (f.fire) {
        flickerFlame(f.flame, null, t, f.strength + fireBoost, f.phase, f.lit);
        const k = 1 + fireBoost * 0.3;
        f.flame.scale.x *= k; f.flame.scale.z *= k; f.flame.scale.y *= 1 + fireBoost * 0.38;
        f.flame.position.y = f.baseY + Math.sin(t * 11.3 + f.phase) * 0.025 * (1 + fireBoost);
      } else flickerFlame(f.flame, f.glow, t, f.strength, f.phase, f.lit);
    }
    for (let i = 0; i < fireGlows.length; i++) {
      const g = fireGlows[i];
      g.sprite.material.opacity = g.baseOpacity * (0.84 + 0.16 * Math.sin(t * 7.3 + i * 1.9)) * (0.86 + 0.36 * fireBoost);
      const gk = 1 + fireBoost * 0.22 + 0.04 * Math.sin(t * 6.1 + i);
      g.sprite.scale.set(g.size * gk, g.size * gk, 1);
    }
    // Свеча памяти: мягкий ореол только когда зажжена
    if (candleHalo) {
      candleHalo.visible = candleLit;
      if (candleLit) {
        candleHalo.material.opacity = 0.2 * (0.86 + 0.14 * Math.sin(t * 6.3));
        const hk = 1 + 0.05 * Math.sin(t * 4.7);
        candleHalo.scale.set(1.9 * hk, 1.9 * hk, 1);
      }
    }
    // Огонь: затухание подброшенных углей, искры
    fireBoost = Math.max(0, fireBoost - step * 0.38);
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.life -= step;
      if (s.life <= 0) respawnSpark(s, false);
      s.x += s.vx * step; s.y += s.vy * step; s.z += s.vz * step; s.vy += 0.02 * step;
      s.mesh.position.set(s.x, s.y, s.z);
      const sk = clamp(s.life / s.maxLife, 0.15, 1);
      s.mesh.scale.setScalar(0.55 + sk * 0.85);
      s.mesh.rotation.y += step * 3.1;
      s.mesh.visible = s.y < 1.0;
    }
    // Портрет: глаза и блик вспыхивают, затем гаснут
    if (eyeFlash > 0.001 || eyeOn) {
      eyeOn = eyeFlash > 0.001;
      eyeFlash = Math.max(0, eyeFlash - step * 1.45);
      const p = Math.min(1, eyeFlash * 1.6);
      const fl = 0.78 + 0.22 * Math.sin(t * 41);
      for (let i = 0; i < eyeSprites.length; i++) {
        const sp = eyeSprites[i];
        sp.visible = eyeOn;
        if (eyeOn) {
          sp.material.opacity = 0.95 * p * fl;
          const ss = 0.16 + 0.06 * p;
          sp.scale.set(ss, ss, 1);
        }
      }
      if (glareSprite) {
        glareSprite.visible = eyeOn;
        if (eyeOn) {
          glareSprite.material.opacity = 0.26 * p * (0.8 + 0.2 * Math.sin(t * 23));
          const gs = 1.15 + 0.2 * p;
          glareSprite.scale.set(gs, gs, 1);
        }
      }
    }
    // Музыкальная шкатулка: таймер, крышка, валик, ручка, нотки
    if (musicPlaying) {
      musicClock += step;
      musicTimer -= step;
      if (musicTimer <= 0) { musicPlaying = false; musicTimer = 0; }
    }
    const lidTarget = musicPlaying ? 1 : 0;
    lidT = damp(lidT, lidTarget, musicPlaying ? 7.5 : 3.0, step);
    if (Math.abs(lidT - lidTarget) < 0.002) lidT = lidTarget;
    if (lidPivot) lidPivot.rotation.z = -LID_OPEN * lidT + (musicPlaying ? Math.sin(t * 15) * 0.01 * Math.sin(Math.PI * lidT) : 0);
    if (musicPlaying) { crankAngle += step * 6.4; drumAngle += step * 9.4; }
    if (crank) crank.rotation.x = crankAngle;
    if (drum) drum.rotation.z = drumAngle;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const tt = musicClock - n.delay;
      const on = musicPlaying && tt > 0 && tt < n.life;
      n.g.visible = on;
      if (!on) continue;
      const k = tt / n.life;
      const e = 1 - (1 - k) * (1 - k);
      const env = Math.sin(Math.PI * Math.min(1, k * 1.06));
      n.g.position.set(MUSIC.x - 0.08 + n.dx * e + Math.sin(t * 2.1 + n.ph) * 0.12, 1.38 + e * 1.32, MUSIC.z + n.dz * e + Math.cos(t * 1.7 + n.ph) * 0.1);
      const ns = n.sc * (0.45 + 0.75 * env);
      n.g.scale.set(ns, ns, ns);
      n.g.rotation.z = Math.sin(t * 3.1 + n.ph) * 0.3;
      if (n.sp.material) n.sp.material.opacity = 0.32 * env * (0.8 + 0.2 * Math.sin(t * 11 + n.ph));
    }
    // Гобелены: лёгкое покачивание полотна на карнизе
    for (let i = 0; i < tapestries.length; i++) {
      const tp = tapestries[i];
      tp.g.rotation.x = Math.sin(t * 0.9 + tp.phase) * tp.amp + Math.sin(t * 0.53 + tp.phase * 1.7) * tp.amp * 0.5;
      tp.g.rotation.z = Math.sin(t * 0.71 + tp.phase * 0.6) * 0.006;
    }
    // Пылинки: медленный дрейф по фиксированному буферу
    for (let i = 0; i < DUST_N; i++) {
      const ph = dustPhase[i * 2], sp = dustPhase[i * 2 + 1];
      dustPos[i * 3] = dustBase[i * 3] + Math.sin(t * sp + ph) * 0.2;
      dustPos[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(t * sp * 0.7 + ph * 2.3) * 0.22;
      dustPos[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(t * sp * 0.8 + ph * 1.4) * 0.18;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }
  return { group, colliders, hotspots, api, update };
}
