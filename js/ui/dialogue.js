// miniGhost · js/ui/dialogue.js
// Реплики призраков внизу экрана, инвентарь памятных вещей и буквы имени.
// Игра во время разговора не останавливается: можно отойти — и разговор закончится сам.
import { GHOSTS } from '../core/config.js';
import { ITEMS, ITEM_ORDER, KEEPER_NAME, QUESTS, QUEST_ORDER } from '../core/story.js';

const ICONS = {
  quill: '<path d="M18 2 7 13l-3 9 2-1 2-6 5-1 5-6z" fill="#dfe9ee"/><path d="M4 22 14 8" stroke="#7f95a0" stroke-width="1.4"/>',
  ring: '<circle cx="12" cy="15" r="6" fill="none" stroke="#e2b45c" stroke-width="2.4"/><path d="M12 9V3M9 6l3-1 3-2" stroke="#b78ad0" stroke-width="2"/>',
  salt: '<path d="M5 11 12 4l7 7v10H5z" fill="#e9e2d0"/><path d="M4 11 12 3l8 8" stroke="#9c4a3c" stroke-width="2.4" fill="none"/><path d="M10 14h4v4h-4z" fill="#ffc477"/>',
  score: '<path d="M5 3h12l2 3v15H5z" fill="#ecdcb4"/><path d="M7 8h9M7 11h9M7 14h9" stroke="#6b5a42"/><path d="M13 17V9l3 1" stroke="#2c2620" fill="none"/><circle cx="12" cy="17" r="1.8" fill="#2c2620"/>',
  seed: '<ellipse cx="12" cy="13" rx="5" ry="7.5" fill="#ff9fc0"/><ellipse cx="11" cy="11" rx="2" ry="3.5" fill="#fff0e6"/><path d="M12 6c0-3 2-4 4-4" stroke="#7fae6a" stroke-width="2" fill="none"/>',
  horse: '<path d="M7 18V11l4-3 3-5 4 5-2 1v9h-2v-4H9v4z" fill="#b87a48"/><path d="M3 18c5 4 13 4 18 0" stroke="#8a4a35" stroke-width="2" fill="none"/>',
};

export class DialogueUI {
  constructor(onSound) {
    this.onSound = onSound;
    this.root = document.getElementById('dialogue');
    this.name = document.getElementById('dialogueName');
    this.role = document.getElementById('dialogueRole');
    this.text = document.getElementById('dialogueText');
    this.more = document.getElementById('dialogueMore');
    this.items = document.getElementById('keepsakes');
    this.letters = document.getElementById('nameLetters');
    this.active = null;
    this._key = '';
    this.root.addEventListener('click', () => this.advance());
  }

  get isOpen() { return !!this.active; }

  open(id, lines, onDone) {
    const g = GHOSTS[id];
    this.active = { id, lines, i: -1, shown: 0, onDone };
    this.name.textContent = g ? g.name : '';
    this.role.textContent = g ? g.role : '';
    this.root.style.setProperty('--ghost', g ? g.palette.glow : '#ffc477');
    this.root.hidden = false;
    this.advance();
  }

  // Первое нажатие дописывает строку целиком, второе — следующая реплика.
  advance() {
    const a = this.active;
    if (!a) return false;
    if (a.i >= 0 && a.shown < a.lines[a.i].length) { a.shown = a.lines[a.i].length; this._render(); return true; }
    a.i += 1; a.shown = 0;
    if (a.i >= a.lines.length) { this.close(true); return true; }
    if (this.onSound) this.onSound(a.id, a.lines[a.i].length);
    this._render();
    return true;
  }

  update(dt) {
    const a = this.active;
    if (!a || a.i < 0) return;
    const line = a.lines[a.i];
    if (a.shown < line.length) { a.shown = Math.min(line.length, a.shown + dt * 46); this._render(); }
  }

  _render() {
    const a = this.active, line = a.lines[a.i];
    const s = line.slice(0, Math.floor(a.shown));
    if (this.text.textContent !== s) this.text.textContent = s;
    const done = a.shown >= line.length;
    this.root.classList.toggle('is-done', done);
    this.more.textContent = a.i === a.lines.length - 1 ? 'закончить' : 'дальше';
  }

  close(done = false) {
    const a = this.active;
    this.active = null;
    this.root.hidden = true;
    if (a && done && a.onDone) a.onDone();
  }

