// miniGhost · tools/qa-suites.mjs
// Дополнительные QA-наборы: автономный standalone, производительность/CPU и адаптивность титула.
// Вынесены из tools/qa.mjs, чтобы каждый QA-скрипт оставался компактным.
// Контекст (say, check, makePage, loadGame, A, shot, report, ...) передаёт tools/qa.mjs.

// ============================================================================================
// 11. Производительность и нагрузка CPU (реальный rAF, короткие выборки)
// ============================================================================================
export async function runPerf(ctx) {
  const { say, check, makePage, loadGame, A, INDEX_URL, cpuTimes, round, report } = ctx;
  say('\n=== 11. Реальная производительность и нагрузка CPU (headless Chrome, 1440×900) ===');
  const { context, page } = await makePage('perf');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  await loadGame(page, INDEX_URL);
  await page.waitForTimeout(600);

  // Титул: 1.6 с покоя (титул рендерит ~25 к/с).
  let c0 = cpuTimes(), m0 = await metrics();
  const t0 = Date.now();
  await page.waitForTimeout(1600);
  let c1 = cpuTimes(), m1 = await metrics();
  const titleWall = (Date.now() - t0) / 1000;
  const titleCpuPct = 100 * (1 - (c1.idle - c0.idle) / Math.max(1, c1.total - c0.total));
  const titleBusyCores = ((c1.total - c1.idle) - (c0.total - c0.idle)) / (titleWall * 1000);

  // Игра: старт, затем 3.5 с реального rAF.
  await page.locator('#startBtn').click();
  await page.waitForTimeout(1500);
  // Считаем реально отрисованные кадры (engine.frameCount), а не vsync-колбэки монитора.
  await page.evaluate(() => { window.__qaFrameStart = window.__MINIGHOST__.game.engine.frameCount; });
  c0 = cpuTimes(); m0 = await metrics();
  const p0 = Date.now();
  await page.waitForTimeout(3500);
  const infoPeak = await A.info(page);
  const frames = await page.evaluate(() => window.__MINIGHOST__.game.engine.frameCount - window.__qaFrameStart);
  const renderer = (infoPeak.gl && infoPeak.gl.renderer) || 'unknown';
  const software = /swiftshader|llvmpipe|software/i.test(renderer);
  c1 = cpuTimes(); m1 = await metrics();
  const playWall = (Date.now() - p0) / 1000;
  const cpuPct = 100 * (1 - (c1.idle - c0.idle) / Math.max(1, c1.total - c0.total));
  const busyCores = ((c1.total - c1.idle) - (c0.total - c0.idle)) / (playWall * 1000);
  const dm = {}; for (const k of Object.keys(m1)) dm[k] = m1[k] - (m0[k] || 0);
  const perf = {
    renderer, software, fpsGate: software ? 12 : 30,
    title: { wallSec: round(titleWall, 2), cpuPctHost: round(titleCpuPct), busyCores: round(titleBusyCores, 2), taskMsPerSec: round(dm.TaskDuration ? 0 : 0) },
    play: {
      wallSec: round(playWall, 2), frames, rafFps: round(frames / playWall), engineFps: infoPeak.perf.fps, engineFrameMs: infoPeak.perf.frameMs,
      qualityMode: infoPeak.perf.mode, buffer: infoPeak.perf.width + 'x' + infoPeak.perf.height, autoIndex: infoPeak.perf.autoIndex,
      calls: infoPeak.perf.calls, triangles: infoPeak.perf.triangles,
      cpuPctHost: round(cpuPct), busyCores: round(busyCores, 2), cores: c0.cores,
      taskMsPerSec: round(dm.TaskDuration / playWall), scriptMsPerSec: round(dm.ScriptDuration / playWall), layoutMsPerSec: round(dm.LayoutDuration / playWall),
      jsHeapMB: round((await metrics()).JSHeapUsedSize / 1048576, 1),
      audioVoices: infoPeak.audio ? infoPeak.audio.voices : null,
    },
    note: software ? 'SwiftShader: программный рендер на CPU (стресс-режим --software); на реальной видеокарте нагрузка ниже.' : 'Headless Chrome с аппаратным GPU (ANGLE). Замеры короткие (1.6 с титул, 3.5 с игра), браузер закрывается сразу после.',
  };
  report.perf = perf;
  say('  CPU (весь хост, ' + c0.cores + ' ядер): титул ' + perf.title.cpuPctHost + '% (' + perf.title.busyCores + ' ядра), игра ' + perf.play.cpuPctHost + '% (' + perf.play.busyCores + ' ядра)');
  say('  Рендерер: ' + renderer.slice(0, 86));
  say('  Игра: ' + perf.play.rafFps + ' кадров/с (реально отрисовано), движок ' + perf.play.engineFps + ' fps / ' + perf.play.engineFrameMs + ' мс, буфер ' + perf.play.buffer + ', вызовов ' + perf.play.calls + ', треугольников ' + perf.play.triangles + ', комнат в кадре: ' + infoPeak.roomsVisible.join('+'));
  say('  Main-thread: task ' + perf.play.taskMsPerSec + ' мс/с, script ' + perf.play.scriptMsPerSec + ' мс/с, layout ' + perf.play.layoutMsPerSec + ' мс/с, JS heap ' + perf.play.jsHeapMB + ' МБ');
  check('Реальный темп кадров играбелен: ≥ ' + (software ? '12' : '30') + ' кадров/с (' + (software ? 'SwiftShader' : 'GPU') + ')', perf.play.rafFps >= perf.fpsGate, perf.play.rafFps + ' fps, буфер ' + perf.play.buffer + ', ' + renderer.slice(0, 58));
  check('Авто-качество удерживает внутренний буфер ≤ 270p при нагрузке', perf.play.buffer.endsWith('x270') || perf.play.buffer.endsWith('x216') || perf.play.buffer.endsWith('x180'), perf.play.buffer + ' (autoIndex=' + perf.play.autoIndex + ')');
  check('Основной поток браузера не перегружен: task < 550 мс/с, script < 300 мс/с', perf.play.taskMsPerSec < 550 && perf.play.scriptMsPerSec < 300, 'task ' + perf.play.taskMsPerSec + ', script ' + perf.play.scriptMsPerSec);
  check('Нагрузка на CPU умеренная для текущего рендера (не более 85% всех ядер)', perf.play.cpuPctHost < 85, perf.play.cpuPctHost + '% хоста, ' + perf.play.busyCores + ' ядра');
  check('Память JS в норме (< 220 МБ)', perf.play.jsHeapMB < 220, perf.play.jsHeapMB + ' МБ');
  check('Звуковой движок не копит голоса (< 28 sfx)', perf.play.audioVoices === null || perf.play.audioVoices < 28, 'voices=' + perf.play.audioVoices);
  await context.close();
}

