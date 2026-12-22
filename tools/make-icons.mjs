// miniGhost · tools/make-icons.mjs — рисует PNG-иконки PWA из пиксельного призрака (favicon).
// Запускать только при смене рисунка: node tools/make-icons.mjs
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'pwa', 'icons');
const GHOST = '<path d="M7 25V13h3V9h3V6h6v3h3v4h3v12h-4v-3h-2v3h-4v-3h-2v3z" fill="#cfe8df"/><path d="M12 13h3v4h-3zM18 13h3v4h-3z" fill="#182125"/><path d="M21 17h4v2h-4z" fill="#ffc477"/>';
// pad — поле вокруг призрака: у maskable система может срезать края до круга.
const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${32 + pad * 2} ${32 + pad * 2}" shape-rendering="crispEdges"><defs><radialGradient id="g" cy="52%"><stop offset="0" stop-color="#24404a"/><stop offset="1" stop-color="#0b1217"/></radialGradient></defs><rect x="${-pad}" y="${-pad}" width="100%" height="100%" fill="url(#g)"/>${GHOST}</svg>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['maskable-512', 512, 5], ['apple-touch-icon', 180, 1]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent('<style>body{margin:0}svg{display:block}</style>' + svg(size, pad));
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log(name + '.png');
}
await browser.close();
