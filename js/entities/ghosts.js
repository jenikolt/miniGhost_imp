// miniGhost · js/entities/ghosts.js
// Призраки замка Чёрного Вереска: восемь процедурных низкополигональных моделей.
// У каждого типа свой силуэт, акцент, ореол и пластика (парит, пишет, танцует, помешивает).
//
// Публичный API (docs/CONTRACT.md):
//   const ghosts = new GhostManager(scene, { onEvent });
//   ghosts.spawn(id, opts) → boolean            — создать/пересоздать призрака (false — неизвестный id);
//   ghosts.update(dt, time, playerPos, camera) → { strength, ids };
//   ghosts.clear(); ghosts.has(id); ghosts.count; ghosts.getActiveIds(); ghosts.dispose();
//
// opts: { x, z, y?, path?: [[x,z] | [x,z,y], ...], facePlayer?, duration?, fromPlayer?, loop?, pingPong? }
//   x, z        — стартовая точка; при fromPlayer — смещение от игрока;
//   path        — точки маршрута; после последней призрак парит на месте,
//                 loop:true зацикливает, pingPong:true гоняет туда-обратно;
//   fromPlayer  — старт в ~2.4 м перед игроком, чуть в стороне от прицела, затем дрейф к игроку;
//   facePlayer  — в паузах и на стоянке поворачиваться к игроку;
//   duration    — полное время жизни, включая fade-in/fade-out; по умолчанию 11 с;
//   y           — базовый уровень пола для парения (по умолчанию 0).
//
// События: onEvent('ghost-spawn', { id }) и onEvent('ghost-gone', { id }) — ровно один раз на призрака.
// update() возвращает переиспользуемый объект { strength, ids }: strength 0..1 — максимальная
// заметность активных призраков (fade × близость × вес × видимость через стены), ids — живой массив.
// В update() нет аллокаций: все буферы и временные векторы созданы заранее.
// Ни PointLight, ни DOM, ни звука — только Three.js, config и математика.
import * as THREE from 'three';
import { GHOSTS, PLAYER, ROOMS } from '../core/config.js';
const TAU = Math.PI * 2; const FADE_IN = 0.55; const FADE_OUT = 0.75; const DEFAULT_DURATION = 11.0;
const PARTICLE_COUNT = 16; const PARTICLE_HEIGHT = 2.02;
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function easeOutCubic(t) { t = clamp01(t); const u = 1 - t; return 1 - u * u * u; }
function wrapPi(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
function hash01(str, salt) {
  let h = 2166136261 ^ (salt | 0);
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296;
}

// Границы комнат для оценки заметности: призрак за стеной чувствуется слабее.
const ROOM_BOUNDS = [];
for (const roomKey of Object.keys(ROOMS)) {
  const b = ROOMS[roomKey].bounds;
  ROOM_BOUNDS.push({ id: roomKey, minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ });
}

function roomAt(x, z) {
  for (let i = 0; i < ROOM_BOUNDS.length; i++) {
    const r = ROOM_BOUNDS[i];
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r.id;
  }
  return '';
}

// Акценты типов: цвет реквизита, цвет его свечения и множитель глаз.
const STYLE = {
  wanderer: { accent: '#4a3a2a', accentGlow: '#ffd08a', eyeMul: 0.92 },
  scribe: { accent: '#e6d9b8', accentGlow: '#d7f3ff', eyeMul: 1.0 },
  lady: { accent: '#e7b7d4', accentGlow: '#ffd3ec', eyeMul: 1.0 },
  cook: { accent: '#ead9b0', accentGlow: '#ffe1a0', eyeMul: 1.0 },
  organist: { accent: '#c9b27a', accentGlow: '#bcd6ff', eyeMul: 0.95 },
  gardener: { accent: '#b6cf8d', accentGlow: '#c9ffb4', eyeMul: 1.0 },
  dancer: { accent: '#ffb7d0', accentGlow: '#ffd0e6', eyeMul: 1.0 },
  child: { accent: '#efe4c3', accentGlow: '#ffe9a6', eyeMul: 1.25 },
};

// Стартовые точки, если play не передал x/z и path (свободные места в комнатах).
const DEFAULT_SPAWN = {
  wanderer: { x: -0.4, z: 0.2, yaw: 0.6 },
  scribe: { x: -6.9, z: -10.4, yaw: Math.PI },
  lady: { x: -6.9, z: 4.35, yaw: 0.1 },
  cook: { x: 9.0, z: 9.35, yaw: 0.6 },
  organist: { x: 7.15, z: -10.3, yaw: Math.PI },
  gardener: { x: 18.3, z: 1.1, yaw: -1.9 },
  dancer: { x: 0.0, z: 0.0, yaw: 0.2 },
  child: { x: 14.05, z: 1.55, yaw: 0.0 },
};
const _dirTmp = new THREE.Vector3(); const _fwdTmp = new THREE.Vector3();

// Радиальный «мягкий» диск: центр белый, край чёрный. В аддитивном режиме даёт ореол без текстур.
function makeGlowDiscGeometry(segments) {
  const geo = new THREE.CircleGeometry(1, segments); const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const d = Math.min(1, Math.hypot(pos.getX(i), pos.getY(i))); const v = 1 - d; colors[i * 3] = v;
    colors[i * 3 + 1] = v; colors[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); return geo;
}

// Общий набор низкополигональных геометрий менеджера (масштабируются мешами).
function buildGeometrySet() {
  return {
    robe: new THREE.CylinderGeometry(0.24, 0.62, 1.3, 7, 2, true),
    robeOpen: new THREE.CylinderGeometry(0.36, 0.9, 0.9, 8, 1, true),
    band: new THREE.CylinderGeometry(1, 1, 1, 8, 1, true),
    cone: new THREE.ConeGeometry(1, 1, 6, 1, false),
    coneOpen: new THREE.ConeGeometry(1, 1, 6, 1, true),
    cone4: new THREE.ConeGeometry(1, 1, 4, 1, false),
    sphere: new THREE.IcosahedronGeometry(1, 1),
    sphereLo: new THREE.IcosahedronGeometry(1, 0),
    octa: new THREE.OctahedronGeometry(1, 0),
    box: new THREE.BoxGeometry(1, 1, 1),
    torus: new THREE.TorusGeometry(1, 0.07, 4, 18),
    torusThin: new THREE.TorusGeometry(1, 0.035, 4, 18),
    circle: new THREE.CircleGeometry(1, 14),
    glowDisc: makeGlowDiscGeometry(14),
    tube: new THREE.CylinderGeometry(1, 1, 1, 5, 1, false),
    taper: new THREE.CylinderGeometry(0.55, 1, 1, 5, 1, false),
    plane: new THREE.PlaneGeometry(1, 1),
  };
}

// Меш-деталь: позиция/масштаб/поворот задаются один раз при сборке модели.
function part(parent, geo, mat, o) {
  const m = new THREE.Mesh(geo, mat);
  o = o || {};
  m.position.set(o.x || 0, o.y || 0, o.z || 0);
  m.scale.set(o.sx == null ? 1 : o.sx, o.sy == null ? 1 : o.sy, o.sz == null ? 1 : o.sz);
  m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); m.renderOrder = o.order == null ? 10 : o.order;
  parent.add(m); return m;
}

