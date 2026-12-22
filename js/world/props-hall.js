// miniGhost · js/world/props-hall.js
// Реквизит Главной галереи: напольные часы с маятником, Полночный колокол на
// резной подставке, зеркало в раме, дорожный сундук, большой камин с огнём,
// ковровая дорожка, гобелены, доспехи и гербовые щиты, скамья, свечные бра.
// Статика сливается через BuildKit по материалам, динамика — отдельными мешами.
// PointLight не создаём: свет комнаты задаёт castle.js.
import * as THREE from 'three';
import {
  BuildKit, addCollider, makeRng, clamp, damp,
  createFlame, createGlow, flickerFlame,
} from './kit.js';

const ROOM = 'hall';
const CHEST_OPEN = 1.42; // угол подъёма крышки сундука, рад (стена z=3.15)

// Точки прицеливания строго из docs/CONTRACT.md.
// verb + label — разумный fallback: interaction.js строит подсказки по id.
const HOTSPOT_DEFS = [
  { id: 'hall-bell', verb: 'Позвонить в', label: 'Полночный колокол', point: [2.45, 1.18, -2.55] },
  { id: 'hall-clock', verb: 'Осмотреть', label: 'старинные часы', point: [-2.85, 1.65, -2.85] },
  { id: 'hall-mirror', verb: 'Заглянуть в', label: 'тусклое зеркало', point: [-10.50, 1.55, 1.65] },
  { id: 'hall-chest', verb: 'Открыть', label: 'дорожный сундук', point: [-9.25, 0.68, 2.42] },
  { id: 'hall-fireplace', verb: 'Пошевелить', label: 'угли в камине', point: [0.15, 0.72, 3.02] },
];

// Гербовой щит: плоская форма с острым низом, выдавленная на 4.5 см.
function makeShieldGeo(w, h) {
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, h * 0.42);
  shape.lineTo(w * 0.5, h * 0.42);
  shape.lineTo(w * 0.5, 0);
  shape.quadraticCurveTo(w * 0.5, -h * 0.34, 0, -h * 0.5);
  shape.quadraticCurveTo(-w * 0.5, -h * 0.34, -w * 0.5, 0);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: false, curveSegments: 5 });
}

