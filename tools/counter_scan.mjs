/* Lists every place that adds the same amount to `.a` and `.b` (a +1/+1 counter,
   not a pump with different values) and every `x.a += n; x.b += n` pair.
   Prints file:line and a short context. Changes nothing. */
import fs from 'node:fs';

const files = ['index.html', 'js/rules_core.js', 'js/rules_more.js', 'js/saga_pw.js', 'js/forge_compat.js', 'js/herald_rules_fix.js', 'js/lib_gy.js'];
const num = String.raw`\(?\s*[\w$.]+\.(?:a|b)\s*\|\|\s*0\s*\)?`;

function report(f, line, text) {
  console.log(f + ':' + line + '  ' + text.trim().slice(0, 140));
}

for (const f of files) {
  let src;
  try { src = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  const lines = src.split(/\r?\n/);
  const seen = new Set();
  lines.forEach((ln, i) => {
    const n = i + 1;
    if (!/\.a\b/.test(ln) || !/\.b\b/.test(ln)) return;
    if (!/\+/.test(ln)) return;
    // two assignments on one line, same amount
    const m = ln.match(/([\w$.]+)\.a\s*=\s*\(?\1\.a\s*\|\|\s*0\)?\s*\+\s*([^;]+);\s*\1\.b\s*=\s*\(?\1\.b\s*\|\|\s*0\)?\s*\+\s*([^;]+);/);
    if (m) {
      const tag = m[2].trim() === m[3].trim() ? 'COUNTER' : 'pump?';
      if (!seen.has(n)) { seen.add(n); report(f, n, tag + ' ' + m[1] + ' +' + m[2].trim()); }
    }
    const p = ln.match(/([\w$.]+)\.a\s*\+=\s*([^;]+);\s*\1\.b\s*\+=\s*([^;]+);/);
    if (p) {
      const tag = p[2].trim() === p[3].trim() ? 'COUNTER' : 'pump?';
      if (!seen.has(n)) { seen.add(n); report(f, n, tag + ' ' + p[1] + ' +' + p[2].trim()); }
    }
  });
  // adjacent lines: A then B with the same amount
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i].match(/^\s*([\w$.]+)\.a\s*=\s*\(?\1\.a\s*\|\|\s*0\)?\s*\+\s*(.+?);\s*$/);
    if (!a) continue;
    const b = lines[i + 1].match(/^\s*([\w$.]+)\.b\s*=\s*\(?\2\.b\s*\|\|\s*0\)?\s*\+\s*(.+?);\s*$/);
    if (!b || b[1] !== a[1]) continue;
    report(f, i + 1, (a[2].trim() === b[2].trim() ? 'COUNTER' : 'pump?') + ' ' + a[1] + ' +' + a[2].trim());
  }
}
