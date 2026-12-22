// miniGhost · js/core/audio.js
// Звукорежиссёр замка: процедурный Web Audio без файлов, DOM и Three.js.
// Всё синтезируется осцилляторами и шумовыми буферами (без свёртки и внешних ассетов):
// ветер и гул, огонь, часы, шаги, скрипы, колокол, шкатулка, орган, кот, мыши, призраки.
//
// API: async unlock(), setEnabled(on), setMusicEnabled(on), setZone(room), update(dt, time, info),
//      play(name, opts), setMaster(v), suspend(), resume(), dispose().
// play(name, { gain, pitch, when, pan, strong, tock }) → boolean; неизвестное имя → false.
// update(dt, time, { ghost: 0..1 }): ghost — «дыхание» призрака, шёпот и напряжение.
// Шаги играет player.js через play('stepStone'|'stepWood'|'stepCarpet'); update их не дублирует.
// setMusicEnabled(false) глушит музыкальный слой эмбиента (пэды, далёкий вальс), но игровые
// события musicBox/organ/ending слышны, пока включён звук. По умолчанию enabled=true, music=true,
// master=0.8. unlock() вызывать из жеста пользователя; до него AudioContext не создаётся.

const MIN = 0.0001;                       // нижняя граница для экспоненциальных рамп
const SFX_MAX = 24, MUSIC_MAX = 48;       // бюджеты одновременных голосов
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);

// Эмбиент комнат. wind: [громкость, НЧ-срез, частота «завывания»]; sub: две низкие ноты (MIDI);
// fire: громкость низкого «жара»; pad: 5 нот пэда; padGain: громкость пэда; events: редкие события.
const ZONE = {
  hall: { wind: [0.09, 520, 330], sub: [33, 40], fire: 0.06, pad: [45, 52, 60, 64, 71], padGain: 0.0225, event: 3.4, events: ['crackle', 'crackle', 'creak', 'gust', 'bellFar'] },
  library: { wind: [0.063, 420, 250], sub: [38, 45], fire: 0, pad: [50, 57, 62, 65, 69], padGain: 0.021, event: 4.6, events: ['rustle', 'rustle', 'creak', 'gust', 'drip'] },
  dining: { wind: [0.06, 450, 280], sub: [33, 41], fire: 0.045, pad: [45, 52, 57, 60, 64], padGain: 0.016, event: 3.8, events: ['crackle', 'crackle', 'creak', 'gust'] },
  kitchen: { wind: [0.048, 380, 220], sub: [31, 38], fire: 0.072, pad: [43, 50, 55, 59, 62], padGain: 0.018, event: 2.6, events: ['bubble', 'bubble', 'crackle', 'creak', 'rustle'] },
  chapel: { wind: [0.081, 600, 400], sub: [28, 35], fire: 0, pad: [40, 47, 52, 59, 64], padGain: 0.028, event: 5.2, events: ['bellFar', 'creak', 'gust', 'drip'] },
  orangery: { wind: [0.108, 880, 560], sub: [38, 45], fire: 0, pad: [50, 57, 62, 66, 69], padGain: 0.025, event: 3.2, events: ['gust', 'drip', 'rustle', 'swing'] },
};

// «Вальс шкатулки»: 8 тактов 3/4, ля минор. [нота MIDI, доля, длительность в долях] и бас [нота, доля].
const WALTZ = [
  [76, 0, 1], [81, 1, 1], [84, 2, 1], [83, 3, 1], [81, 4, 1], [79, 5, 1],
  [77, 6, 1], [74, 7, 1], [77, 8, 1], [76, 9, 1], [74, 10, 2],
  [76, 12, 1], [81, 13, 1], [84, 14, 1], [86, 15, 1], [84, 16, 1], [81, 17, 1],
  [83, 18, 1], [80, 19, 1], [76, 20, 1], [81, 21, 2],
];
const WALTZ_BASS = [[45, 0], [45, 3], [50, 6], [50, 9], [45, 12], [41, 15], [40, 18], [45, 21]];
const WALTZ_BEAT = 0.46;

