// miniGhost · js/world/castle-decor.js
// Семантический блок декора замка: порталы и арки, главные врата, пристенные колонны,
// дубовые панели и карнизы, оконные наличники/витражи, люстры, фонари, бра и канделябры.
// Экспортирует геометрию стрельчатых арок (её же использует castle.js для сводов и проёмов)
// и единственную точку входа buildDecor(ctx).
import * as THREE from 'three';
import { createFlame, createGlow, addCollider } from './kit.js';

// ============================================================================
// 1. Геометрия арок: половина профиля, полный контур, кольцо/полоса и размещение
// ============================================================================

// Половина арки (от правого пяты до вершины) в локальных координатах:
// x — вбок от центра, y — вверх от линии пят. style: 'round' | 'gothic'.
// Для round подъём равен полуширине; для gothic — произвольный (обычно > полуширины).
export function archProfile(style, halfW, rise, steps = 8) {
  const pts = [];
  if (style !== 'gothic') {
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI / 2) * (i / steps);
      pts.push([Math.cos(a) * halfW, Math.sin(a) * halfW]);
    }
    return pts;
  }
  // Стрельчатая арка: две дуги радиуса R с центрами на линии пят, смещёнными на h.
  const h = (halfW * halfW - rise * rise) / (2 * halfW);
  const R = halfW - h;
  const aMax = Math.atan2(rise, -h);
  for (let i = 0; i <= steps; i++) {
    const a = aMax * (i / steps);
    pts.push([h + Math.cos(a) * R, Math.sin(a) * R]);
  }
  return pts;
}

// Полный контур арки от правой пяты через вершину к левой пяте (для проёмов).
export function archOutline(style, halfW, rise, steps = 8) {
  const half = archProfile(style, halfW, rise, steps);
  const pts = half.slice();
  for (let i = half.length - 2; i >= 0; i--) pts.push([-half[i][0], half[i][1]]);
  return pts;
}

// Кольцо/полоса вдоль арки: inner — отступ от базовой кривой (0 для основного кольца),
// thickness — толщина полосы по радиусу. Возвращает полигон [x,y] от правой пяты
// по интрадосу вверх, затем по экстрадосу обратно.
function archBandPoints(style, halfW, rise, inner, thickness, steps = 8) {
  const pts = [];
  const intr = [];
  const extr = [];
  if (style !== 'gothic') {
    const R0 = halfW;
    const Ri = R0 + inner;
    const Re = Ri + thickness;
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI / 2) * (i / steps);
      const c = Math.cos(a), s = Math.sin(a);
      intr.push([c * Ri, s * Ri]);
      extr.push([c * Re, s * Re]);
    }
  } else if (rise < halfW * 0.95) {
    // Пологая стрельчатая арка: дуга через один центр ушла бы выше заданного подъёма.
    const arc = (hw, r) => {
      const out = [];
      for (let i = 0; i <= steps; i++) {
        const a = (Math.PI / 2) * (i / steps), t = 1 - Math.cos(a);
        out.push([hw * (1 - t), r * (0.84 * Math.sin(a) + 0.16 * t)]);
      }
      return out;
    };
    intr.push(...arc(halfW + inner, rise + inner));
    extr.push(...arc(halfW + inner + thickness, rise + inner + thickness));
  } else {
    const h = (halfW * halfW - rise * rise) / (2 * halfW);
    const R0 = halfW - h;
    const aMax = Math.atan2(rise, -h);
    for (let i = 0; i <= steps; i++) {
      const a = aMax * (i / steps);
      const c = Math.cos(a), s = Math.sin(a);
      intr.push([h + c * (R0 + inner), s * (R0 + inner)]);
      extr.push([h + c * (R0 + inner + thickness), s * (R0 + inner + thickness)]);
    }
  }
  // Интрадос: правая пята → вершина → левая пята.
  for (const p of intr) pts.push(p);
  for (let i = intr.length - 2; i >= 0; i--) pts.push([-intr[i][0], intr[i][1]]);
  // Экстрадос: левая пята → вершина → правая пята.
  for (const p of extr) pts.push([-p[0], p[1]]);
  for (let i = extr.length - 2; i >= 0; i--) pts.push(extr[i]);
  return pts;
}

// Выдавить полосу арки в THREE-геометрию. Локальные координаты: x — вбок, y — вверх от пят,
// z — толщина выдавливания (0…depth).
export function archBandGeometry(style, halfW, rise, inner, thickness, depth, steps = 8) {
  const pts = archBandPoints(style, halfW, rise, inner, thickness, steps);
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
}

// Разместить полосу арки на стене. axis:'z' — стена в плоскости XY (лицо z=face);
// axis:'x' — стена в плоскости ZY (лицо x=face, center — это мировая координата z).
// dir — направление выступа из стены в помещение (+1/-1 вдоль оси нормали).
export function addArchBand(ctx, o) {
  const steps = o.steps || 10;
  const geo = archBandGeometry(o.style || 'round', o.halfW, o.rise ?? o.halfW, o.inner || 0, o.thickness, o.depth, steps);
  const uv = o.uv ?? 0.5;
  const spring = o.spring ?? 0;
  if (o.axis === 'x') {
    const xBase = o.dir >= 0 ? o.face + o.depth : o.face;
    ctx.kit.addGeo(o.material, geo, { x: xBase, y: spring, z: o.center, ry: -Math.PI / 2, uv: [uv, uv] });
  } else {
    const zBase = o.dir >= 0 ? o.face : o.face - o.depth;
    ctx.kit.addGeo(o.material, geo, { x: o.center, y: spring, z: zBase, uv: [uv, uv] });
  }
}

// Коробка с автоматической UV-развёрткой под тайл 2×2 м (по самой длинной стороне).
export function boxUV(kit, mat, w, h, d, x, y, z, opts = {}) {
  const uv = opts.uv || [Math.max(w, d) / 2, h / 2];
  return kit.box(mat, w, h, d, x, y, z, { ...opts, uv });
}

// ============================================================================
// 2. Колонны, пилястры и элементы порталов
// ============================================================================

