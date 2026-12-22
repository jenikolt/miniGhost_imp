// miniGhost · js/art/materials.js
// Материалы замка Чёрного Вереска. Собираются из процедурных текстур (js/art/textures.js):
//   import { buildTextures } from './art/textures.js';
//   import { createMaterials, REQUIRED_MATERIAL_KEYS, materialsReport } from './art/materials.js';
//   const textures = buildTextures(); const mats = createMaterials(textures);
//
// ГРУППЫ КЛЮЧЕЙ
// -------------
// 1. Освещаемые поверхности — MeshLambertMaterial, fog:true, map = текстура, цвет белый:
//    стены:    wallStone, wallStoneDark, wallPlaster, wallPlasterGreen, brick, mossStone;
//    полы:     stoneFloor, woodFloor;
//    дерево:   wood, woodDark, woodLight, woodRed;
//    камень:   stone, stoneLight (пьедесталы, колонны, алтарь, фонтан);
//    металл:   metal, brass;
//    плитка:   whiteTile;
//    ткани:    fabricRed, fabricGreen, fabricBlue, fabricCream, paper;
//    книги:    booksWarm, booksRed, booksGreen, booksOld;
//    ковры:    rugRed, rugGreen, rugBlue (alphaTest по бахроме, вид с двух сторон).
// 2. Самосветящиеся картины — MeshBasicMaterial (не зависят от света и читаются в темноте):
//    окна:     windowMoon, stainedGlass (fog:false — светятся в глубине комнаты);
//    портреты: portraitLady, portraitLord, portraitFounder;
//    шпалеры:  tapestryA, tapestryB;
//    зеркало:  mirror (полотно без своей рамы — для готовых рам); часы: clockFace (alphaTest: углы вне круга прозрачны).
// 3. Огонь, воск и акценты без карт:
//    candleWax (Lambert, тёплый воск с лёгким внутренним свечением);
//    flameOuter (#ff9b32), flameInner (#fff0b4), ember (#ff5a1f) — Basic;
//    accentRed, accentGold, accentBone, accentGreen — Lambert;
//    ink — Basic, почти чёрные чернила; water — Lambert, полупрозрачная вода.
// 4. Ореолы — SpriteMaterial с map=glow, additive, depthWrite:false: glowWarm, glowCold.
//    createGlow() из world/kit.js клонирует эти материалы и меняет opacity — база остаётся общей.
// 5. Добавки сверх контракта (лежат готовыми):
//    roseWindow (Basic, круглая роза-окно 64×64); moonSky (Basic, ночная панорама 128×64);
//    ivyTile (Lambert, стена в плюще); ivy (Lambert, alphaTest-лоза для наложения);
//    rugRunner (Lambert, ковровая дорожка-тайл 48×96: бесшовна по длине, RepeatWrapping по V).
//
// СОГЛАШЕНИЯ
// ----------
// * Все карты приходят из buildTextures(): sRGB, NearestFilter, без мипмапов, anisotropy=1.
// * Lambert: fog:true и цвет 0xffffff — краски текстуры не искажаются; тон задаёт сама текстура.
// * Basic-картины: toneMapped:false. Окна и витраж — fog:false (источник света),
//   портреты, шпалеры, зеркало и часы — fog:true (уходят в туман вместе с комнатой).
// * Ковры, часы и лоза используют alphaTest без transparent-сортировки: прозрачные поля
//   отсекаются по альфе, поэтому не конфликтуют с сортировкой полупрозрачных объектов.
// * Пламя: additive-смешивание и depthWrite:false — огонь складывается с фоном и ореолом.
// * Материалы создаются один раз в createMaterials(). Не меняйте opacity у glowWarm/glowCold
//   и не мутируйте карты: для отдельных огней kit.createGlow() клонирует спрайт-материал.
// * Если текстура не передана, материал всё равно создаётся (без карты, серый) и в консоль
//   пишется предупреждение — превью и проверки работают даже с частичным набором текстур.
// * Повторное использование: все объекты с одним ключом делят один материал — это важно
//   для BuildKit.flush(), который сливает статику по материалу в один draw call.

import * as THREE from 'three';

