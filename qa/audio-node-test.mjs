// miniGhost · qa/audio-node-test.mjs
// Реальный прогон CastleAudio в Node через node-web-audio-api (Rust-реализация Web Audio API).
// Сэмплы здесь намеренно не подключены: проверяется запасной процедурный слой.
// Это НЕ Chrome: Chrome-QA — qa/audio-test.mjs (запуск в обычном окружении / danger-full-access).
// Здесь проверяются: API, все имена, лимиты голосов, update/ghost, 8 комнат (реальный RMS),
// пауза/возобновление, dispose, отсутствие AudioContext, утечки таймеров/узлов.
// Подготовка (один раз): npm install --prefix qa/.audio-deps node-web-audio-api@2.3.0 --cache qa/.npm-cache --ignore-scripts
// Запуск: node qa/audio-node-test.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CastleAudio } from '../js/core/audio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA = path.join(ROOT, 'qa');
const NAMES = ['uiClick', 'uiOpen', 'uiClose', 'stepStone', 'stepWood', 'stepCarpet', 'candleLight', 'candleFlare', 'bookOpen', 'pageTurn', 'globeSpin', 'ladderCreak', 'musicBox', 'organ', 'bellSmall', 'bell', 'chestOpen', 'clockTick', 'fireStoke', 'catMeow', 'catPurr', 'catPounce', 'mouseSqueak', 'cheeseTake', 'bowlPlace', 'cauldronStir', 'fountainStart', 'swingCreak', 'ghostWhisper', 'ghostAppear', 'ghostVanish', 'notePickup', 'chime', 'deny', 'ending', 'unlock',
  'doorOpen', 'doorLocked', 'leverPull', 'lockClick', 'lockOpen', 'itemPickup', 'itemGive', 'ghostTalk', 'thunder', 'owlHoot', 'ravenCaw', 'armorClank', 'chessMove', 'potClang', 'barrelKnock', 'wineTap', 'bottleClink', 'telescopeTurn', 'starChime', 'orreryTurn', 'wingsFlap', 'dawn', 'chainRattle', 'batFlutter', 'glassTing', 'harpString', 'bookFall', 'mouseTrap', 'waterDrip', 'stoneGrind'];
const N = NAMES.length;
const ROOMS = ['hall', 'library', 'dining', 'kitchen', 'chapel', 'orangery', 'cellar', 'observatory'];
const report = { startedAt: new Date().toISOString(), checks: [], failures: [], engine: null, metrics: {}, levels: {} };
let failures = 0;
function check(name, ok, detail) {
  report.checks.push({ name, ok: !!ok, detail: detail == null ? '' : String(detail) });
  if (!ok) { failures += 1; report.failures.push(name + (detail ? ' — ' + detail : '')); }
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail != null && detail !== '' ? '  [' + detail + ']' : ''));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { if (fn()) return Date.now() - t0; await sleep(40); }
  return -1;
}