// Пристенная полуколонна с базой, стволом и капителью. Стоит на лице стены и выступает
// в помещение на ~0.35 м. axis:'z' — стена z=face (lateral — мировой x);
// axis:'x' — стена x=face (lateral — мировой z).
function addEngagedColumn(ctx, o) {
  const { kit, colliders } = ctx;
  const axis = o.axis || 'z';
  const alongX = axis === 'z';
  const dir = o.dir;
  const face = o.face;
  const lat = o.lateral;
  const spring = o.spring;
  const colPerp = 0.20;
  const boxAt = (mat, wLat, h, dep, l, y, perp, uv) => {
    const p = face + dir * perp;
    const u = uv || [Math.max(wLat, dep) / 2, h / 2];
    if (alongX) kit.box(mat, wLat, h, dep, l, y, p, { uv: u });
    else kit.box(mat, dep, h, wLat, p, y, l, { uv: u });
  };
  const cylAt = (mat, rt, rb, h, l, y, perp, seg = 10) => {
    const p = face + dir * perp;
    if (alongX) kit.cyl(mat, rt, rb, h, l, y, p, { seg });
    else kit.cyl(mat, rt, rb, h, p, y, l, { seg });
  };
  const ringAt = (mat, r, tube, l, y, perp) => {
    const p = face + dir * perp;
    if (alongX) kit.torus(mat, r, tube, l, y, p, { rx: Math.PI / 2, radial: 5, tubular: 12 });
    else kit.torus(mat, r, tube, p, y, l, { rx: Math.PI / 2, radial: 5, tubular: 12 });
  };
  // База: две ступени + вал.
  boxAt('mossStone', 0.46, 0.14, 0.36, lat, 0.07, 0.17);
  boxAt('stone', 0.40, 0.11, 0.30, lat, 0.195, 0.15);
  ringAt('stone', 0.162, 0.038, lat, 0.255, colPerp);
  // Ствол (чуть сужается кверху).
  const y0 = 0.27, y1 = spring - 0.14;
  cylAt('stone', 0.132, 0.156, y1 - y0, lat, (y0 + y1) / 2, colPerp);
  // Капитель: астрагал, эхин и абака.
  ringAt('stoneLight', 0.152, 0.036, lat, spring - 0.135, colPerp);
  boxAt('stoneLight', 0.42, 0.12, 0.32, lat, spring - 0.06, 0.19);
  if (o.collide) {
    const hw = 0.24;
    if (alongX) {
      const z0 = dir > 0 ? face : face - 0.38, z1 = dir > 0 ? face + 0.38 : face;
      addCollider(colliders, lat - hw, lat + hw, z0, z1, o.tag || 'column');
    } else {
      const x0 = dir > 0 ? face : face - 0.38, x1 = dir > 0 ? face + 0.38 : face;
      addCollider(colliders, x0, x1, lat - hw, lat + hw, o.tag || 'column');
    }
  }
}

// Замковый камень с маленькой латунной розеткой-ромбом.
export function addKeystone(ctx, o) {
  const { kit } = ctx;
  const w = o.w ?? 0.26, h = o.h ?? 0.46, dp = o.depthProud ?? 0.21;
  // По умолчанию камень стоит на вершине арки (низ на 3 см ниже apex), не перекрывая проём.
  const by = o.apex + (o.offsetY ?? (h / 2 - 0.03));
  const mat = o.material || 'stoneLight';
  const perp = o.face + o.dir * (dp / 2);
  if (o.axis === 'x') kit.box(mat, dp, h, w, perp, by, o.lateral, { uv: [w / 2, h / 2] });
  else kit.box(mat, w, h, dp, o.lateral, by, perp, { uv: [w / 2, h / 2] });
  // Розетка на лице камня.
  const bossPerp = o.face + o.dir * (dp + 0.025);
  if (o.axis === 'x') kit.crystal('brass', 0.062, 0.15, bossPerp, by, o.lateral, { ry: Math.PI / 2 });
  else kit.crystal('brass', 0.062, 0.15, o.lateral, by, bossPerp);
}

// Боковые наличники (стойки) дверного/оконного проёма на лице стены.
export function addJambPair(ctx, o) {
  const { kit } = ctx;
  const w = o.width ?? 0.18, dp = o.depth ?? 0.085;
  const baseH = o.baseH ?? 0.16;
  const baseMat = o.baseMat || 'mossStone';
  const lat = o.center + (o.halfW + w / 2) * (o.sign || 1);
  for (const s of [-1, 1]) {
    const l = o.center + s * (o.halfW + w / 2);
    const perp = o.face + o.dir * (dp / 2);
    const perpBase = o.face + o.dir * (dp / 2 + 0.02);
    const hCab = o.spring - baseH;
    if (o.axis === 'x') {
      // Стена x=face (вдоль Z): l — мировой z, perp — мировой x.
      kit.box('stone', dp, hCab, w, perp, baseH + hCab / 2, l, { uv: [w / 2, hCab / 2] });
      kit.box(baseMat, dp + 0.04, baseH, w + 0.06, perpBase, baseH / 2, l, { uv: [(w + 0.06) / 2, baseH / 2] });
    } else {
      // Стена z=face (вдоль X): l — мировой x, perp — мировой z.
      kit.box('stone', w, hCab, dp, l, baseH + hCab / 2, perp, { uv: [w / 2, hCab / 2] });
      kit.box(baseMat, w + 0.06, baseH, dp + 0.04, l, baseH / 2, perpBase, { uv: [(w + 0.06) / 2, baseH / 2] });
    }
  }
}

// Порог в проёме: перекрывает стык полов и закрывает торец стены.
export function addThreshold(ctx, o) {
  const { kit } = ctx;
  const w = o.width + 0.16;
  const topMat = o.topMat || 'stoneLight';
  if (o.axis === 'x') {
    kit.box('stone', 0.44, 0.04, w, o.wallCenter, 0.0, o.center, { uv: [0.22, w / 2] });
    kit.box(topMat, 0.30, 0.014, w - 0.14, o.wallCenter, 0.026, o.center, { uv: [0.15, (w - 0.14) / 2] });
  } else {
    kit.box('stone', w, 0.04, 0.44, o.center, 0.0, o.wallCenter, { uv: [w / 2, 0.22] });
    kit.box(topMat, w - 0.14, 0.014, 0.30, o.center, 0.026, o.wallCenter, { uv: [(w - 0.14) / 2, 0.15] });
  }
}

