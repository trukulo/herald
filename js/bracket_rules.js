/* bracket-rules · Game Changers, maná rápido y escalera de brackets en un solo sitio
   ---------------------------------------------------------------------------------
   Lo usan los tres tableros con bracket (`commander.html`, `brawl.html`, `standard.html`, vía
   `CMDG_GC`/`CMD_FAST`/`cmdBracketData`) y la Forja (`deckbuilder.html`, vía `deckPower()`).

   Antes cada archivo llevaba su propia copia de las dos listas y su propia escalera, con
   criterios distintos: la Forja contaba como Game Changer cualquier carta del top 500 de EDHREC
   y como maná rápido cualquier artefacto barato, y los tableros empezaban en el bracket 1.
   Con una sola fuente no se pueden desincronizar.

   `level(d)` recibe los contadores del mazo y devuelve 1-5:
     d = {gc, tut, extra, mld, fast, avg, int}   (Game Changers, tutores, turnos extra,
                                                 negación de tierras, maná rápido, CMC medio,
                                                 respuestas)
*/
(function () {
  'use strict';

  /* Lista cerrada de Game Changers de la guía de Wizards (febrero de 2025) */
  var GC = [
    "Ancient Tomb", "Gaea's Cradle", "Serra's Sanctum", "Mishra's Workshop", "The One Ring", "Rhystic Study",
    "Mystic Remora", "Smothering Tithe", "Esper Sentinel", "Drannith Magistrate", "Thassa's Oracle", "Opposition Agent",
    "Dauthi Voidwalker", "Notion Thief", "Consecrated Sphinx", "Jin-Gitaxias, Core Augur", "Vorinclex, Voice of Hunger",
    "Sheoldred, the Apocalypse", "Toxrill, the Corrosive", "Koma, Cosmos Serpent", "Hullbreaker Horror", "Seedborn Muse",
    "Survival of the Fittest", "Food Chain", "Defense of the Heart", "Tooth and Nail", "Expropriate", "Cyclonic Rift",
    "Mana Drain", "Force of Will", "Fierce Guardianship", "Teferi's Protection", "Enlightened Tutor", "Vampiric Tutor",
    "Demonic Tutor", "Mystical Tutor", "Imperial Seal", "Grim Tutor", "Diabolic Intent", "Urza, Lord High Artificer",
    "Yuriko, the Tiger's Shadow", "Winota, Joiner of Forces", "Narset, Parter of Veils", "Grand Arbiter Augustin IV",
    "Birthing Pod", "Underworld Breach", "Isochron Scepter", "Dramatic Reversal", "Field of the Dead", "Nykthos, Shrine to Nyx",
    "Cabal Coffers", "Winter Orb", "Tergrid, God of Fright", "Tinybones, Trinket Thief", "Orcish Bowmasters",
    "Ragavan, Nimble Pilferer", "Mox Diamond", "Mana Vault", "Chrome Mox", "Jeweled Lotus", "Mana Crypt", "Lion's Eye Diamond",
    "Timetwister", "Tolarian Academy", "Academy Rector", "Necropotence", "Ad Nauseam", "Doomsday", "Intuition", "Gamble"
  ];

  /* Maná rápido clásico: acelera en el turno 1-2 sin gastar la tierra del turno */
  var FAST = [
    "Mana Crypt", "Jeweled Lotus", "Chrome Mox", "Mox Diamond", "Mox Opal", "Lotus Petal", "Lion's Eye Diamond",
    "Mana Vault", "Grim Monolith", "Dark Ritual", "Cabal Ritual", "Culling the Weak", "Simian Spirit Guide",
    "Elvish Spirit Guide", "Ancient Tomb", "City of Traitors", "Gaea's Cradle", "Serra's Sanctum", "Mishra's Workshop",
    "Tolarian Academy", "Cabal Coffers", "Nykthos, Shrine to Nyx"
  ];

  var NAME = { 1: 'Exhibición', 2: 'Núcleo', 3: 'Mejorado', 4: 'Optimizado', 5: 'cEDH' };

  /* tutor de verdad: busca en la biblioteca algo que no sea una tierra */
  function isTutor(oracle) {
    var s = String(oracle || '').toLowerCase();
    if (s.indexOf('search your library for') < 0) return false;
    if (/search your library for[^.]{0,70}(basic land|land card|forest card|island card|swamp card|mountain card|plains card)/.test(s)) return false;
    return true;
  }

  function level(d) {
    d = d || {};
    var n = function (v) { return +v || 0; };
    var est = 2;   /* 2 · Núcleo = precon y casero equilibrado, donde está la mayoría */
    /* 1 · Exhibición: nada eficiente, curva alta y casi sin respuestas */
    if (!n(d.gc) && !n(d.tut) && !n(d.extra) && !n(d.mld) && !n(d.fast) && n(d.avg) >= 3.6 && n(d.int) <= 2) est = 1;
    /* 3 · Mejorado: admite hasta tres Game Changers */
    if (n(d.gc) >= 1 || n(d.tut) >= 3 || n(d.extra) >= 1 || n(d.fast) >= 3 || n(d.mld) >= 1) est = Math.max(est, 3);
    /* 4 · Optimizado: sin límite de Game Changers, muchos tutores o maná rápido */
    if (n(d.gc) >= 4 || n(d.tut) >= 6 || n(d.fast) >= 5 || (n(d.mld) >= 1 && n(d.tut) >= 3) ||
        (n(d.extra) >= 2 && n(d.tut) >= 3) || (n(d.gc) >= 1 && n(d.tut) >= 2 && n(d.extra) >= 1)) est = Math.max(est, 4);
    /* 5 · cEDH: curva bajísima con maná rápido y tutores, o ejército de Game Changers */
    if ((n(d.avg) <= 2.9 && n(d.fast) >= 6 && n(d.tut) >= 7 && n(d.gc) >= 3) ||
        (n(d.gc) >= 8 && n(d.tut) >= 8 && n(d.avg) <= 3.2)) est = 5;
    return est;
  }

  window.BR_RULES = {
    GC: new Set(GC), FAST: new Set(FAST),
    list: { gc: GC.slice(), fast: FAST.slice() },
    isTutor: isTutor, level: level, name: NAME
  };
})();
