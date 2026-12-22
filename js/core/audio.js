// miniGhost · js/core/audio.js
// Звукорежиссёр замка: сэмплы + процедурный синтез + акустика комнат. Без DOM и Three.js.
//   audio-bank.js   сэмплы из window.__MG_AUDIO__, ленивое декодирование, вариации
//   audio-synth.js  процедурные голоса и запасные версии всех эффектов (если сэмпла нет)
//   audio-space.js  реверберация комнат, панорама, расстояние, стены и проёмы
//   audio-music.js  темы с кроссфейдом, речь призраков
//
// API: async unlock(), setEnabled(on), setMusicEnabled(on), setZone(room), setListener(x, y, z, yaw),
//      update(dt, time, info), play(name, opts), setMusicTheme(name | null, seconds), setMaster(v),
//      suspend(), resume(), dispose(), get info().
// play(name, { gain, pitch, when, pan, pos:[x,y,z], strong, tock, voice, length }) → boolean;
//   неизвестное имя → false. pos включает пространственный звук (pan тогда не нужен).
//   ghostTalk: voice — id призрака из GHOSTS, length — число букв реплики; новая реплика прерывает прежнюю.
// update(dt, time, { ghost: 0..1 }): ghost — «дыхание» призрака, шёпот, напряжение, музыка глохнет.
// setMusicEnabled(false) глушит темы, но события musicBox/organ/ending/dawn слышны.
// unlock() вызывать из жеста пользователя; до него AudioContext не создаётся.
import { SynthVoices, SFX, BALANCE, MIN, midi, clamp, rand } from './audio-synth.js';
import { SampleBank, BANK } from './audio-bank.js';
import { ACOUSTICS, makeImpulse, locate, roomAt } from './audio-space.js';
import { MusicPlayer, speak } from './audio-music.js';

// Эмбиент комнат. wind: [громкость, НЧ-срез, частота «завывания»]; sub: две низкие ноты (MIDI);
// pad/padGain: синтетический пэд (только без музыкальных тем); event: средний интервал редких
// событий (с); events: что может случиться — [имя, громкость, 'near' рядом | 'out' за стенами].
const ZONE = {
  hall: { wind: [0.075, 700, 330], sub: [33, 40], pad: [45, 52, 60, 64, 71], padGain: 0.0225, event: 9, events: [['creak', 0.5, 'near'], ['creak', 0.35, 'near'], ['armorClank', 0.14, 'near'], ['gust'], ['bell', 0.1, 'out'], ['owlHoot', 0.3, 'out'], ['chainRattle', 0.12, 'near']] },
  library: { wind: [0.04, 480, 250], sub: [38, 45], pad: [50, 57, 62, 65, 69], padGain: 0.021, event: 10, events: [['pageTurn', 0.35, 'near'], ['creak', 0.45, 'near'], ['creak', 0.3, 'near'], ['gust'], ['bookFall', 0.16, 'near'], ['owlHoot', 0.28, 'out']] },
  dining: { wind: [0.042, 520, 280], sub: [33, 41], pad: [45, 52, 57, 60, 64], padGain: 0.016, event: 9, events: [['glassTing', 0.22, 'near'], ['creak', 0.45, 'near'], ['gust'], ['creak', 0.3, 'near'], ['ravenCaw', 0.16, 'out']] },
  kitchen: { wind: [0.034, 440, 220], sub: [31, 38], pad: [43, 50, 55, 59, 62], padGain: 0.018, event: 5, events: [['bubbles', 0.6, 'cauldron'], ['bubbles', 0.6, 'cauldron'], ['bubbles', 0.5, 'cauldron'], ['potClang', 0.12, 'near'], ['creak', 0.35, 'near'], ['waterDrip', 0.4, 'near']] },
  chapel: { wind: [0.062, 760, 400], sub: [28, 35], pad: [40, 47, 52, 59, 64], padGain: 0.028, event: 10, events: [['bell', 0.1, 'out'], ['creak', 0.4, 'near'], ['gust'], ['waterDrip', 0.5, 'near'], ['wingsFlap', 0.25, 'near']] },
  orangery: { wind: [0.09, 1500, 560], sub: [38, 45], pad: [50, 57, 62, 66, 69], padGain: 0.025, event: 7, events: [['gust'], ['waterDrip', 0.5, 'near'], ['waterDrip', 0.4, 'near'], ['swingCreak', 0.18, 'swing'], ['owlHoot', 0.5, 'out'], ['ravenCaw', 0.25, 'out'], ['glassTing', 0.12, 'near']] },
  cellar: { wind: [0.03, 330, 180], sub: [29, 36], pad: [41, 48, 53, 56, 60], padGain: 0.02, event: 5.5, events: [['waterDrip', 0.7, 'near'], ['waterDrip', 0.55, 'near'], ['waterDrip', 0.5, 'near'], ['chainRattle', 0.16, 'near'], ['mouseSqueak', 0.18, 'near'], ['barrelKnock', 0.14, 'near'], ['creak', 0.4, 'near']] },
  observatory: { wind: [0.07, 1200, 480], sub: [40, 47], pad: [52, 59, 64, 66, 71], padGain: 0.024, event: 8, events: [['gust'], ['gust'], ['owlHoot', 0.55, 'out'], ['batFlutter', 0.35, 'near'], ['starChime', 0.1, 'near'], ['creak', 0.4, 'near'], ['orreryTurn', 0.07, 'near']] },
};

