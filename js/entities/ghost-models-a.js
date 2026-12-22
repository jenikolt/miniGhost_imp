// miniGhost · js/entities/ghost-models-a.js
// Призраки, часть 1: Странник (Мартин), Переписчик, Хозяйка, Повар, Ключник.
// Каждый строитель возвращает { S, look, pose }:
//   look — цвета свечения, границы растворения подола hem:[низ, верх], рост top, радиус тумана;
//   pose — покой: цели запястий L/R (модельные метры, корпус не наклонён), ориентация кистей oL/oR
//          (углы Эйлера в системе корпуса; null — продолжает предплечье), наклоны корпуса и головы.
import { GhostSculpt, TAU, rgb, mul, blend, smooth, addKey, addLantern } from './ghost-kit.js';

const torsoW = (a, b) => ({ bone: 'root', bone2: 'torso', weight: (p) => smooth(a, b, p[1]) });
const skirtSway = (top, k = 1) => (u, v, p) => k * smooth(top, 0, p[1]);

// Усы: две изогнутые пряди от центра к кончикам.
export function addMoustache(S, x, y, z, w, thick, droop, color, o = {}) {
  for (const s of [-1, 1]) {
    S.tube([[x + s * 0.004, y, z, thick * 0.7], [x + s * w * 0.4, y - 0.004, z - 0.002, thick], [x + s * w * 0.8, y - droop * 0.6, z - 0.016, thick * 0.7], [x + s * w, y - droop, z - 0.03, thick * 0.25]],
      Object.assign({ bone: 'head', color, nu: 6, nv: 7, alpha: 1.25, flat: 0.8 }, o));
  }
}

// Борода: сплющенная прядь от подбородка вниз со складками.
export function addBeard(S, y, z, len, w, color, o = {}) {
  S.tube([[0, y + 0.05, z - 0.045, w * 0.8], [0, y, z - 0.02, w], [0, y - len * 0.45, z + (o.out || 0.012), w * 0.86], [0, y - len, z + (o.out || 0) * 1.1, w * 0.1]],
    Object.assign({ bone: 'head', color, nu: 16, nv: 10, flat: 0.5, folds: { n: 7, amp: 0.13 }, sway: (u, v) => 0.35 * v * v, alpha: 1.2, shade: (u, v) => mul(color, 0.85 + 0.2 * Math.sin(u * TAU * 7 + 0.7)) }, o));
}

function addBrows(S, y, z, x, w, thick, tilt, color, o = {}) {
  for (const s of [-1, 1]) S.tube([[s * (x - w), y + tilt, z, thick * 0.6], [s * x, y + 0.004, z, thick], [s * (x + w), y - tilt * 0.6, z - 0.018, thick * 0.4]], Object.assign({ bone: 'head', color, nu: 5, nv: 4, alpha: 1.2 }, o));
}

