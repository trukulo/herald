/* Herald · auditoría de cartas al azar.
   Elige N cartas de la caché de Scryfall y busca en el código del motor cada
   acción y palabra clave que usa su texto. Lo que no aparece en ningún sitio se
   marca como «sin evidencia»: es lo que hay que mirar.

   Uso:
     node tools/cards_audit.mjs            -> 10 cartas
     node tools/cards_audit.mjs 25         -> 25 cartas
     node tools/cards_audit.mjs 10 12345   -> semilla fija

   Con HARK_APPEND=1 escribe el informe al final de AUDITORIA-CARTAS.md. */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const cacheDir = path.join(root, 'effectcraft', 'cache');

const N = Math.max(1, Math.min(200, +(process.argv[2] || 10)));
const SEED = process.argv[3] ? +process.argv[3] : Date.now() % 2147483647;

/* PRNG reproducible (mulberry32) */
let s = SEED >>> 0;
const rnd = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ---------- cartas ---------- */
const pool = [];
for (const f of fs.readdirSync(cacheDir).filter(x => x.endsWith('.json'))) {
  let arr;
  try { arr = JSON.parse(fs.readFileSync(path.join(cacheDir, f), 'utf8')); } catch { continue; }
  if (!Array.isArray(arr)) continue;
  const set = f.replace(/\.json$/, '').toUpperCase();
  for (const c of arr) {
    const text = String(c.oracle_text || '');
    if (!text.trim()) continue;
    if (/^(basic )?land$/i.test(String(c.type_line || '').trim())) continue;
    pool.push({
      name: c.name, set, type: String(c.type_line || ''), cost: String(c.mana_cost || ''),
      text, kw: (c.keywords || []).map(k => String(k).toLowerCase())
    });
  }
}
if (!pool.length) { console.error('No hay cartas en la caché.'); process.exit(1); }

/* ---------- código del motor ---------- */
const codeFiles = [path.join(root, 'index.html')].concat(
  fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => path.join(root, 'js', f))
);
let code = '';
for (const f of codeFiles) { try { code += fs.readFileSync(f, 'utf8') + '\n'; } catch {} }
const lowCode = code.toLowerCase();

