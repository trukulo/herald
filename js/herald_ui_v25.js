/* Heraldo v25 · interfaz ordenada
   1) Menú de cuatro apartados: Jugar · Mazos (sobres, sets, generador) · Aprender (formato, manual, guías, por qué, documento) · Imprimir.
      El logo vuelve al inicio y el idioma queda en un rincón.
   2) Portada con acción clara: Jugar grande, Continuar partida (si hay guardado) y tus últimos mazos.
   3) Un solo idioma a la vez: se oculta el selector de idioma de cartas y las cartas siguen a la interfaz.
   No cambia reglas ni motor: mueve los botones existentes para conservar sus manejadores. */
(function () {
  'use strict';
  if (window.__HERALD_UI_V25__) return;
  window.__HERALD_UI_V25__ = true;

  function LG() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return ['es', 'en', 'fr'].indexOf(l) >= 0 ? l : 'es';
  }
  var TX = {
    es: {
      play: 'Jugar', decks: 'Mazos', learn: 'Aprender', print: 'Imprimir', subDecks: 'Sobres y mazos', home: 'Ir al inicio',
      cont: 'Continuar partida', recent: 'Tus últimos mazos', noDecks: 'Todavía no tienes mazos guardados.',
      goDecks: 'Ir a Mazos', view: 'Ver', playDeck: 'Jugar', cards: 'cartas', deckPlayed: 'Jugar con este mazo'
    },
    en: {
      play: 'Play', decks: 'Decks', learn: 'Learn', print: 'Print', subDecks: 'Packs & decks', home: 'Go to home',
      cont: 'Continue game', recent: 'Your latest decks', noDecks: 'You have no saved decks yet.',
      goDecks: 'Go to Decks', view: 'View', playDeck: 'Play', cards: 'cards', deckPlayed: 'Play with this deck'
    },
    fr: {
      play: 'Jouer', decks: 'Decks', learn: 'Apprendre', print: 'Imprimer', subDecks: 'Packs et decks', home: 'Aller à l’accueil',
      cont: 'Continuer la partie', recent: 'Vos derniers decks', noDecks: 'Vous n’avez encore aucun deck enregistré.',
      goDecks: 'Aller aux decks', view: 'Voir', playDeck: 'Jouer', cards: 'cartes', deckPlayed: 'Jouer avec ce deck'
    }
  };
  function T() { return TX[LG()] || TX.es; }
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ===================== 1 · menú de cuatro apartados ===================== */
  var GROUPS = [
    { id: 'jugar', items: ['jugar'] },
    { id: 'mazos', items: ['sobres', 'sets', 'generador'] },
    { id: 'aprender', items: ['formato', 'reglas', 'guias', 'porque', 'documento'] },
    { id: 'imprimir', items: ['imprimir'] }
  ];
  var ITEM_GROUP = {
    jugar: 'jugar', sobres: 'mazos', sets: 'mazos', generador: 'mazos',
    formato: 'aprender', reglas: 'aprender', guias: 'aprender', porque: 'aprender', documento: 'aprender',
    imprimir: 'imprimir'
  };
  var nav = null;

  function groupLabel(id) {
    var t = T();
    return ({ jugar: t.play, mazos: t.decks, aprender: t.learn, imprimir: t.print })[id] || id;
  }
  function closeMenus() {
    if (!nav) return;
    Array.prototype.forEach.call(nav.querySelectorAll('.navgroup.has-menu'), function (g) {
      g.classList.remove('open');
      var top = g.querySelector('.navtop');
      if (top) top.setAttribute('aria-expanded', 'false');
    });
  }
  function placeStray() {
    if (!nav) return;
    var buttons = Array.prototype.slice.call(nav.children).filter(function (n) {
      return n.tagName === 'BUTTON' && n.dataset && n.dataset.go;
    });
    buttons.forEach(function (b) {
      var id = b.dataset.go;
      if (id === 'inicio') { b.remove(); return; }
      var gid = ITEM_GROUP[id] || 'aprender';
      var g = nav.querySelector('.navgroup[data-group="' + gid + '"]');
      if (!g) return;
      var sub = g.querySelector('.navsub');
      if (sub) {
        b.classList.remove('navtop');
        delete b.dataset.navtop;
        sub.appendChild(b);
      } else {
        var old = g.querySelector('.navtop');
        if (old && old !== b) old.remove();
        b.classList.add('navtop');
        b.dataset.navtop = gid;
        g.appendChild(b);
      }
      b.classList.remove('on');
    });
  }
  function labelNav() {
    if (!nav) return;
    Array.prototype.forEach.call(nav.querySelectorAll('.navgroup'), function (g) {
      var top = g.querySelector('.navtop');
      if (top) top.textContent = groupLabel(g.dataset.group);
    });
    var sb = nav.querySelector('[data-go="sobres"]');
    if (sb) sb.textContent = T().subDecks;
    var logo = document.querySelector('a.logo');
    if (logo) { logo.title = T().home; logo.setAttribute('aria-label', T().home); }
  }
  function syncActive() {
    if (!nav) return;
    Array.prototype.forEach.call(nav.querySelectorAll('.navgroup'), function (g) {
      var active = !!g.querySelector('button.on');
      var top = g.querySelector('.navtop');
      if (top && g.classList.contains('has-menu')) top.classList.toggle('on', active);
    });
  }
  function buildNav() {
    nav = $('nav');
    if (!nav) return;
    if (!nav.__v25) {
      nav.__v25 = true;
      GROUPS.forEach(function (def) {
        var g = document.createElement('div');
        g.className = 'navgroup';
        g.dataset.group = def.id;
        if (def.items.length === 1) {
          var it = def.items[0];
          var b = nav.querySelector(':scope > button[data-go="' + it + '"]');
          if (!b) {
            b = document.createElement('button');
            b.type = 'button';
            b.dataset.go = it;
            b.textContent = groupLabel(def.id);
          }
          b.classList.add('navtop');
          b.dataset.navtop = def.id;
          g.appendChild(b);
        } else {
          g.classList.add('has-menu');
          var top = document.createElement('button');
          top.type = 'button';
          top.className = 'navtop';
          top.dataset.navtop = def.id;
          top.setAttribute('aria-haspopup', 'true');
          top.setAttribute('aria-expanded', 'false');
          top.textContent = groupLabel(def.id);
          var sub = document.createElement('div');
          sub.className = 'navsub';
          sub.setAttribute('role', 'menu');
          /* Abrir y cerrar sin dejar el menu pegado:
             - raton: se abre al pasar por encima y se cierra al salir (130 ms de margen
               para cruzar el hueco hasta el submenu; el clic no lo deja fijado);
             - tactil y teclado: un clic abre o cierra. */
          var closeTimer = null;
          function setOpen(on) {
            if (on) {
              closeMenus();
              g.classList.add('open');
              top.setAttribute('aria-expanded', 'true');
            } else {
              g.classList.remove('open');
              top.setAttribute('aria-expanded', 'false');
            }
          }
          top.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var withMouse = e.pointerType === 'mouse' ||
              (e.detail > 0 && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
            if (withMouse) { clearTimeout(closeTimer); setOpen(true); return; }
            setOpen(!g.classList.contains('open'));
          });
          g.addEventListener('pointerenter', function (e) {
            if (e.pointerType !== 'mouse') return;
            clearTimeout(closeTimer);
            setOpen(true);
          });
          g.addEventListener('pointerleave', function (e) {
            if (e.pointerType !== 'mouse') return;
            clearTimeout(closeTimer);
            closeTimer = setTimeout(function () { setOpen(false); }, 130);
          });
          g.addEventListener('focusin', function () {
            setTimeout(function () {
              var a = document.activeElement;
              if (a && g.contains(a) && a.matches && a.matches(':focus-visible')) {
                clearTimeout(closeTimer);
                setOpen(true);
              }
            }, 0);
          });
          g.addEventListener('focusout', function () {
            setTimeout(function () {
              if (!g.contains(document.activeElement)) setOpen(false);
            }, 0);
          });
          g.appendChild(top);
          g.appendChild(sub);
        }
        nav.appendChild(g);
      });
      nav.addEventListener('click', function (e) {
        var sb = e.target.closest && e.target.closest('.navsub button');
        if (sb) {
          setTimeout(function () {
            closeMenus();
            try { sb.blur(); } catch (x) {}
          }, 0);
        }
      });
      try {
        new MutationObserver(function () { placeStray(); syncActive(); }).observe(nav, { childList: true });
      } catch (e) {}
    }
    placeStray();
    labelNav();
    syncActive();
  }

  /* ===================== 2 · portada con acción clara ===================== */
  var homeDecks = [];

  function canResume() {
    try {
      if (window.__undo && typeof window.__undo.hasSaved === 'function') return window.__undo.hasSaved();
      return !!localStorage.getItem('tcg_game_v1');
    } catch (e) { return false; }
  }
  function homeDeckList() {
    try {
      var arr = (typeof state !== 'undefined' && state && Array.isArray(state.packs)) ? state.packs : [];
      arr = arr.filter(function (p) { return p && Array.isArray(p.cards) && p.cards.length; });
      var decks = arr.filter(function (p) {
        var n = p.cards.length + ((p.commander && p.cards.indexOf(p.commander) < 0) ? 1 : 0);
        return !!(p.commander || p.captain || n === 40 || n === 39);
      });
      decks.sort(function (a, b) { return (+b.seq || 0) - (+a.seq || 0); });
      return decks.slice(0, 4);
    } catch (e) { return []; }
  }
  function paintHome() {
    var rec = $('hqRecent');
    if (!rec) return;
    var tx = T();
    var play = $('hqPlay');
    if (play) play.textContent = tx.play;
    var cont = $('hqContinue');
    if (cont) { cont.textContent = tx.cont; cont.hidden = !canResume(); }
    homeDecks = homeDeckList();
    var html = '<h3>' + esc(tx.recent) + '</h3>';
    if (!homeDecks.length) {
      html += '<div class="hq-empty"><span>' + esc(tx.noDecks) + '</span>' +
        '<button type="button" class="btn sec sm" id="hqGoDecks">' + esc(tx.goDecks) + '</button></div>';
    } else {
      html += '<div class="hq-decks">';
      homeDecks.forEach(function (p, i) {
        var nm = '';
        try { nm = (typeof packName === 'function' ? packName(p) : p.name) || p.commander || p.captain || ('#' + (p.seq || '')); } catch (e) { nm = p.name || ''; }
        var cs = [];
        try { cs = (typeof packColors === 'function' ? packColors(p) : (p.identity || [])) || []; } catch (e) { cs = []; }
        if (!Array.isArray(cs)) cs = [];
        var n = p.cards.length + ((p.commander && p.cards.indexOf(p.commander) < 0) ? 1 : 0);
        var dots = cs.slice(0, 3).map(function (c) {
          var ttl = c;
          try { ttl = typeof CNL === 'function' ? CNL(c) : c; } catch (e) {}
          return '<span class="hq-dot ' + esc(c) + '" title="' + esc(ttl) + '"></span>';
        }).join('');
        html += '<div class="hq-deck"><div class="hq-dmeta"><b title="' + esc(nm) + '">' + esc(nm) + '</b>' +
          '<small>' + dots + '<span>' + esc(String(n)) + ' ' + esc(tx.cards) + '</span></small></div>' +
          '<div class="hq-act"><button type="button" class="btn sec sm" data-hq-play="' + i + '" title="' + esc(tx.deckPlayed) + '">' + esc(tx.playDeck) + '</button>' +
          '<button type="button" class="btn ghost sm" data-hq-view="' + i + '">' + esc(tx.view) + '</button></div></div>';
      });
      html += '</div>';
    }
    rec.innerHTML = html;
  }
  function makeHome() {
    var ini = $('inicio');
    if (!ini || ini.__v25home) return;
    ini.__v25home = true;
    var hero = ini.querySelector('.hero');
    var cover = ini.querySelector('.home-cover');
    if (hero && cover && cover.parentNode === ini) ini.insertBefore(hero, cover);
    var row = hero && hero.querySelector('.row');
    if (!row) return;
    var play = row.querySelector('button[data-go="jugar"]');
    if (play) {
      play.id = 'hqPlay';
      play.classList.add('hq-big', 'hq-play');
      play.removeAttribute('data-i18n');
      play.textContent = T().play;
    }
    var cont = document.createElement('button');
    cont.type = 'button';
    cont.id = 'hqContinue';
    cont.className = 'btn sec hq-big hq-cont';
    cont.hidden = true;
    cont.textContent = T().cont;
    if (play && play.parentNode === row) row.insertBefore(cont, play.nextSibling);
    else row.insertBefore(cont, row.firstChild);
    cont.addEventListener('click', function () {
      if (window.__undo && typeof window.__undo.resumeSaved === 'function') window.__undo.resumeSaved();
      else { var b = $('undoCont'); if (b) b.click(); }
    });
    var rec = document.createElement('section');
    rec.id = 'hqRecent';
    rec.setAttribute('aria-live', 'polite');
    if (hero) hero.insertAdjacentElement('afterend', rec);
    else ini.appendChild(rec);
    rec.addEventListener('click', function (e) {
      var goDecks = e.target.closest && e.target.closest('#hqGoDecks');
      if (goDecks) { if (typeof go === 'function') go('sobres'); return; }
      var pb = e.target.closest && e.target.closest('[data-hq-play]');
      if (pb) {
        var p = homeDecks[+pb.dataset.hqPlay];
        if (p) {
          try { window.__capPreferDeck = String(p.id); window.__capDeckPair = null; } catch (x) {}
          if (typeof go === 'function') go('jugar');
          setTimeout(function () { var s = $('jStart'); if (s) s.click(); }, 80);
        }
        return;
      }
      var vb = e.target.closest && e.target.closest('[data-hq-view]');
      if (vb) {
        if (typeof go === 'function') go('sobres');
        try { if (typeof setTab === 'function') setTab('packs'); } catch (x) {}
      }
    });
    paintHome();
  }

  /* ===================== 3 · un solo idioma ===================== */
  function enforceOneLanguage() {
    try { localStorage.setItem('cj2_cardlang', 'auto'); } catch (e) {}
    var sel = $('cardLang');
    if (sel && sel.value !== 'auto') sel.value = 'auto';
    try {
      if (typeof CLANG !== 'undefined' && CLANG !== 'auto' && typeof setCardLang === 'function') setCardLang('auto');
    } catch (e) {}
  }

  /* ===================== arranque ===================== */
  function init() {
    enforceOneLanguage();
    buildNav();
    makeHome();
    if (typeof go === 'function' && !window.__v25GoWrapped) {
      window.__v25GoWrapped = true;
      var baseGo = go;
      go = function (id) {
        var r = baseGo.apply(this, arguments);
        syncActive();
        closeMenus();
        if (id === 'inicio') paintHome();
        return r;
      };
    }
    var logo = document.querySelector('a.logo');
    if (logo) {
      logo.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        closeMenus();
        if (typeof go === 'function') go('inicio');
      });
    }
    document.addEventListener('click', function (e) {
      if (!nav) return;
      if (!(e.target.closest && e.target.closest('#nav .navgroup.has-menu'))) closeMenus();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenus();
    });
    document.addEventListener('langchange', function () {
      labelNav();
      syncActive();
      makeHome();
      paintHome();
    });
    window.addEventListener('load', function () { paintHome(); });
    try {
      var ini = $('inicio');
      if (ini && typeof MutationObserver !== 'undefined') {
        new MutationObserver(function () {
          if (ini.classList.contains('on')) paintHome();
        }).observe(ini, { attributes: true, attributeFilter: ['class'] });
      }
    } catch (e) {}
    syncActive();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.__heraldUIv25 = { paintHome: paintHome, syncNav: syncActive, oneLanguage: enforceOneLanguage, lang: LG };
})();
