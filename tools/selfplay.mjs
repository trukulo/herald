// Herald · torneo de auto-juego (IA vs IA)
// Ejecuta N partidas con la IA en ambos bandos y reporta resultados.
// Uso: node tools/selfplay.mjs [N] [diff]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const N = Number(process.argv[2]) || 10;
const diff = process.argv[3] || 'normal';

console.log(`Self-play: ${N} partidas, dificultad ${diff}`);

// Nota: este script requiere el motor del juego cargado en un entorno JS.
// Como el motor es un navegador, este script documenta la estructura esperada.
// Para ejecutarlo de verdad, usar el navegador con ?auto=1 o un headless browser.

const results = { wins: { you: 0, ai: 0 }, draws: 0, errors: 0, turns: [] };

console.log('Para ejecutar self-play en el navegador:');
console.log('  1. Abrir index.html en el navegador');
console.log('  2. Ejecutar en consola:');
console.log('     window.__selfplay = async function(N){');
console.log('       var wins={you:0,ai:0},turns=[];');
console.log('       for(var i=0;i<N;i++){');
console.log('         startGame(); G.diff="' + diff + '";');
console.log('         while(!G.over){ await (G.turn==="you"?autoPlayYou():aiTurn()); }');
console.log('         wins[G.winner==="you"?"you":"ai"]++; turns.push(G.turnNo);');
console.log('       }');
console.log('       console.log("Resultados:", wins, "turnos promedio:", turns.reduce((a,b)=>a+b,0)/turns.length);');
console.log('       return {wins,turns};');
console.log('     };');
console.log('  3. Llamar: await __selfplay(' + N + ')');
console.log('');
console.log('Estructura de resultado esperada: { wins: {you, ai}, turns: [...] }');

fs.writeFileSync(path.join(root, 'tools', 'selfplay_browser.js'), `
// Pegar en la consola del navegador para ejecutar self-play
window.__selfplay = async function(N, diff){
  diff = diff || 'normal';
  var wins = { you: 0, ai: 0 }, turns = [], errors = 0;
  for (var i = 0; i < N; i++) {
    try {
      startGame();
      G.diff = diff;
      G.auto = true;
      var guard = 0;
      while (!G.over && guard < 200) {
        guard++;
        if (G.turn === 'you') { await autoPlayYou(); }
        else { await aiTurn(); }
      }
      if (G.over) {
        wins[G.winner === 'you' ? 'you' : 'ai']++;
        turns.push(G.turnNo);
      } else {
        errors++;
        console.warn('Partida ' + (i+1) + ' no terminó');
      }
    } catch (e) {
      errors++;
      console.error('Error en partida ' + (i+1), e);
    }
  }
  var avg = turns.length ? (turns.reduce(function(a,b){return a+b;},0)/turns.length).toFixed(1) : 0;
  console.log('Self-play ' + N + ' partidas (' + diff + '):', wins, 'turnos promedio:', avg, 'errores:', errors);
  return { wins: wins, turns: turns, errors: errors };
};
console.log('Listo: ejecutar await __selfplay(' + N + ', "' + diff + '")');
`);
console.log('Script para navegador guardado en tools/selfplay_browser.js');
EOF
node tools/selfplay.mjs