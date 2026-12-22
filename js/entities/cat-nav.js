// miniGhost · js/entities/cat-nav.js
// Навигация кота Уголька: граф опорных точек замка, проверка видимости и A*.
// Кот не проходит сквозь стены и крупную мебель: опорные точки — waypoints из CAT,
// центры дверных проёмов (DOORS) и добавочные узлы обхода (стол в библиотеке, фонтан и т.п.).
// Крупные препятствия взяты из зон docs/CONTRACT.md. Граф строится один раз при загрузке модуля.
//
// Экспорт:
//   NAV                          — { x: Float32Array, z: Float32Array, n, vis: Uint8Array }
//   navFree(x, z)                — свободна ли точка (комната с отступом от стен / проём, не мебель)
//   navClear(x1,z1,x2,z2,relax)  — прямая видимость (relax=true разрешает последние ~0.55 м)
//   createNavState()             — буферы маршрута и A* для одного кота
//   resetRoute(nav)              — сбросить текущий маршрут
//   planRoute(nav, sx, sz, tx, tz) — построить маршрут в фиксированный буфер (без аллокаций)
//   followRoute(nav, cat, tx, tz, speed, dt) — шагнуть по маршруту; вернуть дистанцию до цели
//
// Модуль не импортирует Three.js и ничего не рисует.

import { CAT, ROOMS, DOORS } from '../core/config.js';

const ROUTE_MAX = 48;

const NAV_INSET = 0.32;
const NAV_ROOMS = [];
for (const key of Object.keys(ROOMS)) NAV_ROOMS.push(ROOMS[key].bounds);
const NAV_DOOR_RECTS = DOORS.map((d) => d.axis === 'z'
  ? { minX: d.min + 0.2, maxX: d.max - 0.2, minZ: d.at - 0.5, maxZ: d.at + 0.5 }
  : { minX: d.at - 0.5, maxX: d.at + 0.5, minZ: d.min + 0.2, maxZ: d.max - 0.2 });
const NAV_DOOR_CENTERS = DOORS.map((d) => d.axis === 'z'
  ? { x: (d.min + d.max) / 2, z: d.at }
  : { x: d.at, z: (d.min + d.max) / 2 });
// Крупные препятствия из docs/CONTRACT.md (зоны, которые нельзя занимать).
const NAV_OBSTACLES = [
  [-1.6, 1.9, 2.65, 3.4], [-3.55, -2.15, -3.4, -2.5], [1.85, 3.05, -3.4, -2.35], [-10.05, -8.45, 1.75, 3.1],
  [-11.0, -10.55, 0.85, 2.45], [-8.45, -5.85, -8.75, -6.95], [-10.35, -9.55, -5.65, -4.75], [-11.5, -10.35, -9.3, -8.1],
  [-8.0, -5.8, 5.0, 10.2], [-11.5, -10.9, 6.3, 9.7], [4.95, 7.75, 7.95, 9.55], [10.8, 11.6, 8.5, 11.2],
  [9.3, 10.25, 10.05, 11.05], [5.35, 9.05, -14.15, -12.85], [10.35, 11.6, -10.25, -6.45], [3.55, 5.65, -11.95, -6.35],
  [8.65, 10.35, -11.95, -6.35], [14.6, 17.4, -1.25, 1.65], [13.35, 14.85, 2.05, 3.45], [18.25, 18.85, -3.6, -3.0],
];
// Дополнительные узлы: обход стола в библиотеке, центр часовни, дорожки вокруг фонтана.
const NAV_EXTRA = [
  [-7.2, -5.8], [-4.9, -5.9], [-4.6, -9.2], [-7.2, -9.8],
  [-9.4, 8.6], [10.2, 8.0], [7.2, -9.5],
  [12.6, 0.0], [13.0, 2.8], [15.9, 2.7], [19.1, 2.3], [19.2, -0.2], [15.8, -2.7], [13.0, -2.6],
];

