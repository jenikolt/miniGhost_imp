// miniGhost · js/game/quest.js
// «Имя странника»: резиденты-хранители, памятные вещи, буквы, двери погреба и башни,
// шестая свеча, гроза за окнами и постановка финала «Рассвет».
import * as THREE from 'three';
import { ROOMS } from '../core/config.js';
import { ITEMS, ITEM_ORDER, KEEPER_NAME, QUESTS, QUEST_ORDER } from '../core/story.js';
import { createGlow } from '../world/kit.js';
import { DialogueUI, LockUI } from '../ui/dialogue.js';
import { markShadows } from '../world/lighting.js';

const _head = new THREE.Vector3();

export class QuestSystem {
  constructor(game) {
    this.game = game;
    this.items = {};
    this.hotspots = [];
    this.talkSpots = {};
    this.wait = {};
    this.storm = 38;
    this.thunder = -1;
    this.dawnK = 0; this.dawnTarget = 0;
    this.dialogue = new DialogueUI((id, len) => game._sound('ghostTalk', { voice: id, length: len, gain: 0.5, pos: this._pos(id) }));
    this.lock = new LockUI({
      onTry: (word) => this.tryName(word), onClose: () => this.closeLock(),
      onTurn: (i, v) => { game._sound('lockClick', { gain: 0.6 }); this.annex.setDrum(i, v); },
    });
    this.group = new THREE.Group(); this.group.name = 'keepsakes';
    game.scene.add(this.group);
    this._buildItems();
    this._buildHotspots();
  }

  get data() { return this.game.state.data; }
  get annex() { return this.game.world.castle.annex; }
  _pos(id) { const q = QUESTS[id]; return q ? [q.pos[0], 1.5, q.pos[1]] : undefined; }

