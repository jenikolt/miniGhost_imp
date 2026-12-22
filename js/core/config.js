// miniGhost · js/core/config.js
// Единый источник данных о замке: комнаты, свечи, призраки, записки и настройки.
// Здесь нет логики Three.js — только данные, которые читают мир, сущности и интерфейс.

import { STORY_NOTES, STORY_NOTE_ORDER } from './story.js';

export const GAME = {
  id: 'minighost',
  version: '2.0.0',
  title: 'miniGhost',
  subtitle: 'Тихий дозор',
  place: 'Замок Чёрного Вереска',
  tagline: 'Пять свечей. Один кот. Ни одной лишней души.',
  storageKey: 'minighost.save.v1',
  settingsKey: 'minighost.settings.v1',
  manualParam: 'manual',
};

export const PLAYER = {
  spawn: { x: -8.65, z: 0.55, yaw: -Math.PI / 2, pitch: -0.02 },
  eyeHeight: 1.62,
  radius: 0.28,
  walkSpeed: 2.55,
  sprintSpeed: 3.95,
  acceleration: 12,
  damping: 11,
  mouseSensitivity: 0.0021,
  touchSensitivity: 0.004,
  interactRange: 2.85,
  interactCone: 0.44,
  headBob: { walk: 0.028, sprint: 0.043, speed: 8.2 },
  lanternColor: '#ffc477',
  lanternIntensity: 11,
  lanternDistance: 8.5,
  fov: 67,
  near: 0.06,
  far: 42,
};

export const QUALITY = {
  low: { height: 240, label: 'Низкое', note: 'максимум FPS' },
  medium: { height: 360, label: 'Среднее', note: 'рекомендуется' },
  high: { height: 480, label: 'Высокое', note: 'мелкий пиксель' },
  auto: { height: 360, min: 240, max: 360, label: 'Авто', note: 'подстраивается под ПК' },
};

export const SETTINGS_DEFAULTS = {
  sound: true,
  music: true,
  quality: 'auto',
  sensitivity: 1,
  grain: true,
  screenShake: true,
  shadows: true,
};

export const SAVE_VERSION = 2;

// Порядок комнат используется в журнале, карте и подсказках.
export const ROOM_ORDER = ['hall', 'library', 'dining', 'kitchen', 'chapel', 'orangery', 'cellar', 'observatory'];
export const CANDLE_ROOMS = ['library', 'dining', 'kitchen', 'chapel', 'orangery'];
export const NOTE_ORDER = ['n_charter', 'n_margin', 'n_invitation', 'n_recipe', 'n_hymn', 'n_garden', ...STORY_NOTE_ORDER];
export const GHOST_ORDER = ['scribe', 'lady', 'cook', 'organist', 'gardener', 'dancer', 'child', 'wanderer', 'keykeeper', 'stargazer'];

