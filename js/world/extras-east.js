// miniGhost · js/world/extras-east.js
// Дополнения Кухни, Часовни и Зимнего сада: маслобойка, медная посуда, кадило, летучая мышь,
// плачущий ангел, хищный цветок, гном-призрак, музыка ветра и мелочи.
import * as THREE from 'three';
import { clamp, damp, smooth01 } from './kit.js';
import { turnTo } from './extras-lib.js';

const PI = Math.PI;

// ============================================================ КУХНЯ
export function kitchenExtras(rk) {
  const { kit, paint } = rk;

  // --- Медная посуда на северной стене ---
  const R = { x: 10.72, y: 2.02, z: 3.465 };
  const names = ['pan1', 'pan2', 'pan3', 'pan4', 'pan5'];
  const rack = rk.place('pot_rack', R, names);
  let clang = 9, swing = 0;
  rk.hotspot({
    id: 'extra-pans', verb: 'Провести рукой по', label: 'медным кастрюлям', point: [10.72, 1.86, 3.6], range: 3.0, icon: '♨', sound: 'potClang',
    lines: ['Кастрюли звенят вразнобой, потом находят лад. Повар всегда держал слаженный оркестр.', 'Каждая сковорода начищена до зеркала. В одной отражаетесь вы, в другой — кто-то повыше.', 'Половник отвечает последним. Он на кухне старший.'],
  }, (ctx) => { clang = 0; swing = 1; for (const [d, q] of [[0.14, 1.2], [0.3, 0.9], [0.5, 1.45]]) rk.later(d, () => ctx.sound('potClang', { pitch: q, gain: 0.5, pos: [R.x, 1.8, R.z] })); });
  rk.onUpdate((dt, time) => {
    if (clang > 7) return; clang += dt;
    for (let i = 0; i < 5; i++) { const t = clang - i * 0.11; rack[names[i]].rotation.z = t > 0 ? Math.sin(t * (6.4 + i * 0.55)) * 0.34 * Math.exp(-t * 0.75) * swing : 0; }
  });

  // --- Маслобойка ---
  const B = { x: 9.42, z: 3.86 };
  const churn = rk.place('butter_churn', { ...B, ry: 0.4 }, ['plunger']);
  rk.collider(B.x - 0.21, B.x + 0.23, B.z - 0.22, B.z + 0.22, 'churn');
  let beat = 99, butter = 0;
  rk.hotspot({
    id: 'extra-churn', verb: 'Сбить', label: 'масло', point: [B.x, 0.98, B.z], icon: '◍', sound: 'barrelKnock',
    lines: ['Раз-два, раз-два. Масло не торопится, и вам не советует.', 'Мутовка идёт сама ещё пару раз — кто-то помогает из вежливости.', 'Масло готово. Уголёк слышит это сквозь три стены.'],
  }, (ctx) => {
    if (beat < 3) return undefined;
    beat = 0; butter += 1;
    for (const d of [0.62, 1.24, 1.86, 2.48]) rk.later(d, () => ctx.sound('barrelKnock', { pitch: 0.9 + d * 0.08, gain: 0.6, pos: [B.x, 0.6, B.z] }));
    return undefined;
  });
  rk.onUpdate((dt) => { if (beat > 3.3) return; beat += dt; const k = beat < 3.1 ? 1 : 0; churn.plunger.position.y = 0.7 - k * 0.2 * (0.5 - 0.5 * Math.cos(beat * PI * 2 / 0.62)); });

  // --- Ящик, на котором ждёт деревянная лошадка (QUEST_SPOTS.item_horse, верх y = 0.42) ---
  const cx = 11.27, cz = 5.0;
  kit.box('woodLight', 0.54, 0.4, 0.54, cx, 0.2, cz, { uv: [0.3, 0.25] }); kit.box('wood', 0.58, 0.03, 0.58, cx, 0.405, cz, { uv: [0.3, 0.3] });
  for (const s of [-1, 1]) for (const q of [-1, 1]) paint.box('#4a2c1c', 0.05, 0.38, 0.05, cx + s * 0.265, 0.19, cz + q * 0.265);
  for (const s of [-1, 1]) { paint.beam('#5a3420', cx - 0.276, 0.06, cz - s * 0.22, cx - 0.276, 0.34, cz + s * 0.22, 0.035); }
  rk.collider(cx - 0.3, 11.8, cz - 0.3, cz + 0.3, 'horse-crate');
  // Соломинки вокруг: из ящика кого-то выпустили.
  for (let i = 0; i < 26; i++) paint.box(i % 2 ? '#c9a658' : '#a8843c', 0.1 + rk.rng() * 0.08, 0.005, 0.008, 10.7 + rk.rng() * 0.75, 0.005, 4.55 + rk.rng() * 1.05, { ry: rk.rng() * 3.1 });

  // --- Ящики с овощами слева от двери ---
  const crate = (x, z, y, w, d, h) => {
    kit.box('woodLight', w, 0.02, d, x, y + 0.02, z, { uv: [0.3, 0.2] });
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const yy = y + 0.045 + i * (h / 3); kit.box('woodLight', w, h / 3 - 0.018, 0.016, x, yy, z + s * d / 2, { uv: [0.3, 0.06] }); kit.box('woodLight', 0.016, h / 3 - 0.018, d, x + s * w / 2, yy, z, { uv: [0.06, 0.2] }); }
    for (const s of [-1, 1]) for (const q of [-1, 1]) paint.box('#5a3420', 0.03, h + 0.03, 0.03, x + s * (w / 2 - 0.02), y + h / 2 + 0.01, z + q * (d / 2 - 0.02));
  };
  crate(4.4, 3.74, 0, 0.6, 0.42, 0.27); crate(5.02, 3.72, 0, 0.5, 0.38, 0.24);
  for (const [x, z, r, c] of [[4.24, 3.66, 0.1, '#6f9a52'], [4.44, 3.8, 0.11, '#86b558'], [4.58, 3.65, 0.09, '#6f9a52'], [4.28, 3.86, 0.085, '#86b558']]) { paint.sphere(c, r * 0.86, x, 0.255, z, { ws: 8, hs: 6 }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + x * 9; paint.sphere(i % 2 ? '#4f7a3c' : '#5f9048', r * 0.62, x + Math.sin(a) * r * 0.5, 0.235 + (i % 2) * r * 0.22, z + Math.cos(a) * r * 0.5, { ws: 6, hs: 4, ry: a, sz: 0.55, sy: 1.15 }); } paint.box('#c9dca0', r * 0.12, r * 0.05, r * 1.1, x, 0.255 + r * 0.86, z, { ry: x * 7 }); }
  for (let i = 0; i < 11; i++) paint.sphere(i % 3 ? '#b98a56' : '#96683c', 0.045 + (i % 3) * 0.006, 4.86 + (i % 4) * 0.105, 0.22 + (i > 7 ? 0.045 : 0), 3.6 + Math.floor(i / 4) * 0.115, { ws: 7, hs: 5, sx: 1.25, ry: i });
  rk.collider(4.08, 5.3, 3.45, 3.98, 'veg-crates');
  // Связки чеснока и лука на восточной стене, верёвка.
  for (const [z, c, m] of [[7.42, '#e8dcc4', 9], [7.72, '#b5723c', 8]]) {
    paint.box('#59626c', 0.05, 0.02, 0.02, 11.77, 2.32, z); paint.cyl('#a8843c', 0.009, 0.009, 0.62, 11.72, 2.0, z, { seg: 5 });
    for (let i = 0; i < m; i++) { const a = i * 2.3; paint.sphere(c, 0.042, 11.715 + Math.cos(a) * 0.022 - 0.01, 2.22 - i * 0.058, z + Math.sin(a) * 0.04, { ws: 7, hs: 5 }); }
    paint.cone('#a8843c', 0.035, 0.11, 11.72, 1.68, z, { seg: 6 });
  }
  // Мука на полу и следы одного очень делового кота.
  for (const [x, z, r] of [[4.75, 9.05, 0.2], [4.6, 8.82, 0.12], [4.86, 8.78, 0.08]]) paint.cyl('#e6dcc6', r, r, 0.004, x, 0.004, z, { seg: 9, sx: 1.2 });
  for (let i = 0; i < 7; i++) {
    const x = 4.66 - i * 0.05 + (i % 2 ? 0.05 : -0.05), z = 8.5 - i * 0.24;
    paint.cyl('#d8ceb8', 0.026, 0.026, 0.004, x, 0.004, z, { seg: 6 }); for (const d of [-1, 0, 1]) paint.cyl('#d8ceb8', 0.011, 0.011, 0.004, x + d * 0.024, 0.004, z - 0.036 + Math.abs(d) * 0.008, { seg: 5 });
  }
  rk.stub(8.98, 0, 3.62, 0.08);
  rk.web(2.62, 3.5, 13.18, 1, -1, 0.9); rk.web(11.78, 3.5, 3.47, -1, 1, 0.9); rk.web(2.62, 3.5, 3.47, 1, 1, 0.7); rk.web(11.78, 3.5, 13.18, -1, -1, 0.9);
}

