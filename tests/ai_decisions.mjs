// node tests/ai_decisions.mjs — decisiones de la IA y del piloto automático con un motor simulado.
// Arranca el instalador real de js/ai_upgrade.js (whenReady) y prueba lo que queda instalado.
import fs from 'node:fs'; import vm from 'node:vm';
let ok = 0, bad = 0; const t = (n, c, i) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n, i === undefined ? '' : '→ ' + JSON.stringify(i)); } };
const src = fs.readFileSync(new URL('../js/ai_upgrade.js', import.meta.url), 'utf8');

function boot(opts = {}) {
  const calls = [];
  const mk = (id, name, p, tt, extra = {}) => ({ id, name, tapped: false, summoning: false, dmg: 0, a: 0, b: 0, pow: p, tou: tt,
    card: { name, creature: true, kw: extra.kw || [], type: 'Creature', cmc: extra.cmc || 2 }, ...extra.perm });
  const G = { turn: 'you', turnNo: 4, phase: 'main1', over: false, auto: !!opts.auto, diff: 'normal', selected: new Set(), pwTarget: null,
    you: { life: 20, hand: [], bf: [], lib: [], name: 'Tú' }, ai: { life: 20, hand: [], bf: [], lib: [], name: 'IA' } };
  const failNames = new Set(opts.fail || []);
  const cards = { Bad: { type: 'Creature', cmc: 5 }, Good1: { type: 'Creature', cmc: 2 }, Good2: { type: 'Creature', cmc: 2 } };
  const handlers = [];
  const ctx = {
    G, console: { log() {}, warn() {}, error() {} }, Math, Date, JSON, Promise, Set,
    setTimeout: f => { try { f(); } catch (e) { calls.push('ERR ' + e.message); } return 0; }, setInterval: () => 0,
    document: { readyState: 'loading', addEventListener: (n, f) => { if (n === 'DOMContentLoaded') handlers.push(f); }, querySelector: () => null },
    isCreature: x => !!(x && x.card && x.card.creature), pwOf: x => x.pow, thOf: x => x.tou,
    hasKw: (x, k) => ((x.card && x.card.kw) || []).includes(k),
    cardOf: () => null, cardOfSafe: n => (cards[n] ? { name: n, oracle: '', ...cards[n] } : null),
    canPay: () => true, costOf: () => ({ generic: 1, colors: {} }),
    renderBoard() {}, renderPhase() {}, logLine() {}, beginCombat() { G.phase = 'combat'; }, endTurn() { calls.push('endTurn'); },
    attackStep: async () => { calls.push('attackStep pw=' + G.pwTarget + ' n=' + G.selected.size); },
    aiPlayLand: () => false, aiBestLand: () => -1,
    playFromHand: (P, idx) => { const n = P.hand[idx]; if (failNames.has(n)) return false; P.hand.splice(idx, 1); calls.push('cast ' + n); return true; },
    aiCast: async () => 0, aiBlocks: () => ({}), aiAttack: async () => false, autoPlayYou: async () => {}, aiTurn: async () => {},
    aiMulligan: () => {}, finishAiTurn() {}, window: null,
    __simFast: true,
  };
  ctx.window = ctx; ctx.__ctxMk = mk;
  vm.createContext(ctx); vm.runInContext(src, ctx);
  handlers.forEach(f => f());              /* DOMContentLoaded → whenReady (el setTimeout simulado ejecuta ya) */
  return { ctx, G, calls, mk };
}