// Границы комнат — внутренние габариты (без толщины стен).
// Ось X направлена на восток, Z — на юг. Точка входа игрока — в западной части галереи.
export const ROOMS = {
  hall: {
    id: 'hall', index: 0, numeral: '✦', name: 'Главная галерея', shortName: 'Галерея',
    kind: 'hall', mapCode: 'HALL', mapOrder: 0,
    bounds: { minX: -11.0, maxX: 11.0, minZ: -3.3, maxZ: 3.3 },
    tagline: 'Сердце замка. Здесь останавливается время.',
    description: 'Длинная галерея с камином, часами и Полночным колоколом. Двери ведут в четыре комнаты, арка — в зимний сад.',
    candleLine: '',
    ghost: null,
    visitedLine: 'Вы вошли в Главную галерею. Где-то наверху тикают часы.',
    absent: 'Главная галерея',
  },
  library: {
    id: 'library', index: 1, numeral: 'I', name: 'Библиотека', shortName: 'Библиотека',
    kind: 'library', mapCode: 'LIB', mapOrder: 1,
    bounds: { minX: -11.8, maxX: -2.6, minZ: -13.8, maxZ: -3.3 },
    tagline: 'Книги здесь помнят больше, чем написано.',
    description: 'Высокие шкафы, скрипучая стремянка и глобус, который всё ещё показывает страны, которых нет на картах.',
    candleLine: 'Переписчик поднимает глаза от книги. Чернила на его пальцах уже не текут.',
    ghost: 'scribe',
    visitedLine: 'Библиотека пахнет старой бумагой и воском.',
  },
  dining: {
    id: 'dining', index: 2, numeral: 'II', name: 'Трапезная', shortName: 'Трапезная',
    kind: 'dining', mapCode: 'DIN', mapOrder: 2,
    bounds: { minX: -11.8, maxX: -2.6, minZ: 3.3, maxZ: 13.2 },
    tagline: 'Стол накрыт. Гостей всё нет.',
    description: 'Длинный стол, остывший ужин, камин с портретом хозяйки и музыкальная шкатулка на буфете.',
    candleLine: 'Хозяйка Вереска кивает вам из-за стола. Одна из пар за столом — лишняя.',
    ghost: 'lady',
    visitedLine: 'В Трапезной пахнет остывшим жарким и старым вином.',
  },
  kitchen: {
    id: 'kitchen', index: 3, numeral: 'III', name: 'Кухня', shortName: 'Кухня',
    kind: 'kitchen', mapCode: 'KIT', mapOrder: 3,
    bounds: { minX: 2.6, maxX: 11.8, minZ: 3.3, maxZ: 13.2 },
    tagline: 'Суп варится двести лет. Мыши не жалуются.',
    description: 'Очаг, котёл, кладовая и миска Уголька. Где-то за шкафом шуршат мыши, а кот делает вид, что не замечает.',
    candleLine: 'Повар помешивает в котле. Пар складывается в слово «ещё немного» .',
    ghost: 'cook',
    visitedLine: 'Кухня ещё тёплая. Уголёк уже здесь.',
  },
  chapel: {
    id: 'chapel', index: 4, numeral: 'IV', name: 'Старая часовня', shortName: 'Часовня',
    kind: 'chapel', mapCode: 'CHP', mapOrder: 4,
    bounds: { minX: 2.6, maxX: 11.8, minZ: -14.6, maxZ: -3.3 },
    tagline: 'Витраж горит, хотя снаружи полночь.',
    description: 'Ряды скамей, алтарь под высоким витражом и орган, который играет по памяти.',
    candleLine: 'Органист берёт последний аккорд. Витраж на миг вспыхивает тёплым светом.',
    ghost: 'organist',
    visitedLine: 'В часовне тихо. Слишком тихо для старого органа.',
  },
  orangery: {
    id: 'orangery', index: 5, numeral: 'V', name: 'Зимний сад', shortName: 'Зимний сад',
    kind: 'orangery', mapCode: 'GRD', mapOrder: 5,
    bounds: { minX: 11.0, maxX: 20.6, minZ: -4.8, maxZ: 4.8 },
    tagline: 'Здесь выращивают свет. И немного тишины.',
    description: 'Стеклянная крыша, сухой фонтан, старые качели и плети плюща. Садовник до сих пор ждёт весну.',
    candleLine: 'Садовник поливает сухие розы лунным светом. На миг они распускаются.',
    ghost: 'gardener',
    visitedLine: 'В зимнем саду пахнет сырой землёй и ночным воздухом.',
  },
  cellar: {
    id: 'cellar', index: 6, numeral: 'VI', name: 'Винный погреб', shortName: 'Погреб',
    kind: 'cellar', mapCode: 'CEL', mapOrder: 6,
    bounds: { minX: -2.3, maxX: 2.3, minZ: 3.45, maxZ: 13.2 },
    tagline: 'Здесь хранят годы. По одному в бутылке.',
    description: 'Низкие своды между Кухней и Трапезной. Бочки, паутина и Ключник, который помнит каждый замок.',
    candleLine: '', ghost: 'keykeeper',
    visitedLine: 'В погребе прохладно. Кто-то тихо перебирает ключи.',
  },
  observatory: {
    id: 'observatory', index: 7, numeral: 'VII', name: 'Башня звездочёта', shortName: 'Башня',
    kind: 'observatory', mapCode: 'OBS', mapOrder: 7,
    bounds: { minX: -2.3, maxX: 2.2, minZ: -14.6, maxZ: -3.45 },
    tagline: 'Отсюда видно всё, кроме собственного имени.',
    description: 'Телескоп, модель небесных сфер и книга смотрителей. На двери — замок из шести букв.',
    candleLine: 'Шестая свеча горит без имени. Уже нет — с именем.', ghost: 'stargazer',
    visitedLine: 'Под стеклянной кровлей башни дышат звёзды.',
  },
};

