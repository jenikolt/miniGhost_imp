// miniGhost · js/entities/ghosts.js
// Призраки замка Чёрного Вереска: десять персонажей с собственной фигурой, пластикой и характером.
// Менеджер отвечает за жизнь на сцене: появление, маршруты, взгляд на игрока, эмоции, исчезновение.
// Модели — ghost-models-a/b.js (станок ghost-kit.js), шейдеры — ghost-material.js, пластика — ghost-anim.js.
//
// Публичный API (docs/CONTRACT.md, раздел entities, и v2):
//   const ghosts = new GhostManager(scene, { onEvent });
//   ghosts.spawn(id, opts) → boolean     — создать/пересоздать (false: неизвестный id или он уже resident);
//   ghosts.update(dt, time, playerPos, camera) → { strength, ids };
//   ghosts.clear({ residents:true }?)    — убрать гостей (с residents:true — вообще всех);
//   ghosts.remove(id, { fade:true }?) → boolean — убрать одного, плавно или сразу;
//   ghosts.has(id); ghosts.count; ghosts.getActiveIds() — гости без постоянных жителей (has видит всех);
//   ghosts.residentIds; ghosts.isResident(id);
//   ghosts.setEmotion(id, 'idle'|'talk'|'joy'|'sad') → boolean;
//   ghosts.setTint(id, k) → boolean      — плавный переход к золотому «рассветному» цвету, k 0..1;
//   ghosts.headPosition(id, outVector3) → boolean — мировая точка лица;
//   ghosts.prewarm(renderer?, camera?, ids?) — заранее построить куклы и скомпилировать шейдеры;
//   ghosts.dispose().
//
// opts: { x, z, y?, yaw?, path?: [[x,z] | [x,z,y], ...], facePlayer?, duration?, fromPlayer?, loop?, pingPong?,
//         speed?, resident?, emotion?, tint? }
//   x, z        — стартовая точка; при fromPlayer — смещение от игрока;
//   path        — точки маршрута; после последней призрак парит на месте,
//                 loop:true зацикливает, pingPong:true гоняет туда-обратно;
//   fromPlayer  — старт в ~2.4 м перед игроком, чуть в стороне от прицела, затем дрейф к игроку;
//   facePlayer  — в паузах и на стоянке поворачиваться к игроку;
//   duration    — полное время жизни, включая появление и растворение; по умолчанию 11 с;
//   resident    — житель: стоит у (x, z, yaw), занят своим делом, оборачивается к игроку ближе 3 м,
//                 (с facePlayer:true — ближе 8 м), живёт до remove()/clear({residents:true}), не входит в count, ids и getActiveIds().
//
// События: onEvent('ghost-spawn', { id, resident }) и onEvent('ghost-gone', { id, resident }) — по одному разу.
// update() возвращает переиспользуемый объект { strength, ids }: strength 0..1 — максимальная заметность
// (плотность × близость × вес × видимость через стены; житель даёт не больше 0.12), ids — живой массив.
// Кукла каждого персонажа строится один раз и переиспользуется; в update() нет аллокаций.
// Ни PointLight, ни DOM, ни звука — только Three.js, config и математика.
import * as THREE from 'three';
import { GHOSTS, PLAYER, ROOMS } from '../core/config.js';
import { TAU, clamp01 } from './ghost-kit.js';
import { createGhostMaterials, createFxGeometry } from './ghost-material.js';
import { createRig, createAnimState, animateGhost, writeBones } from './ghost-anim.js';
import { buildWanderer, buildScribe, buildLady, buildCook, buildKeykeeper } from './ghost-models-a.js';
import { buildOrganist, buildGardener, buildDancer, buildChild, buildStargazer } from './ghost-models-b.js';