// Материалы призрака: полупрозрачный балахон, аддитивные глаза/ореол/частицы.
function makeGhostMaterials(palette, style) {
  const allMats = []; const fadeMats = []; const glowMats = [];
  const make = (color, opacity, extra) => {
    const mat = new THREE.MeshBasicMaterial(Object.assign({
      color: new THREE.Color(color), transparent: true, opacity,
      depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
    }, extra || {}));
    mat.userData.baseOpacity = opacity; allMats.push(mat); return mat;
  };
  const robe = make(palette.robe, 0.86);
  const dark = make(new THREE.Color(palette.robe).multiplyScalar(0.42), 0.9);
  const trim = make(palette.trim, 0.82);
  const accent = make(style.accent, 0.92); const ink = make('#060a0d', 0.96);
  const glow = make(palette.glow, 0.72, { blending: THREE.AdditiveBlending });
  const eye = make(palette.eye, 1.0, { blending: THREE.AdditiveBlending });
  const accentGlow = make(style.accentGlow, 0.82, { blending: THREE.AdditiveBlending });
  const disc = make(palette.glow, 0.26, { blending: THREE.AdditiveBlending, vertexColors: true });
  const discEye = make(palette.eye, 0.34, { blending: THREE.AdditiveBlending, vertexColors: true });
  fadeMats.push(robe, dark, trim, accent, ink); glowMats.push(glow, eye, accentGlow, disc, discEye);
  return {
    mats: { robe, dark, trim, accent, ink, glow, eye, accentGlow, disc, discEye },
    allMats, fadeMats, glowMats,
  };
}

// Базовый силуэт: балахон с рваным подолом, капюшон, лицо-тень, глаза, руки, нимб.
function buildBase(g, G, cfg) {
  const M = g.mats; const P = g.parts; const body = new THREE.Group(); g.body = body;
  body.scale.setScalar(cfg.scale); g.group.add(body); const robeGroup = new THREE.Group();
  body.add(robeGroup); P.robeGroup = robeGroup;
  P.robe = part(robeGroup, G.robe, M.robe, { y: 0.72 });
  P.band = part(robeGroup, G.band, M.trim, { y: 0.145, sx: 0.618, sy: 0.055, sz: 0.618 });
  P.hem = new THREE.Group(); P.hem.position.y = 0.04; robeGroup.add(P.hem);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.35;
    part(P.hem, G.cone4, k % 2 ? M.dark : M.robe, {
      x: Math.cos(a) * 0.5, y: 0.02, z: Math.sin(a) * 0.5,
      sx: 0.14, sy: 0.32, sz: 0.09, rx: Math.PI, ry: -a,
    });
  }
  P.mantle = part(robeGroup, G.sphere, M.dark, { y: 1.33, sx: 0.43, sy: 0.17, sz: 0.35 });
  part(robeGroup, G.torus, M.trim, { y: 1.4, z: 0.02, sx: 0.23, sy: 0.23, sz: 0.23, rx: Math.PI / 2, order: 11 });
  const head = new THREE.Group(); head.position.set(0, 1.47, 0); robeGroup.add(head); P.head = head;
  P.hoodBack = part(head, G.sphere, M.robe, { y: 0.02, z: -0.04, sx: 0.245, sy: 0.265, sz: 0.25 });
  P.hood = part(head, G.coneOpen, M.robe, { y: 0.2, z: -0.05, sx: 0.3, sy: 0.5, sz: 0.3, rx: -0.12 });
  P.face = part(head, G.circle, M.ink, { y: -0.01, z: 0.205, sx: 0.155, sy: 0.175, order: 11 });
  P.rim = part(head, G.torus, M.trim, { y: -0.01, z: 0.196, sx: 0.175, sy: 0.195, sz: 0.16, order: 12 });
  P.eyeL = part(head, G.octa, M.eye, { x: -0.058, y: 0.005, z: 0.228, sx: 0.042, sy: 0.03, sz: 0.016, order: 13 });
  P.eyeR = part(head, G.octa, M.eye, { x: 0.058, y: 0.005, z: 0.228, sx: 0.042, sy: 0.03, sz: 0.016, order: 13 });
  P.armL = new THREE.Group(); P.armL.position.set(-0.34, 1.31, 0.04); robeGroup.add(P.armL);
  P.armR = new THREE.Group(); P.armR.position.set(0.34, 1.31, 0.04);
  robeGroup.add(P.armR); const arms = [P.armL, P.armR];
  for (let i = 0; i < 2; i++) {
    part(arms[i], G.taper, M.robe, { y: -0.25, sx: 0.085, sy: 0.52, sz: 0.085 });
    part(arms[i], G.sphereLo, M.trim, { y: -0.55, sx: 0.062, sy: 0.062, sz: 0.062, order: 11 });
  }
  P.armL.rotation.z = -0.2; P.armR.rotation.z = 0.2; const halo = new THREE.Group();
  halo.position.set(0, 2.0, -0.03); body.add(halo); P.halo = halo; P.haloBaseY = 2.0;
  P.haloRing = part(halo, G.torus, M.glow, { sx: 0.24, sy: 0.24, sz: 0.24, rx: Math.PI / 2, order: 12 });
  return P;
}

// Частицы: квадратные аддитивные точки, поднимаются от подола и растворяются.
function updateParticles(g, time) {
  const attr = g.particles.geometry.attributes.position; const arr = attr.array;
  const H = PARTICLE_HEIGHT * g.cfg.scale;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    let t = time * g.partRise[i] + g.partOff[i]; t -= Math.floor(t); const a = g.partAng[i] + time * g.partSpin[i];
    const rr = g.partRad[i] * (0.55 + 0.45 * Math.sin(t * Math.PI)); arr[i * 3] = Math.cos(a) * rr;
    arr[i * 3 + 1] = 0.12 + t * H;
    arr[i * 3 + 2] = Math.sin(a) * rr * 0.8 - 0.06;
  }
  attr.needsUpdate = true;
}

// Ореолы-биллборды (мягкие диски) и облако частиц.
function buildFx(g, G, cfg) {
  const M = g.mats; const s = cfg.scale; const discs = [];
  const addDisc = (mat, y, sx, sy) => {
    const m = new THREE.Mesh(G.glowDisc, mat); m.position.set(0, y, -0.02); m.scale.set(sx, sy, 1);
    m.renderOrder = 8; m.frustumCulled = false; g.group.add(m); discs.push(m);
    return m;
  };
  g.discBody = addDisc(M.disc, 1.02 * s, 1.3 * s, 1.75 * s);
  g.discHalo = addDisc(M.disc, 2.0 * s, 0.62 * s, 0.62 * s);
  g.discEye = addDisc(M.discEye, 1.47 * s, 0.4 * s, 0.4 * s); g.billboards = discs;
  const geo = new THREE.BufferGeometry(); const pos = new Float32Array(PARTICLE_COUNT * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: new THREE.Color(cfg.palette.glow), size: 0.062, sizeAttenuation: true,
    transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending,
    fog: false, toneMapped: false,
  });
  mat.userData.baseOpacity = 0.82; g.allMats.push(mat); g.glowMats.push(mat);
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 15;
  g.group.add(pts); g.particles = pts; g.partAng = new Float32Array(PARTICLE_COUNT);
  g.partRad = new Float32Array(PARTICLE_COUNT); g.partRise = new Float32Array(PARTICLE_COUNT);
  g.partSpin = new Float32Array(PARTICLE_COUNT); g.partOff = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r1 = hash01(g.id, i * 7 + 1); const r2 = hash01(g.id, i * 7 + 2); const r3 = hash01(g.id, i * 7 + 3);
    g.partAng[i] = r1 * TAU; g.partRad[i] = (0.28 + r2 * 0.42) * s;
    g.partRise[i] = 0.1 + r3 * 0.16; g.partSpin[i] = (r1 - 0.5) * 1.6; g.partOff[i] = r2;
  }
  updateParticles(g, 0);
}

