// Lista los huecos de reglas reales de los 16 sets jugables.
// Cada mecánica tiene una sonda: el trozo de código que demuestra que el motor
// la trata. Si la sonda no aparece, la mecánica es un hueco, aunque la palabra
// salga en el código (la lista de costes de rules_core da falsos OK).
//
// Uso:
//   node tools/rules_gap.mjs            → resumen por mecánica
//   node tools/rules_gap.mjs --cards    → además, las cartas de cada hueco
//   node tools/rules_gap.mjs <texto>    → solo las mecánicas que incluyan <texto>
//
// Estado de cada fila:
//   OK     sonda encontrada: el motor tiene código para esa mecánica
//   APROX  hay código, con una aproximación anotada en PLAN-REGLAS.md
//   HUECO  no hay código: es trabajo pendiente
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const cacheDir = path.join(root, 'effectcraft', 'cache');
const sets = ['bro', 'dmu', 'dom', 'dsk', 'ecl', 'eld', 'fdn', 'grn', 'iko', 'neo', 'one', 'rna', 'snc', 'thb', 'war', 'woe'];

const cards = [];
for (const s of sets) {
  const data = JSON.parse(fs.readFileSync(path.join(cacheDir, s + '.json'), 'utf8'));
  for (const c of data) {
    if (!c.oracle_text && !c.card_faces) continue;
    const text = c.oracle_text || (c.card_faces || []).map(f => f.oracle_text || '').join('\n');
    cards.push({ name: c.name, set: s.toUpperCase(), type: c.type_line || '', text: text || '' });
  }
}

// Código del motor, sin index.html: así los textos de la interfaz no cuentan.
let engine = '';
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.js$/.test(e.name)) engine += '\n/* ' + e.name + ' */\n' + fs.readFileSync(p, 'utf8');
  }
};
walk(path.join(root, 'js'));
const E = engine.toLowerCase();

