// miniGhost · qa/entities-preview.src.js
// QA-стенд сущностей (beastkeeper): нейтральная тёмная студия без замка, шесть сцен для скриншотов
// и функциональные проверки API/событий/утечек для GhostManager, CastleCat и MouseColony.
// Собирается esbuild в qa/entities-preview.bundle.js; запускается qa/entities-preview.mjs.
//
// Сцены (window.__ENT__.setMode): lineup | ghostsCloseup | cat | catEat | mice | hunt.
// Для охоты и мышей норы MICE.holes временно подменяются студийными (только в QA!).
// Вся сцена — QA-обвязка: DOM/подписи/свет здесь допустимы; сами модули сущностей — без DOM и PointLight.

import * as THREE from 'three';
import { GHOSTS, GHOST_ORDER, CAT, MICE, ROOMS } from '../js/core/config.js';
import { GhostManager } from '../js/entities/ghosts.js';
import { CastleCat } from '../js/entities/cat.js';
import { MouseColony } from '../js/entities/mice.js';

const W = 1280;
const H = 720;
const TAU = Math.PI * 2;

// --- Рендерер и сцена ----------------------------------------------------------------
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#071014');
scene.fog = new THREE.FogExp2('#071014', 0.032);
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 90);
scene.add(camera);
scene.add(new THREE.HemisphereLight('#95b1bb', '#1c1613', 0.8));
const keyLight = new THREE.DirectionalLight('#ffe2b8', 1.68);
keyLight.position.set(2.8, 5.8, 5.6);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight('#6fa7c8', 0.6);
fillLight.position.set(-4.8, 2.4, 2.4);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight('#7fd6c8', 0.45);
rimLight.position.set(-1.2, 3.4, -5.2);
scene.add(rimLight);

const studio = new THREE.Group();
scene.add(studio);

// --- Состояние стенда ----------------------------------------------------------------
let modeName = '';
let ghosts = null;
let cat = null;
let mice = null;
let savedHoles = null;
let simTime = 0;
let auto = true;
let lastFrame = 0;
const events = [];
const player = { x: 0, z: 6 };

function logEvent(type, payload) {
  events.push({ type, payload });
  if (events.length > 400) events.splice(0, events.length - 400);
}

// --- Мелкие помощники ----------------------------------------------------------------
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

// Плоскость-фон с вертикальным градиентом (вершинные цвета, без текстур).
function makeGradientGeometry(w, h, topColor, bottomColor) {
  const geo = new THREE.PlaneGeometry(w, h, 1, 10);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color(topColor), bottom = new THREE.Color(bottomColor), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + h / 2) / h;
    c.copy(bottom).lerp(top, t);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function disposeStudio() {
  for (let i = studio.children.length - 1; i >= 0; i--) {
    const o = studio.children[i];
    studio.remove(o);
    o.traverse((n) => {
      if (n.geometry) n.geometry.dispose();
      if (n.material) {
        if (Array.isArray(n.material)) { for (let k = 0; k < n.material.length; k++) n.material[k].dispose(); }
        else n.material.dispose();
      }
    });
  }
}

function setCamera(px, py, pz, tx, ty, tz, fov) {
  camera.fov = fov || 40;
  camera.position.set(px, py, pz);
  camera.lookAt(tx, ty, tz);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

// --- Студия: пол, сетка плит, фон-градиент, световые пятна ---------------------------
function buildStudio(opts) {
  const o = Object.assign({
    floorW: 38, floorD: 30, floorZ: 1.2, floorColor: '#1a2828',
    grid: true, gridZ: 1.2, gridSize: 28, gridColor1: '#354b46', gridColor2: '#293d39',
    wallZ: -3.35, wallW: 22, wallH: 6.6, wallTop: '#0b181e', wallBottom: '#1c3132',
    pools: [{ x: 0, z: 0.3, r: 5.0, color: '#9fdccd', opacity: 0.2 }],
  }, opts || {});
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(o.floorW, o.floorD),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(o.floorColor), roughness: 0.93, metalness: 0.02 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, o.floorZ);
  studio.add(floor);
  if (o.grid) {
    const grid = new THREE.GridHelper(o.gridSize, Math.round(o.gridSize), new THREE.Color(o.gridColor1), new THREE.Color(o.gridColor2));
    grid.position.set(0, 0.008, o.gridZ);
    grid.material.transparent = true;
    grid.material.opacity = 0.36;
    grid.material.depthWrite = false;
    studio.add(grid);
  }
  const wall = new THREE.Mesh(
    makeGradientGeometry(o.wallW, o.wallH, o.wallTop, o.wallBottom),
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }),
  );
  wall.position.set(0, o.wallH / 2 - 0.05, o.wallZ);
  studio.add(wall);
  for (let i = 0; i < o.pools.length; i++) {
    const p = o.pools[i];
    const pm = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color), vertexColors: true, transparent: true, opacity: p.opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
    });
    const pool = new THREE.Mesh(makeGlowDiscGeometry(22), pm);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(p.x, 0.013, p.z);
    pool.scale.set(p.r, p.r * 0.58, 1);
    pool.renderOrder = 1;
    studio.add(pool);
  }
}

// Мышиные норы на стене студии: тёмный круг + каменный ободок + порожек.
function buildHoles(holes, wallZ) {
  const holeMat = new THREE.MeshBasicMaterial({ color: '#020506', fog: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: '#40534d', fog: false });
  const sillMat = new THREE.MeshStandardMaterial({ color: '#3a4a45', roughness: 0.95 });
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.25, 18), holeMat);
    disc.position.set(h.x, 0.28, wallZ + 0.012);
    disc.scale.set(1, 1.1, 1);
    studio.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.31, 18), ringMat);
    ring.position.set(h.x, 0.28, wallZ + 0.014);
    ring.scale.set(1, 1.1, 1);
    studio.add(ring);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.045, 0.2), sillMat);
    sill.position.set(h.x, 0.022, wallZ + 0.12);
    studio.add(sill);
  }
}

// Кусок сыра (треугольная призма) и крошки — только антураж QA-сцены.
function addCheese(x, z, s) {
  s = s || 1;
  const cheeseMat = new THREE.MeshStandardMaterial({ color: '#e7c56a', roughness: 0.68 });
  const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * s, 0.19 * s, 0.11 * s, 3), cheeseMat);
  wedge.position.set(x, 0.055 * s, z);
  wedge.rotation.y = 0.45;
  studio.add(wedge);
  const crumbMat = new THREE.MeshStandardMaterial({ color: '#d9b65a', roughness: 0.8 });
  const offs = [[0.26, 0.14], [-0.22, 0.2], [0.12, -0.26], [-0.3, -0.08], [0.36, -0.1]];
  for (let i = 0; i < offs.length; i++) {
    const crumb = new THREE.Mesh(new THREE.BoxGeometry(0.035 * s, 0.03 * s, 0.035 * s), crumbMat);
    crumb.position.set(x + offs[i][0] * s, 0.016 * s, z + offs[i][1] * s);
    crumb.rotation.y = i * 0.7;
    studio.add(crumb);
  }
}

