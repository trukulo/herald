/* Cuenta mecánicas en las cartas de la caché de Scryfall para priorizar reglas. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'effectcraft', 'cache');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
const MECH = {
  'energy {E}': /\{E\}/,
  'treasure token': /treasure token/i,
  'clue token': /clue token/i,
  'food token': /food token/i,
  'blood token': /blood token/i,
  'powerstone token': /powerstone token/i,
  'shield counter': /shield counter/i,
  'oil counter': /oil counter/i,
  'role token': /role token/i,
  'plot': /\bplot\b/i,
  'disguise': /\bdisguise\b/i,
  'cloak': /\bcloak\b/i,
  'case file': /case of|solve/i,
  'room': /room\b/i,
  'battle/siege': /\bbattle\b|\bsiege\b/i,
  'mutate': /\bmutate\b/i,
  'venture': /venture into the dungeon/i,
  'initiative': /take the initiative/i,
  'monarch': /become the monarch/i,
  'toxic': /\btoxic\b/i,
  'daybound': /daybound|nightbound/i,
  'incubate': /incubate/i,
  'bargain': /\bbargain\b/i,
  'gift': /\bgift\b/i,
  'offspring': /\boffspring\b/i,
  'impending': /\bimpending\b/i,
};
const hits = Object.fromEntries(Object.keys(MECH).map(k => [k, 0]));
let cards = 0;
for (const f of files) {
  let arr;
  try { arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
  if (!Array.isArray(arr)) continue;
  for (const c of arr) {
    const text = String(c.oracle_text || '') + ' ' + String(c.type_line || '');
    if (!text.trim()) continue;
    cards++;
    for (const k of Object.keys(MECH)) if (MECH[k].test(text)) hits[k]++;
  }
}
console.log('files', files.length, 'cards', cards);
Object.entries(hits).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(String(n).padStart(5), k));
