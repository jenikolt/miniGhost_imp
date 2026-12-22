// miniGhost · js/entities/mice.js
// Мышиное царство замка: четыре шустрые мыши из нор MICE.holes (кухня ×2, трапезная, библиотека).
// Каждая мышка живёт своей жизнью: выглядывает из норы, бежит по безопасному route,
// замирает, грызёт и с писком удирает в нору от кота или игрока.
//
// Публичный API (docs/CONTRACT.md):
//   const mice = new MouseColony(scene, { onEvent });
//   mice.setCat(cat);
//   mice.update(dt, time, playerPos);
//   mice.getMice()  → [{ id, x, z, state }]  (живой массив, объекты переиспользуются);
//   mice.getState() → { total, hidden, out, peek, run, freeze, gnaw, flee, return, alert, fleeing, mood };
//   mice.reset(); mice.dispose();
//
// Состояния: hidden → peek → run → (freeze) → run → (gnaw | freeze → gnaw) → groom? → return → hidden;
// при угрозе — flee → hidden. Полный цикл занимает 15–25 с, у каждой мыши он свой (stagger + ГПСЧ).
// Скорости: run ≈ MICE.speed (1.6 м/с), flee ≈ 2.9 м/с, return ≈ 1.4 м/с.
// «Смелость» (bold) индивидуальна: влияет на паузы, длительность грызни и скорость.
// mood в getState(): 'calm' | 'uneasy' (кто-то замер/грызёт/выглядывает/умывается) | 'panic' (кто-то удирает).
// События: onEvent('peek', { id }), onEvent('squeak', { id, pitch? }), onEvent('flee', { id }).
// pitch у squeak — относительная высота (0.9–1.6): удобно для аудио-рандомизации.
// Угроза: игрок ближе ~1.5 м или кот ближе 2.2 м (в стойке/крадущемся шаге/погоне/прыжке — 5 м).
// Мышь в норе не выходит, если игрок или кот топчутся у норы; после побега прячется дольше.
// В update() нет аллокаций: все массивы, буферы и векторы созданы заранее.
// Ни PointLight, ни DOM, ни звука — только Three.js, config и математика.
//
// Схема жизни мыши (у каждой — свои таймеры и характер):
//
//   hidden ──(пауза 0.8–6 с)──▶ peek ──(0.8–1.7 с)──▶ run ──▶ freeze ──▶ run ...
//     ▲                                             │
//     │                                             ├─▶ gnaw ──▶ groom? ──┐
//     │                                             └─▶ freeze ──▶ gnaw ──┤
//     │                                                                  ▼
//     └──────────────── hidden ◀── return (назад по route) ◀─────────────┘
//
//   любое видимое состояние ──(игрок < 1.45 м / кот < 2.15 м, агрессивный кот < 5 м)──▶ flee ──▶ hidden
//
//   peek — тело выезжает из норы по нормали (nx, nz);  run/flee/return идут по точкам route;
//   freeze — замирает и вертит головой;  gnaw — грызёт с крошками;  groom — умывается лапкой.
//
// Все координаты — мировые метры. Модель смотрит вперёд по +Z; группа мыши стоит на y=0.

import * as THREE from 'three';
import { MICE, PLAYER } from '../core/config.js';

const TAU = Math.PI * 2;
const MOUSE_SCALE = MICE.size / 0.16;
const HOLE_INSET = 0.16;
const _catPos = new THREE.Vector3();

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function wrapPi(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }

// Маленький детерминированный ГПСЧ: поведение мышей воспроизводимо после reset().
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Имена состояний — строки, которые видит кот через getMice().
const ST = {
  HIDDEN: 'hidden', PEEK: 'peek', RUN: 'run', FREEZE: 'freeze', GNAW: 'gnaw', GROOM: 'groom', FLEE: 'flee', RETURN: 'return',
};

// Кот «заметен» для мышей, если он в стойке, крадётся, гонится или прыгает.
function isCatAggro(state) {
  return state === 'stalk' || state === 'chase' || state === 'pounce';
}

