// miniGhost · js/entities/cat-model.js
// Модель, материалы, анимация и эффекты кота Уголька (вынесено из cat.js, чтобы держать файлы ≤ 800 строк).
//
// Экспорт:
//   buildCatModel(cat)        — собрать группу кота, геометрии и материалы (cat.group, cat.parts, cat._geos, cat._mats);
//   animateCat(cat, dt, time) — процедурная анимация по cat.state: ходьба, бег, сидение, крадущийся шаг,
//                               прыжок, еда, поглаживание (жмурение, дрожь мурчания), моргание, уши, хвост;
//   createCatFx(cat)          — пул сердечек и искр для поглаживания (4 + 4, создаются один раз);
//   spawnCatHearts(cat)       — запустить сердечки/искры (вызывается из CastleCat.pet());
//   updateCatFx(cat, dt)      — шаг пула эффектов (вызывается из CastleCat.update()).
//
// Модель: чёрная шерсть (MeshPhong — ловит тёплый свет), светлая грудка/лапки/кончик хвоста,
// янтарные глаза с вертикальными зрачками и аддитивным свечением, красный ошейник с бубенцом.
// Локальный «вперёд» — +Z, основание лап на y=0; группа масштабируется CAT_SCALE.
// В анимации нет аллокаций: только запись в свойства заранее собранных узлов.

import * as THREE from 'three';
import { CAT } from '../core/config.js';

const TAU = Math.PI * 2;
const CAT_SCALE = 0.86;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function damp(cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); }
function wrapPi(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }

// =====================================================================================
// Геометрии и материалы кота.
// =====================================================================================
// Геометрии и материалы кота.
// =====================================================================================
function makeGlowDiscGeometry(segments) {
  const geo = new THREE.CircleGeometry(1, segments);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = 1 - Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)));
    colors[i * 3] = v; colors[i * 3 + 1] = v; colors[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Сердечко для эффекта поглаживания: плоский низкополигональный контур.
function makeHeartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.38);
  s.bezierCurveTo(0.18, 0.72, 0.68, 0.58, 0.6, 0.16);
  s.bezierCurveTo(0.54, -0.14, 0.18, -0.34, 0, -0.58);
  s.bezierCurveTo(-0.18, -0.34, -0.54, -0.14, -0.6, 0.16);
  s.bezierCurveTo(-0.68, 0.58, -0.18, 0.72, 0, 0.38);
  return new THREE.ShapeGeometry(s, 6);
}

function buildCatGeos() {
  return {
    body: new THREE.IcosahedronGeometry(1, 1),
    sphere: new THREE.IcosahedronGeometry(1, 1),
    sphereLo: new THREE.IcosahedronGeometry(1, 0),
    head: new THREE.IcosahedronGeometry(1, 1),
    ear: new THREE.ConeGeometry(1, 1, 4, 1, false),
    eye: new THREE.SphereGeometry(1, 8, 6),
    pupil: new THREE.BoxGeometry(1, 1, 1),
    box: new THREE.BoxGeometry(1, 1, 1),
    tube: new THREE.CylinderGeometry(1, 1, 1, 6, 1, false),
    taper: new THREE.CylinderGeometry(0.72, 1, 1, 6, 1, false),
    torus: new THREE.TorusGeometry(1, 0.16, 4, 12),
    octa: new THREE.OctahedronGeometry(1, 0),
    glowDisc: makeGlowDiscGeometry(10),
    heart: makeHeartGeometry(),
    spark: new THREE.OctahedronGeometry(1, 0),
  };
}