// Порталы четырёх дверей галереи: полуколонны, архивольт с замком, наличники со стороны
// комнаты и каменный порог. ctx.portals заполняет castle.js.
export function buildPortals(ctx) {
  for (const p of ctx.portals) {
    // --- сторона галереи: две полуколонны и двухслойное кольцо арки ---
    for (const s of [-1, 1]) {
      addEngagedColumn(ctx, {
        axis: 'z', lateral: p.cx + s * 1.46, face: p.faceHall, dir: p.dirHall,
        spring: p.spring, collide: true, tag: 'column:hall-door',
      });
    }
    addArchBand(ctx, {
      material: 'stone', style: p.style, halfW: p.halfW, rise: p.rise, spring: p.spring,
      inner: 0, thickness: 0.24, depth: 0.15, axis: 'z', face: p.faceHall, dir: p.dirHall, center: p.cx, steps: 10,
    });
    addArchBand(ctx, {
      material: 'stoneLight', style: p.style, halfW: p.halfW, rise: p.rise, spring: p.spring,
      inner: 0.24, thickness: 0.065, depth: 0.105, axis: 'z', face: p.faceHall, dir: p.dirHall, center: p.cx, steps: 10,
    });
    addKeystone(ctx, {
      axis: 'z', lateral: p.cx, face: p.faceHall, dir: p.dirHall,
      apex: p.spring + p.rise, depthProud: 0.21, w: 0.27, h: 0.48,
    });
    // --- сторона комнаты: наличники, архивольт и замок ---
    addJambPair(ctx, {
      axis: 'z', face: p.faceRoom, dir: p.dirRoom, center: p.cx, halfW: p.halfW,
      spring: p.spring, width: 0.18, depth: 0.085, baseH: 0.16,
    });
    addArchBand(ctx, {
      material: 'stone', style: p.style, halfW: p.halfW, rise: p.rise, spring: p.spring,
      inner: 0, thickness: 0.20, depth: 0.085, axis: 'z', face: p.faceRoom, dir: p.dirRoom, center: p.cx, steps: 10,
    });
    addArchBand(ctx, {
      material: 'stoneLight', style: p.style, halfW: p.halfW, rise: p.rise, spring: p.spring,
      inner: 0.20, thickness: 0.055, depth: 0.065, axis: 'z', face: p.faceRoom, dir: p.dirRoom, center: p.cx, steps: 10,
    });
    addKeystone(ctx, {
      axis: 'z', lateral: p.cx, face: p.faceRoom, dir: p.dirRoom,
      apex: p.spring + p.rise, depthProud: 0.125, w: 0.22, h: 0.40,
    });
    addThreshold(ctx, { axis: 'z', center: p.cx, wallCenter: p.side * 3.3, width: p.halfW * 2 });
  }
  buildArchPortal(ctx);
}

// Арка в зимний сад (восток галереи, ось X): колонны и кольца с обеих сторон стены.
function buildArchPortal(ctx) {
  const spring = 1.5, halfW = 1.3, rise = 1.3;
  const faceHall = 10.85, faceOrg = 11.15;
  for (const s of [-1, 1]) {
    addEngagedColumn(ctx, {
      axis: 'x', lateral: s * 1.58, face: faceHall, dir: -1, spring, collide: true, tag: 'column:hall-arch',
    });
  }
  addArchBand(ctx, {
    material: 'stone', style: 'round', halfW, rise, spring, inner: 0, thickness: 0.24,
    depth: 0.15, axis: 'x', face: faceHall, dir: -1, center: 0, steps: 10,
  });
  addArchBand(ctx, {
    material: 'stoneLight', style: 'round', halfW, rise, spring, inner: 0.24, thickness: 0.065,
    depth: 0.105, axis: 'x', face: faceHall, dir: -1, center: 0, steps: 10,
  });
  addKeystone(ctx, {
    axis: 'x', lateral: 0, face: faceHall, dir: -1, apex: spring + rise, depthProud: 0.21, w: 0.27, h: 0.48,
  });
  // Со стороны сада: наличники и кольцо поменьше.
  addJambPair(ctx, {
    axis: 'x', face: faceOrg, dir: 1, center: 0, halfW, spring, width: 0.18, depth: 0.085, baseH: 0.16,
  });
  addArchBand(ctx, {
    material: 'stone', style: 'round', halfW, rise, spring, inner: 0, thickness: 0.20,
    depth: 0.085, axis: 'x', face: faceOrg, dir: 1, center: 0, steps: 10,
  });
  addArchBand(ctx, {
    material: 'stoneLight', style: 'round', halfW, rise, spring, inner: 0.20, thickness: 0.055,
    depth: 0.065, axis: 'x', face: faceOrg, dir: 1, center: 0, steps: 10,
  });
  addKeystone(ctx, {
    axis: 'x', lateral: 0, face: faceOrg, dir: 1, apex: spring + rise, depthProud: 0.125, w: 0.22, h: 0.40,
  });
  addThreshold(ctx, { axis: 'x', center: 0, wallCenter: 11.0, width: halfW * 2 });
}

// ============================================================================
// 5. Отделка стен: плинтусы, дубовые панели, карнизы, подзоры
// ============================================================================

// Вырезать из отрезка [from,to] запрещённые интервалы (проёмы, колонны).
function subtractGaps(from, to, gaps) {
  let segs = [[from, to]];
  for (const [g0, g1] of gaps || []) {
    const next = [];
    for (const [a, b] of segs) {
      if (g1 <= a || g0 >= b) { next.push([a, b]); continue; }
      if (g0 > a) next.push([a, g0]);
      if (g1 < b) next.push([g1, b]);
    }
    segs = next;
  }
  return segs.filter(([a, b]) => b - a > 0.06);
}

// Коробка на стене: axis:'z' — вдоль X на плоскости z=at; axis:'x' — вдоль Z на плоскости x=at.
// dir — нормаль в помещение; a..b — диапазон вдоль стены; y0..y1 — низ/верх; depth — выступ.
function wallBox(ctx, mat, axis, at, dir, a, b, y0, y1, depth, extraPerp = 0) {
  const len = b - a, h = y1 - y0;
  const perp = at + dir * (depth / 2 + extraPerp);
  const uv = [len / 2, h / 2];
  if (axis === 'z') ctx.kit.box(mat, len, h, depth, (a + b) / 2, (y0 + y1) / 2, perp, { uv });
  else ctx.kit.box(mat, depth, h, len, perp, (y0 + y1) / 2, (a + b) / 2, { uv });
}

