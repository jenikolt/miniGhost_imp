// miniGhost · js/ui/menu.js
// Пауза, настройки и справка «Как играть». Один модальный лист с двумя режимами.
import { QUALITY, ROOMS, CANDLE_ROOMS } from '../core/config.js';
import { formatElapsed } from '../core/state.js';

function $(id) { return document.getElementById(id); }
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const CONTROL_ROWS = [
  { keys: ['W', 'A', 'S', 'D'], title: 'Ходьба', note: 'стрелки тоже работают для обзора' },
  { keys: ['Мышь'], title: 'Осмотреться', note: 'если захват мыши недоступен — зажмите ЛКМ и ведите' },
  { keys: ['Shift'], title: 'Бег', note: 'быстрее, но шаги громче' },
  { keys: ['E'], title: 'Взаимодействие', note: 'наведите прицел на предмет или кота' },
  { keys: ['J'], title: 'Журнал', note: 'цель, комнаты, призраки, записки' },
  { keys: ['M'], title: 'Карта', note: 'открывает журнал на плане замка' },
  { keys: ['F'], title: 'Фонарь', note: 'выключить или снова зажечь' },
  { keys: ['Esc'], title: 'Пауза', note: 'настройки и выход на титульный экран' },
];

const TOUCH_ROWS = [
  { keys: ['Левый палец'], title: 'Ходьба', note: 'джойстик появляется там, где вы коснулись' },
  { keys: ['…за край круга'], title: 'Бег', note: 'уведите палец дальше вперёд' },
  { keys: ['Правый палец'], title: 'Осмотреться', note: 'ведите по правой части экрана' },
  { keys: ['Касание'], title: 'Взаимодействие', note: 'наведите прицел; можно и кнопкой с ладонью' },
  { keys: ['Лампа'], title: 'Фонарь', note: 'выключить или снова зажечь' },
  { keys: ['Книга'], title: 'Журнал и карта', note: 'цель, комнаты, призраки, записки' },
];
const isTouch = () => document.body.classList.contains('is-touch');

function kbd(k) { return '<kbd>' + esc(k) + '</kbd>'; }

function helpHtml() {
  const touch = isTouch();
  const key = touch ? (k) => '<b>' + esc(k) + '</b>' : kbd;
  const controls = (touch ? TOUCH_ROWS : CONTROL_ROWS).map((row) => (
    '<div class="help-item"><div class="help-keys">' + row.keys.map(key).join('') + '</div>'
    + '<div class="help-text">' + esc(row.title) + '<small>' + esc(row.note) + '</small></div></div>'
  )).join('');
  return ''
    + '<div class="menu-head"><span class="menu-kicker">Памятка смотрителя</span><h2 id="menuTitle">Как играть</h2>'
    + '<p class="menu-lead">Вы — ночной смотритель замка Чёрного Вереска. До рассвета нужно вернуть замку тишину: зажечь пять свечей памяти и ударить в Полночный колокол. Призраки не причинят вреда — но пугают, и это их работа.</p></div>'
    + '<div class="menu-body">'
    + '  <div class="menu-block"><h3 class="menu-block-title">Управление</h3><div class="help-grid">' + controls + '</div></div>'
    + '  <div class="menu-block"><h3 class="menu-block-title">Что делать</h3><ul class="help-tips">'
    + '    <li>Отыщите по свече памяти в каждой комнате: в Библиотеке, Трапезной, Кухне, Часовне и Зимнем саду. Наведите прицел и ' + (touch ? 'коснитесь экрана' : 'нажмите <b>E</b>') + '.</li>'
    + '    <li>Когда все пять свечей загорятся, вернитесь в Главную галерею и позвоните в <b>Полночный колокол</b> у северной стены.</li>'
    + '    <li>Призраки приходят сами по себе или откликаются на предметы: книгу, шкатулку, орган, качели. Встреча записывается в журнал.</li><li>Хранитель комнаты остаётся, когда горит его свеча. Поговорите с ним: он что-то потерял и помнит букву забытого имени.</li>'
    + '    <li>Уголёк — местный кот, он сторожит мышей. Его можно погладить. Кусок сыра с кухонного стола можно положить в миску у входа на кухню: кот подобреет и начнёт следовать за вами.</li>'
    + '    <li>Записки лежат в сундуке, книге, у камина, в котле, у витража и в фонтане. Они подсказывают, где искать, и остаются в журнале.</li>'
    + '    <li>Игра сохраняется сама. ' + (touch ? 'Кнопки журнала и паузы — справа вверху.' : '<b>J</b> — журнал, <b>M</b> — карта, <b>Esc</b> — пауза и настройки качества.') + '</li>'
    + '  </ul></div>'
    + '  <div class="menu-actions"><button type="button" class="btn btn-primary" data-action="close-help"><span class="btn-text"><span class="btn-title">Понятно</span><span class="btn-sub">вернуться к тишине</span></span><span class="btn-go" aria-hidden="true">→</span></button></div>'
    + '</div>';
}

