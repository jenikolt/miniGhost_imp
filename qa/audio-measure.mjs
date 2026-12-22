// miniGhost · qa/audio-measure.mjs
// Измерения звука v2 в настоящем Chrome: уровни каждого эффекта, баланс комнат и музыки,
// стыки петель, пространственность (панорама, расстояние, стены), клиппинг в плотной сцене.
// Запуск: node qa/audio-measure.mjs   → qa/audio-measure.json
import { chromium } from 'playwright-core';
import http from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAudioPayload } from '../tools/audio/pack.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const payload = await buildAudioPayload(ROOT);
const srv = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (p === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<!doctype html><link rel="icon" href="data:,"><script src="/payload.js"></script><script type="module">import { CastleAudio } from "/js/core/audio.js"; import { BANK } from "/js/core/audio-bank.js"; import { SFX } from "/js/core/audio-synth.js"; import { locate, roomAt } from "/js/core/audio-space.js"; Object.assign(window, { CastleAudio, BANK, SFX, locate, roomAt, ready: true });</script>'); }
  if (p === '/payload.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(payload.js); }
  const f = path.resolve(ROOT, '.' + p);
  if (!f.startsWith(path.join(ROOT, 'js') + path.sep) || !existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': 'text/javascript' }); r.end(readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const rep = { bytes: payload.rawBytes, keys: payload.keys.length, checks: [], sfx: {}, zones: {}, loops: {} };
let bad = 0;
const check = (n, ok, d = '') => { rep.checks.push({ n, ok: !!ok, d: String(d) }); if (!ok) bad++; console.log((ok ? '  ok   ' : '  FAIL ') + n + (d !== '' ? '  [' + d + ']' : '')); };
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--no-first-run'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:' + srv.address().port + '/');
await page.waitForFunction(() => window.ready);

// 1. Разблокировка и декодирование без фризов
const dec = await page.evaluate(async () => {
  const a = window.a = new CastleAudio(), t0 = performance.now();
  let worst = 0, last = performance.now(); const raf = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; }, 4);
  await a.unlock(); const unlock = performance.now() - t0;
  await new Promise((r) => setTimeout(r, 20)); const start = worst; worst = 0; last = performance.now();   // создание AudioContext — в жесте, до игры
  while (a._bank.map.size + a._bank.failed.size < a._bank.total) await new Promise((r) => setTimeout(r, 30));
  const all = performance.now() - t0; await new Promise((r) => setTimeout(r, 3200)); clearInterval(raf);
  return { unlock, all, start, worst, failed: [...a._bank.failed], info: a.info, sr: a._ctx.sampleRate, offs: [...a._bank.map].map(([k, e]) => [k, +(e.offset * 1000).toFixed(0)]).filter((x) => x[1] > 60 && !/loop/.test(x[0])) };
});
check('unlock() быстрый', dec.unlock < 400, dec.unlock.toFixed(0) + ' мс');
check('все сэмплы декодированы', dec.failed.length === 0 && dec.info.samples >= dec.info.samplesTotal, dec.info.samples + '/' + dec.info.samplesTotal + ' за ' + (dec.all / 1000).toFixed(1) + ' с');
check('после unlock() декодирование и реверберация не блокируют кадр дольше 60 мс', dec.worst < 60, 'худшая пауза ' + dec.worst.toFixed(0) + ' мс; сам unlock ' + dec.start.toFixed(0) + ' мс');
rep.decode = dec;

// 2. Стыки петель: рендер через OfflineAudioContext; излом сигнала на стыке против изломов самой записи.
// У музыки громкость на стыке меняется законно: там сильная доля первого такта.
const loops = await page.evaluate(async () => {
  const out = {};
  for (const key of Object.keys(window.__MG_AUDIO__).filter((k) => /_loop$|^mus_/.test(k))) {
    const e = await a._bank.load(key), oc = new OfflineAudioContext(e.buffer.numberOfChannels, 48000 * 3, 48000), s = oc.createBufferSource();
    s.buffer = e.buffer; s.loop = true; s.loopStart = e.loopStart; s.loopEnd = e.loopEnd; s.connect(oc.destination); s.start(0, e.loopEnd - 1.5);
    const x = (await oc.startRendering()).getChannelData(0), m = 72000, rms = (i, n) => { let q = 0; for (let k = i; k < i + n; k++) q += x[k] * x[k]; return Math.sqrt(q / n); };
    const d2 = (i) => Math.abs(x[i + 1] - 2 * x[i] + x[i - 1]);
    let seam = 0; for (let i = m - 96; i < m + 96; i++) seam = Math.max(seam, d2(i));
    const ref = []; for (let j = 0; j < 400; j++) { let v = 0, b = 2000 + j * 330; if (Math.abs(b - m) < 600) continue; for (let i = b; i < b + 192; i++) v = Math.max(v, d2(i)); ref.push(v); }
    ref.sort((p, q) => p - q);
    // Полный проход: RMS и пик всей петли
    let pk = 0, sum = 0, all = 0; const d = e.buffer.getChannelData(0); for (let i = 1; i < d.length - 1; i++) { all = Math.max(all, Math.abs(d[i + 1] - 2 * d[i] + d[i - 1])); pk = Math.max(pk, Math.abs(d[i])); sum += d[i] * d[i]; }
    out[key] = { seam: +seam.toFixed(5), p90: +ref[Math.floor(ref.length * 0.9)].toFixed(5), max: +all.toFixed(5), before: +(20 * Math.log10(rms(m - 4800, 4800))).toFixed(1), after: +(20 * Math.log10(rms(m, 4800))).toFixed(1), rms: +(10 * Math.log10(sum / d.length)).toFixed(1), peak: +pk.toFixed(2), len: +(e.loopEnd - e.loopStart).toFixed(2) };
    if (key.startsWith('mus_')) a._bank.drop(key);
  }
  return out;
});
rep.loops = loops;
for (const [k, v] of Object.entries(loops)) check('петля ' + k + ': стык без щелчка', v.seam <= v.max * 0.6 && (k.startsWith('mus_') || Math.abs(v.before - v.after) < 6), JSON.stringify(v));

