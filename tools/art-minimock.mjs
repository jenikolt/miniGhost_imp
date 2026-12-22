// miniGhost · tools/art-minimock.mjs
// Безбраузерная проверка художника: Node + заглушка canvas вместо DOM.
// Строит все текстуры через buildTextures(), собирает материалы через createMaterials(),
// проверяет контракт и выгружает PNG-листы (qa/art-minimock-*.png) для быстрого просмотра.
// Запуск: node tools/art-minimock.mjs   (не заменяет tools/art-qa.mjs в Chrome, но ловит ошибки за секунды)
import zlib from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA = path.join(ROOT, 'qa');

// ---- Заглушка DOM: canvas умеет только putImageData, как в toCanvas() из palette.js ----
class FakeImageData { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } }
globalThis.ImageData = FakeImageData;
globalThis.document = { createElement() { const cv = { width: 0, height: 0, _img: null, getContext() { return { putImageData: (img) => { cv._img = img; } }; } }; return cv; } };

const { buildTextures, TILE_NAMES, UNIQUE_NAMES, EXTRA_NAMES } = await import('../js/art/textures.js');
const { createMaterials, validateMaterials, materialsReport } = await import('../js/art/materials.js');

const t0 = performance.now();
const textures = buildTextures();
const msTextures = performance.now() - t0;
const t1 = performance.now();
const materials = createMaterials(textures);
const msMaterials = performance.now() - t1;
const validation = validateMaterials(materials, textures);
const report = materialsReport(materials);

// ---- Минимальный PNG-энкодер (RGBA8, без внешних зависимостей) ----
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td), 0); return Buffer.concat([len, td, crc]); }
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = w * 4 + 1, raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) { raw[y * stride] = 0; rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- Сборка обзорных листов ----
function makeSheet(w, h) { const data = Buffer.alloc(w * h * 4); for (let i = 0; i < data.length; i += 4) { data[i] = 0x0c; data[i + 1] = 0x12; data[i + 2] = 0x15; data[i + 3] = 255; } return { w, h, data }; }
function fillRect(dst, x, y, w, h, r, g, b) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = ((y + j) * dst.w + x + i) * 4; dst.data[p] = r; dst.data[p + 1] = g; dst.data[p + 2] = b; dst.data[p + 3] = 255; } }
function checker(dst, x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const on = ((Math.floor(i / 10) + Math.floor(j / 10)) & 1) === 0; const p = ((y + j) * dst.w + x + i) * 4; dst.data[p] = on ? 0x1a : 0x0f; dst.data[p + 1] = on ? 0x23 : 0x16; dst.data[p + 2] = on ? 0x27 : 0x19; dst.data[p + 3] = 255; } }
function blit(dst, src, dx, dy, zoom) {
  for (let j = 0; j < src.height * zoom; j++) for (let i = 0; i < src.width * zoom; i++) {
    const si = ((Math.floor(j / zoom)) * src.width + Math.floor(i / zoom)) * 4, di = ((dy + j) * dst.w + dx + i) * 4, a = src.data[si + 3] / 255;
    if (di < 0 || di + 3 >= dst.data.length) continue;
    dst.data[di] = Math.round(src.data[si] * a + dst.data[di] * (1 - a)); dst.data[di + 1] = Math.round(src.data[si + 1] * a + dst.data[di + 1] * (1 - a)); dst.data[di + 2] = Math.round(src.data[si + 2] * a + dst.data[di + 2] * (1 - a)); dst.data[di + 3] = 255;
  }
}
const ALPHA = new Set(['rugRed', 'rugGreen', 'rugBlue', 'clockFace', 'glow', 'ivy']);
const ZOOM = { glow: 6, clockFace: 4, moonSky: 2, rugRed: 2, rugGreen: 2, rugBlue: 2, rugRunner: 2, stainedGlass: 2, windowMoon: 3, tapestryA: 3, tapestryB: 3, roseWindow: 3 };
async function sheet(file, names, cols, cellW, cellH, zoomMap = ZOOM) {
  const rows = Math.ceil(names.length / cols), W = cols * cellW + 24, H = rows * cellH + 24, sh = makeSheet(W, H);
  names.forEach((name, idx) => {
    const img = textures[name].image._img, zoom = zoomMap[name] || 3, tw = img.width * zoom, th = img.height * zoom;
    const cx = 12 + (idx % cols) * cellW, cy = 12 + Math.floor(idx / cols) * cellH, tx = cx + Math.max(0, Math.floor((cellW - 10 - tw) / 2)), ty = cy + Math.max(0, Math.floor((cellH - 10 - th) / 2));
    if (ALPHA.has(name)) checker(sh, tx - 5, ty - 5, tw + 10, th + 10); else fillRect(sh, tx - 5, ty - 5, tw + 10, th + 10, 0x09, 0x0e, 0x10);
    blit(sh, img, tx, ty, zoom);
  });
  await writeFile(path.join(QA, file), encodePNG(W, H, sh.data));
  return { file, W, H, count: names.length };
}

