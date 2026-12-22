// miniGhost · qa/audio-test.mjs
// Headless Chrome QA для js/core/audio.js: unlock после клика, все имена контракта v1+v2, комнаты,
// update с призраком, громкость/пауза/dispose, отсутствие console/page errors.
// Запуск: node qa/audio-test.mjs   (нужен Chrome; при строгой песочнице DSH может
// понадобиться разовый запуск с danger-full-access — тогда Chrome стартует.)
// Опция: CHROME_PATH=... (путь к Chrome/Chromium/Edge).
import { chromium } from 'playwright-core';
import http from 'node:http';
import { existsSync, readFileSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAudioPayload } from '../tools/audio/pack.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA = path.join(ROOT, 'qa');
const NAMES = ['uiClick', 'uiOpen', 'uiClose', 'stepStone', 'stepWood', 'stepCarpet', 'candleLight', 'candleFlare', 'bookOpen', 'pageTurn', 'globeSpin', 'ladderCreak', 'musicBox', 'organ', 'bellSmall', 'bell', 'chestOpen', 'clockTick', 'fireStoke', 'catMeow', 'catPurr', 'catPounce', 'mouseSqueak', 'cheeseTake', 'bowlPlace', 'cauldronStir', 'fountainStart', 'swingCreak', 'ghostWhisper', 'ghostAppear', 'ghostVanish', 'notePickup', 'chime', 'deny', 'ending', 'unlock',
  'doorOpen', 'doorLocked', 'leverPull', 'lockClick', 'lockOpen', 'itemPickup', 'itemGive', 'ghostTalk', 'thunder', 'owlHoot', 'ravenCaw', 'armorClank', 'chessMove', 'potClang', 'barrelKnock', 'wineTap', 'bottleClink', 'telescopeTurn', 'starChime', 'orreryTurn', 'wingsFlap', 'dawn', 'chainRattle', 'batFlutter', 'glassTing', 'harpString', 'bookFall', 'mouseTrap', 'waterDrip', 'stoneGrind'];
const ROOMS = ['hall', 'library', 'dining', 'kitchen', 'chapel', 'orangery', 'cellar', 'observatory'];
const CANDIDATES = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const CHROME = CANDIDATES.find((p) => existsSync(p));
if (!CHROME) { console.error('Chrome не найден. Задайте CHROME_PATH.'); process.exit(2); }
const ARGS = ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check'];

