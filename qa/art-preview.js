// miniGhost · qa/art-preview.js
// Превью-стенд художника: контактный лист всех процедурных текстур и три 3D-диорамы,
// где материалы проверяются в реальном освещении Three.js (WebGL).
// Собирается esbuild в qa/art-preview.bundle.js (см. tools/art-qa.mjs) и работает по file://.
import * as THREE from 'three';
import { buildTextures, TILE_NAMES, UNIQUE_NAMES, EXTRA_NAMES } from '../js/art/textures.js';
import {
  createMaterials, materialsReport, validateMaterials, ALL_MATERIAL_KEYS, REQUIRED_MATERIAL_KEYS,
} from '../js/art/materials.js';

// ---- 1. Сборка текстур и материалов -----------------------------------------
const t0 = performance.now();
const textures = buildTextures();
const msTextures = performance.now() - t0;
const t1 = performance.now();
const materials = createMaterials(textures);
const msMaterials = performance.now() - t1;
const matReport = materialsReport(materials);
const validation = validateMaterials(materials, textures);

const GROUPS = [
  { id: 'tiles', title: 'Тайлы 64×64', note: 'Бесшовные (RepeatWrapping): кладка, штукатурка, дерево, металл, камень, ткань, бумага, книги', cols: 7, names: TILE_NAMES },
  { id: 'unique', title: 'Уникальные картинки', note: 'ClampToEdgeWrapping: ковры, окно с луной, витраж, портреты, шпалеры, зеркало, часы, ореол', cols: 7, names: UNIQUE_NAMES },
  { id: 'extra', title: 'Добавки сверх контракта', note: 'Роза-окно, ночная панорама, плющ (стена и лоза) и ковровая дорожка-тайл 48×96 (бесшовна по длине)', cols: 5, names: EXTRA_NAMES },
];
const ALPHA = new Set(['rugRed', 'rugGreen', 'rugBlue', 'clockFace', 'glow', 'ivy']); // прозрачные поля / alphaTest
const ZOOM = { glow: 6, clockFace: 4, moonSky: 2, rugRed: 2, rugGreen: 2, rugBlue: 2, rugRunner: 2, stainedGlass: 2, windowMoon: 3, tapestryA: 3, tapestryB: 3, roseWindow: 3 };
const zoomOf = (name) => ZOOM[name] || 3;

// Какие материалы используют каждую текстуру (по факту ссылок map).
const usersByTexture = new Map();
for (const m of Object.values(materials)) {
  if (!m.map) continue;
  const texName = String(m.map.name || '').replace(/^miniGhost:/, '');
  if (!usersByTexture.has(texName)) usersByTexture.set(texName, []);
  usersByTexture.get(texName).push(String(m.name || '').replace(/^mg:/, ''));
}

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }

// ---- 2. Контактный лист ------------------------------------------------------
const sheet = document.getElementById('sheet');
const statsHost = document.getElementById('stats');
const stats = [
  [Object.keys(textures).length, 'текстур'],
  [Object.keys(materials).length, 'материалов'],
  [validation.missing.length === 0 ? REQUIRED_MATERIAL_KEYS.length + '/50' : REQUIRED_MATERIAL_KEYS.length - validation.missing.length + '/50', 'ключей контракта'],
  [msTextures.toFixed(0) + ' мс', 'генерация текстур'],
  [msMaterials.toFixed(1) + ' мс', 'сборка материалов'],
];
for (const [value, label] of stats) statsHost.appendChild(el('div', 'stat', '<b>' + value + '</b><span>' + label + '</span>'));

