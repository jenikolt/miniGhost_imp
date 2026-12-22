// miniGhost · js/game/session.js
// Семантический блок «сценарий сеанса»: титул → игра, пауза, журнал, записки,
// финальный кинематик и возврат в меню. Методы миксуются в Game.prototype и
// работают с его состоянием (this), поэтому игровое ядро остаётся компактным.
import { NOTES, PLAYER } from '../core/config.js';
import { hasProgress } from '../core/state.js';
import { QUIET_HOOK } from '../core/story.js';

class GameSession {
  startFromTitle() {
    if (this.mode !== 'title' || this._starting) return;
    this._starting = true;
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    this._pausedAt = 0;
    this._unlockAudio();
    const resuming = !!this.state.hasSave && hasProgress(this.state.data);
    if (resuming) {
      this.state.resume();
      this.elapsed = Number(this.state.data.elapsed) || 0;
      this.ghosts.clear();
    } else {
      this.state.newGame();
      this.elapsed = 0;
      this.ghosts.clear();
      if (this.cat && this.cat.reset) this.cat.reset();
      if (this.mice && this.mice.reset) this.mice.reset();
      this._seenMice.clear();
    }
    this.mode = 'play';
    this.hud.hideTitle();
    this.hud.setMode('play');
    this.input.setEnabled(true);
    this.input.requestPointerLock();
    this.player.reset(PLAYER.spawn);
    this.player.setBobEnabled(!this._reducedMotion());
    this.player.setShakeEnabled(!!this.settings.screenShake && !this._reducedMotion());
    this._applyStateToWorld();
    this.currentRoom = 'hall';
    this.state.setRoom('hall');
    this.currentTarget = null;
    this.flash = 0;
    this.ghostStrength = 0;
    this.engine.ghost = 0;
    this.engine.flash = 0;
    this.audio.setZone('hall');
    this.audio.setMusicTheme(this.state.data.dawn ? 'dawn' : null);
    if (this.settings.sound) this.audio.setEnabled(true);
    this.director.start(resuming ? 22 : 27);
    this.hud.setRoom('hall', { chapter: true });
    this.hud.setClock(this.elapsed);
    this.hud.clearToasts();
    this._refreshHud();
    this.hud.setPrompt(null);
    this._sound('uiOpen', { gain: 0.75 });
    if (resuming) {
      this.hud.toast('Дозор продолжен. Замок помнит вас.', { icon: '☾', duration: 3600 });
    } else {
      this.hud.toastIntro();
    }
    this._lastTs = performance.now();
    this._frameAccum = 0;
    this._starting = false;
    this._armLockHint();
  }

  _armLockHint() {
    clearTimeout(this._lockHintTimer);
    this._lockHintTimer = setTimeout(() => {
      if (this.mode === 'play' && !this.manual && window.__MINIGHOST_NO_LOCK__ !== true && this.input && !this.input.touchMode && !this.input.pointerLocked && !this._lockHintShown) {
        this._lockHintShown = true;
        this.hud.toast('Захват мыши недоступен: зажмите ЛКМ и ведите мышью, чтобы осматриваться. Стрелки тоже работают.', {
          icon: '☼', duration: 5200,
        });
      }
    }, 900);
  }

  _resumeAfterModal() {
    if (this.mode !== 'play') return;
    this.input.setEnabled(true);
    this.hud.setCrosshairVisible(true);
    this._lastTs = performance.now();
    this._frameAccum = 0;
    this._wakeAudio();
    this.input.requestPointerLock();
    this._armLockHint();
    this.refreshPrompt();
  }

  pauseGame() {
    if (this.mode !== 'play') return;
    this.mode = 'pause';
    this._pausedAt = performance.now();
    clearTimeout(this._lockHintTimer);
    this.input.setEnabled(false);
    this.input.exitPointerLock();
    this.hud.setPrompt(null);
    this.hud.clearChapter();
    this._sound('uiOpen', { gain: 0.8 });
    this.menu.openPause({
      settings: this.settings, data: this.state.data,
      summary: { ...this.state.getDerived(), elapsed: this.elapsed },
    });
  }

  closePauseMenu() {
    if (this.mode !== 'pause') return;
    this.menu.close();
    this.mode = 'play';
    this._sound('uiClose', { gain: 0.8 });
    this._resumeAfterModal();
  }

