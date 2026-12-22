// miniGhost · js/entities/ghost-models-b.js
// Призраки, часть 2: Органист, Садовник, Танцующая тень, Маленький гость, Звездочёт.
// Формат результата строителей описан в ghost-models-a.js.
import { GhostSculpt, TAU, rgb, mul, smooth, spline, gauss } from './ghost-kit.js';
import { addMoustache, addBeard, addBrows, torsoW, skirtSway } from './ghost-models-a.js';

// Лист: выгнутая ромбовидная пластинка от точки (x,y,z) в направлении угла a (вокруг Y) с подъёмом up.
function addLeaf(S, x, y, z, a, len, up, o) {
  const dx = Math.sin(a), dz = Math.cos(a);
  S.grid(2, 4, (u, v, p) => {
    const w = (u - 0.5) * len * 0.62 * Math.sin(Math.pow(v, 0.75) * Math.PI); const f = v * len;
    p[0] = x + dx * f + dz * w; p[1] = y + up * f - 0.5 * v * v * len * 0.6 + Math.abs(u - 0.5) * len * 0.18; p[2] = z + dz * f - dx * w;
  }, o);
}
function addFlower(S, x, y, z, a, r, petal, core, o) {
  const nx = Math.sin(a), nz = Math.cos(a);
  S.star(x + nx * 0.012, y, z + nz * 0.012, r, { ...o, pts: 5, inner: 0.6, normal: [nx, 0.35, nz], color: petal, em: 0.45, alpha: 1.25 });
  S.ball(x + nx * 0.02, y + 0.004, z + nz * 0.02, r * 0.28, r * 0.28, r * 0.28, { ...o, color: core, em: 0.8, nu: 6, nv: 4, alpha: 1.25 });
}

