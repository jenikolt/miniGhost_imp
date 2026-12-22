// miniGhost · js/world/props-observatory.js
// Реквизит Башни звездочёта: телескоп, модель небесных сфер, безымянная свеча, пюпитр с Книгой
// смотрителей и рабочий стол. Спальный угол, стеллажи, подвесные звёзды и мелочи — в props-tower-extra.js.
// Статика сливается в несколько мешей (PropKit), двигающиеся части — отдельные группы.
import * as THREE from 'three';
import { addCollider, clamp, damp, smooth01, createFlame, createGlow, flickerFlame } from './kit.js';
import { PropKit, smallFlame } from '../art/textures-v2.js';
import { buildTowerExtras } from './props-tower-extra.js';

const ROOM = 'observatory';
const TAU = Math.PI * 2;

export function buildObservatoryProps(mats, textures) {
  void textures;
  const group = new THREE.Group(); group.name = 'props-observatory';
  const kit = new PropKit(mats || {});
  const colliders = [], hotspots = [], flames = [];
  const block = (x0, x1, z0, z1, tag) => addCollider(colliders, x0, x1, z0, z1, 'observatory-' + tag);
  const spot = (def) => { hotspots.push({ room: ROOM, ...def }); };

  // Состояние анимаций (числа, без аллокаций в update)
  let lit = false, litK = 0, flare = 0;
  let scopeT = 99, scopeYaw = 0, scopePitch = 0;
  let orrSpeed = 0.16, orrAngle = 0.7;
  let leafT = 99, chartT = 99;

  // =========================================================================
  // 1. ТЕЛЕСКОП НА ТРЕНОГЕ (0.55, -12.6): смотрит на север и вверх
  // =========================================================================
  const TX = 0.55, TZ = -12.6, PIVOT = 1.62;
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + Math.PI / 6, c = Math.cos(a), s = Math.sin(a), bx = TX + c * 0.52, bz = TZ + s * 0.52;
    kit.rod('#mahogany', TX + c * 0.08, 1.36, TZ + s * 0.08, bx, 0.03, bz, 0.03, 6, 0.036);
    kit.rod('#brass', TX + c * 0.285, 0.74, TZ + s * 0.285, TX + c * 0.34, 0.58, TZ + s * 0.34, 0.043, 7);
    kit.rod('#brassDark', bx - c * 0.03, 0.09, bz - s * 0.03, bx + c * 0.012, 0, bz + s * 0.012, 0.04, 6, 0.036);
    kit.rod('#brass', TX, 0.5, TZ, TX + c * 0.35, 0.5, TZ + s * 0.35, 0.011, 4); // распорка
  }
  kit.cyl('#brass', 0.05, 0.05, 0.03, TX, 0.5, TZ, { seg: 10 });
  kit.lathe('#brass', [[0, 1.2], [0.05, 1.21], [0.13, 1.3], [0.15, 1.38], [0.1, 1.41], [0.06, 1.45], [0, 1.45]], TX, 0, TZ, { seg: 12 });
  kit.rod('#rope', TX, 1.2, TZ, TX, 0.86, TZ, 0.004, 4); kit.lathe('#brassDark', [[0, 0], [0.03, 0.06], [0.02, 0.1], [0, 0.11]], TX, 0.76, TZ, { seg: 8 }); // отвес
  // Вилка вращается по азимуту, труба внутри неё — по высоте.
  const yawG = kit.dyn(group, 'telescope-yaw', TX, 0, TZ, (k) => {
    k.cyl('#brassDark', 0.09, 0.09, 0.04, 0, 1.45, 0, { seg: 12 }); k.box('#brass', 0.4, 0.035, 0.09, 0, 1.475, 0);
    for (const s of [-1, 1]) { k.box('#brass', 0.03, 0.22, 0.08, s * 0.185, 1.57, 0); k.cyl('#gold', 0.05, 0.05, 0.05, s * 0.21, PIVOT, 0, { rz: Math.PI / 2, seg: 10 }); }
    k.torus('#brassDark', 0.13, 0.013, 0.245, PIVOT, 0, { ry: Math.PI / 2, tubular: 16, radial: 4 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.rod('#brassDark', 0.245, PIVOT, 0, 0.245, PIVOT + Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.007, 4); k.sphere('#mahogany', 0.018, 0.245, PIVOT + Math.cos(a) * 0.155, Math.sin(a) * 0.155, { ws: 6, hs: 4 }); }
  });
  const pitchG = kit.dyn(yawG, 'telescope-tube', 0, PIVOT, 0, (k) => { // ось трубы — локальная -Z (север)
    const tube = (key, r0, r1, z0, z1, seg = 14) => k.cyl(key, r1, r0, Math.abs(z1 - z0), 0, 0, (z0 + z1) / 2, { rx: -Math.PI / 2, seg });
    tube('#brass', 0.115, 0.125, 0.3, -0.62); tube('#clothNavy', 0.1185, 0.123, 0.16, -0.3); tube('#gold', 0.128, 0.132, 0.2, 0.14); tube('#gold', 0.132, 0.137, -0.3, -0.36);
    tube('#brass', 0.137, 0.158, -0.62, -0.78); tube('#gold', 0.17, 0.17, -0.78, -0.86, 16); tube('#brassDark', 0.095, 0.115, 0.42, 0.3);
    tube('#gold', 0.082, 0.082, 0.48, 0.42); tube('#brass', 0.062, 0.062, 0.74, 0.48, 12); tube('#gold', 0.07, 0.07, 0.66, 0.62, 12);
    tube('#brassDark', 0.045, 0.045, 0.84, 0.74, 10); tube('#ebony', 0.062, 0.048, 0.89, 0.84, 12);
    k.cyl('#glassBlue', 0.148, 0.148, 0.01, 0, 0, -0.862, { rx: -Math.PI / 2, seg: 14 });
    // Искатель, противовес, винт фокуса, лунная гравировка
    k.cyl('#brass', 0.026, 0.026, 0.52, 0.02, 0.19, 0.12, { rx: -Math.PI / 2, seg: 8 }); k.cyl('#gold', 0.036, 0.036, 0.05, 0.02, 0.19, -0.14, { rx: -Math.PI / 2, seg: 8 }); k.cyl('#ebony', 0.032, 0.03, 0.05, 0.02, 0.19, 0.4, { rx: -Math.PI / 2, seg: 8 });
    for (const z of [-0.05, 0.27]) k.box('#brassDark', 0.02, 0.09, 0.03, 0.02, 0.14, z);
    for (const s of [-1, 1]) k.cyl('#gold', 0.03, 0.03, 0.03, s * 0.085, -0.02, 0.56, { rz: Math.PI / 2, seg: 8 }); k.rod('#brassDark', -0.085, -0.02, 0.56, 0.085, -0.02, 0.56, 0.01, 5);
    k.star('#gold', 0.05, 0.006, -0.122, 0.02, 0, { ry: -Math.PI / 2 });
  });
  const PITCH0 = 0.42; pitchG.rotation.x = PITCH0;
  // Ступенька для невысоких астрономов и забытые заметки
  kit.box('#walnut', 0.5, 0.05, 0.3, 0.62, 0.2, -11.62); for (const s of [-1, 1]) kit.box('#walnut', 0.04, 0.175, 0.26, 0.62 + s * 0.2, 0.0875, -11.62);
  kit.box('#paper', 0.15, 0.008, 0.2, 0.74, 0.229, -11.6, { ry: 0.4 }); kit.rod('#ebony', 0.68, 0.24, -11.62, 0.79, 0.24, -11.54, 0.006, 4);
  block(0.05, 1.05, -13.1, -12.1, 'telescope'); block(0.38, 0.88, -11.77, -11.47, 'step');
  spot({ id: 'observatory-telescope', verb: 'Посмотреть', label: 'в телескоп', point: [0.55, 1.36, -11.86], sound: 'telescopeTurn',
    lines: [
      'Луна так близко, что хочется вытереть с неё пыль.',
      'Одна звезда мигает не в такт. Кажется, она вас тоже разглядывает.',
      'На краю неба — тонкая светлая полоска. Телескоп поспешно отворачивается: рано.',
      'В окуляре кот. Просто очень большой, очень звёздный кот.',
    ], onUse: () => { api.lookTelescope(); } });
  // Падающая звезда за окном — награда терпеливому наблюдателю
  const comet = kit.dyn(group, 'shooting-star', 0, 6, -30, (k) => { k.sphere('*starHot', 0.16, 0, 0, 0, { ws: 6, hs: 4 }); k.cone('*starBlue', 0.11, 3.4, 1.7, 0, 0, { rz: -Math.PI / 2, seg: 5 }); });
  comet.rotation.z = 0.42; comet.visible = false;

  // =========================================================================
  // 2. МОДЕЛЬ НЕБЕСНЫХ СФЕР (0.9, -7.6)
  // =========================================================================
  const OX = 0.9, OZ = -7.6, OY = 1.62;
  kit.cyl('#walnut', 0.44, 0.48, 0.09, OX, 0.045, OZ, { seg: 12 }); kit.cyl('#mahogany', 0.37, 0.41, 0.06, OX, 0.12, OZ, { seg: 12 }); kit.cyl('#brass', 0.385, 0.385, 0.014, OX, 0.155, OZ, { seg: 12 });
  kit.lathe('#mahogany', [[0.24, 0.16], [0.13, 0.24], [0.075, 0.42], [0.1, 0.55], [0.13, 0.62], [0.07, 0.7], [0.06, 0.84], [0.15, 0.93], [0.17, 0.97]], OX, 0, OZ, { seg: 12 });
  kit.torus('#brass', 0.125, 0.018, OX, 0.62, OZ, { rx: Math.PI / 2, tubular: 14 }); kit.torus('#brass', 0.08, 0.014, OX, 0.42, OZ, { rx: Math.PI / 2, tubular: 12 });
  for (let i = 0; i < 4; i++) { // львиные лапы и дуги-держатели внешнего кольца
    const a = i / 4 * TAU + 0.785, c = Math.cos(a), s = Math.sin(a); kit.sphere('#brass', 0.055, OX + c * 0.43, 0.035, OZ + s * 0.43, { ws: 7, hs: 5, sy: 0.7 });
    let px = 0.1, py = 0.72; for (let j = 1; j <= 5; j++) { const t = j / 5, r = 0.1 + Math.sin(t * 1.5) * 0.65, y = 0.72 + (1 - Math.cos(t * 1.57)) * 0.9; kit.rod('#brass', OX + c * px, py, OZ + s * px, OX + c * r, y, OZ + s * r, 0.015, 5); px = r; py = y; }
  }
  // Шестерни под столиком
  kit.cyl('#brassDark', 0.2, 0.2, 0.025, OX, 0.985, OZ, { seg: 16 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; kit.box('#gold', 0.03, 0.025, 0.022, OX + Math.cos(a) * 0.205, 0.985, OZ + Math.sin(a) * 0.205, { ry: -a }); }
  kit.cyl('#copper', 0.1, 0.1, 0.03, OX - 0.21, 1.015, OZ + 0.17, { seg: 10 }); kit.rod('#brassDark', OX - 0.21, 1.03, OZ + 0.17, OX - 0.21, 1.1, OZ + 0.17, 0.01); kit.sphere('#mahogany', 0.03, OX - 0.21, 1.12, OZ + 0.17, { ws: 7, hs: 5 });
  kit.rod('#brass', OX, 1.0, OZ, OX, OY - 0.12, OZ, 0.022, 8);
  kit.torus('#gold', 0.75, 0.017, OX, OY, OZ, { rx: Math.PI / 2, tubular: 36, radial: 5 }); // горизонт
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; kit.box(i % 6 ? '#brassDark' : '#waxRed', 0.05, 0.012, 0.01, OX + Math.cos(a) * 0.75, OY + 0.018, OZ + Math.sin(a) * 0.75, { ry: -a }); }
  // Солнце с лучами
  const sun = kit.dyn(group, 'orrery-sun', OX, OY, OZ, (k) => {
    k.sphere('*star', 0.12, 0, 0, 0, { ws: 12, hs: 8 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; k.cone('*flameO', 0.022, i & 1 ? 0.07 : 0.11, Math.cos(a) * (i & 1 ? 0.15 : 0.165), Math.sin(a) * (i & 1 ? 0.15 : 0.165), 0, { rz: a - Math.PI / 2, seg: 4 }); }
  });
  const sunGlow = createGlow(kit.mats, OX, OY, OZ, 1.15, 0.42, 'warm'); group.add(sunGlow);
  const PLANETS = [['plSand', 0.23, 0.034, 1.9], ['plJade', 0.32, 0.048, 1.32], ['plBlue', 0.42, 0.055, 1.0], ['plRed', 0.52, 0.044, 0.66], ['plViolet', 0.63, 0.078, 0.36]];
  const planets = PLANETS.map(([key, r, size, speed], i) => {
    const g = kit.dyn(group, 'planet', OX, 0, OZ, (k) => {
      const y = 1.1 + i * 0.045; k.cyl('#brass', 0.034, 0.034, 0.024, 0, y, 0, { seg: 8 }); k.rod('#brass', 0, y, 0, r, y, 0, 0.009, 4); k.sphere('#gold', 0.018, -0.07, y, 0, { ws: 6, hs: 4 });
      k.rod('#brass', r, y, 0, r, OY - size * 0.8, 0, 0.007, 4); k.sphere('#' + key, size, r, OY, 0, { ws: 10, hs: 8, rz: 0.3 });
      if (i === 4) k.addGeo('#plSand', new THREE.RingGeometry(0.1, 0.15, 18), { x: r, y: OY, rx: -Math.PI / 2 + 0.36 }), k.addGeo('#plSand', new THREE.RingGeometry(0.1, 0.15, 18), { x: r, y: OY - 0.003, rx: Math.PI / 2 + 0.36 });
      if (i === 2) { k.sphere('#moon', 0.017, r + 0.085, OY + 0.03, 0.03, { ws: 6, hs: 5 }); k.rod('#steel', r, OY, 0, r + 0.085, OY + 0.03, 0.03, 0.003, 3); }
    });
    g.userData.speed = speed; g.userData.phase = i * 2.3 + 0.6; return g;
  });
  const rings = [0.71, 0.67].map((r, i) => kit.dyn(group, 'orrery-ring', OX, OY, OZ, (k) => {
    k.torus(i ? '#copper' : '#brass', r, 0.013, 0, 0, 0, { tubular: 34, radial: 5 });
    if (!i) for (const s of [-1, 1]) { k.sphere('#gold', 0.03, 0, s * r, 0, { ws: 8, hs: 5 }); }
    else { k.star('#gold', 0.055, 0.012, r, 0, 0); k.torus('#brassDark', r - 0.02, 0.007, 0, 0, 0, { rx: 1.15, tubular: 28, radial: 4 }); }
  }));
  block(0.16, 1.64, -8.34, -6.86, 'orrery'); // с запасом: кольца не лезут в камеру
  spot({ id: 'observatory-orrery', verb: 'Запустить', label: 'модель небесных сфер', point: [0.62, 1.42, -7.6], sound: 'orreryTurn',
    lines: [
      'Планеты вздрагивают и бегут по кругу. Солнце делает вид, что так и задумано.',
      'Фиолетовая планета скрипит. В описи она значится как «Та, что опаздывает».',
      'На миг все планеты выстраиваются в ряд. Где-то внизу кот чихает.',
      'Если крутить обратно, вчера не наступит. Мартин проверял.',
    ], onUse: () => { api.spinOrrery(); } });

  // =========================================================================
  // 3. БЕЗЫМЯННАЯ СВЕЧА: каменный постамент у окна, линия меридиана ведёт к нему
  // =========================================================================
  const CX = 0, CZ = -13.9;
  kit.box('stone', 0.62, 0.12, 0.5, CX, 0.06, CZ, { uv: [0.31, 0.06] }); kit.box('stoneLight', 0.54, 0.05, 0.44, CX, 0.145, CZ, { uv: [0.27, 0.1] });
  kit.box('stone', 0.4, 0.68, 0.34, CX, 0.51, CZ, { uv: [0.25, 0.4] }); for (const s of [-1, 1]) kit.cyl('stoneLight', 0.035, 0.035, 0.68, CX + s * 0.2, 0.51, CZ + 0.17, { seg: 7, uv: [0.1, 0.4] });
  kit.box('stoneLight', 0.52, 0.06, 0.44, CX, 0.88, CZ, { uv: [0.27, 0.1] }); kit.box('stone', 0.58, 0.06, 0.48, CX, 0.94, CZ, { uv: [0.3, 0.1] });
  kit.star('#gold', 0.085, 0.02, CX, 0.68, CZ + 0.18, { points: 6, inner: 0.4 }); kit.cyl('#clothNavy', 0.17, 0.17, 0.008, CX, 0.976, CZ, { seg: 12 });
  kit.box('#brassDark', 0.36, 0.115, 0.012, CX, 0.42, CZ + 0.177);
  const plateOff = kit.dyn(group, 'plate-blank', CX, 0.42, CZ + 0.189, (k) => k.plane('@plateBlank', 0.34, 0.092, 0, 0, 0));
  const plateOn = kit.dyn(group, 'plate-name', CX, 0.42, CZ + 0.189, (k) => k.plane('@plateName', 0.34, 0.092, 0, 0, 0)); plateOn.visible = false;
  kit.lathe('#brass', [[0, 0], [0.115, 0], [0.12, 0.015], [0.05, 0.03], [0.028, 0.05], [0.04, 0.075], [0.028, 0.095], [0.075, 0.115], [0.08, 0.13], [0, 0.13]], CX, 0.98, CZ, { seg: 12 });
  kit.torus('#brass', 0.035, 0.009, CX + 0.12, 1.03, CZ, { tubular: 9, radial: 4 });
  kit.lathe('#waxWhite', [[0, 0], [0.044, 0], [0.04, 0.03], [0.034, 0.17], [0.03, 0.18], [0, 0.172]], CX, 1.11, CZ, { seg: 9 });
  kit.sphere('#waxWhite', 0.013, CX + 0.032, 1.2, CZ + 0.016, { ws: 5, hs: 4, sy: 2.4 }); kit.sphere('#waxWhite', 0.011, CX - 0.03, 1.22, CZ + 0.02, { ws: 5, hs: 4, sy: 1.8 }); kit.cyl('#black', 0.004, 0.004, 0.03, CX, 1.296, CZ, { seg: 4 });
  const candle = createFlame(kit.mats, CX, 1.3, CZ, 1.1), candleGlow = createGlow(kit.mats, CX, 1.4, CZ, 1.5, 0.5, 'warm');
  candle.visible = candleGlow.visible = false; group.add(candle, candleGlow);
  // Пять огарков на подоконнике — по одному за каждую комнату
  ['waxGold', 'waxRed', 'waxWhite', 'waxBlue', 'waxGreen'].forEach((w, i) => {
    const x = (i - 2) * 0.42 + (i === 2 ? 0.0 : 0), h = 0.06 + ((i * 7) % 5) * 0.018, z = -14.46;
    kit.cyl('#brassDark', 0.05, 0.055, 0.012, x, 1.057, z, { seg: 9 }); kit.cyl('#' + w, 0.026, 0.032, h, x, 1.063 + h / 2, z, { seg: 8 }); kit.cyl('#black', 0.003, 0.003, 0.02, x, 1.07 + h, z, { seg: 4 });
  });
  // Линия меридиана: латунь в полу, засечки часов
  kit.box('#brass', 0.035, 0.012, 5.0, 0, 0.006, -11.1); for (let i = 0; i < 10; i++) { const z = -8.85 - i * 0.5, w = i % 2 ? 0.16 : 0.28; kit.box('#brassDark', w, 0.01, 0.022, 0, 0.0052, z); if (!(i % 2)) for (const s of [-1, 1]) kit.crystal('#brass', 0.03, 0.02, s * 0.19, 0.006, z); }
  kit.star('#gold', 0.17, 0.014, 0, 0.007, -13.32, { rx: -Math.PI / 2, points: 8, inner: 0.4 });
  block(-0.32, 0.32, -14.16, -13.62, 'candle');
  spot({ id: 'observatory-candle', verb: 'Зажечь', label: 'безымянную свечу', point: [CX, 1.15, CZ],
    lines: ['Табличка под свечой пуста. Металл тёплый, будто имя стёрли минуту назад.', 'Фитиль ждёт. Он умеет.', 'Шестая свеча. В уставе о ней — ни слова.'] });

  // =========================================================================
  // 4. ПЮПИТР С КНИГОЙ СМОТРИТЕЛЕЙ (1.55, -9.6), лицом на запад
  // =========================================================================
  const lectern = { x: 1.6, z: -9.6 };
  let bookLeaf = null;
  kit.at(lectern.x, 0, lectern.z, -Math.PI / 2, (k) => { // локальная +Z смотрит на читателя
    k.box('#walnut', 0.52, 0.07, 0.44, 0, 0.035, 0); k.box('#mahogany', 0.42, 0.05, 0.34, 0, 0.095, 0);
    k.lathe('#mahogany', [[0.12, 0.12], [0.06, 0.2], [0.05, 0.5], [0.085, 0.58], [0.05, 0.66], [0.06, 0.92], [0.1, 0.98]], 0, 0, 0, { seg: 10 });
    for (const s of [-1, 1]) k.beam('#mahogany', s * 0.02, 0.78, 0, s * 0.22, 0.98, -0.02, 0.035);
    k.at(0, 1.06, 0, 0, (q) => {
      q.box('#walnut', 0.72, 0.035, 0.52, 0, 0, 0); q.box('#mahogany', 0.76, 0.05, 0.03, 0, 0.018, 0.26); for (const s of [-1, 1]) { q.box('#mahogany', 0.025, 0.05, 0.52, s * 0.37, 0.005, 0); q.star('#gold', 0.03, 0.008, s * 0.33, 0.03, 0.277); }
      q.box('#leatherRed', 0.62, 0.02, 0.42, 0, 0.0285, 0.02); for (const s of [-1, 1]) q.box('#paper', 0.285, 0.035, 0.39, s * 0.146, 0.056, 0.02, { rz: s * 0.03 });
      q.at(0, 0.081, 0.02, 0, (p) => { p.plane('@keeperBook', 0.575, 0.385, 0, 0, 0); }, -Math.PI / 2); q.box('#clothRed', 0.02, 0.004, 0.42, 0.05, 0.083, 0.06, { ry: 0.05 });
      for (const [x, z] of [[-0.3, -0.18], [0.3, -0.18], [-0.3, 0.22], [0.3, 0.22]]) q.box('#gold', 0.04, 0.024, 0.04, x, 0.029, z);
    }, 0.42);
    k.box('#walnut', 0.34, 0.02, 0.26, 0, 0.34, 0); [['bookBlue', 0.24], ['bookBone', 0.22], ['bookViolet', 0.2]].forEach(([b, w], i) => k.box('#' + b, w, 0.045, 0.17, 0.01 * i, 0.373 + i * 0.046, 0, { ry: i * 0.3 - 0.2 }));
    // Подсвечник на кронштейне
    k.rod('#brassDark', 0.36, 1.1, -0.12, 0.47, 1.2, -0.14, 0.01); k.cyl('#brass', 0.05, 0.035, 0.02, 0.47, 1.21, -0.14, { seg: 9 }); k.cyl('#waxWhite', 0.022, 0.026, 0.1, 0.47, 1.27, -0.14, { seg: 7 });
  });
  flames.push({ ...smallFlame(kit, group, 1.74, 1.32, -9.13, 0.85, 0.75, 0.42), phase: 1.4 });
  { // переворачивающийся лист: стоит в локальной системе доски
    const pivot = new THREE.Group(); pivot.position.set(lectern.x, 1.06, lectern.z); pivot.rotation.order = 'YXZ'; pivot.rotation.set(0.42, -Math.PI / 2, 0); group.add(pivot);
    bookLeaf = kit.dyn(pivot, 'book-leaf', 0, 0.086, 0.02, (k) => { k.box('#paper', 0.27, 0.003, 0.37, 0.136, 0, 0); }); bookLeaf.visible = false;
  }
  block(1.34, 1.9, -9.9, -9.3, 'lectern');
  spot({ id: 'observatory-book', verb: 'Прочитать', label: 'Книгу смотрителей', point: [1.5, 1.16, -9.6], sound: 'pageTurn',
    lines: [
      'Двадцать семь имён, двадцать семь почерков. Последняя строка размыта — чернила плакали.',
      '«Смена принята. Кот накормлен. Призраки пересчитаны: на одного больше».',
      '«Если забуду своё имя, спросите у замка. Он помнит всех, кто гасил за собой свет».',
      'Следующая строка пуста. Рядом лежит перо, повёрнутое к вам.',
    ], onUse: () => { api.openBook(); } });

  // =========================================================================
  // 5. СТОЛ ЗВЕЗДОЧЁТА у западной стены (z -8.7…-7.1): карты, секстант, часы, астролябия
  // =========================================================================
  const DX = -1.9, DZ = -7.9, DY = 0.84;
  kit.box('woodDark', 0.72, 0.05, 1.62, DX, DY - 0.025, DZ, { uv: [0.36, 0.8] }); kit.box('#mahogany', 0.76, 0.022, 1.66, DX, DY - 0.061, DZ);
  for (const sz of [-1, 1]) { // тумбы с ящиками
    kit.box('woodDark', 0.6, 0.66, 0.42, DX - 0.02, 0.43, DZ + sz * 0.56, { uv: [0.3, 0.33] }); kit.box('#mahogany', 0.64, 0.1, 0.46, DX - 0.02, 0.05, DZ + sz * 0.56);
    for (let i = 0; i < 3; i++) { kit.box('#walnut', 0.02, 0.17, 0.35, DX + 0.29, 0.22 + i * 0.205, DZ + sz * 0.56); kit.torus('#brass', 0.024, 0.006, DX + 0.312, 0.215 + i * 0.205, DZ + sz * 0.56, { ry: Math.PI / 2, tubular: 8, radial: 4 }); }
  }
  kit.box('#paper', 0.012, 0.09, 0.13, DX + 0.31, 0.7, DZ + 0.5, { rz: -0.5 }); // бумага торчит из ящика
  // Большая карта с маршрутом кометы свисает с края
  kit.plane('@starChart', 0.78, 0.52, DX + 0.05, DY + 0.006, DZ + 0.02, { rx: -Math.PI / 2, rz: Math.PI / 2 + 0.05 });
  kit.plane('@mapParch', 0.42, 0.3, DX - 0.1, DY + 0.012, DZ + 0.5, { rx: -Math.PI / 2, rz: Math.PI / 2 - 0.35 }); kit.cyl('#paper', 0.02, 0.02, 0.5, DX - 0.24, DY + 0.026, DZ + 0.02, { rx: Math.PI / 2, seg: 7 });
  const compass = kit.dyn(group, 'compass', DX + 0.06, DY + 0.01, DZ - 0.02, (k) => { // циркуль шагает по карте
    for (const s of [-1, 1]) { k.rod('#brass', 0, 0.21, 0, s * 0.055, 0.05, 0, 0.007, 4); k.rod('#steel', s * 0.055, 0.05, 0, s * 0.07, 0, 0, 0.004, 4); } k.sphere('#gold', 0.017, 0, 0.215, 0, { ws: 6, hs: 5 }); k.torus('#brassDark', 0.04, 0.004, 0, 0.09, 0, { tubular: 10, radial: 3, arc: Math.PI });
  });
  // Астролябия на подставке
  kit.at(DX - 0.12, DY, DZ - 0.42, 0.9, (k) => {
    k.box('#ebony', 0.17, 0.02, 0.1, 0, 0.01, 0); k.beam('#ebony', 0, 0.02, -0.03, 0, 0.2, -0.02, 0.02);
    k.at(0, 0.15, 0, 0, (q) => { q.cyl('#brass', 0.115, 0.115, 0.012, 0, 0, 0, { rx: Math.PI / 2, seg: 20 }); q.torus('#gold', 0.115, 0.009, 0, 0, 0.004, { tubular: 20, radial: 4 }); q.cyl('#clothNavy', 0.085, 0.085, 0.006, 0, 0, 0.008, { rx: Math.PI / 2, seg: 16 }); q.torus('#gold', 0.05, 0.005, 0.015, 0.012, 0.013, { tubular: 14, radial: 3 }); q.box('#gold', 0.2, 0.012, 0.005, 0, 0, 0.017, { rz: 0.7 }); q.torus('#gold', 0.02, 0.005, 0, 0.138, 0, { tubular: 8, radial: 3 }); }, -0.18);
  });
  // Секстант: сектор, трубка, зеркальце
  kit.at(DX + 0.2, DY + 0.012, DZ - 0.6, 0.5, (k) => {
    k.torus('#brass', 0.14, 0.009, 0, 0.012, 0, { rx: Math.PI / 2, arc: 1.3, rz: 0, tubular: 10, radial: 4 }); for (const a of [0, 0.65, 1.3]) k.rod('#brass', 0, 0.012, 0, Math.cos(a) * 0.14, 0.012, Math.sin(a) * 0.14, 0.007, 4);
    k.rod('#gold', -0.02, 0.035, 0.06, 0.09, 0.035, 0.03, 0.015, 7, 0.019); k.box('#glassClear', 0.004, 0.035, 0.03, 0.01, 0.03, 0.005); k.box('#ebony', 0.03, 0.02, 0.07, 0.05, 0.0, 0.09);
  });
  // Песочные часы: песок застыл на полпути
  kit.at(DX - 0.2, DY, DZ + 0.12, 0, (k) => {
    for (const y of [0.008, 0.232]) k.cyl('#ebony', 0.062, 0.062, 0.016, 0, y, 0, { seg: 10 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.rod('#brass', Math.cos(a) * 0.052, 0.016, Math.sin(a) * 0.052, Math.cos(a) * 0.052, 0.225, Math.sin(a) * 0.052, 0.005, 4); }
    k.lathe('%glassClear', [[0.036, 0.018], [0.04, 0.06], [0.007, 0.12], [0.04, 0.18], [0.036, 0.222]], 0, 0, 0, { seg: 10 }); k.cone('#sand', 0.036, 0.045, 0, 0.04, 0, { seg: 9 }); k.cone('#sand', 0.028, 0.04, 0, 0.15, 0, { seg: 9, rx: Math.PI });
  });
  // Лампа с рефлектором, чернильница с пером, линза, череп-пресс-папье совы, огрызок яблока
  kit.lathe('#brass', [[0, 0], [0.075, 0], [0.07, 0.02], [0.02, 0.04], [0.02, 0.13], [0.055, 0.15], [0.055, 0.2], [0.03, 0.21]], DX - 0.17, DY, DZ - 0.7, { seg: 10 }); kit.lathe('%glassClear', [[0.034, 0.21], [0.05, 0.26], [0.028, 0.35]], DX - 0.17, DY, DZ - 0.7, { seg: 9 });
  flames.push({ ...smallFlame(kit, group, DX - 0.17, DY + 0.21, DZ - 0.7, 0.8, 0.8, 0.45), phase: 4.1 });
  kit.cyl('#glassBlue', 0.028, 0.036, 0.05, DX + 0.22, DY + 0.025, DZ + 0.36, { seg: 8 }); kit.rod('#bone', DX + 0.22, DY + 0.05, DZ + 0.36, DX + 0.16, DY + 0.24, DZ + 0.45, 0.004, 4); kit.box('#bone', 0.005, 0.13, 0.035, DX + 0.172, DY + 0.2, DZ + 0.433, { rx: 0.42, rz: 0.25 });
  kit.torus('#brass', 0.05, 0.008, DX + 0.24, DY + 0.016, DZ + 0.14, { rx: Math.PI / 2, tubular: 12, radial: 4 }); kit.rod('#ebony', DX + 0.27, DY + 0.016, DZ + 0.18, DX + 0.32, DY + 0.016, DZ + 0.27, 0.009, 5);
  [['bookViolet', 0.26, 0.045], ['bookGreen', 0.23, 0.04], ['bookBlack', 0.2, 0.05], ['bookOchre', 0.17, 0.035]].reduce((y, [b, w, h], i) => { kit.box('#' + b, w, h, w * 0.72, DX - 0.14, y + h / 2, DZ + 0.66, { ry: [0.1, -0.2, 0.25, -0.05][i] }); return y + h; }, DY);
  kit.sphere('#bone', 0.045, DX - 0.14, DY + 0.215, DZ + 0.66, { ws: 8, hs: 6, sx: 1.15 }); for (const s of [-1, 1]) kit.sphere('#black', 0.013, DX - 0.1, DY + 0.222, DZ + 0.66 + s * 0.017, { ws: 5, hs: 4 }); kit.cone('#paperOld', 0.012, 0.03, DX - 0.082, DY + 0.205, DZ + 0.66, { rz: -Math.PI / 2, seg: 5 });
  block(-2.26, -1.53, -8.73, -7.07, 'desk');
  spot({ id: 'observatory-chart', verb: 'Изучить', label: 'карту неба', point: [-1.78, 0.95, -7.88], sound: 'pageTurn',
    lines: [
      'Красным обведена комета. Подпись: «Вернётся, когда её позовут по имени».',
      'Циркуль сам отмеряет шаг от замка до рассвета. Получается совсем недалеко.',
      'На полях расчёт: пять свечей плюс одна. Ответ подчёркнут трижды.',
      'Созвездие в углу подписано «Уголёк». Кот, конечно, об этом знает.',
    ], onUse: () => { api.walkCompass(); } });

  // Табурет у стола и чашка чая — в extras вместе с остальным убранством.
  const extras = buildTowerExtras({ kit, group, colliders, hotspots, flames, block, spot });

  // =========================================================================
  // 6. API И АНИМАЦИЯ
  // =========================================================================
  const api = {
    ...extras.api,
    setCandleLit(v) { v = !!v; if (v && !lit) flare = 1; lit = v; candle.visible = candleGlow.visible = v; plateOn.visible = v; plateOff.visible = !v; },
    lookTelescope() { scopeT = 0; },
    spinOrrery() { orrSpeed = Math.min(orrSpeed + 2.6, 4.2); },
    openBook() { leafT = 0; },
    walkCompass() { chartT = 0; },
  };

  const stats = kit.flush(group);
  group.userData.stats = { draws: stats.draws };

  function update(dt, time) {
    dt = Math.min(dt, 0.1);
    // Телескоп: плавный поиск цели, затем возврат в покой
    scopeT += dt;
    const active = scopeT < 6.5;
    scopeYaw = damp(scopeYaw, active ? Math.sin(scopeT * 1.05) * 0.34 : 0.05, 2.2, dt);
    scopePitch = damp(scopePitch, active ? 0.1 + Math.sin(scopeT * 0.8 + 0.5) * 0.12 : Math.sin(time * 0.13) * 0.012, 2.0, dt);
    yawG.rotation.y = scopeYaw; pitchG.rotation.x = PITCH0 + scopePitch;
    comet.visible = scopeT > 1.4 && scopeT < 3.0;
    if (comet.visible) { const t = (scopeT - 1.4) / 1.6; comet.position.x = 9 - t * 20; comet.position.y = 12.5 - t * 9; }
    // Сферы: крутятся всегда, но чуть-чуть
    orrSpeed = damp(orrSpeed, 0.16, 0.45, dt); orrAngle += orrSpeed * dt;
    for (let i = 0; i < planets.length; i++) planets[i].rotation.y = orrAngle * planets[i].userData.speed + planets[i].userData.phase;
    rings[0].rotation.y = orrAngle * 0.4; rings[1].rotation.set(0.45, -orrAngle * 0.3 + 1.1, 0.3);
    sun.rotation.y = -orrAngle * 0.5; sunGlow.material.opacity = 0.34 + 0.05 * Math.sin(time * 1.9) + clamp(orrSpeed - 0.16, 0, 3) * 0.09;
    // Страница книги
    leafT += dt; bookLeaf.visible = leafT < 1.0; if (bookLeaf.visible) bookLeaf.rotation.z = smooth01(leafT / 0.95) * Math.PI;
    // Циркуль делает четыре шага и возвращается
    chartT += dt; const ct = chartT < 3.2 ? chartT / 0.4 : 0, st = Math.floor(ct), fr = ct - st;
    compass.rotation.y = 0.5 + (st + smooth01(fr)) * Math.PI * (st & 1 ? -0.25 : 0.25); compass.position.y = DY + 0.01 + Math.sin(fr * Math.PI) * 0.025; compass.rotation.z = Math.sin(fr * Math.PI) * 0.12;
    // Свеча имени
    litK = damp(litK, lit ? 1 : 0, 2.5, dt); flare = damp(flare, 0, 1.4, dt);
    if (lit) { flickerFlame(candle, candleGlow, time, 1, 0.7, true); candle.scale.multiplyScalar(1 + flare * 0.8); candleGlow.material.opacity = (0.4 + 0.06 * Math.sin(time * 7.1)) * litK + flare * 0.4; }
    for (let i = 0; i < flames.length; i++) flickerFlame(flames[i].flame, flames[i].glow, time, 0.8, flames[i].phase, true);
    extras.update(dt, time);
  }
  update(0, 0);
  return { group, colliders, hotspots, api, update };
}
