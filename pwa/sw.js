// miniGhost · service worker. Список файлов и версию подставляет tools/build-pwa.mjs.
// Вся игра кладётся в кэш целиком и работает без сети. Новая версия скачивается в фоне и
// включается, когда закрыты все окна старой, поэтому файлы разных версий не смешиваются.
const FILES = /*FILES*/{};
const PREFIX = 'minighost-';
const CACHE = PREFIX + /*VERSION*/'dev';
const ROOT = new URL('./', self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // no-cache: браузер переспросит сервер и возьмёт уже загруженное страницей (304), а не скачает
    // заново. integrity: недокатившийся деплой не попадёт в кэш — установка повторится позже.
    await cache.addAll(Object.entries(FILES).map(([path, integrity]) => (
      new Request(new URL(path, ROOT), { cache: 'no-cache', integrity })
    )));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(ROOT)) return;
  const url = new URL(request.url);
  const path = url.pathname.slice(new URL(ROOT).pathname.length) || 'index.html';
  if (!(path in FILES)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(new URL(path, ROOT).href)) || fetch(request);
  })());
});
