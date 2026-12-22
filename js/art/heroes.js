// miniGhost · js/art/heroes.js
// Геройский декор из Blender (assets/models/*.glb → data-блок HTML): доспех,
// горгулья, мраморный бюст, сова и ворон. Модели переводятся на лёгкие
// MeshLambert-материалы (дешёвый ретро-рендер), расставляются по свободным
// местам замка и добавляют коллизии там, где предмет стоит на полу.
import * as THREE from 'three';

// Точки продуманы по коллизиям и композиции комнат:
//  • доспех — юго-восточный угол галереи, лицом к центру;
//  • горгулья — между скамьёй и камином галереи, страж очага;
//  • бюст — на северной стене галереи между часами и колоколом;
//  • сова — на карнизе северного книжного шкафа библиотеки;
//  • ворон — на каминной полке галереи.
export const HERO_PLACEMENTS = {
  armor: { x: 9.66, y: 0, z: 2.14, ry: -1.78, scale: 1.0, collider: [9.28, 10.08, 1.72, 2.56] },
  gargoyle: { x: -2.15, y: 0, z: 2.62, ry: 2.45, scale: 1.0, collider: [-2.48, -1.82, 2.3, 2.98] },
  bust: { x: -0.25, y: 0, z: -2.78, ry: 0.08, scale: 1.0, collider: [-0.68, 0.18, -3.02, -2.52] },
  owl: { x: -8.42, y: 3.28, z: -13.3, ry: 0.2, scale: 1.0, collider: null },
  raven: { x: 0.68, y: 1.78, z: 2.66, ry: 2.94, scale: 1.0, collider: null },
};

function convertOneMaterial(src, cache) {
  if (cache.has(src.uuid)) return cache.get(src.uuid);
  const color = src.color ? src.color.clone() : new THREE.Color(0x9a9a9a);
  const emissive = src.emissive ? src.emissive.clone() : new THREE.Color(0x000000);
  const lum = emissive.r + emissive.g + emissive.b;
  // Тёмные металлы в Lambert без окружения выглядят чёрными — чуть поднимаем базу.
  const light = (color.r + color.g + color.b) / 3;
  if (light < 0.08) color.lerp(new THREE.Color(0x6b7078), 0.18);
  const mat = new THREE.MeshLambertMaterial({
    color,
    emissive: lum > 0.02 ? emissive.multiplyScalar(0.9) : new THREE.Color(0x000000),
    emissiveIntensity: 1.0,
    fog: true,
    side: THREE.FrontSide,
  });
  mat.name = 'hero:' + (src.name || 'mat');
  cache.set(src.uuid, mat);
  return mat;
}

// Клонирует дерево, заменяя PBR-материалы glTF на дешёвые Lambert (с кэшем по исходнику).
function prepareClone(source, cache) {
  const root = source.clone(true);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => convertOneMaterial(m, cache));
    } else if (obj.material) {
      obj.material = convertOneMaterial(obj.material, cache);
    }
    // Небольшие детали (глаза, пряжки) не должны исчезать за пределами frustum.
    if (obj.geometry && !obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
  });
  return root;
}

// Возвращает { group, placed: [{key, ...}], colliders, keys }.
export function placeHeroModels(scene, models, world) {
  const group = new THREE.Group();
  group.name = 'blender-heroes';
  const placed = [];
  const colliders = [];
  const cache = new Map();
  const keys = Object.keys(models || {});
  for (const key of keys) {
    const cfg = HERO_PLACEMENTS[key];
    if (!cfg) continue;
    const source = models[key];
    if (!source) continue;
    const root = prepareClone(source, cache);
    root.name = 'hero:' + key;
    root.position.set(cfg.x, cfg.y, cfg.z);
    root.rotation.y = cfg.ry || 0;
    root.scale.setScalar(cfg.scale || 1);
    group.add(root);
    placed.push({ key, x: cfg.x, y: cfg.y, z: cfg.z });
    if (cfg.collider) {
      const c = { minX: cfg.collider[0], maxX: cfg.collider[1], minZ: cfg.collider[2], maxZ: cfg.collider[3], tag: 'hero:' + key };
      colliders.push(c);
      if (world && Array.isArray(world.colliders)) world.colliders.push(c);
    }
  }
  if (scene && placed.length) scene.add(group);
  return { group, placed, colliders, keys };
}

// Освобождает материалы героев при выгрузке (геометрия принадлежит GLTFLoader-сцене).
export function disposeHeroModels(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose && m.dispose());
      else if (obj.material.dispose) obj.material.dispose();
    }
  });
}
