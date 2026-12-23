/* ============================================================
   Heraldo · qué se puede jugar
   Dos paneles en «Sets»:
   · «Cartas legales»: elige un set y mira su pool legal monocolor,
     con filtro por color y búsqueda por nombre o tipo.
   · «Qué no es legal»: el baneo de Secret Lairs (SLD) y lo que el
     formato deja fuera (sets que no son expansión principal,
     multicolores, incoloras y tierras no básicas).
   Las cartas salen de `effectcraft/cache` con la caché compartida
   (`HeraldCache`); Scryfall solo se pide si falta el archivo. Sin
   servidor. Si este archivo no se carga, la web sigue igual.
   ============================================================ */
(function () {
  'use strict';

  var isCaptain = (window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain');
  if (!isCaptain) return;

  var VERSION = '20261213b';
  var COLORS = ['W', 'U', 'B', 'R', 'G'];

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  var TX = {
    es: {
      eyebrow: 'Qué se puede jugar', title: 'Cartas legales',
      lede: 'Elige un set y mira las cartas que valen para un sobre: monocolor y sin tierras. Las básicas de cualquier impresión sí valen y se pueden repetir.',
      set: 'Set', all: 'Todos', find: 'Buscar nombre o tipo…',
      loading: 'Cargando {set}…', ready: '{set} · {n} cartas legales',
      errLoad: 'No se pudo cargar el set: {e}', none: 'Ninguna carta con ese filtro.',
      basic: 'Tierras básicas: cualquier tierra básica vale, de cualquier impresión (también las de nieve y Wastes), y se pueden repetir hasta 8 por sobre.',
      langNote: 'Los nombres salen del idioma de las cartas de la cabecera («Cartas: auto/ES/EN/FR»), con el inglés detrás.',
      az: 'A-Z', mana: 'Maná', sortLbl: 'Orden',
      colors: { W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde' },
      rar: { common: 'Común', uncommon: 'Infrecuente', rare: 'Rara', mythic: 'Mítica' },
      banEyebrow: 'Lista de baneos', banTitle: 'Qué no es legal',
      banLede: 'Heraldo tiene un solo set prohibido. El resto de esta lista es lo que el formato no admite como colección o como carta.',
      banItems: [
        { h: 'Secret Lairs (SLD)', t: 'el único set prohibido: no puede usarse como colección.' },
        { h: 'Sets que no son expansión principal', t: 'no sirven como colección.' },
        { h: 'Cartas multicolores', t: 'cada sobre es de un solo color.' },
        { h: 'Cartas incoloras', t: 'fuera, salvo las tierras básicas. Un artefacto o cualquier otra carta de color sí entra, en el paquete de su color.' },
        { h: 'Tierras no básicas', t: 'solo se juegan básicas, de cualquier impresión.' }
      ],
      banSets: 'Ver los {n} sets que no cuentan'
    },
    en: {
      eyebrow: 'What you can play', title: 'Legal cards',
      lede: 'Pick a set and see the cards that fit a pack: single colour and no lands. Basic lands of any printing do count and may be repeated.',
      set: 'Set', all: 'All', find: 'Search name or type…',
      loading: 'Loading {set}…', ready: '{set} · {n} legal cards',
      errLoad: 'Could not load the set: {e}', none: 'No card with that filter.',
      basic: 'Basic lands: any basic land counts, from any printing (snow basics and Wastes included), and you may repeat up to 8 per pack.',
      langNote: 'Names come from the card language in the header (“Cards: auto/ES/EN/FR”), with English after them.',
      az: 'A-Z', mana: 'Mana', sortLbl: 'Order',
      colors: { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' },
      rar: { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', mythic: 'Mythic' },
      banEyebrow: 'Ban list', banTitle: 'What is not legal',
      banLede: 'Herald has one banned set. The rest of this list is what the format does not accept, as a collection or as a card.',
      banItems: [
        { h: 'Secret Lairs (SLD)', t: 'the only banned set: it cannot be used as a collection.' },
        { h: 'Sets that are not premier sets', t: 'they do not work as a collection.' },
        { h: 'Multicolour cards', t: 'each pack is a single colour.' },
        { h: 'Colourless cards', t: 'out, except basic lands. Coloured artifacts and other coloured cards do count, in the pack of their colour.' },
        { h: 'Nonbasic lands', t: 'only basics are played, of any printing.' }
      ],
      banSets: 'Show the {n} sets that do not count'
    },
    fr: {
      eyebrow: 'Ce qui est jouable', title: 'Cartes légales',
      lede: 'Choisissez un set et voyez les cartes qui entrent dans un paquet : une seule couleur et sans terrains. Les terrains de base de toute impression comptent et peuvent se répéter.',
      set: 'Set', all: 'Tous', find: 'Chercher un nom ou un type…',
      loading: 'Chargement de {set}…', ready: '{set} · {n} cartes légales',
      errLoad: 'Impossible de charger le set : {e}', none: 'Aucune carte avec ce filtre.',
      basic: 'Terrains de base : tout terrain de base compte, de n’importe quelle impression (terrains de neige et Wastes compris), jusqu’à 8 par paquet.',
      langNote: 'Les noms viennent de la langue des cartes de l’en-tête (« Cartes : auto/ES/EN/FR »), avec l’anglais derrière.',
      az: 'A-Z', mana: 'Mana', sortLbl: 'Ordre',
      colors: { W: 'Blanc', U: 'Bleu', B: 'Noir', R: 'Rouge', G: 'Vert' },
      rar: { common: 'Commune', uncommon: 'Peu commune', rare: 'Rare', mythic: 'Mythique' },
      banEyebrow: 'Liste des bannissements', banTitle: 'Ce qui n’est pas légal',
      banLede: 'Le Héraut n’a qu’un set interdit. Le reste de cette liste, c’est ce que le format n’accepte pas, comme collection ou comme carte.',
      banItems: [
        { h: 'Secret Lairs (SLD)', t: 'le seul set interdit : il ne peut pas servir de collection.' },
        { h: 'Les sets qui ne sont pas des extensions principales', t: 'ils ne servent pas de collection.' },
        { h: 'Les cartes multicolores', t: 'chaque paquet est d’une seule couleur.' },
        { h: 'Les cartes incolores', t: 'dehors, sauf les terrains de base. Un artefact ou toute autre carte de couleur compte, dans le paquet de sa couleur.' },
        { h: 'Les terrains non-base', t: 'seuls les bases se jouent, de toute impression.' }
      ],
      banSets: 'Voir les {n} sets qui ne comptent pas'
    }
  };

  function T(k, v) {
    var s = (TX[LG] || TX.es)[k] || (TX.es[k] || k);
    if (typeof s !== 'string') return s;
    return s.replace(/\{(\w+)\}/g, function (m, k2) {
      return (v && v[k2] != null) ? String(v[k2]) : m;
    });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- datos de sets ---------- */
  var SETS = (window.__HERALD_SETS && window.__HERALD_SETS.length) ? window.__HERALD_SETS.slice() : [];
  var PREMIER = SETS.filter(function (s) { return s.premier; })
    .sort(function (a, b) { return String(b.released || '').localeCompare(String(a.released || '')); });
  var OTHERS = SETS.filter(function (s) { return !s.premier; });

  var state = { set: '', color: 'ALL', q: '', sort: 'az', pool: null, err: '', loading: false,
    loc: null, locKey: '', locBusy: '' };
  var pools = {};

  /* idioma de las cartas elegido en la cabecera («Cartas: auto/ES/EN/FR») */
  function cardLang() {
    var l = '';
    try { l = (typeof cLang === 'function') ? cLang() : ''; } catch (e) { l = ''; }
    l = String(l || document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    return ['es', 'en', 'fr'].indexOf(l) >= 0 ? l : 'en';
  }

  /* nombres reales del set en ese idioma (Scryfall, `printed_name`); nunca una
     traducción. Si no hay red o el set no tiene esa impresión, queda el inglés. */
  function ensureLoc(L, code) {
    var key = L + '|' + code;
    if (!code) return;
    if (state.locKey === key && state.loc) return;
    if (L === 'en' || typeof window.fetchLocSet !== 'function') {
      state.locKey = key; state.loc = {}; return;
    }
    if (state.locBusy === key) return;
    state.locBusy = key;
    state.locKey = key; state.loc = null;
    window.fetchLocSet(L, code).then(function (map) {
      if (state.locKey !== key) return;
      state.loc = map || {};
      state.locBusy = '';
      paintList();
    }, function () {
      if (state.locKey !== key) return;
      state.loc = {};
      state.locBusy = '';
      paintList();
    });
  }

  /* nombre en el idioma elegido y su inglés (o solo el inglés si coinciden) */
  function labelOf(c, L) {
    var en = String(c.name || '');
    var loc = '';
    if (L !== 'en' && state.loc) {
      var hit = state.loc[en.toLowerCase()];
      if (hit && hit.name && hit.name !== en) loc = hit.name;
    }
    return { en: en, loc: loc, key: loc || en };
  }

  function defaultSet() {
    for (var i = 0; i < PREMIER.length; i++) if (String(PREMIER[i].code).toLowerCase() === 'fdn') return 'fdn';
    return PREMIER.length ? String(PREMIER[0].code).toLowerCase() : 'fdn';
  }

  /* pool legal: del set, sin tierras, con una sola identidad de color */
  function legalPool(pool, code) {
    return (pool || []).filter(function (c) {
      return c && !c.land && String(c.set || '').toLowerCase() === code && (c.ci || []).length === 1;
    }).sort(function (a, b) {
      return ((a.cmc || 0) - (b.cmc || 0)) || String(a.name).localeCompare(String(b.name));
    });
  }

  function loadSet(code) {
    if (!code) return;
    code = String(code).toLowerCase();
    state.set = code;
    if (pools[code]) { state.pool = pools[code]; state.err = ''; state.loading = false; paintList(); return; }
    state.pool = null; state.err = ''; state.loading = true; paintList();
    if (!window.HeraldCache) {
      state.loading = false;
      state.err = T('errLoad', { e: 'HeraldCache' });
      paintList();
      return;
    }
    window.HeraldCache.loadSetCards(code, {
      offline: LG === 'es' ? 'sin conexión con Scryfall. Revisa tu conexión.' : (LG === 'fr' ? 'pas de connexion à Scryfall. Vérifiez la connexion.' : 'no connection to Scryfall. Check your connection.'),
      empty: LG === 'es' ? 'Scryfall no devolvió cartas de ese set.' : (LG === 'fr' ? 'Scryfall n’a renvoyé aucune carte de ce set.' : 'Scryfall returned no cards for that set.'),
      load: LG === 'es' ? 'No se pudo cargar el set.' : (LG === 'fr' ? 'Impossible de charger le set.' : 'Could not load the set.')
    }).then(function (pool) {
      if (state.set !== code) return;
      pools[code] = legalPool(pool, code);
      state.pool = pools[code];
      state.loading = false;
      paintList();
    }, function (e) {
      if (state.set !== code) return;
      state.loading = false;
      state.err = (e && e.message) || String(e);
      paintList();
    });
  }

  /* ---------- pintado ---------- */
  function shown() {
    var q = String(state.q || '').trim().toLowerCase();
    var L = cardLang();
    return (state.pool || []).filter(function (c) {
      var col = (c.ci || [])[0];
      if (state.color !== 'ALL' && col !== state.color) return false;
      if (!q) return true;
      var lab = labelOf(c, L);
      return (lab.key + ' ' + lab.en + ' ' + String(c.type) + ' ' + String(c.en || '')).toLowerCase().indexOf(q) >= 0;
    });
  }

  function rowHtml(c, L) {
    var pt = (c.pow != null && c.tou != null) ? ' <span class="hcpt">' + esc(c.pow) + '/' + esc(c.tou) + '</span>' : '';
    var type = String(c.type || '').split('—')[0].trim();
    var rar = (T('rar') || {})[c.rarity] || c.rarity || '';
    var lab = labelOf(c, L);
    var alt = lab.loc ? ' <span class="hcalt">— ' + esc(lab.en) + '</span>' : '';
    return '<div class="hcrow">' +
      '<div class="hcname">' + esc(lab.key) + alt + pt + '</div>' +
      '<div class="hctype">' + esc(type) + (rar ? ' · ' + esc(rar) : '') + '</div>' +
      '<div class="hcmana">' + esc(c.mana || (c.cmc ? '{' + c.cmc + '}' : '')) + '</div>' +
      '</div>';
  }

  function paintList() {
    var meta = document.getElementById('hcMeta');
    var box = document.getElementById('hcList');
    if (!meta || !box) return;
    var chips = document.querySelectorAll('#hcCols .hcchip');
    for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('on', chips[i].getAttribute('data-c') === state.color);
    var schips = document.querySelectorAll('#hcSort .hcchip');
    for (var j = 0; j < schips.length; j++) schips[j].classList.toggle('on', schips[j].getAttribute('data-s') === state.sort);

    if (state.loading) { meta.textContent = T('loading', { set: state.set.toUpperCase() }); box.innerHTML = ''; return; }
    if (state.err) { meta.textContent = T('errLoad', { e: state.err }); box.innerHTML = ''; return; }
    if (!state.pool) { meta.textContent = ''; box.innerHTML = ''; return; }

    var counts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    state.pool.forEach(function (c) { var col = (c.ci || [])[0]; if (counts[col] != null) counts[col]++; });
    meta.textContent = T('ready', { set: state.set.toUpperCase(), n: state.pool.length }) + ' · ' +
      COLORS.map(function (c) { return c + ' ' + counts[c]; }).join(' · ');

    /* el idioma de las cartas manda en la lista: si cambia, se piden sus nombres */
    var L = cardLang();
    ensureLoc(L, state.set);

    var list = shown();
    if (!list.length) { box.innerHTML = '<p class="mu sm" style="margin:8px 0 0">' + esc(T('none')) + '</p>'; return; }

    var byColor = {}, order = [];
    list.forEach(function (c) {
      var col = (c.ci || [])[0];
      if (!byColor[col]) { byColor[col] = []; order.push(col); }
      byColor[col].push(c);
    });
    order.sort(function (a, b) { return COLORS.indexOf(a) - COLORS.indexOf(b); });
    box.innerHTML = order.map(function (col) {
      var names = (T('colors') || {});
      /* A-Z por el nombre que se enseña (el del idioma elegido) o por coste */
      var rows = byColor[col].slice().sort(function (a, b) {
        if (state.sort === 'cmc') {
          return ((a.cmc || 0) - (b.cmc || 0)) ||
            labelOf(a, L).key.localeCompare(labelOf(b, L).key, L, { sensitivity: 'base' });
        }
        return labelOf(a, L).key.localeCompare(labelOf(b, L).key, L, { sensitivity: 'base' });
      });
      return '<div class="hcgroup">' + esc(names[col] || col) + ' · ' + rows.length + '</div>' +
        rows.map(function (c) { return rowHtml(c, L); }).join('');
    }).join('');
  }

  /* ---------- HTML de los dos paneles ---------- */
  function legalHtml() {
    var opts = PREMIER.map(function (s) {
      return '<option value="' + esc(String(s.code).toLowerCase()) + '">' + esc(String(s.code).toUpperCase() + ' · ' + s.name) + '</option>';
    }).join('');
    return '<span class="eyebrow">' + esc(T('eyebrow')) + '</span>' +
      '<h3>' + esc(T('title')) + '</h3>' +
      '<p class="sm mu" style="margin:4px 0 0">' + esc(T('lede')) + '</p>' +
      '<div class="row tight" style="margin-top:10px;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<label for="hcSet" style="margin:0">' + esc(T('set')) + '</label>' +
        '<select id="hcSet" style="max-width:320px">' + opts + '</select>' +
        '<div class="hcchips" id="hcCols"></div>' +
        '<div class="hcchips" id="hcSort" role="group" aria-label="' + esc(T('sortLbl')) + '"></div>' +
        '<input id="hcFind" type="search" autocomplete="off" placeholder="' + esc(T('find')) + '" style="max-width:220px" aria-label="' + esc(T('find')) + '">' +
      '</div>' +
      '<p class="mu xs" id="hcMeta" style="margin:8px 0 0"></p>' +
      '<p class="mu xs" id="hcLangNote" style="margin:6px 0 0">' + esc(T('langNote')) + '</p>' +
      '<div id="hcList" class="hclist"></div>' +
      '<p class="mu xs" style="margin:8px 0 0">' + esc(T('basic')) + '</p>';
  }

  function banHtml() {
    var names = OTHERS.map(function (s) { return String(s.code).toUpperCase() + ' · ' + s.name; }).join(', ');
    return '<span class="eyebrow">' + esc(T('banEyebrow')) + '</span>' +
      '<h3>' + esc(T('banTitle')) + '</h3>' +
      '<p class="sm mu" style="margin:4px 0 0">' + esc(T('banLede')) + '</p>' +
      '<ul class="hcban">' + ((TX[LG] || TX.es).banItems || TX.es.banItems).map(function (it) {
        return '<li><b>' + esc(it.h) + '</b> — ' + esc(it.t) + '</li>';
      }).join('') + '</ul>' +
      (OTHERS.length ? '<details class="hcmore"><summary>' + esc(T('banSets', { n: OTHERS.length })) + '</summary>' +
        '<p class="mu xs" style="margin:6px 0 0">' + esc(names) + '</p></details>' : '');
  }

  function wire() {
    var sel = document.getElementById('hcSet');
    if (sel) {
      sel.value = state.set || defaultSet();
      sel.addEventListener('change', function () { loadSet(sel.value); });
    }
    var cols = document.getElementById('hcCols');
    if (cols) {
      var html = '<button class="hcchip' + (state.color === 'ALL' ? ' on' : '') + '" type="button" data-c="ALL">' + esc(T('all')) + '</button>';
      html += COLORS.map(function (c) {
        return '<button class="hcchip' + (state.color === c ? ' on' : '') + '" type="button" data-c="' + c + '">' + c + '</button>';
      }).join('');
      cols.innerHTML = html;
      cols.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-c]');
        if (!b) return;
        state.color = b.getAttribute('data-c');
        paintList();
      });
    }
    var sortBox = document.getElementById('hcSort');
    if (sortBox) {
      sortBox.innerHTML = [['az', T('az')], ['cmc', T('mana')]].map(function (p) {
        return '<button class="hcchip' + (state.sort === p[0] ? ' on' : '') + '" type="button" data-s="' + p[0] + '">' + esc(p[1]) + '</button>';
      }).join('');
      sortBox.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-s]');
        if (!b) return;
        state.sort = b.getAttribute('data-s') === 'cmc' ? 'cmc' : 'az';
        paintList();
      });
    }
    var find = document.getElementById('hcFind');
    if (find) {
      find.value = state.q || '';
      find.addEventListener('input', function () { state.q = find.value; paintList(); });
    }
    if (!state.set) state.set = defaultSet();
    loadSet(state.set);
  }

  function insert() {
    var sec = document.getElementById('sets');
    if (!sec) return;
    if (!document.getElementById('hcLegal')) {
      var a = document.createElement('div');
      a.className = 'panel';
      a.id = 'hcLegal';
      a.style.marginTop = '12px';
      a.innerHTML = legalHtml();
      var anchor = document.getElementById('ccStudy') || document.getElementById('ccSets');
      if (anchor && anchor.parentNode === sec) sec.insertBefore(a, anchor.nextSibling);
      else sec.appendChild(a);
    }
    if (!document.getElementById('hcBan')) {
      var b = document.createElement('div');
      b.className = 'panel';
      b.id = 'hcBan';
      b.style.marginTop = '12px';
      b.innerHTML = banHtml();
      var a2 = document.getElementById('hcLegal');
      if (a2 && a2.parentNode === sec) sec.insertBefore(b, a2.nextSibling);
      else sec.appendChild(b);
    }
    wire();
  }

  function rebuild() {
    var a = document.getElementById('hcLegal'), b = document.getElementById('hcBan');
    if (a) a.innerHTML = legalHtml();
    if (b) b.innerHTML = banHtml();
    wire();
  }

  function mount() {
    insert();
    var prev = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prev === 'function' ? prev.apply(this, arguments) : undefined;
      LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
      if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
      setTimeout(rebuild, 0);
      return r;
    };
    var sec = document.getElementById('sets');
    if (sec) {
      new MutationObserver(function () {
        if (!document.getElementById('hcLegal')) insert();
      }).observe(sec, { childList: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  addEventListener('load', mount);

  window.__heraldCards = { version: VERSION, legalPool: legalPool, load: loadSet,
    state: state, sets: PREMIER };
})();