// Прогоны отделки по стенам. style: 'wood' — плинтус + панели до ~1.1 м + карниз;
// 'stone' — каменный цоколь + карниз. gaps — вырезы под порталы/колонны (только для низа).
const TRIM_RUNS = [
  // --- Галерея ---
  { room: 'hall', axis: 'z', at: -3.15, dir: 1, from: -11.0, to: 10.85, gaps: [[-8.94, -5.46], [-1.06, 1.06], [5.46, 8.94]], style: 'wood', panel: 'wood', crown: 'woodDark' },
  { room: 'hall', axis: 'z', at: 3.15, dir: -1, from: -11.0, to: 10.85, gaps: [[-8.94, -5.46], [5.46, 8.94]], style: 'wood', panel: 'wood', crown: 'woodDark' },
  { room: 'hall', axis: 'x', at: -11.0, dir: 1, from: -3.15, to: 3.15, gaps: [[-1.86, 1.86]], style: 'wood', panel: 'wood', crown: 'woodDark' },
  { room: 'hall', axis: 'x', at: 10.85, dir: -1, from: -3.15, to: 3.15, gaps: [[-1.88, 1.88]], style: 'wood', panel: 'wood', crown: 'woodDark' },
  // --- Библиотека ---
  { room: 'library', axis: 'z', at: -3.45, dir: -1, from: -11.8, to: -2.6, gaps: [[-8.74, -5.66]], style: 'wood', panel: 'wood', crown: 'woodDark' },
  { room: 'library', axis: 'x', at: -11.8, dir: 1, from: -13.8, to: -3.45, gaps: [], style: 'wood', panel: 'wood', crown: 'woodDark' },
  { room: 'library', axis: 'z', at: -13.8, dir: 1, from: -11.8, to: -2.6, gaps: [], style: 'wood', panel: 'wood', crown: 'woodDark' },
  { room: 'library', axis: 'x', at: -2.6, dir: -1, from: -13.8, to: -3.45, gaps: [], style: 'wood', panel: 'wood', crown: 'woodDark' },
  // --- Трапезная ---
  { room: 'dining', axis: 'z', at: 3.45, dir: 1, from: -11.8, to: -2.6, gaps: [[-8.74, -5.66]], style: 'wood', panel: 'woodRed', crown: 'woodDark' },
  { room: 'dining', axis: 'x', at: -11.8, dir: 1, from: 3.45, to: 13.2, gaps: [], style: 'wood', panel: 'woodRed', crown: 'woodDark' },
  { room: 'dining', axis: 'z', at: 13.2, dir: -1, from: -11.8, to: -2.6, gaps: [], style: 'wood', panel: 'woodRed', crown: 'woodDark' },
  { room: 'dining', axis: 'x', at: -2.6, dir: -1, from: 3.45, to: 13.2, gaps: [[10.42, 11.98]], style: 'wood', panel: 'woodRed', crown: 'woodDark' },
  // --- Кухня ---
  { room: 'kitchen', axis: 'z', at: 3.45, dir: 1, from: 2.6, to: 11.8, gaps: [[5.66, 8.74]], style: 'stone', base: 'stone', crown: 'woodDark' },
  { room: 'kitchen', axis: 'x', at: 2.6, dir: 1, from: 3.45, to: 13.2, gaps: [[3.84, 5.4]], style: 'stone', base: 'stone', crown: 'woodDark' },
  { room: 'kitchen', axis: 'z', at: 13.2, dir: -1, from: 2.6, to: 11.8, gaps: [], style: 'stone', base: 'stone', crown: 'woodDark' },
  { room: 'kitchen', axis: 'x', at: 11.8, dir: -1, from: 3.45, to: 13.2, gaps: [[8.18, 11.48]], style: 'stone', base: 'stone', crown: 'woodDark' },
  // --- Часовня ---
  { room: 'chapel', axis: 'z', at: -3.45, dir: -1, from: 2.6, to: 11.8, gaps: [[5.46, 8.94]], style: 'stone', base: 'mossStone', crown: 'stone' },
  { room: 'chapel', axis: 'x', at: 2.6, dir: 1, from: -14.6, to: -3.45, gaps: [[-5.87, -5.33], [-8.37, -7.83], [-10.87, -10.33], [-13.37, -12.83]], style: 'stone', base: 'mossStone', crown: 'stone' },
  { room: 'chapel', axis: 'z', at: -14.6, dir: 1, from: 2.6, to: 11.8, gaps: [], style: 'stone', base: 'mossStone', crown: 'stone' },
  { room: 'chapel', axis: 'x', at: 11.8, dir: -1, from: -14.6, to: -3.45, gaps: [[-5.87, -5.33], [-8.37, -7.83], [-10.87, -10.33], [-13.37, -12.83]], style: 'stone', base: 'mossStone', crown: 'stone' },
];

const CEILING_Y = { hall: 4.2, library: 3.9, dining: 4.0, kitchen: 3.6, chapel: 5.0 };

