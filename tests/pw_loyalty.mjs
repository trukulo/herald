// node tests/pw_loyalty.mjs — lealtad de planeswalkers (sincronización y elección de la IA)
import fs from 'node:fs';
import vm from 'node:vm';
let ok = 0, bad = 0;
const t = (n, c) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n); } };
const src = fs.readFileSync(new URL('../js/saga_pw.js', import.meta.url), 'utf8');
const mk = (name, oracle, loyalty) => ({ id: Math.random(), name, card: { name, type: 'Legendary Planeswalker — X', oracle, loyalty, creature: false }, loyalty, tapped: false });
const cre = (p, tt) => ({ id: Math.random(), name: 'c', card: { name: 'c', type: 'Creature', creature: true }, pw: p, th: tt });
const G = { turn: 'ai', turnNo: 3, phase: 'main1', over: false, you: { bf: [], gy: [], life: 20 }, ai: { bf: [], gy: [], life: 20 } };
const ctx = { G, console, document: { getElementById: () => null, querySelector: () => null, createElement: () => ({ classList: { add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [] }), body: { appendChild() {} } },
  I18N: { es: {}, en: {}, fr: {} }, applySpell() {}, playFromHand() {}, logLine() {}, t: k => k, renderBoard() {}, checkDeaths() {},
  isPW: c => /planeswalker/i.test(String((c && c.type) || '')), isCreature: x => !!(x && x.card && x.card.creature), pwOf: x => x.pw || 0 };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(src, ctx);
const ORA = '+1: Draw a card.\n−2: Destroy target creature.\n−6: You get an emblem with "Creatures you control get +2/+2."';
// ---- sincronización ----
{
  const pw = mk('Test', ORA, 4); G.you.bf = [pw]; G.ai.bf = [];
  ctx.renderBoard();
  t('al aparecer, loy y loyalty coinciden', pw.loy === 4 && pw.loyalty === 4);
  pw.loyalty += 1;                    // el panel nativo solo tocaba `loyalty`
  ctx.renderBoard();
  t('un +1 hecho sobre `loyalty` ya no se deshace', pw.loyalty === 5 && pw.loy === 5);
  pw.loy += 1;                        // otras capas (robar → +1) solo tocaban `loy`
  ctx.renderBoard();
  t('un +1 hecho sobre `loy` se adopta', pw.loyalty === 6);
  pw.loyalty -= 3;                    // daño de combate
  ctx.renderBoard();
  t('el daño sigue bajando la lealtad', pw.loyalty === 3 && pw.loy === 3);
}
// ---- elección de la IA ----
{
  G.you.bf = []; G.ai.bf = [];
  const pw = mk('Test', ORA, 4); G.ai.bf = [pw]; pw._loyTurn = undefined;
  ctx.renderBoard(); G.ai.bf = [pw];
  const pick = () => ctx.__pwPick(G.ai, pw);
  t('sin criaturas rivales sube lealtad (+1)', pick() && pick().n === 1);
  G.you.bf = [cre(3, 3)];
  t('con una amenaza rival usa la habilidad que la elimina (−2)', pick() && pick().n === -2);
  pw.loyalty = 7; pw.loy = 7; G.you.bf = [];
  t('con lealtad para el ultimate, lo usa (−6)', pick() && pick().n === -6);
  pw.loyalty = 1; pw.loy = 1; G.you.bf = [cre(3, 3)];
  t('con lealtad 1 no puede pagar −2 y sube (+1)', pick() && pick().n === 1);
}
console.log(`\n${bad ? '✗' : '✓'} ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