for (const grp of GROUPS) {
  const section = el('section', 'group');
  const head = el('div', 'group-head');
  head.appendChild(el('h2', '', grp.title + ' <span class="count">' + grp.names.length + '</span>'));
  head.appendChild(el('p', 'gdesc', grp.note));
  section.appendChild(head);
  const grid = el('div', 'grid'); grid.style.gridTemplateColumns = 'repeat(' + grp.cols + ', minmax(0, 1fr))';
  for (const name of grp.names) {
    const tex = textures[name], img = tex.image, wrap = tex.wrapS === THREE.RepeatWrapping ? 'repeat' : 'clamp';
    const card = el('article', 'card' + (name === 'moonSky' ? ' wide' : '')); card.dataset.name = name;
    const thumb = el('div', 'thumb' + (ALPHA.has(name) ? ' alpha' : ''));
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    cv.getContext('2d').drawImage(img, 0, 0);
    const zoom = zoomOf(name); cv.style.width = Math.round(img.width * zoom) + 'px'; cv.style.height = Math.round(img.height * zoom) + 'px';
    cv.className = 'pix'; cv.title = name + ' · ' + img.width + '×' + img.height;
    thumb.appendChild(cv); card.appendChild(thumb);
    card.appendChild(el('div', 'name', name));
    card.appendChild(el('div', 'meta', '<span>' + img.width + '×' + img.height + '</span><span>' + wrap + '</span>' + (ALPHA.has(name) ? '<span>alpha</span>' : '')));
    const users = usersByTexture.get(name) || [];
    card.appendChild(el('div', 'users', users.map((u) => '<code>' + u + '</code>').join('')));
    card.title = users.length ? 'Материалы: ' + users.join(', ') : 'Текстура без материала';
    grid.appendChild(card);
  }
  section.appendChild(grid); sheet.appendChild(section);
}

const foot = el('footer', 'foot',
  '<div><b>Как читать лист.</b> Шахматный фон — прозрачные поля (бахрома ковров, углы циферблата, ореол, лоза); у ковров, часов и лозы прозрачность отсекается <code>alphaTest</code>. ' +
  'Ковры и дорожка вытянуты по вертикали: при укладке на пол плоскость поворачивается <code>rx:-π/2</code>, «верх» картинки уходит к северу.</div>' +
  '<div><b>Проверка контракта:</b> ' + (validation.ok ? 'все 50 обязательных ключей на месте, типы и fog/alphaTest/additive-свойства верны.' : 'ЕСТЬ ЗАМЕЧАНИЯ: ' + JSON.stringify({ missing: validation.missing, wrongType: validation.wrongType, failed: validation.failed })) + '</div>' +
  '<div class="sig">miniGhost · художник miniGhost (painter) · js/art/palette.js + textures.js + materials.js · превью на Three.js r170, без сети и внешних ассетов</div>');
sheet.appendChild(foot);

// ---- 3. 3D-диорамы: материалы в реальном свете -------------------------------
const VIEWS = {
  hall: { title: 'Галерея · тёплый янтарь', note: 'stoneWall, plaster, brick, woodDark/woodRed, booksWarm/Red, rugRed, mirror (полотно в деревянной раме), portraitLady, windowMoon, clockFace, metal, brass, candleWax, ember, пламя и ореолы' },
  chapel: { title: 'Часовня · холодная луна', note: 'stoneWallDark, stoneFloor, stainedGlass + roseWindow, rugBlue, stoneLight, fabricRed, дерево скамей, brass, candleWax' },
  orangery: { title: 'Зимний сад · лунная зелень', note: 'mossStone, flagstone, moonSky, ivyTile + ivy, rugGreen, stoneLight, water, wood, woodRed, accentGreen' },
};
let renderer = null, dioramas = null, activeView = 'hall', webglInfo = null;

