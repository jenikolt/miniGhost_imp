// miniGhost · js/world/lighting.js
// Световой риг v2: настоящие тени при постоянном бюджете источников.
//  • 5 «комнатных» PointLight кочуют по видимым комнатам; их карты теней статичны
//    и перерисовываются только при смене комнаты;
//  • очаг — SpotLight с живыми, дрожащими тенями (три камина делят один источник);
//  • луна (на рассвете — солнце) — DirectionalLight на весь замок, карта печётся один раз;
//  • витраж часовни — SpotLight с цветной проекцией самого витража на пол.
// Число и тип источников не меняются никогда, поэтому шейдеры не перекомпилируются в игре.
import * as THREE from 'three';
import { damp } from './kit.js';

const SLOTS = 5;
const FIRES = {
  hall: { pos: [0.15, 0.62, 2.74], to: [-0.1, 0.55, -3], intensity: 21 },
  dining: { pos: [-10.95, 0.66, 8.0], to: [-4, 0.5, 8.0], intensity: 22 },
  kitchen: { pos: [10.9, 0.72, 10.2], to: [5, 0.5, 9.0], intensity: 26 },
};
const MOON = { color: 0x9fbcff, intensity: 1.75, dir: [-0.36, 0.78, -0.72] };
const SUN = { color: 0xffb46a, intensity: 3.6 };
const PICTURES = ['portraitLady', 'portraitLord', 'portraitFounder', 'tapestryA', 'tapestryB', 'mirror', 'clockFace'];

// Портреты и гобелены раньше светились сами (Basic) и «горели» в тёмной комнате.
// Делаем их освещаемыми с едва заметным собственным отсветом.
export function relightPictures(mats) {
  for (const key of PICTURES) {
    const old = mats[key];
    if (!old || !old.isMeshBasicMaterial) continue;
    const m = new THREE.MeshLambertMaterial({
      map: old.map, color: old.color, side: old.side, transparent: old.transparent, alphaTest: old.alphaTest, fog: true,
      emissive: 0xffffff, emissiveMap: old.map, emissiveIntensity: key === 'clockFace' ? 0.3 : 0.13,
    });
    m.name = old.name; m.userData = { ...old.userData, art: 'lambert-picture' };
    mats[key] = m;
  }
}

export function isCaster(mat) {
  return !!mat && !mat.isMeshBasicMaterial && !mat.isShaderMaterial && !mat.isSpriteMaterial && !(mat.transparent && mat.opacity < 0.98 && !mat.alphaTest);
}

// Включить тени у всех освещаемых мешей поддерева.
export function markShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    o.castShadow = isCaster(m);
    o.receiveShadow = !!m && !m.isMeshBasicMaterial;
  });
}

