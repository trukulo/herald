/* ============================================================
   Heraldo · editor de colecciones

   Cinco sobres (uno por color) de 20 cartas cada uno, todos del
   mismo set. Lee y escribe la misma base que el generador y que
   «Preparar partida»: indexedDB `captain_tcg_db` › kv › collections.

   En el resto de formatos no se carga: nada de esto existe.
   ============================================================ */
(function () {
  'use strict';
  /* el paquete Herald/ va sin ?format= pero se declara con __CAPTAIN_ONLY */
  var isCaptain = (window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain');
  if (!isCaptain) return;

  var COLORS = ['W', 'U', 'B', 'R', 'G'];
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  var PER = 20, IDB_NAME = (window.__CAPTAIN_ONLY === true) ? 'herald_tcg_db' : 'captain_tcg_db', IDB_STORE = 'kv';

  var TX = {
    es: {
      tab: 'Editor de colecciones', eyebrow: 'Cinco sobres, un set', title: 'Colecciones',
      pick: 'Cargar colección', newC: 'Nueva', none: 'Nueva colección…', newTitle: 'Nueva colección', del: 'Eliminar',
      name: 'Nombre', set: 'Set', load: 'Cargar set',
      add: 'Añadir carta del set…', fill: 'Rellenar con básicas', basic: '+ básica',
      save: 'Guardar colección', helpT: 'Cómo es una colección',
      helpP: 'Cinco sobres, uno por color, 20 cartas cada uno: 100 en total. Las cartas de cada sobre salen del mismo set; las básicas no cuentan como del set.',
      m1: 'Colores', m2: 'Cartas por color', m3: 'Set', helpP2: 'Lo que guardes aquí es lo que lee «Preparar partida».',
      loading: 'Cargando {set}…', poolOk: '{set} · {n} cartas legales ({by})',
      errLoad: 'Pulsa «Cargar set» para traer las cartas del set.',
      errNotInSet: '«{n}» no está en {set} como carta monocolor legal.',
      errFull: 'Ese sobre ya tiene 20 cartas.',
      errDup: '«{n}» ya está en ese sobre.', errSet: 'Código de set no válido (2-8 letras o números).',
      errCount: 'Para guardar hacen falta 20 cartas por color: {list}.',
      saved: 'Guardada «{name}». Ya sale en «Preparar partida».',
      needName: 'Ponle un nombre a la colección.',
      confirmDel: '¿Borrar «{name}»? No se puede deshacer.',
      deleted: 'Colección borrada.', full: 'Sobre de {c} completo (20/20).',
      empty: 'Este sobre está vacío: añade cartas del set o rellena con básicas.',
      hint: '{n}/100 cartas',
      filterPlaceholder: 'Filtrar lista…',
      typeAll: 'Tipo: todos', typeCreature: 'Criatura', typeInstant: 'Instantáneo', typeSorcery: 'Conjuro',
      typeEnchantment: 'Encantamiento', typeArtifact: 'Artefacto', typeLand: 'Tierra', typePlaneswalker: 'Planeswalker',
      mvAll: 'VMC: todos', mv7plus: '7+',
      ciAll: 'Color: todos', ciMulti: 'Multicolor', ciColorless: 'Incoloro',
      moveTitle: 'Cambiar de color',
      savedTitle: 'Colecciones guardadas', noSaved: 'Sin colecciones guardadas todavía.',
      langLabel: 'Idioma',
      notEnoughRoom: 'No hay hueco suficiente en {c}', alreadyIn: '«{n}» ya está en {c}',
      availTitle: 'Cartas disponibles (no metidas aún)', analysisTitle: 'Análisis del sobre',
      addOne: '+1', removeOne: '−1', removeAll: '✕'
    },
    en: {
      tab: 'Collection editor', eyebrow: 'Five packs, one set', title: 'Collections',
      pick: 'Load collection', newC: 'New', none: 'New collection…', newTitle: 'New collection', del: 'Delete',
      name: 'Name', set: 'Set', load: 'Load set',
      add: 'Add a card from the set…', fill: 'Fill with basics', basic: '+ basic',
      save: 'Save collection', helpT: 'What a collection is',
      helpP: 'Five packs, one per colour, 20 cards each: 100 total. Every pack draws from the same set; basics do not count as set cards.',
      m1: 'Colours', m2: 'Cards per colour', m3: 'Set', helpP2: 'What you save here is what “Prepare a game” reads.',
      loading: 'Loading {set}…', poolOk: '{set} · {n} legal cards ({by})',
      errLoad: 'Hit “Load set” to fetch the set’s cards.',
      errNotInSet: '“{n}” is not a legal single-colour card in {set}.',
      errFull: 'That pack already has 20 cards.',
      errDup: '“{n}” is already in that pack.', errSet: 'Invalid set code (2-8 letters or digits).',
      errCount: 'Saving needs 20 cards per colour: {list}.',
      saved: 'Saved “{name}”. “Prepare a game” can see it now.',
      needName: 'Give the collection a name.',
      confirmDel: 'Delete “{name}”? This cannot be undone.',
      deleted: 'Collection deleted.', full: '{c} pack is full (20/20).',
      empty: 'This pack is empty: add cards from the set or fill with basics.',
      hint: '{n}/100 cards',
      filterPlaceholder: 'Filter list…',
      typeAll: 'Type: all', typeCreature: 'Creature', typeInstant: 'Instant', typeSorcery: 'Sorcery',
      typeEnchantment: 'Enchantment', typeArtifact: 'Artifact', typeLand: 'Land', typePlaneswalker: 'Planeswalker',
      mvAll: 'MV: all', mv7plus: '7+',
      ciAll: 'Color: all', ciMulti: 'Multicolor', ciColorless: 'Colorless',
      moveTitle: 'Change color',
      savedTitle: 'Saved collections', noSaved: 'No saved collections yet.',
      langLabel: 'Language',
      notEnoughRoom: 'Not enough room in {c}', alreadyIn: '“{n}” is already in {c}',
      availTitle: 'Available cards (not added yet)', analysisTitle: 'Pack analysis',
      addOne: '+1', removeOne: '−1', removeAll: '✕'
    },
    fr: {
      filterPlaceholder: 'Filtrer la liste…',
      typeAll: 'Type : tous', typeCreature: 'Créature', typeInstant: 'Éphémère', typeSorcery: 'Rituel',
      typeEnchantment: 'Enchantement', typeArtifact: 'Artefact', typeLand: 'Terrain', typePlaneswalker: 'Planeswalker',
      mvAll: 'VMC : tous', mv7plus: '7+',
      ciAll: 'Couleur : tous', ciMulti: 'Multicolore', ciColorless: 'Incolore',
      moveTitle: 'Changer de couleur',
      savedTitle: 'Collections sauvegardées', noSaved: 'Aucune collection sauvegardée.',
      langLabel: 'Langue',
      notEnoughRoom: 'Pas assez de place dans {c}', alreadyIn: '«{n}» est déjà dans {c}',
      availTitle: 'Cartes disponibles (pas encore ajoutées)', analysisTitle: 'Analyse du booster',
      addOne: '+1', removeOne: '−1', removeAll: '✕'
    }
  };
  var lang = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
  function t(k, v) {
    var s = (TX[lang] && TX[lang][k]) || (TX.en && TX.en[k]) || TX.es[k] || k;
    return v ? s.replace(/\{(\w+)\}/g, function (m, n) { return v[n] == null ? m : v[n]; }) : s;
  }
  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function colorName(c) {
    try { if (typeof window.t === 'function') return window.t('color.' + c); } catch (e) {}
    return ({ W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde' })[c] || c;
  }
  function mana(s) {
    return (typeof manaHtml === 'function') ? manaHtml(s || '') : esc(s || '');
  }

  /* ---------- IndexedDB ---------- */
  var _db = null;
  function idbOpen() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (res, rej) {
      var req;
      try { req = indexedDB.open(IDB_NAME, 1); } catch (e) { return rej(e); }
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = function (e) { _db = e.target.result; res(_db); };
      req.onerror = function (e) { rej(e.target.error || e); };
    });
  }
  function idbGet(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var r = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
    });
  }
  function idbSet(key, value) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var r = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
        r.onsuccess = function () { res(); };
        r.onerror = function () { rej(r.error); };
      });
    });
  }

  /* ---------- estado ---------- */
  var S = {
    list: [],        /* colecciones guardadas */
    idx: -1,         /* índice de la que se edita (-1 = nueva) */
    name: '', set: '', lang: 'es', filter: '', typeFilter: '', mvFilter: '', ciFilter: '',
    packs: { W: [], U: [], B: [], R: [], G: [] },   /* cada carta: {name,img,sm} */
    color: 'W',
    pool: [], poolSet: '', poolCache: {}
  };

  function cardOfRaw(c) {
    if (!c) return null;
    if (typeof c === 'string') return { name: c, img: '', sm: '' };
    return { name: String(c.name || c.printed_name || ''), img: c.img || '', sm: c.sm || '' };
  }
  function normCollection(c) {
    var packs = { W: [], U: [], B: [], R: [], G: [] };
    COLORS.forEach(function (col) {
      var raw = (c && c.packs && c.packs[col]) || [];
      packs[col] = (Array.isArray(raw) ? raw : []).map(cardOfRaw).filter(function (x) { return x && x.name; });
    });
    return { name: String((c && c.name) || ''), set: String((c && c.set) || '').toLowerCase(),
      lang: String((c && c.lang) || 'es'), packs: packs };
  }
  function readAll() {
    return idbGet('collections').then(function (arr) {
      S.list = (Array.isArray(arr) ? arr : []).map(normCollection);
      return S.list;
    }).catch(function () { S.list = []; return S.list; });
  }

  /* ---------- coste de maná ----------
     La colección se guarda tal como la lee «Preparar partida» ({name,img,sm}), así que el
     coste no viaja en el dato: se resuelve al pintar desde el pool del set o desde la caché
     de cartas del tablero, y lo aprendido queda en una caché aparte de este editor
     (`heraldo:cc_mana`) para que las filas lo sigan mostrando tras recargar. */
  var MANA_KEY = (window.__CAPTAIN_ONLY === true) ? 'herald:cc_mana' : 'heraldo:cc_mana';
  var MANA = (function () {
    try { var o = JSON.parse(localStorage.getItem(MANA_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
  })();
  var _manaT = null;
  function rememberMana(name, m) {
    var k = String(name || '').toLowerCase();
    if (!k || !m || MANA[k] === m) return;
    MANA[k] = m;
    clearTimeout(_manaT);
    _manaT = setTimeout(function () { try { localStorage.setItem(MANA_KEY, JSON.stringify(MANA)); } catch (e) {} }, 400);
  }
  function poolNamed(name) {
    var low = String(name || '').trim().toLowerCase();
    for (var i = 0; i < S.pool.length; i++) if (String(S.pool[i].name).toLowerCase() === low) return S.pool[i];
    return null;
  }
  function manaOf(c) {
    if (c.mana) return c.mana;
    var k = String(c.name || '').toLowerCase();
    var m = MANA[k];
    if (!m) {
      var p = poolNamed(c.name);
      if (p && p.mana) m = p.mana;
      else if (typeof cardOf === 'function') { var cc = cardOf(c.name); if (cc && cc.mana) m = cc.mana; }
      if (m) rememberMana(c.name, m);
    }
    return m || '';
  }
  function hydrateMana() {
    COLORS.forEach(function (col) { S.packs[col].forEach(function (x) { manaOf(x); }); });
  }

  /* ---------- pool del set ---------- */
  function loadPool() {
    var code = String(S.set || '').trim().toLowerCase();
    if (!/^[a-z0-9]{2,8}$/.test(code)) { say(t('errSet'), true); return Promise.resolve(null); }
    if (S.poolCache[code]) { S.pool = S.poolCache[code]; S.poolSet = code; afterPool(); return Promise.resolve(S.pool); }
    if (typeof searchCards !== 'function') { say(t('errLoad'), true); return Promise.resolve(null); }
    say(t('loading', { set: code.toUpperCase() }), false);
    return searchCards('game:paper set:' + code, 3).then(function (list) {
      var out = (list || []).filter(function (c) {
        if (!c || !c.name || c.land) return false;
        if ((c.ci || []).length !== 1) return false;          /* monocolor, como el generador */
        if (/\bsaga\b/i.test(String(c.type || ''))) return false;
        if (/planeswalker/i.test(String(c.type || ''))) return false;   /* sin planeswalkers en Heraldo */
        return true;
      });
      if (!out.length) { say(t('errNotInSet', { n: code, set: code.toUpperCase() }), true); return null; }
      S.pool = out; S.poolSet = code; S.poolCache[code] = out;
      afterPool();
      return out;
    }).catch(function (e) {
      say('No se pudo cargar el set: ' + ((e && e.message) || e), true);
      return null;
    });
  }
  function afterPool() {
    var by = COLORS.map(function (c) {
      return colorName(c) + ' ' + S.pool.filter(function (x) { return (x.ci || [])[0] === c; }).length;
    }).join(' · ');
    say(t('poolOk', { set: S.poolSet.toUpperCase(), n: S.pool.length, by: by }), false);
    hydrateMana();
    renderList(); renderAvail(); renderAnalysis();
  }
  function findPool(name, color) {
    var low = String(name || '').trim().toLowerCase();
    if (!low) return null;
    var hits = S.pool.filter(function (c) { return String(c.name).toLowerCase() === low; });
    if (!hits.length) {
      hits = S.pool.filter(function (c) { return String(c.name).toLowerCase().indexOf(low) === 0; });
      if (hits.length !== 1) return null;
    }
    var c = hits[0];
    return ((c.ci || [])[0] === color) ? c : null;
  }

  /* ---------- mensajes ---------- */
  function say(msg, bad) {
    var s = el('ccStatus');
    if (!s) return;
    s.textContent = msg || '';
    s.style.color = bad ? '#e0563f' : '';
  }

  /* ---------- pintura ---------- */
  function renderPick() {
    var sel = el('ccPick');
    if (!sel) return;
    sel.innerHTML = '<option value="">' + esc(t('none')) + '</option>' + S.list.map(function (c, i) {
      return '<option value="' + i + '">' + esc(c.name || '—') +
        (c.set ? ' · ' + esc(c.set.toUpperCase()) : '') + '</option>';
    }).join('');
    sel.value = S.idx >= 0 ? String(S.idx) : '';
  }
  function totalOf() {
    return COLORS.reduce(function (s, c) { return s + S.packs[c].length; }, 0);
  }
  function renderHead() {
    el('ccName').value = S.name;
    el('ccSet').value = S.set;
    var _ss = el('ccSetShow'); if (_ss) _ss.textContent = S.set ? String(S.set).toUpperCase() : '—';
    if (el('ccLang')) el('ccLang').value = S.lang || 'es';
    el('ccTitle').textContent = S.name || t('newTitle');
    el('ccCount').textContent = totalOf() + '/100';
    el('ccHint').textContent = t('hint', { n: totalOf() });
  }
  function renderColors() {
    el('ccColors').innerHTML = COLORS.map(function (c) {
      var on = c === S.color;
      return '<button type="button" class="btn' + (on ? '' : ' sec') + ' sm" data-c="' + c + '">' +
        esc(colorName(c)) + ' · ' + S.packs[c].length + '/' + PER + '</button>';
    }).join(' ');
  }
  function renderList() {
    var wrap = el('ccCards');
    if (!wrap) return;
    var all = S.packs[S.color] || [];
    var filt = String(S.filter || '').toLowerCase().trim();
    var typeF = String(S.typeFilter || '').toLowerCase();
    var mvF = String(S.mvFilter || '');
    var ciF = String(S.ciFilter || '').toUpperCase();
    function cardType(c) { return String((c && c.type) || '').toLowerCase(); }
    function cardMv(c) {
      if (c && typeof c.cmc === 'number') return c.cmc;
      var m = String((c && c.mana) || '');
      /* suma aproximada de dígitos y símbolos de color */
      var n = 0;
      (m.match(/\{[^}]*\}/g) || []).forEach(function (t) { var d = t.replace(/[{}]/g, ''); if (/^\d+$/.test(d)) n += +d; else if (d) n += 1; });
      return n;
    }
    function cardCi(c) { return (c && Array.isArray(c.ci)) ? c.ci.slice() : []; }
    function matchesFilters(c) {
      if (filt && String(c && c.name || '').toLowerCase().indexOf(filt) < 0) return false;
      if (typeF) {
        var t = cardType(c);
        if (typeF === 'land') { if (!(c && c.land) && t.indexOf('land') < 0) return false; }
        else if (t.indexOf(typeF) < 0) return false;
      }
      if (mvF) {
        var mv = cardMv(c);
        if (mvF === '7') { if (mv < 7) return false; }
        else if (mv !== +mvF) return false;
      }
      if (ciF) {
        var ci = cardCi(c);
        if (ciF === 'M') { if (ci.length < 2) return false; }
        else if (ciF === 'C') { if (ci.length) return false; }
        else if (ci.indexOf(ciF) < 0 || ci.length !== 1) return false;
      }
      return true;
    }
    /* agrupa duplicados (p. ej. básicas rellenadas) en una sola fila con contador */
    var groups = [];
    all.forEach(function (c) {
      if (!matchesFilters(c)) return;
      var key = String(c && c.name || '').toLowerCase();
      var g = groups.find(function (x) { return x.key === key; });
      if (g) { g.count++; }
      else { groups.push({ key: key, name: (c && c.name) || '', count: 1, card: c }); }
    });
    el('ccAc').innerHTML = S.pool.filter(function (c) { return (c.ci || [])[0] === S.color; })
      .slice(0, 900).map(function (c) { return '<option value="' + esc(c.name) + '"></option>'; }).join('');
    if (!groups.length) {
      wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('empty')) + '</p>';
      return;
    }
    wrap.innerHTML = groups.map(function (g) {
      var c = g.card;
      var img = (c && (c.sm || c.img)) || '';
      return '<div class="cline" data-card="' + esc(g.name) + '" data-nm="' + esc(g.name) + '" style="display:flex;align-items:center;gap:6px">' +
        (img ? '<img src="' + esc(img) + '" alt="" style="width:26px;height:37px;object-fit:cover;border-radius:3px;flex:0 0 auto">' : '') +
        '<span class="q">' + g.count + '×</span>' +
        '<span class="n" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(g.name) + '</span>' +
        '<span class="m">' + mana(manaOf(c)) + '</span>' +
        '<button class="sw" type="button" data-dec="' + esc(g.name) + '" title="' + esc(t('removeOne')) + '">' + esc(t('removeOne')) + '</button>' +
        '<button class="sw" type="button" data-inc="' + esc(g.name) + '" title="' + esc(t('addOne')) + '">' + esc(t('addOne')) + '</button>' +
        '<select class="ccMove" data-move="' + esc(g.name) + '" title="' + esc(t('moveTitle')) + '" style="width:52px;font-size:11px">' +
          COLORS.map(function (cc) { return '<option value="' + cc + '"' + (cc === S.color ? ' selected' : '') + '>' + cc + '</option>'; }).join('') +
        '</select>' +
        '<button class="sw" type="button" data-rmname="' + esc(g.name) + '" title="' + esc(t('del')) + '">' + esc(t('removeAll')) + '</button></div>';
    }).join('');
  }
  function countInPack(name) {
    var low = String(name || '').toLowerCase();
    return (S.packs[S.color] || []).filter(function (x) { return String(x && x.name || '').toLowerCase() === low; }).length;
  }
  function renderAvail() {
    var wrap = el('ccAvail');
    if (!wrap) return;
    if (!S.poolSet) { wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('errLoad')) + '</p>'; return; }
    var poolCards = S.pool.filter(function (c) { return (c.ci || [])[0] === S.color; });
    /* solo las que no están ya en el sobre (no básicas) */
    var avail = poolCards.filter(function (c) { return countInPack(c.name) === 0; });
    var filt = String(S.filter || '').toLowerCase().trim();
    var typeF = String(S.typeFilter || '').toLowerCase();
    var mvF = String(S.mvFilter || '');
    var ciF = String(S.ciFilter || '').toUpperCase();
    function cardType(c) { return String((c && c.type) || '').toLowerCase(); }
    function cardMv(c) {
      if (c && typeof c.cmc === 'number') return c.cmc;
      var m = String((c && c.mana) || '');
      var n = 0;
      (m.match(/\{[^}]*\}/g) || []).forEach(function (t) { var d = t.replace(/[{}]/g, ''); if (/^\d+$/.test(d)) n += +d; else if (d) n += 1; });
      return n;
    }
    function matchesFilters(c) {
      if (filt && String(c && c.name || '').toLowerCase().indexOf(filt) < 0) return false;
      if (typeF) {
        var t = cardType(c);
        if (typeF === 'land') { if (!(c && c.land) && t.indexOf('land') < 0) return false; }
        else if (t.indexOf(typeF) < 0) return false;
      }
      if (mvF) {
        var mv = cardMv(c);
        if (mvF === '7') { if (mv < 7) return false; }
        else if (mv !== +mvF) return false;
      }
      if (ciF) {
        var ci = (c && Array.isArray(c.ci)) ? c.ci.slice() : [];
        if (ciF === 'M') { if (ci.length < 2) return false; }
        else if (ciF === 'C') { if (ci.length) return false; }
        else if (ci.indexOf(ciF) < 0 || ci.length !== 1) return false;
      }
      return true;
    }
    avail = avail.filter(matchesFilters);
    if (!avail.length) { wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('empty')) + '</p>'; return; }
    wrap.innerHTML = avail.slice(0, 200).map(function (c) {
      var img = (c && (c.sm || c.img)) || '';
      return '<div class="cline" data-avail="' + esc(c.name) + '" style="display:flex;align-items:center;gap:6px;cursor:pointer">' +
        (img ? '<img src="' + esc(img) + '" alt="" style="width:26px;height:37px;object-fit:cover;border-radius:3px;flex:0 0 auto">' : '') +
        '<span class="n" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c.name) + '</span>' +
        '<span class="m">' + mana(manaOf({ name: c.name, mana: c.mana })) + '</span>' +
        '<button class="btn sec sm" type="button" data-addavail="' + esc(c.name) + '">+</button></div>';
    }).join('');
  }
  function renderAnalysis() {
    var wrap = el('ccAnalysis');
    if (!wrap) return;
    var list = S.packs[S.color] || [];
    /* curva de maná */
    var curve = [0,0,0,0,0,0,0,0];
    var types = {};
    list.forEach(function (c) {
      var m = manaOf(c);
      var n = 0;
      (String(m).match(/\{[^}]*\}/g) || []).forEach(function (t) { var d = t.replace(/[{}]/g, ''); if (/^\d+$/.test(d)) n += +d; else if (d) n += 1; });
      if (n > 7) n = 7;
      curve[n]++;
      var tp = (function () { /* tipo desde pool si está */ var p = poolNamed(c.name); return p ? String(p.type || '') : ''; })();
      var key = tp ? tp.split('—')[0].trim() : 'Otro';
      types[key] = (types[key] || 0) + 1;
    });
    var max = Math.max.apply(null, curve.concat([1]));
    var bars = curve.map(function (v, i) {
      var h = Math.round((v / max) * 48);
      return '<div style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
        '<div style="width:18px;height:' + h + 'px;background:var(--au,#c9a227);border-radius:2px 2px 0 0"></div>' +
        '<span class="mu xs">' + (i === 7 ? '7+' : i) + '</span>' +
        '<span class="mu xs">' + v + '</span></div>';
    }).join('');
    var typeRows = Object.keys(types).map(function (k) { return '<span class="badge sm">' + esc(k) + ' ' + types[k] + '</span>'; }).join(' ');
    wrap.innerHTML =
      '<div class="panel flat" style="margin-top:4px"><h3 style="margin:0 0 6px">' + esc(t('analysisTitle')) + '</h3>' +
      '<div class="mu xs" style="margin-bottom:6px">' + list.length + '/' + PER + ' cartas</div>' +
      '<div style="display:flex;align-items:flex-end;gap:4px;height:60px;margin-bottom:4px">' + bars + '</div>' +
      '<div class="row tight" style="flex-wrap:wrap;gap:4px">' + typeRows + '</div></div>';
  }
  function renderSaved() {
    var wrap = el('ccSaved');
    if (!wrap) return;
    var arr = S.list || [];
    if (!arr.length) { wrap.innerHTML = '<p class="mu sm">' + esc(t('noSaved')) + '</p>'; return; }
    wrap.innerHTML = arr.map(function (col, i) {
      var packs = col.packs || {};
      var total = Object.keys(packs).reduce(function (s, k) { return s + (packs[k] || []).length; }, 0);
      return '<div class="hgen-savedrow"><div class="hgen-savedinfo"><b>' + esc(col.name || 'Colección') +
        '</b><span class="mu xs">' + esc(String(col.set || '?').toUpperCase()) + ' · ' + total + ' cartas</span></div>' +
        '<div class="hgen-savedacts"><button type="button" class="btn sec sm" data-ccact="load" data-i="' + i + '">Cargar</button>' +
        '<button type="button" class="btn sec sm" data-ccact="export" data-i="' + i + '">Exportar</button>' +
        '<button type="button" class="btn sec sm" data-ccact="del" data-i="' + i + '">Borrar</button></div></div>';
    }).join('');
    Array.prototype.forEach.call(wrap.querySelectorAll('button[data-ccact]'), function (b) {
      b.onclick = function () {
        var i = +b.getAttribute('data-i');
        var act = b.getAttribute('data-ccact');
        if (act === 'del') {
          removeCollectionByIndex(i);
        } else if (act === 'export') {
          exportCollection(i);
        } else {
          var sel = el('ccPick');
          if (sel) { sel.value = String(i); sel.dispatchEvent(new Event('change', { bubbles: true })); }
        }
      };
    });
  }
  function render() { renderPick(); renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis(); renderSaved(); }

  /* ---------- acciones ---------- */
  function newCollection() {
    S.idx = -1; S.name = ''; S.lang = 'es';
    if (!S.set) S.set = 'fdn';
    S.packs = { W: [], U: [], B: [], R: [], G: [] };
    S.color = 'W';
    var code = String(S.set).toLowerCase();
    S.pool = S.poolCache[code] || [];
    S.poolSet = S.poolCache[code] ? code : '';
    render();
    if (S.poolSet) afterPool(); else loadPool();
  }
  function pick(i) {
    var c = S.list[i];
    if (!c) return newCollection();
    S.idx = i; S.name = c.name || ''; S.set = c.set || 'fdn'; S.lang = c.lang || 'es';
    S.packs = { W: [], U: [], B: [], R: [], G: [] };
    COLORS.forEach(function (col) { S.packs[col] = (c.packs[col] || []).slice(); });
    var code = String(S.set).toLowerCase();
    S.pool = S.poolCache[code] || [];
    S.poolSet = S.poolCache[code] ? code : '';
    render();
    if (S.poolSet) afterPool(); else loadPool();
  }
  function addCard(raw) {
    var nm = String(raw || '').trim();
    if (!nm) return;
    if (!S.poolSet) { say(t('errLoad'), true); return; }
    var c = findPool(nm, S.color);
    if (!c) { say(t('errNotInSet', { n: nm, set: S.poolSet.toUpperCase() }), true); return; }
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    if (list.some(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })) {
      say(t('errDup', { n: c.name }), true); return;
    }
    list.push({ name: c.name, img: c.img || '', sm: c.sm || c.img || '' });
    rememberMana(c.name, c.mana);
    el('ccSearch').value = '';
    say('');
    renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
  }
  function addBasic() {
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    var nm = BASIC[S.color];
    list.push({ name: nm, img: '', sm: '' });
    say('');
    renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
  }
  function fillBasics() {
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    while (list.length < PER) list.push({ name: BASIC[S.color], img: '', sm: '' });
    say(t('full', { c: colorName(S.color) }));
    renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
  }
  function save() {
    var nm = String(S.name || '').trim();
    if (!nm) { say(t('needName'), true); el('ccName').focus(); return; }
    var code = String(S.set || '').trim().toLowerCase();
    if (!/^[a-z0-9]{2,8}$/.test(code)) { say(t('errSet'), true); return; }
    var miss = COLORS.filter(function (c) { return S.packs[c].length !== PER; });
    if (miss.length) {
      say(t('errCount', { list: miss.map(function (c) { return colorName(c) + ' ' + S.packs[c].length + '/' + PER; }).join(', ') }), true);
      return;
    }
    var entry = { name: nm, set: code, lang: S.lang || 'es', packs: {} };
    COLORS.forEach(function (c) {
      entry.packs[c] = S.packs[c].map(function (x) {
        var o = { name: x.name };
        if (x.img) o.img = x.img;
        if (x.sm) o.sm = x.sm;
        return o;
      });
    });
    var at = S.idx;
    idbGet('collections').then(function (arr) {
      var all = Array.isArray(arr) ? arr.slice() : [];
      if (at >= 0 && at < all.length) all[at] = entry; else { all.unshift(entry); at = 0; }
      return idbSet('collections', all).then(function () { return at; });
    }).then(function (at2) {
      try { if (window.__capSetup && window.__capSetup.resetExt) window.__capSetup.resetExt(); } catch (e) {}
      return readAll().then(function () { pick(at2); say(t('saved', { name: nm }), false); });
    }).catch(function (e) {
      say('No se pudo guardar: ' + ((e && e.message) || e), true);
    });
  }
  function removeCollection() {
    if (S.idx < 0) { say(t('needName'), true); return; }
    removeCollectionByIndex(S.idx);
  }
  function removeCollectionByIndex(at) {
    if (at < 0 || at >= (S.list || []).length) return;
    var nm = S.list[at].name;
    if (!window.confirm(t('confirmDel', { name: nm }))) return;
    idbGet('collections').then(function (arr) {
      var all = Array.isArray(arr) ? arr.slice() : [];
      all.splice(at, 1);
      return idbSet('collections', all);
    }).then(function () {
      try { if (window.__capSetup && window.__capSetup.resetExt) window.__capSetup.resetExt(); } catch (e) {}
      try { if (window.__capColl && window.__capColl.reload) window.__capColl.reload(); } catch (e) {}
      newCollection();
      say(t('deleted'), false);
    }).catch(function (e) { say('No se pudo borrar: ' + ((e && e.message) || e), true); });
  }
  function exportCollection(i) {
    var col = (S.list || [])[i];
    if (!col) return;
    var blob = new Blob([JSON.stringify(col, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (col.name || 'coleccion') + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------- construcción de la sección ---------- */
  function build() {
    var sec = document.getElementById('sobres');
    if (!sec) return false;

    /* el Heraldo no usa la biblioteca de sobres ni el editor de mazos de 60 */
    sec.classList.add('cc-mode');
    /* conserva el encabezado (primer hijo) y el panel; oculta el resto sin depender de ids */
    if (sec.firstElementChild) sec.firstElementChild.classList.add('cc-keep');
    if (!document.getElementById('cc-hide')) {
      var st = document.createElement('style');
      st.id = 'cc-hide';
      st.textContent = '#sobres.cc-mode > *:not(#t-coll):not(.cc-keep){display:none!important}';
      document.head.appendChild(st);
    }
    /* el análisis mide mazos de 60: aquí no pinta nada */
    var ana = el('anaAll');
    if (ana) { var ap = ana.closest('.panel'); if (ap) ap.style.display = 'none'; }
    var eb = sec.querySelector('[data-i18n="pk.eyebrow"]');
    if (eb) { eb.removeAttribute('data-i18n'); eb.textContent = t('eyebrow'); }
    var h1 = sec.querySelector('[data-i18n="pk.title"]');
    if (h1) { h1.removeAttribute('data-i18n'); h1.textContent = t('title'); }

    var old = el('t-coll');
    if (old) old.remove();
    var panel = document.createElement('div');
    panel.className = 'tabp on';
    panel.id = 't-coll';
    panel.innerHTML =
      '<div class="grid" style="grid-template-columns:1fr;align-items:start">' +
        '<div class="panel">' +
          '<div class="row" style="justify-content:space-between">' +
            '<h3 id="ccTitle">' + esc(t('title')) + '</h3><span class="badge" id="ccCount">0/100</span>' +
          '</div>' +
          '<div class="field" style="margin-top:12px"><label for="ccPick">' + esc(t('pick')) + '</label>' +
            '<div class="row tight"><select id="ccPick" style="flex:1"></select>' +
            '<button class="btn sec sm" type="button" id="ccNew">' + esc(t('newC')) + '</button>' +
            '<button class="btn sec sm" type="button" id="ccDel">' + esc(t('del')) + '</button></div>' +
          '</div>' +
          '<div class="row tight" style="margin-top:10px">' +
            '<div class="field" style="flex:1;margin:0"><label for="ccName">' + esc(t('name')) + '</label>' +
              '<input id="ccName" autocomplete="off" placeholder="Colección FDN"></div>' +
            '<div class="field" style="width:120px;margin:0"><label for="ccSet">' + esc(t('set')) + '</label>' +
              '<input id="ccSet" maxlength="8" autocomplete="off" placeholder="fdn"></div>' +
            '<div class="field" style="width:110px;margin:0"><label for="ccLang">' + esc(t('langLabel')) + '</label>' +
              '<select id="ccLang"><option value="es">ES</option><option value="en">EN</option><option value="fr">FR</option></select></div>' +
            '<div class="field" style="margin:0"><label>&nbsp;</label>' +
              '<button class="btn sec sm" type="button" id="ccLoad">' + esc(t('load')) + '</button></div>' +
          '</div>' +
          '<p class="mu xs" id="ccStatus" style="margin:8px 0 0"></p>' +
          '<div class="row tight" id="ccColors" style="margin-top:12px"></div>' +
          '<div class="row tight" style="margin-top:10px">' +
            '<input id="ccSearch" list="ccAc" autocomplete="off" placeholder="' + esc(t('add')) + '" style="flex:1;min-width:0">' +
            '<datalist id="ccAc"></datalist>' +
            '<button class="btn sec sm" type="button" id="ccBasicAdd">' + esc(t('basic')) + '</button>' +
            '<button class="btn sec sm" type="button" id="ccFill">' + esc(t('fill')) + '</button>' +
          '</div>' +
          '<div class="row tight" style="margin-top:8px"><input id="ccFilter" autocomplete="off" placeholder="' + esc(t('filterPlaceholder')) + '" style="flex:1;min-width:0"></div>' +
          '<div class="row tight" style="margin-top:6px">' +
            '<select id="ccTypeFilter" style="flex:1;min-width:0"><option value="">' + esc(t('typeAll')) + '</option><option value="Creature">' + esc(t('typeCreature')) + '</option><option value="Instant">' + esc(t('typeInstant')) + '</option><option value="Sorcery">' + esc(t('typeSorcery')) + '</option><option value="Enchantment">' + esc(t('typeEnchantment')) + '</option><option value="Artifact">' + esc(t('typeArtifact')) + '</option><option value="Land">' + esc(t('typeLand')) + '</option><option value="Planeswalker">' + esc(t('typePlaneswalker')) + '</option></select>' +
            '<select id="ccMvFilter" style="width:110px"><option value="">' + esc(t('mvAll')) + '</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option><option value="7">' + esc(t('mv7plus')) + '</option></select>' +
            '<select id="ccCiFilter" style="width:120px"><option value="">' + esc(t('ciAll')) + '</option>' + COLORS.map(function (cc) { return '<option value="' + cc + '">' + esc(colorName(cc)) + '</option>'; }).join('') + '<option value="M">' + esc(t('ciMulti')) + '</option><option value="C">' + esc(colorName('C')) + '</option></select>' +
          '</div>' +
          '<div class="cardlist" id="ccCards" style="margin-top:10px;max-height:340px"></div>' +
          '<div class="mu xs" style="margin-top:6px;font-weight:600">' + esc(t('availTitle')) + '</div>' +
          '<div class="cardlist" id="ccAvail" style="margin-top:4px;max-height:220px"></div>' +
          '<div id="ccAnalysis" style="margin-top:8px"></div>' +
          '<div class="panel flat" style="margin-top:12px"><h3>' + esc(t('savedTitle')) + '</h3><div id="ccSaved"></div></div>' +
          '<div class="row" style="margin-top:12px;justify-content:space-between">' +
            '<button class="btn" type="button" id="ccSave">' + esc(t('save')) + '</button>' +
            '<span class="mu xs" id="ccHint"></span>' +
          '</div>' +
        '</div>' +
      '</div>';
    sec.appendChild(panel);

    /* cableado */
    el('ccPick').addEventListener('change', function () {
      var v = this.value;
      if (v === '') newCollection(); else pick(+v);
    });
    el('ccNew').addEventListener('click', newCollection);
    el('ccDel').addEventListener('click', removeCollection);
    el('ccName').addEventListener('input', function () {
      S.name = this.value; el('ccTitle').textContent = S.name || t('newTitle');
    });
    el('ccSet').addEventListener('input', function () {
      S.set = this.value.trim().toLowerCase(); el('ccSetShow').textContent = S.set ? S.set.toUpperCase() : '—';
    });
    el('ccLang').addEventListener('change', function () { S.lang = this.value; });
    el('ccLoad').addEventListener('click', loadPool);
    el('ccColors').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-c]');
      if (!b) return;
      S.color = b.dataset.c;
      renderColors(); renderList(); renderAvail(); renderAnalysis();
    });
    el('ccCards').addEventListener('click', function (e) {
      var dec = e.target.closest('[data-dec]');
      if (dec) {
        var nm = String(dec.getAttribute('data-dec') || '');
        var low = nm.toLowerCase();
        var arr = S.packs[S.color] || [];
        var idx = -1;
        for (var i = arr.length - 1; i >= 0; i--) { if (String(arr[i] && arr[i].name || '').toLowerCase() === low) { idx = i; break; } }
        if (idx >= 0) { arr.splice(idx, 1); S.packs[S.color] = arr; }
        renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
        return;
      }
      var inc = e.target.closest('[data-inc]');
      if (inc) {
        var nm2 = String(inc.getAttribute('data-inc') || '');
        var list = S.packs[S.color] || [];
        if (list.length >= PER) { say(t('errFull'), true); return; }
        var c = findPool(nm2, S.color);
        if (!c) { /* básica */
          if (BASIC[S.color] === nm2) {
            list.push({ name: nm2, img: '', sm: '' });
            S.packs[S.color] = list;
            renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
            return;
          }
          say(t('errNotInSet', { n: nm2, set: (S.poolSet || '').toUpperCase() }), true); return;
        }
        if (list.some(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })) {
          say(t('errDup', { n: c.name }), true); return;
        }
        list.push({ name: c.name, img: c.img || '', sm: c.sm || c.img || '' });
        rememberMana(c.name, c.mana);
        S.packs[S.color] = list;
        renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
        return;
      }
      var b = e.target.closest('[data-rmname]');
      if (!b) return;
      var nm3 = String(b.getAttribute('data-rmname') || '').toLowerCase();
      S.packs[S.color] = (S.packs[S.color] || []).filter(function (x) { return String(x && x.name || '').toLowerCase() !== nm3; });
      renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
    });
    if (el('ccAvail')) el('ccAvail').addEventListener('click', function (e) {
      var b = e.target.closest('[data-addavail]');
      if (!b) return;
      addCard(String(b.getAttribute('data-addavail') || ''));
    });
    el('ccCards').addEventListener('change', function (e) {
      var sel = e.target && typeof e.target.closest === 'function' ? e.target.closest('select.ccMove') : null;
      if (!sel) return;
      var nm = String(sel.getAttribute('data-move') || '');
      var to = sel.value;
      var from = S.color;
      if (!nm || to === from) { renderList(); return; }
      var low = nm.toLowerCase();
      var cards = (S.packs[from] || []).filter(function (x) { return String(x && x.name || '').toLowerCase() === low; });
      if (!cards.length) { renderList(); return; }
      var target = S.packs[to] || [];
      if (target.length + cards.length > PER) { say(t('notEnoughRoom', { c: colorName(to) }), true); renderList(); return; }
      if (cards.some(function (c) { return target.some(function (t) { return String(t && t.name || '').toLowerCase() === low; }); })) {
        say(t('alreadyIn', { n: nm, c: colorName(to) }), true); renderList(); return;
      }
      S.packs[from] = (S.packs[from] || []).filter(function (x) { return String(x && x.name || '').toLowerCase() !== low; });
      cards.forEach(function (c) { target.push({ name: c.name, img: c.img || '', sm: c.sm || '' }); });
      S.packs[to] = target;
      renderHead(); renderColors(); renderList(); renderAvail(); renderAnalysis();
    });
    el('ccCards').addEventListener('mouseover', function (e) {
      var t = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-nm]') : null;
      if (t && typeof showZoom === 'function') showZoom(t);
    });
    el('ccCards').addEventListener('mouseout', function (e) {
      if (typeof scheduleHideZoom === 'function') scheduleHideZoom();
    });
    el('ccFilter').addEventListener('input', function () { S.filter = this.value; renderList(); renderAvail(); });
    el('ccTypeFilter').addEventListener('change', function () { S.typeFilter = this.value; renderList(); renderAvail(); });
    el('ccMvFilter').addEventListener('change', function () { S.mvFilter = this.value; renderList(); renderAvail(); });
    el('ccCiFilter').addEventListener('change', function () { S.ciFilter = this.value; renderList(); renderAvail(); });
    var add = el('ccSearch');
    add.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      addCard(this.value);
    });
    add.addEventListener('change', function () { if (this.value) addCard(this.value); });
    el('ccBasicAdd').addEventListener('click', addBasic);
    el('ccFill').addEventListener('click', fillBasics);
    el('ccSave').addEventListener('click', save);
    return true;
  }

  /* el tablero cambia de idioma sin recargar: se vuelve a montar el panel con el estado que
     hay en memoria (nombre, set y los cinco sobres), así no se pierde nada sin guardar */
  function relang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (l === lang || !TX[l]) return;
    lang = l;
    if (!build()) return;
    hydrateMana();
    render();
  }

  function boot() {
    if (!build()) return;
    var prevLang = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prevLang === 'function' ? prevLang.apply(this, arguments) : undefined;
      try { relang(); } catch (e) {}
      return r;
    };
    newCollection();
    readAll().then(function () {
      if (S.list.length) pick(0); else render();
      if (typeof renderPrintInfo === 'function') renderPrintInfo();
    });
    function collectionPrintPacks() {
      var out = [];
      (S.list || []).forEach(function (col, ci) {
        var packs = col.packs || {};
        COLORS.forEach(function (color) {
          var cards = (packs[color] || []).map(function (c) { return (c && c.name) ? c.name : String(c); });
          if (!cards.length) return;
          out.push({ id: 'coll:' + ci + ':' + color, name: (col.name || 'Colección') + ' · ' + colorName(color),
            color: color, setCode: String(col.set || '').toLowerCase(), seq: ci, cards: cards,
            basicArtLang: (typeof cLang === 'function' ? cLang() : 'es') });
        });
      });
      return out;
    }
    function reloadAll() { return readAll().then(function () { renderPick(); if (typeof renderPrintInfo === 'function') renderPrintInfo(); }); }
    window.__capColl = { reload: reloadAll, printPacks: collectionPrintPacks };
    window.__captainPrintPacks = collectionPrintPacks;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