// --- Органист ------------------------------------------------------------------------
export function buildOrganist(pal) {
  const S = new GhostSculpt(); S.humanoid({ waist: 1.05, neck: [0, 1.58, 0.01], sh: [0.17, 1.465, 0], eyes: [0, 0.137, 0.09], upper: 0.32, fore: 0.31 });
  const coat = rgb('#3d5488'), dark = rgb('#24345c'), lining = rgb('#8a9fd8'), shirt = rgb('#eef2fb'), skin = rgb('#cfd8e6'), hair = rgb('#e9eefa'), gold = rgb('#e6cf94');
  S.bone('keys', 'root', 0, 1.08, 0.5).bone('tailL', 'torso', -0.08, 1.05, -0.12).bone('tailR', 'torso', 0.08, 1.05, -0.12);
  for (let i = 0; i < 5; i++) S.bone('n' + i, 'root', 0, 1.5, 0);
  // Узкие брюки уходят в дымку, длинные фалды фрака — отдельные кости.
  for (const s of [-1, 1]) {
    S.tube([[s * 0.075, 1.06, 0, 0.095], [s * 0.08, 0.75, 0.005, 0.08], [s * 0.083, 0.42, 0.012, 0.062], [s * 0.088, 0.02, 0.0, 0.062]], { bone: 'root', color: dark, nu: 12, nv: 12, shade: (u, v) => 0.85 + 0.2 * Math.cos(u * TAU) });
    S.tube([[s * 0.09, 0.03, -0.03, 0.045], [s * 0.095, 0.02, 0.06, 0.045], [s * 0.1, 0.015, 0.15, 0.025]], { bone: 'root', color: mul(dark, 0.6), nu: 8, nv: 5, flat: 0.7 });
    S.grid(8, 14, (u, v, o) => {
      const w = (0.17 - 0.1 * v) * (v > 0.9 ? (1 - v) * 6 + 0.4 : 1); const a = s * (0.12 + u * 1.35 * (1 - v * 0.35)); const r = 0.17 + 0.2 * v + 0.018 * Math.sin(u * 9 + v * 3);
      o[0] = Math.sin(a) * r * (0.75 + w); o[1] = 1.1 - v * 0.86 - 0.05 * u * v; o[2] = -Math.cos(a) * r * 0.95 - 0.03 * v;
    }, { bone: 'tail' + (s < 0 ? 'L' : 'R'), color: coat, flip: s < 0, sway: (u, v) => 0.8 * v * v, shade: (u, v) => (u < 0.1 || v > 0.93 ? lining : mul(coat, 0.85 + 0.2 * Math.sin(u * 9 + v * 3))) });
  }
  S.lathe([[0.98, 0.135], [1.06, 0.145], [1.18, 0.138], [1.34, 0.172], [1.46, 0.17], [1.54, 0.1], [1.585, 0.05]], { bone: 'torso', color: coat, sz: 0.78, nu: 30, nv: 14, });
  // Манишка с лацканами — отдельный лист поверх корпуса.
  const tp = [[0.98, 0.135], [1.06, 0.145], [1.18, 0.138], [1.34, 0.172], [1.46, 0.17], [1.54, 0.1], [1.585, 0.05]];
  S.grid(8, 10, (u, v, o) => { const y = 1.03 + v * 0.52; const r = spline(tp, invY(tp, y))[1] + 0.007; const w = 0.02 + 0.075 * smooth(0, 0.75, v); const a = (u - 0.5) * 2; const x = Math.max(-r, Math.min(r, a * (w + 0.028))); o[0] = x; o[1] = y; o[2] = 0.78 * Math.sqrt(Math.max(0, r * r - x * x)) + (Math.abs(a) > 0.7 ? 0.006 : 0); }, { bone: 'torso', color: shirt, shade: (u) => (u < 0.2 || u > 0.8 ? lining : 0.92) });
  for (let i = 0; i < 3; i++) S.ball(0, 1.32 - i * 0.075, 0.136 - i * 0.008, 0.0095, 0.0095, 0.007, { bone: 'torso', color: gold, em: 0.5, nu: 6, nv: 4 });
  S.lathe([[1.55, 0.066, 0.004], [1.6, 0.064, 0.008], [1.625, 0.074, 0.01]], { bone: 'torso', color: shirt, nu: 16, nv: 3 });
  S.tube([[0, 1.56, 0.07, 0.022], [0.012, 1.5, 0.125, 0.04], [-0.01, 1.43, 0.145, 0.034], [0.005, 1.37, 0.14, 0.008]], { bone: 'torso', color: shirt, nu: 9, nv: 8, flat: 0.5, folds: { n: 4, amp: 0.14 } });
  // Худое лицо, впалые щёки, львиная грива назад.
  const hy = 1.7;
  S.head(0, hy, 0.015, { skin, w: 0.078, h: 0.128, d: 0.1, nose: 0.038, noseW: 0.0125, jaw: 0.42, chin: 0.018, cheek: 0.006, brow: 0.011, eyeX: 0.034, socket: 0.85 });
  S.tube([[-0.02, hy - 0.066, 0.104, 0.003], [0, hy - 0.064, 0.108, 0.0045], [0.02, hy - 0.066, 0.104, 0.003]], { bone: 'head', color: rgb('#5a6284'), nu: 5, nv: 3 });
  addBrows(S, hy + 0.049, 0.104, 0.034, 0.021, 0.0075, 0.009, hair);
  S.eyes({ color: rgb(pal.eye), x: 0.034, sx: 0.0135, sy: 0.0095, tilt: 0.1, glow: 0.09 });
  S.ball(0, hy + 0.045, -0.02, 0.092, 0.1, 0.1, { bone: 'head', color: hair, nu: 14, nv: 9, shade: (u, v) => 0.8 + 0.2 * Math.sin(u * TAU * 8) });
  for (let i = 0; i < 9; i++) {
    const t = i / 8 - 0.5; const a = t * 3.7; const x = Math.sin(a) * 0.078, y = hy + 0.02 + Math.cos(a) * 0.085; const L = 0.16 + 0.05 * Math.sin(i * 2.4);
    S.tube([[x * 0.8, y, 0.05 - Math.abs(t) * 0.05, 0.022], [x * 1.25, y + 0.035, -0.04, 0.036], [x * 1.5, y + 0.02 - 0.03 * Math.abs(t), -0.04 - L * 0.7, 0.03], [x * 1.75, y - 0.03, -0.05 - L, 0.004]], { bone: 'head', color: hair, nu: 6, nv: 8, flat: 0.7, sway: (u, v) => 0.35 * v, shade: (u, v) => 0.8 + 0.25 * Math.sin(u * TAU * 2) });
  }
  for (const s of [-1, 1]) {
    S.sleeve(s, { color: coat, radii: [0.076, 0.052, 0.05], end: 0.045, skin: shirt, sway: 0.1, cuff: lining }); const h = S.bind('ha' + (s < 0 ? 'L' : 'R'));
    S.lathe([[h[1] - 0.005, 0.045], [h[1] + 0.03, 0.036], [h[1] + 0.06, 0.036]].map((p) => [p[0], p[1], h[2], h[0]]), { bone: 'fa' + (s < 0 ? 'L' : 'R'), color: shirt, folds: { n: 6, amp: 0.14 }, nu: 18, nv: 3 });
    S.hand(s, { color: skin, pose: 'relaxed', len: 1.75, size: 0.98, rot: [-0.25, s * -1.35, 0] });
  }
  // Призрачный мануал: дуга светящихся клавиш под пальцами.
  for (let i = 0; i < 13; i++) {
    const a = (i - 6) * 0.125; const r = 0.56; const x = Math.sin(a) * r, z = Math.cos(a) * r - r;
    S.box(x, 0, z, 0.06, 0.016, 0.17, { at: 'keys', color: shirt, em: 0.32, rot: [0, a, 0] });
    if (i % 7 !== 2 && i % 7 !== 6 && i < 12) { const b = a + 0.0625; S.box(Math.sin(b) * (r - 0.03), 0.016, Math.cos(b) * (r - 0.03) - r, 0.03, 0.02, 0.1, { at: 'keys', color: rgb('#28335c'), rot: [0, b, 0] }); }
  }
  S.glow(0, 0.02, -0.02, 0.4, 0.14, rgb(pal.glow), { at: 'keys' });
  for (let i = 0; i < 5; i++) {
    const m = { at: 'n' + i, color: i % 2 ? gold : rgb(pal.glow), em: 0.95, alpha: 1.2 }; const two = i % 2 === 1;
    for (const x of two ? [-0.035, 0.045] : [0]) { S.ball(x, 0, 0, 0.024, 0.017, 0.013, { ...m, nu: 7, nv: 5, rot: [0, 0, 0.4] }); S.tube([[x + 0.02, 0.004, 0, 0.005], [x + 0.02, 0.105, 0, 0.005]], { ...m, nu: 4, nv: 1 }); }
    if (two) S.box(0.025, 0.105, 0, 0.09, 0.018, 0.01, m); else S.tube([[0.02, 0.105, 0, 0.008], [0.04, 0.08, 0, 0.01], [0.05, 0.05, 0, 0.003]], { ...m, nu: 5, nv: 4 });
    S.glow(0, 0.02, 0, 0.1, 0.22, rgb(pal.glow), { at: 'n' + i });
  }
  return {
    S, look: { glow: '#8fb6ff', spark: '#dbe8ff', hem: [0.0, 0.52], top: 1.9, radius: 0.36 },
    pose: { L: [-0.17, 1.2, 0.36], R: [0.17, 1.2, 0.36], oL: [-1.25, 0, 0], oR: [-1.25, 0, 0], lean: 0.03, head: 0.18, free: 'R' },
  };
}

