// miniGhost · js/world/castle-v2.js
// Пристройка v2: винный погреб между кухней и трапезной и башня звездочёта за галереей.
// Полы, стены, своды, стеклянная кровля, три двери (с анимацией и отключаемой коллизией).
import * as THREE from 'three';
import { addCollider, damp } from './kit.js';
import { archOutline, addArchBand, addJambPair, addKeystone, addThreshold, addHangingLantern, addSconce, boxUV } from './castle-decor.js';

const GLASS_Z = -7.6;    // севернее — стеклянная кровля башни
const TOWER_Y = 5.0;

function slab(kit, mat, x0, x1, z0, z1, y, down = false) {
  const w = x1 - x0, d = z1 - z0;
  kit.plane(mat, w, d, (x0 + x1) / 2, y, (z0 + z1) / 2, { rx: down ? Math.PI / 2 : -Math.PI / 2, uv: [w / 2, d / 2] });
}

// Стена-экструзия с проёмами [{cx, halfW, sill, spring, rise, round}] вдоль X или Z.
function wall(kit, mat, axis, a0, a1, b0, b1, top, holes = []) {
  const s = new THREE.Shape();
  s.moveTo(a0, 0); s.lineTo(a1, 0); s.lineTo(a1, top); s.lineTo(a0, top); s.closePath();
  for (const h of holes) {
    const p = new THREE.Path();
    p.moveTo(h.cx - h.halfW, h.sill); p.lineTo(h.cx + h.halfW, h.sill); p.lineTo(h.cx + h.halfW, h.spring);
    for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; p.lineTo(h.cx + Math.cos(a) * h.halfW, h.spring + Math.sin(a) * h.rise); }
    p.lineTo(h.cx - h.halfW, h.spring); p.closePath(); s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: b1 - b0, bevelEnabled: false, steps: 1, curveSegments: 1 });
  if (axis === 'x') kit.addGeo(mat, g, { z: b0, uv: [0.5, 0.5] });
  else kit.addGeo(mat, g, { x: b1, ry: -Math.PI / 2, uv: [0.5, 0.5] });
}

function buildCellar(ctx) {
  const { kit, colliders } = ctx;
  slab(kit, 'stoneFloor', -2.3, 2.3, 3.45, 13.2, 0);
  slab(kit, 'brick', -2.3, 2.3, 3.45, 13.5, 3.0, true);
  slab(kit, 'stoneFloor', -2.6, 2.6, 3.45, 13.5, 4.1);
  wall(kit, 'wallStoneDark', 'x', -2.6, 2.6, 13.2, 13.5, 4.2);
  addCollider(colliders, -2.6, 2.6, 13.2, 13.5, 'wall:cellar-south');
  // Каменная облицовка изнутри: у трапезной и кухни своя отделка с другой стороны.
  wall(kit, 'wallStoneDark', 'z', 3.45, 13.2, -2.3, -2.26, 3.0, [{ cx: 11.2, halfW: 0.6, sill: 0, spring: 1.6, rise: 0.6 }]);
  wall(kit, 'wallStoneDark', 'z', 3.45, 13.2, 2.26, 2.3, 3.0, [{ cx: 4.62, halfW: 0.6, sill: 0, spring: 1.6, rise: 0.6 }]);
  boxUV(kit, 'wallStoneDark', 4.52, 3.0, 0.04, 0, 1.5, 3.47);
  // Подпружные арки низкого свода с пилястрами.
  for (const z of [3.72, 6.55, 9.35, 12.4]) {
    addArchBand(ctx, { material: 'stone', style: 'round', halfW: 2.02, spring: 0.72, inner: 0, thickness: 0.24, depth: 0.34, axis: 'z', face: z - 0.17, dir: 1, center: 0, steps: 12 });
    for (const s of [-1, 1]) {
      boxUV(kit, 'stone', 0.24, 0.86, 0.34, s * 2.14, 0.43, z);
      boxUV(kit, 'mossStone', 0.3, 0.16, 0.42, s * 2.11, 0.08, z);
      boxUV(kit, 'stoneLight', 0.28, 0.08, 0.4, s * 2.12, 0.78, z);
      addCollider(colliders, s > 0 ? 1.98 : -2.3, s > 0 ? 2.3 : -1.98, z - 0.21, z + 0.21, 'column:cellar');
    }
  }
  addHangingLantern(ctx, { x: 0, z: 7.95, topY: 3.0, bodyY: 2.42, size: 0.8 });
  addSconce(ctx, { x: 0, y: 1.95, z: 13.2, nx: 0, nz: -1 });
  // Проёмы: со стороны жилых комнат — наличники и арка.
  for (const [face, dir, c, wc] of [[-2.6, -1, 11.2, -2.45], [2.6, 1, 4.62, 2.45]]) {
    addJambPair(ctx, { axis: 'x', face, dir, center: c, halfW: 0.6, spring: 1.6, width: 0.16, depth: 0.09, baseH: 0.16 });
    addArchBand(ctx, { material: 'stone', style: 'round', halfW: 0.6, spring: 1.6, inner: 0, thickness: 0.18, depth: 0.09, axis: 'x', face, dir, center: c, steps: 8 });
    addKeystone(ctx, { axis: 'x', lateral: c, face, dir, apex: 2.2, depthProud: 0.13, w: 0.18, h: 0.32 });
    addThreshold(ctx, { axis: 'x', center: c, wallCenter: wc, width: 1.2 });
  }
}

