// miniGhost · js/art/palette.js
// Палитра замка Чёрного Вереска и крошечный «пиксельный движок» для процедурных текстур.
// Здесь нет Three.js и нет доступа к DOM на верхнем уровне: toCanvas() вызывается из textures.js.
// Всё детерминировано: один и тот же seed даёт одинаковую картинку при каждом запуске.

// ---- Палитра ---------------------------------------------------------------
// Тёплый воск и янтарь, замшелый камень, тёмное дерево, бордо, холодная луна.
export const PAL = {
  // мрак, ночь и луна
  ink: '#070c10', abyss: '#0b1217', night: '#0e1a22', pine: '#14252a', deep: '#1d3838',
  moonLo: '#3f6a7c', moon: '#86b7c7', moonHi: '#c9e4ea', moonGlow: '#e8f5f3',
  // замшелый камень
  stoneDeep: '#1a2422', stoneDark: '#3d4b45', stone: '#56665a', stoneHi: '#7f9180', stoneLite: '#a7b6a0',
  // тёмное дерево
  woodDeep: '#170d08', woodDark: '#3a2418', wood: '#5a3723', woodMid: '#70472b', woodHi: '#97653c', woodLite: '#c09158',
  // воск, янтарь, золото
  amberDeep: '#8a5a24', amber: '#d8a557', amberHi: '#ffc477', amberLite: '#ffe2a3', cream: '#f3e6c4',
  // приглушённый бордовый
  wineDeep: '#2a1014', wine: '#6b2e36', wineHi: '#96424c', wineLite: '#c06a6a',
  // болотно-зелёный
  mossDeep: '#1f3327', moss: '#486048', mossHi: '#6f8f58', leaf: '#8fb066', leafHi: '#b9cf7e',
  // железо, сталь, ржавчина
  ironDeep: '#12181d', iron: '#343f47', ironHi: '#5f6e78', steel: '#8b9aa3', rust: '#8a5230',
  // бумага, кость, чернила
  bone: '#d6cbb0', paper: '#d3c39b', paperDark: '#a8926a', sepia: '#5a4632', inkBlue: '#101a2c',
};

// ---- Цвет ------------------------------------------------------------------
const _cache = new Map();
export function col(hex) {
  if (Array.isArray(hex)) return hex;
  let v = _cache.get(hex);
  if (!v) {
    const n = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    _cache.set(hex, v);
  }
  return v;
}
const to255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Смешать два цвета: t=0 — первый, t=1 — второй.
export function mix(a, b, t) { a = col(a); b = col(b); t = clamp(t, 0, 1); return [to255(a[0] + (b[0] - a[0]) * t), to255(a[1] + (b[1] - a[1]) * t), to255(a[2] + (b[2] - a[2]) * t)]; }
// Умножить яркость цвета на k (k<1 — темнее, k>1 — светлее).
export function shade(c, k) { c = col(c); return [to255(c[0] * k), to255(c[1] * k), to255(c[2] * k)]; }
// Подмешать белый (t>0) или чёрный (t<0) на долю |t|.
export const tint = (c, t) => (t >= 0 ? mix(c, '#ffffff', t) : mix(c, '#000000', -t));
// Детерминированный «шум» пикселя: то же (x,y,seed) — тот же результат 0..1.
export function hash2(x, y, seed = 1) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Подкрасить цвет случайной рябью ±amt (для зернистости камня, ткани, бумаги).
export const jitter = (c, x, y, seed = 1, amt = 0.08) => shade(c, 1 + (hash2(x, y, seed) - 0.5) * 2 * amt);

// ---- ГПСЧ (mulberry32) -----------------------------------------------------
export function rng(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
export const pick = (r, list) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];
export const chance = (r, p) => r() < p;

// ---- Пиксельная сетка RGBA -------------------------------------------------
// g = { w, h, data: Uint8ClampedArray(w*h*4) }. Все координаты целые; выход за край
// заворачивается по модулю — так тайлы остаются бесшовными при RepeatWrapping.
export function grid(w, h, bg = null) {
  const g = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  if (bg) rect(g, 0, 0, w, h, bg, 1);
  return g;
}

// Положить пиксель с альфой a (0..1). Цвет — hex-строка или [r,g,b].
export function px(g, x, y, c, a = 1) {
  if (a <= 0) return;
  x = ((x | 0) % g.w + g.w) % g.w; y = ((y | 0) % g.h + g.h) % g.h;
  const i = (y * g.w + x) * 4, d = g.data, s = col(c);
  if (a >= 1) { d[i] = s[0]; d[i + 1] = s[1]; d[i + 2] = s[2]; d[i + 3] = 255; return; }
  const oa = d[i + 3] / 255, na = a + oa * (1 - a);
  if (na <= 0.0001) { d[i + 3] = 0; return; }
  d[i] = (s[0] * a + d[i] * oa * (1 - a)) / na;
  d[i + 1] = (s[1] * a + d[i + 1] * oa * (1 - a)) / na;
  d[i + 2] = (s[2] * a + d[i + 2] * oa * (1 - a)) / na;
  d[i + 3] = na * 255;
}

// Прочитать пиксель (для проверок и симметричных дорисовок).
export function getPx(g, x, y) {
  x = ((x | 0) % g.w + g.w) % g.w; y = ((y | 0) % g.h + g.h) % g.h;
  const i = (y * g.w + x) * 4, d = g.data;
  return [d[i], d[i + 1], d[i + 2], d[i + 3] / 255];
}

