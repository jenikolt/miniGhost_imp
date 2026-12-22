# miniGhost v2 «Рассвет» · дополнение к CONTRACT.md

Общие правила прежние: ES-модули, без сети, комментарии и тексты по-русски, файл ≤ 800 строк и ≤ 30k токенов
(`node tools/check-modules.mjs`). Каждый правит ТОЛЬКО свои файлы. Без `git commit`, без `npm run build` в общий `dist/`:
для проверки собирайте esbuild'ом в свою папку `qa/_<роль>/` (она в .gitignore).

## Рендер v2 (lead)
Внутреннее разрешение 360p (было 270p), MSAA внутри пикселя, SSAO, настоящие shadow map. Материалы — Lambert.
Все слитые меши и динамика получают `castShadow/receiveShadow` автоматически (Basic/Sprite/прозрачные — нет).
Новых источников света модули НЕ создают (бюджет у lead). Чтобы предмет светился: Basic/emissive + `createGlow`.

## Новые комнаты
| Комната | id | X | Z | Высота | Вход |
|---|---|---|---|---|---|
| Башня звездочёта | observatory | -2.3 … 2.2 | -14.6 … -3.45 | 5.0 | из галереи, проём x -0.8…0.8 в z=-3.3, дверь с буквенным замком |
| Винный погреб | cellar | -2.3 … 2.3 | 3.45 … 13.2 | 3.0 | из кухни: проём z 4.02…5.22 в x=2.3; из трапезной: проём z 10.6…11.8 в x=-2.3 (засов изнутри) |

Оболочку (стены, пол, потолок, двери, окно на севере башни, стеклянная кровля z<-7.6) строит lead в castle-v2.js.
Не занимать: 1.2 м перед проёмами; место призрака-звездочёта (-1.25,-10.4) r0.6; место ключника (1.15, 8.3) r0.6;
сквозной проход ≥ 1.1 м. Рычаг засова: (-2.2, 1.25, 10.25) — делает lead.

## Hotspot v2 (обобщённый)
`{ id, room, verb, label, point:[x,y,z], range?, lines?:[...строк], icon?, tone?, sound?, soundOpts?, onUse?(ctx), available?(data) }`
Обрабатываются общим обработчиком: `onUse(ctx)`, звук, затем строка из `lines` по кругу.
`ctx = { game, state, hud, sound(name,opts), spawnGhost(id,opts), readNote(id), count }` (count — сколько раз уже нажимали).
`onUse` может вернуть строку — она заменит `lines`. Модуль комнаты возвращает прежнюю форму
`{ group, colliders, hotspots, api, update(dt,time,playerPos) }`.

## Сюжет v2 «Имя странника»
Полуночный странник — прежний смотритель Мартин: он зажёг свечи, но забыл собственное имя и не может уйти.
Когда в комнате горит свеча, хранитель остаётся на месте (resident) и просит вернуть потерянную вещь:
scribe — перо (часовня) · lady — кольцо (зимний сад) · cook — солонка (погреб) · organist — нотный лист (библиотека)
gardener — семя полуночной розы (трапезная) · child — деревянная лошадка (кухня). За каждую вещь — буква имени.
Шесть букв открывают буквенный замок Башни. Там — шестая, безымянная свеча. С ней колокол даёт истинный финал «Рассвет».
Новые призраки: `stargazer` (Звездочёт, башня) и `keykeeper` (Ключник, погреб).

## Предметы-GLB (blender)
`item_quill, item_ring, item_salt, item_score, item_seed, item_horse` — 0.18–0.3 м, начало координат в центре основания.

## Звук v2
`play(name, { gain, pitch, pan, pos:[x,y,z] })`, `setListener(x,y,z,yaw)`; zones: + `observatory`, `cellar`.
Новые имена: doorOpen doorLocked leverPull lockClick lockOpen itemPickup itemGive ghostTalk(opts.voice=id призрака)
thunder owlHoot ravenCaw armorClank chessMove potClang barrelKnock wineTap bottleClink telescopeTurn starChime orreryTurn
wingsFlap dawn chainRattle batFlutter glassTing harpString bookFall mouseTrap waterDrip stoneGrind