// --- Садовник ------------------------------------------------------------------------
export function buildGardener(pal) {
  const S = new GhostSculpt(); S.humanoid({ neck: [0, 1.4, 0.05], sh: [0.205, 1.31, 0.01], eyes: [0, 0.122, 0.115], upper: 0.29, fore: 0.27 });
  const shirt = rgb('#5d8a66'), dark = rgb('#36553f'), apron = rgb('#b59a6c'), straw = rgb('#e8cd86'), skin = rgb('#d8bd98'), beard = rgb('#e4ead6'), vine = rgb('#6fae5c'), leaf = rgb('#8ed072'), petal = rgb('#f7b7d2'), tin = rgb('#9fb8ad');
  S.bone('hat', 'head', 0, 1.6, 0).bone('can', 'haR', ...S.bind('haR')).bone('sprout', 'haL', ...S.bind('haL'));
  for (let i = 0; i < 4; i++) S.bone('dr' + i, 'root', 0, 1, 0);
  const prof = [[0.0, 0.41, -0.03], [0.3, 0.355, -0.02], [0.65, 0.29, -0.01], [0.9, 0.245, 0.0], [1.1, 0.24, 0.0], [1.25, 0.215, 0.01], [1.35, 0.13, 0.03], [1.42, 0.06, 0.045]];
  S.lathe(prof, { ...torsoW(0.7, 1.05), color: shirt, folds: { n: 8, amp: 0.11, top: 1.05, shade: 0.5 }, ragged: 0.1, sway: skirtSway(0.9), nu: 36, nv: 16 });
  // Кожаный фартук с карманом и лямками.
  S.grid(12, 14, (u, v, o) => { const y = 1.26 - v * 0.98; const q = spline(prof, invY(prof, y)); const hw = v < 0.32 ? 0.55 + v * 0.7 : 0.95; const a = (u - 0.5) * 2 * hw; const r = q[1] + 0.028 + 0.03 * v; o[0] = Math.sin(a) * r; o[1] = y; o[2] = q[2] + Math.cos(a) * r; }, { ...torsoW(0.7, 1.05), color: apron, sway: (u, v) => 0.4 * v * v, shade: (u, v) => (u < 0.06 || u > 0.94 || v < 0.05 ? 0.6 : v > 0.46 && v < 0.5 && Math.abs(u - 0.5) < 0.3 ? 0.45 : 0.95 + 0.08 * Math.sin(u * 20 + v * 7)) });
  for (const s of [-1, 1]) S.tube([[s * 0.11, 1.25, 0.225, 0.014], [s * 0.125, 1.36, 0.12, 0.016], [s * 0.1, 1.38, -0.03, 0.016], [s * 0.05, 1.2, -0.215, 0.014]], { bone: 'torso', color: mul(apron, 0.6), nu: 5, nv: 9, flat: 0.5 });
  // Вьюнок обвивает фигуру от подола к плечу; листья и цветы.
  const vp = []; for (let i = 0; i <= 22; i++) { const t = i / 22; const y = 0.16 + t * 1.12; const q = spline(prof, invY(prof, y)); const a = 0.7 + t * TAU * 1.85; const r = q[1] * 1.08 + 0.03; vp.push([Math.sin(a) * r, y, q[2] + Math.cos(a) * r, 0.0135 - 0.004 * t]); }
  S.tube(vp, { ...torsoW(0.7, 1.05), color: vine, nu: 5, nv: 50, sway: (u, v) => 0.5 * (1 - v), em: 0.1 });
  for (let i = 1; i < 22; i++) { const p = vp[i]; const a = Math.atan2(p[0], p[2]); const o = { ...torsoW(0.7, 1.05), color: i % 3 ? leaf : vine, em: 0.12, alpha: 1.15, sway: 0.4 * (1 - i / 22) }; if (i % 4 === 2) addFlower(S, p[0], p[1], p[2], a, 0.066, petal, straw, { ...o, em: 0.35 }); else addLeaf(S, p[0], p[1], p[2], a + (i % 2 ? 0.8 : -0.8), 0.125, 0.55, o); }
  // Голова и борода лопатой.
  const hy = 1.505, hz = 0.055;
  S.tube([[0, 1.38, 0.03, 0.055], [0, 1.46, 0.05, 0.05]], { bone: 'torso', bone2: 'head', color: skin, nu: 8, nv: 2 });
  S.head(0, hy, hz, { skin, w: 0.097, h: 0.122, nose: 0.034, noseW: 0.019, jaw: 0.2, cheek: 0.012, eyeY: 0.017, socket: 0.6, blush: rgb('#d88a64') });
  addMoustache(S, 0, hy - 0.04, hz + 0.122, 0.07, 0.017, 0.02, beard); addBeard(S, hy - 0.085, hz + 0.07, 0.25, 0.1, beard, { out: 0.05 }); addBrows(S, hy + 0.05, hz + 0.106, 0.04, 0.022, 0.009, 0.004, beard);
  for (const s of [-1, 1]) S.ball(s * 0.092, hy - 0.03, hz - 0.01, 0.026, 0.055, 0.045, { bone: 'head', color: beard, nu: 7, nv: 5 });
  S.ball(0, hy - 0.012, hz - 0.045, 0.1, 0.115, 0.08, { bone: 'head', color: beard, nu: 14, nv: 9, shade: (u, v) => 0.75 + 0.25 * Math.sin(u * TAU * 9) });
  S.eyes({ color: rgb(pal.eye), x: 0.038, sx: 0.0145, sy: 0.0115, tilt: 0.28 });
  // Соломенная шляпа: огромные волнистые поля, плетение кольцами, лента и цветок.
  const weave = (u, v) => 0.8 + 0.2 * Math.sin(v * 44) * Math.cos(u * TAU * 16);
  S.lathe([[1.535, 0.4, 0.0], [1.578, 0.32, 0.0], [1.605, 0.22, 0.0], [1.615, 0.122, 0]], { bone: 'hat', color: straw, folds: { n: 3, amp: 0.04, top: 1.7 }, ragged: 0.05, phase: 1.2, nu: 36, nv: 7, shade: weave, sway: (u, v) => 0.12 * (1 - v) });
  S.lathe([[1.605, 0.126], [1.66, 0.122], [1.72, 0.108], [1.755, 0.07], [1.765, 0.003]], { bone: 'hat', color: straw, nu: 18, nv: 7, shade: weave });
  S.ring(0, 1.628, 0, 0.127, 0.015, { bone: 'hat', color: dark, rot: [Math.PI / 2, 0, 0], nv: 22 });
  addFlower(S, 0.085, 1.65, 0.1, 0.7, 0.062, petal, straw, { bone: 'hat' }); addLeaf(S, 0.1, 1.64, 0.085, 1.6, 0.1, 0.5, { bone: 'hat', color: leaf }); addLeaf(S, 0.07, 1.64, 0.11, 0.1, 0.09, 0.5, { bone: 'hat', color: leaf });
  for (const s of [-1, 1]) S.sleeve(s, { color: shirt, radii: [0.09, 0.078, 0.07], end: 0.09, skin, folds: { n: 5, amp: 0.07 }, cuff: mul(shirt, 0.65), sway: 0.3 });
  S.hand(1, { color: skin, pose: 'fist', rot: [-Math.PI / 2, 0, 0], size: 1.1 }); S.hand(-1, { color: skin, pose: 'fist', rot: [-Math.PI / 2, 0, 0], size: 1.1 });
  // Лейка с длинным носиком.
  const T = { at: 'can', color: tin };
  S.lathe([[-0.27, 0.092], [-0.25, 0.1], [-0.12, 0.088], [-0.1, 0.082], [-0.098, 0.03]].map((p) => [p[0], p[1], 0.09, -0.02]), { ...T, nu: 18, nv: 7 });
  S.lathe([[-0.27, 0.002], [-0.268, 0.092]].map((p) => [p[0], p[1], 0.09, -0.02]), { ...T, nu: 14, nv: 1 });
  S.tube([[-0.02, -0.12, 0.04, 0.009], [-0.02, -0.03, 0.02, 0.0095], [-0.02, 0.005, 0.08, 0.0095], [-0.02, -0.03, 0.15, 0.0095], [-0.02, -0.12, 0.15, 0.009]], { ...T, nu: 6, nv: 12 });
  S.tube([[-0.02, -0.22, 0.17, 0.026], [-0.02, -0.17, 0.26, 0.018], [-0.02, -0.04, 0.36, 0.014], [-0.02, -0.02, 0.385, 0.014]], { ...T, nu: 8, nv: 8 });
  S.tube([[-0.02, -0.03, 0.375, 0.014], [-0.02, -0.012, 0.41, 0.042]], { ...T, nu: 10, nv: 2, cap: false }); S.ball(-0.02, -0.012, 0.41, 0.04, 0.014, 0.04, { ...T, rot: [1.1, 0, 0], em: 0.25, nu: 10, nv: 5 });
  // Росток полуночной розы и капли света.
  S.tube([[0.02, -0.07, 0.07, 0.007], [0.025, 0.08, 0.075, 0.0075], [0.01, 0.2, 0.08, 0.007]], { at: 'sprout', color: vine, nu: 5, nv: 6 });
  addLeaf(S, 0.02, 0.09, 0.075, 1.2, 0.08, 0.7, { at: 'sprout', color: leaf }); addLeaf(S, 0.02, 0.12, 0.075, -1.4, 0.075, 0.7, { at: 'sprout', color: leaf });
  for (let k = 0; k < 3; k++) S.lathe([[0.18, 0.006], [0.2 + k * 0.004, 0.034 - k * 0.006], [0.24 + k * 0.006, 0.05 - k * 0.014], [0.268 + k * 0.008, 0.042 - k * 0.012]].map((p) => [p[0], p[1], 0.08, 0.008]), { at: 'sprout', color: mul(petal, 1 - k * 0.12), em: 0.45, folds: { n: 5, amp: -0.16, top: 0.1, pow: 0.1 }, phase: k * 2, nu: 15, nv: 5, alpha: 1.2 });
  S.glow(0.008, 0.24, 0.08, 0.22, 0.4, petal, { at: 'sprout' });
  for (let i = 0; i < 4; i++) { S.ball(0, 0, 0, 0.0115, 0.018, 0.0115, { at: 'dr' + i, color: rgb('#d8ffe0'), em: 1, nu: 6, nv: 5 }); S.glow(0, 0, 0, 0.06, 0.4, rgb(pal.glow), { at: 'dr' + i }); }
  return {
    S, look: { glow: '#a5ea98', spark: '#eaffc0', hem: [0.0, 0.42], top: 1.78, radius: 0.44 },
    pose: { L: [-0.29, 1.14, 0.24], R: [0.32, 1.1, 0.31], oL: [0, 0.2, 0.12], oR: [0, 0, 0], lean: 0.05, head: 0.08, free: 'L' },
  };
}
// Параметр профиля для высоты y (профиль монотонный по Y).
function invY(prof, y) { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (spline(prof, m)[0] < y) a = m; else b = m; } return (a + b) / 2; }

