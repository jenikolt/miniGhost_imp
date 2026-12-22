// Проверка PWA на «телефоне»: установка, работа без сети, сенсорное управление, вёрстка.
// Запуск: npm run pwa && node qa/pwa-test.mjs      (SHOTS=папка — сохранить снимки)
// Другой адрес: URL=https://…/ node qa/pwa-test.mjs
import { chromium } from 'playwright-core';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const BASE = '/miniGhost_imp/'; // как на GitHub Pages: не корень домена
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(SITE, p.startsWith(BASE) ? p.slice(BASE.length) || 'index.html' : '\0');
  if (file.includes('\0') || !file.startsWith(SITE) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
let URL_ = process.env.URL;
if (!URL_) { await new Promise((r) => server.listen(0, '127.0.0.1', r)); URL_ = `http://127.0.0.1:${server.address().port}${BASE}`; }

const shots = process.env.SHOTS || '';
if (shots) fs.mkdirSync(shots, { recursive: true });
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra === undefined ? '' : ' — ' + JSON.stringify(extra))); };
const exe = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] });
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, locale: 'ru-RU' });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
const ready = () => p.waitForFunction(() => window.__MINIGHOST__ && (window.__MINIGHOST__.ready() || window.__MINIGHOST__.error()), null, { timeout: 90000 });
const shot = async (n) => { if (shots) { await p.waitForTimeout(250); await p.screenshot({ path: `${shots}/${n}.png` }); } };
const pos = () => p.evaluate(() => { const g = window.__MINIGHOST_GAME__; return { x: g.player.x, z: g.player.z, yaw: g.player.yaw, speed: g.player.speed, mode: g.mode, sprint: g.player.sprinting }; });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

