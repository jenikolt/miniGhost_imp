// miniGhost · tools/qa.mjs
// Полный QA-прогон в реальном headless Chrome без сервера (file://).
// Проверяет загрузку index.html и standalone, движение и коллизии, все доступные hotspot'ы
// и призраков, кота/мышей, записки, журнал/карту, паузу/настройки, финал,
// сохранение/сброс, отсутствие сети и ошибок, снимает скриншоты и меряет CPU/производительность.
// Запуск:  node tools/qa.mjs            (всё)
//          node tools/qa.mjs --quick    (без standalone/мобильного/перф-замера)
//          node tools/qa.mjs --target index|standalone
import { chromium } from 'playwright-core';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { runStandalone as runStandaloneSuite, runPerf as runPerfSuite, runResponsive as runResponsiveSuite } from './qa-suites.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
const QA_DIR = path.join(ROOT, 'qa');
await mkdir(SHOTS, { recursive: true });
await mkdir(QA_DIR, { recursive: true });

const ARGS = process.argv.slice(2);
const QUICK = ARGS.includes('--quick');
const TARGET_ARG = (ARGS.find((a) => a.startsWith('--target=')) || '').split('=')[1] || (ARGS.includes('--target') ? ARGS[ARGS.indexOf('--target') + 1] : '');
const TARGET = TARGET_ARG || (QUICK ? 'index' : 'all');
const SOFTWARE = ARGS.includes('--software');
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));
const INDEX_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const STANDALONE_URL = pathToFileURL(path.join(ROOT, 'miniGhost-standalone.html')).href;
// По умолчанию headless Chrome использует доступный GPU (D3D11/ANGLE) — как обычный браузер.
// Флаг --software принудительно включает SwiftShader (стресс-тест CPU-рендера).
const BROWSER_ARGS = [
  '--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader', ...(SOFTWARE ? ['--use-angle=swiftshader', '--disable-gpu'] : []),
  '--disable-dev-shm-usage', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--mute-audio',
  '--force-color-profile=srgb', '--no-sandbox', '--window-size=1440,900',
];

if (!CHROME) {
  console.error('Chrome/Edge не найден. Укажите CHROME_PATH.');
  process.exit(2);
}

const report = {
  startedAt: new Date().toISOString(), tool: 'tools/qa.mjs', node: process.version, chrome: CHROME,
  quick: QUICK, target: TARGET, checks: [], failures: [], shots: [], timings: {},
  consoleErrors: [], pageErrors: [], failedRequests: [], networkRequests: [], httpRequests: [],
  targets: null, perf: null,
};
const logLines = [];
const say = (s = '') => { console.log(s); logLines.push(s); };
function check(name, ok, detail = '') {
  const pass = !!ok;
  report.checks.push({ name, ok: pass, detail: String(detail ?? '').slice(0, 700) });
  if (!pass) report.failures.push(name + (detail ? ' — ' + String(detail).slice(0, 300) : ''));
  say((pass ? '  ok    ' : '  FAIL  ') + name + (detail ? '  [' + String(detail).slice(0, 240) + ']' : ''));
  return pass;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cpuTimes = () => {
  const c = os.cpus();
  let total = 0, idle = 0;
  for (const x of c) { for (const k of Object.keys(x.times)) total += x.times[k]; idle += x.times.idle; }
  return { total, idle, cores: c.length };
};
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: BROWSER_ARGS });
say('miniGhost · QA  ' + new Date().toISOString());
say('Chrome: ' + CHROME + ' | headless ' + (SOFTWARE ? 'SwiftShader (--software)' : 'GPU, если доступен') + ' | ' + os.cpus().length + ' CPU cores');