/* ---------- lo que se busca ---------- */
/* card: qué texto de la carta lo activa · code: qué debe existir en el motor */
const CHECKS = [
  { name: 'contador objetivo', card: /counter target/i, code: /counter target (?:noncreature )?spell/ },
  { name: 'destruir objetivo', card: /destroy target/i, code: /destroy target/ },
  { name: 'exiliar objetivo', card: /exile target|exile up to/i, code: /exile target/ },
  { name: 'exiliar hasta que salga', card: /until [^.]*leaves the battlefield/i, code: /rules_banish|rules-banish/ },
  { name: 'regresar a la mano', card: /return target[^.]*to (?:its|their) owner'?s hand/i, code: /to (?:its )?owner.?s hand|owner'?s hand/i },
  { name: 'regresar del cementerio', card: /return target[^.]*(?:from your|from a|from target player'?s) graveyard/i, code: /from (?:your|a) graveyard/ },
  { name: 'daño', card: /deals? \d+ damage|deals? x damage/i, code: /deals? (\d+|x) damage/ },
  { name: 'prevenir daño', card: /prevent (?:all|the next|\d)/i, code: /prevent (?:all )?(?:the next )?/ },
  { name: 'ganar vida', card: /you gain \d+ life|gains? \d+ life/i, code: /gain \d+ life|life \+?=/ },
  { name: 'perder vida', card: /lose \d+ life|loses? \d+ life/i, code: /lose (?:\\d|one|two)/ },
  { name: 'robar cartas', card: /draws? (?:a|one|two|three|\d+) cards?/i, code: /cards?/ },
  { name: 'descartar', card: /discards? (?:a|your|two|\d+) cards?/i, code: /handleDiscard|discard (?:two|your hand)/ },
  { name: 'sacrificar', card: /sacrifices?/i, code: /sacrificeFor|handleSacrifice/ },
  { name: 'molino', card: /mills? (?:a|one|two|three|\d+)/i, code: /handleMill/ },
  { name: 'adivinar', card: /\bscry\b/i, code: /applyScry/ },
  { name: 'vigilar', card: /\bsurveil\b/i, code: /surveil/ },
  { name: 'buscar en la biblioteca', card: /search your library/i, code: /search your library/i },
  { name: 'barajar', card: /shuffle your library/i, code: /shuffle/i },
  { name: 'revelar', card: /reveal the top/i, code: /reveal/i },
  { name: 'fichas', card: /create .*tokens?/i, code: /spawnToken|upgradeToken/ },
  { name: 'contadores +1/+1', card: /\+1\/\+1 counter/i, code: /addCtr/ },
  { name: 'contadores -1/-1', card: /-1\/-1 counter/i, code: /mctr/ },
  { name: 'girar', card: /\btap target|\btaps? target/i, code: /tap target/ },
  { name: 'enderezar', card: /untap/i, code: /untapAll|untap/ },
  { name: 'pelea', card: /\bfights?\b/i, code: /fights?\b/ },
  { name: 'copiar', card: /copy target|copy of/i, code: /handleCopy|copyPerm/ },
  { name: 'ganar el control', card: /gain control of/i, code: /gain control/ },
  { name: 'coste adicional', card: /as an additional cost/i, code: /additional cost/ },
  { name: 'coste de X', card: /cost \{X\}|\{X\}/i, code: /openX|maxX/ },
  { name: 'entra girado', card: /enters (?:the battlefield )?tapped/i, code: /enters tapped|entersTapped/ },
  { name: 'entra con contadores', card: /enters with .*counter/i, code: /enters with/ },
  { name: 'no puede bloquear', card: /can'?t block/i, code: /can.?t block/ },
  { name: 'no puede ser bloqueado', card: /can'?t be blocked/i, code: /can.?t be blocked/ },
  { name: 'debe ser bloqueado', card: /must be blocked/i, code: /must be blocked/ },
  { name: 'daño de combate', card: /assigns? .*combat damage|combat damage/i, code: /combat damage/ },
  { name: 'turno extra', card: /takes? an extra turn/i, code: /extra turn/ },
  { name: 'fase extra', card: /extra (?:combat|main) phase/i, code: /extra (?:combat|main) phase/ },
  { name: 'contrarrestar (no objetivo)', card: /counter (?:that|each|all) /i, code: /counter/ },
  { name: 'coste menos', card: /costs? \{?\d*\}? ?less to cast|less to cast/i, code: /less to cast/ },
  { name: 'fase fuera', card: /phase (?:it |that permanent )?out/i, code: /phase (?:it|out)/ },
  { name: 'regenerar', card: /regenerat/i, code: /regenerat/ },
  { name: 'equipo / equipar', card: /\bequip\b/i, code: /attachEquip/ },
  { name: 'encantar', card: /^enchant /im, code: /enchant / },
  { name: 'aura: anexar', card: /^enchant /im, code: /aura/ },
  { name: 'modos', card: /choose (?:one|two|three|one or both)/i, code: /modesOf/ },
  { name: 'compañero de mesa', card: /each opponent|each player/i, code: /each opponent|each player/ },
  { name: 'planear / plot', card: /\bplot\b/i, code: /plot/i },
  { name: 'vínculo vital', card: /lifelink/i, code: /lifelink/ },
  { name: 'toque mortal', card: /deathtouch/i, code: /deathtouch/ },
  { name: 'volar', card: /\bflying\b/i, code: /flying/ },
  { name: 'arrollar', card: /\btrample\b/i, code: /trample/ },
  { name: 'prisa', card: /\bhaste\b/i, code: /haste/ },
  { name: 'dañar primero', card: /first strike|double strike/i, code: /first strike/ },
  { name: 'vigilancia', card: /\bvigilance\b/i, code: /vigilance/ },
  { name: 'menaza', card: /\bmenace\b/i, code: /menace/ },
  { name: 'protección', card: /protection from/i, code: /protQualities|combatProtects/ },
  { name: 'velo / antimaleficio', card: /hexproof|shroud/i, code: /hexproof|shroud/ },
  { name: 'indestructible', card: /indestructible/i, code: /indestructible/ },
  { name: 'imbloqueable por miedo', card: /\bfear\b|\bintimidate\b/i, code: /\\bfear\\b|intimidate/ },
  /* familias que casi siempre fallan cuando la palabra no está en el motor */
  { name: 'blight', card: /\bblight \d/i, code: /\bblight\b/ },
  { name: 'vivid', card: /\bvivid —/i, code: /\bvivid\b/ },
  { name: 'ataca solo', card: /attacks? alone/i, code: /attacks? alone/ },
  { name: '«as … enters, you may»', card: /as [^.]{0,40}enters?, you may/i, code: /as [^.]{0,40}enters?, you may/ },
  { name: 'equipar con tipo', card: /equip (?:knight|warrior|soldier|rogue|wizard|[a-z]+) \{/i, code: /equip (?:knight|warrior|soldier|rogue|wizard)/ },
  { name: 'elegir tipo de criatura', card: /choose a creature type/i, code: /choose a creature type/ },
  { name: 'modificado', card: /is modified/i, code: /\bmodified\b/ },
  { name: '«you may pay» en un disparo', card: /you may pay \{/i, code: /you may pay \{/ },
  { name: 'coste total de maná', card: /total mana value|with total/i, code: /total mana value/ },
  { name: 'X en la mano', card: /where x is/i, code: /where x is/ },
  { name: '«any number of»', card: /any number of target/i, code: /any number of target/ },
  { name: '«that many»', card: /that many/i, code: /that many/ },
  { name: 'desterrar hasta el final del turno', card: /until (?:the )?end of turn[^.]*exile|exile[^.]*until the end of turn/i, code: /until the end of turn/ }
];

const KW_CHECKS = [
  'flying', 'trample', 'haste', 'vigilance', 'menace', 'lifelink', 'deathtouch', 'first strike',
  'double strike', 'reach', 'flash', 'hexproof', 'indestructible', 'ward', 'toxic', 'prowess',
  'defender', 'fear', 'intimidate', 'banding', 'rampage', 'bushido', 'flanking', 'shadow',
  'horsemanship', 'provoke', 'wither', 'infect', 'afflict', 'ascend', 'devoid', 'changeling',
  'convoke', 'delve', 'cascade', 'storm', 'madness', 'flashback', 'undying', 'persist',
  'annihilator', 'exalted', 'battle cry', 'melee', 'enchant', 'equip', 'fortify', 'crew',
  'saddle', 'reconfigure', 'partner', 'companion', 'ward', 'protection'
];

/* ---------- un lote ---------- */
const picks = [];
const used = new Set();
while (picks.length < Math.min(N, pool.length)) {
  const i = Math.floor(rnd() * pool.length);
  if (used.has(i)) continue;
  used.add(i);
  picks.push(pool[i]);
}

function audit(card) {
  const t = card.text;
  const lacks = [];
  CHECKS.forEach(c => { if (c.card.test(t) && !c.code.test(code)) lacks.push(c.name); });
  /* palabras clave: se buscan por nombre en el motor */
  card.kw.forEach(k => {
    if (k.indexOf('protection') >= 0 || k === 'enchant') return;
    if (lowCode.indexOf(k.toLowerCase()) < 0) lacks.push('palabra clave: ' + k);
  });
  return [...new Set(lacks)];
}

const rows = picks.map(c => ({ card: c, lacks: audit(c) }));

/* ---------- informe ---------- */
const now = new Date();
const stamp = now.toLocaleString('es-ES', { hour12: false });
const flagged = rows.filter(r => r.lacks.length);
let md = '\n### ' + stamp + ' · lote de ' + rows.length + ' cartas (semilla ' + SEED + ')\n\n';
md += '| Carta | Set | Tipo | Texto | Sin evidencia en el motor |\n|---|---|---|---|---|\n';
rows.forEach(r => {
  const c = r.card;
  const txt = c.text.replace(/\n/g, ' ').replace(/\|/g, '/').slice(0, 220);
  md += '| ' + c.name.replace(/\|/g, '/') + ' | ' + c.set + ' | ' + c.type.replace(/\|/g, '/') +
    ' | ' + txt + ' | ' + (r.lacks.length ? r.lacks.join(', ') : '—') + ' |\n';
});
md += '\n' + rows.length + ' cartas, ' + flagged.length + ' con algo que mirar.\n';

if (process.env.AUDIT_APPEND === '1') {
  fs.appendFileSync(path.join(root, 'AUDITORIA-CARTAS.md'), md);
}
process.stdout.write(md);