// --- Костюмы и реквизит восьми типов ------------------------------------------------
function dressWanderer(g, G, P) {
  const M = g.mats; P.head.rotation.x = 0.3; P.hood.scale.set(0.32, 0.6, 0.32); P.hood.position.y = 0.24;
  part(P.robeGroup, G.coneOpen, M.dark, { y: 1.24, z: -0.02, sx: 0.5, sy: 0.36, sz: 0.42 });
  part(P.robeGroup, G.plane, M.dark, { x: -0.16, y: 0.58, z: -0.5, sx: 0.2, sy: 0.86, rx: 0.2, ry: 0.16, rz: 0.1, order: 9 });
  part(P.robeGroup, G.plane, M.dark, { x: 0.14, y: 0.5, z: -0.52, sx: 0.17, sy: 0.78, rx: 0.24, ry: -0.12, rz: -0.1, order: 9 });
  const staff = new THREE.Group(); staff.position.set(0, -0.55, 0.03); P.armL.add(staff); P.staff = staff;
  part(staff, G.tube, M.accent, { y: -0.22, sx: 0.022, sy: 1.05, sz: 0.022, rz: 0.06 });
  part(staff, G.octa, M.accentGlow, { y: 0.27, sx: 0.05, sy: 0.085, sz: 0.05, order: 13 });
  const lantern = new THREE.Group(); lantern.position.set(0, -0.56, 0.02); P.armR.add(lantern); P.lantern = lantern;
  part(lantern, G.torusThin, M.accent, { y: 0.08, sx: 0.055, sy: 0.055, sz: 0.055, rx: 0.2 });
  part(lantern, G.box, M.accent, { y: -0.06, sx: 0.13, sy: 0.03, sz: 0.13 });
  part(lantern, G.box, M.accent, { y: -0.2, sx: 0.13, sy: 0.03, sz: 0.13 });
  part(lantern, G.box, M.accent, { x: -0.055, y: -0.13, sx: 0.02, sy: 0.14, sz: 0.02 });
  part(lantern, G.box, M.accent, { x: 0.055, y: -0.13, sx: 0.02, sy: 0.14, sz: 0.02 });
  P.lanternGlow = part(lantern, G.sphereLo, M.accentGlow, { y: -0.13, sx: 0.07, sy: 0.085, sz: 0.07, order: 13 });
  P.armL.rotation.x = -0.32; P.armL.rotation.z = -0.14; P.armR.rotation.x = -0.62; P.armR.rotation.z = 0.16;
}

function dressScribe(g, G, P) {
  const M = g.mats; P.head.rotation.x = 0.18; P.armL.rotation.x = -0.8; P.armL.rotation.z = -0.12;
  P.armR.rotation.x = -1.05; P.armR.rotation.z = 0.18;
  const book = new THREE.Group(); book.position.set(0, 1.04, 0.52); book.rotation.x = 0.62;
  P.robeGroup.add(book); P.book = book;
  part(book, G.box, M.dark, { sx: 0.44, sy: 0.055, sz: 0.32 });
  P.pageL = part(book, G.box, M.accent, { x: -0.112, y: 0.04, sx: 0.2, sy: 0.035, sz: 0.29, rz: 0.07, order: 11 });
  P.pageR = part(book, G.box, M.accent, { x: 0.112, y: 0.04, sx: 0.2, sy: 0.035, sz: 0.29, rz: -0.07, order: 11 });
  part(book, G.box, M.ink, { x: -0.11, y: 0.062, z: 0.02, sx: 0.13, sy: 0.008, sz: 0.02, order: 12 });
  part(book, G.box, M.ink, { x: -0.11, y: 0.062, z: -0.05, sx: 0.1, sy: 0.008, sz: 0.02, order: 12 });
  part(book, G.box, M.ink, { x: 0.11, y: 0.062, z: 0.03, sx: 0.11, sy: 0.008, sz: 0.02, order: 12 });
  const quill = new THREE.Group(); quill.position.set(0, -0.55, 0.02); P.armR.add(quill); P.quill = quill;
  part(quill, G.tube, M.accent, { y: 0.12, z: 0.04, sx: 0.009, sy: 0.42, sz: 0.009, rx: 0.5, rz: 0.08 });
  part(quill, G.cone4, M.trim, { y: 0.3, z: -0.06, sx: 0.055, sy: 0.28, sz: 0.03, rx: -0.65, rz: 0.25 });
  part(P.robeGroup, G.box, M.accent, { x: -0.27, y: 0.92, z: 0.3, sx: 0.09, sy: 0.12, sz: 0.09, ry: 0.2 });
  part(P.robeGroup, G.octa, M.accentGlow, { x: -0.27, y: 0.99, z: 0.3, sx: 0.035, sy: 0.03, sz: 0.035, order: 13 });
}

function dressLady(g, G, P) {
  const M = g.mats; P.robe.scale.set(1.36, 1.04, 1.36); P.robe.position.y = 0.74;
  P.band.scale.set(0.84, 0.06, 0.84); P.band.position.y = 0.15; P.hem.scale.set(1.32, 1.05, 1.32);
  P.hem.position.y = 0.05; P.head.position.y = 1.5; P.armL.position.set(-0.42, 1.34, 0.04);
  P.armR.position.set(0.42, 1.34, 0.04);
  part(P.robeGroup, G.robeOpen, M.dark, { y: 0.3, sx: 0.92, sy: 0.5, sz: 0.92, ry: 0.5 });
  part(P.robeGroup, G.band, M.trim, { y: 0.12, sx: 0.86, sy: 0.05, sz: 0.86, order: 11 });
  part(P.robeGroup, G.coneOpen, M.trim, { y: 1.5, z: -0.14, sx: 0.36, sy: 0.44, sz: 0.24, rx: -0.35, order: 11 });
  part(P.head, G.octa, M.accentGlow, { y: 0.34, z: 0.12, sx: 0.04, sy: 0.07, sz: 0.03, order: 13 });
  part(P.head, G.octa, M.accentGlow, { x: -0.09, y: 0.3, z: 0.1, sx: 0.03, sy: 0.05, sz: 0.025, order: 13 });
  part(P.head, G.octa, M.accentGlow, { x: 0.09, y: 0.3, z: 0.1, sx: 0.03, sy: 0.05, sz: 0.025, order: 13 });
  const fan = new THREE.Group(); fan.position.set(0, -0.55, 0.03); P.armR.add(fan); P.fan = fan;
  for (let i = 0; i < 5; i++) {
    part(fan, G.box, i % 2 ? M.accent : M.trim, {
      x: (i - 2) * 0.045, y: 0.2, sx: 0.05, sy: 0.34, sz: 0.014, rz: (i - 2) * 0.24, order: 11,
    });
  }
  part(fan, G.octa, M.accentGlow, { y: 0.03, sx: 0.035, sy: 0.035, sz: 0.02, order: 13 });
  const goblet = new THREE.Group(); goblet.position.set(0, -0.55, 0.03); P.armL.add(goblet); P.goblet = goblet;
  part(goblet, G.taper, M.accent, { y: 0.02, sx: 0.035, sy: 0.11, sz: 0.035 });
  part(goblet, G.cone, M.accent, { y: 0.11, sx: 0.06, sy: 0.08, sz: 0.06, rx: Math.PI });
  part(goblet, G.octa, M.accentGlow, { y: 0.13, sx: 0.04, sy: 0.025, sz: 0.04, order: 13 });
  P.armL.rotation.x = -0.95; P.armL.rotation.z = -0.34; P.armR.rotation.x = -0.72; P.armR.rotation.z = 0.52;
  P.halo.position.y = 1.94; P.haloBaseY = 1.94; P.halo.scale.setScalar(0.82);
}