function scaleUV(geo, su, sv) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); uv.needsUpdate = true; return geo; }
function matOf(key) { const mat = materials[key]; if (mat) return mat; console.error('[art-preview] нет материала «' + key + '» в диораме — проверьте ключ'); return new THREE.MeshBasicMaterial({ color: 0xff00ff }); }
function addPlane(scene, key, w, h, x, y, z, o = {}) {
  const geo = new THREE.PlaneGeometry(w, h); if (o.uv) scaleUV(geo, o.uv[0], o.uv[1]);
  const m = new THREE.Mesh(geo, matOf(key)); m.position.set(x, y, z); if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  scene.add(m); return m;
}
function addBox(scene, key, w, h, d, x, y, z, o = {}) {
  const geo = new THREE.BoxGeometry(w, h, d); if (o.uv) scaleUV(geo, o.uv[0], o.uv[1]);
  const m = new THREE.Mesh(geo, matOf(key)); m.position.set(x, y, z); if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  scene.add(m); return m;
}
function addGlow(scene, kind, x, y, z, size, opacity) {
  const src = kind === 'cold' ? materials.glowCold : materials.glowWarm;
  const mat = src.clone(); mat.opacity = opacity;
  const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.set(size, size, 1); scene.add(sp); return sp;
}
function addFlame(scene, x, y, z, s = 1) {
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.07 * s, 0.30 * s, 6, 1, true), materials.flameOuter); outer.position.set(x, y + 0.15 * s, z);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.035 * s, 0.18 * s, 6, 1, true), materials.flameInner); inner.position.set(x, y + 0.10 * s, z);
  scene.add(outer, inner); return outer;
}
function addCandle(scene, x, y, z, s = 1) {
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.065 * s, 0.035 * s, 10), materials.brass); dish.position.set(x, y + 0.018 * s, z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * s, 0.048 * s, 0.27 * s, 8), materials.candleWax); body.position.set(x, y + 0.15 * s, z);
  scene.add(dish, body); addFlame(scene, x, y + 0.28 * s, z, 0.85 * s); addGlow(scene, 'warm', x, y + 0.40 * s, z, 0.95 * s, 0.55);
}

