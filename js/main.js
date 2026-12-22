// miniGhost · js/main.js
// Точка входа: запуск игры, понятный экран ошибки и отладочный мост для QA.
import { Game } from './game/game.js';
import { GAME, PLAYER, ROOMS } from './core/config.js';
import { hasProgress } from './core/state.js';

const FRIENDLY_ERROR = 'Не удалось запустить трёхмерную сцену. Проверьте, что браузер поддерживает WebGL2 и аппаратное ускорение включено. Можно открыть игру в свежем Chrome, Edge или Firefox.';

function showBootError(game, error) {
  const raw = error && error.message ? error.message : String(error || 'unknown');
  window.__MINIGHOST_ERROR__ = raw;
  console.error('[miniGhost] Не удалось запустить игру:', error);
  const webgl = /WEBGL|webgl|context/i.test(raw);
  const title = webgl ? 'Замку нужен WebGL' : 'Замок не открылся';
  const text = webgl ? FRIENDLY_ERROR : 'Во время загрузки что-то пошло не так. Обновите страницу. Если ошибка повторится, откройте консоль браузера — там будет подробность.';
  if (game && game.hud && game.hud.showFatalError) {
    game.hud.showFatalError(title, text);
    return;
  }
  const loader = document.getElementById('loader');
  const err = document.getElementById('loaderError');
  const retry = document.getElementById('loaderRetry');
  if (loader) loader.classList.remove('is-done');
  if (err) { err.hidden = false; err.textContent = title + '. ' + text; }
  if (retry) retry.hidden = false;
}

