// miniGhost · js/art/textures-v2.js
// Пиксельные атласы для комнат v2 (башня звездочёта и винный погреб) и PropKit — расширение BuildKit.
// Идея: сотни мелких разноцветных предметов — это один материал и один draw call.
//   '#brass'  — образец цвета 16×16 из SWATCHES, освещаемый (Lambert);
//   '*star'   — тот же атлас, но самосветящийся (Basic);
//   '%glass'  — тот же атлас, полупрозрачное стекло;
//   '@rug'    — картинка из атласа PIC_DEFS (Lambert, alphaTest, видна с двух сторон).
// Остальные ключи ('woodDark', 'stone', …) уходят в общий набор mats без изменений.
import * as THREE from 'three';
import { BuildKit, createGlow } from '../world/kit.js';
import {
  mix, shade, hash2, rng, ri, pick, grid, px, rect, hline, vline, fillFn, line, disc, ring, ellipse,
  speckle, sprite, text, textC, toCanvas, getPx,
} from './palette.js';

// ============================================================================================
// 1. ОБРАЗЦЫ ЦВЕТА: 16×16 пикселей, 12 в ряд. Вид: m — матовый, g — глянец, w — волокна дерева,
//    c — ткань, b — корешок книги, p — планета, s — крапинки, e — ровный светящийся.
// ============================================================================================
const SWATCHES = {
  brass: ['g', '#b38536'], brassDark: ['g', '#7d5a28'], gold: ['g', '#cf9f40'], copper: ['g', '#b06a3c'],
  iron: ['g', '#4b565e'], ironDark: ['m', '#2b343a'], steel: ['g', '#8f9ca4'], rust: ['m', '#7d4a2c'],
  pine: ['w', '#b0834f'], oak: ['w', '#7c5230'], walnut: ['w', '#55351f'], ebony: ['w', '#332016'],
  mahogany: ['w', '#7a3a2c'], bone: ['m', '#d8ceb2'], paper: ['m', '#dccb9e'], paperOld: ['m', '#b59d6d'],
  leather: ['m', '#7b4c2b'], leatherDark: ['m', '#4a2d1e'], leatherRed: ['m', '#7e3530'], burlap: ['c', '#a48a5c'],
  clothBlue: ['c', '#3b5687'], clothNavy: ['c', '#26335c'], clothPurple: ['c', '#5a4378'], clothRed: ['c', '#8a3540'],
  clothCream: ['c', '#d9cca8'], clothGreen: ['c', '#4d6d4c'], clothGray: ['c', '#5d646b'], clothBrown: ['c', '#5b4433'],
  glassGreen: ['g', '#35563a'], glassBrown: ['g', '#5e3a1e'], glassDark: ['g', '#242f2c'], glassBlue: ['g', '#33567a'],
  glassClear: ['g', '#9db9b4'], glassRose: ['g', '#84404c'], glassDust: ['m', '#6d6f60'],
  waxRed: ['g', '#a5313a'], waxGold: ['g', '#d8a03e'], waxBlack: ['g', '#26222a'], waxGreen: ['g', '#476f46'],
  waxBlue: ['g', '#3e5f92'], waxWhite: ['m', '#e8dcb8'], stone: ['m', '#6f7a78'], stoneDark: ['m', '#3f4a4c'],
  slate: ['m', '#26302f'], chalk: ['m', '#e4e6de'], cork: ['m', '#b98e5d'], black: ['m', '#0c1013'],
  plBlue: ['p', '#4a83b4'], plRed: ['p', '#b85a3c'], plJade: ['p', '#5fa07c'], plSand: ['p', '#d5b273'], plViolet: ['p', '#8568ad'],
  moon: ['p', '#c4cdd0'], capRed: ['s', '#b83a34'], capPale: ['m', '#cdbb96'], stem: ['m', '#e3d9be'], moss: ['m', '#55733f'],
  bookRed: ['b', '#8c3036'], bookBlue: ['b', '#34548a'], bookGreen: ['b', '#3e6b48'], bookOchre: ['b', '#a97834'],
  bookViolet: ['b', '#5e4580'], bookBlack: ['b', '#35313a'], bookBone: ['b', '#b9a87e'],
  wine: ['g', '#5e1626'], tea: ['m', '#8a4c22'], porcelain: ['g', '#d9e0dc'], rope: ['c', '#9a7d50'],
  brick: ['m', '#7e4133'], cheese: ['m', '#e3b04a'], sand: ['m', '#e0bf7c'], meteor: ['s', '#3a3546'],
  star: ['e', '#ffe39a'], starHot: ['e', '#fffbe0'], starBlue: ['e', '#9fd4ff'], starRose: ['e', '#ffb0b8'], starMint: ['e', '#a9f2cc'],
  flameO: ['e', '#ff9b32'], flameI: ['e', '#fff0b4'], abyss: ['e', '#20485a'], abyssHi: ['e', '#3f8a94'], ember: ['e', '#ff6a2a'],
  wineGlass: ['e', '#a32440'], night: ['e', '#0b1526'], water: ['m', '#5b8c98'],
};
const SW_NAMES = Object.keys(SWATCHES);
const CELL = 16, SW_COLS = 12, SW_ROWS = Math.ceil(SW_NAMES.length / SW_COLS);

