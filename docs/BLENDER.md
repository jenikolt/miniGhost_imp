# miniGhost · Blender-модели (hero-ассеты)

Статус: **готово** (5 GLB, 6468 треугольников, 0 текстур).
Владелец исходников и скриптов: `blenderwright`. Рантайм-загрузчик `js/art/models.js` и gzip-base64
data-блок в HTML собирает `lead` через `tools/build.mjs` (см. раздел «Интеграция»).

---

## 1. Что готово

| Ключ | Название | Роль | GLB | Высота Y | Ширина X × Глубина Z | Треуг. | Верш. (glTF) | Матер. | Байт |
|---|---|---|---|---:|---|---:|---:|---:|---:|
| `armor` | Дозорный | Пустой доспех-страж | `assets/models/armor.glb` | 1.950 м | 0.947 × 0.664 м | 1448 | 4344 | 12 | 122 932 |
| `gargoyle` | Каменный страж | Горгулья-хранитель | `assets/models/gargoyle.glb` | 0.850 м | 0.908 × 0.646 м | 1354 | 4062 | 7 | 111 772 |
| `bust` | Скорбящая хозяйка | Мраморный бюст на пьедестале | `assets/models/bust.glb` | 1.150 м | 0.594 × 0.515 м | 1454 | 4362 | 11 | 122 436 |
| `owl` | Сова-хранительница | Пернатая свидетельница | `assets/models/owl.glb` | 0.500 м | 0.288 × 0.341 м | 1072 | 3216 | 11 | 91 764 |
| `raven` | Ворон-вестник | Предвестник на ветви | `assets/models/raven.glb` | 0.470 м | 0.350 × 0.495 м | 1140 | 3420 | 10 | 97 176 |

Итого: **6468 треугольников**, **546 080 байт** GLB (533.3 КиБ), **0 изображений и 0 текстур**,
**0 анимаций / скинов / камер / источников света** в файлах. Лимит `< 1500` треугольников на модель
соблюдён у всех: максимум 1454 (`bust`), запас 46 треугольников.

### Назначение и куда ставить

| Модель | Роль в сцене | Рекомендованная комната | Опора | Радиус коллайдера | Комментарий |
|---|---|---|---|---:|---|
| `armor` | Немой страж у входа, ориентир, «пустой доспех» | `hall`, `chapel` | пол | 0.42 м | Ставить у колонн, камина или в часовне. Смотрит в +Z. База 0.95 × 0.68 м (с плащом и мечом). |
| `gargoyle` | Горгулья-хранитель арки/лестницы | `hall`, `chapel`, `orangery` | пол | 0.36 м | Не ставить вплотную к стене: хвост и крылья выступают назад (Z до −0.271 у glTF). Постамент 0.60 × 0.52 м, размах крыльев 0.91 м. |
| `bust` | Мраморный бюст хозяйки замка, портрет-загадка | `library`, `dining`, `hall` | пол | 0.32 м | Ростовой бюст на пьедестале; у книжных шкафов, буфета или в простенке. Основание 0.59 × 0.52 м. |
| `owl` | Сова-хранительница, «свидетельница» | `library`, `dining`, `hall` | поверхность | 0.15 м | Ставить на подоконник, этажерку, перила, стол или полку на высоте 0.6–1.2 м. Без постамента. |
| `raven` | Ворон-вестник, предзнаменование | `hall`, `chapel`, `library` | поверхность | 0.18 м | Стол, каминная полка, ступень, подставка. Основание 0.34 × 0.29 м, хвост выступает назад. |

Все модели — статичные hero-реквизиты. Масштаб истинный (метры): не масштабируйте модели по-разному,
если нужна согласованная высота. Для посадки на поверхность поднимите `root.position.y` на высоту
поверхности; `y = 0` у модели — низ основания.

---

## 2. Оси, origin, габариты

Единицы — **метры**. Система координат glTF/Three.js:

- **+Y** — вверх;
- **+Z** — вперёд (лицо модели, остриё меча, клюв, носки лап);
- **+X** — влево для персонажа / вправо для зрителя, смотрящего на модель спереди;
- **origin** — центр основания на уровне пола (`y = 0`).

Исходники строятся в Blender в координатах Z-up / лицом в −Y; экспорт `export_yup=True` переводит
их в glTF: `(x, y, z)_blender → (x, z, −y)_gltf`. Поэтому +Z в Three.js — это «вперёд» модели.