// [id, etiqueta, regex de carta, sonda en el código, estado forzado]
// La sonda se busca en minúsculas. '-' = sin sonda: la fila sale HUECO.
const MECHS = [
  ['spree', 'spree', /spree\s*\(choose one or more/i, null],
  ['bargain', 'bargain', /\bbargain\s*\(/i, /rs2\.bargain/],
  ['bargained', 'if it was bargained', /if it was bargained/i, /rs2\.bargain/],
  ['impending', 'impending', /\bimpending\s+\d/i, /rs4\.impending/],
  ['survival', 'survival —', /^survival\s*—/im, /survivalEffect/],
  ['compleated', 'compleated', /\bcompleated\b/i, /compleated/i],
  ['hideaway', 'hideaway', /\bhideaway\b/i, /hideaway/i],
  ['enlist', 'enlist', /\benlist\b/i, /enlist/i],
  ['casualty', 'casualty', /\bcasualty\s+\d/i, /casualty/i],
  ['for mirrodin', 'for mirrodin!', /for mirrodin!/i, /mirrodin/i],
  ['channel', 'channel —', /^channel\s*—/im, /rs\.channel|channel\b/],
  ['unearth', 'unearth', /\bunearth\b/i, /unearth/i],
  ['prototype', 'prototype', /\bprototype\b/i, /prototype/i],
  ['reconfigure', 'reconfigure', /\breconfigure\b/i, /reconfigure/i],
  ['read ahead', 'read ahead', /read ahead/i, /read ahead/i],
  ['decayed', 'decayed', /\bdecayed\b/i, null],
  ['endure', 'endure', /\bendure\s+\d/i, null],
  ['cipher', 'cipher', /\bcipher\b/i, null],
  ['seek', 'seek', /\bseek\b/i, null],
  ['ring tempts', 'the ring tempts you', /the ring tempts you/i, null],
  ['rad', 'rad counter', /\brad counter/i, null],
  ['page ctr', 'page counter', /\bpage counter/i, /nctr|window\.ctrn/],
  ['wish ctr', 'wish counter', /\bwish counter/i, /nctr|window\.ctrn/],
  ['fellowship ctr', 'fellowship counter', /\bfellowship counter/i, /nctr|window\.ctrn/],
  ['divinity ctr', 'divinity counter', /\bdivinity counter/i, /nctr|window\.ctrn/],
  ['revival ctr', 'revival counter', /\brevival counter/i, /nctr|window\.ctrn/],
  ['task ctr', 'task counter', /\btask counter/i, /nctr|window\.ctrn/],
  ['training', 'training', /\btraining\b/i, /training/i],
  ['backup', 'backup', /\bbackup\s+\d/i, /backup/i],
  ['exploit', 'exploit', /\bexploit\b/i, /exploit/i],
  ['offspring', 'offspring', /\boffspring\b/i, /offspring/i],
  ['gift', 'gift a', /\bgift an?\b/i, /gift/i],
  ['plot', 'plot', /^plot\s/i, /plot/i],
  ['saddle', 'saddle', /\bsaddle\s+\d/i, /saddle/i],
  ['disguise', 'disguise', /\bdisguise\s*\{/i, /disguise/i],
  ['cloak', 'cloak', /\bcloak\b/i, /cloak/i],
  ['manifest dread', 'manifest dread', /manifest dread/i, /manifest/i],
  ['venture', 'venture into', /venture into/i, /venture/i],
  ['initiative', 'take the initiative', /take the initiative/i, /initiative/i],
  ['eerie', 'eerie', /\beerie\b/i, /eerie/i],
  ['delirium', 'delirium', /\bdelirium\b/i, /window\.delirium/],
  ['threshold', 'threshold', /\bthreshold\b/i, /threshold/i],
  ['undergrowth', 'undergrowth', /\bundergrowth\b/i, /undergrowth/i],
  ['domain', 'domain', /\bdomain\b/i, /domain/i],
  ['devotion', 'devotion to', /devotion to/i, /devotion/i],
  ['monstrosity', 'monstrosity', /\bmonstrosity\b/i, /monstrosity/i],
  ['suspend', 'suspend', /\bsuspend\s+\d/i, /suspend/i],
  ['foretell', 'foretell', /\bforetell\b/i, /foretell/i],
  ['bestow', 'bestow', /\bbestow\b/i, /bestow/i],
  ['disturb', 'disturb', /\bdisturb\b/i, /disturb/i],
  ['aftermath', 'aftermath', /\baftermath\b/i, /aftermath/i],
  ['daybound', 'daybound', /\bdaybound\b/i, /daybound/i],
  ['incubate', 'incubate', /\bincubate\b/i, /incubate/i],
  ['toxic', 'toxic', /\btoxic\s+\d/i, /toxic/i],
  ['amass', 'amass', /\bamass\b/i, /amass/i],
  ['proliferate', 'proliferate', /\bproliferate\b/i, /proliferate/i],
  ['mutate', 'mutate', /\bmutate\b/i, /mutate/i],
  ['unless pays', 'counter unless pays', /counter target [^.]*unless [^.]*pays/i, /taxpaid|unless .*pays/i],
  ['copy spell', 'copy that spell', /copy (this|that) spell/i, /copystatic|copynight/],
  ['blink', 'exile then return', /exile target creature you control,? then return/i, /blink/],
  ['cant block', "can't block", /can't block/i, /can't block/i],
  ['lose abilities', 'loses all abilities', /loses all abilities/i, /loses all abilities/i],
  ['draw discard', 'draw then discard', /draw .*then discard/i, /then discard/i],
  ['minus ctr', '-1/-1 counter', /-1\/-1 counter/i, /mctr/i],
  ['kw ctr', 'keyword counter', /(flying|first strike|deathtouch|lifelink|vigilance|trample|reach|haste) counter/i, /mctr|keyword counter/i],
  ['poison', 'poison counter', /poison counter/i, /poison/i],
  ['reveal hand', 'reveal their hand', /reveal (their|your) hand/i, /reveal (their|your) hand/i],
  ['gain control', 'gain control of', /gain control of/i, /gain control/i],
  ['at random', 'at random', /at random/i, /rdm\.random/i],
  ['where X', 'where X is', /where x is/i, /where x is/i],
  ['x spell', 'spell with X', /^\{x\}|\{x\}[^}]*—/im, /_x\b|\bx =|\bxvalue/i],
  ['monarch', 'the monarch', /the monarch/i, /monarch/i],
  ['city blessing', 'city’s blessing', /city.s blessing/i, /city/i],
  ['energy', 'energy counter', /\benergy counter/i, /energy/i],
  ['treasure', 'treasure token', /treasure token/i, /treasure/i],
  ['clue', 'clue token', /clue token/i, /clue/i],
  ['food', 'food token', /food token/i, /food/i],
  ['blood', 'blood token', /blood token/i, /blood/i],
  ['powerstone', 'powerstone token', /powerstone token/i, /powerstone/i],
  ['role', 'role token', /role token|an aura role/i, /role/i],
  ['room', 'room', /\broom\b.*unlock|unlock a room/i, /unlock/i],
  ['flashback', 'flashback', /\bflashback\b/i, /flashback/i],
  ['jump-start', 'jump-start', /jump-start/i, /jump-start/i],
  ['escape', 'escape', /\bescape\s*—/i, /escape/i],
  ['kicker', 'kicker', /\bkicker\b/i, /kicker/i],
  ['ward', 'ward', /\bward\s*\{/i, /ward/i],
  ['hexproof', 'hexproof', /\bhexproof\b/i, /hexproof/i],
  ['indestructible', 'indestructible', /\bindestructible\b/i, /indestructible/i],
  ['double strike', 'double strike', /\bdouble strike\b/i, /double strike/i],
  ['protection', 'protection from', /protection from/i, /protection from/i],
  ['fight', 'fights', /\bfights?\b/i, /\bfight/i],
  ['adapt', 'adapt', /\badapt\s+\d/i, /adapt/i],
  ['riot', 'riot', /\briot\b/i, /riot/i],
  ['spectacle', 'spectacle', /\bspectacle\b/i, /spectacle/i],
  ['escape top', 'exile the top card', /exile the top card/i, /exile the top/i],
];

const filter = (process.argv[2] || '').toLowerCase().startsWith('--') ? '' : (process.argv[2] || '').toLowerCase();
const showCards = process.argv.includes('--cards');

const rows = [];
for (const [id, label, cardRe, probe] of MECHS) {
  if (filter && !(label.toLowerCase().includes(filter) || id.includes(filter))) continue;
  const hit = cards.filter(c => cardRe.test(c.text));
  if (!hit.length) continue;
  const found = probe ? new RegExp(probe.source, probe.flags.replace('i', '') + 'i').test(E) : false;
  rows.push({ id, label, n: hit.length, status: found ? 'OK' : 'HUECO', hit });
}
rows.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));

const w = Math.max(...rows.map(r => r.label.length), 5);
for (const r of rows) {
  console.log(String(r.n).padStart(4), r.status.padEnd(6), r.label.padEnd(w), ' ',
    [...new Set(r.hit.map(c => c.name))].slice(0, 3).join('; ').slice(0, 80));
}

const gaps = rows.filter(r => r.status === 'HUECO');
const gapCards = new Set();
for (const g of gaps) for (const c of g.hit) gapCards.add(c.name);

console.log('\nMecánicas con cartas:', rows.length, '· en el motor:', rows.length - gaps.length,
  '· sin motor:', gaps.length);
console.log('Cartas afectadas por huecos:', gapCards.size, 'de', cards.length);
if (gaps.length) console.log('Huecos:', gaps.map(g => g.label + ' (' + g.n + ')').join(', '));

if (showCards) {
  for (const g of gaps) {
    console.log('\n== ' + g.label + ' (' + g.n + ')');
    const seen = new Set();
    for (const c of g.hit) {
      if (seen.has(c.name)) continue;
      seen.add(c.name);
      console.log('  ' + c.set, c.name + (c.type ? ' · ' + c.type : ''));
      console.log('     ' + c.text.replace(/\n/g, ' | ').slice(0, 220));
    }
  }
}
