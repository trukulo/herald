/* Mira qué plantillas usan las cartas monocolor de DOM y FDN: sirve para ver
   qué mecánicas se repiten y si el motor las lee. Solo lectura.
   node tools/dom_fdn_scan.mjs */
import fs from 'node:fs';

const SETS = ['dom', 'fdn'];
const BASIC = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];

function pool(code) {
  const arr = JSON.parse(fs.readFileSync(new URL(`../effectcraft/cache/${code}.json`, import.meta.url), 'utf8'));
  return arr.filter(c => c && !/\bland\b/i.test(String(c.type_line || '')) &&
    Array.isArray(c.colors) && c.colors.length === 1);
}

const KW = ['flying', 'trample', 'vigilance', 'haste', 'lifelink', 'deathtouch', 'menace',
  'reach', 'first strike', 'double strike', 'indestructible', 'hexproof', 'flash', 'defender',
  'prowess', 'ward'];

for (const code of SETS) {
  const cards = pool(code);
  const kw = {}, words = {}, tpl = {};
  for (const c of cards) {
    const t = String(c.oracle_text || '');
    const low = t.toLowerCase();
    KW.forEach(k => { if (new RegExp('\\b' + k + '\\b').test(low)) kw[k] = (kw[k] || 0) + 1; });
    const aw = low.match(/^([a-z' ]+)\s+—/m);
    if (aw) words[aw[1].trim()] = (words[aw[1].trim()] || 0) + 1;
    /* frases que suelen pedir regla propia */
    const T = [
      ['enters tapped', /enters tapped/],
      ['kicker', /\bkicker\b/],
      ['draw a card', /draw a card/],
      ['destroy target', /destroy target/],
      ['deals N damage', /deals \d+ damage/],
      ['counter target', /counter target/],
      ['create token', /create .*token/],
      ['put a +1/+1 counter', /put a \+1\/\+1 counter/],
      ['until end of turn', /until end of turn/],
      ['target player discards', /target player discards|that player discards/],
      ['lose life', /lose[s]? \d+ life/],
      ['gain life', /gain[s]? \d+ life/],
      ['return target', /return target .* (?:from|to) .*(?:hand|graveyard|battlefield)/],
      ['sacrifice', /sacrifice/],
      ['exile', /exile/],
      ['at the beginning of', /at the beginning of/],
      ['as long as', /as long as/],
      ['you may', /you may/],
      ['instead', /instead/],
      ['can\'t', /can't/],
      ['costs {N} less', /costs? \{\d+\} less/],
      ['additional cost', /as an additional cost/],
      ['enters with', /enters with/],
      ['is the chosen type', /chosen type/],
      ['for each', /for each/],
      ['equal to', /equal to/],
      ['twice that many', /twice that many/],
      ['copy', /copy/],
      ['can\'t be blocked', /can't be blocked/],
      ['assigns combat damage', /assigns? .*combat damage/],
      ['historic', /historic/],
      ['legendary', /legendary/],
    ];
    T.forEach(([name, re]) => { if (re.test(low)) tpl[name] = (tpl[name] || 0) + 1; });
  }
  const sort = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
  console.log(`\n=== ${code.toUpperCase()} · ${cards.length} cartas monocolor ===`);
  console.log('keywords:', JSON.stringify(sort(kw)));
  console.log('ability words:', JSON.stringify(sort(words)));
  console.log('templates:', JSON.stringify(sort(tpl)));
}
