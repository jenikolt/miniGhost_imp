// miniGhost · js/core/audio-music.js
// Музыка и голоса призраков. MusicPlayer — зацикленные темы с кроссфейдом между зонами,
// паузами тишины и приглушением под важные звуки. speak() — «речь» хранителя без слов:
// гармонический голос и дыхание через три форманты, слоги, интонация, своя высота у каждого.
import { MIN, clamp, rand } from './audio-synth.js';

const THEME_OF = { hall: 'gallery', library: 'gallery', dining: 'gallery', orangery: 'gallery', kitchen: 'cellar', cellar: 'cellar', chapel: 'chapel', observatory: 'chapel' };
const LEVEL = { gallery: 0.28, cellar: 0.29, chapel: 0.32, dawn: 0.42 };
const PLAY_FOR = 165, REST = [26, 48];     // тема звучит ~2 круга, затем замок молчит

export class MusicPlayer {
  constructor(ctx, bus, bank) {
    this.ctx = ctx; this.bank = bank;
    this.duckGain = ctx.createGain(); this.duckGain.gain.value = 1;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 15000; this.lp.Q.value = 0.3;
    this.lp.connect(this.duckGain); this.duckGain.connect(bus);
    this.cur = null; this.want = null; this.zone = 'hall'; this.override = null; this.overrideLeft = 0;
    this.pos = Object.create(null); this.used = [];
    this.playLeft = PLAY_FOR; this.restLeft = 0; this.enabled = true; this.closed = false;
  }
  get theme() { return this.cur ? this.cur.name : null; }
  get available() { return this.bank.has('mus_gallery') && !this.bank.failed.has('mus_gallery'); }
  setZone(zone) { this.zone = zone; this._sync(); }
  setOverride(name, seconds = Infinity) { this.override = LEVEL[name] ? name : null; this.overrideLeft = seconds; if (this.override) this.restLeft = 0; this._sync(); }
  setEnabled(on) { this.enabled = on; this._sync(); }
  _sync() {
    const next = this.closed || !this.enabled ? null : this.override || (this.restLeft > 0 ? null : THEME_OF[this.zone] || 'gallery');
    if (next === this.want && (next === null) === (this.cur === null)) return;
    this.want = next;
    if (this.cur && this.cur.name !== next) this._fadeOut(next === 'dawn' ? 1.4 : 2.6);
    if (!next || this.cur) return;
    this.bank.load('mus_' + next).then((e) => {
      if (e && !this.closed && this.want === next && !this.cur) this._start(next, e);
    });
  }
  _start(name, e) {
    const c = this.ctx, t = c.currentTime, src = c.createBufferSource(), g = c.createGain();
    src.buffer = e.buffer; src.loop = true; src.loopStart = e.loopStart; src.loopEnd = e.loopEnd;
    const len = e.loopEnd - e.loopStart, at = name === 'dawn' ? 0 : (this.pos[name] || 0) % len;
    g.gain.setValueAtTime(MIN, t); g.gain.linearRampToValueAtTime(LEVEL[name], t + (at > 1 ? 3.2 : 1.2));
    src.connect(g); g.connect(this.lp); src.start(t, e.loopStart + at);
    this.cur = { name, src, g, t0: t - at, len };
    this.used = this.used.filter((n) => n !== name).concat(name);
    while (this.used.length > 2) this.bank.drop('mus_' + this.used.shift());   // держим в памяти две темы
  }
  _fadeOut(sec) {
    const cur = this.cur, c = this.ctx, t = c.currentTime;
    this.cur = null;
    if (!cur) return;
    this.pos[cur.name] = (t - cur.t0) % cur.len;
    try { const p = cur.g.gain, v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); p.linearRampToValueAtTime(MIN, t + sec); } catch (e) {}
    cur.src.onended = () => { try { cur.src.disconnect(); cur.g.disconnect(); } catch (e) {} };
    try { cur.src.stop(t + sec + 0.05); } catch (e) {}
  }
  duck(level, seconds) {
    const p = this.duckGain.gain, t = this.ctx.currentTime;
    try { p.cancelScheduledValues(t); p.setTargetAtTime(level, t, 0.18); p.setTargetAtTime(1, t + seconds, 1.1); } catch (e) {}
  }
  tension(v) { try { this.lp.frequency.setTargetAtTime(15000 * Math.pow(0.11, v), this.ctx.currentTime, 0.9); } catch (e) {} }
  update(dt) {
    if (!this.enabled) return;
    if (this.override) { this.overrideLeft -= dt; if (this.overrideLeft <= 0) { this.override = null; this.playLeft = PLAY_FOR; this._sync(); } return; }
    if (this.restLeft > 0) { this.restLeft -= dt; if (this.restLeft <= 0) { this.playLeft = PLAY_FOR * rand(0.8, 1.2); this._sync(); } return; }
    if (this.cur) { this.playLeft -= dt; if (this.playLeft <= 0) { this.restLeft = rand(REST[0], REST[1]); this._sync(); } }
  }
  close() { this.closed = true; if (this.cur) { try { this.cur.src.stop(); this.cur.src.disconnect(); } catch (e) {} } this.cur = null; }
}