// ============================================================================================
// 1. ЦВЕТА МАТЕРИАЛОВ БЕЗ КАРТ
// ============================================================================================
// Тёплый воск, янтарь, приглушённый бордовый, болотно-зелёный, ночная вода и чернила.
export const ACCENTS = {
  candleWax: 0xe9d6ab, // воск свечей: тёплый, чуть желтоватый
  candleGlow: 0x4a3214, // внутреннее свечение воска (emissive)
  accentRed: 0x8f2f38, // бордовые подушки, ленты, ягоды, вино
  accentGold: 0xd8a557, // янтарное золото: кисти, окантовка, украшения
  accentGoldGlow: 0x35240c, // мягкое свечение золота (emissive)
  accentBone: 0xd6cbb0, // кость, пергамент, побелевший камень
  accentGreen: 0x4c6b4e, // болотная зелень: листья, сукно, бутылочное стекло
  ink: 0x0b1220, // чернила: почти чёрные, с холодным отливом
  water: 0x4f8fa3, // вода фонтана: приглушённая бирюза
  waterGlow: 0x123a44, // холодное свечение воды (emissive)
  flameOuter: 0xff9b32, // внешний лепесток пламени
  flameInner: 0xfff0b4, // яркая сердцевина пламени
  ember: 0xff5a1f, // угли и искры
  glowWarm: 0xffc477, // тёплый ореол свечи и факела
  glowCold: 0x9fd0ff, // холодный лунный ореол витража и окон
};

// ============================================================================================
// 2. СПИСКИ КЛЮЧЕЙ (для QA, превью и проверки контракта)
// ============================================================================================
// Освещаемые поверхности (Lambert + карта).
export const LIT_KEYS = [
  'wallStone', 'wallStoneDark', 'wallPlaster', 'wallPlasterGreen', 'brick', 'stoneFloor', 'woodFloor', 'mossStone',
  'wood', 'woodDark', 'woodLight', 'woodRed', 'metal', 'brass', 'stone', 'stoneLight', 'whiteTile',
  'fabricRed', 'fabricGreen', 'fabricBlue', 'fabricCream', 'paper',
  'booksWarm', 'booksRed', 'booksGreen', 'booksOld', 'rugRed', 'rugGreen', 'rugBlue',
];
// Самосветящиеся картины (Basic + карта).
export const UNLIT_KEYS = ['windowMoon', 'stainedGlass', 'portraitLady', 'portraitLord', 'portraitFounder', 'tapestryA', 'tapestryB', 'mirror', 'clockFace'];
// Огонь, воск, акценты, чернила и вода (без карт).
export const PLAIN_KEYS = ['candleWax', 'flameOuter', 'flameInner', 'ember', 'accentRed', 'accentGold', 'accentBone', 'accentGreen', 'ink', 'water'];
// Ореолы-спрайты.
export const SPRITE_KEYS = ['glowWarm', 'glowCold'];
// Добавки сверх контракта.
export const EXTRA_KEYS = ['roseWindow', 'moonSky', 'ivyTile', 'ivy', 'rugRunner'];
// Полный обязательный список из docs/CONTRACT.md (50 ключей).
export const REQUIRED_MATERIAL_KEYS = [...LIT_KEYS, ...UNLIT_KEYS, ...PLAIN_KEYS, ...SPRITE_KEYS];
// Все ключи, которые вернёт createMaterials(): 50 обязательных + 5 добавок.
export const ALL_MATERIAL_KEYS = [...REQUIRED_MATERIAL_KEYS, ...EXTRA_KEYS];

// ============================================================================================
// 3. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================================================================
// Достать текстуру по имени; при отсутствии — предупредить один раз на ключ и вернуть null.
function takeTexture(textures, texName, matKey, warned) {
  if (!texName) return null;
  const tex = textures && textures[texName];
  if (tex) return tex;
  if (warned && !warned.has(matKey + ':' + texName)) {
    warned.add(matKey + ':' + texName);
    console.warn('[art/materials] нет текстуры «' + texName + '» для материала «' + matKey + '» — материал будет без карты.');
  }
  return null;
}

// Lambert-материал с картой: база для стен, полов, дерева, камня, металла, ткани и книг.
function makeLambert(textures, key, rec, warned) {
  const map = takeTexture(textures, rec.texture, key, warned);
  const params = {
    color: rec.tint ?? 0xffffff,
    fog: true,
    ...(rec.options || {}),
  };
  if (map) params.map = map;
  else params.color = rec.fallback ?? 0x8a8a86;
  const mat = new THREE.MeshLambertMaterial(params);
  mat.name = 'mg:' + key;
  mat.userData = { art: 'lambert', texture: rec.texture || null, note: rec.note || '' };
  return mat;
}