const FADE_IN = 1.15; const FADE_OUT = 1.25; const DEFAULT_DURATION = 11.0;
const RESIDENT_STRENGTH = 0.12; const RESIDENT_NEAR = 3.0; const LOOK_FAR = 6.5; const EMOTIONS = ['idle', 'talk', 'joy', 'sad'];
const BUILDERS = {
  wanderer: buildWanderer, scribe: buildScribe, lady: buildLady, cook: buildCook, keykeeper: buildKeykeeper,
  organist: buildOrganist, gardener: buildGardener, dancer: buildDancer, child: buildChild, stargazer: buildStargazer,
};
const _fwdTmp = new THREE.Vector3();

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
  if (b) ROOM_BOUNDS.push({ id: roomKey, minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ });
}
function roomAt(x, z) {
  for (let i = 0; i < ROOM_BOUNDS.length; i++) {
    const r = ROOM_BOUNDS[i];
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r.id;
  }
  return '';
}

// Стартовые точки, если вызывающий не передал x/z и path (свободные места в комнатах).
const DEFAULT_SPAWN = {
  wanderer: { x: -0.4, z: 0.2, yaw: 0.6 },
  scribe: { x: -6.9, z: -10.4, yaw: Math.PI },
  lady: { x: -6.9, z: 4.35, yaw: 0.1 },
  cook: { x: 9.0, z: 9.35, yaw: 0.6 },
  organist: { x: 7.15, z: -10.3, yaw: Math.PI },
  gardener: { x: 18.3, z: 1.1, yaw: -1.9 },
  dancer: { x: 0.0, z: 0.0, yaw: 0.2 },
  child: { x: 14.05, z: 1.55, yaw: 0.0 },
  keykeeper: { x: 1.15, z: 8.3, yaw: -Math.PI / 2 },
  stargazer: { x: -1.25, z: -10.4, yaw: 0.5 },
};

