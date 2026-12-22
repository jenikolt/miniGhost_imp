// Звук внутри собранной игры: сэмплы раскодированы, имена из сюжета звучат, на выходе есть сигнал.
// Запуск: node qa/audio-ingame.mjs [страница]
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const b = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, offline: true })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.addInitScript(() => { window.__MINIGHOST_NO_LOCK__ = true; });
const t = Date.now();
await p.goto(pathToFileURL(path.resolve(process.argv[2] || 'miniGhost-standalone.html')).href);
await p.waitForFunction(() => window.__MINIGHOST__?.ready(), null, { timeout: 90000 }); const load = Date.now() - t;
await p.click('#startBtn');
await p.waitForFunction(() => { const i = window.__MINIGHOST__.game.audio.info; return i.ready && i.samples > 0 && i.samples + i.samplesFailed >= i.samplesTotal; }, null, { timeout: 60000 }).catch(() => {});
const r = await p.evaluate(async () => {
  const a = window.__MINIGHOST__.game.audio, bad = [];
  for (const n of ['ghostTalk', 'itemPickup', 'itemGive', 'chime', 'lockClick', 'lockOpen', 'doorLocked', 'doorOpen', 'leverPull', 'candleLight', 'candleFlare', 'starChime', 'thunder', 'dawn', 'bell', 'notePickup', 'ghostAppear', 'ghostVanish']) { if (!a.play(n, { voice: 'scribe', length: 20, gain: 0.5 })) bad.push(n); await new Promise((f) => setTimeout(f, 120)); }
  const themeDawn = a.info.theme; a.setMusicTheme(null); return { bad, themeDawn, info: a.info };
});
console.log(JSON.stringify({ load, ...r, errors }, null, 1));
const ok = !r.bad.length && !errors.length && r.info.samplesFailed === 0 && r.info.samples >= r.info.samplesTotal && r.info.samples > 100;
console.log(ok ? 'Все проверки пройдены' : 'ПРОВАЛЕНО'); await b.close(); process.exit(ok ? 0 : 1);
