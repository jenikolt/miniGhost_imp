// miniGhost · js/world/visibility.js
// Бюджетная видимость комнат: рендерим реквизит только тех комнат, которые
// реально могут быть видны (текущая, галерея и соседние через открытые проёмы).
// Это главный резерв CPU/GPU: дальние комнаты за стенами не тратят draw call'ы.
// Стены, полы и потолки (castle) остаются всегда — они слиты в 24 меша.
import * as THREE from 'three';
import { ROOMS } from '../core/config.js';

const ROOM_IDS = ['hall', 'library', 'dining', 'kitchen', 'chapel', 'orangery', 'cellar', 'observatory'];
const DOOR_CENTER = {
  library: { x: -7.2, z: -3.3 },
  dining: { x: -7.2, z: 3.3 },
  chapel: { x: 7.2, z: -3.3 },
  kitchen: { x: 7.2, z: 3.3 },
  orangery: { x: 11.0, z: 0.0 },
  observatory: { x: 0.0, z: -3.3 },
};
// Комнаты, чьи двери стоят на одной оси в галерее и видны насквозь через её проём.
const OPPOSITE = { library: 'dining', dining: 'library', chapel: 'kitchen', kitchen: 'chapel' };
const SIDE_ROOMS = ['library', 'dining', 'chapel', 'kitchen', 'observatory'];

export class RoomVisibility {
  constructor(world, opts = {}) {
    this.world = world;
    this.props = world && world.props ? world.props : {};
    // Дистанция, с которой комната за боковой дверью галереи считается «видимой».
    this.sideRevealDist = opts.sideRevealDist ?? 8.2;
    // Минимальная проекция направления на дверь: не показываем комнату за спиной.
    // Порог направления на дверь: ~44° от центра взгляда (боковая комната не должна
    // считаться видимой, если она за спиной или далеко в стороне за стеной).
    this.sideDot = opts.sideDot ?? 0.72;
    this.forward = new THREE.Vector3();
    this.visible = new Set(ROOM_IDS);
    this.enabled = true;
    this.frames = 0;
    this.lastKey = '';
    this._sortCastleLights();
  }

  // Камера уже должна иметь актуальную matrixWorld (после player.update / lookAt).
  update(camera, currentRoom, opts = {}) {
    if (!camera) return this.visible;
    if (!this.enabled || opts.all) {
      this._apply(new Set(ROOM_IDS));
      return this.visible;
    }
    camera.getWorldDirection(this.forward);
    const fx = this.forward.x, fz = this.forward.z;
    const fl = Math.hypot(fx, fz) || 1;
    const nfx = fx / fl, nfz = fz / fl;
    const px = camera.position.x, pz = camera.position.z;
    const cur = ROOM_IDS.includes(currentRoom) ? currentRoom : 'hall';
    const vis = new Set([cur]);
    if (cur === 'hall') {
      // Галерея — сердце замка: её арка в зимний сад всегда в перспективе.
      vis.add('orangery');
      // На титульном экране боковые комнаты не нужны: там статичный обзор галереи.
      for (let i = 0; !opts.title && i < SIDE_ROOMS.length; i++) {
        const id = SIDE_ROOMS[i];
        if (id === 'observatory' && !this._open('tower')) continue;
        const d = DOOR_CENTER[id];
        const dx = d.x - px, dz = d.z - pz;
        const dist = Math.hypot(dx, dz) || 1;
        const dot = (dx * nfx + dz * nfz) / dist;
        if (dist <= this.sideRevealDist && dot >= this.sideDot) vis.add(id);
      }
    } else {
      // Из комнаты видны она сама, галерея (через свой проём) и комната напротив.
      if (cur !== 'cellar' && (cur !== 'observatory' || this._open('tower'))) vis.add('hall');
      if (OPPOSITE[cur]) vis.add(OPPOSITE[cur]);
      if (cur === 'kitchen' || (cur === 'dining' && this._open('cellar'))) vis.add('cellar');
      if (cur === 'cellar') { vis.add('kitchen'); if (this._open('cellar')) vis.add('dining'); }
    }
    this._apply(vis);
    this.frames += 1;
    return vis;
  }

  _apply(vis) {
    this.visible = vis;
    if (!this.props) return;
    let key = '';
    for (let i = 0; i < ROOM_IDS.length; i++) {
      const id = ROOM_IDS[i];
      const g = this.props[id] && this.props[id].group;
      const show = vis.has(id);
      if (g) g.visible = show;
      if (this.castleLights[id]) this.castleLights[id].visible = show;
      const ex = this.world.extraGroups && this.world.extraGroups[id];
      if (ex) for (let j = 0; j < ex.length; j++) ex[j].visible = show;
      key += show ? '1' : '0';
    }
    if (this.world.atmosphere) this.world.atmosphere.setVisible(vis);
    this.lastKey = key;
  }

  // Огни и ореолы оболочки раскладываются по комнатам: дальние не тратят draw call'ы.
  // Створки дверей и всё, что стоит на границе комнат, остаются видимыми всегда.
  _sortCastleLights() {
    const castle = this.world && this.world.castle && this.world.castle.group;
    const root = castle && castle.getObjectByName('castle-dynamic');
    this.castleLights = {};
    if (!root) return;
    for (const o of [...root.children]) {
      if (!o.isSprite && !/flame/.test(o.name)) continue;
      const id = ROOM_IDS.find((r) => {
        const b = ROOMS[r].bounds;
        return o.position.x > b.minX && o.position.x < b.maxX && o.position.z > b.minZ && o.position.z < b.maxZ;
      });
      if (!id) continue;
      if (!this.castleLights[id]) { this.castleLights[id] = new THREE.Group(); this.castleLights[id].name = 'lights-' + id; root.add(this.castleLights[id]); }
      this.castleLights[id].add(o);
    }
  }

  _open(id) {
    const a = this.world && this.world.castle && this.world.castle.annex;
    return !!a && a.doors[id] && a.doors[id].k > 0;
  }

  // Диагностика и принудительный показ всех комнат (QA/отладка).
  setEnabled(on) { this.enabled = !!on; }
  showAll() { this._apply(new Set(ROOM_IDS)); }
  info() { return { visible: [...this.visible], all: this.visible.size === ROOM_IDS.length, enabled: this.enabled }; }
}

export { ROOM_IDS as VISIBILITY_ROOM_IDS, DOOR_CENTER as VISIBILITY_DOORS };
