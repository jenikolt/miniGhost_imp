// miniGhost · qa/entities-preview.mjs
// QA сущностей (beastkeeper): esbuild-бандл → headless Chrome по CDP → функциональные проверки API,
// события, утечки, запрещённые зависимости (PointLight/DOM/audio) → 6 скриншотов qa/entities-*.png.
// Запуск:  node qa/entities-preview.mjs
// (Chrome поднимается отдельным процессом со stdio:'ignore' + connectOverCDP: в строгом sandbox
//  playwright.launch()/esbuild JS API падают с spawn EPERM; CLI esbuild и CDP работают.)
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { readFile, writeFile, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const QA_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(QA_DIR, '..');
const STARTED = new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ENTITY_FILES = ['ghosts.js', 'ghost-kit.js', 'ghost-material.js', 'ghost-anim.js', 'ghost-models-a.js', 'ghost-models-b.js', 'cat.js', 'cat-model.js', 'cat-nav.js', 'mice.js'];
const SHOTS = [
  { mode: 'lineup', file: 'entities-ghosts-lineup.png', title: '10 призраков' },
  { mode: 'ghostsCloseup', file: 'entities-ghosts-closeup.png', title: 'призраки крупным планом' },
  { mode: 'cat', file: 'entities-cat.png', title: 'Уголёк мурчит (поглаживание)' },
  { mode: 'catEat', file: 'entities-cat-eat.png', title: 'Уголёк ест сыр у миски' },
  { mode: 'mice', file: 'entities-mice.png', title: 'мыши из нор' },
  { mode: 'hunt', file: 'entities-hunt.png', title: 'Уголёк в прыжке на мышь' },
];
const VISUAL_CHECKS = {
  lineup: (s) => s.activeGhosts && s.activeGhosts.length === 10,
  ghostsCloseup: (s) => s.activeGhosts && s.activeGhosts.length === 4,
  cat: (s) => !!(s.cat && s.cat.state === 'pet' && s.stage && s.stage.cat && s.stage.cat.pet && s.stage.cat.pet.ok === true),
  catEat: (s) => !!(s.cat && s.cat.state === 'eat' && s.stage && s.stage.eat && s.stage.eat.state === 'eat'),
  mice: (s) => !!(s.mice && s.mice.state.out >= 2 && s.stage && s.stage.mice && s.stage.mice.ok === true),
  hunt: (s) => !!(s.cat && s.cat.state === 'pounce' && s.stage && s.stage.hunt && s.stage.hunt.ok === true),
};

// --------------------------------------------------------------------------------------
// 1. Сборка бандла (CLI esbuild; JS API в sandbox не может спавнить дочерний процесс).
// --------------------------------------------------------------------------------------
function findEsbuild() {
  const cands = [];
  if (process.env.ESBUILD_PATH) cands.push(process.env.ESBUILD_PATH);
  const base = path.join(ROOT, 'node_modules', '@esbuild');
  if (existsSync(base)) {
    for (const dir of readdirSync(base)) {
      for (const exe of ['esbuild.exe', 'esbuild']) {
        const p = path.join(base, dir, exe);
        if (existsSync(p)) cands.push(p);
      }
    }
  }
  return cands[0] || null;
}

const bundleInfo = { entry: 'qa/entities-preview.src.js', outfile: 'qa/entities-preview.bundle.js', ok: false, via: '' };
const esbuildBin = findEsbuild();
if (esbuildBin) {
  const r = spawnSync(esbuildBin, [
    'qa/entities-preview.src.js', '--bundle', '--format=iife', '--target=es2020',
    '--outfile=qa/entities-preview.bundle.js', '--log-level=warning',
  ], { cwd: ROOT, stdio: 'inherit', timeout: 120000 });
  bundleInfo.ok = r.status === 0;
  bundleInfo.via = esbuildBin;
}
if (!bundleInfo.ok) {
  try {
    const { build } = await import('esbuild');
    await build({ absWorkingDir: ROOT, entryPoints: ['qa/entities-preview.src.js'], bundle: true, format: 'iife', target: ['es2020'], outfile: 'qa/entities-preview.bundle.js', logLevel: 'warning' });
    bundleInfo.ok = true;
    bundleInfo.via = 'esbuild JS API';
  } catch (err) {
    console.error('FAIL: esbuild bundle:', err && err.message ? err.message : err);
  }
}
if (bundleInfo.ok) {
  const st = await stat(path.join(QA_DIR, 'entities-preview.bundle.js'));
  bundleInfo.bytes = st.size;
}
console.log('bundle:', bundleInfo.ok ? 'ok' : 'FAIL', bundleInfo.bytes ? (bundleInfo.bytes / 1024).toFixed(1) + ' KB' : '', 'via', bundleInfo.via || '-');
if (!bundleInfo.ok) process.exit(1);

// --------------------------------------------------------------------------------------
// 2. Статический скан модулей: размеры, экспорт, запрещённые API (PointLight/DOM/audio).
// --------------------------------------------------------------------------------------
const lineCounts = {};
const staticChecks = [];
function staticCk(name, ok, detail) { staticChecks.push({ name, ok: !!ok, detail: detail == null ? '' : String(detail) }); }
const forbidden = [
  ['light', /new\s+THREE\.(?:PointLight|SpotLight|RectAreaLight)\b/g],
  ['dom', /\b(?:document|window|querySelector|querySelectorAll|getElementById|createElement|localStorage|sessionStorage)\b/g],
  ['audio-or-timers', /\b(?:new\s+Audio|AudioContext|AudioListener|setTimeout|setInterval)\b|\bfetch\s*\(/g],
];
const scanHits = [];
for (const f of ENTITY_FILES) {
  const text = await readFile(path.join(ROOT, 'js', 'entities', f), 'utf8');
  const lines = text.split(/\r?\n/).length;
  lineCounts[f] = lines;
  // комментарии вырезаем, чтобы не ловить слова вроде «без PointLight» в шапке
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  for (const [kind, re] of forbidden) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(code)) !== null) scanHits.push({ file: f, kind, match: m[0] });
  }
}
for (const f of ENTITY_FILES.filter((n) => n.startsWith('ghost'))) staticCk('lines: ' + f + ' ≤ 800', lineCounts[f] <= 800, lineCounts[f]);
staticCk('lines: mice.js 600–800', lineCounts['mice.js'] >= 600 && lineCounts['mice.js'] <= 800, lineCounts['mice.js']);
staticCk('lines: cat.js 600–800', lineCounts['cat.js'] >= 600 && lineCounts['cat.js'] <= 800, lineCounts['cat.js']);
staticCk('lines: cat-model.js ≤ 800', lineCounts['cat-model.js'] <= 800, lineCounts['cat-model.js']);
staticCk('lines: cat-nav.js ≤ 800', lineCounts['cat-nav.js'] <= 800, lineCounts['cat-nav.js']);
staticCk('forbidden API in entity modules (PointLight/DOM/audio/timers)', scanHits.length === 0, scanHits.length ? JSON.stringify(scanHits.slice(0, 6)) : 'none');
const ghostsSrc = await readFile(path.join(ROOT, 'js', 'entities', 'ghosts.js'), 'utf8');
const catSrc = await readFile(path.join(ROOT, 'js', 'entities', 'cat.js'), 'utf8');
const miceSrc = await readFile(path.join(ROOT, 'js', 'entities', 'mice.js'), 'utf8');
staticCk('exports: GhostManager / CastleCat / MouseColony', /export class GhostManager\b/.test(ghostsSrc) && /export class CastleCat\b/.test(catSrc) && /export class MouseColony\b/.test(miceSrc));
staticCk('cat.js delegates to cat-model.js and cat-nav.js', /from '\.\/cat-model\.js'/.test(catSrc) && /from '\.\/cat-nav\.js'/.test(catSrc));
staticCk('ghosts uses config.GHOSTS; mice uses config.MICE; cat uses config.CAT', /GHOSTS/.test(ghostsSrc) && /MICE/.test(miceSrc) && /CAT\./.test(catSrc));

