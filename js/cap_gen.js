/* Generador de colecciones del Heraldo dentro del tablero (capa `cap-gen`, 3 dic 2026).
   Recupera lo que hacía la pestaña «Generador» de la antigua herald.html: cargar un set
   de Scryfall, montar los cinco sobres de 20 cartas (8 tierras básicas + 8 criaturas +
   4 hechizos) y guardar la colección en `captain_tcg_db` · `kv` → `collections`, la
   misma base que lee `cap_setup` para ofrecer los sobres en «Preparar partida».
   Solo actúa en Heraldo (`FORMAT === 'captain'`; en `Herald/` lo fija el build): en los demás
   formatos la sección se va del DOM. */
(function () {
  var sec = document.getElementById('generador');
  if (typeof FORMAT === 'undefined' || FORMAT !== 'captain') {
    if (sec && sec.parentNode) sec.parentNode.removeChild(sec);
    return;
  }
  if (!sec) return;

  var COLORS = ['W', 'U', 'B', 'R', 'G'];
  var CNAME = { W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde' };
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  var PACK_CREATURES = 8, PACK_SPELLS = 4, PACK_LANDS = 8;
  var IDB_NAME = (window.__CAPTAIN_ONLY === true) ? 'herald_tcg_db' : 'captain_tcg_db', IDB_STORE = 'kv';
  var _db = null, pool = null, poolSet = '', lastPacks = null, busy = false;

  var TX = {
    es: { nav: 'Generador', title: 'Generador de colecciones',
      lede: 'Carga una expansión principal (premier set), monta los cinco sobres de 20 cartas (uno por color) y guárdalos: la colección sale luego en «Preparar partida», como las de siempre.',
      setLbl: 'Set principal (Scryfall)', load: 'Cargar set', smart: 'Sobres equilibrados',
      smartTip: 'Reparte la curva de coste, limita raras, asegura interacción y candidatas a heraldo',
      langLbl: 'Idioma', status0: 'Elige una expansión principal y pulsa «Cargar set»: el pool se pide a Scryfall.',
      five: 'Generar 5 sobres (100 cartas)', one: 'Un sobre al azar (20)', save: 'Guardar colección',
      savedT: 'Colecciones guardadas',
      savedP: 'Se guardan en este navegador y son las que ofrece «Preparar partida» al empezar. También puedes traer una colección exportada en JSON.',
      import: 'Importar colección (JSON)', noSaved: 'Sin colecciones guardadas todavía.',
      loadOne: 'Cargar', exportJ: 'Exportar JSON', del: 'Borrar', cards: '{n} cartas',
      loading: 'Cargando el set…', loadFail: 'No se pudo cargar: {e}',
      needSet: 'Carga primero un set.', fiveDone: 'Cinco sobres listos: 100 cartas, 20 por color ({s}).',
      oneDone: 'Un sobre de {c}: 20 cartas.',
      saveFirst: 'Genera primero los sobres.', savedOk: 'Guardada «{n}» ({t} cartas, 20 por color). Ya sale en «Preparar partida».',
      saveFail: 'No se pudo guardar: {e}', exported: 'Exportada «{n}».', imported: 'Importada «{n}».',
      importFail: 'Error al importar: {e}', readFail: 'No se pudo leer el archivo.', badJson: 'JSON inválido: falta el campo packs.', importedName: 'Colección importada',
      missPack: 'Falta el paquete {c}.', notValid: 'Código de set no válido.', theList: '«The List» (PLST) mezcla sets y no es una colección válida.',
      noLegal: 'Ese set no tiene cartas legales de un solo color con esos filtros.',
      poolLine: '{s} · {n} cartas legales', deleted: 'Borrada «{n}».', loadedCol: '«{n}» cargada arriba.',
      statCre: 'criaturas', statSpl: 'hechizos', statCurve: 'Curva de criaturas', statInter: 'interacción',
      statAvg: 'coste medio', statHerald: 'candidatas a heraldo', reroll: 'Repetir este sobre',
      notPremier: '«{s}» no es una expansión principal. Heraldo solo admite premier sets: expansiones y sets core. No valen Masters, Commander, Jumpstart, Secret Lair, The List ni mini-sets como Aftermath.',
      offline: 'sin conexión con Scryfall. Revisa tu conexión y vuelve a intentarlo.',
      empty: 'Scryfall no devolvió cartas de ese set.' },
    en: { nav: 'Pack generator', title: 'Collection generator',
      lede: 'Load a premier set, build the five 20-card packs (one per colour) and save the collection: it then shows up in “Set up game”, like the old ones.',
      setLbl: 'Premier set (Scryfall)', load: 'Load set', smart: 'Balanced packs',
      smartTip: 'Spreads the cost curve, caps rares, and makes sure there is interaction and herald candidates',
      langLbl: 'Language', status0: 'Pick a premier set and press “Load set”: the pool comes from Scryfall.',
      five: 'Generate 5 packs (100 cards)', one: 'One random pack (20)', save: 'Save collection',
      savedT: 'Saved collections',
      savedP: 'They are kept in this browser and are the ones “Set up game” offers. You can also bring in a collection exported as JSON.',
      import: 'Import collection (JSON)', noSaved: 'No saved collections yet.',
      loadOne: 'Load', exportJ: 'Export JSON', del: 'Delete', cards: '{n} cards',
      loading: 'Loading the set…', loadFail: 'Could not load: {e}',
      needSet: 'Load a set first.', fiveDone: 'Five packs ready: 100 cards, 20 per colour ({s}).',
      oneDone: 'One {c} pack: 20 cards.',
      saveFirst: 'Generate the packs first.', savedOk: 'Saved “{n}” ({t} cards, 20 per colour). It now shows up in “Set up game”.',
      saveFail: 'Could not save: {e}', exported: 'Exported “{n}”.', imported: 'Imported “{n}”.',
      importFail: 'Import error: {e}', readFail: 'Could not read the file.', badJson: 'Invalid JSON: the packs field is missing.', importedName: 'Imported collection',
      missPack: 'Pack {c} is missing.', notValid: 'Set code not valid.', theList: '“The List” (PLST) mixes sets and is not a valid collection.',
      noLegal: 'That set has no legal single-colour cards with those filters.',
      poolLine: '{s} · {n} legal cards', deleted: 'Deleted “{n}”.', loadedCol: '“{n}” loaded above.',
      statCre: 'creatures', statSpl: 'spells', statCurve: 'Creature curve', statInter: 'interaction',
      statAvg: 'average cost', statHerald: 'herald candidates', reroll: 'Reroll this pack',
      notPremier: '“{s}” is not a premier set. Herald only allows premier sets: expansions and core sets. Masters, Commander, Jumpstart, Secret Lair, The List and mini-sets such as Aftermath are not allowed.',
      offline: 'no connection to Scryfall. Check your connection and try again.',
      empty: 'Scryfall returned no cards for that set.' },
    fr: { nav: 'Générateur', title: 'Générateur de collections',
      lede: 'Chargez une extension principale, composez les cinq paquets de 20 cartes (un par couleur) et enregistrez la collection : elle apparaît ensuite dans « Préparer la partie ».',
      setLbl: 'Extension principale (Scryfall)', load: 'Charger le set', smart: 'Paquets équilibrés',
      smartTip: 'Répartit la courbe de coût, limite les rares, assure l’interaction et les candidats héraut',
      langLbl: 'Langue', status0: 'Choisissez une extension principale et appuyez sur « Charger le set » : le pool vient de Scryfall.',
      five: 'Générer 5 paquets (100 cartes)', one: 'Un paquet au hasard (20)', save: 'Enregistrer la collection',
      savedT: 'Collections enregistrées',
      savedP: 'Elles restent dans ce navigateur et c’est elles que propose « Préparer la partie ». Vous pouvez aussi importer une collection exportée en JSON.',
      import: 'Importer une collection (JSON)', noSaved: 'Aucune collection enregistrée.',
      loadOne: 'Charger', exportJ: 'Exporter JSON', del: 'Supprimer', cards: '{n} cartes',
      loading: 'Chargement du set…', loadFail: 'Impossible de charger : {e}',
      needSet: 'Chargez d’abord un set.', fiveDone: 'Cinq paquets prêts : 100 cartes, 20 par couleur ({s}).',
      oneDone: 'Un paquet {c} : 20 cartes.',
      saveFirst: 'Générez d’abord les paquets.', savedOk: '« {n} » enregistrée ({t} cartes, 20 par couleur). Elle apparaît dans « Préparer la partie ».',
      saveFail: 'Impossible d’enregistrer : {e}', exported: '« {n} » exportée.', imported: '« {n} » importée.',
      importFail: 'Erreur d’importation : {e}', readFail: 'Impossible de lire le fichier.', badJson: 'JSON invalide : le champ packs manque.', importedName: 'Collection importée',
      missPack: 'Le paquet {c} manque.', notValid: 'Code de set invalide.', theList: '« The List » (PLST) mélange des sets et n’est pas une collection valide.',
      noLegal: 'Ce set n’a pas de cartes légales d’une seule couleur avec ces filtres.',
      poolLine: '{s} · {n} cartes légales', deleted: '« {n} » supprimée.', loadedCol: '« {n} » chargée ci-dessus.',
      statCre: 'créatures', statSpl: 'sorts', statCurve: 'Courbe des créatures', statInter: 'interaction',
      statAvg: 'coût moyen', statHerald: 'candidats héraut', reroll: 'Refaire ce paquet',
      notPremier: '« {s} » n’est pas une extension principale. Héraut n’admet que les premier sets : extensions et sets core. Masters, Commander, Jumpstart, Secret Lair, The List et les mini-sets comme Aftermath sont exclus.',
      offline: 'pas de connexion à Scryfall. Vérifiez votre connexion et réessayez.',
      empty: 'Scryfall n’a renvoyé aucune carte pour ce set.' }
  };
  var lang = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
  if (!TX[lang]) lang = 'es';

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function colorName(c) {
    try { return t('color.' + c); } catch (e) { return CNAME[c] || c; }
  }
  function status(msg, bad) {
    var s = el('hgenStatus');
    if (!s) return;
    s.textContent = msg || '';
    s.className = 'hgen-status' + (bad ? ' err' : '');
  }
  function savedStatus(msg, bad) {
    var s = el('hgenSavedStatus');
    if (!s) return;
    s.textContent = msg || '';
    s.className = 'hgen-status' + (bad ? ' err' : '');
  }

  /* ---------- IndexedDB: la misma base que herald.html y cap_setup ---------- */
  function idbOpen() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (res, rej) {
      try {
        var req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = function (e) { _db = e.target.result; res(_db); };
        req.onerror = function (e) { rej(e.target.error || e); };
      } catch (e) { rej(e); }
    });
  }
  function idbGet(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var r = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
          r.onsuccess = function () { res(r.result); };
          r.onerror = function () { rej(r.error); };
        } catch (e) { rej(e); }
      });
    });
  }
  function idbSet(key, value) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var r = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
          r.onsuccess = function () { res(); };
          r.onerror = function () { rej(r.error); };
        } catch (e) { rej(e); }
      });
    });
  }
  function getCollections() {
    return idbGet('collections').then(function (v) { return Array.isArray(v) ? v : []; });
  }
  function setCollections(arr) { return idbSet('collections', arr); }
  /* la pantalla de preparación cachea la lista al abrirse: se le pide recargarla */
  function pokeSetup() {
    try { if (window.__capSetup && window.__capSetup.resetExt) window.__capSetup.resetExt(); } catch (e) {}
  }

  /* ---------- pool legal del formato ---------- */
  function basicCard(color) {
    var name = BASIC[color], img = '', sm = '';
    try {
      if (typeof cardFor === 'function') {
        var c = cardFor(name);
        if (c && c.img) { img = c.img; sm = c.sm || c.img; }
      }
      if (!img && typeof BASIC_CACHE !== 'undefined' && BASIC_CACHE[color]) {
        img = BASIC_CACHE[color].img || ''; sm = BASIC_CACHE[color].sm || img;
      }
    } catch (e) {}
    return { name: name, type: 'Basic Land — ' + name, land: true, basic: true,
      ci: [color], cmc: 0, mana: '', img: img, sm: sm };
  }
  /* Cartas del set: primero la caché local (`effectcraft/cache/<set>.json`, la misma
     que usa el desafío del día), que carga sin conexión; si falta, se pide a Scryfall.
     Un fallo de red se dice en tu idioma, no con el texto inglés del navegador. */
  /* Las cinco piezas (aviso de red, caché del set y sonda de conexión) viven
     en `js/herald_cache.js`: el editor de colecciones y el desafío del día
     usan las mismas, así que aquí solo quedan los avisos ya traducidos. */
  function tc(k) { return (TX[lang] || TX.es)[k]; }
  function L(k, v) {
    var s = (TX[lang] || TX.es)[k] || (TX.es[k] || k);
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return (v && v[n] != null) ? String(v[n]) : m; });
  }
  function HC() {
    if (!window.HeraldCache) throw new Error(tc('offline'));
    return window.HeraldCache;
  }
  function netMsg(e) { return HC().netMsg(e, tc('offline')); }
  function loadSetCards(code) {
    return HC().loadSetCards(code, { offline: tc('offline'), empty: tc('empty') });
  }
  async function loadPool() {
    var code = String((el('hgenSet') && el('hgenSet').value) || 'fdn').trim().toLowerCase();
    if (!/^[a-z0-9]{2,8}$/.test(code)) throw new Error(tc('notValid'));
    if (code === 'plst') throw new Error(tc('theList'));
    /* Heraldo solo juega expansiones principales (premier sets). */
    if (window.__heraldIsPremier && !window.__heraldIsPremier(code)) {
      throw new Error((TX[lang] || TX.es).notPremier.replace('{s}', code.toUpperCase()));
    }
    var q = 'game:paper set:' + code;
    /* las básicas no vienen del set: su arte sale de la caché del tablero */
    var basics = (typeof ensureBasics === 'function')
      ? ensureBasics().catch(function () {}) : Promise.resolve();
    var list = await loadSetCards(code);
    await basics;
    var out = (list || []).filter(function (c) {
      if (!c || !c.name) return false;
      if (c.land) return false;                 /* las tierras del sobre son básicas */
      if (String(c.set || '').toLowerCase() !== code) return false;  /* mismo símbolo de colección */
      if (Array.isArray(c.promo_types) && c.promo_types.indexOf('thelist') >= 0) return false;
      var ci = c.ci || [];
      if (ci.length !== 1) return false;        /* monocolor: fuera incoloras y multicolor */
      /* sagas y planeswalkers son cartas legales del formato: entran como cualquier otra */
      return true;
    });
    /* una sola versión de cada carta: las variantes (arte alternativo, showcase) no cuentan dos veces */
    var seenNames = {};
    out = out.filter(function (c) {
      var k = String(c.name).toLowerCase();
      if (seenNames[k]) return false;
      seenNames[k] = 1; return true;
    });
    if (!out.length) throw new Error(tc('noLegal'));
    pool = out; poolSet = code;
    var by = COLORS.map(function (c) {
      return c + ' ' + out.filter(function (x) { return (x.ci || [])[0] === c; }).length;
    }).join(' · ');
    status(L('poolLine', { s: code.toUpperCase(), n: out.length }) + ' (' + by + ')');
    el('hgenFive').disabled = false; el('hgenOne').disabled = false;
    return out;
  }

  /* ---------- sobres ---------- */
  function shuffle(a) {
    var b = a.slice();
    for (var i = b.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = b[i]; b[i] = b[j]; b[j] = t;
    }
    return b;
  }
  function pickDistinct(arr, n) {
    var copy = arr.slice(), out = [], seen = {};
    while (out.length < n && copy.length) {
      var c = copy.splice(Math.floor(Math.random() * copy.length), 1)[0];
      if (!c || seen[c.name]) continue;
      seen[c.name] = 1; out.push(c);
    }
    return out;
  }
  /* >>> criterio de sobres
     Un sobre de 20 = 8 básicas + 12 hechizos (8 criaturas + 4 no criatura). En vez de sortear a ciegas:
       · curva: criaturas repartidas por coste (2 de ≤2, 2 de 3, 2 de 4, 1 de 5+ y una libre ≤4);
       · rareza: se sortea con peso (común > infrecuente > rara > mítica), con tope de 2 raras/míticas
         y 1 mítica por sobre;
       · calidad: las criaturas con buen cuerpo/habilidades para su coste pesan más que las vainilla caras;
       · interacción: al menos 1 hechizo de quitar/contrarrestar y 1 de valor (robar, fichas, contadores);
       · heraldo: al menos 2 criaturas de coste ≥3 con habilidad, candidatas a heraldo;
       · sin repetidas y con topes de auras, equipo y defensores. */
  var RW = { common: 1, uncommon: 0.8, rare: 0.5, mythic: 0.3 };
  var RE_REMOVAL = /destroy target|exile target|damage to (?:any target|target|each)|gets? -\d+\/-\d+|fights? target|counter target|return target (?:creature|nonland permanent|permanent)[^.]{0,60}(?:owner'?s hand|top of)/;
  var RE_VALUE = /draw (?:a|two|three|\d+) cards?|create (?:a|an|one|two|three|\d+)[^.]{0,60}token|\+1\/\+1 counter|search your library for (?:a|up to)[^.]{0,30}land|scry \d|you gain \d+ life/;
  var TOP = { rm: 2, mythic: 1, aura: 1, equip: 1, defender: 1 };
  function txt(c) { return String(c.en || c.oracle || '').toLowerCase(); }
  function nKw(c) { return (c.kw || []).length; }
  function hasKw(c, k) { return (c.kw || []).indexOf(k) >= 0; }
  function isRM(c) { return c.rarity === 'rare' || c.rarity === 'mythic'; }
  function isAura(c) { return /\baura\b/i.test(c.type || ''); }
  function isEquip(c) { return /equipment/i.test(c.type || ''); }
  function isRemoval(c) { return !c.creature && RE_REMOVAL.test(txt(c)); }
  function isValue(c) { return !c.creature && RE_VALUE.test(txt(c)); }
  function isStar(c) { return !!c.creature && (c.cmc || 0) >= 3 && (nKw(c) > 0 || txt(c).length > 20); }
  function quality(c) {
    var t = txt(c), cmc = c.cmc || 0, q;
    if (c.creature) {
      q = ((c.pow || 0) + (c.tou || 0)) * 0.6 + nKw(c) * 1.2 + (t.length > 20 ? 0.8 : 0) - cmc * 1.1;
      if (hasKw(c, 'defender')) q -= 2;
    } else {
      q = (RE_REMOVAL.test(t) ? 2.5 : 0) + (RE_VALUE.test(t) ? 1.5 : 0) - Math.max(0, cmc - 4)
        - (isAura(c) ? 1.5 : 0) - (/\{x\}/i.test(c.mana || '') ? 1 : 0);
    }
    return q;
  }
  function weightOf(c) {
    return (RW[c.rarity] || 1) * Math.exp(Math.max(-6, Math.min(6, quality(c))) / 3);
  }
  function pickWeighted(list) {
    if (!list.length) return null;
    var tot = list.reduce(function (s, c) { return s + weightOf(c); }, 0), r = Math.random() * tot;
    for (var i = 0; i < list.length; i++) { r -= weightOf(list[i]); if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  /* el motor nuevo (`js/pack_ai.js`) manda; si no está, queda este criterio */
  function smartSpells(cards, seed) {
    var AI = window.__packAI;
    if (AI && typeof AI.buildPack === 'function') {
      return AI.buildPack(cards, { seedCards: seed || [] });
    }
    return legacySmartSpells(cards, seed);
  }
  function legacySmartSpells(cards, seed) {
    /* `seed`: cartas que ya están en el sobre (el editor completa lo que falta respetando lo elegido) */
    var picked = (seed || []).slice();
    function cnt(fn) { return picked.filter(fn).length; }
    function capsOk(c) {
      var rm = picked.filter(isRM).length;
      if (isRM(c) && rm >= TOP.rm) return false;
      if (c.rarity === 'mythic' && picked.some(function (x) { return x.rarity === 'mythic'; }) && TOP.mythic <= 1) return false;
      if (isAura(c) && picked.filter(isAura).length >= TOP.aura) return false;
      if (isEquip(c) && picked.filter(isEquip).length >= TOP.equip) return false;
      if (c.creature && hasKw(c, 'defender') && picked.filter(function (x) { return x.creature && hasKw(x, 'defender'); }).length >= TOP.defender) return false;
      return true;
    }
    var seeded = picked.slice();
    var LIMIT = PACK_CREATURES + PACK_SPELLS;
    function take(n, extra) {
      n = Math.min(n, LIMIT - picked.length);      /* nunca pasa de 12 hechizos, ni con semilla */
      var got = 0;
      for (var i = 0; i < n; i++) {
        var avail = cards.filter(function (c) { return picked.indexOf(c) < 0 && capsOk(c) && (!extra || extra(c)); });
        var c = pickWeighted(avail);
        if (!c) break;
        picked.push(c); got++;
      }
      return got;
    }
    var nCre = function () { return picked.filter(function (c) { return c.creature; }).length; };
    /* curva de criaturas */
    [[0, 2, 2], [3, 3, 2], [4, 4, 2], [5, 7, 1]].forEach(function (b) {
      var inB = function (c) { return c.creature && (c.cmc || 0) >= b[0] && (c.cmc || 0) <= b[1]; };
      take(Math.max(0, b[2] - cnt(inB)), inB);
    });
    take(PACK_CREATURES - nCre(), function (c) { return c.creature && (c.cmc || 0) <= 4; });
    take(PACK_CREATURES - nCre(), function (c) { return c.creature; });
    /* hechizos: interacción, valor y el resto */
    if (!cnt(isRemoval)) take(1, isRemoval);
    if (!cnt(isValue)) take(1, isValue);
    take(PACK_SPELLS - cnt(function (c) { return !c.creature; }), function (c) { return !c.creature; });
    /* si el set no tiene bastantes criaturas o hechizos, se completa con lo que haya */
    take(PACK_CREATURES + PACK_SPELLS - picked.length);
    /* candidatas a heraldo: al menos dos criaturas de coste ≥3 con habilidad */
    var guard = 3;
    while (picked.filter(isStar).length < 2 && guard-- > 0) {
      var extra = cards.filter(function (c) { return picked.indexOf(c) < 0 && isStar(c) && capsOk(c); });
      var weak = picked.filter(function (c) { return c.creature && !isStar(c) && seeded.indexOf(c) < 0; })
        .sort(function (a, b) { return quality(a) - quality(b); })[0];
      var cand = pickWeighted(extra);
      if (!cand || !weak) break;
      picked.splice(picked.indexOf(weak), 1, cand);
    }
    return picked;
  }
  function packStats(list) {
    var sp = list.filter(function (c) { return !c.land; });
    var cur = [0, 0, 0, 0];
    sp.filter(function (c) { return c.creature; }).forEach(function (c) {
      var m = c.cmc || 0; cur[m <= 2 ? 0 : m === 3 ? 1 : m === 4 ? 2 : 3]++;
    });
    var r = { common: 0, uncommon: 0, rare: 0, mythic: 0 };
    sp.forEach(function (c) { r[c.rarity] = (r[c.rarity] || 0) + 1; });
    var avg = sp.length ? sp.reduce(function (s, c) { return s + (c.cmc || 0); }, 0) / sp.length : 0;
    return { creatures: sp.filter(function (c) { return c.creature; }).length, spells: sp.filter(function (c) { return !c.creature; }).length,
      curve: cur, rar: r, interaction: sp.filter(isRemoval).length, stars: sp.filter(isStar).length, avg: avg };
  }
  /* el editor de colecciones usa este mismo criterio para completar un sobre */
  window.__heraldCriteria = { smartSpells: smartSpells, packStats: packStats, isRemoval: isRemoval, isValue: isValue, isStar: isStar,
    PACK_CREATURES: PACK_CREATURES, PACK_SPELLS: PACK_SPELLS, ai: function () { return window.__packAI || null; } };
  /* <<< criterio de sobres */

  function smartOn() { var b = el('hgenSmart'); return !b || b.checked; }
  function packFor(color) {
    var cards = (pool || []).filter(function (c) { return (c.ci || [])[0] === color; });
    if (!cards.length) throw new Error('El set no tiene cartas legales de ' + colorName(color) + '.');
    var spells;
    if (smartOn()) {
      spells = smartSpells(cards);
      spells.sort(function (a, b) { return (a.cmc || 0) - (b.cmc || 0) || String(a.name).localeCompare(String(b.name)); });
    } else {
      var creatures = cards.filter(function (c) { return !!c.creature; });
      var others = cards.filter(function (c) { return !c.creature; });
      spells = pickDistinct(creatures, PACK_CREATURES).concat(pickDistinct(others, PACK_SPELLS));
      while (spells.length < PACK_CREATURES + PACK_SPELLS) {
        var extra = cards.filter(function (c) { return spells.indexOf(c) < 0; });
        spells.push(extra.length ? extra[Math.floor(Math.random() * extra.length)] : cards[Math.floor(Math.random() * cards.length)]);
      }
      spells = shuffle(spells);
    }
    var lands = [];
    for (var i = 0; i < PACK_LANDS; i++) lands.push(basicCard(color));
    return lands.concat(spells.slice(0, PACK_CREATURES + PACK_SPELLS));
  }

  /* ---------- pintura ---------- */
  function tile(c) {
    var img = c.img || c.sm || '';
    var nm = c.printed_name || c.name || '';
    return '<div class="hgen-tile">' +
      (img ? '<img src="' + esc(img) + '" loading="lazy" alt="' + esc(nm) + '">' : '<span class="hgen-noart">' + esc(nm) + '</span>') +
      '<span class="nm">' + esc(nm) + '</span></div>';
  }
  function statLine(list) {
    var s = packStats(list);
    return '<div class="hgen-stat"><span>' + s.creatures + ' ' + L('statCre') + ' · ' + s.spells + ' ' + L('statSpl') + '</span>' +
      '<span>' + L('statCurve') + ': ≤2 ×' + s.curve[0] + ' · 3 ×' + s.curve[1] + ' · 4 ×' + s.curve[2] + ' · 5+ ×' + s.curve[3] + '</span>' +
      '<span>C ' + (s.rar.common || 0) + ' · U ' + (s.rar.uncommon || 0) + ' · R ' + (s.rar.rare || 0) + ' · M ' + (s.rar.mythic || 0) + '</span>' +
      '<span>' + L('statInter') + ' ' + s.interaction + '</span><span>' + L('statHerald') + ' ' + s.stars + '</span>' +
      '<span>' + L('statAvg') + ' ' + s.avg.toFixed(1) + '</span></div>';
  }
  function render(packs) {
    var wrap = el('hgenPacks');
    if (!wrap) return;
    var T = { reroll: L('reroll') };
    wrap.innerHTML = COLORS.filter(function (c) { return (packs[c] || []).length; }).map(function (col) {
      var list = packs[col] || [];
      return '<div class="hgen-pack"><h3><span class="hgen-dot ' + col + '"></span>' +
        esc(colorName(col)) + ' <span class="mu">(' + list.length + ')</span>' +
        '<button type="button" class="hgen-reroll" data-reroll="' + col + '" title="' + esc(T.reroll) + '" aria-label="' + esc(T.reroll) + '">🎲</button></h3>' +
        statLine(list) +
        '<div class="hgen-grid">' + list.map(tile).join('') + '</div></div>';
    }).join('');
    Array.prototype.forEach.call(wrap.querySelectorAll('button[data-reroll]'), function (b) {
      b.onclick = function () {
        var col = b.getAttribute('data-reroll');
        try { lastPacks[col] = packFor(col); } catch (e) { status((e && e.message) || String(e), true); return; }
        render(lastPacks);
      };
    });
  }

  /* ---------- guardar / exportar / importar ---------- */
  function trim(c) {
    /* se guarda una ficha completa: al jugar, `normCard` reconstruye la carta
       desde aquí y las sagas/planeswalkers conservan su texto y su lealtad. */
    var o = { name: c.name, oracle_text: c.oracle || c.oracle_text || '' };
    if (c.img || c.image_uris) {
      var im = c.image_uris || {};
      o.img = c.img || im.normal || '';
      o.sm = c.sm || im.small || o.img;
      if (o.img) o.image_uris = { normal: o.img, small: o.sm };
    }
    if (c.printed_name) o.printed_name = c.printed_name;
    if (c.type || c.type_line) o.type_line = c.type || c.type_line;
    if (c.ci || c.color_identity) o.color_identity = (c.ci || c.color_identity).slice();
    if (typeof c.cmc === 'number') o.cmc = c.cmc;
    if (c.mana || c.mana_cost) o.mana_cost = c.mana || c.mana_cost;
    if (c.loyalty != null) o.loyalty = c.loyalty;
    if (c.pow != null || c.power != null) o.power = String(c.pow != null ? c.pow : c.power);
    if (c.tou != null || c.toughness != null) o.toughness = String(c.tou != null ? c.tou : c.toughness);
    if (c.kw || c.keywords) o.keywords = (c.kw || c.keywords).slice();
    if (c.rarity) o.rarity = c.rarity;
    if (c.set) o.set = c.set;
    if (Array.isArray(c.card_faces)) o.card_faces = c.card_faces;
    else if (Array.isArray(c.faces)) {
      o.card_faces = c.faces.map(function (f) {
        return { name: f.name, type_line: f.type, oracle_text: f.oracle, mana_cost: f.mana,
          power: f.pow, toughness: f.tou, loyalty: f.loyalty, image_uris: f.img ? { normal: f.img } : undefined };
      });
    }
    return o;
  }
  function trimCollection(col) {
    if (!col || !col.packs) return col;
    var np = {};
    Object.keys(col.packs).forEach(function (k) {
      np[k] = (col.packs[k] || []).map(function (c) {
        return (c && typeof c === 'object') ? trim(c) : { name: String(c) };
      });
    });
    return { name: col.name, set: col.set, lang: col.lang || 'es', packs: np };
  }
  async function saveCollection() {
    if (!lastPacks) { savedStatus(L('saveFirst'), true); return; }
    var total = 0;
    var packs = {};
    COLORS.forEach(function (c) {
      packs[c] = (lastPacks[c] || []).map(trim);
      total += packs[c].length;
    });
    var entry = {
      name: 'Colección ' + String(poolSet || 'fdn').toUpperCase() + ' · ' + new Date().toLocaleDateString(),
      set: poolSet, lang: (el('hgenLang') && el('hgenLang').value) || 'es', packs: packs
    };
    try {
      var arr = (await getCollections()).map(trimCollection);
      arr.unshift(entry);
      await setCollections(arr);
      pokeSetup();
      try { if (window.__capColl && window.__capColl.reload) window.__capColl.reload(); } catch (e) {}
      savedStatus(L('savedOk', { n: entry.name, t: total }));
      renderSaved();
    } catch (e) {
      savedStatus(L('saveFail', { e: netMsg(e) }), true);
      console.error('cap-gen save', e);
    }
  }
  async function exportCollection(i) {
    var arr = await getCollections();
    var col = arr[i];
    if (!col) return;
    var blob = new Blob([JSON.stringify(col, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (col.name || 'coleccion').replace(/[^a-z0-9-_ ]/gi, '_') + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    savedStatus(L('exported', { n: col.name || col.set }));
  }
  function importFile(file) {
    if (!file) return Promise.resolve();
    return new Promise(function (done) {
    var reader = new FileReader();
    reader.onload = async function () {
      try {
        var col = JSON.parse(reader.result);
        if (!col || typeof col !== 'object' || !col.packs || typeof col.packs !== 'object') {
          throw new Error(L('badJson'));
        }
        COLORS.forEach(function (c) {
          if (!Array.isArray(col.packs[c])) throw new Error(L('missPack', { c: c }));
        });
        if (!col.name) col.name = L('importedName');
        col = trimCollection(col);
        var arr = await getCollections();
        arr.unshift(col);
        await setCollections(arr);
        pokeSetup();
        try { if (window.__capColl && window.__capColl.reload) window.__capColl.reload(); } catch (e) {}
        savedStatus(L('imported', { n: col.name }));
        renderSaved();
        toast(L('imported', { n: col.name }));
      } catch (e) {
        savedStatus(L('importFail', { e: (e && e.message) || e }), true);
        toast(L('importFail', { e: (e && e.message) || e }));
      }
      done();
    };
    reader.onerror = function () { savedStatus(L('readFail'), true); done(); };
    reader.readAsText(file);
    });
  }

  async function renderSaved() {
    var wrap = el('hgenList');
    if (!wrap) return;
    var arr = [];
    try { arr = await getCollections(); } catch (e) {}
    if (!arr.length) {
      wrap.innerHTML = '<p class="mu sm">' + esc(L('noSaved')) + '</p>';
      return;
    }
    wrap.innerHTML = arr.map(function (col, i) {
      var packs = col.packs || {};
      var total = Object.keys(packs).reduce(function (s, k) { return s + (packs[k] || []).length; }, 0);
      return '<div class="hgen-savedrow"><div class="hgen-savedinfo"><b>' + esc(col.name || col.set) +
        '</b><span class="mu xs">' + esc(String(col.set || '?').toUpperCase()) + ' · ' + esc(L('cards', { n: total })) + ' · ' +
        esc(Object.keys(packs).join(', ')) + '</span></div>' +
        '<div class="hgen-savedacts"><button type="button" class="btn sec" data-act="load" data-i="' + i + '">' + esc(L('loadOne')) + '</button>' +
        '<button type="button" class="btn sec" data-act="export" data-i="' + i + '">' + esc(L('exportJ')) + '</button>' +
        '<button type="button" class="btn sec" data-act="del" data-i="' + i + '">' + esc(L('del')) + '</button></div></div>';
    }).join('');
    Array.prototype.forEach.call(wrap.querySelectorAll('button[data-act]'), function (b) {
      b.onclick = async function () {
        var i = +b.getAttribute('data-i');
        var act = b.getAttribute('data-act');
        if (act === 'del') {
          var a = await getCollections();
          var gone = a.splice(i, 1)[0];
          await setCollections(a);
          pokeSetup();
          try { if (window.__capColl && window.__capColl.reload) window.__capColl.reload(); } catch (e) {}
          savedStatus(L('deleted', { n: (gone && gone.name) || (gone && gone.set) || '' }));
          renderSaved();
        } else if (act === 'export') {
          exportCollection(i);
        } else {
          var list = await getCollections();
          var col = list[i];
          if (!col) return;
          lastPacks = {};
          COLORS.forEach(function (c) {
            lastPacks[c] = (col.packs && col.packs[c]) || [];
          });
          poolSet = String(col.set || '').toLowerCase();
          render(lastPacks);
          el('hgenSave').disabled = false;
          savedStatus(L('loadedCol', { n: col.name || col.set }));
        }
      };
    });
  }

  /* ---------- acciones ---------- */
  async function load() {
    if (busy) return;
    busy = true;
    var b = el('hgenLoad');
    if (b) b.disabled = true;
    status(L('loading'));
    try {
      await loadPool();
    } catch (e) {
      status(L('loadFail', { e: (e && e.message) || e }), true);
    } finally {
      busy = false;
      if (b) b.disabled = false;
    }
  }
  async function generateFive() {
    if (!pool) { status(L('needSet'), true); return; }
    var packs = {};
    try {
      COLORS.forEach(function (c) { packs[c] = packFor(c); });
    } catch (e) {
      status((e && e.message) || String(e), true);
      return;
    }
    lastPacks = packs;
    render(packs);
    el('hgenSave').disabled = false;
    status(L('fiveDone', { s: poolSet.toUpperCase() }));
  }
  function generateOne() {
    if (!pool) { status(L('needSet'), true); return; }
    var color = COLORS[Math.floor(Math.random() * COLORS.length)];
    var pack;
    try { pack = packFor(color); } catch (e) { status((e && e.message) || String(e), true); return; }
    lastPacks = {}; lastPacks[color] = pack;
    poolSet = poolSet || 'fdn';
    render(lastPacks);
    el('hgenSave').disabled = false;
    status(L('oneDone', { c: colorName(color) }));
  }

  /* ---------- montaje ---------- */
  function build() {
    if (el('hgenPacks')) return;
    sec.innerHTML =
      '<div class="hgen-hero"><span class="eyebrow">Heraldo</span><h1 id="hgenTitle"></h1><p id="hgenLede"></p></div>' +
      '<div class="hgen-panel">' +
        '<div class="hgen-row">' +
          '<label class="hgen-field"><span id="hgenSetLbl"></span> <input id="hgenSet" type="text" value="fdn" maxlength="8" list="hgenSetList" autocomplete="off" placeholder="fdn, m21, eld…"><datalist id="hgenSetList"></datalist></label>' +
          '<button type="button" class="btn" id="hgenLoad"></button>' +
          '<label class="hgen-check" id="hgenSmartLbl"><input type="checkbox" id="hgenSmart" checked> <span id="hgenSmartTxt"></span></label>' +
          '<label class="hgen-field"><span id="hgenLangLbl"></span> <select id="hgenLang"><option value="es">Español</option><option value="en">English</option><option value="fr">Français</option></select></label>' +
        '</div>' +
        '<div class="hgen-status" id="hgenStatus"></div>' +
        '<div class="hgen-row">' +
          '<button type="button" class="btn" id="hgenFive" disabled></button>' +
          '<button type="button" class="btn sec" id="hgenOne" disabled></button>' +
          '<button type="button" class="btn sec" id="hgenSave" disabled></button>' +
        '</div>' +
        '<div id="hgenPacks" class="hgen-packs"></div>' +
      '</div>' +
      '<div class="hgen-panel hgen-saved">' +
        '<h2 id="hgenSavedT"></h2>' +
        '<p class="mu sm" id="hgenSavedP"></p>' +
        '<div class="hgen-row"><button type="button" class="btn sec" id="hgenImport"></button>' +
        '<input type="file" id="hgenFile" accept="application/json,.json" hidden></div>' +
        '<div id="hgenList"></div>' +
        '<div class="hgen-status" id="hgenSavedStatus"></div>' +
      '</div>';
    el('hgenLoad').onclick = load;
    el('hgenFive').onclick = generateFive;
    el('hgenOne').onclick = generateOne;
    el('hgenSave').onclick = saveCollection;
    el('hgenImport').onclick = function () { el('hgenFile').click(); };
    el('hgenFile').onchange = function () { importFile(this.files && this.files[0]); this.value = ''; };
    el('hgenSet').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); load(); } };
    labels();
    fillSetList();
    renderSaved();
  }
  function fillSetList() {
    var dl = el('hgenSetList');
    if (!dl || !window.__HERALD_SETS) return;
    var list = (window.__heraldPremierSets ? window.__heraldPremierSets() : []).slice()
      .sort(function (a, b) { return String(b.released || '').localeCompare(String(a.released || '')); });
    dl.innerHTML = list.map(function (s) {
      return '<option value="' + esc(String(s.code).toLowerCase()) + '">' +
        esc(s.name + ' · ' + String(s.released || '').slice(0, 4)) + '</option>';
    }).join('');
  }
  function fillSetList() {
    var dl = el('hgenSetList');
    if (!dl || !window.__HERALD_SETS) return;
    var list = (window.__heraldPremierSets ? window.__heraldPremierSets() : []).slice()
      .sort(function (a, b) { return String(b.released || '').localeCompare(String(a.released || '')); });
    dl.innerHTML = list.map(function (s) {
      return '<option value="' + esc(String(s.code).toLowerCase()) + '">' +
        esc(s.name + ' · ' + String(s.released || '').slice(0, 4)) + '</option>';
    }).join('');
  }
  function labels() {
    var h = el('hgenTitle'); if (h) h.textContent = L('title');
    var p = el('hgenLede'); if (p) p.textContent = L('lede');
    var nav = document.querySelector('#nav [data-go="generador"]');
    if (nav) nav.textContent = L('nav');
    var sl = el('hgenSetLbl'); if (sl) sl.textContent = L('setLbl');
    var lb = el('hgenLoad'); if (lb) lb.textContent = L('load');
    var sm = el('hgenSmartTxt'); if (sm) sm.textContent = L('smart');
    var sml = el('hgenSmartLbl'); if (sml) sml.title = L('smartTip');
    var ll = el('hgenLangLbl'); if (ll) ll.textContent = L('langLbl');
    var st = el('hgenStatus'); if (st && !st.textContent) st.textContent = L('status0');
    var f = el('hgenFive'); if (f) f.textContent = L('five');
    var o = el('hgenOne'); if (o) o.textContent = L('one');
    var sv = el('hgenSave'); if (sv) sv.textContent = L('save');
    var stt = el('hgenSavedT'); if (stt) stt.textContent = L('savedT');
    var sp = el('hgenSavedP'); if (sp) sp.textContent = L('savedP');
    var im = el('hgenImport'); if (im) im.textContent = L('import');
  }
  function addNav() {
    var nav = el('nav');
    if (!nav || nav.querySelector('[data-go="generador"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-go', 'generador');
    b.textContent = (TX[lang] || TX.es).nav;
    nav.appendChild(b);
  }

  function boot() { addNav(); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('langchange', function () {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (!TX[l]) l = 'es';
    if (l === lang) return;
    lang = l;
    labels();
    if (lastPacks) render(lastPacks);
    renderSaved();
  });
  window.__capGen = {
    load: load, generateFive: generateFive, generateOne: generateOne,
    save: saveCollection, importFile: importFile, get packs() { return lastPacks; }
  };
})();