function installDebug(game, error) {
  const readOnlyState = () => JSON.parse(JSON.stringify(game.state.data));
  // Свободная точка рядом с hotspot: откуда удобно целиться и нажимать E (для QA).
  const standPointFor = (hotspot) => {
    const room = ROOMS[hotspot.room];
    if (!room) return null;
    const b = room.bounds;
    const [px, , pz] = hotspot.point;
    let best = null, bestScore = Infinity;
    const clearance = PLAYER.radius + 0.05;
    for (const radius of [1.35, 1.55, 1.2, 1.75, 1.95, 2.15, 2.4, 2.65]) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = px + Math.cos(a) * radius;
        const z = pz + Math.sin(a) * radius;
        if (x < b.minX + 0.36 || x > b.maxX - 0.36 || z < b.minZ + 0.36 || z > b.maxZ - 0.36) continue;
        let blocked = false;
        for (const c of game.world.colliders) {
          if (x > c.minX - clearance && x < c.maxX + clearance && z > c.minZ - clearance && z < c.maxZ + clearance) { blocked = true; break; }
        }
        if (blocked) continue;
        const score = Math.abs(radius - 1.35) * 2;
        if (score < bestScore) { bestScore = score; best = { x, z }; }
      }
    }
    return best;
  };
  const api = {
    version: GAME.version,
    game,
    ready: () => !!game._ready && !error,
    error: () => error || null,
    info: () => game.info(),
    state: () => readOnlyState(),
    derived: () => game.state.getDerived(),
    summary: () => game.state.summary(),
    advance: (seconds, opts) => game.advance(seconds, opts),
    render: () => game._renderFrame(),
    setManual: (on = true) => { game.setManual(on); return game.manual; },

    // Реальные действия через те же обработчики, что и у игрока.
    press: (code) => game._onKey(code, { repeat: false, preventDefault() {} }),
    start: () => game.startFromTitle(),
    pause: () => game.pauseGame(),
    resume: () => game.closePauseMenu(),
    openJournal: (tab = 'goal') => game.openJournal(tab),
    closeModal: () => {
      if (game.mode === 'journal') game.closeJournal();
      else if (game.mode === 'note') game.closeNote();
      else if (game.mode === 'pause') game.closePauseMenu();
      else if (game.mode === 'help') game.closeHelp();
      return game.mode;
    },
    teleport: (x, z, yaw = 0, pitch = 0) => game.teleport(x, z, yaw, pitch),
    lookAt: (x, y, z) => game.lookAt(x, y, z),
    hotspot: (id) => {
      const h = game.world.hotspots.find((item) => item.id === id);
      return h ? { id: h.id, room: h.room, point: [...h.point], verb: h.verb || '', label: h.label || '', range: h.range || 2.85 } : null;
    },
    hotspots: () => game.world.hotspots.map((h) => ({ id: h.id, room: h.room, point: [...h.point], verb: h.verb || '', label: h.label || '', range: h.range || 2.85 })),
    standPoint: (id) => { const h = game.world.hotspots.find((item) => item.id === id); return h ? standPointFor(h) : null; },
    colliders: () => game.world.colliders.map((c) => ({ minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, tag: c.tag || '' })),

    // Прямой вызов сценария предмета (для регрессий; обходит прицел, но сохраняет состояние и HUD).
    triggerHotspot: (id) => {
      if (game.mode !== 'play') return { ok: false, reason: 'mode:' + game.mode };
      const h = game.world.hotspots.find((item) => item.id === id);
      if (!h) return { ok: false, reason: 'unknown-hotspot' };
      const ok = game.interactions.interact({ type: 'hotspot', id, hotspot: h });
      game._refreshHud();
      return { ok, mode: game.mode };
    },
    interactCat: () => {
      if (game.mode !== 'play') return { ok: false, reason: 'mode:' + game.mode };
      const ok = game.interactions.interact({ type: 'cat', id: 'cat' });
      game._refreshHud();
      return { ok, mode: game.mode };
    },
    spawnGhost: (id, opts = {}) => game.ghosts.spawn(id, opts),
    clearGhosts: () => { game.ghosts.clear(); return true; },
    activeGhosts: () => game.ghosts.getActiveIds(),
    cat: () => {
      const c = game.cat;
      if (!c) return null;
      const p = c.getPosition ? c.getPosition(game._catPos) : c.position;
      return {
        x: p ? Math.round(p.x * 100) / 100 : null, z: p ? Math.round(p.z * 100) / 100 : null,
        state: (c.state || c.mode || (c.getState && c.getState().state) || null),
        hud: typeof c.getHudStatus === 'function' ? c.getHudStatus() : null,
      };
    },
    mice: () => {
      if (!game.mice) return null;
      const list = game.mice.getMice ? game.mice.getMice() : [];
      return {
        list: list.map((m) => ({ id: m.id, x: Math.round(m.x * 100) / 100, z: Math.round(m.z * 100) / 100, state: m.state })),
        colony: game.mice.getState ? game.mice.getState() : null,
      };
    },
    audio: () => (game.audio && game.audio.info ? JSON.parse(JSON.stringify(game.audio.info)) : null),
    dom: () => ({
      mode: game.mode,
      bodyMode: document.body.dataset.mode,
      hudVisible: document.getElementById('hud').classList.contains('is-visible'),
      titleHidden: document.getElementById('titleScreen').classList.contains('is-hidden'),
      loaderHidden: !!document.getElementById('loader').hidden,
      promptHidden: document.getElementById('prompt').hidden,
      promptText: document.getElementById('promptVerb').textContent + ' ' + document.getElementById('promptText').textContent,
      objectiveTitle: document.getElementById('objectiveTitle').textContent,
      locName: document.getElementById('locName').textContent,
      journalOpen: !document.getElementById('journalModal').hidden,
      noteOpen: !document.getElementById('noteModal').hidden,
      menuOpen: !document.getElementById('menuModal').hidden,
      endingOpen: !document.getElementById('endingScreen').hidden,
      toasts: [...document.querySelectorAll('#toasts .toast')].map((n) => n.textContent),
    }),
    debug: {
      giveCheese: () => game.state.takeCheese(),
      setFlag: (name, value = true) => game.state.setFlag(name, value),
    },
  };
  window.__MINIGHOST__ = api;
  return api;
}

async function boot() {
  let game = null;
  try {
    const canvas = document.getElementById('stage');
    if (!canvas) throw new Error('canvas #stage не найден');
    game = new Game(canvas);
    window.__MINIGHOST_GAME__ = game;
    await game.boot();
    installDebug(game, null);
    document.body.dataset.ready = 'true';
  } catch (error) {
    showBootError(game, error);
    if (game) {
      try {
        window.__MINIGHOST__ = installDebug(game, String(error && error.message || error));
        window.__MINIGHOST__.ready = () => false;
        window.__MINIGHOST__.error = () => String(error && error.message || error);
      } catch (inner) { /* noop */ }
    } else {
      window.__MINIGHOST__ = {
        version: GAME.version, ready: () => false,
        error: () => String(error && error.message || error),
      };
    }
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();

void [hasProgress];