// Кукла персонажа: геометрия + скелет + материалы. Строится один раз на менеджер.
function buildPuppet(id) {
  const cfg = GHOSTS[id]; const s = cfg.scale; const model = BUILDERS[id](cfg.palette); const look = model.look;
  look.hem = [look.hem[0] * s, look.hem[1] * s]; look.top *= s; look.radius *= s;
  for (const q of model.S.quads) q.size *= s;
  const mats = createGhostMaterials(look); const geo = model.S.build(); const fxGeo = createFxGeometry(look, model.S.quads);
  const group = new THREE.Group(); group.name = 'ghost:' + id;
  const depth = new THREE.Mesh(geo, mats.depth), body = new THREE.Mesh(geo, mats.body), fx = new THREE.Mesh(fxGeo, mats.fx);
  depth.renderOrder = 0; body.renderOrder = 1; fx.renderOrder = 2;
  for (const m of [depth, body, fx]) { m.castShadow = false; m.receiveShadow = false; m.userData.noShadow = true; group.add(m); }
  group.userData.ghost = id;
  return { id, group, geo, fxGeo, mats, rig: createRig(model.S, s), pose: model.pose, look };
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

export class GhostManager {
  constructor(scene, { onEvent } = {}) {
    this.scene = scene; this.onEvent = typeof onEvent === 'function' ? onEvent : null;
    this._puppets = new Map(); this._ghosts = []; this._byId = new Map();
    this._ids = []; this._resIds = [];
    this._result = { strength: 0, ids: this._ids };
    this._lastPlayer = { x: PLAYER.spawn.x, z: PLAYER.spawn.z };
    this._camera = null; this._spawnSerial = 0; this._disposed = false; this._time = 0;
  }

  get count() { return this._ids.length; }
  get residentIds() { return this._resIds; } // живой массив: копируйте перед удалением в цикле
  has(id) { return this._byId.has(id); }
  isResident(id) { const g = this._byId.get(id); return !!(g && g.resident); }
  getActiveIds() { return this._ids.slice(); }

  _emit(name, payload) {
    if (!this.onEvent) return;
    try { this.onEvent(name, payload); } catch (err) { console.error('[ghosts] ошибка onEvent(' + name + '):', err); }
  }

  _puppet(id) {
    let p = this._puppets.get(id);
    if (!p) { p = buildPuppet(id); this._puppets.set(id, p); }
    return p;
  }

  // Построить куклы заранее (загрузочный экран) и, если передан рендерер, скомпилировать шейдеры.
  prewarm(renderer, camera, ids = Object.keys(BUILDERS)) {
    if (this._disposed) return;
    for (const id of ids) if (BUILDERS[id] && GHOSTS[id]) this._puppet(id);
    if (!renderer || !camera) return;
    const p = this._puppets.values().next().value; if (!p || p.group.parent) return;
    this.scene.add(p.group); renderer.compile(this.scene, camera); this.scene.remove(p.group);
  }

  spawn(id, opts = {}) {
    if (this._disposed) return false;
    const cfg = GHOSTS[id];
    if (!cfg || !BUILDERS[id]) { console.warn('[ghosts] неизвестный id призрака:', id); return false; }
    const prev = this._byId.get(id);
    if (prev && prev.resident && prev.dying < 0) return false; // житель занят своим делом
    const resident = opts.resident === true; const px = this._lastPlayer.x, pz = this._lastPlayer.z; const fromPlayer = opts.fromPlayer === true && !resident;
    const path = !resident && Array.isArray(opts.path) && opts.path.length ? opts.path : null;
    const n = path ? path.length : 0; const home = DEFAULT_SPAWN[id] || DEFAULT_SPAWN.wanderer; let sx, sz;
    if (fromPlayer) {
      let fx = 1, fz = 0; const cam = this._camera;
      if (cam && cam.getWorldDirection) {
        cam.getWorldDirection(_fwdTmp); const fl = Math.hypot(_fwdTmp.x, _fwdTmp.z);
        if (fl > 0.0001) { fx = _fwdTmp.x / fl; fz = _fwdTmp.z / fl; }
      }
      const side = hash01(id, this._spawnSerial + 3) < 0.5 ? -1 : 1;
      const lateral = 0.6 + hash01(id, this._spawnSerial + 5) * 0.25;
      sx = px + (Number.isFinite(opts.x) ? opts.x : fx * 2.4 - fz * lateral * side);
      sz = pz + (Number.isFinite(opts.z) ? opts.z : fz * 2.4 + fx * lateral * side);
    } else if (Number.isFinite(opts.x) && Number.isFinite(opts.z)) {
      sx = opts.x; sz = opts.z;
    } else if (n) {
      sx = Number.isFinite(path[0][0]) ? path[0][0] : 0; sz = Number.isFinite(path[0][1]) ? path[0][1] : 0;
    } else { sx = home.x; sz = home.z; }
    // Тот же персонаж рядом — проявляется с текущей плотности, без повторного мигания.
    const carry = prev && Math.hypot(prev.x - sx, prev.z - sz) < 1.2 ? prev.fade : 0;
    if (prev) this._removeGhost(prev, true);

    const duration = resident ? Infinity : Number.isFinite(opts.duration) && opts.duration > 0 ? opts.duration : DEFAULT_DURATION;
    const fadeIn = Math.min(FADE_IN, duration * 0.32); const fadeOut = Math.min(FADE_OUT, duration * 0.34);
    const pathX = n ? new Float32Array(n) : null, pathZ = n ? new Float32Array(n) : null, pathY = n ? new Float32Array(n) : null;
    for (let i = 0; i < n; i++) {
      const p = path[i]; pathX[i] = Number.isFinite(p[0]) ? p[0] : 0;
      pathZ[i] = Number.isFinite(p[1]) ? p[1] : 0; pathY[i] = Number.isFinite(p[2]) ? p[2] : NaN;
    }
    const facePlayer = opts.facePlayer === true || (fromPlayer && opts.facePlayer !== false);
    let yaw0 = Number.isFinite(opts.yaw) ? opts.yaw : home.yaw;
    if (n) {
      const ti = n > 1 && Math.hypot(pathX[0] - sx, pathZ[0] - sz) < 0.15 ? 1 : 0;
      yaw0 = Math.atan2(pathX[ti] - sx, pathZ[ti] - sz);
    }
    if (!resident && (fromPlayer || facePlayer)) yaw0 = Math.atan2(px - sx, pz - sz);

    const pup = this._puppet(id); const u = pup.mats.u;
    const g = {
      id, cfg, resident, puppet: pup, group: pup.group, rig: pup.rig, pose: pup.pose, u, anim: createAnimState(pup.pose),
      x: sx, z: sz, groundY: Number.isFinite(opts.y) ? opts.y : (n && Number.isFinite(pathY[0]) ? pathY[0] : 0), groundYTarget: 0,
      yaw: yaw0, yawTarget: yaw0, homeYaw: yaw0, hasYawTarget: false,
      age: carry * fadeIn, duration, fadeIn, fadeOut, fade: carry, dying: -1, state: 'in', gone: false,
      pathX, pathZ, pathY, pathLen: n, pathIdx: 0, pathDir: 1, loop: opts.loop === true, pingPong: opts.pingPong === true,
      facePlayer, fromPlayer, mode: n ? 'path' : (fromPlayer ? 'approach' : 'hover'),
      speed: cfg.speed * (Number.isFinite(opts.speed) ? opts.speed : 1),
      hoverBase: 0.05 + cfg.float * 0.55, standoff: 1.65 + cfg.scale * 0.2, phase: hash01(id, this._spawnSerial * 17 + 1) * 40,
      moving: false, spin: 0, emotion: 'idle', tint: clamp01(Number(opts.tint) || 0), lookYaw: 0, lookPitch: 0, lookK: 0, velX: 0, velZ: 0,
    };
    g.groundYTarget = g.groundY; g.anim.tint = g.tint; u.uPhase.value = g.phase; u.uDis.value = 1 - g.fade; u.uVel.value.set(0, 0, 0);
    this._ghosts.push(g); this._byId.set(id, g); this._spawnSerial++;
    (resident ? this._resIds : this._ids).push(id);
    this.scene.add(g.group); if (opts.emotion) this.setEmotion(id, opts.emotion);
    this._pose(g, 0, this._time);
    this._emit('ghost-spawn', { id, resident });
    return true;
  }

  // Поза, матрицы костей и положение группы — общая часть спавна и кадра.
  _pose(g, dt, time) {
    const u = g.u; const bob = animateGhost(g, dt, time, u); writeBones(g.rig, u.uBones.value);
    const y = g.hoverBase + bob * g.cfg.scale - (1 - g.fade) * 0.1;
    g.group.position.set(g.x + Math.sin(time * 0.6 + g.phase) * 0.02, g.groundY + y, g.z + Math.cos(time * 0.5 + g.phase) * 0.018);
    u.uTime.value = time; u.uFloor.value = -y; u.uDis.value = 1 - g.fade;
  }

  setEmotion(id, emotion) {
    const g = this._byId.get(id); if (!g || EMOTIONS.indexOf(emotion) < 0) return false;
    if (emotion === 'joy') g.anim.joyT = 0;
    g.emotion = emotion; return true;
  }

  setTint(id, k) {
    const g = this._byId.get(id); if (!g) return false;
    g.tint = clamp01(Number(k) || 0); return true;
  }

  headPosition(id, out) {
    const g = this._byId.get(id); if (!g || !out) return false;
    const m = g.rig.by.eyes.matrixWorld.elements; const p = g.group.position;
    out.set(p.x + m[12], p.y + m[13], p.z + m[14]); return true;
  }

  remove(id, { fade = false } = {}) {
    const g = this._byId.get(id); if (!g) return false;
    if (!fade || g.fade <= 0.01) this._removeGhost(g, true);
    else if (g.dying < 0) { g.dying = g.fade * FADE_OUT; g.fadeOut = FADE_OUT; }
    return true;
  }

  update(dt, time, playerPos, camera) {
    if (this._disposed) { this._result.strength = 0; return this._result; }
    if (!(dt > 0)) dt = 0; else if (dt > 0.1) dt = 0.1;
    this._time = time;
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      this._lastPlayer.x = playerPos.x; this._lastPlayer.z = playerPos.z;
    }
    if (camera) this._camera = camera;
    const px = this._lastPlayer.x, pz = this._lastPlayer.z; const pRoom = roomAt(px, pz); let strength = 0;
    for (let i = this._ghosts.length - 1; i >= 0; i--) {
      const g = this._ghosts[i]; g.age += dt;
      if (g.dying >= 0) {
        g.dying -= dt; if (g.dying <= 0) { this._removeGhost(g, true); continue; }
        g.state = 'out'; g.fade = clamp01(g.dying / g.fadeOut);
      } else {
        if (g.age >= g.duration) { this._removeGhost(g, true); continue; }
        if (g.age < g.fadeIn) { g.state = 'in'; g.fade = clamp01(g.age / g.fadeIn); }
        else if (g.age > g.duration - g.fadeOut) { g.state = 'out'; g.fade = clamp01((g.duration - g.age) / g.fadeOut); }
        else { g.state = 'live'; g.fade = 1; }
      }
      const ox = g.x, oz = g.z; this._move(g, dt, px, pz);
      const dxp = px - g.x, dzp = pz - g.z; const pdist = Math.sqrt(dxp * dxp + dzp * dzp);
      const gRoom = pRoom ? roomAt(g.x, g.z) : ''; const sameRoom = !pRoom || !gRoom || gRoom === pRoom;
      if (g.resident) { // житель оборачивается к подошедшему и возвращается к своим делам
        g.yawTarget = sameRoom && (pdist < RESIDENT_NEAR || (g.facePlayer && pdist < 8) || (g.emotion === 'talk' && pdist < 6)) ? Math.atan2(dxp, dzp) : g.homeYaw; g.hasYawTarget = true;
      } else if (!g.moving && g.facePlayer) { g.yawTarget = Math.atan2(dxp, dzp); g.hasYawTarget = true; }
      if (g.hasYawTarget) g.yaw += wrapPi(g.yawTarget - g.yaw) * (1 - Math.exp(-(g.resident ? 2.6 : 4.8) * dt));
      g.groundY += (g.groundYTarget - g.groundY) * (1 - Math.exp(-2.2 * dt));
      // Взгляд: голова ведёт игрока в пределах ±65°, за спиной — отпускает.
      const rel = wrapPi(Math.atan2(dxp, dzp) - g.yaw - (g.id === 'dancer' ? g.spin : 0)); const ar = Math.abs(rel);
      g.lookYaw = rel < -1.13 ? -1.13 : rel > 1.13 ? 1.13 : rel; g.lookK = sameRoom && pdist < LOOK_FAR ? clamp01((LOOK_FAR - pdist) / 1.5) * clamp01((2.5 - ar) / 0.7) : 0;
      const pitch = Math.atan2(PLAYER.eyeHeight - g.group.position.y - g.rig.by.eyes.matrixWorld.elements[13], Math.max(0.6, pdist)); g.lookPitch = pitch < -0.4 ? -0.4 : pitch > 0.5 ? 0.5 : pitch;
      // Сглаженная скорость — для отставания ткани и шлейфа.
      const inv = dt > 1e-5 ? 1 / dt : 0; const vk = 1 - Math.exp(-5 * dt);
      g.velX += ((g.x - ox) * inv - g.velX) * vk; g.velZ += ((g.z - oz) * inv - g.velZ) * vk; g.u.uVel.value.set(g.velX, 0, g.velZ);
      // Далёкие жители вне комнаты игрока замирают: их всё равно не видно.
      if (!(g.resident && !sameRoom && pdist > 13 && g.state === 'live' && g.anim.tint === g.tint)) this._pose(g, dt, time);
      let prox = 1 - clamp01((pdist - 2.2) / 8.3); if (!sameRoom) prox *= 0.22;
      let notice = g.fade * (0.24 + 0.76 * prox) * (0.55 + 0.45 * Math.min(1, g.cfg.weight / 0.25));
      if (g.resident) notice = Math.min(RESIDENT_STRENGTH, notice * RESIDENT_STRENGTH);
      if (notice > strength) strength = notice;
    }
    this._sortByDepth(); this._result.strength = strength > 1 ? 1 : strength; return this._result;
  }

  // Движение по маршруту или мягкий подход к игроку.
  _move(g, dt, px, pz) {
    g.moving = false;
    if (g.mode === 'path') {
      if (g.pathIdx >= g.pathLen) return;
      let dx = g.pathX[g.pathIdx] - g.x, dz = g.pathZ[g.pathIdx] - g.z; const d = Math.sqrt(dx * dx + dz * dz);
      if (d <= 0.12) {
        const py = g.pathY[g.pathIdx]; if (Number.isFinite(py)) g.groundYTarget = py;
        advancePath(g); g.moving = g.pathIdx < g.pathLen;
      } else {
        const step = Math.min(d, g.speed * dt); dx /= d; dz /= d; g.x += dx * step; g.z += dz * step;
        g.yawTarget = Math.atan2(dx, dz); g.hasYawTarget = true; g.moving = step > 0.0004;
      }
    } else if (g.mode === 'approach') {
      let dx = px - g.x, dz = pz - g.z; const d = Math.sqrt(dx * dx + dz * dz);
      if (d > g.standoff) {
        const step = Math.min(d - g.standoff, g.speed * 0.8 * dt);
        if (step > 0) { dx /= d; dz /= d; g.x += dx * step; g.z += dz * step; g.moving = step > 0.0004; }
      }
      g.yawTarget = Math.atan2(px - g.x, pz - g.z); g.hasYawTarget = true;
    }
  }

  // Дальние призраки рисуются первыми: каждый пишет глубину, и ближний ложится поверх дальнего.
  _sortByDepth() {
    const cam = this._camera; const n = this._ghosts.length; if (!cam || n === 0) return; const c = cam.position;
    for (let i = 0; i < n; i++) { const p = this._ghosts[i].group.position; const dx = p.x - c.x, dz = p.z - c.z; this._ghosts[i].camD = dx * dx + dz * dz; }
    for (let i = 0; i < n; i++) {
      let rank = 0; const d = this._ghosts[i].camD;
      for (let j = 0; j < n; j++) if (this._ghosts[j].camD > d || (this._ghosts[j].camD === d && j < i)) rank++;
      this._ghosts[i].group.renderOrder = 10 + rank;
    }
  }

  _removeGhost(g, emit) {
    if (g.gone) return;
    g.gone = true; const i = this._ghosts.indexOf(g);
    if (i >= 0) this._ghosts.splice(i, 1);
    if (this._byId.get(g.id) === g) this._byId.delete(g.id);
    const list = g.resident ? this._resIds : this._ids; const j = list.indexOf(g.id); if (j >= 0) list.splice(j, 1);
    this.scene.remove(g.group);
    if (emit) this._emit('ghost-gone', { id: g.id, resident: g.resident });
  }

  clear({ residents = false } = {}) {
    if (this._disposed) return;
    const list = this._ghosts.slice();
    for (let i = 0; i < list.length; i++) if (residents || !list[i].resident) this._removeGhost(list[i], true);
    this._result.strength = 0;
  }

  dispose() {
    if (this._disposed) return;
    const list = this._ghosts.slice();
    for (let i = 0; i < list.length; i++) this._removeGhost(list[i], false);
    this._disposed = true;
    for (const p of this._puppets.values()) { p.geo.dispose(); p.fxGeo.dispose(); p.mats.depth.dispose(); p.mats.body.dispose(); p.mats.fx.dispose(); }
    this._puppets.clear(); this._result.strength = 0;
  }
}