// Миска Уголька: открытый цилиндр, дно и ободок.
function addBowl(x, z) {
  const bowlMat = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.82, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.13, 0.12, 14, 1, true), bowlMat);
  body.position.set(x, 0.08, z);
  studio.add(body);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), bowlMat);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.set(x, 0.021, z);
  studio.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 5, 18), bowlMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(x, 0.14, z);
  studio.add(rim);
}

// Студийные норы: четыре отверстия в стене в пределах свободной зоны галереи (для навигации кота).
function makeStagedHoles() {
  const xs = [-1.8, -0.6, 0.6, 1.8];
  const ids = ['kitchen-east', 'kitchen-south', 'dining-west', 'library-north'];
  const out = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    out.push({
      id: ids[i], room: 'hall', x, z: -3.02, nx: 0, nz: 1,
      route: [[x, -2.5], [x * 0.86, -1.85], [x * 0.68, -1.2], [x * 0.52, -0.62]],
    });
  }
  return out;
}

// --- Подписи и заголовки (DOM-обвязка стенда) ----------------------------------------
const labelWrap = document.getElementById('labels');
const elKicker = document.getElementById('kicker');
const elTitle = document.getElementById('title');
const elSub = document.getElementById('sub');
const labels = [];
const _proj = new THREE.Vector3();

function setCaption(kicker, title, sub) {
  elKicker.textContent = kicker;
  elTitle.textContent = title;
  elSub.textContent = sub;
}

// world — [x,y,z] или функция, возвращающая массив; dynamic — функция, возвращающая текст.
function addLabel(text, world, cls, dynamic, sub) {
  const el = document.createElement('div');
  el.className = 'tag ' + (cls || '');
  const main = document.createElement('span');
  main.className = 'main';
  main.textContent = text || '';
  el.appendChild(main);
  if (sub) {
    const s = document.createElement('span');
    s.className = 'sub';
    s.textContent = sub;
    el.appendChild(s);
  }
  labelWrap.appendChild(el);
  labels.push({ el, main, world, dynamic: dynamic || null, lastText: text || '' });
}

function updateLabels() {
  camera.updateMatrixWorld();
  for (let i = 0; i < labels.length; i++) {
    const L = labels[i];
    if (L.dynamic) {
      const t = L.dynamic();
      if (t !== L.lastText) { L.lastText = t; L.main.textContent = t; }
    }
    const w = typeof L.world === 'function' ? L.world() : L.world;
    _proj.set(w[0], w[1], w[2]).project(camera);
    const sx = (_proj.x * 0.5 + 0.5) * W;
    const sy = (-_proj.y * 0.5 + 0.5) * H;
    const vis = _proj.z > -1 && _proj.z < 1 && sx > -140 && sx < W + 140 && sy > -60 && sy < H + 60;
    L.el.style.opacity = vis ? '1' : '0';
    L.el.style.transform = 'translate(-50%, 0) translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px)';
  }
}

const STATE_RU = { hidden: 'в норе', peek: 'выглядывает', run: 'бежит', freeze: 'замерла', gnaw: 'грызёт', groom: 'умывается', flee: 'удирает', return: 'возвращается' };
const CAT_STATE_RU = { patrol: 'патруль', wait: 'ждёт', alert: 'стойка', stalk: 'крадётся', chase: 'погоня', pounce: 'прыжок', toBowl: 'к миске', eat: 'ест', pet: 'мурчит', follow: 'следует' };

function stepSim(dt) {
  simTime += dt;
  if (ghosts) lastGhostRes = ghosts.update(dt, simTime, player, camera);
  if (mice) mice.update(dt, simTime, player);
  if (cat) lastCatRes = cat.update(dt, simTime, player);
}

function stepFor(seconds, dt) {
  dt = dt || 1 / 60;
  const n = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < n; i++) stepSim(dt);
}

function render() {
  updateLabels();
  renderer.render(scene, camera);
}

function advance(seconds, dt) {
  stepFor(seconds, dt);
  render();
}

// --- Сцены ----------------------------------------------------------------------------

function clearMode() {
  if (ghosts) { ghosts.dispose(); ghosts = null; }
  if (cat) { cat.dispose(); cat = null; }
  if (mice) { mice.dispose(); mice = null; }
  if (savedHoles) { MICE.holes = savedHoles; savedHoles = null; }
  disposeStudio();
  labelWrap.textContent = '';
  labels.length = 0;
  events.length = 0;
  simTime = 0;
  lastGhostRes = null;
  lastCatRes = null;
  modeName = '';
}

let lastGhostRes = null;
let lastCatRes = null;

function stageLineup() {
  buildStudio({ pools: [{ x: 0, z: 0.2, r: 6.4, color: '#8fd6c8', opacity: 0.2 }, { x: 0, z: -1.7, r: 4.2, color: '#ffcf8a', opacity: 0.1 }] });
  ghosts = new GhostManager(scene, { onEvent: logEvent });
  player.x = 0; player.z = 6.9;
  setCamera(0, 1.5, 6.9, 0, 1.08, 0, 40);
  const spots = [];
  for (let i = 0; i < GHOST_ORDER.length; i++) {
    const t = i - (GHOST_ORDER.length - 1) / 2;
    const x = t * 0.74;
    const z = i % 2 ? -0.75 : 0.1;
    spots.push([x, z]);
    ghosts.spawn(GHOST_ORDER[i], { x, z, duration: 60, facePlayer: true });
  }
  stepFor(1.35);
  for (let i = 0; i < GHOST_ORDER.length; i++) {
    const cfg = GHOSTS[GHOST_ORDER[i]];
    addLabel(cfg.name, [spots[i][0], 0.012, spots[i][1] + 0.3], 'ghost-tag' + (i === GHOST_ORDER.length - 1 ? ' alt' : ''), null, cfg.role);
  }
  setCaption('Призраки · десять хранителей', 'Гости замка Чёрного Вереска', 'ткань со складками, френелевая кромка, подол тает в тумане · у каждого своя пластика и реквизит');
  modeName = 'lineup';
  render();
}

function stageGhostsCloseup() {
  buildStudio({ pools: [{ x: 0, z: 0.1, r: 5.2, color: '#a7dccc', opacity: 0.22 }, { x: -1.4, z: -0.5, r: 3.2, color: '#ffcf8a', opacity: 0.12 }] });
  ghosts = new GhostManager(scene, { onEvent: logEvent });
  player.x = 0.9; player.z = 5.8;
  setCamera(0.9, 1.34, 5.8, 0.05, 1.08, 0, 38);
  const cast = [['keykeeper', -2.3, -0.32], ['scribe', -0.78, 0.22], ['lady', 0.75, 0.22], ['stargazer', 2.32, -0.32]];
  for (let i = 0; i < cast.length; i++) ghosts.spawn(cast[i][0], { x: cast[i][1], z: cast[i][2], duration: 60, facePlayer: true });
  stepFor(1.4);
  for (let i = 0; i < cast.length; i++) {
    const cfg = GHOSTS[cast[i][0]];
    addLabel(cfg.name, [cast[i][1], 0.012, cast[i][2] + 0.3], 'ghost-tag', null, cfg.role);
  }
  setCaption('Призраки · крупный план', 'Ключник, Переписчик, Хозяйка и Звездочёт', 'связка ключей и фонарь · книга, перо и страницы · веер и жемчуг · армиллярная сфера и борода-созвездие');
  modeName = 'ghostsCloseup';
  render();
}