// ============================================================ ЧАСОВНЯ
export function chapelExtras(rk) {
  const { kit, paint } = rk;

  // --- Каменная подставка у аналоя: сюда ложится серебряное перо (верх y = 1.0) ---
  const Q = { x: 5.36, z: -12.36 };
  kit.box('stone', 0.32, 0.08, 0.32, Q.x, 0.04, Q.z, { uv: [0.2, 0.05] }); kit.box('stoneLight', 0.25, 0.06, 0.25, Q.x, 0.11, Q.z, { uv: [0.15, 0.05] }); kit.cyl('stoneLight', 0.075, 0.095, 0.72, Q.x, 0.5, Q.z, { seg: 8 });
  kit.box('stone', 0.24, 0.06, 0.24, Q.x, 0.89, Q.z, { uv: [0.15, 0.05] }); kit.box('stoneLight', 0.32, 0.05, 0.32, Q.x, 0.945, Q.z, { uv: [0.2, 0.05] }); paint.box('#28405e', 0.25, 0.03, 0.25, Q.x, 0.985, Q.z); 
  for (const s of [-1, 1]) for (const q of [-1, 1]) paint.sphere('#c99a4e', 0.014, Q.x + s * 0.125, 0.978, Q.z + q * 0.125, { ws: 5, hs: 4 });
  rk.collider(Q.x - 0.17, Q.x + 0.17, Q.z - 0.17, Q.z + 0.17, 'quill-stand');

  // --- Плачущий ангел: поворачивается к двери, только когда смотрителя нет в часовне ---
  const A = { x: 4.42, z: -4.42 };
  const ang = rk.place('weeping_angel', { ...A, ry: 0 }, ['angel']);
  rk.collider(A.x - 0.31, A.x + 0.31, A.z - 0.31, A.z + 0.31, 'angel');
  ang.angel.rotation.y = 1.2;
  const tears = [0, 1].map((i) => rk.dynamicPaint((k) => k.crystal('#a9ddff', 0.012, 0.045, 0, 0, 0), A.x, -1, A.z));
  tears.forEach((t) => { t.visible = false; });
  let weep = 9, bow = 0;
  rk.hotspot({
    id: 'extra-angel', verb: 'Утешить', label: 'плачущего ангела', point: [A.x + 0.12, 1.35, A.z], icon: '✟', sound: 'waterDrip',
    lines: ['Слеза падает и звенит о камень. Ангел плачет не от горя: кто-то резал лук при жизни скульптора.', 'Вы могли бы поклясться, что утром он стоял лицом к стене.', 'Мрамор на миг теплеет. Ангел не отнимает рук, но крылья чуть опускаются.'],
  }, (ctx) => { weep = 0; rk.later(0.95, () => ctx.sound('waterDrip', { pitch: 1.3, pos: [A.x, 0.4, A.z] })); });
  rk.onUpdate((dt, time, p) => {
    if (p) {
      const inside = p.x > 2.6 && p.x < 11.8 && p.z < -3.3 && p.z > -14.6;
      if (!inside) ang.angel.rotation.y = clamp(Math.atan2(p.x - A.x, p.z - A.z), 0.7, 2.4);
    }
    if (weep > 3) return; weep += dt;
    bow = Math.sin(clamp(weep / 2.8, 0, 1) * PI) * 0.05; ang.angel.rotation.x = bow * 0.5; ang.angel.scale.y = 1 - bow * 0.25;
    const yaw = ang.angel.rotation.y;
    for (let i = 0; i < 2; i++) {
      const t = weep - 0.25 - i * 0.55, s = i ? 1 : -1, on = t > 0 && t < 0.62;
      tears[i].visible = on; if (!on) continue;
      const lx = s * 0.03, lz = 0.2; tears[i].position.set(A.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), 1.33 - 2.6 * t * t, A.z - lx * Math.sin(yaw) + lz * Math.cos(yaw));
    }
  });
  rk.stub(A.x + 0.46, 0, A.z + 0.33, 0.12, true); rk.stub(A.x + 0.38, 0, A.z + 0.5, 0.07); rk.stub(A.x - 0.42, 0, A.z + 0.3, 0.09);
  for (let i = 0; i < 9; i++) paint.box(i % 2 ? '#eee9dc' : '#d8c9a4', 0.045, 0.005, 0.028, A.x + 0.38 + rk.rng() * 0.28, 0.005, A.z - 0.3 + rk.rng() * 0.4, { ry: i });

  // --- Кадило на стойке ---
  const C = { x: 11.0, z: -4.86 }; // крюк смотрит на запад, к проходу
  const cen = rk.place('censer', { ...C, ry: PI }, ['bowl']);
  rk.collider(C.x - 0.34, C.x + 0.19, C.z - 0.19, C.z + 0.19, 'censer');
  const smoke = rk.puffs(5, 'cold', 0.42);
  let amp = 0, ph = 0, puff = 9;
  rk.hotspot({
    id: 'extra-censer', verb: 'Качнуть', label: 'кадило', point: [C.x - 0.225, 1.08, C.z], icon: '☁', sound: 'chainRattle',
    lines: ['Цепочки звенят, пахнет ладаном и немного — яблочным пирогом. Органист не против.', 'Дым поднимается ровно и поворачивает к органу. Привычка.', 'Уголёк внутри тлеет сам. Кота просили не путать: это другой Уголёк.'],
  }, (ctx) => { amp = Math.min(0.55, amp + 0.42); puff = 0; rk.later(1.1, () => ctx.sound('chainRattle', { gain: 0.35, pitch: 1.2, pos: [C.x, 1.4, C.z] })); });
  rk.onUpdate((dt, time) => {
    if (amp < 0.004 && puff > 6.2) return;
    ph += dt * 4.6; amp = damp(amp, 0, 0.42, dt); puff += dt;
    const a = Math.sin(ph) * amp; cen.bowl.rotation.x = a; cen.bowl.rotation.z = Math.sin(ph * 0.5) * amp * 0.15;
    smoke.set(puff / 6, C.x - 0.225, 1.2, C.z + Math.sin(a) * 0.3, 1.0, 0.16, time, 0.34);
  });

  // --- Летучая мышь на балке у южной стены ---
  const P = new THREE.Vector3(10.28, 2.88, -3.98);
  kit.box('woodDark', 0.09, 0.09, 0.72, P.x, 2.94, -3.8, { uv: [0.1, 0.4] }); kit.beam('woodDark', P.x, 2.52, -3.47, P.x, 2.9, -3.8, 0.07); kit.box('metal', 0.14, 0.52, 0.03, P.x, 2.76, -3.462);
  const bat = rk.place('bat', { x: P.x, y: P.y, z: P.z, ry: PI, s: 1.45 }, ['body', 'wing_l', 'wing_r']);
  const root = bat.root; root.rotation.order = 'YXZ';
  const path = new THREE.CatmullRomCurve3([P.clone(), new THREE.Vector3(9.7, 2.45, -4.9), new THREE.Vector3(7.5, 3.1, -5.5), new THREE.Vector3(5.2, 3.3, -4.7), new THREE.Vector3(4.6, 3.6, -6.4),
    new THREE.Vector3(6.9, 3.5, -8.0), new THREE.Vector3(9.4, 3.2, -6.6), new THREE.Vector3(10.2, 2.7, -4.7), P.clone()]);
  const FLY = 6.4; let fly = 99; const v = new THREE.Vector3(), t3 = new THREE.Vector3();
  const setWings = (spread, flap) => { bat.wing_l.scale.x = bat.wing_r.scale.x = 0.2 + 0.8 * spread; bat.wing_l.rotation.y = -(1 - spread) * 0.9 + flap; bat.wing_r.rotation.y = (1 - spread) * 0.9 - flap; };
  setWings(0, 0);
  rk.hotspot({
    id: 'extra-bat', verb: 'Окликнуть', label: 'летучую мышь', point: [P.x, 2.62, P.z], range: 3.3, icon: '♆', sound: 'batFlutter',
    lines: ['Мышь срывается с балки, делает круг и садится точно на прежнее место. Место нагрето.', 'Она зевает вниз головой. Со стороны похоже на улыбку.', 'Полёт строго по расписанию: круг до органа, круг обратно, сон.'],
  }, () => {
    if (fly < FLY) return 'Она ещё в воздухе. Подождите: посадка — дело ответственное.';
    fly = 0; return undefined;
  });
  rk.onUpdate((dt, time, p, visible) => {
    if (fly >= FLY) {
      if (!visible) return;
      root.position.copy(P); root.rotation.set(Math.sin(time * 0.9) * 0.05, PI + Math.sin(time * 0.31) * 0.3, 0); setWings(Math.max(0, Math.sin(time * 0.27) - 0.93) * 6, 0); return;
    }
    fly += dt; const u = clamp(fly / FLY, 0, 1), e = u < 0.5 ? 2 * u * u * 0.6 + u * 0.7 * (1 - u) : u; // мягкий старт
    path.getPointAt(clamp(e, 0, 1), v); path.getTangentAt(clamp(e, 0, 1), t3);
    const air = smooth01(Math.min(fly / 0.5, (FLY - fly) / 0.55));
    root.position.copy(v); root.position.y += Math.sin(fly * 14) * 0.03 * air;
    root.rotation.x = air * PI / 2; root.rotation.y = turnTo(root.rotation.y, air > 0.6 ? Math.atan2(-t3.x, -t3.z) : PI, dt * 9);
    setWings(air, Math.sin(fly * 24) * 0.75 * air);
  });

  // --- Стопки сборников гимнов, листки, венок ---
  rk.bookPile(8.62, -5.85, 5); rk.bookPile(5.34, -6.1, 4);
  for (const [x, z, a] of [[5.35, -5.7, 0.4], [9.6, -5.6, 1.9], [3.7, -5.65, 2.6]]) rk.paper(x, 0, z, a, 0.15, 0.2);
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; paint.box(i % 2 ? '#4f8a45' : '#2f5f38', 0.07, 0.03, 0.035, 3.45 + Math.cos(a) * 0.17, 1.62 + Math.sin(a) * 0.17, -3.475, { rz: a + 1.2 }); if (i % 3 === 0) paint.sphere('#a85ea8', 0.02, 3.45 + Math.cos(a) * 0.17, 1.62 + Math.sin(a) * 0.17, -3.5, { ws: 5, hs: 4 }); }
  rk.web(2.62, 4.9, -3.47, 1, -1, 1.2); rk.web(11.78, 4.9, -3.47, -1, -1, 1.2); rk.web(2.62, 4.9, -14.58, 1, 1, 1.0); rk.web(11.78, 4.9, -14.58, -1, 1, 1.2);
  rk.web(P.x + 0.045, 2.9, -3.47, 1, -1, 0.42);
}