function dressCook(g, G, P) {
  const M = g.mats; P.robe.scale.set(1.3, 1.0, 1.3); P.band.scale.set(0.8, 0.055, 0.8);
  P.hem.scale.set(1.28, 1, 1.28); P.armL.position.set(-0.42, 1.3, 0.06);
  P.armR.position.set(0.42, 1.3, 0.06);
  part(P.robeGroup, G.sphere, M.robe, { y: 0.84, z: 0.2, sx: 0.48, sy: 0.44, sz: 0.42 });
  part(P.robeGroup, G.plane, M.accent, { y: 0.64, z: 0.49, sx: 0.56, sy: 0.8, rx: -0.13, order: 11 });
  part(P.robeGroup, G.box, M.trim, { y: 1.03, z: 0.45, sx: 0.5, sy: 0.055, sz: 0.05, order: 11 });
  P.hood.scale.set(0.24, 0.24, 0.24); P.hood.position.y = 0.06; const hat = new THREE.Group();
  hat.position.set(0, 0.33, -0.02); P.head.add(hat); P.hat = hat;
  part(hat, G.tube, M.accent, { y: 0.03, sx: 0.2, sy: 0.16, sz: 0.2 });
  part(hat, G.sphere, M.accent, { y: 0.2, sx: 0.28, sy: 0.22, sz: 0.28 });
  part(hat, G.band, M.trim, { y: 0.05, sx: 0.205, sy: 0.045, sz: 0.205, order: 11 });
  part(P.head, G.box, M.trim, { x: -0.075, y: -0.08, z: 0.218, sx: 0.13, sy: 0.03, sz: 0.03, rz: 0.28, order: 12 });
  part(P.head, G.box, M.trim, { x: 0.075, y: -0.08, z: 0.218, sx: 0.13, sy: 0.03, sz: 0.03, rz: -0.28, order: 12 });
  const ladle = new THREE.Group(); ladle.position.set(0, -0.55, 0.03); P.armR.add(ladle); P.ladle = ladle;
  part(ladle, G.tube, M.accent, { y: 0.1, z: 0.18, sx: 0.018, sy: 0.66, sz: 0.018, rx: 0.95 });
  part(ladle, G.sphereLo, M.accent, { y: 0.2, z: 0.46, sx: 0.09, sy: 0.05, sz: 0.09, order: 11 });
  P.armL.rotation.x = -0.42; P.armL.rotation.z = -0.32; P.armR.rotation.x = -1.0; P.armR.rotation.z = 0.28;
  P.halo.position.y = 2.12; P.haloBaseY = 2.12;
}

function dressOrganist(g, G, P) {
  const M = g.mats; P.robe.scale.set(0.9, 1.08, 0.9); P.robe.position.y = 0.76;
  P.band.scale.set(0.57, 0.055, 0.57); P.band.position.y = 0.15; P.hem.scale.set(0.9, 1.05, 0.9);
  P.head.position.y = 1.52; P.head.rotation.x = 0.05; P.armL.position.set(-0.31, 1.36, 0.04);
  P.armR.position.set(0.31, 1.36, 0.04);
  P.armL.rotation.x = -1.38; P.armL.rotation.z = -0.3; P.armR.rotation.x = -1.38; P.armR.rotation.z = 0.3;
  const pipes = new THREE.Group(); pipes.position.set(0, 1.2, -0.36);
  P.robeGroup.add(pipes); P.pipes = pipes; const heights = [0.62, 0.86, 1.08, 0.9, 0.66]; P.pipeCaps = [];
  for (let i = 0; i < heights.length; i++) {
    const x = (i - 2) * 0.095;
    part(pipes, G.tube, i === 2 ? M.accent : M.trim, { x, y: heights[i] / 2, sx: 0.04, sy: heights[i], sz: 0.04, rz: (i - 2) * 0.035, order: 9 });
    P.pipeCaps.push(part(pipes, G.octa, M.accentGlow, { x, y: heights[i] + 0.02, sx: 0.042, sy: 0.065, sz: 0.042, order: 13 }));
  }
  const book = new THREE.Group(); book.position.set(-0.42, 1.08, 0.46); book.rotation.x = 0.55;
  P.robeGroup.add(book); P.book = book;
  part(book, G.box, M.dark, { sx: 0.28, sy: 0.04, sz: 0.22 });
  part(book, G.box, M.accent, { y: 0.032, sx: 0.25, sy: 0.03, sz: 0.19, order: 11 });
  P.halo2 = part(P.robeGroup, G.torusThin, M.glow, { y: 1.52, z: -0.24, sx: 0.34, sy: 0.34, sz: 0.34, order: 12 });
  P.halo.position.y = 1.95; P.haloBaseY = 1.95; P.halo.scale.setScalar(1.1);
}

