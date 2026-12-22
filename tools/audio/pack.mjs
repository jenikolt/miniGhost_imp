// miniGhost · tools/audio/pack.mjs
// Упаковка assets/audio/*.mp3 в классический скрипт window.__MG_AUDIO__ = { ключ: "base64…" }.
// tools/build.mjs пишет его в dist/miniGhost.audio.js и встраивает в standalone (file://, без сети).
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function buildAudioPayload(ROOT) {
  const dir = path.join(ROOT, 'assets', 'audio');
  const names = existsSync(dir) ? (await readdir(dir)).filter((n) => /^[a-z0-9_]+\.mp3$/.test(n)).sort() : [];
  const parts = [], keys = [];
  let rawBytes = 0;
  for (const name of names) {
    const raw = await readFile(path.join(dir, name)), key = name.slice(0, -4);
    rawBytes += raw.length; keys.push(key);
    parts.push(key + ':"' + raw.toString('base64') + '"');
  }
  return { js: 'window.__MG_AUDIO__={' + parts.join(',\n') + '};\n', keys, rawBytes };
}

// Прямой запуск: node tools/audio/pack.mjs — только показывает состав.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const p = await buildAudioPayload(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
  console.log(p.keys.length + ' звуков · ' + (p.rawBytes / 1e6).toFixed(2) + ' МБ mp3 · ' + (p.js.length / 1e6).toFixed(2) + ' МБ скрипт');
}