function drawSwatches() {
  const g = grid(SW_COLS * CELL, SW_ROWS * CELL);
  SW_NAMES.forEach((name, n) => {
    const [kind, base] = SWATCHES[name];
    const ox = (n % SW_COLS) * CELL, oy = Math.floor(n / SW_COLS) * CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const h = hash2(x, y, n * 13 + 5), h2 = hash2(x >> 1, y >> 1, n * 7 + 3);
      let k = 1 + (h - 0.5) * 0.12 + (h2 - 0.5) * 0.12, c = base;
      if (kind === 'g') { // глянец: две вертикальные полосы блика, удобно ложатся на цилиндр
        const u = x % 8; k = u === 2 ? 1.34 : u === 3 ? 1.14 : u >= 6 ? 0.72 : 0.96;
        k += (h - 0.5) * 0.08; if (y === 15) k *= 0.8;
      } else if (kind === 'w') { // волокна
        k = 0.92 + (hash2(x >> 2, y, n) - 0.5) * 0.34 + (y % 5 === 0 ? -0.16 : 0); if (h > 0.97) k = 0.6;
      } else if (kind === 'c') k = 0.96 + ((x + y) & 1 ? 0.07 : -0.05) + (h2 - 0.5) * 0.16;
      else if (kind === 'b') {
        k = 0.98 + (h - 0.5) * 0.1;
        if (y === 3 || y === 11) c = '#d9ab52';
        else if (y > 4 && y < 9 && y % 2 === 1 && x % 8 > 1 && x % 8 < 6) c = mix(base, '#e6cf96', 0.55);
        if (x % 8 === 0) k *= 0.7;
      } else if (kind === 'p') {
        k = 1 + (h2 - 0.5) * 0.22; if ((y + (h2 > 0.6 ? 1 : 0)) % 6 < 2) c = mix(base, '#ffffff', 0.18); if (y > 11) k *= 0.82;
      } else if (kind === 's') { if (hash2(x >> 1, y >> 1, n + 40) > 0.8) c = mix(base, '#fff3dd', 0.72); }
      else if (kind === 'e') k = 1 + (h2 - 0.5) * 0.05;
      px(g, ox + x, oy + y, shade(c, k));
    }
  });
  return g;
}