// --- Танцующая тень ------------------------------------------------------------------
export function buildDancer(pal) {
  const S = new GhostSculpt(); S.humanoid({ waist: 1.02, neck: [0, 1.43, 0], sh: [0.142, 1.36, 0], eyes: [0, 0.147, 0.09], upper: 0.27, fore: 0.26 });
  const bod = rgb('#a8527c'), dark = rgb('#6b3355'), tulle = rgb('#ffc9de'), skin = rgb('#f0d6da'), hair = rgb('#4b2b42'), mask = rgb('#fff6ee'), gold = rgb('#f3cf8e'), satin = rgb('#ff9dc0');
  S.bone('tutu', 'root', 0, 0.98, 0).bone('thR', 'root', 0.075, 0.94, 0).bone('shR', 'thR', 0.075, 0.53, 0).bone('ftR', 'shR', 0.075, 0.13, 0).bone('rib', 'root', 0, 1.02, 0);
  // Опорная нога на пуанте и рабочая — с суставами.
  const leg = (x, b1, b2, b3) => {
    S.tube([[x, 0.98, 0, 0.082], [x, 0.76, 0.008, 0.066], [x, 0.54, 0.004, 0.045]], { bone: b1, color: mask, nu: 10, nv: 6 }); S.ball(x, 0.53, 0.006, 0.042, 0.046, 0.042, { bone: b2, color: mask, nu: 9, nv: 6 });
    S.tube([[x, 0.53, 0.004, 0.045], [x, 0.4, -0.014, 0.05], [x, 0.22, -0.006, 0.03], [x, 0.12, 0, 0.026]], { bone: b2, color: mask, nu: 10, nv: 8 });
    S.tube([[x, 0.15, -0.012, 0.028], [x, 0.09, 0.006, 0.033], [x, 0.03, 0.012, 0.024], [x, -0.015, 0.012, 0.016]], { bone: b3, color: satin, nu: 9, nv: 7, alpha: 1.3 });
    for (let i = 0; i < 2; i++) S.ring(x, 0.17 + i * 0.05, -0.004, 0.033 + i * 0.004, 0.006, { bone: b2, color: satin, rot: [Math.PI / 2, i ? 0.35 : -0.35, 0], nv: 12, nu: 4 });
  };
  leg(-0.06, 'root', 'root', 'root'); leg(0.075, 'thR', 'shR', 'ftR');
  // Пачка: четыре гофрированных слоя тюля, верхний расшит.
  for (let k = 0; k < 4; k++) {
    const R = 0.5 - k * 0.035, y = 0.965 - k * 0.032;
    S.lathe([[y - 0.028 - k * 0.03, R], [y - 0.004 - k * 0.018, R * 0.72], [y + 0.012 - k * 0.006, R * 0.42], [y + 0.03, 0.115]], { bone: 'tutu', color: k === 0 ? tulle : mul(tulle, 0.78 - k * 0.1), folds: { n: 15, amp: 0.035, top: y + 0.05, shade: 0.35 }, ragged: 0.05, phase: k * 1.3, nu: 50, nv: 4, sway: (u, v) => 0.45 * (1 - v), alpha: 0.95, shade: (u, v) => (k === 0 && v < 0.14 ? mask : 1) });
  }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; S.star(Math.sin(a) * 0.34, 0.978, Math.cos(a) * 0.34, 0.026, { bone: 'tutu', normal: [0, 1, 0], color: gold, em: 0.7, sway: 0.2 }); }
  S.lathe([[0.95, 0.128], [1.03, 0.1], [1.12, 0.103], [1.24, 0.128, 0.01], [1.3, 0.128, 0.01], [1.335, 0.112, 0.002]], { bone: 'torso', color: bod, sz: 0.8, nu: 24, nv: 11, shade: (u, v) => (v > 0.93 ? tulle : 0.85 + 0.2 * Math.cos(u * TAU * 6)) });
  for (const s of [-1, 0, 1]) S.tube([[s * 0.022, 0.99, 0.09, 0.004], [s * 0.03, 1.12, 0.086, 0.004], [s * 0.062, 1.24, 0.1, 0.0045], [s * 0.07, 1.32, 0.092, 0.004]], { bone: 'torso', color: gold, em: 0.45, nu: 4, nv: 6 });
  S.lathe([[1.3, 0.122, 0.0], [1.365, 0.118, -0.004], [1.405, 0.062, -0.002], [1.45, 0.034, 0], [1.54, 0.034, 0.008]], { bone: 'torso', bone2: 'head', weight: (p) => smooth(1.42, 1.52, p[1]), color: skin, sz: 0.78, nu: 18, nv: 9, alpha: 1.2 });
  for (const s of [-1, 1]) S.tube([[s * 0.075, 1.32, 0.085, 0.009], [s * 0.1, 1.395, 0.01, 0.01], [s * 0.07, 1.32, -0.085, 0.009]], { bone: 'torso', color: bod, nu: 5, nv: 6 });
  // Голова: гладкий пучок, диадема, фарфоровая полумаска с золотым кантом.
  const hy = 1.562;
  S.head(0, hy, 0.01, { skin, w: 0.077, h: 0.11, d: 0.092, nose: 0.018, noseW: 0.011, jaw: 0.5, chin: 0.01, brow: 0.003, cheek: 0.003, eyeX: 0.033, socket: 0.3 });
  S.ball(0, hy - 0.058, 0.094, 0.0155, 0.007, 0.007, { bone: 'head', color: rgb('#c04468'), nu: 8, nv: 5 });
  S.grid(20, 9, (u, v, o) => {
    const a = (u - 0.5) * 2.5; const y = (v - 0.5) * (0.066 + 0.022 * Math.abs(Math.sin(a))) + 0.022 + 0.022 * Math.abs(Math.sin(a)); const c = Math.sqrt(Math.max(0, 1 - (y / 0.11) ** 2));
    o[0] = Math.sin(a) * 0.084 * c; o[1] = hy + y; o[2] = 0.01 + Math.cos(a) * 0.102 * c + 0.02 * gauss(a, 0.16) * (1 - v);
  }, { bone: 'head', color: mask, alpha: 1.3, em: 0.12, shade: (u, v, p) => { const h = gauss(Math.abs(p[0]) - 0.033, 0.017) * gauss(p[1] - hy - 0.022, 0.013); return h > 0.42 ? mul(mask, 0.06) : u < 0.07 || u > 0.93 || v < 0.1 || v > 0.9 ? gold : mask; } });
  S.eyes({ color: rgb(pal.eye), x: 0.033, sx: 0.0125, sy: 0.0085, tilt: -0.3, glow: 0.075 });
  S.tube([[0.076, hy + 0.05, 0.05, 0.01], [0.115, hy + 0.13, 0.03, 0.022], [0.13, hy + 0.22, -0.01, 0.018], [0.11, hy + 0.27, -0.05, 0.003]], { bone: 'head', color: satin, nu: 7, nv: 8, flat: 0.3, sway: (u, v) => 0.3 * v });
  S.ball(0, hy + 0.028, -0.02, 0.084, 0.095, 0.09, { bone: 'head', color: hair, nu: 14, nv: 9 }); S.ball(0, hy + 0.13, -0.052, 0.046, 0.042, 0.046, { bone: 'head', color: hair, nu: 10, nv: 7 }); S.ring(0, hy + 0.105, -0.045, 0.042, 0.011, { bone: 'head', color: satin, rot: [1.35, 0, 0], nv: 14 });
  for (const s of [-1, 1]) { S.sleeve(s, { color: skin, radii: [0.04, 0.032, 0.021], end: 0.0, arm: false, sway: 0, alpha: 1.2, shade: () => 1, nu: 9 }); S.lathe([[1.27, 0.075], [1.32, 0.062], [1.375, 0.03]].map((p) => [p[0], p[1], 0, s * 0.142]), { bone: 'ua' + (s < 0 ? 'L' : 'R'), color: tulle, folds: { n: 7, amp: 0.13, shade: 0.4 }, nu: 18, nv: 4, sway: 0.15 }); S.hand(s, { color: skin, pose: 'relaxed', len: 1.15, size: 0.86 }); }
  // Две длинные ленты от запястий и бант сзади.
  for (const s of [-1, 1]) {
    const h = S.bind('ha' + (s < 0 ? 'L' : 'R'));
    S.grid(2, 18, (u, v, o) => { o[0] = h[0] + s * (0.05 * Math.sin(v * 9) + 0.03); o[1] = h[1] + 0.02 - v * 0.72; o[2] = h[2] + (u - 0.5) * 0.05 + 0.05 * Math.cos(v * 7) - 0.05; }, { bone: 'ha' + (s < 0 ? 'L' : 'R'), bone2: 'rib', weight: (p, u, v) => 0.75 * smooth(0.1, 0.9, v), color: satin, em: 0.15, sway: (u, v) => 1.1 * v, alpha: 1.1 });
    S.ring(s * 0.075, 1.04, -0.12, 0.06, 0.016, { bone: 'torso', color: satin, sy: 0.6, rot: [0, 0, s * 0.35], nv: 14 });
    S.grid(3, 12, (u, v, o) => { o[0] = s * (0.02 + 0.1 * v) + (u - 0.5) * 0.06; o[1] = 1.03 - v * 0.62; o[2] = -0.12 - 0.5 * Math.min(1, v * 2.2) * 0.95 - 0.04 * Math.sin(v * 8); }, { bone: 'rib', color: satin, em: 0.1, sway: (u, v) => 0.8 * v });
  }
  return {
    S, look: { glow: '#ffa9ca', spark: '#ffe6ef', hem: [-0.05, 0.24], top: 1.8, radius: 0.4, wind: 1.1 },
    pose: { L: [-0.27, 1.72, 0.12], R: [0.3, 1.62, 0.1], oL: null, oR: null, lean: 0, head: -0.03, free: 'R' },
  };
}

