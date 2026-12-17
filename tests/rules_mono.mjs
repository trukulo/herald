/* Pruebas de js/rules_mono.js que no necesitan navegador: analizadores de texto y filtros.
   El comportamiento con el motor real se comprueba con  python3 tools/mono_check.py  */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '..', 'js', 'rules_mono.js'), 'utf8');

let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) { pass++; console.log('ok    ' + name); } else { fail++; console.log('FALLA ' + name); } };

const ctxWin = { addEventListener() {}, DEVOTION: { devotionOf: (P, cols) => (P.dev || {})[cols.join('')] || 0 } };
const sandbox = { window: ctxWin, document: { readyState: 'complete', addEventListener() {} }, console, G: undefined };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const M = ctxWin.__rulesMono;
t('se instala y expone la API', !!M && typeof M.xFrom === 'function');

const card = (type, extra) => Object.assign({ type, name: 'x', cmc: 2 }, extra || {});
const perm = (c, extra) => Object.assign({ card: c, name: c.name, a: 0, b: 0, ctr: 0 }, extra || {});

/* ---- palabras clave ---- */
t('parseKws: lista con «and»', JSON.stringify(M.parseKws('deathtouch and indestructible ')) === JSON.stringify(['deathtouch', 'indestructible']));
t('parseKws: «first strike» no se confunde con «strike»', M.parseKws('first strike').join() === 'first strike');
t('parseKws: vacío', M.parseKws('').length === 0);

/* ---- tipos de carta ---- */
t('matchCard: basic land', M.matchCard({ name: 'Forest', land: true, basic: true, type: 'Basic Land — Forest' }, 'basic land'));
t('matchCard: una criatura no es land', !M.matchCard({ name: 'Bear', creature: true, type: 'Creature — Bear' }, 'land'));
t('matchCard: «creature or land»', M.matchCard({ name: 'Bear', creature: true, type: 'Creature — Bear' }, 'creature or land'));
t('matchCard: instant or sorcery', M.matchCard({ name: 'Bolt', type: 'Instant' }, 'instant or sorcery') && !M.matchCard({ name: 'Ench', type: 'Enchantment' }, 'instant or sorcery'));
t('matchCard: subtipo «knight»', M.matchCard({ name: 'K', creature: true, type: 'Creature — Human Knight' }, 'knight') && !M.matchCard({ name: 'B', creature: true, type: 'Creature — Bear' }, 'knight'));
t('matchCard: valor de maná ≤ 2', M.matchCard({ name: 'K', cmc: 2, type: 'Creature' }, 'creature with mana value 2 or less') && !M.matchCard({ name: 'K', cmc: 3, type: 'Creature' }, 'creature with mana value 2 or less'));

/* ---- filtros de permanente ---- */
const bear = perm(card('Creature — Bear', { creature: true }));
const flyer = perm(card('Creature — Bird', { creature: true, kw: ['flying'] }));
const ench = perm(card('Enchantment'));
const P = { bf: [] }, Q = { bf: [] };
let f = M.nounPred('creature you control');
t('nounPred: «creature you control» solo propias', f(bear, P, P) && !f(bear, Q, P));
f = M.nounPred('creature you don\'t control');
t('nounPred: «you don\'t control» solo ajenas', !f(bear, P, P) && f(bear, Q, P));
f = M.nounPred('creature with flying');
t('nounPred: with flying', f(flyer, P, P) && !f(bear, P, P));
f = M.nounPred('artifact or enchantment');
t('nounPred: tipos con «or»', f(ench, P, P) && !f(bear, P, P));
f = M.nounPred('non-bird creature');
t('nounPred: non-X', f(bear, P, P) && !f(flyer, P, P));
t('nounPred: palabra desconocida rechazada', M.nounPred('creature with a weird restriction!') === null);
f = M.nounPred('attacking creature');
t('nounPred: attacking', f(Object.assign({}, bear, { attacking: true }), P, P) && !f(bear, P, P));

/* ---- «where X is …» ---- */
const mk = (cards) => ({ bf: cards.map((c) => perm(c)), gy: [], hand: [], lib: [], dev: { B: 4, G: 3, UB: 5 } });
const PP = mk([card('Creature — Elf', { creature: true }), card('Creature — Elf', { creature: true }), card('Land', { land: true })]);
t('xFrom: número', M.xFrom(PP, '3', {}) === 3);
t('xFrom: devoción a negro', M.xFrom(PP, 'your devotion to black', {}) === 4);
t('xFrom: devoción a dos colores', M.xFrom(PP, 'your devotion to blue and black', {}) === 5);
t('xFrom: criaturas que controlas', M.xFrom(PP, 'the number of creatures you control', {}) === 2);
t('xFrom: tierras que controlas', M.xFrom(PP, 'the number of lands you control', {}) === 1);
t('xFrom: twice', M.xFrom(PP, 'twice your devotion to green', {}) === 6);
t('xFrom: expresión desconocida → null (no se toca la carta)', M.xFrom(PP, 'the number of purple elephants', {}) === null);
t('xFrom: X sin valor → null', M.xFrom(PP, 'x', {}) === null && M.xFrom(PP, 'x', { x: 5 }) === 5);

/* ---- texto ---- */
t('clean quita el texto recordatorio', M.clean('Flying (This flies.) Draw a card.') === 'Flying Draw a card.');
t('stripTrig quita el disparador de entrada', M.stripTrig('When Foo enters, target creature gets +1/+1.') === 'target creature gets +1/+1.');
t('stripTrig deja el «you may»', !/^you may/.test(M.stripTrig('When Foo enters, you may search your library.')));

/* ---- que lo desconocido no se toca ---- */
const noop = M.runHandlers({ bf: [], gy: [], hand: [], lib: [], life: 20, name: 'P' }, 'Draw a card. Scry 2.', 'X', { name: 'X' }, { self: null, x: null, wait: 0, cont: null });
t('runHandlers: texto sin patrón devuelve null', noop === null);
const noop2 = M.runHandlers({ bf: [], gy: [], hand: [], lib: [], life: 20, name: 'P' }, 'Target creature gets +2/+2 until end of turn.', 'X', { name: 'X' }, { self: null, x: null, wait: 0, cont: null });
t('runHandlers: un +N/+N simple se deja al motor base', noop2 === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
