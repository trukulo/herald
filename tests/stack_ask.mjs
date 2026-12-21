// node tests/stack_ask.mjs — cuándo se le pregunta al jugador por la pila
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let ok = 0, bad = 0; const t = (n, c) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n); } };
function extract(file, name) {
  const at = file.indexOf('function ' + name + '('); let i = file.indexOf('{', at), d = 0, q = '', e = false;
  for (; i < file.length; i++) { const ch = file[i]; if (e) { e = false; continue; } if (ch === '\\') { e = true; continue; }
    if (q) { if (ch === q) q = ''; continue; } if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
    if (ch === '{') d++; else if (ch === '}') { d--; if (!d) return file.slice(at, i + 1); } }
}
const CARDS = { Prancer: { name: 'Prancer', type: 'Creature', cmc: 2 }, Bolt: { name: 'Bolt', type: 'Instant', cmc: 1, oracle: 'deals 3 damage' }, Big: { name: 'Big', type: 'Creature', cmc: 5 } };
let mode = null;
const ctx = { localStorage: { getItem: () => mode }, cardOf: n => CARDS[n], isCre: c => /Creature/.test(c.type), worthCountering: top => (CARDS[top.name].cmc || 0) >= 3 };
const smart = new Function(...Object.keys(ctx), extract(html, 'smartOpts') + '\nreturn smartOpts;')(...Object.values(ctx));
const flash = [{ idx: 0, kind: 'spell' }], ctr = [{ idx: 1, kind: 'counter' }];
t('criatura barata de la IA + un instantáneo mío: no se pregunta (pasa sola)', smart({ name: 'Prancer' }, flash).length === 0);
t('criatura barata + contrahechizo: tampoco (no merece la pena)', smart({ name: 'Prancer' }, ctr).length === 0);
t('criatura cara + contrahechizo: sí se pregunta', smart({ name: 'Big' }, ctr).length === 1);
t('hechizo que no es criatura + respuesta: sí se pregunta', smart({ name: 'Bolt' }, flash).length === 1);
mode = 'always'; t('modo «always» pregunta siempre', smart({ name: 'Prancer' }, flash).length === 1);
mode = 'never'; t('modo «never» solo contrahechizos que valgan', smart({ name: 'Bolt' }, flash).length === 0 && smart({ name: 'Big' }, ctr).length === 1);
console.log(`\n${bad ? '✗' : '✓'} ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
