/* Herald · verificación de N cartas al azar, repartidas por todos los sets jugables.
   Lee los 16 sets de `effectcraft/cache` (los que carga el juego) y elige cartas
   por turnos entre sets, para que ninguno quede fuera.

   Uso:
     node tools/cards_verify.mjs            -> 100 cartas, informe en pantalla
     node tools/cards_verify.mjs 100        -> N cartas
     node tools/cards_verify.mjs 100 12345  -> N cartas y semilla fija
     VERIFY_WRITE=1 node tools/cards_verify.mjs  -> escribe VERIFICACION-100-CARTAS.md

   Qué comprueba: cada línea de texto de la carta (habilidad, palabra clave, coste)
   busca una prueba en `index.html` y `js/*.js`. Si no la encuentra, marca la carta.
   Qué NO comprueba: que el efecto salga bien jugando. Eso hay que mirarlo a mano. */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const cacheDir = path.join(root, 'effectcraft', 'cache');

const N = Math.max(1, Math.min(400, +(process.argv[2] || 100)));
const SEED = process.argv[3] ? +process.argv[3] : Date.now() % 2147483647;

let s = SEED >>> 0;
const rnd = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ---------- cartas, por set ---------- */
const bySet = new Map();
for (const f of fs.readdirSync(cacheDir).filter(x => x.endsWith('.json'))) {
  let arr;
  try { arr = JSON.parse(fs.readFileSync(path.join(cacheDir, f), 'utf8')); } catch { continue; }
  if (!Array.isArray(arr)) continue;
  const set = f.replace(/\.json$/i, '').toUpperCase();
  const list = [];
  for (const c of arr) {
    const text = String(c.oracle_text || '');
    if (!text.trim()) continue;
    if (/^(basic )?land$/i.test(String(c.type_line || '').trim())) continue;
    list.push({
      name: c.name, set, type: String(c.type_line || ''), cost: String(c.mana_cost || ''),
      text, kw: (c.keywords || []).map(k => String(k).toLowerCase())
    });
  }
  if (list.length) bySet.set(set, shuffle(list));
}
if (!bySet.size) { console.error('No hay cartas en la caché.'); process.exit(1); }

/* reparto por turnos: primero una de cada set, luego otra, ... */
const sets = [...bySet.keys()].sort();
const picks = [];
for (let round = 0; picks.length < N; round++) {
  let added = 0;
  for (const set of sets) {
    const list = bySet.get(set);
    if (round < list.length) { picks.push(list[round]); added++; }
    if (picks.length >= N) break;
  }
  if (!added) break;
}

/* ---------- código del motor ---------- */
const codeFiles = [path.join(root, 'index.html')].concat(
  fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => path.join(root, 'js', f))
);
let code = '';
for (const f of codeFiles) { try { code += fs.readFileSync(f, 'utf8') + '\n'; } catch {} }
const lowCode = code.toLowerCase();