// --------------------------------------------------------------------------------------
// 3. Headless Chrome по CDP.
// --------------------------------------------------------------------------------------
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME) { console.error('FAIL: Chrome/Edge не найден. Задайте CHROME_PATH.'); process.exit(2); }
const PORT = 9340 + (process.pid % 80);
const profile = path.join(QA_DIR, '.chrome-entities-preview');
await rm(profile, { recursive: true, force: true });
await mkdir(profile, { recursive: true });
const chromeArgs = [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl',
  '--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--force-color-profile=srgb', '--js-flags=--expose-gc', '--enable-precise-memory-info',
  '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--window-size=1280,720', 'about:blank',
];
const child = spawn(CHROME, chromeArgs, { stdio: 'ignore', windowsHide: true });
child.on('error', (e) => console.error('CHROME SPAWN ERROR:', e.message));
let cdpVersion = null;
for (let i = 0; i < 160; i++) {
  await sleep(250);
  try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/version'); if (r.ok) { cdpVersion = await r.json(); break; } } catch (e) { /* ждём */ }
}
if (!cdpVersion) { console.error('FAIL: Chrome CDP не поднялся на порту ' + PORT); try { child.kill(); } catch (e) {} process.exit(2); }
console.log('chrome:', cdpVersion.Browser || 'ok', '· CDP :' + PORT);
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + PORT);
const context = browser.contexts()[0] || await browser.newContext();
const page = context.pages()[0] || await context.newPage();
await page.setViewportSize({ width: 1280, height: 720 });
page.setDefaultTimeout(120000);
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const consoleWarnings = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
  else if (m.type() === 'warning') consoleWarnings.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e && e.stack ? e.stack : e)));
