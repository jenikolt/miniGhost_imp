// miniGhost · js/world/props-cellar.js
// Реквизит Винного погреба: бочки на козлах, стеллаж с сотнями бутылок, стол для дегустации,
// доска со ста ключами, большой чан с краном, подставка под солонку. Пресс, ниша с черепом,
// детский уголок, решётка, капель, цепи и мелочи — в props-cellar-extra.js.
// Оболочку (стены, четыре подпружные арки на z 3.72 / 6.55 / 9.35 / 12.4) строит castle-v2.js:
// всё высокое стоит в пролётах между арками.
import * as THREE from 'three';
import { addCollider, clamp, makeRng, smooth01, flickerFlame } from './kit.js';
import { PropKit, smallFlame } from '../art/textures-v2.js';
import { buildCellarExtras } from './props-cellar-extra.js';

const ROOM = 'cellar';
const TAU = Math.PI * 2;
export const WEST = -2.26, EAST = 2.26, NORTH = 3.49, SOUTH = 13.2; // внутренние грани облицовки
export const SALT_STAND = { x: -1.75, y: 0.96, z: 6.2 };            // куда lead ставит солонку

// Бочка вдоль локальной оси X, центр в начале координат. face — картинка переднего (+X) днища.
export function barrel(k, len, r, face = 'barrelEnd', wood = 'wood') {
  const R = (t) => r * (0.85 + 0.15 * Math.sin(Math.PI * t)), pts = [];
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector2(R(i / 6), (i / 6 - 0.5) * len));
  const g = new THREE.LatheGeometry(pts, 14), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len * 0.5, uv.getX(i) * 4); // клёпки идут вдоль
  k.addGeo(wood, g, { rz: -Math.PI / 2 });
  for (const t of [0.07, 0.27, 0.73, 0.93]) k.cyl('#iron', R(t + 0.025) + 0.005, R(t - 0.025) + 0.005, len * 0.055, (t - 0.5) * len, 0, 0, { rz: -Math.PI / 2, seg: 14, open: true });
  for (const s of [-1, 1]) k.addGeo('@' + (s > 0 ? face : 'barrelEnd'), new THREE.CircleGeometry(R(0) - 0.004, 14), { x: s * (len / 2 - 0.012), ry: s * Math.PI / 2 });
}

const GLASS = ['glassGreen', 'glassGreen', 'glassBrown', 'glassDark', 'glassDark', 'glassBlue', 'glassRose', 'glassDust', 'glassDust'];
const WAX = ['waxRed', 'waxRed', 'waxGold', 'waxBlack', 'waxGreen', 'waxBlue', 'cork', 'glassDust'];

// Стоящая бутылка: корпус, плечи, горлышко, сургуч.
export function bottle(k, x, y, z, glass = 'glassGreen', wax = 'waxRed', s = 1, label = null, ry = 0) {
  k.at(x, y, z, ry, (q) => {
    q.lathe('#' + glass, [[0.036, 0], [0.04, 0.01], [0.04, 0.15], [0.034, 0.18], [0.015, 0.215], [0.014, 0.27]].map(([a, b]) => [a * s, b * s]), 0, 0, 0, { seg: 8 });
    q.cyl('#' + wax, 0.017 * s, 0.018 * s, 0.05 * s, 0, 0.268 * s, 0, { seg: 7 });
    if (label) q.plane('@' + label, 0.062 * s, 0.056 * s, 0, 0.085 * s, 0.0415 * s);
  });
}

