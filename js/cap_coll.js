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
  /* Resumen de sets jugables. `data/herald_sets.js` trae todos los sets de papel
     desde 2015 con sus recuentos reales por color y rareza; si no está cargado,
     se usa esta muestra mínima para que la tabla nunca se quede vacía. */
  var SET_STATS_FALLBACK = [
    { code: 'FRA', name: 'Reality Fracture', total: 285, colors: { W: 39, U: 39, B: 39, R: 40, G: 37 },
      rc: { W: { C: 11, U: 16, R: 9, M: 3 }, U: { C: 11, U: 16, R: 9, M: 3 }, B: { C: 11, U: 16, R: 8, M: 4 }, R: { C: 11, U: 16, R: 9, M: 4 }, G: { C: 11, U: 16, R: 6, M: 4 } } },
    { code: 'BLB', name: 'Bloomburrow', total: 279, colors: { W: 41, U: 44, B: 40, R: 42, G: 44 },
      rc: { W: { C: 13, U: 16, R: 9, M: 3 }, U: { C: 15, U: 16, R: 10, M: 3 }, B: { C: 13, U: 16, R: 8, M: 3 }, R: { C: 14, U: 16, R: 9, M: 3 }, G: { C: 15, U: 16, R: 11, M: 2 } } },
    { code: 'TLA', name: 'Avatar: The Last Airbender', total: 286, colors: { W: 40, U: 40, B: 40, R: 40, G: 39 },
      rc: { W: { C: 13, U: 17, R: 7, M: 3 }, U: { C: 13, U: 17, R: 7, M: 3 }, B: { C: 13, U: 17, R: 7, M: 3 }, R: { C: 13, U: 17, R: 7, M: 3 }, G: { C: 13, U: 17, R: 7, M: 2 } } },
    { code: 'MSH', name: 'Marvel Super Heroes', total: 281, colors: { W: 42, U: 42, B: 39, R: 37, G: 37 },
      rc: { W: { C: 15, U: 15, R: 6, M: 6 }, U: { C: 15, U: 15, R: 7, M: 5 }, B: { C: 15, U: 15, R: 6, M: 3 }, R: { C: 15, U: 15, R: 5, M: 2 }, G: { C: 15, U: 15, R: 5, M: 2 } } },
    { code: 'TRK', name: 'Star Trek', total: 311, colors: { W: 45, U: 45, B: 46, R: 45, G: 44 },
      rc: { W: { C: 15, U: 16, R: 10, M: 4 }, U: { C: 15, U: 16, R: 9, M: 5 }, B: { C: 15, U: 16, R: 11, M: 4 }, R: { C: 15, U: 16, R: 10, M: 4 }, G: { C: 15, U: 16, R: 9, M: 4 } } }
  ];
  var SET_STATS = (window.__HERALD_SETS && window.__HERALD_SETS.length) ? window.__HERALD_SETS : SET_STATS_FALLBACK;
  /* Precios orientativos por set (USD, una copia de cada carta única). */
  var SET_PRICES = (window.__HERALD_PRICES && typeof window.__HERALD_PRICES === 'object') ? window.__HERALD_PRICES : {};
  /* Tipos de carta por color del pool legal de cada set (data/herald_types.js). */
  var SET_TYPES = (window.__HERALD_TYPES && typeof window.__HERALD_TYPES === 'object') ? window.__HERALD_TYPES : {};
  /* Un paquete de 20 puede completarse con 8 tierras básicas: 12 cartas no básicas
     por color bastan. */
  var MIN_PACK_NONBASIC = 12;
  /* Sets que no sirven como colección de Heraldo aunque tengan cartas por color:
     The List mezcla sets y Secret Lair es una colección de variantes. */
  var EXCLUDED_SETS = { PLST: 1, SLD: 1 };
  /* Expansión principal (premier set): lo dice `data/herald_sets.js`. */
  function isPremier(code) {
    return (typeof window.__heraldIsPremier === 'function') ? window.__heraldIsPremier(code) : true;
  }

  var TX = {
    es: {
      tab: 'Editor de colecciones', eyebrow: 'Cinco sobres, un set', title: 'Colecciones',
      pick: 'Cargar colección', newC: 'Nueva', none: 'Nueva colección…', newTitle: 'Nueva colección', del: 'Eliminar',
      name: 'Nombre', set: 'Set', load: 'Cargar set',
      add: 'Añadir carta del set…', fill: 'Rellenar con básicas', basic: '+ básica',
      save: 'Guardar colección',
      loading: 'Cargando {set}…', poolOk: '{set} · {n} cartas legales ({by})',
      errLoad: 'Pulsa «Cargar set» para traer las cartas del set.',
      errNotInSet: '«{n}» no está en {set} como carta monocolor legal.',
      errFull: 'Ese sobre ya tiene 20 cartas.',
      errDup: '«{n}» ya está en ese sobre.', errSet: 'Código de set no válido (2-8 letras o números).',
      errOffline: 'sin conexión con Scryfall. Revisa tu conexión y vuelve a intentarlo.',
      errEmpty: 'Scryfall no devolvió cartas de ese set.',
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
      viewLabel: 'Vista', viewList: 'Lista', viewCards: 'Cartas', viewStacked: 'Apilado',
      rarityAll: 'Rareza: todas', rarityCommon: 'Común', rarityUncommon: 'Infrecuente', rarityRare: 'Rara', rarityMythic: 'Mítica',
      sortCmc: 'Orden: coste', sortName: 'Orden: nombre', sortRarity: 'Orden: rareza', sortPrice: 'Orden: precio', sortRank: 'Orden: ranking',
      rankLabel: 'Ranking', priceLabel: 'Precio',
      priceTotal: 'Precio total', synergies: 'Sinergias', rankingByCost: 'Ranking por coste',
      typeOther: 'Otro',
      grpCreature: 'Criaturas', grpInstant: 'Instantáneos', grpSorcery: 'Conjuros', grpEnchantment: 'Encantamientos',
      grpArtifact: 'Artefactos', grpPlaneswalker: 'Planeswalkers', grpLand: 'Tierras', grpOther: 'Otras',
      setsTitle: 'Colecciones jugables: expansiones principales desde 2015', setsHint: 'Solo expansiones principales (premier sets) desde 2015 y con al menos 12 cartas legales por color: 8 básicas completan el paquete.', setsHerald: 'Heraldo', yes: 'Sí', no: 'No', details: 'Colores, rarezas y tipos', setsFilter: 'Filtrar set…', notPremier: '«{s}» no es una expansión principal (premier set). Vale cualquier set de tipo expansión o core; no valen Masters, Commander, Jumpstart, Secret Lair, The List ni mini-sets como Aftermath.', notPremierBadge: 'Set no principal',
      setsDifficulty: 'Dificultad', setsPriceSet: 'Precio set', setsPriceNoTop3: 'Precio sin top 3',
      setsStrength: 'Fuerza', setsStrengthNone: 'Sin datos',
      setsStrengthTip: '{n} partidas simuladas entre las 10 parejas del set y las de los otros 15 ({d}).',
      setsStrengthNote: 'Fuerza: estrellas según el porcentaje de victorias en simulaciones IA contra los otros 15 sets (5 ≥ 57 %, 4 ≥ 53 %, 3 ≥ 48 %, 2 ≥ 45 %, 1 < 45 %; media del campo 50 %).',
      diffTitle: 'Dificultad estimada para montar la colección según el mínimo de cartas legales por color.',
      diff1: 'Muy fácil', diff2: 'Fácil', diff3: 'Media', diff4: 'Difícil', diff5: 'Muy difícil',
      setsPriceHint: 'Precios orientativos en USD: una copia de cada carta única del set (sin variantes de arte). «Precio set» suma todas las cartas; «Precio sin top 3» resta las tres cartas más caras del set, para ver lo que cuesta sin las bombas.',
      priceTitle: 'Precio de una copia de cada carta única en USD según Scryfall ({d}).', priceNoData: 'Sin datos de precio', setsPriceUpdated: 'Precios actualizados: {d}.',
      noTop3Title: 'Precio del set menos sus tres cartas más caras: {top}. Las tres suman {sum}.',
      tpCreature: 'criaturas', tpInstant: 'instantáneos', tpSorcery: 'conjuros', tpEnchantment: 'encantamientos',
      tpArtifact: 'artefactos', tpPlaneswalker: 'planeswalkers', tpOther: 'otras', tpNone: 'sin datos de tipos',
      addOne: '+1', removeOne: '−1', removeAll: '✕',
      avgMv: 'VMC media', creatures: 'Criaturas', spells: 'Hechizos', lands: 'Tierras', basicTarget: 'Básicas',
      tplTitle: 'Plantilla del sobre', tplCat: 'Categoría', tplRec: 'Recomendación', tplFn: 'Función',
      tplLands: 'Tierras básicas', tplCreatures: 'Criaturas', tplSpells: 'Otros hechizos',
      tplFn1: 'Consistencia de maná', tplFn2: 'Amenazas y posibles heraldos', tplFn3: 'Interacción, robo y sinergias',
      tplMinTitle: 'Mínimos en cada color',
      tplMin: 'al menos 6 cartas de coste 3 o menos, una criatura de coste 4 o más que haga de remate y de heraldo, 2 hechizos que quiten, frenen o roben, y todo monocolor del mismo set.'
    },
    en: {
      tab: 'Collection editor', eyebrow: 'Five packs, one set', title: 'Collections',
      pick: 'Load collection', newC: 'New', none: 'New collection…', newTitle: 'New collection', del: 'Delete',
      name: 'Name', set: 'Set', load: 'Load set',
      add: 'Add a card from the set…', fill: 'Fill with basics', basic: '+ basic',
      save: 'Save collection',
      loading: 'Loading {set}…', poolOk: '{set} · {n} legal cards ({by})',
      errLoad: 'Hit “Load set” to fetch the set’s cards.',
      errNotInSet: '“{n}” is not a legal single-colour card in {set}.',
      errFull: 'That pack already has 20 cards.',
      errDup: '“{n}” is already in that pack.', errSet: 'Invalid set code (2-8 letters or digits).',
      errOffline: 'no connection to Scryfall. Check your connection and try again.',
      errEmpty: 'Scryfall returned no cards for that set.',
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
      viewLabel: 'View', viewList: 'List', viewCards: 'Cards', viewStacked: 'Stacked',
      rarityAll: 'Rarity: all', rarityCommon: 'Common', rarityUncommon: 'Uncommon', rarityRare: 'Rare', rarityMythic: 'Mythic',
      sortCmc: 'Sort: cost', sortName: 'Sort: name', sortRarity: 'Sort: rarity', sortPrice: 'Sort: price', sortRank: 'Sort: rating',
      rankLabel: 'Rating', priceLabel: 'Price',
      priceTotal: 'Total price', synergies: 'Synergies', rankingByCost: 'Ranking by cost',
      typeOther: 'Other',
      grpCreature: 'Creatures', grpInstant: 'Instants', grpSorcery: 'Sorceries', grpEnchantment: 'Enchantments',
      grpArtifact: 'Artifacts', grpPlaneswalker: 'Planeswalkers', grpLand: 'Lands', grpOther: 'Other',
      setsTitle: 'Playable collections: premier sets since 2015', setsHint: 'Only premier sets from 2015 on, with at least 12 legal cards per colour: 8 basics complete the pack.', setsHerald: 'Herald', yes: 'Yes', no: 'No', details: 'Colours, rarities and types', setsFilter: 'Filter set…', notPremier: '“{s}” is not a premier set. Any expansion or core set works; Masters, Commander, Jumpstart, Secret Lair, The List and mini-sets such as Aftermath do not.', notPremierBadge: 'Not a premier set',
      setsDifficulty: 'Difficulty', setsPriceSet: 'Set price', setsPriceNoTop3: 'Price without top 3',
      setsStrength: 'Strength', setsStrengthNone: 'No data',
      setsStrengthTip: '{n} games simulated between the set\u2019s 10 pairs and those of the other 15 sets ({d}).',
      setsStrengthNote: 'Strength: stars from the win rate in AI simulations against the other 15 sets (5 ≥ 57 %, 4 ≥ 53 %, 3 ≥ 48 %, 2 ≥ 45 %, 1 < 45 %; the field averages 50 %).',
      diffTitle: 'Estimated difficulty for building the collection, based on the minimum legal cards per colour.',
      diff1: 'Very easy', diff2: 'Easy', diff3: 'Medium', diff4: 'Hard', diff5: 'Very hard',
      setsPriceHint: 'Indicative USD prices: one copy of each unique card in the set (no art variants). “Set price” adds every card; “Price without top 3” takes away the three most expensive cards, to show the set without its bombs.',
      priceTitle: 'Price of one copy of each unique card in USD, from Scryfall ({d}).', priceNoData: 'No price data', setsPriceUpdated: 'Prices updated: {d}.',
      noTop3Title: 'Set price minus its three most expensive cards: {top}. The three add up to {sum}.',
      tpCreature: 'creatures', tpInstant: 'instants', tpSorcery: 'sorceries', tpEnchantment: 'enchantments',
      tpArtifact: 'artifacts', tpPlaneswalker: 'planeswalkers', tpOther: 'other', tpNone: 'no type data',
      addOne: '+1', removeOne: '−1', removeAll: '✕',
      avgMv: 'Avg. MV', creatures: 'Creatures', spells: 'Spells', lands: 'Lands', basicTarget: 'Basics',
      tplTitle: 'Pack template', tplCat: 'Category', tplRec: 'Recommendation', tplFn: 'Function',
      tplLands: 'Basic lands', tplCreatures: 'Creatures', tplSpells: 'Other spells',
      tplFn1: 'Mana consistency', tplFn2: 'Threats and potential heralds', tplFn3: 'Interaction, draw and synergies',
      tplMinTitle: 'Minimum per colour',
      tplMin: 'at least 6 cards at cost 3 or less, one creature at cost 4 or more to close games and serve as herald, 2 spells that remove, slow or draw, and everything monocolour from the same set.'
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
      viewLabel: 'Vue', viewList: 'Liste', viewCards: 'Cartes', viewStacked: 'Empilé',
      rarityAll: 'Rareté : toutes', rarityCommon: 'Commune', rarityUncommon: 'Peu commune', rarityRare: 'Rare', rarityMythic: 'Mythique',
      sortCmc: 'Tri : coût', sortName: 'Tri : nom', sortRarity: 'Tri : rareté', sortPrice: 'Tri : prix', sortRank: 'Tri : note',
      rankLabel: 'Note', priceLabel: 'Prix',
      priceTotal: 'Prix total', synergies: 'Synergies', rankingByCost: 'Classement par coût',
      typeOther: 'Autre',
      grpCreature: 'Créatures', grpInstant: 'Éphémères', grpSorcery: 'Rituels', grpEnchantment: 'Enchantements',
      grpArtifact: 'Artefacts', grpPlaneswalker: 'Planeswalkers', grpLand: 'Terrains', grpOther: 'Autres',
      setsTitle: 'Collections jouables : extensions principales depuis 2015', setsHint: 'Uniquement les extensions principales depuis 2015, avec au moins 12 cartes légales par couleur : 8 terrains de base complètent le paquet.', setsHerald: 'Héraut', yes: 'Oui', no: 'Non', details: 'Couleurs, raretés et types', setsFilter: 'Filtrer le set…', notPremier: '« {s} » n’est pas une extension principale. Tout set de type extension ou core convient ; Masters, Commander, Jumpstart, Secret Lair, The List et les mini-sets comme Aftermath sont exclus.', notPremierBadge: 'Set non principal',
      setsDifficulty: 'Difficulté', setsPriceSet: 'Prix du set', setsPriceNoTop3: 'Prix sans top 3',
      setsStrength: 'Force', setsStrengthNone: 'Sans données',
      setsStrengthTip: '{n} parties simulées entre les 10 paires du set et celles des 15 autres sets ({d}).',
      setsStrengthNote: 'Force : étoiles d\u2019après le taux de victoire en simulation IA contre les 15 autres sets (5 ≥ 57 %, 4 ≥ 53 %, 3 ≥ 48 %, 2 ≥ 45 %, 1 < 45 % ; moyenne du terrain 50 %).',
      diffTitle: 'Difficulté estimée pour monter la collection selon le minimum de cartes légales par couleur.',
      diff1: 'Très facile', diff2: 'Facile', diff3: 'Moyenne', diff4: 'Difficile', diff5: 'Très difficile',
      setsPriceHint: 'Prix indicatifs en USD : une copie de chaque carte unique du set (sans variantes d’art). « Prix du set » additionne toutes les cartes ; « Prix sans top 3 » retire les trois cartes les plus chères, pour voir le set sans ses bombes.',
      priceTitle: 'Prix d’une copie de chaque carte unique en USD selon Scryfall ({d}).', priceNoData: 'Pas de données de prix', setsPriceUpdated: 'Prix actualisés : {d}.',
      noTop3Title: 'Prix du set moins ses trois cartes les plus chères : {top}. Les trois font {sum}.',
      tpCreature: 'créatures', tpInstant: 'éphémères', tpSorcery: 'rituels', tpEnchantment: 'enchantements',
      tpArtifact: 'artefacts', tpPlaneswalker: 'planeswalkers', tpOther: 'autres', tpNone: 'pas de données de types',
      addOne: '+1', removeOne: '−1', removeAll: '✕',
      avgMv: 'VMC moy.', creatures: 'Créatures', spells: 'Sorts', lands: 'Terrains', basicTarget: 'Basiques',
      tplTitle: 'Modèle du booster', tplCat: 'Catégorie', tplRec: 'Recommandation', tplFn: 'Fonction',
      tplLands: 'Terrains de base', tplCreatures: 'Créatures', tplSpells: 'Autres sorts',
      tplFn1: 'Régularité de mana', tplFn2: 'Menaces et hérauts possibles', tplFn3: 'Interaction, pioche et synergies',
      tplMinTitle: 'Minimum par couleur',
      tplMin: 'au moins 6 cartes de coût 3 ou moins, une créature de coût 4 ou plus qui finit les parties et sert de héraut, 2 sorts qui retirent, ralentissent ou piochent, et tout monocolore du même set.'
    }
  };
  var lang = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
  function t(k, v) {
    var s = (TX[lang] && TX[lang][k]) || (TX.en && TX.en[k]) || TX.es[k] || k;
    return v ? s.replace(/\{(\w+)\}/g, function (m, n) { return v[n] == null ? m : v[n]; }) : s;
  }
  Object.assign(TX.es, { autoFill: 'Completar con criterio', autoFillTip: 'Rellena lo que falta con el criterio del generador: curva, rareza, interacción y heraldos; respeta lo que ya elegiste.',
    undo: 'Deshacer', dupBtn: 'Duplicar', copySuffix: 'copia', autoDone: 'Sobre completado: {n} cartas añadidas.', autoNothing: 'No hay nada que completar: el sobre ya está lleno.',
    copyList: 'Copiar lista', copyListDone: 'Lista copiada: {n} nombres.', copyListEmpty: 'La colección no tiene cartas.', copyListFail: 'No se pudo copiar la lista.', copyListTip: 'Copia los nombres por color («W - nombre en tu idioma — nombre en inglés»), ordenados por tu idioma.',
    undoDone: 'Cambio deshecho.', undoNone: 'No hay nada que deshacer.', dupDone: 'Duplicada como «{name}».',
    coachT: 'Avisos del sobre', coachInter: 'Falta interacción: ningún hechizo para quitar o frenar criaturas.', coachCurve: 'Curva alta: demasiadas criaturas de coste 4 o más.',
    coachLow: 'Pocas criaturas baratas: hacen falta al menos 3 de coste 2 o menos.', coachStar: 'Sin candidatas a heraldo: añade una criatura de coste 3 o más con habilidad.',
    coachRare: 'Muchas raras o míticas: sube el precio y se parece poco a un sobre real.',     coachOk: 'Curva, interacción y heraldos en orden.',
    bestT: 'La mejor carta para este sobre', bestScore: 'Nota', bestAdd: 'Añadir', bestWhy: 'Por qué',
    bestTip: 'Mira lo que ya tienes: valor, sinergia con tus cartas, huecos de curva y de función.' });
  Object.assign(TX.en, { autoFill: 'Complete with criteria', autoFillTip: 'Fills what is missing using the generator’s criteria: curve, rarity, interaction and heralds; keeps what you already chose.',
    undo: 'Undo', dupBtn: 'Duplicate', copySuffix: 'copy', autoDone: 'Pack completed: {n} cards added.', autoNothing: 'Nothing to complete: the pack is already full.',
    copyList: 'Copy list', copyListDone: 'List copied: {n} names.', copyListEmpty: 'The collection has no cards.', copyListFail: 'Could not copy the list.', copyListTip: 'Copies the names by colour (“W - your language name — English name”), sorted by your language.',
    undoDone: 'Change undone.', undoNone: 'Nothing to undo.', dupDone: 'Duplicated as “{name}”.',
    coachT: 'Pack warnings', coachInter: 'No interaction: no spell to remove or slow creatures.', coachCurve: 'High curve: too many creatures costing 4 or more.',
    coachLow: 'Few cheap creatures: you need at least 3 costing 2 or less.', coachStar: 'No herald candidates: add a creature costing 3+ with an ability.',
    coachRare: 'Many rares or mythics: it gets expensive and looks little like a real pack.',     coachOk: 'Curve, interaction and heralds look fine.',
    bestT: 'The best card for this pack', bestScore: 'Score', bestAdd: 'Add', bestWhy: 'Why',
    bestTip: 'It reads what you already have: value, synergy with your cards, curve and role gaps.' });
  Object.assign(TX.fr, { autoFill: 'Compléter avec critères', autoFillTip: 'Remplit ce qui manque avec les critères du générateur : courbe, rareté, interaction et hérauts ; garde vos choix.',
    undo: 'Annuler', dupBtn: 'Dupliquer', copySuffix: 'copie', autoDone: 'Booster complété : {n} cartes ajoutées.', autoNothing: 'Rien à compléter : le booster est déjà plein.',
    copyList: 'Copier la liste', copyListDone: 'Liste copiée : {n} noms.', copyListEmpty: 'La collection n’a pas de cartes.', copyListFail: 'Impossible de copier la liste.', copyListTip: 'Copie les noms par couleur (« W - nom dans votre langue — nom en anglais »), triés par votre langue.',
    undoDone: 'Modification annulée.', undoNone: 'Rien à annuler.', dupDone: 'Dupliquée sous « {name} ».',
    coachT: 'Alertes du booster', coachInter: 'Pas d’interaction : aucun sort pour retirer ou ralentir des créatures.', coachCurve: 'Courbe haute : trop de créatures à coût 4 ou plus.',
    coachLow: 'Peu de créatures bon marché : il en faut au moins 3 à coût 2 ou moins.', coachStar: 'Aucun héraut possible : ajoutez une créature de coût 3+ avec une capacité.',
    coachRare: 'Beaucoup de rares ou mythiques : le prix monte et ça ressemble peu à un vrai booster.',     coachOk: 'Courbe, interaction et hérauts en ordre.',
    bestT: 'La meilleure carte pour ce paquet', bestScore: 'Note', bestAdd: 'Ajouter', bestWhy: 'Pourquoi',
    bestTip: 'Il regarde ce que vous avez : valeur, synergie avec vos cartes, trous de courbe et de rôle.' });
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
  /* ---------- helpers compartidos de filtrado ---------- */
  function cardType(c) { return String((c && c.type) || '').toLowerCase(); }
  function cardCi(c) { return (c && Array.isArray(c.ci)) ? c.ci.slice() : []; }
  function cmcOf(c) {
    if (c && typeof c.cmc === 'number') return c.cmc;
    var m = String((c && (c.mana || (typeof manaOf === 'function' ? manaOf(c) : ''))) || '');
    var n = 0;
    (m.match(/\{[^}]*\}/g) || []).forEach(function (t) { var d = t.replace(/[{}]/g, ''); if (/^\d+$/.test(d)) n += +d; else if (d) n += 1; });
    return n;
  }
  var RARITY_RANK = { common: 0, uncommon: 1, rare: 2, mythic: 3 };
  function rarityOf(c) {
    if (c && c.rarity) return String(c.rarity).toLowerCase();
    var p = poolNamed(c && c.name);
    return p && p.rarity ? String(p.rarity).toLowerCase() : 'common';
  }
  function priceOf(c) {
    if (c && typeof c.price === 'number') return c.price;
    var p = poolNamed(c && c.name);
    if (p && typeof p.price === 'number') return p.price;
    if (p && p.prices && p.prices.usd) return parseFloat(p.prices.usd) || 0;
    try {
      if (typeof cardOf === 'function') {
        var cc = cardOf(c && c.name);
        if (cc && typeof cc.price === 'number') return cc.price;
      }
    } catch (e) {}
    return 0;
  }
  function dataCardOf(c) {
    if (!c) return null;
    var p = poolNamed(c.name);
    if (p) return p;
    try { if (typeof cardOf === 'function') { var cc = cardOf(c.name); if (cc) return cc; } } catch (e) {}
    return c;
  }
  /* Nota de la carta 0-9.8, la misma que usa el análisis de mazos.
     Las tierras básicas reciben una nota fija baja: son necesarias, pero no "bombas". */
  function rankOf(c) {
    if (!c) return 0;
    if (stackIsBasicName(c.name)) return 3.0;
    var p = dataCardOf(c);
    if (!p) return 0;
    if (p.land || stackTypeKey(p) === 'land') return 3.0;
    if (!p.type && !p.oracle) return 0;
    try {
      if (typeof anaCardGrade === 'function') {
        var g = anaCardGrade(p);
        if (g && typeof g.g === 'number') return g.g;
      }
    } catch (e) {}
    return 0;
  }
  function rankText(c) { var r = rankOf(c); return r ? r.toFixed(1) : '—'; }
  function priceText(c) { var p = priceOf(c); return p > 0 ? '$' + p.toFixed(2) : '—'; }
  function sortCards(a, b) {
    var key = String(S.sortBy || 'cmc');
    if (key === 'name') return String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
    if (key === 'rarity') return (RARITY_RANK[rarityOf(b)] || 0) - (RARITY_RANK[rarityOf(a)] || 0);
    if (key === 'price') return priceOf(b) - priceOf(a);
    if (key === 'rank') return rankOf(b) - rankOf(a) || priceOf(b) - priceOf(a) || String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
    return cmcOf(a) - cmcOf(b) || String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
  }
  function matchesFilters(c) {
    var filt = String(S.filter || '').toLowerCase().trim();
    var typeF = String(S.typeFilter || '').toLowerCase();
    var mvF = String(S.mvFilter || '');
    var ciF = String(S.ciFilter || '').toUpperCase();
    if (filt) {
      var en = String(c && c.name || '').toLowerCase();
      var loc = String(displayName(c) || '').toLowerCase();
      if (en.indexOf(filt) < 0 && loc.indexOf(filt) < 0) return false;
    }
    if (typeF) {
      var t = cardType(c);
      if (typeF === 'land') { if (!(c && c.land) && t.indexOf('land') < 0) return false; }
      else if (t.indexOf(typeF) < 0) return false;
    }
    if (mvF) {
      var mv = cmcOf(c);
      if (mvF === '7') { if (mv < 7) return false; }
      else if (mv !== +mvF) return false;
    }
    if (ciF) {
      var ci = cardCi(c);
      if (ciF === 'M') { if (ci.length < 2) return false; }
      else if (ciF === 'C') { if (ci.length) return false; }
      else if (ci.indexOf(ciF) < 0 || ci.length !== 1) return false;
    }
    if (S.rarityFilter) {
      if (rarityOf(c) !== S.rarityFilter) return false;
    }
    return true;
  }
  /* deshacer: cada vez que cambia el contenido de los sobres se guarda el estado anterior */
  var UNDO = { stack: [], last: null, lock: false };
  function trackChange() {
    var cur = JSON.stringify(S.packs);
    if (UNDO.last === null) { UNDO.last = cur; return; }
    if (cur !== UNDO.last) {
      if (!UNDO.lock) { UNDO.stack.push(UNDO.last); if (UNDO.stack.length > 60) UNDO.stack.shift(); }
      UNDO.last = cur;
    }
  }
  function undoReset() { UNDO.stack = []; UNDO.last = null; }
  function undo() {
    if (!UNDO.stack.length) { say(t('undoNone'), true); return false; }
    var prev = UNDO.stack.pop();
    UNDO.lock = true;
    try { S.packs = JSON.parse(prev); UNDO.last = prev; renderAll(); } finally { UNDO.lock = false; }
    say(t('undoDone'), false);
    return true;
  }
  function renderPack() { renderList(); renderAvail(); renderAnalysis(); trackChange(); }
  function renderAll() { renderHead(); renderColors(); renderPack(); }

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
    color: 'W', view: 'stacked', availView: 'stacked', rarityFilter: '', sortBy: 'cmc',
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
      S.list = (Array.isArray(arr) ? arr : []).filter(function (c) { return String((c && c.set) || '').toLowerCase() !== 'plst'; }).map(normCollection);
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
  /* nombre visible en el idioma de cartas elegido (ES/EN/FR), sin cambiar
     la clave interna en inglés que se guarda en la colección */
  function displayName(c) {
    if (!c) return '';
    var p = poolNamed(c.name) || c;
    try { if (typeof cardName === 'function') return cardName(p); } catch (e) {}
    return String(p.name || c.name || '');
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

  /* ---------- cartas del set ----------
     Primero la caché local (`effectcraft/cache/<set>.json`, la misma que usa el
     desafío del día): carga sin conexión y sin esperas. Si no está, se pide a
     Scryfall. Un fallo de red se explica en tu idioma, nunca con el texto inglés
     del navegador («Failed to fetch»). */
  /* Las cinco piezas (aviso de red, caché del set y sonda de conexión) viven
     en `js/herald_cache.js`: el generador y el desafío del día usan las mismas. */
  function HC() {
    if (!window.HeraldCache) throw new Error(t('errOffline'));
    return window.HeraldCache;
  }
  function netMsg(e) { return HC().netMsg(e, t('errOffline')); }
  function loadSetCards(code) {
    return HC().loadSetCards(code, { offline: t('errOffline'), empty: t('errEmpty'), load: t('errLoad') });
  }

  /* ---------- pool del set ---------- */
  function loadPool() {
    var code = String(S.set || '').trim().toLowerCase();
    if (!/^[a-z0-9]{2,8}$/.test(code)) { say(t('errSet'), true); return Promise.resolve(null); }
    if (code === 'plst') { say('«The List» (PLST) mezcla sets y no es una colección válida.', true); return Promise.resolve(null); }
    if (code === 'sld') { say('Secret Lairs (SLD) es el único set baneado del formato.', true); return Promise.resolve(null); }
    var meta = SET_STATS.filter(function (x) { return String(x.code || '').toLowerCase() === code; })[0];
    if (!meta || String(meta.released || '').slice(0, 4) < '2015') {
      say('Ese set no es legal: la colección debe ser de 2015 o posterior.', true);
      return Promise.resolve(null);
    }
    if (!isPremier(code)) { say(t('notPremier', { s: code.toUpperCase() }), true); return Promise.resolve(null); }
    if (S.poolCache[code]) { S.pool = S.poolCache[code]; S.poolSet = code; afterPool(); return Promise.resolve(S.pool); }
    say(t('loading', { set: code.toUpperCase() }), false);
    return loadSetCards(code).then(function (list) {
      var out = (list || []).filter(function (c) {
        if (!c || !c.name || c.land) return false;
        if (String(c.set || '').toLowerCase() !== code) return false;  /* mismo símbodo de colección */
        if (Array.isArray(c.promo_types) && c.promo_types.indexOf('thelist') >= 0) return false;
        if ((c.ci || []).length !== 1) return false;          /* monocolor, como el generador */
        return true;
      });
      if (!out.length) { say(t('errNotInSet', { n: code, set: code.toUpperCase() }), true); return null; }
      S.pool = out; S.poolSet = code; S.poolCache[code] = out;
      afterPool();
      return out;
    }).catch(function (e) {
      say('No se pudo cargar el set: ' + netMsg(e), true);
      return null;
    });
  }
  function afterPool() {
    var by = COLORS.map(function (c) {
      return colorName(c) + ' ' + S.pool.filter(function (x) { return (x.ci || [])[0] === c; }).length;
    }).join(' · ');
    say(t('poolOk', { set: S.poolSet.toUpperCase(), n: S.pool.length, by: by }), false);
    hydrateMana();
    renderPack();
  }
  function findPool(name, color) {
    var low = String(name || '').trim().toLowerCase();
    if (!low) return null;
    function matches(c, prefix) {
      var en = String(c.name || '').toLowerCase();
      var es = String(displayName(c) || '').toLowerCase();
      if (prefix) return en.indexOf(low) === 0 || es.indexOf(low) === 0;
      return en === low || es === low;
    }
    var hits = S.pool.filter(function (c) { return matches(c, false); });
    if (!hits.length) {
      hits = S.pool.filter(function (c) { return matches(c, true); });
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
  /* ---------- vista apilada: columnas por tipo + arte recortado ---------- */
  function stackTypeKey(c) {
    var p = poolNamed(c && c.name) || c || {};
    var cc = null;
    try { if (typeof cardOf === 'function' && c && c.name) cc = cardOf(c.name); } catch (e) {}
    var ty = String((p && (p.type || p.t)) || (c && c.type) || (cc && cc.type) || '').toLowerCase();
    var basic = COLORS.some(function (k) { return String(BASIC[k]).toLowerCase() === String(c && c.name || '').toLowerCase(); });
    if (basic || /land/i.test(ty)) return 'land';
    if (/creature/i.test(ty)) return 'creature';
    if (/instant/i.test(ty)) return 'instant';
    if (/sorcery/i.test(ty)) return 'sorcery';
    if (/enchantment/i.test(ty)) return 'enchantment';
    if (/artifact/i.test(ty)) return 'artifact';
    if (/planeswalker/i.test(ty)) return 'planeswalker';
    return 'other';
  }
  function stackTypeLabel(k) {
    return t({ creature: 'grpCreature', instant: 'grpInstant', sorcery: 'grpSorcery',
      enchantment: 'grpEnchantment', artifact: 'grpArtifact', planeswalker: 'grpPlaneswalker',
      land: 'grpLand', other: 'grpOther' }[k] || 'grpOther');
  }
  function stackIsBasicName(n) {
    var nm = String(n || '').toLowerCase();
    return COLORS.some(function (k) { return String(BASIC[k]).toLowerCase() === nm; });
  }
  function stackSrcOf(c) {
    if (!c) return '';
    var p = poolNamed(c.name);
    var cc = null;
    try { if (typeof cardOf === 'function') cc = cardOf(c.name); } catch (e) {}
    try { if (!cc && stackIsBasicName(c.name) && typeof basicCard === 'function') cc = basicCard(c.name); } catch (e) {}
    var ccImg = '';
    var locImg = '';
    try { if (typeof cardImg === 'function') locImg = cardImg(p || cc || c); } catch (e) {}
    try { if (!locImg && typeof locSmall === 'function') locImg = locSmall(p || cc || c); } catch (e) {}
    try { if (cc && typeof cardImg === 'function') ccImg = cardImg(cc); } catch (e) {}
    return locImg || c.img || c.sm || (p && (p.img || p.sm)) || ccImg || (cc && (cc.img || cc.sm)) || '';
  }
  function cardThumb(c) {
    if (!c) return '';
    var p = poolNamed(c.name) || c;
    try { if (typeof locSmall === 'function') { var s = locSmall(p); if (s) return s; } } catch (e) {}
    try { if (typeof cardImg === 'function') { var n = cardImg(p); if (n) return n; } } catch (e) {}
    return c.sm || c.img || (p.sm || p.img) || '';
  }
  function renderStacked(wrap, items, opts) {
    opts = opts || {};
    var order = ['creature', 'instant', 'sorcery', 'enchantment', 'artifact', 'planeswalker', 'land', 'other'];
    var byType = {};
    (items || []).forEach(function (it) {
      var c = it.card || it;
      var k = stackTypeKey(c);
      if (!byType[k]) byType[k] = [];
      byType[k].push(it);
    });
    var html = order.filter(function (k) { return byType[k] && byType[k].length; }).map(function (k) {
      var total = byType[k].reduce(function (s, it) { return s + (it.count || 1); }, 0);
      var rows = byType[k].map(function (it) {
        var c = it.card || it;
        var nm = it.name || (c && c.name) || '';
        var shown = displayName(c) || nm;
        var src = stackSrcOf(c);
        var row = '<div class="brow' + (src ? '' : ' noart') + '" data-card="' + esc(nm) + '"' +
          (opts.rowAttr ? ' ' + opts.rowAttr(it) : '') + ' title="' + esc(shown) + '"' +
          (src ? ' style="background-image:url(&quot;' + esc(src) + '&quot;)"' : '') + '>';
        if (!src) row += '<span class="browname">' + esc(shown) + '</span>';
        if ((it.count || 1) > 1) row += '<span class="browqty">' + (it.count || 1) + '×</span>';
        if (opts.actions) row += '<div class="browacts">' + opts.actions(it) + '</div>';
        row += '</div>';
        if (opts.meta === true) {
          row = '<div class="browcard">' + row +
            '<div class="browmeta"><span class="rk" title="' + esc(t('rankLabel')) + '">★ ' + rankText(c) + '</span>' +
            '<span class="pr" title="' + esc(t('priceLabel')) + '">' + priceText(c) + '</span></div></div>';
        }
        return row;
      }).join('');
      return '<div class="bgroup"><h4><span>' + esc(stackTypeLabel(k)) + '</span><span>' + total + '</span></h4>' + rows + '</div>';
    }).join('');
    wrap.className = 'blist';
    wrap.innerHTML = html || '<p class="mu sm" style="padding:6px">' + esc(opts.empty || '') + '</p>';
  }

  function renderList() {
    var wrap = el('ccCards');
    if (!wrap) return;
    wrap.className = 'cardlist';
    var all = S.packs[S.color] || [];
    /* agrupa duplicados (p. ej. básicas rellenadas) en una sola fila con contador */
    var groups = [];
    all.forEach(function (c) {
      var key = String(c && c.name || '').toLowerCase();
      var g = groups.find(function (x) { return x.key === key; });
      if (g) { g.count++; }
      else { groups.push({ key: key, name: (c && c.name) || '', count: 1, card: c }); }
    });
    el('ccAc').innerHTML = S.pool.filter(function (c) { return (c.ci || [])[0] === S.color; })
      .slice(0, 900).map(function (c) {
        var shown = displayName(c) || c.name;
        return '<option value="' + esc(shown) + '">' + esc(shown !== c.name ? c.name : '') + '</option>';
      }).join('');
    if (!groups.length) {
      wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('empty')) + '</p>';
      return;
    }
    groups.sort(function (a, b) { return sortCards(a.card, b.card); });
    try { if (typeof queueLoc === 'function') queueLoc(groups.map(function (g) { return poolNamed(g.name) || g.card; })); } catch (e) {}
    var view = String(S.view || 'list');
    var controls = function (g) {
      return '<button class="sw" type="button" data-dec="' + esc(g.name) + '" title="' + esc(t('removeOne')) + '">' + esc(t('removeOne')) + '</button>' +
        '<button class="sw" type="button" data-inc="' + esc(g.name) + '" title="' + esc(t('addOne')) + '">' + esc(t('addOne')) + '</button>' +
        '<select class="ccMove" data-move="' + esc(g.name) + '" title="' + esc(t('moveTitle')) + '" style="width:52px;font-size:11px">' +
          COLORS.map(function (cc) { return '<option value="' + cc + '"' + (cc === S.color ? ' selected' : '') + '>' + cc + '</option>'; }).join('') +
        '</select>' +
        '<button class="sw" type="button" data-rmname="' + esc(g.name) + '" title="' + esc(t('del')) + '">' + esc(t('removeAll')) + '</button>';
    };
    if (view === 'cards') {
      wrap.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;padding:4px">' +
        groups.map(function (g) {
          var c = g.card;
          var img = cardThumb(c);
          return '<div class="cline" data-card="' + esc(g.name) + '" data-nm="' + esc(g.name) + '" style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:4px;border:1px solid #ffffff12;border-radius:8px">' +
            (img ? '<img src="' + esc(img) + '" alt="" style="width:96px;height:134px;object-fit:cover;border-radius:7px">' : '<div style="width:96px;height:134px;background:#111;border-radius:7px"></div>') +
            '<span class="q" style="position:relative;top:-22px;background:#000a;padding:1px 6px;border-radius:999px">' + g.count + '×</span>' +
            '<span class="n" style="font-size:12px;text-align:center;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(displayName(c)) + '</span>' +
            '<span class="m" style="font-size:11px">' + mana(manaOf(c)) + '</span>' +
            '<span class="mu xs" style="font-size:10px;white-space:nowrap">★ ' + rankText(c) + ' · ' + priceText(c) + '</span>' +
            '<div class="row tight" style="flex-wrap:wrap;justify-content:center">' + controls(g) + '</div></div>';
        }).join('') + '</div>';
      return;
    }
    if (view === 'stacked') {
      renderStacked(wrap, groups, {
        empty: t('empty'),
        actions: function (g) {
          var nm = g.name || '';
          var html = '<button class="browdel" type="button" data-dec="' + esc(nm) + '" title="' + esc(t('removeOne')) + '">−</button>';
          if (stackIsBasicName(nm)) html += '<button class="browdel" type="button" data-inc="' + esc(nm) + '" title="' + esc(t('addOne')) + '">+</button>';
          html += '<button class="browdel" type="button" data-rmname="' + esc(nm) + '" title="' + esc(t('removeAll')) + '">✕</button>';
          html += '<select class="ccMove" data-move="' + esc(nm) + '" title="' + esc(t('moveTitle')) + '">' +
            COLORS.map(function (cc) { return '<option value="' + cc + '"' + (cc === S.color ? ' selected' : '') + '>' + cc + '</option>'; }).join('') + '</select>';
          return html;
        }
      });
      return;
    }
    /* list (default): solo título y coste, como la lista de captain.html */
    wrap.innerHTML = groups.map(function (g) {
      var c = g.card;
      return '<div class="cline" data-card="' + esc(g.name) + '" data-nm="' + esc(g.name) + '" style="display:flex;align-items:center;gap:6px">' +
        '<span class="q">' + g.count + '×</span>' +
        '<span class="n" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(displayName(c)) + '</span>' +
        '<span class="m">' + mana(manaOf(c)) + '</span>' +
        '<span class="mu xs" style="white-space:nowrap" title="' + esc(t('rankLabel')) + '">★ ' + rankText(c) + '</span>' +
        '<span class="mu xs" style="white-space:nowrap" title="' + esc(t('priceLabel')) + '">' + priceText(c) + '</span>' +
        controls(g) + '</div>';
    }).join('');
  }
  function countInPack(name) {
    var low = String(name || '').toLowerCase();
    return (S.packs[S.color] || []).filter(function (x) { return String(x && x.name || '').toLowerCase() === low; }).length;
  }
  function renderAvail() {
    var wrap = el('ccAvail');
    if (!wrap) return;
    wrap.className = 'cardlist';
    if (!S.poolSet) { wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('errLoad')) + '</p>'; return; }
    var poolCards = S.pool.filter(function (c) { return (c.ci || [])[0] === S.color; });
    /* solo las que no están ya en el sobre (no básicas) */
    var avail = poolCards.filter(function (c) { return countInPack(c.name) === 0; });
    /* la tierra básica del color siempre está disponible: es la que completa el paquete */
    var basicName = BASIC[S.color];
    var basicObj = null;
    try { if (typeof basicCard === 'function') basicObj = basicCard(basicName); } catch (e) {}
    basicObj = Object.assign({ name: basicName, type: 'Basic Land', land: true, basic: true,
      ci: [S.color], img: '', sm: '', cmc: 0, mana: '' }, basicObj || {});
    avail.push(basicObj);
    avail = avail.filter(matchesFilters);
    if (!avail.length) { wrap.innerHTML = '<p class="mu sm" style="padding:6px">' + esc(t('empty')) + '</p>'; return; }
    avail.sort(sortCards);
    try { if (typeof queueLoc === 'function') queueLoc(avail.slice(0, 200)); } catch (e) {}
    var view = String(S.availView || 'list');
    var addBtn = function (name) {
      return '<button class="btn sec sm" type="button" data-addavail="' + esc(name) + '">+</button>';
    };
    if (view === 'cards') {
      wrap.className = 'cardlist bcards';
      wrap.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;padding:4px">' +
        avail.slice(0, 200).map(function (c) {
          var img = cardThumb(c);
          return '<div class="cline" data-avail="' + esc(c.name) + '" data-nm="' + esc(c.name) + '" style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:4px;border:1px solid #ffffff12;border-radius:8px">' +
            (img ? '<img src="' + esc(img) + '" alt="" style="width:96px;height:134px;object-fit:cover;border-radius:7px">' : '<div style="width:96px;height:134px;background:#111;border-radius:7px"></div>') +
            '<span class="n" style="font-size:12px;text-align:center;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(displayName(c)) + '</span>' +
            '<span class="m" style="font-size:11px">' + mana(manaOf({ name: c.name, mana: c.mana })) + '</span>' +
            '<span class="mu xs" style="font-size:10px;white-space:nowrap">★ ' + rankText(c) + ' · ' + priceText(c) + '</span>' +
            '<div class="row tight" style="flex-wrap:wrap;justify-content:center">' + addBtn(c.name) + '</div></div>';
        }).join('') + '</div>';
      return;
    }
    if (view === 'stacked') {
      renderStacked(wrap, avail.slice(0, 200), {
        empty: t('empty'),
        rowAttr: function (c) { return 'data-avail="' + esc(c.name) + '"'; },
        actions: function (c) {
          return '<button class="browdel" type="button" data-addavail="' + esc(c.name) + '" title="' + esc(t('addOne')) + '">+</button>';
        }
      });
      return;
    }
    /* list (default) */
    wrap.innerHTML = avail.slice(0, 200).map(function (c) {
      return '<div class="cline" data-avail="' + esc(c.name) + '" data-nm="' + esc(c.name) + '" style="display:flex;align-items:center;gap:6px">' +
        '<span class="n" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(displayName(c)) + '</span>' +
        '<span class="m">' + mana(manaOf({ name: c.name, mana: c.mana })) + '</span>' +
        '<span class="mu xs" style="white-space:nowrap" title="' + esc(t('rankLabel')) + '">★ ' + rankText(c) + '</span>' +
        '<span class="mu xs" style="white-space:nowrap" title="' + esc(t('priceLabel')) + '">' + priceText(c) + '</span>' +
        addBtn(c.name) + '</div>';
    }).join('');
  }
  /* Plantilla del sobre: banda recomendada por categoría y mínimos de calidad.
     Los números se pintan con lo que hay ahora mismo en el sobre abierto. */
  function tplHtml(basics, creatures, spells) {
    function row(label, val, a, b, fn) {
      var ok = val >= a && val <= b;
      return '<tr>' +
        '<td style="padding:5px 6px 5px 0;border-top:1px solid #ffffff14">' + esc(label) + '</td>' +
        '<td style="padding:5px 6px;border-top:1px solid #ffffff14;white-space:nowrap;font-weight:700;color:' + (ok ? 'var(--tx,#e9e4d8)' : '#de6658') + '">' +
          val + ' <span class="mu xs" style="font-weight:400">(' + a + '-' + b + ')</span></td>' +
        '<td class="mu xs" style="padding:5px 0;border-top:1px solid #ffffff14">' + esc(fn) + '</td>' +
        '</tr>';
    }
    return '<div class="panel flat" style="margin-top:10px">' +
      '<h3 style="margin:0 0 6px">' + esc(t('tplTitle')) + '</h3>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
      '<thead><tr class="mu xs" style="text-align:left">' +
      '<th style="text-align:left;padding-bottom:4px">' + esc(t('tplCat')) + '</th>' +
      '<th style="text-align:left;padding-bottom:4px">' + esc(t('tplRec')) + '</th>' +
      '<th style="text-align:left;padding-bottom:4px">' + esc(t('tplFn')) + '</th></tr></thead><tbody>' +
      row(t('tplLands'), basics, 6, 9, t('tplFn1')) +
      row(t('tplCreatures'), creatures, 7, 11, t('tplFn2')) +
      row(t('tplSpells'), spells, 2, 7, t('tplFn3')) +
      '</tbody></table>' +
      '<p class="mu xs" style="margin:8px 0 0;line-height:1.45"><b>' + esc(t('tplMinTitle')) + ':</b> ' +
      esc(t('tplMin')) + '</p></div>';
  }
  /* avisos del sobre: interacción, curva, heraldos y rareza (solo cuando hay cartas de verdad) */
  function coachHtml(list) {
    var G = window.__heraldCriteria;
    var real = list.map(function (c) { return poolNamed(c.name); }).filter(Boolean);
    if (!G || real.length < 6) return '';
    var spells = real.filter(function (c) { return !c.land; });
    var msgs = [];
    if (!spells.some(G.isRemoval)) msgs.push(t('coachInter'));
    var cre = spells.filter(function (c) { return c.creature; });
    var high = cre.filter(function (c) { return (c.cmc || 0) >= 4; }).length;
    var low = cre.filter(function (c) { return (c.cmc || 0) <= 2; }).length;
    if (cre.length >= 4 && high > 3) msgs.push(t('coachCurve'));
    if (cre.length >= 4 && low < 3) msgs.push(t('coachLow'));
    if (!spells.some(G.isStar)) msgs.push(t('coachStar'));
    if (spells.filter(function (c) { return c.rarity === 'rare' || c.rarity === 'mythic'; }).length > 3) msgs.push(t('coachRare'));
    var ok = !msgs.length;
    return '<div class="hp-coach' + (ok ? ' ok' : '') + '"><b>' + esc(t('coachT')) + '</b><ul>' +
      (ok ? '<li>' + esc(t('coachOk')) + '</li>' : msgs.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('')) + '</ul></div>';
  }
  /* La mejor carta que queda para este sobre, con el motivo. Lee lo que ya
     hay: valor, sinergia, huecos de curva y de función (`js/pack_ai.js`). */
  function bestHtml(list) {
    var AI = window.__packAI;
    if (!AI || !S.poolSet) return '';
    var cards = (S.pool || []).filter(function (c) { return (c.ci || [])[0] === S.color && !c.land; });
    if (!cards.length) return '';
    var real = (list || []).map(function (x) { return poolNamed(x.name); }).filter(Boolean);
    var pick;
    try { pick = AI.pickBest(cards, real); } catch (e) { return ''; }
    if (!pick || !pick.card) return '';
    var c = pick.card;
    var img = c.img || c.sm || '';
    return '<div class="panel flat" style="margin-top:10px">' +
      '<div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<h3 style="margin:0">' + esc(t('bestT')) + '</h3>' +
        '<span class="badge sm" title="' + esc(t('bestScore')) + '">' + pick.score.toFixed(1) + '/10</span>' +
      '</div>' +
      '<p class="mu xs" style="margin:4px 0 8px">' + esc(t('bestTip')) + '</p>' +
      '<div class="row" style="align-items:flex-start;gap:10px;flex-wrap:wrap">' +
        (img ? '<img src="' + esc(img) + '" alt="' + esc(displayName(c)) + '" loading="lazy" style="width:92px;border-radius:6px">' : '') +
        '<div style="flex:1;min-width:180px">' +
          '<div style="font-weight:700">' + esc(displayName(c)) + ' <span class="mu xs">' + esc(AI.brief(c)) + '</span></div>' +
          '<ul class="mu xs" style="margin:6px 0 8px 16px;padding:0;line-height:1.45">' +
            pick.reasons.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') +
          '</ul>' +
          '<button class="btn sec sm" type="button" data-addavail="' + esc(c.name) + '">' + esc(t('bestAdd')) + '</button>' +
        '</div>' +
      '</div></div>';
  }

  function renderAnalysis() {
    var wrap = el('ccAnalysis');
    if (!wrap) return;
    var list = S.packs[S.color] || [];
    /* curva de maná + heurísticas ligeras */
    var curve = [0,0,0,0,0,0,0,0];
    var types = {};
    var creatures = 0, spells = 0, lands = 0, basics = 0;
    var cmcSum = 0, nonLandN = 0;
    var BASIC_NAMES = COLORS.map(function (c) { return String(BASIC[c] || '').toLowerCase(); });
    list.forEach(function (c) {
      var p = poolNamed(c.name);
      var tp = p ? String(p.type || '') : '';
      var isBasic = BASIC_NAMES.indexOf(String(c.name || '').toLowerCase()) >= 0;
      var isLand = isBasic || (p && (p.land === true || /land/i.test(tp)));
      var isCreature = !isLand && /creature/i.test(tp);
      if (isLand) { lands++; if (isBasic) basics++; }
      else if (isCreature) { creatures++; }
      else { spells++; }
      var mv = cmcOf(c);
      if (!isLand) {
        var ci = mv; if (ci > 7) ci = 7; curve[ci]++;
        cmcSum += mv; nonLandN++;
      }
      var key = tp ? tp.split('—')[0].trim() : (isBasic ? 'Basic Land' : 'Otro');
      types[key] = (types[key] || 0) + 1;
    });
    var avgMv = nonLandN ? (cmcSum / nonLandN) : 0;
    var max = Math.max.apply(null, curve.concat([1]));
    var bars = curve.map(function (v, i) {
      var h = Math.round((v / max) * 48);
      return '<div style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
        '<div style="width:18px;height:' + h + 'px;background:var(--au,#c9a227);border-radius:2px 2px 0 0"></div>' +
        '<span class="mu xs">' + (i === 7 ? '7+' : i) + '</span>' +
        '<span class="mu xs">' + v + '</span></div>';
    }).join('');
    var typeRows = Object.keys(types).map(function (k) { return '<span class="badge sm">' + esc(k) + ' ' + types[k] + '</span>'; }).join(' ');
    var heur =
      '<span class="badge sm">' + esc(t('avgMv')) + ' ' + avgMv.toFixed(2) + '</span>' +
      '<span class="badge sm">' + esc(t('creatures')) + ' ' + creatures + '</span>' +
      '<span class="badge sm">' + esc(t('spells')) + ' ' + spells + '</span>' +
      '<span class="badge sm">' + esc(t('lands')) + ' ' + lands + '</span>' +
      '<span class="badge sm">' + esc(t('basicTarget')) + ' ' + basics + '/8</span>';
    /* precio total del sobre */
    var priceTotal = 0;
    list.forEach(function (c) { priceTotal += priceOf(c); });
    wrap.innerHTML =
      '<div class="panel flat" style="margin-top:4px"><h3 style="margin:0 0 6px">' + esc(t('analysisTitle')) + '</h3>' +
      '<div class="mu xs" style="margin-bottom:6px">' + list.length + '/' + PER + ' cartas</div>' +
      '<div style="display:flex;align-items:flex-end;gap:4px;min-height:78px;margin:8px 0 8px;padding-top:8px;overflow:visible">' + bars + '</div>' +
      '<div class="row tight" style="flex-wrap:wrap;gap:4px;margin-bottom:4px">' + typeRows + '</div>' +
      '<div class="row tight" style="flex-wrap:wrap;gap:4px;margin-bottom:8px">' + heur + '</div>' +
      '<div class="mu xs" style="margin-bottom:4px;font-weight:600">' + esc(t('priceTotal')) + ': $' + priceTotal.toFixed(2) + '</div>' +
      coachHtml(list) +
      '</div>' +
      tplHtml(basics, creatures, spells) +
      bestHtml(list);
  }
  /* Dificultad estimada: menos cartas legales por color = menos opciones para montar
     el sobre y, por tanto, más difícil. No mide complejidad de mecánicas. */
  function setDifficulty(s) {
    var min = Math.min.apply(null, COLORS.map(function (c) { return (s.colors && s.colors[c]) || 0; }));
    if (min >= 50) return 1;
    if (min >= 40) return 2;
    if (min >= 30) return 3;
    if (min >= 20) return 4;
    return 5;
  }
  function diffHtml(n) {
    var color = { 1: '#67c27c', 2: '#9acd5a', 3: '#d9b44a', 4: '#e08a45', 5: '#de6658' }[n] || '#d9b44a';
    return '<span style="color:' + color + ';font-weight:600;white-space:nowrap" title="' + esc(t('diffTitle')) + '">' +
      esc(t('diff' + n)) + '</span>';
  }
  /* Tipos de carta por color, en una línea: W criaturas 13, instantáneos 4 · U ... */
  function typeDetail(code) {
    var tt = SET_TYPES[code];
    if (!tt) return '<span class="mu xs">' + esc(t('tpNone')) + '</span>';
    var keys = [['creature', 'tpCreature'], ['instant', 'tpInstant'], ['sorcery', 'tpSorcery'],
      ['enchantment', 'tpEnchantment'], ['artifact', 'tpArtifact'], ['planeswalker', 'tpPlaneswalker'], ['other', 'tpOther']];
    var out = COLORS.map(function (c) {
      var r = tt[c] || {};
      var parts = keys.filter(function (k) { return (r[k[0]] || 0) > 0; })
        .map(function (k) { return t(k[1]) + ' ' + r[k[0]]; });
      return parts.length ? '<b style="color:var(--au,#c9a227)">' + c + '</b> ' + esc(parts.join(', ')) : '';
    }).filter(Boolean).join(' · ');
    return out || '<span class="mu xs">' + esc(t('tpNone')) + '</span>';
  }
  function moneyCell(v, updated) {
    if (v == null || !isFinite(Number(v))) {
      return '<span class="mu xs" title="' + esc(t('priceNoData')) + '">—</span>';
    }
    var title = updated ? t('priceTitle', { d: updated }) : t('priceNoData');
    return '<span style="white-space:nowrap" title="' + esc(title) + '">$' + Number(v).toFixed(2) + '</span>';
  }

  /* ---------- Estudio teórico de sets (2015-2026) ---------- */
  function renderStudy() {
    var box = el('ccStudy');
    if (!box) return;
    var D = window.__HERALD_STUDY;
    if (!D) { box.innerHTML = ''; return; }
    function listHtml(list, idx) {
      var h = '<div class="study-list" id="st-' + list.id + '"' + (idx ? ' hidden' : '') + '>' +
        '<p class="mu xs" style="margin:0 0 10px">' + esc(list.note) + '</p>' +
        '<div style="overflow:auto;border:1px solid #ffffff12;border-radius:8px">' +
        '<table class="cc-sets study-top" style="width:100%;border-collapse:collapse;font-size:12px">' +
        '<thead><tr><th style="width:34px">#</th><th style="text-align:left">Expansión</th><th style="width:56px">Año</th>' +
        '<th style="width:82px">Coste</th><th style="text-align:left">Por qué destaca con estas restricciones</th></tr></thead><tbody>';
      list.top.forEach(function (r) {
        h += '<tr>' +
          '<td style="color:var(--au);font-weight:700">' + r.n + '</td>' +
          '<td style="text-align:left"><b>' + esc(r.code) + '</b> ' + esc(r.name) + '</td>' +
          '<td>' + esc(String(r.year)) + '</td>' +
          '<td style="white-space:nowrap">' + esc(r.cost) + '</td>' +
          '<td class="why">' + esc(r.why) + '</td>' +
          '</tr>';
      });
      h += '</tbody></table></div>';
      list.tiers.forEach(function (tier) {
        h += '<div class="study-tier tone-' + esc(tier.tone) + '">' +
          '<div class="th"><span class="rank">' + esc(tier.rank) + '</span><b>' + esc(tier.label) + '</b>' +
          '<span class="mu xs">' + esc(tier.note) + '</span><span class="cost">' + esc(tier.cost) + '</span></div>' +
          '<p class="mu xs" style="margin:6px 0 0">' + esc(tier.why) + '</p>' +
          '<div class="chips">';
        tier.sets.forEach(function (s) {
          h += '<span class="chip"><b>' + esc(s.code) + '</b>' + esc(s.name) + '<em>' + esc(String(s.year)) + '</em></span>';
        });
        h += '</div></div>';
      });
      h += '</div>';
      return h;
    }
    var html = '<div class="study">' +
      '<span class="eyebrow">Estudio de sets · 2015–2026</span>' +
      '<h3 style="margin:6px 0 4px;font-size:clamp(22px,3vw,30px)">¿Qué set juega mejor?</h3>' +
      '<p class="mu sm" style="margin:0 0 4px">' + esc(D.scope) + ' Dos rankings con las mismas restricciones del formato, del mejor al peor set para jugar a Heraldo.</p>' +
      '<div class="study-warn"><span style="color:var(--au);font-weight:700;white-space:nowrap">Teoría</span>' +
      '<span>' + esc(D.warning) + '</span></div>' +
      '<p class="mu xs" style="margin:0 0 4px">' + esc(D.method) + '</p>' +
      '<div class="study-tabs">';
    D.lists.forEach(function (l, i) {
      html += '<button class="btn sm' + (i ? '' : ' on') + '" type="button" data-st="' + esc(l.id) + '">' +
        esc(l.tag) + ' · ' + esc(l.title) + '</button>';
    });
    html += '</div>';
    D.lists.forEach(function (l, i) { html += listHtml(l, i); });
    html += '<p class="mu xs" style="margin:12px 0 0">' + esc(D.gap) + '</p>' +
      '<p class="mu xs" style="margin:6px 0 0">Actualizado el ' + esc(D.updated) + ' · estudio preliminar, sujeto a cambios tras las primeras pruebas en mesa.</p>' +
      '</div>';
    box.innerHTML = html;
    var tabs = box.querySelectorAll('.study-tabs [data-st]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        var id = this.getAttribute('data-st');
        for (var j = 0; j < tabs.length; j++) tabs[j].classList.toggle('on', tabs[j] === this);
        var lists = box.querySelectorAll('.study-list');
        for (var k = 0; k < lists.length; k++) lists[k].hidden = (lists[k].id !== 'st-' + id);
      });
    }
  }

  function renderSets() {
    var wrap = el('ccSets');
    if (!wrap) return;
    /* Solo colecciones jugables: al menos 12 cartas legales por color
       (las 8 tierras básicas completan el paquete de 20). */
    /* Fuerza medida en simulaciones IA (`js/set_ratings.js`). Se calcula antes
       de ordenar: los sets medidos van primero. */
    var RAT = null;
    try { RAT = window.__setRatings ? window.__setRatings.report() : null; } catch (e) { RAT = null; }
    var bySet = {};
    if (RAT && RAT.rows) RAT.rows.forEach(function (r) { bySet[String(r.set).toUpperCase()] = r; });
    var list = SET_STATS.filter(function (s) {
      if (EXCLUDED_SETS[String(s.code || '').toUpperCase()]) return false;
      if (s.premier === false) return false;
      if (String(s.released || '').slice(0, 4) < '2015') return false;
      return ['W','U','B','R','G'].every(function (c) { return (s.colors[c] || 0) >= MIN_PACK_NONBASIC; });
    }).sort(function (a, b) {
      var ra = bySet[String(a.code || '').toUpperCase()] ? 1 : 0;
      var rb = bySet[String(b.code || '').toUpperCase()] ? 1 : 0;
      if (ra !== rb) return rb - ra;
      if (ra && rb) return bySet[String(b.code).toUpperCase()].wr - bySet[String(a.code).toUpperCase()].wr;
      return String(b.released || '').localeCompare(String(a.released || ''));
    });
    var lastPrice = Object.keys(SET_PRICES).map(function (k) {
      return SET_PRICES[k] && SET_PRICES[k].updated;
    }).filter(Boolean).sort().pop() || '';
    var priceHint = t('setsPriceHint') + (lastPrice ? ' ' + t('setsPriceUpdated', { d: lastPrice }) : '');
    function strengthCell(code) {
      var r = bySet[String(code).toUpperCase()];
      if (!r) return '<span class="mu xs">' + esc(t('setsStrengthNone')) + '</span>';
      var stars = '';
      for (var i = 0; i < 5; i++) stars += i < r.stars ? '★' : '☆';
      var when = r.games && RAT.at ? new Date(RAT.at).toLocaleDateString() : '';
      var tip = t('setsStrengthTip', { n: r.games, d: when });
      var pc = (Math.round(r.wr * 1000) / 10).toFixed(1).replace('.', ',');
      return '<span title="' + esc(tip) + '" style="white-space:nowrap"><b style="color:#f0c040;letter-spacing:1px">' + stars +
        '</b><br><span class="mu xs">' + pc + ' %</span></span>';
    }
    var html = '<div class="mu xs" style="margin-bottom:8px">' + esc(t('setsHint')) + '</div>' +
      '<div class="row tight" style="margin:0 0 8px;align-items:center">' +
        '<input id="ccSetFilter" autocomplete="off" placeholder="' + esc(t('setsFilter')) + '" style="flex:1;min-width:180px">' +
        '<span class="mu xs" id="ccSetCount"></span>' +
      '</div>' +
      '<div style="max-height:560px;overflow:auto;border:1px solid #ffffff12;border-radius:8px">' +
      '<table class="cc-sets" style="width:100%;border-collapse:collapse;font-size:12px">' +
      '<thead><tr><th style="text-align:left">Set</th><th>Total</th><th>W</th><th>U</th><th>B</th><th>R</th><th>G</th><th>' + esc(t('setsHerald')) + '</th><th>' + esc(t('setsStrength')) + '</th><th>' + esc(t('setsDifficulty')) + '</th><th>' + esc(t('setsPriceSet')) + '</th><th title="' + esc(t('setsPriceNoTop3')) + '">' + esc(t('setsPriceNoTop3')) + '</th></tr></thead>';
    list.forEach(function (s) {
      var ok = ['W','U','B','R','G'].every(function (c) { return (s.colors[c] || 0) >= MIN_PACK_NONBASIC; });
      var price = SET_PRICES[s.code] || null;
      var det = ['W','U','B','R','G'].map(function (c) {
        var r = s.rc[c] || { C: 0, U: 0, R: 0, M: 0 };
        return c + 'C ' + r.C + ', ' + c + 'U ' + r.U + ', ' + c + 'R ' + r.R + ', ' + c + 'M ' + r.M;
      }).join(' · ');
      var typeTxt = typeDetail(s.code);
      var top3 = price && price.top3Names && price.top3Names.length ? price.top3Names.join(', ') : '';
      var noTop3Title = top3 ? t('noTop3Title', { top: top3, sum: '$' + Number(price.top3 || 0).toFixed(2) }) : t('setsPriceNoTop3');
      var year = String(s.released || '').slice(0, 4);
      html += '<tbody data-set="' + esc(s.code + ' ' + s.name + ' ' + (s.released || '')) + '">' +
        '<tr>' +
        '<td style="text-align:left"><b>' + esc(s.code) + '</b> ' + esc(s.name) + (year ? '<br><span class="mu xs">' + esc(year) + '</span>' : '') + '</td>' +
        '<td>' + s.total + '</td>' +
        '<td>' + s.colors.W + '</td><td>' + s.colors.U + '</td><td>' + s.colors.B + '</td><td>' + s.colors.R + '</td><td>' + s.colors.G + '</td>' +
        '<td>' + (ok ? esc(t('yes')) : esc(t('no'))) + '</td>' +
        '<td style="text-align:center">' + strengthCell(s.code) + '</td>' +
        '<td style="text-align:center">' + diffHtml(setDifficulty(s)) + '</td>' +
        '<td style="text-align:right">' + moneyCell(price && price.set, price && price.updated) + '</td>' +
        '<td style="text-align:right" title="' + esc(noTop3Title) + '">' + (price && price.noTop3 != null ? '$' + Number(price.noTop3).toFixed(2) : '<span class="mu xs">—</span>') + '</td>' +
        '</tr>' +
        '<tr><td colspan="12" style="padding:0 0 6px"><details><summary class="mu xs">' + esc(t('details')) + '</summary>' +
        '<div class="mu xs" style="padding:4px 0">' + esc(det) + '</div>' +
        '<div class="mu xs" style="padding:0 0 4px">' + typeTxt + '</div>' +
        '</details></td></tr>' +
        '</tbody>';
    });
    html += '</table></div>' +
      '<div class="mu xs" style="margin-top:6px">' + esc(priceHint) + '</div>' +
      '<div class="mu xs" style="margin-top:4px">' + esc(t('setsStrengthNote')) + '</div>';
    wrap.innerHTML = html;
    var filter = el('ccSetFilter'), count = el('ccSetCount');
    function applyFilter() {
      var q = String(filter && filter.value || '').toLowerCase().trim();
      var shown = 0;
      Array.prototype.forEach.call(wrap.querySelectorAll('tbody[data-set]'), function (tb) {
        var on = !q || String(tb.getAttribute('data-set') || '').toLowerCase().indexOf(q) >= 0;
        tb.style.display = on ? '' : 'none';
        if (on) shown++;
      });
      if (count) count.textContent = shown + '/' + list.length;
    }
    if (filter) {
      filter.addEventListener('input', applyFilter);
      applyFilter();
    }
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
        '</b><span class="mu xs">' + esc(String(col.set || '?').toUpperCase()) + ' · ' + total + ' cartas' +
        (isPremier(col.set) ? '' : ' · <b style="color:#e0613f">' + esc(t('notPremierBadge')) + '</b>') + '</span></div>' +
        '<div class="hgen-savedacts"><button type="button" class="btn sec sm" data-ccact="load" data-i="' + i + '">Cargar</button>' +
        '<button type="button" class="btn sec sm" data-ccact="dup" data-i="' + i + '">' + esc(t('dupBtn')) + '</button>' +
        '<button type="button" class="btn sec sm" data-ccact="copy" data-i="' + i + '" title="' + esc(t('copyListTip')) + '">' + esc(t('copyList')) + '</button>' +
        '<button type="button" class="btn sec sm" data-ccact="export" data-i="' + i + '">Exportar</button>' +
        '<button type="button" class="btn sec sm" data-ccact="del" data-i="' + i + '">Borrar</button></div></div>';
    }).join('');
    Array.prototype.forEach.call(wrap.querySelectorAll('button[data-ccact]'), function (b) {
      b.onclick = function () {
        var i = +b.getAttribute('data-i');
        var act = b.getAttribute('data-ccact');
        if (act === 'del') {
          removeCollectionByIndex(i);
        } else if (act === 'dup') {
          duplicateCollection(i);
        } else if (act === 'export') {
          exportCollection(i);
        } else if (act === 'copy') {
          copyCollection(i);
        } else {
          var sel = el('ccPick');
          if (sel) { sel.value = String(i); sel.dispatchEvent(new Event('change', { bubbles: true })); }
        }
      };
    });
  }
  function render() { renderPick(); renderAll(); renderSaved(); }

  /* ---------- acciones ---------- */
  function newCollection() {
    S.idx = -1; S.name = ''; S.lang = 'es';
    if (!S.set) S.set = 'fdn';
    S.packs = { W: [], U: [], B: [], R: [], G: [] };
    S.color = 'W';
    var code = String(S.set).toLowerCase();
    S.pool = S.poolCache[code] || [];
    S.poolSet = S.poolCache[code] ? code : '';
    undoReset();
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
    undoReset();
    render();
    if (S.poolSet) afterPool(); else loadPool();
  }
  function addCard(raw) {
    var nm = String(raw || '').trim();
    if (!nm) return;
    if (!S.poolSet) { say(t('errLoad'), true); return; }
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    var c = findPool(nm, S.color);
    if (!c) {
      /* Las tierras básicas no están en el pool del set: se añaden directamente. */
      var basicEn = BASIC[S.color];
      var basicShown = basicEn;
      try { if (typeof basicCard === 'function') basicShown = displayName(basicCard(basicEn)); } catch (e) {}
      if (nm === basicEn || String(basicShown).toLowerCase() === nm.toLowerCase()) {
        list.push({ name: basicEn, img: '', sm: '' });
        el('ccSearch').value = '';
        say('');
        renderAll();
        return;
      }
      say(t('errNotInSet', { n: nm, set: S.poolSet.toUpperCase() }), true); return;
    }
    if (list.some(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })) {
      say(t('errDup', { n: c.name }), true); return;
    }
    list.push({ name: c.name, img: c.img || '', sm: c.sm || c.img || '' });
    rememberMana(c.name, c.mana);
    el('ccSearch').value = '';
    say('');
    renderAll();
  }
  function addBasic() {
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    var nm = BASIC[S.color];
    list.push({ name: nm, img: '', sm: '' });
    say('');
    renderAll();
  }
  function fillBasics() {
    var list = S.packs[S.color];
    if (list.length >= PER) { say(t('errFull'), true); return; }
    while (list.length < PER) list.push({ name: BASIC[S.color], img: '', sm: '' });
    say(t('full', { c: colorName(S.color) }));
    renderAll();
  }
  /* Completa el sobre actual con el criterio del generador (curva, rareza, interacción, heraldos),
     respetando lo que ya hay; al final rellena con básicas hasta 20. */
  function autoFill() {
    var list = S.packs[S.color];
    if (!S.poolSet) { say(t('errLoad'), true); return 0; }
    if (list.length >= PER) { say(t('autoNothing'), true); return 0; }
    var G = window.__heraldCriteria;
    var before = list.length;
    var basicLow = String(BASIC[S.color] || '').toLowerCase();
    var inPack = {};
    list.forEach(function (x) { inPack[String(x.name).toLowerCase()] = 1; });
    var cards = S.pool.filter(function (c) { return (c.ci || [])[0] === S.color && !c.land; });
    var seed = [];
    list.forEach(function (x) {
      if (String(x.name).toLowerCase() === basicLow) return;
      var p = poolNamed(x.name);
      if (p) seed.push(p);
    });
    var basics = list.filter(function (x) { return String(x.name).toLowerCase() === basicLow; }).length;
    var slots = PER - list.length;
    if (G && G.smartSpells) {
      var want = Math.min(slots, Math.max(0, (G.PACK_CREATURES + G.PACK_SPELLS) - seed.length));
      want = Math.min(want, Math.max(0, slots - Math.max(0, 8 - basics)));   /* se reservan huecos para las 8 básicas */
      var all = G.smartSpells(cards, seed);
      var fresh = all.filter(function (c) { return seed.indexOf(c) < 0 && !inPack[String(c.name).toLowerCase()]; }).slice(0, want);
      fresh.forEach(function (c) {
        list.push({ name: c.name, img: c.img || '', sm: c.sm || c.img || '' });
        rememberMana(c.name, c.mana);
      });
    }
    while (list.length < PER) list.push({ name: BASIC[S.color], img: '', sm: '' });
    renderAll();
    say(t('autoDone', { n: list.length - before }), false);
    return list.length - before;
  }
  function duplicateCollection(i) {
    var col = (S.list || [])[i];
    if (!col) return;
    var copy = JSON.parse(JSON.stringify(col));
    copy.name = (col.name || 'Colección') + ' (' + t('copySuffix') + ')';
    idbGet('collections').then(function (arr) {
      var all = Array.isArray(arr) ? arr.slice() : [];
      all.splice(i + 1, 0, copy);
      return idbSet('collections', all);
    }).then(function () {
      try { if (window.__capSetup && window.__capSetup.resetExt) window.__capSetup.resetExt(); } catch (e) {}
      return readAll().then(function () { pick(i + 1); say(t('dupDone', { name: copy.name }), false); });
    }).catch(function (e) { say('No se pudo duplicar: ' + ((e && e.message) || e), true); });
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
      return readAll().then(function () {
        /* luego se recarga el set, que pinta su propio aviso: «Guardada» va después
           para que se lea. Un fallo de red al recargar no es un fallo de guardado. */
        try { pick(at2); } catch (e) { console.warn('[cap-coll] set', e); }
        say(t('saved', { name: nm }), false);
      });
    }).catch(function (e) {
      say('No se pudo guardar: ' + netMsg(e), true);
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

  /* ---------- copiar la colección a texto (solo nombres) ----------
     Una línea por carta, sin cantidades, agrupada por color en el orden W, U, B,
     R, G y con la letra del color delante («W - Llanura — Plains»). Dentro del
     color va primero el nombre en el idioma de la colección, ordenado por ese
     nombre, y detrás el inglés; con la colección en EN sale solo el inglés. Los
     nombres localizados salen de Scryfall (`printed_name`), nunca de una
     traducción automática. */
  function collectionGroups(col) {
    var seen = {}, out = [];
    COLORS.forEach(function (c) {
      var names = [];
      ((col && col.packs && col.packs[c]) || []).forEach(function (x) {
        var nm = String((x && x.name) || x || '').trim();
        if (!nm || seen[nm.toLowerCase()]) return;
        seen[nm.toLowerCase()] = 1;
        names.push(nm);
      });
      names.sort(function (a, b) { return a.localeCompare(b, 'en', { sensitivity: 'base' }); });
      if (names.length) out.push({ color: c, names: names });
    });
    return out;
  }
  function collectionNames(col) {
    var out = [];
    collectionGroups(col).forEach(function (g) { out = out.concat(g.names); });
    return out;
  }
  async function collectionText(col) {
    var groups = collectionGroups(col);
    if (!groups.length) return '';
    var L = String((col && col.lang) || 'es').slice(0, 2).toLowerCase();
    var map = {};
    if (L !== 'en' && typeof fetchLocSet === 'function') {
      var set = String((col && col.set) || '').toLowerCase();
      if (set) { try { map = (await fetchLocSet(L, set)) || {}; } catch (e) { map = {}; } }
    }
    var lines = [];
    groups.forEach(function (g) {
      var rows = g.names.map(function (nm) {
        var hit = map[nm.toLowerCase()];
        var loc = hit && hit.name;
        var hasLoc = !!(loc && loc !== nm);
        return { en: nm, loc: hasLoc ? loc : '', key: hasLoc ? loc : nm };
      });
      /* dentro del color manda el idioma de la colección; el inglés queda detrás */
      rows.sort(function (a, b) { return a.key.localeCompare(b.key, L, { sensitivity: 'base' }); });
      rows.forEach(function (r) {
        lines.push(g.color + ' - ' + (r.loc ? r.loc + ' — ' + r.en : r.en));
      });
    });
    return lines.join('\n');
  }
  function copyPlain(txt, done) {
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) done(); else say(t('copyListFail'), true);
      } catch (e) { say(t('copyListFail'), true); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback);
    else fallback();
  }
  function copyCollection(i) {
    var col = (S.list || [])[i];
    if (!col) return;
    collectionText(col).then(function (txt) {
      if (!txt) { say(t('copyListEmpty'), true); return; }
      copyPlain(txt, function () { say(t('copyListDone', { n: collectionNames(col).length }), false); });
    }).catch(function () { say(t('copyListFail'), true); });
  }
  function copyCurrent() {
    var col = { lang: S.lang || 'es', set: S.set || '', packs: S.packs };
    collectionText(col).then(function (txt) {
      if (!txt) { say(t('copyListEmpty'), true); return; }
      copyPlain(txt, function () { say(t('copyListDone', { n: collectionNames(col).length }), false); });
    }).catch(function () { say(t('copyListFail'), true); });
  }

  /* ---------- abrir una colección de fuera (enlace compartido o lista pegada) ----------
     Llega con los nombres; las imágenes se resuelven del pool del set. */
  function loadShared(data) {
    var c = normCollection(data);
    S.idx = -1;
    S.name = c.name || (String(c.lang).slice(0, 2) === 'en' ? 'Shared deck' : 'Mazo compartido');
    S.set = c.set || 'fdn';
    S.lang = c.lang || 'es';
    S.color = 'W';
    S.packs = c.packs;
    var code = String(S.set).toLowerCase();
    S.pool = S.poolCache[code] || [];
    S.poolSet = S.poolCache[code] ? code : '';
    undoReset();
    render();
    return loadPool().then(function () {
      COLORS.forEach(function (col) {
        (S.packs[col] || []).forEach(function (x) {
          if (x.img) return;
          var p = poolNamed(x.name);
          if (p) { x.img = p.img || ''; x.sm = p.sm || p.img || ''; }
        });
      });
      hydrateMana();
      render();
      return true;
    });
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
          '<div class="row tight" style="margin-top:8px;align-items:center">' +
            '<label style="margin:0;font-size:12px">' + esc(t('viewLabel')) + '</label>' +
            '<select id="ccView" style="width:120px"><option value="list">' + esc(t('viewList')) + '</option><option value="cards">' + esc(t('viewCards')) + '</option><option value="stacked">' + esc(t('viewStacked')) + '</option></select>' +
          '</div>' +
          '<div class="cardlist" id="ccCards" style="margin-top:10px"></div>' +
          '<div class="mu xs" style="margin-top:6px;font-weight:600">' + esc(t('availTitle')) + '</div>' +
          '<div class="row tight" style="margin-top:4px">' +
            '<input id="ccFilter" autocomplete="off" placeholder="' + esc(t('filterPlaceholder')) + '" style="flex:1;min-width:0">' +
            '<select id="ccTypeFilter" style="flex:1;min-width:0"><option value="">' + esc(t('typeAll')) + '</option><option value="Creature">' + esc(t('typeCreature')) + '</option><option value="Instant">' + esc(t('typeInstant')) + '</option><option value="Sorcery">' + esc(t('typeSorcery')) + '</option><option value="Enchantment">' + esc(t('typeEnchantment')) + '</option><option value="Artifact">' + esc(t('typeArtifact')) + '</option><option value="Land">' + esc(t('typeLand')) + '</option><option value="Planeswalker">' + esc(t('typePlaneswalker')) + '</option></select>' +
            '<select id="ccMvFilter" style="width:110px"><option value="">' + esc(t('mvAll')) + '</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option><option value="7">' + esc(t('mv7plus')) + '</option></select>' +
            '<select id="ccCiFilter" style="width:120px"><option value="">' + esc(t('ciAll')) + '</option>' + COLORS.map(function (cc) { return '<option value="' + cc + '">' + esc(colorName(cc)) + '</option>'; }).join('') + '<option value="M">' + esc(t('ciMulti')) + '</option><option value="C">' + esc(colorName('C')) + '</option></select>' +
            '<select id="ccRarityFilter" style="width:120px"><option value="">' + esc(t('rarityAll')) + '</option><option value="common">' + esc(t('rarityCommon')) + '</option><option value="uncommon">' + esc(t('rarityUncommon')) + '</option><option value="rare">' + esc(t('rarityRare')) + '</option><option value="mythic">' + esc(t('rarityMythic')) + '</option></select>' +
            '<select id="ccSort" style="width:140px"><option value="cmc">' + esc(t('sortCmc')) + '</option><option value="name">' + esc(t('sortName')) + '</option><option value="rarity">' + esc(t('sortRarity')) + '</option><option value="price">' + esc(t('sortPrice')) + '</option><option value="rank">' + esc(t('sortRank')) + '</option></select>' +
          '</div>' +
          '<div class="row tight" style="margin-top:4px;align-items:center">' +
            '<label style="margin:0;font-size:12px">' + esc(t('viewLabel')) + '</label>' +
            '<select id="ccViewAvail" style="width:120px"><option value="list">' + esc(t('viewList')) + '</option><option value="cards">' + esc(t('viewCards')) + '</option><option value="stacked">' + esc(t('viewStacked')) + '</option></select>' +
          '</div>' +
          '<div class="cardlist" id="ccAvail" style="margin-top:4px"></div>' +
          '<div id="ccAnalysis" style="margin-top:8px"></div>' +
          '<div id="ccTestHost"></div>' +
          '<div class="panel flat" style="margin-top:12px"><h3>' + esc(t('savedTitle')) + '</h3><div id="ccSaved"></div></div>' +
          '<div class="row" style="margin-top:12px;justify-content:space-between;gap:8px">' +
            '<button class="btn" type="button" id="ccSave">' + esc(t('save')) + '</button>' +
            '<button class="btn sec" type="button" id="ccCopy" title="' + esc(t('copyListTip')) + '">' + esc(t('copyList')) + '</button>' +
            '<span class="mu xs" id="ccHint"></span>' +
          '</div>' +
        '</div>' +
      '</div>';
    sec.appendChild(panel);
    renderSets();
    renderStudy();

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
      S.set = this.value.trim().toLowerCase();
      var ss = el('ccSetShow'); if (ss) ss.textContent = S.set ? S.set.toUpperCase() : '—';
    });
    el('ccLang').addEventListener('change', function () { S.lang = this.value; });
    el('ccLoad').addEventListener('click', loadPool);
    el('ccColors').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-c]');
      if (!b) return;
      S.color = b.dataset.c;
      renderColors(); renderPack();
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
        renderAll();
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
            renderAll();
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
        renderAll();
        return;
      }
      var b = e.target.closest('[data-rmname]');
      if (!b) return;
      var nm3 = String(b.getAttribute('data-rmname') || '').toLowerCase();
      S.packs[S.color] = (S.packs[S.color] || []).filter(function (x) { return String(x && x.name || '').toLowerCase() !== nm3; });
      renderAll();
    });
    /* la sugerencia vive en el análisis: el botón añade la carta como cualquier otra */
    if (el('ccAnalysis')) el('ccAnalysis').addEventListener('click', function (e) {
      var b = e.target.closest('[data-addavail]');
      if (b) addCard(String(b.getAttribute('data-addavail') || ''));
    });
    if (el('ccAvail')) el('ccAvail').addEventListener('click', function (e) {
      var b = e.target.closest('[data-addavail]');
      if (b) { addCard(String(b.getAttribute('data-addavail') || '')); return; }
      var row = e.target.closest('[data-avail]');
      if (row) addCard(String(row.getAttribute('data-avail') || ''));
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
      renderAll();
    });
    el('ccCards').addEventListener('mouseover', function (e) {
      var t = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-nm]') : null;
      if (t && typeof showZoom === 'function') showZoom(t);
    });
    el('ccCards').addEventListener('mouseout', function (e) {
      if (typeof scheduleHideZoom === 'function') scheduleHideZoom();
    });
    if (el('ccFilter')) el('ccFilter').addEventListener('input', function () { S.filter = this.value; renderAvail(); });
    if (el('ccTypeFilter')) el('ccTypeFilter').addEventListener('change', function () { S.typeFilter = this.value; renderAvail(); });
    if (el('ccMvFilter')) el('ccMvFilter').addEventListener('change', function () { S.mvFilter = this.value; renderAvail(); });
    if (el('ccCiFilter')) el('ccCiFilter').addEventListener('change', function () { S.ciFilter = this.value; renderAvail(); });
    if (el('ccRarityFilter')) {
      el('ccRarityFilter').value = S.rarityFilter || '';
      el('ccRarityFilter').addEventListener('change', function () { S.rarityFilter = this.value; renderAvail(); });
    }
    if (el('ccSort')) {
      el('ccSort').value = S.sortBy || 'cmc';
      el('ccSort').addEventListener('change', function () { S.sortBy = this.value; renderList(); renderAvail(); });
    }
    if (el('ccView')) {
      el('ccView').value = S.view || 'list';
      el('ccView').addEventListener('change', function () { S.view = this.value; renderList(); });
    }
    if (el('ccViewAvail')) {
      el('ccViewAvail').value = S.availView || 'list';
      el('ccViewAvail').addEventListener('change', function () { S.availView = this.value; renderAvail(); });
    }
    if (el('ccAvail')) {
      el('ccAvail').addEventListener('mouseover', function (e) {
        var t = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-nm]') : null;
        if (t && typeof showZoom === 'function') showZoom(t);
      });
      el('ccAvail').addEventListener('mouseout', function (e) {
        if (typeof scheduleHideZoom === 'function') scheduleHideZoom();
      });
    }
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
    if (el('ccCopy')) el('ccCopy').addEventListener('click', copyCurrent);
    return true;
  }

  /* el tablero cambia de idioma sin recargar: se vuelve a montar el panel con el estado que
     hay en memoria (nombre, set y los cinco sobres), así no se pierde nada sin guardar */
  function relang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (TX[l]) lang = l;
    /* también se reconstruye al cambiar el idioma de las CARTAS,
       no solo el de la interfaz */
    if (!build()) return;
    hydrateMana();
    render();
  }

  var READY = null;   /* se resuelve cuando la lista de colecciones guardadas ya está leída */
  function boot() {
    if (!build()) return;
    var prevLang = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prevLang === 'function' ? prevLang.apply(this, arguments) : undefined;
      try { relang(); } catch (e) {}
      return r;
    };
    var prevRepaint = window.repaintLoc;
    window.repaintLoc = function () {
      var r = typeof prevRepaint === 'function' ? prevRepaint.apply(this, arguments) : undefined;
      try {
        if (el('ccCards')) { renderList(); renderAvail(); }
      } catch (e) {}
      return r;
    };
    newCollection();
    READY = readAll().then(function () {
      if (S.list.length) pick(0); else render();
      if (typeof renderPrintInfo === 'function') renderPrintInfo();
    });
    /* Para imprimir solo se ofrecen colecciones completas: las 100 cartas
       (20 por color), no cada sobre de color por separado. */
    function collectionPrintPacks() {
      var out = [];
      (S.list || []).forEach(function (col, ci) {
        var packs = col.packs || {};
        var cards = [], prints = {};
        var complete = COLORS.every(function (color) {
          var list = packs[color] || [];
          if (list.length !== PER) return false;
          list.forEach(function (c) {
            var nm = (c && c.name) ? c.name : String(c || '');
            if (!nm) return;
            cards.push(nm);
            if (c && c.img) prints[nm] = { img: c.img, sm: c.sm || c.img, set: String(col.set || '').toLowerCase() };
          });
          return true;
        });
        if (!complete || cards.length !== PER * COLORS.length) return;
        out.push({
          id: 'coll:' + ci,
          name: col.name || 'Colección',
          collection: true,
          setCode: String(col.set || '').toLowerCase(),
          seq: ci,
          cards: cards,
          prints: prints,
          basicArtLang: (typeof cLang === 'function' ? cLang() : 'es')
        });
      });
      return out;
    }
    function reloadAll() { return readAll().then(function () { renderPick(); if (typeof renderPrintInfo === 'function') renderPrintInfo(); }); }
    try { if (el('ccStudy')) renderStudy(); } catch (e) {}
  /* Lo que se está editando, con los cambios sin guardar: lo usa el banco de partidas. */
  function currentCollection() {
    var packs = {}, clean = {};
    COLORS.forEach(function (c) {
      packs[c] = (S.packs[c] || []).map(function (x) { return x.name; });
      clean[c] = packs[c].slice().sort().join('|');
    });
    var saved = false;
    var old = S.idx >= 0 ? S.list[S.idx] : null;
    if (old) {
      saved = COLORS.every(function (c) {
        return ((old.packs[c] || []).map(function (x) { return x.name; }).sort().join('|')) === clean[c];
      });
    }
    return { name: S.name || '', set: String(S.set || 'fdn').toLowerCase(), idx: S.idx,
      lang: S.lang || 'es', packs: packs, dirty: !saved };
  }
  function listCollections() {
    return (S.list || []).map(function (c, i) {
      var packs = {};
      COLORS.forEach(function (k) { packs[k] = (c.packs[k] || []).map(function (x) { return x.name; }); });
      return { idx: i, name: c.name || ('Colección ' + (i + 1)), set: String(c.set || '').toLowerCase(), packs: packs };
    });
  }
  window.__capColl = { reload: reloadAll, printPacks: collectionPrintPacks, autoFill: autoFill, undo: undo,
      textFor: collectionText, namesFor: collectionNames, copyText: copyCollection, copyCurrent: copyCurrent,
      current: currentCollection, list: listCollections, loadShared: loadShared, note: say,
      ready: function () { return READY || Promise.resolve(); },
      canUndo: function () { return UNDO.stack.length > 0; }, duplicate: duplicateCollection, t: t };
    window.__captainPrintPacks = collectionPrintPacks;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