| Модель | glTF bbox min (X, Y, Z) | glTF bbox max (X, Y, Z) | Центр основания |
|---|---|---|---|
| `armor` | −0.473, 0.000, −0.332 | +0.473, 1.950, +0.332 | (0, 0, 0), центр footprint |
| `gargoyle` | −0.454, 0.000, −0.271 | +0.454, 0.850, +0.375 | (0, 0, 0), центр восьмигранного постамента; голова/лапы выступают вперёд (+Z) |
| `bust` | −0.297, 0.000, −0.258 | +0.297, 1.150, +0.258 | (0, 0, 0), центр пьедестала |
| `owl` | −0.144, 0.000, −0.191 | +0.144, 0.500, +0.150 | (0, 0, 0), под лапами; хвост уходит назад (−Z) |
| `raven` | −0.174, 0.000, −0.277 | +0.177, 0.470, +0.218 | (0, 0, 0), центр круглого постамента; хвост уходит назад |

Проверки геометрии (выполняются в `pack_models.mjs` и `verify_three.mjs`):
`min.y = 0 ± 0.001`, X-центр в пределах 0.02 м, одна glTF-сцена и один узел, одна mesh-нода,
все нормали плоские (вершины разбиты по граням), UV отсутствуют.

---

## 3. Материалы

- Только **flat PBR**: `baseColorFactor`, `metallicFactor`, `roughnessFactor`, при необходимости
  `emissiveFactor` + `KHR_materials_emissive_strength`.
- **Нет** изображений, текстур, normal/roughness/emissive-карт, UV-развёрток. Всё встроено в GLB.
- Все материалы экспортированы с `doubleSided: true`: это нужно для тонких листов (плащ, вуаль,
  мембраны крыльев, рваные лоскуты) и одновременно страхует от неверного winding. Минус — небольшой
  оверхед по fill rate; для пяти статичных моделей он несущественен.
- Плоское затенение (`flat shading`) достигнуто тем, что все полигоны в Blender помечены
  `use_smooth = False`; glTF-экспорт пишет отдельные нормали на грань. Вершины в glTF поэтому
  разбиты (например, у `armor` 4344 glTF-вершин при 1448 треугольниках). Отдельный
  `material.flatShading = true` в Three.js не требуется.
- Каждый материал — отдельный primitive в glTF: `drawCalls` = 12 / 11 / 11 / 10 / 7
  (armor / bust / owl / raven / gargoyle).
- Эмиссия: `blood_gem` (слабый тлеющий гранат, strength 0.6), `ember` (3.0), `owl_iris` (3.6),
  `owl_glint` (2.2), `gargoyle_ember` (3.6), `raven_eye` (4.2). В Three.js r170 расширение
  `KHR_materials_emissive_strength` поддерживается `GLTFLoader` автоматически. Для выразительных
  тлеющих глаз желателен ACES/AgX tone mapping; bloom опционален.

### Материалы по моделям

| Модель | Материалы (имя в glTF) | Эмиссивные |
|---|---|---|
| `armor` | `armor_iron`, `armor_iron_dark`, `armor_iron_light`, `armor_steel`, `armor_brass`, `armor_brass_dark`, `armor_leather`, `armor_crimson`, `armor_crimson_dark`, `armor_blood_gem`, `armor_void`, `armor_ember` | `armor_blood_gem`, `armor_ember` |
| `gargoyle` | `gargoyle_stone`, `gargoyle_stone_dark`, `gargoyle_stone_light`, `gargoyle_stone_wing`, `gargoyle_moss`, `gargoyle_gargoyle_dark`, `gargoyle_gargoyle_ember` | `gargoyle_gargoyle_ember` |
| `bust` | `bust_marble`, `bust_marble_light`, `bust_marble_shadow`, `bust_marble_hair`, `bust_marble_lip`, `bust_plinth`, `bust_plinth_dark`, `bust_plinth_edge`, `bust_brass`, `bust_brass_dark`, `bust_blood_gem` | `bust_blood_gem` |
| `owl` | `owl_feather_dark`, `owl_feather_mid`, `owl_feather_wing`, `owl_owl_chest`, `owl_owl_face`, `owl_owl_eye_dark`, `owl_owl_iris`, `owl_owl_pupil`, `owl_owl_glint`, `owl_owl_beak`, `owl_owl_feet` | `owl_owl_iris`, `owl_owl_glint` |
| `raven` | `raven_raven_black`, `raven_raven_blue`, `raven_raven_wing`, `raven_raven_beak`, `raven_raven_eye`, `raven_bark`, `raven_bark_light`, `raven_stone`, `raven_stone_dark`, `raven_moss` | `raven_raven_eye` |