// Залить прямоугольник (с заворотом).
export function rect(g, x, y, w, h, c, a = 1) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(g, x + i, y + j, c, a);
}
export const hline = (g, x, y, w, c, a = 1) => rect(g, x, y, w, 1, c, a);
export const vline = (g, x, y, h, c, a = 1) => rect(g, x, y, 1, h, c, a);

// Залить всю сетку функцией fn(x,y) → [цвет, альфа?] | null.
export function fillFn(g, fn) {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const v = fn(x, y); if (v) px(g, x, y, v[0], v[1] ?? 1);
  }
}

// Вертикальный градиент с плавным смешением цветов.
export function vgrad(g, x, y, w, h, top, bot) {
  for (let j = 0; j < h; j++) { const c = mix(top, bot, h > 1 ? j / (h - 1) : 0); rect(g, x, y + j, w, 1, c); }
}

// Линия Брезенхема с альфой.
export function line(g, x0, y0, x1, y1, c, a = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, guard = 0;
  for (;;) {
    px(g, x0, y0, c, a);
    if ((x0 === x1 && y0 === y1) || ++guard > 400) break;
    const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// Заполненный круг (пиксельный, без сглаживания).
export function disc(g, cx, cy, r, c, a = 1) {
  const r2 = r * r, R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dy * dy <= r2) px(g, Math.round(cx) + dx, Math.round(cy) + dy, c, a);
  }
}
// Кольцо между радиусами rIn и rOut.
export function ring(g, cx, cy, rOut, rIn, c, a = 1) {
  const R = Math.ceil(rOut);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = dx * dx + dy * dy; if (d <= rOut * rOut && d >= rIn * rIn) px(g, Math.round(cx) + dx, Math.round(cy) + dy, c, a);
  }
}
// Заполненный эллипс: (cx,cy) — центр, rx/ry — полуоси.
export function ellipse(g, cx, cy, rx, ry, c, a = 1) {
  const R = Math.ceil(Math.max(rx, ry));
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) px(g, Math.round(cx) + dx, Math.round(cy) + dy, c, a);
  }
}

// Стохастический дизеринг: закрасить плотность density пикселей области цветом c.
export function dither(g, x, y, w, h, c, density = 0.5, a = 1, seed = 1) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (hash2(x + i, y + j, seed) < density) px(g, x + i, y + j, c, a);
  }
}
// Горсть случайных пикселей-спеков в области.
export function speckle(g, r, x, y, w, h, colors, count, a = 1) {
  for (let i = 0; i < count; i++) px(g, x + Math.floor(r() * w), y + Math.floor(r() * h), pick(r, colors), a);
}

// Трещина: ломаная со случайным блужданием и ответвлениями. hi — светлая грань.
export function crack(g, r, x, y, len, ang, color, hi = null, wiggle = 0.6) {
  let a = ang;
  for (let i = 0; i < len; i++) {
    const xr = Math.round(x), yr = Math.round(y);
    px(g, xr, yr, color, 0.88);
    if (hi && i % 2 === 0) px(g, xr + 1, yr + 1, hi, 0.32);
    a += (r() - 0.5) * wiggle; x += Math.cos(a); y += Math.sin(a);
    if (i > 2 && i % 9 === 0 && r() < 0.6) {
      let bx = x, by = y, ba = a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6);
      for (let k = 0, n = 2 + Math.floor(r() * len * 0.28); k < n; k++) {
        px(g, Math.round(bx), Math.round(by), color, 0.72);
        ba += (r() - 0.5) * 0.55; bx += Math.cos(ba); by += Math.sin(ba);
      }
    }
  }
}

// ---- Пиксельные спрайты и шрифт 3×5 ----------------------------------------
// Нарисовать узор из строк: '.' или ' ' — прозрачно, остальные символы берут цвет из colors[ch].
export function sprite(g, rows, x, y, colors, a = 1, flip = false) {
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
    const ch = rows[j][i]; if (ch === '.' || ch === ' ') continue;
    const c = colors[ch]; if (c) px(g, x + (flip ? rows[j].length - 1 - i : i), y + j, c, a);
  }
}

// Компактный шрифт 3×5 (каждые 15 цифр — пять строк по три пикселя).
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '101111111111101', O: '010101101101010',
  P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010', 8: '010101010101010',
  9: '010101011001110', '.': '000000000000010', ':': '000010000010000', '-': '000000111000000', ' ': '000000000000000',
};
export const textWidth = (str, scale = 1, gap = 1) => str.length * (3 * scale + gap) - gap;
// Нарисовать строку шрифтом 3×5. opts: { scale, gap, a, shadow }. Возвращает ширину.
export function text(g, str, x, y, color, opts = {}) {
  const { scale = 1, gap = 1, a = 1, shadow = null } = opts;
  let cx = x;
  for (const ch of String(str).toUpperCase()) {
    const src = FONT[ch];
    if (src) {
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) {
        if (src[j * 3 + i] !== '1') continue;
        if (shadow) rect(g, cx + i * scale + 1, y + j * scale + 1, scale, scale, shadow, a);
        rect(g, cx + i * scale, y + j * scale, scale, scale, color, a);
      }
    }
    cx += 3 * scale + gap;
  }
  return cx - x - gap;
}
// Текст по центру cx.
export function textC(g, str, cx, y, color, opts = {}) {
  const w = textWidth(String(str), opts.scale || 1, opts.gap ?? 1);
  return text(g, str, Math.round(cx - w / 2), y, color, opts);
}

