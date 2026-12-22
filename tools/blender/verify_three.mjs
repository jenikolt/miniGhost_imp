// miniGhost · tools/blender/verify_three.mjs
// Loads every assets/models/*.glb through the real Three.js GLTFLoader in Node.
// This is the browser-independent half of QA: it proves the same GLTFLoader.parse path works;
// the headless-Chrome screenshot runner (qa_three.mjs) is kept for environments where Chrome can launch.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(path.dirname(HERE));
const MODELS = ['armor', 'gargoyle', 'bust', 'owl', 'raven'];
const manifest = JSON.parse(fs.readFileSync(path.join(HERE, 'models_manifest.json'), 'utf8'));
const loader = new GLTFLoader();
const results = {};
let allOk = true;

function parseGlb(buf) {
  return new Promise((resolve, reject) => {
    try {
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      loader.parse(ab, '', resolve, reject);
    } catch (e) { reject(e); }
  });
}

for (const key of MODELS) {
  const file = path.join(ROOT, 'assets', 'models', key + '.glb');
  const buf = fs.readFileSync(file);
  const info = manifest.models[key];
  const t0 = performance.now();
  try {
    const gltf = await parseGlb(buf);
    const root = gltf.scene;
    let tris = 0, verts = 0, meshes = 0, indexed = 0, textures = 0, materials = new Set(), emissive = new Set(), allFlat = true;
    root.traverse((o) => {
      if (!o.isMesh) return;
      meshes += 1;
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      verts += g.attributes.position.count;
      if (g.index) indexed += 1;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        materials.add(m.name);
        if (m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.aoMap) textures += 1;
        if (m.emissive && m.emissive.getHex() !== 0) emissive.add(m.name);
        if (m.side !== THREE.DoubleSide) allFlat = false;
      }
    });
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const min = box.min.toArray();
    const max = box.max.toArray();
    const checks = {
      triangles: Math.abs(tris - info.triangles) < 1e-6,
      vertices: verts === info.vertices,
      height: Math.abs(size.y - info.height) < 0.002,
      width: Math.abs(size.x - info.width) < 0.002,
      depth: Math.abs(size.z - info.depth) < 0.002,
      grounded: Math.abs(min[1]) < 0.001,
      centeredX: Math.abs(min[0] + max[0]) < 0.02,
      noTextures: textures === 0,
      noUv: ![...materials].length || (() => { let uv = false; root.traverse((o) => { if (o.isMesh && o.geometry.attributes.uv) uv = true; }); return !uv; })(),
      materialCount: materials.size === info.materialCount,
      doubleSided: allFlat,
    };
    const ok = Object.values(checks).every(Boolean);
    allOk = allOk && ok;
    results[key] = {
      ok, file: 'assets/models/' + key + '.glb', bytes: buf.length,
      loadMs: +(performance.now() - t0).toFixed(1),
      triangles: tris, expectedTriangles: info.triangles,
      vertices: verts, expectedVertices: info.vertices,
      meshes, indexed, materialCount: materials.size, textureCount: textures,
      emissiveMaterials: [...emissive],
      bounds: { min: min.map((v) => +v.toFixed(4)), max: max.map((v) => +v.toFixed(4)), size: size.toArray().map((v) => +v.toFixed(4)) },
      checks,
    };
    console.log(key.padEnd(9), String(tris).padStart(4) + ' tris', 'size ' + size.toArray().map((v) => v.toFixed(3)).join(' x '), 'mat=' + materials.size, 'gltf.scene OK=' + ok);
  } catch (e) {
    allOk = false;
    results[key] = { ok: false, error: String(e && e.stack || e) };
    console.error(key, 'FAILED:', e && e.message || e);
  }
}
const report = {
  generatedAt: new Date().toISOString(),
  runtime: 'Node ' + process.version,
  three: 'r' + THREE.REVISION,
  loader: 'three/addons/loaders/GLTFLoader.js · GLTFLoader.parse(ArrayBuffer)',
  ok: allOk,
  models: results,
};
fs.writeFileSync(path.join(HERE, 'three_check_report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log('[three] r' + THREE.REVISION + ' GLTFLoader.parse: ' + Object.values(results).filter((r) => r.ok).length + '/' + MODELS.length + ' OK');
process.exitCode = allOk ? 0 : 1;
