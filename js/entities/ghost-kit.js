// miniGhost · js/entities/ghost-kit.js
// «Скульптурный станок» призраков: все детали персонажа (ткань, голова, кисти, реквизит) собираются
// в ОДНУ индексированную геометрию с весами костей, поэтому призрак рисуется за считанные draw call.
//
// Координаты: модельное пространство в позе привязки (метры, Y вверх, +Z — вперёд, подол у y≈0).
// Кость в позе привязки не повёрнута, поэтому обратная матрица привязки — просто сдвиг.
// Атрибуты вершин:
//   aCol  vec3 — линейный цвет;
//   aSkin vec4 — кость A, кость B, вес B, податливость ткани (0 — жёстко, 1 — свободный край);
//   aFx   vec4 — самосвечение, плотность, «вуаль» (тень на лице до узнавания), признак огня фонаря.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const MAX_BONES = 24;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (x, w) => Math.exp(-(x * x) / (w * w));

const _c = new THREE.Color();
export function rgb(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
export function mul(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
export function blend(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }

// Catmull-Rom по массиву числовых кортежей (одинаковой длины), t ∈ [0,1].
export function spline(pts, t) {
  const n = pts.length - 1; const f = clamp01(t) * n; const i = Math.min(n - 1, Math.floor(f)); const u = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  const out = [];
  for (let k = 0; k < p1.length; k++) {
    const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
    out.push(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u));
  }
  return out;
}

export class GhostSculpt {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.skin = []; this.fx = []; this.idx = [];
    this.bones = []; this.boneIndex = {}; this.quads = [];
  }

  // Кость с абсолютной точкой привязки.
  bone(name, parent, x, y, z) {
    if (this.bones.length >= MAX_BONES) throw new Error('ghost-kit: слишком много костей: ' + name);
    this.boneIndex[name] = this.bones.length;
    this.bones.push({ name, parent: parent || null, bind: [x, y, z] });
    return this;
  }
  bind(name) { return this.bones[this.boneIndex[name]].bind; }

  // Базовый скелет: корень, корпус, голова, глаза, две руки (плечо/предплечье/кисть).
  humanoid(o) {
    const { waist = 0.92, neck = [0, 1.46, 0], sh = [0.2, 1.36, 0], upper = 0.29, fore = 0.27, eyes = [0, 0.1, 0.1] } = o;
    this.bone('root', null, 0, 0, 0); this.bone('torso', 'root', 0, waist, o.waistZ || 0);
    this.bone('head', 'torso', neck[0], neck[1], neck[2]);
    this.bone('eyes', 'head', neck[0] + eyes[0], neck[1] + eyes[1], neck[2] + eyes[2]);
    for (const s of [-1, 1]) {
      const k = s < 0 ? 'L' : 'R';
      this.bone('ua' + k, 'torso', sh[0] * s, sh[1], sh[2]);
      this.bone('fa' + k, 'ua' + k, sh[0] * s, sh[1] - upper, sh[2]);
      this.bone('ha' + k, 'fa' + k, sh[0] * s, sh[1] - upper - fore, sh[2]);
    }
    return this;
  }

  // Универсальная сетка: fn(u, v, out) → точка. Нормаль — векторное произведение разностей соседей.
  // o: { bone, bone2, weight(p,u,v), color, shade(u,v,p)→цвет|множитель, sway, em, alpha, veil, lamp, wrap, at }
  grid(nu, nv, fn, o = {}) {
    const wrap = o.wrap === true; const base = this.pos.length / 3; const cols = nu + 1; const rows = nv + 1;
    const P = new Float32Array(cols * rows * 3); const out = [0, 0, 0];
    const at = o.at ? this.bind(o.at) : null;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        fn(i / nu, j / nv, out); const k = (j * cols + i) * 3;
        P[k] = out[0] + (at ? at[0] : 0); P[k + 1] = out[1] + (at ? at[1] : 0); P[k + 2] = out[2] + (at ? at[2] : 0);
      }
    }
    const b0 = this.boneIndex[o.bone || o.at || 'root']; const b1 = o.bone2 ? this.boneIndex[o.bone2] : b0;
    const col = o.color || [0.5, 0.5, 0.5]; const flip = o.flip ? -1 : 1; const p = [0, 0, 0];
    for (let j = 0; j < rows; j++) {
      const v = j / nv;
      for (let i = 0; i < cols; i++) {
        const u = i / nu; const k = (j * cols + i) * 3;
        const iA = wrap ? (i === 0 ? nu - 1 : i - 1) : Math.max(0, i - 1); const iB = wrap ? (i === nu ? 1 : i + 1) : Math.min(nu, i + 1);
        const jA = Math.max(0, j - 1), jB = Math.min(nv, j + 1);
        let a = (j * cols + iA) * 3, b = (j * cols + iB) * 3;
        const c = (jA * cols + i) * 3, d = (jB * cols + i) * 3;
        let ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        if (ux * ux + uy * uy + uz * uz < 1e-10) { // полюс: касательная берётся со следующего ряда
          const jj = j === 0 ? 1 : j - 1; a = (jj * cols + iA) * 3; b = (jj * cols + iB) * 3;
          ux = P[b] - P[a]; uy = P[b + 1] - P[a + 1]; uz = P[b + 2] - P[a + 2];
        }
        const vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1; nx *= flip / nl; ny *= flip / nl; nz *= flip / nl;
        p[0] = P[k]; p[1] = P[k + 1]; p[2] = P[k + 2];
        this.pos.push(p[0], p[1], p[2]); this.nor.push(nx, ny, nz);
        let cc = col; const sh = o.shade ? o.shade(u, v, p) : 1;
        if (Array.isArray(sh)) cc = sh; else if (sh !== 1) cc = mul(col, sh);
        this.col.push(cc[0], cc[1], cc[2]);
        const w = o.bone2 ? clamp01(o.weight ? o.weight(p, u, v) : v) : 0;
        const sw = typeof o.sway === 'function' ? o.sway(u, v, p) : (o.sway || 0);
        this.skin.push(b0, b1, w, sw);
        const em = typeof o.em === 'function' ? o.em(u, v, p) : (o.em || 0);
        const al = typeof o.alpha === 'function' ? o.alpha(u, v, p) : (o.alpha == null ? 1 : o.alpha);
        this.fx.push(em, al, o.veil || 0, o.lamp || 0);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * cols + i; const b = a + 1; const c = a + cols; const d = c + 1;
        this.idx.push(a, b, d, a, d, c);
      }
    }
    return this;
  }

  // Тело вращения со складками. profile: [[y, r, cz?, cx?], ...] снизу вверх.
  // o.folds: { n, amp, top, shade } — складки сильны у подола и исчезают к высоте top.
  lathe(profile, o = {}) {
    const f = o.folds || null; const sx = o.sx || 1, sz = o.sz || 1; const ragged = o.ragged || 0; const ph = o.phase || 0;
    const prof = profile.map((p) => [p[0], p[1], p[2] || 0, p[3] || 0]);
    const y0 = prof[0][0]; const top = f ? (f.top == null ? prof[prof.length - 1][0] : f.top) : 0;
    const wave = (th) => 0.62 * Math.sin(th * f.n + ph) + 0.38 * Math.sin(th * (f.n * 2 - 1) + ph * 2.3 + 1.1);
    const kf = (y) => { const k = clamp01((top - y) / Math.max(0.01, top - y0)); return Math.pow(k, f.pow || 1.1); };
    // o.open: [низ, верх] — половина угла разреза спереди (распахнутый плащ); иначе шов сзади.
    const op = o.open || null; const ang = (u, v) => { if (!op) return u * TAU + Math.PI; const g = mix(op[0], op[1], v); return g + u * (TAU - 2 * g); };
    const fn = (u, v, out) => {
      const q = spline(prof, v); const th = ang(u, v); let r = Math.max(0, q[1]);
      if (f) r *= 1 + f.amp * kf(q[0]) * wave(th);
      let y = q[0];
      if (ragged) y += ragged * (1 - smooth(0, 0.22, v)) * (Math.sin(th * 3 + ph) * 0.5 + Math.sin(th * 7 + 1.3 + ph) * 0.35 + Math.sin(th * 13) * 0.2);
      out[0] = q[3] + Math.sin(th) * r * sx; out[1] = y; out[2] = q[2] + Math.cos(th) * r * sz;
    };
    const user = o.shade; const col = o.color;
    const opt = Object.assign({}, o, { wrap: !op });
    if (f && f.shade) {
      opt.shade = (u, v, p) => {
        const th = ang(u, v); const k = 1 - f.shade * 1.25 * Math.pow(kf(p[1]), 0.5) * clamp01(0.5 - 0.62 * wave(th));
        const s = user ? user(u, v, p) : 1;
        return Array.isArray(s) ? mul(s, k) : mul(col, s * k);
      };
    }
    this.grid(o.nu || 32, o.nv || 16, fn, opt); return fn;
  }

  // Трубка вдоль сплайна. path: [[x,y,z,r], ...]; o.flat — сплющивание по второй оси, o.bell(v).
  tube(path, o = {}) {
    const nv = o.nv || Math.max(4, path.length * 3); const nu = o.nu || 7;
    const pts = []; for (let i = 0; i <= nv; i++) pts.push(spline(path, i / nv));
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(); const frames = [];
    for (let i = 0; i <= nv; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(nv, i + 1)];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) { if (o.up) N.set(o.up[0], o.up[1], o.up[2]); else N.set(1, 0, 0); if (Math.abs(N.dot(T)) > 0.92) N.set(0, 0, 1); }
      N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(N, T);
      frames.push([N.x, N.y, N.z, B.x, B.y, B.z]);
    }
    const flat = o.flat || 1; const cap = o.cap !== false; const f = o.folds;
    const fn = (u, v, out) => {
      const j = Math.round(v * nv); const p = pts[j], fr = frames[j]; const th = u * TAU; let r = Math.max(0.0005, p[3]);
      if (cap && (j === 0 || j === nv)) r *= 0.05;
      if (f) r *= 1 + f.amp * v * Math.sin(th * f.n + 0.7);
      const s = Math.sin(th) * r, c = Math.cos(th) * r * flat;
      out[0] = p[0] + fr[0] * s + fr[3] * c; out[1] = p[1] + fr[1] * s + fr[4] * c; out[2] = p[2] + fr[2] * s + fr[5] * c;
    };
    return this.grid(nu, nv, fn, Object.assign({}, o, { wrap: true }));
  }

  // Эллипсоид (rx, ry, rz) с поворотом o.rot:[x,y,z].
  ball(x, y, z, rx, ry, rz, o = {}) {
    const rot = o.rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2])) : null;
    const q = new THREE.Vector3();
    const fn = (u, v, out) => {
      const th = u * TAU, ph = (v - 0.5) * Math.PI; const c = Math.cos(ph);
      q.set(Math.sin(th) * c * rx, Math.sin(ph) * ry, Math.cos(th) * c * rz); if (rot) q.applyMatrix4(rot);
      out[0] = x + q.x; out[1] = y + q.y; out[2] = z + q.z;
    };
    return this.grid(o.nu || 10, o.nv || 7, fn, Object.assign({}, o, { wrap: true }));
  }

  // Кольцо/тор: центр, радиус, толщина, поворот; o.sy — сжатие по второй оси, o.arc — дуга.
  ring(x, y, z, R, r, o = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))); const q = new THREE.Vector3();
    const arc = o.arc || TAU, a0 = o.a0 || 0; const sy = o.sy || 1;
    const fn = (u, v, out) => {
      const a = a0 + v * arc, th = u * TAU; const rr = R + Math.sin(th) * r;
      q.set(Math.cos(a) * rr, Math.sin(a) * rr * sy, Math.cos(th) * r).applyMatrix4(m);
      out[0] = x + q.x; out[1] = y + q.y; out[2] = z + q.z;
    };
    return this.grid(o.nu || 5, o.nv || 18, fn, Object.assign({}, o, { wrap: true }));
  }

  // Коробка с мягкими нормалями граней.
  box(x, y, z, w, h, d, o = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))); const q = new THREE.Vector3();
    const faces = [[0, 0, 1, 1, 0, 0], [0, 0, -1, -1, 0, 0], [1, 0, 0, 0, 0, -1], [-1, 0, 0, 0, 0, 1], [0, 1, 0, 1, 0, 0], [0, -1, 0, 1, 0, 0]];
    for (const f of faces) {
      const n = new THREE.Vector3(f[0], f[1], f[2]); const t = new THREE.Vector3(f[3], f[4], f[5]); const b = new THREE.Vector3().crossVectors(n, t);
      this.grid(1, 1, (u, v, out) => {
        q.copy(n).addScaledVector(t, u * 2 - 1).addScaledVector(b, v * 2 - 1);
        q.set(q.x * w / 2, q.y * h / 2, q.z * d / 2).applyMatrix4(m); out[0] = x + q.x; out[1] = y + q.y; out[2] = z + q.z;
      }, o);
    }
    return this;
  }

  // Плоская звезда о n лучах (сетка «центр → край»), лежит в плоскости с нормалью n.
  star(x, y, z, R, o = {}) {
    const n = new THREE.Vector3(...(o.normal || [0, 0, 1])).normalize(); const t = new THREE.Vector3(0, 1, 0);
    if (Math.abs(n.y) > 0.9) t.set(0, 0, 1); t.addScaledVector(n, -t.dot(n)).normalize(); const b = new THREE.Vector3().crossVectors(t, n);
    const pts = o.pts || 4, inner = o.inner || 0.36; const spin = o.spin || 0;
    return this.grid(pts * 2, 1, (u, v, out) => {
      const i = Math.round(u * pts * 2); const a = u * TAU + spin; const r = v * R * (i % 2 ? inner : 1);
      const c = Math.cos(a) * r, s = Math.sin(a) * r; const lift = (1 - v) * R * 0.25;
      out[0] = x + t.x * c + b.x * s + n.x * lift; out[1] = y + t.y * c + b.y * s + n.y * lift; out[2] = z + t.z * c + b.z * s + n.z * lift;
    }, Object.assign({ em: 0.9 }, o));
  }

  // Голова: деформированная сфера с глазницами, носом, скулами и подбородком. Центр (x,y,z) — центр черепа.
  // o: { w,h,d, nose, noseW, noseY, jaw, chin, brow, cheek, eyeY, eyeX, socket, skin, dark }
  head(x, y, z, o = {}) {
    const w = o.w || 0.098, h = o.h || 0.13, d = o.d || 0.112; const nose = o.nose == null ? 0.03 : o.nose;
    const noseW = o.noseW || 0.017, noseY = o.noseY == null ? -0.012 : o.noseY; const jaw = o.jaw == null ? 0.3 : o.jaw;
    const eyeY = o.eyeY == null ? 0.018 : o.eyeY, eyeX = o.eyeX || 0.038; const socket = o.socket == null ? 0.75 : o.socket;
    const cheek = o.cheek == null ? 0.008 : o.cheek; const skin = o.skin; const dark = o.dark || mul(skin, 0.06); const blush = o.blush;
    const local = (u, v) => {
      const t = (u - 0.5) * TAU; const th = t - 0.5 * Math.sin(t); const vv = v + 0.04 * Math.sin(v * TAU); const ph = (vv - 0.5) * Math.PI;
      const cy = Math.sin(ph), cr = Math.cos(ph); const px = Math.sin(th) * cr, pz = Math.cos(th) * cr;
      const low = clamp01(-cy); const X = px * w * (1 - jaw * low * low * 1.1); const Y = cy * h; let Z = pz * d * (1 - 0.12 * low);
      const front = clamp01(pz * 1.6);
      if (front > 0) {
        const ny = Y - noseY; const len = ny > 0 ? gauss(ny, 0.05) : gauss(ny, 0.02);
        Z += front * nose * gauss(X, noseW * (ny > 0 ? 0.8 : 1.25)) * len;
        Z -= front * 0.02 * (gauss(Math.abs(X) - eyeX, 0.024) * gauss(Y - eyeY, 0.02));
        Z += front * (o.brow == null ? 0.009 : o.brow) * gauss(Y - eyeY - 0.028, 0.013) * gauss(Math.abs(X) - eyeX * 0.9, 0.04);
        Z += front * cheek * gauss(Math.abs(X) - 0.05, 0.022) * gauss(Y + 0.028, 0.024);
        Z += front * (o.chin == null ? 0.012 : o.chin) * gauss(X, 0.03) * gauss(Y + h * 0.86, 0.025);
      }
      return [X, Y, Z, front];
    };
    const fn = (u, v, out) => { const q = local(u, v); out[0] = x + q[0]; out[1] = y + q[1]; out[2] = z + q[2]; };
    const shade = (u, v) => {
      const q = local(u, v); const s = q[3] * socket * gauss(Math.abs(q[0]) - eyeX, 0.027) * gauss(q[1] - eyeY, 0.023);
      let c = blend(skin, dark, clamp01(s * 1.35));
      if (blush) c = blend(c, blush, 0.6 * q[3] * gauss(Math.abs(q[0]) - 0.052, 0.022) * gauss(q[1] + 0.03, 0.022));
      return c;
    };
    return this.grid(o.nu || 22, o.nv || 18, fn, Object.assign({ bone: 'head', wrap: true, alpha: 1.25 }, o, { shade, color: skin }));
  }

  // Два мягко светящихся глаза на кости eyes + ореолы-блики.
  eyes(o = {}) {
    const e = this.bind('eyes'); const c = o.color; const sx = o.sx || 0.015, sy = o.sy || 0.011;
    for (const s of [-1, 1]) {
      const x = e[0] + s * (o.x || 0.038);
      this.ball(x, e[1], e[2], sx, sy, 0.007, { bone: 'eyes', nu: 8, nv: 6, color: c, em: 1, alpha: 1.3, rot: [0, 0, s * -(o.tilt == null ? 0.18 : o.tilt)] });
      this.glow(x, e[1], e[2] + 0.012, o.glow || 0.07, o.glowA || 0.26, c, { bone: 'eyes' });
    }
    return this;
  }

  // Рукав: труба от плеча к запястью (вниз, −Y) со сгибом в локте. radii: [плечо, локоть, манжета].
  sleeve(side, o = {}) {
    const k = side < 0 ? 'L' : 'R'; const a = this.bind('ua' + k), e = this.bind('fa' + k), h = this.bind('ha' + k);
    const R = o.radii || [0.075, 0.06, 0.09]; const end = o.end == null ? 0.02 : o.end; const drop = o.drop || 0;
    const nv = o.nv || 13, nu = o.nu || 12; const len = a[1] - h[1] - end; const f = o.folds;
    const fn = (u, v, out) => {
      const th = u * TAU; const vv = clamp01((1 - v - 0.2) / 0.8); const dome = clamp01((v - 0.8) / 0.2) * Math.PI * 0.5; // плечо закрыто куполом
      let r = spline([[R[0]], [mix(R[0], R[1], 0.5)], [R[1]], [mix(R[1], R[2], 0.45)], [R[2]]], vv)[0] * Math.max(0.02, Math.cos(dome)); if (f) r *= 1 + f.amp * vv * Math.sin(th * f.n + 0.4);
      // «Крыло» рукава: нижний (задний) край манжеты свисает.
      const back = clamp01(-Math.cos(th)); const ex = smooth(0.55, 1, vv) * drop * back;
      out[0] = a[0] + Math.sin(th) * r; out[1] = a[1] + Math.sin(dome) * R[0] * 0.7 - vv * len - ex * 0.15; out[2] = a[2] + Math.cos(th) * r - ex;
    };
    const mid = e[1];
    this.grid(nu, nv, fn, Object.assign({
      wrap: true, bone: 'ua' + k, bone2: 'fa' + k, weight: (p) => smooth(mid + 0.07, mid - 0.07, p[1]),
      sway: (u, v) => 0.25 * smooth(0.5, 0, v) * (o.sway == null ? 1 : o.sway),
      shade: (u, v) => (o.cuff && v < 0.1 ? o.cuff : mul(o.color, 0.82 + 0.18 * Math.sin(u * TAU * (f ? f.n : 3) + 0.4))),
    }, o, { folds: null }));
    if (o.arm !== false) this.tube([[h[0], e[1] - 0.02, h[2], 0.028], [h[0], h[1] - 0.005, h[2], 0.019]], { bone: 'fa' + k, color: o.skin, nu: 7, nv: 3, alpha: 1.2 });
    return this;
  }

  // Кисть: ладонь + пальцы. pose: 'relaxed' | 'fist' | 'open' | 'pinch'. rot — поворот вокруг запястья.
  hand(side, o = {}) {
    const k = side < 0 ? 'L' : 'R'; const h = this.bind('ha' + k); const s = o.size || 1; const L = (o.len || 1) * s; const pose = o.pose || 'relaxed';
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))); const q = new THREE.Vector3();
    const place = (x, y, z) => { q.set(x * -side, y, z).applyMatrix4(m); return [h[0] + q.x, h[1] + q.y, h[2] + q.z]; };
    const c = o.color; const opt = { bone: 'ha' + k, color: c, alpha: 1.25 };
    // Ладонь (внутренней стороной к телу), пальцы вниз, большой палец — вперёд (+Z).
    const pc = place(0, -0.04 * s, 0); this.ball(pc[0], pc[1], pc[2], 0.016 * s, 0.045 * s, 0.034 * s, Object.assign({ nu: 8, nv: 6, rot: o.rot }, opt));
    const curl = pose === 'fist' ? 1 : pose === 'pinch' ? 0.62 : pose === 'open' ? 0.06 : 0.3; const spread = pose === 'open' ? 1.7 : 1;
    for (let i = 0; i < 4; i++) {
      const z0 = (1.5 - i) * 0.0165 * s; const fl = (0.072 - Math.abs(i - 1.2) * 0.008) * L; const ang = curl * (pose === 'pinch' && i > 1 ? 1.35 : 1);
      const path = []; let x = 0, y = -0.072 * s, a = 0;
      for (let j = 0; j < 4; j++) {
        const p = place(x, y, z0 * (1 + (spread - 1) * (j / 3) * 1.6)); path.push([p[0], p[1], p[2], mix(0.0098, 0.0062, j / 3) * s]);
        a += ang * 1.25; x += Math.sin(a) * fl / 3; y -= Math.cos(a) * fl / 3;
      }
      this.tube(path, Object.assign({ nu: 5, nv: 4 }, opt));
    }
    const t0 = place(0.002, -0.02 * s, 0.026 * s), t1 = place(0.012 + 0.016 * curl, -0.05 * s, 0.05 * s * (1 - curl * 0.3)), t2 = place(0.014 + 0.034 * curl, -0.078 * s, 0.05 * s * (1 - curl * 0.5));
    this.tube([[...t0, 0.012 * s], [...t1, 0.0105 * s], [...t2, 0.007 * s]], Object.assign({ nu: 5, nv: 4 }, opt));
    return this;
  }

  // Билборд-блик, привязанный к кости (глаза, фонарь, звёзды).
  glow(x, y, z, size, alpha, color, o = {}) {
    const at = o.at ? this.bind(o.at) : [0, 0, 0];
    this.quads.push({ type: 2, x: x + at[0], y: y + at[1], z: z + at[2], size, alpha, color, bone: this.boneIndex[o.bone || o.at || 'root'], lamp: o.lamp || 0, seed: (this.quads.length * 0.37) % 1 });
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry(); const n = this.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 4));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 1.9);
    return g;
  }
}