Примечание: у `owl` и `raven` в именах материалов получился двойной префикс
(`owl_owl_*`, `raven_raven_*`): ключи палитры уже начинались с `owl_`/`raven_`. На работу это не влияет.
Полные палитры (sRGB hex, metallic, roughness, emission) — в `tools/blender/models_manifest.json`
и `tools/blender/palette.py`.

### Палитра (сокращённо)

| Группа | Цвета (sRGB) |
|---|---|
| Сталь и латунь | `#4d5560` iron · `#2b3038` iron_dark · `#747d89` iron_light · `#a4acb8` steel · `#b88c4c` brass · `#7b5d34` brass_dark |
| Ткань и кожа | `#6d2029` crimson · `#43161d` crimson_dark · `#4d3124` leather · `#07080b` void |
| Камень | `#6b7175` stone · `#454b50` stone_dark · `#8d918f` stone_light · `#565d65` stone_wing · `#69744c` moss |
| Мрамор и пьедестал | `#d8d0c1` marble · `#ece5d9` marble_light · `#a79e90` marble_shadow · `#8e8478` marble_hair · `#c2b2a3` marble_lip · `#30323a` plinth · `#4c4f59` plinth_edge · `#1d1f25` plinth_dark |
| Сова | `#2c2737` feather_dark · `#40374f` feather_mid · `#3b3650` feather_wing · `#9b876d` owl_chest · `#dac8a8` owl_face · `#c79d57` owl_beak |
| Ворон | `#252938` raven_black · `#3a4a77` raven_blue · `#2c344f` raven_wing · `#373a48` raven_beak · `#4b3629` bark |
| Свет | `#ffb45c`/emissive `#ff8c2e` ember · `#ffbd57`/emissive `#ff9026` owl_iris · `#ff985c`/emissive `#ff5424` raven_eye · `#8f1f2b`/emissive `#6a1018` blood_gem |

---

## 4. Как модели сделаны

Пайплайн: **Blender 5.0 (MCP, 127.0.0.1:9876) → процедурные flat-shaded меши → GLB → валидация → Three.js / Cycles QA**.

- `tools/blender/mcp_client.py` — минимальный raw-socket клиент к запущенному Blender MCP
  (`{"type":"execute_code",...}`). В `exec`-режиме выставляет `__file__` для исполняемого скрипта.
- `tools/blender/ghostmesh.py` — чистая Python-библиотека низкополигональной геометрии:
  `box`, `beam`, `ellipsoid`, `octahedron`, `ering`, `loft`, `tube`, `disc_xz`, `plate_xz`,
  `sheet_grid`, ear-clipping для плоских пластин. `MeshBuilder` копит треугольники с ключами материалов.
- `tools/blender/palette.py` — палитра PBR (sRGB hex → linear при создании материалов Blender).
- `tools/blender/models_armor.py`, `models_gargoyle.py`, `models_bust.py`, `models_birds.py` — процедурные
  конструкторы `build_armor()`, `build_gargoyle()`, `build_bust()`, `build_owl()`, `build_raven()`.
- `tools/blender/build_heroes.py` — точка входа для MCP:
  1. создаёт **изолированную временную сцену** `miniGhost_heroes_BUILD_TMP` (основная сцена и её объекты не трогаются);
  2. собирает каждую модель, ставит низ на `y = 0`, масштабирует под целевую высоту (1.95 / 0.85 / 1.15 / 0.50 / 0.47 м);
     для `armor` центрирует footprint по XZ;
  3. создаёт Blender-меши с `use_smooth = False`, материалами Principled BSDF (`use_backface_culling = False` → `doubleSided`);
  4. экспортирует GLB через `bpy.ops.export_scene.gltf` (`use_selection=True`, `use_active_scene=True`, `export_yup=True`,
     `export_normals=True`, `export_texcoords=False`, `export_animations=False`, `export_materials='EXPORT'`);
  5. удаляет все временные объекты, меши, материалы, сцену и восстанавливает активную сцену хоста;
  6. **не сохраняет** `.blend` (`bpy.ops.wm.save_mainfile` не вызывается). Отчёт — `tools/blender/build_report.json`.
