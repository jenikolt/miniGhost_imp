// miniGhost · tools/blender/pack_models.mjs
// Validates assets/models/*.glb (single mesh, grounded, centred, no textures, triangle budget)
// and writes tools/blender/models_manifest.json with compact metadata for integration.
//
// IMPORTANT: this script never writes js/art/models.js. Runtime embedding/loading is owned by
// the lead: gzip-base64 lives in an HTML data block and js/art/models.js is a compact loader
// (DecompressionStream → ArrayBuffer → GLTFLoader.parse).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const MODELS_DIR = path.join(ROOT, 'assets', 'models');
const REPORT_PATH = path.join(HERE, 'build_report.json');
const OUT_PATH = path.join(HERE, 'models_manifest.json');
const ORDER = ['armor', 'gargoyle', 'bust', 'owl', 'raven'];
const MAX_TRIS = 1500;

const META = {
  armor: {
    title: 'Дозорный', role: 'Пустой доспех-страж',
    description: 'Полный готический доспех без тела: глухой шлем с угольками в смотровой щели, наплечники с гребнями, руки на рукояти воткнутого в пол двуручника, рваный багровый плащ и табард.',
    placement: { rooms: ['hall', 'chapel'], anchor: 'floor', colliderRadius: 0.42, note: 'Ставить у колонн галереи, у камина или в часовне; смотрит в +Z. Базовый габарит 0.95×0.68 м (с плащом и рукоятью).' },
    materialNotes: 'Воронёная сталь, потёртая латунь, багровая ткань, тлеющие янтарные глаза.',
  },
  gargoyle: {
    title: 'Каменный страж', role: 'Горгулья-хранитель',
    description: 'Приземистая крылатая горгулья на восьмигранном замшелом постаменте: рога, клыкастая пасть, когти на краю плиты, перепончатые крылья с рёбрами и хвост, обвивающий основание.',
    placement: { rooms: ['hall', 'chapel', 'orangery'], anchor: 'floor', colliderRadius: 0.36, note: 'Сторожит арку, лестницу или угол часовни. Постамент 0.60×0.52 м; крылья шире — до 0.91 м; лучше не ставить вплотную к стене (хвост и крылья выступают назад).' },
    materialNotes: 'Холодный серый камень, мох, тлеющие угольные глаза.',
  },
  bust: {
    title: 'Скорбящая хозяйка', role: 'Мраморный бюст на пьедестале',
    description: 'Мраморный бюст хозяйки замка: строгий профиль, собранные волосы с пучком, резная вуаль на плечах, латунная диадема с гранатом и драпировка паллы. Тёмный пьедестал с латунной плашкой и гравировкой.',
    placement: { rooms: ['library', 'dining', 'hall'], anchor: 'floor', colliderRadius: 0.32, note: 'Ростовой бюст на пьедестале у книжных шкафов, буфета или в простенке галереи; ориентирован в +Z; основание 0.59×0.52 м.' },
    materialNotes: 'Тёплый мрамор трёх оттенков, тёмный полированный камень, латунь, гранат.',
  },
  owl: {
    title: 'Сова-хранительница', role: 'Пернатая свидетельница',
    description: 'Низкополигональная сова с крупной головой, поднятыми «ушами», круглыми светящимися янтарными глазами, крючковатым клювом, складчатыми крыльями и когтистыми лапами. Сидит на поверхности без постамента.',
    placement: { rooms: ['library', 'dining', 'hall'], anchor: 'surface', colliderRadius: 0.15, note: 'Ставить на подоконник, этажерку, перила или стол; опорная точка — лапы на y=0, смотрит в +Z. Хорошо смотрится на высоте 0.6–1.2 м.' },
    materialNotes: 'Тёмное сливовое оперение, тёплая охра груди, кремовые лицевые диски, янтарные светящиеся глаза.',
  },
  raven: {
    title: 'Ворон-вестник', role: 'Предвестник на кривой ветви',
    description: 'Чёрный ворон с синеватым отливом на складчатых крыльях и хвосте, длинным крючковатым клювом, хохолком и тлеющими красно-янтарными глазами. Сидит на кривой ветви, укреплённой на маленьком замшелом основании.',
    placement: { rooms: ['hall', 'chapel', 'library'], anchor: 'surface', colliderRadius: 0.18, note: 'Подойдёт для стола, каминной полки, ступени или подставки. Основание 0.34×0.29 м, хвост выступает назад; смотрит в +Z.' },
    materialNotes: 'Угольно-синее оперение с металлическим отливом, тёмный клюв, кора, мох, тлеющие глаза.',
  },
};

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('bad GLB magic: ' + filePath);
  if (buf.readUInt32LE(4) !== 2) throw new Error('unsupported GLB version: ' + filePath);
  if (buf.readUInt32LE(8) !== buf.length) throw new Error('GLB length mismatch: ' + filePath);
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('missing JSON chunk: ' + filePath);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  return { buf, gltf };
}

