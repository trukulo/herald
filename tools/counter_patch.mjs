/* Moves +1/+1 counters out of the temporary pump fields (`a`/`b`).
   Matches `X.a = (X.a || 0) + V; X.b = (X.b || 0) + V;` and `X.a += V; X.b += V;`
   with the same V, and the same pattern on two adjacent lines.
   Skips any line that mentions tempBoost (those are pumps until end of turn).
   Usage: node tools/counter_patch.mjs [--write] */
import fs from 'node:fs';

const write = process.argv.includes('--write');
const files = ['js/rules_core.js', 'js/rules_more.js', 'js/forge_compat.js', 'js/herald_rules_fix.js', 'index.html'];

const eqNum = (v) => v.replace(/\s+/g, '');

function convert(text, file, log) {
  const step = /([\w$.]+)\.a\s*=\s*\(?\1\.a\s*\|\|\s*0\)?\s*\+\s*([^;]+);\s*\1\.b\s*=\s*\(?\1\.b\s*\|\|\s*0\)?\s*\+\s*([^;]+);/g;
  const pluseq = /([\w$.]+)\.a\s*\+=\s*([^;]+);\s*\1\.b\s*\+=\s*([^;]+);/g;
  const maker = code => file === 'js/rules_more.js' ? `addC(${code});` : `addCtr(${code});`;
  text = text.replace(step, (m, who, va, vb) => {
    if (eqNum(va) !== eqNum(vb)) return m;
    log.push([file, m.trim(), maker(`${who}, ${va.trim()}`)]);
    return maker(`${who}, ${va.trim()}`);
  });
  text = text.replace(pluseq, (m, who, va, vb) => {
    if (eqNum(va) !== eqNum(vb)) return m;
    log.push([file, m.trim(), maker(`${who}, ${va.trim()}`)]);
    return maker(`${who}, ${va.trim()}`);
  });
  // two adjacent lines, same amount
  text = text.replace(/^(\s*)([\w$.]+)\.a\s*=\s*\(?\2\.a\s*\|\|\s*0\)?\s*\+\s*([^;\n]+);\n\s*\2\.b\s*=\s*\(?\2\.b\s*\|\|\s*0\)?\s*\+\s*([^;\n]+);/gm,
    (m, ind, who, va, vb) => {
      if (eqNum(va) !== eqNum(vb)) return m;
      const out = `${ind}${maker(`${who}, ${va.trim()}`)}`;
      log.push([file, m.trim().replace(/\n\s*/g, ' '), out.trim()]);
      return out;
    });
  return text;
}

const log = [];
for (const f of files) {
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  // lines that mention tempBoost keep their pump
  const lines = src.split(/\r?\n/);
  const out = lines.map((line, i) => {
    /* pumps: hasta el final del turno, destreza, grito de guerra y melé */
    const near = [lines[i], lines[i + 1], lines[i - 1]].join(' ');
    const before = lines.slice(Math.max(0, i - 4), i).join(' ');
    if (/tempBoost|_prow/.test(near)) return line;
    if (/\bmelee\b|battle cry|until end of turn/i.test(near + ' ' + before)) return line;
    return convert(line, f, log);
  }).join('\n');
  if (write && out !== src) fs.writeFileSync(f, out);
}

for (const [f, from, to] of log) console.log(f + '\n  - ' + from + '\n  + ' + to);
console.log('\n' + log.length + ' replacements' + (write ? ' written' : ' (dry run)'));