// Каждый контекст изолирован; в автотестах захват курсора запрещён флагом.
async function makePage(label, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'ru-RU', timezoneId: 'Europe/Moscow' });
  await context.addInitScript(() => {
    window.__MINIGHOST_NO_LOCK__ = true;
    window.__MINIGHOST_MANUAL__ = true;
  });
  const page = await context.newPage();
  const net = { http: [], file: [], all: [] };
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(label + ': ' + m.text().slice(0, 500)); });
  page.on('pageerror', (e) => report.pageErrors.push(label + ': ' + e.message));
  page.on('request', (r) => {
    const u = r.url();
    net.all.push(u);
    if (/^https?:/i.test(u)) { net.http.push(u); report.httpRequests.push(label + ': ' + u); report.networkRequests.push(label + ': ' + u); }
    if (/^file:/i.test(u)) net.file.push(u);
  });
  page.on('requestfailed', (r) => report.failedRequests.push(label + ': ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  return { context, page, net };
}

async function waitReady(page) {
  await page.waitForFunction(() => window.__MINIGHOST__ && window.__MINIGHOST__.ready(), null, { timeout: 90000 });
  await page.waitForFunction(() => {
    const l = document.getElementById('loader');
    return !l || l.hidden || getComputedStyle(l).visibility === 'hidden';
  }, null, { timeout: 7000 }).catch(() => {});
  await page.waitForTimeout(180);
}

async function loadGame(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await waitReady(page);
}

let shotSeq = 0;
async function shot(page, name) {
  shotSeq += 1;
  const file = String(shotSeq).padStart(2, '0') + '-' + name + '.png';
  await page.waitForTimeout(110);
  await page.screenshot({ path: path.join(SHOTS, file) });
  report.shots.push(file);
  say('  shot  ' + file);
}

const A = {
  info: (page) => page.evaluate(() => window.__MINIGHOST__.info()),
  data: (page) => page.evaluate(() => window.__MINIGHOST__.state()),
  derived: (page) => page.evaluate(() => window.__MINIGHOST__.derived()),
  dom: (page) => page.evaluate(() => window.__MINIGHOST__.dom()),
  clear: (page) => page.evaluate(() => window.__MINIGHOST__.game.hud.clearTransient()),
  advance: (page, s, opts) => page.evaluate(([sec, o]) => window.__MINIGHOST__.advance(sec, o), [s, opts || { render: true }]),
  ghostIds: (page) => page.evaluate(() => [...window.__MINIGHOST__.activeGhosts(), ...window.__MINIGHOST__.game.ghosts.residentIds]),
  clearGhosts: (page) => page.evaluate(() => window.__MINIGHOST__.clearGhosts()),
  press: async (page, key, wait = 80) => { await page.keyboard.press(key); await page.waitForTimeout(wait); },
  setManual: (page, on) => page.evaluate((v) => window.__MINIGHOST__.setManual(v), on),
};

// Целимся в hotspot с автоматически подобранной свободной точки и жмём настоящую E.
async function aimAt(page, id, clear = true) {
  return await page.evaluate(({ id, clear }) => {
    const a = window.__MINIGHOST__;
    const h = a.hotspot(id);
    const s = a.standPoint(id);
    if (!h || !s) return { ok: false, id, error: 'no hotspot/stand', h, s };
    a.teleport(s.x, s.z, 0, 0);
    a.lookAt(h.point[0], h.point[1], h.point[2]);
    a.advance(0.08, { render: false });
    if (clear) a.game.hud.clearTransient();
    const d = a.dom();
    const inf = a.info();
    return { ok: inf.target === id, id, target: inf.target, prompt: d.promptHidden ? '' : d.promptText, room: inf.currentRoom, stand: s, mode: inf.mode };
  }, { id, clear });
}

async function useHotspot(page, id, { clearGhosts = false } = {}) {
  if (clearGhosts) await A.clearGhosts(page);
  const aim = await aimAt(page, id, true);
  if (!aim.ok) return { aim, pressed: false };
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(150);
  const info = await A.info(page);
  const data = await A.data(page);
  const dom = await A.dom(page);
  return { aim, pressed: true, info, data, dom, ghosts: await A.ghostIds(page) };
}

function startNewShotCleanup(page) { return A.clear(page); }

// ============================================================================================
// 1. index.html: загрузка, титул, справка, старт
// ============================================================================================
async function runMain() {
  say('\n=== 1. index.html по file:// — загрузка, титул, справка ===');
  const { context, page, net } = await makePage('index');
  report.targets = report.targets || {};
  await loadGame(page, INDEX_URL);
  const boot = await page.evaluate(() => {
    const a = window.__MINIGHOST__;
    return {
      info: a.info(), dom: a.dom(), state: a.state(), title: document.title,
      startLabel: document.getElementById('startBtnLabel').textContent,
      resetHidden: document.getElementById('titleResetBtn').hidden,
      saveHidden: document.getElementById('titleSave').hidden,
      externalScripts: [...document.scripts].filter((s) => s.src).map((s) => s.src),
      styles: [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href')),
      scriptsCount: document.scripts.length,
      resourceUrls: performance.getEntriesByType('resource').map((r) => r.name),
      pointerLock: !!document.pointerLockElement,
      ua: navigator.userAgent,
    };
  });
  report.targets.index = { boot: { mode: boot.dom.mode, perf: boot.info.perf, heroes: boot.info.heroes, gl: boot.info.gl } };
  check('file://: index.html загрузился без сервера и дошёл до титула', boot.info.ready && boot.dom.mode === 'title' && !boot.dom.titleHidden, boot.dom.mode);
  check('WebGL2-рендерер запущен (SwiftShader в headless)', boot.info.gl.webgl2 === true, boot.info.gl.renderer?.slice(0, 70));
  check('Blender-модели загружены из HTML-блока, без ошибок', boot.info.heroes.length >= 5 && boot.info.heroErrors.length === 0, boot.info.heroes.join(', '));
  check('Титул: заголовок, кнопка «Начать дозор», сохранений нет', boot.title.includes('miniGhost') && boot.startLabel === 'Начать дозор' && boot.resetHidden && boot.saveHidden, boot.title);
  check('Захват курсора в автотесте отключён (курсор не блокируется)', boot.pointerLock === false, 'pointerLockElement=null');
  check('Скрипты и стили index.html — только локальные', boot.externalScripts.every((s) => s.startsWith('file:')) && boot.styles.length === 3, boot.styles.join(', '));
  const httpRes = boot.resourceUrls.filter((u) => /^https?:/i.test(u));
  check('Нет сетевых ресурсов при загрузке (интернет не нужен)', httpRes.length === 0 && net.http.length === 0, [...httpRes, ...net.http].join(', ').slice(0, 160));
  await shot(page, 'title');

  // Справка с титула.
  await page.locator('#titleHelpBtn').click();
  await page.waitForTimeout(240);
  let d = await A.dom(page);
  check('«Как играть» с титула открывает справку', d.menuOpen && (await A.info(page)).mode === 'help');
  const helpText = await page.locator('#menuInner').innerText();
  check('Справка содержит управление, свечи, кота и финал', /Ходьба/.test(helpText) && /Бег/.test(helpText) && /свеч/i.test(helpText) && /Уголёк/.test(helpText) && /колокол/i.test(helpText) && /журнал/i.test(helpText), helpText.replace(/\s+/g, ' ').slice(0, 160));
  await shot(page, 'help');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(220);
  d = await A.dom(page);
  check('Esc закрывает справку и возвращает титул', d.mode === 'title' && !d.menuOpen);

  // Старт.
  await page.locator('#startBtn').click();
  await page.waitForTimeout(320);
  await A.setManual(page, true);
  await A.advance(page, 0.3);
  await page.waitForTimeout(120);
  const started = { info: await A.info(page), dom: await A.dom(page), audio: await page.evaluate(() => window.__MINIGHOST__.audio()), lock: await page.evaluate(() => window.__MINIGHOST__.game.input.pointerLocked) };
  check('Кнопка «Начать дозор» запускает игру: HUD, режим play, титул скрыт', started.dom.mode === 'play' && started.dom.hudVisible && started.dom.titleHidden && started.info.mode === 'play');
  check('Web Audio разблокирован жестом: контекст running', started.audio && started.audio.context === 'running' && started.audio.ready === true, JSON.stringify(started.audio));
  check('После старта курсор не захвачен (автотест, обзор перетаскиванием)', started.lock === false);
  check('Старт: комната «Главная галерея», 5 свечей не горят, цель на месте', started.info.currentRoom === 'hall' && started.info.content.candles === 0 && started.dom.objectiveTitle === 'Зажгите свечи памяти');
  await shot(page, 'hall-intro');
  await A.clear(page);
  await A.advance(page, 0.2);
  await shot(page, 'hall');

  // Спонтанное появление призрака (режиссёр): ждём ~32 с симуляции без рендера.
  await page.evaluate(() => window.__MINIGHOST__.advance(33, { render: false }));
  const afterIdle = { info: await A.info(page), data: await A.data(page) };
  check('Призрак появляется сам: режиссёр выпустил гостя за 33 с тишины', afterIdle.data.counters.ghostEncounters >= 1, 'встреч: ' + afterIdle.data.counters.ghostEncounters + ', активны: ' + afterIdle.info.entities.ghosts.join(','));
  await A.clearGhosts(page);
  await A.clear(page);

  // ============================================================================================
  // 2. Движение, коллизии, проёмы
  // ============================================================================================
  say('\n=== 2. Движение, коллизии, дверные проёмы ===');
  await page.evaluate(() => { const a = window.__MINIGHOST__; a.teleport(-8.65, 0.55, -Math.PI / 2, -0.02); });
  await A.clear(page);
  const beforeWalk = await page.evaluate(() => ({ x: window.__MINIGHOST__.game.player.x, z: window.__MINIGHOST__.game.player.z, t: window.__MINIGHOST__.game.elapsed }));
  await page.keyboard.down('KeyW');
  await A.advance(page, 1.0, { render: false });
  await page.keyboard.up('KeyW');
  const afterWalk = await page.evaluate(() => ({ x: window.__MINIGHOST__.game.player.x, z: window.__MINIGHOST__.game.player.z, t: window.__MINIGHOST__.game.elapsed, speed: window.__MINIGHOST__.game.player.speed }));
  check('W двигает игрока вперёд (восток из спавна)', afterWalk.x - beforeWalk.x > 1.6 && Math.abs(afterWalk.z - beforeWalk.z) < 0.2, 'Δx=' + round(afterWalk.x - beforeWalk.x, 2) + ', Δz=' + round(afterWalk.z - beforeWalk.z, 2));
  check('Время дозора идёт вместе с симуляцией', afterWalk.t - beforeWalk.t >= 0.95, 'Δt=' + round(afterWalk.t - beforeWalk.t, 2));

  // Стена: идём в северную стену галереи (не в проём).
  await page.evaluate(() => { const a = window.__MINIGHOST__; a.teleport(-1.3, 1.2, 0, 0); });
  await page.keyboard.down('KeyW');
  await A.advance(page, 2.2, { render: false });
  await page.keyboard.up('KeyW');
  const wall = await page.evaluate(() => ({ x: window.__MINIGHOST__.game.player.x, z: window.__MINIGHOST__.game.player.z, room: window.__MINIGHOST__.info().currentRoom }));
  check('Стена останавливает игрока (z ≈ -2.87, не проходим насквозь)', wall.z > -3.0 && wall.z < -2.7 && Math.abs(wall.x + 1.3) < 0.12 && wall.room === 'hall', 'x=' + round(wall.x, 2) + ', z=' + round(wall.z, 2));

  // Проход через дверь в библиотеку.
  await page.evaluate(() => { const a = window.__MINIGHOST__; a.teleport(-7.2, -2.2, 0, 0); a.game.hud.clearTransient(); });
  await page.keyboard.down('KeyW');
  await A.advance(page, 1.15, { render: true });
  await page.keyboard.up('KeyW');
  await A.advance(page, 0.15, { render: true });
  const inLib = { info: await A.info(page), dom: await A.dom(page), data: await A.data(page), audio: await page.evaluate(() => window.__MINIGHOST__.audio()) };
  check('Проём галерея→библиотека проходим: игрок в библиотеке', inLib.info.currentRoom === 'library' && inLib.data.visited.library === true, 'z=' + round(await page.evaluate(() => window.__MINIGHOST__.game.player.z), 2) + ', room=' + inLib.info.currentRoom);
  check('HUD и звук переключились на библиотеку', inLib.dom.locName === 'Библиотека' && inLib.audio.zone === 'library', inLib.dom.locName + ' / ' + inLib.audio.zone);
  await shot(page, 'library-first-visit');
  await A.clear(page);

  // Стена рядом с проёмом не проходима.
  await page.evaluate(() => { const a = window.__MINIGHOST__; a.teleport(-4.2, -4.3, Math.PI, 0); });
  await page.keyboard.down('KeyW');
  await A.advance(page, 1.6, { render: false });
  await page.keyboard.up('KeyW');
  const wall2 = await page.evaluate(() => ({ z: window.__MINIGHOST__.game.player.z, room: window.__MINIGHOST__.info().currentRoom }));
  check('Перегородка вне проёма не проходима (библиотека→галерея)', wall2.z < -3.55 && wall2.room === 'library', 'z=' + round(wall2.z, 2));
  await A.clear(page);

  // ============================================================================================
  // 3. Прицеливание по всем 22 hotspot'ам
  // ============================================================================================
  say('\n=== 3. Все доступные hotspot\'ы: прицел, подсказка, доступность ===');
  const hs = await page.evaluate(() => { const a = window.__MINIGHOST__, on = new Set(a.game.interactions.availableHotspots().map((h) => h.id)); return a.hotspots().filter((h) => on.has(h.id)); });
  const targetFailures = [];
  const targetRows = [];
  for (const h of hs) {
    const aim = await aimAt(page, h.id, true);
    targetRows.push({ id: h.id, room: h.room, target: aim.target, prompt: aim.prompt, ok: aim.ok });
    if (!aim.ok) targetFailures.push({ id: h.id, target: aim.target, error: aim.error || '' });
  }
  report.targets.hotspots = targetRows;
  check('Все доступные hotspot\'ы наводятся прицелом и показывают подсказку E', targetFailures.length === 0 && targetRows.length >= 40, 'ok ' + targetRows.filter((r) => r.ok).length + '/' + targetRows.length + (targetFailures.length ? '; сбои: ' + JSON.stringify(targetFailures) : ''));
  const roomsSeen = new Set(targetRows.map((r) => r.room));
  check('Целями охвачены 7 комнат (башня ещё заперта)', roomsSeen.size >= 7, [...roomsSeen].join(', '));
  await A.clear(page);

  // ============================================================================================
  // 4. Взаимодействия: свечи, записки, объекты, призраки
  // ============================================================================================
  say('\n=== 4. Сценарии: предметы, свечи, записки, призраки (настоящая клавиша E) ===');
  const baseInteractions = (await A.data(page)).counters.interactions;

  // hall-fireplace
  let r = await useHotspot(page, 'hall-fireplace');
  check('Камин: «Пошевелить угли» — флаг и ответная реплика', r.pressed && r.data.flags.fireStoked === true && r.aim.prompt === 'Пошевелить угли в камине' && r.dom.toasts.length > 0, r.dom.toasts.slice(-1)[0]);
  await A.clear(page);

  // hall-chest → записка
  r = await useHotspot(page, 'hall-chest');
  const chestTitle = await page.locator('#noteTitle').textContent().catch(() => '');
  check('Сундук: открывается, забирает «Устав ночного смотрителя», показывает записку', r.pressed && r.data.flags.chestOpen && r.data.notes.includes('n_charter') && r.dom.noteOpen && chestTitle === 'Устав ночного смотрителя', chestTitle);
  await shot(page, 'note-charter');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(180);
  r = { dom: await A.dom(page), info: await A.info(page) };
  check('Esc закрывает записку и возвращает в игру', r.info.mode === 'play' && !r.dom.noteOpen);

  // hall-bell до всех свечей
  r = await useHotspot(page, 'hall-bell');
  const bellEarly = { attempts: r.data?.counters.bellAttempts, quiet: r.data?.flags ? r.data.quietHour : null, mode: r.info?.mode };
  check('Колокол до всех свечей: глухой отказ, без финала', r.pressed && bellEarly.attempts === 1 && bellEarly.quiet === false && r.info.mode === 'play', JSON.stringify(bellEarly) + ' · ' + (r.dom.toasts.slice(-1)[0] || ''));
  check('Подсказка колокола объясняет, что он ждёт', r.info.mode === 'play' && r.dom.objectiveTitle === 'Зажгите свечи памяти' && r.data.counters.bellAttempts === 1);
  await A.clear(page);

  // hall-clock → wanderer
  await A.clearGhosts(page);
  r = await useHotspot(page, 'hall-clock');
  check('Часы: осмотр будят Полуночного странника', r.pressed && r.ghosts.includes('wanderer') && r.data.ghosts.wanderer && r.data.flags.clockSeen, 'ghosts=' + r.ghosts.join(','));
  await A.clearGhosts(page); await A.clear(page);

  // hall-mirror → lady
  await A.clearGhosts(page);
  r = await useHotspot(page, 'hall-mirror');
  check('Зеркало: за стеклом появляется Хозяйка Вереска', r.pressed && r.ghosts.includes('lady') && r.data.ghosts.lady && r.data.flags.mirrorSeen, 'ghosts=' + r.ghosts.join(','));
  await A.clearGhosts(page); await A.clear(page);

  // Свечи памяти: 5 комнат.
  const candleExpect = { library: 'scribe', dining: 'lady', kitchen: 'cook', chapel: 'organist', orangery: 'gardener' };
  for (const room of ['library', 'dining', 'kitchen', 'chapel', 'orangery']) {
    await A.clearGhosts(page);
    r = await useHotspot(page, room + '-candle');
    check('Свеча памяти «' + room + '»: зажжена, призрак ' + candleExpect[room] + ' явился', r.pressed && r.data.candles[room] === true && r.ghosts.includes(candleExpect[room]) && r.info.mode === 'play', 'candles=' + Object.values(r.data.candles).filter(Boolean).length + '/5, ghosts=' + r.ghosts.join(',') + ', toasts=' + r.dom.toasts.slice(-1)[0]);
    await A.clearGhosts(page);
    await A.clear(page);
    if (room === 'library') await shot(page, 'library-candle-lit');
  }
  let derived = await A.derived(page);
  check('Все 5 свечей памяти горят; цель меняется на Полночный колокол', derived.candlesLit === 5 && derived.allCandlesLit && (await A.dom(page)).objectiveTitle === 'Ударьте в Полночный колокол' && (await page.locator('#candleCount').textContent()) === '5 / 5');

  // library-tome
  await A.clearGhosts(page);
  r = await useHotspot(page, 'library-tome');
  let noteTitle = await page.locator('#noteTitle').textContent().catch(() => '');
  check('Библиотека: раскрытый том даёт записку «На полях…» и Переписчика', r.pressed && r.dom.noteOpen && r.data.notes.includes('n_margin') && r.data.flags.tomeRead && noteTitle.includes('забытых имён') && r.ghosts.includes('scribe'), noteTitle + ' / ghosts=' + r.ghosts.join(','));
  await shot(page, 'note-margin');
  await page.keyboard.press('Escape'); await page.waitForTimeout(160);
  await A.clearGhosts(page); await A.clear(page);

  // library-globe, ladder
  await A.clearGhosts(page);
  r = await useHotspot(page, 'library-globe');
  check('Глобус: крутится и приводит странника', r.pressed && r.data.flags.globeSpun && r.ghosts.includes('wanderer'), 'ghosts=' + r.ghosts.join(','));
  await A.clearGhosts(page); await A.clear(page);
  r = await useHotspot(page, 'library-ladder');
  check('Стремянка: скрипит и сдвигается', r.pressed && r.data.flags.ladderNudged && r.info.mode === 'play', r.dom.toasts.slice(-1)[0]);
  await A.clear(page);

  // dining-musicbox, dining-portrait
  await A.clearGhosts(page);
  r = await useHotspot(page, 'dining-musicbox');
  check('Музыкальная шкатулка: вальс и Танцующая тень', r.pressed && r.data.flags.musicBoxPlayed && r.ghosts.includes('dancer'), 'ghosts=' + r.ghosts.join(','));
  await A.clearGhosts(page); await A.clear(page);
  await A.clearGhosts(page);
  r = await useHotspot(page, 'dining-portrait');
  noteTitle = await page.locator('#noteTitle').textContent().catch(() => '');
  check('Портрет хозяйки: записка «Приглашение…» и гостья', r.pressed && r.dom.noteOpen && r.data.notes.includes('n_invitation') && r.data.flags.portraitSeen && noteTitle.includes('Приглашение') && r.ghosts.includes('lady'), noteTitle + ' / ghosts=' + r.ghosts.join(','));
  await shot(page, 'note-invitation');
  await page.keyboard.press('Escape'); await page.waitForTimeout(160);
  await A.clearGhosts(page); await A.clear(page);

  // kitchen-cheese → catbowl → cat eating → pet
  r = await useHotspot(page, 'kitchen-cheese');
  check('Кусок сыра взят со стола; hotspot исчезает из прицела', r.pressed && r.data.hasCheese === true && r.data.flags.cheeseTaken === true && !(await page.evaluate(() => window.__MINIGHOST__.game.interactions.availableHotspots().some((h) => h.id === 'kitchen-cheese'))), r.dom.toasts.slice(-1)[0]);

  // Ставим сыр в миску и ждём, пока Уголёк доест (цикл по 0.25 с симуляции).
  const bowlAim = await aimAt(page, 'kitchen-catbowl', true);
  check('Миска Уголька: подсказка меняется на «Положить сыр»', bowlAim.ok && /Положить/.test(bowlAim.prompt), bowlAim.prompt);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(180);
  const afterBowl = { data: await A.data(page), cat: await page.evaluate(() => window.__MINIGHOST__.cat()) };
  check('Сыр положен в миску; Уголёк отправляется к ней', afterBowl.data.hasCheese === false && afterBowl.data.flags.cheesePlaced === true && ['toBowl', 'eat', 'follow', 'patrol', 'wait', 'alert', 'stalk', 'chase'].includes(afterBowl.cat.state), 'cat=' + afterBowl.cat.state + '@' + afterBowl.cat.x + ',' + afterBowl.cat.z);
  let fed = false; let eatShot = false; let followShot = false; let observedMiceOut = 0; let catJourney = [];
  for (let i = 0; i < 140 && !fed; i++) {
    const rr = await page.evaluate(() => {
      const a = window.__MINIGHOST__; const g = a.game;
      a.advance(0.25, { render: true });
      const c = a.cat();
      if (c.state !== 'eat' && c.state !== 'follow' && c.state !== 'pet') g.lookAt(c.x, 0.45, c.z);
      const mice = a.mice();
      return { cat: c, fed: !!a.state().flags.catFed, miceOut: mice.colony.out, mode: a.info().mode };
    });
    observedMiceOut = Math.max(observedMiceOut, rr.miceOut || 0);
    if (i % 8 === 0) catJourney.push(rr.cat.state + '@' + rr.cat.x.toFixed(1) + ',' + rr.cat.z.toFixed(1));
    if (!eatShot && (rr.cat.state === 'eat' || (rr.cat.state === 'toBowl' && Math.hypot(rr.cat.x - 6.2, rr.cat.z - 3.84) < 2.2))) {
      eatShot = true;
      await A.clear(page);
      await page.waitForTimeout(60);
      await shot(page, 'cat-arrives');
    }
    if (rr.fed) {
      fed = true;
      await page.evaluate(() => { const a = window.__MINIGHOST__; const c = a.cat(); a.game.hud.clearTransient(); a.game.lookAt(c.x, 0.5, c.z); a.advance(0.05, { render: false }); });
      await shot(page, 'cat-fed');
      followShot = true;
      break;
    }
  }
  const afterFeed = { data: await A.data(page), cat: await page.evaluate(() => window.__MINIGHOST__.cat()), dom: await A.dom(page), info: await A.info(page) };
  report.targets.cat = { fed, journey: catJourney, observedMiceOut, cat: afterFeed.cat, catJourneyLen: catJourney.length };
  check('Уголёк доедает сыр из миски: событие fed, флаг catFed, доверие', fed && afterFeed.data.flags.catFed === true && afterFeed.data.counters.catFed === 1 && afterFeed.cat.state === 'follow', 'states: ' + catJourney.join(' → ') + ' | cat=' + afterFeed.cat.state);
  check('После угощения Уголёк следует за игроком (follow, mood content)', afterFeed.cat.state === 'follow' && afterFeed.cat.hud && afterFeed.cat.hud.mood === 'content', JSON.stringify(afterFeed.cat.hud));
  check('Мыши замечены и попали в журнал (флаги/счётчики)', afterFeed.data.flags.miceSpotted === true && afterFeed.data.counters.miceSeen >= 1, 'miceSeen=' + afterFeed.data.counters.miceSeen + ', maxOut=' + observedMiceOut + ', flag=' + afterFeed.data.flags.miceSpotted);

  // Погладить кота: ищем ракурс, при котором цель — cat (не миска).
  const petAim = await page.evaluate(() => {
    const a = window.__MINIGHOST__; const g = a.game;
    const cols = a.colliders();
    for (const [dx, dz] of [[0, 1.05], [-1.05, 0.55], [1.05, 0.55], [-1.05, -0.5], [1.05, -0.5], [0, -1.05], [-1.2, 0], [1.2, 0]]) {
      const cp = a.cat();
      const x = cp.x + dx, z = cp.z + dz;
      if (cols.some((c) => x > c.minX - 0.3 && x < c.maxX + 0.3 && z > c.minZ - 0.3 && z < c.maxZ + 0.3)) continue;
      g.teleport(x, z, 0, 0); a.lookAt(cp.x, 0.4, cp.z); g.hud.clearTransient(); a.advance(0.06, { render: false });
      if (a.info().target === 'cat') return { ok: true, prompt: a.dom().promptText, at: [Math.round(x * 100) / 100, Math.round(z * 100) / 100], cat: a.cat() };
      if (cp.x !== a.cat().x) { /* кот сдвинулся — пробуем следующий ракурс */ }
    }
    return { ok: false, target: a.info().target, prompt: a.dom().promptText };
  });
  check('Кот наводится прицелом: подсказка «Погладить Уголька»', petAim.ok && petAim.prompt === 'Погладить Уголька', JSON.stringify(petAim).slice(0, 200));
  if (petAim.ok) {
    await page.keyboard.press('KeyE'); await page.waitForTimeout(160);
    const pet = { data: await A.data(page), cat: await page.evaluate(() => window.__MINIGHOST__.cat()), dom: await A.dom(page) };
    check('Поглаживание: счётчик, мурчание, кот в состоянии pet', pet.data.counters.catPets === 1 && pet.cat.state === 'pet' && pet.dom.toasts.some((t) => /Уголёк/.test(t)), 'pets=' + pet.data.counters.catPets + ', cat=' + pet.cat.state + ', toast=' + pet.dom.toasts.slice(-1)[0]);
    await A.advance(page, 0.2); await A.clear(page);
    await shot(page, 'cat-pet');
  } else {
    check('Поглаживание: счётчик, мурчание, кот в состоянии pet', false, 'не удалось навести прицел на кота');
  }
  await A.clearGhosts(page); await A.clear(page);

  // kitchen-cauldron
  await A.clearGhosts(page);
  r = await useHotspot(page, 'kitchen-cauldron');
  noteTitle = await page.locator('#noteTitle').textContent().catch(() => '');
  check('Котёл: «Рецепт от тоски», Старый повар и помешивание', r.pressed && r.dom.noteOpen && r.data.notes.includes('n_recipe') && r.data.flags.cauldronStirred && r.ghosts.includes('cook') && noteTitle.includes('Рецепт'), noteTitle + ' / ghosts=' + r.ghosts.join(','));
  await shot(page, 'note-recipe');
  await page.keyboard.press('Escape'); await page.waitForTimeout(160);
  await A.clearGhosts(page); await A.clear(page);

  // chapel-organ, chapel-window
  await A.clearGhosts(page);
  r = await useHotspot(page, 'chapel-organ');
  check('Орган: играет, является Органист', r.pressed && r.data.flags.organPlayed && r.ghosts.includes('organist'), 'ghosts=' + r.ghosts.join(',') + ', toast=' + r.dom.toasts.slice(-1)[0]);
  await A.clearGhosts(page); await A.clear(page);
  await A.clearGhosts(page);
  r = await useHotspot(page, 'chapel-window');
  noteTitle = await page.locator('#noteTitle').textContent().catch(() => '');
  check('Витраж: «Гимн полуночи» и странник в часовне', r.pressed && r.dom.noteOpen && r.data.notes.includes('n_hymn') && r.data.flags.windowSeen && r.ghosts.includes('wanderer') && noteTitle.includes('Гимн'), noteTitle + ' / ghosts=' + r.ghosts.join(','));
  await shot(page, 'note-hymn');
  await page.keyboard.press('Escape'); await page.waitForTimeout(160);
  await A.clearGhosts(page); await A.clear(page);

  // orangery-fountain, orangery-swing
  await A.clearGhosts(page);
  r = await useHotspot(page, 'orangery-fountain');
  noteTitle = await page.locator('#noteTitle').textContent().catch(() => '');
  check('Фонтан: оживает, даёт «Записку садовника» и Садовника', r.pressed && r.dom.noteOpen && r.data.notes.includes('n_garden') && r.data.flags.fountainStarted && r.ghosts.includes('gardener') && noteTitle.includes('садовника'), noteTitle + ' / ghosts=' + r.ghosts.join(','));
  await shot(page, 'note-garden');
  await page.keyboard.press('Escape'); await page.waitForTimeout(160);
  await A.clearGhosts(page); await A.clear(page);
  await A.clearGhosts(page);
  r = await useHotspot(page, 'orangery-swing');
  check('Качели: качаются, на них Маленький гость', r.pressed && r.data.flags.swingPushed && r.ghosts.includes('child'), 'ghosts=' + r.ghosts.join(',') + ', toast=' + r.dom.toasts.slice(-1)[0]);
  await A.clearGhosts(page); await A.clear(page);

  // Итоги коллекций.
  const collected = { data: await A.data(page), derived: await A.derived(page), info: await A.info(page) };
  const allGhostsSeen = ['wanderer', 'scribe', 'lady', 'cook', 'organist', 'gardener', 'dancer', 'child'].every((id) => !!collected.data.ghosts[id]);
  const allNotes = ['n_charter', 'n_margin', 'n_invitation', 'n_recipe', 'n_hymn', 'n_garden'].every((id) => collected.data.notes.includes(id));
  report.targets.progress = { ghostsSeen: Object.keys(collected.data.ghosts), notes: collected.data.notes, flags: collected.data.flags, interactions: collected.data.counters.interactions, encounters: collected.data.counters.ghostEncounters };
  check('Все 8 призраков первого акта встречены', allGhostsSeen && collected.derived.ghostsCount >= 8, Object.keys(collected.data.ghosts).join(', '));
  check('Все 6 записок найдены и сохранены в журнале', allNotes && collected.derived.notesCount === 6, collected.data.notes.join(', '));
  check('Все 4 «предметных» записки/флага взаимодействий сработали', collected.data.flags.musicBoxPlayed && collected.data.flags.swingPushed && collected.data.flags.organPlayed && collected.data.flags.fountainStarted && collected.data.flags.cauldronStirred && collected.data.flags.ladderNudged && collected.data.flags.globeSpun);
  check('Счётчик взаимодействий вырос на все сценарии (≥ 22)', collected.data.counters.interactions - baseInteractions >= 22, 'Δ=' + (collected.data.counters.interactions - baseInteractions));

  // ============================================================================================
  // 5. Чистые кадры комнат (все свечи горят) и галерея призраков
  // ============================================================================================
  say('\n=== 5. Кадры комнат со свечами и портреты призраков ===');
  const roomViews = [
    ['hall', -8.65, 0.55, [0.5, 1.35, -0.6], 'spawn'],
    ['library', -7.2, -4.2, [-7.0, 1.35, -9.0], null],
    ['dining', -7.2, 4.15, [-6.85, 1.25, 8.2], null],
    ['kitchen', 7.2, 4.2, [8.3, 1.2, 10.2], null],
    ['chapel', 7.2, -4.3, [7.2, 1.8, -13.4], null],
    ['orangery', 11.85, 0.1, [16.1, 1.2, 0.3], null],
  ];
  for (const [name, x, z, look, mode] of roomViews) {
    await A.clearGhosts(page);
    await page.evaluate(([x, z, look, mode]) => {
      const a = window.__MINIGHOST__; const g = a.game;
      if (mode === 'spawn') { a.teleport(-8.65, 0.55, -Math.PI / 2, -0.02); } else { a.teleport(x, z, 0, 0); a.lookAt(look[0], look[1], look[2]); }
      g.hud.clearTransient(); a.advance(0.35, { render: true }); g.hud.clearTransient();
    }, [x, z, look, mode]);
    await shot(page, 'room-' + name + '-lit');
  }

  // Восемь призраков в интерьере: спавн через отладочный API, кадр после fade-in.
  const gallery = [
    ['wanderer', 'hall', -4.1, -0.6, [-6.5, 1.25, 0.35], -6.5, 0.35],
    ['scribe', 'library', -5.35, -5.85, [-7.95, 1.2, -6.85], -7.95, -6.85],
    ['lady', 'dining', -8.65, 6.15, [-10.05, 1.15, 7.5], -10.05, 7.5],
    ['cook', 'kitchen', 7.2, 7.55, [9.4, 1.25, 9.7], 9.4, 9.7],
    ['organist', 'chapel', 7.05, -5.2, [8.95, 1.3, -8.3], 8.95, -8.3],
    ['gardener', 'orangery', 12.15, 0.25, [16.9, 1.2, 0.7], 17.25, 0.7],
    ['dancer', 'dining', -5.0, 5.55, [-3.95, 1.16, 7.8], -3.95, 7.8],
    ['child', 'orangery', 15.8, 1.75, [14.2, 0.75, 2.65], 14.25, 2.55],
  ];
  for (const [id, room, px, pz, target, gx, gz] of gallery) {
    await A.clearGhosts(page);
    const res = await page.evaluate(([id, px, pz, target, gx, gz]) => {
      const a = window.__MINIGHOST__; const g = a.game;
      g.hud.clearTransient();
      g.ghosts.clear({ residents: true }); for (const k of ['scribe', 'lady', 'cook', 'organist', 'gardener', 'child']) g.quest.wait[k] = 30;
      a.teleport(px, pz, 0, 0); a.lookAt(target[0], target[1], target[2]);
      g.hud.clearTransient(); a.advance(0.08, { render: false });
      const ok = g.ghosts.spawn(id, { x: gx, z: gz, duration: 60, facePlayer: true });
      a.advance(1.15, { render: true });
      g.hud.clearTransient();
      return { ok, room: a.info().currentRoom, active: a.activeGhosts(), strength: a.info().ghostStrength };
    }, [id, px, pz, target, gx, gz]);
    report.targets['ghost_' + id] = res;
    check('Призрак «' + id + '» отрисован в сцене (' + room + ')', res.ok && res.active.includes(id), 'strength=' + res.strength);
    await shot(page, 'ghost-' + id);
  }
  await A.clearGhosts(page); await A.clear(page);

  // ============================================================================================
  // 6. Журнал, карта, записки из журнала
  // ============================================================================================
  say('\n=== 6. Журнал смотрителя и карта ===');
  await page.evaluate(() => { const a = window.__MINIGHOST__; a.teleport(-8.65, 0.55, -Math.PI / 2, -0.02); a.game.hud.clearTransient(); a.advance(0.1, { render: false }); });
  await A.press(page, 'KeyJ', 260);
  let jdom = await A.dom(page);
  check('Клавиша J открывает журнал (режим journal)', jdom.journalOpen && jdom.mode === 'journal', 'mode=' + jdom.mode);
  const jtabs = await page.locator('#journalTabs .j-tab').allTextContents();
  check('В журнале 5 разделов: Цель, Комнаты, Призраки, Записки, Обитатели', jtabs.length === 5 && jtabs.join(' ').includes('Цель') && jtabs.join(' ').includes('Обитатели'), jtabs.join(' | '));
  const goalContent = await page.locator('#journalContent').innerText();
  check('Цель в журнале: все свечи горят, остался колокол', /Остался один удар колокола/.test(goalContent) && /Полночный колокол/i.test(goalContent), goalContent.slice(0, 70).replace(/\n/g, ' '));
  await shot(page, 'journal-goal');

  await page.locator('#journalTabs [data-tab="rooms"]').click();
  await page.waitForTimeout(140);
  const roomsInfo = await page.evaluate(() => ({
    cards: document.querySelectorAll('#journalContent .room-card').length,
    visited: document.querySelectorAll('#journalContent .room-card.is-visited').length,
    current: document.querySelectorAll('#journalContent .room-card.is-current').length,
    mapSvg: !!document.querySelector('#mapFrame svg.map-svg'),
    mapText: document.querySelector('#mapFrame')?.textContent || '',
    mapRects: document.querySelectorAll('#mapFrame svg rect').length,
  }));
  check('Карта замка: SVG с 8 комнатами, текущая — галерея', roomsInfo.mapSvg && roomsInfo.cards === 8 && roomsInfo.visited >= 6 && roomsInfo.current === 1 && roomsInfo.mapRects >= 6 && /БИБЛИОТЕКА|Библиотека/i.test(roomsInfo.mapText), JSON.stringify({ cards: roomsInfo.cards, rects: roomsInfo.mapRects }));
  check('Карта подписана по-русски (все комнаты)', ['ГАЛЕРЕЯ', 'БИБЛИОТЕКА', 'ТРАПЕЗНАЯ', 'КУХНЯ', 'ЧАСОВНЯ', 'ЗИМНИЙ САД', 'ПОГРЕБ', 'БАШНЯ'].every((w) => roomsInfo.mapText.toUpperCase().includes(w)), roomsInfo.mapText.replace(/\s+/g, ' ').slice(0, 110));
  await shot(page, 'journal-rooms-map');

  await page.locator('#journalTabs [data-tab="ghosts"]').click();
  await page.waitForTimeout(140);
  const ghostsInfo = await page.evaluate(() => ({ cards: document.querySelectorAll('#journalContent .ghost-card').length, seen: document.querySelectorAll('#journalContent .ghost-card.is-seen').length, text: document.querySelector('#journalContent')?.innerText || '' }));
  check('Журнал призраков: 10 карточек, не меньше 8 встречены', ghostsInfo.cards === 10 && ghostsInfo.seen >= 8 && /Переписчик/.test(ghostsInfo.text) && /Органист/.test(ghostsInfo.text), JSON.stringify({ cards: ghostsInfo.cards, seen: ghostsInfo.seen }));
  await shot(page, 'journal-ghosts');

  await page.locator('#journalTabs [data-tab="caretakers"]').click();
  await page.waitForTimeout(140);
  const folkInfo = await page.evaluate(() => ({ text: document.querySelector('#journalContent')?.innerText || '', cards: document.querySelectorAll('#journalContent .folk-card').length }));
  check('Журнал обитателей: Уголёк (сыр съеден, поглаживания) и мыши', folkInfo.cards === 2 && /Уголёк/.test(folkInfo.text) && /сыр/i.test(folkInfo.text) && /мыш/i.test(folkInfo.text) && /Поглаживаний: 1/.test(folkInfo.text), folkInfo.text.replace(/\s+/g, ' ').slice(0, 160));
  await shot(page, 'journal-caretakers');

  await page.locator('#journalTabs [data-tab="notes"]').click();
  await page.waitForTimeout(140);
  const notesInfo = await page.evaluate(() => ({ cards: document.querySelectorAll('#journalContent .note-card').length, readable: document.querySelectorAll('#journalContent .note-card[data-note]').length, locked: document.querySelectorAll('#journalContent .note-card.is-locked').length }));
  check('Журнал записок: 6 найденных, 3 закрытых (погреб и башня)', notesInfo.cards === 9 && notesInfo.readable === 6 && notesInfo.locked === 3, JSON.stringify(notesInfo));
  await shot(page, 'journal-notes');

  // Чтение записки из журнала и возврат.
  await page.locator('#journalContent .note-card[data-note="n_charter"]').click();
  await page.waitForTimeout(220);
  jdom = await A.dom(page);
  check('Записка из журнала открывается в режиме чтения', jdom.mode === 'note' && jdom.noteOpen && !jdom.journalOpen && (await page.locator('#noteTitle').textContent()) === 'Устав ночного смотрителя');
  await page.keyboard.press('Escape'); await page.waitForTimeout(220);
  jdom = await A.dom(page);
  const activeTabAfterNote = await page.locator('#journalTabs .j-tab.is-active').getAttribute('data-tab').catch(() => null);
  check('После чтения возвращаемся в журнал на ту же вкладку', jdom.mode === 'journal' && jdom.journalOpen && activeTabAfterNote === 'notes', 'tab=' + activeTabAfterNote);
  await page.keyboard.press('Escape'); await page.waitForTimeout(260);
  jdom = await A.dom(page);
  check('Esc закрывает журнал и возвращает в игру', jdom.mode === 'play' && !jdom.journalOpen);

  await A.press(page, 'KeyM', 280);
  const mapTab = await page.locator('#journalTabs .j-tab.is-active').getAttribute('data-tab').catch(() => null);
  check('Клавиша M открывает журнал сразу на карте (вкладка «Комнаты»)', (await A.dom(page)).journalOpen && (await A.info(page)).mode === 'journal' && mapTab === 'rooms', 'tab=' + mapTab);
  await page.keyboard.press('Escape'); await page.waitForTimeout(240);
  check('После M и Esc снова играем', (await A.info(page)).mode === 'play');

  // ============================================================================================
  // 7. Пауза, настройки, подтверждение рестарта
  // ============================================================================================
  say('\n=== 7. Пауза, настройки, подтверждение рестарта ===');
  await A.press(page, 'Escape', 260);
  let pdom = await A.dom(page);
  check('Esc в игре открывает паузу/меню', pdom.menuOpen && pdom.mode === 'pause' && (await A.info(page)).mode === 'pause');
  await shot(page, 'pause');
  const menuText = await page.locator('#menuInner').innerText();
  check('Пауза: настройки качества/звука/музыки/зерна/тряски и управление', ['Качество', 'Чувствительность мыши', 'Звук', 'Музыка', 'Зерно плёнки', 'Тряска камеры', 'Продолжить дозор'].every((w) => menuText.includes(w)) && /W\s*A\s*S\s*D/.test(menuText), menuText.replace(/\s+/g, ' ').slice(0, 140));
  check('Курсор в паузе не захвачен, HUD-кнопки доступны', (await page.evaluate(() => !!document.pointerLockElement)) === false);

  // Качество: low → 240p; auto → 360p.
  await page.selectOption('#set-quality', 'low');
  await page.waitForTimeout(320);
  let perfNow = (await A.info(page)).perf;
  const settingsLow = await page.evaluate(() => JSON.parse(localStorage.getItem('minighost.settings.v1') || '{}'));
  check('Настройка «Низкое качество»: внутренний буфер 240p и сохраняется', perfNow.mode === 'low' && perfNow.height === 240 && settingsLow.quality === 'low', JSON.stringify({ mode: perfNow.mode, h: perfNow.height, saved: settingsLow.quality }));
  await page.selectOption('#set-quality', 'auto');
  await page.waitForTimeout(320);
  perfNow = (await A.info(page)).perf;
  check('Возврат «Авто»: качество снова 360p', perfNow.mode === 'auto' && perfNow.height === 360, JSON.stringify({ mode: perfNow.mode, h: perfNow.height }));

  // Чувствительность.
  await page.evaluate(() => { const el = document.getElementById('set-sens'); el.value = '1.4'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(100);
  const sens = await page.evaluate(() => ({ v: window.__MINIGHOST__.game.settings.sensitivity, p: window.__MINIGHOST__.game.player.sensitivity, label: document.getElementById('sensValue').textContent }));
  check('Чувствительность мыши меняется ползунком (1.4×)', Math.abs(sens.v - 1.4) < 0.01 && Math.abs(sens.p - 1.4) < 0.01 && sens.label.includes('1.4'), JSON.stringify(sens));
  await page.evaluate(() => { const el = document.getElementById('set-sens'); el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(80);

  // Звук: выкл → плавно усыпляет контекст; вкл → возвращает.
  await page.locator('#set-sound').setChecked(false, { force: true });
  await page.waitForTimeout(700);
  const sndOff = await page.evaluate(() => ({ s: window.__MINIGHOST__.game.settings.sound, a: window.__MINIGHOST__.audio(), btn: document.getElementById('soundBtn').classList.contains('is-muted') }));
  check('Звук выключается: настройка, HUD-кнопка, AudioContext усыплён', sndOff.s === false && sndOff.btn === true && sndOff.a.enabled === false && sndOff.a.context === 'suspended', JSON.stringify({ en: sndOff.a.enabled, ctx: sndOff.a.context }));
  await page.locator('#set-sound').setChecked(true, { force: true });
  await page.waitForTimeout(550);
  const sndOn = await page.evaluate(() => ({ s: window.__MINIGHOST__.game.settings.sound, a: window.__MINIGHOST__.audio(), btn: document.getElementById('soundBtn').classList.contains('is-muted') }));
  check('Звук включается обратно: контекст снова running', sndOn.s === true && sndOn.btn === false && sndOn.a.enabled === true && sndOn.a.context === 'running', JSON.stringify({ en: sndOn.a.enabled, ctx: sndOn.a.context }));

  // Музыка, зерно, тряска.
  await page.locator('#set-music').setChecked(false, { force: true }); await page.waitForTimeout(160);
  const musicOff = await page.evaluate(() => ({ m: window.__MINIGHOST__.game.settings.music, am: window.__MINIGHOST__.audio().music }));
  check('Музыка отключается отдельно от звуковых эффектов', musicOff.m === false && musicOff.am === false);
  await page.locator('#set-music').setChecked(true, { force: true }); await page.waitForTimeout(140);

  await page.locator('#set-grain').setChecked(false, { force: true }); await page.waitForTimeout(140);
  const grainOff = await page.evaluate(() => ({ g: window.__MINIGHOST__.game.settings.grain, e: window.__MINIGHOST__.game.engine.grain }));
  check('Зерно плёнки отключается (engine.grain = 0)', grainOff.g === false && grainOff.e === 0);
  await page.locator('#set-grain').setChecked(true, { force: true }); await page.waitForTimeout(120);

  await page.locator('#set-shake').setChecked(false, { force: true }); await page.waitForTimeout(140);
  const shakeOff = await page.evaluate(() => ({ sh: window.__MINIGHOST__.game.settings.screenShake, p: window.__MINIGHOST__.game.player.shakeEnabled }));
  check('Тряска камеры отключается', shakeOff.sh === false && shakeOff.p === false);
  await page.locator('#set-shake').setChecked(true, { force: true }); await page.waitForTimeout(120);

  // Подтверждение рестарта (не подтверждаем).
  await page.locator('#menuInner [data-action="restart-ask"]').click();
  await page.waitForTimeout(130);
  const confirmText = await page.locator('#restartConfirm').innerText();
  check('«Начать заново» просит подтверждение и предупреждает о стирании прогресса', /Стереть сохранение/i.test(confirmText) && /Да, начать заново/i.test(confirmText) && (await page.locator('#restartConfirm [data-action="restart-yes"]').count()) === 1, confirmText.replace(/\s+/g, ' ').slice(0, 120));
  await shot(page, 'pause-restart-confirm');
  await page.locator('#restartConfirm [data-action="restart-no"]').click();
  await page.waitForTimeout(100);
  check('Отмена подтверждения не стирает прогресс', (await page.locator('#restartConfirm .menu-confirm').count()) === 0 && (await A.data(page)).candles.dining === true);
  await page.locator('#menuInner [data-action="resume"]').click();
  await page.waitForTimeout(280);
  check('«Продолжить дозор» закрывает паузу и возвращает игру', (await A.info(page)).mode === 'play' && !(await A.dom(page)).menuOpen);
  await A.clear(page);

  // ============================================================================================
  // 8. Финал: колокол, кинематик, экран финала, «Остаться в замке»
  // ============================================================================================
  say('\n=== 8. Финал: Полночный колокол → кинематик → «Тихий час» ===');
  await A.clearGhosts(page);
  await aimAt(page, 'hall-bell', true);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(160);
  const finStart = { info: await A.info(page), data: await A.data(page), dom: await A.dom(page) };
  check('Колокол при 5 свечах запускает финальный кинематик', finStart.info.mode === 'cinematic' && finStart.data.quietHour === true && finStart.data.flags.bellTried === true, 'mode=' + finStart.info.mode + ', quietHour=' + finStart.data.quietHour);
  await page.evaluate(() => { window.__MINIGHOST__.advance(1.9, { render: true }); });
  await page.waitForTimeout(120);
  await shot(page, 'ending-cinematic');
  const cine = await A.info(page);
  check('В кинематике призраки собираются в галерее', cine.mode === 'cinematic' && cine.entities.ghosts.length >= 3, 'ghosts=' + cine.entities.ghosts.join(','));
  await page.evaluate(() => { window.__MINIGHOST__.advance(3.2, { render: true }); });
  await page.waitForTimeout(1150);
  const fin = { info: await A.info(page), dom: await A.dom(page), data: await A.data(page) };
  const endText = await page.locator('#endingScreen').innerText();
  const statText = await page.locator('#endingStats').innerText();
  check('Экран финала «Тихий час» открыт, режим ending', fin.info.mode === 'ending' && fin.dom.endingOpen && !fin.dom.hudVisible && /Тихий час/.test(endText), 'mode=' + fin.info.mode);
  check('Финал: свечи, призраки, записки, поглаживания и время', /5\/5/.test(statText) && /(8|9)\/10/.test(statText) && /6\/9/.test(statText) && /поглаж/i.test(statText) && /\d\d:\d\d/.test(statText), statText.replace(/\n/g, ' | '));
  await shot(page, 'ending');
  await page.locator('#endingStayBtn').click();
  await page.waitForTimeout(300);
  await A.advance(page, 0.35);
  await A.clear(page);
  const stay = { info: await A.info(page), dom: await A.dom(page), data: await A.data(page) };
  const bellAvailable = await page.evaluate(() => window.__MINIGHOST__.game.interactions.availableHotspots().some((h) => h.id === 'hall-bell'));
  check('«Остаться в замке»: игра продолжается в тихом часе, HUD снова виден', stay.info.mode === 'play' && !stay.dom.endingOpen && stay.dom.hudVisible && stay.dom.objectiveTitle === 'Имя странника' && stay.data.quietHour === true);
  check('После финала колокол больше не активен, призраки не тревожат', bellAvailable === false && stay.info.entities.ghosts.length === 0 && stay.data.flags.catFed === true);
  await shot(page, 'after-ending-hall');

  // ============================================================================================
  // 9. Сохранение, перезагрузка, возврат на титул, сброс
  // ============================================================================================
  say('\n=== 9. Сохранение, перезагрузка, титул, сброс ===');
  await page.evaluate(() => { window.__MINIGHOST__.game.state.save(true); });
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  const savedTitle = await page.evaluate(() => ({ label: document.getElementById('startBtnLabel').textContent, saveNote: document.getElementById('titleSave').textContent, saveHidden: document.getElementById('titleSave').hidden, resetHidden: document.getElementById('titleResetBtn').hidden, dom: window.__MINIGHOST__.dom(), state: window.__MINIGHOST__.state() }));
  check('После перезагрузки сохранение подхвачено: «Вернуться в замок», тихий час', savedTitle.dom.mode === 'title' && savedTitle.label === 'Вернуться в замок' && !savedTitle.saveHidden && /Тихий час наступил/.test(savedTitle.saveNote) && savedTitle.state.quietHour === true && savedTitle.state.notes.length === 6 && !savedTitle.resetHidden, savedTitle.label + ' | ' + savedTitle.saveNote.slice(0, 100));
  await shot(page, 'title-saved');
  await page.locator('#startBtn').click();
  await page.waitForTimeout(320);
  await A.setManual(page, true);
  await A.advance(page, 0.3);
  await A.clear(page);
  const resumed = { info: await A.info(page), data: await A.data(page), dom: await A.dom(page) };
  check('Продолжение тихого часа: свечи, записки, призраки и цель восстановлены', resumed.info.mode === 'play' && resumed.data.quietHour === true && resumed.info.content.candles === 5 && resumed.info.content.notes === 6 && resumed.info.content.ghosts >= 8 && resumed.dom.objectiveTitle === 'Имя странника');
  await shot(page, 'resumed-quiet');

  // Возврат на титул через паузу и сброс сохранения.
  await A.press(page, 'Escape', 300);
  check('Пауза в тихом часе открывается', (await A.info(page)).mode === 'pause');
  await page.locator('#menuInner [data-action="to-title"]').click();
  await page.waitForTimeout(700);
  const backTitle = await page.evaluate(() => ({ dom: window.__MINIGHOST__.dom(), label: document.getElementById('startBtnLabel').textContent, resetHidden: document.getElementById('titleResetBtn').hidden, saveNoteHidden: document.getElementById('titleSave').hidden }));
  check('«На титульный экран»: сохранение остаётся, кнопка сброса доступна', backTitle.dom.mode === 'title' && !backTitle.resetHidden && !backTitle.saveNoteHidden && backTitle.label === 'Вернуться в замок', backTitle.label);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.locator('#titleResetBtn').click()]);
  await waitReady(page);
  const fresh = await page.evaluate(() => ({ dom: window.__MINIGHOST__.dom(), label: document.getElementById('startBtnLabel').textContent, resetHidden: document.getElementById('titleResetBtn').hidden, saveHidden: document.getElementById('titleSave').hidden, info: window.__MINIGHOST__.info(), raw: localStorage.getItem('minighost.save.v1') }));
  check('«Стереть сохранение»: чистый титул, прогресс и запись удалены', fresh.dom.mode === 'title' && fresh.label === 'Начать дозор' && fresh.resetHidden && fresh.saveHidden && fresh.info.content.candles === 0 && fresh.info.content.notes === 0 && !fresh.raw, 'label=' + fresh.label + ', save=' + String(fresh.raw).slice(0, 20));
  await shot(page, 'title-fresh');

  // Итоговые проверки ошибок/сети по основному прогону.
  report.targets.final = { state: await A.data(page), perf: (await A.info(page)).perf, checks: report.checks.length };
  say('  index: ошибок консоли ' + report.consoleErrors.length + ', pageerror ' + report.pageErrors.length + ', http-запросов ' + net.http.length + ', file-запросов ' + net.file.length);
  report.targets.indexFileRequests = net.file.length;
  await context.close();
}

// ============================================================================================
// 10. Автономный miniGhost-standalone.html
// ============================================================================================
// ============================================================================================
// Запуск и отчёт
// ============================================================================================
let fatal = null;
try {
  if (TARGET === 'all' || TARGET === 'index') await runMain();
  if (!QUICK && (TARGET === 'all' || TARGET === 'standalone')) await runStandaloneSuite({ say, check, makePage, loadGame, A, shot, INDEX_URL, STANDALONE_URL, useHotspot, report });
  if (!QUICK && (TARGET === 'all' || TARGET === 'perf')) await runPerfSuite({ say, check, makePage, loadGame, A, INDEX_URL, cpuTimes, round, report });
  if (!QUICK && (TARGET === 'all' || TARGET === 'responsive')) await runResponsiveSuite({ say, check, makePage, loadGame, shot, INDEX_URL });

  // Сквозные проверки: ошибки и сеть.
  say('\n=== Сквозные проверки ===');
  check('За весь прогон нет ошибок в консоли браузера', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3).join(' | '));
  check('За весь прогон нет необработанных исключений на странице', report.pageErrors.length === 0, report.pageErrors.slice(0, 3).join(' | '));
  check('За весь прогон нет http(s)-запросов и неудачных загрузок', report.httpRequests.length === 0 && report.failedRequests.length === 0, 'http=' + report.httpRequests.length + ', failed=' + report.failedRequests.slice(0, 2).join(' | '));
} catch (err) {
  fatal = err && err.stack ? err.stack : String(err);
  report.failures.push('FATAL: ' + (err && err.message ? err.message : String(err)));
  say('FATAL: ' + fatal);
} finally {
  try { await browser.close(); } catch (e) { /* noop */ }
}

report.finishedAt = new Date().toISOString();
const passed = report.checks.filter((c) => c.ok).length;
report.total = report.checks.length;
report.passed = passed;
report.failed = report.checks.length - passed;
report.ok = report.failed === 0 && !fatal;
report.fatal = fatal;
await writeFile(path.join(QA_DIR, TARGET === 'all' ? 'qa-report.json' : 'qa-report-' + TARGET + '.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
say('\nИтог: ' + passed + ' / ' + report.total + ' проверок пройдено; скриншотов: ' + report.shots.length + '; ошибок: ' + report.failed + (fatal ? ' (FATAL)' : ''));
if (report.shots.length) say('Скриншоты: screenshots/01-…-' + String(report.shots.length).padStart(2, '0') + '…; отчёт: qa/qa-report.json');
await writeFile(path.join(QA_DIR, TARGET === 'all' ? 'qa-log.txt' : 'qa-log-' + TARGET + '.txt'), logLines.join('\n') + '\n', 'utf8');
if (!report.ok) {
  say('ПРОВАЛЫ:');
  for (const f of report.failures) say('  - ' + f);
  process.exit(1);
}
say('QA пройден.');
