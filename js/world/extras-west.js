// miniGhost · js/world/extras-west.js
// Дополнения Галереи, Библиотеки и Трапезной: шахматы, прялка, олень, щит, арфа, кукушка,
// весы, череп-подсвечник, самовар, граммофон, кукольный замок и мелочи быта.
import * as THREE from 'three';
import { clamp, damp, smooth01 } from './kit.js';

const PI = Math.PI;

// ============================================================ ГАЛЕРЕЯ
export function hallExtras(rk) {
  const { kit, paint } = rk;

  // --- Шахматы у камина ---
  const T = { x: 3.45, z: 2.36 };
  const chess = rk.place('chess_table', { x: T.x, z: T.z }, ['white_knight', 'white_queen', 'black_knight', 'black_bishop']);
  kit.cyl('fabricBlue', 0.96, 0.96, 0.012, T.x, 0.006, 2.14, { seg: 20, uv: [2, 2] });
  paint.torus('#c99a4e', 0.93, 0.018, T.x, 0.012, 2.14, { rx: PI / 2, tubular: 20, radial: 4, sz: 0.5 });
  // Табурет смотрителя и кресло невидимого соперника.
  for (const [dx, dz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) paint.beam('#5a3420', 2.74 + dx * 1.25, 0.012, T.z + dz * 1.25, 2.74 + dx, 0.42, T.z + dz, 0.04);
  paint.cyl('#7a4a2a', 0.21, 0.2, 0.05, 2.74, 0.445, T.z, { seg: 10 }); paint.cyl('#a33038', 0.18, 0.2, 0.05, 2.74, 0.492, T.z, { seg: 10 });
  const gx = 4.2;
  for (const dz of [-0.2, 0.2]) { paint.box('#4a2c1c', 0.05, 0.44, 0.05, gx - 0.19, 0.232, T.z + dz); paint.box('#4a2c1c', 0.05, 1.12, 0.05, gx + 0.2, 0.572, T.z + dz); paint.sphere('#c99a4e', 0.034, gx + 0.2, 1.15, T.z + dz, { ws: 7, hs: 5 }); }
  paint.box('#4a2c1c', 0.46, 0.05, 0.46, gx, 0.455, T.z); paint.box('#28405e', 0.4, 0.07, 0.4, gx - 0.01, 0.51, T.z);
  paint.box('#28405e', 0.05, 0.42, 0.34, gx + 0.19, 0.82, T.z); paint.box('#4a2c1c', 0.055, 0.08, 0.42, gx + 0.2, 1.06, T.z);
  // На спинке — забытый полосатый шарф: соперник всё же мёрзнет.
  paint.box('#4f8f8a', 0.075, 0.3, 0.09, gx + 0.2, 0.98, T.z + 0.1); paint.box('#e8d9b4', 0.08, 0.04, 0.094, gx + 0.2, 0.9, T.z + 0.1);
  rk.collider(2.5, 4.46, 2.0, 3.15, 'chess');

  const cell = (i, j) => [(i - 3.5) * 0.058, 0.77, (j - 3.5) * 0.058];
  const START = { white_knight: [2, 2], white_queen: [0, 3], black_knight: [5, 5], black_bishop: [7, 5] };
  const TURNS = [
    [['white_queen', [2, 3]], ['black_bishop', [5, 3]]],
    [['white_knight', [3, 0]], ['black_knight', [3, 6]]],
    [['white_queen', [2, 6]], ['black_knight', [5, 5]]],
  ];
  const SAY = ['Вы двигаете фигуру. Напротив никого нет, но чёрный слон отвечает сразу.', 'Соперник думает ровно один вздох. Потом конь прыгает сам.', 'Он отводит коня назад. Кажется, вам дают шанс.'];
  const moving = [];
  let turn = 0, busy = 0;
  const go = (name, to, delay, dur) => {
    const g = chess[name], [x, , z] = cell(...to);
    moving.push({ g, t: -delay, dur, x0: g.position.x, z0: g.position.z, x1: x, z1: z });
  };
  rk.hotspot({
    id: 'extra-chess', verb: 'Сделать ход', label: 'начатая партия', point: [T.x, 0.86, T.z - 0.1], icon: '♞', sound: 'chessMove',
    lines: SAY,
  }, (ctx) => {
    if (busy > 0) return 'Фигура ещё в воздухе. Невидимый соперник просит не торопить его: у него вечность.';
    const knock = () => ctx.sound('chessMove', { pitch: 0.8, pos: [T.x, 0.8, T.z] });
    if (turn >= TURNS.length) {
      turn = 0; busy = 1.6; let d = 0;
      for (const k of Object.keys(START)) { go(k, START[k], d, 0.6); d += 0.16; }
      rk.later(0.9, knock);
      return 'Фигуры сами возвращаются на места. Ничья. Двести какая-то по счёту.';
    }
    const [a, b] = TURNS[turn++]; busy = 2.3;
    go(a[0], a[1], 0, 0.45); go(b[0], b[1], 1.25, 0.8); rk.later(2.0, knock);
    return SAY[turn - 1]; // порядок строк привязан к партии, а не к счётчику в сохранении
  });
  rk.onUpdate((dt) => {
    busy = Math.max(0, busy - dt);
    for (let i = moving.length - 1; i >= 0; i--) {
      const m = moving[i]; m.t += dt; if (m.t < 0) continue;
      const k = smooth01(m.t / m.dur);
      m.g.position.x = m.x0 + (m.x1 - m.x0) * k; m.g.position.z = m.z0 + (m.z1 - m.z0) * k;
      m.g.position.y = 0.77 + Math.sin(PI * k) * 0.07; m.g.rotation.z = Math.sin(PI * k) * 0.2;
      if (m.t >= m.dur) { m.g.position.y = 0.77; m.g.rotation.z = 0; moving.splice(i, 1); }
    }
  });

  // --- Прялка ---
  const wheel = rk.place('spinning_wheel', { x: 4.72, z: -2.66 }, ['wheel']);
  rk.collider(4.12, 5.18, -3.15, -2.36, 'spinning-wheel');
  let spin = 0;
  rk.hotspot({
    id: 'extra-wheel', verb: 'Качнуть', label: 'старая прялка', point: [4.5, 0.85, -2.6], icon: '✺', sound: 'globeSpin', soundOpts: { pitch: 0.8 },
    lines: ['Колесо крутится легко, будто его смазали вчера. Вчера было лет двести назад.', 'Нить не кончается. Хозяйка пряла из неё вечера — длинные и тёплые.', 'Колесо замедляется, но не останавливается. Кто-то помогает ногой.'],
  }, () => { spin = Math.min(9, spin + 5.5); });
  rk.onUpdate((dt) => { spin = damp(spin, 0, 0.42, dt); if (spin > 0.01) wheel.wheel.rotation.z -= spin * dt; });

  // --- Олень в шарфе ---
  const S = { x: -4.24, y: 2.32, z: -3.13, s: 1.2 };
  const stag = rk.place('stag_head', S, ['head']);
  let nod = 9, gaze = 0;
  rk.hotspot({
    id: 'extra-stag', verb: 'Поздороваться с', label: 'оленем на стене', point: [S.x, 2.4, -2.86], range: 3.1, icon: '♈', sound: 'ghostWhisper', soundOpts: { pitch: 0.55, gain: 0.5 },
    lines: ['Олень вежливо кивает. Он висит здесь по собственному желанию: отсюда лучше видно.', 'Шарф связал Повар. Оленю не холодно, но отказываться было неловко.', 'Он провожает вас взглядом. Единственный в замке, кто никуда не спешит уже совсем.'],
  }, () => { nod = 0; });
  rk.onUpdate((dt, time, p, visible) => {
    if (!visible) return;
    nod += dt;
    const near = p && Math.abs(p.z) < 3.4 && Math.abs(p.x - S.x) < 6;
    gaze = damp(gaze, near ? clamp(Math.atan2(p.x - S.x, p.z - S.z), -0.62, 0.62) : 0, 1.6, dt);
    stag.head.rotation.y = gaze;
    stag.head.rotation.x = Math.sin(time * 0.7) * 0.02 + (nod < 1.8 ? Math.sin(nod / 1.8 * PI * 2) * 0.17 * (1 - nod / 2.4) : 0);
  });

  // --- Щит с мечами ---
  const shield = rk.place('trophy_shield', { x: -1.68, y: 2.12, z: -3.135, s: 1.15 }, ['shield', 'sword_l', 'sword_r']);
  let rattle = 9;
  rk.hotspot({
    id: 'extra-shield', verb: 'Тронуть', label: 'щит с вересковым гербом', point: [-1.66, 2.05, -2.98], range: 3.0, icon: '⚔', sound: 'armorClank',
    lines: ['Мечи лязгают и замирают. На старой стали ни одной зарубки: гарнизон предпочитал переговоры.', 'На щите вереск вместо льва. Лев, говорят, обиделся и ушёл.', 'Щит чуть покачнулся. За ним записка: «Не снимать. Держит стену. Или наоборот».'],
  }, () => { rattle = 0; });
  rk.onUpdate((dt) => {
    if (rattle > 1.7) return;
    rattle += dt; const k = Math.max(0, 1 - rattle / 1.6), w = Math.sin(rattle * 31) * k * k;
    shield.sword_l.rotation.z = w * 0.075; shield.sword_r.rotation.z = -Math.sin(rattle * 27 + 1) * k * k * 0.075;
    shield.shield.rotation.z = Math.sin(rattle * 13) * k * k * 0.05;
  });

  // --- Мелочи: поленья и корзина у камина, письма у входа, огарки, паутина ---
  for (const [x, y, z] of [[1.86, 0.07, 2.92], [2.03, 0.07, 2.9], [2.2, 0.07, 2.92], [1.95, 0.195, 2.91], [2.12, 0.195, 2.91]]) {
    paint.cyl('#5b4632', 0.07, 0.07, 0.42, x, y, z, { rx: PI / 2, seg: 7 }); paint.cyl('#c79a6b', 0.055, 0.055, 0.426, x, y, z, { rx: PI / 2, seg: 7 });
  }
  rk.collider(1.76, 2.3, 2.66, 3.15, 'logs');
  for (const [x, z, ry] of [[-10.25, -1.45, 0.5], [-9.95, -1.75, -0.4], [-10.5, -1.15, 1.2]]) rk.paper(x, 0, z, ry, 0.17, 0.12);
  rk.stub(-5.38, 0, 2.62, 0.1); rk.stub(-5.3, 0, 2.86, 0.06); rk.stub(4.05, 0, -2.95, 0.08);
  rk.stub(T.x + 0.27, 0.763, T.z + 0.02, 0.07, true, 0.018);
  for (let i = 0; i < 14; i++) paint.box(i % 2 ? '#8a5a36' : '#5b4632', 0.05 + rk.rng() * 0.05, 0.008, 0.012, 1.8 + rk.rng() * 0.6, 0.006, 2.2 + rk.rng() * 0.4, { ry: rk.rng() * 3 });
  rk.web(-10.98, 4.15, -3.13, 1, 1, 1.0); rk.web(-10.98, 4.15, 3.13, 1, -1, 0.8); rk.web(10.83, 4.15, -3.13, -1, 1, 0.9); rk.web(10.83, 4.15, 3.13, -1, -1, 1.1);
}

// ============================================================ БИБЛИОТЕКА
// Кривая грифа и дека повторяют tools/blender/extras/house_west.py: струны натягиваем сами,
// чтобы каждая могла дрожать.
const HARP = { a: [-0.19, 1.40], b: [0, 1.52], c: [0.12, 1.12], d: [0.42, 1.20], lo: [0.196, 0.13], hi: [0.386, 1.09] };
const STRINGS = 12, SEG = 7;

function harpPoint(t, k) { const u = 1 - t; return u * u * u * HARP.a[k] + 3 * u * u * t * HARP.b[k] + 3 * u * t * t * HARP.c[k] + t * t * t * HARP.d[k]; }

export function libraryExtras(rk) {
  const { kit, paint } = rk;

  // --- Арфа, скамеечка и пюпитр ---
  const H = { x: -7.3, z: -11.95, ry: 0.3 };
  const harp = rk.place('harp', H, ['strings']);
  if (!harp.root.parent) rk.group.add(harp.root);
  const ends = [];
  for (let i = 0; i < STRINGS; i++) {
    const t = (i + 0.5) / STRINGS, q = 0.08 + t * 0.82, s = 0.02 + t * 0.86;
    ends.push([harpPoint(q, 0), harpPoint(q, 1) - 0.03, HARP.lo[0] + (HARP.hi[0] - HARP.lo[0]) * s, HARP.lo[1] + (HARP.hi[1] - HARP.lo[1]) * s]);
  }
  const verts = STRINGS * SEG * 6, pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3);
  for (let i = 0; i < verts; i++) { nor[i * 3 + 2] = 1; const c = Math.floor(i / (SEG * 6)) % 7 === 0 ? [0.75, 0.12, 0.12] : [0.85, 0.78, 0.6]; col.set(c, i * 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const amps = new Float32Array(STRINGS);
  const writeStrings = (time) => {
    let o = 0;
    for (let i = 0; i < STRINGS; i++) {
      const [x0, y0, x1, y1] = ends[i], a = amps[i], w = 0.0032;
      for (let k = 0; k < SEG; k++) {
        const p = [k / SEG, (k + 1) / SEG].map((s) => { const d = Math.sin(PI * s) * a * Math.sin(time * (38 + i * 5)); return [x0 + (x1 - x0) * s + d * 0.6, y0 + (y1 - y0) * s, d]; });
        const [A, B] = p;
        pos.set([A[0] - w, A[1], A[2], B[0] - w, B[1], B[2], B[0] + w, B[1], B[2], A[0] - w, A[1], A[2], B[0] + w, B[1], B[2], A[0] + w, A[1], A[2]], o); o += 18;
      }
    }
    geo.attributes.position.needsUpdate = true;
  };
  writeStrings(0); geo.computeBoundingSphere();
  const strings = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x3a3020 }));
  strings.name = 'harp-strings'; harp.root.add(strings);
  kit.cyl('fabricGreen', 1.02, 1.02, 0.012, -7.0, 0.006, -11.95, { seg: 20, uv: [2, 2] }); paint.torus('#c99a4e', 0.98, 0.02, -7.0, 0.012, -11.95, { rx: PI / 2, tubular: 20, radial: 4, sz: 0.5 });
  rk.collider(-7.62, -6.78, -12.25, -11.68, 'harp');
  for (const s of [-1, 1]) for (const q of [-1, 1]) paint.beam('#4a2c1c', -6.4 + s * 0.17, 0.012, -12.05 + q * 0.14, -6.4 + s * 0.13, 0.42, -12.05 + q * 0.11, 0.035);
  paint.box('#7a4a2a', 0.38, 0.05, 0.32, -6.4, 0.44, -12.05); paint.box('#a33038', 0.35, 0.06, 0.29, -6.4, 0.49, -12.05);
  rk.collider(-6.6, -6.2, -12.22, -11.88, 'harp-stool');
  // Пюпитр.
  const px = -8.18, pz = -12.25;
  paint.cyl('#4a2c1c', 0.17, 0.19, 0.03, px, 0.015, pz, { seg: 8 }); paint.cyl('#7a4a2a', 0.018, 0.024, 1.02, px, 0.53, pz, { seg: 7 }); paint.box('#7a4a2a', 0.44, 0.31, 0.018, px, 1.16, pz, { rx: -0.42 });
  paint.box('#7a4a2a', 0.44, 0.02, 0.05, px, 1.03, pz + 0.075); paint.box('#e6d6a8', 0.17, 0.24, 0.006, px - 0.095, 1.17, pz + 0.012, { rx: -0.42 }); paint.box('#e6d6a8', 0.17, 0.24, 0.006, px + 0.095, 1.17, pz + 0.012, { rx: -0.42 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) paint.box('#4a4038', 0.13, 0.005, 0.005, px + s * 0.095, 1.09 + i * 0.05, pz + 0.05 - i * 0.0223);
  rk.collider(px - 0.2, px + 0.2, pz - 0.18, pz + 0.18, 'music-stand');
  let pluck = 0;
  rk.hotspot({
    id: 'extra-harp', verb: 'Коснуться струн', label: 'арфа', point: [-7.2, 1.05, -11.9], icon: '♫', sound: 'harpString',
    lines: ['Струны вздрагивают одна за другой. Последнюю тронули не вы.', 'Арфа строит идеально. Кто-то приходит настраивать её по четвергам — уже без рук.', 'Звук долго не гаснет. Книги на полках придвигаются поближе.'],
  }, (ctx) => {
    pluck = 0.001;
    for (const [d, q] of [[0.16, 1.25], [0.32, 1.5], [0.5, 2]]) rk.later(d, () => ctx.sound('harpString', { pitch: q, gain: 0.7, pos: [-7.2, 1, -11.9] }));
  });
  rk.onUpdate((dt, time, p, visible) => {
    if (!visible) return;
    if (pluck > 0) { const a = Math.floor(pluck / 0.055); pluck += dt; const b = Math.min(STRINGS, Math.floor(pluck / 0.055)); for (let i = a; i < b; i++) amps[i] = 0.02; if (b >= STRINGS) pluck = 0; }
    let max = 0;
    for (let i = 0; i < STRINGS; i++) { if (amps[i] > 0) { amps[i] = amps[i] < 0.0004 ? 0 : damp(amps[i], 0, 1.5, dt); max = 1; } }
    if (max) writeStrings(time);
  });

  // --- Часы с кукушкой: южная стена, слева от двери ---
  const C = { x: -9.5, y: 2.42, z: -3.46 };
  const clock = rk.place('cuckoo_clock', { ...C, ry: PI }, ['bird', 'door_l', 'door_r', 'pendulum']);
  let cuckoo = 99;
  rk.hotspot({
    id: 'extra-cuckoo', verb: 'Подтолкнуть', label: 'часы с кукушкой', point: [C.x, 2.3, -3.62], range: 3.0, icon: '◷', sound: 'clockTick', soundOpts: { gain: 1.2 },
    lines: ['«Ку-ку!» — сообщает кукушка. Который час, она не уточняет.', 'Кукушка кукует трижды и смотрит с ожиданием. Кажется, надо похлопать.', 'Птица из дерева, а дверца тёплая. Внутри кто-то живёт и любит точность.'],
  }, (ctx) => {
    if (cuckoo < 4) return 'Кукушка занята: она кукует. Перебивать невежливо.';
    cuckoo = 0;
    for (const d of [0.7, 1.55, 2.4]) { rk.later(d, () => ctx.sound('owlHoot', { pitch: 2.1, gain: 0.6, pos: [C.x, C.y, C.z] })); }
    rk.later(3.4, () => ctx.sound('lockClick', { gain: 0.5, pos: [C.x, C.y, C.z] }));
    return undefined;
  });
  rk.onUpdate((dt, time, p, visible) => {
    if (!visible) return;
    clock.pendulum.rotation.z = Math.sin(time * 2.6) * 0.2;
    if (cuckoo > 5) return;
    cuckoo += dt;
    const open = clamp(Math.min(cuckoo / 0.3, (3.6 - cuckoo) / 0.3), 0, 1), out = smooth01(Math.min((cuckoo - 0.25) / 0.35, (3.3 - cuckoo) / 0.3));
    clock.door_l.rotation.y = -open * 1.9; clock.door_r.rotation.y = open * 1.9;
    clock.bird.position.z = 0.06 + out * 0.085;
    let bow = 0; for (const d of [0.7, 1.55, 2.4]) { const k = (cuckoo - d) / 0.45; if (k > 0 && k < 1) bow = Math.sin(k * PI); }
    clock.bird.rotation.x = bow * 0.42;
  });

  // --- Столик переписчика: весы и череп-подсвечник ---
  const X = -3.5, top = 0.8;
  paint.box('#5a3420', 0.56, 0.05, 1.24, X, top - 0.025, -7.6); paint.box('#7a4a2a', 0.5, 0.012, 1.16, X - 0.01, top - 0.001, -7.6); paint.box('#5a3420', 0.46, 0.12, 1.1, X, top - 0.11, -7.6);
  for (const s of [-1, 1]) for (const q of [-1, 1]) { paint.box('#4a2c1c', 0.055, 0.74, 0.055, X + s * 0.21, 0.37, -7.6 + q * 0.53); paint.cyl('#c99a4e', 0.035, 0.04, 0.05, X + s * 0.21, 0.025, -7.6 + q * 0.53, { seg: 6 }); }
  paint.box('#4a2c1c', 0.4, 0.035, 1.06, X, 0.2, -7.6); paint.sphere('#c99a4e', 0.02, X - 0.24, top - 0.11, -7.85, { ws: 6, hs: 4 }); paint.sphere('#c99a4e', 0.02, X - 0.24, top - 0.11, -7.35, { ws: 6, hs: 4 });
  rk.bookPile(X, -7.9, 3, 0.218, false); rk.bookPile(X + 0.02, -7.3, 4, 0.218, false);
  rk.paper(X - 0.12, top + 0.004, -7.56, 1.4); rk.collider(-3.8, -3.16, -8.24, -6.96, 'scribe-table');

  const sc = rk.place('scales', { x: X, y: top + 0.005, z: -7.95, ry: -PI / 2 }, ['beam', 'pan_l', 'pan_r']);
  let tilt = 0, tv = 0, goal = 0.16;
  rk.hotspot({
    id: 'extra-scales', verb: 'Качнуть', label: 'весы переписчика', point: [X - 0.08, 1.16, -7.98], icon: '⚖', sound: 'glassTing', soundOpts: { pitch: 0.8 },
    lines: ['На одной чаше сердце, на другой перо. Сегодня сердце легче. Хороший знак.', 'Чаши меняются местами. Переписчик взвешивает слова, прежде чем записать.', 'Весы долго решают — и сходятся на том, что ночь весит столько же, сколько утро.'],
  }, (ctx) => { goal = ctx.count % 3 === 2 ? 0 : -Math.sign(goal || 1) * 0.16; tv += goal ? -Math.sign(goal) * 0.6 : 1.4; });
  rk.onUpdate((dt, time, p, visible) => {
    if (!visible) return;
    const h = Math.min(dt, 0.033); tv += ((goal - tilt) * 14 - tv * 1.1) * h; tilt += tv * h;
    sc.beam.rotation.z = tilt;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    sc.pan_l.position.set(-0.2 * c + 0.015 * s, 0.44 - 0.2 * s - 0.015 * c, 0); sc.pan_r.position.set(0.2 * c + 0.015 * s, 0.44 + 0.2 * s - 0.015 * c, 0);
    sc.pan_l.rotation.z = -tv * 0.12; sc.pan_r.rotation.z = -tv * 0.12;
  });

  const K = { x: X + 0.02, z: -7.2, ry: -PI / 2 - 0.25 };
  const sk = rk.place('skull_candle', { x: K.x, y: top + 0.005, z: K.z, ry: K.ry }, ['skull']);
  const fl = rk.flame(0, 0, 0, 0.85, 0.75); sk.skull.add(fl.flame, fl.glow); fl.flame.position.set(0, 0.182, 0.024); fl.glow.position.set(0, 0.25, 0.024);
  let clack = 9;
  rk.hotspot({
    id: 'extra-skull', verb: 'Расспросить', label: 'череп-подсвечник', point: [X - 0.1, 1.02, K.z], icon: '☠', sound: 'mouseTrap', soundOpts: { pitch: 1.3, gain: 0.5 },
    lines: ['Череп щёлкает зубами: «Свеча капает. Терплю. Служба».', '«Я тоже был смотрителем, — стучит он. — Зато теперь всегда в курсе, что читают».', '«Книгу подо мной не бери. Там спойлеры», — и многозначительно молчит.'],
  }, (ctx) => { clack = 0; for (const d of [0.22, 0.44, 0.8]) rk.later(d, () => ctx.sound('mouseTrap', { pitch: 1.4, gain: 0.35, pos: [X, 1, K.z] })); });
  rk.onUpdate((dt) => { if (clack > 1.3) return; clack += dt; const k = clack < 1.2 ? Math.abs(Math.sin(clack * 13)) * (1 - clack / 1.25) : 0; sk.skull.rotation.x = -k * 0.3; fl.boost = 1 + k * 1.5; });

  // --- Книги, бумаги, перья ---
  rk.bookPile(-10.95, -12.72, 7); rk.bookPile(-10.62, -12.98, 4); rk.bookPile(-5.75, -13.02, 5);
  rk.book(-10.3, 0, -9.75, 0.7, '#7c2b33'); rk.paper(-10.05, 0, -9.95, 0.2);
  for (const [x, z, a] of [[-5.45, -8.35, 0.5], [-5.2, -7.95, -0.5], [-8.85, -7.0, 1.1], [-5.55, -9.4, 2.2], [-8.75, -12.0, 0.3], [-9.0, -12.35, 1.5], [-4.2, -8.55, 0.9]]) rk.paper(x, 0, z, a);
  for (const [x, z, a] of [[-5.75, -8.95, 0.4], [-4.6, -7.1, 2]]) { paint.box('#eee9dc', 0.2, 0.006, 0.028, x, 0.005, z, { ry: a }); paint.box('#bda77a', 0.24, 0.008, 0.006, x, 0.007, z, { ry: a }); }
  rk.web(-11.78, 3.86, -3.47, 1, -1, 0.9); rk.web(-2.62, 3.86, -13.78, -1, 1, 1.0); rk.web(-2.62, 3.86, -3.47, -1, -1, 0.9);
}