// ============================================================================================
// 12. Адаптивность титула (1280×720 и 390×844) — без игрового процесса
// ============================================================================================
export async function runResponsive(ctx) {
  const { say, check, makePage, loadGame, shot, INDEX_URL } = ctx;
  say('\n=== 12. Титульный экран на 1280×720 и 390×844 ===');
  const { context, page } = await makePage('responsive');
  await loadGame(page, INDEX_URL);
  const desk = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight,
    start: (() => { const r = document.getElementById('startBtn').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; })(),
    logoVisible: !!document.querySelector('.title-logo') && getComputedStyle(document.querySelector('.title-logo')).visibility !== 'hidden',
  }));
  check('1280×720: титул без горизонтальной прокрутки, кнопка старта в кадре', desk.sw <= desk.iw + 1 && desk.start.x >= 0 && desk.start.right <= desk.iw && desk.start.bottom <= desk.ih && desk.logoVisible, JSON.stringify(desk.start));
  await shot(page, 'title-1280x720');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(420);
  const mob = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight,
    start: (() => { const r = document.getElementById('startBtn').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; })(),
    overflow: [...document.querySelectorAll('#titleScreen *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 2 || r.left < -2); }).length,
    helpBtn: (() => { const r = document.getElementById('titleHelpBtn').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
    canvas: (() => { const c = document.getElementById('stage'); return { w: c.width, h: c.height }; })(),
  }));
  check('390×844: титул адаптируется без горизонтального переполнения', mob.sw <= mob.iw + 1 && mob.start.x >= 0 && mob.start.right <= mob.iw && mob.start.w > 250 && mob.overflow === 0, JSON.stringify({ startW: mob.start.w, overflow: mob.overflow, canvas: mob.canvas }));
  await shot(page, 'title-mobile');
  await context.close();
}