- `tools/blender/pack_models.mjs` — валидирует GLB (магия, версия, сцена/узлы, бюджет, `min.y`, X-центр,
  отсутствие UV/текстур, нормали, flat) и пишет `tools/blender/models_manifest.json` (метаданные + палитра).
  **Не пишет `js/art/models.js`** и не содержит base64.
- `tools/blender/verify_three.mjs` — грузит все GLB через настоящий `three/addons/loaders/GLTFLoader.js`
  в Node (`GLTFLoader.parse(ArrayBuffer)`), сверяет треугольники, вершины, габариты, материалы и текстуры;
  пишет `tools/blender/three_check_report.json`.
- `tools/blender/render_sheet.py` + `render_cfg.json` — рендер-постановка в Blender MCP: импортирует **готовые GLB**
  из `assets/models/`, расставляет их на подиумы в тёмной галерее (готические окна, свечи, ковёр, подиумы),
  рендерит Cycles CPU в `qa/blender-models.render.png`, затем восстанавливает сцену хоста.
- `tools/blender/compose_sheet.py` — Pillow-композитинг: заголовок, спецификация, легенда, виньетка, рамка →
  `qa/blender-models.png` (1920×1080).

### Пересборка (из корня `miniGhost/`)

```powershell
# 0. Нужен запущенный Blender 5.0 с BlenderMCP на 127.0.0.1:9876
python tools\blender\mcp_client.py exec tools\blender\build_heroes.py   # GLB + build_report.json
node   tools\blender\pack_models.mjs                                   # валидация + models_manifest.json
node   tools\blender\verify_three.mjs                                  # Three.js GLTFLoader.parse, 5/5

# Рендер общей страницы (Cycles CPU, 1920×1080, 48 сэмплов; ~49 с)
python tools\blender\mcp_client.py exec tools\blender\render_sheet.py  # qa/blender-models.render.png
python tools\blender\compose_sheet.py                                  # qa/blender-models.png
```

Для черновика рендера уменьшите `res_x/res_y/samples` в `render_cfg.json` (например, 960×540, 24 сэмпла — ~7 с).
`mcp_client.py` пишет лог последнего вызова в `tools/blender/last_result.json` (в `.gitignore` не входит;
файл можно удалить после проверки).

### Изоляция от чужих сцен

Blender MCP — общий процесс. Оба скрипта (`build_heroes.py` и `render_sheet.py`) работают так:

```
host scene "Scene" (не меняется)
  └─ временная сцена miniGhost_*_TMP  ← вся работа здесь
       ├─ импорт/сборка моделей
       ├─ экспорт GLB или рендер
       └─ finally: удалить временные data-blocks, вернуть активную сцену хоста, НЕ сохранять .blend
```

Подтверждение из `build_report.json` (`cleanup`): `restored_scene: true`, `host_file_unchanged: true`,
`new_objects_left: []`, `lost_objects: []`, `temp_scene_removed: true`, `saved: false`.
Для финального рендера — `render_report.json`: `restored_scene: true`, `host_file_unchanged: true`,
`leftovers: {}`, `lost: {}`, `saved: false`.

---

## 5. Интеграция

### 5.1. Как устроено сейчас (после решения lead)

Изначальный контракт предлагал встроить base64 в `js/art/models.js`, но файл с пятью data URL занял
~746 КБ (728 КБ base64) и нарушил жёсткий лимит 30k токенов на JS-файл. По решению lead:

- **исходники** — `assets/models/*.glb` (этот отчёт, скрипты и рендер остаются здесь);
- **payload** — `tools/build.mjs` сжимает каждый GLB в gzip (level 9) и кладёт base64 в HTML-блок
  `<script id="mg-model-data" type="application/json">{"armor":"...","gargoyle":"...",...}</script>`;
- **загрузчик** — компактный `js/art/models.js` (≈3.6 КБ): `loadBlenderModels()` читает data-блок,
  декодирует base64 → `DecompressionStream('gzip')` → `ArrayBuffer` → `GLTFLoader.parseAsync(buffer, '')`;
- `tools/blender/pack_models.mjs` **не трогает** `js/art/models.js` и не генерирует base64.