try {
  await p.goto(URL_);
  await ready();
  await p.waitForTimeout(900);
  check('Игра загрузилась', await p.evaluate(() => window.__MINIGHOST__.ready()));
  check('Сенсорный режим и подсказка iOS', await p.evaluate(() => document.body.classList.contains('is-touch') && !document.getElementById('installHint').hidden));
  const cdp = await ctx.newCDPSession(p);
  const man = await cdp.send('Page.getAppManifest');
  check('Манифест без ошибок', man.url.endsWith('.webmanifest') && man.errors.length === 0, man.errors);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  check('Приложение можно установить', inst.installabilityErrors.every((e) => e.errorId === 'in-incognito'), inst.installabilityErrors);
  const icon = await p.evaluate(async () => { const i = new Image(); i.src = document.querySelector('link[rel="apple-touch-icon"]').href; await i.decode(); return i.naturalWidth; });
  check('Иконка для iOS 180×180', icon === 180);
  await p.waitForFunction(() => navigator.serviceWorker.ready.then((r) => r.active && r.active.state === 'activated'), null, { timeout: 90000 });
  const cached = await p.evaluate(async () => { const k = await caches.keys(); return { k, n: (await (await caches.open(k[0])).keys()).length }; });
  check('Service worker закэшировал игру', cached.k.length === 1 && cached.n >= 20, cached);
  await shot('title-landscape');

  await ctx.setOffline(true);
  if (!process.env.URL) await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  await p.reload();
  await ready();
  await p.waitForTimeout(900);
  check('Без сети: игра, звуки и модели на месте', await p.evaluate(() => window.__MINIGHOST__.ready() && Object.keys(window.__MG_AUDIO__).length > 100 && window.__MINIGHOST__.info().heroErrors.length === 0));

  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  await p.locator('#startBtn').tap();
  await p.waitForTimeout(1200);
  const a = await pos();
  check('Старт касанием', a.mode === 'play', a);
  await shot('play-landscape');
  check('Звук включился', await p.evaluate(() => window.__MINIGHOST__.audio().ready));

  const travel = async (dy) => {
    await p.evaluate(() => window.__MINIGHOST__.teleport(-8, 0.8, -Math.PI / 2, 0));
    const from = await pos();
    await touch('touchStart', [[1, 160, 280]]);
    await touch('touchMove', [[1, 160, 280 - dy]]);
    await p.waitForTimeout(700);
    const mid = await pos();
    return { d: dist(from, mid), mid };
  };
  const slow = await travel(24);
  await touch('touchEnd', []);
  const walk = await travel(54);
  await shot('stick');
  // Второй палец одновременно поворачивает взгляд.
  await touch('touchStart', [[1, 160, 226], [2, 600, 200]]);
  await touch('touchMove', [[1, 160, 226], [2, 500, 200]]);
  await p.waitForTimeout(150);
  const turned = await pos();
  await touch('touchEnd', []);
  await p.waitForTimeout(500);
  const stop1 = await pos(); await p.waitForTimeout(200); const stop2 = await pos();
  const run = await travel(110);
  await touch('touchEnd', []);
  check('Джойстик: медленно < шаг < бег', slow.d > 0.1 && slow.d < walk.d * 0.8 && walk.d < run.d * 0.9 && run.mid.sprint, { slow: slow.d, walk: walk.d, run: run.d });
  check('Обзор вторым пальцем на ходу', Math.abs(turned.yaw - walk.mid.yaw - 0.4) < 0.08 , { dyaw: turned.yaw - walk.mid.yaw });
  check('Отпустил палец — стоит', dist(stop1, stop2) < 0.01);

  // Настоящий предмет: сундук с запиской. Окно не должно закрыться тем же касанием.
  const aim = async (id) => {
    await p.evaluate((h) => { const m = window.__MINIGHOST__, s = m.standPoint(h), t = m.hotspot(h); m.teleport(s.x, s.z); m.lookAt(...t.point); }, id);
    await p.waitForTimeout(350);
  };
  const chest = await p.evaluate(() => window.__MINIGHOST__.hotspots().find((h) => /chest/i.test(h.id)).id);
  await aim(chest);
  await shot('prompt');
  const layout = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect(); const pr = r('#prompt'), act = r('.touch-act'), lamp = r('.touch-lamp');
    return { prompt: !document.getElementById('prompt').hidden, clear: pr.right <= lamp.left && pr.left > 145, inside: act.right <= innerWidth && act.bottom <= innerHeight };
  });
  check('Подсказка и кнопки не перекрываются', layout.prompt && layout.clear && layout.inside, layout);
  await p.locator('.touch-act').tap();
  let opened = true;
  await p.waitForFunction(() => window.__MINIGHOST_GAME__.mode === 'note', null, { timeout: 6000 }).catch(() => { opened = false; });
  await p.waitForTimeout(400);
  check('Кнопка действия открыла записку, и та не закрылась', opened && (await pos()).mode === 'note', (await pos()).mode);
  await shot('note');
  await p.locator('#noteCloseBtn').tap();
  await p.waitForTimeout(200);
  check('Записка закрывается касанием', (await pos()).mode === 'play');
  await p.locator('#journalBtn').tap(); await p.waitForTimeout(300);
  check('Журнал открыт касанием', (await pos()).mode === 'journal'); await shot('journal');
  await p.evaluate(() => window.__MINIGHOST__.closeModal());
  await p.locator('#menuBtn').tap(); await p.waitForTimeout(300);
  check('Пауза открыта касанием', (await pos()).mode === 'pause'); await shot('pause');
  await p.evaluate(() => window.__MINIGHOST__.closeModal());

  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(700);
  const port = await p.evaluate(() => { const g = window.__MINIGHOST_GAME__; return { fov: Math.round(g.camera.fov), w: g.engine.width, h: g.engine.height, sw: document.documentElement.scrollWidth }; });
  check('Портрет: широкий угол, не мельче 240 px по ширине, без прокрутки', port.fov > 80 && port.w >= 240 && port.w * 1.5 < port.h && port.sw <= 390, port);
  await shot('play-portrait');
  await p.evaluate(() => { const g = window.__MINIGHOST_GAME__; g.pauseGame(); g.returnToTitle(); });
  await shot('title-portrait');
  check('Нет ошибок в консоли', errors.length === 0, errors.slice(0, 4));
} catch (e) { failed++; console.log('FATAL ' + e.stack); }
await browser.close();
server.close();
console.log(failed ? 'ПРОВАЛОВ: ' + failed : 'PWA-тест пройден.');
process.exit(failed ? 1 : 0);
