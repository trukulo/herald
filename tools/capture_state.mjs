// Herald · captura de estado de juego para tests de regresión
// Genera un snippet para guardar en consola del navegador.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

fs.writeFileSync(path.join(root, 'tools', 'capture_state_browser.js'), `
// Pegar en la consola del navegador para capturar el estado actual
window.__captureState = function(){
  if (!G || !G.you) { console.error('No hay partida en curso'); return null; }
  var snap = {
    turn: G.turn, turnNo: G.turnNo, phase: G.phase,
    you: { life: G.you.life, bf: G.you.bf.map(function(p){ return {name: p.card && p.card.name, pow: p.pow, tou: p.tou, ctr: p.ctr, mctr: p.mctr, tapped: p.tapped, token: p.token}; }),
           hand: G.you.hand.slice(), lib: G.you.lib.length, gy: G.you.gy.slice() },
    ai: { life: G.ai.life, bf: G.ai.bf.map(function(p){ return {name: p.card && p.card.name, pow: p.pow, tou: p.tou, ctr: p.ctr, mctr: p.mctr, tapped: p.tapped, token: p.token}; }),
          hand: G.ai.hand.length, lib: G.ai.lib.length, gy: G.ai.gy.slice() }
  };
  var json = JSON.stringify(snap, null, 2);
  console.log('Estado capturado:');
  console.log(json);
  // Copiar al portapapeles si es posible
  try { navigator.clipboard.writeText(json); console.log('Copiado al portapapeles'); } catch(e) {}
  return snap;
};
console.log('Listo: ejecutar __captureState()');
`);
console.log('Script guardado en tools/capture_state_browser.js');
EOF
node tools/capture_state.mjs