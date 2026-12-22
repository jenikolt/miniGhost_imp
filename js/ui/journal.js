// miniGhost · js/ui/journal.js
// Журнал смотрителя: цель, комнаты, призраки, записки, обитатели и карта замка.
// Отрисовывает доверенные данные из config/state; пользовательский ввод не вставляется как HTML.
import {
  CANDLE_ROOMS, CANDLES, GHOST_ORDER, GHOSTS, JOURNAL_TABS, NOTES, NOTE_ORDER,
  ROOMS, ROOM_ORDER,
} from '../core/config.js';
import { formatElapsed } from '../core/state.js';
import { ITEMS, KEEPER_NAME, QUESTS, QUEST_ORDER } from '../core/story.js';

function $(id) { return document.getElementById(id); }
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pct(part, total) { return Math.round((Math.max(0, part) / Math.max(1, total)) * 100); }

function pipsHtml(candles, extraClass = '') {
  return CANDLE_ROOMS.map((room) => (
    '<span class="candle-pip ' + extraClass + (candles[room] ? ' is-lit' : '') + '" title="' + esc(ROOMS[room].name) + '"></span>'
  )).join('');
}

function ghostAvatarSvg(id, seen) {
  const g = GHOSTS[id] || GHOSTS.wanderer;
  const p = g.palette;
  if (!seen) {
    return '<svg viewBox="0 0 34 46" aria-hidden="true" shape-rendering="crispEdges">'
      + '<path d="M5 43V23h3V12h5V5h8v7h5v11h3v20h-5v-5h-3v5H13v-5H8v5H5Z" fill="#314345"/>'
      + '<rect x="12" y="19" width="3" height="4" fill="#142225"/><rect x="19" y="19" width="3" height="4" fill="#142225"/>'
      + '<text x="17" y="35" text-anchor="middle" font-family="monospace" font-size="10" fill="#7b9692">?</text></svg>';
  }
  return '<svg viewBox="0 0 34 46" aria-hidden="true" shape-rendering="crispEdges">'
    + '<path d="M4 43V23h3V11h5V4h10v7h5v12h3v20h-5v-5h-3v5H12v-5H8v5H4Z" fill="' + p.glow + '" opacity=".34"/>'
    + '<path d="M7 41V23h2V13h4V7h8v6h4v10h2v18h-4v-4h-3v4h-6v-4H11v4H7Z" fill="' + p.robe + '"/>'
    + '<path d="M13 28h8L17 41h-8l4-13Z" fill="' + p.trim + '" opacity=".55"/>'
    + '<rect x="11" y="18" width="4" height="5" fill="#0b1518"/><rect x="19" y="18" width="4" height="5" fill="#0b1518"/>'
    + '<rect x="12" y="19" width="2" height="3" fill="' + p.eye + '"/><rect x="20" y="19" width="2" height="3" fill="' + p.eye + '"/>'
    + '<rect x="15" y="32" width="4" height="2" fill="' + p.eye + '" opacity=".7"/></svg>';
}

function catPortraitSvg() {
  return '<svg viewBox="0 0 80 92" aria-hidden="true" shape-rendering="crispEdges">'
    + '<ellipse cx="40" cy="85" rx="27" ry="5" fill="#050a0c" opacity=".6"/>'
    + '<path d="M56 76c18-4 19-28 7-33-5-2-9 2-5 7 5 6 4 15-5 18" fill="none" stroke="#1b1b21" stroke-width="8" stroke-linecap="round"/>'
    + '<path d="M24 45h32c9 0 15 7 15 16v8c0 11-8 17-17 17H26c-9 0-17-6-17-17v-8c0-9 6-16 15-16Z" fill="#1b1b21"/>'
    + '<path d="M30 54h22c5 0 8 4 8 9v10c0 5-3 8-8 8H30c-5 0-8-3-8-8V64c0-5 3-9 8-9Z" fill="#d8d2c3" opacity=".93"/>'
    + '<path d="M23 30 20 14l14 9h12l14-9-3 16c3 3 5 8 5 12 0 10-8 16-22 16s-22-6-22-16c0-4 2-9 5-12Z" fill="#1d1d23"/>'
    + '<path d="M24 18 23 11l8 5-7 2Zm32 0 1-7-8 5 7 2Z" fill="#34303a"/>'
    + '<rect x="27" y="35" width="9" height="9" fill="#f4b63f"/><rect x="44" y="35" width="9" height="9" fill="#f4b63f"/>'
    + '<rect x="30" y="35" width="3" height="9" fill="#171217"/><rect x="47" y="35" width="3" height="9" fill="#171217"/>'
    + '<rect x="36" y="46" width="8" height="4" fill="#c2847a"/><rect x="38" y="49" width="4" height="3" fill="#d8d2c3"/>'
    + '<path d="M20 48 9 46m11 7-11 3m40-8 11-2m-11 7 11 3" stroke="#d8d2c3" stroke-width="1.2" opacity=".5"/>'
    + '<rect x="16" y="67" width="7" height="14" rx="3" fill="#ded8ca"/><rect x="57" y="67" width="7" height="14" rx="3" fill="#ded8ca"/>'
    + '</svg>';
}

