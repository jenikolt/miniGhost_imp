// miniGhost · js/game/game.js
// Ядро игры: загрузка, игровой цикл, режимы (титул / игра / пауза / журнал /
// записка / кинематик финала), связь игрока, мира, сущностей, звука и HUD.
import * as THREE from 'three';
import { CANDLE_ROOMS, GHOSTS, PLAYER, ROOMS } from '../core/config.js';
import { GameState, hasProgress, loadSettings, saveSettings } from '../core/state.js';
import { PixelEngine, webglAvailable } from '../core/engine.js';
import { Input } from '../core/input.js';
import { CastleAudio } from '../core/audio.js';
import { buildTextures } from '../art/textures.js';
import { createMaterials } from '../art/materials.js';
import { loadBlenderModels, describeModels } from '../art/models.js';
import { placeHeroModels, disposeHeroModels } from '../art/heroes.js';
import { buildWorld } from '../world/index.js';
import { RoomVisibility } from '../world/visibility.js';
import { GhostManager } from '../entities/ghosts.js';
import { CastleCat } from '../entities/cat.js';
import { MouseColony } from '../entities/mice.js';
import { Player } from './player.js';
import { Interactions } from './interactions.js';
import { GhostDirector } from './director.js';
import { Hud } from '../ui/hud.js';
import { JournalUI } from '../ui/journal.js';
import { MenuUI } from '../ui/menu.js';
import { sessionMethods } from './session.js';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FOG_COLOR = 0x0a1317;
const BG_COLOR = 0x060b0e;