function buildTower(ctx) {
  const { kit, colliders } = ctx;
  slab(kit, 'woodFloor', -2.3, 2.2, -14.6, -3.45, 0);
  // Стены: восточная закрывает витражные окна часовни, западная — штукатурку библиотеки.
  wall(kit, 'wallStone', 'z', -14.6, -3.45, 2.2, 2.3, 5.2);
  wall(kit, 'wallStone', 'z', -14.6, -3.45, -2.3, -2.26, 5.2);
  addCollider(colliders, 2.2, 2.3, -14.6, -3.45, 'wall:tower-east');
  wall(kit, 'wallStone', 'x', -2.6, 2.6, -14.9, -14.6, 5.2, [{ cx: 0, halfW: 1.5, sill: 1.05, spring: 2.9, rise: 1.35 }]);
  addCollider(colliders, -2.6, 2.6, -14.9, -14.6, 'wall:tower-north');
  // Окно: каменная рама, железный переплёт, стекло.
  kit.plane('glass', 3.0, 3.3, 0, 2.6, -14.78);
  for (const x of [-0.75, 0, 0.75]) kit.box('metal', 0.045, 3.1, 0.05, x, 2.55, -14.74);
  for (const y of [1.75, 2.5, 3.25]) kit.box('metal', 3.0, 0.04, 0.045, 0, y, -14.74);
  boxUV(kit, 'stoneLight', 3.3, 0.1, 0.34, 0, 1.0, -14.5);
  for (const s of [-1, 1]) boxUV(kit, 'stone', 0.18, 1.85, 0.09, s * 1.59, 1.975, -14.555);
  // Деревянный потолок у входа и стеклянная кровля на железных рёбрах.
  slab(kit, 'woodDark', -2.4, 2.35, GLASS_Z, -3.4, TOWER_Y, true);
  for (const z of [-4.3, -5.4, -6.5, -7.55]) kit.box('woodDark', 4.5, 0.24, 0.2, -0.05, TOWER_Y - 0.12, z, { uv: [2.2, 0.12] });
  slab(kit, 'glass', -2.3, 2.25, -14.6, GLASS_Z, TOWER_Y + 0.04, true);
  for (let i = 0; i <= 5; i++) kit.box('metal', 4.5, 0.12, 0.07, -0.05, TOWER_Y + 0.02, GLASS_Z - i * 1.4 + (i === 5 ? 0.04 : 0));
  for (const x of [-1.15, -0.05, 1.05]) kit.box('metal', 0.06, 0.1, 7.0, x, TOWER_Y + 0.03, -11.1);
  // Плинтус и карниз.
  for (const [x, dir] of [[-2.26, 1], [2.2, -1]]) {
    kit.box('woodDark', 0.06, 0.2, 11.1, x + dir * 0.03, 0.1, -9.03, { uv: [5.5, 0.1] });
    kit.box('woodDark', 0.1, 0.14, 11.1, x + dir * 0.05, 4.9, -9.03, { uv: [5.5, 0.07] });
  }
  for (const s of [-1, 1]) addSconce(ctx, { x: s > 0 ? 2.2 : -2.26, y: 2.1, z: -5.4, nx: -s, nz: 0 });
  // Портал со стороны галереи и из башни.
  for (const [face, dir] of [[-3.15, 1], [-3.45, -1]]) {
    addJambPair(ctx, { axis: 'z', face, dir, center: 0, halfW: 0.8, spring: 1.75, width: 0.2, depth: 0.11, baseH: 0.18 });
    addArchBand(ctx, { material: 'stone', style: 'gothic', halfW: 0.8, rise: 1.0, spring: 1.75, inner: 0, thickness: 0.2, depth: 0.12, axis: 'z', face, dir, center: 0, steps: 9 });
    addArchBand(ctx, { material: 'stoneLight', style: 'gothic', halfW: 0.8, rise: 1.0, spring: 1.75, inner: 0.2, thickness: 0.05, depth: 0.09, axis: 'z', face, dir, center: 0, steps: 9 });
    addKeystone(ctx, { axis: 'z', lateral: 0, face, dir, apex: 2.75, depthProud: 0.17, w: 0.22, h: 0.42 });
  }
  addThreshold(ctx, { axis: 'z', center: 0, wallCenter: -3.3, width: 1.6 });
  // Бронзовая звезда-компас над дверью: намёк на то, что за ней.
  kit.crystal('brass', 0.13, 0.5, 0, 3.42, -3.1); kit.crystal('brass', 0.1, 0.42, 0, 3.42, -3.1, { rz: Math.PI / 2 });
  kit.torus('brass', 0.17, 0.018, 0, 3.42, -3.11, { tubular: 18 });
}