  _menuCloseRequested() {
    if (this.mode === 'pause') this.closePauseMenu();
    else if (this.mode === 'help') this.closeHelp();
  }

  openHelp() {
    if (this.mode !== 'title' && this.mode !== 'pause') return;
    this._helpReturn = this.mode;
    this.mode = 'help';
    if (this._helpReturn === 'pause') {
      this.menu.openHelp();
    } else {
      this.menu.openHelp();
    }
    this._sound('uiOpen', { gain: 0.7 });
  }

  closeHelp() {
    if (this.mode !== 'help') return;
    const ret = this._helpReturn || 'title';
    this.menu.close();
    this._sound('uiClose', { gain: 0.7 });
    if (ret === 'pause') {
      this.mode = 'play';
      this.pauseGame();
    } else {
      this.mode = 'title';
    }
  }

  // ---- Журнал и записки -------------------------------------------------------
  openJournal(tab = 'goal', opts = {}) {
    if (this.mode === 'pause') {
      this.menu.close();
    } else if (this.mode !== 'play') {
      return;
    }
    this.mode = 'journal';
    this._journalTab = tab;
    clearTimeout(this._lockHintTimer);
    this.input.setEnabled(false);
    this.input.exitPointerLock();
    this.hud.setPrompt(null);
    this.hud.clearChapter();
    this._sound('uiOpen', { gain: 0.8 });
    this.journal.open(this.state.data, tab);
  }

  closeJournal() {
    if (this.mode !== 'journal') return;
    this.journal.close();
    this.mode = 'play';
    this._sound('uiClose', { gain: 0.8 });
    this.hud.setCrosshairVisible(true);
    this._resumeAfterModal();
  }

  _noteFromJournal(id) {
    if (this.mode !== 'journal') return;
    this._journalTab = this.journal.tab || 'notes';
    this.journal.close();
    this._openNote(id, { returnTo: 'journal', reRead: true });
  }

  // Вызывается из interactions.js: показать записку, поставить симуляцию на паузу.
  readNote(id, opts = {}) {
    if (this.mode !== 'play' && this.mode !== 'journal') return;
    this._openNote(id, { returnTo: this.mode === 'journal' ? 'journal' : 'play', reRead: !!opts.reRead });
  }

  _openNote(id, { returnTo = 'play', reRead = false } = {}) {
    const note = NOTES[id];
    if (!note) return;
    this._noteReturnTo = returnTo;
    if (this.mode === 'play') {
      this.input.setEnabled(false);
      this.input.exitPointerLock();
    }
    this.mode = 'note';
    this.hud.setPrompt(null);
    this.hud.clearChapter();
    if (!reRead) this._sound('notePickup', { gain: 0.45 });
    this.hud.showNote(note, { reRead: !!reRead });
    this._sound('uiOpen', { gain: 0.6 });
  }

  closeNote() {
    if (this.mode !== 'note') return;
    this.hud.hideNote();
    this._sound('uiClose', { gain: 0.6 });
    const ret = this._noteReturnTo;
    this._noteReturnTo = 'play';
    if (ret === 'journal') {
      this.mode = 'journal';
      this.journal.open(this.state.data, this._journalTab || 'notes');
    } else {
      this.mode = 'play';
      this._resumeAfterModal();
    }
  }

  resetTitleSave() {
    if (this.mode !== 'title') return;
    this.state.clearSave();
    window.location.reload();
  }

  returnToTitle() {
    if (!(this.mode === 'pause' || this.mode === 'journal' || this.mode === 'note' || this.mode === 'ending')) return;
    this._closeAllModals();
    this.state.data.elapsed = this.elapsed;
    this.state.data.room = 'hall';
    this.state.save(true);
    this.ghosts.clear();
    this.director.stop();
    this.input.setEnabled(false);
    this.input.exitPointerLock();
    this.currentTarget = null;
    this.player.reset(PLAYER.spawn);
    this.currentRoom = 'hall';
    this.mode = 'title';
    this.audio.setZone('hall');
    this.hud.clearTransient();
    this.hud.setCatStatus({ text: 'Сторожит мышей', mood: 'calm' });
    this.hud.showTitle({
      hasSave: hasProgress(this.state.data) && this.state.data.started,
      summary: this.state.summary(), quietHour: !!this.state.data.quietHour,
    });
    this.hud.setSound(!!this.settings.sound);
    this._titleAccum = 0;
    this._updateTitle(0.016);
    this._renderFrame();
    this._sound('uiClose', { gain: 0.7 });
  }

