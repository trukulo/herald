/* ============================================================
   Campaña · diez duelos encadenados con la misma colección
   Los diez capítulos son los gremios de Rávnica, uno por capítulo,
   con las cartas de GRN y RNA. Tu mazo es siempre el mismo; el rival
   es el gremio del capítulo, con su heraldo icónico al mando.
   La colección es una de tus colecciones guardadas si eliges una;
   si no, sale de la fecha (la del día en que se empieza).
   Lo ganado se guarda en localStorage y se retoma al recargar.
   ============================================================ */
(function () {
  'use strict';

  var LS = 'herald_campaign_v1';
  var LS_MEDALS = 'herald_campaign_medals_v1';
  var CHAPTERS = 11;
  var COLORS = 'WUBRG';
  var NAME = { es: { W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde' },
    en: { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' },
    fr: { W: 'blanc', U: 'bleu', B: 'noir', R: 'rouge', G: 'vert' } };

  /* textos del panel en el idioma de la web */
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
  if (!NAME[LG]) LG = 'es';
  var TX = {
    es: { lv1: 'sin raras ni míticas', lv2: 'sin míticas', lv3: 'con todo',
      dayColl: 'Colección del día', collN: 'Colección {n}', noName: 'sin nombre',
      mine: 'Campaña · «{c}» · {p}', mineDay: 'Campaña · {s} · {p}',
      ended: 'Campaña terminada', start: 'Empezar campaña', cont: 'Continuar · capítulo {n}',
      collSrc: 'colección «{c}» · {n} cartas', collNSrc: 'colección de {n} cartas',
      yourDeck: 'tu mazo: {p}', won: 'capítulos ganados {a} de {b}', wonShort: 'Ganados {a} de {b}',
      chapter: 'Capítulo {n} · {g}', wonTag: 'ganado', nowTag: 'en curso', pendTag: 'pendiente',
      herald: 'heraldo: {h}', medals: 'Medallas: {n} · por set: {s} · última: {u}', boss: 'jefe final',
      noMedals: 'Sin medallas todavía: termina los once capítulos para ganar una.',
      loadCampaign: 'No se pudo cargar la campaña.', done: 'La campaña está terminada. Pulsa «Nueva campaña».',
      preparing: 'Preparando la colección…',
      chapterN: 'Capítulo {n} de {t}: rival {p}.', startFail: 'No se pudo empezar: {e}', loadFail: 'No se pudo cargar: {e}',
      askNew: '¿Empezar una campaña nueva? Se pierde el avance ({a} de {b}).',
      newOne: 'Campaña nueva. Pulsa «Empezar campaña».',
      askColl: 'Cambiar de colección reinicia el avance ({a} de {b}). ¿Seguir?',
      collSet: 'Colección «{c}». Pulsa «Empezar campaña».', daySet: 'Colección del día. Pulsa «Empezar campaña».',
      collFail: 'No se pudo cargar esa colección. Se juega con la del día.',
      gone: 'La colección elegida ya no está guardada. Se juega con la del día.',
      collLoadFail: 'No se pudo cargar la colección.' },
    en: { lv1: 'no rares or mythics', lv2: 'no mythics', lv3: 'everything',
      dayColl: 'Collection of the day', collN: 'Collection {n}', noName: 'no name',
      mine: 'Campaign · “{c}” · {p}', mineDay: 'Campaign · {s} · {p}',
      ended: 'Campaign finished', start: 'Start campaign', cont: 'Continue · chapter {n}',
      collSrc: 'collection “{c}” · {n} cards', collNSrc: 'collection of {n} cards',
      yourDeck: 'your deck: {p}', won: 'chapters won {a} of {b}', wonShort: 'Won {a} of {b}',
      chapter: 'Chapter {n} · {g}', wonTag: 'won', nowTag: 'current', pendTag: 'pending',
      herald: 'herald: {h}', medals: 'Medals: {n} · by set: {s} · last: {u}', boss: 'final boss',
      noMedals: 'No medals yet: finish the eleven chapters to earn one.',
      loadCampaign: 'Could not load the campaign.', done: 'The campaign is finished. Press “New campaign”.',
      preparing: 'Preparing the collection…',
      chapterN: 'Chapter {n} of {t}: rival {p}.', startFail: 'Could not start: {e}', loadFail: 'Could not load: {e}',
      askNew: 'Start a new campaign? Progress is lost ({a} of {b}).',
      newOne: 'New campaign. Press “Start campaign”.',
      askColl: 'Changing the collection resets progress ({a} of {b}). Continue?',
      collSet: 'Collection “{c}”. Press “Start campaign”.', daySet: 'Collection of the day. Press “Start campaign”.',
      collFail: 'Could not load that collection. The collection of the day is used.',
      gone: 'The chosen collection is no longer saved. The collection of the day is used.',
      collLoadFail: 'Could not load the collection.' },
    fr: { lv1: 'sans rares ni mythiques', lv2: 'sans mythiques', lv3: 'tout',
      dayColl: 'Collection du jour', collN: 'Collection {n}', noName: 'sans nom',
      mine: 'Campagne · « {c} » · {p}', mineDay: 'Campagne · {s} · {p}',
      ended: 'Campagne terminée', start: 'Commencer la campagne', cont: 'Continuer · chapitre {n}',
      collSrc: 'collection « {c} » · {n} cartes', collNSrc: 'collection de {n} cartes',
      yourDeck: 'votre deck : {p}', won: 'chapitres gagnés {a} sur {b}', wonShort: 'Gagnés {a} sur {b}',
      chapter: 'Chapitre {n} · {g}', wonTag: 'gagné', nowTag: 'en cours', pendTag: 'en attente',
      herald: 'héraut : {h}', medals: 'Médailles : {n} · par set : {s} · dernière : {u}', boss: 'boss final',
      noMedals: 'Pas encore de médaille : terminez les onze chapitres pour en gagner une.',
      loadCampaign: 'Impossible de charger la campagne.', done: 'La campagne est terminée. Appuyez sur « Nouvelle campagne ».',
      preparing: 'Préparation de la collection…',
      chapterN: 'Chapitre {n} sur {t} : rival {p}.', startFail: 'Impossible de commencer : {e}', loadFail: 'Impossible de charger : {e}',
      askNew: 'Commencer une nouvelle campagne ? La progression est perdue ({a} sur {b}).',
      newOne: 'Nouvelle campagne. Appuyez sur « Commencer la campagne ».',
      askColl: 'Changer de collection remet la progression à zéro ({a} sur {b}). Continuer ?',
      collSet: 'Collection « {c} ». Appuyez sur « Commencer la campagne ».', daySet: 'Collection du jour. Appuyez sur « Commencer la campagne ».',
      collFail: 'Impossible de charger cette collection. Celle du jour est utilisée.',
      gone: 'La collection choisie n’est plus enregistrée. Celle du jour est utilisée.',
      collLoadFail: 'Impossible de charger la collection.' }
  };
  function tr(k, v) {
    var s = (TX[LG] || TX.es)[k] || (TX.es[k] || k);
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return (v && v[n] != null) ? String(v[n]) : m; });
  }

  /* Un capítulo por gremio de Rávnica, con GRN y RNA. `herald` es la carta
     icónica del gremio (el heraldo rival); `cards` son sus cartas de firma. */
  var GUILDS = [
    { id: 'boros', name: 'Boros', colors: 'WR', set: 'grn',
      herald: 'Aurelia, Exemplar of Justice',
      cards: ['Tajic, Legion\'s Edge', 'Legion Warboss'] },
    { id: 'dimir', name: 'Dimir', colors: 'UB', set: 'grn',
      herald: 'Lazav, the Multifarious',
      cards: ['Etrata, the Silencer', 'Nightveil Predator'] },
    { id: 'golgari', name: 'Golgari', colors: 'BG', set: 'grn',
      herald: 'Izoni, Thousand-Eyed',
      cards: ['Midnight Reaper'] },
    { id: 'izzet', name: 'Izzet', colors: 'UR', set: 'grn',
      herald: 'Niv-Mizzet, Parun',
      cards: ['Crackling Drake', 'Goblin Electromancer'] },
    { id: 'selesnya', name: 'Selesnya', colors: 'WG', set: 'grn',
      herald: 'Trostani Discordant',
      cards: ['Emmara, Soul of the Accord', 'Conclave Tribunal'] },
    { id: 'azorius', name: 'Azorius', colors: 'WU', set: 'rna',
      herald: 'Lavinia, Azorius Renegade',
      cards: ['Dovin, Grand Arbiter', 'Senate Guildmage'] },
    { id: 'gruul', name: 'Gruul', colors: 'RG', set: 'rna',
      herald: 'Nikya of the Old Ways',
      cards: ['Domri, City Smasher', 'Rhythm of the Wild'] },
    { id: 'orzhov', name: 'Orzhov', colors: 'WB', set: 'rna',
      herald: 'Teysa Karlov',
      cards: ['Mortify', 'Orzhov Enforcer'] },
    { id: 'rakdos', name: 'Rakdos', colors: 'BR', set: 'rna',
      herald: 'Rakdos, the Showstopper',
      cards: ['Judith, the Scourge Diva', 'Spawn of Mayhem'] },
    { id: 'simic', name: 'Simic', colors: 'GU', set: 'rna',
      herald: 'Prime Speaker Vannifar',
      cards: ['Zegana, Utopian Speaker', 'Hydroid Krasis'] }
  ];
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };

  /* Capítulo 11: el jefe final. Nicol Bolas con su mazo de WAR y el planeswalker
     como heraldo. Es el único rival multicolor del formato. */
  var BOSS = { id: 'bolas', name: 'Nicol Bolas', colors: 'UBR', set: 'war', boss: true,
    herald: 'Nicol Bolas, Dragon-God',
    cards: ['Bolas\'s Citadel',     'God-Eternal Kefnet', 'God-Eternal Bontu',
      'Enter the God-Eternals', 'Widespread Brutality', 'Deliver Unto Evil'] };
  var ALL = GUILDS.concat([BOSS]);

  var pending = null;   /* partida de campaña pendiente de empezar */
  var active = null;    /* partida de campaña en curso */
  var _data = {};       /* colección y mazos por fecha y colección */
  var lastData = null;  /* la última colección pintada, para repintar sin recargar */
  var colls = [];       /* colecciones guardadas, para el desplegable */

  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }

  function today() {
    try { if (window.__heraldDaily && window.__heraldDaily.today) return window.__heraldDaily.today(); } catch (e) { }
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* las piezas del desafío del día (semilla, colección y mazos) */
  function helpers() { return (window.__heraldDaily && window.__heraldDaily.helpers) || null; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function colorText(pair) {
    var nm = NAME[LG] || NAME.es;
    return (pair || []).map(function (c) { return nm[c] || c; }).join(' + ');
  }

  /* ---------- colección guardada: copia y huella ---------- */

  function snapOf(c) {
    return { set: String((c && c.set) || '').toLowerCase(), name: String((c && c.name) || ''),
      packs: normPacks(c && c.packs) };
  }

  function normPacks(p) {
    var o = {};
    COLORS.split('').forEach(function (c) {
      var raw = (p && p[c]) || [];
      o[c] = (Array.isArray(raw) ? raw : []).map(function (x) {
        return String((x && x.name) || x || '');
      }).filter(Boolean);
    });
    return o;
  }

  function hash32(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  /* huella de la colección: set, nombre, colores y cartas */
  function collKey(c) {
    if (!c || !c.set) return '';
    return c.set + '|' + c.name + '|' + COLORS.split('').map(function (k) {
      return (c.packs[k] || []).slice().sort().join('/');
    }).join(';');
  }

  /* ---------- avance guardado ---------- */

  function read() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { }
    if (!s || typeof s !== 'object') s = {};
    if (typeof s.wins !== 'number' || s.wins < 0 || s.wins > CHAPTERS) s.wins = 0;
    if (typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) s.date = today();
    if (s.coll && typeof s.coll === 'object' && s.coll.set) s.coll = snapOf(s.coll);
    else s.coll = null;
    return s;
  }

  function write(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { } }

  /* ---------- medallas: una por campaña terminada ---------- */

  function medals() {
    var a = null;
    try { a = JSON.parse(localStorage.getItem(LS_MEDALS) || 'null'); } catch (e) { }
    return Array.isArray(a) ? a.filter(function (m) { return m && m.date; }) : [];
  }

  function addMedal(date, setCode, setName, collName) {
    var a = medals();
    a.push({ date: date, set: setCode || '', name: setName || '', coll: collName || '', on: today() });
    if (a.length > 100) a = a.slice(-100);
    try { localStorage.setItem(LS_MEDALS, JSON.stringify(a)); } catch (e) { }
  }

  /* ---------- colección y mazos de la campaña ---------- */

  /* cartas de Rávnica (GRN + RNA) y de War of the Spark para el jefe final */
  var _guildpool = null;
  function guildPool() {
    if (_guildpool) return _guildpool;
    var h = helpers();
    if (!h) return Promise.reject(new Error('no está el desafío del día'));
    _guildpool = Promise.all(['grn', 'rna', 'war'].map(function (c) { return h.loadSet(c); }))
      .then(function (lists) { return (lists[0] || []).concat(lists[1] || [], lists[2] || []); });
    _guildpool.catch(function () { _guildpool = null; });
    return _guildpool;
  }

  function ciIn(c, colors) {
    var ci = c.ci || [];
    for (var i = 0; i < ci.length; i++) if (colors.indexOf(ci[i]) < 0) return false;
    return true;
  }

  /* mete el heraldo y las cartas de firma si el mazo no las eligió, y deja
     el heraldo como capitán */
  function withIcons(deck, cards, g) {
    var by = {};
    (cards || []).forEach(function (c) { by[String(c.name).toLowerCase()] = c; });
    var want = [g.herald].concat(g.cards || []).map(function (n) {
      return by[String(n).toLowerCase()];
    }).filter(Boolean);
    var have = {};
    deck.cards.forEach(function (n) { have[String(n).toLowerCase()] = 1; });
    /* cada carta que falta ocupa un hueco distinto, desde el final hacia atrás
       (si no, la siguiente pisaba la anterior) */
    var slot = deck.cards.length - 1;
    var isBasic = /^(Plains|Island|Swamp|Mountain|Forest)$/;
    want.forEach(function (c) {
      if (have[String(c.name).toLowerCase()]) return;
      while (slot >= 0 && isBasic.test(String(deck.cards[slot] || ''))) slot--;
      if (slot < 0) return;
      deck.cards[slot] = c.name;
      have[String(c.name).toLowerCase()] = 1;
      slot--;
    });
    var herald = by[String(g.herald).toLowerCase()];
    if (herald && have[String(g.herald).toLowerCase()]) {
      deck.captain = herald.name;
      deck.commander = herald.name;
    }
    deck.guild = g.id;
    deck.guildName = g.name;
    deck.name = 'Gremio ' + g.name + ' · ' + g.colors;
    return deck;
  }

  /* ---------- mazo del jefe final: Nicol Bolas, Grixis, WAR ---------- */
  /* No usa `buildDeck` porque aquí hay tres colores y el heraldo es un
     planeswalker. 23 cartas + 17 tierras: 15 criaturas, 5 planeswalkers y
     3 hechizos, más Bolas y sus cartas de firma. */
  function bossDeck(pool) {
    var AI = window.__packAI;
    var score = function (c) { return AI ? AI.valueScore(c) : 5; };
    var all = (pool || []).filter(function (c) { return c && !c.land && ciIn(c, BOSS.colors); });
    var picked = [], used = {};
    function take(c) {
      if (!c || used[String(c.name).toLowerCase()]) return false;
      used[String(c.name).toLowerCase()] = 1; picked.push(c); return true;
    }
    function takePicks(arr, n) {
      for (var i = 0; i < arr.length && n > 0; i++) if (take(arr[i])) n--;
    }
    var by = {};
    all.forEach(function (c) { by[String(c.name).toLowerCase()] = c; });
    take(by[String(BOSS.herald).toLowerCase()]);
    (BOSS.cards || []).forEach(function (n) { take(by[String(n).toLowerCase()]); });
    var rest = all.filter(function (c) { return !used[String(c.name).toLowerCase()]; })
      .sort(function (a, b) { return score(b) - score(a); });
    var isPlaneswalker = function (c) { return /planeswalker/i.test(String(c.type || '')); };
    var pw = rest.filter(isPlaneswalker);
    var cre = rest.filter(function (c) { return c.creature && !isPlaneswalker(c); });
    var other = rest.filter(function (c) { return !c.creature && !isPlaneswalker(c); });
    /* 5 planeswalkers (contando a Bolas) y curva de criaturas 4 / 6 / 5 */
    var pwNeed = Math.max(0, 5 - picked.filter(isPlaneswalker).length);
    takePicks(pw, pwNeed);
    var bands = [[0, 2, 4], [3, 4, 6], [5, 9, 5]];
    bands.forEach(function (b) {
      var have = picked.filter(function (c) { return c.creature && !isPlaneswalker(c) && c.cmc >= b[0] && c.cmc <= b[1]; }).length;
      takePicks(cre.filter(function (c) { return c.cmc >= b[0] && c.cmc <= b[1]; }), Math.max(0, b[2] - have));
    });
    takePicks(cre, Math.max(0, 15 - picked.filter(function (c) { return c.creature && !isPlaneswalker(c); }).length));
    takePicks(other, Math.max(0, 23 - picked.length));
    var cards = picked.slice(0, 23).map(function (c) { return c.name; });
    /* 17 tierras, con el reparto del mazo: azul y negro primero */
    var lands = [['U', 6], ['B', 6], ['R', 5]];
    lands.forEach(function (p) { for (var i = 0; i < p[1]; i++) cards.push(BASIC[p[0]]); });
    while (cards.length < 40) cards.push(BASIC.U);
    return {
      id: 'daily-war-UBR', name: BOSS.name + ' · ' + BOSS.colors, cards: cards,
      captain: BOSS.herald, commander: BOSS.herald,
      basicArt: {}, basicPrints: {}, basicArtLang: '', setCode: 'war', daily: true,
      guild: BOSS.id, guildName: BOSS.name, boss: true
    };
  }

  /* mazos de los diez capítulos a partir de una colección ya resuelta */
  function finish(h, key, d) {
    var base = d.source === 'collection' ? collKey(d.coll) : d.date;
    var mineName = d.source === 'collection'
      ? tr('mine', { c: d.collName || d.setName, p: d.pairA.join('') })
      : tr('mineDay', { s: d.setName, p: d.pairA.join('') });
    d.mine = h.buildDeck(d.pool, d.pairA, h.hash32(base + '|campaign|yo'),
      mineName, d.setCode);
    /* el rival sube de nivel: los tres primeros gremios juegan sin raras ni
       míticas, los tres siguientes sin míticas y los cuatro últimos con todo */
    d.level = ALL.map(function (g, i) {
      if (g.boss) return tr('boss');
      return i < 3 ? tr('lv1') : i < 6 ? tr('lv2') : tr('lv3');
    });
    /* cada set va por su lado: los gremios no pueden llevarse cartas de WAR */
    var bySet = {};
    (d.guildCards || []).forEach(function (c) {
      var s = String(c.set || '').toLowerCase();
      (bySet[s] = bySet[s] || []).push(c);
    });
    d.pairs = ALL.map(function (g) { return g.colors.split(''); });
    d.opp = ALL.map(function (g, i) {
      if (g.boss) return bossDeck(bySet.war || []);
      var all = (bySet[g.set] || []).filter(function (c) { return c && !c.land && ciIn(c, g.colors); });
      var cards = all.filter(function (c) {
        var rr = String(c.rarity || '').toLowerCase();
        if (i < 3) return rr !== 'rare' && rr !== 'mythic';
        if (i < 6) return rr !== 'mythic';
        return true;
      });
      var deck = h.buildDeck(cards, g.colors.split(''), h.hash32(base + '|guild|' + g.id),
        g.name + ' · ' + g.colors, g.set);
      /* el heraldo del gremio entra siempre, aunque el nivel no deje raras */
      return withIcons(deck, all, g);
    });
    _data[key] = d;
    return d;
  }

  

  function dataForDaily(h, state, key) {
    var date = state.date;
    var seed = h.hash32('herald-campaign|' + date);
    var setCode = h.SETS[seed % h.SETS.length];
    return h.loadSet(setCode).then(function (cards) {
      var r = h.rng(seed);
      var pool = h.buildPool(cards, r);
      var order = h.shuffled(COLORS.split(''), r);
      var pairA = order.slice(0, 2).sort();
      return guildPool().then(function (gc) {
        return finish(h, key, {
          date: date, setCode: setCode, setName: h.setName(setCode), pool: pool,
          guildCards: gc, pairA: pairA,
          source: 'day', coll: null
        });
      });
    });
  }

  function dataForCollection(h, state, key) {
    var coll = state.coll;
    var date = state.date;
    return h.loadSet(coll.set).then(function (cards) {
      var by = {};
      cards.forEach(function (c) { by[String(c.name).toLowerCase()] = c; });
      var seen = {}, pool = [];
      COLORS.split('').forEach(function (col) {
        (coll.packs[col] || []).forEach(function (n) {
          var c = by[String(n).toLowerCase()];
          if (!c || seen[c.name] || c.land) return;
          seen[c.name] = 1;
          pool.push(c);
        });
      });
      if (!pool.length) throw new Error('la colección no tiene cartas de ' + coll.set.toUpperCase());
      /* tus colores: los dos que más cartas aportan */
      var count = {};
      COLORS.split('').forEach(function (k) { count[k] = 0; });
      pool.forEach(function (c) { (c.ci || []).forEach(function (k) { if (count[k] != null) count[k]++; }); });
      var order = COLORS.split('').filter(function (k) { return count[k] > 0; }).sort(function (a, b) {
        return count[b] - count[a] || COLORS.indexOf(a) - COLORS.indexOf(b);
      });
      var pairA;
      if (order.length >= 2) pairA = order.slice(0, 2).sort();
      else pairA = [order[0] || 'W', (order[0] === 'W' ? 'U' : 'W')].sort();
      var seed = h.hash32('herald-campaign|' + collKey(coll));
      var r = h.rng(seed);
      return guildPool().then(function (gc) {
        return finish(h, key, {
          date: date, setCode: coll.set.toUpperCase(), setName: h.setName(coll.set.toUpperCase()), pool: pool,
          guildCards: gc, pairA: pairA,
          source: 'collection', coll: coll, collName: coll.name
        });
      });
    });
  }

  function dataFor(state) {
    if (typeof state === 'string') state = { date: state, coll: null };
    state = state || read();
    var coll = state.coll || null;
    var key = state.date + '|' + (coll ? hash32(collKey(coll)) : 'day');
    if (_data[key]) return Promise.resolve(_data[key]);
    var h = helpers();
    if (!h) return Promise.reject(new Error('no está el desafío del día'));
    if (coll) {
      /* si la colección ya no sirve, se juega con la del día */
      return dataForCollection(h, { date: state.date, coll: coll }, key)
        .catch(function () { return dataForDaily(h, { date: state.date }, key); });
    }
    return dataForDaily(h, { date: state.date }, key);
  }

  /* ---------- juego ---------- */

  function win(g) {
    var s = read();
    if (s.date !== g.date || s.wins >= CHAPTERS) return;
    s.wins++;
    write(s);
    if (s.wins >= CHAPTERS) {
      var d = (lastData && lastData.date === s.date && collKey(lastData.coll) === collKey(s.coll))
        ? lastData : null;
      addMedal(s.date, d && d.setCode, d && d.setName, d && d.collName);
    }
    render();
  }

  function hook() {
    var tries = 0;
    (function step() {
      if (typeof window.startGame === 'function' && !window.__campaignStart) {
        var b = window.startGame;
        window.startGame = function () {
          var p = pending; pending = null; active = p;
          return b.apply(this, arguments);
        };
        window.__campaignStart = true;
      }
      if (typeof window.endGame === 'function' && !window.__campaignEnd) {
        var e = window.endGame;
        window.endGame = function (winner) {
          var g = active; active = null;
          var r = e.apply(this, arguments);
          try { if (g && winner === 'you') win(g); } catch (err) { }
          return r;
        };
        window.__campaignEnd = true;
      }
      if ((!window.__campaignStart || !window.__campaignEnd) && tries++ < 40) setTimeout(step, 400);
    })();
  }

  /* ---------- panel ---------- */

  function q(id) { return document.getElementById(id); }
  function setStatus(msg) { var el = q('cmStatus'); if (el) el.textContent = msg || ''; }

  function collsIndex(coll) {
    if (!coll) return -1;
    var k = collKey(coll);
    for (var i = 0; i < colls.length; i++) if (collKey(snapOf(colls[i])) === k) return i;
    return -1;
  }

  function collsOptions(sel) {
    if (!sel) return;
    var s = read();
    var html = '<option value="">' + esc(tr('dayColl')) + '</option>';
    colls.forEach(function (c, i) {
      html += '<option value="' + i + '">' + esc(c.name || tr('collN', { n: i + 1 })) +
        (c.set ? ' · ' + esc(String(c.set).toUpperCase()) : '') + '</option>';
    });
    sel.innerHTML = html;
    var k = collsIndex(s.coll);
    sel.value = k >= 0 ? String(k) : '';
  }

  function render(d) {
    if (d) lastData = d;
    else if (lastData && lastData.date === read().date &&
      collKey(lastData.coll) === collKey(read().coll)) d = lastData;
    var s = read();
    var wins = q('cmWins'), meta = q('cmMeta'), list = q('cmList'), play = q('cmPlay');
    if (wins) wins.textContent = String(s.wins);
    if (play) {
      play.disabled = s.wins >= CHAPTERS;
      play.textContent = s.wins >= CHAPTERS ? tr('ended')
        : s.wins === 0 ? tr('start') : tr('cont', { n: s.wins + 1 });
    }
    if (meta) {
      if (d) {
        var src = d.source === 'collection'
          ? tr('collSrc', { c: d.collName || tr('noName'), n: d.pool.length })
          : tr('collNSrc', { n: d.pool.length });
        meta.innerHTML = '<b>' + esc(d.setCode) + ' · ' + esc(d.setName) + '</b> · ' + esc(src) +
          ' · ' + esc(tr('yourDeck', { p: colorText(d.pairA) })) +
          ' · ' + esc(tr('won', { a: s.wins, b: CHAPTERS }));
      } else {
        meta.textContent = tr('wonShort', { a: s.wins, b: CHAPTERS });
      }
    }
    if (list) {
      list.innerHTML = ALL.map(function (g, i) {
        var tag = i < s.wins ? tr('wonTag') : (i === s.wins && s.wins < CHAPTERS) ? tr('nowTag') : tr('pendTag');
        var captain = (d && d.opp[i] && (d.opp[i].captain || d.opp[i].commander)) || g.herald;
        return '<li style="margin:2px 0' + (g.boss ? ';font-weight:600' : '') + '"><b>' + esc(tr('chapter', { n: i + 1, g: g.name })) + '</b> · ' +
          esc(colorText(g.colors.split(''))) +
          (d && d.level && d.level[i] ? ' · ' + esc(d.level[i]) : '') +
          (captain ? ' · ' + esc(tr('herald', { h: captain })) : '') + ' · ' + esc(tag) + '</li>';
      }).join('');
    }
    var meds = q('cmMedals');
    if (meds) {
      var a = medals();
      var last = a[a.length - 1];
      /* tantas medallas por set: FDN ×2, WOE ×1 (de más a menos) */
      var bySet = {};
      a.forEach(function (m) { var k = m.set || '?'; bySet[k] = (bySet[k] || 0) + 1; });
      var setsTxt = Object.keys(bySet).sort(function (x, y) {
        return bySet[y] - bySet[x] || (x < y ? -1 : 1);
      }).map(function (k) { return k + ' ×' + bySet[k]; }).join(', ');
      meds.textContent = a.length
        ? tr('medals', { n: a.length, s: setsTxt, u: (last.set || '?') +
          (last.name ? ' · ' + last.name : '') +
          (last.coll ? ' · «' + last.coll + '»' : '') + ' (' + last.date + ')' })
        : tr('noMedals');
    }
  }

  function play() {
    if (!helpers()) { setStatus(tr('loadCampaign')); return; }
    var s = read();
    if (s.wins >= CHAPTERS) { setStatus(tr('done')); return; }
    write(s);
    var n = s.wins + 1;
    var btn = q('cmPlay');
    if (btn) btn.disabled = true;
    setStatus(tr('preparing'));
    dataFor(s).then(function (d) {
      render(d);
      pending = { date: s.date, chapter: n };
      setStatus(tr('chapterN', { n: n, t: CHAPTERS, p: colorText(d.pairs[n - 1]) }));
      try { startGame(d.mine, d.opp[n - 1], 'duel'); } catch (e) {
        pending = null;
        setStatus(tr('startFail', { e: (e && e.message) || e }));
      }
    }).catch(function (e) {
      setStatus(tr('loadFail', { e: (e && e.message) || e }));
    }).then(function () { if (btn) btn.disabled = read().wins >= CHAPTERS; });
  }

  function restart() {
    var s = read();
    if (s.wins > 0 && !window.confirm(tr('askNew', { a: s.wins, b: CHAPTERS }))) return;
    write({ date: today(), wins: 0, coll: s.coll });
    setStatus(tr('newOne'));
    lastData = null;
    render();
    dataFor(read()).then(render, function () { });
  }

  function changeColl() {
    var sel = q('cmColl');
    if (!sel) return;
    var s = read();
    var i = parseInt(sel.value, 10);
    var next = (sel.value !== '' && i >= 0 && colls[i]) ? snapOf(colls[i]) : null;
    if (collKey(next) === collKey(s.coll)) return;
    if (s.wins > 0 && !window.confirm(tr('askColl', { a: s.wins, b: CHAPTERS }))) {
      collsOptions(sel);
      return;
    }
    write({ date: today(), wins: 0, coll: next });
    lastData = null;
    setStatus(next ? tr('collSet', { c: next.name || tr('noName') }) : tr('daySet'));
    render();
    dataFor(read()).then(render, function () {
      setStatus(tr('collFail'));
    });
  }

  function loadColls(attempt) {
    attempt = attempt || 0;
    var C = window.__capColl;
    if (C && C.reload) {
      return C.reload().then(function () {
        try { colls = C.list() || []; } catch (e) { colls = []; }
        return colls;
      }, function () { colls = []; return colls; });
    }
    if (attempt > 20) return Promise.resolve(colls);
    return new Promise(function (res) { setTimeout(res, 250); }).then(function () {
      return loadColls(attempt + 1);
    });
  }

  function wire() {
    var playBtn = q('cmPlay');
    if (!playBtn) return;
    hook();
    render();
    playBtn.addEventListener('click', play);
    var newBtn = q('cmNew');
    if (newBtn) newBtn.addEventListener('click', restart);
    var sel = q('cmColl');
    if (sel) sel.addEventListener('change', changeColl);
    var s = read();
    /* las colecciones guardadas se leen al cargar el editor */
    loadColls().then(function () {
      collsOptions(sel);
      var k = collsIndex(s.coll);
      if (s.coll && k < 0) {
        /* la colección elegida ya no está: se vuelve a la del día */
        write({ date: s.date, wins: s.wins, coll: null });
        setStatus(tr('gone'));
      }
      render();
    });
    /* la colección se prepara en segundo plano para enseñar los colores */
    dataFor(read()).then(function (d) {
      render(d);
      var st = q('cmStatus');
      if (st && st.textContent === tr('collLoadFail')) setStatus('');
    }, function () { setStatus(tr('collLoadFail')); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
  /* cambio de idioma: se rehacen los mazos (llevan el nombre dentro) y el panel */
  document.addEventListener('langchange', function () {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (!NAME[l]) l = 'es';
    if (l === LG) return;
    LG = l;
    _data = {};
    lastData = null;
    render();
    var sel = q('cmColl');
    if (sel) collsOptions(sel);
    dataFor(read()).then(render, function () { });
  });

  window.__heraldCampaign = {
    read: read, write: write, dataFor: dataFor, play: play, restart: restart,
    chapters: CHAPTERS, render: render, collections: function () { return colls; },
    setCollection: function (i) {
      var sel = q('cmColl');
      if (sel) { sel.value = i == null ? '' : String(i); changeColl(); }
    }
  };
})();
