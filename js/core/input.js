// miniGhost · js/core/input.js
// Клавиатура, мышь, pointer lock и резервный обзор перетаскиванием.
// Ввод не знает про игру: он только копит состояние и зовёт обработчики.

const PREVENT_KEYS = new Set([
  'Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyJ', 'KeyM', 'KeyF',
]);

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export class Input {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.onKey = opts.onKey || null;
    this.onLockChange = opts.onLockChange || null;
    this.onBlur = opts.onBlur || null;
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.pointerLocked = false;
    this.enabled = false;
    this.dragging = false;
    this.dragMoved = 0;
    this.lockPending = false;
    this.lockUnavailable = false;
    this._lastDrag = null;
    // Сенсорный режим включает js/ui/touch.js; джойстик складывается с клавишами.
    this.touchMode = false;
    this.stick = { x: 0, z: 0, run: false };
    this.onReset = null;
    this._bound = false;
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onPointerLockError = this._onPointerLockError.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._onContextMenu = (e) => e.preventDefault();
  }

  attach() {
    if (this._bound) return;
    this._bound = true;
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp, { passive: false });
    window.addEventListener('mousemove', this._onMouseMove, { passive: true });
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('contextmenu', this._onContextMenu);
  }

  detach() {
    if (!this._bound) return;
    this._bound = false;
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('pointerlockerror', this._onPointerLockError);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!on) {
      this.keys.clear();
      this.dragging = false;
      this.mouseDX = 0;
      this.mouseDY = 0;
      this._resetTouch();
    }
  }

  setStick(x, z, run) {
    const on = this.enabled;
    this.stick.x = on ? x : 0; this.stick.z = on ? z : 0; this.stick.run = on && !!run;
  }
  addLook(dx, dy) { this.mouseDX += dx; this.mouseDY += dy; }
  _resetTouch() {
    this.setStick(0, 0, false);
    if (this.onReset) this.onReset();
  }

  isDown(code) { return this.keys.has(code); }
  isShift() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.stick.run; }

  // Возвращает и обнуляет накопленное движение мыши.
  consumeMouseDelta() {
    const dx = this.mouseDX, dy = this.mouseDY;
    this.mouseDX = 0; this.mouseDY = 0;
    return { dx, dy };
  }

  // Экранные стрелки — альтернатива мыши (и для клавиатурных тестов).
  lookAxis() {
    let x = 0, y = 0;
    if (this.keys.has('ArrowLeft')) x += 1;
    if (this.keys.has('ArrowRight')) x -= 1;
    if (this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('ArrowDown')) y -= 1;
    return { x, y };
  }

  moveAxis() {
    let x = this.stick.x, z = this.stick.z;
    if (this.keys.has('KeyW')) z += 1;
    if (this.keys.has('KeyS')) z -= 1;
    if (this.keys.has('KeyD')) x += 1;
    if (this.keys.has('KeyA')) x -= 1;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }

  _onKeyDown(event) {
    const code = event.code;
    // Escape должен закрывать модальные окна, даже если фокус на ползунке или списке.
    if (code === 'Escape' && this.onKey) {
      if (this.enabled) event.preventDefault();
      this.onKey(code, event);
      return;
    }
    const tag = event.target && event.target.tagName ? event.target.tagName : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (typing) return;
    if (this.enabled && PREVENT_KEYS.has(code)) event.preventDefault();
    if (this.enabled) this.keys.add(code);
    if (event.repeat) return;
    if (this.onKey) this.onKey(code, event);
  }

  _onKeyUp(event) {
    this.keys.delete(event.code);
  }

  _onMouseDown(event) {
    if (!this.enabled) return;
    if (event.button !== 0) return;
    this.dragging = true;
    this._lastDrag = { x: event.clientX, y: event.clientY };
    this.dragMoved = 0;
    if (!this.pointerLocked) {
      // Если браузер не даёт pointer lock (или пользователь отказался), остаётся обзор перетаскиванием.
      this.requestPointerLock();
    }
  }

  _onMouseUp() {
    this.dragging = false;
    this._lastDrag = null;
  }

  _onMouseMove(event) {
    if (!this.enabled) return;
    if (this.pointerLocked) {
      this.mouseDX += event.movementX || 0;
      this.mouseDY += event.movementY || 0;
      return;
    }
    // Резервный режим: тянем мышь с зажатой кнопкой.
    if (this.dragging) {
      if (this._lastDrag) {
        const dx = event.clientX - this._lastDrag.x;
        const dy = event.clientY - this._lastDrag.y;
        this.mouseDX += dx * 0.9;
        this.mouseDY += dy * 0.9;
        this.dragMoved += Math.abs(dx) + Math.abs(dy);
      }
      this._lastDrag = { x: event.clientX, y: event.clientY };
    }
  }

  requestPointerLock() {
    if (this.pointerLocked || this.lockPending) return;
    if (this.touchMode) return; // пальцу захват курсора не нужен
    // В автоматических тестах (QA/Playwright) и по явному флагу не захватываем курсор:
    // обзор тогда идёт перетаскиванием ЛКМ / стрелками, а курсор пользователя свободен.
    if (window.__MINIGHOST_NO_LOCK__ === true || window.__MINIGHOST_MANUAL__ === true || navigator.webdriver === true) {
      this.lockUnavailable = true;
      this.lockPending = false;
      return;
    }
    if (!this.canvas.requestPointerLock) { this.lockUnavailable = true; return; }
    try {
      const res = this.canvas.requestPointerLock();
      this.lockPending = true;
      if (res && typeof res.catch === 'function') {
        res.catch(() => { this.lockPending = false; this.lockUnavailable = true; });
      }
      // Некоторые браузеры не бросают ошибку и не меняют состояние.
      setTimeout(() => { if (!this.pointerLocked) this.lockPending = false; }, 800);
    } catch (e) {
      this.lockPending = false;
      this.lockUnavailable = true;
    }
  }

  exitPointerLock() {
    this.lockPending = false;
    if (document.pointerLockElement === this.canvas) {
      try { document.exitPointerLock(); } catch (e) { /* noop */ }
    }
  }

  _onPointerLockChange() {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.lockPending = false;
    if (this.pointerLocked) {
      this.lockUnavailable = false;
      this.mouseDX = 0; this.mouseDY = 0;
    }
    if (this.onLockChange) this.onLockChange(this.pointerLocked);
  }

  _onPointerLockError() {
    this.lockPending = false;
    this.lockUnavailable = true;
    // Не считаем это критической ошибкой: обзор перетаскиванием остаётся доступен.
  }

  _onBlur() {
    this.keys.clear();
    this.dragging = false;
    this._resetTouch();
    if (this.onBlur) this.onBlur();
  }

  clearKeys() { this.keys.clear(); }
}

export { MOVE_KEYS };