// Basic-материал с картой: окна, витраж, портреты, шпалеры, зеркало, часы.
function makeUnlit(textures, key, rec, warned) {
  const map = takeTexture(textures, rec.texture, key, warned);
  const params = {
    color: rec.tint ?? 0xffffff,
    fog: rec.fog !== undefined ? rec.fog : true,
    toneMapped: rec.toneMapped !== undefined ? rec.toneMapped : false,
    ...(rec.options || {}),
  };
  if (map) params.map = map;
  else params.color = rec.fallback ?? 0x777777;
  const mat = new THREE.MeshBasicMaterial(params);
  mat.name = 'mg:' + key;
  mat.userData = { art: 'basic', texture: rec.texture || null, note: rec.note || '' };
  return mat;
}

// Спрайт-ореол: аддитивное свечение, не пишет в depth-буфер, не зависит от тумана и tone mapping.
function makeGlow(textures, key, color, opacity, warned) {
  const map = takeTexture(textures, 'glow', key, warned);
  const mat = new THREE.SpriteMaterial({
    map,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  mat.name = 'mg:' + key;
  mat.userData = { art: 'sprite-glow', texture: 'glow', note: 'Клонируйте (kit.createGlow), чтобы менять opacity отдельного огня.' };
  return mat;
}

// Простой Lambert-цвет без карты: воск, акценты.
function plainLambert(key, color, extra = {}) {
  const mat = new THREE.MeshLambertMaterial({ color, fog: true, ...extra });
  mat.name = 'mg:' + key;
  mat.userData = { art: 'lambert-plain', texture: null };
  return mat;
}

// Простой Basic-цвет без карты: пламя, угли, чернила.
function plainBasic(key, color, extra = {}) {
  const mat = new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false, ...extra });
  mat.name = 'mg:' + key;
  mat.userData = { art: 'basic-plain', texture: null };
  return mat;
}