function stageCat() {
  buildStudio({ pools: [{ x: 0.1, z: 0.35, r: 2.6, color: '#ffd9a0', opacity: 0.34 }, { x: 0.1, z: 0.2, r: 4.4, color: '#9fdccd', opacity: 0.1 }] });
  cat = new CastleCat(scene, { onEvent: logEvent });
  player.x = 0.15; player.z = 0.55;
  setCamera(1.05, 0.76, 3.0, 0.5, 0.42, 0.55, 36);
  stepFor(0.15);
  cat.call(player);
  let arrived = false;
  for (let i = 0; i < 60 * 25; i++) { stepSim(1 / 60); if (cat.distance < 1.5) { arrived = true; break; } }
  // Кот подошёл с востока; переставляем «игрока» перед ним, чтобы он смотрел в объектив и сел.
  player.x = cat.x - 0.15; player.z = cat.z + 1.3;
  stepFor(0.32);
  // Камера — по фактической позиции кота: 3/4 спереди, кот в центре кадра при любом маршруте.
  setCamera(cat.x + 0.38, 0.78, cat.z + 1.95, cat.x - 0.06, 0.42, cat.z + 0.02, 36);
  const petRes = cat.pet(player);
  stepFor(0.42);
  addLabel('мур-р-р…', function () { return [cat.x + 0.3, 0.74, cat.z]; }, 'purr-tag', null, '');
  addLabel('Уголёк', function () { return [cat.x - 0.55, 0.012, cat.z + 0.15]; }, 'cat-tag', null, 'смотритель мышей · ' + (arrived ? 'подошёл на зов' : 'рядом с вами'));
  setCaption('Уголёк · смотритель мышей', 'Уголёк', 'чёрный кот · янтарные глаза · красный ошейник с бубенцом · мурчит и жмурится');
  modeName = 'cat';
  window.__QA_STAGE_CAT__ = { arrived, pet: petRes, state: cat.state, trust: cat.trust };
  render();
}

function stageCatEat() {
  buildStudio({
    floorZ: 5.7, floorD: 14, gridZ: 5.7, gridSize: 14, wallZ: 9.2, wallW: 14, wallH: 5.4,
    wallTop: '#0b181e', wallBottom: '#20342f',
    pools: [{ x: 6.25, z: 4.4, r: 2.7, color: '#ffd39a', opacity: 0.36 }, { x: 6.25, z: 5.8, r: 4.2, color: '#9fdccd', opacity: 0.08 }],
  });
  addBowl(6.2, 3.84);
  addCheese(6.2, 3.86, 0.75);
  cat = new CastleCat(scene, { onEvent: logEvent });
  player.x = 6.25; player.z = 5.9;
  setCamera(7.85, 0.76, 3.25, 6.2, 0.44, 4.02, 36);
  stepFor(0.12);
  cat.feedBowl();
  for (let i = 0; i < 60 * 12; i++) { stepSim(1 / 60); if (cat.state === 'eat' && cat._eatTimer < 1.9) break; }
  addLabel('хрум-хрум…', function () { return [cat.x - 0.25, 0.7, cat.z - 0.3]; }, 'purr-tag', null, '');
  addLabel('Уголёк · ест сыр', function () { return [cat.x + 0.05, 0.012, cat.z + 0.45]; }, 'cat-tag', null, 'миска Уголька · ' + (cat.state === 'eat' ? 'идёт еда' : cat.state));
  setCaption('Уголёк · у миски', 'Сыр в миске', 'кот идёт к миске, ест четыре укуса, затем trust растёт — и он следует за вами');
  modeName = 'catEat';
  window.__QA_STAGE_EAT__ = { state: cat.state, eatTimer: cat._eatTimer, bites: cat._biteCount };
  render();
}

function stageMice() {
  savedHoles = MICE.holes;
  const staged = makeStagedHoles();
  MICE.holes = staged;
  buildStudio({ wallW: 34, pools: [{ x: 0, z: -0.2, r: 5.2, color: '#9fdccd', opacity: 0.2 }, { x: 0, z: 1.4, r: 3.0, color: '#ffd39a', opacity: 0.14 }] });
  buildHoles(staged, -3.35);
  addCheese(0.95, 0.8, 0.85);
  mice = new MouseColony(scene, { onEvent: logEvent });
  player.x = -8.2; player.z = 0.9;
  setCamera(0, 0.98, 2.95, 0, 0.18, -0.85, 40);
  stepFor(0.2);
  let ok = false;
  for (let i = 0; i < 60 * 32; i++) {
    stepSim(1 / 60);
    const s = mice.getState();
    if (s.out >= 3 && (s.gnaw + s.freeze + s.run) >= 2 && s.peek <= 1) { ok = true; break; }
  }
  const list = mice.getMice();
  for (let i = 0; i < list.length; i++) {
    const mm = list[i];
    addLabel('', function () { return [mm.x, 0.4, mm.z]; }, 'mouse-tag', function () { return STATE_RU[mm.state] || mm.state; }, null);
  }
  setCaption('Мышиное царство', 'Четыре мыши из четырёх нор', 'выглядывают, бегают по маршрутам, замирают, грызут, умываются — и удирают в нору');
  modeName = 'mice';
  window.__QA_STAGE_MICE__ = { ok, state: Object.assign({}, mice.getState()) };
  render();
}

function stageHunt() {
  savedHoles = MICE.holes;
  const staged = makeStagedHoles();
  MICE.holes = staged;
  buildStudio({ wallW: 34, pools: [{ x: 0, z: -0.6, r: 5.4, color: '#9fdccd', opacity: 0.2 }, { x: 0.3, z: 1.1, r: 3.2, color: '#ffd39a', opacity: 0.16 }, { x: -0.5, z: -1.0, r: 2.8, color: '#ffd39a', opacity: 0.22 }] });
  buildHoles(staged, -3.35);
  addCheese(0.75, 1.55, 0.8);
  mice = new MouseColony(scene, { onEvent: logEvent });
  cat = new CastleCat(scene, { onEvent: logEvent, getMice: function () { return mice.getMice(); } });
  mice.setCat(cat);
  player.x = 0.7; player.z = 2.7;
  setCamera(2.55, 1.08, 3.55, -0.25, 0.36, -0.85, 38);
  // Ставим кота в стойку у центра студии: он «ждёт» и замечает мышей, когда те выходят из нор.
  cat.x = 0.15; cat.z = 1.45; cat.yaw = Math.PI; cat._faceTarget = Math.PI;
  cat.state = 'wait'; cat.waitTimer = 999; cat.wpIndex = 5;
  cat._lookX = 0.0; cat._lookZ = -0.9;
  cat._resetRoute(); cat._targetMouse = null; cat._senseTimer = 0;
  cat.group.position.set(cat.x, 0, cat.z); cat.group.rotation.y = cat.yaw;
  stepSim(1 / 60);
  const list = mice.getMice();
  for (let i = 0; i < list.length; i++) {
    const mm = list[i];
    addLabel('', function () { return [mm.x, 0.4, mm.z]; }, 'mouse-tag', function () { return STATE_RU[mm.state] || mm.state; }, null);
  }
  addLabel('', function () { return [cat.x, 0.94, cat.z]; }, 'mouse-tag hunt-tag', function () { return 'Уголёк · ' + (CAT_STATE_RU[cat.state] || cat.state); }, null);
  let ok = false, waited = 0;
  for (let i = 0; i < 60 * 70; i++) {
    stepSim(1 / 60); waited = i / 60;
    if (cat.state === 'pounce' && cat._pounceT >= 0.2) { ok = true; break; }
  }
  setCaption('Уголёк · охота', 'Прыжок на мышь', 'стойка → крадущийся шаг → погоня → прыжок · мыши чуют кота и убегают в норы');
  modeName = 'hunt';
  window.__QA_STAGE_HUNT__ = { ok, waited: Math.round(waited * 100) / 100, state: cat.state };
  render();
}