export function buildCellarProps(mats, textures) {
  void textures;
  const group = new THREE.Group(); group.name = 'props-cellar';
  const kit = new PropKit(mats || {});
  const colliders = [], hotspots = [], flames = [];
  const rng = makeRng(0xce11a5);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const block = (x0, x1, z0, z1, tag) => addCollider(colliders, x0, x1, z0, z1, 'cellar-' + tag);
  const spot = (def) => { hotspots.push({ room: ROOM, ...def }); };
  const flame = (x, y, z, s, glow, op) => { const f = { ...smallFlame(kit, group, x, y, z, s, glow, op), phase: flames.length * 1.9 + 0.4 }; flames.push(f); return f; };
  const candleStub = (x, y, z, h, r = 0.026, wax = 'waxWhite') => { // огарок с потёками
    kit.cyl('#' + wax, r, r * 1.15, h, x, y + h / 2, z, { seg: 8 }); kit.cyl('#' + wax, r * 1.7, r * 2, 0.008, x + 0.004, y + 0.004, z, { seg: 8 });
    for (let i = 0; i < 3; i++) { const a = rng() * TAU, l = h * (0.3 + rng() * 0.5); kit.sphere('#' + wax, r * 0.32, x + Math.cos(a) * r, y + h - l / 2, z + Math.sin(a) * r, { ws: 5, hs: 4, sy: l / r / 0.7 }); }
    kit.cyl('#black', 0.003, 0.003, 0.018, x, y + h + 0.008, z, { seg: 4 });
  };

  let knockT = 99, rackT = 99, keysT = 99, tableT = 99;

  // =========================================================================
  // 1. БОЧКИ НА КОЗЛАХ (северо-запад, z 3.95…5.4)
  // =========================================================================
  {
    const x = -1.81, r = 0.35, y = 0.52;
    for (const dx of [-0.26, 0.26]) { kit.box('woodDark', 0.1, 0.11, 1.5, x + dx, 0.13, 4.68, { uv: [0.7, 0.06] }); for (const z of [4.02, 5.34]) kit.box('woodDark', 0.13, 0.08, 0.13, x + dx, 0.04, z); }
    for (const z of [4.32, 5.04]) for (const dx of [-0.26, 0.26]) for (const s of [-1, 1]) kit.box('#walnut', 0.09, 0.09, 0.12, x + dx, 0.225, z + s * 0.215, { rx: -s * 0.55 }); // клинья
    kit.at(x, y, 4.32, 0, (k) => barrel(k, 0.86, r, 'barrelMark'), 0.08); kit.at(x, y, 5.04, 0, (k) => barrel(k, 0.86, r, 'barrelEnd'), -0.2); kit.at(x + 0.03, y + 0.6, 4.68, 0, (k) => barrel(k, 0.82, r, 'barrelMoon'), 0.12);
    for (const [z, yy] of [[4.32, y - 0.21], [5.04, y - 0.21]]) { kit.cyl('#oak', 0.02, 0.026, 0.1, -1.345, yy, z, { rz: Math.PI / 2, seg: 7 }); kit.box('#oak', 0.016, 0.065, 0.02, -1.33, yy + 0.045, z); kit.rod('#oak', -1.31, yy, z, -1.305, yy - 0.05, z, 0.011, 5); }
    kit.cyl('#cork', 0.03, 0.026, 0.03, x + 0.03, y + 0.955, 4.68, { seg: 7 });
    kit.lathe('#copper', [[0, 0], [0.07, 0], [0.085, 0.09], [0.075, 0.13]], -1.24, 0, 5.04, { seg: 9 }); kit.cyl('#wine', 0.07, 0.07, 0.004, -1.24, 0.1, 5.04, { seg: 9 }); // ковшик под краном
    bottle(kit, x - 0.2, y + 0.945, 4.62, 'glassDust', 'waxBlack', 1.1); block(-2.26, -1.38, 3.94, 5.44, 'barrels'); block(-1.38, -1.14, 4.94, 5.14, 'cup');
  }

  // =========================================================================
  // 2. ПОДСТАВКА ПОД СОЛОНКУ: стоячая бочка с доской, верх ровно на y = 0.96
  // =========================================================================
  {
    const x = -1.72, z = 6.04;
    kit.at(x, 0.46, z, 0, (k) => barrel(k, 0.92, 0.335, 'barrelEnd'), 0, Math.PI / 2);
    kit.box('#oak', 0.6, 0.035, 0.56, x, 0.9375, z); for (const s of [-1, 1]) kit.box('#walnut', 0.04, 0.02, 0.5, x + s * 0.2, 0.91, z);
    kit.addGeo('#clothCream', new THREE.CircleGeometry(0.13, 14), { x: SALT_STAND.x, y: 0.9595, z: SALT_STAND.z, rx: -Math.PI / 2 }); // чистая салфетка ждёт хозяйку вещь
    candleStub(-1.94, 0.955, 5.85, 0.075); flame(-1.94, 1.045, 5.85, 0.75, 0.7, 0.42);
    kit.cyl('#porcelain', 0.045, 0.03, 0.03, -1.52, 0.97, 5.87, { seg: 9 }); kit.cone('#bone', 0.034, 0.022, -1.52, 0.993, 5.87, { seg: 8 }); // щепотка соли
    kit.sphere('#burlap', 0.17, -1.37, 0.15, 5.68, { ws: 9, hs: 7, sy: 0.95 }); kit.cyl('#burlap', 0.075, 0.05, 0.08, -1.37, 0.33, 5.68, { seg: 8 }); kit.torus('#rope', 0.054, 0.011, -1.37, 0.297, 5.68, { rx: Math.PI / 2, tubular: 10, radial: 4 }); kit.plane('@sackMark', 0.13, 0.13, -1.196, 0.16, 5.68, { ry: Math.PI / 2 });
    kit.addGeo('#bone', new THREE.CircleGeometry(0.1, 9), { x: -1.2, y: 0.006, z: 5.8, rx: -Math.PI / 2, sx: 1.3 }); block(-2.06, -1.38, 5.74, 6.36, 'salt-stand'); block(-1.52, -1.22, 5.53, 5.83, 'salt-sack');
  }

  // =========================================================================
  // 3. ВИННЫЙ СТЕЛЛАЖ у западной стены (z 6.80…9.10): сотни бутылок
  // =========================================================================
  const RZ = 7.95, RW = 2.28, RH = 2.06, RD = 0.4, RX = WEST + RD / 2, FRONT = WEST + RD;
  {
    // Лежащая бутылка горлышком в комнату; иногда — донышком
    const lying = (y, z) => {
      const g = pick(GLASS), w = pick(WAX), out = rng() * 0.05, x = FRONT - 0.11 + out - 0.03;
      if (rng() < 0.13) { kit.cyl('#' + g, 0.041, 0.041, 0.2, x - 0.02, y, z, { rz: Math.PI / 2, seg: 7 }); kit.cyl('#glassDust', 0.018, 0.018, 0.204, x - 0.02, y, z, { rz: Math.PI / 2, seg: 5 }); return; }
      kit.cyl('#' + g, 0.041, 0.041, 0.16, x - 0.14, y, z, { rz: -Math.PI / 2, seg: 7, open: true, rx: rng() * 3 }); kit.cyl('#' + g, 0.016, 0.041, 0.045, x - 0.0375, y, z, { rz: -Math.PI / 2, seg: 7, open: true });
      kit.cyl('#' + g, 0.014, 0.015, 0.05, x + 0.01, y, z, { rz: -Math.PI / 2, seg: 6, open: true }); kit.cyl('#' + w, 0.018, 0.018, 0.036, x + 0.047, y, z, { rz: -Math.PI / 2, seg: 6 });
    };
    kit.box('woodDark', 0.02, RH, RW, WEST + 0.012, RH / 2, RZ, { uv: [1.1, 1] });
    const bay = RW / 3; for (let i = 0; i <= 3; i++) { const z = RZ - RW / 2 + i * bay; kit.box('woodDark', RD, RH, 0.05, RX, RH / 2, z, { uv: [0.2, 1] }); kit.box('#mahogany', 0.02, RH - 0.1, 0.062, FRONT + 0.004, RH / 2, z); }
    kit.box('#mahogany', RD + 0.08, 0.055, RW + 0.12, RX + 0.02, RH + 0.027, RZ); kit.box('woodDark', RD + 0.02, 0.1, RW, RX + 0.01, 0.05, RZ, { uv: [1.1, 0.05] });
    for (const b of [0, 2]) { // крайние пролёты: 12 рядов по 6 ячеек
      const z0 = RZ - RW / 2 + b * bay; for (let r = 0; r < 12; r++) { const y = 0.115 + r * 0.16; kit.box('#walnut', RD - 0.04, 0.016, bay - 0.05, RX, y, z0 + bay / 2); for (let c = 0; c < 6; c++) if (rng() > 0.1) lying(y + 0.051, z0 + 0.082 + c * 0.119); }
    }
    { // средний пролёт: ромбы внизу и вверху, витрина посередине
      const z0 = RZ - bay / 2, zc = RZ, hw = bay / 2 - 0.025;
      for (const [y0, y1] of [[0.1, 0.84], [1.3, 2.04]]) {
        const yc = (y0 + y1) / 2, hh = (y1 - y0) / 2; for (const s of [-1, 1]) kit.beam('#walnut', RX, y0, zc - s * hw, RX, y1, zc + s * hw, 0.022, { depth: RD - 0.05 });
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const y = y0 + 0.045 + r * 0.088, z = z0 + 0.075 + c * 0.088 + (r & 1 ? 0.044 : 0), u = (z - zc) / hw, v = (y - yc) / hh; if (Math.abs(Math.abs(u) - Math.abs(v)) < 0.17 || Math.abs(u) > 0.92 || y > y1 - 0.045 || rng() < 0.09) continue; lying(y, z); }
      }
      kit.box('#walnut', RD - 0.02, 0.022, bay - 0.05, RX, 0.86, zc); kit.box('#walnut', RD - 0.02, 0.022, bay - 0.05, RX, 1.285, zc); kit.box('#clothRed', RD - 0.06, 0.006, bay - 0.1, RX, 0.874, zc);
      bottle(kit, RX + 0.06, 0.877, zc - 0.24, 'glassBrown', 'waxGold', 1.15, 'label2', Math.PI / 2); bottle(kit, RX + 0.06, 0.877, zc + 0.22, 'glassBlue', 'waxBlack', 1.1, 'label3', Math.PI / 2); bottle(kit, RX - 0.05, 0.877, zc + 0.1, 'glassRose', 'waxGreen', 1, 'label4', Math.PI / 2);
      kit.box('#brass', 0.006, 0.03, 0.16, FRONT + 0.002, 0.86, zc);
    }
    // На крыше: бутыли в оплётке, ящик, забытая воронка
    for (const [z, s] of [[7.05, 1], [7.36, 0.8], [8.86, 1.1]]) { kit.sphere('#burlap', 0.12 * s, RX, RH + 0.05 + 0.1 * s, z, { ws: 9, hs: 6, sy: 0.95 }); kit.lathe('#glassGreen', [[0.075, 0.17], [0.03, 0.25], [0.028, 0.31]].map(([a, b]) => [a * s, b * s]), RX, RH + 0.05, z, { seg: 8 }); kit.cyl('#cork', 0.03 * s, 0.024 * s, 0.03, RX, RH + 0.055 + 0.32 * s, z, { seg: 6 }); }
    kit.box('#pine', 0.3, 0.18, 0.42, RX, RH + 0.145, 8.4); for (const y of [0.09, 0.16, 0.23]) kit.box('#walnut', 0.306, 0.012, 0.426, RX, RH + y, 8.4); kit.lathe('#copper', [[0.012, 0], [0.018, 0.08], [0.08, 0.17]], RX + 0.02, RH + 0.055, 7.72, { seg: 9 });
    block(-2.26, FRONT + 0.03, RZ - RW / 2 - 0.02, RZ + RW / 2 + 0.02, 'rack');
  }
  const hero = kit.dyn(group, 'bottle-1497', RX + 0.08, 0.877, RZ - 0.01, (k) => bottle(k, 0, 0, 0, 'glassGreen', 'waxRed', 1.25, 'label1', Math.PI / 2));
  spot({ id: 'cellar-rack', verb: 'Достать', label: 'бутылку с годом', point: [-1.9, 1.05, 7.94], sound: 'bottleClink',
    lines: [
      '«1497». Урожай тёплый, лето долгое, хозяйка смеялась. Так и записано на этикетке.',
      '«1612». Собрано под дождём. Вино до сих пор немного обижается.',
      '«1701». Почерк другой, осторожный. В тот год в замке впервые недосчитались живых.',
      '«1333». Пробку никто не трогал. Внутри, кажется, плещется тишина.',
    ], onUse: () => { api.pullBottle(); } });

  // =========================================================================
  // 4. СТОЛ ДЛЯ ДЕГУСТАЦИИ под северной аркой
  // =========================================================================
  {
    const x = -0.18, z = 3.99, y = 0.76;
    for (let i = 0; i < 4; i++) kit.box('wood', 1.5, 0.045, 0.158, x + (i % 2) * 0.012, y - 0.0225, z - 0.24 + i * 0.16, { uv: [0.75, 0.33] });
    for (const s of [-1, 1]) { for (const q of [-1, 1]) kit.beam('woodDark', x + s * 0.56, 0, z + q * 0.27, x + s * 0.56, y - 0.05, z - q * 0.2, 0.06); kit.box('woodDark', 0.07, 0.06, 0.6, x + s * 0.56, y - 0.075, z); } kit.box('woodDark', 1.1, 0.05, 0.05, x, 0.37, z);
    kit.box('#clothRed', 0.36, 0.006, 0.66, x + 0.05, y + 0.004, z); for (const s of [-1, 1]) kit.box('#clothRed', 0.36, 0.17, 0.006, x + 0.05, y - 0.08, z + s * 0.328);
    // Бутылка-подсвечник в потёках, огарки, кубки
    bottle(kit, x + 0.08, y + 0.007, z - 0.06, 'glassGreen', 'waxWhite', 1); candleStub(x + 0.08, y + 0.29, z - 0.06, 0.09, 0.018); for (let i = 0; i < 6; i++) { const a = i * 1.05; kit.sphere('#waxWhite', 0.01, x + 0.08 + Math.cos(a) * 0.027, y + 0.215 - (i % 3) * 0.022, z - 0.06 + Math.sin(a) * 0.027, { ws: 5, hs: 4, sy: 3.2 }); }
    flame(x + 0.08, y + 0.4, z - 0.06, 0.95, 1.3, 0.5); candleStub(x - 0.52, y, z - 0.16, 0.05, 0.03); flame(x - 0.52, y + 0.066, z - 0.16, 0.75, 0.75, 0.4); candleStub(x + 0.55, y, z + 0.1, 0.03, 0.032);
    const goblet = (gx, gz, m, full, tip) => kit.at(gx, y + (tip ? 0.035 : 0), gz, tip || 0, (k) => { k.lathe('#' + m, [[0, 0], [0.036, 0], [0.03, 0.01], [0.009, 0.022], [0.009, 0.06], [0.022, 0.072], [0.038, 0.1], [0.036, 0.14]], 0, 0, 0, { seg: 9 }); k.torus('#gold', 0.036, 0.003, 0, 0.138, 0, { rx: Math.PI / 2, tubular: 9, radial: 3 }); k.cyl(full ? '#wine' : '#black', 0.033, 0.033, 0.003, 0, full ? 0.122 : 0.1, 0, { seg: 9 }); }, 0, tip ? Math.PI / 2 : 0);
    goblet(x - 0.28, z + 0.13, 'brass', true); goblet(x + 0.33, z + 0.17, 'steel', true); goblet(x - 0.34, z - 0.18, 'copper', false); goblet(x + 0.45, z - 0.14, 'brass', false, 0.7);
    kit.addGeo('#wine', new THREE.CircleGeometry(0.06, 9), { x: x + 0.36, y: y + 0.004, z: z - 0.05, rx: -Math.PI / 2, sx: 1.4 }); // пролитое — кто-то торопился
    // Сыр, виноград, пробки, штопор, тетрадь
    kit.cyl('#oak', 0.13, 0.13, 0.018, x - 0.12, y + 0.009, z + 0.02, { seg: 12 }); kit.cyl('#cheese', 0.07, 0.07, 0.045, x - 0.14, y + 0.04, z + 0.02, { seg: 10, }); kit.addGeo('#cheese', new THREE.CylinderGeometry(0.07, 0.07, 0.04, 3, 1, false, 0.3, 0.8), { x: x - 0.05, y: y + 0.038, z: z + 0.05 });
    for (let i = 0; i < 14; i++) { const l = i < 7 ? 0 : i < 12 ? 1 : 2, a = i * 2.4, q = 0.04 - l * 0.013; kit.sphere('#plViolet', 0.015, x - 0.4 + Math.cos(a) * q, y + 0.015 + l * 0.022, z + 0.02 + Math.sin(a) * q * 0.8, { ws: 6, hs: 5 }); } kit.rod('#moss', x - 0.4, y + 0.06, z + 0.02, x - 0.37, y + 0.1, z, 0.004, 4);
    for (const [a, b, q] of [[0.22, 0.24, 0.3], [0.27, -0.2, 1.4], [-0.05, 0.25, 2.2], [0.6, -0.02, 0.8]]) kit.cyl('#cork', 0.011, 0.012, 0.03, x + a, y + 0.012, z + b, { rz: Math.PI / 2, ry: q, seg: 6 });
    kit.at(x + 0.6, y + 0.006, z - 0.2, 0.4, (k) => { k.box('#leatherRed', 0.15, 0.02, 0.2, 0, 0.01, 0); k.box('#paper', 0.135, 0.004, 0.185, 0, 0.0225, 0); for (let i = 0; i < 5; i++) k.box('#leatherDark', 0.09 - (i % 2) * 0.02, 0.002, 0.006, -0.01, 0.0255, -0.06 + i * 0.028); });
    kit.plane('@vines', 0.96, 1.44, x + 0.18, 1.83, NORTH + 0.03); kit.rod('#oak', x - 0.36, 2.55, NORTH + 0.035, x + 0.72, 2.55, NORTH + 0.035, 0.016, 6); for (const s of [-0.37, 0.73]) kit.sphere('#brass', 0.028, x + s, 2.55, NORTH + 0.035, { ws: 6, hs: 5 });
    // Табуреты-бочонки
    for (const [sx, sz] of [[-0.62, 4.36], [0.32, 4.31]]) { kit.at(sx, 0.2, sz, 0.4, (k) => barrel(k, 0.4, 0.17, 'barrelEnd'), 0, Math.PI / 2); kit.cyl('#clothRed', 0.13, 0.14, 0.03, sx, 0.409, sz, { seg: 10 }); block(sx - 0.17, sx + 0.17, sz - 0.17, sz + 0.17, 'stool'); }
    block(-0.95, 0.59, 3.49, 4.32, 'table');
  }
  spot({ id: 'cellar-table', verb: 'Поднять', label: 'пыльный кубок', point: [-0.46, 0.88, 4.12], sound: 'bottleClink',
    lines: [
      'Вкус вишни, дуба и очень долгого ожидания.',
      'Кубок пуст, но след губ на нём свежий. Призраки не моют за собой посуду.',
      'В тетради оценки. «Красное: 7. Белое: 6. Лунный свет в бутылке: 10».',
      'Вино не пьянеет от вас. И вы от него — тоже.',
    ], onUse: () => { tableT = 0; } });

  // =========================================================================
  // 5. ДОСКА СО СТА КЛЮЧАМИ (восток, z 7.25…8.85) и конторка Ключника
  // =========================================================================
  const KZ = 8.05, KY = 1.62;
  kit.box('#walnut', 0.03, 1.2, 1.66, EAST - 0.016, KY, KZ); kit.box('#clothGreen', 0.008, 1.1, 1.56, EAST - 0.035, KY, KZ);
  for (const s of [-1, 1]) { kit.box('#mahogany', 0.05, 1.28, 0.06, EAST - 0.026, KY, KZ + s * 0.83); kit.box('#mahogany', 0.05, 0.06, 1.72, EAST - 0.027, KY + s * 0.61, KZ); }
  const KEYM = ['brass', 'brass', 'iron', 'iron', 'copper', 'gold', 'steel', 'rust'];
  const oneKey = (k, y, z, m, s, tilt) => k.at(0, y, z, 0, (q) => {
    q.torus('#' + m, 0.0135 * s, 0.0042 * s, 0, -0.012 * s, 0, { ry: Math.PI / 2, radial: 3, tubular: 7 }); q.box('#' + m, 0.007 * s, 0.05 * s, 0.007 * s, 0, -0.05 * s, 0); const w = (0.016 + rng() * 0.01) * s; q.box('#' + m, 0.006 * s, 0.013 * s, w, 0, -0.068 * s, w / 2); if (rng() < 0.6) q.box('#' + m, 0.006 * s, 0.007 * s, w * 0.7, 0, -0.053 * s, w * 0.35);
  }, tilt);
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) kit.box('#brassDark', 0.034, 0.008, 0.008, EAST - 0.052, KY + 0.505 - r * 0.107, KZ - 0.68 + c * 0.151);
  const keys = kit.dyn(group, 'hundred-keys', EAST - 0.058, KY + 0.52, KZ, (k) => {
    for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) { if (r === 5 && c === 3) continue; oneKey(k, -0.003 - r * 0.107, -0.68 + c * 0.151, pick(KEYM), 0.95 + rng() * 0.3, (rng() - 0.5) * 0.24); }
  });
  kit.box('#clothRed', 0.004, 0.05, 0.012, EAST - 0.062, KY + 0.505 - 5 * 0.107 - 0.02, KZ - 0.68 + 3 * 0.151, { rx: 0.2 }); // пустой крючок с ленточкой
  { // Большой вывесной ключ над доской
    const y = 2.46; kit.torus('#gold', 0.09, 0.02, EAST - 0.04, y, KZ - 0.36, { ry: Math.PI / 2, tubular: 14, radial: 5 }); for (const a of [0, 2.09, 4.19]) kit.torus('#gold', 0.028, 0.01, EAST - 0.04, y + Math.sin(a) * 0.045, KZ - 0.36 + Math.cos(a) * 0.045, { ry: Math.PI / 2, tubular: 8, radial: 3 });
    kit.rod('#gold', EAST - 0.04, y, KZ - 0.26, EAST - 0.04, y, KZ + 0.4, 0.02, 7); kit.box('#gold', 0.026, 0.14, 0.05, EAST - 0.04, y - 0.075, KZ + 0.35); kit.box('#gold', 0.026, 0.1, 0.05, EAST - 0.04, y - 0.055, KZ + 0.25); kit.sphere('#gold', 0.032, EAST - 0.04, y, KZ - 0.24, { ws: 7, hs: 5 }); for (const s of [-0.1, 0.2]) kit.box('#iron', 0.05, 0.05, 0.02, EAST - 0.026, y, KZ + s);
  }
  { // Конторка: книга выдачи, связка, масляная тряпица, замки
    const x = EAST - 0.16, y = 0.82; kit.box('woodDark', 0.32, 0.04, 1.36, x, y - 0.02, KZ, { uv: [0.7, 0.16] }); kit.box('#mahogany', 0.29, 0.11, 1.28, x + 0.01, y - 0.095, KZ); for (const s of [-1, 0, 1]) { kit.box('#walnut', 0.012, 0.075, 0.36, x - 0.14, y - 0.095, KZ + s * 0.42); kit.sphere('#brass', 0.013, x - 0.152, y - 0.095, KZ + s * 0.42, { ws: 5, hs: 4 }); } for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('woodDark', 0.05, 0.68, 0.05, x + a * 0.11, 0.34, KZ + b * 0.6, { uv: [0.05, 0.34] });
    kit.at(x - 0.02, y + 0.002, KZ - 0.3, -Math.PI / 2, (k) => { k.box('#leather', 0.32, 0.016, 0.2, 0, 0.008, 0); for (const s of [-1, 1]) k.box('#paper', 0.145, 0.016, 0.18, s * 0.075, 0.024, 0, { rz: s * 0.05 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box('#leatherDark', 0.1 - (i % 2) * 0.03, 0.002, 0.005, s * 0.075, 0.0345, -0.06 + i * 0.027, { rz: s * 0.05 }); });
    kit.torus('#iron', 0.07, 0.006, x - 0.03, y + 0.008, KZ + 0.12, { rx: Math.PI / 2, tubular: 14, radial: 4 }); for (let i = 0; i < 6; i++) { const a = i * 0.5 + 0.4; kit.rod('#' + KEYM[i], x - 0.03 + Math.cos(a) * 0.075, y + 0.012, KZ + 0.12 + Math.sin(a) * 0.075, x - 0.03 + Math.cos(a) * 0.135, y + 0.008, KZ + 0.12 + Math.sin(a) * 0.135, 0.005, 4); }
    for (const [z, m, s] of [[0.36, 'brass', 1], [0.47, 'iron', 1.25], [0.57, 'copper', 0.8]]) { kit.box('#' + m, 0.035 * s, 0.07 * s, 0.065 * s, x, y + 0.035 * s, KZ + z); kit.torus('#steel', 0.02 * s, 0.006 * s, x, y + 0.07 * s, KZ + z, { ry: Math.PI / 2, arc: Math.PI, tubular: 7, radial: 4 }); kit.box('#black', 0.004, 0.018 * s, 0.008 * s, x - 0.0185 * s, y + 0.033 * s, KZ + z); }
    kit.box('#clothGray', 0.11, 0.008, 0.13, x - 0.02, y + 0.004, KZ - 0.55, { ry: 0.5 }); kit.lathe('#brass', [[0.03, 0], [0.034, 0.03], [0.012, 0.05], [0.005, 0.09]], x + 0.05, y, KZ - 0.58, { seg: 8 });
    kit.box('#pine', 0.24, 0.16, 0.34, x, 0.08, KZ + 0.3); kit.box('#black', 0.2, 0.004, 0.3, x, 0.161, KZ + 0.3); for (let i = 0; i < 10; i++) kit.rod('#' + KEYM[i % 8], x - 0.07 + (i % 3) * 0.06, 0.17, KZ + 0.19 + i * 0.022, x - 0.02 + (i % 3) * 0.05, 0.178 + (i % 2) * 0.01, KZ + 0.23 + i * 0.022, 0.006, 4); // ящик «не подошли»
    block(EAST - 0.34, EAST, KZ - 0.7, KZ + 0.7, 'key-desk');
  }
  spot({ id: 'cellar-keys', verb: 'Тронуть', label: 'доску со ста ключами', point: [2.17, 1.55, 7.75], sound: 'chainRattle',
    lines: [
      'Девяносто девять ключей и один пустой крючок с красной ленточкой.',
      'Ключи перешёптываются. Каждый уверен, что главный — он.',
      'Бирка: «От сердца хозяйки. Не выдавать». Ключ выдан.',
      'Вы пересчитали. Их снова сто. Потом снова девяносто девять.',
    ], onUse: () => { api.rattleKeys(); } });

  // =========================================================================
  // 6. БОЛЬШОЙ ЧАН С КРАНОМ (восток, z 9.72…10.88)
  // =========================================================================
  const BX = 1.72, BZ = 10.3, BY = 0.79, BF = BX - 0.48;
  kit.at(BX, BY, BZ, Math.PI, (k) => barrel(k, 0.96, 0.57, 'barrelMark', 'woodRed'));
  for (const dx of [-0.29, 0.29]) { kit.box('woodDark', 0.13, 0.16, 1.14, BX + dx, 0.08, BZ, { uv: [0.6, 0.08] }); for (const s of [-1, 1]) kit.box('woodDark', 0.13, 0.17, 0.2, BX + dx, 0.24, BZ + s * 0.4, { rx: -s * 0.5 }); }
  kit.cyl('#brass', 0.04, 0.04, 0.02, BF - 0.0, BY - 0.29, BZ, { rz: Math.PI / 2, seg: 9 }); kit.rod('#brass', BF, BY - 0.29, BZ, BF - 0.15, BY - 0.29, BZ, 0.022, 8); kit.rod('#brass', BF - 0.14, BY - 0.285, BZ, BF - 0.14, BY - 0.36, BZ, 0.018, 7, 0.022);
  const tap = kit.dyn(group, 'tap-handle', BF - 0.09, BY - 0.27, BZ, (k) => { k.cyl('#gold', 0.012, 0.014, 0.06, 0, 0.03, 0, { seg: 6 }); k.box('#gold', 0.018, 0.018, 0.1, 0, 0.065, 0); for (const s of [-1, 1]) k.sphere('#gold', 0.014, 0, 0.065, s * 0.05, { ws: 6, hs: 4 }); });
  const wineDrop = kit.dyn(group, 'wine-drop', BF - 0.14, 0.4, BZ, (k) => k.sphere('*wineGlass', 0.014, 0, 0, 0, { ws: 6, hs: 5, sy: 1.5 })); wineDrop.visible = false;
  { // ведро под краном
    const x = BF - 0.15; kit.lathe('wood', [[0.1, 0], [0.13, 0.2]], x, 0.01, BZ, { seg: 11 }); kit.cyl('#oak', 0.1, 0.1, 0.012, x, 0.01, BZ, { seg: 11 }); for (const [y, q] of [[0.05, 0.112], [0.17, 0.13]]) kit.torus('#iron', q, 0.007, x, y, BZ, { rx: Math.PI / 2, tubular: 12, radial: 4 }); kit.cyl('#wine', 0.12, 0.12, 0.006, x, 0.155, BZ, { seg: 11 }); kit.torus('#iron', 0.13, 0.005, x, 0.2, BZ, { ry: 1.2, arc: Math.PI, tubular: 10, radial: 3 });
    block(x - 0.14, BF + 0.02, BZ - 0.14, BZ + 0.14, 'bucket');
  }
  block(BF, 2.26, 9.7, 10.9, 'tun');
  // Полка над чаном: бутыли, кувшины, воронка
  kit.box('#walnut', 0.28, 0.035, 1.3, EAST - 0.14, 1.72, 10.32); for (const s of [-1, 1]) { kit.beam('#walnut', EAST - 0.01, 1.48, 10.32 + s * 0.5, EAST - 0.24, 1.7, 10.32 + s * 0.5, 0.035); }
  kit.sphere('#glassGreen', 0.12, EAST - 0.14, 1.85, 9.86, { ws: 10, hs: 7 }); kit.cyl('#glassGreen', 0.025, 0.035, 0.12, EAST - 0.14, 2.0, 9.86, { seg: 8 }); kit.cyl('#cork', 0.028, 0.022, 0.03, EAST - 0.14, 2.07, 9.86, { seg: 7 }); kit.lathe('#brick', [[0.06, 0], [0.1, 0.09], [0.05, 0.2], [0.06, 0.24]], EAST - 0.14, 1.7375, 10.14, { seg: 10 }); kit.torus('#brick', 0.045, 0.012, EAST - 0.14, 1.88, 10.22, { ry: Math.PI / 2, tubular: 8, radial: 4 });
  for (let i = 0; i < 4; i++) bottle(kit, EAST - 0.13 - (i % 2) * 0.05, 1.7375, 10.38 + i * 0.1, GLASS[i * 2], WAX[i * 2], 0.85 + (i % 3) * 0.1); kit.lathe('#steel', [[0.05, 0], [0.055, 0.12], [0.05, 0.13]], EAST - 0.15, 1.7375, 10.83, { seg: 9 }); kit.torus('#steel', 0.032, 0.007, EAST - 0.15, 1.8, 10.89, { ry: Math.PI / 2, tubular: 8, radial: 4 });
  spot({ id: 'cellar-barrel', verb: 'Постучать', label: 'по большому чану', point: [1.2, 0.86, 10.3], sound: 'barrelKnock',
    lines: [
      'Тук-тук. Изнутри вежливо отвечают: тук. Капля вина падает в ведро.',
      'Чан почти полон. По описи его допили сто лет назад. Опись обиделась.',
      'На днище выжжен кот. Знак качества замка Чёрного Вереска.',
      'Вы постучали мелодию. Чан не подхватил, но запомнил.',
    ], onUse: (ctx) => { knockT = 0; if (ctx && ctx.sound) setTimeout(() => ctx.sound('wineTap', { gain: 0.5 }), 420); } });

  const extras = buildCellarExtras({ kit, group, block, spot, flame, candleStub, rng, barrel, bottle });

  const api = {
    ...extras.api, saltStand: SALT_STAND,
    knockBarrel() { knockT = 0; }, pullBottle() { rackT = 0; }, rattleKeys() { keysT = 0; },
  };
  const stats = kit.flush(group);
  group.userData.stats = { draws: stats.draws };

  function update(dt, time) {
    dt = Math.min(dt, 0.1);
    for (let i = 0; i < flames.length; i++) flickerFlame(flames[i].flame, flames[i].glow, time, i === 1 && tableT < 1.2 ? 1.6 : 0.8, flames[i].phase, true);
    tableT += dt;
    // Бутылка выезжает, поворачивается этикеткой и возвращается
    rackT += dt; const b = rackT < 3.4 ? smooth01(clamp(Math.min(rackT, 3.4 - rackT) / 0.6, 0, 1)) : 0;
    hero.position.x = RX + 0.08 + b * 0.27; hero.position.y = 0.877 + b * 0.16; hero.rotation.z = -b * 0.22; hero.rotation.y = Math.sin(clamp(rackT - 0.6, 0, 2.2) * 2.86) * 0.35 * b;
    // Ключи дребезжат всей доской
    keysT += dt; const kk = keysT < 4 ? Math.exp(-keysT * 1.5) : 0; keys.rotation.x = Math.sin(time * 41) * 0.012 * kk; keys.rotation.z = -Math.abs(Math.sin(time * 27)) * 0.03 * kk; keys.position.y = KY + 0.52 + Math.abs(Math.sin(time * 33)) * 0.006 * kk;
    // Кран и капля
    knockT += dt; tap.rotation.y = knockT < 1.6 ? Math.sin(clamp(knockT / 1.6, 0, 1) * Math.PI) * 1.2 : 0;
    const d = (knockT - 0.35) / 0.32; wineDrop.visible = d > 0 && d < 1; if (wineDrop.visible) wineDrop.position.y = BY - 0.37 - d * d * (BY - 0.37 - 0.16);
    extras.update(dt, time);
  }
  update(0, 0);
  return { group, colliders, hotspots, api, update };
}
