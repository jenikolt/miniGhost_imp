// miniGhost · tools/art-qa.mjs
// QA художника: собирает esbuild-бандл превью, открывает его в настоящем Chrome через
// playwright-core, проверяет контракт текстур и материалов и снимает контактный лист
// (qa/art-contact-sheet.png) и три 3D-диорамы (qa/art-diorama-*.png).
// Запуск: node tools/art-qa.mjs [--no-build] [--headed]   (из каталога miniGhost)
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA = path.join(ROOT, 'qa');
const ARGS = process.argv.slice(2);
const NO_BUILD = ARGS.includes('--no-build');
const HEADED = ARGS.includes('--headed');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) { console.error('Chrome/Edge не найден. Задайте CHROME_PATH.'); process.exit(2); }
const ESBUILD_CANDIDATES = [
  path.join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild'),
  path.resolve(ROOT, '..', 'miniForestCamp', 'node_modules', 'esbuild', 'bin', 'esbuild'),
  path.resolve(ROOT, '..', 'miniNewYear', 'node_modules', 'esbuild', 'bin', 'esbuild'),
];
const ESBUILD = ESBUILD_CANDIDATES.find((p) => existsSync(p));

// ---- 1. Сборка бандла превью (esbuild CLI; stdio наследуется, чтобы работать в песочнице) ----
if (!NO_BUILD) {
  if (!ESBUILD) { console.error('esbuild не найден ни в miniGhost/node_modules, ни в соседних проектах.'); process.exit(2); }
  console.log('Сборка бандла: ' + path.relative(ROOT, ESBUILD) + ' → qa/art-preview.bundle.js');
  const res = spawnSync(process.execPath, [
    ESBUILD, 'qa/art-preview.js', '--bundle', '--format=iife', '--target=es2020',
    '--outfile=qa/art-preview.bundle.js', '--log-level=warning',
    '--banner:js=/* miniGhost · qa/art-preview.bundle.js — собран esbuild из qa/art-preview.js; офлайн-превью для file://. */',
  ], { cwd: ROOT, stdio: 'inherit' });
  if (res.status !== 0) { console.error('esbuild завершился с кодом ' + res.status); process.exit(1); }
}

