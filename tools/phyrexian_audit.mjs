/* Herald · auditoría de las cartas Pirexianas (ONE y DMU).
   Lee `effectcraft/cache`, junta las cartas con texto Pirexiano (tóxico,
   veneno, aceite, corrupted, incubar, fichas…) y comprueba, frase a frase,
   si el motor tiene código para esa frase.

   Uso: node tools/phyrexian_audit.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const cacheDir = path.join(root, 'effectcraft', 'cache');

const code = [path.join(root, 'index.html')]
  .concat(fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => path.join(root, 'js', f)))
  .map(f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }).join('\n');

const CHECKS = [
  ['tóxico', /\btoxic \d|\btoxic\b/i, /toxic/i],
  ['veneno', /poison counter/i, /poison/i],
  ['corrupted', /\bcorrupted\b/i, /corrupted/i],
  ['aceite', /oil counter/i, /oil/i],
  ['incubar', /\bincubate\b/i, /incubate/i],
  ['proliferar', /\bproliferate\b/i, /proliferate/i],
  ['fichas', /create .*token/i, /spawnToken|upgradeToken/i],
  ['for mirrodin', /for mirrodin/i, /for mirrodin/i],
  ['living weapon', /living weapon/i, /living weapon/i],
  ['protección', /protection from/i, /protection from/i],
  ['marchitar', /\bwither\b/i, /wither/i],
  ['infectar', /\binfect\b/i, /infect/i],
  ['compleated', /\bcompleated\b/i, /compleated/i],
  ['maná Pirexiano', /\{[WUBRG]\/P\}/i, /\\\/P\\\}|phyrex/i],
];

const rows = [];
for (const f of fs.readdirSync(cacheDir).filter(x => /^(one|dmu)\.json$/i.test(x))) {
  const arr = JSON.parse(fs.readFileSync(path.join(cacheDir, f), 'utf8'));
  const set = f.replace(/\.json$/i, '').toUpperCase();
  for (const c of arr) {
    const text = String(c.oracle_text || '');
    const type = String(c.type_line || '');
    const kw = (c.keywords || []).join(' ');
    const all = text + ' ' + type + ' ' + kw;
    const hits = CHECKS.filter(([, card]) => card.test(all));
    if (!hits.length) continue;
    const lacks = hits.filter(([, , eng]) => !eng.test(code)).map(([n]) => n);
    rows.push({ set, name: c.name, type, hits: hits.map(([n]) => n), lacks });
  }
}

const byMech = {};
for (const r of rows) r.hits.forEach(h => { byMech[h] = (byMech[h] || 0) + 1; });
console.log('Cartas Pirexianas con texto de mecánica:', rows.length);
console.log('Por mecánica:', Object.entries(byMech).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(' · '));
const bad = rows.filter(r => r.lacks.length);
console.log('\nSin código (' + bad.length + '):');
bad.forEach(r => console.log('|', r.set, '|', r.name, '|', r.lacks.join(', '), '|'));
if (process.argv.includes('--cards')) {
  console.log('\nTodas:');
  rows.forEach(r => console.log('|', r.set, '|', r.name, '|', r.hits.join(', '), '|'));
}