// ============================================================================================
// 4. РЕЦЕПТЫ: ОСВЕЩАЕМЫЕ ПОВЕРХНОСТИ (Lambert + текстура)
// ============================================================================================
// texture — имя из buildTextures(); note — где применять; hint — подсказка по UV и соседству;
// options — дополнительные параметры MeshLambertMaterial (alphaTest, side и т.п.).
export const LIT_RECIPES = {
  // --- Стены ---------------------------------------------------------------
  wallStone: {
    texture: 'stoneWall',
    note: 'Стены галереи, трапезной и библиотеки: замшелая кладка тёплого серо-зелёного тона.',
    hint: 'Тайл 2×2 м; повторять по ширине и высоте стены (uv:[w/2, h/2]).',
    options: {},
  },
  wallStoneDark: {
    texture: 'stoneWallDark',
    note: 'Холодная тёмная кладка: нижние ярусы библиотеки, часовня, кухонный очаг, ниши.',
    hint: 'Тайл 2×2 м; на холодном свете проступают бирюзовые лишайники.',
    options: {},
  },
  wallPlaster: {
    texture: 'plaster',
    note: 'Тёплая охристая штукатурка: трапезная, простенки галереи, «парадные» стены.',
    hint: 'Сочетается с woodDark, fabricRed и brass; тайл 2×2 м.',
    options: {},
  },
  wallPlasterGreen: {
    texture: 'plasterGreen',
    note: 'Зеленоватая штукатурка с осыпями до кирпича: кухня, коридоры, закутки зимнего сада.',
    hint: 'Осыпи уже нарисованы в текстуре — дополнительных «дыр» не требуется.',
    options: {},
  },
  brick: {
    texture: 'brick',
    note: 'Красно-бурый кирпич: очаг, печная труба, цоколь часовни и кухни.',
    hint: 'Хорош на выступах очага, арках и дымоходе; тайл 2×2 м.',
    options: {},
  },
  mossStone: {
    texture: 'mossStone',
    note: 'Сырой замшелый камень: стены и цоколь зимнего сада, бортик фонтана.',
    hint: 'Самый зелёный камень набора — опознавательный знак зимнего сада.',
    options: {},
  },
  // --- Полы ----------------------------------------------------------------
  stoneFloor: {
    texture: 'flagstone',
    note: 'Каменные плиты пола: галерея, часовня, кухня, все проёмы.',
    hint: 'UV: 2×2 м на тайл; для плоскости пола rx:-Math.PI/2.',
    options: {},
  },
  woodFloor: {
    texture: 'woodFloor',
    note: 'Дощатый пол: библиотека, трапезная, жилые комнаты.',
    hint: 'UV: 2×2 м на тайл; доски стелются вдоль длинной оси комнаты.',
    options: {},
  },
  // --- Дерево --------------------------------------------------------------
  wood: {
    texture: 'wood',
    note: 'Тёплое дерево мебели: столы, стулья, скамьи, полки, кафедра, балки.',
    hint: 'Средний тон между woodDark и woodLight; тайл 1–2 м.',
    options: {},
  },
  woodDark: {
    texture: 'woodDark',
    note: 'Тёмный орех: книжные шкафы, панели, дверные полотна, рамы, орга́н.',
    hint: 'Контрастирует с booksWarm, booksOld и brass.',
    options: {},
  },
  woodLight: {
    texture: 'woodLight',
    note: 'Светлый дуб: столешницы, буфет, перила, кухонные доски, рамы картин.',
    hint: 'Самый светлый древесный тон — для мелких предметов и «новой» мебели.',
    options: {},
  },
  woodRed: {
    texture: 'woodRed',
    note: 'Красное дерево: буфет трапезной, шкатулка, рама зеркала, поднос, шкаф.',
    hint: 'Богатый бордово-коричневый тон с лаковым бликом.',
    options: {},
  },
  // --- Камень и металл -----------------------------------------------------
  stone: {
    texture: 'stone',
    note: 'Серый тёсаный камень: колонны, пьедесталы, ступени, бортик фонтана.',
    hint: 'Нейтральный холодный камень для архитектуры; тайл 1–2 м.',
    options: {},
  },
  stoneLight: {
    texture: 'stoneLight',
    note: 'Светлый мраморовидный известняк: алтарь, чаша фонтана, подставка свечи.',
    hint: 'Самый светлый камень — хорошо читается в холодном свете часовни.',
    options: {},
  },
  metal: {
    texture: 'metal',
    note: 'Клёпаное железо: доспехи, сундук, котёл, решётка очага, подсвечники.',
    hint: 'Холодный синевато-серый металл; тайл 1 м.',
    options: {},
  },
  brass: {
    texture: 'brass',
    note: 'Латунь: колокол, часы, ручки, канделябры, трубы органа, детали ларца.',
    hint: 'Тёплый металл с гравированным поясом; хорошо ловит янтарный свет.',
    options: {},
  },
  whiteTile: {
    texture: 'whiteTile',
    note: 'Кухонный «кабанчик»: фартук у очага, стены кухни, вытяжка, мойка.',
    hint: 'Кремовая глазурь с тёмными швами; один тайл ≈ 1 м.',
    options: {},
  },
  // --- Ткани, бумага, книги ------------------------------------------------
  fabricRed: {
    texture: 'fabricRed',
    note: 'Бордовый бархат с дамасским узором: скатерти, обивка, портьеры, подушки.',
    hint: 'Тайл ≈ 0.8–1.2 м; на креслах и подушках смотрится богаче при uv:[1.5,1.5].',
    options: {},
  },
  fabricGreen: {
    texture: 'fabricGreen',
    note: 'Зелёный бархат с лозой: обивка кресел, занавеси, салфетки, скатерть в часовне.',
    hint: 'Тёплый зелёный с золотой ягодой — сочетается с wood и woodLight.',
    options: {},
  },
  fabricBlue: {
    texture: 'fabricBlue',
    note: 'Синий бархат со звёздами: обивка, портьеры часовни, скатерть, флаги.',
    hint: 'Холодный тон для часовни и зимнего сада; хорошо смотрится с brass и stoneLight.',
    options: {},
  },
  fabricCream: {
    texture: 'fabricCream',
    note: 'Кремовый лён с вышивкой: скатерть трапезной, салфетки, полотенца, постель.',
    hint: 'Тайл ≈ 1 м; под тёплым светом даёт уютные блики.',
    options: {},
  },
  paper: {
    texture: 'paper',
    note: 'Старая бумага: страницы книг, записки, этикетки, свитки, обои.',
    hint: 'Для записок — uv:[1,1] на маленькую плоскость; для страниц книг — uv:[0.4,0.6].',
    options: {},
  },
  booksWarm: {
    texture: 'booksWarm',
    note: 'Корешки тёплых тонов (янтарь, охра, охра-коричневый): полки библиотеки.',
    hint: 'Тайл 64×64 = два ряда корешков; на шкаф 1×1 м — uv:[1,1], на 2×1.2 м — uv:[2,1.2].',
    options: {},
  },
  booksRed: {
    texture: 'booksRed',
    note: 'Корешки красных и бордовых тонов: шкафы трапезной, кабинет, библиотека.',
    hint: 'Тот же ритм полок, что у booksWarm, — можно чередовать шкафы.',
    options: {},
  },
  booksGreen: {
    texture: 'booksGreen',
    note: 'Корешки зелёных и бирюзовых тонов: библиотека, часовня, кухонный шкаф.',
    hint: 'Хорош в холодном свете; чередуйте с booksWarm и booksOld.',
    options: {},
  },
  booksOld: {
    texture: 'booksOld',
    note: 'Потрёпанные серо-бурые книги с выщербленным верхом: старые шкафы и кладовые.',
    hint: 'В текстуре больше просветов и потёртостей — для «заброшенных» полок.',
    options: {},
  },
  // --- Ковры ---------------------------------------------------------------
  rugRed: {
    texture: 'rugRed',
    note: 'Ковёр 64×96: бордо с золотым медальоном, бирюзой и бахромой.',
    hint: 'Кладётся плоскостью rx:-Math.PI/2, uv:[1,1]; бахрома и углы отсекаются alphaTest.',
    options: { alphaTest: 0.35, side: THREE.DoubleSide },
  },
  rugGreen: {
    texture: 'rugGreen',
    note: 'Ковёр 96×64 (альбомный, 3:2): лесная зелень с лозой, бордовым кольцом и золотыми розами.',
    hint: 'Кладётся плоскостью rx:-Math.PI/2, uv:[1,1]; пропорции 3:2 — под стол (≈1.8×1.2 м) или перед камином (≈2.4×1.6 м).',
    options: { alphaTest: 0.35, side: THREE.DoubleSide },
  },
  rugBlue: {
    texture: 'rugBlue',
    note: 'Ковёр 64×96: полночное небо с полумесяцем, звёздами и серебряной бахромой.',
    hint: 'Кладётся плоскостью rx:-Math.PI/2, uv:[1,1]; хорош в часовне и зимнем саду.',
    options: { alphaTest: 0.35, side: THREE.DoubleSide },
  },
};