function toggleHtml(id, label, hint, checked) {
  return '<div class="setting-row"><div class="setting-label"><b>' + esc(label) + '</b><small>' + esc(hint) + '</small></div>'
    + '<label class="switch" title="' + esc(label) + '"><input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '><span></span></label></div>';
}

export class MenuUI {
  constructor(callbacks = {}) {
    this.root = $('menuModal');
    this.cb = callbacks;
    this.mode = null;
    this.isOpen = false;
    this.settings = null;
    this._data = null;
    this._buildShell();
    this._bind();
  }

  _buildShell() {
    this.root.innerHTML = ''
      + '<div class="modal-backdrop" data-close="menu"></div>'
      + '<article class="menu-sheet" role="dialog" aria-modal="true" aria-labelledby="menuTitle">'
      + '  <button type="button" class="icon-close" id="menuCloseBtn" aria-label="Закрыть меню">×</button>'
      + '  <div class="menu-inner" id="menuInner"></div>'
      + '</article>';
    this.inner = $('menuInner');
  }

  _bind() {
    this.root.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-close="menu"]') || target.closest('#menuCloseBtn')) {
        if (this.cb.onClose) this.cb.onClose();
        return;
      }
      const actionEl = target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.getAttribute('data-action');
        if (action === 'close-help') { if (this.cb.onClose) this.cb.onClose(); }
        else if (action === 'resume') { if (this.cb.onClose) this.cb.onClose(); }
        else if (action === 'journal') { if (this.cb.onJournal) this.cb.onJournal(); }
        else if (action === 'restart-ask') this._askRestart();
        else if (action === 'restart-yes') { if (this.cb.onRestart) this.cb.onRestart(); }
        else if (action === 'restart-no') this._cancelRestart();
        else if (action === 'to-title') { if (this.cb.onToTitle) this.cb.onToTitle(); }
        return;
      }
    });
    this.root.addEventListener('input', (event) => {
      const t = event.target;
      if (!(t instanceof HTMLElement)) return;
      if (t.id === 'set-sens') {
        const v = Number(t.value);
        const out = $('sensValue');
        if (out) out.textContent = v.toFixed(1) + '×';
        this._emit({ sensitivity: v });
      }
    });
    this.root.addEventListener('change', (event) => {
      const t = event.target;
      if (!(t instanceof HTMLElement)) return;
      if (t.id === 'set-sound') this._emit({ sound: t.checked });
      else if (t.id === 'set-music') this._emit({ music: t.checked });
      else if (t.id === 'set-quality') this._emit({ quality: t.value });
      else if (t.id === 'set-shadows') this._emit({ shadows: t.checked });
      else if (t.id === 'set-grain') this._emit({ grain: t.checked });
      else if (t.id === 'set-shake') this._emit({ screenShake: t.checked });
    });
  }

  _emit(patch) {
    if (this.settings) Object.assign(this.settings, patch);
    if (this.cb.onSettings) this.cb.onSettings(patch);
  }

  openHelp() {
    this.mode = 'help';
    this.isOpen = true;
    this.root.hidden = false;
    this.inner.innerHTML = helpHtml();
    this.root.querySelector('.menu-sheet').setAttribute('aria-labelledby', 'menuTitle');
  }

  openPause({ settings, data, summary }) {
    this.mode = 'pause';
    this.isOpen = true;
    this.settings = { ...settings };
    this._data = data;
    const s = this.settings;
    const derived = summary || {};
    const q = s.quality && QUALITY[s.quality] ? s.quality : 'auto';
    const qualityOptions = ['auto', 'low', 'medium', 'high'].map((key) => (
      '<option value="' + key + '"' + (key === q ? ' selected' : '') + '>' + esc(QUALITY[key].label) + ' — ' + esc(QUALITY[key].note) + '</option>'
    )).join('');
    const lit = derived.candlesLit ?? 0;
    const status = '<b>' + esc(ROOMS[data.room]?.name || 'Галерея') + '</b> · свечей ' + lit + '/5 · призраков ' + (derived.ghostsCount ?? 0) + '/10 · в замке ' + formatElapsed(data.elapsed || 0);
    this.inner.innerHTML = ''
      + '<div class="menu-head"><span class="menu-kicker">Дозор на паузе</span><h2 id="menuTitle">Тишина на минуту</h2>'
      + '<p class="menu-lead">Замок подождёт. Здесь можно поправить настройки, заглянуть в журнал или начать дозор заново.</p></div>'
      + '<div class="menu-body">'
      + '  <div class="menu-status">' + status + '</div>'
      + '  <div class="menu-block"><h3 class="menu-block-title">Настройки</h3><div class="settings-grid">'
      + '    <div class="setting-row"><div class="setting-label"><b>Качество</b><small>разрешение внутреннего рендера</small></div><select class="menu-select" id="set-quality" aria-label="Качество изображения">' + qualityOptions + '</select></div>'
      + '    <div class="setting-row"><div class="setting-label"><b>Чувствительность мыши</b><small>скорость обзора</small></div><div class="range-wrap"><input type="range" class="menu-range" id="set-sens" min="0.5" max="2" step="0.1" value="' + esc(Number(s.sensitivity || 1).toFixed(1)) + '" aria-label="Чувствительность мыши"><span class="range-value" id="sensValue">' + esc(Number(s.sensitivity || 1).toFixed(1)) + '×</span></div></div>'
      + toggleHtml('set-sound', 'Звук', 'эмбиент и эффекты', s.sound !== false)
      + toggleHtml('set-music', 'Музыка', 'пэды и далёкий вальс', s.music !== false)
      + toggleHtml('set-grain', 'Зерно плёнки', 'лёгкий шум поверх картинки', s.grain !== false)
      + toggleHtml('set-shadows', 'Живые тени', 'от огня, луны и фонаря', s.shadows !== false)
      + toggleHtml('set-shake', 'Тряска камеры', 'колокол, призраки, погоня', s.screenShake !== false)
      + '  </div></div>'
      + '  <div class="menu-block"><h3 class="menu-block-title">Коротко об управлении</h3><div class="help-grid">'
      + CONTROL_ROWS.slice(0, 4).map((row) => '<div class="help-item"><div class="help-keys">' + row.keys.map(kbd).join('') + '</div><div class="help-text">' + esc(row.title) + '</div></div>').join('')
      + '  </div></div>'
      + '  <div class="menu-actions">'
      + '    <button type="button" class="btn btn-primary" data-action="resume"><span class="btn-text"><span class="btn-title">Продолжить дозор</span><span class="btn-sub">вернуться в замок</span></span><span class="btn-go" aria-hidden="true">→</span></button>'
      + '    <button type="button" class="btn btn-ghost" data-action="journal">Журнал</button>'
      + '    <button type="button" class="btn btn-ghost btn-danger" data-action="restart-ask">Начать заново</button>'
      + '    <button type="button" class="btn btn-text" data-action="to-title">На титульный экран</button>'
      + '  </div>'
      + '  <div id="restartConfirm"></div>'
      + '  <p class="menu-note">Игра сохраняется автоматически. «Начать заново» сотрёт текущий прогресс. Настройки при этом останутся прежними.</p>'
      + '</div>';
    this.root.hidden = false;
  }

  _askRestart() {
    const box = $('restartConfirm');
    if (!box) return;
    box.innerHTML = '<div class="menu-confirm"><span>Стереть сохранение и начать новый дозор с самого начала?</span>'
      + '<button type="button" class="btn btn-danger" data-action="restart-yes">Да, начать заново</button>'
      + '<button type="button" class="btn btn-ghost" data-action="restart-no">Отмена</button></div>';
    box.scrollIntoView({ block: 'nearest' });
  }

  _cancelRestart() {
    const box = $('restartConfirm');
    if (box) box.innerHTML = '';
  }

  close() {
    this.isOpen = false;
    this.mode = null;
    this.root.hidden = true;
    this.inner.innerHTML = '';
  }
}
