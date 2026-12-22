// miniGhost · js/core/state.js
// Состояние дозора, сохранение в localStorage и настройки. Без DOM-разметки и Three.js.
import {
  CANDLE_ROOMS, GHOSTS, GHOST_ORDER, GAME, NOTE_ORDER, NOTES, SAVE_VERSION,
  SETTINGS_DEFAULTS, QUALITY, ROOM_ORDER, ROOMS,
} from './config.js';
import { ITEM_ORDER, QUESTS, QUEST_ORDER } from './story.js';

const FLAG_NAMES = [
  'chestOpen', 'tomeRead', 'globeSpun', 'ladderNudged', 'musicBoxPlayed', 'portraitSeen',
  'cauldronStirred', 'organPlayed', 'windowSeen', 'fountainStarted', 'swingPushed',
  'cheeseTaken', 'cheesePlaced', 'catFed', 'mirrorSeen', 'clockSeen', 'fireStoked',
  'bellTried', 'catSpotted', 'miceSpotted', 'ghostAutoSeen',
];

const COUNTER_NAMES = [
  'interactions', 'ghostEncounters', 'catPets', 'catFed', 'miceSeen', 'bellAttempts', 'notesRead',
];

export function defaultFlags() {
  const flags = {};
  for (const name of FLAG_NAMES) flags[name] = false;
  return flags;
}

export function defaultCounters() {
  const counters = {};
  for (const name of COUNTER_NAMES) counters[name] = 0;
  return counters;
}

export function defaultState() {
  const candles = {};
  for (const room of CANDLE_ROOMS) candles[room] = false;
  const visited = {};
  for (const room of ROOM_ORDER) visited[room] = room === 'hall';
  return {
    version: SAVE_VERSION,
    started: true,
    createdAt: Date.now(),
    savedAt: 0,
    elapsed: 0,
    room: 'hall',
    visited,
    candles,
    notes: [],
    ghosts: {},
    hasCheese: false,
    quietHour: false,
    endingSeen: false,
    flags: defaultFlags(),
    counters: defaultCounters(),
    stats: { endings: 0, steps: 0, distance: 0 },
    // Сюжет v2: вещи (held/given), буквы имени, двери и финал.
    items: {}, letters: [], asked: {}, uses: {},
    cellarOpen: false, towerOpen: false, sixth: false, dawn: false,
  };
}

// Приводим прочитанные данные к актуальной схеме: старые/битые поля не ломают игру.
export function hydrateState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  base.createdAt = Number(raw.createdAt) || Date.now();
  base.savedAt = Number(raw.savedAt) || 0;
  base.elapsed = Math.max(0, Number(raw.elapsed) || 0);
  base.started = raw.started !== false;
  base.quietHour = !!raw.quietHour;
  base.endingSeen = !!raw.endingSeen;
  base.hasCheese = !!raw.hasCheese;
  base.room = ROOMS[raw.room] ? raw.room : 'hall';
  if (raw.visited && typeof raw.visited === 'object') {
    for (const room of ROOM_ORDER) base.visited[room] = room === 'hall' ? true : !!raw.visited[room];
  }
  if (raw.candles && typeof raw.candles === 'object') {
    for (const room of CANDLE_ROOMS) base.candles[room] = !!raw.candles[room];
  }
  if (Array.isArray(raw.notes)) {
    base.notes = NOTE_ORDER.filter((id) => raw.notes.includes(id));
  }
  if (raw.ghosts && typeof raw.ghosts === 'object') {
    for (const id of GHOST_ORDER) {
      const rec = raw.ghosts[id];
      if (rec && (rec.seen || rec.count > 0)) {
        base.ghosts[id] = { seen: true, count: Math.max(1, Math.floor(Number(rec.count) || 1)) };
      }
    }
  }
  if (raw.flags && typeof raw.flags === 'object') {
    for (const name of FLAG_NAMES) base.flags[name] = !!raw.flags[name];
  }
  if (raw.counters && typeof raw.counters === 'object') {
    for (const name of COUNTER_NAMES) base.counters[name] = Math.max(0, Math.floor(Number(raw.counters[name]) || 0));
  }
  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.endings = Math.max(0, Math.floor(Number(raw.stats.endings) || 0));
    base.stats.steps = Math.max(0, Math.floor(Number(raw.stats.steps) || 0));
    base.stats.distance = Math.max(0, Number(raw.stats.distance) || 0);
  }
  for (const id of ITEM_ORDER) {
    const v = raw.items && raw.items[id];
    if (v === 'held' || v === 'given') base.items[id] = v;
  }
  if (Array.isArray(raw.letters)) base.letters = QUEST_ORDER.filter((id) => raw.letters.includes(id));
  for (const id of Object.keys(QUESTS)) if (raw.asked && raw.asked[id]) base.asked[id] = true;
  for (const key of ['cellarOpen', 'towerOpen', 'sixth', 'dawn']) base[key] = !!raw[key];
  return base;
}