function buildHall() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x060b0f); s.fog = new THREE.Fog(0x081014, 8, 24);
  addPlane(s, 'stoneFloor', 10.5, 8.6, 0, 0, 0.2, { rx: -Math.PI / 2, uv: [5, 4] });
  addPlane(s, 'wallStone', 10.5, 4.8, 0, 2.4, -4.05, { uv: [5, 2.4] });
  addPlane(s, 'wallPlaster', 8.6, 4.8, -5.2, 2.4, 0.2, { ry: Math.PI / 2, uv: [4, 2.4] });
  addPlane(s, 'wallStone', 8.6, 4.8, 5.2, 2.4, 0.2, { ry: -Math.PI / 2, uv: [4, 2.4] });
  addPlane(s, 'woodDark', 10.5, 8.6, 0, 4.8, 0.2, { rx: Math.PI / 2, uv: [5, 4] });
  addPlane(s, 'rugRed', 2.55, 3.82, 0.1, 0.012, 0.8, { rx: -Math.PI / 2 }); // ковёр с бахромой (alphaTest)
  // камин: кирпич, топка, угли, пламя; над ним — портрет хозяйки
  addBox(s, 'brick', 2.3, 2.6, 0.5, 3.5, 1.3, -3.86, { uv: [1.7, 1.9] });
  addPlane(s, 'ink', 1.5, 1.2, 3.5, 0.74, -3.595);
  addBox(s, 'ember', 1.2, 0.12, 0.26, 3.5, 0.2, -3.46);
  addBox(s, 'woodDark', 0.9, 0.13, 0.24, 3.5, 0.3, -3.47, { uv: [1, 0.3] });
  for (const [fx, fs] of [[3.2, 1.15], [3.52, 1.45], [3.84, 1.05]]) addFlame(s, fx, 0.36, -3.42, fs);
  addGlow(s, 'warm', 3.52, 0.75, -3.3, 2.3, 0.55);
  addBox(s, 'stone', 2.9, 0.17, 0.64, 3.5, 2.66, -3.74, { uv: [1.7, 0.3] });
  addBox(s, 'stoneLight', 2.2, 0.13, 0.78, 3.5, 0.065, -3.42, { uv: [1.3, 0.3] });
  addPlane(s, 'portraitLady', 1.25, 1.67, 3.5, 3.48, -4.0);
  // книжные шкафы слева от часов
  for (const [x, key] of [[-3.75, 'booksWarm'], [-2.25, 'booksRed']]) {
    addBox(s, 'woodDark', 1.5, 2.7, 0.42, x, 1.35, -3.82, { uv: [1.1, 1.9] });
    addPlane(s, key, 1.34, 2.32, x, 1.42, -3.6, { uv: [1.2, 1.3] });
    addBox(s, 'woodDark', 1.62, 0.13, 0.52, x, 2.75, -3.78);
  }
  // напольные часы: дубовый корпус, латунный карниз, циферблат на 23:59
  addBox(s, 'woodDark', 0.95, 2.55, 0.36, -0.62, 1.28, -3.84, { uv: [0.9, 2.1] });
  addBox(s, 'brass', 1.03, 0.1, 0.42, -0.62, 2.58, -3.84); addBox(s, 'woodDark', 0.72, 0.5, 0.4, -0.62, 0.25, -3.84, { uv: [0.7, 0.5] });
  addPlane(s, 'clockFace', 0.74, 0.74, -0.62, 2.1, -3.645);
  // зеркало на левой стене, окно с луной — на правой
  addBox(s, 'woodDark', 0.08, 1.46, 1.12, -5.135, 2.05, -1.2, { uv: [0.9, 1.2] }); // зеркало: полотно без рамы + своя деревянная рама
  addPlane(s, 'mirror', 0.92, 1.22, -5.088, 2.05, -1.2, { ry: Math.PI / 2 });
  for (const dy of [-0.67, 0.67]) addBox(s, 'woodRed', 0.07, 0.1, 1.16, -5.09, 2.05 + dy, -1.2);
  for (const dz of [-0.57, 0.57]) addBox(s, 'woodRed', 0.07, 1.34, 0.1, -5.09, 2.05, -1.2 + dz);
  for (const dy of [-0.6, 0.6]) addBox(s, 'accentGold', 0.03, 0.03, 0.96, -5.045, 2.05 + dy, -1.2);
  addPlane(s, 'windowMoon', 1.2, 1.8, 5.16, 2.35, 0.9, { ry: -Math.PI / 2 });
  addGlow(s, 'cold', 4.95, 2.35, 0.9, 2.7, 0.28);
  // сундук с железными полосами и латунной накладкой
  addBox(s, 'woodDark', 1.32, 0.62, 0.66, -3.35, 0.37, 2.35, { uv: [1.3, 0.7] });
  addBox(s, 'metal', 1.36, 0.12, 0.7, -3.35, 0.56, 2.35); addBox(s, 'metal', 1.36, 0.12, 0.7, -3.35, 0.19, 2.35);
  addBox(s, 'brass', 0.2, 0.24, 0.07, -3.35, 0.52, 2.0);
  // тумба с Полночным колоколом
  addBox(s, 'stone', 0.66, 0.98, 0.66, 3.0, 0.49, 2.0, { uv: [0.6, 0.9] });
  addBox(s, 'brass', 0.56, 0.06, 0.56, 3.0, 1.13, 2.0);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.25, 0.36, 10, 1, true), materials.brass); bell.position.set(3.0, 1.33, 2.0); s.add(bell);
  // напольный подсвечник у зеркала
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.24, 0.95, 10), materials.brass); stand.position.set(-4.5, 0.475, 0.1); s.add(stand);
  addCandle(s, -4.5, 0.95, 0.1, 1.25);
  // свет: тёплый ключевой, огонь камина, холодный от окна
  s.add(new THREE.AmbientLight(0x5a6676, 0.6));
  const keyLight = new THREE.PointLight(0xffb765, 34, 22, 1.6); keyLight.position.set(0.3, 3.2, 1.6); s.add(keyLight);
  const fire = new THREE.PointLight(0xff8f3f, 9, 8, 1.7); fire.position.set(3.5, 1.0, -3.0); s.add(fire);
  const moon = new THREE.PointLight(0x86b7c7, 6, 9, 1.7); moon.position.set(4.5, 2.4, 0.9); s.add(moon);
  const cam = new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 60); cam.position.set(0.55, 1.74, 4.9); cam.lookAt(0.1, 1.72, -3.6);
  return { scene: s, camera: cam };
}