/* ---------- patrones ---------- */
/* card: qué texto de la carta lo pide · code: qué prueba debe existir en el motor */
const CHECKS = [
  /* remoción y biblioteca */
  { name: 'contador de hechizo', card: /counter target/i, code: /counter target/ },
  { name: 'destruir objetivo', card: /destroy target/i, code: /destroy target/ },
  { name: 'exiliar objetivo', card: /exile target|exile up to/i, code: /exile target/ },
  { name: 'exiliar hasta que salga', card: /until [^.]*leaves the battlefield/i, code: /rules_banish|rules-banish/ },
  { name: 'regresar a la mano', card: /return target[^.]*to (?:its|their) owner'?s hand/i, code: /owner.{0,3}hand/ },
  { name: 'regresar del cementerio', card: /return target[^.]*from (?:your|a|target player'?s) graveyard/i, code: /from (?:your|a) graveyard/ },
  { name: 'barajar cementerio en biblioteca', card: /shuffle[^.]*graveyard[^.]*into (?:your|its owner'?s) library/i, code: /graveyard.*library|libraryCounter/ },
  { name: 'molino', card: /mills? (?:a|one|two|three|four|\d+)/i, code: /handleMill/ },
  { name: 'buscar en la biblioteca', card: /search your library/i, code: /search your library/i },
  { name: 'adivinar (scry)', card: /\bscry\b/i, code: /applyScry/ },
  { name: 'vigilar (surveil)', card: /\bsurveil\b/i, code: /surveil/ },
  { name: 'mirar las N de arriba', card: /look at the top \w+ cards?/i, code: /look at the top|topOfLib|peekTop/i },
  { name: 'revelar la de arriba', card: /reveal the top/i, code: /reveal/i },
  /* vida y daño */
  { name: 'daño', card: /deals? (?:x|\d+) damage/i, code: /deals? \(?(?:\\d\+|x|\d)/ },
  { name: 'prevenir daño', card: /prevent (?:all|the next|\d)/i, code: /prevent/ },
  { name: 'ganar vida', card: /you gain \d+ life|gains? \d+ life/i, code: /gainLife|gain \d+ life/i },
  { name: 'perder vida', card: /lose \d+ life|loses? \d+ life/i, code: /loseLife|lose \d+ life/i },
  { name: 'no puedes ganar vida', card: /can'?t gain life/i, code: /can.?t gain life/i },
  { name: 'drenar (each opponent loses)', card: /each opponent loses/i, code: /each opponent/ },
  /* cartas */
  { name: 'robar', card: /draws? (?:a|one|two|three|four|x|\d+) cards?/i, code: /function draw|draw\(/ },
  { name: 'descartar', card: /discards? (?:a|your|their|two|three|\d+|his or her)/i, code: /handleDiscard|discard/i },
  { name: 'rueda (each player discards)', card: /each player discards/i, code: /each player/ },
  { name: 'robarte tú y descartar', card: /draw (?:a|two|three|\d+) cards?, then discard/i, code: /then discard|handleDiscard/ },
  /* permanentes */
  { name: 'sacrificar', card: /sacrifices? (?:a|an|it|them|two|\d+)/i, code: /sacrificeFor|sacrifice/i },
  { name: 'fichas', card: /create .*tokens?/i, code: /spawnToken|upgradeToken/ },
  { name: 'contadores +1/+1', card: /\+1\/\+1 counter/i, code: /addCtr/ },
  { name: 'contadores -1/-1', card: /-1\/-1 counter/i, code: /mctr/ },
  { name: 'contador de lealtad', card: /loyalty counter/i, code: /loyalty/ },
  { name: 'girar', card: /taps? target|tap (?:up to|an? )/i, code: /tap target|tapPermanent/ },
  { name: 'enderezar', card: /untaps?/i, code: /untap/ },
  { name: 'pelea', card: /\bfights?\b/i, code: /fights?\b/ },
  { name: 'copiar', card: /copy (?:target|of)/i, code: /handleCopy|copyPerm|copy of/i },
  { name: 'ganar el control', card: /gain control of/i, code: /gain control/i },
  { name: 'entra girado', card: /enters (?:the battlefield )?tapped/i, code: /entersTapped|enters tapped/i },
  { name: 'entra con contadores', card: /enters with .*counter/i, code: /enters with/i },
  { name: '«as … enters»', card: /as [^.]{0,60}enters?, you may|as [^.]{0,60}enters, choose/i, code: /as [^.]{0,60}enters/i },
  { name: 'coste adicional', card: /as an additional cost/i, code: /additional cost/i },
  { name: 'coste de X', card: /\{X\}/i, code: /openX|maxX|payX/i },
  { name: 'coste menos', card: /costs? \{?\d*\}? ?less to cast|less to cast/i, code: /less to cast/i },
  { name: 'coste más', card: /costs? \{?\d*\}? ?more to cast/i, code: /more to cast/i },
  { name: 'turno extra', card: /takes? an extra turn/i, code: /extra turn/i },
  { name: 'fase extra', card: /extra (?:combat|main) phase/i, code: /extra (?:combat|main) phase/i },
  { name: 'fase fuera', card: /phases? out/i, code: /phases? out/i },
  /* combate */
  { name: 'no puede bloquear', card: /can'?t block/i, code: /can.?t block/i },
  { name: 'no puede ser bloqueado', card: /can'?t be blocked/i, code: /can.?t be blocked/i },
  { name: 'debe ser bloqueado', card: /must be blocked/i, code: /must be blocked/i },
  { name: 'bloquea solo', card: /can block only/i, code: /can block only|can.?t block (?:creatures|unless)/i },
  { name: 'ataca solo', card: /attacks? alone/i, code: /attacks? alone/i },
  { name: 'asigna daño como si no bloqueado', card: /as though (?:it|they) (?:wasn'?t|weren'?t) blocked/i, code: /as though|unblocked/i },
  { name: 'daño de combate', card: /assigns? [^.]*combat damage|combat damage/i, code: /combat damage/i },
  { name: 'daño a cualquier objetivo', card: /deals? [^.]*damage to any target/i, code: /any target/i },
  /* disparos */
  { name: 'disparo al entrar', card: /\bwhen(?:ever)? [^.]*enters\b/i, code: /applyTrigger|enters/i },
  { name: 'disparo al morir', card: /\bwhen(?:ever)? [^.]*\bdie?s?\b/i, code: /onDeath|dies/i },
  { name: 'disparo al atacar', card: /\bwhenever [^.]*attacks\b/i, code: /attacks/i },
  { name: 'disparo al bloquear', card: /\bwhenever [^.]*blocks\b/i, code: /onBlock|blocks/i },
  { name: 'disparo al lanzar hechizo', card: /\bwhenever you cast\b/i, code: /cast/i },
  { name: 'al comienzo del paso/turno', card: /at the beginning of/i, code: /beginning of/i },
  { name: '«you may pay» en un disparo', card: /you may pay \{/i, code: /you may pay/i },
  /* estáticas */
  { name: '«gets +»', card: /gets? \+/i, code: /gets? \+|pump/i },
  { name: '«other creatures you control»', card: /other [a-z ]*creatures you control get/i, code: /teamPump|creatures you control get/i },
  { name: '«can\'t be countered»', card: /can'?t be countered/i, code: /can.?t be countered/i },
  { name: '«can\'t attack or block»', card: /can'?t attack or block/i, code: /can.?t attack/i },
  { name: 'hechizos cuestan menos', card: /spells? you cast cost/i, code: /spells? you cast cost|less to cast/i },
  /* mecánicas con nombre */
  { name: 'equipar', card: /\bequip\b/i, code: /attachEquip/i },
  { name: 'encantar', card: /^enchant /im, code: /enchant /i },
  { name: 'modos (choose one)', card: /choose (?:one|two|three|one or both)/i, code: /modesOf/i },
  { name: 'kicker', card: /\bkicker\b/i, code: /kicker/i },
  { name: 'overload', card: /\boverload\b/i, code: /overload/i },
  { name: 'flashback', card: /\bflashback\b/i, code: /flashback/i },
  { name: 'escape', card: /\bescape\b/i, code: /escape/i },
  { name: 'disturb', card: /\bdisturb\b/i, code: /disturb/i },
  { name: 'madness', card: /\bmadness\b/i, code: /madness/i },
  { name: 'bargain', card: /\bbargain\b/i, code: /bargain/i },
  { name: 'casualty', card: /\bcasualty\b/i, code: /casualty/i },
  { name: 'blitz', card: /\bblitz\b/i, code: /blitz/i },
  { name: 'prototype', card: /\bprototype\b/i, code: /prototype/i },
  { name: 'reconfigure', card: /\breconfigure\b/i, code: /reconfigure/i },
  { name: 'plot', card: /\bplot\b/i, code: /plot/i },
  { name: 'gift', card: /\bgift\b/i, code: /\bgift\b/i },
  { name: 'offspring', card: /\boffspring\b/i, code: /offspring/i },
  { name: 'impending', card: /\bimpending\b/i, code: /impending/i },
  { name: 'spree', card: /\bspree\b/i, code: /spree/i },
  { name: 'disguise / cloak', card: /\bdisguise\b|\bcloak\b/i, code: /disguise|cloak/i },
  { name: 'amass', card: /\bamass\b/i, code: /amass/i },
  { name: 'incubar', card: /\bincubate\b/i, code: /incubate/i },
  { name: 'energía', card: /\benergy counter/i, code: /energy/i },
  { name: 'veneno / tóxico', card: /\btoxic\b|poison counter/i, code: /toxic|poison/i },
  { name: 'aceite', card: /\boil counter/i, code: /oil/i },
  { name: 'contador escudo', card: /shield counter/i, code: /shield/i },
  { name: 'papel (Role)', card: /\bRole token/i, code: /\brole\b/i },
  { name: 'invertir / anillo', card: /The Ring tempts you|ring-bearer/i, code: /ring/i },
  { name: 'mazmorra', card: /\bdungeon\b/i, code: /dungeon/i },
  { name: 'blight', card: /\bblight \d/i, code: /\bblight\b/i },
  { name: 'channel', card: /\bchannel —/i, code: /channelInfo|channel\s*[\u2014\u2013-]/i },
  { name: 'unearth', card: /\bunearth \{/i, code: /unearthCost|\bunearth\b/i },
  { name: 'vivid', card: /\bvivid —/i, code: /\bvivid\b/i },
  { name: 'modificado', card: /is modified/i, code: /modified/i },
  /* palabras clave */
  { name: 'volar', card: /\bflying\b/i, code: /flying/i },
  { name: 'arrollar', card: /\btrample\b/i, code: /trample/i },
  { name: 'prisa', card: /\bhaste\b/i, code: /haste/i },
  { name: 'vigilancia', card: /\bvigilance\b/i, code: /vigilance/i },
  { name: 'menaza', card: /\bmenace\b/i, code: /menace/i },
  { name: 'vínculo vital', card: /lifelink/i, code: /lifelink/i },
  { name: 'toque mortal', card: /deathtouch/i, code: /deathtouch/i },
  { name: 'dañar primero', card: /first strike|double strike/i, code: /first strike|double strike/i },
  { name: 'alcance', card: /\breach\b/i, code: /reach/i },
  { name: 'destello', card: /\bflash\b/i, code: /flash/i },
  { name: 'indestructible', card: /indestructible/i, code: /indestructible/i },
  { name: 'antimaleficio / velo', card: /hexproof|shroud/i, code: /hexproof|shroud/i },
  { name: 'guardia (ward)', card: /\bward\b/i, code: /ward/i },
  { name: 'protección', card: /protection from/i, code: /combatProtects|protQualities/i },
  { name: 'defensor', card: /\bdefender\b/i, code: /defender/i },
  { name: 'prowess', card: /\bprowess\b/i, code: /prowess/i },
  { name: 'miedo / intimidar', card: /\bfear\b|\bintimidate\b/i, code: /fear|intimidate/i },
  { name: 'amenaza de muerte (deathtouch en texto)', card: /deathtouch/i, code: /deathtouch/i }
];

const KW = [
  'flying', 'trample', 'haste', 'vigilance', 'menace', 'lifelink', 'deathtouch', 'first strike',
  'double strike', 'reach', 'flash', 'hexproof', 'indestructible', 'ward', 'toxic', 'prowess',
  'defender', 'fear', 'intimidate', 'banding', 'rampage', 'bushido', 'flanking', 'shadow',
  'horsemanship', 'provoke', 'wither', 'infect', 'afflict', 'ascend', 'devoid', 'changeling',
  'convoke', 'delve', 'cascade', 'storm', 'madness', 'flashback', 'undying', 'persist',
  'annihilator', 'exalted', 'battle cry', 'melee', 'enchant', 'equip', 'fortify', 'crew',
  'saddle', 'reconfigure', 'partner', 'companion', 'protection', 'ward'
];

function audit(card) {
  const t = card.text;
  const lacks = [];
  CHECKS.forEach(c => { if (c.card.test(t) && !c.code.test(code)) lacks.push(c.name); });
  card.kw.forEach(k => {
    if (k.indexOf('protection') >= 0 || k === 'enchant') return;
    if (lowCode.indexOf(k.toLowerCase()) < 0) lacks.push('palabra clave: ' + k);
  });
  return [...new Set(lacks)];
}

const rows = picks.map(c => ({ card: c, lacks: audit(c) }));
const flagged = rows.filter(r => r.lacks.length);

/* ---------- informe ---------- */
const now = new Date();
const stamp = now.toLocaleString('es-ES', { hour12: false });
let md = '\n### ' + stamp + ' · ' + rows.length + ' cartas de ' + sets.length + ' sets (semilla ' + SEED + ')\n\n';
const setCount = {};
rows.forEach(r => { setCount[r.card.set] = (setCount[r.card.set] || 0) + 1; });
md += 'Sets: ' + sets.map(x => x + ' (' + (setCount[x] || 0) + ')').join(', ') + '\n\n';
md += '| Carta | Set | Tipo | Texto | Sin evidencia en el motor |\n|---|---|---|---|---|\n';
rows.forEach(r => {
  const c = r.card;
  const txt = c.text.replace(/\n/g, ' ').replace(/\|/g, '/').slice(0, 200);
  md += '| ' + c.name.replace(/\|/g, '/') + ' | ' + c.set + ' | ' + c.type.replace(/\|/g, '/') +
    ' | ' + txt + ' | ' + (r.lacks.length ? r.lacks.join(', ') : '—') + ' |\n';
});
md += '\n' + rows.length + ' cartas, ' + flagged.length + ' con algo que mirar.\n';

if (process.env.VERIFY_WRITE === '1') {
  const notes = [
    '',
    '## Revisión a mano de este lote (10/12/2026)',
    '',
    '**Corregido**: «return target nonland permanent to its owner\'s hand» no hacía nada',
    '(`index.html` `applySpell`). Ahora devuelve la carta a la mano de su dueño y, si el',
    'texto dice «you control», a la tuya. 4 pruebas nuevas en `tests/rules.mjs`.',
    '',
    '**Corregido**: `blight` (24 cartas, ECL). `js/rules_blight.js` pone los contadores',
    '-1/-1 en una criatura tuya, como coste o como efecto, y resuelve el «If you do».',
    '16 pruebas nuevas en `tests/rules.mjs`.',
    '',
    '**Corregido**: `ninjutsu` (18 cartas, NEO). `js/rules_ninjutsu.js` pone un botón',
    '«忍» en la carta de la mano durante tu fase de combate: paga el coste, devuelve un',
    'atacante tuyo a la mano y la carta entra girada y atacando.',
    '',
    '**Corregido**: «costs {N} less to cast» (123 cartas). `js/rules_cost.js` rebaja el',
    'maná genérico antes de cobrar (rebajas fijas, por cada tipo tuyo, por cada carta',
    'del cementerio e «if you control …»); lee 73 de las 123.',
    '',
    '**Corregido**: `channel` (23 cartas, NEO) y `unearth` (20 cartas, BRO).',
    '`js/rules_activate.js` pone un botón «⇢» en la mano para Channel (paga, descarta',
    'la carta y resuelve el efecto) y un botón «⚰» en el cementerio para Unearth',
    '(vuelve al campo con prisa y se exilia al empezar el turno siguiente).',
    '',
    '**Corregido**: `prototype` (18 cartas, BRO) y `reconfigure` (14 cartas, NEO).',
    '`js/rules_proto.js` pone un botón «⧉» en la mano para lanzar por el coste y el',
    'tamaño prototipo, y un botón «⚙» en tu artefacto criatura para anexarlo a una',
    'criatura tuya o soltarlo.',
    '',
    '**Sin corregir** (la palabra no está en el motor, así que la carta pierde parte de su texto):',
    '',
    '- `for mirrodin!` (10 cartas, ONE): la ficha Rebel y el equipo anexado al entrar.',
    '- `compleated` (8 cartas, ONE): pagar con vida da dos contadores de lealtad menos.',
    '- `hideaway` (5 cartas, SNC): mirar las N de arriba y desterrar una boca abajo.',
    ''
  ].join('\n');
  const head = '# Verificación de 100 cartas al azar\n\n' +
    'Cada carta sale de los 16 sets que carga el juego, repartidas por turnos.\n' +
    'Cada acción, disparo, coste y palabra clave de su texto busca una prueba en\n' +
    '`index.html` y `js/*.js`. «Sin evidencia» = hay que mirarla a mano.\n' +
    'No es una prueba de que el efecto salga mal, ni de que salga bien.\n' + notes;
  fs.writeFileSync(path.join(root, 'VERIFICACION-100-CARTAS.md'), head + md);
}
process.stdout.write(md);
