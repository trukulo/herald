/* Pruebas de js/rules_evergreen.js sin navegador (bloqueos legales y análisis del coste de Equipar).
   El comportamiento con el motor real: python3 tools/evergreen_check.py */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(here, '..', 'js', f), 'utf8');
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FALLA ' + name); } };

const win = { addEventListener() {} };
const sandbox = { window: win, document: { readyState: 'complete', addEventListener() {} }, console, G: { you: { bf: [] }, ai: { bf: [] }, turn: 'you' } };
vm.createContext(sandbox);
vm.runInContext(read('rules_mono.js'), sandbox);
vm.runInContext(read('rules_evergreen.js'), sandbox);
const E = win.EVERGREEN;
t('se instala sobre rules_mono', !!E && typeof E.legalBlock === 'function');

const perm = (kw, oracle, extra) => Object.assign({ id: Math.random(), card: { kw, oracle: oracle || '', type: 'Creature — Test', name: 'x' }, a: 0, b: 0 }, extra || {});
const plain = perm([]), flyer = perm(['flying']), reach = perm(['reach']), flyBlk = perm(['flying']);

t('un volador solo lo bloquean volar/alcance', !E.legalBlock(flyer, plain) && E.legalBlock(flyer, reach) && E.legalBlock(flyer, flyBlk));
t('un bloqueador girado no bloquea', !E.legalBlock(plain, perm([], '', { tapped: true })));
t('«can\'t be blocked» no admite bloqueo', !E.legalBlock(perm([], "This creature can't be blocked."), plain));
t('«can\'t be blocked except by…» no se descarta del todo', E.legalBlock(perm([], "This creature can't be blocked except by creatures with flying."), plain) === true);
t('un bloqueador con «can\'t block» no bloquea', !E.legalBlock(plain, perm([], "This creature can't block.")));

const a1 = perm(['flying']), b1 = perm([]), b2 = perm(['reach']);
const def = { bf: [b1, b2] };
const s = E.sanitizeBlocks({}, def, [a1], { [a1.id]: [b1.id, b2.id] });
t('sanitizeBlocks quita solo el bloqueo ilegal', JSON.stringify([].concat(s[a1.id])) === JSON.stringify([b2.id]));
const s2 = E.sanitizeBlocks({}, def, [a1], { [a1.id]: b1.id });
t('sanitizeBlocks elimina la entrada si no queda ningún bloqueo legal', s2[a1.id] === undefined);
t('sanitizeBlocks no modifica el objeto original', (() => { const o = { [a1.id]: b1.id }; E.sanitizeBlocks({}, def, [a1], o); return o[a1.id] === b1.id; })());

const ei = (o) => E.equipInfo({ oracle: o });
t('equipInfo: Equip {2}', ei('Equipped creature gets +1/+1.\nEquip {2}').cost === '{2}');
t('equipInfo: Equip—{1}{W}', ei('Equip—{1}{W}').cost === '{1}{W}');
t('equipInfo: con calificador «Equip legendary creature {3}»', (() => { const i = ei('Equip legendary creature {3}'); return i && i.cost === '{3}' && i.qual === 'legendary'; })());
t('equipInfo: sin coste de maná → null', ei('Equip—Sacrifice a creature.') === null);
t('equipInfo: texto sin equip → null', ei('Flying') === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
