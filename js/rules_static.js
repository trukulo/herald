/* ============================================================
   rules-static · bonus propios «as long as …» (DOM, FDN y resto)
   ------------------------------------------------------------
   Muchas criaturas llevan su bonus escrito como una frase con
   «as long as»:

     · «This creature gets +2/+2 as long as you have 25 or more
       life.» (Angel of Vitality)
     · «As long as you have 25 or more life, this creature has
       double strike.» (Twinblade Paladin)
     · «As long as there are two or more instant and/or sorcery
       cards in your graveyard, this creature gets +1/+0 and has
       haste.» (Ghitu Lavarunner)
     · «As long as you control a Dragon, this creature has
       flying.» (Kargan Dragonrider)
     · «Threshold — This creature gets +2/+1 as long as there
       are seven or more cards in your graveyard.» (Billowing
       Shriekmass)

   El motor no las leía: la criatura salía siempre con sus
   números base. Esta capa no toca `perm.a`, `perm.b` ni
   `perm.card.kw` (ahí pelean `rules_delirium` y otras capas).
   Se engancha donde el motor ya pregunta por el poder y las
   palabras clave de un permanente:

     · `bonusOf(x,'p'|'t')` — suma que entra en `pwOf`/`thOf`;
     · `staticKw(x,k)` — consultada por `hasKw`.

   La condición se lee con `window.condOk` (la de index.html) al
   escribir «if …» delante; si no está, hay lector propio para
   vidas, cementerio y «controlas un <subtipo>». Si no se conoce
   la condición, no se aplica nada.

   No se lee todavía: «If you would gain life, you gain that much
   life plus 1 instead» (Angel of Vitality). Es un reemplazo, no
   una estática; queda anotado en CAMBIOS.md.
   ============================================================ */
