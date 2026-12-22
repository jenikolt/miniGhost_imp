// Сквозной тест сюжета «Имя странника»: пять свечей → тихий час → шесть вещей → имя →
// башня → шестая свеча → рассвет → сохранение. Запуск: node qa/quest-e2e.mjs [страница]
// Без PART три независимые части идут параллельно: night, letters, dawn.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

if (!process.env.PART) {
  const { spawn } = await import('node:child_process');
  const codes = await Promise.all(['night', 'letters', 'dawn'].map((part) => new Promise((done) => {
    let out = '';
    const c = spawn(process.execPath, process.argv.slice(1), { env: { ...process.env, PART: part } });
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => { console.log('== ' + part + ' ==\n' + out.trim()); done(code); });
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const PART = process.env.PART;
const page = process.argv[2] || 'miniGhost-standalone.html';
const shots = process.env.SHOTS || '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const exe = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--hide-scrollbars'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 810 }, offline: true });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
await p.addInitScript(() => { window.__MINIGHOST_NO_LOCK__ = true; window.__MINIGHOST_MANUAL__ = true; });
const boot = async () => {
  await p.goto(pathToFileURL(path.resolve(page)).href);
  await p.waitForFunction(() => window.__MINIGHOST__ && (window.__MINIGHOST__.ready() || window.__MINIGHOST__.error()), null, { timeout: 120000 });
};
let failed = 0;
const check = (name, ok, extra) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); };
const ev = (fn, arg) => p.evaluate(fn, arg);
const shot = async (n) => { if (shots) { await ev(() => window.__MINIGHOST__.render()); await p.waitForTimeout(80); await p.screenshot({ path: shots + '/' + n + '.png' }); } };

