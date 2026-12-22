// miniGhost · qa/castle-node-check.mjs — автономная проверка оболочки замка в Node (без браузера).
// Собирает castle.js с заглушками материалов, проверяет слияние, свет, коллизии, полы и утечки лучей.
import * as THREE from 'three';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCastle } from '../js/world/castle.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const warnings = []; const origWarn = console.warn.bind(console);
console.warn = (...a) => { warnings.push(a.map(String).join(' ')); };

function stubMaterials() {
  const lam = (color) => new THREE.MeshLambertMaterial({ color, fog: true });
  const bas = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
  const m = {
    wallStone: lam(0x59695d), wallStoneDark: lam(0x37443f), wallPlaster: lam(0xb3a283), wallPlasterGreen: lam(0x40584a),
    brick: lam(0x7c4a38), stoneFloor: lam(0x6a6e66), woodFloor: lam(0x6b4a2e), mossStone: lam(0x48594a),
    wood: lam(0x73482a), woodDark: lam(0x3c2517), woodLight: lam(0x97744a), woodRed: lam(0x64352a),
    metal: lam(0x2e3337), brass: lam(0xb38a42), stone: lam(0x7d8078), stoneLight: lam(0xa9aba0), whiteTile: lam(0xc9ccbc),
    candleWax: lam(0xe6d5ac), accentRed: lam(0x8a2f33), accentGold: lam(0xd8a557),
    rugBlue: new THREE.MeshBasicMaterial({ color: 0x334a70, fog: true }),
    windowMoon: bas(0x9fc4d0), stainedGlass: bas(0xc08040), ink: bas(0x101014),
    flameOuter: bas(0xff9b32), flameInner: bas(0xfff0b4), ember: bas(0xff5a1f),
    glowWarm: new THREE.SpriteMaterial({ color: 0xffc477, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    glowCold: new THREE.SpriteMaterial({ color: 0x86b7c7, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  };
  return m;
}

function rectsOverlap(a, b) { return Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.002 && Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > 0.002; }

const mats = stubMaterials();
const t0 = performance.now();
const castle = buildCastle(mats, {});
const buildMs = +(performance.now() - t0).toFixed(1);
castle.group.updateMatrixWorld(true);
const report = { checks: {}, stats: {}, warnings, leaks: [] };
const cols = castle.colliders;
const rooms = ['hall', 'library', 'dining', 'kitchen', 'chapel', 'orangery'];

// --- 1. Слияние статики по материалам ---
const merged = [];
castle.group.traverse((o) => { if (o.isMesh && o.name && o.name.startsWith('merged:')) merged.push(o); });
const trisByMat = {}; let totalTris = 0, totalVerts = 0;
for (const m of merged) {
  const g = m.geometry; const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  trisByMat[m.name.slice(7)] = Math.round(n); totalTris += Math.round(n); totalVerts += g.attributes.position.count;
}
report.stats.mergedByMaterial = trisByMat;
report.stats.totalTriangles = totalTris;
report.stats.totalVertices = totalVerts;
report.stats.mergedMeshes = merged.length;
report.stats.buildMs = buildMs;
report.checks.noMergeWarnings = warnings.length === 0;
const needMats = ['wallStone', 'wallStoneDark', 'wallPlaster', 'wallPlasterGreen', 'brick', 'stoneFloor', 'woodFloor', 'woodDark', 'wood', 'woodLight', 'woodRed', 'stone', 'stoneLight', 'mossStone', 'metal', 'brass', 'whiteTile', 'candleWax', 'glass', 'windowMoon', 'stainedGlass', 'rugBlue', 'accentRed', 'ink'];
report.stats.missingMerged = needMats.filter((k) => !trisByMat[k]);
report.checks.allMaterialsMerged = report.stats.missingMerged.length === 0;

// --- 2. Свет ---
const lights = castle.lights.rooms || {};
report.stats.lightKeys = Object.keys(lights);
report.checks.sixPointLights = report.stats.lightKeys.length === 6 && rooms.every((r) => lights[r] && lights[r].isPointLight === true);
report.checks.noShadows = rooms.every((r) => lights[r] && lights[r].castShadow === false);
report.checks.hallWarm = (() => { const c = lights.hall.color; return c.r > c.g && c.g > c.b; })();
report.checks.roomLightDistance = rooms.every((r) => lights[r].distance >= 8 && lights[r].distance <= 14);
report.checks.roomLightDecay = rooms.every((r) => lights[r].decay >= 1.6 && lights[r].decay <= 2.0);
const readLight = (r) => ({ i: +lights[r].intensity.toFixed(2), c: '#' + lights[r].color.getHexString() });
for (const r of rooms) { if (r !== 'hall') castle.setRoomLit(r, false, true); }
castle.update(0.016, 2.0, { x: 0, y: 0, z: 0 });
const unlit = {}; for (const r of rooms) unlit[r] = readLight(r);
for (const r of rooms) castle.setRoomLit(r, true, true);
castle.update(0.016, 2.0, { x: 0, y: 0, z: 0 });
const lit = {}; for (const r of rooms) lit[r] = readLight(r);
report.stats.unlit = unlit; report.stats.lit = lit;
report.stats.unlitRatio = {};
for (const r of rooms) report.stats.unlitRatio[r] = +(unlit[r].i / lit[r].i).toFixed(2);
report.checks.unlitRatio = rooms.every((r) => r === 'hall' || (report.stats.unlitRatio[r] >= 0.45 && report.stats.unlitRatio[r] <= 0.65));
// плавное зажжение
const smooth = (() => {
  castle.setRoomLit('library', false, true); const a = lights.library.intensity;
  castle.setRoomLit('library', true, false); castle.update(0.25, 3.0, null); const b = lights.library.intensity;
  for (let i = 0; i < 24; i++) castle.update(0.12, 3.0 + i * 0.12, null); const d = lights.library.intensity;
  castle.setRoomLit('library', false, false); for (let i = 0; i < 24; i++) castle.update(0.12, 6.0 + i * 0.12, null); const e = lights.library.intensity;
  castle.setRoomLit('library', true, true);
  const hallBefore = lights.hall.intensity; castle.setRoomLit('hall', false, true); const hallAfter = lights.hall.intensity;
  castle.setRoomLit('nope', true, true); castle.setRoomLit('library', true, true); castle.setRoomLit('library', true, true);
  return { a: +a.toFixed(2), b: +b.toFixed(2), d: +d.toFixed(2), e: +e.toFixed(2), hallBefore: +hallBefore.toFixed(2), hallAfter: +hallAfter.toFixed(2) };
})();
report.stats.smooth = smooth;
report.checks.setRoomLitSmooth = smooth.a < smooth.b && smooth.b < smooth.d && smooth.d > smooth.e && smooth.a < smooth.e && smooth.hallBefore === smooth.hallAfter;
for (const r of rooms) castle.setRoomLit(r, true, true);

// --- 3. Коллизии и проёмы ---
report.stats.colliders = cols.length;
const tags = {}; for (const c of cols) tags[c.tag] = (tags[c.tag] || 0) + 1;
report.stats.colliderTags = tags;
const clearZones = [
  { name: 'door:library', minX: -8.4, maxX: -6.0, minZ: -3.6, maxZ: -3.0 },
  { name: 'door:chapel', minX: 6.0, maxX: 8.4, minZ: -3.6, maxZ: -3.0 },
  { name: 'door:dining', minX: -8.4, maxX: -6.0, minZ: 3.0, maxZ: 3.6 },
  { name: 'door:kitchen', minX: 6.0, maxX: 8.4, minZ: 3.0, maxZ: 3.6 },
  { name: 'arch:orangery', minX: 10.6, maxX: 11.4, minZ: -1.3, maxZ: 1.3 },
];
report.checks.doorsClear = clearZones.every((z) => !cols.some((c) => rectsOverlap(c, z)));
report.checks.doorBlockers = clearZones.filter((z) => cols.some((c) => rectsOverlap(c, z))).map((z) => z.name);
const R = 0.28;
const pathClear = (pts) => pts.every(([x, z]) => !cols.some((c) => x > c.minX - R && x < c.maxX + R && z > c.minZ - R && z < c.maxZ + R));
const routes = {
  'hall-library': [[-7.2, 0.4], [-7.2, 1.6], [-7.2, 2.8], [-7.2, -2.6], [-7.2, -3.3], [-7.2, -4.0], [-7.2, -4.8]],
  'hall-dining': [[-7.2, -0.4], [-7.2, -1.6], [-7.2, -2.8], [-7.2, 2.6], [-7.2, 3.3], [-7.2, 4.0], [-7.2, 4.8]],
  'hall-chapel': [[7.2, -0.4], [7.2, -1.6], [7.2, -2.8], [7.2, -3.3], [7.2, -4.0], [7.2, -4.8]],
  'hall-kitchen': [[7.2, 0.4], [7.2, 1.6], [7.2, 2.8], [7.2, 3.3], [7.2, 4.0], [7.2, 4.8]],
  'hall-orangery': [[9.8, 0.0], [10.6, 0.0], [11.0, 0.0], [11.4, 0.0], [12.0, 0.0]],
  'orangery-fountain': [[12.0, 0.0], [14.5, 0.0], [15.4, 0.2]],
  'orangery-candle': [[12.0, 0.0], [14.2, -1.2], [15.3, -2.4], [16.0, -3.4], [17.0, -3.8], [18.55, -2.55]],
  'orangery-swing': [[12.0, 0.0], [13.0, 0.9], [13.4, 1.6], [14.05, 1.75]],
  'hall-chest': [[-8.65, 0.55], [-9.0, 1.2], [-9.0, 1.7]],
  'hall-fireplace': [[0.0, 0.0], [0.1, 2.2]],
  'chapel-altar': [[7.2, -4.0], [7.2, -11.6]],
};
report.stats.routes = {}; for (const [k, pts] of Object.entries(routes)) report.stats.routes[k] = pathClear(pts);
report.checks.routesClear = Object.values(report.stats.routes).every(Boolean);
// Коллизии должны покрывать полосу стен без щелей: проверяем точки на всех отрезках стен.
const wallProbe = [
  [-10.0, -3.2], [-5.5, -3.2], [0.0, -3.2], [9.0, -3.2], [10.5, 3.2], [5.0, 3.2], [-5.5, 3.2], [-10.0, 3.2],
  [-11.1, 0], [11.0, 2.5], [11.0, -2.5], [-11.9, -6.0], [-7.2, -13.9], [-2.5, -6.0], [-11.9, 8.0], [-7.2, 13.3], [-2.5, 8.0],
  [2.5, 8.0], [7.2, 13.3], [11.9, 8.0], [2.5, -8.0], [7.2, -14.7], [11.9, -8.0], [16.0, -4.9], [16.0, 4.9], [20.7, 0.0],
];
const wallCovered = (x, z) => cols.some((c) => x >= c.minX - 0.001 && x <= c.maxX + 0.001 && z >= c.minZ - 0.001 && z <= c.maxZ + 0.001);
report.stats.uncoveredWallProbe = wallProbe.filter(([x, z]) => !wallCovered(x, z));
report.checks.wallsCovered = report.stats.uncoveredWallProbe.length === 0;

// --- 4. Полы и утечки лучей ---
const ray = new THREE.Raycaster();
const meshOnly = merged.filter((m) => m.name !== 'merged:glass' || true);
const floorPts = [[-7.2, -3.3], [-6.4, -3.3], [-8.0, -3.3], [-7.2, 3.3], [-6.4, 3.3], [7.2, -3.3], [7.8, -3.3], [7.2, 3.3], [10.6, 0.0], [11.0, 0.0], [11.4, 0.0], [11.0, 0.8], [11.0, -0.8]];
report.stats.floorHits = [];
for (const [x, z] of floorPts) {
  ray.set(new THREE.Vector3(x, 1.0, z), new THREE.Vector3(0, -1, 0)); ray.far = 3;
  const hit = ray.intersectObjects(merged, false)[0];
  report.stats.floorHits.push({ x, z, y: hit ? +hit.point.y.toFixed(3) : null, mat: hit ? hit.object.name : null });
}
report.checks.floorsContinuous = report.stats.floorHits.every((h) => h.y !== null && h.y > -0.05 && h.y < 0.08);
const leakRay = new THREE.Raycaster(); leakRay.far = 30;
const origins = [
  ['hall-center', 0, 1.6, 0], ['hall-west', -8.6, 1.6, 0.5], ['hall-east', 8.6, 1.6, -0.4], ['hall-arch', 10.9, 1.5, 0],
  ['library', -7.2, 1.6, -8.6], ['library-nw', -10.8, 1.4, -12.6], ['library-se', -3.4, 1.9, -4.2],
  ['dining', -7.2, 1.6, 8.3], ['dining-sw', -10.6, 1.4, 12.1], ['dining-se', -3.4, 1.9, 12.0],
  ['kitchen', 7.2, 1.6, 8.3], ['kitchen-se', 10.6, 1.4, 12.0], ['kitchen-nw', 3.4, 1.5, 4.0],
  ['chapel', 7.2, 1.8, -9.0], ['chapel-nw', 3.4, 1.5, -13.4], ['chapel-se', 10.8, 1.5, -4.2], ['chapel-ne', 10.8, 4.2, -13.8],
  ['orangery', 16.2, 1.6, 0.2], ['orangery-ne', 19.6, 1.5, -3.9], ['orangery-se', 19.6, 1.5, 3.9], ['orangery-nw', 12.5, 1.5, -4.1], ['orangery-sw', 12.5, 1.5, 4.1], ['orangery-high', 16.2, 3.9, 0.0],
];
const N = 320; const golden = Math.PI * (3 - Math.sqrt(5)); const dirs = [];
for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2; const rad = Math.sqrt(Math.max(0, 1 - y * y)); const th = golden * i; dirs.push(new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad)); }
let leaks = 0; const missSample = {};
for (const [name, ox, oy, oz] of origins) {
  let miss = 0;
  for (const d of dirs) {
    leakRay.set(new THREE.Vector3(ox, oy, oz), d);
    const hits = leakRay.intersectObjects(merged, false);
    if (!hits.length) { leaks++; miss++; if (!missSample[name] && Object.keys(missSample).length < 16) missSample[name] = [+d.x.toFixed(2), +d.y.toFixed(2), +d.z.toFixed(2)]; }
  }
  if (miss) report.leaks.push({ from: name, miss, of: N });
}
report.stats.rays = origins.length * N; report.stats.leakRays = leaks; report.stats.missSample = missSample;
report.checks.noLeaks = leaks === 0;

// --- 5. API и размеры ---
report.checks.api = ['group', 'colliders', 'lights', 'setRoomLit', 'update'].every((k) => castle[k] !== undefined);
// Динамика: огни/спрайты в группе, их количество.
let sprites = 0, flameMeshes = 0, dynChildren = 0;
castle.group.traverse((o) => { if (o.isSprite) sprites++; });
const dyn = castle.group.children.find((c) => c.name === 'castle-dynamic');
if (dyn) { dynChildren = dyn.children.length; dyn.traverse((o) => { if (o.name === 'flame') flameMeshes++; }); }
report.stats.dynamic = { sprites, flames: flameMeshes, children: dynChildren };
report.checks.hasFlamesAndGlows = flameMeshes > 20 && sprites > 20;
// update не должен аллоцировать/падать при разных аргументах.
let updateOk = true; try { for (let i = 0; i < 40; i++) castle.update(0.016, i * 0.016, { x: Math.sin(i * 0.2) * 6, y: 0, z: 0.3 }); castle.update(0.016, 1, null); castle.update(NaN, undefined, undefined); } catch (e) { updateOk = false; report.stats.updateError = String(e); }
report.checks.updateSafe = updateOk;
report.ok = Object.values(report.checks).every((v) => v !== false);
await writeFile(path.join(HERE, 'castle-node-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ ok: report.ok, checks: report.checks, stats: { ...report.stats, routes: report.stats.routes, unlitRatio: report.stats.unlitRatio } }, null, 2));
console.log('LEAKS', JSON.stringify(report.leaks));
process.exit(report.ok ? 0 : 1);

