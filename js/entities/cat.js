// miniGhost · js/entities/cat.js
// Чёрный кот Уголёк — смотритель мышей замка Чёрного Вереска: логика, AI и публичный API.
// Модель, анимация и эффекты — в cat-model.js; навигационный граф и A* — в cat-nav.js.
//
// Публичный API (docs/CONTRACT.md):
//   const cat = new CastleCat(scene, { onEvent, getMice });
//   cat.update(dt, time, playerPos) → { near, state }   (переиспользуемый объект);
//   cat.getPosition(out?) → THREE.Vector3;  cat.distance → число;  cat.state → строка;
//   cat.pet(playerPos) → { ok, firstTime, count };  cat.call(playerPos);
//   cat.feedBowl() → boolean;  cat.setFriendly(v);  cat.isNear(playerPos, r);
//   cat.reset();  cat.dispose();  cat.getHudStatus() → { text, mood } (для HUD).
//
// Состояния: patrol → wait → ...;  охота: alert (стойка) → stalk (крадётся) → chase (погоня) → pounce (прыжок);
// еда: toBowl → eat;  ласка: pet;  следование: follow.  Погоня запускается, когда мышь не в норе.
// Кот ходит по waypoints из CAT.waypoints, а к мышам/игроку/миске идёт по навигационному графу
// (cat-nav.js: waypoints + центры проёмов + обходные узлы; стены и крупная мебель учтены).
//
// AI в двух словах (приоритеты в update, сверху вниз):
//   1) pet (1.5 с) — кот сидит, жмурится, мурчит; после — возврат к прерванному делу (еда/миска) или follow;
//   2) toBowl → eat (2.5 с, 4 укуса, событие 'fed' в конце) → trust ≥ 0.75, friendlyFollow = true;
//   3) pounce (0.5 с, полёт по параболе) → chase, если мышь ещё видна, иначе конец охоты;
//   4) alert (0.5 с, стойка) → stalk (0.72 м/с, крадётся; мыши чуют кота только с ~2.4 м)
//        → при сближении < 2.3 м — pounce; если мышь сорвалась в flee или убежала > 5.2 м — chase (3.05 м/с);
//   5) follow — если есть _followTime (после call/feed/pet) или friendlyFollow (после еды / trust ≥ 0.55):
//        идёт к игроку по маршруту, останавливается в 1.3 м, садится, смотрит, иногда мурчит;
//   6) иначе — охота на ближайшую видимую мышь (getMice(): не hidden, < HUNT_RADIUS, прямая видимость),
//        либо патруль: patrol → wait (по CAT.waypoints с их wait/look) → patrol → ...
//
// Таймеры и кулдауны: _meowCooldown (3–14 с), _purrCooldown (6–8 с), _pounceCooldown (0.8 с),
// _senseTimer (0.18 с — частота пересканирования мышей), _blinkTimer (2.4–5.6 с),
// _followTime (14 с после call, 20 с после еды, 6 с после поглаживания).
// Охота ограничена HUNT_TIMEOUT = 9 с; при пропаже мыши (спряталась) или потере видимости кот
// возвращается к тому, что важнее: follow (если хочет следовать) или патруль с ближайшего waypoint.
//
// Баланс: HUNT_RADIUS (5.2) — с какого расстояния кот замечает мышь; THREAT в mice.js —
// с какого расстояния мыши замечают кота (обычный 2.0, крадущийся/бегущий 2.4);
// побег мыши — MICE.speed * 1.55, погоня кота — 3.05 м/с, крадущийся шаг — 0.72 м/с.
//
// События onEvent(type, payload):
//   'meow'   { x, z, pitch, gain }   — мяукнул (старт охоты, зов, приход к миске, иногда на посту);
//   'purr'   { x, z, trust, count? } — мурчит (поглаживание; иногда сам, усевшись рядом);
//   'pounce' { x, z }                — прыжок на мышь;
//   'chase'  { x, z }                — началась погоня;
//   'step'   { x, z, run }           — шаг/бег (для звука лап);
//   'fed'    { x, z }                — съел сыр из миски (один раз за кормление);
//   'eat'    { x, z }                — укус во время еды.
//
// Без PointLight, без DOM, без звука. В update() нет аллокаций: маршрут пишется в фиксированные
// буферы cat-nav.js, все временные величины — числа; пул сердечек/искр создан заранее.
//
import * as THREE from 'three';
import { CAT, PLAYER } from '../core/config.js';
import { createNavState, resetRoute, followRoute, navClear } from './cat-nav.js';
import { buildCatModel, animateCat, createCatFx, spawnCatHearts, updateCatFx } from './cat-model.js';

