// miniGhost · js/core/audio-bank.js
// Банк сэмплов: читает window.__MG_AUDIO__ = { ключ: base64(mp3) }, декодирует порциями
// (важное первым, по одному файлу за раз, без фризов) и отдаёт AudioBuffer по ключу.
// Музыка декодируется только по запросу и выгружается: минута стерео — это около 20 МБ памяти.
import { LOOPS, LOOP_PAD } from './audio-loops.js';

// Имя эффекта → сэмплы. n: число вариаций (key_1…key_n), g: громкость, send: доля в реверберацию,
// jp/jg: случайный разброс высоты и громкости, hf: срез ВЧ для «далёких» звуков.
const S = (key, n, g, send = 0.22, jp = 0.03, jg = 0.08, more) => ({ key, n, g, send, jp, jg, ...more });
export const BANK = Object.assign(Object.create(null), {
  uiClick: S('ui_click', 2, 0.62, 0), uiOpen: S('ui_open', 1, 0.62, 0.05, 0), uiClose: S('ui_close', 1, 0.62, 0.05, 0),
  stepStone: S('step_stone', 6, 0.5, 0.3, 0.06, 0.2), stepWood: S('step_wood', 6, 0.5, 0.2, 0.06, 0.2), stepCarpet: S('step_carpet', 5, 0.34, 0.08, 0.07, 0.2),
  candleLight: S('candle_light', 1, 0.62, 0.25), candleFlare: S('candle_flare', 1, 0.7, 0.3, 0.01),
  bookOpen: S('book_open', 1, 0.6), pageTurn: S('page_turn', 5, 0.75, 0.15, 0.05), globeSpin: S('globe_spin', 1, 0.6),
  ladderCreak: S('ladder_creak', 1, 0.6), musicBox: S('music_box', 1, 0.8, 0.3, 0, 0, { layer: 'music', lock: 13.4, duck: 0.12 }),
  organ: S('organ', 1, 0.7, 0.4, 0, 0, { layer: 'music', lock: 5.4, duck: 0.15 }),
  bellSmall: S('bell_small', 2, 0.55, 0.35, 0.004), bell: S('bell', 1, 0.62, 0.35, 0, 0, { strong: 'bell_strong', duck: 0.3 }),
  chestOpen: S('chest_open', 1, 0.7), clockTick: S('clock_tick', 2, 0.6, 0.25, 0.01, 0.04, { tock: true }),
  fireStoke: S('fire_stoke', 1, 0.7, 0.15), fireCrackle: S('fire_crackle', 5, 0.5, 0.15, 0.1, 0.3),
  catMeow: S('cat_meow', 5, 0.6, 0.18, 0.04), catPurr: S('cat_purr_loop', 1, 0.5, 0.03, 0.03, 0, { dur: 3.4, fade: 0.5 }), catPounce: S('cat_pounce', 2, 0.6, 0.12),
  mouseSqueak: S('mouse_squeak', 4, 0.7, 0.15, 0.06), cheeseTake: S('cheese_take', 1, 0.85, 0.05), mouseTrap: S('mouse_trap', 1, 0.75),
  bowlPlace: S('bowl_place', 1, 0.62), cauldronStir: S('cauldron_stir', 1, 0.7), bubbles: S('bubbles', 3, 0.5, 0.12, 0.1, 0.3),
  fountainStart: S('fountain_start', 1, 0.7, 0.3), swingCreak: S('swing_creak', 1, 0.55, 0.3), creak: S('creak', 5, 0.55, 0.4, 0.1, 0.25),
  ghostWhisper: S('ghost_whisper', 5, 0.75, 0.35, 0.05, 0.1), ghostAppear: S('ghost_appear', 1, 0.8, 0.35, 0.02), ghostVanish: S('ghost_vanish', 1, 0.8, 0.35, 0.02),
  notePickup: S('note_pickup', 1, 0.6, 0.25, 0), chime: S('chime', 2, 0.7, 0.3, 0), deny: S('deny', 1, 0.75, 0.05, 0),
  ending: S('ending', 1, 0.95, 0.15, 0, 0, { layer: 'music', lock: 11, duck: 0.08 }), unlock: S('unlock', 1, 0.7, 0.25, 0),
  doorOpen: S('door_open', 2, 0.72, 0.35), doorLocked: S('door_locked', 2, 0.7, 0.3), leverPull: S('lever_pull', 1, 0.8, 0.35),
  lockClick: S('lock_click', 3, 0.75, 0.2, 0.05), lockOpen: S('lock_open', 1, 0.75, 0.3), itemPickup: S('item_pickup', 1, 0.62, 0.25, 0),
  itemGive: S('item_give', 1, 0.72, 0.3, 0, 0, { duck: 0.45 }), thunder: S('thunder', 3, 0.85, 0.2, 0.06, 0.15),
  owlHoot: S('owl_hoot', 2, 0.6, 0.4, 0.04), ravenCaw: S('raven_caw', 3, 0.55, 0.35, 0.05), armorClank: S('armor_clank', 3, 0.55, 0.35, 0.05),
  chessMove: S('chess_move', 3, 0.75, 0.15, 0.05), potClang: S('pot_clang', 2, 0.5, 0.25, 0.05), barrelKnock: S('barrel_knock', 2, 0.7, 0.35, 0.05),
  wineTap: S('wine_tap', 1, 0.6, 0.2), bottleClink: S('bottle_clink', 3, 0.6, 0.25, 0.05), glassTing: S('glass_ting', 4, 0.65, 0.3, 0.05),
  telescopeTurn: S('telescope_turn', 1, 0.62, 0.3), starChime: S('star_chime', 2, 0.72, 0.4, 0), orreryTurn: S('orrery_turn', 1, 0.7, 0.3, 0),
  wingsFlap: S('wings_flap', 2, 0.65, 0.3, 0.06), batFlutter: S('bat_flutter', 3, 0.7, 0.3, 0.08),
  dawn: S('dawn', 1, 0.95, 0.15, 0, 0, { layer: 'music', lock: 11, duck: 0.08 }), chainRattle: S('chain_rattle', 3, 0.6, 0.35, 0.06),
  harpString: S('harp_string', 4, 0.65, 0.3, 0), bookFall: S('book_fall', 3, 0.6, 0.25, 0.05), waterDrip: S('water_drip', 4, 0.6, 0.45, 0.1, 0.3),
  stoneGrind: S('stone_grind', 1, 0.75, 0.3),
});

