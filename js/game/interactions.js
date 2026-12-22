// miniGhost · js/game/interactions.js
// Сценарии взаимодействия с предметами и котом: подсказки, свечи, записки,
// призрачные триггеры, сыр для Уголька и Полночный колокол. Вся логика — здесь,
// визуальные ручки предметов вызывает world.api, звук — CastleAudio, тексты — HUD.
import { CANDLE_ROOMS, CANDLES, GHOSTS, NOTES, ROOMS } from '../core/config.js';
import { NOTE_HOTSPOTS } from '../core/story.js';

// ---- Призрачные маршруты ----------------------------------------------------
// Точки [x,z] лежат на свободных от мебели проходах. Призраки парят, поэтому
// им не нужны коллизии, но маршруты не должны проходить сквозь стены.
const CANDLE_GHOSTS = {
  library: { ghost: 'scribe', path: [[-10.45, -9.55], [-9.4, -9.05], [-8.35, -8.75], [-7.95, -8.25]], duration: 13, facePlayer: true },
  dining: { ghost: 'lady', path: [[-10.25, 7.85], [-9.9, 7.05], [-9.6, 6.15], [-9.35, 5.45]], duration: 13, facePlayer: true },
  kitchen: { ghost: 'cook', path: [[10.45, 9.65], [9.7, 10.15], [8.95, 9.7], [8.55, 8.95]], duration: 13, facePlayer: true },
  chapel: { ghost: 'organist', path: [[6.4, -12.2], [6.8, -11.2], [7.1, -10.2], [7.2, -9.15]], duration: 13, facePlayer: true },
  orangery: { ghost: 'gardener', path: [[18.4, -2.45], [18.0, -1.6], [17.35, -0.9], [16.85, -0.1]], duration: 13, facePlayer: true },
};

const OBJECT_GHOSTS = {
  tome: { ghost: 'scribe', path: [[-10.4, -10.05], [-9.2, -9.25], [-8.2, -8.65], [-7.85, -8.15]], duration: 13, facePlayer: true },
  globe: { ghost: 'wanderer', path: [[-10.55, -6.45], [-10.05, -7.1], [-9.35, -7.85], [-8.95, -8.45]], duration: 10, facePlayer: false },
  clock: { ghost: 'wanderer', path: [[8.85, 0.8], [7.45, 0.3], [6.2, -0.25], [5.0, 0.25]], duration: 12, facePlayer: false },
  mirror: { ghost: 'lady', path: [[-8.25, 1.95], [-8.8, 1.35], [-9.35, 1.05], [-9.95, 1.2]], duration: 12, facePlayer: true },
  portrait: { ghost: 'lady', path: [[-10.6, 8.0], [-10.02, 8.0], [-9.5, 7.65], [-9.15, 7.3]], duration: 13, facePlayer: true },
  musicbox: { ghost: 'dancer', path: [[-4.15, 9.1], [-3.75, 8.2], [-4.15, 7.15], [-3.75, 6.2], [-4.15, 7.15], [-3.75, 8.2], [-4.15, 9.1]], duration: 14, loop: true, facePlayer: false },
  cauldron: { ghost: 'cook', path: [[10.65, 10.0], [10.05, 10.5], [9.3, 10.65], [8.8, 9.95]], duration: 12, facePlayer: true },
  organ: { ghost: 'organist', path: [[10.0, -8.35], [9.15, -7.9], [8.3, -7.4], [7.65, -6.85]], duration: 13, facePlayer: true },
  window: { ghost: 'wanderer', path: [[7.2, -4.4], [7.05, -5.5], [6.85, -6.6], [6.7, -7.7]], duration: 10, facePlayer: false },
  fountain: { ghost: 'gardener', path: [[18.4, 0.9], [17.6, 1.7], [16.9, 1.8], [16.2, 1.3]], duration: 13, facePlayer: true },
  swing: { ghost: 'child', path: [[14.0, 2.82], [14.65, 2.02], [15.25, 1.5], [15.8, 2.02], [15.1, 2.42], [14.48, 2.82], [14.0, 2.82]], duration: 12, loop: true, facePlayer: false },
};