// ---- 2. Ожидаемые размеры и режим повтора (зеркало docs/CONTRACT.md) -------------------------
const T = (w, h, wrap) => ({ w, h, wrap });
const EXPECT = {
  // тайлы 64×64 — RepeatWrapping
  stoneWall: T(64, 64, 'repeat'), stoneWallDark: T(64, 64, 'repeat'), plaster: T(64, 64, 'repeat'), plasterGreen: T(64, 64, 'repeat'),
  brick: T(64, 64, 'repeat'), flagstone: T(64, 64, 'repeat'), woodFloor: T(64, 64, 'repeat'), mossStone: T(64, 64, 'repeat'),
  wood: T(64, 64, 'repeat'), woodDark: T(64, 64, 'repeat'), woodLight: T(64, 64, 'repeat'), woodRed: T(64, 64, 'repeat'),
  metal: T(64, 64, 'repeat'), brass: T(64, 64, 'repeat'), stone: T(64, 64, 'repeat'), stoneLight: T(64, 64, 'repeat'), whiteTile: T(64, 64, 'repeat'),
  fabricRed: T(64, 64, 'repeat'), fabricGreen: T(64, 64, 'repeat'), fabricBlue: T(64, 64, 'repeat'), fabricCream: T(64, 64, 'repeat'), paper: T(64, 64, 'repeat'),
  booksWarm: T(64, 64, 'repeat'), booksRed: T(64, 64, 'repeat'), booksGreen: T(64, 64, 'repeat'), booksOld: T(64, 64, 'repeat'),
  // уникальные — ClampToEdgeWrapping
  rugRed: T(64, 96, 'clamp'), rugGreen: T(96, 64, 'clamp'), rugBlue: T(64, 96, 'clamp'),
  windowMoon: T(48, 72, 'clamp'), stainedGlass: T(64, 96, 'clamp'),
  portraitLady: T(48, 64, 'clamp'), portraitLord: T(48, 64, 'clamp'), portraitFounder: T(48, 64, 'clamp'),
  tapestryA: T(48, 80, 'clamp'), tapestryB: T(48, 80, 'clamp'), mirror: T(48, 64, 'clamp'), clockFace: T(48, 48, 'clamp'), glow: T(32, 32, 'clamp'),
  // добавки
  roseWindow: T(64, 64, 'clamp'), moonSky: T(128, 64, 'repeat'), ivyTile: T(64, 64, 'repeat'), ivy: T(64, 64, 'repeat'), rugRunner: T(48, 96, 'repeat'),
};
const REQUIRED_TEXTURES = Object.keys(EXPECT).filter((n) => !['roseWindow', 'moonSky', 'ivyTile', 'ivy', 'rugRunner'].includes(n));
const REQUIRED_MATERIALS = [
  // Lambert + карта (29)
  'wallStone', 'wallStoneDark', 'wallPlaster', 'wallPlasterGreen', 'brick', 'stoneFloor', 'woodFloor', 'mossStone',
  'wood', 'woodDark', 'woodLight', 'woodRed', 'metal', 'brass', 'stone', 'stoneLight', 'whiteTile',
  'fabricRed', 'fabricGreen', 'fabricBlue', 'fabricCream', 'paper', 'booksWarm', 'booksRed', 'booksGreen', 'booksOld', 'rugRed', 'rugGreen', 'rugBlue',
  // Basic + карта (9)
  'windowMoon', 'stainedGlass', 'portraitLady', 'portraitLord', 'portraitFounder', 'tapestryA', 'tapestryB', 'mirror', 'clockFace',
  // без карт (10) + ореолы (2)
  'candleWax', 'flameOuter', 'flameInner', 'ember', 'glowWarm', 'glowCold', 'accentRed', 'accentGold', 'accentBone', 'accentGreen', 'ink', 'water',
];
const EXTRA_MATERIALS = ['roseWindow', 'moonSky', 'ivyTile', 'ivy', 'rugRunner'];
const TYPE_EXPECT = {
  wallStone: 'MeshLambertMaterial', wallStoneDark: 'MeshLambertMaterial', wallPlaster: 'MeshLambertMaterial', wallPlasterGreen: 'MeshLambertMaterial', brick: 'MeshLambertMaterial', stoneFloor: 'MeshLambertMaterial', woodFloor: 'MeshLambertMaterial', mossStone: 'MeshLambertMaterial',
  wood: 'MeshLambertMaterial', woodDark: 'MeshLambertMaterial', woodLight: 'MeshLambertMaterial', woodRed: 'MeshLambertMaterial', metal: 'MeshLambertMaterial', brass: 'MeshLambertMaterial', stone: 'MeshLambertMaterial', stoneLight: 'MeshLambertMaterial', whiteTile: 'MeshLambertMaterial',
  fabricRed: 'MeshLambertMaterial', fabricGreen: 'MeshLambertMaterial', fabricBlue: 'MeshLambertMaterial', fabricCream: 'MeshLambertMaterial', paper: 'MeshLambertMaterial', booksWarm: 'MeshLambertMaterial', booksRed: 'MeshLambertMaterial', booksGreen: 'MeshLambertMaterial', booksOld: 'MeshLambertMaterial', rugRed: 'MeshLambertMaterial', rugGreen: 'MeshLambertMaterial', rugBlue: 'MeshLambertMaterial',
  windowMoon: 'MeshBasicMaterial', stainedGlass: 'MeshBasicMaterial', portraitLady: 'MeshBasicMaterial', portraitLord: 'MeshBasicMaterial', portraitFounder: 'MeshBasicMaterial', tapestryA: 'MeshBasicMaterial', tapestryB: 'MeshBasicMaterial', mirror: 'MeshBasicMaterial', clockFace: 'MeshBasicMaterial',
  candleWax: 'MeshLambertMaterial', water: 'MeshLambertMaterial', accentRed: 'MeshLambertMaterial', accentGold: 'MeshLambertMaterial', accentBone: 'MeshLambertMaterial', accentGreen: 'MeshLambertMaterial',
  flameOuter: 'MeshBasicMaterial', flameInner: 'MeshBasicMaterial', ember: 'MeshBasicMaterial', ink: 'MeshBasicMaterial', glowWarm: 'SpriteMaterial', glowCold: 'SpriteMaterial',
  roseWindow: 'MeshBasicMaterial', moonSky: 'MeshBasicMaterial', ivyTile: 'MeshLambertMaterial', ivy: 'MeshLambertMaterial', rugRunner: 'MeshLambertMaterial',
};
const VIEWS = ['hall', 'chapel', 'orangery'];