function buildChapel() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x04080d); s.fog = new THREE.Fog(0x060c12, 8, 25);
  addPlane(s, 'stoneFloor', 10, 9.6, 0, 0, 0, { rx: -Math.PI / 2, uv: [5, 4.8] });
  addPlane(s, 'wallStoneDark', 10, 5.6, 0, 2.8, -4.85, { uv: [5, 2.8] }); // ключ материала — wallStoneDark (stoneWallDark — имя текстуры)
  addPlane(s, 'wallStoneDark', 9.6, 5.6, -5, 2.8, 0, { ry: Math.PI / 2, uv: [4.8, 2.8] });
  addPlane(s, 'wallStoneDark', 9.6, 5.6, 5, 2.8, 0, { ry: -Math.PI / 2, uv: [4.8, 2.8] });
  addPlane(s, 'woodDark', 10, 9.6, 0, 5.6, 0, { rx: Math.PI / 2, uv: [5, 4.8] });
  // витраж со святым, роза-окно над ним и холодный ореол
  addPlane(s, 'stainedGlass', 2.14, 3.21, 0, 2.42, -4.8);
  addPlane(s, 'roseWindow', 1.3, 1.3, 0, 4.72, -4.8);
  addGlow(s, 'cold', 0, 2.3, -4.45, 4.2, 0.22);
  addPlane(s, 'rugBlue', 2.55, 3.82, 0, 0.012, -0.3, { rx: -Math.PI / 2 });
  // алтарь: светлый камень, бордовое облачение, три свечи
  addBox(s, 'stoneLight', 3.0, 1.02, 1.0, 0, 0.51, -3.9, { uv: [2.2, 0.8] });
  addBox(s, 'fabricRed', 2.36, 0.07, 1.06, 0, 1.055, -3.9, { uv: [2.2, 0.2] });
  addPlane(s, 'fabricRed', 1.9, 0.78, 0, 0.61, -3.39, { uv: [1.7, 0.7] });
  addCandle(s, -1.15, 1.09, -3.86, 1.5); addCandle(s, 1.15, 1.09, -3.86, 1.5); addCandle(s, 0, 1.09, -4.05, 1.9);
  // дубовые скамьи двумя блоками
  for (const x of [-2.75, 2.75]) for (const z of [-1.3, 0.8]) {
    addBox(s, 'woodDark', 1.1, 0.12, 2.2, x, 0.5, z, { uv: [1, 1.5] }); addBox(s, 'woodDark', 1.1, 0.56, 0.1, x, 0.8, z - 1.08, { uv: [1, 0.5] });
    for (const dx of [-0.46, 0.46]) for (const dz of [-0.95, 0.95]) addBox(s, 'woodDark', 0.11, 0.5, 0.11, x + dx, 0.25, z + dz);
  }
  // шпалеры на боковых стенах, портрет основателя справа
  addPlane(s, 'tapestryB', 1.15, 1.92, -4.93, 2.62, -1.5, { ry: Math.PI / 2 });
  addPlane(s, 'tapestryA', 1.15, 1.92, 4.93, 2.62, -1.5, { ry: -Math.PI / 2 });
  addPlane(s, 'portraitFounder', 1.06, 1.42, 4.93, 2.42, 1.5, { ry: -Math.PI / 2 });
  s.add(new THREE.AmbientLight(0x44566e, 0.65));
  const cold = new THREE.PointLight(0xa9d0ff, 6.2, 24, 1.5); cold.position.set(0, 3.0, -1.9); s.add(cold); // холодный ключевой свет от витража
  const fill = new THREE.PointLight(0x6f93c8, 8, 18, 1.6); fill.position.set(0.4, 3.3, 2.2); s.add(fill); // мягкая подсветка скамей
  const warm = new THREE.PointLight(0xffb765, 1.6, 5, 1.8); warm.position.set(0, 2.6, -2.6); s.add(warm); // тёплый акцент свечей у алтаря
  const cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 60); cam.position.set(0.45, 1.78, 4.6); cam.lookAt(0, 2.02, -3.8);
  return { scene: s, camera: cam };
}

