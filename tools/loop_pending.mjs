#!/usr/bin/env node
// tools/loop_pending.mjs
//
// Mide el estado del bucle de reglas de Herald y emite un plan de lote.
// Uso:
//   node tools/loop_pending.mjs            # resumen + siguiente lote de 10
//   node tools/loop_pending.mjs --batch 20 # tamaño del lote
//   node tools/loop_pending.mjs --all      # lista completa de pendientes
//   node tools/loop_pending.mjs --write    # escribe PENDIENTES-AUTO.md
//
// El bucle real lo cierra el desarrollador: implementa cada carta del lote
// en applySpell (index.html) o en la capa rules_*.js adecuada, añade prueba
// en tests/rules.mjs, y vuelve a correr este script.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const PROJECT = path.resolve(path.dirname(__filename), '..');

function run(cmd) {
  try { return execSync(cmd, { cwd: PROJECT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { return (e.stdout || '') + (e.stderr || ''); }
}

const args = process.argv.slice(2);
const batch = (() => { const i = args.indexOf('--batch'); return i >= 0 ? +args[i + 1] || 10 : 10; })();
const write = args.includes('--write');
const all = args.includes('--all');

// 1. forge_gap
const gapOut = run('node tools/forge_gap.mjs');
const gapLine = gapOut.split('\n').find(l => /BUCLE:|huecos/.test(l)) || '';
const gapMatch = gapOut.match(/(\d+)\s*\/\s*(\d+)/);

// 2. audit no-action
const auditOut = run('node tools/text_parser_audit.mjs --noaction');
const mAcc = auditOut.match(/Aceptados con alguna acción:\s*(\d+)\/(\d+)/);
const mNo = auditOut.match(/Sin ninguna acción:\s*(\d+)/);
const accepted = mAcc ? +mAcc[1] : 0;
const total = mAcc ? +mAcc[2] : 0;
const noAction = mNo ? +mNo[1] : 0;

// parse no-action cards: lines like "  [TRK] Name :: oracle..."
const pending = [];
for (const line of auditOut.split('\n')) {
  const mm = line.match(/^\s*\[([A-Z]+)\]\s*(.+?)\s*::\s*(.+)$/);
  if (mm) pending.push({ set: mm[1], name: mm[2].trim(), oracle: mm[3].trim() });
}

// 3. classify: complex (no simple category). Heuristic: oracle contains
//    X, "choose", "may", "if", "unless", "each", "all", "until", "extra turn",
//    "outside the game", "sideboard", "exchange", "becomes".
const complexRe = /\b(x|choose|may|if |unless|each|all |until|extra turn|outside the game|sideboard|exchange|becomes|reveal the top)\b/i;
const complex = pending.filter(p => complexRe.test(p.oracle));
const simple = pending.filter(p => !complexRe.test(p.oracle));

// Already implemented in applySpell (names we added). Keep in sync manually.
const DONE = new Set([
  'Exsanguinate','Mulch','Fling','Rise of the Dark Realms','Engulf the Shore','Crackle with Power',
  'Genesis Wave','Time Stop','Displacement Wave','Madcap Experiment','Tasha\'s Hideous Laughter',
  'Branching Timeline','Deep Space Scan','Stargaze','Extract a Confession','Slaughter the Strong',
  'Solar Blaze','Extinction Event','Mnemonic Betrayal','Gather the Pack','Pieces of the Puzzle',
  'Animist\'s Awakening','Epiphany at the Drownyard','Glorious End','Portent of Calamity',
  'Corpse Explosion','Relentless Pursuit','Ravnica at War','Sanguine Sacrament','Perilous Predicament',
  'Providence','Summary Dismissal','Coax from the Blind Eternities','Allure of the Unknown',
  'Whirlwind Denial','Fae of Wishes','Invoke Calamity','Alchemist\'s Gambit','By Invitation Only',
  'Harness Infinity','Kazuul\'s Fury','Benefaction of Rhonas','Oketra\'s Last Mercy',
  'Sword-Point Diplomacy','Sphinx\'s Decree',
  'Pain 101','Soul Immolation','Undying Malice','Break Down the Door','Demonic Counsel',
  'Waltz of Rage','Strength of Will','Vincent\'s Limit Break','Cruelclaw\'s Heist','Choreographed Sparks',
  'Call Damage Control',
  'Dawn\'s Truce','Mind Spring','Parting Gust','Another Round',
  'Betrayal at the Vault','Fleeting Reflection',
  'Make Your Own Luck','Map the Frontier',
  'Pillage the Bog','Pitiless Carnage',
  'Shifting Grift','This Town Ain\'t Big Enough'
]);
const todoComplex = complex.filter(p => !DONE.has(p.name));

const show = all ? todoComplex : todoComplex.slice(0, batch);

let out = '';
out += '# Bucle de reglas · estado automático\n\n';
out += 'Generado por `node tools/loop_pending.mjs`.\n\n';
out += '## Medida\n';
out += '- forge_gap: ' + (gapMatch ? gapMatch[0] : '?') + ' · ' + (gapLine.trim() || '') + '\n';
out += '- Auditoría central: ' + accepted + '/' + total + ' con acción (' + (total ? (accepted/total*100).toFixed(1) : '0') + '%)\n';
out += '- Sin acción central: ' + noAction + ' (complejas: ' + todoComplex.length + ', simples: ' + simple.length + ')\n\n';
out += '## Siguiente lote (' + show.length + ' de ' + todoComplex.length + ' complejas pendientes)\n\n';
show.forEach((p, i) => {
  out += (i + 1) + '. **' + p.name + '** [' + p.set + ']\n';
  out += '   > ' + p.oracle + '\n\n';
});
out += '## Instrucciones del bucle\n';
out += '1. Implementa cada carta del lote en `applySpell` (index.html) o en la capa `rules_*.js` adecuada.\n';
out += '2. Añade una prueba en `tests/rules.mjs` (patrón `loadEffects` + `effCard`).\n';
out += '3. Evita comillas simples dentro de literales regex (rompen `extractSrc`).\n';
out += '4. Corre `node tests/rules.mjs` (debe quedar 0 failed) y `node tools/forge_gap.mjs` (código 0).\n';
out += '5. Bumpea `?v=` en index.html y `VERSION`/PRECACHE en sw.js.\n';
out += '6. Vuelve a correr este script para el siguiente lote.\n';

console.log(out);

if (write) {
  const file = path.join(PROJECT, 'PENDIENTES-AUTO.md');
  fs.writeFileSync(file, out, 'utf-8');
  console.log('Escrito: ' + file);
}