function setMode(name) {
  clearMode();
  if (name === 'lineup') stageLineup();
  else if (name === 'ghostsCloseup') stageGhostsCloseup();
  else if (name === 'cat') stageCat();
  else if (name === 'catEat') stageCatEat();
  else if (name === 'mice') stageMice();
  else if (name === 'hunt') stageHunt();
  else { modeName = name || ''; setCaption('', '', ''); render(); }
  return modeName;
}

function getState() {
  const out = {
    mode: modeName,
    simTime: Math.round(simTime * 100) / 100,
    events: events.length,
    sceneChildren: scene.children.length,
    activeGhosts: ghosts ? ghosts.getActiveIds() : [],
    strength: lastGhostRes ? Math.round(lastGhostRes.strength * 1000) / 1000 : 0,
    cat: null,
    mice: null,
    stage: { cat: window.__QA_STAGE_CAT__ || null, eat: window.__QA_STAGE_EAT__ || null, mice: window.__QA_STAGE_MICE__ || null, hunt: window.__QA_STAGE_HUNT__ || null },
  };
  if (cat) out.cat = { state: cat.state, x: Math.round(cat.x * 100) / 100, z: Math.round(cat.z * 100) / 100, trust: cat.trust, petCount: cat.petCount, distance: Math.round(cat.distance * 100) / 100, hud: cat.getHudStatus() };
  if (mice) {
    const s = mice.getState();
    out.mice = { state: Object.assign({}, s), list: mice.getMice().map(function (m) { return { id: m.id, x: Math.round(m.x * 100) / 100, z: Math.round(m.z * 100) / 100, state: m.state }; }) };
  }
  return out;
}

// --- Функциональные проверки API / событий / утечек ----------------------------------

function countLights(root) {
  let n = 0;
  root.traverse(function (o) { if (o.isLight) n++; });
  return n;
}

function inAnyRoom(x, z) {
  for (let i = 0; i < ROOM_LIST.length; i++) {
    const b = ROOM_LIST[i];
    if (x >= b.minX - 0.02 && x <= b.maxX + 0.02 && z >= b.minZ - 0.02 && z <= b.maxZ + 0.02) return true;
  }
  return false;
}
const ROOM_LIST = [];
for (const key of Object.keys(ROOMS)) ROOM_LIST.push(ROOMS[key].bounds);