function buildCatMats() {
  return {
    // Чуть светлее, чем CAT.coat: чистый #18181b в тёмных комнатах читался бы как силуэт.
    // Оттенок остаётся чёрным (сине-графитовым), просто ловит свет и блики.
    coat: new THREE.MeshPhongMaterial({
      color: new THREE.Color(CAT.coat).lerp(new THREE.Color('#3d4050'), 0.42), emissive: new THREE.Color('#13131b'),
      specular: new THREE.Color('#7378a0'), shininess: 30, flatShading: true,
    }),
    cream: new THREE.MeshLambertMaterial({ color: new THREE.Color(CAT.chest), emissive: new THREE.Color('#3a372e'), flatShading: true }),
    eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(CAT.eyes), toneMapped: false, fog: false }),
    pupil: new THREE.MeshBasicMaterial({ color: new THREE.Color('#09090c'), toneMapped: false }),
    glint: new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6dc'), toneMapped: false }),
    eyeGlow: new THREE.MeshBasicMaterial({
      color: new THREE.Color(CAT.eyes), vertexColors: true, transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
    }),
    nose: new THREE.MeshLambertMaterial({ color: new THREE.Color('#d18895'), emissive: new THREE.Color('#3a1e24'), flatShading: true }),
    innerEar: new THREE.MeshLambertMaterial({ color: new THREE.Color('#b67a86'), emissive: new THREE.Color('#3a1e24'), flatShading: true }),
    whisker: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ece4d4'), transparent: true, opacity: 0.55, toneMapped: false, fog: false }),
    collar: new THREE.MeshLambertMaterial({ color: new THREE.Color('#7a2f38'), emissive: new THREE.Color('#1a090c'), flatShading: true }),
    bell: new THREE.MeshPhongMaterial({ color: new THREE.Color('#e2b658'), emissive: new THREE.Color('#3b2a0c'), specular: new THREE.Color('#fff2c0'), shininess: 46, flatShading: true }),
  };
}

// Меш-деталь: позиция/масштаб/поворот при сборке модели.
function part(parent, geo, mat, o) {
  const m = new THREE.Mesh(geo, mat);
  o = o || {};
  m.position.set(o.x || 0, o.y || 0, o.z || 0);
  m.scale.set(o.sx == null ? 1 : o.sx, o.sy == null ? 1 : o.sy, o.sz == null ? 1 : o.sz);
  m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  if (o.order != null) m.renderOrder = o.order;
  parent.add(m);
  return m;
}

