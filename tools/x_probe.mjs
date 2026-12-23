// Herald · auditoría del analizador de textos de cartas
// Ejecuta el applySpell real de index.html sobre las cartas de los sets premier
// 2015 -> hoy y compara las palabras de efecto del texto con las acciones que
// el analizador ejecuta de verdad.
//
// Uso:
//   node tools/text_parser_audit.mjs             resumen
//   node tools/text_parser_audit.mjs --list      ejemplos de fallos
//   node tools/text_parser_audit.mjs --cards 30  máximo de ejemplos
//   node tools/text_parser_audit.mjs --card jeskai  seguimiento de una carta
//   node tools/text_parser_audit.mjs --noaction   cartas sin acción central
//
// Nota: mide el analizador central (index.html). Las capas de js/rules_*.js
// reescriben o resuelven muchas cartas antes de llegar aquí.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const list = args.includes('--list');
const maxCards = (() => {
  const i = args.indexOf('--cards');
  return i >= 0 ? Number(args[i + 1]) || 20 : 20;
})();
const dbgIdx = args.indexOf('--card');
const dbgName = dbgIdx >= 0 ? String(args[dbgIdx + 1] || '').toLowerCase() : '';

const today = new Date().toISOString().slice(0, 10);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function extractSrc(file, name) {
  const at = file.indexOf('function ' + name + '(');
  if (at < 0) return '';
  let i = file.indexOf('{', at), depth = 0, quote = '', esc = false;
  for (; i < file.length; i++) {
    const ch = file[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (quote) { if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (!depth) return file.slice(at, i + 1); }
  }
  return '';
}

/* sets premier 2015 -> hoy, igual que tools/forge_gap.mjs */
const setsSrc = fs.readFileSync(path.join(root, 'data', 'herald_sets.js'), 'utf8');
const sets = JSON.parse(setsSrc.slice(setsSrc.indexOf('['), setsSrc.indexOf(']') + 1))
  .filter(s => s.premier && s.released >= '2015' && s.released <= today);
const cards = [];
for (const st of sets) {
  const f = path.join(root, 'effectcraft', 'cache', String(st.code || '').toLowerCase() + '.json');
  if (!fs.existsSync(f)) continue;
  let arr;
  try { arr = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
  for (const c of arr) {
    const type = String(c.type_line || '');
    if (!/\b(Instant|Sorcery)\b/i.test(type)) continue;
    const faces = Array.isArray(c.card_faces) && c.card_faces.length ? c.card_faces : null;
    const spellFace = faces ? faces.find(f => /\b(Instant|Sorcery)\b/i.test(String(f.type_line || ''))) : null;
    const faceType = spellFace ? String(spellFace.type_line || type) : type;
    const text = String(spellFace ? (spellFace.oracle_text || '') : (c.oracle_text || (faces ? faces.map(x => x.oracle_text || '').join('\n') : '') || ''));
    if (!text.trim()) continue;
    cards.push({ name: c.name, set: String(st.code || '').toUpperCase(), type: faceType, text, mana: String((spellFace && spellFace.mana_cost) || c.mana_cost || ''), cmc: Number(c.cmc) || 0 });
  }
}

/* banco de pruebas: ejecuta el applySpell real con el motor mínimo */
const code = ['applySpell', 'tokenSpecs'].map(n => extractSrc(html, n)).filter(Boolean).join('\n')
  + '\nreturn {applySpell, tokenSpecs};';

function cleanOracle(text) {
  return String(text || '').replace(/\r/g, '').split('\n').map(line => {
    let t = line.replace(/\([^)]*\)/g, ' ').replace(/[\u0022\u201c][^\u0022\u201d]*[\u0022\u201d]/g, ' ').trim();
    if (!t) return '';
    if (/^(?:as an additional cost to cast|this spell costs|to cast this spell,)/i.test(t)) return '';
    const ci = t.indexOf(':');
    if (ci > 0) {
      const c = t.slice(0, ci).trim();
      const trigger = /^(?:when|whenever|at |if |enchant|equip\b|ward|flash\b|cycling|kicker|buyback|madness|foretell|disturb|chapter|level up|cumulative upkeep|echo\b|unearth|bestow|suspend|vanishing|fading|crew|saddle|reconfigure|prototype|casualty|bargain|gift|offspring|impending|plot\b|spree|tiered|escalate|reinforce|scavenge|embalm|eternalize|aftermath|warp|sneak|mayhem|blitz|surge|emerge|harmonize|web-slinging|beam me up|compleated|partner|friends forever)/i.test(c);
      const cost = c.indexOf(String.fromCharCode(123)) >= 0 || /^(?:sacrifice|discard|pay|exile|return|tap|untap|remove|mill|put|reveal|draw)\b/i.test(c);
      if (!trigger && cost) return '';
    }
    return t;
  }).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

function modalModes(text) {
  if (/choose (?:one|two|three|one or both|up to)/i.test(text) && /[\u2022\u2027]/.test(text)) {
    const i = text.search(/[\u2022\u2027]/);
    const parts = String(text.slice(i + 1)).split(/[\u2022\u2027]/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) return parts;
  }
  if (/\bSpree\b/i.test(text)) {
    const parts = text.split('\n').map(s => s.trim()).filter(s => /^\+\s*\{/.test(s));
    if (parts.length >= 2) return parts;
  }
  if (/choose up to .* worth of modes/i.test(text)) {
    const parts = text.split('\n').map(s => s.trim()).filter(s => /^(?:\{[^}]+\})+\s*[\u2014\u2013\-]/.test(s));
    if (parts.length >= 2) return parts;
  }
  return null;
}

function runOne(card, oracle) {
  const perm = (name, type, pow, tou) => ({
    id: Math.random(), name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0,
    pow, tou, card: { name, type, creature: /creature/i.test(type), land: /land/i.test(type), kw: [], oracle: '', colors: [], ci: [], cmc: 2, mana: '' }
  });
  const mkP = name => ({
    name, life: 20, hand: ['Hand A', 'Hand B', 'Hand C'], lib: Array.from({ length: 10 }, (_, i) => name[0] + 'L' + i),
    gy: ['Gy Creature', 'Gy Rock', 'Gy Seal', 'Gy Land', 'Gy Walker', 'Gy Instant', 'Gy Sorcery'], exile: [], deck: [],
    bf: [perm(name + ' Bear', 'Creature — Bear', 2, 2), perm(name + ' Rock', 'Artifact', 0, 0), perm(name + ' Land', 'Land', 0, 0), perm(name + ' Seal', 'Enchantment', 0, 0), perm(name + ' Walker', 'Planeswalker — Test', 0, 3), perm(name + ' Car', 'Artifact — Vehicle', 0, 0), perm(name + ' Blade', 'Artifact — Equipment', 0, 0), perm(name + ' Wall', 'Creature — Wall', 0, 4)]
  });
  const GT = { you: mkP('You'), ai: mkP('AI'), turn: 'you', over: false };
  const seen = { dmg: 0, draw: 0, token: 0, ctr: 0, discard: 0, mill: 0, destroy: 0, bounce: 0, reanimate: 0, scry: 0, counterReady: false };
  const ctx = {
    G: GT,
    window: {},
    t: (k) => k,
    logLine: (k, v) => { if (k === 'game.scryLog') seen.scry++; if (k === 'game.bounce') seen.bounce++; if (k === 'game.dmgTo') seen.dmg++; if (dbgName && card.name.toLowerCase().includes(dbgName)) console.log('LOG', card.name, k, v); },
    draw: (P, n) => { seen.draw += n || 1; for (let i = 0; i < (n || 1) && P.lib.length; i++) P.hand.push(P.lib.shift()); },
    cardOfSafe: nm => {
      if (nm === card.name) return { name: card.name, type: card.type, cmc: card.cmc, mana: card.mana, oracle: card.text, kw: [], land: /Land/i.test(card.type) };
      const gyType = /Gy Creature/.test(nm) ? 'Creature — Bear' : /Gy Rock/.test(nm) ? 'Artifact' : /Gy Seal/.test(nm) ? 'Enchantment' : /Gy Land/.test(nm) ? 'Land' : /Gy Walker/.test(nm) ? 'Planeswalker' : /Gy Instant/.test(nm) ? 'Instant' : 'Sorcery';
      return { name: nm, type: gyType, cmc: 2, mana: '', oracle: '', kw: [] };
    },
    cardName: c => (c && c.name) || '',
    endGame: () => {}, eliminateSeat: () => {},
    bestTargets: (P, role) => {
      const foe = P === GT.you ? GT.ai : GT.you;
      return role === 'self' ? P.bf.filter(x => /Creature/.test(x.card.type)) : foe.bf.filter(x => /Creature/.test(x.card.type));
    },
    checkDeaths: () => {}, checkLife: () => {}, renderBoard: () => {},
    isCreature: x => !!(x && x.card && /Creature/.test(x.card.type)),
    isPermanentCard: c => !!(c && !/\b(Instant|Sorcery)\b/i.test(String(c.type || '')) && (/creature/i.test(String(c.type || '')) || /Artifact|Enchantment|Planeswalker|Battle/i.test(String(c.type || '')))),
    hasKw: () => false, thOf: x => (x && x.tou) || 0, pwOf: x => (x && x.pow) || 0,
    killPermanent: (P, x) => { seen.destroy++; P.bf = P.bf.filter(y => y !== x); return true; },
    spawnToken: (P, sp) => { seen.token++; return {}; },
    specCount: () => 1, tokenLabel: () => 'Token',
    gyReturn: (P, c, nm, toHand) => { seen.reanimate++; const i = (P.gy || []).indexOf(nm); if (i >= 0) P.gy.splice(i, 1); return true; },
    instantiate: (nm) => ({ id: Math.random(), name: nm, card: { name: nm, type: 'Creature', creature: true, kw: [], oracle: '' }, pow: 2, tou: 2, a: 0, b: 0, ctr: 0 }),
    applyTrigger: () => {}, attachEquip: () => {},
    addCtr: (x, n) => { seen.ctr += n || 1; if (x) x.ctr = (x.ctr || 0) + (n || 1); },
    discardOne: (Q) => { seen.discard++; if (!Q.hand.length) return null; const c = Q.hand.shift(); Q.gy.push(c); return c; },
    millCards: (Q, n) => { seen.mill += n || 0; for (let i = 0; i < n && Q.lib.length; i++) Q.gy.push(Q.lib.shift()); return []; },
    TOKCOLORS: { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' },
    NUMWORDS: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 },
    KW_LIST: ['flying', 'trample', 'haste', 'vigilance', 'lifelink', 'deathtouch', 'menace', 'first strike', 'double strike', 'reach', 'defender', 'hexproof', 'indestructible', 'ward'],
    titleCase: s => String(s || '').replace(/\b[a-z]/g, ch => ch.toUpperCase())
  };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, code + '\nreturn {applySpell, tokenSpecs};');
  const api = fn(...keys.map(k => ctx[k]));
  const before = {
    youLife: GT.you.life, aiLife: GT.ai.life,
    youDmg: GT.you.bf.filter(x => /Creature/.test(x.card.type)).reduce((s, x) => s + (x.dmg || 0), 0),
    aiDmg: GT.ai.bf.filter(x => /Creature/.test(x.card.type)).reduce((s, x) => s + (x.dmg || 0), 0),
    youHand: GT.you.hand.length, youGy: GT.you.gy.length, aiGy: GT.ai.gy.length
  };
  let did = false;
  const xOracle = String(oracle).replace(/\bX\b/g, '3');
  try { did = !!api.applySpell(GT.you, { name: card.name, type: card.type, mana: card.mana, oracle: xOracle, x: 3, cmc: card.cmc, creature: false, land: false, kw: [], colors: [], ci: [] }, card.name); }
  catch (e) { return { did: false, error: String(e && e.message || e), seen, obs: {}, exp: {} }; }
  if (dbgName && card.name.toLowerCase().includes(dbgName)) console.log('STATE', GT.you.life, GT.ai.life, JSON.stringify([...GT.you.bf, ...GT.ai.bf].map(x => [x.name, x.dmg])));
  const obs = {
    damage: seen.dmg > 0 || (before.youLife - GT.you.life) > 0 || (before.aiLife - GT.ai.life) > 0 || (GT.you.bf.some(x => (x.dmg || 0) > 0)) || (GT.ai.bf.some(x => (x.dmg || 0) > 0)),
    draw: seen.draw > 0,
    lifeGain: GT.you.life > before.youLife,
    lifeLoss: GT.you.life < before.youLife || GT.ai.life < before.aiLife,
    discard: seen.discard > 0,
    mill: seen.mill > 0,
    token: seen.token > 0,
    ctr: seen.ctr > 0,
    destroy: seen.destroy > 0,
    bounce: seen.reanimate > 0 || seen.bounce > 0,
    counterReady: !!GT.you._counterReady || !!GT.ai.counterBy,
    scry: seen.scry > 0
  };
  const o = cleanOracle(oracle).toLowerCase();
  if (dbgName && card.name.toLowerCase().includes(dbgName)) console.log('CLEAN', JSON.stringify(o), 'DMG', JSON.stringify(o.match(/deals? (\d+) damage/)));
  const exp = {
    damage: /deals? \d+ damage/.test(o) && !/prevent/.test(o),
    draw: /\bdraws? (?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) cards?/.test(o),
    lifeGain: /\byou gain \d+ life\b/.test(o),
    discard: /\bdiscards?\b/.test(o),
    mill: /\bmills?\b|\bsurveil \d+/.test(o),
    token: /\bcreate[sd]?\b[^.\n]*\btokens?\b/.test(o) && !/\bcopy of\b|\btokens? that are copies\b/.test(o),
    ctr: /\bput (?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+|x) \+1\/\+1 counters?/.test(o),
    destroy: /\bdestroy\b/.test(o),
    bounce: /\breturn\b[^.\n]*\bto (?:its|their|your) (?:owner'?s )?hand\b/.test(o),
    counterReady: /\bcounter target\b[^.\n]*\bspell\b/.test(o),
    scry: /\bscry \d+\b/.test(o)
  };
  return { did, error: null, seen, obs, exp };
}

function runCard(card) {
  const modes = modalModes(card.text);
  if (!modes) return runOne(card, card.text);
  const obs = {}, exp = {}, seen = {};
  let did = false, error = null;
  for (const m of modes) {
    const r = runOne(card, m);
    did = did || r.did;
    error = error || r.error;
    for (const k of Object.keys(r.obs)) obs[k] = !!obs[k] || !!r.obs[k];
    for (const k of Object.keys(r.seen)) seen[k] = Math.max(seen[k] || 0, r.seen[k] || 0);
    for (const k of Object.keys(r.exp)) exp[k] = !!exp[k] || !!r.exp[k];
  }
  return { did, error, seen, obs, exp };
}

const totals = { cards: 0, did: 0, failNoEffect: 0, mismatches: 0, actions: {} };
const bad = [];
const noAction = [];
for (const card of cards) {
  if (!/\{X\}/i.test(card.mana)) continue;
  const r = runCard(card);
  if (dbgName && card.name.toLowerCase().includes(dbgName)) console.log('DEBUG', card.name, JSON.stringify(r));
  totals.cards++;
  if (r.did) totals.did++;
  else { totals.failNoEffect++; noAction.push(card); }
  let mismatch = false;
  const miss = [];
  for (const k of Object.keys(r.exp)) {
    if (!r.exp[k]) continue;
    const a = totals.actions[k] = totals.actions[k] || { expected: 0, ok: 0, fail: 0 };
    a.expected++;
    if (r.obs[k]) a.ok++;
    else { a.fail++; mismatch = true; miss.push(k); }
  }
  if (mismatch) {
    totals.mismatches++;
    bad.push({ card, miss, did: r.did, error: r.error });
  }
}

console.log('SONDA X · hechizos con {X} a X=3 (applySpell central de index.html)');
console.log('Sets premier 2015 -> ' + today.slice(0, 4) + ' · ' + cards.length + ' instantáneos/conjuros en caché\n');
console.log('Aceptados con alguna acción: ' + totals.did + '/' + totals.cards + ' (' + (100 * totals.did / (totals.cards || 1)).toFixed(1) + '%)');
console.log('Sin ninguna acción:         ' + totals.failNoEffect + '');
console.log('Con al menos una acción esperada no observada: ' + totals.mismatches + '\n');
console.log('Por acción (texto que la pide / el analizador la ejecuta):');
for (const k of Object.keys(totals.actions)) {
  const a = totals.actions[k];
  console.log('  ' + k.padEnd(14) + ' ' + String(a.ok).padStart(5) + '/' + String(a.expected).padEnd(5) + ' fallos: ' + a.fail);
}
if (args.includes('--noaction')) {
  console.log('\n== Sin acción en el analizador central (' + noAction.length + ') ==');
  noAction.slice(0, maxCards).forEach(c => console.log('  [' + c.set + '] ' + c.name + ' :: ' + c.text.replace(/\n/g, ' / ').slice(0, 170)));
}
if (list) {
  const byAction = {};
  for (const b of bad) for (const k of b.miss) { (byAction[k] = byAction[k] || []).push(b); }
  for (const k of Object.keys(byAction)) {
    console.log('\n== Fallos de ' + k + ' (' + byAction[k].length + ') ==');
    byAction[k].slice(0, maxCards).forEach(b => {
      console.log('  [' + b.card.set + '] ' + b.card.name + ' :: ' + b.card.text.replace(/\n/g, ' / ').slice(0, 170) + (b.error ? '  ERROR: ' + b.error : ''));
    });
  }
}
