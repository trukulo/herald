/* Heraldo · comprobar una lista pegada
   Lee una lista de texto (la que copia «Copiar lista» o una escrita a mano),
   la compara con las cartas legales del set y dice qué falla: cartas que no
   están, color equivocado, sobres que no llegan a 20, repetidas. Si sale bien,
   se puede cargar en el editor para guardarla o probarla. Sin servidor: el set
   sale de la caché local o de Scryfall, como el resto del editor. */
(function () {
  'use strict';
  var isCaptain = (window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain');
  if (!isCaptain) return;

  var COLORS = ['W', 'U', 'B', 'R', 'G'], PER = 20;
  var ES = String(document.documentElement.lang || 'es').slice(0, 2) !== 'en';
  var FR = String(document.documentElement.lang || 'es').slice(0, 2) === 'fr';
  var COLOR_NAME = { W: FR ? 'Blanc' : (ES ? 'Blanco' : 'White'), U: FR ? 'Bleu' : (ES ? 'Azul' : 'Blue'), B: FR ? 'Noir' : (ES ? 'Negro' : 'Black'),
    R: FR ? 'Rouge' : (ES ? 'Rojo' : 'Red'), G: FR ? 'Vert' : (ES ? 'Verde' : 'Green') };
  var BASIC = { plains: 'W', island: 'U', swamp: 'B', mountain: 'R', forest: 'G',
    llanura: 'W', isla: 'U', pantano: 'B', montana: 'R', 'montaña': 'R', bosque: 'G' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- lector de listas ---------- */
  /* Acepta «W - Nombre», «[W] Nombre», «W Nombre», «4 Nombre», «4x Nombre» y
     líneas sueltas. Si la línea trae «Local — English», se queda con el inglés. */
  function parseLine(line) {
    var s = String(line || '').trim();
    if (!s || /^(\/\/|#)/.test(s)) return null;
    if (/^(deck|mainboard|main deck|sideboard|comandante|commander|heraldo|herald)\b/i.test(s)) return null;
    var color = null, m;
    if ((m = /^\[?([WUBRG])\]?\s*[-–:]\s*(.+)$/i.exec(s))) { color = m[1].toUpperCase(); s = m[2].trim(); }
    else if ((m = /^([WUBRG])\s+(\S.*)$/i.exec(s))) { color = m[1].toUpperCase(); s = m[2].trim(); }
    var qty = 1;
    if ((m = /^(\d+)\s*[xX]?\s+(\S.*)$/.exec(s))) { qty = Math.max(1, +m[1]); s = m[2].trim(); }
    var parts = s.split(/\s+[—–]\s+|\s+-\s+/);
    s = String(parts[parts.length - 1] || '').trim();
    if (!s) return null;
    return { qty: qty, color: color, name: s };
  }
  function entriesOf(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var e = parseLine(l);
      if (e) out.push(e);
    });
    return out;
  }

  /* ---------- comprobación ---------- */
  function report(entries, pool, code, alias) {
    var byName = {}, legal = {};
    (pool || []).forEach(function (c) {
      var k = String((c && c.name) || '').toLowerCase();
      if (!k) return;
      byName[k] = c;
      var promo = c.promo_types || [];
      if (!c.land && String(c.set || '').toLowerCase() === code && (c.ci || []).length === 1 &&
          promo.indexOf('thelist') < 0) legal[k] = c;
    });
    var packs = { W: [], U: [], B: [], R: [], G: [] };
    var unknown = [], notLegal = [], wrong = [];
    entries.forEach(function (e) {
      var k = e.name.toLowerCase();
      var basic = BASIC[k];
      if (basic) {
        var bcol = e.color || basic;
        if (e.color && e.color !== basic) wrong.push({ name: e.name, got: e.color, card: basic });
        for (var b = 0; b < e.qty; b++) packs[bcol].push({ name: e.name, img: '', sm: '' });
        return;
      }
      /* la lista puede venir con el nombre en tu idioma: se traduce al inglés */
      var c = byName[k] || (alias && alias[k] ? byName[alias[k]] : null);
      if (!c) { unknown.push(e.name); return; }
      /* a partir de aquí manda el nombre inglés: es la clave del pool */
      k = String(c.name || '').toLowerCase();
      if (!legal[k]) { notLegal.push(c.name); return; }
      var ci = (c.ci || [])[0];
      if (e.color && e.color !== ci) { wrong.push({ name: c.name, got: e.color, card: ci }); return; }
      var col = e.color || ci;
      if (!col) { notLegal.push(c.name); return; }
      for (var i = 0; i < e.qty; i++) packs[col].push({ name: c.name, img: c.img || '', sm: c.sm || c.img || '' });
    });

    var problems = [], total = 0;
    unknown.forEach(function (n) {
      problems.push((FR ? 'Pas dans ' : (ES ? 'No está en ' : 'Not in ')) + code.toUpperCase() + ': «' + n + '»');
    });
    notLegal.forEach(function (n) {
      problems.push('«' + n + '» ' + (FR ? 'n’est pas une carte monocolore légale du set.' : (ES ? 'no es una carta monocolor legal del set.' : 'is not a legal single-colour card of the set.')));
    });
    wrong.forEach(function (w) {
      problems.push('«' + w.name + '» ' + (FR ? 'est de couleur ' : (ES ? 'es de color ' : 'is ')) + COLOR_NAME[w.card] +
        (FR ? ' et est listé sous ' : (ES ? ' y va en ' : ' and is listed under ')) + COLOR_NAME[w.got] + '.');
    });
    COLORS.forEach(function (c) {
      var list = packs[c], seen = {}, reps = [];
      list.forEach(function (x) {
        var k = x.name.toLowerCase();
        if (BASIC[k]) return;                 /* las básicas sí se repiten: hasta 8 por sobre */
        if (seen[k]) { if (reps.indexOf(x.name) < 0) reps.push(x.name); } else seen[k] = 1;
      });
      if (reps.length) problems.push(COLOR_NAME[c] + (FR ? ' : doublons ' : (ES ? ': repetidas ' : ': repeated ')) + reps.map(function (n) { return '«' + n + '»'; }).join(', '));
      total += list.length;
      if (list.length !== PER) problems.push(COLOR_NAME[c] + ': ' + list.length + '/' + PER + (FR ? ' cartes.' : (ES ? ' cartas.' : ' cards.')));
    });

    return { ok: problems.length === 0, packs: packs, problems: problems, total: total,
      counts: { W: packs.W.length, U: packs.U.length, B: packs.B.length, R: packs.R.length, G: packs.G.length },
      set: code, name: FR ? 'Liste collée' : (ES ? 'Lista pegada' : 'Pasted list'), lang: FR ? 'fr' : (ES ? 'es' : 'en') };
  }

  /* nombre localizado (el de la carta de verdad) → nombre inglés del pool */
  function aliasFor(pool, code) {
    var L = '';
    try { L = (typeof cLang === 'function') ? cLang() : ''; } catch (e) { L = ''; }
    L = String(L || 'en').slice(0, 2).toLowerCase();
    if (L === 'en' || typeof window.fetchLocSet !== 'function') return Promise.resolve(null);
    return window.fetchLocSet(L, code).then(function (map) {
      if (!map) return null;
      var a = {};
      (pool || []).forEach(function (c) {
        var e = map[String((c && c.name) || '').toLowerCase()];
        if (e && e.name && e.name !== c.name) a[String(e.name).toLowerCase()] = String(c.name).toLowerCase();
      });
      return Object.keys(a).length ? a : null;
    }, function () { return null; });
  }

  function check(text, setCode) {
    var entries = entriesOf(text);
    if (!entries.length) return Promise.reject(new Error(FR ? 'Aucune carte dans la liste.' : (ES ? 'No hay cartas en la lista.' : 'There are no cards in the list.')));
    var code = String(setCode || '').trim().toLowerCase();
    if (!/^[a-z0-9]{2,8}$/.test(code)) return Promise.reject(new Error(FR ? 'Tapez le code du set (par exemple fdn).' : (ES ? 'Escribe el código del set (por ejemplo fdn).' : 'Type the set code (for example fdn).')));
    if (!window.HeraldCache) return Promise.reject(new Error(FR ? 'Impossible de charger le set.' : (ES ? 'No se pudo cargar el set.' : 'Could not load the set.')));
    return window.HeraldCache.loadSetCards(code, {
      offline: FR ? 'Pas de connexion à Scryfall. Vérifiez votre connexion.' : (ES ? 'Sin conexión con Scryfall. Revisa tu conexión.' : 'No connection to Scryfall. Check your connection.'),
      empty: FR ? 'Scryfall n’a renvoyé aucune carte pour ce set.' : (ES ? 'Scryfall no devolvió cartas de ese set.' : 'Scryfall returned no cards for that set.'),
      load: FR ? 'Impossible de charger le set.' : (ES ? 'No se pudo cargar el set.' : 'Could not load the set.')
    }).then(function (pool) {
      return aliasFor(pool, code).then(function (a) { return report(entries, pool, code, a); });
    });
  }

  /* ---------- panel en el editor ---------- */
  var last = null;

  function boxHtml() {
    return '<h3>' + (FR ? 'Vérifier une liste' : (ES ? 'Comprobar una lista' : 'Check a list')) + '</h3>' +
      '<p class="mu xs" style="margin:4px 0 8px">' +
      (FR ? 'Collez les 100 cartes, une par ligne, avec la couleur devant (« W - Nom ») ou sans. Le nom fonctionne en anglais ou dans votre langue. Comparé aux cartes légales du set.'
          : (ES ? 'Pega las 100 cartas, una por línea, con el color delante («W - Nombre») o sin él. Vale el nombre en inglés o en tu idioma. Se compara con las cartas legales del set.'
          : 'Paste the 100 cards, one per line, with the colour first (“W - Name”) or without it. Names work in English or in your language. It is compared with the set’s legal cards.')) +
      '</p>' +
      '<textarea id="ccCheckText" rows="8" spellcheck="false" autocomplete="off" ' +
        'placeholder="W - Llanura — Plains&#10;W - Angel of Vitality&#10;…" ' +
        'style="width:100%;font:12px/1.5 ui-monospace,monospace;resize:vertical"></textarea>' +
      '<div class="row tight" style="margin-top:8px;align-items:center">' +
        '<input id="ccCheckSet" maxlength="8" autocomplete="off" placeholder="fdn" style="width:90px" ' +
          'aria-label="' + (FR ? 'Set' : (ES ? 'Set' : 'Set')) + '">' +
        '<button class="btn" type="button" id="ccCheckRun">' + (FR ? 'Vérifier' : (ES ? 'Comprobar' : 'Check')) + '</button>' +
        '<button class="btn sec sm" type="button" id="ccCheckLoad" style="display:none">' +
          (FR ? 'Charger dans l’éditeur' : (ES ? 'Cargar en el editor' : 'Load in the editor')) + '</button>' +
        '<span class="mu xs">' + (FR ? 'Un set : cinq boosters de 20 cartes' : (ES ? 'Un set: cinco sobres de 20 cartas' : 'One set: five packs of 20 cards')) + '</span>' +
      '</div>' +
      '<div id="ccCheckOut" style="margin-top:8px"></div>';
  }

  function say(html, bad) {
    var out = document.getElementById('ccCheckOut');
    if (!out) return;
    out.innerHTML = html;
    out.style.color = bad ? '#e0563f' : '';
  }

  function show(res) {
    last = res;
    var load = document.getElementById('ccCheckLoad');
    if (load) load.style.display = res.ok ? '' : 'none';
    if (res.ok) {
      say('<b>' + (FR ? 'Liste valide' : (ES ? 'Lista válida' : 'Valid list')) + ':</b> ' + res.total + ' ' +
        (FR ? 'cartes, 20 par couleur.' : (ES ? 'cartas, 20 por color.' : 'cards, 20 per colour.')) + ' ' + res.set.toUpperCase());
      return;
    }
    var head = '<b>' + (FR ? 'Problèmes' : (ES ? 'Faltan cosas' : 'Problems')) + ':</b> ' + res.total + ' ' +
      (FR ? 'cartes lues (' : (ES ? 'cartas leídas (' : 'cards read (')) +
      COLORS.map(function (c) { return c + ' ' + res.counts[c]; }).join(' · ') + ').';
    say(head + '<ul style="margin:6px 0 0 18px;padding:0">' +
      res.problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>', true);
  }

  function run() {
    var ta = document.getElementById('ccCheckText');
    var setEl = document.getElementById('ccCheckSet');
    var set = setEl && setEl.value ? setEl.value : (window.__capColl && window.__capColl.current ? window.__capColl.current().set : '');
    say(FR ? 'Lecture de la liste…' : (ES ? 'Leyendo la lista…' : 'Reading the list…'));
    var load = document.getElementById('ccCheckLoad');
    if (load) load.style.display = 'none';
    check(ta ? ta.value : '', set).then(show).catch(function (e) {
      say(esc((e && e.message) || e), true);
    });
  }

  function wire(text) {
    var setEl = document.getElementById('ccCheckSet');
    try { if (setEl) setEl.value = (window.__capColl && window.__capColl.current) ? window.__capColl.current().set : ''; } catch (e) {}
    var ta = document.getElementById('ccCheckText');
    if (ta && text) ta.value = text;
    document.getElementById('ccCheckRun').addEventListener('click', run);
    document.getElementById('ccCheckLoad').addEventListener('click', function () {
      if (!last || !last.ok || !window.__capColl || !window.__capColl.loadShared) return;
      window.__capColl.loadShared(last).then(function () {
        say(FR ? 'Liste chargée dans l’éditeur. Appuyez sur “Enregistrer la collection” pour la garder.' : (ES ? 'Lista cargada en el editor. Pulsa «Guardar colección» para conservarla.' : 'List loaded in the editor. Press “Save collection” to keep it.'));
      });
    });
  }
  function insert() {
    if (document.getElementById('ccCheck')) return;
    var saved = document.getElementById('ccSaved');
    if (!saved) return;
    var owner = saved.closest('.panel') || saved.parentNode;
    if (!owner) return;
    var box = document.createElement('div');
    box.className = 'panel flat';
    box.id = 'ccCheck';
    box.style.marginTop = '12px';
    box.innerHTML = boxHtml();
    owner.appendChild(box);
    wire('');
  }

  function mount() {
    insert();
    /* el idioma de la web cambia sin recargar: el panel se vuelve a escribir */
    var prev = window.onLangChange;
    window.onLangChange = function () {
      /* el texto se lee antes: el editor se vuelve a montar y se lleva el panel */
      var ta = document.getElementById('ccCheckText');
      var txt = ta ? ta.value : '';
      var r = typeof prev === 'function' ? prev.apply(this, arguments) : undefined;
      ES = String(document.documentElement.lang || 'es').slice(0, 2) !== 'en';
      FR = String(document.documentElement.lang || 'es').slice(0, 2) === 'fr';
      last = null;
      /* el editor se vuelve a montar: el panel se rehace después, con su texto */
      setTimeout(function () {
        var box = document.getElementById('ccCheck');
        if (!box) { insert(); box = document.getElementById('ccCheck'); }
        if (!box) return;
        box.innerHTML = boxHtml();
        wire(txt);
      }, 0);
      return r;
    };
  }
  var sec = document.getElementById('sobres');
  if (sec) new MutationObserver(function () { if (!document.getElementById('ccCheck')) insert(); }).observe(sec, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  addEventListener('load', mount);

  window.__heraldCheck = { parse: entriesOf, report: report, check: check, aliasFor: aliasFor };
})();