// f0 — высота (Гц), size — размер «тела» (сдвиг формант), rate — слогов в секунду, breath — доля дыхания.
const VOICES = {
  wanderer: { f0: 108, size: 0.95, rate: 3.0, breath: 0.34 }, scribe: { f0: 126, size: 1.0, rate: 4.4, breath: 0.42 },
  lady: { f0: 214, size: 1.14, rate: 3.4, breath: 0.26 }, cook: { f0: 88, size: 0.88, rate: 4.0, breath: 0.24 },
  organist: { f0: 97, size: 0.92, rate: 2.6, breath: 0.3 }, gardener: { f0: 142, size: 1.0, rate: 3.0, breath: 0.4 },
  dancer: { f0: 236, size: 1.16, rate: 3.8, breath: 0.5 }, child: { f0: 318, size: 1.34, rate: 4.8, breath: 0.24 },
  keykeeper: { f0: 78, size: 0.85, rate: 3.1, breath: 0.32 }, stargazer: { f0: 156, size: 1.04, rate: 2.7, breath: 0.36 },
};
const VOWELS = [[700, 1150, 2500], [480, 880, 2450], [340, 760, 2300], [520, 1750, 2500], [320, 2100, 2900], [420, 1300, 2300]];

export function voiceOf(id) {
  if (VOICES[id]) return VOICES[id];
  let h = 0; for (const ch of String(id || 'ghost')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { f0: 95 + (h % 140), size: 0.9 + ((h >> 8) % 40) / 100, rate: 3 + ((h >> 4) % 15) / 10, breath: 0.35 };
}

// Возвращает { src, end, out }: один голос на реплику, вся речь — автоматизация параметров.
export function speak(ctx, noise, wave, o, connect) {
  const v = voiceOf(o.voice), t0 = ctx.currentTime + 0.02 + (o.when || 0);
  const letters = clamp(Number(o.length) || 24, 1, 400), n = clamp(Math.round(letters / 5.5), 2, 15);
  const f0 = v.f0 * (o.pitch || 1), peak = 0.5 * o.gain;
  const osc = ctx.createOscillator(); osc.setPeriodicWave(wave);
  const br = ctx.createBufferSource(); br.buffer = noise; br.loop = true;
  const vg = ctx.createGain(); vg.gain.value = 1 - v.breath;
  const bg = ctx.createGain(); bg.gain.value = v.breath * 0.55;
  const env = ctx.createGain(); env.gain.setValueAtTime(MIN, t0);
  const kill = [osc, br, vg, bg, env], bands = [];
  osc.connect(vg); br.connect(bg);
  for (let i = 0; i < 3; i++) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = [5.5, 8, 9][i]; g.gain.value = [1, 0.62, 0.3][i];
    vg.connect(f); bg.connect(f); f.connect(g); g.connect(env); bands.push(f); kill.push(f, g);
  }
  const vib = ctx.createOscillator(), vd = ctx.createGain(); vib.frequency.value = 5.1; vd.gain.value = f0 * 0.018;
  vib.connect(vd); vd.connect(osc.frequency); kill.push(vib, vd);
  osc.frequency.setValueAtTime(f0, t0);
  let t = t0, last = -1;
  for (let i = 0; i < n; i++) {
    const p = i / Math.max(1, n - 1), word = i > 0 && Math.random() < 0.3;
    if (word) t += rand(0.07, 0.17);
    const d = rand(0.75, 1.3) / v.rate * (i === n - 1 ? 1.7 : 1);
    let k = (Math.random() * VOWELS.length) | 0; if (k === last) k = (k + 1) % VOWELS.length; last = k;
    const stress = Math.random() < 0.35 ? 1 : 0.7;
    // Интонация: плавный спад к концу фразы, ударения выше, последний слог опускается.
    const f = f0 * (1.1 - 0.17 * p) * (stress === 1 ? 1.09 : 1) * rand(0.97, 1.03);
    osc.frequency.setTargetAtTime(f, t, 0.035);
    if (i === n - 1) osc.frequency.setTargetAtTime(f * 0.8, t + d * 0.45, 0.12);
    for (let b = 0; b < 3; b++) bands[b].frequency.setTargetAtTime(VOWELS[k][b] * v.size, t, 0.03);
    env.gain.setTargetAtTime(peak * stress * (1 - 0.3 * p), t, 0.032);
    env.gain.setTargetAtTime(peak * 0.07, t + d * 0.62, 0.045);
    t += d;
  }
  env.gain.setTargetAtTime(MIN, t, 0.07);
  const end = t + 0.5;
  connect(env, kill);
  osc.start(t0); vib.start(t0); br.start(t0, Math.random()); osc.stop(end); vib.stop(end); br.stop(end);
  return { osc, env, kill, end };
}
