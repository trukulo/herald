/* Herald · instalable y sin conexión:
     · registra el service worker (solo con https o localhost, que es lo que exigen los navegadores)
     · botón «Instalar app» cuando el navegador lo permite
     · aviso cuando se pierde la conexión: lo ya visto sigue funcionando
   Si se abre el archivo directamente (file://) no hay service worker: la web funciona igual, pero sin modo sin conexión. */
(function () {
  'use strict';
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  var TX = {
    es: { install: 'Instalar app', off: 'Sin conexión: se usan los datos guardados. Las cartas ya vistas siguen disponibles; los sets nuevos no se pueden cargar.', on: 'Conexión recuperada.' },
    en: { install: 'Install app', off: 'Offline: using saved data. Cards you have already seen still work; new sets can’t be loaded.', on: 'Back online.' },
    fr: { install: 'Installer l’app', off: 'Hors ligne : données enregistrées utilisées. Les cartes déjà vues restent disponibles ; les nouveaux sets ne peuvent pas être chargés.', on: 'Connexion rétablie.' }
  };
  function T() { return TX[LG]; }

  /* ---------- service worker ---------- */
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && secure) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sin permiso o sin archivo: la web sigue funcionando */ });
    });
  }

  /* ---------- botón de instalar ---------- */
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e; show();
  });
  window.addEventListener('appinstalled', function () { deferred = null; var b = document.getElementById('hpInstall'); if (b) b.remove(); });
  function show() {
    if (!deferred || document.getElementById('hpInstall')) return;
    var host = document.getElementById('hpBk') || document.querySelector('footer');
    if (!host) return;
    var b = document.createElement('button');
    b.id = 'hpInstall'; b.type = 'button'; b.className = 'hp-bkbtn'; b.textContent = '⤓ ' + T().install;
    b.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      Promise.resolve(deferred.userChoice).then(function () { deferred = null; b.remove(); });
    });
    host.insertBefore(b, host.firstChild);
  }

  /* ---------- conexión ---------- */
  function bar(msg, kind) {
    var old = document.getElementById('hpNet'); if (old) old.remove();
    var d = document.createElement('div');
    d.id = 'hpNet'; d.className = kind; d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite'); d.textContent = msg;
    document.body.appendChild(d);
    if (kind === 'on') setTimeout(function () { if (d.parentNode) d.remove(); }, 3500);
  }
  window.addEventListener('offline', function () { bar(T().off, 'off'); });
  window.addEventListener('online', function () { if (document.getElementById('hpNet')) bar(T().on, 'on'); });
  if (navigator.onLine === false) bar(T().off, 'off');
  window.__heraldPwa = { install: show };
})();