export class LightRig {
  constructor(scene, castle, visibility) {
    this.scene = scene; this.castle = castle; this.visibility = visibility;
    this.slots = [];
    this.dynamicRoots = [];
    this.dynamicMeshes = [];
    this.dawn = 0; this.flashK = 0; this.window = 1;
    this.fireRoom = null; this.fireK = 0; this.firePulse = 0;
    this.rebake = 2;
    this._frame = 0;
    this._list = [];
    const group = this.group = new THREE.Group();
    group.name = 'light-rig';
    for (let i = 0; i < SLOTS; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 12, 1.7);
      l.castShadow = true;
      l.shadow.mapSize.set(512, 512);
      l.shadow.camera.near = 0.3;
      l.shadow.bias = -0.0045; l.shadow.normalBias = 0.03; l.shadow.radius = 1.6;
      l.shadow.autoUpdate = false;
      l.position.set(0, -20, 0);
      group.add(l);
      this.slots.push({ light: l, room: null });
    }
    const moon = this.moon = new THREE.DirectionalLight(MOON.color, MOON.intensity);
    const c = new THREE.Vector3(4.2, 0, -0.6), d = new THREE.Vector3(...MOON.dir).normalize();
    moon.position.copy(c).addScaledVector(d, 34);
    moon.target.position.copy(c);
    moon.castShadow = true;
    moon.shadow.mapSize.set(4096, 4096);
    Object.assign(moon.shadow.camera, { left: -21, right: 21, top: 20, bottom: -20, near: 6, far: 62 });
    moon.shadow.bias = -0.0009; moon.shadow.normalBias = 0.035; moon.shadow.radius = 1.4;
    moon.shadow.autoUpdate = false;
    group.add(moon, moon.target);
    const fire = this.fire = new THREE.SpotLight(0xff8a3c, 0, 9.5, 1.3, 0.55, 1.6);
    fire.castShadow = true;
    fire.shadow.mapSize.set(512, 512);
    fire.shadow.camera.near = 0.12;
    fire.shadow.bias = -0.004; fire.shadow.normalBias = 0.03; fire.shadow.radius = 2.4;
    fire.shadow.autoUpdate = false;
    group.add(fire, fire.target);
    const glass = this.glass = new THREE.SpotLight(0xffffff, 3.4, 0, 0.33, 0.1, 0);
    glass.position.set(7.2, 6.17, -21.75);
    glass.target.position.set(7.2, 0, -9.3);
    glass.castShadow = true;
    glass.shadow.mapSize.set(1024, 1024);
    glass.shadow.camera.near = 4; glass.shadow.bias = -0.002; glass.shadow.normalBias = 0.03;
    glass.shadow.autoUpdate = false;
    group.add(glass, glass.target);
    scene.add(group);
  }

  // Снимок витража глазами самого источника: проекция совпадает с окном точка в точку.
  bakeStainedGlass(renderer, mats) {
    const rt = this.glassRT = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: false, depthBuffer: false });
    const s = new THREE.Scene();
    const src = mats.stainedGlass;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 4.1), new THREE.MeshBasicMaterial({ map: src && src.map, toneMapped: false, side: THREE.DoubleSide }));
    m.position.set(7.2, 0.72 + 1.95, -14.83);
    s.add(m);
    s.background = new THREE.Color(0);
    this.scene.updateMatrixWorld(true);
    this.glass.shadow.updateMatrices(this.glass);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(s, this.glass.shadow.camera);
    renderer.setRenderTarget(null);
    m.geometry.dispose(); m.material.dispose();
    this.glass.map = rt.texture;
  }

  // Кот и мыши: в статичные карты не попадают (иначе тень «приклеится» к полу).
  addDynamic(root) {
    root.traverse((o) => { if (o.isMesh && o.castShadow) this.dynamicMeshes.push(o); });
  }

  requestBake() { this.rebake = 1; }
  pulseFire(k = 1) { this.firePulse = Math.max(this.firePulse, k); }
  lightning(k = 1) { this.flashK = Math.max(this.flashK, k); }

  // Вызывается перед каждым рендером, после RoomVisibility.update().
  update(dt, time, room) {
    this._frame += 1;
    const vis = this.visibility.visible;
    // --- комнатные источники ---
    const want = this._list; want.length = 0;
    if (vis.has(room)) want.push(room);
    if (vis.has('hall') && room !== 'hall') want.push('hall');
    for (const id of vis) if (!want.includes(id) && want.length < SLOTS) want.push(id);
    for (const s of this.slots) if (s.room && !want.includes(s.room)) s.room = null;
    for (const id of want) {
      if (this.slots.some((s) => s.room === id)) continue;
      const free = this.slots.find((s) => !s.room);
      if (!free) break;
      free.room = id;
      const src = this.castle.lights.rooms[id], l = free.light;
      if (!src) continue;
      l.position.copy(src.position); l.distance = src.distance; l.decay = src.decay;
      l.shadow.needsUpdate = true;
    }
    for (const s of this.slots) {
      const src = s.room && this.castle.lights.rooms[s.room];
      if (!src) { s.light.intensity = 0; continue; }
      s.light.intensity = src.intensity * (1 - this.dawn * 0.45);
      s.light.color.copy(src.color);
    }
    // --- живой огонь ---
    const target = FIRES[room] ? room : (vis.has('hall') ? 'hall' : null);
    if (target !== this.fireRoom) {
      this.fireK = damp(this.fireK, 0, 16, dt);
      if (this.fireK < 0.04 || !this.fireRoom) { this.fireRoom = target; this.fireK = 0; }
    } else this.fireK = damp(this.fireK, 1, 5, dt);
    const f = this.fireRoom && FIRES[this.fireRoom];
    this.firePulse *= Math.exp(-dt * 0.9);
    if (f) {
      const w = Math.sin(time * 9.1) * 0.5 + Math.sin(time * 14.7 + 1.3) * 0.3 + Math.sin(time * 23.3 + 0.4) * 0.2;
      const s = Math.sin(time * 5.3), q = Math.cos(time * 7.9);
      this.fire.position.set(f.pos[0] + s * 0.035, f.pos[1] + w * 0.05, f.pos[2] + q * 0.035);
      this.fire.target.position.set(...f.to);
      this.fire.intensity = f.intensity * this.fireK * (0.92 + w * 0.16 + this.firePulse * 0.9);
      if (this.fireK > 0.03 && this._frame % 3 === 0) this.fire.shadow.needsUpdate = true;
    } else this.fire.intensity = 0;
    // --- небо ---
    this.flashK *= Math.exp(-dt * 5.5);
    const fl = this.flashK * (0.55 + 0.45 * Math.sin(time * 61));
    const k = this.dawn;
    this.moon.color.set(MOON.color).lerp(_sun, k);
    this.moon.intensity = THREE.MathUtils.lerp(MOON.intensity, SUN.intensity, k) + Math.max(0, fl) * 7;
    this.glass.intensity = (7.5 + k * 3.5) * this.window * (1 + Math.max(0, fl) * 1.5);
    this.window = damp(this.window, 1, 0.8, dt);
    // --- запекание статичных карт ---
    let bake = false;
    if (this.rebake > 0) {
      this.rebake -= 1; bake = true;
      this.visibility.showAll();
      this.moon.shadow.needsUpdate = true; this.glass.shadow.needsUpdate = true;
      for (const s of this.slots) s.light.shadow.needsUpdate = true;
    } else bake = this.slots.some((s) => s.light.shadow.needsUpdate);
    for (const m of this.dynamicMeshes) m.castShadow = !bake;
  }

  info() { return { slots: this.slots.map((s) => s.room), fire: this.fireRoom, dawn: this.dawn }; }
}
const _sun = new THREE.Color(SUN.color);