// ============================================================ ТРАПЕЗНАЯ
export function diningExtras(rk) {
  const { kit, paint } = rk;

  // --- Чайный столик с самоваром ---
  const T = { x: -11.32, z: 4.36, y: 0.74 };
  kit.cyl('woodRed', 0.35, 0.35, 0.04, T.x, T.y - 0.02, T.z, { seg: 14 }); paint.cyl('#4a2c1c', 0.32, 0.28, 0.05, T.x, T.y - 0.065, T.z, { seg: 14 }); paint.cyl('#4a2c1c', 0.045, 0.06, 0.58, T.x, 0.37, T.z, { seg: 8 }); paint.sphere('#7a4a2a', 0.085, T.x, 0.36, T.z, { ws: 8, hs: 6 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; paint.beam('#4a2c1c', T.x + Math.sin(a) * 0.04, 0.16, T.z + Math.cos(a) * 0.04, T.x + Math.sin(a) * 0.3, 0.025, T.z + Math.cos(a) * 0.3, 0.05); }
  const sam = rk.place('samovar', { x: T.x, y: T.y, z: T.z, ry: PI / 2 }, ['teapot']);
  rk.collider(-11.8, -10.97, 4.0, 4.72, 'samovar');
  const steam = rk.puffs(4, 'cold', 0.34);
  let boil = 9;
  rk.hotspot({
    id: 'extra-samovar', verb: 'Раздуть', label: 'самовар', point: [-11.2, 1.05, T.z], icon: '♨', sound: 'cauldronStir', soundOpts: { pitch: 1.4, gain: 0.7 },
    lines: ['Самовар вздыхает паром. Чай в нём никогда не кончается и никогда не остывает.', 'Чайник на макушке пританцовывает. В замке это считается приглашением.', 'Пар складывается в чашку, чашка — в облако. Пить лучше из первой.'],
  }, (ctx) => { boil = 0; for (const d of [0.5, 0.8, 1.15]) rk.later(d, () => ctx.sound('glassTing', { pitch: 1.3, gain: 0.35, pos: [T.x, 1.2, T.z] })); });
  rk.onUpdate((dt, time) => {
    if (boil > 5.2) return; boil += dt;
    const k = boil / 5, a = Math.max(0, 1 - k);
    steam.set(k, T.x + 0.02, 1.27, T.z - 0.1, 0.75, 0.13, time, 0.45);
    sam.teapot.position.y = 0.43 + Math.abs(Math.sin(boil * 19)) * 0.012 * a; sam.teapot.rotation.z = Math.sin(boil * 23) * 0.05 * a;
  });

  // --- Кукольный замок ---
  const D = { x: -2.87, z: 4.78 };
  const house = rk.place('dollhouse', { ...D, ry: -PI / 2 }, ['doll']);
  rk.collider(-3.14, -2.6, 4.26, 5.3, 'dollhouse');
  const ROOMS = [[-0.13, 0.245, 0.06], [0.2, 0.245, 0.08], [0.24, 0.445, 0.06], [-0.2, 0.445, 0.05], [-0.09, 0.645, 0.07], [0.19, 0.645, 0.07]];
  let at = 0, from = 0, slide = 1;
  house.doll.position.set(...ROOMS[0]);
  rk.hotspot({
    id: 'extra-dollhouse', verb: 'Заглянуть в', label: 'кукольный замок', point: [-3.02, 0.78, D.z], icon: '⌂', sound: 'ghostWhisper', soundOpts: { pitch: 1.7, gain: 0.45 },
    lines: ['Точная копия замка. Крошечный призрак перебегает в соседнюю комнату и делает вид, что его тут не было.', 'В маленькой Трапезной накрыто на одного. Рядом стоит ещё меньший кукольный замок.', 'Маленький гость сам расставил мебель. Себя он поселил поближе к кухне.'],
  }, () => { from = at; at = (at + 1) % ROOMS.length; slide = 0; });
  rk.onUpdate((dt, time, p, visible) => {
    if (!visible) return;
    slide = Math.min(1, slide + dt * 0.9);
    const k = smooth01(slide), A = ROOMS[from], B = ROOMS[at], d = house.doll;
    d.position.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k + 0.008 + Math.sin(time * 2.4) * 0.006, A[2] + (B[2] - A[2]) * k + Math.sin(k * PI) * 0.1);
    d.rotation.y = Math.sin(time * 0.8) * 0.5 + k * PI * 2;
  });
  // Кубики и оловянные солдатики перед домиком.
  const toys = ['#a33038', '#3e5f86', '#c99a4e', '#4f8a45'];
  for (const [x, y, z, a, c] of [[-3.36, 0, 5.52, 0.3, 0], [-3.27, 0, 5.62, 0.9, 1], [-3.32, 0.07, 5.56, 0.6, 2], [-3.5, 0, 5.66, 1.3, 3]]) paint.box(toys[c], 0.07, 0.07, 0.07, x, y + 0.036, z, { ry: a });
  for (let i = 0; i < 4; i++) { const x = -3.3 + (i % 2) * 0.05, z = 4.3 - 0.12 * i; paint.cyl('#28405e', 0.012, 0.016, 0.05, x, 0.03, z, { seg: 6 }); paint.cyl('#a33038', 0.014, 0.014, 0.035, x, 0.07, z, { seg: 6 }); paint.sphere('#ddd0b0', 0.012, x, 0.098, z, { ws: 6, hs: 4 }); paint.cyl('#262228', 0.012, 0.012, 0.022, x, 0.115, z, { seg: 6 }); }

  // --- Граммофон в юго-восточном углу ---
  const G = { x: -3.03, z: 12.76, ry: -2.45 };
  const gram = rk.place('gramophone', G, ['disc', 'arm', 'crank']);
  rk.collider(-3.42, -2.6, 12.36, 13.2, 'gramophone');
  const notes = rk.puffs(3, 'warm', 0.16);
  let play = 99;
  rk.hotspot({
    id: 'extra-gramophone', verb: 'Завести', label: 'граммофон', point: [-3.12, 1.0, 12.62], icon: '♪', sound: 'musicBox', soundOpts: { pitch: 0.72, gain: 0.8 },
    lines: ['Игла шуршит, потом начинается вальс. Под столом кто-то постукивает каблуком в такт.', 'На этикетке: «Для Неё. Танцевать медленно». Подпись стёрлась вместе с подписавшим.', 'Пластинка заедает на одном месте. Замок делает вид, что так и задумано.'],
  }, () => {
    if (play < 9) return 'Мелодия ещё звучит. Невидимая пара просит не менять пластинку.';
    play = 0; return undefined;
  });
  rk.onUpdate((dt, time) => {
    if (play > 11) return; play += dt;
    const k = play / 10.5, on = smooth01(Math.min(play / 0.8, (10.5 - play) / 1.6));
    gram.disc.rotation.y -= on * 4.2 * dt; gram.arm.rotation.y = -0.16 * on - 0.12 * Math.min(1, k) * on;
    gram.crank.rotation.x += Math.max(0, 1 - play / 1.6) * 11 * dt;
    notes.set(k, G.x - 0.22, 1.45, G.z - 0.22, 0.7, 0.3, time, 0.5);
  });

  // --- Скамья под окнами с подушками и скрипичным футляром ---
  const bz = 12.9;
  kit.box('woodDark', 1.9, 0.06, 0.4, -7.0, 0.45, bz, { uv: [1, 0.3] });
  for (const x of [-7.82, -7.0, -6.18]) { kit.box('woodDark', 0.08, 0.42, 0.34, x, 0.21, bz, { uv: [0.1, 0.3] }); paint.box('#8a6432', 0.09, 0.03, 0.36, x, 0.415, bz); }
  kit.box('fabricRed', 0.44, 0.09, 0.34, -7.66, 0.525, bz, { uv: [0.3, 0.3] }); kit.box('fabricRed', 0.36, 0.3, 0.09, -7.7, 0.68, bz + 0.12, { uv: [0.3, 0.3], rx: 0.25, rz: 0.12 });
  paint.box('#4a2c1c', 0.62, 0.1, 0.2, -6.62, 0.53, bz - 0.02, { ry: 0.12 }); paint.box('#6b2e36', 0.6, 0.02, 0.185, -6.62, 0.59, bz - 0.02, { ry: 0.12 }); for (const s of [-1, 1]) paint.box('#c99a4e', 0.035, 0.03, 0.012, -6.62 + s * 0.18, 0.575, bz - 0.125 - s * 0.021, { ry: 0.12 });
  rk.collider(-7.97, -6.03, 12.68, 13.2, 'bench');
  rk.stub(-7.2, 0.48, bz, 0.07);
  // Опавшие лепестки, крошки, салфетка, пробки.
  for (let i = 0; i < 22; i++) { const a = rk.rng() * 6.28, r = 0.2 + rk.rng() * 0.9; paint.box(i % 3 ? '#a33038' : '#d38fd0', 0.035, 0.005, 0.024, -4.6 + Math.cos(a) * r * 0.6, 0.005, 9.9 + Math.sin(a) * r, { ry: a * 2 }); }
  for (const [x, z] of [[-10.6, 10.9], [-10.45, 11.0], [-10.75, 11.05]]) paint.cyl('#c79a6b', 0.012, 0.014, 0.04, x, 0.015, z, { rx: PI / 2, ry: x * 3, seg: 6 });
  rk.paper(-9.4, 0, 11.7, 0.6, 0.16, 0.16, '#eee9dc');
  rk.web(-11.78, 3.95, 3.47, 1, 1, 1.0); rk.web(-2.62, 3.95, 3.47, -1, 1, 0.8); rk.web(-2.62, 3.95, 13.18, -1, -1, 1.1); rk.web(-11.78, 3.95, 13.18, 1, -1, 0.9);
}