(() => {
  if (typeof bonusOf !== 'function' || typeof staticKw !== 'function') return;

  const VERSION = 'rules-static 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const KW = ['double strike', 'first strike', 'flying', 'trample', 'vigilance', 'haste',
    'lifelink', 'deathtouch', 'menace', 'reach', 'defender', 'hexproof', 'indestructible',
    'ward', 'prowess', 'flash', 'shroud', 'fear', 'intimidate'];
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const num = w => (/^\d+$/.test(w) ? +w : (NUM[w] || 0));
  const owner = x => {
    try { if (typeof ownerOf === 'function') return ownerOf(x); } catch (e) {}
    return null;
  };
  const typeOf = x => low(x && x.card && (x.card.type || x.card.type_line));

  /* ============================================================
     1 · LEER LA FRASE
     ============================================================ */

  /* devuelve [{ cond, a, b, kw: [...] }] de las frases «as long as» */
  function clauses(perm) {
    const txt = String((perm && perm.card && perm.card.oracle) || '');
    if (!/as long as/i.test(txt)) return [];
    const out = [];
    txt.split(/\r?\n/).forEach(line => {
      const plain = line.replace(/\([^)]*\)/g, '');          /* fuera el texto recordatorio */
      plain.split(/\.\s+/).forEach(sent => {
        const s = sent.trim().replace(/\.$/, '');
        const i = low(s).indexOf('as long as');
        if (i < 0) return;
        let cond, eff;
        if (i <= 3) {
          const rest = s.slice(i + 'as long as'.length).trim();
          const j = rest.indexOf(',');
          cond = (j >= 0 ? rest.slice(0, j) : rest).trim();
          eff = j >= 0 ? rest.slice(j + 1).trim() : '';
        } else {
          eff = s.slice(0, i).replace(/[,;—–-]+\s*$/, '').trim();
          cond = s.slice(i + 'as long as'.length).replace(/[,.]$/, '').trim();
        }
        if (!cond || !eff) return;
        const spec = { cond: cond, a: 0, b: 0, kw: [] };
        const m = low(eff).match(/gets \+(\d+)\/\+(\d+)/);
        if (m) { spec.a = +m[1]; spec.b = +m[2]; }
        const h = low(eff).match(/\bhas ([a-z ,]+)$/);
        if (h) {
          const parts = h[1].replace(/,/g, ' and ').split(/\s+and\s+/).map(x => x.trim()).filter(Boolean);
          parts.forEach(p => { if (KW.indexOf(p) >= 0) spec.kw.push(p); });
        }
        if (spec.a || spec.b || spec.kw.length) out.push(spec);
      });
    });
    return out;
  }

  /* ============================================================
     2 · LEER LA CONDICIÓN
     ============================================================ */
  function localCond(P, cond, perm) {
    const t = low(cond);
    const bf = (P && P.bf) || [];
    const isC = x => /creature/.test(typeOf(x)) || !!(x && x.card && x.card.creature);
    let m;
    /* Skyknight Squire: contadores propios */
    m = t.match(/^(?:this creature|it) has (\w+) or more \+1\/\+1 counters on it/);
    if (m) return !!perm && (perm.ctr || 0) >= num(m[1]);
    m = t.match(/^you have (\d+) or (more|less|fewer) life/);
    if (m) return m[2] === 'more' ? (+P.life >= +m[1]) : (+P.life <= +m[1]);
    m = t.match(/^there are (\w+) or more instant and\/or sorcery cards? in your graveyard/);
    if (m) {
      const g = ((P && P.gy) || []).filter(c => /instant|sorcery/.test(low((c && (c.type || (c.card && c.card.type))) || '')));
      return g.length >= num(m[1]);
    }
    m = t.match(/^there are (\w+) or more cards? in your graveyard/);
    if (m) return ((P && P.gy) || []).length >= num(m[1]);
    m = t.match(/^you control (?:an? |another )?([a-z]+)$/);
    if (m) return bf.some(x => (isC(x) || /artifact|enchantment|land|planeswalker/.test(typeOf(x))) && new RegExp('(^|[^a-z])' + m[1]).test(typeOf(x)));
    return null;                                    /* desconocida */
  }

  function condOn(perm, cond) {
    const P = owner(perm);
    if (!P || !cond) return false;
    /* «this creature has three or more +1/+1 counters on it» (Skyknight Squire) */
    const ct = low(cond).match(/has (two|three|four|five|\d+) or more \+1\/\+1 counters on it/);
    if (ct) return (perm.ctr || 0) >= ({ two: 2, three: 3, four: 4, five: 5 }[ct[1]] || +ct[1]);
    /* «any player controls a black permanent» (Knight of Grace / Malice) */
    const any = low(cond).match(/^any player controls an? (white|blue|black|red|green) permanent/);
    if (any) {
      const c = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[any[1]];
      return [G.you, G.ai].some(Q => ((Q && Q.bf) || []).some(x => {
        const k = x && x.card;
        if (!k || k.land) return false;
        return k.mana ? String(k.mana).indexOf(c) >= 0 : (k.ci || []).indexOf(c) >= 0;
      }));
    }
    try {
      if (typeof window !== 'undefined' && typeof window.condOk === 'function') {
        const r = window.condOk(P, 'if ' + cond);
        if (r === true || r === false) return r;
      }
    } catch (e) {}
    if (/counters on it/i.test(cond)) return localCond(P, cond, perm) === true;
    return localCond(P, cond) === true;
  }

  /* ============================================================
     3 · SUMAR EL BONUS
     ============================================================ */
  let busy = false;                                /* condOk puede preguntar por el poder */

  function selfBonus(perm, kind) {
    if (!perm || !perm.card || busy) return 0;
    busy = true;
    try {
      let p = 0, t = 0;
      clauses(perm).forEach(c => {
        if (!condOn(perm, c.cond)) return;
        p += c.a; t += c.b;
      });
      return kind === 'p' ? p : t;
    } finally { busy = false; }
  }

  function selfKw(perm, k) {
    if (!perm || !perm.card || busy) return false;
    const want = low(k);
    busy = true;
    try {
      return clauses(perm).some(c => c.kw.indexOf(want) >= 0 && condOn(perm, c.cond));
    } finally { busy = false; }
  }

  /* ============================================================
     4 · GANCHOS
     ============================================================ */
  const bonusBase = bonusOf;
  bonusOf = function (x, kind) {
    const n = bonusBase.apply(this, arguments);
    if (kind !== 'p' && kind !== 't') return n;
    return n + selfBonus(x, kind);
  };

  const kwBase = staticKw;
  staticKw = function (x, k) {
    if (kwBase.apply(this, arguments)) return true;
    return selfKw(x, k);
  };

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_STATIC = { version: VERSION, clauses, condOn, selfBonus, selfKw };
})();