function dressGardener(g, G, P) {
  const M = g.mats; P.hood.scale.set(0.22, 0.2, 0.22); P.hood.position.y = 0.02; const hat = new THREE.Group();
  hat.position.set(0, 0.3, -0.02); P.head.add(hat); P.hat = hat;
  part(hat, G.cone, M.accent, { y: 0.1, sx: 0.3, sy: 0.28, sz: 0.3 });
  part(hat, G.torus, M.accent, { y: 0.0, sx: 0.42, sy: 0.42, sz: 0.42, rx: Math.PI / 2 });
  part(hat, G.band, M.trim, { y: 0.02, sx: 0.24, sy: 0.06, sz: 0.24, order: 11 });
  part(P.robeGroup, G.coneOpen, M.accent, { y: 0.48, z: 0.06, sx: 0.56, sy: 0.62, sz: 0.48, rx: 0.14, order: 11 });
  part(P.robeGroup, G.torusThin, M.trim, { y: 0.72, sx: 0.58, sy: 0.58, sz: 0.58, rx: 1.1, ry: 0.4, rz: 0.2, order: 11 });
  part(P.robeGroup, G.torusThin, M.trim, { y: 0.95, sx: 0.44, sy: 0.44, sz: 0.44, rx: 0.9, ry: -0.5, rz: 0.5, order: 11 });
  const can = new THREE.Group(); can.position.set(0, -0.55, 0.03); P.armR.add(can); P.can = can;
  part(can, G.tube, M.accent, { y: 0.08, z: 0.08, sx: 0.115, sy: 0.2, sz: 0.115 });
  part(can, G.tube, M.accent, { y: 0.16, z: 0.28, sx: 0.026, sy: 0.28, sz: 0.026, rx: 1.15 });
  part(can, G.sphereLo, M.accent, { y: 0.13, z: 0.41, sx: 0.06, sy: 0.06, sz: 0.06 });
  part(can, G.torusThin, M.accent, { y: 0.24, z: 0.02, sx: 0.1, sy: 0.12, sz: 0.1, order: 11 });
  const rose = new THREE.Group(); rose.position.set(0, -0.55, 0.04); P.armL.add(rose); P.rose = rose;
  part(rose, G.tube, M.trim, { y: 0.1, sx: 0.012, sy: 0.34, sz: 0.012 });
  P.roseGlow = part(rose, G.octa, M.accentGlow, { y: 0.3, sx: 0.085, sy: 0.1, sz: 0.085, order: 13 });
  part(rose, G.sphereLo, M.accent, { y: 0.3, sx: 0.1, sy: 0.04, sz: 0.1, order: 12 });
  P.armL.rotation.x = -0.5; P.armL.rotation.z = -0.3; P.armR.rotation.x = -0.95; P.armR.rotation.z = 0.16;
}

function dressDancer(g, G, P) {
  const M = g.mats; P.robe.scale.set(0.92, 0.95, 0.92); P.band.scale.set(0.58, 0.055, 0.58);
  P.hem.scale.set(0.95, 0.95, 0.95); const tutu = new THREE.Group();
  tutu.position.y = 0.92; P.robeGroup.add(tutu); P.tutu = tutu;
  part(tutu, G.coneOpen, M.trim, { y: 0, sx: 0.72, sy: 0.34, sz: 0.72, order: 11 });
  part(tutu, G.torusThin, M.glow, { y: -0.13, sx: 0.66, sy: 0.66, sz: 0.66, rx: Math.PI / 2, order: 12 });
  part(tutu, G.coneOpen, M.dark, { y: -0.07, sx: 0.58, sy: 0.24, sz: 0.58, order: 10 });
  P.armL.rotation.set(-0.25, 0, -2.25); P.armR.rotation.set(-0.25, 0, 2.25); P.ribbons = [];
  for (let i = 0; i < 3; i++) {
    P.ribbons.push(part(P.robeGroup, G.plane, i === 1 ? M.accent : M.trim, {
      x: (i - 1) * 0.3, y: 0.86 - i * 0.04, z: -0.34, sx: 0.13, sy: 0.86,
      rx: -0.5, ry: 0.3 * (i - 1), rz: (i - 1) * 0.22, order: 9,
    }));
  }
  P.halo.position.y = 1.92; P.haloBaseY = 1.92; P.halo.scale.setScalar(1.28); P.halo.rotation.z = 0.32;
  P.halo.rotation.x = 0.24;
  part(P.head, G.octa, M.accentGlow, { y: 0.38, z: 0.08, sx: 0.05, sy: 0.085, sz: 0.035, order: 13 });
}

function dressChild(g, G, P) {
  const M = g.mats; g.eyeMul = 1.25; P.head.scale.set(1.22, 1.22, 1.22); P.head.position.y = 1.42;
  P.head.rotation.x = 0.08; const cap = new THREE.Group();
  cap.position.set(0.02, 0.3, -0.04); cap.rotation.z = 0.28; P.head.add(cap); P.cap = cap;
  part(cap, G.cone, M.accent, { y: 0.14, sx: 0.2, sy: 0.34, sz: 0.2 });
  part(cap, G.sphereLo, M.trim, { y: 0.34, sx: 0.06, sy: 0.06, sz: 0.06, order: 11 });
  part(cap, G.band, M.trim, { y: 0.02, sx: 0.19, sy: 0.055, sz: 0.19, order: 11 });
  part(P.robeGroup, G.torus, M.accent, { y: 1.29, z: 0.02, sx: 0.25, sy: 0.25, sz: 0.25, rx: Math.PI / 2, order: 11 });
  part(P.robeGroup, G.plane, M.accent, { x: 0.26, y: 0.98, z: -0.2, sx: 0.14, sy: 0.56, rx: 0.1, ry: 0.5, rz: 0.35, order: 9 });
  const toy = new THREE.Group(); toy.position.set(0, -0.55, 0.05); P.armR.add(toy); P.toy = toy;
  part(toy, G.box, M.accent, { sx: 0.25, sy: 0.055, sz: 0.1 });
  part(toy, G.cone4, M.accent, { y: 0.12, sx: 0.075, sy: 0.2, sz: 0.075, ry: Math.PI / 4 });
  part(toy, G.octa, M.accentGlow, { y: 0.23, sx: 0.025, sy: 0.045, sz: 0.025, order: 13 });
  P.armL.rotation.set(-0.3, 0, -2.35); P.armR.rotation.set(-0.8, 0, 0.35); P.halo.position.y = 1.95;
  P.haloBaseY = 1.95; P.halo.scale.setScalar(0.85);
}

const DRESSERS = {
  wanderer: dressWanderer, scribe: dressScribe, lady: dressLady, cook: dressCook,
  organist: dressOrganist, gardener: dressGardener, dancer: dressDancer, child: dressChild,
};
function buildGhostModel(g, G) {
  buildBase(g, G, g.cfg); const dress = DRESSERS[g.id];
  if (dress) dress(g, G, g.parts);
  buildFx(g, G, g.cfg);
}

