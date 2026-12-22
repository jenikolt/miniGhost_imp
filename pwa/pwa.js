// miniGhost · регистрация service worker и подсказка об установке на титульном экране.
(() => {
  if ('serviceWorker' in navigator) {
    // После полной загрузки, чтобы кэширование не спорило с запуском игры.
    addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('[pwa]', e)));
  }
  const installed = navigator.standalone === true || ['standalone', 'fullscreen'].some((m) => matchMedia('(display-mode: ' + m + ')').matches);
  const box = document.getElementById('installHint');
  if (!box || installed) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) {
    box.textContent = 'Чтобы играть на весь экран и без сети: «Поделиться» → «На экран „Домой“».';
    box.hidden = false;
    return;
  }
  let offer = null;
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-text';
    button.textContent = 'Установить игру';
    button.addEventListener('click', async () => { if (offer) { const o = offer; offer = null; box.hidden = true; await o.prompt(); } });
    box.replaceChildren(button);
    box.hidden = false;
  });
  addEventListener('appinstalled', () => { box.hidden = true; });
})();
