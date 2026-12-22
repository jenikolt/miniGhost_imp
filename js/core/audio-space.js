// miniGhost · js/core/audio-space.js
// Акустика замка: процедурные импульсные отклики комнат для ConvolverNode и расчёт того,
// как звук из точки слышен слушателю — панорама, расстояние, приглушение ВЧ, стены и проёмы.
import { ROOMS, DOORS } from './config.js';

// rt: время затухания (с), pre: предзадержка, hf: срез ВЧ, damp: насколько быстрее гаснут ВЧ,
// er: плотность ранних отражений, size: размер (разброс отражений, с), wet: уровень возврата.
export const ACOUSTICS = {
  hall:        { rt: 2.3, pre: 0.018, hf: 5200, damp: 2.2, er: 10, size: 0.075, wet: 0.85 },
  library:     { rt: 0.75, pre: 0.006, hf: 2600, damp: 3.4, er: 8, size: 0.035, wet: 0.6 },
  dining:      { rt: 1.05, pre: 0.009, hf: 3200, damp: 3.0, er: 9, size: 0.045, wet: 0.65 },
  kitchen:     { rt: 0.95, pre: 0.006, hf: 5000, damp: 2.2, er: 11, size: 0.035, wet: 0.7 },
  chapel:      { rt: 4.6, pre: 0.032, hf: 4600, damp: 2.4, er: 12, size: 0.12, wet: 1.0 },
  orangery:    { rt: 1.5, pre: 0.012, hf: 9500, damp: 1.5, er: 10, size: 0.06, wet: 0.7 },
  cellar:      { rt: 1.35, pre: 0.003, hf: 3400, damp: 2.0, er: 16, size: 0.02, wet: 0.95 },
  observatory: { rt: 3.4, pre: 0.024, hf: 8500, damp: 1.5, er: 8, size: 0.09, wet: 0.95 },
};

export function makeImpulse(ctx, a) {
  const sr = ctx.sampleRate, n = Math.floor(sr * (a.rt * 1.1 + a.pre)), pre = Math.floor(sr * a.pre);
  const buf = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const kLow = Math.log(0.001) / (a.rt * sr), kHigh = kLow * a.damp;
    const cut = 1 - Math.exp(-2 * Math.PI * a.hf / sr), split = 1 - Math.exp(-2 * Math.PI * 900 / sr), hpk = 1 - Math.exp(-2 * Math.PI * 90 / sr);
    let lp = 0, low = 0, dc = 0, eL = 1, eH = 1;
    const mL = Math.exp(kLow), mH = Math.exp(kHigh), build = sr * a.size;
    for (let i = pre; i < n; i++) {
      // Диффузный хвост: низ и верх шума затухают с разной скоростью.
      lp += ((Math.random() * 2 - 1) - lp) * cut; low += (lp - low) * split; dc += (low - dc) * hpk;
      const t = i - pre, rise = t < build ? t / build : 1;
      d[i] = ((low - dc) * 1.9 * eL + (lp - low) * eH) * rise;
      eL *= mL; eH *= mH;
    }
    for (let k = 0; k < a.er; k++) {   // ранние отражения стен
      const i = pre + Math.floor(sr * a.size * Math.pow((k + 0.3 + Math.random() * 0.7) / a.er, 1.3));
      if (i < n) d[i] += (Math.random() < 0.5 ? -1 : 1) * 0.55 * Math.pow(0.86, k);
    }
    const f = Math.min(n, Math.floor(sr * 0.05));
    for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
  }
  return buf;
}

export function roomAt(x, z) {
  let best = null, bd = 0.6;            // толщина стены: точка в проёме относится к ближайшей комнате
  for (const id in ROOMS) {
    const b = ROOMS[id].bounds;
    if (!b) continue;
    const d = Math.max(b.minX - x, x - b.maxX, b.minZ - z, z - b.maxZ, 0);
    if (d < bd) { bd = d; best = id; if (d === 0) break; }
  }
  return best;
}

// Проёмы: из config плюс три прохода v2 (дверь башни массивная — глушит сильнее).
const EXTRA = [
  { id: 'hall-observatory', a: 'hall', b: 'observatory', axis: 'z', at: -3.3, center: 0, solid: 0.45 },
  { id: 'kitchen-cellar', a: 'kitchen', b: 'cellar', axis: 'x', at: 2.45, center: 4.62, solid: 0.9 },
  { id: 'dining-cellar', a: 'dining', b: 'cellar', axis: 'x', at: -2.45, center: 11.2, solid: 0.6 },
];
const KEY = (d) => [d.a, d.b].sort().join('|');
const known = new Set(DOORS.map(KEY));
const PORTALS = DOORS.concat(EXTRA.filter((e) => !known.has(KEY(e))))
  .map((d) => ({ a: d.a, b: d.b, x: d.axis === 'x' ? d.at : d.center, z: d.axis === 'x' ? d.center : d.at, solid: d.solid || 1 }));

const REF = 1.3, ROLL = 0.55, FAR = 17;
const out = { gain: 0, pan: 0, lp: 16000, dist: 0, open: true };

// lis: { x, y, z, yaw, room }. Результат переиспользуется — копируйте, если нужно хранить.
export function locate(lis, pos, room) {
  const px = pos[0], py = pos[1] || 0, pz = pos[2];
  const src = room || roomAt(px, pz);
  let tx = px, tz = pz, dist = Math.hypot(px - lis.x, (py - lis.y) * 0.6, pz - lis.z), g = 1, lp = 17000;
  out.open = true;
  if (src && lis.room && src !== lis.room) {
    // Звук идёт либо через общий проём (дальше путь, направление — на проём), либо сквозь стену.
    let best = null, bp = 1e9;
    for (const p of PORTALS) {
      if (!((p.a === src && p.b === lis.room) || (p.b === src && p.a === lis.room))) continue;
      const path = Math.hypot(p.x - lis.x, p.z - lis.z) + Math.hypot(px - p.x, pz - p.z);
      if (path < bp) { bp = path; best = p; }
    }
    if (best) {
      const bend = Math.max(0, bp - dist);     // чем сильнее огибание, тем глуше
      dist = bp; g = 0.72 * best.solid / (1 + bend * 0.25); lp = (5200 * best.solid) / (1 + bend * 0.5);
      const near = Math.hypot(best.x - lis.x, best.z - lis.z);
      const w = near < 0.8 ? near / 0.8 : 1;   // в самом проёме направление снова на источник
      tx = px + (best.x - px) * w; tz = pz + (best.z - pz) * w;
    } else { g = 0.2; lp = 520; }
    out.open = false;
  }
  const dx = tx - lis.x, dz = tz - lis.z, flat = Math.hypot(dx, dz) || 1e-3;
  const cos = Math.cos(lis.yaw), sin = Math.sin(lis.yaw);
  const right = (dx * cos - dz * sin) / flat, front = (-dx * sin - dz * cos) / flat;
  const att = 1 / (1 + ROLL * Math.max(0, dist - REF)), edge = Math.max(0, Math.min(1, (FAR - dist) / 5));
  out.gain = g * att * edge;
  out.pan = Math.max(-1, Math.min(1, right * 0.82 * Math.min(1, flat / 0.9)));
  out.lp = Math.max(260, Math.min(lp, 17000 * Math.exp(-dist / 11)) * (front < 0 ? 1 + front * 0.35 : 1));
  out.dist = dist;
  return out;
}
