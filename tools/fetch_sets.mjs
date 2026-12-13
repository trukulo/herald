// Baja de Scryfall las cartas de los sets jugables que faltan en la caché.
// Uso: node tools/fetch_sets.mjs [--only=blb,tla]
import fs from 'fs';
import path from 'path';

const CACHE = 'effectcraft/cache';
const src = fs.readFileSync('data/herald_sets.js', 'utf8');
/* el archivo trae más código después del array: se corta en el corchete que cierra */
const start = src.indexOf('[');
let depth = 0, end = -1, inStr = false, esc = false;
for (let i = start; i < src.length; i++) {
  const ch = src[i];
  if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
  if (ch === '"') { inStr = true; continue; }
  if (ch === '[') depth++;
  else if (ch === ']') { depth--; if (!depth) { end = i; break; } }
}
const arr = JSON.parse(src.slice(start, end + 1));
const have = new Set(fs.readdirSync(CACHE).map(f => f.replace(/\.json$/, '').toLowerCase()));
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

const want = arr.filter(s => {
  const code = String(s.code || '').toLowerCase();
  if (!code) return false;
  if (only.length) return only.includes(code);
  if (s.premier === false) return false;
  if (String(s.released || '').slice(0, 4) < '2015') return false;
  return ['W', 'U', 'B', 'R', 'G'].every(c => (s.colors[c] || 0) >= 12);
}).map(s => String(s.code).toLowerCase());

const todo = want.filter(c => !have.has(c));
console.log('ya en caché:', want.filter(c => have.has(c)).length, '· faltan:', todo.length, todo.join(' '));

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchSet(code) {
  let url = 'https://api.scryfall.com/cards/search?q=' + encodeURIComponent('set:' + code + ' game:paper') + '&unique=cards&order=name';
  const out = [];
  for (let page = 0; page < 12 && url; page++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'HeraldCache/1.0', Accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(code + ' HTTP ' + r.status);
    const j = await r.json();
    (j.data || []).forEach(c => out.push(c));
    url = j.has_more ? j.next_page : null;
    await sleep(120);
  }
  return out;
}

for (const code of todo) {
  try {
    const cards = await fetchSet(code);
    if (!cards || !cards.length) { console.log(code, 'sin cartas'); continue; }
    fs.writeFileSync(path.join(CACHE, code + '.json'), JSON.stringify(cards));
    console.log(code, cards.length, 'cartas');
  } catch (e) {
    console.log(code, 'ERROR', e.message);
  }
  await sleep(150);
}
console.log('fin');
