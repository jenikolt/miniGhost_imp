// miniGhost · js/art/models.js
// Компактный загрузчик hero-моделей, созданных в Blender (tools/blender/).
// Сами GLB не лежат в JS: build.mjs сжимает их gzip и кладёт base64 в HTML-блок
// <script id="mg-model-data" type="application/json">. Это позволяет открывать
// игру по file:// без сети и не раздувать JS-исходники.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MODEL_KEYS = ['armor', 'gargoyle', 'bust', 'owl', 'raven'];
export const MODEL_DATA_ID = 'mg-model-data';

function readPayload() {
  if (typeof document === 'undefined') return {};
  const node = document.getElementById(MODEL_DATA_ID);
  if (!node) return {};
  try {
    const parsed = JSON.parse(node.textContent || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    console.warn('[models] Не удалось разобрать data-блок моделей:', err);
    return {};
  }
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function gunzip(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream недоступен в этом браузере');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}

// Возвращает { models: { armor: THREE.Group, ... }, errors: string[], available: string[] }.
// Ошибка одной модели не ломает игру: просто не будет соответствующего декора.
export async function loadBlenderModels(options = {}) {
  const payload = readPayload();
  const keys = Array.isArray(options.keys) && options.keys.length ? options.keys : Object.keys(payload);
  const loader = new GLTFLoader();
  const models = {};
  const errors = [];
  for (const key of keys) {
    const b64 = payload[key];
    if (!b64) continue;
    try {
      const gz = base64ToBytes(b64);
      const buffer = await gunzip(gz);
      const gltf = await loader.parseAsync(buffer, '');
      const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!root) throw new Error('пустая glTF-сцена');
      root.name = 'blender:' + key;
      root.userData.blenderKey = key;
      models[key] = root;
    } catch (err) {
      const msg = key + ': ' + (err && err.message ? err.message : String(err));
      errors.push(msg);
      console.warn('[models] Модель не загружена —', msg);
    }
  }
  return { models, errors, available: Object.keys(payload) };
}

// Короткая сводка для HUD/QA: какие модели реально в сцене.
export function describeModels(models) {
  return Object.keys(models).map((key) => {
    let meshes = 0, tris = 0;
    models[key].traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      meshes += 1;
      const g = o.geometry;
      if (g.index) tris += g.index.count / 3;
      else if (g.attributes.position) tris += g.attributes.position.count / 3;
    });
    return { key, meshes, tris: Math.round(tris) };
  });
}

// Проверка, что Three.js-объект действительно является группой моделей (для QA).
export function isModelGroup(obj) {
  return !!(obj && obj.isObject3D && obj.userData && obj.userData.blenderKey);
}
