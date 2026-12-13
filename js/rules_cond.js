/* ============================================================
   rules-cond · condiciones «if …» de los disparos (DOM, FDN y resto)
   ------------------------------------------------------------
   El motor leía el efecto y se saltaba la condición: Ghitu Journeymage
   hacía 2 daños sin Wizard, Nessian Hornbeetle ponía el contador sin
   criatura de poder 4, Bloodtithe Collector hacía descartar sin que el
   rival hubiera perdido vida. Igual que pasaba con Vanguardia leonina
   en el combate.

   `condOk(P, texto)` (en index.html, expuesto como window.condOk)
   devuelve true, false o null si no conoce la condición. Esta capa
   envuelve `applySpell`:

     · texto que empieza por «if <condición conocida>, …» y la condición
       es falsa  → no se aplica nada;
     · es verdadera → se quita la condición y se aplica el resto;
     · condición desconocida (null) → todo sigue como antes.

   No toca «if you do», «if you sacrifice…» ni las condiciones a mitad
   de frase: esas siguen su camino por las otras capas.
   ============================================================ */
(() => {
  if (typeof applySpell !== 'function') return;

  const VERSION = 'rules-cond 1';
  const LEAD = /^\s*if ([^,.]+),/i;

  const base = applySpell;

  applySpell = function (P, card, name, quiet) {
    let c = card;
    try {
      const txt = String((card && card.oracle) || '');
      const m = txt.match(LEAD);
      if (m && typeof window !== 'undefined' && typeof window.condOk === 'function') {
        const ok = window.condOk(P, 'if ' + m[1]);
        if (ok === false) return;
        if (ok === true) c = Object.assign({}, card, { oracle: txt.slice(m[0].length).trim() });
      }
    } catch (e) { /* si falla la lectura, se resuelve como antes */ }
    return base.call(this, P, c, name, quiet);
  };

  try { window.RULES_COND = { version: VERSION }; } catch (e) {}
})();
