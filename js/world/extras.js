// miniGhost · js/world/extras.js
// Дополнительный реквизит и интерактив шести старых комнат (контракт v2).
// Комнаты собираются в extras-west.js и extras-east.js; здесь — только композиция.
import * as THREE from 'three';
import { RoomExtras } from './extras-lib.js';
import { hallExtras, libraryExtras, diningExtras } from './extras-west.js';
import { kitchenExtras, chapelExtras, orangeryExtras } from './extras-east.js';

export const EXTRA_MODEL_KEYS = [
  'chess_table', 'trophy_shield', 'spinning_wheel', 'stag_head', 'harp', 'cuckoo_clock', 'scales', 'skull_candle',
  'gramophone', 'samovar', 'dollhouse', 'butter_churn', 'pot_rack', 'censer', 'bat', 'weeping_angel', 'flytrap', 'garden_gnome',
];
export const ITEM_MODEL_KEYS = ['item_quill', 'item_ring', 'item_salt', 'item_score', 'item_seed', 'item_horse'];

// Готовые места под предметы квеста (низ модели — на y); вокруг каждого есть круг для вращения. Солонка — в погребе, её ставит модуль погреба.
export const QUEST_SPOTS = {
  item_quill: { room: 'chapel', x: 5.36, y: 1.0, z: -12.36, ry: 0.3 },
  item_ring: { room: 'orangery', x: 18.03, y: 0.888, z: 4.19, ry: 2.9 },
  item_score: { room: 'library', x: -5.5, y: 0.664, z: -4.77, ry: 0 },
  item_seed: { room: 'dining', x: -3.13, y: 1.07, z: 7.66, ry: 0 },
  item_horse: { room: 'kitchen', x: 11.27, y: 0.42, z: 5.0, ry: -2.5 },
};

const BUILDERS = { hall: hallExtras, library: libraryExtras, dining: diningExtras, kitchen: kitchenExtras, chapel: chapelExtras, orangery: orangeryExtras };

export function buildExtras(mats, textures, models) {
  const group = new THREE.Group();
  group.name = 'extras';
  const byRoom = {}, rooms = [], colliders = [], hotspots = [];
  let seed = 0x51a7;
  for (const id of Object.keys(BUILDERS)) {
    const rk = new RoomExtras(id, mats, models, seed += 101);
    BUILDERS[id](rk);
    rk.finish();
    byRoom[id] = rk.group; rooms.push(rk); group.add(rk.group);
    colliders.push(...rk.colliders); hotspots.push(...rk.hotspots);
  }
  return {
    group, byRoom, colliders, hotspots,
    update(dt, time, playerPos) { for (let i = 0; i < rooms.length; i++) rooms[i].update(dt, time, playerPos); },
  };
}
