// miniGhost · js/ui/touch.js
// Сенсорное управление: плавающий джойстик слева, обзор пальцем справа, кнопки действия и фонаря.
// Включается по факту касания (или сразу, если основной указатель — палец) и выключается мышью,
// поэтому ноутбук с сенсорным экраном работает в обоих режимах.
import { PLAYER } from '../core/config.js';

const STICK_ZONE = 0.44;      // доля ширины экрана, где палец управляет ходьбой
const STICK_RADIUS = 52;      // px: полный ход джойстика
const RUN_AT = 1.45;          // во столько радиусов нужно увести палец, чтобы бежать
const DEAD = 0.16;
const TAP_MS = 230, TAP_PX = 10;
const LOOK_GAIN = PLAYER.touchSensitivity / PLAYER.mouseSensitivity;

const ICON_ACT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4a1.5 1.5 0 0 1 3 0v7m0-5a1.5 1.5 0 0 1 3 0v7.5c0 4-2.2 6.5-5.6 6.5-2.7 0-4.2-1.2-5.4-3.4L4 13.2a1.5 1.5 0 0 1 2.6-1.5L8 13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_LAMP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6a3 3 0 0 1 6 0M7 8h10l-1 11H8L7 8Zm1 13h8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 11c1.6 1.7 2 2.5 2 3.5a2 2 0 0 1-4 0c0-1 .4-1.8 2-3.5Z" fill="currentColor"/></svg>';

export class TouchControls {
  // handlers: onAct, onLantern, onJournal, onMenu, onGesture (любое завершённое касание)
  constructor(canvas, input, handlers = {}) {
    this.canvas = canvas;
    this.input = input;
    this.h = handlers;
    this.stickTouch = null;
    this.lookTouch = null;
    this._buildDom();
    this._bind();
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    this.setActive(coarse);
  }

  setActive(on) {
    this.input.touchMode = !!on;
    document.body.classList.toggle('is-touch', !!on);
    if (!on) this._release();
  }

  _buildDom() {
    const ui = document.createElement('div');
    ui.className = 'touch-ui';
    ui.innerHTML = '<div class="touch-stick" hidden><i></i></div><div class="touch-rest" aria-hidden="true"><i></i></div>'
      + '<button type="button" class="touch-btn touch-lamp" aria-label="Фонарь">' + ICON_LAMP + '</button>'
      + '<button type="button" class="touch-btn touch-act" aria-label="Действие">' + ICON_ACT + '</button>';
    document.getElementById('hud').appendChild(ui);
    this.stick = ui.querySelector('.touch-stick');
    this.knob = this.stick.firstElementChild;
    this.act = ui.querySelector('.touch-act');
    this.lamp = ui.querySelector('.touch-lamp');
  }

  _bind() {
    window.addEventListener('pointerdown', (e) => this.setActive(e.pointerType !== 'mouse'), true);
    // touchstart + preventDefault: кнопка срабатывает и вторым пальцем, а браузер не посылает
    // следом click, который попал бы в только что открытое окно или реплику.
    const tap = (node, fn) => {
      if (!node || !fn) return;
      node.addEventListener('touchstart', (e) => { e.preventDefault(); if (this.input.enabled) fn(); }, { passive: false });
    };
    tap(this.act, this.h.onAct);
    tap(this.lamp, this.h.onLantern);
    tap(document.getElementById('prompt'), this.h.onAct);
    tap(document.getElementById('dialogue'), this.h.onAct);
    tap(document.getElementById('journalBtn'), this.h.onJournal);
    tap(document.getElementById('menuBtn'), this.h.onMenu);
    const opts = { passive: false };
    this.canvas.addEventListener('touchstart', (e) => this._start(e), opts);
    this.canvas.addEventListener('touchmove', (e) => this._move(e), opts);
    this.canvas.addEventListener('touchend', (e) => this._end(e, true), opts);
    this.canvas.addEventListener('touchcancel', (e) => this._end(e, false), opts);
    window.addEventListener('touchend', () => { if (this.h.onGesture) this.h.onGesture(); }, { passive: true });
    // Safari на iOS не всегда уважает запрет масштабирования в viewport.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  _start(event) {
    event.preventDefault();
    if (!this.input.enabled) return;
    for (const t of event.changedTouches) {
      if (!this.stickTouch && t.clientX < window.innerWidth * STICK_ZONE) {
        this.stickTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
        this.stick.style.left = t.clientX + 'px';
        this.stick.style.top = t.clientY + 'px';
        this.stick.hidden = false;
        this._setStick(0, 0);
      } else if (!this.lookTouch) {
        this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY, moved: 0, at: performance.now() };
      }
    }
  }

  _move(event) {
    event.preventDefault();
    for (const t of event.changedTouches) {
      const s = this.stickTouch, l = this.lookTouch;
      if (s && t.identifier === s.id) {
        this._setStick((t.clientX - s.x) / STICK_RADIUS, (t.clientY - s.y) / STICK_RADIUS);
      } else if (l && t.identifier === l.id) {
        const dx = t.clientX - l.x, dy = t.clientY - l.y;
        l.x = t.clientX; l.y = t.clientY;
        l.moved += Math.abs(dx) + Math.abs(dy);
        if (this.input.enabled) this.input.addLook(dx * LOOK_GAIN, dy * LOOK_GAIN);
      }
    }
  }

  _end(event, allowTap) {
    event.preventDefault();
    for (const t of event.changedTouches) {
      const s = this.stickTouch, l = this.lookTouch;
      if (s && t.identifier === s.id) this._releaseStick();
      else if (l && t.identifier === l.id) {
        this.lookTouch = null;
        const tapped = l.moved < TAP_PX && performance.now() - l.at < TAP_MS;
        if (allowTap && tapped && this.input.enabled && this.h.onAct) this.h.onAct();
      }
    }
  }

  _setStick(x, y) {
    const len = Math.hypot(x, y);
    const k = len > 1 ? 1 / len : 1;
    const run = len > RUN_AT;
    this.knob.style.transform = 'translate(' + (x * k * STICK_RADIUS) + 'px,' + (y * k * STICK_RADIUS) + 'px)';
    this.stick.classList.toggle('is-run', run);
    if (len < DEAD) this.input.setStick(0, 0, false);
    else this.input.setStick(x * k, -y * k, run);
  }

  _releaseStick() {
    this.stickTouch = null;
    this.stick.hidden = true;
    this.input.setStick(0, 0, false);
  }

  _release() {
    this._releaseStick();
    this.lookTouch = null;
  }

  // Ввод выключен (пауза, записка, потеря фокуса): забываем пальцы, чтобы герой не шёл сам.
  reset() { this._release(); }
}
