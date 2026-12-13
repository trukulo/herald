/* Muestra textos reales de las mecánicas que se van a implementar. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'effectcraft', 'cache');
const WANT = process.argv[2] ? new RegExp(process.argv[2], 'i') : /oil counter/i;
const lim = +(process.argv[3] || 12);
let n = 0;
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
  let arr; try { arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
  if (!Array.isArray(arr)) continue;
  for (const c of arr) {
    const t = String(c.oracle_text || '');
    if (!WANT.test(t)) continue;
    console.log('---', c.name, '|', c.type_line, '|', c.mana_cost);
    console.log(t);
    if (++n >= lim) process.exit(0);
  }
}