// Проёмы. Координаты совпадают с внутренними границами комнат.
export const DOORS = [
  { id: 'hall-library', a: 'hall', b: 'library', axis: 'z', at: -3.3, min: -8.4, max: -6.0, center: -7.2, style: 'arch' },
  { id: 'hall-dining', a: 'hall', b: 'dining', axis: 'z', at: 3.3, min: -8.4, max: -6.0, center: -7.2, style: 'arch' },
  { id: 'hall-chapel', a: 'hall', b: 'chapel', axis: 'z', at: -3.3, min: 6.0, max: 8.4, center: 7.2, style: 'gothic' },
  { id: 'hall-kitchen', a: 'hall', b: 'kitchen', axis: 'z', at: 3.3, min: 6.0, max: 8.4, center: 7.2, style: 'arch' },
  { id: 'hall-orangery', a: 'hall', b: 'orangery', axis: 'x', at: 11.0, min: -1.3, max: 1.3, center: 0, style: 'glass' },
];

// Декоративные (непроходимые) дверные полотна и окна: ориентиры для архитектора.
export const LANDMARKS = {
  mainGate: { x: -11.0, z: 0, width: 3.0, height: 3.0 },       // запертые входные врата на западе галереи
  hallClock: { x: -2.85, z: -3.0 },                              // напольные часы у северной стены
  hallBell: { x: 2.45, z: -2.62 },                               // колокол на подставке у северной стены
  hallFireplace: { x: 0.15, z: 3.0 },                            // камин у южной стены
  hallMirror: { x: -10.78, z: 1.65 },                            // зеркало у западной стены
  hallChest: { x: -9.25, z: 2.35 },                              // сундук у западной стены
  libraryDesk: { x: -7.15, z: -7.85 },
  libraryGlobe: { x: -9.95, z: -5.2 },
  libraryLadder: { x: -10.75, z: -8.7 },
  diningTable: { x: -6.9, z: 7.6 },
  diningMusicBox: { x: -3.18, z: 8.15 },
  diningPortrait: { x: -11.72, z: 8.0 },
  kitchenTable: { x: 6.35, z: 8.75 },
  kitchenCauldron: { x: 9.75, z: 10.55 },
  kitchenBowl: { x: 6.2, z: 3.82 },
  chapelAltar: { x: 7.2, z: -13.65 },
  chapelOrgan: { x: 10.95, z: -8.35 },
  orangeryFountain: { x: 16.0, z: 0.2 },
  orangerySwing: { x: 14.05, z: 2.75 },
  orangeryPedestal: { x: 18.55, z: -3.3 },
};