// ============================================================================================
// 2. КАРТИНКИ. Каждая функция рисует в свой grid; атлас раскладывается полками автоматически.
// ============================================================================================
const G5 = { // буквы 5×7 — только для таблички у свечи
  М: '10001110111010110101100011000110001', А: '01110100011000111111100011000110001', Р: '11110100011000111110100001000010000',
  Т: '11111001000010000100001000010000100', И: '10001100111001110101110011100110001', Н: '10001100011000111111100011000110001',
};
function text5(g, str, x, y, c) {
  for (const ch of str) {
    const s = G5[ch] || '';
    for (let i = 0; i < 35; i++) if (s[i] === '1') px(g, x + (i % 5), y + Math.floor(i / 5), c);
    x += 7;
  }
}
const star4 = (g, x, y, r, c, a = 1) => {
  for (let i = 1; i <= r; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px(g, x + dx * i, y + dy * i, c, a * (1 - i / (r + 1.5)));
  px(g, x, y, '#fffbe8', a);
};
const links = (g, pts, c, dot = '#fff2bd', a = 0.7) => {
  for (let i = 1; i < pts.length; i++) line(g, ...pts[i - 1], ...pts[i], c, a);
  for (const p of pts) { px(g, p[0], p[1], dot); px(g, p[0] + 1, p[1], dot, 0.6); }
};

// Двенадцать знаков зодиака 7×6, стилизованные.
const ZODIAC = [
  ['.x...x.', 'x.x.x.x', '...x...', '...x...', '...x...', '...x...'], ['x.....x', '.xxxxx.', '.x...x.', 'x.....x', '.x...x.', '..xxx..'],
  ['xxxxxxx', '..x.x..', '..x.x..', '..x.x..', '..x.x..', 'xxxxxxx'], ['.xxxx..', 'x.x...x', '.x....x', 'x....x.', 'x...x.x', '..xxxx.'],
  ['..xxx..', '.x...x.', '.x...x.', 'xx..x..', 'xx..x.x', '.....x.'], ['x.x.x..', 'xx.x.xx', 'x..x.x.', 'x..x.xx', 'x..xx..', '...x.x.'],
  ['..xxx..', '.x...x.', '.x...x.', 'xxx.xxx', '.......', 'xxxxxxx'], ['x.x.x..', 'xx.x.x.', 'x..x.x.', 'x..x.x.', 'x..x.xx', '.....x.'],
  ['...xxxx', '.....xx', 'x...x.x', '.x.x..x', '..x....', '.x.x...'], ['x..xx..', 'x.x..x.', 'xx..xx.', 'x..x..x', '...x..x', '..x.xx.'],
  ['.x..x..', 'x.xx.xx', '.......', '.x..x..', 'x.xx.xx', '.......'], ['x.....x', '.x...x.', 'xxxxxxx', '.x...x.', '.x...x.', 'x.....x'],
];

const PIC_DEFS = {
  // Круглый ковёр: солнце обнимает луну, вокруг двенадцать знаков.
  zodiacRug: [128, 128, (g) => {
    const cx = 64, cy = 64;
    fillFn(g, (x, y) => {
      const dx = x - cx + 0.5, dy = y - cy + 0.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); let c = null;
      if (d > 63) return null;
      if (d > 59) c = (Math.floor(a * 30) & 1) ? '#d9c48c' : null;
      else if (d > 56) c = '#c79a45'; else if (d > 54.5) c = '#1c2446';
      else if (d > 38) { c = '#2b3768'; const s = ((a / Math.PI * 6) % 1 + 1) % 1; if (Math.min(s, 1 - s) < 0.035) c = '#c79a45'; }
      else if (d > 36) c = '#c79a45'; else if (d > 34.5) c = '#5e2c42';
      else if (d > 20) { c = '#46305e'; if (hash2(x, y, 5) > 0.972) c = '#f1dda0'; }
      else if (d > 18.5) c = '#d8b25c'; else c = '#28325c';
      if (!c) return null;
      return [shade(c, 0.95 + ((x + y) & 1) * 0.1 + (hash2(x >> 1, y, 9) - 0.5) * 0.14)];
    });
    for (let i = 0; i < 24; i++) { // лучи солнца
      const a = i / 24 * Math.PI * 2, r = i & 1 ? 26 : 32, c = i & 1 ? '#e08a3c' : '#efc562';
      line(g, cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, cx + Math.cos(a) * r, cy + Math.sin(a) * r, c);
      if (!(i & 1)) line(g, cx + Math.cos(a + 0.05) * 12, cy + Math.sin(a + 0.05) * 12, cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6), c);
    }
    disc(g, cx, cy, 13, '#efc562'); disc(g, cx, cy, 11, '#f6d98a'); disc(g, cx + 4, cy - 2, 9.5, '#dfe6ea');
    hline(g, cx - 8, cy - 1, 3, '#6b3a22');
    for (const [x, y, w] of [[2, -1, 3], [7, -1, 3], [1, 5, 6], [0, 4, 1], [7, 4, 1]]) hline(g, cx + x, cy + y, w, '#34405e');
    ZODIAC.forEach((rows, i) => {
      const a = (i + 0.5) / 12 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * 46.5 - 3.5), y = Math.round(cy + Math.sin(a) * 46.5 - 3);
      sprite(g, rows, x + 1, y + 1, { x: '#141a36' }); sprite(g, rows, x, y, { x: '#f1d27c' });
    });
  }],
  // Грифельная доска: комета, 109501-я ночь, «5 + 1 = 6» и созвездие Кота.
  blackboard: [112, 72, (g) => {
    fillFn(g, (x, y) => [shade('#25332f', 0.9 + hash2(x >> 3, y >> 2, 3) * 0.24 + hash2(x, y, 4) * 0.08)]);
    for (let i = 0; i < 5; i++) ellipse(g, 14 + i * 22, 20 + (i * 17) % 40, 12, 5, '#7b8a84', 0.13);
    const c = '#e9ece2', y2 = '#f1d582', b = '#9fc6dd';
    text(g, 'KOMETA', 5, 5, c); text(g, '109501', 5, 13, y2); hline(g, 5, 20, 24, c, 0.7);
    text(g, '5', 5, 27, c); hline(g, 10, 29, 3, c); vline(g, 11, 28, 3, c); text(g, '1', 15, 27, c); hline(g, 20, 28, 3, c); hline(g, 20, 30, 3, c);
    text(g, '6', 27, 27, y2); ring(g, 28, 29, 5.4, 4.4, y2);
    ring(g, 84, 26, 21.4, 20.5, c, 0.75); ring(g, 84, 26, 13.4, 12.5, c, 0.75); disc(g, 84, 26, 3, y2); disc(g, 97, 24, 1.5, b); disc(g, 70, 41, 2, '#e79a83');
    line(g, 84, 26, 70, 41, c, 0.4); line(g, 60, 4, 78, 18, b, 0.7); star4(g, 60, 4, 3, b);
    links(g, [[36, 58], [38, 49], [41, 52], [45, 52], [48, 49], [50, 58], [62, 57], [70, 61], [76, 56], [78, 48], [74, 44]], b, '#ffffff', 0.8);
    links(g, [[50, 58], [48, 66]], b, '#ffffff', 0.8); links(g, [[70, 61], [69, 67]], b, '#ffffff', 0.8);
    text(g, 'KOT', 84, 57, c); line(g, 5, 44, 25, 64, c, 0.6); line(g, 5, 64, 25, 64, c, 0.6); line(g, 5, 44, 5, 64, c, 0.6); text(g, 'X', 14, 66, y2);
    rect(g, 84, 65, 20, 3, '#c7cfc6', 0.16); // стёртая строка
  }],
  starChart: [96, 64, (g) => {
    fillFn(g, (x, y) => [shade(x < 2 || y < 2 || x > 93 || y > 61 ? '#c6a864' : '#2a3c70', 0.94 + hash2(x, y, 8) * 0.14)]);
    ring(g, 48, 32, 28.4, 27.5, '#d8b76c'); ring(g, 48, 32, 18.4, 17.6, '#8fa7cf', 0.6); vline(g, 48, 4, 56, '#8fa7cf', 0.35); hline(g, 6, 32, 84, '#8fa7cf', 0.35);
    const r = rng(5); for (let i = 0; i < 70; i++) px(g, ri(r, 4, 91), ri(r, 4, 59), pick(r, ['#fff3c4', '#cfe3ff', '#9db5dc']), 0.5 + r() * 0.5);
    links(g, [[30, 18], [37, 22], [44, 21], [49, 27], [60, 25], [63, 34], [52, 37], [49, 27]], '#f2d68c'); links(g, [[36, 44], [44, 48], [50, 43], [58, 49]], '#f2d68c');
    links(g, [[10, 12], [16, 18], [12, 26]], '#a9c8ee'); links(g, [[78, 46], [84, 40], [88, 50], [80, 54]], '#a9c8ee');
    star4(g, 70, 14, 4, '#ffb7a1'); ring(g, 70, 14, 5.4, 4.5, '#e25a48'); text(g, '6', 80, 8, '#f2d68c');
  }],
  mapParch: [64, 48, (g) => {
    fillFn(g, (x, y) => { const e = Math.min(x, y, 63 - x, 47 - y); if (e === 0 && hash2(x, y, 6) > 0.5) return null; return [shade(e < 3 ? '#b8995e' : '#d9c594', 0.92 + hash2(x >> 1, y >> 1, 7) * 0.16)]; });
    ellipse(g, 24, 24, 13, 9, '#b69f68'); ellipse(g, 27, 21, 8, 5, '#a08b57'); ring(g, 48, 12, 6.3, 5.4, '#7a4b2c'); vline(g, 48, 5, 14, '#7a4b2c'); hline(g, 41, 12, 14, '#7a4b2c');
    for (let i = 0; i < 9; i++) px(g, 14 + i * 4, 36 - Math.round(Math.sin(i * 0.8) * 4), '#a33a32');
    text(g, 'X', 50, 34, '#a33a32'); rect(g, 22, 17, 3, 5, '#5a4632'); rect(g, 26, 19, 2, 3, '#5a4632'); px(g, 23, 16, '#5a4632');
  }],
  // Книга смотрителей: слева имена, справа последнее имя размыто слезой, капля воска.
  keeperBook: [80, 52, (g) => {
    fillFn(g, (x, y) => { const s = Math.abs(x - 39.5); return [shade(s < 1 ? '#7a623c' : '#e2d3a6', (s < 7 ? 0.76 + s * 0.034 : 1) * (0.95 + hash2(x, y, 3) * 0.08))]; });
    const r = rng(77);
    for (let p = 0; p < 2; p++) for (let i = 0; i < 8; i++) {
      if (p && i > 3) continue;
      const x0 = 5 + p * 40, y = 9 + i * 5; let x = x0;
      while (x < x0 + 20) { const w = ri(r, 2, 5); hline(g, x, y, w, '#4a3626'); if (r() < 0.4) px(g, x + 1, y - 1, '#4a3626'); x += w + 1; }
      hline(g, x0 + 26, y, 4, '#8a3a34');
    }
    hline(g, 45, 33, 29, '#b59d6d'); rect(g, 49, 28, 5, 4, '#5f86a8', 0.5); rect(g, 57, 29, 4, 3, '#5f86a8', 0.35);
    hline(g, 45, 40, 29, '#b59d6d'); disc(g, 70, 45, 3, '#9b2c34'); disc(g, 70, 45, 1, '#c5535a'); rect(g, 5, 3, 3, 3, '#c0893c'); rect(g, 45, 3, 3, 3, '#c0893c');
  }],
  // Шпалера: башня, полумесяц и маленький человек с фонарём.
  tapestryNight: [56, 104, (g) => {
    fillFn(g, (x, y) => {
      if (y > 98) return (x % 4 < 2) ? ['#c79a45'] : null;
      const e = Math.min(x, 55 - x, y, 98 - y), c = e < 2 ? '#c79a45' : e < 4 ? '#4b2540' : e === 4 ? '#d8b25c' : mix('#243064', '#5d4688', y / 98);
      return [shade(c, 0.93 + ((x + y) & 1) * 0.1 + hash2(x, y >> 1, 2) * 0.08)];
    });
    disc(g, 28, 24, 12, '#e9d291'); disc(g, 33, 21, 10, '#2b376b'); star4(g, 34, 22, 4, '#fff2c0');
    const r = rng(9); for (let i = 0; i < 34; i++) px(g, ri(r, 7, 48), ri(r, 7, 62), pick(r, ['#f7e6ae', '#b8ccf0']), 0.9);
    rect(g, 21, 58, 14, 34, '#141a36'); for (let i = 0; i < 4; i++) rect(g, 19 + i * 5, 54, 3, 5, '#141a36'); rect(g, 26, 66, 4, 6, '#f0b654'); vline(g, 28, 66, 6, '#141a36');
    for (let x = 5; x < 51; x++) { const h = 6 + Math.round(Math.sin(x * 0.3) * 2 + Math.sin(x * 0.13) * 3); rect(g, x, 94 - h, 1, h, '#2a4448'); }
    rect(g, 42, 80, 3, 7, '#0c1020'); disc(g, 43, 78, 1.5, '#0c1020'); disc(g, 46, 82, 2.5, '#ffb84f', 0.35); px(g, 46, 82, '#ffdf8d');
    line(g, 13, 40, 19, 46, '#b8ccf0', 0.8); line(g, 19, 46, 24, 43, '#b8ccf0', 0.8);
  }],
  moonPhases: [112, 18, (g) => {
    fillFn(g, (x, y) => [shade(y < 2 || y > 15 || x < 2 || x > 109 ? '#9b7434' : '#1f2a4e', 0.92 + hash2(x, y, 6) * 0.14)]);
    for (let i = 0; i < 7; i++) {
      const cx = 11 + i * 15, f = i <= 3 ? i / 3 : (6 - i) / 3; disc(g, cx, 9, 5, '#3a487a');
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        if (dx * dx + dy * dy > 25) continue;
        const lim = Math.sqrt(25 - dy * dy) + 0.4;
        if (i <= 3 ? dx > lim * (1 - 2 * f) : dx < -lim * (1 - 2 * f)) px(g, cx + dx, 9 + dy, hash2(dx, dy, i) > 0.8 ? '#b7bfb4' : '#e6e3c6');
      }
    }
  }],
  skyGlobe: [96, 48, (g) => {
    fillFn(g, (x, y) => [shade(y === 24 ? '#b98f45' : x % 16 === 0 || y % 12 === 0 ? '#40549a' : '#2a3a74', 0.94 + hash2(x, y, 4) * 0.12)]);
    const r = rng(31); for (let i = 0; i < 90; i++) px(g, ri(r, 0, 95), ri(r, 3, 44), pick(r, ['#fff1b8', '#cfe0ff', '#f2b98e']), 0.6 + r() * 0.4);
    for (let i = 0; i < 6; i++) { const x = 6 + i * 15, y = 10 + (i * 7) % 20; links(g, [[x, y], [x + 4, y + 3], [x + 8, y + 1], [x + 9, y + 8], [x + 3, y + 9]].slice(0, 3 + (i % 3)), '#e9c873'); }
  }],
  constCat: [40, 40, (g) => {
    fillFn(g, (x, y) => [shade('#26346a', 0.92 + hash2(x, y, 14) * 0.16)]); const r = rng(8); for (let i = 0; i < 26; i++) px(g, ri(r, 1, 38), ri(r, 1, 38), '#a9bfe6', 0.6);
    links(g, [[10, 16], [11, 7], [15, 11], [20, 11], [24, 7], [25, 16], [17, 21], [10, 16]], '#e9c873'); links(g, [[17, 21], [15, 32], [27, 33], [33, 26], [32, 19]], '#e9c873');
  }],
  constGhost: [40, 40, (g) => {
    fillFn(g, (x, y) => [shade('#35296a', 0.92 + hash2(x, y, 15) * 0.16)]); const r = rng(18); for (let i = 0; i < 26; i++) px(g, ri(r, 1, 38), ri(r, 1, 38), '#c9b8ea', 0.6);
    links(g, [[9, 33], [10, 15], [15, 8], [24, 8], [29, 15], [30, 33], [25, 28], [20, 33], [14, 28], [9, 33]], '#b9d4f4'); disc(g, 17, 16, 1.4, '#ffffff'); disc(g, 24, 16, 1.4, '#ffffff');
  }],
  quilt: [64, 64, (g) => {
    const cs = ['#3b5687', '#26335c', '#5a4378', '#7e3a48', '#b58b45', '#4d6d5c'];
    fillFn(g, (x, y) => {
      const i = x >> 4, j = y >> 4, u = x & 15, v = y & 15; let c = cs[(i * 5 + j * 3 + ((i * j) & 1)) % 6];
      if (u === 0 || v === 0) return [(x + y) & 1 ? '#d8c89a' : shade(c, 0.6)];
      if ((i + j) % 2 === 0 && Math.abs(u - 8) + Math.abs(v - 8) < 5 && (Math.abs(u - 8) < 2 || Math.abs(v - 8) < 2)) c = '#ead9a4';
      return [shade(c, 0.94 + ((x + y) & 1) * 0.08 + hash2(x, y, 5) * 0.1)];
    });
  }],
  plateBlank: [48, 13, (g) => plate(g)],
  plateName: [48, 13, (g) => { plate(g); text5(g, 'МАРТИН', 4, 3, '#4a2d10'); }],
  sunDial: [48, 48, (g) => {
    disc(g, 24, 24, 23, '#8a6428'); disc(g, 24, 24, 21, '#d7b15c'); disc(g, 24, 24, 15, '#23315c');
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, q = i % 6 ? 18 : 20; line(g, 24 + Math.cos(a) * 16, 24 + Math.sin(a) * 16, 24 + Math.cos(a) * q, 24 + Math.sin(a) * q, '#5a3b14'); }
    disc(g, 24, 24, 5, '#efc562'); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; line(g, 24 + Math.cos(a) * 6, 24 + Math.sin(a) * 6, 24 + Math.cos(a) * 10, 24 + Math.sin(a) * 10, '#efc562'); }
    px(g, 22, 23, '#6b3a22'); px(g, 26, 23, '#6b3a22'); hline(g, 23, 26, 3, '#6b3a22');
  }],
  // ---- погреб ----
  barrelEnd: [48, 48, (g) => barrelEnd(g, 0)],
  barrelMark: [48, 48, (g) => {
    barrelEnd(g, 1); ring(g, 23, 20, 9.4, 8, '#2a170d');
    sprite(g, ['x.....x', 'xx...xx', 'xxxxxxx', 'x.xxx.x', 'xxxxxxx', '.xxxxx.'], 20, 17, { x: '#2a170d' }); text(g, '1497', 16, 33, '#e8dfc2');
  }],
  barrelMoon: [48, 48, (g) => { barrelEnd(g, 2); disc(g, 22, 20, 7, '#2a170d'); disc(g, 25, 18, 6, '#8a5c34'); text(g, 'COH', 18, 33, '#e8dfc2'); }],
  // Рисунок мелом: кот и призрак держатся за руки (точнее, за хвост).
  chalkKid: [112, 72, (g) => {
    const w = '#eef0ea', y = '#f3d978', b = '#a5cfe6', p = '#efa7a7';
    const L = (a, c, t = 1) => { for (let i = 1; i < a.length; i++) line(g, ...a[i - 1], ...a[i], c, t); };
    L([[8, 66], [30, 64], [60, 66], [104, 64]], '#a8c98e');
    L([[20, 62], [17, 46], [19, 38], [17, 28], [23, 32], [31, 32], [37, 28], [36, 39], [40, 47], [38, 62], [20, 62]], w); L([[38, 60], [47, 58], [50, 48], [47, 42]], w);
    rect(g, 23, 37, 2, 2, y); rect(g, 31, 37, 2, 2, y); hline(g, 26, 40, 3, p); L([[12, 39], [20, 41]], w); L([[35, 41], [43, 39]], w);
    L([[60, 62], [59, 34], [63, 24], [72, 20], [81, 24], [85, 34], [84, 62], [79, 56], [74, 62], [69, 56], [64, 62], [60, 62]], b);
    disc(g, 68, 32, 1.8, b); disc(g, 76, 32, 1.8, b); L([[68, 40], [71, 42], [74, 42], [77, 39]], p); L([[59, 42], [52, 40], [48, 43]], b);
    ring(g, 98, 14, 8.4, 7, y); for (let i = 0; i < 8; i++) { const a = i * 0.785; L([[98 + Math.cos(a) * 10, 14 + Math.sin(a) * 10], [98 + Math.cos(a) * 13, 14 + Math.sin(a) * 13]], y); }
    star4(g, 44, 12, 3, y); star4(g, 10, 14, 3, y); star4(g, 58, 8, 2, y); L([[94, 64], [94, 52]], '#a8c98e'); disc(g, 94, 49, 2.6, p); px(g, 94, 49, y);
    L([[45, 24], [48, 21], [51, 24], [48, 29], [45, 24]], p);
    for (let i = 0; i < g.data.length; i += 4) g.data[i + 3] = g.data[i + 3] > 80 && hash2(i, 3, 7) < 0.94 ? 255 : 0; // мел местами осыпался
  }],
  cobweb: [40, 40, (g) => { // крупный пиксель: тонкие нити не рассыпаются вдали
    const rays = [0, 0.32, 0.64, 0.94, 1.25, 1.57], c = '#c2ccc8', P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    for (const a of rays) line(g, 0, 0, ...P(a, 39 - Math.abs(a - 0.78) * 5), c);
    for (const rr of [9, 17, 25, 33]) for (let i = 1; i < rays.length; i++) {
      const a = rays[i - 1], b = rays[i], m = (a + b) / 2; line(g, ...P(a, rr), ...P(m, rr * 0.86), c); line(g, ...P(m, rr * 0.86), ...P(b, rr), c);
    }
    disc(g, 18, 15, 1.5, '#2a2a30'); for (const [x, y] of [[14, 12], [14, 16], [22, 13], [22, 17]]) line(g, 18, 15, x, y, '#2a2a30');
  }],
  label1: [20, 14, (g) => label(g, '#e2d2a2', '1497')], label2: [20, 14, (g) => label(g, '#cbb27c', '1612')],
  label3: [20, 14, (g) => label(g, '#d9d8c4', '1701')], label4: [20, 14, (g) => label(g, '#b8a06c', '1333')],
  mouseDoor: [20, 26, (g) => {
    fillFn(g, (x, y) => (y < 10 && Math.hypot(x - 9.5, y - 10) > 9.6 ? null : [shade(x % 5 === 0 ? '#4a2c18' : '#8e5c31', 0.9 + hash2(x, y >> 2, 4) * 0.2)]));
    rect(g, 1, 10, 6, 2, '#39434a'); rect(g, 1, 20, 6, 2, '#39434a'); disc(g, 15, 16, 1, '#e2b450'); rect(g, 7, 4, 6, 4, '#ffcf7a'); vline(g, 10, 4, 4, '#4a2c18');
  }],
  vines: [64, 96, (g) => { // шпалера «Сбор винограда»
    fillFn(g, (x, y) => {
      if (y > 90) return x % 4 < 2 ? ['#b58b45'] : null;
      const e = Math.min(x, 63 - x, y, 90 - y);
      return [shade(e < 2 ? '#b58b45' : e < 5 ? '#6b2e3c' : e === 5 ? '#c79a45' : mix('#7a7444', '#4c5e42', y / 90), 0.92 + ((x + y) & 1) * 0.1 + hash2(x, y, 6) * 0.08)];
    });
    for (let y = 8; y < 86; y++) rect(g, Math.round(32 + Math.sin(y * 0.16) * 9), y, 2, 1, '#3a2415');
    const r = rng(12);
    for (let i = 0; i < 15; i++) { const y = 11 + i * 5, x = Math.round(32 + Math.sin(y * 0.16) * 9 + (i & 1 ? 1 : -1) * ri(r, 6, 11)); ellipse(g, x, y, 5, 3, '#86a657'); ellipse(g, x - 1, y - 1, 3, 1, '#b1c673'); }
    for (const [x, y] of [[16, 24], [46, 34], [18, 52], [47, 62], [22, 76]]) for (let j = 0; j < 5; j++) for (let i = 0; i < 5 - j; i++) {
      disc(g, x - (4 - j) + i * 2.4, y + j * 2, 1.2, '#7d3a6c'); px(g, x - (4 - j) + i * 2.4, y + j * 2 - 1, '#c98aba');
    }
  }],
  straw: [64, 64, (g) => {
    const r = rng(4);
    for (let i = 0; i < 95; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 24, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, b = r() * 3.14, l = 3 + r() * 5; line(g, x, y, x + Math.cos(b) * l, y + Math.sin(b) * l, pick(r, ['#a8874a', '#c7a55e', '#86693a', '#d8bb76'])); }
  }],
  mossPatch: [48, 48, (g) => fillFn(g, (x, y) => {
    const d = Math.hypot(x - 24, y - 24) + (hash2(x >> 2, y >> 2, 5) - 0.5) * 16;
    return d < 17 && hash2(x, y, 6) > 0.22 ? [['#4c6a3a', '#5f8046', '#3c5633', '#7b9a55'][Math.floor(hash2(x, y, 9) * 4)]] : null;
  })],
  sackMark: [24, 24, (g) => { ring(g, 12, 12, 9.4, 8, '#5a3b22'); sprite(g, ['..x..', '.xxx.', 'xxxxx', '..x..', '..x..', '.x.x.'], 10, 9, { x: '#5a3b22' }); }],
};