// ============================================================================================
// 5. РЕЦЕПТЫ: САМОСВЕТЯЩИЕСЯ КАРТИНЫ (Basic + текстура)
// ============================================================================================
// fog:false — окна и витраж светятся в глубине комнаты; fog:true — портреты, шпалеры,
// зеркало и часы остаются частью интерьера и мягко уходят в туман.
export const UNLIT_RECIPES = {
  windowMoon: {
    texture: 'windowMoon',
    fog: false,
    note: 'Стрельчатое окно с луной 48×72: холодный свет в конце галереи/часовни.',
    hint: 'Плоскость ≈ 0.9×1.35 м, вплотную к стене; не затемняйте цветом — окно должно читаться как источник света.',
    options: {},
  },
  stainedGlass: {
    texture: 'stainedGlass',
    fog: false,
    note: 'Витраж часовни 64×96: святой с золотым колоколом, роза-звезда и пять свечей.',
    hint: 'Плоскость ≈ 1.4×2.1 м на северной стене часовни; главный цветовой акцент комнаты.',
    options: {},
  },
  portraitLady: {
    texture: 'portraitLady',
    fog: true,
    note: 'Портрет 48×64: «Хозяйка Вереска» — бледная дама в бордовом платье с кружевным воротником.',
    hint: 'Плоскость ≈ 0.9×1.2 м; в трапезной — над камином, в галерее — на простенке.',
    options: {},
  },
  portraitLord: {
    texture: 'portraitLord',
    fog: true,
    note: 'Портрет 48×64: «Хозяин Вереска» — суровый лорд с усами, бородой клинышком и кирасой.',
    hint: 'Пара к portraitLady; вешайте на одной высоте, в золочёных рамах уже нарисованных в текстуре.',
    options: {},
  },
  portraitFounder: {
    texture: 'portraitFounder',
    fog: true,
    note: 'Портрет 48×64: «Основатель» — седой старец в капюшоне со свечой и книгой.',
    hint: 'Тёмная бронзовая рама; хорош в библиотеке, часовне и у лестницы.',
    options: {},
  },
  tapestryA: {
    texture: 'tapestryA',
    fog: true,
    note: 'Шпалера 48×80 «Олень в ночном лесу»: мильфлёр, дуб, полумесяц, башенка.',
    hint: 'Плоскость ≈ 0.9×1.5 м; ткань уже с бахромой и бордюром — не растягивайте по ширине.',
    options: {},
  },
  tapestryB: {
    texture: 'tapestryB',
    fog: true,
    note: 'Шпалера 48×80 «Полночный колокол»: золотой колокол над пятью свечами и звёздами.',
    hint: 'Пара к tapestryA; уместна в галерее у колокола и в трапезной.',
    options: {},
  },
  mirror: {
    texture: 'mirror',
    fog: true,
    note: 'Зеркальное полотно 48×64 БЕЗ собственной рамы: холодное серебро, отражение окна и свечи, смутный силуэт, трещина; верхние углы скруглены.',
    hint: 'Вставляется в деревянную раму (props-hall: 0.44×1.04 внутри узкой рамы; для пропорций 3:4 — 0.78×1.04), ставить чуть впереди рамы; fog:true.',
    options: {},
  },
  clockFace: {
    texture: 'clockFace',
    fog: true,
    note: 'Циферблат 48×48 на 23:59: латунный обод, римские цифры, часовая и минутная стрелки.',
    hint: 'Прозрачные углы отсекаются alphaTest — накладывайте на тёмный корпус часов; плоскость ≈ 0.62×0.62 м.',
    options: { alphaTest: 0.4, side: THREE.DoubleSide },
  },
};