export function buildTrim(ctx) {
  for (const run of TRIM_RUNS) {
    const { axis, at, dir } = run;
    const segs = subtractGaps(run.from, run.to, run.gaps);
    const ceil = CEILING_Y[run.room] || 4.0;
    if (run.style === 'wood') {
      for (const [a, b] of segs) {
        // Плинтус и его скос.
        wallBox(ctx, 'woodDark', axis, at, dir, a, b, 0.0, 0.17, 0.055);
        wallBox(ctx, 'woodDark', axis, at, dir, a, b, 0.17, 0.205, 0.07);
        // Дубовая обшивка: подложка + филёнки.
        wallBox(ctx, 'woodDark', axis, at, dir, a, b, 0.17, 1.02, 0.035);
        const len = b - a;
        const count = Math.max(1, Math.round(len / 1.05));
        const step = len / count;
        for (let i = 0; i < count; i++) {
          const pw = step - 0.26;
          if (pw < 0.3) continue;
          const c = a + (i + 0.5) * step;
          wallBox(ctx, run.panel || 'wood', axis, at, dir, c - pw / 2, c + pw / 2, 0.285, 0.915, 0.034, 0.035);
          // Внутренний выступ филёнки для игры света.
          wallBox(ctx, run.panel || 'wood', axis, at, dir, c - pw / 2 + 0.07, c + pw / 2 - 0.07, 0.36, 0.84, 0.022, 0.069);
        }
        // Верхний поясок и карниз обшивки.
        wallBox(ctx, 'woodDark', axis, at, dir, a, b, 1.02, 1.105, 0.10);
        wallBox(ctx, 'woodLight', axis, at, dir, a, b, 1.015, 1.045, 0.112);
      }
      // Карниз под потолком — сплошняком (порталы и окна его не задевают).
      wallBox(ctx, run.crown || 'woodDark', axis, at, dir, run.from, run.to, ceil - 0.13, ceil, 0.11);
      wallBox(ctx, 'woodLight', axis, at, dir, run.from, run.to, ceil - 0.155, ceil - 0.13, 0.075);
    } else {
      const hBase = run.room === 'chapel' ? 0.24 : 0.20;
      for (const [a, b] of segs) {
        wallBox(ctx, run.base || 'stone', axis, at, dir, a, b, 0.0, hBase, 0.075);
        wallBox(ctx, 'stoneLight', axis, at, dir, a, b, hBase, hBase + 0.045, 0.095);
      }
      wallBox(ctx, run.crown || 'stone', axis, at, dir, run.from, run.to, ceil - 0.14, ceil, 0.115);
      wallBox(ctx, 'stoneLight', axis, at, dir, run.from, run.to, ceil - 0.175, ceil - 0.14, 0.075);
    }
  }
}

// ============================================================================
// 6. Окна: лунные витражи-ланцеты и большой витраж часовни
// ============================================================================

// Мягкое свечение (спрайт), которое чуть «дышит» в update. Не является огнём.
function addSoftGlow(ctx, x, y, z, size, opacity, kind = 'warm', speed = 0.9) {
  const sprite = createGlow(ctx.mats, x, y, z, size, opacity, kind);
  if (!sprite || !sprite.material) return null;
  ctx.dynamic.add(sprite);
  ctx.softGlows.push({ sprite, baseOpacity: opacity, speed, phase: ctx.softGlows.length * 1.37 + 0.4 });
  return sprite;
}

