# miniGhost · контракт модулей и мира

Документ фиксирует границы файлов, API и координаты. Читайте его перед работой.
Общие правила: ES-модули, `import * as THREE from 'three'`; никаких сетевых запросов и внешних ассетов;
никакого верхнеуровневого доступа к DOM, кроме `art/textures.js` (canvas) и UI. Не редактируйте чужие файлы.
Комментарии и пользовательские тексты — на русском. Каждый крупный JS-файл — 600–800 строк, не более 800
(проверка: `node tools/check-modules.mjs`). Не создавайте лишних PointLight: бюджет света задаёт `castle.js` + фонарь игрока.

## Карта мира (метры, Y вверх, X на восток, Z на юг)

| Комната | id | Внутренние границы X | Внутренние границы Z | Высота | Вход из галереи |
|---|---|---|---|---|---|
| Главная галерея | hall | -11.0 … 11.0 | -3.3 … 3.3 | 4.2 | спавн (-8.65, 0.55), взгляд на восток |
| Библиотека | library | -11.8 … -2.6 | -13.8 … -3.3 | 3.9 | проём x -8.4…-6.0 в z=-3.3 |
| Трапезная | dining | -11.8 … -2.6 | 3.3 … 13.2 | 4.0 | проём x -8.4…-6.0 в z=3.3 |
| Кухня | kitchen | 2.6 … 11.8 | 3.3 … 13.2 | 3.6 | проём x 6.0…8.4 в z=3.3 |
| Часовня | chapel | 2.6 … 11.8 | -14.6 … -3.3 | 5.0 | проём x 6.0…8.4 в z=-3.3 |
| Зимний сад | orangery | 11.0 … 20.6 | -4.8 … 4.8 | 4.4 | арка z -1.3…1.3 в x=11.0 |

Стены имеют толщину ~0.3 м и стоят СНАРУЖИ внутренних границ. Проёмы шириной 2.4 м (арка 2.6 м),
высота проёмов 2.9 м (арка 2.8 м). Пол y=0. Игрок — капсула радиуса 0.28, глаза на 1.62.
Внешний фон — ночь. Полы всех комнат непрерывны в проёмах. Через стены ничего не видно.

## art/textures.js и art/materials.js (владелец: painter)

`export function buildTextures()` → `{ [name]: THREE.CanvasTexture }`.
`export function createMaterials(textures)` → `{ [key]: THREE.Material }`.
Текстуры рисуются кодом на canvas, пиксель-арт, без сглаживания; `NearestFilter`, `generateMipmaps=false`,
`colorSpace = THREE.SRGBColorSpace`, `anisotropy=1`. Тайлы — 64×64, `RepeatWrapping`.
Уникальные картинки — `ClampToEdgeWrapping`. Нужные имена текстур:

* Тайлы: `stoneWall`, `stoneWallDark`, `plaster`, `plasterGreen`, `brick`, `flagstone`, `woodFloor`,
  `mossStone`, `wood`, `woodDark`, `woodLight`, `woodRed`, `metal`, `brass`, `stone`, `stoneLight`,
  `whiteTile`, `fabricRed`, `fabricGreen`, `fabricBlue`, `fabricCream`, `paper`,
  `booksWarm`, `booksRed`, `booksGreen`, `booksOld`.
* Уникальные: `rugRed`, `rugGreen`, `rugBlue` (ковры 64×96 или 96×64, узор с каймой),
  `windowMoon` (48×72, стрельчатое окно с луной), `stainedGlass` (64×96, готический витраж),
  `portraitLady`, `portraitLord`, `portraitFounder` (48×64, тёмные портреты с лицом/силуэтом),
  `tapestryA`, `tapestryB` (48×80, гобелены), `mirror` (48×64, тусклое зеркало),
  `clockFace` (48×48, циферблат со стрелками на 23:59), `glow` (32×32, белый радиальный ореол на прозрачном).
* Дополнительно можно: `roseWindow`, `moonSky`, `ivyTile` — если нужно.