// ============================================================================================
// 6. ДОБАВКИ СВЕРХ КОНТРАКТА (готовые материалы на дополнительные текстуры)
// ============================================================================================
// Эти ключи не обязательны, но уже собраны и доступны, если архитектору/пропсам понадобятся.
export const EXTRA_UNLIT_RECIPES = {
  roseWindow: {
    texture: 'roseWindow',
    fog: false,
    note: 'Круглая роза-окно 64×64: восемь лепестков, звезда и зубчатый обод.',
    hint: 'Плоскость ≈ 1.0×1.0 м над алтарём или в тимпане арки; светится, как витраж.',
    options: {},
  },
  moonSky: {
    texture: 'moonSky',
    fog: false,
    note: 'Ночная панорама 128×64: луна, звёзды, облака, холмы и башня замка.',
    hint: 'Тайлится по горизонтали; для стеклянной крыши зимнего сада или как дальний фон.',
    options: { side: THREE.DoubleSide },
  },
};
// Дополнительные Lambert-материалы: стена в плюще, лоза-наложение и ковровая дорожка.
export const EXTRA_LIT_RECIPES = {
  ivyTile: {
    texture: 'ivyTile',
    note: 'Стена, увитая плющом: тёмная кладка с плотными листьями и бутонами.',
    hint: 'Тайл 2×2 м; ставьте акцентной вставкой среди mossStone или stoneWall.',
    options: {},
  },
  ivy: {
    texture: 'ivy',
    note: 'Вьющаяся лоза 64×64 на прозрачном фоне: три плети с листьями.',
    hint: 'Плоскость-наложение чуть перед стеной; тайлится, alphaTest отсекает фон.',
    options: { alphaTest: 0.25, side: THREE.DoubleSide },
  },
  rugRunner: {
    texture: 'rugRunner',
    note: 'Ковровая дорожка-тайл 48×96: бордо с золотыми каймами и цепочкой ромбов.',
    hint: 'Тайлится по длине (RepeatWrapping по V). Для дорожки 2.2×18.4 м: kit.plane(\'rugRunner\', 2.2, 18.4, x, 0.014, z, { rx: -Math.PI/2, rz: Math.PI/2, uv: [1, 4.18] }) — один тайл = 2.2×4.4 м, пиксель квадратный.',
    options: { side: THREE.DoubleSide },
  },
};

