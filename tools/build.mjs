// miniGhost · tools/build.mjs
// Собирает ES-модули в классический IIFE-бандл (работает по file://), готовит
// автономный miniGhost-standalone.html и обновляет data-блок Blender-моделей.
//
// Blender-модели (assets/models/*.glb) сжимаются gzip и кладутся base64 в
// <script id="mg-model-data" type="application/json"> внутри HTML — НЕ в JS-файл.
// Так исходники остаются компактными, а игра открывается без сервера и сети.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(path.join(ROOT, p), 'utf8');
const kb = (n) => (n / 1024).toFixed(1) + ' КБ';
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const t0 = Date.now();
const MODEL_RE = /<script id="mg-model-data" type="application\/json">[\s\S]*?<\/script>/;

await mkdir(path.join(ROOT, 'dist'), { recursive: true });
console.log('miniGhost · сборка');

if (!existsSync(path.join(ROOT, 'node_modules', 'three', 'package.json'))) {
  console.error('Не найден node_modules/three. Выполните npm install (three, esbuild, playwright-core).');
  process.exit(1);
}

// ---- 1. JS-бандл --------------------------------------------------------------
const result = await build({
  absWorkingDir: ROOT,
  entryPoints: ['js/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  sourcemap: false,
  outfile: 'dist/miniGhost.bundle.js',
  logLevel: 'warning',
  banner: { js: '/* miniGhost — Тихий дозор. Собрано из ES-модулей; работает без сервера. */' },
});
if (result.errors && result.errors.length) {
  console.error(result.errors);
  process.exit(1);
}
const bundle = await read('dist/miniGhost.bundle.js');

// ---- 1б. Звуковые сэмплы: классический скрипт window.__MG_AUDIO__ -----------------
let audio = { js: 'window.__MG_AUDIO__={};', keys: [], rawBytes: 0 };
if (existsSync(path.join(ROOT, 'tools', 'audio', 'pack.mjs'))) {
  const { buildAudioPayload } = await import('./audio/pack.mjs');
  audio = await buildAudioPayload(ROOT);
}
await writeFile(path.join(ROOT, 'dist', 'miniGhost.audio.js'), audio.js, 'utf8');

// ---- 2. Blender-модели → gzip-base64 data-блок ---------------------------------
async function buildModelPayload() {
  const dir = path.join(ROOT, 'assets', 'models');
  const out = {};
  let rawTotal = 0, gzTotal = 0;
  if (!existsSync(dir)) return { payload: out, rawTotal, gzTotal };
  const names = (await readdir(dir)).filter((n) => n.endsWith('.glb')).sort();
  for (const name of names) {
    const key = name.replace(/\.glb$/, '');
    const raw = await readFile(path.join(dir, name));
    const gz = gzipSync(raw, { level: 9 });
    out[key] = gz.toString('base64');
    rawTotal += raw.length;
    gzTotal += gz.toString('base64').length;
  }
  return { payload: out, rawTotal, gzTotal };
}

const models = await buildModelPayload();
let index = await read('index.html');
if (!MODEL_RE.test(index)) {
  throw new Error('В index.html нет обязательного блока <script id="mg-model-data" type="application/json">…</script>.');
}
const modelBlock = '<script id="mg-model-data" type="application/json">' + JSON.stringify(models.payload) + '</script>';
index = index.replace(MODEL_RE, () => modelBlock);
// index.html тоже обновляем: он должен открываться напрямую, без сборки и сервера.
await writeFile(path.join(ROOT, 'index.html'), index, 'utf8');

// ---- 3. CSS и локальные шрифты (для standalone) --------------------------------
let fontCss = await read('css/fonts.css');
const fontDir = path.join(ROOT, 'assets', 'fonts');
let embeddedFonts = 0;
for (const name of await readdir(fontDir)) {
  if (!/\.(ttf|woff2?)$/i.test(name)) continue;
  const data = await readFile(path.join(fontDir, name));
  const mime = name.endsWith('.woff2') ? 'font/woff2' : name.endsWith('.woff') ? 'font/woff' : 'font/ttf';
  const dataUri = 'data:' + mime + ';base64,' + data.toString('base64');
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  fontCss = fontCss.replace(new RegExp('url\\(["\']?\\.\\./assets/fonts/' + escaped + '["\']?\\)', 'g'), () => "url('" + dataUri + "')");
  embeddedFonts += 1;
}
if (/url\(["']?\.\.\/assets\/fonts\//.test(fontCss)) {
  throw new Error('Не все шрифты встроены в standalone: осталась относительная ссылка.');
}
const styleCss = await read('css/style.css') + '\n' + await read('css/story.css') + '\n' + await read('css/touch.css');
let allCss = '/* ===== fonts.css (шрифты встроены как data URI) ===== */\n' + fontCss + '\n/* ===== style.css ===== */\n' + styleCss + '\n';
allCss = allCss.replace(/<\/style/gi, '<\\/style');

// ---- 4. standalone: убираем внешние ссылки, встраиваем CSS и JS -----------------
const linkRe = /^[ \t]*<link rel="stylesheet" href="\.\/css\/(?:fonts|style|story|touch)\.css">\r?\n?/gm;
const linkMatches = index.match(linkRe) || [];
if (linkMatches.length !== 4) throw new Error('В index.html ожидались четыре <link rel="stylesheet"> (fonts, style, story, touch), найдено: ' + linkMatches.length);
index = index.replace(linkRe, '');
const inlineCss = '  <!-- Автономная сборка: fonts.css + style.css, шрифты встроены как data URI. -->\n  <style>\n' + allCss + '  </style>\n';
index = index.replace('</head>', () => inlineCss + '</head>');

const scriptRe = /^[ \t]*<script src="\.\/dist\/miniGhost\.bundle\.js" defer><\/script>\r?\n?/m;
if (!scriptRe.test(index)) throw new Error('В index.html не найден <script src="./dist/miniGhost.bundle.js" defer></script>.');
index = index.replace(scriptRe, () => '<script>\n' + bundle.replace(/<\/script/gi, '<\\/script') + '\n</script>\n');

const audioRe = /^[ \t]*<script src="\.\/dist\/miniGhost\.audio\.js" defer><\/script>\r?\n?/m;
if (!audioRe.test(index)) throw new Error('В index.html не найден скрипт dist/miniGhost.audio.js.');
index = index.replace(audioRe, () => '<script>' + audio.js.replace(/<\/script/gi, '<\\/script') + '</script>\n');

const leftovers = index.match(/(?:src|href)="\.\/(?:css|js|dist|assets)\/[^"]*"/g);
if (leftovers) throw new Error('В standalone остались локальные ссылки: ' + leftovers.join(', '));
if (/url\(["']?\.\.\/assets\//.test(index)) throw new Error('В standalone остались относительные url() шрифтов.');

const standalonePath = path.join(ROOT, 'miniGhost-standalone.html');
await writeFile(standalonePath, index, 'utf8');

// ---- 5. Отчёт сборки ------------------------------------------------------------
const bundleBuf = Buffer.from(bundle, 'utf8');
const standaloneBuf = Buffer.from(index, 'utf8');
const info = {
  builtAt: new Date().toISOString(),
  buildMs: Date.now() - t0,
  bundle: { path: 'dist/miniGhost.bundle.js', bytes: bundleBuf.length, sha256: sha(bundleBuf) },
  standalone: { path: 'miniGhost-standalone.html', bytes: standaloneBuf.length, sha256: sha(standaloneBuf) },
  cssBytes: Buffer.byteLength(allCss, 'utf8'),
  embeddedFonts,
  audio: { keys: audio.keys.length, rawBytes: audio.rawBytes },
  models: {
    keys: Object.keys(models.payload),
    rawBytes: models.rawTotal,
    base64Bytes: models.gzTotal,
    embeddedIn: 'index.html + miniGhost-standalone.html (script#mg-model-data, gzip+base64)',
  },
};
await writeFile(path.join(ROOT, 'dist', 'build-info.json'), JSON.stringify(info, null, 2) + '\n', 'utf8');

console.log('  dist/miniGhost.bundle.js      ' + kb(info.bundle.bytes) + '  (' + bundleBuf.length + ' байт)');
console.log('  miniGhost-standalone.html     ' + kb(info.standalone.bytes) + '  (один файл, без сети)');
console.log('  модели Blender:               ' + Object.keys(models.payload).join(', ') + '  (' + kb(models.rawTotal) + ' GLB → ' + kb(models.gzTotal) + ' base64 gzip в HTML)');
console.log('  css + ' + embeddedFonts + ' шрифтов встроено · ' + (Date.now() - t0) + ' мс');
console.log('Готово. Открывайте index.html или miniGhost-standalone.html двойным щелчком.');