// 3. Прибор: пик и громкость (RMS 100 мс) на выходе мастера
await page.evaluate(() => {
  const c = a._ctx, sp = c.createScriptProcessor(1024, 2, 1); window.m = { pk: 0, q: [], max: 0, sum: 0, n: 0, L: 0, R: 0 };
  sp.onaudioprocess = (e) => { const l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1); let s = 0, sl = 0, sr = 0;
    for (let i = 0; i < l.length; i++) { const p = Math.max(Math.abs(l[i]), Math.abs(r[i])); if (p > m.pk) m.pk = p; sl += l[i] * l[i]; sr += r[i] * r[i]; } s = (sl + sr) / 2;
    m.L += sl; m.R += sr; m.sum += s; m.n += l.length; m.q.push(s / l.length); if (m.q.length > 5) m.q.shift(); m.max = Math.max(m.max, m.q.reduce((p, q) => p + q) / 5); };
  a._n.masterOut.connect(sp); sp.connect(c.destination); window.sp = sp;
  window.reset = () => Object.assign(m, { pk: 0, q: [], max: 0, sum: 0, n: 0, L: 0, R: 0 });
  window.db = (v) => +(10 * Math.log10(v + 1e-12)).toFixed(1);
  window.read = () => ({ peak: +m.pk.toFixed(3), loud: db(m.max), avg: db(m.sum / Math.max(1, m.n)), bal: db(m.R / (m.L + 1e-12)) });
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
});
// 4. Все эффекты поодиночке (эмбиент и музыка заглушены)
const names = await page.evaluate(() => [...new Set([...Object.keys(BANK), ...Object.keys(SFX), 'ghostTalk'])]);
const sfx = await page.evaluate(async (names) => {
  a._n.amb.gain.value = 0; a.setMusicEnabled(false); a.setZone('hall'); await wait(1500); const out = {};
  for (const n of names) {
    for (const k in a._until) a._until[k] = 0;
    reset(); const ok = a.play(n, n === 'ghostTalk' ? { voice: 'lady', length: 40, gain: 0.5 } : {});
    const lim = { musicBox: 3000, organ: 3000, ending: 6500, dawn: 6500, ghostTalk: 2500, thunder: 3000, leverPull: 2600, chestOpen: 2600, doorOpen: 2700 }[n] || 1500;
    await wait(lim); out[n] = { ok, ...read() };
    // Гасим хвост, чтобы он не попал в следующий замер
    a._n.sfx.disconnect(); a._n.sfx = a._gain(1, a._n.masterIn); a._n.rev.disconnect(); a._n.rev.connect(a._room.conv); await wait(250);
  }
  if (a._mus) a._mus.setOverride(null); return out;
}, names);
rep.sfx = sfx;
for (const [n, v] of Object.entries(sfx)) console.log('    ' + n.padEnd(16) + ' пик ' + String(v.peak).padEnd(6) + ' громк. ' + v.loud);
check('все имена звучат (> −50 дБ)', Object.values(sfx).every((v) => v.ok && v.loud > -50), Object.entries(sfx).filter(([, v]) => !v.ok || v.loud <= -50).map(([n]) => n).join(', ') || names.length + ' имён');
check('нет клиппинга у одиночных эффектов', Object.values(sfx).every((v) => v.peak < 0.95), 'макс. пик ' + Math.max(...Object.values(sfx).map((v) => v.peak)));

