/* ============================================================
   Heraldo · galería de colecciones y su archivo JSON
   Panel en «Mazos», bajo el comprobador de listas:
   · elige una colección guardada (o la que estás editando) y mira
     sus 100 cartas como imágenes, agrupadas por color;
   · «Descargar JSON» baja esa colección a un archivo;
   · «Abrir JSON» carga un archivo de esos en el editor.
   Sin servidor: las imágenes salen de la caché del set
   (`effectcraft/cache`) y el archivo se escribe y se lee en el
   navegador. Si este archivo no se carga, la web sigue igual.
   ============================================================ */
(function () {
  'use strict';

  var isCaptain = (window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain');
  if (!isCaptain) return;

  var VERSION = '20261213c';
  var COLORS = ['W', 'U', 'B', 'R', 'G'];

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  var TX = {
    es: {
      eyebrow: 'Tus colecciones', title: 'Galería',
      lede: 'Mira las cartas de una colección y guárdala en un archivo JSON para llevarla a otro sitio.',
      pick: 'Colección', current: 'Lo que estás editando', none: 'Sin colecciones guardadas.',
      show: 'Ver cartas', hide: 'Ocultar cartas', save: 'Descargar JSON', open: 'Abrir JSON',
      txt: 'Descargar lista (.txt)', txtDone: 'Lista lista: {f}', txtEmpty: 'La colección no tiene cartas.',
      loading: 'Cargando las cartas de {set}…', empty: 'Esta colección no tiene cartas.',
      cards: '{n} cartas · {by}', downloaded: 'Archivo listo: {f}',
      imported: 'Colección «{n}» cargada en el editor. Guárdala para conservarla.',
      badFile: 'Ese archivo no es una colección de Heraldo.', badSet: 'El archivo no dice de qué set es.',
      errPool: 'No se pudieron cargar las imágenes: {e}', basic: 'Básicas'
    },
    en: {
      eyebrow: 'Your collections', title: 'Gallery',
      lede: 'See the cards of a collection and save it in a JSON file to take it elsewhere.',
      pick: 'Collection', current: 'What you are editing', none: 'No saved collections.',
      show: 'Show cards', hide: 'Hide cards', save: 'Download JSON', open: 'Open JSON',
      txt: 'Download list (.txt)', txtDone: 'List ready: {f}', txtEmpty: 'The collection has no cards.',
      loading: 'Loading the cards of {set}…', empty: 'This collection has no cards.',
      cards: '{n} cards · {by}', downloaded: 'File ready: {f}',
      imported: 'Collection “{n}” loaded in the editor. Save it to keep it.',
      badFile: 'That file is not a Herald collection.', badSet: 'The file does not say which set it is.',
      errPool: 'Could not load the images: {e}', basic: 'Basics'
    },
    fr: {
      eyebrow: 'Vos collections', title: 'Galerie',
      lede: 'Voyez les cartes d’une collection et enregistrez-la dans un fichier JSON pour l’emporter ailleurs.',
      pick: 'Collection', current: 'Ce que vous modifiez', none: 'Aucune collection enregistrée.',
      show: 'Voir les cartes', hide: 'Cacher les cartes', save: 'Télécharger le JSON', open: 'Ouvrir un JSON',
      txt: 'Télécharger la liste (.txt)', txtDone: 'Liste prête : {f}', txtEmpty: 'La collection n’a pas de cartes.',
      loading: 'Chargement des cartes de {set}…', empty: 'Cette collection n’a pas de cartes.',
      cards: '{n} cartes · {by}', downloaded: 'Fichier prêt : {f}',
      imported: 'Collection « {n} » chargée dans l’éditeur. Enregistrez-la pour la garder.',
      badFile: 'Ce fichier n’est pas une collection du Héraut.', badSet: 'Le fichier ne dit pas de quel set il s’agit.',
      errPool: 'Impossible de charger les images : {e}', basic: 'Bases'
    }
  };

  function T(k, v) {
    var s = (TX[LG] || TX.es)[k] || (TX.es[k] || k);
    return String(s).replace(/\{(\w+)\}/g, function (m, k2) {
      return (v && v[k2] != null) ? String(v[k2]) : m;
    });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cap() { return window.__capColl || null; }

  /* ---------- colecciones disponibles ---------- */
  function options() {
    var out = [];
    var c = cap();
    if (!c || !c.list) return out;
    var cur = null;
    try { cur = c.current ? c.current() : null; } catch (e) {}
    if (cur && Object.keys(cur.packs || {}).length) {
      out.push({ key: 'current', name: T('current') + (cur.set ? ' · ' + String(cur.set).toUpperCase() : ''),
        set: cur.set, packs: cur.packs });
    }
    (c.list() || []).forEach(function (x) {
      out.push({ key: 'saved:' + x.idx, name: x.name, set: x.set, packs: x.packs });
    });
    return out;
  }

  function selected() {
    var sel = document.getElementById('hgPick');
    if (!sel) return null;
    var all = options();
    for (var i = 0; i < all.length; i++) if (all[i].key === sel.value) return all[i];
    return all[0] || null;
  }

  function fillPick() {
    var sel = document.getElementById('hgPick');
    if (!sel) return;
    var all = options(), keep = sel.value;
    sel.innerHTML = all.length
      ? all.map(function (o) { return '<option value="' + esc(o.key) + '">' + esc(o.name) + '</option>'; }).join('')
      : '<option value="">' + esc(T('none')) + '</option>';
    if (keep && all.some(function (o) { return o.key === keep; })) sel.value = keep;
  }

  /* ---------- tarjetas ---------- */
  var state = { open: false, key: '', pool: null, err: '', loading: false };
  var pools = {};

  function say(msg, bad) {
    var el = document.getElementById('hgStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = bad ? '#e0563f' : '';
  }

  function namesOf(col) {
    var out = [], seen = {};
    COLORS.forEach(function (k) {
      (col.packs[k] || []).forEach(function (x) {
        var n = String((x && x.name) || x || '').trim();
        if (!n || seen[n.toLowerCase()]) return;
        seen[n.toLowerCase()] = 1;
        out.push({ name: n, color: k });
      });
    });
    return out;
  }

  function paintGrid() {
    var grid = document.getElementById('hgGrid');
    var meta = document.getElementById('hgMeta');
    if (!grid || !meta) return;
    var col = selected();
    if (!col) { meta.textContent = T('none'); grid.innerHTML = ''; return; }
    var list = namesOf(col);
    if (!list.length) { meta.textContent = T('empty'); grid.innerHTML = ''; return; }
    var counts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    list.forEach(function (x) { counts[x.color]++; });
    meta.textContent = T('cards', { n: list.length, by: COLORS.filter(function (c) { return counts[c]; })
      .map(function (c) { return c + ' ' + counts[c]; }).join(' · ') });
    if (!state.open) { grid.innerHTML = ''; return; }

    var byName = {};
    (state.pool || []).forEach(function (c) { byName[String(c.name).toLowerCase()] = c; });
    var html = '';
    var order = COLORS.slice();
    order.forEach(function (k) {
      var rows = list.filter(function (x) { return x.color === k; });
      if (!rows.length) return;
      html += '<div class="hggroup">' + esc(k) + ' · ' + rows.length + '</div>';
      html += rows.map(function (x) {
        var c = byName[x.name.toLowerCase()] || {};
        var img = c.img || c.sm || '';
        var nm = c.name || x.name;
        return '<figure class="hgcard">' +
          (img ? '<img src="' + esc(img) + '" alt="' + esc(nm) + '" loading="lazy" decoding="async">'
               : '<span class="hgno">' + esc(nm) + '</span>') +
          '<figcaption>' + esc(nm) + '</figcaption></figure>';
      }).join('');
    });
    grid.innerHTML = html;
    if (state.loading) meta.textContent = T('loading', { set: String(col.set || '').toUpperCase() });
    if (state.err) meta.textContent = T('errPool', { e: state.err });
  }

  function loadPool(col) {
    var code = String(col.set || '').toLowerCase();
    if (!code) { state.pool = null; paintGrid(); return; }
    if (pools[code]) { state.key = code; state.pool = pools[code]; state.err = ''; state.loading = false; paintGrid(); return; }
    if (state.key === code && state.pool) { paintGrid(); return; }
    state.key = code; state.pool = null; state.err = ''; state.loading = true;
    var HC = window.HeraldCache;
    if (!HC) { state.loading = false; state.err = 'HeraldCache'; paintGrid(); return; }
    HC.loadSetCards(code, {
      offline: LG === 'es' ? 'sin conexión con Scryfall.' : (LG === 'fr' ? 'pas de connexion à Scryfall.' : 'no connection to Scryfall.'),
      empty: LG === 'es' ? 'Scryfall no devolvió cartas.' : (LG === 'fr' ? 'Scryfall n’a renvoyé aucune carte.' : 'Scryfall returned no cards.'),
      load: LG === 'es' ? 'no se pudo cargar el set.' : (LG === 'fr' ? 'impossible de charger le set.' : 'could not load the set.')
    }).then(function (pool) {
      if (state.key !== code) return;
      pools[code] = pool;
      state.pool = pool; state.loading = false; paintGrid();
    }, function (e) {
      if (state.key !== code) return;
      state.loading = false; state.err = (e && e.message) || String(e); paintGrid();
    });
  }

  /* ---------- archivo JSON ---------- */
  function fileFor(col) {
    var slug = String(col.key === 'current' ? 'coleccion' : (col.name || 'coleccion')).toLowerCase()
      .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
      .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'coleccion';
    return 'heraldo-' + String(col.set || 'set').toLowerCase() + '-' + slug + '.json';
  }
  function saveFile(name, txt, type) {
    try {
      var blob = new Blob([txt], { type: type || 'text/plain' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
      return a.download;
    } catch (e) {
      return String(e);
    }
  }

  function download(col) {
    var data = { heraldo: 1, name: col.name || '', set: String(col.set || '').toLowerCase(),
      lang: LG, packs: {} };
    COLORS.forEach(function (k) {
      data.packs[k] = (col.packs[k] || []).map(function (x) { return String((x && x.name) || x || '').trim(); })
        .filter(Boolean);
    });
    var f = saveFile(fileFor(col), JSON.stringify(data, null, 2), 'application/json');
    say(T('downloaded', { f: f }));
  }

  /* ---------- lista en texto ----------
     Una línea por carta: «W - 4 Plains». Las líneas «//» son cabeceras y el
     comprobador de listas las salta, así que el archivo se puede volver a pegar. */
  function word(n) {
    var w = LG === 'en' ? ['card', 'cards'] : (LG === 'fr' ? ['carte', 'cartes'] : ['carta', 'cartas']);
    return n + ' ' + (n === 1 ? w[0] : w[1]);
  }
  function textFor(col) {
    var total = 0;
    var body = COLORS.map(function (k) {
      var counts = {}, order = [];
      (col.packs[k] || []).forEach(function (x) {
        var n = String((x && x.name) || x || '').trim();
        if (!n) return;
        if (counts[n] == null) { counts[n] = 0; order.push(n); }
        counts[n]++;
      });
      if (!order.length) return '';
      var sub = 0;
      order.forEach(function (n) { sub += counts[n]; });
      total += sub;
      return '// ' + k + ' · ' + word(sub) + '\n' +
        order.sort(function (a, b) { return String(a).localeCompare(String(b)); }).map(function (n) {
          return k + ' - ' + counts[n] + ' ' + n;
        }).join('\n') + '\n';
    }).filter(Boolean).join('\n');
    if (!total) return '';
    var head = '// Heraldo · ' + String(col.name || 'Colección') + ' · ' + String(col.set || '').toUpperCase() +
      ' · ' + word(total) + '\n';
    return head + '\n' + body;
  }
  function downloadTxt(col) {
    var txt = textFor(col);
    if (!txt) { say(T('txtEmpty'), true); return; }
    var f = saveFile(fileFor(col).replace(/\.json$/, '') + '.txt', txt, 'text/plain;charset=utf-8');
    say(T('txtDone', { f: f }));
  }

  /* acepta el archivo que escribe «Descargar JSON»; las claves cortas del
     enlace de compartir (n, s, l, p) también valen */
  function readJson(txt) {
    var o = JSON.parse(txt);
    if (!o || typeof o !== 'object') throw new Error(T('badFile'));
    var packs = o.packs || o.p;
    var set = String(o.set || o.s || '').toLowerCase();
    if (!set) throw new Error(T('badSet'));
    if (!packs || typeof packs !== 'object') throw new Error(T('badFile'));
    var out = { name: String(o.name || o.n || ''), set: set, lang: String(o.lang || o.l || LG).slice(0, 2), packs: {} };
    var any = 0;
    COLORS.forEach(function (k) {
      out.packs[k] = (packs[k] || []).map(function (x) { return String((x && x.name) || x || '').trim(); })
        .filter(Boolean);
      any += out.packs[k].length;
    });
    if (!any) throw new Error(T('badFile'));
    return out;
  }

  function importFile(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var col;
      try { col = readJson(String(fr.result || '')); }
      catch (e) { say((e && e.message) || T('badFile'), true); return; }
      if (!cap() || !cap().loadShared) { say(T('badFile'), true); return; }
      if (!col.name) col.name = LG === 'es' ? 'Mazo importado' : (LG === 'fr' ? 'Deck importé' : 'Imported deck');
      cap().loadShared(col).then(function () {
        say(T('imported', { n: col.name }));
        fillPick();
        state.key = '';
        paintGrid();
      }, function (e) { say(String((e && e.message) || e), true); });
    };
    fr.onerror = function () { say(T('badFile'), true); };
    fr.readAsText(file);
  }

  /* ---------- panel ---------- */
  function panelHtml() {
    return '<span class="eyebrow">' + esc(T('eyebrow')) + '</span>' +
      '<h3>' + esc(T('title')) + '</h3>' +
      '<p class="sm mu" style="margin:4px 0 8px">' + esc(T('lede')) + '</p>' +
      '<div class="row tight" style="align-items:center;gap:8px;flex-wrap:wrap">' +
        '<label for="hgPick" style="margin:0">' + esc(T('pick')) + '</label>' +
        '<select id="hgPick" style="max-width:320px"></select>' +
        '<button class="btn sec sm" type="button" id="hgToggle">' + esc(T('show')) + '</button>' +
        '<button class="btn sec sm" type="button" id="hgJson">' + esc(T('save')) + '</button>' +
        '<button class="btn sec sm" type="button" id="hgTxt">' + esc(T('txt')) + '</button>' +
        '<button class="btn sec sm" type="button" id="hgOpen">' + esc(T('open')) + '</button>' +
        '<input type="file" id="hgFile" accept=".json,application/json" style="display:none">' +
      '</div>' +
      '<p class="mu xs" id="hgMeta" style="margin:8px 0 0"></p>' +
      '<p class="mu xs" id="hgStatus" style="margin:4px 0 0"></p>' +
      '<div id="hgGrid" class="hggrid"></div>';
  }

  function wire() {
    fillPick();
    var sel = document.getElementById('hgPick');
    if (sel && !sel.__hg) {
      sel.__hg = true;
      sel.addEventListener('change', function () {
        state.key = '';
        paintGrid();
        var col = selected();
        if (col) loadPool(col);
      });
      /* la lista de guardadas cambia al guardar o borrar: se vuelve a leer */
      sel.addEventListener('focus', fillPick);
      sel.addEventListener('mousedown', fillPick);
    }
    var tog = document.getElementById('hgToggle');
    if (tog && !tog.__hg) {
      tog.__hg = true;
      tog.addEventListener('click', function () {
        state.open = !state.open;
        tog.textContent = T(state.open ? 'hide' : 'show');
        var col = selected();
        if (state.open && col) loadPool(col);
        else paintGrid();
      });
    }
    var dl = document.getElementById('hgJson');
    if (dl && !dl.__hg) {
      dl.__hg = true;
      dl.addEventListener('click', function () {
        var col = selected();
        if (!col) { say(T('none'), true); return; }
        download(col);
      });
    }
    var tx = document.getElementById('hgTxt');
    if (tx && !tx.__hg) {
      tx.__hg = true;
      tx.addEventListener('click', function () {
        var col = selected();
        if (!col) { say(T('none'), true); return; }
        downloadTxt(col);
      });
    }
    var op = document.getElementById('hgOpen');
    if (op && !op.__hg) {
      op.__hg = true;
      op.addEventListener('click', function () {
        var f = document.getElementById('hgFile');
        if (f) f.click();
      });
    }
    var inp = document.getElementById('hgFile');
    if (inp && !inp.__hg) {
      inp.__hg = true;
      inp.addEventListener('change', function () {
        importFile(inp.files && inp.files[0]);
        inp.value = '';
      });
    }
    paintGrid();
  }

  function insert() {
    if (document.getElementById('hgBox')) return;
    var check = document.getElementById('ccCheck');
    var saved = document.getElementById('ccSaved');
    var owner = (check && check.parentNode) || (saved && saved.closest('.panel')) || null;
    if (!owner || !check || check.parentNode !== owner) return;
    var box = document.createElement('div');
    box.className = 'panel flat';
    box.id = 'hgBox';
    box.style.marginTop = '12px';
    box.innerHTML = panelHtml();
    owner.appendChild(box);
    wire();
    /* las colecciones guardadas se leen de indexedDB: llegan después */
    try { if (cap() && cap().ready) cap().ready().then(fillPick); } catch (e) {}
  }

  function mount() {
    insert();
    var prev = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prev === 'function' ? prev.apply(this, arguments) : undefined;
      LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
      if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
      setTimeout(function () {
        var box = document.getElementById('hgBox');
        if (!box) { insert(); return; }
        var open = state.open;
        box.innerHTML = panelHtml();
        state.open = false;
        wire();
        var tog = document.getElementById('hgToggle');
        if (tog && open) tog.click();
      }, 0);
      return r;
    };
    var sec = document.getElementById('sobres');
    if (sec) {
      /* el editor se rehace al cambiar de idioma o al guardar: si el panel se va, vuelve */
      new MutationObserver(function () { if (!document.getElementById('hgBox')) insert(); })
        .observe(sec, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  addEventListener('load', mount);

  window.__heraldGallery = { version: VERSION, options: options, readJson: readJson, fileFor: fileFor,
    textFor: textFor };
})();