// --- Полуночный странник · Мартин ----------------------------------------------------
export function buildWanderer(pal) {
  const S = new GhostSculpt(); S.humanoid({ neck: [0, 1.45, 0.02], sh: [0.19, 1.35, 0.01], eyes: [0, 0.157, 0.096] });
  const cloak = rgb('#5c8089'), deep = rgb('#2d444d'), leather = rgb('#7a5a40'), hat = rgb('#4b5f63'), scarf = rgb('#8f5f58'), skin = rgb('#e2c3a4'), white = rgb('#e6e6dc');
  S.bone('hat', 'head', 0, 1.655, -0.03).bone('collar', 'torso', 0, 1.44, 0).bone('staff', 'haL', ...S.bind('haL')).bone('lamp', 'haR', S.bind('haR')[0] - 0.02, S.bind('haR')[1] - 0.05, 0.07);
  // Камзол и распахнутый плащ с тяжёлыми складками.
  S.lathe([[0.0, 0.3], [0.35, 0.27], [0.75, 0.205], [0.98, 0.175], [1.2, 0.185], [1.36, 0.14], [1.47, 0.055]], { ...torsoW(0.8, 1.1), color: deep, sz: 0.85, folds: { n: 9, amp: 0.07, top: 0.95, shade: 0.4 }, sway: skirtSway(0.9), nu: 30, nv: 14 });
  S.ring(0, 0.95, 0, 0.182, 0.018, { bone: 'torso', color: leather, rot: [Math.PI / 2, 0, 0], sy: 0.86, nv: 20 });
  S.box(0, 0.95, 0.168, 0.05, 0.045, 0.02, { bone: 'torso', color: rgb('#c9a765'), em: 0.15 });
  S.lathe([[-0.02, 0.47, -0.06], [0.3, 0.42, -0.05], [0.7, 0.33, -0.03], [1.05, 0.27, -0.01], [1.28, 0.235, 0], [1.4, 0.16, 0], [1.48, 0.075, 0.01]],
    { ...torsoW(0.7, 1.12), color: cloak, open: [0.62, 0.3], sz: 0.9, folds: { n: 9, amp: 0.13, top: 1.3, shade: 0.55 }, ragged: 0.1, sway: skirtSway(1.15), nu: 44, nv: 18 });
  S.lathe([[1.07, 0.315, -0.02], [1.16, 0.3, -0.01], [1.3, 0.25, 0], [1.41, 0.16, 0.01], [1.49, 0.085, 0.015]],
    { bone: 'torso', color: mul(cloak, 0.84), open: [0.5, 0.2], sz: 0.92, folds: { n: 8, amp: 0.09, shade: 0.45 }, ragged: 0.07, sway: (u, v) => 0.35 * (1 - v), nu: 40, nv: 8 });
  // Шарф закрывает подбородок; опускается, когда странник вспоминает себя.
  S.tube([[-0.1, 1.455, -0.05, 0.04], [-0.105, 1.475, 0.045, 0.05], [0, 1.465, 0.105, 0.052], [0.105, 1.475, 0.045, 0.05], [0.09, 1.465, -0.06, 0.045], [-0.02, 1.47, -0.1, 0.045], [-0.1, 1.455, -0.05, 0.04]], { bone: 'collar', color: scarf, nu: 8, nv: 18, shade: (u, v) => 0.85 + 0.25 * Math.sin(v * 40) });
  S.tube([[0.06, 1.44, 0.12, 0.03], [0.085, 1.3, 0.2, 0.042], [0.09, 1.12, 0.215, 0.05], [0.1, 0.97, 0.2, 0.04]], { bone: 'collar', color: scarf, nu: 7, nv: 8, flat: 0.3, sway: (u, v) => 0.6 * v });
  // Добрая голова под «вуалью» тени.
  const face = { veil: 1 };
  S.head(0, 1.585, 0.012, { skin, blush: rgb('#d98d6d'), nose: 0.034, noseW: 0.021, jaw: 0.22, ...face });
  S.ball(0, 1.585, -0.032, 0.106, 0.125, 0.098, { bone: 'head', color: mul(white, 0.8), nu: 14, nv: 9, ...face, veil: 0.6, shade: (u, v) => 0.7 + 0.3 * Math.sin(u * TAU * 9) });
  addMoustache(S, 0, 1.553, 0.13, 0.085, 0.017, 0.03, white, face); addBrows(S, 1.636, 0.112, 0.04, 0.022, 0.0085, 0.005, white, face);
  S.tube([[-0.024, 1.53, 0.108, 0.004], [0, 1.523, 0.114, 0.0055], [0.024, 1.53, 0.108, 0.004]], { bone: 'head', color: rgb('#7c3f35'), nu: 5, nv: 4, ...face });
  for (let i = 0; i < 5; i++) S.ball((i - 2) * 0.034, 1.672 - Math.abs(i - 2) * 0.007, 0.078 - Math.abs(i - 2) * 0.014, 0.026, 0.02, 0.028, { bone: 'head', color: white, nu: 6, nv: 4, ...face });
  S.eyes({ color: rgb(pal.eye), sx: 0.0155, sy: 0.0125, tilt: 0.3, glow: 0.085, glowA: 0.36 });
  // Дорожная шляпа с широкими мятыми полями и веточкой вереска.
  S.lathe([[1.632, 0.27, -0.015], [1.648, 0.225, -0.01], [1.658, 0.17, -0.01], [1.668, 0.112, -0.01]], { bone: 'hat', color: hat, folds: { n: 3, amp: 0.05, top: 1.68, shade: 0.2 }, ragged: 0.022, phase: 0.6, sz: 0.98, nu: 34, nv: 6, sway: (u, v) => 0.1 * (1 - v) });
  S.lathe([[1.655, 0.118, -0.01], [1.72, 0.11, -0.012], [1.8, 0.09, -0.02], [1.87, 0.055, -0.045], [1.905, 0.02, -0.075], [1.91, 0.002, -0.085]], { bone: 'hat', color: hat, folds: { n: 4, amp: 0.06, top: 1.95, shade: 0.25 }, nu: 20, nv: 9 });
  S.lathe([[1.662, 0.114, -0.01], [1.672, 0.07, -0.01], [1.676, 0.002, -0.01]], { bone: 'hat', color: mul(hat, 0.35), nu: 14, nv: 2 });
  S.ring(0, 1.675, -0.01, 0.116, 0.012, { bone: 'hat', color: scarf, rot: [Math.PI / 2, 0, 0], nv: 20 });
  for (let i = 0; i < 6; i++) S.ball(0.118 + 0.012 * Math.sin(i * 2), 1.69 + i * 0.022, 0.0 - i * 0.008, 0.012, 0.014, 0.012, { bone: 'hat', color: rgb('#c489d8'), em: 0.25, nu: 6, nv: 4 });
  // Скатка за спиной, рукава, кисти, посох с крюком, фонарь.
  S.tube([[-0.27, 1.27, -0.23, 0.07], [0, 1.29, -0.25, 0.078], [0.27, 1.27, -0.23, 0.07]], { bone: 'torso', color: leather, nu: 10, nv: 6, shade: (u, v) => (Math.abs(v - 0.25) < 0.09 || Math.abs(v - 0.75) < 0.09 ? 0.6 : 1) });
  for (const s of [-1, 1]) { S.sleeve(s, { color: cloak, radii: [0.082, 0.07, 0.092], skin, folds: { n: 5, amp: 0.08 }, drop: 0.05, cuff: mul(cloak, 0.6) }); S.hand(s, { color: skin, pose: 'fist', rot: [-Math.PI / 2, 0, 0], size: 1.08 }); }
  const wood = rgb('#7d5c3e');
  S.tube([[0.03, -0.98, 0.07, 0.016], [0.02, -0.5, 0.075, 0.018], [0.032, 0, 0.07, 0.0175], [0.02, 0.4, 0.072, 0.02], [0.03, 0.62, 0.07, 0.024], [0.0, 0.74, 0.07, 0.025], [-0.07, 0.775, 0.07, 0.021], [-0.11, 0.71, 0.07, 0.017], [-0.085, 0.645, 0.07, 0.01]], { bone: 'staff', at: 'staff', color: wood, nu: 7, nv: 20, shade: (u, v) => 0.85 + 0.2 * Math.sin(v * 60) });
  addLantern(S, 'lamp', { metal: rgb('#6f6a5c'), flame: '#ffc477', lamp: 1, s: 0.92 });
  return {
    S, look: { glow: '#8fdcd4', spark: '#c9fff2', hem: [0.0, 0.45], top: 1.92, radius: 0.46, wind: 1 },
    pose: { L: [-0.31, 1.07, 0.24], R: [0.3, 1.16, 0.33], oL: [0, 0, 0], oR: [0, 0, 0], lean: 0.06, head: 0.06, free: 'R' },
  };
}