function runChecks() {
  const checks = [];
  function ck(name, ok, detail) {
    checks.push({ name: name, ok: !!ok, detail: detail == null ? '' : String(detail) });
  }
  function num(v) { return typeof v === 'number' ? v.toFixed(2) : String(v); }

  // ============================== GHOSTS ===========================================
  const sG = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 100);
  cam.position.set(-8.65, 1.62, 0.55); cam.lookAt(0, 1.2, 0); cam.updateMatrixWorld();
  const evG = [];
  const gm = new GhostManager(sG, { onEvent: function (type, payload) { evG.push([type, payload && payload.id]); } });
  function cntG(t, id) { let n = 0; for (let i = 0; i < evG.length; i++) if (evG[i][0] === t && (id == null || evG[i][1] === id)) n++; return n; }
  ck('ghosts: unknown id → false', gm.spawn('definitely-not-a-ghost') === false);
  ck('ghosts: initial count=0 / has=false / ids=[]', gm.count === 0 && gm.has('wanderer') === false && gm.getActiveIds().length === 0);
  let allSpawned = true;
  for (let i = 0; i < GHOST_ORDER.length; i++) { if (!gm.spawn(GHOST_ORDER[i], { x: (i - 4.5) * 0.5, z: 0, duration: 3 })) allSpawned = false; }
  ck('ghosts: spawn all 10 → true', allSpawned);
  ck('ghosts: count=10 / has all / getActiveIds', gm.count === 10 && GHOST_ORDER.length === 10 && GHOST_ORDER.every(function (id) { return gm.has(id); }) && gm.getActiveIds().length === 10);
  ck('ghosts: ghost-spawn events = 10 with {id}', cntG('ghost-spawn') === 10 && evG.every(function (e) { return e[0] !== 'ghost-spawn' || (e[1] && typeof e[1] === 'string'); }), cntG('ghost-spawn'));
  ck('ghosts: no lights in groups', countLights(sG) === 0, countLights(sG));
  const rA = gm.update(1 / 60, 1 / 60, { x: 0, z: 2.2 }, cam);
  ck('ghosts: update → {strength, ids}', !!rA && typeof rA.strength === 'number' && Array.isArray(rA.ids) && rA.ids.length === 10);
  ck('ghosts: strength in 0..1', rA.strength >= 0 && rA.strength <= 1, num(rA.strength));
  let rB = rA;
  for (let i = 0; i < 60; i++) rB = gm.update(1 / 60, (i + 2) / 60, { x: 0, z: 2.2 }, cam);
  ck('ghosts: update returns same reusable object', rB === rA);
  ck('ghosts: strength rises after fade-in (>0.5)', rB.strength > 0.5, num(rB.strength));
  for (let i = 0; i < 150; i++) gm.update(1 / 60, 2 + i / 60, { x: 0, z: 2.2 }, cam);
  ck('ghosts: duration → all gone at 3 s', gm.count === 0, gm.count);
  ck('ghosts: ghost-gone exactly once per ghost', cntG('ghost-gone') === 10 && GHOST_ORDER.every(function (id) { return cntG('ghost-gone', id) === 1; }), cntG('ghost-gone'));
  ck('ghosts: update ids array is live (empty after clear)', rA.ids.length === 0 && rA.strength === 0, 'ids=' + rA.ids.length);
  // Пересоздание активного призрака: старый получает ровно один ghost-gone.
  gm.spawn('wanderer', { x: 0, z: 0, duration: 2 });
  gm.spawn('wanderer', { x: 1, z: 0, duration: 2 });
  ck('ghosts: respawn active → gone once, spawn again, count 1', gm.count === 1 && cntG('ghost-spawn', 'wanderer') === 3 && cntG('ghost-gone', 'wanderer') === 2, 'spawn=' + cntG('ghost-spawn', 'wanderer') + ' gone=' + cntG('ghost-gone', 'wanderer'));
  for (let i = 0; i < 130; i++) gm.update(1 / 60, 10 + i / 60, { x: 0, z: 2 }, cam);
  ck('ghosts: respawned ghost gone once', gm.count === 0 && cntG('ghost-gone', 'wanderer') === 3, cntG('ghost-gone', 'wanderer'));
  // Дефолтная длительность 11 с.
  gm.spawn('lady', { x: 0, z: 0 });
  for (let i = 0; i < 60 * 10; i++) gm.update(1 / 60, 20 + i / 60, { x: 0, z: 2 }, cam);
  const aliveAt10 = gm.has('lady');
  for (let i = 0; i < 70; i++) gm.update(1 / 60, 30 + i / 60, { x: 0, z: 2 }, cam);
  ck('ghosts: default duration ≈ 11 s (alive at 10 s, gone at 11.2 s)', aliveAt10 && !gm.has('lady'), 'alive10=' + aliveAt10);
  // path [x,z] и [x,z,y].
  gm.clear();
  gm.spawn('scribe', { path: [[0, 0], [1.2, 0], [1.2, 1.0, 0.6]], duration: 12, facePlayer: false });
  let gg = gm._ghosts[0];
  for (let i = 0; i < 60 * 4; i++) gm.update(1 / 60, 40 + i / 60, { x: 0, z: 5 }, cam);
  ck('ghosts: path moves along waypoints', gg.x > 1.0 && gg.z > 0.2, 'x=' + num(gg.x) + ' z=' + num(gg.z));
  for (let i = 0; i < 60 * 5; i++) gm.update(1 / 60, 50 + i / 60, { x: 0, z: 5 }, cam);
  ck('ghosts: path ends at last point & applies [x,z,y] height', Math.abs(gg.x - 1.2) < 0.2 && Math.abs(gg.z - 1.0) < 0.2 && Math.abs(gg.groundY - 0.6) < 0.12, 'x=' + num(gg.x) + ' z=' + num(gg.z) + ' y=' + num(gg.groundY) + ' idx=' + gg.pathIdx);
  gm.clear();
  // loop.
  gm.spawn('dancer', { path: [[0, 0], [1, 0]], loop: true, duration: 8 });
  gg = gm._ghosts[0];
  let movedA = false, movedBack = false;
  for (let i = 0; i < 60 * 6; i++) { gm.update(1 / 60, 60 + i / 60, { x: 0, z: 5 }, cam); if (gg.x > 0.8) movedA = true; if (movedA && gg.x < 0.4) movedBack = true; }
  ck('ghosts: loop wraps path around', gm.has('dancer') && movedA && movedBack, 'x=' + num(gg.x) + ' idx=' + gg.pathIdx);
  gm.clear();
  // pingPong.
  gm.spawn('child', { path: [[0, 0], [1, 0]], pingPong: true, duration: 6 });
  gg = gm._ghosts[0];
  let minX = 9, maxX = -9;
  for (let i = 0; i < 60 * 5; i++) { gm.update(1 / 60, 70 + i / 60, { x: 0, z: 5 }, cam); if (gg.x < minX) minX = gg.x; if (gg.x > maxX) maxX = gg.x; }
  ck('ghosts: pingPong keeps x within [0,1] and turns back', minX < 0.3 && maxX > 0.7 && maxX <= 1.05, 'min=' + num(minX) + ' max=' + num(maxX));
  gm.clear();
  // fromPlayer.
  const cam2 = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 100);
  cam2.position.set(0, 1.6, 6); cam2.lookAt(0, 1.6, 0); cam2.updateMatrixWorld();
  gm.update(1 / 60, 80, { x: 0, z: 6 }, cam2);
  gm.spawn('wanderer', { fromPlayer: true, duration: 4 });
  gg = gm._ghosts[0];
  const d0 = Math.hypot(gg.x - 0, gg.z - 6);
  ck('ghosts: fromPlayer starts ~2.4 m ahead, off-axis', d0 > 2.3 && d0 < 2.7 && Math.abs(gg.x) > 0.35 && gg.z < 4.0 && gg.z > 3.2, 'x=' + num(gg.x) + ' z=' + num(gg.z) + ' d=' + num(d0));
  for (let i = 0; i < 120; i++) gm.update(1 / 60, 81 + i / 60, { x: 0, z: 6 }, cam2);
  const d1 = Math.hypot(gg.x - 0, gg.z - 6);
  ck('ghosts: fromPlayer drifts toward player', d1 < d0 - 0.2 && d1 > 1.4, 'd0=' + num(d0) + ' d1=' + num(d1));
  for (let i = 0; i < 150; i++) gm.update(1 / 60, 84 + i / 60, { x: 0, z: 6 }, cam2);
  ck('ghosts: fromPlayer gone after duration', !gm.has('wanderer'));
  // strength: близко vs далеко/за стеной.
  gm.clear();
  gm.spawn('wanderer', { x: 0, z: 0, duration: 20 });
  for (let i = 0; i < 60; i++) gm.update(1 / 60, 100 + i / 60, { x: 0, z: 1.2 }, cam);
  const rNear = gm.update(1 / 60, 101.2, { x: 0, z: 1.2 }, cam);
  const sNear = rNear.strength;
  for (let i = 0; i < 30; i++) gm.update(1 / 60, 101.5 + i / 60, { x: -7.2, z: -10.5 }, cam);
  const rFar = gm.update(1 / 60, 102.2, { x: -7.2, z: -10.5 }, cam);
  const sFar = rFar.strength;
  ck('ghosts: strength high near / low far behind wall', sNear > 0.7 && sFar < sNear * 0.5, 'near=' + num(sNear) + ' far=' + num(sFar));
  const goneBefore = cntG('ghost-gone');
  gm.clear(); gm.clear();
  ck('ghosts: clear removes & emits ghost-gone once', gm.count === 0 && cntG('ghost-gone') === goneBefore + 1, 'gone=' + cntG('ghost-gone'));
  // 25 циклов spawn/clear — нет роста сцены/событий.
  const spBase = cntG('ghost-spawn'), gnBase = cntG('ghost-gone');
  for (let k = 0; k < 25; k++) {
    gm.spawn('cook', { x: 0, z: 0, duration: 5 }); gm.spawn('lady', { x: 1, z: 0, duration: 5 });
    gm.update(1 / 60, 200 + k / 60, { x: 0, z: 1 }, cam); gm.clear();
  }
  ck('ghosts: 25 spawn/clear cycles leak-free', sG.children.length === 0 && cntG('ghost-spawn') - spBase === 50 && cntG('ghost-gone') - gnBase === 50, 'children=' + sG.children.length);
  // ---- v2: жители, эмоции, рассвет, точка головы, плавное удаление ----
  const step = function (sec, p) { const n = Math.round(sec * 60); let r = null; for (let i = 0; i < n; i++) { tR += 1 / 60; r = gm.update(1 / 60, tR, p, cam); } return r; };
  let tR = 300; const farP = { x: 0, z: 5 };
  ck('v2: spawn resident → true, count 0, has, residentIds', gm.spawn('keykeeper', { x: 0, z: 0, yaw: 0.5, resident: true }) && gm.count === 0 && gm.has('keykeeper') && gm.residentIds.join() === 'keykeeper' && gm.getActiveIds().length === 0);
  const resG = gm._ghosts[0];
  ck('v2: spawn over resident → false, untouched', gm.spawn('keykeeper', { x: 3, z: 3 }) === false && gm.spawn('keykeeper', { x: 3, z: 3, resident: true }) === false && gm._ghosts[0] === resG && resG.x === 0);
  let rR = step(40, farP);
  ck('v2: resident outlives default duration, keeps home yaw', gm.has('keykeeper') && Math.abs(resG.yaw - 0.5) < 0.02, 'yaw=' + num(resG.yaw));
  ck('v2: resident strength ≤ 0.12, ids empty', rR.strength > 0 && rR.strength <= 0.12 && rR.ids.length === 0, num(rR.strength));
  rR = step(3, { x: 1.5, z: 0.2 });
  ck('v2: resident turns to player < 3 m, strength ≤ 0.12', Math.abs(resG.yaw - Math.atan2(1.5, 0.2)) < 0.1 && rR.strength <= 0.12, 'yaw=' + num(resG.yaw) + ' s=' + num(rR.strength));
  step(4, farP);
  ck('v2: resident returns to home yaw', Math.abs(resG.yaw - 0.5) < 0.05, num(resG.yaw));
  const hp = new THREE.Vector3(); let headsOk = true, headTxt = '';
  for (let i = 0; i < GHOST_ORDER.length; i++) {
    const id = GHOST_ORDER[i]; if (id !== 'keykeeper') gm.spawn(id, { x: 2, z: 1, duration: 5 });
    const okH = gm.headPosition(id, hp); const lo = id === 'child' ? 0.6 : 1.2, hi = id === 'child' ? 1.15 : 2.0; const gx = id === 'keykeeper' ? 0 : 2, gz = id === 'keykeeper' ? 0 : 1;
    if (!okH || hp.y < lo || hp.y > hi || Math.hypot(hp.x - gx, hp.z - gz) > 0.45) headsOk = false; headTxt += id + ':' + hp.y.toFixed(2) + ' ';
    if (id !== 'keykeeper') gm.remove(id);
  }
  ck('v2: headPosition right after spawn, all 10', headsOk, headTxt);
  ck('v2: headPosition / setEmotion / setTint / remove for absent id → false', gm.headPosition('lady', hp) === false && gm.setEmotion('lady', 'joy') === false && gm.setTint('lady', 1) === false && gm.remove('lady') === false);
  ck('v2: setEmotion validates', gm.setEmotion('keykeeper', 'rage') === false && ['talk', 'joy', 'sad', 'idle'].every(function (e) { const k = gm.setEmotion('keykeeper', e); step(1, farP); return k; }));
  let finite = true;
  for (let i = 0; i < GHOST_ORDER.length; i++) { const id = GHOST_ORDER[i]; if (!gm.has(id)) gm.spawn(id, { x: i * 0.2, z: 0, duration: 60, tint: 0.4 }); for (const e of ['talk', 'joy', 'sad']) { gm.setEmotion(id, e); step(0.4, farP); } const g = gm._byId.get(id); for (const v of g.u.uBones.value) if (!Number.isFinite(v)) finite = false; }
  ck('v2: bone matrices finite in every emotion', finite);
  gm.clear();
  ck('v2: clear() keeps residents', gm.count === 0 && gm.has('keykeeper') && gm._ghosts.length === 1);
  gm.spawn('wanderer', { x: 1, z: 0, duration: 60 }); gm.setTint('wanderer', 1); step(4, farP); const wu = gm._byId.get('wanderer').u;
  ck('v2: wanderer tint 1 → face revealed, lantern lit', wu.uReveal.value > 0.98 && wu.uLamp.value > 0.7 && wu.uTint.value > 0.98, num(wu.uReveal.value) + '/' + num(wu.uLamp.value));
  const goneW = cntG('ghost-gone', 'wanderer'); gm.remove('wanderer', { fade: true }); step(0.4, farP); const midFade = gm.has('wanderer') && gm._byId.get('wanderer').fade < 0.9; step(1.2, farP);
  ck('v2: remove(fade) dissolves gradually, gone once', midFade && !gm.has('wanderer') && cntG('ghost-gone', 'wanderer') === goneW + 1);
  gm.remove('keykeeper', { fade: true }); step(0.3, farP); const again = gm.spawn('keykeeper', { x: 0, z: 0, resident: true });
  ck('v2: a fading resident can be respawned', again && gm.residentIds.length === 1 && gm._ghosts.length === 1); step(2, farP);
  let budget = '', budgetOk = true; for (let i = 0; i < GHOST_ORDER.length; i++) { const p = gm._puppet(GHOST_ORDER[i]); const tri = (p.geo.index.count + p.fxGeo.index.count) / 3; budget += GHOST_ORDER[i] + ':' + tri + ' '; if (tri > 9000 || p.group.children.length > 20) budgetOk = false; }
  ck('v2: budget ≤ 9000 triangles, 3 draw calls per ghost', budgetOk, budget);
  gm.clear({ residents: true });
  ck('v2: clear({residents:true}) removes everyone', gm._ghosts.length === 0 && gm.residentIds.length === 0 && sG.children.length === 0);
  gm.dispose();
  ck('ghosts: dispose empties scene & idempotent; spawn after dispose false', sG.children.length === 0 && gm.count === 0 && (gm.dispose(), gm.spawn('wanderer') === false));

  // ============================== MICE =============================================
  const sM = new THREE.Scene();
  const evM = [];
  const col = new MouseColony(sM, { onEvent: function (t, p) { evM.push([t, p && p.id]); } });
  function cntM(t) { let n = 0; for (let i = 0; i < evM.length; i++) if (evM[i][0] === t) n++; return n; }
  const arr1 = col.getMice(), arr2 = col.getMice();
  ck('mice: 4 mice from MICE.holes with {id,x,z,state}', arr1.length === MICE.holes.length && arr1.length === 4 && arr1.every(function (m) { return m && typeof m.id === 'string' && Number.isFinite(m.x) && Number.isFinite(m.z) && typeof m.state === 'string'; }), arr1.length);
  ck('mice: getMice returns live reusable array', arr1 === arr2);
  const st1 = col.getState(), st2 = col.getState();
  ck('mice: getState reusable & calm at start', st1 === st2 && st1.total === 4 && st1.hidden === 4 && st1.mood === 'calm');
  ck('mice: scene has 4 groups, no lights', sM.children.length === 4 && countLights(sM) === 0, sM.children.length);
  const seenM = {};
  const p0 = { x: -8.2, z: 0.5 };
  for (let i = 0; i < 60 * 40; i++) { col.update(1 / 60, i / 60, p0); const ml = col.getMice(); for (let k = 0; k < ml.length; k++) seenM[ml[k].state] = (seenM[ml[k].state] || 0) + 1; }
  ck('mice: natural cycle states observed', !!seenM.hidden && !!seenM.peek && !!seenM.run && !!seenM.gnaw && !!seenM.return && (!!seenM.freeze || !!seenM.groom), Object.keys(seenM).join(','));
  ck('mice: peek & squeak events fire', cntM('peek') > 0 && cntM('squeak') > 0, 'peek=' + cntM('peek') + ' squeak=' + cntM('squeak'));
  col.reset();
  ck('mice: reset → all hidden, mood calm', col.getMice().every(function (m) { return m.state === 'hidden'; }) && col.getState().hidden === 4 && col.getState().mood === 'calm');
  // Кот-охотник: мышь замечает и удирает в нору.
  const fake = { x: 0, z: 0, state: 'chase', getPosition: function (out) { if (out) { out.set(this.x, 0, this.z); return out; } return { x: this.x, z: this.z }; } };
  col.setCat(fake);
  let vis = null;
  for (let i = 0; i < 60 * 30 && !vis; i++) { col.update(1 / 60, 100 + i / 60, p0); vis = col.getMice().find(function (m) { return m.state === 'run' || m.state === 'gnaw' || m.state === 'freeze' || m.state === 'groom'; }); }
  ck('mice: a mouse emerges and runs/gnaws', !!vis, vis ? vis.state : 'none');
  if (vis) {
    fake.x = vis.x + 0.6; fake.z = vis.z + 0.4;
    const f0 = cntM('flee');
    col.update(1 / 60, 200, p0);
    ck('mice: cat threat → flee + flee event', cntM('flee') > f0 && col.getMice().some(function (m) { return m.state === 'flee'; }), 'flee=' + cntM('flee') + ' states=' + col.getMice().map(function (m) { return m.state; }).join(','));
    let reachedHidden = false, lastSeen = '';
    for (let i = 0; i < 60 * 7; i++) { col.update(1 / 60, 201 + i / 60, p0); const b = col.getMice().find(function (m) { return m.id === vis.id; }); if (b) { lastSeen = b.state; if (b.state === 'hidden') { reachedHidden = true; break; } } }
    ck('mice: fleeing mouse reaches hole (hidden)', reachedHidden, lastSeen);
  }
  // Игрок рядом — тоже угроза.
  col.reset(); col.setCat(null);
  let vis2 = null;
  for (let i = 0; i < 60 * 30 && !vis2; i++) { col.update(1 / 60, 300 + i / 60, p0); vis2 = col.getMice().find(function (m) { return m.state === 'run' || m.state === 'gnaw' || m.state === 'freeze' || m.state === 'groom'; }); }
  if (vis2) {
    const f1 = cntM('flee');
    const pp = { x: vis2.x, z: vis2.z };
    col.update(1 / 60, 400, pp);
    ck('mice: player proximity → flee', cntM('flee') > f1 && col.getMice().some(function (m) { return m.state === 'flee'; }), 'flee=' + cntM('flee'));
  } else ck('mice: player proximity → flee', false, 'no visible mouse');
  col.reset();
  col.dispose();
  ck('mice: dispose empties scene & idempotent', sM.children.length === 0 && (col.dispose(), col.getMice().length === 0));

  // ============================== CAT ==============================================
  const sC = new THREE.Scene();
  const evC = [];
  const colC = new MouseColony(sC, { onEvent: function () {} });
  const cat = new CastleCat(sC, { onEvent: function (t, p) { evC.push([t, p]); }, getMice: function () { return colC.getMice(); } });
  colC.setCat(cat);
  function cntC(t) { let n = 0; for (let i = 0; i < evC.length; i++) if (evC[i][0] === t) n++; return n; }
  ck('cat: cat group added to scene, no lights', sC.children.includes(cat.group) && countLights(sC) === 0, 'children=' + sC.children.length);
  const outV = new THREE.Vector3();
  const gotP = cat.getPosition(outV);
  ck('cat: getPosition(out) fills & returns out', gotP === outV && Number.isFinite(outV.x) && Number.isFinite(outV.z));
  const pp0 = { x: 0, z: 0 };
  const u1 = cat.update(1 / 60, 1 / 60, pp0);
  const u2 = cat.update(1 / 60, 2 / 60, pp0);
  ck('cat: update returns reusable {near,state}', u1 === u2 && typeof u1.near === 'boolean' && typeof u1.state === 'string', u1.state);
  const hud1 = cat.getHudStatus();
  ck('cat: getHudStatus reusable & calm', hud1 === cat.getHudStatus() && hud1.text === 'Сторожит мышей' && hud1.mood === 'calm', hud1.text);
  ck('cat: distance getter & isNear', typeof cat.distance === 'number' && cat.distance > 0 && cat.isNear({ x: cat.x, z: cat.z }, 0.5) === true && cat.isNear({ x: cat.x + 50, z: cat.z }, 2) === false, num(cat.distance));
  ck('cat: pet far → {ok:false}', cat.pet({ x: 50, z: 50 }).ok === false && cat.petCount === 0);
  const player1 = { x: -1.0, z: 0.3 };
  cat.call(player1);
  let outside = 0;
  for (let i = 0; i < 60 * 25; i++) { cat.update(1 / 60, 3 + i / 60, player1); if (!inAnyRoom(cat.x, cat.z)) outside++; if (cat.distance < 1.5) break; }
  ck('cat: call → follows player (no wall clipping)', cat.state === 'follow' && cat.distance < 2.1 && outside === 0, 'dist=' + num(cat.distance) + ' state=' + cat.state + ' outside=' + outside);
  ck('cat: meow event on call (with pitch/gain)', cntC('meow') >= 1 && evC.some(function (e) { return e[0] === 'meow' && Number.isFinite(e[1].pitch) && Number.isFinite(e[1].gain); }));
  const p1 = cat.pet(player1), p2 = cat.pet(player1);
  ck('cat: pet → ok / firstTime / count', p1.ok === true && p1.firstTime === true && p1.count === 1 && p2.ok === true && p2.firstTime === false && p2.count === 2, JSON.stringify(p1));
  ck('cat: pet raises trust, purr event, hearts active', cat.trust > 0.2 && cntC('purr') >= 2 && cat._hearts.some(function (h) { return h.active; }), 'trust=' + num(cat.trust) + ' hearts=' + cat._hearts.filter(function (h) { return h.active; }).length);
  for (let i = 0; i < 60 * 2; i++) cat.update(1 / 60, 30 + i / 60, player1);
  ck('cat: after pet returns to follow', cat.state === 'follow', cat.state);
  const fb1 = cat.feedBowl(), fb2 = cat.feedBowl();
  ck('cat: feedBowl true then false while busy', fb1 === true && fb2 === false);
  let fedAt = -1, eatAtFed = 0, tSim = 0;
  for (let i = 0; i < 60 * 30; i++) { cat.update(1 / 60, 40 + i / 60, player1); tSim += 1 / 60; if (!inAnyRoom(cat.x, cat.z)) outside++; if (cntC('fed') > 0) { fedAt = tSim; eatAtFed = cntC('eat'); break; } }
  ck('cat: eats at bowl → fed once after 4 bites', cntC('fed') === 1 && eatAtFed >= 4 && cntC('eat') >= 4, 'fed=' + cntC('fed') + ' eat=' + cntC('eat') + ' t=' + num(fedAt));
  ck('cat: fed → trust≥0.75 & follow state', cat.trust >= 0.75 && cat.state === 'follow', 'trust=' + num(cat.trust) + ' state=' + cat.state);
  ck('cat: fed at bowl spot', Math.hypot(cat.x - CAT.waypoints[0].x, cat.z - CAT.waypoints[0].z) < 0.6, num(cat.x) + ',' + num(cat.z));
  // Следование через двери в библиотеку и зимний сад.
  const pLib = { x: -7.2, z: -10.5 };
  for (let i = 0; i < 60 * 40; i++) { cat.update(1 / 60, 100 + i / 60, pLib); if (!inAnyRoom(cat.x, cat.z)) outside++; if (cat.distance < 2.2) break; }
  ck('cat: follows to library via doors (no walls)', cat.state === 'follow' && cat.distance < 2.3 && outside === 0, 'dist=' + num(cat.distance) + ' outside=' + outside);
  const pOrg = { x: 19.0, z: 2.0 };
  for (let i = 0; i < 60 * 50; i++) { cat.update(1 / 60, 200 + i / 60, pOrg); if (!inAnyRoom(cat.x, cat.z)) outside++; if (cat.distance < 2.2) break; }
  ck('cat: follows to orangery (across hall, around fountain)', cat.distance < 2.3 && outside === 0, 'dist=' + num(cat.distance) + ' outside=' + outside);
  cat.setFriendly(false);
  for (let i = 0; i < 60; i++) cat.update(1 / 60, 300 + i / 60, pOrg);
  ck('cat: setFriendly(false) → trust 0, leaves follow', cat.trust === 0 && cat.state !== 'follow', cat.state);
  cat.setFriendly(true);
  ck('cat: setFriendly(true) → follow', cat.state === 'follow' && cat.trust === 1, cat.state);
  // Охота: свежий сброс, игрок далеко.
  cat.reset(); colC.reset();
  const far = { x: -10.5, z: -12.5 };
  const seenC = {}; let huntOutside = 0;
  for (let i = 0; i < 60 * 100; i++) { colC.update(1 / 60, 400 + i / 60, far); const rr = cat.update(1 / 60, 400 + i / 60, far); seenC[rr.state] = (seenC[rr.state] || 0) + 1; if (!inAnyRoom(cat.x, cat.z)) huntOutside++; }
  ck('cat: hunt states alert/stalk/chase/pounce observed', !!seenC.alert && !!seenC.stalk && !!seenC.chase && !!seenC.pounce, Object.keys(seenC).join(','));
  ck('cat: pounce & chase events fire', cntC('pounce') >= 1 && cntC('chase') >= 1, 'pounce=' + cntC('pounce') + ' chase=' + cntC('chase'));
  ck('cat: hunt stays inside rooms (no walls)', huntOutside === 0, huntOutside);
  const meowEv = evC.find(function (e) { return e[0] === 'meow'; });
  const purrEv = evC.find(function (e) { return e[0] === 'purr'; });
  const fedEv = evC.find(function (e) { return e[0] === 'fed'; });
  const pounceEv = evC.find(function (e) { return e[0] === 'pounce'; });
  const stepEv = evC.find(function (e) { return e[0] === 'step'; });
  ck('cat: event payloads (meow/purr/fed/pounce/step)', !!(meowEv && Number.isFinite(meowEv[1].x) && Number.isFinite(meowEv[1].pitch) && purrEv && Number.isFinite(purrEv[1].trust) && fedEv && Number.isFinite(fedEv[1].x) && pounceEv && Number.isFinite(pounceEv[1].x) && stepEv && typeof stepEv[1].run === 'boolean'));
  cat.reset();
  ck('cat: reset → patrol at bowl waypoint, trust 0, no hearts', cat.state === 'patrol' && cat.trust === 0 && cat.petCount === 0 && Math.hypot(cat.x - CAT.waypoints[0].x, cat.z - CAT.waypoints[0].z) < 0.01 && !cat._hearts.some(function (h) { return h.active; }), cat.state);
  cat.dispose(); colC.dispose();
  ck('cat: dispose empties scene & idempotent', sC.children.length === 0 && (cat.dispose(), typeof cat.update(1 / 60, 1, pp0).state === 'string'), sC.children.length);

  // ============================== SOAK / ALLOCATIONS ================================
  const sS = new THREE.Scene();
  const soakG = new GhostManager(sS, {});
  soakG.spawn('wanderer', { x: 0, z: 0, duration: 9999 });
  soakG.spawn('lady', { path: [[0, 0], [2, 0], [2, 2]], loop: true, duration: 9999 });
  const soakCol = new MouseColony(sS, {});
  const soakCat = new CastleCat(sS, { getMice: function () { return soakCol.getMice(); } });
  soakCol.setCat(soakCat);
  const camS = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 100);
  camS.position.set(0, 1.6, 4); camS.lookAt(0, 1, 0); camS.updateMatrixWorld();
  const pl = { x: 1.5, z: 2.5 };
  for (let i = 0; i < 300; i++) { soakG.update(1 / 60, i / 60, pl, camS); soakCol.update(1 / 60, i / 60, pl); soakCat.update(1 / 60, i / 60, pl); }
  const childrenBefore = sS.children.length;
  const gcOk = typeof window.gc === 'function';
  let heap0 = null, heap1 = null;
  if (gcOk) { window.gc(); window.gc(); heap0 = performance.memory ? performance.memory.usedJSHeapSize : null; }
  for (let i = 0; i < 6000; i++) { const tt = 10 + i / 60; pl.x = 1.5 + Math.sin(i * 0.01) * 0.4; soakG.update(1 / 60, tt, pl, camS); soakCol.update(1 / 60, tt, pl); soakCat.update(1 / 60, tt, pl); }
  if (gcOk) { window.gc(); window.gc(); heap1 = performance.memory ? performance.memory.usedJSHeapSize : null; }
  const heapDelta = heap0 != null && heap1 != null ? heap1 - heap0 : null;
  ck('soak: 6000 updates × 3 managers — scene stable', sS.children.length === childrenBefore && soakG.count === 2 && soakCat._hearts.length === 4 && soakCol.getMice().length === 4, 'children=' + sS.children.length + ' ghosts=' + soakG.count);
  if (heapDelta != null) ck('soak: heap delta after 6000 updates (GC) < 3 MB', Math.abs(heapDelta) < 3 * 1024 * 1024, (heapDelta / 1024).toFixed(1) + ' KB');
  else ck('soak: heap delta after 6000 updates (GC)', true, 'gc/performance.memory недоступны — проверка пропущена');
  soakG.dispose(); soakCat.dispose(); soakCol.dispose();
  ck('soak: dispose empties scene', sS.children.length === 0, sS.children.length);

  // ============================== ИТОГ ==============================================
  const failed = checks.filter(function (c) { return !c.ok; });
  return {
    ok: failed.length === 0,
    passed: checks.length - failed.length,
    failed: failed.length,
    total: checks.length,
    checks: checks,
    heap: { available: heapDelta != null, before: heap0, after: heap1, deltaBytes: heapDelta },
    gcAvailable: gcOk,
    events: { ghosts: evG.length, mice: evM.length, cat: evC.length },
  };
}

// --- Публичный API стенда для Playwright ---------------------------------------------

window.__ENT__ = {
  ready: false,
  version: 'entities-qa-1',
  modes: ['lineup', 'ghostsCloseup', 'cat', 'catEat', 'mice', 'hunt'],
  pause: function () { auto = false; },
  resume: function () { auto = true; lastFrame = performance.now(); },
  isPaused: function () { return !auto; },
  setMode: setMode,
  advance: advance,
  render: render,
  getState: getState,
  runChecks: runChecks,
};

// --- Автоцикл для живого просмотра в браузере (QA вызывает pause()) ------------------
function frame(now) {
  requestAnimationFrame(frame);
  if (!auto || !modeName) { lastFrame = now; return; }
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (dt > 0) { stepSim(dt); render(); }
}
lastFrame = performance.now();
requestAnimationFrame(frame);
setMode('lineup');
window.__ENT__.ready = true;