// ---- 3. Прогон в браузере ---------------------------------------------------------------------
const report = { startedAt: new Date().toISOString(), chrome: CHROME, esbuild: ESBUILD || null, checks: [], failures: [], consoleErrors: [], consoleWarnings: [], pageErrors: [], files: {} };
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  console.log((ok ? '  ok    ' : '  FAIL  ') + name + (detail ? ' — ' + detail : ''));
  return !!ok;
}

if (!existsSync(path.join(QA, 'art-preview.bundle.js'))) { console.error('Нет qa/art-preview.bundle.js — запустите без --no-build.'); process.exit(2); }
let browser;
try {
  browser = await chromium.launch({ executablePath: CHROME, headless: !HEADED, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1720, height: 1200 }, deviceScaleFactor: 2, locale: 'ru-RU' });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); if (m.type() === 'warning') report.consoleWarnings.push(m.text()); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e && e.message || e)));
  const url = pathToFileURL(path.join(QA, 'art-preview.html')).href;
  console.log('Открываю ' + url);
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ART_PREVIEW__ && window.__ART_PREVIEW__.ready === true, null, { timeout: 60000 });
  await page.waitForTimeout(350);
  const summary = await page.evaluate(() => window.__ART_PREVIEW__.summary());
  report.summary = summary;

  // --- текстуры ---
  const tex = summary.textures || {};
  const missingTex = REQUIRED_TEXTURES.filter((n) => !tex[n]);
  check('Все обязательные текстуры из контракта созданы', missingTex.length === 0, missingTex.length ? 'нет: ' + missingTex.join(', ') : REQUIRED_TEXTURES.length + ' из ' + REQUIRED_TEXTURES.length);
  const missingExtraTex = Object.keys(EXPECT).filter((n) => EXPECT[n] && !tex[n]);
  check('Дополнительные текстуры созданы', missingExtraTex.length === 0, missingExtraTex.length ? 'нет: ' + missingExtraTex.join(', ') : 'всего ' + Object.keys(tex).length + ' шт.');
  const sizeBad = [], wrapBad = [], filterBad = [], colorBad = [];
  for (const [name, e] of Object.entries(EXPECT)) {
    const t = tex[name]; if (!t) { sizeBad.push(name); continue; }
    if (t.w !== e.w || t.h !== e.h) sizeBad.push(name + ' ' + t.w + '×' + t.h + ' (ждали ' + e.w + '×' + e.h + ')');
    const wantS = e.wrap === 'repeat' ? 1000 : 1001, wantT = e.wrap === 'repeat' ? 1000 : 1001;
    if (t.wrapS !== wantS || t.wrapT !== wantT) wrapBad.push(name + ' (' + t.wrapS + '/' + t.wrapT + ', ждали ' + e.wrap + ')');
    if (t.mag !== 1003 || t.min !== 1008 || t.mipmaps !== true || t.anisotropy !== 8) filterBad.push(name + ' (mag=' + t.mag + ', min=' + t.min + ', mipmaps=' + t.mipmaps + ', aniso=' + t.anisotropy + ')');
    if (t.colorSpace !== 'srgb') colorBad.push(name + ' (' + t.colorSpace + ')');
  }
  check('Размеры текстур совпадают с контрактом', sizeBad.length === 0, sizeBad.join('; ') || Object.keys(EXPECT).length + ' шт.');
  check('Режим повтора: тайлы RepeatWrapping, уникальные ClampToEdgeWrapping', wrapBad.length === 0, wrapBad.join('; ') || 'ok');
  check('Фильтрация: Nearest вблизи, мипмапы вдали, anisotropy=8', filterBad.length === 0, filterBad.join('; ') || 'ok');
  check('Цветовое пространство текстур: SRGBColorSpace', colorBad.length === 0, colorBad.join('; ') || 'ok');

  // --- материалы ---
  const mats = summary.materials || [];
  const matByKey = Object.fromEntries(mats.map((m) => [m.key, m]));
  const missingMat = REQUIRED_MATERIALS.filter((k) => !matByKey[k]);
  check('Все 50 обязательных материалов созданы', missingMat.length === 0, missingMat.length ? 'нет: ' + missingMat.join(', ') : REQUIRED_MATERIALS.length + '/50');
  const missingExtraMat = EXTRA_MATERIALS.filter((k) => !matByKey[k]);
  check('Дополнительные материалы созданы', missingExtraMat.length === 0, missingExtraMat.length ? 'нет: ' + missingExtraMat.join(', ') : 'всего ' + mats.length + ' шт.');
  const wrongType = Object.entries(TYPE_EXPECT).filter(([k, type]) => matByKey[k] && matByKey[k].type !== type).map(([k, type]) => k + ': ' + matByKey[k].type + ' вместо ' + type);
  check('Типы материалов соответствуют контракту (Lambert/Basic/Sprite)', wrongType.length === 0, wrongType.join('; ') || Object.keys(TYPE_EXPECT).length + ' ключей');
  check('Встроенная проверка createMaterials (validateMaterials)', summary.validation && summary.validation.ok === true, summary.validation ? ('замечания: ' + JSON.stringify({ missing: summary.validation.missing, wrongType: summary.validation.wrongType, failed: summary.validation.failed })) : 'нет данных');
  const fogBad = [];
  for (const k of ['windowMoon', 'stainedGlass', 'roseWindow', 'moonSky']) if (matByKey[k] && matByKey[k].fog !== false) fogBad.push(k + ' fog=' + matByKey[k].fog);
  for (const k of ['portraitLady', 'portraitLord', 'portraitFounder', 'tapestryA', 'tapestryB', 'mirror', 'clockFace']) if (matByKey[k] && matByKey[k].fog !== true) fogBad.push(k + ' fog=' + matByKey[k].fog);
  check('Окна/витраж светятся (fog:false), портреты/шпалеры/зеркало/часы — в тумане (fog:true)', fogBad.length === 0, fogBad.join('; ') || 'ok');
  const glowBad = ['glowWarm', 'glowCold'].filter((k) => !matByKey[k] || matByKey[k].type !== 'SpriteMaterial' || matByKey[k].blending !== 'additive' || matByKey[k].depthWrite !== false || !matByKey[k].map);
  check('Ореолы glowWarm/glowCold: SpriteMaterial, additive, depthWrite:false, map=glow', glowBad.length === 0, glowBad.join(', ') || 'ok');
  const flameBad = ['flameOuter', 'flameInner', 'ember'].filter((k) => !matByKey[k] || matByKey[k].type !== 'MeshBasicMaterial' || matByKey[k].map !== null);
  check('Пламя и угли: MeshBasicMaterial без карты', flameBad.length === 0, flameBad.join(', ') || 'ok');
  const alphaBad = ['rugRed', 'rugGreen', 'rugBlue', 'clockFace', 'ivy'].filter((k) => !matByKey[k] || !(matByKey[k].alphaTest > 0));
  check('Ковры, часы и лоза используют alphaTest', alphaBad.length === 0, alphaBad.join(', ') || 'ok');
  const water = matByKey.water;
  check('Вода: Lambert, полупрозрачная, depthWrite:false', !!water && water.type === 'MeshLambertMaterial' && water.transparent === true && water.opacity > 0 && water.opacity < 1 && water.depthWrite === false, water ? JSON.stringify({ opacity: water.opacity, depthWrite: water.depthWrite }) : 'нет');

  // --- WebGL и консоль ---
  check('WebGL-диорамы отрисованы в реальном Chrome (Three.js r' + (summary.webglInfo ? summary.webglInfo.three : '?') + ')', summary.webglOk === true, summary.webglInfo ? summary.webglInfo.renderer : 'нет контекста');
  check('В консоли нет ошибок', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 4).join(' | ') || 'чисто');
  check('Нет необработанных исключений на странице', report.pageErrors.length === 0, report.pageErrors.slice(0, 4).join(' | ') || 'чисто');
  const matWarnings = report.consoleWarnings.filter((w) => /art\/materials|нет текстуры/.test(w));
  check('Нет предупреждений о недостающих текстурах', matWarnings.length === 0, matWarnings.slice(0, 4).join(' | ') || 'чисто');

  // --- скриншоты ---
  await mkdir(QA, { recursive: true });
  const sheetPath = path.join(QA, 'art-contact-sheet.png');
  await page.locator('#sheet').screenshot({ path: sheetPath });
  const sheetStat = await stat(sheetPath);
  report.files['art-contact-sheet.png'] = sheetStat.size;
  check('Контактный лист снят: qa/art-contact-sheet.png', sheetStat.size > 40000, Math.round(sheetStat.size / 1024) + ' КБ');
  const sheetBox = await page.locator('#sheet').boundingBox();
  report.sheetBox = sheetBox;
  for (const v of VIEWS) {
    const okView = await page.evaluate((name) => window.__ART_PREVIEW__.showView(name), v);
    await page.waitForTimeout(350);
    const p = path.join(QA, 'art-diorama-' + v + '.png');
    await page.locator('#stage').screenshot({ path: p });
    const st = await stat(p); report.files['art-diorama-' + v + '.png'] = st.size;
    check('3D-диорама «' + v + '» отрисована и снята', !!okView && st.size > 25000, Math.round(st.size / 1024) + ' КБ');
  }
  // --- карточки листа: всё ли на месте ---
  const cards = await page.evaluate(() => [...document.querySelectorAll('#sheet .card')].map((c) => ({ name: c.dataset.name, ok: !!c.querySelector('canvas'), w: c.querySelector('canvas') ? c.querySelector('canvas').width : 0, h: c.querySelector('canvas') ? c.querySelector('canvas').height : 0 })));
  report.cards = cards.length;
  const badCards = cards.filter((c) => !c.ok || !EXPECT[c.name] || c.w !== EXPECT[c.name].w || c.h !== EXPECT[c.name].h);
  check('На контактном листе все карточки с миниатюрами', cards.length === Object.keys(EXPECT).length && badCards.length === 0, cards.length + ' карточек' + (badCards.length ? ', проблемные: ' + badCards.map((c) => c.name).join(', ') : ''));
  report.summary = { ...summary, cards: cards.length };
  await context.close();
} catch (err) {
  check('Прогон в браузере завершился без исключений', false, String(err && err.stack || err));
} finally {
  if (browser) await browser.close().catch(() => {});
}

report.checks = checks;
report.failures = checks.filter((c) => !c.ok).map((c) => c.name + (c.detail ? ' — ' + c.detail : ''));
report.ok = report.failures.length === 0;
await writeFile(path.join(QA, 'art-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log('');
console.log('Итог: ' + checks.filter((c) => c.ok).length + '/' + checks.length + ' проверок пройдено. Отчёт: qa/art-report.json');
if (report.failures.length) { console.error('ПРОВАЛЫ:'); for (const f of report.failures) console.error('  - ' + f); process.exit(1); }
console.log('QA художника пройден.');