function inspectModel(key, reportEntry) {
  const filePath = path.join(MODELS_DIR, key + '.glb');
  const { buf, gltf } = parseGlb(filePath);
  const prims = [];
  for (const mesh of gltf.meshes || []) for (const p of mesh.primitives || []) prims.push(p);
  let tris = 0, verts = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let hasNormals = true, hasUv = false;
  const mats = [];
  for (const p of prims) {
    tris += gltf.accessors[p.indices].count / 3;
    const posAcc = gltf.accessors[p.attributes.POSITION];
    verts += posAcc.count;
    if (!p.attributes.NORMAL) hasNormals = false;
    if (p.attributes.TEXCOORD_0 !== undefined) hasUv = true;
    for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], posAcc.min[c]); max[c] = Math.max(max[c], posAcc.max[c]); }
    mats.push(gltf.materials[p.material]);
  }
  if (gltf.images && gltf.images.length) throw new Error(key + ': external images are not allowed');
  if (gltf.textures && gltf.textures.length) throw new Error(key + ': textures are not allowed');
  if (!hasNormals) throw new Error(key + ': missing normals');
  if (hasUv) throw new Error(key + ': unexpected UVs');
  if (tris > MAX_TRIS) throw new Error(key + ': ' + tris + ' triangles exceeds budget ' + MAX_TRIS);
  if (gltf.nodes.length !== 1) throw new Error(key + ': expected a single mesh node, got ' + gltf.nodes.length);
  if (gltf.scenes.length !== 1) throw new Error(key + ': expected a single glTF scene');
  if (Math.abs(min[1]) > 1e-4) throw new Error(key + ': model is not grounded at y=0 (min y=' + min[1] + ')');
  if (Math.abs(min[0] + max[0]) > 0.02) throw new Error(key + ': X footprint is not centred (' + min[0] + ', ' + max[0] + ')');
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const reportMats = (reportEntry && reportEntry.materials_used) || {};
  const materials = mats.map((m) => {
    const pbr = m.pbrMetallicRoughness || {};
    const usr = Object.values(reportMats).find((x) => x.name === m.name) || {};
    const emissive = (m.emissiveFactor || [0, 0, 0]).some((v) => v > 0);
    const emStrength = m.extensions && m.extensions.KHR_materials_emissive_strength ? m.extensions.KHR_materials_emissive_strength.emissiveStrength : 1;
    const out = {
      name: m.name,
      hex: usr.color || null,
      metallic: r3(pbr.metallicFactor === undefined ? 1 : pbr.metallicFactor),
      roughness: r3(pbr.roughnessFactor === undefined ? 1 : pbr.roughnessFactor),
      doubleSided: !!m.doubleSided,
    };
    if (emissive) { out.emissionHex = usr.emission || null; out.emissiveStrength = r3(emStrength); }
    return out;
  });
  return {
    file: 'assets/models/' + key + '.glb',
    bytes: buf.length,
    triangles: tris,
    vertices: verts, // split per flat face for flat shading (glTF vertex count)
    drawCalls: prims.length,
    bounds: {
      min: min.map(r3), max: max.map(r3),
      size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map(r3),
      center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2].map(r3),
    },
    height: r3(max[1] - min[1]),
    width: r3(max[0] - min[0]),
    depth: r3(max[2] - min[2]),
    origin: 'центр основания на уровне пола (y = 0)',
    up: '+Y', forward: '+Z', units: 'm',
    materials,
    materialCount: materials.length,
    emissiveMaterials: materials.filter((m) => m.emissiveStrength !== undefined).map((m) => m.name),
    textured: false,
    trianglesBudget: MAX_TRIS,
    gltf: { version: gltf.asset.version, generator: gltf.asset.generator, extensionsUsed: gltf.extensionsUsed || [] },
  };
}

const buildReport = fs.existsSync(REPORT_PATH) ? JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8')) : null;
const models = {};
let totalBytes = 0, totalTris = 0, maxTris = 0;
for (const key of ORDER) {
  const info = inspectModel(key, buildReport && buildReport.models ? buildReport.models[key] : null);
  models[key] = {
    id: key, title: META[key].title, role: META[key].role, description: META[key].description,
    ...info,
    placement: META[key].placement, materialNotes: META[key].materialNotes,
  };
  totalBytes += info.bytes; totalTris += info.triangles; maxTris = Math.max(maxTris, info.triangles);
}
const manifest = {
  schema: 'minighost.models.manifest.v1',
  generatedAt: new Date().toISOString(),
  order: ORDER,
  totals: {
    models: ORDER.length, glbBytes: totalBytes, glbKiB: +(totalBytes / 1024).toFixed(1),
    triangles: totalTris, maxTriangles: maxTris, maxTrianglesAllowed: MAX_TRIS,
    textures: 0, animations: 0,
  },
  axes: { unit: 'metre', up: '+Y', forward: '+Z', origin: 'centre of base at ground level (y=0)' },
  integration: {
    loader: 'gzip-base64 in HTML data block → DecompressionStream("gzip") → ArrayBuffer → GLTFLoader.parse(buffer, "", onLoad, onError)',
    note: 'js/art/models.js is owned by the lead (compact loader); this manifest is metadata only and contains no base64.',
  },
  models,
};
fs.writeFileSync(OUT_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ manifest: path.relative(ROOT, OUT_PATH), totals: manifest.totals, models: Object.fromEntries(Object.entries(models).map(([k, m]) => [k, { triangles: m.triangles, size: m.bounds.size, bytes: m.bytes }])) }, null, 2));
