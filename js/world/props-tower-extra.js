// miniGhost · js/world/props-tower-extra.js
// Убранство Башни звездочёта: спальный угол и вещи Мартина, грифельная доска, стеллаж со свитками
// и пойманными звёздами, глобус неба, чайный уголок, метеорит, книги, подвесные звёзды, шпалеры, ковёр.
import * as THREE from 'three';
import { clamp, damp, smooth01, makeRng, createGlow } from './kit.js';

const TAU = Math.PI * 2;
const WEST = -2.26, EAST = 2.2; // внутренние грани стен
const BOOKS = ['bookRed', 'bookBlue', 'bookGreen', 'bookOchre', 'bookViolet', 'bookBlack', 'bookBone'];

export function buildTowerExtras({ kit, group, block, spot }) {
  const rng = makeRng(0x57a2);
  let caseT = 99, caseK = 0, globeV = 0.05, globeA = 1, jarT = 99, meteorT = 99, chimeT = 99, bedT = 99;

  // Ряд книг вдоль Z: x0 — задняя плоскость, dir — куда смотрят корешки.
  function bookRow(x, dir, y, z0, z1, depth = 0.17) {
    let z = z0;
    while (z < z1 - 0.03) {
      const w = 0.026 + rng() * 0.032, h = 0.17 + rng() * 0.1; if (z + w > z1) break;
      if (rng() < 0.08) { z += 0.05 + rng() * 0.06; continue; }
      const lean = rng() < 0.1 ? 0.14 : 0, d = depth - rng() * 0.03;
      kit.box('#' + BOOKS[Math.floor(rng() * BOOKS.length)], d, h, w - 0.003, x + dir * (d / 2 + 0.015), y + h / 2 + lean * 0.02, z + w / 2, { rx: lean });
      z += w + lean * 0.12;
    }
  }
  function stack(x, y, z, n, seed = 0) {
    for (let i = 0; i < n; i++) { const w = 0.3 - i * 0.018 - rng() * 0.03, h = 0.035 + rng() * 0.03; kit.box('#' + BOOKS[(i * 3 + seed) % BOOKS.length], w, h, w * 0.72, x + (rng() - 0.5) * 0.03, y + h / 2, z + (rng() - 0.5) * 0.03, { ry: (rng() - 0.5) * 0.8 }); y += h; }
    return y;
  }
  const scroll = (x, y, z, len, axis, r = 0.03, ribbon = 'clothRed') => { // свиток с лентой и завитком на торце
    const o = axis === 'x' ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 };
    kit.cyl('#paper', r, r, len, x, y, z, { ...o, seg: 7 }); kit.cyl('#' + ribbon, r + 0.003, r + 0.003, 0.03, x, y, z, { ...o, seg: 7 }); kit.cyl('#paperOld', r * 0.55, r * 0.55, len + 0.006, x, y, z, { ...o, seg: 6 });
  };

  // =========================================================================
  // 1. КОВЁР-ЗОДИАК у входа, под звёздами
  // =========================================================================
  kit.addGeo('@zodiacRug', new THREE.CircleGeometry(1.2, 28), { x: -0.28, y: 0.012, z: -6.0, rx: -Math.PI / 2 });

  // =========================================================================
  // 2. ВЕЩИ МАРТИНА: чемодан, плащ и фонарь на крючке (юго-западный угол)
  // =========================================================================
  const SX = -1.86, SZ = -4.05;
  kit.box('#walnut', 0.5, 0.05, 0.7, SX, 0.3, SZ); for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('#walnut', 0.05, 0.28, 0.05, SX + a * 0.21, 0.14, SZ + b * 0.31); // низкая скамья
  kit.at(SX, 0.325, SZ, 0.06, (k) => {
    k.box('#leather', 0.42, 0.15, 0.6, 0, 0.075, 0); k.box('#clothCream', 0.37, 0.012, 0.55, 0, 0.152, 0);
    for (const b of [-1, 1]) { k.box('#leatherDark', 0.43, 0.156, 0.035, 0, 0.077, b * 0.18); k.box('#brass', 0.012, 0.045, 0.05, 0.212, 0.125, b * 0.18); for (const a of [-1, 1]) k.box('#brassDark', 0.045, 0.05, 0.045, a * 0.195, 0.026, b * 0.283); }
    k.torus('#leatherDark', 0.055, 0.011, 0.215, 0.075, 0, { ry: Math.PI / 2, arc: Math.PI, tubular: 8, radial: 4, rz: Math.PI });
    // Внутри: сложенная рубашка, компас, деревянная рыбка, письмо
    k.box('#clothBlue', 0.2, 0.035, 0.24, -0.06, 0.174, -0.12, { ry: 0.08 }); k.box('#clothRed', 0.16, 0.03, 0.18, 0.07, 0.17, 0.14, { ry: -0.2 }); k.cyl('#gold', 0.032, 0.032, 0.014, -0.08, 0.166, 0.16, { seg: 10 }); k.cyl('#porcelain', 0.026, 0.026, 0.016, -0.08, 0.167, 0.16, { seg: 10 }); k.box('#paper', 0.09, 0.006, 0.13, 0.1, 0.188, 0.13, { ry: 0.4 }); k.cyl('#waxRed', 0.014, 0.014, 0.01, 0.1, 0.193, 0.13, { seg: 7 });
  });
  const lid = kit.dyn(group, 'suitcase-lid', SX - 0.21, 0.487, SZ, (k) => { // крышка на петлях у стены
    k.box('#leather', 0.42, 0.07, 0.6, 0.21, 0.035, 0); for (const b of [-1, 1]) k.box('#leatherDark', 0.43, 0.076, 0.035, 0.21, 0.035, b * 0.18);
    k.box('#paper', 0.12, 0.004, 0.16, 0.2, 0.073, 0.02, { ry: 0.2 }); k.star('#waxBlue', 0.045, 0.006, 0.2, 0.077, 0.02, { rx: -Math.PI / 2 }); for (const a of [0.03, 0.39]) for (const b of [-1, 1]) k.box('#brassDark', 0.045, 0.045, 0.045, a, 0.05, b * 0.283);
  });
  lid.rotation.y = 0.06;
  // Вешалка: доска, крючки, плащ, шляпа, фонарь
  kit.box('#walnut', 0.03, 0.12, 1.0, WEST + 0.015, 1.82, -4.1); for (const z of [-3.75, -4.1, -4.45]) { kit.rod('#brass', WEST + 0.03, 1.82, z, WEST + 0.12, 1.8, z, 0.01); kit.sphere('#brass', 0.018, WEST + 0.125, 1.81, z, { ws: 6, hs: 4 }); }
  kit.at(WEST + 0.115, 0, -3.8, Math.PI / 2, (k) => { // плащ с капюшоном, складки
    k.lathe('#clothBrown', [[0.05, 1.8], [0.13, 1.66], [0.17, 1.5], [0.2, 1.1], [0.25, 0.72]].reverse(), 0, 0, 0, { seg: 9, sz: 0.38 }); k.sphere('#clothBrown', 0.13, 0, 1.66, 0.02, { ws: 8, hs: 6, sz: 0.6, sy: 0.9 }); k.sphere('#black', 0.075, 0, 1.655, 0.055, { ws: 7, hs: 5, sz: 0.4 });
    for (const [x, l] of [[-0.1, 0.72], [0.02, 0.8], [0.12, 0.7]]) k.beam('#leatherDark', x * 0.6, 1.5, 0.062, x * 1.3, 1.5 - l, 0.092, 0.014); k.box('#gold', 0.04, 0.03, 0.015, 0, 1.52, 0.075); k.box('#clothRed', 0.09, 0.07, 0.008, 0.13, 0.95, 0.094, { rz: 0.15 });
  });
  const lantern = kit.dyn(group, 'martin-lantern', WEST + 0.125, 1.79, -4.45, (k) => {
    k.torus('#iron', 0.05, 0.007, 0, -0.045, 0, { ry: Math.PI / 2, tubular: 10, radial: 4 }); k.lathe('#iron', [[0.075, -0.17], [0.05, -0.12], [0.015, -0.09]], 0, 0, 0, { seg: 6 }); k.cyl('#iron', 0.07, 0.075, 0.03, 0, -0.38, 0, { seg: 6 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.rod('#iron', Math.cos(a) * 0.063, -0.37, Math.sin(a) * 0.063, Math.cos(a) * 0.063, -0.165, Math.sin(a) * 0.063, 0.005, 4); }
    k.cyl('#waxWhite', 0.022, 0.025, 0.07, 0, -0.33, 0, { seg: 7 });
  });
  const lanternGlow = createGlow(kit.mats, WEST + 0.19, 1.53, -4.45, 0.6, 0, 'warm'); group.add(lanternGlow);
  for (const [z, r] of [[-4.62, 0.05], [-4.75, -0.1]]) kit.at(-1.98, 0, z, r, (k) => { k.box('#leatherDark', 0.24, 0.035, 0.09, 0, 0.018, 0); k.box('#leather', 0.1, 0.06, 0.085, 0.06, 0.06, 0); k.cyl('#leather', 0.045, 0.05, 0.2, -0.06, 0.13, 0, { seg: 7 }); }); // сапоги
  block(-2.26, -1.6, -4.42, -3.68, 'suitcase');
  spot({ id: 'observatory-suitcase', verb: 'Открыть', label: 'старый чемодан', point: [-1.78, 0.52, -4.05], sound: 'chestOpen',
    lines: [
      'Рубашка, компас, письмо без адреса. Чемодан собран аккуратно — для дороги, которая не началась.',
      'На подкладке вышито: «Вернуться к завтраку». Завтрак ждёт уже много лет.',
      'Компас показывает не на север, а на галерею. Туда, где бродит странник.',
      'Фонарь на крючке на миг теплеет. Кто-то привык уходить последним.',
    ], onUse: () => { caseT = 0; } });

  // =========================================================================
  // 3. СПАЛЬНЫЙ ТЮФЯК с лоскутным пледом (z -6.75…-5.0)
  // =========================================================================
  kit.box('#walnut', 0.86, 0.1, 1.78, -1.8, 0.1, -5.9); for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('#ebony', 0.08, 0.1, 0.08, -1.8 + a * 0.36, 0.05, -5.9 + b * 0.8);
  kit.box('#walnut', 0.86, 0.62, 0.05, -1.8, 0.4, -5.0); kit.box('#mahogany', 0.92, 0.06, 0.08, -1.8, 0.72, -5.0); kit.star('#gold', 0.08, 0.012, -1.8, 0.55, -5.03, { ry: Math.PI });
  kit.box('#clothCream', 0.8, 0.15, 1.7, -1.8, 0.225, -5.9); for (let i = 0; i < 6; i++) kit.box('#clothGray', 0.806, 0.156, 0.03, -1.8, 0.225, -5.2 - i * 0.28);
  kit.sphere('#clothCream', 0.2, -1.83, 0.36, -5.28, { ws: 9, hs: 6, sx: 1.5, sy: 0.42, sz: 0.85 }); kit.sphere('#clothPurple', 0.15, -1.68, 0.44, -5.36, { ws: 8, hs: 5, sx: 1.2, sy: 0.45, sz: 0.8, ry: 0.5 });
  kit.box('@quilt', 0.86, 0.05, 1.12, -1.79, 0.325, -6.22); kit.plane('@quilt', 1.12, 0.24, -1.357, 0.235, -6.22, { ry: Math.PI / 2 }); kit.box('#clothRed', 0.87, 0.056, 0.1, -1.79, 0.327, -5.66); // отворот
  const cover = kit.dyn(group, 'blanket-lump', -1.85, 0.351, -6.09, (k) => { // кто-то спит под пледом? Бугор продолжает узор лоскутов
    const g = new THREE.PlaneGeometry(0.62, 0.8, 8, 10); g.rotateX(-Math.PI / 2); const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), bell = (cx, cz, r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r)), rim = Math.min(1, Math.min(0.31 - Math.abs(x), 0.4 - Math.abs(z)) / 0.1);
      p.setY(i, 0.004 + rim * (bell(0, 0.05, 0.2, 0.13) + bell(0.05, -0.2, 0.11, 0.07) + bell(-0.13, 0.22, 0.09, 0.04))); uv.setXY(i, 0.5 + (x - 0.06) / 0.86, 0.5 - (z - 0.13) / 1.12);
    }
    g.computeVertexNormals(); k.addGeo('@quilt', g);
  });
  stack(-2.05, 0, -6.95, 5, 2); kit.cyl('#brassDark', 0.045, 0.05, 0.012, -2.05, 0.27, -6.95, { seg: 8 });
  for (const [p, z, y] of [['constCat', -6.12, 1.42], ['constGhost', -6.62, 1.62]]) { kit.box('#gold', 0.02, 0.42, 0.42, WEST + 0.012, y, z); kit.plane('@' + p, 0.36, 0.36, WEST + 0.027, y, z, { ry: Math.PI / 2 }); }
  block(-2.26, -1.35, -6.8, -4.96, 'bed');
  spot({ id: 'observatory-bed', verb: 'Поправить', label: 'лоскутный плед', point: [-1.72, 0.42, -6.2], sound: 'stepCarpet',
    lines: [
      'Под пледом кто-то сопит. Поправляете край — сопение становится благодарнее.',
      'Каждый лоскут пришит другой ниткой. Плед чинили все смотрители по очереди.',
      'Подушка ещё помнит чью-то голову. Подушки вообще злопамятны, но эта — нет.',
    ], onUse: () => { bedT = 0; } });

  // =========================================================================
  // 4. ГРИФЕЛЬНАЯ ДОСКА над столом, лунные фазы, табурет
  // =========================================================================
  const BZ = -7.9;
  kit.box('#walnut', 0.035, 1.16, 1.76, WEST + 0.018, 1.86, BZ); kit.plane('@blackboard', 1.66, 1.06, WEST + 0.041, 1.86, BZ, { ry: Math.PI / 2 }); kit.box('#mahogany', 0.09, 0.03, 1.7, WEST + 0.05, 1.295, BZ);
  for (const [z, c] of [[-0.5, 'chalk'], [-0.42, 'waxGold'], [0.2, 'chalk'], [0.6, 'starBlue']]) kit.box((c[0] === 's' ? '*' : '#') + c, 0.014, 0.014, 0.06, WEST + 0.06, 1.317, BZ + z, { ry: z }); kit.box('#clothGray', 0.05, 0.04, 0.12, WEST + 0.055, 1.33, BZ - 0.1);
  kit.box('#walnut', 0.02, 0.27, 1.5, WEST + 0.012, 2.7, BZ); kit.plane('@moonPhases', 1.44, 0.23, WEST + 0.026, 2.7, BZ, { ry: Math.PI / 2 });
  spot({ id: 'observatory-board', verb: 'Прочитать', label: 'расчёты на доске', point: [-2.18, 1.7, -7.9], sound: 'starChime',
    lines: [
      '«5 + 1 = 6». Обведено так старательно, будто это было трудно.',
      '«109501» — счёт ночей. Последняя цифра исправлена мелом. Она всегда свежая.',
      'Созвездие Кота. Две звезды — уши, одна — хвост, остальные — самомнение.',
      'В углу стёрта строчка. Остались первая буква «М» и отпечаток рукава.',
    ] });
  kit.cyl('#oak', 0.17, 0.17, 0.045, -1.22, 0.5, -8.35, { seg: 12 }); kit.cyl('#clothRed', 0.155, 0.16, 0.035, -1.22, 0.54, -8.35, { seg: 12 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; kit.rod('#walnut', -1.22 + Math.cos(a) * 0.08, 0.48, -8.35 + Math.sin(a) * 0.08, -1.22 + Math.cos(a) * 0.17, 0, -8.35 + Math.sin(a) * 0.17, 0.018, 5); }
  block(-1.38, -1.06, -8.51, -8.19, 'stool');
  // Шпалера за спиной призрака
  kit.rod('#brass', WEST + 0.05, 2.86, -10.98, WEST + 0.05, 2.86, -9.82, 0.016, 6); for (const z of [-10.99, -9.81]) kit.sphere('#gold', 0.032, WEST + 0.05, 2.86, z, { ws: 7, hs: 5 });
  kit.plane('@tapestryNight', 1.06, 1.97, WEST + 0.045, 1.87, -10.4, { ry: Math.PI / 2 });
  // Сундучок под шпалерой: глубина небольшая, призраку не мешает
  kit.box('#clothNavy', 0.28, 0.2, 0.5, WEST + 0.2, 0.1, -9.35); kit.box('#gold', 0.29, 0.02, 0.51, WEST + 0.2, 0.2, -9.35); stack(WEST + 0.2, 0.21, -9.35, 4, 5); block(-2.26, -1.88, -9.62, -9.08, 'chest');

  // =========================================================================
  // 5. СТЕЛЛАЖ: свитки и банки пойманных звёзд (запад, z -13.0…-11.25)
  // =========================================================================
  const RX = WEST + 0.2, RZ = -12.12, RW = 1.7, RD = 0.4;
  for (const s of [-1, 1]) { kit.box('woodDark', RD, 2.3, 0.05, RX, 1.15, RZ + s * RW / 2, { uv: [0.2, 1.1] }); kit.star('#gold', 0.05, 0.01, RX + 0.01, 2.12, RZ + s * (RW / 2 + 0.031), { ry: s > 0 ? 0 : Math.PI }); }
  kit.box('woodDark', 0.03, 2.26, RW, WEST + 0.016, 1.15, RZ, { uv: [1.1, 0.8] }); kit.box('#mahogany', RD + 0.06, 0.06, RW + 0.14, RX + 0.02, 2.32, RZ);
  const SH = [0.1, 0.62, 1.1, 1.52, 1.94]; for (const y of SH) { kit.box('#walnut', RD - 0.03, 0.035, RW - 0.05, RX + 0.01, y, RZ); kit.box('#brass', 0.008, 0.02, RW - 0.06, RX + RD / 2, y, RZ); }
  // Нижние ярусы — соты со свитками
  for (let i = 1; i < 5; i++) kit.box('#walnut', RD - 0.05, 0.48, 0.022, RX, 0.36, RZ - RW / 2 + i * RW / 5);
  const RIB = ['clothRed', 'clothBlue', 'clothPurple', 'clothGreen', 'waxGold'];
  for (let c = 0; c < 5; c++) for (let j = 0; j < 7; j++) { if (rng() < 0.12) continue; const row = Math.floor(j / 3), col = j % 3, r = 0.034 + rng() * 0.012; scroll(RX + 0.02 + rng() * 0.05, 0.16 + row * 0.095, RZ - RW / 2 + (c + 0.5) * RW / 5 + (col - 1) * 0.095, 0.33, 'x', r, RIB[(c + j) % 5]); }
  bookRow(WEST + 0.04, 1, 0.64, RZ - 0.8, RZ - 0.02, 0.24); scroll(RX, 0.67, RZ + 0.15, 0.3, 'x', 0.03); scroll(RX, 0.67, RZ + 0.23, 0.3, 'x', 0.03, 'clothBlue'); scroll(RX, 0.725, RZ + 0.19, 0.3, 'x', 0.03, 'clothGreen');
  kit.box('#ebony', 0.2, 0.16, 0.24, RX + 0.04, 0.72, RZ + 0.55); kit.box('#gold', 0.01, 0.05, 0.05, RX + 0.144, 0.74, RZ + 0.55); // шкатулка линз
  const STARS = ['star', 'starBlue', 'starRose', 'starMint', 'starHot'];
  const jar = (x, y, z, r, h, c, n = 1) => { // банка: стекло, пробка, бечёвка, звезда внутри
    kit.lathe('%glassClear', [[r * 0.9, 0], [r, 0.02], [r, h * 0.78], [r * 0.68, h * 0.9], [r * 0.7, h]], x, y, z, { seg: 9 }); kit.cyl('#cork', r * 0.62, r * 0.58, 0.03, x, y + h + 0.008, z, { seg: 8 }); kit.torus('#rope', r * 0.7, 0.006, x, y + h * 0.92, z, { rx: Math.PI / 2, tubular: 9, radial: 3 }); kit.cyl('#glassBlue', r * 0.92, r * 0.92, 0.008, x, y + 0.005, z, { seg: 9 });
    for (let i = 0; i < n; i++) kit.star('*' + (n > 1 ? STARS[(i + 1) % 5] : c), r * (n > 1 ? 0.28 : 0.5), 0.012, x + (n > 1 ? (rng() - 0.5) * r : 0), y + h * (n > 1 ? 0.15 + i * 0.6 / n : 0.42), z + (n > 1 ? (rng() - 0.5) * r : 0), { ry: Math.PI / 2 + (rng() - 0.5), rz: rng() });
    kit.box('#paper', 0.003, 0.03, 0.045, x + r + 0.001, y + h * 0.16, z);
  };
  [[1, -0.68, 0.06, 0.18, 0], [1, -0.48, 0.075, 0.24, 1], [1, -0.27, 0.055, 0.16, 2], [1, 0.36, 0.06, 0.2, 3], [1, 0.55, 0.07, 0.25, 0, 5], [1, 0.72, 0.05, 0.15, 1], [2, -0.7, 0.07, 0.22, 3], [2, 0.12, 0.05, 0.16, 2], [2, 0.28, 0.065, 0.2, 0], [2, 0.7, 0.055, 0.18, 4]].forEach(([s, z, r, h, c, n]) => jar(RX + 0.05 + rng() * 0.03, SH[s + 1] + 0.018, RZ + z, r, h, STARS[c], n || 1));
  bookRow(WEST + 0.04, 1, SH[3] + 0.018, RZ - 0.58, RZ + 0.0, 0.2); bookRow(WEST + 0.04, 1, SH[3] + 0.018, RZ + 0.4, RZ + 0.6, 0.2);
  bookRow(WEST + 0.04, 1, SH[4] + 0.018, RZ - 0.8, RZ - 0.3, 0.22); kit.sphere('#bone', 0.075, RX + 0.02, 2.04, RZ - 0.12, { ws: 9, hs: 7, sx: 1.15 }); for (const s of [-1, 1]) kit.sphere('#black', 0.021, RX + 0.092, 2.05, RZ - 0.12 + s * 0.029, { ws: 6, hs: 4 }); kit.box('#bone', 0.07, 0.035, 0.07, RX + 0.05, 1.98, RZ - 0.12);
  kit.lathe('#copper', [[0.05, 0], [0.07, 0.08], [0.03, 0.17], [0.045, 0.22]], RX, 1.96, RZ + 0.15, { seg: 9 }); bookRow(WEST + 0.04, 1, SH[4] + 0.018, RZ + 0.3, RZ + 0.8, 0.22);
  scroll(RX, 2.39, RZ - 0.3, 0.9, 'z', 0.045, 'clothBlue'); scroll(RX + 0.08, 2.39, RZ + 0.45, 0.6, 'z', 0.035); stack(RX, 2.35, RZ + 0.05, 2, 1);
  // Главная банка: звезда в ней живая
  const HJ = [RX + 0.07, SH[2] + 0.018, RZ + 0.04]; jar(HJ[0], HJ[1], HJ[2], 0.095, 0.3, 'star', 0);
  const pet = kit.dyn(group, 'caught-star', HJ[0], HJ[1] + 0.13, HJ[2], (k) => { k.star('*starHot', 0.055, 0.016, 0, 0, 0, { ry: Math.PI / 2 }); }), petGlow = createGlow(kit.mats, HJ[0], HJ[1] + 0.13, HJ[2], 0.7, 0.5, 'warm');
  const rackGlow = createGlow(kit.mats, RX + 0.32, 1.45, RZ - 0.1, 1.5, 0.1, 'cold'); group.add(petGlow, rackGlow);
  block(-2.26, -1.84, -13.0, -11.24, 'rack');
  spot({ id: 'observatory-jar', verb: 'Постучать', label: 'по банке со звездой', point: [-1.95, 1.27, -12.08], sound: 'glassTing',
    lines: [
      'Звезда просыпается, делает круг под потолком и возвращается. Дома теплее.',
      'На крышке дырочки для воздуха. Звёздам он не нужен, но жест приятный.',
      'Этикетка: «Поймана в августе. Отпустить, когда попросится». Не просится.',
      'Соседние банки завистливо мерцают.',
    ], onUse: () => { jarT = 0; } });

  // =========================================================================
  // 6. ГЛОБУС ЗВЁЗДНОГО НЕБА (-1.72, -13.8)
  // =========================================================================
  const GX = -1.68, GZ = -13.85, GY = 0.98;
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.785, c = Math.cos(a), s = Math.sin(a); kit.lathe('#mahogany', [[0.022, 0], [0.03, 0.1], [0.02, 0.3], [0.034, 0.5], [0.024, 0.88]], GX + c * 0.32, 0, GZ + s * 0.32, { seg: 7 }); kit.beam('#mahogany', GX, 0.24, GZ, GX + c * 0.32, 0.24, GZ + s * 0.32, 0.03); }
  kit.cyl('#walnut', 0.08, 0.08, 0.04, GX, 0.25, GZ, { seg: 9 }); kit.rod('#brass', GX, 0.26, GZ, GX, GY - 0.33, GZ, 0.02, 6);
  kit.addGeo('#mahogany', new THREE.RingGeometry(0.335, 0.42, 24), { x: GX, y: 0.905, z: GZ, rx: -Math.PI / 2 }); kit.cyl('#mahogany', 0.42, 0.42, 0.04, GX, 0.884, GZ, { seg: 24, open: true }); kit.torus('#gold', 0.4, 0.008, GX, 0.909, GZ, { rx: Math.PI / 2, tubular: 24, radial: 3 });
  const globe = kit.dyn(group, 'sky-globe', GX, GY, GZ, (k) => { k.sphere('@skyGlobe', 0.3, 0, 0, 0, { ws: 18, hs: 12 }); k.rod('#gold', 0, -0.33, 0, 0, 0.34, 0, 0.012, 5); }); globe.rotation.order = 'ZYX'; globe.rotation.z = 0.38; // наклон оси поверх вращения
  kit.torus('#brass', 0.33, 0.013, GX, GY, GZ, { tubular: 28, radial: 5 });
  block(-2.06, -1.3, -14.23, -13.47, 'globe');
  spot({ id: 'observatory-globe', verb: 'Крутить', label: 'глобус звёздного неба', point: [-1.42, 1.12, -13.72], sound: 'globeSpin',
    lines: [
      'Небо делает полный оборот. Созвездия держатся за руки, чтобы не упасть.',
      'Кто-то подписал пустое место: «Здесь будет утро».',
      'Глобус останавливается той же стороной. Той, где кот.',
    ], onUse: () => { globeV = 5; } });

  // =========================================================================
  // 7. ВОСТОЧНАЯ СТЕНА: книжный шкаф, часы-солнце, чайный уголок, метеорит
  // =========================================================================
  { // Шкаф z -7.0…-5.85
    const z = -6.42, w = 1.14, x = EAST - 0.19; for (const s of [-1, 1]) kit.box('woodDark', 0.38, 2.7, 0.05, x, 1.35, z + s * w / 2, { uv: [0.2, 1.3] }); kit.box('woodDark', 0.03, 2.66, w, EAST - 0.016, 1.35, z, { uv: [1.3, 0.5] }); kit.box('#mahogany', 0.45, 0.07, w + 0.14, x - 0.02, 2.73, z);
    [0.1, 0.56, 1.0, 1.42, 1.84, 2.26].forEach((y, i) => { kit.box('#walnut', 0.35, 0.035, w - 0.05, x - 0.01, y, z); if (i !== 3) bookRow(EAST - 0.05, -1, y + 0.018, z - 0.53, z + (i === 1 ? 0.1 : i === 4 ? 0.2 : 0.53), 0.22); });
    kit.lathe('#porcelain', [[0.05, 0], [0.09, 0.07], [0.04, 0.18], [0.05, 0.21]], x - 0.02, 1.86, z + 0.38, { seg: 10 }); for (let i = 0; i < 4; i++) kit.rod('#moss', x - 0.02, 2.02, z + 0.38, x - 0.06 + i * 0.03, 2.2, z + 0.32 + (i % 2) * 0.12, 0.005, 3);
    kit.cyl('#brass', 0.07, 0.08, 0.02, x - 0.03, 1.45, z - 0.35, { seg: 10 }); kit.torus('#brass', 0.09, 0.008, x - 0.03, 1.57, z - 0.35, { ry: 1.2, tubular: 16, radial: 4 }); kit.torus('#gold', 0.08, 0.006, x - 0.03, 1.57, z - 0.35, { ry: 0.2, rx: 0.5, tubular: 16, radial: 4 }); kit.sphere('#plBlue', 0.035, x - 0.03, 1.57, z - 0.35, { ws: 8, hs: 6 });
    for (let i = 0; i < 5; i++) { const c = ['glassBlue', 'glassRose', 'glassGreen', 'glassClear', 'glassBrown'][i], zz = z - 0.12 + i * 0.13, h = 0.1 + (i % 3) * 0.035; kit.cyl('#' + c, 0.034, 0.04, h, x - 0.03, 1.438 + h / 2, zz, { seg: 8 }); kit.cyl('#cork', 0.017, 0.017, 0.03, x - 0.03, 1.445 + h, zz, { seg: 6 }); }
    kit.box('#leatherRed', 0.26, 0.13, 0.3, x - 0.02, 0.643, z + 0.32); kit.box('#brass', 0.01, 0.03, 0.05, x - 0.155, 0.66, z + 0.32); stack(x, 2.77, z + 0.2, 4, 3); scroll(x, 2.81, z - 0.25, 0.42, 'z', 0.04);
    block(1.78, 2.2, -7.02, -5.82, 'bookcase');
  }
  // За створкой двери: метла, ящик со свёрнутыми картами, стопка
  kit.box('#oak', 0.42, 0.4, 0.42, 1.9, 0.2, -4.1); kit.box('#black', 0.36, 0.01, 0.36, 1.9, 0.4, -4.1); for (const s of [-1, 1]) kit.box('#walnut', 0.44, 0.05, 0.44, 1.9, 0.2 + s * 0.15, -4.1); for (let i = 0; i < 6; i++) { const a = i * 1.05; kit.rod(i % 3 ? '#paper' : '#paperOld', 1.9 + Math.cos(a) * 0.08, 0.2, -4.1 + Math.sin(a) * 0.08, 1.9 + Math.cos(a) * 0.17, 0.85 + (i % 3) * 0.12, -4.1 + Math.sin(a) * 0.17, 0.028, 7); }
  kit.rod('#oak', 1.98, 0.3, -4.72, 2.16, 1.6, -4.72, 0.014, 5); kit.lathe('#pine', [[0.11, 0], [0.09, 0.16], [0.03, 0.32]], 1.96, 0, -4.72, { seg: 8 }); block(1.66, 2.2, -4.85, -3.86, 'maps');
  // Солнечный диск на стене над пюпитром и полка с моделями
  kit.cyl('#brassDark', 0.4, 0.4, 0.03, EAST - 0.016, 2.25, -9.6, { rz: Math.PI / 2, seg: 24 }); const dial = kit.dyn(group, 'sun-dial', EAST - 0.036, 2.25, -9.6, (k) => k.plane('@sunDial', 0.74, 0.74, 0, 0, 0, { ry: -Math.PI / 2 })); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; kit.cone('#gold', 0.035, 0.11, EAST - 0.016, 2.25 + Math.cos(a) * 0.45, -9.6 + Math.sin(a) * 0.45, { rx: a, seg: 4 }); }
  { // Чайный столик (1.75, -10.95) с табуретом
    const x = 1.78, z = -10.95; kit.cyl('#oak', 0.27, 0.27, 0.03, x, 0.62, z, { seg: 14 }); kit.torus('#brassDark', 0.27, 0.012, x, 0.62, z, { rx: Math.PI / 2, tubular: 14, radial: 4 }); kit.lathe('#walnut', [[0.16, 0], [0.05, 0.08], [0.035, 0.3], [0.05, 0.5], [0.1, 0.6]], x, 0, z, { seg: 8 });
    kit.cyl('#clothCream', 0.2, 0.2, 0.005, x, 0.6385, z, { seg: 12 }); kit.lathe('#porcelain', [[0.04, 0], [0.085, 0.05], [0.08, 0.1], [0.04, 0.135], [0, 0.14]], x + 0.08, 0.642, z - 0.07, { seg: 10 }); kit.sphere('#gold', 0.014, x + 0.08, 0.79, z - 0.07, { ws: 6, hs: 4 }); kit.rod('#porcelain', x + 0.15, 0.7, z - 0.07, x + 0.21, 0.75, z - 0.09, 0.012, 5); kit.torus('#porcelain', 0.035, 0.008, x + 0.08, 0.71, z + 0.025, { ry: Math.PI / 2, tubular: 8, radial: 4 });
    kit.cyl('#porcelain', 0.06, 0.045, 0.01, x - 0.1, 0.647, z + 0.05, { seg: 10 }); kit.lathe('#porcelain', [[0.022, 0], [0.036, 0.03], [0.04, 0.055]], x - 0.1, 0.652, z + 0.05, { seg: 10 }); kit.cyl('#tea', 0.035, 0.035, 0.004, x - 0.1, 0.698, z + 0.05, { seg: 10 }); kit.torus('#porcelain', 0.017, 0.005, x - 0.145, 0.682, z + 0.05, { tubular: 7, radial: 3 }); kit.rod('#steel', x - 0.13, 0.656, z + 0.1, x - 0.05, 0.656, z + 0.11, 0.004, 3);
    kit.star('#pine', 0.03, 0.014, x + 0.02, 0.65, z + 0.16, { rx: -Math.PI / 2 }); kit.star('#pine', 0.03, 0.014, x - 0.03, 0.65, z + 0.19, { rx: -Math.PI / 2, rz: 0.5 }); block(1.51, 2.06, -11.22, -10.68, 'tea');
    kit.cyl('#mahogany', 0.16, 0.16, 0.04, 1.86, 0.44, -11.52, { seg: 10 }); kit.cyl('#clothNavy', 0.15, 0.155, 0.035, 1.86, 0.477, -11.52, { seg: 10 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; kit.rod('#mahogany', 1.86 + Math.cos(a) * 0.09, 0.42, -11.52 + Math.sin(a) * 0.09, 1.86 + Math.cos(a) * 0.15, 0, -11.52 + Math.sin(a) * 0.15, 0.016, 5); } block(1.7, 2.02, -11.68, -11.36, 'stool2');
    // Полка над столиком: модель кометы, телескоп-малыш, совёнок
    kit.box('#walnut', 0.2, 0.03, 0.95, EAST - 0.1, 1.55, -11.1); for (const s of [-1, 1]) kit.beam('#walnut', EAST - 0.01, 1.36, -11.1 + s * 0.36, EAST - 0.17, 1.53, -11.1 + s * 0.36, 0.025);
    kit.sphere('#plRed', 0.055, EAST - 0.1, 1.63, -11.42, { ws: 9, hs: 6 }); kit.torus('#brass', 0.075, 0.006, EAST - 0.1, 1.63, -11.42, { rx: 1.2, tubular: 14, radial: 3 }); kit.sphere('#clothBrown', 0.055, EAST - 0.1, 1.625, -11.12, { ws: 8, hs: 7, sy: 1.2 }); for (const s of [-1, 1]) { kit.sphere('#bone', 0.02, EAST - 0.148, 1.655, -11.12 + s * 0.02, { ws: 6, hs: 4, sx: 0.5 }); kit.sphere('#black', 0.009, EAST - 0.158, 1.655, -11.12 + s * 0.02, { ws: 5, hs: 3 }); kit.cone('#clothBrown', 0.014, 0.035, EAST - 0.1, 1.7, -11.12 + s * 0.03, { seg: 4 }); }
    bookRow(EAST - 0.02, -1, 1.565, -10.98, -10.68, 0.15); kit.plane('@constGhost', 0.36, 0.36, EAST - 0.027, 2.1, -11.3, { ry: -Math.PI / 2 }); kit.box('#gold', 0.02, 0.42, 0.42, EAST - 0.012, 2.1, -11.3);
  }
  { // Упавшая звезда под стеклянным колпаком (1.7, -13.7)
    const x = 1.68, z = -13.75; kit.cyl('#walnut', 0.27, 0.3, 0.1, x, 0.05, z, { seg: 8 }); kit.cyl('#clothNavy', 0.2, 0.25, 0.74, x, 0.47, z, { seg: 8 }); kit.cyl('#gold', 0.255, 0.255, 0.02, x, 0.84, z, { seg: 8 }); kit.cyl('#ebony', 0.24, 0.24, 0.05, x, 0.875, z, { seg: 12 });
    kit.crystal('#meteor', 0.12, 0.2, x, 0.99, z, { rz: 0.4, ry: 0.5, detail: 1 }); for (const [a, b, c, s] of [[0.07, 0.05, 0.07, 0.022], [-0.08, 0.02, 0.06, 0.018], [0.01, 0.09, 0.05, 0.02], [-0.03, -0.03, 0.1, 0.016]]) kit.crystal('*starMint', s, s * 2.6, x + a, 0.99 + b, z + c, { rz: a * 9 });
    kit.lathe('%glassClear', [[0.18, 0], [0.18, 0.2], [0.13, 0.31], [0.04, 0.36], [0, 0.365]], x, 0.9, z, { seg: 12 }); kit.sphere('#gold', 0.022, x, 1.28, z, { ws: 7, hs: 5 }); block(1.42, 1.94, -14.02, -13.48, 'meteor');
  }
  const meteorGlow = createGlow(kit.mats, 1.68, 1.02, -13.75, 0.8, 0.35, 'cold'); group.add(meteorGlow);
  spot({ id: 'observatory-meteor', verb: 'Коснуться', label: 'стеклянного колпака', point: [1.6, 1.08, -13.68], sound: 'starChime',
    lines: [
      'Камень под стеклом тихо звенит. Он всё ещё падает, просто очень медленно.',
      'Подпись: «Найдена во дворе. Просила не загадывать лишнего».',
      'Зелёные искры складываются в узор кошачьей лапы. Совпадение, конечно.',
    ], onUse: () => { meteorT = 0; } });
  // Большие карты в рамах, полка с линзами, паутина под карнизом
  const framed = (pic, x, y, z, w, h, dir) => { kit.box('#mahogany', 0.03, h + 0.1, w + 0.1, x + dir * 0.016, y, z); kit.box('#gold', 0.008, h + 0.03, w + 0.03, x + dir * 0.034, y, z); kit.plane('@' + pic, w, h, x + dir * 0.043, y, z, { ry: dir * Math.PI / 2 }); };
  framed('starChart', EAST, 1.95, -8.15, 1.2, 0.8, -1); framed('skyGlobe', EAST, 2.35, -13.1, 1.3, 0.65, -1); framed('mapParch', WEST, 1.95, -13.95, 0.6, 0.45, 1);
  kit.box('#walnut', 0.18, 0.03, 1.2, EAST - 0.09, 1.62, -13.1); for (const s of [-1, 1]) kit.beam('#walnut', EAST - 0.01, 1.42, -13.1 + s * 0.45, EAST - 0.15, 1.6, -13.1 + s * 0.45, 0.025);
  for (let i = 0; i < 4; i++) { const z = -13.55 + i * 0.17, q = 0.045 + i * 0.012; kit.torus('#brass', q, 0.008, EAST - 0.09, 1.65 + q, z, { ry: 1.2, tubular: 14, radial: 4 }); kit.cyl('%glassBlue', q, q, 0.008, EAST - 0.09, 1.65 + q, z, { rx: Math.PI / 2, ry: 1.2, seg: 12 }); kit.box('#ebony', 0.07, 0.016, 0.05, EAST - 0.09, 1.643, z); }
  bookRow(EAST - 0.01, -1, 1.635, -12.86, -12.55, 0.15);
  kit.at(EAST - 0.012, 4.82, -14.585, 0, (k) => k.plane('@cobweb', 1.0, 1.0, -0.5, -0.5, 0, { ry: Math.PI })); kit.at(WEST + 0.012, 4.82, -14.585, 0, (k) => k.plane('@cobweb', 0.8, 0.8, 0.4, -0.4, 0)); kit.plane('@cobweb', 0.7, 0.7, EAST - 0.012, 4.46, -4.75, { ry: -Math.PI / 2 }); kit.plane('@cobweb', 0.42, 0.42, 1.965, 2.48, -7.04, { ry: Math.PI });
  stack(2.0, 0, -12.4, 7, 1); stack(1.76, 0, -12.62, 4, 4); kit.plane('@mapParch', 0.36, 0.27, 1.62, 0.006, -12.15, { rx: -Math.PI / 2, rz: 0.6 }); block(1.6, 2.2, -12.8, -12.22, 'books');
  stack(-1.05, 0, -14.2, 5, 6); scroll(-0.78, 0.036, -14.2, 0.5, 'x', 0.035); block(-1.24, -0.6, -14.4, -14.0, 'books2');

  // =========================================================================
  // 8. ПОДВЕСНЫЕ ЗВЁЗДЫ И ПЛАНЕТЫ: четыре «занавеса» на балках
  // =========================================================================
  const HANG = [ // [ось z, высота крепления, [[x, длина, вид, размер], …]]
    [-5.42, 4.765, [[-1.75, 1.5, 'star', 0.13], [-1.2, 1.05, 'moon', 0.13], [-0.55, 1.75, 'paper', 0.1], [0.15, 1.2, 'plSand', 0.09], [0.75, 1.6, 'gold', 0.11], [1.45, 1.1, 'paper', 0.14]]],
    [-6.5, 4.765, [[-1.45, 1.75, 'paper', 0.11], [-0.85, 1.25, 'plRed', 0.1], [-0.2, 1.65, 'gold', 0.12], [0.45, 1.0, 'paper', 0.13], [1.2, 1.45, 'plJade', 0.08]]],
    [-10.4, 4.955, [[-1.6, 1.3, 'gold', 0.12], [-0.85, 1.75, 'paper', 0.12], [0.1, 1.45, 'crescent', 0.15], [0.9, 1.95, 'paper', 0.1], [1.6, 1.35, 'plViolet', 0.1]]],
    [-11.8, 4.955, [[-1.3, 1.9, 'paper', 0.1], [-0.55, 1.4, 'plBlue', 0.09], [0.85, 1.55, 'gold', 0.1], [1.55, 2.0, 'paper', 0.12]]],
  ];
  const mobiles = HANG.map(([z, y, list], n) => kit.dyn(group, 'hanging-stars', 0, y, z, (k) => {
    for (const [x, len, kind, s] of list) {
      k.box('#rope', 0.008, len, 0.008, x, -len / 2, 0); k.sphere('#brass', 0.014, x, -len * 0.55, 0, { ws: 5, hs: 4 });
      if (kind === 'crescent') { for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475, w = Math.cos(a * 0.72) * 0.055 + 0.012; k.box('#gold', w, 0.085, 0.03, x + 0.08 - Math.cos(a) * s, -len - s + Math.sin(a) * s, 0, { rz: -a }); } }
      else if (kind.startsWith('pl') || kind === 'moon') { k.sphere('#' + kind, s, x, -len - s, 0, { ws: 9, hs: 7 }); if (kind === 'plSand') k.torus('#gold', s * 1.6, 0.007, x, -len - s, 0, { rx: 1.25, tubular: 16, radial: 3 }); }
      else k.star(kind === 'gold' ? '#gold' : kind === 'star' ? '#clothCream' : '#paper', s, 0.014, x, -len - s * 0.95, 0, { ry: x * 1.7 + n, points: s > 0.12 ? 6 : 5 });
    }
  }));
  for (const [z, y] of [[-10.4, 4.94], [-11.8, 4.94]]) kit.rod('#brassDark', -1.7, y, z, 1.7, y, z, 0.012, 5);
  spot({ id: 'observatory-stars', verb: 'Качнуть', label: 'бумажные звёзды', point: [-0.55, 2.7, -5.42], range: 2.85, sound: 'starChime',
    lines: [
      'Бумажные звёзды качаются и шуршат. Настоящие снаружи делают вид, что им всё равно.',
      'На одной звезде детской рукой: «Чтобы дедушка Мартин не боялся темноты».',
      'Звёзды вырезаны из старых счетов за свечи. Очень длинных счетов.',
    ], onUse: () => { chimeT = 0; } });

  function update(dt, time) {
    caseT += dt; caseK = damp(caseK, caseT < 5 ? 1 : 0, caseT < 5 ? 4 : 3, dt); lid.rotation.z = caseK * 1.75;
    lanternGlow.material.opacity = 0.5 * caseK * (0.85 + 0.15 * Math.sin(time * 8)); lantern.rotation.x = Math.sin(time * 1.1) * 0.025 + Math.sin(caseT * 5) * 0.12 * Math.exp(-Math.min(caseT, 9) * 0.8);
    globeV = damp(globeV, 0.05, 0.9, dt); globeA += globeV * dt; globe.rotation.y = globeA;
    // Живая звезда: дрожит в банке, а после стука облетает комнату
    jarT += dt; const f = jarT < 5 ? Math.sin(clamp(jarT / 5, 0, 1) * Math.PI) : 0, e = smooth01(f), a = jarT * 2.6;
    const lift = smooth01(clamp(Math.min(jarT, 5 - jarT) / 0.8, 0, 1)) * (jarT < 5 ? 1 : 0); // сначала вверх из горлышка
    pet.position.set(HJ[0] + e * (1.15 + Math.cos(a) * 0.55), HJ[1] + 0.13 + Math.sin(time * 1.7) * 0.018 + lift * 0.3 + e * (0.5 + Math.sin(a * 1.3) * 0.25), HJ[2] + e * Math.sin(a) * 0.8);
    pet.rotation.y = time * (0.8 + e * 3); petGlow.position.copy(pet.position); petGlow.material.opacity = 0.42 + 0.1 * Math.sin(time * 2.7) + e * 0.35; rackGlow.material.opacity = 0.09 + 0.02 * Math.sin(time * 0.9);
    meteorT += dt; meteorGlow.material.opacity = 0.26 + 0.07 * Math.sin(time * 1.3) + (meteorT < 4 ? Math.exp(-meteorT) * 0.7 * (0.7 + 0.3 * Math.sin(meteorT * 14)) : 0);
    chimeT += dt; const kick = chimeT < 9 ? Math.exp(-chimeT * 0.45) : 0;
    for (let i = 0; i < mobiles.length; i++) { mobiles[i].rotation.x = Math.sin(time * 0.62 + i * 1.7) * 0.016 + Math.sin(chimeT * 2.4 - i * 0.6) * 0.15 * kick; mobiles[i].rotation.z = Math.sin(time * 0.41 + i) * 0.006; }
    dial.rotation.x = time * 0.03;
    bedT += dt; cover.scale.y = 1 + Math.sin(time * 1.5) * 0.06 + (bedT < 2 ? Math.sin(bedT * 9) * 0.18 * Math.exp(-bedT * 1.8) : 0);
  }
  return { update, api: { openSuitcase() { caseT = 0; }, wakeStar() { jarT = 0; }, spinGlobe() { globeV = 5; }, swayStars() { chimeT = 0; }, pulseMeteor() { meteorT = 0; } } };
}