export function buildHallProps(mats, textures) {
  mats = mats || {};
  void textures;
  const group = new THREE.Group();
  group.name = 'props-hall';
  const kit = new BuildKit(mats);
  const colliders = [];
  const hotspots = HOTSPOT_DEFS.map((h) => ({ ...h, room: ROOM, point: h.point.slice() }));
  const rng = makeRng(0x4a11);
  const flames = [];
  const fireGlows = [];

  // --- состояние анимаций (без аллокаций в update) ---
  let chestT = 0;
  let chestTarget = 0;
  let chestOpened = false;
  let clockKick = 0;
  let bellAmp = 0;
  let bellPhase = 0;
  let fireBoost = 0;
  let pendulum = null;
  let bellPivot = null;
  let clapperPivot = null;
  let chestLid = null;
  let chestGlow = null;
  let mirrorGlow = null;

  // Пламя свечи/факела. Для огня камина ореолы создаются отдельно (крупные).
  function registerFlame(x, y, z, scale, phase, opts = {}) {
    const flame = createFlame(mats, x, y, z, scale);
    const entry = {
      flame, glow: null, phase, lit: true, fire: !!opts.fire, baseY: y,
      strength: opts.strength ?? 0.85,
    };
    group.add(flame);
    if (!opts.noGlow) {
      const gs = (opts.glowSize ?? 0.9) * scale;
      const glow = createGlow(mats, x, y + 0.07 * scale, z, gs, opts.glowOpacity ?? 0.5, 'warm');
      group.add(glow);
      entry.glow = glow;
    }
    flames.push(entry);
    return entry;
  }

  // Восковая свеча: воск, потёки, фитиль. Возвращает высоту основания пламени.
  function addWax(x, baseY, z, h = 0.17, r = 0.032) {
    kit.cyl('candleWax', r * 0.9, r, h, x, baseY + h * 0.5, z, { seg: 8 });
    kit.cyl('candleWax', r * 0.72, r * 0.88, 0.018, x, baseY + h + 0.008, z, { seg: 8 });
    kit.box('ink', 0.006, 0.03, 0.006, x, baseY + h + 0.03, z, {});
    kit.sphere('candleWax', r * 0.36, x + r * 0.72, baseY + h - 0.035, z + r * 0.32, { ws: 5, hs: 4 });
    return baseY + h + 0.022;
  }

  // Латунный подсвечник с горящей свечой (декор).
  function addCandlestick(x, y, z, phase, opts = {}) {
    const h = opts.h ?? 0.17;
    const r = opts.r ?? 0.032;
    kit.cyl('brass', 0.085, 0.105, 0.022, x, y + 0.011, z, { seg: 10 });
    kit.cyl('brass', 0.03, 0.022, 0.07, x, y + 0.06, z, { seg: 8 });
    kit.sphere('brass', 0.04, x, y + 0.095, z, { ws: 8, hs: 5, sy: 0.55 });
    kit.cyl('brass', 0.07, 0.032, 0.035, x, y + 0.125, z, { seg: 10 });
    kit.torus('brass', 0.055, 0.011, x, y + 0.036, z, { rx: Math.PI / 2, tubular: 10, radial: 5 });
    const top = addWax(x, y + 0.142, z, h, r);
    return registerFlame(x, top, z, opts.scale ?? 1.08, phase, { strength: 0.85 });
  }

  // Настенное бра: железный кронштейн, латунная чашечка, свеча, огонь.
  function addSconce(x, y, z, ry, phase) {
    const sk = new BuildKit(mats);
    sk.box('woodDark', 0.16, 0.36, 0.04, 0, 0, 0.02, { uv: [0.2, 0.2] });
    sk.box('brass', 0.12, 0.055, 0.05, 0, 0.13, 0.05, {});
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
    registerFlame(x + Math.sin(ry) * 0.26, y + 0.31, z + Math.cos(ry) * 0.26, 1.02, phase,
      { strength: 0.8, glowOpacity: 0.42, glowSize: 0.85 });
  }

  // Гобелен: полотно, резной карниз с фигурными наконечниками, бахрома.
  function addTapestry(key, x, y, z, w, h, ry) {
    kit.plane(key, w, h, x, y, z, { ry });
    const nx = Math.sin(ry), nz = Math.cos(ry);
    const tx = Math.cos(ry), tz = -Math.sin(ry);
    const rodY = y + h * 0.5 + 0.07;
    kit.cyl('woodDark', 0.028, 0.028, w + 0.26, x + nx * 0.06, rodY, z + nz * 0.06,
      { rz: Math.PI / 2, ry, seg: 7 });
    for (const s of [-1, 1]) {
      const px = x + tx * s * (w * 0.5 + 0.14) + nx * 0.06;
      const pz = z + tz * s * (w * 0.5 + 0.14) + nz * 0.06;
      kit.sphere('brass', 0.05, px, rodY, pz, { ws: 7, hs: 5 });
      kit.box('metal', 0.035, 0.14, 0.03, x + tx * s * (w * 0.5 + 0.03) + nx * 0.03,
        rodY - 0.12, z + tz * s * (w * 0.5 + 0.03) + nz * 0.03, { ry });
    }
    for (let i = 0; i < 7; i++) {
      const off = (i / 6 - 0.5) * (w - 0.08);
      kit.box('accentGold', 0.028, 0.075 + (i % 2) * 0.018, 0.018,
        x + tx * off + nx * 0.03, y - h * 0.5 - 0.035, z + tz * off + nz * 0.03, { ry });
    }
    kit.box('accentGold', w * 0.94, 0.025, 0.02, x + nx * 0.02, y + h * 0.5 - 0.03, z + nz * 0.02, { ry });
    kit.box('accentGold', w * 0.94, 0.025, 0.02, x + nx * 0.02, y - h * 0.5 + 0.03, z + nz * 0.02, { ry });
  }

  // Гербовой щит на стене. ry = 0 — на северной стене, Math.PI — на южной.
  function addShield(x, y, z, ry, w, h, faceKey, emblem, crown = false) {
    const sk = new BuildKit(mats);
    sk.addGeo('accentGold', makeShieldGeo(w + 0.075, h + 0.075), { z: -0.008, uv: [3, 3] });
    sk.addGeo(faceKey, makeShieldGeo(w, h), { z: 0.035, uv: [3, 3] });
    sk.sphere('accentGold', 0.055, 0, 0, 0.095, { ws: 8, hs: 6, sz: 0.65 });
    if (emblem === 'cross') {
      sk.box('accentGold', 0.065, h * 0.56, 0.018, 0, 0.02, 0.085, {});
      sk.box('accentGold', w * 0.52, 0.06, 0.018, 0, h * 0.14, 0.085, {});
    } else if (emblem === 'chevron') {
      sk.box('accentGold', 0.075, h * 0.5, 0.018, -w * 0.16, -0.04, 0.085, { rz: -0.55 });
      sk.box('accentGold', 0.075, h * 0.5, 0.018, w * 0.16, -0.04, 0.085, { rz: 0.55 });
      sk.box('accentGold', w * 0.4, 0.055, 0.018, 0, h * 0.25, 0.085, {});
    } else if (emblem === 'bars') {
      for (let i = 0; i < 3; i++) sk.box('accentGold', w * 0.5, 0.05, 0.018, 0, 0.12 - i * 0.12, 0.085, {});
    }
    if (crown) {
      sk.box('accentGold', 0.36, 0.055, 0.04, 0, h * 0.42 + 0.11, 0.055, {});
      for (let i = -1; i <= 1; i++) sk.cone('accentGold', 0.04, 0.12, i * 0.115, h * 0.42 + 0.185, 0.055, { seg: 5 });
      sk.sphere('accentRed', 0.028, 0, h * 0.42 + 0.255, 0.06, { ws: 6, hs: 4 });
    }
    sk.box('metal', 0.045, 0.12, 0.06, 0, h * 0.42 + 0.03, 0.015, {});
    const part = sk.flush().group;
    part.position.set(x, y, z);
    part.rotation.y = ry;
    group.add(part);
  }

  // Доспех на деревянном постаменте. variant 0 — с алебардой, 1 — с мечом.
  function addArmor(cx, cz, variant) {
    kit.box('woodDark', 0.64, 0.09, 0.54, cx, 0.045, cz, { uv: [0.5, 0.2] });
    kit.box('woodRed', 0.56, 0.035, 0.46, cx, 0.105, cz, {});
    kit.box('metal', 0.12, 0.03, 0.04, cx - 0.24, 0.108, cz + 0.23, {});
    kit.box('metal', 0.12, 0.03, 0.04, cx + 0.24, 0.108, cz + 0.23, {});
    kit.box('woodDark', 0.075, 0.74, 0.075, cx, 0.48, cz - 0.17, {});
    kit.box('woodDark', 0.36, 0.05, 0.1, cx, 0.16, cz - 0.17, {});
    for (const s of [-1, 1]) {
      const lx = cx + s * 0.13;
      kit.box('metal', 0.14, 0.075, 0.25, lx, 0.17, cz + 0.055, {});
      kit.box('metal', 0.13, 0.05, 0.08, lx, 0.205, cz + 0.15, { rz: -0.3 });
      kit.cyl('metal', 0.06, 0.075, 0.36, lx, 0.42, cz + 0.02, { seg: 9 });
      kit.cyl('accentGold', 0.073, 0.073, 0.022, lx, 0.27, cz + 0.02, { seg: 9 });
      kit.sphere('metal', 0.078, lx, 0.64, cz + 0.035, { ws: 8, hs: 6, sz: 0.95 });
      kit.sphere('accentGold', 0.03, lx, 0.64, cz + 0.105, { ws: 6, hs: 4 });
      kit.cyl('metal', 0.096, 0.08, 0.3, lx + s * 0.012, 0.82, cz + 0.01, { seg: 9 });
      kit.box('metal', 0.115, 0.24, 0.028, lx + s * 0.03, 0.81, cz + 0.085, { rz: s * 0.09 });
    }
    kit.cyl('metal', 0.185, 0.255, 0.2, cx, 1.03, cz, { seg: 10 });
    kit.torus('brass', 0.195, 0.022, cx, 1.13, cz, { rx: Math.PI / 2, tubular: 12, radial: 5 });
    kit.box('brass', 0.12, 0.1, 0.03, cx, 1.12, cz + 0.19, {});
    kit.sphere('metal', 0.27, cx, 1.32, cz, { ws: 12, hs: 8, sx: 0.95, sy: 1.06, sz: 0.68 });
    kit.box('metal', 0.05, 0.3, 0.03, cx, 1.33, cz + 0.185, {});
    kit.box('accentGold', 0.17, 0.045, 0.022, cx, 1.4, cz + 0.186, {});
    kit.box('accentGold', 0.05, 0.16, 0.022, cx, 1.37, cz + 0.186, {});
    kit.torus('metal', 0.19, 0.02, cx, 1.2, cz, { rx: Math.PI / 2, tubular: 12, radial: 5 });
    kit.cyl('metal', 0.1, 0.15, 0.12, cx, 1.58, cz, { seg: 10 });
    kit.torus('accentGold', 0.1, 0.018, cx, 1.645, cz, { rx: Math.PI / 2, tubular: 10, radial: 5 });
    for (const s of [-1, 1]) {
      kit.sphere('metal', 0.15, cx + s * 0.31, 1.49, cz, { ws: 9, hs: 7, sx: 1.05, sy: 0.82, sz: 1.05 });
      kit.torus('accentGold', 0.135, 0.016, cx + s * 0.31, 1.455, cz, { rx: Math.PI / 2, tubular: 10, radial: 5 });
      kit.cyl('metal', 0.06, 0.075, 0.3, cx + s * 0.35, 1.3, cz + 0.02, { rz: s * 0.12, seg: 8 });
      kit.sphere('metal', 0.07, cx + s * 0.37, 1.12, cz + 0.035, { ws: 7, hs: 5 });
      kit.cyl('metal', 0.055, 0.062, 0.28, cx + s * 0.38, 0.97, cz + 0.075, { rx: 0.2, seg: 8 });
      kit.box('metal', 0.1, 0.11, 0.13, cx + s * 0.39, 0.8, cz + 0.13, {});
      kit.box('ink', 0.105, 0.012, 0.02, cx + s * 0.39, 0.77, cz + 0.2, {});
    }
    kit.sphere('metal', 0.16, cx, 1.79, cz + 0.01, { ws: 10, hs: 8, sy: 1.12, sz: 1.06 });
    kit.box('ink', 0.2, 0.03, 0.03, cx, 1.8, cz + 0.155, {});
    kit.box('metal', 0.045, 0.21, 0.04, cx, 1.76, cz + 0.155, {});
    kit.box('metal', 0.035, 0.24, 0.3, cx, 1.93, cz - 0.01, {});
    kit.cone('fabricRed', 0.07, 0.26, cx, 2.08, cz - 0.07, { rz: 0.32, seg: 6 });
    if (variant === 0) {
      kit.cyl('woodDark', 0.019, 0.024, 2.26, cx + 0.46, 1.27, cz + 0.12, { seg: 6 });
      kit.cyl('brass', 0.028, 0.028, 0.07, cx + 0.46, 2.13, cz + 0.12, { seg: 7 });
      kit.box('metal', 0.2, 0.26, 0.028, cx + 0.56, 2.19, cz + 0.12, {});
      kit.box('metal', 0.13, 0.1, 0.028, cx + 0.49, 2.28, cz + 0.12, { rz: 0.5 });
      kit.cone('metal', 0.032, 0.22, cx + 0.46, 2.5, cz + 0.12, { seg: 5 });
      kit.sphere('brass', 0.036, cx + 0.46, 0.16, cz + 0.12, { ws: 6, hs: 4 });
    } else {
      kit.box('woodDark', 0.06, 0.84, 0.035, cx - 0.31, 0.66, cz + 0.14, { rz: 0.24 });
      kit.box('metal', 0.065, 0.08, 0.04, cx - 0.34, 1.04, cz + 0.14, { rz: 0.24 });
      kit.box('brass', 0.19, 0.035, 0.045, cx - 0.24, 1.12, cz + 0.14, { rz: 0.24 });
      kit.cyl('woodRed', 0.024, 0.024, 0.14, cx - 0.2, 1.19, cz + 0.14, { rz: 0.24, seg: 6 });
      kit.sphere('accentGold', 0.036, cx - 0.17, 1.26, cz + 0.14, { ws: 6, hs: 4 });
    }
  }

  // =========================================================================
  // 1. КОВРОВАЯ ДОРОЖКА И ПРИКАМЕННЫЙ КОВЁР
  // =========================================================================
  kit.plane('rugRunner', 2.2, 18.4, 0.3, 0.014, 0.15, { rx: -Math.PI / 2, rz: Math.PI / 2, uv: [1, 4] });
  kit.plane('rugGreen', 2.6, 1.15, 0.15, 0.013, 2.0, { rx: -Math.PI / 2 });
  // Тонкая золотая кайма по краям дорожки (два узких канта).
  kit.plane('accentGold', 0.035, 18.2, -0.76, 0.0155, 0.15, { rx: -Math.PI / 2, rz: Math.PI / 2 });
  kit.plane('accentGold', 0.035, 18.2, 1.36, 0.0155, 0.15, { rx: -Math.PI / 2, rz: Math.PI / 2 });

  // =========================================================================
  // 2. НАПОЛЬНЫЕ ЧАСЫ У СЕВЕРНОЙ СТЕНЫ (x -3.4..-2.3)
  // =========================================================================
  {
    const cx = -2.85;
    // Постамент
    kit.box('woodDark', 0.88, 0.2, 0.56, cx, 0.1, -2.85, { uv: [0.5, 0.15] });
    kit.box('woodRed', 0.92, 0.055, 0.6, cx, 0.225, -2.85, {});
    for (const sx of [-1, 1]) {
      kit.box('woodDark', 0.14, 0.07, 0.12, cx + sx * 0.32, 0.035, -2.67, {});
      kit.sphere('brass', 0.045, cx + sx * 0.38, 0.27, -2.56, { ws: 7, hs: 5 });
    }
    // Нижний корпус — открытая ниша: видны маятник и гири
    kit.box('woodDark', 0.8, 1.1, 0.06, cx, 0.8, -3.08, { uv: [0.4, 0.55] });
    kit.box('woodDark', 0.08, 1.1, 0.4, cx - 0.36, 0.8, -2.88, { uv: [0.1, 0.55] });
    kit.box('woodDark', 0.08, 1.1, 0.4, cx + 0.36, 0.8, -2.88, { uv: [0.1, 0.55] });
    kit.box('woodDark', 0.8, 0.1, 0.44, cx, 1.31, -2.87, {});
    kit.box('woodDark', 0.8, 0.14, 0.44, cx, 0.3, -2.87, {});
    kit.plane('ink', 0.66, 0.98, cx, 0.8, -3.045, { ry: Math.PI });
    kit.box('woodRed', 0.075, 1.02, 0.06, cx - 0.32, 0.8, -2.64, {});
    kit.box('woodRed', 0.075, 1.02, 0.06, cx + 0.32, 0.8, -2.64, {});
    kit.box('brass', 0.1, 0.14, 0.02, cx - 0.32, 0.6, -2.605, {});
    kit.box('brass', 0.1, 0.14, 0.02, cx - 0.32, 1.05, -2.605, {});
    kit.box('brass', 0.035, 0.09, 0.025, cx + 0.275, 0.8, -2.605, {});
    // Гири (статичные) в глубине ниши
    kit.cyl('brass', 0.036, 0.045, 0.42, cx - 0.17, 0.7, -2.99, { seg: 8 });
    kit.cyl('brass', 0.036, 0.045, 0.34, cx + 0.17, 0.78, -2.99, { seg: 8 });
    kit.cyl('metal', 0.008, 0.008, 0.38, cx - 0.17, 1.1, -2.99, { seg: 5 });
    kit.cyl('metal', 0.008, 0.008, 0.34, cx + 0.17, 1.14, -2.99, { seg: 5 });
    // Шейка с резной накладкой
    kit.box('woodDark', 0.56, 0.72, 0.36, cx, 1.72, -2.87, { uv: [0.3, 0.4] });
    kit.box('woodRed', 0.4, 0.48, 0.035, cx, 1.7, -2.685, {});
    kit.torus('brass', 0.09, 0.018, cx, 1.72, -2.66, { tubular: 12, radial: 5 });
    kit.sphere('brass', 0.045, cx, 1.72, -2.65, { ws: 7, hs: 5 });
    // Голова с циферблатом
    kit.box('woodDark', 0.84, 0.64, 0.5, cx, 2.35, -2.87, { uv: [0.4, 0.35] });
    kit.box('woodRed', 0.1, 0.6, 0.07, cx - 0.38, 2.35, -2.63, {});
    kit.box('woodRed', 0.1, 0.6, 0.07, cx + 0.38, 2.35, -2.63, {});
    kit.box('woodDark', 0.94, 0.075, 0.58, cx, 2.68, -2.85, { uv: [0.5, 0.1] });
    kit.box('woodRed', 1.0, 0.045, 0.62, cx, 2.735, -2.85, {});
    kit.cyl('woodDark', 0.16, 0.24, 0.14, cx, 2.83, -2.87, { seg: 10 });
    kit.sphere('brass', 0.065, cx, 2.94, -2.87, { ws: 8, hs: 6 });
    kit.cone('brass', 0.03, 0.13, cx, 3.03, -2.87, { seg: 6 });
    kit.sphere('brass', 0.05, cx - 0.43, 2.77, -2.83, { ws: 7, hs: 5 });
    kit.sphere('brass', 0.05, cx + 0.43, 2.77, -2.83, { ws: 7, hs: 5 });
    // Циферблат со стрелками на 23:59 и латунный обод
    kit.plane('clockFace', 0.56, 0.56, cx, 2.34, -2.602, {});
    kit.torus('brass', 0.3, 0.036, cx, 2.34, -2.59, { tubular: 18, radial: 6 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      kit.sphere('brass', 0.032, cx + sx * 0.29, 2.34 + sy * 0.29, -2.6, { ws: 6, hs: 4 });
    }
    kit.box('brass', 0.2, 0.045, 0.03, cx, 2.02, -2.65, {});
    // Маятник (динамика): подвес внутри ниши, качается вокруг оси Z
    const pk = new BuildKit(mats);
    pk.box('brass', 0.024, 0.8, 0.02, 0, -0.4, 0, {});
    pk.cyl('brass', 0.09, 0.09, 0.03, 0, -0.82, 0.0, { rx: Math.PI / 2, seg: 14 });
    pk.cyl('accentGold', 0.032, 0.032, 0.036, 0, -0.82, 0.012, { rx: Math.PI / 2, seg: 8 });
    pk.sphere('brass', 0.028, 0, 0, 0, { ws: 7, hs: 5 });
    pendulum = pk.flush().group;
    pendulum.position.set(cx, 1.27, -2.86);
    group.add(pendulum);
    addCollider(colliders, -3.4, -2.3, -3.15, -2.57, 'hall-clock');
  }
  // =========================================================================
  // 3. ПОЛНОЧНЫЙ КОЛОКОЛ НА РЕЗНОЙ ПОДСТАВКЕ (x 2.0..2.9)
  // =========================================================================
  {
    const cx = 2.45;
    kit.box('woodDark', 0.98, 0.13, 0.64, cx, 0.065, -2.74, { uv: [0.5, 0.1] });
    kit.box('woodRed', 0.88, 0.07, 0.56, cx, 0.16, -2.74, {});
    for (const sx of [-1, 1]) {
      kit.box('woodDark', 0.18, 0.08, 0.18, cx + sx * 0.34, 0.04, -2.7, {});
      kit.box('brass', 0.22, 0.025, 0.05, cx + sx * 0.34, 0.085, -2.41, {});
    }
    // Резные стойки с перехватами
    for (const sx of [-1, 1]) {
      const px = cx + sx * 0.39;
      kit.box('woodDark', 0.17, 0.18, 0.18, px, 0.28, -2.75, {});
      kit.cyl('woodDark', 0.06, 0.08, 1.48, px, 1.1, -2.75, { seg: 8 });
      kit.torus('woodRed', 0.08, 0.028, px, 0.45, -2.75, { rx: Math.PI / 2, tubular: 10, radial: 5 });
      kit.torus('woodRed', 0.075, 0.026, px, 1.05, -2.75, { rx: Math.PI / 2, tubular: 10, radial: 5 });
      kit.torus('brass', 0.085, 0.018, px, 1.55, -2.75, { rx: Math.PI / 2, tubular: 10, radial: 5 });
      kit.box('woodDark', 0.18, 0.14, 0.2, px, 1.88, -2.75, {});
      kit.sphere('brass', 0.055, px, 1.98, -2.75, { ws: 8, hs: 6 });
      kit.cone('woodRed', 0.06, 0.2, px, 2.09, -2.75, { seg: 6 });
      kit.sphere('accentGold', 0.035, px, 2.2, -2.75, { ws: 6, hs: 4 });
      kit.crystal('accentGold', 0.035, 0.11, px, 1.3, -2.67, { sz: 0.35 });
    }
    // Верхняя перекладина и арочный резной гребень
    kit.box('woodDark', 1.02, 0.15, 0.24, cx, 2.04, -2.75, { uv: [0.5, 0.1] });
    kit.box('woodRed', 1.08, 0.055, 0.28, cx, 2.13, -2.75, {});
    kit.torus('woodRed', 0.29, 0.05, cx, 2.13, -2.75, { arc: Math.PI, tubular: 14, radial: 5 });
    kit.sphere('brass', 0.055, cx, 2.48, -2.75, { ws: 8, hs: 6 });
    kit.cone('brass', 0.03, 0.13, cx, 2.56, -2.75, { seg: 6 });
    kit.box('metal', 0.05, 0.16, 0.05, cx, 1.95, -2.73, {});
    kit.torus('metal', 0.045, 0.013, cx, 1.86, -2.73, { tubular: 10, radial: 5 });
    // Колокол (динамика): бронзовое тело, обод, орнамент, язык
    const bk = new BuildKit(mats);
    bk.cyl('brass', 0.12, 0.29, 0.52, 0, -0.56, 0, { seg: 16, open: true });
    bk.sphere('brass', 0.12, 0, -0.3, 0, { ws: 12, hs: 6, sy: 0.55 });
    bk.torus('accentGold', 0.29, 0.034, 0, -0.82, 0, { rx: Math.PI / 2, tubular: 18, radial: 5 });
    bk.torus('accentGold', 0.205, 0.02, 0, -0.43, 0, { rx: Math.PI / 2, tubular: 16, radial: 4 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      bk.sphere('accentGold', 0.022, Math.cos(a) * 0.215, -0.56, Math.sin(a) * 0.215, { ws: 5, hs: 4 });
    }
    bk.cyl('metal', 0.022, 0.022, 0.26, 0, -0.16, 0, { seg: 6 });
    bk.torus('brass', 0.05, 0.016, 0, -0.26, 0, { tubular: 10, radial: 4 });
    bk.cyl('brass', 0.035, 0.035, 0.04, 0, -0.3, 0, { seg: 8 });
    bellPivot = bk.flush().group;
    bellPivot.position.set(cx, 2.0, -2.71);
    group.add(bellPivot);
    const ck = new BuildKit(mats);
    ck.cyl('metal', 0.012, 0.012, 0.64, 0, -0.32, 0, { seg: 5 });
    ck.sphere('metal', 0.058, 0, -0.66, 0, { ws: 8, hs: 6 });
    ck.sphere('brass', 0.028, 0, -0.71, 0, { ws: 6, hs: 4 });
    clapperPivot = ck.flush().group;
    clapperPivot.position.set(cx, 2.0, -2.71);
    group.add(clapperPivot);
    addCollider(colliders, 1.98, 2.92, -3.15, -2.33, 'hall-bell');
  }
  // =========================================================================
  // 4. ЗЕРКАЛО В РАМЕ НА УЗКОЙ КОНСОЛИ У ЗАПАДНОЙ СТЕНЫ (z ~ 1.74; hotspot 1.65)
  // =========================================================================
  {
    const cx = -10.78, cz = 1.74;
    // Узкая тумба-консоль (глубина 0.17, не задевает портал врат)
    kit.box('woodDark', 0.16, 0.92, 0.66, cx + 0.01, 0.52, cz, { uv: [0.15, 0.5] });
    kit.box('woodRed', 0.03, 0.68, 0.26, cx + 0.085, 0.5, cz - 0.16, {});
    kit.box('woodRed', 0.03, 0.68, 0.26, cx + 0.085, 0.5, cz + 0.16, {});
    kit.sphere('brass', 0.03, cx + 0.11, 0.52, cz - 0.055, { ws: 7, hs: 5 });
    kit.sphere('brass', 0.03, cx + 0.11, 0.52, cz + 0.055, { ws: 7, hs: 5 });
    kit.box('woodDark', 0.17, 0.07, 0.74, cx + 0.005, 1.0, cz, { uv: [0.2, 0.2] });
    kit.box('woodRed', 0.18, 0.035, 0.78, cx + 0.005, 1.04, cz, {});
    for (const sz of [-1, 1]) {
      kit.box('woodDark', 0.1, 0.08, 0.14, cx + 0.03, 0.04, cz + sz * 0.26, {});
      kit.sphere('brass', 0.04, cx - 0.04, 0.28, cz + sz * 0.26, { ws: 7, hs: 5 });
    }
    // Узкая рама, приподнятая над столешницей: на консоли остаётся место свечам
    kit.box('woodDark', 0.1, 1.2, 0.66, cx, 1.9, cz, { uv: [0.2, 0.6] });
    kit.box('woodRed', 0.08, 0.13, 0.72, cx + 0.045, 2.48, cz, {});
    kit.box('woodRed', 0.08, 0.13, 0.72, cx + 0.045, 1.34, cz, {});
    kit.box('woodRed', 0.08, 1.2, 0.11, cx + 0.045, 1.9, cz - 0.305, {});
    kit.box('woodRed', 0.08, 1.2, 0.11, cx + 0.045, 1.9, cz + 0.305, {});
    kit.box('accentGold', 0.02, 1.0, 0.035, cx + 0.095, 1.86, cz - 0.235, {});
    kit.box('accentGold', 0.02, 1.0, 0.035, cx + 0.095, 1.86, cz + 0.235, {});
    kit.box('accentGold', 0.02, 0.035, 0.48, cx + 0.095, 2.365, cz, {});
    kit.box('accentGold', 0.02, 0.035, 0.48, cx + 0.095, 1.355, cz, {});
    // Зеркальное полотно (Basic-материал, читается как холодный блик)
    kit.plane('mirror', 0.44, 0.94, cx + 0.075, 1.86, cz, { ry: Math.PI / 2 });
    // Резной гребень и навершия
    kit.torus('woodRed', 0.24, 0.045, cx + 0.02, 2.52, cz, { arc: Math.PI, tubular: 12, radial: 5, ry: Math.PI / 2 });
    kit.sphere('brass', 0.06, cx, 2.79, cz, { ws: 8, hs: 6 });
    kit.cone('brass', 0.03, 0.12, cx, 2.88, cz, { seg: 6 });
    for (const sz of [-1, 1]) {
      kit.sphere('brass', 0.048, cx + 0.02, 2.55, cz + sz * 0.32, { ws: 7, hs: 5 });
      kit.crystal('accentGold', 0.035, 0.1, cx + 0.1, 1.86, cz + sz * 0.27, { sz: 0.4 });
    }
    // Две свечи на консоли перед зеркалом
    addCandlestick(cx + 0.02, 1.055, cz - 0.22, 0.4, { h: 0.13, r: 0.027, scale: 0.95 });
    addCandlestick(cx + 0.02, 1.055, cz + 0.22, 2.6, { h: 0.13, r: 0.027, scale: 0.95 });
    // Шкатулка с украшениями на консоли
    kit.box('woodRed', 0.14, 0.09, 0.2, cx + 0.03, 1.1, cz - 0.01, {});
    kit.box('brass', 0.15, 0.018, 0.21, cx + 0.03, 1.15, cz - 0.01, {});
    kit.box('accentGold', 0.02, 0.05, 0.04, cx + 0.1, 1.1, cz - 0.01, {});
    // Холодный блик зеркала (спрайт, не PointLight)
    mirrorGlow = createGlow(mats, cx + 0.16, 1.86, cz, 1.15, 0.12, 'cold');
    group.add(mirrorGlow);
    addCollider(colliders, -10.85, -10.66, 1.4, 2.08, 'hall-mirror');
  }
  // =========================================================================
  // 5. ДОРОЖНЫЙ СУНДУК С ОТКРЫВАЮЩЕЙСЯ КРЫШКОЙ (x -9.94..-8.94, z 2.05..2.67)
  // =========================================================================
  {
    const cx = -9.44, cz = 2.36;
    // Корпус
    kit.box('woodDark', 1.0, 0.46, 0.62, cx, 0.27, cz, { uv: [0.5, 0.3] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      kit.box('woodDark', 0.14, 0.07, 0.14, cx + sx * 0.39, 0.035, cz + sz * 0.23, {});
      kit.box('brass', 0.09, 0.09, 0.09, cx + sx * 0.45, 0.11, cz + sz * 0.26, {});
    }
    kit.box('woodRed', 0.8, 0.27, 0.03, cx, 0.27, cz - 0.315, {});
    kit.box('woodRed', 0.8, 0.27, 0.03, cx, 0.27, cz + 0.315, {});
    // Металлические полосы и заклёпки
    for (const sx of [-1, 1]) {
      kit.box('metal', 0.065, 0.46, 0.025, cx + sx * 0.29, 0.27, cz - 0.322, {});
      kit.box('metal', 0.065, 0.46, 0.025, cx + sx * 0.29, 0.27, cz + 0.322, {});
      for (let i = 0; i < 4; i++) {
        kit.sphere('brass', 0.022, cx + sx * 0.29, 0.1 + i * 0.11, cz - 0.338, { ws: 5, hs: 4 });
        kit.sphere('brass', 0.022, cx + sx * 0.29, 0.1 + i * 0.11, cz + 0.338, { ws: 5, hs: 4 });
      }
      kit.torus('brass', 0.055, 0.014, cx + sx * 0.51, 0.32, cz, { ry: Math.PI / 2, tubular: 10, radial: 4 });
    }
    // Замок на передней стенке (смотрит на север, к залу)
    kit.box('brass', 0.17, 0.19, 0.035, cx, 0.4, cz - 0.33, {});
    kit.box('ink', 0.028, 0.06, 0.015, cx, 0.39, cz - 0.35, {});
    kit.sphere('brass', 0.025, cx, 0.43, cz - 0.352, { ws: 6, hs: 4 });
    // Внутренность: тёмное дно, устав, свиток, печать
    kit.plane('ink', 0.88, 0.54, cx, 0.503, cz, { rx: -Math.PI / 2 });
    kit.plane('paper', 0.4, 0.28, cx + 0.07, 0.508, cz + 0.04, { rx: -Math.PI / 2, rz: 0.1 });
    for (let i = 0; i < 5; i++) {
      kit.box('ink', 0.27 - (i === 4 ? 0.1 : 0), 0.006, 0.012, cx + 0.07, 0.513, cz - 0.08 + i * 0.045, { rz: 0.1 });
    }
    kit.cyl('accentRed', 0.034, 0.034, 0.012, cx + 0.2, 0.514, cz + 0.14, { seg: 9 });
    kit.cyl('paper', 0.026, 0.026, 0.28, cx - 0.3, 0.535, cz - 0.05, { rx: Math.PI / 2, seg: 8 });
    kit.cyl('fabricRed', 0.029, 0.029, 0.045, cx - 0.3, 0.535, cz - 0.02, { rx: Math.PI / 2, seg: 8 });
    kit.box('booksOld', 0.2, 0.04, 0.15, cx - 0.15, 0.53, cz + 0.17, { ry: 0.25 });
    // Крышка (динамика): поворот вокруг задней кромки
    const lk = new BuildKit(mats);
    lk.box('woodDark', 1.02, 0.08, 0.66, 0, 0.045, -0.33, { uv: [0.5, 0.3] });
    lk.cyl('woodDark', 0.23, 0.23, 0.98, 0, 0.21, -0.33, { rz: Math.PI / 2, seg: 14 });
    lk.box('woodRed', 0.82, 0.035, 0.05, 0, 0.1, -0.655, {});
    for (const sx of [-1, 1]) {
      lk.cyl('metal', 0.235, 0.235, 0.065, sx * 0.29, 0.21, -0.33, { rz: Math.PI / 2, seg: 14 });
      lk.box('metal', 0.065, 0.06, 0.04, sx * 0.29, 0.09, -0.665, {});
      lk.cyl('brass', 0.035, 0.035, 0.09, sx * 0.32, 0.02, 0, { rz: Math.PI / 2, seg: 8 });
      lk.box('brass', 0.09, 0.085, 0.09, sx * 0.47, 0.06, -0.63, {});
      for (let i = 0; i < 3; i++) lk.sphere('brass', 0.022, sx * 0.29, 0.09, -0.68 + i * 0.11, { ws: 5, hs: 4 });
    }
    lk.box('brass', 0.17, 0.16, 0.035, 0, 0.0, -0.675, {});
    lk.box('ink', 0.03, 0.05, 0.015, 0, -0.01, -0.695, {});
    chestLid = lk.flush().group;
    chestLid.position.set(cx, 0.51, cz + 0.32);
    group.add(chestLid);
    // Тёплый отблеск из открытого сундука (спрайт)
    chestGlow = createGlow(mats, cx, 0.68, cz - 0.02, 0.95, 0.2, 'warm');
    chestGlow.visible = false;
    group.add(chestGlow);
    addCollider(colliders, -9.97, -8.9, 2.0, 2.75, 'hall-chest');
  }
  // =========================================================================
  // 6. БОЛЬШОЙ КАМИН ЮЖНОЙ СТЕНЫ (x -1.3..1.6) + ОГОНЬ И ИСКРЫ
  // =========================================================================
  {
    // Подиум и приподнятый под очага
    kit.box('stone', 2.8, 0.08, 0.76, 0.15, 0.04, 2.75, { uv: [1.4, 0.4] });
    kit.box('stoneLight', 2.86, 0.025, 0.8, 0.15, 0.088, 2.75, { uv: [1.4, 0.4] });
    // Боковые пилоны
    kit.box('stone', 0.68, 1.14, 0.44, -0.91, 0.65, 2.915, { uv: [0.4, 0.6] });
    kit.box('stone', 0.68, 1.14, 0.44, 1.21, 0.65, 2.915, { uv: [0.4, 0.6] });
    for (let i = 0; i < 4; i++) {
      const y = 0.18 + i * 0.27;
      kit.box('stoneLight', 0.5, 0.16, 0.05, -0.91 + (i % 2 ? 0.08 : -0.06), y, 2.685, { uv: [0.3, 0.1] });
      kit.box('stoneLight', 0.5, 0.16, 0.05, 1.21 - (i % 2 ? 0.08 : -0.06), y, 2.685, { uv: [0.3, 0.1] });
    }
    // Перемычка и замковый камень
    kit.box('stone', 2.88, 0.26, 0.5, 0.15, 1.34, 2.9, { uv: [1.4, 0.15] });
    kit.box('stoneLight', 0.36, 0.34, 0.12, 0.15, 1.36, 2.67, { uv: [0.2, 0.2] });
    kit.sphere('brass', 0.05, 0.15, 1.38, 2.6, { ws: 8, hs: 6 });
    // Топка: тёмная кладка, под, зола
    kit.plane('stoneWallDark', 1.44, 1.16, 0.15, 0.68, 3.12, { ry: Math.PI });
    kit.plane('stoneWallDark', 0.44, 1.16, -0.57, 0.68, 2.9, { ry: Math.PI / 2 });
    kit.plane('stoneWallDark', 0.44, 1.16, 0.87, 0.68, 2.9, { ry: -Math.PI / 2 });
    kit.box('stone', 1.46, 0.1, 0.48, 0.15, 0.13, 2.9, { uv: [0.7, 0.2] });
    kit.box('stoneLight', 0.72, 0.025, 0.26, 0.15, 0.19, 2.91, {});
    for (let i = 0; i < 9; i++) {
      const ex = 0.15 + (rng() - 0.5) * 1.0;
      const ez = 2.8 + rng() * 0.22;
      kit.sphere('ember', 0.035 + rng() * 0.045, ex, 0.2 + rng() * 0.03, ez, { ws: 5, hs: 4, sy: 0.45 });
    }
    // Поленья и обугленные концы
    kit.cyl('woodDark', 0.075, 0.085, 0.82, 0.15, 0.28, 2.89, { rz: Math.PI / 2, ry: 0.15, seg: 7 });
    kit.cyl('woodDark', 0.065, 0.075, 0.76, 0.05, 0.27, 2.81, { rz: Math.PI / 2, ry: -0.4, seg: 7 });
    kit.cyl('woodDark', 0.055, 0.065, 0.68, 0.35, 0.36, 2.93, { rz: Math.PI / 2, ry: 0.55, seg: 7 });
    kit.cyl('ink', 0.08, 0.08, 0.06, -0.25, 0.28, 2.89, { rz: Math.PI / 2, ry: 0.15, seg: 7 });
    kit.cyl('ink', 0.075, 0.075, 0.06, 0.55, 0.28, 2.89, { rz: Math.PI / 2, ry: 0.15, seg: 7 });
    // Железные таганы
    for (const ax of [-0.45, 0.75]) {
      kit.box('metal', 0.04, 0.5, 0.04, ax, 0.43, 2.71, {});
      kit.sphere('brass', 0.055, ax, 0.7, 2.71, { ws: 8, hs: 6 });
      kit.box('metal', 0.3, 0.035, 0.035, ax, 0.22, 2.71, {});
    }
    // Каминная полка на резных кронштейнах
    kit.box('woodDark', 2.9, 0.16, 0.44, 0.15, 1.66, 2.71, { uv: [1.4, 0.1] });
    kit.box('woodRed', 2.98, 0.045, 0.5, 0.15, 1.75, 2.71, {});
    for (const bx of [-1.05, 1.35]) {
      kit.box('woodDark', 0.16, 0.3, 0.2, bx, 1.5, 2.77, {});
      kit.torus('woodRed', 0.09, 0.028, bx, 1.47, 2.65, { tubular: 10, radial: 4 });
    }
    // Надкаминная стена с гербом, мечами и короной
    kit.box('stone', 2.2, 1.96, 0.28, 0.15, 2.74, 2.97, { uv: [1.1, 1] });
    kit.box('stoneLight', 0.16, 1.9, 0.32, -0.83, 2.74, 2.95, { uv: [0.1, 0.9] });
    kit.box('stoneLight', 0.16, 1.9, 0.32, 1.13, 2.74, 2.95, { uv: [0.1, 0.9] });
    kit.box('woodDark', 2.24, 0.12, 0.36, 0.15, 3.76, 2.95, { uv: [1.1, 0.1] });
    for (const s of [-1, 1]) {
      kit.box('metal', 0.05, 1.1, 0.025, 0.15 + s * 0.18, 2.72, 2.8, { rz: s * 0.62 });
      kit.box('brass', 0.2, 0.045, 0.04, 0.15 + s * 0.43, 2.32, 2.79, { rz: s * 0.62 });
      kit.box('woodRed', 0.04, 0.2, 0.035, 0.15 + s * 0.51, 2.25, 2.79, { rz: s * 0.62 });
      kit.sphere('brass', 0.036, 0.15 + s * 0.57, 2.2, 2.79, { ws: 6, hs: 4 });
    }
    addShield(0.15, 2.7, 2.8, Math.PI, 0.66, 0.82, 'fabricRed', 'chevron', true);
    // Свечи на каминной полке и два бра на надкаминной стене
    addCandlestick(-0.72, 1.775, 2.72, 0.9, { h: 0.2, r: 0.034, scale: 1.12 });
    addCandlestick(1.02, 1.775, 2.72, 2.2, { h: 0.2, r: 0.034, scale: 1.12 });
    addSconce(-0.62, 2.36, 2.83, Math.PI, 3.1);
    addSconce(0.92, 2.36, 2.83, Math.PI, 4.4);
    // Небольшая ваза с сухими ветками на полке
    kit.cyl('stoneLight', 0.06, 0.085, 0.2, 0.35, 1.88, 2.77, { seg: 8 });
    kit.cyl('stoneLight', 0.075, 0.055, 0.045, 0.35, 2.0, 2.77, { seg: 8 });
    for (let i = 0; i < 4; i++) {
      kit.beam('woodDark', 0.35, 2.0, 2.77, 0.35 + (i - 1.5) * 0.09, 2.3 + (i % 2) * 0.07, 2.75 + (i % 3 - 1) * 0.04, 0.016, {});
    }
    // Пламя камина: пять языков + два больших ореола (спрайты, не свет)
    registerFlame(0.0, 0.26, 2.87, 2.2, 0.3, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(0.32, 0.25, 2.91, 2.6, 1.7, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(0.55, 0.24, 2.83, 1.9, 2.9, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(-0.22, 0.24, 2.85, 1.9, 4.1, { fire: true, noGlow: true, strength: 1.0 });
    registerFlame(0.16, 0.32, 2.81, 3.0, 5.3, { fire: true, noGlow: true, strength: 1.0 });
    for (const g of [[0.15, 0.62, 2.77, 2.2, 0.2], [0.15, 0.32, 2.69, 1.1, 0.16]]) {
      const sprite = createGlow(mats, g[0], g[1], g[2], g[3], g[4], 'warm');
      group.add(sprite);
      fireGlows.push({ sprite, size: g[3], baseOpacity: g[4] });
    }
    addCollider(colliders, -1.32, 1.62, 2.38, 3.15, 'hall-fireplace');
  }
  // =========================================================================
  // 7. ДВА КОМПЛЕКТА ДОСПЕХОВ У ПОРТАЛОВ, ГЕРБОВЫЕ ЩИТЫ
  // =========================================================================
  addArmor(-9.45, -2.82, 0);
  addArmor(10.15, -2.82, 1);
  addShield(-9.45, 2.56, -3.115, 0, 0.52, 0.64, 'fabricRed', 'chevron');
  addShield(10.15, 2.56, -3.115, 0, 0.52, 0.64, 'fabricBlue', 'cross');
  addCollider(colliders, -9.87, -9.03, -3.15, -2.58, 'hall-armor');
  addCollider(colliders, 9.73, 10.57, -3.15, -2.58, 'hall-armor');
  // =========================================================================
  // 8. СКАМЬЯ, ГОБЕЛЕНЫ, КОНСОЛЬ НА ЗАПАДНОЙ СТЕНЕ, КАНДЕЛЯБР
  // =========================================================================
  {
    const cx = -4.1, cz = 2.87;
    for (const sx of [-1, 1]) {
      kit.box('woodDark', 0.13, 0.52, 0.13, cx + sx * 0.96, 0.26, cz + 0.08, {});
      kit.box('woodDark', 0.1, 1.18, 0.1, cx + sx * 1.06, 0.74, cz + 0.22, { rz: sx * -0.03 });
      kit.cyl('woodRed', 0.055, 0.07, 0.08, cx + sx * 1.06, 1.36, cz + 0.22, { seg: 7 });
      kit.sphere('brass', 0.055, cx + sx * 1.1, 0.9, cz + 0.1, { ws: 8, hs: 6 });
      kit.box('woodDark', 0.09, 0.08, 0.52, cx + sx * 1.05, 0.86, cz + 0.01, {});
    }
    kit.box('woodDark', 2.26, 0.09, 0.52, cx, 0.46, cz, { uv: [1, 0.25] });
    kit.box('fabricRed', 2.04, 0.075, 0.44, cx, 0.535, cz - 0.01, { uv: [2, 0.5] });
    kit.box('woodDark', 2.26, 0.12, 0.08, cx, 1.25, cz + 0.24, { uv: [1, 0.1] });
    kit.box('fabricRed', 2.0, 0.46, 0.055, cx, 0.95, cz + 0.235, { uv: [2, 0.5] });
    for (let i = -2; i <= 2; i++) {
      kit.sphere('brass', 0.026, cx + i * 0.42, 1.25, cz + 0.19, { ws: 6, hs: 4 });
      kit.box('woodDark', 0.055, 0.5, 0.045, cx + i * 0.5, 0.95, cz + 0.205, {});
    }
    kit.box('woodDark', 2.26, 0.07, 0.07, cx, 0.23, cz + 0.04, {});
    // Подушка и плед на скамье
    kit.box('fabricGreen', 0.5, 0.12, 0.36, cx - 0.62, 0.64, cz - 0.03, { ry: 0.18 });
    kit.box('fabricBlue', 0.5, 0.07, 0.5, cx + 0.64, 0.59, cz - 0.02, { ry: -0.1 });
    addCollider(colliders, -5.25, -2.95, 2.57, 3.15, 'hall-bench');
  }
  // Гобелены: над скамьёй, на севере подле колокола, на юге и на восточной стене
  addTapestry('tapestryB', -4.1, 2.5, 3.1, 1.45, 2.0, Math.PI);
  addTapestry('tapestryA', 3.6, 2.42, -3.1, 1.15, 1.85, 0);
  addTapestry('tapestryB', 3.55, 2.45, 3.1, 1.1, 1.85, Math.PI);
  addTapestry('tapestryA', 10.8, 2.4, 2.35, 0.95, 1.8, -Math.PI / 2);
  // Консоль на западной стене под бра архитектора (z=-2.35): книги, перо, чернильница
  {
    const cx = -10.78, cz = -2.3;
    kit.box('woodDark', 0.36, 0.06, 1.02, cx, 0.86, cz, { uv: [0.2, 0.5] });
    kit.box('woodRed', 0.3, 0.05, 0.94, cx, 0.81, cz, {});
    for (const sz of [-1, 1]) {
      kit.cyl('woodDark', 0.035, 0.045, 0.8, cx, 0.42, cz + sz * 0.43, { seg: 7 });
      kit.sphere('woodDark', 0.05, cx, 0.08, cz + sz * 0.43, { ws: 7, hs: 5 });
      kit.torus('woodRed', 0.06, 0.02, cx, 0.65, cz + sz * 0.43, { rx: Math.PI / 2, tubular: 8, radial: 4 });
    }
    kit.box('woodDark', 0.05, 0.05, 0.8, cx, 0.24, cz, {});
    // Стопка книг, лист, чернильница с пером, погасшая свеча в шандале
    kit.box('booksOld', 0.24, 0.055, 0.32, cx - 0.02, 0.92, cz - 0.25, { ry: 0.1 });
    kit.box('booksRed', 0.21, 0.05, 0.28, cx - 0.02, 0.975, cz - 0.24, { ry: -0.06 });
    kit.box('paper', 0.24, 0.02, 0.2, cx + 0.02, 0.9, cz + 0.02, { ry: 0.18 });
    kit.cyl('ink', 0.045, 0.055, 0.09, cx + 0.02, 0.94, cz + 0.28, { seg: 8 });
    kit.cyl('brass', 0.05, 0.05, 0.02, cx + 0.02, 0.99, cz + 0.28, { seg: 8 });
    kit.beam('accentBone', cx + 0.02, 0.99, cz + 0.28, cx - 0.04, 1.25, cz + 0.34, 0.022, {});
    kit.cyl('brass', 0.085, 0.105, 0.022, cx + 0.02, 0.911, cz - 0.02, { seg: 10 });
    kit.cyl('brass', 0.03, 0.022, 0.07, cx + 0.02, 0.96, cz - 0.02, { seg: 8 });
    kit.cyl('brass', 0.07, 0.032, 0.035, cx + 0.02, 1.025, cz - 0.02, { seg: 10 });
    addWax(cx + 0.02, 1.042, cz - 0.02, 0.11, 0.027);
    addCollider(colliders, -10.98, -10.56, -2.82, -1.78, 'hall-console');
  }
  // Напольный канделябр на три свечи под северным гобеленом
  {
    const cx = 3.6, cz = -2.62;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      kit.beam('metal', cx, 0.34, cz, cx + Math.cos(a) * 0.32, 0.05, cz + Math.sin(a) * 0.32, 0.035, {});
      kit.sphere('brass', 0.05, cx + Math.cos(a) * 0.32, 0.055, cz + Math.sin(a) * 0.32, { ws: 7, hs: 5 });
    }
    kit.cyl('metal', 0.03, 0.055, 1.5, cx, 0.78, cz, { seg: 8 });
    kit.sphere('brass', 0.07, cx, 0.45, cz, { ws: 8, hs: 6 });
    kit.sphere('brass', 0.06, cx, 1.08, cz, { ws: 8, hs: 6 });
    kit.sphere('brass', 0.08, cx, 1.54, cz, { ws: 8, hs: 6 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const ex = cx + Math.cos(a) * 0.25, ez = cz + Math.sin(a) * 0.25;
      kit.box('metal', 0.27, 0.025, 0.025, cx + Math.cos(a) * 0.125, 1.58, cz + Math.sin(a) * 0.125, { ry: -a });
      kit.cyl('brass', 0.06, 0.035, 0.05, ex, 1.61, ez, { seg: 8 });
      kit.cyl('candleWax', 0.027, 0.031, 0.19, ex, 1.73, ez, { seg: 7 });
      kit.box('ink', 0.006, 0.03, 0.006, ex, 1.835, ez, {});
      registerFlame(ex, 1.85, ez, 1.05, 0.8 + i * 1.9, { strength: 0.85, glowOpacity: 0.42, glowSize: 0.85 });
    }
    addCollider(colliders, cx - 0.3, cx + 0.3, cz - 0.3, cz + 0.3, 'hall-candelabra');
  }
  // =========================================================================
  // 9. ИСКРЫ КАМИНА (пул фиксированного размера, без аллокаций в update)
  // =========================================================================
  const sparkRng = makeRng(0x5a4b);
  const sparks = [];
  if (mats.ember) {
    const sparkGeo = new THREE.OctahedronGeometry(0.016, 0);
    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(sparkGeo, mats.ember);
      mesh.renderOrder = 4;
      group.add(mesh);
      const s = { mesh, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 };
      respawnSpark(s, true);
      sparks.push(s);
    }
  }
  function respawnSpark(s, initial) {
    s.x = 0.15 + (sparkRng() - 0.5) * 0.95;
    s.y = 0.28 + sparkRng() * 0.2;
    s.z = 2.75 + sparkRng() * 0.16;
    s.vx = (sparkRng() - 0.5) * 0.14;
    s.vy = 0.26 + sparkRng() * 0.3 + fireBoost * 0.3;
    s.vz = (sparkRng() - 0.5) * 0.06;
    s.life = initial ? sparkRng() * 1.3 : 0.8 + sparkRng() * 1.1;
    s.maxLife = s.life + 0.001;
  }

  // Слить статику по материалам. Динамика уже лежит в group отдельными мешами.
  kit.flush(group);

  // =========================================================================
  // API ВЗАИМОДЕЙСТВИЙ
  // =========================================================================
  const api = {
    ringBell(strong) {
      const s = typeof strong === 'number' ? clamp(strong, 0.35, 1.7) : (strong ? 1 : 0.7);
      bellAmp = Math.max(bellAmp * 0.4, 0.33 * s);
      bellPhase = 0;
      return true;
    },
    disturbClock() {
      clockKick = Math.min(1, clockKick + 1);
      return true;
    },
    openChest() {
      chestTarget = 1;
      if (chestOpened) return false;
      chestOpened = true;
      return true;
    },
    stokeFire() {
      fireBoost = Math.min(1.6, fireBoost + 0.85);
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.life = 0.25 + sparkRng() * 0.5;
        s.y = 0.34 + sparkRng() * 0.15;
        s.vy = 0.55 + sparkRng() * 0.5;
      }
      return true;
    },
  };

  // =========================================================================
  // UPDATE: пламя, маятник, колокол, крышка сундука, камин, искры
  // =========================================================================
  function update(dt, time) {
    const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    const t = Number.isFinite(time) ? time : 0;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      if (f.fire) {
        flickerFlame(f.flame, null, t, f.strength + fireBoost, f.phase, f.lit);
        const k = 1 + fireBoost * 0.3;
        f.flame.scale.x *= k;
        f.flame.scale.z *= k;
        f.flame.scale.y *= 1 + fireBoost * 0.38;
        f.flame.position.y = f.baseY + Math.sin(t * 11.3 + f.phase) * 0.025 * (1 + fireBoost);
      } else {
        flickerFlame(f.flame, f.glow, t, f.strength, f.phase, f.lit);
      }
    }
    for (let i = 0; i < fireGlows.length; i++) {
      const g = fireGlows[i];
      g.sprite.material.opacity = g.baseOpacity * (0.84 + 0.16 * Math.sin(t * 7.3 + i * 1.9)) * (0.86 + 0.36 * fireBoost);
      const k = 1 + fireBoost * 0.22 + 0.04 * Math.sin(t * 6.1 + i);
      g.sprite.scale.set(g.size * k, g.size * k, 1);
    }
    // Маятник: спокойный ход + раскачка после disturbClock()
    clockKick = Math.max(0, clockKick - step * 0.62);
    if (pendulum) {
      const amp = 0.05 + 0.16 * clockKick;
      pendulum.rotation.z = Math.sin(t * 2.3) * amp + Math.sin(t * 4.7 + 0.6) * 0.008 * (0.3 + clockKick);
    }
    // Колокол: затухающие качания, язык запаздывает
    if (bellAmp > 0.0008) {
      bellPhase += step * 6.4;
      bellAmp *= Math.exp(-step * 1.15);
      if (bellAmp < 0.0008) bellAmp = 0;
    } else {
      bellAmp = 0;
    }
    if (bellPivot) {
      const a = Math.sin(bellPhase) * bellAmp;
      bellPivot.rotation.z = a;
      bellPivot.rotation.x = Math.sin(bellPhase * 0.5 + 0.4) * bellAmp * 0.25;
      if (clapperPivot) clapperPivot.rotation.z = -Math.sin(bellPhase - 0.55) * bellAmp * 1.45;
    }
    // Крышка сундука
    chestT = damp(chestT, chestTarget, 5.4, step);
    if (Math.abs(chestT - chestTarget) < 0.0006) chestT = chestTarget;
    if (chestLid) chestLid.rotation.x = CHEST_OPEN * chestT;
    if (chestGlow && chestGlow.material) {
      chestGlow.material.opacity = 0.2 * chestT * (0.82 + 0.18 * Math.sin(t * 2.1));
      chestGlow.visible = chestT > 0.08;
    }
    // Камин: затухание подброшенных углей и искры
    fireBoost = Math.max(0, fireBoost - step * 0.36);
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.life -= step;
      if (s.life <= 0) respawnSpark(s, false);
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.z += s.vz * step;
      s.vy += 0.02 * step;
      s.mesh.position.set(s.x, s.y, s.z);
      const k = clamp(s.life / s.maxLife, 0.15, 1);
      s.mesh.scale.setScalar(0.55 + k * 0.85);
      s.mesh.rotation.y += step * 3.1;
      s.mesh.visible = s.y < 1.36;
    }
    // Холодный блик зеркала
    if (mirrorGlow && mirrorGlow.material) mirrorGlow.material.opacity = 0.12 + 0.035 * Math.sin(t * 0.85);
  }

  return { group, colliders, hotspots, api, update };
}