// --- Переписчик ----------------------------------------------------------------------
export function buildScribe(pal) {
  const S = new GhostSculpt(); S.humanoid({ neck: [0, 1.36, 0.14], sh: [0.185, 1.28, 0.05], eyes: [0, 0.1, 0.157], upper: 0.28, fore: 0.27 });
  const robe = rgb('#3f7480'), dark = rgb('#254550'), trim = rgb(pal.trim), skin = rgb('#c3d6cb'), hair = rgb('#dfe9e2'), brass = rgb('#e2c27c'), paper = rgb('#efe6c8'), ink = rgb('#101a2c');
  S.bone('book', 'torso', -0.03, 1.06, 0.36).bone('quill', 'haR', ...S.bind('haR'));
  for (let i = 0; i < 4; i++) S.bone('pg' + i, 'root', 0, 1.2, 0);
  for (let i = 0; i < 3; i++) S.bone('ink' + i, 'root', 0, 1.2, 0);
  // Сгорбленная мантия: ось корпуса уходит вперёд, на спине — горб.
  const blot = (u, v, p) => { const b = Math.max(0, Math.sin(p[0] * 31 + 1) * Math.sin(p[1] * 23) * Math.sin(p[2] * 17 + 2)); return b > 0.45 && p[2] > 0 ? 0.3 : 1; };
  S.lathe([[0.0, 0.42, -0.06], [0.3, 0.35, -0.05], [0.65, 0.28, -0.03], [0.95, 0.24, -0.01], [1.15, 0.235, 0.0], [1.28, 0.2, 0.03], [1.38, 0.12, 0.08], [1.42, 0.06, 0.11]],
    { ...torsoW(0.7, 1.05), color: robe, folds: { n: 9, amp: 0.13, top: 1.2, shade: 0.55 }, ragged: 0.09, sway: skirtSway(0.95), shade: blot, nu: 42, nv: 20 });
  S.ball(0, 1.2, -0.085, 0.2, 0.2, 0.17, { bone: 'torso', color: mul(robe, 0.9), nu: 16, nv: 9 });
  // Длинный шарф-епитрахиль с золотой каймой.
  for (const s of [-1, 1]) S.grid(3, 12, (u, v, o) => { const y = 1.33 - v * 0.78; const zf = 0.225 + 0.02 * Math.sin(v * 3) + (v > 0.5 ? (v - 0.5) * 0.1 : -0.1 * (0.5 - v) * (0.5 - v)); o[0] = s * (0.075 + 0.03 * v) + (u - 0.5) * 0.085; o[1] = y; o[2] = zf; }, { ...torsoW(0.7, 1.05), color: trim, shade: (u, v) => (v > 0.9 ? brass : mul(trim, 0.55)), sway: (u, v) => 0.4 * v });
  S.lathe([[1.31, 0.135, 0.085], [1.36, 0.13, 0.1], [1.42, 0.085, 0.12]], { bone: 'torso', color: dark, folds: { n: 12, amp: 0.05, shade: 0.4 }, nu: 24, nv: 4 });
  // Голова: лысина, пышные бачки, длинный нос, круглые очки, козлиная бородка.
  const hy = 1.45, hz = 0.185;
  S.tube([[0, 1.34, 0.08, 0.055], [0, 1.42, 0.16, 0.048]], { bone: 'torso', bone2: 'head', color: skin, nu: 8, nv: 3 });
  S.head(0, hy, hz, { skin, w: 0.092, h: 0.128, nose: 0.052, noseW: 0.015, noseY: -0.018, jaw: 0.45, chin: 0.016, socket: 0.55, cheek: 0.004 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = 1.35 + i * 0.42; const x = s * Math.sin(a) * 0.092, z = hz + Math.cos(a) * 0.1; S.ball(x + s * 0.012, hy + 0.012 + 0.02 * Math.sin(i * 2), z, 0.036, 0.04, 0.036, { bone: 'head', color: hair, nu: 7, nv: 5 }); }
  addBrows(S, hy + 0.056, hz + 0.106, 0.04, 0.022, 0.0085, 0.008, hair); addMoustache(S, 0, hy - 0.043, hz + 0.108, 0.05, 0.0075, 0.03, hair);
  S.tube([[0, hy - 0.1, hz + 0.075, 0.026], [0, hy - 0.16, hz + 0.095, 0.02], [0, hy - 0.24, hz + 0.1, 0.004]], { bone: 'head', color: hair, nu: 8, nv: 6, flat: 0.7 });
  S.eyes({ color: rgb(pal.eye), x: 0.039, sx: 0.0145, sy: 0.0125, tilt: 0, glow: 0.075 });
  for (const s of [-1, 1]) {
    S.ring(s * 0.043, hy + 0.012, hz + 0.118, 0.034, 0.0055, { bone: 'head', color: brass, em: 0.35, nv: 16, alpha: 1.3 });
    S.tube([[s * 0.077, hy + 0.016, hz + 0.113, 0.004], [s * 0.094, hy + 0.018, hz + 0.02, 0.004]], { bone: 'head', color: brass, em: 0.3, nu: 4, nv: 2 });
  }
  S.tube([[-0.01, hy + 0.018, hz + 0.122, 0.0045], [0.01, hy + 0.018, hz + 0.122, 0.0045]], { bone: 'head', color: brass, em: 0.3, nu: 4, nv: 1 });
  S.lathe([[hy + 0.082, 0.082, hz - 0.012], [hy + 0.115, 0.066, hz - 0.016], [hy + 0.138, 0.03, hz - 0.018], [hy + 0.143, 0.002, hz - 0.018]], { bone: 'head', color: dark, nu: 16, nv: 5 });
  for (const s of [-1, 1]) S.sleeve(s, { color: robe, radii: [0.085, 0.075, 0.125], skin, folds: { n: 6, amp: 0.1 }, drop: 0.16, cuff: trim, end: 0.05 });
  S.hand(-1, { color: skin, pose: 'open', rot: [-Math.PI / 2, 0, 1.45], len: 1.1 }); S.hand(1, { color: skin, pose: 'pinch', len: 1.15 });
  // Книга: переплёт, два выгнутых блока страниц со строками.
  const page = (s) => (u, v, o) => { const x = s * u * 0.185; o[0] = x; o[1] = 0.018 + 0.03 * Math.sin(Math.min(1, u * 1.25) * Math.PI) * (1 - u * 0.4); o[2] = (v - 0.5) * 0.25; };
  for (const s of [-1, 1]) {
    S.box(s * 0.1, 0, 0, 0.2, 0.014, 0.28, { at: 'book', color: rgb('#7c3f3a'), rot: [0, 0, s * 0.06] });
    S.grid(6, 14, page(s), { at: 'book', color: paper, em: 0.22, alpha: 1.25, flip: s > 0, shade: (u, v) => (u > 0.15 && u < 0.88 && Math.round(v * 14) % 2 === 1 && v > 0.1 && v < 0.92 ? 0.35 : 1) });
  }
  S.glow(0, 0.06, 0, 0.26, 0.22, rgb('#ffe9b0'), { at: 'book' });
  // Перо: стержень и изогнутое опахало.
  S.tube([[-0.02, -0.15, 0.03, 0.003], [-0.005, -0.06, 0.03, 0.005], [0.05, 0.14, 0.0, 0.004]], { bone: 'quill', at: 'quill', color: paper, nu: 5, nv: 5, em: 0.2 });
  S.grid(4, 9, (u, v, o) => { const w = 0.034 * Math.sin(Math.pow(v, 0.7) * Math.PI) + 0.003; o[0] = 0.0 + v * 0.075 + (u - 0.5) * w * 1.6; o[1] = -0.02 + v * 0.27; o[2] = 0.024 - v * 0.05 + 0.012 * Math.abs(u - 0.5) + v * v * -0.03; }, { bone: 'quill', at: 'quill', color: rgb('#f4f1e4'), em: 0.3, alpha: 1.2 });
  for (let i = 0; i < 4; i++) S.grid(4, 5, (u, v, o) => { o[0] = (u - 0.5) * 0.13; o[1] = (v - 0.5) * 0.17; o[2] = 0.02 * Math.sin(u * 3 + i) + 0.018 * Math.cos(v * 4); }, { at: 'pg' + i, color: paper, em: 0.3, alpha: 1.15, sway: 0.15, shade: (u, v) => (Math.round(v * 5) % 2 && u > 0.1 && u < 0.9 ? 0.55 : 1) });
  for (let i = 0; i < 3; i++) S.ball(0, 0, 0, 0.016 + i * 0.005, 0.018 + i * 0.005, 0.016 + i * 0.005, { at: 'ink' + i, color: ink, nu: 8, nv: 6, alpha: 1.3 });
  return {
    S, look: { glow: '#7fe3d8', spark: '#d8fff0', hem: [0.0, 0.43], top: 1.66, radius: 0.42 },
    pose: { L: [-0.2, 1.05, 0.2], R: [0.13, 1.17, 0.33], oL: [0, 0.35, 0], oR: [-0.75, 0, -0.5], lean: 0.05, head: 0.24, free: 'R' },
  };
}

// --- Хозяйка Вереска -----------------------------------------------------------------
export function buildLady(pal) {
  const S = new GhostSculpt(); S.humanoid({ waist: 1.0, neck: [0, 1.46, 0], sh: [0.155, 1.375, 0], eyes: [0, 0.138, 0.084], upper: 0.27, fore: 0.26 });
  const silk = rgb('#8a5590'), deep = rgb('#5a3264'), trim = rgb('#e6bfdc'), skin = rgb('#ecd8da'), hair = rgb('#d9cfe2'), pearl = rgb('#fff3ea');
  S.bone('fan', 'haR', ...S.bind('haR')).bone('skirt', 'root', 0, 1.0, 0);
  // Кринолин: колокол, фестоны, верхняя распашная юбка и корсаж.
  const swag = (u) => 0.5 + 0.5 * Math.cos(u * TAU * 8);
  S.lathe([[0.0, 0.66, -0.05], [0.2, 0.62, -0.04], [0.5, 0.53, -0.02], [0.78, 0.38], [0.94, 0.21], [1.02, 0.128]], { bone: 'skirt', color: trim, folds: { n: 16, amp: 0.045, top: 1.0, shade: 0.4 }, sway: skirtSway(0.85, 0.8), ragged: 0.03, nu: 36, nv: 11, shade: (u, v, p) => { const band = p[1] % 0.2; return band < 0.045 ? 1.0 : 0.62; } });
  S.lathe([[0.1, 0.71, -0.06], [0.28, 0.66, -0.05], [0.52, 0.57, -0.03], [0.8, 0.41], [0.96, 0.225], [1.03, 0.132]], { bone: 'skirt', color: silk, open: [0.62, 0.12], folds: { n: 9, amp: 0.085, top: 1.0, shade: 0.55 }, ragged: 0.13, sway: skirtSway(0.95, 0.9), nu: 42, nv: 12, shade: (u, v) => (v < 0.07 || u < 0.02 || u > 0.98 ? trim : mul(silk, 0.92 + 0.12 * swag(u))) });
  S.lathe([[0.98, 0.128], [1.05, 0.112], [1.16, 0.125], [1.28, 0.15, 0.012], [1.35, 0.15, 0.012], [1.39, 0.13, 0.005]], { bone: 'torso', color: deep, sz: 0.8, nu: 26, nv: 12, });
  S.grid(4, 8, (u, v, o) => { const y = 1.0 + v * 0.355; const w = 0.022 + 0.052 * v; const r = (y < 1.16 ? 0.114 + 0.012 * gaussV(y) : 0.125 + 0.025 * smooth(1.16, 1.3, y)) + 0.008; const x = (u - 0.5) * 2 * w; o[0] = x; o[1] = y - 0.02 * (1 - v) * (1 - Math.abs(u - 0.5) * 2); o[2] = 0.8 * Math.sqrt(Math.max(0, r * r - x * x)) + 0.012 * v; }, { bone: 'torso', color: trim, shade: (u, v) => (u < 0.1 || u > 0.9 ? pearl : 0.7 + 0.25 * Math.cos(v * 22)) });
  for (let i = 0; i < 3; i++) S.ball(0, 1.08 + i * 0.085, 0.112 + i * 0.012, 0.012, 0.012, 0.007, { bone: 'torso', color: pearl, em: 0.5, nu: 6, nv: 4 });
  S.lathe([[1.345, 0.166, 0.01], [1.385, 0.17, 0.008], [1.41, 0.145, 0.004]], { bone: 'torso', color: trim, sz: 0.84, folds: { n: 13, amp: 0.05, top: 1.45, shade: 0.4 }, nu: 36, nv: 4 });
  S.lathe([[1.36, 0.142, 0.002], [1.41, 0.12, -0.002], [1.445, 0.058, -0.004], [1.5, 0.036, 0.0], [1.56, 0.038, 0.008]], { bone: 'torso', bone2: 'head', weight: (p) => smooth(1.44, 1.52, p[1]), color: skin, sz: 0.8, nu: 18, nv: 9, alpha: 1.2 });
  // Лицо и высокая причёска с локонами.
  const hy = 1.585;
  S.head(0, hy, 0.012, { skin, w: 0.079, h: 0.113, d: 0.094, nose: 0.02, noseW: 0.0115, jaw: 0.5, chin: 0.01, brow: 0.004, cheek: 0.004, eyeX: 0.034, socket: 0.5, blush: rgb('#e08aa5') });
  S.ball(0, hy - 0.058, 0.098, 0.0165, 0.0075, 0.007, { bone: 'head', color: rgb('#b04060'), nu: 8, nv: 5, alpha: 1.3 });
  addBrows(S, hy + 0.047, 0.095, 0.034, 0.016, 0.004, 0.005, rgb('#6a5474'));
  S.eyes({ color: rgb(pal.eye), x: 0.034, sx: 0.0145, sy: 0.0085, tilt: -0.16, glow: 0.06 });
  const curl = (u, v) => 0.8 + 0.25 * Math.sin(v * 26 + Math.sin(u * TAU * 2) * 2);
  S.lathe([[hy - 0.03, 0.078, -0.038], [hy + 0.03, 0.098, -0.03], [hy + 0.09, 0.11, -0.022], [hy + 0.17, 0.112, -0.03], [hy + 0.25, 0.096, -0.042], [hy + 0.31, 0.055, -0.05], [hy + 0.33, 0.004, -0.05]], { bone: 'head', color: hair, sz: 0.95, folds: { n: 9, amp: 0.05, top: 2.4, shade: 0.35 }, nu: 25, nv: 12, shade: curl });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) S.ring(s * 0.1, hy + 0.2 - i * 0.075, -0.035, 0.024, 0.019, { bone: 'head', color: hair, rot: [0, Math.PI / 2, 0], nu: 5, nv: 9 });
    S.tube([[s * 0.078, hy - 0.01, -0.05, 0.02], [s * 0.1, hy - 0.09, -0.045, 0.024], [s * 0.092, hy - 0.17, -0.02, 0.02], [s * 0.11, hy - 0.24, 0.0, 0.007]], { bone: 'head', color: hair, nu: 7, nv: 12, shade: (u, v) => 0.75 + 0.3 * Math.sin(v * 34), sway: (u, v) => 0.2 * v });
  }
  for (let i = -3; i <= 3; i++) S.star(i * 0.024, hy + 0.118 + 0.032 * Math.cos(i * 0.5), 0.082 - Math.abs(i) * 0.0045, i === 0 ? 0.028 : 0.017, { bone: 'head', color: pearl, em: 0.75, pts: 4 });
  S.tube([[0.05, hy + 0.27, -0.03, 0.012], [0.09, hy + 0.37, -0.05, 0.028], [0.15, hy + 0.42, -0.09, 0.024], [0.2, hy + 0.385, -0.12, 0.004]], { bone: 'head', color: trim, nu: 8, nv: 9, flat: 0.3, sway: (u, v) => 0.3 * v, em: 0.1 });
  // Жемчуг: колье в две нити, серьги.
  for (const [R, y0, dip, n] of [[0.062, 1.478, 0.014, 11], [0.1, 1.435, 0.075, 13]]) for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.7; S.ball(Math.sin(a) * R, y0 - dip * Math.cos(a), Math.cos(a) * R * 0.85 + 0.022, 0.0095, 0.0095, 0.0095, { bone: 'torso', color: pearl, em: 0.45, nu: 5, nv: 3, alpha: 1.3 }); }
  for (const s of [-1, 1]) S.ball(s * 0.078, hy - 0.055, 0.0, 0.0095, 0.014, 0.0095, { bone: 'head', color: pearl, em: 0.6, nu: 6, nv: 4 });
  for (const s of [-1, 1]) {
    S.sleeve(s, { color: silk, radii: [0.078, 0.046, 0.044], end: 0.13, skin, folds: { n: 5, amp: 0.08 }, sway: 0.2 });
    const e = S.bind('fa' + (s < 0 ? 'L' : 'R'));
    S.lathe([[e[1] - 0.17, 0.11, -0.03], [e[1] - 0.08, 0.085, -0.012], [e[1] - 0.02, 0.05]].map((p) => [p[0], p[1], p[2] || 0, e[0]]), { bone: 'fa' + (s < 0 ? 'L' : 'R'), color: trim, folds: { n: 9, amp: 0.14, shade: 0.45 }, ragged: 0.03, nu: 22, nv: 5, sway: 0.25 });
    S.hand(s, { color: skin, pose: s < 0 ? 'relaxed' : 'fist', len: 1.12, size: 0.9, rot: s < 0 ? null : [-0.9, 0, 0] });
  }
  // Веер: гофрированный полукруг с перламутровыми пластинами.
  S.grid(24, 4, (u, v, o) => { const a = (u - 0.5) * 2.5; const r = 0.05 + v * 0.215; o[0] = -0.02 + Math.sin(a) * r; o[1] = -0.05 + Math.cos(a) * r; o[2] = 0.07 + (Math.round(u * 24) % 2 ? 0.012 : -0.012) * v; }, { bone: 'fan', at: 'fan', color: trim, alpha: 1.2, em: 0.12, shade: (u, v) => (v > 0.9 ? pearl : v > 0.6 ? silk : Math.round(u * 24) % 2 ? 0.95 : 0.6) });
  return {
    S, look: { glow: '#e9a9dc', spark: '#ffe3f5', hem: [0.0, 0.36], top: 1.95, radius: 0.62, wind: 0.8 },
    pose: { L: [-0.36, 1.08, 0.2], R: [0.24, 1.3, 0.24], oL: null, oR: [0.1, -0.35, -0.12], lean: 0, head: 0.0, free: 'L' },
  };
}