// Радиусы угроз и тайминги в одном месте — их удобно подгонять при балансе.
const THREAT = {
  playerNear: 1.45, playerPeek: 1.7, catNear: 2.0, catAggro: 2.4,
  holePlayer: 1.8, holeCat: 2.0, holeCatAggro: 2.8,
};
const TIMING = {
  peekMin: 0.8, peekVar: 0.9, runPause: 0.34, gnawChance: 0.64, groomChance: 0.35,
  hideMin: 2.0, hideVar: 3.2, hideFleeMin: 2.6, hideFleeVar: 3.6,
};

// Меш-деталь (как в ghosts.js): позиция/масштаб/поворот при сборке модели.
function part(parent, geo, mat, o) {
  const m = new THREE.Mesh(geo, mat);
  o = o || {};
  m.position.set(o.x || 0, o.y || 0, o.z || 0);
  m.scale.set(o.sx == null ? 1 : o.sx, o.sy == null ? 1 : o.sy, o.sz == null ? 1 : o.sz);
  m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  parent.add(m);
  return m;
}

// Общие низкополигональные геометрии колонии.
function buildMouseGeos() {
  return {
    body: new THREE.IcosahedronGeometry(1, 1),
    head: new THREE.IcosahedronGeometry(1, 1),
    sphereLo: new THREE.IcosahedronGeometry(1, 0),
    ear: new THREE.CircleGeometry(1, 8),
    eye: new THREE.SphereGeometry(1, 6, 4),
    nose: new THREE.OctahedronGeometry(1, 0),
    box: new THREE.BoxGeometry(1, 1, 1),
    tail: new THREE.CylinderGeometry(0.72, 1, 1, 5, 1, false),
  };
}

// Материалы: мышата должны читаться в тёмных комнатах, поэтому Lambert + лёгкий emissive.
function buildMouseMats() {
  const body = [];
  for (let i = 0; i < MICE.colors.length; i++) {
    const c = new THREE.Color(MICE.colors[i]);
    body.push(new THREE.MeshLambertMaterial({
      color: c, emissive: c.clone().multiplyScalar(0.2), flatShading: true, side: THREE.DoubleSide,
    }));
  }
  const lam = (color, emissiveK, extra) => new THREE.MeshLambertMaterial(Object.assign({
    color: new THREE.Color(color), emissive: new THREE.Color(color).multiplyScalar(emissiveK),
    flatShading: true, side: THREE.DoubleSide,
  }, extra || {}));
  return {
    body,
    belly: lam('#e6dccb', 0.2),
    ear: lam('#c98f8e', 0.22),
    feet: lam('#d8c6b6', 0.2),
    tail: lam('#b58e84', 0.2),
    nose: lam('#e09a9c', 0.28),
    crumb: lam('#e6cf8f', 0.25),
    eye: new THREE.MeshBasicMaterial({ color: new THREE.Color('#07090c'), toneMapped: false }),
    glint: new THREE.MeshBasicMaterial({ color: new THREE.Color('#f7f2e4'), toneMapped: false }),
    whisker: new THREE.MeshBasicMaterial({ color: new THREE.Color('#e9e0cd'), transparent: true, opacity: 0.72, toneMapped: false }),
  };
}