function buildOrangery() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x050a0c); s.fog = new THREE.Fog(0x07130f, 8, 25);
  addPlane(s, 'stoneFloor', 10, 9.6, 0, 0, 0, { rx: -Math.PI / 2, uv: [5, 4.8] }); // ключ материала — stoneFloor (flagstone — имя текстуры)
  addPlane(s, 'mossStone', 10, 1.5, 0, 0.75, -4.85, { uv: [5, 0.8] });
  addPlane(s, 'moonSky', 10, 4.2, 0, 3.55, -4.86, { uv: [1.45, 1] }); // ночная панорама за стеклом
  for (let x = -4.5; x <= 4.51; x += 1.5) addBox(s, 'metal', 0.09, 4.2, 0.1, x, 3.55, -4.74);
  for (const y of [1.6, 2.7, 3.8, 4.9]) addBox(s, 'metal', 10, 0.08, 0.1, 0, y, -4.74);
  addPlane(s, 'mossStone', 9.6, 5.6, -5, 2.8, 0, { ry: Math.PI / 2, uv: [4.8, 2.8] });
  addPlane(s, 'mossStone', 9.6, 5.6, 5, 2.8, 0, { ry: -Math.PI / 2, uv: [4.8, 2.8] });
  addPlane(s, 'woodDark', 10, 9.6, 0, 5.6, 0, { rx: Math.PI / 2, uv: [5, 4.8] });
  // плющ: увитая стена слева и лоза поверх кладки справа
  addPlane(s, 'ivyTile', 3.2, 3.2, -4.93, 2.5, -2.6, { ry: Math.PI / 2, uv: [1.5, 1.5] });
  addPlane(s, 'ivy', 2.6, 2.6, -4.9, 2.25, 0.5, { ry: Math.PI / 2, uv: [1.3, 1.3] });
  addPlane(s, 'ivy', 2.4, 2.4, 4.9, 2.3, -2.0, { ry: -Math.PI / 2, uv: [1.2, 1.2] });
  addPlane(s, 'ivyTile', 2.6, 2.6, 4.93, 2.2, 1.5, { ry: -Math.PI / 2, uv: [1.2, 1.2] });
  addPlane(s, 'rugGreen', 3.05, 2.03, 0.45, 0.012, 2.25, { rx: -Math.PI / 2 }); // rugGreen — альбомный 96×64 (3:2), бахрома на коротких краях
  // фонтан: чаша из светлого камня, вода с холодным свечением, ярусная струя
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.34, 0.46, 16), materials.stoneLight); basin.position.set(0, 0.23, -1.0); s.add(basin);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.1, 16), materials.stone); rim.position.set(0, 0.48, -1.0); s.add(rim);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.24, 22), materials.water); water.rotation.x = -Math.PI / 2; water.position.set(0, 0.515, -1.0); s.add(water);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.95, 12), materials.stone); stem.position.set(0, 0.94, -1.0); s.add(stem);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.34, 0.24, 14), materials.stoneLight); bowl.position.set(0, 1.5, -1.0); s.add(bowl);
  const water2 = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), materials.water); water2.rotation.x = -Math.PI / 2; water2.position.set(0, 1.625, -1.0); s.add(water2);
  addGlow(s, 'cold', 0, 1.8, -1.0, 2.8, 0.24);
  // скамья слева у стены
  addBox(s, 'wood', 2.2, 0.12, 0.55, -2.3, 0.48, -3.75, { uv: [2, 0.6] }); addBox(s, 'wood', 2.2, 0.56, 0.1, -2.3, 0.82, -4.08, { uv: [2, 0.5] });
  for (const dx of [-0.95, 0.95]) { addBox(s, 'woodDark', 0.12, 0.48, 0.5, -2.3 + dx, 0.24, -3.75); addBox(s, 'woodDark', 0.1, 0.62, 0.1, -2.3 + dx, 0.78, -4.08); }
  // каменная подставка со свечой справа
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.92, 12), materials.stoneLight); ped.position.set(2.95, 0.46, 1.7); s.add(ped);
  addCandle(s, 2.95, 0.92, 1.7, 1.5);
  // горшки с растениями из красного дерева и болотной зелени
  for (const [px, pz] of [[-1.9, 0.4], [1.95, -0.2], [1.35, -2.75]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.17, 0.36, 9), materials.woodRed); pot.position.set(px, 0.18, pz); s.add(pot);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), materials.accentGreen); bush.position.set(px, 0.66, pz); s.add(bush);
  }
  s.add(new THREE.AmbientLight(0x3c5a60, 0.8));
  const moon = new THREE.PointLight(0x9fd8cc, 10, 26, 1.5); moon.position.set(0.6, 3.9, -2.3); s.add(moon);
  const fill = new THREE.PointLight(0x6fb0d0, 6, 18, 1.6); fill.position.set(-1.8, 3.2, 2.6); s.add(fill);
  const warm = new THREE.PointLight(0xffb765, 1.5, 6, 1.8); warm.position.set(2.95, 2.0, 1.7); s.add(warm); // свеча на пьедестале
  const cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 60); cam.position.set(0.55, 1.8, 4.85); cam.lookAt(0, 1.38, -1.5);
  return { scene: s, camera: cam };
}