// --- Старый повар --------------------------------------------------------------------
export function buildCook(pal) {
  const S = new GhostSculpt(); S.humanoid({ waist: 0.85, neck: [0, 1.38, 0.03], sh: [0.255, 1.28, 0.01], eyes: [0, 0.13, 0.118], upper: 0.28, fore: 0.26 });
  const coat = rgb('#cfc099'), apron = rgb('#f1e7cb'), under = rgb('#857650'), skin = rgb('#ecc9a5'), white = rgb('#fbf4e2'), red = rgb('#b9553f'), steel = rgb('#c9cbbd'), hair = rgb('#efe6d3');
  S.bone('hat', 'head', 0, 1.6, -0.01).bone('ladle', 'haR', ...S.bind('haR')).bone('belly', 'torso', 0, 0.98, 0.05);
  S.lathe([[0.0, 0.42], [0.3, 0.38], [0.6, 0.31, 0.02], [0.85, 0.28, 0.03]], { bone: 'root', color: under, folds: { n: 9, amp: 0.09, top: 0.85, shade: 0.5 }, ragged: 0.09, sway: skirtSway(0.8), nu: 40, nv: 12 });
  S.lathe([[0.62, 0.385, 0.03], [0.75, 0.38, 0.05], [0.92, 0.37, 0.065], [1.08, 0.33, 0.045], [1.22, 0.27, 0.01], [1.32, 0.18, 0.0], [1.39, 0.085, 0.02]], { bone: 'belly', bone2: 'torso', weight: (p) => smooth(1.0, 1.28, p[1]), color: coat, sz: 0.95, nu: 36, nv: 16, folds: { n: 7, amp: 0.02, top: 1.3, shade: 0.3 } });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) S.ball(s * 0.075, 1.25 - i * 0.075, 0.262 + i * 0.045 - i * i * 0.0045, 0.0155, 0.0155, 0.01, { bone: i > 1 ? 'belly' : 'torso', color: red, nu: 7, nv: 5 });
  // Фартук облегает живот, завязан тесьмой.
  S.grid(16, 14, (u, v, o) => { const a = (u - 0.5) * mixA(v); const y = 0.95 - v * 0.72; const r = (v < 0.3 ? 0.392 : 0.392 + (v - 0.3) * 0.03) + 0.008 * Math.sin(u * 26) * v; o[0] = Math.sin(a) * r; o[1] = y + 0.03 * Math.cos(u * 18) * (v > 0.9 ? 1 : 0); o[2] = 0.05 + Math.cos(a) * r * 0.97 - v * 0.02; }, { bone: 'belly', bone2: 'root', weight: (p) => smooth(0.8, 0.55, p[1]), color: apron, shade: (u, v, p) => (v < 0.06 ? red : stain(p) * (0.9 + 0.1 * Math.sin(u * 26))), sway: (u, v) => 0.5 * v * v });
  S.ring(0, 0.955, 0.055, 0.378, 0.014, { bone: 'belly', color: red, rot: [Math.PI / 2, 0, 0], sy: 0.95, nv: 26 });
  S.tube([[-0.11, 1.375, -0.02, 0.028], [-0.075, 1.36, 0.1, 0.034], [0, 1.335, 0.135, 0.036], [0.075, 1.36, 0.1, 0.034], [0.11, 1.375, -0.02, 0.028]], { bone: 'torso', color: red, nu: 7, nv: 10 });
  for (const s of [-1, 1]) S.tube([[0, 1.325, 0.16, 0.014], [s * 0.05, 1.27, 0.215, 0.026], [s * 0.075, 1.22, 0.255, 0.006]], { bone: 'torso', color: red, nu: 6, nv: 5, flat: 0.5 });
  // Круглая голова: нос картошкой, щёки, моржовые усы.
  const hy = 1.485, hz = 0.03;
  S.head(0, hy, hz, { skin, w: 0.118, h: 0.125, d: 0.12, nose: 0.018, noseW: 0.024, jaw: -0.05, cheek: 0.018, eyeX: 0.042, eyeY: 0.026, socket: 0.5, blush: rgb('#e0745a') });
  S.ball(0, hy - 0.004, hz + 0.137, 0.026, 0.024, 0.022, { bone: 'head', color: rgb('#e59a7c'), nu: 9, nv: 7, alpha: 1.25 });
  S.ball(0, hy - 0.1, hz + 0.04, 0.09, 0.045, 0.075, { bone: 'head', color: skin, nu: 12, nv: 7 });
  addMoustache(S, 0, hy - 0.034, hz + 0.136, 0.12, 0.026, 0.045, hair); addBrows(S, hy + 0.066, hz + 0.114, 0.044, 0.026, 0.0115, 0.004, hair);
  for (const s of [-1, 1]) S.ball(s * 0.112, hy + 0.015, hz - 0.03, 0.026, 0.045, 0.04, { bone: 'head', color: hair, nu: 7, nv: 5 });
  S.eyes({ color: rgb(pal.eye), x: 0.042, sx: 0.0145, sy: 0.012, tilt: 0.3, glow: 0.075 });
  // Высокий колпак с пышной шапкой.
  S.lathe([[1.55, 0.116, 0.005], [1.63, 0.121, 0], [1.68, 0.125, 0]], { bone: 'hat', color: white, nu: 24, nv: 4, shade: (u, v) => 0.84 + 0.16 * Math.cos(u * TAU * 12) });
  S.lathe([[1.665, 0.124, 0], [1.71, 0.175, -0.005], [1.79, 0.198, -0.015], [1.865, 0.165, -0.03], [1.905, 0.09, -0.04], [1.912, 0.003, -0.042]], { bone: 'hat', color: white, folds: { n: 7, amp: 0.09, top: 2.6, shade: 0.35 }, nu: 32, nv: 12, sway: 0.12 });
  for (const s of [-1, 1]) S.sleeve(s, { color: coat, radii: [0.108, 0.095, 0.078], end: 0.06, skin, folds: { n: 5, amp: 0.06 }, cuff: apron, sway: 0.2 });
  S.hand(-1, { color: skin, pose: 'relaxed', size: 1.16 }); S.hand(1, { color: skin, pose: 'fist', size: 1.16, rot: [-Math.PI / 2, 0, 0] });
  // Поварёшка с горячим бульоном.
  S.tube([[-0.03, 0.34, 0.03, 0.012], [-0.03, 0.31, 0.06, 0.0115], [-0.03, 0, 0.082, 0.0115], [-0.03, -0.24, 0.09, 0.0125]], { bone: 'ladle', at: 'ladle', color: steel, nu: 6, nv: 9 });
  S.lathe([[-0.31, 0.004], [-0.3, 0.045], [-0.265, 0.074], [-0.225, 0.08]].map((p) => [p[0], p[1], 0.16, -0.03]), { at: 'ladle', color: steel, nu: 16, nv: 6 });
  S.lathe([[-0.236, 0.077], [-0.232, 0.002]].map((p) => [p[0], p[1], 0.16, -0.03]), { at: 'ladle', color: rgb('#ffb45e'), em: 0.75, nu: 12, nv: 2 });
  S.glow(-0.03, -0.2, 0.16, 0.2, 0.3, rgb('#ffc37a'), { at: 'ladle' });
  return {
    S, look: { glow: '#f0d28c', spark: '#fff0c0', hem: [0.0, 0.37], top: 1.95, radius: 0.48 },
    pose: { L: [-0.43, 0.98, 0.17], R: [0.36, 1.17, 0.36], oL: null, oR: [0, -0.25, 0], lean: 0.0, head: 0.03, free: 'L' },
  };
}
const gaussV = (y) => Math.min(1, Math.abs(y - 1.05) * 8);
const mixA = (v) => 1.75 + 0.25 * v;
const stain = (p) => (Math.sin(p[0] * 26 + 1.2) * Math.sin(p[1] * 21 + 0.4) > 0.82 ? 0.78 : 1);