page.on('requestfailed', (r) => failedRequests.push(r.url() + ' ' + (r.failure() ? r.failure().errorText : '')));
const previewUrl = pathToFileURL(path.join(QA_DIR, 'entities-preview.html')).href;
await page.goto(previewUrl, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.__ENT__ && window.__ENT__.ready === true, null, { timeout: 90000 });
await sleep(300);
await page.evaluate(() => window.__ENT__.pause());
console.log('preview ready:', previewUrl);

// --------------------------------------------------------------------------------------
// 4. Функциональные проверки (в браузере).
// --------------------------------------------------------------------------------------
let checkRes = null;
let checksError = null;
try {
  checkRes = await page.evaluate(() => window.__ENT__.runChecks());
} catch (err) {
  checksError = String(err && err.message ? err.message : err);
  console.error('runChecks error:', checksError);
}
if (checkRes) console.log('checks:', checkRes.passed + '/' + checkRes.total + ' passed, ' + checkRes.failed + ' failed; heap delta:', checkRes.heap && checkRes.heap.available ? (checkRes.heap.deltaBytes / 1024).toFixed(1) + ' KB' : 'n/a');

// --------------------------------------------------------------------------------------
// 5. Скриншоты шести сцен.
// --------------------------------------------------------------------------------------
const screenshots = [];
const visualChecks = [];
for (const shot of SHOTS) {
  let state = null;
  try {
    state = await page.evaluate((mode) => { window.__ENT__.setMode(mode); return window.__ENT__.getState(); }, shot.mode);
    await sleep(180);
    const file = path.join(QA_DIR, shot.file);
    await page.screenshot({ path: file, type: 'png' });
    const st = await stat(file);
    const ok = VISUAL_CHECKS[shot.mode] ? VISUAL_CHECKS[shot.mode](state) : true;
    visualChecks.push({ mode: shot.mode, ok: !!ok, detail: JSON.stringify({ cat: state.cat ? state.cat.state : null, mice: state.mice ? state.mice.state : null, ghosts: state.activeGhosts ? state.activeGhosts.length : 0, stage: state.stage }) });
    screenshots.push({ mode: shot.mode, file: 'qa/' + shot.file, title: shot.title, bytes: st.size, state });
    console.log((ok ? '  ok  ' : '  FAIL') + ' shot ' + shot.file + ' · ' + (st.size / 1024).toFixed(0) + ' KB · ' + (state.cat ? 'cat=' + state.cat.state : '') + (state.mice ? ' mice=' + state.mice.state.out + '/' + state.mice.state.total + ' out' : '') + (state.activeGhosts && state.activeGhosts.length ? ' ghosts=' + state.activeGhosts.length : ''));
  } catch (err) {
    visualChecks.push({ mode: shot.mode, ok: false, detail: String(err && err.message ? err.message : err) });
    console.error('  FAIL shot ' + shot.mode + ':', err && err.message ? err.message : err);
  }
}

