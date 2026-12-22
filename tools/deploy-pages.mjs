// miniGhost · tools/deploy-pages.mjs
// Публикует готовый site/ в ветку gh-pages (GitHub Pages). Рабочая папка и текущая ветка не меняются.
// Запуск: npm run build && npm run pwa && npm run pwa:deploy
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const BRANCH = 'gh-pages';
const REMOTE = 'origin';
if (!existsSync(path.join(SITE, 'sw.js'))) throw new Error('Нет site/. Сначала: npm run build && npm run pwa');

const tmp = mkdtempSync(path.join(os.tmpdir(), 'mg-pages-'));
// Отдельный индекс и autocrlf=false: байты в ветке должны совпасть с хэшами в sw.js.
const env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index') };
const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', ...args], { cwd: ROOT, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
try {
  const source = git('rev-parse', '--short', 'HEAD');
  const head = git('ls-remote', REMOTE, 'refs/heads/' + BRANCH).split(/\s/)[0];
  if (head) git('fetch', '--quiet', REMOTE, BRANCH);
  git('--work-tree=' + SITE, 'add', '--all', '--force', '.');
  const tree = git('write-tree');
  if (head && git('rev-parse', head + '^{tree}') === tree) {
    console.log('Сайт уже актуален.');
  } else {
    const commit = git('commit-tree', tree, ...(head ? ['-p', head] : []), '-m', 'Сайт из ' + source);
    git('push', REMOTE, commit + ':refs/heads/' + BRANCH);
    console.log('Опубликовано в ' + BRANCH + ': ' + commit.slice(0, 8));
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
