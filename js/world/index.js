// miniGhost · js/world/index.js
// Сборка мира: оболочка замка + шесть комнат реквизита. Здесь только композиция;
// геометрия и логика предметов живут в castle.js и props-*.js.
import * as THREE from 'three';
import { buildCastle } from './castle.js';
import { buildHallProps } from './props-hall.js';
import { buildLibraryProps } from './props-library.js';
import { buildDiningProps } from './props-dining.js';
import { buildKitchenProps } from './props-kitchen.js';
import { buildChapelProps } from './props-chapel.js';
import { buildOrangeryProps } from './props-orangery.js';

export function buildWorld(mats, textures) {
  const root = new THREE.Group();
  root.name = 'castle-world';
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const castle = buildCastle(mats, textures);
  root.add(castle.group);

  const builders = {
    hall: buildHallProps,
    library: buildLibraryProps,
    dining: buildDiningProps,
    kitchen: buildKitchenProps,
    chapel: buildChapelProps,
    orangery: buildOrangeryProps,
  };
  const props = {};
  const api = {};
  const colliders = Array.isArray(castle.colliders) ? castle.colliders.slice() : [];
  const hotspots = [];
  const updaters = [];
  const stats = { draws: 0 };

  for (const id of Object.keys(builders)) {
    const built = builders[id](mats, textures);
    if (!built || !built.group) {
      console.warn('[world] Комната не собрана:', id);
      continue;
    }
    props[id] = built;
    root.add(built.group);
    if (built.api) api[id] = built.api; else api[id] = {};
    if (Array.isArray(built.colliders)) {
      for (const c of built.colliders) colliders.push(c);
    }
    if (Array.isArray(built.hotspots)) {
      for (const h of built.hotspots) hotspots.push(h);
    }
    if (typeof built.update === 'function') updaters.push(built.update);
    if (built.group.userData && built.group.userData.stats) stats.draws += built.group.userData.stats.draws || 0;
  }

  const builtAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  function update(dt, time, playerPos) {
    if (castle && typeof castle.update === 'function') castle.update(dt, time, playerPos);
    for (let i = 0; i < updaters.length; i++) updaters[i](dt, time);
  }

  // Границы и проёмы для мини-карты / отладки.
  return {
    root, castle, props, colliders, hotspots, api, update,
    stats: { ...stats, buildMs: Math.round(builtAt - t0) },
  };
}
