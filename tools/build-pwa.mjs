// miniGhost · tools/build-pwa.mjs
// Собирает site/ — PWA для GitHub Pages: игра + манифест, иконки и service worker.
// Теги PWA добавляются только здесь: исходный index.html должен открываться по file://.
// Сначала нужен обычный npm run build (бандл и данные моделей).
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const from = (p) => path.join(ROOT, p);
const to = (p) => path.join(SITE, p);

await rm(SITE, { recursive: true, force: true });
await mkdir(to('dist'), { recursive: true });
await cp(from('css'), to('css'), { recursive: true });
await cp(from('assets/fonts'), to('assets/fonts'), { recursive: true });
await cp(from('pwa/icons'), to('icons'), { recursive: true });
for (const f of ['miniGhost.bundle.js', 'miniGhost.audio.js']) await cp(from('dist/' + f), to('dist/' + f));
for (const f of ['manifest.webmanifest', 'pwa.js']) await cp(from('pwa/' + f), to(f));
await cp(from('assets/audio/LICENSES.md'), to('AUDIO-LICENSES.md'));
await writeFile(to('.nojekyll'), '');

let html = await readFile(from('index.html'), 'utf8');
function inject(anchor, text) {
  if (html.split(anchor).length !== 2) throw new Error('В index.html ожидался ровно один фрагмент: ' + anchor);
  html = html.replace(anchor, () => text);
}
inject('</head>', `  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="miniGhost">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <style>.install-hint { margin-top: 14px; font-size: 14px; line-height: 1.45; color: var(--amber); }</style>
</head>`);
inject('<div class="title-save" id="titleSave" hidden></div>', '<div class="title-save" id="titleSave" hidden></div>\n        <div class="install-hint" id="installHint" hidden></div>');
inject('без сети · открывается двойным щелчком', 'работает без сети');
inject('</body>', '  <script src="./pwa.js" defer></script>\n</body>');
await writeFile(to('index.html'), html, 'utf8');

const list = (await readdir(SITE, { recursive: true, withFileTypes: true }))
  .filter((e) => e.isFile() && !/^\.|LICENSES/.test(e.name))
  .map((e) => path.relative(SITE, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
const files = {};
let bytes = 0;
for (const f of list) {
  const data = await readFile(to(f));
  bytes += data.length;
  files[f] = 'sha256-' + createHash('sha256').update(data).digest('base64');
}
const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
const sw = (await readFile(from('pwa/sw.js'), 'utf8'))
  .replace('/*FILES*/{}', () => JSON.stringify(files, null, 2))
  .replace("/*VERSION*/'dev'", () => `'${version}'`);
if (sw.includes('/*FILES*/') || sw.includes('/*VERSION*/')) throw new Error('В pwa/sw.js не найдены места подстановки.');
await writeFile(to('sw.js'), sw, 'utf8');
console.log(`site/ готов: ${list.length} файлов, ${(bytes / 1048576).toFixed(1)} МБ, версия ${version}`);
