// node tests/turn_unstick.mjs — el vigilante desbloquea un turno de la IA parado
import fs from 'node:fs'; import vm from 'node:vm';
let ok = 0, bad = 0; const t = (n, c) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n); } };
const bars = new Set(); const logs = []; let finished = 0, unstuck = 0;
const G = { turn: 'ai', turnNo: 5, phase: 'main1', over: false, auto: true, log: ['a'], you: { hand: [1], bf: [], gy: [], life: 20 }, ai: { hand: [1], bf: [], gy: [], life: 20 } };
const ctx = { G, LANG: 'es', console: { warn() {}, error() {}, log() {} }, setInterval: () => 0,
  document: { hidden: false, getElementById: id => (bars.has(id) ? { remove: () => bars.delete(id) } : null) },
  logLine: m => logs.push(m), finishAiTurn: () => { finished++; G.turn = 'you'; }, __stackInfo: () => ({ len: 1, paused: false }), __stackUnstick: () => { unstuck++; } };
ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync('js/turn_unstick.js', 'utf8'), ctx);
const U = ctx.__turnUnstick; let now = 1000;
t('primera medida: movimiento', U.check(now) === 'moving');
t('a los 3 s aún espera', U.check(now += 3000) === 'waiting');
t('a los 6 s lo libera, dice la causa y llama al desbloqueo', U.check(now += 3100) === 'freed' && unstuck === 1 && /pila/.test(logs[0]));
t('el volcado incluye el estado y los últimos registros', (() => { const d = U.dump(); return d.turno === 5 && Array.isArray(d.log); })());
t('si sigue parado tras la gracia, cierra el turno', U.check(now += 3600) === 'forced' && finished === 1);
// una persona con la barra abierta no pierde la mano
G.turn = 'ai'; G.auto = false; bars.add('stackAsk'); U.check(now += 1000);
t('con persona y barra abierta espera su cuenta atrás', U.check(now += 8000) === 'waiting-human');
// si hay movimiento no hace nada
bars.clear(); G.auto = true; U.check(now += 1000); G.log.push('b');
t('si el registro avanza, no interviene', U.check(now += 5000) === 'moving');
G.pending = { attackers: [] }; t('con bloqueos pendientes no toca nada', U.check(now += 9000) === 'idle');
console.log(`\n${bad ? '✗' : '✓'} ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