// --- Мелкий реквизит, общий для нескольких персонажей -------------------------------

// Ключ: бородка вниз. Центр кольца — (x,y,z), размер s ≈ полная длина.
export function addKey(S, x, y, z, s, o) {
  S.ring(x, y, z, 0.17 * s, 0.045 * s, Object.assign({ nu: 4, nv: 10 }, o));
  S.tube([[x, y - 0.17 * s, z, 0.045 * s], [x, y - 0.95 * s, z, 0.04 * s]], Object.assign({ nu: 5, nv: 1, cap: false }, o));
  S.box(x + 0.12 * s, y - 0.88 * s, z, 0.2 * s, 0.1 * s, 0.05 * s, o); S.box(x + 0.1 * s, y - 0.68 * s, z, 0.15 * s, 0.08 * s, 0.05 * s, o);
  S.ball(x, y - 0.22 * s, z, 0.07 * s, 0.04 * s, 0.07 * s, Object.assign({ nu: 5, nv: 3 }, o));
}

// Фонарь, висящий под костью bone; lamp=1 — огонь управляется uLamp, иначе горит всегда.
export function addLantern(S, bone, o) {
  const m = { bone, at: bone, color: o.metal }; const s = o.s || 1; const lamp = o.lamp || 0; const y = o.y || 0;
  S.ring(0, y - 0.03 * s, 0, 0.032 * s, 0.007 * s, Object.assign({ nv: 12 }, m));
  S.lathe([[y - 0.125 * s, 0.075 * s], [y - 0.105 * s, 0.068 * s], [y - 0.07 * s, 0.03 * s], [y - 0.06 * s, 0.003]], Object.assign({ nu: 10, nv: 4 }, m));
  S.lathe([[y - 0.315 * s, 0.03 * s], [y - 0.31 * s, 0.074 * s], [y - 0.285 * s, 0.072 * s], [y - 0.28 * s, 0.01]], Object.assign({ nu: 10, nv: 4 }, m));
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * TAU / 4; const cx = Math.sin(a) * 0.06 * s, cz = Math.cos(a) * 0.06 * s;
    S.tube([[cx, y - 0.29 * s, cz, 0.007 * s], [cx, y - 0.115 * s, cz, 0.007 * s]], Object.assign({ nu: 4, nv: 1, cap: false }, m));
  }
  S.ball(0, y - 0.2 * s, 0, 0.026 * s, 0.052 * s, 0.026 * s, { bone, at: bone, color: rgb(o.flame), em: 1, lamp, alpha: 1.3, nu: 8, nv: 7 });
  S.glow(0, y - 0.2 * s, 0, 0.42 * s, 0.5, rgb(o.flame), { at: bone, lamp });
  S.glow(0, y - 0.2 * s, 0, 0.13 * s, 0.7, rgb(o.flame), { at: bone, lamp });
}
