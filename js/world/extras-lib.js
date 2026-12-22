// miniGhost · js/world/extras-lib.js
// Инструменты дополнительного реквизита (extras): запекание GLB-моделей в вершинные цвета,
// сборка комнаты в несколько draw call'ов, паутина, огарки, бумаги и очередь отложенных действий.
//
// Каждый GLB состоит из узлов «mgx_<модель>__<часть>». Статичные части всех моделей комнаты
// сливаются в ОДИН меш (Lambert + цвет вершин), светящиеся — в один Basic-меш,
// а подвижные части остаются отдельными группами с родной точкой вращения.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BuildKit, addCollider, createFlame, createGlow, flickerFlame, makeRng } from './kit.js';

const DARK_LIFT = new THREE.Color(0x6b7078);
const _color = new THREE.Color();
const shared = { solid: null, glow: null, web: null };

function solidMaterial() {
  if (!shared.solid) { shared.solid = new THREE.MeshLambertMaterial({ vertexColors: true, fog: true }); shared.solid.name = 'extras:solid'; }
  return shared.solid;
}
function glowMaterial() {
  if (!shared.glow) { shared.glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }); shared.glow.name = 'extras:glow'; }
  return shared.glow;
}

// Паутина: четверть «колеса» из нитей, рисуется в DataTexture (без DOM).
function webMaterial() {
  if (shared.web) return shared.web;
  const N = 64, data = new Uint8Array(N * N * 4), rng = makeRng(77);
  const put = (x, y, a) => {
    const i = Math.round(x) + Math.round(y) * N;
    if (x < 0 || y < 0 || x > N - 1 || y > N - 1 || x + y > N) return;
    data[i * 4 + 3] = Math.max(data[i * 4 + 3], a);
  };
  for (let i = 0; i < N * N; i++) { data[i * 4] = 214; data[i * 4 + 1] = 222; data[i * 4 + 2] = 216; }
  const rays = [0.02, 0.28, 0.55, 0.8, 1.05, 1.3, 1.55];
  for (const a of rays) for (let r = 0; r < 64; r += 0.5) put(Math.cos(a) * r, Math.sin(a) * r, 200);
  for (let ring = 9; ring < 62; ring += 6 + rng() * 3) {
    for (let k = 0; k < rays.length - 1; k++) {
      if (rng() < 0.12) continue; // порванные нити
      for (let t = 0; t <= 1; t += 0.03) {
        const a = rays[k] + (rays[k + 1] - rays[k]) * t, r = ring * (1 - 0.13 * Math.sin(Math.PI * t));
        put(Math.cos(a) * r, Math.sin(a) * r, 165);
      }
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  shared.web = new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: true });
  shared.web.name = 'extras:web';
  return shared.web;
}

function paintGeometry(geometry, color) {
  const n = geometry.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  geometry.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

// Узел GLB → две геометрии (обычная и светящаяся) в координатах узла. Кэш — на исходной модели.
function bakeNode(node) {
  if (node.userData.extrasBaked) return node.userData.extrasBaked;
  const solid = [], glow = [];
  node.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
    const m = o.material, e = m.emissive, lum = e ? e.r + e.g + e.b : 0;
    if (lum > 0.02) { _color.copy(m.color).lerp(e, 0.45); glow.push(paintGeometry(g, _color)); return; }
    _color.copy(m.color);
    if ((_color.r + _color.g + _color.b) / 3 < 0.08) _color.lerp(DARK_LIFT, 0.1);
    solid.push(paintGeometry(g, _color));
  });
  const res = { solid: solid.length ? mergeGeometries(solid, false) : null, glow: glow.length ? mergeGeometries(glow, false) : null };
  node.userData.extrasBaked = res;
  return res;
}

function partName(node) { const i = node.name.indexOf('__'); return i < 0 ? node.name : node.name.slice(i + 2); }

export class RoomExtras {
  constructor(id, mats, models, seed) {
    this.id = id; this.mats = mats; this.models = models || {};
    this.group = new THREE.Group(); this.group.name = 'extras-' + id;
    this.kit = new BuildKit(mats);      // текстурные материалы замка
    this.paint = new BuildKit(mats);    // ключ = '#rrggbb': уходит в общий меш вершинных цветов
    this.solid = []; this.glow = []; this.webs = [];
    this.colliders = []; this.hotspots = []; this.updaters = []; this.flames = []; this.queue = [];
    this.rng = makeRng(seed); this.missing = [];
  }

  collider(minX, maxX, minZ, maxZ, tag) { return addCollider(this.colliders, minX, maxX, minZ, maxZ, 'extras-' + this.id + ':' + tag); }