  _closeAllModals() {
    if (this.journal) this.journal.close();
    if (this.menu) this.menu.close();
    if (this.hud) this.hud.hideNote();
    if (this.hud) this.hud.closeEnding(true);
    this._cinematic = null;
  }

  restartNewGame() {
    this._closeAllModals();
    try {
      this.state.newGame();
      this.state.save(true);
      this.audio.setEnabled(false);
    } catch (e) { /* noop */ }
    window.location.reload();
  }

  // ====================== ВВОД =================================================
  _onLockChange(locked) {
    if (!locked && this.mode === 'play') {
      // Браузер отпустил мышь (Esc или потеря фокуса) — это пауза.
      this.pauseGame();
    }
  }

  _onKey(code, event) {
    if (!event) return;
    if (event.repeat) return;
    if (code === 'Escape') { this._handleEscape(); return; }
    switch (this.mode) {
      case 'title':
        if ((code === 'Enter' || code === 'NumpadEnter') && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) {
          event.preventDefault();
          this.startFromTitle();
        }
        break;
      case 'play':
        if (code === 'KeyE') this.interactCurrent();
        else if (code === 'KeyJ') this.openJournal('goal');
        else if (code === 'KeyM') this.openJournal('rooms');
        else if (code === 'KeyF') this.toggleLantern();
        break;
      case 'journal':
        if (code === 'KeyJ' || code === 'Tab') this.closeJournal();
        else if (code === 'KeyM') {
          this.journal.setTab('rooms');
          this._sound('uiClick', { gain: 0.6 });
        }
        break;
      case 'lock':
        if (this.quest.lock.key(code)) event.preventDefault();
        break;
      case 'pause':
        if (code === 'KeyJ') { this.openJournal('goal', { fromPause: true }); }
        break;
      case 'ending':
        // Enter/Space по сфокусированной кнопке обработает сама кнопка.
        break;
      default:
        break;
    }
  }

  _handleEscape() {
    switch (this.mode) {
      case 'lock': this.quest.closeLock(); break;
      case 'play': this.pauseGame(); break;
      case 'journal': this.closeJournal(); break;
      case 'note': this.closeNote(); break;
      // Если Esc только что отпустил захват мыши, не закрываем паузу тем же нажатием.
      case 'pause': if (performance.now() - (this._pausedAt || 0) > 220) this.closePauseMenu(); break;
      case 'help': this.closeHelp(); break;
      case 'ending': this.stayAfterEnding(); break;
      default: break;
    }
  }

  interactCurrent() {
    if (this.mode === 'play' && this.quest && this.quest.dialogue.isOpen) { this.quest.dialogue.advance(); return; }
    if (this.mode !== 'play' || !this.currentTarget) return;
    const target = this.currentTarget;
    this._unlockAudio();
    this.interactions.interact(target);
    this._refreshHud();
  }

  // ====================== ФИНАЛЬНЫЙ КИНЕМАТИК ===================================
  startEndingSequence(opts = {}) {
    if (this.mode !== 'play') return;
    if (this.quest) this.quest.dialogue.close();
    this.mode = 'cinematic';
    this.input.setEnabled(false);
    this.input.exitPointerLock();
    this.hud.setPrompt(null);
    this.hud.setCrosshairVisible(false);
    this.hud.clearChapter();
    this.hud.clearTransient();
    this.director.stop();
    this.ghostStrength = 0;
    this._cinematic = opts.dawn ? { t: 0, spawned: false, duration: 15, aim: true, dawn: true } : { t: 0, spawned: false, duration: 4.6, aim: true };
    this.ghosts.clear({ residents: true });
    this.player.vx = 0; this.player.vz = 0;
    this.audio.setZone('hall');
    this._sound('chime', { gain: 0.55 });
  }