// ============================================================================================
// 7. РЕЦЕПТЫ: ОГОНЬ, ВОСК, АКЦЕНТЫ, ЧЕРНИЛА И ВОДА (без карт)
// ============================================================================================
// help — как материал ведёт себя в сцене; значения цветов — в ACCENTS.
export const PLAIN_NOTES = {
  candleWax: 'Воск свечей: Lambert с тёплым emissive, чтобы свеча не проваливалась в темноту.',
  flameOuter: 'Внешний лепесток пламени (#ff9b32): Basic, additive, depthWrite:false, виден с обеих сторон.',
  flameInner: 'Сердцевина пламени (#fff0b4): Basic, additive, ярче внешнего лепестка.',
  ember: 'Угли и искры (#ff5a1f): Basic, непрозрачный, светится в очаге и под котлом.',
  accentRed: 'Бордовый акцент: ленты, подушки, ягоды, вино, переплёты.',
  accentGold: 'Золотой акцент: кисти, окантовка, украшения; Lambert с лёгким emissive.',
  accentBone: 'Костяной акцент: свечи без огня, пергамент, побелевший камень, кости.',
  accentGreen: 'Болотно-зелёный акцент: листья, сукно, бутылочное стекло, плющ.',
  ink: 'Чернила: Basic, почти чёрные с холодным отливом — кляксы, надписи, чернильница.',
  water: 'Вода фонтана: Lambert, полупрозрачная (opacity 0.72), depthWrite:false, с холодным emissive.',
};