// ---- Передача в canvas -----------------------------------------------------
// Создать <canvas> и перенести в него пиксели. Вызывается только из buildTextures().
export function toCanvas(g) {
  const cv = document.createElement('canvas'); cv.width = g.w; cv.height = g.h;
  const ctx = cv.getContext('2d');
  ctx.putImageData(new ImageData(g.data, g.w, g.h), 0, 0);
  return cv;
}

// Каменный блок: свет сверху, тень внизу, тёмный шов, светлая фаска и лёгкая рябь.
export function blockFill(g, x0, y0, w, h, base, seed, o = {}) {
  const { hi = 0.32, lo = 0.5 } = o;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(g, x0 + i, y0 + j, shade(base, 1.03 - (j / Math.max(1, h - 1)) * 0.2 - (i / Math.max(1, w - 1)) * 0.05 + (hash2(x0 + i, y0 + j, seed) - 0.5) * 0.2));
  hline(g, x0, y0, w, shade(base, lo * 0.42)); vline(g, x0, y0, h, shade(base, lo * 0.46));
  hline(g, x0 + 1, y0 + 1, w - 2, mix(base, '#e2ead8', hi)); vline(g, x0 + 1, y0 + 1, h - 2, mix(base, '#e2ead8', hi * 0.75));
  hline(g, x0 + 1, y0 + h - 1, w - 1, shade(base, lo * 0.5)); vline(g, x0 + w - 1, y0 + 1, h - 1, shade(base, lo * 0.52));
}

