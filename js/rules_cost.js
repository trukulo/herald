/* ============================================================
   rules-cost · «This spell costs {N} less to cast» (123 cartas)
   ------------------------------------------------------------
   El motor cobraba siempre el coste completo. Esta capa lee la
   frase de la carta y resta maná genérico antes de cobrar:

     · «costs {N} less to cast» sin condición.
     · «… for each <tipo o subtipo> you control»: cuenta tus
       permanentes (artefactos, encantamientos, Equipment, Gate,
       Trasgos…), tus criaturas, los tipos de tierra básica y los
       colores distintos entre tus permanentes.
     · «… if you control a/an <tipo o subtipo>»: mira si tienes
       alguno. También «a creature with power N or greater» y «a
       creature with <palabra clave>».

   El gancho es `costOf(card)`: se envuelve y devuelve el coste ya
   rebajado. Quién lanza se deduce de la mano que tiene la carta
   (o del último `playFromHand`), así que la mano, el aviso de
   «no te llega el maná» y la IA ven el mismo coste.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - La rebaja solo quita maná genérico (CR 601.2f): una carta
       con solo símbolos de color no se abarata.
     - No se leen «if it targets …» (necesita el objetivo), ni
       «where X is …» (devoción, mayor poder, vida perdida), ni
       «for each card in your graveyard», ni «… this way».
     - «for each other creature» cuenta también la propia carta si
       ya está en el campo.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof costOf !== 'function') return;

  const VERSION = 'rules-cost 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');

  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const has = (x, k) => (typeof hasKw === 'function'
    ? hasKw(x, k)
    : (x && x.card && (x.card.kw || []).map(low).indexOf(low(k)) >= 0));
  const powOfX = x => (typeof pwOf === 'function' ? pwOf(x) : (Number(x && x.pow) || 0) + (Number(x && x.a) || 0));
  const typeOf = x => low(x && x.card && x.card.type);

  /* ============================================================
     1 · LEER LAS FRASES
     ============================================================ */
  function clauses(text) {
    const out = [];
    const re = /(?:costs?|and) \{(\d+)\} less to cast([^.\n]*)/gi;
    let m;
    while ((m = re.exec(String(text || '')))) {
      const n = +m[1] || 0;
      const tail = low(m[2] || '').trim();
      if (!n || /where x is/.test(tail)) continue;          /* «where X is …» no se lee */
      const each = tail.match(/^,?\s*for each (.+?) you control\b/);
      if (each) { out.push({ n: n, kind: 'each', desc: each[1].trim() }); continue; }
      const gy = tail.match(/^,?\s*for each (.+?) in your graveyard\b/);
      if (gy) { out.push({ n: n, kind: 'gy', desc: gy[1].trim() }); continue; }
      const own = tail.match(/^,?\s*if you control (?:a|an) (.+)$/);
      if (own) {
        out.push({ n: n, kind: 'own', desc: own[1].split(/\s+and\s+\{/)[0].trim() });
        continue;
      }
      /* coste reducido si se recogió evidencia */
      if (/evidence was collected/.test(tail)) { out.push({ n: n, kind: 'evidence', desc: '' }); continue; }
      /* otra condición conocida pero no leída (objetivo, bargin, cementerio…) */
      if (/^,?\s*(if|for each|as long as)\b/.test(tail)) continue;
      out.push({ n: n, kind: 'flat', desc: '' });            /* «costs {2} less to cast» */
    }
    return out;
  }

  /* ============================================================
     2 · CONTAR PERMANENTES
     ============================================================ */
  const BASIC = ['plains', 'island', 'swamp', 'mountain', 'forest'];
  const COLORS = { w: 1, u: 1, b: 1, r: 1, g: 1 };

  function matchDesc(x, desc) {
    const d = desc.trim().replace(/^(a|an)\s+/, '').replace(/^other\s+/, '');
    if (!d) return false;
    let m = d.match(/^creature with power (\d+) or greater/);
    if (m) return isCrea(x) && powOfX(x) >= +m[1];
    m = d.match(/^creature with ([a-z ]+)$/);
    if (m) return isCrea(x) && has(x, m[1].trim());
    if (d === 'creature') return isCrea(x);
    if (d === 'permanent') return true;
    if (d === 'artifact creature') return typeOf(x).indexOf('artifact') >= 0 && isCrea(x);
    if (!/^[a-z ]+$/.test(d)) return false;
    return typeOf(x).indexOf(' ' + d) >= 0 || typeOf(x).indexOf(d) >= 0;
  }

  function countEach(P, desc) {
    const d = low(desc).trim();
    const bf = (P && P.bf) || [];
    if (/^basic land type among lands/.test(d)) {
      const seen = {};
      bf.forEach(x => {
        if (typeOf(x).indexOf('land') < 0) return;
        BASIC.forEach(b => { if (x.card && low(x.card.name).indexOf(b) >= 0) seen[b] = 1; });
      });
      return Object.keys(seen).length;
    }
    if (/^color among permanents/.test(d)) {
      const seen = {};
      bf.forEach(x => {
        const ci = (x && x.card && (x.card.ci || x.card.colors)) || [];
        (Array.isArray(ci) ? ci : String(ci).split('')).forEach(k => {
          if (COLORS[low(k)]) seen[low(k)] = 1;
        });
      });
      return Object.keys(seen).length;
    }
    if (/this way|counter|attacked and wasn't blocked|target\b/.test(d)) return 0;
    return bf.filter(x => x && x.card && matchDesc(x, d)).length;
  }

  /* cartas del cementerio por tipo (para «for each creature card in your
     graveyard»); el cementerio guarda nombres, no cartas */
  function countGY(P, desc) {
    const d = low(desc);
    const list = (P && P.gy) || [];
    const cardOf = n => {
      try {
        if (typeof cardOfSafe === 'function') return cardOfSafe(n);
        return n && typeof n === 'object' ? n : null;
      } catch (e) { return null; }
    };
    return list.filter(n => {
      const c = cardOf(n);
      const t = low(c && c.type);
      if (/^instant and sorcery/.test(d)) return /instant|sorcery/.test(t);
      if (/^creature/.test(d)) return /creature/.test(t);
      return true;
    }).length;
  }

  /* ============================================================
     3 · LA REBAJA DE UNA CARTA
     ============================================================ */
  function owns(P, card) {
    if (!P || !card || card.name == null) return false;
    return (P.hand || []).some(n => n != null && low(n) === low(card.name));
  }

  let lastCaster = null;

  function casterOf(card) {
    if (owns(G.you, card)) return G.you;
    if (owns(G.ai, card)) return G.ai;
    if (lastCaster && card && card.name != null &&
      low(lastCaster.name) === low(card.name)) return lastCaster.P;
    return null;
  }

  function reductionFor(P, card) {
    if (!P || !card) return 0;
    const text = enText(card);
    let total = 0;
    if (/less to cast/i.test(text)) {
    clauses(text).forEach(c => {
      if (c.kind === 'flat') total += c.n;
      else if (c.kind === 'each') total += c.n * countEach(P, c.desc);
      else if (c.kind === 'gy') total += c.n * countGY(P, c.desc);
      else if (c.kind === 'own') {
        if (((P.bf) || []).some(x => x && x.card && matchDesc(x, c.desc))) total += c.n;
      }
      else if (c.kind === 'evidence') {
        if (P && P._evidenceCollected) total += c.n;
      }
    });
    }
    /* Power-up: reduce coste por su coste de mana si entro este turno */
    if (/power-up/i.test(text) && P && card && (card._enteredThisTurn || card.born === G.turnNo)) {
      try { total += (card.cmc || 0); } catch (e) {}
    }
    /* Waterbend: coste adicional pagable girando artefactos/criaturas */
    const wb = text.match(/waterbend \{(\d+)\}/i);
    if (wb) {
      const n = +wb[1] || 0;
      const pool = ((P && P.bf) || []).filter(x => x && !x.tapped && x.card && (/artifact/i.test(String(x.card.type||'')) || /creature/i.test(String(x.card.type||''))));
      total += Math.min(n, pool.length);
    }
    return Math.max(0, total);
  }

  function applyReduction(cost, card) {
    if (!cost || !card || !card.name) return cost;
    const P = casterOf(card);
    if (!P) return cost;
    const red = reductionFor(P, card);
    if (!red) return cost;
    return Object.assign({}, cost, { generic: Math.max(0, (cost.generic || 0) - red) });
  }

  /* ---------- gancho: costOf ---------- */
  const costBase = costOf;
  costOf = function (card) {
    const c = costBase.apply(this, arguments);
    try { return applyReduction(c, card); } catch (e) { return c; }
  };

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      const nm = (asCommander ? (P && P.cmd && P.cmd.name) : (P && P.hand && P.hand[idx])) || null;
      const prev = lastCaster;
      lastCaster = nm ? { P: P, name: nm } : null;
      try { return playBase.apply(this, arguments); }
      finally { lastCaster = prev; }
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.COSTRED = { version: VERSION, clauses, countEach, countGY, matchDesc, reductionFor, applyReduction };
})();