// ============================================================================================
// 8. СБОРКА
// ============================================================================================
// createMaterials(textures) → { ключ: THREE.Material }.
// textures — результат buildTextures(). Объект материалов создаётся заново при каждом вызове;
// сами текстуры не копируются и не изменяются. Повторный вызов безопасен.
export function createMaterials(textures = {}) {
  const mats = {};
  const warned = new Set();
  // --- 1. Освещаемые поверхности: стены, полы, дерево, камень, металл, ткани, книги, ковры.
  for (const [key, rec] of Object.entries(LIT_RECIPES)) mats[key] = makeLambert(textures, key, rec, warned);
  // --- 2. Самосветящиеся картины: окна, витраж, портреты, шпалеры, зеркало, циферблат.
  for (const [key, rec] of Object.entries(UNLIT_RECIPES)) mats[key] = makeUnlit(textures, key, rec, warned);
  // --- 3. Добавки: роза-окно и ночная панорама (Basic), плющ и дорожка (Lambert).
  for (const [key, rec] of Object.entries(EXTRA_UNLIT_RECIPES)) mats[key] = makeUnlit(textures, key, rec, warned);
  for (const [key, rec] of Object.entries(EXTRA_LIT_RECIPES)) mats[key] = makeLambert(textures, key, rec, warned);
  // --- 4. Воск: тёплый Lambert с мягким внутренним свечением (свеча читается и без огня).
  mats.candleWax = plainLambert('candleWax', ACCENTS.candleWax, { emissive: ACCENTS.candleGlow, emissiveIntensity: 0.45 });
  // --- 5. Пламя: аддитивные конусы без карты; depthWrite выключен, чтобы не перекрывать ореолы.
  const flameCommon = { side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  mats.flameOuter = plainBasic('flameOuter', ACCENTS.flameOuter, { ...flameCommon, opacity: 0.95 });
  mats.flameInner = plainBasic('flameInner', ACCENTS.flameInner, { ...flameCommon, opacity: 1 });
  // --- 6. Угли: непрозрачные, ярко-оранжевые, не зависят от света.
  mats.ember = plainBasic('ember', ACCENTS.ember, { side: THREE.DoubleSide });
  // --- 7. Акценты без карт: Lambert, чтобы предметы жили в общем освещении комнаты.
  mats.accentRed = plainLambert('accentRed', ACCENTS.accentRed);
  mats.accentGold = plainLambert('accentGold', ACCENTS.accentGold, { emissive: ACCENTS.accentGoldGlow, emissiveIntensity: 0.4 });
  mats.accentBone = plainLambert('accentBone', ACCENTS.accentBone);
  mats.accentGreen = plainLambert('accentGreen', ACCENTS.accentGreen);
  // --- 8. Чернила: самосветящиеся почти чёрные (не бликуют от лампы, читаются как клякса).
  mats.ink = plainBasic('ink', ACCENTS.ink, { fog: true, side: THREE.DoubleSide });
  // --- 9. Вода: полупрозрачный Lambert с холодным свечением; depthWrite выключен, чтобы не спорить с фоном чаши.
  mats.water = plainLambert('water', ACCENTS.water, {
    emissive: ACCENTS.waterGlow,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mats.water.userData = { art: 'lambert-plain', texture: null, note: PLAIN_NOTES.water };
  // --- 10. Ореолы-спрайты: тёплый (янтарь) и холодный (луна).
  mats.glowWarm = makeGlow(textures, 'glowWarm', ACCENTS.glowWarm, 0.85, warned);
  mats.glowCold = makeGlow(textures, 'glowCold', ACCENTS.glowCold, 0.8, warned);
  return mats;
}

// ============================================================================================
// 9. ПАСПОРТ И ПРОВЕРКА (для QA-превью и интеграции)
// ============================================================================================
// Вернуть компактное описание материалов: тип, карта, цвет, туман, прозрачность, сторона.
export function materialsReport(materials) {
  const rows = [];
  for (const key of Object.keys(materials)) {
    const m = materials[key];
    rows.push({
      key,
      type: m.type,
      map: m.map ? (m.map.name || 'map') : null,
      color: m.color ? '#' + m.color.getHexString() : null,
      fog: m.fog === undefined ? null : !!m.fog,
      toneMapped: m.toneMapped === undefined ? null : !!m.toneMapped,
      transparent: !!m.transparent,
      opacity: m.opacity === undefined ? null : m.opacity,
      alphaTest: m.alphaTest || 0,
      side: m.side,
      blending: m.blending === 2 ? 'additive' : m.blending === 1 ? 'normal' : m.blending === 3 ? 'subtractive' : 'custom:' + m.blending,
      depthWrite: m.depthWrite !== false,
      emissive: m.emissive ? '#' + m.emissive.getHexString() : null,
    });
  }
  return rows;
}

// Проверить набор материалов по контракту: все ли ключи на месте и верных типов.
// Возвращает { ok, missing, wrongType, checks } — удобно вызывать из QA и при старте игры.
export function validateMaterials(materials, textures = null) {
  const missing = REQUIRED_MATERIAL_KEYS.filter((k) => !materials[k]);
  const wrongType = [];
  const expect = (key, type) => { if (materials[key] && materials[key].type !== type) wrongType.push(key + ': ' + materials[key].type + ' вместо ' + type); };
  for (const k of LIT_KEYS) expect(k, 'MeshLambertMaterial');
  for (const k of UNLIT_KEYS) expect(k, 'MeshBasicMaterial');
  for (const k of SPRITE_KEYS) expect(k, 'SpriteMaterial');
  expect('candleWax', 'MeshLambertMaterial'); expect('water', 'MeshLambertMaterial');
  for (const k of ['accentRed', 'accentGold', 'accentBone', 'accentGreen']) expect(k, 'MeshLambertMaterial');
  for (const k of ['flameOuter', 'flameInner', 'ember', 'ink']) expect(k, 'MeshBasicMaterial');
  const checks = [];
  const hasFogOn = (k) => materials[k] && materials[k].fog === true;
  const hasFogOff = (k) => materials[k] && materials[k].fog === false;
  checks.push(['окна и витраж не гаснут в тумане (fog:false)', ['windowMoon', 'stainedGlass', 'roseWindow', 'moonSky'].every(hasFogOff)]);
  checks.push(['портреты, шпалеры, зеркало и часы — в тумане (fog:true)', ['portraitLady', 'portraitLord', 'portraitFounder', 'tapestryA', 'tapestryB', 'mirror', 'clockFace'].every(hasFogOn)]);
  checks.push(['Lambert-поверхности освещаются (fog:true)', LIT_KEYS.every(hasFogOn)]);
  checks.push(['ореолы аддитивные и без записи в depth', SPRITE_KEYS.every((k) => materials[k] && materials[k].blending === THREE.AdditiveBlending && materials[k].depthWrite === false)]);
  checks.push(['пламя аддитивное, без записи в depth', ['flameOuter', 'flameInner'].every((k) => materials[k] && materials[k].blending === THREE.AdditiveBlending && materials[k].depthWrite === false)]);
  checks.push(['у ковров, часов и лозы есть alphaTest', ['rugRed', 'rugGreen', 'rugBlue', 'clockFace', 'ivy'].every((k) => materials[k] && materials[k].alphaTest > 0)]);
  if (textures) {
    const mapsOk = LIT_KEYS.concat(UNLIT_KEYS).every((k) => { const rec = LIT_RECIPES[k] || UNLIT_RECIPES[k]; return rec && materials[k] && materials[k].map === textures[rec.texture]; });
    checks.push(['карты материалов ссылаются на текстуры из buildTextures()', mapsOk]);
  }
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  return { ok: missing.length === 0 && wrongType.length === 0 && failed.length === 0, missing, wrongType, failed, checks };
}

// Экспорт по умолчанию — та же функция createMaterials (удобно для `import createMaterials from ...`).
export default createMaterials;