// ============================================================================================
// II. КОВРЫ: зеркальная симметрия, бахрома, кайма с розами, медальон, тканое переплетение
// ============================================================================================
export const RUG = {
  red: { field: '#6b2e36', lo: '#4f2029', hi: '#8a3b46', gold: '#d8a557', goldHi: '#ffe2a3', dark: '#2a1014', band: '#36161d', accent: '#2f5f5a', accent2: '#1f3350', cream: '#f3e6c4', fringe: '#d9c39a', fringeLo: '#93805a', style: 'floral',
    motif: ['.gGGg.', 'gGddGg', 'GdCCdG', 'GdCCdG', 'gGddGg', '.gGGg.'], mc: { g: '#a87a3a', G: '#ffe2a3', d: '#2f5f5a', C: '#f3e6c4' } },
  green: { field: '#35533f', lo: '#274234', hi: '#4e7154', gold: '#c9a45a', goldHi: '#f0d68a', dark: '#14251d', band: '#1e3528', accent: '#8a5a3c', accent2: '#7b3b3f', cream: '#eee2bd', fringe: '#d5c9a2', fringeLo: '#8c8264', style: 'vine',
    motif: ['.gCCg.', 'gGddGg', 'CddddC', 'CddddC', 'gGddGg', '.gCCg.'], mc: { g: '#8a6a34', G: '#f0d68a', d: '#274634', C: '#ede2ba' } },
  blue: { field: '#243a5c', lo: '#182a46', hi: '#365580', gold: '#d8b56a', goldHi: '#ffe8ae', dark: '#0e1a2e', band: '#16263e', accent: '#86b7c7', accent2: '#3d2f5e', cream: '#eef0e2', fringe: '#cfd6cc', fringeLo: '#7f8c9a', style: 'stars',
    motif: ['..gG..', '.gGGg.', 'gGCCGg', 'gGCCGg', '.gGGg.', '..gG..'], mc: { g: '#8f7a44', G: '#ffe8ae', d: '#33507f', C: '#eef0e2' } },
};
// Поле ковра, стиль «цветочный»: вложенные ромбы медальона с зубчатой кромкой (T — тема).
function rugFloral(d, ax, ay, x, y, T, c) {
  if (d > 0.99) return T.dark; if (d > 0.9) return (ax < 0.06 || ay < 0.06) ? T.goldHi : T.gold; if (d > 0.84) return T.dark;
  if (d > 0.78) return T.accent; if (d > 0.64) return T.accent2; if (d > 0.52) return T.dark; if (d > 0.44) return T.gold;
  let o = d > 0.3 ? T.hi : d > 0.2 ? T.accent : d > 0.11 ? T.gold : T.cream;
  if (d > 0.9 && ((x + y) & 3) === 0) o = T.cream; if (d > 0.78 && d < 0.84 && ((x - y + 128) & 3) === 0) o = T.goldHi; if (d > 0.54 && d < 0.62 && ((x + y) & 1) === 0) o = T.dark;
  return o;
}
// Поле «виноградная лоза»: ромб с вьющимися побегами и 8-лепестковым цветком в центре.
function rugVine(fx, fy, d, pr, ang, T, c) {
  if (d > 0.99) return T.gold; if (d > 0.93) return T.dark;
  if (d > 0.62) { if (Math.abs(Math.sin((fx * 3.4 + fy * 2.2) * 6.2)) > 0.93) return T.gold; if (Math.abs(Math.sin((fx * 2.2 - fy * 3.4) * 6.2 + 1.1)) > 0.94) return mix(T.gold, T.hi, 0.4); return mix(c, T.gold, 0.1); }
  if (d > 0.52) return T.accent2; if (d > 0.46) return T.gold;
  const pet = 0.3 + 0.075 * Math.cos(ang * 8);
  return pr < 0.07 ? T.cream : pr < pet - 0.045 ? T.field : pr < pet ? T.goldHi : pr < pet + 0.06 ? T.gold : T.accent2;
}
// Поле «звёздное небо»: кольцо звёзд и диск с полумесяцем.
function rugStars(fx, fy, d, T, c) {
  if (d > 0.99) return T.dark; if (d > 0.91) return T.gold; if (d > 0.85) return T.dark;
  if (d > 0.66) { const kx = Math.round(fx * 6), ky = Math.round(fy * 6.2), hh = hash2(kx, ky, 55); if (Math.abs(fx * 6 - kx) < 0.24 && Math.abs(fy * 6.2 - ky) < 0.3 && hh > 0.45) return hh > 0.8 ? T.cream : T.gold; return mix(T.accent2, '#2b4670', 0.5); }
  if (d > 0.6) return T.gold; if (d > 0.56) return T.dark;
  const mx = fx * 16.5, my = fy * 28, r1 = Math.hypot(mx + 1.6, my - 0.4), r2 = Math.hypot(mx + 5.4, my + 0.3);
  if (r1 < 6.6 && r2 > 5.3) return T.goldHi; if (r1 < 7.8 && r2 > 6.5) return T.gold;
  const sx = Math.abs(mx - 4.6), sy = Math.abs(my + 2.4);
  if (sx + sy < 1.1 || (sx < 0.8 && sy < 3.2) || (sy < 0.8 && sx < 3.2)) return T.cream; if (sx + sy < 2.6 && (sx < 1.4 || sy < 1.4)) return T.goldHi;
  if (Math.hypot(mx - 5.2, my + 5.6) < 1.0 || Math.hypot(mx + 3.4, my - 5.8) < 0.9) return T.goldHi;
  return mix(T.accent2, '#36558a', 0.45);
}
// Поле ковровой дорожки: цепочка ромбов-медальонов и малые ромбы между ними.
function rugRunnerField(x, y, cx, T) {
  const k = Math.round((y - 26) / 27), cyk = 26 + k * 27, d = Math.abs(x - cx) / 9.2 + Math.abs(y - cyk) / 11;
  let c = mix(T.lo, T.field, 0.55 + 0.45 * Math.sin(y * 0.22 + x * 0.08)); c = mix(c, T.hi, 0.15 * Math.sin(x * 0.7 + y * 0.3));
  const lu = ((x - 12) % 8 + 8) % 8 - 3.5, lv = ((y - 15) % 8 + 8) % 8 - 3.5, ld = Math.abs(lu) + Math.abs(lv);
  if (d > 1.0) { if (Math.abs(ld - 3.4) < 0.7) c = mix(c, T.lo, 0.7); if (ld < 1.1) c = mix(c, T.gold, 0.7); }
  else c = d > 0.985 ? T.dark : d > 0.9 ? T.gold : d > 0.84 ? T.dark : d > 0.74 ? T.accent : d > 0.62 ? T.accent2 : d > 0.54 ? T.dark : d > 0.46 ? T.gold : d > 0.3 ? T.hi : d > 0.2 ? T.accent : d > 0.1 ? T.gold : T.cream;
  const between = cyk + (y >= cyk ? 13.5 : -13.5), qd = Math.abs(x - cx) / 3.4 + Math.abs(y - between) / 4.4;
  return qd < 1 ? (qd < 0.55 ? T.goldHi : T.gold) : qd < 1.55 && Math.abs(x - cx) < 0.7 ? T.accent : c;
}
// Сборка ковра: бахрома, основа, кайма, розы, поле, переплетение и потёртости.
export function makeRug(T, seed) {
  const w = T.w || 64, h = T.h || 96, g = grid(w, h), r = rng(seed), cx = (w - 1) / 2, cy = (h - 1) / 2, wide = w === 64;
  for (let x = 3; x < w - 3; x++) { const odd = x & 1, len = (odd ? 5 : 4) - (x < 7 || x > w - 8 ? 1 : 0); for (let k = 0; k < len; k++) { const c = odd ? mix(T.fringe, T.fringeLo, k * 0.12) : mix(T.fringeLo, T.fringe, 0.25 + k * 0.08); px(g, x, k, c, 0.95 - k * 0.07); px(g, x, h - 1 - k, c, 0.95 - k * 0.07); } } // бахрома
  for (let y = 5; y <= h - 6; y++) for (let x = 2; x <= w - 3; x++) { // основа-переплетение
    let c = mix(T.lo, T.field, 0.45 + 0.55 * Math.abs(Math.sin(x * 0.29 + y * 0.13))); c = mix(c, T.hi, 0.1 + 0.14 * Math.sin((x - cx) * 0.07 - (y - cy) * 0.05)); if ((x + y) & 1) c = shade(c, 0.95);
    px(g, x, y, jitter(c, x, y, seed, 0.06));
  }
  for (let y = 4; y <= h - 5; y++) for (let x = 1; x <= w - 2; x++) if (x === 1 || x === w - 2 || y === 4 || y === h - 5) px(g, x, y, '#160a0c'); // тёмный контур
  for (let y = 7; y <= h - 8; y++) for (let x = 4; x <= w - 5; x++) if ((x >= 4 && x <= 9) || (x >= w - 10 && x <= w - 5) || (y >= 7 && y <= 12) || (y >= h - 13 && y <= h - 8)) px(g, x, y, jitter(hash2(x, y, seed + 7) > 0.86 ? mix(T.band, T.gold, 0.28) : T.band, x, y, seed + 8, 0.2)); // полоса каймы
  for (let y = 5; y <= h - 6; y++) for (let x = 2; x <= w - 3; x++) { // золотые линии и внутренняя тень
    const outer = x <= 3 || x >= w - 4 || y <= 6 || y >= h - 7, inner = x === 10 || x === w - 11 || y === 13 || y === h - 14, shadow = x === 11 || x === w - 12 || y === 14 || y === h - 15;
    if (outer || inner) px(g, x, y, shade(hash2(x >> 1, y, seed + 6) > 0.74 ? T.goldHi : T.gold, 0.82 + 0.3 * hash2(x, y, seed + 4))); else if (shadow) px(g, x, y, '#1a0b0e');
  }
  const mxS = w === 96 ? [11, 18, 25, 32, 39, 45, 51, 58, 65, 72, 79] : wide ? [11, 18, 25, 33, 40, 47] : [11, 18, 24, 31], myS = h === 96 ? [13, 20, 27, 34, 41, 49, 56, 63, 70, 77] : [13, 20, 29, 38, 45]; // розетки каймы: свои наборы для 64×96, 96×64 и 48×96
  for (const x of [4, ...mxS, w - 10]) for (const y of [7, h - 13]) sprite(g, T.motif, x, y, T.mc); // розы каймы: углы и стороны
  for (const y of myS) for (const x of [4, w - 10]) sprite(g, T.motif, x, y, T.mc);
  for (let y = 15; y <= h - 16; y++) for (let x = 12; x <= w - 13; x++) { // поле
    let c;
    if (T.style === 'runner') c = rugRunnerField(x, y, cx, T);
    else {
      const lx = w > h ? 28 : 16.5, ly = w > h ? 16.5 : 28, fx = (x - cx) / lx, fy = (y - cy) / ly, ax = Math.abs(fx), ay = Math.abs(fy), d = ax + ay, lu = ((x - 12) % 8 + 8) % 8 - 3.5, lv = ((y - 15) % 8 + 8) % 8 - 3.5, ld = Math.abs(lu) + Math.abs(lv); // для 96×64 оси медальона меняются местами
      c = mix(T.lo, T.field, 0.55 + 0.45 * Math.sin(y * 0.19 + x * 0.05)); c = mix(c, T.hi, 0.15 * Math.sin(x * 0.56 + y * 0.3));
      if (T.style === 'stars') { if (ld < 1.2) c = mix(c, T.goldHi, 0.8); else if (ld < 2.5 && (Math.abs(lu) < 0.7 || Math.abs(lv) < 0.7)) c = mix(c, T.gold, 0.55); else if (hash2(x, y, 77) > 0.972) c = mix(c, T.cream, 0.75); }
      else { if (Math.abs(ld - 3.4) < 0.7) c = T.style === 'vine' ? mix(c, '#7f9a70', 0.45) : mix(c, T.lo, 0.7); if (ld < 1.0) c = mix(c, T.gold, 0.62); }
      if (d > 2.08) { const q = d - 2.08; c = q < 0.1 ? T.gold : q < 0.2 ? T.dark : q < 0.36 ? T.accent2 : q < 0.5 ? mix(T.accent, T.accent2, 0.5) : q < 0.56 ? T.gold : mix(c, T.dark, 0.3); }
      if (d < 1.03) c = T.style === 'floral' ? rugFloral(d, ax, ay, x, y, T, c) : T.style === 'vine' ? rugVine(fx, fy, d, Math.hypot(fx, fy), Math.atan2(fy, fx), T, c) : rugStars(fx, fy, d, T, c);
      if (d > 1.04) for (const [ox, oy] of [[0.62, 0.5], [0.62, -0.5], [-0.62, 0.5], [-0.62, -0.5]]) { const q = Math.abs(fx - ox) * 1.2 + Math.abs(fy - oy) * 1.05; if (q < 0.075) c = T.goldHi; else if (q < 0.11) c = T.gold; else if (q < 0.145) c = T.dark; } // четыре малых ромба
    }
    px(g, x, y, c);
  }
  for (let y = 5; y <= h - 6; y++) for (let x = 2; x <= w - 3; x++) { let c = shade(getPx(g, x, y), 0.93 + 0.11 * hash2(x, y, seed + 13) - ((y & 1) ? 0.035 : 0)); if (hash2(x, y, seed + 17) > 0.982) c = mix(c, '#d9c39a', 0.3); px(g, x, y, c); } // переплетение и потёртости
  return g;
}
// genRunnerTile — ковровая дорожка-тайл 48×96 для длинных проходов (галерея, трапезная).
// Бесшовна по вертикали (V, RepeatWrapping): боковые золотые каймы и цепочка ромбов идут вдоль длины.
// Один тайл = 2.2 м в ширину и 4.4 м в длину (квадратный пиксель), узор — по мотивам RUG.red.
export function genRunnerTile(seed = 149) {
  const T = RUG.red, w = 48, h = 96, g = grid(w, h), cx = 23.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // основа-переплетение; периоды 32 и 16 px — бесшовно по y
    let c = mix(T.lo, T.field, 0.62 + 0.28 * Math.sin((y / 16) * Math.PI + x * 0.07)); c = mix(c, T.hi, 0.14 * Math.sin(x * 0.6 + (y / 16) * Math.PI * 2)); if ((x + y) & 1) c = shade(c, 0.95);
    px(g, x, y, jitter(c, x, y, seed, 0.05));
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // боковые каймы: контур, золото, полоса с розами, второе золото, внутренняя тень
    let c = null;
    if (x === 0 || x === 47) c = '#160a0c'; else if (x === 1 || x === 46) c = jitter(T.band, x, y, seed + 8, 0.2);
    else if (x === 2 || x === 3 || x === 44 || x === 45) c = shade(hash2(x >> 1, y, seed + 6) > 0.74 ? T.goldHi : T.gold, 0.82 + 0.3 * hash2(x, y, seed + 4));
    else if (x === 10 || x === 37) c = shade(hash2(x, y, seed + 6) > 0.7 ? T.goldHi : T.gold, 0.84 + 0.28 * hash2(x, y, seed + 4));
    else if (x === 11 || x === 36) c = '#1a0b0e';
    if (c) px(g, x, y, c);
  }
  for (let y = 1; y < h; y += 8) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const ch = T.motif[j][i]; if (ch !== '.') { px(g, 4 + i, y + j, T.mc[ch]); px(g, 38 + i, y + j, T.mc[ch]); } } // розы каймы: 12 на сторону
  for (let y = 0; y < h; y++) for (let x = 12; x <= 35; x++) { // поле: три медальона (центры 16, 48, 80) и малые ромбы между ними (y = 0, 32, 64)
    const k = Math.round((y - 16) / 32), cyk = 16 + k * 32, ax = Math.abs(x - cx) / 9.4, ay = Math.abs(y - cyk) / 13.2, d = ax + ay;
    let c = mix(T.lo, T.field, 0.55 + 0.45 * Math.sin(y * 0.21 + x * 0.08)); c = mix(c, T.hi, 0.15 * Math.sin(x * 0.7 + y * 0.3));
    const lu = ((x - 12) % 8 + 8) % 8 - 3.5, lv = ((y % 8) + 8) % 8 - 3.5, ld = Math.abs(lu) + Math.abs(lv);
    if (d > 1.0) { if (Math.abs(ld - 3.4) < 0.7) c = mix(c, T.lo, 0.7); if (ld < 1.1) c = mix(c, T.gold, 0.7); }
    else c = d > 0.985 ? T.dark : d > 0.9 ? T.gold : d > 0.84 ? T.dark : d > 0.74 ? T.accent : d > 0.62 ? T.accent2 : d > 0.54 ? T.dark : d > 0.46 ? T.gold : d > 0.3 ? T.hi : d > 0.2 ? T.accent : d > 0.1 ? T.gold : T.cream;
    const between = cyk + (y >= cyk ? 16 : -16), qd = Math.abs(x - cx) / 3.6 + Math.abs(y - between) / 4.4;
    if (qd < 1) c = qd < 0.55 ? T.goldHi : T.gold; else if (qd < 1.55 && Math.abs(x - cx) < 0.8) c = T.accent;
    px(g, x, y, c);
  }
  for (let y = 0; y < h; y++) for (let x = 1; x < w - 1; x++) { let c = shade(getPx(g, x, y), 0.93 + 0.11 * hash2(x, y, seed + 13) - ((y & 1) ? 0.035 : 0)); if (hash2(x, y, seed + 17) > 0.984) c = mix(c, '#d9c39a', 0.28); px(g, x, y, c); } // переплетение и потёртости
  return g;
}
// ---- Рама, фон и старение портретов ----------------------------------------
// Тиснёная рама толщиной t: наружный блик, борт, внутренняя тень, уголки-заклёпки.
export function goldFrame(g, w, h, t, cHi, cMid, cLo) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y); if (e >= t) continue;
    let c = cMid;
    if (e === 0) c = (x === 0 || y === 0) ? cHi : cLo;
    else if (e === 1) c = (x === 1 || y === 1) ? mix(cMid, cHi, 0.55) : mix(cMid, cLo, 0.55);
    else if (e === 2) c = (x === 2 || y === 2) ? mix(cMid, cLo, 0.3) : mix(cMid, cHi, 0.25);
    if (e === t - 1) c = shade(cLo, 0.55);
    px(g, x, y, c);
  }
  for (const [qx, qy] of [[1, 1], [w - 3, 1], [1, h - 3], [w - 3, h - 3]]) { px(g, qx, qy, cHi); px(g, qx + 1, qy, cMid); px(g, qx, qy + 1, cMid); px(g, qx + 1, qy + 1, cLo); }
  return g;
}
// Портрет 48×64: драпировка со складками и световым пятном, затем рама. Возвращает сетку.
export function portraitBase(seed, F) {
  const g = grid(48, 64);
  for (let y = 3; y < 61; y++) for (let x = 3; x < 45; x++) {
    const fold = 0.5 + 0.5 * Math.sin(x * 0.55 + Math.sin(y * 0.12) * 2.1 + seed);
    let c = mix(F.bgB, F.bgA, 0.25 + 0.5 * fold);
    c = mix(c, F.bgHi, Math.exp(-Math.pow((x - 29) / 9, 2) - Math.pow((y - 22) / 15, 2)) * 0.7);
    px(g, x, y, jitter(c, x, y, seed + 2, 0.07));
  }
  return goldFrame(g, 48, 64, 3, F.fHi, F.fMid, F.fLo);
}
// Старение живописи: кракелюр, тёмный лак по углам, пылинки.
export function agePortrait(g, seed, cracks = []) {
  const r = rng(seed);
  for (const [x, y, len, ang] of cracks) crack(g, r, x, y, len, ang, '#2a2118', '#d8c8a0', 0.35);
  for (let y = 3; y < 61; y++) for (let x = 3; x < 45; x++) {
    const e = Math.min(x - 3, y - 3, 44 - x, 60 - y);
    if (e < 8 && hash2(x, y, seed + 3) < (8 - e) * 0.075) px(g, x, y, '#17120b', 0.3);
    if (hash2(x, y, seed + 5) > 0.985) px(g, x, y, '#e8dcb8', 0.3);
  }
  return g;
}