Размеры payload для справки (gzip level 9): **112 882 Б** gzip, **150 516 символов** base64 на все 5 моделей
(armor 32 616, gargoyle 33 084, bust 32 352, owl 23 652, raven 28 812). Это ~147 КБ в HTML вместо ~728 КБ в JS.

### 5.2. Пример: штатный загрузчик

```js
import { loadBlenderModels, describeModels } from './art/models.js';

const { models, errors, available } = await loadBlenderModels();
// models.armor, models.gargoyle, ... — THREE.Group с origin в центре основания, +Y вверх, +Z вперёд.
if (models.armor) {
  models.armor.position.set(-1.7, 0, 4.2);
  models.armor.rotation.y = 0.1; // поворот вокруг Y; 0 = смотрит в +Z
  scene.add(models.armor);
}
console.log('Blender models:', describeModels(models)); // [{ key, meshes, tris }, ...]
```

Требования к странице: наличие data-блока `mg-model-data` (его обновляет `tools/build.mjs`) и браузер
с `DecompressionStream` (Chrome/Edge 80+, Firefox 113+, Safari 16.4+). Для `file://` всё работает без сети,
если payload уже в HTML.

### 5.3. Пример: прямой `GLTFLoader.parse`

Если модель загружается не через штатный загрузчик, порядок такой:

```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

async function loadGlbBuffer(arrayBuffer) {
  const loader = new GLTFLoader();
  // onLoad / onError-форму также поддерживает loader.parse(buffer, '', onLoad, onError)
  const gltf = await loader.parseAsync(arrayBuffer, '');
  const root = gltf.scene;              // один узел, один меш, origin в центре основания
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  return root;
}

// 1) из HTML data-блока (gzip-base64):
const payload = JSON.parse(document.getElementById('mg-model-data').textContent);
const gz = Uint8Array.from(atob(payload.armor), (c) => c.charCodeAt(0));
const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
const buffer = await new Response(stream).arrayBuffer();
const armor = await loadGlbBuffer(buffer);
scene.add(armor);

// 2) из обычного ArrayBuffer (fetch GLB-файла, dev-сервер и т.п.):
// const raw = await (await fetch('./assets/models/armor.glb')).arrayBuffer();
// const armor = await loadGlbBuffer(raw);
```

Если нужна именно callback-форма `GLTFLoader.parse`:

```js
new GLTFLoader().parse(buffer, '', (gltf) => scene.add(gltf.scene), (err) => console.error(err));
```

### 5.4. Размещение и поворот

- `obj.rotation.y = Math.atan2(target.x - obj.position.x, target.z - obj.position.z)` — повернуть модель
  «лицом» к точке `target` (базовое направление лица — +Z).
- `armor`, `bust` — на пол (`y = 0`).
- `gargoyle` — на пол, на невысокий плинт или в нишу; при установке на подиум поднимите `position.y`.
- `owl`, `raven` — на поверхность высотой 0.6–1.2 м; их `y = 0` — низ лап / постамента.
- Коллайдеры (радиусы из `models_manifest.json`): 0.42 / 0.36 / 0.32 / 0.15 / 0.18 м;
  при повороте модели на 90° учитывайте, что глубина у `raven` (0.495 м) больше ширины.
- Клон модели для второго экземпляра: `const copy = root.clone(true)` (геометрия и материалы общие,
  анимаций и скелета нет). Если меняете материалы у копии — клонируйте и материал.
- Тени: включите `castShadow`/`receiveShadow` у мешей; `doubleSided` уже выставлен в материале.
- Свет: металл (`armor`, латунь, `raven` с металлическим отливом) выигрывает от `scene.environment`
  (PMREM) и тёплого/холодного контрового света; тёмные металлы не стоит оставлять только с ambient.
- Эмиссия: имена материалов с эмиссией — в таблице раздела 3 и в `emissiveMaterials` манифеста.
  Для «тлеющих» глаз достаточно ACES tone mapping; bloom — по вкусу.

### 5.5. Метаданные

`tools/blender/models_manifest.json` (`schema: minighost.models.manifest.v1`) содержит для каждой модели:
`file`, `bytes`, `triangles`, `vertices`, `drawCalls`, `bounds {min,max,size,center}`, `height/width/depth`,
`materials [{name, hex, metallic, roughness, doubleSided, emissionHex?, emissiveStrength?}]`,
`emissiveMaterials`, `placement {rooms, anchor, colliderRadius, note}`, `title/role/description/materialNotes`.
Манифест — только метаданные (без base64) и не является рантайм-зависимостью.