// ---- Тексты-настроения ------------------------------------------------------
const FLAVOR = {
  candleLit: 'Свеча памяти горит ровно. Пламя не дрожит, будто замок затаил дыхание.',
  clock: [
    'Часы показывают 23:59. Маятник качает время назад: тик… так… тик…',
    'Стрелки не сдвинулись ни на минуту. Кажется, для этих часов полночь уже наступила.',
    'За стеклом часов мелькает отражение — не ваше. Вы моргаете, и оно исчезает.',
  ],
  mirror: [
    'В зеркале на миг отражается кто-то ещё. Он стоит у вас за спиной.',
    'Зеркало заволакивает холодом. Отражение задерживается на секунду дольше вас.',
    'В глубине зеркала мелькает подол платья. Вы оборачиваетесь — никого.',
  ],
  fireplace: [
    'Угли вспыхивают. На миг в камине проступает чей-то профиль — и тает в искрах.',
    'Огонь оживает, обдавая лицо теплом. В замке становится на один страх меньше.',
    'Поленья трещат. Искры взлетают вверх и гаснут, не долетев до потолка.',
  ],
  ladder: [
    'Стремянка скрипит и съезжает на полшага. Выше — только пыль и ещё одна книга без названия.',
    'Колёсики стремянки визжат по полу. На верхней полке что-то шелестит страницами.',
  ],
  globe: [
    'Глобус всё ещё вращается. Кто-то только что его отпустил.',
    'На карте — страны, которых больше нет. Глобус делает последний оборот и замирает.',
  ],
  musicbox: [
    'Шкатулка играет вальс. В пустом зале кто-то кружится в такт.',
    'Мелодия плывёт между стульями. Одна из пар за столом — лишняя.',
  ],
  organ: [
    'Орган оживает. Трубы вздыхают, и в часовне становится на одного слушателя больше.',
    'Аккорд плывёт под своды. Скамьи пусты, но кажется, что кто-то подпевает.',
  ],
  swing: [
    'Качели скрипят и начинают качаться. На них кто-то маленький.',
    'Веревки натягиваются, доски взлетают вверх. Ветер здесь ни при чём.',
  ],
  catPet: [
    'Уголёк довольно зажмуривается. Кажется, вы ему нравитесь.',
    'Уголёк выгибает спину под ладонью. Мурчание отдаётся в пальцах.',
    'Хвост Уголька медленно описывает дугу. Он определённо не против.',
    'Уголёк урчит, как старый радиатор. Мыши могут спать спокойно — пока что.',
  ],
  catPetAgain: 'Уголёк щурится и бодает вашу ладонь. Мурчание становится громче.',
  fedHint: 'В миске Уголька пусто. Он будет очень признателен за кусочек сыра с кухонного стола.',
  fedDone: 'Миска пуста. Уголёк уже получил свой сыр и довольно щурится.',
  cheesePlaced: 'Вы кладёте сыр в миску. Уголёк уже идёт к ней.',
  cheeseTaken: 'Кусок сыра у вас. Угольку он понравится больше, чем мышам.',
  fountainAgain: 'Фонтан тихо поёт о свете. Вода в чаше дрожит, хотя её никто не касается.',
};

const SIMPLE_PROMPTS = {
  'hall-clock': ['Осмотреть', 'старинные часы'],
  'hall-mirror': ['Заглянуть в', 'тусклое зеркало'],
  'hall-fireplace': ['Пошевелить', 'угли в камине'],
  'library-tome': ['Прочитать', 'раскрытый том'],
  'library-globe': ['Покрутить', 'старый глобус'],
  'library-ladder': ['Тронуть', 'библиотечную стремянку'],
  'dining-musicbox': ['Завести', 'музыкальную шкатулку'],
  'dining-portrait': ['Рассмотреть', 'портрет хозяйки'],
  'kitchen-cauldron': ['Заглянуть в', 'старый котёл'],
  'kitchen-cheese': ['Взять', 'кусок сыра'],
  'chapel-organ': ['Сыграть на', 'старом органе'],
  'chapel-window': ['Рассмотреть', 'витраж'],
  'orangery-swing': ['Толкнуть', 'старые качели'],
};