function plate(g) {
  fillFn(g, (x, y) => { const e = Math.min(x, y, 47 - x, 12 - y); return [shade(e === 0 ? '#7d5a28' : e === 1 ? '#f0cd7c' : '#cb9b48', 0.95 + hash2(x >> 1, y, 3) * 0.12)]; });
}
function label(g, base, year) {
  fillFn(g, (x, y) => [shade(Math.min(x, y, 19 - x, 13 - y) === 0 ? '#7a5b33' : base, 0.92 + hash2(x, y, 8) * 0.14)]);
  textC(g, year, 10, 2, '#5a2222'); hline(g, 4, 9, 12, '#6b5a3c', 0.7); hline(g, 6, 11, 8, '#6b5a3c', 0.5);
}
function barrelEnd(g, seed) {
  fillFn(g, (x, y) => {
    const d = Math.hypot(x - 23.5, y - 23.5);
    if (d > 23.8) return null;
    if (d > 21.3) return [shade('#4d5860', x + y < 40 ? 1.25 : 0.8)];
    if (d > 20.2) return ['#2a170d'];
    const p = Math.floor((x + 3) / 7), s = (x + 3) % 7;
    let k = 0.86 + hash2(p, 2, seed + 7) * 0.22 + (hash2(x, y >> 3, seed) - 0.5) * 0.14;
    if (s === 0) k *= 0.52;
    if (y > 32) k *= 0.86;
    return [shade('#93633a', k)];
  });
  speckle(g, rng(seed + 60), 8, 8, 32, 32, ['#5a3418', '#b98753'], 26, 0.6);
}

