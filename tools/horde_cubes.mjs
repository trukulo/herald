/* Genera js/herald_horde_cubes.js a partir de effectcraft/cache.
   Cada cubo es un mazo de 40 cartas para la Horda: 24 criaturas y 16
   hechizos simples. La fuerza sube con el nivel (presupuesto de P/T y
   hechizos de más daño). Uso: node tools/horde_cubes.mjs
*/
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const DIR = 'effectcraft/cache';
const SETS = readdirSync(DIR).filter(f => /^[a-z]{3}\.json$/.test(f)).map(f => f.slice(0, 3));
const cache = {};
for (const s of SETS) cache[s] = JSON.parse(readFileSync(`${DIR}/${s}.json`, 'utf8'));

function pool(sets) {
  const out = [];
  for (const s of sets) for (const c of cache[s] || []) {
    if (!c || c.lang && c.lang !== 'en') continue;
    out.push(Object.assign({ set: s }, c));
  }
  return out;
}
const low = s => String(s || '').toLowerCase();
const kw = c => (c.keywords || []).map(k => low(k)).filter(k => ['haste', 'trample', 'flying', 'menace', 'vigilance', 'lifelink', 'first strike', 'double strike', 'deathtouch', 'reach'].includes(k));
function score(c) {
  let s = (Number(c.power) || 0) + (Number(c.toughness) || 0);
  s += kw(c).length * 0.8;
  s += c.rarity === 'mythic' ? 1.2 : c.rarity === 'rare' ? 1 : c.rarity === 'uncommon' ? 0.5 : 0;
  return s;
}
function effectOf(c) {
  const o = low(c.oracle_text);
  let m;
  if ((m = o.match(/each opponent loses (\d+) life/))) return { k: 'drain', n: +m[1] };
  if ((m = o.match(/deals? (\d+) damage to each opponent|deals? (\d+) damage to target player|deals? (\d+) damage to each player|deals? (\d+) damage to any target/))) {
    const n = +(m[1] || m[2] || m[3] || m[4]);
    return n ? { k: 'burn', n } : null;
  }
  if ((m = o.match(/creatures you control get \+(\d+)\/\+(\d+)/))) return { k: 'pump', p: +m[1], t: +m[2] };
  if ((m = o.match(/create (a|an|one|two|three|four|five|\d+) [^.]*tokens?/))) {
    const w = m[1];
    const n = /^\d+$/.test(w) ? +w : ({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 }[w] || 1);
    return { k: 'tokens', n };
  }
  return null;
}
function entry(c, eff) {
  const e = { n: c.name, ty: c.type_line || c.type || '', i: (c.image_uris && (c.image_uris.normal || c.image_uris.small)) || '' };
  if (c.power != null) { e.p = Number(c.power) || 0; e.t = Number(c.toughness) || 0; }
  const k = kw(c); if (k.length) e.k = [...new Set(k)];
  if (eff) e.e = eff;
  return e;
}

const GROUPS = [
  { name: 'Cubo 1 · Alba de niveles', sets: ['fdn', 'grn'] },
  { name: 'Cubo 2 · Dominaria en ruinas', sets: ['dom', 'war'] },
  { name: 'Cubo 3 · Juramento de alianzas', sets: ['rna', 'eld'] },
  { name: 'Cubo 4 · Más allá de la muerte', sets: ['thb', 'iko'] },
  { name: 'Cubo 5 · Calles y neones', sets: ['snc', 'neo'] },
  { name: 'Cubo 6 · Guerra de hermanos', sets: ['dmu', 'bro'] },
  { name: 'Cubo 7 · Cuentos y miedos', sets: ['woe', 'dsk'] },
  { name: 'Cubo 8 · Aceite y ceniza', sets: ['one', 'ecl'] },
  { name: 'Cubo 9 · Asedio total', sets: ['one', 'ecl', 'wor' in cache ? 'wor' : 'woe', 'dsk'] },
  { name: 'Cubo 10 · Última horda', sets: SETS }
];
const THRESH = [7, 8, 9, 10, 11, 12, 13, 14, 15, 99];
/* Matemática del modo: la oleada crece de 1 a 3 cartas, el bombeo
   global de +0/+0 a +2/+2 y los turnos de preparación bajan de 4 a 2.
   Con 40 cartas de cubo la horda aguanta ~10-14 turnos de mesa. */
const WAVE = [1, 1, 1, 2, 2, 2, 2, 2, 3, 3];
const PUMP = [[0, 0], [0, 0], [0, 0], [0, 0], [1, 1], [1, 1], [1, 1], [1, 1], [2, 2], [2, 2]];
const SETUP = [4, 4, 3, 3, 3, 3, 2, 2, 2, 2];

const levels = GROUPS.map((g, i) => {
  const L = i + 1;
  const all = pool(g.sets);
  const creatures = all.filter(c => /creature/i.test(c.type_line || '') && !/land/i.test(c.type_line || '') && c.power != null)
    .map(c => ({ c, s: score(c) })).sort((a, b) => b.s - a.s);
  const max = THRESH[i];
  const picks = creatures.filter(x => x.s <= max).slice(0, 24).map(x => x.c);
  for (let n = 0; picks.length < 24 && creatures.length; n++) picks.push(creatures[n % creatures.length].c);

  const spells = [];
  for (const c of all) {
    if (/creature/i.test(c.type_line || '')) continue;
    if (c.power != null) continue;
    const e = effectOf(c);
    if (!e) continue;
    if (e.k === 'burn' && e.n > 1 + Math.ceil(L / 3)) continue;
    if (e.k === 'drain' && e.n > 1 + Math.ceil(L / 2)) continue;
    spells.push(entry(c, e));
    if (spells.length >= 160) break;
  }
  const waveCards = [];
  const sp = spells.length ? spells : [];
  for (let n = 0; waveCards.length < 16 && sp.length; n++) waveCards.push(sp[(n * 7 + L) % sp.length]);

  const cards = [...picks.map(c => entry(c)), ...waveCards];
  while (cards.length < 40) cards.push(picks[cards.length % picks.length] && entry(picks[cards.length % picks.length]));
  while (cards.length > 40) cards.pop();

  return {
    level: L, name: g.name, sets: g.sets, wave: WAVE[i], pump: PUMP[i], setup: SETUP[i],
    cards
  };
});

const body = '/* Cubos de Hordas (generado por tools/horde_cubes.mjs).\n   10 mazos de 40 cartas: 24 criaturas y 16 hechizos simples. */\nwindow.HORDE_CUBES = ' + JSON.stringify(levels) + ';\n';
writeFileSync('js/herald_horde_cubes.js', body);
const counts = levels.map(l => l.cards.length + '/' + l.cards.filter(c => c.e).length);
console.log('Cubos:', levels.length, 'Cartas/efectos por cubo:', counts.join(' '));