console.log('· aiCast');
{
  const { ctx, G, calls } = boot({ fail: ['Bad'] });
  G.ai.hand = ['Bad', 'Good1', 'Good2']; G.turn = 'ai';
  const n = await ctx.aiCast(G.ai, 8);
  t('una carta que no se puede lanzar ya no corta el turno: se lanzan las otras dos', n === 2 && calls.includes('cast Good1') && calls.includes('cast Good2'), calls);
}
{
  const { ctx, G, calls } = boot();
  G.ai.hand = ['Good1']; G.noSpellsFor = G.ai;
  const n = await ctx.aiCast(G.ai, 8);
  t('con «no se pueden lanzar hechizos» no lanza nada', n === 0 && !calls.some(c => c.startsWith('cast')), calls);
}
{
  const { ctx, G } = boot();
  const seen = [];
  ctx.EVERGREEN = { aiEquip: P => seen.push('equip') };
  ctx.__aiExtra = { levelUp: () => seen.push('level'), impulse: () => seen.push('impulse') };
  ctx.ACTIVATE = { aiUnearth: () => seen.push('unearth'), aiChannel: () => seen.push('channel') };
  ctx.PROTO = { aiReconfigure: () => seen.push('reconf') };
  G.ai.hand = ['Good1'];
  await ctx.aiCast(G.ai, 8);
  t('la IA recupera equipar, subir de nivel, impulso, resurgir, canalizar y reconfigurar', ['equip', 'level', 'impulse', 'unearth', 'channel', 'reconf'].every(x => seen.includes(x)), seen);
}
{
  const { ctx, G } = boot({ auto: true });
  const seen = [];
  ctx.aiUseAbilities = P => seen.push(P === G.you ? 'you' : 'ai');
  ctx.__aiExtra = { impulse: () => seen.push('impulse') };
  /* el enganche se coge de window.aiUseAbilities al instalar; se reinstala con el stub ya puesto */
  ctx.__aiUpgrade.install();
  G.you.hand = ['Good1'];
  await ctx.aiCast(G.you, 8);
  t('el piloto automático usa habilidades tras lanzar', seen.includes('you'), seen);
  t('el impulso de destierro sigue siendo solo de la IA', !seen.includes('impulse'), seen);
}

console.log('· piloto automático');
{
  const { ctx, G, calls, mk } = boot({ auto: true });
  G.you.bf = [mk(1, 'Grande', 4, 4)];
  const pw = { id: 90, name: 'Jace', tapped: false, loyalty: 3, card: { name: 'Jace', type: 'Legendary Planeswalker — Jace', creature: false } };
  G.ai.bf = [pw];
  await ctx.autoPlayYou();
  t('ataca y apunta al planeswalker que puede matar', calls.some(c => c === 'attackStep pw=90 n=1'), calls);
  t('termina su turno', calls.includes('endTurn'), calls);
}
{
  const { ctx, G, calls, mk } = boot({ auto: true });
  G.you.bf = [mk(1, 'Grande', 4, 4)];
  G.ai.life = 4;
  G.ai.bf = [{ id: 90, name: 'Jace', tapped: false, loyalty: 3, card: { name: 'Jace', type: 'Planeswalker', creature: false } }];
  await ctx.autoPlayYou();
  t('si el daño es letal para el jugador, va a la cara y no al planeswalker', calls.some(c => c === 'attackStep pw=null n=1'), calls);
}

console.log('· bloqueos');
{
  const { ctx, G, mk } = boot();
  const atk = mk(10, 'Atacante 5/5', 5, 5), blk = mk(11, 'Defensor 3/3', 3, 3);
  G.ai.bf = [atk]; G.you.bf = [blk]; G.you.life = 4;     /* con 4 de vida bloquea sí o sí */
  const sinReglas = ctx.aiBlocks([atk], G.you, G.ai);
  t('sin restricciones, bloquea para sobrevivir', sinReglas[10] === 11, sinReglas);
  ctx.RULES = { canItBlock: (a, b) => false };           /* p. ej. paso de tierra o miedo */
  const conReglas = ctx.aiBlocks([atk], G.you, G.ai);
  t('un bloqueo que las reglas prohíben se descarta', conReglas[10] === undefined, conReglas);
}

console.log('· ritmo');
{
  const { ctx } = boot();
  ctx.__aiPace = ms => Math.round(ms * 0.6);             /* el de index.html */
  ctx.__aiUpgrade.install();
  ctx.__aiSetSpeed('instant');
  t('__aiPace respeta el modo instant (1000 ms → 90)', ctx.__aiPace(1000) === 90, ctx.__aiPace(1000));
  ctx.__aiSetSpeed('normal');
  t('en modo normal solo queda el 60 % de index.html (1000 → 600)', ctx.__aiPace(1000) === 600, ctx.__aiPace(1000));
}

console.log(bad ? `\n${bad} fallos` : `\n${ok} comprobaciones en verde`);
process.exit(bad ? 1 : 0);