// Плоскость стекла внутри толщи стены (ближе к наружной грани), смотрит в комнату.
function addGlazingPlane(ctx, w, o) {
  const { kit } = ctx;
  const totalH = (o.spring - o.sill) + o.rise;
  const pw = w.halfW * 2 + w.extra, ph = totalH + w.extra;
  const yc = o.sill + totalH / 2;
  const perp = o.face - o.dir * (o.thickness - 0.07);
  if (o.axis === 'x') {
    // Стена в плоскости XY (z=face): центр — мировой x, perp — мировой z.
    kit.plane(w.material, pw, ph, o.center, yc, perp, { ry: o.dir > 0 ? 0 : Math.PI });
  } else {
    // Стена в плоскости ZY (x=face): perp — мировой x, центр — мировой z.
    kit.plane(w.material, pw, ph, perp, yc, o.center, { ry: o.dir > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  return { yc, totalH };
}

// Каменное обрамление окна на внутреннем лице стены: наличники, архивольт, подоконник.
function addWindowDressing(ctx, o, heavy) {
  const { kit } = ctx;
  const t1 = heavy ? 0.22 : 0.15, t2 = heavy ? 0.07 : 0.055;
  const d1 = heavy ? 0.105 : 0.07, d2 = heavy ? 0.085 : 0.055;
  // Окно описывает ось как «стена вдоль X» (axis:'x', лицо z=face) или «вдоль Z» (axis:'z', лицо x=face).
  // Помощники арок/наличников используют обратную конвенцию: axis — ось нормали стены ('z' → z=face, 'x' → x=face).
  const hAxis = o.axis === 'x' ? 'z' : 'x';
  // Боковые камни наличника — только от подоконника до пяты арки (ниже окна стена свободна).
  const jw = heavy ? 0.20 : 0.145;
  const jh = o.spring - o.sill;
  for (const s of [-1, 1]) {
    const lat = o.center + s * (o.halfW + jw / 2);
    if (o.axis === 'x') kit.box('stone', jw, jh, d1, lat, o.sill + jh / 2, o.face + o.dir * d1 / 2, { uv: [jw / 2, jh / 2] });
    else kit.box('stone', d1, jh, jw, o.face + o.dir * d1 / 2, o.sill + jh / 2, lat, { uv: [jw / 2, jh / 2] });
  }
  addArchBand(ctx, {
    material: 'stone', style: 'gothic', halfW: o.halfW, rise: o.rise, spring: o.spring,
    inner: 0, thickness: t1, depth: d1, axis: hAxis, face: o.face, dir: o.dir, center: o.center, steps: 10,
  });
  addArchBand(ctx, {
    material: 'stoneLight', style: 'gothic', halfW: o.halfW, rise: o.rise, spring: o.spring,
    inner: t1, thickness: t2, depth: d2, axis: hAxis, face: o.face, dir: o.dir, center: o.center, steps: 10,
  });
  addKeystone(ctx, {
    axis: hAxis, lateral: o.center, face: o.face, dir: o.dir, apex: o.spring + o.rise,
    depthProud: d1 + 0.035, w: heavy ? 0.26 : 0.18, h: heavy ? 0.44 : 0.30, offsetY: heavy ? 0.19 : 0.12,
  });
  // Подоконная плита.
  const sw = o.halfW * 2 + (heavy ? 0.52 : 0.36);
  const yS = o.sill - 0.05;
  const perpS = o.face + o.dir * 0.11;
  if (o.axis === 'x') {
    // Стена вдоль X (z=face): подоконник тянется по X (центр — мировой x).
    boxUV(kit, 'stoneLight', sw, 0.10, 0.25, o.center, yS, perpS, { uv: [sw / 2, 0.125] });
    boxUV(kit, 'stone', sw * 0.9, 0.07, 0.20, o.center, yS - 0.08, o.face + o.dir * 0.085, { uv: [sw * 0.45, 0.10] });
  } else {
    // Стена вдоль Z (x=face): подоконник тянется по Z (центр — мировой z).
    boxUV(kit, 'stoneLight', 0.25, 0.10, sw, perpS, yS, o.center, { uv: [0.125, sw / 2] });
    boxUV(kit, 'stone', 0.20, 0.07, sw * 0.9, o.face + o.dir * 0.085, yS - 0.08, o.center, { uv: [0.10, sw * 0.45] });
  }
}

export function buildWindows(ctx) {
  const { kit } = ctx;
  for (const w of ctx.windows) {
    const stained = w.kind === 'stained';
    if (stained) {
      // Большой витраж часовни: 2.6×3.9 в стрельчатом проёме северной стены.
      addGlazingPlane(ctx, { material: 'stainedGlass', halfW: w.halfW, extra: 0.20 }, w);
      addWindowDressing(ctx, w, true);
      // Железные переплёты-связки перед стеклом (в толще откоса, на 6 см позади лица стены).
      for (const y of [1.75, 2.55, 3.35, 4.05]) {
        const perp = w.face - w.dir * 0.06;
        kit.box('metal', w.halfW * 2 - 0.12, 0.035, 0.035, w.center, y, perp, { uv: [w.halfW, 0.02] });
      }
      kit.box('metal', 0.045, (w.spring - w.sill) + w.rise * 0.72 - 0.2, 0.04, w.center, w.sill + 1.65, w.face - w.dir * 0.065, { uv: [0.02, 1.6] });
      // Холодное и тёплое свечение вокруг витража.
      addSoftGlow(ctx, w.center - 0.9, 2.55, w.face + w.dir * 0.55, 3.6, 0.14, 'cold', 0.55);
      addSoftGlow(ctx, w.center + 0.75, 3.25, w.face + w.dir * 0.6, 3.2, 0.13, 'cold', 0.72);
      addSoftGlow(ctx, w.center, 2.95, w.face + w.dir * 0.75, 4.6, 0.12, 'cold', 0.64);
      addSoftGlow(ctx, w.center - 0.55, 2.1, w.face + w.dir * 0.7, 1.9, 0.15, 'warm', 1.1);
      addSoftGlow(ctx, w.center + 0.7, 3.65, w.face + w.dir * 0.72, 1.7, 0.13, 'warm', 1.35);
    } else {
      addGlazingPlane(ctx, { material: 'windowMoon', halfW: w.halfW, extra: 0.17 }, w);
      addWindowDressing(ctx, w, false);
      // Холодный лунный ореол перед окном.
      const totalH = (w.spring - w.sill) + w.rise;
      const gx = w.axis === 'x' ? w.center : w.face + w.dir * 0.34;
      const gz = w.axis === 'x' ? w.face + w.dir * 0.34 : w.center;
      addSoftGlow(ctx, gx, w.sill + totalH * 0.52, gz, 1.55, 0.17, 'cold', 0.8);
    }
  }
}

// ============================================================================
// 7. Светильники: люстры, подвесные фонари, бра, канделябры, лампада
// ============================================================================

// Огонь + ореол + запись для мерцания в update.
export function addFlame(ctx, x, y, z, scale = 1, glowSize = 0.62, glowOpacity = 0.6, strength = 1) {
  const flame = createFlame(ctx.mats, x, y, z, scale);
  const glow = createGlow(ctx.mats, x, y + 0.075 * scale, z, glowSize, glowOpacity, 'warm');
  ctx.dynamic.add(glow);
  ctx.dynamic.add(flame);
  ctx.flames.push({
    flame, glow, strength,
    phase: 0.6 + ctx.flames.length * 1.618,
  });
  return flame;
}

// Кованая цепь из переплетённых звеньев между точками (x, topY) и (x, bottomY).
function addChain(ctx, x, z, topY, bottomY, linkR = 0.043) {
  const { kit } = ctx;
  const len = Math.max(0.12, topY - bottomY);
  const n = Math.max(2, Math.round(len / (linkR * 1.9)));
  for (let i = 0; i < n; i++) {
    const y = topY - (i + 0.5) * (len / n);
    if (i % 2 === 0) kit.torus('metal', linkR, 0.011, x, y, z, { ry: Math.PI / 2, radial: 4, tubular: 8 });
    else kit.torus('metal', linkR, 0.011, x, y, z, { rx: Math.PI / 2, radial: 4, tubular: 8 });
  }
}

// Кольцевая люстра: цепь, ступица, обод, спицы, свечи с огнём и мягким ореолом.
function addChandelier(ctx, o) {
  const { kit } = ctx;
  const { x, z, topY, hubY } = o;
  const R = o.radius ?? 0.62;
  const n = o.candles ?? 6;
  const hubTop = hubY + 0.36;
  addChain(ctx, x, z, topY - 0.02, hubTop, 0.046);
  // Ступица, фигурный шпиндель и подвеска.
  kit.cyl('metal', 0.045, 0.07, 0.32, x, hubY + 0.20, z, { seg: 8 });
  kit.torus('stoneLight', 0.075, 0.028, x, hubTop, z, { rx: Math.PI / 2, radial: 4, tubular: 10 });
  kit.sphere('metal', 0.075, x, hubY + 0.09, z, { ws: 8, hs: 6 });
  kit.cyl('brass', 0.085, 0.028, 0.17, x, hubY - 0.055, z, { seg: 8 });
  kit.sphere('brass', 0.058, x, hubY - 0.165, z, { ws: 8, hs: 6 });
  // Обод и спицы.
  kit.torus('metal', R, 0.034, x, hubY, z, { rx: Math.PI / 2, radial: 6, tubular: 26 });
  kit.torus('brass', R * 0.86, 0.015, x, hubY + 0.035, z, { rx: Math.PI / 2, radial: 4, tubular: 22 });
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4;
    kit.beam('metal', x + Math.cos(a) * 0.06, hubY + 0.02, z + Math.sin(a) * 0.06, x + Math.cos(a) * (R - 0.02), hubY, z + Math.sin(a) * (R - 0.02), 0.026);
  }
  // Свечи на ободе.
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (o.angle0 ?? 0.26);
    const cx = x + Math.cos(a) * R;
    const cz = z + Math.sin(a) * R;
    // Небольшая чашечка-розетка и свеча.
    kit.cyl('brass', 0.082, 0.052, 0.038, cx, hubY + 0.07, cz, { seg: 8 });
    kit.torus('metal', 0.082, 0.014, cx, hubY + 0.09, cz, { rx: Math.PI / 2, radial: 4, tubular: 10 });
    kit.cyl('candleWax', 0.027, 0.032, 0.17, cx, hubY + 0.17, cz, { seg: 7 });
    addFlame(ctx, cx, hubY + 0.258, cz, 0.95, 0.6, 0.5, 0.95);
  }
  // Общий тёплый ореол люстры (только спрайт, не источник света).
  addSoftGlow(ctx, x, hubY + 0.22, z, R * 3.1, 0.16, 'warm', 1.9);
}

// Подвесной кованый фонарь со стеклянным корпусом и свечой внутри.
export function addHangingLantern(ctx, o) {
  const { kit } = ctx;
  const { x, z, topY } = o;
  const bodyY = o.bodyY ?? 2.72;
  const s = o.size ?? 1;
  const top = bodyY + 0.30 * s;
  addChain(ctx, x, z, topY - 0.02, top + 0.06, 0.04);
  // Дужка и крышка.
  kit.torus('metal', 0.075 * s, 0.02, x, top + 0.08, z, { radial: 4, tubular: 10 });
  kit.cone('metal', 0.19 * s, 0.16 * s, x, top + 0.01, z, { seg: 6 });
  kit.cyl('metal', 0.21 * s, 0.21 * s, 0.035, x, top - 0.075 * s, z, { seg: 6 });
  // Стеклянный корпус (шестигранный) и нижняя чаша с фиалом.
  kit.cyl('glass', 0.15 * s, 0.115 * s, 0.30 * s, x, bodyY, z, { seg: 6, open: true });
  kit.cyl('metal', 0.125 * s, 0.07 * s, 0.07 * s, x, bodyY - 0.185 * s, z, { seg: 6 });
  kit.cyl('brass', 0.045 * s, 0.02 * s, 0.09 * s, x, bodyY - 0.26 * s, z, { seg: 6 });
  // Рёбра клетки.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const r = 0.15 * s;
    kit.beam('metal', x + Math.cos(a) * r, bodyY + 0.15 * s, z + Math.sin(a) * r, x + Math.cos(a) * r * 0.83, bodyY - 0.165 * s, z + Math.sin(a) * r * 0.83, 0.022);
  }
  // Свеча и огонь внутри.
  kit.cyl('candleWax', 0.032 * s, 0.038 * s, 0.17 * s, x, bodyY - 0.07 * s, z, { seg: 7 });
  addFlame(ctx, x, bodyY + 0.025 * s, z, 0.95 * s, 0.8 * s, 0.56, 0.9);
  addSoftGlow(ctx, x, bodyY, z, 2.3 * s, 0.15, 'warm', 1.7);
}