  // ---- Предметы ----------------------------------------------------------------
  _buildItems() {
    const models = this.game.heroModels || {};
    const cache = new Map();
    for (const id of ITEM_ORDER) {
      const def = ITEMS[id], root = new THREE.Group();
      root.position.set(...def.pos);
      const src = models[def.model];
      let body;
      if (src) {
        body = src.clone(true);
        body.traverse((o) => {
          if (!o.isMesh) return;
          const m = o.material;
          if (!cache.has(m.uuid)) {
            const e = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.02 ? m.emissive.clone() : m.color.clone().multiplyScalar(0.16);
            cache.set(m.uuid, new THREE.MeshLambertMaterial({ color: m.color, emissive: e }));
          }
          o.material = cache.get(m.uuid);
        });
      } else {
        body = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshLambertMaterial({ color: 0xffd58a, emissive: 0x6a4a18 }));
        body.position.y = 0.1;
      }
      const glow = createGlow(this.game.materials, 0, 0.14, 0, 0.62, 0.34, 'warm');
      root.add(body, glow); markShadows(body);
      this.group.add(root);
      this.items[id] = { id, def, root, body, glow };
    }
  }

  _buildHotspots() {
    for (const id of ITEM_ORDER) {
      const d = ITEMS[id];
      this.hotspots.push({
        id: 'item-' + id, room: d.room, verb: 'Взять', label: d.prompt, point: [d.pos[0], d.pos[1] + 0.12, d.pos[2]], range: 2.85, bias: 0.05,
        available: (s) => !s.items[id], onUse: () => this.takeItem(id),
      });
    }
    this.hotspots.push(
      { id: 'tower-lock', room: 'hall', verb: 'Осмотреть', label: 'буквенный замок', point: [0, 1.3, -3.2], available: (s) => !s.towerOpen, onUse: () => this.openLock() },
      { id: 'cellar-lever', room: 'cellar', verb: 'Отодвинуть', label: 'засов', point: [-2.15, 1.35, 10.25], available: (s) => !s.cellarOpen, onUse: () => this.openCellar() },
      { id: 'cellar-door', room: 'dining', verb: 'Толкнуть', label: 'дверь погреба', point: [-2.62, 1.2, 11.2], available: (s) => !s.cellarOpen,
        onUse: () => { this.annex.rattle('cellar'); this.game._sound('doorLocked', { pos: [-2.6, 1.2, 11.2] }); return 'Заперто изнутри. За дверью — запах вина и чей-то вздох. Наверное, есть другой вход.'; } },
    );
    for (const id in QUESTS) {
      const q = QUESTS[id];
      const h = { id: 'talk-' + id, room: q.room, verb: 'Поговорить', label: '', point: [q.pos[0], 1.55, q.pos[1]], range: 3.1, available: () => this.isResident(id), onUse: () => this.talk(id) };
      Object.defineProperty(h, 'label', { get: () => this._promptFor(id) });
      this.talkSpots[id] = h; this.hotspots.push(h);
    }
  }

  _promptFor(id) {
    const q = QUESTS[id];
    if (q.item && this.data.items[q.item] === 'held') return '· отдать: ' + ITEMS[q.item].name.toLowerCase();
    return { scribe: 'с Переписчиком', lady: 'с Хозяйкой Вереска', cook: 'со Старым поваром', organist: 'с Органистом', gardener: 'с Садовником', child: 'с Маленьким гостем', keykeeper: 'с Ключником', stargazer: 'со Звездочётом', wanderer: 'со странником' }[id];
  }

  takeItem(id) {
    const s = this.data, d = ITEMS[id];
    if (s.items[id]) return null;
    s.items[id] = 'held';
    this.game.state.save(true);
    this.items[id].root.visible = false;
    this.game._sound('itemPickup', { gain: 0.8 });
    this.game.pulseFlash(0.05);
    const owner = QUEST_ORDER.find((g) => QUESTS[g].item === id);
    const asked = s.asked[owner];
    this.game.hud.toast(d.note + (asked ? '' : ' Кто-то в замке наверняка это ищет.'), { icon: '✧', tone: 'good', duration: 4600 });
    this.refresh();
    return null;
  }

  // ---- Резиденты ----------------------------------------------------------------
  isResident(id) { const g = this.game.ghosts; return !!(g.residentIds && g.residentIds.includes(id)); }

  _wanted(id) {
    const s = this.data, q = QUESTS[id];
    if (s.dawn || this.game.mode === 'cinematic') return false;
    switch (q.active) {
      case 'always': return id !== 'stargazer' || s.towerOpen;
      case 'sixth': return !!s.sixth;
      case 'candle': return !!s.candles[q.room];
      default: return !!s.flags[q.active.slice(5)];
    }
  }

  _updateResidents(dt) {
    const g = this.game.ghosts;
    if (this.game.mode === 'play') for (const id in QUESTS) {
      const want = this._wanted(id), here = this.isResident(id);
      if (want && !here) {
        // Скриптовый призрак доигрывает свой проход, затем остаётся в комнате.
        if (g.has(id)) { this.wait[id] = 0.8; continue; }
        this.wait[id] = (this.wait[id] || 0) - dt;
        if (this.wait[id] <= 0) {
          const q = QUESTS[id];
          g.spawn(id, { x: q.pos[0], z: q.pos[1], resident: true, facePlayer: false });
          this.wait[id] = 2;
        }
      } else if (!want && here) g.remove(id, { fade: true });
    }
    // Точка разговора следует за головой; дальние хранители не рисуются.
    const vis = this.game.visibility ? this.game.visibility.visible : null;
    for (const r of g._ghosts) {
      const q = r.resident && QUESTS[r.id];
      // Кукла у персонажа одна: гость не должен унаследовать скрытость жителя.
      if (!q) { r.group.visible = true; continue; }
      if (vis) r.group.visible = this.game.mode === 'cinematic' || vis.has(q.room);
      if (this.game.mode === 'play' && this.game.currentRoom === q.room) this.game.state.seeGhost(r.id);
      if (g.headPosition && g.headPosition(r.id, _head)) {
        const p = this.talkSpots[r.id].point; p[0] = _head.x; p[1] = _head.y; p[2] = _head.z;
      }
    }
  }

  talk(id) {
    const s = this.data, q = QUESTS[id], g = this.game.ghosts;
    const emo = (e) => { if (g.setEmotion) g.setEmotion(id, e); };
    const held = q.item && s.items[q.item] === 'held';
    emo('talk');
    if (held) {
      s.items[q.item] = 'given'; s.asked[id] = true;
      this.game.state.save(true);
      this.game._sound('itemGive', { gain: 0.8 });
      this.refresh();
      this.dialogue.open(id, q.give, () => { emo('joy'); this.learnLetter(id); });
      return null;
    }
    const doneAll = id === 'keykeeper' ? s.towerOpen : id === 'stargazer' ? s.sixth : id === 'wanderer' ? s.dawn : s.items[q.item] === 'given';
    let lines = q.ask;
    if (doneAll) lines = q.after; else if (s.asked[id]) lines = q.remind;
    this.dialogue.open(id, lines, () => {
      emo('idle');
      if (!s.asked[id]) { s.asked[id] = true; this.game.state.save(true); this.refresh(); }
    });
    return null;
  }

  learnLetter(id) {
    const s = this.data;
    if (s.letters.includes(id)) return;
    s.letters.push(id);
    this.game.state.save(true);
    this.game._sound('chime', { gain: 0.6 });
    this.game.pulseFlash(0.12);
    const n = s.letters.length;
    this.game.hud.toast(n >= 6 ? 'Все шесть букв найдены. Дверь башни ждёт имя.' : 'Буква «' + KEEPER_NAME[QUESTS[id].letter] + '» записана в журнал. Букв: ' + n + ' из 6.', { icon: '✒', tone: 'good', duration: 5200 });
    this.refresh();
  }

  // ---- Двери ----------------------------------------------------------------------
  openCellar() {
    this.data.cellarOpen = true; this.game.state.save(true);
    this.annex.setDoor('cellar', true);
    this.game._sound('leverPull', { pos: [-2.2, 1.2, 10.2] });
    this.game._sound('doorOpen', { pos: [-2.4, 1.2, 11.2], gain: 0.9 });
    this.refresh();
    return 'Засов отъезжает. Теперь из погреба можно пройти прямо в Трапезную.';
  }

  openLock() {
    const g = this.game;
    g.mode = 'lock';
    g.input.setEnabled(false); g.input.exitPointerLock();
    g.hud.setPrompt(null); g.hud.setCrosshairVisible(false);
    this.lock.open(this.data.letters);
    return null;
  }

  closeLock() {
    if (this.game.mode !== 'lock') return;
    this.lock.close();
    this.game.mode = 'play';
    this.game._resumeAfterModal();
  }

  tryName(word) {
    if (word !== KEEPER_NAME) {
      this.annex.rattle('tower');
      this.game._sound('doorLocked', { gain: 0.8 });
      return false;
    }
    if (this.data.letters.length < 6) {
      // Имя можно угадать, но замок верит только тому, кто его выслушал.
      this.lock.hint.textContent = 'Барабаны дрогнули — и замерли. Имя верное, но замок ждёт, чтобы его вернули все шестеро.';
      this.game._sound('doorLocked', { gain: 0.6, pitch: 0.8 });
      return false;
    }
    this.data.towerOpen = true; this.game.state.save(true);
    this.closeLock();
    this.annex.setDoor('tower', true);
    this.game._sound('lockOpen'); this.game._sound('doorOpen', { gain: 1, pitch: 0.85, pos: [0, 1.2, -3.3] });
    this.game.player.addShake(0.2, 0.6);
    this.game.hud.toast('«Мартин». Замок щёлкает шесть раз, и дверь башни открывается сама.', { icon: '✶', tone: 'good', duration: 5400 });
    this.refresh();
    return true;
  }

  // Шестая свеча: вызывается общим обработчиком hotspot'ов башни.
  lightSixth() {
    const s = this.data, g = this.game;
    if (s.sixth) return 'Шестая свеча горит ровно. У неё теперь есть имя.';
    s.sixth = true; g.state.save(true);
    g.world.api.observatory.setCandleLit(true);
    g.world.castle.setRoomLit('observatory', true);
    g._sound('candleLight'); g._sound('candleFlare', { gain: 0.8 }); g._sound('starChime', { gain: 0.7 });
    g.pulseFlash(0.2); g.player.addShake(0.2, 0.5);
    this.refresh();
    return 'Вы называете имя вслух: «Мартин». Свеча загорается сама. Внизу, в галерее, останавливаются чьи-то шаги.';
  }

  get canDawn() { return !!this.data.sixth && !this.data.dawn; }

  // ---- Состояние --------------------------------------------------------------------
  applyState() {
    const s = this.data;
    for (const id of ITEM_ORDER) this.items[id].root.visible = !s.items[id];
    this.annex.setDoor('cellar', !!s.cellarOpen, true);
    this.annex.setDoor('tower', !!s.towerOpen, true);
    const obs = this.game.world.api.observatory;
    if (obs && obs.setCandleLit) obs.setCandleLit(!!s.sixth);
    this.game.world.castle.setRoomLit('observatory', !!s.sixth, true);
    this.setDawn(s.dawn ? 1 : 0, true);
    if (this.game.ghosts.clear) this.game.ghosts.clear({ residents: true });
    this.wait = {};
    this.dialogue.close();
    this.refresh();
  }

  refresh() {
    this.dialogue.setStory(this.data);
    this.game._refreshHud();
  }

  // Цель для HUD. null — остаётся обычная цель «свечи → колокол».
  objective() {
    const s = this.data, items = ITEM_ORDER.filter((i) => s.items[i] === 'held');
    if (s.dawn) return { title: 'Доброе утро', text: 'Дозор окончен. Замок ваш: гуляйте, гладьте кота, слушайте тишину.', meta: 'Имя возвращено' };
    if (s.sixth) return { title: 'Ударьте в колокол вместе', text: 'Мартин вспомнил себя и ждёт у Полночного колокола в галерее.', meta: 'Шестая свеча горит' };
    if (s.towerOpen) return { title: 'Шестая свеча', text: 'Башня открыта. Найдите безымянную свечу у северного окна.', meta: 'Имя: Мартин' };
    if (s.letters.length >= 6) return { title: 'Назовите имя', text: 'Шесть букв собраны. Наберите имя на замке башни — дверь в северной стене галереи.', meta: 'Букв: 6 из 6' };
    if (items.length) {
      const id = items[0], g = QUEST_ORDER.find((q) => QUESTS[q].item === id);
      if (s.asked[g] || s.quietHour) return { title: 'Верните вещь хозяину', text: ITEMS[id].name + ' — ' + { scribe: 'Переписчику в Библиотеку', lady: 'Хозяйке в Трапезную', cook: 'Повару на Кухню', organist: 'Органисту в Часовню', gardener: 'Садовнику в Зимний сад', child: 'малышу у качелей в Зимнем саду' }[g] + '.', meta: 'Букв имени: ' + s.letters.length + ' из 6' };
    }
    const asked = QUEST_ORDER.find((q) => s.asked[q] && !s.letters.includes(q) && !s.items[QUESTS[q].item]);
    if (asked && (s.quietHour || this.game.state.allCandlesLit)) return { title: 'Имя странника', text: ITEMS[QUESTS[asked].item].name + ': ' + ROOMS[ITEMS[QUESTS[asked].item].room].name + '. Хранитель ждёт.', meta: 'Букв имени: ' + s.letters.length + ' из 6' };
    if (s.quietHour) return { title: 'Имя странника', text: 'Поговорите с хранителями комнат. Каждый помнит одну букву имени прежнего смотрителя.', meta: 'Букв имени: ' + s.letters.length + ' из 6' };
    return null;
  }

  // ---- Рассвет ------------------------------------------------------------------------
  setDawn(k, instant) {
    this.dawnTarget = k;
    if (instant) { this.dawnK = k; this._applyDawn(); }
  }

  _applyDawn() {
    const g = this.game, k = this.dawnK, e = k * k * (3 - 2 * k);
    if (g.rig) g.rig.dawn = e;
    g.engine.dawn = e;
    g.world.exterior.setDawn(e); g.world.atmosphere.setDawn(e);
    g.hemi.intensity = 0.62 + e * 1.35; g.hemi.color.set(0x6f8ea6).lerp(_dawnSky, e);
    g.scene.fog.color.set(0x0a1317).lerp(_dawnFog, e);
  }

  // ---- Кадр ------------------------------------------------------------------------------
  update(dt, time) {
    const g = this.game;
    for (const id of ITEM_ORDER) {
      const it = this.items[id];
      it.root.visible = !this.data.items[id] && (!g.visibility || g.visibility.visible.has(it.def.room));
      if (!it.root.visible) continue;
      it.body.rotation.y = time * 0.5;
      it.glow.material.opacity = 0.26 + 0.12 * Math.sin(time * 2.3 + it.def.pos[0]);
    }
    this._updateResidents(dt);
    if (this.dialogue.isOpen) {
      this.dialogue.update(dt);
      const p = this.talkSpots[this.dialogue.active.id].point;
      if (Math.hypot(p[0] - g.player.x, p[2] - g.player.z) > 4.2) {
        if (g.ghosts.setEmotion) g.ghosts.setEmotion(this.dialogue.active.id, 'idle');
        this.dialogue.close();
      }
    }
    if (this.dawnK !== this.dawnTarget) {
      this.dawnK = this.dawnK < this.dawnTarget ? Math.min(this.dawnTarget, this.dawnK + dt / 9) : this.dawnTarget;
      this._applyDawn();
    }
    // Сухая гроза за холмами: редкая зарница и отставший гром.
    if (this.dawnTarget === 0 && g.mode === 'play') {
      this.storm -= dt;
      if (this.storm <= 0) {
        this.storm = 55 + Math.random() * 70;
        if (!g._reducedMotion()) { g.rig.lightning(1); this.flash = 1; }
        this.thunder = 1.1 + Math.random() * 1.8;
      }
      if (this.thunder > 0) { this.thunder -= dt; if (this.thunder <= 0) g._sound('thunder', { gain: g.currentRoom === 'cellar' ? 0.3 : 0.7 }); }
    }
    this.flash = (this.flash || 0) * Math.exp(-dt * 5);
    g.world.exterior.update(0, time, this.flash);
  }
}
const _dawnSky = new THREE.Color(0xffc890);
const _dawnFog = new THREE.Color(0x3a2a24);