function mousePortraitSvg() {
  return '<svg viewBox="0 0 80 92" aria-hidden="true" shape-rendering="crispEdges">'
    + '<ellipse cx="40" cy="85" rx="27" ry="5" fill="#050a0c" opacity=".6"/>'
    + '<path d="M24 63c-16-2-19 14-5 18 8 2 14-2 15-8" fill="none" stroke="#a99b89" stroke-width="3" stroke-linecap="round"/>'
    + '<ellipse cx="42" cy="63" rx="23" ry="19" fill="#a99b89"/>'
    + '<circle cx="29" cy="46" r="10" fill="#b9ad9c"/><circle cx="55" cy="46" r="10" fill="#b9ad9c"/>'
    + '<circle cx="29" cy="46" r="5" fill="#d0a39a" opacity=".7"/><circle cx="55" cy="46" r="5" fill="#d0a39a" opacity=".7"/>'
    + '<ellipse cx="42" cy="53" rx="17" ry="15" fill="#bdb2a1"/>'
    + '<rect x="28" y="47" width="5" height="5" fill="#151315"/><rect x="51" y="47" width="5" height="5" fill="#151315"/>'
    + '<rect x="30" y="48" width="1.5" height="1.5" fill="#fff3da"/><rect x="53" y="48" width="1.5" height="1.5" fill="#fff3da"/>'
    + '<circle cx="42" cy="58" r="3.5" fill="#d7a098"/>'
    + '<path d="M42 61v4m-5 1 5 2m5-2-5-2" stroke="#5f5147" stroke-width="1.2" fill="none"/>'
    + '<path d="M25 56 13 53m13 8-13 5m42-10 12-3m-12 8 12 5" stroke="#d8d2c3" stroke-width="1.1" opacity=".55"/>'
    + '<path d="M57 68c5-1 7 1 8 3" stroke="#7c7065" stroke-width="1.5" fill="none"/>'
    + '</svg>';
}

export class JournalUI {
  constructor(callbacks = {}) {
    this.root = $('journalModal');
    this.cb = callbacks;
    this.data = null;
    this.tab = 'goal';
    this.isOpen = false;
    this._buildShell();
    this._bind();
  }

  _buildShell() {
    this.root.innerHTML = ''
      + '<div class="modal-backdrop" data-close="journal"></div>'
      + '<article class="journal-sheet" role="dialog" aria-modal="true" aria-labelledby="journalTitle">'
      + '  <header class="journal-head">'
      + '    <div><span class="journal-kicker">Замок Чёрного Вереска · записки ночного смотрителя</span><h2 id="journalTitle">Журнал смотрителя</h2></div>'
      + '    <div class="journal-meta"><span class="journal-clock" id="journalClock">Дозор · 00:00</span><span class="journal-progress" id="journalProgress"></span><button type="button" class="icon-close" id="journalCloseBtn" aria-label="Закрыть журнал">×</button></div>'
      + '  </header>'
      + '  <div class="journal-main">'
      + '    <nav class="journal-tabs" id="journalTabs" role="tablist" aria-label="Разделы журнала"></nav>'
      + '    <div class="journal-content" id="journalContent" role="tabpanel" tabindex="-1"></div>'
      + '    <aside class="journal-map" aria-label="Карта замка">'
      + '      <div class="j-section-kicker">Карта замка</div>'
      + '      <div class="map-frame" id="mapFrame"></div>'
      + '      <div class="map-legend"><span class="lg-current"><i></i>вы здесь</span><span class="lg-visited"><i></i>исследовано</span><span class="lg-unvisited"><i></i>в тумане</span><span style="color:var(--amber)"><i style="border-radius:50%"></i>свеча</span></div>'
      + '      <p class="map-note" id="mapNote"></p>'
      + '    </aside>'
      + '  </div>'
      + '  <footer class="journal-foot"><span><kbd>J</kbd> журнал <b>·</b> <kbd>M</kbd> карта <b>·</b> <kbd>Esc</kbd> продолжить дозор</span><span class="journal-foot-right"><span id="journalFootHint"></span><button type="button" class="btn btn-small journal-foot-close" id="journalFootClose">Закрыть <kbd>Esc</kbd></button></span></footer>'
      + '</article>';
    this.tabsEl = $('journalTabs');
    this.contentEl = $('journalContent');
    this.mapFrame = $('mapFrame');
    this.mapNote = $('mapNote');
    this.clockEl = $('journalClock');
    this.progressEl = $('journalProgress');
    this.footHintEl = $('journalFootHint');
  }