// Настенное бра (один рожок): железный кронштейн, чашечка, свеча, огонь и ореол.
// (x,y,z) — точка на лице стены; (nx,nz) — единичная нормаль в помещение.
export function addSconce(ctx, o) {
  const { kit } = ctx;
  const nx = o.nx, nz = o.nz;
  const tx = -nz, tz = nx;
  const y = o.y ?? 2.15;
  const ry = Math.atan2(nx, nz);
  const bx = o.x, bz = o.z;
  const scale = o.scale ?? 1;
  // Точка в локальных координатах кронштейна: lx — вдоль стены, ly — вверх, lz — в комнату.
  const P = (lx, ly, lz) => [bx + tx * lx + nx * lz, y + ly, bz + tz * lx + nz * lz];
  // Задняя пластина.
  const [px, py, pz] = P(0, 0.02, 0.022);
  boxUV(kit, 'metal', nx !== 0 ? 0.04 : 0.15, 0.40, nx !== 0 ? 0.15 : 0.04, px, py, pz);
  kit.crystal('brass', 0.05, 0.10, ...P(0, 0.21, 0.035), { ry });
  kit.crystal('brass', 0.05, 0.10, ...P(0, -0.17, 0.035), { ry });
  // Кронштейн-косая подпора и полка.
  const a0 = P(0, -0.04, 0.04), a1 = P(0, -0.12, 0.28);
  kit.beam('metal', a0[0], a0[1], a0[2], a1[0], a1[1], a1[2], 0.036);
  const b0 = P(0, -0.24, 0.04), b1 = P(0, -0.125, 0.22);
  kit.beam('metal', b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], 0.028);
  kit.torus('metal', 0.065, 0.018, ...P(0, -0.155, 0.135), { ry: Math.PI / 2, rx: 0, rz: 0, radial: 4, tubular: 10 });
  // Чашечка и свеча.
  kit.cyl('brass', 0.095 * scale, 0.055 * scale, 0.046, ...P(0, -0.065, 0.28), { seg: 9 });
  kit.torus('metal', 0.092 * scale, 0.016, ...P(0, -0.045, 0.28), { rx: Math.PI / 2, radial: 4, tubular: 10 });
  kit.cyl('candleWax', 0.03 * scale, 0.037 * scale, 0.19 * scale, ...P(0, 0.045 * scale, 0.28), { seg: 7 });
  const [fx, fy, fz] = P(0, 0.14 * scale, 0.28);
  addFlame(ctx, fx, fy, fz, 0.95 * scale, 0.72 * scale, 0.56, 0.95);
  addSoftGlow(ctx, fx, fy + 0.04, fz, 1.45 * scale, 0.15, 'warm', 1.3);
}

