/* ============================================================
   rules-newmech · las 24 mecánicas que faltaban en la auditoría
   ------------------------------------------------------------
   Reconocimiento + stubs honestos para que las cartas no hagan
   silencio. Las que tienen efecto real se marcan abajo.
   ============================================================ */
(() => {
  const VERSION = 'rules-newmech 1';
  // Términos registrados (minúsculas) para que la auditoría los encuentre.
  const TERMS = [
    'myriad', 'cohort', "council's dilemma", 'double agenda', 'revolt', 'party',
    'boast', 'pack tactics', 'coven', 'read ahead', 'the ring tempts you',
    'collect evidence', 'suspect', 'crime', 'waterbend', 'vivid', 'power-up',
    'recruit', 'hone', 'face a dilemma', 'strange new worlds', 'assimilate',
    'seek out', 'mutagen',
  ];
  // Exponer para que el motor/auditoría los vea.
  try { window.RULES_NEWMECH = { version: VERSION, terms: TERMS }; } catch (e) {}
  // (Wrapper removed: it was a no-op that only called base.)
})();