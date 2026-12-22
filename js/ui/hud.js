// miniGhost · js/ui/hud.js
// Игровой HUD, титульный экран, загрузчик, тосты, подсказка взаимодействия,
// чтение записок и финальный экран. Только DOM; игровая логика остаётся в game.js.
import { CANDLE_ROOMS, ENDING, GHOST_ORDER, INTRO_LINES, NOTE_ORDER, ROOMS } from '../core/config.js';
import { ENDING_DAWN } from '../core/story.js';
import { formatElapsed } from '../core/state.js';

function $(id) { return document.getElementById(id); }
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class Hud {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.app = $('app');
    this.hud = $('hud');
    this.hasSave = false;
    this.endingOpen = false;
    this.noteOpen = false;
    this._promptKey = '';
    this._catKey = '';
    this._clockText = '';
    this._chapterTimer = 0;
    this._chapterRemoveTimer = 0;
    this._toastTimers = new Set();
    this._lastGhostWash = -1;
    this._mode = 'loading';
    this.titleVisible = false;

    this.el = {
      loader: $('loader'), loaderBar: $('loaderBar'), loaderStep: $('loaderStep'),
      loaderNote: $('loaderNote'), loaderError: $('loaderError'), loaderRetry: $('loaderRetry'),
      fatal: $('fatalOverlay'), fatalTitle: $('fatalTitle'), fatalText: $('fatalText'), fatalRetry: $('fatalRetry'),
      title: $('titleScreen'), startBtn: $('startBtn'), startLabel: $('startBtnLabel'), startSub: $('startBtnSub'),
      titleHelpBtn: $('titleHelpBtn'), titleResetBtn: $('titleResetBtn'), titleSave: $('titleSave'),
      soundBtn: $('soundBtn'), journalBtn: $('journalBtn'), journalBadge: $('journalBadge'), menuBtn: $('menuBtn'),
      locNum: $('locNum'), locName: $('locName'), locSub: $('locSub'),
      candleCount: $('candleCount'), candleTrack: $('candleTrack'),
      objectiveTitle: $('objectiveTitle'), objectiveText: $('objectiveText'), objectiveMeta: $('objectiveMeta'),
      objectiveCat: $('objectiveCat'), catWidget: $('catWidget'), catStatus: $('catStatus'), catMood: $('catMood'),
      crosshair: $('crosshair'), prompt: $('prompt'), promptVerb: $('promptVerb'), promptText: $('promptText'),
      toasts: $('toasts'), chapter: $('chapterCard'), chapterNum: $('chapterNum'), chapterName: $('chapterName'),
      chapterTagline: $('chapterTagline'), chapterSub: $('chapterSub'),
      playTime: $('playTime'), hudHint: $('hudHint'),
      noteModal: $('noteModal'), noteKicker: $('noteKicker'), noteTitle: $('noteTitle'),
      noteSource: $('noteSource'), noteBody: $('noteBody'), noteCloseBtn: $('noteCloseBtn'), noteDoneBtn: $('noteDoneBtn'),
      ending: $('endingScreen'), endingEyebrow: $('endingEyebrow'), endingTitle: $('endingTitle'),
      endingLines: $('endingLines'), endingStats: $('endingStats'), endingFoot: $('endingFoot'),
      endingStayBtn: $('endingStayBtn'), endingRestartBtn: $('endingRestartBtn'),
    };
    this._buildCandlePips();
    this._bind();
  }

  _buildCandlePips() {
    this.el.candleTrack.textContent = '';
    this.pips = [];
    for (let i = 0; i < CANDLE_ROOMS.length; i++) {
      const pip = el('span', 'candle-pip');
      pip.dataset.room = CANDLE_ROOMS[i];
      pip.title = CANDLE_ROOMS[i];
      this.el.candleTrack.appendChild(pip);
      this.pips.push(pip);
    }
  }

  _bind() {
    const h = this.handlers;
    const click = (node, fn) => {
      if (!node) return;
      node.addEventListener('click', (event) => {
        if (node.disabled) return;
        event.preventDefault();
        fn(event);
      });
    };
    click(this.el.startBtn, () => h.onStart && h.onStart());
    click(this.el.titleHelpBtn, () => h.onTitleHelp && h.onTitleHelp());
    click(this.el.titleResetBtn, () => h.onResetSave && h.onResetSave());
    click(this.el.soundBtn, () => h.onSoundToggle && h.onSoundToggle());
    click(this.el.journalBtn, () => h.onJournal && h.onJournal('goal'));
    click(this.el.menuBtn, () => h.onMenu && h.onMenu());
    click(this.el.prompt, () => h.onPromptClick && h.onPromptClick());
    click(this.el.noteCloseBtn, () => h.onNoteClose && h.onNoteClose());
    click(this.el.noteDoneBtn, () => h.onNoteClose && h.onNoteClose());
    click(this.el.endingStayBtn, () => h.onEndingStay && h.onEndingStay());
    click(this.el.endingRestartBtn, () => h.onEndingRestart && h.onEndingRestart());
    click(this.el.loaderRetry, () => h.onFatalRetry && h.onFatalRetry());
    click(this.el.fatalRetry, () => h.onFatalRetry && h.onFatalRetry());
    const noteBackdrop = this.el.noteModal.querySelector('[data-close="note"]');
    if (noteBackdrop) noteBackdrop.addEventListener('click', () => h.onNoteClose && h.onNoteClose());
    // Клики по фону не должны уводить фокус из модального окна.
    this.el.noteModal.addEventListener('mousedown', (e) => {
      if (e.target === noteBackdrop) e.preventDefault();
    });
  }

  // ---- Загрузка и ошибки ---------------------------------------------------
  setLoadingProgress(percent, note) {
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    this.el.loaderBar.style.width = p + '%';
    this.el.loaderStep.textContent = p + '%';
    if (note) this.el.loaderNote.textContent = note;
  }

  finishLoading() {
    this.el.loader.classList.add('is-done');
    setTimeout(() => { if (this.el.loader.classList.contains('is-done')) this.el.loader.hidden = true; }, 700);
  }

  showFatalError(title, text) {
    this.el.loader.hidden = true;
    this.el.fatal.hidden = false;
    this.el.fatalTitle.textContent = title || 'Замок не открылся';
    this.el.fatalText.textContent = text || 'Не удалось запустить игру.';
  }

  // ---- Режимы --------------------------------------------------------------
  setMode(mode) {
    this._mode = mode;
    this.app.dataset.mode = mode;
    document.body.dataset.mode = mode;
    const playing = mode === 'play';
    this.hud.classList.toggle('is-visible', playing);
    this.hud.setAttribute('aria-hidden', playing ? 'false' : 'true');
    const titleVisible = mode === 'title';
    this.titleVisible = titleVisible;
    this.el.title.classList.toggle('is-hidden', !titleVisible);
    if (!playing) {
      this.el.prompt.hidden = true;
      this._promptKey = '';
    }
  }

  // ---- Титульный экран ------------------------------------------------------
  showTitle({ hasSave = false, summary = null, quietHour = false } = {}) {
    this.hasSave = hasSave;
    this.closeEnding(true);
    this.noteOpen = false;
    this.el.noteModal.hidden = true;
    this.setMode('title');
    let label = 'Начать дозор';
    let sub = 'звук включится после нажатия';
    if (hasSave && summary) {
      if (quietHour) {
        label = 'Вернуться в замок';
        sub = 'тихий час уже наступил';
      } else {
        label = 'Продолжить дозор';
        sub = 'сохранение · свечей ' + summary.candles + ' из 5';
      }
    }
    this.el.startLabel.textContent = label;
    this.el.startSub.textContent = sub;
    this.el.titleResetBtn.hidden = !hasSave;
    if (hasSave && summary) {
      const bits = [];
      bits.push('Свечей: ' + summary.candles + '/5');
      bits.push('Призраков: ' + summary.ghosts + '/' + GHOST_ORDER.length);
      bits.push('Записок: ' + summary.notes + '/' + NOTE_ORDER.length);
      if (summary.elapsed) bits.push('В замке: ' + formatElapsed(summary.elapsed));
      if (summary.letters && !summary.dawn) bits.push('Букв имени: ' + summary.letters + '/6');
      if (summary.dawn) bits.push('Наступило утро'); else if (quietHour) bits.push('Тихий час наступил');
      this.el.titleSave.textContent = 'Дозор сохранён · ' + bits.join(' · ');
      this.el.titleSave.hidden = false;
    } else {
      this.el.titleSave.hidden = true;
    }
  }

  hideTitle() {
    this.titleVisible = false;
    this.el.title.classList.add('is-hidden');
  }

  // ---- Игровой HUD ----------------------------------------------------------
  setRoom(roomId, opts = {}) {
    const room = ROOMS[roomId] || ROOMS.hall;
    this.el.locNum.textContent = room.numeral;
    this.el.locName.textContent = room.name;
    this.el.locSub.textContent = room.tagline;
    if (opts.chapter) this.showChapter(roomId);
  }

  showChapter(roomId) {
    const room = ROOMS[roomId] || ROOMS.hall;
    this.el.chapterNum.textContent = room.numeral;
    this.el.chapterName.textContent = room.name;
    this.el.chapterTagline.textContent = room.tagline;
    this.el.chapterSub.textContent = room.id === 'hall' ? 'Замок Чёрного Вереска' : 'Замок Чёрного Вереска · ' + room.tagline;
    const card = this.el.chapter;
    card.hidden = false;
    card.classList.remove('is-leaving');
    // Перезапуск CSS-анимации.
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';
    clearTimeout(this._chapterTimer);
    clearTimeout(this._chapterRemoveTimer);
    this._chapterTimer = setTimeout(() => {
      card.classList.add('is-leaving');
      this._chapterRemoveTimer = setTimeout(() => {
        if (card.classList.contains('is-leaving')) card.hidden = true;
      }, 600);
    }, 3300);
  }

  clearChapter() {
    clearTimeout(this._chapterTimer);
    clearTimeout(this._chapterRemoveTimer);
    this.el.chapter.hidden = true;
  }

  setProgress(derived) {
    this._derived = derived;
    const lit = derived.candlesLit || 0;
    const total = derived.candlesTotal || CANDLE_ROOMS.length;
    this.el.candleCount.textContent = lit + ' / ' + total;
    for (let i = 0; i < this.pips.length; i++) {
      const isLit = !!derived.candles && !!derived.candles[CANDLE_ROOMS[i]];
      this.pips[i].classList.toggle('is-lit', isLit);
      this.pips[i].classList.toggle('is-next', !isLit && i === lit);
    }
    const noteCount = derived.notesCount || 0;
    this.el.journalBadge.textContent = noteCount > 0 ? String(noteCount) : 'J';
    // Тексты цели.
    let title = 'Зажгите свечи памяти';
    let text = 'Отыщите пять свечей в комнатах замка. Затем ударьте в Полночный колокол в галерее.';
    let meta = 'Свечей зажжено: ' + lit + ' из ' + total;
    let cat = 'Уголёк на посту';
    if (derived.quietHour) {
      title = 'Тихий час';
      text = 'Замок уснул до рассвета. Призраки больше не потревожат эти залы. Можно просто побродить.';
      meta = 'Дозор завершён · ' + formatElapsed(derived.elapsed || 0);
      cat = 'Уголёк спит у очага';
    } else if (derived.allCandlesLit) {
      title = 'Ударьте в Полночный колокол';
      text = 'Все пять свечей памяти горят. Колокол ждёт в Главной галерее — он стоит у северной стены.';
      meta = 'Свечей зажжено: ' + lit + ' из ' + total;
      cat = 'Уголёк ждёт рассвета';
    } else {
      const left = total - lit;
      text = 'Отыщите свечи в комнатах замка. Осталось ' + left + ' из ' + total + '. Затем — Полночный колокол в галерее.';
    }
    if (derived.objective) ({ title, text, meta } = derived.objective);
    if (this.el.objectiveTitle.textContent !== title) this.el.objectiveTitle.textContent = title;
    if (this.el.objectiveText.textContent !== text) this.el.objectiveText.textContent = text;
    if (this.el.objectiveMeta.textContent !== meta) this.el.objectiveMeta.textContent = meta;
    if (this.el.objectiveCat.textContent !== cat) this.el.objectiveCat.textContent = cat;
  }

  setPrompt(prompt) {
    if (!prompt) {
      if (!this.el.prompt.hidden) {
        this.el.prompt.hidden = true;
        this.el.crosshair.classList.remove('is-target');
      }
      this._promptKey = '';
      return;
    }
    const key = [prompt.verb || '', prompt.text || '', prompt.disabled ? '1' : '0'].join('|');
    this.el.crosshair.classList.add('is-target');
    if (key === this._promptKey) return;
    this._promptKey = key;
    this.el.promptVerb.textContent = prompt.verb || 'Взаимодействовать';
    this.el.promptText.textContent = prompt.text || '';
    this.el.prompt.classList.toggle('is-disabled', !!prompt.disabled);
    this.el.prompt.hidden = false;
  }

  setCrosshairVisible(visible) {
    this.el.crosshair.classList.toggle('is-hidden', !visible);
  }

  // ---- Тосты ----------------------------------------------------------------
  toast(text, opts = {}) {
    if (!text) return;
    const icon = opts.icon || '✦';
    const tone = opts.tone || 'info';
    const duration = opts.duration ?? 3600;
    const box = this.el.toasts;
    // Не копим больше четырёх сообщений.
    while (box.children.length >= 4) {
      const old = box.firstElementChild;
      if (old) { box.removeChild(old); }
    }
    const node = el('div', 'toast tone-' + tone);
    node.setAttribute('role', 'status');
    const ic = el('span', 'toast-icon', icon);
    ic.setAttribute('aria-hidden', 'true');
    node.appendChild(ic);
    node.appendChild(el('span', 'toast-text', text));
    box.appendChild(node);
    const timer = setTimeout(() => {
      this._toastTimers.delete(timer);
      node.classList.add('is-out');
      setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, 360);
    }, duration);
    this._toastTimers.add(timer);
  }

  clearToasts() {
    for (const t of this._toastTimers) clearTimeout(t);
    this._toastTimers.clear();
    this.el.toasts.textContent = '';
  }

  // ---- Записка --------------------------------------------------------------
  showNote(note, opts = {}) {
    this.noteOpen = true;
    this.el.noteKicker.textContent = opts.reRead ? 'Запись из журнала' : 'Найдена записка';
    this.el.noteTitle.textContent = note.title;
    this.el.noteSource.textContent = note.source || '';
    this.el.noteBody.textContent = '';
    for (const paragraph of note.body || []) {
      this.el.noteBody.appendChild(el('p', '', paragraph));
    }
    this.el.noteModal.hidden = false;
    this.setPrompt(null);
    this.setCrosshairVisible(false);
    setTimeout(() => { try { this.el.noteCloseBtn.focus({ preventScroll: true }); } catch (e) { /* noop */ } }, 60);
  }

  hideNote() {
    this.noteOpen = false;
    this.el.noteModal.hidden = true;
  }

  // ---- Финальный экран -------------------------------------------------------
  showEnding(summary) {
    this.endingOpen = true;
    const E = summary.dawn ? ENDING_DAWN : ENDING;
    this.el.ending.classList.toggle('is-dawn', !!summary.dawn);
    this.el.endingEyebrow.textContent = E.overline;
    this.el.endingTitle.textContent = E.title;
    this.el.endingLines.textContent = '';
    for (const line of E.lines) this.el.endingLines.appendChild(el('p', '', line));
    this.el.endingFoot.textContent = E.footNote;
    const stats = [
      { value: summary.dawn ? '6/6' : (summary.candles || 5) + '/5', label: 'свечей памяти' },
      { value: (summary.ghosts || 0) + '/' + GHOST_ORDER.length, label: 'призраков встречено' },
      { value: (summary.notes || 0) + '/' + NOTE_ORDER.length, label: 'записок найдено' },
      { value: String(summary.catPets || 0), label: 'поглаживаний Уголька' },
      { value: formatElapsed(summary.elapsed || 0), label: 'время дозора' },
    ];
    this.el.endingStats.textContent = '';
    for (const s of stats) {
      const cell = el('div', 'ending-stat');
      cell.appendChild(el('b', '', s.value));
      cell.appendChild(el('span', '', s.label));
      this.el.endingStats.appendChild(cell);
    }
    this.el.ending.hidden = false;
    this.setPrompt(null);
    this.setCrosshairVisible(false);
    this.setMode('ending');
    setTimeout(() => { try { this.el.endingStayBtn.focus({ preventScroll: true }); } catch (e) { /* noop */ } }, 80);
  }

  closeEnding(silent = false) {
    this.endingOpen = false;
    this.el.ending.hidden = true;
    if (!silent) this.setMode('play');
  }

  hideEnding() { this.closeEnding(false); }

  // ---- Звук, кот, время, «призрачная» вуаль ----------------------------------
  setSound(on) {
    this.el.soundBtn.classList.toggle('is-muted', !on);
    this.el.soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.el.soundBtn.title = on ? 'Звук включён (клавиша S)' : 'Звук выключен (клавиша S)';
  }

  setCatStatus(status) {
    if (!status) return;
    const text = typeof status === 'string' ? status : status.text || '';
    const mood = typeof status === 'object' ? status.mood || 'calm' : 'calm';
    const key = text + '|' + mood;
    if (key === this._catKey) return;
    this._catKey = key;
    this.el.catStatus.textContent = text;
    this.el.catWidget.dataset.mood = mood;
  }

  setClock(elapsed) {
    const text = formatElapsed(elapsed);
    if (text === this._clockText) return;
    this._clockText = text;
    this.el.playTime.textContent = text;
  }

  setGhostWash(value) {
    const v = Math.max(0, Math.min(1, Number(value) || 0));
    const q = Math.round(v * 50) / 50;
    if (q === this._lastGhostWash) return;
    this._lastGhostWash = q;
    this.app.style.setProperty('--ghost-wash', String(q * 0.68));
  }

  toastIntro() {
    // Короткая вводная после старта: не перегружаем экран.
    this.toast(INTRO_LINES[0], { icon: '☾', duration: 4200 });
    setTimeout(() => this.toast(INTRO_LINES[1], { icon: '✦', tone: 'note', duration: 4400 }), 1100);
  }

  // Для отладки/QA: полный сброс визуальных таймеров.
  clearTransient() {
    this.clearToasts();
    this.clearChapter();
  }
}

export function roomName(id) { return (ROOMS[id] && ROOMS[id].name) || id; }
export function roomNumeral(id) { return (ROOMS[id] && ROOMS[id].numeral) || ''; }