// 5. Комнаты: эмбиент и музыка отдельно, слушатель в центре комнаты
const zones = await page.evaluate(async () => {
  const C = { hall: [0, 0], library: [-7, -7], dining: [-7.5, 8], kitchen: [7.5, 8.5], chapel: [7, -9], orangery: [14, 0], cellar: [0, 8], observatory: [0, -9] }, out = {};
  window.pump = setInterval(() => a.update(0.05, 0, { ghost: window.gh || 0 }), 50); a._roomEvent = () => {}; a.play('fountainStart', { gain: 0 });
  for (const z of Object.keys(C)) {
    a.setListener(C[z][0], 1.6, C[z][1], 0); a.setZone(z); a._n.amb.gain.value = 1; a.setMusicEnabled(false); await wait(3200); reset(); await wait(2500);
    const amb = read(); a._n.amb.gain.value = 0; a._mus.restLeft = 0; a.setMusicEnabled(true); await wait(5200); reset(); await wait(6000); out[z] = { amb: amb.avg, ambPeak: amb.peak, music: read().avg, musicPeak: read().peak, theme: a.info.theme, emitters: a.info.emitters };
  }
  a._n.amb.gain.value = 1; return out;
});
rep.zones = zones;
for (const [z, v] of Object.entries(zones)) console.log('    ' + z.padEnd(12) + JSON.stringify(v));
check('каждая комната дышит: эмбиент −62…−28 дБ', Object.values(zones).every((v) => v.amb > -62 && v.amb < -28));
check('музыка есть во всех комнатах и не громче −26 дБ', Object.values(zones).every((v) => v.theme && v.music > -50 && v.music < -26));
const med = Object.values(sfx).map((v) => v.loud).sort((a, b) => a - b)[Math.floor(names.length / 2)];
check('музыка тише эффектов (медиана) хотя бы на 6 дБ', Object.values(zones).every((v) => v.music < med - 6), 'медиана SFX ' + med);

// 6. Пространство
const sp = await page.evaluate(async () => {
  const L = (x, z, yaw, pos) => { const h = locate({ x, y: 1.6, z, yaw, room: roomAt(x, z) }, pos); return { g: +h.gain.toFixed(3), pan: +h.pan.toFixed(2), lp: Math.round(h.lp) }; };
  const calc = { right: L(0, 0, 0, [3, 1, 0]), left: L(0, 0, Math.PI, [3, 1, 0]), near: L(0, 1.5, 0, [0.15, 0.7, 3]), far: L(9, 0, 0, [0.15, 0.7, 3]), wall: L(-7, -9, 0, [-7, 1, 9]), door: L(-7.2, -4.5, 0, [-4, 1, 0]) };
  clearInterval(pump); a._n.amb.gain.value = 0; a.setMusicEnabled(false); a.setListener(0, 1.6, 0, 0); a.setZone('hall'); await wait(2500);
  reset(); a.play('potClang', { pos: [3, 1, 0] }); await wait(1300); const r = read(); reset(); a.play('potClang', { pos: [-3, 1, 0] }); await wait(1300); const l = read();
  a._n.amb.gain.value = 1; return { calc, r, l };
});
rep.space = sp;
check('панорама: справа/слева', sp.r.bal > 2 && sp.l.bal < -2 && sp.calc.right.pan > 0.6 && sp.calc.left.pan < -0.6, sp.r.bal + ' / ' + sp.l.bal + ' дБ');
check('расстояние и стены: ближе громче, через стену глухо', sp.calc.near.g > sp.calc.far.g * 2 && sp.calc.wall.lp < 700 && sp.calc.door.lp > 1200, JSON.stringify(sp.calc));

// 7. Плотная сцена: призрак, музыка, колокол, гром и ещё десяток звуков
const busy = await page.evaluate(async () => {
  a.setMusicEnabled(true); window.gh = 1; window.pump = setInterval(() => a.update(0.05, 0, { ghost: 1 }), 50); await wait(3000); reset(); let mv = 0;
  for (const n of ['bell', 'thunder', 'ending', 'candleFlare', 'doorOpen', 'leverPull', 'potClang', 'armorClank', 'organ', 'ghostAppear', 'catMeow', 'fireStoke', 'stoneGrind', 'chestOpen', 'bell']) { a.play(n, { strong: true, gain: 1.2 }); mv = Math.max(mv, a.info.voices); await wait(90); }
  await wait(4500); const r = read(); clearInterval(pump); a.dispose(); return { ...r, mv };
});
rep.busy = busy;
check('плотная сцена без клиппинга', busy.peak < 0.99 && busy.mv <= 24, JSON.stringify(busy));
check('нет ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); srv.close();
rep.ok = bad === 0;
writeFileSync(path.join(ROOT, 'qa/audio-measure.json'), JSON.stringify(rep, null, 1) + '\n');
console.log('\nПроверок ' + rep.checks.length + ', провалов ' + bad);
process.exit(bad ? 1 : 0);
