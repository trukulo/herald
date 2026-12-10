/* ============================================================
   rules-sets · mecánicas de sets modernos que el motor no conocía
   ------------------------------------------------------------
   Capa autocontenida (se carga después de `rules-core` y de
   `herald_rules_fix`) que añade:

     1. Fichas de artefacto con su habilidad real:
        Tesoro (maná, se sacrifica al usarlo), Piedra de poder
        ({C} solo para hechizos de artefacto), Comida, Pista y
        Sangre (estas tres ya tenían texto; aquí se completa el
        coste de descartar de Sangre).
     2. Contadores de escudo (SNC): el siguiente daño o la
        siguiente destrucción se cambia por quitar un contador.
     3. Contadores de aceite (ONE): «enters with N oil counters»,
        «put / remove an oil counter», bonos y palabras clave
        condicionados («as long as it has N or more/fewer oil
        counters»), y la decadencia del mantenimiento.
     4. Energía {E}: «you get {E}{E}» y costes {E} en habilidades
        activadas (el coste se lee en `rules-core`).
     5. Monarca: «you become the monarch», robo al final del turno
        y traspaso con daño de combate a un jugador.

   Aproximaciones conscientes (anotadas en PLAN-REGLAS.md):
     - Piedra de poder: el maná {C} no se restringe todavía a
       hechizos de artefacto.
     - El daño que absorbe un contador de escudo se anula al
       morir el permanente (se limpia `dmg`), no al recibirlo.
     - Habitaciones (Room), Roles, caso, mutar, batallas y
       mazmorras siguen sin implementar.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const num = w => (/^\d+$/.test(String(w || '')) ? +w : (NUM[low(w)] || 0));
  const strip = (text, rx) => String(text || '').replace(rx, ' ').replace(/\s{2,}/g, ' ').trim();

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs.energy': 'Energía: {n} contador(es) {E} ({total}).',
        'rs.energyNo': 'No hay energía suficiente para {c}.',
        'rs.shield': 'Contador de escudo en {c}: el daño o la destrucción no ocurren.',
        'rs.oilPut': 'Contador de aceite en {c}: ahora tiene {n}.',
        'rs.oilOut': 'Se quita un contador de aceite a {c}: le quedan {n}.',
        'rs.oilNone': '{c} no tiene contadores de aceite.',
        'rs.decay': 'Decadencia: {c} se sacrifica al quedarse sin aceite.',
        'rs.monarch': '{p} es el monarca.',
        'rs.monarchDraw': 'El monarca ({p}) roba una carta.',
        'rs.treasure': 'Se sacrifica {c} por su maná.'
      });
      Object.assign(I18N.en, {
        'rs.energy': 'Energy: {n} {E} counter(s) ({total}).',
        'rs.energyNo': 'Not enough energy for {c}.',
        'rs.shield': 'Shield counter on {c}: the damage or destruction does not happen.',
        'rs.oilPut': 'Oil counter on {c}: it now has {n}.',
        'rs.oilOut': 'An oil counter is removed from {c}: {n} left.',
        'rs.oilNone': '{c} has no oil counters.',
        'rs.decay': 'Decay: {c} is sacrificed with no oil left.',
        'rs.monarch': '{p} is the monarch.',
        'rs.monarchDraw': 'The monarch ({p}) draws a card.',
        'rs.treasure': '{c} is sacrificed for its mana.'
      });
      Object.assign(I18N.fr, {
        'rs.energy': 'Énergie : {n} marqueur(s) {E} ({total}).',
        'rs.energyNo': 'Pas assez d’énergie pour {c}.',
        'rs.shield': 'Marqueur bouclier sur {c} : les dégâts ou la destruction n’ont pas lieu.',
        'rs.oilPut': 'Marqueur d’huile sur {c} : il en a {n}.',
        'rs.oilOut': 'Un marqueur d’huile est retiré de {c} : il en reste {n}.',
        'rs.oilNone': '{c} n’a pas de marqueur d’huile.',
        'rs.decay': 'Décrépitude : {c} est sacrifié sans huile.',
        'rs.monarch': '{p} est le monarque.',
        'rs.monarchDraw': 'Le monarque ({p}) pioche une carte.',
        'rs.treasure': '{c} est sacrifié pour son mana.'
      });
    }
  } catch (e) {}

  /* ============================================================
     LECTURA DEL TEXTO (funciones puras, probadas en tests/rules.mjs)
     ============================================================ */

  /* «enters with four oil counters on it» / «enters with a shield counter on it» */
  function countersOnEnter(text, kind) {
    const rx = new RegExp('enters(?: the battlefield)? with (a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d+) ' +
      (kind === 'shield' ? 'shield' : kind === 'oil' ? 'oil' : '[a-z-]+') + ' counters?', 'i');
    const m = String(text || '').match(rx);
    return m ? num(m[1]) : 0;
  }

  /* «gets +3/+0 as long as it has three or more oil counters on it» */
  function oilBonus(text, oil) {
    const t = String(text || '');
    const n = oil | 0;
    let m = t.match(/gets? \+(\d+)\/\+(\d+) as long as it has (a|an|one|two|three|four|five|six|\d+) or more oil counters/i);
    if (m && n >= num(m[3])) return { p: +m[1], t: +m[2] };
    m = t.match(/gets? \+(\d+)\/\+(\d+) for each oil counter on it/i);
    if (m) return { p: +m[1] * n, t: +m[2] * n };
    return { p: 0, t: 0 };
  }

  /* «has trample as long as it has two or fewer oil counters on it» */
  function oilKw(text, k, oil) {
    const t = String(text || '');
    const n = oil | 0;
    const rx = new RegExp('has ' + String(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
      ' as long as it has (a|an|one|two|three|four|five|six|\\d+) or (more|fewer) oil counters', 'i');
    const m = t.match(rx);
    if (!m) return false;
    return m[2].toLowerCase() === 'more' ? n >= num(m[1]) : n <= num(m[1]);
  }

  /* «You get {E}{E}» */
  function energyGain(text) {
    const m = String(text || '').match(/you get ((?:\{E\})+)/i);
    return m ? (m[1].match(/\{E\}/gi) || []).length : 0;
  }

  /* «You become the monarch» / «target opponent becomes the monarch» */
  function monarchOf(text) {
    const t = String(text || '');
    if (/you become the monarch/i.test(t)) return 'self';
    if (/(?:target opponent|an opponent|each opponent) becomes? the monarch/i.test(t)) return 'foe';
    return null;
  }

  /* «Remove an oil counter from this creature» como coste o efecto */
  function oilRemoval(text) {
    const m = String(text || '').match(/remove (a|an|one|two|three|four|five|\d+) oil counters? from (?:this creature|this permanent|this artifact|it)\b/i);
    return m ? num(m[1]) : 0;
  }
  function oilPut(text) {
    const m = String(text || '').match(/put (a|an|one|two|three|four|five|\d+) oil counters? on (?:this creature|this permanent|this artifact|it)\b/i);
    return m ? num(m[1]) : 0;
  }

  /* texto de reglas de las fichas de artefacto con nombre */
  function tokenAbility(name) {
    const nm = low(name);
    if (/treasure|gold/.test(nm)) return '{T}, Sacrifice this artifact: Add one mana of any color.';
    if (/powerstone/.test(nm)) return "{T}: Add {C}. This mana can't be spent to cast a nonartifact spell.";
    if (/clue/.test(nm)) return '{2}, Sacrifice this artifact: Draw a card.';
    if (/food/.test(nm)) return '{2}, Sacrifice this artifact: You gain 3 life.';
    if (/blood/.test(nm)) return '{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.';
    return '';
  }
  function tokenSacrificesForMana(name) {
    return /treasure|gold/.test(low(name));
  }

  /* ============================================================
     1 · FICHAS DE ARTEFACTO
     ============================================================ */
  if (typeof spawnToken === 'function') {
    const spawnBase = spawnToken;
    spawnToken = function (P, spec) {
      const perm = spawnBase.apply(this, arguments);
      try {
        const txt = tokenAbility(spec && spec.name);
        if (txt && perm && perm.card) {
          perm.card.en = txt;
          perm.card.oracle = txt;
          if (/powerstone/.test(low(spec.name))) { perm.card.prod = ['C']; perm.card.ci = []; }
          if (tokenSacrificesForMana(spec.name)) perm._sacMana = true;
        }
      } catch (e) {}
      return perm;
    };
  }

  /* El Tesoro (y el Oro) se sacrifica al gastar su maná. `canPay` hace una
     prueba pagando y deshaciendo: una bandera evita que esa prueba lo sacrifique. */
  let payCheck = false;
  if (typeof payMana === 'function') {
    const payBase = payMana;
    payMana = function (P, cost, extra) {
      const r = payBase.apply(this, arguments);
      try {
        if (r && Array.isArray(r) && !payCheck && P && P.bf) {
          const doom = r.filter(x => x && x._sacMana && P.bf.indexOf(x) >= 0);
          doom.forEach(x => {
            try {
              if (window.RULES && typeof window.RULES.sacrifice === 'function') window.RULES.sacrifice(P, x);
              else { P.bf = P.bf.filter(y => y !== x); }
              log(T('rs.treasure', { c: nameOf(x) }), who(P));
            } catch (e) {}
          });
        }
      } catch (e) {}
      return r;
    };
    if (typeof canPay === 'function') {
      const checkBase = canPay;
      canPay = function () {
        payCheck = true;
        try { return checkBase.apply(this, arguments); }
        finally { payCheck = false; }
      };
    }
  }

  /* ============================================================
     2 · CONTADORES DE ESCUDO
     ============================================================ */
  if (typeof instantiate === 'function') {
    const instBase = instantiate;
    instantiate = function (name, token, deck) {
      const perm = instBase.apply(this, arguments);
      try {
        if (perm && perm.card) {
          const txt = enText(perm.card);
          const sh = countersOnEnter(txt, 'shield');
          if (sh) perm.shield = (perm.shield || 0) + sh;
          const oil = countersOnEnter(txt, 'oil');
          if (oil) perm.oil = (perm.oil || 0) + oil;
        }
      } catch (e) {}
      return perm;
    };
  }

  /* CR 122.1c: un contador de escudo cambia la destrucción por quitarlo. */
  function shieldBreak(perm) {
    if (!perm || !(perm.shield > 0)) return false;
    perm.shield -= 1;
    perm.dmg = 0;
    return true;
  }
  if (typeof killPermanent === 'function') {
    const killBase = killPermanent;
    killPermanent = function (P, perm) {
      try {
        const indestructible = typeof hasKw === 'function' && perm && hasKw(perm, 'indestructible');
        if (!indestructible && shieldBreak(perm)) {
          log(T('rs.shield', { c: nameOf(perm) }), who(P));
          try { renderBoard(); } catch (e) {}
          return true;
        }
      } catch (e) {}
      return killBase.apply(this, arguments);
    };
  }

  /* ============================================================
     3 · CONTADORES DE ACEITE
     ============================================================ */
  if (typeof bonusOf === 'function') {
    const bonusBase = bonusOf;
    bonusOf = function (x, kind) {
      const r = bonusBase.apply(this, arguments) || 0;
      try {
        if (x && x.card && (x.oil || 0) > 0) {
          const b = oilBonus(enText(x.card), x.oil);
          return r + (kind === 'p' ? b.p : b.t);
        }
      } catch (e) {}
      return r;
    };
  }
  if (typeof grantedKw === 'function') {
    const kwBase = grantedKw;
    grantedKw = function (x, k) {
      if (kwBase.apply(this, arguments)) return true;
      try { if (x && x.card && oilKw(enText(x.card), k, x.oil || 0)) return true; } catch (e) {}
      return false;
    };
  }

  /* ============================================================
     4 · TEXTO DE HECHIZOS Y DISPAROS
     ============================================================ */
  /* Aplica al texto las reglas de esta capa. Devuelve el texto que queda para
     el motor. Es puro salvo por el estado que cambia a propósito (energía,
     aceite, monarca), así que el banco de pruebas lo llama directo. */
  function handleText(P, self, oracle) {
    let text = String(oracle || '');
    if (!text) return text;
    if (self) {
      try {
        /* contadores de aceite: quitar / poner sobre sí mismo */
        const out = oilRemoval(text);
        const put = oilPut(text);
        if (out) {
          if ((self.oil || 0) >= out) {
            self.oil = (self.oil || 0) - out;
            log(T('rs.oilOut', { c: nameOf(self), n: self.oil }), who(P));
          } else {
            log(T('rs.oilNone', { c: nameOf(self) }), who(P));
          }
          text = strip(text, /remove (?:a|an|one|two|three|four|five|\d+) oil counters? from (?:this creature|this permanent|this artifact|it)\b\.?/i);
        }
        if (put) {
          self.oil = (self.oil || 0) + put;
          log(T('rs.oilPut', { c: nameOf(self), n: self.oil }), who(P));
          text = strip(text, /put (?:a|an|one|two|three|four|five|\d+) oil counters? on (?:this creature|this permanent|this artifact|it)\b\.?/i);
        }
        /* decadencia: «Then if it has no oil counters on it, sacrifice it» */
        if (/if it has no oil counters on it, sacrifice it/i.test(text)) {
          if ((self.oil || 0) <= 0 && window.RULES && typeof window.RULES.sacrifice === 'function') {
            log(T('rs.decay', { c: nameOf(self) }), who(P));
            window.RULES.sacrifice(P, self);
          }
          text = strip(text, /then if it has no oil counters on it, sacrifice it\.?/i);
        }
      } catch (e) {}
    }
    try {
      /* energía */
      const en = energyGain(text);
      if (en) {
        P.energy = (P.energy || 0) + en;
        log(T('rs.energy', { n: en, total: P.energy }), who(P));
        text = strip(text, /you get (?:\{E\})+\.?/i);
      }
      /* monarca */
      const mon = monarchOf(text);
      if (mon) {
        const newMon = mon === 'self' ? P : (P === G.you ? G.ai : G.you);
        if (newMon) { try { G._monarch = newMon; } catch (e) {} }
        log(T('rs.monarch', { p: (newMon && newMon.name) || '' }), who(P));
        text = strip(text, /(?:you|target opponent|an opponent|each opponent) becomes? the monarch\.?/i);
      }
    } catch (e) {}
    return text;
  }

  const aplBase = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    if (!P || !card) return aplBase.apply(this, arguments);
    const permArg = arguments[4];
    const self = permArg || (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
    const oracle = enText(card);
    const next = handleText(P, self, oracle);
    return aplBase.call(this, P, next !== oracle ? Object.assign({}, card, { oracle: next }) : card, srcName, quiet, permArg);
  };

  /* ============================================================
     5 · MONARCA
     ============================================================ */
  if (typeof resolveCombat === 'function') {
    const combatBase = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      let wasMonarch = false, life0 = 0;
      try {
        wasMonarch = !!(G && G._monarch && G._monarch === defP);
        life0 = defP && defP.life;
      } catch (e) {}
      const r = combatBase.apply(this, arguments);
      try {
        if (wasMonarch && defP.life < life0 && atkP) {
          G._monarch = atkP;
          log(T('rs.monarch', { p: atkP.name || '' }), who(atkP));
        }
      } catch (e) {}
      return r;
    };
  }

  /* El monarca roba al final de su turno. Se paga al empezar el turno
     siguiente: el jugador que empieza no es el monarca. */
  if (typeof untapAll === 'function') {
    const untapBase = untapAll;
    untapAll = function (P) {
      const r = untapBase.apply(this, arguments);
      try {
        const M = G && G._monarch;
        if (M && P && M !== P && (M.lib || []).length) {
          const nm = M.lib.shift();
          (M.hand = M.hand || []).push(nm);
          log(T('rs.monarchDraw', { p: M.name || '' }), who(M));
          try { renderBoard(); } catch (e) {}
        }
      } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS = {
    version: VERSION,
    countersOnEnter, oilBonus, oilKw, energyGain, monarchOf,
    oilRemoval, oilPut, tokenAbility, tokenSacrificesForMana, shieldBreak, handleText
  };
})();
