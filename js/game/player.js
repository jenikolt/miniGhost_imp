// miniGhost · js/game/player.js
// Первое лицо: ходьба с инерцией, скольжение вдоль стен, покачивание головы,
// фонарь и выбор объекта под прицелом. Никаких аллокаций в горячем цикле.
import * as THREE from 'three';
import { PLAYER, ROOMS } from '../core/config.js';

const _dir = new THREE.Vector3();
const _to = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _catPos = new THREE.Vector3();

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export class Player {
  constructor(camera, opts = {}) {
    this.camera = camera;
    this.x = PLAYER.spawn.x;
    this.z = PLAYER.spawn.z;
    this.yaw = PLAYER.spawn.yaw;
    this.pitch = PLAYER.spawn.pitch;
    this.eye = PLAYER.eyeHeight;
    this.radius = PLAYER.radius;
    this.vx = 0; this.vz = 0;
    this.speed = 0;
    this.sprinting = false;
    this.moving = false;
    this.phase = 0;
    this.bobAmt = 0;
    this.bobY = 0;
    this.bobX = 0;
    this.stepAccum = 0;
    this.walked = 0;
    this.shake = 0;
    this.shakeT = 0;
    this.shakeSeed = 0;
    this.shakeEnabled = true;
    this.bobEnabled = true;
    this.sensitivity = 1;
    this.lanternOn = true;
    this.lanternBase = PLAYER.lanternIntensity;
    this.lanternPulse = 0;
    this.time = 0;
    this.target = null;
    this.transition = 0;
    this._bobCycle = 0;

    camera.rotation.order = 'YXZ';
    camera.near = PLAYER.near;
    camera.far = PLAYER.far;
    camera.fov = PLAYER.fov;
    camera.updateProjectionMatrix();

    // Тёплый фонарь смотрителя. Единственный динамический источник света, привязанный к игроку.
    // SpotLight с картой теней: предметы отбрасывают длинные движущиеся тени.
    this.lantern = new THREE.SpotLight(new THREE.Color(PLAYER.lanternColor), this.lanternBase, 11, 1.02, 0.85, 1.55);
    this.lantern.position.set(0.34, -0.3, 0.05);
    this.lantern.target.position.set(0.05, -0.35, -4);
    this.lantern.castShadow = true;
    this.lantern.shadow.mapSize.set(1024, 1024);
    this.lantern.shadow.camera.near = 0.16;
    this.lantern.shadow.bias = -0.0025; this.lantern.shadow.normalBias = 0.02; this.lantern.shadow.radius = 1.8;
    camera.add(this.lantern, this.lantern.target);
    // Слабый свет вокруг самого смотрителя, чтобы пол под ногами не проваливался в черноту.
    this.lanternFill = new THREE.PointLight(new THREE.Color(PLAYER.lanternColor), 1.6, 4.5, 1.8);
    this.lanternFill.position.set(0.1, -0.35, 0.1);
    camera.add(this.lanternFill);

    this._applyCamera(0, 0, 0);
  }

  reset(spawn = PLAYER.spawn) {
    this.x = spawn.x; this.z = spawn.z;
    this.yaw = spawn.yaw; this.pitch = spawn.pitch;
    this.vx = 0; this.vz = 0; this.speed = 0; this.moving = false;
    this.phase = 0; this.bobAmt = 0; this.bobY = 0; this.bobX = 0;
    this.stepAccum = 0; this.shake = 0; this.shakeT = 0; this.target = null;
    this.transition = 0;
    this._applyCamera(0, 0, 0);
  }

  teleport(x, z, yaw = this.yaw, pitch = this.pitch) {
    this.x = x; this.z = z; this.yaw = yaw; this.pitch = pitch;
    this.vx = 0; this.vz = 0; this.speed = 0; this.stepAccum = 0;
    this._applyCamera(0, 0, 0);
  }

  setSensitivity(v) { this.sensitivity = clamp(Number(v) || 1, 0.35, 2.5); }
  setShakeEnabled(on) { this.shakeEnabled = !!on; }
  setBobEnabled(on) { this.bobEnabled = !!on; }
  setLantern(on) { this.lanternOn = !!on; if (!on) { this.lantern.intensity = 0; this.lanternFill.intensity = 0; } }
  toggleLantern() { this.setLantern(!this.lanternOn); return this.lanternOn; }

  addShake(amount = 0.5, duration = 0.45) {
    if (!this.shakeEnabled) return;
    this.shake = Math.max(this.shake, amount);
    this.shakeT = Math.max(this.shakeT, duration);
    this.shakeSeed = Math.random() * 100;
  }

  // Событие шага для звука и статистики. Возвращает surface-независимый сигнал.
  // dx/dy — движение мыши в пикселях; axis — стрелки; move — WASD/стрелки движения.
  update(dt, input, world) {
    this.time += dt;
    const look = input.consumeMouseDelta();
    const sens = PLAYER.mouseSensitivity * this.sensitivity;
    this.yaw -= look.dx * sens;
    this.pitch -= look.dy * sens;
    const arrows = input.lookAxis();
    this.yaw += arrows.x * 1.9 * dt;
    this.pitch += arrows.y * 1.25 * dt;
    this.pitch = clamp(this.pitch, -1.18, 1.18);
    // Нормализуем yaw, чтобы число не росло бесконечно.
    if (this.yaw > Math.PI * 2 || this.yaw < -Math.PI * 2) this.yaw %= Math.PI * 2;

    const axis = input.moveAxis();
    const wantMove = axis.x !== 0 || axis.z !== 0;
    this.sprinting = input.isShift() && axis.z > 0.1;
    const maxSpeed = this.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;

    // Перевод локального ввода в мировые оси.
    _fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let tx = (_fwd.x * axis.z + _right.x * axis.x);
    let tz = (_fwd.z * axis.z + _right.z * axis.x);
    const tl = Math.hypot(tx, tz);
    // Клавиши дают длину 1; джойстик — меньше, тогда герой идёт медленнее.
    if (tl > 0.0001) { const k = maxSpeed * Math.min(1, tl) / tl; tx *= k; tz *= k; }
    const accel = wantMove ? PLAYER.acceleration : PLAYER.damping;
    this.vx = damp(this.vx, tx, accel, dt);
    this.vz = damp(this.vz, tz, accel, dt);
    if (Math.abs(this.vx) < 0.004) this.vx = 0;
    if (Math.abs(this.vz) < 0.004) this.vz = 0;

    // Скольжение по осям: сначала X, затем Z. Игрок — круг радиуса 0.28.
    const colliders = world.colliders || [];
    const r = this.radius;
    let nx = this.x + this.vx * dt;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (nx > c.minX - r && nx < c.maxX + r && this.z > c.minZ - r && this.z < c.maxZ + r) {
        if (this.vx > 0) nx = Math.min(nx, c.minX - r);
        else if (this.vx < 0) nx = Math.max(nx, c.maxX + r);
        else if (this.x <= c.minX - r) nx = Math.min(nx, c.minX - r);
        else if (this.x >= c.maxX + r) nx = Math.max(nx, c.maxX + r);
        this.vx = 0;
      }
    }
    let nz = this.z + this.vz * dt;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (nx > c.minX - r && nx < c.maxX + r && nz > c.minZ - r && nz < c.maxZ + r) {
        if (this.vz > 0) nz = Math.min(nz, c.minZ - r);
        else if (this.vz < 0) nz = Math.max(nz, c.maxZ + r);
        else if (this.z <= c.minZ - r) nz = Math.min(nz, c.minZ - r);
        else if (this.z >= c.maxZ + r) nz = Math.max(nz, c.maxZ + r);
        this.vz = 0;
      }
    }
    // Аварийный предел, чтобы игрок не улетел за пределы замка.
    nx = clamp(nx, -11.6, 20.4);
    nz = clamp(nz, -14.4, 13.0);
    const movedX = nx - this.x, movedZ = nz - this.z;
    this.x = nx; this.z = nz;
    const moved = Math.hypot(movedX, movedZ);
    this.walked += moved;
    this.speed = moved / Math.max(dt, 0.0001);
    this.moving = moved > 0.0008;

    // Шаги: копим пройденный путь; на каждом «строевом» интервале — сигнал.
    let stepped = false;
    let stepIndex = 0;
    if (this.moving) {
      this.stepAccum += moved;
      const stride = this.sprinting ? 1.82 : 1.38;
      if (this.stepAccum >= stride) {
        this.stepAccum -= stride;
        stepped = true;
        stepIndex = (this._stepCount = (this._stepCount || 0) + 1);
      }
      this.phase += moved * (this.sprinting ? 4.7 : 5.4);
    } else {
      this.stepAccum = Math.min(this.stepAccum, 0.55);
    }

    // Покачивание головы. При reduced motion отключается через setBobEnabled(false).
    const bobTarget = this.moving && this.bobEnabled ? (this.sprinting ? 1.35 : 1.0) : 0;
    this.bobAmt = damp(this.bobAmt, bobTarget, 9, dt);
    const bobScale = this.bobEnabled ? this.bobAmt : 0;
    this.bobY = Math.sin(this.phase * 2) * PLAYER.headBob.walk * bobScale;
    this.bobX = Math.cos(this.phase) * PLAYER.headBob.walk * 0.72 * bobScale;

    // Затухающая тряска (колокол, призрак, погоня).
    let sx = 0, sy = 0, sr = 0;
    if (this.shake > 0.001 && this.shakeT > 0) {
      this.shakeT -= dt;
      const s = this.shake * this.shakeT * 2.2;
      const t = this.time * 43;
      sx = Math.sin(t + this.shakeSeed) * 0.022 * s;
      sy = Math.cos(t * 1.31 + this.shakeSeed) * 0.018 * s;
      sr = Math.sin(t * 0.73 + this.shakeSeed) * 0.018 * s;
      if (this.shakeT <= 0) { this.shake = 0; this.shakeT = 0; }
    }

    // Пульс фонаря: ровное тёплое дыхание + лёгкая дрожь рядом с призраком.
    const flicker = 0.93 + 0.05 * Math.sin(this.time * 7.3) + 0.025 * Math.sin(this.time * 17.1);
    const ghostFlicker = 1 - this.lanternPulse * (0.35 + 0.25 * Math.sin(this.time * 23.0) * Math.sin(this.time * 3.1));
    this.lantern.intensity = this.lanternBase * (this.lanternOn ? flicker * clamp(ghostFlicker, 0.25, 1) : 0);
    this.lanternFill.intensity = this.lantern.intensity * 0.13;

    this._applyCamera(sx, sy, sr);
    return { stepped, stepIndex, speed: this.speed, sprinting: this.sprinting, moving: this.moving, moved };
  }

  _applyCamera(shakeX, shakeY, shakeRoll) {
    const cam = this.camera;
    cam.position.set(this.x + this.bobX + shakeX, this.eye + this.bobY + shakeY, this.z);
    cam.rotation.set(this.pitch, this.yaw, -this.bobX * 0.22 + shakeRoll, 'YXZ');
    cam.updateMatrixWorld();
  }

  // Плавно навести взгляд на точку (используется в финальном кинематике).
  aimAt(tx, ty, tz, lambda, dt) {
    const dx = tx - this.x, dy = ty - this.eye, dz = tz - this.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    let diff = (desiredYaw - this.yaw + Math.PI) % (Math.PI * 2);
    if (diff < 0) diff += Math.PI * 2;
    diff -= Math.PI;
    const k = 1 - Math.exp(-lambda * dt);
    this.yaw += diff * k;
    const desiredPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.18, 1.18);
    this.pitch += (desiredPitch - this.pitch) * k;
    this._applyCamera(0, 0, 0);
  }

  // Текущая комната по границам. На стыках коридоров выбирает ближайшую по глубине.
  currentRoom() {
    for (const id of Object.keys(ROOMS)) {
      const b = ROOMS[id].bounds;
      if (this.x >= b.minX && this.x <= b.maxX && this.z >= b.minZ && this.z <= b.maxZ) return id;
    }
    // Вне внутренних границ (проёмы/порог): ищем ближайшую комнату.
    let best = 'hall', bestD = Infinity;
    for (const id of Object.keys(ROOMS)) {
      const b = ROOMS[id].bounds;
      const dx = Math.max(b.minX - this.x, 0, this.x - b.maxX);
      const dz = Math.max(b.minZ - this.z, 0, this.z - b.maxZ);
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }

  // Направление взгляда в мировых координатах.
  getForward(out = _dir) {
    const cp = Math.cos(this.pitch);
    out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    return out;
  }

  getPosition(out = _to) {
    out.set(this.x, this.eye, this.z);
    return out;
  }

  // Выбор ближайшей интерактивной цели: hotspot или кот.
  // hotspots — уже отфильтрованный список доступных точек; cat — объект с getPosition() или null.
  findTarget(hotspots, cat) {
    const ex = this.x, ey = this.eye + this.bobY, ez = this.z;
    _fwd.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < hotspots.length; i++) {
      const h = hotspots[i];
      const dx = h.point[0] - ex, dy = h.point[1] - ey, dz = h.point[2] - ez;
      const dist = Math.hypot(dx, dy, dz);
      const range = h.range || PLAYER.interactRange;
      if (dist > range || dist < 0.25) continue;
      const dot = (dx * _fwd.x + dy * _fwd.y + dz * _fwd.z) / dist;
      const minDot = dist < 1.4 ? 0.78 : 0.885;
      if (dot < minDot) continue;
      const score = (1 - dot) * 3.2 + dist * 0.085 - (h.bias || 0);
      if (score < bestScore) {
        bestScore = score;
        best = { type: 'hotspot', id: h.id, hotspot: h, distance: dist, score };
      }
    }
    // Кот может отдавать позицию методом getPosition(out) или свойством position.
    let cp = cat && cat.position ? cat.position : null;
    if (cat && typeof cat.getPosition === 'function') {
      const got = cat.getPosition(_catPos);
      if (got && Number.isFinite(got.x) && Number.isFinite(got.z)) cp = got;
    }
    if (cp && Number.isFinite(cp.x) && Number.isFinite(cp.z)) {
      const dx = cp.x - ex, dy = 0.36 - ey, dz = cp.z - ez;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= 2.15 && dist > 0.2) {
        const dot = (dx * _fwd.x + dy * _fwd.y + dz * _fwd.z) / dist;
        if (dot >= 0.79) {
          const score = (1 - dot) * 3.2 + dist * 0.085 + 0.025;
          if (score < bestScore) {
            bestScore = score;
            best = { type: 'cat', id: 'cat', hotspot: null, distance: dist, score };
          }
        }
      }
    }
    this.target = best;
    return best;
  }
}
