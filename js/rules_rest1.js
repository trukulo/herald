/* ============================================================
   rules-rest1 · segundo lote de reglas de Forge (resto de sets)
   ------------------------------------------------------------
   Mecánicas de este lote:
     1.  Devoid: la carta es incolora aunque su identidad de color
         siga teniendo los símbolos de maná.
     2.  Skulk: no puede ser bloqueada por criaturas de mayor poder.
     3.  Decayed: no bloquea y se sacrifica al final del combate.
     4.  Celebration: dos o más permanentes no tierra entraron bajo tu
         control este turno; condición, estáticos y disparos sencillos.
     5.  Ascend: obtienes la bendición de la ciudad con 10+ permanentes
         y la conservas el resto de la partida.
     6.  Enrage: al recibir daño una criatura con enrage, su efecto.
     7.  Mobilize: al atacar crea N fichas 1/1 rojas Warrior giradas y
         atacando; se sacrifican al inicio del siguiente paso final.
     8.  Start your engines! / max speed: velocidad 0→4, sube una vez
         por turno propio cuando un rival pierde vida; cláusulas «Max
         speed —» activas solo con velocidad 4.
     9.  Saddle: girar criaturas propias con poder total ≥ N para que
         el Mount quede ensillado hasta el final del turno.
    10.  Teamwork: coste adicional opcional; girar criaturas con poder
         total ≥ N; el hechizo sabe si se pagó con teamwork.
    11.  Delve: exiliar cartas del cementerio al lanzar; cada una paga {1}.
    12.  Station: girar otra criatura propia para poner contadores de
         carga igual a su poder; umbrales N+ activan texto y criatura.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Enrage exige que la criatura siga viva tras el daño y resuelve
       los efectos más frecuentes con heurísticas de objetivo.
     - Mobilize sacrifica las fichas al empezar el turno siguiente
       (el puente END_TURN_HOOKS no tiene un paso final exacto).
     - Saddle/Station tienen botón y selector para el jugador humano;
       la IA no activa Station por sí sola (Saddle se resuelve en los
       disparos «while saddled» cuando ya está ensillado).
     - Teamwork con frases «instead» muy irregulares se reescribe con
       reglas generales; se anotan los casos no cubiertos.
     - Delve de Teval se aplica a hechizos propios; Soulflayer copia
       palabras clave de las cartas exiliadas.
     - Station: los disparos de umbral se activan por texto activo; las
       habilidades activadas de umbral inactivo se bloquean.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;
  if (typeof window !== 'undefined' && window.REST1) return;

  const VERSION = 'rules-rest1 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = c => String((c && (c.oracle || c.en || c.oracle_en || c.text)) || '');
  const nameOf = x => {
    try { return typeof cardName === 'function' ? cardName(x && x.card ? x.card : x) : ((x && (x.name || (x.card && x.card.name))) || ''); }
    catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; }
  };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, w) => { try { if (typeof logLine === 'function') logLine(s, w); } catch (e) {} };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const ownerOf = x => {
    if (!G) return null;
    if (G.you && (G.you.bf || []).indexOf(x) >= 0) return G.you;
    if (G.ai && (G.ai.bf || []).indexOf(x) >= 0) return G.ai;
    try { if (typeof ownerOfPerm === 'function') return ownerOfPerm(x); } catch (e) {}
    return null;
  };
  const isCrea = x => {
    try { return typeof isCreature === 'function' ? isCreature(x) : !!(x && x.card && x.card.creature && !x.card.land); }
    catch (e) { return !!(x && x.card && x.card.creature && !x.card.land); }
  };
  const isLand = x => !!(x && ((x.card && x.card.land) || /\bland\b/i.test(String((x.card && (x.card.type || x.card.type_line)) || ''))));
  const pwX = x => { try { return typeof pwOf === 'function' ? pwOf(x) : (Number(x && x.pow) + Number(x && x.a) + Number(x && x.ctr) || 0); } catch (e) { return Number(x && x.pow) || 0; } };
  const thX = x => { try { return typeof thOf === 'function' ? thOf(x) : (Number(x && x.tou) + Number(x && x.b) + Number(x && x.ctr) || 0); } catch (e) { return Number(x && x.tou) || 0; } };
  const cardOfN = n => { try { return typeof cardOfSafe === 'function' ? cardOfSafe(n) : (typeof cardOf === 'function' ? cardOf(n) : null); } catch (e) { return null; } };
  const addCtr = (x, n) => { try { if (typeof addCtr === 'function') return addCtr(x, n); } catch (e) {} if (x) x.ctr = (x.ctr || 0) + (Number(n) || 0); return x; };
  const spawnTokenRest = (P, spec) => {
    try { if (typeof spawnToken === 'function') return spawnToken(P, spec); } catch (e) {}
    if (!P) return null;
    const card = { name: spec.name, type: 'Token ' + (spec.creature ? 'Creature' : 'Artifact') + ' — ' + spec.name, creature: !!spec.creature, colors: (spec.cols || []).slice(), ci: [], kw: (spec.kw || []).slice(), oracle: '', pow: spec.pt ? spec.pt.p : 0, tou: spec.pt ? spec.pt.t : 0 };
    const perm = { id: (G._restGid = (G._restGid || 500000) + 1), name: spec.name, card, tapped: !!spec.tapped, pow: card.pow, tou: card.tou, a: 0, b: 0, ctr: 0, token: true };
    P.bf.push(perm);
    return perm;
  };
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => (/^\d+$/.test(low(w)) ? Number(w) : (NUM[low(w)] || 1));
  const kwOn = (x, k) => {
    if (!x || !x.card) return false;
    const want = low(k);
    if ((x.card.kw || []).map(low).indexOf(want) >= 0) return true;
    if ((x._restKw || []).map(low).indexOf(want) >= 0) return true;
    try { if (typeof hasKw === 'function' && hasKw(x, want)) return true; } catch (e) {}
    return false;
  };
  const addKw = (x, k) => {
    if (!x) return;
    x._restKw = x._restKw || [];
    if (x._restKw.map(low).indexOf(low(k)) < 0) x._restKw.push(low(k));
  };
  const pump = (x, p, t) => {
    if (!x) return;
    x.a = (x.a || 0) + (Number(p) || 0);
    x.b = (x.b || 0) + (Number(t) || 0);
    x.tempBoostP = (x.tempBoostP || 0) + (Number(p) || 0);
    x.tempBoostT = (x.tempBoostT || 0) + (Number(t) || 0);
  };
  const drawN = (P, n) => {
    try {
      if (typeof drawCards === 'function') { drawCards(P, n); return; }
      if (typeof draw === 'function') { draw(P, n); return; }
    } catch (e) {}
    for (let i = 0; i < n; i++) {
      if (!P || !(P.lib || []).length) break;
      P.hand = P.hand || []; P.hand.push(P.lib.shift());
    }
  };
  const gainLife = (P, n) => {
    try { if (window.RULES && typeof window.RULES.gainLife === 'function') { window.RULES.gainLife(P, n); return; } } catch (e) {}
    if (P) P.life = (P.life || 0) + n;
  };
  const spellEffect = (P, eff, srcName) => {
    const e = String(eff || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!e) return false;
    try { return aplBase(P, { name: srcName || '', oracle: e, en: e, oracle_en: e }, srcName || '', true); }
    catch (err) { return false; }
  };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es || {}, {
        'r1.speed': 'Velocidad {n}/4', 'r1.maxSpeed': 'Velocidad máxima',
        'r1.startEngines': '{c}: empieza la velocidad a 1.',
        'r1.speedUp': 'Velocidad sube a {n}.', 'r1.city': 'Bendición de la ciudad obtenida.',
        'r1.enrage': 'Enrage de {c}: {e}', 'r1.mobilize': 'Mobilize: {n} ficha(s) Warrior atacando.',
        'r1.saddle': '{c}: ensillado.', 'r1.saddleSub': 'Gira criaturas propias con poder total {n} o más.',
        'r1.station': '{c}: Estación; +{n} contadores de carga.',
        'r1.stationSub': 'Gira otra criatura tuya: pon contadores de carga igual a su poder.',
        'r1.teamwork': 'Teamwork {n}', 'r1.teamworkSub': 'Puedes girar criaturas propias con poder total {n} o más.',
        'r1.delve': 'Delve', 'r1.delveSub': 'Exilia cartas de tu cementerio: cada una paga {1}.',
        'r1.totalPower': 'Poder total', 'r1.totalExile': 'Exiliadas: {n}', 'r1.charge': 'Carga'
      });
      Object.assign(I18N.en || {}, {
        'r1.speed': 'Speed {n}/4', 'r1.maxSpeed': 'Max speed',
        'r1.startEngines': '{c}: speed starts at 1.',
        'r1.speedUp': 'Speed rises to {n}.', 'r1.city': 'You get the city\'s blessing.',
        'r1.enrage': 'Enrage of {c}: {e}', 'r1.mobilize': 'Mobilize: {n} attacking Warrior token(s).',
        'r1.saddle': '{c}: saddled.', 'r1.saddleSub': 'Tap creatures you control with total power {n} or more.',
        'r1.station': '{c}: Station; +{n} charge counters.',
        'r1.stationSub': 'Tap another creature you control: put charge counters equal to its power.',
        'r1.teamwork': 'Teamwork {n}', 'r1.teamworkSub': 'You may tap creatures you control with total power {n} or more.',
        'r1.delve': 'Delve', 'r1.delveSub': 'Exile cards from your graveyard: each pays for {1}.',
        'r1.totalPower': 'Total power', 'r1.totalExile': 'Exiled: {n}', 'r1.charge': 'Charge'
      });
      Object.assign(I18N.fr || {}, {
        'r1.speed': 'Vitesse {n}/4', 'r1.maxSpeed': 'Vitesse maximale',
        'r1.startEngines': '{c} : la vitesse démarre à 1.',
        'r1.speedUp': 'La vitesse monte à {n}.', 'r1.city': 'Vous obtenez la bénédiction de la cité.',
        'r1.enrage': 'Rage de {c} : {e}', 'r1.mobilize': 'Mobilisation : {n} jeton(s) Guerrier attaquant(s).',
        'r1.saddle': '{c} : sellé.', 'r1.saddleSub': 'Engagez des créatures avec une force totale de {n} ou plus.',
        'r1.station': '{c} : Station ; +{n} marqueurs de charge.',
        'r1.stationSub': 'Engagez une autre créature : marqueurs de charge égaux à sa force.',
        'r1.teamwork': 'Travail d\'équipe {n}', 'r1.teamworkSub': 'Vous pouvez engager des créatures avec une force totale de {n} ou plus.',
        'r1.delve': 'Fouille', 'r1.delveSub': 'Exilez des cartes de votre cimetière : chacune paie {1}.',
        'r1.totalPower': 'Force totale', 'r1.totalExile': 'Exilées : {n}', 'r1.charge': 'Charge'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · DEVOID
     ============================================================ */
  function hasDevoid(card) {
    if (!card) return false;
    if (card.devoid) return true;
    if ((card.kw || []).map(low).indexOf('devoid') >= 0) return true;
    const o = txtOf(card);
    return /\bdevoid\b\s*\(/i.test(o) || /^\s*devoid\s*$/im.test(o);
  }
  function applyDevoid(card) {
    if (card && hasDevoid(card)) {
      card.colors = [];
      card.devoid = true;
    }
    return card;
  }
  function isColorless(card) {
    if (!card) return true;
    if (hasDevoid(card)) return true;
    return !(card.colors && card.colors.length);
  }
  try {
    if (typeof normCard === 'function') {
      const normBase = normCard;
      normCard = function (c) { return applyDevoid(normBase.apply(this, arguments)); };
    }
  } catch (e) {}

  /* ============================================================
     2 · SKULK
     ============================================================ */
  function hasSkulk(x) {
    if (!x) return false;
    const card = x.card || x;
    if (kwOn(x, 'skulk')) return true;
    if ((card.kw || []).map(low).indexOf('skulk') >= 0) return true;
    return /\bskulk\b/i.test(txtOf(card));
  }
  function skulkBlockOk(attacker, blocker) {
    if (!attacker || !blocker) return true;
    if (!hasSkulk(attacker)) return true;
    return pwX(blocker) <= pwX(attacker);
  }

  /* ============================================================
     3 · DECAYED
     ============================================================ */
  function hasDecayed(x) {
    if (!x) return false;
    const card = x.card || x;
    if (kwOn(x, 'decayed')) return true;
    if ((card.kw || []).map(low).indexOf('decayed') >= 0) return true;
    return /\bdecayed\b/i.test(txtOf(card));
  }
  function sacrificePerm(P, perm) {
    if (!P || !perm) return false;
    P.bf = (P.bf || []).filter(x => x !== perm);
    if (!perm.token) { P.gy = P.gy || []; P.gy.push(perm.name || (perm.card && perm.card.name) || ''); }
    P.bf.forEach(y => {
      if (y && y.equipTo === perm.id) y.equipTo = null;
      if (y && y.attachTo === perm.id) y.attachTo = null;
    });
    return true;
  }
  function sacrificeDecayed(P, list) {
    let n = 0;
    (list || []).forEach(a => {
      if (!a || !P || (P.bf || []).indexOf(a) < 0) return;
      if (!hasDecayed(a) && !a._restDecayedAttack) return;
      sacrificePerm(P, a);
      log(nameOf(a) + ': decayed, se sacrifica al final del combate.', who(P));
      n++;
    });
    return n;
  }

  /* ============================================================
     4 · CELEBRATION
     ============================================================ */
  function celebTurnNo() { return (G && G.turnNo) || 0; }
  function markEtb(P, perm) {
    if (!P || !perm) return false;
    try { applyDevoid(perm.card); } catch (e) {}
    if (isLand(perm)) return false;
    if (typeof isToken === 'function' ? false : false) {}
    const turn = celebTurnNo();
    if (!P._restCeleb || P._restCeleb.turn !== turn) P._restCeleb = { turn: turn, n: 0 };
    P._restCeleb.n++;
    return true;
  }
  function celebrationCount(P, turn) {
    const turnNo = turn != null ? turn : celebTurnNo();
    if (!P || !P._restCeleb || P._restCeleb.turn !== turnNo) return 0;
    return P._restCeleb.n || 0;
  }
  function celebrationOn(P, turn) { return celebrationCount(P, turn) >= 2; }

  function celebrationBonus(perm) {
    const o = txtOf(perm && perm.card);
    if (!/celebration/i.test(o) && !/two or more nonland permanents entered the battlefield under your control this turn/i.test(o)) return { p: 0, t: 0, kw: [] };
    const P = ownerOf(perm);
    if (!P || !celebrationOn(P)) return { p: 0, t: 0, kw: [] };
    const out = { p: 0, t: 0, kw: [] };
    const m = o.match(/celebration\s*[—–-][^.\n]*?gets\s+\+(\d+)\/\+(\d+)/i) || o.match(/gets\s+\+(\d+)\/\+(\d+)[^.\n]*?two or more nonland permanents/i);
    if (m) { out.p += +m[1] || 0; out.t += +m[2] || 0; }
    const k = o.match(/celebration\s*[—–-][^.\n]*?(?:has|gains?)\s+([a-z ,]+?)(?:\.|\n|$)/i);
    if (k && /as long as two or more nonland permanents|this turn/i.test(o)) out.kw = kwFromText(k[1]);
    return out;
  }

  /* ============================================================
     5 · ASCEND / ciudad
     ============================================================ */
  function ascendInfo(card) {
    if (!card) return false;
    if (card._restAscend) return true;
    if ((card.kw || []).map(low).indexOf('ascend') >= 0) return true;
    return /\bascend\b\s*\(/i.test(txtOf(card)) || /^\s*ascend\s*$/im.test(txtOf(card));
  }
  function cityBlessing(P) { return !!(P && P._cityBlessing); }
  function checkCityBlessing(P) {
    if (!P) return false;
    if (P._cityBlessing) return true;
    if ((P.bf || []).length >= 10) {
      P._cityBlessing = true;
      log(T('r1.city'), who(P));
      paint();
      return true;
    }
    return false;
  }
  function ascendResolve(P, card) {
    if (!P || !ascendInfo(card)) return false;
    return checkCityBlessing(P);
  }

  /* ============================================================
     6 · ENRAGE
     ============================================================ */
  function enrageInfo(card) {
    const o = txtOf(card);
    const m = o.match(/enrage\s*[—–-]\s*whenever [^,\n]+? is dealt damage,\s*([^\n]+)/i);
    if (!m) return null;
    return { effect: m[1].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() };
  }
  const KWS = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'reach', 'trample', 'vigilance', 'menace'];
  function kwFromText(text) {
    const s = low(String(text || '').replace(/\./g, ' '));
    return KWS.filter(k => new RegExp('\\b' + k.replace(' ', '\\s+') + '\\b').test(s));
  }
  function triggerEnrage(P, perm, dmg) {
    if (!P || !perm || !perm.card || !(dmg > 0) || G._restEnrageBusy) return false;
    const info = enrageInfo(perm.card);
    if (!info) return false;
    if ((P.bf || []).indexOf(perm) < 0 && (G.ai.bf || []).indexOf(perm) < 0) return false;
    if (thX(perm) > 0 && (perm.dmg || 0) >= thX(perm)) return false;   /* debe sobrevivir al daño */
    const eff = info.effect;
    const foe = (P === G.you ? G.ai : G.you);
    G._restEnrageBusy = true;
    try {
      log(T('r1.enrage', { c: nameOf(perm), e: eff }), who(P));
      let m;
      if ((m = eff.match(/put (a|an|one|two|three|four|five|\d+) \+1\/\+1 counters? on (?:it|him|her|this creature)/i))) {
        addCtr(perm, numOf(m[1]));
      } else if ((m = eff.match(/put (a|an|one|two|three|four|five|\d+) \+1\/\+1 counters? on each other creature you control/i))) {
        const n = numOf(m[1]);
        (P.bf || []).forEach(x => { if (x !== perm && isCrea(x)) addCtr(x, n); });
      } else if ((m = eff.match(/you gain (\d+) life/i))) {
        gainLife(P, +m[1] || 0);
      } else if (/create a token that's a copy of (?:this creature|it)/i.test(eff)) {
        const tok = spawnTokenRest(P, { name: (perm.card && perm.card.name) || 'Copy', creature: true, cols: (perm.card && perm.card.colors) || [], pt: { p: Number(perm.card && perm.card.pow) || Number(perm.pow) || 0, t: Number(perm.card && perm.card.tou) || Number(perm.tou) || 0 }, kw: ((perm.card && perm.card.kw) || []).slice() });
        if (tok) { tok.card.oracle = txtOf(perm.card); if (perm._restKw) tok._restKw = perm._restKw.slice(); }
      } else if ((m = eff.match(/create (a|an|one|two|three|four|five|\d+) (\d+)\/(\d+) ([a-z]+) ([a-z\- ]+?) (?:creature )?tokens?/i))) {
        const n = numOf(m[1]), p = +m[2], t = +m[3];
        const names = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
        const cols = m[4] ? [names[low(m[4])] || low(m[4]).toUpperCase()] : [];
        for (let i = 0; i < n; i++) spawnTokenRest(P, { name: m[5].trim().replace(/\b\w/g, c => c.toUpperCase()), creature: true, cols: cols, pt: { p: p, t: t }, kw: [] });
      } else if ((m = eff.match(/it deals (\d+) damage to target opponent or planeswalker/i))) {
        const n = +m[1] || 0;
        if (foe) {
          try {
            if (window.RULES && typeof window.RULES.dealDamage === 'function') window.RULES.dealDamage(P, foe, n, perm.card, nameOf(perm), 'trigger');
            else foe.life -= n;
          } catch (e) { foe.life -= n; }
          try { if (typeof checkLife === 'function') checkLife(); } catch (e) {}
          checkSpeedAfterLife(P);
        }
      } else if ((m = eff.match(/it deals (\d+) damage to target creature an opponent controls/i))) {
        const n = +m[1] || 0;
        const pool = ((foe && foe.bf) || []).filter(isCrea).sort((a, b) => thX(a) - thX(b));
        const tg = pool[0];
        if (tg) tg.dmg = (tg.dmg || 0) + n;
      } else if (/untap target permanent/i.test(eff)) {
        const pool = (P.bf || []).filter(x => x && x.tapped);
        const tg = pool.sort((a, b) => (isLand(a) ? -1 : 1) - (isLand(b) ? -1 : 1))[0];
        if (tg) tg.tapped = false;
      } else if (/each opponent sacrifices a permanent of their choice/i.test(eff)) {
        if (foe && (foe.bf || []).length) {
          const pool = (foe.bf || []).slice().sort((a, b) => (Number(a.token ? -1 : 0) - Number(b.token ? -1 : 0)) || ((Number((a.card && a.card.cmc) || 0)) - Number((b.card && b.card.cmc) || 0)));
          sacrificePerm(foe, pool[0]);
        }
      } else if (/exile target creature an opponent controls until this creature leaves the battlefield/i.test(eff)) {
        if (foe && (foe.bf || []).length) {
          const pool = (foe.bf || []).filter(isCrea).sort((a, b) => (pwX(b) + thX(b)) - (pwX(a) + thX(a)));
          if (pool[0]) {
            const tg = pool[0];
            foe.bf = foe.bf.filter(x => x !== tg);
            foe._restExileUntil = foe._restExileUntil || [];
            foe._restExileUntil.push({ perm: tg, src: perm });
          }
        }
      } else if (/add that much \{r\}/i.test(eff)) {
        P._restRageMana = (P._restRageMana || 0) + (dmg || 0);
      } else if (/you may search your library for a basic land card/i.test(eff)) {
        const lib = P.lib || [];
        const at = lib.findIndex(n => { const c = cardOfN(n); return c && c.land && c.basic; });
        if (at >= 0) {
          const nm = lib.splice(at, 1)[0];
          let land = null;
          try { if (typeof instantiate === 'function') land = instantiate(nm, false, P.deck); } catch (e) {}
          if (!land) {
            const c = cardOfN(nm) || { name: nm, type: 'Basic Land', land: true, oracle: '' };
            land = { id: (G._restGid = (G._restGid || 500000) + 1), name: nm, card: c, tapped: true, dmg: 0, summoning: false, pow: 0, tou: 0, a: 0, b: 0, ctr: 0 };
          }
          land.tapped = true;
          (P.bf = P.bf || []).push(land);
        }
      } else {
        spellEffect(P, eff, nameOf(perm));
      }
    } finally { G._restEnrageBusy = false; paint(); }
    return true;
  }
  function dmgSnap() {
    const map = new Map();
    try { [G.you, G.ai].forEach(P => { if (P) (P.bf || []).forEach(x => { if (x && isCrea(x)) map.set(x, x.dmg || 0); }); }); } catch (e) {}
    return map;
  }
  function fireEnrageDeltas(map) {
    if (!map || !map.size) return 0;
    let n = 0;
    [G.you, G.ai].forEach(P => {
      if (!P) return;
      (P.bf || []).slice().forEach(x => {
        if (!x || !isCrea(x)) return;
        const was = map.get(x);
        if (was === undefined) return;
        const d = (x.dmg || 0) - was;
        if (d > 0 && enrageInfo(x.card)) { triggerEnrage(P, x, d); n++; }
      });
    });
    return n;
  }

  /* ============================================================
     7 · MOBILIZE
     ============================================================ */
  function mobilizeInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bmobilize\s+(\d+|x)(?:\s*,\s*where x is ([^.\n(]+))?/i);
    if (!m) return null;
    return { raw: low(m[1]), where: m[2] ? low(m[2]).trim() : '' };
  }
  function mobilizeCount(P, info) {
    if (!info) return 0;
    if (info.raw !== 'x') return +info.raw || 0;
    if (/creature cards? in your graveyard/i.test(info.where)) {
      return ((P && P.gy) || []).filter(n => { const c = cardOfN(n); return c && c.creature; }).length;
    }
    return 0;
  }
  function mobilizeAttack(P, perm) {
    if (!P || !perm || !perm.card) return 0;
    const info = mobilizeInfo(perm.card);
    if (!info) return 0;
    if (perm._restMobTurn === celebTurnNo()) return 0;
    perm._restMobTurn = celebTurnNo();
    const n = mobilizeCount(P, info);
    if (n <= 0) return 0;
    for (let i = 0; i < n; i++) {
      const tok = spawnTokenRest(P, { name: 'Warrior', creature: true, cols: ['R'], pt: { p: 1, t: 1 }, kw: [], tapped: true });
      if (!tok) continue;
      tok.tapped = true;
      tok.summoning = false;
      tok.attacking = true;
      tok._restMobilized = true;
      tok._restMobOwner = P;
      G._restMobPending = G._restMobPending || [];
      G._restMobPending.push({ P: P, perm: tok });
    }
    log(T('r1.mobilize', { n: n }), who(P));
    return n;
  }
  function sacrificeMobilized(P) {
    if (!P) return 0;
    let n = 0;
    (P.bf || []).slice().forEach(x => {
      if (!x || !x._restMobilized) return;
      if (/this token can't be sacrificed/i.test(txtOf(x.card))) return;
      sacrificePerm(P, x);
      n++;
    });
    if (n) { log('Mobilize: se sacrifican ' + n + ' ficha(s) Warrior.', who(P)); paint(); }
    return n;
  }

  /* ============================================================
     8 · START YOUR ENGINES / MAX SPEED
     ============================================================ */
  function speedOf(P) { return Math.min(4, Math.max(0, Number(P && P.speed) || 0)); }
  function hasMaxSpeed(P) { return speedOf(P) >= 4; }
  function startYourEngines(P) {
    if (!P) return false;
    if (!P.speed || P.speed < 1) {
      P.speed = 1;
      log(T('r1.startEngines', { c: nameOf(P) || '' }), who(P));
      paint();
      return true;
    }
    return false;
  }
  function raiseSpeed(P) {
    if (!P || !P.speed || P.speed >= 4) return false;
    P.speed++;
    log(T('r1.speedUp', { n: P.speed }), who(P));
    return true;
  }
  function syncSpeedMarks(P) {
    if (!P) return;
    const foe = (P === G.you ? G.ai : G.you);
    P._restSpeedTurn = G.turnNo;
    P._restSpeedLife = foe ? foe.life : null;
    P._restSpeedRaised = null;
  }
  function checkSpeedAfterLife(P) {
    if (!P || !P.speed || !P.speed) return false;
    const myTurn = (P === G.you) ? (G.turn === 'you' || G.turn == null) : (G.turn === 'ai');
    if (!myTurn) return false;
    const foe = (P === G.you ? G.ai : G.you);
    if (!foe) return false;
    if (P._restSpeedTurn !== G.turnNo) syncSpeedMarks(P);
    if (P._restSpeedRaised === G.turnNo) return false;
    if (typeof P._restSpeedLife === 'number' && foe.life < P._restSpeedLife) {
      P._restSpeedRaised = G.turnNo;
      return raiseSpeed(P);
    }
    return false;
  }
  function maxSpeedClauses(card) {
    const o = txtOf(card);
    const out = [];
    o.split(/\n|(?=Max speed\s*[—–-])/i).forEach(line => {
      const m = String(line).match(/max speed\s*[—–-]\s*([^\n]+)/i);
      if (m) out.push(m[1].trim());
    });
    return out;
  }
  function maxSpeedInfo(card) { return maxSpeedClauses(card); }
  function maxSpeedText(card) { return maxSpeedClauses(card).join(' ').replace(/\([^)]*\)/g, ' '); }
  function maxSpeedGrantedKw(card) {
    const txt = maxSpeedText(card);
    if (!txt) return [];
    if (/\bhas\s+/i.test(txt)) return kwFromText(txt.split(/\bhas\s+/i).pop());
    if (/\bgains?\s+/i.test(txt)) return kwFromText(txt.split(/\bgains?\s+/i).pop());
    return [];
  }
  function maxSpeedBonus(card) {
    const txt = maxSpeedText(card);
    const m = txt.match(/gets\s+\+(\d+)\/\+(\d+)/i);
    return m ? { p: +m[1] || 0, t: +m[2] || 0 } : { p: 0, t: 0 };
  }
  function hasStartEngines(card) {
    if (!card) return false;
    if ((card.kw || []).map(low).indexOf('start your engines') >= 0) return true;
    if ((card.kw || []).map(low).indexOf('start your engines!') >= 0) return true;
    return /start your engines!/i.test(txtOf(card));
  }

  /* ============================================================
     9 · SADDLE
     ============================================================ */
  function saddleInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bsaddle\s+(\d+)/i);
    if (!m) return null;
    return { n: +m[1] || 0 };
  }
  function isSaddled(perm) {
    return !!(perm && perm._saddledTurn != null && perm._saddledTurn === celebTurnNo());
  }
  function saddleCandidates(P, perm) {
    return ((P && P.bf) || []).filter(x => x && x !== perm && isCrea(x) && !x.tapped);
  }
  function canSaddle(P, perm) {
    if (!P || !perm || !perm.card) return false;
    const info = saddleInfo(perm.card);
    if (!info || !info.n) return false;
    if (isSaddled(perm)) return false;
    if (!((perm.card.type || '').match(/\bMount\b/i) || /\bsaddle\b/i.test(txtOf(perm.card)) && /\bMount\b/i.test(String(perm.card.type || '')))) return false;
    return saddleCandidates(P, perm).reduce((a, x) => a + pwX(x), 0) >= info.n;
  }
  function doSaddle(P, perm, creatures) {
    if (!P || !perm || !perm.card) return false;
    const info = saddleInfo(perm.card);
    if (!info) return false;
    const list = (creatures || []).filter(x => x && x !== perm && (P.bf || []).indexOf(x) >= 0);
    const tot = list.reduce((a, x) => a + pwX(x), 0);
    if (tot < info.n || !list.length) return false;
    list.forEach(x => { x.tapped = true; });
    perm._saddledTurn = celebTurnNo();
    log(T('r1.saddle', { c: nameOf(perm) }), who(P));
    paint();
    return true;
  }
  function autoSaddle(P, perm) {
    const info = saddleInfo(perm && perm.card);
    if (!info || !canSaddle(P, perm)) return false;
    const pool = saddleCandidates(P, perm).sort((a, b) => pwX(a) - pwX(b));
    const pick = [];
    let tot = 0;
    for (let i = pool.length - 1; i >= 0 && tot < info.n; i--) { pick.push(pool[i]); tot += pwX(pool[i]); }
    if (tot < info.n) return false;
    if (pick.length === 1 && pwX(pick[0]) > info.n * 2 && pool.length > 1) {
      /* busca un subconjunto más ajustado para no girar de más */
      const need = info.n;
      let best = null;
      for (let i = 0; i < pool.length; i++) {
        if (pwX(pool[i]) >= need && (!best || pwX(pool[i]) < pwX(best[0]))) best = [pool[i]];
      }
      if (best) return doSaddle(P, perm, best);
    }
    return doSaddle(P, perm, pick);
  }
  function saddleTriggerEffect(P, perm, effRaw) {
    const eff = String(effRaw || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!eff) return false;
    let m;
    if ((m = eff.match(/gets \+(\d+)\/\+(\d+)(?: and gains ([a-z ,]+?))? until end of turn/i))) {
      pump(perm, +m[1] || 0, +m[2] || 0);
      if (m[3]) kwFromText(m[3]).forEach(k => addKw(perm, k));
      return true;
    }
    if (/untap it and put (a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i.test(eff)) {
      perm.tapped = false;
      const cm = eff.match(/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i);
      addCtr(perm, numOf(cm ? cm[1] : 1));
      return true;
    }
    if ((m = eff.match(/create (a|an|one|two|three|\d+) (\d+)\/(\d+) ([a-z]+) ([a-z\- ]+?) creature tokens?/i))) {
      const n = numOf(m[1]);
      const names = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
      for (let i = 0; i < n; i++) spawnTokenRest(P, { name: m[5].trim().replace(/\b\w/g, c => c.toUpperCase()), creature: true, cols: [names[low(m[4])] || 'G'], pt: { p: +m[2] || 0, t: +m[3] || 0 }, kw: [] });
      return true;
    }
    return spellEffect(P, eff, nameOf(perm));
  }

  /* ============================================================
     10 · TEAMWORK
     ============================================================ */
  function teamworkInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bteamwork\s+(\d+)/i);
    if (!m) return null;
    return { n: +m[1] || 0 };
  }
  function teamworkCandidates(P) {
    return ((P && P.bf) || []).filter(x => x && isCrea(x) && !x.tapped);
  }
  function rewriteTeamwork(card, used) {
    let t = txtOf(card);
    t = t.replace(/\n?Teamwork\s+\d+\s*\([^)]*\)\.?/gi, '');
    t = t.replace(/Choose one\.?\s*If this spell was cast using teamwork, choose both instead\.?/gi, used ? 'Choose both.' : 'Choose one.');
    t = t.replace(/([^.\n]+)\.\s*If this spell was cast using teamwork, instead ([^.]+)\./gi, used ? '$2.' : '$1.');
    if (used) {
      t = t.replace(/If this spell was cast using teamwork, (?:it deals (\d+) damage to that creature instead\.?)/gi, 'It deals $1 damage to that creature.');
      t = t.replace(/If this spell was cast using teamwork,\s*/gi, '');
      t = t.replace(/,\s*instead if this spell was cast using teamwork\.?/gi, '.');
    } else {
      const parts = t.split(/(?<=\.)\s+/);
      t = parts.filter(s => !/if this spell was cast using teamwork/i.test(s)).join(' ');
    }
    t = t.replace(/\s+/g, ' ').replace(/\s+\./g, '.').trim();
    return Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
  }
  function agentTapTriggers(P, list) {
    (list || []).forEach(crea => {
      if (!crea || !crea.card) return;
      const o = txtOf(crea.card);
      const m = o.match(/whenever [^,\n]+ becomes tapped to pay a teamwork cost,\s*([^\n]+)/i);
      if (!m) return;
      const eff = m[1].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      const cm = eff.match(/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on (?:her|him|it|this creature)/i);
      if (cm) addCtr(crea, numOf(cm[1]));
      if (/draw a card/i.test(eff)) drawN(P, 1);
      if (!cm && !/draw a card/i.test(eff)) spellEffect(P, eff, nameOf(crea));
    });
  }
  function teamworkCast(P, card, creatures) {
    const info = teamworkInfo(card);
    if (!P || !info) return false;
    const list = (creatures || []).filter(x => x && (P.bf || []).indexOf(x) >= 0 && !x.tapped);
    const tot = list.reduce((a, x) => a + pwX(x), 0);
    if (!list.length || tot < info.n) return false;
    list.forEach(x => { x.tapped = true; });
    G._restTeamwork = { P: P, name: low(card.name), used: true, turn: G.turnNo };
    agentTapTriggers(P, list);
    log('Teamwork: se giran ' + list.map(nameOf).join(', ') + ' (' + tot + ' de poder).', who(P));
    return true;
  }
  function teamworkUsedFor(P, card) {
    const tw = G._restTeamwork;
    return !!(tw && tw.used && tw.P === P && tw.name === low(card && card.name) && tw.turn === G.turnNo);
  }

  /* ============================================================
     11 · DELVE
     ============================================================ */
  function hasDelveGrant(P) {
    return !!((P && P.bf) || []).find(x => x && x.card && /spells you cast have delve/i.test(txtOf(x.card)));
  }
  function delveInfo(card, P) {
    if (!card) return null;
    if (card.land) return null;
    const o = txtOf(card);
    const own = (card.kw || []).map(low).indexOf('delve') >= 0 || /\bdelve\b/i.test(o);
    if (!own && !hasDelveGrant(P)) return null;
    return { own: own, granted: !own };
  }
  function delveDiscount(card, count) {
    const c = (typeof costOf === 'function') ? costOf(card) : { generic: 6 };
    const g = Math.max(0, Number(c.generic) || 0);
    return Math.min(g, Math.max(0, Number(count) || 0));
  }
  function commitDelve(P, card, names, idx, asCommander, reenter) {
    const gy = P.gy || [];
    const take = [];
    (names || []).forEach(nm => {
      const at = gy.indexOf(nm);
      if (at >= 0) { gy.splice(at, 1); take.push(nm); }
    });
    P.exile = P.exile || [];
    take.forEach(nm => P.exile.push(nm));
    G._restDelve = { P: P, name: low(card.name), turn: G.turnNo, count: take.length, cards: take };
    if (take.length) log(T('r1.delve') + ': se exilian ' + take.length + ' carta(s) del cementerio.', who(P));
    return take;
  }

  /* ============================================================
     12 · STATION
     ============================================================ */
  function stationInfo(card) {
    if (!card) return null;
    const o = txtOf(card);
    const has = (card.kw || []).map(low).indexOf('station') >= 0 || /\bstation\b/i.test(o);
    if (!has) return null;
    const thresholds = [];
    const re = /(\d+)\+\s*[|—–-]\s*([^\n]+)/g;
    let m;
    while ((m = re.exec(o))) thresholds.push({ n: +m[1] || 0, text: m[2].trim() });
    const cm = o.match(/artifact creature at (\d+)\+/i);
    return {
      thresholds: thresholds,
      creatureAt: cm ? +cm[1] : null,
      planet: /\bPlanet\b/i.test(String(card.type || '')),
      spacecraft: /\bSpacecraft\b/i.test(String(card.type || ''))
    };
  }
  function stationCharge(perm) { return Number(perm && (perm.charge || perm.ctrCharge)) || 0; }
  function stationActiveText(perm) {
    const info = stationInfo(perm && perm.card);
    if (!info) return '';
    const c = stationCharge(perm);
    return info.thresholds.filter(x => x.n <= c).map(x => x.text).join('\n');
  }
  function stationThresholdMet(perm, n) { return stationCharge(perm) >= (Number(n) || 0); }
  function stationCreatureNow(perm) {
    const info = stationInfo(perm && perm.card);
    if (!info) return false;
    if (info.creatureAt != null) return stationCharge(perm) >= info.creatureAt;
    if ((perm.card && perm.card.creature) && /station/i.test(txtOf(perm.card))) {
      const cm = txtOf(perm.card).match(/It's an artifact creature at (\d+)\+/i);
      return cm ? stationCharge(perm) >= (+cm[1]) : false;
    }
    return !!(perm.card && perm.card.creature && !/at \d+\+/i.test(txtOf(perm.card)));
  }
  function syncStation(perm) {
    if (!perm || !perm.card) return;
    const info = stationInfo(perm.card);
    if (!info) return;
    if (stationCreatureNow(perm)) {
      if (!perm.card.creature) {
        perm.card = Object.assign({}, perm.card, { creature: true, type: /Creature/i.test(String(perm.card.type || '')) ? perm.card.type : (String(perm.card.type || '') + ' Creature') });
      }
      perm._restStationCreature = true;
    }
  }
  function stationCandidates(P, perm) {
    return ((P && P.bf) || []).filter(x => x && x !== perm && isCrea(x) && !x.tapped);
  }
  function canStation(P, perm) {
    if (!P || !perm || !perm.card) return false;
    const info = stationInfo(perm.card);
    if (!info) return false;
    if (G && G.phase && !/main/i.test(String(G.phase))) return false;
    if (P === G.you ? G.turn === 'ai' : G.turn === 'you') return false;
    return stationCandidates(P, perm).length > 0;
  }
  function doStation(P, perm, crea) {
    if (!P || !perm || !perm.card || !crea) return false;
    const info = stationInfo(perm.card);
    if (!info) return false;
    if ((P.bf || []).indexOf(crea) < 0 || crea === perm || crea.tapped) return false;
    crea.tapped = true;
    const n = pwX(crea);
    perm.charge = stationCharge(perm) + n;
    syncStation(perm);
    log(T('r1.station', { c: nameOf(perm), n: n }), who(P));
    paint();
    return true;
  }
  function autoStation(P, perm) {
    if (!canStation(P, perm)) return false;
    const pool = stationCandidates(P, perm).sort((a, b) => pwX(a) - pwX(b));
    return doStation(P, perm, pool[pool.length - 1]);
  }

  /* ============================================================
     GANCHOS DEL MOTOR
     ============================================================ */
  const aplBase = applySpell;

  function maxSpeedRewrite(card, maxOn) {
    const o = txtOf(card);
    if (!/max speed/i.test(o)) return null;
    let t = o;
    if (maxOn) {
      const lines = o.split('\n').map(line => line.replace(/^Max speed\s*[—–-]\s*/i, ''));
      t = lines.join('\n');
    } else {
      const lines = o.split('\n').map(line => /Max speed\s*[—–-]/i.test(line) ? '' : line);
      t = lines.filter(x => x.trim()).join('\n');
    }
    return Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
  }

  if (typeof costOf === 'function') {
    const costBase = costOf;
    costOf = function (card) {
      const c = costBase.apply(this, arguments);
      try {
        const d = G._restDelve;
        if (d && c && card && card.name && low(card.name) === d.name && d.P && d.turn === G.turnNo) {
          const sub = Math.min(Math.max(0, Number(c.generic) || 0), d.count || 0);
          c.generic = Math.max(0, (Number(c.generic) || 0) - sub);
          c.raw = (c.raw || '') + ' (−' + sub + ' delve)';
        }
      } catch (e) {}
      return c;
    };
  }

  function preparePermCard(perm, kind, P) {
    if (!perm || !perm.card) return null;
    let work = perm.card;
    let changed = false;
    const owner = P || ownerOf(perm);
    const o = txtOf(work);
    /* max speed */
    if (/max speed/i.test(o)) {
      const w = maxSpeedRewrite(work, hasMaxSpeed(owner));
      if (w) { work = w; changed = true; }
    }
    /* station: quitar umbrales inactivos y prefijo de los activos */
    const stInfo = stationInfo(perm.card);
    if (stInfo) {
      const c = stationCharge(perm);
      const lines = txtOf(work).split('\n').map(line => {
        const m = line.match(/^\s*(\d+)\+\s*[|—–-]\s*(.+)$/);
        if (!m) return line;
        return (+m[1] <= c) ? m[2] : '';
      }).filter(x => String(x).trim());
      const t = lines.join('\n');
      if (t !== txtOf(work)) { work = Object.assign({}, work, { oracle: t, en: t, oracle_en: t }); changed = true; }
    }
    /* saddle attack trigger: la capa lo resuelve aparte */
    if (kind === 'attack' && /whenever this creature attacks while saddled/i.test(txtOf(work))) {
      const t = txtOf(work).split('\n').filter(line => !/whenever this creature attacks while saddled/i.test(line)).join('\n');
      work = Object.assign({}, work, { oracle: t, en: t, oracle_en: t }); changed = true;
    }
    return { card: work, changed: changed, original: perm.card };
  }

  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const prep = (kind === 'etb' || kind === 'attack') ? preparePermCard(perm, kind, P) : null;
      let r;
      try {
        if (prep && prep.changed && perm) perm.card = prep.card;
        r = trigBase.apply(this, arguments);
      } finally {
        if (prep && prep.changed && perm) perm.card = prep.original;
      }
      try {
        if (P && perm && perm.card) {
          if (kind === 'etb') {
            applyDevoid(perm.card);
            markEtb(P, perm);
            syncStation(perm);
            if (ascendInfo(perm.card)) ascendResolve(P, perm.card);
            if (hasStartEngines(perm.card)) startYourEngines(P);
            const cel = celebrationAttackOrEtb(P, perm, 'etb');
            if (cel) r = (r || 0) + 1;
          }
          if (kind === 'attack') {
            if (hasDecayed(perm)) perm._restDecayedAttack = true;
            const n = mobilizeAttack(P, perm);
            if (n) r = (r || 0) + n;
            const sm = txtOf(perm.card).match(/whenever this creature attacks while saddled,\s*([^\n]+)/i);
            if (sm && isSaddled(perm)) {
              log('Saddle de ' + nameOf(perm) + ': ' + sm[1].trim(), who(P));
              saddleTriggerEffect(P, perm, sm[1]);
            }
            const cel = celebrationAttackOrEtb(P, perm, 'attack');
            if (cel) r = (r || 0) + 1;
          }
        }
      } catch (e) {}
      return r;
    };
  }

  function celebrationAttackOrEtb(P, perm, kind) {
    if (!P || !perm || !perm.card) return false;
    const o = txtOf(perm.card);
    if (!/celebration/i.test(o)) return false;
    const m = o.match(/celebration\s*[—–-]\s*([^\n]+)/i);
    if (!m) return false;
    const clause = m[1].trim();
    if (kind === 'attack' && !/whenever .*attacks?/i.test(clause)) return false;
    if (kind === 'etb' && !/when this .* enters|whenever .* enters/i.test(clause)) return false;
    if (!celebrationOn(P)) return false;
    let eff = clause.replace(/^whenever [^,]+,\s*/i, '').replace(/^when [^,]+,\s*/i, '');
    eff = eff.replace(/^if two or more nonland permanents entered the battlefield under your control this turn,\s*/i, '');
    return spellEffect(P, eff, nameOf(perm));
  }

  applySpell = function (P, card, srcName, quiet) {
    const snap = dmgSnap();
    let working = card;
    let effCard = card;
    try {
      if (card) {
        const o = txtOf(card);
        if (teamworkInfo(card)) effCard = rewriteTeamwork(card, teamworkUsedFor(P, card));
        else if (/start your engines!/i.test(o)) {
          const t = o.replace(/Start your engines!\s*\([^)]*\)\.?/gi, ' ').replace(/\s+/g, ' ').trim();
          effCard = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
        }
        if (effCard !== card) working = effCard;
        if (ascendInfo(card)) card._restAscend = true;
      }
    } catch (e) {}
    const args = Array.prototype.slice.call(arguments);
    args[1] = working;
    let res;
    try {
      res = aplBase.apply(this, args);
    } finally {
      try {
        if (card && /start your engines!/i.test(txtOf(card))) startYourEngines(P);
        if (card && ascendInfo(card)) checkCityBlessing(P);
      } catch (e) {}
      try { fireEnrageDeltas(snap); } catch (e) {}
      try { if (G._restDelve && G._restDelve.P === P) G._restDelve = null; } catch (e) {}
      try { if (G._restTeamwork && G._restTeamwork.P === P) G._restTeamwork = null; } catch (e) {}
    }
    return res;
  };

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      try {
        if (P && !asCommander && idx >= 0 && P.hand && P.hand[idx] != null) {
          const card = cardOfN(P.hand[idx]);
          if (card && !card.land) {
            applyDevoid(card);
            /* Teamwork: elegir criaturas antes de pagar */
            const tw = teamworkInfo(card);
            if (tw && !(G._restTwReady && G._restTwReady.turn === G.turnNo && G._restTwReady.idx === idx && G._restTwReady.P === P)) {
              const cands = teamworkCandidates(P);
              const tot = cands.reduce((a, x) => a + pwX(x), 0);
              if (tot >= tw.n) {
                const canAsk = typeof window !== 'undefined' && window.SELECT && window.SELECT.available && window.SELECT.available() && window.SELECT.human(P);
                if (canAsk) {
                  const options = cands.map((x, i) => ({ id: x.id, perm: x, label: nameOf(x), sub: pwX(x) + '/' + thX(x), tag: 'creature', side: 'mine', power: pwX(x), value: pwX(x) }));
                  window.SELECT.open({
                    title: T('r1.teamwork', { n: tw.n }), sub: T('r1.teamworkSub', { n: tw.n }), options: options,
                    min: 0, max: options.length, totalKey: 'power', totalLabel: T('r1.totalPower'),
                    allowSkip: true, skipLabel: 'Sin teamwork',
                    validate: so => so.length === 0 || so.reduce((a, o) => a + pwX(o.perm), 0) >= tw.n,
                    ai: opts => {
                      const pool = opts.map((o, i) => ({ o: o, i: i })).sort((a, b) => pwX(b.o.perm) - pwX(a.o.perm));
                      const out = []; let s = 0;
                      for (const x of pool) { out.push(x.i); s += pwX(x.o.perm); if (s >= tw.n) break; }
                      return out;
                    },
                    onPick: (ids, so) => {
                      if (so.length) teamworkCast(P, card, so.map(o => o.perm));
                      G._restTwReady = { P: P, idx: idx, turn: G.turnNo };
                      try { playFromHand(P, idx, asCommander); } finally { G._restTwReady = null; }
                    },
                    onSkip: () => {
                      G._restTwReady = { P: P, idx: idx, turn: G.turnNo };
                      try { playFromHand(P, idx, asCommander); } finally { G._restTwReady = null; }
                    }
                  });
                  return true;
                }
                if (P === G.ai || (P === G.you && G.auto)) {
                  const pool = cands.slice().sort((a, b) => pwX(b) - pwX(a));
                  const pick = []; let s = 0;
                  for (const x of pool) { pick.push(x); s += pwX(x); if (s >= tw.n) break; }
                  if (s >= tw.n) teamworkCast(P, card, pick);
                  G._restTwReady = { P: P, idx: idx, turn: G.turnNo };
                }
              }
            }
            /* Delve: exiliar cartas del cementerio antes de pagar */
            const dv = delveInfo(card, P);
            if (dv && !(G._restDelveReady && G._restDelveReady.turn === G.turnNo && G._restDelveReady.idx === idx && G._restDelveReady.P === P) && (P.gy || []).length) {
              const baseC = (typeof costOf === 'function') ? costOf(card) : { generic: 0 };
              const maxN = Math.min((P.gy || []).length, Math.max(0, Number(baseC.generic) || 0));
              if (maxN > 0) {
                const canAsk = typeof window !== 'undefined' && window.SELECT && window.SELECT.available && window.SELECT.available() && window.SELECT.human(P);
                const gy = P.gy || [];
                if (canAsk) {
                  const options = gy.map((nm, i) => {
                    const c = cardOfN(nm) || {};
                    const ty = String(c.type || '').toLowerCase();
                    const tag = /land/.test(ty) ? 'land' : /creature/.test(ty) ? 'creature' : /instant|sorcery/.test(ty) ? 'other' : /artifact/.test(ty) ? 'artifact' : /enchantment/.test(ty) ? 'enchantment' : /planeswalker/.test(ty) ? 'planeswalker' : 'other';
                    return { id: i, nm: nm, card: c, label: nm, sub: (c.type || '') + ' · MV ' + (Number(c.cmc) || 0), tag: tag, side: 'mine', value: Number(c.cmc) || 0, img: c.sm || '' };
                  });
                  window.SELECT.open({
                    title: T('r1.delve'), sub: T('r1.delveSub') + ' (' + card.name + ')', options: options,
                    min: 0, max: maxN, allowSkip: true, skipLabel: 'No exiliar nada',
                    totalLabel: T('r1.totalExile', { n: '' }), totalFn: so => T('r1.totalExile', { n: so.length }),
                    ai: opts => {
                      const pool = opts.map((o, i) => ({ o: o, i: i })).sort((a, b) => (Number(a.o.value) || 0) - (Number(b.o.value) || 0));
                      return pool.slice(0, maxN).map(x => x.i);
                    },
                    onPick: (ids, so) => {
                      commitDelve(P, card, so.map(o => o.nm), idx, asCommander, true);
                      G._restDelveReady = { P: P, idx: idx, turn: G.turnNo };
                      try { playFromHand(P, idx, asCommander); } finally { G._restDelveReady = null; }
                    },
                    onSkip: () => {
                      G._restDelveReady = { P: P, idx: idx, turn: G.turnNo };
                      try { playFromHand(P, idx, asCommander); } finally { G._restDelveReady = null; }
                    }
                  });
                  return true;
                }
                const pool = gy.map((nm, i) => ({ nm: nm, i: i, c: cardOfN(nm) || {} })).sort((a, b) => (Number(a.c.cmc) || 0) - (Number(b.c.cmc) || 0));
                const names = pool.slice(0, maxN).map(x => x.nm);
                commitDelve(P, card, names, idx, asCommander, false);
                G._restDelveReady = { P: P, idx: idx, turn: G.turnNo };
              }
            }
          }
        }
      } catch (e) {}
      try { return playBase.apply(this, arguments); }
      finally {
        try { if (G._restDelveReady) G._restDelveReady = null; } catch (e) {}
        try { if (G._restTwReady) G._restTwReady = null; } catch (e) {}
        try {
          if (G._restDelve && P && G._restDelve.P === P && G._restDelve.name === low(cardOfN(P.hand && P.hand[idx]) && cardOfN(P.hand[idx]).name)) G._restDelve = null;
        } catch (e) {}
        try {
          if (G._restTeamwork && P && G._restTeamwork.P === P) G._restTeamwork = null;
        } catch (e) {}
      }
    };
  }

  if (typeof combatDamageTriggers === 'function') {
    const cdtBase = combatDamageTriggers;
    combatDamageTriggers = function (P, attackers, connected) {
      const r = cdtBase.apply(this, arguments);
      try {
        if (P && hasMaxSpeed(P)) {
          (attackers || []).forEach(a => { if (a && a.card && /max speed/i.test(txtOf(a.card))) {} });
        }
      } catch (e) {}
      return r;
    };
  }

  if (typeof resolveCombat === 'function') {
    const combatBase = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      /* bloquear skulk / decayed */
      try {
        if (blocks && defP && attackers) {
          Object.keys(blocks).forEach(id => {
            const a = (attackers || []).find(x => x && String(x.id) === String(id));
            if (!a) return;
            const ids = [].concat(blocks[id] == null ? [] : blocks[id]);
            const keep = ids.filter(bid => {
              const b = (defP.bf || []).find(x => x && String(x.id) === String(bid));
              if (!b) return true; /* CR 509.1h: sigue bloqueado */
              if (hasDecayed(b)) return false;
              if (!skulkBlockOk(a, b)) return false;
              return true;
            });
            if (!keep.length) delete blocks[id];
            else blocks[id] = Array.isArray(blocks[id]) ? keep : keep[0];
          });
        }
      } catch (e) {}
      /* mobilize: las fichas creadas al atacar entran en este combate */
      try {
        if (G._restMobPending && G._restMobPending.length && atkP) {
          G._restMobPending.forEach(x => {
            if (x && x.P === atkP && x.perm && (atkP.bf || []).indexOf(x.perm) >= 0 && attackers.indexOf(x.perm) < 0) attackers.push(x.perm);
          });
          G._restMobPending = G._restMobPending.filter(x => x && x.P !== atkP);
        }
      } catch (e) {}
      const snap = dmgSnap();
      const startList = (attackers || []).slice();
      const foe = atkP === G.you ? G.ai : G.you;
      const lifeBefore = { atk: atkP && atkP.life, def: defP && defP.life };
      const r = combatBase.apply(this, arguments);
      try { fireEnrageDeltas(snap); } catch (e) {}
      try { sacrificeDecayed(atkP, startList); } catch (e) {}
      try {
        if (atkP && defP) {
          if (defP.life < lifeBefore.def) checkSpeedAfterLife(atkP);
          if (atkP.life < lifeBefore.atk) checkSpeedAfterLife(defP);
          checkSpeedAfterLife(atkP); checkSpeedAfterLife(defP);
        }
      } catch (e) {}
      void foe;
      try { paint(); } catch (e) {}
      return r;
    };
  }

  /* RULES: skulk/decayed, station, max speed */
  function hookRules() {
    if (typeof window === 'undefined' || !window.RULES || window.RULES.__rest1Hooked) return;
    const R = window.RULES;
    if (typeof R.canItBlock === 'function') {
      const cb = R.canItBlock;
      R.canItBlock = function (a, b) {
        try {
          if (b && hasDecayed(b)) return false;
          if (!skulkBlockOk(a, b)) return false;
        } catch (e) {}
        return cb.apply(this, arguments);
      };
    }
    function abilityBlocked(P, perm, a) {
      try {
        if (!perm || !perm.card || !a) return false;
        const o = txtOf(perm.card);
        if (/max speed/i.test(o) && !hasMaxSpeed(P)) {
          if (/max speed/i.test(String(a.cost || ''))) return true;
          const lines = maxSpeedClauses(perm.card);
          if (lines.some(x => a.eff && low(x).indexOf(low(a.eff)) >= 0)) return true;
        }
        const st = stationInfo(perm.card);
        if (st) {
          const c = stationCharge(perm);
          for (const th of st.thresholds) {
            if (th.n > c && a.eff && low(th.text).indexOf(low(a.eff)) >= 0) return true;
          }
        }
        if (/activate only if you have the city'?s blessing/i.test(o) && !cityBlessing(P)) return true;
      } catch (e) {}
      return false;
    }
    if (typeof R.canUse === 'function') {
      const cu = R.canUse;
      R.canUse = function (P, perm, a) {
        try { if (abilityBlocked(P, perm, a)) return false; } catch (e) {}
        return cu.apply(this, arguments);
      };
    }
    if (typeof R.use === 'function') {
      const us = R.use;
      R.use = function (P, perm, a) {
        try { if (abilityBlocked(P, perm, a)) return false; } catch (e) {}
        return us.apply(this, arguments);
      };
    }
    /* dealDamage: gancho directo para enrage y velocidad */
    if (typeof R.dealDamage === 'function' && !R.dealDamage.__rest1) {
      const dd = R.dealDamage;
      const wrapped = function (P, target, n, srcCard, srcName, kind) {
        const before = (target && !target.bf) ? (target.dmg || 0) : 0;
        const r = dd.apply(this, arguments);
        try {
          if (r > 0) {
            if (target && !target.bf && enrageInfo(target.card)) {
              const owner = ownerOf(target);
              if (owner) triggerEnrage(owner, target, r);
            }
            if (target && target.bf) {
              const srcP = P;
              if (srcP) checkSpeedAfterLife(srcP);
            }
            void before;
          }
        } catch (e) {}
        return r;
      };
      wrapped.__rest1 = true;
      R.dealDamage = wrapped;
    }
    R.__rest1Hooked = true;
  }
  try { hookRules(); } catch (e) {}
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    try { window.addEventListener('load', hookRules); } catch (e) {}
  }

  /* condición: celebration / city's blessing / max speed */
  function restCondOk(P, s) {
    const raw = low(s || '');
    if (/two or more nonland permanents entered the battlefield under your control this turn/.test(raw)) return celebrationOn(P);
    if (/you have max speed/.test(raw)) return hasMaxSpeed(P);
    const t = raw.replace(/^if\s+/, '').trim();
    if (/^you have the city'?s blessing/.test(t)) return cityBlessing(P);
    if (/^you don'?t have the city'?s blessing/.test(t)) return !cityBlessing(P);
    return null;
  }
  if (typeof window !== 'undefined' && typeof window.condOk === 'function') {
    const condBase = window.condOk;
    window.condOk = function (P, text) {
      try {
        const r = restCondOk(P, text);
        if (r === true || r === false) return r;
      } catch (e) {}
      return condBase.apply(this, arguments);
    };
  }

  if (typeof bonusOf === 'function') {
    const bonusBase = bonusOf;
    bonusOf = function (x, kind) {
      let n = 0;
      try { n = Number(bonusBase.apply(this, arguments)) || 0; } catch (e) { n = 0; }
      try {
        if (kind !== 'p' && kind !== 't') return n;
        const P = ownerOf(x);
        const card = x && x.card;
        if (!P || !card) return n;
        /* max speed */
        if (hasMaxSpeed(P)) {
          const mb = maxSpeedBonus(card);
          n += kind === 'p' ? mb.p : mb.t;
        }
        const cb = celebrationBonus(x);
        n += kind === 'p' ? cb.p : cb.t;
        const stTxt = stationActiveText(x);
        if (stTxt) {
          const m = stTxt.match(/gets\s+\+(\d+)\/\+(\d+)/i);
          if (m) n += kind === 'p' ? (+m[1] || 0) : (+m[2] || 0);
        }
      } catch (e) {}
      return n;
    };
  }
  if (typeof staticKw === 'function') {
    const kwBase = staticKw;
    staticKw = function (x, k) {
      let base = false;
      try { base = !!kwBase.apply(this, arguments); } catch (e) { base = false; }
      try {
        if (!x || !x.card) return base;
        const want = low(k);
        const P = ownerOf(x);
        if ((x._restKw || []).map(low).indexOf(want) >= 0) return true;
        if (P && hasMaxSpeed(P) && maxSpeedGrantedKw(x.card).indexOf(want) >= 0) return true;
        const cb = celebrationBonus(x);
        if (cb.kw.indexOf(want) >= 0) return true;
        const stTxt = stationActiveText(x);
        if (stTxt) {
          if (kwFromText(stTxt).indexOf(want) >= 0) return true;
          if (/\bother creatures you control have\b/i.test(stTxt) && ownerOf(x) && (ownerOf(x).bf || []).some(y => y !== x && isCrea(y) && /artifact/i.test(String(y.card && y.card.type || '')))) {
            if (/artifact creatures you control have flying/i.test(stTxt) && want === 'flying' && /\bartifact creature\b/i.test(String(x.card.type || ''))) return true;
          }
        }
        /* max speed clause no activa: no debe conceder la palabra clave */
        if (base && /max speed/i.test(txtOf(x.card))) {
          const granted = maxSpeedGrantedKw(x.card);
          const own = (x.card.kw || []).map(low).indexOf(want) >= 0;
          if (granted.indexOf(want) >= 0 && !own && !(P && hasMaxSpeed(P))) return false;
        }
      } catch (e) {}
      return base;
    };
  }

  /* fin de turno: mobilize y celebracion de fin de paso */
  function endStepRest(P, prevTurn) {
    try {
      sacrificeMobilized(P);
      if (P && P.bf) {
        P.bf.slice().forEach(x => {
          if (!x || !x.card) return;
          const o = txtOf(x.card);
          const m = o.match(/(?:celebration\s*[—–-]\s*)?at the beginning of your end step,\s*(?:if two or more nonland permanents entered the battlefield under your control this turn,\s*)?([^\n]+)/i);
          if (m && /celebration/i.test(o) && !celebrationOn(P, prevTurn)) return;
          if (m && /celebration/i.test(o)) {
            const eff = m[1].replace(/\([^)]*\)/g, ' ').trim();
            const cm = eff.match(/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on ([^.\n]+)/i);
            if (cm) addCtr(x, numOf(cm[1]));
            else spellEffect(P, eff, nameOf(x));
          }
        });
      }
    } catch (e) {}
  }
  if (typeof window !== 'undefined') {
    (window.END_TURN_HOOKS = window.END_TURN_HOOKS || []).push(P => {
      endStepRest(P, (G && G.turnNo ? G.turnNo - 1 : 0));
    });
  }
  if (typeof untapAll === 'function') {
    const untapBase = untapAll;
    untapAll = function (P) {
      try {
        if (P) {
          syncSpeedMarks(P);
          const foe = (P === G.you ? G.ai : G.you);
          if (foe) syncSpeedMarks(foe);
        }
      } catch (e) {}
      const r = untapBase.apply(this, arguments);
      try { paint(); } catch (e) {}
      return r;
    };
  }

  /* render: velocidad, botones de saddle/station, IA sencilla */
  let clickBound = false;
  function bindActClicks() {
    if (clickBound || typeof document === 'undefined' || !document.addEventListener) return;
    clickBound = true;
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('.rsel-act');
      if (!b) return;
      try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
      const id = +b.dataset.perm;
      const act = b.dataset.act;
      const P = (G && G.turn === 'you') ? G.you : null;
      if (!P) return;
      const perm = (P.bf || []).find(x => x && x.id === id);
      if (!perm) return;
      if (act === 'saddle') {
        const info = saddleInfo(perm.card) || { n: 0 };
        const cands = saddleCandidates(P, perm);
        const options = cands.map(x => ({ id: x.id, perm: x, label: nameOf(x), sub: pwX(x) + '/' + thX(x), tag: 'creature', side: 'mine', power: pwX(x), value: pwX(x) }));
        const req = {
          title: T('r1.saddle', { c: nameOf(perm) }), sub: T('r1.saddleSub', { n: info.n }), options: options,
          min: 1, max: Math.max(1, options.length), totalKey: 'power', totalLabel: T('r1.totalPower'), minTotal: info.n,
          onPick: (ids, so) => { doSaddle(P, perm, so.map(o => o.perm)); },
          onSkip: () => {}
        };
        if (window.SELECT && window.SELECT.open) window.SELECT.open(req);
        return;
      }
      if (act === 'station') {
        const cands = stationCandidates(P, perm);
        const options = cands.map(x => ({ id: x.id, perm: x, label: nameOf(x), sub: pwX(x) + '/' + thX(x), tag: 'creature', side: 'mine', power: pwX(x), value: pwX(x) }));
        const req = {
          title: nameOf(perm) + ' · Station', sub: T('r1.stationSub'), options: options,
          min: 1, max: 1,
          onPick: (ids, so) => { if (so[0]) doStation(P, perm, so[0].perm); },
          onSkip: () => {}
        };
        if (window.SELECT && window.SELECT.open) window.SELECT.open(req);
        return;
      }
    });
  }
  function boardButtons() {
    if (typeof document === 'undefined' || !document || !document.querySelectorAll) return;
    try {
      bindActClicks();
      const P = G && G.you;
      if (!P) return;
      const zones = ['#jYouBf', '#jYouLand'];
      zones.forEach(sel => {
        document.querySelectorAll(sel + ' .bcard[data-perm]').forEach(el => {
          const id = +el.dataset.perm;
          const perm = (P.bf || []).find(x => x && x.id === id);
          if (!perm || !perm.card) return;
          const wantS = canSaddle(P, perm);
          const wantSt = canStation(P, perm);
          const oldS = el.querySelector('.rest-saddle');
          const oldSt = el.querySelector('.rest-station');
          if (oldS) oldS.remove();
          if (oldSt) oldSt.remove();
          if (wantS) {
            const info = saddleInfo(perm.card);
            const btn = document.createElement('button');
            btn.type = 'button'; btn.className = 'rsel-act rest-saddle'; btn.dataset.act = 'saddle'; btn.dataset.perm = id;
            btn.textContent = 'Saddle ' + info.n; btn.title = T('r1.saddleSub', { n: info.n });
            el.appendChild(btn);
          }
          if (wantSt) {
            const btn = document.createElement('button');
            btn.type = 'button'; btn.className = 'rsel-act rest-station'; btn.dataset.act = 'station'; btn.dataset.perm = id;
            btn.textContent = 'Station'; btn.title = T('r1.stationSub');
            el.appendChild(btn);
          }
        });
      });
      /* insignia de velocidad */
      [['#jYouMeta', G.you], ['#jAiMeta', G.ai]].forEach(pair => {
        const meta = document.querySelector(pair[0]);
        if (!meta) return;
        const old = meta.querySelector('.rsel-speed');
        if (old) old.remove();
        const sp = speedOf(pair[1]);
        if (sp > 0) {
          const s = document.createElement('span');
          s.className = 'rsel-speed';
          s.style.cssText = 'margin-left:6px;padding:1px 6px;border:1px solid #e8c57466;border-radius:999px;font:700 10px/1.3 system-ui,sans-serif;color:#f3dca2;background:#1a1206cc';
          s.textContent = T('r1.speed', { n: sp }) + (sp >= 4 ? ' ⚡' : '');
          meta.appendChild(s);
        }
      });
    } catch (e) {}
  }
  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      const r = rbBase.apply(this, arguments);
      try { boardButtons(); } catch (e) {}
      return r;
    };
  }

  /* API para pruebas */
  if (typeof window !== 'undefined') {
    window.REST1 = {
      version: VERSION,
      hasDevoid, applyDevoid, isColorless, hasSkulk, skulkBlockOk, hasDecayed, sacrificeDecayed,
      markEtb, celebrationCount, celebrationOn, celebrationBonus,
      ascendInfo, cityBlessing, checkCityBlessing, ascendResolve,
      enrageInfo, triggerEnrage, fireEnrageDeltas, dmgSnap,
      mobilizeInfo, mobilizeAttack, sacrificeMobilized,
      speedOf, hasMaxSpeed, startYourEngines, raiseSpeed, syncSpeedMarks, checkSpeedAfterLife,
      maxSpeedClauses, maxSpeedInfo, maxSpeedGrantedKw, maxSpeedBonus, hasStartEngines,
      saddleInfo, isSaddled, canSaddle, doSaddle, autoSaddle, saddleCandidates, saddleTriggerEffect,
      teamworkInfo, teamworkCandidates, rewriteTeamwork, teamworkCast, teamworkUsedFor,
      delveInfo, delveDiscount, commitDelve,
      stationInfo, stationCharge, stationActiveText, stationThresholdMet, stationCreatureNow, syncStation, canStation, doStation, stationCandidates,
      restCondOk, endStepRest,
      applySpell: applySpell, applyTrigger: (typeof applyTrigger === 'function' ? applyTrigger : null),
      playFromHand: (typeof playFromHand === 'function' ? playFromHand : null),
      resolveCombat: (typeof resolveCombat === 'function' ? resolveCombat : null),
      costOf: (typeof costOf === 'function' ? costOf : null),
      bonusOf: (typeof bonusOf === 'function' ? bonusOf : null),
      staticKw: (typeof staticKw === 'function' ? staticKw : null)
    };
  }
})();
