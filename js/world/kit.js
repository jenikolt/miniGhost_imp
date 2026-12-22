// miniGhost · js/world/kit.js
// Геометрический конструктор: собирает статичные примитивы в несколько общих мешей
// по материалам. Это резко снижает число draw call'ов и нагрузку на CPU/GPU.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TILE = 2.0;

export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function damp(current, target, lambda, dt) { return lerp(current, target, 1 - Math.exp(-lambda * dt)); }
export function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
export function easeOutCubic(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }

// Детерминированный ГПСЧ: одна и та же комната выглядит одинаково при каждом запуске.
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, list) { return list[Math.floor(rng() * list.length) % list.length]; }
export function range(rng, a, b) { return a + (b - a) * rng(); }

export function addCollider(list, minX, maxX, minZ, maxZ, tag = '') {
  const c = { minX, maxX, minZ, maxZ, tag };
  list.push(c);
  return c;
}

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

// Совместимость имен материалов: пропсы и архитектура используют ключи контракта,
// но пара исторических синонимов (камень стен) встречается в обоих наборах.
const MAT_ALIASES = {
  stoneWallDark: 'wallStoneDark',
  stoneWall: 'wallStone',
};

// Приведение геометрии к единому виду перед слиянием: неиндексированная,
// только position/normal/uv. Иначе mergeGeometries падает на смеси indexed/non-indexed.
function normalizeGeometry(geometry) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  g.morphAttributes = {};
  if (g.clearGroups) g.clearGroups();
  return g;
}

// Вспомогательные материалы для огня и свечения. Создаются лениво, если художник их не передал.
function fallbackFlameMaterial(color) {
  return new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false });
}

export class BuildKit {
  constructor(mats) {
    this.mats = mats || {};
    this.buckets = new Map();
    this.dynamic = [];
    this._flameGeo = null;
  }

  _bucket(key) {
    let b = this.buckets.get(key);
    if (!b) { b = []; this.buckets.set(key, b); }
    return b;
  }

  matFor(key) {
    return this.mats[key] || this.mats[MAT_ALIASES[key] || ''] || null;
  }

  // Добавить произвольную геометрию. Все координаты — центр объекта в мировых метрах.
  addGeo(key, geometry, opts = {}) {
    const g = normalizeGeometry(geometry);
    const uv = opts.uv;
    if (uv && g.attributes.uv) {
      const arr = g.attributes.uv.array;
      const su = Array.isArray(uv) ? uv[0] : uv;
      const sv = Array.isArray(uv) ? uv[1] : uv;
      for (let i = 0; i < arr.length; i += 2) { arr[i] *= su; arr[i + 1] *= sv; }
      g.attributes.uv.needsUpdate = true;
    }
    if (opts.offset) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, p.getX(i) + opts.offset[0], p.getY(i) + opts.offset[1], p.getZ(i) + opts.offset[2]);
      }
      p.needsUpdate = true;
    }
    _pos.set(opts.x || 0, opts.y || 0, opts.z || 0);
    _euler.set(opts.rx || 0, opts.ry || 0, opts.rz || 0, opts.order || 'YXZ');
    _quat.setFromEuler(_euler);
    _scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
    _matrix.compose(_pos, _quat, _scale);
    g.applyMatrix4(_matrix);
    this._bucket(key).push(g);
    return this;
  }

  box(key, w, h, d, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.BoxGeometry(w, h, d, opts.segX || 1, opts.segY || 1, opts.segZ || 1), { ...opts, x, y, z });
  }

  // Вытянутая балка между двумя точками в плоскости XZ или 3D.
  beam(key, ax, ay, az, bx, by, bz, thickness, opts = {}) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    const geo = new THREE.BoxGeometry(opts.depth || thickness, thickness, len);
    const grp = new THREE.Object3D();
    grp.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    grp.lookAt(bx, by, bz);
    grp.updateMatrix();
    const g = normalizeGeometry(geo);
    g.applyMatrix4(grp.matrix);
    this._bucket(key).push(g);
    return this;
  }

  plane(key, w, h, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.PlaneGeometry(w, h, opts.segW || 1, opts.segH || 1), { ...opts, x, y, z });
  }

  cyl(key, rt, rb, h, x, y, z, opts = {}) {
    const seg = opts.seg || 10;
    return this.addGeo(key, new THREE.CylinderGeometry(rt, rb, h, seg, opts.hSeg || 1, !!opts.open), { ...opts, x, y, z });
  }

  cone(key, r, h, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.ConeGeometry(r, h, opts.seg || 8, opts.hSeg || 1, !!opts.open), { ...opts, x, y, z });
  }

  sphere(key, r, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.SphereGeometry(r, opts.ws || 10, opts.hs || 7, opts.phiStart || 0, opts.phiLength || Math.PI * 2, opts.thetaStart || 0, opts.thetaLength || Math.PI), { ...opts, x, y, z });
  }

  // Гранёный «кристалл»/камень — дешёвая замена сложной скульптуре.
  crystal(key, r, h, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.OctahedronGeometry(r, opts.detail || 0), { ...opts, x, y, z, sy: (opts.sy ?? 1) * (h / (r * 2)) });
  }

  torus(key, radius, tube, x, y, z, opts = {}) {
    return this.addGeo(key, new THREE.TorusGeometry(radius, tube, opts.radial || 5, opts.tubular || 10, opts.arc || Math.PI * 2), { ...opts, x, y, z });
  }

  // Динамический (не слитый) меш с материалом из палитры. Удобно для дверец, книг, огня.
  mesh(key, geometry, x = 0, y = 0, z = 0, opts = {}) {
    const mat = this.matFor(key) || new THREE.MeshLambertMaterial({ color: 0x999999 });
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    if (opts.scale) { if (Array.isArray(opts.scale)) m.scale.set(...opts.scale); else m.scale.setScalar(opts.scale); }
    if (opts.name) m.name = opts.name;
    m.castShadow = false; m.receiveShadow = false;
    return m;
  }

  // Собрать все накопленные примитивы в parent. Возвращает группу и статистику.
  flush(parent) {
    const group = new THREE.Group();
    group.name = 'merged-static';
    let draws = 0;
    for (const [key, geos] of this.buckets) {
      if (!geos.length) continue;
      const mat = this.matFor(key);
      if (!mat) {
        console.warn('[kit] Нет материала для ключа:', key);
        continue;
      }
      let merged = null;
      try { merged = mergeGeometries(geos, false); } catch (err) { console.warn('[kit] merge failed for', key, err); }
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = 'merged:' + key;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      draws += 1;
    }
    this.buckets.clear();
    if (parent) parent.add(group);
    return { group, draws };
  }
}