---

## 6. QA и проверки

### 6.1. Three.js `GLTFLoader.parse` — PASS 5/5

`node tools/blender/verify_three.mjs` (Node v24.20.0, Three.js r170, `three/addons/loaders/GLTFLoader.js`):
все пять GLB разобраны в `THREE.Group`; проверки треугольников, вершин, габаритов, `min.y = 0`,
X-центрирования, числа материалов, отсутствия текстур и UV, `doubleSided` — все `true`.
Отчёт: `tools/blender/three_check_report.json`.

| Модель | Треугольники (факт / манифест) | Вершины (факт / манифест) | Время parse в Node | Габариты X × Y × Z, м |
|---|---:|---:|---:|---|
| `armor` | 1448 / 1448 | 4344 / 4344 | 11.2 мс | 0.947 × 1.950 × 0.664 |
| `gargoyle` | 1354 / 1354 | 4062 / 4062 | 3.3 мс | 0.908 × 0.850 × 0.646 |
| `bust` | 1454 / 1454 | 4362 / 4362 | 5.8 мс | 0.594 × 1.150 × 0.515 |
| `owl` | 1072 / 1072 | 3216 / 3216 | 2.1 мс | 0.288 × 0.500 × 0.341 |
| `raven` | 1140 / 1140 | 3420 / 3420 | 2.5 мс | 0.350 × 0.470 × 0.495 |

### 6.2. Импорт GLB в Blender

`render_sheet.py` импортирует именно `assets/models/*.glb` и считает треугольники после импорта:
1448 / 1354 / 1454 / 1072 / 1140 — совпадает с экспортом. Это подтверждает, что файлы читаются
сторонним импортёром glTF, а не только «своим» экспортёром.

### 6.3. Общий рендер `qa/blender-models.png`

- Размер: **1920×1080**, PNG, 2 769 566 Б (≈2.64 МиБ). Сырой рендер без типографики — `qa/blender-models.render.png`
  (1 954 020 Б).
- Движок: **Cycles CPU**, 48 сэмплов, adaptive sampling + denoise, AgX (`AgX - Medium High Contrast`),
  exposure 0.32, 49.1 с. Сцена: тёмная галерея с тремя стрельчатыми витражами, подиумами, свечами и ковром;
  модели стоят в истинном относительном масштабе (1 единица = 1 м).
- Постановка: `raven` слева на подиуме 0.84 м, `armor` в центре-слева на полу, `bust` на полу,
  `gargoyle` на подиуме 0.29 м, `owl` справа на подиуме 0.69 м.
- Типографика: обложка «Герои полуночи», спецификация (6468 tris · 5 GLB · 0 текстур · GLB 533 КБ ·
  GLTFLoader.parse 5/5 OK · Cycles 1080p), легенда с названиями, ключами, высотами, треугольниками и палитрами.

### 6.4. Про браузерный рендер (ограничение песочницы)

В песочнице субагента `blenderwright` не удалось запустить Chromium/Chrome для скриншота через Playwright:
`playwright-core` падает на `spawn EPERM` (Node не может открывать pipe-каналы), прямой запуск Chrome
падает на `mojo` (`platform_channel.cc: Check failed ... Отказано в доступе`), Firefox headless также
не стартует. Поэтому:

- загрузка моделей в **Three.js r170** проверена через `GLTFLoader.parse` в Node — **5/5 OK** (это тот же
  код загрузчика, что и в браузере; отличие только в отсутствии WebGL-контекста);
- визуальная проверка выполнена рендером **Cycles** по импортированным GLB — `qa/blender-models.png`;
- финальный браузерный QA игры (`npm run qa` / `index.html`) — за `lead`; в окружении с рабочим Chrome
  его нужно прогнать отдельно. Отдельный браузерный QA-скрипт моделей в репозитории не оставлен,
  чтобы не дублировать `tools/qa.mjs` и не тащить непроверенный код.

### 6.5. Что не проверялось автоматически

- Визуальный вид в самой игре при её освещении/постобработке (проверяется на общем QA игры).
- Производительность на целевом GPU при включённых тенях и bloom (5 моделей, 7–12 draw calls каждая,
  < 550 КБ GLB — ожидаемо дёшево).