// Сборка одной мышки: тельце, голова с ушами-глазами-носом, лапки, хвост-цепочка, усы.
// Локальный «вперёд» — +Z; основание модели на y=0.
function buildMouseModel(m, G, mats, colorIndex) {
  const bodyMat = mats.body[colorIndex % mats.body.length];
  const group = new THREE.Group();
  group.name = 'mouse:' + m.id;
  m.group = group;
  const rig = new THREE.Group();
  group.add(rig);
  m.rig = rig;
  // Туловище, светлое брюшко и округлый крестец.
  part(rig, G.body, bodyMat, { y: 0.092, z: -0.012, sx: 0.072, sy: 0.07, sz: 0.108 });
  part(rig, G.body, mats.belly, { y: 0.06, z: 0.02, sx: 0.058, sy: 0.05, sz: 0.084 });
  part(rig, G.body, bodyMat, { y: 0.1, z: -0.07, sx: 0.06, sy: 0.062, sz: 0.06 });
  // Голова.
  const head = new THREE.Group();
  head.position.set(0, 0.112, 0.105);
  rig.add(head);
  m.head = head;
  part(head, G.head, bodyMat, { y: 0.008, z: 0.02, sx: 0.052, sy: 0.05, sz: 0.058 });
  part(head, G.sphereLo, bodyMat, { y: -0.008, z: 0.064, sx: 0.03, sy: 0.027, sz: 0.04 });
  part(head, G.nose, mats.nose, { y: -0.004, z: 0.103, sx: 0.013, sy: 0.011, sz: 0.013 });
  // Уши: наружные кружки и розовая серединка.
  for (let s = -1; s <= 1; s += 2) {
    part(head, G.ear, bodyMat, { x: s * 0.036, y: 0.052, z: 0.0, sx: 0.037, sy: 0.037, sz: 0.037, rx: -0.12, ry: s * 0.5 });
    part(head, G.ear, mats.ear, { x: s * 0.036, y: 0.052, z: 0.005, sx: 0.025, sy: 0.025, sz: 0.025, rx: -0.12, ry: s * 0.5 });
  }
  // Глаза-бусины с крошечным бликом.
  for (let s = -1; s <= 1; s += 2) {
    part(head, G.eye, mats.eye, { x: s * 0.031, y: 0.022, z: 0.069, sx: 0.0115, sy: 0.0115, sz: 0.0115 });
    part(head, G.eye, mats.glint, { x: s * 0.031 - 0.0035, y: 0.026, z: 0.079, sx: 0.0032, sy: 0.0032, sz: 0.0032 });
  }
  // Усы: четыре тонких штриха по бокам мордочки.
  for (let s = -1; s <= 1; s += 2) {
    part(head, G.box, mats.whisker, { x: s * 0.052, y: 0.008, z: 0.074, sx: 0.07, sy: 0.0028, sz: 0.0028, rz: s * 0.16, ry: s * 0.32 });
    part(head, G.box, mats.whisker, { x: s * 0.05, y: -0.004, z: 0.07, sx: 0.06, sy: 0.0028, sz: 0.0028, rz: -s * 0.06, ry: s * 0.3 });
  }
  // Пухлые щёчки и крошки у рта (крошки видны только во время грызни).
  for (let s = -1; s <= 1; s += 2) {
    part(head, G.sphereLo, mats.belly, { x: s * 0.036, y: -0.014, z: 0.055, sx: 0.026, sy: 0.022, sz: 0.026 });
  }
  m.crumbs = [];
  m.crumbs.push(part(head, G.sphereLo, mats.crumb, { x: 0.012, y: -0.03, z: 0.108, sx: 0.007, sy: 0.007, sz: 0.007 }));
  m.crumbs.push(part(head, G.sphereLo, mats.crumb, { x: -0.016, y: -0.036, z: 0.1, sx: 0.005, sy: 0.005, sz: 0.005 }));
  m.crumbs[0].visible = false; m.crumbs[1].visible = false;
  // Лапки (4 шт.): перебирают при беге, стоят при замирании.
  m.feet = [];
  const footSpots = [[-0.04, 0.052], [0.04, 0.052], [-0.046, -0.062], [0.046, -0.062]];
  for (let i = 0; i < 4; i++) {
    m.feet.push(part(rig, G.box, mats.feet, { x: footSpots[i][0], y: 0.014, z: footSpots[i][1], sx: 0.025, sy: 0.014, sz: 0.044 }));
  }
  // Хвост: цепочка из четырёх сужающихся сегментов, чтобы он красиво вилял.
  m.tail = [];
  let parent = rig;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.085 : 0, i === 0 ? -0.098 : -0.072);
    parent.add(seg);
    part(seg, G.tail, mats.tail, { z: -0.036, sx: 0.012 - i * 0.002, sy: 0.075, sz: 0.012 - i * 0.002, rx: -Math.PI / 2 });
    m.tail.push(seg);
    parent = seg;
  }
  group.scale.setScalar(MOUSE_SCALE);
  return group;
}