const TAU = Math.PI * 2;
const BOWL_SPOT = { x: CAT.waypoints[0].x, z: CAT.waypoints[0].z };
const HUNT_RADIUS = 5.2;
const HUNT_TIMEOUT = 9.0;

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function wrapPi(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
function angleDamp(cur, target, lambda, dt) { return cur + wrapPi(target - cur) * (1 - Math.exp(-lambda * dt)); }

// Детерминированный ГПСЧ для индивидуальности кота (порог мяуканья, мигание, сердечки).
function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class CastleCat {
  // scene — THREE.Scene; onEvent(type, payload) — необязательный колбэк событий;
  // getMice() — необязательный провайдер массива [{id,x,z,state}] (обычно MouseColony.getMice).
  // Модель создаётся сразу; старт — на waypoint 0 («У миски»), state='patrol', trust=0.
  constructor(scene, { onEvent, getMice } = {}) {
    this.scene = scene;
    this.onEvent = typeof onEvent === 'function' ? onEvent : null;
    this.getMice = typeof getMice === 'function' ? getMice : null;
    this._rng = makeRng(0xC47);
    this._disposed = false;
    this.parts = null;
    this.group = null;
    buildCatModel(this);
    this.scene.add(this.group);
    // Буферы маршрута и A*: фиксированные, переиспользуются каждый кадр (см. cat-nav.js).
    this._nav = createNavState();
    // Публичные и служебные поля состояния.
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.state = 'patrol';
    this.trust = 0;
    this.petCount = 0;
    this._lastPlayer = { x: PLAYER.spawn.x, z: PLAYER.spawn.z };
    this._playerDist = 0;
    this._near = false;
    this._lookYaw = 0;
    this._result = { near: false, state: 'patrol' };
    this._posOut = new THREE.Vector3();
    this._hud = { text: 'Сторожит мышей', mood: 'calm' };
    // Пул сердечек и искр для поглаживания (см. cat-model.js).
    createCatFx(this);
    this.reset();
  }

  // --- Публичный API ----------------------------------------------------------------

  // Дистанция до последней известной позиции игрока (обновляется каждый update).
  get distance() { return this._playerDist; }

  // Позиция кота на полу (y=0): заполняет out (THREE.Vector3) или возвращает внутренний _posOut.
  // Возвращённый без out вектор переиспользуется — копируйте его, если храните дольше кадра.
  getPosition(out) {
    const v = out && typeof out.set === 'function' ? out : this._posOut;
    v.set(this.x, 0, this.z);
    return v;
  }

  // Игрок в радиусе r (по умолчанию CAT.petRadius = 2.15) — критерий подсказки «Погладить».
  // Считается по полу (x,z), y не важен; без playerPos возвращает false.
  isNear(playerPos, r) {
    if (!playerPos || !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.z)) return false;
    const rr = Number.isFinite(r) ? r : CAT.petRadius;
    const dx = this.x - playerPos.x, dz = this.z - playerPos.z;
    return dx * dx + dz * dz <= rr * rr;
  }

  // Погладить: только если игрок рядом и кот не в прыжке. Считает поглаживания, повышает trust.
  // Возвращает { ok, firstTime, count }; firstTime — первое поглаживание после reset().
  // Каждое поглаживание: trust +0.14 (при ≥ 0.55 включается следование), 1.5 с мурчания,
  // сердечки/искры, событие 'purr'. Если кот ел или шёл к миске — после ласки вернётся к еде.
  pet(playerPos) {
    if (this._disposed) return { ok: false, firstTime: false, count: this.petCount };
    const p = playerPos && Number.isFinite(playerPos.x) ? playerPos : this._lastPlayer;
    if (this.state === 'pounce' || !this.isNear(p, CAT.petRadius)) {
      return { ok: false, firstTime: false, count: this.petCount };
    }
    const firstTime = this.petCount === 0;
    this.petCount++;
    this.trust = Math.min(1, this.trust + 0.14);
    if (this.trust >= 0.55) this._friendlyFollow = true;
    this._resumeTask = '';
    if (this.state === 'eat') this._resumeTask = 'eat';
    else if (this.state === 'toBowl') this._resumeTask = 'toBowl';
    this._petTimer = 1.5;
    this._followTime = Math.max(this._followTime, 6);
    this.state = 'pet';
    this._targetMouse = null; this._huntTime = 0;
    this._resetRoute();
    this._emit('purr', { x: this.x, z: this.z, trust: this.trust, count: this.petCount });
    this._purrCooldown = 6;
    spawnCatHearts(this);
    return { ok: true, firstTime, count: this.petCount };
  }

  // Подозвать: мяукает и идёт/следует за игроком ~14 с (если ест — доест и придёт).
  call(playerPos) {
    if (this._disposed) return false;
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      this._lastPlayer.x = playerPos.x; this._lastPlayer.z = playerPos.z;
    }
    this._followTime = Math.max(this._followTime, 14);
    this._targetMouse = null; this._huntTime = 0;
    this._emit('meow', { x: this.x, z: this.z, pitch: 1.0, gain: 0.6 });
    this._meowCooldown = 1.5;
    if (this.state === 'pet' || this.state === 'eat' || this.state === 'toBowl' || this.state === 'pounce') return true;
    this._enterFollow();
    return true;
  }

  // Покормить: кот идёт к миске (BOWL_SPOT), ест ~2.5 с, затем trust растёт и он следует за игроком.
  // false — если уже идёт к миске или ест (повторный вызов не нужен).
  feedBowl() {
    if (this._disposed) return false;
    if (this.state === 'toBowl' || this.state === 'eat') return false;
    this._followTime = 0;
    this._targetMouse = null; this._huntTime = 0; this._resumeTask = '';
    this.state = 'toBowl';
    this._resetRoute();
    this._emit('meow', { x: this.x, z: this.z, pitch: 1.08, gain: 0.55 });
    this._meowCooldown = 1.5;
    return true;
  }

  // Дружелюбие: true — trust=1 и кот следует за игроком; false — trust=0, возврат к патрулю.
  setFriendly(v) {
    const on = !!v;
    this.trust = on ? 1 : 0;
    this._friendlyFollow = on;
    if (!on) {
      this._followTime = 0;
      if (this.state === 'follow' || this.state === 'pet') this._resumePatrol();
    } else if (this.state === 'patrol' || this.state === 'wait') {
      this._followTime = Math.max(this._followTime, 12);
      this._enterFollow();
    }
  }

  // Короткий статус для HUD: { text, mood }. Возвращает переиспользуемый объект.
  getHudStatus() {
    const h = this._hud;
    switch (this.state) {
      case 'alert': h.text = 'Следит за мышью'; h.mood = 'hunting'; break;
      case 'stalk': h.text = 'Крадётся за мышью'; h.mood = 'hunting'; break;
      case 'chase': h.text = 'Гонится за мышью'; h.mood = 'hunting'; break;
      case 'pounce': h.text = 'Прыжок!'; h.mood = 'hunting'; break;
      case 'toBowl': h.text = 'Идёт к миске'; h.mood = 'content'; break;
      case 'eat': h.text = 'Ест сыр'; h.mood = 'content'; break;
      case 'pet': h.text = 'Мурчит'; h.mood = 'content'; break;
      case 'follow': h.text = 'Следует за вами'; h.mood = 'content'; break;
      case 'wait': h.text = 'Сидит на посту'; h.mood = 'calm'; break;
      default: h.text = 'Сторожит мышей'; h.mood = 'calm'; break;
    }
    return h;
  }

  // Псевдоним getHudStatus() — на случай, если игра ищет getStatus().
  getStatus() { return this.getHudStatus(); }

  // Безопасная отправка события: ошибка слушателя не должна ломать симуляцию кота.
  _emit(name, payload) {
    if (!this.onEvent) return;
    try { this.onEvent(name, payload); } catch (err) { console.error('[cat] ошибка onEvent(' + name + '):', err); }
  }

  // Хочет ли кот следовать: временный таймер (call/pet) или постоянная привязанность после еды.
  _wantsFollow() {
    return this._followTime > 0 || this._friendlyFollow;
  }

  // Сбросить текущий маршрут (при смене состояния/цели) — буферы в cat-nav.js.
  _resetRoute() {
    resetRoute(this._nav);
  }

  // --- Переходы состояний ------------------------------------------------------------

  // Перейти в следование за игроком (сброс охоты и маршрута).
  _enterFollow() {
    this.state = 'follow';
    this._targetMouse = null; this._huntTime = 0;
    this._resetRoute();
  }

  // Вернуться к патрулю с ближайшего waypoint (после погони, следования, поглаживания).
  _resumePatrol() {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < CAT.waypoints.length; i++) {
      const dx = CAT.waypoints[i].x - this.x, dz = CAT.waypoints[i].z - this.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = i; }
    }
    this.wpIndex = best;
    this.state = 'patrol';
    this.waitTimer = 0;
    this._lookX = null; this._lookZ = null;
    this._targetMouse = null; this._huntTime = 0;
    this._resetRoute();
  }

  // Что делать после 1.5 с ласки: доделать еду/дорогу к миске, иначе follow или патруль.
  _afterPet() {
    if (this._resumeTask === 'eat') { this._resumeTask = ''; this.state = 'eat'; this._eatTimer = Math.max(this._eatTimer, 0.8); return; }
    if (this._resumeTask === 'toBowl') { this._resumeTask = ''; this.state = 'toBowl'; this._resetRoute(); return; }
    if (this._wantsFollow()) this._enterFollow(); else this._resumePatrol();
  }

  // Начать есть: 2.5 с у миски, 4 укуса с событием 'eat', затем 'fed' и следование за игроком.
  _startEating() {
    this.state = 'eat';
    this._eatTimer = 2.5;
    this._biteTimer = 0.3;
    this._biteCount = 0;
    this._faceTarget = Math.atan2(CAT.bowl.x - this.x, CAT.bowl.z - this.z);
    this._resetRoute();
  }

  // Сыр съеден: trust ≥ 0.75, friendlyFollow = true, события 'fed' и 'purr', переход к follow.
  _finishEating() {
    this.trust = Math.max(this.trust, 0.75);
    this._friendlyFollow = true;
    this._followTime = Math.max(this._followTime, 20);
    this._emit('fed', { x: this.x, z: this.z });
    this._emit('purr', { x: this.x, z: this.z, trust: this.trust });
    this._purrCooldown = 6;
    this._enterFollow();
  }

  // Выбрать ближайшую видимую мышь не в норе (раз в ~0.18 с). Видимость — прямая по navClear
  // (стены/мебель не дают коту «учуять» мышь за стеной). Ссылка на объект из getMice() живая.
  _senseMice() {
    this._targetMouse = null;
    if (!this.getMice) return;
    const list = this.getMice();
    if (!list || !list.length) return;
    let best = null, bestD = HUNT_RADIUS * HUNT_RADIUS;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m || m.state === 'hidden') continue;
      const dx = m.x - this.x, dz = m.z - this.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > bestD) continue;
      if (!navClear(this.x, this.z, m.x, m.z, true)) continue;
      bestD = d2; best = m;
    }
    this._targetMouse = best;
  }

  // Стойка: замереть, развернуться к мыши, тихо мяукнуть; через 0.5 с — stalk или chase.
  _beginHunt(mouse) {
    this._targetMouse = mouse;
    this._huntTime = 0;
    this._alertTimer = 0.5;
    this._pounceCooldown = 0;
    this.state = 'alert';
    this._faceTarget = Math.atan2(mouse.x - this.x, mouse.z - this.z);
    this._resetRoute();
    if (this._meowCooldown <= 0) {
      this._emit('meow', { x: this.x, z: this.z, pitch: 1.08, gain: 0.38 });
      this._meowCooldown = 3.0;
    }
  }

  // Охота окончена (мышь спряталась / таймаут / далеко): follow, если тянет к игроку, иначе патруль.
  _endHunt() {
    this._targetMouse = null;
    this._huntTime = 0;
    if (this._wantsFollow()) this._enterFollow(); else this._resumePatrol();
  }

  // Прыжок: цель — текущая точка мыши, но не дальше 2.3 м; полёт 0.5 с, событие 'pounce'.
  _beginPounce(mouse) {
    const dx = mouse.x - this.x, dz = mouse.z - this.z;
    const d = Math.hypot(dx, dz) || 1;
    const reach = Math.min(d, 2.3);
    this._pounceFromX = this.x;
    this._pounceFromZ = this.z;
    this._pounceToX = this.x + (dx / d) * reach;
    this._pounceToZ = this.z + (dz / d) * reach;
    this._pounceT = 0;
    this._pounceDur = 0.5;
    this._pounceCooldown = 0.8;
    this.state = 'pounce';
    this._faceTarget = Math.atan2(dx, dz);
    this._resetRoute();
    this._emit('pounce', { x: this.x, z: this.z });
  }

  // Полёт: x,z по ease-out квадратичной кривой; приземление — chase, если мышь рядом (< 2.2 м),
  // иначе охота заканчивается. Высоту параболы считает анимация (sin(π·t)).
  _updatePounce(dt) {
    this._pounceT += dt;
    const t = clamp01(this._pounceT / this._pounceDur);
    const e = 1 - (1 - t) * (1 - t);
    this.x = this._pounceFromX + (this._pounceToX - this._pounceFromX) * e;
    this.z = this._pounceFromZ + (this._pounceToZ - this._pounceFromZ) * e;
    if (t >= 1) {
      const mouse = this._targetMouse;
      if (mouse && mouse.state !== 'hidden' && Math.hypot(mouse.x - this.x, mouse.z - this.z) < 2.2) {
        this.state = 'chase';
        this._resetRoute();
      } else {
        this._endHunt();
      }
    }
  }

  // Состояния охоты: alert (стойка) → stalk (крадётся) → chase (погоня) → pounce (прыжок).
  // Мыши замечают кота в stalk/chase/pounce с ~2.4 м (THREAT.catAggro в mice.js) и убегают в нору.
  _updateHunt(dt) {
    const mouse = this._targetMouse;
    if (!mouse || mouse.state === 'hidden') { this._endHunt(); return; }
    this._huntTime += dt;
    if (this._huntTime > HUNT_TIMEOUT) { this._endHunt(); return; }
    const dx = mouse.x - this.x, dz = mouse.z - this.z;
    const md = Math.hypot(dx, dz);
    if (md > HUNT_RADIUS + 2.5) { this._endHunt(); return; }
    if (this.state === 'alert') {
      this._alertTimer -= dt;
      this._faceTarget = Math.atan2(dx, dz);
      if (this._alertTimer <= 0) {
        if (md < 2.4) { this.state = 'chase'; this._emit('chase', { x: this.x, z: this.z }); }
        else this.state = 'stalk';
        this._resetRoute();
      }
    } else if (this.state === 'stalk') {
      this._followRoute(mouse.x, mouse.z, 0.72, dt);
      if (md < 2.3) this._beginPounce(mouse);
      else if (md > 5.2 || mouse.state === 'flee') { this.state = 'chase'; this._resetRoute(); this._emit('chase', { x: this.x, z: this.z }); }
    } else if (this.state === 'chase') {
      this._followRoute(mouse.x, mouse.z, 3.05, dt);
      if (md < 2.4 && this._pounceCooldown <= 0) this._beginPounce(mouse);
    }
  }

  // Следование: идти к игроку, пока дистанция > 1.3 м (дальше — быстрее); встав рядом —
  // смотреть на игрока и изредка мурчать (если trust ≥ 0.35).
  _updateFollow(dt) {
    const px = this._lastPlayer.x, pz = this._lastPlayer.z;
    this._faceTarget = this._lookYaw;
    if (this._playerDist > 1.3) {
      this._followRoute(px, pz, this._playerDist > 3.2 ? 2.35 : 1.85, dt);
    } else if (this._purrCooldown <= 0 && this.trust >= 0.35) {
      this._emit('purr', { x: this.x, z: this.z, trust: this.trust });
      this._purrCooldown = 8.0;
    }
  }

  // Патруль по CAT.waypoints: дойти → ждать wp.wait (глядя на wp.look) → следующий waypoint.
  // В помеченных точках (wp.label) кот иногда мяукает; по кругу — 16 точек, включая кухню и галерею.
  _updatePatrol(dt) {
    const wps = CAT.waypoints;
    if (this.state === 'patrol') {
      const wp = wps[this.wpIndex];
      const d = this._followRoute(wp.x, wp.z, 1.12, dt);
      if (d <= 0.14) {
        this.state = 'wait';
        this.waitTimer = wp.wait == null ? 0.7 : wp.wait;
        this._lookX = wp.look ? wp.look[0] : null;
        this._lookZ = wp.look ? wp.look[1] : null;
        this._resetRoute();
        if (wp.label && this._meowCooldown <= 0 && this._rng() < 0.4) {
          this._emit('meow', { x: this.x, z: this.z, pitch: 0.92, gain: 0.42 });
          this._meowCooldown = 14;
        }
      }
    } else {
      this.waitTimer -= dt;
      if (this._lookX != null) this._faceTarget = Math.atan2(this._lookX - this.x, this._lookZ - this.z);
      else {
        const next = wps[(this.wpIndex + 1) % wps.length];
        this._faceTarget = Math.atan2(next.x - this.x, next.z - this.z);
      }
      if (this.waitTimer <= 0) {
        this.wpIndex = (this.wpIndex + 1) % wps.length;
        this.state = 'patrol';
        this._resetRoute();
      }
    }
  }

  // --- Главный шаг симуляции ---------------------------------------------------------

  // dt ограничивается 0..0.05 с. playerPos — {x,z} или Vector3. Возвращает { near, state }.
  // near = игрок в радиусе CAT.petRadius (для подсказки «Погладить»); state — текущее состояние.
  // Порядок ветвей = приоритеты (см. «AI в двух словах» в шапке файла).
  update(dt, time, playerPos) {
    if (this._disposed) return this._result;
    if (!(dt > 0)) dt = 0; else if (dt > 0.05) dt = 0.05;
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      this._lastPlayer.x = playerPos.x; this._lastPlayer.z = playerPos.z;
    }
    const px = this._lastPlayer.x, pz = this._lastPlayer.z;
    this._playerDist = Math.hypot(this.x - px, this.z - pz);
    this._near = this._playerDist <= CAT.petRadius;
    this._lookYaw = Math.atan2(px - this.x, pz - this.z);
    // Кулдауны и таймеры.
    if (this._meowCooldown > 0) this._meowCooldown -= dt;
    if (this._purrCooldown > 0) this._purrCooldown -= dt;
    if (this._pounceCooldown > 0) this._pounceCooldown -= dt;
    if (this._followTime > 0) this._followTime = Math.max(0, this._followTime - dt);
    this._senseTimer -= dt;
    if (this._senseTimer <= 0) {
      this._senseTimer = 0.18;
      this._senseMice();
    }
    this._blinkTimer -= dt;
    if (this._blinkTimer <= 0) { this._blinkTimer = 2.4 + this._rng() * 3.2; this._blink = 0.13; }
    if (this._blink > 0) this._blink -= dt;
    // _faceTarget — куда кот поворачивается в этом кадре; _moveSpeed — фактическая скорость для анимации.
    this._faceTarget = this.yaw;
    this._moveSpeed = 0;
    const st = this.state;
    if (st === 'pet') {
      this._petTimer -= dt;
      this._faceTarget = this._lookYaw;
      if (this._petTimer <= 0) this._afterPet();
    } else if (st === 'toBowl') {
      if (this._followRoute(BOWL_SPOT.x, BOWL_SPOT.z, 1.95, dt) <= 0.16) this._startEating();
    } else if (st === 'eat') {
      this._faceTarget = Math.atan2(CAT.bowl.x - this.x, CAT.bowl.z - this.z);
      this._eatTimer -= dt;
      this._biteTimer -= dt;
      if (this._biteTimer <= 0 && this._biteCount < 4) {
        this._biteCount++; this._biteTimer = 0.46;
        this._emit('eat', { x: this.x, z: this.z });
      }
      if (this._eatTimer <= 0) this._finishEating();
    } else if (st === 'pounce') {
      this._updatePounce(dt);
    } else if (st === 'alert' || st === 'stalk' || st === 'chase') {
      this._updateHunt(dt);
    } else if (this._wantsFollow()) {
      if (st !== 'follow') this._enterFollow();
      this._updateFollow(dt);
    } else if (this._targetMouse) {
      this._beginHunt(this._targetMouse);
      this._updateHunt(dt);
    } else if (st === 'follow') {
      this._resumePatrol();
      this._updatePatrol(dt);
    } else {
      this._updatePatrol(dt);
    }
    if (this._moveSpeed > 0.1) {
      this._stepTimer -= dt;
      if (this._stepTimer <= 0) {
        const run = this._moveSpeed > 2.2;
        this._stepTimer = run ? 0.19 : 0.32;
        this._emit('step', { x: this.x, z: this.z, run });
      }
    }
    this.yaw = angleDamp(this.yaw, this._faceTarget, 9, dt);
    animateCat(this, dt, time);
    updateCatFx(this, dt);
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.yaw;
    this._result.near = this._near;
    this._result.state = this.state;
    return this._result;
  }

  // --- Маршрут (реализация в cat-nav.js) ---------------------------------------------

  // Обёртка для AI: идти к (tx,tz) по маршруту; возвращает оставшуюся дистанцию до цели.
  _followRoute(tx, tz, speed, dt) {
    return followRoute(this._nav, this, tx, tz, speed, dt);
  }

  // --- Сброс и очистка ---------------------------------------------------------------

  // Вернуть кота к миске (waypoint 0), в патруль, trust=0, без сердечек. Событий не шлёт.
  reset() {
    if (this._disposed) return;
    this._rng = makeRng(0xC47);
    const wp0 = CAT.waypoints[0];
    this.x = wp0.x;
    this.z = wp0.z;
    this.yaw = Math.atan2(CAT.waypoints[1].x - wp0.x, CAT.waypoints[1].z - wp0.z);
    this._faceTarget = this.yaw;
    // Патруль и доверие.
    this.wpIndex = 1;
    this.waitTimer = 0;
    this._lookX = null;
    this._lookZ = null;
    this.state = 'patrol';
    this.trust = 0;
    this.petCount = 0;
    this._friendlyFollow = false;
    this._followTime = 0;
    // Таймеры состояний.
    this._petTimer = 0;
    this._eatTimer = 0;
    this._biteTimer = 0;
    this._biteCount = 0;
    this._alertTimer = 0;
    this._huntTime = 0;
    this._targetMouse = null;
    this._senseTimer = 0;
    this._pounceT = 0;
    this._pounceDur = 0.5;
    this._pounceCooldown = 0;
    this._meowCooldown = 0;
    this._purrCooldown = 0;
    this._stepTimer = 0;
    this._blinkTimer = 2.0;
    this._blink = 0;
    this._resumeTask = '';
    this._resetRoute();
    // Сглаженные величины анимации (см. cat-model.js).
    this._gait = 0;
    this._moveSpeed = 0;
    this._sit = 0;
    this._eat = 0;
    this._crouch = 0;
    this._happy = 0;
    this._headYaw = 0;
    // Игрок по умолчанию — точка спавна; дистанция и near пересчитываются сразу.
    this._lastPlayer.x = PLAYER.spawn.x;
    this._lastPlayer.z = PLAYER.spawn.z;
    this._playerDist = Math.hypot(this.x - PLAYER.spawn.x, this.z - PLAYER.spawn.z);
    this._near = this._playerDist <= CAT.petRadius;
    this._lookYaw = 0;
    for (let i = 0; i < this._hearts.length; i++) {
      this._hearts[i].active = false;
      this._hearts[i].mesh.visible = false;
    }
    for (let i = 0; i < this._sparks.length; i++) {
      this._sparks[i].active = false;
      this._sparks[i].mesh.visible = false;
    }
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.yaw;
    this._result.near = this._near;
    this._result.state = this.state;
    animateCat(this, 0, 0);
  }

  // Полная очистка: убрать группу со сцены, освободить геометрии/материалы. Идемпотентно.
  dispose() {
    if (this._disposed) return;
    this.scene.remove(this.group);
    for (const key in this._geos) this._geos[key].dispose();
    for (const key in this._mats) this._mats[key].dispose();
    for (let i = 0; i < this._hearts.length; i++) this._hearts[i].mat.dispose();
    for (let i = 0; i < this._sparks.length; i++) this._sparks[i].mat.dispose();
    this._hearts.length = 0; this._sparks.length = 0;
    this._disposed = true;
  }
}