// Свободна ли точка: внутри комнаты с отступом от стен или в дверном проёме, и не в мебели.
export function navFree(x, z) {
  let ok = false;
  for (let i = 0; i < NAV_ROOMS.length; i++) {
    const r = NAV_ROOMS[i];
    if (x > r.minX + NAV_INSET && x < r.maxX - NAV_INSET && z > r.minZ + NAV_INSET && z < r.maxZ - NAV_INSET) { ok = true; break; }
  }
  if (!ok) {
    for (let i = 0; i < NAV_DOOR_RECTS.length; i++) {
      const d = NAV_DOOR_RECTS[i];
      if (x > d.minX && x < d.maxX && z > d.minZ && z < d.maxZ) { ok = true; break; }
    }
  }
  if (!ok) return false;
  for (let i = 0; i < NAV_OBSTACLES.length; i++) {
    const o = NAV_OBSTACLES[i];
    if (x > o[0] && x < o[1] && z > o[2] && z < o[3]) return false;
  }
  return true;
}

// Прямая видимость между точками: шагаем вдоль отрезка и проверяем navFree.
// relaxEnd=true разрешает последние ~0.55 м (цель может стоять вплотную к стене/норе).
export function navClear(x1, z1, x2, z2, relaxEnd) {
  const dx = x2 - x1, dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return true;
  const usable = relaxEnd ? Math.max(0.05, dist - 0.55) : dist;
  const skip = relaxEnd ? Math.min(0.22, usable * 0.35) : 0;
  const steps = Math.max(1, Math.ceil((usable - skip) / 0.18));
  for (let i = 0; i <= steps; i++) {
    const d = skip + ((usable - skip) * i) / steps;
    const t = d / dist;
    if (!navFree(x1 + dx * t, z1 + dz * t)) return false;
  }
  return true;
}

// Граф опорных точек: waypoints кота + центры проёмов + добавочные узлы.
function buildNav() {
  const xs = [], zs = [];
  for (let i = 0; i < CAT.waypoints.length; i++) { xs.push(CAT.waypoints[i].x); zs.push(CAT.waypoints[i].z); }
  for (let i = 0; i < NAV_DOOR_CENTERS.length; i++) { xs.push(NAV_DOOR_CENTERS[i].x); zs.push(NAV_DOOR_CENTERS[i].z); }
  for (let i = 0; i < NAV_EXTRA.length; i++) { xs.push(NAV_EXTRA[i][0]); zs.push(NAV_EXTRA[i][1]); }
  const n = xs.length;
  const vis = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) {
    vis[i * n + i] = 1;
    for (let j = i + 1; j < n; j++) {
      if (navClear(xs[i], zs[i], xs[j], zs[j], false)) { vis[i * n + j] = 1; vis[j * n + i] = 1; }
    }
  }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs), n, vis };
}
const NAV = buildNav();

// --- Буферы маршрута и A* для одного кота ---------------------------------------------

export function createNavState() {
  return {
    routeX: new Float32Array(ROUTE_MAX),
    routeZ: new Float32Array(ROUTE_MAX),
    routeLen: 0, routeIdx: 0, routeTimer: 0, planX: 1e9, planZ: 1e9,
    g: new Float32Array(NAV.n),
    parent: new Int16Array(NAV.n),
    closed: new Uint8Array(NAV.n),
    rev: new Int16Array(NAV.n),
  };
}

export function resetRoute(nav) {
  nav.routeLen = 0; nav.routeIdx = 0; nav.routeTimer = 0;
  nav.planX = 1e9; nav.planZ = 1e9;
}

