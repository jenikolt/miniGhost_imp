// miniGhost · tools/check-modules.mjs
// Проверка размера исходников: каждый JS-файл — не более 800 строк и не более 30 000 токенов.
// Крупные смысловые блоки должны попадать в диапазон 600–800 строк; утилиты могут быть меньше.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', 'dist', 'qa', 'screenshots', 'assets', '.git', 'docs']);
const jsFiles = [];
async function walk(dir) {
  for (const name of await readdir(dir)) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const st = await stat(full);
    if (st.isDirectory()) await walk(full);
    else if (/\.m?js$/.test(name) && !name.includes('standalone')) jsFiles.push(full);
  }
}
await walk(path.join(ROOT, 'js'));
// Инструменты сборки и QA (tools/*.mjs) тоже держим в пределах 800 строк.
for (const name of await readdir(path.join(ROOT, 'tools'))) {
  if (/\.m?js$/.test(name)) jsFiles.push(path.join(ROOT, 'tools', name));
}

const rows = [];
let bad = 0;
for (const file of jsFiles.sort()) {
  const text = await readFile(file, 'utf8');
  const lines = text.split(/\r?\n/).length;
  const bytes = Buffer.byteLength(text, 'utf8');
  const approxTokens = Math.round(bytes / 3.6);
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const over = lines > 800 || approxTokens > 30000;
  if (over) bad += 1;
  rows.push({ rel, lines, bytes, approxTokens, over, block: lines >= 600 && lines <= 800, big: lines >= 450 });
}
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('JS-файл', 34), pad('строк', 7), pad('КБ', 7), pad('~токенов', 10), 'статус');
for (const r of rows) {
  let status = '';
  if (r.over) status = 'ПРЕВЫШЕНИЕ ЛИМИТА (800 строк / 30k токенов)';
  else if (r.block) status = 'блок 600–800';
  else if (r.big) status = 'крупный, < 600';
  else status = 'утилита';
  console.log(pad(r.rel, 34), pad(r.lines, 7), pad((r.bytes / 1024).toFixed(1), 7), pad(r.approxTokens, 10), status);
}
const blocks = rows.filter((r) => r.block).length;
const totalLines = rows.reduce((s, r) => s + r.lines, 0);
const totalTokens = rows.reduce((s, r) => s + r.approxTokens, 0);
console.log('\nJS-файлов (js/** + tools/*.mjs): ' + rows.length + ' | строк: ' + totalLines + ' | ~токенов: ' + totalTokens + ' | блоков 600–800: ' + blocks);
const biggest = rows.slice().sort((a, b) => b.lines - a.lines)[0];
console.log('Самый крупный: ' + biggest.rel + ' — ' + biggest.lines + ' строк, ' + biggest.approxTokens + ' ~токенов.');
if (bad) {
  console.error('FAIL: ' + bad + ' файл(ов) выходят за лимит 800 строк / 30 000 токенов.');
  process.exitCode = 1;
} else {
  console.log('OK: лимиты 800 строк и 30 000 токенов соблюдены.');
}
if (blocks === 0) console.warn('ВНИМАНИЕ: пока нет ни одного крупного блока 600–800 строк.');