const report = { startedAt: new Date().toISOString(), chrome: CHROME, checks: [], failures: [], consoleErrors: [], pageErrors: [], warnings: [], requestFailures: [], externalRequests: [], requests: [], metrics: {}, screenshot: null };
let failures = 0;
function check(name, ok, detail) {
  report.checks.push({ name, ok: !!ok, detail: detail == null ? '' : String(detail) });
  if (!ok) { failures += 1; report.failures.push(name + (detail ? ' — ' + detail : '')); }
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail != null && detail !== '' ? '  [' + detail + ']' : ''));
}
const N = NAMES.length;
const payload = await buildAudioPayload(ROOT);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function esbuildCheck() {
  const t0 = Date.now();
  let firstError = '';
  try {
    const { build } = await import('esbuild');
    const r = await build({ absWorkingDir: ROOT, entryPoints: ['js/core/audio.js'], bundle: true, format: 'esm', target: 'es2020', write: false, logLevel: 'silent' });
    if (!r.errors.length) return { ok: true, via: 'esbuild JS API', bytes: r.outputFiles[0].contents.length, ms: Date.now() - t0 };
    firstError = String((r.errors[0] && r.errors[0].text) || 'errors');
  } catch (e) { firstError = String((e && e.message) || e).slice(0, 300); }
  // В строгом sandbox JS API esbuild не может поднять дочерний процесс (spawn EPERM) —
  // пробуем CLI со stdio: ignore (так он работает и в песочнице).
  const bin = ['node_modules/@esbuild/win32-x64/esbuild.exe', 'node_modules/@esbuild/linux-x64/bin/esbuild', 'node_modules/@esbuild/darwin-arm64/bin/esbuild', 'node_modules/esbuild/bin/esbuild'].map((p) => path.join(ROOT, p)).find((p) => existsSync(p));
  if (bin) {
    const out = path.join(QA, '.audio-esbuild-check-' + process.pid + '.mjs');
    const res = spawnSync(bin, ['js/core/audio.js', '--bundle', '--format=esm', '--target=es2020', '--outfile=' + out, '--log-level=warning'], { cwd: ROOT, stdio: 'ignore', timeout: 30000 });
    if (res.status === 0 && existsSync(out)) {
      const bytes = statSync(out).size;
      try { unlinkSync(out); } catch (e) {}
      return { ok: true, via: 'esbuild CLI', bytes, ms: Date.now() - t0 };
    }
    try { unlinkSync(out); } catch (e) {}
  }
  return { ok: false, error: firstError || 'esbuild недоступен', ms: Date.now() - t0 };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png' };
function startServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let pn = decodeURIComponent(u.pathname);
        if (pn === '/favicon.ico') { res.writeHead(204); res.end(); return; }
        if (pn === '/qa-audio-payload.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(payload.js); return; }
        if (pn === '/') pn = '/qa/audio-preview.html';
        const file = path.resolve(ROOT, '.' + pn);
        if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
        if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(readFileSync(file));
      } catch (e) { try { res.writeHead(500); res.end('error'); } catch (e2) {} }
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function main() {
  const esb = await esbuildCheck();
  report.esbuild = esb;
  check('esbuild: сборка js/core/audio.js', esb.ok, esb.ok ? esb.bytes + ' Б, ' + esb.ms + ' мс' : esb.error);

  const { srv, port } = await startServer();
  const url = 'http://127.0.0.1:' + port + '/qa/audio-preview.html';
  let browser = null;
  try {
    try {
      browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ARGS, timeout: 30000 });
    } catch (e) {
      report.launchError = String((e && e.message) || e).slice(0, 1400);
      console.error('Не удалось запустить Chrome: ' + report.launchError.split('\n')[0]);
      console.error('В строгой песочнице DSH запустите один раз с danger-full-access. См. qa/audio-node-test.mjs.');
      return 2;
    }
    report.browserVersion = await browser.version();
    console.log('Chrome ' + report.browserVersion + ' · ' + url);
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 1000 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      const t = m.text();
      if (m.type() === 'error') { report.consoleErrors.push(t.slice(0, 500)); console.log('  [console.error] ' + t.slice(0, 300)); }
      else if (m.type() === 'warning') report.warnings.push(t.slice(0, 300));
    });
    page.on('pageerror', (e) => { report.pageErrors.push(String((e && e.message) || e).slice(0, 500)); console.log('  [pageerror] ' + report.pageErrors[report.pageErrors.length - 1]); });
    page.on('requestfailed', (r) => report.requestFailures.push(r.url() + ' ' + (((r.failure() && r.failure().errorText) || ''))));
    page.on('request', (r) => {
      const u = r.url(); report.requests.push(u);
      if (!u.startsWith('http://127.0.0.1:' + port) && !u.startsWith('data:') && !u.startsWith('blob:')) report.externalRequests.push(u);
    });

    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => !!(window.__audioPreview && window.__audioPreview.ready === true), null, { timeout: 15000 });

    // --- 1. Страница и состояние до unlock -------------------------------------------
    const init = await page.evaluate(() => ({ info: window.audio.info, buttons: document.querySelectorAll('[data-sound]').length, zones: document.querySelectorAll('.zone').length, names: window.__audioPreview.names.slice() }));
    check('preview: кнопки всех звуков и 8 комнат', init.buttons === N && init.zones === 8, 'кнопок ' + init.buttons + ', комнат ' + init.zones);
    check('список имён на странице = контракт (' + N + ')', JSON.stringify(init.names.slice().sort()) === JSON.stringify(NAMES.slice().sort()), 'имён ' + init.names.length);
    check('до unlock(): AudioContext не создан', init.info.context === 'none' && init.info.ready === false, JSON.stringify({ context: init.info.context, ready: init.info.ready }));
    const pre = await page.evaluate(() => ({ chime: window.audio.play('chime'), nope: window.audio.play('nope'), proto: window.audio.play('toString'), nil: window.audio.play() }));
    check('до unlock(): play() тихо возвращает false', !pre.chime && !pre.nope && !pre.proto && !pre.nil, JSON.stringify(pre));

    // --- 2. Приборы: счётчик play, насос update, пики голосов ------------------------
    await page.evaluate(() => {
      const a = window.audio;
      window.__plays = {};
      const orig = a.play.bind(a);
      a.play = function (name, opts) { const ok = orig(name, opts); if (ok) window.__plays[name] = (window.__plays[name] || 0) + 1; return ok; };
      window.__ghost = { value: 0 };
      window.__peak = { sfx: 0, music: 0, samples: 0 };
      let last = performance.now();
      window.__pump = setInterval(function () {
        const now = performance.now();
        const dt = Math.min(0.12, Math.max(0.001, (now - last) / 1000)); last = now;
        try { a.update(dt, now / 1000, { ghost: window.__ghost.value, moving: false }); } catch (e) { window.__pumpErr = String((e && e.message) || e); }
        const i = a.info; window.__peak.samples += 1;
        if (i.voices > window.__peak.sfx) window.__peak.sfx = i.voices;
        if (i.musicVoices > window.__peak.music) window.__peak.music = i.musicVoices;
      }, 50);
    });

    // --- 3. unlock после клика (жест пользователя) ----------------------------------
    const t0 = Date.now();
    await page.click('#unlock');
    await page.waitForFunction(() => window.audio.info.ready === true, null, { timeout: 10000 });
    const unlockMs = Date.now() - t0;
    const unlocked = await page.evaluate(() => ({ info: window.audio.info, ctx: window.__lastContext ? window.__lastContext.state : null, btn: document.getElementById('unlock').textContent }));
    check('клик по «Включить звук» → unlock(): context running', unlocked.info.context === 'running' && unlocked.ctx === 'running', JSON.stringify({ context: unlocked.info.context, ctx: unlocked.ctx, button: unlocked.btn }));
    check('unlock() быстрый (< 1500 мс вместе с кликом)', unlockMs < 1500, unlockMs + ' мс');
    const again = await page.evaluate(() => window.audio.unlock());
    check('повторный unlock() безопасен → true', again === true, String(again));

    await page.waitForFunction(() => window.audio.info.samples + window.audio.info.samplesFailed >= window.audio.info.samplesTotal, null, { timeout: 60000 });
    const bank = await page.evaluate(() => window.audio.info);
    check('сэмплы: все декодированы, без ошибок', bank.samplesTotal > 100 && bank.samplesFailed === 0, bank.samples + '/' + bank.samplesTotal);
    const v2 = await page.evaluate(() => ({ lis: window.audio.setListener(0, 1.62, 0, 0), bad: window.audio.setListener(NaN, 0, 0, 0), pos: window.audio.play('potClang', { pos: [2, 1, 1], gain: 0.4 }), talk: ['scribe', 'child', 'unknown'].map((voice) => window.audio.play('ghostTalk', { voice, length: 30, gain: 0.5, pos: [1, 1, 1] })), theme: window.audio.setMusicTheme('dawn'), back: window.audio.setMusicTheme(null) }));
    check('v2: setListener, pos, ghostTalk(voice, length), setMusicTheme', v2.lis === true && v2.bad === false && v2.pos && v2.talk.every(Boolean) && v2.theme && v2.back, JSON.stringify(v2));

    // --- 4. UI: комната и кнопка звука -----------------------------------------------
    await page.click('[data-zone="library"]');
    await sleep(150);
    const uiZone = await page.evaluate(() => window.audio.info.zone);
    check('UI: клик по «Библиотека» → setZone(library)', uiZone === 'library', uiZone);
    await page.click('[data-sound="chime"]');
    await sleep(150);
    const uiPlay = await page.evaluate(() => ({ n: window.__plays.chime || 0, lines: document.querySelectorAll('#log div').length }));
    check('UI: клик по «Отклик-колокольчик» → play(chime) и запись в журнале', uiPlay.n >= 1 && uiPlay.lines > 0, JSON.stringify(uiPlay));
    await page.evaluate(() => window.audio.setZone('hall'));

    // --- 5. Все имена: длинные колокола первыми, музыкальные — в конце ------------
    const early = ['bell', 'bellSmall'];
    const late = ['musicBox', 'organ', 'ending', 'dawn'];
    const order = early.concat(NAMES.filter((n) => early.indexOf(n) < 0 && late.indexOf(n) < 0), late);
    check('порядок теста содержит все имена без повторов', order.length === NAMES.length && new Set(order).size === NAMES.length, String(order.length));
    const played = [];
    for (const name of order) {
      const ok = await page.evaluate((n) => window.audio.play(n), name);
      played.push({ name, ok });
      // Сэмплы длиннее синтеза: ждём, пока освободится место в бюджете из 24 голосов.
      await page.waitForFunction(() => window.audio.info.voices < 14, null, { timeout: 15000 });
      await sleep(62);
    }
    const bad = played.filter((p) => !p.ok).map((p) => p.name);
    check('play(): все имена контракта вернули true', bad.length === 0, bad.length ? 'false: ' + bad.join(', ') : N + '/' + N);
    await sleep(300);
    const plays = await page.evaluate(() => ({ counts: window.__plays, info: window.audio.info, peak: window.__peak, ghost: window.audio._ghost, pumpErr: window.__pumpErr || null }));
    const missing = NAMES.filter((n) => !(plays.counts[n] >= 1));
    check('все имена реально запущены (счётчик play)', missing.length === 0, missing.length ? 'нет: ' + missing.join(', ') : N + '/' + N);
    check('лимиты голосов соблюдены: sfx ≤ 24, music ≤ 48', plays.peak.sfx <= 24 && plays.peak.music <= 48, 'peak sfx=' + plays.peak.sfx + ', music=' + plays.peak.music + ', samples=' + plays.peak.samples);
    check('audio.info после пачки звуков: running, голоса в лимитах', plays.info.context === 'running' && plays.info.voices <= 24 && plays.info.musicVoices <= 48 && plays.info.disposed === false, JSON.stringify({ voices: plays.info.voices, musicVoices: plays.info.musicVoices }));
    check('насос update без исключений', plays.pumpErr == null, plays.pumpErr || '');

    // --- 6. Все 8 комнат -------------------------------------------------------------
    const zoneSeen = [];
    for (const room of ROOMS) {
      await page.evaluate((r) => window.audio.setZone(r), room);
      await sleep(170);
      const z = await page.evaluate(() => window.audio.info.zone);
      zoneSeen.push(z === room ? room : room + '→' + z);
    }
    check('setZone(): все 8 комнат переключаются', zoneSeen.every((z, i) => z === ROOMS[i]), zoneSeen.join(', '));

    // --- 7. update с призраком 0.8 ---------------------------------------------------
    await page.evaluate(() => { window.__ghost.value = 0.8; });
    await sleep(2400);
    const ghostState = await page.evaluate(() => ({ info: window.audio.info, whispers: window.__plays.ghostWhisper || 0, ghost: window.audio._ghost, pumpErr: window.__pumpErr || null }));
    check('update(..., { ghost: 0.8 }): ghost-режим применён', Math.abs(ghostState.ghost - 0.8) < 0.001, 'ghost=' + ghostState.ghost);
    check('update(..., { ghost: 0.8 }): прозвучал шёпот призрака', ghostState.whispers >= 1, 'ghostWhisper × ' + ghostState.whispers);
    await page.evaluate(() => { window.__ghost.value = 0; });
    await sleep(160);

    // --- 8. Скриншот превью -----------------------------------------------------------
    try {
      await page.screenshot({ path: path.join(QA, 'audio-preview.png'), fullPage: true });
      report.screenshot = 'qa/audio-preview.png';
      check('скриншот qa/audio-preview.png сохранён', existsSync(path.join(QA, 'audio-preview.png')));
    } catch (e) { check('скриншот qa/audio-preview.png сохранён', false, String(e.message || e)); }

    // --- 9. Музыка, пауза, мастер, suspend/resume -----------------------------------
    await page.evaluate(() => window.audio.setMusicEnabled(false));
    const musOff = await page.evaluate(() => window.audio.info.music);
    await page.evaluate(() => window.audio.setMusicEnabled(true));
    const musOn = await page.evaluate(() => window.audio.info.music);
    check('setMusicEnabled(false/true) отражается в info.music', musOff === false && musOn === true, musOff + ' → ' + musOn);

    await page.evaluate(() => { window.audio.setMaster(0.5); });
    const m1 = await page.evaluate(() => window.audio.info.master);
    await page.evaluate(() => { window.audio.setMaster(80); });
    const m2 = await page.evaluate(() => window.audio.info.master);
    await page.evaluate(() => { window.audio.setMaster(0.8); });
    check('setMaster(0.5), setMaster(80) → 0.5 и 0.8', m1 === 0.5 && m2 === 0.8, m1 + ', ' + m2);

    await page.evaluate(() => { window.audio.setEnabled(false); });
    await sleep(700);
    const off = await page.evaluate(() => ({ info: window.audio.info, play: window.audio.play('chime') }));
    check('setEnabled(false): плавное затухание → context suspended', off.info.enabled === false && off.info.context === 'suspended' && off.info.ready === false, JSON.stringify({ context: off.info.context, enabled: off.info.enabled }));
    check('setEnabled(false): play() → false', off.play === false, String(off.play));
    await page.evaluate(() => { window.audio.setEnabled(true); });
    await page.waitForFunction(() => window.audio.info.ready === true, null, { timeout: 4000 });
    await sleep(200);
    const back = await page.evaluate(() => ({ info: window.audio.info, play: window.audio.play('uiClick') }));
    check('setEnabled(true): resume, play() снова работает', back.info.enabled === true && back.info.context === 'running' && back.play === true, JSON.stringify({ context: back.info.context, play: back.play }));

    const s1 = await page.evaluate(async () => { const r = await window.audio.suspend(); return { r, info: window.audio.info }; });
    const s2 = await page.evaluate(async () => { const r = await window.audio.resume(); return { r, info: window.audio.info }; });
    check('suspend() → suspended; resume() → running', s1.info.context === 'suspended' && s1.r === true && s2.info.context === 'running' && s2.r === true, JSON.stringify({ suspend: s1.info.context, resume: s2.info.context }));

    // --- 10. dispose и негативные сценарии -------------------------------------------
    const ctxBefore = await page.evaluate(() => ({ info: window.audio.info, ctx: window.__lastContext ? window.__lastContext.state : null }));
    await page.evaluate(() => { window.audio.dispose(); });
    await page.waitForFunction(() => !window.__lastContext || window.__lastContext.state === 'closed', null, { timeout: 4000 }).catch(() => {});
    await sleep(80);
    const dis = await page.evaluate(() => ({ info: window.audio.info, ctx: window.__lastContext ? window.__lastContext.state : null, play: window.audio.play('chime'), timers: window.audio._timers ? window.audio._timers.size : -1, persist: window.audio._persist ? window.audio._persist.length : -1 }));
    const disUnlock = await page.evaluate(() => window.audio.unlock());
    check('dispose(): context closed, info.disposed = true, context = none', dis.ctx === 'closed' && dis.info.disposed === true && dis.info.context === 'none', JSON.stringify({ ctx: dis.ctx, info: dis.info.context, disposed: dis.info.disposed }));
    check('dispose(): таймеры и persistent-узлы очищены, голоса 0', dis.timers === 0 && dis.persist === 0 && dis.info.voices === 0 && dis.info.musicVoices === 0, JSON.stringify({ timers: dis.timers, persist: dis.persist, voices: dis.info.voices, music: dis.info.musicVoices }));
    check('dispose(): play() и unlock() → false (объект инертен)', dis.play === false && disUnlock === false, JSON.stringify({ play: dis.play, unlock: disUnlock }));
    const disTwice = await page.evaluate(() => { try { window.audio.dispose(); window.audio.update(0.016, 1, { ghost: 0.5 }); window.audio.setZone('hall'); return true; } catch (e) { return String(e); } });
    check('повторный dispose()/update()/setZone() безопасны', disTwice === true, String(disTwice));
    await page.evaluate(() => clearInterval(window.__pump));

    const noAc = await page.evaluate(async () => {
      const AC = window.AudioContext, WK = window.webkitAudioContext;
      try {
        window.AudioContext = undefined; window.webkitAudioContext = undefined;
        const a = new window.CastleAudio();
        const u = await a.unlock();
        const p = a.play('chime');
        a.setZone('kitchen'); a.update(0.016, 1, { ghost: 0.6 }); a.setMaster(0.4); a.setEnabled(false); a.setMusicEnabled(false);
        const info = a.info; a.dispose(); a.dispose();
        return { u, p, context: info.context, disposed: a.info.disposed };
      } catch (e) { return { err: String((e && e.message) || e) }; }
      finally { window.AudioContext = AC; window.webkitAudioContext = WK; }
    });
    check('без AudioContext: unlock() → false, play() → false, без исключений', noAc.u === false && noAc.p === false && noAc.context === 'none' && noAc.disposed === true, JSON.stringify(noAc));

    const boom = await page.evaluate(async () => {
      const AC = window.AudioContext, WK = window.webkitAudioContext;
      try {
        window.AudioContext = class { constructor() { throw new Error('boom'); } }; window.webkitAudioContext = undefined;
        const a = new window.CastleAudio();
        const u = await a.unlock(); const p = a.play('bell'); a.dispose();
        return { u, p };
      } catch (e) { return { err: String((e && e.message) || e) }; }
      finally { window.AudioContext = AC; window.webkitAudioContext = WK; }
    });
    check('исключение в конструкторе AudioContext: unlock() → false без throw', boom.u === false && boom.p === false, JSON.stringify(boom));

    // --- 11. Итоговые проверки -------------------------------------------------------
    const finalPeak = await page.evaluate(() => window.__peak || { sfx: 0, music: 0 });
    report.metrics = { unlockMs, peakSfxVoices: finalPeak.sfx, peakMusicVoices: finalPeak.music, pumpSamples: finalPeak.samples, plays: plays.counts, infoAfterSounds: plays.info, zonesSeen: zoneSeen, ghostWhispers: ghostState.whispers, browserVersion: report.browserVersion };
    check('нет console.error', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 3).join(' | '));
    check('нет pageerror', report.pageErrors.length === 0, report.pageErrors.slice(0, 3).join(' | '));
    check('нет внешних сетевых запросов', report.externalRequests.length === 0, report.externalRequests.slice(0, 3).join(', '));
    check('нет requestfailed', report.requestFailures.length === 0, report.requestFailures.slice(0, 2).join(' | '));
    return failures ? 1 : 0;
  } finally {
    try { if (browser) await browser.close(); } catch (e) {}
    await new Promise((r) => { try { srv.close(() => r()); } catch (e) { r(); } });
  }
}

let code = 1;
try { code = await main(); }
catch (e) {
  report.fatal = String((e && e.stack) || e).slice(0, 2000);
  console.error('FATAL: ' + report.fatal);
  check('тест завершился без исключений', false, String((e && e.message) || e).slice(0, 300));
  code = 1;
}
report.finishedAt = new Date().toISOString();
report.ok = failures === 0 && !report.fatal && !report.launchError;
writeFileSync(path.join(QA, 'audio-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log('\nИтог: проверок ' + report.checks.length + ', провалов ' + failures + (report.ok ? ' — OK' : ' — FAIL'));
console.log('Отчёт: qa/audio-report.json' + (report.screenshot ? ', скриншот: ' + report.screenshot : ''));
process.exit(code);