// Свечи памяти: позиция точки взаимодействия, призрак-хранитель и подсказки.
export const CANDLES = {
  library: {
    room: 'library', hotspot: 'library-candle', label: 'Свеча памяти · Библиотека',
    point: [-8.12, 1.13, -7.3], ghost: 'scribe',
    hint: 'На краю письменного стола.', unlitLabel: 'Зажечь свечу памяти',
  },
  dining: {
    room: 'dining', hotspot: 'dining-candle', label: 'Свеча памяти · Трапезная',
    point: [-7.92, 1.18, 7.55], ghost: 'lady',
    hint: 'Среди остывших тарелок.', unlitLabel: 'Зажечь свечу памяти',
  },
  kitchen: {
    room: 'kitchen', hotspot: 'kitchen-candle', label: 'Свеча памяти · Кухня',
    point: [7.06, 1.12, 8.35], ghost: 'cook',
    hint: 'Рядом с разделочной доской.', unlitLabel: 'Зажечь свечу памяти',
  },
  chapel: {
    room: 'chapel', hotspot: 'chapel-candle', label: 'Свеча памяти · Часовня',
    point: [6.3, 1.28, -13.55], ghost: 'organist',
    hint: 'На алтаре, слева от витража.', unlitLabel: 'Зажечь свечу памяти',
  },
  orangery: {
    room: 'orangery', hotspot: 'orangery-candle', label: 'Свеча памяти · Зимний сад',
    point: [18.55, 1.15, -3.3], ghost: 'gardener',
    hint: 'На каменной подставке среди плюща.', unlitLabel: 'Зажечь свечу памяти',
  },
};

export const GHOSTS = {
  wanderer: {
    id: 'wanderer', name: 'Полуночный странник', role: 'гость из коридора',
    lore: 'Он проходит по галерее, не поднимая глаз. Не окликай его — он всё равно не обернётся.',
    whisper: '…ещё один круг до рассвета…',
    palette: { robe: '#46636a', trim: '#a8c6c2', glow: '#9fe9dc', eye: '#fff0b8' },
    scale: 1.0, speed: 0.58, float: 0.12, weight: 0.25,
  },
  scribe: {
    id: 'scribe', name: 'Переписчик', role: 'библиотекарь без лица',
    lore: 'Он всё ещё вписывает в книгу имена тех, кого можно вернуть. Чернила на его пальцах не высохли.',
    whisper: '…имя… ещё одно имя…',
    palette: { robe: '#3f6370', trim: '#a8d8cf', glow: '#8fe7dd', eye: '#ffe89a' },
    scale: 1.02, speed: 0.42, float: 0.1, weight: 0.12,
  },
  lady: {
    id: 'lady', name: 'Хозяйка Вереска', role: 'вечная хозяйка ужина',
    lore: 'Она встречает гостей так, словно ужин ещё не окончен. Одна из пар за столом всегда лишняя.',
    whisper: '…ещё бокал… ещё одна пара…',
    palette: { robe: '#5d3d63', trim: '#dab0d0', glow: '#f2bfe6', eye: '#ffe9d1' },
    scale: 1.04, speed: 0.38, float: 0.09, weight: 0.13,
  },
  cook: {
    id: 'cook', name: 'Старый повар', role: 'хранитель котла',
    lore: 'Он варит суп уже двести лет. Главный ингредиент — терпение. Он всё ещё ждёт, когда кто-нибудь попробует.',
    whisper: '…ещё щепоть соли… ещё одна ночь…',
    palette: { robe: '#5f5a40', trim: '#e6c783', glow: '#f4e0a3', eye: '#fff2c8' },
    scale: 1.0, speed: 0.36, float: 0.12, weight: 0.13,
  },
  organist: {
    id: 'organist', name: 'Органист', role: 'эхо полуночного гимна',
    lore: 'Его гимн звучит между ударами сердца. Память у него длиннее ночи.',
    whisper: '…пять огней… пять имён…',
    palette: { robe: '#324b76', trim: '#96b6f0', glow: '#a9cfff', eye: '#f4f8ff' },
    scale: 1.04, speed: 0.34, float: 0.11, weight: 0.13,
  },
  gardener: {
    id: 'gardener', name: 'Садовник', role: 'тот, кто поливает светом',
    lore: 'Он поливает светом то, что давно засохло. Каждую полночь в зимнем саду распускается одна роза.',
    whisper: '…ещё немного света…',
    palette: { robe: '#3d5a45', trim: '#a6d69e', glow: '#bdf3b2', eye: '#f8ffb5' },
    scale: 1.02, speed: 0.4, float: 0.13, weight: 0.12,
  },
  dancer: {
    id: 'dancer', name: 'Танцующая тень', role: 'единственная пара вальса',
    lore: 'Шкатулка помнит её шаги. Когда замолкает вальс, она всё ещё кружится.',
    whisper: '…раз… два… три…',
    palette: { robe: '#6c4565', trim: '#ffbfd4', glow: '#ffcfe2', eye: '#fff4dc' },
    scale: 0.98, speed: 0.78, float: 0.16, weight: 0.08,
  },
  child: {
    id: 'child', name: 'Маленький гость', role: 'тот, кто ждёт качелей',
    lore: 'Качели скрипят, хотя ветра нет. Маленький гость просто ждёт, когда его покачают.',
    whisper: '…ещё разок…',
    palette: { robe: '#7d9ba0', trim: '#eae2c1', glow: '#d6f8ff', eye: '#fff1ad' },
    scale: 0.68, speed: 0.6, float: 0.2, weight: 0.08,
  },
  keykeeper: {
    id: 'keykeeper', name: 'Ключник', role: 'хранитель замков и вин',
    lore: 'На его поясе сто ключей. Сто первый он потерял вместе с именем друга.',
    whisper: '…этот не подходит… и этот…',
    palette: { robe: '#54403a', trim: '#d8b27a', glow: '#ffcf8a', eye: '#ffe3a0' },
    scale: 1.03, speed: 0.36, float: 0.09, weight: 0.12,
  },
  stargazer: {
    id: 'stargazer', name: 'Звездочёт', role: 'тот, кто считает рассветы',
    lore: 'Он видел на небе всё, кроме утра. Говорит, что утро — это просто звезда, которая подошла слишком близко.',
    whisper: '…сто девять тысяч пятьсот первая ночь…',
    palette: { robe: '#2f3566', trim: '#c9c2ff', glow: '#b9c4ff', eye: '#fff7cf' },
    scale: 1.06, speed: 0.36, float: 0.12, weight: 0.12,
  },
};