// Анимация мышки по состоянию. Никаких аллокаций: только свойства уже собранных узлов.
function animateMouse(m, time) {
  const t = time + m.phase;
  const rig = m.rig;
  const head = m.head;
  const feet = m.feet;
  const tail = m.tail;
  let bob = 0;
  let lean = 0;
  let headX = 0;
  let headZ = 0;
  let stepFreq = 0;
  let tailCurl = 0.08;
  let tailWag = 0.12;
  let tailLift = 0.12;
  if (m.state === ST.RUN || m.state === ST.FLEE || m.state === ST.RETURN) {
    stepFreq = m.state === ST.FLEE ? 25 : m.state === ST.RUN ? 19 : 13;
    bob = Math.abs(Math.sin(t * stepFreq * 0.5)) * 0.012;
    lean = m.state === ST.FLEE ? 0.1 : 0.05;
    headX = -0.06;
    headZ = Math.sin(t * stepFreq * 0.5) * 0.05;
    tailWag = m.state === ST.FLEE ? 0.2 : 0.32;
    tailCurl = 0.05;
    tailLift = 0.06;
    for (let i = 0; i < 4; i++) {
      const ph = t * stepFreq + i * 1.7;
      feet[i].rotation.x = Math.sin(ph) * 0.75;
      feet[i].position.y = 0.014 + Math.max(0, Math.sin(ph)) * 0.009;
    }
  } else if (m.state === ST.GROOM) {
    // Умывается: передние лапки у мордочки, голова покачивается.
    bob = Math.sin(t * 7) * 0.0015;
    headX = 0.12 + Math.sin(t * 11) * 0.1;
    headZ = 0.16 + Math.sin(t * 9.5) * 0.14;
    tailCurl = 0.5; tailWag = 0.22; tailLift = 0.32;
    feet[0].rotation.x = -1.05 + Math.sin(t * 12) * 0.25; feet[0].position.y = 0.058 + Math.sin(t * 12) * 0.016;
    feet[1].rotation.x = -0.95 + Math.sin(t * 11 + 0.7) * 0.22; feet[1].position.y = 0.054 + Math.sin(t * 11 + 0.7) * 0.014;
  } else if (m.state === ST.GNAW) {
    bob = Math.sin(t * 24) * 0.0025;
    headX = 0.24 + Math.sin(t * 21) * 0.16;
    headZ = Math.sin(t * 5.2) * 0.09;
    tailCurl = 0.5;
    tailWag = 0.28;
    tailLift = 0.3;
    for (let i = 0; i < 4; i++) feet[i].rotation.x *= 0.8;
  } else if (m.state === ST.FREEZE) {
    headX = -0.12 + Math.sin(t * 3.2) * 0.05;
    headZ = Math.sin(t * 2.3) * 0.28;
    bob = Math.sin(t * 8) * 0.0012;
    tailCurl = 0.25;
    tailWag = 0.08;
    tailLift = 0.24;
  } else if (m.state === ST.PEEK) {
    headX = 0.05 + Math.sin(t * 4.2) * 0.05;
    headZ = Math.sin(t * 2.6) * 0.34;
    tailCurl = 0.4;
    tailWag = 0.16;
    tailLift = 0.32;
  } else {
    bob = Math.sin(t * 2.2) * 0.002;
    tailCurl = 0.45;
    tailWag = 0.1;
    tailLift = 0.3;
  }
  // Крошки появляются только при грызне и подпрыгивают в такт укусам.
  if (m.crumbs) {
    const gnaw = m.state === ST.GNAW;
    m.crumbs[0].visible = gnaw; m.crumbs[1].visible = gnaw;
    if (gnaw) {
      m.crumbs[0].position.y = -0.03 + Math.abs(Math.sin(t * 13)) * 0.012;
      m.crumbs[1].position.y = -0.036 + Math.abs(Math.sin(t * 13 + 1.3)) * 0.01;
    }
  }
  rig.position.y = bob;
  rig.rotation.x = lean;
  head.rotation.x = headX;
  head.rotation.z = headZ;
  for (let i = 0; i < 4; i++) {
    if (m.state === ST.GNAW || m.state === ST.FREEZE || m.state === ST.PEEK || m.state === ST.HIDDEN) {
      feet[i].rotation.x *= 0.82;
      feet[i].position.y += (0.014 - feet[i].position.y) * 0.4;
    }
    tail[i].rotation.y = Math.sin(t * (3.2 + m.phase) + i * 0.75) * tailWag;
    tail[i].rotation.x = tailLift + tailCurl * 0.35 + Math.sin(t * 1.7 + i * 0.5) * 0.06;
  }
}

