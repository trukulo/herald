/* Herald · prueba de comportamiento de las cartas Pirexianas.
   Carga `js/rules_phyrexian.js` con un motor falso y comprueba que
   «Corrupted» solo actúa con 3 o más contadores de veneno del rival.

   Uso: node tools/phyrexian_check.mjs */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '..', 'js', 'rules_phyrexian.js'), 'utf8');

let fails = 0, checks = 0;
const ok = (name, cond) => { checks++; if (!cond) { fails++; console.log('FALLO:', name); } };

const crea = (name, oracle, cmc = 2) => ({
  id: name + '-p', name, tapped: false, a: 0, b: 0, dmg: 0,
  card: { name, type: 'Creature — Phyrexian', oracle, kw: [], cmc, ci: ['B'] }
});

const sandbox = {
  console,
  window: {},
  I18N: { es: {}, en: {}, fr: {} },
  t: (k) => k,
  cardName: (c) => (c && (c.name || (c.card && c.card.name))) || '',
  isCreature: () => true,
  logLine: () => {},
  checkDeaths: () => {},
  renderBoard: () => {},
  resolveCombat: () => {},
  upkeepTriggers: () => {},
  costOf: () => 5,
  applySpell: () => { sandbox.__spellCalls.push(sandbox.__lastCard && sandbox.__lastCard.oracle); return true; },
};
sandbox.__spellCalls = [];
sandbox.__lastCard = null;
vm.createContext(sandbox);

const G = { you: null, ai: null, turn: 'you', turnNo: 1, phase: 'main1' };
sandbox.G = G;

const mkP = () => ({ name: 'P', poison: 0, life: 20, bf: [], lib: ['A', 'B', 'C', 'D', 'E'], hand: [], gy: [], exile: [] });
G.you = mkP(); G.ai = mkP();

vm.runInContext(src, sandbox);

const PH = sandbox.window.PHYREXIAN;
ok('la capa se carga', !!PH && PH.version === 'rules-phyrexian 1');

/* 1 · la condición */
G.ai.poison = 0;
ok('sin veneno no hay corrupted', PH.corrupted(G.you) === false);
G.ai.poison = 3;
ok('3 veneno en el rival = corrupted', PH.corrupted(G.you) === true);
ok('el rival no está corrupted', PH.corrupted(G.ai) === false);

/* 2 · disparo de entrada con condición */
const evan = { name: 'Vivisection Evangelist', type: 'Creature — Phyrexian Cleric',
  oracle: 'Corrupted — When this creature enters, if an opponent has three or more poison counters, destroy target creature or planeswalker an opponent controls.' };
G.ai.poison = 0;
sandbox.__spellCalls = [];
sandbox.applySpell(G.you, evan, evan.name, true);
ok('sin veneno no destruye', sandbox.__spellCalls.length === 0);
G.ai.poison = 3;
sandbox.__spellCalls = [];
sandbox.applySpell(G.you, evan, evan.name, true);
ok('con veneno destruye', sandbox.__spellCalls.length === 1);

/* 3 · Anoint with Affliction: coste 5 solo con veneno */
const anoint = { name: 'Anoint with Affliction', oracle: 'Exile target creature if it has mana value 3 or less.\nCorrupted — Exile that creature instead if its controller has three or more poison counters.' };
G.ai.bf = [crea('Grande', 'x', 5)]; G.ai.exile = []; G.ai.poison = 0;
sandbox.applySpell(G.you, anoint, anoint.name, true);
ok('sin veneno no destierra la grande', G.ai.bf.length === 1);
G.ai.poison = 3;
sandbox.applySpell(G.you, anoint, anoint.name, true);
ok('con veneno destierra la grande', G.ai.bf.length === 0 && G.ai.exile.includes('Grande'));

/* 4 · Incisor Glider: +1/+1 a todo el equipo */
const glider = { name: 'Incisor Glider', oracle: 'Flying\nCorrupted — Whenever this creature attacks, if an opponent has three or more poison counters, creatures you control get +1/+1 until end of turn.' };
G.you.bf = [crea('Uno', ''), crea('Dos', '')];
G.ai.poison = 3;
sandbox.applySpell(G.you, glider, glider.name, true);
ok('el equipo recibe +1/+1', G.you.bf.every(x => x.a === 1 && x.b === 1));

/* 5 · palabras clave condicionadas */
const apostle = crea('Apostle of Invasion', 'Flying\nCorrupted — As long as an opponent has three or more poison counters, this creature has double strike.');
const bonepicker = crea('Bonepicker Skirge', 'Flying\nCorrupted — As long as an opponent has three or more poison counters, this creature has deathtouch and lifelink.');
G.you.bf = [apostle, bonepicker];
G.ai.poison = 0;
PH.syncKeywords();
ok('sin veneno no hay dañar dos veces', apostle.card.kw.indexOf('double strike') < 0);
G.ai.poison = 3;
PH.syncKeywords();
ok('con veneno sí dañar dos veces', apostle.card.kw.indexOf('double strike') >= 0);
ok('Bonepicker gana toque mortal y vínculo vital', bonepicker.card.kw.indexOf('deathtouch') >= 0 && bonepicker.card.kw.indexOf('lifelink') >= 0);
G.ai.poison = 0;
PH.syncKeywords();
ok('al perder el veneno se quitan', apostle.card.kw.indexOf('double strike') < 0 && bonepicker.card.kw.indexOf('lifelink') < 0);

/* 6 · Phyrexian Atlas al girarse */
const atlas = { id: 'atlas', tapped: false, card: { name: 'Phyrexian Atlas', type: 'Artifact', oracle: '{T}: Add one mana of any color.\nCorrupted — Whenever this artifact becomes tapped, each opponent who has three or more poison counters loses 1 life.' } };
G.you.bf = [atlas];
G.ai.poison = 3;
G.ai.life = 20;
atlas.tapped = true;
sandbox.renderBoard();
ok('Atlas quita 1 vida con veneno', G.ai.life === 19);

/* 7 · coste de Distorted Curiosity */
G.you.hand = ['Distorted Curiosity'];
G.ai.poison = 3;
const cost = sandbox.costOf({ name: 'Distorted Curiosity', oracle: 'Corrupted — This spell costs {2} less to cast if an opponent has three or more poison counters.\nDraw two cards.' });
ok('Distorted Curiosity cuesta 2 menos', cost === 3);

console.log(checks + ' comprobaciones, ' + fails + ' fallos.');
process.exit(fails ? 1 : 0);