export class CastleAudio {
  constructor() {
    this._ctx = null; this._n = null; this._amb = null;
    this._enabled = true; this._music = true; this._master = 0.8;
    this._zone = 'hall';
    this._disposed = false;
    this._voices = []; this._musicVoices = [];
    this._persist = []; this._timers = new Set();
    this._suspendTimer = 0;
    this._ghost = 0; this._ghostTimer = 3;
    this._clockTimer = 0.6; this._clockTock = false;
    this._waltzTimer = 5; this._eventTimer = 2;
    this._fountainOn = false;
    this._until = { musicBox: 0, organ: 0, ending: 0 };
  }
  get enabled() { return this._enabled; }
  get musicEnabled() { return this._music; }
  get zone() { return this._zone; }
  // Диагностика для QA и отладки; игровой логике не нужна.
  get info() {
    const c = this._ctx;
    return { context: c ? c.state : 'none', ready: !!c && c.state === 'running', enabled: this._enabled,
      music: this._music, zone: this._zone, master: this._master, voices: this._voices.length,
      musicVoices: this._musicVoices.length, disposed: this._disposed };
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
        try { this._build(); this._applyZone(this._zone, true); }
        catch (e3) { this._ctx = null; this._n = null; this._amb = null; try { ctx.close(); } catch (e4) {} return false; }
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
      try { const p = this._n.music.gain, t = this._ctx.currentTime; this._hold(p, t); p.setTargetAtTime(this._music ? 1 : MIN, t, 0.35); } catch (e) {}
    }
    return this._music;
  }
  setZone(room) {
    if (this._disposed) return false;
    const next = room && ZONE[room] ? room : 'hall';
    if (next === this._zone) return true;
    this._zone = next;
    if (this._ctx && this._amb) this._applyZone(next, false); return true;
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
    if (c) {
      // Короткий спад без щелчка, затем закрываем контекст.
      try { const p = this._n.masterOut.gain, t = c.currentTime; this._hold(p, t); p.setTargetAtTime(MIN, t, 0.02); } catch (e) {}
      const shut = () => { try { const p = c.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
      if (c.state === 'running') setTimeout(shut, 70); else shut();
    }
    this._ctx = null; this._n = null; this._amb = null;
    this._voices.length = 0; this._musicVoices.length = 0;
  }
  // --- граф и эмбиент --------------------------------------------------------------
  _wave(amps) {
    const real = new Float32Array(amps.length + 1), imag = new Float32Array(amps.length + 1);
    for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
    return this._ctx.createPeriodicWave(real, imag);
  }
  _keep(node) { this._persist.push(node); return node; }
  _build() {
    const c = this._ctx, n = (this._n = {});
    // Один шумовой буфер на 2 с — общий для шагов, огня, ветра, призраков и воды.
    const len = Math.floor(c.sampleRate * 2);
    const noise = c.createBuffer(1, len, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    n.noise = noise;
    n.boxWave = this._wave([1, 0.42, 0.2, 0.1, 0.05, 0.025]);
    n.organWave = this._wave([1, 0.58, 0.4, 0.28, 0.2, 0.13, 0.09, 0.06, 0.04, 0.025]);
    // masterIn → компрессор → masterOut → destination
    n.masterIn = c.createGain(); n.masterIn.gain.value = 1;
    n.masterOut = c.createGain(); n.masterOut.gain.value = MIN;
    if (typeof c.createDynamicsCompressor === 'function') {
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 4.5;
      comp.attack.value = 0.006; comp.release.value = 0.25;
      n.masterIn.connect(comp); comp.connect(n.masterOut); n.comp = comp;
    } else n.masterIn.connect(n.masterOut);
    n.masterOut.connect(c.destination);
    n.sfx = c.createGain(); n.amb = c.createGain(); n.music = c.createGain();
    n.sfx.gain.value = 1; n.amb.gain.value = 1; n.music.gain.value = this._music ? 1 : MIN;
    n.sfx.connect(n.masterIn); n.amb.connect(n.masterIn); n.music.connect(n.masterIn);
    // Общая «эхо-шина»: короткая задержка с затухающей обратной связью (свёртка не нужна).
    n.echoIn = c.createGain(); n.echoIn.gain.value = 1;
    const dly = c.createDelay(0.7); dly.delayTime.value = 0.27;
    const damp = c.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 1400; damp.Q.value = 0.5;
    const fb = c.createGain(); fb.gain.value = 0.3;
    const wet = c.createGain(); wet.gain.value = 0.42;
    n.echoIn.connect(dly); dly.connect(damp); damp.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(n.masterIn);
    n.echoDelay = dly;
    this._buildAmbient();
  }
  _buildAmbient() {
    const c = this._ctx, n = this._n, amb = (this._amb = {}), bus = n.amb, noise = n.noise;
    // Ветер: шум → мягкий НЧ-срез + узкая полоса «завывания»; медленные LFO.
    const wSrc = this._keep(c.createBufferSource()); wSrc.buffer = noise; wSrc.loop = true; wSrc.playbackRate.value = 0.85;
    const wLP = c.createBiquadFilter(); wLP.type = 'lowpass'; wLP.frequency.value = 520; wLP.Q.value = 0.4;
    const wBP = c.createBiquadFilter(); wBP.type = 'bandpass'; wBP.frequency.value = 320; wBP.Q.value = 2.4;
    const wBPg = c.createGain(); wBPg.gain.value = 0.13;
    const wGain = c.createGain(); wGain.gain.value = MIN;
    wSrc.connect(wLP); wLP.connect(wGain); wSrc.connect(wBP); wBP.connect(wBPg); wBPg.connect(wGain); wGain.connect(bus);
    const wLfo = this._keep(c.createOscillator()); wLfo.frequency.value = 0.071; const wLg = c.createGain(); wLg.gain.value = 0.02; wLfo.connect(wLg); wLg.connect(wGain.gain); wLfo.start();
    const wLfo2 = this._keep(c.createOscillator()); wLfo2.frequency.value = 0.047; const wLg2 = c.createGain(); wLg2.gain.value = 70; wLfo2.connect(wLg2); wLg2.connect(wBP.frequency); wLfo2.start();
    wSrc.start();
    amb.wind = { gain: wGain, lp: wLP, bp: wBP };
    // Низкий гул: две синусоиды + медленное «дыхание».
    const sGain = c.createGain(); sGain.gain.value = 0.72; sGain.connect(bus);
    const s1 = this._keep(c.createOscillator()); s1.type = 'sine'; s1.frequency.value = 55;
    const s2 = this._keep(c.createOscillator()); s2.type = 'triangle'; s2.frequency.value = 82.41;
    const s1g = c.createGain(); s1g.gain.value = 0.021; const s2g = c.createGain(); s2g.gain.value = 0.010;
    s1.connect(s1g); s1g.connect(sGain); s2.connect(s2g); s2g.connect(sGain);
    const sLfo = this._keep(c.createOscillator()); sLfo.frequency.value = 0.063; const sLg = c.createGain(); sLg.gain.value = 0.24; sLfo.connect(sLg); sLg.connect(sGain.gain);
    s1.start(); s2.start(); sLfo.start();
    amb.sub = { o1: s1, o2: s2 };
    // Низкий «жар» очага (треск приходит отдельными событиями update).
    const fSrc = this._keep(c.createBufferSource()); fSrc.buffer = noise; fSrc.loop = true; fSrc.playbackRate.value = 0.55;
    const fLP = c.createBiquadFilter(); fLP.type = 'lowpass'; fLP.frequency.value = 340; fLP.Q.value = 0.6;
    amb.fire = c.createGain(); amb.fire.gain.value = MIN;
    fSrc.connect(fLP); fLP.connect(amb.fire); amb.fire.connect(bus); fSrc.start();
    // «Дыхание» призрака: два форманта шума; громкость ведёт update(info.ghost).
    const gSrc = this._keep(c.createBufferSource()); gSrc.buffer = noise; gSrc.loop = true; gSrc.playbackRate.value = 0.7;
    const gBP = c.createBiquadFilter(); gBP.type = 'bandpass'; gBP.frequency.value = 620; gBP.Q.value = 1.4;
    const gBP2 = c.createBiquadFilter(); gBP2.type = 'bandpass'; gBP2.frequency.value = 1500; gBP2.Q.value = 3.2;
    const gMix = c.createGain(); gMix.gain.value = 0.3;
    amb.ghost = c.createGain(); amb.ghost.gain.value = 0.002;
    gSrc.connect(gBP); gBP.connect(amb.ghost); gSrc.connect(gBP2); gBP2.connect(gMix); gMix.connect(amb.ghost); amb.ghost.connect(bus); gSrc.start();
    const gLfo = this._keep(c.createOscillator()); gLfo.frequency.value = 0.23; const gLg = c.createGain(); gLg.gain.value = 130; gLfo.connect(gLg); gLg.connect(gBP.frequency); gLfo.start();
    // Музыкальный пэд (music-шина): 5 голосов; гармония зависит от комнаты.
    const pSum = c.createGain(); pSum.gain.value = 1;
    const pLP = c.createBiquadFilter(); pLP.type = 'lowpass'; pLP.frequency.value = 640; pLP.Q.value = 0.35;
    const pOut = c.createGain(); pOut.gain.value = 0.9;
    pSum.connect(pLP); pLP.connect(pOut); pOut.connect(n.music);
    const weights = [0.34, 0.26, 0.22, 0.16, 0.11];
    const z = ZONE[this._zone];
    amb.pad = [];
    for (let i = 0; i < 5; i++) {
      const o = this._keep(c.createOscillator()); o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = midi(z.pad[i]);
      const g = c.createGain(); g.gain.value = MIN; o.connect(g); g.connect(pSum); o.start();
      amb.pad.push({ o, g, w: weights[i] });
    }
    const pLfo = this._keep(c.createOscillator()); pLfo.frequency.value = 0.053; const pLg = c.createGain(); pLg.gain.value = 55; pLfo.connect(pLg); pLg.connect(pLP.frequency); pLfo.start();
  }
  // Фонтан создаётся лениво — только когда его заводят.
  _ensureFountain() {
    const c = this._ctx, n = this._n, amb = this._amb;
    if (!c || !amb || amb.fountain) return;
    const src = this._keep(c.createBufferSource()); src.buffer = n.noise; src.loop = true; src.playbackRate.value = 1.2;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 0.75;
    const wob = c.createGain(); wob.gain.value = 0.12;
    const out = c.createGain(); out.gain.value = MIN;
    src.connect(hp); hp.connect(bp); bp.connect(wob); wob.connect(out); out.connect(n.amb);
    const lfo = this._keep(c.createOscillator()); lfo.frequency.value = 0.37; const lg = c.createGain(); lg.gain.value = 0.02; lfo.connect(lg); lg.connect(wob.gain); lfo.start();
    src.start();
    amb.fountain = { out };
  }
  _applyZone(room, instant) {
    const c = this._ctx, amb = this._amb;
    if (!c || !amb) return;
    const z = ZONE[room] || ZONE.hall, t = c.currentTime, tc = instant ? 0.12 : 0.55;
    const ramp = (p, v, k) => { try { p.setTargetAtTime(v, t, k || tc); } catch (e) {} };
    ramp(amb.wind.gain.gain, z.wind[0]);
    ramp(amb.wind.lp.frequency, z.wind[1]);
    ramp(amb.wind.bp.frequency, z.wind[2]);
    ramp(amb.sub.o1.frequency, midi(z.sub[0]), 0.9);
    ramp(amb.sub.o2.frequency, midi(z.sub[1]), 0.9);
    ramp(amb.fire.gain, z.fire);
    // Пэд: приглушить прежнюю гармонию, перестроить частоты и вернуть.
    for (let i = 0; i < amb.pad.length; i++) {
      const v = amb.pad[i], note = z.pad[i] == null ? z.pad[z.pad.length - 1] : z.pad[i];
      try {
        this._hold(v.g.gain, t);
        v.g.gain.setTargetAtTime(MIN, t, 0.22);
        v.g.gain.setTargetAtTime(z.padGain * v.w, t + 0.7, 0.4);
        this._hold(v.o.frequency, t);
        v.o.frequency.setTargetAtTime(midi(note), t + 0.6, 0.32);
      } catch (e) {}
    }
    // Фонтан слышен только в зимнем саду (если его уже заводили).
    if (amb.fountain) {
      try { this._hold(amb.fountain.out.gain, t); amb.fountain.out.gain.setTargetAtTime(this._fountainOn && room === 'orangery' ? 1 : MIN, t, 0.8); } catch (e) {}
    }
    this._clockTimer = 0.35;
    this._eventTimer = 1.2 + Math.random() * 1.8;
    this._waltzTimer = 4 + Math.random() * 3;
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
  // --- голоса и очистка --------------------------------------------------------------
  _prune(c) {
    const now = (c || this._ctx).currentTime;
    const a = this._voices; let w = 0;
    for (let i = 0; i < a.length; i++) if (a[i] > now) a[w++] = a[i];
    a.length = w;
    const b = this._musicVoices; w = 0;
    for (let i = 0; i < b.length; i++) if (b[i] > now) b[w++] = b[i];
    b.length = w;
  }
  _can(layer) {
    const c = this._ctx;
    if (!c) return false;
    this._prune(c);
    return layer === 'music' ? this._musicVoices.length < MUSIC_MAX : this._voices.length < SFX_MAX;
  }
  _track(c, end, layer) { (layer === 'music' ? this._musicVoices : this._voices).push(end); }
  _kill(list) { for (let i = 0; i < list.length; i++) { try { list[i].disconnect(); } catch (e) {} } }
  _out(g, o, kill) {
    const c = this._ctx, n = this._n;
    let tail = g;
    if (o.pan && typeof c.createStereoPanner === 'function') {
      const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); tail.connect(p); tail = p; kill.push(p);
    }
    tail.connect(o.bus === 'music' ? n.music : n.sfx);
    if (o.echo) { const e = c.createGain(); e.gain.value = clamp(o.echo, 0, 1); tail.connect(e); e.connect(n.echoIn); kill.push(e); }
  }
  _tone(freq, o = {}) {
    const c = this._ctx, layer = o.layer === 'music' ? 'music' : 'sfx';
    if (!c || !this._can(layer)) return null;
    const t0 = c.currentTime + (o.when || 0);
    const dur = Math.max(0.03, o.dur == null ? 0.2 : o.dur);
    const atk = Math.min(dur * 0.6, Math.max(0.002, o.attack == null ? 0.008 : o.attack));
    const hold = Math.max(atk, Math.min(dur * 0.94, o.hold == null ? atk : o.hold));
    const peak = Math.max(MIN, o.gain == null ? 0.05 : o.gain);
    const osc = c.createOscillator();
    if (o.wave) osc.setPeriodicWave(o.wave); else osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(18, freq), t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(18, o.to), t0 + dur);
    if (o.detune) osc.detune.setValueAtTime(o.detune, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(MIN, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    if (hold > atk + 0.004) g.gain.setValueAtTime(peak, t0 + hold);
    g.gain.exponentialRampToValueAtTime(MIN, t0 + dur);
    const kill = [osc, g];
    let from = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = 0.7; from.connect(f); from = f; kill.push(f); }
    from.connect(g);
    this._out(g, o, kill);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    osc.onended = () => this._kill(kill);
    this._track(c, t0 + dur + 0.06, layer);
    return g;
  }
  _noise(o = {}) {
    const c = this._ctx, layer = o.layer === 'music' ? 'music' : 'sfx';
    if (!c || !this._n || !this._can(layer)) return null;
    const t0 = c.currentTime + (o.when || 0);
    const dur = Math.max(0.03, o.dur == null ? 0.2 : o.dur);
    const atk = Math.min(dur * 0.6, Math.max(0.002, o.attack == null ? 0.005 : o.attack));
    const hold = Math.max(atk, Math.min(dur * 0.94, o.hold == null ? atk : o.hold));
    const peak = Math.max(MIN, o.gain == null ? 0.06 : o.gain);
    const src = c.createBufferSource(); src.buffer = this._n.noise; src.loop = true; src.playbackRate.value = clamp(o.rate == null ? 1 : o.rate, 0.3, 2.5);
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(Math.max(30, o.freq || 1000), t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + dur);
    f.Q.value = o.q == null ? 0.8 : o.q;
    const g = c.createGain();
    g.gain.setValueAtTime(MIN, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    if (hold > atk + 0.004) g.gain.setValueAtTime(peak, t0 + hold);
    g.gain.exponentialRampToValueAtTime(MIN, t0 + dur);
    src.connect(f); f.connect(g);
    const kill = [src, f, g];
    this._out(g, o, kill);
    src.start(t0, o.offset == null ? Math.random() * 1.5 : clamp(o.offset, 0, 1.9));
    src.stop(t0 + dur + 0.05);
    src.onended = () => this._kill(kill);
    this._track(c, t0 + dur + 0.06, layer);
    return g;
  }
  // Колокол: негармонические частичные тона + шумовой удар молота.
  _bell(base, o = {}) {
    const layer = o.layer === 'music' ? 'music' : 'sfx';
    const small = !!o.small;
    let parts = small
      ? [[1, 1, 1], [2.32, 0.5, 0.72], [3.46, 0.34, 0.52], [4.92, 0.22, 0.36], [6.2, 0.14, 0.25]]
      : [[0.5, 0.42, 1.15], [1, 1, 1], [1.19, 0.55, 0.82], [1.56, 0.4, 0.66], [2.02, 0.3, 0.5], [2.68, 0.2, 0.38], [3.36, 0.13, 0.3], [4.12, 0.08, 0.22]];
    if (!small && o.few) parts = parts.slice(0, 6);
    const dur = o.dur || (small ? 1.15 : 5.0), gain = o.gain == null ? 0.15 : o.gain, when = o.when || 0;
    let made = 0;
    for (let i = 0; i < parts.length; i++) {
      const d = Math.max(0.08, dur * parts[i][2]);
      if (this._tone(base * parts[i][0], { dur: d, gain: gain * parts[i][1], when, attack: Math.min(0.012, d * 0.2), layer, echo: o.echo || 0, pan: o.pan || 0 })) made++;
    }
    if (this._noise({ dur: 0.06, type: 'bandpass', freq: small ? 2700 : 1050, q: 0.8, gain: gain * 0.55, when, layer, pan: o.pan || 0 })) made++;
    if (!small && this._tone(base * 0.5, { dur: 0.28, gain: gain * 0.7, to: base * 0.31, when, attack: 0.004, layer })) made++;
    return made > 0;
  }
  // Шкатулочная нота (периодическая волна-«колокольчик»); слой music — бюджет музыки.
  _box(note, when, gain, dur = 1.35, o = {}) {
    return this._tone(midi(note), { wave: this._n.boxWave, dur, gain, when, attack: 0.004, layer: 'music',
      echo: o.echo == null ? 0.24 : o.echo, bus: o.bus || 'sfx', pan: o.pan || 0 });
  }
  // Шаги: камень / дерево / ковёр (вариативные по высоте, чтобы не приедались).
  _step(surface, o = {}) {
    const t = o.when || 0, g = o.gain == null ? 1 : o.gain, p = (o.pitch || 1) * rand(0.94, 1.07), pan = o.pan || 0;
    if (surface === 'carpet') {
      this._noise({ dur: 0.13, type: 'lowpass', freq: 520 * p, gain: 0.06 * g, attack: 0.014, when: t, pan });
      this._tone(74 * p, { dur: 0.1, to: 46 * p, gain: 0.038 * g, attack: 0.012, when: t, pan });
    } else if (surface === 'wood') {
      this._tone(168 * p, { dur: 0.12, to: 98 * p, type: 'triangle', gain: 0.09 * g, attack: 0.003, when: t, pan });
      this._noise({ dur: 0.06, type: 'bandpass', freq: 640 * p, q: 1.5, gain: 0.045 * g, attack: 0.003, when: t, pan });
      this._noise({ dur: 0.045, type: 'highpass', freq: 2500, gain: 0.012 * g, when: t, pan });
    } else {
      this._noise({ dur: 0.07, type: 'lowpass', freq: 330 * p, gain: 0.115 * g, attack: 0.003, when: t, pan });
      this._noise({ dur: 0.045, type: 'bandpass', freq: 1850 * p, q: 1.1, gain: 0.026 * g, when: t, pan });
      this._tone(112 * p, { dur: 0.075, to: 60 * p, gain: 0.07 * g, attack: 0.003, when: t, pan });
    }
    return true;
  }
  // Тик-так: короткий металлический щелчок + низкая деревянная «подошва».
  _clockTick(tock, gain = 1, pitch = 1, when = 0, pan = 0) {
    const f = (tock ? 1180 : 1560) * pitch;
    this._noise({ dur: 0.028, type: 'bandpass', freq: f * 1.5, q: 4.5, gain: 0.03 * gain, when, pan });
    this._tone(f, { dur: 0.05, gain: 0.026 * gain, to: f * 0.82, when, attack: 0.002, pan });
    this._tone(tock ? 145 : 176, { dur: 0.09, gain: 0.036 * gain, to: tock ? 96 : 118, when, attack: 0.004, pan }); return true;
  }
  // Короткая горсть треска для очага.
  _crackle(gain = 1, when = 0, pan = 0) {
    const n = 1 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      this._noise({ dur: rand(0.02, 0.06), type: 'bandpass', freq: rand(900, 3400), q: rand(1.5, 4), gain: rand(0.02, 0.05) * gain, attack: 0.002, when: when + Math.random() * 0.16, pan: pan + rand(-0.25, 0.25) });
    }
  }

  // opts: { gain, pitch, when, pan, strong, tock }; неизвестное имя → false.
  _opts(o) {
    o = o && typeof o === 'object' ? o : {};
    const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    return { gain: clamp(n(o.gain, 1), 0, 2.5), pitch: clamp(n(o.pitch, 1), 0.5, 2), when: clamp(n(o.when, 0), 0, 6), pan: clamp(n(o.pan, 0), -1, 1), strong: !!o.strong, tock: !!o.tock };
  }
  play(name, opts = {}) {
    const c = this._ctx, fn = SFX[name];
    if (!c || !fn || !this._n || this._disposed || !this._enabled || c.state !== 'running') return false;
    try {
      if (this._until[name] && c.currentTime < this._until[name]) return false;
      const o = this._opts(opts);
      o.gain = clamp(o.gain * (BALANCE[name] || 1), 0, 3);
      return fn.call(this, o) !== false;
    } catch (e) { return false; }
  }

  // --- update ------------------------------------------------------------------------
  update(dt, time, info = {}) {
    const c = this._ctx;
    if (!c || !this._n || this._disposed || !this._enabled || c.state !== 'running') return;
    info = info || {};
    const d = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.25);
    const z = ZONE[this._zone] || ZONE.hall, amb = this._amb;
    // Призрак: «дыхание» + редкий шёпот.
    const gh = clamp(Number(info.ghost) || 0, 0, 1);
    if (Math.abs(gh - this._ghost) > 0.02) {
      this._ghost = gh;
      try { amb.ghost.gain.setTargetAtTime(0.002 + gh * 0.12, c.currentTime, 0.6); } catch (e) {}
    }
    if (gh > 0.3) {
      this._ghostTimer -= d;
      if (this._ghostTimer <= 0) { this._ghostTimer = rand(2.4, 5.2); this.play('ghostWhisper', { gain: 0.5 + gh * 0.5, pan: rand(-0.5, 0.5) }); }
    } else this._ghostTimer = Math.min(this._ghostTimer, 1.4);
    // Часы в галерее: тик-так раз в секунду.
    if (this._zone === 'hall') {
      this._clockTimer -= d;
      if (this._clockTimer <= 0) {
        this._clockTimer += 1;
        if (this._clockTimer <= 0) this._clockTimer = 1;
        this._clockTick(this._clockTock, 0.7, 1, 0, this._clockTock ? 0.1 : -0.1);
        this._clockTock = !this._clockTock;
      }
    }
    // Редкие события комнаты: треск, скрип, капли, пузыри, дальний колокол.
    this._eventTimer -= d;
    if (this._eventTimer <= 0) {
      this._eventTimer = Math.max(2.2, z.event * rand(0.75, 1.5));
      this._ambEvent(z.events[(Math.random() * z.events.length) | 0]);
    }
    // В трапезной иногда доносится эхо вальса (только при включённой музыке).
    if (this._zone === 'dining' && this._music) {
      this._waltzTimer -= d;
      if (this._waltzTimer <= 0) { this._waltzTimer = rand(13, 19); this._ambWaltz(); }
    }
    this._prune(c);
  }
  _ambWaltz() {
    const notes = [[76, 0], [81, 1], [84, 2], [83, 3], [81, 4], [79, 5]];
    for (let i = 0; i < notes.length; i++) this._box(notes[i][0], 0.05 + notes[i][1] * 0.5, 0.02, 1.4, { echo: 0.4, bus: 'music' });
  }
  _ambEvent(kind) {
    if (kind === 'crackle') this._crackle(0.75, 0.02, rand(-0.5, 0.5));
    else if (kind === 'bubble') {
      for (let i = 0; i < 3; i++) { const f = rand(130, 250); this._tone(f, { dur: rand(0.05, 0.09), to: f * rand(1.4, 1.9), gain: rand(0.02, 0.035), when: 0.05 + i * rand(0.12, 0.22), attack: 0.012, pan: rand(-0.3, 0.3) }); }
    } else if (kind === 'rustle') {
      for (let i = 0; i < 2; i++) this._noise({ dur: rand(0.18, 0.32), type: 'bandpass', freq: rand(1600, 2200), to: rand(2400, 3200), q: 1.1, gain: rand(0.012, 0.02), attack: 0.06, when: 0.05 + i * rand(0.2, 0.32), pan: rand(-0.5, 0.5) });
    } else if (kind === 'creak') {
      const f = rand(72, 105);
      this._tone(f, { type: 'sawtooth', dur: rand(0.45, 0.8), to: f * rand(1.15, 1.4), gain: 0.015, attack: 0.18, hold: 0.3, lp: 520, when: 0.05, echo: 0.25, pan: rand(-0.6, 0.6) });
      this._noise({ dur: rand(0.3, 0.5), type: 'bandpass', freq: rand(420, 600), to: rand(700, 900), q: 2.2, gain: 0.016, attack: 0.13, hold: 0.15, when: 0.08, pan: rand(-0.5, 0.5) });
    } else if (kind === 'gust') {
      this._noise({ dur: rand(2.0, 3.0), type: 'bandpass', freq: rand(280, 420), to: rand(700, 1000), q: 0.9, gain: rand(0.025, 0.04), attack: 1.0, hold: 1.2, when: 0.05, pan: rand(-0.4, 0.4) });
    } else if (kind === 'drip') {
      const f = rand(900, 1400);
      this._tone(f, { dur: 0.11, to: f * 1.6, gain: 0.018, when: 0.05, attack: 0.004, echo: 0.45, pan: rand(-0.4, 0.4) });
      this._tone(f * 0.78, { dur: 0.14, to: f * 0.5, gain: 0.012, when: 0.2, attack: 0.004, echo: 0.4, pan: rand(-0.4, 0.4) });
    } else if (kind === 'swing') {
      this._tone(560, { type: 'sawtooth', dur: 0.34, to: 480, gain: 0.012, attack: 0.1, hold: 0.14, lp: 1200, when: 0.05, echo: 0.3, pan: 0.45 });
      this._tone(84, { type: 'sawtooth', dur: 0.55, to: 72, gain: 0.018, attack: 0.16, hold: 0.25, lp: 480, when: 0.05, pan: 0.45 });
    } else if (kind === 'bellFar') {
      this._bell(146.83, { gain: 0.03, dur: 3.6, echo: 0.5, few: true, when: 0.05, pan: rand(-0.3, 0.3) });
    }
  }
}
// Карта эффектов и калибровка баланса (замеры анализатором); opts.gain относительный.
const BALANCE = { uiClick: 2.2, uiOpen: 2, uiClose: 2, stepStone: 2.4, stepWood: 2.4, stepCarpet: 3, candleLight: 1.8, candleFlare: 1.25, bookOpen: 1.5, pageTurn: 2, globeSpin: 1.6, ladderCreak: 1.3, musicBox: 1.15, organ: 0.85, bellSmall: 1, bell: 1, chestOpen: 1.3, clockTick: 1.25, fireStoke: 1.2, catMeow: 0.7, catPurr: 1.1, catPounce: 1.3, mouseSqueak: 2.8, cheeseTake: 1.4, bowlPlace: 1, cauldronStir: 1.5, fountainStart: 1.4, swingCreak: 1.5, ghostWhisper: 2.2, ghostAppear: 1.2, ghostVanish: 1.5, notePickup: 1.3, chime: 1.15, deny: 1.2, ending: 1, unlock: 1.2 };
const SFX = Object.assign(Object.create(null), {
  uiClick(o) {
    this._tone(1040 * o.pitch, { dur: 0.055, gain: 0.032 * o.gain, attack: 0.003, to: 760 * o.pitch, when: o.when, pan: o.pan });
    this._noise({ dur: 0.03, type: 'highpass', freq: 3400, gain: 0.016 * o.gain, when: o.when, pan: o.pan }); return true;
  },
  uiOpen(o) { const t = o.when, p = o.pitch, g = o.gain;
    this._noise({ dur: 0.22, type: 'bandpass', freq: 480 * p, to: 1700 * p, q: 0.9, gain: 0.04 * g, attack: 0.035, when: t, pan: o.pan });
    this._tone(523.25 * p, { dur: 0.3, gain: 0.032 * g, when: t + 0.04, attack: 0.012, echo: 0.2, pan: o.pan });
    this._tone(783.99 * p, { dur: 0.36, gain: 0.025 * g, when: t + 0.11, attack: 0.012, echo: 0.2, pan: o.pan }); return true;
  },
  uiClose(o) { const t = o.when, p = o.pitch, g = o.gain;
    this._noise({ dur: 0.2, type: 'bandpass', freq: 1500 * p, to: 420 * p, q: 0.9, gain: 0.038 * g, attack: 0.02, when: t, pan: o.pan });
    this._tone(659.25 * p, { dur: 0.2, gain: 0.026 * g, when: t + 0.02, attack: 0.008, pan: o.pan });
    this._tone(440 * p, { dur: 0.28, gain: 0.024 * g, to: 392 * p, when: t + 0.09, attack: 0.008, echo: 0.2, pan: o.pan }); return true;
  },
  stepStone(o) { return this._step('stone', o); },
  stepWood(o) { return this._step('wood', o); },
  stepCarpet(o) { return this._step('carpet', o); },
  candleLight(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.11, type: 'highpass', freq: 2800 * p, gain: 0.024 * g, attack: 0.003, when: t, pan: o.pan });
    this._noise({ dur: 0.42, type: 'bandpass', freq: 420 * p, to: 1500 * p, q: 0.8, gain: 0.05 * g, attack: 0.09, when: t + 0.07, pan: o.pan });
    this._tone(659.25 * p, { dur: 0.55, gain: 0.022 * g, attack: 0.04, when: t + 0.12, echo: 0.25, pan: o.pan });
    this._tone(987.77 * p, { dur: 0.45, gain: 0.015 * g, attack: 0.04, when: t + 0.2, echo: 0.25, pan: o.pan });
    this._crackle(0.55, t + 0.18, o.pan); return true;
  },
  candleFlare(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.95, type: 'bandpass', freq: 180 * p, to: 1700 * p, q: 0.7, gain: 0.085 * g, attack: 0.14, hold: 0.3, when: t, pan: o.pan });
    this._noise({ dur: 0.45, type: 'highpass', freq: 2600, gain: 0.028 * g, attack: 0.04, when: t + 0.08, pan: o.pan });
    this._tone(110 * p, { dur: 0.9, to: 220 * p, gain: 0.055 * g, attack: 0.2, hold: 0.35, when: t, pan: o.pan });
    this._tone(440 * p, { type: 'triangle', dur: 1.4, gain: 0.038 * g, attack: 0.22, hold: 0.4, when: t + 0.06, echo: 0.3, pan: o.pan });
    this._tone(659.25 * p, { dur: 1.5, gain: 0.028 * g, attack: 0.3, hold: 0.4, when: t + 0.12, echo: 0.35, pan: o.pan });
    this._tone(987.77 * p, { dur: 1.2, gain: 0.016 * g, attack: 0.35, hold: 0.3, when: t + 0.2, echo: 0.35, pan: o.pan });
    this._crackle(1.1, t + 0.25, o.pan); this._crackle(0.7, t + 0.65, o.pan); return true;
  },
  bookOpen(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.36, type: 'bandpass', freq: 170 * p, to: 430 * p, q: 1.2, gain: 0.052 * g, attack: 0.07, hold: 0.14, when: t, pan: o.pan });
    this._tone(128 * p, { dur: 0.16, to: 74 * p, gain: 0.05 * g, attack: 0.006, when: t + 0.28, pan: o.pan });
    this._noise({ dur: 0.26, type: 'bandpass', freq: 1500 * p, to: 650 * p, q: 0.9, gain: 0.032 * g, attack: 0.04, when: t + 0.26, pan: o.pan }); return true;
  },
  pageTurn(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.17, type: 'bandpass', freq: 2100 * p, to: 4100 * p, q: 1.1, gain: 0.04 * g, attack: 0.045, when: t, pan: o.pan });
    this._noise({ dur: 0.2, type: 'bandpass', freq: 1900 * p, to: 750 * p, q: 0.85, gain: 0.032 * g, attack: 0.035, when: t + 0.14, pan: o.pan });
    this._noise({ dur: 0.04, type: 'highpass', freq: 3000, gain: 0.015 * g, when: t + 0.31, pan: o.pan }); return true;
  },
  globeSpin(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 1.7, type: 'bandpass', freq: 420 * p, to: 1200 * p, q: 1.2, gain: 0.036 * g, attack: 0.22, hold: 0.8, when: t, pan: o.pan });
    this._noise({ dur: 1.1, type: 'bandpass', freq: 1300 * p, to: 480 * p, q: 1.2, gain: 0.03 * g, attack: 0.15, hold: 0.45, when: t + 0.65, pan: o.pan });
    this._tone(78 * p, { type: 'sawtooth', dur: 1.5, to: 98 * p, gain: 0.02 * g, attack: 0.25, hold: 0.7, lp: 340, when: t, pan: o.pan });
    this._tone(1567.98 * p, { dur: 0.7, gain: 0.014 * g, attack: 0.012, when: t + 0.3, echo: 0.4, pan: o.pan });
    this._tone(2093 * p, { dur: 0.8, gain: 0.01 * g, attack: 0.012, when: t + 0.95, echo: 0.4, pan: o.pan }); return true;
  },
  ladderCreak(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._tone(92 * p, { type: 'sawtooth', dur: 0.5, to: 126 * p, gain: 0.036 * g, attack: 0.16, hold: 0.26, lp: 720, when: t, echo: 0.22, pan: o.pan });
    this._tone(184 * p, { type: 'triangle', dur: 0.42, to: 240 * p, gain: 0.02 * g, attack: 0.15, hold: 0.2, lp: 900, when: t + 0.04, pan: o.pan });
    this._noise({ dur: 0.4, type: 'bandpass', freq: 520 * p, to: 880 * p, q: 2.4, gain: 0.028 * g, attack: 0.12, hold: 0.18, when: t, pan: o.pan });
    this._noise({ dur: 0.05, type: 'bandpass', freq: 900, q: 1.6, gain: 0.03 * g, when: t + 0.48, pan: o.pan }); return true;
  },
  musicBox(o) { const c = this._ctx, tr = Math.round((o.pitch - 1) * 12);
    this._until.musicBox = c.currentTime + o.when + 24 * WALTZ_BEAT + 2.4;
    for (let i = 0; i < WALTZ.length; i++) {
      const w = WALTZ[i];
      this._box(w[0] + tr, o.when + w[1] * WALTZ_BEAT, Math.max(0.02, (0.064 - (w[0] - 74) * 0.0016) * o.gain), Math.max(1.0, w[2] * WALTZ_BEAT + 1.1), { echo: 0.26, pan: o.pan });
    }
    for (let i = 0; i < WALTZ_BASS.length; i++) this._box(WALTZ_BASS[i][0] + tr, o.when + WALTZ_BASS[i][1] * WALTZ_BEAT, 0.045 * o.gain, 1.5, { echo: 0.12, pan: o.pan });
    this._box(93 + tr, o.when + 23 * WALTZ_BEAT, 0.022 * o.gain, 2.2, { echo: 0.35 }); return true;
  },
  organ(o) { const c = this._ctx, t = o.when, g = o.gain, tr = Math.round((o.pitch - 1) * 12);
    this._until.organ = c.currentTime + t + 5.4;
    const chords = [[0, [40, 47, 52, 55, 59, 64], 2.1], [2.0, [36, 43, 48, 51, 55, 60], 2.8]];
    for (let k = 0; k < 2; k++) {
      const ct = chords[k][0], notes = chords[k][1], dur = chords[k][2];
      for (let i = 0; i < notes.length; i++) {
        this._tone(midi(notes[i] + tr), { wave: this._n.organWave, dur, gain: g * (i === 0 ? 0.05 : 0.042 - i * 0.0025), when: t + ct, attack: 0.16, hold: dur - 0.7, lp: 1500, echo: 0.28, pan: o.pan, layer: 'music' });
      }
      this._tone(midi(notes[0] - 12 + tr), { type: 'sine', dur: dur + 0.4, gain: 0.05 * g, when: t + ct, attack: 0.22, hold: dur - 0.8, layer: 'music', echo: 0.1 });
    }
    this._tone(midi(72 + tr), { wave: this._n.organWave, dur: 2.3, gain: 0.022 * g, when: t + 2.25, attack: 0.4, hold: 1.2, lp: 1900, echo: 0.4, layer: 'music' });
    this._noise({ dur: 3.6, type: 'bandpass', freq: 820, q: 0.8, gain: 0.012 * g, attack: 0.6, hold: 2.2, when: t + 0.1, echo: 0.3, layer: 'music' }); return true;
  },
  bellSmall(o) {
    return this._bell(880 * o.pitch, { small: true, gain: 0.075 * o.gain * (o.strong ? 1.35 : 1), when: o.when, dur: o.strong ? 1.7 : 1.15, echo: 0.3, pan: o.pan });
  },
  bell(o) {
    return this._bell(110 * o.pitch, { gain: (o.strong ? 0.23 : 0.16) * o.gain, when: o.when, dur: o.strong ? 6.2 : 4.8, echo: 0.34, pan: o.pan });
  },
  chestOpen(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._tone(2300 * p, { dur: 0.06, gain: 0.03 * g, to: 1800 * p, when: t, attack: 0.002, pan: o.pan });
    this._noise({ dur: 0.045, type: 'highpass', freq: 2400, gain: 0.03 * g, when: t, pan: o.pan });
    this._tone(104 * p, { type: 'sawtooth', dur: 0.48, to: 150 * p, gain: 0.036 * g, attack: 0.12, hold: 0.24, lp: 620, when: t + 0.08, echo: 0.2, pan: o.pan });
    this._noise({ dur: 0.4, type: 'bandpass', freq: 340 * p, to: 760 * p, q: 2.2, gain: 0.036 * g, attack: 0.1, hold: 0.18, when: t + 0.09, pan: o.pan });
    this._tone(74 * p, { dur: 0.22, to: 44 * p, gain: 0.075 * g, attack: 0.004, when: t + 0.42, pan: o.pan });
    this._tone(1760 * p, { dur: 0.5, gain: 0.012 * g, when: t + 0.46, echo: 0.35, pan: o.pan }); return true;
  },
  clockTick(o) { this._clockTick(o.tock || Math.random() < 0.5, o.gain, o.pitch, o.when, o.pan); return true; },
  fireStoke(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 1.05, type: 'bandpass', freq: 170 * p, to: 620 * p, q: 0.65, gain: 0.085 * g, attack: 0.14, hold: 0.35, when: t, pan: o.pan });
    this._noise({ dur: 0.5, type: 'lowpass', freq: 700, gain: 0.04 * g, attack: 0.1, when: t + 0.15, pan: o.pan });
    this._tone(58 * p, { dur: 0.85, to: 88 * p, gain: 0.065 * g, attack: 0.15, hold: 0.3, when: t + 0.05, pan: o.pan });
    this._crackle(1.2, t + 0.2, o.pan); this._crackle(1.0, t + 0.55, o.pan); this._crackle(0.7, t + 0.85, o.pan); return true;
  },
  catMeow(o) { const c = this._ctx;
    if (!c || !this._can('sfx')) return false;
    const t0 = c.currentTime + o.when, gr = Math.min(1.6, o.gain), p = o.pitch;
    const f0 = 420 * p * rand(0.9, 1.1), dur = rand(0.56, 0.74);
    const osc = c.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 0.8, t0);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.7, t0 + 0.13);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.45, t0 + 0.3);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.62, t0 + dur);
    const lfo = c.createOscillator(); lfo.frequency.value = 6.2; const lg = c.createGain(); lg.gain.value = f0 * 0.045; lfo.connect(lg); lg.connect(osc.frequency);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 820 * p; bp.Q.value = 2.4;
    const bpG = c.createGain(); bpG.gain.value = 1.1;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300; lp.Q.value = 0.8;
    const lpG = c.createGain(); lpG.gain.value = 0.35;
    const env = c.createGain();
    env.gain.setValueAtTime(MIN, t0); env.gain.exponentialRampToValueAtTime(0.36 * gr, t0 + 0.055);
    env.gain.setValueAtTime(0.3 * gr, t0 + 0.26); env.gain.exponentialRampToValueAtTime(MIN, t0 + dur);
    osc.connect(bp); bp.connect(bpG); bpG.connect(env); osc.connect(lp); lp.connect(lpG); lpG.connect(env);
    const kill = [osc, lfo, lg, bp, bpG, lp, lpG, env];
    this._out(env, { pan: o.pan, echo: 0.16 }, kill);
    osc.start(t0); lfo.start(t0); osc.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
    osc.onended = () => this._kill(kill);
    this._track(c, t0 + dur + 0.1, 'sfx');
    this._noise({ dur: 0.3, type: 'bandpass', freq: 1500 * p, to: 800 * p, q: 1.4, gain: 0.012 * gr, attack: 0.05, when: o.when + 0.08, pan: o.pan }); return true;
  },
  catPurr(o) { const c = this._ctx;
    if (!c || !this._can('sfx')) return false;
    const t0 = c.currentTime + o.when, gr = Math.min(1.5, o.gain), dur = 2.6;
    const rate = 25 * clamp(o.pitch * 1.1, 0.65, 1.5);
    const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = rate;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210; lp.Q.value = 0.9;
    const trem = c.createGain(); trem.gain.value = 0.5;
    const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = rate; const lg = c.createGain(); lg.gain.value = 0.48; lfo.connect(lg); lg.connect(trem.gain);
    const ns = c.createBufferSource(); ns.buffer = this._n.noise; ns.loop = true; ns.playbackRate.value = 0.5;
    const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 260; const ng = c.createGain(); ng.gain.value = 0.3;
    ns.connect(nf); nf.connect(ng); ng.connect(trem);
    const env = c.createGain();
    env.gain.setValueAtTime(MIN, t0); env.gain.exponentialRampToValueAtTime(0.14 * gr, t0 + 0.35);
    env.gain.setValueAtTime(0.14 * gr, t0 + dur - 0.5); env.gain.exponentialRampToValueAtTime(MIN, t0 + dur);
    osc.connect(lp); lp.connect(trem); trem.connect(env);
    const kill = [osc, lp, trem, lfo, lg, ns, nf, ng, env];
    this._out(env, o, kill);
    osc.start(t0); lfo.start(t0); ns.start(t0, 0.2);
    const end = t0 + dur + 0.05; osc.stop(end); lfo.stop(end); ns.stop(end);
    osc.onended = () => this._kill(kill);
    this._track(c, end + 0.05, 'sfx'); return true;
  },
  catPounce(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.24, type: 'bandpass', freq: 380 * p, to: 1500 * p, q: 0.8, gain: 0.05 * g, attack: 0.03, when: t, pan: o.pan });
    this._tone(96 * p, { dur: 0.2, to: 46 * p, gain: 0.085 * g, attack: 0.005, when: t + 0.22, pan: o.pan });
    this._noise({ dur: 0.09, type: 'lowpass', freq: 500, gain: 0.055 * g, when: t + 0.22, pan: o.pan });
    this._noise({ dur: 0.05, type: 'bandpass', freq: 1800, q: 1.5, gain: 0.025 * g, when: t + 0.3, pan: o.pan }); return true;
  },
  mouseSqueak(o) { const t = o.when, g = o.gain, p = o.pitch, n = 2 + ((Math.random() * 2) | 0), base = (2700 + Math.random() * 500) * p;
    for (let i = 0; i < n; i++) this._tone(base * rand(0.92, 1.08), { dur: rand(0.045, 0.075), to: base * rand(1.2, 1.5), gain: 0.03 * g, when: t + i * rand(0.075, 0.11), attack: 0.008, pan: o.pan, echo: 0.12 }); return true;
  },
  cheeseTake(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.11, type: 'bandpass', freq: 900 * p, to: 380 * p, q: 1.1, gain: 0.045 * g, attack: 0.012, when: t, pan: o.pan });
    this._tone(392 * p, { type: 'triangle', dur: 0.09, gain: 0.04 * g, when: t + 0.02, attack: 0.006, pan: o.pan });
    this._tone(523.25 * p, { type: 'triangle', dur: 0.12, gain: 0.03 * g, when: t + 0.1, attack: 0.006, pan: o.pan });
    this._tone(170 * p, { dur: 0.12, to: 100 * p, gain: 0.045 * g, attack: 0.01, when: t + 0.12, pan: o.pan }); return true;
  },
  bowlPlace(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._tone(1174.66 * p, { dur: 0.3, gain: 0.036 * g, attack: 0.003, when: t, echo: 0.25, pan: o.pan });
    this._tone(1900 * p, { dur: 0.22, gain: 0.022 * g, attack: 0.003, when: t, echo: 0.2, pan: o.pan });
    this._tone(3320 * p, { dur: 0.12, gain: 0.012 * g, attack: 0.003, when: t, pan: o.pan });
    this._tone(132 * p, { dur: 0.16, to: 72 * p, gain: 0.075 * g, attack: 0.004, when: t, pan: o.pan });
    this._noise({ dur: 0.06, type: 'bandpass', freq: 2300 * p, q: 1.8, gain: 0.03 * g, when: t, pan: o.pan });
    this._tone(1568 * p, { dur: 0.2, gain: 0.014 * g, attack: 0.003, when: t + 0.09, echo: 0.25, pan: o.pan }); return true;
  },
  cauldronStir(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 1.15, type: 'bandpass', freq: 320 * p, to: 680 * p, q: 0.9, gain: 0.05 * g, attack: 0.2, hold: 0.5, when: t, pan: o.pan });
    this._tone(72 * p, { dur: 0.9, to: 92 * p, gain: 0.035 * g, attack: 0.2, hold: 0.35, when: t, pan: o.pan });
    for (let i = 0; i < 6; i++) { const f = rand(150, 260) * p; this._tone(f, { dur: rand(0.06, 0.11), to: f * rand(1.5, 2.1), gain: rand(0.025, 0.05) * g, when: t + 0.1 + i * 0.15 + rand(0, 0.07), attack: 0.012, pan: o.pan + rand(-0.2, 0.2) }); }
    return true;
  },
  fountainStart(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.85, type: 'bandpass', freq: 520 * p, to: 2300 * p, q: 0.7, gain: 0.075 * g, attack: 0.09, hold: 0.25, when: t, pan: o.pan });
    this._noise({ dur: 0.6, type: 'highpass', freq: 1900, gain: 0.028 * g, attack: 0.06, when: t + 0.08, pan: o.pan });
    for (let i = 0; i < 4; i++) this._tone(rand(700, 1300) * p, { dur: 0.12, to: rand(1400, 2100) * p, gain: 0.016 * g, when: t + 0.12 + i * 0.13, attack: 0.006, echo: 0.3, pan: o.pan });
    this._fountainOn = true; this._ensureFountain();
    if (this._amb && this._amb.fountain && this._zone === 'orangery') { const tt = this._ctx.currentTime, po = this._amb.fountain.out.gain; this._hold(po, tt); po.setTargetAtTime(1, tt, 0.8); }
    return true;
  },
  swingCreak(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._tone(560 * p, { type: 'sawtooth', dur: 0.3, to: 660 * p, gain: 0.016 * g, attack: 0.09, hold: 0.13, lp: 1500, when: t, echo: 0.25, pan: o.pan });
    this._tone(470 * p, { type: 'triangle', dur: 0.33, to: 560 * p, gain: 0.018 * g, attack: 0.1, hold: 0.14, lp: 1400, when: t + 0.42, echo: 0.25, pan: o.pan });
    this._tone(86 * p, { type: 'sawtooth', dur: 0.62, to: 112 * p, gain: 0.03 * g, attack: 0.2, hold: 0.28, lp: 520, when: t, pan: o.pan });
    this._noise({ dur: 0.5, type: 'bandpass', freq: 500 * p, to: 800 * p, q: 2.6, gain: 0.022 * g, attack: 0.16, hold: 0.2, when: t + 0.06, pan: o.pan }); return true;
  },
  ghostWhisper(o) { const t = o.when, g = o.gain, p = o.pitch, n = 3 + ((Math.random() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const st = t + i * rand(0.22, 0.3), f = rand(650, 1150) * p;
      this._noise({ dur: rand(0.16, 0.3), type: 'bandpass', freq: f, to: f * rand(0.7, 1.2), q: 2.8, gain: 0.035 * g, attack: 0.035, when: st, pan: clamp(o.pan + rand(-0.3, 0.3), -1, 1), echo: 0.35 });
    }
    this._tone(180 * p, { dur: 1.1, to: 150 * p, gain: 0.02 * g, attack: 0.3, when: t, pan: o.pan, echo: 0.3 }); return true;
  },
  ghostAppear(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 1.9, type: 'bandpass', freq: 220 * p, to: 1400 * p, q: 1.4, gain: 0.05 * g, attack: 0.9, hold: 1.0, when: t, echo: 0.35, pan: o.pan });
    this._noise({ dur: 1.3, type: 'highpass', freq: 2800, gain: 0.016 * g, attack: 0.5, hold: 0.5, when: t + 0.3, pan: o.pan });
    this._tone(98 * p, { dur: 2.0, to: 146.8 * p, gain: 0.045 * g, attack: 0.6, hold: 0.9, when: t, echo: 0.3, pan: o.pan });
    this._tone(103.8 * p, { dur: 2.0, to: 155.6 * p, gain: 0.036 * g, attack: 0.7, hold: 0.9, when: t, echo: 0.3, pan: o.pan });
    this._tone(220 * p, { dur: 1.6, to: 293.7 * p, gain: 0.02 * g, attack: 0.6, hold: 0.6, when: t + 0.2, echo: 0.4, pan: o.pan });
    this._noise({ dur: 0.5, type: 'bandpass', freq: 900, to: 600, q: 3.2, gain: 0.022 * g, attack: 0.06, when: t + 0.9, pan: o.pan, echo: 0.3 }); return true;
  },
  ghostVanish(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 1.35, type: 'bandpass', freq: 1300 * p, to: 180 * p, q: 1.3, gain: 0.05 * g, attack: 0.06, hold: 0.25, when: t, echo: 0.35, pan: o.pan });
    this._tone(170 * p, { dur: 1.3, to: 72 * p, gain: 0.04 * g, attack: 0.1, hold: 0.25, when: t, echo: 0.3, pan: o.pan });
    this._tone(176.5 * p, { dur: 1.25, to: 74 * p, gain: 0.03 * g, attack: 0.1, hold: 0.2, when: t, echo: 0.3, pan: o.pan });
    this._noise({ dur: 0.9, type: 'highpass', freq: 2600, gain: 0.014 * g, attack: 0.05, when: t + 0.1, pan: o.pan }); return true;
  },
  notePickup(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._noise({ dur: 0.22, type: 'bandpass', freq: 1900 * p, to: 900 * p, q: 0.9, gain: 0.035 * g, attack: 0.03, when: t, pan: o.pan });
    this._tone(587.33 * p, { dur: 0.7, gain: 0.045 * g, when: t + 0.1, attack: 0.008, echo: 0.35, pan: o.pan });
    this._tone(880 * p, { dur: 0.85, gain: 0.036 * g, when: t + 0.22, attack: 0.008, echo: 0.35, pan: o.pan });
    this._tone(1318.51 * p, { dur: 0.5, gain: 0.012 * g, when: t + 0.24, attack: 0.008, echo: 0.3, pan: o.pan }); return true;
  },
  chime(o) { const t = o.when, g = o.gain, p = o.pitch;
    const notes = [880, 1108.73, 1318.51, 1760];
    for (let i = 0; i < notes.length; i++) {
      this._tone(notes[i] * p, { dur: 1.3 - i * 0.15, gain: (i === 0 ? 0.06 : i === 3 ? 0.02 : 0.042) * g, when: t + i * 0.085, attack: 0.006, echo: 0.35, pan: o.pan });
      this._tone(notes[i] * p * 2.01, { dur: 0.5, gain: 0.012 * g, when: t + i * 0.085, attack: 0.004, echo: 0.2, pan: o.pan });
    }
    return true;
  },
  deny(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._tone(196 * p, { type: 'triangle', dur: 0.15, gain: 0.065 * g, attack: 0.005, hold: 0.07, lp: 520, when: t, pan: o.pan });
    this._tone(164.81 * p, { type: 'triangle', dur: 0.22, gain: 0.06 * g, attack: 0.005, hold: 0.1, lp: 480, when: t + 0.16, to: 130.81 * p, pan: o.pan });
    this._noise({ dur: 0.08, type: 'lowpass', freq: 360, gain: 0.04 * g, when: t, pan: o.pan }); return true;
  },
  ending(o) { const c = this._ctx, t = o.when, g = o.gain;
    this._until.ending = c.currentTime + t + 11;
    // Три удара колокола (ре) и тёплый ре-мажор, который «становится рассветом».
    for (let i = 0; i < 3; i++) this._bell(146.83, { gain: (0.2 - i * 0.03) * g, when: t + i * 1.35, dur: 5.0, echo: 0.34, layer: 'music', few: true });
    const chord = [38, 45, 50, 54, 57, 62, 66];
    for (let i = 0; i < chord.length; i++) this._tone(midi(chord[i]), { type: i < 2 ? 'sine' : 'triangle', dur: 7.2, gain: (0.036 - i * 0.003) * g, when: t + 2.6, attack: 1.6, hold: 5.0, lp: 900, echo: 0.25, layer: 'music' });
    const sparks = [78, 81, 86];
    for (let i = 0; i < sparks.length; i++) this._tone(midi(sparks[i]), { type: 'sine', dur: 2.2, gain: 0.03 * g, when: t + 4.2 + i * 0.28, attack: 0.02, echo: 0.45, layer: 'music' });
    this._noise({ dur: 5.5, type: 'bandpass', freq: 600, to: 1400, q: 0.6, gain: 0.028 * g, attack: 2.0, hold: 3.0, when: t + 2.8, echo: 0.3, layer: 'music' }); return true;
  },
  unlock(o) { const t = o.when, g = o.gain, p = o.pitch;
    this._tone(1975 * p, { dur: 0.07, gain: 0.032 * g, to: 1680 * p, when: t, attack: 0.002, echo: 0.2, pan: o.pan });
    this._noise({ dur: 0.04, type: 'highpass', freq: 2600, gain: 0.024 * g, when: t, pan: o.pan });
    this._tone(110 * p, { type: 'sawtooth', dur: 0.3, to: 150 * p, gain: 0.03 * g, attack: 0.08, hold: 0.14, lp: 560, when: t + 0.1, pan: o.pan });
    this._noise({ dur: 0.22, type: 'bandpass', freq: 620 * p, to: 1100 * p, q: 2.2, gain: 0.03 * g, attack: 0.07, when: t + 0.1, pan: o.pan });
    this._tone(92 * p, { dur: 0.22, to: 52 * p, gain: 0.085 * g, attack: 0.004, when: t + 0.34, pan: o.pan });
    this._noise({ dur: 0.08, type: 'bandpass', freq: 420, q: 1.5, gain: 0.055 * g, when: t + 0.34, pan: o.pan });
    const notes = [440, 554.37, 659.25, 880];
    for (let i = 0; i < notes.length; i++) this._tone(notes[i] * p, { dur: 1.0 - i * 0.12, gain: (i === 0 ? 0.04 : 0.028) * g, when: t + 0.48 + i * 0.1, attack: 0.01, echo: 0.38, pan: o.pan }); return true;
  },
});

export default CastleAudio;