// --- Маленький гость -----------------------------------------------------------------
export function buildChild(pal) {
  const S = new GhostSculpt(); S.humanoid({ waist: 0.75, neck: [0, 1.06, 0], sh: [0.2, 0.98, 0.02], eyes: [0, 0.2, 0.236], upper: 0.22, fore: 0.2 });
  const sheet = rgb('#c2d2dc'), shade = rgb('#8fb0c4'), dark = rgb('#0c1522'), gold = rgb('#ffd479'), patch = rgb('#d98f86'), shoe = rgb('#8a4f45'), toy = rgb('#d9b48c'), pink = rgb('#e79a9a');
  S.bone('crown', 'head', 0.03, 1.47, 0.0).bone('toy', 'haR', S.bind('haR')[0], S.bind('haR')[1] - 0.03, 0.04).bone('ftL', 'root', -0.1, 0.1, 0.02).bone('ftR', 'root', 0.1, 0.1, 0.02);
  // Простыня: большая голова, узкие плечи, крупные складки, волнистый край с каймой-стежком.
  S.lathe([[0.15, 0.4, -0.02], [0.28, 0.365, -0.015], [0.5, 0.305, -0.01], [0.78, 0.255], [0.96, 0.226], [1.07, 0.213, 0.0], [1.2, 0.238, 0.0], [1.34, 0.232, -0.005], [1.45, 0.17, -0.012], [1.51, 0.08, -0.015], [1.525, 0.003, -0.015]],
    { bone: 'root', bone2: 'head', weight: (p) => smooth(0.72, 1.14, p[1]), color: sheet, folds: { n: 7, amp: 0.15, top: 1.12, shade: 0.5, pow: 0.9 }, ragged: 0.11, sway: skirtSway(0.8), nu: 48, nv: 26, alpha: 1.05, shade: (u, v, p) => (v > 0.035 && v < 0.065 ? shade : 1) });
  // Вырезанные глаза: тёмные овалы, в глубине — живые огоньки; рот-удивление, румянец.
  for (const s of [-1, 1]) { S.ball(s * 0.078, 1.262, 0.21, 0.05, 0.068, 0.024, { bone: 'head', color: dark, nu: 12, nv: 8, alpha: 1.3, rot: [-0.05, s * 0.36, s * -0.12] }); S.ball(s * 0.142, 1.18, 0.186, 0.034, 0.02, 0.012, { bone: 'head', color: pink, nu: 8, nv: 5, rot: [0, s * 0.68, 0], alpha: 0.8 }); }
  S.ball(0, 1.165, 0.228, 0.019, 0.024, 0.011, { bone: 'head', color: dark, nu: 9, nv: 6, alpha: 1.3 });
  S.eyes({ color: rgb(pal.eye), x: 0.074, sx: 0.0185, sy: 0.021, tilt: 0, glow: 0.1, glowA: 0.2 });
  S.grid(4, 4, (u, v, o) => { const a = 0.62 + u * 0.34; const y = 0.56 + v * 0.13; const r = 0.318 + (0.62 - y) * 0.22; o[0] = Math.sin(a) * r; o[1] = y; o[2] = Math.cos(a) * r; }, { bone: 'root', color: patch, shade: (u, v) => ((Math.round(u * 4) + Math.round(v * 4)) % 2 ? patch : mul(patch, 0.7)), sway: 0.25 });
  // Ручки под простынёй, башмачки, бумажная корона.
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'L' : 'R'; S.sleeve(s, { color: sheet, radii: [0.12, 0.092, 0.064], end: -0.02, arm: false, folds: { n: 4, amp: 0.08 }, sway: 0.2, alpha: 1.05 }); S.ball(0, -0.015, 0, 0.066, 0.058, 0.064, { bone: 'ha' + k, at: 'ha' + k, color: sheet, nu: 10, nv: 7 });
    S.ball(0, -0.055, 0.045, 0.055, 0.045, 0.092, { at: 'ft' + k, color: shoe, nu: 10, nv: 7, alpha: 1.5 }); S.tube([[s * 0.1, 0.07, 0.01, 0.036], [s * 0.1, 0.34, 0.0, 0.04]], { bone: 'ft' + k, color: shade, nu: 7, nv: 2, alpha: 1.4 }); S.ball(0, -0.012, 0.075, 0.02, 0.012, 0.014, { at: 'ft' + k, color: gold, em: 0.3, nu: 6, nv: 4, alpha: 1.4 });
  }
  S.grid(28, 3, (u, v, o) => { const th = u * TAU; const tip = Math.abs(((u * 7) % 1) - 0.5) * 2; const r = 0.112 + v * 0.026; o[0] = Math.sin(th) * r; o[1] = -0.015 + v * (0.055 + 0.075 * tip); o[2] = Math.cos(th) * r; }, { at: 'crown', wrap: true, color: gold, em: 0.3, alpha: 1.25, shade: (u, v) => (v < 0.2 ? 0.7 : 1) });
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; S.ball(Math.sin(a) * 0.14, 0.12, Math.cos(a) * 0.14, 0.014, 0.014, 0.014, { at: 'crown', color: i % 2 ? pink : rgb('#fff3c8'), em: 0.6, nu: 6, nv: 4 }); }
  // Тряпичный заяц: держится за лапу и болтается.
  const r = { at: 'toy', color: toy };
  S.ball(0.02, -0.17, 0.02, 0.052, 0.07, 0.045, { ...r, nu: 9, nv: 7 }); S.ball(0.025, -0.075, 0.025, 0.046, 0.045, 0.043, { ...r, nu: 9, nv: 7 });
  for (const s of [-1, 1]) {
    S.tube([[0.025 + s * 0.02, -0.045, 0.02, 0.014], [0.03 + s * 0.05, 0.04, 0.02, 0.022], [0.03 + s * 0.085, 0.09, 0.03 + s * 0.02, 0.018], [0.03 + s * 0.11, 0.065, 0.04, 0.005]], { ...r, nu: 7, nv: 7, flat: 0.5, sway: (u, v) => 0.3 * v });
    S.tube([[0.02 + s * 0.03, -0.22, 0.02, 0.022], [0.02 + s * 0.045, -0.31, 0.04, 0.02], [0.02 + s * 0.05, -0.335, 0.06, 0.018]], { ...r, nu: 7, nv: 5 }); S.ball(0.025 + s * 0.018, -0.07, 0.066, 0.007, 0.008, 0.005, { at: 'toy', color: dark, nu: 6, nv: 4, alpha: 1.3 });
    S.tube([[0.02 + s * 0.04, -0.13, 0.02, 0.015], [0.02 + s * 0.09, s > 0 ? -0.17 : -0.06, 0.03, 0.017]], { ...r, nu: 6, nv: 3 });
  }
  S.ball(0.025, -0.085, 0.069, 0.007, 0.005, 0.005, { at: 'toy', color: pink, nu: 6, nv: 4 }); S.ring(0.022, -0.115, 0.02, 0.036, 0.011, { at: 'toy', color: patch, rot: [Math.PI / 2, 0, 0], nv: 12 });
  return {
    S, look: { glow: '#a9dcf2', spark: '#fff2c2', hem: [-0.3, 0.12], top: 1.6, radius: 0.42, alpha: 0.95, wind: 1.15 },
    pose: { L: [-0.38, 0.92, 0.2], R: [0.33, 0.74, 0.17], oL: null, oR: [0, 0, 0], lean: 0.0, head: 0, free: 'L' },
  };
}