// Постоянные источники: слышны по мере приближения. noise — фильтр шума, пока нет сэмпла.
const EMITTERS = [
  { id: 'hallFire', room: 'hall', pos: [0.15, 0.7, 3.0], key: 'fire_loop', gain: 0.62, rate: 1, noise: ['lowpass', 420, 0.3] },
  { id: 'diningFire', room: 'dining', pos: [-11.4, 0.7, 8.0], key: 'fire_loop', gain: 0.6, rate: 0.94, noise: ['lowpass', 380, 0.3] },
  { id: 'kitchenFire', room: 'kitchen', pos: [11.2, 0.7, 10.0], key: 'fire_loop', gain: 0.66, rate: 1.07, noise: ['lowpass', 460, 0.3] },
  { id: 'fountain', room: 'orangery', pos: [16.0, 1.0, 0.2], key: 'water_loop', gain: 0.34, rate: 1, noise: ['bandpass', 2300, 0.12], when: (a) => a._fountainOn },
];
const CLOCK = [-2.85, 1.6, -2.9], CAULDRON = [9.75, 0.9, 10.55], SWING = [14.05, 1.2, 2.75];
const TAU = 0.09;                                  // сглаживание параметров источников, с

export class CastleAudio extends SynthVoices {
  constructor() {
    super();
    this._ctx = null; this._n = null; this._amb = null; this._bank = null; this._mus = null;
    this._enabled = true; this._music = true; this._master = 0.8;
    this._zone = 'hall';
    this._disposed = false;
    this._voices = []; this._musicVoices = [];
    this._persist = []; this._timers = new Set();
    this._suspendTimer = 0;
    this._ghost = 0; this._ghostTimer = 3;
    this._clockTimer = 0.6; this._clockTock = false;
    this._waltzTimer = 5; this._eventTimer = 4; this._emitTimer = 0;
    this._fountainOn = false; this._talk = null;
    this._until = { musicBox: 0, organ: 0, ending: 0, dawn: 0 };
    this._lis = null;                              // { x, y, z, yaw, room } после первого setListener
    this._emit = EMITTERS.map((e) => ({ def: e, node: null }));
    this._irs = Object.create(null); this._room = null;
  }
  get enabled() { return this._enabled; }
  get musicEnabled() { return this._music; }
  get zone() { return this._zone; }
  // Диагностика для QA и отладки; игровой логике не нужна.
  get info() {
    const c = this._ctx, b = this._bank;
    return { context: c ? c.state : 'none', ready: !!c && c.state === 'running', enabled: this._enabled,
      music: this._music, zone: this._zone, master: this._master, voices: this._voices.length,
      musicVoices: this._musicVoices.length, disposed: this._disposed,
      samples: b ? b.map.size : 0, samplesTotal: b ? b.total : 0, samplesFailed: b ? b.failed.size : 0,
      theme: this._mus ? this._mus.theme : null, emitters: this._emit.filter((e) => e.node).map((e) => e.def.id) };
  }

