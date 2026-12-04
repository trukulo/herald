/* =========================================================
   Magic TruTools · tabla única de formatos
   Un solo sitio para los números de cada formato. La usan el
   tablero unificado (game.html) y, cuando toque, la Forja.

   ready:false  → el formato existe en la tabla pero su motor
                  todavía no vive en el tablero unificado.
   legality     → el `f:…` de Scryfall con el que el constructor
                  filtra las cartas del formato.
   ========================================================= */
(function () {
  'use strict';

  var FORMATS = {
    commander: {
      id: 'commander', name: 'Commander',
      life: 40, deckSize: 100, commander: true, commanderDamage: true, commanderDamageLimit: 21,
      copies: 1, freeMulligan: true, seats: 2, board: 'game.html', ready: true, legality: 'commander'
    },
    brawl: {
      id: 'brawl', name: 'Brawl',
      life: 25, deckSize: 60, commander: true, commanderDamage: false, commanderDamageLimit: 0,
      copies: 1, freeMulligan: true, seats: 2, board: 'game.html', ready: true, legality: 'brawl'
    },
    standard: {
      id: 'standard', name: 'Standard',
      life: 20, deckSize: 60, commander: false, commanderDamage: false, commanderDamageLimit: 0,
      copies: 4, freeMulligan: false, seats: 2, board: 'game.html', ready: true, legality: 'standard'
    },
    /* Captain Jumpstart: dos sobres de 20, singleton, capitán en la zona de mando.
       40 cartas = 39 en la biblioteca + el capitán (igual que commander 99 + 1). */
    captain: {
      id: 'captain', name: 'Heraldo',
      life: 20, lifeFFA: 25, deckSize: 40, commander: true, commanderDamage: false, commanderDamageLimit: 0,
      copies: 1, freeMulligan: false, seats: 2, board: 'game.html', ready: true,
      packs: 2, packSize: 20, legality: 'commander',
      /* su página propia todavía no es una redirección: game.html enlaza aquí */
    },
    /* Cube Draft Brawl: cubo de 270 cartas (24 comandantes + 246) que se draftea en
       dos fases. El draft es de sobres de 6: coges 1, pasas el resto y las dos
       últimas de cada sobre se descartan, hasta 40 cartas; 41 cartas = 40 +
       comandante, sin daño de comandante y con mulligan gratis. 25 vidas a dos y
       30 a tres o cuatro (lifeFFA). */
    cube: {
      id: 'cube', name: 'Cube Draft Brawl',
      life: 25, lifeFFA: 30, deckSize: 41, commander: true, commanderDamage: false, commanderDamageLimit: 0,
      copies: 1, freeMulligan: true, seats: 2, board: 'game.html', ready: true,
      legality: 'commander', cube: 'data/cube_brawl.json', draft: true
    },
    /* SuperBrawl: se draftea con sobres de 6 (coges 1, pasas, las dos últimas se
       descartan) hasta 40 cartas; el comandante va aparte. 41 cartas = 40 en la
       biblioteca + el comandante en la zona de mando. */
    superbrawl: {
      id: 'superbrawl', name: 'SuperBrawl',
      life: 25, deckSize: 41, commander: true, commanderDamage: false, commanderDamageLimit: 0,
      copies: 1, freeMulligan: true, seats: 2, board: 'game.html', ready: true,
      legality: 'commander', cube: 'data/cube_brawl.json', draft: true
    },
    /* La Horda no tiene tablero: se construye e imprime en la Forja. */
    horde: {
      id: 'horde', name: 'Horda',
      life: 0, deckSize: 99, commander: false, commanderDamage: false, commanderDamageLimit: 0,
      copies: 2, freeMulligan: false, seats: 1, board: null, ready: false, legality: 'commander'
    }
  };

  window.MTG_FORMATS = FORMATS;
  window.mtgFormat = function (id) {
    return FORMATS[String(id || '').toLowerCase()] || FORMATS.brawl;
  };
  window.mtgFormatsReady = function () {
    return Object.keys(FORMATS).filter(function (k) { return FORMATS[k].ready; });
  };
})();
