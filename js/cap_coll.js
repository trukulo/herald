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
  var isCaptain = (function () {
    if (window.__CAPTAIN_ONLY === true) return true;
    try { if (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain') return true; } catch (e) {}
    return (new URLSearchParams(location.search).get('format') || '').toLowerCase() === 'captain';
  })();
  if (!isCaptain) return;

  var COLORS = ['W', 'U', 'B', 'R', 'G'];
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  var PER = 20, IDB_NAME = 'captain_tcg_db', IDB_STORE = 'kv';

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
      hint: '{n}/100 cartas'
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
      hint: '{n}/100 cards'
    }
  };
  var lang = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
  function t(k, v) {
    var s = (TX[lang] && TX[lang][k]) || TX.es[k] || k;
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
    name: '', set: '',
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
    return { name: String((c && c.name) || ''), set: String((c && c.set) || '').toLowerCase(), packs: packs };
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
  var MANA_KEY = 'heraldo:cc_mana';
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
    renderList();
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
    el('ccSetShow').textContent = S.set ? String(S.set).toUpperCase() : '—';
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
    var list = S.packs[S.color];
    el('ccAc').innerHTML = S.pool.filter(function (c) { return (c.ci || [])[0] === S.color; })
      .slice(0, 900).map(function (c) { return '<option value="' + esc(c.name) + '"></option>'; }).join('');
    if (!list.length) {
      wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('empty')) + '</p>';
      return;
    }
    wrap.innerHTML = list.map(function (c, i) {
      return '<div class="cline" data-card="' + esc(c.name) + '">' +
        '<span class="q">1×</span>' +
        '<span class="n">' + esc(c.name) + '</span>' +
        '<span class="m">' + mana(manaOf(c)) + '</span>' +
        '<button class="sw" type="button" data-rm="' + i + '" title="' + esc(t('del')) + '">✕</button></div>';
    }).join('');
  }
  function render() { renderPick(); renderHead(); renderColors(); renderList(); }

  /* ---------- acciones ---------- */
  function newCollection() {
    S.idx = -1; S.name = '';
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
    S.idx = i; S.name = c.name || ''; S.set = c.set || 'fdn';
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
    renderHead(); renderColors(); renderList();
  }
  function addBasic() {
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    var nm = BASIC[S.color];
    if (list.some(function (x) { return x.name === nm; })) { say(t('errDup', { n: nm }), true); return; }
    list.push({ name: nm, img: '', sm: '' });
    say('');
    renderHead(); renderColors(); renderList();
  }
  function fillBasics() {
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    while (list.length < PER) list.push({ name: BASIC[S.color], img: '', sm: '' });
    say(t('full', { c: colorName(S.color) }));
    renderHead(); renderColors(); renderList();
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
    var entry = { name: nm, set: code, lang: (window.LANG || 'es').slice(0, 2), packs: {} };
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
    var nm = S.list[S.idx].name;
    if (!window.confirm(t('confirmDel', { name: nm }))) return;
    var at = S.idx;
    idbGet('collections').then(function (arr) {
      var all = Array.isArray(arr) ? arr.slice() : [];
      all.splice(at, 1);
      return idbSet('collections', all);
    }).then(function () {
      try { if (window.__capSetup && window.__capSetup.resetExt) window.__capSetup.resetExt(); } catch (e) {}
      return readAll();
    }).then(function () {
      newCollection();
      say(t('deleted'), false);
    }).catch(function (e) { say('No se pudo borrar: ' + ((e && e.message) || e), true); });
  }

  /* ---------- construcción de la sección ---------- */
  function build() {
    var sec = document.getElementById('sobres');
    if (!sec) return false;

    /* el Heraldo no usa la biblioteca de sobres ni el editor de mazos de 60 */
    sec.classList.add('cc-mode');
    if (!document.getElementById('cc-hide')) {
      var st = document.createElement('style');
      st.id = 'cc-hide';
      st.textContent = '#sobres.cc-mode #packTabs,' +
        '#sobres.cc-mode .tabp,' +
        '#sobres.cc-mode #exportPacks,' +
        '#sobres.cc-mode #importPacks,' +
        '#sobres.cc-mode #clearPacks,' +
        '#sobres.cc-mode #importFile,' +
        '#sobres.cc-mode #packCount{display:none!important}';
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
      '<div class="grid" style="grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);align-items:start">' +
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
          '<div class="cardlist" id="ccCards" style="margin-top:10px;max-height:340px"></div>' +
          '<div class="row" style="margin-top:12px;justify-content:space-between">' +
            '<button class="btn" type="button" id="ccSave">' + esc(t('save')) + '</button>' +
            '<span class="mu xs" id="ccHint"></span>' +
          '</div>' +
        '</div>' +
        '<div class="panel flat">' +
          '<h3>' + esc(t('helpT')) + '</h3>' +
          '<p class="sm mu">' + esc(t('helpP')) + '</p>' +
          '<div class="metric"><span>' + esc(t('m1')) + '</span><b>5</b></div>' +
          '<div class="metric"><span>' + esc(t('m2')) + '</span><b>' + PER + '</b></div>' +
          '<div class="metric"><span>' + esc(t('m3')) + '</span><b id="ccSetShow">—</b></div>' +
          '<p class="sm mu" style="margin-top:10px">' + esc(t('helpP2')) + '</p>' +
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
    el('ccLoad').addEventListener('click', loadPool);
    el('ccColors').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-c]');
      if (!b) return;
      S.color = b.dataset.c;
      renderColors(); renderList();
    });
    el('ccCards').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rm]');
      if (!b) return;
      S.packs[S.color].splice(+b.dataset.rm, 1);
      renderHead(); renderColors(); renderList();
    });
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
    /* el tablero cierra el cambio de idioma con `onLangChange` (lo llama `applyI18n`); el evento
       `langchange` hoy no lo dispara nadie, pero se escucha por si alguna capa vuelve a usarlo */
    document.addEventListener('langchange', relang);
    var prevLang = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prevLang === 'function' ? prevLang.apply(this, arguments) : undefined;
      try { relang(); } catch (e) {}
      return r;
    };
    newCollection();
    readAll().then(function () {
      if (S.list.length) pick(0); else render();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