// A* по графу видимости. Если старт видит цель напрямую — маршрут из одной точки.
// Результат пишется в nav.routeX/routeZ; аллокаций во время вызова нет.
export function planRoute(nav, sx, sz, tx, tz) {
  const n = NAV.n;
  const g = nav.g, parent = nav.parent, closed = nav.closed;
  nav.routeLen = 0; nav.routeIdx = 0;
  for (let i = 0; i < n; i++) { g[i] = Infinity; parent[i] = -1; closed[i] = 0; }
  if (navClear(sx, sz, tx, tz, true)) {
    nav.routeX[0] = tx; nav.routeZ[0] = tz; nav.routeLen = 1; return;
  }
  // Стартовые узлы: все, что видны из текущей позиции кота.
  for (let i = 0; i < n; i++) {
    if (navClear(sx, sz, NAV.x[i], NAV.z[i], false)) {
      g[i] = Math.hypot(NAV.x[i] - sx, NAV.z[i] - sz);
      parent[i] = -2;
    }
  }
  let goal = -1;
  for (let iter = 0; iter < n; iter++) {
    let u = -1, uf = Infinity;
    for (let i = 0; i < n; i++) {
      if (closed[i] || g[i] === Infinity) continue;
      const f = g[i] + Math.hypot(NAV.x[i] - tx, NAV.z[i] - tz);
      if (f < uf) { uf = f; u = i; }
    }
    if (u < 0) break;
    closed[u] = 1;
    // Первый же узел, видящий цель, даёт оптимальный путь (эвристика — евклидова).
    if (navClear(NAV.x[u], NAV.z[u], tx, tz, true)) { goal = u; break; }
    for (let v = 0; v < n; v++) {
      if (closed[v] || !NAV.vis[u * n + v]) continue;
      const ng = g[u] + Math.hypot(NAV.x[v] - NAV.x[u], NAV.z[v] - NAV.z[u]);
      if (ng < g[v]) { g[v] = ng; parent[v] = u; }
    }
  }
  if (goal < 0) { nav.routeX[0] = tx; nav.routeZ[0] = tz; nav.routeLen = 1; return; }
  let cnt = 0;
  let cur = goal;
  while (cur >= 0 && cnt < n) { nav.rev[cnt++] = cur; cur = parent[cur]; }
  for (let i = cnt - 1; i >= 0; i--) {
    const idx = nav.rev[i];
    const nx = NAV.x[idx], nz = NAV.z[idx];
    if (nav.routeLen === 0 && Math.hypot(nx - sx, nz - sz) < 0.28) continue;
    if (nav.routeLen >= ROUTE_MAX - 2) break;
    nav.routeX[nav.routeLen] = nx; nav.routeZ[nav.routeLen] = nz; nav.routeLen++;
  }
  if (nav.routeLen < ROUTE_MAX - 1) { nav.routeX[nav.routeLen] = tx; nav.routeZ[nav.routeLen] = tz; nav.routeLen++; }
}

// Идти к (tx,tz) по маршруту. Перепланирование — не чаще ~2.5 раз/с и при сдвиге цели > 0.7 м.
// Мутирует cat.x / cat.z / cat._faceTarget / cat._moveSpeed; возвращает оставшуюся дистанцию.
export function followRoute(nav, cat, tx, tz, speed, dt) {
  nav.routeTimer -= dt;
  const goalMoved = Math.hypot(tx - nav.planX, tz - nav.planZ);
  if (nav.routeTimer <= 0 || goalMoved > 0.7) {
    planRoute(nav, cat.x, cat.z, tx, tz);
    nav.planX = tx; nav.planZ = tz; nav.routeTimer = 0.4;
  }
  let moved = 0;
  while (nav.routeIdx < nav.routeLen) {
    const rx = nav.routeX[nav.routeIdx], rz = nav.routeZ[nav.routeIdx];
    const dx = rx - cat.x, dz = rz - cat.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d <= 0.16) { nav.routeIdx++; continue; }
    const step = Math.min(d, speed * dt);
    cat.x += (dx / d) * step; cat.z += (dz / d) * step;
    cat._faceTarget = Math.atan2(dx, dz);
    moved = step;
    break;
  }
  if (moved === 0 && nav.routeIdx >= nav.routeLen) {
    const dx = tx - cat.x, dz = tz - cat.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 0.001) {
      const step = Math.min(d, speed * dt);
      cat.x += (dx / d) * step; cat.z += (dz / d) * step;
      cat._faceTarget = Math.atan2(dx, dz);
      moved = step;
    }
  }
  if (moved > 0 && dt > 0) cat._moveSpeed = Math.max(cat._moveSpeed, moved / dt);
  const ddx = tx - cat.x, ddz = tz - cat.z;
  return Math.sqrt(ddx * ddx + ddz * ddz);
}