export class Interactions {
  constructor(game) {
    this.game = game;
    this.handlers = {
      'hall-bell': () => this.hallBell(),
      'hall-clock': () => this.hallClock(),
      'hall-mirror': () => this.hallMirror(),
      'hall-chest': () => this.hallChest(),
      'hall-fireplace': () => this.hallFireplace(),
      'library-candle': () => this.candle('library'),
      'library-tome': () => this.libraryTome(),
      'library-globe': () => this.libraryGlobe(),
      'library-ladder': () => this.libraryLadder(),
      'dining-candle': () => this.candle('dining'),
      'dining-musicbox': () => this.diningMusicbox(),
      'dining-portrait': () => this.diningPortrait(),
      'kitchen-candle': () => this.candle('kitchen'),
      'kitchen-cheese': () => this.kitchenCheese(),
      'kitchen-cauldron': () => this.kitchenCauldron(),
      'kitchen-catbowl': () => this.kitchenCatbowl(),
      'chapel-candle': () => this.candle('chapel'),
      'chapel-organ': () => this.chapelOrgan(),
      'chapel-window': () => this.chapelWindow(),
      'orangery-candle': () => this.candle('orangery'),
      'orangery-fountain': () => this.orangeryFountain(),
      'orangery-swing': () => this.orangerySwing(),
    };
  }

  get state() { return this.game.state; }
  get data() { return this.game.state.data; }
  get world() { return this.game.world; }
  get hud() { return this.game.hud; }
  get audio() { return this.game.audio; }
  get player() { return this.game.player; }
  get ghosts() { return this.game.ghosts; }

  _pp() {
    const p = this.player;
    return { x: p.x, y: p.eye, z: p.z };
  }

  _sound(name, opts) {
    if (this.audio && typeof this.audio.play === 'function') this.audio.play(name, opts);
  }

  // Список активных точек: убранный сыр и отработавший колокол исчезают из прицела.
  availableHotspots() {
    const hotspots = this.world.hotspots || [];
    const d = this.data;
    return hotspots.filter((h) => {
      if (h.id === 'kitchen-cheese' && (d.hasCheese || d.flags.cheeseTaken)) return false;
      if (h.id === 'hall-bell' && d.quietHour) return !!(this.game.quest && this.game.quest.canDawn);
      if (h.available && !h.available(d)) return false;
      return true;
    });
  }

  // Подсказка для HUD. Возвращает {verb, text, disabled} или null.
  getPrompt(target) {
    if (!target) return null;
    if (target.type === 'cat') return { verb: 'Погладить', text: 'Уголька' };
    const id = target.id;
    if (!id) return null;
    const d = this.data;
    if (id === 'hall-bell') {
      return { verb: 'Позвонить в', text: 'Полночный колокол' };
    }
    if (id === 'hall-chest') {
      return d.flags.chestOpen
        ? { verb: 'Перечитать', text: 'устав смотрителя' }
        : { verb: 'Открыть', text: 'дорожный сундук' };
    }
    if (id === 'dining-candle' || id === 'library-candle' || id === 'kitchen-candle' || id === 'chapel-candle' || id === 'orangery-candle') {
      const room = id.split('-')[0];
      return d.candles[room]
        ? { verb: 'Посмотреть на', text: 'свечу памяти' }
        : { verb: 'Зажечь', text: 'свечу памяти' };
    }
    if (id === 'kitchen-catbowl') {
      return d.hasCheese
        ? { verb: 'Положить', text: 'сыр в миску Уголька' }
        : { verb: 'Осмотреть', text: 'миску Уголька' };
    }
    if (id === 'orangery-fountain') {
      return d.flags.fountainStarted
        ? { verb: 'Послушать', text: 'фонтан' }
        : { verb: 'Осмотреть', text: 'сухой фонтан' };
    }
    const pair = SIMPLE_PROMPTS[id];
    if (pair) return { verb: pair[0], text: pair[1] };
    const h = target.hotspot;
    return h && h.verb ? { verb: h.verb, text: h.label || '' } : null;
  }