// --- Звездочёт -----------------------------------------------------------------------
export function buildStargazer(pal) {
  const S = new GhostSculpt(); S.humanoid({ neck: [0, 1.46, 0.03], sh: [0.195, 1.37, 0.01], eyes: [0, 0.125, 0.112], upper: 0.29, fore: 0.27 });
  const robe = rgb('#3f489a'), deep = rgb('#232a62'), trim = rgb('#d6cdff'), gold = rgb('#f5d488'), skin = rgb('#d5d2e2'), star = rgb('#fff6cf'), line = rgb('#9fb4ff');
  S.bone('hat', 'head', 0, 1.665, 0).bone('sph', 'root', -0.4, 1.4, 0.36).bone('rA', 'sph', -0.4, 1.4, 0.36).bone('rB', 'sph', -0.4, 1.4, 0.36).bone('rC', 'sph', -0.4, 1.4, 0.36).bone('comet', 'root', 0, 1.3, 0).bone('tip', 'hat', 0, 1.98, -0.05);
  S.lathe([[0.0, 0.34], [0.5, 0.26], [1.0, 0.19], [1.3, 0.18], [1.42, 0.1]], { ...torsoW(0.75, 1.1), color: deep, folds: { n: 8, amp: 0.06, top: 1.0, shade: 0.4 }, sway: skirtSway(0.9), nu: 24, nv: 10 });
  const mantle = S.lathe([[-0.02, 0.5, -0.07], [0.3, 0.43, -0.05], [0.7, 0.33, -0.03], [1.05, 0.262, -0.01], [1.28, 0.232, 0.0], [1.4, 0.15, 0.015], [1.47, 0.08, 0.025]],
    { ...torsoW(0.75, 1.1), color: robe, open: [0.42, 0.16], folds: { n: 8, amp: 0.11, top: 1.25, shade: 0.55 }, ragged: 0.07, sway: skirtSway(1.1), nu: 46, nv: 20, shade: (u, v) => (u < 0.035 || u > 0.965 || v < 0.05 ? gold : 1) });
  // Созвездия, вышитые на мантии: звёзды чуть над тканью.
  const a = [0, 0, 0], b = [0, 0, 0];
  for (let i = 0; i < 26; i++) {
    const u = (i * 0.7548777 + 0.09) % 1, v = 0.12 + 0.74 * ((i * 0.5698403 + 0.2) % 1); if (u < 0.06 || u > 0.94) continue; mantle(u, v, a); mantle(u + 0.01, v, b);
    const n = [b[2] - a[2], 0, -(b[0] - a[0])]; const l = Math.hypot(n[0], n[1], n[2]); const s = Math.sign(n[0] * a[0] + n[2] * (a[2] + 0.03)) || 1; for (let k = 0; k < 3; k++) n[k] *= s / l;
    S.star(a[0] + n[0] * 0.012, a[1], a[2] + n[2] * 0.012, i % 4 === 0 ? 0.042 : 0.024, { ...torsoW(0.75, 1.1), normal: n, color: i % 3 ? star : trim, em: 0.95, alpha: 1.2, sway: smooth(1.1, 0, a[1]), inner: 0.3 });
  }
  S.lathe([[1.35, 0.2, 0.0], [1.41, 0.175, -0.01], [1.455, 0.165, -0.02], [1.49, 0.18, -0.035]], { bone: 'torso', color: trim, open: [0.9, 1.15], sz: 0.9, nu: 24, nv: 5, shade: (u, v) => (v > 0.85 ? gold : mul(trim, 0.6)) });
  // Лицо, борода из созвездия поверх прозрачной пряди.
  const hy = 1.57, hz = 0.035;
  S.head(0, hy, hz, { skin, w: 0.09, h: 0.13, nose: 0.045, noseW: 0.016, jaw: 0.35, cheek: 0.008, socket: 0.75 });
  addBrows(S, hy + 0.052, hz + 0.106, 0.04, 0.028, 0.0105, 0.008, trim, { em: 0.15 }); addMoustache(S, 0, hy - 0.044, hz + 0.115, 0.1, 0.014, 0.075, trim, { em: 0.1 });
  addBeard(S, hy - 0.085, hz + 0.075, 0.52, 0.095, mul(trim, 0.6), { alpha: 0.95, out: 0.13 });
  const bz = (d) => hz + 0.1 + 0.125 * smooth(0.05, 0.3, -d);
  const bn = [[-0.05, -0.1, 0.075], [0.045, -0.13, 0.085], [-0.03, -0.2, 0.1], [0.055, -0.25, 0.1], [0.0, -0.31, 0.11], [-0.045, -0.38, 0.1], [0.03, -0.43, 0.1], [0.0, -0.54, 0.09]];
  const link = [[0, 2], [2, 1], [1, 3], [3, 4], [4, 2], [4, 5], [5, 6], [6, 7]]; const bw = (p) => 0.35 * smooth(hy - 0.1, hy - 0.55, p[1]);
  for (const [i, j] of link) S.tube([[bn[i][0], hy + bn[i][1], bz(bn[i][1]) + 0.032, 0.0035], [bn[j][0], hy + bn[j][1], bz(bn[j][1]) + 0.032, 0.0035]], { bone: 'head', color: line, em: 0.9, nu: 4, nv: 1, sway: (u, v, p) => bw(p) });
  bn.forEach((p, i) => { S.star(p[0], hy + p[1], bz(p[1]) + 0.036, i % 3 === 0 ? 0.026 : 0.019, { bone: 'head', color: star, em: 1, alpha: 1.3, sway: bw([0, hy + p[1]]) }); if (i % 2) S.glow(p[0], hy + p[1], bz(p[1]) + 0.04, 0.07, 0.35, star, { bone: 'head' }); });
  for (const s of [-1, 1]) S.tube([[s * 0.082, hy + 0.04, hz - 0.02, 0.024], [s * 0.105, hy - 0.06, hz - 0.03, 0.032], [s * 0.115, hy - 0.18, hz - 0.01, 0.026], [s * 0.12, hy - 0.28, hz + 0.02, 0.005]], { bone: 'head', color: trim, nu: 8, nv: 8, flat: 0.7, sway: (u, v) => 0.25 * v, shade: (u, v) => 0.7 + 0.2 * Math.sin(u * TAU * 3) });
  S.eyes({ color: rgb(pal.eye), x: 0.038, sx: 0.0145, sy: 0.0115, tilt: 0.12, glow: 0.095 });
  // Высокий надломленный колпак со звёздами и полумесяцем.
  S.lathe([[1.622, 0.19, 0.022], [1.64, 0.165, 0.02], [1.66, 0.128, 0.015]], { bone: 'hat', color: gold, folds: { n: 4, amp: 0.03, top: 1.8 }, nu: 28, nv: 4 });
  const hat = S.lathe([[1.65, 0.13, 0.015], [1.76, 0.108, 0.0], [1.88, 0.076, -0.022], [1.98, 0.056, -0.05], [2.06, 0.037, -0.095], [2.1, 0.018, -0.15], [2.09, 0.003, -0.19]], { bone: 'hat', bone2: 'tip', weight: (p) => smooth(1.9, 2.04, p[1]), color: robe, folds: { n: 5, amp: 0.05, top: 2.2, shade: 0.35 }, nu: 22, nv: 16 });
  for (let i = 0; i < 6; i++) { const u = 0.5 + [0, 0.17, -0.2, 0.08, -0.1, 0.27][i], v = [0.17, 0.32, 0.28, 0.5, 0.42, 0.2][i]; hat(u, v, a); const th = u * TAU + Math.PI; S.star(a[0] + Math.sin(th) * 0.008, a[1], a[2] + Math.cos(th) * 0.008, i ? 0.022 : 0.034, { bone: 'hat', normal: [Math.sin(th), 0.2, Math.cos(th)], color: i ? star : gold, em: 0.95, inner: 0.3 }); }
  S.star(0, 2.085, -0.2, 0.04, { bone: 'tip', color: star, em: 1, pts: 5, inner: 0.45 }); S.glow(0, 2.085, -0.195, 0.16, 0.5, star, { bone: 'tip' });
  for (const s of [-1, 1]) { S.sleeve(s, { color: robe, radii: [0.09, 0.08, 0.15], skin, folds: { n: 6, amp: 0.09 }, drop: 0.2, cuff: gold, end: 0.06, sway: 1.2 }); S.hand(s, { color: skin, pose: s < 0 ? 'open' : 'relaxed', len: 1.2, rot: s < 0 ? [0, 0, 0] : null }); }
  // Армиллярная сфера: ядро-звезда, три кольца с планетами, комета вокруг фигуры.
  const G = { color: gold, em: 0.4, alpha: 1.3 };
  S.ball(0, 0, 0, 0.034, 0.034, 0.034, { at: 'sph', color: star, em: 1, nu: 10, nv: 8 }); S.glow(0, 0, 0, 0.34, 0.45, rgb(pal.glow), { at: 'sph' }); S.glow(0, 0, 0, 0.11, 0.7, star, { at: 'sph' });
  S.ring(0, 0, 0, 0.165, 0.0065, { at: 'rA', ...G, nv: 32 }); S.ring(0, 0, 0, 0.135, 0.006, { at: 'rB', ...G, nv: 28, rot: [Math.PI / 2, 0, 0] }); S.ring(0, 0, 0, 0.1, 0.0055, { at: 'rC', ...G, nv: 24, rot: [0.6, 0.5, 0] });
  S.ball(0.165, 0, 0, 0.019, 0.019, 0.019, { at: 'rA', color: rgb('#ffb48a'), em: 0.8, nu: 8, nv: 6 }); S.ball(0, 0, 0.135, 0.015, 0.015, 0.015, { at: 'rB', color: rgb('#8fd6ff'), em: 0.85, nu: 8, nv: 6 }); S.ball(-0.1, 0, 0, 0.0125, 0.0125, 0.0125, { at: 'rC', color: trim, em: 0.9, nu: 8, nv: 6 });
  S.star(0, 0, 0, 0.034, { at: 'comet', color: star, em: 1, pts: 5, inner: 0.45 }); S.glow(0, 0, 0, 0.14, 0.55, star, { at: 'comet' });
  for (let i = 1; i < 7; i++) S.glow(-0.052 * i, -0.004 * i * i * 0.4, -0.004 * i * i, 0.075 - i * 0.008, 0.36 - i * 0.045, line, { at: 'comet' });
  return {
    S, look: { glow: '#94a4ff', spark: '#fff4c4', hem: [0.0, 0.45], top: 2.1, radius: 0.48 },
    pose: { L: [-0.36, 1.15, 0.33], R: [0.33, 1.0, 0.2], oL: [-Math.PI / 2, -Math.PI / 2 + 0.25, 0], oR: null, lean: 0.02, head: 0.0, free: 'R' },
  };
}