// Пластика: у каждого типа своя походка, жесты и танец. Никаких аллокаций — только свойства.
function animateGhost(g, dt, time) {
  const P = g.parts; const t = time + g.phase; const mv = g.moving ? 1 : 0;
  const eyePulse = 1 + 0.1 * Math.sin(t * 6.3); const es = g.eyeMul * eyePulse;
  P.eyeL.scale.set(0.042 * es, 0.03 * es, 0.016); P.eyeR.scale.set(0.042 * es, 0.03 * es, 0.016);
  let bob = Math.sin(t * 1.8) * 0.028; let leanX = 0;
  let leanZ = Math.sin(t * 1.1) * 0.025; let headX = 0.08; let headZ = 0;
  switch (g.id) {
    case 'wanderer': {
      bob = Math.sin(t * (2.0 + mv * 2.4)) * (0.032 + mv * 0.028); leanX = 0.07 + mv * 0.06;
      leanZ = Math.sin(t * 1.7) * 0.035; headX = 0.3 + Math.sin(t * 1.2) * 0.045;
      P.armR.rotation.x = -0.62 + Math.sin(t * 1.6) * 0.14 + mv * Math.sin(t * 4.4) * 0.07;
      P.armR.rotation.z = 0.16 + Math.sin(t * 1.3) * 0.04;
      P.armL.rotation.x = -0.32 + Math.sin(t * 1.4 + 1.1) * 0.06 + mv * Math.sin(t * 4.4 + 1.4) * 0.05;
      P.lantern.rotation.z = Math.sin(t * 1.8 + 0.6) * 0.22;
      P.lantern.rotation.x = Math.sin(t * 1.3) * 0.12; const lg = 1 + 0.25 * Math.sin(t * 7.1);
      P.lanternGlow.scale.set(0.07 * lg, 0.085 * lg, 0.07 * lg); break;
    }
    case 'scribe': {
      bob = Math.sin(t * 1.6) * 0.03; leanX = 0.04 + mv * 0.04; headX = 0.22 + Math.sin(t * 1.9) * 0.05;
      headZ = Math.sin(t * 0.9) * 0.07;
      P.book.position.y = 1.04 + Math.sin(t * 2.1) * 0.035; P.book.rotation.z = Math.sin(t * 1.4) * 0.06;
      P.book.rotation.x = 0.62 + Math.sin(t * 1.7) * 0.05;
      P.pageL.rotation.z = 0.07 + Math.sin(t * 2.6) * 0.06;
      P.pageR.rotation.z = -0.07 - Math.sin(t * 2.6 + 0.7) * 0.06;
      P.armR.rotation.x = -1.05 + Math.sin(t * 5.2) * 0.1;
      P.armR.rotation.z = 0.18 + Math.sin(t * 2.6) * 0.12; P.quill.rotation.z = Math.sin(t * 5.2 + 0.5) * 0.18;
      P.armL.rotation.x = -0.8 + Math.sin(t * 1.5) * 0.06; break;
    }
    case 'lady': {
      bob = Math.sin(t * 1.4) * 0.026; leanX = 0.02 + mv * 0.03; leanZ = Math.sin(t * 1.0) * 0.05;
      headX = 0.08 + Math.sin(t * 1.3) * 0.04; headZ = Math.sin(t * 0.8) * 0.08;
      P.fan.rotation.z = Math.sin(t * 3.1) * 0.4; P.fan.rotation.x = Math.sin(t * 2.3) * 0.15;
      P.armR.rotation.z = 0.52 + Math.sin(t * 3.1) * 0.16;
      P.armR.rotation.x = -0.72 + Math.sin(t * 1.5) * 0.06;
      P.armL.rotation.x = -0.95 + Math.sin(t * 1.3 + 0.7) * 0.08; const curtsy = 0.5 + 0.5 * Math.sin(t * 0.7);
      P.robeGroup.position.y = -0.03 * curtsy; P.robe.scale.y = 1.04 * (1 - 0.025 * curtsy); break;
    }
    case 'cook': {
      bob = Math.sin(t * (2.1 + mv * 2.2)) * (0.03 + mv * 0.02); leanX = 0.05 + mv * 0.04;
      leanZ = Math.sin(t * 1.5) * 0.05; headX = 0.12 + Math.sin(t * 1.8) * 0.05;
      headZ = Math.sin(t * 1.1) * 0.06; const st = t * 3.2; P.armR.rotation.x = -1.0 + Math.cos(st) * 0.16;
      P.armR.rotation.z = 0.28 + Math.sin(st) * 0.22;
      P.ladle.rotation.y = st * 0.5; P.ladle.rotation.z = Math.cos(st) * 0.18;
      P.armL.rotation.x = -0.42 + Math.sin(t * 1.4 + 0.5) * 0.08;
      P.hat.rotation.z = Math.sin(t * 1.9) * 0.08; P.hat.position.y = 0.33 + Math.sin(t * 2.3) * 0.012;
      P.robeGroup.position.y = -0.025 + Math.sin(t * 2.1) * 0.02; break;
    }
    case 'organist': {
      bob = Math.sin(t * 1.3) * 0.025; leanX = 0.02 + mv * 0.02; leanZ = Math.sin(t * 1.6) * 0.06;
      headX = 0.06 + Math.sin(t * 2.2) * 0.04; headZ = Math.sin(t * 1.3) * 0.07;
      P.armL.rotation.x = -1.38 + Math.sin(t * 4.6) * 0.13;
      P.armR.rotation.x = -1.38 - Math.sin(t * 4.6) * 0.13; P.armL.rotation.z = -0.3 + Math.sin(t * 2.3) * 0.08;
      P.armR.rotation.z = 0.3 - Math.sin(t * 2.3) * 0.08; P.book.position.y = 1.08 + Math.sin(t * 1.9) * 0.03;
      P.halo2.rotation.z = t * 0.8;
      P.halo2.position.y = 1.52 + Math.sin(t * 1.7) * 0.02; P.halo.rotation.y = t * 0.5;
      P.halo.position.y = P.haloBaseY + Math.sin(t * 1.5) * 0.03;
      for (let i = 0; i < P.pipeCaps.length; i++) {
        const k = 1 + 0.28 * Math.sin(t * 3.4 + i * 0.9); P.pipeCaps[i].scale.set(0.042 * k, 0.065 * k, 0.042 * k);
      }
      break;
    }
    case 'gardener': {
      bob = Math.sin(t * 1.5) * 0.03; leanX = 0.03 + mv * 0.04; leanZ = Math.sin(t * 1.2) * 0.05;
      headX = 0.1 + Math.sin(t * 1.7) * 0.05; headZ = Math.sin(t * 0.9) * 0.06;
      const pour = 0.5 + 0.5 * Math.sin(t * 0.9); P.armR.rotation.x = -0.95 - pour * 0.32;
      P.armR.rotation.z = 0.16 + Math.sin(t * 1.4) * 0.06;
      P.can.rotation.x = -0.2 - pour * 0.35; P.armL.rotation.x = -0.5 + Math.sin(t * 1.3 + 0.4) * 0.07;
      P.rose.rotation.y = t * 0.7;
      P.rose.position.y = -0.55 + Math.sin(t * 2.1) * 0.025; P.hat.rotation.z = Math.sin(t * 1.8) * 0.05;
      const rg = 1 + 0.25 * Math.sin(t * 3.2);
      P.roseGlow.scale.set(0.085 * rg, 0.1 * rg, 0.085 * rg); break;
    }
    case 'dancer': {
      bob = Math.sin(t * 2.6) * 0.05 + Math.abs(Math.sin(t * 1.3)) * 0.03; leanX = Math.sin(t * 2.6) * 0.06;
      leanZ = Math.sin(t * 1.7) * 0.09;
      headX = 0.05 + Math.sin(t * 2.6) * 0.07; headZ = Math.sin(t * 1.7) * 0.12;
      P.armL.rotation.z = -2.25 + Math.sin(t * 2.6) * 0.28;
      P.armR.rotation.z = 2.25 - Math.sin(t * 2.6) * 0.28; P.armL.rotation.x = -0.25 + Math.sin(t * 2.6 + 0.6) * 0.2;
      P.armR.rotation.x = -0.25 - Math.sin(t * 2.6 + 0.6) * 0.2; const flare = 1 + 0.12 * Math.sin(t * 3.1);
      P.tutu.scale.set(flare, 1, flare); P.tutu.rotation.y = t * 0.9;
      for (let i = 0; i < P.ribbons.length; i++) {
        P.ribbons[i].rotation.x = -0.5 + Math.sin(t * 2.4 + i * 1.3) * 0.4;
        P.ribbons[i].rotation.z = (i - 1) * 0.22 + Math.sin(t * 2.0 + i) * 0.35;
      }
      P.halo.rotation.y = t * 1.6; P.halo.rotation.z = 0.32 + Math.sin(t * 1.2) * 0.12;
      P.halo.position.y = P.haloBaseY + Math.sin(t * 2.2) * 0.05; break;
    }
    default: {
      const hop = Math.abs(Math.sin(t * (2.8 + mv * 2.0)));
      bob = hop * (0.05 + mv * 0.045) + Math.sin(t * 1.4) * 0.012; leanX = 0.03 + mv * 0.05;
      leanZ = Math.sin(t * 2.8) * 0.07; headX = 0.06 + Math.sin(t * 2.8) * 0.05;
      headZ = Math.sin(t * 1.4) * 0.1; P.armL.rotation.z = -2.35 + Math.sin(t * 5.2) * 0.32;
      P.armL.rotation.x = -0.3 + Math.sin(t * 2.8) * 0.1;
      P.armR.rotation.x = -0.8 + Math.sin(t * 2.8 + 0.8) * 0.12; P.toy.rotation.z = Math.sin(t * 3.6) * 0.35;
      P.toy.rotation.y = Math.sin(t * 2.2) * 0.4; P.toy.position.y = -0.55 + Math.sin(t * 3.6) * 0.03;
      P.cap.rotation.z = 0.28 + Math.sin(t * 2.8) * 0.09; break;
    }
  }
  g.body.rotation.x = leanX; g.body.rotation.z = leanZ;
  if (g.id === 'dancer') {
    g.spin += dt * (1.4 + mv * 1.5); g.body.rotation.y = g.yaw + g.spin;
  } else {
    g.body.rotation.y = g.yaw;
  }
  P.head.rotation.x = headX; P.head.rotation.z = headZ;
  if (g.id !== 'dancer' && g.id !== 'organist') {
    P.halo.rotation.y = t * 0.6; P.halo.position.y = P.haloBaseY + Math.sin(t * 1.6) * 0.035;
  }
  return bob;
}