- Кросс-браузерность `DecompressionStream` (поддержка браузеров указана в 5.2).

---

## 7. Ограничения и возможные улучшения

- Все материалы `doubleSided` — для плоских листов это обязательно, для закрытых тел можно было бы
  включить backface culling и немного сэкономить fill rate. Не делалось, чтобы не усложнять экспорт.
- Модели статичны: один меш, 7–12 материалов на модель, без LOD и анимаций. Для hero-реквизита этого достаточно;
  анимация возможна только на уровне группы (покачивание, поворот, лёгкое парение) или шейдера.
- Двойной префикс в именах материалов `owl_*`/`raven_*` — косметика, на загрузку не влияет.
- `bust` — самая «плотная» по бюджету (1454 из 1500); при добавлении деталей сначала резать декор
  (бусины ожерелья, складки, диадему), а не лицо/силуэт.
- Лицо бюста и шлем доспеха — намеренно обобщённые low-poly формы; вблизи (крупнее, чем на общем рендере)
  они читаются как стилизованная скульптура, а не анатомический портрет.
- Для дополнительного глянца можно добавить в игру лёгкий bloom на эмиссивные материалы глаз и свечей;
  в самом GLB bloom не встроен.

---

## 8. Инвентарь файлов

```
assets/models/
  armor.glb  gargoyle.glb  bust.glb  owl.glb  raven.glb      # 5 GLB, 546 080 Б, 6468 tris
qa/
  blender-models.png                                          # итоговый лист 1920×1080 (2.64 МиБ)
  blender-models.render.png                                   # сырой Cycles-рендер без типографики
docs/
  BLENDER.md                                                  # этот отчёт
tools/blender/
  mcp_client.py                                               # raw-socket клиент к Blender MCP
  ghostmesh.py  palette.py                                    # low-poly примитивы и палитра
  models_armor.py  models_gargoyle.py  models_bust.py  models_birds.py
  build_heroes.py  build_report.json                          # сборка/экспорт GLB + отчёт
  pack_models.mjs  models_manifest.json                       # валидация GLB + метаданные (без base64)
  verify_three.mjs  three_check_report.json                   # GLTFLoader.parse в Three.js r170
  render_sheet.py  render_cfg.json  render_report.json        # Cycles-постановка в Blender MCP
  compose_sheet.py                                            # типографика/рамка/виньетка (Pillow)
```

Не входит в зону ответственности `blenderwright` и не изменялось после передачи: `js/art/models.js`
(компактный загрузчик lead, ≈3.6 КБ), `index.html`, `tools/build.mjs`, `dist/`, остальные `js/**`,
`css/**`, чужие `qa/**`. Base64 в `js/art/models.js` не встраивается: payload лежит в HTML-блоке
`mg-model-data` и собирается `tools/build.mjs`.

---

## 9. Чек-лист приёмки

- [x] 5 hero-моделей: `armor`, `gargoyle`, `bust`, `owl`, `raven`.
- [x] Все < 1500 треугольников: 1448 / 1354 / 1454 / 1072 / 1140 (итого 6468).
- [x] Высоты: 1.95 / 0.85 / 1.15 / 0.50 / 0.47 м; истинный масштаб в метрах.
- [x] +Y вверх, +Z вперёд, origin в центре основания, `min.y = 0`, X-центр ≤ 0.003 м.
- [x] Flat/low-poly, плоские нормали; 0 внешних текстур, 0 UV, 0 изображений.
- [x] GLB экспортированы в `assets/models/`; `js/art/models.js` не перезаписывается нашими скриптами.
- [x] `GLTFLoader.parse` (Three.js r170) — 5/5 OK; отчёт `three_check_report.json`.
- [x] Blender-рендер `qa/blender-models.png` 1920×1080 из импортированных GLB; `render_report.json`.
- [x] `docs/BLENDER.md` с размерами, треугольниками, назначением, местом установки и примерами загрузки.
- [x] Blender MCP: изолированные временные сцены; сцены/файлы хоста не изменены; `.blend` не сохранён;
      `build_report.json` и `render_report.json` подтверждают чистый cleanup.
- [x] Браузерный Chrome-скриншот в песочнице недоступен (см. 6.4) — задокументировано, не выдаётся за выполненное.