  // Точка взаимодействия по обобщённому контракту v2.
  hotspot(def, onUse) { this.hotspots.push({ room: this.id, ...def, onUse }); }

  onUpdate(fn) { this.updaters.push(fn); }

  // Отложенное действие (ответный ход, второй «ку-ку»). Время игровое — пауза его тоже ставит на паузу.
  later(sec, fn) { this.queue.push({ t: sec, fn }); }

  // Поставить модель. dynamic — список частей, которые анимируются. Возвращает { root, <часть>: Group }.
  place(key, { x = 0, y = 0, z = 0, ry = 0, s = 1 }, dynamic = []) {
    const out = { root: new THREE.Group() };
    out.root.position.set(x, y, z); out.root.rotation.y = ry; out.root.scale.setScalar(s); out.root.updateMatrix();
    out.root.name = 'extra:' + key;
    for (const name of dynamic) out[name] = new THREE.Group(); // заглушки: без модели анимация безвредна
    const src = this.models[key];
    if (!src) { this.missing.push(key); return out; }
    const nodes = src.children.length && src.children.some((c) => c.name.includes('__')) ? src.children : [src];
    for (const node of nodes) {
      const name = partName(node), baked = bakeNode(node);
      if (dynamic.includes(name)) {
        const g = out[name];
        g.name = name; g.position.copy(node.position);
        if (baked.solid) g.add(new THREE.Mesh(baked.solid, solidMaterial()));
        if (baked.glow) g.add(new THREE.Mesh(baked.glow, glowMaterial()));
        g.userData.home = node.position.clone();
        out.root.add(g);
      } else {
        const m = new THREE.Matrix4().multiplyMatrices(out.root.matrix, node.matrix);
        if (baked.solid) this.solid.push(baked.solid.clone().applyMatrix4(m));
        if (baked.glow) this.glow.push(baked.glow.clone().applyMatrix4(m));
      }
    }
    if (out.root.children.length) this.group.add(out.root);
    return out;
  }

  // Собрать накопленное в paint-наборе как отдельную подвижную группу (колокольчики, капли, крошки).
  dynamicPaint(build, x, y, z) {
    const pk = new BuildKit(this.mats); build(pk);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const geo = mergeGeometries(this._painted(pk), false);
    if (geo) g.add(new THREE.Mesh(geo, solidMaterial()));
    this.group.add(g);
    return g;
  }

  _painted(pk) {
    const list = [];
    for (const [hex, geos] of pk.buckets) { _color.set(hex); const c = _color.clone(); for (const g of geos) list.push(paintGeometry(g, c)); }
    pk.buckets.clear();
    return list;
  }