const stage = document.getElementById('stage');
const dioramaInfo = document.getElementById('diorama-info');
function renderView(name) {
  if (!renderer || !dioramas || !dioramas[name]) return false;
  activeView = name; const d = dioramas[name];
  renderer.render(d.scene, d.camera);
  const v = VIEWS[name];
  dioramaInfo.innerHTML = '<b>' + v.title + '</b><span>' + v.note + '</span>';
  for (const b of document.querySelectorAll('.view-tab')) b.classList.toggle('on', b.dataset.view === name);
  return true;
}
function initDiorama() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1); renderer.setSize(1280, 720, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
    dioramas = { hall: buildHall(), chapel: buildChapel(), orangery: buildOrangery() };
    const tabs = document.getElementById('view-tabs');
    for (const [name, v] of Object.entries(VIEWS)) {
      const b = el('button', 'view-tab', v.title); b.dataset.view = name; b.type = 'button';
      b.addEventListener('click', () => renderView(name)); tabs.appendChild(b);
    }
    renderView('hall');
    webglInfo = { renderer: renderer.getContext().getParameter(renderer.getContext().VERSION), three: THREE.REVISION };
    return true;
  } catch (err) {
    console.error('[art-preview] WebGL-диорама недоступна:', err);
    document.getElementById('diorama-error').textContent = 'WebGL-диорама недоступна: ' + (err && err.message ? err.message : err);
    return false;
  }
}
const webglOk = initDiorama();

// ---- 4. Публичный API для QA-скрипта ------------------------------------------
function textureReport() {
  const out = {};
  for (const [name, tex] of Object.entries(textures)) {
    const img = tex.image;
    out[name] = { w: img.width, h: img.height, wrapS: tex.wrapS, wrapT: tex.wrapT, mag: tex.magFilter, min: tex.minFilter, mipmaps: tex.generateMipmaps, colorSpace: tex.colorSpace, anisotropy: tex.anisotropy, isTexture: tex.isTexture === true, version: tex.version };
  }
  return out;
}
window.__ART_PREVIEW__ = {
  ready: true,
  textures, materials,
  summary() {
    return {
      ok: validation.ok && webglOk,
      textureCount: Object.keys(textures).length,
      materialCount: Object.keys(materials).length,
      requiredMaterialCount: REQUIRED_MATERIAL_KEYS.length,
      allMaterialKeys: ALL_MATERIAL_KEYS,
      msTextures: Math.round(msTextures * 10) / 10, msMaterials: Math.round(msMaterials * 10) / 10,
      webglOk, webglInfo, activeView,
      validation, textures: textureReport(), materials: matReport,
    };
  },
  showView(name) { return renderView(name); },
};
document.documentElement.dataset.artReady = '1';
