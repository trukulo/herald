// Escanea la caché de 16 sets y cuenta cartas por mecánica/frase.
// Compara con el código del motor para ver si la palabra aparece.
// Uso: node tools/rules_scan.mjs [patrón]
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
    cards.push({ name: c.name, set: s.toUpperCase(), text: text || '', type: c.type_line || '' });
  }
}

// Código del motor, en minúsculas, para buscar la palabra clave.
let engine = '';
const readDir = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.isDirectory()) readDir(path.join(d, e.name));
    else if (/\.(js|html)$/.test(e.name) && !/tests|tools/.test(d)) engine += '\n' + fs.readFileSync(path.join(d, e.name), 'utf8').toLowerCase();
  }
};
readDir(path.join(root, 'js'));
engine += '\n' + fs.readFileSync(path.join(root, 'index.html'), 'utf8').toLowerCase();

const probes = [
  ['for mirrodin!', /for mirrodin!/i],
  ['compleated', /\bcompleated\b/i],
  ['hideaway', /\bhideaway\b/i],
  ['casualty', /\bcasualty\b/i],
  ['unearth', /\bunearth\b/i],
  ['prototype', /\bprototype\b/i],
  ['channel', /\bchannel\s*[—-]/i],
  ['reconfigure', /\breconfigure\b/i],
  ['read ahead', /\bread ahead\b/i],
  ['training', /\btraining\b/i],
  ['backup', /\bbackup\b/i],
  ['connive', /\bconnive\b/i],
  ['enlist', /\benlist\b/i],
  ['exploit', /\bexploit\b/i],
  ['decayed', /\bdecayed\b/i],
  ['offspring', /\boffspring\b/i],
  ['impending', /\bimpending\b/i],
  ['gift', /\bgift\b/i],
  ['bargain', /\bbargain(ed)?\b/i],
  ['plot', /\bplot\b/i],
  ['saddle', /\bsaddle\b/i],
  ['survival', /\bsurvival\b/i],
  ['eerie', /\beerie\b/i],
  ['delirium', /\bdelirium\b/i],
  ['threshold', /\bthreshold\b/i],
  ['undergrowth', /\bundergrowth\b/i],
  ['devotion', /\bdevotion to\b/i],
  ['domain', /\bdomain\b/i],
  ['spree', /\bspree\b/i],
  ['disguise', /\bdisguise\b/i],
  ['cloak', /\bcloak\b/i],
  ['manifest', /\bmanifest\b/i],
  ['mutate', /\bmutate\b/i],
  ['venture', /\bventure into\b/i],
  ['initiative', /\binitiative\b/i],
  ['the ring tempts', /the ring tempts you/i],
  ['amass', /\bamass\b/i],
  ['proliferate', /\bproliferate\b/i],
  ['toxic', /\btoxic\b/i],
  ['battle', /type_line:batalla|creature — battle/i],
  ['bargained spell', /if it was bargained/i],
  ['copy this spell', /copy (this|that) spell/i],
  ['choose one —', /choose one —/i],
  ['choose two —', /choose two —/i],
  ['unless pays', /unless .* pays/i],
  ['ward', /\bward \{/i],
  ['hexproof', /\bhexproof\b/i],
  ['indestructible', /\bindestructible\b/i],
  ['double strike', /\bdouble strike\b/i],
  ['protection from', /protection from/i],
  ['can\'t be blocked', /can't be blocked/i],
  ['fight', /\bfights?\b/i],
  ['monstrosity', /\bmonstrosity\b/i],
  ['endure', /\bendure\b/i],
  ['suspend', /\bsuspend\b/i],
  ['foretell', /\bforetell\b/i],
  ['cipher', /\bcipher\b/i],
  ['bestow', /\bbestow\b/i],
  ['flashback', /\bflashback\b/i],
  ['jump-start', /\bjump-start\b/i],
  ['escape', /\bescape—/i],
  ['disturb', /\bdisturb\b/i],
  ['aftermath', /\baftermath\b/i],
  ['daybound', /\bdaybound\b/i],
  ['nightbound', /\bnightbound\b/i],
  ['seek', /\bseek\b/i],
  ['intensity', /\bintensity\b/i],
  ['"this creature can\'t block"', /can't block/i],
  ['exile target creature you control', /exile target creature you control/i],
  ['gain control', /gain control of/i],
  ['enters with counters', /enters with .*counter/i],
  ['surveil', /\bsurveil\b/i],
  ['mill', /\bmills?\b/i],
  ['draw .* then discard', /draw .*then discard/i],
  ['exile the top', /exile the top/i],
  ['look at the top', /look at the top/i],
  ['at random', /at random/i],
  ['reveal their hand', /reveal (their|your) hand/i],
  ['each opponent', /each opponent/i],
  ['where X is', /where X is/i],
  ['for each', /for each/i],
  ['becomes a', /becomes a .*creature/i],
  ['loses all abilities', /loses all abilities/i],
  ['gain .* life', /gain \d+ life/i],
  ['poison counter', /poison counter/i],
  ['rad counter', /rad counter/i],
  ['incubate', /\bincubate\b/i],
  ['transform', /\btransforms? into\b/i],
  ['"only as a sorcery"', /only as a sorcery/i],
  ['activated ability', /: /],
];

const filter = (process.argv[2] || '').toLowerCase();
const rows = [];
for (const [label, re] of probes) {
  if (filter && !label.toLowerCase().includes(filter)) continue;
  const hit = cards.filter(c => re.test(c.text));
  const names = [...new Set(hit.map(c => c.name))];
  const inEngine = engine.includes(label.toLowerCase().replace(/^\W+|\W+$/g, '')) ||
    (label === 'for mirrodin!' && /mirrodin/.test(engine)) ||
    (label === 'compleated' && /phyrexian.*life|compleated/.test(engine));
  rows.push({ label, n: names.length, inEngine, sample: names.slice(0, 4).join('; ') });
}
rows.sort((a, b) => b.n - a.n);
for (const r of rows) {
  console.log(String(r.n).padStart(4), r.inEngine ? 'OK ' : '   ', r.label.padEnd(34), r.sample.slice(0, 90));
}
console.log('\nCartas totales en caché:', cards.length);