function roomAt(x, z) {
  for (const id of Object.keys(ROOMS)) {
    const b = ROOMS[id].bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return id;
  }
  return 'hall';
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this._ready = false;
    this._error = null;
    this._booted = false;
    this.mode = 'loading';
    this.manual = false;
    this.time = 0;
    this.elapsed = 0;
    this.currentRoom = 'hall';
    this.currentTarget = null;
    this.ghostStrength = 0;
    this.flash = 0;
    this._verbosity = 0;
    this._lockHintShown = false;
    this._returnMode = null;
    this._journalTab = 'goal';
    this._noteReturnTo = 'play';
    this._cinematic = null;
    this._seenMice = new Set();
    this._catHudT = 0;
    this._lastSqueak = -10;
    this._titleAccum = 0;
    this._frameAccum = 0;
    this._raf = 0;
    this._lastTs = 0;
    this._pp = new THREE.Vector3();
    this._catPos = new THREE.Vector3();
    this._mousePos = new THREE.Vector3();
    this._titlePp = new THREE.Vector3(-8.0, 0.35, 0.8);
    this._media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  }

  // ====================== ЗАПУСК ================================================
  async boot() {
    if (this._booted) return;
    this._booted = true;
    this.settings = loadSettings();
    this.state = new GameState();
    this.hud = new Hud({
      onStart: () => this.startFromTitle(),
      onTitleHelp: () => this.openHelp(),
      onResetSave: () => this.resetTitleSave(),
      onSoundToggle: () => this.toggleSound(),
      onJournal: () => this.openJournal('goal'),
      onMenu: () => this.pauseGame(),
      onPromptClick: () => this.interactCurrent(),
      onNoteClose: () => this.closeNote(),
      onEndingStay: () => this.stayAfterEnding(),
      onEndingRestart: () => this.restartNewGame(),
      onFatalRetry: () => window.location.reload(),
    });
    this.hud.setSound(this.settings.sound);
    this.hud.setLoadingProgress(6, 'Открываем ворота…');
    await tick(1);

    if (!webglAvailable()) throw new Error('WEBGL_UNAVAILABLE');
    this.hud.setLoadingProgress(14, 'Зажигаем пиксели…');
    this.engine = new PixelEngine(this.canvas, {
      quality: this.settings.quality,
      onQualityChange: (info) => this._onQualityChange(info),
      onContextLost: (lost) => this._onContextLost(lost),
    });
    this.engine.init();
    await tick(1);

    this.hud.setLoadingProgress(24, 'Разводим краски…');
    const textures = buildTextures();
    await tick(1);
    this.hud.setLoadingProgress(36, 'Замешиваем известь и воск…');
    const materials = createMaterials(textures);
    this.textures = textures;
    this.materials = materials;
    await tick(1);

    this.hud.setLoadingProgress(48, 'Возводим стены и своды…');
    this.world = buildWorld(materials, textures);
    this._buildScene();
    await tick(1);

    this.hud.setLoadingProgress(58, 'Будим каменных гостей…');
    try {
      const loaded = await loadBlenderModels();
      this.heroModels = loaded.models;
      this.heroErrors = loaded.errors;
      this.heroInfo = describeModels(loaded.models);
      this.heroPlacement = placeHeroModels(this.scene, loaded.models, this.world);
    } catch (err) {
      console.warn('[heroes] Blender-модели не загружены:', err);
      this.heroModels = {}; this.heroErrors = [String(err && err.message || err)]; this.heroInfo = [];
      this.heroPlacement = { placed: [], keys: [] };
    }
    await tick(1);

    this.hud.setLoadingProgress(68, 'Будим призраков, кота и мышей…');
    this._buildEntities();
    await tick(1);

    this.hud.setLoadingProgress(82, 'Настраиваем звук и журнал…');
    this._buildUI();
    this._bindInput();
    this._applyStateToWorld();
    this.elapsed = Number(this.state.data.elapsed) || 0;
    this._refreshHud();
    await tick(1);

    this.hud.setLoadingProgress(94, 'Тушим свет и зажигаем свечи…');
    this.mode = 'title';
    this.hud.showTitle({
      hasSave: this.state.hasSave && hasProgress(this.state.data),
      summary: this.state.summary(), quietHour: !!this.state.data.quietHour,
    });
    this._updateTitle(0.016);
    this._renderFrame();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    this.hud.setLoadingProgress(100, 'Добро пожаловать в замок.');
    this.hud.finishLoading();
    this._attachGlobalEvents();
    this._startLoop();
    this._ready = true;
    return this;
  }

  _buildScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_COLOR);
    scene.fog = new THREE.FogExp2(FOG_COLOR, 0.024);
    this.scene = scene;
    scene.add(this.world.root);
    this.visibility = new RoomVisibility(this.world, { sideRevealDist: 8.2, sideDot: 0.72 });

    // Мягкая база: холодное небо, тёплая земля. Точечный свет — комнаты, огонь и фонарь игрока.
    this.hemi = new THREE.HemisphereLight(0x6a8792, 0x3a2a1e, 0.48);
    this.ambient = new THREE.AmbientLight(0x33464e, 0.18);
    scene.add(this.hemi, this.ambient);

    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(PLAYER.fov, aspect, PLAYER.near, PLAYER.far);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.player = new Player(this.camera, {});
    this.player.setSensitivity(this.settings.sensitivity);
    this.player.setBobEnabled(!this._reducedMotion());

    // Титровая камера: смотрит из западной части галереи вглубь, на камин и часы.
    this.titleCam = new THREE.PerspectiveCamera(56, aspect, 0.08, 44);
    this.titleCam.position.set(-8.9, 1.95, 1.55);
    this.titleCam.lookAt(0.8, 1.32, -0.45);
  }

  _buildEntities() {
    this.ghosts = new GhostManager(this.scene, { onEvent: (type, payload) => this._onGhostEvent(type, payload) });
    this.mice = new MouseColony(this.scene, { onEvent: (type, payload) => this._onMiceEvent(type, payload) });
    this.cat = new CastleCat(this.scene, {
      onEvent: (type, payload) => this._onCatEvent(type, payload),
      getMice: () => this.mice.getMice(),
    });
    if (typeof this.mice.setCat === 'function') this.mice.setCat(this.cat);
    this.director = new GhostDirector(this);
    this.interactions = new Interactions(this);
  }

  _buildUI() {
    this.audio = new CastleAudio();
    this.audio.setEnabled(!!this.settings.sound);
    this.audio.setMusicEnabled(!!this.settings.music);
    this.audio.setZone('hall');
    this.hud.setSound(!!this.settings.sound);

    this.journal = new JournalUI({
      onClose: () => this.closeJournal(),
      onReadNote: (id) => this._noteFromJournal(id),
      onSound: (name) => this._sound(name, { gain: 0.7 }),
    });
    this.menu = new MenuUI({
      onClose: () => this._menuCloseRequested(),
      onJournal: () => this.openJournal('goal', { fromPause: true }),
      onRestart: () => this.restartNewGame(),
      onSettings: (patch) => this.applySettingsPatch(patch),
      onToTitle: () => this.returnToTitle(),
    });
    this._applyMotionPrefs();
  }

  _bindInput() {
    this.input = new Input(this.canvas, {
      onKey: (code, event) => this._onKey(code, event),
      onLockChange: (locked) => this._onLockChange(locked),
      onBlur: () => { if (this.mode === 'play') this.pauseGame(); },
    });
    this.input.attach();
    this.input.setEnabled(false);
    this.state.on((type, payload) => this._onStateEvent(type, payload));
  }

  _attachGlobalEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);
    this._onVisibility = () => {
      if (document.hidden && this.mode === 'play') this.pauseGame();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
    this._onPageHide = () => {
      try {
        this.state.data.elapsed = this.elapsed;
        this.state.save(true);
      } catch (e) { /* noop */ }
    };
    window.addEventListener('pagehide', this._onPageHide);
    if (this._media && this._media.addEventListener) {
      this._onMotionPreference = () => this._applyMotionPrefs();
      this._media.addEventListener('change', this._onMotionPreference);
    }
  }

  _resize() {
    if (!this.engine || !this.camera) return;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    for (const cam of [this.camera, this.titleCam]) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    this.engine.resize();
    if (this.manual || this.mode === 'title' || this.mode === 'play' || this.mode === 'cinematic') this._renderFrame();
  }

  _reducedMotion() {
    return !!(this._media && this._media.matches);
  }

  // ====================== СОСТОЯНИЕ И HUD ======================================
  _applyStateToWorld() {
    const d = this.state.data;
    for (const room of CANDLE_ROOMS) {
      const lit = !!d.candles[room];
      const api = this.world.api[room];
      if (api && typeof api.setCandleLit === 'function') api.setCandleLit(lit);
      if (this.world.castle && typeof this.world.castle.setRoomLit === 'function') {
        this.world.castle.setRoomLit(room, lit, true);
      }
    }
    const hall = this.world.api.hall;
    const kitchen = this.world.api.kitchen;
    const garden = this.world.api.orangery;
    if (d.flags.chestOpen && hall && hall.openChest) hall.openChest();
    if (d.flags.cheeseTaken && kitchen && kitchen.takeCheese) kitchen.takeCheese();
    if (kitchen && kitchen.setBowlCheese) {
      kitchen.setBowlCheese(!!(d.flags.cheesePlaced && !d.flags.catFed));
    }
    if (d.flags.fountainStarted && garden && garden.startFountain) garden.startFountain();
  }

  _onStateEvent(type, payload = {}) {
    this._refreshHud();
    if (type === 'ghost' && payload.isNew) {
      const g = GHOSTS[payload.id];
      if (g) {
        this.hud.toast('Новый призрак в журнале: ' + g.name, { icon: '◌', tone: 'ghost', duration: 4000 });
        if (this.mode === 'play') this._sound('notePickup', { gain: 0.28, pitch: 0.72 });
      }
    }
    if (type === 'catfed' && payload.first) {
      if (this.world && this.world.api && this.world.api.kitchen && this.world.api.kitchen.setBowlCheese) {
        this.world.api.kitchen.setBowlCheese(false);
      }
      this._catFollowUntil = this.elapsed + 48;
      this.hud.toast('Уголёк съел сыр и теперь смотрит на вас с нескрываемой симпатией. Кажется, он последует за вами.', {
        icon: '◇', tone: 'cat', duration: 4800,
      });
    }
    if (type === 'cheese' && payload.placed) {
      // Визуал миски уже обновлён в interactions; здесь только страховка для сохранения.
    }
    if (payload && payload.room && type === 'visit' && this.journal && this.journal.isOpen) {
      this.journal.refresh(this.state.data);
    }
  }

  _refreshHud() {
    if (!this.hud || !this.state) return;
    const derived = this.state.getDerived();
    derived.elapsed = this.elapsed;
    this.hud.setProgress(derived);
    this.refreshPrompt();
  }

  refreshPrompt() {
    if (!this.hud) return;
    if (this.mode !== 'play' || !this.interactions || !this.player) {
      this.hud.setPrompt(null);
      return;
    }
    // Цель можно не пересчитывать каждый кадр: findTarget вернул актуальную цель последним simulate().
    const target = this.currentTarget;
    if (!target) { this.hud.setPrompt(null); return; }
    const prompt = this.interactions.getPrompt(target);
    this.hud.setPrompt(prompt);
  }

  _sound(name, opts) {
    if (this.audio && typeof this.audio.play === 'function') {
      try { return this.audio.play(name, opts); } catch (e) { return false; }
    }
    return false;
  }

  _unlockAudio() {
    if (this.audio && typeof this.audio.unlock === 'function') {
      Promise.resolve(this.audio.unlock()).catch(() => {});
    }
  }

  _applyMotionPrefs() {
    const reduced = this._reducedMotion();
    if (this.player) {
      this.player.setBobEnabled(!reduced);
      this.player.setShakeEnabled(!!this.settings.screenShake && !reduced);
      this.player.setSensitivity(this.settings.sensitivity);
    }
    if (this.engine) this.engine.grain = (this.settings.grain && !reduced) ? 1 : 0;
  }

  // ====================== НАСТРОЙКИ ============================================
  applySettingsPatch(patch) {
    if (!patch) return;
    Object.assign(this.settings, patch);
    saveSettings(this.settings);
    if ('sound' in patch) {
      if (this.settings.sound) {
        this._unlockAudio();
        this.audio.setEnabled(true);
      } else {
        this.audio.setEnabled(false);
      }
      this.hud.setSound(!!this.settings.sound);
    }
    if ('music' in patch) this.audio.setMusicEnabled(!!this.settings.music);
    if ('quality' in patch) this.engine.setQuality(this.settings.quality, { silent: false });
    if ('screenShake' in patch || 'grain' in patch) this._applyMotionPrefs();
    if ('sensitivity' in patch) this.player.setSensitivity(this.settings.sensitivity);
  }

  toggleSound() {
    this.applySettingsPatch({ sound: !this.settings.sound });
    if (this.settings.sound) this._sound('uiClick', { gain: 0.7 });
  }

  toggleLantern() {
    if (this.mode !== 'play') return;
    const on = this.player.toggleLantern();
    this._sound('uiClick', { gain: 0.7 });
    this.hud.toast(on ? 'Фонарь снова горит.' : 'Фонарь погашен. Теперь видно только то, что светится само.', {
      icon: '☼', tone: on ? 'info' : 'warn', duration: 2200,
    });
  }

  _onQualityChange(info) {
    if (this.mode === 'title' || this.mode === 'loading') return;
    if (this.manual) return;
    const label = info.mode === 'auto' ? 'Авто-качество' : 'Качество';
    this.hud.toast(label + ': ' + info.height + 'p — чтобы замок не тормозил.', { icon: '◈', duration: 3000 });
  }

  _onContextLost(lost) {
    if (lost) {
      this.hud.toast('Свечи дрогнули: WebGL-контекст потерян. Пробуем восстановить…', { icon: '◌', tone: 'warn', duration: 4200 });
    }
  }

  // Тёплая вспышка (свеча, колокол, фонтан). Гаснет в _simulate().
  pulseFlash(amount = 0.3) {
    const a = Math.max(0, Math.min(1, Number(amount) || 0));
    this.flash = Math.max(this.flash || 0, a);
    return this.flash;
  }

  // ====================== СОБЫТИЯ МИРА ==========================================
  _onGhostEvent(type, payload = {}) {
    if (type === 'ghost-spawn') {
      if (this.mode === 'play' || this.mode === 'cinematic') {
        this.state.seeGhost(payload.id);
        if (this.mode === 'play') this.director.postpone(10);
      }
    } else if (type === 'ghost-gone') {
      if (this.mode === 'play') this._sound('ghostVanish', { gain: 0.24 });
    }
  }

  _onMiceEvent(type, payload = {}) {
    if (this.mode !== 'play' || !this.settings.sound) return;
    if (type === 'squeak') {
      if (this.time - this._lastSqueak < 0.4) return;
      this._lastSqueak = this.time;
      let mx = null, mz = null;
      const list = this.mice.getMice ? this.mice.getMice() : [];
      const m = list.find((item) => item.id === payload.id) || list[0];
      if (m) { mx = m.x; mz = m.z; }
      const dist = (mx != null) ? Math.hypot(mx - this.player.x, mz - this.player.z) : 4;
      if (dist < 7.5) {
        this._sound('mouseSqueak', {
          gain: 0.32, pan: mx != null ? clamp((mx - this.player.x) * 0.14, -0.7, 0.7) : 0,
        });
      }
    }
  }

  _onCatEvent(type, payload = {}) {
    if (type === 'fed') {
      // Кот поел: фиксируем прогресс и подсказку. Повторные события игнорируем флагом.
      if (!this.state.data.flags.catFed) this.state.catFed();
      return;
    }
    if (this.mode !== 'play') return;
    if (type === 'meow') this._sound('catMeow', { gain: payload.gain ?? 0.55, pitch: payload.pitch ?? 0.95 });
    else if (type === 'purr' || type === 'happy') this._sound('catPurr', { gain: 0.7 });
    else if (type === 'pounce' || type === 'chase') this._sound('catPounce', { gain: 0.7 });
    else if (type === 'eat') this._sound('catPurr', { gain: 0.55 });
  }

  _onFootstep(res) {
    const room = this.currentRoom;
    let surface = 'stone';
    if (room === 'library' || room === 'dining') surface = 'wood';
    else if (room === 'hall' && Math.abs(this.player.z) < 1.12 && this.player.x > -9.8 && this.player.x < 9.4) surface = 'carpet';
    else if (room === 'kitchen' && this.player.x < 4.2) surface = 'wood';
    const name = surface === 'carpet' ? 'stepCarpet' : surface === 'wood' ? 'stepWood' : 'stepStone';
    this._sound(name, { gain: this.player.sprinting ? 0.7 : 0.5, pitch: this.player.sprinting ? 1.08 : 1.0 });
    const st = this.state.data.stats;
    st.steps += 1;
    st.distance += res.moved || 0;
  }

  _onEnterRoom(room) {
    const first = !this.state.data.visited[room];
    this.currentRoom = room;
    this.state.data.room = room;
    this.state.setRoom(room);
    this.hud.setRoom(room, { chapter: first });
    this.audio.setZone(room);
    if (first && room !== 'hall') {
      const line = ROOMS[room].visitedLine;
      if (line) this.hud.toast(line, { icon: '⌂', duration: 3600 });
    }
  }

  _updateCatHud() {
    let status = { text: 'Сторожит мышей', mood: 'calm' };
    try {
      const cat = this.cat;
      if (cat && typeof cat.getHudStatus === 'function') {
        const s = cat.getHudStatus();
        if (s) status = typeof s === 'string' ? { text: s, mood: 'calm' } : s;
      } else if (cat && typeof cat.getStatus === 'function') {
        const s = cat.getStatus();
        if (s) status = typeof s === 'string' ? { text: s, mood: 'calm' } : s;
      } else if (cat) {
        const st = cat.state || cat.mode || cat.aiState || 'patrol';
        const map = {
          patrol: ['Сторожит мышей', 'calm'], idle: ['Сторожит мышей', 'calm'], walk: ['Обходит владения', 'calm'],
          sit: ['Сидит на посту', 'calm'], watch: ['Следит за мышью', 'hunting'], stalk: ['Крадётся за мышью', 'hunting'],
          crouch: ['Крадётся за мышью', 'hunting'], chase: ['Гонится за мышью', 'hunting'], run: ['Гонится за мышью', 'hunting'],
          pounce: ['Прыжок!', 'hunting'], leap: ['Прыжок!', 'hunting'], eat: ['Ест сыр', 'content'],
          bowl: ['Идёт к миске', 'content'], toBowl: ['Идёт к миске', 'content'], follow: ['Следует за вами', 'content'],
          pet: ['Мурчит', 'content'], purr: ['Мурчит', 'content'], happy: ['Доволен вами', 'content'],
        };
        const m = map[st] || ['Сторожит мышей', 'calm'];
        status = { text: m[0], mood: m[1] };
      }
    } catch (e) { /* оставляем спокойный статус */ }
    this.hud.setCatStatus(status);
  }

  _updateGhosts(dt, pp) {
    let res = null;
    try { res = this.ghosts.update(dt, this.time, pp, this.camera); } catch (e) { res = null; }
    this.ghostStrength = res && Number.isFinite(res.strength) ? res.strength : 0;
  }

  _updateCatMice(dt, pp) {
    try {
      if (this.mice) this.mice.update(dt, this.time, pp);
      if (this.cat) this.cat.update(dt, this.time, pp);
    } catch (e) {
      if (!this._entityErrorShown) { this._entityErrorShown = true; console.error('[game] entity update:', e); }
    }
    // Наблюдение за обитателями: отмечаем для журнала и статистики.
    const d = this.state.data;
    try {
      const cp = this.cat && typeof this.cat.getPosition === 'function' ? this.cat.getPosition(this._catPos) : (this.cat && this.cat.position);
      if (cp && Number.isFinite(cp.x) && Number.isFinite(cp.z)) {
        if (Math.hypot(cp.x - this.player.x, cp.z - this.player.z) < 6.0 && !d.flags.catSpotted) {
          this.state.setFlag('catSpotted', true);
        }
      }
      const list = this.mice && this.mice.getMice ? this.mice.getMice() : [];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m || m.state === 'hidden') continue;
        if (roomAt(m.x, m.z) !== this.currentRoom) continue;
        if (Math.hypot(m.x - this.player.x, m.z - this.player.z) > 6.0) continue;
        if (!d.flags.miceSpotted) this.state.setFlag('miceSpotted', true);
        if (!this._seenMice.has(m.id)) {
          this._seenMice.add(m.id);
          d.counters.miceSeen = this._seenMice.size;
        }
      }
    } catch (e) { /* noop */ }
    this._catHudT -= dt;
    // Сыр съеден: Уголёк некоторое время ходит за игроком, потом возвращается к мышиному патрулю.
    if (this._catFollowUntil && this.state.data.flags.catFed) {
      if (this.elapsed >= this._catFollowUntil) {
        this._catFollowUntil = 0;
        if (this.cat && typeof this.cat.setFriendly === 'function') this.cat.setFriendly(false);
        this._catHudT = 0;
        this.hud.toast('Уголёк довольно потягивается и возвращается к своим мышиным обязанностям.', { icon: '◇', tone: 'cat', duration: 3600 });
      }
    }
    if (this._catHudT <= 0) {
      this._catHudT = 0.22;
      this._updateCatHud();
    }
  }

  // ====================== ФИНАЛ ================================================
  _startLoop() {
    this._lastTs = performance.now();
    const loop = (ts) => {
      this._raf = requestAnimationFrame(loop);
      if (this.manual) return;
      if (document.hidden) { this._lastTs = ts; return; }
      const rawDt = (ts - this._lastTs) / 1000;
      this._lastTs = ts;
      const dt = clamp(rawDt, 0, 0.05);
      if (this.mode === 'title') {
        // На титуле рендерим ~25 кадров/с: сцена живая, но не греет CPU впустую.
        this._titleAccum += rawDt;
        if (this._titleAccum < 0.04) return;
        const step = Math.min(0.09, this._titleAccum);
        this._titleAccum = 0;
        this._updateTitle(step);
        this._renderFrame();
        return;
      }
      if (this.mode === 'play' || this.mode === 'cinematic') {
        // Ограничитель кадров для высокогерцовых мониторов: не тратим CPU/GPU впустую.
        this._frameAccum += Math.min(0.1, rawDt);
        if (this._frameAccum < 0.0125) return;
        const frameSeconds = this._frameAccum;
        this._frameAccum = 0;
        const stepDt = Math.min(0.05, frameSeconds);
        this._simulate(stepDt);
        this._renderFrame();
        this.engine.recordFrame(frameSeconds);
      }
    };
    this._raf = requestAnimationFrame(loop);
  }

  _updateTitle(dt) {
    this.time += dt;
    this.world.update(dt, this.time, this._titlePp);
    try {
      if (this.cat) this.cat.update(dt, this.time, this._titlePp);
      if (this.mice) this.mice.update(dt, this.time, this._titlePp);
    } catch (e) { /* noop */ }
    const t = this.time;
    this.titleCam.position.set(-8.9 + Math.sin(t * 0.11) * 0.16, 1.96 + Math.sin(t * 0.2) * 0.025, 1.55 + Math.cos(t * 0.09) * 0.15);
    this.titleCam.lookAt(0.8 + Math.sin(t * 0.07) * 0.22, 1.3, -0.45);
    this.titleCam.updateMatrixWorld();
    this.ghostStrength = 0;
  }

  _simulate(dt) {
    if (!(dt > 0)) return;
    this.time += dt;
    if (this.mode === 'play') {
      this.elapsed += dt;
      this.state.data.elapsed = this.elapsed;
      this.state.tickSave(this.elapsed, dt);
    }
    // Затухание тёплой вспышки (свечи, колокол, фонтан).
    this.flash *= Math.exp(-dt * 3.1);
    if (this.flash < 0.002) this.flash = 0;
    this.engine.flash = this.flash;

    const player = this.player;
    const world = this.world;
    const input = this.input;
    const pp = this._pp;
    pp.set(player.x, player.eye + player.bobY, player.z);
    const res = player.update(dt, input, world);

    if (this.mode === 'cinematic') {
      this._updateCinematic(dt);
      if (this.mode === 'ending') return;
      world.update(dt, this.time, pp);
      this._updateGhosts(dt, pp);
      this.hud.setGhostWash(this.ghostStrength);
      if (this.audio) this.audio.update(dt, this.time, { ghost: this.ghostStrength, moving: false, running: false });
      return;
    }
    if (this.mode !== 'play') return;

    if (res && res.stepped) this._onFootstep(res);
    // Лёгкое расширение FOV на бегу.
    const targetFov = PLAYER.fov + (player.sprinting && player.moving ? 2.0 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    pp.set(player.x, player.eye, player.z);
    world.update(dt, this.time, pp);
    this._updateGhosts(dt, pp);
    this._updateCatMice(dt, pp);

    // Комната и первое посещение.
    const room = player.currentRoom();
    if (room !== this.currentRoom) this._onEnterRoom(room);

    // Цель под прицелом и подсказка.
    let target = null;
    try {
      target = player.findTarget(this.interactions.availableHotspots(), this.cat);
    } catch (e) {
      if (!this._targetErrorShown) { this._targetErrorShown = true; console.error('[game] findTarget:', e); }
    }
    this.currentTarget = target;
    const prompt = target ? this.interactions.getPrompt(target) : null;
    this.hud.setPrompt(prompt);

    this.director.update(dt);
    this.hud.setClock(this.elapsed);
    this.hud.setGhostWash(this.ghostStrength);
    if (this.audio) this.audio.update(dt, this.time, { ghost: this.ghostStrength, moving: false, running: player.sprinting });
  }

  _renderFrame() {
    if (!this.engine || !this.scene) return;
    const cam = (this.mode === 'title' || (this.mode === 'help' && this._helpReturn === 'title')) ? this.titleCam : this.camera;
    if (this.visibility) {
      // Бюджет видимости: рендерим реквизит только реально возможных комнат.
      this.visibility.update(cam, this.mode === 'title' ? 'hall' : this.currentRoom, { title: this.mode === 'title' });
    }
    this.engine.ghost = (this.mode === 'title') ? 0 : this.ghostStrength;
    this.engine.flash = (this.mode === 'title') ? 0 : this.flash;
    this.engine.render(this.scene, cam, this.time);
  }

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
  }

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
  }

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
  }

  lookAt(x, y, z) {
    const p = this.player;
    const dx = x - p.x, dy = y - p.eye, dz = z - p.z;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.18, 1.18);
    p._applyCamera(0, 0, 0);
  }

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
  }

  _vecInfo(v) { return v ? { x: Math.round(v.x * 100) / 100, z: Math.round(v.z * 100) / 100 } : null; }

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
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    if (this._onVisibility) document.removeEventListener('visibilitychange', this._onVisibility);
    if (this._onPageHide) window.removeEventListener('pagehide', this._onPageHide);
    if (this._onMotionPreference && this._media) this._media.removeEventListener('change', this._onMotionPreference);
  }
}

// Сценарные методы (титул, пауза, журнал, записки, финал) — в session.js.
Object.assign(Game.prototype, sessionMethods);