// --- Колония мышей ------------------------------------------------------------------

// Колония: владеет геометрией, материалами и группами всех мышей; создаётся один раз.
// Модели не используют свет и не создают объектов в update — только читают config.MICE.
export class MouseColony {
  // scene — THREE.Scene; onEvent(type, payload) — необязательный колбэк событий.
  // Кол-во мышей = числу нор MICE.holes (4), но не больше MICE.max.
  constructor(scene, { onEvent } = {}) {
    this.scene = scene;
    this.onEvent = typeof onEvent === 'function' ? onEvent : null;
    this._geos = buildMouseGeos();
    this._mats = buildMouseMats();
    this._mice = [];
    this._out = [];
    this._state = {
      total: 0, hidden: 0, out: 0, peek: 0, run: 0, freeze: 0, gnaw: 0, groom: 0, flee: 0, return: 0,
      alert: 0, fleeing: 0, mood: 'calm',
    };
    this._cat = null;
    this._lastPlayer = { x: PLAYER.spawn.x, z: PLAYER.spawn.z };
    this._seed = 0x51C0FFEE;
    this._rng = makeRng(this._seed);
    this._disposed = false;
    const count = Math.min(MICE.holes.length, MICE.max);
    for (let i = 0; i < count; i++) {
      const hole = MICE.holes[i];
      const route = [];
      for (let k = 0; k < hole.route.length; k++) route.push([hole.route[k][0], hole.route[k][1]]);
      const m = {
        id: hole.id, hole, route, colorIndex: i,
        phase: i * 1.37,
        speedMul: 0.9 + this._rng() * 0.28,
        bold: 0.55 + this._rng() * 0.6,
        x: hole.x, z: hole.z, yaw: Math.atan2(hole.nx, hole.nz), targetYaw: 0,
        state: ST.HIDDEN, timer: 0, peekDur: 1, routeIndex: 0, fleeIndex: -1, squeakTimer: 0,
        group: null, rig: null, head: null, feet: [], tail: [],
      };
      m.targetYaw = m.yaw;
      buildMouseModel(m, this._geos, this._mats, i);
      this.scene.add(m.group);
      this._mice.push(m);
      this._out.push({ id: m.id, x: hole.x, z: hole.z, state: ST.HIDDEN });
    }
    this.reset();
  }

  // Живой массив для кота и отладки: объекты {id,x,z,state} переиспользуются.
  // id совпадает с id норы: 'kitchen-east', 'kitchen-south', 'dining-west', 'library-north'.
  // Для скрытой мыши x,z — координаты норы; для peek/run/flee — текущая позиция на маршруте.
  getMice() { return this._out; }

  // Сводка по колонии (переиспользуемый объект, не мутируйте его у себя).
  // out = total − hidden; alert = peek + freeze + gnaw + groom; fleeing = flee.
  // mood: 'panic' при flee, 'uneasy' при alert > 0, иначе 'calm'.
  getState() {
    const s = this._state;
    let hidden = 0, out = 0, peek = 0, run = 0, freeze = 0, gnaw = 0, groom = 0, flee = 0, ret = 0;
    for (let i = 0; i < this._mice.length; i++) {
      const st = this._mice[i].state;
      if (st === ST.HIDDEN) { hidden++; continue; }
      out++;
      if (st === ST.PEEK) peek++;
      else if (st === ST.RUN) run++;
      else if (st === ST.FREEZE) freeze++;
      else if (st === ST.GNAW) gnaw++;
      else if (st === ST.GROOM) groom++;
      else if (st === ST.FLEE) flee++;
      else if (st === ST.RETURN) ret++;
    }
    s.total = this._mice.length;
    s.hidden = hidden; s.out = out; s.peek = peek; s.run = run; s.freeze = freeze;
    s.gnaw = gnaw; s.groom = groom; s.flee = flee; s.return = ret;
    s.alert = peek + freeze + gnaw + groom; s.fleeing = flee;
    s.mood = flee > 0 ? 'panic' : s.alert > 0 ? 'uneasy' : 'calm';
    return s;
  }

