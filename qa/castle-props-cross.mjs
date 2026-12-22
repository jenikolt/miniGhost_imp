import * as THREE from 'three';
import { createMaterials } from '../js/art/materials.js';
import { buildCastle } from '../js/world/castle.js';
const warnings = []; console.warn = (...a) => warnings.push(a.map(String).join(' '));
const mats = createMaterials({});
const castle = buildCastle(mats, {});
const modules = [['hall','props-hall.js','buildHallProps'], ['library','props-library.js','buildLibraryProps'], ['dining','props-dining.js','buildDiningProps'], ['kitchen','props-kitchen.js','buildKitchenProps'], ['chapel','props-chapel.js','buildChapelProps'], ['orangery','props-orangery.js','buildOrangeryProps']];
const all = { castle: castle.colliders }; const hotspots = [];
for (const [room, file, fn] of modules) { try { const m = await import('../js/world/' + file); const built = m[fn](mats, {}); all[room] = built.colliders || []; if (built.hotspots) hotspots.push(...built.hotspots); } catch (e) { console.log(room, 'BUILD FAILED:', e.message); } }
const overlap = (a, b) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.005 && Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > 0.005;
const zones = [ ['door:library', -8.4, -6.0, -3.62, -2.9], ['door:chapel', 6.0, 8.4, -3.62, -2.9], ['door:dining', -8.4, -6.0, 2.9, 3.62], ['door:kitchen', 6.0, 8.4, 2.9, 3.62], ['arch:orangery', 10.5, 11.5, -1.3, 1.3] ];
console.log('--- ПЕРЕКРЫТИЕ ЧИСТЫХ ЗОН ПРОЁМОВ (полоса стен ±0.45 м) ---');
for (const [zn, minX, maxX, minZ, maxZ] of zones) { const z = { minX, maxX, minZ, maxZ }; for (const [room, cols] of Object.entries(all)) { if (room === 'castle') continue; const hit = cols.filter((c) => overlap(c, z)); if (hit.length) console.log(' ', zn, '<-', room, hit.map((c) => c.tag + ' [' + [c.minX, c.maxX, c.minZ, c.maxZ].map((v) => +v.toFixed(2)).join(',') + ']').join('; ')); } }
console.log('--- ПЕРЕСЕЧЕНИЯ КОЛЛИЗИЙ ПРОПСОВ С МОИМИ КОЛОННАМИ/РЕСПОНДАМИ/КАНДЕЛЯБРАМИ ---');
const mine = castle.colliders.filter((c) => c.tag.startsWith('column:')); let nOverlap = 0;
for (const [room, cols] of Object.entries(all)) { if (room === 'castle') continue; for (const pc of cols) { for (const mc of mine) { if (overlap(pc, mc)) { nOverlap++; console.log(' ', room, pc.tag, '[' + [pc.minX, pc.maxX, pc.minZ, pc.maxZ].map(v=>+v.toFixed(2)).join(',') + ']', '×', mc.tag, '[' + [mc.minX, mc.maxX, mc.minZ, mc.maxZ].map(v=>+v.toFixed(2)).join(',') + ']'); } } } }
if (!nOverlap) console.log('  нет');
const ROOM_RECTS = {
  hall: [[-10.72, 10.57, -2.87, 2.87]],
  library: [[-11.52, -2.88, -13.52, -3.73]],
  dining: [[-11.52, -2.88, 3.73, 12.92]],
  kitchen: [[2.88, 11.52, 3.73, 12.92]],
  chapel: [[2.88, 11.52, -14.32, -3.73]],
  orangery: [[11.43, 20.32, -2.87, 2.87], [12.38, 20.32, -4.52, 4.52]],
};
const starts = { hall: [-8.65, 0.55], library: [-7.2, -4.3], dining: [-7.2, 4.3], kitchen: [7.2, 4.3], chapel: [7.2, -4.3], orangery: [12.5, 0.0] };
function inRoom(room, x, z) { return ROOM_RECTS[room].some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1); }
function blockedRoom(room, x, z, cols) { if (!inRoom(room, x, z)) return true; return cols.some((c) => x > c.minX - 0.28 && x < c.maxX + 0.28 && z > c.minZ - 0.28 && z < c.maxZ + 0.28); }
function bfs(room, cols, start, target, range) {
  const step = 0.11; const key = (i, j) => i * 10007 + j; const toI = (v) => Math.round(v / step);
  const si = toI(start[0]), sj = toI(start[1]); const tx = target[0], tz = target[1];
  if (blockedRoom(room, si * step, sj * step, cols)) return { ok: false, best: -1, startBlocked: true };
  const seen = new Set([key(si, sj)]); const q = [[si, sj]]; let best = Infinity, head = 0;
  while (head < q.length) {
    const [i, j] = q[head++]; const x = i * step, z = j * step; const d = Math.hypot(x - tx, z - tz); if (d < best) best = d; if (d <= range) return { ok: true, best: +d.toFixed(2) };
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj; const k = key(ni, nj); if (seen.has(k)) continue; seen.add(k); if (blockedRoom(room, ni * step, nj * step, cols)) continue; q.push([ni, nj]); }
  }
  return { ok: false, best: +best.toFixed(2) };
}
console.log('--- ДОСТИЖИМОСТЬ HOTSPOT-ТОЧЕК (BFS по полу, радиус 0.28, подойти ближе range-0.3) ---');
let bad = 0, done = 0;
for (const h of hotspots) { const room = h.room; const cols = (all.castle || []).concat(all[room] || []); if (!starts[room] || !ROOM_RECTS[room]) continue; done++; const range = Math.max(1.0, (h.range || 2.85) - 0.3); const r = bfs(room, cols, starts[room], [h.point[0], h.point[2]], range); if (!r.ok) { bad++; console.log('  НЕДОСТУПЕН?', room, h.id, 'point', h.point.map((v) => +Number(v).toFixed(2)), 'range', h.range || 2.85, 'best', r.best); } }
console.log('hotspots проверено:', done, '| недостижимых:', bad);
console.log('--- ПРОВЕРКА ПОДХОДА К ДВЕРЯМ И ЦЕНТРАМ КОМНАТ ---');
for (const room of Object.keys(starts)) { const cols = (all.castle || []).concat(all[room] || []); for (const [label, pt] of [['center', null]]) { } }