  // --- жизненный цикл ---------------------------------------------------------------
  async unlock() {
    if (this._disposed) return false;
    try {
      let c = this._ctx;
      if (!c) {
        const AC = typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
        if (typeof AC !== 'function') return false;
        let ctx = null;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e1) { try { ctx = new AC(); } catch (e2) { return false; } }
        this._ctx = ctx;
        try { this._build(); this._applyZone(this._zone, true); this._bank.start(); }
        catch (e3) { this._ctx = null; this._n = null; this._amb = null; this._bank = null; this._mus = null; try { ctx.close(); } catch (e4) {} return false; }
        c = ctx;
      }
      if (this._enabled && (c.state === 'suspended' || c.state === 'interrupted')) {
        try { await c.resume(); } catch (e) {}
      }
      if (c.state === 'running') this._rampMaster(0.22);
      return c.state === 'running';
    } catch (e) { return false; }
  }
  setEnabled(on) {
    if (this._disposed) return false;
    this._enabled = !!on;
    const c = this._ctx;
    if (!c) return this._enabled;
    this._clearSuspendTimer();
    if (this._enabled) {
      if (c.state === 'suspended' || c.state === 'interrupted') { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
      this._rampMaster(0.12);
    } else {
      this._rampMaster(0.05);
      // После короткого спада усыпляем контекст, чтобы не жечь CPU в тишине.
      this._suspendTimer = this._timer(() => {
        this._suspendTimer = 0;
        if (!this._enabled && !this._disposed && this._ctx === c && c.state === 'running') {
          try { const p = c.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        }
      }, 380);
    }
    return this._enabled;
  }
  setMusicEnabled(on) {
    if (this._disposed) return false;
    this._music = !!on;
    if (this._ctx && this._n) {
      this._mus.setEnabled(this._music);
      try { const p = this._n.music.gain, t = this._ctx.currentTime; this._hold(p, t); p.setTargetAtTime(this._music ? 1 : MIN, t, 0.35); } catch (e) {}
    }
    return this._music;
  }
  setZone(room) {
    if (this._disposed) return false;
    const next = room && ZONE[room] ? room : 'hall';
    if (next === this._zone) return true;
    this._zone = next;
    if (this._lis) this._lis.room = roomAt(this._lis.x, this._lis.z) || next;
    if (this._ctx && this._amb) this._applyZone(next, false); return true;
  }
  // Положение слушателя; yaw — как у игрока: взгляд (-sin yaw, -cos yaw).
  setListener(x, y, z, yaw) {
    if (this._disposed || !Number.isFinite(x) || !Number.isFinite(z)) return false;
    const l = this._lis || (this._lis = { x: 0, y: 1.6, z: 0, yaw: 0, room: this._zone });
    l.x = x; l.y = Number.isFinite(y) ? y : 1.6; l.z = z; l.yaw = Number.isFinite(yaw) ? yaw : 0;
    l.room = roomAt(x, z) || this._zone;
    return true;
  }
  // Принудительная тема: 'dawn' | 'gallery' | 'cellar' | 'chapel'; null — снова по комнатам.
  setMusicTheme(name, seconds) {
    if (this._disposed || !this._mus) return false;
    this._mus.setOverride(name || null, Number.isFinite(seconds) ? seconds : Infinity);
    return true;
  }
  // Громкость 0..1 (для удобства принимаем и 0..100).
  setMaster(v) {
    const n = Number(v);
    if (Number.isFinite(n)) this._master = clamp(n > 1 ? n / 100 : n, 0, 1);
    if (this._ctx) this._rampMaster(0.06);
    return this._master;
  }
  async suspend() {
    const c = this._ctx;
    if (!c || this._disposed) return false;
    this._clearSuspendTimer();
    try { const p = this._n.masterOut.gain, t = c.currentTime; this._hold(p, t); p.setTargetAtTime(MIN, t, 0.025); } catch (e) {}
    try { await c.suspend(); return c.state === 'suspended'; } catch (e) { return false; }
  }
  async resume() {
    const c = this._ctx;
    if (!c || this._disposed || c.state === 'closed') return false;
    this._clearSuspendTimer();
    try {
      if (c.state !== 'running') await c.resume();
      if (c.state === 'running') this._rampMaster(0.12);
      return c.state === 'running';
    } catch (e) { return false; }
  }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear(); this._suspendTimer = 0;
    const c = this._ctx;
    for (const s of this._persist) { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }
    this._persist = [];
    if (this._talk) { try { this._talk.osc.stop(); } catch (e) {} this._kill(this._talk.kill); this._talk = null; }
    for (const e of this._emit) this._stopEmitter(e);
    if (this._mus) this._mus.close();
    if (this._bank) this._bank.close();
    if (c) {
      // Короткий спад без щелчка, затем закрываем контекст.
      try { const p = this._n.masterOut.gain, t = c.currentTime; this._hold(p, t); p.setTargetAtTime(MIN, t, 0.02); } catch (e) {}
      const shut = () => { try { const p = c.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
      if (c.state === 'running') setTimeout(shut, 70); else shut();
    }
    this._ctx = null; this._n = null; this._amb = null; this._bank = null; this._mus = null;
    this._voices.length = 0; this._musicVoices.length = 0;
  }
  // --- граф ---------------------------------------------------------------------------
  _wave(amps) {
    const real = new Float32Array(amps.length + 1), imag = new Float32Array(amps.length + 1);
    for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
    return this._ctx.createPeriodicWave(real, imag);
  }
  _keep(node) { this._persist.push(node); return node; }
  _gain(v, to) { const g = this._ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  _filter(type, f, q, to) { const b = this._ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
  _build() {
    const c = this._ctx, n = (this._n = {});
    // Один шумовой буфер на 2 с — общий для процедурных голосов.
    const len = Math.floor(c.sampleRate * 2), noise = c.createBuffer(1, len, c.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    n.noise = noise;
    n.boxWave = this._wave([1, 0.42, 0.2, 0.1, 0.05, 0.025]);
    n.organWave = this._wave([1, 0.58, 0.4, 0.28, 0.2, 0.13, 0.09, 0.06, 0.04, 0.025]);
    n.voiceWave = this._wave(Array.from({ length: 28 }, (_, i) => 1 / Math.pow(i + 1, 0.95)));   // голосовая щель
    // masterIn → компрессор → лимитер → masterOut → destination
    n.masterIn = this._gain(1);
    n.masterOut = this._gain(MIN, c.destination);
    if (typeof c.createDynamicsCompressor === 'function') {
      const comp = c.createDynamicsCompressor(), lim = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.25;
      lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
      n.masterIn.connect(comp); comp.connect(lim); lim.connect(n.masterOut); n.comp = comp;
    } else n.masterIn.connect(n.masterOut);
    n.sfx = this._gain(1, n.masterIn); n.amb = this._gain(1, n.masterIn); n.music = this._gain(this._music ? 1 : MIN, n.masterIn);
    // Реверберация: сюда шлют все эффекты и немного эмбиента; комната меняется кроссфейдом.
    n.rev = this._gain(1); n.wet = this._gain(1, n.masterIn);
    n.echoIn = this._gain(0.7, n.rev);
    n.amb.connect(this._gain(0.12, n.rev));
    this._bank = new SampleBank(c);
    this._mus = new MusicPlayer(c, n.music, this._bank);
    this._mus.enabled = this._music;
    this._buildAmbient();
    // Отклики остальных комнат готовим заранее, по одному, чтобы переход не дёргал кадр.
    Object.keys(ACOUSTICS).forEach((id, i) => this._timer(() => { if (!this._disposed) this._ir(id); }, 900 + i * 260));
  }
  // Свёртка комнаты создаётся один раз: присвоить ей буфер стоит до 25 мс, при входе это был бы рывок.
  _ir(id) {
    const c = this._ctx;
    if (!c || typeof c.createConvolver !== 'function') return null;
    if (this._irs[id]) return this._irs[id];
    const conv = c.createConvolver(), g = this._gain(MIN, this._n.wet);
    conv.buffer = makeImpulse(c, ACOUSTICS[id]); conv.connect(g);
    return (this._irs[id] = { conv, g, wet: ACOUSTICS[id].wet, on: false });
  }
  _setRoom(id, instant) {
    const n = this._n, t = this._ctx.currentTime, next = this._ir(id), old = this._room;
    if (!next || next === old) return;
    this._room = next;
    if (!next.on) { n.rev.connect(next.conv); next.on = true; }
    this._hold(next.g.gain, t); next.g.gain.setTargetAtTime(next.wet, t, instant ? 0.01 : 0.25);
    if (!old) return;
    // Прежняя комната перестаёт получать звук, но её хвост ещё догорает.
    this._hold(old.g.gain, t); old.g.gain.setTargetAtTime(MIN, t + 0.1, 0.45);
    this._timer(() => { if (this._room !== old && old.on) { old.on = false; try { this._n.rev.disconnect(old.conv); } catch (e) {} } }, 900);
  }
  _buildAmbient() {
    const c = this._ctx, n = this._n, amb = (this._amb = {}), bus = n.amb;
    const lfo = (f, depth, target) => { const o = this._keep(c.createOscillator()); o.frequency.value = f; const g = this._gain(depth); o.connect(g); g.connect(target); o.start(); };
    const hiss = (rate) => { const s = this._keep(c.createBufferSource()); s.buffer = n.noise; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    // Ветер: шум → мягкий НЧ-срез + узкая полоса «завывания»; сэмпл заменит шум, когда будет готов.
    const wGain = this._gain(MIN, bus), wLP = this._filter('lowpass', 520, 0.4, wGain), wBP = this._filter('bandpass', 320, 2.4), wSrc = hiss(0.85);
    const wBPg = this._gain(0.13, wGain); wSrc.connect(wLP); wSrc.connect(wBP); wBP.connect(wBPg);
    lfo(0.071, 0.012, wGain.gain); lfo(0.047, 70, wBP.frequency);
    amb.wind = { gain: wGain, lp: wLP, bp: wBP, src: wSrc, sampled: false };
    // Низкий гул: две тихие ноты с медленным «дыханием».
    const sGain = this._gain(0.72, bus);
    const s1 = this._keep(c.createOscillator()); s1.type = 'sine'; s1.frequency.value = 55; s1.connect(this._gain(0.019, sGain));
    const s2 = this._keep(c.createOscillator()); s2.type = 'triangle'; s2.frequency.value = 82.41; s2.connect(this._gain(0.008, sGain));
    lfo(0.063, 0.24, sGain.gain); s1.start(); s2.start();
    amb.sub = { o1: s1, o2: s2 };
    // Призрак: «дыхание» (два форманта шума) и биение двух низких нот; громкость ведёт info.ghost.
    amb.ghost = this._gain(MIN, bus);
    const gBP = this._filter('bandpass', 620, 1.4, amb.ghost), gBP2 = this._filter('bandpass', 1500, 3.2, this._gain(0.3, amb.ghost)), gSrc = hiss(0.7);
    gSrc.connect(gBP); gSrc.connect(gBP2); lfo(0.23, 130, gBP.frequency);
    amb.dread = this._gain(MIN, bus);
    for (const f of [51.9, 55, 77.8]) { const o = this._keep(c.createOscillator()); o.type = 'triangle'; o.frequency.value = f; o.connect(this._gain(f > 70 ? 0.25 : 0.5, amb.dread)); o.start(); }
    // Синтетический пэд — только если музыкальных тем нет.
    amb.pad = [];
    if (!this._mus.available) {
      const pLP = this._filter('lowpass', 640, 0.35, this._gain(0.9, n.music)), weights = [0.34, 0.26, 0.22, 0.16, 0.11], z = ZONE[this._zone];
      for (let i = 0; i < 5; i++) {
        const o = this._keep(c.createOscillator()); o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = midi(z.pad[i]);
        const g = this._gain(MIN, pLP); o.connect(g); o.start(); amb.pad.push({ o, g, w: weights[i] });
      }
      lfo(0.053, 55, pLP.frequency);
    }
  }
  // Запись ветра: два чтения одной петли в разных местах дают ширину.
  _windSample(e) {
    const c = this._ctx, w = this._amb.wind; w.sampled = true;
    for (const [off, pan, rate] of [[0, -0.6, 1], [0.47, 0.6, 0.93]]) {
      const s = this._keep(c.createBufferSource()); s.buffer = e.buffer; s.loop = true; s.loopStart = e.loopStart; s.loopEnd = e.loopEnd; s.playbackRate.value = rate;
      const g = this._gain(MIN), len = e.loopEnd - e.loopStart; g.gain.linearRampToValueAtTime(1.9, c.currentTime + 2.5); s.connect(g);
      if (typeof c.createStereoPanner === 'function') { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(w.lp); } else g.connect(w.lp);
      s.start(c.currentTime, e.loopStart + off * len);
    }
    try { w.src.stop(c.currentTime + 2.5); } catch (e2) {}
  }
  _applyZone(room, instant) {
    const c = this._ctx, amb = this._amb;
    if (!c || !amb) return;
    const z = ZONE[room] || ZONE.hall, t = c.currentTime, tc = instant ? 0.12 : 0.7;
    const ramp = (p, v, k) => { try { this._hold(p, t); p.setTargetAtTime(v, t, k || tc); } catch (e) {} };
    ramp(amb.wind.gain.gain, z.wind[0]); ramp(amb.wind.lp.frequency, z.wind[1]); ramp(amb.wind.bp.frequency, z.wind[2]);
    ramp(amb.sub.o1.frequency, midi(z.sub[0]), 0.9); ramp(amb.sub.o2.frequency, midi(z.sub[1]), 0.9);
    // Пэд: приглушить прежнюю гармонию, перестроить частоты и вернуть.
    amb.pad.forEach((v, i) => { ramp(v.g.gain, MIN, 0.22); v.g.gain.setTargetAtTime(z.padGain * v.w, t + 0.7, 0.4); v.o.frequency.setTargetAtTime(midi(z.pad[i]), t + 0.6, 0.32); });
    // При запуске свёртку готовим отдельным шагом, чтобы не складывать её с созданием графа.
    if (instant) this._timer(() => { if (!this._disposed) this._setRoom(this._zone, true); }, 40); else this._setRoom(room, false);
    this._mus.setZone(room);
    this._clockTimer = Math.min(this._clockTimer, 1);
    this._eventTimer = 3 + Math.random() * 4;
    this._waltzTimer = 8 + Math.random() * 6;
    this._emitTimer = 0;
  }
  _rampMaster(tc) {
    const c = this._ctx, n = this._n;
    if (!c || !n) return;
    const target = this._enabled ? Math.max(MIN, this._master * 0.9) : MIN;
    try { const p = n.masterOut.gain, t = c.currentTime; this._hold(p, t); p.setTargetAtTime(target, t, tc == null ? 0.1 : tc); } catch (e) {}
  }
  _hold(p, t) {
    try {
      if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(t);
      else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
    } catch (e) {}
  }
  _timer(fn, ms) {
    const id = setTimeout(() => { this._timers.delete(id); try { fn(); } catch (e) {} }, ms);
    this._timers.add(id);
    return id;
  }
  _clearSuspendTimer() {
    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._timers.delete(this._suspendTimer); this._suspendTimer = 0; }
  }

  // --- постоянные источники -------------------------------------------------------------
  _hear(pos, room) {
    if (this._lis) return locate(this._lis, pos, room);
    return { gain: room === this._zone ? 0.5 : 0, pan: 0, lp: 9000, dist: 3, open: room === this._zone };
  }
  _updateEmitters() {
    const t = this._ctx.currentTime;
    for (const e of this._emit) {
      const d = e.def, on = !d.when || d.when(this), h = on ? this._hear(d.pos, d.room) : null;
      if (!h || h.gain < 0.004) { if (e.node) this._stopEmitter(e, 0.4); continue; }
      const entry = this._bank.get(d.key);
      if (e.node && e.node.synth && entry) this._stopEmitter(e, 0.8);     // сэмпл догрузился — меняем шум на запись
      if (!e.node) this._startEmitter(e, entry);
      const nd = e.node, g = h.gain * d.gain * (nd.synth ? d.noise[2] : 1);
      nd.g.gain.setTargetAtTime(g, t, nd.fresh ? 0.5 : TAU); nd.lp.frequency.setTargetAtTime(h.lp, t, TAU);
      nd.send.gain.setTargetAtTime(h.open ? 0.16 : 0.05, t, TAU);
      if (nd.pan) nd.pan.pan.setTargetAtTime(h.pan * 0.85, t, TAU);
      nd.fresh = false;
    }
  }
  _startEmitter(e, entry) {
    const c = this._ctx, n = this._n, d = e.def, src = c.createBufferSource(), g = this._gain(MIN), lp = this._filter('lowpass', 8000, 0.3), send = this._gain(MIN, n.rev), kill = [src, g, lp, send];
    src.loop = true; src.playbackRate.value = d.rate;
    if (entry) { src.buffer = entry.buffer; src.loopStart = entry.loopStart; src.loopEnd = entry.loopEnd; src.connect(lp); }
    else { const f = this._filter(d.noise[0], d.noise[1], 0.6, lp); src.buffer = n.noise; src.connect(f); kill.push(f); }
    lp.connect(g);
    let pan = null, tail = g;
    if (typeof c.createStereoPanner === 'function') { pan = c.createStereoPanner(); g.connect(pan); tail = pan; kill.push(pan); }
    tail.connect(n.amb); tail.connect(send);
    src.start(c.currentTime, entry ? entry.loopStart + Math.random() * (entry.loopEnd - entry.loopStart) : Math.random());
    e.node = { src, g, lp, pan, send, kill, synth: !entry, fresh: true };
  }
  _stopEmitter(e, tc) {
    const nd = e.node; e.node = null;
    if (!nd) return;
    const kill = () => this._kill(nd.kill);
    if (!this._ctx || !tc) { try { nd.src.stop(); } catch (x) {} kill(); return; }
    const t = this._ctx.currentTime;
    nd.g.gain.setTargetAtTime(MIN, t, tc / 3); nd.src.onended = kill;
    try { nd.src.stop(t + tc * 1.6); } catch (x) {}
  }

  // --- проигрывание -----------------------------------------------------------------------
  // opts: { gain, pitch, when, pan, pos, strong, tock, voice, length }.
  _opts(o) {
    o = o && typeof o === 'object' ? o : {};
    const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d), p = o.pos;
    return { gain: clamp(n(o.gain, 1), 0, 2.5), pitch: clamp(n(o.pitch, 1), 0.5, 2), when: clamp(n(o.when, 0), 0, 6), pan: clamp(n(o.pan, 0), -1, 1), strong: !!o.strong, tock: !!o.tock,
      pos: p && Number.isFinite(p[0]) && Number.isFinite(p[2]) ? p : null, room: o.room, voice: o.voice, length: n(o.length, 24), lp: n(o.lp, 0), send: n(o.send, -1) };
  }
  play(name, opts = {}) {
    const c = this._ctx, def = BANK[name], fn = SFX[name], talk = name === 'ghostTalk';
    if (!c || (!def && !fn && !talk) || !this._n || this._disposed || !this._enabled || c.state !== 'running') return false;
    try {
      if (this._until[name] && c.currentTime < this._until[name]) return false;
      const o = this._opts(opts);
      if (name === 'clockTick' && !(opts && 'tock' in opts)) o.tock = Math.random() < 0.5;
      if (o.pos && this._lis) {
        const h = locate(this._lis, o.pos, o.room);
        // Сюжетные звуки не должны пропадать совсем: у музыкальных событий есть нижний порог.
        o.gain *= def && def.layer === 'music' ? Math.max(0.3, h.gain) : h.gain;
        o.pan = h.pan; o.lp = o.lp ? Math.min(o.lp, h.lp) : h.lp; o.far = clamp(h.dist / 12, 0, 1);
      }
      if (name === 'fountainStart') { this._fountainOn = true; this._emitTimer = 0; }
      if (talk) return this._speak(o);
      const e = def && this._bank.pick(def, o);
      let ok = false;
      if (e) ok = this._sample(def, e, o);
      else if (fn) { o.gain = clamp(o.gain * (BALANCE[name] || 1), 0, 3); ok = fn.call(this, o) !== false; }
      else if (def) ok = true;                       // имя известно, сэмпл ещё декодируется
      if (ok && def) {
        if (def.lock) this._until[name] = c.currentTime + o.when + def.lock;
        if (def.duck != null && o.gain > 0.3) this._mus.duck(def.duck, def.lock || e && e.buffer.duration * 0.6 || 3);
        if (name === 'dawn') this._timer(() => { if (!this._disposed && this._mus) this._mus.setOverride('dawn', 146); }, (o.when + 8.6) * 1000);
      }
      return ok;
    } catch (e) { return false; }
  }
  _route(node, o, send, bus, kill) {
    const c = this._ctx, n = this._n;
    let tail = node;
    if (o.lp && o.lp < 15000) { const f = this._filter('lowpass', o.lp, 0.4); tail.connect(f); tail = f; kill.push(f); }
    if (o.pan && typeof c.createStereoPanner === 'function') { const p = c.createStereoPanner(); p.pan.value = o.pan; tail.connect(p); tail = p; kill.push(p); }
    tail.connect(bus);
    const s = (o.send >= 0 ? o.send : send) * (1 + (o.far || 0) * 1.5);      // чем дальше, тем больше комнаты
    if (s > 0.005) { const g = this._gain(s, n.rev); tail.connect(g); kill.push(g); }
  }
  _sample(def, e, o) {
    const c = this._ctx, layer = def.layer === 'music' ? 'music' : 'sfx';
    if (o.gain < 0.004) return true;                 // слишком далеко: событие было, но не слышно
    if (!this._can(layer)) return false;
    const src = c.createBufferSource(), g = c.createGain(), kill = [src, g], t0 = c.currentTime + o.when;
    const rate = o.pitch * rand(1 - def.jp, 1 + def.jp), peak = def.g * o.gain * rand(1 - def.jg, 1 + def.jg);
    src.buffer = e.buffer; src.playbackRate.value = rate;
    let dur = (e.buffer.duration - e.offset) / rate, off = e.offset;
    if (def.dur) {                                    // кусок петли с плавными краями (мурчание)
      const f = def.fade || 0.3; dur = def.dur;
      src.loop = true; src.loopStart = e.loopStart; src.loopEnd = e.loopEnd; off += Math.random() * (e.loopEnd - e.loopStart);
      g.gain.setValueAtTime(MIN, t0); g.gain.linearRampToValueAtTime(peak, t0 + f); g.gain.setValueAtTime(peak, t0 + dur - f); g.gain.linearRampToValueAtTime(MIN, t0 + dur);
    } else g.gain.value = peak;
    src.connect(g);
    this._route(g, o, def.send, this._n.sfx, kill);
    src.onended = () => this._kill(kill);
    src.start(t0, off); if (def.dur) src.stop(t0 + dur + 0.05);
    this._track(c, t0 + dur + 0.05, layer);
    return true;
  }
  _speak(o) {
    const c = this._ctx, n = this._n, old = this._talk;
    if (old && c.currentTime < old.end) {
      const t = c.currentTime;
      try { this._hold(old.env.gain, t); old.env.gain.setTargetAtTime(MIN, t, 0.03); old.osc.stop(t + 0.2); } catch (e) {}
    } else if (!this._can('sfx')) return false;
    const v = speak(c, n.noise, n.voiceWave, o, (node, kill) => this._route(node, o, 0.42, n.sfx, kill));
    this._talk = v; v.osc.onended = () => { this._kill(v.kill); if (this._talk === v) this._talk = null; };
    this._track(c, v.end, 'sfx');
    this._mus.duck(0.62, v.end - c.currentTime);
    return true;
  }

  // --- update ------------------------------------------------------------------------------
  update(dt, time, info = {}) {
    const c = this._ctx;
    if (!c || !this._n || this._disposed || !this._enabled || c.state !== 'running') return;
    info = info || {};
    const d = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.25), z = ZONE[this._zone] || ZONE.hall, amb = this._amb, t = c.currentTime;
    if (!amb.wind.sampled) { const w = this._bank.get('wind_loop'); if (w) this._windSample(w); }
    // Призрак рядом: дыхание, низкое биение, музыка уходит «под воду», изредка шёпот.
    const gh = clamp(Number(info.ghost) || 0, 0, 1);
    if (Math.abs(gh - this._ghost) > 0.02 || (gh === 0 && this._ghost !== 0)) {
      this._ghost = gh;
      try { amb.ghost.gain.setTargetAtTime(gh * 0.075, t, 0.6); amb.dread.gain.setTargetAtTime(gh * gh * 0.06, t, 1.2); this._mus.tension(gh); } catch (e) {}
    }
    if (gh > 0.3) {
      this._ghostTimer -= d;
      if (this._ghostTimer <= 0) { this._ghostTimer = rand(5, 10); if (!this._talk) this.play('ghostWhisper', { gain: 0.3 + gh * 0.4, pan: rand(-0.7, 0.7) }); }
    } else this._ghostTimer = Math.min(this._ghostTimer, 1.4);
    // Напольные часы галереи: тик-так раз в секунду, слышны и из соседних комнат.
    this._clockTimer -= d;
    if (this._clockTimer <= 0) {
      this._clockTimer = Math.max(0.2, this._clockTimer + 1);
      const h = this._hear(CLOCK, 'hall');
      if (h.gain > 0.03 && this._voices.length < 16) {
        const e = this._bank.pick(BANK.clockTick, { tock: this._clockTock });
        if (e) this._sample(BANK.clockTick, e, { gain: h.gain * 0.75, pitch: 1, when: 0, pan: h.pan, lp: h.lp, send: -1 });
        else this._clockTick(this._clockTock, h.gain, 1, 0, h.pan);
      }
      this._clockTock = !this._clockTock;
    }
    this._emitTimer -= d;
    if (this._emitTimer <= 0) { this._emitTimer = 0.08; this._updateEmitters(); }
    this._mus.update(d);
    this._eventTimer -= d;
    if (this._eventTimer <= 0) {
      this._eventTimer = z.event * rand(0.6, 1.6);
      this._roomEvent(z.events[(Math.random() * z.events.length) | 0]);
    }
    // Без музыкальных тем в трапезной иногда доносится синтетическое эхо вальса.
    if (this._zone === 'dining' && this._music && !this._mus.available) {
      this._waltzTimer -= d;
      if (this._waltzTimer <= 0) { this._waltzTimer = rand(13, 19); this._ambWaltz(); }
    }
    this._prune(c);
  }
  // Редкое событие: рядом с игроком в случайной стороне, за стенами или у своего предмета.
  _roomEvent(ev) {
    const [name, gain, where] = ev;
    if (name === 'gust') {
      const p = this._amb.wind.gain.gain, t = this._ctx.currentTime, base = (ZONE[this._zone] || ZONE.hall).wind[0];
      try { this._hold(p, t); p.setTargetAtTime(base * rand(1.7, 2.3), t, 1.1); p.setTargetAtTime(base, t + rand(2.5, 4), 1.6); } catch (e) {}
      return;
    }
    const o = { gain: gain * rand(0.7, 1.15), pitch: rand(0.92, 1.08) };
    if (where === 'cauldron') { o.pos = CAULDRON; o.room = 'kitchen'; }
    else if (where === 'swing') { o.pos = SWING; o.room = 'orangery'; }
    else if (where === 'out' || !this._lis) { o.pan = rand(-0.7, 0.7); o.lp = where === 'out' ? 1700 : 6000; o.send = 0.5; }
    else {
      const a = Math.random() * Math.PI * 2, r = rand(2.5, 6);
      o.pos = [this._lis.x + Math.cos(a) * r, 1.4, this._lis.z + Math.sin(a) * r]; o.room = this._lis.room; o.gain *= 1.6;
    }
    this.play(name, o);
  }
}

export default CastleAudio;