  // Угол двух стен и потолка: sx/sz — направления внутрь комнаты.
  web(x, y, z, sx, sz, d = 0.8, drop = 0.9) {
    const g = new THREE.BufferGeometry(), e = 0.015;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      x + sx * e, y - d * drop, z + sz * e, x + sx * d, y - e, z + sz * e, x + sx * e, y - e * 2, z + sz * d]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));
    g.computeVertexNormals();
    this.webs.push(g);
  }

  // Огарок с потёками; lit — с живым огоньком.
  stub(x, y, z, h = 0.09, lit = false, r = 0.03) {
    const p = this.paint;
    p.cyl('#cdbb8e', r * 1.9, r * 2.1, 0.012, x, y + 0.006, z, { seg: 8 });
    p.cyl('#eadbb2', r * 0.92, r, h, x, y + 0.012 + h / 2, z, { seg: 8 });
    p.sphere('#eadbb2', r * 0.42, x + r * 0.85, y + h * 0.62, z + r * 0.3, { ws: 5, hs: 4, sy: 1.8 });
    p.box('#2a2226', 0.006, 0.026, 0.006, x, y + h + 0.022, z);
    if (lit) this.flame(x, y + h + 0.018, z, 0.8);
  }

  flame(x, y, z, scale = 1, glowSize = 0.7) {
    const flame = createFlame(this.mats, x, y, z, scale);
    const glow = createGlow(this.mats, x, y + 0.08 * scale, z, glowSize * scale, 0.42, 'warm');
    this.group.add(flame, glow);
    const entry = { flame, glow, phase: this.flames.length * 1.9 + x, lit: true, boost: 1 };
    this.flames.push(entry);
    return entry;
  }

  // Лист бумаги со строчками. Толщина 4 мм — не спорит с полом по глубине.
  paper(x, y, z, ry = 0, w = 0.2, h = 0.27, color = '#d9c897') {
    const p = this.paint, c = Math.cos(ry), s = Math.sin(ry);
    p.box(color, w, 0.004, h, x, y + 0.004, z, { ry });
    for (let i = 0; i < 4; i++) {
      const dz = (i / 3 - 0.5) * h * 0.62, l = w * (i === 3 ? 0.4 : 0.72), dx = i === 3 ? -w * 0.16 : 0;
      p.box('#5a4a3a', l, 0.002, 0.012, x + dx * c + dz * s, y + 0.0075, z - dx * s + dz * c, { ry });
    }
  }

  // Книга: переплёт, корешок и блок страниц.
  book(x, y, z, ry, color, w = 0.2, d = 0.27, h = 0.045) {
    const p = this.paint, c = Math.cos(ry), s = Math.sin(ry);
    p.box('#d8c79b', w - 0.016, h - 0.012, d - 0.02, x, y + h / 2, z, { ry });
    p.box(color, w, 0.007, d, x, y + 0.0035, z, { ry });
    p.box(color, w, 0.007, d, x, y + h - 0.0035, z, { ry });
    p.box(color, 0.012, h, d, x - (w / 2) * c, y + h / 2, z + (w / 2) * s, { ry });
    p.box('#c99a4e', 0.004, h * 0.8, 0.014, x - (w / 2 + 0.006) * c, y + h / 2, z + (w / 2 + 0.006) * s, { ry });
  }

  bookPile(x, z, n, y = 0, collide = true) {
    const colors = ['#7c2b33', '#2f4f74', '#3e6a44', '#86612f', '#5b3f6b', '#8a4a2c'];
    let top = y;
    for (let i = 0; i < n; i++) {
      const h = 0.035 + this.rng() * 0.03;
      this.book(x + (this.rng() - 0.5) * 0.04, top, z + (this.rng() - 0.5) * 0.04, this.rng() * 6.28, colors[Math.floor(this.rng() * 6)], 0.19 + this.rng() * 0.05, 0.25 + this.rng() * 0.05, h);
      top += h;
    }
    if (collide) this.collider(x - 0.17, x + 0.17, z - 0.17, z + 0.17, 'books');
    return top;
  }

  // Клубы пара/дыма: пул аддитивных спрайтов, видим только во время действия.
  puffs(count, kind, size) {
    const list = [];
    for (let i = 0; i < count; i++) { const s = createGlow(this.mats, 0, 0, 0, size, 0, kind); s.visible = false; this.group.add(s); list.push(s); }
    return {
      // k — прогресс 0…1; origin — мировая точка выхода.
      set(k, ox, oy, oz, rise, spread, time, power = 0.5) {
        for (let i = 0; i < list.length; i++) {
          const s = list[i], q = (k * 2.2 + i / list.length) % 1, on = k > 0 && k < 1;
          s.visible = on; if (!on) continue;
          s.position.set(ox + Math.sin(time * 1.3 + i * 2.1) * spread * q, oy + rise * q, oz + Math.cos(time * 1.1 + i * 1.7) * spread * q);
          const z = size * (0.45 + q * 1.1); s.scale.set(z, z, 1);
          s.material.opacity = power * Math.sin(Math.PI * q) * Math.min(1, (1 - k) * 4);
        }
      },
    };
  }

  finish() {
    const painted = this._painted(this.paint);
    const solids = this.solid.concat(painted);
    let draws = this.kit.flush(this.group).draws;
    const add = (list, mat, name) => {
      if (!list.length) return;
      const g = mergeGeometries(list, false); if (!g) { console.warn('[extras] слияние не удалось:', this.id, name); return; }
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.name = 'extras:' + name; m.matrixAutoUpdate = false; this.group.add(m); draws += 1;
    };
    add(solids, solidMaterial(), 'solid'); add(this.glow, glowMaterial(), 'glow'); add(this.webs, webMaterial(), 'web');
    this.solid = []; this.glow = []; this.webs = [];
    let total = 0, tris = 0;
    this.group.traverse((o) => { if (o.isMesh || o.isSprite) total += 1; if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
    this.group.userData.stats = { draws: total, static: draws, tris: Math.round(tris) };
    if (this.missing.length) console.warn('[extras] нет моделей для комнаты', this.id + ':', this.missing.join(', '));
    return this;
  }

  update(dt, time, playerPos) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]; q.t -= dt;
      if (q.t <= 0) { this.queue.splice(i, 1); q.fn(); }
    }
    // Невидимую комнату не анимируем: логика с состоянием сама решает по флагу visible.
    const visible = this.group.visible;
    if (visible) for (const f of this.flames) flickerFlame(f.flame, f.glow, time, f.boost, f.phase, f.lit);
    for (const fn of this.updaters) fn(dt, time, playerPos, visible);
  }
}

export function turnTo(current, target, k) {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  return current + d * Math.min(1, k);
}