// Сборка модели Уголька. Локальный «вперёд» — +Z, основание лап на y=0.
// Модель — набор низкополигональных примитивов; анимируются только группы-конечности и голова.
function buildCatModelInto(cat, G, M) {
  const P = cat.parts = {};
  const group = new THREE.Group();
  group.name = 'cat:ugolek';
  group.scale.setScalar(CAT_SCALE);
  cat.group = group;
  const rig = new THREE.Group();
  group.add(rig);
  P.rig = rig;
  // Туловище, крестец, грудка, шея.
  part(rig, G.body, M.coat, { y: 0.33, z: -0.02, sx: 0.19, sy: 0.185, sz: 0.33 });
  part(rig, G.sphere, M.coat, { y: 0.31, z: -0.2, sx: 0.155, sy: 0.15, sz: 0.17 });
  part(rig, G.sphereLo, M.coat, { y: 0.35, z: 0.21, sx: 0.15, sy: 0.16, sz: 0.14 });
  part(rig, G.sphere, M.cream, { y: 0.29, z: 0.3, sx: 0.105, sy: 0.12, sz: 0.075 });
  part(rig, G.sphereLo, M.coat, { y: 0.455, z: 0.25, sx: 0.115, sy: 0.11, sz: 0.115 });
  // Красный ошейник и латунный бубенец.
  part(rig, G.torus, M.collar, { y: 0.455, z: 0.255, sx: 0.118, sy: 0.118, sz: 0.118, rx: -0.5, order: 2 });
  P.bell = part(rig, G.sphere, M.bell, { y: 0.385, z: 0.335, sx: 0.032, sy: 0.036, sz: 0.032 });
  // Голова.
  const head = new THREE.Group();
  head.position.set(0, 0.565, 0.31);
  rig.add(head);
  P.head = head;
  part(head, G.head, M.coat, { z: 0.02, sx: 0.165, sy: 0.15, sz: 0.155 });
  part(head, G.sphere, M.coat, { x: -0.085, y: -0.045, z: 0.075, sx: 0.075, sy: 0.068, sz: 0.075 });
  part(head, G.sphere, M.coat, { x: 0.085, y: -0.045, z: 0.075, sx: 0.075, sy: 0.068, sz: 0.075 });
  part(head, G.sphere, M.cream, { y: -0.05, z: 0.132, sx: 0.067, sy: 0.05, sz: 0.059 });
  part(head, G.sphere, M.cream, { y: -0.08, z: 0.108, sx: 0.042, sy: 0.036, sz: 0.04 });
  part(head, G.octa, M.nose, { y: -0.022, z: 0.19, sx: 0.03, sy: 0.024, sz: 0.024 });
  // Уши: чёрные конусы с розовой внутренней частью.
  P.earL = part(head, G.ear, M.coat, { x: -0.095, y: 0.145, z: -0.005, sx: 0.078, sy: 0.15, sz: 0.06, rz: 0.24, rx: -0.12 });
  P.earR = part(head, G.ear, M.coat, { x: 0.095, y: 0.145, z: -0.005, sx: 0.078, sy: 0.15, sz: 0.06, rz: -0.24, rx: -0.12 });
  part(head, G.ear, M.innerEar, { x: -0.095, y: 0.138, z: 0.014, sx: 0.045, sy: 0.095, sz: 0.035, rz: 0.24, rx: -0.12 });
  part(head, G.ear, M.innerEar, { x: 0.095, y: 0.138, z: 0.014, sx: 0.045, sy: 0.095, sz: 0.035, rz: -0.24, rx: -0.12 });
  // Янтарные глаза: яблоко, вертикальный зрачок, блик и аддитивное свечение вокруг.
  for (let s = -1; s <= 1; s += 2) {
    P[s < 0 ? 'eyeL' : 'eyeR'] = part(head, G.eye, M.eye, { x: s * 0.072, y: 0.028, z: 0.148, sx: 0.046, sy: 0.053, sz: 0.03, order: 3 });
    P[s < 0 ? 'pupilL' : 'pupilR'] = part(head, G.pupil, M.pupil, { x: s * 0.072, y: 0.028, z: 0.173, sx: 0.019, sy: 0.064, sz: 0.014, order: 4 });
    part(head, G.eye, M.glint, { x: s * 0.072 - 0.014, y: 0.048, z: 0.183, sx: 0.008, sy: 0.008, sz: 0.006, order: 5 });
    part(head, G.glowDisc, M.eyeGlow, { x: s * 0.072, y: 0.028, z: 0.164, sx: 0.115, sy: 0.1, order: 2 });
  }
  // Усы: по три тонких штриха с каждой стороны.
  for (let s = -1; s <= 1; s += 2) {
    for (let k = 0; k < 3; k++) {
      part(head, G.box, M.whisker, {
        x: s * 0.115, y: -0.05 + (k - 1) * 0.015, z: 0.155, sx: 0.15, sy: 0.003, sz: 0.003,
        rz: s * (0.1 - k * 0.1), ry: s * 0.35,
      });
    }
  }
  // Лапы: передние и задние, с белыми носочками. Каждая — отдельная группа-качалка.
  const legDefs = [
    ['legFL', -0.098, 0.33, 0.205, false], ['legFR', 0.098, 0.33, 0.205, false],
    ['legBL', -0.112, 0.32, -0.205, true], ['legBR', 0.112, 0.32, -0.205, true],
  ];
  for (let i = 0; i < legDefs.length; i++) {
    const [name, lx, ly, lz, hind] = legDefs[i];
    const leg = new THREE.Group();
    leg.position.set(lx, ly, lz);
    rig.add(leg);
    P[name] = leg;
    if (hind) part(leg, G.sphere, M.coat, { y: -0.015, z: -0.01, sx: 0.08, sy: 0.115, sz: 0.125 });
    part(leg, G.taper, M.coat, { y: -0.08, sx: 0.046, sy: 0.18, sz: 0.046 });
    part(leg, G.taper, M.coat, { y: -0.2, sx: 0.036, sy: 0.16, sz: 0.036 });
    part(leg, G.sphere, M.cream, { y: hind ? -0.272 : -0.285, z: 0.024, sx: 0.058, sy: 0.038, sz: 0.078 });
  }
  // Хвост: пять сужающихся сегментов-цепочек; последний — светлый кончик.
  const tailSegs = [];
  let parent = rig;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.4 : 0, i === 0 ? -0.32 : -0.105);
    seg.rotation.x = i === 0 ? 0.62 : -0.24;
    parent.add(seg);
    part(seg, G.taper, i === 4 ? M.cream : M.coat, {
      z: -0.055, sx: 0.038 - i * 0.005, sy: 0.115, sz: 0.038 - i * 0.005, rx: -Math.PI / 2,
    });
    tailSegs.push(seg);
    parent = seg;
  }
  P.tailRoot = tailSegs[0];
  P.tailSegs = tailSegs;
  return group;
}