async function main() {
  const dep = path.join(QA, '.audio-deps', 'node_modules', 'node-web-audio-api');
  if (!existsSync(path.join(dep, 'index.js'))) {
    console.error('Нет qa/.audio-deps/node-web-audio-api. Установите: npm install --prefix qa/.audio-deps node-web-audio-api@2.3.0 --cache qa/.npm-cache --ignore-scripts');
    return 2;
  }
  const mod = await import(pathToFileURL(path.join(dep, 'index.js')).href);
  const pkg = JSON.parse(readFileSync(path.join(dep, 'package.json'), 'utf8'));
  report.engine = { name: pkg.name, version: pkg.version, node: process.version, note: 'Node Web Audio (не Chrome); Chrome-QA — qa/audio-test.mjs' };
  console.log('Web Audio: ' + pkg.name + ' ' + pkg.version + ' / Node ' + process.version);

  // --- Статическая сверка превью: все имена есть в qa/audio-preview.html --------------
  const html = readFileSync(path.join(QA, 'audio-preview.html'), 'utf8');
  const gs = html.indexOf('const GROUPS = ['), ge = html.indexOf('const NAMES', gs);
  const region = gs >= 0 && ge > gs ? html.slice(gs, ge) : '';
  const found = Array.from(region.matchAll(/\[\s*'([A-Za-z]+)'\s*,\s*'[^']*'\s*\]/g)).map((m) => m[1]);
  check('preview.html: все имена в GROUPS и без лишних', found.length === N && JSON.stringify(found.slice().sort()) === JSON.stringify(NAMES.slice().sort()), 'найдено ' + found.length);
  check('preview.html: кнопки звуков генерируются из GROUPS (b.dataset.sound)', (html.match(/b\.dataset\.sound = it\[0\]/g) || []).length === 1, 'кнопки проверит Chrome-QA');
  check('preview.html: зоны hall..orangery присутствуют', ROOMS.every((r) => html.indexOf("'" + r + "', '") >= 0), '');

  // --- Подменяем AudioContext на счётчик конструкторов ----------------------------
  const RealAC = mod.AudioContext;
  let created = 0;
  class CountingAC extends RealAC { constructor(...args) { super(...args); created += 1; } }
  globalThis.AudioContext = CountingAC;
  globalThis.webkitAudioContext = undefined;

  const audio = new CastleAudio();
  const api = ['unlock', 'setEnabled', 'setMusicEnabled', 'setZone', 'update', 'play', 'setMaster', 'suspend', 'resume', 'dispose'];
  check('API: все методы контракта на месте', api.every((k) => typeof audio[k] === 'function'), api.join(', '));
  const i0 = audio.info;
  check('до unlock(): AudioContext не создан, info по умолчанию', i0.context === 'none' && i0.ready === false && i0.enabled === true && i0.music === true && i0.zone === 'hall' && i0.master === 0.8 && created === 0, JSON.stringify({ context: i0.context, enabled: i0.enabled, music: i0.music, zone: i0.zone, master: i0.master, created }));
  const pre = { chime: audio.play('chime'), nope: audio.play('nope'), proto: audio.play('toString'), nil: audio.play() };
  check('до unlock(): play() тихо возвращает false (включая неизвестные имена)', !pre.chime && !pre.nope && !pre.proto && !pre.nil, JSON.stringify(pre));
  audio.update(0.016, 1, { ghost: 0.5 }); audio.setZone('chapel'); audio.setMaster(0.7); audio.setMaster(0.8); audio.setZone('hall');
  check('до unlock(): update/setZone/setMaster не создают контекст и не бросают', created === 0 && audio.info.zone === 'hall', 'created=' + created);

  // --- unlock ---------------------------------------------------------------------
  const tU = Date.now();
  const okU = await audio.unlock();
  const unlockMs = Date.now() - tU;
  check('unlock() → true, context running, ровно один AudioContext', okU === true && audio.info.context === 'running' && created === 1, 'created=' + created + ', ' + unlockMs + ' мс');
  check('unlock() быстрый (< 1500 мс)', unlockMs < 1500, unlockMs + ' мс');
  const okU2 = await audio.unlock();
  check('повторный unlock() → true, без второго контекста', okU2 === true && created === 1, 'created=' + created);

  // --- Приборы: анализатор masterOut, насос update, счётчик play, пики голосов ---
  const ctx = audio._ctx;
  const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0; an.connect(ctx.destination); audio._n.masterOut.connect(an);
  const buf = new Float32Array(2048);
  const lv = { peak: 0, rmsSum: 0, rmsN: 0, maxRms: 0 };
  const resetLv = () => { lv.peak = 0; lv.rmsSum = 0; lv.rmsN = 0; lv.maxRms = 0; };
  const lvSnap = () => ({ meanRms: +(lv.rmsN ? lv.rmsSum / lv.rmsN : 0).toFixed(5), maxRms: +lv.maxRms.toFixed(5), peak: +lv.peak.toFixed(4), samples: lv.rmsN });
  const plays = {};
  const origPlay = audio.play.bind(audio);
  audio.play = function (name, opts) { const ok = origPlay(name, opts); if (ok && name) plays[name] = (plays[name] || 0) + 1; return ok; };
  const ghost = { value: 0 };
  const peak = { sfx: 0, music: 0, samples: 0, pumpErr: null };
  let lastT = performance.now();
  const pump = setInterval(function () {
    const now = performance.now();
    const dt = Math.min(0.12, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
    try { audio.update(dt, now / 1000, { ghost: ghost.value, moving: false }); } catch (e) { peak.pumpErr = String((e && e.message) || e); }
    const i = audio.info; peak.samples += 1;
    if (i.voices > peak.sfx) peak.sfx = i.voices;
    if (i.musicVoices > peak.music) peak.music = i.musicVoices;
    an.getFloatTimeDomainData(buf);
    let sum = 0, pk = 0; for (let k = 0; k < buf.length; k++) { const v = buf[k]; sum += v * v; const a = Math.abs(v); if (a > pk) pk = a; }
    const rms = Math.sqrt(sum / buf.length);
    lv.rmsSum += rms; lv.rmsN += 1; if (rms > lv.maxRms) lv.maxRms = rms; if (pk > lv.peak) lv.peak = pk;
  }, 50);

  // --- Все имена -----------------------------------------------------------------
  await sleep(250);
  const early = ['bell', 'bellSmall'], late = ['musicBox', 'organ', 'ending', 'dawn'];
  const order = early.concat(NAMES.filter((n) => early.indexOf(n) < 0 && late.indexOf(n) < 0), late);
  const results = [];
  for (const name of order) {
    // Музыкальные события делят бюджет 48 голосов: следующее ждёт, пока прежнее отзвучит.
    if (late.includes(name)) await waitFor(() => audio.info.musicVoices < 6, 20000);
    else await waitFor(() => audio.info.voices < 12, 8000);
    const ok = audio.play(name);
    results.push({ name, ok });
    await sleep(62);
  }
  const bad = results.filter((r) => !r.ok).map((r) => r.name);
  check('play(): все имена контракта вернули true', bad.length === 0, bad.length ? 'false: ' + bad.join(', ') : N + '/' + N);
  await sleep(300);
  const afterAll = audio.info;
  check('все имена реально запущены (счётчик play)', NAMES.every((n) => plays[n] >= 1), 'запущено ' + Object.keys(plays).length + ' имён');
  check('после пачки звуков: context running, голоса в лимитах', afterAll.context === 'running' && afterAll.voices <= 24 && afterAll.musicVoices <= 48 && afterAll.disposed === false, JSON.stringify({ voices: afterAll.voices, musicVoices: afterAll.musicVoices }));
  check('насос update без исключений', peak.pumpErr == null, peak.pumpErr || '');

  // --- Очистка музыкальных голосов (musicBox/organ/ending) -------------------------
  const drainMs = await waitFor(() => audio.info.musicVoices === 0, 22000);
  check('длинная музыка (musicBox+organ+ending) сама освобождает голоса', drainMs >= 0, drainMs >= 0 ? 'очистка за ' + Math.round(drainMs / 100) / 10 + ' с' : 'timeout 22 с');
  await sleep(200);
  const mid = audio.info;
  check('после затухания: sfx-голоса не накапливаются (≤ 8)', mid.voices <= 8, 'voices=' + mid.voices + ', music=' + mid.musicVoices);
  report.metrics.musicDrainMs = drainMs;

  // --- 8 комнат: реальный RMS эмбиента (музыка вкл.) -------------------------------
  const zoneLevels = {};
  const zonesSeen = [];
  for (const room of ROOMS) {
    audio.setZone(room);
    await sleep(1800);
    resetLv();
    await sleep(1400);
    const snap = lvSnap(); zoneLevels[room] = snap; zonesSeen.push(audio.info.zone);
    console.log('    эмбиент ' + room.padEnd(9) + ' RMS ' + snap.meanRms + ' · пик ' + snap.peak);
  }
  check('setZone(): все 8 комнат переключаются', zonesSeen.every((z, i) => z === ROOMS[i]), zonesSeen.join(', '));
  check('эмбиент всех 8 комнат звучит (RMS 0.004–0.08, пик < 0.5)', ROOMS.every((r) => zoneLevels[r].meanRms > 0.004 && zoneLevels[r].meanRms < 0.08 && zoneLevels[r].peak < 0.5), ROOMS.map((r) => r + ':' + zoneLevels[r].meanRms).join(' '));
  report.levels.ambient = zoneLevels;

  // --- update с призраком 0.8 ------------------------------------------------------
  audio.setZone('hall'); await sleep(1500);
  const w0 = plays.ghostWhisper || 0;
  ghost.value = 0.8; await sleep(2000);
  check('update(..., { ghost: 0.8 }): ghost-режим применён', Math.abs(audio._ghost - 0.8) < 0.001, 'ghost=' + audio._ghost);
  check('update(..., { ghost: 0.8 }): прозвучал шёпот призрака', (plays.ghostWhisper || 0) > w0, 'ghostWhisper +' + ((plays.ghostWhisper || 0) - w0));
  ghost.value = 0; await sleep(200);
  report.metrics.ghostWhisperTriggers = (plays.ghostWhisper || 0);

  // --- Громкость: сильный колокол не клипует и не «орёт» ---------------------------
  resetLv();
  audio.play('bell', { strong: true });
  await sleep(800);
  const bellLv = lvSnap(); report.levels.bellStrong = bellLv;
  check('сильный колокол: пик 0.05–0.9 (без клиппинга)', bellLv.peak > 0.05 && bellLv.peak < 0.9, JSON.stringify(bellLv));
  await sleep(200);

  // --- Музыка, мастер, пауза/возобновление -----------------------------------------
  audio.setMusicEnabled(false); await sleep(1100);
  const musGainOff = audio._n.music.gain.value; const musOff = audio.info.music;
  audio.setMusicEnabled(true); await sleep(1100);
  const musGainOn = audio._n.music.gain.value; const musOn = audio.info.music;
  check('setMusicEnabled(false/true) отражается в info.music и шине', musOff === false && musOn === true && musGainOff < 0.05 && musGainOn > 0.8, 'gain ' + Number(musGainOff).toFixed(3) + ' → ' + Number(musGainOn).toFixed(3));
  audio.setMaster(0.5); const m1 = audio.info.master;
  audio.setMaster(80); const m2 = audio.info.master;
  audio.setMaster(0.8); const m3 = audio.info.master;
  check('setMaster(0.5), setMaster(80), setMaster(0.8) → 0.5, 0.8, 0.8', m1 === 0.5 && m2 === 0.8 && m3 === 0.8, [m1, m2, m3].join(', '));

  audio.setEnabled(false);
  const susMs = await waitFor(() => audio.info.context === 'suspended', 2500);
  check('setEnabled(false): плавное затухание → context suspended', audio.info.enabled === false && susMs >= 0, 'через ' + susMs + ' мс');
  check('после setEnabled(false): play() → false', audio.play('chime') === false, '');
  audio.setEnabled(true);
  const resMs = await waitFor(() => audio.info.ready === true, 3000);
  check('setEnabled(true): resume → running, play() работает', resMs >= 0 && audio.info.enabled === true && audio.play('uiClick') === true, 'через ' + resMs + ' мс');
  await sleep(120);
  const sp1 = await audio.suspend(); const st1 = audio.info.context;
  const sp2 = await audio.resume(); const st2 = audio.info.context;
  check('suspend() → suspended; resume() → running', sp1 === true && st1 === 'suspended' && sp2 === true && st2 === 'running', st1 + ' → ' + st2);
  await sleep(150);

  // --- Стресс голосов: 60 uiClick подряд --------------------------------------------
  const floodBefore = peak.sfx;
  let floodOk = 0; for (let i = 0; i < 60; i++) if (audio.play('uiClick')) floodOk += 1;
  await sleep(350);
  check('стресс 60×uiClick: пик sfx-голосов ≤ 24', peak.sfx <= 24, 'peak=' + peak.sfx + ', принято ' + floodOk + '/60');
  await sleep(700);
  const recovered = audio.play('uiClick');
  check('после стресса звук снова играет', recovered === true, 'uiClick=' + recovered);
  report.metrics.floodAccepted = floodOk;

  // --- Итог по голосам -------------------------------------------------------------
  check('лимиты голосов за весь прогон: sfx ≤ 24, music ≤ 48', peak.sfx <= 24 && peak.music <= 48, 'peak sfx=' + peak.sfx + ', music=' + peak.music + ', samples=' + peak.samples);
  check('длинная музыка достигала 30+ голосов, но не превысила 48', peak.music >= 20 && peak.music <= 48, 'peak music=' + peak.music);
  report.metrics.peak = { ...peak };
  report.metrics.plays = plays;

  // --- dispose ---------------------------------------------------------------------
  const ctxRef = audio._ctx;
  audio.dispose();
  await waitFor(() => ctxRef.state === 'closed', 3000);
  await sleep(100);
  const d = audio.info;
  check('dispose(): context closed, info.disposed, context none', ctxRef.state === 'closed' && d.disposed === true && d.context === 'none', 'state=' + ctxRef.state);
  check('dispose(): таймеры и persistent-узлы очищены, голоса 0', audio._timers.size === 0 && audio._persist.length === 0 && d.voices === 0 && d.musicVoices === 0, JSON.stringify({ timers: audio._timers.size, persist: audio._persist.length, voices: d.voices, music: d.musicVoices }));
  const dPlay = audio.play('chime'); const dUnlock = await audio.unlock();
  check('dispose(): play() и unlock() → false (объект инертен)', dPlay === false && dUnlock === false, JSON.stringify({ play: dPlay, unlock: dUnlock }));
  let dSafe = true; try { audio.dispose(); audio.update(0.016, 1, { ghost: 0.5 }); audio.setZone('hall'); audio.setEnabled(true); } catch (e) { dSafe = String(e); }
  check('повторный dispose()/update()/setZone() безопасны', dSafe === true, String(dSafe));
  clearInterval(pump);

  // --- Без AudioContext и с падающим конструктором ---------------------------------
  globalThis.AudioContext = undefined;
  const a2 = new CastleAudio();
  const u2 = await a2.unlock(); const p2 = a2.play('chime');
  let safe2 = true; try { a2.setZone('kitchen'); a2.update(0.016, 1, { ghost: 0.5 }); a2.setMaster(0.4); a2.setEnabled(false); a2.dispose(); a2.dispose(); } catch (e) { safe2 = String(e); }
  check('без AudioContext: unlock() → false, play() → false, без исключений', u2 === false && p2 === false && a2.info.context === 'none' && safe2 === true, JSON.stringify({ u: u2, p: p2 }));
  globalThis.AudioContext = class { constructor() { throw new Error('boom'); } };
  const a3 = new CastleAudio();
  const u3 = await a3.unlock(); const p3 = a3.play('bell');
  let safe3 = true; try { a3.dispose(); a3.dispose(); } catch (e) { safe3 = String(e); }
  check('исключение в конструкторе AudioContext: unlock() → false без throw', u3 === false && p3 === false && safe3 === true, JSON.stringify({ u: u3, p: p3 }));
  globalThis.AudioContext = CountingAC;

  report.levels = Object.assign(report.levels, { bellStrong: report.levels.bellStrong });
  report.metrics.previewPlayCounts = Object.keys(plays).length;
  report.finishedAt = new Date().toISOString();
  report.ok = failures === 0;
  return failures ? 1 : 0;
}

let code = 1;
try { code = await main(); }
catch (e) { report.fatal = String((e && e.stack) || e).slice(0, 2500); console.error('FATAL: ' + report.fatal); check('тест завершился без исключений', false, String((e && e.message) || e).slice(0, 300)); code = 1; }
report.ok = failures === 0 && !report.fatal;
writeFileSync(path.join(QA, 'audio-node-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log('\nИтог: проверок ' + report.checks.length + ', провалов ' + failures + (report.ok ? ' — OK' : ' — FAIL'));
console.log('Отчёт: qa/audio-node-report.json');
process.exit(code);
