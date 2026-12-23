/* Herald v23 · rendimiento de la mesa.
   1) Vigila los fotogramas durante la partida y, si van lentos, baja la calidad de los efectos un escalón
      (solo en modo Auto: si el jugador fijó una calidad a mano, se respeta).
   2) Añade a las herramientas de la mesa un botón «Efectos» para elegir la calidad a mano.
   La calidad vive en <html data-hfx="high|mid|low|off"> (la publica board_cinematic_v21.js) y el CSS apaga
   con ella lo ambiental: flotado de cartas, pulsos, brillos. Nada de aquí toca las reglas ni el estado. */
(function () {
  'use strict';
  if (window.__HERALD_PERF_V23__) return;
  window.__HERALD_PERF_V23__ = true;

  var LS = 'herald.fx', ORDER = ['low', 'mid', 'high'];
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  var TX = {
    es: { fx: 'Efectos', auto: 'Auto', high: 'Alto', mid: 'Medio', low: 'Bajo', off: 'Sin efectos',
      tip: 'Calidad de los efectos visuales. Si la partida va lenta, baja la calidad.' },
    en: { fx: 'Effects', auto: 'Auto', high: 'High', mid: 'Medium', low: 'Low', off: 'No effects',
      tip: 'Visual effects quality. If the match runs slowly, lower the quality.' },
    fr: { fx: 'Effets', auto: 'Auto', high: 'Élevé', mid: 'Moyen', low: 'Bas', off: 'Sans effets',
      tip: 'Qualité des effets visuels. Si la partie est lente, baissez la qualité.' }
  };
  function T() { return TX[LG] || TX.es; }

  function mq(q) { return window.matchMedia ? window.matchMedia(q).matches : false; }
  function stored() {
    try { var v = localStorage.getItem(LS); if (v === 'off' || ORDER.indexOf(v) >= 0) return v; } catch (e) { }
    return 'auto';
  }
  function detect() {
    var mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    if (mem <= 2 || cores <= 2) return 'low';
    if (mq('(pointer: coarse)') || mem <= 4 || cores <= 4) return 'mid';
    return 'high';
  }
  function current() { return document.documentElement.getAttribute('data-hfx') || detect(); }
  function setTier(t) {
    if (window.HeraldFX && typeof window.HeraldFX.quality === 'function') window.HeraldFX.quality(t, false);
    else document.documentElement.setAttribute('data-hfx', t);
    paintBtn();
  }

  /* ---------- botón en la mesa ---------- */
  var CYCLE = ['auto', 'high', 'mid', 'low', 'off'];
  function mode() { return stored(); }
  function label() {
    var m = mode(), tx = T();
    return '⚙ ' + tx.fx + ': ' + (m === 'auto' ? tx.auto + ' · ' + (tx[current()] || current()) : tx[m]);
  }
  function paintBtn() {
    var b = document.getElementById('jFx');
    if (b) { b.textContent = label(); b.title = T().tip; }
  }
  function choose(m) {
    try {
      if (m === 'auto') localStorage.removeItem(LS); else localStorage.setItem(LS, m);
    } catch (e) { }
    setTier(m === 'auto' ? detect() : m);
    if (m === 'auto') watch(true);
  }
  function mount() {
    var tools = document.querySelector('#jTable .jtools');
    if (!tools || document.getElementById('jFx')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'jFx'; b.className = 'btn sec sm';
    b.addEventListener('click', function () {
      var i = CYCLE.indexOf(mode());
      choose(CYCLE[(i + 1) % CYCLE.length]);
    });
    var anchor = document.getElementById('jConcede');
    if (anchor && anchor.parentNode === tools) tools.insertBefore(b, anchor.nextSibling); else tools.appendChild(b);
    paintBtn();
  }

  /* ---------- vigilante de fotogramas ---------- */
  var sampling = false, lastCheck = 0;
  function watch(force) {
    if (sampling || mode() !== 'auto' || document.hidden) return;
    if (current() === 'low' || current() === 'off') return;
    if (!force && Date.now() - lastCheck < 12000) return;
    lastCheck = Date.now();
    sampling = true;
    var dts = [], last = 0, n = 0;
    (function tick(t) {
      if (document.hidden) { sampling = false; return; }       /* una pestaña oculta no mide nada fiable */
      if (last) dts.push(t - last);
      last = t;
      if (++n < 46) return requestAnimationFrame(tick);
      sampling = false;
      dts.sort(function (a, b) { return a - b; });
      var med = dts[dts.length >> 1] || 0;
      var i = ORDER.indexOf(current());
      /* mediana por encima de 26 ms = menos de ~38 fps */
      if (med > 26 && i > 0 && mode() === 'auto') {
        setTier(ORDER[i - 1]);
        setTimeout(function () { watch(true); }, 6000);        /* vuelve a medir por si aún no basta */
      }
    })(performance.now());
  }

  /* se mide al empezar la partida y cada cierto rato mientras dura */
  var wasPlaying = false;
  function onBody() {
    var p = document.body.classList.contains('playing');
    if (p && !wasPlaying) {
      mount();
      setTimeout(function () { watch(true); }, 2500);          /* deja pasar la carga de imágenes */
    }
    wasPlaying = p;
  }
  new MutationObserver(onBody).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(function () { if (wasPlaying) watch(false); }, 15000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && wasPlaying) setTimeout(function () { watch(true); }, 1500); });
  document.addEventListener('langchange', function () {
    LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
    paintBtn();
  });
  mount(); onBody();
  window.HeraldPerf = { mode: mode, choose: choose, tier: current };
})();