// Напольный канделябр о трёх свечах (часовня, по сторонам алтаря).
function addCandelabrum(ctx, x, z) {
  const { kit, colliders } = ctx;
  // Основание и стойка.
  kit.cyl('metal', 0.20, 0.26, 0.055, x, 0.028, z, { seg: 8 });
  kit.cyl('metal', 0.11, 0.18, 0.07, x, 0.09, z, { seg: 8 });
  kit.cyl('metal', 0.032, 0.048, 1.36, x, 0.80, z, { seg: 8 });
  kit.sphere('metal', 0.075, x, 0.46, z, { ws: 8, hs: 6 });
  kit.sphere('metal', 0.065, x, 1.05, z, { ws: 8, hs: 6 });
  kit.torus('brass', 0.07, 0.02, x, 1.44, z, { rx: Math.PI / 2, radial: 4, tubular: 10 });
  // Три ветви: центральная и две боковые вдоль оси X.
  const tips = [[0, 1.62, 0], [-0.27, 1.54, 0], [0.27, 1.54, 0]];
  for (const [dx, ty, dz] of tips) {
    if (dx !== 0) kit.beam('metal', x, 1.38, z, x + dx, ty - 0.07, z + dz, 0.032);
    kit.cyl('brass', 0.08, 0.045, 0.04, x + dx, ty - 0.065, z + dz, { seg: 8 });
    kit.cyl('candleWax', 0.028, 0.034, 0.18, x + dx, ty + 0.035, z + dz, { seg: 7 });
    addFlame(ctx, x + dx, ty + 0.13, z + dz, 0.92, 0.62, 0.52, 0.9);
  }
  addCollider(colliders, x - 0.25, x + 0.25, z - 0.25, z + 0.25, 'column:chapel-candelabrum');
}

// Лампада на цепи перед алтарём: красное стекло, маленький огонь.
function addSanctuaryLamp(ctx, x, z, topY, bodyY) {
  const { kit } = ctx;
  addChain(ctx, x, z, topY - 0.02, bodyY + 0.24, 0.036);
  kit.torus('metal', 0.07, 0.018, x, bodyY + 0.24, z, { radial: 4, tubular: 10 });
  kit.cone('metal', 0.14, 0.12, x, bodyY + 0.16, z, { seg: 6 });
  kit.cyl('brass', 0.105, 0.105, 0.03, x, bodyY + 0.10, z, { seg: 6 });
  kit.cyl('accentRed', 0.075, 0.095, 0.19, x, bodyY, z, { seg: 6, open: true });
  kit.cyl('metal', 0.10, 0.06, 0.035, x, bodyY - 0.11, z, { seg: 6 });
  kit.cyl('brass', 0.035, 0.02, 0.07, x, bodyY - 0.16, z, { seg: 6 });
  kit.cyl('candleWax', 0.026, 0.03, 0.13, x, bodyY - 0.025, z, { seg: 7 });
  addFlame(ctx, x, bodyY + 0.05, z, 0.85, 0.66, 0.6, 0.85);
  addSoftGlow(ctx, x, bodyY + 0.06, z, 2.0, 0.16, 'warm', 1.5);
}

// Все огни и светильники замка. Координаты согласованы с props-командами.
export function buildFixtures(ctx) {
  // --- Галерея: две кольцевые люстры на балках ---
  addChandelier(ctx, { x: -7.2, z: 0.0, topY: 3.90, hubY: 3.12, radius: 0.64, candles: 6, angle0: 0.26 });
  addChandelier(ctx, { x: 5.8, z: 0.0, topY: 3.90, hubY: 3.12, radius: 0.64, candles: 6, angle0: 0.5 });
  // --- Галерея: бра на стенах (север z=-3.15, юг z=+3.15, запад x=-11.0) ---
  for (const x of [-5.15, 5.15, 9.5]) {
    addSconce(ctx, { x, y: 2.25, z: -3.15, nx: 0, nz: 1 });
    addSconce(ctx, { x, y: 2.25, z: 3.15, nx: 0, nz: -1 });
  }
  addSconce(ctx, { x: -11.0, y: 2.25, z: -2.35, nx: 1, nz: 0 });
  addSconce(ctx, { x: -11.0, y: 2.25, z: 2.55, nx: 1, nz: 0 });
  // --- Библиотека: фонарь над столом и бра на южной стене ---
  addHangingLantern(ctx, { x: -7.15, z: -7.85, topY: 3.9, bodyY: 2.74, size: 1.0 });
  for (const x of [-10.4, -4.2]) addSconce(ctx, { x, y: 2.06, z: -3.45, nx: 0, nz: -1 });
  // --- Трапезная: люстра над столом и бра на северной стене ---
  addChandelier(ctx, { x: -6.9, z: 8.1, topY: 3.72, hubY: 2.94, radius: 0.68, candles: 8, angle0: 0.2 });
  for (const x of [-10.4, -4.2]) addSconce(ctx, { x, y: 2.06, z: 3.45, nx: 0, nz: 1 });
  // --- Кухня: фонарь над столом и бра на северной стене ---
  addHangingLantern(ctx, { x: 6.8, z: 8.4, topY: 3.36, bodyY: 2.62, size: 0.98 });
  for (const x of [4.8, 9.7]) addSconce(ctx, { x, y: 2.0, z: 3.45, nx: 0, nz: 1 });
  // --- Часовня: канделябры у алтаря, лампада, бра на южной стене ---
  addCandelabrum(ctx, 4.85, -13.35);
  addCandelabrum(ctx, 9.55, -13.35);
  addSanctuaryLamp(ctx, 7.2, -12.2, 5.0, 3.62);
  for (const x of [4.9, 9.5]) addSconce(ctx, { x, y: 2.15, z: -3.45, nx: 0, nz: -1 });
  // --- Зимний сад: два фонаря на железных фермах ---
  addHangingLantern(ctx, { x: 13.8, z: 0.3, topY: 3.86, bodyY: 3.02, size: 0.92 });
  addHangingLantern(ctx, { x: 18.9, z: 0.3, topY: 3.86, bodyY: 3.02, size: 0.92 });
  // --- Кухня: тёплый отсвет очага у восточной стены (только спрайт) ---
  addSoftGlow(ctx, 11.25, 1.15, 9.85, 2.9, 0.13, 'warm', 1.25);
  // --- Холодные блики в стеклянной кровле сада ---
  addSoftGlow(ctx, 15.9, 4.1, -2.2, 3.4, 0.055, 'cold', 0.42);
  addSoftGlow(ctx, 17.2, 4.1, 1.7, 3.0, 0.05, 'cold', 0.36);
}

// ============================================================================
// 8. Единая точка входа
// ============================================================================

export function buildDecor(ctx) {
  buildPortals(ctx);
  buildTrim(ctx);
  buildWindows(ctx);
  buildFixtures(ctx);
}