// Записки. Каждая собирается один раз и доступна в журнале.
export const NOTES = {
  n_charter: {
    id: 'n_charter', title: 'Устав ночного смотрителя', source: 'Дорожный сундук · Галерея',
    body: [
      'Замок Чёрного Вереска не спит по ночам. Он вспоминает.',
      'В пяти комнатах — Библиотеке, Трапезной, Кухне, Часовне и Зимнем саду — стоят свечи памяти. Зажги каждую. Пока горит огонь, старые хозяева видят нас, а не своё прошлое.',
      'Когда все пять загорятся, ударь в Полночный колокол в галерее. Тогда до рассвета в замке станет тихо.',
      'Призраков не бойся: они не тронут того, кто зажёг свет. И не обижай Уголька. Он один сторожит мышей, а мыши здесь — единственные, кто ещё не научился бояться.',
      '— Прежний смотритель',
    ],
    hint: 'Прочитайте устав в сундуке у входа в галерею.',
  },
  n_margin: {
    id: 'n_margin', title: 'На полях «Книги забытых имён»', source: 'Раскрытый том · Библиотека',
    body: [
      'Переписчик не заканчивает строку, пока в замке горит хотя бы одна свеча.',
      'Я спросил, чьи имена он вписывает. Он ответил: «Тех, кого ещё можно вернуть».',
      'На последней странице — свежая запись: «Смотритель. Пришёл в полночь. Ещё не напуган».',
    ],
    hint: 'Раскрытая книга на столе в Библиотеке.',
  },
  n_invitation: {
    id: 'n_invitation', title: 'Приглашение на поздний ужин', source: 'Портрет над камином · Трапезная',
    body: [
      'Её светлость просит гостей к столу ровно в полночь.',
      'Повар предупреждает: суп остывает мгновенно, если не зажечь свечу.',
      'Музыкальная шкатулка играет вальс. Не пытайтесь считать пары — одна из них всегда лишняя.',
    ],
    hint: 'Портрет хозяйки над камином в Трапезной.',
  },
  n_recipe: {
    id: 'n_recipe', title: 'Рецепт от тоски', source: 'Старый котёл · Кухня',
    body: [
      'Взять корень мандрагоры, щепоть соли и одно воспоминание. Варить, пока не перестанет сниться.',
      'Повар утверждает, что секрет — в терпении. Он варит этот суп уже двести лет.',
      'Подавать горячим. Если суп остыл — значит, вы всё ещё спите.',
    ],
    hint: 'Загляните в котёл на Кухне.',
  },
  n_hymn: {
    id: 'n_hymn', title: 'Гимн полуночи', source: 'Витраж · Часовня',
    body: [
      'Пять огней — пять имён, / Пять шагов до рассвета. / Тот, кто слышит псалом, / Тот не станет ответом.',
      'Органист играет по памяти. Память у него длиннее ночи.',
      'Витраж вспыхивает, когда в замке загорается последняя свеча. Не пропустите этот миг.',
    ],
    hint: 'Рассмотрите витраж за алтарём в Часовне.',
  },
  n_garden: {
    id: 'n_garden', title: 'Записка садовника', source: 'Сухой фонтан · Зимний сад',
    body: [
      'Зимний сад поливают не водой, а светом. Поэтому я поставил здесь свечу.',
      'Если фонтан заговорит, не отвечайте. Если запоёт — подпевайте.',
      'Качели скрипят сами. Это не ветер. Это маленький гость ждёт, когда его покачают.',
    ],
    hint: 'Осмотрите сухой фонтан в Зимнем саду.',
  },
  ...STORY_NOTES,
};