let cache = null;
// Атласы и материалы создаются один раз на обе комнаты.
export function getV2Art() {
  if (cache) return cache;
  const sg = drawSwatches();
  // Полочная раскладка картинок, зазор 2 пикселя.
  const W = 384, rects = {};
  const items = Object.entries(PIC_DEFS).map(([n, d]) => ({ n, w: d[0], h: d[1], draw: d[2] })).sort((a, b) => b.h - a.h);
  let x = 1, y = 1, row = 0;
  for (const it of items) {
    if (x + it.w + 1 > W) { x = 1; y += row + 2; row = 0; }
    rects[it.n] = [x, y, it.w, it.h]; x += it.w + 2; row = Math.max(row, it.h);
  }
  const H = y + row + 1, pg = grid(W, H);
  for (const it of items) {
    const g = grid(it.w, it.h), [ox, oy] = rects[it.n]; it.draw(g);
    for (let j = 0; j < it.h; j++) for (let i = 0; i < it.w; i++) { const p = getPx(g, i, j); if (p[3] > 0) px(pg, ox + i, oy + j, [p[0], p[1], p[2]], p[3]); }
  }
  const tex = (g, name) => {
    const t = new THREE.CanvasTexture(toCanvas(g));
    t.name = 'miniGhost:v2:' + name; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  };
  const swatch = tex(sg, 'swatch'), pics = tex(pg, 'pics');
  const mats = {
    v2swatch: new THREE.MeshLambertMaterial({ map: swatch }),
    v2glow: new THREE.MeshBasicMaterial({ map: swatch, fog: false, toneMapped: false }),
    v2glass: new THREE.MeshLambertMaterial({ map: swatch, transparent: true, opacity: 0.34, depthWrite: false }),
    v2pics: new THREE.MeshLambertMaterial({ map: pics, alphaTest: 0.5, side: THREE.DoubleSide }),
  };
  for (const [k, m] of Object.entries(mats)) m.name = 'mg:' + k;
  cache = { mats, textures: { swatch, pics }, rects, size: [W, H], swSize: [sg.w, sg.h] };
  return cache;
}