  // Главная точка входа: Game вызывает её по E / клику по подсказке.
  interact(target) {
    if (!target) return false;
    if (target.type === 'cat') {
      this.state.countInteraction();
      this.petCat();
      this.game.refreshPrompt();
      return true;
    }
    const handler = this.handlers[target.id] || (target.hotspot ? (t) => this.generic(t.hotspot) : null);
    if (!handler) return false;
    if (target.type === 'hotspot') {
      // Повторная проверка доступности: сыр мог быть взят в этом же кадре.
      if (!this.availableHotspots().some((h) => h.id === target.id)) return false;
    }
    this.state.countInteraction();
    handler(target);
    this.game.refreshPrompt();
    return true;
  }

  // Обобщённый предмет (контракт v2): действие, звук и строка по кругу.
  generic(h) {
    const uses = this.data.uses, count = uses[h.id] || 0;
    uses[h.id] = count + 1;
    const g = this.game;
    const ctx = {
      game: g, state: this.state, hud: this.hud, count,
      sound: (name, opts) => this._sound(name, opts), spawnGhost: (id, opts) => this._spawn(id, opts), readNote: (id) => g.readNote(id),
    };
    let line = null;
    if (h.id === 'observatory-candle') line = g.quest.lightSixth();
    else if (h.onUse) line = h.onUse(ctx);
    if (h.sound) this._sound(h.sound, { pos: h.point, ...(h.soundOpts || {}) });
    const note = NOTE_HOTSPOTS[h.id];
    if (note) {
      if (this.state.collectNote(note)) this._sound('notePickup', { gain: 0.65 });
      g.readNote(note);
      return;
    }
    if (typeof line !== 'string') line = h.lines && h.lines.length ? h.lines[count % h.lines.length] : null;
    if (line) this.hud.toast(line, { icon: h.icon || '✦', tone: h.tone || 'info', duration: 3000 + line.length * 22 });
  }

  // ---- Призраки ---------------------------------------------------------------
  _spawn(kind, opts = {}) {
    // Хранитель уже живёт здесь: он радуется, а не появляется вторым экземпляром.
    if (this.game.quest && this.game.quest.isResident(kind)) { this.ghosts.setEmotion(kind, 'joy'); return true; }
    if (!this.ghosts || this.data.quietHour) return false;
    const ghosts = this.ghosts;
    if (ghosts.count >= 2) return false;
    if (typeof ghosts.has === 'function' && ghosts.has(kind)) return false;
    const ok = ghosts.spawn(kind, { duration: 11, ...opts });
    if (ok) {
      this._sound('ghostAppear', { gain: 0.75 });
      if (this.player) this.player.addShake(0.16, 0.45);
    }
    return ok;
  }

  _spawnFrom(table, key) {
    const cfg = table[key];
    if (!cfg) return false;
    const { ghost, ...opts } = cfg;
    return this._spawn(ghost, opts);
  }

  // ---- Свечи памяти -----------------------------------------------------------
  candle(room) {
    const d = this.data;
    const def = ROOMS[room];
    if (d.candles[room]) {
      this.hud.toast(FLAVOR.candleLit, { icon: '✦', tone: 'note', duration: 3200 });
      return;
    }
    const lit = this.state.lightCandle(room);
    if (!lit) return;
    const api = this.world.api && this.world.api[room];
    if (api && typeof api.setCandleLit === 'function') api.setCandleLit(true);
    if (this.world.castle && typeof this.world.castle.setRoomLit === 'function') {
      this.world.castle.setRoomLit(room, true);
    }
    this._sound('candleLight');
    this._sound('candleFlare', { gain: 0.7 });
    if (this.player) this.player.addShake(0.14, 0.32);
    if (this.game.pulseFlash) this.game.pulseFlash(0.16);
    this.hud.toast(def.candleLine, { icon: '✦', tone: 'note', duration: 4800 });
    this._spawnFrom(CANDLE_GHOSTS, room);
    if (this.state.allCandlesLit) {
      this.hud.toast('Все пять свечей памяти горят. Полночный колокол ждёт в Главной галерее.', {
        icon: '◈', tone: 'good', duration: 5600,
      });
    }
  }