// Кот и мыши. Координаты — в мировых метрах; сущности используют их как ориентиры.
export const CAT = {
  name: 'Уголёк',
  role: 'смотритель мышей',
  coat: '#18181b',
  chest: '#d8d2c3',
  eyes: '#f4b63f',
  meowPitch: 1.0,
  purrPitch: 0.8,
  petRadius: 2.15,
  bowl: { x: 6.2, z: 3.84, y: 0.06 },
  // Маршрут размеренного обхода. Точки лежат на свободных от мебели проходах.
  waypoints: [
    { x: 6.25, z: 4.25, wait: 2.8, look: [6.2, 3.84], label: 'У миски' },
    { x: 6.25, z: 5.9, wait: 0.6 },
    { x: 8.45, z: 6.0, wait: 2.2, look: [9.8, 10.4], label: 'У очага' },
    { x: 8.2, z: 5.3, wait: 0.5 },
    { x: 7.2, z: 3.15, wait: 0.4 },
    { x: 7.2, z: 0.6, wait: 2.6, look: [-2.8, -2.8], label: 'В галерее' },
    { x: 2.0, z: 0.25, wait: 1.8, look: [-10.7, 1.6], label: 'У зеркала' },
    { x: -5.8, z: 0.3, wait: 2.2, look: [-7.2, 3.9], label: 'У двери в Трапезную' },
    { x: -7.2, z: 1.9, wait: 2.4, look: [-7.2, 4.6], label: 'Слушает мышей' },
    { x: -7.2, z: 4.7, wait: 2.0, look: [-9.0, 10.6], label: 'Проверяет Трапезную' },
    { x: -8.6, z: 5.9, wait: 1.4 },
    { x: -7.2, z: 4.6, wait: 0.4 },
    { x: -7.2, z: 1.8, wait: 0.5 },
    { x: 2.8, z: 0.7, wait: 0.4 },
    { x: 7.2, z: 1.1, wait: 0.5 },
    { x: 7.2, z: 3.7, wait: 0.5 },
  ],
  reasoningLines: [
    'Уголёк замирает и смотрит куда-то под шкаф.',
    'Хвост Уголька дёргается. Мыши сегодня особенно наглые.',
    'Уголёк делает вид, что не замечает мышей. Очень старательно.',
  ],
};

