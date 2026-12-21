/* Herald · accesibilidad: lo que faltaba para usarlo con teclado y lector de pantalla.
     · enlace «Saltar al contenido» y navegación con nombre y página actual (aria-current)
     · ventanas (overlay, ayuda, descarte, leyendas, tutorial): rol de diálogo, foco dentro con Tab y al cerrar vuelve
       donde estaba
     · campos y botones sin nombre reciben uno (de su placeholder o título)
     · cartas de la mano y del campo: se alcanzan con Tab y se activan con Enter
     · cambios de vida anunciados con una región «polite»
   Solo se cambian atributos: el observador mira nodos añadidos, nunca atributos, así que no hay bucles. */
(function () {
  'use strict';
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  var TX = {
    es: { skip: 'Saltar al contenido', nav: 'Secciones', you: 'Tu vida', ai: 'Vida de la IA', dlg: 'Ventana', card: 'carta' },
    en: { skip: 'Skip to content', nav: 'Sections', you: 'Your life', ai: 'AI life', dlg: 'Dialog', card: 'card' },
    fr: { skip: 'Aller au contenu', nav: 'Sections', you: 'Votre vie', ai: 'Vie de l’IA', dlg: 'Fenêtre', card: 'carte' }
  };
  function T() { return TX[LG]; }
  function $(s) { return document.querySelector(s); }

  /* ---------- enlace para saltar ---------- */
  function skipLink() {
    var main = $('main'); if (!main) return;
    if (!main.id) main.id = 'hp-main';
    main.setAttribute('tabindex', '-1');
    if (document.getElementById('hpSkip')) return;
    var a = document.createElement('a');
    a.id = 'hpSkip'; a.className = 'hp-skip'; a.href = '#' + main.id; a.textContent = T().skip;
    a.addEventListener('click', function (e) { e.preventDefault(); main.focus(); try { main.scrollIntoView(); } catch (x) {} });
    document.body.insertBefore(a, document.body.firstChild);
  }

  /* ---------- navegación ---------- */
  function nav() {
    var n = $('nav'); if (!n) return;
    if (!n.getAttribute('aria-label')) n.setAttribute('aria-label', T().nav);
    Array.prototype.forEach.call(n.querySelectorAll('button,a'), function (b) {
      if (b.classList.contains('on')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  /* ---------- ventanas ---------- */
  var DLG = '.overlay.on, #hpHelp.on, #hpDisc, #hpLegend, #hpTutCard';
  function dialogs() {
    Array.prototype.forEach.call(document.querySelectorAll('.overlay'), function (o) {
      var d = o.querySelector('.dialog') || o;
      if (!d.getAttribute('role')) d.setAttribute('role', 'dialog');
      d.setAttribute('aria-modal', 'true');
      if (!d.getAttribute('aria-label') && !d.getAttribute('aria-labelledby')) {
        var h = d.querySelector('h1,h2,h3');
        d.setAttribute('aria-label', (h && h.textContent.trim()) || T().dlg);
      }
    });
  }
  function topDialog() { var l = document.querySelectorAll(DLG); return l.length ? l[l.length - 1] : null; }
  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'), function (e) {
      return !e.disabled && !e.hidden && (e.offsetParent !== null || e === document.activeElement || e.getClientRects().length);
    });
  }
  var openDlg = null, returnTo = null;
  function manageFocus() {
    var d = topDialog();
    if (d && d !== openDlg) {
      if (!openDlg) returnTo = document.activeElement;
      openDlg = d;
      if (!d.contains(document.activeElement) && d.id !== 'hpTutCard') {
        var f = focusables(d)[0]; if (f) f.focus();
      }
    } else if (!d && openDlg) {
      openDlg = null;
      if (returnTo && returnTo.focus && document.contains(returnTo)) { try { returnTo.focus(); } catch (e) {} }
      returnTo = null;
    }
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var d = topDialog(); if (!d) return;
    var f = focusables(d); if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (!d.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, true);

  /* ---------- nombres para campos y botones ---------- */
  function labels() {
    Array.prototype.forEach.call(document.querySelectorAll('input:not([type=hidden]):not([aria-label]),select:not([aria-label]),textarea:not([aria-label])'), function (i) {
      if (i.title || i.getAttribute('aria-labelledby') || i.closest('label') || (i.id && document.querySelector('label[for="' + i.id + '"]'))) return;
      var n = i.getAttribute('placeholder') || i.getAttribute('data-label') || '';
      if (!n) { var prev = i.previousElementSibling; n = prev && /^(LABEL|SPAN|DIV|P|H\d)$/.test(prev.tagName) ? prev.textContent : ''; }
      n = String(n).replace(/\s+/g, ' ').trim().slice(0, 80);
      if (n) i.setAttribute('aria-label', n);
    });
    Array.prototype.forEach.call(document.querySelectorAll('button:not([aria-label])'), function (b) {
      if ((b.textContent || '').trim() || b.title) return;
      var im = b.querySelector('img[alt]'); if (im && im.alt) return;
      if (b.id === 'jNext') return;     /* su texto lo pone el juego según la fase */
      if (b.dataset.c) b.setAttribute('aria-label', b.dataset.c);
    });
  }

  /* ---------- cartas operables con teclado ---------- */
  function cards() {
    Array.prototype.forEach.call(document.querySelectorAll('.hcard:not([tabindex]),.bcard:not([tabindex])'), function (c) {
      c.setAttribute('tabindex', '0'); c.setAttribute('role', 'button');
      var n = c.getAttribute('title') || c.getAttribute('data-nm') || T().card;
      if (!c.getAttribute('aria-label')) c.setAttribute('aria-label', n);
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var t = e.target;
    if (t && t.matches && t.matches('.hcard,.bcard') && t.getAttribute('role') === 'button') { e.preventDefault(); t.click(); }
  });

  /* ---------- avisos ---------- */
  function toasts() {
    Array.prototype.forEach.call(document.querySelectorAll('.toast:not([role])'), function (t) { t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); });
  }
  var live = null;
  function liveRegion() {
    if (live) return live;
    live = document.createElement('div'); live.id = 'hpLive'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true');
    live.className = 'hp-sr'; document.body.appendChild(live); return live;
  }
  function watchLife() {
    [['jLifeYou', 'you'], ['jLifeAi', 'ai']].forEach(function (p) {
      var el = document.getElementById(p[0]); if (!el || el.dataset.hpA11y) return;
      el.dataset.hpA11y = '1';
      var timer = null, last = el.getAttribute('data-shown');
      new MutationObserver(function () {
        var v = el.getAttribute('data-shown'); if (v === last) return; last = v;
        clearTimeout(timer);
        timer = setTimeout(function () { liveRegion().textContent = T()[p[1]] + ': ' + v; }, 700);
      }).observe(el, { attributes: true, attributeFilter: ['data-shown'] });
    });
  }

  var pending = false, lastSweep = 0;
  function sweep() {
    pending = false; lastSweep = Date.now();
    skipLink(); nav(); dialogs(); labels(); cards(); toasts(); watchLife(); manageFocus();
  }
  /* v23 (rendimiento): durante una partida las animaciones añaden y quitan nodos y clases sin parar; el
     barrido (varios querySelectorAll sobre toda la página) iba en cada frame. Ahora se ignoran los
     cambios de las capas de efectos y, jugando, se espacia a un barrido cada 350 ms como mucho. */
  function noisy(r) {
    var t = r.target;
    if (!t || t.nodeType !== 1) return false;
    if (t.id === 'heraldCineFX' || (t.closest && t.closest('#heraldCineFX'))) return true;
    /* cambios de clase de una carta (inclinación, hover, girada, entrada…): no afectan a nada de lo que barre esto */
    if (r.type === 'attributes' && t.classList && (t.classList.contains('bcard') || t.classList.contains('hcard'))) return true;
    return false;
  }
  function schedule(recs) {
    if (pending) return;
    if (recs && recs.length && recs.every(noisy)) return;
    pending = true;
    var wait = (document.body.classList.contains('playing')) ? Math.max(16, 350 - (Date.now() - lastSweep)) : 16;
    setTimeout(function () { (window.requestAnimationFrame || setTimeout)(sweep, 0); }, wait);
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  /* cambios de clase (pestaña activa, ventana abierta) no añaden nodos: se vigilan aparte y solo esos atributos */
  new MutationObserver(schedule).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
  sweep();
  window.__heraldA11y = { sweep: sweep };
})();
