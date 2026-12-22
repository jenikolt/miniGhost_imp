// miniGhost · js/game/debug.js
// Методы Game для QA и отладки: ручной шаг времени, телепорт, сводка состояния, освобождение ресурсов.
import { disposeHeroModels } from '../art/heroes.js';
import { clamp } from '../world/kit.js';

export const debugMethods = {
  // Ручное продвижение симуляции для QA (без rAF и без реальных задержек).
  advance(seconds = 0.1, opts = {}) {
    const fps = Math.max(10, Math.min(120, opts.fps || 30));
    let left = Math.max(0, Math.min(60, Number(seconds) || 0));
    const step = 1 / fps;
    while (left > 1e-6) {
      const dt = Math.min(step, left);
      if (this.mode === 'play' || this.mode === 'cinematic') this._simulate(dt);
      else if (this.mode === 'title') this._updateTitle(dt);
      else if (this.mode === 'ending') { /* ждём действий игрока */ }
      left -= dt;
    }
    if (opts.render !== false) this._renderFrame();
    return this.mode;
  },

  setManual(on) {
    this.manual = !!on;
    if (on) {
      this.input.setEnabled(this.mode === 'play');
      clearTimeout(this._lockHintTimer);
    } else {
      this.input.setEnabled(this.mode === 'play');
      this._lastTs = performance.now();
      this._frameAccum = 0;
      if (this.mode === 'play') this.input.requestPointerLock();
    }
  },

  // Целевая точка для QA/отладки: перевести игрока и навести взгляд.
  teleport(x, z, yaw = 0, pitch = 0) {
    this.player.teleport(x, z, yaw, pitch);
    const room = this.player.currentRoom();
    if (room !== this.currentRoom) {
      this._onEnterRoom(room);
    } else {
      this.currentRoom = room;
    }
    this._refreshHud();
  },

  lookAt(x, y, z) {
    const p = this.player;
    const dx = x - p.x, dy = y - p.eye, dz = z - p.z;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.18, 1.18);
    p._applyCamera(0, 0, 0);
  },

  info() {
    if (!this.engine) return { ready: this._ready, mode: this.mode, error: this._error };
    const base = this.engine.getInfo();
    const data = this.state ? this.state.data : null;
    return {
      ready: this._ready, mode: this.mode, manual: this.manual,
      elapsed: Math.round(this.elapsed * 10) / 10, currentRoom: this.currentRoom,
      target: this.currentTarget ? this.currentTarget.id : null,
      ghostStrength: Math.round(this.ghostStrength * 100) / 100,
      audio: this.audio && this.audio.info ? this.audio.info : null,
      world: this.world ? this.world.stats : null,
      heroes: this.heroPlacement ? this.heroPlacement.placed.map((p) => p.key) : [],
      heroInfo: this.heroInfo || [],
      heroErrors: this.heroErrors || [],
      roomsVisible: this.visibility ? this.visibility.info().visible : [],
      entities: {
        ghosts: this.ghosts ? this.ghosts.getActiveIds() : [],
        cat: this.cat && this.cat.getPosition ? this._vecInfo(this.cat.getPosition(this._catPos)) : null,
        miceOut: this.mice && this.mice.getMice ? this.mice.getMice().filter((m) => m.state !== 'hidden').length : 0,
      },
      content: data ? {
        candles: this.state.candlesLit, ghosts: this.state.ghostsCount, notes: this.state.notesCount,
        visited: Object.values(data.visited).filter(Boolean).length, quietHour: !!data.quietHour,
        hasCheese: !!data.hasCheese, catFed: !!data.flags.catFed, catPets: data.counters.catPets,
      } : null,
      perf: base,
      gl: this.engine.glInfo,
    };
  },

  _vecInfo(v) { return v ? { x: Math.round(v.x * 100) / 100, z: Math.round(v.z * 100) / 100 } : null; },

  dispose() {
    cancelAnimationFrame(this._raf);
    clearTimeout(this._lockHintTimer);
    if (this.input) this.input.detach();
    if (this.ghosts) this.ghosts.dispose();
    if (this.heroPlacement) disposeHeroModels(this.heroPlacement.group);
    if (this.cat && this.cat.dispose) this.cat.dispose();
    if (this.mice && this.mice.dispose) this.mice.dispose();
    if (this.audio) this.audio.dispose();
    if (this.engine) this.engine.dispose();
    if (this._onResize) { window.removeEventListener('resize', this._onResize); window.removeEventListener('orientationchange', this._onResize); clearTimeout(this._resizeTimer); }
    if (this._onVisibility) document.removeEventListener('visibilitychange', this._onVisibility);
    if (this._onPageHide) window.removeEventListener('pagehide', this._onPageHide);
    if (this._onMotionPreference && this._media) this._media.removeEventListener('change', this._onMotionPreference);
  },
};