// ---- Запуск ----
await mkdir(QA, { recursive: true });
const sheets = [];
sheets.push(await sheet('art-minimock-tiles.png', TILE_NAMES, 6, 264, 236));
sheets.push(await sheet('art-minimock-unique.png', UNIQUE_NAMES, 6, 264, 280));
sheets.push(await sheet('art-minimock-extra.png', EXTRA_NAMES, 5, 310, 360));
sheets.push(await sheet('art-minimock-hero.png', ['stainedGlass', 'windowMoon', 'roseWindow', 'portraitLady', 'portraitLord', 'portraitFounder'], 3, 340, 500, { stainedGlass: 5, windowMoon: 5, roseWindow: 5, portraitLady: 5, portraitLord: 5, portraitFounder: 5 }));

// ---- Проверки и отчёт ----
const SIZE_EXPECT = { stoneWall: [64, 64], rugRed: [64, 96], rugGreen: [96, 64], rugBlue: [64, 96], rugRunner: [48, 96], windowMoon: [48, 72], stainedGlass: [64, 96], portraitLady: [48, 64], portraitLord: [48, 64], portraitFounder: [48, 64], tapestryA: [48, 80], tapestryB: [48, 80], mirror: [48, 64], clockFace: [48, 48], glow: [32, 32], roseWindow: [64, 64], moonSky: [128, 64], ivyTile: [64, 64], ivy: [64, 64] };
const names = Object.keys(textures);
const sizeBad = [];
for (const n of names) { const img = textures[n].image._img, e = SIZE_EXPECT[n] || [64, 64]; if (img.width !== e[0] || img.height !== e[1]) sizeBad.push(n + ' ' + img.width + '×' + img.height + ' (ждали ' + e.join('×') + ')'); }
// непустота: в каждой текстуре должно быть достаточно разнообразных непрозрачных пикселей
const flat = [];
for (const n of names) { const img = textures[n].image._img, d = img.data, seen = new Set(); let opaque = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 128) { opaque++; seen.add((d[i] >> 3 << 10) | (d[i + 1] >> 3 << 5) | (d[i + 2] >> 3)); } } if (n === 'glow') { if (opaque < 60) flat.push(n + ' (непрозр. ' + opaque + ')'); continue; } if (opaque < 200 || seen.size < 6) flat.push(n + ' (непрозр. ' + opaque + ', цветов ' + seen.size + ')'); }
const result = {
  ok: validation.ok && sizeBad.length === 0 && flat.length === 0 && names.length === 44 && Object.keys(materials).length === 55,
  textures: names.length, materials: Object.keys(materials).length, msTextures: Math.round(msTextures), msMaterials: Math.round(msMaterials * 10) / 10,
  validation, sizeBad, flat, sheets,
  alphaTextures: names.filter((n) => { const d = textures[n].image._img.data; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) return true; return false; }),
};
await writeFile(path.join(QA, 'art-minimock-report.json'), JSON.stringify(result, null, 2), 'utf8');
console.log('textures:', result.textures, '| materials:', result.materials, '| ms:', result.msTextures, '+', result.msMaterials);
console.log('validation.ok:', validation.ok, '| missing:', validation.missing, '| wrongType:', validation.wrongType, '| failed:', validation.failed);
console.log('sizeBad:', sizeBad, '| flat:', flat);
console.log('alpha:', result.alphaTextures.join(', '));
console.log('sheets:', sheets.map((s) => s.file + ' ' + s.W + '×' + s.H + ' (' + s.count + ')').join('; '));
if (!result.ok) process.exit(1);
