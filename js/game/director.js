// miniGhost · js/game/director.js
// «Режиссёр» спонтанных призраков: раз в 25–40 секунд тишина замка сама
// выпускает гостя в одной из комнат. Скриптовые появления остаются в interactions.js.
import { ROOMS } from '../core/config.js';

const ROUTES = [
  { room: 'hall', ghost: 'wanderer', weight: 2.2, duration: 13, path: [[9.0, 0.85], [7.7, 0.25], [6.3, -0.25], [5.0, 0.2]] },
  { room: 'hall', ghost: 'wanderer', weight: 1.8, duration: 12, path: [[-5.6, 1.95], [-4.3, 1.2], [-2.9, 0.75], [-1.6, 1.0]] },
  { room: 'library', ghost: 'wanderer', weight: 2.0, duration: 13, path: [[-10.5, -11.4], [-9.5, -10.7], [-8.55, -10.0], [-7.95, -9.2]] },
  { room: 'dining', ghost: 'dancer', weight: 2.0, duration: 14, loop: true, path: [[-4.15, 9.1], [-3.75, 8.2], [-4.15, 7.15], [-3.75, 6.2], [-4.15, 7.15], [-3.75, 8.2], [-4.15, 9.1]] },
  { room: 'dining', ghost: 'wanderer', weight: 1.2, duration: 12, path: [[-10.4, 5.65], [-10.0, 7.0], [-10.1, 8.6], [-9.85, 10.0]] },
  { room: 'kitchen', ghost: 'wanderer', weight: 2.0, duration: 12, path: [[7.2, 4.0], [8.0, 5.2], [8.65, 6.5], [8.55, 7.8]] },
  { room: 'chapel', ghost: 'organist', weight: 1.8, duration: 13, path: [[7.05, -5.1], [6.9, -6.4], [6.8, -7.6], [6.8, -8.8]] },
  { room: 'cellar', ghost: 'wanderer', weight: 0.9, duration: 11, path: [[0.0, 5.0], [0.1, 6.6], [0.0, 8.4], [0.1, 10.0]] },
  { room: 'orangery', ghost: 'child', weight: 1.8, duration: 13, loop: true, path: [[14.0, 2.82], [14.65, 2.02], [15.25, 1.5], [15.8, 2.02], [15.1, 2.42], [14.48, 2.82], [14.0, 2.82]] },
  { room: 'orangery', ghost: 'wanderer', weight: 1.2, duration: 12, path: [[18.85, 2.7], [18.1, 2.2], [17.4, 2.5], [17.1, 3.15]] },
];

export class GhostDirector {
  constructor(game) {
    this.game = game;
    this.timer = 0;
    this.nextDelay = 25;
    this.enabled = false;
    this.triggered = 0;
    this.lastGhost = '';
    this._cooldown = 0;
  }

  // Запуск после входа в игру. initialDelay можно задать для тестов/автотестов.
  start(initialDelay = 24) {
    this.enabled = true;
    this.timer = 0;
    this.nextDelay = Math.max(2, Number(initialDelay) || 24);
  }

  stop() {
    this.enabled = false;
    this.timer = 0;
  }

  // Отложить следующее появление (используется после скриптового призрака).
  postpone(seconds = 10) {
    this.timer = 0;
    this.nextDelay = Math.max(this.nextDelay, seconds);
  }

  schedule(seconds) {
    this.timer = 0;
    this.nextDelay = Math.max(0.2, Number(seconds) || 0.2);
  }

  _pickRoute() {
    const g = this.game;
    const room = g.currentRoom || 'hall';
    let total = 0;
    const weights = ROUTES.map((r) => {
      let w = r.weight;
      // Чаще призрак приходит в другую комнату; в текущей — реже, чтобы не пугать в упор.
      if (r.room === room) w *= 0.38;
      if (r.ghost === this.lastGhost) w *= 0.55;
      total += w;
      return w;
    });
    let roll = Math.random() * total;
    for (let i = 0; i < ROUTES.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return ROUTES[i];
    }
    return ROUTES[ROUTES.length - 1];
  }

  update(dt) {
    if (!this.enabled) return;
    const g = this.game;
    const data = g.state && g.state.data;
    if (!data || data.quietHour) {
      this.enabled = false;
      return;
    }
    if (!g.ghosts || !g.player) return;
    this.timer += dt;
    if (this.timer < this.nextDelay) return;

    // Не наслаиваем призраков и не выпускаем нового, пока игрок читает или в меню.
    if (g.isPaused && g.isPaused()) {
      // Пауза не должна «съедать» таймер: ждём возвращения в игру.
      this.timer = this.nextDelay;
      return;
    }
    if (g.ghosts.count >= 2) {
      this.nextDelay = this.timer + 6 + Math.random() * 5;
      return;
    }
    let route = this._pickRoute();
    if (this.lastGhost === '' && route.room === 'hall' && Math.random() < 0.35) {
      // Первое появление лучше показать в другой комнате, чтобы игрок заметил движение.
      route = ROUTES.find((r) => r.room !== 'hall' && r.ghost === 'wanderer') || route;
    }
    const ok = g.ghosts.spawn(route.ghost, {
      path: route.path, duration: route.duration, loop: !!route.loop, facePlayer: false,
    });
    this.timer = 0;
    this.nextDelay = 25 + Math.random() * 15;
    if (ok) {
      this.triggered += 1;
      this.lastGhost = route.ghost;
      if (g.audio && g.audio.play) g.audio.play('ghostAppear', { gain: 0.3 });
      // Лёгкий шорох в интерфейсе: не раскрываем, где именно призрак.
      if (g.hud && g.hud.toast && this.triggered % 2 === 1) {
        const roomName = ROOMS[route.room] ? ROOMS[route.room].name : 'замке';
        g.hud.toast('Где-то в замке — в стороне «' + roomName + '» — кто-то тихо вздохнул.', {
          icon: '◌', tone: 'ghost', duration: 3800,
        });
      }
    }
  }
}