// Точка входа: создать геометрии/материалы и собрать модель (вызывается из CastleCat).
export function buildCatModel(cat) {
  cat._geos = buildCatGeos();
  cat._mats = buildCatMats();
  buildCatModelInto(cat, cat._geos, cat._mats);
}

// =====================================================================================
// Пул эффектов поглаживания: сердечки и искры.
// =====================================================================================

// Создать пул: 4 сердечка (ShapeGeometry) + 4 искры (октаэдры) с личными аддитивными материалами.
// Меши — дети cat.group, поэтому летят вместе с котом; ориентацию на игрока задаёт updateCatFx.
export function createCatFx(cat) {
  const G = cat._geos;
  cat._hearts = [];
  cat._sparks = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8fb0'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(G.heart, mat);
    mesh.visible = false; mesh.renderOrder = 20; mesh.frustumCulled = false;
    cat.group.add(mesh);
    cat._hearts.push({ mesh, mat, active: false, age: 0, life: 1, vx: 0, vy: 0, vz: 0 });
  }
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe6a0'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(G.spark, mat);
    mesh.visible = false; mesh.renderOrder = 21; mesh.frustumCulled = false;
    cat.group.add(mesh);
    cat._sparks.push({ mesh, mat, active: false, age: 0, life: 1, vx: 0, vy: 0, vz: 0 });
  }
}

