// miniGhost · js/entities/ghost-anim.js
// Кукольник призраков: скелет из THREE.Object3D, двухзвенная ИК рук, моргание, взгляд на игрока
// и отдельная пластика каждого персонажа. В кадре нет аллокаций: все векторы и кватернионы — общие.
import * as THREE from 'three';
import { MAX_BONES, TAU, clamp01, mix, smooth } from './ghost-kit.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _qf = new THREE.Quaternion(); const _eu = new THREE.Euler();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Узлы скелета в позе привязки; корень масштабирован ростом персонажа.
export function createRig(S, scale) {
  const nodes = []; const by = {};
  for (const b of S.bones) {
    const n = new THREE.Object3D(); const p = b.parent ? S.bind(b.parent) : null;
    n.position.set(b.bind[0] - (p ? p[0] : 0), b.bind[1] - (p ? p[1] : 0), b.bind[2] - (p ? p[2] : 0));
    n.userData.home = n.position.clone(); n.userData.bind = b.bind; if (b.parent) by[b.parent].add(n); by[b.name] = n; nodes.push(n);
  }
  by.root.scale.setScalar(scale);
  const arm = (k) => { const u = S.bind('ua' + k), f = S.bind('fa' + k), h = S.bind('ha' + k); return { sh: new THREE.Vector3(u[0], u[1], u[2]), l1: u[1] - f[1], l2: f[1] - h[1], ua: by['ua' + k], fa: by['fa' + k], ha: by['ha' + k] }; };
  return { nodes, by, armL: arm('L'), armR: arm('R') };
}

// Матрицы костей → юниформ: world · T(−bind).
export function writeBones(rig, out) {
  rig.by.root.updateMatrixWorld(true); const n = Math.min(rig.nodes.length, MAX_BONES);
  for (let i = 0; i < n; i++) {
    const m = rig.nodes[i].matrixWorld.elements, b = rig.nodes[i].userData.bind, o = i * 16;
    for (let k = 0; k < 12; k++) out[o + k] = m[k];
    for (let k = 0; k < 3; k++) out[o + 12 + k] = m[12 + k] - (m[k] * b[0] + m[4 + k] * b[1] + m[8 + k] * b[2]);
    out[o + 15] = 1;
  }
}

// ИК руки: запястье в точку (x,y,z) системы корпуса; локоть тянется к полюсу; orient — углы кисти или null.
function solveArm(a, x, y, z, side, orient, wag, dance) {
  _t.set(x, y, z).sub(a.sh); let d = _t.length(); const max = a.l1 + a.l2 - 0.004, min = Math.abs(a.l1 - a.l2) + 0.03;
  if (d < 1e-4) { _t.set(0, -1, 0); d = min; } else _t.multiplyScalar(1 / d);
  d = d > max ? max : d < min ? min : d;
  const c = (a.l1 * a.l1 + d * d - a.l2 * a.l2) / (2 * a.l1 * d); const s = Math.sqrt(Math.max(0, 1 - c * c));
  if (dance) _p.set(side, 0.1, 0.25); else _p.set(side * 0.75, -0.55, -0.6); _p.addScaledVector(_t, -_p.dot(_t)); if (_p.lengthSq() < 1e-5) _p.set(side, 0, 0); _p.normalize();
  _e.copy(_t).multiplyScalar(c).addScaledVector(_p, s).normalize(); a.ua.quaternion.setFromUnitVectors(DOWN, _e);
  _d.copy(_t).multiplyScalar(d).addScaledVector(_e, -a.l1).normalize(); _qf.setFromUnitVectors(DOWN, _d);
  a.fa.quaternion.copy(_qi.copy(a.ua.quaternion).invert()).multiply(_qf);
  if (orient) { _q.setFromEuler(_eu.set(orient[0] + wag, orient[1], orient[2])); a.ha.quaternion.copy(_qi.copy(_qf).invert()).multiply(_q); }
  else a.ha.quaternion.setFromEuler(_eu.set(wag, 0, 0));
}

function orbit(n, a, r, y, squash) { n.position.set(Math.sin(a) * r, y, Math.cos(a) * r * (squash || 1)); }