// ============================================================================================
// 10. Автономный miniGhost-standalone.html
// ============================================================================================
export async function runStandalone(ctx) {
  const { say, check, makePage, loadGame, A, shot, INDEX_URL, STANDALONE_URL, useHotspot, report } = ctx;
  say('\n=== 10. Автономный miniGhost-standalone.html (один файл, без сети) ===');
  const { context, page, net } = await makePage('standalone');
  report.targets = report.targets || {};
  report.targets.standalone = {};
  await loadGame(page, STANDALONE_URL);
  const boot = await page.evaluate(() => ({
    info: window.__MINIGHOST__.info(), dom: window.__MINIGHOST__.dom(),
    externalScripts: [...document.scripts].filter((s) => s.src).length,
    externalStyles: [...document.querySelectorAll('link[rel="stylesheet"]')].length,
    resources: performance.getEntriesByType('resource').map((r) => r.name),
    inlineStyleBytes: [...document.querySelectorAll('style')].reduce((s, e) => s + (e.textContent || '').length, 0),
    title: document.title,
  }));
  check('Standalone открывается по file:// как один файл', boot.info.ready && boot.dom.mode === 'title' && boot.title.includes('miniGhost'));
  check('В standalone нет внешних скриптов и стилей', boot.externalScripts === 0 && boot.externalStyles === 0 && boot.inlineStyleBytes > 10000, 'inline CSS ' + Math.round(boot.inlineStyleBytes / 1024) + ' КБ');
  check('Standalone: ни одного http(s)-запроса; из file:// — только сам документ', net.http.length === 0 && net.file.length <= 1, 'http=' + net.http.length + ', file=' + net.file.length + ' (' + net.file.map((u) => u.split('/').pop()).join(',') + ')');
  check('Standalone: WebGL2 и 5 Blender-моделей на месте', boot.info.gl.webgl2 === true && boot.info.heroes.length === 5 && boot.info.heroErrors.length === 0);
  await shot(page, 'standalone-title');
  await page.locator('#startBtn').click();
  await page.waitForTimeout(350);
  await A.setManual(page, true);
  await A.advance(page, 0.35);
  await A.clear(page);
  await A.advance(page, 0.15);
  const st = { info: await A.info(page), dom: await A.dom(page) };
  check('Standalone: старт, HUD, сцена и все 5 моделей работают', st.info.mode === 'play' && st.dom.hudVisible && st.info.heroes.length === 5 && st.info.entities.ghosts.length === 0);
  await shot(page, 'standalone-hall');
  // Одна свеча и записка в standalone.
  await A.clearGhosts(page);
  const c = await useHotspot(page, 'library-candle');
  check('Standalone: взаимодействие работает (свеча в библиотеке + Переписчик)', c.pressed && c.data.candles.library === true && c.ghosts.includes('scribe'), 'ghosts=' + c.ghosts.join(','));
  await A.clearGhosts(page); await A.clear(page);
  await A.clearGhosts(page);
  const t = await useHotspot(page, 'library-tome');
  check('Standalone: записки и модальное окно работают', t.dom?.noteOpen === true && t.data.notes.includes('n_margin'), 'noteOpen=' + t.dom?.noteOpen);
  await page.keyboard.press('Escape'); await page.waitForTimeout(140);
  await A.clearGhosts(page); await A.clear(page);
  report.targets.standalone = { info: await A.info(page), state: await A.data(page) };
  await context.close();
}