// =====================================================================================
// Анимация по состоянию кота.
// =====================================================================================
export function animateCat(cat, dt, time) {
  const P = cat.parts;
  const st = cat.state;
  const speed = cat._moveSpeed;
  const moving = speed > 0.08;
  const runK = clamp01((speed - 1.3) / 1.7);
  if (moving) cat._gait += dt * (5.0 + speed * 4.6);
  const gait = cat._gait;
  let sitT = 0, eatT = 0, crouchT = 0, happyT = 0;
  if (st === 'pet') { sitT = 1; happyT = 1; }
  else if (st === 'eat') eatT = 1;
  else if (st === 'alert') crouchT = 0.65;
  else if (st === 'stalk') crouchT = 1;
  else if (st === 'chase') crouchT = 0.12;
  else if (st === 'follow') { if (cat._playerDist < 1.4) sitT = 1; }
  else if (st === 'wait') sitT = cat.waitTimer > 0.5 ? 0.9 : 0;
  cat._sit = damp(cat._sit, sitT, 8, dt);
  cat._eat = damp(cat._eat, eatT, 7, dt);
  cat._crouch = damp(cat._crouch, crouchT, 9, dt);
  cat._happy = damp(cat._happy, happyT, 9, dt);
  const sit = cat._sit, eat = cat._eat, crouch = cat._crouch, happy = cat._happy;
  let pt = 0, jump = 0;
  if (st === 'pounce') { pt = clamp01(cat._pounceT / cat._pounceDur); jump = Math.sin(Math.PI * pt); }
  // Лапы: маятник в такт шагам; в сидячей позе задние поджаты; в прыжке вытянуты вперёд/назад.
  const amp = moving ? 0.38 + 0.5 * runK : 0;
  const sw = Math.sin(gait), sw2 = Math.sin(gait + Math.PI);
  let flx = sw * amp * (1 - sit) * (1 - eat * 0.55) - 0.06 * sit;
  let frx = sw2 * amp * (1 - sit) * (1 - eat * 0.55) - 0.06 * sit;
  let blx = sw2 * amp * 0.9 * (1 - sit) + 1.05 * sit;
  let brx = sw * amp * 0.9 * (1 - sit) + 1.05 * sit;
  if (st === 'pounce') { flx = -1.25 * jump; frx = -1.1 * jump; blx = 1.05 * jump; brx = 0.95 * jump; }
  P.legFL.rotation.x = flx; P.legFR.rotation.x = frx; P.legBL.rotation.x = blx; P.legBR.rotation.x = brx;
  // Корпус: наклон вперёд в беге, приседание, наклон к миске, подпрыгивание, дрожь мурчания.
  const bob = moving ? Math.abs(Math.sin(gait)) * (0.016 + 0.022 * runK) : Math.sin(time * 1.6) * 0.006 * (1 - sit);
  let rigY = bob - 0.085 * sit - 0.075 * crouch - 0.185 * eat + jump * 0.42;
  let rigX = -0.32 * sit - 0.03 * crouch + 0.35 * eat + 0.07 * runK - jump * 0.3 + 0.3 * pt * pt;
  let rigZ = Math.sin(gait) * 0.03 * amp + Math.sin(time * 1.3) * 0.018 * (1 - moving);
  if (happy > 0.01) { rigZ += Math.sin(time * 52) * 0.0035 * happy; rigY += Math.sin(time * 52) * 0.0012 * happy; }
  P.rig.position.y = rigY; P.rig.rotation.x = rigX; P.rig.rotation.z = rigZ;
  // Голова: при ласке/следовании смотрит на игрока, в беге слегка покачивается.
  let headYawT = 0;
  if (st === 'pet' || st === 'follow') headYawT = clamp(wrapPi(cat._lookYaw - cat.yaw), -0.75, 0.75);
  else if (moving) headYawT = Math.sin(gait * 0.5) * 0.06;
  cat._headYaw = damp(cat._headYaw, headYawT, 6, dt);
  P.head.rotation.y = cat._headYaw;
  let headX = 0.03 + 0.9 * eat + 0.1 * crouch - 0.06 * sit - 0.1 * happy;
  if (st === 'pounce') headX = -0.12 + 0.3 * pt;
  if (st === 'pet') headX = -0.16;
  P.head.rotation.x = headX;
  P.head.rotation.z = 0.22 * happy + Math.sin(time * 1.1) * 0.025 * (1 - moving);
  P.head.position.y = 0.565 - 0.05 * crouch - 0.05 * eat + 0.02 * happy;
  // Глаза: моргание, блаженное жмурение при ласке, расширенные зрачки в охоте.
  const blink = cat._blink > 0 ? 0.14 : 1;
  const squint = 1 - 0.78 * happy;
  const eyeY = 0.053 * blink * squint;
  P.eyeL.scale.set(0.046, eyeY, 0.03); P.eyeR.scale.set(0.046, eyeY, 0.03);
  const hunt = st === 'alert' || st === 'stalk' || st === 'chase' || st === 'pounce';
  const pupilW = hunt ? 1.45 : 1;
  P.pupilL.scale.set(0.019 * pupilW, 0.064 * blink * squint, 0.014);
  P.pupilR.scale.set(0.019 * pupilW, 0.064 * blink * squint, 0.014);
  // Уши: поджаты в крадущемся шаге и при ласке, дёргаются время от времени.
  const twitch = (Math.sin(time * 1.7 + 0.3) > 0.985) ? Math.sin(time * 46) * 0.16 : 0;
  const earBack = -0.35 * crouch - 0.3 * happy;
  P.earL.rotation.x = -0.12 + earBack;
  P.earR.rotation.x = -0.12 + earBack + (hunt ? Math.sin(time * 22) * 0.03 : 0);
  P.earL.rotation.z = 0.24 + twitch;
  P.earR.rotation.z = -0.24 - twitch;
  // Хвост: спокойное покачивание, в беге вытянут, в ласке поднят и подрагивает.
  const wagAmp = (1 - 0.55 * runK) * (1 - 0.5 * crouch);
  P.tailRoot.rotation.y = Math.sin(time * 1.8 + 0.4) * 0.32 * wagAmp + Math.sin(gait * 0.5) * 0.16 * amp;
  P.tailRoot.rotation.x = 0.62 - 0.25 * sit + 0.35 * crouch + 0.3 * happy + 0.35 * jump - 0.15 * eat;
  for (let i = 1; i < 5; i++) {
    const seg = P.tailSegs[i];
    seg.rotation.y = Math.sin(time * 2.2 + i * 0.6) * 0.18 * wagAmp + Math.sin(gait * 0.5 + i) * 0.12 * amp;
    seg.rotation.z = Math.sin(time * 1.5 + i * 0.5) * 0.1 * wagAmp;
    seg.rotation.x = -0.24 + 0.05 * Math.sin(time * 1.2 + i * 0.4) - 0.16 * happy;
  }
  P.bell.position.y = 0.385 + Math.sin(gait) * 0.008 * amp - 0.02 * sit;
}

