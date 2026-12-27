/* Mesa ordenada: un solo ⚙ para lo que no se usa en cada turno y panel lateral plegable.
   Dentro de ⚙: sonido, animaciones, efectos, modo compacto, piloto, velocidad de la IA,
   reiniciar y conceder. Fuera quedan las fases, las vidas, deshacer y el botón principal.
   Los botones se mueven (no se copian), así conservan su comportamiento. Textos ES/EN/FR. */
(function () {
  'use strict';
  var side = document.querySelector('.jside');
  var tools = side && side.querySelector('.jtools');
  if (!tools) return;
  if (window.__MESA_ORDEN_V25__) return;
  window.__MESA_ORDEN_V25__ = true;

  function $(id) { return document.getElementById(id); }
  function LG() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return ['es', 'en', 'fr'].indexOf(l) >= 0 ? l : 'es';
  }
  var TX = {
    es: {
      title: 'Opciones de la partida', fold: 'Plegar panel', show: 'Mostrar panel',
      sound: 'Sonido', soundTip: 'Activar o silenciar los efectos de sonido', yes: 'sí', no: 'no',
      speed: 'Velocidad de la IA', speedTip: 'x1 es la velocidad lenta; x2, x4 u x8 hacen las jugadas de la IA más rápidas para verlas mejor',
      now: 'lenta', auto: 'Piloto', on: 'sí', off: 'no', opts: 'Opciones', speedRow: 'Velocidad de juego de la IA'
    },
    en: {
      title: 'Game options', fold: 'Hide panel', show: 'Show panel',
      sound: 'Sound', soundTip: 'Turn sound effects on or off', yes: 'on', no: 'off',
      speed: 'AI speed', speedTip: 'x1 is the slow speed; x2, x4 or x8 make the AI plays faster so you can follow them',
      now: 'slow', auto: 'Autopilot', on: 'on', off: 'off', opts: 'Options', speedRow: 'AI play speed'
    },
    fr: {
      title: 'Options de la partie', fold: 'Replier le panneau', show: 'Afficher le panneau',
      sound: 'Son', soundTip: 'Activer ou couper les effets sonores', yes: 'oui', no: 'non',
      speed: 'Vitesse de l’IA', speedTip: 'x1 est la vitesse lente ; x2, x4 ou x8 accélèrent les actions de l’IA pour mieux les voir',
      now: 'lente', auto: 'Pilote', on: 'oui', off: 'non', opts: 'Options', speedRow: 'Vitesse de jeu de l’IA'
    }
  };
  function T() { return TX[LG()] || TX.es; }
  function mk(id, cls, txt) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = cls || 'btn sec sm'; b.textContent = txt || '';
    return b;
  }

  /* ---------- botones de fuera: ⚙ y plegar ---------- */
  var gear = mk('jGear', 'btn sec sm', '⚙');
  var fold = mk('jFold', 'btn sec sm', '');
  gear.setAttribute('aria-haspopup', 'true');
  gear.setAttribute('aria-expanded', 'false');
  var menu = document.createElement('div');
  menu.id = 'jGearMenu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  tools.prepend(gear, fold);
  tools.appendChild(menu);

  /* ---------- contenido propio del menú ---------- */
  var title = document.createElement('div');
  title.className = 'jg-title'; title.id = 'jGearTitle';
  menu.appendChild(title);

  var soundBtn = mk('jGearSound', 'btn sec sm', '');
  soundBtn.addEventListener('click', function () {
    try { if (window.SFX) window.SFX.setMuted(!window.SFX.isMuted()); } catch (e) {}
    paintLabels();
  });
  menu.appendChild(soundBtn);

  /* velocidad de juego de la IA: x1 (ahora), x2, x4, x8 */
  var speedRow = document.createElement('div');
  speedRow.className = 'jg-row jg-speed'; speedRow.id = 'jAiSpeedRow';
  var speedLbl = document.createElement('label');
  speedLbl.id = 'jAiSpeedLbl'; speedLbl.setAttribute('for', 'jAiSpeed');
  var speedSel = document.createElement('select');
  speedSel.id = 'jAiSpeed';
  ['x1', 'x2', 'x4', 'x8'].forEach(function (v) {
    var o = document.createElement('option');
    o.value = v; o.textContent = v;
    speedSel.appendChild(o);
  });
  speedSel.value = ReadSpeed();
  speedSel.addEventListener('change', function () {
    try {
      if (typeof window.__aiSetSpeed === 'function') window.__aiSetSpeed(speedSel.value);
      else localStorage.setItem('herald_ai_speed', speedSel.value);
    } catch (e) {}
  });
  speedRow.appendChild(speedLbl);
  speedRow.appendChild(speedSel);
  menu.appendChild(speedRow);

  var sep1 = document.createElement('div'); sep1.className = 'jg-sep';
  var sep2 = document.createElement('div'); sep2.className = 'jg-sep';
  menu.appendChild(sep1);
  menu.appendChild(sep2);

  function ReadSpeed() {
    var v = 'x1';
    try { v = localStorage.getItem('herald_ai_speed') || 'x1'; } catch (e) {}
    if (/^x[1248]$/.test(v)) return v;
    if (v === 'instant') return 'x4';
    if (v === 'x2') return 'x2';
    if (v === 'x8') return 'x8';
    return 'x1';
  }

  /* ---------- recoger los botones que ya existían ---------- */
  function gather() {
    Array.prototype.slice.call(tools.children).forEach(function (n) {
      if (n === gear || n === fold || n === menu) return;
      n.classList.add('jg-item');
      if (n.parentNode !== menu) menu.appendChild(n);
    });
    ['tfxBtn', 'hpCompactBtn'].forEach(function (id) {
      var n = $(id);
      if (n && n.parentNode !== menu) {
        n.classList.add('jg-item');
        menu.appendChild(n);
      }
    });
    ['jRestart', 'jConcede'].forEach(function (id) {
      var b = $(id);
      if (b && !b.__jgClose) {
        b.__jgClose = true;
        b.addEventListener('click', function () { open(false); });
      }
    });
  }

  function order() {
    var list = [
      title, soundBtn, $('tfxBtn'), $('jFx'), $('hpCompactBtn'), sep1,
      $('jAuto'), speedRow, sep2, $('jRestart'), $('jConcede'), $('jDiffBadge')
    ];
    var prev = null;
    list.forEach(function (n) {
      if (!n) return;
      if (!prev) {
        if (menu.firstElementChild !== n) menu.insertBefore(n, menu.firstElementChild);
      } else if (prev.nextElementSibling !== n) {
        menu.insertBefore(n, prev.nextElementSibling);
      }
      prev = n;
    });
  }

  var arranging = false;
  function arrange() {
    if (arranging) return;
    arranging = true;
    try { gather(); order(); } finally { arranging = false; }
  }

  /* ---------- textos ---------- */
  function syncAuto() {
    var b = $('jAuto');
    if (!b) return;
    var on = false;
    try { on = !!(typeof G !== 'undefined' && G && G.auto); } catch (e) {}
    var s = '';
    try {
      if (typeof t === 'function') s = t('game.autoBtn', { s: on ? t('game.on') : t('game.off') });
    } catch (e) {}
    if (!s || /game\.|autoBtn|\{s\}/.test(s)) {
      var tx = T();
      s = tx.auto + ': ' + (on ? tx.on : tx.off);
    }
    b.textContent = s;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function syncDiff() {
    var b = $('jDiffBadge');
    if (!b) return;
    try {
      if (typeof G !== 'undefined' && G && G.diff && typeof t === 'function') b.textContent = t('dif.' + G.diff);
    } catch (e) {}
  }
  function paintLabels() {
    var tx = T();
    var folded = side.classList.contains('jfold');
    fold.textContent = folded ? tx.show : tx.fold;
    fold.title = fold.textContent;
    fold.setAttribute('aria-expanded', String(!folded));
    gear.title = tx.title;
    gear.setAttribute('aria-label', tx.title);
    title.textContent = tx.title;
    var muted = false;
    try { muted = !!(window.SFX && window.SFX.isMuted && window.SFX.isMuted()); } catch (e) {}
    soundBtn.textContent = tx.sound + ': ' + (muted ? tx.no : tx.yes);
    soundBtn.title = tx.soundTip;
    soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    speedLbl.textContent = tx.speed;
    speedLbl.title = tx.speedTip;
    speedSel.title = tx.speedTip;
    Array.prototype.forEach.call(speedSel.options, function (o) {
      o.textContent = o.value === 'x1' ? 'x1 (' + tx.now + ')' : o.value;
    });
    syncAuto();
    syncDiff();
  }

  /* ---------- abrir / cerrar ---------- */
  /* El menú cuelga del lateral derecho: se coloca fijo y pegado al borde
     derecho del botón ⚙, siempre dentro de la pantalla. */
  function place() {
    if (menu.hidden) return;
    var r = gear.getBoundingClientRect();
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    menu.style.position = 'fixed';
    menu.style.left = 'auto';
    menu.style.right = 'auto';
    menu.style.bottom = 'auto';
    menu.style.top = '0px';
    var mw = Math.min(282, Math.max(180, vw - 16));
    menu.style.width = mw + 'px';
    menu.style.maxHeight = Math.min(Math.round(vh * 0.72), 540) + 'px';
    var left = Math.max(8, Math.min(r.right - mw, vw - mw - 8));
    menu.style.left = Math.round(left) + 'px';
    var mh = menu.offsetHeight || 0;
    var below = vh - r.bottom - 8;
    var above = r.top - 8;
    if (below >= mh || below >= above) {
      var top = Math.max(8, Math.min(r.bottom + 6, vh - 8 - Math.min(mh, vh - 16)));
      menu.style.top = Math.round(top) + 'px';
    } else {
      menu.style.top = 'auto';
      menu.style.bottom = Math.round(Math.max(8, vh - r.top + 6)) + 'px';
    }
  }
  function open(v) {
    menu.hidden = !v;
    gear.setAttribute('aria-expanded', String(!!v));
    if (v) { paintLabels(); place(); }
  }
  window.addEventListener('resize', place);
  document.addEventListener('scroll', place, true);
  gear.addEventListener('click', function (e) {
    e.stopPropagation();
    open(menu.hidden);
  });
  fold.addEventListener('click', function () {
    side.classList.toggle('jfold');
    try { localStorage.setItem('jside_fold', side.classList.contains('jfold') ? '1' : ''); } catch (e) {}
    paintLabels();
  });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && e.target !== gear && !menu.contains(e.target)) open(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) open(false);
    /* A = piloto aunque el botón esté dentro de ⚙ (el atajo original exige que sea visible) */
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key || '').toLowerCase() === 'a' && menu.hidden) {
      var tag = String((e.target && e.target.tagName) || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      if (document.body.classList.contains('playing')) {
        var a = $('jAuto');
        if (a) a.click();
      }
    }
  });
  document.addEventListener('langchange', function () { paintLabels(); arrange(); });
  try { if (localStorage.getItem('jside_fold')) side.classList.add('jfold'); } catch (e) {}

  /* otras capas añaden botones más tarde (efectos, compacto, animaciones) */
  try { new MutationObserver(arrange).observe(tools, { childList: true }); } catch (e) {}
  try {
    new MutationObserver(function (ms) {
      var hit = false;
      ms.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n && n.nodeType === 1 && /^(hpCompactBtn|tfxBtn|jFx)$/.test(n.id || '')) hit = true;
        });
      });
      if (hit) arrange();
    }).observe(document.body, { childList: true });
  } catch (e) {}

  arrange();
  open(false);
  paintLabels();
})();