export function hasProgress(data) {
  if (!data) return false;
  const visited = Object.values(data.visited || {}).filter(Boolean).length;
  return visited > 1
    || Object.values(data.candles || {}).some(Boolean)
    || (data.notes || []).length > 0
    || Object.keys(data.ghosts || {}).length > 0
    || data.quietHour || data.endingSeen || data.hasCheese
    || Object.values(data.flags || {}).some(Boolean)
    || (data.counters && data.counters.interactions > 0);
}

function readJSON(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function writeJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

export function removeStored(key) {
  try { window.localStorage.removeItem(key); } catch (e) { /* приватный режим / file:// */ }
}

export class GameState {
  constructor() {
    this.listeners = new Set();
    const raw = readJSON(GAME.storageKey);
    this.hasSave = !!raw && hasProgress(raw);
    this.data = this.hasSave ? hydrateState(raw) : defaultState();
    this.data.started = this.hasSave ? this.data.started : false;
    this.storageOk = true;
    this._testStorage();
    this._lastSaveAt = 0;
    this.dirty = false;
    // После clearSave() до перезагрузки страницы pagehide не должен вернуть сохранение.
    this._suppressSave = false;
  }

  _testStorage() {
    try {
      const k = 'minighost.__probe';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
    } catch (e) { this.storageOk = false; }
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type, payload = {}) {
    for (const fn of this.listeners) {
      try { fn(type, payload); } catch (err) { console.warn('[state] listener', type, err); }
    }
  }

  // Начать новый дозор. Настройки живут отдельно и не сбрасываются.
  newGame() {
    this.data = defaultState();
    this.data.started = true;
    this.hasSave = true;
    this._suppressSave = false;
    this.save(true);
    this.emit('reset', {});
    return this.data;
  }

  // Продолжить загруженное сохранение (используется после титульного экрана).
  resume() {
    this.data.started = true;
    this.hasSave = true;
    this.save(true);
    return this.data;
  }

  // Стереть сохранение и вернуться к чистому состоянию (кнопка на титульном экране).
  clearSave() {
    this._suppressSave = true;
    removeStored(GAME.storageKey);
    this.data = defaultState();
    this.data.started = false;
    this.hasSave = false;
    this.emit('reset', { cleared: true });
    return this.data;
  }

  save(force = false) {
    if (this._suppressSave) return false;
    const now = Date.now();
    if (!force && now - this._lastSaveAt < 180) return this.storageOk;
    this._lastSaveAt = now;
    this.data.savedAt = now;
    this.storageOk = writeJSON(GAME.storageKey, this.data);
    this.dirty = !this.storageOk;
    return this.storageOk;
  }

  // Небольшая запись времени раз в несколько секунд, чтобы не дёргать localStorage каждый кадр.
  tickSave(elapsed, dt) {
    this.data.elapsed = elapsed;
    const now = Date.now();
    if (now - this._lastSaveAt > 4000) this.save(true);
  }

  get room() { return this.data.room; }
  get candlesLit() { return CANDLE_ROOMS.filter((room) => this.data.candles[room]).length; }
  get allCandlesLit() { return this.candlesLit >= CANDLE_ROOMS.length; }
  get notesCount() { return this.data.notes.length; }
  get ghostsCount() { return Object.keys(this.data.ghosts).length; }
  get hasCheese() { return this.data.hasCheese; }

  getDerived() {
    const data = this.data;
    return {
      candlesLit: CANDLE_ROOMS.filter((room) => data.candles[room]).length,
      candlesTotal: CANDLE_ROOMS.length,
      allCandlesLit: CANDLE_ROOMS.every((room) => data.candles[room]),
      candles: { ...data.candles },
      notesCount: data.notes.length,
      notesTotal: NOTE_ORDER.length,
      ghostsCount: Object.keys(data.ghosts).length,
      ghostsTotal: GHOST_ORDER.length,
      roomsVisited: ROOM_ORDER.filter((room) => data.visited[room]).length,
      hasCheese: data.hasCheese,
      quietHour: data.quietHour,
    };
  }

  setRoom(room) {
    if (!ROOMS[room]) return false;
    this.data.room = room;
    if (!this.data.visited[room]) {
      this.data.visited[room] = true;
      this.save();
      this.emit('visit', { room, first: true });
      return true;
    }
    return false;
  }

  lightCandle(room) {
    if (!CANDLE_ROOMS.includes(room) || this.data.candles[room]) return false;
    this.data.candles[room] = true;
    this.save(true);
    this.emit('candle', {
      room, count: this.candlesLit, total: CANDLE_ROOMS.length, all: this.allCandlesLit,
    });
    return true;
  }

  collectNote(id) {
    if (!NOTES[id] || this.data.notes.includes(id)) return false;
    this.data.notes.push(id);
    this.save(true);
    this.emit('note', { id, count: this.notesCount, total: NOTE_ORDER.length });
    return true;
  }

  seeGhost(id) {
    if (!GHOSTS[id]) return false;
    const rec = this.data.ghosts[id];
    const isNew = !rec;
    if (rec) rec.count += 1;
    else this.data.ghosts[id] = { seen: true, count: 1 };
    this.data.counters.ghostEncounters += 1;
    this.save(true);
    this.emit('ghost', {
      id, isNew, count: rec ? rec.count : 1, total: this.ghostsCount,
    });
    return isNew;
  }

  setFlag(name, value = true) {
    if (!(name in this.data.flags)) return false;
    const changed = this.data.flags[name] !== value;
    this.data.flags[name] = value;
    if (changed) {
      this.save();
      this.emit('flag', { name, value });
    }
    return changed;
  }

  getFlag(name) { return !!this.data.flags[name]; }

  countInteraction() {
    this.data.counters.interactions += 1;
  }

  takeCheese() {
    if (this.data.hasCheese || this.data.flags.cheeseTaken) return false;
    this.data.hasCheese = true;
    this.data.flags.cheeseTaken = true;
    this.save(true);
    this.emit('cheese', { hasCheese: true });
    return true;
  }

  placeCheese() {
    if (!this.data.hasCheese) return false;
    this.data.hasCheese = false;
    this.data.flags.cheesePlaced = true;
    this.save(true);
    this.emit('cheese', { hasCheese: false, placed: true });
    return true;
  }

  petCat() {
    this.data.counters.catPets += 1;
    this.data.flags.catSpotted = true;
    this.save();
    this.emit('catpet', { count: this.data.counters.catPets });
    return this.data.counters.catPets;
  }

  catFed() {
    const first = !this.data.flags.catFed;
    this.data.flags.catFed = true;
    this.data.counters.catFed += 1;
    this.save(true);
    this.emit('catfed', { first, count: this.data.counters.catFed });
    return first;
  }

  finishEnding() {
    const first = !this.data.quietHour;
    this.data.quietHour = true;
    this.data.endingSeen = true;
    this.data.flags.bellTried = true;
    this.data.stats.endings += 1;
    this.save(true);
    this.emit('ending', { first });
    return first;
  }

  finishDawn() {
    this.data.quietHour = true;
    this.data.endingSeen = true;
    this.data.dawn = true;
    this.data.stats.endings += 1;
    this.save(true);
    this.emit('ending', { dawn: true });
  }

  // Сводка для финального экрана.
  summary() {
    const d = this.data;
    return {
      elapsed: d.elapsed,
      candles: this.candlesLit,
      ghosts: this.ghostsCount,
      notes: this.notesCount,
      catPets: d.counters.catPets,
      catFed: d.counters.catFed,
      interactions: d.counters.interactions,
      endings: d.stats.endings,
      letters: d.letters.length,
      dawn: d.dawn,
    };
  }
}

export function formatElapsed(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}

// ---- Настройки -------------------------------------------------------------

export function defaultSettings() {
  return { ...SETTINGS_DEFAULTS };
}

export function loadSettings() {
  const raw = readJSON(GAME.settingsKey);
  const out = defaultSettings();
  if (!raw || typeof raw !== 'object') return out;
  out.sound = raw.sound !== false;
  out.music = raw.music !== false;
  out.quality = QUALITY[raw.quality] ? raw.quality : 'auto';
  out.sensitivity = Math.min(2.5, Math.max(0.35, Number(raw.sensitivity) || 1));
  out.grain = raw.grain !== false;
  out.screenShake = raw.screenShake !== false;
  out.shadows = raw.shadows !== false;
  return out;
}

export function saveSettings(settings) {
  return writeJSON(GAME.settingsKey, settings);
}

export function clearAllStorage() {
  removeStored(GAME.storageKey);
  removeStored(GAME.settingsKey);
}

export { FLAG_NAMES, COUNTER_NAMES };