  // Полоска вещей и букв. Появляется, только когда история началась.
  setStory(data) {
    const key = JSON.stringify([data.items, data.letters, data.dawn]);
    if (key === this._key) return;
    this._key = key;
    this.items.textContent = '';
    let any = false;
    for (const id of ITEM_ORDER) {
      const st = data.items[id];
      if (!st) continue;
      any = true;
      const n = document.createElement('span');
      n.className = 'keepsake' + (st === 'given' ? ' is-given' : '');
      n.title = ITEMS[id].name + (st === 'given' ? ' — возвращено' : '');
      n.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[id] + '</svg>';
      this.items.appendChild(n);
    }
    this.items.hidden = !any || !!data.dawn;
    this.letters.textContent = '';
    for (const q of QUEST_ORDER) {
      const s = document.createElement('b');
      const has = data.letters.includes(q);
      s.textContent = has ? KEEPER_NAME[QUESTS[q].letter] : '·';
      s.className = has ? 'is-known' : '';
      this.letters.appendChild(s);
    }
    this.letters.hidden = !data.letters.length || !!data.dawn;
  }
}

// ---- Буквенный замок башни: шесть барабанов --------------------------------
const RING = ['М', 'А', 'Р', 'Т', 'И', 'Н'];
export class LockUI {
  constructor({ onTry, onClose, onTurn }) {
    this.root = document.getElementById('lockModal');
    this.wheels = document.getElementById('lockWheels');
    this.hint = document.getElementById('lockHint');
    this.onTry = onTry; this.onTurn = onTurn;
    this.value = [1, 3, 5, 0, 2, 4]; this.sel = 0;
    this.root.querySelectorAll('[data-close="lock"]').forEach((n) => n.addEventListener('click', () => onClose()));
    document.getElementById('lockTry').addEventListener('click', () => this.submit());
    this.wheels.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (b) { this.sel = +b.dataset.i; this.turn(+b.dataset.d); }
    });
  }

  open(known) {
    this.known = known;
    this.hint.textContent = known.length >= 6
      ? 'Все шесть букв у вас. Осталось назвать его по имени.'
      : known.length ? 'Вы знаете букв: ' + known.length + ' из 6. Остальные помнят хранители — верните им потерянное.'
        : 'Шесть латунных барабанов. Замок ждёт имя — но чьё? Спросите того, кто хранит ключи.';
    this.root.hidden = false; this._render();
    setTimeout(() => { const b = document.getElementById('lockTry'); if (b) b.focus({ preventScroll: true }); }, 60);
  }

  close() { this.root.hidden = true; this.root.classList.remove('is-wrong'); }

  turn(d) {
    this.value[this.sel] = (this.value[this.sel] + d + 6) % 6;
    if (this.onTurn) this.onTurn(this.sel, this.value[this.sel]);
    this._render();
  }

  key(code) {
    if (code === 'ArrowLeft' || code === 'KeyA') this.sel = (this.sel + 5) % 6;
    else if (code === 'ArrowRight' || code === 'KeyD') this.sel = (this.sel + 1) % 6;
    else if (code === 'ArrowUp' || code === 'KeyW') { this.turn(1); return true; }
    else if (code === 'ArrowDown' || code === 'KeyS') { this.turn(-1); return true; }
    else return false;
    this._render();
    return true;
  }

  submit() {
    const word = this.value.map((v) => RING[v]).join('');
    this.root.classList.remove('is-wrong');
    if (!this.onTry(word)) { void this.root.offsetWidth; this.root.classList.add('is-wrong'); }
  }

  _render() {
    this.wheels.innerHTML = this.value.map((v, i) => {
      const slot = QUEST_ORDER.find((q) => QUESTS[q].letter === i);
      const k = this.known.includes(slot);
      return '<div class="lock-wheel' + (i === this.sel ? ' is-sel' : '') + '">'
        + '<button type="button" data-i="' + i + '" data-d="1" aria-label="Барабан ' + (i + 1) + ': вперёд">▲</button>'
        + '<div class="lock-letter">' + RING[v] + '</div>'
        + '<button type="button" data-i="' + i + '" data-d="-1" aria-label="Барабан ' + (i + 1) + ': назад">▼</button>'
        + '<small>' + (k ? KEEPER_NAME[i] : '?') + '</small></div>';
    }).join('');
  }
}
