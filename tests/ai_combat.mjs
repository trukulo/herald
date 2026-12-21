// node tests/ai_combat.mjs — combate de la IA (attackOk, evaluateCombat, riesgo/recompensa) sin navegador
import fs from 'node:fs'; import vm from 'node:vm';
const src = fs.readFileSync('js/ai_upgrade.js', 'utf8');
const G = { you: { life: 20, bf: [], hand: [], lib: [] }, ai: { life: 20, bf: [], hand: [], lib: [] }, turn: 'you', turnNo: 3 };
const ctx = {
  G, console, setTimeout: () => 0, Math, Date, JSON, Promise,
  document: { readyState: 'loading', addEventListener() {}, querySelector() { return null; } },
  isCreature: x => !!(x && x.card && x.card.creature),
  pwOf: x => x.pow, thOf: x => x.tou,
  cardOf: () => null, cardOfSafe: n => ({ land: /^(Forest|Island)$/.test(n), cmc: /^(Forest|Island)$/.test(n) ? 0 : 2, mana: '{G}' }), hasKw: (x, k) => ((x.card && x.card.kw) || []).includes(k),
};
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(src, ctx);
let res;
try { res = ctx.__aiTest(); } catch (e) { console.log('EXCEPCIÓN en __aiTest:', e.name + ': ' + e.message); process.exit(1); }
let bad = 0;
for (const r of res) { if (!r.ok) bad++; console.log(r.ok ? '  ✓' : '  ✗', r.n, r.ok ? '' : '→ ' + JSON.stringify(r.i)); }
console.log(bad ? `${bad} fallos` : 'todo en verde'); process.exit(bad ? 1 : 0);
