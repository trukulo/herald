/* ============================================================
   rules-more · mecánicas de los once sets que faltaban
   ------------------------------------------------------------
   Capa autocontenida que envuelve funciones del motor para añadir
   las mecánicas que el motor no conocía. Todas están verificadas
   contra los textos reales de Scryfall de m15, ori, m19, m20,
   m21, fdn, grn, rna, war, dom y fra:

     amasar · proliferar · adaptar · empoderar a Jace · preparada
     disturbio (riot) · mentor · ultratumba (afterlife) · espectáculo
     afinidad · estímulo (kicker) · convocar · ciclar / ciclaje de
     tierra · contemplar a un Jace · subestimación (undergrowth)

   Depende de `rules-core` (carga después) pero no lo sustituye: usa
   su selector `.rpk` y añade insignias propias `.rm-*`. Todo se puede
   desactivar borrando este bloque.

   Aproximaciones conscientes (el motor no las modela):
     - el cementerio se puede lanzar con retrospectiva, salto inicial, escape y
       disturbio (el permanente entra transformado);
     - "contemplar" solo comprueba que haya un Jace, sin enseñarlo.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-more 2';
  const low = s => String(s == null ? '' : s).toLowerCase();
  /* Reglas siempre en inglés: `en` (copia explícita) u `oracle` (Scryfall).
     El texto traducido de la carta se queda en la capa de vista. */
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  /* contadores +1/+1 con la cuenta aparte del motor (CR 122.1) */
  const addC = (x, n) => {
    if (!x) return x;
    if (typeof addCtr === 'function') return addCtr(x, n);
    x.a = (x.a || 0) + n; x.b = (x.b || 0) + n;
    return x;
  };
  const foeOf = P => (P && P === G.you ? G.ai : G.you);
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const cardOf2 = n => { try { return typeof cardOfSafe === 'function' ? cardOfSafe(n) : null; } catch (e) { return null; } };
  /* Texto de reglas en inglés: `en` es la copia explícita y `oracle` el texto
     de Scryfall. La versión traducida que se muestra (fuera de aquí) no se
     interpreta nunca. */
  const textOf = c => {
    let s = String((c && (c.en || c.oracle_en || c.oracle)) || '');
    ((c && c.faces) || []).forEach(f => { if (f && enText(f)) s += '\n' + enText(f); });
    return s;
  };
  const isCrea = x => { try { return typeof isCreature === 'function' ? isCreature(x) : !!(x && x.card && x.card.creature); } catch (e) { return false; } };
  const isPW = c => /planeswalker/i.test(String((c && c.type) || ''));
  const nextId = () => { try { return ++gid; } catch (e) { return 900000 + Math.floor(Math.random() * 1e6); } };
  const num = w => (/^(x)$/i.test(String(w || '')) ? 1 : (/^\d+$/.test(String(w || '')) ? +w : 1));

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rm.army': 'Se crea una ficha de Ejército {k}.',
        'rm.amass': 'Amasar: {n} contador(es) +1/+1 en {t}.',
        'rm.prolif': 'Proliferar: {n} permanente(s) con contadores.',
        'rm.adapt': 'Adaptar {n}: {t} gana {n} contador(es) +1/+1.',
        'rm.adaptNo': '{t} ya tiene contadores; adaptar no hace nada.',
        'rm.empower': 'Empoderar a Jace {n}: {t} gana {n} de lealtad.',
        'rm.empowerNew': 'Se crea un Jace de ficha con {n} de lealtad.',
        'rm.kicker': 'Estímulo',
        'rm.kickerSub': 'Puedes pagar {cost} extra por {c}.',
        'rm.kickYes': 'Pagar estímulo ({cost})',
        'rm.kickNo': 'Lanzar sin estímulo',
        'rm.kicked': '{c} se lanza con estímulo.',
        'rm.spectacle': 'Espectáculo: {c} cuesta {cost}.',
        'rm.cycle': 'Ciclar: se descarta {c} y se roba una carta.',
        'rm.cycleLand': 'Ciclaje de tierra: {c} por una tierra básica.',
        'rm.cycleType': 'Ciclaje de {t}: {c} busca una carta de ese tipo.',
        'rm.cycleNoType': 'Ciclaje de {t}: no queda ninguna carta de ese tipo.',
        'rm.suspendBtn': 'Suspender · {cost} ({n} contadores)',
        'rm.suspend': '{c} queda suspendida con {n} contador(es) de tiempo.',
        'rm.suspendTick': 'Suspender: a {c} le queda(n) {n} contador(es) de tiempo.',
        'rm.suspendCast': 'Suspender: {c} se lanza sin pagar su coste.',
        'rm.reboundExile': 'Rebote: {c} se exilia y se relanzará en tu próximo mantenimiento.',
        'rm.reboundCast': 'Rebote: {c} se lanza de nuevo sin pagar su coste.',
        'rm.evoke': 'Evocar',
        'rm.evokeSub': '¿Lanzar {c} por su coste de evocación {cost}? Se sacrificará al entrar.',
        'rm.evokeYes': 'Evocar por {cost}',
        'rm.evokeNo': 'Pagar su coste normal',
        'rm.evokeSac': 'Evocar: {c} se sacrifica después de entrar.',
        'rm.stormCopy': 'Tormenta: {c} se copia {n} vez/veces.',
        'rm.exert': 'Ejercer: {c} no se endereza en tu próximo turno.',
        'rm.cycleBtn': 'Ciclar {cost}',
        'rm.cycleNo': 'No hay maná para ciclar.',
        'rm.prepared': 'Preparada: lanzar la copia de {c}',
        'rm.preparedCast': 'Se lanza la copia de {c}.',
        'rm.riot': 'Disturbio',
        'rm.riotSub': '{c} entra con tu elección.',
        'rm.riotCounter': 'Un contador +1/+1',
        'rm.riotHaste': 'Prisa',
        'rm.riotDone': 'Disturbio: {c} entra con {w}.',
        'rm.mentor': 'Mentor: +1/+1 a {t}.',
        'rm.afterlife': 'Ultratumba: {n} Espíritu(s) 1/1 con volar.',
        'rm.convoke': 'Convocar: se giran {n} criatura(s) para pagar.',
        'rm.survCtr': 'Vigilancia: {n} contador(es) +1/+1 en {c}.',
        'rm.survDmg': 'Vigilancia: {c} hace {n} de daño a cada rival.',
        'rm.survDraw': 'Vigilancia: {c} roba una carta.',
        'rm.survGy': 'Vigilancia: {c} vuelve del cementerio a la mano.',
        'rm.ability': 'Habilidades de la carta',
        'rm.actUse': '{c}: {a}.',
        'rm.needMana': 'No hay maná para {c}.',
        'rm.needCorrupted': 'Ese flashback pide Corrupted: el rival necesita 3 o más contadores de veneno.',
        'rm.behold': 'Contemplar a un Jace: {c}.',
        'rm.beholdTap': '{c} entra girada: no hay ningún Jace.',
        'rm.gyCast': 'Lanzar desde el cementerio',
        'rm.flashbackCast': 'Se lanza {c} desde el cementerio y se exilia.',
        'rm.jumpCast': 'Salto inicial: se descarta {d} para lanzar {c}.',
        'rm.discardNo': 'No hay otra carta que descartar.',
        'rm.splitPick': 'Elige la mitad',
        'rm.splitSub': '{c} tiene dos hechizos: elige cuál lanzas.',
        'rm.regen': 'Escudo de regeneración en {c}.',
        'rm.regenShield': '{c} se regenera: se gira y sobrevive.',
        'rm.crew': 'Tripular {n}',
        'rm.crewSub': '{c}: gira criaturas con fuerza total {n} o más.',
        'rm.crewDone': '{c} se convierte en criatura hasta el final del turno.',
        'rm.exhaustUsed': 'La habilidad de agotar de {c} ya se usó.',
        'rm.poison': 'Veneno: {p} recibe {n} contador(es) de veneno.'
        ,'rm.transform':'Transformar'
        ,'rm.transformDone':'Se transforma: {c}.'
        ,'rm.evolve':'Evolucionar: +1/+1 a {c}.'
        ,'rm.fabricatePick':'Fabricar'
        ,'rm.fabricateSub':'{c}: elige contadores o servos.'
        ,'rm.fabricateCtr':'{n} contador(es) +1/+1'
        ,'rm.fabricateServo':'{n} Servo(s) 1/1'
        ,'rm.fabricate':'Fabricar: {c} elige {n}.'
        ,'rm.bloodthirst':'Sed de sangre: {c} entra con {n} contador(es) +1/+1.'
        ,'rm.populate':'Poblar: copia de {t}.'
        ,'rm.cascadeNone':'Cascada: no hay ningún hechizo más barato.'
        ,'rm.cascadeCast':'Cascada: se lanza {c} sin pagar su coste.'
        ,'rm.dredge':'Dragar {n}'
        ,'rm.dredgeDone':'Dragar: se muelen {n} cartas y {c} vuelve a la mano.'
        ,'rm.scavenge':'Escarbar {cost}'
        ,'rm.scavengeDone':'Escarbar: {c} exiliada, {n} contador(es) +1/+1 en {t}.'
        ,'rm.escapeCast':'Escapar: {c} se lanza desde el cementerio.'
        ,'rm.escapeNo':'Escapar: no hay suficientes cartas en el cementerio.'
        ,'rm.disturbCast':'Disturbio: {c} entra transformada desde el cementerio.'
        ,'rm.disturbNo':'Disturbio: esta carta no tiene cara trasera.'
        ,'rm.gyActs':'Acciones del cementerio'
        ,'rm.overload':'Sobrecargar'
        ,'rm.overloadSub':'¿Lanzar {c} por su coste de sobrecarga {cost}?'
        ,'rm.overloadYes':'Sobrecargar por {cost}'
        ,'rm.overloadNo':'Coste normal'
        ,'rm.overloadDone':'Sobrecarga: {c} afecta a cada uno.'
        ,'rm.bushido':'Bushido: {c} gana +{n}/+{n}.'
        ,'rm.afflict':'Aflicción: {p} pierde {n} de vida.'
        ,'rm.training':'Entrenamiento: +1/+1 a {c}.'
        ,'rm.exalted':'Exaltado: +1/+1 a {c}.'
        ,'rm.battlecry':'Grito de guerra: +1/+0 a los demás atacantes.'
        ,'rm.renown':'Renombre: +{n}/+{n} a {c}.'
        ,'rm.ingest':'Ingerir: se exilia la primera carta de la biblioteca rival.'
        ,'rm.undying':'Indestructible (undying): {c} vuelve con +1/+1.'
        ,'rm.persist':'Persistir: {c} vuelve con -1/-1.'
        ,'rm.night':'Cae la noche.'
        ,'rm.day':'Amanece.'
      });
      Object.assign(I18N.en, {
        'rm.army': 'A {k} Army token is created.',
        'rm.amass': 'Amass: {n} +1/+1 counter(s) on {t}.',
        'rm.prolif': 'Proliferate: {n} permanent(s) with counters.',
        'rm.adapt': 'Adapt {n}: {t} gains {n} +1/+1 counter(s).',
        'rm.adaptNo': '{t} already has counters; adapt does nothing.',
        'rm.empower': 'Empower Jace {n}: {t} gains {n} loyalty.',
        'rm.empowerNew': 'A Jace token with {n} loyalty is created.',
        'rm.kicker': 'Kicker',
        'rm.kickerSub': 'You may pay an extra {cost} for {c}.',
        'rm.kickYes': 'Pay kicker ({cost})',
        'rm.kickNo': 'Cast without kicker',
        'rm.kicked': '{c} is cast with kicker.',
        'rm.spectacle': 'Spectacle: {c} costs {cost}.',
        'rm.cycle': 'Cycling: {c} is discarded and a card is drawn.',
        'rm.cycleLand': 'Landcycling: {c} for a basic land.',
        'rm.cycleType': 'Typecycling: {c} searches for a {t} card.',
        'rm.cycleNoType': 'Typecycling: no {t} card left in the library.',
        'rm.suspendBtn': 'Suspend · {cost} ({n} counters)',
        'rm.suspend': '{c} is suspended with {n} time counter(s).',
        'rm.suspendTick': 'Suspend: {c} has {n} time counter(s) left.',
        'rm.suspendCast': 'Suspend: {c} is cast without paying its mana cost.',
        'rm.reboundExile': 'Rebound: {c} is exiled and will be cast again next upkeep.',
        'rm.reboundCast': 'Rebound: {c} is cast again without paying its mana cost.',
        'rm.evoke': 'Evoke',
        'rm.evokeSub': 'Cast {c} for its evoke cost {cost}? It will be sacrificed when it enters.',
        'rm.evokeYes': 'Evoke for {cost}',
        'rm.evokeNo': 'Pay its normal cost',
        'rm.evokeSac': 'Evoke: {c} is sacrificed after entering.',
        'rm.stormCopy': 'Storm: {c} is copied {n} time(s).',
        'rm.exert': 'Exert: {c} won’t untap during your next untap step.',
        'rm.cycleBtn': 'Cycle {cost}',
        'rm.cycleNo': 'Not enough mana to cycle.',
        'rm.prepared': 'Prepared: cast the copy of {c}',
        'rm.preparedCast': 'The copy of {c} is cast.',
        'rm.riot': 'Riot',
        'rm.riotSub': '{c} enters with your choice.',
        'rm.riotCounter': 'A +1/+1 counter',
        'rm.riotHaste': 'Haste',
        'rm.riotDone': 'Riot: {c} enters with {w}.',
        'rm.mentor': 'Mentor: +1/+1 on {t}.',
        'rm.afterlife': 'Afterlife: {n} 1/1 Spirit(s) with flying.',
        'rm.convoke': 'Convoke: {n} creature(s) tapped to pay.',
        'rm.survCtr': 'Surveil: {n} +1/+1 counter(s) on {c}.',
        'rm.survDmg': 'Surveil: {c} deals {n} damage to each opponent.',
        'rm.survDraw': 'Surveil: {c} draws a card.',
        'rm.survGy': 'Surveil: {c} returns from the graveyard to your hand.',
        'rm.ability': 'Card abilities',
        'rm.actUse': '{c}: {a}.',
        'rm.needMana': 'Not enough mana for {c}.',
        'rm.needCorrupted': 'That flashback needs Corrupted: the opponent needs three or more poison counters.',
        'rm.behold': 'Behold a Jace: {c}.',
        'rm.beholdTap': '{c} enters tapped: no Jace around.',
        'rm.gyCast': 'Cast from graveyard',
        'rm.flashbackCast': '{c} is cast from the graveyard and exiled.',
        'rm.jumpCast': 'Jump-start: {d} is discarded to cast {c}.',
        'rm.discardNo': 'No other card to discard.',
        'rm.splitPick': 'Choose a half',
        'rm.splitSub': '{c} has two spells: choose which one you cast.',
        'rm.regen': 'Regeneration shield on {c}.',
        'rm.regenShield': '{c} regenerates: it taps and survives.',
        'rm.crew': 'Crew {n}',
        'rm.crewSub': '{c}: tap creatures with total power {n} or more.',
        'rm.crewDone': '{c} becomes a creature until end of turn.',
        'rm.exhaustUsed': '{c} already used its exhaust ability.',
        'rm.poison': 'Poison: {p} gets {n} poison counter(s).'
        ,'rm.transform':'Transform'
        ,'rm.transformDone':'Transforms: {c}.'
        ,'rm.evolve':'Evolve: +1/+1 on {c}.'
        ,'rm.fabricatePick':'Fabricate'
        ,'rm.fabricateSub':'{c}: choose counters or servos.'
        ,'rm.fabricateCtr':'{n} +1/+1 counter(s)'
        ,'rm.fabricateServo':'{n} 1/1 Servo(s)'
        ,'rm.fabricate':'Fabricate: {c} chooses {n}.'
        ,'rm.bloodthirst':'Bloodthirst: {c} enters with {n} +1/+1 counter(s).'
        ,'rm.populate':'Populate: a copy of {t}.'
        ,'rm.cascadeNone':'Cascade: no cheaper spell found.'
        ,'rm.cascadeCast':'Cascade: {c} is cast without paying its cost.'
        ,'rm.dredge':'Dredge {n}'
        ,'rm.dredgeDone':'Dredge: {n} cards milled and {c} returns to hand.'
        ,'rm.scavenge':'Scavenge {cost}'
        ,'rm.scavengeDone':'Scavenge: {c} exiled, {n} +1/+1 counter(s) on {t}.'
        ,'rm.escapeCast':'Escape: {c} is cast from the graveyard.'
        ,'rm.escapeNo':'Escape: not enough cards in the graveyard.'
        ,'rm.disturbCast':'Disturb: {c} enters transformed from the graveyard.'
        ,'rm.disturbNo':'Disturb: this card has no back face.'
        ,'rm.gyActs':'Graveyard actions'
        ,'rm.overload':'Overload'
        ,'rm.overloadSub':'Cast {c} for its overload cost {cost}?'
        ,'rm.overloadYes':'Overload for {cost}'
        ,'rm.overloadNo':'Normal cost'
        ,'rm.overloadDone':'Overload: {c} affects each.'
        ,'rm.bushido':'Bushido: {c} gets +{n}/+{n}.'
        ,'rm.afflict':'Afflict: {p} loses {n} life.'
        ,'rm.training':'Training: +1/+1 on {c}.'
        ,'rm.exalted':'Exalted: +1/+1 on {c}.'
        ,'rm.battlecry':'Battle cry: +1/+0 to the other attackers.'
        ,'rm.renown':'Renown: +{n}/+{n} on {c}.'
        ,'rm.ingest':'Ingest: the top card of the defending library is exiled.'
        ,'rm.undying':'Undying: {c} returns with a +1/+1 counter.'
        ,'rm.persist':'Persist: {c} returns with a -1/-1 counter.'
        ,'rm.night':'Night falls.'
        ,'rm.day':'Day breaks.'
      });
      Object.assign(I18N.fr, {
        'rm.army': 'Un jeton d’Armée {k} est créé.',
        'rm.amass': 'Amasser : {n} marqueur(s) +1/+1 sur {t}.',
        'rm.prolif': 'Proliférer : {n} permanent(s) avec des marqueurs.',
        'rm.adapt': 'Adapter {n} : {t} gagne {n} marqueur(s) +1/+1.',
        'rm.adaptNo': '{t} a déjà des marqueurs ; adapter ne fait rien.',
        'rm.empower': 'Renforcer Jace {n} : {t} gagne {n} de loyauté.',
        'rm.empowerNew': 'Un jeton Jace avec {n} de loyauté est créé.',
        'rm.kicker': 'Kick',
        'rm.kickerSub': 'Vous pouvez payer {cost} de plus pour {c}.',
        'rm.kickYes': 'Payer le kick ({cost})',
        'rm.kickNo': 'Lancer sans kick',
        'rm.kicked': '{c} est lancé avec kick.',
        'rm.spectacle': 'Spectacle : {c} coûte {cost}.',
        'rm.cycle': 'Recyclage : {c} est défaussé et une carte est piochée.',
        'rm.cycleLand': 'Recyclage de terrain : {c} contre un terrain de base.',
        'rm.cycleType': 'Recyclage de {t} : {c} cherche une carte de ce type.',
        'rm.cycleNoType': 'Recyclage de {t} : aucune carte de ce type restante.',
        'rm.suspendBtn': 'Suspension · {cost} ({n} marqueurs)',
        'rm.suspend': '{c} est suspendue avec {n} marqueur(s) de temps.',
        'rm.suspendTick': 'Suspension : il reste {n} marqueur(s) de temps à {c}.',
        'rm.suspendCast': 'Suspension : {c} est lancée sans payer son coût.',
        'rm.reboundExile': 'Rebond : {c} est exilée et sera relancée à votre prochain entretien.',
        'rm.reboundCast': 'Rebond : {c} est relancée sans payer son coût.',
        'rm.evoke': 'Évoquer',
        'rm.evokeSub': 'Lancer {c} pour son coût d’évocation {cost} ? Elle sera sacrifiée en entrant.',
        'rm.evokeYes': 'Évoquer pour {cost}',
        'rm.evokeNo': 'Payer son coût normal',
        'rm.evokeSac': 'Évocation : {c} est sacrifiée après être entrée.',
        'rm.stormCopy': 'Tempête : {c} est copiée {n} fois.',
        'rm.exert': 'Exercer : {c} ne se redresse pas à votre prochaine étape de dégagement.',
        'rm.cycleBtn': 'Recycler {cost}',
        'rm.cycleNo': 'Pas assez de mana pour recycler.',
        'rm.prepared': 'Préparée : lancer la copie de {c}',
        'rm.preparedCast': 'La copie de {c} est lancée.',
        'rm.riot': 'Émeute',
        'rm.riotSub': '{c} arrive avec votre choix.',
        'rm.riotCounter': 'Un marqueur +1/+1',
        'rm.riotHaste': 'Célérité',
        'rm.riotDone': 'Émeute : {c} arrive avec {w}.',
        'rm.mentor': 'Mentor : +1/+1 sur {t}.',
        'rm.afterlife': 'Après-vie : {n} Esprit(s) 1/1 avec vol.',
        'rm.convoke': 'Convocation : {n} créature(s) engagée(s) pour payer.',
        'rm.survCtr': 'Surveillance : {n} marqueur(s) +1/+1 sur {c}.',
        'rm.survDmg': 'Surveillance : {c} inflige {n} blessures à chaque adversaire.',
        'rm.survDraw': 'Surveillance : {c} pioche une carte.',
        'rm.survGy': 'Surveillance : {c} revient du cimetière en main.',
        'rm.ability': 'Capacités de la carte',
        'rm.actUse': '{c} : {a}.',
        'rm.needMana': 'Mana insuffisant pour {c}.',
        'rm.needCorrupted': 'Ce flashback demande Corrupted : l’adversaire a besoin de trois marqueurs de poison ou plus.',
        'rm.behold': 'Contempler un Jace : {c}.',
        'rm.beholdTap': '{c} arrive engagé : aucun Jace.',
        'rm.gyCast': 'Lancer depuis le cimetière',
        'rm.flashbackCast': '{c} est lancé depuis le cimetière puis exilé.',
        'rm.jumpCast': 'Flashback : {d} est défaussé pour lancer {c}.',
        'rm.discardNo': 'Aucune autre carte à défausser.',
        'rm.splitPick': 'Choisir une moitié',
        'rm.splitSub': '{c} a deux sorts : choisissez lequel lancer.',
        'rm.regen': 'Bouclier de régénération sur {c}.',
        'rm.regenShield': '{c} se régénère : il s’engage et survit.',
        'rm.crew': 'Équipage {n}',
        'rm.crewSub': '{c} : engagez des créatures de force totale {n} ou plus.',
        'rm.crewDone': '{c} devient une créature jusqu’à la fin du tour.',
        'rm.exhaustUsed': '{c} a déjà utilisé sa capacité d’épuisement.',
        'rm.poison': 'Poison : {p} reçoit {n} marqueur(s) de poison.'
        ,'rm.transform':'Transformer'
        ,'rm.transformDone':'Se transforme : {c}.'
        ,'rm.evolve':'Évoluer : +1/+1 sur {c}.'
        ,'rm.fabricatePick':'Fabriquer'
        ,'rm.fabricateSub':'{c} : choisissez des marqueurs ou des servos.'
        ,'rm.fabricateCtr':'{n} marqueur(s) +1/+1'
        ,'rm.fabricateServo':'{n} Servo(s) 1/1'
        ,'rm.fabricate':'Fabriquer : {c} choisit {n}.'
        ,'rm.bloodthirst':'Soif de sang : {c} arrive avec {n} marqueur(s) +1/+1.'
        ,'rm.populate':'Peupler : une copie de {t}.'
        ,'rm.cascadeNone':'Cascade : aucun sort moins cher trouvé.'
        ,'rm.cascadeCast':'Cascade : {c} est lancé sans payer son coût.'
        ,'rm.dredge':'Draguer {n}'
        ,'rm.dredgeDone':'Draguer : {n} cartes meulées et {c} revient en main.'
        ,'rm.scavenge':'Charogner {cost}'
        ,'rm.scavengeDone':'Charogner : {c} exilée, {n} marqueur(s) +1/+1 sur {t}.'
        ,'rm.escapeCast':'Échapper : {c} est lancé depuis le cimetière.'
        ,'rm.escapeNo':'Échapper : pas assez de cartes au cimetière.'
        ,'rm.disturbCast':'Disturbio : {c} arrive transformée depuis le cimetière.'
        ,'rm.disturbNo':'Disturbio : cette carte n’a pas de face arrière.'
        ,'rm.gyActs':'Actions du cimetière'
        ,'rm.overload':'Surcharger'
        ,'rm.overloadSub':'Lancer {c} pour son coût de surcharge {cost} ?'
        ,'rm.overloadYes':'Surcharger pour {cost}'
        ,'rm.overloadNo':'Coût normal'
        ,'rm.overloadDone':'Surcharge : {c} affecte chacun.'
        ,'rm.bushido':'Bushido : {c} gagne +{n}/+{n}.'
        ,'rm.afflict':'Affliction : {p} perd {n} de vie.'
        ,'rm.training':'Entraînement : +1/+1 sur {c}.'
        ,'rm.exalted':'Exalté : +1/+1 sur {c}.'
        ,'rm.battlecry':'Cri de guerre : +1/+0 aux autres attaquants.'
        ,'rm.renown':'Renom : +{n}/+{n} sur {c}.'
        ,'rm.ingest':'Ingestion : la première carte de la bibliothèque est exilée.'
        ,'rm.undying':'Indestructible : {c} revient avec un marqueur +1/+1.'
        ,'rm.persist':'Persistance : {c} revient avec un marqueur -1/-1.'
        ,'rm.night':'La nuit tombe.'
        ,'rm.day':'Le jour se lève.'
      });
    }
  } catch (e) {}

  const COST0 = costOf;   /* ya incluye el «cuesta N menos» de rules-core */
  /* piloto automatico: el jugador no decide nada, asi que ninguna ventana debe
     quedarse esperando un clic (se pararia el turno). */
  const autoPilot = () => {
    /* `G` y `MP` son `let` de nivel superior: existen como global lexico pero no
       como propiedad de `window`, asi que se comprueban con typeof. */
    try { return !!(typeof G !== 'undefined' && G && G.auto) && !(typeof MP !== 'undefined' && MP && MP.live && MP.role === 'guest'); }
    catch (e) { return false; }
  };


  /* ---------- selector flotante (reusa la piel de rules-core) ---------- */
  function picker(title, sub, opts, cb, onCancel, art) {
    if (typeof document === 'undefined') return null;
    const old = document.getElementById('rulesPick');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'rulesPick';
    const esc0 = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    box.innerHTML = `<div class="rpk"><div class="rpk-hd">${esc0(title)}</div>${sub ? `<div class="rpk-sub">${esc0(sub)}</div>` : ''}${
      art ? `<div class="rpk-art"><img src="${esc0(art)}" alt=""></div>` : ''
    }<div class="rpk-opts">${
      opts.map((o, i) => `<button data-i="${i}"${o.dis ? ' disabled' : ''}${o.tip ? ` title="${esc0(o.tip)}"` : ''}>${esc0(o.label)}</button>`).join('')
    }</div><button class="rpk-x" data-close="1" aria-label="×">×</button></div>`;
    document.body.appendChild(box);
    box.querySelectorAll('[data-i]').forEach(b => {
      b.onclick = () => { const i = +b.dataset.i; box.remove(); cb(i); };
    });
    const cl = box.querySelector('[data-close]');
    if (cl) cl.onclick = () => { box.remove(); if (typeof onCancel === 'function') onCancel(); };
    /* Con «Pilote : SÍ» no se espera: se marca la primera opcion disponible (la
       que elegiria la IA) y se resuelve sola, para que el turno siga. */
    if (autoPilot()) {
      let k = opts.findIndex(o => o && !o.dis);
      if (k < 0) k = 0;
      /* banco de partidas o piloto automático: se elige al instante para no bloquear */
      if (window.__simFast || (typeof G !== 'undefined' && G && G.auto)) { box.remove(); try { cb(k); } catch (e) {} return box; }
      const ab = box.querySelector('[data-i="' + k + '"]');
      if (ab) { ab.classList.add('ai'); ab.style.outline = '2px solid #e8cf91'; ab.style.outlineOffset = '2px'; }
      setTimeout(() => { if (box.parentNode) { box.remove(); cb(k); } }, 700);
      return box;
    }
    return box;
  }

  /* ---------- costes ---------- */
  function mergeCosts(a, b) {
    if (!a && !b) return null;
    const c = { generic: 0, colors: {}, raw: (a && a.raw) || (b && b.raw) || '' };
    [a, b].forEach(x => {
      if (!x) return;
      c.generic += x.generic || 0;
      Object.keys(x.colors || {}).forEach(k => { c.colors[k] = (c.colors[k] || 0) + x.colors[k]; });
    });
    return c;
  }
  const totalOf = c => (c ? (c.generic || 0) + Object.keys(c.colors || {}).reduce((s, k) => s + (c.colors[k] || 0), 0) : 0);
  const manaCost = str => COST0({ mana: str || '' });

  function spectacleCost(card) {
    const m = textOf(card).match(/(?:^|\n)\s*spectacle ((?:\{[^}]+\})+)/i);
    return m ? manaCost(m[1]) : null;
  }
  function spectacleOK(P) {
    const foe = foeOf(P);
    const mark = G._lifeMark;
    if (!foe || !mark) return false;
    const key = foe === G.you ? 'you' : 'ai';
    return typeof mark[key] === 'number' && foe.life < mark[key];
  }
  function hasJace(P) {
    if (!P) return false;
    if ((P.bf || []).some(x => x.card && isPW(x.card) && /jace/i.test(String(x.card.name || '')))) return true;
    return (P.hand || []).some(n => { const c = cardOf2(n); return c && isPW(c) && /jace/i.test(String(c.name || '')); });
  }

  /* ---------- cartas partidas, cementerio, tripular, cambiante ---------- */
  const isSplit = c => !!(c && /\/\//.test(String(c.type || '')) && (c.faces || []).length === 2 && !c.creature);
  const splitFaces = c => ((c && c.faces) || []).filter(f => f && (enText(f) || f.mana));

  function flashbackInfo(card) {
    const o = textOf(card);
    /* disturbio: solo en una carta de dos caras (MID, VOW, DBL) */
    const dm = o.match(/(?:^|\n)\s*disturb\s*[\u2014:\u2013-]?\s*((?:\{[^}]+\})+)/i);
    if (dm && ((card.faces || []).length > 1)) return { mode: 'disturb', mana: dm[1], discard: false };
    const fm = o.match(/(?:^|\n)\s*flashback\s*[\u2014:\u2013-]?\s*((?:\{[^}]+\})+)/i);
    if (fm) return { mode: 'flashback', mana: fm[1], discard: /flashback[^\n]*discard a card/i.test(o) };
    /* «it has flashback {…}» condicionada (Viral Spawning: solo con Corrupted) */
    const cf = o.match(/it has flashback\s*((?:\{[^}]+\})+)/i);
    if (cf) return { mode: 'flashback', mana: cf[1], discard: false, needsCorrupted: true };
    /* escapar: coste alternativo y cartas que se exilian de más */
    const em = o.match(/\bescape\s*[\u2014:\u2013-]?\s*((?:\{[^}]+\})+)[^\n]*?exile\s+(\w+)\s+other cards?\s+from your graveyard/i);
    if (em) {
      const w = low(em[2]);
      const n = /^\d+$/.test(w) ? +w : ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }[w] || 1);
      return { mode: 'escape', mana: em[1], exiles: n, discard: false };
    }
    if (/(?:^|\n)\s*jump-start/i.test(o)) return { mode: 'jump', mana: String(card.mana || ''), discard: true };
    return null;
  }
  function cleanGyText(text) {
    return String(text || '')
      .replace(/(?:^|\n)\s*(?:flashback|jump-start|disturb|escape[\u2014:\u2013-])[^\n]*/gi, '\n')
      .replace(/\n{2,}/g, '\n').trim();
  }

  const crewN = card => { const m = textOf(card).match(/\bcrew (\d+)/i); return m ? +m[1] : 0; };
  function canCrew(P, perm) {
    if (!perm || !perm.card || perm.card.creature) return false;
    const n = crewN(perm.card);
    if (!n) return false;
    const total = (P.bf || []).filter(x => x !== perm && isCrea(x) && !x.tapped).reduce((s, x) => s + ((x.pow || 0) + (x.a || 0)), 0);
    return total >= n;
  }
  function doCrew(P, perm) {
    if (!perm || !perm.card) return false;
    const n = crewN(perm.card);
    if (!n || perm.card.creature) return false;
    const pool = (P.bf || []).filter(x => x !== perm && isCrea(x) && !x.tapped)
      .sort((a, b) => ((b.pow || 0) + (b.a || 0)) - ((a.pow || 0) + (a.a || 0)));
    let sum = 0;
    const used = [];
    for (const c of pool) { if (sum >= n) break; used.push(c); sum += (c.pow || 0) + (c.a || 0); }
    if (sum < n) return false;
    used.forEach(c => { c.tapped = true; });
    perm.card = Object.assign({}, perm.card, { creature: true });
    perm._crewed = true;
    perm.summoning = false;
    log(T('rm.crewDone', { c: nameOf(perm) }), who(P));
    try { renderBoard(); } catch (e) {}
    return true;
  }

  function uncrewAll() {
    [G.you, G.ai].forEach(P => {
      if (!P) return;
      (P.bf || []).forEach(x => {
        if (!x._crewed || !x.card) return;
        x.card = Object.assign({}, x.card, { creature: false });
        x._crewed = false;
      });
    });
  }

  const ALL_TYPES = 'Advisor, Aetherborn, Angel, Ape, Archer, Artificer, Assassin, Assembly-Worker, Avatar, ' +
    'Badger, Barbarian, Basilisk, Bat, Bear, Beast, Bird, Boar, Cat, Centaur, Chimera, Cleric, Construct, ' +
    'Crab, Crocodile, Cyclops, Demon, Dinosaur, Djinn, Dog, Dragon, Drake, Dwarf, Efreet, Elder, Elemental, ' +
    'Elephant, Elf, Faerie, Fish, Fox, Frog, Giant, Gnome, Goat, Goblin, God, Golem, Gorgon, Horror, Horse, ' +
    'Human, Hydra, Illusion, Imp, Insect, Jellyfish, Kavu, Kirin, Kithkin, Knight, Kraken, Leech, Leviathan, ' +
    'Lizard, Merfolk, Minotaur, Monk, Moonfolk, Mouse, Myr, Naga, Nightmare, Noble, Octopus, Ogre, Ooze, Orc, ' +
    'Pegasus, Phoenix, Plant, Praetor, Rat, Rogue, Salamander, Samurai, Saproling, Satyr, Scarecrow, Sculpture, ' +
    'Serpent, Shade, Shapeshifter, Shaman, Siren, Skeleton, Slith, Sliver, Soldier, Sphinx, Spider, Spirit, ' +
    'Squid, Squirrel, Starfish, Surrakar, Thrull, Treefolk, Troll, Turtle, Unicorn, Vampire, Vedalken, ' +
    'Wall, Warlock, Warrior, Weird, Werewolf, Whale, Wizard, Wolf, Wombat, Worm, Wraith, Wurm, Yeti, Zombie';

  function handleRegenerate(P, text, card) {
    let t = text;
    if (/can'?t be regenerated/i.test(t)) { G._noRegen = true; return t; }
    const each = /regenerate each other creature you control/i.test(t);
    const self = /regenerate (this creature|it)\b/i.test(t);
    const target = /regenerate target creature/i.test(t);
    if (!each && !self && !target) return t;
    if (each) {
      (P.bf || []).filter(isCrea).forEach(x => { x._regen = true; });
      log(T('rm.regen', { c: nameOf(card) }), who(P));
    } else if (self) {
      const perm = (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
      if (perm) perm._regen = true;
    } else {
      const tg = (bestTargets(P, 'self') || [])[0];
      if (tg) tg._regen = true;
    }
    return t.replace(/regenerate (?:target creature|each other creature you control|this creature|it)\.?/gi, ' ')
      .replace(/\s{2,}/g, ' ').trim();
  }

  /* ---------- amasar ---------- */
  function doAmass(P, kind, n) {
    const k = String(kind || 'Zombie').replace(/s$/i, '');
    let army = (P.bf || []).find(x => isCrea(x) && /army/i.test(String(x.card.type || '')));
    if (!army) {
      army = spawnToken(P, { name: k + ' Army', creature: true, cols: ['B'], pt: { p: 0, t: 0 } });
      log(T('rm.army', { k }), who(P));
    }
    if (!army) return false;
    addC(army, n);
    log(T('rm.amass', { n, t: nameOf(army) }), who(P));
    return true;
  }

  /* ---------- proliferar ---------- */
  function doProliferate(P, times) {
    let n = 0;
    for (let t = 0; t < Math.max(1, times); t++) {
      (P.bf || []).forEach(x => {
        if (!x.card) return;
        if (isPW(x.card) && x.loyalty != null) { x.loyalty += 1; n++; return; }
        /* solo cuentan los contadores, no un pump del turno */
        if ((x.ctr || 0) > 0 || (x.mctr || 0) > 0) { addC(x, 1); n++; }
      });
    }
    log(T('rm.prolif', { n }), who(P));
    return n > 0;
  }

  /* ---------- adaptar ---------- */
  function doAdapt(P, card, n) {
    const perm = (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
    if (!perm) return false;
    if ((perm.ctr || 0) !== 0 || (perm.mctr || 0) !== 0) { log(T('rm.adaptNo', { t: nameOf(perm) }), who(P)); return false; }
    addC(perm, n);
    log(T('rm.adapt', { n, t: nameOf(perm) }), who(P));
    return true;
  }

  /* ---------- empoderar a Jace ---------- */
  function doEmpower(P, n) {
    let jace = (P.bf || []).find(x => x.card && isPW(x.card) && /jace/i.test(String(x.card.name || '')));
    if (!jace) {
      const card = {
        name: 'Jace', tok: 'Jace', creature: false, land: false, basic: false,
        type: 'Token Planeswalker — Jace', colors: ['U'], ci: ['U'], prod: [], img: '', sm: '',
        cmc: 0, mana: '', oracle: '[-1]: Surveil 1.\n[-3]: Draw a card.', pow: null, tou: null,
        rarity: 'mythic', kw: [], legendary: true, set: '', token: true, loyalty: 0
      };
      jace = { id: nextId(), name: 'Jace', card, tapped: false, dmg: 0, summoning: false, token: true, pow: 0, tou: 0, a: 0, b: 0, attached: null, loyalty: 0, pw: true };
      P.bf.push(jace);
      log(T('rm.empowerNew', { n }), who(P));
    }
    jace.loyalty = (jace.loyalty || 0) + n;
    log(T('rm.empower', { n, t: nameOf(jace) }), who(P));
    return true;
  }

  /* ---------- lapidación de cláusulas ---------- */
  const stripRx = {
    amass: /\bamass [A-Za-z]+(?: (?:\d+|X))?\.?\s*(?:\([^)]*\))?/gi,
    proliferate: /\bproliferate(?: (?:\d+|X))?(?: times)?(?:, where X is [^.)]*)?\.?\s*(?:\([^)]*\))?/gi,
    adapt: /\badapt (?:\d+|X)\.?\s*(?:\([^)]*\))?/gi,
    empower: /\bempower jace (?:\d+|X)(?:, where X is [^.)]*)?\.?\s*(?:\([^)]*\))?/gi,
    prepared: /(?:at the beginning of [^,]+,\s*)?if this creature isn't prepared, it becomes prepared\.?\s*(?:\([^)]*\))?/gi
  };
  const cut = (text, key) => String(text || '').replace(stripRx[key], ' ').replace(/\s{2,}/g, ' ').trim();

  /* «si fue estimulado»: se queda o se va la frase entera */
  function stripKicked(text) {
    /* Se elimina la frase entera que contiene «was kicked»: la condición y su
       consecuencia van juntas («When X enters, if it was kicked, do Y»). */
    return String(text || '').replace(/[^.!?]*\bwas kicked\b[^.!?]*[.!?]?/gi, ' ')
      .replace(/\s{2,}/g, ' ').trim();
  }
  function keepKicked(text) {
    return String(text || '').replace(/if (?:this spell|this creature|it) was kicked,\s*/gi, '').replace(/\binstead\b/gi, '');
  }

  /* ---------- subestimación: daño por cada criatura en el cementerio ----------
     Dos redacciones: «for each creature card in your graveyard» (Lotleth Giant)
     y «where X is the number of creature cards in your graveyard» (Moodmark
     Painter, Vigorspore Wurm, Kraul Harpooner). La segunda dejaba la X sin
     resolver, así que el bono era nulo. */
  function ugX(n, text) {
    return String(text)
      .replace(/\+x\/\+x/gi, '+' + n + '/+' + n)
      .replace(/\+x\/\+0/gi, '+' + n + '/+0')
      .replace(/\+0\/\+x/gi, '+0/+' + n)
      .replace(/reveal the top x cards/gi, 'reveal the top ' + n + ' cards')
      .replace(/,?\s*where x is the number of creature cards in your graveyard/gi, '');
  }
  function undergrowth(P, text) {
    if (!/undergrowth/i.test(String(text))) return text;
    const n = (P.gy || []).filter(nm => { const c = cardOf2(nm); return c && c.creature; }).length;
    let out = text;
    if (/for each creature card in your graveyard/i.test(out)) {
      out = String(out)
        .replace(/deals? (\d+) damage/gi, (m, d) => 'deals ' + (+d * Math.max(1, n)) + ' damage')
        .replace(/for each creature card in your graveyard/gi, '');
    }
    if (/where x is the number of creature cards in your graveyard/i.test(out)) out = ugX(n, out);
    return out;
  }

  /* ============================================================
     envoltorios del motor
     ============================================================ */

  /* ---------- costOf: afinidad + espectáculo + coste extra ---------- */
  let EXTRA = null;   /* {name, cost} mientras se lanza una carta concreta */
  let MADNESS = null; /* {name, cost} mientras se lanza una carta descartada por locura */
  let FREE = null;    /* nombre de la carta que se lanza sin pagar su coste (suspender) */
  let EVOKE = null;   /* {name, cost} mientras se lanza por su coste de evocación */
  const costBase = costOf;
  costOf = function (card) {
    const c = costBase.apply(this, arguments);
    try {
      const o = textOf(card).toLowerCase();
      const P = (G.turn === 'you' ? G.you : G.ai);
      /* carta partida: se puede pagar la mitad más barata (la elección se hace al lanzar) */
      if (isSplit(card)) {
        const faces = splitFaces(card);
        let best = null;
        faces.forEach(f => { const q = COST0({ mana: f.mana || '' }); if (!best || totalOf(q) < totalOf(best)) best = q; });
        if (best) { c.generic = best.generic; c.colors = Object.assign({}, best.colors); c.split = true; return c; }
      }
      /* afinidad: {1} menos por cada permanente del tipo indicado */
      const am = o.match(/(?:^|\n)\s*affinity for ([a-z]+)/);
      if (am && c.generic > 0 && P && P.bf) {
        const what = am[1].replace(/s$/, '');
        const n = P.bf.filter(x => {
          const t = low(x.card && x.card.type), nm = low(x.card && x.card.name);
          if (what === 'artifact') return /artifact/.test(t);
          if (what === 'gate') return /\bgate\b/.test(nm) || /\bgate\b/.test(t);
          if (what === 'creature') return isCrea(x);
          return t.includes(what) || nm.includes(what);
        }).length;
        if (n) c.generic = Math.max(0, c.generic - n);
      }
      /* espectáculo: coste alternativo si el rival perdió vida este turno */
      const sp = spectacleCost(card);
      if (sp && spectacleOK(P) && totalOf(sp) < totalOf(c)) {
        c.generic = sp.generic; c.colors = Object.assign({}, sp.colors); c.spectacle = true;
      }
      /* coste adicional decidido al lanzar (estímulo, contemplar) */
      if (EXTRA && card && low(card.name) === EXTRA.name && EXTRA.cost) {
        c.generic += EXTRA.cost.generic || 0;
        Object.keys(EXTRA.cost.colors || {}).forEach(k => { c.colors[k] = (c.colors[k] || 0) + EXTRA.cost.colors[k]; });
      }
      /* locura: mientras se lanza la carta descartada, se paga su coste de locura */
      if (MADNESS && card && low(card.name) === MADNESS.name) {
        c.generic = MADNESS.cost.generic;
        c.colors = Object.assign({}, MADNESS.cost.colors);
        c.madness = true;
      }
      /* evocar: coste alternativo; el permanente se sacrifica al entrar */
      if (EVOKE && card && low(card.name) === EVOKE.name) {
        c.generic = EVOKE.cost.generic;
        c.colors = Object.assign({}, EVOKE.cost.colors);
        c.evoke = true;
      }
      /* suspender: el último contador permite lanzarla sin pagar su coste */
      if (FREE && card && low(card.name) === FREE) {
        c.generic = 0;
        c.colors = {};
        c.free = true;
      }
    } catch (e) {}
    return c;
  };

  /* ---------- applySpell: amasar, proliferar, adaptar, empoderar… ---------- */
  const applyBase = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    if (!P || !card) return applyBase.apply(this, arguments);
    let oracle = textOf(card);
    if (!oracle) return applyBase.apply(this, arguments);
    let mod = oracle, changed = false;
    try {
      const src = srcName || nameOf(card);
      if(/choose (?:one|two|both|up to)/i.test(mod)&&P===G.you&&!quiet){
        const semis=mod.split(/[;\n]/).map(s=>s.trim()).filter(Boolean);
        const options=semis.slice(0,4).filter(s=>/—|-/.test(s));
        if(options.length>=2){
          const title=(LANG==='fr')?'Choisir un mode':((LANG==='en')?'Choose a mode':'Elegir modo');
          picker(title,src,options.map(s=>({label:s.replace(/^(choose [^—-]+[—-]\s*)/i,'')})),i=>{
            const clean=options[i].replace(/^[^—-]*[—-]\s*/,'');
            applySpell(P,Object.assign({},card,{oracle:clean}),srcName,true);
          });
          return true;
        }
      }

      /* «si fue estimulado» */
      if (/was kicked/i.test(mod)) {
        const kicked = G._kicked && low(card.name) === G._kicked;
        mod = kicked ? keepKicked(mod) : stripKicked(mod);
        changed = true;
        if (!mod) return true;
      }

      /* la línea del coste de estímulo no es un efecto */
      if (/^\s*kicker /im.test(mod)) {
        mod = mod.replace(/(?:^|\n)\s*kicker (?:\{[^}]+\})+(?:\s*\([^)]*\))?/gi, '\n').replace(/\n{2,}/g, '\n').trim();
        changed = true;
        if (!mod) return true;
      }

      /* apéndice: el motor solo lanza en tu fase principal, así que siempre se cumple */
      if (/addendum/i.test(mod)) {
        mod = mod.replace(/addendum\s*[\u2014\u2013-]\s*(?:if you cast this spell during your main phase,\s*)?/gi, '');
        changed = true;
      }
      if (/if you cast this spell during your main phase,/i.test(mod)) {
        mod = mod.replace(/if you cast this spell during your main phase,\s*/gi, '');
        changed = true;
      }
      /* condiciones generales incluidas en los sets: ferocious, formidable,
         domain e historic. Se conservan solo las consecuencias que cumplen. */
      if (/ferocious/i.test(mod)) {
        const ok=(P.bf||[]).filter(isCrea).some(x=>{const p=(typeof pwOf==='function'?pwOf(x):(x.pow||0)+(x.a||0));return p>=4});
        mod=ok?mod.replace(/ferocious\s*[—:-]?\s*/gi,''):'';
        changed=true;
        if(!mod)return true;
      }
      if (/formidable/i.test(mod)) {
        const total=(P.bf||[]).filter(isCrea).reduce((n,x)=>n+(typeof pwOf==='function'?pwOf(x):((x.pow||0)+(x.a||0))),0);
        mod=total>=8?mod.replace(/formidable\s*[—:-]?\s*/gi,''):'';
        changed=true;
        if(!mod)return true;
      }
      if (/domain/i.test(mod)) {
        const types=new Set();
        (P.bf||[]).filter(x=>x.card&&(x.card.basic||isLand(x))).forEach(x=>{
          const o=low(x.card.type||'');
          if(/\bplains\b/.test(o))types.add('W');
          if(/\bisland\b/.test(o))types.add('U');
          if(/\bswamp\b/.test(o))types.add('B');
          if(/\bmountain\b/.test(o))types.add('R');
          if(/\bforest\b/.test(o))types.add('G');
        });
        mod=mod.replace(/domain\s*[—:-]?\s*\w*/gi,`${types.size} domain`);
        changed=true;
      }
      if (/historic/i.test(mod)) {
        const ok=(P.bf||[]).some(x=>x.card&&(/artifact|legendary|saga/i.test(String(x.card.type||''))));
        mod=ok?mod.replace(/historic\s*[—:-]?\s*/gi,''):'';
        changed=true;
        if(!mod)return true;
      }

      /* «si se lanzó desde el cementerio» */
      if (/cast from (?:a|your) graveyard|wasn't cast from your hand/i.test(mod)) {
        const fromGy = G._fromGy && low(card.name) === G._fromGy;
        mod = mod.replace(/if this spell was cast from a graveyard,\s*/gi, fromGy ? '' : '\u0000');
        mod = mod.replace(/if this spell wasn't cast from your hand,\s*/gi, fromGy ? '' : '\u0000');
        if (/\u0000/.test(mod)) {
          mod = mod.split(/[.\n]/).filter(s => s.indexOf('\u0000') < 0).join('. ').replace(/\s{2,}/g, ' ').trim();
        }
        if (fromGy) mod = mod.replace(/draw a card/gi, 'draw two cards');
        changed = true;
      }

      /* regenerar: escudo de reemplazo */
      if (/\bregenerat/i.test(mod)) {
        mod = handleRegenerate(P, mod, card);
        changed = true;
        if (!mod) return true;
      }

      /* subestimación (undergrowth) */
      const afterUg = undergrowth(P, mod);
      if (afterUg !== mod) { mod = afterUg; changed = true; }

      /* amasar */
      const am = mod.match(/\bamass ([A-Za-z]+)(?: (\d+|X))?/i);
      if (am) {
        doAmass(P, am[1], num(am[2]));
        mod = cut(mod, 'amass'); changed = true;
        if (!mod) return true;
      }
      /* proliferar */
      const pr = mod.match(/\bproliferate(?: (\d+|X))?(?: times)?/i);
      if (pr) {
        doProliferate(P, num(pr[1]));
        mod = cut(mod, 'proliferate'); changed = true;
        if (!mod) return true;
      }
      /* adaptar */
      const ad = mod.match(/\badapt (\d+|X)\b/i);
      if (ad) {
        doAdapt(P, card, num(ad[1]));
        mod = cut(mod, 'adapt'); changed = true;
        if (!mod) return true;
      }
      /* empoderar a Jace */
      const em = mod.match(/\bempower jace (\d+|X)(?:, where X is (.+?))?[.)]/i);
      if (em) {
        let n = num(em[1]);
        if (/^x$/i.test(em[1]) && em[2]) {
          const where = low(em[2]);
          if (/creatures you control/.test(where)) n = (P.bf || []).filter(isCrea).length;
          else if (/islands you control/.test(where)) n = (P.bf || []).filter(x => x.card && /island/i.test(String(x.card.type || ''))).length;
          else if (/creatures? exiled this way/.test(where)) n = 1;
          else n = 1;
        }
        doEmpower(P, Math.max(0, n));
        mod = cut(mod, 'empower'); changed = true;
        if (!mod) return true;
      }
      /* «se prepara» */
      if (/becomes prepared/i.test(mod) || /becomes prepared/i.test(oracle)) {
        if (/becomes prepared/i.test(mod)) {
          const perm = (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name) && x.card.faces && x.card.faces[1]);
          if (perm) perm._prep = true;
          mod = cut(mod, 'prepared'); changed = true;
          if (!mod) return true;
        }
      }
      /* explorar: la criatura que explora mira la primera carta */
      const ex = mod.match(/\b(?:target creature you control|target creature|this creature|it) explores?\b/i);
      if (ex) {
        let subject = null;
        if (/this creature|it/i.test(ex[0])) {
          subject = arguments[4] || (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
        } else {
          subject = (P.bf || []).filter(isCrea).sort((a, b) => ((b.pow || 0) + (b.a || 0)) - ((a.pow || 0) + (a.a || 0)))[0];
        }
        if (subject) doExplore(P, subject, src);
        mod = mod.replace(/\b(?:target creature you control|target creature|this creature|it) explores?\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      /* provocar: la criatura rival debe atacar */
      const gm = mod.match(/\bgoad (target creature(?: you don't control)?|each creature your opponents control)\b/i);
      if (gm) {
        markGoad(P, /each creature/i.test(gm[1]));
        mod = mod.replace(/\bgoad (?:target creature(?: you don't control)?|each creature your opponents control)\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      /* reforzar (bolster) */
      const bo = mod.match(/\bbolster (\d+)\b/i);
      if (bo) {
        doBolster(P, num(bo[1]));
        mod = mod.replace(/\bbolster \d+\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      /* monstruosidad (monstrosity) */
      const mo = mod.match(/\bmonstrosity (\d+)\b/i);
      if (mo) {
        doMonstrosity(P, card, num(mo[1]));
        mod = mod.replace(/\bmonstrosity \d+\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      /* confabular (connive) */
      const co = mod.match(/\b(?:target creature you control|target creature|this creature|it) connives?\b/i);
      if (co) {
        let subject = null;
        if (/this creature|it/i.test(co[0])) {
          subject = arguments[4] || (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
        } else {
          subject = (P.bf || []).filter(isCrea).sort((a, b) => ((b.pow || 0) + (b.a || 0)) - ((a.pow || 0) + (a.a || 0)))[0];
        }
        if (subject) doConnive(P, subject);
        mod = mod.replace(/\b(?:target creature you control|target creature|this creature|it) connives?\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      /* apoyar (support) */
      const su = mod.match(/\bsupport (\d+)\b/i);
      if (su) {
        doSupport(P, num(su[1]));
        mod = mod.replace(/\bsupport \d+\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      /* poblar (populate) */
      if (/\bpopulate\b/i.test(mod)) {
        doPopulate(P);
        mod = mod.replace(/\bpopulate\b\.?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        if (!mod) return true;
      }
      G._rmSrc = src;
    } catch (e) {}
    let out;
    try {
      out = applyBase.call(this, P, changed ? Object.assign({}, card, { oracle: mod }) : card, srcName, quiet);
    } finally {
      G._noRegen = false;
    }
    return out;
  };

  /* ---------- instantiate: cara frontal + disturbio + preparada ---------- */
  const instBase = (typeof instantiate === 'function') ? instantiate : null;
  if (instBase) {
    instantiate = function (name, token, deck) {
      const perm = instBase.apply(this, arguments);
      try {
        if (!perm || !perm.card || token) return perm;
        const faces = perm.card.faces || [];
        /* prepare/split/transform: el permanente es la cara frontal, no la suma */
        if (faces[0] && faces[0].type && /\/\//.test(String(perm.card.type || ''))) {
          perm.card = Object.assign({}, perm.card, {
            type: faces[0].type,
            oracle: faces[0].oracle || '',
            mana: faces[0].mana || perm.card.mana,
            pow: faces[0].pow != null ? faces[0].pow : perm.card.pow,
            tou: faces[0].tou != null ? faces[0].tou : perm.card.tou
          });
        }
        const o = low(textOf(perm.card));
        if (perm.card.creature && /\briot\b/i.test(o)) perm._riot = true;
        if (perm.card.creature && /enters prepared/i.test(o) && faces[1]) perm._prep = true;
        /* cambiante: es de todos los tipos de criatura */
        if (/\bchangeling\b/i.test(o) && /creature/i.test(String(perm.card.type || ''))) {
          const base = String(perm.card.type || '');
          const head = base.split(/[\u2014-]/)[0].trim();
          perm.card = Object.assign({}, perm.card, { type: head + ' \u2014 ' + ALL_TYPES });
        }
      } catch (e) {}
      return perm;
    };
  }

  /* ---------- diesTrigger: ultratumba ---------- */
  const diesBase = (typeof diesTrigger === 'function') ? diesTrigger : null;
  if (diesBase) {
    diesTrigger = function (P, x) {
      try {
        const o = low(x && x.card && textOf(x.card));
        const m = o.match(/\bafterlife (\d+)/);
        if (m && x.card.creature) {
          const n = Math.max(0, +m[1]);
          for (let i = 0; i < n; i++) spawnToken(P, { name: 'Spirit', creature: true, cols: ['W'], pt: { p: 1, t: 1 }, kw: ['flying'] });
          if (n) log(T('rm.afterlife', { n }), who(P));
        }
      } catch (e) {}
      return diesBase.apply(this, arguments);
    };
  }

  /* ---------- killPermanent y checkDeaths: escudo de regeneración ---------- */
  const killBase = (typeof killPermanent === 'function') ? killPermanent : null;
  if (killBase) {
    killPermanent = function (P, perm) {
      try {
        if (perm && perm._regen && !G._noRegen) {
          perm._regen = false;
          perm.tapped = true;
          perm.dmg = 0;
          log(T('rm.regenShield', { c: nameOf(perm) }), who(P));
          return false;
        }
      } catch (e) {}
      return killBase.apply(this, arguments);
    };
  }
  const deathsBase = (typeof checkDeaths === 'function') ? checkDeaths : null;
  if (deathsBase) {
    checkDeaths = function () {
      try {
        [G.you, G.ai].forEach(P => {
          if (!P) return;
          (P.bf || []).forEach(x => {
            if (!x._regen || !isCrea(x)) return;
            const t = (x.tou || 0) + (x.b || 0);
            if (t > 0 && (x.dmg || 0) >= t) {
              x._regen = false;
              x.tapped = true;
              x.dmg = 0;
              log(T('rm.regenShield', { c: nameOf(x) }), who(P));
            }
          });
        });
      } catch (e) {}
      return deathsBase.apply(this, arguments);
    };
  }

  /* ---------- «siempre que vigiles» (GRN, RNA) ----------
     El motor mira las cartas de arriba pero no avisa a quien espera la
     vigilancia: Thoughtbound Phantasm, Whispering Snitch, Dimir Spybug y
     Blood Operative se quedaban sin efecto. `applyScry` avisa al terminar. */
  window.__surveilPayoff = function (P) {
    if (!P || !P.bf || typeof G === 'undefined') return;
    try {
      const turn = G.turnNo || 0;
      if (P._survTurn !== turn) { P._survTurn = turn; P._survN = 0; }
      P._survN = (P._survN || 0) + 1;
      const first = P._survN === 1;
      (P.bf || []).slice().forEach(x => {
        try {
          if (!x || !x.card) return;
          const o = low(textOf(x.card));
          const i = o.indexOf('whenever you surveil');
          if (i < 0) return;
          if (/for the first time each turn/.test(o) && !first) return;
          const clause = o.slice(i);
          const cm = clause.match(/put (a|one|two|three|\d+) \+1\/\+1 counters? on (?:this creature|it)/);
          if (cm) {
            const n = num(cm[1]);
            addC(x, n);
            log(T('rm.survCtr', { c: nameOf(x), n }), who(P));
            return;
          }
          const dm = clause.match(/deals? (\d+) damage to each opponent(?: and you gain (\d+) life)?/);
          if (dm) {
            const foe = foeOf(P);
            if (foe) foe.life -= +dm[1];
            if (dm[2]) { try { gainLife(P, +dm[2]); } catch (e) { P.life += +dm[2]; } }
            log(T('rm.survDmg', { c: nameOf(x), n: dm[1] }), who(P));
            return;
          }
          if (/draw (a|one) card/.test(clause)) {
            try { draw(P, 1); } catch (e) {}
            log(T('rm.survDraw', { c: nameOf(x) }), who(P));
          }
        } catch (e) {}
      });
      /* desde el cementerio: Blood Operative */
      (P.gy || []).slice().forEach(nm => {
        try {
          const c = cardOf2(nm);
          if (!c) return;
          const o = low(textOf(c));
          if (!/whenever you surveil/.test(o) || !/return this card from your graveyard to your hand/.test(o)) return;
          const need = o.match(/if there are (\d+|one|two|three|four|five|six|seven) or more creature cards in your graveyard/);
          if (need) {
            const have = (P.gy || []).filter(n2 => { const c2 = cardOf2(n2); return c2 && c2.creature; }).length;
            const want = /^\d+$/.test(need[1]) ? +need[1]
              : ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }[need[1]] || 1);
            if (have < want) return;
          }
          P.gy = P.gy.filter(z => z !== nm);
          P.hand.push(nm);
          log(T('rm.survGy', { c: nameOf(c) }), who(P));
        } catch (e) {}
      });
      try { renderBoard(); } catch (e) {}
    } catch (e) {}
  };

  /* ---------- resolveCombat: mentor ---------- */
  const combatBase = (typeof resolveCombat === 'function') ? resolveCombat : null;
  if (combatBase) {
    resolveCombat = function (atkP, defP, attackers, blocks) {
      try {
        const atks = (attackers || []).filter(a => a && a.card);
        /* ejercer: se marca al atacar; no se endereza en el próximo turno */
        atks.forEach(a => {
          const o = low(textOf(a.card));
          if (!/\bexert\b/i.test(o) || !/when(?:ever)? you exert/i.test(o)) return;
          a._exerted = true;
          a._exertedTapped = !/\bvigilance\b/i.test(o);
          const em = textOf(a.card).match(/(?:when(?:ever)? you exert[^,]*,\s*)([^.\n]+)/i);
          if (em) {
            try { applySpell(atkP, { name: nameOf(a.card), type: '', oracle: em[1], creature: false }, nameOf(a.card)); } catch (e) {}
          }
          log(T('rm.exert', { c: nameOf(a.card) }), who(atkP));
        });
        atks.forEach(a => {
          if (!/\bmentor\b/i.test(low(textOf(a.card)))) return;
          const mine = (a.pow || 0) + (a.a || 0);
          const cands = atks.filter(b => b !== a && ((b.pow || 0) + (b.a || 0)) < mine);
          const P_ = typeof pwOf === 'function' ? pwOf : (z => (z.pow || 0) + (z.a || 0) + (z.ctr || 0));
          const tg = cands.sort((x, y) => P_(y) - P_(x))[0];
          if (!tg) return;
          addC(tg, 1);
          log(T('rm.mentor', { t: nameOf(tg) }), who(atkP));
        });
      } catch (e) {}
      const r = combatBase.apply(this, arguments);
      try {
        /* tóxico / infectar: daño de combate a un jugador = contadores de veneno */
        const unblocked = (attackers || []).filter(a => {
          const b = blocks && blocks[a.id];
          return !b || (Array.isArray(b) ? b.length === 0 : false);
        });
        unblocked.forEach(a => {
          const o = low(textOf(a.card));
          const tm = o.match(/\btoxic (\d+)/) || (/\btoxic\b/.test(o) ? [0, 1] : null);
          const infect = /\binfect\b/.test(o) && !a._infectDone;   /* el combate ya lo contó */
          if (!tm && !infect) return;
          const n = infect ? Math.max(0, (a.pow || 0) + (a.a || 0)) : +tm[1];
          if (!n) return;
          defP.poison = (defP.poison || 0) + n;
          log(T('rm.poison', { p: defP.name || '', n }), who(atkP));
          if (defP.poison >= 10) defP.life = 0;
        });
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     lanzar desde la mano: estímulo, convocar, contemplar, ciclar
     ============================================================ */

  /* fuente de maná temporal para convocar (se retira al terminar) */
  let tmpgid = 900000;
  function manaSource(P, cols) {
    const card = { name: '__convoke', type: 'Land', land: true, basic: false, colors: [], ci: cols.slice(), prod: cols.slice(), oracle: '', cmc: 0, mana: '', kw: [], legendary: false, pow: null, tou: null, rarity: 'common', set: '' };
    const perm = { id: ++tmpgid, name: '__convoke', card, tapped: false, dmg: 0, summoning: false, token: true, pow: 0, tou: 0, a: 0, b: 0 };
    P.bf.push(perm);
    return perm;
  }

  function withConvoke(P, card, fn) {
    try {
      if (!/\bconvoke\b/.test(low(textOf(card)))) return fn();
      if (canPay(P, costOf(card), 0)) return fn();
      const need = costOf(card);
      const total = totalOf(need);
      const avail = (P.bf || []).filter(x => !x.tapped && manaOf(x).length).length;
      const short = Math.max(0, total - avail);
      const creas = (P.bf || []).filter(x => isCrea(x) && !x.tapped && !x.summoning &&
        (x.card.colors || []).some(k => 'WUBRG'.includes(k)));
      const used = creas.slice(0, Math.min(short, creas.length));
      if (!used.length) return fn();
      const temps = [];
      used.forEach(c => {
        c.tapped = true;
        temps.push(manaSource(P, (c.card.colors || []).filter(k => 'WUBRG'.includes(k))));
      });
      log(T('rm.convoke', { n: used.length }), who(P));
      let r = false;
      try { r = fn(); } finally { P.bf = P.bf.filter(x => temps.indexOf(x) < 0); }
      if (!r) used.forEach(c => { c.tapped = false; });
      try { renderBoard(); } catch (e) {}
      return r;
    } catch (e) { return fn(); }
  }

  function castPreparedCopy(P, perm) {
    const face = (perm && perm.card && perm.card.faces || [])[1];
    if (!face) return false;
    const cost = manaCost(face.mana || '');
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.needMana', { c: face.name || '' })); return false; }
    payMana(P, cost, 0);
    perm._prep = false;
    log(T('rm.preparedCast', { c: face.name || nameOf(perm) }), who(P));
    applySpell(P, { name: face.name || perm.card.name, type: face.type || '', oracle: enText(face) || '', creature: false, land: false, mana: face.mana || '', colors: perm.card.colors || [], kw: [], faces: [] }, face.name || nameOf(perm), false);
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return true;
  }

  function returnBasicLand(P) {
    const i = (P.lib || []).findIndex(n => { const c = cardOf2(n); return c && c.land && c.basic; });
    if (i < 0) return false;
    const nm = P.lib.splice(i, 1)[0];
    P.hand.push(nm);
    return true;
  }

  function cycleCard(P, idx, want) {
    const nm = (P.hand || [])[idx];
    if (!nm) return false;
    if (want != null && low(nm) !== low(want)) return false;
    const card = cardOf2(nm);
    const text = textOf(card);
    const m = text.match(/cycling ((?:\{[^}]+\})+)/i);
    if (!m) return false;
    const land = /landcycling/i.test(text);
    /* «Forestcycling», «Wizardcycling»…: busca una carta de ese tipo en la
       biblioteca en vez de robar. */
    const tm = text.match(/([A-Za-z]+)cycling ((?:\{[^}]+\})+)/i);
    const typeWord = tm && !land ? tm[1] : '';
    const cost = manaCost(m[1]);
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.cycleNo')); return false; }
    payMana(P, cost, 0);
    P.hand.splice(idx, 1);
    P.gy.push(card.name || nm);
    if (land) {
      returnBasicLand(P);
      log(T('rm.cycleLand', { c: nameOf(card) }), who(P));
    } else if (typeWord) {
      const needle = low(typeWord);
      const li = (P.lib || []).findIndex(n => {
        const c = cardOf2(n);
        return c && (low(c.type).indexOf(needle) >= 0 || low(c.name).indexOf(needle) >= 0);
      });
      if (li >= 0) {
        const found = P.lib.splice(li, 1)[0];
        P.hand.push(found);
        log(T('rm.cycleType', { c: nameOf(card), t: typeWord }), who(P));
      } else {
        log(T('rm.cycleNoType', { c: nameOf(card), t: typeWord }), who(P));
      }
    } else {
      try { draw(P, 1); } catch (e) {}
      log(T('rm.cycle', { c: nameOf(card) }), who(P));
    }
    try { renderBoard(); } catch (e) {}
    return true;
  }

  /* ---------- suspender ---------- */
  function suspendInfo(card) {
    const m = textOf(card).match(/suspend\s+(\d+)\s*[\u2014\u2013-]\s*((?:\{[^}]+\})+)/i);
    if (!m) return null;
    return { n: Math.max(1, +m[1]), mana: m[2] };
  }

  function suspendCard(P, idx, want) {
    const nm = (P.hand || [])[idx];
    if (!nm) return false;
    if (want != null && low(nm) !== low(want)) return false;
    const card = cardOf2(nm);
    const info = card ? suspendInfo(card) : null;
    if (!info) return false;
    const cost = manaCost(info.mana);
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.cycleNo')); return false; }
    payMana(P, cost, 0);
    P.hand.splice(idx, 1);
    P.exile.push(card.name || nm);
    G._suspend = G._suspend || [];
    G._suspend.push({ p: P, name: card.name || nm, n: info.n });
    log(T('rm.suspend', { c: nameOf(card), n: info.n }), who(P));
    try { renderBoard(); } catch (e) {}
    return true;
  }

  /* mantenimiento: quitar un contador de tiempo y lanzar la carta al llegar a 0 */
  const upBase = (typeof upkeepTriggers === 'function') ? upkeepTriggers : null;
  if (upBase) {
    upkeepTriggers = function (P) {
      const r = upBase.apply(this, arguments);
      try {
        if (!P) return r;
        const keep = [];
        (G._suspend || []).forEach(s => {
          if (s.p !== P) { keep.push(s); return; }
          s.n -= 1;
          if (s.n > 0) { keep.push(s); log(T('rm.suspendTick', { c: s.name, n: s.n }), who(P)); return; }
          P.exile = (P.exile || []).filter(n => low(n) !== low(s.name));
          P.hand.push(s.name);
          const hi = P.hand.length - 1;
          FREE = low(s.name);
          try { playFromHand(P, hi, false); } finally { FREE = null; }
          log(T('rm.suspendCast', { c: s.name }), who(P));
        });
        G._suspend = keep;
        /* rebote: relanzar desde el exilio sin pagar su coste */
        if (G._rebound && G._rebound.length) {
          const rk = [];
          G._rebound.forEach(s => {
            if (s.p !== P) { rk.push(s); return; }
            P.exile = (P.exile || []).filter(n => low(n) !== low(s.name));
            P.hand.push(s.name);
            const hi = P.hand.length - 1;
            FREE = low(s.name);
            G._fromRebound = true;
            try { playFromHand(P, hi, false); } catch (e) {}
            finally { FREE = null; G._fromRebound = false; }
            log(T('rm.reboundCast', { c: s.name }), who(P));
          });
          G._rebound = rk;
        }
        try { checkDeaths(); renderBoard(); } catch (e) {}
      } catch (e) {}
      return r;
    };
  }

  function aiSplitChoice(P, card) {
    const faces = splitFaces(card);
    let best = 0, bs = -1;
    faces.forEach((f, i) => {
      const o = low(enText(f));
      let s = 0;
      if (/destroy|deals? \d+ damage|exile target/.test(o)) s += 3;
      if (/draw (a|two|three) card/.test(o)) s += 2;
      if (/create .*token|\+1\/\+1 counter/.test(o)) s += 1;
      if (totalOf(manaCost(f.mana || '')) < bs || bs < 0) { /* la barata desempata */ }
      if (s > bs) { bs = s; best = i; }
    });
    return best;
  }

  function castSplit(P, idx, faceIdx) {
    const name = (P.hand || [])[idx];
    if (!name) return false;
    const card = cardOf2(name);
    const faces = splitFaces(card);
    const f = faces[faceIdx] || faces[0];
    if (!f) return false;
    const cost = manaCost(f.mana || '');
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.needMana', { c: f.name || name })); return false; }
    payMana(P, cost, 0);
    P.hand.splice(idx, 1);
    log(T('rm.actUse', { c: f.name || name, a: (f.mana || '') }), who(P));
    applySpell(P, { name: f.name || card.name, type: f.type || '', oracle: enText(f) || '', creature: false, land: false, mana: f.mana || '', colors: card.colors || [], kw: [], faces: [] }, f.name || nameOf(card));
    P.gy.push(card.name || name);
    try { renderBoard(); } catch (e) {}
    return true;
  }

  /* lanzar desde el cementerio: retrospectiva y salto inicial */
  function castFromGrave(P, name, fixedMode) {
    const card = cardOf2(name);
    if (!card) return false;
    const info = flashbackInfo(card);
    if (!info) return false;
    if (info.needsCorrupted && !(window.PHYREXIAN && typeof window.PHYREXIAN.corrupted === 'function' && window.PHYREXIAN.corrupted(P))) {
      if (P === G.you && typeof toast === 'function') toast(T('rm.needCorrupted'));
      return false;
    }
    const mode = fixedMode || info.mode;
    const jump = mode === 'jump';
    const gi = (P.gy || []).findIndex(n => low(n) === low(name));
    if (gi < 0) return false;
    if (mode === 'escape' && (P.gy || []).length - 1 < (info.exiles || 0)) {
      if (P === G.you && typeof toast === 'function') toast(T('rm.escapeNo'));
      return false;
    }
    const cost = manaCost(info.mana);
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.needMana', { c: nameOf(card) })); return false; }
    if (info.discard && !(P.hand || []).length) { if (P === G.you && typeof toast === 'function') toast(T('rm.discardNo')); return false; }
    payMana(P, cost, 0);
    let dumped = null;
    if (info.discard && typeof discardOne === 'function') {
      dumped = discardOne(P);
      if (dumped) log(T('rm.jumpCast', { d: nameOf(cardOf2(dumped)), c: nameOf(card) }), who(P));
    }
    P.gy.splice(gi, 1);
    /* escapar: además se exilian otras cartas del cementerio */
    if (mode === 'escape') {
      const need = Math.max(0, info.exiles || 0);
      for (let i = 0; i < need && (P.gy || []).length; i++) P.exile.push(P.gy.shift());
    }
    const clean = cleanGyText(textOf(card));
    G._fromGy = low(card.name);
    try {
      /* disturbio no resuelve el hechizo: la cara trasera entra en el campo */
      if (mode !== 'disturb') applySpell(P, Object.assign({}, card, { oracle: clean, faces: [] }), nameOf(card));
      /* una criatura con escape entra en el campo: antes pagaba y desaparecía */
      if (typeof isPermanentCard === 'function' && isPermanentCard(card)) {
        const perm = instantiate(card.name, false, P.deck);
        if (perm) {
          perm.summoning = !(typeof hasKw === 'function' && hasKw(perm, 'haste'));
          perm._fromGy = true;   /* si deja el campo, va al destierro */
          (P.bf = P.bf || []).push(perm);
          /* disturbio: el permanente entra transformado (cara trasera) */
          if (mode === 'disturb' && (card.faces || []).length > 1) {
            if (!perm.card.faces) perm.card.faces = card.faces;
            transformPermanent(P, perm);
          }
          const cm = clean.match(/enters with (a|an|one|two|three|four|\d+) \+1\/\+1 counters?/i);
          if (cm) {
            const n = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 }[low(cm[1])] || parseInt(cm[1], 10) || 0;
            if (n > 0) addC(perm, n);
          }
          if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb');
          log(T('rm.gyCast', { c: nameOf(card) }), who(P));
        }
      }
    } finally { G._fromGy = null; }
    /* solo retrospectiva y salto inicial exilian al resolver; escapar y
       disturbio esperan a que el permanente deje el campo */
    if (mode === 'flashback' || mode === 'jump') P.exile.push(card.name || name);
    const castKey = mode === 'escape' ? 'rm.escapeCast' : (mode === 'disturb' ? 'rm.disturbCast' : 'rm.flashbackCast');
    log(T(castKey, { c: nameOf(card) }), who(P));
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return true;
  }

  function costToManaStr(co) {
    if (!co) return '';
    let s = '';
    if (co.generic) s += '{' + co.generic + '}';
    Object.keys(co.colors || {}).forEach(k => { for (let i = 0; i < (co.colors[k] || 0); i++) s += '{' + k + '}'; });
    return s;
  }
  function castingCall(P, idx, kickCost, extraCost) {
    const nm = (P.hand || [])[idx];
    if (!nm) return false;
    const card = cardOf2(nm);
    /* el coste de estímulo se cobra de verdad: se suma al maná de la carta
       mientras se lanza, como en offspring, para que no se dispare el efecto
       sin pagar. El contemplar (behold) sigue por la vía EXTRA. */
    EXTRA = extraCost ? { name: low(nm), cost: extraCost } : null;
    G._kicked = kickCost ? low(nm) : null;
    const hadMana = card ? card.mana : null;
    if (kickCost && card) {
      card.mana = String(card.mana || '') + costToManaStr(kickCost);
    }
    const spec = spectacleCost(card);
    const useSpec = !!(spec && spectacleOK(P));
    const specMana = useSpec ? (textOf(card).match(/spectacle ((?:\{[^}]+\})+)/i) || [])[1] || '' : '';
    let r = false;
    try {
      r = withConvoke(P, card, () => playBase.apply(null, [P, idx, false]));
    } finally {
      if (kickCost && card) card.mana = hadMana;
      EXTRA = null; G._kicked = null;
    }
    if (r) {
      if (kickCost) log(T('rm.kicked', { c: nameOf(card) }), who(P));
      if (useSpec) log(T('rm.spectacle', { c: nameOf(card), cost: specMana }), who(P));
      /* tormenta: copia el hechizo una vez por cada hechizo lanzado antes este turno */
      if (G._stormTurn !== G.turnNo) { G._stormTurn = G.turnNo; G._stormCount = 0; }
      const isStorm = /\bstorm\b/i.test(textOf(card)) && /instant|sorcery/i.test(String(card.type || ''));
      const copies = isStorm ? (G._stormCount || 0) : 0;
      G._stormCount = (G._stormCount || 0) + 1;
      if (copies > 0) {
        for (let i = 0; i < copies; i++) {
          try { applySpell(P, Object.assign({}, card, { _stormCopy: true }), nameOf(card)); } catch (e) {}
        }
        log(T('rm.stormCopy', { c: nameOf(card), n: copies }), who(P));
      }
      /* cascada: exilia hasta dar con un hechizo más barato y lo lanza gratis */
      G._spellCount = (G._spellCount || 0) + 1;
      if (/\bcascade\b/i.test(textOf(card))) doCascade(P, card);
      /* evocar: el permanente entra, dispara su ETB y luego se sacrifica */
      if (EVOKE && low(card.name) === EVOKE.name) {
        const perm = (P.bf || []).slice().reverse().find(x => x && x.card && low(x.card.name) === low(card.name));
        if (perm) {
          log(T('rm.evokeSac', { c: nameOf(card) }), who(P));
          try { if (typeof killPermanent === 'function') killPermanent(P, perm); } catch (e) {}
        }
      }
      /* rebote: si se lanzó desde la mano, se exilia y se relanza en tu próximo mantenimiento */
      if (!G._fromRebound && /\brebound\b/i.test(textOf(card)) && /instant|sorcery/i.test(String(card.type || ''))) {
        const gi = (P.gy || []).map(n => low(n)).lastIndexOf(low(card.name));
        if (gi >= 0) {
          P.gy.splice(gi, 1);
          P.exile.push(card.name);
          G._rebound = G._rebound || [];
          G._rebound.push({ p: P, name: card.name });
          log(T('rm.reboundExile', { c: nameOf(card) }), who(P));
        }
      }
    }
    return r;
  }

  const playBase = playFromHand;
  playFromHand = function (P, idx, asCommander) {
    try {
      if (!P || asCommander || idx < 0 || !(P.hand || [])[idx]) return playBase.apply(this, arguments);
      const nm0 = P.hand[idx];
      const card = cardOf2(nm0);
      if (!card) return playBase.apply(this, arguments);
      const o = low(textOf(card));

      /* carta partida: elegir mitad y pagar solo esa */
      if (isSplit(card)) {
        const faces = splitFaces(card);
        if (!faces.length) return playBase.apply(this, arguments);
        if (P === G.you && G.turn === 'you' && !autoPilot()) {
          if (G._splitBusy) return false;
          G._splitBusy = true;
          picker(T('rm.splitPick'), T('rm.splitSub', { c: nameOf(card) }),
            faces.map(f => ({ label: (f.name || card.name) + ' \u00b7 ' + (f.mana || ''), tip: enText(f) })),
            i => {
              G._splitBusy = false;
              if (G.turn !== 'you' || G.over) return;
              if (low((P.hand || [])[idx] || '') === low(nm0)) castSplit(P, idx, i);
            },
            () => { G._splitBusy = false; }, (typeof cardImg === 'function' ? cardImg(card) : ''));
          return true;
        }
        return castSplit(P, idx, aiSplitChoice(P, card));
      }

      /* contemplar a un Jace: si no hay, {1} extra */
      const behold = /as an additional cost to cast[^.]*behold a jace/i.test(o) && !hasJace(P) ? manaCost('{1}') : null;

      /* evocar: coste alternativo y sacrificio al entrar */
      const em = o.match(/evoke ((?:\{[^}]+\})+)/i);
      if (em) {
        const ec = manaCost(em[1]);
        const normal = costOf(card);
        if (P === G.you && G.turn === 'you' && !autoPilot() && !window.__simFast) {
          if (G._evokeBusy) return false;
          G._evokeBusy = true;
          picker(T('rm.evoke'), T('rm.evokeSub', { c: nameOf(card), cost: em[1] }),
            [{ label: T('rm.evokeYes', { cost: em[1] }) }, { label: T('rm.evokeNo') }],
            i => {
              G._evokeBusy = false;
              if (G.turn !== 'you' || G.over) return;
              if (i === 0) {
                EVOKE = { name: low(card.name), cost: ec };
                try { castingCall(P, idx, null, behold); } finally { EVOKE = null; }
              } else castingCall(P, idx, null, behold);
            },
            () => {
              G._evokeBusy = false;
              if (G.turn !== 'you' || G.over) return;
              castingCall(P, idx, null, behold);
            }, (typeof cardImg === 'function' ? cardImg(card) : ''));
          return true;
        }
        if (totalOf(ec) < totalOf(normal)) {
          EVOKE = { name: low(card.name), cost: ec };
          try { return castingCall(P, idx, null, behold); } finally { EVOKE = null; }
        }
      }

      /* estímulo */
      const km = o.match(/(?:^|\n)\s*kicker ((?:\{[^}]+\})+)/i);
      if (km) {
        const kc = manaCost(km[1]);
        const total = mergeCosts(mergeCosts(costOf(card), behold), kc);
        if (canPay(P, total, 0)) {
          /* el banco de partidas (__simFast) no tiene jugador: elige la IA */
          if (P === G.you && G.turn === 'you' && !window.__simFast) {
            if (G._kickBusy) return false;
            G._kickBusy = true;
            picker(T('rm.kicker'), T('rm.kickerSub', { c: nameOf(card), cost: km[1] }),
              [{ label: T('rm.kickYes', { cost: km[1] }) }, { label: T('rm.kickNo') }],
              i => {
                G._kickBusy = false;
                if (G.turn !== 'you' || G.over) return;
                if (P.hand[idx] !== undefined && low(P.hand[idx]) === low(card.name)) castingCall(P, idx, i === 0 ? kc : null, behold);
              },
              () => {
                G._kickBusy = false;
                if (G.turn !== 'you' || G.over) return;
                if (P.hand[idx] !== undefined && low(P.hand[idx]) === low(card.name)) castingCall(P, idx, null, behold);
              }, (typeof cardImg === 'function' ? cardImg(card) : ''));
            return true;
          }
          /* la IA paga el estímulo si le sobran al menos dos manás */
          const rich = canPay(P, mergeCosts(total, manaCost('{2}')), 0);
          return castingCall(P, idx, rich ? kc : null, behold);
        }
      }
      return castingCall(P, idx, null, behold);
    } catch (e) {
      return playBase.apply(this, arguments);
    }
  };

  /* ---------- cementerio: retrospectiva y salto inicial ---------- */
  const pileBase = (typeof showPile === 'function') ? showPile : null;
  if (pileBase) {
    showPile = function (title, names, owner) {
      const r = pileBase.apply(this, arguments);
      try {
        if (owner !== 'you' || typeof document === 'undefined' || !G.you) return r;
        const box = document.getElementById('jPileView');
        if (!box) return r;
        box.querySelectorAll('.bcard[data-nm]').forEach(el => {
          const nm = el.dataset.nm;
          const idx = (names || []).findIndex(n => low(n) === low(nm));
          const card = cardOf2(nm);
          const info = card ? flashbackInfo(card) : null;
          if (!info || idx < 0 || el.querySelector('.rm-gy')) return;
          if (info.needsCorrupted && !(window.PHYREXIAN && typeof window.PHYREXIAN.corrupted === 'function' && window.PHYREXIAN.corrupted(G.you))) return;
          const b = makeBadge('rm-gy', '\u21ba', T('rm.gyCast') + ' \u00b7 ' + info.mana, () => {
            box.classList.remove('on');
            castFromGrave(G.you, nm, info.mode);
          });
          el.appendChild(b);
        });
      } catch (e) {}
      return r;
    };
  }

  /* la tierra que contempla entra girada si no hay Jace */
  const playBase2 = playFromHand;
  playFromHand = function (P, idx, asCommander) {
    const nm = !asCommander && P && idx >= 0 ? (P.hand || [])[idx] : null;
    const card = nm ? cardOf2(nm) : null;
    const r = playBase2.apply(this, arguments);
    try {
      if (r && card && card.land && /behold a jace/i.test(textOf(card)) && !hasJace(P)) {
        const l = P.bf[P.bf.length - 1];
        if (l && l.card && low(l.card.name) === low(card.name)) {
          l.tapped = true;
          log(T('rm.beholdTap', { c: nameOf(l) }), who(P));
          renderBoard();
        }
      }
    } catch (e) {}
    return r;
  };

  /* ---------- explorar (explore) ---------- */
  function doExplore(P, subject, srcName) {
    if (!P || !subject || !P.lib || !P.lib.length) return false;
    const nm = P.lib.shift();
    const c = cardOf2(nm) || {};
    if (c.land) {
      P.hand.push(nm);
      log('Explore: ' + nameOf(c) + ' to hand.', who(P));
    } else {
      subject.a = (subject.a || 0) + 1;
      subject.b = (subject.b || 0) + 1;
      P.gy.push(nm);
      log('Explore: +1/+1 on ' + nameOf(subject) + '.', who(P));
    }
    try { renderBoard(); } catch (e) {}
    return true;
  }

  /* ---------- provocar (goad) ---------- */
  function markGoad(P, each) {
    const foe = foeOf(P);
    if (!foe || !foe.bf) return 0;
    const pool = foe.bf.filter(isCrea);
    const targets = each ? pool : pool.slice().sort((a, b) => ((b.pow || 0) + (b.a || 0)) - ((a.pow || 0) + (a.a || 0))).slice(0, 1);
    targets.forEach(x => { x._goaded = true; x._goadedTurn = G.turnNo; });
    if (targets.length) log('Goad: ' + targets.map(x => nameOf(x)).join(', ') + '.', who(P));
    return targets.length;
  }

  /* ---------- reforzar, monstruosidad, confabular y apoyar ---------- */
  function doBolster(P, n) {
    const T_ = typeof thOf === 'function' ? thOf : (z => (z.tou || 0) + (z.b || 0) + (z.ctr || 0));
    const pool = (P.bf || []).filter(isCrea).sort((a, b) => T_(a) - T_(b));
    const t = pool[0];
    if (!t) return false;
    addC(t, n);
    log('Bolster: +' + n + '/+' + n + ' on ' + nameOf(t) + '.', who(P));
    return true;
  }
  function doMonstrosity(P, card, n) {
    const perm = (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
    if (!perm || perm._monstrous) return false;
    perm._monstrous = true;
    addC(perm, n);
    log('Monstrosity ' + n + ': ' + nameOf(perm) + '.', who(P));
    return true;
  }
  function doSupport(P, n) {
    const T_ = typeof thOf === 'function' ? thOf : (z => (z.tou || 0) + (z.b || 0) + (z.ctr || 0));
    const pool = (P.bf || []).filter(isCrea).sort((a, b) => T_(b) - T_(a));
    const targets = pool.slice(0, Math.max(0, n));
    targets.forEach(x => { addC(x, 1); });
    if (targets.length) log('Support ' + n + ': ' + targets.map(x => nameOf(x)).join(', ') + '.', who(P));
    return targets.length;
  }
  function doConnive(P, subject) {
    if (!subject) return false;
    try { if (typeof draw === 'function') draw(P, 1); } catch (e) {}
    let dumped = null;
    try { if (typeof discardOne === 'function') dumped = discardOne(P); } catch (e) {}
    const c = dumped ? cardOf2(dumped) : null;
    if (c && !c.land) {
      addC(subject, 1);
      log('Connive: +1/+1 on ' + nameOf(subject) + '.', who(P));
    }
    return true;
  }

  /* ---------- locura (madness) ---------- */
  const msgMad = (es, en, fr) => (LANG === 'fr' ? fr : (LANG === 'en' ? en : es));
  function madnessInfo(card) {
    const m = textOf(card).match(/\bmadness\s*[\u2014:\u2013-]?\s*((?:\{[^}]+\})+)/i);
    return m ? m[1] : null;
  }
  function tryMadness(P, name) {
    const card = cardOf2(name);
    const costStr = card && madnessInfo(card);
    if (!costStr) return false;
    const cost = manaCost(costStr);
    if (!canPay(P, cost, 0)) return false;
    const gi = (P.gy || []).findIndex(n => low(n) === low(name));
    if (gi < 0) return false;
    P.gy.splice(gi, 1);
    P.hand.push(card.name || name);
    const idx = P.hand.length - 1;
    MADNESS = { name: low(card.name || name), cost };
    const cast = () => {
      try {
        if (MADNESS && P.hand[idx] && low(P.hand[idx]) === MADNESS.name) playFromHand(P, idx, false);
      } finally { MADNESS = null; }
    };
    const decline = () => {
      MADNESS = null;
      const hi = (P.hand || []).findIndex(n => low(n) === low(card.name || name));
      if (hi >= 0) { P.hand.splice(hi, 1); P.gy.push(card.name || name); }
    };
    if (P === G.you && !autoPilot() && typeof picker === 'function') {
      picker(msgMad('Locura', 'Madness', 'Folie'),
        msgMad('Puedes lanzar ' + nameOf(card) + ' pagando ' + costStr + '.',
               'You may cast ' + nameOf(card) + ' for ' + costStr + '.',
               'Vous pouvez lancer ' + nameOf(card) + ' pour ' + costStr + '.'),
        [{ label: msgMad('Lanzar por ' + costStr, 'Cast for ' + costStr, 'Lancer pour ' + costStr) },
         { label: msgMad('No lanzar', 'Do not cast', 'Ne pas lancer') }],
        i => { if (i === 0) cast(); else decline(); },
        decline,
        (typeof cardImg === 'function' ? cardImg(card) : ''));
      return true;
    }
    cast();
    return true;
  }
  const discardMadBase = (typeof discardOne === 'function') ? discardOne : null;
  if (discardMadBase) {
    discardOne = function (P) {
      const nm = discardMadBase.apply(this, arguments);
      try { if (nm) tryMadness(P, nm); } catch (e) {}
      return nm;
    };
  }

  /* ============================================================
     interfaz: insignias en mano y campo
     ============================================================ */
  function moreAbilities(card) {
    const out = [];
    String(textOf(card) || '').split('\n').forEach(line => {
      const s = line.trim();
      if (!s || /^\[/.test(s)) return;
      const m = s.match(/^([^:]{1,90}):\s*(.+)$/);
      if (!m) return;
      const cost = m[1].trim(), eff = m[2].trim();
      const exhaust = /^exhaust/i.test(cost);
      if (!exhaust && !/^(adapt (?:\d+|X)|empower jace|proliferate|regenerate)/i.test(eff)) return;
      if (!/\{[^}]+\}/.test(cost) && !/pay \d+ life/i.test(cost)) return;
      const syms = cost.match(/\{[^}]+\}/g) || [];
      out.push({
        cost, eff, exhaust,
        mana: syms.filter(x => !/^\{[TQXS]\}$/i.test(x)).join(''),
        tap: /\{T\}/i.test(cost),
        life: +((cost.match(/pay (\d+) life/i) || [])[1] || 0)
      });
    });
    return out.slice(0, 4);
  }

  function canUseMore(P, perm, a) {
    if (a.exhaust && perm._exhausted) return false;
    if (a.tap && (perm.tapped || (isCrea(perm) && perm.summoning))) return false;
    if (a.life && P.life <= a.life) return false;
    if (a.mana && !canPay(P, COST0({ mana: a.mana }), 0)) return false;
    return true;
  }

  function useMore(P, perm, a) {
    if (!canUseMore(P, perm, a)) {
      if (P === G.you && typeof toast === 'function') toast(T('rm.needMana', { c: nameOf(perm) }));
      return false;
    }
    if (a.mana && !payMana(P, COST0({ mana: a.mana }), 0)) return false;
    if (a.tap) perm.tapped = true;
    if (a.life) P.life -= a.life;
    if (a.exhaust) perm._exhausted = true;
    log(T('rm.actUse', { c: nameOf(perm), a: a.cost }), who(P));
    try { applySpell(P, Object.assign({}, perm.card, { oracle: a.eff }), nameOf(perm), true); } catch (e) {}
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return true;
  }

  function makeBadge(cls, text, title, onClick) {
    const b = document.createElement('button');
    b.className = cls; b.type = 'button'; b.textContent = text; b.title = title;
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); onClick(); };
    return b;
  }

  function transformPermanent(P, perm) {
    if(!P||!perm||!perm.card)return false;
    const faces=perm.card.faces||[];
    if(faces.length<2)return false;
    perm._transformed=!perm._transformed;
    perm.face=perm._transformed?1:0;
    const face=perm._transformed?faces[1]:faces[0];
    if(!face)return false;
    const old=perm.card;
    perm.card=Object.assign({},old, {
      name:face.name||old.name,
      type:face.type||old.type,
      oracle:enText(face)||enText(old)||'',
      mana:face.mana||old.mana||'',
      cmc:face.cmc!=null?face.cmc:old.cmc,
      pow:face.pow!=null?face.pow:old.pow,
      tou:face.tou!=null?face.tou:old.tou,
      kw:(face.keywords||old.kw||[]).slice(),
      faces:old.faces
    });
    perm.pow=face.pow!=null?face.pow:(old.pow||0);
    perm.tou=face.tou!=null?face.tou:(old.tou||0);
    /* el tipo de la cara manda: la trasera puede ser criatura, tierra o aura */
    const faceType=String(face.type||old.type||'');
    perm.card.creature=/\bcreature\b/i.test(faceType);
    perm.card.land=/\bland\b/i.test(faceType);
    log(T('rm.transformDone',{c:nameOf(perm)})||((LANG==='en')?'Transforms: '+nameOf(perm):((LANG==='fr')?'Se transforme : '+nameOf(perm):perm._transformed?'Se transforma: '+nameOf(perm):'Cara frontal: '+nameOf(perm))),who(P));
    try{if(typeof applyTrigger==='function')applyTrigger(P,perm,'transform')}catch(e){}
    try{renderBoard()}catch(e){}
    return true;
  }

  function paintPerms() {
    const zone = document.getElementById('jYouBf');
    if (!zone || !G.you) return;
    zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => x.id === +el.dataset.perm);
      if (!perm || !perm.card) return;

      const abs = moreAbilities(perm.card);
      const any = abs.some(a => canUseMore(G.you, perm, a));
      let b = el.querySelector('.rm-act');
      if (any && !b) {
        b = makeBadge('rm-act', '✦', T('rm.ability'), () => {
          picker(T('rm.ability') + ' · ' + nameOf(perm), T('rm.actUse', { c: nameOf(perm), a: abs.map(a => a.cost).join(' / ') }),
            abs.map(a => ({ label: `${a.cost} — ${a.eff}`, dis: !canUseMore(G.you, perm, a), tip: a.eff })),
            i => useMore(G.you, perm, abs[i]), null, (typeof cardImg === 'function' ? cardImg(perm.card) : ''));
        });
        el.appendChild(b);
      } else if (!any && b) b.remove();

      /* tripular: vehículo que puede convertirse en criatura */
      let cr = el.querySelector('.rm-crew');
      if (canCrew(G.you, perm)) {
        if (!cr) {
          cr = makeBadge('rm-crew', '\u2699', T('rm.crew', { n: crewN(perm.card) }), () => doCrew(G.you, perm));
          el.appendChild(cr);
        }
      } else if (cr) cr.remove();

      let tr=el.querySelector('.rm-transform');
      if((perm.card.faces||[]).length>=2){
        if(!tr){
          tr=makeBadge('rm-transform','↻',T('rm.transform'),()=>transformPermanent(G.you,perm));
          el.appendChild(tr);
        }
      }else if(tr)tr.remove();

      const face = (perm.card.faces || [])[1];
      let p = el.querySelector('.rm-prep');
      if (face && perm._prep) {
        if (!p) {
          p = makeBadge('rm-prep', '✧', T('rm.prepared', { c: face.name || '' }), () => castPreparedCopy(G.you, perm));
          el.appendChild(p);
        }
      } else if (p) p.remove();
    });
    /* disturbio pendiente del rival: heurística silenciosa */
    (G.ai.bf || []).forEach(x => {
      if (!x._riot) return;
      const P_ = typeof pwOf === 'function' ? pwOf : (z => (z.pow || 0) + (z.a || 0) + (z.ctr || 0));
      if (P_(x) >= 3) { addC(x, 1); }
      else x.summoning = false;
      x._riot = false;
    });
  }

  function resolveRiot() {
    if (!G.you || G.over) return;
    const pending = (G.you.bf || []).filter(x => x._riot);
    if (!pending.length) return;
    if (G.turn !== 'you' || G._riotBusy) {
      if (G.turn !== 'you') pending.forEach(x => { addC(x, 1); x._riot = false; });
      return;
    }
    const x = pending[0];
    G._riotBusy = true;
    picker(T('rm.riot'), T('rm.riotSub', { c: nameOf(x) }),
      [{ label: T('rm.riotCounter') }, { label: T('rm.riotHaste') }],
      i => {
        G._riotBusy = false;
        if (i === 0) { addC(x, 1); }
        else x.summoning = false;
        log(T('rm.riotDone', { c: nameOf(x), w: T(i === 0 ? 'rm.riotCounter' : 'rm.riotHaste') }), who(G.you));
        x._riot = false;
        try { renderBoard(); } catch (e) {}
      },
      () => {
        G._riotBusy = false;
        addC(x, 1);
        x._riot = false;
        try { renderBoard(); } catch (e) {}
      }, (typeof cardImg === 'function' ? cardImg(x.card) : ''));
  }

  /* El clic humano no pasa por `playFromHand`: el tablero llama a un `castFromHand`
     interno que se salta las capas. Reenganchamos el clic solo para las cartas que
     esta capa resuelve (partidas y estímulo); el resto sigue por su camino de siempre. */
  function handTapOwn(i) {
    const nm = (G.you.hand || [])[i];
    const card = nm ? cardOf2(nm) : null;
    if (!card) return false;
    if (isSplit(card)) { playFromHand(G.you, i, false); return true; }
    /* sobrecargar: el clic humano pasa por aquí para poder ofrecer el coste alternativo */
    if (overloadCostStr(card) && canPay(G.you, manaCost(overloadCostStr(card)), 0)) {
      playFromHand(G.you, i, false); return true;
    }
    const km = low(textOf(card)).match(/(?:^|\n)\s*kicker ((?:\{[^}]+\})+)/i);
    if (km) {
      const behold = /as an additional cost to cast[^.]*behold a jace/i.test(low(textOf(card))) && !hasJace(G.you) ? manaCost('{1}') : null;
      const total = mergeCosts(mergeCosts(costOf(card), behold), manaCost(km[1]));
      if (canPay(G.you, total, 0)) { playFromHand(G.you, i, false); return true; }
    }
    return false;
  }

  function paintHand() {
    const box = document.getElementById('jYouHand');
    if (!box || !G.you) return;
    box.querySelectorAll('.hcard').forEach(el => {
      const nm = el.dataset.nm;
      const card = nm ? cardOf2(nm) : null;
      /* reenganche del clic (después de bindBoardEvents) */
      const cur = el.onclick;
      if (cur && cur !== el._rmWrapped) {
        el._rmWrapped = function (ev) {
          if (G.turn === 'you' && !G.over && G.phase !== 'combat' && handTapOwn(+el.dataset.hand)) return;
          return cur.call(el, ev);
        };
        el.onclick = el._rmWrapped;
      }
      const m = card ? textOf(card).match(/cycling ((?:\{[^}]+\})+)/i) : null;
      let b = el.querySelector('.rm-cyc');
      if (m && G.turn === 'you' && !G.over && G.phase !== 'combat') {
        if (!b) {
          const idx = +el.dataset.hand;
          b = makeBadge('rm-cyc', '↻', T('rm.cycleBtn', { cost: m[1] }), () => cycleCard(G.you, idx, nm));
          el.appendChild(b);
        }
      } else if (b) b.remove();
      const si = card ? suspendInfo(card) : null;
      let sb = el.querySelector('.rm-sus');
      if (si && G.turn === 'you' && !G.over && G.phase !== 'combat') {
        if (!sb) {
          const idx = +el.dataset.hand;
          sb = makeBadge('rm-sus', '\u23f3', T('rm.suspendBtn', { cost: si.mana, n: si.n }), () => suspendCard(G.you, idx, nm));
          el.appendChild(sb);
        }
      } else if (sb) sb.remove();
    });
  }

  function paintMore() {
    try {
      paintPerms();
      paintHand();
      resolveRiot();
    } catch (e) {}
  }

  const rbBase = (typeof renderBoard === 'function') ? renderBoard : null;
  if (rbBase) {
    renderBoard = function () {
      const r = rbBase.apply(this, arguments);
      paintMore();
      return r;
    };
  }

  /* Disparadores «whenever another [type] you control enters» que crean fichas
     (Lathliss, etc.): se disparan para los demás permanentes cuando entra una
     criatura que cumple el filtro. Solo fichas, para no duplicar capas ya
     existentes (vida, Mentor, Alliance). */
  if (typeof applyTrigger === 'function') {
    const anotherEnterBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = anotherEnterBase.apply(this, arguments);
      if (P && perm && kind === 'etb' && isCrea(perm)) {
        (P.bf || []).forEach(src => {
          if (!src || src === perm || !src.card) return;
          const o = String(textOf(src.card) || '').replace(/\n/g, ' ');
          o.split(/\.\s+/).forEach(sRaw => {
            const s = sRaw.trim();
            const m = s.match(/whenever another (nontoken )?([a-z ]+?) you control enters(?: the battlefield)?(?: under your control)?,?\s*(.+)$/i);
            if (!m) return;
            const needNontoken = !!m[1];
            const typeFilter = String(m[2] || '').trim().toLowerCase();
            const effect = String(m[3] || '').trim();
            if (!effect || !/create [^.]* token/i.test(effect)) return;
            if (needNontoken && perm.token) return;
            if (typeFilter && typeFilter !== 'creature' && typeFilter !== 'creatures') {
              const typeLine = String((perm.card && perm.card.type) || '').toLowerCase();
              if (typeLine.indexOf(typeFilter) < 0) return;
            }
            try { applySpell(P, Object.assign({}, src.card, { oracle: effect }), nameOf(src), true, src); } catch (e) {}
          });
        });
      }
      return r;
    };
  }

  /* Alliance y battalion: disparadores por entrada y número de atacantes. */
  if (typeof applyTrigger === 'function') {
    const allianceBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = allianceBase.apply(this, arguments);
      if (P && perm && kind === 'etb' && isCrea(perm)) {
        (P.bf||[]).forEach(src=>{
          if(!src||src===perm||!src.card)return;
          const o=textOf(src.card);
          if(!/alliance/i.test(o))return;
          String(o).replace(/\n/g,' ').split(/\.\s+/).filter(s=>/alliance/i.test(s)).forEach(s=>{
            const eff=s.replace(/^alliance\s*[—:-]?\s*/i,'');
            /* el efecto es de `src`: se pasa para que «this creature» sea suya */
            try{applySpell(P,Object.assign({},src.card,{oracle:eff}),nameOf(src),true,src)}catch(e){}
          });
        });
      }
      return r;
    };
  }
  if (typeof attackTriggers === 'function') {
    const battalionBase=attackTriggers;
    attackTriggers=function(P){
      const r=battalionBase.apply(this,arguments);
      if(!P)return r;
      const attackers=(P.bf||[]).filter(x=>isCrea(x)&&x.tapped);
      if(attackers.length<3)return r;
      (P.bf||[]).forEach(src=>{
        if(!src||!src.card)return;
        const o=textOf(src.card);
        if(!/battalion/i.test(o))return;
        String(o).replace(/\n/g,' ').split(/\.\s+/).filter(s=>/battalion/i.test(s)).forEach(s=>{
          const eff=s.replace(/^battalion\s*[—:-]?\s*/i,'');
          try{applySpell(P,Object.assign({},src.card,{oracle:eff}),nameOf(src),true,src)}catch(e){}
        });
      });
      return r;
    };
  }
  if (typeof playFromHand === 'function') {
    const legendaryBase=playFromHand;
    playFromHand=function(P,idx,asCommander){
      if(P===G.you&&!G.over){
        const name=P.hand&&P.hand[idx];
        const card=name?cardOf2(name):null;
        if(card&&/legendary sorcery/i.test(textOf(card))){
          const ok=(P.bf||[]).some(x=>x.card&&(/legendary/i.test(String(x.card.type||''))||isPW(x.card)));
          if(!ok){if(typeof toast==='function')toast('Conjuro legendario: controla un permanente legendario o un planeswalker.');return false}
        }
      }
      return legendaryBase.apply(this,arguments);
    };
  }

  /* la vida al empezar cada turno, para el espectáculo */
  if (typeof untapAll === 'function') {
    const untapBase = untapAll;
    untapAll = function (P) {
      const r = untapBase.apply(this, arguments);
      try {
        (P && P.bf ? P.bf : []).forEach(x => {
          if (!x._exerted) return;
          if (x._exertedTapped) x.tapped = true;
          x._exerted = false;
          x._exertedTapped = false;
        });
      } catch (e) {}
      try { if (G.you && G.ai) G._lifeMark = { you: G.you.life, ai: G.ai.life }; } catch (e) {}
      try { uncrewAll(); } catch (e) {}
      try {
        [G.you, G.ai].forEach(Q => { if (Q) (Q.bf || []).forEach(x => { x._regen = false; }); });
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     capa 3 · palabras clave de resolución y de combate
     ------------------------------------------------------------
     cascada · evolucionar · fabricar · sed de sangre · poblar
     dragar · escarbar · escapar · sobrecargar · bushido
     aflicción · entrenamiento · exaltado · grito de guerra · melé
     renombre · ingerir · indestructible… y día/noche.
     ============================================================ */

  /* ---------- poblar ---------- */
  function doPopulate(P) {
    const toks = (P.bf || []).filter(x => x && x.token && x.card && isCrea(x));
    if (!toks.length) return false;
    const src = toks.sort((a, b) => ((b.pow || 0) + (b.a || 0)) - ((a.pow || 0) + (a.a || 0)))[0];
    const c = src.card;
    spawnToken(P, {
      name: c.tok || 'Token', creature: true, cols: (c.colors || []).slice(),
      pt: { p: c.pow || 0, t: c.tou || 0 }, kw: (c.kw || []).slice()
    });
    log(T('rm.populate', { t: nameOf(src) }), who(P));
    return true;
  }

  /* ---------- cascada ---------- */
  function doCascade(P, card) {
    const cap = Number(card.cmc != null ? card.cmc : 0) || totalOf(COST0(card) || {});
    const parked = [];
    let found = null;
    while ((P.lib || []).length) {
      const nm = P.lib.shift();
      const c = cardOf2(nm);
      if (c && !c.land && (Number(c.cmc) || 0) < cap) { found = nm; break; }
      parked.push(nm);
    }
    /* las cartas no lanzadas van al fondo (el orden exacto es aleatorio) */
    parked.forEach(nm => P.lib.push(nm));
    if (!found) { log(T('rm.cascadeNone'), who(P)); return false; }
    const fc = cardOf2(found);
    P.hand.push(found);
    const idx = P.hand.length - 1;
    const prev = FREE;
    FREE = low(found);
    try { playFromHand(P, idx, false); } finally { FREE = prev; }
    log(T('rm.cascadeCast', { c: nameOf(fc) }), who(P));
    return true;
  }

  /* ---------- dragar y escarbar ---------- */
  function dredgeN(card) {
    const m = textOf(card).match(/\bdredge (\d+)/i);
    return m ? +m[1] : 0;
  }
  function scavengeCost(card) {
    const m = textOf(card).match(/\bscavenge\s*[\u2014:\u2013-]?\s*((?:\{[^}]+\})+)/i);
    return m ? m[1] : null;
  }
  function doDredge(P, nm) {
    const card = cardOf2(nm);
    const n = card ? dredgeN(card) : 0;
    if (!n) return false;
    for (let i = 0; i < n && (P.lib || []).length; i++) P.gy.push(P.lib.shift());
    const gi = (P.gy || []).findIndex(x => low(x) === low(nm));
    if (gi < 0) return false;
    P.hand.push(P.gy.splice(gi, 1)[0]);
    log(T('rm.dredgeDone', { n, c: nameOf(card) }), who(P));
    try { renderBoard(); } catch (e) {}
    return true;
  }
  function doScavenge(P, nm, costStr) {
    const card = cardOf2(nm);
    if (!card) return false;
    const cost = manaCost(costStr);
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.needMana', { c: nameOf(card) })); return false; }
    const gi = (P.gy || []).findIndex(x => low(x) === low(nm));
    if (gi < 0) return false;
    const tg = (P.bf || []).filter(isCrea).sort((a, b) => ((b.pow || 0) + (b.a || 0)) - ((a.pow || 0) + (a.a || 0)))[0];
    if (!tg) return false;
    payMana(P, cost, 0);
    P.gy.splice(gi, 1);
    P.exile.push(nm);
    const n = Math.max(1, Number(card.pow) || 0);
    addC(tg, n);
    log(T('rm.scavengeDone', { c: nameOf(card), n, t: nameOf(tg) }), who(P));
    try { renderBoard(); } catch (e) {}
    return true;
  }
  function gyActions(card) {
    const out = [];
    const d = dredgeN(card), s = scavengeCost(card);
    if (d) out.push({ label: T('rm.dredge', { n: d }), run: () => doDredge(G.you, card.name) });
    if (s) out.push({ label: T('rm.scavenge', { cost: s }), run: () => doScavenge(G.you, card.name, s) });
    return out;
  }

  /* ---------- sobrecargar ---------- */
  function overloadCostStr(card) {
    const m = textOf(card).match(/\boverload\s*[\u2014:\u2013-]?\s*((?:\{[^}]+\})+)/i);
    return m ? m[1] : null;
  }
  function castOverload(P, idx, costStr) {
    const nm = (P.hand || [])[idx];
    const card = nm ? cardOf2(nm) : null;
    if (!card) return false;
    const cost = manaCost(costStr);
    if (!canPay(P, cost, 0)) { if (P === G.you && typeof toast === 'function') toast(T('rm.needMana', { c: nameOf(card) })); return false; }
    payMana(P, cost, 0);
    P.hand.splice(idx, 1);
    const oracle = textOf(card)
      .replace(/\boverload\s*[^\n]*/i, '')
      .replace(/\btarget creature\b/gi, 'all creatures')
      .replace(/\btarget permanent\b/gi, 'all permanents')
      .replace(/\btarget opponent\b/gi, 'each opponent')
      .replace(/\btarget player\b/gi, 'each player')
      .replace(/\btarget artifact\b/gi, 'each artifact');
    log(T('rm.overloadDone', { c: nameOf(card) }), who(P));
    try { applySpell(P, Object.assign({}, card, { oracle, faces: [] }), nameOf(card)); } catch (e) {}
    P.gy.push(card.name || nm);
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return true;
  }
  const playOverloadBase = playFromHand;
  playFromHand = function (P, idx, asCommander) {
    try {
      if (!P || asCommander || idx < 0 || !(P.hand || [])[idx]) return playOverloadBase.apply(this, arguments);
      const card = cardOf2(P.hand[idx]);
      const costStr = card ? overloadCostStr(card) : null;
      if (costStr && /instant|sorcery/i.test(String(card.type || ''))) {
        const oc = manaCost(costStr);
        const many = (foeOf(P).bf || []).filter(isCrea).length >= 2;
        if (canPay(P, oc, 0) && many) {
          if (P === G.you && G.turn === 'you' && !autoPilot()) {
            if (G._overBusy) return false;
            G._overBusy = true;
            picker(T('rm.overload'), T('rm.overloadSub', { c: nameOf(card), cost: costStr }),
              [{ label: T('rm.overloadYes', { cost: costStr }) }, { label: T('rm.overloadNo') }],
              i => {
                G._overBusy = false;
                if (G.turn !== 'you' || G.over) return;
                if (i === 0) castOverload(P, idx, costStr);
                else playOverloadBase.apply(null, [P, idx, asCommander]);
              },
              () => {
                G._overBusy = false;
                if (G.turn !== 'you' || G.over) return;
                playOverloadBase.apply(null, [P, idx, asCommander]);
              }, (typeof cardImg === 'function' ? cardImg(card) : ''));
            return true;
          }
          if (P !== G.you) return castOverload(P, idx, costStr);
        }
      }
    } catch (e) {}
    return playOverloadBase.apply(this, arguments);
  };

  /* ---------- entradas: evolucionar, fabricar, sed de sangre ---------- */
  if (typeof applyTrigger === 'function') {
    const etbMoreBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      try {
        if (P && perm && perm.card && kind === 'etb') {
          const o = textOf(perm.card);
          /* evolucionar: las criaturas propias con la palabra clave miran a la que entra */
          if (isCrea(perm)) {
            (P.bf || []).forEach(src => {
              if (!src || src === perm || !src.card || !isCrea(src)) return;
              if (!/\bevolve\b/i.test(textOf(src.card))) return;
              const P_ = typeof pwOf === 'function' ? pwOf : (z => (z.pow || 0) + (z.a || 0) + (z.ctr || 0));
              const T_ = typeof thOf === 'function' ? thOf : (z => (z.tou || 0) + (z.b || 0) + (z.ctr || 0));
              if (P_(perm) > P_(src) || T_(perm) > T_(src)) {
                addC(src, 1);
                log(T('rm.evolve', { c: nameOf(src) }), who(P));
              }
            });
          }
          /* fabricar: contadores o servos */
          const fa = o.match(/\bfabricate (\d+)/i);
          if (fa) {
            const n = Math.max(0, +fa[1]);
            const servos = () => {
              for (let i = 0; i < n; i++) spawnToken(P, { name: 'Servo', creature: true, cols: [], pt: { p: 1, t: 1 }, kw: [] });
              log(T('rm.fabricate', { n, c: nameOf(perm) }), who(P));
              try { renderBoard(); } catch (e) {}
            };
            const ctr = () => {
              addC(perm, n);
              log(T('rm.fabricate', { n, c: nameOf(perm) }), who(P));
              try { renderBoard(); } catch (e) {}
            };
            if (P === G.you && G.turn === 'you' && !autoPilot()) {
              picker(T('rm.fabricatePick'), T('rm.fabricateSub', { c: nameOf(perm), n }),
                [{ label: T('rm.fabricateCtr', { n }) }, { label: T('rm.fabricateServo', { n }) }],
                i => { if (i === 0) ctr(); else servos(); }, null,
                (typeof cardImg === 'function' ? cardImg(perm.card) : ''));
            } else if ((perm.pow || 0) >= 3) ctr(); else servos();
          }
          /* sed de sangre: si el rival perdió vida este turno, entra con contadores */
          const bl = o.match(/\bbloodthirst (\d+)/i);
          if (bl) {
            const foe = foeOf(P), mark = G._lifeMark;
            const key = foe === G.you ? 'you' : 'ai';
            const hurt = !!(mark && foe && typeof mark[key] === 'number' && foe.life < mark[key]);
            if (hurt) {
              addC(perm, +bl[1]);
              log(T('rm.bloodthirst', { c: nameOf(perm), n: +bl[1] }), who(P));
            }
          }
        }
      } catch (e) {}
      return etbMoreBase.apply(this, arguments);
    };
  }

  /* ---------- indestructible… no: undying y persist ---------- */
  if (typeof diesTrigger === 'function') {
    const diesMoreBase = diesTrigger;
    diesTrigger = function (P, x) {
      try {
        if (P && x && x.card && x.card.creature && !x.token) {
          const o = textOf(x.card);
          /* CR 702.94/702.79: vuelven solo si no tienen el contador contrario */
          const und = /\bundying\b/i.test(o) && !((x.ctr || 0) > 0);
          const per = /\bpersist\b/i.test(o) && !((x.mctr || 0) > 0);
          if (und || per) {
            const np = instantiate(x.card.name, false, P.deck);
            if (np) {
              np.summoning = false;
              if (und) { addC(np, 1); }
              else { np.pow = Math.max(0, (np.pow || 0) - 1); np.tou = Math.max(0, (np.tou || 0) - 1); np._minus = (np._minus || 0) + 1; }
              P.bf.push(np);
              try { applyTrigger(P, np, 'etb'); } catch (e) {}
              log(T(und ? 'rm.undying' : 'rm.persist', { c: nameOf(x) }), who(P));
              try { renderBoard(); } catch (e) {}
            }
          }
        }
      } catch (e) {}
      return diesMoreBase.apply(this, arguments);
    };
  }

  /* ---------- combate: bushido, aflicción, renombre, ingerir ---------- */
  if (typeof resolveCombat === 'function') {
    const combatMoreBase = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      let hits = [];
      try {
        const list = (attackers || []).filter(a => a && a.card);
        list.forEach(a => {
          const o = textOf(a.card);
          const ids = [].concat((blocks && blocks[a.id] != null) ? blocks[a.id] : []);
          const bs = ids.map(id => defP.bf.find(x => x.id === id)).filter(Boolean);
          const bm = o.match(/\bbushido (\d+)/i);
          if (bm && bs.length) {
            /* bushido: +N/+N hasta el final del turno, no un contador */
            a.a = (a.a || 0) + (+bm[1]); a.b = (a.b || 0) + (+bm[1]);
            a.tempBoost = (a.tempBoost || 0) + (+bm[1]);
            log(T('rm.bushido', { c: nameOf(a), n: +bm[1] }), who(atkP));
          }
          const af = o.match(/\bafflict (\d+)/i);
          if (af && bs.length) {
            defP.life -= +af[1];
            log(T('rm.afflict', { p: defP.name || '', n: +af[1] }), who(atkP));
          }
        });
        hits = list.filter(a => {
          const ids = [].concat((blocks && blocks[a.id] != null) ? blocks[a.id] : []);
          const bs = ids.map(id => defP.bf.find(x => x.id === id)).filter(Boolean);
          return !bs.length && ((a.pow || 0) + (a.a || 0)) > 0;
        });
      } catch (e) {}
      const r = combatMoreBase.apply(this, arguments);
      try {
        hits.forEach(a => {
          if (!(atkP.bf || []).includes(a)) return;
          const o = textOf(a.card);
          const rn = o.match(/\brenown (\d+)/i);
          if (rn && !a._renowned) {
            a._renowned = true;
            addC(a, +rn[1]);
            log(T('rm.renown', { c: nameOf(a), n: +rn[1] }), who(atkP));
          }
          if (/\bingest\b/i.test(o) && (defP.lib || []).length) {
            const nm = defP.lib.shift();
            defP.exile.push(nm);
            log(T('rm.ingest', { p: defP.name || '' }), who(atkP));
          }
        });
      } catch (e) {}
      return r;
    };
  }

  /* ---------- ataque: entrenamiento, exaltado, grito de guerra y melé ---------- */
  if (typeof attackTriggers === 'function') {
    const atkMoreBase = attackTriggers;
    attackTriggers = function (P) {
      const r = atkMoreBase.apply(this, arguments);
      try {
        if (!P) return r;
        const atks = (P.bf || []).filter(x => isCrea(x) && x.tapped);
        if (!atks.length) return r;
        atks.forEach(a => {
          if (!/\btraining\b/i.test(textOf(a.card))) return;
          const P_ = typeof pwOf === 'function' ? pwOf : (z => (z.pow || 0) + (z.a || 0) + (z.ctr || 0));
          if (atks.some(b => b !== a && P_(b) > P_(a))) {
            addC(a, 1);
            log(T('rm.training', { c: nameOf(a) }), who(P));
          }
        });
        atks.forEach(a => {
          if (!/\bbattle cry\b/i.test(textOf(a.card))) return;
          atks.filter(b => b !== a).forEach(b => { b.a = (b.a || 0) + 1; });
          log(T('rm.battlecry'), who(P));
        });
        atks.forEach(a => {
          if (!/\bmelee\b/i.test(textOf(a.card))) return;
          /* melé: +1/+1 hasta el final del turno, así que es un pump */
          a.a = (a.a || 0) + 1; a.b = (a.b || 0) + 1;
          a.tempBoost = (a.tempBoost || 0) + 1;
        });
        if (atks.length === 1) {
          (P.bf || []).forEach(src => {
            if (!src.card || src === atks[0] || !/\bexalted\b/i.test(textOf(src.card))) return;
            atks[0].a = (atks[0].a || 0) + 1; atks[0].b = (atks[0].b || 0) + 1;
            log(T('rm.exalted', { c: nameOf(atks[0]) }), who(P));
          });
        }
      } catch (e) {}
      return r;
    };
  }

  /* ---------- acciones del cementerio (dragar, escarbar) ---------- */
  if (typeof showPile === 'function') {
    const pileMoreBase = showPile;
    showPile = function (title, names, owner) {
      const r = pileMoreBase.apply(this, arguments);
      try {
        if (owner !== 'you' || typeof document === 'undefined' || !G.you) return r;
        const box = document.getElementById('jPileView');
        if (!box) return r;
        box.querySelectorAll('.bcard[data-nm]').forEach(el => {
          if (el.querySelector('.rm-gy2')) return;
          const nm = el.dataset.nm;
          const card = cardOf2(nm);
          const acts = card ? gyActions(card) : [];
          if (!acts.length) return;
          const b = makeBadge('rm-gy2', '\u2699', T('rm.gyActs'), () => {
            if (acts.length === 1) { box.classList.remove('on'); acts[0].run(); return; }
            picker(T('rm.gyActs'), nameOf(card), acts.map(a => ({ label: a.label })), i => {
              box.classList.remove('on');
              acts[i].run();
            }, null, (typeof cardImg === 'function' ? cardImg(card) : ''));
          });
          el.appendChild(b);
        });
      } catch (e) {}
      return r;
    };
  }

  /* ---------- día y noche (daybound / nightbound) ---------- */
  function isDayNight(perm) {
    if (!perm || !perm.card) return false;
    const faces = perm.card.faces || [];
    const txt = enText(perm.card) + ' ' + faces.map(f => enText(f)).join(' ');
    return /\bdaybound\b|\bnightbound\b/i.test(txt);
  }
  function applyNightState() {
    [G.you, G.ai].forEach(P => {
      if (!P) return;
      (P.bf || []).forEach(x => {
        if (!isDayNight(x)) return;
        if (!!G._night === !!x._transformed) return;
        try { transformPermanent(P, x); } catch (e) {}
      });
    });
  }
  if (typeof untapAll === 'function') {
    const untapMoreBase = untapAll;
    untapAll = function (P) {
      try {
        if (G._spellCount != null) {
          if (G._spellCount === 0 && G._night) { G._night = false; log(T('rm.day'), 'sys'); }
          else if (G._spellCount >= 2 && !G._night) { G._night = true; log(T('rm.night'), 'sys'); }
        }
        G._spellCount = 0;
        /* normaliza cada permanente con día/noche al estado actual */
        applyNightState();
      } catch (e) {}
      return untapMoreBase.apply(this, arguments);
    };
  }

  /* ---------- una carta lanzada desde el cementerio sale exiliada ---------- */
  if (typeof killPermanent === 'function') {
    const killBase = killPermanent;
    killPermanent = function (P, perm) {
      const fromGy = !!(perm && perm._fromGy);
      const r = killBase.apply(this, arguments);
      try {
        if (fromGy && P && perm.card && perm.card.name) {
          const nm = low(perm.card.name);
          const gi = (P.gy || []).map(x => low(x)).lastIndexOf(nm);
          if (gi >= 0) {
            P.gy.splice(gi, 1);
            (P.exile = P.exile || []).push(perm.card.name);
          }
        }
      } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_MORE = {
    version: VERSION,
    amass: doAmass, proliferate: doProliferate, adapt: doAdapt, empower: doEmpower,
    spectacleCost, spectacleOK, hasJace, cycleCard, castPreparedCopy, withConvoke,
    moreAbilities, canUseMore, useMore, resolveRiot, undergrowth, stripKicked, keepKicked,
    surveilPayoff: window.__surveilPayoff,
    isSplit, splitFaces, castSplit, castFromGrave, flashbackInfo, cleanGyText,
    handleRegenerate, crewN, canCrew, doCrew, uncrewAll, transformPermanent,
    doCascade, doPopulate, dredgeN, doDredge, scavengeCost, doScavenge, gyActions,
    overloadCostStr, castOverload, isDayNight, applyNightState
  };
})();