Стиль: старая дешёвая инди-хоррор игра, 1998–2004, но со вкусом. Палитра: глубокий сине-зелёный мрак
(#0b1217, #14252a, #1d3838), замшелый камень (#3d4b45, #56665a), тёмное дерево (#3a2418, #5a3723),
тёплый воск/янтарь (#d8a557, #ffc477, #ffe2a3), приглушённый бордовый (#6b2e36), холодный лунный
(#86b7c7), болотно-зелёный (#486048). Не делайте текстуры слишком тёмными: итоговый кадр проходит
пост-шейдер с лёгким затемнением. Контраст и читаемость важнее мелкой детализации.

Материалы (ключи `mats`), которые обязаны существовать:
`wallStone`, `wallStoneDark`, `wallPlaster`, `wallPlasterGreen`, `brick`, `stoneFloor`, `woodFloor`,
`mossStone`, `wood`, `woodDark`, `woodLight`, `woodRed`, `metal`, `brass`, `stone`, `stoneLight`,
`whiteTile`, `fabricRed`, `fabricGreen`, `fabricBlue`, `fabricCream`, `paper`,
`booksWarm`, `booksRed`, `booksGreen`, `booksOld`, `rugRed`, `rugGreen`, `rugBlue`,
`windowMoon`, `stainedGlass`, `portraitLady`, `portraitLord`, `portraitFounder`,
`tapestryA`, `tapestryB`, `mirror`, `clockFace`, `candleWax`,
`flameOuter`, `flameInner`, `ember`, `glowWarm`, `glowCold`,
`accentRed`, `accentGold`, `accentBone`, `accentGreen`, `ink`, `water`.
Освещаемые поверхности — `MeshLambertMaterial` (fog:true). Окна, витраж, портреты, зеркало, циферблат,
пламя и угли — `MeshBasicMaterial` (fog:false или true — по вкусу; окна/витраж должны читаться как источник
света). `glowWarm` и `glowCold` — `THREE.SpriteMaterial` с map=`glow`, additive, depthWrite=false.
`flameOuter` (#ff9b32), `flameInner` (#fff0b4), `ember` (#ff5a1f) — Basic без карты.

## world/kit.js (готов, владелец: lead)

`BuildKit`: `box(key,w,h,d,x,y,z,opts)`, `cyl(key,rt,rb,h,x,y,z,opts)`, `cone`, `sphere`, `crystal`,
`plane(key,w,h,x,y,z,opts)`, `beam(key,ax,ay,az,bx,by,bz,thickness,opts)`, `torus`, `mesh(key,geometry,x,y,z,opts)`
(динамический меш), `addGeo(key,geometry,opts)`, `flush(parent)`. Координаты — ЦЕНТР примитива.
`opts.uv=[su,sv]` масштабирует UV (для тайлов 2×2 м: `uv:[w/2,h/2]`). `opts.rx,ry,rz` — поворот.
`plane` по умолчанию смотрит в +Z. Пол: `rx:-Math.PI/2`. Стена, смотрящая на юг (+Z): `ry:0`;
на север: `ry:Math.PI`; на восток (+X): `ry:Math.PI/2`; на запад: `ry:-Math.PI/2`.
Также экспортируются `createFlame(mats,x,y,z,scale)`, `createGlow(mats,x,y,z,size,opacity,kind)`,
`flickerFlame(flame,glow,time,strength,phase,lit)`, `addCollider`, `makeRng`, `lerp`, `damp`, `clamp`,
`easeOutCubic`. Статичные примитивы сливаются по материалу в 1–2 draw call на материал. Динамику
(дверцы, пламя, качающиеся предметы) делайте через `mesh` / `new THREE.Mesh` и добавляйте в свою группу.

## world/castle.js (владелец: architect)

`export function buildCastle(mats, textures)` → `{ group, colliders, lights, setRoomLit(room,lit,instant), update(dt,time,playerPos) }`.
Строит: все полы, стены с проёмами, потолки/балки, арки и наличники проёмов, плинтусы и панели,
входные врата на западе галереи (заперты, декоративны), окна/витраж (север часовни), стеклянную
крышу и стены зимнего сада, колонны, потолочные светильники/люстры, настенные бра/факелы.
`colliders` — AABB `{minX,maxX,minZ,maxZ,tag}` всех стен и колонн; в проёмах коллизий нет.
`lights.rooms[room]` — по одному `PointLight` на комнату (6 шт.), без теней. `setRoomLit` меняет
яркость/цвет комнаты при зажжении свечи (плавно в update). hall всегда «тёплый».
`update` мерцает свет и огонь декоративных светильников.
Точки проёмов и границы — из таблицы выше. Пол в проёмах общий. Убедитесь, что из галереи
видны все четыре двери; декор не перекрывает проходы шириной 2.4 м.
Освещение: `AmbientLight`/фон/туман добавляет lead в game.js. Ваши PointLight: distance ~ 8–12,
decay 1.6–2.0, интенсивность подберите так, чтобы комнаты читались (ориентир: unlit ~0.45–0.65 от lit).
Hall: тёплый янтарь. Library: тёплый жёлтый. Dining: янтарь/свечи. Kitchen: оранжевый очаг.
Chapel: холодный лунно-голубой + тёплый акцент у алтаря (одним светом — голубовато-белый).
Orangery: холодный зелёно-голубой лунный.

## world/props-*.js (владельцы: props-west, props-east)

Каждый файл экспортирует `export function build<Room>Props(mats, textures)` и возвращает
`{ group, colliders, hotspots, api, update(dt,time) }`. Никаких PointLight. Вся геометрия — в `group`.
`hotspots`: `{ id, room, verb, label, point:[x,y,z], range?:number }` — точка прицеливания в мире;
все точки достижимы с пола с учётом ваших коллизий. `api` — методы, перечисленные ниже; `setCandleLit(lit)`
идемпотентен и вызывается при загрузке сохранения. `update` анимирует пламя, створки, качели и т.п.
без тяжёлых вычислений и без создания объектов каждый кадр.
Координаты и точки Interaction (используйте эти точки для hotspots):
- Hall: `hall-bell` [2.45,1.18,-2.55]; `hall-clock` [-2.85,1.65,-2.85]; `hall-mirror` [-10.50,1.55,1.65];
  `hall-chest` [-9.25,0.68,2.42]; `hall-fireplace` [0.15,0.72,3.02].
  api: `ringBell(strong)`, `disturbClock()`, `openChest()`, `stokeFire()`.
- Library: `library-candle` [-8.08,1.15,-7.35] (из CANDLES); `library-tome` [-6.95,1.07,-7.28];
  `library-globe` [-9.72,1.10,-5.20]; `library-ladder` [-10.26,1.80,-8.70] range 3.0.
  api: `setCandleLit(lit)`, `openTome()`, `spinGlobe()`, `nudgeLadder()`.
- Dining: `dining-candle` [-7.92,1.18,7.55] (из CANDLES); `dining-musicbox` [-3.52,1.30,8.15];
  `dining-portrait` [-11.20,2.05,8.00] range 3.2.
  api: `setCandleLit(lit)`, `playMusicBox()`, `disturbPortrait()`.
- Kitchen: `kitchen-candle` [7.06,1.12,8.35] (из CANDLES); `kitchen-cheese` [5.72,1.02,8.60];
  `kitchen-cauldron` [9.55,1.25,10.35] range 3.0; `kitchen-catbowl` [6.20,0.38,3.86].
  api: `setCandleLit(lit)`, `stirCauldron()`, `takeCheese()`, `setBowlCheese(has)`.
- Chapel: `chapel-candle` [6.30,1.28,-13.55] (из CANDLES); `chapel-organ` [10.72,1.35,-8.35];
  `chapel-window` [7.20,2.35,-13.75] range 5.2.
  api: `setCandleLit(lit)`, `playOrgan()`, `pulseWindow()`.
- Orangery: `orangery-candle` [18.55,1.15,-3.30] (из CANDLES); `orangery-fountain` [16.00,0.95,0.20] range 3.2;
  `orangery-swing` [14.05,1.22,2.75].
  api: `setCandleLit(lit)`, `startFountain()`, `pushSwing()`.

### Зоны и занятые места (не перекрывать!)

* Hall: спавн (-8.65, 0.55); проходы через всё помещение; камин южной стены x -1.3…1.6; часы северной
  стены x -3.4…-2.3; колокол x 2.0…2.9; сундук x -9.9…-8.6, z 1.9…2.9; зеркало на западе. Можно:
  два комплекта доспехов у колонн, скамья, гербовые щиты, подсвечники, гобелены, ковровая дорожка.
* Library: стол [-8.25…-6.05, -8.55…-7.15], стул; шкафы вдоль западной/северной/восточной стен
  (глубина ≤0.55), стремянка у западной стены z≈-8.7; глобус у (-9.95,-5.2); кресло; не перекрывайте
  вход и проход вокруг стола (минимум 1.1 м).
* Dining: стол [-7.85…-5.95, 5.15…10.05]; стулья вокруг; камин на западе x≈-11.45, z 6.4…9.6;
  буфет/шкатулка у восточной стены x≈-3.15, z 7.4…8.9; шкаф с посудой у южной стены; проходы
  у стен ≥1.0 м; вход с севера x -7.2.
* Kitchen: стол [5.10…7.60, 8.10…9.40]; очаг на восточной стене z 8.6…11.1 (выступ до x=10.8),
  котёл у (9.75,10.55); миска (6.2,3.84); полки/буфет у западной и южной стен; НЕ занимать
  норы: восточная (x≈11.5,z≈11.45) и южная (x≈8.35,z≈12.96), а также маршруты мышей из MICE.holes.
  Свободный проход от двери (7.2, 3.3) к столу и от стола к очагу.
* Chapel: алтарь в северной части z -14.1…-12.9, x 5.4…9.0; кафедра/аналой; орган у восточной стены
  x 10.4…11.75, z -10.2…-6.5 (выступ до x=10.45); скамьи двумя блоками x 3.6…5.6 и 8.7…10.3,
  z от -11.9 до -6.4, с проходами; центральный проход x 5.7…8.6 свободен. Свеча на алтаре слева
  (x≈6.25), витраж — на северной стене (его рисует архитектор; не дублируйте).
* Orangery: фонтан в центре (16.0, 0.2) R≈1.15, коллизия квадратом 14.75…17.25 × -1.05…1.45;
  качели на юго-западе x 13.5…14.7, z 2.2…3.3; пьедестал свечи (18.55,-3.3); растения/кадки
  вдоль стен; скамья у северной стены; проход от арки (11,0) к центру и вокруг фонтана ≥1.1 м.
  Коллизии качелей и пьедестала — небольшие, чтобы можно было подойти к hotspot-точкам.
* Не блокируйте дверные проёмы и полосы шириной 1.2 м перед ними (по обе стороны стены).

## entities/*.js (владелец: beastkeeper)

`ghosts.js` → `export class GhostManager { constructor(scene, { onEvent } = {}); spawn(id, opts={}); update(dt,time,playerPos,camera) → {strength, ids}; clear(); has(id); get count(); dispose(); }`.
`id` — ключ из config.GHOSTS. `opts`: `{ x, z, y?, path?:[[x,z],...], facePlayer?:boolean, duration?:number, fromPlayer?:boolean }`.
Призрак появляется с мерцанием, плавно движется/парит/танцует (у каждого типа свой силуэт и пластика),
исчезает по таймеру или при `clear()`. Возвращаемый `strength` 0..1 — близость/интенсивность для пост-эффекта.
События: `onEvent('ghost-spawn',{id})`, `onEvent('ghost-gone',{id})`. Без звука, без DOM.
Модели — низкополигональные, «дешёвый инди-хоррор»: балахон, капюшон, светящиеся глаза, ореол, полупрозрачность,
пиксельные спрайты-частицы; у каждого типа узнаваемый акцент (книга, веер/подол, поварёшка, шляпа и т.п.).
Не используйте PointLight. Материалы создавайте сами (MeshBasic/аддитивные). Призраки не сталкиваются с мебелью.

`cat.js` → `export class CastleCat { constructor(scene, { onEvent, getMice } = {}); update(dt,time,playerPos) → {near, state}; getPosition(out?); get distance?; pet(playerPos) → {ok, firstTime, count}; call(playerPos); feedBowl() → boolean; setFriendly(v); isNear(playerPos, r); reset(); dispose(); }`.
Кот Уголёк: чёрный, янтарные глаза, светлая грудка/лапки, низкополигональная модель с анимацией
ходьбы/бега/сидения/прыжка/поглаживания. Патруль по CAT.waypoints (используйте их, можно уточнять ожидания),
реакция на мышей (getMice() → массив с x,z,state): стойка, крадущийся шаг, погоня, мышь убегает.
События: `meow`, `purr`, `pounce`, `step`, `fed`, `eat`. `feedBowl()` — кот идёт к миске, ест, затем
становится ласковее/следует за игроком (trust). `pet` — мурчание, сердечки/искры, счётчик. Без света и DOM.

`mice.js` → `export class MouseColony { constructor(scene, { onEvent } = {}); setCat(cat); update(dt,time,playerPos); getMice() → [{id,x,z,state}]; getState(); reset(); dispose(); }`.
3–5 мышей в норах из MICE.holes (кухня ×2, трапезная, библиотека). Выглядывают, бегают по route,
замирают, грызут; убегают от кота/игрока в нору. Маленькие серые/бежевые низкополигональные модели
с ушами, хвостом, чёрными глазками-бусинами; пиксельные. События: `squeak`, `peek`, `flee`.
Без света и DOM.

## core/audio.js (владелец: soundwright)

`export class CastleAudio` (процедурный Web Audio, без файлов). API: `async unlock()`, `setEnabled(bool)`,
`setMusicEnabled(bool)`, `setZone(room)`, `update(dt, time, info={ghost:0, moving:false})`, `play(name, opts={})`,
`setMaster(v)`, `suspend()`, `resume()`, `dispose()`.
Имена `play`: uiClick, uiOpen, uiClose, stepStone, stepWood, stepCarpet, candleLight, candleFlare, bookOpen,
pageTurn, globeSpin, ladderCreak, musicBox, organ, bellSmall, bell, chestOpen, clockTick, fireStoke, catMeow,
catPurr, catPounce, mouseSqueak, cheeseTake, bowlPlace, cauldronStir, fountainStart, swingCreak, ghostWhisper,
ghostAppear, ghostVanish, notePickup, chime, deny, ending, unlock. `setZone` переключает эмбиент (плавно).
Нужны: низкий гул/ветер, тиканье часов в галерее, треск огня/котла, скрипы, далёкое эхо; музыкальная
шкатулка (вальс), орган (аккорды), колокол (негармонические частичные тона), мурчание, мяуканье, писк мышей,
шаги по камню/дереву/ковру, шёпот/вздох призрака. Всё процедурное, CPU-экономное, с ограничением голосов
и обязательной очисткой узлов. `unlock()` безопасен при suspended/без AudioContext. Никакого DOM и Three.js.

## art/models.js + assets/models + tools/blender (владелец: blenderwright)

Через Blender MCP (raw socket 127.0.0.1:9876, см. `blender_work/rpc.py`, команда `{"type":"execute_code","params":{"code":...}}`)
создать 3–5 низкополигональных hero-моделей: `armor` (доспех ~1.95 м), `gargoyle` (горгулья ~0.85 м),
`bust` (мраморный бюст на пьедестале ~1.15 м), опционально `owl`/печать. Экспорт GLB в `assets/models/`,
встраивание base64 в `js/art/models.js`: `export const MODEL_DATA = { armor: 'data:model/gltf-binary;base64,...', ... }`.
Модели: начало координат в центре основания, +Y вверх, +Z вперёд, плоские материалы без текстур, < 1500
треугольников, реалистичные пропорции, читаемый силуэт. Скрипты — `tools/blender/`, отчёт `docs/BLENDER.md`.
Не трогайте другие файлы. Сообщите lead, как загрузить (GLTFLoader.parse из base64) и где размещать.

## Интеграция (lead)

`js/world/index.js` соберёт castle + props, `game/*`, `ui/*`, `core/engine.js`, `player.js`, `main.js`.
При расхождении контракта — пишите lead в сообщении, не меняйте чужие файлы.
