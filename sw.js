// miniGhost · service worker. Список файлов и версию подставляет tools/build-pwa.mjs.
// Вся игра кладётся в кэш целиком и работает без сети. Новая версия скачивается в фоне и
// включается, когда закрыты все окна старой, поэтому файлы разных версий не смешиваются.
const FILES = {
  "assets/fonts/jetbrains-mono-cyrillic-400-normal.woff2": "sha256-n0jnRu5t3gd/VCZEjZjTCnGdiWLShm99o2NxyjPyVLQ=",
  "assets/fonts/jetbrains-mono-cyrillic-500-normal.woff2": "sha256-vRrA8anSg6Bsz3JhNx7YpjUz5rGH+tHs2sHc5EufjR8=",
  "assets/fonts/jetbrains-mono-cyrillic-600-normal.woff2": "sha256-EcKP/p1mKuQT0gYj2E79z2BO3ojIzjUZcVQYdLn1GEM=",
  "assets/fonts/jetbrains-mono-cyrillic-700-normal.woff2": "sha256-BE92pRLbwdcS0ona3nojOXCF8GFamz/sLcTZABjXZQg=",
  "assets/fonts/jetbrains-mono-latin-400-normal.woff2": "sha256-fFM4b1XIZsG0yTCcS8907aEIlqqzoXgLCvXMSXbieic=",
  "assets/fonts/jetbrains-mono-latin-500-normal.woff2": "sha256-R2Xe4cC+UHzehcPelSuyRwe3mPDkACw2C5Q01myLvDw=",
  "assets/fonts/jetbrains-mono-latin-600-normal.woff2": "sha256-HNZ3h2DRAaXFIvXR3m/hfvqeZpULzV/OJ0rjtPSU+SM=",
  "assets/fonts/jetbrains-mono-latin-700-normal.woff2": "sha256-7YuPcbIr87bh7Bz5sk3ZmXharjPWJWlQwfhsl+Qjtu8=",
  "assets/fonts/pt-serif-cyrillic-400-italic.woff2": "sha256-nRyAyalHVI9doVuRf2k7Kx3xSOgHwhLM6Hd5PTJhScQ=",
  "assets/fonts/pt-serif-cyrillic-400-normal.woff2": "sha256-BQruJeNGL3LE01fulkuN8YAecBuuivJ1tpdYGofASkg=",
  "assets/fonts/pt-serif-cyrillic-700-italic.woff2": "sha256-UIQQxVei+3SfyDVJJ7lkGn9/QWdovdYzyXjw7ytfZj4=",
  "assets/fonts/pt-serif-cyrillic-700-normal.woff2": "sha256-vsTnJMSb3m1rPxUDjIAV9dx8gQvardOu5Tercq/FDko=",
  "assets/fonts/pt-serif-latin-400-italic.woff2": "sha256-yzc73hiFXIKg6/KUbqZh69C+WKf7q98g93ROzZwKnP0=",
  "assets/fonts/pt-serif-latin-400-normal.woff2": "sha256-QnEGSjfz/8CqxfOAbbinKswj4ZRH0YBOToDYeWy/YzA=",
  "assets/fonts/pt-serif-latin-700-italic.woff2": "sha256-PLPPqzxWLLu1pTrM9DP2XtHNBAPqO91s7rc7+H8jUhw=",
  "assets/fonts/pt-serif-latin-700-normal.woff2": "sha256-vyOnpO6+27h9QISmlJaymBWRShjjOaAPXcc6A8nJMo8=",
  "css/fonts.css": "sha256-YL4DU9kJ4qmR1Hkkx4L2Q7UlJye1+KScIVYUisPaLDw=",
  "css/story.css": "sha256-keSv+hOKvKKDvdTrt05t/uOXr3Mga3Xix1Rw4MNcby8=",
  "css/style.css": "sha256-oWXZzLa1NLNSdUz7KTRYTkj94AsLmGwsdwFpCQ0lN1E=",
  "css/touch.css": "sha256-wUbg2CzSLT1Li8IsFmcjOBjWGK+CqjAk+uPeofcrOfA=",
  "dist/miniGhost.audio.js": "sha256-o28MaJCWn7c5zzFWrhLdmPV3/8eQ5gRs0NR1A+IKeEY=",
  "dist/miniGhost.bundle.js": "sha256-5eRQb1f1zoMYjPCK+9+s1lmESE4lLjKrgIAmj3RkRDI=",
  "icons/apple-touch-icon.png": "sha256-Md6ODFpnJJxGZW9PnYAuiV/LrORnESmiyktMX430WDw=",
  "icons/icon-192.png": "sha256-ZKbbwfACWQrLwJVUZw0QXg8wMwsb3m0MX4V9uCl/Reo=",
  "icons/icon-512.png": "sha256-tUN75NCaKTgUE3pd3XhcllcyUk1vfvPh3ucSbR0mvtk=",
  "icons/maskable-512.png": "sha256-neHIaaMdcCrjLzWCOK3+rZu4pXXAcJQp18ti3JMHdug=",
  "index.html": "sha256-IfMl0+b1zTaNPXHquj3oaEozYa6UMVJWjLu9LI5XvFE=",
  "manifest.webmanifest": "sha256-GqNtKJvunUfk0xm6Zsw8to5cnagPtMKnii2Kws2SWH8=",
  "pwa.js": "sha256-QTLWhqVE3YJPaYbcXwqaRby78PmIFSkW9KKhzUQjE3E="
};
const PREFIX = 'minighost-';
const CACHE = PREFIX + 'd351c8690c22';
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