// ---- Фоновые картинки и ореолы (экспортируются в textures.js) ----------------
// genGlow — белый радиальный ореол 32×32 на прозрачном фоне; цвет задаёт SpriteMaterial.
export function genGlow() {
  const g = grid(32, 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const rr = Math.hypot(x - 15.5, y - 15.5) / 15.5; if (rr < 1) px(g, x, y, '#ffffff', clamp(Math.pow(1 - rr, 1.9) * 1.15 + Math.pow(1 - rr, 5) * 0.25, 0, 1)); }
  return g;
}
// genMoonSky — бесшовная ночная панорама 128×64: луна, звёзды, облака, холмы и башня замка.
export function genMoonSky(seed = 173) {
  const g = grid(128, 64), r = rng(seed);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
    const t = y / 63; let c = mix('#050a17', '#0c2234', smooth(clamp(t * 1.5, 0, 1))); c = mix(c, '#1b4356', smooth(clamp((t - 0.42) * 1.9, 0, 1))); c = mix(c, '#2c5e6c', Math.max(0, t - 0.78) * 1.9);
    const st = hash2(x, y, seed + 3); if (t < 0.72 && st > 0.988) c = mix(c, st > 0.996 ? '#f2f8f2' : '#9cc4d0', 0.85 - t * 0.5);
    const mdx = x - 94, mdy = y - 17, mr = Math.hypot(mdx, mdy);
    if (mr < 17) { c = mix(c, '#86b7c7', 0.34 * Math.pow(1 - mr / 17, 1.5)); if (mr < 13 && hash2(x, y, seed + 6) < 0.12) c = mix(c, '#cfe6ea', 0.55 * (1 - mr / 13)); }
    if (mr <= 8.2) { c = mix('#eaf0dc', '#9db9bb', clamp((mdx + mdy * 0.6 + 4.2) / 14, 0, 1)); if (hash2(x, y, seed + 8) > 0.85) c = mix(c, '#fffbe8', 0.6); for (const [kx, ky, kr] of [[-2.5, -2, 2.0], [2.5, 1.5, 2.7], [-1, 4, 1.8], [4, -4, 1.3]]) if (Math.hypot(mdx - kx, mdy - ky) < kr) c = mix(c, '#8eafb4', 0.55); }
    for (const [cy, amp, sp, th, cc] of [[26, 2.2, 2, 1.5, '#234658'], [34, 2.8, 1, 1.9, '#2c5568'], [43, 2.0, 3, 1.4, '#37677a'], [50, 2.6, 1, 1.6, '#2a5266']]) { const yy = cy + Math.sin((x / 128) * Math.PI * 2 * sp + 1.3) * amp, fade = Math.max(0, Math.sin((x / 128) * Math.PI * 4 + cy)); if (Math.abs(y - yy) < th * (0.4 + fade) && hash2(x >> 1, y, seed + cy) < 0.55 + fade * 0.3) c = mix(c, cc, 0.5 * (0.5 + fade * 0.5)); if (y < yy + 1 && y > yy - 1 && fade > 0.3) c = mix(c, '#6f9aa8', 0.32 * fade); }
    px(g, x, y, c);
  }
  for (let x = 0; x < 128; x++) { const hill = 55 + Math.sin((x / 128) * Math.PI * 6 + 0.7) * 2.2 + Math.sin((x / 128) * Math.PI * 10 + 2.1) * 1.1; for (let y = Math.floor(hill); y < 64; y++) px(g, x, y, mix('#0a161d', '#050c11', clamp((y - hill) / 9, 0, 1))); } // холмы
  for (let i = 0; i < 22; i++) { const tx = ri(r, 0, 127), base = Math.round(56 + Math.sin((tx / 128) * Math.PI * 6 + 0.7) * 2.2 + Math.sin((tx / 128) * Math.PI * 10 + 2.1) * 1.1), h = ri(r, 4, 9); for (let k = 0; k < h; k++) for (let dx = -Math.floor(k * 0.24); dx <= Math.floor(k * 0.24); dx++) px(g, tx + dx, base - k + 1, '#07131a'); } // ели
  for (let y = 37; y <= 57; y++) for (let x = 33; x <= 43; x++) { const ax = Math.abs(x - 38.5); if (y < 46 && ax <= (y - 37) * 0.8) px(g, x, y, '#0c1a22'); else if (y >= 46 && ax <= 3.2 && !(y === 46 && ax > 1.6 && ax < 2.6)) px(g, x, y, x < 38 ? '#13252e' : '#0a161d'); } // башня замка
  for (const [wx, wy] of [[37, 50], [37, 51], [40, 49]]) px(g, wx, wy, '#ffc477', 0.95); // тёплые окна
  return g;
}
// genIvyTile — плотный плющ по тёмной замшелой стене 64×64 (бесшовно, для зимнего сада).
const IVY_LEAF = ['.GG.GG.', 'GGgGgGG', 'GGgggGG', '.GGgGG.', '..GgG..', '...g...'];
export function genIvyTile(seed = 179) {
  const g = grid(64, 64), r = rng(seed);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const row = Math.floor(y / 16), off = (row & 1) * 16; let c = shade('#27382f', 0.86 + 0.26 * hash2(Math.floor((x + off) / 32), row, seed) + (hash2(x, y, seed + 2) - 0.5) * 0.12); if (y % 16 === 0) c = '#111b17'; else if (y % 16 === 1) c = mix(c, '#5a7460', 0.28); if ((x + off) % 32 === 0) c = '#11201a'; c = mix(c, '#3a5a3c', 0.3 * Math.max(0, hash2(Math.floor(x / 6), Math.floor(y / 6), seed + 5) - 0.45)); px(g, x, y, c); } // стена с мхом
  for (let i = 0; i < 30; i++) { let x = ri(r, 0, 63), y = ri(r, 0, 63), ang = r() * 6.28; for (let k = 0, n = ri(r, 10, 24); k < n; k++) { px(g, Math.round(x), Math.round(y), '#3f5230', 0.9); ang += (r() - 0.5) * 0.6; x += Math.cos(ang); y += Math.sin(ang) * 0.8; } } // плети-стебли
  for (let i = 0; i < 46; i++) { // листья: сперва тень, затем сам лист
    const x = ri(r, 0, 63), y = ri(r, 0, 63), big = r() < 0.32, cols = pick(r, [['#2f5a3d', '#5a9a5a'], ['#3f7a4d', '#86b56a'], ['#346a46', '#6faa66'], ['#488453', '#9cc47a'], ['#2a5140', '#4f8a58']]), sz = big ? 2 : 1;
    for (let j = 0; j < 6; j++) for (let k = 0; k < 7; k++) if (IVY_LEAF[j][k] !== '.') px(g, x + k * sz + 1, y + j * sz + 1, '#102018', 0.45);
    for (let j = 0; j < 6; j++) for (let k = 0; k < 7; k++) { const ch = IVY_LEAF[j][k]; if (ch === '.') continue; for (let sj = 0; sj < sz; sj++) for (let sk = 0; sk < sz; sk++) px(g, x + k * sz + sk, y + j * sz + sj, ch === 'g' ? cols[1] : (k < 3 && j < 2 ? mix(cols[0], cols[1], 0.4) : cols[0])); }
  }
  for (let i = 0; i < 5; i++) { const x = ri(r, 4, 58), y = ri(r, 4, 58); px(g, x, y, '#cfe2ea'); px(g, x + 1, y, '#e8f2f0'); px(g, x, y + 1, '#9cc4c0'); px(g, x + 1, y + 2, '#4a7a6a'); } // бутоны
  return g;
}
// genIvy — вьющаяся лоза 64×64 на прозрачном фоне для наложения на стены и арки (тайлится).
const VINE_LEAF = ['.gGGg.', 'gGGGGg', 'GGGGGG', '.GGGG.', '..GG..'];
export function genIvy(seed = 181) {
  const g = grid(64, 64), r = rng(seed);
  for (let v = 0; v < 3; v++) { // три вертикальные плети
    const baseX = [10, 32, 54][v], amp = [7, 9, 6][v], ph = [0.4, 2.1, 4.4][v];
    for (let y = 0; y < 64; y++) { const x = Math.round(baseX + Math.sin((y / 64) * Math.PI * 2 + ph) * amp + Math.sin((y / 64) * Math.PI * 4 + ph * 2) * 2); px(g, x, y, '#3a5228'); px(g, x + 1, y, '#587438', 0.85); if (y % 7 === (v * 3) % 7) { const side = ((Math.floor(y / 7) + v) & 1) ? 1 : -1; for (let k = 1; k <= 4; k++) px(g, x + side * k, y + Math.round(k * 0.5), '#486030', 0.9); } }
    for (let y = 5 + v * 2; y < 64; y += 9) { // листья попеременно влево и вправо
      const x = Math.round(baseX + Math.sin((y / 64) * Math.PI * 2 + ph) * amp + Math.sin((y / 64) * Math.PI * 4 + ph * 2) * 2), side = ((Math.floor((y + v) / 9)) & 1) ? 1 : -1, lx = x + side * 4 - 3, ly = y - 3, cols = pick(r, [['#2f5a3d', '#78b066', '#a9d07e'], ['#3f7a4d', '#86bb6c', '#b7d98a'], ['#346a46', '#6faa66', '#9cc47a']]);
      for (const [dx, dy, c, a] of [[1, 1, '#0c1912', 0.4], [0, 0, cols[0], 1], [-1, -1, cols[1], 0.9], [0, -2, cols[2], 0.85]]) for (let j = 0; j < 5; j++) for (let k = 0; k < 6; k++) if (VINE_LEAF[j][k] !== '.') px(g, lx + k + dx, ly + j + dy, c, a);
      if ((y + v) % 3 === 0) { const x2 = lx + side * 7; for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) px(g, x2 + k - 1, y - 5 + j, k === 0 ? cols[1] : cols[0]); px(g, x2 - 1, y - 4, cols[2]); } // молодой лист
    }
  }
  return g;
}
