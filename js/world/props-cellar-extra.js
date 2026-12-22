// miniGhost · js/world/props-cellar-extra.js
// Дальняя часть Винного погреба: старый пресс, замурованная ниша с черепом, детский уголок с рисунком,
// решётка со светом снизу, капель и лужа, цепи, дверца мышиной норы, ящики, мешки, грибы и паутина.
import * as THREE from 'three';
import { clamp, damp, smooth01, createGlow } from './kit.js';

const TAU = Math.PI * 2;
const WEST = -2.26, EAST = 2.26, SOUTH = 13.2;

export function buildCellarExtras({ kit, group, block, spot, flame, candleStub, rng, bottle }) {
  let pressT = 99, pressK = 0, chainT = 99, drawT = 99, skullT = 99, mouseT = 99, mouseK = 0, grateT = 99, dripT = 1.2;

  // =========================================================================
  // 1. СТАРЫЙ ПРЕСС (1.6, 11.6)
  // =========================================================================
  const PX = 1.62, PZ = 11.6;
  kit.box('woodDark', 0.92, 0.12, 0.86, PX, 0.17, PZ, { uv: [0.46, 0.4] }); for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('woodDark', 0.13, 0.11, 0.13, PX + a * 0.36, 0.055, PZ + b * 0.32);
  for (const s of [-1, 1]) { kit.box('woodDark', 0.13, 1.5, 0.13, PX, 0.98, PZ + s * 0.42, { uv: [0.07, 0.75] }); kit.beam('woodDark', PX + 0.38, 0.24, PZ + s * 0.42, PX + 0.05, 0.75, PZ + s * 0.42, 0.07); for (const y of [0.32, 1.52]) kit.box('#iron', 0.145, 0.05, 0.145, PX, y, PZ + s * 0.42); }
  kit.box('woodDark', 0.2, 0.19, 1.08, PX, 1.7, PZ, { uv: [0.54, 0.1] }); kit.cyl('#iron', 0.075, 0.075, 0.21, PX, 1.7, PZ, { seg: 8 });
  kit.cyl('#oak', 0.37, 0.39, 0.05, PX, 0.255, PZ, { seg: 16 }); kit.torus('#oak', 0.37, 0.022, PX, 0.29, PZ, { rx: Math.PI / 2, tubular: 16, radial: 4 }); kit.cyl('#wine', 0.355, 0.355, 0.006, PX, 0.284, PZ, { seg: 16 });
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; kit.box('#pine', 0.022, 0.5, 0.062, PX + Math.cos(a) * 0.29, 0.55, PZ + Math.sin(a) * 0.29, { ry: -a }); } for (const y of [0.37, 0.55, 0.74]) kit.cyl('#iron', 0.306, 0.306, 0.028, PX, y, PZ, { seg: 18, open: true });
  kit.cyl('#plViolet', 0.27, 0.27, 0.3, PX, 0.5, PZ, { seg: 12 }); for (let i = 0; i < 16; i++) { const a = i * 2.4, q = 0.05 + (i % 4) * 0.055; kit.sphere('#plViolet', 0.03, PX + Math.cos(a) * q, 0.655, PZ + Math.sin(a) * q, { ws: 6, hs: 4 }); }
  const screw = kit.dyn(group, 'press-screw', PX, 0, PZ, (k) => { // винт с рукоятью и прижимной плитой
    k.cyl('#oak', 0.26, 0.26, 0.06, 0, 0.83, 0, { seg: 14 }); k.box('#walnut', 0.44, 0.05, 0.1, 0, 0.885, 0); k.cyl('#steel', 0.034, 0.034, 1.12, 0, 1.46, 0, { seg: 9 });
    for (let i = 0; i < 17; i++) k.torus('#iron', 0.036, 0.008, 0, 0.98 + i * 0.062, 0, { rx: Math.PI / 2 + 0.12, tubular: 9, radial: 3 });
    k.sphere('#iron', 0.055, 0, 2.03, 0, { ws: 8, hs: 6 }); k.rod('#oak', -0.36, 2.03, 0, 0.36, 2.03, 0, 0.02, 6); for (const s of [-1, 1]) k.sphere('#oak', 0.034, s * 0.36, 2.03, 0, { ws: 6, hs: 5 });
  });
  kit.box('#oak', 0.24, 0.03, 0.09, PX - 0.5, 0.245, PZ, { rz: 0.18 }); // жёлоб и плошка
  kit.lathe('#brick', [[0.07, 0], [0.12, 0.05], [0.13, 0.1]], PX - 0.6, 0, PZ, { seg: 11 }); kit.cyl('#wine', 0.115, 0.115, 0.004, PX - 0.6, 0.075, PZ, { seg: 11 });
  block(PX - 0.47, PX + 0.47, PZ - 0.5, PZ + 0.5, 'press'); block(PX - 0.73, PX - 0.47, PZ - 0.13, PZ + 0.13, 'press-bowl');
  spot({ id: 'cellar-press', verb: 'Повернуть', label: 'винт старого пресса', point: [1.45, 1.0, 11.6], sound: 'stoneGrind',
    lines: [
      'Пресс вздыхает и отжимает из воздуха чуть-чуть позапрошлого лета.',
      'Виноград всё ещё свежий. Время здесь тоже кто-то разлил по бутылкам.',
      'На рукояти засечки — рост поварят. Последняя совсем низкая.',
      'Скрип такой, что наверху заворочались мыши.',
    ], onUse: () => { pressT = 0; } });

  // =========================================================================
  // 2. ЗАМУРОВАННАЯ АРКА-НИША в южной стене: череп и свечи
  // =========================================================================
  const NZ = SOUTH - 0.12, SILL = 0.74;
  kit.box('stone', 1.5, 0.14, 0.34, 0, 0.07, SOUTH - 0.17, { uv: [0.75, 0.07] });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) kit.box(i % 2 ? 'stoneLight' : 'stone', 0.19 + (i % 2) * 0.05, 0.25, 0.24, s * (0.56 + (i % 2) * 0.012), 0.265 + i * 0.253, NZ, { uv: [0.13, 0.13] });
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; kit.box(i === 4 ? 'stoneLight' : i % 2 ? 'stone' : 'stoneLight', 0.21, 0.2, i === 4 ? 0.29 : 0.24, Math.cos(a) * 0.55, 1.15 + Math.sin(a) * 0.5, NZ - (i === 4 ? 0.02 : 0), { rz: a, uv: [0.1, 0.1] }); }
  // Кладка: ровные ряды и вынутые кирпичи наверху
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
    const y = 0.185 + r * 0.082, w = 0.18, x = -0.39 + c * 0.19 + (r % 2 ? 0.05 : -0.04); if (Math.abs(x) > 0.44 || (r === 6 && (c === 1 || c === 3))) continue;
    kit.box('#brick', w - 0.008, 0.074, 0.16 + rng() * 0.012, x, y, SOUTH - 0.085 + (rng() - 0.5) * 0.012, { rz: (rng() - 0.5) * 0.03 });
  }
  kit.box('#stoneDark', 0.92, 0.58, 0.12, 0, 0.42, SOUTH - 0.06); kit.box('stoneLight', 0.96, 0.035, 0.24, 0, SILL - 0.0175, SOUTH - 0.12, { uv: [0.48, 0.1] });
  kit.addGeo('*night', new THREE.CircleGeometry(0.46, 12, 0, Math.PI), { x: 0, y: 1.14, z: SOUTH - 0.01, ry: Math.PI }); kit.plane('*night', 0.92, 0.41, 0, 0.94, SOUTH - 0.01, { ry: Math.PI });
  const skull = kit.dyn(group, 'niche-skull', 0, SILL + 0.018, SOUTH - 0.13, (k) => { // смотрит на север (-Z)
    k.sphere('#bone', 0.082, 0, 0.095, 0.012, { ws: 11, hs: 8, sz: 1.12, sx: 0.95 }); k.box('#bone', 0.085, 0.05, 0.07, 0, 0.04, -0.035); k.box('#bone', 0.07, 0.022, 0.06, 0, 0.011, -0.035); for (const s of [-1, 1]) { k.sphere('#black', 0.022, s * 0.031, 0.083, -0.066, { ws: 7, hs: 5, sz: 0.6 }); k.sphere('#bone', 0.02, s * 0.052, 0.058, -0.05, { ws: 6, hs: 4 }); }
    k.cone('#black', 0.01, 0.02, 0, 0.055, -0.078, { seg: 3 }); for (let i = 0; i < 5; i++) k.box('#black', 0.003, 0.018, 0.004, -0.026 + i * 0.013, 0.026, -0.0705);
  });
  const eyes = kit.dyn(group, 'skull-eyes', 0, SILL + 0.101, SOUTH - 0.213, (k) => { for (const s of [-1, 1]) k.sphere('*starBlue', 0.008, s * 0.031, 0, 0, { ws: 6, hs: 4 }); }); eyes.visible = false;
  candleStub(-0.27, SILL, SOUTH - 0.13, 0.13, 0.026); candleStub(-0.18, SILL, SOUTH - 0.1, 0.06, 0.022, 'waxRed'); candleStub(0.24, SILL, SOUTH - 0.13, 0.08, 0.03); candleStub(0.33, SILL, SOUTH - 0.1, 0.16, 0.022, 'waxRed');
  for (const f of [flame(-0.27, SILL + 0.147, SOUTH - 0.13, 0.85, 0.75, 0.46), flame(0.24, SILL + 0.097, SOUTH - 0.13, 0.8, 0.7, 0.42)]) f.glow.position.z -= 0.16; // ореол не режется о стену
  kit.rod('#moss', 0.08, SILL + 0.008, SOUTH - 0.2, 0.17, SILL + 0.012, SOUTH - 0.19, 0.004, 4); kit.sphere('#clothRed', 0.02, 0.08, SILL + 0.018, SOUTH - 0.2, { ws: 6, hs: 5 }); kit.cyl('#gold', 0.018, 0.018, 0.004, -0.09, SILL + 0.003, SOUTH - 0.21, { seg: 8 }); kit.cyl('#gold', 0.018, 0.018, 0.004, -0.075, SILL + 0.008, SOUTH - 0.2, { seg: 8 });
  for (const [x, z, r] of [[0.42, 12.9, 0.4], [0.55, 12.82, 1.1], [-0.38, 12.86, 0.2]]) kit.box('#brick', 0.17, 0.075, 0.08, x, 0.0375, z, { ry: r }); // вынутые кирпичи
  block(-0.75, 0.75, SOUTH - 0.36, SOUTH, 'niche');
  spot({ id: 'cellar-niche', verb: 'Заглянуть', label: 'в замурованную нишу', point: [0, 0.86, 12.98], sound: 'ghostWhisper',
    lines: [
      'Череп смотрит с достоинством. Здесь его не прячут, здесь он дома.',
      'Табличка: «Первый Ключник. Просил не будить до праздника».',
      'Глазницы на миг наполняет синий свет. Череп подмигнул. Обоими глазами.',
      'Кладку разбирали изнутри. Очень аккуратно, кирпичик к кирпичику.',
    ], onUse: () => { skullT = 0; } });

  // =========================================================================
  // 3. ДЕТСКИЙ УГОЛОК (юго-запад): рисунок мелом, кубики, кукла-призрак
  // =========================================================================
  const drawing = kit.dyn(group, 'chalk-drawing', -1.42, 0.98, SOUTH - 0.008, (k) => k.plane('@chalkKid', 1.18, 0.76, 0, 0, 0, { ry: Math.PI }));
  kit.box('@quilt', 0.72, 0.014, 0.42, -1.36, 0.007, 12.93, { ry: 0.06 });
  const BL = ['plRed', 'plBlue', 'plSand', 'plJade', 'plViolet'];
  for (const [x, y, z, r, c] of [[-1.72, 0.06, 13.06, 0.2, 0], [-1.57, 0.06, 13.09, -0.1, 1], [-1.65, 0.17, 13.07, 0.35, 2], [-1.64, 0.28, 13.07, 0.1, 3], [-1.06, 0.06, 12.83, 0.7, 4], [-1.79, 0.06, 12.86, 0.9, 2]]) { kit.box('#' + BL[c], 0.11, 0.11, 0.11, x, y - 0.004, z, { ry: r }); kit.box('#waxWhite', 0.114, 0.055, 0.055, x, y - 0.004, z, { ry: r }); }
  kit.at(-1.28, 0.015, 13.03, Math.PI + 0.25, (k) => { // тряпичный призрак
    k.lathe('#clothCream', [[0.09, 0], [0.075, 0.08], [0.05, 0.16], [0.055, 0.21], [0.035, 0.26], [0, 0.275]], 0, 0, 0, { seg: 9 }); for (const s of [-1, 1]) { k.sphere('#black', 0.01, s * 0.022, 0.215, 0.049, { ws: 5, hs: 4 }); k.sphere('#clothCream', 0.024, s * 0.075, 0.12, 0.02, { ws: 6, hs: 4 }); } k.box('#clothRed', 0.07, 0.018, 0.012, 0, 0.165, 0.05); k.box('#clothRed', 0.018, 0.06, 0.01, 0.028, 0.135, 0.062);
  });
  kit.sphere('#clothRed', 0.065, -0.98, 0.065, 13.02, { ws: 9, hs: 7 }); kit.torus('#waxGold', 0.0655, 0.006, -0.98, 0.065, 13.02, { rx: 1, tubular: 12, radial: 3 }); for (const [x, z, c, r] of [[-1.16, 12.82, 'chalk', 0.4], [-1.22, 12.86, 'waxBlue', 1.3], [-1.45, 12.78, 'waxGold', 2.2], [-1.55, 12.83, 'chalk', 0.1]]) kit.cyl('#' + c, 0.008, 0.009, 0.05, x, 0.023, z, { rz: Math.PI / 2, ry: r, seg: 6 });
  kit.lathe('#steel', [[0, 0], [0.034, 0], [0.036, 0.07]], -1.46, 0.015, 12.99, { seg: 8 }); kit.at(-1.92, 0, 13.0, 0.5, (k) => { k.box('#pine', 0.2, 0.025, 0.2, 0, 0.2, 0); k.box('#pine', 0.2, 0.2, 0.022, 0, 0.32, -0.09); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('#pine', 0.025, 0.2, 0.025, a * 0.08, 0.1, b * 0.08); }); // крошечный стул
  block(-2.05, -1.5, 12.78, SOUTH, 'toys');
  spot({ id: 'cellar-drawing', verb: 'Рассмотреть', label: 'рисунок мелом', point: [-1.42, 0.95, SOUTH - 0.04], sound: 'chime',
    lines: [
      'Кот и призрак держатся за хвост. Призрак улыбается. Кот терпит.',
      'Внизу едва видно: «Я не боюсь темноты. Я в ней живу».',
      'Мел не стёрся за двести лет. Кто-то обводит линии каждую ночь.',
      'Солнце нарисовано с чужих слов: лучи разной длины, зато честные.',
    ], onUse: () => { drawT = 0; } });

  // =========================================================================
  // 4. РЕШЁТКА В ПОЛУ со светом снизу (0, 9.9) и ЛУЖА под капелью (-0.35, 6.55)
  // =========================================================================
  const GZ = 9.95;
  kit.box('*night', 0.8, 0.004, 0.8, 0, 0.006, GZ); kit.addGeo('*abyss', new THREE.CircleGeometry(0.34, 14), { x: 0.02, y: 0.012, z: GZ, rx: -Math.PI / 2 }); kit.addGeo('*abyssHi', new THREE.CircleGeometry(0.17, 11), { x: 0.05, y: 0.016, z: GZ + 0.04, rx: -Math.PI / 2 });
  for (const s of [-1, 1]) { kit.box('#stoneDark', 0.96, 0.03, 0.09, 0, 0.015, GZ + s * 0.435); kit.box('#stoneDark', 0.09, 0.03, 0.78, s * 0.435, 0.015, GZ); }
  for (let i = 0; i < 6; i++) kit.box('#iron', 0.026, 0.016, 0.8, -0.32 + i * 0.128, 0.032, GZ); for (const s of [-1, 0, 1]) kit.box('#rust', 0.8, 0.014, 0.03, 0, 0.0405, GZ + s * 0.24); for (const a of [-1, 1]) for (const b of [-1, 1]) kit.sphere('#rust', 0.02, a * 0.43, 0.033, GZ + b * 0.43, { ws: 6, hs: 4, sy: 0.5 });
  const grateGlow = createGlow(kit.mats, 0, 0.16, GZ, 1.15, 0.3, 'cold'); group.add(grateGlow);
  const deepEyes = kit.dyn(group, 'grate-eyes', -0.06, 0.02, GZ - 0.06, (k) => { for (const s of [-1, 1]) k.addGeo('*star', new THREE.CircleGeometry(0.026, 7), { x: s * 0.05, rx: -Math.PI / 2, sy: 0.7 }); }); deepEyes.visible = false;
  spot({ id: 'cellar-grate', verb: 'Заглянуть', label: 'под решётку', point: [0, 0.1, GZ], sound: 'waterDrip',
    lines: [
      'Внизу вода и тихий свет. Подземная река уносит всё, что в замке забыли.',
      'Из темноты смотрят два жёлтых глаза. Моргают. Уходят по делам.',
      'Кажется, там плывёт бумажный кораблик. С очень важным грузом: сухарём.',
    ], onUse: () => { grateT = 0; } });

  const WX = -0.35, WZ = 6.55, DROP_Y = 2.56;
  { // лужа неправильной формы: глубокое пятно и тонкая плёнка
    const blob = (r, y, key, seed) => { const g = new THREE.CircleGeometry(r, 18), p = g.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), q = 1 + Math.sin(a * 3 + seed) * 0.13 + Math.sin(a * 5 + seed * 2) * 0.07; p.setXY(i, p.getX(i) * q * 1.2, p.getY(i) * q); } kit.addGeo(key, g, { x: WX, y, z: WZ, rx: -Math.PI / 2 }); };
    blob(0.47, 0.006, '%black', 1); blob(0.42, 0.01, '%black', 1.2); blob(0.36, 0.014, '%glassBlue', 1.5);
    kit.lathe('#stoneDark', [[0, 0], [0.018, 0.03], [0.045, 0.13], [0.09, 0.17]], WX, DROP_Y, WZ, { seg: 7 }); kit.lathe('#stoneDark', [[0, 0], [0.013, 0.02], [0.05, 0.12]], WX + 0.13, DROP_Y + 0.055, WZ + 0.05, { seg: 6 });
  }
  const drop = kit.dyn(group, 'drip', WX, DROP_Y, WZ, (k) => k.sphere('*starBlue', 0.013, 0, 0, 0, { ws: 6, hs: 5, sy: 1.6 }));
  const ripple = kit.dyn(group, 'ripple', WX, 0.022, WZ, (k) => { k.addGeo('%starHot', new THREE.RingGeometry(0.86, 1, 18), { rx: -Math.PI / 2 }); k.addGeo('%starHot', new THREE.RingGeometry(0.5, 0.58, 16), { rx: -Math.PI / 2 }); });

  // =========================================================================
  // 5. ЦЕПИ С КРЮКАМИ: лебёдка над бочками и цепь у пресса
  // =========================================================================
  const chain = (x, z, len, hook) => { kit.box('#iron', 0.14, 0.02, 0.14, x, 2.99, z); kit.torus('#iron', 0.03, 0.01, x, 2.96, z, { tubular: 8, radial: 4 }); return kit.dyn(group, 'chain', x, 2.94, z, (k) => {
    const n = Math.round(len / 0.052); for (let i = 0; i < n; i++) k.torus('#iron', 0.021, 0.0065, 0, -0.026 - i * 0.052, 0, { ry: i & 1 ? Math.PI / 2 : 0, sy: 1.5, radial: 3, tubular: 7 });
    if (hook) { k.sphere('#rust', 0.035, 0, -len - 0.03, 0, { ws: 7, hs: 5 }); k.torus('#iron', 0.055, 0.014, 0, -len - 0.12, 0, { arc: 4.2, rz: 1.9, tubular: 11, radial: 5 }); }
  }); };
  const chainA = chain(-1.5, 4.68, 1.0, true), chainB = chain(0.86, 11.05, 0.55, true);
  const chainC = chain(-0.5, 10.7, 0.42, false);
  spot({ id: 'cellar-chains', verb: 'Качнуть', label: 'цепь с крюком', point: [0.86, 2.25, 11.05], sound: 'chainRattle',
    lines: [
      'Цепь звенит. Дальняя отвечает ей на полтона ниже. Привыкли друг к другу.',
      'Крюком поднимали бочки. И однажды — очень толстого барона.',
      'Звенья тёплые, будто их только что отпустили.',
    ], onUse: () => { chainT = 0; } });

  // =========================================================================
  // 6. ДВЕРЦА МЫШИНОЙ НОРЫ (юг, x 1.12)
  // =========================================================================
  const MX = 1.12; kit.box('stoneLight', 0.05, 0.22, 0.06, MX - 0.115, 0.11, SOUTH - 0.03, { uv: [0.05, 0.1] }); kit.box('stoneLight', 0.05, 0.22, 0.06, MX + 0.115, 0.11, SOUTH - 0.03, { uv: [0.05, 0.1] }); for (let i = 0; i < 5; i++) { const a = Math.PI * (i + 0.5) / 5; kit.box(i % 2 ? 'stone' : 'stoneLight', 0.05, 0.075, 0.06, MX + Math.cos(a) * 0.115, 0.2 + Math.sin(a) * 0.095, SOUTH - 0.03, { rz: a, uv: [0.05, 0.05] }); }
  kit.plane('*flameO', 0.17, 0.2, MX, 0.105, SOUTH - 0.006, { ry: Math.PI });
  const mouseDoor = kit.dyn(group, 'mouse-door', MX + 0.09, 0, SOUTH - 0.022, (k) => { k.plane('@mouseDoor', 0.18, 0.24, -0.09, 0.121, 0, { ry: Math.PI }); k.sphere('#gold', 0.007, -0.16, 0.1, -0.008, { ws: 5, hs: 4 }); });
  kit.box('#clothRed', 0.17, 0.006, 0.09, MX, 0.004, SOUTH - 0.12); kit.box('#waxGold', 0.12, 0.002, 0.05, MX, 0.008, SOUTH - 0.12); kit.box('#iron', 0.026, 0.035, 0.026, MX - 0.17, 0.2, SOUTH - 0.045); kit.box('*star', 0.018, 0.022, 0.028, MX - 0.17, 0.2, SOUTH - 0.0465); kit.rod('#iron', MX - 0.17, 0.235, SOUTH, MX - 0.17, 0.235, SOUTH - 0.05, 0.004, 4);
  kit.addGeo('#cheese', new THREE.CylinderGeometry(0.05, 0.05, 0.035, 3, 1, false, 0, 0.8), { x: MX - 0.16, y: 0.0175, z: SOUTH - 0.15 }); kit.box('#pine', 0.035, 0.05, 0.03, MX + 0.18, 0.025, SOUTH - 0.05); kit.box('#paper', 0.028, 0.02, 0.003, MX + 0.18, 0.04, SOUTH - 0.067); // почтовый ящик
  spot({ id: 'cellar-mousehole', verb: 'Постучать', label: 'в крошечную дверь', point: [MX, 0.16, SOUTH - 0.05], sound: 'mouseSqueak',
    lines: [
      'Дверца приоткрывается. Пищат строго: «Кота нет? Точно нет?»',
      'На коврике вышито: «Вытирайте лапы».',
      'Из щели тянет сырным супом. Там явно лучше, чем наверху.',
      'Почта для мышей: счёт за крошки и открытка от библиотечной родни.',
    ], onUse: () => { mouseT = 0; } });

  // =========================================================================
  // 7. ЯЩИКИ, МЕШКИ, ГРИБЫ, МОХ, ПАУТИНА
  // =========================================================================
  const crate = (x, y, z, w, h, d, r = 0, open = false) => kit.at(x, y, z, r, (k) => {
    k.box('#walnut', w - 0.03, h - 0.01, d - 0.03, 0, h / 2, 0); for (const sy of [0, 1, 2]) { const yy = h * (0.17 + sy * 0.33); for (const s of [-1, 1]) { k.box('#pine', w, h * 0.27, 0.018, 0, yy, s * (d / 2 - 0.009)); k.box('#pine', 0.018, h * 0.27, d - 0.036, s * (w / 2 - 0.009), yy, 0); } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('#oak', 0.045, h, 0.03, a * (w / 2 - 0.025), h / 2, b * (d / 2 + 0.004)); if (open) k.at(0, h + 0.004, 0, 0, (q) => q.plane('@straw', w * 1.25, d * 1.25, 0, 0, 0, { rx: -Math.PI / 2 })); else for (let i = 0; i < 4; i++) k.box('#pine', w / 4 - 0.008, 0.016, d, -w / 2 + (i + 0.5) * w / 4, h + 0.006, 0);
  });
  const sack = (x, z, s, r = 0, y = 0) => kit.at(x, y, z, r, (k) => { k.lathe('#burlap', [[0.15, 0], [0.21, 0.04], [0.215, 0.13], [0.17, 0.24], [0.09, 0.31], [0.038, 0.34], [0.085, 0.41]].map(([a, b]) => [a * s, b * s]), 0, 0, 0, { seg: 8, sz: 0.8 }); for (const q of [-1, 1]) { k.cone('#burlap', 0.05 * s, 0.1 * s, q * 0.19 * s, 0.04 * s, 0, { rz: -q * 1.9, seg: 5 }); k.beam('#clothBrown', q * 0.03 * s, 0.33 * s, 0.03 * s, q * 0.1 * s, 0.22 * s, 0.125 * s, 0.012 * s); } k.torus('#rope', 0.042 * s, 0.011, 0, 0.342 * s, 0, { rx: Math.PI / 2, tubular: 9, radial: 4 }); k.plane('@sackMark', 0.14 * s, 0.14 * s, 0, 0.115 * s, 0.176 * s, { rx: 0.08 }); });
  // Восток у кухни: ящики с соломой и мешки
  crate(1.93, 0, 5.98, 0.6, 0.42, 0.52, 0.04, true); for (let i = 0; i < 4; i++) bottle(kit, 1.78 + (i % 2) * 0.2, 0.36 + (i % 3) * 0.02, 5.88 + (i >> 1) * 0.18, ['glassGreen', 'glassBrown', 'glassBlue', 'glassDark'][i], ['waxRed', 'waxGold', 'waxBlack', 'waxGreen'][i], 0.95);
  sack(1.5, 5.98, 1.05, 2.8); sack(1.62, 5.62, 0.85, 3.4); crate(2.0, 0, 5.54, 0.38, 0.28, 0.32, -0.08); kit.sphere('#capPale', 0.05, 1.99, 0.335, 5.54, { ws: 8, hs: 5 }); block(1.29, EAST, 5.38, 6.34, 'crates');
  // План погреба в рамке и подкова на удачу
  kit.box('#walnut', 0.025, 0.5, 0.64, EAST - 0.013, 1.62, 5.86); kit.plane('@mapParch', 0.56, 0.42, EAST - 0.029, 1.62, 5.86, { ry: -Math.PI / 2 }); kit.torus('#iron', 0.07, 0.013, EAST - 0.016, 2.02, 5.86, { ry: Math.PI / 2, arc: 4.4, rz: -0.63, tubular: 12, radial: 4 });
  // Юго-восток
  crate(1.78, 0, 12.93, 0.5, 0.4, 0.42, 0.05); crate(1.86, 0.414, 12.96, 0.36, 0.26, 0.32, -0.25, true); bottle(kit, 1.82, 0.62, 12.93, 'glassRose', 'waxBlue', 0.9); bottle(kit, 1.95, 0.6, 12.99, 'glassGreen', 'waxGold', 1.0); block(1.48, EAST, 12.68, SOUTH, 'crates-south');
  // Обручи и бондарный молоток у рычага — выше и в стороне
  for (const [r, z] of [[0.19, 9.74], [0.15, 9.76]]) kit.torus('#rust', r, 0.011, WEST + 0.03 + (0.19 - r) * 0.5, 1.75 - (0.19 - r), z, { ry: Math.PI / 2, tubular: 18, radial: 4 }); kit.rod('#iron', WEST, 1.945, 9.74, WEST + 0.09, 1.95, 9.74, 0.012);
  // Грибы: семейки у воды, на ящике и у колонн
  const shroom = (x, y, z, s, cap = 'capRed', ry = 0) => kit.at(x, y, z, ry, (k) => { k.cyl('#stem', 0.012 * s, 0.018 * s, 0.07 * s, 0, 0.035 * s, 0, { seg: 6 }); k.sphere('#' + cap, 0.042 * s, 0, 0.062 * s, 0, { ws: 9, hs: 4, thetaLength: Math.PI / 2, sy: 0.85 }); k.cyl('#stem', 0.04 * s, 0.014 * s, 0.008 * s, 0, 0.059 * s, 0, { seg: 9 }); }, 0.08 * (rng() - 0.5), 0.2 * (rng() - 0.5));
  const patch = (x, z, r, n, cap) => { kit.plane('@mossPatch', r * 2.8, r * 2.8, x, 0.005 + rng() * 0.003, z, { rx: -Math.PI / 2, rz: rng() * 3 }); for (let i = 0; i < n; i++) { const a = rng() * TAU, q = Math.sqrt(rng()) * r; shroom(x + Math.cos(a) * q, 0, z + Math.sin(a) * q, 0.6 + rng() * 0.9, cap, a); } };
  patch(1.88, 6.98, 0.16, 6, 'capRed'); patch(-1.94, 6.68, 0.1, 3, 'capPale'); patch(-1.9, 9.42, 0.16, 6, 'capRed'); patch(1.82, 9.4, 0.13, 5, 'capPale'); patch(-0.95, 13.05, 0.1, 3, 'capPale'); patch(1.36, 13.06, 0.09, 4, 'capRed'); patch(-1.88, 12.42, 0.14, 4, 'capPale');
  for (const [x, y, z, s] of [[1.62, 0.41, 12.84, 0.9], [1.68, 0.41, 12.79, 0.65], [1.57, 0.41, 12.9, 0.6]]) shroom(x, y, z, s, 'capPale');
  // Мох по швам стен
  for (const [x, y, z, w, ry] of [[WEST + 0.008, 0.45, 9.8, 0.8, 1.57], [EAST - 0.008, 0.35, 7.05, 0.7, -1.57], [EAST - 0.008, 2.3, 11.6, 0.9, -1.57], [WEST + 0.008, 2.55, 5.4, 0.9, 1.57], [EAST - 0.008, 0.5, 12.0, 0.6, -1.57], [WEST + 0.008, 0.4, 12.0, 0.6, 1.57]]) kit.plane('@mossPatch', w, w, x, y, z, { ry });
  // Паутина в углах пролётов: (x, верх, угол z, направление вдоль z, размер)
  for (const [x, top, z, dir, s] of [[WEST + 0.012, 2.99, 6.735, 1, 0.75], [WEST + 0.013, 2.99, 9.165, -1, 0.6], [EAST - 0.012, 2.99, 9.165, -1, 0.7], [EAST - 0.012, 2.99, 11.99 + 0.2, -1, 0.85], [WEST + 0.012, 2.99, 3.92, 1, 0.9], [EAST - 0.013, 2.99, 6.36, -1, 0.7], [WEST + 0.012, 2.99, 9.55, 1, 0.8]]) {
    const west = x < 0, flip = west ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? 0 : Math.PI); // угол картинки — верхний левый
    kit.at(x, top - s / 2, z + dir * s / 2, (west ? Math.PI / 2 : -Math.PI / 2) + flip, (k) => k.plane('@cobweb', s, s, 0, 0, 0));
  }
  kit.plane('@cobweb', 0.34, 0.34, -1.843, 1.84, 7.0, { ry: Math.PI / 2 + Math.PI }); kit.plane('@cobweb', 0.3, 0.3, 1.62, 1.47, 11.99, { ry: 0 });
  // Солома, пробки, осколки на полу
  for (const [x, z, s, r] of [[-1.0, 4.75, 0.9, 0], [1.25, 5.5, 0.7, 1], [1.3, 12.75, 0.7, 2], [0.95, 9.9, 0.6, 0.5]]) kit.plane('@straw', s, s, x, 0.0045 + r * 0.0009, z, { rx: -Math.PI / 2, rz: r });
  for (let i = 0; i < 12; i++) kit.cyl('#cork', 0.011, 0.012, 0.032, -1.0 + rng() * 2.0, 0.012, 4.75 + rng() * 6.5, { rz: Math.PI / 2, ry: rng() * 3, seg: 6 });
  for (let i = 0; i < 5; i++) kit.crystal('#glassGreen', 0.018, 0.014, 0.75 + rng() * 0.16, 0.008, 9.3 + rng() * 0.18, { ry: rng() * 3, rx: 0.4 });

  function update(dt, time) {
    // Пресс: четверть оборота с опусканием, потом обратно
    pressT += dt; pressK = damp(pressK, pressT < 1.8 ? 1 : 0, pressT < 1.8 ? 2.4 : 1.1, dt); screw.rotation.y = 0.5 + pressK * 2.6; screw.position.y = -pressK * 0.09;
    // Цепи
    chainT += dt; const c = chainT < 9 ? Math.exp(-chainT * 0.5) : 0;
    chainB.rotation.z = Math.sin(time * 0.9) * 0.012 + Math.sin(chainT * 3.6) * 0.3 * c; chainA.rotation.x = Math.sin(time * 0.7) * 0.014 + Math.sin(chainT * 2.9 - 1) * 0.06 * c; chainC.rotation.z = Math.sin(time * 1.1 + 1) * 0.02 + Math.sin(chainT * 4.4 - 0.7) * 0.12 * c;
    // Капель: период 3.4 с, падение 0.7 с, круги на воде 1.3 с
    dripT = (dripT + dt) % 3.4; const f = dripT / 0.7; drop.visible = f < 1 || dripT > 2.7; drop.position.y = f < 1 ? DROP_Y - f * f * (DROP_Y - 0.03) : DROP_Y; drop.scale.setScalar(f < 1 ? 1 : clamp((dripT - 2.7) / 0.7, 0.05, 1));
    const q = (dripT - 0.7) / 1.3; ripple.visible = q > 0 && q < 1; if (ripple.visible) { const s = 0.05 + smooth01(q) * 0.33; ripple.scale.set(s, 1, s); }
    // Череп, рисунок, глаза внизу, мышиная дверца
    skullT += dt; eyes.visible = skullT > 0.5 && skullT < 2.8 && !(skullT > 1.5 && skullT < 1.66); skull.rotation.z = skullT < 3 ? Math.sin(skullT * 5) * 0.09 * Math.exp(-skullT) : 0; skull.rotation.x = skullT < 3 ? -Math.sin(clamp(skullT / 3, 0, 1) * Math.PI) * 0.1 : 0;
    drawT += dt; const w = drawT < 2.5 ? Math.exp(-drawT * 1.6) : 0; drawing.rotation.z = Math.sin(drawT * 9) * 0.02 * w; drawing.scale.y = 1 + Math.sin(drawT * 11) * 0.03 * w;
    grateT += dt; deepEyes.visible = grateT > 0.7 && grateT < 4 && !(grateT > 2 && grateT < 2.18); deepEyes.position.x = -0.06 + clamp(grateT - 3, 0, 1) * 0.22; grateGlow.material.opacity = 0.24 + 0.05 * Math.sin(time * 1.1) + 0.03 * Math.sin(time * 2.7);
    mouseT += dt; mouseK = damp(mouseK, mouseT < 2.6 ? 1 : 0, 6, dt); mouseDoor.rotation.y = -0.1 - mouseK * 1.05;
  }
  return { update, api: { turnPress() { pressT = 0; }, swingChains() { chainT = 0; }, wakeSkull() { skullT = 0; }, openMouseDoor() { mouseT = 0; }, blinkGrate() { grateT = 0; } } };
}