  // Кот-охотник: достаточно getPosition(out) и getter-а state (или x/z).
  // Вызывается из игры один раз после создания CastleCat и MouseColony.
  setCat(cat) { this._cat = cat || null; }

  _emit(name, payload) {
    if (!this.onEvent) return;
    try { this.onEvent(name, payload); } catch (err) { console.error('[mice] ошибка onEvent(' + name + '):', err); }
  }

  _syncOut() {
    for (let i = 0; i < this._mice.length; i++) {
      const m = this._mice[i];
      const o = this._out[i];
      o.x = m.x; o.z = m.z; o.state = m.state;
    }
  }

  _moveToward(m, tx, tz, speed, dt) {
    let dx = tx - m.x, dz = tz - m.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d <= 0.07) return true;
    const step = Math.min(d, speed * dt);
    dx /= d; dz /= d;
    m.x += dx * step; m.z += dz * step;
    m.targetYaw = Math.atan2(dx, dz);
    return d - step <= 0.07;
  }

  // Выглянуть из норы: тело чуть выезжает по нормали (nx,nz), голова вертится.
  // Событие 'peek' шлётся всегда, 'squeak' — с вероятностью ~60% (мышь робко попискивает).
  _startPeek(m) {
    const hole = m.hole;
    m.state = ST.PEEK;
    m.peekDur = TIMING.peekMin + this._rng() * TIMING.peekVar;
    m.timer = m.peekDur;
    m.x = hole.x + hole.nx * 0.06;
    m.z = hole.z + hole.nz * 0.06;
    m.yaw = Math.atan2(hole.nx, hole.nz);
    m.targetYaw = m.yaw;
    m.group.visible = true;
    this._emit('peek', { id: m.id });
    if (this._rng() < 0.6) this._emit('squeak', { id: m.id, pitch: 0.9 + this._rng() * 0.35 });
  }

  // Удрать: выбираем ближайшую точку route (или сразу нору) и бежим без оглядки.
  // События: 'flee' + короткий 'squeak' с высоким pitch. Уже убегающую мышь не трогаем.
  _startFlee(m) {
    if (m.state === ST.FLEE || m.state === ST.HIDDEN) return;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < m.route.length; i++) {
      const p = m.route[i];
      const dx = p[0] - m.x, dz = p[1] - m.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = i; }
    }
    const hdx = m.hole.x - m.x, hdz = m.hole.z - m.z;
    const hd = hdx * hdx + hdz * hdz;
    m.fleeIndex = best >= 0 && bestD < hd ? best : -1;
    m.state = ST.FLEE;
    m.timer = 0;
    this._emit('flee', { id: m.id });
    this._emit('squeak', { id: m.id, pitch: 1.25 });
  }

  // Спрятаться: вернуть мышь в нору и назначить паузу до следующей вылазки.
  // Вызывается из flee/return по достижении норы; видимость выключается сразу.
  _enterHole(m, delay) {
    const hole = m.hole;
    m.state = ST.HIDDEN;
    m.x = hole.x; m.z = hole.z;
    m.yaw = Math.atan2(hole.nx, hole.nz);
    m.targetYaw = m.yaw;
    m.timer = delay;
    m.routeIndex = 0;
    m.fleeIndex = -1;
    m.group.visible = false;
  }

  // Вернуть всех мышей в норы, пересоздать ГПСЧ и стартовые задержки.
  // Событий не шлёт; вызывается из конструктора и из игры (новая игра / загрузка).
  reset() {
    if (this._disposed) return;
    this._rng = makeRng(this._seed);
    for (let i = 0; i < this._mice.length; i++) {
      const m = this._mice[i];
      m.state = ST.HIDDEN;
      m.x = m.hole.x; m.z = m.hole.z;
      m.yaw = Math.atan2(m.hole.nx, m.hole.nz);
      m.targetYaw = m.yaw;
      m.timer = 0.8 + i * 1.5 + this._rng() * 1.6;
      m.peekDur = 1; m.routeIndex = 0; m.fleeIndex = -1; m.squeakTimer = 0;
      m.group.visible = false;
      m.group.position.set(m.x, 0, m.z);
      m.group.rotation.y = m.yaw;
      m.rig.position.y = 0; m.rig.rotation.x = 0;
      m.head.rotation.set(0, 0, 0);
      for (let k = 0; k < 4; k++) { m.feet[k].rotation.x = 0; m.feet[k].position.y = 0.014; }
    }
    this._syncOut();
  }

  // Один шаг симуляции. dt ограничивается 0..0.05 с, чтобы после паузы вкладки
  // мыши не телепортировались. playerPos — {x,z} или Vector3; если не передан,
  // используется последняя известная позиция игрока (по умолчанию — PLAYER.spawn).
  // Возвращаемого значения нет: результаты читают getMice() / getState().
  update(dt, time, playerPos) {
    if (this._disposed) return;
    if (!(dt > 0)) dt = 0; else if (dt > 0.05) dt = 0.05;
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      this._lastPlayer.x = playerPos.x; this._lastPlayer.z = playerPos.z;
    }
    const px = this._lastPlayer.x, pz = this._lastPlayer.z;
    // Позиция и «настрой» кота: в стойке/крадущемся шаге/погоне/прыжке мыши чуют его издалека.
    let cx = 1e9, cz = 1e9, hasCat = false, catAggro = false;
    const cat = this._cat;
    if (cat) {
      if (typeof cat.getPosition === 'function') {
        const cp = cat.getPosition(_catPos);
        if (cp && Number.isFinite(cp.x)) { cx = cp.x; cz = cp.z; hasCat = true; }
      } else if (Number.isFinite(cat.x) && Number.isFinite(cat.z)) {
        cx = cat.x; cz = cat.z; hasCat = true;
      }
      if (hasCat) {
        const cs = cat.state;
        catAggro = isCatAggro(cs);
      }
    }
    for (let i = 0; i < this._mice.length; i++) {
      const m = this._mice[i];
      const hole = m.hole;
      if (m.state === ST.HIDDEN) {
        m.timer -= dt;
        if (m.timer <= 0) {
          const hdP = Math.hypot(hole.x - px, hole.z - pz);
          const hdC = hasCat ? Math.hypot(hole.x - cx, hole.z - cz) : 1e9;
          const danger = hdP < THREAT.holePlayer || hdC < (catAggro ? THREAT.holeCatAggro : THREAT.holeCat);
          if (danger) m.timer = 0.45 + this._rng() * 0.6;
          else this._startPeek(m);
        }
      } else {
        const pdx = m.x - px, pdz = m.z - pz;
        const pdist = Math.sqrt(pdx * pdx + pdz * pdz);
        let cdist = 1e9;
        if (hasCat) { const cdx = m.x - cx, cdz = m.z - cz; cdist = Math.sqrt(cdx * cdx + cdz * cdz); }
        const pThreat = pdist < (m.state === ST.PEEK ? THREAT.playerPeek : THREAT.playerNear);
        const cThreat = cdist < (catAggro ? THREAT.catAggro : THREAT.catNear);
        if ((pThreat || cThreat) && m.state !== ST.FLEE) this._startFlee(m);
      }
      // Логика состояний. Все переходы — только по таймеру/дистанции/угрозе.
      if (m.state === ST.PEEK) {
        m.timer -= dt;
        const prog = clamp01(1 - m.timer / m.peekDur);
        const out = 0.06 + 0.15 * Math.min(1, prog * 1.7);
        m.x = hole.x + hole.nx * out;
        m.z = hole.z + hole.nz * out;
        m.yaw = Math.atan2(hole.nx, hole.nz) + Math.sin(time * 2.4 + m.phase) * 0.22;
        if (m.timer <= 0) {
          m.state = ST.RUN; m.routeIndex = 0; m.timer = 0;
          if (this._rng() < 0.45) this._emit('squeak', { id: m.id, pitch: 1.05 + this._rng() * 0.25 });
        }
      } else if (m.state === ST.RUN) {
        const target = m.route[m.routeIndex];
        if (!target) { m.state = ST.GNAW; m.timer = 1.6; m.squeakTimer = 0.3; }
        else if (this._moveToward(m, target[0], target[1], MICE.speed * m.speedMul, dt)) {
          if (m.routeIndex < m.route.length - 1) {
            m.routeIndex++;
            if (this._rng() < TIMING.runPause * m.bold) { m.state = ST.FREEZE; m.timer = 0.45 + this._rng() * 0.65; }
          } else {
            m.routeIndex = m.route.length;
            if (this._rng() < TIMING.gnawChance) { m.state = ST.GNAW; m.timer = 1.5 + this._rng() * 1.7 * m.bold; m.squeakTimer = 0.25; }
            else { m.state = ST.FREEZE; m.timer = 0.7 + this._rng() * 0.7; }
          }
        }
      } else if (m.state === ST.FREEZE) {
        m.timer -= dt;
        if (m.timer <= 0) {
          if (m.routeIndex >= m.route.length) { m.state = ST.GNAW; m.timer = 1.4 + this._rng() * 1.4; m.squeakTimer = 0.25; }
          else m.state = ST.RUN;
        }
      } else if (m.state === ST.GNAW) {
        m.timer -= dt;
        m.squeakTimer -= dt;
        if (m.squeakTimer <= 0) {
          this._emit('squeak', { id: m.id, pitch: 0.95 + this._rng() * 0.35 });
          m.squeakTimer = 0.9 + this._rng() * 0.8;
        }
        if (m.timer <= 0) {
          if (this._rng() < TIMING.groomChance) { m.state = ST.GROOM; m.timer = 0.9 + this._rng() * 0.8; }
          else { m.state = ST.RETURN; m.fleeIndex = m.route.length - 1; }
        }
      } else if (m.state === ST.GROOM) {
        m.timer -= dt;
        if (m.timer <= 0) { m.state = ST.RETURN; m.fleeIndex = m.route.length - 1; }
      } else if (m.state === ST.RETURN) {
        if (m.fleeIndex >= 0) {
          const p = m.route[m.fleeIndex];
          if (this._moveToward(m, p[0], p[1], MICE.speed * 0.85 * m.speedMul, dt)) m.fleeIndex--;
        } else if (this._moveToward(m, hole.x, hole.z, MICE.speed * 0.95 * m.speedMul, dt)) {
          this._enterHole(m, TIMING.hideMin + this._rng() * TIMING.hideVar);
        }
      } else if (m.state === ST.FLEE) {
        const sp = MICE.speed * 1.55 * m.speedMul;
        if (m.fleeIndex >= 0) {
          const p = m.route[m.fleeIndex];
          if (this._moveToward(m, p[0], p[1], sp, dt)) m.fleeIndex--;
        } else if (this._moveToward(m, hole.x, hole.z, sp, dt)) {
          this._enterHole(m, TIMING.hideFleeMin + this._rng() * TIMING.hideFleeVar);
        }
      }
      // Визуальная синхронизация.
      if (m.state === ST.HIDDEN) {
        m.group.visible = false;
      } else {
        m.group.visible = true;
        if (m.state !== ST.PEEK) m.yaw += wrapPi(m.targetYaw - m.yaw) * (1 - Math.exp(-14 * dt));
        m.group.position.set(m.x, 0, m.z);
        m.group.rotation.y = m.yaw;
        animateMouse(m, time);
      }
    }
    this._syncOut();
  }

  // Полная очистка: убрать группы со сцены, освободить геометрии и материалы.
  // Идемпотентно; после dispose() колония больше не обновляется.
  dispose() {
    if (this._disposed) return;
    for (let i = 0; i < this._mice.length; i++) this.scene.remove(this._mice[i].group);
    for (const key in this._geos) this._geos[key].dispose();
    for (const key in this._mats) {
      const v = this._mats[key];
      if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i].dispose(); }
      else v.dispose();
    }
    this._mice.length = 0;
    this._out.length = 0;
    this._disposed = true;
    this._cat = null;
  }
}