// Порядок декодирования: то, что нужно в первые секунды; остальное — по алфавиту.
const FIRST = ['ui_click', 'ui_open', 'ui_close', 'step_carpet', 'step_stone', 'wind_loop', 'fire_loop', 'clock_tick', 'creak', 'note_pickup', 'candle_light', 'candle_flare', 'ghost_appear', 'ghost_whisper', 'step_wood', 'door_open', 'chime'];

const b64 = (s) => {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(s).buffer;
  const bin = atob(s), n = bin.length, out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

export class SampleBank {
  constructor(ctx, source) {
    this.ctx = ctx;
    this.src = source || (typeof globalThis !== 'undefined' && globalThis.__MG_AUDIO__) || {};
    this.map = new Map();          // ключ → { buffer, offset, loopStart, loopEnd }
    this.pending = new Map();      // ключ → Promise
    this.failed = new Set();
    this.last = Object.create(null);
    this.closed = false; this._timer = 0;
    const rank = (k) => { const i = FIRST.findIndex((f) => k.startsWith(f)); return i < 0 ? 99 : i; };
    this.queue = Object.keys(this.src).filter((k) => !k.startsWith('mus_')).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
    this.total = this.queue.length;
  }
  has(key) { return typeof this.src[key] === 'string'; }
  get(key) { return this.map.get(key) || null; }
  // Фоновая очередь: после каждого файла отдаём управление кадру.
  start() {
    if (this.closed || this._timer) return;
    const step = async () => {
      this._timer = 0;
      const key = this.queue.shift();
      if (!key || this.closed) return;
      await this.load(key);
      if (!this.closed) this._timer = setTimeout(step, 12);
    };
    this._timer = setTimeout(step, 0);
  }
  load(key) {
    if (this.map.has(key)) return Promise.resolve(this.map.get(key));
    if (this.pending.has(key)) return this.pending.get(key);
    if (!this.has(key) || this.failed.has(key) || this.closed) return Promise.resolve(null);
    const p = this._decode(key).catch(() => { this.failed.add(key); return null; }).then((e) => { this.pending.delete(key); return e; });
    this.pending.set(key, p);
    return p;
  }
  async _decode(key) {
    const data = b64(this.src[key]);
    // Форма с колбэками нужна старому Safari; промис — всем остальным.
    const buffer = await new Promise((res, rej) => {
      const r = this.ctx.decodeAudioData(data, res, rej);
      if (r && r.then) r.then(res, rej);
    });
    if (this.closed || !buffer) return null;
    const e = { buffer, offset: 0, loopStart: 0, loopEnd: 0 };
    if (LOOPS[key]) {
      // Файл петли — это [хвост | петля | начало]: содержимое периодично, поэтому сдвиг декодера
      // (задержка mp3) одинаков в точках loopStart и loopEnd и стык не слышен.
      e.loopStart = LOOP_PAD; e.loopEnd = LOOP_PAD + LOOPS[key]; e.offset = LOOP_PAD;
      if (e.loopEnd > buffer.duration) return null;
    } else {
      // Срезаем тишину, которую добавил кодировщик: иначе шаги и щелчки запаздывают.
      const d = buffer.getChannelData(0), max = Math.min(d.length, Math.floor(buffer.sampleRate * 0.12));
      let i = 0; while (i < max && Math.abs(d[i]) < 0.004) i++;
      e.offset = i >= max ? 0 : Math.max(0, i / buffer.sampleRate - 0.003);
    }
    this.map.set(key, e);
    return e;
  }
  drop(key) { this.map.delete(key); }
  // Вариация без немедленного повтора; пока декодирована лишь часть — берём из готовых.
  pick(def, o) {
    if (def.strong && o.strong) return this.get(def.strong) || this.get(def.key);
    if (def.n === 1) return this.get(def.key);
    if (def.tock) return this.get(def.key + (o.tock ? '_2' : '_1'));
    const ready = [];
    for (let i = 1; i <= def.n; i++) if (this.map.has(def.key + '_' + i)) ready.push(i);
    if (!ready.length) return null;
    let i = ready[(Math.random() * ready.length) | 0];
    if (ready.length > 1 && i === this.last[def.key]) i = ready[(ready.indexOf(i) + 1 + ((Math.random() * (ready.length - 1)) | 0)) % ready.length];
    this.last[def.key] = i;
    return this.get(def.key + '_' + i);
  }
  close() { this.closed = true; if (this._timer) clearTimeout(this._timer); this._timer = 0; this.queue.length = 0; this.map.clear(); }
}