// Пламя свечи: два конуса + (по желанию) спрайт-ореол. Возвращает ручку для анимации.
export function createFlame(mats, x, y, z, scale = 1) {
  const matOuter = mats.flameOuter || (mats.flameOuter = fallbackFlameMaterial(0xff9b32));
  const matInner = mats.flameInner || (mats.flameInner = fallbackFlameMaterial(0xffefb0));
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.name = 'flame';
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.038 * scale, 0.17 * scale, 5, 1, true), matOuter);
  outer.position.y = 0.085 * scale;
  outer.renderOrder = 4;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.019 * scale, 0.1 * scale, 5, 1, true), matInner);
  inner.position.y = 0.06 * scale;
  inner.renderOrder = 5;
  group.add(outer, inner);
  group.userData = { baseScale: scale, baseY: 0, outer, inner };
  return group;
}

// Мягкий ореол-спрайт. Клонирует SpriteMaterial, чтобы у каждого огня была своя прозрачность.
export function createGlow(mats, x, y, z, size = 0.7, opacity = 0.7, kind = 'warm') {
  let base = kind === 'cold' ? mats.glowCold : mats.glowWarm;
  if (!base) base = mats.glowWarm;
  if (!base) return new THREE.Object3D();
  const mat = base.clone();
  mat.opacity = opacity;
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(x, y, z);
  sprite.scale.set(size, size, 1);
  sprite.renderOrder = 3;
  sprite.userData.baseOpacity = opacity;
  return sprite;
}

// Лёгкая пульсация огня без аллокаций. phase — индивидуальная фаза.
export function flickerFlame(flame, glow, time, strength = 1, phase = 0, lit = true) {
  if (!flame) return;
  flame.visible = lit;
  const f = 0.82 + 0.14 * Math.sin(time * 9.7 + phase) + 0.07 * Math.sin(time * 17.3 + phase * 2.1);
  const s = flame.userData.baseScale || 1;
  flame.scale.set(s * (0.91 + 0.11 * f), s * (0.86 + 0.25 * f), s * (0.91 + 0.11 * f));
  flame.rotation.z = Math.sin(time * 6.1 + phase) * 0.08 * strength;
  flame.rotation.y = time * 1.7 + phase;
  if (glow) {
    glow.visible = lit;
    const m = glow.material;
    m.opacity = (glow.userData.baseOpacity || 0.7) * (0.84 + 0.16 * Math.sin(time * 7.3 + phase * 1.7)) * (0.85 + 0.15 * strength);
  }
}

// Упрощённая табличка-подпись? Нет: весь текст — в DOM/SVG, чтобы оставаться чётким.
export function rotToDir(ry, length, out = [0, 0]) {
  out[0] = -Math.sin(ry) * length;
  out[1] = -Math.cos(ry) * length;
  return out;
}

// Билборд-плоскость с текстурой (портреты, зеркала, окна). Не сливается, т.к. материал уникален.
export function makeBillboardPlane(mats, key, w, h, x, y, z, ry = 0, opts = {}) {
  const mat = mats[key];
  if (!mat) { console.warn('[kit] no billboard material:', key); return null; }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  if (opts.name) mesh.name = opts.name;
  return mesh;
}