// Начальное состояние части: свечи и колокол уже позади, буквы — по необходимости.
const install = async (seed) => {
await ev(() => {
  const m = window.__MINIGHOST__, g = m.game; m.setManual(true); m.start(); m.advance(1);
  // Подойти к точке по-настоящему: перебираем позиции вокруг и смотрим, попадает ли она в прицел.
  window.reach = (id) => {
    const h = g.world.hotspots.find((x) => x.id === id);
    if (!h) return { ok: false, why: 'нет точки' };
    for (const r of [1.5, 1.1, 1.9, 0.8, 2.3]) for (let a = 0; a < 16; a++) {
      const x = h.point[0] + Math.cos(a * Math.PI / 8) * r, z = h.point[2] + Math.sin(a * Math.PI / 8) * r;
      m.teleport(x, z); m.advance(0.05);
      if (Math.hypot(g.player.x - x, g.player.z - z) > 0.05) continue;
      m.lookAt(...h.point); m.advance(0.05); m.lookAt(...h.point);
      if (g.currentTarget && g.currentTarget.id === id) return { ok: true, prompt: g.interactions.getPrompt(g.currentTarget) };
    }
    return { ok: false, why: 'не попадает в прицел', room: g.currentRoom, target: g.currentTarget && g.currentTarget.id };
  };
  window.use = (id) => { const r = window.reach(id); if (r.ok) { g.interactCurrent(); m.advance(0.1); } return r; };
  window.talkAll = () => { let n = 0; while (g.quest.dialogue.isOpen && n++ < 30) { g.quest.dialogue.advance(); m.advance(0.05); } return n; };
});
if (seed) await ev((letters) => {
  const g = window.__MINIGHOST__.game, d = g.state.data;
  for (const r of ['library', 'dining', 'kitchen', 'chapel', 'orangery']) d.candles[r] = true;
  d.quietHour = true; d.endingSeen = true; d.flags.swingPushed = true;
  if (letters) d.letters = ['scribe', 'lady', 'cook', 'organist', 'gardener', 'child'];
  g.state.save(true); g._applyStateToWorld(); window.__MINIGHOST__.advance(1);
}, seed === 'letters');
};
await boot();
let r;
if (PART === 'night') {
await install();
r = await ev(() => window.use('tower-lock'));
check('замок башни доступен с начала', r.ok, r);
check('замок открывает окно', await ev(() => window.__MINIGHOST__.game.mode === 'lock'));
await shot('lock');
check('неверное имя отклонено', await ev(() => { const q = window.__MINIGHOST__.game.quest; q.lock.submit(); return !q.data.towerOpen; }));
check('угаданное имя без букв не открывает', await ev(() => { const q = window.__MINIGHOST__.game.quest; q.lock.value = [0, 1, 2, 3, 4, 5]; q.lock.submit(); const ok = !q.data.towerOpen; q.closeLock(); return ok && window.__MINIGHOST__.game.mode === 'play'; }));

for (const room of ['library', 'dining', 'kitchen', 'chapel', 'orangery']) { r = await ev((id) => window.use(id + '-candle'), room); check('свеча ' + room, r.ok, r); }
await ev(() => window.__MINIGHOST__.advance(16));
r = await ev(() => window.use('hall-bell')); check('колокол', r.ok, r);
await ev(() => window.__MINIGHOST__.advance(6));
check('финал «Тихий час»', await ev(() => { const g = window.__MINIGHOST__.game; return g.mode === 'ending' && g.state.data.quietHour && !g.state.data.dawn; }));
await ev(() => { const m = window.__MINIGHOST__; m.game.stayAfterEnding(); m.advance(3); });

r = await ev(() => window.use('orangery-swing')); check('качели зовут малыша', r.ok, r);
await ev(() => window.__MINIGHOST__.advance(18));
}
if (PART === 'letters') {
await install('candles');
r = await ev(() => window.use('talk-keykeeper')); check('Ключник отвечает', r.ok, r); await ev(() => window.talkAll());
r = await ev(() => window.use('cellar-lever')); check('засов погреба', r.ok && await ev(() => window.__MINIGHOST__.game.state.data.cellarOpen), r);

const pairs = [['scribe', 'quill'], ['lady', 'ring'], ['cook', 'salt'], ['organist', 'score'], ['gardener', 'seed'], ['child', 'horse']];
for (const [ghost, item] of pairs) {
  r = await ev((id) => { const x = window.use('talk-' + id); window.__MINIGHOST__.advance(1); return x; }, ghost);
  check(ghost + ': разговор', r.ok && await ev(() => window.__MINIGHOST__.game.quest.dialogue.isOpen), r);
  await shot('talk-' + ghost);
  await ev(() => window.talkAll());
  r = await ev((id) => window.use('item-' + id), item); check(item + ': взят', r.ok, r);
  r = await ev((id) => { const x = window.use('talk-' + id); window.talkAll(); return x; }, ghost);
  check(ghost + ': буква', r.ok && await ev((id) => window.__MINIGHOST__.game.state.data.letters.includes(id), ghost), r);
}
await shot('letters');

// Сохранение в середине сюжета.
await ev(() => window.__MINIGHOST__.game.state.save(true)); await boot();
check('сохранение держит шесть букв', await ev(() => window.__MINIGHOST__.game.state.data.letters.length === 6));
}
if (PART === 'dawn') {
await install('letters');
await ev(() => {
  const m = window.__MINIGHOST__, g = m.game;
  window.go = (id, x, z) => { const h = g.world.hotspots.find((q) => q.id === id); m.teleport(x, z); m.advance(0.1); m.lookAt(...h.point); m.advance(0.05); m.lookAt(...h.point); const t = g.currentTarget && g.currentTarget.id; if (t === id) { g.interactCurrent(); m.advance(0.1); } return t; };
});
r = await ev(() => window.go('tower-lock', 0, -1.7)); check('замок башни в прицеле', r === 'tower-lock', r);
check('имя «МАРТИН» открывает башню', await ev(() => { const g = window.__MINIGHOST__.game; g.quest.lock.value = [0, 1, 2, 3, 4, 5]; g.quest.lock.submit(); window.__MINIGHOST__.advance(3); return g.state.data.towerOpen && g.mode === 'play'; }));
check('в башню можно войти', await ev(() => { const m = window.__MINIGHOST__, g = m.game; m.teleport(0, -2); m.advance(0.1); m.lookAt(0, 1.6, -9); m.teleport(0, -4.6); m.advance(1); return g.currentRoom === 'observatory'; }));
await shot('tower');
r = await ev(() => { for (const [x, z] of [[0, -12.4], [0.6, -12.6], [-0.6, -12.6], [0, -12.0], [0, -11.4], [1, -12.4]]) { const t = window.go('observatory-candle', x, z); if (t === 'observatory-candle') return t; } return window.__MINIGHOST__.game.currentTarget; });
check('шестая свеча зажжена', r === 'observatory-candle' && await ev(() => window.__MINIGHOST__.game.state.data.sixth), r);
await ev(() => window.__MINIGHOST__.advance(4));
r = await ev(() => { for (const [x, z] of [[4.2, -1.3], [3.6, -1.4], [4.8, -1.4], [3.2, -1.6], [5.2, -1.7]]) { const t = window.go('hall-bell', x, z); if (t === 'hall-bell') return t; } return window.__MINIGHOST__.game.currentTarget; });
check('колокол доступен второй раз', r === 'hall-bell', r);
await ev(() => window.__MINIGHOST__.advance(6)); await shot('dawn-cast');
await ev(() => window.__MINIGHOST__.advance(4)); await shot('dawn-light');
await ev(() => window.__MINIGHOST__.advance(7));
check('финал «Рассвет»', await ev(() => { const g = window.__MINIGHOST__.game; return g.mode === 'ending' && g.state.data.dawn; }));
await p.waitForTimeout(700); await shot('ending-dawn');
await ev(() => { const m = window.__MINIGHOST__; m.game.stayAfterEnding(); m.advance(3); m.teleport(-4.5, 1.8); m.lookAt(3, 1.6, -2); });
await shot('dawn-hall');
}
check('нет ошибок страницы', errors.length === 0, errors);
await b.close();
console.log(failed ? 'ПРОВАЛЕНО: ' + failed : 'Все проверки пройдены');
process.exit(failed ? 1 : 0);