export function spawnCatHearts(cat) {
  const base = cat.petCount * 0.9;
  const localYaw = wrapPi(cat._lookYaw - cat.yaw);
  for (let i = 0; i < cat._hearts.length; i++) {
    const h = cat._hearts[i];
    const a = base + i * (TAU / cat._hearts.length);
    h.active = true; h.age = 0; h.life = 1.05 + i * 0.12;
    h.vx = Math.sin(a) * 0.3; h.vz = Math.cos(a) * 0.2 + 0.05; h.vy = 0.3 + 0.06 * (i % 2);
    h.mesh.position.set(Math.sin(a) * 0.1, 0.68 + (i % 2) * 0.05, 0.1 + Math.cos(a) * 0.06);
    h.mesh.scale.setScalar(0.08);
    h.mesh.rotation.set(0, localYaw, 0);
    h.mesh.visible = true; h.mat.opacity = 0.9;
  }
  for (let i = 0; i < cat._sparks.length; i++) {
    const s = cat._sparks[i];
    const a = base * 1.7 + i * (TAU / cat._sparks.length);
    s.active = true; s.age = 0; s.life = 0.55 + i * 0.08;
    s.vx = Math.sin(a) * 0.55; s.vz = Math.cos(a) * 0.4; s.vy = 0.42 + 0.08 * i;
    s.mesh.position.set(Math.sin(a) * 0.16, 0.7, 0.1 + Math.cos(a) * 0.1);
    s.mesh.scale.setScalar(0.028);
    s.mesh.visible = true; s.mat.opacity = 0.9;
  }
}

export function updateCatFx(cat, dt) {
  const localYaw = wrapPi(cat._lookYaw - cat.yaw);
  for (let i = 0; i < cat._hearts.length; i++) {
    const h = cat._hearts[i];
    if (!h.active) continue;
    h.age += dt;
    if (h.age >= h.life) { h.active = false; h.mesh.visible = false; continue; }
    const k = h.age / h.life;
    h.mesh.position.x += h.vx * dt; h.mesh.position.y += h.vy * dt; h.mesh.position.z += h.vz * dt;
    h.vy -= 0.25 * dt;
    h.mat.opacity = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.95;
    const s = 0.085 + 0.06 * k;
    h.mesh.scale.set(s, s, s);
    h.mesh.rotation.y = localYaw;
    h.mesh.rotation.z = Math.sin(h.age * 5 + i) * 0.25;
  }
  for (let i = 0; i < cat._sparks.length; i++) {
    const s = cat._sparks[i];
    if (!s.active) continue;
    s.age += dt;
    if (s.age >= s.life) { s.active = false; s.mesh.visible = false; continue; }
    const k = s.age / s.life;
    s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
    s.vy -= 0.9 * dt;
    s.mat.opacity = (1 - k) * 0.9;
    const sc = 0.03 * (1 - 0.5 * k);
    s.mesh.scale.set(sc, sc, sc);
    s.mesh.rotation.y += dt * 6;
  }
}