// ============================================================================================
// 3. PropKit: BuildKit + атласы + стек преобразований + несколько удобных форм.
// ============================================================================================
const BUCKET = { '#': 'v2swatch', '*': 'v2glow', '%': 'v2glass', '@': 'v2pics' };

export class PropKit extends BuildKit {
  constructor(mats) { const art = getV2Art(); super({ ...mats, ...art.mats }); this.art = art; this.stack = []; }

  // Всё, что добавлено внутри fn, строится в локальных координатах (x,y,z) с поворотом ry.
  at(x, y, z, ry, fn, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    const prev = this.stack[this.stack.length - 1];
    if (prev) m.premultiply(prev);
    this.stack.push(m); fn(this); this.stack.pop();
    return this;
  }

  addGeo(key, geometry, opts = {}) {
    const b = BUCKET[key[0]];
    let bucket = key, g = geometry, o = opts;
    if (b) {
      bucket = b; g = geometry.index ? geometry.toNonIndexed() : geometry; o = { ...opts, uv: undefined };
      const name = key.slice(1), uv = g.attributes.uv;
      let x, y, w, h, W, H;
      if (b === 'v2pics') {
        const r = this.art.rects[name]; if (!r) throw new Error('нет картинки ' + name);
        [x, y, w, h] = r; [W, H] = this.art.size; x += 0.05; y += 0.05; w -= 0.1; h -= 0.1;
      } else {
        const n = SW_NAMES.indexOf(name); if (n < 0) throw new Error('нет образца ' + name);
        x = (n % SW_COLS) * CELL + 0.6; y = Math.floor(n / SW_COLS) * CELL + 0.6; w = h = CELL - 1.2; [W, H] = this.art.swSize;
      }
      if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / W, 1 - (y + (1 - uv.getY(i)) * h) / H);
    }
    super.addGeo(bucket, g, o);
    const m = this.stack[this.stack.length - 1];
    if (m) { const list = this.buckets.get(bucket); list[list.length - 1].applyMatrix4(m); }
    return this;
  }

  beam(key, ax, ay, az, bx, by, bz, t, opts = {}) {
    const d = new THREE.Object3D(); d.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); d.lookAt(bx, by, bz); d.updateMatrix();
    const g = new THREE.BoxGeometry(opts.depth || t, t, Math.hypot(bx - ax, by - ay, bz - az)); g.applyMatrix4(d.matrix);
    return this.addGeo(key, g, { uv: opts.uv });
  }

  // Круглый стержень между двумя точками.
  rod(key, ax, ay, az, bx, by, bz, r, seg = 5, r2 = r) {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az), len = d.length(), g = new THREE.CylinderGeometry(r2, r, len, seg, 1, false);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    return this.addGeo(key, g);
  }

  // Тело вращения по профилю [[r, y], …] снизу вверх.
  lathe(key, pts, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), opts.seg || 10), { ...opts, x, y, z });
  }

  // Плоская звезда с толщиной.
  star(key, r, t, x, y, z, opts = {}) {
    const s = new THREE.Shape(), n = opts.points || 5, inner = opts.inner || 0.45;
    for (let i = 0; i < n * 2; i++) {
      const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2, q = i & 1 ? r * inner : r;
      if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2);
    const uv = g.attributes.uv, c01 = (v) => Math.min(1, Math.max(0, v));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, c01(0.5 + uv.getX(i) / r * 0.45), c01(0.5 + uv.getY(i) / r * 0.45));
    return this.addGeo(key, g, { ...opts, x, y, z });
  }

  // Отдельная анимируемая группа: материалы сливаются внутри, группа двигается целиком.
  dyn(parent, name, x, y, z, fn) {
    const k = new PropKit(this.mats); fn(k);
    const g = k.flush().group; g.name = name; g.position.set(x, y, z); parent.add(g);
    return g;
  }
}

// Экономное пламя: один меш вместо двух. Совместимо с flickerFlame() из kit.js.
export function smallFlame(kit, parent, x, y, z, scale = 1, glow = 0.8, opacity = 0.4) {
  const g = kit.dyn(parent, 'flame', x, y, z, (k) => {
    k.lathe('*flameO', [[0, 0], [0.024, 0.03], [0.02, 0.07], [0, 0.15]], 0, 0, 0, { seg: 5 });
    k.lathe('*flameI', [[0, -0.004], [0.027, 0.02], [0.013, 0.05], [0, 0.075]], 0, 0, 0, { seg: 5 });
  });
  g.scale.setScalar(scale); g.userData = { baseScale: scale };
  const s = createGlow(kit.mats, x, y + 0.07 * scale, z, glow, opacity, 'warm'); parent.add(s);
  return { flame: g, glow: s };
}