// Норы мышей и безопасные маршруты для их вылазок (без пересечения с мебелью).
export const MICE = {
  max: 5,
  holes: [
    { id: 'kitchen-east', room: 'kitchen', x: 11.52, z: 11.45, nx: -1, nz: 0, route: [[10.9, 11.3], [10.5, 10.9], [10.75, 9.95], [10.1, 9.5]] },
    { id: 'kitchen-south', room: 'kitchen', x: 8.35, z: 12.96, nx: 0, nz: -1, route: [[8.35, 12.35], [8.15, 11.7], [8.45, 11.2], [7.9, 10.8]] },
    { id: 'dining-west', room: 'dining', x: -11.52, z: 11.65, nx: 1, nz: 0, route: [[-10.9, 11.45], [-10.35, 11.3], [-9.9, 10.85], [-10.25, 10.2]] },
    { id: 'library-north', room: 'library', x: -3.55, z: -13.52, nx: 0, nz: 1, route: [[-3.7, -12.95], [-4.2, -12.4], [-4.9, -12.1], [-5.25, -11.55]] },
  ],
  colors: ['#9c9187', '#b0a89c', '#817771', '#c2b6a3'],
  size: 0.16,
  speed: 1.6,
};

export const PROMPT_KEYS = {
  interact: 'E',
  journal: 'J',
  map: 'M',
  pause: 'Esc',
  sprint: 'Shift',
  lantern: 'F',
};

export const INTRO_LINES = [
  'Полночь. Замок Чёрного Вереска просыпается.',
  'Зажгите пять свечей памяти и ударьте в Полночный колокол.',
  'Уголёк уже сторожит мышей. Он справится. Наверное.',
];

export const ENDING = {
  title: 'Тихий час',
  overline: 'Полночь отступила',
  lines: [
    'Колокол бьёт тринадцать раз. Свечи горят ровно, без ветра.',
    'Призраки собираются в галерее и кланяются вам — каждый по-своему. Потом огонь становится рассветом.',
    'Уголёк сворачивается клубком у остывшего очага. Мыши впервые за ночь засыпают без страха.',
    'Замок Чёрного Вереска помнит: сегодня его сторожили не одни.',
  ],
  footNote: 'До следующей полуночи.',
};

export const JOURNAL_TABS = [
  { id: 'goal', label: 'Цель', icon: '✦' },
  { id: 'rooms', label: 'Комнаты', icon: '⌂' },
  { id: 'ghosts', label: 'Призраки', icon: '◌' },
  { id: 'notes', label: 'Записки', icon: '✎' },
  { id: 'caretakers', label: 'Обитатели', icon: '◇' },
];

export const ASSET_INFO = {
  engine: 'Three.js r170',
  textures: 'процедурные пиксель-арт текстуры, генерируются в браузере',
  audio: 'процедурный Web Audio, без внешних файлов',
  models: 'низкополигональные процедурные модели + Blender-ассеты',
  story: 'Имя странника',
  offline: 'file:// — без сервера, без сети',
};

export default {
  GAME, PLAYER, QUALITY, SETTINGS_DEFAULTS, SAVE_VERSION, ROOM_ORDER, CANDLE_ROOMS,
  NOTE_ORDER, GHOST_ORDER, ROOMS, DOORS, LANDMARKS, CANDLES, GHOSTS, NOTES, CAT, MICE,
  PROMPT_KEYS, INTRO_LINES, ENDING, JOURNAL_TABS, ASSET_INFO,
};
