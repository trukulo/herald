/* Herald · auditoría nocturna.
   Lanza `tools/cards_audit.mjs` (10 cartas al azar) cada 20 minutos y apunta
   el resultado en AUDITORIA-CARTAS.md hasta las 08:00.

   Uso:      node tools/cards_overnight.mjs
   Parar:    Ctrl+C en su terminal, o cerrar la app.

   Qué comprueba: que el texto de cada carta use acciones y palabras clave que
   aparezcan en el código del motor. «Sin evidencia» significa que esa acción
   o esa palabra no está en ningún archivo: hay que mirarla a mano.
   Qué NO comprueba: que el efecto salga bien en una partida real. Eso necesita
   abrir el juego y jugar la carta. */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const report = path.join(root, 'AUDITORIA-CARTAS.md');
const tool = path.join(root, 'tools', 'cards_audit.mjs');
const WAIT_MIN = 20;

const until = new Date();
until.setHours(8, 0, 0, 0);
if (until <= new Date()) until.setDate(until.getDate() + 1);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = d => d.toLocaleString('es-ES', { hour12: false });

if (!fs.existsSync(report)) {
  fs.writeFileSync(report,
    '# Auditoría de cartas al azar\n\n' +
    'Cada lote elige 10 cartas de la caché de Scryfall y compara su texto con lo que hay en el motor.\n' +
    '«Sin evidencia» = esa acción o palabra clave no aparece en `index.html` ni en `js/*.js`.\n' +
    'Es una pista para revisar a mano, no una prueba de que el efecto salga mal.\n\n' +
    'Lanzado ' + fmt(new Date()) + '; termina a las 08:00.\n');
}

let batch = 0;
while (new Date() < until) {
  batch++;
  const r = spawnSync(process.execPath, [tool, '10'], { encoding: 'utf8', cwd: root });
  fs.appendFileSync(report, (r.stdout || '') + (r.stderr ? '\n```\n' + r.stderr + '\n```\n' : ''));
  const left = until - new Date();
  if (left <= 0) break;
  const wait = Math.min(WAIT_MIN * 60 * 1000, left);
  await sleep(wait);
}

fs.appendFileSync(report, '\n---\nFin de la auditoría: ' + fmt(new Date()) + '. Lotes: ' + batch + '.\n');