  _updateCinematic(dt) {
    const c = this._cinematic;
    if (!c) return;
    c.t += dt;
    if (c.dawn) { this._updateDawnCinematic(c, dt); return; }
    if (!c.spawned && c.t >= 0.12) {
      c.spawned = true;
      // Прощальный круг призраков в галерее: те, кто был рядом всю ночь.
      const finale = [
        ['scribe', -3.85, 0.5, 5.6], ['child', -2.35, 0.4, 6.0],
        ['lady', -0.85, 0.85, 5.8], ['organist', 1.15, 0.7, 5.7],
      ];
      for (const [id, x, z, duration] of finale) {
        try { this.ghosts.spawn(id, { x, z, duration, facePlayer: true }); } catch (e) { /* noop */ }
      }
      if (this.settings.sound) this._sound('ghostAppear', { gain: 0.35 });
    }
    if (c.aim) {
      // Плавно переводим взгляд в центр галереи, к гостям.
      this.player.aimAt(0.25, 1.28, 0.25, 2.2, dt);
      if (c.t > 2.2) c.aim = false;
    }
    if (c.t >= c.duration) {
      this._cinematic = null;
      this.mode = 'ending';
      this.hud.setCatStatus({ text: 'Спит у очага', mood: 'sleepy' });
      this.hud.showEnding(this.state.summary());
    }
  }

  // Истинный финал: хранители выходят в галерею, Мартин вспоминает себя, окна светлеют.
  _updateDawnCinematic(c, dt) {
    if (!c.spawned && c.t > 0.3) {
      c.spawned = true;
      this.flash = Math.max(this.flash, 0.25);
      // Полукруг в центре галереи; камера отходит к западу и смотрит на них.
      const cast = [['wanderer', 0.6, 0.0], ['child', -0.35, 1.15], ['scribe', 1.5, -1.55], ['lady', 1.5, 1.6], ['cook', 2.9, -1.35], ['gardener', 2.9, 1.45], ['organist', 4.2, -0.75], ['keykeeper', 4.3, 0.85], ['stargazer', 5.4, 0.1]];
      for (const [id, x, z] of cast) this.ghosts.spawn(id, { x, z, yaw: Math.atan2(-3.7 - x, 0.15 - z), resident: true, facePlayer: true });
      this._sound('ghostAppear', { gain: 0.35 });
    }
    const p = this.player, k = 1 - Math.exp(-1.6 * dt);
    p.x += (-3.7 - p.x) * k; p.z += (0.15 - p.z) * k;
    p.aimAt(1.6, 1.45, 0.05, 2.4, dt);
    if (c.t > 3 && !c.sun) { c.sun = true; this.quest.setDawn(1); this._sound('starChime', { gain: 0.5 }); }
    if (c.sun && this.ghosts.setTint) {
      const g = Math.min(1, (c.t - 3) / 6);
      for (const id of this.ghosts.residentIds) this.ghosts.setTint(id, id === 'wanderer' ? g : g * 0.7);
    }
    if (c.t > 6 && !c.joy) { c.joy = true; for (const id of this.ghosts.residentIds) this.ghosts.setEmotion(id, 'joy'); }
    if (c.t > 11.5 && !c.gone) { c.gone = true; for (const id of [...this.ghosts.residentIds]) this.ghosts.remove(id, { fade: true }); this._sound('ghostVanish', { gain: 0.3 }); }
    if (c.t >= c.duration) {
      this._cinematic = null;
      this.state.finishDawn();
      this.quest.refresh();
      this.mode = 'ending';
      this.hud.setCatStatus({ text: 'Встречает утро', mood: 'content' });
      this.hud.showEnding(this.state.summary());
    }
  }

  stayAfterEnding() {
    if (this.mode !== 'ending') return;
    this.hud.closeEnding(true);
    this.hud.setMode('play');
    this.mode = 'play';
    this.ghosts.clear();
    this.director.stop();
    this.currentTarget = null;
    this.hud.clearTransient();
    this.hud.setRoom(this.currentRoom, { chapter: false });
    if (this.state.data.dawn) this.hud.toast('Утро. Замок впервые отбрасывает тени в другую сторону.', { icon: '☀', tone: 'good', duration: 5200 });
    else this.hud.toast(QUIET_HOOK, { icon: '◌', tone: 'ghost', duration: 7200 });
    if (!this.state.data.dawn) this.hud.toast('Тихий час. В замке тихо — только свечи, сонный Уголёк и вы.', {
      icon: '☾', duration: 4400,
    });
    this._refreshHud();
    this._resumeAfterModal();
  }

}

// Переносим методы на прототип Game. Конструктор не переносим.
export const sessionMethods = {};
for (const name of Object.getOwnPropertyNames(GameSession.prototype)) {
  if (name === 'constructor') continue;
  sessionMethods[name] = GameSession.prototype[name];
}
export { GameSession };