  // ---- Главная галерея --------------------------------------------------------
  hallBell() {
    const d = this.data;
    if (this.game.quest && this.game.quest.canDawn) {
      const api = this.world.api && this.world.api.hall;
      if (api && api.ringBell) api.ringBell(true);
      this._sound('bell', { strong: true });
      this._sound('dawn');
      if (this.player) this.player.addShake(0.5, 1.0);
      this.game.startEndingSequence({ dawn: true });
      return;
    }
    if (d.quietHour) return;
    const hall = this.world.api && this.world.api.hall;
    if (!this.state.allCandlesLit) {
      const left = 5 - this.state.candlesLit;
      d.counters.bellAttempts += 1;
      this.state.setFlag('bellTried', true);
      if (hall && hall.ringBell) hall.ringBell(false);
      this._sound('bellSmall', { strong: false });
      if (this.player) this.player.addShake(0.13, 0.4);
      this.hud.toast(left === 1
        ? 'Колокол глухо вздрагивает. Не хватает одной свечи памяти.'
        : 'Колокол глухо вздрагивает. Свечей памяти ещё ' + left + '.', {
        icon: '◈', tone: 'warn', duration: 4000,
      });
      return;
    }
    // Финал: все свечи горят.
    this.state.setFlag('bellTried', true);
    if (hall && hall.ringBell) hall.ringBell(true);
    this._sound('bell', { strong: true });
    this._sound('ending');
    if (this.player) this.player.addShake(0.85, 1.05);
    if (this.game.pulseFlash) this.game.pulseFlash(0.5);
    this.state.finishEnding();
    if (this.game.startEndingSequence) this.game.startEndingSequence();
  }

  hallClock() {
    const hall = this.world.api && this.world.api.hall;
    if (hall && hall.disturbClock) hall.disturbClock();
    this._sound('clockTick', { tock: true });
    const line = FLAVOR.clock[(this.data.counters.interactions + 1) % FLAVOR.clock.length];
    this.state.setFlag('clockSeen', true);
    this.hud.toast(line, { icon: '◷', tone: 'info', duration: 3800 });
    this._spawnFrom(OBJECT_GHOSTS, 'clock');
  }

  hallMirror() {
    this.state.setFlag('mirrorSeen', true);
    this._sound('ghostWhisper', { gain: 0.6 });
    const idx = Math.max(0, (this.data.counters.interactions || 0) % FLAVOR.mirror.length);
    this.hud.toast(FLAVOR.mirror[idx], { icon: '◌', tone: 'ghost', duration: 3800 });
    this._spawnFrom(OBJECT_GHOSTS, 'mirror');
    if (this.player) this.player.addShake(0.18, 0.45);
  }

  hallChest() {
    const hall = this.world.api && this.world.api.hall;
    const first = !this.data.flags.chestOpen;
    if (hall && hall.openChest) hall.openChest();
    this._sound('chestOpen');
    this.state.setFlag('chestOpen', true);
    if (first) {
      this.state.collectNote('n_charter');
      this._sound('notePickup', { gain: 0.7 });
    }
    this.game.readNote('n_charter');
  }

  hallFireplace() {
    const hall = this.world.api && this.world.api.hall;
    if (hall && hall.stokeFire) hall.stokeFire();
    if (this.game.rig) this.game.rig.pulseFire(1);
    this._sound('fireStoke');
    this.state.setFlag('fireStoked', true);
    const idx = (this.data.counters.interactions || 0) % FLAVOR.fireplace.length;
    this.hud.toast(FLAVOR.fireplace[idx], { icon: '❖', tone: 'info', duration: 3400 });
    if (this.player) this.player.addShake(0.05, 0.25);
  }

  // ---- Библиотека -------------------------------------------------------------
  libraryTome() {
    const lib = this.world.api && this.world.api.library;
    if (lib && lib.openTome) lib.openTome();
    this._sound('bookOpen');
    this._sound('pageTurn', { gain: 0.6 });
    const first = this.state.collectNote('n_margin');
    this.state.setFlag('tomeRead', true);
    if (first) this._sound('notePickup', { gain: 0.65 });
    this._spawnFrom(OBJECT_GHOSTS, 'tome');
    this.game.readNote('n_margin');
  }

  libraryGlobe() {
    const lib = this.world.api && this.world.api.library;
    if (lib && lib.spinGlobe) lib.spinGlobe();
    this._sound('globeSpin');
    this.state.setFlag('globeSpun', true);
    const idx = (this.data.counters.interactions || 0) % FLAVOR.globe.length;
    this.hud.toast(FLAVOR.globe[idx], { icon: '◌', tone: 'ghost', duration: 3600 });
    this._spawnFrom(OBJECT_GHOSTS, 'globe');
  }