// --------------------------------------------------------------------------------------
// 6. Отчёт.
// --------------------------------------------------------------------------------------
const allChecks = staticChecks.concat(checkRes ? checkRes.checks : [{ name: 'runChecks', ok: false, detail: checksError || 'no result' }]);
const failedChecks = allChecks.filter((c) => !c.ok);
const failedVisual = visualChecks.filter((c) => !c.ok);
const externalErrors = consoleErrors.concat(pageErrors, failedRequests);
const ok = failedChecks.length === 0 && failedVisual.length === 0 && externalErrors.length === 0 && !!checkRes && checkRes.ok;
const report = {
  startedAt: STARTED,
  finishedAt: new Date().toISOString(),
  ok,
  chrome: { executable: CHROME, browser: cdpVersion.Browser || null, protocolVersion: cdpVersion['Protocol-Version'] || null, port: PORT },
  bundle: bundleInfo,
  lineCounts,
  staticChecks,
  staticScan: { forbiddenHits: scanHits },
  summary: { total: allChecks.length, passed: allChecks.length - failedChecks.length, failed: failedChecks.length },
  checks: allChecks,
  failures: failedChecks.map((c) => c.name + (c.detail ? ' — ' + c.detail : '')).concat(failedVisual.map((v) => 'visual:' + v.mode + ' — ' + v.detail)),
  heap: checkRes ? checkRes.heap : null,
  gcAvailable: checkRes ? checkRes.gcAvailable : null,
  events: checkRes ? checkRes.events : null,
  visualChecks,
  screenshots: screenshots.map((s) => ({ mode: s.mode, file: s.file, title: s.title, bytes: s.bytes, summary: { ghosts: s.state.activeGhosts ? s.state.activeGhosts.length : 0, cat: s.state.cat ? s.state.cat.state : null, miceOut: s.state.mice ? s.state.mice.state.out : null, stage: s.state.stage } })),
  consoleErrors,
  pageErrors,
  failedRequests,
  consoleWarnings: consoleWarnings.slice(0, 20),
  previewUrl,
};
await writeFile(path.join(QA_DIR, 'entities-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');

console.log('');
console.log('line counts:', JSON.stringify(lineCounts));
console.log('static checks:', staticChecks.filter((c) => c.ok).length + '/' + staticChecks.length, 'passed');
for (const c of failedChecks) console.log('FAIL · ' + c.name + (c.detail ? ' — ' + c.detail : ''));
for (const c of failedVisual) console.log('FAIL · visual:' + c.mode + ' — ' + c.detail);
for (const e of consoleErrors.slice(0, 10)) console.log('console.error:', e);
for (const e of pageErrors.slice(0, 10)) console.log('pageerror:', e);
for (const e of failedRequests.slice(0, 10)) console.log('requestfailed:', e);
console.log('report: qa/entities-report.json · screenshots:', screenshots.length, '· ok:', ok);

await browser.close();
try { child.kill(); } catch (e) { /* noop */ }
await sleep(500);
try { await rm(profile, { recursive: true, force: true }); } catch (e) { /* noop */ }
process.exit(ok ? 0 : 1);
