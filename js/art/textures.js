// miniGhost · js/art/textures.js
// Процедурный пиксель-арт замка Чёрного Вереска. Всё рисуется кодом на canvas:
// 26 бесшовных тайлов 64×64, 13 уникальных картинок (ковры, окна, портреты, гобелены…) и 5 добавок.
// Стиль — старая дешёвая инди-хоррор-игра: тёмный замок, но контрастные читаемые образы.
// Экспорт: buildTextures() → { имя: THREE.CanvasTexture }. Палитра и примитивы — в palette.js.
import * as THREE from 'three';
import {
  PAL, col, mix, shade, tint, jitter, hash2, rng, ri, pick, clamp, lerp, smooth,
  grid, px, rect, hline, vline, fillFn, vgrad, line, disc, ring, ellipse, dither, speckle,
  crack, sprite, text, textC, textWidth, getPx, toCanvas,
  blockFill, RUG, makeRug, goldFrame, portraitBase, agePortrait, genGlow, genMoonSky, genIvyTile, genIvy, genRunnerTile,
} from './palette.js';
// Обёртки ковров: узор рисует makeRug() из palette.js, здесь — привязка к темам RUG.
const texRugRed = (s = 131) => makeRug(RUG.red, s); // 27. rugRed — 64×96, бордо с золотом и бирюзой
// 28. rugGreen — 96×64 (альбомный, 3:2): рисуется как портретный 64×96 и поворачивается на 90°,
// поэтому бахрома остаётся на коротких краях, а медальон вытянут вдоль длинной оси.
function texRugGreen(seed = 137) {
  const src = makeRug(RUG.green, seed), out = grid(96, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) { const p = getPx(src, y, 95 - x); px(out, x, y, [p[0], p[1], p[2]], p[3]); } // поворот на 90° против часовой; p[3] уже 0..1
  return out;
}
const texRugBlue = (s = 139) => makeRug(RUG.blue, s); // 29. rugBlue — 64×96, полночное небо с полумесяцем
// Бесшовные тайлы (RepeatWrapping), уникальные картинки (ClampToEdgeWrapping) и добавки.
export const TILE_NAMES = [
  'stoneWall', 'stoneWallDark', 'plaster', 'plasterGreen', 'brick', 'flagstone', 'woodFloor', 'mossStone',
  'wood', 'woodDark', 'woodLight', 'woodRed', 'metal', 'brass', 'stone', 'stoneLight', 'whiteTile',
  'fabricRed', 'fabricGreen', 'fabricBlue', 'fabricCream', 'paper', 'booksWarm', 'booksRed', 'booksGreen', 'booksOld',
];
export const UNIQUE_NAMES = [
  'rugRed', 'rugGreen', 'rugBlue', 'windowMoon', 'stainedGlass',
  'portraitLady', 'portraitLord', 'portraitFounder', 'tapestryA', 'tapestryB', 'mirror', 'clockFace', 'glow',
];
export const EXTRA_NAMES = ['roseWindow', 'moonSky', 'ivyTile', 'ivy', 'rugRunner'];
// ============================================================================================
// I. ТАЙЛЫ 64×64: кладка, штукатурка, дерево, металл, ткань, бумага, книги
// ============================================================================================
// 1. stoneWall — замшелая каменная кладка галереи и жилых комнат.
function texStoneWall(seed = 11) {
  const g = grid(64, 64), r = rng(seed), cols = ['#5d6e61', '#526358', '#647568', '#57685e'];
  for (const [y0, h, ws] of [[0, 20, [34, 30]], [20, 22, [18, 26, 20]], [42, 22, [28, 22, 14]]]) {
    let x0 = 0;
    for (const w of ws) {
      const base = pick(r, cols); blockFill(g, x0, y0, w, h, base, seed + x0 * 7 + y0, { hi: 0.34, lo: 0.52 });
      for (let n = 0; n < 3; n++) { // выщербины по углам
        const cx = x0 + (r() < 0.5 ? ri(r, 1, 4) : w - ri(r, 2, 5)), cy = y0 + (r() < 0.5 ? ri(r, 1, 3) : h - ri(r, 2, 4));
        ellipse(g, cx, cy, ri(r, 1, 3), ri(r, 1, 2), shade(base, 0.62), 0.8); px(g, cx - 1, cy - 1, mix(base, '#ffffff', 0.25), 0.5);
      }
      for (let n = 0; n < 44; n++) px(g, x0 + ri(r, 1, w - 2), y0 + ri(r, Math.floor(h * 0.42), h - 2), pick(r, ['#5d7552', '#486048', '#6f8f58', '#3f5a4a']), 0.28 + r() * 0.3); // лишайник
      x0 += w;
    }
  }
  crack(g, r, 8, 26, 13, 1.25, '#232d2b', '#93a390'); crack(g, r, 46, 50, 11, -1.0, '#232d2b', '#93a390'); crack(g, r, 40, 8, 8, 0.9, '#2a3532');
  for (let n = 0; n < 180; n++) if (r() < 0.55) px(g, ri(r, 0, 63), pick(r, [21, 42, 20, 41, 43, 63, 0]) + ri(r, -1, 1), pick(r, ['#5d7a4e', '#486048', '#77935a', '#3e5a40']), 0.5 + r() * 0.35); // мох в швах
  speckle(g, r, 0, 0, 64, 64, ['#c8d2bd', '#1c2523'], 70, 0.3);
  return g;
}
// 2. stoneWallDark — холодная кладка подвала, библиотеки и часовни: бирюзовый лишайник, подтёки, сколы.
function texStoneWallDark(seed = 13) {
  const g = grid(64, 64), r = rng(seed), cols = ['#2e3e43', '#28373b', '#34474d', '#2b3c41'];
  rect(g, 0, 0, 64, 64, '#0d1518');
  for (const [y0, h, ws] of [[0, 32, [28, 36]], [32, 32, [14, 26, 24]]]) {
    let x0 = 0;
    for (const w of ws) {
      const base = pick(r, cols); blockFill(g, x0, y0, w, h, base, seed + x0 * 9 + y0 * 3, { hi: 0.3, lo: 0.62 });
      for (let n = 0; n < 26; n++) px(g, x0 + ri(r, 2, w - 3), y0 + ri(r, 3, h - 3), pick(r, ['#3f6158', '#34524c', '#4a6f62', '#2e4a46']), 0.3 + r() * 0.3); // лишайник
      const dx0 = x0 + ri(r, 4, w - 6), dl = ri(r, 9, Math.max(10, h - 8)); // подтёк
      for (let k = 0; k < dl; k++) { px(g, dx0, y0 + 2 + k, '#0a1214', 0.42 * (1 - k / dl)); px(g, dx0 + 1, y0 + 2 + k, '#141e21', 0.22 * (1 - k / dl)); }
      for (let n = 0; n < 2; n++) { const cx = x0 + (r() < 0.5 ? 3 : w - 4), cy = y0 + (r() < 0.5 ? 3 : h - 4); ellipse(g, cx, cy, ri(r, 2, 4), ri(r, 1, 2), '#131d20', 0.85); px(g, cx - 1, cy - 1, '#5a7078', 0.55); } // сколы
      x0 += w;
    }
  }
  crack(g, r, 14, 6, 18, 1.2, '#0b1215', '#54707a'); crack(g, r, 48, 36, 15, 1.9, '#0b1215', '#54707a');
  speckle(g, r, 0, 0, 64, 64, ['#7f98a0', '#060c0e'], 54, 0.3);
  return g;
}
// 3. plaster — тёплая штукатурка жилых комнат: потёртости, трещины, дуги шпателя, сырость.
function texPlaster(seed = 23) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const big = hash2(Math.floor(x / 8) + 3, Math.floor(y / 8) + 5, seed);
    let c = mix('#baa685', '#9a8565', smooth((y / 63) * 0.55 + (big - 0.5) * 0.8 + 0.2));
    c = mix(c, big > 0.52 ? '#ccb893' : '#8e7a58', Math.abs(big - 0.5) * 0.5);
    const fine = hash2(x >> 1, y >> 1, seed + 21); if (fine > 0.8) c = mix(c, fine > 0.93 ? '#d4c29c' : '#8b7758', 0.24); // шероховатость
    return [jitter(c, x, y, seed + 3, 0.07)];
  });
  for (const [cx, cy, rx, ry, t] of [[12, 51, 9, 6, 0.66], [49, 14, 8, 10, 0.56], [57, 55, 6, 7, 0.58], [30, 62, 8, 4, 0.62]]) for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) < 1 && hash2(cx + dx, cy + dy, seed + 9) < 0.55) px(g, cx + dx, cy + dy, '#7b6a50', t * 0.6);
  for (let i = 0; i < 7; i++) { const y = ri(r, 6, 56), x = ri(r, 4, 48), w = ri(r, 6, 14); for (let k = 0; k < w; k++) { const yy = y + Math.round(Math.sin(k * 0.6) * 1.3); px(g, x + k, yy, '#e6d7b4', 0.4); px(g, x + k, yy + 1, '#75634a', 0.32); } } // дуги шпателя
  crack(g, r, 14, 6, 26, 1.35, '#4f3f2f', '#e6d8b6'); crack(g, r, 50, 30, 19, 1.8, '#4f3f2f', '#e6d8b6'); crack(g, r, 34, 56, 13, -0.4, '#5a4736', '#e6d8b6'); crack(g, r, 3, 17, 18, 0.08, '#5a4736', '#e6d8b6');
  for (let i = 0; i < 4; i++) { const x = ri(r, 2, 56), y = ri(r, 6, 58); for (let k = 0; k < 5; k++) px(g, x + k, y + (k & 1), '#dccdaa', 0.4); px(g, x + 2, y + 1, '#7a6850', 0.5); }
  speckle(g, r, 0, 0, 64, 64, ['#e6d7b4', '#7f6d53'], 40, 0.3);
  return g;
}
// 4. plasterGreen — зеленоватая штукатурка с выцветшим трафаретом и осыпями до старой кладки.
function texPlasterGreen(seed = 29) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const big = hash2(Math.floor(x / 8) + 1, Math.floor(y / 8) + 7, seed);
    let c = mix('#57745d', '#45634e', smooth((y / 63) * 0.5 + (big - 0.5) * 0.7 + 0.2));
    c = mix(c, big > 0.52 ? '#63826a' : '#3c5847', Math.abs(big - 0.5) * 0.36);
    const dx = Math.abs((x % 16) - 7.5), dy = Math.abs((y % 16) - 7.5), d = dx + dy; // трафаретный ромб 16×16
    if (Math.abs(d - 6.3) < 0.8) c = mix(c, '#93a681', 0.42);
    if (dx < 1.2 && dy < 2.3) c = mix(c, '#93a681', 0.5);
    if (d < 1.2) c = mix(c, '#708b6f', 0.6);
    return [jitter(c, x, y, seed + 4, 0.065)];
  });
  const peel = (cx, cy, rx, ry, sd) => { // осыпь: под штукатуркой старая кладка
    for (let dy = -ry - 2; dy <= ry + 2; dy++) for (let dx = -rx - 2; dx <= rx + 2; dx++) {
      const q = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (hash2(cx + dx, cy + dy, sd) - 0.5) * 0.62, x = cx + dx, y = cy + dy;
      if (q < 1) { const bx = (x % 10 + 10) % 10 === 0 || (y + (Math.floor((x + 40) / 10) % 2) * 4 + 800) % 8 === 0; px(g, x, y, bx ? '#2c3a33' : jitter(mix('#4f6055', '#5f7163', hash2(Math.floor(x / 10), Math.floor(y / 8), sd)), x, y, sd, 0.14)); }
      else if (q < 1.3) { const edge = dx * 0.6 + dy * 0.8; px(g, x, y, edge < 0 ? '#cfc3a0' : '#283a32', edge < 0 ? 0.58 : 0.5); }
    }
  };
  peel(45, 21, 10, 8, seed + 11); peel(15, 51, 6, 4, seed + 17); peel(59, 60, 4, 5, seed + 21);
  crack(g, r, 36, 26, 16, 2.5, '#2a3a31', '#cfc3a0'); crack(g, r, 18, 46, 10, -1.1, '#2a3a31', '#cfc3a0'); crack(g, r, 30, 4, 12, 1.2, '#2f4137', '#aab89a');
  for (let i = 0; i < 4; i++) { const x = ri(r, 4, 58), y0 = ri(r, 2, 20), len = ri(r, 8, 20); for (let k = 0; k < len; k++) px(g, x + (k > 5 && r() < 0.3 ? 1 : 0), y0 + k, '#2c463b', 0.38 * (1 - k / len)); }
  speckle(g, r, 0, 0, 64, 64, ['#a9bf9a', '#233a30'], 36, 0.3);
  return g;
}
// 5. brick — красно-бурый кирпич с раствором, подпалинами, высолами и выщербленными углами.
function texBrick(seed = 19) {
  const g = grid(64, 64), r = rng(seed), cols = ['#8a4634', '#7c3c2e', '#95513b', '#733629', '#83412f', '#9a5540'];
  fillFn(g, (x, y) => [jitter(hash2(x >> 1, y >> 1, seed) > 0.5 ? '#4a3d33' : '#3a302a', x, y, seed + 2, 0.14)]); // раствор
  for (let row = 0; row < 4; row++) {
    const y0 = row * 16, off = (row & 1) ? 16 : 0;
    for (let k = -1; k < 2; k++) {
      const xs = k * 32 + off, w = 30, h = 14, sd = seed + row * 37 + k * 11 + 100, burnt = hash2(row + 3, k + 5, seed) > 0.72;
      const base = burnt ? pick(r, ['#6a3328', '#5c2c25', '#70382c']) : pick(r, cols);
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
        const x = xs + i, y = y0 + 2 + j;
        if ((i > w - 3 && j < 2) || (i < 2 && j > h - 3)) continue; // выщербленный уголок
        let kk = 1.06 - (j / (h - 1)) * 0.2 - (i / (w - 1)) * 0.05 + (hash2(x, y, sd) - 0.5) * 0.18;
        if (j === 0) kk += 0.14; if (j === 1) kk += 0.06; if (j === h - 1) kk *= 0.72; if (j === h - 2) kk *= 0.86; if (i === w - 1) kk *= 0.78; if (i === 0) kk *= 0.88;
        let c = shade(base, kk);
        if (hash2(x, y, sd + 4) > 0.955) c = mix(c, burnt ? '#2a1a17' : '#d8b08a', 0.42); // высолы
        if (hash2(x, y, sd + 7) > 0.97) c = mix(c, '#3a1c17', 0.55);
        px(g, x, y, c);
      }
      if (row === 1 && k === 0) crack(g, r, xs + 12, y0 + 3, 10, 1.9, '#3a1a16', '#d0906c', 0.35);
      if (row === 3 && k === 1) crack(g, r, xs + 18, y0 + 4, 9, 1.2, '#3a1a16', '#d0906c', 0.35);
    }
  }
  speckle(g, r, 0, 0, 64, 64, ['#c9b89a', '#2a211d', '#9c8a70'], 80, 0.5);
  return g;
}
// 6. flagstone — каменные плиты пола: вытертые середины, колотые швы, мох в щелях.
function texFlagstone(seed = 31) {
  const g = grid(64, 64), r = rng(seed), cols = ['#606a61', '#6b7468', '#58625b', '#727a6d', '#646d63'];
  fillFn(g, (x, y) => [jitter(hash2(x >> 1, y >> 1, seed + 8) > 0.5 ? '#28332f' : '#1a2220', x, y, seed, 0.22)]);
  for (const [y0, h, ws] of [[0, 20, [24, 28, 12]], [20, 22, [15, 29, 20]], [42, 22, [32, 22, 10]]]) {
    let x0 = 0;
    for (const w of ws) {
      const base = pick(r, cols), sd = seed + x0 * 13 + y0 * 3;
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const u = (i - 1) / Math.max(1, w - 3) - 0.5, v = (j - 1) / Math.max(1, h - 3) - 0.5, worn = Math.max(0, 1 - (u * u * 3.4 + v * v * 3.0));
        px(g, x0 + i, y0 + j, shade(mix(base, '#aab29c', worn * 0.3), 0.86 + worn * 0.2 + (hash2(x0 + i, y0 + j, sd) - 0.5) * 0.14));
      }
      hline(g, x0 + 1, y0 + 1, w - 2, mix(base, '#e6ead8', 0.34)); vline(g, x0 + 1, y0 + 1, h - 2, mix(base, '#e6ead8', 0.24));
      hline(g, x0 + 1, y0 + h - 2, w - 2, shade(base, 0.52)); vline(g, x0 + w - 2, y0 + 1, h - 2, shade(base, 0.56)); hline(g, x0 + 2, y0 + 2, w - 4, mix(base, '#ffffff', 0.18), 0.45);
      for (let n = 0; n < 4; n++) { const sx = x0 + ri(r, 2, w - 5), sy = y0 + ri(r, 2, h - 3), len = ri(r, 2, 5); line(g, sx, sy, sx + len, sy + ri(r, -1, 1), r() < 0.5 ? shade(base, 0.68) : mix(base, '#e2e4d2', 0.3), 0.5); }
      if (r() < 0.6) ellipse(g, x0 + ri(r, 3, w - 4), y0 + ri(r, 3, h - 4), 1.4, 1, '#2a332f', 0.6);
      x0 += w;
    }
  }
  crack(g, r, 30, 22, 18, 1.15, '#232c29', '#a9b19e'); crack(g, r, 52, 46, 13, 2.4, '#232c29', '#a9b19e');
  for (let n = 0; n < 130; n++) px(g, ri(r, 0, 63), pick(r, [0, 20, 42, 19, 41, 63]) + ri(r, -1, 1), pick(r, ['#4f6b44', '#3d5a40', '#6a8550', '#2c4134']), 0.55 + r() * 0.35);
  speckle(g, r, 0, 0, 64, 64, ['#c6ccb8', '#202825'], 46, 0.3);
  return g;
}
// 7. woodFloor — шпунтованные доски пола: натёртый лак, торцевые стыки, гвозди, царапины.
function texWoodFloor(seed = 43) {
  const g = grid(64, 64), r = rng(seed), cols = ['#5c3824', '#50301e', '#67412a', '#573420'], jo = [0, 28, 12, 36];
  for (let p = 0; p < 4; p++) {
    const x0 = p * 16, base = pick(r, cols), jy = jo[p], sd = seed + p * 17, ph = r() * 6.28, ph2 = r() * 6.28;
    for (let x = 0; x < 16; x++) for (let y = 0; y < 64; y++) {
      if (x === 0) { px(g, x0, y, '#1c100b'); continue; }
      if (x === 15) { px(g, x0 + x, y, '#2a1810'); continue; }
      const seg = y < jy ? 0 : 1, v = ((y - jy + 64) % 64) / 64, wav = Math.sin(y * 0.22 + x * 0.5 + ph + seg) + Math.sin(y * 0.09 + ph2) * 0.9;
      const band = (x + wav * 1.7) * 0.62, f = band - Math.floor(band);
      let k = 1.02 - (v < 0.04 ? 0.25 : 0) + (hash2(x0 + x, y, sd) - 0.5) * 0.12; if (f < 0.2) k *= 0.8; else if (f > 0.8) k += 0.1;
      let c = shade(base, k); c = mix(c, '#b9804c', 0.2 * Math.exp(-Math.pow((x - 6 - Math.sin(y * 0.1 + p) * 2) / 3.2, 2)));
      if (x === 1) c = mix(c, '#b9804c', 0.3); px(g, x0 + x, y, c);
    }
    hline(g, x0 + 1, jy, 14, '#1c100b'); hline(g, x0 + 1, jy + 1, 14, '#8a5b36', 0.5);
    for (const nx of [3, 12]) { px(g, x0 + nx, jy + 3, '#1a120e'); px(g, x0 + nx - 1, jy + 2, '#b9925f', 0.6); px(g, x0 + nx, jy - 2, '#1a120e'); px(g, x0 + nx - 1, jy - 3, '#b9925f', 0.6); } // гвозди
    for (let n = 0; n < 4; n++) { const sx = x0 + ri(r, 2, 12), sy = ri(r, 4, 56), len = ri(r, 3, 7); line(g, sx, sy, sx + ri(r, -1, 1), sy + len, r() < 0.5 ? '#2e1b11' : '#9a6a42', 0.45); }
  }
  for (let n = 0; n < 3; n++) { const cx = ri(r, 6, 58), cy = ri(r, 8, 56); for (let dy = -3; dy <= 3; dy++) for (let dx = -6; dx <= 6; dx++) if (hash2(cx + dx, cy + dy, seed + 2) < 0.35 * (1 - Math.abs(dy) / 4)) px(g, cx + dx, cy + dy, '#a5764a', 0.25); } // потёртости
  return g;
}
// 8. mossStone — сырой замшелый камень зимнего сада: мох в швах, листочки, капли.
function texMossStone(seed = 41) {
  const g = grid(64, 64), r = rng(seed), cols = ['#4d6057', '#44564e', '#586c61', '#4a5d54'];
  rect(g, 0, 0, 64, 64, '#18231f');
  for (const [y0, h, ws] of [[0, 22, [22, 42]], [22, 21, [32, 16, 16]], [43, 21, [14, 30, 20]]]) { let x0 = 0; for (const w of ws) { blockFill(g, x0, y0, w, h, pick(r, cols), seed + x0 * 5 + y0, { hi: 0.26, lo: 0.62 }); x0 += w; } }
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const n = hash2(Math.floor(x / 5), Math.floor(y / 4), seed + 3) * 0.62 + hash2(Math.floor(x / 2), Math.floor(y / 2), seed + 5) * 0.38;
    const bias = (y < 3 || (y > 21 && y < 25) || (y > 42 && y < 46) || x < 2 || x > 61) ? 0.16 : 0;
    if (n + bias > 0.63) { const m = hash2(x, y, seed + 8); px(g, x, y, m < 0.3 ? '#37553a' : m < 0.62 ? '#486048' : m < 0.88 ? '#5d7b4d' : '#7b9757', Math.min(1, 0.5 + (n + bias - 0.63) * 3.4)); }
  }
  for (let i = 0; i < 22; i++) { const x = ri(r, 2, 60), y = ri(r, 2, 60), c = pick(r, ['#7fa05e', '#93b16a', '#5d7b4d']); px(g, x, y, c); px(g, x + 1, y + 1, c, 0.8); px(g, x - 1, y + 1, c, 0.7); if (r() < 0.5) px(g, x + 1, y - 1, c, 0.7); } // листочки
  for (let i = 0; i < 9; i++) { const x = ri(r, 2, 60), y = ri(r, 2, 60); px(g, x, y, '#9cc6cf', 0.8); px(g, x, y + 1, '#3f6a7c', 0.6); px(g, x - 1, y, '#d5ecec', 0.5); } // капли
  crack(g, r, 18, 24, 12, 0.7, '#1b2623', '#8aa08c');
  return g;
}
// 9–12. Дерево: общий генератор досок с волокном, сучками, гвоздями и полировкой.
function texWood(seed, heights, bases, hi, lo, o = {}) {
  const g = grid(64, 64), r = rng(seed), { sheen = 0.18, knots = 2, nails = true, seam = '#1a0f0a', grain = 1 } = o;
  let y0 = 0, bi = 0;
  for (const h of heights) {
    const base = bases[bi % bases.length], ph = r() * 6.28, ph2 = r() * 6.28, sd = seed + bi * 23;
    const kx = ri(r, 8, 56), ky = y0 + ri(r, Math.max(3, Math.floor(h * 0.35)), Math.max(4, Math.floor(h * 0.65))), krx = ri(r, 2, 4), kry = ri(r, 1, 2);
    for (let j = 0; j < h; j++) for (let x = 0; x < 64; x++) {
      const y = y0 + j, wav = Math.sin(x * 0.17 + ph + Math.sin(y * 0.1 + ph2) * 1.5) + Math.sin(x * 0.065 + ph2) * 0.9;
      const band = (y + wav * 2.1 * grain) * 0.56, f = band - Math.floor(band);
      let k = 1.03 - (j / h) * 0.14 + (hash2(x, y, sd) - 0.5) * 0.11; if (f < 0.2) k *= 0.82; else if (f > 0.82) k = k * 1.12 + 0.02; if (hash2(x, y, sd + 9) > 0.965) k *= 0.8;
      let c = shade(base, k); const gl = sheen * Math.exp(-Math.pow((x * 0.8 + (y - y0) * 0.55 - 34) / 20, 2)); if (gl > 0.02) c = mix(c, hi, gl);
      const ex = (x - kx) / krx, ey = (y - ky) / kry, er = Math.sqrt(ex * ex + ey * ey); // сучок
      if (er < 1.55) c = er < 0.5 ? lo : Math.floor(er * 3) % 2 === 0 ? mix(base, lo, 0.72) : mix(base, hi, 0.42);
      px(g, x, y, c);
    }
    hline(g, 0, y0, 64, seam); hline(g, 0, y0 + 1, 64, mix(base, hi, 0.42), 0.5); hline(g, 0, y0 + h - 1, 64, shade(base, 0.58), 0.75);
    if (nails) for (const nx of [5, 58]) { const ny = y0 + (hash2(nx, seed, 7) < 0.5 ? 4 : h - 5); px(g, nx, ny, '#17100c'); px(g, nx - 1, ny - 1, mix(hi, '#ffffff', 0.35), 0.8); px(g, nx + 1, ny + 1, '#0d0806', 0.7); }
    y0 += h; bi++;
  }
  for (let i = 0; i < 5; i++) { const sx = ri(r, 4, 56), sy = ri(r, 4, 58), len = ri(r, 3, 7); line(g, sx, sy, sx + len, sy + ri(r, -1, 1), r() < 0.5 ? lo : hi, 0.4); }
  return g;
}
const texWoodMid = (s = 45) => texWood(s, [21, 22, 21], ['#6e472b', '#5f3c25', '#774d2e'], '#c08a52', '#2e1b10', { sheen: 0.2, knots: 3 }); // 9. wood
const texWoodDark = (s = 51) => texWood(s, [16, 24, 24], ['#332016', '#3a2418', '#2c1c13'], '#6e4529', '#120a07', { sheen: 0.15, knots: 1 }); // 10. woodDark
const texWoodLight = (s = 57) => texWood(s, [22, 21, 21], ['#9b7446', '#a8804f', '#8f6a41'], '#e6c485', '#5b3e23', { sheen: 0.3, knots: 3 }); // 11. woodLight
const texWoodRed = (s = 63) => texWood(s, [32, 32], ['#74332f', '#6a2c2c'], '#d07860', '#2a0f12', { sheen: 0.36, knots: 2 }); // 12. woodRed
// 13. metal — клёпаные железные листы: шлифовка, царапины, ржавчина у швов.
function texMetal(seed = 47) {
  const g = grid(64, 64), r = rng(seed);
  for (const [px0, py0] of [[0, 0], [32, 0], [0, 32], [32, 32]]) {
    const base = pick(r, ['#3d4851', '#37424b', '#424e58', '#3a454e']);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      const x = px0 + i, y = py0 + j;
      if (i < 2 || j < 2) { px(g, x, y, i === 1 || j === 1 ? '#1d242b' : '#0d1216'); continue; }
      if (i === 2 || j === 2) { px(g, x, y, mix(base, '#c5d3da', 0.34), 0.85); continue; }
      if (i === 31 || j === 31) { px(g, x, y, shade(base, 0.62)); continue; }
      let c = shade(base, 1.05 - j * 0.006 + (hash2(x >> 1, y, seed + 3) - 0.5) * 0.16 + (hash2(x, y, seed) - 0.5) * 0.08);
      if (hash2(x >> 2, y >> 1, seed + 7) > 0.82) c = mix(c, '#6b7a85', 0.25); px(g, x, y, c);
    }
    for (const [rx, ry] of [[6, 6], [26, 6], [6, 26], [26, 26]]) { // заклёпки
      const cx = px0 + rx, cy = py0 + ry; disc(g, cx, cy, 2.5, '#1b2228'); disc(g, cx, cy, 1.7, '#5e6d77'); px(g, cx - 1, cy - 1, '#c2d0d6'); px(g, cx, cy - 1, '#93a3ad'); px(g, cx + 1, cy + 1, '#252e35'); px(g, cx, cy + 2, '#2b353c', 0.7);
    }
  }
  for (let i = 0; i < 11; i++) { const x = ri(r, 2, 58), y = ri(r, 2, 60), len = ri(r, 3, 9), ang = ri(r, 0, 1) ? 0.12 : 1.42; line(g, x, y, x + Math.cos(ang) * len, y + Math.sin(ang) * len, r() < 0.55 ? '#8d9ca6' : '#1a2127', 0.5); }
  for (let i = 0; i < 8; i++) {
    const cx = pick(r, [3, 31, 35, 61, 3, 61]) + ri(r, -1, 1), cy = ri(r, 3, 60), rad = ri(r, 2, 4), rc = pick(r, ['#7a4a2e', '#93552f', '#5c3522', '#a5643a']);
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad - 1; dx <= rad + 1; dx++) if (dx * dx + dy * dy <= rad * rad && hash2(cx + dx, cy + dy, seed + 31) < 0.62) px(g, cx + dx, cy + dy, rc, 0.42 + hash2(cx + dx, cy + dy, seed + 4) * 0.3);
  }
  speckle(g, r, 0, 0, 64, 64, ['#b8c6cd', '#0f1418'], 40, 0.4);
  return g;
}
// 14. brass — полированная латунь с гравированным поясом, бегущей волной, бусинами и патиной.
function texBrass(seed = 53) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const sheen = Math.sin(((x * 2 + y) / 64) * Math.PI * 4 + 0.9) * 0.5 + 0.5, sheen2 = Math.sin(((x + y * 2) / 64) * Math.PI * 2 + 2.1) * 0.5 + 0.5;
    let c = mix('#8f672c', '#c99b4a', Math.pow(sheen, 0.7)); c = mix(c, '#f0c873', Math.pow(sheen * sheen2, 2.2) * 0.85);
    c = shade(c, 0.94 + (hash2(x >> 1, y >> 2, seed) - 0.5) * 0.12);
    if (y === 13 || y === 14 || y === 48 || y === 49) c = mix(c, '#5c4018', 0.72); if (y === 15 || y === 50) c = mix(c, '#ffe9a8', 0.55);
    const wy = y - 31, wx = ((x + 8) % 16) - 8, dd = Math.abs(wx * 0.8) + Math.abs(wy);
    if (dd > 3.2 && dd < 4.4) c = mix(c, '#6b4a1e', 0.55); if (dd <= 1.2) c = mix(c, '#ffe9a8', 0.7);
    for (const by of [5, 58]) { const bdx = ((x % 8) + 8) % 8 - 3.5, bdy = y - by; if (bdx * bdx + bdy * bdy <= 2.2) c = mix(c, bdy < 0 || bdx < 0 ? '#ffe9a8' : '#7a5626', 0.7); }
    return [jitter(c, x, y, seed + 2, 0.05)];
  });
  for (let i = 0; i < 10; i++) { const x = ri(r, 2, 60), y = ri(r, 2, 60), pc = pick(r, ['#5f7a66', '#7c9478', '#48604f']); for (let k = 0; k < 3; k++) px(g, x + ri(r, -1, 1), y + ri(r, -2, 2), pc, 0.4); } // патина
  for (let i = 0; i < 7; i++) { const x = ri(r, 2, 56), y = ri(r, 2, 60), len = ri(r, 3, 8); line(g, x, y, x + len, y + ri(r, -2, 2), r() < 0.5 ? '#ffe2a3' : '#6e4e22', 0.45); }
  return g;
}
// 15. stone — серый тёсаный камень для пьедесталов, колонн и ступеней: следы зубила, сколы.
function texStone(seed = 59) {
  const g = grid(64, 64), r = rng(seed), cols = ['#5d696f', '#535f65', '#667278', '#5a666d'];
  rect(g, 0, 0, 64, 64, '#2a3439');
  for (const [y0, h, ws] of [[0, 32, [30, 34]], [32, 32, [14, 28, 22]]]) {
    let x0 = 0;
    for (const w of ws) {
      const base = pick(r, cols), sd = seed + x0 * 9 + y0;
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) px(g, x0 + i, y0 + j, shade(base, 1.04 - (j / h) * 0.16 - (i / w) * 0.04 + (hash2(x0 + i, y0 + j, sd) - 0.5) * 0.18));
      hline(g, x0 + 1, y0 + 1, w - 2, mix(base, '#e8f0f0', 0.32)); vline(g, x0 + 1, y0 + 1, h - 2, mix(base, '#e8f0f0', 0.22)); hline(g, x0 + 1, y0 + h - 2, w - 2, shade(base, 0.56)); vline(g, x0 + w - 2, y0 + 1, h - 2, shade(base, 0.58));
      for (let n = 0; n < 9; n++) { const sx = x0 + ri(r, 3, Math.max(4, w - 7)), sy = y0 + ri(r, 4, h - 5); line(g, sx, sy, sx + ri(r, 2, 4), sy + (r() < 0.5 ? 1 : -1), r() < 0.5 ? shade(base, 0.7) : mix(base, '#eef4f2', 0.28), 0.5); } // следы зубила
      if (r() < 0.7) { const cx = x0 + (r() < 0.5 ? 3 : w - 4), cy = y0 + (r() < 0.5 ? 3 : h - 4); ellipse(g, cx, cy, 2.2, 1.6, shade(base, 0.55), 0.8); px(g, cx - 1, cy - 1, mix(base, '#ffffff', 0.3), 0.5); }
      x0 += w;
    }
  }
  crack(g, r, 20, 6, 15, 1.3, '#232c31', '#9aa8ad'); crack(g, r, 48, 38, 12, 2.0, '#232c31', '#9aa8ad');
  speckle(g, r, 0, 0, 64, 64, ['#dfe7e6', '#20292d'], 50, 0.28);
  return g;
}
// 16. stoneLight — светлый мраморовидный известняк с прожилками: алтарь, фонтан, подставки.
function texStoneLight(seed = 61) {
  const g = grid(64, 64), r = rng(seed), cols = ['#c2bca8', '#b6b09d', '#cbc5b1', '#bcb7a4'];
  rect(g, 0, 0, 64, 64, '#8a8676');
  for (const [y0, h, ws] of [[0, 32, [26, 38]], [32, 32, [12, 30, 22]]]) {
    let x0 = 0;
    for (const w of ws) {
      const base = pick(r, cols), sd = seed + x0 * 9 + y0;
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const x = x0 + i, y = y0 + j, v = Math.sin(x * 0.34 + y * 0.19 + Math.sin(y * 0.13 + sd) * 1.6 + sd * 0.1);
        let c = shade(base, 1.03 - (j / h) * 0.14 - (i / w) * 0.03 + (hash2(x, y, sd) - 0.5) * 0.08);
        if (Math.abs(v) > 0.93) c = mix(c, '#8e9188', 0.5); else if (Math.abs(v) < 0.06) c = mix(c, '#f0ebd8', 0.45);
        px(g, x, y, c);
      }
      hline(g, x0 + 1, y0 + 1, w - 2, mix(base, '#ffffff', 0.5)); vline(g, x0 + 1, y0 + 1, h - 2, mix(base, '#ffffff', 0.34)); hline(g, x0 + 1, y0 + h - 2, w - 2, shade(base, 0.7)); vline(g, x0 + w - 2, y0 + 1, h - 2, shade(base, 0.72));
      x0 += w;
    }
  }
  crack(g, r, 30, 8, 16, 1.6, '#7f7c6e', '#f4efdc'); crack(g, r, 12, 42, 12, 0.5, '#7f7c6e', '#f4efdc');
  speckle(g, r, 0, 0, 64, 64, ['#fffdf0', '#9a9688', '#d6cfb6'], 60, 0.35);
  return g;
}
// 17. whiteTile — кухонный «кабанчик»: глазурь, скруглённые уголки, трещины, грязь в швах.
function texWhiteTile(seed = 67) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => [jitter('#78725f', x, y, seed, 0.14)]); // раствор
  for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {
    const x0 = tx * 16, y0 = ty * 16, sd = seed + tx * 7 + ty * 13, base = pick(r, ['#dcd6c2', '#d3cdb8', '#e0dac7', '#cfc9b5', '#d8d1bc']);
    for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) {
      if ((i === 0 || i === 13) && (j === 0 || j === 13)) continue; // скруглённые уголки
      const x = x0 + i, y = y0 + j; let c = shade(base, 1.03 - (j / 13) * 0.1 + (hash2(x, y, sd) - 0.5) * 0.045);
      if (j === 0 || i === 0) c = mix(c, '#fff9e6', 0.5); if (j === 13 || i === 13) c = mix(c, '#78725f', 0.38); if (i === 1 && j < 9) c = mix(c, '#ffffff', 0.35);
      if (hash2(x, y, sd + 5) > 0.985) c = mix(c, '#8f8a78', 0.55); if (ty === 3 && hash2(x, y, seed + 3) < 0.25) c = mix(c, '#b7ab8b', 0.35);
      px(g, x, y, c);
    }
    if ((tx === 2 && ty === 1) || (tx === 0 && ty === 3)) crack(g, r, x0 + 8 + ri(r, -2, 2), y0 + ri(r, 1, 3), 13, 1.35 + ri(r, -1, 1) * 0.3, '#6f6a5c', '#fff8e2', 0.5);
    if (tx === 3 && ty === 2) { px(g, x0, y0, '#78725f'); px(g, x0 + 1, y0, '#8a8472'); px(g, x0, y0 + 1, '#8a8472'); px(g, x0 + 1, y0 + 1, '#5d5849'); }
  }
  for (let y = 0; y < 64; y++) for (const gx of [14, 15, 30, 31, 46, 47, 62, 63]) if (hash2(gx, y, seed + 8) < 0.32) px(g, gx, y, '#4f4a3d', 0.42);
  return g;
}
// 18–21. Ткани: бархат и парча с переплетением, переливом и дамасским узором (периоды 16/32 — бесшовно).
function texFabricRed(seed = 71) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const sheen = 0.5 + 0.5 * Math.sin((x / 64) * Math.PI * 2 + 0.8 + Math.sin(y * 0.07) * 0.5);
    let c = mix('#5c262e', '#8c3e48', 0.25 + sheen * 0.3); if (((x + y) & 1) === 0) c = shade(c, 0.94);
    const u = ((x % 32) + 32) % 32 - 15.5, v = ((y % 32) + 32) % 32 - 15.5, d = Math.abs(u) + Math.abs(v);
    const bu = (((x + 16) % 32) + 32) % 32 - 15.5, bv = (((y + 16) % 32) + 32) % 32 - 15.5, bd = Math.abs(bu) + Math.abs(bv);
    if (d > 11.2 && d < 13.6) c = mix(c, '#3c151d', 0.7); // контур большого ромба
    if (d <= 2.6) c = mix(c, '#d8a557', 0.8); // золотой бутон
    if (d > 3.8 && d < 5.4 && (Math.abs(u) < 1.1 || Math.abs(v) < 1.1)) c = mix(c, '#c28f4a', 0.7);
    if (d > 6.2 && d < 7.6 && Math.abs(Math.abs(u) - Math.abs(v)) < 1.0) c = mix(c, '#b0705a', 0.6);
    if (bd < 2.9) c = mix(c, Math.abs(bu) < 1.2 || Math.abs(bv) < 1.2 ? '#e0b360' : '#7d3540', 0.75); // малые ромбы
    if (hash2(x, y, seed) > 0.95) c = mix(c, '#2e1118', 0.4);
    return [c];
  });
  for (let i = 0; i < 26; i++) px(g, ri(r, 0, 63), ri(r, 0, 63), pick(r, ['#a6555c', '#3d161c']), 0.35);
  return g;
}
function texFabricGreen(seed = 73) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const sheen = 0.5 + 0.5 * Math.sin((x / 64) * Math.PI * 2 + 2.2 + y * 0.03);
    let c = mix('#314b3b', '#4f6d54', 0.22 + sheen * 0.3); if (((x + y) & 1) === 0) c = shade(c, 0.94);
    const u = ((x % 32) + 32) % 32 - 15.5, v = ((y % 32) + 32) % 32 - 15.5, d = Math.abs(u) + Math.abs(v), leaf = Math.abs(u) * 0.7 + Math.abs(v) * 0.7;
    if (d > 11 && d < 13.4) c = mix(c, '#1e3328', 0.72);
    if ((Math.abs(u) < 1.2 && Math.abs(v) < 7) || (Math.abs(v) < 1.1 && Math.abs(u) < 7)) c = mix(c, '#8a9a62', 0.65); // стебель-крест
    if (leaf > 2.2 && leaf < 4.2 && Math.abs(u) > 1.5 && Math.abs(v) > 1.5) c = mix(c, '#86a06a', 0.72); // листья
    if (d < 1.8) c = mix(c, '#d8a557', 0.85); // золотая ягода
    const bu = (((x + 16) % 32) + 32) % 32 - 15.5, bv = (((y + 16) % 32) + 32) % 32 - 15.5, bd = Math.abs(bu) + Math.abs(bv);
    if (bd < 3.4) c = mix(c, Math.abs(bu) < 1.2 || Math.abs(bv) < 1.2 ? '#9db07a' : '#243c2e', 0.78);
    if (hash2(x, y, seed) > 0.95) c = mix(c, '#1c3026', 0.4);
    return [c];
  });
  for (let i = 0; i < 24; i++) px(g, ri(r, 0, 63), ri(r, 0, 63), pick(r, ['#7c9070', '#22382b']), 0.3);
  return g;
}
function texFabricBlue(seed = 79) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const sheen = 0.5 + 0.5 * Math.sin((x / 64) * Math.PI * 2 + 4.0 + y * 0.04);
    let c = mix('#243a5a', '#3f5f8c', 0.2 + sheen * 0.3); if (((x + y) & 1) === 0) c = shade(c, 0.94);
    const u = ((x % 16) + 16) % 16 - 7.5, v = ((y % 16) + 16) % 16 - 7.5, d = Math.abs(u) + Math.abs(v);
    if (Math.abs(d - 7.4) < 0.7) c = mix(c, '#182a46', 0.66); // ромбовая решётка
    if (d < 1.3) c = mix(c, '#e0c078', 0.85); if (d > 1.7 && d < 2.9 && (Math.abs(u) < 0.9 || Math.abs(v) < 0.9)) c = mix(c, '#a9c4d4', 0.7);
    const su = (((x + 8) % 16) + 16) % 16 - 7.5, sv = (((y + 8) % 16) + 16) % 16 - 7.5, sd = Math.abs(su) + Math.abs(sv); // звёзды
    if (sd < 1.0) c = mix(c, '#ffe2a3', 0.9); if (sd > 1.7 && sd < 2.8 && (Math.abs(su) < 0.6 || Math.abs(sv) < 0.6)) c = mix(c, '#c9b27a', 0.8);
    if (hash2(x, y, seed) > 0.955) c = mix(c, '#16263f', 0.45);
    return [c];
  });
  for (let i = 0; i < 22; i++) px(g, ri(r, 0, 63), ri(r, 0, 63), pick(r, ['#7d99bd', '#182a46']), 0.3);
  return g;
}
function texFabricCream(seed = 83) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const warp = Math.sin((x / 64) * Math.PI * 16 + Math.sin(y * 0.1) * 0.6), weft = Math.sin((y / 64) * Math.PI * 16 + Math.cos(x * 0.1) * 0.6);
    let c = mix('#c2b594', '#ddd2b3', 0.5 + 0.22 * warp + 0.14 * weft);
    if (((x + y) & 1) === 0) c = shade(c, 0.95); if (((x >> 1) + (y >> 1)) % 2 === 0) c = shade(c, 0.97);
    c = mix(c, '#a99a78', 0.28 * Math.max(0, Math.sin((x + y * 0.4) * 0.16 + 0.7))); // складки
    const u = ((x % 32) + 32) % 32 - 15.5, v = ((y % 32) + 32) % 32 - 15.5;
    if (((Math.floor(x / 32) + Math.floor(y / 32)) & 1) === 0) { // вышивка в шахматном порядке
      if (Math.abs(u + v * 0.5) < 0.9 && v > 0 && v < 9) c = mix(c, '#5d7a5a', 0.82);
      if (Math.abs(u - v * 0.6 + 2) < 1.1 && v > 1 && v < 7) c = mix(c, '#6f8f62', 0.82);
      if (Math.abs(u + v * 0.5 - 3) < 1.2 && v > 2 && v < 8) c = mix(c, '#5d7a5a', 0.82);
      const fx = u + 1, fy = v + 3, fr = Math.sqrt(fx * fx + fy * fy);
      if (fr < 3.6 && fr > 1.2) c = mix(c, Math.abs(fx) < 1.1 || Math.abs(fy) < 1.1 ? '#a8473f' : '#c66a5a', 0.86);
      if (fr <= 1.3) c = mix(c, '#d8a557', 0.92);
      if ((Math.abs(u + 9) < 1.1 && Math.abs(v + 6) < 1.1) || (Math.abs(u - 9) < 1.1 && Math.abs(v - 7) < 1.1)) c = mix(c, '#b99655', 0.8);
    }
    return [c];
  });
  for (const [cx, cy, rr] of [[20, 50, 6], [52, 22, 5]]) for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const d = Math.sqrt(dx * dx + dy * dy); if (Math.abs(d - rr + 0.8) < 0.9 && hash2(cx + dx, cy + dy, seed) < 0.7) px(g, cx + dx, cy + dy, '#9c8460', 0.35); } // чайные кольца
  return g;
}
// 22. paper — старая бумага: волокна, лисьи пятна, заломы и чернильные крупинки.
function texPaper(seed = 89) {
  const g = grid(64, 64), r = rng(seed);
  fillFn(g, (x, y) => {
    const big = hash2(Math.floor(x / 11) + 4, Math.floor(y / 11) + 9, seed) * 0.55 + hash2(Math.floor(x / 4), Math.floor(y / 4), seed + 5) * 0.45;
    return [jitter(mix(mix('#cdbb92', '#dccfa9', 0.35 + big * 0.55), '#b6a077', Math.max(0, big - 0.62) * 1.1), x, y, seed + 2, 0.055)];
  });
  for (let i = 0; i < 64; i++) { const x = ri(r, 0, 63), y = ri(r, 0, 63), ang = r() * 6.28, len = ri(r, 2, 5), c = r() < 0.5 ? '#b29c74' : '#eee2c0'; let fx = x, fy = y; for (let k = 0; k < len; k++) { px(g, Math.round(fx), Math.round(fy), c, 0.5); const a2 = ang + (r() - 0.5) * 0.7; fx += Math.cos(a2); fy += Math.sin(a2); } } // волокна
  for (let i = 0; i < 7; i++) { const cx = ri(r, 0, 63), cy = ri(r, 0, 63), rr = ri(r, 2, 6), pc = pick(r, ['#a98a5e', '#b59468', '#8f734d']); for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const d = Math.sqrt(dx * dx + dy * dy); if (d <= rr && hash2(cx + dx, cy + dy, seed + i) < (1 - d / rr) * 0.8) px(g, cx + dx, cy + dy, pc, 0.28 + hash2(cx + dx, cy + dy, seed + 40 + i) * 0.22); } } // лисьи пятна
  for (const [ax, ay, bx, by] of [[3, 22, 62, 18], [40, 2, 46, 63]]) for (let t = 0; t <= 1; t += 0.02) { const x = Math.round(ax + (bx - ax) * t), y = Math.round(ay + (by - ay) * t); px(g, x, y + 1, '#8f7a58', 0.3); px(g, x, y - 1, '#f0e5c6', 0.32); } // заломы
  speckle(g, r, 0, 0, 64, 64, ['#4a3c2e', '#6b563e'], 18, 0.55);
  return g;
}
// 23–26. Книжные полки: два ряда корешков на деревянных полках; последняя книга переходит через край — бесшовно.
const SHELF_PAL = {
  warm: { spines: ['#b8863f', '#c99b4a', '#a2622e', '#d8a557', '#8a5a3a', '#d9c39a', '#6b3f2a', '#c28a5a', '#9c6b34'], bands: ['#ffe2a3', '#3a2418', '#ffc477', '#f3e6c4', '#ffe2a3'], dark: '#171009' },
  red: { spines: ['#7d3236', '#8e3a3a', '#6b2e36', '#9c4340', '#5a242c', '#a34e42', '#722a2f', '#8a3c34'], bands: ['#d8a557', '#3a1518', '#f3e6c4', '#ffc477', '#2a0f12'], dark: '#140a0b' },
  green: { spines: ['#33574c', '#3f6b55', '#486048', '#2b4a55', '#5d7f5a', '#345a5a', '#456b4e', '#3a6458'], bands: ['#d8a557', '#f3e6c4', '#1c3330', '#ffc477', '#d9c39a'], dark: '#0b1312' },
  old: { spines: ['#6e5a44', '#857052', '#5a4a3c', '#7a6a52', '#4e4438', '#94866b', '#66503e', '#7a6a58'], bands: ['#c9b27a', '#2a211b', '#d9c9a3', '#8a7a5c'], dark: '#100d0a' },
};
function texBooks(seed, pal, worn = false) {
  const g = grid(64, 64), r = rng(seed), T = SHELF_PAL[pal];
  rect(g, 0, 0, 64, 64, T.dark);
  for (let s = 0; s < 2; s++) {
    const sy = s * 32, plankY = sy + 27, sd = seed + s * 31;
    for (let y = sy + 1; y < plankY; y++) for (let x = 0; x < 64; x++) px(g, x, y, shade(T.dark, 0.72 + 0.55 * hash2(x, y, sd))); // задник ниши
    for (let x = 0; x < 64; x++) { const gr = 0.82 + 0.36 * hash2(x >> 1, sy, sd + 3); px(g, x, plankY, shade('#3d2718', gr * 1.3)); px(g, x, plankY + 1, shade('#624026', gr * 1.3)); px(g, x, plankY + 2, shade('#2c1c11', gr)); px(g, x, plankY + 3, '#160e09'); px(g, x, plankY + 4, '#0c0806'); } // полка
    let x = ri(r, 0, 2);
    const end = 64 + ri(r, 0, 2);
    while (x < end) {
      if (r() < (worn ? 0.16 : 0.08)) { x += ri(r, 2, 4); continue; } // просвет
      const w = Math.min(ri(r, 4, worn ? 7 : 8), end - x + 2);
      if (w < 3) break;
      const h = ri(r, worn ? 16 : 19, worn ? 23 : 25), top = plankY - h, base = pick(r, T.spines), bs = seed + x * 7 + sy, bc = T.bands[((x + sy) % T.bands.length + T.bands.length) % T.bands.length];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const bx = x + i, by = top + j;
        let k = 1.06 - (Math.abs(i - (w - 1) / 2) / w) * 0.52 + (hash2(bx, by, bs) - 0.5) * 0.14;
        if (i === 0) k *= 0.72; if (i === w - 1) k *= 0.62; if (j === 0) k *= 1.24; if (j < 2) k *= 1.1; if (j >= h - 2) k *= 0.74;
        let c = shade(base, k);
        if (w >= 4 && (j === 3 || j === 4 || j === h - 6 || j === h - 5)) c = mix(c, bc, 0.82); // тиснёные бинты
        if (w >= 4 && (j === 5 || j === h - 4)) c = mix(c, shade(base, 0.55), 0.7);
        const t1 = j === Math.floor(h * 0.34) || j === Math.floor(h * 0.34) + 3;
        if (t1 && i >= 1 && i <= w - 2) c = mix(c, '#ffe2a3', 0.8); // название-чёрточки
        if (j === Math.floor(h * 0.34) + 5 && i >= 1 && i <= w - 3) c = mix(c, '#ffe2a3', 0.62);
        if (w >= 6 && j === Math.floor(h * 0.58) && Math.abs(i - (w - 1) / 2) < 1.3) c = mix(c, '#ffe2a3', 0.85); // ромбик-эмблема
        if (worn && hash2(bx, by, bs + 9) > 0.9) c = mix(c, '#c9b992', 0.35);
        px(g, bx, by, c);
      }
      if (worn && r() < 0.55) { const n = ri(r, 1, 2), nx = x + ri(r, 0, w - 1); for (let k = 0; k < n; k++) px(g, nx + k, top + k, T.dark, 0.85); } // выщербленный верх
      vline(g, x + w, top + 2, h - 2, T.dark, 0.65);
      x += w + (r() < 0.3 ? 1 : 0);
    }
  }
  speckle(g, r, 0, 0, 64, 64, ['#d9c9a3', '#000000'], 30, 0.22);
  return g;
}
const texBooksWarm = (s = 101) => texBooks(s, 'warm'); // 23. booksWarm
const texBooksRed = (s = 103) => texBooks(s, 'red'); // 24. booksRed
const texBooksGreen = (s = 107) => texBooks(s, 'green'); // 25. booksGreen
const texBooksOld = (s = 109) => texBooks(s, 'old', true); // 26. booksOld
// ============================================================================================
// III. ОКНА И ВИТРАЖИ: стрельчатое окно с луной, витраж часовни, роза-окно
// ============================================================================================
// 30. windowMoon (48×72) — стрельчатое окно с луной, звёздами, облаком и свинцовым переплётом.
function texWindowMoon(seed = 101) {
  const g = grid(48, 72), r = rng(seed);
  for (let y = 0; y < 72; y++) for (let x = 0; x < 48; x++) { // каменная стена вокруг окна
    const row = Math.floor(y / 12), off = (row & 1) * 12, bx = (x + off) % 24, by = y % 12;
    let c = shade('#2c3a3c', 0.84 + 0.3 * hash2(Math.floor((x + off) / 24), row, seed) + (hash2(x, y, seed + 2) - 0.5) * 0.1);
    if (by === 0) c = '#131d1f'; else if (by === 1) c = mix(c, '#80948f', 0.3); if (bx === 0) c = '#172224'; else if (bx === 1) c = mix(c, '#80948f', 0.2);
    px(g, x, y, c);
  }
  const half = (y) => (y <= 34 ? 15 * Math.pow(Math.max(0, 1 - (34 - y) / 31.5), 0.58) : 15); // полуширина стрельчатой арки
  for (let y = 4; y <= 66; y++) {
    const hw = half(y), xl = Math.ceil(23.5 - hw), xr = Math.floor(23.5 + hw);
    for (let x = xl; x <= xr; x++) {
      const t = (y - 4) / 62;
      let c = mix('#081732', '#1f4866', smooth(t * 1.05)); c = mix(c, '#3a788e', Math.max(0, t - 0.62) * 1.3);
      if (hash2(x, y, seed + 5) > 0.972 && y < 58) c = mix(c, hash2(x, y, seed + 19) > 0.8 ? '#eef6ee' : '#a9cdd9', 0.8); // звёзды
      const mx = x - 27.5, my = y - 20.5, mr = Math.hypot(mx, my);
      if (mr < 13) c = mix(c, '#86b7c7', 0.46 * Math.pow(1 - mr / 13, 1.3)); // лунный ореол
      if (mr < 12.5 && hash2(x, y, seed + 12) < 0.1) c = mix(c, '#cfe6ea', 0.6);
      if (mr <= 7.4) { // луна с кратерами и лимбом
        c = mix('#f2f4e0', '#a9c2c0', clamp((mx + my * 0.7 + 3.4) / 12, 0, 1));
        if (hash2(x, y, seed + 8) > 0.84) c = mix(c, '#fffbe8', 0.7);
        for (const [kx, ky, kr] of [[-2.4, -2.2, 1.9], [2.4, 1.2, 2.5], [-1.2, 3.6, 1.5], [3.6, -3.6, 1.2]]) if (Math.hypot(mx - kx, my - ky) < kr) c = mix(c, '#8fb0b4', 0.62);
      }
      const cyw = y - 27 - Math.sin((x - 20) * 0.16) * 2.2; // облако поперёк луны
      if (Math.abs(cyw) < 1.4 + 0.9 * Math.sin(x * 0.16 + y * 0.5) && x > 12 && x < 46) c = mix(c, '#2c5870', 0.5);
      if ((x === 23 || x === 24) && y >= 34) c = '#0a1016'; // ставень-игла
      if (y === 34 || y === 47 || y === 59) c = mix(c, '#0a1016', 0.82); // поперечины
      if (y < 34 && (((x + y) % 12 === 0) || ((x - y + 240) % 12 === 0))) c = mix(c, '#0a1016', 0.4); // ромбовая сетка
      px(g, x, y, c);
    }
    px(g, xl - 1, y, '#819791'); px(g, xl - 2, y, '#4c6261', 0.85); px(g, xr + 1, y, '#0e1719'); px(g, xr + 2, y, '#1f2e30', 0.85); // каменные грани
  }
  hline(g, 16, 2, 15, '#566b6a'); hline(g, 19, 3, 9, '#9bb0aa'); vline(g, 23, 1, 4, '#3c5052'); hline(g, 22, 1, 3, '#c5d4cc'); // замковый камень
  for (let x = 2; x <= 45; x++) { px(g, x, 67, '#71877f'); px(g, x, 68, '#526766'); px(g, x, 69, '#334647'); px(g, x, 70, '#1a2729'); px(g, x, 71, '#0e1618'); } // подоконник
  for (let x = 7; x <= 41; x += 11) { vline(g, x, 67, 5, '#223133', 0.85); px(g, x + 1, 67, '#9db1aa', 0.75); }
  for (let i = 0; i < 12; i++) { const x = ri(r, 10, 37), y = ri(r, 8, 62); if (Math.abs(x - 23.5) <= half(y) - 1) { px(g, x, y, '#d6ecec', 0.5); px(g, x + 1, y + 1, '#bfe0e2', 0.3); } } // блики стекла
  return g;
}
// Цвета витражных стёкол по номерам регионов (общие для витража и розы-окна).
const GLASS_COL = {
  1: '#d8392f', 2: '#2f63c4', 20: '#fff1b8', 21: '#ffc24a', 22: '#3a6fd8', 23: '#ffe08a', 24: '#e0443a', 25: '#2f9f66', 26: '#3f78e0', 27: '#ffd45a', 28: '#ffd45a', 29: '#b0343c', 30: '#fff0b0', 31: '#ffd45a', 32: '#ffb347', 33: '#e8603a', 34: '#a22e38',
  35: '#e04a3a', 36: '#3a78d8', 37: '#2fa86a', 38: '#f0a83e', 39: '#8a55c0', 40: '#ffd45a', 41: '#f2b23e', 42: '#f0d2a6', 43: '#3a2418', 44: '#9a3a3a', 45: '#8a5a2e', 46: '#3f6fd0',
  47: '#ffd45a', 48: '#2a4fa8', 49: '#213f86', 50: '#e8b24a', 51: '#ffe9a3', 52: '#8a6a2a', 70: '#c99a45', 71: '#2a4a9a', 72: '#fff4c2', 73: '#ffb347', 74: '#f2e2b8', 75: '#d8a557', 76: '#a02c38',
};
// 31. stainedGlass (64×96) — витраж часовни: святой с золотым колоколом, роза-звезда и пять свечей.
function texStainedGlass(seed = 107) {
  const g = grid(64, 96), r = rng(seed), cx = 31.5;
  for (let y = 0; y < 96; y++) for (let x = 0; x < 64; x++) { // каменная рама
    const row = Math.floor(y / 12), off = (row & 1) * 10, bx = (x + off) % 20, by = y % 12;
    let c = shade('#28343a', 0.84 + 0.3 * hash2(Math.floor((x + off) / 20), row, seed) + (hash2(x, y, seed + 2) - 0.5) * 0.1);
    if (by === 0) c = '#0f171b'; else if (by === 1) c = mix(c, '#7b9098', 0.26); if (bx === 0) c = '#131d21'; else if (bx === 1) c = mix(c, '#7b9098', 0.18);
    px(g, x, y, c);
  }
  const gh = (y) => (y < 36 ? 24 * Math.pow(Math.max(0, 1 - (36 - y) / 33.5), 0.62) : 24); // полуширина готического проёма
  const inside = (x, y) => y >= 3 && y <= 89 && Math.abs(x - cx) <= gh(y) + 0.15;
  const lab = (x, y) => { // регион стекла: по нему строятся цвета и свинцовые швы
    if (!inside(x, y)) return 0;
    const ax = Math.abs(x - cx), hw = gh(y);
    if (hw - ax < 2) return 1 + (Math.floor((y + (x > cx ? 2 : 0)) / 5) & 1); // зубчатая кайма: рубин/сапфир
    if (y < 26) { const rr = Math.hypot(x - cx, y - 17); return rr < 2.6 ? 30 : rr < 8.2 ? (Math.cos(Math.atan2(y - 17, x - cx) * 6) > 0.12 ? (rr < 5.6 ? 31 : 32) : 33) : 34; } // роза-звезда
    if (y < 64) {
      if (ax < 12) {
        const hr = Math.hypot(x - cx, y - 33.5);
        if (hr > 7.1 && hr < 8.6) return 40; // обод нимба
        if (hr <= 7.1) {
          if (Math.hypot((x - cx) / 4.2, (y - 38.5) / 5.4) <= 1) return (y === 38 && (Math.abs(x - 29.5) < 1.1 || Math.abs(x - 33.5) < 1.1)) ? 43 : (y === 41 && Math.abs(x - cx) < 1.6) ? 44 : 42; // лик
          if (Math.hypot((x - cx) / 5.6, (y - 37.5) / 6.4) <= 1) return 45; // волосы
          return 41;
        }
        if (y >= 43 && ax <= 6.2 + Math.max(0, y - 44) * 0.52) { // фигура в синем одеянии
          if (y <= 46 && ax < (y - 42) * 1.3) return 42; // шея
          const bh = 4.6 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 54) / 4.6, 2)));
          if (y >= 50 && y <= 58 && ax <= bh) return y === 55 && ax < 1.2 ? 51 : 50; // золотой колокол
          if (y === 59 && ax < 1.2) return 52; if (y >= 51 && y <= 53 && ax >= 4.8 && ax < 7.2) return 42; // язычок и кисти
          if (ax < 1.2 && y > 46) return 47; return Math.abs(ax - 3.8) < 0.8 ? 48 : 46; // кайма и складки
        }
        return 49;
      }
      return 35 + ((Math.floor((y - 26) / 6) * 3 + (x > cx ? 2 : 0) + (Math.floor(ax / 4) & 1) * 4) % 5); // боковые ланцеты
    }
    if (y > 88) return 70; // золотое подножие
    const dxs = Math.abs(x - (16 + clamp(Math.round((x - 16) / 7.625), 0, 4) * 7.625));
    if (dxs < 1.4 && y >= 77 && y <= 86) return 74; // свеча
    if (dxs < 2.4 && (y === 76 || y === 87 || y === 88)) return 75; // подсвечник
    if (y < 69 && ax > 14 + (y - 64) * 1.2) return 76; // рубиновые углы
    const fr = Math.hypot(dxs, (77 - y - 4.2) * 0.8);
    return fr < 2.1 ? 72 : fr < 4.4 ? 73 : 71; // пламя и сапфировое поле
  };
  for (let y = 3; y <= 89; y++) {
    const xl = Math.ceil(cx - gh(y)), xr = Math.floor(cx + gh(y));
    for (let x = xl; x <= xr; x++) {
      const l = lab(x, y); let c = GLASS_COL[l] || '#888888';
      c = shade(c, 0.86 + 0.24 * hash2(x >> 1, y >> 1, seed + 3) + 0.08 * Math.sin((x + y) * 0.35)); // неоднородность стекла
      const gl = Math.max(0, 1 - Math.hypot(x - 31.5, y - 82) / 25) * 0.48 + Math.max(0, 1 - Math.hypot(x - 31.5, y - 36) / 22) * 0.34;
      c = mix(c, '#fff2c8', Math.min(0.5, gl * ((l >= 20 && l <= 34) || l === 40 || l === 41 ? 0.25 : 0.22))); // подсветка изнутри
      if (lab(x + 1, y) !== l || lab(x - 1, y) !== l || lab(x, y + 1) !== l || lab(x, y - 1) !== l) c = '#070b10'; // свинцовый шов
      else if (hash2(x, y, seed + 21) > 0.975) c = mix(c, '#fff8dc', 0.4);
      px(g, x, y, c);
    }
    px(g, xl - 1, y, '#8499a0'); px(g, xl - 2, y, '#4a5f68', 0.85); px(g, xr + 1, y, '#0c1418'); px(g, xr + 2, y, '#1d2a30', 0.85);
  }
  for (let x = 3; x <= 60; x++) { px(g, x, 90, '#687f86'); px(g, x, 91, '#52686e'); px(g, x, 92, '#3a4d54'); px(g, x, 93, '#26363c'); px(g, x, 94, '#172327'); px(g, x, 95, '#0d1518'); } // подоконник
  for (let x = 11; x <= 52; x += 10) { vline(g, x, 90, 6, '#162226', 0.8); px(g, x + 1, 90, '#a3b5b4', 0.7); }
  hline(g, 24, 2, 15, '#60777e'); hline(g, 27, 3, 9, '#a9bab8'); px(g, 31, 1, '#d6e2dc');
  return g;
}
// доп. roseWindow (64×64) — круглая готическая роза: восемь лепестков в золотой оправе, звезда и зубчатый обод.
function texRoseWindow(seed = 113) {
  const g = grid(64, 64), cx = 31.5, cy = 31.5;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { // стена вокруг розы
    let c = shade('#2a363b', 0.86 + 0.26 * hash2(x >> 3, (y >> 4) + Math.floor((x >> 3) & 1) * 3, seed) + (hash2(x, y, seed + 2) - 0.5) * 0.1);
    if (y % 16 === 0 || ((x + (Math.floor(y / 16) & 1) * 16) % 32) === 0) c = '#0f171b'; else if (y % 16 === 1 || ((x + (Math.floor(y / 16) & 1) * 16) % 32) === 1) c = mix(c, '#7b9098', 0.22);
    px(g, x, y, c);
  }
  const lab = (x, y) => {
    const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy), turn = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2), sec = Math.floor(turn * 8) % 8, mid = turn * 8 - Math.floor(turn * 8);
    if (rr > 29.3) return 0;
    if (rr > 26.3) return 1 + (Math.floor(turn * 16) & 1); // зубчатый ободок: рубин/сапфир
    if (rr > 23.2) return 10; // каменное кольцо
    if (rr < 3.4) return 20; // золотая сердцевина
    if (rr < 7.6) return rr < 5.8 ? (sec & 1 ? 21 : 22) : 23; // внутренняя звезда
    if (rr < 19.3) { // восемь лепестков: рубин/изумруд/сапфир в золотой оправе, между ними свинец
      if (mid < 0.1 || mid > 0.9) return 27; if (rr < 7.8 + 5.3 * Math.pow(Math.sin(mid * Math.PI), 0.72)) return 11; if (rr > 18.4) return 27;
      return 24 + (sec % 3);
    }
    return (Math.floor(turn * 16) & 1) ? 28 : 29; // малые розетки обода
  };
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const l = lab(x, y); if (!l) continue;
    const rr = Math.hypot(x - cx, y - cy);
    if (l === 11) { px(g, x, y, shade('#0d1418', 0.9 + 0.3 * hash2(x, y, seed + 7))); continue; } // свинец между лепестками
    if (l === 10) { px(g, x, y, shade(mix('#556a68', '#a9b8ae', clamp(((x - cx) + (y - cy)) / 40 + 0.5, 0, 1)), 0.8 + 0.25 * hash2(x, y, seed + 5))); continue; } // каменное кольцо
    let c = ROSE_COL[l] || '#888888';
    c = shade(c, 0.86 + 0.24 * hash2(x >> 1, y >> 1, seed + 3)); c = mix(c, '#fff2c8', Math.min(0.42, Math.max(0, 1 - rr / 26) * 0.42)); // свет из середины
    if (lab(x + 1, y) !== l || lab(x - 1, y) !== l || lab(x, y + 1) !== l || lab(x, y - 1) !== l) c = '#070b10'; // свинцовый шов
    px(g, x, y, c);
  }
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const rr = Math.hypot(x - cx, y - cy); if (rr > 29.3 && rr <= 31.4) px(g, x, y, shade(mix('#3a4a4c', '#9aaba4', clamp(0.5 + ((x - cx) + (y - cy)) / 52, 0, 1)), 0.9 + 0.2 * hash2(x, y, seed + 9)), 0.94); } // каменный обод
  return g;
}
const ROSE_COL = GLASS_COL; // роза-окно пользуется той же палитрой стёкол
// ============================================================================================
// IV. ПОРТРЕТЫ 48×64: тёмная масляная живопись в золочёных рамах
// ============================================================================================
// 32. portraitLady — «Хозяйка Вереска»: бледная дама в бордовом платье, кружевной воротник-стюарт, диадема.
function texPortraitLady(seed = 127) {
  const g = portraitBase(seed, { bgA: '#3c4430', bgB: '#1b211a', bgHi: '#74744a', fHi: '#ffe9b0', fMid: '#c9964a', fLo: '#5e3d1c' });
  ellipse(g, 24, 15, 8.5, 5.5, '#2a1a14'); ellipse(g, 24, 14, 5, 3, '#3a251b'); // причёска
  for (let y = 42; y <= 60; y++) { const hw = Math.min(19, 6 + (y - 42) * 0.95); for (let x = Math.round(24 - hw); x <= Math.round(24 + hw); x++) { let c = shade('#7a3340', 0.7 + 0.45 * ((x - (24 - hw)) / (2 * hw))); if (y === 42) c = '#d8a557'; if (y > 46 && y < 57 && Math.abs(Math.abs(x - 24) - 10.5) < 3.4) c = mix(c, '#b0646a', 0.42); px(g, x, y, c); } } // платье с рукавами
  for (let y = 46; y <= 60; y++) for (let x = Math.round(24 - (y - 43) * 0.55); x <= Math.round(24 + (y - 43) * 0.55); x++) px(g, x, y, (Math.abs(x - 24) < 1.2 && y % 4 === 0) ? '#ffe2a3' : ((Math.abs((x - 24) + (((y - 46) % 6) - 3) * 0.5) < 0.8) ? '#b98a48' : '#3d1820')); // корсет с золотым узором
  for (let y = 35; y <= 43; y++) for (let x = 9; x <= 39; x++) { const dx = (x - 24) / 14.5, dy = (y - 41) / 6.2, q = dx * dx + dy * dy; if (q <= 1 && q >= 0.2 && y < 41 + Math.abs(dx) * 3) px(g, x, y, q < 0.33 ? '#8a7f64' : ((x + y * 2) % 3 === 0 ? '#8f876c' : mix('#cfc4a6', '#efe6cc', hash2(x, y, seed + 4)))); } // кружевной воротник-стюарт
  rect(g, 21, 32, 6, 6, '#b99a7e'); hline(g, 22, 33, 4, '#8f725a'); // шея
  for (let y = 19; y <= 34; y++) for (let x = 17; x <= 31; x++) { const dx = (x - 24) / 5.6, dy = (y - 26) / 7.2, q = dx * dx + dy * dy; if (q > 1) continue; let c = mix('#c9ab8b', '#f0dabb', clamp(0.5 + 0.5 * dx - dy * 0.16, 0, 1)); if (q > 0.72) c = mix(c, '#7f634e', 0.45); px(g, x, y, c); } // овал лица
  hline(g, 20, 24, 3, '#4a3226'); hline(g, 26, 24, 3, '#4a3226'); px(g, 24, 24, '#8f725a'); // брови
  for (const ex of [21, 27]) { px(g, ex, 26, '#2a1a16'); px(g, ex + 1, 26, '#2a1a16'); px(g, ex, 25, '#5a4030'); px(g, ex + 1, 25, '#f4ead2'); px(g, ex + 1, 27, '#a08066', 0.7); } // глаза
  vline(g, 24, 28, 3, '#a08066'); px(g, 24, 31, '#6f5344'); px(g, 23, 31, '#8f6f5a'); // нос
  hline(g, 22, 33, 5, '#9a3a42'); hline(g, 23, 34, 3, '#6f262f'); px(g, 23, 33, '#d48078'); px(g, 28, 30, '#d49a8a', 0.55); px(g, 20, 30, '#d49a8a', 0.45); // губы и румянец
  for (let y = 14; y <= 35; y++) for (let x = 14; x <= 34; x++) { const q = Math.pow((x - 24) / 9.4, 2) + Math.pow((y - 23.5) / 9.8, 2), face = Math.pow((x - 24) / 5.6, 2) + Math.pow((y - 26.5) / 7.3, 2); if (q <= 1 && face > 1.02) px(g, x, y, Math.abs(x - 24) < 1 && y < 20 ? '#b99a7e' : ((x + y * 2) % 5 === 0 ? '#4a2c1e' : (x - y + 40) % 7 === 0 ? '#120b09' : '#261711')); } // волосы с пробором
  for (let k = 0; k < 9; k++) { const a = Math.PI * (0.12 + 0.76 * k / 8), qx = Math.round(24 - Math.cos(a) * 7.5), qy = Math.round(43 + Math.sin(a) * 2.6); px(g, qx, qy, '#f5edda'); px(g, qx, qy + 1, '#8c8068', 0.8); } // жемчужное ожерелье
  px(g, 24, 47, '#b03038'); px(g, 24, 46, '#ffe2a3'); px(g, 23, 47, '#e06a60'); // брошь
  for (let k = 0; k < 5; k++) { px(g, 20 + k * 2, 17 + Math.abs(k - 2), '#d8a557'); px(g, 20 + k * 2, 16 + Math.abs(k - 2), k === 2 ? '#e05050' : '#ffe2a3'); } // диадема
  return agePortrait(g, seed + 5, [[9, 10, 24, 1.15], [34, 42, 16, 2.1]]);
}
// 33. portraitLord — «Хозяин Вереска»: суровый лорд с усами и бородой клинышком, стальная кираса, эполеты.
function texPortraitLord(seed = 131) {
  const g = portraitBase(seed, { bgA: '#5a262a', bgB: '#251317', bgHi: '#8a4438', fHi: '#e8c078', fMid: '#a67a3a', fLo: '#4a2f14' });
  for (let y = 41; y <= 60; y++) { const hw = Math.min(20, 7 + (y - 41) * 0.9); for (let x = Math.round(24 - hw); x <= Math.round(24 + hw); x++) { let c = shade('#232f38', 0.7 + 0.5 * ((x - (24 - hw)) / (2 * hw))); if (Math.abs(x - 24) < 1 && y % 4 === 1) c = '#d8a557'; px(g, x, y, c); } } // тёмный камзол с золотыми пуговицами
  for (let y = 43; y <= 54; y++) { const w = Math.round(10 - (y - 43) * 0.7); for (let x = 24 - w; x <= 24 + w; x++) { const k = 1 - Math.abs(x - 24) / (w + 2); if (y >= 44 + Math.abs(x - 24) * 0.25) px(g, x, y, shade(mix('#51636e', '#9fb2ba', k * 0.7), 0.9 + 0.2 * hash2(x, y, seed + 3))); } } // стальная кираса
  hline(g, 16, 42, 17, '#d8a557'); hline(g, 16, 43, 17, '#8a6528'); // золотой воротник-цепь
  for (const [ax, ay] of [[11, 44], [37, 44]]) { ellipse(g, ax, ay, 4.2, 2.6, '#b98a3e'); ellipse(g, ax, ay - 0.8, 3.2, 1.3, '#ffd98a'); ellipse(g, ax, ay + 1.2, 3.6, 1.2, '#7a5626'); } // эполеты
  rect(g, 21, 35, 6, 7, '#b0916f'); // шея
  for (let y = 20; y <= 41; y++) for (let x = 16; x <= 32; x++) { let c = null; const q = Math.pow((x - 24) / 6.3, 2) + Math.pow((y - 27.5) / 8.2, 2); if (q <= 1) { let s = mix('#b89a76', '#e2c8a2', clamp(0.55 + 0.45 * (x - 24) / 6.3 - (y - 27) * 0.03, 0, 1)); if (q > 0.74) s = mix(s, '#7a5f48', 0.42); c = s; } const hairQ = Math.pow((x - 24) / 8.2, 2) + Math.pow((y - 24.5) / 8.8, 2); if (y < 27 && hairQ <= 1 && (q > 1 || x < 19 || x > 29)) c = ((x + y) % 4 === 0) ? '#4f3a2c' : '#261a14'; if (c) px(g, x, y, c); } // лицо и волосы с залысинами
  hline(g, 19, 24, 4, '#2e211a'); hline(g, 26, 24, 4, '#2e211a'); hline(g, 20, 25, 3, '#3a2a20'); hline(g, 26, 25, 3, '#3a2a20'); // тяжёлые брови
  for (const ex of [21, 27]) { px(g, ex, 27, '#f1e4c8'); px(g, ex + 1, 27, '#1c1410'); px(g, ex, 27, '#1c1410'); px(g, ex + 1, 28, '#8a6c52', 0.8); } // глаза
  vline(g, 24, 28, 4, '#8a6c54'); px(g, 24, 32, '#6a4c3c'); px(g, 22, 32, '#8a6c54'); px(g, 26, 32, '#8a6c54'); // нос
  hline(g, 20, 33, 9, '#2f211b'); px(g, 19, 34, '#2f211b'); px(g, 29, 34, '#2f211b'); px(g, 23, 35, '#3a2a20'); // усы
  for (let y = 34; y <= 41; y++) for (let x = 20; x <= 28; x++) { const w = Math.max(0.6, 3.6 - (y - 34) * 0.42); if (Math.abs(x - 24) <= w) px(g, x, y, (x % 2 === 0) ? '#4a382c' : ((y > 36 && hash2(x, y, seed) > 0.6) ? '#d4c9b2' : '#33251d')); } // борода клинышком с проседью
  return agePortrait(g, seed + 5, [[8, 14, 22, 1.25], [36, 34, 18, 2.2]]);
}
// 34. portraitFounder — «Основатель»: седой старец в капюшоне с свечой и книгой, тёмная бронзовая рама.
function texPortraitFounder(seed = 137) {
  const g = portraitBase(seed, { bgA: '#1c3436', bgB: '#0a1518', bgHi: '#3f6a68', fHi: '#c9b070', fMid: '#7a6234', fLo: '#2e2212' });
  ellipse(g, 24, 26, 15, 18, '#14282a'); ellipse(g, 24, 27, 13, 16, '#1d3839'); // капюшон-тень
  for (let y = 38; y <= 60; y++) { const hw = Math.min(20, 9 + (y - 38) * 0.55); for (let x = Math.round(24 - hw); x <= Math.round(24 + hw); x++) { const k = 0.55 + 0.6 * ((x - (24 - hw)) / (2 * hw)) - (y - 38) * 0.005; let c = shade('#25484a', k); if (Math.abs(x - 24) < 1.1) c = '#132a2c'; if (Math.abs(Math.abs(x - 24) - 8) < 0.8) c = shade('#3d6a66', k); if (hash2(x, y, seed + 3) > 0.93) c = mix(c, '#0c1b1d', 0.5); px(g, x, y, c); } } // ряса и складки
  for (let y = 15; y <= 34; y++) for (let x = 12; x <= 36; x++) { const q = Math.pow((x - 24) / 12.6, 2) + Math.pow((y - 25) / 12.5, 2); if (q <= 1 && q > 0.42 && (y > 24 || Math.abs(x - 24) > 7)) px(g, x, y, (x < 20 && (x + y) % 3 === 0) ? '#4a7a74' : ((x > 28 && (x + y) % 4 === 0) ? '#325b58' : '#1f4042')); } // края капюшона
  for (let y = 21; y <= 34; y++) for (let x = 19; x <= 29; x++) { const q = Math.pow((x - 24) / 4.9, 2) + Math.pow((y - 27.5) / 6.6, 2); if (q <= 1) px(g, x, y, shade(mix('#8f8672', '#cfc2a8', clamp(0.55 + 0.4 * (x - 24) / 5 - (y - 27) * 0.05, 0, 1)), 0.95)); } // измождённое лицо
  for (const ex of [21, 27]) { px(g, ex, 27, '#17110d'); px(g, ex + 1, 27, '#17110d'); px(g, ex, 28, '#2a1f18'); px(g, ex + 1, 28, '#2a1f18'); px(g, ex + 1, 27, '#e8d9a8'); } // запавшие глаза с искрой
  hline(g, 20, 25, 3, '#4a4034'); hline(g, 26, 25, 3, '#4a4034'); vline(g, 24, 28, 4, '#6a5e4c'); px(g, 23, 32, '#5a4c3c'); // брови и нос
  for (let y = 33; y <= 52; y++) for (let x = 15; x <= 33; x++) { const w = y < 39 ? 5.4 : Math.max(0.8, 5.4 - (y - 39) * 0.36); if (Math.abs(x - 24) <= w) { let c = (x % 2 === 0) ? '#d2ccb8' : ((x + y) % 3 === 0 ? '#9a9584' : '#b9b4a0'); if (y > 46) c = mix(c, '#6f7a74', (y - 46) * 0.12); px(g, x, y, c); } } // длинная белая борода
  for (let y = 47; y <= 51; y++) for (let x = 34; x <= 39; x++) px(g, x, y, (x === 35 || (y === 49 && x < 39)) ? '#d8c8a4' : ((y - 47) % 2 === 0 ? '#39140f' : '#5a1f1a')); // рукав с золотой обшивкой
  ellipse(g, 36, 51, 3.2, 2.0, '#b5a488'); px(g, 35, 50, '#efe2c4'); px(g, 36, 49, '#efe2c4'); px(g, 37, 50, '#efe2c4'); px(g, 38, 49, '#8a7a5e'); // кисть на свече
  for (let y = 39; y <= 49; y++) for (let x = 36; x <= 39; x++) px(g, x, y, shade(mix('#c2b28c', '#f3e8c4', clamp(1 - Math.abs(x - 37.5) / 2.6, 0, 1)), 1 - Math.max(0, y - 47) * 0.03)); // свеча
  px(g, 37, 42, '#d8c9a0'); px(g, 37, 41, '#f3e8c4'); px(g, 38, 43, '#d8c9a0'); // наплывы воска
  for (const [x, y, c] of [[37, 38, '#fff0b4'], [38, 38, '#ffc477'], [37, 37, '#fff0b4'], [38, 37, '#ffe2a3'], [37, 36, '#ffc477'], [38, 36, '#ffc477'], [37, 35, '#ffc477'], [38, 35, '#ff9b32'], [37, 34, '#ff9b32'], [37, 39, '#ff9b32'], [38, 39, '#ff9b32']]) px(g, x, y, c); // пламя
  for (let y = 30; y <= 56; y++) for (let x = 27; x <= 43; x++) { const dd = Math.hypot(x - 37, y - 37); if (dd < 11 && hash2(x, y, seed + 11) < 0.55 * (1 - dd / 11)) px(g, x, y, '#ffb765', 0.2); } // тёплый отсвет на бороде и рясе
  for (let y = 51; y <= 59; y++) for (let x = 9; x <= 19; x++) { let c = '#3a2418'; if (x === 9 || y === 51 || y === 59) c = '#1c110c'; if (x === 10 || y === 52) c = '#7a5232'; if (x >= 16 && y >= 53 && y <= 57) c = ((x + y) % 2 === 0) ? '#e2d5ad' : '#8f8468'; if ((x + y) % 4 === 0 && x < 16) c = '#b98a3e'; px(g, x, y, c); } // книга
  ellipse(g, 11, 51, 2.8, 1.7, '#b5a488'); px(g, 13, 51, '#e8dab8'); px(g, 12, 50, '#efe2c4'); // кисть на книге
  return agePortrait(g, seed + 5, [[10, 12, 24, 1.2], [36, 40, 17, 2.15]]);
}
// ============================================================================================
// V. ГОБЕЛЕНЫ 48×80, ЗЕРКАЛО 48×64, ЧАСЫ 48×48
// ============================================================================================
// 35. tapestryA (48×80) — шпалера «Олень в ночном лесу»: мильфлёр, дуб, полумесяц, башенка, рогатый олень.
function texTapestryA(seed = 151) {
  const g = grid(48, 80), r = rng(seed);
  for (let y = 0; y < 80; y++) for (let x = 0; x < 48; x++) { const t = y / 79; let c = mix('#1c3a34', '#2f5140', smooth(t * 0.9 + 0.1 * Math.sin(x * 0.26 + y * 0.1))); c = mix(c, '#3f6a50', 0.22 * Math.max(0, Math.sin(x * 0.13 + 1.2)) * Math.max(0, 1 - t * 0.6)); if ((x + y * 2) % 5 === 0) c = shade(c, 0.9); if (y % 3 === 0) c = shade(c, 0.93); px(g, x, y, c); } // фон-вердюра и переплетение
  for (let y = 1; y < 77; y++) for (let x = 0; x < 48; x++) { const e = Math.min(x, 47 - x, y - 1, 77 - y); if (e < 4) { let c = e === 0 ? '#1a120e' : e === 1 ? '#4a2228' : e === 2 ? '#c9964a' : '#6e4a22'; if (e === 2 && ((y + (x < 24 ? x : 48 - x)) % 8 < 2)) c = '#ffe2a3'; if ((e === 1 || e === 3) && (y + x) % 8 === 3) c = '#f3e6c4'; px(g, x, y, c); } } // бордюр с ромбами и жемчужинами
  hline(g, 0, 0, 48, '#2a1a12'); hline(g, 0, 1, 48, '#5a3a22'); for (const x of [4, 20, 28, 44]) { px(g, x, 0, '#e8c26a'); px(g, x, 1, '#8a6528'); } // деревянный валик
  for (let y = 60; y < 77; y++) for (let x = 4; x < 44; x++) { const hill = 61 + Math.round(Math.sin(x * 0.16 + 0.6) * 1.8); if (y >= hill) px(g, x, y, (x + y) % 4 === 0 ? '#3f6a4a' : hash2(x, y, seed) > 0.72 ? '#507a50' : '#33573e'); } // трава
  for (const [tx, th] of [[9, 20], [14, 14], [40, 18], [42, 12]]) for (let k = 0; k < th; k++) for (let x = tx - Math.floor(k * 0.3) - 1; x <= tx + Math.floor(k * 0.3) + 1; x++) px(g, x, 63 - k, hash2(x, k, seed + 5) > 0.5 ? '#1a3a38' : '#163230'); // ели
  for (let y = 47; y <= 60; y++) for (let x = 15; x <= 20; x++) { if (y === 47 && (x === 15 || x === 17 || x === 19)) continue; px(g, x, y, shade('#3f5258', x < 17 ? 1.2 : 0.82)); if (y === 54 && (x === 17 || x === 18)) px(g, x, y, '#ffc477'); } // башня с тёплым окном
  px(g, 16, 46, '#5a2a32'); px(g, 17, 46, '#7a3a3c'); px(g, 18, 46, '#7a3a3c'); px(g, 19, 46, '#5a2a32'); // крыша башни
  for (let y = 8; y <= 19; y++) for (let x = 6; x <= 17; x++) if (Math.hypot(x - 11.5, y - 13.5) < 4.4 && Math.hypot(x - 14, y - 12.4) > 3.6) px(g, x, y, hash2(x, y, seed + 2) > 0.3 ? '#f0d68a' : '#c9a45a'); // полумесяц
  for (let y = 36; y <= 69; y++) for (let x = 33; x <= 36; x++) if (Math.abs(x - 34.5) <= 2.2 - (y - 36) * 0.035) px(g, x, y, shade('#523424', 0.8 + 0.4 * hash2(x, y, seed + 4))); // ствол дуба
  for (const [cx, cy, rr] of [[34, 29, 8.5], [27, 34, 5.5], [40, 35, 5.5], [33, 22, 5]]) for (let y = Math.round(cy - rr); y <= cy + rr; y++) for (let x = Math.round(cx - rr); x <= cx + rr; x++) if (Math.hypot(x - cx, y - cy) + (hash2(x, y, seed + 6) - 0.5) * 2.4 <= rr) px(g, x, y, hash2(x, y, seed + 7) > 0.78 ? '#86a868' : hash2(x, y, seed + 8) > 0.5 ? '#3c6a4c' : '#2a5240'); // крона
  for (let y = 49; y <= 62; y++) for (let x = 15; x <= 30; x++) { const q = Math.pow((x - 22) / 8.6, 2) + Math.pow((y - 56) / 5.2, 2); if (q <= 1) px(g, x, y, hash2(x, y, seed + 9) > 0.9 ? '#f3e6c4' : mix('#8a7a58', '#e0cfa0', clamp(0.55 + 0.4 * (y - 50) / 12 - 0.25 * q, 0, 1))); } // туловище оленя в пятнышках
  for (let y = 42; y <= 54; y++) for (let x = 26; x <= 32; x++) if (Math.abs(x - (28.5 + (54 - y) * 0.12)) <= (Math.abs(y - 48) < 3 ? 2.1 : 1.6)) px(g, x, y, x > 28 ? '#c9b88a' : '#a8946a'); // шея
  ellipse(g, 31, 42, 3.2, 2.2, '#d2c090'); ellipse(g, 33.5, 43.2, 1.8, 1.4, '#8a7a58'); ellipse(g, 29.5, 39.8, 1.4, 1.2, '#b8a678'); px(g, 33, 42, '#1c1410'); px(g, 32, 41, '#f3e6c4'); // голова
  for (const [lx, ly, ll] of [[17, 60, 9], [19, 61, 8], [26, 60, 9], [28, 61, 8]]) for (let k = 0; k < ll; k++) { const off = k > 5 ? Math.round((k - 5) * 0.2) : 0; px(g, lx + off, ly + k, k > ll - 3 ? '#2a1c14' : (lx < 22 ? '#8a7a58' : '#c2af82')); px(g, lx + 1 + off, ly + k, '#b8a578', 0.85); } // ноги
  for (const [x0, y0, x1, y1] of [[30, 40, 26, 31], [30, 40, 34, 32], [27, 34, 22, 31], [27, 34, 27, 27], [33, 35, 38, 31], [33, 35, 33, 28], [25, 33, 21, 27], [35, 34, 39, 33]]) line(g, x0, y0, x1, y1, '#e0cfa0'); // ветвистые рога
  for (let i = 0; i < 15; i++) { const x = ri(r, 6, 41), y = ri(r, 8, 70); if (y > 58 && x > 14 && x < 31) continue; const fc = pick(r, ['#e8d9b0', '#c95a4a', '#e0b360', '#86a8c8']); px(g, x, y, fc); px(g, x + 1, y, fc); px(g, x, y - 1, fc); px(g, x + 1, y - 1, '#f3e6c4', 0.8); px(g, x, y + 1, '#3f6a4a'); } // цветы мильфлёра
  for (let x = 4; x < 44; x++) for (let k = 0; k < 2 + (x % 3 === 0 ? 1 : 0); k++) px(g, x, 77 + k, x % 2 ? '#d8a557' : '#a67a3a', 0.95 - k * 0.15); // бахрома
  return g;
}
// 36. tapestryB (48×80) — шпалера «Полночный колокол»: золотой колокол над пятью свечами, звёзды, лучи.
function texTapestryB(seed = 157) {
  const g = grid(48, 80), r = rng(seed);
  for (let y = 0; y < 80; y++) for (let x = 0; x < 48; x++) { const t = y / 79; let c = mix('#101a36', '#1d3156', smooth(t * 0.8 + 0.2 * Math.sin(x * 0.22 + y * 0.14))); c = mix(c, '#3a5a8a', 0.16 * Math.max(0, Math.sin((x + 8) * 0.2 + y * 0.05)) * (1 - t * 0.5)); if ((x + y * 2) % 5 === 0) c = shade(c, 0.9); if (y % 3 === 0) c = shade(c, 0.94); px(g, x, y, c); } // синее поле и переплетение
  for (let y = 1; y < 77; y++) for (let x = 0; x < 48; x++) { const e = Math.min(x, 47 - x, y - 1, 77 - y); if (e < 4) { let c = e === 0 ? '#140c0c' : e === 1 ? '#4a1c26' : e === 2 ? '#c9964a' : '#6e4a22'; if (e === 2 && ((y + (x < 24 ? x : 48 - x) * 2) % 6 < 2)) c = '#ffe2a3'; if ((e === 1 || e === 3) && (y + x) % 12 === 5) c = '#f3e6c4'; px(g, x, y, c); } } // бордюр с зигзагом и жемчужинами
  hline(g, 0, 0, 48, '#2a1a12'); hline(g, 0, 1, 48, '#5a3a22'); for (const x of [4, 20, 28, 44]) { px(g, x, 0, '#e8c26a'); px(g, x, 1, '#8a6528'); }
  for (let i = 0; i < 34; i++) { const x = ri(r, 6, 41), y = ri(r, 5, 43), b = r(); px(g, x, y, '#f0e2b0', 0.45 + b * 0.5); if (b > 0.8) { px(g, x - 1, y, '#d8c088', 0.6); px(g, x + 1, y, '#d8c088', 0.6); px(g, x, y - 1, '#d8c088', 0.6); px(g, x, y + 1, '#d8c088', 0.6); } } // звёзды
  for (let y = 10; y <= 46; y++) for (let x = 8; x <= 40; x++) { const dx = x - 24, dy = y - 27, rr = Math.hypot(dx, dy), ang = Math.atan2(dy, dx); if (rr > 11 && rr < 20 && Math.abs(Math.sin(ang * 9 + 0.4)) > 0.8) px(g, x, y, '#e0b360', 0.32 * (1 - (rr - 11) / 9)); } // лучи сияния
  for (let y = 4; y <= 18; y++) { px(g, 23 + (y % 4 === 2 ? 1 : 0), y, '#d8a557'); px(g, 24 + (y % 4 === 2 ? 1 : 0), y, '#8a6528'); } // цепь
  ellipse(g, 24, 17, 3.4, 1.9, '#d8a557'); ellipse(g, 23, 16.4, 1.9, 1.0, '#ffe2a3'); px(g, 24, 14, '#8a6528'); px(g, 24, 15, '#ffe2a3'); // оголовок крепления
  for (let y = 17; y <= 36; y++) for (let x = 12; x <= 36; x++) { const u = (y - 17) / 19, hw = 2.4 + 10.4 * Math.pow(u, 1.7); if (Math.abs(x - 24) <= hw) { let c = mix('#8a5a24', '#ffd98a', clamp(1 - Math.abs(x - 21) / 9 - u * 0.2, 0, 1)); if (y === 23 || y === 29) c = mix(c, '#8a5a24', 0.6); if (u > 0.9) c = mix(c, '#ffe9a8', 0.45); px(g, x, y, c); } } // колокол с гранями
  for (let y = 34; y <= 37; y++) for (let x = 9; x <= 39; x++) { const hw = Math.min(13.5, 12.4 + (y - 34) * 0.7); if (Math.abs(x - 24) <= hw) px(g, x, y, y === 34 ? '#ffe2a3' : y === 37 ? '#4a2c14' : '#a87832'); } // раструб
  for (let y = 38; y <= 42; y++) for (let x = 21; x <= 27; x++) if (Math.abs(x - 24) <= Math.max(0.6, 2.6 - (y - 38) * 0.55)) px(g, x, y, x < 24 ? '#e8c26a' : '#8a6528'); // язычок
  for (let y = 68; y <= 73; y++) for (let x = 8; x <= 40; x++) { let c = y === 68 ? '#ffe2a3' : y === 69 ? '#d8a557' : mix('#8a5a24', '#5a3814', (y - 70) / 3); if (y === 71 && (x % 5 === 0 || x % 5 === 1)) c = '#3a2414'; px(g, x, y, c); } // алтарь-подставка
  for (let i = 0; i < 5; i++) { const x0 = Math.round(11 + i * 6.5); for (let y = 55; y <= 67; y++) { px(g, x0, y, '#f3e6c4'); px(g, x0 + 1, y, '#c9b68a'); if (y > 60) px(g, x0 - 1, y, '#a8956c', 0.85); if (y === 55 || y === 62) { px(g, x0 - 1, y, '#f3e6c4'); px(g, x0, y, '#fff6dc'); px(g, x0 + 1, y, '#d8c49a'); } if (y === 67) { px(g, x0 - 2, y, '#d8a557'); px(g, x0 + 2, y, '#d8a557'); } } // свеча
    for (let y = 46; y <= 55; y++) for (let x = x0 - 5; x <= x0 + 6; x++) { const dd = Math.hypot(x - (x0 + 0.5), (y - 51.5) * 1.1); if (dd < 5 && hash2(x, y, seed + i) < 0.55 * (1 - dd / 5)) px(g, x, y, '#ffc477', 0.32); } // ореол
    for (const [dx, yy, c] of [[0, 54, '#ff9b32'], [1, 54, '#ff9b32'], [0, 53, '#ffc477'], [1, 53, '#ffc477'], [0, 52, '#fff0b4'], [1, 52, '#ffe2a3'], [0, 51, '#fff0b4'], [1, 51, '#ffc477'], [0, 50, '#ffc477'], [1, 50, '#ff9b32'], [0, 49, '#ff9b32']]) px(g, x0 + dx, yy, c); } // пламя
  for (let x = 4; x < 44; x++) for (let k = 0; k < 2 + (x % 3 === 0 ? 1 : 0); k++) px(g, x, 77 + k, x % 2 ? '#d8a557' : '#a67a3a', 0.95 - k * 0.15); // бахрома
  return g;
}
// 37. mirror (48×64) — тусклое зеркальное полотно БЕЗ собственной рамы (раму строят props):
// холодное серебро, отражение стрельчатого окна и свечи, смутный силуэт, трещины, тонкая фаска по краю.
function texMirror(seed = 163) {
  const g = grid(48, 64), r = rng(seed);
  const inGlass = (x, y) => { // полотно со скруглёнными верхними углами и прямым низом; вне — тёмный паз рамы
    if (x < 0 || x > 47 || y < 0 || y > 63) return false;
    if (y >= 8) return true;
    const cx0 = x < 24 ? 8 : 39, dx = x - cx0, dy = y - 8;
    return dx * dx + dy * dy <= 64;
  };
  for (let y = 0; y < 64; y++) for (let x = 0; x < 48; x++) {
    if (!inGlass(x, y)) { px(g, x, y, '#0b1115'); continue; }
    let c = mix('#3d5a66', '#22343f', y / 63); c = mix(c, '#6f96a4', 0.3 * Math.exp(-Math.pow((x + y - 54) / 12, 2))); // холодное стекло и диагональный блик
    c = mix(c, '#86aab8', 0.16 * Math.exp(-Math.pow((x - y + 8) / 7, 2)));
    const wq = Math.pow((x - 15.5) / 5.6, 2) + Math.pow((y - 25) / 11.5, 2); if (wq <= 1) c = mix(c, '#8fb7c7', 0.34); if (wq <= 0.62) c = mix(c, '#c3dfe5', 0.26); if (wq <= 0.35) c = mix(c, '#dbeef0', 0.2); // отражение стрельчатого окна
    const cd = Math.hypot((x - 25) * 0.9, y - 44); if (cd < 8) c = mix(c, '#d8a557', 0.36 * (1 - cd / 8)); // тёплое пятно свечи
    if (Math.abs(x - 29.5) < 1.3 && y >= 36 && y <= 43) c = mix(c, '#ffe2a3', 0.82 - Math.abs(y - 39.5) * 0.08); // отражение пламени
    if (Math.abs(x - 30) < 3.4 && y >= 46 && y <= 58) c = mix(c, '#8a6528', 0.42); // подсвечник
    const sil = Math.pow((x - 35.5) / 4.4, 2) + Math.pow((y - 40) / 11, 2) < 1 || Math.pow((x - 35.5) / 8, 2) + Math.pow((y - 56) / 8, 2) < 1; if (sil) c = mix(c, '#0f1b23', 0.42); // смутный силуэт в глубине
    if (Math.pow((x - 35.5) / 2.8, 2) + Math.pow((y - 27.5) / 3.6, 2) < 1) c = mix(c, '#b9c2b0', 0.46); // бледное лицо
    if (hash2(x, y, seed + 4) > 0.972) c = mix(c, '#a9c6cc', 0.5); if (hash2(x, y, seed + 6) > 0.985) c = mix(c, '#16242a', 0.55); // пылинки и крапинки амальгамы
    px(g, x, y, c);
  }
  for (let y = 0; y < 64; y++) for (let x = 0; x < 48; x++) { if (!inGlass(x, y)) continue; const top = !inGlass(x, y - 1), left = !inGlass(x - 1, y), bottom = !inGlass(x, y + 1), right = !inGlass(x + 1, y); if (top || left) px(g, x, y, '#d3e4e6', top && left ? 0.72 : 0.5); else if (bottom || right) px(g, x, y, '#0b1419', 0.72); } // тонкая серебряная фаска
  crack(g, r, 35, 6, 18, 2.2, '#d8e8ea', '#101a20', 0.3); crack(g, r, 37, 50, 10, -2.2, '#16242c', '#9fc0c8', 0.3); // трещины
  return g;
}
// 38. clockFace (48×48, фон прозрачный) — циферблат на 23:59: латунный обод, римские цифры, стрелки.
function texClockFace(seed = 167) {
  const g = grid(48, 48), cx = 23.5, cy = 23.5;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy), ang = Math.atan2(dx, -dy); if (rr > 23.8) continue;
    if (rr > 20.6) { let c = mix('#7a5626', '#d8a557', clamp(0.55 + 0.45 * Math.cos(ang + 2.35), 0, 1)); if (rr > 22.9 && rr < 23.4) c = mix(c, '#ffe9a8', 0.45); if (rr > 21.2 && rr < 21.7) c = mix(c, '#3a2812', 0.55); c = shade(c, 0.92 + 0.16 * hash2(x, y, seed)); if (rr > 22 && Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.65) c = mix(c, '#5c4018', 0.55); px(g, x, y, c); continue; } // латунный обод с бликом
    let c = mix('#f0e2bd', '#c4ae7e', clamp(rr / 21 + (hash2(x, y, seed + 2) - 0.5) * 0.22, 0, 1)); c = mix(c, '#a98f60', Math.max(0, rr - 17) / 4 * 0.55 + hash2(x >> 1, y >> 1, seed + 4) * 0.1); // костяной циферблат с патиной
    if (rr > 19.3) c = '#3a2c1c';
    const tick = Math.round(ang / (Math.PI / 30)), ax = Math.abs(ang - tick * Math.PI / 30);
    if (rr > 17.6 && rr < 19.05 && ax < 0.05) c = '#3f3024'; if (tick % 5 === 0 && rr > 15.8 && rr < 19.05 && ax < 0.085) c = '#2a1f18'; // минутные и часовые деления
    px(g, x, y, c);
  }
  textC(g, 'XII', 23.5, 7, '#2a1f18'); textC(g, 'III', 37.5, 21, '#2a1f18'); textC(g, 'VI', 23.5, 35, '#2a1f18'); textC(g, 'IX', 10.5, 21, '#2a1f18'); // римские цифры
  for (let h = 1; h < 12; h++) if (h % 3 !== 0) { const a = h * Math.PI / 6; disc(g, cx + Math.sin(a) * 14.6, cy - Math.cos(a) * 14.6, 1.15, '#5a4630'); } // точки на прочих часах
  const hand = (angle, len, wf, col) => { const sx = Math.sin(angle), sy = -Math.cos(angle), nx = Math.cos(angle), ny = Math.sin(angle); for (let t = 0; t <= len; t += 0.3) { const w = wf(t / len); for (let o = -w; o <= w; o += 0.45) px(g, Math.round(cx + sx * t + nx * o), Math.round(cy + sy * t + ny * o), col); } }; // кисть стрелки
  hand(-0.018, 10.6, (t) => 1.0 + 0.65 * Math.sin(Math.min(1, t * 1.5) * 1.57) + (t > 0.76 ? (t - 0.76) * 2.4 : 0), '#241a13'); // часовая: короче, с остриём
  hand(-0.105, 16.6, (t) => 0.62 + 0.32 * (t > 0.55 && t < 0.8 ? 1 : 0), '#241a13'); // минутная: длиннее и тоньше, почти на XII
  hand(-0.105, 15.0, () => 0.2, '#d8a557'); // золотой блик вдоль минутной
  disc(g, cx, cy, 2.6, '#2a1f18'); disc(g, cx, cy, 2.0, '#d8a557'); disc(g, cx - 0.5, cy - 0.5, 1.0, '#ffe9a8'); px(g, 24, 24, '#fff3c8'); // ось
  for (let a = -1.1; a < -0.45; a += 0.014) for (let k = 0; k < 2; k++) px(g, Math.round(cx + Math.sin(a) * (16 + k * 1.5)), Math.round(cy - Math.cos(a) * (16 + k * 1.5)), '#fff8e0', 0.36); // блик стекла
  return g;
}
// ============================================================================================
// VI. РЕЕСТР И СБОРКА
// ============================================================================================
// [рисовальщик, repeat: 1 — бесшовный тайл / 0 — уникальная картинка].
const DEFS = {
  stoneWall: [texStoneWall, 1], stoneWallDark: [texStoneWallDark, 1], plaster: [texPlaster, 1], plasterGreen: [texPlasterGreen, 1], brick: [texBrick, 1], flagstone: [texFlagstone, 1], woodFloor: [texWoodFloor, 1], mossStone: [texMossStone, 1],
  wood: [texWoodMid, 1], woodDark: [texWoodDark, 1], woodLight: [texWoodLight, 1], woodRed: [texWoodRed, 1], metal: [texMetal, 1], brass: [texBrass, 1], stone: [texStone, 1], stoneLight: [texStoneLight, 1], whiteTile: [texWhiteTile, 1],
  fabricRed: [texFabricRed, 1], fabricGreen: [texFabricGreen, 1], fabricBlue: [texFabricBlue, 1], fabricCream: [texFabricCream, 1], paper: [texPaper, 1],
  booksWarm: [texBooksWarm, 1], booksRed: [texBooksRed, 1], booksGreen: [texBooksGreen, 1], booksOld: [texBooksOld, 1],
  rugRed: [texRugRed, 0], rugGreen: [texRugGreen, 0], rugBlue: [texRugBlue, 0], rugRunner: [genRunnerTile, 1], windowMoon: [texWindowMoon, 0], stainedGlass: [texStainedGlass, 0],
  portraitLady: [texPortraitLady, 0], portraitLord: [texPortraitLord, 0], portraitFounder: [texPortraitFounder, 0], tapestryA: [texTapestryA, 0], tapestryB: [texTapestryB, 0], mirror: [texMirror, 0], clockFace: [texClockFace, 0],
  glow: [genGlow, 0], roseWindow: [texRoseWindow, 0], moonSky: [genMoonSky, 1], ivyTile: [genIvyTile, 1], ivy: [genIvy, 1],
};
// Собрать все текстуры разом: { имя: THREE.CanvasTexture }. CanvasTexture, mag Nearest + мип-уровни,
// colorSpace=SRGBColorSpace, anisotropy=8; тайлы — RepeatWrapping.
export function buildTextures() {
  const out = {};
  for (const [name, [draw, repeat]] of Object.entries(DEFS)) {
    const g = draw(), tex = new THREE.CanvasTexture(toCanvas(g));
    tex.name = 'miniGhost:' + name;
    // Вблизи — честные пиксели, вдали — мип-уровни: без муара и «кипения» на полу и книгах.
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    out[name] = tex;
  }
  return out;
}