  libraryLadder() {
    const lib = this.world.api && this.world.api.library;
    if (lib && lib.nudgeLadder) lib.nudgeLadder();
    this._sound('ladderCreak');
    this.state.setFlag('ladderNudged', true);
    const idx = (this.data.counters.interactions || 0) % FLAVOR.ladder.length;
    this.hud.toast(FLAVOR.ladder[idx], { icon: '⌁', tone: 'info', duration: 3400 });
  }

  // ---- Трапезная --------------------------------------------------------------
  diningMusicbox() {
    const dining = this.world.api && this.world.api.dining;
    if (dining && dining.playMusicBox) dining.playMusicBox();
    this._sound('musicBox');
    this.state.setFlag('musicBoxPlayed', true);
    const idx = (this.data.counters.interactions || 0) % FLAVOR.musicbox.length;
    this.hud.toast(FLAVOR.musicbox[idx], { icon: '♪', tone: 'ghost', duration: 4000 });
    this._spawnFrom(OBJECT_GHOSTS, 'musicbox');
    if (this.player) this.player.addShake(0.12, 0.4);
  }

  diningPortrait() {
    const dining = this.world.api && this.world.api.dining;
    const first = !this.data.flags.portraitSeen;
    if (dining && dining.disturbPortrait) dining.disturbPortrait();
    this.state.setFlag('portraitSeen', true);
    this.state.collectNote('n_invitation');
    if (first) {
      this._sound('ghostWhisper', { gain: 0.55 });
      this._spawnFrom(OBJECT_GHOSTS, 'portrait');
    } else {
      this._sound('pageTurn', { gain: 0.4 });
    }
    this.game.readNote('n_invitation');
  }

  // ---- Кухня -------------------------------------------------------------------
  kitchenCheese() {
    if (this.data.flags.cheeseTaken || this.data.hasCheese) {
      this.hud.toast('Сыр уже у вас. Уголёк ждёт.', { icon: '◇', tone: 'cat', duration: 2800 });
      return;
    }
    const taken = this.state.takeCheese();
    if (!taken) return;
    const kitchen = this.world.api && this.world.api.kitchen;
    if (kitchen && kitchen.takeCheese) kitchen.takeCheese();
    this._sound('cheeseTake');
    this.hud.toast(FLAVOR.cheeseTaken, { icon: '◇', tone: 'cat', duration: 3400 });
  }

  kitchenCauldron() {
    const kitchen = this.world.api && this.world.api.kitchen;
    const first = !this.data.flags.cauldronStirred;
    if (kitchen && kitchen.stirCauldron) kitchen.stirCauldron();
    this._sound('cauldronStir');
    this._sound('fireStoke', { gain: 0.35 });
    this.state.setFlag('cauldronStirred', true);
    if (first) {
      this.state.collectNote('n_recipe');
      this._sound('notePickup', { gain: 0.65 });
      this._spawnFrom(OBJECT_GHOSTS, 'cauldron');
    }
    this.game.readNote('n_recipe');
  }

  kitchenCatbowl() {
    const bowl = this.world.api && this.world.api.kitchen;
    if (this.data.hasCheese) {
      this.state.placeCheese();
      if (bowl && bowl.setBowlCheese) bowl.setBowlCheese(true);
      this._sound('bowlPlace');
      this._sound('catMeow', { gain: 0.8 });
      if (this.game.cat && this.game.cat.feedBowl) this.game.cat.feedBowl();
      this.hud.toast(FLAVOR.cheesePlaced, { icon: '◇', tone: 'cat', duration: 3800 });
      return;
    }
    if (this.game.cat && this.game.cat.call) this.game.cat.call(this._pp());
    this._sound('catMeow', { gain: 0.55 });
    if (this.data.flags.catFed) {
      this.hud.toast(FLAVOR.fedDone, { icon: '◇', tone: 'cat', duration: 3400 });
    } else {
      this.hud.toast(FLAVOR.fedHint, { icon: '◇', tone: 'cat', duration: 4200 });
    }
  }