// Перевод к следующей точке маршрута (loop / pingPong / финиш).
function advancePath(g) {
  const len = g.pathLen;
  if (len <= 1) { g.pathIdx = len; return; }
  let next = g.pathIdx + g.pathDir;
  if (next >= len) {
    if (g.loop) next = 0;
    else if (g.pingPong) { g.pathDir = -1; next = len - 2; }
    else { g.pathIdx = len; return; }
  } else if (next < 0) {
    if (g.loop) next = len - 1;
    else if (g.pingPong) { g.pathDir = 1; next = 1; }
    else { g.pathIdx = len; return; }
  }
  g.pathIdx = next;
}

// --- Менеджер призраков -------------------------------------------------------------
export class GhostManager {
  constructor(scene, { onEvent } = {}) {
    this.scene = scene; this.onEvent = typeof onEvent === 'function' ? onEvent : null;
    this._geos = buildGeometrySet(); this._ghosts = []; this._byId = new Map();
    this._ids = [];
    this._result = { strength: 0, ids: this._ids };
    this._lastPlayer = { x: PLAYER.spawn.x, z: PLAYER.spawn.z };
    this._camera = null; this._spawnSerial = 0; this._disposed = false;
  }
  get count() { return this._ghosts.length; }
  has(id) { return this._byId.has(id); }
  getActiveIds() { return this._ids.slice(); }
  _emit(name, payload) {
    if (!this.onEvent) return;
    try { this.onEvent(name, payload); } catch (err) { console.error('[ghosts] ошибка onEvent(' + name + '):', err); }
  }
  spawn(id, opts = {}) {
    if (this._disposed) return false;
    const cfg = GHOSTS[id];
    if (!cfg) { console.warn('[ghosts] неизвестный id призрака:', id); return false; }
    const prev = this._byId.get(id);
    if (prev) this._removeGhost(prev, true);
    const style = STYLE[id] || { accent: cfg.palette.trim, accentGlow: cfg.palette.glow, eyeMul: 1 };
    const px = this._lastPlayer.x, pz = this._lastPlayer.z; const fromPlayer = opts.fromPlayer === true;
    const path = Array.isArray(opts.path) && opts.path.length ? opts.path : null;
    const n = path ? path.length : 0; let sx, sz;
    if (fromPlayer) {
      let fx = 1, fz = 0; const cam = this._camera;
      if (cam && cam.getWorldDirection) {
        cam.getWorldDirection(_fwdTmp); const fl = Math.hypot(_fwdTmp.x, _fwdTmp.z);
        if (fl > 0.0001) { fx = _fwdTmp.x / fl; fz = _fwdTmp.z / fl; }
      }
      const side = hash01(id, this._spawnSerial + 3) < 0.5 ? -1 : 1;
      const lateral = 0.6 + hash01(id, this._spawnSerial + 5) * 0.25;
      const offX = Number.isFinite(opts.x) ? opts.x : fx * 2.4 - fz * lateral * side;
      const offZ = Number.isFinite(opts.z) ? opts.z : fz * 2.4 + fx * lateral * side;
      sx = px + offX; sz = pz + offZ;
    } else if (Number.isFinite(opts.x) && Number.isFinite(opts.z)) {
      sx = opts.x; sz = opts.z;
    } else if (n) {
      sx = Number.isFinite(path[0][0]) ? path[0][0] : 0; sz = Number.isFinite(path[0][1]) ? path[0][1] : 0;
    } else {
      const d = DEFAULT_SPAWN[id] || DEFAULT_SPAWN.wanderer; sx = d.x; sz = d.z;
    }
    const duration = Number.isFinite(opts.duration) && opts.duration > 0 ? opts.duration : DEFAULT_DURATION;
    const fadeIn = Math.min(FADE_IN, duration * 0.32);
    const fadeOut = Math.min(FADE_OUT, duration * 0.34); const pathX = n ? new Float32Array(n) : null;
    const pathZ = n ? new Float32Array(n) : null;
    const pathY = n ? new Float32Array(n) : null;
    for (let i = 0; i < n; i++) {
      const p = path[i]; pathX[i] = Number.isFinite(p[0]) ? p[0] : 0;
      pathZ[i] = Number.isFinite(p[1]) ? p[1] : 0; pathY[i] = Number.isFinite(p[2]) ? p[2] : NaN;
    }
    const g = {
      id, cfg, style, group: new THREE.Group(), body: null, parts: {},
      mats: null, allMats: [], fadeMats: [], glowMats: [],
      x: sx, z: sz, groundY: 0, groundYTarget: 0,
      yaw: 0, yawTarget: 0, hasYawTarget: false,
      age: 0, duration, fadeIn, fadeOut, state: 'in', gone: false,
      pathX, pathZ, pathY, pathLen: n, pathIdx: 0, pathDir: 1,
      loop: opts.loop === true, pingPong: opts.pingPong === true,
      facePlayer: opts.facePlayer === true || (fromPlayer && opts.facePlayer !== false),
      fromPlayer, mode: n ? 'path' : (fromPlayer ? 'approach' : 'hover'),
      speed: cfg.speed * (Number.isFinite(opts.speed) ? opts.speed : 1),
      hoverBase: 0.1 + cfg.float * 0.85,
      standoff: 1.65 + cfg.scale * 0.2,
      phase: hash01(id, this._spawnSerial * 17 + 1) * TAU,
      eyeMul: style.eyeMul, moving: false, spin: 0,
    };
    g.groundY = Number.isFinite(opts.y) ? opts.y : (n && Number.isFinite(pathY[0]) ? pathY[0] : 0);
    g.groundYTarget = g.groundY;
    let yaw0 = (DEFAULT_SPAWN[id] || {}).yaw || 0;
    if (n) {
      const ti = n > 1 && Math.hypot(pathX[0] - sx, pathZ[0] - sz) < 0.15 ? 1 : 0;
      yaw0 = Math.atan2(pathX[ti] - sx, pathZ[ti] - sz);
    }
    if (fromPlayer || g.facePlayer) yaw0 = Math.atan2(px - sx, pz - sz);
    g.yaw = yaw0; g.yawTarget = yaw0; const matSet = makeGhostMaterials(cfg.palette, style);
    g.mats = matSet.mats; g.allMats = matSet.allMats; g.fadeMats = matSet.fadeMats;
    g.glowMats = matSet.glowMats; g.group.name = 'ghost:' + id; buildGhostModel(g, this._geos);
    g.group.position.set(sx, g.groundY + g.hoverBase, sz); this.scene.add(g.group); this._ghosts.push(g);
    this._byId.set(id, g); this._ids.push(id); this._spawnSerial++;
    this._emit('ghost-spawn', { id });
    return true;
  }
  update(dt, time, playerPos, camera) {
    if (this._disposed) { this._result.strength = 0; return this._result; }
    if (!(dt > 0)) dt = 0; else if (dt > 0.1) dt = 0.1;
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      this._lastPlayer.x = playerPos.x; this._lastPlayer.z = playerPos.z;
    }
    if (camera) this._camera = camera;
    const px = this._lastPlayer.x, pz = this._lastPlayer.z; const pRoom = roomAt(px, pz); let strength = 0;
    for (let i = this._ghosts.length - 1; i >= 0; i--) {
      const g = this._ghosts[i]; g.age += dt;
      if (g.age >= g.duration) { this._removeGhost(g, true); continue; }
      let fade = 1;
      if (g.age < g.fadeIn) { g.state = 'in'; fade = clamp01(g.age / g.fadeIn); }
      else if (g.age > g.duration - g.fadeOut) { g.state = 'out'; fade = clamp01((g.duration - g.age) / g.fadeOut); }
      else g.state = 'live';
      const flick = g.state === 'in' ? 0.5 + 0.5 * Math.abs(Math.sin(time * 41 + g.phase * 3))
        : g.state === 'out' ? 0.72 + 0.28 * Math.abs(Math.sin(time * 33 + g.phase * 5))
          : 0.93 + 0.07 * Math.sin(time * 9.3 + g.phase);
      const alpha = fade * flick; const fm = g.fadeMats;
      for (let m = 0; m < fm.length; m++) fm[m].opacity = fm[m].userData.baseOpacity * alpha;
      const gm = g.glowMats; const pulse = 0.86 + 0.14 * Math.sin(time * 5.3 + g.phase * 2);
      for (let m = 0; m < gm.length; m++) gm[m].opacity = gm[m].userData.baseOpacity * alpha * pulse;
      updateParticles(g, time); g.moving = false;
      if (g.mode === 'path') {
        if (g.pathIdx < g.pathLen) {
          const tx = g.pathX[g.pathIdx], tz = g.pathZ[g.pathIdx]; let dx = tx - g.x, dz = tz - g.z;
          const d = Math.sqrt(dx * dx + dz * dz);
          if (d <= 0.12) {
            const py = g.pathY[g.pathIdx];
            if (Number.isFinite(py)) g.groundYTarget = py;
            advancePath(g);
          } else {
            const step = Math.min(d, g.speed * dt); dx /= d; dz /= d; g.x += dx * step; g.z += dz * step;
            g.yawTarget = Math.atan2(dx, dz); g.hasYawTarget = true;
            g.moving = step > 0.0004;
          }
        }
      } else if (g.mode === 'approach') {
        let dx = px - g.x, dz = pz - g.z; const d = Math.sqrt(dx * dx + dz * dz);
        if (d > g.standoff) {
          const step = Math.min(d - g.standoff, g.speed * 0.8 * dt);
          if (step > 0) { dx /= d; dz /= d; g.x += dx * step; g.z += dz * step; g.moving = step > 0.0004; }
        }
        g.yawTarget = Math.atan2(px - g.x, pz - g.z); g.hasYawTarget = true;
      }
      if (!g.moving && g.facePlayer) { g.yawTarget = Math.atan2(px - g.x, pz - g.z); g.hasYawTarget = true; }
      if (g.hasYawTarget) g.yaw += wrapPi(g.yawTarget - g.yaw) * (1 - Math.exp(-6.5 * dt));
      g.groundY += (g.groundYTarget - g.groundY) * (1 - Math.exp(-2.2 * dt));
      const bob = animateGhost(g, dt, time); const pop = 0.82 + 0.18 * easeOutCubic(fade);
      g.group.scale.setScalar(pop);
      g.group.position.set(
        g.x + Math.sin(time * 0.6 + g.phase) * 0.03,
        g.groundY + g.hoverBase + bob - (1 - fade) * 0.16,
        g.z + Math.cos(time * 0.5 + g.phase) * 0.025,
      );
      const cam = this._camera;
      if (cam) {
        const bb = g.billboards;
        for (let b = 0; b < bb.length; b++) bb[b].quaternion.copy(cam.quaternion);
      }
      const dxp = g.x - px, dzp = g.z - pz; const pdist = Math.sqrt(dxp * dxp + dzp * dzp);
      let prox = 1 - clamp01((pdist - 2.2) / 8.3);
      if (pRoom) { const gr = roomAt(g.x, g.z); if (gr && gr !== pRoom) prox *= 0.22; }
      const notice = fade * (0.24 + 0.76 * prox) * (0.55 + 0.45 * Math.min(1, g.cfg.weight / 0.25));
      if (notice > strength) strength = notice;
    }
    this._result.strength = strength > 1 ? 1 : strength; return this._result;
  }
  _removeGhost(g, emit) {
    if (g.gone) return;
    g.gone = true; const i = this._ghosts.indexOf(g);
    if (i >= 0) this._ghosts.splice(i, 1);
    if (this._byId.get(g.id) === g) this._byId.delete(g.id);
    const j = this._ids.indexOf(g.id);
    if (j >= 0) this._ids.splice(j, 1);
    this.scene.remove(g.group);
    if (g.particles && g.particles.geometry) g.particles.geometry.dispose();
    for (let m = 0; m < g.allMats.length; m++) g.allMats[m].dispose();
    g.allMats.length = 0;
    if (emit) this._emit('ghost-gone', { id: g.id });
  }
  clear() {
    if (this._disposed) return;
    const list = this._ghosts.slice();
    for (let i = 0; i < list.length; i++) this._removeGhost(list[i], true);
    this._result.strength = 0;
  }
  dispose() {
    if (this._disposed) return;
    const list = this._ghosts.slice();
    for (let i = 0; i < list.length; i++) this._removeGhost(list[i], false);
    this._disposed = true;
    for (const key in this._geos) this._geos[key].dispose();
    this._geos = null; this._result.strength = 0;
  }
}