  _bind() {
    this.root.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-close="journal"]') || target.closest('#journalCloseBtn') || target.closest('#journalFootClose')) {
        if (this.cb.onClose) this.cb.onClose();
        return;
      }
      const tabBtn = target.closest('[data-tab]');
      if (tabBtn) {
        const tab = tabBtn.getAttribute('data-tab');
        if (tab && tab !== this.tab) {
          if (this.cb.onSound) this.cb.onSound('uiClick');
          this.setTab(tab);
        }
        return;
      }
      const noteBtn = target.closest('[data-note]');
      if (noteBtn) {
        const id = noteBtn.getAttribute('data-note');
        if (id && NOTES[id] && this.cb.onReadNote) this.cb.onReadNote(id);
      }
    });
  }

  open(data, tab = 'goal') {
    if (!data) return;
    this.data = data;
    this.tab = JOURNAL_TABS.some((t) => t.id === tab) ? tab : 'goal';
    this.root.hidden = false;
    this.isOpen = true;
    this.render();
  }

  close() {
    this.root.hidden = true;
    this.isOpen = false;
  }

  setTab(tab) {
    if (!JOURNAL_TABS.some((t) => t.id === tab)) return;
    this.tab = tab;
    this.render();
  }

  refresh(data) {
    if (data) this.data = data;
    if (this.isOpen) this.render();
  }

  render() {
    if (!this.data) return;
    const d = this.data;
    const lit = CANDLE_ROOMS.filter((r) => d.candles[r]).length;
    const ghostsSeen = Object.keys(d.ghosts || {}).length;
    this.clockEl.textContent = 'Дозор · ' + formatElapsed(d.elapsed || 0);
    this.progressEl.innerHTML = 'Свечи <b>' + lit + '/5</b> · Призраки <b>' + ghostsSeen + '/8</b>';
    this.footHintEl.textContent = d.quietHour ? 'Тихий час · замок спит' : (lit >= 5 ? 'Колокол ждёт в галерее' : 'Свечей осталось: ' + (5 - lit));
    this._renderTabs(d, lit, ghostsSeen);
    let html = '';
    switch (this.tab) {
      case 'rooms': html = this._roomsHtml(d); break;
      case 'ghosts': html = this._ghostsHtml(d); break;
      case 'notes': html = this._notesHtml(d); break;
      case 'caretakers': html = this._caretakersHtml(d); break;
      default: html = this._goalHtml(d); break;
    }
    this.contentEl.innerHTML = html;
    this.contentEl.scrollTop = 0;
    this.contentEl.setAttribute('aria-label', JOURNAL_TABS.find((t) => t.id === this.tab)?.label || 'Журнал');
    this._renderMap(d);
    this._renderMapNote(d);
  }

  _renderTabs(d, lit, ghostsSeen) {
    const counts = {
      goal: lit >= 5 ? (d.quietHour ? '✓' : '!') : String(lit) + '/5',
      rooms: ROOM_ORDER.filter((r) => d.visited[r]).length + '/' + ROOM_ORDER.length,
      ghosts: ghostsSeen + '/' + GHOST_ORDER.length,
      notes: (d.notes || []).length + '/' + NOTE_ORDER.length,
      caretakers: '',
    };
    this.tabsEl.innerHTML = JOURNAL_TABS.map((t) => (
      '<button type="button" role="tab" aria-selected="' + (this.tab === t.id ? 'true' : 'false') + '" class="j-tab' + (this.tab === t.id ? ' is-active' : '') + '" data-tab="' + t.id + '">'
      + '<span class="j-tab-ico" aria-hidden="true">' + t.icon + '</span>'
      + '<span class="j-tab-label">' + esc(t.label) + '</span>'
      + (counts[t.id] ? '<span class="j-tab-count">' + counts[t.id] + '</span>' : '')
      + '</button>'
    )).join('') + '<div class="journal-tabs-note">Журнал пополняется сам, когда вы зажигаете свечи, читаете записки и встречаете призраков.</div>';
  }

  _goalHtml(d) {
    const lit = CANDLE_ROOMS.filter((r) => d.candles[r]).length;
    const left = CANDLE_ROOMS.filter((r) => !d.candles[r]);
    const seen = Object.keys(d.ghosts || {}).length;
    let title = 'Зажечь пять свечей памяти';
    let lead = 'Полночь уже пробила. В каждом крыле замка теплится свеча, которая удерживает старых хозяев от вечной тьмы. Найдите их и зажгите.';
    let callout;
    if (d.quietHour) {
      title = 'Тихий час наступил';
      lead = 'Колокол пробил тринадцать раз, и замок наконец уснул. Призраки больше не бродят по залам — только тёплый свет остался на камнях.';
      callout = '<div class="j-callout is-quiet"><strong>Дозор завершён.</strong> Можно остаться в замке и побродить по тихим комнатам. Уголёк спит у очага, мыши впервые за ночь не шуршат.</div>';
    } else if (lit >= 5) {
      title = 'Остался один удар колокола';
      lead = 'Все пять свечей памяти горят. Призраки собираются в галерее и ждут, когда вы вернёте замку тишину.';
      callout = '<div class="j-callout"><strong>Полночный колокол</strong> стоит у северной стены Главной галереи, правее старинных часов. Подойдите и позвоните в него.</div>';
    } else {
      const names = left.map((r) => '«' + ROOMS[r].name + '»').join(', ');
      callout = '<div class="j-callout"><strong>Где искать:</strong> ' + esc(names) + '. Свеча памяти стоит в каждой из пяти комнат: в Библиотеке, Трапезной, Кухне, Часовне и Зимнем саду. После всех пяти — <strong>Полночный колокол</strong> в галерее.</div>';
    }
    const todo = [];
    todo.push({ done: !!d.flags.chestOpen, text: 'Открыть дорожный сундук у входа в галерею и прочитать устав' });
    for (const room of CANDLE_ROOMS) {
      todo.push({ done: !!d.candles[room], text: 'Зажечь свечу памяти в комнате «' + ROOMS[room].name + '»' });
    }
    todo.push({ done: !!d.quietHour, text: 'Ударить в Полночный колокол в Главной галерее' });
    return ''
      + '<div class="j-section-kicker">Цель дозора</div>'
      + '<h3 class="j-title">' + esc(title) + '</h3>'
      + '<p class="j-lead">' + esc(lead) + '</p>'
      + '<div class="j-goal-progress">'
      + '  <div class="j-pips">' + pipsHtml(d.candles, 'lg') + '</div>'
      + '  <div class="j-goal-bar">'
      + '    <div class="j-bar-label"><span>Свечи памяти</span><span><b>' + lit + '</b> / 5</span></div>'
      + '    <div class="j-bar"><i style="--value:' + pct(lit, 5) + '%"></i></div>'
      + '    <div class="j-bar-label"><span>Встречено призраков</span><span><b>' + seen + '</b> / ' + GHOST_ORDER.length + '</span></div>'
      + '    <div class="j-bar ghost-bar"><i style="--value:' + pct(seen, GHOST_ORDER.length) + '%"></i></div>'
      + '  </div>'
      + '</div>'
      + callout
      + '<ul class="j-todo">' + todo.map((t) => '<li class="' + (t.done ? 'is-done' : '') + '"><span>' + esc(t.text) + '</span></li>').join('') + '</ul>'
      + this._storyHtml(d)
      + '<div class="j-mini-grid">'
      + '  <div class="j-mini"><span class="j-mini-label">Призраки</span><span class="j-mini-value">' + seen + '<small>/ ' + GHOST_ORDER.length + '</small></span></div>'
      + '  <div class="j-mini"><span class="j-mini-label">Записки</span><span class="j-mini-value">' + (d.notes || []).length + '<small>/ ' + NOTE_ORDER.length + '</small></span></div>'
      + '  <div class="j-mini"><span class="j-mini-label">Уголёк</span><span class="j-mini-value">' + (d.counters.catPets || 0) + '<small>поглаж.</small></span></div>'
      + '</div>'
      + (d.quietHour ? '' : '<p class="j-lead" style="margin-top:14px;font-size:12.5px;color:#88948c">Подсказка: призраки не опасны. Они появляются сами по себе, если долго бродить по замку, или откликаются на некоторые предметы. Замеченный призрак автоматически попадает в раздел «Призраки».</p>');
  }

  // «Имя странника»: кто что потерял, где искать и какая буква уже известна.
  _storyHtml(d) {
    const asked = d.asked || {}, items = d.items || {}, letters = d.letters || [];
    if (!d.quietHour && !letters.length && !Object.keys(asked).length && !Object.keys(items).length) return '';
    const word = QUEST_ORDER.map((id) => '<b class="' + (letters.includes(id) ? 'is-known' : '') + '">' + (letters.includes(id) ? KEEPER_NAME[QUESTS[id].letter] : '·') + '</b>').join('');
    const rows = QUEST_ORDER.map((id) => {
      const q = QUESTS[id], item = ITEMS[q.item], got = letters.includes(id);
      let text = 'ещё не рассказал о своей потере';
      if (got) text = item.name + ' — возвращено';
      else if (items[q.item] === 'held') text = item.name + ' — у вас, верните хозяину';
      else if (asked[id]) text = 'ищет: ' + item.name + ' · ' + ROOMS[item.room].name;
      return '<li class="' + (got ? 'is-done' : '') + '"><span><strong>' + esc(GHOSTS[id].name) + '</strong> · ' + esc(ROOMS[q.room].name) + ' — ' + esc(text) + '</span></li>';
    }).join('');
    return '<div class="j-section-kicker" style="margin-top:20px">Имя странника</div>'
      + '<div class="name-letters j-letters" aria-label="Известные буквы имени">' + word + '</div>'
      + '<ul class="j-todo">' + rows + '</ul>';
  }

  _roomsHtml(d) {
    const cards = ROOM_ORDER.map((id) => {
      const room = ROOMS[id];
      const visited = !!d.visited[id];
      const current = d.room === id;
      const cls = 'room-card' + (visited ? ' is-visited' : ' is-unvisited') + (current ? ' is-current' : '');
      const status = current ? 'Вы здесь' : (visited ? 'Исследовано' : 'В тумане');
      let foot = '';
      if (id === 'hall') {
        foot = '<span>Вход в замок</span><span>·</span><span class="' + (d.quietHour ? 'lit' : '') + '">' + (d.quietHour ? 'Колокол умолк · тихий час' : 'Полночный колокол ждёт') + '</span>';
      } else if (visited && id === 'cellar') {
        foot = '<span class="' + (d.cellarOpen ? 'lit' : 'unlit') + '">' + (d.cellarOpen ? 'Проход в Трапезную открыт' : 'Дальняя дверь на засове') + '</span>';
      } else if (id === 'observatory') {
        foot = '<span class="' + (d.sixth ? 'lit' : 'unlit') + '">' + (d.sixth ? '✦ Шестая свеча горит' : d.towerOpen ? '◇ Шестая свеча ждёт имени' : 'Заперто на имя из шести букв') + '</span>';
      } else if (visited) {
        const lit = !!d.candles[id];
        foot = '<span class="' + (lit ? 'lit' : 'unlit') + '">' + (lit ? '✦ Свеча памяти горит' : '◇ Свеча памяти ждёт огня') + '</span>';
      } else {
        foot = '<span>Войдите, чтобы осмотреть комнату</span>';
      }
      const desc = visited ? room.description : 'Комната ещё не исследована. Войдите в неё из галереи, чтобы записать увиденное в журнал.';
      const tag = visited ? room.tagline : 'Туман пока скрывает подробности.';
      return '<article class="' + cls + '">'
        + '<div class="room-card-head"><span class="room-card-num">' + esc(room.numeral) + '</span><h4 class="room-card-name">' + esc(room.name) + '</h4><span class="room-card-status">' + status + '</span></div>'
        + '<span class="room-card-tagline">' + esc(tag) + '</span>'
        + '<p class="room-card-desc">' + esc(desc) + '</p>'
        + '<div class="room-card-foot">' + foot + '</div>'
        + '</article>';
    }).join('');
    return ''
      + '<div class="j-section-kicker">План замка</div>'
      + '<h3 class="j-title">Восемь мест, где живёт ночь</h3>'
      + '<p class="j-lead">Галерея соединяет четыре крыла, зимний сад и башню; под кухней спит винный погреб. Комнаты, где вы ещё не были, остаются в тумане; карта справа обновляется по мере исследования.</p>'
      + '<div class="j-rooms-grid">' + cards + '</div>';
  }

  _ghostsHtml(d) {
    const seen = Object.keys(d.ghosts || {}).length;
    const cards = GHOST_ORDER.map((id) => {
      const g = GHOSTS[id];
      const rec = d.ghosts[id];
      if (!rec) {
        return '<article class="ghost-card is-unknown">'
          + '<div class="ghost-avatar">' + ghostAvatarSvg(id, false) + '</div>'
          + '<div class="ghost-card-body"><h4 class="ghost-card-name">Неизвестный гость</h4><span class="ghost-card-role">ещё не встречен</span>'
          + '<p class="ghost-card-lore">Он появится, если потревожить подходящий предмет… или просто подождать в тишине.</p>'
          + '<div class="ghost-card-meta"><span>запись отсутствует</span><span>0 / ?</span></div></div></article>';
      }
      return '<article class="ghost-card is-seen">'
        + '<div class="ghost-avatar">' + ghostAvatarSvg(id, true) + '</div>'
        + '<div class="ghost-card-body"><h4 class="ghost-card-name" style="color:' + g.palette.glow + '">' + esc(g.name) + '</h4><span class="ghost-card-role">' + esc(g.role) + '</span>'
        + '<p class="ghost-card-lore">' + esc(g.lore) + '</p>'
        + '<div class="ghost-card-meta"><span>«' + esc(g.whisper) + '»</span><span class="seen-count">встречен ×' + rec.count + '</span></div></div></article>';
    }).join('');
    return ''
      + '<div class="j-section-kicker">Тонкий мир</div>'
      + '<h3 class="j-title">Призраки Чёрного Вереска</h3>'
      + '<p class="j-lead">Они не враги. Они — память замка, которая никак не уснёт. Каждый замеченный призрак сам занимает своё место в журнале. Всего их восемь: пятеро хранят комнаты, ещё трое приходят на зов предметов или по собственному желанию.</p>'
      + '<div class="j-goal-progress"><div class="j-pips" style="flex:0 0 auto"><span style="font-family:var(--serif);font-size:30px;color:var(--teal);line-height:1">' + String(seen).padStart(2, '0') + '</span></div><div class="j-goal-bar"><div class="j-bar-label"><span>Записи о призраках</span><span><b>' + seen + '</b> / 8</span></div><div class="j-bar ghost-bar"><i style="--value:' + pct(seen, GHOST_ORDER.length) + '%"></i></div></div></div>'
      + '<div class="j-ghosts-grid">' + cards + '</div>';
  }

  _notesHtml(d) {
    const cards = NOTE_ORDER.map((id) => {
      const note = NOTES[id];
      const have = (d.notes || []).includes(id);
      if (!have) {
        return '<div class="note-card is-locked">'
          + '<div class="note-ico" aria-hidden="true">?</div>'
          + '<div class="note-card-body"><span class="note-card-title">Записка ещё не найдена</span><span class="note-card-sub">' + esc(note.hint) + '</span></div>'
          + '</div>';
      }
      return '<button type="button" class="note-card" data-note="' + id + '">'
        + '<div class="note-ico" aria-hidden="true">✎</div>'
        + '<div class="note-card-body"><span class="note-card-title">' + esc(note.title) + '</span><span class="note-card-sub">' + esc(note.source) + ' · нажмите, чтобы перечитать</span></div>'
        + '<span class="note-card-arrow" aria-hidden="true">›</span>'
        + '</button>';
    }).join('');
    return ''
      + '<div class="j-section-kicker">Бумаги и письма</div>'
      + '<h3 class="j-title">Записки, найденные в замке</h3>'
      + '<p class="j-lead">Шесть клочков чужой памяти. Некоторые лежат на виду, другие спрятаны в предметах. Если записка ещё не найдена, здесь остаётся только подсказка, где её искать.</p>'
      + '<div class="j-notes-grid">' + cards + '</div>';
  }

  _caretakersHtml(d) {
    const catSeen = !!d.flags.catSpotted || (d.counters.catPets || 0) > 0 || !!d.flags.catFed;
    const miceSeen = !!d.flags.miceSpotted;
    const catText = catSeen
      ? 'Чёрный кот с янтарными глазами и белой манишкой. Уголёк патрулирует кухню, галерею и иногда заглядывает в трапезную. Он сторожит мышей — вернее, делает вид, что сторожит. Мыши отвечают ему взаимностью и стараются не попадаться.'
      : 'Вы ещё не встречали Уголька. Чёрный кот с янтарными глазами обычно патрулирует кухню и галерею. Присмотритесь к миске у входа на кухню.';
    const miceText = miceSeen
      ? 'Мыши в замке наглые, но не злые. Они выглядывают из нор, бегают по своим маршрутам и первыми замечают опасность. Уголёк может погнаться за мышью, но та почти всегда успевает юркнуть в нору. Иногда кажется, что это у них такая игра.'
      : 'Где-то за шкафами и плинтусами шуршат мыши. Понаблюдайте за норками на кухне, в трапезной или библиотеке — и они обязательно попадут в журнал.';
    const catMeta = '<span>Поглаживаний: <b>' + (d.counters.catPets || 0) + '</b></span><span>Сыр в миске: <b>' + (d.flags.catFed ? 'съеден' : (d.hasCheese ? 'у вас в руках' : 'нет')) + '</b></span><span>Настроение: <b>' + (d.flags.catFed ? 'доволен вами' : 'насторожен') + '</b></span>';
    const miceMeta = '<span>Замечено мышей: <b>' + (d.counters.miceSeen || 0) + '</b></span><span>Нор в замке: <b>4</b></span><span>Статус: <b>' + (miceSeen ? 'на виду' : 'прячутся') + '</b></span>';
    return ''
      + '<div class="j-section-kicker">Те, кто не призрак</div>'
      + '<h3 class="j-title">Обитатели замка</h3>'
      + '<p class="j-lead">Пока смотритель зажигает свечи, кто-то должен следить за мышами. Этим в замке занимается кот Уголёк — с переменным успехом.</p>'
      + '<div class="j-caretakers">'
      + '  <article class="folk-card"><div class="folk-art">' + catPortraitSvg() + '</div><div class="folk-body"><h4 class="folk-name">Уголёк</h4><span class="folk-role">кот-смотритель · чёрный, с янтарными глазами</span><p class="folk-text">' + esc(catText) + '</p><div class="folk-meta">' + catMeta + '</div></div></article>'
      + '  <article class="folk-card"><div class="folk-art">' + mousePortraitSvg() + '</div><div class="folk-body"><h4 class="folk-name">Замковые мыши</h4><span class="folk-role">тайные жители · четыре норы</span><p class="folk-text">' + esc(miceText) + '</p><div class="folk-meta">' + miceMeta + '</div></div></article>'
      + '</div>'
      + '<div class="j-callout" style="margin-top:14px">Положите кусок сыра в миску Уголька на кухне — и он станет к вам заметно добрее. Сыр лежит на разделочном столе.</div>';
  }

  _renderMapNote(d) {
    if (d.quietHour) {
      this.mapNote.innerHTML = '<span><b>Тихий час.</b> Все свечи горят, колокол умолк. Замок спит.</span>';
      return;
    }
    const lit = CANDLE_ROOMS.filter((r) => d.candles[r]).length;
    const left = 5 - lit;
    const cur = ROOMS[d.room] ? ROOMS[d.room].name : 'Галерея';
    this.mapNote.innerHTML = '<span><b>Вы в комнате:</b> ' + esc(cur) + '. ' + (left > 0 ? 'Свечей осталось: <b>' + left + '</b>.' : 'Все свечи горят — жмите в колокол!') + '</span>';
  }

  _renderMap(d) {
    // Мировые границы → SVG 640×440. Карта статична; меняются только подсветка и метки.
    const minX = -12.37, maxX = 21.2, minZ = -15.3, maxZ = 13.8;
    const scale = Math.min(480 / (maxX - minX), 350 / (maxZ - minZ));
    const offX = (640 - (maxX - minX) * scale) / 2;
    const offY = (440 - (maxZ - minZ) * scale) / 2 + 3;
    const mx = (x) => offX + (x - minX) * scale;
    const my = (z) => offY + (z - minZ) * scale;
    let parts = '';
    // Сетка-подложка.
    let grid = '';
    for (let gx = -12; gx <= 21; gx += 3) {
      grid += '<line x1="' + mx(gx).toFixed(1) + '" y1="10" x2="' + mx(gx).toFixed(1) + '" y2="430" stroke="rgba(160,190,180,.055)" stroke-width="1"/>';
    }
    for (let gz = -15; gz <= 14; gz += 3) {
      grid += '<line x1="12" y1="' + my(gz).toFixed(1) + '" x2="628" y2="' + my(gz).toFixed(1) + '" stroke="rgba(160,190,180,.055)" stroke-width="1"/>';
    }
    parts += grid;
    // Комнаты.
    for (const id of ROOM_ORDER) {
      const room = ROOMS[id];
      const b = room.bounds;
      const visited = !!d.visited[id];
      const current = d.room === id;
      const x = mx(b.minX), y = my(b.minZ);
      const w = (b.maxX - b.minX) * scale, h = (b.maxZ - b.minZ) * scale;
      const fill = current ? 'rgba(255,196,119,.16)' : visited ? 'rgba(76,126,119,.20)' : 'rgba(20,34,37,.48)';
      const stroke = current ? '#ffc477' : visited ? 'rgba(147,202,193,.72)' : 'rgba(126,152,148,.32)';
      const dash = visited ? '' : ' stroke-dasharray="4 4"';
      parts += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (current ? 1.8 : 1.2) + '"' + dash + ' rx="1"/>';
      // Внутренняя рамка-полоса, как на старинном плане.
      if (visited) parts += '<rect x="' + (x + 4).toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" width="' + Math.max(0, w - 8).toFixed(1) + '" height="' + Math.max(0, h - 8).toFixed(1) + '" fill="none" stroke="' + (current ? 'rgba(255,196,119,.26)' : 'rgba(147,202,193,.16)') + '" stroke-width="1"/>';
      // Название. Для галереи — по центру, для комнат — чуть выше центра.
      const cx = x + w / 2;
      const cy = y + h / 2;
      const isHall = id === 'hall';
      const nameY = isHall ? cy - 2 : cy - 7;
      const subY = isHall ? cy + 12 : cy + 8;
      let sub = '';
      if (current) sub = 'вы здесь';
      else if (!visited) sub = 'в тумане';
      else if (id === 'hall') sub = d.quietHour ? 'тихий час' : 'колокол ждёт';
      else if (id === 'cellar') sub = d.cellarOpen ? 'проход открыт' : 'сто ключей';
      else if (id === 'observatory') sub = d.sixth ? 'свеча горит' : 'шестая свеча';
      else sub = d.candles[id] ? 'свеча горит' : 'свеча ждёт';
      const labelColor = current ? '#ffe2ac' : visited ? '#dbe8e1' : '#788b87';
      const subColor = current ? '#ffc477' : visited ? '#8ebbb3' : '#5d716e';
      parts += '<text x="' + cx.toFixed(1) + '" y="' + nameY.toFixed(1) + '" text-anchor="middle" font-family="Dozor Mono, monospace" font-size="' + (isHall ? 11 : 10.5) + '" font-weight="600" letter-spacing=".04em" fill="' + labelColor + '">' + esc(room.shortName.toUpperCase()) + '</text>';
      parts += '<text x="' + cx.toFixed(1) + '" y="' + subY.toFixed(1) + '" text-anchor="middle" font-family="Dozor Mono, monospace" font-size="7.5" letter-spacing=".03em" fill="' + subColor + '">' + sub + '</text>';
      // Метка свечи для комнат с доступной свечой.
      if (CANDLE_ROOMS.includes(id) && visited) {
        const markerX = x + w - 12, markerY = y + 12;
        const lit = !!d.candles[id];
        parts += '<circle cx="' + markerX.toFixed(1) + '" cy="' + markerY.toFixed(1) + '" r="4.5" fill="' + (lit ? '#ffc477' : 'rgba(10,17,19,.88)') + '" stroke="' + (lit ? '#ffe2ac' : 'rgba(255,196,119,.55)') + '" stroke-width="1"/>';
        if (lit) parts += '<circle cx="' + markerX.toFixed(1) + '" cy="' + markerY.toFixed(1) + '" r="8" fill="none" stroke="rgba(255,196,119,.35)" stroke-width="1"/>';
      }
    }
    // Проёмы-двери.
    const doors = [
      { x1: -8.4, z1: -3.3, x2: -6.0, z2: -3.3 }, { x1: -8.4, z1: 3.3, x2: -6.0, z2: 3.3 },
      { x1: 6.0, z1: -3.3, x2: 8.4, z2: -3.3 }, { x1: 6.0, z1: 3.3, x2: 8.4, z2: 3.3 },
      { x1: 11.0, z1: -1.3, x2: 11.0, z2: 1.3 },
      { x1: -0.8, z1: -3.3, x2: 0.8, z2: -3.3 }, { x1: -2.6, z1: 10.4, x2: -2.6, z2: 12.0 }, { x1: 2.6, z1: 3.9, x2: 2.6, z2: 5.4 },
    ];
    for (const door of doors) {
      parts += '<line x1="' + mx(door.x1).toFixed(1) + '" y1="' + my(door.z1).toFixed(1) + '" x2="' + mx(door.x2).toFixed(1) + '" y2="' + my(door.z2).toFixed(1) + '" stroke="#0a1316" stroke-width="6"/>';
      parts += '<line x1="' + mx(door.x1).toFixed(1) + '" y1="' + my(door.z1).toFixed(1) + '" x2="' + mx(door.x2).toFixed(1) + '" y2="' + my(door.z2).toFixed(1) + '" stroke="rgba(255,196,119,.6)" stroke-width="1.6" stroke-dasharray="2 3"/>';
    }
    // Роза ветров и масштаб.
    const northX = 604, northY = 38;
    parts += '<g opacity=".7"><path d="M' + northX + ' ' + (northY - 12) + 'l5 12-5-3-5 3 5-12Z" fill="#ffc477"/><text x="' + northX + '" y="' + (northY + 15) + '" text-anchor="middle" font-family="Dozor Mono, monospace" font-size="8" letter-spacing=".1em" fill="#9bb0aa">N</text></g>';
    const scaleLen = 3 * scale;
    parts += '<g opacity=".72"><line x1="22" y1="424" x2="' + (22 + scaleLen).toFixed(1) + '" y2="424" stroke="#9bb0aa" stroke-width="1.4"/><line x1="22" y1="420" x2="22" y2="428" stroke="#9bb0aa" stroke-width="1.4"/><line x1="' + (22 + scaleLen).toFixed(1) + '" y1="420" x2="' + (22 + scaleLen).toFixed(1) + '" y2="428" stroke="#9bb0aa" stroke-width="1.4"/><text x="' + (28 + scaleLen).toFixed(1) + '" y="427" font-family="Dozor Mono, monospace" font-size="8" fill="#9bb0aa">3 м</text></g>';
    // Заголовок-легенда.
    parts += '<text x="22" y="26" font-family="Dozor Mono, monospace" font-size="8" letter-spacing=".12em" fill="#6f8882">ПЛАН ЗАМКА · НОЧЬ 13</text>';
    this.mapFrame.innerHTML = '<svg class="map-svg" viewBox="0 0 640 440" role="img" aria-label="Схематичная карта замка: галерея в центре, комнаты по сторонам, башня на севере, погреб на юге и зимний сад справа">' + parts + '</svg>';
  }
}
