/* ============================================================
   rules-evidence · Collect evidence N (MKM)
   ------------------------------------------------------------
   Coste adicional opcional: exilia cartas del cementerio con valor
   de maná total >= N. Si se paga, las frases «if evidence was
   collected» se aplican; si no, se quitan.
   ============================================================ */
(() => {
  const VERSION = 'rules-evidence 1';
  function low(s) { return String(s || '').toLowerCase(); }
  function mvOf(c) { return Number((c && (c.cmc || (c.card && c.card.cmc))) || 0); }

  function parseN(text) {
    const m = String(text || '').match(/collect evidence (\d+|x)/i);
    if (!m) return 0;
    if (m[1].toLowerCase() === 'x') return 0;
    return +m[1] || 0;
  }

  function canCollect(P, N) {
    if (!P || !N) return false;
    const gy = (P.gy || []);
    const total = gy.reduce((a, nm) => {
      // gy stores names; need card. Try cardOfSafe.
      let c = null;
      try { c = (typeof cardOfSafe === 'function') ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      return a + (c ? mvOf(c) : 0);
    }, 0);
    return total >= N;
  }

  function doCollect(P, N) {
    if (!canCollect(P, N)) return false;
    const gy = (P.gy || []).slice();
    // map names to cards
    const items = gy.map(nm => {
      let c = null;
      try { c = (typeof cardOfSafe === 'function') ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      return { nm, c, mv: c ? mvOf(c) : 0 };
    }).filter(x => x.mv > 0);
    // greedy: highest MV first
    items.sort((a, b) => b.mv - a.mv);
    const chosen = [];
    let sum = 0;
    for (const it of items) {
      if (sum >= N) break;
      chosen.push(it);
      sum += it.mv;
    }
    if (sum < N) return false;
    // exile chosen
    const chosenNames = new Set(chosen.map(x => x.nm));
    P.gy = (P.gy || []).filter(nm => !chosenNames.has(nm));
    if (!P.exile) P.exile = [];
    chosen.forEach(x => { if (!P.exile.includes(x.nm)) P.exile.push(x.nm); });
    try { if (typeof logLine === 'function') logLine('Collect evidence ' + N, (P === (typeof G !== 'undefined' ? G.you : null)) ? 'you' : 'ai'); } catch (e) {}
    return true;
  }

  function cleanEvidenceText(text, collected) {
    const t = String(text || '');
    if (!/collect evidence/i.test(t)) return t;
    if (collected) {
      return t.replace(/\bif evidence was collected,?\s*/gi, '');
    }
    // not collected: drop sentences/clauses that require evidence
    const sents = t.split(/(?<=[.!?])\s+/);
    const keep = sents.filter(s => !/evidence was collected/i.test(s));
    return keep.join(' ');
  }

  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      if (!P || !card) return base.apply(this, arguments);
      const oracle = String(card.en || card.oracle || card.oracle_en || '');
      if (/collect evidence/i.test(oracle)) {
        const next = cleanEvidenceText(oracle, !!P._evidenceCollected);
        if (next !== oracle) {
          const patch = { oracle: next };
          if (card.en != null) patch.en = next;
          if (card.oracle_en != null) patch.oracle_en = next;
          card = Object.assign({}, card, patch);
        }
      }
      return base.call(this, P, card, srcName, quiet);
    };
  }

  if (typeof playFromHand === 'function') {
    const base = playFromHand;
    playFromHand = function (P, idx, asCommander, asAdventure) {
      let c = null;
      try {
        const nm = asCommander ? (P.cmd && P.cmd.name) : P.hand[idx];
        c = nm ? ((typeof cardOfSafe === 'function') ? cardOfSafe(nm) : null) : null;
      } catch (e) { c = null; }
      const text = String((c && (c.en || c.oracle)) || '');
      let collected = false;
      if (c && !asCommander && /collect evidence/i.test(text)) {
        const N = parseN(text);
        if (N > 0 && canCollect(P, N)) {
          // auto-collect for both human and AI (like bargain)
          collected = doCollect(P, N);
        }
      }
      const prev = P._evidenceCollected;
      if (collected) P._evidenceCollected = true;
      let ok = false;
      try {
        ok = base.apply(this, arguments);
      } finally {
        P._evidenceCollected = prev;
      }
      return ok;
    };
  }

  try { window.RULES_EVIDENCE = { version: VERSION, doCollect: doCollect, canCollect: canCollect, parseN: parseN }; } catch (e) {}
  try { window.doCollectEvidence = doCollect; } catch (e) {}
})();