// ============================================================ ЗИМНИЙ САД
export function orangeryExtras(rk) {
  const { kit, paint } = rk;

  // --- Хищный цветок «Марципан» ---
  const F = { x: 19.98, z: 0.05 };
  const fly = rk.place('flytrap', { ...F, ry: 0 }, ['jaw_up', 'jaw_down']);
  rk.collider(F.x - 0.27, F.x + 0.27, F.z - 0.27, F.z + 0.27, 'flytrap');
  // Общая голова для двух челюстей, чтобы цветок мог поворачиваться к гостю.
  const head = new THREE.Group(); head.position.set(0, 0.93, -0.01); fly.root.add(head);
  for (const j of [fly.jaw_up, fly.jaw_down]) { head.add(j); j.position.set(0, 0, 0); }
  head.rotation.order = 'YXZ'; head.rotation.y = -PI / 2;
  let snap = 9, look = -PI / 2;
  rk.hotspot({
    id: 'extra-flytrap', verb: 'Погладить', label: 'хищный цветок', point: [F.x - 0.2, 0.98, F.z], icon: '❀', sound: 'swingCreak', soundOpts: { pitch: 1.6, gain: 0.4 },
    lines: ['Щёлк! Пальцы целы. Цветок смущён: он только хотел поздороваться.', 'Садовник назвал его Марципаном. С тех пор он кусает только невежливых.', 'Он жуёт воздух и задумчиво смотрит на луну. Говорят, однажды он откусил кусочек.'],
  }, (ctx) => { snap = 0; rk.later(0.55, () => ctx.sound('mouseTrap', { pitch: 0.8, pos: [F.x, 1, F.z] })); for (const d of [1.0, 1.4]) rk.later(d, () => ctx.sound('mouseTrap', { pitch: 1.2, gain: 0.3, pos: [F.x, 1, F.z] })); });
  rk.onUpdate((dt, time, p, visible) => {
    if (!visible) return;
    if (p && p.x > 13) look = clamp(Math.atan2(p.x - F.x, p.z - F.z), -2.7, -0.45);
    head.rotation.y = turnTo(head.rotation.y, look, dt * 2.2);
    let gape = 0.13 + Math.sin(time * 1.1) * 0.05;
    if (snap < 2.4) {
      snap += dt;
      if (snap < 0.5) gape = 0.13 + smooth01(snap / 0.45) * 0.75; else if (snap < 0.6) gape = 0.88 * (1 - (snap - 0.5) / 0.08); else gape = Math.max(0, Math.sin((snap - 0.6) * 15)) * 0.2 * (snap < 1.7 ? 1 : 0);
      gape = Math.max(0, gape);
    }
    fly.jaw_up.rotation.x = -gape; fly.jaw_down.rotation.x = gape * 0.55;
    const lunge = snap > 0.42 && snap < 0.8 ? Math.sin((snap - 0.42) / 0.38 * PI) : 0;
    head.rotation.z = Math.sin(time * 0.8) * 0.06; head.rotation.x = Math.sin(time * 0.63) * 0.05 + lunge * 0.16; head.position.y = 0.93 + Math.sin(time * 1.3) * 0.008;
  });

  // --- Гном-призрак: переставляет себя, когда никто не смотрит ---
  const G = { x: 17.02, z: -4.24, s: 1.15 };
  const gnome = rk.place('garden_gnome', { ...G, ry: 0 }, ['body', 'hat']);
  rk.collider(G.x - 0.24, G.x + 0.26, -4.8, G.z + 0.22, 'gnome');
  let tip = 9, was = true;
  rk.hotspot({
    id: 'extra-gnome', verb: 'Поприветствовать', label: 'садового гнома', point: [G.x, 0.66, G.z + 0.08], icon: '♙', sound: 'bellSmall', soundOpts: { pitch: 1.6, gain: 0.5 },
    lines: ['Гном приподнимает колпак. Под колпаком — ещё немного гнома.', 'Он умер двести лет назад, но график полива соблюдает. Вот это преданность.', 'Фонарик в его руке горит сам. Гном говорит: ищет рассвет. Пока нашёл одну редиску.'],
  }, () => { tip = 0; });
  rk.onUpdate((dt, time, p) => {
    const inside = !p || p.x > 11;
    if (was && !inside) gnome.root.rotation.y = (rk.rng() - 0.5) * 1.9;
    if (!was && inside) tip = 0.0001; // вошли — успел снять колпак
    was = inside;
    if (tip > 2.4) return; tip += dt;
    const k = Math.sin(clamp(tip / 2.2, 0, 1) * PI); gnome.hat.position.y = 0.445 + k * 0.11; gnome.hat.rotation.x = -k * 0.28;
    gnome.root.position.y = Math.max(0, Math.sin(tip * 9)) * 0.03 * k; gnome.root.rotation.z = Math.sin(tip * 4.5) * 0.05 * k;
  });

  // --- Музыка ветра на колонне ---
  const M = { x: 13.84, y: 2.5, z: -2.6 };
  paint.box('#343b44', 0.66, 0.025, 0.025, 13.55, M.y + 0.02, M.z); paint.beam('#343b44', 13.28, M.y - 0.3, M.z, 13.62, M.y + 0.01, M.z, 0.02); paint.torus('#8a6432', 0.175, 0.016, 13.3, M.y + 0.02, M.z, { rx: PI / 2, tubular: 12, radial: 5 });
  const chime = rk.dynamicPaint((k) => {
    k.cyl('#a8843c', 0.004, 0.004, 0.1, 0, -0.05, 0, { seg: 4 }); k.cyl('#7a4a2a', 0.09, 0.1, 0.02, 0, -0.11, 0, { seg: 10 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, l = 0.2 + i * 0.028, x = Math.cos(a) * 0.075, z = Math.sin(a) * 0.075; k.cyl('#a8843c', 0.002, 0.002, 0.05, x, -0.14, z, { seg: 3 }); k.cyl(i % 2 ? '#a9b4bf' : '#9fc4bd', 0.011, 0.011, l, x, -0.165 - l / 2, z, { seg: 6 }); }
    k.cyl('#a8843c', 0.002, 0.002, 0.34, 0, -0.28, 0, { seg: 3 }); k.cyl('#7a4a2a', 0.035, 0.035, 0.014, 0, -0.3, 0, { seg: 8 }); k.crystal('#d38fd0', 0.035, 0.11, 0, -0.49, 0);
  }, M.x, M.y + 0.01, M.z);
  let ring = 0;
  rk.hotspot({
    id: 'extra-chimes', verb: 'Тронуть', label: 'музыку ветра', point: [M.x, 2.18, M.z], range: 3.0, icon: '♬', sound: 'glassTing',
    lines: ['Ветра здесь нет. Музыке ветра это никогда не мешало.', 'Трубочки звенят, и сухие розы на секунду поднимают головы.', 'Шесть нот. Одной раньше не было — или раньше её некому было слушать.'],
  }, (ctx) => { ring = 1; for (const [d, q] of [[0.15, 1.19], [0.33, 1.5], [0.6, 1.33], [0.95, 2]]) rk.later(d, () => ctx.sound('glassTing', { pitch: q, gain: 0.5, pos: [M.x, 2.2, M.z] })); });
  rk.onUpdate((dt, time, p, visible) => { if (!visible) return; ring = damp(ring, 0, 0.5, dt); const a = 0.03 + ring * 0.3; chime.rotation.z = Math.sin(time * (1.4 + ring * 0.2)) * a; chime.rotation.x = Math.sin(time * 1.15 + 1) * a * 0.8; chime.rotation.y = Math.sin(time * 0.6) * (0.3 + ring); });

  // --- Горшки, опавшие листья, улитка ---
  const pot = (x, z, r, tilt = 0) => { paint.cyl('#a9553a', r, r * 0.72, r * 1.5, x, tilt ? r : r * 0.75, z, { seg: 9, rx: tilt, ry: x }); if (!tilt) { paint.cyl('#7a3a2a', r * 1.12, r * 1.12, r * 0.3, x, r * 1.5, z, { seg: 9 }); paint.cyl('#3b2a20', r * 0.95, r * 0.95, 0.01, x, r * 1.655, z, { seg: 9 }); } };
  pot(15.2, 4.5, 0.13); pot(15.46, 4.4, 0.09); pot(15.16, 4.2, 0.1, PI / 2);
  for (let i = 0; i < 6; i++) paint.box(i % 2 ? '#4f8a45' : '#86b558', 0.012, 0.16 + (i % 3) * 0.05, 0.028, 15.2 + Math.cos(i) * 0.05, 0.28, 4.5 + Math.sin(i) * 0.05, { rz: (i % 3 - 1) * 0.35, ry: i });
  rk.collider(15.02, 15.58, 4.06, 4.8, 'small-pots');
  const leafs = ['#a8713f', '#c99a4e', '#7d3324', '#86612f', '#66783f'];
  for (let i = 0; i < 90; i++) {
    const x = 12.6 + rk.rng() * 7.8, z = -4.5 + rk.rng() * 9;
    if (Math.hypot(x - 16, z - 0.2) < 1.75) continue; // не в фонтане
    const c = leafs[Math.floor(rk.rng() * 5)], s = 0.035 + rk.rng() * 0.03, a = rk.rng() * 6.28;
    paint.crystal(c, s, 0.012, x, 0.008, z, { ry: a, sz: 0.55 });
  }
  paint.sphere('#c79a6b', 0.03, 16.35, 0.045, 3.98, { ws: 8, hs: 6, sx: 0.7 }); paint.box('#d8c9a4', 0.02, 0.014, 0.1, 16.35, 0.009, 3.96); for (const s of [-1, 1]) paint.box('#d8c9a4', 0.004, 0.03, 0.004, 16.35 + s * 0.007, 0.03, 3.915);
  rk.web(12.12, 4.2, -4.78, 1, 1, 0.8, 0.7);
}
