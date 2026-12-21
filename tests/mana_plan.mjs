// node tests/mana_plan.mjs — pago automático y plan de gasto de maná
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let ok = 0, bad = 0; const t = (n, c) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n); } };
function extract(file, name) {
  const at = file.indexOf('function ' + name + '('); let i = file.indexOf('{', at), d = 0, q = '', e = false;
  for (; i < file.length; i++) { const ch = file[i]; if (e) { e = false; continue; } if (ch === '\\') { e = true; continue; }
    if (q) { if (ch === q) q = ''; continue; } if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
    if (ch === '{') d++; else if (ch === '}') { d--; if (!d) return file.slice(at, i + 1); } }
}
// ---- payMana real ----
const CARDS = { Bear: { name: 'Bear', cost: { generic: 1, colors: { G: 1 } } }, Angel: { name: 'Angel', cost: { generic: 0, colors: { W: 1 } } } };
const ctx = { cardOfSafe: n => CARDS[n], costOf: c => c.cost, isCreature: () => false, untapBack: l => l.forEach(x => { x.tapped = false; }),
  manaUnits: x => (x.col ? [[x.col]] : []) };
const src = extract(html, 'payMana') + '\nreturn payMana;';
const payMana = new Function(...Object.keys(ctx), src)(...Object.values(ctx));
const land = (c, id) => ({ id, col: c, tapped: false, card: { name: c } });
{
  // 2 Bosques + 2 Llanuras; mano: Bear (1G) y Angel (W). Pagar «2 genéricos» no debe dejar sin W ni G para la mano.
  const P = { hand: ['Bear', 'Angel'], bf: [land('G', 1), land('G', 2), land('W', 3), land('W', 4)] };
  const tapped = payMana(P, { generic: 2, colors: {} }, 0);
  const left = P.bf.filter(x => !x.tapped).map(x => x.col).sort().join('');
  t('al pagar 2 genéricos quedan libres los colores que pide la mano (G y W)', tapped && left === 'GW');
  const P2 = { hand: ['Angel', 'Angel'], bf: [land('G', 1), land('G', 2), land('W', 3), land('W', 4)] };
  payMana(P2, { generic: 2, colors: {} }, 0);
  t('con dos Ángeles en mano, se pagan primero los Bosques', P2.bf.filter(x => x.tapped).every(x => x.col === 'G'));
}
// ---- plan de la IA (funciones puras de ai_upgrade) ----
const ai = fs.readFileSync(new URL('../js/ai_upgrade.js', import.meta.url), 'utf8');
const grab = n => extract(ai, n);
const pctx = { isCrea: () => false, manaUnits: x => (x.col ? [[x.col]] : []), costOf: c => c.cost };
const plan = new Function(...Object.keys(pctx), [grab('manaSupply'), grab('payable'), grab('planCasts')].join('\n') + '\nreturn planCasts;')(...Object.values(pctx));
{
  const P = { bf: ['G', 'G', 'G', 'G', 'G'].map((c, i) => land(c, i)) };
  const mk = (n, g, cl) => ({ n, i: 0, c: { name: n, cost: { generic: g, colors: cl } } });
  const opts = [mk('A', 3, { G: 1 }), mk('B', 1, { G: 1 }), mk('C', 2, { G: 1 }), mk('D', 0, { G: 1 })].map((o, i) => (o.i = i, o));
  // 5 maná: A(4) + D(1) = 5 gasta todo; el voraz A + B = 6 no cabe; A+... => plan debe sumar 5
  const r = plan(P, opts) || [];
  const spent = r.reduce((s, i) => s + opts[i].c.cost.generic + 1, 0);
  t('la IA elige el conjunto que gasta los 5 de maná', spent === 5);
  t('no elige más de lo que puede pagar', r.reduce((s, i) => s + opts[i].c.cost.generic + 1, 0) <= 5);
  const P3 = { bf: [land('G', 1), land('G', 2), land('G', 3)] };
  const o2 = [{ n: 'Rojo', i: 0, c: { name: 'Rojo', cost: { generic: 0, colors: { R: 2 } } } }, { n: 'Verde', i: 1, c: { name: 'Verde', cost: { generic: 1, colors: { G: 1 } } } }];
  const r2 = plan(P3, o2) || [];
  t('ignora lo que no puede pagar por colores', r2.length === 1 && r2[0] === 1);
}
console.log(`\n${bad ? '✗' : '✓'} ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