// --- Ключник -------------------------------------------------------------------------
export function buildKeykeeper(pal) {
  const S = new GhostSculpt(); S.humanoid({ neck: [0, 1.31, 0.13], sh: [0.225, 1.25, 0.03], eyes: [0, 0.112, 0.135], upper: 0.29, fore: 0.28 });
  const coat = rgb('#7f5d4a'), dark = rgb('#4a352c'), hood = rgb('#46544c'), skin = rgb('#dcbc98'), beard = rgb('#b9aa98'), iron = rgb('#d8b06a'), leather = rgb('#3f2a20');
  S.bone('belt', 'root', 0.2, 0.86, 0.14).bone('lamp', 'haL', S.bind('haL')[0] + 0.02, S.bind('haL')[1] - 0.05, 0.07);
  for (let i = 0; i < 6; i++) S.bone('key' + i, 'root', 0, 1.0, 0);
  S.lathe([[0.0, 0.42, -0.05], [0.3, 0.37, -0.04], [0.6, 0.31, -0.02], [0.86, 0.265, 0.0], [1.05, 0.275, 0.0], [1.2, 0.24, 0.02], [1.32, 0.13, 0.06], [1.37, 0.06, 0.09]], { ...torsoW(0.7, 1.0), color: coat, folds: { n: 7, amp: 0.1, top: 1.0, shade: 0.5 }, ragged: 0.1, sway: skirtSway(0.85), nu: 36, nv: 16, shade: (u, v, p) => (p[2] > 0 && Math.abs(p[0]) < 0.022 ? dark : 1) });
  S.ball(0, 1.18, -0.1, 0.23, 0.17, 0.15, { bone: 'torso', color: mul(coat, 0.9), nu: 16, nv: 9 });
  for (let i = 0; i < 4; i++) S.ball(0.045, 1.17 - i * 0.095, 0.262 + i * 0.006, 0.016, 0.016, 0.01, { bone: 'torso', color: iron, em: 0.15, nu: 7, nv: 5 });
  S.ring(0, 0.88, 0.0, 0.27, 0.022, { bone: 'root', color: leather, rot: [Math.PI / 2, 0, 0], nv: 24 });
  // Капюшон с пелериной, лицо видно почти целиком.
  S.lathe([[1.08, 0.3, 0.0], [1.18, 0.285, 0.005], [1.28, 0.22, 0.03], [1.36, 0.13, 0.07]], { bone: 'torso', color: hood, folds: { n: 7, amp: 0.07, shade: 0.45 }, ragged: 0.07, sway: (u, v) => 0.3 * (1 - v), nu: 36, nv: 7 });
  const hy = 1.405, hz = 0.165;
  S.grid(18, 12, (u, v, o) => { const a = (0.24 + u * 0.52) * TAU; const f = v; const ph = (f - 0.36) * Math.PI * 0.95; const c = Math.cos(ph); const r = 0.128 + 0.01 * Math.sin(u * 12); o[0] = Math.sin(a) * c * r * 1.03; o[1] = hy + 0.01 + Math.sin(ph) * 0.155; o[2] = hz + 0.02 + Math.cos(a) * c * r * 1.15 + smooth(0.55, 1, f) * 0.0; }, { bone: 'head', color: hood, shade: (u, v) => (u < 0.06 || u > 0.94 ? mul(iron, 0.55) : 0.95 + 0.1 * Math.sin(u * 30)) });
  S.tube([[0, hy + 0.12, hz - 0.08, 0.075], [0, hy + 0.13, hz - 0.16, 0.05], [0, hy + 0.06, hz - 0.24, 0.026], [0, hy - 0.03, hz - 0.27, 0.006]], { bone: 'head', color: hood, nu: 10, nv: 8, sway: (u, v) => 0.4 * v });
  S.head(0, hy, hz, { skin, w: 0.1, h: 0.125, nose: 0.055, noseW: 0.024, noseY: -0.02, jaw: 0.25, brow: 0.016, socket: 0.7, blush: rgb('#c97b58') });
  addBrows(S, hy + 0.053, hz + 0.115, 0.042, 0.026, 0.0125, 0.006, beard); addMoustache(S, 0, hy - 0.05, hz + 0.12, 0.09, 0.02, 0.05, beard); addBeard(S, hy - 0.085, hz + 0.09, 0.36, 0.092, beard, { out: 0.1 });
  S.eyes({ color: rgb(pal.eye), x: 0.04, sx: 0.0145, sy: 0.011, tilt: 0.25, glow: 0.085 });
  for (const s of [-1, 1]) { S.sleeve(s, { color: coat, radii: [0.1, 0.085, 0.09], skin, folds: { n: 5, amp: 0.07 }, cuff: dark, drop: 0.03 }); }
  S.hand(-1, { color: skin, pose: 'fist', rot: [-Math.PI / 2, 0, 0], size: 1.12 }); S.hand(1, { color: skin, pose: 'open', size: 1.12 });
  addLantern(S, 'lamp', { metal: rgb('#8b7048'), flame: '#ffb85e', lamp: 0, s: 1.0 });
  // Кольцо со связкой на поясе и огромный ключ за спиной.
  const key = { color: iron, em: 0.18, alpha: 1.2 };
  S.ring(0.2, 0.79, 0.235, 0.085, 0.01, { bone: 'belt', ...key, rot: [0, 0.6, 0], nv: 20 });
  for (let i = 0; i < 5; i++) { const a = -1.0 + i * 0.5; addKey(S, 0.2 + Math.sin(a) * 0.075, 0.72 - Math.cos(a) * 0.02, 0.235 - Math.sin(a) * 0.05 + (i % 2) * 0.014, 0.17 + (i % 3) * 0.03, { bone: 'belt', ...key, sway: 0.1 }); }
  const big = { bone: 'torso', color: mul(iron, 0.85), em: 0.08 };
  S.tube([[-0.36, 0.72, -0.27, 0.024], [0.3, 1.5, -0.27, 0.026]], { ...big, nu: 7, nv: 1, cap: false });
  for (const [dx, dy] of [[0.075, 0.09], [-0.045, 0.09], [0.015, -0.045]]) S.ring(0.34 + dx, 1.56 + dy, -0.27, 0.07, 0.02, { ...big, nv: 16 });
  S.box(-0.35, 0.83, -0.27, 0.17, 0.055, 0.035, { ...big, rot: [0, 0, 2.27] }); S.box(-0.26, 0.93, -0.27, 0.12, 0.05, 0.035, { ...big, rot: [0, 0, 2.27] });
  // Шесть ключей кружат вокруг него — он всё ищет сто первый.
  for (let i = 0; i < 6; i++) addKeyAt(S, 'key' + i, 0.17 + (i % 3) * 0.035, { color: i === 5 ? rgb('#fff0c4') : iron, em: i === 5 ? 0.9 : 0.4, alpha: 1.2 });
  S.glow(0, 0, 0, 0.16, 0.4, rgb('#ffe0a0'), { at: 'key5' });
  return {
    S, look: { glow: '#ffbf78', spark: '#ffdca0', hem: [0.0, 0.42], top: 1.66, radius: 0.44 },
    pose: { L: [-0.31, 1.12, 0.32], R: [0.33, 1.08, 0.3], oL: [0, 0, 0], oR: null, lean: 0.07, head: 0.16, free: 'R' },
  };
}
function addKeyAt(S, bone, s, m) { const b = S.bind(bone); addKey(S, b[0], b[1] + s * 0.45, b[2], s, Object.assign({ bone }, m)); }
export { blend, torsoW, skirtSway, addBrows };