// Состояние анимации одного персонажа (живёт вместе с его куклой).
export function createAnimState(pose) {
  return {
    talk: 0, joy: 0, sad: 0, joyT: 99, spin: 0, headYaw: 0, headPitch: 0, blink: 2, blinkT: 0, move: 0, bob: 0, burst: 0, tint: 0,
    L: pose.L.slice(), R: pose.R.slice(), wagL: 0, wagR: 0, lean: 0, roll: 0, twist: 0, headX: 0, headZ: 0, ty: 0, breathe: 0,
  };
}

// g: { id, rig, pose, anim, phase, yaw, moving, emotion, tint, lookYaw, lookPitch, lookK }
export function animateGhost(g, dt, time, u) {
  const A = g.anim, P = g.pose, B = g.rig.by; const t = time + g.phase; const S = Math.sin, C = Math.cos;
  const em = g.emotion; A.talk = damp(A.talk, em === 'talk' ? 1 : 0, 5, dt); A.joy = damp(A.joy, em === 'joy' ? 1 : 0, 4, dt); A.sad = damp(A.sad, em === 'sad' ? 1 : 0, 2.5, dt);
  A.move = damp(A.move, g.moving ? 1 : 0, 4, dt); A.joyT += dt; const mv = A.move;
  A.burst = damp(A.burst, em === 'joy' ? (A.joyT < 1.6 ? 1 : 0.25) : 0, 3.5, dt); A.tint = damp(A.tint, g.tint, 2.2, dt); if (Math.abs(A.tint - g.tint) < 0.002) A.tint = g.tint;
  const L = A.L, R = A.R; L[0] = P.L[0]; L[1] = P.L[1]; L[2] = P.L[2]; R[0] = P.R[0]; R[1] = P.R[1]; R[2] = P.R[2];
  A.wagL = A.wagR = 0; A.lean = P.lean + mv * 0.07; A.roll = S(t * 0.9) * 0.018; A.twist = S(t * 0.53) * 0.05; A.headX = P.head + S(t * 0.7) * 0.03; A.headZ = S(t * 0.61 + 1) * 0.045; A.ty = 0;
  let bob = S(t * 1.35) * 0.022; const br = S(t * 1.7); A.breathe = 1 + br * 0.012; let turn = 0;

  switch (g.id) {
    case 'wanderer': { // тяжёлый шаг, посох переставляется, фонарь качается
      const st = t * 3.1; bob = S(t * 1.2) * 0.016 + mv * Math.abs(S(st)) * 0.035; A.roll += mv * S(st) * 0.045;
      L[1] += mv * Math.max(0, S(st)) * 0.08; L[2] += mv * C(st) * 0.09; R[1] += S(t * 1.1) * 0.018; R[0] += S(t * 0.8) * 0.02;
      const k = smooth(0.15, 1, A.tint); const lift = k * (0.06 + 0.02 * S(t * 0.9)); R[1] += lift;
      B.lamp.rotation.set(S(t * 1.9) * 0.12 + mv * C(st) * 0.18, 0, S(t * 1.45 + 0.6) * 0.15); B.staff.rotation.x = mv * C(st) * 0.12;
      B.hat.rotation.set(-0.3 * k, 0, 0.03 * S(t * 0.8)); B.hat.position.y = B.hat.userData.home.y + 0.03 * k; B.hat.position.z = B.hat.userData.home.z - 0.012 * k;
      B.collar.position.y = B.collar.userData.home.y - 0.05 * k; A.headX -= 0.2 * k; u.uReveal.value = k; u.uLamp.value = k * (0.88 + 0.12 * S(t * 9) * S(t * 5.3)); break;
    }
    case 'scribe': { // мелкие строчки пера, взгляд в книгу, страницы кружат
      const line = (t * 0.34) % 1; const w = 1 - A.talk; R[0] += (-0.1 + 0.13 * line) * w; R[1] += (S(t * 17) * 0.006 + (line > 0.93 ? 0.05 : 0)) * w; R[2] += S(t * 13) * 0.008 * w;
      B.book.position.y = B.book.userData.home.y + S(t * 1.3) * 0.01; B.book.rotation.set(0.42, 0, S(t * 0.9) * 0.03); L[1] += S(t * 1.3) * 0.01; A.headZ += S(t * 0.8) * 0.05; A.twist *= 0.5;
      for (let i = 0; i < 4; i++) { const n = B['pg' + i], a = t * (0.42 + i * 0.03) + i * TAU / 4; orbit(n, a, 0.58 + 0.07 * S(t * 0.7 + i * 2), 1.12 - 0.3 * C(a) + 0.18 * S(t * 0.5 + i * 1.9), 0.95); n.rotation.set(S(t * 1.6 + i) * 0.5, a + 0.6, C(t * 1.2 + i * 2) * 0.6); }
      for (let i = 0; i < 3; i++) { const n = B['ink' + i], a = -t * 0.8 + i * 2.1; n.position.set(0.3 + S(a) * 0.06, 1.32 + i * 0.09 + S(t * 1.8 + i * 2) * 0.03, 0.34 + C(a) * 0.06); const s = 1 + 0.18 * S(t * 4 + i); n.scale.set(s, 2 - s, s); }
      break;
    }
    case 'lady': { // плавный полупоклон, веер, юбка-колокол
      bob = S(t * 0.95) * 0.018; const cu = smooth(0.75, 1, S(t * 0.38)) * (1 - mv); A.ty = -0.05 * cu; A.lean += 0.1 * cu; A.headX += 0.14 * cu; A.headZ += S(t * 0.47) * 0.06;
      R[1] += S(t * 0.6) * 0.025; R[0] += S(t * 2.6) * 0.022; A.wagR = S(t * 5.2) * 0.2 * (0.6 + 0.4 * S(t * 0.7)); L[0] -= 0.03 * S(t * 0.8) + 0.05 * cu; L[1] += 0.02 * S(t * 0.9) - 0.03 * cu;
      B.fan.rotation.set(0, S(t * 5.2) * 0.12, 0.12 * S(t * 0.9)); B.skirt.rotation.set(S(t * 1.1) * 0.022 - mv * 0.05, S(t * 0.7) * 0.06, C(t * 0.95) * 0.022); break;
    }
    case 'cook': { // помешивает невидимый котёл, живот колышется, колпак кивает
      const st = t * 1.9; const w = 1 - 0.75 * A.joy; R[0] += (-0.1 + C(st) * 0.09) * w; R[2] += S(st) * 0.075 * w; R[1] += S(st * 2) * 0.012; B.ladle.rotation.set(-0.12 + S(st) * 0.12, 0, C(st) * 0.12);
      bob = S(t * 1.6) * 0.02 + mv * Math.abs(S(t * 3.2)) * 0.03; A.roll += S(st) * 0.03 + mv * S(t * 3.2) * 0.06; B.belly.scale.set(1 + br * 0.014, 1 - br * 0.008, 1 + br * 0.022);
      B.hat.rotation.set(S(t * 1.6 + 0.8) * 0.05, 0, S(t * 1.25) * 0.075); B.hat.scale.y = 1 + 0.025 * S(t * 1.6); break;
    }
    case 'organist': { // широкие пассажи по мануалу, голова откидывается на сильной доле
      const w = 1 - A.talk * 0.4; const p1 = S(t * 1.15), p2 = S(t * 0.87 + 1.3); const hit = Math.pow(0.5 + 0.5 * S(t * 4.6), 3), hit2 = Math.pow(0.5 + 0.5 * S(t * 4.6 + 2.2), 3);
      L[0] += p1 * 0.11 * w; R[0] += p2 * 0.11 * w; L[1] += (0.055 - hit * 0.06) * w; R[1] += (0.055 - hit2 * 0.06) * w; A.wagL = -0.12 + hit * 0.25; A.wagR = -0.12 + hit2 * 0.25;
      A.roll += p1 * 0.05; A.lean += 0.05 * S(t * 1.15 + 0.5); A.twist += p2 * 0.08; A.headX += -0.2 * smooth(0.5, 1, S(t * 0.575)); A.headZ += p1 * 0.09; B.keys.position.y = B.keys.userData.home.y + S(t * 1.2) * 0.008;
      B.tailL.rotation.set(0.1 + mv * 0.25 + S(t * 1.3) * 0.05, 0, S(t * 1.1) * 0.05); B.tailR.rotation.set(0.1 + mv * 0.25 + S(t * 1.3 + 1) * 0.05, 0, S(t * 1.1 + 0.7) * 0.05);
      for (let i = 0; i < 5; i++) { const n = B['n' + i]; let k = t * 0.11 + i * 0.2; k -= Math.floor(k); const a = 0.7 - k * 4.4 + i * 0.35; orbit(n, a, 0.42 + k * 0.28, 1.12 + k * 0.95, 0.9); n.rotation.set(0, 0, S(t * 2.3 + i) * 0.25); n.scale.setScalar(Math.max(0.001, S(k * Math.PI) * 1.15)); }
      break;
    }
    case 'gardener': { // наклоняет лейку, капли света падают
      const pour = smooth(-0.1, 0.65, S(t * 0.55)) * (1 - A.joy); R[1] += pour * 0.09 + S(t * 1.1) * 0.01; R[0] += S(t * 0.6) * 0.05; B.can.rotation.x = -0.08 + pour * 0.62 + S(t * 1.8) * 0.03; A.lean += pour * 0.08; A.headX += pour * 0.12; A.twist += S(t * 0.55) * 0.06;
      L[1] += S(t * 0.9) * 0.02; B.sprout.rotation.set(0, S(t * 0.7) * 0.5, S(t * 1.3) * 0.1); B.hat.rotation.set(S(t * 1.2) * 0.025, 0, S(t * 0.9) * 0.04);
      B.root.updateMatrixWorld(true); _t.set(-0.02, -0.015, 0.42).applyMatrix4(B.can.matrixWorld); _qi.copy(B.root.quaternion).invert(); _t.applyQuaternion(_qi).multiplyScalar(1 / B.root.scale.x);
      for (let i = 0; i < 4; i++) { const n = B['dr' + i]; let k = t * 1.05 + i * 0.25; k -= Math.floor(k); n.position.set(_t.x + S(i * 3) * 0.03, _t.y - k * k * 0.95, _t.z + k * 0.16); n.scale.setScalar(Math.max(0.001, smooth(0.45, 0.8, pour) * S(Math.min(1, k * 1.15) * Math.PI))); }
      break;
    }
    case 'dancer': { // вальс: оборот на пуанте, рабочая нога passé → arabesque
      const w = t * 1.15; const ph = 0.5 + 0.5 * S(w * 0.5); const k = ph * ph * (3 - 2 * ph); g.spin += dt * (0.75 + 1.1 * (0.5 + 0.5 * S(w * 0.5 + 1.2)) + mv * 0.9) * (1 - 0.88 * Math.max(A.talk, A.sad)); turn = g.spin;
      bob = 0.03 * S(w * 2) + 0.02; const open = 1 - k;
      L[0] = mix(-0.2, -0.6, k); L[1] = mix(1.8, 1.5 + 0.05 * S(w), k); L[2] = mix(0.12, 0.1, k); R[0] = mix(0.2, 0.58, k); R[1] = mix(1.8, 1.38 - 0.04 * S(w), k); R[2] = mix(0.12, 0.2, k);
      B.thR.rotation.set(mix(-1.05, 0.95, k), mix(0.95, 0.25, k), mix(0.35, 0.12, k)); B.shR.rotation.set(mix(2.0, 0.12, k), 0, 0); B.ftR.rotation.set(0.12 * k, 0, 0);
      A.lean = 0.02 + 0.16 * k * (1 - A.talk); A.roll = S(w) * 0.05; A.headX = -0.06 - 0.12 * k; A.headZ = 0.1 * S(w * 0.5); B.tutu.rotation.set(0.03 * S(w * 2) + 0.05 * k, -0.2 * S(w), 0.035 * C(w * 2)); B.tutu.scale.set(1 + 0.04 * open, 1, 1 + 0.04 * open); B.rib.rotation.y = -0.35 - 0.12 * S(w); break;
    }
    case 'child': { // подпрыгивает, машет, болтает зайцем
      const h = Math.abs(S(t * (1.7 + mv * 1.2))); bob = h * (0.035 + mv * 0.05); A.roll += S(t * 1.7) * 0.05; A.headZ += S(t * 0.85) * 0.1; const wave = smooth(0.2, 0.7, S(t * 0.45)) * (1 - mv);
      L[0] -= 0.05 * wave; L[1] += wave * 0.33 + S(t * 1.7) * 0.02; L[2] += 0.02; L[0] += wave * S(t * 6.5) * 0.06; R[1] += S(t * 1.7 + 0.8) * 0.03; R[2] += S(t * 1.1) * 0.05;
      B.toy.rotation.set(S(t * 1.9) * 0.3, 0.3, S(t * 2.3) * 0.32); B.crown.rotation.set(-0.08 + S(t * 1.7) * 0.03, 0, -0.16 + S(t * 1.7 + 0.5) * 0.05);
      B.ftL.rotation.x = 0.25 + S(t * 3.4) * 0.35; B.ftR.rotation.x = 0.25 - S(t * 3.4) * 0.35; break;
    }
    case 'keykeeper': { // перебирает ключи, прислушивается, фонарь тянет руку
      bob = S(t * 1.1) * 0.014 + mv * Math.abs(S(t * 2.6)) * 0.03; A.roll += 0.02 + mv * S(t * 2.6) * 0.06; L[1] += S(t * 0.8) * 0.02; B.lamp.rotation.set(S(t * 1.7) * 0.1, 0, S(t * 1.3) * 0.14); A.headZ += 0.08 * smooth(0.3, 0.9, S(t * 0.42));
      const pick = Math.floor(t * 0.38) % 6; let f = t * 0.38; f -= Math.floor(f); const near = S(f * Math.PI); R[0] += S(t * 0.9) * 0.02; R[1] += 0.05 * near;
      for (let i = 0; i < 6; i++) { const n = B['key' + i], a = t * 0.3 + i * TAU / 6; orbit(n, a, 0.58, 1.02 + 0.13 * S(t * 0.8 + i * 2.2), 0.95); n.rotation.set(S(t * 1.1 + i) * 0.2, a + t * 0.5, S(t * 1.4 + i * 1.7) * 0.3); const w = i === pick ? near * 0.8 : 0; n.scale.setScalar(1 + 0.25 * w); n.position.y += 0.12 * w; }
      B.belt.rotation.set(S(t * 1.6) * 0.07, 0, S(t * 1.35) * 0.1 + mv * S(t * 2.6) * 0.12); break;
    }
    case 'stargazer': { // смотрит вверх, сфера вращается над ладонью, комета описывает круг
      bob = S(t * 0.9) * 0.024; A.headX -= 0.16 * smooth(0, 0.8, S(t * 0.31)); L[1] += S(t * 0.9) * 0.02; L[0] += S(t * 0.5) * 0.015; R[1] += 0.03 * S(t * 0.7);
      const up = smooth(0.35, 0.85, S(t * 0.31)) * (1 - A.sad); R[0] += 0.08 * up; R[1] += 0.62 * up; R[2] += 0.12 * up; B.tip.rotation.set(S(t * 1.1) * 0.12, 0, S(t * 0.8) * 0.16);
      B.sph.position.set(L[0] - 0.04, L[1] + 0.27 + S(t * 1.4) * 0.012, L[2] + 0.1); const sp = 1 + A.joy * 2; B.rA.rotation.set(t * 0.5 * sp, t * 0.33, 0.4); B.rB.rotation.set(0.5, t * 0.8 * sp, t * 0.27); B.rC.rotation.set(t * 0.95 * sp, 0.3, t * 0.6);
      const a = t * 0.62; orbit(B.comet, a, 0.62, 1.42 + 0.34 * S(a * 0.5 + 0.7), 1); B.comet.rotation.set(0, a, 0.12 * C(a * 0.5)); break;
    }
    default: break;
  }

  // Эмоции поверх пластики: свободная рука жестикулирует, радость кружит, печаль опускает плечи.
  const fs = P.free === 'L' ? -1 : 1; const H = P.free === 'L' ? L : R; const sh = P.free === 'L' ? g.rig.armL.sh : g.rig.armR.sh;
  if (A.talk > 0.002) {
    const k = A.talk * 0.85; const q = S(t * 2.1) * 0.6 + S(t * 3.3 + 1) * 0.4; H[0] = mix(H[0], sh.x + fs * (0.13 + 0.07 * S(t * 1.7)), k); H[1] = mix(H[1], sh.y - 0.14 + 0.09 * q, k); H[2] = mix(H[2], sh.z + 0.33 + 0.06 * C(t * 2.6), k);
    if (fs < 0) A.wagL += 0.35 * S(t * 2.6) * k; else A.wagR += 0.35 * S(t * 2.6) * k; A.headX += 0.05 * S(t * 3.1) * A.talk; A.headZ += 0.05 * S(t * 1.9) * A.talk; A.lean += 0.03 * A.talk;
  }
  if (A.joy > 0.002) {
    const k = A.joy; const j = clamp01(A.joyT / 1.5); if (g.id !== 'dancer') turn = TAU * (1 - Math.pow(1 - j, 3)) * (em === 'joy' ? 1 : 0); const up = S(j * Math.PI);
    bob += 0.12 * up + k * Math.abs(S(t * 3.4)) * 0.025; const bow = smooth(1.5, 1.95, A.joyT) * (1 - smooth(2.7, 3.4, A.joyT)); A.lean += 0.42 * bow; A.headX += 0.2 * bow - 0.08 * k;
    H[0] = mix(H[0], sh.x + fs * 0.34, k * 0.8); H[1] = mix(H[1], sh.y + mix(0.2, -0.22, bow) + 0.04 * S(t * 5), k * 0.8); H[2] = mix(H[2], sh.z + 0.18, k * 0.8);
  }
  if (A.sad > 0.002) { const k = A.sad; A.headX += 0.34 * k; A.lean += 0.08 * k; A.ty -= 0.02 * k; bob *= 1 - 0.6 * k; H[1] = mix(H[1], sh.y - 0.44, k * 0.7); H[2] = mix(H[2], sh.z + 0.16, k * 0.7); }

  // Корпус и голова.
  B.root.rotation.set(A.lean * 0.35, g.yaw + turn, A.roll); B.torso.rotation.set(A.lean * 0.8, A.twist, A.roll * 0.6); B.torso.position.y = B.torso.userData.home.y + A.ty; B.torso.scale.set(A.breathe, 1, 1 + (A.breathe - 1) * 1.6);
  const lk = g.lookK * (g.id === 'dancer' ? A.talk : 1) * (1 - 0.6 * A.sad); A.headYaw = damp(A.headYaw, g.lookYaw * lk, 4.5, dt); A.headPitch = damp(A.headPitch, g.lookPitch * lk, 4.5, dt);
  B.head.rotation.set(A.headX * (1 - 0.55 * lk) - A.headPitch, A.headYaw - A.twist, A.headZ);
  // Моргание: короткое смыкание раз в 2–6 секунд.
  A.blink -= dt; if (A.blink <= 0) { A.blink = 2.2 + 3.6 * (0.5 + 0.5 * S(t * 12.9)); A.blinkT = 0.17; } A.blinkT = Math.max(0, A.blinkT - dt);
  B.eyes.scale.set(1 + 0.05 * A.joy, Math.max(0.08, 1 - (A.blinkT > 0 ? S(A.blinkT / 0.17 * Math.PI) : 0)) * (1 - 0.35 * A.sad) * (1 - 0.25 * A.joy) * (g.id === 'wanderer' ? 1 - 0.3 * A.tint : 1), 1);
  solveArm(g.rig.armL, L[0], L[1], L[2], -1, P.oL, A.wagL, g.id === 'dancer'); solveArm(g.rig.armR, R[0], R[1], R[2], 1, P.oR, A.wagR, g.id === 'dancer');
  u.uPulse.value = damp(u.uPulse.value, 0.5 + 0.5 * S(t * 1.5) * 0.5 + A.talk * (0.35 + 0.45 * Math.max(0, S(t * 7.3) * S(t * 3.1 + 0.6))) - 0.35 * A.sad + 0.4 * A.joy, 14, dt);
  u.uBurst.value = A.burst; u.uTint.value = A.tint; u.uWarm.value = A.joy * 0.8; u.uSad.value = A.sad;
  return bob;
}