// Полотно двери: доски, железо, кольцо. Начало координат — ось петель, полотно тянется в +X.
function makeLeaf(mats, w, spring, rise, gothic) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const c = w / 2, r = c - 0.012;
  s.moveTo(0.012, 0.03); s.lineTo(w - 0.012, 0.03);
  for (const [x, y] of archOutline(gothic ? 'gothic' : 'round', r, rise - 0.03, 9)) s.lineTo(c + x, spring + y);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 1 });
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
  const wood = new THREE.Mesh(geo, mats.woodDark); wood.position.z = -0.035; g.add(wood);
  const add = (key, bw, bh, bd, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats[key]); m.position.set(x, y, z); g.add(m); return m; };
  for (const y of [0.42, spring - 0.2]) add('metal', w * 0.86, 0.08, 0.1, w * 0.45, y, 0);
  for (let i = 1; i < 5; i++) add('wood', 0.018, spring - 0.1, 0.082, (w * i) / 5, spring / 2 + 0.04, 0);
  for (const z of [-0.06, 0.06]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 5, 12), mats.brass); ring.position.set(w - 0.17, 1.02, z); g.add(ring); }
  return g;
}

export function buildAnnex(ctx) {
  const { mats, dynamic, colliders } = ctx;
  buildCellar(ctx);
  buildTower(ctx);
  const doors = {};
  const addDoor = (id, leaf, x, z, closedRy, openRy, box) => {
    leaf.position.set(x, 0, z); leaf.rotation.y = closedRy; dynamic.add(leaf);
    const col = addCollider(colliders, ...box, 'door:' + id);
    doors[id] = { id, leaf, closedRy, openRy, k: 0, target: 0, col, box, rattle: 0 };
  };
  // Башня: дверь открывается внутрь башни, к восточной стене.
  addDoor('tower', makeLeaf(mats, 1.58, 1.75, 1.0, true), 0.79, -3.4, Math.PI, Math.PI / 2 + 0.06, [-0.8, 0.8, -3.46, -3.34]);
  // Погреб ↔ трапезная: открывается в трапезную; погреб ↔ кухня: распахнута всегда, полотно у стены.
  addDoor('cellar', makeLeaf(mats, 1.18, 1.6, 0.6, false), -2.36, 11.79, Math.PI / 2, Math.PI / 2 + 1.65, [-2.46, -2.3, 10.6, 11.8]);
  // Буквенный замок: шесть латунных барабанов на двери башни (со стороны галереи).
  const lock = new THREE.Group(); lock.position.set(0, 1.3, -3.29);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.05), mats.metal); plate.position.z = 0.01; lock.add(plate);
  const drums = [];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 6), mats.brass);
    d.rotation.z = Math.PI / 2; d.position.set((i - 2.5) * 0.13, 0, 0.045); lock.add(d); drums.push(d);
  }
  // Замок едет вместе с полотном.
  doors.tower.leaf.add(lock); lock.position.set(0.79, 1.3, -0.06); lock.rotation.y = Math.PI;
  // Рычаг засова погреба.
  const lever = new THREE.Group(); lever.position.set(-2.22, 1.25, 10.25);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.16), mats.metal); lever.add(base);
  const arm = new THREE.Group(); lever.add(arm);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 6), mats.metal); rod.position.set(0.05, 0.17, 0); arm.add(rod);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.brass); knob.position.set(0.05, 0.36, 0); arm.add(knob);
  arm.rotation.z = -0.35; dynamic.add(lever);

  let onMoved = null;
  function setDoor(id, open, instant) {
    const d = doors[id]; if (!d) return;
    d.target = open ? 1 : 0;
    if (open) { d.col.minX = d.col.maxX = 999; d.col.minZ = d.col.maxZ = 999; }
    else [d.col.minX, d.col.maxX, d.col.minZ, d.col.maxZ] = d.box;
    if (instant) { d.k = d.target; apply(d); if (onMoved) onMoved(id); }
  }
  function apply(d) {
    const e = d.k * d.k * (3 - 2 * d.k);
    d.leaf.rotation.y = d.closedRy + (d.openRy - d.closedRy) * e + Math.sin(d.rattle * 40) * d.rattle * 0.02;
    if (d.id === 'cellar') arm.rotation.z = -0.35 - e * 1.5;
  }
  function update(dt) {
    for (const id in doors) {
      const d = doors[id];
      if (d.k === d.target && !d.rattle) continue;
      const was = d.k;
      if (d.k !== d.target) d.k = d.k < d.target ? Math.min(d.target, d.k + dt / 1.9) : Math.max(d.target, d.k - dt / 1.9);
      d.rattle = d.rattle > 0.02 ? damp(d.rattle, 0, 5, dt) : 0;
      apply(d);
      if (was !== d.k && d.k === d.target && onMoved) onMoved(id);
    }
  }
  return {
    doors, setDoor, update,
    isOpen: (id) => !!doors[id] && doors[id].target === 1,
    rattle(id) { if (doors[id]) doors[id].rattle = 1; },
    setDrum(i, step) { if (drums[i]) drums[i].rotation.x = (step * Math.PI) / 3; },
    set onMoved(fn) { onMoved = fn; },
  };
}