  // ---- Часовня -----------------------------------------------------------------
  chapelOrgan() {
    const chapel = this.world.api && this.world.api.chapel;
    if (chapel && chapel.playOrgan) chapel.playOrgan();
    this._sound('organ');
    this.state.setFlag('organPlayed', true);
    const idx = (this.data.counters.interactions || 0) % FLAVOR.organ.length;
    this.hud.toast(FLAVOR.organ[idx], { icon: '♫', tone: 'ghost', duration: 4200 });
    this._spawnFrom(OBJECT_GHOSTS, 'organ');
    if (this.player) this.player.addShake(0.2, 0.5);
  }

  chapelWindow() {
    const chapel = this.world.api && this.world.api.chapel;
    if (chapel && chapel.pulseWindow) chapel.pulseWindow();
    if (this.game.rig) this.game.rig.window = 2.4;
    this._sound('chime', { gain: 0.7 });
    const first = this.state.collectNote('n_hymn');
    this.state.setFlag('windowSeen', true);
    if (first) {
      this._sound('notePickup', { gain: 0.65 });
      this._spawnFrom(OBJECT_GHOSTS, 'window');
    }
    this.game.readNote('n_hymn');
  }

  // ---- Зимний сад --------------------------------------------------------------
  orangeryFountain() {
    const garden = this.world.api && this.world.api.orangery;
    if (!this.data.flags.fountainStarted) {
      if (garden && garden.startFountain) garden.startFountain();
      this._sound('fountainStart');
      this.state.setFlag('fountainStarted', true);
      const first = this.state.collectNote('n_garden');
      if (first) this._sound('notePickup', { gain: 0.65 });
      this._spawnFrom(OBJECT_GHOSTS, 'fountain');
      if (this.player) this.player.addShake(0.14, 0.45);
      this.game.readNote('n_garden');
      return;
    }
    this._sound('chime', { gain: 0.38 });
    if (this.game.pulseFlash) this.game.pulseFlash(0.05);
    this.hud.toast(FLAVOR.fountainAgain, { icon: '◌', tone: 'ghost', duration: 3600 });
  }

  orangerySwing() {
    const garden = this.world.api && this.world.api.orangery;
    if (garden && garden.pushSwing) garden.pushSwing();
    this._sound('swingCreak');
    this.state.setFlag('swingPushed', true);
    const idx = (this.data.counters.interactions || 0) % FLAVOR.swing.length;
    this.hud.toast(FLAVOR.swing[idx], { icon: '◌', tone: 'ghost', duration: 3600 });
    this._spawnFrom(OBJECT_GHOSTS, 'swing');
    if (this.player) this.player.addShake(0.07, 0.3);
  }

  // ---- Кот Уголёк --------------------------------------------------------------
  petCat() {
    const cat = this.game.cat;
    if (!cat) return;
    const pp = this._pp();
    let res = null;
    if (typeof cat.pet === 'function') res = cat.pet(pp);
    if (res && res.ok === false) {
      this._sound('catMeow', { gain: 0.45, pitch: 1.1 });
      this.hud.toast('Уголёк ускользает. Сначала подойдите к нему поближе.', { icon: '◇', tone: 'cat', duration: 2800 });
      return;
    }
    const count = this.state.petCat();
    this.state.setFlag('catSpotted', true);
    this._sound('catPurr', { gain: 0.9 });
    const line = count === 1 || count === 2
      ? FLAVOR.catPet[(count - 1) % FLAVOR.catPet.length]
      : (count % 3 === 0 ? FLAVOR.catPet[Math.min(FLAVOR.catPet.length - 1, Math.floor(count / 3) % FLAVOR.catPet.length)] : FLAVOR.catPetAgain);
    this.hud.toast(line, { icon: '◇', tone: 'cat', duration: 3400 });
    if (count === 1 || count === 5) {
      this.hud.toast('Уголёк занесён в журнал · раздел «Обитатели».', { icon: '✎', tone: 'note', duration: 3000 });
    }
    // Первое поглаживание помогает игроку заметить кота; сам эффект — в cat.js.
    this.state.setFlag('catSpotted', true);
  }
}
