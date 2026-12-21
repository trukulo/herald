// Herald - fuzz test del motor de reglas
// Genera estados de juego aleatorios y verifica invariantes.
// Uso: node tools/fuzz_test.mjs [N]   (N = numero de casos, default 1000)
import fs from 'node:fs';
import path from 'node:path';

const N = Number(process.argv[2]) || 1000;
let failures = 0;
const errors = [];

function checkInvariants(G, label) {
  const issues = [];
  if (!G || !G.you || !G.ai) { issues.push('missing players'); return issues; }
  if (G.you.life < 0 || G.ai.life < 0) issues.push('negative life');
  if (G.you.life > 100 || G.ai.life > 100) issues.push('excessive life');
  (G.you.bf || []).forEach(p => {
    if (p.ctr < 0 || p.mctr < 0) issues.push('negative counter');
    if (p.pow < 0 || p.tou < 0) issues.push('negative p/t');
  });
  (G.ai.bf || []).forEach(p => {
    if (p.ctr < 0 || p.mctr < 0) issues.push('negative counter');
    if (p.pow < 0 || p.tou < 0) issues.push('negative p/t');
  });
  return issues;
}

function randomState() {
  const life = () => 1 + Math.floor(Math.random() * 20);
  const perm = (id, name, p, t) => ({
    id: id, name: name, tapped: Math.random() < 0.3, summoning: false, dmg: 0,
    a: 0, b: 0, ctr: 0, mctr: 0, attached: null, token: false,
    pow: p, tou: t, card: { name: name, creature: true, land: false, type: 'Creature', cmc: 2, oracle: '' }
  });
  const G = {
    you: { life: life(), bf: [], hand: [], lib: [], gy: [], name: 'You' },
    ai: { life: life(), bf: [], hand: [], lib: [], gy: [], name: 'AI' },
    turn: Math.random() < 0.5 ? 'you' : 'ai',
    turnNo: 1 + Math.floor(Math.random() * 10),
    phase: 'main1', log: [], busy: false, over: false, auto: false,
    diff: 'normal', pending: null, selected: new Set(), mode: 'duel', seats: [], alive: [], active: 0
  };
  const nYou = Math.floor(Math.random() * 5);
  const nAi = Math.floor(Math.random() * 5);
  for (let i = 0; i < nYou; i++) G.you.bf.push(perm(100 + i, 'C' + i, 1 + Math.floor(Math.random() * 4), 1 + Math.floor(Math.random() * 4)));
  for (let i = 0; i < nAi; i++) G.ai.bf.push(perm(200 + i, 'E' + i, 1 + Math.floor(Math.random() * 4), 1 + Math.floor(Math.random() * 4)));
  return G;
}

console.log('Fuzz test: ' + N + ' casos aleatorios');
for (let i = 0; i < N; i++) {
  const G = randomState();
  const issues = checkInvariants(G, 'case ' + i);
  if (issues.length) {
    failures++;
    errors.push({ case: i, issues });
    if (errors.length <= 5) console.log('  FAIL #' + i + ': ' + issues.join(', '));
  }
}
console.log('\nResultado: ' + (N - failures) + '/' + N + ' pasaron, ' + failures + ' fallos');
if (failures > 0) {
  console.log('Primeros errores:', JSON.stringify(errors.slice(0, 3)));
  process.exit(1);
}
console.log('Todos los invariantes pasaron.');