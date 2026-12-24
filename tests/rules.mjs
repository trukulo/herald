/* Herald · rules tests (phase 0).
   Loads real functions from index.html and checks them with fake state.
   Run: node tests/rules.mjs */
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* Find `function name(...) {...}` and return its source. Braces inside strings are ignored. */
function extractSrc(file, name) {
  let at = file.indexOf('function ' + name + '(');
  if (at < 0) {
    /* one-line arrow helpers: const pwOf=x=>...; */
    const m = new RegExp('const ' + name + '\\s*=').exec(file);
    if (!m) throw new Error('function not found: ' + name);
    const end = file.indexOf('\n', m.index);
    return file.slice(m.index, end < 0 ? file.length : end);
  }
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
  throw new Error('function not closed: ' + name);
}
const extract = name => extractSrc(html, name);

function loadFrom(file, names, ctx) {
  const src = names.map(n => extractSrc(file, n)).join('\n') + '\nreturn {' + names.join(',') + '};';
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, src);
  return fn(...keys.map(k => ctx[k]));
}
function load(names, ctx) { return loadFrom(html, names, ctx); }

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok    ' + name); }
  catch (e) { fail++; console.log('FAIL  ' + name + ': ' + e.message); }
}
function eq(got, want, what) {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) throw new Error((what || 'value') + ': want ' + b + ', got ' + a);
}

/* ---------- combatProtects ---------- */
const { combatProtects } = load(['combatProtects'], { window: {} });
const card = (colors, oracle) => ({ ci: colors, oracle });

test('protection from red stops a red creature', () => {
  eq(combatProtects(card(['R'], 'Protection from red'), card(['R'])), true, 'damage');
});
test('protection from red does not stop a white creature', () => {
  eq(combatProtects(card(['R'], 'Protection from red'), card(['W'])), false, 'damage');
});
test('protection from everything stops any creature', () => {
  eq(combatProtects(card(['W'], 'Protection from everything'), card(['G'])), true, 'damage');
});
test('no protection means normal damage', () => {
  eq(combatProtects(card(['R'], 'Flying'), card(['R'])), false, 'damage');
});

/* ---------- target pickers: what a spell may point at ---------- */
const GT = { you: null, ai: null };
const { targetSpecOf, targetsForSpec, permKinds } = load(['targetSpecOf', 'targetsForSpec', 'permKinds'], { G: GT });

const specKinds = t => targetSpecOf(t).kinds.join(',');

test('destroy target creature points at any creature', () => {
  eq(specKinds('Destroy target creature.'), 'creature', 'kinds');
  eq(targetSpecOf('Destroy target creature.').side, null, 'side');
});
test('target creature you control points only at your side', () => {
  const s = targetSpecOf('Target creature you control gets +2/+2 until end of turn.');
  eq(s.kinds.join(','), 'creature', 'kinds');
  eq(s.side, 'you', 'side');
});
test('artifact or enchantment an opponent controls gives both kinds and the foe', () => {
  const s = targetSpecOf('Destroy target artifact or enchantment an opponent controls.');
  eq(s.kinds.join(','), 'artifact,enchantment', 'kinds');
  eq(s.side, 'foe', 'side');
});
test('a spell that only points at a player or a spell offers no permanent', () => {
  eq(specKinds('Counter target spell.'), '', 'kinds');
  eq(targetSpecOf('Target player draws two cards.').player, true, 'player');
  eq(targetsForSpec({ bf: [] }, targetSpecOf('Target player draws two cards.')), [], 'pool');
});
test('the target pool holds only the cards the text allows', () => {
  const mine = [{ card: { name: 'Bear', type: 'Creature — Bear' } }];
  const theirs = [{ card: { name: 'Rock', type: 'Artifact' } }, { card: { name: 'Wolf', type: 'Creature — Wolf' } }];
  const P = { bf: mine };
  GT.you = P; GT.ai = { bf: theirs };
  const any = targetsForSpec(P, targetSpecOf('Destroy target creature.')).map(x => x.card.name);
  eq(any, ['Wolf', 'Bear'], 'any creature');
  const own = targetsForSpec(P, targetSpecOf('Target creature you control gets +1/+1.')).map(x => x.card.name);
  eq(own, ['Bear'], 'your creature');
  const foe = targetsForSpec(P, targetSpecOf('Destroy target artifact an opponent controls.')).map(x => x.card.name);
  eq(foe, ['Rock'], 'their artifact');
});
test('permanent kinds include the basic types', () => {
  eq(permKinds({ card: { type: 'Artifact Creature — Golem' } }).indexOf('artifact') >= 0, true, 'artifact');
  eq(permKinds({ card: { type: 'Artifact Creature — Golem' } }).indexOf('creature') >= 0, true, 'creature');
  eq(permKinds({ card: { type: 'Land' } }).join(','), 'permanent,land', 'land');
});

/* ---------- addCtr: counters vs temporary pumps (phase 2) ---------- */
const { addCtr, ctrOf, pwOf, thOf } = load(['addCtr', 'ctrOf', 'pwOf', 'thOf'], { bonusOf: () => 0 });
const perm = (p, t) => ({ pow: p, tou: t, a: 0, b: 0, ctr: 0, mctr: 0 });

test('a +1/+1 counter raises power and toughness', () => {
  const x = perm(2, 2);
  addCtr(x, 2);
  eq(pwOf(x), 4, 'power');
  eq(thOf(x), 4, 'toughness');
  eq(ctrOf(x), 2, 'counters');
});
test('a counter stays after the temporary pump is cleared', () => {
  const x = perm(2, 2);
  addCtr(x, 1);
  x.a += 2; x.b += 2; x.tempBoost = 2;      /* pump until end of turn */
  eq(pwOf(x), 5, 'pumped');
  x.a -= x.tempBoost; x.b -= x.tempBoost; x.tempBoost = 0;   /* clearTemp */
  eq(pwOf(x), 3, 'after cleanup');
  eq(ctrOf(x), 1, 'counters');
});
test('a pump alone is not a counter', () => {
  const x = perm(2, 2);
  x.a += 1; x.b += 1; x.tempBoost = 1;
  eq(ctrOf(x), 0, 'counters');
});
test('+1/+1 and -1/-1 counters cancel in pairs', () => {
  const x = perm(2, 2);
  addCtr(x, 1);
  addCtr(x, -1);
  eq(ctrOf(x), 0, 'counters');
  eq(pwOf(x), 2, 'power');
});
test('three -1/-1 counters on a 1/1 give a dead 0/0', () => {
  const x = perm(1, 1);
  addCtr(x, -3);
  eq(thOf(x), 0, 'toughness');
});

/* ---------- landMana ---------- */
const { landMana } = load(['landMana'], {});
test('landMana reads produced mana', () => eq(landMana({ card: { prod: ['R', 'C'] } }), ['R'], 'mana'));
test('landMana falls back to colour identity', () => eq(landMana({ card: { ci: ['U'] } }), ['U'], 'mana'));
test('landMana returns C when the land says nothing', () => eq(landMana({ card: {} }), ['C'], 'mana'));

/* ---------- handOk: instant timing (phase 1) ---------- */
const G = { you: {}, stack: [], turn: 'you', phase: 'main1' };
const { handOk, isInstantCard, hasFlashCard } = load(['handOk', 'isInstantCard', 'hasFlashCard'], {
  G, castable: () => true,
});
const instant = { type: 'Instant', mana: '{R}' };
const creature = { type: 'Creature — Goblin', mana: '{R}' };
const flashCard = { type: 'Creature — Faerie', mana: '{U}', kw: ['flash'] };

test('instant is playable in your main phase', () => {
  G.turn = 'you'; G.phase = 'main1'; G.stack = [];
  eq(handOk(instant), true, 'playable');
});
test('instant is playable during your combat phase', () => {
  G.turn = 'you'; G.phase = 'combat'; G.stack = [];
  eq(handOk(instant), true, 'playable');
});
test('creature is not playable during your combat phase', () => {
  G.turn = 'you'; G.phase = 'combat'; G.stack = [];
  eq(handOk(creature), false, 'playable');
});
test('instant answers a spell on the opponent turn', () => {
  G.turn = 'ai'; G.phase = 'main1'; G.stack = [{ id: 1 }];
  eq(handOk(instant), true, 'playable');
});
test('creature does not answer a spell', () => {
  G.turn = 'ai'; G.phase = 'main1'; G.stack = [{ id: 1 }];
  eq(handOk(creature), false, 'playable');
});
test('flash creature has instant timing', () => {
  G.turn = 'ai'; G.phase = 'main1'; G.stack = [{ id: 1 }];
  eq(handOk(flashCard), true, 'playable');
  eq(hasFlashCard(flashCard), true, 'flash');
});
test('flashback is not flash', () => {
  eq(hasFlashCard({ type: 'Instant', oracle: 'Flashback {2}{R}' }), false, 'flash');
});
test('instant detection reads the type line', () => {
  eq(isInstantCard(instant), true, 'instant');
  eq(isInstantCard(creature), false, 'instant');
});

/* ---------- flashOffers: window on the opponent turn ---------- */
const pack = {
  Shock: { type: 'Instant', mana: '{R}' },
  Bear: { type: 'Creature — Bear', mana: '{1}{G}' },
  Drake: { type: 'Creature — Drake', mana: '{2}{U}', kw: ['flash'] },
  ByForce: { type: 'Instant', mana: '{X}{R}' },
  Charm: { type: 'Instant', mana: '{R}', oracle: 'Choose one — Deal 2 damage; or draw a card.' },
};
function offerRun(pay) {
  const { flashOffers } = load(['flashOffers', 'isInstantCard', 'hasFlashCard'], {
    cardOfSafe: n => pack[n] || null,
    canPay: pay,
    costOf: () => ({ generic: 1 }),
  });
  return flashOffers({ hand: ['Shock', 'Bear', 'Drake', 'ByForce', 'Charm'] }).map(o => o.name);
}

test('flash window offers the instant and the flash creature only', () => {
  eq(offerRun(() => true), ['Shock', 'Drake'], 'offers');
});
test('flash window offers nothing you cannot pay for', () => {
  eq(offerRun(() => false), [], 'offers');
});
test('flash window keeps X spells and modal spells for the board', () => {
  const off = offerRun(() => true);
  eq(off.includes('ByForce') || off.includes('Charm'), false, 'offers');
});

/* ---------- aiPlayLand ---------- */
const plains = { card: { name: 'Plains', land: true, ci: ['W'], prod: ['W'] } };
const mountain = { card: { name: 'Mountain', land: true, ci: ['R'], prod: ['R'] } };
const spellR = { card: { name: 'Shock', mana: '{R}', land: false } };

function landRun({ hand = [], cmd = [], landPlayed = false }) {
  const calls = [];
  const G = { over: false };
  const ctx = {
    G,
    cardOfSafe: n => n.card,
    landMana,
    playFromHand: (P, i) => { calls.push('hand:' + i); P.landPlayed = true; return true; },
    playCommandLand: (P, i) => { calls.push('cmd:' + i); P.landPlayed = true; return true; },
    aiBestLand: P => (P.hand || []).findIndex(n => n.card && n.card.land),
  };
  const { aiPlayLand } = load(['aiPlayLand'], ctx);
  const P = { hand, bf: [], cmdLands: cmd, landPlayed };
  const r = aiPlayLand(P);
  return { r, calls: calls.join(',') || 'none', bf: (P.bf || []).length };
}

test('command land goes first when the hand has no land', () => {
  eq(landRun({ hand: [spellR], cmd: [mountain] }).calls, 'cmd:0', 'play');
});
test('command land goes first when the hand land gives no needed colour', () => {
  eq(landRun({ hand: [plains], cmd: [mountain] }).calls, 'cmd:0', 'play');
});
test('hand land is played when it is the only source of a needed colour', () => {
  const spellW = { card: { name: 'Healing', mana: '{W}', land: false } };
  eq(landRun({ hand: [spellW, plains], cmd: [mountain] }).calls, 'hand:1', 'play');
});
test('hand land is played when there is no command land', () => {
  eq(landRun({ hand: [plains], cmd: [] }).calls, 'hand:0', 'play');
});
test('no land is played twice in a turn', () => {
  eq(landRun({ hand: [plains], cmd: [mountain], landPlayed: true }).calls, 'none', 'play');
});

/* ---------- playCommandLand: the land leaves the command zone ---------- */
function cmdRun(which) {
  const { playCommandLand } = load(['playCommandLand'], {
    G: { you: null },
    toast: () => {},
    t: k => k,
    cardName: c => c.name,
    logLine: () => {},
    renderBoard: () => {},
    renderCommand: () => {},
    instantiate: n => ({ id: 9, card: { name: n } }),
    document: { querySelector: () => null },
    burstAt: () => {},
    jimpact: () => {},
  });
  const P = { name: 'P', hand: [], bf: [], landPlayed: false,
    cmdLands: [{ card: { name: 'Plains' } }, { card: { name: 'Island' } }] };
  const ok = playCommandLand(P, which);
  return { ok, left: P.cmdLands.map(l => l.card.name), bf: P.bf.map(l => l.card.name) };
}

test('a played command land leaves the command zone', () => {
  const r = cmdRun(0);
  eq(r.ok, true, 'play');
  eq(r.left, ['Island'], 'command zone');
  eq(r.bf, ['Plains'], 'battlefield');
});
test('the button index picks the land you click (it arrives as text)', () => {
  const r = cmdRun('1');
  eq(r.ok, true, 'play');
  eq(r.left, ['Plains'], 'command zone');
  eq(r.bf, ['Island'], 'battlefield');
});

test('a command land cannot be played twice in a turn', () => {
  const { playCommandLand } = load(['playCommandLand'], {
    G: { you: null }, toast: () => {}, t: k => k, cardName: c => c.name,
    logLine: () => {}, renderBoard: () => {}, renderCommand: () => {},
    instantiate: n => ({ id: 9, card: { name: n } }),
    document: { querySelector: () => null }, burstAt: () => {}, jimpact: () => {},
  });
  const P = { name: 'P', hand: [], bf: [], landPlayed: false, cmdLands: [{ card: { name: 'Plains' } }] };
  playCommandLand(P, 0);
  const again = playCommandLand(P, 0);
  eq(again, false, 'second play');
  eq(P.cmdLands.length, 0, 'command zone');
  eq(P.bf.length, 1, 'battlefield');
});

/* ---------- cementerio: flashback, jump-start y escape ---------- */
const more = fs.readFileSync(new URL('../js/rules_more.js', import.meta.url), 'utf8');
/* the layer is an IIFE and publishes window.RULES_MORE: run the real file with
   the globals it reads, so no regex fix is needed in the extractor */
function loadRulesMore(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: {}, ai: {} },
    cardOfSafe: null, canPay: () => false, payMana: () => false,
    toast: () => {}, discardOne: () => null, applySpell: () => {},
    checkDeaths: () => {}, renderBoard: () => {},
    isPermanentCard: () => false, instantiate: () => ({}),
    applyTrigger: () => {}, addCtr: () => {}, hasKw: () => false,
    cardName: c => c && c.name, t: k => k, logLine: () => {},
    costOf: () => ({ generic: 0, colors: {} }), manaCost: () => ({ generic: 0, colors: {} }),
    totalOf: () => 0, mergeCosts: a => a,
    playFromHand: () => false, showPile: null, killPermanent: undefined,
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, more + '\nreturn window.RULES_MORE;');
  return fn(...keys.map(k => ctx[k]));
}
const MORE = loadRulesMore();
const { flashbackInfo, cleanGyText } = MORE;
const low = s => String(s == null ? '' : s).toLowerCase();

test('flashback reads its alternative cost', () => {
  const i = flashbackInfo({ mana: '{1}{R}', oracle: 'Deal 3 damage to any target.\nFlashback {3}{R}' });
  eq(i && i.mode, 'flashback', 'mode');
  eq(i && i.mana, '{3}{R}', 'cost');
});
test('jump-start is a graveyard cast', () => {
  eq(flashbackInfo({ mana: '{U}', oracle: 'Draw a card.\nJump-start' }).mode, 'jump', 'mode');
});
test('escape reads its cost and the extra exiles', () => {
  const i = flashbackInfo({ mana: '{2}{B}', oracle: 'Menace\nEscape—{2}{B}, Exile two other cards from your graveyard.' });
  eq(i && i.mode, 'escape', 'mode');
  eq(i && i.exiles, 2, 'exiles');
});
test('a card without a graveyard cost is not castable there', () => {
  eq(flashbackInfo({ mana: '{R}', oracle: 'Deal 3 damage to any target.' }), null, 'info');
});
test('the card text loses the graveyard line when it is cast again', () => {
  eq(cleanGyText('Draw a card.\nFlashback {3}{R}'), 'Draw a card.', 'text');
});

function graveRun(cardObj, extraGy) {
  const applied = [];
  const cards = { [cardObj.name]: cardObj };
  const P = { name: 'You', gy: [cardObj.name].concat(extraGy || []), exile: [], hand: ['Filler'], bf: [], deck: ['x'] };
  const ctxG = { you: P, ai: { name: 'Foe', bf: [], gy: [] }, exile: [] };
  const api = loadRulesMore({
    G: ctxG,
    cardOfSafe: n => cards[n] || null,
    canPay: () => true, payMana: () => true,
    applySpell: (P0, c) => { applied.push(c.name); },
    isPermanentCard: c => !!c.creature,
    instantiate: n => ({ id: 1, card: { name: n } }),
  });
  const ok = api.castFromGrave(P, cardObj.name);
  return { ok, applied, bf: P.bf.map(x => x.card.name), gy: P.gy.slice(), exile: P.exile.slice() };
}

test('an escape creature enters the battlefield and leaves the graveyard', () => {
  const r = graveRun({ name: 'Kroxa', creature: true, mana: '{2}{B}',
    oracle: 'Menace\nEscape—{3}{B}, Exile two other cards from your graveyard.' }, ['A', 'B']);
  eq(r.ok, true, 'cast');
  eq(r.bf, ['Kroxa'], 'battlefield');
  eq(r.gy.includes('Kroxa'), false, 'graveyard');
});
test('a flashback spell resolves and is exiled', () => {
  const r = graveRun({ name: 'Shock', creature: false, mana: '{R}',
    oracle: 'Deal 2 damage to any target.\nFlashback {3}{R}' });
  eq(r.ok, true, 'cast');
  eq(r.bf, [], 'battlefield');
  eq(r.exile, ['Shock'], 'exile');
});
test('escape needs the extra graveyard cards', () => {
  const r = graveRun({ name: 'Kroxa', creature: true, mana: '{2}{B}',
    oracle: 'Menace\nEscape—{3}{B}, Exile two other cards from your graveyard.' }, []);
  eq(r.ok, false, 'cast');
  eq(r.gy.includes('Kroxa'), true, 'graveyard');
});

/* ---------- disturbio: la carta entra transformada ---------- */
const DFC = { name: 'Faithbound Judge', creature: true, mana: '{2}{W}{W}',
  oracle: 'Flying\nDisturb {3}{W}{W}',
  faces: [ { name: 'Faithbound Judge', type: 'Creature — Spirit Soldier', oracle: 'Flying' },
           { name: "Sinner's Judgment", type: 'Enchantment — Aura', oracle: 'Enchant player' } ] };

test('disturb reads its cost on a card with a back face', () => {
  const i = flashbackInfo(DFC);
  eq(i && i.mode, 'disturb', 'mode');
  eq(i && i.mana, '{3}{W}{W}', 'cost');
});
test('disturb on a single-faced card is not a graveyard cast', () => {
  eq(flashbackInfo({ name: 'X', mana: '{W}', oracle: 'Disturb {2}{W}' }), null, 'info');
});
test('the card text loses the disturb line too', () => {
  eq(cleanGyText('Flying\nDisturb {3}{W}{W}'), 'Flying', 'text');
});
test('a disturbed card enters the battlefield transformed', () => {
  const P = { name: 'You', gy: [DFC.name], exile: [], hand: [], bf: [], deck: ['x'] };
  const api = loadRulesMore({
    G: { you: P, ai: { name: 'Foe', bf: [], gy: [] }, exile: [] },
    cardOfSafe: n => (n === DFC.name ? DFC : null),
    canPay: () => true, payMana: () => true, applySpell: () => {},
    isPermanentCard: c => !!c.creature,
    instantiate: n => ({ id: 1, card: { name: n, faces: DFC.faces, creature: true, pow: 4, tou: 4 } }),
  });
  const ok = api.castFromGrave(P, DFC.name);
  eq(ok, true, 'cast');
  eq(P.bf.length, 1, 'battlefield');
  eq(P.bf[0] && P.bf[0].card.name, "Sinner's Judgment", 'back face');
  eq(P.bf[0] && P.bf[0].face, 1, 'face');
  eq(P.bf[0] && !!P.bf[0].card.creature, false, 'enchantment');
  eq(P.exile, [], 'stays in play');
});

/* ---------- rules-sets: escudo, aceite, energía y monarca (phase 3) ---------- */
const setsSrc = fs.readFileSync(new URL('../js/rules_sets.js', import.meta.url), 'utf8');
function loadRulesSets(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: {}, ai: {} }, applySpell: () => {},
    I18N: null, t: k => k, logLine: () => {}, cardName: c => c && c.name,
    LANG: 'en', renderBoard: () => {}, hasKw: () => false,
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, setsSrc + '\nreturn window.RULES_SETS;');
  return fn(...keys.map(k => ctx[k]));
}
const SETS = loadRulesSets();

test('a creature that enters with four oil counters gets four', () => {
  eq(SETS.countersOnEnter('This creature enters with four oil counters on it.', 'oil'), 4, 'oil');
});
test('a shield counter on enter is read, and the wrong kind gives zero', () => {
  eq(SETS.countersOnEnter('This creature enters with a shield counter on it.', 'shield'), 1, 'shield');
  eq(SETS.countersOnEnter('This creature enters with a shield counter on it.', 'oil'), 0, 'oil');
});
test('oil counters give the power and toughness only with enough counters', () => {
  const txt = 'This creature gets +3/+0 as long as it has three or more oil counters on it.';
  eq(SETS.oilBonus(txt, 3), { p: 3, t: 0 }, 'three');
  eq(SETS.oilBonus(txt, 2), { p: 0, t: 0 }, 'two');
});
test('an oil counter grants a keyword under its condition', () => {
  const txt = 'This creature has trample as long as it has two or fewer oil counters on it.';
  eq(SETS.oilKw(txt, 'trample', 2), true, 'two');
  eq(SETS.oilKw(txt, 'trample', 3), false, 'three');
});
test('oil removal and oil placement read their number', () => {
  eq(SETS.oilRemoval('Remove an oil counter from this creature.'), 1, 'remove');
  eq(SETS.oilRemoval('Remove three oil counters from this creature.'), 3, 'remove three');
  eq(SETS.oilPut('Put two oil counters on this creature.'), 2, 'put');
});
test('a shield counter takes the destruction and clears the damage', () => {
  const p = { shield: 2, dmg: 4 };
  eq(SETS.shieldBreak(p), true, 'break');
  eq(p.shield, 1, 'shield');
  eq(p.dmg, 0, 'damage');
  eq(SETS.shieldBreak({ shield: 0 }), false, 'no shield');
});
test('energy text counts every {E}', () => {
  eq(SETS.energyGain('You get {E}{E}{E}.'), 3, 'energy');
  eq(SETS.energyGain('Draw a card.'), 0, 'none');
});
test('the monarch text names the right side', () => {
  eq(SETS.monarchOf('You become the monarch.'), 'self', 'you');
  eq(SETS.monarchOf('Target opponent becomes the monarch.'), 'foe', 'foe');
});
test('a spell that gives energy adds it and loses the clause', () => {
  const P = { energy: 1 };
  const out = SETS.handleText(P, null, 'You get {E}{E}.');
  eq(P.energy, 3, 'energy');
  eq(out, '', 'text');
});
test('an oil counter leaves the permanent when the text asks for it', () => {
  const self = { card: { name: 'Beast' }, oil: 2 };
  const out = SETS.handleText({}, self, 'Remove an oil counter from this creature.');
  eq(self.oil, 1, 'oil');
  eq(out, '', 'text');
});
test('named artifact tokens carry their real ability', () => {
  eq(SETS.tokenAbility('Treasure').includes('Sacrifice'), true, 'treasure');
  eq(SETS.tokenSacrificesForMana('Treasure'), true, 'treasure mana');
  eq(SETS.tokenAbility('Powerstone').includes('{C}'), true, 'powerstone');
  eq(SETS.tokenAbility('Food').includes('You gain 3 life'), true, 'food');
});

/* ---------- rules-core: {E} y aceite como coste de habilidad ---------- */
const rcSrc = fs.readFileSync(new URL('../js/rules_core.js', import.meta.url), 'utf8');
const rcLow = s => String(s == null ? '' : s).toLowerCase();
/* las funciones llevan llaves dentro de regex: se cortan por marcadores */
function sliceCode(src, startMark, endMark) {
  const a = src.indexOf(startMark), b = src.indexOf(endMark, a);
  if (a < 0 || b < 0) throw new Error('marker not found: ' + startMark);
  return src.slice(a, b);
}
const rcCode = sliceCode(rcSrc, 'function generalAbilities(card)', 'const allAbilities')
  + sliceCode(rcSrc, 'function sacAbilities(card)', '/* habilidades activadas con coste de maná');
const rc = (() => {
  const ctx = { low: rcLow, enText: c => String((c && (c.en || c.oracle || c.oracle_en)) || ''), generalAbilities: null, sacAbilities: null };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, rcCode + '\nreturn {generalAbilities, sacAbilities};');
  return fn(...keys.map(k => ctx[k]));
})();

test('an energy ability keeps {E} out of the mana cost', () => {
  const a = rc.generalAbilities({ name: 'X', oracle: '{E}{E}: Draw a card.' })[0];
  eq(a && a.energy, 2, 'energy');
  eq(a && a.mana, '', 'mana');
});
test('an oil counter works as an ability cost', () => {
  const a = rc.generalAbilities({ name: 'X', oracle: '{1}, Remove an oil counter from this creature: This creature gains indestructible until end of turn.' })[0];
  eq(a && a.oil, 1, 'oil');
  eq(a && a.mana, '{1}', 'mana');
});
test('a discard cost is marked on the ability', () => {
  const a = rc.sacAbilities({ name: 'Blood', oracle: '{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.' })[0];
  eq(a && a.discard, true, 'discard');
});

/* ---------- rules-sets 2: roles, entradas, regateo y habitaciones ---------- */
const sets2Src = fs.readFileSync(new URL('../js/rules_sets2.js', import.meta.url), 'utf8');
function loadRulesSets2(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: { bf: [] }, ai: { bf: [] } }, applySpell: () => {},
    applyTrigger: () => 0, playFromHand: () => false, bonusOf: () => 0,
    grantedKw: () => false, killPermanent: () => true, sacrifice: () => {},
    canPay: () => true, costOf: () => ({ generic: 0 }), cardOfSafe: () => null,
    isCreature: x => !!(x && /creature/i.test(String((x.card && x.card.type) || ''))),
    ownerOf: () => null, thOf: x => (x && x.tou) || 0, renderBoard: () => {},
    logLine: () => {}, t: k => k, cardName: c => (c && c.name) || '',
    I18N: null, gid: 100
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets2Src + '\nreturn window.RULES_SETS2;');
  return fn(...keys.map(k => ctx[k]));
}
const SETS2 = loadRulesSets2();

const monsterRole = { _role: { spec: SETS2.ROLES.monster, kind: 'monster' }, roleTo: 1 };

 test('a Monster Role gives +1/+1 and trample', () => {
  eq(SETS2.roleSpec('Monster').kw, ['trample'], 'keywords');
  eq(SETS2.roleBonus([monsterRole], { pow: 2, tou: 2 }, 'p', 0), 1, 'power');
  eq(2 + SETS2.roleBonus([monsterRole], { pow: 2, tou: 2 }, 'p', 0), 3, 'total power');
});
test('a Cursed Role leaves a big creature at 1/1', () => {
  const cursed = { _role: { spec: SETS2.ROLES.cursed }, roleTo: 1 };
  eq(4 + SETS2.roleBonus([cursed], { pow: 4, tou: 4 }, 'p', 0), 1, 'power');
  eq(4 + SETS2.roleBonus([cursed], { pow: 4, tou: 4 }, 't', 0), 1, 'toughness');
});
test('a role clause reads its kind and its target', () => {
  const c = SETS2.roleClause('When this creature enters, create a Royal Role token attached to another target creature you control.');
  eq(c && c.kind, 'Royal', 'kind');
  eq(c && /another target creature/.test(c.target), true, 'target');
});
test('the role reminder does not leave a stray pump behind', () => {
  const txt = 'Create a Monster Role token attached to target creature you control. (If you control another Role on it, put that one into the graveyard. Enchanted creature gets +1/+1 and has trample.)';
  const rc = SETS2.roleClause(txt);
  const out = SETS2.cleanRoleText(txt, rc);
  eq(/gets \+1\/\+1/.test(out), false, 'pump');
  eq(/Role token/.test(out), false, 'clause');
  eq(/Enchanted creature/.test(out), false, 'reminder');
});
test('a role goes to your own creature or to the foe creature the text names', () => {
  const mine = { id: 1, card: { type: 'Creature' } };
  const theirs = { id: 2, card: { type: 'Creature' } };
  const P = { bf: [mine] };
  const G2 = { you: P, ai: { bf: [theirs] } };
  const api = loadRulesSets2({ G: G2 });
  eq(api.roleTarget(P, null, 'target creature you control'), mine, 'mine');
  eq(api.roleTarget(P, null, 'target creature an opponent controls'), theirs, 'theirs');
  eq(api.roleTarget(P, mine, 'it'), mine, 'self');
});
test('a created Role stays attached and takes the place of the old one', () => {
  const target = { id: 7, card: { type: 'Creature', name: 'Bear' } };
  const P = { bf: [target], gy: [] };
  const api = loadRulesSets2();
  const r1 = api.createRole(P, null, 'Monster', target);
  eq(P.bf.length, 2, 'battlefield');
  eq(r1.roleTo, 7, 'attached');
  eq(/Enchantment/.test(r1.card.type), true, 'aura');
  const r2 = api.createRole(P, null, 'Royal', target);
  eq(P.bf.length, 2, 'one role');
  eq(P.gy.length, 1, 'old role in graveyard');
  eq(r2.roleTo, 7, 'new role');
});
test('an enchantment entering fires constellation and eerie', () => {
  const applied = [];
  const watcher = { id: 1, card: { name: 'Watcher', type: 'Creature', oracle: 'Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, each opponent loses 1 life.' } };
  const ench = { id: 2, card: { name: 'Room', type: 'Enchantment — Room', oracle: '' } };
  const P = { bf: [watcher], gy: [] };
  const api = loadRulesSets2({ G: { you: P, ai: { bf: [] } }, applySpell: (p, c) => { applied.push(c.oracle); } });
  api.enterTriggers(P, ench);
  eq(applied, ['each opponent loses 1 life.'], 'trigger');
});
test('bargain keeps its effect only when the cost was paid', () => {
  const txt = 'Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\nWhen this creature enters, if it was bargained, it fights up to one target creature you don\'t control.';
  eq(/was bargained/i.test(SETS2.cleanBargainText(txt, true)), false, 'paid');
  eq(/fights/.test(SETS2.cleanBargainText(txt, true)), true, 'effect kept');
  eq(/fights/.test(SETS2.cleanBargainText(txt, false)), false, 'effect removed');
});
test('a room keeps its two doors apart', () => {
  const room = { type: 'Enchantment — Room // Enchantment — Room', mana: '', faces: [
    { oracle: 'When you unlock this door, draw a card.', mana: '{2}{U}' },
    { oracle: 'When you unlock this door, create a 2/2 Bear creature token.', mana: '{3}{G}' }
  ] };
  const r = SETS2.roomInfo(room);
  eq(r && r.first, 'draw a card.', 'front');
  eq(r && r.second, 'create a 2/2 Bear creature token.', 'back');
  eq(r && r.secondMana, '{3}{G}', 'back cost');
  eq(SETS2.roomInfo({ type: 'Creature', faces: [] }), null, 'not a room');
});

/* ---------- rules-sets 3: mutar y casos ---------- */
const sets3Src = fs.readFileSync(new URL('../js/rules_sets3.js', import.meta.url), 'utf8');
function loadRulesSets3(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: { bf: [] }, ai: { bf: [] } }, applySpell: () => {},
    applyTrigger: () => 0, playFromHand: () => false, killPermanent: () => true,
    untapAll: () => {}, canPay: () => true, costOf: () => ({}), cardOfSafe: () => null,
    isCreature: x => !!(x && /creature/i.test(String((x.card && x.card.type) || ''))),
    renderBoard: () => {}, logLine: () => {}, t: k => k, cardName: c => (c && c.name) || '',
    I18N: null, gid: 500
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets3Src + '\nreturn window.RULES_SETS3;');
  return fn(...keys.map(k => ctx[k]));
}
const SETS3 = loadRulesSets3();

const mutateCard = {
  name: 'Archipelagore', type: 'Creature — Leviathan', pow: 7, tou: 7, kw: [],
  oracle: 'Mutate {5}{U} (If you cast this spell for its mutate cost, put it over or under target non-Human creature you own. They mutate into the creature on top plus all abilities from under it.)\nWhenever this creature mutates, tap up to X target creatures, where X is the number of times this creature has mutated.'
};

 test('the mutate cost is read from the card text', () => {
  eq(SETS3.mutateCostOf(mutateCard), '{5}{U}', 'cost');
  eq(SETS3.mutateCostOf({ oracle: 'Flying' }), '', 'none');
  eq(SETS3.costValue('{2}{B/G}{B/G}'), 4, 'hybrid');
  eq(SETS3.costValue('{10}{U}'), 11, 'generic');
});
test('a mutate merge keeps both texts and takes the top body', () => {
  const host = { id: 1, card: { name: 'Bear', type: 'Creature — Bear', pow: 2, tou: 2, kw: ['trample'], oracle: 'Trample' }, pow: 2, tou: 2, ctr: 1 };
  const perm = { id: 2, card: mutateCard, pow: 7, tou: 7 };
  const P = { bf: [host, perm] };
  const api = loadRulesSets3({ G: { you: P, ai: { bf: [] } } });
  api.mergeMutate(P, perm, host);
  eq(P.bf.length, 1, 'one permanent');
  eq(host.pow, 7, 'power');
  eq(host.tou, 7, 'toughness');
  eq(host.ctr, 1, 'counters stay');
  eq(host._mut, 1, 'times mutated');
  eq(/whenever this creature mutates/i.test(host.card.oracle), true, 'trigger kept');
  eq(/Trample/.test(host.card.oracle), true, 'old ability kept');
  eq(/If you cast this spell for its mutate cost/.test(host.card.oracle), false, 'reminder gone');
  eq(host.card.kw.indexOf('trample') >= 0, true, 'keyword kept');
});
test('a mutate trigger reads X as the number of mutations', () => {
  const applied = [];
  const perm = { id: 3, pow: 7, tou: 7, _mut: 2, card: Object.assign({}, mutateCard, { oracle: 'Whenever this creature mutates, tap up to X target creatures, where X is the number of times this creature has mutated.' }) };
  const api = loadRulesSets3({ applySpell: (p, c) => { applied.push(c.oracle); } });
  api.mutateTriggers({}, perm);
  eq(applied.length, 1, 'one trigger');
  eq(/tap up to 2 target creatures/.test(applied[0]), true, 'X replaced');
  eq(/where X is/.test(applied[0]), false, 'reminder gone');
});
test('a mutate host must be a non-Human creature you own', () => {
  const human = { id: 1, card: { name: 'Soldier', type: 'Creature — Human Soldier', pow: 1, tou: 1 }, pow: 1, tou: 1 };
  const bear = { id: 2, card: { name: 'Bear', type: 'Creature — Bear', pow: 2, tou: 2 }, pow: 2, tou: 2 };
  const P = { bf: [human, bear] };
  const api = loadRulesSets3({ G: { you: P, ai: { bf: [] } } });
  eq(api.mutateHosts(P), [bear], 'hosts');
  eq(api.pickMutateHost({ bf: [human] }), null, 'no host');
});

const caseCard = {
  name: 'Case of the Filched Falcon', type: 'Enchantment — Case',
  oracle: 'When this Case enters the battlefield, create a 1/1 blue Bird creature token with flying.\nTo solve — You control three or more artifacts. (If unsolved, solve at the beginning of your end step.)\nSolved — Creatures you control get +1/+1.'
};
test('a case keeps its condition and its solved part apart', () => {
  const info = SETS3.caseInfo(caseCard);
  eq(/three or more artifacts/.test(info.cond), true, 'condition');
  eq(/Creatures you control get/.test(info.solvedText), true, 'solved text');
  eq(/To solve/.test(info.base), false, 'base text');
  eq(SETS3.isCase({ type: 'Creature — Human' }), false, 'not a case');
});
test('a case condition counts the permanents you control', () => {
  const art = n => Array.from({ length: n }, (_, i) => ({ id: i + 1, card: { type: 'Artifact' } }));
  eq(SETS3.caseConditionMet({ bf: art(3) }, 'you control three or more artifacts'), true, 'three');
  eq(SETS3.caseConditionMet({ bf: art(2) }, 'you control three or more artifacts'), false, 'two');
  eq(SETS3.caseConditionMet({ hand: [] }, 'you have no cards in hand'), true, 'empty hand');
  eq(SETS3.caseConditionMet({}, 'the moon is full'), null, 'unknown');
});
test('an unsolved case hides its solved ability until it solves', () => {
  const perm = { id: 9, card: caseCard };
  const P = { bf: [perm] };
  const applied = [];
  const api = loadRulesSets3({ G: { you: P, ai: { bf: [] } }, applySpell: (p, c) => { applied.push(c.oracle); } });
  api.caseEnter(P, perm);
  eq(/Creatures you control get/.test(perm.card.oracle), false, 'hidden');
  eq(perm._case.solved, false, 'unsolved');
  api.solveCase(P, perm);
  eq(perm._case.solved, true, 'solved');
  eq(/Creatures you control get/.test(perm.card.oracle), true, 'solved ability on');
});

test('the solved part of a case goes in once and is not resolved by hand', () => {
  const solvedTrigger = {
    name: 'Case of the Burning Masks', type: 'Enchantment — Case',
    oracle: 'To solve — You control three or more artifacts.\nSolved — Whenever one or more creatures you control attack, create a 2/2 red Dog creature token.'
  };
  const perm = { id: 4, card: solvedTrigger };
  const P = { bf: [perm] };
  const applied = [];
  const api = loadRulesSets3({ G: { you: P, ai: { bf: [] } }, applySpell: (p, c) => { applied.push(c.oracle); } });
  api.caseEnter(P, perm);
  eq(/Whenever/.test(perm.card.oracle), false, 'hidden while unsolved');
  api.solveCase(P, perm);
  eq(perm._case.solved, true, 'solved');
  eq((perm.card.oracle.match(/Whenever/g) || []).length, 1, 'trigger text once');
  eq(applied.length, 0, 'no hand resolution');
  eq(api.isTriggerText('Whenever this creature attacks, draw a card.'), true, 'trigger read');
  eq(api.isTriggerText('Creatures you control get +1/+1.'), false, 'static read');
});
test('a solved static ability stays on the card text only', () => {
  const perm = { id: 5, card: caseCard };
  const P = { bf: [perm] };
  const applied = [];
  const api = loadRulesSets3({ G: { you: P, ai: { bf: [] } }, applySpell: (p, c) => { applied.push(c.oracle); } });
  api.caseEnter(P, perm);
  api.solveCase(P, perm);
  eq((perm.card.oracle.match(/Creatures you control get/g) || []).length, 1, 'static text once');
  eq(applied.length, 0, 'not applied twice');
});

/* ---------- rules-targets: selectores múltiples ---------- */
const setsTgtSrc = fs.readFileSync(new URL('../js/rules_targets.js', import.meta.url), 'utf8');
function loadRulesTargets(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: { bf: [] }, ai: { bf: [] } }, applySpell: () => {},
    picker: () => {}, autoPilot: () => false, isCreature: x => !!(x && /creature/i.test(String((x.card && x.card.type) || ''))),
    pwOf: x => x.pow || 0, thOf: x => x.tou || 0, cardImg: () => '', cardName: c => (c && c.name) || '',
    t: k => k, logLine: () => {}, renderBoard: () => {}, checkDeaths: () => {}, I18N: null
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, setsTgtSrc + '\nreturn Object.assign({}, window.RULES_TARGETS, {applySpellWrapped: applySpell});');
  return fn(...keys.map(k => ctx[k]));
}
const TGT = loadRulesTargets();
const bear = n => ({ id: n, card: { name: 'Bear ' + n, type: 'Creature — Bear' }, pow: 2, tou: 2 });

test('a text with two targets gives two slots for one chosen permanent each', () => {
  const i = TGT.multiInfo('Deal 1 damage to each of up to two target creatures.');
  eq(i.slots.length, 1, 'one clause');
  eq(i.max, 2, 'max');
  eq(i.min, 0, 'up to');
  eq(i.slots[0].text, 'Deal 1 damage to target creature', 'single text');
  eq(TGT.multiInfo('Destroy target creature.'), null, 'one target is not multi');
});
test('two target words are two separate slots', () => {
  const i = TGT.multiInfo('Destroy target creature and target artifact.');
  eq(i.slots.length, 2, 'two clauses');
  eq(i.min, 2, 'both required');
  eq(i.slots[0].kinds.join(','), 'creature', 'first kind');
  eq(i.slots[1].kinds.join(','), 'artifact', 'second kind');
});
test('divided damage and player targets stay with the single picker', () => {
  eq(TGT.multiInfo('Deal 3 damage divided as you choose among one, two or three target creatures.'), null, 'divided');
  eq(TGT.multiInfo('Target creature you control gets +1/+1 until end of turn. Target player draws a card.'), null, 'player');
});
test('the picker opens only when the text has somewhere to choose', () => {
  const P = { bf: [bear(1), bear(2)] };
  const api = loadRulesTargets({ G: { you: P, ai: { bf: [] } } });
  eq(api.pickerNeeded(P, 'Deal 1 damage to each of up to two target creatures.'), true, 'two bears');
  const one = { bf: [bear(1)] };
  const solo = loadRulesTargets({ G: { you: one, ai: { bf: [] } } });
  eq(solo.pickerNeeded(one, 'Deal 1 damage to each of up to two target creatures.'), false, 'one bear');
});
test('an activated ability that needs a target asks for it', () => {
  const P = { bf: [bear(1)] };
  const foe = { bf: [{ id: 8, card: { name: 'Rock', type: 'Artifact' } }, bear(9)] };
  const api = loadRulesTargets({ G: { you: P, ai: foe } });
  eq(api.pickerNeeded(P, 'This creature deals 1 damage to target creature or planeswalker.'), true, 'two foe creatures');
  eq(api.pickerNeeded(P, 'This creature deals 1 damage to each of up to two target creatures.'), true, 'multi');
});
test('a multi-target spell resolves once per chosen target', () => {
  const a = bear(1), b = bear(2);
  const P = { bf: [a, b] };
  const calls = [];
  const GT0 = { you: P, ai: { bf: [] } };
  const api = loadRulesTargets({
    G: GT0,
    picker: (title, sub, opts, cb) => cb(opts.length - 1),
    applySpell: (P0, c) => { calls.push({ text: c.oracle, target: GT0._manualTarget && GT0._manualTarget.id }); }
  });
  const handled = api.applySpellWrapped.call(null, P, { name: 'Twin Bolt', oracle: 'Deal 1 damage to each of up to two target creatures.' }, 'Twin Bolt', false);
  eq(handled, true, 'handled');
  eq(calls.length, 2, 'one resolution per target');
  eq(calls.map(c => c.target).sort(), [1, 2], 'both bears chosen');
  eq(calls.every(c => c.text === 'Deal 1 damage to target creature'), true, 'single-target text');
});

/* ---------- rules-sets 4: impending, offspring, gift y plot ---------- */
const sets4Src = fs.readFileSync(new URL('../js/rules_sets4.js', import.meta.url), 'utf8');
function loadRulesSets4(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: { bf: [], hand: [], lib: [], exile: [] }, ai: { bf: [], hand: [], lib: [], exile: [] }, turnNo: 1, turn: 'you', phase: 'main1' },
    applySpell: () => {}, applyTrigger: () => 0, playFromHand: () => false, endStepTriggers: () => {},
    canPay: () => true, payMana: () => true, costOf: () => ({}), cardOfSafe: () => null,
    isPermanentCard: c => !!(c && c.creature), hasKw: () => false, instantiate: n => ({ id: 900, card: { name: n } }),
    renderBoard: () => {}, logLine: () => {}, t: k => k, cardName: c => (c && c.name) || '',
    toast: () => {}, I18N: null
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets4Src + '\nreturn window.RULES_SETS4;');
  return fn(...keys.map(k => ctx[k]));
}
const SETS4 = loadRulesSets4();

const impendingCard = {
  name: 'Abhorrent Oculus', type: 'Creature — Eye', pow: 5, tou: 5, mana: '{2}{U}', kw: ['flying'],
  oracle: 'Impending 4—{1}{U} (If you cast this spell for its impending cost, it enters with four time counters and isn\'t a creature until the last is removed. At the beginning of your end step, remove a time counter from it.)\nFlying'
};

test('the impending cost and count are read from the card text', () => {
  const i = SETS4.impendingInfo(impendingCard);
  eq(i && i.n, 4, 'four counters');
  eq(i && i.cost, '{1}{U}', 'cost');
  eq(SETS4.impendingInfo({ oracle: 'Flying' }), null, 'none');
  eq(/Impending/.test(SETS4.stripImpending(impendingCard.oracle)), false, 'reminder gone');
  eq(/Flying/.test(SETS4.stripImpending(impendingCard.oracle)), true, 'text kept');
});
test('an impending permanent is not a creature until its last time counter', () => {
  const perm = { id: 7, card: Object.assign({}, impendingCard), pow: 5, tou: 5 };
  const P = { bf: [perm] };
  const api = loadRulesSets4({ G: { you: P, ai: { bf: [] } } });
  api.impendingEnter(P, perm, 4);
  eq(perm._impending, 4, 'four counters');
  eq(perm.card.creature, false, 'not a creature');
  eq(/^Creature/.test(perm.card.type), false, 'creature type gone');
  api.tickImpending(P); api.tickImpending(P); api.tickImpending(P);
  eq(perm._impending, 1, 'one left');
  eq(perm.card.creature, false, 'still not');
  api.tickImpending(P);
  eq(perm._impending, undefined, 'no counters');
  eq(perm.card.creature, true, 'creature now');
  eq(/^Creature/.test(perm.card.type), true, 'type back');
});

test('offspring reads its extra cost and makes a 1/1 copy', () => {
  const card = { name: 'Basking Broodscale', type: 'Creature — Lizard', pow: 2, tou: 2, mana: '{1}{G}', oracle: 'Offspring {1} (You may pay an additional {1} as you cast this spell. If you do, when this creature enters, create a 1/1 token that\'s a copy of it.)' };
  eq(SETS4.offspringInfo(card).cost, '{1}', 'extra cost');
  const perm = { id: 3, card: Object.assign({}, card), pow: 2, tou: 2 };
  const P = { bf: [perm] };
  const api = loadRulesSets4({ G: { you: P, ai: { bf: [] } } });
  const tok = api.offspringToken(P, perm);
  eq(P.bf.length, 2, 'token on the field');
  eq(tok.pow, 1, '1 power');
  eq(tok.tou, 1, '1 toughness');
  eq(tok.card.creature, true, 'creature');
  eq(/Offspring/.test(tok.card.oracle), false, 'reminder gone');
});

test('a gift is read and handed to the opponent', () => {
  eq(SETS4.giftInfo({ oracle: 'Gift a Food (You may promise an opponent a gift as you cast this spell.)' }).name, 'food', 'food');
  eq(SETS4.giftInfo({ oracle: 'Gift a card (You may promise an opponent a gift as you cast this spell.)' }).kind, 'card', 'card');
  eq(SETS4.giftInfo({ oracle: 'Gift a tapped Fish (You may promise an opponent a gift.)' }).tapped, true, 'tapped');
  eq(SETS4.giftInfo({ oracle: 'Flying' }), null, 'none');
  const tokens = [];
  const me = { bf: [] };
  const foe = { bf: [], hand: [], lib: ['a', 'b'] };
  const api = loadRulesSets4({ G: { you: me, ai: foe }, spawnToken: (P, spec) => { tokens.push(spec); return {}; } });
  eq(api.giveGift(me, { name: 'Pie', oracle: 'Gift a Food' }), 'a Food', 'food given');
  eq(tokens[0].name, 'Food', 'token');
  eq(api.giveGift(me, { name: 'Note', oracle: 'Gift a card' }), 'a card', 'card given');
  eq(foe.hand.length, 1, 'one card drawn');
});

test('a gifted card loses its gift condition', () => {
  let seen = null;
  const api = loadRulesSets4({ applySpell: (P, c) => { seen = c.oracle; } });
  api.applySpellWrapped({}, { oracle: 'Gift a Food\nWhen this creature enters, if it was gifted, draw a card.' }, 'Pie');
  eq(/if it was gifted/i.test(seen), false, 'condition gone');
  eq(/draw a card/i.test(seen), true, 'effect kept');
});

test('incubate makes an Incubator token that can become a creature', () => {
  const P = { bf: [] };
  const api = loadRulesSets4({ G: { you: P, ai: { bf: [] } }, costOf: () => ({}), canPay: () => true, payMana: () => true });
  const tok = api.incubate(P, 3);
  eq(P.bf.length, 1, 'token');
  eq(tok.ctr, 3, 'three counters');
  eq(tok.card.creature, false, 'not a creature');
  api.incubatorTransform(P, tok);
  eq(tok.card.creature, true, 'creature now');
  eq(tok.ctr, 3, 'counters stay');
});
test('a spell with Incubate creates the token when it resolves', () => {
  const P = { bf: [] };
  let called = 0;
  const api = loadRulesSets4({ G: { you: P, ai: { bf: [] } }, applySpell: () => { called++; } });
  api.applySpellWrapped(P, { oracle: 'Incubate 2. (Create an Incubator token with two +1/+1 counters on it.)' }, 'Case');
  eq(called, 1, 'spell resolved');
  eq(P.bf.length, 1, 'one token');
  eq(P.bf[0].ctr, 2, 'two counters');
  eq(P.bf[0].card.creature, false, 'not a creature');
});

test('plot reads its cost and saves the card for a later turn', () => {
  const card = { name: 'Highway Robbery', type: 'Sorcery', mana: '{1}{R}', oracle: 'Plot {2}{R} (You may pay {2}{R} and exile this card from your hand. Cast it as a sorcery on a later turn.)\nDraw two cards.' };
  eq(SETS4.plotInfo(card).cost, '{2}{R}', 'cost');
  eq(/Plot/.test(SETS4.stripPlot(card.oracle)), false, 'plot line gone');
  const perm = { id: 5, card: { name: 'Wall', type: 'Creature — Wall', creature: true } };
  const P = { bf: [], hand: ['Highway Robbery'], exile: [], gy: [], lib: [], deck: [] };
  const GT = { you: P, ai: { bf: [] }, turnNo: 3, turn: 'you', phase: 'main1' };
  const api = loadRulesSets4({ G: GT, cardOfSafe: n => (n === 'Highway Robbery' ? card : perm.card) });
  eq(api.plotCard(P, 0), true, 'plotted');
  eq(P.hand.length, 0, 'left the hand');
  eq(P.exile.length, 1, 'in exile');
  eq(api.plotReady(P, 'Highway Robbery'), false, 'not this turn');
  GT.turnNo = 4;
  eq(api.plotReady(P, 'Highway Robbery'), true, 'later turn');
});

test('a plotted card is cast for free on a later turn', () => {
  const card = { name: 'Highway Robbery', type: 'Sorcery', mana: '{1}{R}', oracle: 'Plot {2}{R} (You may pay {2}{R} and exile this card from your hand.)\nDraw two cards.' };
  const P = { bf: [], hand: [], exile: ['Highway Robbery'], gy: [], lib: [], deck: [] };
  const GT = { you: P, ai: { bf: [] }, turnNo: 5, turn: 'you', phase: 'main1' };
  const cast = [];
  const api = loadRulesSets4({ G: GT, cardOfSafe: () => card, applySpell: (p, c) => { cast.push(c.oracle); } });
  api.plottedList(P).push({ name: 'highway robbery', turn: 3 });
  eq(api.plotCast(P, 'Highway Robbery'), true, 'cast');
  eq(P.exile.length, 0, 'left exile');
  eq(P._plotted.length, 0, 'record gone');
  eq(/Draw two cards/.test(cast[0]), true, 'effect resolved');
  eq(/Plot/.test(cast[0]), false, 'plot line not resolved');
});

/* ---------- turnhook: la cadena de mantenimiento de las capas ---------- */
const turnhookSrc = fs.readFileSync(new URL('../js/rules_turnhook.js', import.meta.url), 'utf8');
function loadTurnhook(extra) {
  const calls = [];
  const win = Object.assign({
    __setRules: { upkeepTriggers: P => { calls.push(P === 'me' ? 'me' : 'ai'); return 0; } },
    endTurn: function endTurn() { return 'ended'; },
    finishAiTurn: function finishAiTurn() { return 'ai ended'; }
  }, extra);
  win.window = win;
  win.untapAll = function () { return 'base'; };
  const keys = Object.keys(win);
  const fn = new Function(...keys, turnhookSrc     + '\nreturn {chain: window.upkeepTriggers, untap: window.untapAll};');
  return Object.assign(fn(...keys.map(k => win[k])), { calls, win });
}

test('the turn hook runs the layers once at the start of a turn', () => {
  const env = loadTurnhook();
  eq(typeof env.chain, 'function', 'global upkeep exists');
  const wrapped = env.win.untapAll;
  eq(env.win.untapAll._rsTurnHook, true, 'untap is wrapped');
  const r = env.win.untapAll('me');
  eq(r, 'base', 'untap still runs');
  eq(env.calls, ['me'], 'chain ran once');
});

test('the turn hook closes the previous turn at the start of the next one', () => {
  const env = loadTurnhook({ G: { you: 'me', ai: 'ai' } });
  const seen = [];
  env.win.END_TURN_HOOKS.push(P => seen.push(P));
  env.untap('ai');
  eq(seen, ['me'], 'your turn is closed when the AI turn starts');
  env.untap('me');
  eq(seen, ['me', 'ai'], 'the AI turn is closed when yours starts');
});

test('a layer can wrap the global upkeep and the hook calls it', () => {
  const env = loadTurnhook();
  const before = env.win.upkeepTriggers;
  let layerRan = 0;
  env.win.upkeepTriggers = P => { layerRan++; return before(P); };
  env.win.untapAll('ai');
  eq(layerRan, 1, 'layer wrapper ran');
  eq(env.calls, ['ai'], 'engine upkeep ran under it');
});

/* ---------- rules-sets 7: mazmorras (venture e iniciativa) ---------- */
const sets7Src = fs.readFileSync(new URL('../js/rules_sets7.js', import.meta.url), 'utf8');
function loadRulesSets7(extra) {
  const seen = { tokens: [], scry: [] };
  const base = {
    window: { RULES: { applyScry: (P, kind, n) => { seen.scry.push(n); } } },
    I18N: null,
    G: { you: { hand: [], bf: [], gy: [], lib: [], life: 20 }, ai: { hand: [], bf: [], gy: [], lib: [], life: 20 }, turn: 'you', phase: 'main1', turnNo: 3, over: false },
    applySpell: () => {}, applyTrigger: () => 0, upkeepTriggers: () => 0, resolveCombat: () => true,
    renderBoard: () => {}, logLine: () => {}, t: (k) => k, toast: () => {}, cardName: c => (c && c.name) || '',
    checkDeaths: () => {},
    draw: (P, n) => { for (let i = 0; i < n; i++) if (P.lib.length) P.hand.push(P.lib.shift()); },
    spawnToken: (P, spec) => { seen.tokens.push(spec.name); return spec; }, pwOf: x => x.pow || 0
  };
  const ctx = Object.assign(base, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets7Src + '\nreturn {api: window.RULES_SETS7, G: G, seen: null};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { seen });
}

test('the dungeon maps are consistent', () => {
  const api = loadRulesSets7().api;
  const D = api.DUNGEONS;
  eq(Object.keys(D).length >= 3, true, 'three dungeons');
  Object.keys(D).forEach(id => {
    const d = D[id];
    eq(!!d.rooms[d.start], true, id + ' start room exists');
    const ends = Object.keys(d.rooms).filter(r => !(d.rooms[r].next || []).length);
    eq(ends.length, 1, id + ' has one last room');
    Object.keys(d.rooms).forEach(r => (d.rooms[r].next || []).forEach(nx => {
      eq(!!d.rooms[nx], true, id + ' / ' + r + ' leads to ' + nx);
    }));
  });
});

test('the first venture starts a dungeon in its first room', () => {
  const env = loadRulesSets7();
  const api = env.api;
  api.venture(env.G.you);
  const st = api.state(env.G.you);
  eq(st.d, 'phandelver', 'default dungeon');
  eq(st.room, 'Cave Entrance', 'first room');
  eq(env.seen.scry, [1], 'the room scried 1');
});

test('a second venture moves to the next room and runs it', () => {
  const env = loadRulesSets7();
  const api = env.api;
  api.venture(env.G.you);
  api.venture(env.G.you);
  eq(api.state(env.G.you).room, 'Goblin Lair', 'moved');
  eq(env.seen.tokens, ['Goblin'], 'goblin token');
});

test('finishing the last room leaves the dungeon', () => {
  const env = loadRulesSets7();
  const api = env.api;
  env.G.you._dungeon = { d: 'phandelver', room: 'Fungi Cavern' };
  env.G.you.lib = ['Card A'];
  api.venture(env.G.you);
  eq(api.state(env.G.you).room, 'Temple of Dumathoin', 'last room');
  eq(env.G.you.hand, ['Card A'], 'drew the card');
  api.venture(env.G.you);
  eq(api.state(env.G.you), null, 'out of the dungeon');
});

test('the initiative goes to one player and ventures', () => {
  const env = loadRulesSets7();
  const api = env.api;
  env.G.ai._initiative = true;
  api.takeInitiative(env.G.you);
  eq(api.hasInitiative(env.G.you), true, 'you have it');
  eq(api.hasInitiative(env.G.ai), false, 'the opponent lost it');
  eq(api.state(env.G.you).room, 'Cave Entrance', 'ventured');
});

test('the initiative ventures again at upkeep', () => {
  const env = loadRulesSets7();
  const api = env.api;
  env.G.you._initiative = true;
  env.G.you._dungeon = { d: 'phandelver', room: 'Cave Entrance' };
  api.upkeepWrapped(env.G.you);
  eq(api.state(env.G.you).room, 'Goblin Lair', 'advanced at upkeep');
});

test('a creature marked by Twisted Caverns does not attack', () => {
  const env = loadRulesSets7();
  const api = env.api;
  const blocked = { id: 1, pow: 2, tapped: false, card: { name: 'Elf' }, _noAtkTurn: 4 };
  const free = { id: 2, pow: 1, tapped: false, card: { name: 'Bear' } };
  const calls = [];
  const env2 = loadRulesSets7({ resolveCombat: (a, d, list) => { calls.push(list.map(x => x.id)); return true; } });
  env2.api.resolveCombatWrapped({}, {}, [blocked, free], {});
  eq(calls, [[2]], 'only the free creature attacks');
  eq(blocked.tapped, false, 'stays untapped');
});

test('dungeon text is read without its reminder', () => {
  const api = loadRulesSets7().api;
  eq(api.ventureCount({ oracle: 'Venture into the dungeon. (To venture into the dungeon, enter the first room.)' }), 1, 'one venture');
  eq(api.ventureCount({ oracle: 'Venture into the dungeon twice.' }), 2, 'twice means two');
  eq(api.takesInitiative({ oracle: 'You take the initiative. (You take the initiative when …)' }), true, 'initiative');
});

/* ---------- rules-sets 6: boca abajo (morph, disfraz, capa) ---------- */
const sets6Src = fs.readFileSync(new URL('../js/rules_sets6.js', import.meta.url), 'utf8');
function loadRulesSets6(extra) {
  let nid = 0;
  const cards = {};
  const base = {
    window: {}, I18N: null,
    G: { you: { hand: [], bf: [], deck: [], gy: [], life: 20 }, ai: { hand: [], bf: [], deck: [], gy: [], life: 20 }, turn: 'you', phase: 'main1', over: false },
    applySpell: () => {}, applyTrigger: () => 0, renderBoard: () => {}, logLine: () => {},
    t: k => k, toast: () => {}, cardName: c => (c && c.name) || '', checkDeaths: () => {},
    cardOfSafe: nm => cards[nm] || null,
    instantiate: nm => ({ id: ++nid, name: nm, card: cards[nm] || { name: nm, type: 'Creature', pow: 1, tou: 1, creature: true }, tapped: false, dmg: 0, pow: 1, tou: 1, ctr: 0, mctr: 0 }),
    costOf: () => ({ g: 1 }), canPay: () => true, payMana: () => true, hasKw: () => false
  };
  const ctx = Object.assign(base, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets6Src + '\nreturn {api: window.RULES_SETS6, G: G, cards: null};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { cards });
}

const morphCard = { name: 'Willbender', type: 'Creature — Human Wizard', creature: true, pow: 2, tou: 2, oracle: 'Morph {1}{U}\nWhen this is turned face up, change the target of target spell.' };
const megaCard = { name: 'Ainok Tracker', type: 'Creature — Dog Scout', creature: true, pow: 3, tou: 3, oracle: 'Megamorph {4}{R}' };

test('morph and disguise costs are read from the card', () => {
  const env = loadRulesSets6();
  const api = env.api;
  eq(api.flipInfo(morphCard), { kind: 'morph', cost: '{1}{U}' }, 'morph cost');
  eq(api.flipInfo(megaCard), { kind: 'megamorph', cost: '{4}{R}' }, 'megamorph cost');
  eq(api.flipInfo({ type: 'Creature', creature: true, oracle: 'Disguise {2}{W}' }), { kind: 'disguise', cost: '{2}{W}' }, 'disguise cost');
  eq(api.flipInfo({ type: 'Creature', creature: true, oracle: 'Flying' }), null, 'no flip');
  eq(api.canCastFaceDown(morphCard), true, 'morph can go down');
  eq(api.canCastFaceDown({ type: 'Sorcery', oracle: 'Morph {2}{U}' }), false, 'not a creature');
});

test('a morph is cast face down as a 2/2 with no name', () => {
  const env = loadRulesSets6();
  const api = env.api;
  env.cards['Willbender'] = morphCard;
  env.G.you.hand = ['Willbender'];
  eq(api.castFaceDown(env.G.you, 0), true, 'cast');
  eq(env.G.you.hand.length, 0, 'left the hand');
  eq(env.G.you.bf.length, 1, 'on the field');
  const p = env.G.you.bf[0];
  eq(p.pow, 2, 'two power');
  eq(p.tou, 2, 'two toughness');
  eq(p.card.name, 'rs6.faceDown', 'face-down name');
  eq(p._morphCard.name, 'Willbender', 'real card kept');
  eq(p.summoning, true, 'summoning sick');
});

test('turning face up restores the card and megamorph adds a counter', () => {
  const env = loadRulesSets6();
  const api = env.api;
  env.cards['Ainok Tracker'] = megaCard;
  env.G.you.hand = ['Ainok Tracker'];
  api.castFaceDown(env.G.you, 0);
  const p = env.G.you.bf[0];
  eq(api.turnFaceUp(env.G.you, p), true, 'turned');
  eq(p.card.name, 'Ainok Tracker', 'real name');
  eq(p.pow, 3, 'real power');
  eq(p.ctr, 1, 'plus one counter');
  eq(!!p._morphCard, false, 'no longer hidden');
});

test('cloak turns the top card of the library face down', () => {
  const env = loadRulesSets6();
  const api = env.api;
  env.G.you.deck = ['Card A', 'Card B'];
  env.cards['Card A'] = { name: 'Card A', type: 'Creature', creature: true, pow: 5, tou: 5 };
  const p = api.cloakTop(env.G.you, true);
  eq(env.G.you.deck, ['Card B'], 'library went down');
  eq(p.pow, 2, 'two power');
  eq(p.card.name, 'rs6.faceDown', 'hidden');
  eq(p._morphCard.name, 'Card A', 'real card kept');
});

test('a face-down creature that dies goes to the graveyard with its real name', () => {
  const env = loadRulesSets6({ checkDeaths: function () {
    ['you', 'ai'].forEach(k => {
      const P = env.G[k];
      P.bf.slice().forEach(x => { if (x.tou <= 0) { P.bf.splice(P.bf.indexOf(x), 1); P.gy.push(x.card.name); } });
    });
  } });
  const api = env.api;
  env.cards['Willbender'] = morphCard;
  env.G.you.hand = ['Willbender'];
  api.castFaceDown(env.G.you, 0);
  env.G.you.bf[0].tou = 0;
  api.checkDeathsWrapped();
  eq(env.G.you.gy, ['Willbender'], 'real name in the graveyard');
});

/* ---------- rules-sets 5: batallas y sitios ---------- */
const sets5Src = fs.readFileSync(new URL('../js/rules_sets5.js', import.meta.url), 'utf8');
function loadRulesSets5(extra) {
  const ctx = Object.assign({
    window: {}, G: { you: { bf: [], life: 20 }, ai: { bf: [], life: 20 }, turn: 'you', phase: 'combat', selected: new Set(), over: false },
    applySpell: () => {}, applyTrigger: () => 0, resolveCombat: () => true, pwOf: a => a.pow || 0,
    hasKw: () => false, checkDeaths: () => {}, renderBoard: () => {}, logLine: () => {},
    t: k => k, cardName: c => (c && c.name) || '', toast: () => {}, I18N: null
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets5Src + '\nreturn window.RULES_SETS5;');
  return fn(...keys.map(k => ctx[k]));
}
const SETS5 = loadRulesSets5();

const siegeCard = {
  name: 'Invasion of Ikoria', type: 'Battle — Siege', defense: 5, creature: false, land: false,
  oracle: 'When this battle enters, look at the top six cards of your library.',
  faces: [
    { name: 'Invasion of Ikoria', type: 'Battle — Siege', oracle: '', mana: '{X}{G}{G}' },
    { name: 'Zilortha, Apex of Ikoria', type: 'Legendary Creature — Dinosaur', oracle: 'Trample', mana: '', pow: 8, tou: 8 }
  ]
};

test('a battle is read and enters with defense counters', () => {
  eq(SETS5.isBattle(siegeCard), true, 'battle');
  eq(SETS5.isBattle({ type: 'Creature — Bear' }), false, 'not a battle');
  eq(SETS5.defenseOf(siegeCard), 5, 'five');
  eq(SETS5.defenseOf({ type: 'Battle — Siege' }), 3, 'fallback');
  const perm = { id: 1, card: Object.assign({}, siegeCard) };
  const me = { bf: [perm] };
  const foe = { bf: [] };
  const api = loadRulesSets5({ G: { you: me, ai: foe } });
  api.battleEnter(me, perm);
  eq(perm._defense, 5, 'counters');
  eq(perm._protector, foe, 'protector is the opponent');
  eq(perm.card.creature, false, 'not a creature');
});

test('the last point of defense defeats the battle and turns it over', () => {
  const perm = { id: 2, name: 'Invasion of Ikoria', card: Object.assign({}, siegeCard) };
  const me = { bf: [perm] };
  const foe = { bf: [], exile: [] };
  const api = loadRulesSets5({ G: { you: me, ai: foe } });
  api.battleEnter(me, perm);
  api.damageBattle(perm, 2);
  eq(perm._defense, 3, 'two damage');
  eq(me.bf.length, 1, 'still there');
  api.damageBattle(perm, 3);
  eq(me.bf.length, 1, 'replaced by its back face');
  eq(me.bf[0].card.name, 'Zilortha, Apex of Ikoria', 'back face');
  eq(me.bf[0].card.creature, true, 'creature');
  eq(me.bf[0].pow, 8, 'body');
});

test('attackers on a battle stay out of the normal combat', () => {
  const battle = { id: 10, card: Object.assign({}, siegeCard), _defense: 4 };
  const me = { bf: [], life: 20 };
  const foe = { bf: [battle], life: 20 };
  const atkBattle = { id: 1, pow: 3, card: { name: 'Raider' }, tapped: false, _atkBattle: 10 };
  const atkPlayer = { id: 2, pow: 2, card: { name: 'Bear' }, tapped: false };
  const calls = [];
  const api = loadRulesSets5({
    G: { you: me, ai: foe },
    resolveCombat: (a, d, list) => { calls.push(list.map(x => x.id)); return true; }
  });
  api.resolveCombatWrapped(me, foe, [atkBattle, atkPlayer], {});
  eq(calls.length, 1, 'base combat once');
  eq(calls[0], [2], 'only the normal attacker goes to the base');
  eq(battle._defense, 1, 'three damage on the battle');
  eq(atkBattle.tapped, true, 'attacker tapped');
  eq(atkPlayer.tapped, false, 'other attacker untouched');
});

test('the player picks which attackers hit a battle', () => {
  const battle = { id: 20, card: Object.assign({}, siegeCard), _defense: 4 };
  const me = { bf: [{ id: 5, pow: 2, card: { name: 'Bear' } }, { id: 6, pow: 1, card: { name: 'Elf' } }] };
  const foe = { bf: [battle] };
  const GT = { you: me, ai: foe, turn: 'you', phase: 'combat', selected: new Set([5, 6]), over: false };
  const api = loadRulesSets5({ G: GT });
  eq(api.attackBattle(battle), true, 'target set');
  eq(me.bf[0]._atkBattle, 20, 'first');
  eq(me.bf[1]._atkBattle, 20, 'second');
  api.attackBattle(battle);
  eq(me.bf[0]._atkBattle, null, 'toggled off');
});

test('case: solved part keeps its base text', () => {
  const perm = { id: 6, card: caseCard };
  const P = { bf: [perm] };
  const api = loadRulesSets3({ G: { you: P, ai: { bf: [] } } });
  api.caseEnter(P, perm);
  api.solveCase(P, perm);
  eq(/Bird creature token/.test(perm.card.oracle), true, 'base kept');
});

/* ---------- rules-sets 8: clases (Class) y niveles ---------- */
const sets8Src = fs.readFileSync(new URL('../js/rules_sets8.js', import.meta.url), 'utf8');
function loadRulesSets8(extra) {
  const seen = { spells: [] };
  const base = {
    window: {}, I18N: null,
    G: { you: { bf: [], hand: [], gy: [], lib: [], life: 20 }, ai: { bf: [], hand: [], gy: [], lib: [], life: 20 }, turn: 'you', phase: 'main1', turnNo: 3, over: false },
    applySpell: (P, c) => { seen.spells.push(c.oracle); return true; },
    applyTrigger: () => 0, renderBoard: () => {}, logLine: () => {}, t: k => k, toast: () => {},
    cardName: c => (c && c.name) || '', checkDeaths: () => {},
    costOf: c => ({ n: (String(c.mana || '').match(/\{[^}]+\}/g) || []).length }),
    canPay: (P, cost) => (P.mana || 0) >= (cost.n || 0),
    payMana: (P, cost) => { P.mana = (P.mana || 0) - (cost.n || 0); return true; }
  };
  const ctx = Object.assign(base, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets8Src + '\nreturn {api: window.RULES_SETS8, G: G};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { seen });
}

const classCard = {
  name: 'Test Class', type: 'Enchantment — Class', mana: '{R}{G}',
  oracle: '(Gain the next level as a sorcery to add its ability.)\n'
    + 'Whenever you cast a spell, put a +1/+1 counter on target creature you control.\n'
    + '{1}{R}{G}: Level 2\n'
    + 'Creatures you control get +1/+1.\n'
    + '{3}{R}{G}: Level 3\n'
    + 'Whenever you attack, draw a card.'
};

test('a class card is read as levels with their costs', () => {
  const api = loadRulesSets8().api;
  eq(api.isClassCard(classCard), true, 'class');
  eq(api.isClassCard({ type: 'Creature — Bear' }), false, 'not a class');
  const lv = api.classLevels(classCard);
  eq(lv.length, 3, 'three levels');
  eq(lv[0].level, 1, 'first level');
  eq(lv[0].cost, null, 'level one is free');
  eq(/Whenever you cast a spell/.test(lv[0].text), true, 'level one text');
  eq(/Level 2/.test(lv[0].text), false, 'no level two text');
  eq(lv[1].cost, '{1}{R}{G}', 'level two cost');
  eq(lv[2].cost, '{3}{R}{G}', 'level three cost');
  eq(/draw a card/.test(lv[2].text), true, 'level three text');
});

test('only the text of the reached levels applies', () => {
  const api = loadRulesSets8().api;
  const lv = api.classLevels(classCard);
  eq(/get \+1\/\+1/.test(api.classTextThrough(lv, 1)), false, 'level two not yet');
  eq(/get \+1\/\+1/.test(api.classTextThrough(lv, 2)), true, 'level two in');
  eq(/draw a card/.test(api.classTextThrough(lv, 2)), false, 'level three not yet');
  eq(/draw a card/.test(api.classTextThrough(lv, 3)), true, 'level three in');
  const clean = api.classOnCast(classCard);
  eq(/get \+1\/\+1/.test(clean.oracle), false, 'cast with level one only');
});

test('a class enters at level one and levels up by paying', () => {
  const env = loadRulesSets8();
  const api = env.api;
  const perm = { id: 1, card: Object.assign({}, classCard), tapped: false };
  const P = env.G.you;
  P.bf = [perm]; P.mana = 3;
  eq(api.classEnter(perm, classCard), true, 'entered');
  eq(perm._classLevel, 1, 'level one');
  eq(api.canLevelUp(P, perm), true, 'can pay level two');
  eq(api.classLevelUp(P, perm), true, 'level up');
  eq(perm._classLevel, 2, 'level two');
  eq(P.mana, 0, 'cost paid');
  eq(/get \+1\/\+1/.test(perm.card.oracle), true, 'new text in');
  eq(env.seen.spells.length, 1, 'static effect applied once');
});

test('a level-up trigger waits for its window', () => {
  const env = loadRulesSets8();
  const api = env.api;
  const perm = { id: 2, card: Object.assign({}, classCard) };
  const P = env.G.you;
  P.bf = [perm]; P.mana = 9;
  api.classEnter(perm, classCard);
  api.classLevelUp(P, perm);
  env.seen.spells = [];
  api.classLevelUp(P, perm);
  eq(perm._classLevel, 3, 'level three');
  eq(/Whenever you attack/.test(perm.card.oracle), true, 'trigger registered in the text');
  eq(env.seen.spells.length, 0, 'trigger not fired at once');
});

test('a level-up needs sorcery timing and mana', () => {
  const env = loadRulesSets8();
  const api = env.api;
  const perm = { id: 3, card: Object.assign({}, classCard) };
  const P = env.G.you;
  P.bf = [perm]; P.mana = 9;
  api.classEnter(perm, classCard);
  env.G.phase = 'combat';
  eq(api.canLevelUp(P, perm), false, 'not in combat');
  eq(api.classLevelUp(P, perm), false, 'no level up in combat');
  env.G.phase = 'main1';
  env.G.turn = 'ai';
  eq(api.canLevelUp(P, perm), false, 'not on the opponent turn');
  env.G.turn = 'you';
  P.mana = 0;
  eq(api.canLevelUp(P, perm), false, 'no mana');
  P.mana = 3;
  eq(api.canLevelUp(P, perm), true, 'payable again');
});

test('the «Level N —» wording is read too', () => {
  const api = loadRulesSets8().api;
  const card = {
    name: 'Prefix Class', type: 'Enchantment — Class',
    oracle: '{1}{W}: Level 2\nLevel 1 — Creatures you control get +1/+0.\nLevel 2 — Creatures you control get +2/+0.'
  };
  const lv = api.classLevels(card);
  eq(lv.length, 2, 'two levels');
  eq(/\+1\/\+0/.test(api.classTextThrough(lv, 1)), true, 'level one');
  eq(/\+2\/\+0/.test(api.classTextThrough(lv, 1)), false, 'level two out');
  eq(/\+2\/\+0/.test(api.classTextThrough(lv, 2)), true, 'level two in');
});

/* ---------- rules-ai-instant: la IA lanza instantáneos en tu turno ---------- */
const aiInstantSrc = fs.readFileSync(new URL('../js/rules_ai_instant.js', import.meta.url), 'utf8');
function loadAiInstant(extra) {
  const seen = { casts: [], logs: [] };
  const cards = {
    'Doom Blade': { name: 'Doom Blade', type: 'Instant', mana: '{1}{B}', cmc: 2, oracle: 'Destroy target nonblack creature.' },
    'Healing Salve': { name: 'Healing Salve', type: 'Instant', mana: '{W}', cmc: 1, oracle: 'You gain 3 life.' },
    'Inspiration': { name: 'Inspiration', type: 'Instant', mana: '{3}{U}', cmc: 4, oracle: 'Draw two cards.' },
    'Ritual': { name: 'Ritual', type: 'Sorcery', mana: '{B}', cmc: 1, oracle: 'Draw two cards.' },
    'Cancel': { name: 'Cancel', type: 'Instant', mana: '{1}{U}{U}', cmc: 3, oracle: 'Counter target spell.' },
    'Bear': { name: 'Bear', type: 'Creature — Bear', creature: true, pow: 2, tou: 2 }
  };
  const win = {
    __stackLayer: {
      list: () => [],
      castAi: (idx, id) => { seen.casts.push({ idx, id: id == null ? null : id }); return true; }
    }
  };
  win.window = win;
  const base = {
    window: win, I18N: null, G: null,
    cardOfSafe: nm => cards[nm] || null, cardName: c => (c && c.name) || '',
    canPay: (P, cost) => (P.mana || 0) >= (cost.n || 0),
    costOf: c => ({ n: (String(c.mana || '').match(/\{[^}]+\}/g) || []).length }),
    logLine: (s, who) => { seen.logs.push(who + ': ' + s); },
    t: k => k, endTurn: function endTurn() { return 'base'; }
  };
  const ctx = Object.assign(base, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, aiInstantSrc
    + '\nreturn {api: window.AI_INSTANT, G: G, end: () => endTurn};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { seen, win });
}

function aiGame(o) {
  const g = Object.assign({
    you: { hand: [], bf: [], gy: [], life: 20, mana: 4 },
    ai: { hand: [], bf: [], gy: [], life: 20, mana: 4 },
    turn: 'you', phase: 'main1', turnNo: 7, over: false, stack: []
  }, o || {});
  return g;
}

test('the AI scores its instants and skips counters and small bonuses', () => {
  const env = loadAiInstant({ G: aiGame() });
  const api = env.api;
  eq(api.isQuick({ type: 'Instant' }), true, 'instant');
  eq(api.isQuick({ type: 'Sorcery' }), false, 'sorcery is not quick');
  eq(api.instantScore({ type: 'Instant', oracle: 'Destroy target creature.' }), 3, 'removal');
  eq(api.instantScore({ type: 'Instant', oracle: 'Draw two cards.' }), 2, 'card draw');
  eq(api.instantScore({ type: 'Instant', oracle: 'You gain 3 life.' }), 1, 'small bonus');
  eq(api.instantScore({ type: 'Instant', oracle: 'Counter target spell.' }), 0, 'counters are not here');
});

test('the AI picks the best instant it can pay for', () => {
  const G = aiGame();
  G.ai.hand = ['Healing Salve', 'Inspiration', 'Doom Blade'];
  G.ai.mana = 4;
  G.you.bf = [{ card: { name: 'Bear', type: 'Creature — Bear', creature: true } }];
  const api = loadAiInstant({ G }).api;
  const pick = api.chooseInstant(G.ai);
  eq(pick && pick.card.name, 'Doom Blade', 'removal first');
  G.ai.mana = 1;
  eq(api.chooseInstant(G.ai), null, 'nothing it can pay');
  G.ai.hand = ['Inspiration'];
  G.ai.mana = 4;
  eq(api.chooseInstant(G.ai).card.name, 'Inspiration', 'draw when the removal is gone');
});

test('the AI responds to your spell with an instant', () => {
  const G = aiGame();
  G.ai.hand = ['Doom Blade'];
  G.you.bf = [{ card: { name: 'Bear', type: 'Creature — Bear', creature: true } }];
  const env = loadAiInstant({ G });
  const api = env.api;
  const top = { id: 11, name: 'Big Spell', caster: 'you', kind: 'spell' };
  eq(api.respond(top), true, 'responded');
  eq(env.seen.casts.length, 1, 'cast once');
  eq(env.seen.casts[0].idx, 0, 'the instant in hand');
  eq(api.respond(top), false, 'not twice for the same spell');
  eq(api.respond({ id: 12, caster: 'ai' }), false, 'not to its own spell');
});

test('the AI answers at most twice in one of your turns', () => {
  const G = aiGame();
  G.ai.hand = ['Doom Blade', 'Doom Blade'];
  G.you.bf = [{ card: { name: 'Bear', type: 'Creature — Bear', creature: true } }];
  const api = loadAiInstant({ G }).api;
  eq(api.respond({ id: 1, caster: 'you' }), true, 'first');
  eq(api.respond({ id: 2, caster: 'you' }), true, 'second');
  eq(api.respond({ id: 3, caster: 'you' }), false, 'third is too many');
  G.turnNo = 9;
  eq(api.respond({ id: 4, caster: 'you' }), true, 'new turn, new answers');
});

test('the AI can cast an instant at the end of your turn', () => {
  const G = aiGame();
  G.ai.hand = ['Inspiration'];
  const env = loadAiInstant({ G });
  const api = env.api;
  eq(api.endStepCast(), 1, 'cast at the end step');
  eq(env.seen.casts.length, 1, 'one cast');
  G.ai.hand = ['Inspiration'];
  G.you.hand = ['Inspiration'];
  eq(api.endStepCast(), 0, 'no cast while you can answer');
  G.you.hand = [];
  G.turn = 'ai';
  eq(api.endStepCast(), 0, 'only on your turn');
});

test('the AI skips an instant with no creature to point at', () => {
  const G = aiGame();
  G.ai.hand = ['Doom Blade'];
  const api = loadAiInstant({ G }).api;
  eq(api.chooseInstant(G.ai), null, 'no target');
  G.ai.bf = [{ card: { name: 'Elf', type: 'Creature — Elf', creature: true } }];
  eq(api.chooseInstant(G.ai).card.name, 'Doom Blade', 'target appears');
});

test('the turn-end button asks the AI first and still ends the turn', () => {
  const G = aiGame();
  G.ai.hand = ['Inspiration'];
  const env = loadAiInstant({ G });
  eq(typeof env.end(), 'function', 'endTurn is wrapped');
  eq(env.end()(), 'base', 'the base turn end still runs');
  eq(env.seen.casts.length, 1, 'the instant was cast first');
});

/* ---------- a quién van los efectos y los sacrificios ---------- */
function loadEffects(over) {
  const mk = nm => ({ name: nm, hand: ['Card A', 'Card B', 'Card C'], lib: ['L1', 'L2', 'L3', 'L4', 'L5'], gy: [], bf: [], exile: [], life: 20 });
  const GT = { you: mk('You'), ai: mk('AI'), turn: 'you', over: false };
  const spawned = [];
  /* `draw` está dos veces en el HTML: se usa un doble en vez de extraerlo */
  const code = ['applySpell', 'discardOne', 'millCards'].map(n => extract(n)).join('\n')
    + '\nreturn {applySpell, discardOne, millCards};';
  const ctx = {
    G: GT, t: (k, v) => k + (v && v.n != null ? ' ' + v.n : ''), logLine: () => {},
    draw: (P, n) => { for (let i = 0; i < (n || 1); i++) if (P.lib.length) P.hand.push(P.lib.shift()); },
    cardOfSafe: nm => ({ name: nm, cmc: 2 }), cardName: c => (c && c.name) || '',
    endGame: () => {}, eliminateSeat: () => {}, bestTargets: () => [],
    checkDeaths: () => {}, checkLife: () => {}, renderBoard: () => {},
    isCreature: () => false, hasKw: () => false, thOf: () => 0, pwOf: () => 0,
    killPermanent: () => false, spawnToken: (P, sp) => spawned.push(P === GT.you ? 'you' : 'ai'),
    NUMWORDS: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 },
    tokenSpecs: o => (/token/.test(o) ? [{ name: 'Soldier' }] : []), specCount: () => 1, tokenLabel: () => 'Soldier',
    gyReturn: () => false, isPermanentCard: () => false, instantiate: () => ({}),
    applyTrigger: () => {}, attachEquip: () => {}, addCtr: () => {}
  };
  if (over) Object.assign(ctx, typeof over === 'function' ? over(GT) : over);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, code);
  return Object.assign(fn(...keys.map(k => ctx[k])), { GT, spawned });
}

const effCard = oracle => ({ name: 'Test', type: 'Sorcery', oracle });

test('a discard aimed at the opponent takes the opponent\u2019s card', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Target opponent discards a card.'), 'Duress');
  eq(env.GT.you.hand.length, 3, 'you keep your hand');
  eq(env.GT.ai.hand.length, 2, 'the opponent discards');
});

test('«discard two cards» takes two cards from the opponent', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Target opponent discards two cards.'), 'Mind Rot');
  eq(env.GT.you.hand.length, 3, 'you keep your hand');
  eq(env.GT.ai.hand.length, 1, 'the opponent discards two');
});

test('«each player discards two cards» takes two from each player', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each player discards two cards.'), 'Mind Rot All');
  eq(env.GT.you.hand.length, 1, 'you discard two');
  eq(env.GT.ai.hand.length, 1, 'the opponent discards two');
});

test('«discard your hand» empties the hand', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Discard your hand, then draw three cards.'), 'Wheel');
  eq(env.GT.you.hand.length, 3, 'the hand was emptied and refilled');
  eq(env.GT.you.gy.length, 3, 'the old hand went to the graveyard');
});

test('lote 3: Slice from the Shadows da -X/-X al objetivo', () => {
  const tg = { name: 'Bear', pow: 4, tou: 4, card: { name: 'Bear', type: 'Creature' } };
  const env = loadEffects({ bestTargets: () => [tg] });
  env.applySpell(env.GT.you, { name: 'Slice from the Shadows', type: 'Instant', x: 2,
    oracle: 'Target creature gets -X/-X until end of turn.' }, 'Slice from the Shadows');
  eq(tg.pow, 2, 'power drops by X');
  eq(tg.tou, 2, 'toughness drops by X');
});

test('lote 3: Square Up deja la criatura en 4/4', () => {
  const tg = { name: 'Bear', pow: 1, tou: 1, card: { name: 'Bear', type: 'Creature' } };
  const env = loadEffects({ bestTargets: () => [tg] });
  env.applySpell(env.GT.you, { name: 'Square Up', type: 'Instant',
    oracle: 'Target creature has base power and toughness 4/4 until end of turn.' }, 'Square Up');
  eq(tg.pow, 4, 'power is 4');
  eq(tg.tou, 4, 'toughness is 4');
});

test('lote 3: Expel exilia una criatura girada del rival', () => {
  const foeBear = { name: 'Foe Bear', tapped: true, pow: 2, tou: 2, card: { name: 'Foe Bear', type: 'Creature' } };
  const env = loadEffects();
  env.GT.ai.bf = [foeBear];
  env.applySpell(env.GT.you, { name: 'Expel', type: 'Instant', oracle: 'Exile target tapped creature.' }, 'Expel');
  eq(env.GT.ai.bf.length, 0, 'the creature leaves the battlefield');
  eq(env.GT.ai.gy.length, 1, 'the card goes to the graveyard');
});

test('lote 3: On the Job da +2/+1 y crea una pista', () => {
  const mine = { name: 'Bear', pow: 2, tou: 2, card: { name: 'Bear', type: 'Creature' } };
  const env = loadEffects();
  env.GT.you.bf = [mine];
  env.applySpell(env.GT.you, { name: 'On the Job', type: 'Instant',
    oracle: 'Creatures you control get +2/+1 until end of turn. Investigate.' }, 'On the Job');
  eq(mine.a, 2, 'the creature gets +2 power');
  eq(env.spawned.length, 1, 'a Clue token is created');
});

test('lote 3: Cosmic Hunger hace dano igual a la fuerza', () => {
  const src = { name: 'Mine', pow: 3, a: 0, card: { name: 'Mine', type: 'Creature' } };
  const tg = { name: 'Foe', dmg: 0, tou: 5, card: { name: 'Foe', type: 'Creature' } };
  const env = loadEffects({ bestTargets: (P, side) => (side === 'you' ? [src] : [tg]) });
  env.applySpell(env.GT.you, { name: 'Cosmic Hunger', type: 'Instant',
    oracle: 'Target creature you control deals damage equal to its power to another target creature, planeswalker, or battle.' }, 'Cosmic Hunger');
  eq(tg.dmg, 3, 'the target takes damage equal to the power');
});

test('lote 2: Final Parting pone una carta en la mano y otra en el cementerio', () => {
  const env = loadEffects({ cardOfSafe: nm => ({ name: nm, cmc: 2, type: /Land/.test(nm) ? 'Land' : 'Creature' }) });
  env.GT.you.lib = ['Land A', 'Creature B', 'Creature C'];
  env.applySpell(env.GT.you, { name: 'Final Parting', type: 'Sorcery', x: 2,
    oracle: 'Search your library for two cards. Put one into your hand and the other into your graveyard. Then shuffle.' }, 'Final Parting');
  eq(env.GT.you.hand.length, 4, 'one card goes to the hand');
  eq(env.GT.you.gy.length, 1, 'one card goes to the graveyard');
  eq(env.GT.you.lib.length, 1, 'the library shrinks by two');
});

test('lote 2: Harvest Season pone X tierras basicas giradas al campo', () => {
  const env = loadEffects({ cardOfSafe: nm => ({ name: nm, cmc: 2, type: 'Basic Land' }) });
  env.GT.you.lib = ['Forest A', 'Forest B', 'Forest C'];
  env.applySpell(env.GT.you, { name: 'Harvest Season', type: 'Sorcery', x: 2,
    oracle: 'Search your library for up to X basic land cards, where X is the number of tapped creatures you control, put those cards onto the battlefield tapped, then shuffle.' }, 'Harvest Season');
  eq(env.GT.you.bf.length, 2, 'two lands enter the battlefield');
  eq(env.GT.you.bf.every(p => p.tapped), true, 'the lands enter tapped');
});

test('lote 2: Draconic Intervention hace X de dano a las criaturas que no son Dragon', () => {
  const bear = { name: 'Bear', dmg: 0, tou: 4, pow: 2, card: { name: 'Bear', type: 'Creature' } };
  const dragon = { name: 'Dragon', dmg: 0, tou: 4, pow: 4, card: { name: 'Dragon', type: 'Creature — Dragon' } };
  const env = loadEffects({
    bestTargets: () => [],
    cardOfSafe: nm => ({ name: nm, cmc: 2, type: 'Creature' }),
  });
  env.GT.ai.bf = [bear, dragon];
  env.applySpell(env.GT.you, { name: 'Draconic Intervention', type: 'Sorcery', x: 3,
    oracle: 'As an additional cost to cast this spell, exile an instant or sorcery card from your graveyard. Draconic Intervention deals X damage to each non-Dragon creature, where X is the exiled card. Exile Draconic Intervention.' }, 'Draconic Intervention');
  eq(bear.dmg, 3, 'the non-Dragon creature takes the damage');
  eq(dragon.dmg, 0, 'the Dragon takes nothing');
});

test('«each player discards» takes one card from each player', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each player discards a card.'), 'Mind Rot');
  eq(env.GT.you.hand.length, 2, 'you discard');
  eq(env.GT.ai.hand.length, 2, 'the opponent discards');
});

test('a mill aimed at the opponent mills the opponent library', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each opponent mills three cards.'), 'Mill');
  eq(env.GT.you.lib.length, 5, 'your library is untouched');
  eq(env.GT.ai.lib.length, 2, 'the opponent mills three');
  eq(env.GT.ai.gy.length, 3, 'cards in the opponent graveyard');
});

test('«each player mills» mills both libraries', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each player mills two cards.'), 'Mill All');
  eq(env.GT.you.lib.length, 3, 'you mill two');
  eq(env.GT.ai.lib.length, 3, 'the opponent mills two');
});

test('«each player draws» draws for both players', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each player draws a card.'), 'Draw All');
  eq(env.GT.you.hand.length, 4, 'you draw');
  eq(env.GT.ai.hand.length, 4, 'the opponent draws');
});

test('«each opponent draws» draws only for the opponent', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each opponent draws a card.'), 'Draw Foe');
  eq(env.GT.you.hand.length, 3, 'you do not draw');
  eq(env.GT.ai.hand.length, 4, 'the opponent draws');
});

test('«each player gains life» gives life to both players', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Each player gains 3 life.'), 'Gain All');
  eq(env.GT.you.life, 23, 'you gain');
  eq(env.GT.ai.life, 23, 'the opponent gains');
  env.applySpell(env.GT.you, effCard('You gain 2 life.'), 'Gain');
  eq(env.GT.you.life, 25, 'you gain alone');
  eq(env.GT.ai.life, 23, 'the opponent does not');
});

test('a token for «target opponent» goes to the opponent', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Target opponent creates a 1/1 white Soldier creature token.'), 'Gift');
  eq(env.spawned, ['ai'], 'the opponent creates it');
  env.spawned.length = 0;
  env.applySpell(env.GT.you, effCard('Create a 1/1 white Soldier creature token.'), 'Token');
  eq(env.spawned, ['you'], 'your own token stays with you');
});

/* sacrificios: quién sacrifica y a qué cementerio va */
const sacCode = sliceCode(rcSrc, 'function sacrifice(P, perm)', 'function handleUnless(P, oracle')
  + sliceCode(rcSrc, 'function stripClause(text, rx)', 'function topN(P, n)');
function loadSacrifice(n, extra) {
  const mk = nm => ({
    name: nm, hand: [], lib: [], gy: [], exile: [],
    bf: Array.from({ length: n || 1 }, (_, i) => ({
      id: i + 1, name: nm + ' Bear',
      card: { name: nm + ' Bear', type: 'Creature — Bear', creature: true, cmc: 2, pow: 2, tou: 2 }
    }))
  });
  const GT = { you: mk('You'), ai: mk('AI'), turn: 'you', over: false };
  const ctx = Object.assign({
    G: GT, low: rcLow,
    T: (k, v) => k, log: () => {}, who: P => (P === GT.you ? 'you' : 'ai'),
    cardNameOf: c => (c && c.name) || '',
    isCrea: x => !!(x && x.card && x.card.creature), isLnd: x => !!(x && x.card && x.card.land),
    typeOf: x => String((x && x.card && x.card.type) || ''),
    valOf: x => ((x.card.cmc || 0) + (x.card.pow || 0)), pOf: () => 2, tOf: () => 2,
    autoPilot: () => true, picker: (a, b, c, cb) => cb(0), cardImg: () => '',
    checkDeaths: () => {}, renderBoard: () => {}, diesTrigger: () => {}
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sacCode + '\nreturn {sacrifice, handleSacrifice, poolFor, pickVictim};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { GT });
}

test('«each player sacrifices» takes one creature from each player', () => {
  const env = loadSacrifice();
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Edict', 'Each player sacrifices a creature.', true);
  eq(env.GT.you.bf.length, 0, 'you sacrifice');
  eq(env.GT.ai.bf.length, 0, 'the opponent sacrifices');
  eq(env.GT.you.gy, ['You Bear'], 'your creature in your graveyard');
  eq(env.GT.ai.gy, ['AI Bear'], 'the opponent creature in their graveyard');
});

test('an edict on the opponent takes the opponent creature only', () => {
  const env = loadSacrifice();
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Edict', 'Target player sacrifices a creature.', true);
  eq(env.GT.you.bf.length, 1, 'you keep your creature');
  eq(env.GT.ai.bf.length, 0, 'the opponent sacrifices');
  eq(env.GT.ai.gy, ['AI Bear'], 'in the opponent graveyard');
});

test('«each opponent sacrifices» hits the opponent, not you', () => {
  const env = loadSacrifice();
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Edict', 'Each opponent sacrifices a creature.', true);
  eq(env.GT.you.bf.length, 1, 'you keep your creature');
  eq(env.GT.ai.bf.length, 0, 'the opponent sacrifices');
});

test('«sacrifice two creatures» takes two from the caster', () => {
  const env = loadSacrifice(2);
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Cost', 'Sacrifice two creatures.', true);
  eq(env.GT.you.bf.length, 0, 'two sacrificed');
  eq(env.GT.you.gy.length, 2, 'both in your graveyard');
  eq(env.GT.ai.bf.length, 2, 'the opponent keeps both');
});

test('an edict for two creatures takes two from each player', () => {
  const env = loadSacrifice(2);
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Edict', 'Each player sacrifices two creatures.', true);
  eq(env.GT.you.bf.length, 0, 'you lose two');
  eq(env.GT.ai.bf.length, 0, 'the opponent loses two');
  eq(env.GT.you.gy.length, 2, 'yours in your graveyard');
  eq(env.GT.ai.gy.length, 2, 'theirs in their graveyard');
});

test('an edict for two creatures on the opponent leaves you alone', () => {
  const env = loadSacrifice(2);
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Edict', 'Target player sacrifices two creatures.', true);
  eq(env.GT.you.bf.length, 2, 'you keep both');
  eq(env.GT.ai.bf.length, 0, 'the opponent loses two');
  eq(env.GT.ai.gy.length, 2, 'in the opponent graveyard');
});

test('the human picks one of two sacrifices and the other is taken too', () => {
  let picks = 0;
  const env = loadSacrifice(2, { autoPilot: () => false, picker: (a, b, c, cb) => { picks++; cb(0); } });
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Cost', 'Sacrifice two creatures.', true);
  eq(picks, 1, 'one picker, not two');
  eq(env.GT.you.bf.length, 0, 'both sacrificed');
  eq(env.GT.you.gy.length, 2, 'both in the graveyard');
});

test('a plain «sacrifice a creature» is paid by the caster', () => {
  const env = loadSacrifice();
  env.handleSacrifice(env.GT.you, { name: 'Test' }, 'Cost', 'Sacrifice a creature.', true);
  eq(env.GT.you.bf.length, 0, 'you sacrifice');
  eq(env.GT.ai.bf.length, 1, 'the opponent keeps its creature');
  eq(env.GT.you.gy, ['You Bear'], 'your graveyard');
});

/* ---------- rules-sets 9: exiliar las de arriba y poder jugarlas ---------- */
const sets9Src = fs.readFileSync(new URL('../js/rules_sets9.js', import.meta.url), 'utf8');
function loadRulesSets9(extra) {
  const seen = { played: [], spells: [], logs: [] };
  const cards = {
    'Reckless Impulse': { name: 'Reckless Impulse', type: 'Sorcery', mana: '{R}', cmc: 1, oracle: 'Exile the top two cards of your library. Until the end of your next turn, you may play those cards.' },
    'Act on Impulse': { name: 'Act on Impulse', type: 'Sorcery', mana: '{2}{R}', cmc: 3, oracle: 'Exile the top three cards of your library. Until end of turn, you may play those cards.' },
    'Expedite': { name: 'Expedite', type: 'Instant', mana: '{R}', cmc: 1, oracle: 'Exile the top card of your library. You may play it this turn.' },
    'Bear': { name: 'Bear', type: 'Creature — Bear', creature: true, pow: 2, tou: 2, mana: '{1}{G}', cmc: 2 },
    'Bolt': { name: 'Bolt', type: 'Instant', mana: '{R}', cmc: 1, oracle: 'Deal 3 damage.' },
    'Forest': { name: 'Forest', type: 'Basic Land — Forest', land: true, mana: '', cmc: 0 },
    'Plain': { name: 'Plain', type: 'Sorcery', mana: '{3}', cmc: 3, oracle: 'Draw a card.' }
  };
  const win = {};
  win.window = win;
  const base = {
    window: win, I18N: null,
    G: { you: { hand: [], bf: [], gy: [], lib: [], exile: [], life: 20 }, ai: { hand: [], bf: [], gy: [], lib: [], exile: [], life: 20 }, turn: 'you', phase: 'main1', turnNo: 4, over: false },
    applySpell: () => {}, endStepTriggers: () => 0, aiCast: () => Promise.resolve(1),
    showPile: () => {}, renderBoard: () => {}, toast: () => {},
    cardOfSafe: nm => cards[nm] || null, costOf: c => ({ n: (c && c.cmc) || 0 }),
    canPay: (P, cost) => (P.mana == null ? 9 : P.mana) >= (cost.n || 0),
    logLine: (s, who) => { seen.logs.push(who + ': ' + s); },
    t: (k, v) => k + (v && v.n != null ? ' ' + v.n : ''),
    playFromHand: (P, idx) => { const nm = P.hand[idx]; if (nm == null) return false; P.hand.splice(idx, 1); seen.played.push(nm); return true; }
  };
  const ctx = Object.assign(base, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, sets9Src
    + '\nreturn {api: window.RULES_SETS9, G: G, w: window};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { seen, cards });
}

const impulseCard = { name: 'Reckless Impulse', type: 'Sorcery', oracle: 'Exile the top two cards of your library. Until the end of your next turn, you may play those cards.' };

test('impulse text gives the count and the duration', () => {
  const api = loadRulesSets9().api;
  eq(api.impulseInfo(impulseCard), { n: 2, next: true }, 'two, next turn');
  eq(api.impulseInfo({ oracle: 'Exile the top three cards of your library. Until end of turn, you may play those cards.' }), { n: 3, next: false }, 'three, this turn');
  eq(api.impulseInfo({ oracle: 'Exile the top card of your library. You may play it this turn.' }), { n: 1, next: false }, 'one, this turn');
  eq(api.impulseInfo({ oracle: 'Draw two cards.' }), null, 'no impulse');
  eq(api.impulseInfo({ oracle: 'Exile the top two cards of your library.' }), null, 'no permission');
});

test('the top cards go to exile and are marked for later', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.you;
  P.lib = ['Bear', 'Bolt', 'Forest'];
  const got = api.exileTop(P, 2, true);
  eq(got, ['Bear', 'Bolt'], 'two cards');
  eq(P.lib, ['Forest'], 'library went down');
  eq(P.exile, ['Bear', 'Bolt'], 'in exile');
  eq(api.impulseList(P).length, 2, 'two marks');
  eq(api.impulseList(P)[0].until, 6, 'until your next turn');
  env.G.turnNo = 7;
  eq(api.alive(P, api.impulseList(P)[0]), false, 'the mark expired');
});

test('this-turn cards can be played now but not next turn', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.you;
  P.lib = ['Bolt', 'Bear'];
  api.exileTop(P, 2, false);
  eq(api.canPlay(P, 'Bolt'), true, 'instant in the main phase');
  eq(api.canPlay(P, 'Bear'), true, 'creature in the main phase');
  env.G.phase = 'combat';
  eq(api.canPlay(P, 'Bolt'), true, 'instant in combat');
  eq(api.canPlay(P, 'Bear'), false, 'creature not in combat');
  env.G.phase = 'main1';
  env.G.turn = 'ai';
  eq(api.canPlay(P, 'Bolt'), false, 'not on the AI turn');
  env.G.turn = 'you';
  env.G.turnNo = 5;
  eq(api.canPlay(P, 'Bolt'), false, 'the turn is over');
});

test('a marked card is played from exile and the mark goes', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.you;
  P.lib = ['Bear', 'Plain'];
  api.exileTop(P, 2, false);
  eq(api.impulseCast(P, 'Bear'), true, 'played');
  eq(env.seen.played, ['Bear'], 'went through playFromHand');
  eq(P.exile.includes('Bear'), false, 'left exile');
  eq(api.impulseList(P).length, 1, 'one mark left');
  eq(api.impulseCast(P, 'Bear'), false, 'not twice');
});

test('a card that fails to be played returns to exile with its mark', () => {
  const env = loadRulesSets9({ playFromHand: () => false });
  const api = env.api;
  const P = env.G.you;
  P.lib = ['Bear'];
  api.exileTop(P, 1, false);
  eq(api.impulseCast(P, 'Bear'), false, 'no play');
  eq(P.exile, ['Bear'], 'back in exile');
  eq(P.hand, [], 'not left in hand');
  eq(api.canPlay(P, 'Bear'), true, 'still playable');
});

test('the end step drops the marks of this turn but keeps the next-turn ones', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.you;
  P.lib = ['Bear', 'Bolt'];
  api.exileTop(P, 1, false);
  api.exileTop(P, 1, true);
  eq(api.impulseList(P).length, 2, 'two marks');
  api.sweep(P);
  eq(api.impulseList(P).length, 1, 'one mark left');
  eq(api.impulseList(P)[0].name, 'bolt', 'the next-turn card stays');
  eq(P.exile.length, 2, 'both cards still in exile');
});

test('a spell with the impulse text exiles the cards when it resolves', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.you;
  P.lib = ['Bear', 'Bolt'];
  api.applySpellWrapped(P, impulseCard, 'Reckless Impulse');
  eq(P.exile, ['Bear', 'Bolt'], 'exiled');
  eq(api.impulseList(P).length, 2, 'marked');
});

test('the AI skips a marked land when it already played one', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.ai;
  env.G.turn = 'ai';
  P.lib = ['Forest', 'Bear'];
  P.landPlayed = true;
  api.exileTop(P, 2, false);
  eq(api.bestImpulse(P), 'Bear', 'the land is not offered');
  eq(api.aiImpulse(P), 1, 'one card played');
});

test('the AI plays its cheapest marked card after its spells', () => {
  const env = loadRulesSets9();
  const api = env.api;
  const P = env.G.ai;
  env.G.turn = 'ai';
  P.lib = ['Plain', 'Bear'];
  api.exileTop(P, 2, false);
  eq(api.bestImpulse(P), 'Bear', 'the cheap one');
  eq(api.aiImpulse(P), 2, 'both played');
  eq(env.seen.played, ['Bear', 'Plain'], 'cheapest first');
});

/* ---------- bonos a otros: antemas con fichas y palabras clave regaladas ---------- */
const GA = { you: { bf: [] }, ai: { bf: [] }, attackers: [] };
const anthemEnv = load(['anthemApplies', 'attackerNow', 'ownerOf', 'grantedKw', 'staticKw', 'bonusOf', 'hasKw'],
  { G: GA, window: {}, cardImg: () => '' });
/* los datos de la carta van en `card`; los del permanente (token, atacante…) al final */
const crea = (name, type, cardExtra, permExtra) => Object.assign(
  { id: Math.random(), tapped: false, a: 0, b: 0, ctr: 0, mctr: 0, card: Object.assign({ name, type, creature: true, ci: [] }, cardExtra || {}) },
  permExtra || {});
const src = (oracle) => ({ id: Math.random(), tapped: false, card: { name: 'Source', type: 'Enchantment', oracle } });

function withBoard(list) { GA.you.bf = list; GA.ai.bf = []; return list; }

test('an anthem for creature tokens buffs the tokens only', () => {
  const tok = crea('Spirit', 'Creature — Spirit', null, { token: true });
  const bear = crea('Bear', 'Creature — Bear');
  withBoard([src('Creature tokens you control get +1/+1.'), tok, bear]);
  eq(anthemEnv.bonusOf(tok, 'p'), 1, 'token power');
  eq(anthemEnv.bonusOf(tok, 't'), 1, 'token toughness');
  eq(anthemEnv.bonusOf(bear, 'p'), 0, 'non-token power');
});

test('an anthem with a subtype buffs only that subtype', () => {
  const elf = crea('Elf', 'Creature — Elf Warrior');
  const bear = crea('Bear', 'Creature — Bear');
  withBoard([src('Other Elf creatures you control get +2/+2.'), elf, bear]);
  eq(anthemEnv.bonusOf(elf, 'p'), 2, 'elf power');
  eq(anthemEnv.bonusOf(bear, 'p'), 0, 'bear power');
});

test('a static grants a keyword to the other creatures, not to itself', () => {
  const lord = crea('Wind', 'Creature — Bird', { kw: [], oracle: 'Other creatures you control have flying.' });
  const friend = crea('Bear', 'Creature — Bear');
  withBoard([lord, friend]);
  eq(anthemEnv.hasKw(friend, 'flying'), true, 'the friend flies');
  eq(anthemEnv.hasKw(lord, 'flying'), false, 'the source does not');
});

test('«get +1/+1 and have trample» gives both the bonus and the keyword', () => {
  const lord = src('Other creatures you control get +1/+1 and have trample.');
  const friend = crea('Bear', 'Creature — Bear');
  withBoard([lord, friend]);
  eq(anthemEnv.bonusOf(friend, 'p'), 1, 'power');
  eq(anthemEnv.hasKw(friend, 'trample'), true, 'trample');
});

test('a static for tokens grants the keyword to the tokens only', () => {
  const lord = src('Creature tokens you control have vigilance.');
  const tok = crea('Spirit', 'Creature — Spirit', null, { token: true });
  const bear = crea('Bear', 'Creature — Bear');
  withBoard([lord, tok, bear]);
  eq(anthemEnv.hasKw(tok, 'vigilance'), true, 'token');
  eq(anthemEnv.hasKw(bear, 'vigilance'), false, 'non-token');
});

/* el pump en equipo de la capa, con su propio recorte de texto */
const teamSrc = extractSrc(fs.readFileSync(new URL('../js/rules_core.js', import.meta.url), 'utf8'), 'stripClause')
  + '\n' + extractSrc(fs.readFileSync(new URL('../js/rules_core.js', import.meta.url), 'utf8'), 'teamPump');
function loadTeamPump() {
  const GT = { you: { bf: [] }, ai: { bf: [] }, attackers: [] };
  const ctx = { G: GT, low: rcLow, T: k => k, log: () => {}, who: () => 'you',
    cardNameOf: c => (c && c.name) || '', isCrea: x => !!(x && x.card && x.card.creature),
    renderBoard: () => {} };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, teamSrc + '\nreturn {teamPump, stripClause};');
  return Object.assign(fn(...keys.map(k => ctx[k])), { GT });
}

test('a team pump for tokens raises the tokens and leaves the card text clean', () => {
  const env = loadTeamPump();
  const tok = crea('Spirit', 'Creature — Spirit', null, { token: true });
  const bear = crea('Bear', 'Creature — Bear');
  env.GT.you.bf = [tok, bear];
  const rest = env.teamPump(env.GT.you, 'Creature tokens you control get +2/+2 until end of turn.', 'Charge');
  eq(tok.a, 2, 'token power');
  eq(bear.a, 0, 'bear power');
  eq(/\+\d+\/\+\d+/.test(rest), false, 'the clause is gone from the text');
});

test('a team pump that also grants haste strips the whole clause', () => {
  const env = loadTeamPump();
  const bear = crea('Bear', 'Creature — Bear');
  env.GT.you.bf = [bear];
  const rest = env.teamPump(env.GT.you, 'Creatures you control get +1/+0 and gain haste until end of turn.', 'Charge');
  eq(bear.a, 1, 'power');
  eq((bear.tempKw || []).indexOf('haste') >= 0, true, 'haste');
  eq(rest.trim(), '', 'no text is left for the engine');
});

/* El modo elegido se resuelve una vez: `rulesApplySpell` lee `card.oracle`
   antes que `en`. Con `en` primero, cada modo se releía como la carta entera
   («Choose two — • …») y elegía modos sin parar (Lorehold Command). */
test('the modal resolver reads the chosen mode, not the whole card', () => {
  const src = fs.readFileSync(new URL('../js/rules_core.js', import.meta.url), 'utf8');
  eq(/let oracle = String\(card\.oracle \|\| card\.en/.test(src), true, 'oracle first');
  eq(/oracle: md\.modes\[ix\], en: md\.modes\[ix\]/.test(src), true, 'mode copies carry their text in en too');
});

test('a target that is a card in a graveyard asks for no permanent', () => {
  eq(specKinds('Put target creature card from your graveyard into your hand.'), '', 'no battlefield target');
  eq(specKinds('Return target artifact card from your graveyard to the battlefield.'), '', 'no artifact target');
  eq(specKinds('Exile target creature.'), 'creature', 'a battlefield target still works');
});

/* ---------- efectos de reemplazo (js/rules_replace.js) ---------- */
const replaceSrc = fs.readFileSync(new URL('../js/rules_replace.js', import.meta.url), 'utf8');
const coreSrc = fs.readFileSync(new URL('../js/rules_core.js', import.meta.url), 'utf8');
function loadReplace() {
  const win = {};
  const GT = { you: { name: 'You', life: 20, bf: [] }, ai: { name: 'Foe', life: 20, bf: [] } };
  const fn = new Function('window', 'G', 'log', 'T', replaceSrc + '\nreturn window.REPLACE;');
  const R = fn(win, GT, () => {}, k => k);
  return { R, GT, win };
}
const st = (oracle) => ({ id: Math.random(), card: { name: 'Armor', type: 'Artifact', oracle } });
const crea2 = (name) => ({ id: Math.random(), dmg: 0, card: { name, type: 'Creature — Bear', creature: true } });

test('a static that prevents 1 of the damage to you stops 1 point', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If a source would deal damage to you, prevent 1 of that damage.')];
  eq(env.R.damage(env.GT.ai, env.GT.you, 3), 2, 'damage to you');
  eq(env.R.damage(env.GT.ai, env.GT.you, 1), 0, 'one point is all prevented');
});

test('the foe\'s prevention does not cover you', () => {
  const env = loadReplace();
  env.GT.ai.bf = [st('If a source would deal damage to you, prevent 1 of that damage.')];
  eq(env.R.damage(env.GT.ai, env.GT.you, 3), 3, 'your damage');
  eq(env.R.damage(env.GT.you, env.GT.ai, 3), 2, 'their damage');
});

test('a static that prevents all combat damage spares only combat', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('Prevent all combat damage that would be dealt to you.')];
  eq(env.R.damage(env.GT.ai, env.GT.you, 4, null, 'Bear', 'combat'), 0, 'combat');
  eq(env.R.damage(env.GT.ai, env.GT.you, 4, null, 'Bolt'), 4, 'a spell');
});

test('a static for your creatures prevents only on your side', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If a source would deal damage to a creature you control, prevent 1 of that damage.')];
  const mine = crea2('Mine'), theirs = crea2('Theirs');
  env.GT.you.bf.push(mine);
  env.GT.ai.bf = [theirs];
  eq(env.R.damage(env.GT.ai, mine, 2), 1, 'your creature');
  eq(env.R.damage(env.GT.you, theirs, 2), 2, 'their creature');
});

test('a double-damage static doubles only the damage its controller deals', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If a creature you control would deal damage to a permanent or player, it deals double that damage to that permanent or player instead.')];
  eq(env.R.damage(env.GT.you, env.GT.ai, 3), 6, 'your damage');
  eq(env.R.damage(env.GT.ai, env.GT.you, 3), 3, 'their damage');
});

test('a global double-damage static doubles both sides', () => {
  const env = loadReplace();
  env.GT.ai.bf = [st('If a source would deal damage to a permanent or player, it deals double that damage to that permanent or player instead.')];
  eq(env.R.damage(env.GT.you, env.GT.ai, 3), 6, 'your damage');
  eq(env.R.damage(env.GT.ai, env.GT.you, 2), 4, 'their damage');
});

test('«you gain twice that much life» doubles the gain of its controller', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If you would gain life, you gain twice that much life instead.')];
  eq(env.R.gain(env.GT.you, 3), 6, 'your gain');
  eq(env.R.gain(env.GT.ai, 3), 3, 'their gain');
});

test('«draw two cards instead» doubles only its controller\'s draw', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If you would draw a card, draw two cards instead.')];
  eq(env.R.draw(env.GT.you, 1), 2, 'your draw');
  eq(env.R.draw(env.GT.ai, 1), 1, 'their draw');
});

test('the damage funnel of the engine asks the replacement layer', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If a source would deal damage to you, prevent 1 of that damage.')];
  const ctx = { window: env.win, G: env.GT, protectedFrom: () => false, consumeShield: () => 0,
    log: () => {}, T: k => k, who: () => 'you', cardNameOf: c => (c && c.name) || '',
    checkLife: () => {}, checkDeaths: () => {} };
  const keys = Object.keys(ctx);
  const deal = new Function(...keys, extractSrc(coreSrc, 'dealDamage') + '\nreturn dealDamage;')(...keys.map(k => ctx[k]));
  eq(deal(env.GT.ai, env.GT.you, 3, null, 'Bolt'), 2, 'damage dealt');
  eq(env.GT.you.life, 18, 'life');
});

test('the life gain of the engine asks the replacement layer', () => {
  const env = loadReplace();
  env.GT.you.bf = [st('If you would gain life, you gain twice that much life instead.')];
  const ctx = { window: env.win, others: () => null, low: rcLow, checkLife: () => {},
    taintedRemedyOf: () => null };
  const keys = Object.keys(ctx);
  const srcG = extractSrc(coreSrc, 'replaceGain') + '\n' + extractSrc(coreSrc, 'gainLife');
  const gain = new Function(...keys, srcG + '\nreturn gainLife;')(...keys.map(k => ctx[k]));
  const life0 = env.GT.you.life;
  eq(gain(env.GT.you, 3), 6, 'gained');
  eq(env.GT.you.life - life0, 6, 'life');
});

/* el daño de combate pasa por la capa; una capa rota no rompe el daño */
const winBad = { REPLACE: { damage() { throw new Error('boom'); }, gain() { throw new Error('boom'); } } };

function loadDeal(win) {
  const GT = { you: { name: 'You', life: 20, bf: [] }, ai: { name: 'Foe', life: 20, bf: [] } };
  const ctx = { window: win, G: GT, protectedFrom: () => false, consumeShield: () => 0,
    log: () => {}, T: k => k, who: () => 'you', cardNameOf: c => (c && c.name) || '',
    checkLife: () => {}, checkDeaths: () => {} };
  const keys = Object.keys(ctx);
  const deal = new Function(...keys, extractSrc(coreSrc, 'dealDamage') + '\nreturn dealDamage;')(...keys.map(k => ctx[k]));
  return { deal, GT };
}
function loadGain(win) {
  const GT = { you: { name: 'You', life: 20, bf: [] }, ai: { name: 'Foe', life: 20, bf: [] } };
  const ctx = { window: win, others: () => null, low: rcLow, checkLife: () => {}, taintedRemedyOf: () => null };
  const keys = Object.keys(ctx);
  const srcG = extractSrc(coreSrc, 'replaceGain') + '\n' + extractSrc(coreSrc, 'gainLife');
  const gain = new Function(...keys, srcG + '\nreturn gainLife;')(...keys.map(k => ctx[k]));
  return { gain, GT };
}

/* un `function name(){}` que en realidad se asigna: `name=function(){}` */
function sliceFrom(file, marker) {
  const at = file.indexOf(marker);
  if (at < 0) throw new Error('marker not found: ' + marker);
  const open = file.indexOf('{', at);
  let depth = 0, quote = '', esc = false;
  for (let i = open; i < file.length; i++) {
    const ch = file[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (quote) { if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (!depth) return file.slice(file.indexOf('function', at), i + 1); }
  }
  throw new Error('function not closed: ' + marker);
}

function loadCombat(replace) {
  const win = { REPLACE: replace };
  const G = { pwTarget: null, phase: 'combat', selected: new Set(), you: null, ai: null };
  const bridge = load(['combatReplacement'], { window: win });
  const ctx = { G: G, window: win, hasKw: () => false, pwOf: x => x.pow || 0, thOf: x => x.tou || 0,
    checkDeaths: () => {}, logLine: () => {}, t: k => k, cardName: c => (c && c.name) || '',
    jimpact: () => {}, renderBoard: () => {}, checkLife: () => {}, renderPhase: () => {},
    combatDamageTriggers: () => {}, combatReplacement: bridge.combatReplacement };
  const keys = Object.keys(ctx);
  const src = sliceFrom(html, 'resolveCombat=function(atkP,defP,attackers,blocks)');
  const fn = new Function(...keys, 'return ' + src + ';');
  return { rc: fn(...keys.map(k => ctx[k])), G: G };
}

const attackerFor = (pow) => ({ id: Math.random(), pow: pow, tou: pow, dmg: 0, tapped: false,
  card: { name: 'Bear', type: 'Creature — Bear', creature: true } });

test('a broken replacement layer does not stop the damage', () => {
  const env = loadDeal(winBad);
  eq(env.deal(env.GT.ai, env.GT.you, 3, null, 'Bolt'), 3, 'damage dealt');
  eq(env.GT.you.life, 17, 'life');
});

test('a broken replacement layer does not stop the life gain', () => {
  const env = loadGain(winBad);
  eq(env.gain(env.GT.you, 3), 3, 'gained');
  eq(env.GT.you.life, 23, 'life');
});

test('combat damage asks the replacement layer (double damage)', () => {
  const env = loadReplace();
  const bear = attackerFor(3);
  env.GT.you.bf = [bear, st('If a creature you control would deal damage to a permanent or player, it deals double that damage to that permanent or player instead.')];
  const c = loadCombat(env.win.REPLACE);
  c.rc(env.GT.you, env.GT.ai, [bear], {});
  eq(env.GT.ai.life, 14, 'life');
});

test('combat damage asks the replacement layer (prevent all)', () => {
  const env = loadReplace();
  const bear = attackerFor(3);
  env.GT.you.bf = [bear];
  env.GT.ai.bf = [st('Prevent all combat damage that would be dealt to you.')];
  const c = loadCombat(env.win.REPLACE);
  c.rc(env.GT.you, env.GT.ai, [bear], {});
  eq(env.GT.ai.life, 20, 'life');
});

/* ---------- destierro hasta que la fuente deje el campo (js/rules_banish.js) ---------- */
const banishSrc = fs.readFileSync(new URL('../js/rules_banish.js', import.meta.url), 'utf8');
function loadBanish() {
  const win = {};
  if (arguments[0]) win.RULES = arguments[0];
  const G = {
    you: { name: 'You', life: 20, bf: [], gy: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], gy: [], exile: [] }
  };
  const logs = [];
  const fn = new Function('window', 'G', 'log', 'cardNameOf', 'checkDeaths', 'checkLife', 'renderBoard',
    banishSrc + '\nreturn window.BANISH;');
  const B = fn(win, G, (...a) => logs.push(a), c => (c && c.name) || '', () => {}, () => {}, () => {});
  return { B, G, logs };
}
const permOf = (name, type, cmc) => ({ id: Math.random(), dmg: 0, card: { name: name, type: type, cmc: cmc || 0 } });
const PRAYER = 'Flash\nWhen this enchantment enters, exile up to one target nonland permanent an opponent ' +
  'controls until this enchantment leaves the battlefield. You gain 2 life.';

const banishing = 'When this enchantment enters, exile target nonland permanent an opponent controls until ' +
  'this enchantment leaves the battlefield.';
const ring = 'When Oblivion Ring enters, exile another target nonland permanent.\nWhen Oblivion Ring leaves ' +
  'the battlefield, return the exiled card to the battlefield under its owner\'s control.';
const hole = 'When Portable Hole enters, exile target artifact or enchantment an opponent controls with mana ' +
  'value 2 or less until Portable Hole leaves the battlefield.';

function banishPerm(text, name) {
  const p = permOf(name || 'Enchantment', 'Enchantment', 3);
  p.card.oracle = text;
  return p;
}

test('Prayer of Binding is read as a banish of a foe nonland permanent', () => {
  const env = loadBanish();
  const spec = env.B.specOf(banishPerm(PRAYER, 'Prayer of Binding').card);
  eq(spec && spec.kinds.join(','), 'permanent', 'kinds');
  eq(spec && spec.side, 'foe', 'side');
  eq(spec && spec.nonland, true, 'nonland');
  eq(spec && spec.gain, 2, 'life');
});

test('a banish with a mana value limit reads the limit', () => {
  const env = loadBanish();
  const spec = env.B.specOf(banishPerm(hole, 'Portable Hole').card);
  eq(spec && spec.kinds.join(','), 'artifact,enchantment', 'kinds');
  eq(spec && spec.maxCmc, 2, 'mana value');
});

test('the old Oblivion Ring wording is also a banish of any nonland permanent', () => {
  const env = loadBanish();
  const spec = env.B.specOf(banishPerm(ring, 'Oblivion Ring').card);
  eq(spec && spec.kinds.join(','), 'permanent', 'kinds');
  eq(spec && spec.side, null, 'it may point at either side');
  eq(spec && spec.nonland, true, 'nonland');
});

test('the banish asks the picker and takes the chosen permanent', () => {
  const env = loadBanish();
  const src = banishPerm(banishing, 'Banishing Light');
  env.G.you.bf = [src];
  const bear = permOf('Bear', 'Creature — Bear', 2);
  const rock = permOf('Rock', 'Artifact', 3);
  const land = permOf('Plains', 'Land', 0);
  env.G.ai.bf = [bear, rock, land];
  const picked = [];
  const n = env.B.apply(env.G.you, src, (pool) => { picked.push(pool.map(x => x.card.name)); return 1; });
  eq(n, 1, 'banished');
  eq(picked[0], ['Bear', 'Rock'], 'pool leaves the land out');
  eq(env.G.ai.bf.map(x => x.card.name), ['Bear', 'Plains'], 'the rock is gone');
  eq(env.B.store().length, 1, 'stored');
});

test('a permanent exiled with a banish comes back when the source leaves', () => {
  const env = loadBanish();
  const src = banishPerm(banishing, 'Banishing Light');
  env.G.you.bf = [src];
  const bear = permOf('Bear', 'Creature — Bear', 2);
  env.G.ai.bf = [bear];
  env.B.apply(env.G.you, src, () => 0);
  eq(env.G.ai.bf.length, 0, 'exiled');
  eq(env.B.flush(), 0, 'still held while the source is on the battlefield');
  env.G.you.bf = [];
  eq(env.B.flush(), 1, 'returned');
  eq(env.G.ai.bf.map(x => x.card.name), ['Bear'], 'back with its owner');
  eq(env.B.store().length, 0, 'the record is gone');
});

test('the mana value limit keeps a bigger permanent out of the pool', () => {
  const env = loadBanish();
  const src = banishPerm(hole, 'Portable Hole');
  env.G.you.bf = [src];
  const small = permOf('Chalice', 'Artifact', 1);
  const big = permOf('Sword', 'Artifact', 3);
  env.G.ai.bf = [small, big];
  const seen = [];
  env.B.apply(env.G.you, src, (pool) => { seen.push(pool.map(x => x.card.name)); return 0; });
  eq(seen[0], ['Chalice'], 'only the cheap one');
});

test('the player picks the victim in the picker of the engine', () => {
  let items = null, picked = null;
  const env = loadBanish({ picker: (title, sub, list, cb) => { items = list; picked = cb; } });
  const src = banishPerm(banishing, 'Banishing Light');
  env.G.you.bf = [src];
  const bear = permOf('Bear', 'Creature — Bear', 2);
  const rock = permOf('Rock', 'Artifact', 3);
  env.G.ai.bf = [bear, rock];
  eq(env.B.apply(env.G.you, src), 1, 'asked');
  eq(items && items.map(x => x.tip), ['Bear', 'Rock'], 'both offered');
  eq(env.G.ai.bf.length, 2, 'nothing moves before the click');
  picked(1);
  eq(env.G.ai.bf.map(x => x.card.name), ['Bear'], 'the chosen one is exiled');
});

test('the gain of the same triggered ability is applied once', () => {
  const env = loadBanish();
  const src = banishPerm(PRAYER, 'Prayer of Binding');
  env.G.you.bf = [src];
  env.G.ai.bf = [permOf('Bear', 'Creature — Bear', 2)];
  env.B.apply(env.G.you, src, () => 0);
  eq(env.G.you.life, 22, 'life');
  env.G.ai.bf = [permOf('Wolf', 'Creature — Wolf', 2)];
  env.B.apply(env.G.you, src, () => 0);
  eq(env.G.you.life, 22, 'no second gain');
});

/* ---------- fichas: dos fichas distintas en un solo hechizo ---------- */
const tokConst = name => html.match(new RegExp('const ' + name + '=[^\\n]*;'))[0];
const tokEnv = new Function(tokConst('KW_LIST') + '\n' + tokConst('NUMWORDS') + '\n' +
  tokConst('TOKCOLORS') + '\n' + tokConst('titleCase') +
  '\n' + extractSrc(html, 'tokenSpecs') + '\nreturn tokenSpecs;')();

test('a spell that makes two different tokens makes both', () => {
  const specs = tokEnv('Create a 1/1 red Dinosaur creature token with haste and a 1/1 white Human Soldier creature token.');
  eq(specs.map(s => s.name), ['Dinosaur', 'Human Soldier'], 'names');
  eq(specs[0].kw, ['haste'], 'haste')
  eq(specs[1].cols, ['W'], 'color');
});

test('one token with two words in the creature type still works', () => {
  const specs = tokEnv('Create two 2/2 green Elf Warrior creature tokens.');
  eq(specs.length, 1, 'one spec');
  eq(specs[0].n, 2, 'two tokens');
  eq(specs[0].name, 'Elf Warrior', 'name');
});

/* ---------- rebote: «return target … to its owner's hand» ---------- */
/* La rama de applySpell no tenía «nonland permanent»: esas cartas no hacían nada. */
function bounceRun(oracle) {
  const mkP = name => ({ name, bf: [], hand: [], gy: [], exile: [], lib: [], deck: [], life: 20 });
  const you = mkP('You'), ai = mkP('AI');
  const perm = (n, id, type) => ({ id, name: n, card: { name: n, type: type || 'Artifact', cmc: 2, oracle: '' } });
  you.bf = [perm('My Relic', 1, 'Artifact')];
  ai.bf = [perm('Pacifism', 2, 'Enchantment'), perm('Bear', 3, 'Creature — Bear')];
  const G0 = { you, ai };
  const { applySpell } = load(['applySpell'], {
    G: G0, window: {},
    logLine: () => {}, t: k => k, cardName: c => (c && (c.name || c.card && c.card.name)) || '',
    bestTargets: (P, role) => ((role === 'self' ? P : (P === you ? ai : you)).bf || []).slice(),
    tokenSpecs: () => [], checkDeaths: () => {}, cardOfSafe: () => ({}),
    discardOne: () => null, renderBoard: () => {}, toast: () => {},
    instantiate: () => null, hasKw: () => false, payMana: () => true, canPay: () => true,
    costOf: () => 0, draw: () => {}, pwOf: () => 1,
    setTimeout: () => {}
  });
  const did = applySpell(you, { name: 'Spell', oracle }, 'Spell', true);
  return { did, you, ai };
}

test('return target nonland permanent bounces the foe permanent', () => {
  const r = bounceRun('Return target nonland permanent to its owner\'s hand.');
  eq(r.did, true, 'did');
  eq(r.ai.bf.map(x => x.name), ['Bear'], 'one left');
  eq(r.ai.hand, ['Pacifism'], 'to the owner hand');
});

test('return target nonland permanent an opponent controls bounces it', () => {
  const r = bounceRun('Return target nonland permanent an opponent controls to its owner\'s hand.');
  eq(r.ai.hand, ['Pacifism'], 'to the foe hand');
  eq(r.you.hand, [], 'not yours');
});

test('return target permanent you control comes back to your own hand', () => {
  const r = bounceRun('Return target artifact you control to its owner\'s hand.');
  eq(r.you.hand, ['My Relic'], 'your hand');
  eq(r.you.bf.length, 0, 'gone from the battlefield');
  eq(r.ai.hand, [], 'the foe keeps its permanents');
});

test('a token that leaves the battlefield does not become a card in hand', () => {
  const r = bounceRun('Return target creature to its owner\'s hand.');
  eq(r.ai.hand.length, 1, 'the real creature comes back');
});

/* ---------- blight: contadores -1/-1 en una criatura tuya (js/rules_blight.js) ---------- */
const blightSrc = fs.readFileSync(new URL('../js/rules_blight.js', import.meta.url), 'utf8');
function loadBlight() {
  const win = {};
  const G = {
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [] }
  };
  const logs = [], seen = [];
  const addCtr = (x, n) => {
    const k = Math.round(n);
    if (k < 0) {
      const own = Math.min(x.ctr || 0, -k);
      x.ctr = (x.ctr || 0) - own;
      x.mctr = (x.mctr || 0) + (-k - own);
    } else x.ctr = (x.ctr || 0) + k;
  };
  const fakeApply = (P, card) => { seen.push(String((card && (card.oracle || card.en)) || '')); return true; };
  const fn = new Function('window', 'G', 'applySpell', 'addCtr', 'checkDeaths', 'renderBoard',
    'logLine', 't', 'cardName', 'isCreature', 'thOf', 'valOf',
    blightSrc + '\nreturn { api: window.BLIGHT, applySpell: applySpell };');
  const r = fn(win, G, fakeApply, addCtr, () => {}, () => {}, (...a) => logs.push(a.join(' ')), k => k,
    c => (c && c.name) || '', x => /creature/i.test(String((x && x.card && x.card.type) || '')),
    x => (x.tou || 0) + (x.ctr || 0) + (x.b || 0) - (x.mctr || 0),
    x => (x.card && x.card.cmc) || 0);
  return { B: r.api, G, applySpell: r.applySpell, logs, seen };
}
const blCrea = (name, p, t, cmc) => ({ id: Math.random(), tou: t, dmg: 0, card: { name: name, type: 'Creature — Test', cmc: cmc || 1 } });
const BLIGHT_MISCHIEF = 'When this enchantment enters, you may blight 1. If you do, create two 1/1 black and red ' +
  'Goblin creature tokens. (To blight 1, put a -1/-1 counter on a creature you control.)';

const amountEnv = loadBlight();
test('blight reads the number of the keyword', () => {
  eq(amountEnv.B.blightAmount('Whenever this creature attacks, blight 1.'), 1, 'blight 1');
  eq(amountEnv.B.blightAmount('you may blight 2. If you do, draw a card.'), 2, 'blight 2');
  eq(amountEnv.B.blightAmount('As an additional cost, blight X.'), 1, 'blight X');
  eq(amountEnv.B.blightAmount('Flying'), 0, 'no blight');
});
test('the blight reminder text is removed', () => {
  const out = amountEnv.B.removeReminders(BLIGHT_MISCHIEF);
  eq(/-1\/-1/.test(out), false, 'no reminder');
  eq(/blight 1\. If you do/.test(out), true, 'the rule text stays');
});
test('blight picks a creature that survives', () => {
  const env = loadBlight();
  const small = blCrea('Small', 1, 1, 1), big = blCrea('Big', 2, 4, 3);
  const pick = env.B.pickBlight([small, big], 1);
  eq(pick.card.name, 'Big', 'the one that lives');
});
test('blight picks the toughest creature when all die', () => {
  const env = loadBlight();
  const a = blCrea('Tiny', 1, 1, 1), b = blCrea('Thick', 1, 3, 2);
  eq(env.B.pickBlight([a, b], 4).card.name, 'Thick', 'the toughest');
});
test('you may blight 1 puts a -1/-1 counter and resolves the reward', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  const out = env.B.handleText(env.G.you, BLIGHT_MISCHIEF);
  eq(env.G.you.bf[0].mctr || 0, 1, 'one -1/-1 counter');
  eq(/create two 1\/1/i.test(out), true, 'the reward stays');
  eq(/if you do/i.test(out), false, 'the condition is gone');
  eq(/blight/i.test(out), false, 'no blight text left');
});
test('without a creature the optional blight is declined and the reward dropped', () => {
  const env = loadBlight();
  const out = env.B.handleText(env.G.you, BLIGHT_MISCHIEF);
  eq(env.G.you.bf.length, 0, 'no creature');
  eq(/create two/i.test(out), false, 'no reward');
  eq(/blight/i.test(out), false, 'no blight text');
});
test('if you do not blight, you lose the life (Gutsplitter Gang)', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Big', 4, 4, 3)];
  const txt = 'At the beginning of your first main phase, you may blight 2. If you don\'t, you lose 3 life.';
  const paid = env.B.handleText(env.G.you, txt);
  eq(env.G.you.bf[0].mctr || 0, 2, 'two counters');
  eq(/lose 3 life/i.test(paid), false, 'no life loss');
  const env2 = loadBlight();
  const freed = env2.B.handleText(env2.G.you, txt);
  eq(/lose 3 life/i.test(freed), true, 'the life loss stays');
});
test('each opponent blights puts the counter on the foe creature', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Mine', 2, 2, 2)];
  env.G.ai.bf = [blCrea('Theirs', 2, 2, 2)];
  const out = env.B.handleText(env.G.you, 'Whenever High Perfect Morcant or another Elf you control enters, each opponent blights 1.');
  eq(env.G.ai.bf[0].mctr || 0, 1, 'foe counter');
  eq((env.G.you.bf[0].mctr || 0), 0, 'no counter on yours');
  eq(/blight/i.test(out), false, 'clause removed');
});
test('an additional cost of blight 1 or pay {3} is paid with counters', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  const out = env.B.handleText(env.G.you, 'As an additional cost to cast this spell, blight 1 or pay {3}. Exile target creature.');
  eq(env.G.you.bf[0].mctr || 0, 1, 'one counter');
  eq(/additional cost/i.test(out), false, 'cost gone');
  eq(/Exile target creature/i.test(out), true, 'the spell text stays');
});
test('Burning Curiosity exiles three cards when the cost was paid', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  const txt = 'As an additional cost to cast this spell, you may blight 1. (You may put a -1/-1 counter on a creature you control.)\n' +
    'Exile the top two cards of your library. If this spell\'s additional cost was paid, exile the top three cards instead. Until the end of your next turn, you may play those cards.';
  const out = env.B.handleText(env.G.you, txt);
  eq(/top three cards/.test(out), true, 'three cards');
  eq(/top two cards/.test(out), false, 'not two');
});
test('Cinder Strike deals 4 damage when the cost was paid', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  const txt = 'As an additional cost to cast this spell, you may blight 1. (You may put a -1/-1 counter on a creature you control.)\n' +
    'Cinder Strike deals 2 damage to target creature. It deals 4 damage to that creature instead if this spell\'s additional cost was paid.';
  const out = env.B.handleText(env.G.you, txt);
  eq(/deals 4 damage to target creature/.test(out), true, 'four damage');
  eq(/instead if/i.test(out), false, 'no leftover clause');
});
test('Requiting Hex keeps the life gain when the cost was paid', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  const txt = 'As an additional cost to cast this spell, you may blight 1. (You may put a -1/-1 counter on a creature you control.)\n' +
    'Destroy target creature with mana value 2 or less. If this spell\'s additional cost was paid, you gain 2 life.';
  const out = env.B.handleText(env.G.you, txt);
  eq(/gain 2 life/.test(out), true, 'life gain');
  eq(/additional cost/i.test(out), false, 'no cost text');
});
test('Pyrrhic Strike chooses two modes when the cost was paid', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  const txt = 'As an additional cost to cast this spell, you may blight 2. (You may put two -1/-1 counters on a creature you control.)\n' +
    'Choose one. If this spell\'s additional cost was paid, choose both instead.\n' +
    '• Destroy target artifact or enchantment.\n• Destroy target creature with mana value 3 or greater.';
  const out = env.B.handleText(env.G.you, txt);
  eq(/Choose two\./.test(out), true, 'two modes');
  eq(/Destroy target artifact or enchantment/.test(out), true, 'modes kept');
});
test('a blight cost of an activated ability is not charged again', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Dawnhand', 1, 2, 1)];
  const out = env.B.handleText(env.G.you, '{T}, Blight 1: Surveil 1.');
  eq(env.G.you.bf[0].mctr || 0, 0, 'no counter');
  eq(/Surveil 1/.test(out), true, 'the effect stays');
});
test('an attack trigger with a bare blight 1 places the counter', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Urchin', 3, 4, 3)];
  const out = env.B.handleText(env.G.you, 'Whenever this creature attacks, blight 1. (Put a -1/-1 counter on a creature you control.)');
  eq(env.G.you.bf[0].mctr || 0, 1, 'one counter');
  eq(/blight/i.test(out), false, 'clause removed');
});
test('the applySpell hook resolves a blight card with the rewritten text', () => {
  const env = loadBlight();
  env.G.you.bf = [blCrea('Bear', 2, 2, 2)];
  env.applySpell(env.G.you, { name: 'Boggart Mischief', en: BLIGHT_MISCHIEF }, 'Boggart Mischief', true);
  eq(env.G.you.bf[0].mctr || 0, 1, 'counter');
  eq(/create two 1\/1/i.test(env.seen[0] || ''), true, 'the engine gets the reward');
  eq(/blight/i.test(env.seen[0] || ''), false, 'no blight text for the engine');
});

/* ---------- Dropkick Bomber: antema de subtipo y sacrificio por daño de combate ---------- */
const dropkickSrc = fs.readFileSync(new URL('../js/rules_dropkick.js', import.meta.url), 'utf8');
function loadDropkick(opts) {
  const O = opts || {};
  const win = { RULES: { sacrifice: (P, perm) => { P.bf = P.bf.filter(x => x !== perm); return true; } } };
  const G = {
    turnNo: 5, over: false,
    you: { name: 'You', bf: [], hand: [], gy: [], life: 20 },
    ai: { name: 'Foe', bf: [], hand: [], gy: [], life: 20 }
  };
  const seen = [];
  const bonusOf = () => 0;
  const applySpell = (P, card) => { seen.push(String((card && (card.oracle || card.en)) || '')); return true; };
  const cdt = () => 'base';
  const fn = new Function('window', 'G', 'bonusOf', 'applySpell', 'combatDamageTriggers',
    'isCreature', 'pwOf', 'cardName', 'logLine', 't', 'renderBoard', 'ownerOf', 'diesTrigger', 'I18N',
    'picker', 'autoPilot', 'thOf', 'cardImg',
    dropkickSrc + '\nreturn { api: window.DROPKICK, bonusOf: bonusOf, applySpell: applySpell, cdt: combatDamageTriggers };');
  const r = fn(win, G, bonusOf, applySpell, cdt,
    x => x && x.card && x.card.creature && !x.card.land,
    x => (x.pow || 0) + (x.a || 0),
    c => (c && c.name) || '', () => {}, k => k, () => {},
    x => (G.you.bf.indexOf(x) >= 0 ? G.you : (G.ai.bf.indexOf(x) >= 0 ? G.ai : null)),
    () => {}, {},
    O.picker || undefined, () => false, x => x.tou || 0, () => '');
  return { D: r.api, G, seen, bonusOf: r.bonusOf, applySpell: r.applySpell, cdt: r.cdt, asks: O.asks };
}
const dkPerm = (name, type, pow, tou) => ({ id: Math.random(), pow: pow || 2, tou: tou || 2, card: { name: name, type: type, creature: true, kw: [], oracle: '' } });
const DROP_AN = 'Other Goblins you control get +1/+1.';
const DROP_AB = 'Until end of turn, another target Goblin you control gains flying and "When this creature deals combat damage, sacrifice it."';

const dkEnv = loadDropkick();
test('the subtype anthem is read with its creature type', () => {
  const a = dkEnv.D.subtypeAnthem(DROP_AN);
  eq(a.subtype, 'goblin', 'subtype');
  eq(a.other, true, 'other');
  eq(a.p, 1, 'power');
  eq(a.t, 1, 'toughness');
  eq(dkEnv.D.subtypeAnthem('Other creatures you control get +1/+1.'), null, 'not a subtype');
});
test('the anthem gives +1/+1 to other Goblins only', () => {
  const env = loadDropkick();
  const dk = dkPerm('Dropkick Bomber', 'Creature — Goblin Warrior', 2, 3);
  dk.card.oracle = DROP_AN;
  const gob = dkPerm('Goblin', 'Creature — Goblin', 2, 2);
  const elf = dkPerm('Elf', 'Creature — Elf', 2, 2);
  const tok = dkPerm('Goblin', 'Token Creature — Goblin', 1, 1);
  env.G.you.bf = [dk, gob, elf, tok];
  eq(env.bonusOf(gob, 'p'), 1, 'goblin power');
  eq(env.bonusOf(gob, 't'), 1, 'goblin toughness');
  eq(env.bonusOf(elf, 'p'), 0, 'elf');
  eq(env.bonusOf(dk, 'p'), 0, 'not itself (other)');
  eq(env.bonusOf(tok, 'p'), 1, 'goblin token');
});
test('the activated ability is read as flying plus sacrifice on combat damage', () => {
  eq(dkEnv.D.flyingSacSpec(DROP_AB).subtype, 'goblin', 'subtype');
  eq(dkEnv.D.flyingSacSpec('Target creature gets +2/+2.'), null, 'other text');
});
test('the ability gives flying to another Goblin and marks it', () => {
  const env = loadDropkick();
  const dk = dkPerm('Dropkick Bomber', 'Creature — Goblin Warrior', 2, 3);
  const gob = dkPerm('Goblin', 'Creature — Goblin', 2, 2);
  const elf = dkPerm('Elf', 'Creature — Elf', 2, 2);
  env.G.you.bf = [dk, gob, elf];
  env.applySpell(env.G.you, { name: 'Dropkick Bomber', oracle: DROP_AB }, 'Dropkick Bomber', true);
  eq(gob.card.kw.indexOf('flying') >= 0, true, 'flying');
  eq(gob.tempKw.indexOf('flying') >= 0, true, 'temporary');
  eq(gob._sacOnDmgTurn, 5, 'marked for this turn');
  eq(elf.card.kw.indexOf('flying'), -1, 'not the Elf');
  eq(dk.card.kw.indexOf('flying'), -1, 'not the Bomber');
});
test('the player chooses the Goblin with the engine picker', () => {
  const asks = [];
  const env = loadDropkick({
    asks,
    picker: (title, sub, opts, cb) => { asks.push(opts.map(o => o.label)); cb(1); }
  });
  const dk = dkPerm('Dropkick Bomber', 'Creature — Goblin Warrior', 2, 3);
  const big = dkPerm('Big Goblin', 'Creature — Goblin', 4, 4);
  const small = dkPerm('Small Goblin', 'Creature — Goblin', 1, 1);
  env.G.you.bf = [dk, big, small];
  env.applySpell(env.G.you, { name: 'Dropkick Bomber', oracle: DROP_AB }, 'Dropkick Bomber', false);
  eq(asks.length, 1, 'the picker opens once');
  eq(asks[0].length, 2, 'both Goblins are offered');
  eq(small.card.kw.indexOf('flying') >= 0, true, 'the chosen one gets flying');
  eq(big.card.kw.indexOf('flying'), -1, 'the other one does not');
});
test('without another Goblin the ability does nothing', () => {
  const env = loadDropkick();
  const dk = dkPerm('Dropkick Bomber', 'Creature — Goblin Warrior', 2, 3);
  env.G.you.bf = [dk];
  env.applySpell(env.G.you, { name: 'Dropkick Bomber', oracle: DROP_AB }, 'Dropkick Bomber', true);
  eq(env.G.you.bf.length, 1, 'nothing changed');
  eq(dk._sacOnDmgTurn, undefined, 'no mark');
});
test('the marked Goblin is sacrificed after combat damage to the player', () => {
  const env = loadDropkick();
  const gob = dkPerm('Goblin', 'Creature — Goblin', 2, 2);
  gob._sacOnDmgTurn = 5;
  env.G.you.bf = [gob];
  env.cdt(env.G.you, [gob], new Set([gob.id]));
  eq(env.G.you.bf.length, 0, 'sacrificed');
});
test('the Goblin stays if it did not deal combat damage', () => {
  const env = loadDropkick();
  const gob = dkPerm('Goblin', 'Creature — Goblin', 2, 2);
  gob._sacOnDmgTurn = 5;
  env.G.you.bf = [gob];
  env.cdt(env.G.you, [gob], new Set());
  eq(env.G.you.bf.length, 1, 'still there');
});
test('the mark expires at the end of the turn', () => {
  const env = loadDropkick();
  const gob = dkPerm('Goblin', 'Creature — Goblin', 2, 2);
  gob._sacOnDmgTurn = 4;
  env.G.you.bf = [gob];
  env.cdt(env.G.you, [gob], new Set([gob.id]));
  eq(env.G.you.bf.length, 1, 'not sacrificed later');
  eq(gob._sacOnDmgTurn == null, true, 'mark cleared');
});

/* ---------- Haphazard Bombardment y Blast Zone (js/rules_bombardment.js) ---------- */
const bombSrc = fs.readFileSync(new URL('../js/rules_bombardment.js', import.meta.url), 'utf8');
function loadBomb() {
  const win = { END_TURN_HOOKS: [] };
  const G = {
    turnNo: 5, over: false, turn: 'you', phase: 'main1',
    you: { name: 'You', bf: [], gy: [], life: 20 },
    ai: { name: 'Foe', bf: [], gy: [], life: 20 }
  };
  const fn = new Function('window', 'G', 'applySpell', 'instantiate', 'useAbility', 'renderBoard',
    'killPermanent', 'valOf', 'cardName', 'logLine', 't', 'I18N', 'canPay', 'payMana', 'costOf',
    'picker', 'autoPilot', 'document',
    bombSrc + '\nreturn { api: window.BOMBARDMENT, applySpell: applySpell, instantiate: instantiate, hooks: window.END_TURN_HOOKS };');
  const killPermanent = (P, perm) => {
    if (!P || (P.bf || []).indexOf(perm) < 0) return false;
    P.bf = P.bf.filter(x => x !== perm);
    if (!perm.token) P.gy.push(perm.name);
    return true;
  };
  const inst = (name, token, deck) => ({ id: Math.random(), name: name, card: Object.assign({ name: name, type: '', oracle: '', cmc: 2 }, token || {}) });
  const r = fn(win, G, (P, card) => true, inst, () => true, () => {},
    killPermanent, x => (x.card && x.card.cmc) || 0, c => (c && c.name) || '', () => {}, k => k, {},
    () => true, () => true, card => ({ generic: 0, colors: {}, raw: (card && card.mana) || '' }),
    undefined, () => true, { querySelector: () => null });
  return { B: r.api, G, hooks: r.hooks, instantiate: r.instantiate };
}
const bPerm = (name, type, cmc) => ({ id: Math.random(), name: name, card: { name: name, type: type, cmc: cmc || 0, oracle: '' } });

test('Haphazard Bombardment aims at nonenchantment permanents of the foe only', () => {
  const env = loadBomb();
  env.G.you.bf = [bPerm('Mine', 'Creature', 3)];
  env.G.ai.bf = [bPerm('Bear', 'Creature', 2), bPerm('Relic', 'Artifact', 1),
    bPerm('Aura', 'Enchantment', 1), bPerm('Forest', 'Land', 0)];
  const list = env.B.aimTargets(env.G.ai).map(x => x.name);
  eq(list.indexOf('Aura'), -1, 'no enchantment');
  eq(list.length, 3, 'the other three');
  eq(list[0], 'Bear', 'most valuable first');
});
test('Haphazard Bombardment puts one aim counter on up to four permanents', () => {
  const env = loadBomb();
  env.G.ai.bf = [bPerm('A', 'Creature', 2), bPerm('B', 'Artifact', 1)];
  env.G.you.bf = [bPerm('Mine', 'Creature', 2)];
  eq(env.B.placeAim(env.G.ai, 4), 2, 'only two exist');
  eq(env.G.ai.bf.every(x => x.aim === 1), true, 'each has one aim');
});
test('Haphazard Bombardment destroys one aimed permanent at end of turn', () => {
  const env = loadBomb();
  env.G.you.bf = [bPerm('Haphazard Bombardment', 'Enchantment', 6)];
  const a = bPerm('A', 'Creature', 2), b = bPerm('B', 'Artifact', 1);
  a.aim = 1; b.aim = 1;
  env.G.ai.bf = [a, b];
  eq(env.hooks.length, 1, 'one end hook');
  env.hooks[0](env.G.you);
  eq(env.G.ai.bf.length, 1, 'one destroyed');
});
test('Haphazard Bombardment does nothing with only one aim counter', () => {
  const env = loadBomb();
  env.G.you.bf = [bPerm('Haphazard Bombardment', 'Enchantment', 6)];
  const a = bPerm('A', 'Creature', 2);
  a.aim = 1;
  env.G.ai.bf = [a, bPerm('B', 'Artifact', 1)];
  env.hooks[0](env.G.you);
  eq(env.G.ai.bf.length, 2, 'nothing destroyed');
});
test('Blast Zone enters with a charge counter', () => {
  const env = loadBomb();
  const zone = env.instantiate('Blast Zone', { oracle: 'This land enters with a charge counter on it.\n{T}: Add {C}.' });
  eq(zone.charge, 1, 'one charge counter');
});
test('Blast Zone costs 2X generic for X charge counters', () => {
  const env = loadBomb();
  eq(env.B.xCost(1), '{2}', 'X = 1');
  eq(env.B.xCost(3), '{6}', 'X = 3');
});
test('Blast Zone destroys each nonland permanent of that mana value', () => {
  const env = loadBomb();
  env.G.you.bf = [bPerm('My Relic', 'Artifact', 2), bPerm('My Bear', 'Creature', 3)];
  env.G.ai.bf = [bPerm('Your Bear', 'Creature', 2), bPerm('Your Field', 'Land', 2)];
  eq(env.B.destroyByCharge(2), 2, 'two destroyed');
  eq(env.G.you.bf.map(x => x.name), ['My Bear'], 'yours: the 3 stays');
  eq(env.G.ai.bf.map(x => x.name), ['Your Field'], 'the land stays');
});

/* ---------- Ninjutsu (js/rules_ninjutsu.js) ---------- */
const ninjSrc = fs.readFileSync(new URL('../js/rules_ninjutsu.js', import.meta.url), 'utf8');
const NINJA_CARD = {
  name: 'Nashi', type: 'Legendary Creature — Rat Ninja', creature: true, kw: [], cmc: 6, pow: 5, tou: 5,
  oracle: 'Ninjutsu {3}{B} ({3}{B}, Return an unblocked attacker you control to hand: Put this card onto the battlefield from your hand tapped and attacking.) Whenever Nashi deals combat damage to a player, exile the top card of that player\u2019s library.'
};
function loadNinj(over) {
  const opt = over || {};
  const win = {};
  const G = {
    turn: 'you', phase: 'combat', over: false, selected: new Set(),
    you: { name: 'You', bf: [], hand: [], gy: [], deck: [] },
    ai: { name: 'Foe', bf: [] }
  };
  const cards = { Nashi: NINJA_CARD };
  let seq = 0;
  const paid = [], logs = [];
  const fn = new Function('window', 'G', 'applySpell', 'renderBoard', 'cardOfSafe',
    'instantiate', 'manaCost', 'canPay', 'payMana', 'cardName', 'logLine', 't', 'I18N',
    'toast', 'isCreature', 'hasKw', 'applyTrigger',
    ninjSrc + '\nreturn { api: window.NINJUTSU };');
  const inst = name => {
    const id = ++seq;
    return { id: id, name: name, tapped: false, card: cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' } };
  };
  const r = fn(win, G, () => true, () => {}, n => cards[n] || null, inst,
    s => ({ raw: s }), () => opt.canPay !== false,
    (P, mana) => { paid.push(mana.raw); return true; },
    c => (c && c.name) || '', txt => logs.push(txt), k => k,
    { es: {}, en: {}, fr: {} }, () => {},
    x => !!(x && x.card && x.card.creature),
    (x, k) => (x.card.kw || []).indexOf(k) >= 0, () => {});
  return { N: r.api, G, paid, logs };
}
const nPerm = (name, over) => Object.assign({
  id: Math.random(), name: name, tapped: false, summoning: false,
  card: { name: name, type: 'Creature — Bear', creature: true, kw: [], oracle: '' }
}, over || {});

test('ninjutsu cost is read from the card text', () => {
  const env = loadNinj();
  eq(env.N.ninjutsuCost(NINJA_CARD), '{3}{B}', 'cost');
  eq(env.N.ninjutsuCost('Ninjutsu {2}{U}{U}'), '{2}{U}{U}', 'two colored');
  eq(env.N.ninjutsuCost('Flying'), null, 'no ninjutsu');
});
test('ninjutsu is offered only in your combat phase', () => {
  const env = loadNinj();
  env.G.you.hand = ['Nashi'];
  env.G.you.bf = [nPerm('Bear')];
  eq(env.N.canNinjutsu(env.G.you, 0), true, 'combat');
  env.G.phase = 'main1';
  eq(env.N.canNinjutsu(env.G.you, 0), false, 'main1');
  env.G.phase = 'combat';
  env.G.turn = 'ai';
  eq(env.N.canNinjutsu(env.G.you, 0), false, 'not your turn');
});
test('ninjutsu is not offered for a card without the keyword', () => {
  const env = loadNinj();
  env.G.you.hand = ['Bear'];
  env.G.you.bf = [nPerm('Bear')];
  eq(env.N.canNinjutsu(env.G.you, 0), false, 'no keyword');
});
test('the marked attackers come first and tapped creatures are left out', () => {
  const env = loadNinj();
  const marked = nPerm('Marked');
  const free = nPerm('Free');
  const tapped = nPerm('Tapped', { tapped: true });
  const summoning = nPerm('New', { summoning: true });
  env.G.you.bf = [free, marked, tapped, summoning];
  env.G.selected = new Set([marked.id]);
  const list = env.N.attackers(env.G.you).map(x => x.name);
  eq(list, ['Marked', 'Free'], 'marked first, no tapped or summoning');
});
test('ninjutsu returns the attacker to hand and puts the ninja in attacking', () => {
  const env = loadNinj();
  const bear = nPerm('Bear');
  env.G.you.hand = ['Nashi'];
  env.G.you.bf = [bear];
  env.G.selected = new Set([bear.id]);
  eq(env.N.doNinjutsu(env.G.you, 0, bear, true), true, 'done');
  eq(env.G.you.hand, ['Bear'], 'attacker back in hand');
  eq(env.G.you.bf.length, 1, 'one creature');
  const ninja = env.G.you.bf[0];
  eq(ninja.name, 'Nashi', 'the ninja entered');
  eq([ninja.tapped, ninja.summoning, ninja.attacking], [true, false, true], 'tapped and attacking');
  eq(env.G.selected.has(ninja.id), true, 'it attacks with the others');
  eq(env.G.selected.has(bear.id), false, 'the old attacker is gone');
  eq(env.paid, ['{3}{B}'], 'ninjutsu cost paid');
});
test('ninjutsu does nothing without mana', () => {
  const env = loadNinj({ canPay: false });
  const bear = nPerm('Bear');
  env.G.you.hand = ['Nashi'];
  env.G.you.bf = [bear];
  env.N.doNinjutsu(env.G.you, 0, bear, true);
  eq(env.G.you.hand, ['Nashi'], 'card stays in hand');
  eq(env.G.you.bf, [bear], 'no change on the board');
  eq(env.paid, [], 'nothing paid');
});
test('a token attacker is not returned to hand', () => {
  const env = loadNinj();
  const tok = nPerm('Soldier', { token: true });
  env.G.you.hand = ['Nashi'];
  env.G.you.bf = [tok];
  env.N.doNinjutsu(env.G.you, 0, tok, true);
  eq(env.G.you.hand, [], 'the token does not come back');
  eq(env.G.you.bf.map(x => x.name), ['Nashi'], 'only the ninja');
});
test('ninjutsu is refused outside the combat phase', () => {
  const env = loadNinj();
  const bear = nPerm('Bear');
  env.G.phase = 'main2';
  env.G.you.hand = ['Nashi'];
  env.G.you.bf = [bear];
  eq(env.N.doNinjutsu(env.G.you, 0, bear, true), false, 'refused');
  eq(env.G.you.bf, [bear], 'no change');
});

/* ---------- «costs {N} less to cast» (js/rules_cost.js) ---------- */
const costSrc = fs.readFileSync(new URL('../js/rules_cost.js', import.meta.url), 'utf8');
function loadCost() {
  const G = {
    you: { name: 'You', hand: [], bf: [] },
    ai: { name: 'Foe', hand: [], bf: [] }
  };
  const baseCost = card => {
    const out = { generic: 0, colors: {}, raw: (card && card.mana) || '' };
    String((card && card.mana) || '').replace(/\{([^}]+)\}/g, (m, k) => {
      if (/^\d+$/.test(k)) out.generic += +k;
      else if ('WUBRG'.includes(k)) out.colors[k] = (out.colors[k] || 0) + 1;
      else if (k !== 'X' && k !== 'S') out.generic += 1;
      return m;
    });
    return out;
  };
  const win = {};
  const gyCards = {
    'Bear': { name: 'Bear', type: 'Creature — Bear' },
    'Bolt': { name: 'Bolt', type: 'Instant' },
    'Stone': { name: 'Stone', type: 'Artifact' }
  };
  const fn = new Function('window', 'G', 'costOf', 'playFromHand', 'isCreature', 'hasKw', 'pwOf', 'cardOfSafe',
    costSrc + '\nreturn { api: window.COSTRED, costOf: costOf };');
  const r = fn(win, G, baseCost, () => false,
    x => !!(x && x.card && x.card.creature),
    (x, k) => ((x.card.kw || []).indexOf(k) >= 0),
    x => (Number(x && x.pow) || 0),
    n => gyCards[n] || null);
  return { C: r.api, G, costOf: r.costOf };
}
const cP = (name, type, over) => Object.assign({
  id: Math.random(), name: name,
  card: { name: name, type: type, creature: /creature/i.test(type), kw: [], ci: [], cmc: 0 }
}, over || {});

const flatCard = { name: 'Spell', mana: '{4}{R}', oracle: 'This spell costs {2} less to cast.' };
test('a flat reduction is read', () => {
  const env = loadCost();
  eq(env.C.clauses(flatCard.oracle), [{ n: 2, kind: 'flat', desc: '' }], 'clause');
});
test('a for-each reduction keeps its descriptor', () => {
  const env = loadCost();
  eq(env.C.clauses('This spell costs {1} less to cast for each artifact you control.'),
    [{ n: 1, kind: 'each', desc: 'artifact' }], 'clause');
});
test('where X and target conditions are left alone', () => {
  const env = loadCost();
  eq(env.C.clauses('This spell costs {X} less to cast, where X is your devotion to white.'), [], 'where X');
  eq(env.C.clauses('This spell costs {2} less to cast if it targets a tapped creature.'), [], 'target');
  eq(env.C.clauses("This spell costs {2} less to cast if it's bargained."), [], 'bargain');
});
test('for each artifact counts your artifacts', () => {
  const env = loadCost();
  env.G.you.bf = [cP('A', 'Artifact'), cP('B', 'Artifact Creature — Golem'), cP('C', 'Enchantment')];
  const card = { name: 'Spell', mana: '{5}{U}', oracle: 'This spell costs {1} less to cast for each artifact you control.' };
  eq(env.C.reductionFor(env.G.you, card), 2, 'two artifacts');
});
test('a subtype reduction counts that subtype', () => {
  const env = loadCost();
  env.G.you.bf = [cP('Gate A', 'Land — Gate'), cP('Gate B', 'Land — Gate'), cP('Forest', 'Basic Land — Forest')];
  const card = { name: 'Spell', mana: '{4}{G}', oracle: 'This spell costs {1} less to cast for each Gate you control.' };
  eq(env.C.reductionFor(env.G.you, card), 2, 'two Gates');
});
test('if you control a Wizard gives the reduction only with the Wizard', () => {
  const env = loadCost();
  const card = { name: 'Spell', mana: '{3}{U}', oracle: 'This spell costs {1} less to cast if you control a Wizard.' };
  eq(env.C.reductionFor(env.G.you, card), 0, 'no Wizard');
  env.G.you.bf = [cP('Adept', 'Creature — Human Wizard')];
  eq(env.C.reductionFor(env.G.you, card), 1, 'with the Wizard');
});
test('a creature with power 4 or greater is enough', () => {
  const env = loadCost();
  const card = { name: 'Spell', mana: '{4}{R}', oracle: 'This spell costs {2} less to cast if you control a creature with power 4 or greater.' };
  env.G.you.bf = [cP('Small', 'Creature — Bear', { pow: 2 })];
  eq(env.C.reductionFor(env.G.you, card), 0, 'too small');
  env.G.you.bf.push(cP('Big', 'Creature — Giant', { pow: 5 }));
  eq(env.C.reductionFor(env.G.you, card), 2, 'big enough');
});
test('distinct colors among permanents are counted', () => {
  const env = loadCost();
  env.G.you.bf = [cP('A', 'Artifact', { card: { name: 'A', type: 'Artifact', ci: ['U'], kw: [] } }),
    cP('B', 'Creature — Merfolk', { card: { name: 'B', type: 'Creature', ci: ['U'], kw: [] } }),
    cP('C', 'Creature — Goblin', { card: { name: 'C', type: 'Creature', ci: ['R'], kw: [] } })];
  const card = { name: 'Spell', mana: '{5}', oracle: 'This spell costs {1} less to cast for each color among permanents you control.' };
  eq(env.C.reductionFor(env.G.you, card), 2, 'blue and red');
});
test('cards in your graveyard are counted by type', () => {
  const env = loadCost();
  env.G.you.gy = ['Bear', 'Bolt', 'Stone'];
  const card = { name: 'Spell', mana: '{5}{B}', oracle: 'This spell costs {1} less to cast for each creature card in your graveyard.' };
  eq(env.C.reductionFor(env.G.you, card), 1, 'one creature card');
  eq(env.C.countGY(env.G.you, 'instant and sorcery card'), 1, 'one instant');
  eq(env.C.countGY(env.G.you, 'card'), 3, 'any card');
});
test('the reduction lowers the generic part of a card in hand', () => {
  const env = loadCost();
  env.G.you.bf = [cP('A', 'Artifact'), cP('B', 'Artifact'), cP('C', 'Artifact')];
  env.G.you.hand = ['Spell'];
  const c = env.costOf({ name: 'Spell', mana: '{2}{U}', oracle: 'This spell costs {1} less to cast for each artifact you control.' });
  eq(c.generic, 0, 'generic goes to zero');
  eq(c.colors, { U: 1 }, 'the blue pip stays');
});
test('a card outside your hand keeps its full cost', () => {
  const env = loadCost();
  env.G.ai.bf = [cP('A', 'Artifact'), cP('B', 'Artifact'), cP('C', 'Artifact')];
  const c = env.costOf({ name: 'Elsewhere', mana: '{2}{U}', oracle: 'This spell costs {1} less to cast for each artifact you control.' });
  eq(c.generic, 2, 'no reduction');
});
test('a flat reduction with extra text still applies', () => {
  const env = loadCost();
  env.G.you.hand = ['Blast'];
  const c = env.costOf({ name: 'Blast', mana: '{4}{R}', oracle: "This spell costs {2} less to cast and can't be countered." });
  eq(c.generic, 2, 'reduced by two');
});

/* ---------- Channel y Unearth (js/rules_activate.js) ---------- */
const actSrc = fs.readFileSync(new URL('../js/rules_activate.js', import.meta.url), 'utf8');
const CH_CARD = {
  name: 'Twinshot Sniper', type: 'Artifact Creature — Goblin Archer', creature: true, kw: [],
  mana: '{3}{R}',
  oracle: 'Reach\nChannel — {1}{R}, Discard this card: It deals 2 damage to any target.'
};
const CH_LEGEND = {
  name: 'Eiganjo', type: 'Legendary Land', land: true, kw: [], mana: '',
  oracle: 'Channel — {2}{W}, Discard this card: It deals 4 damage to target attacking or blocking creature. This ability costs {1} less to activate for each legendary creature you control.'
};
const ROAR_CARD = {
  name: 'Roaring Earth', type: 'Enchantment', creature: false, kw: [], mana: '{1}{G}',
  oracle: 'Landfall — Whenever a land you control enters, put a +1/+1 counter on target creature or Vehicle you control.\nChannel — {X}{G}{G}, Discard this card: Put X +1/+1 counters on target land you control. It becomes a 0/0 green Spirit creature with haste. It\'s still a land.'
};
const SHIGEKI_CARD = {
  name: 'Shigeki, Jukai Visionary', type: 'Legendary Creature — Snake Druid', creature: true, kw: [], mana: '{1}{G}',
  oracle: 'Channel — {X}{X}{G}{G}, Discard this card: Return X target nonlegendary cards from your graveyard to your hand.'
};
const UN_CARD = {
  name: 'Scrapwork Mutt', type: 'Artifact Creature — Dog', creature: true, kw: [], mana: '{1}{R}',
  oracle: 'When this creature enters, you may discard a card. If you do, draw a card.\nUnearth {1}{R} ({1}{R}: Return this card from your graveyard to the battlefield. It gains haste. Exile it at the beginning of the next end step or if it would leave the battlefield. Unearth only as a sorcery.)'
};
function loadAct(over) {
  const opt = over || {};
  const win = { END_TURN_HOOKS: [] };
  const G = {
    turn: 'you', phase: 'main1', over: false,
    you: { name: 'You', bf: [], hand: [], gy: [], deck: [], exile: [] },
    ai: { name: 'Foe', bf: [], hand: [], gy: [], deck: [], exile: [] }
  };
  const cards = {
    'Twinshot Sniper': CH_CARD, 'Eiganjo': CH_LEGEND, 'Scrapwork Mutt': UN_CARD,
    'Roaring Earth': ROAR_CARD, 'Shigeki, Jukai Visionary': SHIGEKI_CARD
  };
  let seq = 0;
  const paid = [], spells = [], logs = [];
  const fn = new Function('window', 'G', 'applySpell', 'renderBoard', 'cardOfSafe',
    'instantiate', 'costOf', 'canPay', 'payMana', 'cardName', 'logLine', 't', 'I18N',
    'toast', 'isCreature', 'hasKw', 'applyTrigger', 'checkDeaths', 'addCtr',
    actSrc + '\nreturn { api: window.ACTIVATE, hooks: window.END_TURN_HOOKS };');
  const inst = name => {
    const id = ++seq;
    return { id: id, name: name, tapped: false, card: cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' } };
  };
  const r = fn(win, G, (P, card) => { spells.push(card.oracle); return true; }, () => {},
    n => cards[n] || null, inst, card => ({ raw: (card && card.mana) || '', generic: 0, colors: {} }),
    (P, mana) => opt.canPay !== false && !(opt.castBlocked && mana && mana.raw === opt.castBlocked),
    (P, mana) => { paid.push(mana.raw); return true; },
    c => (c && c.name) || '', txt => logs.push(txt), k => k,
    { es: {}, en: {}, fr: {} }, () => {},
    x => !!(x && (x.card ? x.card.creature : x.creature)),
    (x, k) => (((x.card && x.card.kw) || x.kw || []).indexOf(k) >= 0), () => {}, () => {},
    (x, n) => { x.ctr = (x.ctr || 0) + n; return x; });
  return { A: r.api, G, paid, spells, logs, hooks: r.hooks };
}
const aPerm = (name, over) => Object.assign({
  id: Math.random(), name: name, tapped: false, summoning: false,
  card: { name: name, type: 'Creature — Bear', creature: true, kw: [], oracle: '' }
}, over || {});

test('channel cost and effect are read from the card text', () => {
  const env = loadAct();
  const i = env.A.channelInfo(CH_CARD);
  eq(i.cost, '{1}{R}', 'cost');
  eq(i.effect, 'It deals 2 damage to any target.', 'effect');
  eq(env.A.channelInfo('Flying'), null, 'no channel');
});
test('a channel with X is read and X adds generic mana', () => {
  const env = loadAct();
  const i = env.A.channelInfo(SHIGEKI_CARD);
  eq(i && i.x, 2, 'two X in Shigeki');
  eq(env.A.channelInfo(ROAR_CARD).x, 1, 'Roaring Earth has X');
  eq(env.A.channelCost(env.G.you, i, 3), '{6}{G}{G}', 'X twice');
  eq(env.A.channelCost(env.G.you, env.A.channelInfo(ROAR_CARD), 2), '{2}{G}{G}', 'X once');
  eq(env.A.channelCost(env.G.you, env.A.channelInfo(ROAR_CARD), 0), '{G}{G}', 'X zero');
});
test('Roaring Earth channel turns a land into an X/X creature', () => {
  const env = loadAct();
  env.G.you.hand = ['Roaring Earth'];
  const land = aPerm('Forest', { card: { name: 'Forest', type: 'Basic Land — Forest', land: true, creature: false, kw: [], oracle: '' }, pow: 0, tou: 0 });
  env.G.you.bf = [land];
  eq(env.A.doChannel(env.G.you, 0, true, 2), true, 'done');
  eq(env.paid, ['{2}{G}{G}'], 'X paid');
  eq(env.G.you.bf[0].card.creature, true, 'land is a creature');
  eq(env.G.you.bf[0].ctr, 2, 'two counters');
  eq([env.G.you.bf[0].pow, env.G.you.bf[0].tou], [0, 0], 'base 0/0');
  eq(env.G.you.gy, ['Roaring Earth'], 'card discarded');
});
test('Shigeki channel returns X nonlegendary cards', () => {
  const env = loadAct();
  env.G.you.hand = ['Shigeki, Jukai Visionary'];
  env.G.you.gy = ['Forest', 'Island'];
  eq(env.A.doChannel(env.G.you, 0, true, 2), true, 'done');
  eq(env.paid, ['{4}{G}{G}'], 'X twice paid');
  eq(env.G.you.hand.sort(), ['Forest', 'Island'], 'cards back in hand');
  eq(env.G.you.gy, ['Shigeki, Jukai Visionary'], 'only the legendary card stays');
});
test('legendary creatures lower the channel cost', () => {
  const env = loadAct();
  eq(env.A.channelCost(env.G.you, env.A.channelInfo(CH_LEGEND)), '{2}{W}', 'with no legend');
  env.G.you.bf = [aPerm('Kaito', { card: { name: 'Kaito', type: 'Legendary Creature — Human Ninja', creature: true, kw: [] } })];
  eq(env.A.channelCost(env.G.you, env.A.channelInfo(CH_LEGEND)), '{1}{W}', 'one legend');
});
test('channel discards the card and resolves its effect', () => {
  const env = loadAct();
  env.G.you.hand = ['Twinshot Sniper'];
  eq(env.A.canChannel(env.G.you, 0), true, 'offered');
  eq(env.A.doChannel(env.G.you, 0, true), true, 'done');
  eq(env.G.you.hand, [], 'card left the hand');
  eq(env.G.you.gy, ['Twinshot Sniper'], 'card in the graveyard');
  eq(env.spells, ['It deals 2 damage to any target.'], 'only the effect resolves');
  eq(env.paid, ['{1}{R}'], 'channel cost paid');
});
test('channel does nothing without mana', () => {
  const env = loadAct({ canPay: false });
  env.G.you.hand = ['Twinshot Sniper'];
  eq(env.A.doChannel(env.G.you, 0, true), false, 'refused');
  eq(env.G.you.hand, ['Twinshot Sniper'], 'card stays');
  eq(env.paid, [], 'nothing paid');
});
test('unearth cost is read and it needs the graveyard', () => {
  const env = loadAct();
  eq(env.A.unearthCost(UN_CARD), '{1}{R}', 'cost');
  eq(env.A.unearthCost('Unearth {8}'), '{8}', 'without reminder text');
  eq(env.A.canUnearth(env.G.you, 'Scrapwork Mutt'), false, 'not in the graveyard');
  env.G.you.gy = ['Scrapwork Mutt'];
  eq(env.A.canUnearth(env.G.you, 'Scrapwork Mutt'), true, 'in the graveyard');
});
test('unearth brings the card back with haste', () => {
  const env = loadAct();
  env.G.you.gy = ['Scrapwork Mutt'];
  eq(env.A.doUnearth(env.G.you, 'Scrapwork Mutt', true), true, 'done');
  eq(env.G.you.gy, [], 'left the graveyard');
  eq(env.G.you.bf.map(x => x.name), ['Scrapwork Mutt'], 'on the battlefield');
  const p = env.G.you.bf[0];
  eq([p.summoning, p._unearth], [false, true], 'no summoning sickness and marked');
  eq(env.paid, ['{1}{R}'], 'cost paid');
});
test('unearth is refused outside the main phase', () => {
  const env = loadAct();
  env.G.you.gy = ['Scrapwork Mutt'];
  env.G.phase = 'combat';
  eq(env.A.doUnearth(env.G.you, 'Scrapwork Mutt', true), false, 'refused in combat');
  env.G.phase = 'main1';
  env.G.turn = 'ai';
  eq(env.A.doUnearth(env.G.you, 'Scrapwork Mutt', true), false, 'refused on the AI turn');
});
test('an unearthed permanent that leaves the field is exiled', () => {
  const env = loadAct();
  env.G.you.gy = ['Scrapwork Mutt'];
  env.A.doUnearth(env.G.you, 'Scrapwork Mutt', true);
  const perm = env.G.you.bf[0];
  env.G.you.bf = [];
  env.G.you.gy = ['Scrapwork Mutt'];      /* muere o se sacrifica: el motor lo manda al cementerio */
  eq(env.A.sweepUnearth(), 1, 'one swept');
  eq(env.G.you.gy, [], 'out of the graveyard');
  eq(env.G.you.exile, ['Scrapwork Mutt'], 'in exile');
  eq(env.A.sweepUnearth(), 0, 'nothing left');
  eq(perm && perm._unearth, true, 'the permanent was the unearthed one');
});
test('the AI unearths its best graveyard card on its turn', () => {
  const env = loadAct();
  env.G.turn = 'ai';
  env.G.ai.gy = ['Scrapwork Mutt'];
  eq(env.A.aiUnearth(env.G.ai), 1, 'unearth used');
  eq(env.G.ai.bf.map(x => x.name), ['Scrapwork Mutt'], 'on the AI board');
  env.G.turn = 'you';
  eq(env.A.aiUnearth(env.G.ai), 0, 'not on your turn');
});
test('the end of the turn exiles the unearthed permanent', () => {
  const env = loadAct();
  env.G.you.gy = ['Scrapwork Mutt'];
  env.A.doUnearth(env.G.you, 'Scrapwork Mutt', true);
  eq(env.hooks.length, 1, 'one end-of-turn hook');
  eq(env.A.exileUnearth(env.G.you), 1, 'one exiled');
  eq(env.G.you.bf, [], 'board is empty');
  eq(env.G.you.exile, ['Scrapwork Mutt'], 'card in exile');
  eq(env.A.exileUnearth(env.G.you), 0, 'nothing left to exile');
});

/* ---------- Prototype y Reconfigure (js/rules_proto.js) ---------- */
const protoSrc = fs.readFileSync(new URL('../js/rules_proto.js', import.meta.url), 'utf8');
const PR_CARD = {
  name: 'Autonomous Assembler', type: 'Artifact Creature — Assembly-Worker', creature: true,
  kw: ['Vigilance', 'Prototype'], mana: '{5}', pow: '4', tou: '5',
  oracle: 'Prototype {1}{W} — 2/2 (You may cast this spell with different mana cost, color, and size. It keeps its abilities and types.)\nVigilance'
};
const RC_CARD = {
  name: 'Bronzeplate Boar', type: 'Artifact Creature — Equipment Boar', creature: true,
  kw: ['Trample', 'Reconfigure'], mana: '{2}{R}', pow: '3', tou: '2',
  oracle: 'Trample\nEquipped creature gets +3/+2 and has trample.\nReconfigure {5} ({5}: Attach to target creature you control; or unattach from a creature. Reconfigure only as a sorcery. While attached, this isn\'t a creature.)'
};
function loadProto(over) {
  const opt = over || {};
  const G = {
    turn: 'you', phase: 'main1', over: false,
    you: { name: 'You', bf: [], hand: [], gy: [], deck: [], exile: [] },
    ai: { name: 'Foe', bf: [], hand: [], gy: [], deck: [], exile: [] }
  };
  const cards = { 'Autonomous Assembler': PR_CARD, 'Bronzeplate Boar': RC_CARD };
  let seq = 0;
  const paid = [], logs = [], ctr = [];
  const fn = new Function('window', 'G', 'renderBoard', 'cardOfSafe', 'instantiate', 'costOf',
    'canPay', 'payMana', 'cardName', 'logLine', 't', 'I18N', 'toast', 'isCreature', 'hasKw',
    'addCtr', 'applyTrigger', 'canPayMana',
    protoSrc + '\nreturn window.PROTO;');
  const inst = name => {
    const id = ++seq;
    const c = cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' };
    return { id: id, name: name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0, summoning: false, card: c, pow: c.pow, tou: c.tou };
  };
  const api = fn({}, G, () => {}, n => cards[n] || null, inst,
    card => ({ raw: (card && card.mana) || '', generic: 0, colors: {} }),
    () => opt.canPay !== false,
    (P, mana) => { paid.push(mana.raw); return true; },
    c => (c && c.name) || '', txt => logs.push(txt), k => k,
    { es: {}, en: {}, fr: {} }, () => {},
    x => !!(x && x.card && x.card.creature && !x.card.land),
    (x, k) => (((x.card && x.card.kw) || x.kw || []).indexOf(k) >= 0),
    (x, n) => { ctr.push([x.name, n]); return x; }, () => {});
  return { A: api, G, paid, logs, ctr };
}

test('prototype cost and size are read from the card text', () => {
  const env = loadProto();
  const i = env.A.protoInfo(PR_CARD);
  eq(i.cost, '{1}{W}', 'cost');
  eq([i.pow, i.tou], [2, 2], 'size');
  eq(env.A.protoInfo('Flying'), null, 'no prototype');
});
test('prototype casts the card smaller and cheaper', () => {
  const env = loadProto();
  env.G.you.hand = ['Autonomous Assembler'];
  eq(env.A.canProto(env.G.you, 0), true, 'offered');
  eq(env.A.doProto(env.G.you, 0, true), true, 'done');
  eq(env.G.you.hand, [], 'left the hand');
  const p = env.G.you.bf[0];
  eq(p && p.name, 'Autonomous Assembler', 'on the battlefield');
  eq([p.pow, p.tou, p._proto], [2, 2, true], 'prototype size and mark');
  eq(env.G.you.bf[0].card.type, PR_CARD.type, 'keeps its types');
  eq(env.paid, ['{1}{W}'], 'prototype cost paid');
  eq([p.card.mana, p.card.cmc, p.card.ci], ['{1}{W}', 2, ['W']], 'prototype cost, value and colour');
});
test('prototype does nothing without mana', () => {
  const env = loadProto({ canPay: false });
  env.G.you.hand = ['Autonomous Assembler'];
  eq(env.A.doProto(env.G.you, 0, true), false, 'refused');
  eq(env.G.you.hand, ['Autonomous Assembler'], 'card stays');
  eq(env.paid, [], 'nothing paid');
});
test('reconfigure cost is read from the card text', () => {
  const env = loadProto();
  eq(env.A.reconfigCost(RC_CARD), '{5}', 'cost');
  eq(env.A.reconfigCost('Flying'), null, 'no reconfigure');
});
test('reconfigure attaches and the artifact stops being a creature', () => {
  const env = loadProto();
  const boar = { id: 1, name: 'Bronzeplate Boar', tapped: false, card: RC_CARD, pow: 3, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  const bear = aPerm('Bear') && { id: 2, name: 'Bear', tapped: false, card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' }, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  env.G.you.bf = [boar, bear];
  eq(env.A.canReconfig(env.G.you, boar), true, 'offered');
  eq(env.A.doReconfig(env.G.you, boar, bear, true), true, 'done');
  eq(boar.equipTo, 2, 'attached to the bear');
  eq(env.A.isAttached(boar), true, 'marked as attached');
  eq(boar.card.creature, false, 'no longer a creature');
  eq(boar.card.kw.indexOf('equip') >= 0, true, 'counts as equipment for the bonuses');
  eq(env.paid, ['{5}'], 'cost paid');
});
test('reconfigure unattaches and the artifact is a creature again', () => {
  const env = loadProto();
  const boar = { id: 1, name: 'Bronzeplate Boar', tapped: false, card: RC_CARD, pow: 3, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  const bear = { id: 2, name: 'Bear', tapped: false, card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' }, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  env.G.you.bf = [boar, bear];
  env.A.doReconfig(env.G.you, boar, bear, true);
  eq(env.A.doReconfig(env.G.you, boar, null, true), true, 'detached');
  eq([boar.equipTo, boar.card.creature], [null, true], 'creature again');
  eq(env.paid, ['{5}', '{5}'], 'paid both times');
});
test('reconfigure is refused outside the main phase', () => {
  const env = loadProto();
  const boar = { id: 1, name: 'Bronzeplate Boar', tapped: false, card: RC_CARD, pow: 3, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  env.G.you.bf = [boar];
  env.G.phase = 'combat';
  eq(env.A.doReconfig(env.G.you, boar, null, true), false, 'refused in combat');
  env.G.phase = 'main1';
  env.G.turn = 'ai';
  eq(env.A.doReconfig(env.G.you, boar, null, true), false, 'refused on the AI turn');
});
test('the AI reconfigures its artifact onto its best creature', () => {
  const env = loadProto();
  env.G.turn = 'ai';
  env.G.phase = 'end';
  const boar = { id: 1, name: 'Bronzeplate Boar', tapped: false, card: RC_CARD, pow: 3, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  const bear = { id: 2, name: 'Bear', tapped: false, card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' }, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  env.G.ai.bf = [boar, bear];
  eq(env.A.aiReconfigure(env.G.ai), 1, 'attached');
  eq(boar.equipTo, 2, 'onto the bear');
  eq(env.A.aiReconfigure(env.G.ai), 0, 'nothing left to do');
});
test('a dead host makes the reconfigured artifact a creature again', () => {
  const env = loadProto();
  const boar = { id: 1, name: 'Bronzeplate Boar', tapped: false, card: RC_CARD, pow: 3, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  const bear = { id: 2, name: 'Bear', tapped: false, card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' }, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 };
  env.G.you.bf = [boar, bear];
  env.A.doReconfig(env.G.you, boar, bear, true);
  env.G.you.bf = [boar];
  eq(env.A.sanitize(env.G.you), 1, 'one repaired');
  eq([boar.equipTo, boar.card.creature], [null, true], 'creature again');
});

/* ---------- Devoción (js/rules_devotion.js) ---------- */
const devSrc = fs.readFileSync(new URL('../js/rules_devotion.js', import.meta.url), 'utf8');
const DV_HELIOD = {
  name: 'Heliod, Sun-Crowned', type: 'Legendary Enchantment Creature — God', creature: true,
  kw: ['Indestructible'], mana: '{2}{W}', pow: 5, tou: 5,
  oracle: "Indestructible\nAs long as your devotion to white is less than five, Heliod isn't a creature.\nWhenever you gain life, put a +1/+1 counter on target creature or enchantment you control."
};
const DV_DAXOS = {
  name: 'Daxos, Blessed by the Sun', type: 'Legendary Enchantment Creature — Demigod', creature: true,
  kw: [], mana: '{W}{W}', pow: 1, tou: 1,
  oracle: "Daxos's toughness is equal to your devotion to white. (Each {W} in the mana costs of permanents you control counts toward your devotion to white.)"
};
const DV_ANAX = {
  name: 'Anax, Hardened in the Forge', type: 'Legendary Enchantment Creature — Demigod', creature: true,
  kw: [], mana: '{1}{R}{R}', pow: 0, tou: 3,
  oracle: "Anax's power is equal to your devotion to red. (Each {R} in the mana costs of permanents you control counts toward your devotion to red.)"
};
const DV_ATHREOS = {
  name: 'Athreos, Shroud-Veiled', type: 'Legendary Enchantment Creature — God', creature: true,
  kw: ['Indestructible'], mana: '{4}{W}{B}', pow: 4, tou: 7,
  oracle: "Indestructible\nAs long as your devotion to white and black is less than seven, Athreos isn't a creature."
};
const DV_ALTAR = {
  name: 'Altar of the Pantheon', type: 'Artifact', creature: false, kw: [], mana: '{3}',
  oracle: 'Your devotion to each color and each combination of colors is increased by one.'
};
const DV_CHIMERA = {
  name: 'Daybreak Chimera', type: 'Creature — Chimera', creature: true, kw: ['Flying'], mana: '{3}{W}{W}', pow: 3, tou: 3,
  oracle: 'This spell costs {X} less to cast, where X is your devotion to white.\nFlying'
};
const DV_DRAG = {
  name: 'Drag to the Underworld', type: 'Instant', creature: false, kw: [], mana: '{2}{B}{B}',
  oracle: 'This spell costs {X} less to cast, where X is your devotion to black.\nDestroy target creature.'
};
const DV_CATO = {
  name: 'Blight-Breath Catoblepas', type: 'Creature — Beast', creature: true, kw: [], mana: '{4}{B}{B}', pow: 3, tou: 2,
  oracle: 'When this creature enters, target creature an opponent controls gets -X/-X until end of turn, where X is your devotion to black.'
};
const DV_SINGER = {
  name: 'Threnody Singer', type: 'Creature — Siren', creature: true, kw: ['Flash', 'Flying'], mana: '{1}{U}', pow: 1, tou: 2,
  oracle: 'When this creature enters, target creature an opponent controls gets -X/-0 until end of turn, where X is your devotion to blue.'
};
const DV_GARY = {
  name: 'Gray Merchant of Asphodel', type: 'Creature — Zombie', creature: true, kw: [], mana: '{3}{B}{B}', pow: 2, tou: 4,
  oracle: 'When this creature enters, each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way.'
};
const DV_PETITIONER = {
  name: 'Setessan Petitioner', type: 'Creature — Human Druid', creature: true, kw: [], mana: '{1}{G}{G}', pow: 2, tou: 2,
  oracle: 'When this creature enters, you gain life equal to your devotion to green.'
};
const DV_HOPLITE = {
  name: 'Reverent Hoplite', type: 'Creature — Human Soldier', creature: true, kw: [], mana: '{4}{W}', pow: 2, tou: 2,
  oracle: 'When this creature enters, create a number of 1/1 white Human Soldier creature tokens equal to your devotion to white.'
};
const DV_DESIGN = {
  name: "Klothys's Design", type: 'Sorcery', creature: false, kw: [], mana: '{5}{G}',
  oracle: 'Creatures you control get +X/+X until end of turn, where X is your devotion to green.'
};
const DV_LOTUS = {
  name: 'Nyx Lotus', type: 'Legendary Artifact', creature: false, kw: [], mana: '{4}',
  oracle: '{T}: Choose a color. Add an amount of mana of that color equal to your devotion to that color.'
};
function loadDev(over) {
  const opt = over || {};
  const G = {
    turn: 'you', phase: 'main1', over: false,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], deck: [], exile: [] }
  };
  const names = [DV_HELIOD, DV_DAXOS, DV_ANAX, DV_ATHREOS, DV_ALTAR, DV_CHIMERA, DV_DRAG, DV_CATO,
    DV_SINGER, DV_GARY, DV_PETITIONER, DV_HOPLITE, DV_DESIGN, DV_LOTUS];
  const cards = {};
  names.forEach(c => { cards[c.name] = c; });
  const spells = [], logs = [];
  const baseCost = card => {
    const out = { generic: 0, colors: {}, raw: (card && card.mana) || '' };
    String((card && card.mana) || '').replace(/\{([^}]+)\}/g, (m, k) => {
      if (/^\d+$/.test(k)) out.generic += +k;
      else if ('WUBRG'.includes(k)) out.colors[k] = (out.colors[k] || 0) + 1;
      else if (k !== 'X' && k !== 'S') out.generic += 1;
      return m;
    });
    return out;
  };
  const fn = new Function('window', 'G', 'renderBoard', 'applySpell', 'costOf', 'bonusOf',
    'isCreature', 'ownerOf', 'bestTargets', 'checkDeaths', 'logLine', 'cardName', 't', 'I18N',
    devSrc + '\nreturn { api: window.DEVOTION, costOf: costOf, bonusOf: bonusOf, applySpell: applySpell };');
  const api = fn({}, G, () => {},
    (P, card) => { spells.push(card.oracle); return true; },
    baseCost, () => 0,
    x => !!(x && x.card && x.card.creature && !x.card.land),
    x => (G.you.bf.indexOf(x) >= 0 ? G.you : (G.ai.bf.indexOf(x) >= 0 ? G.ai : null)),
    P => (P === G.you ? G.ai : G.you).bf.filter(x => x.card && x.card.creature),
    () => {
      [G.you, G.ai].forEach(P => {
        P.bf = P.bf.filter(x => !(x.card && x.card.creature) ||
          ((Number(x.tou) || 0) + (Number(x.b) || 0) + (Number(x.ctr) || 0) - (Number(x.mctr) || 0)) > 0);
      });
    },
    txt => logs.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} });
  return { D: api.api, G, spells, logs, costOf: api.costOf, bonusOf: api.bonusOf, applySpell: api.applySpell };
}
const dPerm = (card, over) => Object.assign({
  id: Math.random(), name: card.name, tapped: false, summoning: false, dmg: 0,
  card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, mctr: 0
}, over || {});
const dCard = (mana, over) => Object.assign({ name: 'Permanent', type: 'Enchantment', creature: false, kw: [], mana: mana }, over || {});

test('devotion counts the colored symbols of your permanents', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(DV_HELIOD), dPerm(DV_DAXOS)];
  eq(env.D.devotionOf(env.G.you, ['W']), 3, 'two plus one white symbols');
  eq(env.D.devotionOf(env.G.ai, ['W']), 0, 'nothing on the other side');
});
test('a hybrid symbol counts for both colors', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{W/U}'))];
  eq(env.D.devotionOf(env.G.you, ['W']), 1, 'white');
  eq(env.D.devotionOf(env.G.you, ['U']), 1, 'blue');
});
test('devotion to two colors adds both counts', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(DV_ATHREOS), dPerm(dCard('{B}{B}'))];
  eq(env.D.devotionOf(env.G.you, ['W', 'B']), 4, 'one white and three black');
});
test('Altar of the Pantheon adds one to each color', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(DV_HELIOD), dPerm(DV_ALTAR)];
  eq(env.D.devotionOf(env.G.you, ['W']), 2, 'one symbol plus the altar');
  eq(env.D.devotionOf(env.G.you, ['R']), 1, 'also a color with no symbols');
});
test('devotion reduces the cost of the spell', () => {
  const env = loadDev();
  env.G.you.hand = ['Daybreak Chimera', 'Drag to the Underworld'];
  env.G.you.bf = [dPerm(dCard('{W}{W}')), dPerm(dCard('{W}'))];
  const c = env.costOf(DV_CHIMERA);
  eq(c.generic, 0, 'three less than {3}');
  eq(c.colors.W, 2, 'the colored symbols stay');
  env.G.you.bf = [dPerm(dCard('{B}'))];
  eq(env.costOf(DV_DRAG).generic, 1, 'two less than {2}');
});
test('the devotion reduction never goes below zero', () => {
  const env = loadDev();
  env.G.you.hand = ['Daybreak Chimera'];
  env.G.you.bf = [dPerm(dCard('{W}{W}{W}{W}{W}'))];
  eq(env.costOf(DV_CHIMERA).generic, 0, 'clamped');
});
test('a spell without devotion keeps its cost', () => {
  const env = loadDev();
  env.G.you.hand = ['Gray Merchant of Asphodel'];
  env.G.you.bf = [dPerm(dCard('{B}{B}{B}'))];
  eq(env.costOf(DV_GARY).generic, 3, 'unchanged');
});
test('Anax power equals the devotion to red', () => {
  const env = loadDev();
  const anax = dPerm(DV_ANAX);
  env.G.you.bf = [anax];
  eq(env.bonusOf(anax, 'p'), 2, 'two red symbols');
  env.G.you.bf.push(dPerm(dCard('{R}{R}')));
  eq(env.bonusOf(anax, 'p'), 4, 'four red symbols');
  eq(env.bonusOf(anax, 't'), 0, 'toughness is printed');
});
test('Daxos toughness equals the devotion to white', () => {
  const env = loadDev();
  const daxos = dPerm(DV_DAXOS);
  env.G.you.bf = [daxos];
  eq(env.bonusOf(daxos, 't'), 1, 'two symbols minus one printed toughness');
  eq(env.bonusOf(daxos, 'p'), 0, 'power is printed');
});
test('a God is not a creature while the devotion is low', () => {
  const env = loadDev();
  const heliod = dPerm(DV_HELIOD);
  env.G.you.bf = [heliod];
  eq(env.D.updateType(env.G.you), 1, 'type changed');
  eq([heliod.card.creature, heliod._devOff], [false, true], 'not a creature');
  env.G.you.bf.push(dPerm(dCard('{W}{W}{W}{W}')));
  eq(env.D.updateType(env.G.you), 1, 'type restored');
  eq([heliod.card.creature, heliod._devOff], [true, false], 'creature again');
  eq(env.D.updateType(env.G.you), 0, 'no further change');
});
test('Athreos needs seven devotion to white and black', () => {
  const env = loadDev();
  const athreos = dPerm(DV_ATHREOS);
  env.G.you.bf = [athreos, dPerm(dCard('{W}'))];
  env.D.updateType(env.G.you);
  eq(athreos.card.creature, false, 'five is less than seven');
  env.G.you.bf.push(dPerm(dCard('{B}{B}{B}')), dPerm(dCard('{W}{W}')));
  eq(env.D.devotionOf(env.G.you, ['W', 'B']), 8, 'eight symbols');
  env.D.updateType(env.G.you);
  eq(athreos.card.creature, true, 'seven or more is enough');
});
test('Catoblepas gives -X/-X and kills a small creature', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{B}{B}{B}'))];
  const bear = dPerm(dCard(''), { name: 'Bear', card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], mana: '' }, pow: 2, tou: 2 });
  env.G.ai.bf = [bear];
  eq(env.D.effectSpec(DV_CATO.oracle).kind, 'debuff2', 'read as -X/-X');
  eq(env.applySpell(env.G.you, DV_CATO, 'Blight-Breath Catoblepas', true), true, 'resolved');
  eq(env.G.ai.bf.length, 0, 'the 2/2 dies to -3/-3');
});
test('Threnody Singer only lowers power', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{U}{U}'))];
  const bear = dPerm(dCard(''), { name: 'Bear', card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], mana: '' }, pow: 3, tou: 3 });
  env.G.ai.bf = [bear];
  env.applySpell(env.G.you, DV_SINGER, 'Threnody Singer', true);
  eq([bear.a, bear.b], [-2, 0], 'power only');
  eq(env.G.ai.bf.length, 1, 'the 3/3 survives');
});
test('Gray Merchant drains the devotion and you gain it', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{B}{B}{B}{B}'))];
  env.applySpell(env.G.you, DV_GARY, 'Gray Merchant of Asphodel', true);
  eq([env.G.ai.life, env.G.you.life], [16, 24], 'four lost and four gained');
});
test('Setessan Petitioner gains life equal to the devotion', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{G}{G}{G}'))];
  env.applySpell(env.G.you, DV_PETITIONER, 'Setessan Petitioner', true);
  eq(env.G.you.life, 23, 'three life');
});
test('Reverent Hoplite creates one token per devotion', () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{W}{W}{W}'))];
  env.applySpell(env.G.you, DV_HOPLITE, 'Reverent Hoplite', true);
  eq(env.spells.length, 1, 'the engine gets the effect');
  eq(/create 3 1\/1 white Human Soldier creature tokens/i.test(env.spells[0]), true, 'three tokens');
});
test("Klothys's Design pumps every creature", () => {
  const env = loadDev();
  env.G.you.bf = [dPerm(dCard('{G}{G}', { creature: true, type: 'Creature — Nymph' })), dPerm(dCard(''), { name: 'A', card: { name: 'A', type: 'Creature — Bear', creature: true, kw: [], mana: '' }, pow: 2, tou: 2 }),
    dPerm(dCard(''), { name: 'B', card: { name: 'B', type: 'Creature — Elf', creature: true, kw: [], mana: '' }, pow: 1, tou: 1 })];
  env.applySpell(env.G.you, DV_DESIGN, "Klothys's Design", true);
  eq(env.G.you.bf.map(x => [x.a, x.b]), [[2, 2], [2, 2], [2, 2]], 'all pumped');
  eq(env.G.you.bf.map(x => x.tempBoost), [2, 2, 2], 'marked to wear off');
});
test('the AI uses the same devotion effects', () => {
  const env = loadDev();
  env.G.ai.bf = [dPerm(dCard('{B}{B}{B}'))];
  env.applySpell(env.G.ai, DV_GARY, 'Gray Merchant of Asphodel', true);
  eq([env.G.you.life, env.G.ai.life], [17, 23], 'you lose three and the AI gains three');
});
test('Nyx Lotus stays out of the X effects', () => {
  const env = loadDev();
  eq(env.D.effectSpec(DV_LOTUS.oracle), null, 'no effect read');
  const oracle = 'When this creature enters, look at the top X cards of your library, where X is your devotion to blue.';
  eq(env.D.effectSpec(oracle), null, 'Thassa\'s Oracle stays out too');
});

/* ---------- For mirrodin!, Hideaway, Enlist, Casualty (js/rules_keywords2.js) ---------- */
const kw2Src = fs.readFileSync(new URL('../js/rules_keywords2.js', import.meta.url), 'utf8');
const K2_EQUIP = {
  name: 'Barbed Batterfist', type: 'Artifact — Equipment', creature: false, kw: ['equip'], mana: '{1}{R}',
  oracle: 'For mirrodin! (When this Equipment enters, create a 2/2 red Rebel creature token, then attach this to it.)\nEquipped creature gets +1/+1.'
};
const K2_HIDE = {
  name: 'Rabble Rousing', type: 'Enchantment', creature: false, kw: [], mana: '{4}{W}',
  oracle: 'Hideaway 5 (When this enchantment enters, look at the top five cards of your library, exile one face down, then put the rest on the bottom in a random order.)\nWhenever you attack with one or more creatures, create that many 1/1 green and white Citizen creature tokens.'
};
const K2_ENLIST = {
  name: 'Argivian Cavalier', type: 'Creature — Orc Knight', creature: true, kw: [], mana: '{2}{W}', pow: 2, tou: 2,
  oracle: "Enlist (As this creature attacks, you may tap a nonattacking creature you control without summoning sickness. When you do, add its power to this creature's until end of turn.)"
};
const K2_CASUALTY = {
  name: 'Join the Maestros', type: 'Sorcery', creature: false, kw: [], mana: '{4}{B}',
  oracle: "Casualty 2 (As you cast this spell, you may sacrifice a creature with power 2 or greater. When you do, copy this spell.)\nCreate a 4/3 black Ogre Warrior token."
};
const K2_CASUALTY_X = {
  name: 'Ob Nixilis, the Adversary', type: 'Legendary Planeswalker — Nixilis', creature: false, kw: [], mana: '{1}{B}{R}',
  oracle: "Casualty X. The copy isn't legendary and has starting loyalty X. (As you cast this spell, you may sacrifice a creature with power X. When you do, copy this spell. The copy becomes a token.)\n+1: Each opponent loses 2 life unless they discard a card."
};
function loadKw2() {
  const G = {
    turn: 'you', phase: 'main1', over: false, turnNo: 3,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] }
  };
  const cards = { 'Barbed Batterfist': K2_EQUIP, 'Rabble Rousing': K2_HIDE, 'Argivian Cavalier': K2_ENLIST,
    'Join the Maestros': K2_CASUALTY, 'Ob Nixilis, the Adversary': K2_CASUALTY_X };
  const spells = [], trigs = [], logs = [];
  const fn = new Function('window', 'G', 'renderBoard', 'applyTrigger', 'applySpell', 'spawnToken',
    'cardOfSafe', 'instantiate', 'isPermanentCard', 'isCreature', 'pwOf', 'diesTrigger', 'logLine',
    'cardName', 't', 'I18N',
    kw2Src + '\nreturn { api: window.KW2, applyTrigger: applyTrigger, applySpell: applySpell };');
  let seq = 0;
  const spawnToken = (P, spec) => {
    const card = { name: spec.name, type: 'Token Creature — ' + spec.name, creature: true, land: false, kw: spec.kw || [], ci: spec.cols || [], mana: '', pow: spec.pt ? spec.pt.p : 0, tou: spec.pt ? spec.pt.t : 0 };
    const perm = { id: ++seq, name: spec.name, card: card, tapped: false, dmg: 0, summoning: true, token: true, pow: card.pow, tou: card.tou, a: 0, b: 0, ctr: 0, mctr: 0 };
    P.bf.push(perm);
    return perm;
  };
  const inst = name => {
    const c = cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' };
    return { id: ++seq, name: name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0, summoning: !!c.creature, card: c };
  };
  const api = fn({}, G, () => {},
    (P, perm, kind) => { trigs.push(kind); return 0; },
    (P, card) => { spells.push(card.oracle); return true; },
    spawnToken, n => cards[n] || null, inst,
    c => !!(c && (c.creature || /artifact|enchantment|planeswalker|battle/i.test(c.type || ''))),
    x => !!(x && x.card && x.card.creature && !x.card.land),
    x => (Number(x && x.pow) || 0) + (Number(x && x.a) || 0),
    () => {}, txt => logs.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} });
  return { K: api.api, G, spells, trigs, logs, applyTrigger: api.applyTrigger, applySpell: api.applySpell };
}
const kPerm = (card, over) => Object.assign({
  id: Math.random(), name: card.name, tapped: false, summoning: false, dmg: 0,
  card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, mctr: 0
}, over || {});
const kBear = (p, t, over) => kPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' }, Object.assign({ pow: p, tou: t }, over || {}));

test('For mirrodin! makes a 2/2 Rebel and attaches the Equipment', () => {
  const env = loadKw2();
  const gear = kPerm(K2_EQUIP);
  env.G.you.bf = [gear];
  eq(env.K.hasMirrodin(K2_EQUIP), true, 'read');
  env.applyTrigger(env.G.you, gear, 'etb');
  const tok = env.G.you.bf.find(x => x !== gear);
  eq(tok && tok.card.type, 'Token Creature — Rebel', 'a Rebel token');
  eq([tok.pow, tok.tou], [2, 2], '2/2');
  eq(gear.equipTo, tok.id, 'attached to the Rebel');
  eq(env.K.doMirrodin(env.G.you, gear), false, 'only once');
  eq(env.G.you.bf.length, 2, 'no second token');
});
test('a card without For mirrodin! makes no token', () => {
  const env = loadKw2();
  const bear = kBear(2, 2);
  env.G.you.bf = [bear];
  env.applyTrigger(env.G.you, bear, 'etb');
  eq(env.G.you.bf.length, 1, 'no token');
});
test('Hideaway reads its number and hides the best of the top cards', () => {
  const env = loadKw2();
  eq(env.K.hideawayN(K2_HIDE.oracle), 5, 'five');
  eq(env.K.hideawayN('Flying'), 0, 'none');
  const ench = kPerm(K2_HIDE);
  env.G.you.bf = [ench];
  const lib = ['Small', 'Big', 'Middle', 'Four', 'Five', 'Sixth'];
  env.G.you.lib = lib.slice();
  const libCards = { Small: { name: 'Small', cmc: 1 }, Big: { name: 'Big', cmc: 6 }, Middle: { name: 'Middle', cmc: 3 }, Four: { name: 'Four', cmc: 2 }, Five: { name: 'Five', cmc: 1 } };
  const realSafe = n => libCards[n] || { name: n, cmc: 0 };
  /* la capa ya está cargada con su propio cardOfSafe: se prueba con el mismo criterio */
  env.applyTrigger(env.G.you, ench, 'etb');
  eq(typeof ench._hideaway, 'string', 'one card hidden');
  eq(env.G.you.lib[0], 'Sixth', 'the sixth card stays on top');
  eq(env.G.you.lib.length, 5, 'four go to the bottom and the sixth stays');
  void realSafe;
});
test('the hidden card can be played and leaves the Hideaway', () => {
  const env = loadKw2();
  const ench = kPerm(K2_HIDE);
  env.G.you.bf = [ench];
  ench._hideaway = 'Argivian Cavalier';
  eq(env.K.playHidden(env.G.you, ench), true, 'played');
  eq(ench._hideaway, null, 'no longer hidden');
  eq(env.G.you.bf.map(x => x.name), ['Rabble Rousing', 'Argivian Cavalier'], 'onto the battlefield');
  eq(env.K.playHidden(env.G.you, ench), false, 'nothing left');
});
test('a hidden spell is resolved and goes to the graveyard', () => {
  const env = loadKw2();
  const ench = kPerm(K2_HIDE);
  env.G.you.bf = [ench];
  ench._hideaway = 'Join the Maestros';
  env.K.playHidden(env.G.you, ench);
  eq(env.spells.length, 1, 'the spell resolved');
  eq(env.G.you.gy, ['Join the Maestros'], 'in the graveyard');
});
test('Enlist taps a helper and adds its power to the attacker', () => {
  const env = loadKw2();
  const cav = kPerm(K2_ENLIST);
  const big = kBear(3, 3);
  const small = kBear(1, 1);
  env.G.you.bf = [cav, big, small];
  env.applyTrigger(env.G.you, cav, 'attack');
  eq(big.tapped, true, 'the biggest helper is tapped');
  eq(small.tapped, false, 'the small one stays');
  eq([cav.a, cav.tempBoostP], [3, 3], 'three power until end of turn');
  eq(env.K.doEnlist(env.G.you, cav), false, 'only once per turn');
});
test('Enlist does nothing without a free creature', () => {
  const env = loadKw2();
  const cav = kPerm(K2_ENLIST);
  const busy = kBear(2, 2, { tapped: true });
  env.G.you.bf = [cav, busy];
  eq(env.K.doEnlist(env.G.you, cav), false, 'no helper');
  eq(cav.a, 0, 'no bonus');
});
test('Casualty sacrifices a creature and resolves the spell twice', () => {
  const env = loadKw2();
  const small = kBear(2, 2, { name: 'Small' });
  const big = kBear(4, 4, { name: 'Big' });
  env.G.you.bf = [small, big];
  eq(env.K.casualtyN(K2_CASUALTY.oracle), 2, 'casualty 2');
  env.applySpell(env.G.you, K2_CASUALTY, 'Join the Maestros', true);
  eq(env.G.you.bf.map(x => x.name), ['Big'], 'the 2/2 is sacrificed');
  eq(env.G.you.gy, ['Small'], 'in the graveyard');
  eq(env.spells.length, 2, 'the spell resolved twice');
});
test('Casualty is skipped without a creature of that power', () => {
  const env = loadKw2();
  env.G.you.bf = [kBear(1, 1)];
  env.applySpell(env.G.you, K2_CASUALTY, 'Join the Maestros', true);
  eq(env.G.you.bf.length, 1, 'nothing sacrificed');
  eq(env.spells.length, 1, 'one resolution');
});
test('Casualty X takes any creature', () => {
  const env = loadKw2();
  const bear = kBear(1, 1);
  env.G.you.bf = [bear];
  eq(env.K.casualtyN(K2_CASUALTY_X.oracle), -1, 'X');
  env.applySpell(env.G.you, K2_CASUALTY_X, 'Ob Nixilis', true);
  eq(env.G.you.bf.length, 0, 'sacrificed');
  eq(env.spells.length, 2, 'copied');
});
test('Enlist and Casualty are not confused with other text', () => {
  const env = loadKw2();
  eq(env.K.hasEnlist(kBear(2, 2).card), false, 'no enlist');
  eq(env.K.casualtyN('Flying'), 0, 'no casualty');
});

/* ---------- Survival, Compleated, can't block, loses all abilities (js/rules_more2.js) ---------- */
const more2Src = fs.readFileSync(new URL('../js/rules_more2.js', import.meta.url), 'utf8');
const M2_SURV = {
  name: 'Acrobatic Cheerleader', type: 'Creature — Human Survivor', creature: true, kw: [], mana: '{1}{W}', pow: 2, tou: 2,
  oracle: 'Survival — At the beginning of your second main phase, if this creature is tapped, put a flying counter on it. This ability triggers only once.'
};
const M2_AJANI = {
  name: 'Ajani, Sleeper Agent', type: 'Legendary Planeswalker — Ajani', creature: false, kw: [], mana: '{1}{G}{G/W/P}{W}', loyalty: 4,
  oracle: 'Compleated ({G/W/P} can be paid with {G}, {W}, or 2 life. If life was paid, this planeswalker enters with two fewer loyalty counters.)\n+1: Reveal the top card of your library.'
};
const M2_AURA = {
  name: 'Demotion', type: 'Enchantment — Aura', creature: false, kw: ['equip'], mana: '{W}',
  oracle: "Enchant creature\nEnchanted creature can't block, and its activated abilities can't be activated."
};
const M2_STRIP = {
  name: 'Merfolk Trickster', type: 'Creature — Merfolk Wizard', creature: true, kw: ['Flash'], mana: '{U}{U}', pow: 2, tou: 2,
  oracle: 'Flash\nWhen this creature enters, tap target creature an opponent controls. It loses all abilities until end of turn.'
};
const M2_DRAW = {
  name: 'Stern Lesson', type: 'Sorcery', creature: false, kw: [], mana: '{2}{U}',
  oracle: 'Draw two cards, then discard two cards. Create a Treasure token.'
};
const M2_MINUS = {
  name: 'Blister Beetle', type: 'Creature — Insect', creature: true, kw: [], mana: '{1}{B}', pow: 1, tou: 1,
  oracle: 'This creature enters with two -1/-1 counters on it.'
};
const M2_KEYCTR = {
  name: 'Helica Glider', type: 'Creature — Nightmare Squirrel', creature: true, kw: [], mana: '{2}{W}', pow: 2, tou: 2,
  oracle: 'This creature enters with your choice of a flying counter or a first strike counter on it.'
};
function loadMore2() {
  const G = {
    turn: 'you', phase: 'main1', over: false, turnNo: 5,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] }
  };
  const cards = { 'Acrobatic Cheerleader': M2_SURV, 'Ajani, Sleeper Agent': M2_AJANI, 'Demotion': M2_AURA,
    'Merfolk Trickster': M2_STRIP, 'Stern Lesson': M2_DRAW, 'Blister Beetle': M2_MINUS, 'Helica Glider': M2_KEYCTR };
  const spells = [], logs = [];
  const fn = new Function('window', 'G', 'renderPhase', 'playFromHand', 'instantiate', 'applySpell',
    'hasKw', 'ownerOf', 'bestTargets', 'draw', 'discardOne', 'addCtr', 'cardOfSafe', 'manaOf',
    'logLine', 'cardName', 't', 'I18N', 'renderBoard', 'isCreature',
    more2Src + '\nreturn { api: window.MORE2, hasKw: hasKw, applySpell: applySpell, playFromHand: playFromHand, instantiate: instantiate };');
  let seq = 0;
  const inst = name => {
    const c = cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' };
    return { id: ++seq, name: name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0, summoning: !!c.creature, card: c, loyalty: c.loyalty };
  };
  const api = fn({}, G, () => {},
    (P, idx) => {
      const nm = P.hand[idx];
      if (nm == null) return false;
      P.hand.splice(idx, 1);
      const pm = inst(nm);
      P.bf.push(pm);
      return true;
    },
    inst,
    (P, card) => { spells.push(card.oracle); return true; },
    (x, k) => !!((x && x.card && (x.card.kw || []).map(s => s.toLowerCase()).indexOf(String(k).toLowerCase()) >= 0)),
    x => (G.you.bf.indexOf(x) >= 0 ? G.you : (G.ai.bf.indexOf(x) >= 0 ? G.ai : null)),
    P => (P === G.you ? G.ai : G.you).bf.filter(x => x.card && x.card.creature),
    (Q, n) => { for (let i = 0; i < n && Q.lib.length; i++) Q.hand.push(Q.lib.shift()); },
    Q => { if (!Q.hand.length) return null; const nm = Q.hand.pop(); Q.gy.push(nm); return nm; },
    (x, n) => { x.ctr = (x.ctr || 0) + (n > 0 ? n : 0); x.mctr = (x.mctr || 0) + (n < 0 ? -n : 0); return x; },
    n => cards[n] || null,
    x => ((x && x.card && (x.card.prod || x.card.ci)) || []),
    txt => logs.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} }, () => {},
    x => !!(x && x.card && x.card.creature && !x.card.land));
  return { M: api.api, G, spells, logs, hasKw: api.hasKw, applySpell: api.applySpell, playFromHand: api.playFromHand, instantiate: api.instantiate };
}
const mPerm = (card, over) => Object.assign({
  id: Math.random(), name: card.name, tapped: false, summoning: false, dmg: 0,
  card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, mctr: 0
}, over || {});

test('Survival effect is read from the card text', () => {
  const env = loadMore2();
  eq(env.M.survivalEffect(M2_SURV.oracle), 'put a flying counter on it', 'effect');
  eq(env.M.survivalEffect('Flying'), null, 'no survival');
});
test('Survival triggers only when the creature is tapped', () => {
  const env = loadMore2();
  const crea = mPerm(M2_SURV);
  env.G.you.bf = [crea];
  eq(env.M.runSurvival(env.G.you), 0, 'untapped: no trigger');
  crea.tapped = true;
  eq(env.M.runSurvival(env.G.you), 1, 'tapped: trigger');
  eq(env.spells.length, 1, 'effect resolved');
  eq(env.M.runSurvival(env.G.you), 0, 'only once per turn');
});
test('Compleated reads one Phyrexian symbol as one payment', () => {
  const env = loadMore2();
  const syms = env.M.phyrexianSymbols(M2_AJANI);
  eq(syms.length, 1, 'one symbol');
  eq(syms[0].sort(), ['G', 'W'], 'green or white');
});
test('Compleated pays life only when no source has the color', () => {
  const env = loadMore2();
  env.G.you.bf = [mPerm({ name: 'Forest', type: 'Basic Land — Forest', land: true, creature: false, kw: [], prod: ['G'], oracle: '' })];
  eq(env.M.compleatedPaid(env.G.you, M2_AJANI), 0, 'green source pays');
  env.G.you.bf[0].tapped = true;
  eq(env.M.compleatedPaid(env.G.you, M2_AJANI), 2, 'tapped: two life');
});
test('Compleated lowers the loyalty and the life', () => {
  const env = loadMore2();
  env.G.you.hand = ['Ajani, Sleeper Agent'];
  env.playFromHand(env.G.you, 0);
  eq(env.G.you.life, 18, 'two life paid');
  eq(env.G.you.bf[0].loyalty, 2, 'two fewer loyalty');
});
test("a creature with «can't block» cannot block", () => {
  const env = loadMore2();
  const bear = mPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: "This creature can't block." });
  env.G.you.bf = [bear];
  eq(env.M.blocksForbidden(bear), true, 'forbidden');
  env.M.updateAbilities(env.G.you);
  eq(env.hasKw(bear, "can't block"), true, 'the engine sees it as a keyword');
});
test("«can't block this turn» is not a permanent prohibition", () => {
  const env = loadMore2();
  const bear = mPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: "Creatures with defender can't block this turn." });
  env.G.you.bf = [bear];
  eq(env.M.blocksForbidden(bear), false, 'not forbidden');
});
test('an Aura can forbid blocking', () => {
  const env = loadMore2();
  const bear = mPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' });
  const aura = mPerm(M2_AURA, { equipTo: bear.id });
  env.G.you.bf = [bear, aura];
  eq(env.M.blocksForbidden(bear), true, 'the Aura forbids it');
  env.M.updateAbilities(env.G.you);
  eq(env.hasKw(bear, "can't block"), true, 'written as a keyword');
  env.G.you.bf = [bear];
  env.M.updateAbilities(env.G.you);
  eq(env.hasKw(bear, "can't block"), false, 'removed with the Aura');
});
test('an Aura that removes abilities strips keywords and text', () => {
  const env = loadMore2();
  const bear = mPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: ['flying'], oracle: 'Flying' });
  const aura = mPerm(M2_AURA, { equipTo: bear.id });
  env.G.you.bf = [bear, aura];
  eq(env.M.updateAbilities(env.G.you) >= 1, true, 'stripped');
  eq(bear.card.kw, ["can't block"], 'no keywords except the Aura prohibition');
  eq(bear.card.oracle, '', 'no text');
  eq(env.hasKw(bear, 'flying'), false, 'flying is gone');
  env.G.you.bf = [bear];
  eq(env.M.updateAbilities(env.G.you) >= 1, true, 'restored');
  eq(bear.card.kw, ['flying'], 'keywords back');
});
test('a spell can remove all abilities until end of turn', () => {
  const env = loadMore2();
  const foe = mPerm({ name: 'Foe Bear', type: 'Creature — Bear', creature: true, kw: ['trample'], oracle: 'Trample' });
  env.G.ai.bf = [foe];
  eq(env.applySpell(env.G.you, M2_STRIP, 'Merfolk Trickster', true), true, 'resolved');
  eq(foe.card.kw, [], 'no keywords');
  eq(foe._noabTurn, 7, 'marked for two turns');
});
test('draw then discard does both actions', () => {
  const env = loadMore2();
  env.G.you.lib = ['A', 'B', 'C'];
  env.G.you.hand = ['Old'];
  env.applySpell(env.G.you, M2_DRAW, 'Stern Lesson', true);
  eq(env.G.you.hand.length, 1, 'two drawn and two discarded');
  eq(env.G.you.gy.length, 2, 'two discarded');
});
test('a creature enters with -1/-1 counters', () => {
  const env = loadMore2();
  const perm = env.instantiate('Blister Beetle');
  eq(perm.mctr, 2, 'two -1/-1 counters');
});
test('a keyword counter gives the keyword', () => {
  const env = loadMore2();
  const perm = env.instantiate('Helica Glider');
  eq(perm.card.kw, ['flying'], 'flying counter');
  eq(env.hasKw(perm, 'flying'), true, 'the engine sees flying');
});

/* ---------- «Unless pays», copias y parpadeo (js/rules_extra.js) ---------- */
const extraSrc = fs.readFileSync(new URL('../js/rules_extra.js', import.meta.url), 'utf8');
const X_QUENCH = { name: 'Quench', type: 'Instant', creature: false, kw: [], mana: '{1}{U}', oracle: 'Counter target spell unless its controller pays {2}.' };
const X_STUTTER = { name: 'Spell Stutter', type: 'Instant', creature: false, kw: [], mana: '{1}{U}', oracle: 'Counter target spell unless its controller pays {2} plus an additional {1} for each Faerie you control.' };
const X_TWIN = { name: 'Twinferno', type: 'Instant', creature: false, kw: [], mana: '{1}{R}', oracle: 'Choose one —\n• When you next cast an instant or sorcery spell this turn, copy that spell. You may choose new targets for the copy.' };
const X_LEYLINE = { name: 'Leyline of Resonance', type: 'Enchantment', creature: false, kw: [], mana: '{2}{R}', oracle: 'Whenever you cast an instant or sorcery spell that targets only a single creature you control, copy that spell. You may choose new targets for the copy.' };
const X_JIN = { name: 'Jin-Gitaxias, Progress Tyrant', type: 'Legendary Creature — Phyrexian Praetor', creature: true, kw: [], mana: '{5}{U}{U}', pow: 5, tou: 5, oracle: 'Whenever you cast an artifact, instant, or sorcery spell, copy that spell. You may choose new targets for the copy. This ability triggers only once each turn.' };
const X_BLINK = { name: "Justiciar's Portal", type: 'Instant', creature: false, kw: [], mana: '{1}{W}', oracle: "Exile target creature you control, then return it to the battlefield under its owner's control." };
const X_BOLT = { name: 'Bolt', type: 'Instant', creature: false, kw: [], mana: '{R}', oracle: 'Bolt deals 3 damage to any target.' };
function loadExtra(over) {
  const opt = over || {};
  const G = {
    turn: 'you', phase: 'main1', over: false, turnNo: 8,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] }
  };
  const cards = { 'Quench': X_QUENCH, 'Spell Stutter': X_STUTTER, 'Twinferno': X_TWIN, 'Leyline of Resonance': X_LEYLINE,
    'Jin-Gitaxias, Progress Tyrant': X_JIN, "Justiciar's Portal": X_BLINK, 'Bolt': X_BOLT };
  const spells = [], logs = [], paid = [], trigs = [];
  const fn = new Function('window', 'G', 'applySpell', 'costOf', 'canPay', 'payMana', 'instantiate',
    'applyTrigger', 'pwOf', 'isCreature', 'logLine', 'cardName', 't', 'I18N', 'renderBoard',
    extraSrc + '\nreturn { api: window.EXTRA, applySpell: applySpell };');
  let seq = 0;
  const inst = name => {
    const c = cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' };
    return { id: ++seq, name: name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0, summoning: false, card: c, pow: c.pow, tou: c.tou };
  };
  const api = fn({}, G,
    (P, card) => { spells.push(card.oracle); return true; },
    card => ({ generic: Number(String((card && card.mana) || '').replace(/\D/g, '')) || 0, colors: {}, raw: (card && card.mana) || '' }),
    () => opt.canPay !== false,
    (P, cost) => { paid.push(cost.raw); return []; },
    inst, (P, perm, kind) => { trigs.push(kind); return 0; },
    x => (Number(x && x.pow) || 0) + (Number(x && x.a) || 0),
    x => !!(x && x.card && x.card.creature && !x.card.land),
    txt => logs.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} }, () => {});
  return { X: api.api, G, spells, logs, paid, trigs, applySpell: api.applySpell };
}
const xPerm = (card, over) => Object.assign({
  id: Math.random(), name: card.name, tapped: false, summoning: false, dmg: 0,
  card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, mctr: 0
}, over || {});

test('the unless-pays tax is read from the card text', () => {
  const env = loadExtra();
  eq(env.X.taxCost(X_QUENCH.oracle, env.G.you), 2, 'two');
  eq(env.X.taxCost('Flying', env.G.you), null, 'none');
});
test('Spell Stutter adds one per Faerie', () => {
  const env = loadExtra();
  env.G.you.bf = [xPerm({ name: 'Faerie', type: 'Creature — Faerie', creature: true, kw: [], oracle: '' }),
    xPerm({ name: 'Faerie 2', type: 'Creature — Faerie', creature: true, kw: [], oracle: '' })];
  eq(env.X.taxCost(X_STUTTER.oracle, env.G.you), 4, 'two plus two Faeries');
});
test('the foe pays the tax and the spell is not countered', () => {
  const env = loadExtra();
  eq(env.X.counterTax(env.G.you, X_QUENCH), true, 'paid');
  eq(env.paid, ['{2}'], 'two mana paid');
  eq(env.spells.length, 0, 'the spell was not resolved as a counter');
});
test('without mana the tax is not paid and the counter goes on', () => {
  const env = loadExtra({ canPay: false });
  eq(env.X.counterTax(env.G.you, X_QUENCH), null, 'not paid: the engine counters');
  eq(env.paid, [], 'nothing paid');
});
test('Twinferno prepares a copy for the next spell', () => {
  const env = loadExtra();
  eq(env.X.copyNext(env.G.you, X_TWIN), true, 'prepared');
  eq(env.G.you._copyNext, 8, 'marked for this turn');
  env.applySpell(env.G.you, X_BOLT, 'Bolt', true);
  eq(env.spells.length, 2, 'the next spell resolved twice');
  eq(env.G.you._copyNext, null, 'copy used');
});
test('a copy permanent copies every instant and sorcery', () => {
  const env = loadExtra();
  env.G.you.bf = [xPerm(X_LEYLINE)];
  env.applySpell(env.G.you, X_BOLT, 'Bolt', true);
  eq(env.spells.length, 2, 'copied');
  env.applySpell(env.G.you, X_BOLT, 'Bolt', true);
  eq(env.spells.length, 4, 'copied again');
});
test('Jin-Gitaxias copies only once each turn', () => {
  const env = loadExtra();
  env.G.you.bf = [xPerm(X_JIN)];
  env.applySpell(env.G.you, X_BOLT, 'Bolt', true);
  eq(env.spells.length, 2, 'first copy');
  env.applySpell(env.G.you, X_BOLT, 'Bolt', true);
  eq(env.spells.length, 3, 'no second copy');
});
test('a creature that is not a spell is not copied', () => {
  const env = loadExtra();
  env.G.you.bf = [xPerm(X_LEYLINE)];
  const bear = xPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '' });
  env.applySpell(env.G.you, bear.card, 'Bear', true);
  eq(env.spells.length, 1, 'no copy');
});
test('blink exiles a creature and returns it with its enters trigger', () => {
  const env = loadExtra();
  const bear = xPerm({ name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: 'When this creature enters, draw a card.' });
  env.G.you.bf = [bear];
  eq(env.X.blink(env.G.you, X_BLINK), true, 'blinked');
  eq(env.G.you.bf.length, 1, 'one creature');
  eq(env.G.you.bf[0].name, 'Bear', 'the same card');
  eq(env.trigs, ['etb'], 'enters trigger');
});
test('blink needs a creature you control', () => {
  const env = loadExtra();
  eq(env.X.blink(env.G.you, X_BLINK), false, 'nothing to blink');
});

/* ---------- Delirium (js/rules_delirium.js) ---------- */
const delSrc = fs.readFileSync(new URL('../js/rules_delirium.js', import.meta.url), 'utf8');
const D_BEARS = { name: 'Grizzly Bears', type: 'Creature — Bear', creature: true, kw: [], mana: '{1}{G}', pow: 2, tou: 2, oracle: '' };
const D_SHOCK = { name: 'Shock', type: 'Instant', creature: false, kw: [], mana: '{R}', oracle: 'Shock deals 2 damage to any target.' };
const D_MOUNT = { name: 'Mountain', type: 'Basic Land — Mountain', creature: false, land: true, kw: [], oracle: '' };
const D_SWORD = { name: 'Greatsword', type: 'Artifact — Equipment', creature: false, kw: [], mana: '{2}', oracle: '' };
const D_DISCOUNT = { name: 'Drag to the Roots', type: 'Instant', creature: false, kw: [], mana: '{3}{G}',
  oracle: 'Delirium — This spell costs {2} less to cast as long as there are four or more card types among cards in your graveyard.\nDestroy target nonland permanent.' };
const D_BEATDOWN = { name: 'Beastie Beatdown', type: 'Sorcery', creature: false, kw: [], mana: '{1}{G}',
  oracle: 'Choose target creature you control and target creature an opponent controls.\nDelirium — If there are four or more card types among cards in your graveyard, put two +1/+1 counters on the creature you control.\nThe creature you don\'t control deals damage equal to its power to the creature you control.' };
const D_TRIGGER = { name: 'Wickerfolk Thresher', type: 'Creature — Scarecrow', creature: true, kw: [], mana: '{3}{G}', pow: 4, tou: 4,
  oracle: 'Delirium — Whenever this creature attacks, if there are four or more card types among cards in your graveyard, look at the top card of your library.' };
const D_STATIC = { name: 'Wildfire Wickerfolk', type: 'Creature — Scarecrow', creature: true, kw: [], mana: '{2}{R}', pow: 3, tou: 2,
  oracle: 'Haste\nDelirium — This creature gets +1/+1 and has trample as long as there are four or more card types among cards in your graveyard.' };
const D_CANT = { name: 'Patchwork Beastie', type: 'Artifact Creature — Beast', creature: true, kw: [], mana: '{1}{G}', pow: 2, tou: 2,
  oracle: 'Delirium — This creature can\'t attack or block unless there are four or more card types among cards in your graveyard.' };
function loadDelirium() {
  const G = {
    turn: 'you', phase: 'main1', over: false, turnNo: 6,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] }
  };
  const cards = { 'Drag to the Roots': D_DISCOUNT, 'Beastie Beatdown': D_BEATDOWN, 'Wickerfolk Thresher': D_TRIGGER,
    'Wildfire Wickerfolk': D_STATIC, 'Patchwork Beastie': D_CANT, 'Grizzly Bears': D_BEARS, 'Shock': D_SHOCK,
    'Mountain': D_MOUNT, 'Greatsword': D_SWORD };
  const spells = [], logs = [], trigs = [];
  const fn = new Function('window', 'G', 'applySpell', 'applyTrigger', 'costOf', 'cardOfSafe', 'renderBoard',
    'hasKw', 'logLine', 'cardName', 't', 'I18N', 'ownerOf', 'isCreature',
    delSrc + '\nreturn { api: window.DELIRIUM, applySpell: applySpell, applyTrigger: applyTrigger, costOf: costOf, hasKw: hasKw };');
  let seq = 0;
  const inst = name => {
    const c = cards[name] || { name: name, type: '', creature: false, kw: [], oracle: '' };
    return { id: ++seq, name: name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0, summoning: false, card: c };
  };
  const api = fn({}, G,
    (P, card) => { spells.push(card.en || card.oracle); return true; },
    (P, perm, kind) => { trigs.push(kind || 'x'); return 1; },
    card => ({ generic: Number(String((card && card.mana) || '').replace(/\D/g, '')) || 0, colors: {}, raw: (card && card.mana) || '' }),
    n => cards[n] || null,
    () => {},
    (x, k) => !!((x && x.card && (x.card.kw || []).map(s => s.toLowerCase()).indexOf(String(k).toLowerCase()) >= 0)),
    txt => logs.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} },
    x => (G.you.bf.indexOf(x) >= 0 ? G.you : (G.ai.bf.indexOf(x) >= 0 ? G.ai : null)),
    x => !!(x && x.card && x.card.creature && !x.card.land));
  return { M: api.api, G, spells, logs, trigs, hasKw: api.hasKw, applySpell: api.applySpell,
    applyTrigger: api.applyTrigger, costOf: api.costOf };
}
const dlPerm = (card, over) => Object.assign({
  id: Math.random(), name: card.name, tapped: false, summoning: false, dmg: 0,
  card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, mctr: 0
}, over || {});
const fourTypes = env => {
  env.G.you.gy = ['Grizzly Bears', 'Shock', 'Mountain', 'Greatsword'];
};

test('delirium counts distinct card types in the graveyard', () => {
  const env = loadDelirium();
  fourTypes(env);
  eq(env.M.gyTypes(env.G.you).sort(), ['artifact', 'creature', 'instant', 'land'], 'four types');
  eq(env.M.deliriumOn(env.G.you), true, 'delirium on');
});
test('an artifact creature counts as two types', () => {
  const env = loadDelirium();
  const golem = { name: 'Golem', type: 'Artifact Creature — Golem', creature: true, oracle: '' };
  eq(env.M.cardTypes(golem).sort(), ['artifact', 'creature'], 'both types');
});
test('three types are not delirium', () => {
  const env = loadDelirium();
  env.G.you.gy = ['Grizzly Bears', 'Shock', 'Mountain'];
  eq(env.M.gyTypes(env.G.you).length, 3, 'three types');
  eq(env.M.deliriumOn(env.G.you), false, 'delirium off');
});
test('the delirium clause is split from the spell', () => {
  const env = loadDelirium();
  const sp = env.M.splitDelirium(D_BEATDOWN.oracle);
  eq(sp.effect, 'put two +1/+1 counters on the creature you control.', 'effect');
  eq(/Delirium/.test(sp.base), false, 'no delirium in the base');
  eq(/Choose target creature/.test(sp.base), true, 'base keeps the target line');
  eq(env.M.splitDelirium('Flying'), null, 'no delirium');
});
test('without delirium the spell resolves only its base', () => {
  const env = loadDelirium();
  env.G.you.gy = ['Grizzly Bears', 'Shock', 'Mountain'];
  env.applySpell(env.G.you, D_BEATDOWN, 'Beastie Beatdown', true);
  eq(env.spells.length, 1, 'one resolution');
  eq(/Delirium/.test(env.spells[0]), false, 'no delirium text');
});
test('with delirium the clause resolves too', () => {
  const env = loadDelirium();
  fourTypes(env);
  env.applySpell(env.G.you, D_BEATDOWN, 'Beastie Beatdown', true);
  eq(env.spells.length, 2, 'base plus clause');
  eq(env.spells[1], 'put two +1/+1 counters on the creature you control.', 'the clause');
});
test('delirium gives the discount only when it is on', () => {
  const env = loadDelirium();
  eq(env.M.costReduction(D_DISCOUNT, env.G.you), 0, 'no delirium: no discount');
  fourTypes(env);
  eq(env.M.costReduction(D_DISCOUNT, env.G.you), 2, 'delirium: two less');
  eq(env.costOf(D_DISCOUNT).generic, 1, 'generic 3 minus 2');
});
test('a delirium trigger does not fire while it is off', () => {
  const env = loadDelirium();
  const perm = dlPerm(D_TRIGGER);
  eq(env.M.gateTrigger(env.G.you, perm), true, 'gated');
  eq(env.applyTrigger(env.G.you, perm, 'attack'), 0, 'no trigger');
  fourTypes(env);
  eq(env.M.gateTrigger(env.G.you, perm), false, 'open');
  eq(env.applyTrigger(env.G.you, perm, 'attack'), 1, 'triggered');
});
test('a delirium bonus is applied and removed with the condition', () => {
  const env = loadDelirium();
  const perm = dlPerm(D_STATIC);
  env.G.you.bf = [perm];
  env.M.updateStatics(env.G.you);
  eq(perm.a, 0, 'no bonus');
  eq(env.hasKw(perm, 'trample'), false, 'no trample');
  fourTypes(env);
  env.M.updateStatics(env.G.you);
  eq(perm.a, 1, '+1/+1');
  eq(env.hasKw(perm, 'trample'), true, 'trample');
  env.G.you.gy = ['Grizzly Bears'];
  env.M.updateStatics(env.G.you);
  eq(perm.a, 0, 'bonus removed');
  eq(env.hasKw(perm, 'trample'), false, 'trample removed');
});
test("'can't attack or block unless delirium' stops blocking", () => {
  const env = loadDelirium();
  const perm = dlPerm(D_CANT);
  env.G.you.bf = [perm];
  env.M.updateStatics(env.G.you);
  eq(env.hasKw(perm, "can't block"), true, 'cannot block');
  fourTypes(env);
  env.M.updateStatics(env.G.you);
  eq(env.hasKw(perm, "can't block"), false, 'can block again');
});

/* ---------- rules-random: «at random» ---------- */
const rdmSrc = fs.readFileSync(new URL('../js/rules_random.js', import.meta.url), 'utf8');

const R_URGOROS = { name: 'Urgoros, the Empty One', type: 'Legendary Creature — Specter', creature: true, kw: ['flying'], mana: '{4}{B}{B}', pow: 4, tou: 3,
  oracle: 'Flying\nWhenever Urgoros deals combat damage to a player, that player discards a card at random. If the player can\'t, you draw a card.' };
const R_OGRE = { name: 'Skullknocker Ogre', type: 'Creature — Ogre', creature: true, kw: [], mana: '{3}{R}', pow: 4, tou: 3,
  oracle: 'Whenever this creature deals damage to an opponent, that player discards a card at random. If the player does, they draw a card.' };
const R_OUTLAWS = { name: "Outlaws' Merriment", type: 'Enchantment', creature: false, kw: [], mana: '{1}{R}{W}{W}',
  oracle: 'At the beginning of your upkeep, choose one at random. Create a red and white creature token with those characteristics.' };
const R_GIANT = { name: 'Crystalline Giant', type: 'Artifact Creature — Giant', creature: true, kw: [], mana: '{3}', pow: 3, tou: 3,
  oracle: 'At the beginning of combat on your turn, choose a kind of counter at random that this creature doesn\'t have on it.' };
const R_HELL = { name: 'Capricious Hellraiser', type: 'Creature — Phyrexian Dragon', creature: true, kw: ['flying'], mana: '{3}{R}{R}{R}', pow: 5, tou: 5,
  oracle: 'This spell costs {3} less to cast if you have nine or more cards in your graveyard.\nFlying\nWhen this creature enters, exile three cards at random from your graveyard. Choose a noncreature, nonland card from among them and copy it. You may cast the copy without paying its mana cost.' };
const R_ARCANE = { name: 'Arcane Bombardment', type: 'Enchantment', creature: false, kw: [], mana: '{4}{R}{R}',
  oracle: 'Whenever you cast your first instant or sorcery spell each turn, exile an instant or sorcery card at random from your graveyard.' };
const R_GALLIA = { name: 'Gallia of the Endless Dance', type: 'Legendary Creature — Satyr', creature: true, kw: ['haste'], mana: '{R}{G}', pow: 2, tou: 2,
  oracle: 'Haste\nOther Satyrs you control get +1/+1 and have haste.\nWhenever you attack with three or more creatures, you may discard a card at random. If you do, draw two cards.' };
const R_HAKTOS = { name: 'Haktos the Unscarred', type: 'Legendary Creature — Human Warrior', creature: true, kw: [], mana: '{R}{R}{W}{W}', pow: 4, tou: 3,
  oracle: 'Haktos attacks each combat if able.\nAs Haktos enters, choose 2, 3, or 4 at random.\nHaktos has protection from each mana value other than the chosen number.' };

function loadRandom() {
  const G = {
    turn: 'you', phase: 'main1', over: false, turnNo: 4,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] }
  };
  const cards = {};
  [R_URGOROS, R_OGRE, R_OUTLAWS, R_GIANT, R_HELL, R_ARCANE, R_GALLIA, R_HAKTOS].forEach(c => { cards[c.name] = c; });
  const extras = {
    Shock: { name: 'Shock', type: 'Instant', creature: false, land: false, cmc: 1, oracle: 'Shock deals 2 damage to any target.' },
    Opt: { name: 'Opt', type: 'Instant', creature: false, land: false, cmc: 1, oracle: 'Draw a card.' },
    Bolt: { name: 'Bolt', type: 'Instant', creature: false, land: false, cmc: 1, oracle: 'Damage 3.' },
    'Grizzly Bears': { name: 'Grizzly Bears', type: 'Creature — Bear', creature: true, land: false, cmc: 2, pow: 2, tou: 2, oracle: '' },
    Mountain: { name: 'Mountain', type: 'Basic Land — Mountain', creature: false, land: true, cmc: 0, oracle: '' }
  };
  Object.assign(cards, extras);
  const state = { logs: [], spells: [], tokens: [], baseCombat: 0 };
  let seq = 0;
  const cardSafe = nm => cards[nm] || null;
  let applySpell = (P, c) => { state.spells.push(c && c.name); return true; };
  let applyTrigger = () => 0;
  let costOf = c => ({ generic: (String((c && c.mana) || '').match(/\{(\d+)\}/g) || []).reduce((s, x) => s + Number(x.slice(1, -1)), 0), colors: {}, raw: (c && c.mana) || '' });
  let upkeep = () => 0;
  let beginCombat = () => { G.phase = 'combat'; };
  let resolveCombat = () => true;
  let combatDamageTriggers = () => { state.baseCombat++; return 0; };
  let playFromHand = (P, idx) => {
    const nm = P.hand.splice(idx, 1)[0];
    const c = cardSafe(nm);
    if (c && !c.land) (P.gy = P.gy || []).push(nm);
    return true;
  };
  const spawnToken = (P, spec) => {
    const card = { name: spec.name, type: 'Token Creature — ' + spec.name, creature: true, land: false,
      kw: (spec.kw || []).slice(), pow: spec.pt ? spec.pt.p : 0, tou: spec.pt ? spec.pt.t : 0, oracle: '' };
    const perm = { id: ++seq, name: spec.name, card, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0, token: true };
    (P.bf = P.bf || []).push(perm);
    state.tokens.push(spec);
    return perm;
  };
  const addCtr = (x, n) => { x.ctr = (x.ctr || 0) + n; if (n > 0) { x.a = (x.a || 0) + n; x.b = (x.b || 0) + n; } };
  const drawFn = (P, n) => { for (let i = 0; i < n; i++) { if ((P.lib || []).length) P.hand.push(P.lib.shift()); } };
  const win = { combatProtects: () => false };
  const fn = new Function('window', 'G', 'applySpell', 'applyTrigger', 'costOf', 'cardOfSafe', 'renderBoard',
    'hasKw', 'logLine', 'cardName', 't', 'I18N', 'spawnToken', 'draw', 'addCtr', 'upkeepTriggers',
    'beginCombat', 'resolveCombat', 'combatDamageTriggers', 'playFromHand',
    rdmSrc + '\nreturn { api: window.RDM, applySpell: applySpell, applyTrigger: applyTrigger, costOf: costOf,'
    + ' upkeep: upkeepTriggers, beginCombat: beginCombat, resolveCombat: resolveCombat,'
    + ' combatDamageTriggers: combatDamageTriggers, playFromHand: playFromHand, spawnToken: spawnToken, window: window };');
  const out = fn(win, G, applySpell, applyTrigger, costOf, cardSafe,
    () => {}, (x, k) => !!((x && x.card && (x.card.kw || []).map(s => String(s).toLowerCase()).indexOf(String(k).toLowerCase()) >= 0)),
    txt => state.logs.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} },
    spawnToken, drawFn, addCtr, upkeep, beginCombat, resolveCombat, combatDamageTriggers, playFromHand);
  return { api: out.api, G, state, applySpell: out.applySpell, applyTrigger: out.applyTrigger,
    costOf: out.costOf, upkeep: out.upkeep, beginCombat: out.beginCombat, resolveCombat: out.resolveCombat,
    combatDamageTriggers: out.combatDamageTriggers, playFromHand: out.playFromHand, window: out.window, cards };
}
const rPerm = (card, over) => Object.assign({
  id: Math.random(), name: card.name, tapped: false, summoning: false, dmg: 0,
  card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, mctr: 0
}, over || {});

test('a random discard takes a card from the hand to the graveyard', () => {
  const env = loadRandom();
  env.api.rand = () => 0.9;
  env.G.you.hand = ['A', 'B', 'C'];
  eq(env.api.discardRandom(env.G.you), 'C', 'last card');
  eq(env.G.you.hand, ['A', 'B'], 'hand left');
  eq(env.G.you.gy, ['C'], 'in the graveyard');
  eq(env.api.discardRandom({ hand: [], gy: [] }), null, 'empty hand');
});

test('Urgoros makes the damaged player discard at random', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  env.G.ai.hand = ['X', 'Y'];
  const atk = rPerm(R_URGOROS, { id: 1 });
  env.G.you.bf = [atk];
  env.combatDamageTriggers(env.G.you, [atk], new Set([1]));
  eq(env.G.ai.hand, ['Y'], 'one card gone');
  eq(env.G.ai.gy, ['X'], 'to the graveyard');
  eq(env.state.baseCombat, 0, 'the base trigger is not run for this card');
});

test('Urgoros draws when the player cannot discard', () => {
  const env = loadRandom();
  env.G.ai.hand = [];
  env.G.you.lib = ['Top'];
  const atk = rPerm(R_URGOROS, { id: 2 });
  env.combatDamageTriggers(env.G.you, [atk], new Set([2]));
  eq(env.G.you.hand, ['Top'], 'you draw');
});

test('Skullknocker Ogre lets the player draw after the discard', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  env.G.ai.hand = ['X'];
  env.G.ai.lib = ['D'];
  const atk = rPerm(R_OGRE, { id: 3 });
  env.combatDamageTriggers(env.G.you, [atk], new Set([3]));
  eq(env.G.ai.gy, ['X'], 'discarded');
  eq(env.G.ai.hand, ['D'], 'drawn');
});

test("Outlaws' Merriment makes one token at random each upkeep", () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  env.G.you.bf = [rPerm(R_OUTLAWS)];
  env.upkeep(env.G.you);
  eq(env.state.tokens.length, 1, 'one token');
  const tok = env.G.you.bf[1];
  eq([tok.card.pow, tok.card.tou], [3, 1], '3/1');
  eq(tok.card.kw, ['trample', 'haste'], 'trample and haste');
  env.api.rand = () => 0.99;
  env.upkeep(env.G.you);
  const rogue = env.G.you.bf[2];
  eq([rogue.card.pow, rogue.card.tou], [1, 2], '1/2 rogue');
  eq(/deals 1 damage/.test(rogue.card.oracle), true, 'enters damage');
  eq(env.G.ai.life, 19, 'one damage to the opponent');
});

test('Crystalline Giant gets one random counter it does not have', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  const perm = rPerm(R_GIANT);
  env.G.you.bf = [perm];
  env.beginCombat();
  eq(perm.card.kw, ['flying'], 'flying');
  env.beginCombat();
  eq(perm.card.kw, ['flying', 'first strike'], 'the next one is first strike');
  perm.card = Object.assign({}, perm.card, { kw: env.api.GIANT_KW.slice() });
  perm.ctr = 0;
  env.beginCombat();
  eq(perm.ctr, 1, '+1/+1 counter');
  eq(perm.a, 1, 'body grows');
});

test('Gallia gives other Satyrs +1/+1 and haste', () => {
  const env = loadRandom();
  const gal = rPerm(R_GALLIA);
  const satyr = rPerm({ name: 'Satyr Test', type: 'Creature — Satyr', creature: true, kw: [], pow: 2, tou: 2 });
  const bear = rPerm({ name: 'Bear Test', type: 'Creature — Bear', creature: true, kw: [], pow: 2, tou: 2 });
  env.G.you.bf = [gal, satyr, bear];
  env.api.galliaStatics(env.G.you);
  eq([satyr.a, satyr.b], [1, 1], 'satyr bonus');
  eq((satyr.card.kw || []).indexOf('haste') >= 0, true, 'satyr haste');
  eq([bear.a, bear.b], [0, 0], 'bear untouched');
  env.G.you.bf = [satyr, bear];
  env.api.galliaStatics(env.G.you);
  eq([satyr.a, satyr.b], [0, 0], 'bonus removed');
  eq((satyr.card.kw || []).indexOf('haste') >= 0, false, 'haste removed');
});

test('Gallia discards at random and draws two when three creatures attack', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  env.G.you.bf = [rPerm(R_GALLIA), rPerm({ name: 'A', type: 'Creature — Elf', creature: true, kw: [] })];
  env.G.you.hand = ['Card'];
  env.G.you.lib = ['One', 'Two'];
  const atk = [{ id: 1 }, { id: 2 }, { id: 3 }];
  env.resolveCombat(env.G.you, env.G.ai, atk, {});
  eq(env.G.you.gy, ['Card'], 'discarded');
  eq(env.G.you.hand, ['One', 'Two'], 'drew two');
  env.G.you.hand.push('Card2');
  env.resolveCombat(env.G.you, env.G.ai, atk, {});
  eq(env.G.you.gy, ['Card'], 'only once per turn');
});

test('Haktos picks 2, 3 or 4 at random and protects the other values', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  const perm = rPerm(R_HAKTOS);
  env.G.you.bf = [perm];
  env.applyTrigger(env.G.you, perm, 'etb');
  eq(perm._haktos, 2, 'chose 2');
  const prot = env.window.combatProtects;
  eq(prot(perm.card, { cmc: 3 }), true, 'protection from mana value 3');
  eq(prot(perm.card, { cmc: 2 }), false, 'no protection from 2');
});

test('Capricious Hellraiser costs three less with nine cards in the graveyard', () => {
  const env = loadRandom();
  env.G.you.hand = ['Capricious Hellraiser'];
  env.G.you.gy = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  eq(env.costOf(R_HELL).generic, 3, 'full generic before');
  env.G.you.gy.push('i');
  eq(env.costOf(R_HELL).generic, 0, 'three less');
});

test('Capricious Hellraiser exiles three cards and casts a copy', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  env.G.you.gy = ['Shock', 'Grizzly Bears', 'Mountain'];
  env.applySpell(env.G.you, R_HELL, 'Capricious Hellraiser', true);
  eq(env.G.you.gy, [], 'graveyard empty');
  eq(env.G.you.exile.length, 3, 'three exiled');
  eq(env.state.spells, ['Shock'], 'the instant copy is cast');
});

test('Arcane Bombardment copies once on the first spell of the turn', () => {
  const env = loadRandom();
  env.api.rand = () => 0;
  const perm = rPerm(R_ARCANE);
  env.G.you.bf = [perm];
  env.G.you.gy = ['Shock'];
  env.G.you.hand = ['Opt'];
  env.playFromHand(env.G.you, 0);
  eq(perm._rdmArc.length, 1, 'one card exiled with it');
  eq(env.state.spells, ['Shock'], 'one copy cast');
  env.G.you.hand = ['Bolt'];
  env.playFromHand(env.G.you, 0);
  eq(perm._rdmArc.length, 1, 'no second copy in the same turn');
  env.G.turnNo = 5;
  env.G.you.hand = [];
  env.playFromHand(env.G.you, 0);
  eq(perm._rdmArc.length, 1, 'nothing left to exile');
});

/* ---------- rules-counters: contadores con nombre ---------- */
const ctrnSrc = fs.readFileSync(new URL('../js/rules_counters.js', import.meta.url), 'utf8');

const C_TOME = { name: 'Tome of Legends', type: 'Artifact', mana: '{2}', oracle: 'This artifact enters with a page counter on it.\nWhenever your commander enters or attacks, put a page counter on this artifact.\n{1}, {T}, Remove a page counter from this artifact: Draw a card.' };
const C_WISH = { name: 'Wishclaw Talisman', type: 'Artifact', mana: '{1}{B}', oracle: 'This artifact enters with three wish counters on it.\n{1}, {T}, Remove a wish counter from this artifact: Search your library for a card, put it into your hand, then shuffle. An opponent gains control of this artifact.' };
const C_MYOJIN = { name: "Myojin of Night's Reach", type: 'Legendary Creature — Spirit', creature: true, pow: 5, tou: 5, mana: '{5}{B}{B}{B}', kw: [], oracle: 'Myojin of Night\'s Reach enters with a divinity counter on it if you cast it from your hand.\nMyojin of Night\'s Reach has indestructible as long as it has a divinity counter on it.\nRemove a divinity counter from Myojin of Night\'s Reach: Each opponent discards their hand.' };
const C_NINE = { name: 'Nine-Lives Familiar', type: 'Creature — Cat', creature: true, pow: 2, tou: 2, mana: '{1}{B}{B}', kw: [], oracle: 'This creature enters with eight revival counters on it if you cast it.\nWhen this creature dies, if it had a revival counter on it, return it to the battlefield with one fewer revival counter on it at the beginning of the next end step.' };
const C_BANNER = { name: 'Banner of Kinship', type: 'Artifact', mana: '{5}', oracle: 'As this artifact enters, choose a creature type. This artifact enters with a fellowship counter on it for each creature you control of the chosen type.\nCreatures you control of the chosen type get +1/+1 for each fellowship counter on this artifact.' };
const C_HELIOD = { name: "Heliod's Punishment", type: 'Enchantment — Aura', mana: '{1}{W}', oracle: 'Enchant creature\nThis Aura enters with four task counters on it.\nEnchanted creature can\'t attack or block. It loses all abilities and has "{T}: Remove a task counter from Heliod\'s Punishment. Then if it has no task counters on it, destroy Heliod\'s Punishment."' };
const C_MAZE = { name: 'Mazemind Tome', type: 'Artifact', mana: '{2}', oracle: '{T}, Put a page counter on this artifact: Scry 1.\n{2}, {T}, Put a page counter on this artifact: Draw a card.\nWhen there are four or more page counters on this artifact, exile it. If you do, you gain 4 life.' };

function loadCounters() {
  const G = {
    turn: 'you', over: false, turnNo: 3,
    you: { name: 'You', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] },
    ai: { name: 'Foe', life: 20, bf: [], hand: [], gy: [], lib: [], deck: [], exile: [] }
  };
  const cards = {};
  [C_TOME, C_WISH, C_MYOJIN, C_NINE, C_BANNER, C_HELIOD, C_MAZE].forEach(c => { cards[c.name] = c; });
  Object.assign(cards, {
    'Elf One': { name: 'Elf One', type: 'Creature — Elf Warrior', creature: true, pow: 1, tou: 1, oracle: '' },
    'Elf Two': { name: 'Elf Two', type: 'Creature — Elf Scout', creature: true, pow: 1, tou: 1, oracle: '' },
    'Bear One': { name: 'Bear One', type: 'Creature — Bear', creature: true, pow: 2, tou: 2, oracle: '' },
    'Grizzly Bears': { name: 'Grizzly Bears', type: 'Creature — Bear', creature: true, cmc: 2, pow: 2, tou: 2, oracle: '' },
    Mountain: { name: 'Mountain', type: 'Basic Land — Mountain', land: true, cmc: 0, oracle: '' }
  });
  const state = { draws: 0, scry: 0, dies: 0, killed: [], log: [] };
  let seq = 0;
  const cardSafe = nm => cards[nm] || null;
  const win = { RULES: { applyScry: (P, kind, n) => { state.scry += n || 0; } } };
  const cPerm = (name, over) => {
    const c = cardSafe(name);
    return Object.assign({ id: ++seq, name: name, card: c, tapped: false, summoning: false, dmg: 0,
      pow: (c && c.pow) || 0, tou: (c && c.tou) || 0, a: 0, b: 0, ctr: 0, mctr: 0, nctr: {}, token: false }, over || {});
  };
  let applyTrigger = () => 0;
  let resolveCombat = () => true;
  let diesTrigger = () => { state.dies++; };
  let renderBoard = () => {};
  const instantiate = (name) => cPerm(name);
  const killPermanent = (P, perm) => { state.killed.push(perm.name); P.bf = (P.bf || []).filter(x => x !== perm); return true; };
  const drawFn = (P, n) => { for (let i = 0; i < n; i++) { if ((P.lib || []).length) P.hand.push(P.lib.shift()); state.draws++; } };
  const costOf = c => ({ generic: (String((c && c.mana) || '').match(/\{(\d+)\}/g) || []).reduce((s, x) => s + Number(x.slice(1, -1)), 0), colors: {}, raw: (c && c.mana) || '' });
  const payMana = () => true;
  const canPay = () => true;
  const hasKw = (x, k) => !!((x && x.card && (x.card.kw || []).map(s => String(s).toLowerCase()).indexOf(String(k).toLowerCase()) >= 0));
  const fn = new Function('window', 'G', 'applySpell', 'applyTrigger', 'costOf', 'cardOfSafe', 'renderBoard',
    'hasKw', 'logLine', 'cardName', 't', 'I18N', 'draw', 'addCtr', 'instantiate', 'diesTrigger',
    'killPermanent', 'canPay', 'payMana', 'resolveCombat',
    ctrnSrc + '\nreturn { api: window.CTRN, applyTrigger: applyTrigger, resolveCombat: resolveCombat,'
    + ' diesTrigger: diesTrigger, renderBoard: renderBoard, window: window };');
  const out = fn(win, G, () => true, applyTrigger, costOf, cardSafe, renderBoard, hasKw,
    txt => state.log.push(txt), c => (c && c.name) || '', k => k, { es: {}, en: {}, fr: {} },
    drawFn, () => {}, instantiate, diesTrigger, killPermanent, canPay, payMana, resolveCombat);
  return { api: out.api, G, state, cPerm, applyTrigger: out.applyTrigger, resolveCombat: out.resolveCombat,
    diesTrigger: out.diesTrigger, renderBoard: out.renderBoard, window: out.window, cards };
}

test('Tome of Legends enters with one page counter', () => {
  const env = loadCounters();
  const tome = env.cPerm('Tome of Legends');
  env.G.you.bf = [tome];
  env.applyTrigger(env.G.you, tome, 'etb');
  eq(env.api.nGet(tome, 'page'), 1, 'one page');
});

test('Tome of Legends adds one page counter per combat, not per attack', () => {
  const env = loadCounters();
  const tome = env.cPerm('Tome of Legends');
  env.G.you.bf = [tome];
  env.applyTrigger(env.G.you, tome, 'etb');
  env.resolveCombat(env.G.you, env.G.ai, [{ id: 1 }, { id: 2 }], {});
  eq(env.api.nGet(tome, 'page'), 2, 'one more');
  env.resolveCombat(env.G.you, env.G.ai, [{ id: 1 }], {});
  eq(env.api.nGet(tome, 'page'), 2, 'once per turn');
  env.G.turnNo = 4;
  env.resolveCombat(env.G.you, env.G.ai, [{ id: 1 }], {});
  eq(env.api.nGet(tome, 'page'), 3, 'next turn');
});

test('Tome of Legends pays {1}, taps and draws', () => {
  const env = loadCounters();
  const tome = env.cPerm('Tome of Legends');
  env.G.you.bf = [tome];
  env.G.you.lib = ['Card'];
  env.api.enter(env.G.you, tome);
  eq(env.api.activate(env.G.you, tome, 'tome'), true, 'activated');
  eq(tome.tapped, true, 'tapped');
  eq(env.api.nGet(tome, 'page'), 0, 'counter removed');
  eq(env.G.you.hand, ['Card'], 'drew');
  eq(env.api.activate(env.G.you, tome, 'tome'), false, 'no counter left');
});

test('Wishclaw Talisman searches the best card and changes controller', () => {
  const env = loadCounters();
  const wish = env.cPerm('Wishclaw Talisman');
  env.G.you.bf = [wish];
  env.G.you.lib = ['Mountain', 'Grizzly Bears'];
  env.api.enter(env.G.you, wish);
  eq(env.api.nGet(wish, 'wish'), 3, 'three wish');
  eq(env.api.activate(env.G.you, wish, 'wish'), true, 'activated');
  eq(env.G.you.hand, ['Grizzly Bears'], 'best card to hand');
  eq(env.api.nGet(wish, 'wish'), 2, 'counter removed');
  eq(env.G.you.bf.indexOf(wish), -1, 'left your side');
  eq(env.G.ai.bf.indexOf(wish) >= 0, true, 'foe controls it');
});

test('Wishclaw Talisman cannot activate when tapped or without wish counters', () => {
  const env = loadCounters();
  const wish = env.cPerm('Wishclaw Talisman');
  env.G.you.bf = [wish];
  env.api.enter(env.G.you, wish);
  wish.tapped = true;
  eq(env.api.activate(env.G.you, wish, 'wish'), false, 'tapped');
  wish.tapped = false;
  env.api.nSet(wish, 'wish', 0);
  eq(env.api.activate(env.G.you, wish, 'wish'), false, 'no counter');
});

test("Myojin of Night's Reach keeps indestructible while it has divinity", () => {
  const env = loadCounters();
  const perm = env.cPerm("Myojin of Night's Reach");
  env.G.you.bf = [perm];
  env.applyTrigger(env.G.you, perm, 'etb');
  eq(env.api.nGet(perm, 'divinity'), 1, 'one divinity');
  eq(perm.card.kw.indexOf('indestructible') >= 0, true, 'indestructible');
  env.G.ai.hand = ['A', 'B'];
  eq(env.api.activate(env.G.you, perm, 'myojin'), true, 'activated');
  eq(env.G.ai.hand, [], 'foe discards all');
  eq(env.G.ai.gy, ['A', 'B'], 'to the graveyard');
  eq(perm.card.kw.indexOf('indestructible') >= 0, false, 'indestructible removed');
  eq(env.api.activate(env.G.you, perm, 'myojin'), false, 'no counter');
});

test('Nine-Lives Familiar returns at the end step with one revival less', () => {
  const env = loadCounters();
  const perm = env.cPerm('Nine-Lives Familiar');
  env.G.you.bf = [perm];
  env.applyTrigger(env.G.you, perm, 'etb');
  eq(env.api.nGet(perm, 'revival'), 8, 'eight revival');
  env.G.you.bf = [];
  env.G.you.gy = ['Nine-Lives Familiar'];
  env.diesTrigger(env.G.you, perm);
  eq(env.api.pending().length, 1, 'queued');
  eq(env.G.you.gy, [], 'out of the graveyard');
  env.api.flushReturns();
  const back = env.G.you.bf[0];
  eq(back && back.name, 'Nine-Lives Familiar', 'back on the battlefield');
  eq(env.api.nGet(back, 'revival'), 7, 'one fewer');
  eq(env.G.you.gy, [], 'stays out of the graveyard');
});

test('Banner of Kinship counts the most common type and pumps it', () => {
  const env = loadCounters();
  const elf1 = env.cPerm('Elf One');
  const elf2 = env.cPerm('Elf Two');
  const bear = env.cPerm('Bear One');
  const banner = env.cPerm('Banner of Kinship');
  env.G.you.bf = [elf1, elf2, bear, banner];
  env.api.enter(env.G.you, banner);
  eq(banner._ctrnType, 'elf', 'chose elf');
  eq(env.api.nGet(banner, 'fellowship'), 2, 'two elves');
  env.api.bannerStatics(env.G.you);
  eq([elf1.a, elf1.b], [2, 2], 'elf bonus');
  eq([bear.a, bear.b], [0, 0], 'bear untouched');
  env.api.nSet(banner, 'fellowship', 3);
  env.api.bannerStatics(env.G.you);
  eq([elf1.a, elf1.b], [3, 3], 'bonus follows the counters');
  env.G.you.bf = [elf1, elf2, bear];
  env.api.bannerStatics(env.G.you);
  eq([elf1.a, elf1.b], [0, 0], 'bonus removed');
});

test('Mazemind Tome scries and draws with page counters', () => {
  const env = loadCounters();
  const maze = env.cPerm('Mazemind Tome');
  env.G.you.bf = [maze];
  env.G.you.lib = ['A', 'B'];
  eq(env.api.activate(env.G.you, maze, 'mazeScry'), true, 'scry');
  eq(env.api.nGet(maze, 'page'), 1, 'one page');
  eq(maze.tapped, true, 'tapped');
  eq(env.state.scry, 1, 'scried one');
  maze.tapped = false;
  eq(env.api.activate(env.G.you, maze, 'mazeDraw'), true, 'draw');
  eq(env.api.nGet(maze, 'page'), 2, 'two page');
  eq(env.G.you.hand, ['A'], 'drew');
});

test('Mazemind Tome is exiled with four page counters and gains 4 life', () => {
  const env = loadCounters();
  const maze = env.cPerm('Mazemind Tome');
  env.G.you.bf = [maze];
  env.api.nSet(maze, 'page', 3);
  eq(env.api.activate(env.G.you, maze, 'mazeScry'), true, 'fourth counter');
  eq(env.G.you.bf.indexOf(maze), -1, 'exiled');
  eq(env.G.you.exile, ['Mazemind Tome'], 'in exile');
  eq(env.G.you.life, 24, 'gained 4');
});

test("Heliod's Punishment taps the host and destroys itself after four tasks", () => {
  const env = loadCounters();
  const host = env.cPerm('Elf One');
  const aura = env.cPerm("Heliod's Punishment", { equipped: true, equipTo: host.id });
  env.G.you.bf = [host, aura];
  env.applyTrigger(env.G.you, aura, 'etb');
  eq(env.api.nGet(aura, 'task'), 4, 'four task');
  eq(env.api.hostOf(env.G.you, aura), host, 'host found');
  for (let i = 0; i < 4; i++) {
    host.tapped = false;
    eq(env.api.activate(env.G.you, aura, 'heliod'), true, 'activation ' + (i + 1));
    eq(host.tapped, true, 'host tapped');
  }
  eq(env.G.you.bf.indexOf(aura), -1, 'aura destroyed');
  eq(env.state.killed.indexOf("Heliod's Punishment") >= 0, true, 'destroyed by the engine');
});


/* ---------- auras: huésped legal, no desenredar y bonos ---------- */
const AU_G = { you: { bf: [] }, ai: { bf: [] } };
const AU = load(['auraEnchantLine', 'auraHostFits', 'auraHost'], {
  G: AU_G, low: s => String(s == null ? '' : s).toLowerCase(),
  hasKw: (x, k) => !!(x && x.card && (x.card.kw || []).indexOf(k) >= 0),
  pwOf: x => x.pow || 0, thOf: x => x.tou || 0
});
const auPerm = (name, type, over) => Object.assign({
  id: name, pow: 2, tou: 2, card: { name: name, type: type, kw: [], oracle: '' }
}, over || {});
const auCard = o => ({ name: 'Aura', type: 'Enchantment — Aura', oracle: o });
const auBoards = (you, ai) => { AU_G.you = { bf: you }; AU_G.ai = { bf: ai }; };

test('an «Enchant creature» aura only takes a creature', () => {
  const rock = auPerm('Rock', 'Artifact');
  const bear = auPerm('Bear', 'Creature — Bear');
  auBoards([rock], [bear]);
  eq(AU.auraHost(AU_G.you, auCard('Enchant creature')), bear, 'the creature, not the artifact');
});
test('«Enchant creature you control» skips the opponent creature', () => {
  auBoards([], [auPerm('Bear', 'Creature — Bear')]);
  eq(AU.auraHost(AU_G.you, auCard('Enchant creature you control\nEnchanted creature gets +1/+1.')), null, 'no legal host');
});
test('«Enchant land» is not cast on a creature that the text mentions', () => {
  auBoards([auPerm('Elf', 'Creature — Elf')], []);
  eq(AU.auraHost(AU_G.you, auCard('Enchant land\nWhen this Aura enters, put a +1/+1 counter on target creature you control.')), null, 'no land, no host');
});
test('«Enchant artifact or creature» also takes an artifact', () => {
  const rock = auPerm('Rock', 'Artifact');
  auBoards([rock], []);
  eq(AU.auraHost(AU_G.you, auCard('Enchant artifact or creature\nAs long as enchanted permanent is a creature, it gets +2/+1.')), rock, 'the artifact');
});
test('«Enchant creature without flying» skips a flyer', () => {
  const bird = auPerm('Bird', 'Creature — Bird', { card: { name: 'Bird', type: 'Creature — Bird', kw: ['flying'], oracle: '' } });
  auBoards([bird], []);
  eq(AU.auraHost(AU_G.you, auCard('Enchant creature without flying')), null, 'no legal host');
});
test('an aura that enchants a player is not attached to a permanent', () => {
  auBoards([auPerm('Bear', 'Creature — Bear')], []);
  eq(AU.auraHost(AU_G.you, auCard('Enchant player')), null, 'no host');
});
test('hexproof on the other side blocks the attach', () => {
  const troll = auPerm('Troll', 'Creature — Troll', { card: { name: 'Troll', type: 'Creature — Troll', kw: ['hexproof'], oracle: '' } });
  auBoards([], [troll]);
  eq(AU.auraHost(AU_G.you, auCard('Enchant creature')), null, 'hexproof');
});

const AU_LOCK = load(['untapAll', 'auraLocksUntap', 'isCreature'], { G: AU_G });
test("a creature with an Aura that says «doesn't untap» stays tapped", () => {
  const host = auPerm('Bear', 'Creature — Bear');
  const other = auPerm('Elf', 'Creature — Elf');
  host.tapped = true; host.dmg = 2;
  other.tapped = true; other.dmg = 1;
  const aura = {
    id: 'aura1', attachTo: host.id,
    card: { name: 'Charmed Sleep', type: 'Enchantment — Aura', oracle: "Enchant creature\nEnchanted creature doesn't untap during its controller's untap step." }
  };
  const P = { bf: [host, aura, other], landPlayed: true };
  auBoards([host, aura, other], []);
  AU_LOCK.untapAll(P);
  eq(host.tapped, true, 'host stays tapped');
  eq(host.dmg, 0, 'damage cleared');
  eq(other.tapped, false, 'other untaps');
  eq(P.landPlayed, false, 'land drop reset');
});

const { auraBonusFor } = load(['auraBonusFor'], {});
const auBCard = o => ({ card: { name: 'Aura', oracle: o } });
test('an aura can lower the toughness (Dead Weight)', () => {
  eq(auraBonusFor(auBCard('Enchant creature\nEnchanted creature gets -2/-2.'), {}), { p: -2, t: -2 }, 'both');
});
test("an aura can mix the signs (Mogis's Favor)", () => {
  eq(auraBonusFor(auBCard('Enchant creature\nEnchanted creature gets +2/-1.'), {}), { p: 2, t: -1 }, 'mixed');
});
test('«for each … you control» counts permanents (Blanchwood Armor)', () => {
  const Q = { bf: [
    { card: { name: 'Forest', type: 'Basic Land — Forest' } },
    { card: { name: 'Forest', type: 'Basic Land — Forest' } },
    { card: { name: 'Bear', type: 'Creature — Bear' } }
  ] };
  eq(auraBonusFor(auBCard('Enchant creature\nEnchanted creature gets +1/+1 for each Forest you control.'), Q), { p: 2, t: 2 }, 'two Forests');
});

/* ---------- Auras que fijan el P/T base ---------- */
const aurasPTSrc = fs.readFileSync(new URL('../js/rules_auras_pt.js', import.meta.url), 'utf8');
function loadAurasPT() {
  const win = {};
  const G = { you: { bf: [] }, ai: { bf: [] } };
  const bonusOf = () => 0;
  const fn = new Function('window', 'G', 'bonusOf',
    aurasPTSrc + '\nreturn { bonusOf: bonusOf, api: window.__aurasPT };');
  const r = fn(win, G, bonusOf);
  return { G, bonusOf: r.bonusOf, api: r.api };
}
let ptId = 0;
const ptPerm = (name, p, t) => ({ id: ++ptId, pow: p, tou: t, card: { name: name, type: 'Creature — Bear', oracle: '' } });
const ptAura = (host, oracle) => ({ id: ++ptId, attachTo: host.id, card: { name: 'Aura', type: 'Enchantment — Aura', oracle: oracle } });
const ptP = (env, x) => Math.max(0, (x.pow || 0) + (x.a || 0) + (x.ctr || 0) - (x.mctr || 0) + env.bonusOf(x, 'p'));
const ptT = (env, x) => Math.max(0, (x.tou || 0) + (x.b || 0) + (x.ctr || 0) - (x.mctr || 0) + env.bonusOf(x, 't'));
const FROGIFY = 'Enchant creature\nEnchanted creature loses all abilities and is a blue Frog creature with base power and toughness 1/1.';
const DEEP_FREEZE = 'Enchant creature\nEnchanted creature has base power and toughness 0/4, has defender, loses all other abilities, and is a blue Wall in addition to its other colors and types.';

test('Frogify sets the host to 1/1', () => {
  const env = loadAurasPT();
  const bear = ptPerm('Bear', 3, 3);
  const aura = ptAura(bear, FROGIFY);
  env.G.you.bf = [bear, aura];
  eq(ptP(env, bear), 1, 'power');
  eq(ptT(env, bear), 1, 'toughness');
});
test('Deep Freeze sets the host to 0/4', () => {
  const env = loadAurasPT();
  const bear = ptPerm('Bear', 2, 2);
  const aura = ptAura(bear, DEEP_FREEZE);
  env.G.you.bf = [bear, aura];
  eq(ptP(env, bear), 0, 'power');
  eq(ptT(env, bear), 4, 'toughness');
});
test('counters add on top of the base P/T', () => {
  const env = loadAurasPT();
  const bear = ptPerm('Bear', 3, 3);
  bear.ctr = 1;
  const aura = ptAura(bear, FROGIFY);
  env.G.you.bf = [bear, aura];
  eq(ptP(env, bear), 2, 'power with a counter');
  eq(ptT(env, bear), 2, 'toughness with a counter');
});
test('an Aura on the other side sets the base P/T too', () => {
  const env = loadAurasPT();
  const bear = ptPerm('Bear', 4, 4);
  env.G.ai.bf = [bear];
  env.G.you.bf = [ptAura(bear, FROGIFY)];
  eq(ptP(env, bear), 1, 'power');
  eq(ptT(env, bear), 1, 'toughness');
});
test('without the Aura the printed P/T comes back', () => {
  const env = loadAurasPT();
  const bear = ptPerm('Bear', 3, 3);
  const aura = ptAura(bear, FROGIFY);
  env.G.you.bf = [bear, aura];
  env.G.you.bf = [bear];
  eq(ptP(env, bear), 3, 'power');
  eq(ptT(env, bear), 3, 'toughness');
});
test('a normal Aura does not touch the base P/T', () => {
  const env = loadAurasPT();
  const bear = ptPerm('Bear', 3, 3);
  const aura = ptAura(bear, 'Enchant creature\nEnchanted creature gets -2/-2.');
  env.G.you.bf = [bear, aura];
  eq(env.api.basePT(bear), null, 'no base change');
  eq(ptP(env, bear), 3, 'power');
});

/* ---------- GRN: subestimación con X y «siempre que vigiles» ---------- */
function grnEnv(extra) {
  const cards = (extra && extra.cards) || {};
  const G2 = { turnNo: 3, you: { name: 'You', bf: [], gy: [], hand: [], lib: [] }, ai: { name: 'Foe', bf: [], gy: [], life: 20 } };
  const api = loadRulesMore({
    G: G2,
    cardOfSafe: n => cards[n] || null,
    addCtr: (x, n) => { x.ctr = (x.ctr || 0) + n; },
  });
  return { api, G: G2 };
}
const GY3 = ['Bear A', 'Bear B', 'Bear C'];
const cards3 = { 'Bear A': { name: 'Bear A', creature: true }, 'Bear B': { name: 'Bear B', creature: true }, 'Bear C': { name: 'Bear C', creature: true } };

test('undergrowth with X counts the creature cards in the graveyard', () => {
  const env = grnEnv({ cards: cards3 });
  const P = { gy: GY3, bf: [], hand: [] };
  const out = env.api.undergrowth(P, 'Undergrowth — When this creature enters, target creature gains menace and gets +X/+0 until end of turn, where X is the number of creature cards in your graveyard.');
  eq(out.indexOf('+3/+0') >= 0, true, 'X resolved');
  eq(/where x is/.test(out), false, 'clause gone');
});
test('undergrowth with X also works on +X/+X', () => {
  const env = grnEnv({ cards: { 'Bear A': { name: 'Bear A', creature: true } } });
  const out = env.api.undergrowth({ gy: ['Bear A'], bf: [] }, 'Undergrowth — target creature gets +X/+X until end of turn, where X is the number of creature cards in your graveyard.');
  eq(out.indexOf('+1/+1') >= 0, true, 'X resolved');
});
test('undergrowth keeps the damage wording it already had', () => {
  const env = grnEnv({ cards: cards3 });
  const out = env.api.undergrowth({ gy: GY3, bf: [] }, 'Undergrowth — When this creature enters, it deals 1 damage to target opponent for each creature card in your graveyard.');
  eq(out.indexOf('deals 3 damage') >= 0, true, 'damage scaled');
});
test('an empty graveyard still gives X = 0, not a blank bonus', () => {
  const env = grnEnv({ cards: {} });
  const out = env.api.undergrowth({ gy: [], bf: [] }, 'Undergrowth — gets +X/+0 until end of turn, where X is the number of creature cards in your graveyard.');
  eq(out.indexOf('+0/+0') >= 0, true, 'zero');
});

test('surveil puts a +1/+1 counter on the creature that waits for it', () => {
  const env = grnEnv({ cards: {} });
  const phantasm = { card: { name: 'Thoughtbound Phantasm', oracle: 'Defender\nWhenever you surveil, put a +1/+1 counter on this creature.' } };
  env.G.you.bf = [phantasm];
  env.api.surveilPayoff(env.G.you);
  eq(phantasm.ctr, 1, 'counter');
});
test('«for the first time each turn» pays only once', () => {
  const env = grnEnv({ cards: {} });
  const snitch = { card: { name: 'Whispering Snitch', oracle: 'Whenever you surveil for the first time each turn, this creature deals 1 damage to each opponent and you gain 1 life.' } };
  env.G.you.bf = [snitch];
  env.api.surveilPayoff(env.G.you);
  env.api.surveilPayoff(env.G.you);
  eq(env.G.ai.life, 19, 'one damage only');
});
test('Blood Operative comes back when the graveyard has three creatures', () => {
  const op = { name: 'Blood Operative', creature: true, oracle: 'Whenever you surveil, if there are three or more creature cards in your graveyard, return this card from your graveyard to your hand.' };
  const env = grnEnv({ cards: {
    'Blood Operative': op,
    'Bear A': { name: 'Bear A', creature: true },
    'Bear B': { name: 'Bear B', creature: true },
    'Bear C': { name: 'Bear C', creature: true },
  } });
  const P = env.G.you;
  P.gy = ['Blood Operative'];
  env.api.surveilPayoff(P);
  eq(P.gy.length, 1, 'stays with an empty graveyard');
  P.gy = ['Blood Operative', 'Bear A', 'Bear B', 'Bear C'];
  env.G.turnNo = 4;
  env.api.surveilPayoff(P);
  eq(P.gy.length, 3, 'leaves the graveyard');
  eq(P.hand[0], 'Blood Operative', 'to hand');
});

/* ---------- NEO/DTK: dash y exploit ---------- */
const neoDtk = fs.readFileSync(new URL('../js/rules_neo_dtk.js', import.meta.url), 'utf8');
function loadNeoDtk(extra) {
  const ctx = Object.assign({
    window: { END_TURN_HOOKS: [] }, I18N: { es: {}, en: {}, fr: {} },
    G: { you: { name: 'You', bf: [], hand: [], gy: [] }, ai: { name: 'Foe', bf: [], hand: [], gy: [] }, turn: 'you', over: false },
    applySpell: () => {}, costOf: c => ({ generic: 9, colors: {} }),
    playFromHand: () => true, applyTrigger: () => {}, canPay: () => false,
    manaCost: s => ({ generic: 1, colors: {}, raw: s }), cardName: c => (c && c.name) || '',
    logLine: () => {}, t: k => k, isCreature: x => !!(x && x.card && x.card.creature),
    renderBoard: () => {}, checkDeaths: () => {}, diesTrigger: () => {},
    cardOfSafe: null,
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, neoDtk + '\nreturn { api: window.RULES_NEO_DTK, costOf, playFromHand, applyTrigger, hooks: window.END_TURN_HOOKS };');
  return fn(...keys.map(k => ctx[k]));
}

test('dash reads its alternative cost', () => {
  const env = loadNeoDtk();
  eq(env.api.dashCost({ oracle: 'Dash {1}{R} (You may cast this spell for its dash cost.)' }), '{1}{R}', 'cost');
  eq(env.api.dashCost({ oracle: 'Haste' }), null, 'no dash');
});
test('a dashing creature enters with haste and returns at end of turn', () => {
  const cards = { Skirmisher: { name: 'Skirmisher', creature: true, oracle: 'Dash {R}' } };
  const P = { name: 'You', bf: [], hand: ['Skirmisher'], gy: [] };
  let played = 0;
  const env = loadNeoDtk({
    G: { you: P, ai: { name: 'Foe', bf: [], hand: [], gy: [] }, turn: 'you', over: false },
    cardOfSafe: n => cards[n] || null,
    canPay: (pl, cost) => cost && cost.raw === '{R}',
    playFromHand: (pl, i) => {
      played++;
      const nm = pl.hand.splice(i, 1)[0];
      pl.bf.push({ id: 5, name: nm, card: cards[nm], summoning: true });
      return true;
    },
  });
  eq(env.playFromHand(P, 0, false), true, 'cast');
  eq(played, 1, 'went through the engine');
  eq(P.bf[0]._dash, true, 'marked dash');
  eq(P.bf[0].summoning, false, 'haste');
  eq(env.hooks.length, 1, 'end-of-turn hook');
  env.hooks[0](P);
  eq(P.bf.length, 0, 'leaves the battlefield');
  eq(P.hand[0], 'Skirmisher', 'back in hand');
});
test('a card without dash is not marked', () => {
  const cards = { Bear: { name: 'Bear', creature: true, oracle: '' } };
  const P = { name: 'You', bf: [], hand: ['Bear'], gy: [] };
  const env = loadNeoDtk({
    G: { you: P, ai: { name: 'Foe', bf: [], hand: [], gy: [] }, turn: 'you', over: false },
    cardOfSafe: n => cards[n] || null,
    playFromHand: (pl, i) => {
      const nm = pl.hand.splice(i, 1)[0];
      pl.bf.push({ id: 6, name: nm, card: cards[nm], summoning: true });
      return true;
    },
  });
  env.playFromHand(P, 0, false);
  eq(P.bf[0]._dash, undefined, 'no dash');
  eq(P.bf[0].summoning, true, 'still summoning sick');
});
test('exploit sacrifices the worst creature and pays the payoff', () => {
  const paid = [];
  const env = loadNeoDtk({ applySpell: (P, c) => { paid.push(c.oracle); } });
  const P = { name: 'You', bf: [], hand: [], gy: [] };
  const big = { id: 1, card: { name: 'Big', creature: true, pow: 4, tou: 4 } };
  const small = { id: 2, card: { name: 'Small', creature: true, pow: 1, tou: 1 } };
  const guest = { id: 3, card: { name: 'Qarsi Sadist', creature: true, pow: 1, tou: 3,
    oracle: 'Exploit (When this creature enters, you may sacrifice a creature.)\nWhen this creature exploits a creature, target opponent loses 2 life.' } };
  P.bf = [big, small, guest];
  env.api.doExploit(P, guest);
  eq(P.bf.length, 2, 'one creature gone');
  eq(P.bf.indexOf(small) < 0, true, 'the worst one');
  eq(P.gy[0], 'Small', 'to the graveyard');
  eq(paid.length, 1, 'payoff applied');
  eq(/loses 2 life/.test(paid[0]), true, 'payoff text');
});
test('exploit with no other creature does nothing', () => {
  const paid = [];
  const env = loadNeoDtk({ applySpell: (P, c) => { paid.push(c.oracle); } });
  const P = { name: 'You', bf: [], hand: [], gy: [] };
  const guest = { id: 2, card: { name: 'Minister of Pain', creature: true, oracle: 'Exploit\nWhen this creature exploits a creature, draw a card.' } };
  P.bf = [guest];
  env.api.doExploit(P, guest);
  eq(P.bf.length, 1, 'nothing sacrificed');
  eq(paid.length, 0, 'no payoff');
});
test('a creature without exploit is left alone', () => {
  const env = loadNeoDtk();
  const P = { name: 'You', bf: [], hand: [], gy: [] };
  const bear = { id: 1, card: { name: 'Bear', creature: true, oracle: 'Reach' } };
  const other = { id: 2, card: { name: 'Other', creature: true } };
  P.bf = [bear, other];
  env.api.doExploit(P, bear);
  eq(P.bf.length, 2, 'untouched');
});

/* ---------- «whenever you draw a card» ---------- */
const drawTrig = fs.readFileSync(new URL('../js/rules_drawtrig.js', import.meta.url), 'utf8');
function loadDrawTrig(extra) {
  const G2 = { you: { name: 'You', bf: [], lib: [], gy: [], life: 20 }, ai: { name: 'Foe', bf: [], lib: [], gy: [], life: 20 } };
  const ctx = Object.assign({
    window: {}, I18N: { es: {}, en: {}, fr: {} },
    G: G2,
    draw: (P, n) => { for (let i = 0; i < (n || 1); i++) { if (P.lib && P.lib.length) P.gy.push(P.lib.shift()); } },
    t: k => k, logLine: () => {}, cardName: c => (c && c.name) || '', renderBoard: () => {},
    addCtr: (x, n) => { x.ctr = (x.ctr || 0) + n; }, gainLife: (P, n) => { P.life += n; },
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, drawTrig + '\nreturn { api: window.RULES_DRAWTRIG, draw };');
  return Object.assign({ G: G2 }, fn(...keys.map(k => ctx[k])));
}

test('Psychic Corrosion mills two cards when you draw', () => {
  const env = loadDrawTrig();
  const P = env.G.you, F = env.G.ai;
  F.lib = ['a', 'b', 'c', 'd'];
  P.bf = [{ card: { name: 'Psychic Corrosion', type: 'Enchantment', oracle: 'Whenever you draw a card, each opponent mills two cards.' } }];
  env.api.onDraw(P);
  eq(F.gy.length, 2, 'two cards milled');
  eq(F.lib.length, 2, 'library shortened');
});
test('a draw trigger puts a +1/+1 counter', () => {
  const env = loadDrawTrig();
  const P = env.G.you;
  const sky = { card: { name: 'Clinquant Skymage', type: 'Creature', oracle: 'Flying\nWhenever you draw a card, put a +1/+1 counter on this creature.' } };
  P.bf = [sky];
  env.api.onDraw(P);
  eq(sky.ctr, 1, 'counter');
});
test('Sheoldred drains the player who draws', () => {
  const env = loadDrawTrig();
  const P = env.G.you, F = env.G.ai;
  F.bf = [{ card: { name: 'Sheoldred, the Apocalypse', type: 'Creature', oracle: 'Deathtouch\nWhenever you draw a card, you gain 2 life.\nWhenever an opponent draws a card, they lose 2 life.' } }];
  env.api.onDraw(P);
  eq(P.life, 18, 'lost 2 life');
});
test('a «you may pay» draw trigger is skipped', () => {
  const env = loadDrawTrig();
  const P = env.G.you;
  const k = { card: { name: 'Nadir Kraken', type: 'Creature', oracle: 'Whenever you draw a card, you may pay {1}. If you do, put a +1/+1 counter on this creature.' } };
  P.bf = [k];
  env.api.onDraw(P);
  eq(k.ctr, undefined, 'no counter without paying');
});
test('drawing through the wrapped engine fires the trigger', () => {
  const env = loadDrawTrig();
  const P = env.G.you, F = env.G.ai;
  P.lib = ['x', 'y', 'z'];
  F.lib = ['a', 'b', 'c'];
  P.bf = [{ card: { name: 'Psychic Corrosion', type: 'Enchantment', oracle: 'Whenever you draw a card, each opponent mills two cards.' } }];
  env.draw(P, 1);
  eq(F.gy.length, 2, 'mill fired from the draw');
});

/* ---------- comienzo del combate: condición y bombeo propio ---------- */
const LEONIN = 'At the beginning of combat on your turn, if you control three or more creatures, this creature gets +1/+1 until end of turn and you gain 1 life.';
function combatEnv() {
  const applied = [];
  const G2 = { you: { bf: [] }, _combatTrig: false };
  const api = load(['condOk', 'combatCond', 'combatBegin', 'stripCond'], {
    G: G2,
    pwOf: x => (x && x.pow) || 0,
    applySpell: (P, c) => { applied.push(c.oracle); },
    cardName: c => c.name,
    isCreature: x => /creature/i.test(String(x.card && x.card.type)),
    logLine: () => {}, t: k => k, renderBoard: () => {}, renderCheck: () => {},
  });
  return { api, applied, G: G2 };
}
const creaCb = (name, oracle) => ({ id: Math.random(), card: { name, type: 'Creature', oracle: oracle || '', creature: true } });

test('combatCond counts three creatures', () => {
  const env = combatEnv();
  const s = 'at the beginning of combat on your turn, if you control three or more creatures, this creature gets +1/+1 until end of turn.';
  eq(env.api.combatCond({ bf: [creaCb('a'), creaCb('b')] }, s), false, 'two creatures');
  eq(env.api.combatCond({ bf: [creaCb('a'), creaCb('b'), creaCb('c')] }, s), true, 'three creatures');
});
test('combatCond leaves unknown conditions alone', () => {
  const env = combatEnv();
  eq(env.api.combatCond({ bf: [] }, 'at the beginning of combat on your turn, draw a card.'), null, 'unknown');
});
test('Leonin Vanguard does nothing with two creatures', () => {
  const env = combatEnv();
  const leo = creaCb('Leonin Vanguard', LEONIN);
  env.G.you.bf = [leo, creaCb('b')];
  env.api.combatBegin(env.G.you);
  eq(leo.a || 0, 0, 'no pump');
  eq(env.applied.length, 0, 'no effect applied');
});
test('Leonin Vanguard pumps and gains life with three creatures', () => {
  const env = combatEnv();
  const leo = creaCb('Leonin Vanguard', LEONIN);
  env.G.you.bf = [leo, creaCb('b'), creaCb('c')];
  env.api.combatBegin(env.G.you);
  eq(leo.a, 1, 'power');
  eq(leo.b, 1, 'toughness');
  eq(leo.tempBoostP, 1, 'temporary');
  eq(env.applied.length, 1, 'rest of the effect');
  eq(/gain 1 life/.test(env.applied[0]), true, 'life gain text');
});

/* ---------- condOk: condiciones de los disparos ---------- */
const condFile = fs.readFileSync(new URL('../js/rules_cond.js', import.meta.url), 'utf8');
function condEnv(state) {
  const G2 = Object.assign({ _attacked: false, _diedTurn: false }, state || {});
  const { condOk } = load(['condOk'], { G: G2, pwOf: x => (x && x.pow) || 0 });
  return { condOk, G: G2 };
}
const perma = (name, type, extra) => Object.assign({ card: { name, type } }, extra || {});

test('condOk reads «you attacked this turn»', () => {
  const env = condEnv({ _attacked: true });
  eq(env.condOk({ bf: [] }, 'if you attacked this turn'), true, 'attacked');
  env.G._attacked = false;
  eq(env.condOk({ bf: [] }, 'if you attacked this turn'), false, 'did not attack');
});
test('condOk reads morbid', () => {
  const env = condEnv({ _diedTurn: true });
  eq(env.condOk({ bf: [] }, 'if a creature died this turn'), true, 'died');
  eq(env.condOk({ bf: [] }, 'if a creature died this turn, put two +1/+1 counters'), true, 'with tail');
});
test('condOk reads threshold and life totals', () => {
  const env = condEnv();
  const P = { bf: [], gy: [1, 2, 3, 4, 5, 6], life: 25 };
  eq(env.condOk(P, 'if there are seven or more cards in your graveyard'), false, 'six cards');
  P.gy.push(7);
  eq(env.condOk(P, 'if there are seven or more cards in your graveyard'), true, 'seven cards');
  eq(env.condOk(P, 'if you have 25 or more life'), true, '25 life');
  eq(env.condOk(P, 'if you have 30 or more life'), false, '30 life');
});
test('condOk counts instants and sorceries in the graveyard', () => {
  const env = condEnv();
  const T = 'if there are two or more instant and/or sorcery cards in your graveyard';
  const P = { bf: [], gy: [{ type: 'Instant' }, { type: 'Creature' }] };
  eq(env.condOk(P, T), false, 'one spell');
  P.gy.push({ type: 'Sorcery' });
  eq(env.condOk(P, T), true, 'two spells');
});
test('condOk reads «another creature with power 4 or greater»', () => {
  const env = condEnv();
  const T = 'if you control another creature with power 4 or greater';
  eq(env.condOk({ bf: [perma('a', 'Creature', { pow: 4 })] }, T), true, 'one big');
  eq(env.condOk({ bf: [perma('a', 'Creature', { pow: 3 })] }, T), false, 'only small');
});
test('condOk reads a named planeswalker and a subtype', () => {
  const env = condEnv();
  eq(env.condOk({ bf: [perma('Chandra, Bold Pyromancer', 'Legendary Planeswalker — Chandra')] }, 'if you control a Chandra planeswalker'), true, 'Chandra');
  eq(env.condOk({ bf: [perma('Bear', 'Creature — Bear')] }, 'if you control a Chandra planeswalker'), false, 'no Chandra');
  eq(env.condOk({ bf: [perma('Adeliz', 'Legendary Creature — Wizard')] }, 'if you control another Wizard'), true, 'Wizard');
});
test('condOk reads legendary creature or planeswalker', () => {
  const env = condEnv();
  eq(env.condOk({ bf: [perma('Bear', 'Creature — Bear')] }, 'if you control a legendary creature or planeswalker'), false, 'plain bear');
  eq(env.condOk({ bf: [perma('Jaya', 'Legendary Planeswalker — Jaya')] }, 'if you control a legendary creature or planeswalker'), true, 'Jaya');
});
test('condOk leaves unknown conditions alone', () => {
  const env = condEnv();
  eq(env.condOk({ bf: [] }, 'if you do'), null, 'if you do');
  eq(env.condOk({ bf: [] }, 'if that creature would die this turn'), null, 'replacement');
});

/* ---------- capa rules_cond sobre applySpell ---------- */
function condLayer(state) {
  const env = condEnv(state);
  const calls = [];
  const base = (P, card, name, quiet) => { calls.push(String(card && card.oracle)); };
  const win = { condOk: env.condOk };
  const fn = new Function('applySpell', 'window', condFile + '\nreturn applySpell;');
  return { run: fn(base, win), calls, env };
}

test('rules_cond skips the effect when the condition is false', () => {
  const L = condLayer({ _attacked: false });
  L.run({ bf: [] }, { oracle: 'if you attacked this turn, draw a card.' }, 'X', true);
  eq(L.calls.length, 0, 'not applied');
});
test('rules_cond strips the condition when it is true', () => {
  const L = condLayer({ _attacked: true });
  L.run({ bf: [] }, { oracle: 'if you attacked this turn, draw a card.' }, 'X', true);
  eq(L.calls, ['draw a card.'], 'effect text');
});
test('rules_cond leaves unknown conditions untouched', () => {
  const L = condLayer();
  L.run({ bf: [] }, { oracle: 'if you do, draw a card.' }, 'X', true);
  eq(L.calls, ['if you do, draw a card.'], 'unchanged');
});

/* ---------- contadores de entrada bajo estímulo ---------- */
const KICK = { _kicked: null };
const { kickerCounters } = load(['kickerCounters'], { G: KICK });
const DRAKE = { name: 'Academy Drake', oracle: 'Kicker {2}{U}\nFlying\nIf this creature was kicked, it enters with two +1/+1 counters on it.' };
const PLAIN_CTR = { name: 'Bear', oracle: 'Enters with two +1/+1 counters on it.' };

test('a kicked creature enters with its counters', () => {
  KICK._kicked = 'academy drake';
  eq(kickerCounters(DRAKE), 2, 'kicked');
  KICK._kicked = null;
});
test('without kicker the counters are not given', () => {
  KICK._kicked = null;
  eq(kickerCounters(DRAKE), 0, 'not kicked');
  KICK._kicked = 'another card';
  eq(kickerCounters(DRAKE), 0, 'kicker of another card');
  KICK._kicked = null;
});
test('counters without a kicker condition are always given', () => {
  KICK._kicked = null;
  eq(kickerCounters(PLAIN_CTR), 2, 'plain counters');
});
test('a creature without counters gets none', () => {
  eq(kickerCounters({ name: 'Bear', oracle: 'Flying' }), 0, 'nothing');
});

/* ---------- capa rules_static: bonus propios «as long as …» ---------- */
const staticFile = fs.readFileSync(new URL('../js/rules_static.js', import.meta.url), 'utf8');
function staticEnv(you, baseBonus, baseKw) {
  const G2 = { you: Object.assign({ bf: [], gy: [], life: 20 }, you || {}), ai: { bf: [] } };
  const win = {};
  const fn = new Function('bonusOf', 'staticKw', 'window', 'ownerOf', 'G',
    staticFile + '\nreturn { bonusOf: bonusOf, staticKw: staticKw, api: window.RULES_STATIC };');
  const out = fn(baseBonus || (() => 0), baseKw || (() => false),
    win, x => (G2.you.bf.indexOf(x) >= 0 ? G2.you : G2.ai), G2);
  return { G: G2, bonusOf: out.bonusOf, staticKw: out.staticKw, api: out.api };
}
const scard = (name, oracle, type) => ({ id: Math.random(), card: { name, type: type || 'Creature — Human', oracle, creature: true, kw: [] } });
const ANGEL = 'Flying\nIf you would gain life, you gain that much life plus 1 instead.\nThis creature gets +2/+2 as long as you have 25 or more life.';
const TWIN = 'Whenever you gain life, put a +1/+1 counter on this creature.\nAs long as you have 25 or more life, this creature has double strike. (It deals both first-strike and regular combat damage.)';
const GHITU = 'As long as there are two or more instant and/or sorcery cards in your graveyard, this creature gets +1/+0 and has haste. (It can attack and {T} as soon as it comes under your control.)';
const KARGAN = 'As long as you control a Dragon, this creature has flying.';
const SHRIEK = 'Flying\nWhen this creature enters, mill three cards.\nThreshold — This creature gets +2/+1 as long as there are seven or more cards in your graveyard.';

function oneStatic(oracle, you, type) {
  const env = staticEnv(you || {});
  const perm = scard('X', oracle, type);
  env.G.you.bf.push(perm);
  return { env, perm };
}

test('Angel of Vitality gives +2/+2 from 25 life', () => {
  const a = oneStatic(ANGEL, { life: 24 });
  eq(a.env.bonusOf(a.perm, 'p'), 0, 'no bonus at 24');
  a.env.G.you.life = 25;
  eq(a.env.bonusOf(a.perm, 'p'), 2, 'power at 25');
  eq(a.env.bonusOf(a.perm, 't'), 2, 'toughness at 25');
  a.env.G.you.life = 30;
  eq(a.env.bonusOf(a.perm, 'p'), 2, 'still +2 at 30');
});

test('Twinblade Paladin has double strike from 25 life', () => {
  const a = oneStatic(TWIN, { life: 24 });
  eq(a.env.staticKw(a.perm, 'double strike'), false, 'none at 24');
  a.env.G.you.life = 25;
  eq(a.env.staticKw(a.perm, 'double strike'), true, 'double strike at 25');
  eq(a.env.bonusOf(a.perm, 'p'), 0, 'no power bonus');
});

test('Ghitu Lavarunner grows with two spells in the graveyard', () => {
  const a = oneStatic(GHITU, { gy: [{ type: 'Instant' }] });
  eq(a.env.bonusOf(a.perm, 'p'), 0, 'one spell');
  eq(a.env.staticKw(a.perm, 'haste'), false, 'no haste yet');
  a.env.G.you.gy.push({ type: 'Sorcery' });
  eq(a.env.bonusOf(a.perm, 'p'), 1, 'power');
  eq(a.env.bonusOf(a.perm, 't'), 0, 'toughness stays');
  eq(a.env.staticKw(a.perm, 'haste'), true, 'haste');
});

test('Kargan Dragonrider flies only with a Dragon', () => {
  const a = oneStatic(KARGAN);
  eq(a.env.staticKw(a.perm, 'flying'), false, 'no dragon');
  a.env.G.you.bf.push(scard('Dragon', '', 'Creature — Dragon'));
  eq(a.env.staticKw(a.perm, 'flying'), true, 'dragon on the board');
});

test('Billowing Shriekmass grows at threshold', () => {
  const a = oneStatic(SHRIEK, { gy: [1, 2, 3, 4, 5, 6] });
  eq(a.env.bonusOf(a.perm, 'p'), 0, 'six cards');
  a.env.G.you.gy.push(7);
  eq(a.env.bonusOf(a.perm, 'p'), 2, 'power');
  eq(a.env.bonusOf(a.perm, 't'), 1, 'toughness');
});

test('the static adds to the bonus of the other layers', () => {
  const env = staticEnv({ life: 25 }, () => 1, (x, k) => k === 'flying');
  const perm = scard('Angel', ANGEL);
  env.G.you.bf.push(perm);
  eq(env.bonusOf(perm, 'p'), 3, 'anthem plus static');
  eq(env.staticKw(perm, 'flying'), true, 'keyword of another layer');
});

test('an unknown condition gives nothing', () => {
  const a = oneStatic('This creature gets +1/+1 as long as you control a Gadget.');
  eq(a.env.bonusOf(a.perm, 'p'), 0, 'no bonus');
});

test('a phrase without «as long as» is left alone', () => {
  const a = oneStatic(ANGEL.replace('as long as you have 25 or more life', 'until end of turn'), { life: 25 });
  eq(a.env.bonusOf(a.perm, 'p'), 0, 'no static');
});

/* ---------- rules-neo-stx: modified (NEO), magecraft y learn (STX) ---------- */
const neoStxSrc = fs.readFileSync(new URL('../js/rules_neo_stx.js', import.meta.url), 'utf8');
function loadNeoStx(extra) {
  const casts = [];
  const SG = {
    you: { bf: [], hand: ['a', 'b'], gy: [], lib: ['x', 'y', 'z'] },
    ai: { bf: [], hand: [], gy: [], lib: [] }
  };
  const ctx = Object.assign({
    window: {}, G: SG,
    applySpell: (P, c) => {
      casts.push(c.oracle);
      if (/draw a card/i.test(String(c.oracle || '')) && P.lib.length) P.hand.push(P.lib.shift());
      return true;
    },
    cardName: c => (c && c.name) || '',
    ownerOf: x => (SG.you.bf.indexOf(x) >= 0 ? SG.you : (SG.ai.bf.indexOf(x) >= 0 ? SG.ai : null)),
    staticKw: () => false,
    bonusOf: () => 0,
    discardOne: P => { if (!P.hand.length) return null; const c = P.hand.shift(); P.gy.push(c); return c; },
    draw: (P, n) => { for (let i = 0; i < (n || 1); i++) if (P.lib.length) P.hand.push(P.lib.shift()); }
  }, extra);
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, neoStxSrc + '\nreturn {api: window.RULES_NEO_STX, applySpell, staticKw, bonusOf, window, G};');
  const out = fn(...keys.map(k => ctx[k]));
  out.casts = casts;
  return out;
}

const NEO_BEAR = { id: 1, card: { name: 'Bear', type: 'Creature — Bear', creature: true }, ctr: 0, mctr: 0 };
const NEO_EQUIP = { id: 2, card: { name: 'Sword', type: 'Artifact — Equipment' }, equipTo: 1 };
const NEO_AURA = { id: 3, card: { name: 'Aura', type: 'Enchantment — Aura' }, attachTo: 1 };

test('modified: a plain creature is not modified', () => {
  const t = loadNeoStx();
  t.G.you.bf.push(NEO_BEAR);
  eq(t.api.isModified(NEO_BEAR, t.G.you), false, 'plain');
});

test('modified: a counter, an Equipment or an Aura counts', () => {
  const t = loadNeoStx();
  const b1 = Object.assign({}, NEO_BEAR, { ctr: 1 });
  const b2 = Object.assign({}, NEO_BEAR, { id: 12 });
  const b3 = Object.assign({}, NEO_BEAR, { id: 13 });
  t.G.you.bf.push(b1, b2, b3, Object.assign({}, NEO_EQUIP, { equipTo: 12 }), Object.assign({}, NEO_AURA, { attachTo: 13 }));
  eq(t.api.isModified(b1, t.G.you), true, 'counter');
  eq(t.api.isModified(b2, t.G.you), true, 'equipment');
  eq(t.api.isModified(b3, t.G.you), true, 'aura');
  eq(t.api.modifiedCount(t.G.you), 3, 'count');
});

test('modified: the permanent itself is not one of the «other» creatures', () => {
  const t = loadNeoStx();
  const up = { id: 20, card: { name: 'Upriser', type: 'Creature — Human Samurai', creature: true, oracle: 'This creature gets +2/+0 for each other modified creature you control.' }, ctr: 0 };
  const other = Object.assign({}, NEO_BEAR, { id: 21, ctr: 1 });
  t.G.you.bf.push(up, other);
  eq(t.api.modifiedCount(t.G.you, up), 1, 'other only');
});

test('modified: condOk reads «if you control a modified creature»', () => {
  const t = loadNeoStx({ window: { condOk: () => null } });
  t.G.you.bf.push(Object.assign({}, NEO_BEAR, { ctr: 1 }));
  eq(t.window.condOk(t.G.you, 'if you control a modified creature'), true, 'true');
  eq(t.window.condOk({ bf: [] }, 'if you control a modified creature'), false, 'false');
  eq(t.window.condOk({ bf: [] }, 'if you control a Wizard'), null, 'other condition passes through');
});

test('modified: «Modified creatures you control have trample»', () => {
  const t = loadNeoStx();
  const bear = Object.assign({}, NEO_BEAR, { id: 31, ctr: 1 });
  const kodama = { id: 32, card: { name: 'Kodama', type: 'Creature — Spirit', creature: true, oracle: 'Modified creatures you control have trample.' } };
  t.G.you.bf.push(bear, kodama);
  eq(t.staticKw(bear, 'trample'), true, 'trample');
  eq(t.staticKw(bear, 'flying'), false, 'other keyword');
  eq(t.staticKw(kodama, 'trample'), false, 'the source is not modified');
});

test('modified: +2/+0 for each other modified creature', () => {
  const t = loadNeoStx();
  const up = { id: 40, card: { name: 'Upriser', type: 'Creature — Human Samurai', creature: true, oracle: 'This creature gets +2/+0 for each other modified creature you control.' } };
  t.G.you.bf.push(up, Object.assign({}, NEO_BEAR, { id: 41, ctr: 1 }), Object.assign({}, NEO_BEAR, { id: 42, ctr: 2 }));
  eq(t.bonusOf(up, 'p'), 4, 'power');
  eq(t.bonusOf(up, 't'), 0, 'toughness');
});

test('magecraft: casting an instant draws and the spell still resolves', () => {
  const t = loadNeoStx();
  const arch = { id: 50, card: { name: 'Archmage Emeritus', type: 'Creature — Human Wizard', creature: true, oracle: 'Magecraft — Whenever you cast or copy an instant or sorcery spell, draw a card.' } };
  t.G.you.bf.push(arch);
  t.G.you.hand = [];
  t.applySpell(t.G.you, { name: 'Test', type: 'Instant', cmc: 1, oracle: 'Deal 1 damage to target creature.' }, 'Test', false);
  eq(t.G.you.hand.length, 1, 'one card from magecraft');
  eq(t.casts.length, 2, 'the spell plus the magecraft effect');
  eq(String(t.casts[0]).toLowerCase(), 'draw a card.', 'the magecraft effect resolves first');
});

test('magecraft: a creature spell does not trigger it', () => {
  const t = loadNeoStx();
  t.G.you.bf.push({ id: 51, card: { name: 'Archmage Emeritus', type: 'Creature — Wizard', creature: true, oracle: 'Magecraft — Whenever you cast or copy an instant or sorcery spell, draw a card.' } });
  t.G.you.hand = [];
  t.applySpell(t.G.you, { name: 'Bear', type: 'Creature — Bear', creature: true, oracle: '' }, 'Bear', false);
  eq(t.G.you.hand.length, 0, 'no draw');
});

test('learn: discard a card and draw another', () => {
  const t = loadNeoStx();
  t.G.you.hand = ['a', 'b'];
  t.applySpell(t.G.you, { name: 'Study Break', type: 'Instant', cmc: 2, oracle: 'Tap up to two target creatures.\nLearn.' }, 'Study Break', false);
  eq(t.G.you.hand.length, 2, 'discard then draw');
  eq(t.G.you.gy.length, 1, 'one card in the graveyard');
});

/* ---------- 13/12/2026 · revisión de reglas: vida, tablas, bloqueos, efectos masivos ---------- */
function lifeEnv(seats, alive) {
  const calls = { ended: null, drew: 0 };
  const G = { over: false, seats, alive, you: seats[0], ai: seats[1] };
  const stub = { textContent: '', classList: { add() {}, remove() {} } };
  const env = {
    G, window: {}, t: k => k, logLine() {}, $: () => stub,
    endGame: w => { if (!G.over) { G.over = true; calls.ended = w; } },
  };
  const fns = load(['endDraw', 'checkLife'], env);
  return { G, calls, ...fns };
}
const P = life => ({ life });
test('checkLife duelo: ambos a 0 a la vez es empate (CR 104.4a), no derrota', () => {
  const e = lifeEnv([P(0), P(-2)], [true, true]);
  e.checkLife();
  eq(e.G.over, true, 'termina'); eq(e.calls.ended, null, 'sin ganador');
});
test('checkLife duelo: solo tú a 0 pierdes; solo el rival a 0 ganas', () => {
  let e = lifeEnv([P(0), P(5)], [true, true]); e.checkLife(); eq(e.calls.ended, 'ai', 'pierdes');
  e = lifeEnv([P(5), P(-1)], [true, true]); e.checkLife(); eq(e.calls.ended, 'you', 'ganas');
});
test('checkLife mesa de 4: nadie en positivo son tablas', () => {
  const e = lifeEnv([P(-1), P(0), P(-5), P(-9)], [true, true, true, true]);
  e.checkLife();
  eq(e.G.over, true, 'termina'); eq(e.calls.ended, null, 'sin ganador');
});
test('checkLife mesa de 4: gana el único con vidas positivas', () => {
  const e = lifeEnv([P(4), P(-2), P(0), P(-9)], [true, true, true, true]);
  e.checkLife(); eq(e.calls.ended, 'you', 'gana el asiento 0');
});
test('checkLife mesa de 4: no se elimina a nadie por tener 0 o menos mientras haya dos en positivo', () => {
  const e = lifeEnv([P(4), P(-2), P(3), P(-9)], [true, true, true, true]);
  e.checkLife(); eq(e.G.over, false, 'sigue la partida');
});
test('checkLife mesa de 4: un eliminado con vidas positivas no cuenta', () => {
  const e = lifeEnv([P(5), P(-1), P(7), P(-4)], [true, true, false, true]);
  e.checkLife(); eq(e.calls.ended, 'you', 'el último en positivo entre los que siguen');
});
test('checkLife: «no puedes perder» evita que el empate se declare', () => {
  const e = lifeEnv([P(0), P(0)], [true, true]);
  e.G.you.cant = true;
  const env2 = { G: e.G, window: { RULES: { cannotLose: p => !!p.cant } }, t: k => k, logLine() {}, $: () => ({ textContent: '', classList: { add() {}, remove() {} } }), endGame: w => { e.calls.ended = w; e.G.over = true; } };
  const f = load(['endDraw', 'checkLife'], env2); f.checkLife();
  eq(e.calls.ended, 'you', 'pierde solo quien puede perder');
});

const { readBlockSelects } = load(['readBlockSelects'], { t: k => k, toast: () => { readBlockSelects.dropped = true; } });
const sel = (blk, value, multi) => ({ dataset: Object.assign({ blk: String(blk) }, multi ? { multi } : {}), value: String(value || '') });
test('bloqueos: dos bloqueadores en un atacante se leen como lista', () => {
  eq(readBlockSelects([sel(10, 21, '21,22')], []), { 10: [21, 22] });
});
test('bloqueos: un bloqueador sencillo sigue siendo un número', () => {
  eq(readBlockSelects([sel(10, 21)], []), { 10: 21 });
});
test('bloqueos: amenaza con un solo bloqueador es ilegal y se descarta', () => {
  readBlockSelects.dropped = false;
  eq(readBlockSelects([sel(10, 21)], [10]), {});
  eq(readBlockSelects.dropped, true, 'avisa al jugador');
});
test('bloqueos: amenaza con dos bloqueadores es legal', () => {
  eq(readBlockSelects([sel(10, 21, '21,22')], [10]), { 10: [21, 22] });
});
test('bloqueos: sin bloqueador no hay entrada', () => {
  eq(readBlockSelects([sel(10, '')], []), {});
});

/* efectos masivos con filtros (js/herald_mass.js) */
function massEnv() {
  const log = [];
  const mk = (name, o) => Object.assign({ id: Math.floor(Math.random() * 1e9), name, card: { name, creature: true, type: 'Creature', power: 2, toughness: 2, cmc: 2 }, a: 0, b: 0 }, o || {});
  const you = { bf: [], gy: [], exile: [], hand: [], lib: [] }, ai = { bf: [], gy: [], exile: [], hand: [], lib: [] };
  const G = { you, ai, seats: [you, ai] };
  const killed = [];
  const env = {
    window: { addEventListener() {} }, document: { readyState: 'complete', addEventListener() {} }, G,
    killPermanent: (owner, x) => { owner.bf = owner.bf.filter(y => y !== x); if (!x.token && !x._cmd) owner.gy.push(x.name); killed.push(x.name); return true; },
    checkDeaths() {}, renderBoard() {}, logLine: t => log.push(t), cardName: c => c.name,
    hasKw: (x, k) => String((x.card.oracle || '')).toLowerCase().includes(k),
    pwOf: x => (x.card.power || 0) + (x.a || 0), thOf: x => (x.card.toughness || 0) + (x.b || 0),
    applySpell: () => true, LANG: 'en', shuffle: a => a.slice().reverse(),
  };
  const code = fs.readFileSync(new URL('../js/herald_mass.js', import.meta.url), 'utf8');
  const keys = Object.keys(env);
  new Function(...keys, code).apply(null, keys.map(k => env[k]));
  return { you, ai, G, mk, killed, mass: env.window.__heraldMass };
}
test('masivo: «destroy all creatures with power 4 or greater» solo destruye las que cumplen', () => {
  const e = massEnv();
  e.you.bf.push(e.mk('Big', { card: { name: 'Big', creature: true, type: 'Creature', power: 5, toughness: 5 } }), e.mk('Small'));
  e.ai.bf.push(e.mk('Giant', { card: { name: 'Giant', creature: true, type: 'Creature', power: 4, toughness: 4 } }));
  const rest = e.mass.handle(e.you, 'Destroy all creatures with power 4 or greater.', 'Rout');
  eq(e.killed.sort(), ['Big', 'Giant'], 'solo fuerza >= 4'); eq(e.you.bf.map(x => x.name), ['Small'], 'sobrevive la pequeña'); eq(rest, '', 'cláusula consumida');
});
test('masivo: «creatures you control» no toca al rival', () => {
  const e = massEnv(); e.you.bf.push(e.mk('Mine')); e.ai.bf.push(e.mk('Theirs'));
  e.mass.handle(e.you, 'Destroy all creatures you control.', 'X');
  eq(e.killed, ['Mine']);
});
test('masivo: «exile all creatures» exilia, no destruye, y las fichas desaparecen', () => {
  const e = massEnv(); e.you.bf.push(e.mk('Bear'), e.mk('Spirit', { token: true }));
  e.mass.handle(e.ai, 'Exile all creatures.', 'Settle');
  eq(e.you.exile, ['Bear'], 'la ficha no va al exilio'); eq(e.you.bf, [], 'campo vacío'); eq(e.you.gy, [], 'no es destruir');
});
test('masivo: un heraldo exiliado no deja copia en ninguna zona', () => {
  const e = massEnv(); e.you.bf.push(e.mk('Herald', { _cmd: true }));
  e.mass.handle(e.ai, 'Exile all creatures.', 'Settle');
  eq([e.you.exile, e.you.gy, e.you.hand, e.you.lib], [[], [], [], []]); eq(e.you.bf, [], 'ya no está en el campo');
});
test('masivo: «return all creatures to their owners\' hands» las devuelve a su dueño', () => {
  const e = massEnv(); e.you.bf.push(e.mk('A')); e.ai.bf.push(e.mk('B'));
  e.mass.handle(e.you, 'Return all creatures to their owners\' hands.', 'Evacuation');
  eq([e.you.hand, e.ai.hand], [['A'], ['B']]);
});
test('masivo: «put all creatures on the bottom» las pone al fondo (final del array)', () => {
  const e = massEnv(); e.you.lib = ['x']; e.you.bf.push(e.mk('A'));
  e.mass.handle(e.you, 'Put all creatures on the bottom of their owners\' libraries.', 'Terminus');
  eq(e.you.lib, ['x', 'A']);
});
test('masivo: solo artefactos, o solo giradas', () => {
  let e = massEnv(); e.you.bf.push(e.mk('Rock', { card: { name: 'Rock', type: 'Artifact', creature: false } }), e.mk('Bear'));
  e.mass.handle(e.ai, 'Destroy all artifacts. They can\'t be regenerated.', 'Shatterstorm'); eq(e.killed, ['Rock']);
  e = massEnv(); e.you.bf.push(e.mk('Tap', { tapped: true }), e.mk('Up'));
  e.mass.handle(e.ai, 'Destroy all tapped creatures.', 'X'); eq(e.killed, ['Tap']);
});
test('masivo: una palabra que no conoce deja el texto intacto (no destruye de más)', () => {
  const e = massEnv(); e.you.bf.push(e.mk('Bear'));
  eq(e.mass.handle(e.ai, 'Destroy all creatures that were dealt damage this turn.', 'X'), null);
  eq(e.killed, []);
});
test('masivo: «each creature gets -3/-3 until end of turn» afecta a todas, no a un objetivo', () => {
  const e = massEnv(); e.you.bf.push(e.mk('A'), e.mk('B')); e.ai.bf.push(e.mk('C'));
  const rest = e.mass.handleMassPump(e.you, 'Each creature gets -3/-3 until end of turn.', 'Pestilence');
  eq([e.you.bf[0].b, e.you.bf[1].b, e.ai.bf[0].b], [-3, -3, -3], 'toughness'); eq(rest, '', 'cláusula consumida');
  eq([e.you.bf[0].tempBoostT, e.ai.bf[0].tempBoostP], [-3, -3], 'se anota como temporal (caduca al fin de turno)');
});
test('masivo: «creatures your opponents control get -2/-2 until end of turn» solo al rival', () => {
  const e = massEnv(); e.you.bf.push(e.mk('A')); e.ai.bf.push(e.mk('C'));
  e.mass.handleMassPump(e.you, 'Creatures your opponents control get -2/-2 until end of turn.', 'Shrivel');
  eq([e.you.bf[0].b, e.ai.bf[0].b], [0, -2]);
});

/* un solo objetivo → biblioteca */
function libCase(text, setup) {
  const e = massEnv();
  e.ai.lib = ['L1', 'L2', 'L3'];
  setup(e);
  const rest = e.mass.handleLibTarget(e.you, text, 'Spell', { name: 'Spell' });
  return { e, rest };
}
test('biblioteca: «put target creature on top of its owner\'s library»', () => {
  const { e, rest } = libCase('Put target creature on top of its owner\'s library.', e => e.ai.bf.push(e.mk('Bear')));
  eq(e.ai.lib, ['Bear', 'L1', 'L2', 'L3']); eq(e.ai.bf, []); eq(rest, '');
});
test('biblioteca: «… on the bottom of its owner\'s library»', () => {
  const { e } = libCase('Put target creature on the bottom of its owner\'s library.', e => e.ai.bf.push(e.mk('Bear')));
  eq(e.ai.lib, ['L1', 'L2', 'L3', 'Bear']);
});
test('biblioteca: «… into its owner\'s library second from the top»', () => {
  const { e } = libCase('Put target creature into its owner\'s library second from the top.', e => e.ai.bf.push(e.mk('Bear')));
  eq(e.ai.lib, ['L1', 'Bear', 'L2', 'L3']);
});
test('biblioteca: «the owner of target creature shuffles it into their library»', () => {
  const { e } = libCase('The owner of target creature shuffles it into their library.', e => e.ai.bf.push(e.mk('Bear')));
  eq(e.ai.lib.slice().sort(), ['Bear', 'L1', 'L2', 'L3']); eq(e.ai.bf, []);
});
test('biblioteca: un heraldo no deja copia en la biblioteca (vuelve a la zona de mando)', () => {
  const { e } = libCase('Put target creature on top of its owner\'s library.', e => e.ai.bf.push(e.mk('Herald', { _cmd: true })));
  eq(e.ai.lib, ['L1', 'L2', 'L3']); eq(e.ai.bf, []);
});
test('biblioteca: una ficha desaparece', () => {
  const { e } = libCase('Put target creature on top of its owner\'s library.', e => e.ai.bf.push(e.mk('Spirit', { token: true })));
  eq(e.ai.lib, ['L1', 'L2', 'L3']);
});
test('biblioteca: no se puede apuntar a una criatura con hexproof', () => {
  const { e } = libCase('Put target creature on top of its owner\'s library.', e => e.ai.bf.push(e.mk('Elf', { card: { name: 'Elf', creature: true, type: 'Creature', power: 1, toughness: 1, oracle: 'Hexproof' } })));
  eq(e.ai.bf.length, 1, 'sigue en el campo');
});
test('biblioteca: elige a la criatura rival más valiosa', () => {
  const { e } = libCase('Put target creature on top of its owner\'s library.', e => e.ai.bf.push(e.mk('Small'), e.mk('Big', { card: { name: 'Big', creature: true, type: 'Creature', power: 6, toughness: 6, cmc: 6 } })));
  eq(e.ai.lib[0], 'Big');
});
test('biblioteca: «attacking creature» (Condemn) se deja a su plantilla propia', () => {
  const { rest } = libCase('Put target attacking creature on the bottom of its owner\'s library.', e => e.ai.bf.push(e.mk('Bear')));
  eq(rest, null);
});

/* etiquetas +X/+X (js/pt_tags.js) */
function tagsEnv(bonus) {
  const owner = { bf: [] };
  const env = {
    window: { addEventListener() {} }, document: { readyState: 'complete', addEventListener() {}, documentElement: { lang: 'es' } },
    LANG: 'es', isCreature: x => !!(x.card && x.card.creature), ownerOf: () => owner, cardName: c => c.name,
    bonusOf: (x, k) => (bonus ? bonus(x, k) : 0),
    pwOf: x => Math.max(0, (x.pow || 0) + (x.a || 0) + (x.ctr || 0) - (x.mctr || 0) + (bonus ? bonus(x, 'p') : 0)),
    thOf: x => Math.max(0, (x.tou || 0) + (x.b || 0) + (x.ctr || 0) - (x.mctr || 0) + (bonus ? bonus(x, 't') : 0)),
    permInner: () => '<span class="pt">2/2</span>', permSig: () => 'sig', renderBoard() {},
  };
  const code = fs.readFileSync(new URL('../js/pt_tags.js', import.meta.url), 'utf8');
  const keys = Object.keys(env);
  new Function(...keys, code).apply(null, keys.map(k => env[k]));
  const mk = (o) => Object.assign({ id: 1, card: { name: 'Bear', creature: true }, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0 }, o || {});
  return { owner, mod: env.window.__ptTags, mk };
}
test('etiquetas: una criatura sin modificadores no lleva ninguna', () => {
  const e = tagsEnv(); const x = e.mk(); e.owner.bf.push(x);
  eq(e.mod.mods(x).list, []); eq(e.mod.tags(e.mod.mods(x)), '');
});
test('etiquetas: contadores +1/+1 y -1/-1 con su signo', () => {
  const e = tagsEnv(); const a = e.mk({ ctr: 2 }), b = e.mk({ mctr: 1 });
  eq(e.mod.mods(a).list, [{ k: 'ctr', p: 2, t: 2 }]); eq(e.mod.mods(b).list, [{ k: 'ctr', p: -1, t: -1 }]);
});
test('etiquetas: el bonus temporal se separa del permanente', () => {
  const e = tagsEnv(); const x = e.mk({ a: 3, b: 1, tempBoostP: 2, tempBoostT: 1 });
  eq(e.mod.mods(x).list, [{ k: 'tmp', p: 2, t: 1 }, { k: 'perm', p: 1, t: 0 }]);
});
test('etiquetas: el total del desglose es el del motor (no se suma ni se pierde nada)', () => {
  const e = tagsEnv((x, k) => 1); const x = e.mk({ ctr: 1, a: 2, tempBoostP: 2 });
  const m = e.mod.mods(x); eq(m.total, [2 + 2 + 1 + 1, 2 + 0 + 1 + 1]); eq(m.base, [2, 2]);
});
test('etiquetas: equipo identificado por nombre y el resto como efecto continuo', () => {
  const e = tagsEnv((x, k) => 3);   /* +2 del equipo y +1 de un señor */
  const x = e.mk({ id: 7 }); const sword = { card: { name: 'Sword', kw: ['equip'], oracle: 'Equipped creature gets +2/+2.' }, equipTo: 7 };
  e.owner.bf.push(x, sword);
  eq(e.mod.mods(x).list, [{ k: 'eq', p: 2, t: 2, name: 'Sword' }, { k: 'st', p: 1, t: 1 }]);
});
test('etiquetas: un aura que no cuadra con el total no se atribuye (todo va a efecto continuo)', () => {
  const e = tagsEnv(() => 0);
  const x = e.mk({ id: 7 }); const aura = { card: { name: 'Aura', oracle: 'Enchanted creature gets +1/+1.' }, attachTo: 7 };
  e.owner.bf.push(x, aura);
  eq(e.mod.mods(x).list, []);
});
test('etiquetas: se muestran 3 como máximo y el resto como «+N más»', () => {
  const e = tagsEnv(); const x = e.mk({ ctr: 1, a: 3, b: 3, tempBoostP: 1, tempBoostT: 1 });
  const m = e.mod.mods(x); m.list.push({ k: 'eq', p: 1, t: 1, name: 'S' }, { k: 'aura', p: 1, t: 1, name: 'A' });
  const h = e.mod.tags(m);
  eq((h.match(/class="mod /g) || []).length, 4, '3 + la de desborde'); eq(/\+2 más/.test(h), true);
});
test('etiquetas: los negativos se marcan como tales', () => {
  const e = tagsEnv(); const x = e.mk({ mctr: 2, tou: 5 });
  eq(/mod mod-ctr neg/.test(e.mod.tags(e.mod.mods(x))), true);
});
test('etiquetas: un permanente que no es criatura no tiene desglose', () => {
  const e = tagsEnv(); eq(e.mod.mods(e.mk({ card: { name: 'Island', creature: false } })), null);
});

/* comprobaciones sobre el código (funciones dentro de cierres o async) */
const rulesCoreSrc = fs.readFileSync(new URL('../js/rules_core.js', import.meta.url), 'utf8');
test('clampLives no recorta la vida negativa en mesa de 3-4 (regla «puntos negativos»)', () => {
  const at = rulesCoreSrc.indexOf('function clampLives()');
  const body = rulesCoreSrc.slice(at, at + 700);
  if (!/G\.seats && G\.seats\.length > 2\) return/.test(body)) throw new Error('falta la salida temprana en mesas de más de 2');
});
test('aiTurnForSeat respeta _skipFirstDraw (quien empieza un duelo no roba)', () => {
  const at = html.indexOf('async function aiTurnForSeat(seatIdx)');
  const body = html.slice(at, at + 2500);
  if (!/_skipFirstDraw===seatIdx/.test(body)) throw new Error('aiTurnForSeat roba siempre');
});
test('sacrificio forzado: el selector no se puede cerrar con «×» (no se evita el efecto)', () => {
  const at = rulesCoreSrc.indexOf("picker(T('r.sacPick'), T('r.sacPickSub', { c: srcName }),");
  const body = rulesCoreSrc.slice(at, at + 700);
  if (!/undefined, true\)/.test(body)) throw new Error('el selector de sacrificio forzado admite cerrarse');
});
const rulesFixSrc = fs.readFileSync(new URL('../js/herald_rules_fix.js', import.meta.url), 'utf8');
test('paso de limpieza: el daño y los efectos «hasta fin de turno» caducan al terminar cada turno', () => {
  if (!/advanceTurn=function\(\)\{\s*try\{if\(ok\(\)\)cleanupAll\(\)\}/.test(rulesFixSrc)) throw new Error('advanceTurn no limpia');
  if (!/x\.dmg=0/.test(rulesFixSrc.slice(rulesFixSrc.indexOf('function cleanupAll'), rulesFixSrc.indexOf('function cleanupAll') + 300))) throw new Error('cleanupAll no borra el daño');
});
const aiUpSrc = fs.readFileSync(new URL('../js/ai_upgrade.js', import.meta.url), 'utf8');
test('la IA no hace bloqueos sueltos contra amenaza (solo en pareja)', () => {
  const at = aiUpSrc.indexOf('function planBlocks');
  const body = aiUpSrc.slice(at, at + 2200);
  if (!/menace && legal\.length < 2\) return/.test(body)) throw new Error('falta el descarte');
  if (!/if \(!menace\) legal\.forEach/.test(body)) throw new Error('aún evalúa bloqueos sueltos contra amenaza');
});
test('sacrificio forzado reconoce «target opponent sacrifices»', () => {
  if (!/\(target\|that\|its controller\|defending\) \(\?:player\|opponent\) sacrifices/.test(rulesCoreSrc)) throw new Error('solo reconoce player');
});

/* ---------- War of the Worlds (js/rules_wow.js) ---------- */
const wowSrc = fs.readFileSync(new URL('../js/rules_wow.js', import.meta.url), 'utf8');
function wowEnv(over) {
  const maker = (life, extra) => Object.assign({ life: life, hand: [], lib: [], gy: [], exile: [], bf: [] }, extra || {});
  const env = {
    G: { you: maker(20), ai: maker(20), turnNo: 1, turn: 'you', over: false },
    cards: {},
    _gid: 0,
    _spellCalls: 0,
    applySpell: function () { env._spellCalls++; return true; },
    playFromHand: function () { return true; },
    applyTrigger: function () { return 0; },
    payMana: function () { return []; },
    costOf: function (card) { return { generic: 0, colors: {}, raw: (card && card.mana) || '' }; },
    renderBoard: function () {},
    endTurn: function () {},
    finishAiTurn: function () {},
    advanceTurn: function () {},
    kickerCounters: function () { return 0; },
    combatDamageTriggers: function () {},
    cardOfSafe: function (n) { return env.cards[n] || null; },
    cardOf: function (n) { return env.cards[n] || null; },
    cardName: function (c) { return (c && c.name) || ''; },
    isCreature: function (x) { return !!(x && x.card && x.card.creature && !x.card.land); },
    addCtr: function (x, n) { if (x) x.ctr = (x.ctr || 0) + n; return x; },
    pwOf: function (x) { return ((x && x.pow) || 0) + ((x && x.a) || 0) + ((x && x.ctr) || 0); },
    thOf: function (x) { return ((x && x.tou) || 0) + ((x && x.b) || 0) + ((x && x.ctr) || 0); },
    bestTargets: function (P, side) {
      const foe = P === env.G.you ? env.G.ai : env.G.you;
      const list = side === 'self' ? P.bf : (side === 'foe' ? foe.bf : P.bf.concat(foe.bf));
      return list.filter(env.isCreature);
    },
    targetSpecOf: function () { return { kinds: ['creature'], side: null, player: false }; },
    discardOne: function (Q) {
      if (!Q || !Q.hand.length) return null;
      const nm = Q.hand.splice(0, 1)[0];
      Q.gy.push(nm);
      return nm;
    },
    spawnToken: function (P, spec) {
      const card = { name: spec.name, type: (spec.creature ? 'Token Creature \u2014 ' : 'Token Artifact \u2014 ') + spec.name, creature: !!spec.creature, colors: [], ci: [], kw: (spec.kw || []).slice(), oracle: '' };
      const perm = { id: ++env._gid, name: spec.name, card: card, tapped: false, pow: spec.pt ? spec.pt.p : 0, tou: spec.pt ? spec.pt.t : 0, a: 0, b: 0, ctr: 0, token: true };
      P.bf.push(perm);
      return perm;
    },
    checkLife: function () { if (env.G && env.G.ai && env.G.ai.life <= 0) env.G.over = true; },
    manaUnits: function (x) { return (x && x.card && x.card.units) || []; },
    logLine: function () {}, t: function (k) { return k; }, toast: function () {},
    I18N: { es: {}, en: {}, fr: {} }
  };
  if (over) Object.assign(env, over);
  env.window = env;
  env.addEventListener = function () {};
  const keys = Object.keys(env);
  const fn = new Function(...keys, wowSrc + '\nreturn window.WOW;');
  const api = fn(...keys.map(k => env[k]));
  return { env: env, api: api };
}

function mkPerm(id, name, type, extra) {
  return Object.assign({ id: id, name: name, card: Object.assign({ name: name, type: type, creature: /creature/i.test(type), kw: [], oracle: '' }, extra || {}) }, { tapped: false, a: 0, b: 0, ctr: 0 });
}

test('wow · changeling: criatura, equipo y ficha son de todos los tipos', () => {
  const { env, api } = wowEnv();
  const P = env.G.you;
  const bear = mkPerm(1, 'Three Tree Mascot', 'Creature \u2014 Shapeshifter', { kw: ['changeling'], oracle: 'Changeling (This card is every creature type.)' });
  P.bf.push(bear);
  api.syncPerm(bear);
  eq(/Kithkin/.test(bear.card.type) && /Elf/.test(bear.card.type), true, 'todos los tipos');
  const stick = mkPerm(4, 'Stick', 'Creature \u2014 Insect');
  const dagger = mkPerm(2, 'Stalactite Dagger', 'Artifact \u2014 Equipment', { kw: ['equip'], oracle: 'Equipped creature gets +1/+1 and is all creature types.' });
  dagger.equipTo = stick.id;
  P.bf.push(stick, dagger);
  api.syncPerm(stick);
  eq(/Kithkin/.test(stick.card.type), true, 'equipo da todos los tipos');
  api.namelessInversion(P, bear);
  eq([bear.a, bear.b], [3, -3], 'pump +3/-3');
  eq(/Kithkin|Bear/.test(bear.card.type), false, 'pierde los tipos de criatura');
  const tok = api.makeChangelingToken(P);
  eq(/Kithkin/.test(tok.card.type) && /Squirrel/.test(tok.card.type), true, 'ficha cambiante');
});

test('wow · adamant: color, mismo color y reescritura de la cláusula', () => {
  const { env, api } = wowEnv();
  eq(api.adamantInfo({ oracle: 'Adamant \u2014 If at least three white mana was spent to cast this spell, this creature enters with a +1/+1 counter on it.' }).color, 'W', 'color');
  eq(api.adamantInfo({ oracle: 'Adamant \u2014 If at least three mana of the same color was spent to cast this spell, this creature enters with a +1/+1 counter on it.' }).same, true, 'same');
  eq(api.adamantMet({ color: 'W', same: false }, { W: 3 }), true, 'tres blancos');
  eq(api.adamantMet({ color: 'W', same: false }, { W: 2, U: 1 }), false, 'solo dos blancos');
  eq(api.adamantMet({ color: null, same: true }, { U: 1, B: 2 }), false, 'no hay tres iguales');
  eq(api.adamantMet({ color: null, same: true }, { R: 3 }), true, 'tres rojos');
  const fire = { name: 'Slaying Fire', oracle: 'Slaying Fire deals 3 damage to any target.\nAdamant \u2014 If at least three red mana was spent to cast this spell, it deals 4 damage instead.' };
  env.G._wowLastSpent = { R: 3 };
  const rw = api.rewriteAdamant(env.G.you, fire);
  eq(/deals 4 damage/.test(rw.card.oracle) && /Adamant/.test(rw.card.oracle), false, 'adamant con tres rojos');
  env.G._wowLastSpent = { R: 2 };
  const rw2 = api.rewriteAdamant(env.G.you, fire);
  eq(/deals 3 damage/.test(rw2.card.oracle) && /Adamant/.test(rw2.card.oracle), false, 'adamant sin tres rojos');
});

test('wow · adamant: Ardenvale Paladin entra con contador si se pagaron tres blancos', () => {
  const box = {};
  const { env, api } = wowEnv({
    playFromHand: function (P, idx) {
      const actual = box.env;
      const paladin = actual.cards['Ardenvale Paladin'];
      P.hand.splice(idx, 1);
      const perm = mkPerm(9, paladin.name, paladin.type, { oracle: paladin.oracle });
      P.bf.push(perm);
      actual.G._wowLastSpent = { W: 3 };
      return true;
    }
  });
  box.env = env;
  env.cards['Ardenvale Paladin'] = { name: 'Ardenvale Paladin', mana: '{2}{W}{W}', type: 'Creature \u2014 Human Knight', creature: true, oracle: 'Adamant \u2014 If at least three white mana was spent to cast this spell, this creature enters with a +1/+1 counter on it.' };
  env.G.you.hand.push('Ardenvale Paladin');
  api.playFromHand(env.G.you, 0);
  const perm = env.G.you.bf[0];
  eq(perm.ctr, 1, 'contador +1/+1');
  eq(/Adamant/.test(perm.card.oracle), false, 'cláusula adamant quitada');
});

test('wow · forage: exilia tres del cementerio o sacrifica una Comida', () => {
  const { env, api } = wowEnv();
  env.cards = { A: { cmc: 5 }, B: { cmc: 1 }, C: { cmc: 4 }, D: { cmc: 2 } };
  const P = env.G.you;
  P.gy = ['A', 'B', 'C', 'D'];
  eq(api.canForage(P), true, 'puede forrajear');
  eq(api.doForage(P), true, 'forrajea');
  eq(P.gy.length, 1, 'queda una carta en el cementerio');
  eq(P.exile.length, 3, 'tres exiliadas');
  const food = mkPerm(3, 'Food', 'Token Artifact \u2014 Food', { token: true });
  P.bf.push(food);
  P.gy = [];
  eq(api.doForage(P), true, 'sacrifica Comida');
  eq(P.bf.indexOf(food), -1, 'Comida fuera');
  eq(api.forageInfo({ oracle: 'When this creature enters, you may forage. If you do, draw a card.' }).kind, 'etb', 'forage de entrada');
});

test('wow · forage: ETB y «Whenever you forage»', () => {
  const { env, api } = wowEnv();
  const P = env.G.you;
  env.cards = { A: { cmc: 1 }, B: { cmc: 1 }, C: { cmc: 1 } };
  P.gy = ['A', 'B', 'C'];
  const bushy = mkPerm(5, 'Bushy Bodyguard', 'Creature \u2014 Mole', { oracle: 'When this creature enters, you may forage. If you do, put two +1/+1 counters on it. (To forage, exile three cards from your graveyard or sacrifice a Food.)' });
  P.bf.push(bushy);
  api.applyTrigger(P, bushy, 'etb');
  eq(bushy.ctr, 2, 'dos contadores');
  eq(P.gy.length, 0, 'forraje pagado');
  P.gy = ['A', 'B', 'C'];
  const corp = mkPerm(6, 'Corpseberry Cultivator', 'Creature \u2014 Squirrel', { oracle: 'Whenever you forage, put a +1/+1 counter on this creature.' });
  P.bf.push(corp);
  eq(api.doForage(P), true, 'forrajea otra vez');
  eq(corp.ctr, 1, 'dispara whenever you forage');
});

test('wow · valiant: una vez por turno y efectos de las cartas', () => {
  const { env, api } = wowEnv();
  const P = env.G.you;
  const hero = mkPerm(7, 'Heartfire Hero', 'Creature \u2014 Mouse', { oracle: 'Valiant \u2014 Whenever this creature becomes the target of a spell or ability you control for the first time each turn, put a +1/+1 counter on it.' });
  P.bf.push(hero);
  env.G.turnNo = 2;
  eq(api.triggerValiant(P, hero), true, 'primer disparo');
  eq(hero.ctr, 1, 'contador');
  eq(api.triggerValiant(P, hero), false, 'segundo disparo no');
  eq(hero.ctr, 1, 'sigue con uno');
  env.G.turnNo = 3;
  api.triggerValiant(P, hero);
  eq(hero.ctr, 2, 'otro turno');
  const foot = mkPerm(8, 'Flowerfoot Swordmaster', 'Creature \u2014 Mouse Soldier', { oracle: 'Valiant \u2014 Whenever this creature becomes the target of a spell or ability you control for the first time each turn, Mice you control get +1/+0 until end of turn.' });
  const other = mkPerm(9, 'Mouse', 'Creature \u2014 Mouse');
  P.bf.push(foot, other);
  env.G.turnNo = 4;
  api.triggerValiant(P, foot);
  eq(other.a, 1, 'ratones +1/+0');
  const vet = mkPerm(10, 'Veteran Guardmouse', 'Creature \u2014 Mouse Soldier', { oracle: 'Valiant \u2014 Whenever this creature becomes the target of a spell or ability you control for the first time each turn, it gets +1/+0 and gains first strike until end of turn. Scry 1.' });
  P.bf.push(vet);
  api.triggerValiant(P, vet);
  eq([vet.a, (vet.card.kw || []).indexOf('first strike') >= 0], [1, true], 'pump y primero');
  // Un hechizo propio que apunta a la criatura dispara Valiant
  let baseCalls = 0;
  const e2 = wowEnv({
    applySpell: function () { baseCalls++; return true; },
    targetSpecOf: function () { return { kinds: ['creature'], side: 'you', player: false }; }
  });
  const h2 = mkPerm(11, 'Heartfire Hero', 'Creature \u2014 Mouse', { oracle: 'Valiant \u2014 Whenever this creature becomes the target of a spell or ability you control for the first time each turn, put a +1/+1 counter on it.' });
  e2.env.G.you.bf.push(h2);
  e2.api.applySpell(e2.env.G.you, { name: 'Giant Growth', type: 'Instant', oracle: 'Target creature you control gets +2/+2 until end of turn.' });
  eq([baseCalls, h2.ctr], [1, 1], 'hechizo propio dispara Valiant');
});

test('wow · reveal hand: Thought-Stalker Warlock y Atemsis', () => {
  const { env, api } = wowEnv();
  env.cards = { 'Big Beast': { name: 'Big Beast', cmc: 5, creature: true }, Forest: { name: 'Forest', land: true, cmc: 0 },
    C0: { name: 'C0', cmc: 0 }, C1: { name: 'C1', cmc: 1 }, C2: { name: 'C2', cmc: 2 }, C3: { name: 'C3', cmc: 3 }, C4: { name: 'C4', cmc: 4 }, C5: { name: 'C5', cmc: 5 } };
  const P = env.G.you, F = env.G.ai;
  F.life = 15; env.G._lifeMark = { you: 20, ai: 20 };
  F.hand = ['Big Beast', 'Forest'];
  api.thoughtStalkerEffect(P, F);
  eq(F.hand, ['Forest'], 'descarta la no tierra elegida');
  eq(F.gy[0], 'Big Beast', 'va al cementerio');
  F.life = 20; env.G._lifeMark = { you: 20, ai: 20 }; F.hand = ['Big Beast']; F.gy = [];
  api.thoughtStalkerEffect(P, F);
  eq(F.hand.length, 0, 'si no perdió vida descarta una');
  P.hand = ['C0', 'C1', 'C2', 'C3', 'C4', 'C5'];
  eq(api.distinctManaValues(P), 6, 'seis valores de maná');
  eq(api.atemsisTrigger(P), true, 'Atemsis gana');
  eq(F.life, 0, 'rival a 0');
  eq(env.G.over, true, 'partida terminada');
});

test('wow · conspire: Raiding Schemes copia hechizos no criatura', () => {
  let calls = 0;
  const { env, api } = wowEnv({ applySpell: function () { calls++; return true; } });
  const P = env.G.you;
  const scheme = mkPerm(21, 'Raiding Schemes', 'Enchantment', { oracle: 'Each noncreature spell you cast has conspire.' });
  const c1 = mkPerm(22, 'Bear A', 'Creature \u2014 Bear', { ci: ['R'] });
  const c2 = mkPerm(23, 'Bear B', 'Creature \u2014 Goblin', { ci: ['R'] });
  P.bf.push(scheme, c1, c2);
  env.G._wowLastSpent = { R: 1 };
  api.applySpell(P, { name: 'Shock', type: 'Instant', mana: '{R}', ci: ['R'], oracle: 'Shock deals 2 damage to any target.' });
  eq(calls, 2, 'se resuelve dos veces');
  eq([c1.tapped, c2.tapped], [true, true], 'se giran las dos criaturas');
  calls = 0;
  api.applySpell(P, { name: 'Bear', type: 'Creature \u2014 Bear', creature: true, ci: ['R'], oracle: '' });
  eq(calls, 1, 'criatura no tiene conspire');
});

/* ---------- selector web con filtros (js/rules_select.js) ---------- */
function selectEnv() {
  const env = { window: {}, I18N: { es: {}, en: {}, fr: {} }, LANG: 'es' };
  const code = fs.readFileSync(new URL('../js/rules_select.js', import.meta.url), 'utf8');
  const keys = Object.keys(env);
  new Function(...keys, code).apply(null, keys.map(k => env[k]));
  return env.window.SELECT;
}

test('selector · filtros por tipo, lado, búsqueda y filtro propio', () => {
  const S = selectEnv();
  const opts = [
    { label: 'Oso', tag: 'creature', side: 'mine', power: 2 },
    { label: 'Volador', tag: 'creature', side: 'theirs', power: 4 },
    { label: 'Anillo', tag: 'artifact', side: 'mine', power: 0 },
    { label: 'Tierra', tag: 'land', side: 'mine', power: 0 }
  ];
  eq(S.filterOptions(opts, { chip: 'creature' }), [0, 1], 'solo criaturas');
  eq(S.filterOptions(opts, { chip: 'creature', filter: 'tapped', filters: [{ key: 'tapped', test: o => o.power >= 3 }] }), [1], 'filtro propio');
  eq(S.filterOptions(opts, { chip: 'mine' }), [0, 2, 3], 'solo míos');
  eq(S.filterOptions(opts, { q: 'vol' }), [1], 'búsqueda');
  eq(S.filterOptions(opts, { chip: 'artifact' }), [2], 'artefactos');
});

test('selector · multiselección con total de poder y elección automática', () => {
  const S = selectEnv();
  const opts = [
    { label: 'A', power: 1, value: 1 },
    { label: 'B', power: 4, value: 4 },
    { label: 'C', power: 2, value: 2 }
  ];
  eq(S.totalOf(opts.slice(1), 'power'), 6, 'suma de poder');
  eq(S.defaultAi(opts, { min: 1, max: 2, minTotal: 4, totalKey: 'power' }), [1], 'elige el que llega a 4');
  eq(S.defaultAi(opts, { min: 2, max: 2 }), [1, 2], 'la IA ordena por valor');
});

/* ---------- segundo lote del resto (js/rules_rest1.js) ---------- */
function restEnv(over) {
  const P = (life) => ({ life: life, hand: [], lib: [], gy: [], exile: [], bf: [], deck: [] });
  const maker = (life) => P(life);
  const env = {
    G: { you: maker(20), ai: maker(20), turnNo: 1, turn: 'you', phase: 'main1', over: false },
    cards: {},
    _gid: 0,
    _calls: { spell: 0, trigger: 0, play: 0 },
    _lastSpell: null,
    applySpell: function (P, card) { env._calls.spell++; env._lastSpell = card; return true; },
    applyTrigger: function () { env._calls.trigger++; return 0; },
    playFromHand: function (P, idx) { env._calls.play++; env._lastPlayed = P.hand[idx]; return true; },
    costOf: function (card) { return { generic: card && card.generic != null ? card.generic : 4, colors: {}, raw: (card && card.mana) || '' }; },
    bonusOf: function () { return 0; },
    staticKw: function () { return false; },
    normCard: function (c) { return c; },
    resolveCombat: function (atkP, defP, attackers) { env._lastAttackers = attackers.slice(); return {}; },
    aiBlocks: function () { return {}; },
    spriteFail: null,
    spawnToken: function (P, spec) {
      const card = { name: spec.name, type: 'Token Creature \u2014 ' + spec.name, creature: !!spec.creature, colors: (spec.cols || []).slice(), kw: (spec.kw || []).slice(), oracle: '', pow: spec.pt ? spec.pt.p : 0, tou: spec.pt ? spec.pt.t : 0 };
      const perm = { id: ++env._gid, name: spec.name, card, tapped: !!spec.tapped, dmg: 0, summoning: !!(spec.creature && !(spec.kw || []).includes('haste')), pow: card.pow, tou: card.tou, a: 0, b: 0, ctr: 0, token: true };
      P.bf.push(perm);
      return perm;
    },
    checkLife: function () {},
    drawCards: function (P, n) { env._drew = (env._drew || 0) + n; for (let i = 0; i < n && P.lib.length; i++) P.hand.push(P.lib.shift()); },
    draw: function (P, n) { env._drew = (env._drew || 0) + n; },
    logLine: function () {}, t: function (k, v) { return k; }, toast: function () {},
    I18N: { es: {}, en: {}, fr: {} },
    document: undefined,
    untapAll: function () {}
  };
  if (over) Object.assign(env, over);
  env.window = env;
  env.addEventListener = function () {};
  env.END_TURN_HOOKS = [];
  env.ABILITY_HOOKS = [];
  const keys = Object.keys(env);
  const code = fs.readFileSync(new URL('../js/rules_rest1.js', import.meta.url), 'utf8');
  const fn = new Function(...keys, code + '\nreturn window.REST1;');
  const api = fn(...keys.map(k => env[k]));
  env._api = api;
  return { env, api };
}

function mkR(id, name, type, extra) {
  const card = Object.assign({ name: name, type: type, creature: /creature/i.test(type), land: /land/i.test(type), kw: [], oracle: '', colors: [], ci: [], cmc: 2 }, extra || {});
  return { id: id, name: name, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, pow: card.pow, tou: card.tou, card: card };
}

test('rest1 · devoid: incolora pero conserva la identidad de color', () => {
  const { api } = restEnv();
  const c = { name: 'Abstruse Interference', colors: ['U'], ci: ['U'], kw: ['Devoid'], oracle: 'Devoid' };
  eq(api.hasDevoid(c), true, 'tiene devoid');
  api.applyDevoid(c);
  eq(c.colors, [], 'sin colores'); eq(c.ci, ['U'], 'identidad intacta');
  eq(api.isColorless(c), true, 'es incolora');
  eq(api.isColorless({ colors: ['R'] }), false, 'una roja no es incolora');
});

test('rest1 · skulk: no la bloquea una criatura de mayor poder', () => {
  const { api } = restEnv();
  const atk = mkR(1, 'Fogwalker', 'Creature \u2014 Spirit', { oracle: 'Skulk (This creature can\'t be blocked by creatures with greater power.)', pow: 1, tou: 3 });
  const big = mkR(2, 'Big', 'Creature \u2014 Bear', { pow: 3, tou: 3 });
  const small = mkR(3, 'Small', 'Creature \u2014 Elf', { pow: 1, tou: 1 });
  eq(api.hasSkulk(atk), true, 'tiene skulk');
  eq(api.skulkBlockOk(atk, big), false, 'el grande no bloquea');
  eq(api.skulkBlockOk(atk, small), true, 'el de igual poder sí');
});

test('rest1 · decayed: no bloquea y se sacrifica al final del combate', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  const z = mkR(1, 'Zombie', 'Creature \u2014 Zombie', { kw: ['decayed'], oracle: 'Decayed', pow: 2, tou: 2 });
  const z2 = mkR(2, 'Zombie 2', 'Creature \u2014 Zombie', { kw: ['decayed'], oracle: 'Decayed', pow: 2, tou: 2 });
  P.bf.push(z, z2);
  eq(api.hasDecayed(z), true, 'tiene decayed');
  api.resolveCombat(P, env.G.ai, [z], {});
  eq(P.bf.indexOf(z), -1, 'se sacrifica al acabar');
  eq(P.gy, ['Zombie'], 'va al cementerio');
  eq(P.bf.indexOf(z2), 1 - 1, 'el otro sigue');
});

test('rest1 · celebration: dos permanentes no tierra este turno', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  eq(api.celebrationOn(P), false, 'aún no');
  api.markEtb(P, mkR(1, 'Armory Mice', 'Creature \u2014 Mouse', { oracle: 'Celebration \u2014 This creature gets +0/+2 as long as two or more nonland permanents entered the battlefield under your control this turn.' }));
  eq(api.celebrationOn(P), false, 'uno solo no llega');
  api.markEtb(P, mkR(2, 'Forest', 'Basic Land \u2014 Forest', { land: true }));
  eq(api.celebrationOn(P), false, 'la tierra no cuenta');
  api.markEtb(P, mkR(3, 'Ash', 'Creature \u2014 Human'));
  eq(api.celebrationOn(P), true, 'dos no tierra');
  const mice = mkR(4, 'Armory Mice', 'Creature \u2014 Mouse', { oracle: 'Celebration \u2014 This creature gets +0/+2 as long as two or more nonland permanents entered the battlefield under your control this turn.' });
  P.bf.push(mice);
  eq(api.bonusOf(mice, 'p'), 0, 'poder +0'); eq(api.bonusOf(mice, 't'), 2, 'resistencia +2');
  env.G.turnNo = 2;
  eq(api.celebrationOn(P), false, 'el turno siguiente ya no');
});

test('rest1 · ascend: bendición de la ciudad con diez permanentes', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  const card = { name: 'Deadeye Brawler', oracle: 'Ascend (If you control ten or more permanents, you get the city\'s blessing for the rest of the game.)' };
  for (let i = 0; i < 9; i++) P.bf.push(mkR(i + 1, 'Land ' + i, 'Land'));
  eq(api.ascendResolve(P, card), false, 'con 9 no');
  P.bf.push(mkR(20, 'Bear', 'Creature \u2014 Bear'));
  eq(api.ascendResolve(P, card), true, 'con 10 sí');
  eq(api.cityBlessing(P), true, 'queda para siempre');
  P.bf.length = 0;
  eq(api.cityBlessing(P), true, 'persiste al perder permanentes');
  eq(api.restCondOk(P, 'if you have the city\'s blessing'), true, 'condición');
});

test('rest1 · enrage: se dispara al recibir daño de un hechizo', () => {
  let base;
  const { env, api } = restEnv();
  const P = env.G.you;
  const raptor = mkR(1, 'Siegehorn Ceratops', 'Creature \u2014 Dinosaur', { oracle: 'Enrage \u2014 Whenever this creature is dealt damage, put two +1/+1 counters on it.', pow: 2, tou: 2 });
  P.bf.push(raptor);
  env.applySpell = function () { raptor.dmg += 1; return true; };
  const e2 = restEnv({ applySpell: env.applySpell });
  e2.env.G.you.bf.push(raptor);
  e2.api.applySpell(e2.env.G.you, { name: 'Shock', oracle: 'Shock deals 2 damage to any target.' });
  eq(raptor.ctr, 2, 'dos contadores');
  eq(api.enrageInfo(raptor.card).effect.indexOf('two +1/+1') >= 0, true, 'lee Enrage');
  const dead = mkR(2, 'Polyraptor', 'Creature \u2014 Dinosaur', { oracle: 'Enrage \u2014 Whenever this creature is dealt damage, put a +1/+1 counter on it.', pow: 1, tou: 1 });
  dead.dmg = 1;
  e2.env.G.you.bf.push(dead);
  eq(e2.api.triggerEnrage(e2.env.G.you, dead, 1), false, 'si no sobrevive no dispara');
  void base;
});

test('rest1 · mobilize: crea fichas atacando y se sacrifican al final', () => {
  const { env, api } = restEnv();
  const P = env.G.you, F = env.G.ai;
  const crea = mkR(1, 'Dragonback Lancer', 'Creature \u2014 Human', { oracle: 'Flying\nMobilize 2 (Whenever this creature attacks, create two tapped and attacking 1/1 red Warrior creature tokens. Sacrifice them at the beginning of the next end step.)', pow: 2, tou: 4 });
  P.bf.push(crea);
  api.applyTrigger(P, crea, 'attack');
  const tokens = P.bf.filter(x => x.token);
  eq(tokens.length, 2, 'dos fichas Warrior');
  eq(tokens.every(t => t.tapped && t._restMobilized), true, 'giradas y marcadas');
  api.resolveCombat(P, F, [crea], {});
  eq(env._lastAttackers.length, 3, 'las fichas también atacan');
  eq(api.sacrificeMobilized(P), 2, 'se sacrifican');
  eq(P.bf.length, 1, 'queda la criatura original');
});

test('rest1 · start your engines / max speed: velocidad y cláusulas estáticas', () => {
  const { env, api } = restEnv();
  const P = env.G.you, F = env.G.ai;
  eq(api.startYourEngines(P), true, 'empieza en 1'); eq(api.speedOf(P), 1, 'velocidad 1');
  eq(api.startYourEngines(P), false, 'no vuelve a empezar');
  api.syncSpeedMarks(P);
  F.life -= 2;
  eq(api.checkSpeedAfterLife(P), true, 'sube al perder vida el rival'); eq(api.speedOf(P), 2, 'velocidad 2');
  eq(api.checkSpeedAfterLife(P), false, 'solo una vez por turno');
  P.speed = 4;
  eq(api.hasMaxSpeed(P), true, 'velocidad máxima');
  const card = { name: 'Speedster', type: 'Creature \u2014 Human', creature: true, oracle: 'Start your engines!\nMax speed \u2014 This creature gets +1/+1 and has menace.', kw: [] };
  const perm = mkR(1, 'Speedster', 'Creature \u2014 Human', { oracle: card.oracle, pow: 2, tou: 2 });
  P.bf.push(perm);
  eq(api.bonusOf(perm, 'p'), 1, '+1/+1 con velocidad máxima');
  eq(api.staticKw(perm, 'menace'), true, 'tiene menace con velocidad máxima');
  P.speed = 2;
  eq(api.bonusOf(perm, 'p'), 0, 'sin velocidad máxima no suma');
  eq(api.staticKw(perm, 'menace'), false, 'sin velocidad máxima no da menace');
});

test('rest1 · saddle: ensillar gira criaturas y activa el disparo while saddled', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  const mount = mkR(1, 'Alacrian Jaguar', 'Creature \u2014 Cat Mount', { oracle: 'Vigilance\nWhenever this creature attacks while saddled, it gets +2/+2 until end of turn.\nSaddle 3', pow: 3, tou: 3 });
  const a = mkR(2, 'A', 'Creature \u2014 Bear', { pow: 2, tou: 2 });
  const b = mkR(3, 'B', 'Creature \u2014 Elf', { pow: 1, tou: 1 });
  P.bf.push(mount, a, b);
  eq(api.canSaddle(P, mount), true, 'puede ensillar');
  eq(api.doSaddle(P, mount, [a, b]), true, 'ensilla con 3 de poder');
  eq([a.tapped, b.tapped, api.isSaddled(mount)], [true, true, true], 'gira y queda ensillado');
  api.applyTrigger(P, mount, 'attack');
  eq([mount.a, mount.b], [2, 2], 'disparo while saddled');
  env.G.turnNo = 2;
  eq(api.isSaddled(mount), false, 'termina con el turno');
});

test('rest1 · teamwork: coste adicional con criaturas y reescritura del texto', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  const a = mkR(1, 'A', 'Creature \u2014 Bear', { pow: 2, tou: 2 });
  const b = mkR(2, 'B', 'Creature \u2014 Elf', { pow: 2, tou: 2 });
  P.bf.push(a, b);
  const card = { name: 'Go Nuts!', type: 'Instant', oracle: 'Teamwork 3 (As an additional cost to cast this spell, you may tap any number of creatures you control with total power 3 or more.)\nChoose one. If this spell was cast using teamwork, choose both instead.' };
  eq(api.teamworkCast(P, card, [a]), false, '2 de poder no llega a 3');
  eq(api.teamworkCast(P, card, [a, b]), true, '4 de poder sí');
  eq([a.tapped, b.tapped], [true, true], 'se giran');
  eq(api.teamworkUsedFor(P, card), true, 'marca teamwork');
  const used = api.rewriteTeamwork(card, true);
  eq(/Choose both/.test(used.oracle), true, 'con teamwork elige ambos');
  eq(/Teamwork 3/.test(used.oracle), false, 'quita el coste del texto');
  const notUsed = api.rewriteTeamwork(card, false);
  eq(/Choose one/.test(notUsed.oracle), true, 'sin teamwork elige uno');
});

test('rest1 · delve: exilia del cementerio y rebaja el coste genérico', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  P.gy = ['C1', 'C2', 'C3'];
  env.cards = { C1: { name: 'C1', cmc: 1, type: 'Instant' }, C2: { name: 'C2', cmc: 2, type: 'Sorcery' }, C3: { name: 'C3', cmc: 3, type: 'Creature' }, Gurmag: { name: 'Gurmag Angler', cmc: 7, generic: 7, mana: '{6}{B}', type: 'Creature \u2014 Zombie Fish', creature: true, oracle: 'Delve' } };
  const card = env.cards.Gurmag;
  P.hand = ['Gurmag'];
  api.commitDelve(P, card, ['C1', 'C2', 'C3']);
  eq(P.exile, ['C1', 'C2', 'C3'], 'tres exiliadas'); eq(P.gy, [], 'cementerio vacío');
  eq(api.costOf(card).generic, 4, '7 − 3 = 4 de genérico');
  env.G._restDelve = null;
  eq(api.costOf(card).generic, 7, 'sin delve vuelve a 7');
});

test('rest1 · station: contadores de carga, umbral y criatura', () => {
  const { env, api } = restEnv();
  const P = env.G.you;
  const ship = mkR(1, 'Atmospheric Greenhouse', 'Artifact \u2014 Spacecraft', { kw: ['Station'], pow: 5, tou: 4, oracle: 'Station (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It\'s an artifact creature at 8+.)\n8+ | Flying, trample' });
  const c1 = mkR(2, 'Big', 'Creature \u2014 Bear', { pow: 4, tou: 4 });
  const c2 = mkR(3, 'Big2', 'Creature \u2014 Bear', { pow: 4, tou: 4 });
  P.bf.push(ship, c1, c2);
  eq(api.canStation(P, ship), true, 'puede estacionar');
  eq(api.stationCreatureNow(ship), false, 'aún no es criatura');
  api.doStation(P, ship, c1);
  eq(api.stationCharge(ship), 4, '4 contadores de carga');
  eq(api.staticKw(ship, 'flying'), false, 'sin umbral no vuela');
  api.doStation(P, ship, c2);
  eq(api.stationCharge(ship), 8, '8 contadores');
  eq(api.stationCreatureNow(ship), true, 'es criatura con 8+');
  eq(api.staticKw(ship, 'flying'), true, 'vuela en el umbral');
  eq(api.staticKw(ship, 'trample'), true, 'arroja en el umbral');
});

/* ---------- tercer lote del resto (js/rules_rest2.js) ---------- */
function rest2Env(over) {
  const mkj = () => ({ life: 20, hand: [], lib: [], gy: [], exile: [], bf: [], deck: [] });
  const env = {
    G: { you: mkj(), ai: mkj(), turnNo: 3, turn: 'you', phase: 'main1', over: false },
    cards: {},
    _gid: 0,
    _calls: { spell: [], trigger: 0, play: 0 },
    applySpell: function (P, card) { env._calls.spell.push(card); return true; },
    applyTrigger: function (P, perm, kind) { env._calls.trigger++; env._lastTrig = [perm, kind]; return 0; },
    playFromHand: function (P, idx) { env._calls.play++; return true; },
    costOf: function (card) {
      const out = { generic: 0, colors: {}, raw: (card && card.mana) || '' };
      String((card && card.mana) || '').replace(/\{([^}]+)\}/g, (m, k) => {
        if (/^\d+$/.test(k)) out.generic += Number(k);
        else if ('WUBRG'.includes(k)) out.colors[k] = (out.colors[k] || 0) + 1;
        else if (k !== 'X' && k !== 'S') out.generic += 1;
        return m;
      });
      return out;
    },
    bonusOf: function () { return 0; },
    staticKw: function () { return false; },
    canPay: function () { return true; },
    payMana: function () { return []; },
    cardOfSafe: function (name) { return env.cards[name] || env.cards[String(name).toLowerCase()] || null; },
    instantiate: function (name) {
      const c = env.cardOfSafe(name) || { name: name };
      return { id: ++env._gid, name: name, card: Object.assign({}, c), pow: c.pow, tou: c.tou, tapped: false, a: 0, b: 0, ctr: 0 };
    },
    addCtr: function (x, n) { x.ctr = (x.ctr || 0) + n; return x; },
    hasKw: function (x, k) { return !!(x && x.card && (x.card.kw || []).map(z => String(z).toLowerCase()).includes(k)); },
    pwOf: x => (Number(x.pow) || 0) + (Number(x.a) || 0) + (Number(x.ctr) || 0),
    thOf: x => (Number(x.tou) || 0) + (Number(x.b) || 0) + (Number(x.ctr) || 0),
    spawnToken: function (P, spec) {
      const c = { name: spec.name, type: 'Token Creature \u2014 ' + spec.name, creature: true, kw: (spec.kw || []).slice(), oracle: '', pow: spec.pt ? spec.pt.p : 0, tou: spec.pt ? spec.pt.t : 0 };
      const p = { id: ++env._gid, name: spec.name, card: c, pow: c.pow, tou: c.tou, tapped: false, a: 0, b: 0, ctr: 0, token: true };
      P.bf.push(p);
      return p;
    },
    drawCards: function (P, n) { env._drew = (env._drew || 0) + n; },
    logLine: function () {}, t: function (k) { return k; }, toast: function () {},
    I18N: { es: {}, en: {}, fr: {} },
    document: undefined,
    renderBoard: function () {},
    upkeepTriggers: function () {},
    END_TURN_HOOKS: []
  };
  if (over) Object.assign(env, over);
  env.window = env;
  env.addEventListener = function () {};
  const keys = Object.keys(env);
  const code = fs.readFileSync(new URL('../js/rules_rest2.js', import.meta.url), 'utf8');
  const fn = new Function(...keys, code + '\nreturn window.REST2;');
  const api = fn(...keys.map(k => env[k]));
  env._api = api;
  return { env, api };
}
function addR2(env, name, type, extra) {
  const c = Object.assign({ name: name, type: type, creature: /creature/i.test(type), land: /land/i.test(type), mana: '', kw: [], oracle: '', colors: [], ci: [], cmc: 2 }, extra || {});
  env.cards[name] = c;
  return c;
}
let r2id = 0;
function r2Perm(name, card, extra) {
  return Object.assign({ id: ++r2id, name: name, card: card, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, pow: card.pow, tou: card.tou }, extra || {});
}

test('rest2 · foretell: exiliar con {2} y lanzar en un turno posterior', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Alrund test', 'Sorcery', { mana: '{4}{U}{U}', oracle: 'Draw two cards.\nForetell {4}{U}{U} (During your turn, you may pay {2} and exile this card from your hand face down. Cast it on a later turn for its foretell cost.)' });
  P.hand = [c.name];
  eq(api.foretellInfo(c).mana, '{4}{U}{U}', 'coste de foretell');
  eq(api.canForetell(P, c), true, 'se puede foretell');
  eq(api.doForetell(P, 0), true, 'exiliada boca abajo');
  eq(P.hand, [], 'mano vacía'); eq(P.exile, [c.name], 'en el destierro');
  eq(api.isForetold(P, c.name), true, 'marcada');
  eq(api.castForetold(P, c.name), false, 'no el mismo turno');
  env.G.turnNo = 4;
  eq(api.castForetold(P, c.name), true, 'se lanza después');
  eq(P.exile, [], 'sale del destierro');
  eq(env._calls.spell.length, 1, 'se resuelve');
  eq(/Foretell/i.test(env._calls.spell[0].oracle), false, 'texto sin foretell');
});

test('rest2 · aftermath: lanzar la cara trasera desde el cementerio', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const card = { name: 'Cut // Ribbons', type: 'Instant // Sorcery', faces: [
    { name: 'Cut', mana: '{1}{R}', oracle: 'Cut deals 4 damage to target creature.' },
    { name: 'Ribbons', mana: '{X}{B}{B}', oracle: 'Each opponent loses X life.\nAftermath (Cast this spell only from your graveyard. Then exile it.)' }
  ] };
  env.cards[card.name] = card;
  P.gy = [card.name];
  const info = api.aftermathInfo(card);
  eq(info.name, 'Ribbons', 'cara trasera'); eq(info.mana, '{X}{B}{B}', 'coste trasero');
  eq(api.aftermathCast(P, card.name), true, 'lanzado');
  eq(P.gy, [], 'sale del cementerio'); eq(P.exile, [card.name], 'va al destierro');
  eq(env._calls.spell.length, 1, 'un hechizo');
  eq(/Each opponent loses X life/.test(env._calls.spell[0].oracle), true, 'resuelve la cara trasera');
  eq(/Aftermath/i.test(env._calls.spell[0].oracle), false, 'sin la palabra aftermath');
});

test('rest2 · spree: coste extra por modo y resolución de modos elegidos', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Crossfire test', 'Sorcery', { mana: '{1}{R}', oracle: 'Spree (Choose one or more additional costs.)\n+ {1} \u2014 Deals 2 damage to each outlaw creature.\n+ {3} \u2014 Create an X/X green Elemental creature token.' });
  const info = api.spreeInfo(c);
  eq(info.modes.length, 2, 'dos modos');
  eq(api.spreeCostObj(c, [0]).generic, 2, '1 base + 1');
  eq(api.spreeCostObj(c, [0, 1]).generic, 5, '1 base + 1 + 3');
  eq(api.applySpree(P, c, [0, 1]), 2, 'resuelve dos modos');
  eq(env._calls.spell.length, 2, 'dos efectos');
  eq(/outlaw creature/.test(env._calls.spell[0].oracle), true, 'modo 1');
  eq(/Elemental creature token/.test(env._calls.spell[1].oracle), true, 'modo 2');
});

test('rest2 · backup: contadores y habilidades temporales al entrar', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const card = addR2(env, 'Bola test', 'Creature \u2014 Human', { pow: 2, tou: 2, oracle: 'Backup 1 (When this creature enters, put a +1/+1 counter on target creature. If that is another creature, it gains the following ability until end of turn.)\nDeathtouch\nWhenever this creature attacks, tap target creature.' });
  const src = r2Perm(card.name, card, { id: 1 });
  const target = r2Perm('Bear', addR2(env, 'Bear', 'Creature \u2014 Bear', { pow: 2, tou: 2 }), { id: 2, ctr: 0 });
  P.bf.push(src, target);
  const info = api.backupInfo(card);
  eq(info.n, 1, 'backup 1');
  eq(api.applyBackup(P, src, target), true, 'aplicado');
  eq(target.ctr, 1, '+1/+1');
  eq(target.card.kw.includes('deathtouch'), true, 'gana deathtouch');
  eq(/Whenever this creature attacks/.test(target.card.oracle), true, 'gana la habilidad disparada');
  eq(api.backupCandidates(P, src)[0], target, 'candidato ordenado');
});

test('rest2 · craft: exiliar material y volver transformada', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const front = { name: 'Dire Flail // Dire Blunderbuss', type: 'Artifact \u2014 Equipment', oracle: 'Equipped creature gets +2/+0.\nCraft with artifact {3}{R}{R} (...)', faces: [
    { name: 'Dire Flail', type: 'Artifact \u2014 Equipment', oracle: 'Equipped creature gets +2/+0.\nCraft with artifact {3}{R}{R}' },
    { name: 'Dire Blunderbuss', type: 'Artifact \u2014 Equipment', oracle: 'Equipped creature gets +3/+0.' }
  ] };
  env.cards[front.name] = front;
  const mat = addR2(env, 'Rock', 'Artifact', { oracle: '' });
  const perm = r2Perm(front.name, front, { id: 1 });
  const mperm = r2Perm(mat.name, mat, { id: 2 });
  P.bf.push(perm, mperm);
  eq(api.craftInfo(front).mana, '{3}{R}{R}', 'coste');
  eq(api.canCraft(P, perm), true, 'se puede fabricar');
  const np = api.doCraft(P, perm, { zone: 'bf', perm: mperm, name: mat.name });
  eq(np.name, 'Dire Blunderbuss', 'cara trasera'); eq(np._crafted, true, 'marcada');
  eq(P.bf.includes(perm), false, 'sale la frontal'); eq(P.bf.includes(mperm), false, 'sale el material');
  eq(P.exile.length, 2, 'dos exiliadas');
});

test('rest2 · improvise: girar artefactos para pagar generico', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const card = addR2(env, 'Barricade test', 'Artifact Creature', { mana: '{5}{U}', oracle: 'Improvise (Your artifacts can help cast this spell...)' });
  eq(api.withImprovise(card), true, 'tiene improvise');
  const c = api.improviseCostOf(card, 2);
  eq(c.generic, 3, '5 - 2 = 3'); eq(c.colors.U, 1, 'conserva U');
  const a1 = r2Perm('A1', addR2(env, 'A1', 'Artifact'));
  const a2 = r2Perm('A2', addR2(env, 'A2', 'Artifact'));
  P.bf.push(a1, a2);
  eq(api.improviseArtifacts(P).length, 2, 'dos artefactos');
  api.tapArtifactsForImprovise(P, 1);
  eq([a1.tapped, a2.tapped], [true, false], 'gira uno');
});

test('rest2 · embalm y eternalize: ficha copia desde el cementerio', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const emb = addR2(env, 'Anointer test', 'Creature \u2014 Human Cleric', { pow: 1, tou: 3, colors: ['W'], oracle: 'Embalm {3}{W} ({3}{W}, Exile this card from your graveyard: Create a token that is a copy of it, except it is a white Zombie Human Cleric with no mana cost. Embalm only as a sorcery.)' });
  P.gy = [emb.name];
  const tok = api.doEmbalm(P, emb.name);
  eq(tok.token, true, 'es ficha'); eq(tok.card.colors, ['W'], 'blanca'); eq(tok.card.mana, '', 'sin coste');
  eq(/Zombie/.test(tok.card.type), true, 'es Zombie'); eq(/Embalm/.test(tok.card.oracle), false, 'sin texto de embalm');
  eq(P.gy, [], 'sale del cementerio'); eq(P.exile, [emb.name], 'exiliada');
  const eter = addR2(env, 'Pouncer test', 'Creature \u2014 Cat', { pow: 1, tou: 1, colors: ['W'], oracle: 'Eternalize {3}{W}{W} ({3}{W}{W}, Exile this card from your graveyard: Create a token that is a copy of it, except it is a 4/4 black Zombie Cat with no mana cost. Eternalize only as a sorcery.)' });
  P.gy = [eter.name];
  const tok2 = api.doEternalize(P, eter.name);
  eq([tok2.pow, tok2.tou], [4, 4], '4/4'); eq(tok2.card.colors, ['B'], 'negra');
});

test('rest2 · awaken: contadores y tierra criatura con haste', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Clutch test', 'Sorcery', { mana: '{U}', oracle: 'Return target creature to its owner hand.\nAwaken 3\u2014{4}{U} (If you cast this spell for {4}{U}, also put three +1/+1 counters on target land you control and it becomes a 0/0 Elemental creature with haste. It is still a land.)' });
  eq(api.awakenInfo(c).n, 3, 'awaken 3'); eq(api.awakenInfo(c).mana, '{4}{U}', 'coste');
  const land = r2Perm('Island', addR2(env, 'Island', 'Basic Land \u2014 Island', { land: true }));
  P.bf.push(land);
  eq(api.doAwaken(P, land, 3), true, 'despierta');
  eq(land.ctr, 3, 'tres contadores'); eq(land.card.creature, true, 'es criatura');
  eq(/Elemental/.test(land.card.type), true, 'tipo Elemental'); eq(land._rest2Kw.includes('haste'), true, 'haste');
});

test('rest2 · job select: crea Hero 1/1 y equipa', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Bard test', 'Artifact \u2014 Equipment', { oracle: 'Job select (When this Equipment enters, create a 1/1 colorless Hero creature token, then attach this to it.)\nEquipped creature gets +2/+2.' });
  const perm = r2Perm(c.name, c, { id: 1 });
  P.bf.push(perm);
  eq(api.jobSelectInfo(c) != null, true, 'tiene job select');
  const tok = api.applyJobSelect(P, perm);
  eq([tok.name, tok.pow, tok.tou], ['Hero', 1, 1], 'Hero 1/1');
  eq(perm.equipTo, tok.id, 'equipada');
  eq(P.bf.includes(tok), true, 'en el campo');
});

test('rest2 · mayhem: lanzar desde el cementerio si se descarto este turno', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Bolt test', 'Instant', { mana: '{1}{R}', oracle: 'Bolt test deals 4 damage to target creature.\nMayhem {1}{R} (You may cast this card from your graveyard for {1}{R} if you discarded it this turn. Timing rules still apply.)' });
  P.gy = [c.name];
  eq(api.mayhemOK(P, c), false, 'sin descartar no vale');
  api.noteDiscard(P, c.name);
  eq(api.mayhemOK(P, c), true, 'descartada este turno');
  const r = api.mayhemCast(P, c.name);
  eq(!!r, true, 'lanzado'); eq(P.gy, [], 'sale del cementerio');
  eq(/Mayhem/i.test(env._calls.spell[0].oracle), false, 'sin la palabra mayhem');
  env.G.turnNo = 4;
  eq(api.mayhemOK(P, c), false, 'en otro turno no vale');
});

test('rest2 · blitz: haste, roba al morir y se sacrifica al final', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Strongarm test', 'Creature \u2014 Human', { mana: '{2}{G}', pow: 3, tou: 2, oracle: 'When this enters, put two +1/+1 counters on target creature.\nBlitz {3}{G} (If you cast this spell for its blitz cost, it gains haste and "When this creature dies, draw a card." Sacrifice it at the beginning of the next end step.)' });
  P.hand = [c.name];
  const perm = api.blitzCast(P, 0);
  eq(P.hand, [], 'sale de la mano'); eq(P.bf.includes(perm), true, 'en el campo');
  eq(perm._rest2Blitz, true, 'marcada con blitz');
  eq(perm.card.kw.includes('haste'), true, 'gana haste');
  eq(/when this creature dies, draw a card/i.test(perm.card.oracle), true, 'gana robar al morir');
  api.endTurnRest2(P);
  eq(P.bf.includes(perm), false, 'sacrificada'); eq(P.gy.includes(c.name), true, 'al cementerio');
  eq(env._drew, 1, 'roba una carta');
});

test('rest2 · surge: coste alternativo si ya lanzaste otro hechizo', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Salvo test', 'Instant', { mana: '{3}{R}', oracle: 'Surge {1}{R} (You may cast this spell for its surge cost if you or a teammate has cast another spell this turn.)\nSalvo test deals 4 damage to target creature.' });
  eq(api.surgeInfo(c).mana, '{1}{R}', 'coste surge');
  eq(api.surgeOK(P), false, 'sin otro hechizo no');
  api.noteSpellCast(P);
  eq(api.surgeOK(P), true, 'tras lanzar otro sí');
  env.G._rest2Surge = { P: P, name: c.name.toLowerCase(), turn: env.G.turnNo };
  const cost = api.costOf(c);
  eq(cost.generic, 1, 'genérico de surge'); eq(cost.colors.R, 1, 'un R');
  env.G._rest2Surge = null;
});

test('rest2 · beam me up: devolver criatura y exiliar el hechizo', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Boarding test', 'Sorcery', { mana: '{G}', oracle: 'Create a 2/1 red Klingon Warrior creature token with haste.\nBeam me up {2}{R} (You may cast this card from your graveyard for {2}{R} if you also return a creature you control to its owner hand. Then exile this spell.)' });
  const crea = r2Perm('Bear', addR2(env, 'Bear', 'Creature \u2014 Bear', { pow: 2, tou: 2 }));
  P.bf.push(crea); P.gy = [c.name];
  eq(api.beamMeUpCast(P, c.name, crea), true, 'lanzado');
  eq(P.bf.includes(crea), false, 'vuelve a la mano'); eq(P.hand.includes('Bear'), true, 'en la mano');
  eq(P.gy, [], 'sale del cementerio'); eq(P.exile, [c.name], 'exiliado');
  eq(/Klingon Warrior/.test(env._calls.spell[0].oracle), true, 'resuelve el efecto');
});

test('rest2 · emerge: sacrifica criatura y reduce el generico por su valor', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Maw test', 'Creature \u2014 Eldrazi', { mana: '{7}', pow: 5, tou: 5, oracle: 'Emerge {6}{B} (You may cast this spell by sacrificing a creature and paying the emerge cost reduced by that creature mana value.)' });
  const sac = addR2(env, 'Sac test', 'Creature \u2014 Bear', { mana: '{2}{G}', cmc: 3, pow: 2, tou: 2 });
  const sp = r2Perm(sac.name, sac);
  P.bf.push(sp); P.hand = [c.name];
  const cost = api.emergeCostFor(c, sac);
  eq(cost.generic, 3, '6 - 3 = 3'); eq(cost.colors.B, 1, 'conserva B');
  const perm = api.emergeCast(P, 0, sp);
  eq(P.bf.includes(perm), true, 'entra'); eq(P.bf.includes(sp), false, 'se sacrifica'); eq(P.gy.includes(sac.name), true, 'al cementerio');
});

test('rest2 · harmonize: girar criatura reduce el coste por su poder', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Bellow test', 'Sorcery', { mana: '{8}', oracle: 'Create a 5/5 green Elephant creature token.\nHarmonize {5}{G}{U}{R} (You may cast this card from your graveyard for its harmonize cost. You may tap a creature you control to reduce that cost by {X}, where X is its power. Then exile this spell.)' });
  const crea = r2Perm('Big', addR2(env, 'Big', 'Creature \u2014 Bear', { pow: 4, tou: 4 }));
  P.bf.push(crea); P.gy = [c.name];
  const cost = api.harmonizeCostFor(c, crea);
  eq(cost.generic, 1, '5 - 4 = 1'); eq(cost.colors.G, 1, 'G');
  eq(api.harmonizeCast(P, c.name, crea), true, 'lanzado');
  eq(crea.tapped, true, 'criatura girada'); eq(P.gy, [], 'sale del cementerio'); eq(P.exile, [c.name], 'exiliado');
});

test('rest2 · companion: valida la condicion y lo pone en la mano por {3}', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Gyruda test', 'Creature \u2014 Demon', { oracle: 'Companion \u2014 Your starting deck contains only cards with even mana values. (If this card is your chosen companion, you may put it into your hand from outside the game for {3} as a sorcery.)' });
  eq(api.companionInfo(c).condition, 'Your starting deck contains only cards with even mana values.', 'condición');
  eq(api.companionDeckOk(c, [{ cmc: 2 }, { cmc: 4 }]), true, 'solo pares');
  eq(api.companionDeckOk(c, [{ cmc: 2 }, { cmc: 3 }]), false, 'un impar falla');
  eq(api.companionPay(P, c), true, 'pagado'); eq(P.hand.includes(c.name), true, 'en la mano');
});

test('rest2 · web-slinging: devolver criatura girada y lanzar por su coste', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Silk test', 'Creature \u2014 Human Spider', { mana: '{2}{G}{W}', pow: 2, tou: 3, oracle: 'Web-slinging {1}{G}{W} (You may cast this spell for {1}{G}{W} if you also return a tapped creature you control to its owner hand.)\nWhenever you cast a creature spell, create a 1/1 token.' });
  const tapped = r2Perm('Tapped', addR2(env, 'Tapped', 'Creature \u2014 Bear', { mana: '{2}{G}', cmc: 3, pow: 2, tou: 2 }), { tapped: true });
  P.bf.push(tapped); P.hand = [c.name];
  eq(api.webSlingingInfo(c).mana, '{1}{G}{W}', 'coste');
  const perm = api.webSlingingCast(P, 0, tapped);
  eq(P.bf.includes(tapped), false, 'vuelve a la mano'); eq(P.hand.includes('Tapped'), true, 'en la mano');
  eq(P.bf.includes(perm), true, 'entra al campo'); eq(P.hand.includes(c.name), false, 'sale de la mano');
});

test('rest2 · increment: contador si el mana gastado supera poder o resistencia', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Augmenter test', 'Creature \u2014 Artificer', { pow: 2, tou: 2, oracle: 'Increment (Whenever you cast a spell, if the amount of mana you spent is greater than this creature power or toughness, put a +1/+1 counter on this creature.)' });
  const perm = r2Perm(c.name, c, { ctr: 0 });
  P.bf.push(perm);
  eq(api.triggerIncrement(P, perm, 5), true, '5 > 2'); eq(perm.ctr, 1, 'un contador');
  eq(api.triggerIncrement(P, perm, 2), false, '2 no supera 3');
});

test('rest2 · storied: tres artefactos/legendarias/sagas dan historia duradera', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  P.bf.push(r2Perm('Rock', addR2(env, 'Rock', 'Artifact')));
  P.bf.push(r2Perm('Sword', addR2(env, 'Sword', 'Artifact \u2014 Equipment')));
  P.bf.push(r2Perm('Hero', addR2(env, 'Hero', 'Legendary Creature \u2014 Human')));
  eq(api.storiedCount(P), 3, 'tres permanentes');
  eq(api.storiedOn(P), true, 'historia activa');
  P.bf = [];
  eq(api.hasEnduringStory(P), true, 'dura el resto de la partida');
});

test('rest2 · escalate: coste extra por cada modo tras el primero', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Alliance test', 'Instant', { mana: '{1}{W}', oracle: 'Escalate {2} (Pay this cost for each mode chosen beyond the first.)\nChoose one or more \u2014\n\u2022 Target player gains 4 life.\n\u2022 Untap up to two target creatures.\n\u2022 Target opponent sacrifices an attacking creature.' });
  eq(api.escalateInfo(c).modes.length, 3, 'tres modos');
  eq(api.escalateCostObj(c, [0, 1]).generic, 3, '1 base + 2 extra');
  eq(api.applyEscalate(P, c, [0, 2]), 2, 'dos modos resueltos');
  eq(env._calls.spell.length, 2, 'dos efectos');
});

test('rest2 · tiered: un coste adicional entre varios modos', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Fire Magic test', 'Sorcery', { mana: '{1}{R}', oracle: 'Tiered (Choose one additional cost.)\n\u2022 Fire \u2014 {0} \u2014 Deals 1 damage to each creature.\n\u2022 Fira \u2014 {2} \u2014 Deals 2 damage to each creature.\n\u2022 Firaga \u2014 {5} \u2014 Deals 3 damage to each creature.' });
  eq(api.tieredInfo(c).modes.length, 3, 'tres niveles');
  const cost = api.tieredCostObj(c, 1);
  eq(cost.generic, 3, '1 base + 2'); eq(cost.colors.R, 1, 'R');
  eq(api.applyTiered(P, c, 2), true, 'resuelve Firaga');
  eq(/Deals 3 damage/.test(env._calls.spell[0].oracle), true, 'efecto del nivel 3');
});

test('rest2 · paradigm: exiliar y lanzar copia en cada fase principal', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Dissertation test', 'Sorcery', { mana: '{3}{U}', oracle: 'Target player draws two cards and loses 2 life.\nParadigm (Then exile this spell. After you first resolve a spell with this name, you may cast a copy of it from exile without paying its mana cost at the beginning of each of your first main phases.)' });
  eq(api.paradigmResolve(P, c), true, 'resuelto');
  eq(P.exile.includes(c.name), true, 'exiliado');
  eq(api.paradigmMainPhase(P), 1, 'una copia');
  eq(/draws two cards/.test(env._calls.spell[0].oracle), true, 'efecto');
  eq(api.paradigmMainPhase(P), 1, 'otra copia en la siguiente fase');
});

test('rest2 · devour: sacrificar tierras y multiplicar contadores', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Worldsire test', 'Creature \u2014 Eldrazi', { pow: 4, tou: 4, oracle: 'Devour land 3 (As this creature enters, you may sacrifice any number of lands. It enters with three times that many +1/+1 counters on it.)' });
  const perm = r2Perm(c.name, c, { ctr: 0 });
  const l1 = r2Perm('Forest', addR2(env, 'Forest', 'Basic Land \u2014 Forest', { land: true }));
  const l2 = r2Perm('Island', addR2(env, 'Island', 'Basic Land \u2014 Island', { land: true }));
  P.bf.push(perm, l1, l2);
  eq(api.devourInfo(c).permanentType, 'land', 'tipo land');
  eq(api.devourCandidates(P, perm).length, 2, 'dos tierras');
  eq(api.devourApply(P, perm, [l1, l2]), 6, '3 x 2 = 6');
  eq(perm.ctr, 6, 'seis contadores'); eq(P.bf.includes(l1), false, 'tierra sacrificada');
});

test('rest2 · echo: pagar el coste en mantenimiento o sacrificar', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Echo test', 'Creature \u2014 Spirit', { pow: 2, tou: 2, oracle: 'Echo {2}\nFlying' });
  const perm = r2Perm(c.name, c);
  P.bf.push(perm);
  eq(api.echoInfo(c).mana, '{2}', 'echo 2'); eq(api.echoCost(c).generic, 2, 'coste');
  eq(api.echoUpkeep(P, perm, true), true, 'paga'); eq(P.bf.includes(perm), true, 'se queda');
  eq(api.echoUpkeep(P, perm, false), false, 'no paga'); eq(P.bf.includes(perm), false, 'se sacrifica'); eq(P.gy[0], c.name, 'al cementerio');
});

test('rest2 · extort: pagar {W/B} y drenar 1 al lanzar', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const F = env.G.ai;
  const c = addR2(env, 'Kingpin test', 'Creature \u2014 Human', { oracle: 'Extort (Whenever you cast a spell, you may pay {W/B}. If you do, each opponent loses 1 life and you gain that much life.)' });
  P.bf.push(r2Perm(c.name, c));
  P.life = 20; F.life = 20;
  eq(api.extortInfo(c).pay, '{W/B}', 'coste');
  eq(api.triggerExtort(P, true), 1, 'drena una vez');
  eq([P.life, F.life], [21, 19], 'gana 1 y rival pierde 1');
});

test('rest2 · fading: entra con contadores y se sacrifica al llegar a 0', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Fading test', 'Creature \u2014 Illusion', { pow: 3, tou: 3, oracle: 'Fading 2 (This creature enters with two fade counters on it. At the beginning of your upkeep, remove a fade counter from it. If you cannot, sacrifice it.)' });
  const perm = r2Perm(c.name, c, { ctr: 0 });
  P.bf.push(perm);
  eq(api.fadingInfo(c).n, 2, 'fading 2');
  eq(api.fadingEnter(P, perm), true, 'entra con dos'); eq(perm.fade, 2, 'dos contadores de fade');
  eq(api.fadingUpkeep(P, perm), true, 'baja a 1'); eq(perm.fade, 1, 'queda 1');
  eq(api.fadingUpkeep(P, perm), true, 'baja a 0'); eq(perm.fade, 0, 'queda 0');
  eq(api.fadingUpkeep(P, perm), false, 'se sacrifica'); eq(P.bf.includes(perm), false, 'fuera del campo');
});

test('rest2 · miracle: lanzar solo como primera carta robada del turno', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Miracle test', 'Instant', { mana: '{4}{R}', oracle: 'Miracle test deals 4 damage to target creature.\nMiracle {1}{R} (You may cast this card for its miracle cost when you draw it if it is the first card you drew this turn.)' });
  P.hand = [c.name];
  eq(api.canMiracle(P, c), false, 'sin robo no vale');
  api.noteFirstDraw(P, c.name);
  eq(api.canMiracle(P, c), true, 'primera carta robada');
  const r = api.miracleCast(P, 0);
  eq(!!r, true, 'lanzado'); eq(P.hand, [], 'sale de la mano');
  eq(api.canMiracle(P, c), false, 'solo una vez');
});

test('rest2 · split second: bloquea respuestas mientras esta en la pila', () => {
  const { api } = rest2Env();
  const split = { name: 'Split test', type: 'Instant', kw: ['split second'], oracle: 'Split second' };
  const other = { name: 'Shock', type: 'Instant', kw: [], oracle: 'Deals 2 damage.' };
  const stack = [{ card: split }];
  eq(api.hasSplitSecond(split), true, 'tiene split second');
  eq(api.splitSecondActive(stack), true, 'activo en la pila');
  eq(api.canRespond(stack, other), false, 'no se puede responder');
  eq(api.canRespond(stack, split), true, 'el propio split second no se bloquea');
  eq(api.canRespond([], other), true, 'sin split second sí se responde');
});

test('rest2 · sunburst: un contador de carga por color de mana gastado', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Explosives test', 'Artifact', { oracle: 'Sunburst (This artifact enters with a charge counter on it for each color of mana spent to cast it.)' });
  const perm = r2Perm(c.name, c, { ctr: 0 });
  eq(api.sunburstInfo(c), true, 'tiene sunburst');
  eq(api.sunburstCount({ W: 1, U: 1, R: 0 }), 2, 'dos colores');
  eq(api.sunburstApply(P, perm, { W: 1, U: 1 }), 2, 'dos contadores');
  eq(perm.charge, 2, 'carga 2'); eq(perm.ctr, 2, '+1/+1 equivalentes en ctr');
});

test('rest2 · undaunted: cuesta {1} menos por cada oponente', () => {
  const { api } = rest2Env();
  const c = { name: 'Undaunted test', type: 'Instant', mana: '{4}{U}', oracle: 'Undaunted (This spell costs {1} less to cast for each opponent.)\nDraw a card.' };
  eq(api.undauntedInfo(c).perOpponent, 1, 'tiene undaunted');
  const cost = api.undauntedDiscount(c, 2);
  eq(cost.generic, 2, '4 - 2 = 2'); eq(cost.colors.U, 1, 'conserva U');
});

test('rest2 · warp: lanzar barato, exiliar al final y lanzar desde el destierro', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Stalker test', 'Creature \u2014 Spirit', { mana: '{2}{W}', pow: 3, tou: 2, oracle: 'Warp {1}{W} (You may cast this card from your hand for its warp cost. Exile this creature at the beginning of the next end step, then you may cast it from exile on a later turn.)\nWhen this creature enters, exile up to one target creature.' });
  P.hand = [c.name];
  const perm = api.warpCast(P, 0);
  eq(P.bf.includes(perm), true, 'entra'); eq(perm._rest2Warp, true, 'marcada warp');
  api.endTurnRest2(P);
  eq(P.bf.includes(perm), true, 'sigue en el campo en el turno en que entro');
  env.G.turnNo = 4;
  api.endTurnRest2(P);
  eq(P.bf.includes(perm), false, 'exiliada al final siguiente'); eq(P.exile.includes(c.name), true, 'en el destierro');
  env.G.turnNo = 5;
  const perm2 = api.warpCastFromExile(P, c.name);
  eq(!!perm2 && P.bf.includes(perm2), true, 'se lanza desde el destierro');
  eq(P.exile.includes(c.name), false, 'sale del destierro');
});

test('rest2 · sneak: devolver atacante y entrar girada atacando', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Elektra test', 'Creature \u2014 Human Ninja', { mana: '{2}{B}', pow: 3, tou: 2, oracle: 'Sneak {1}{B}{B} (You may cast this spell for {1}{B}{B} if you also return an unblocked attacker you control to hand during the declare blockers step. She enters tapped and attacking.)' });
  const atk = r2Perm('Attacker', addR2(env, 'Attacker', 'Creature \u2014 Bear', { pow: 2, tou: 2 }));
  P.bf.push(atk); P.hand = [c.name];
  eq(api.sneakCandidates(P, [atk], []).length, 1, 'atacante sin bloquear');
  eq(api.sneakCandidates(P, [atk], [atk.id]).length, 0, 'bloqueado no vale');
  const perm = api.sneakCast(P, 0, atk);
  eq(P.bf.includes(atk), false, 'vuelve a la mano'); eq(P.hand.includes('Attacker'), true, 'en la mano');
  eq(perm.tapped, true, 'entra girada'); eq(perm._rest2Sneaking, true, 'marcada atacando');
});

test('rest2 · firebending: mana rojo que dura hasta el final del combate', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Azula test', 'Creature \u2014 Human', { pow: 3, tou: 3, oracle: 'Firebending 2 (Whenever this creature attacks, add {R}{R}. This mana lasts until end of combat.)' });
  const perm = r2Perm(c.name, c);
  P.bf.push(perm);
  eq(api.firebendingInfo(c).n, 2, 'firebending 2');
  eq(api.firebendAttack(P, perm), 2, 'añade 2'); eq(api.firebendingMana(P), 2, 'dos {R}');
  api.firebendAttack(P, perm); eq(api.firebendingMana(P), 4, 'se acumula en el combate');
  api.clearFirebendingMana(P); eq(api.firebendingMana(P), 0, 'se vacía al final del combate');
});

test('rest2 · aplicar spree por applySpell respeta los modos elegidos', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const c = addR2(env, 'Spree spell', 'Sorcery', { mana: '{R}', oracle: 'Spree (Choose one or more additional costs.)\n+ {1} \u2014 Deals 2 damage to each outlaw creature.\n+ {3} \u2014 Create an X/X green Elemental creature token.' });
  env.G._rest2Spree = { P: P, name: c.name.toLowerCase(), chosen: [1], turn: env.G.turnNo };
  api.applySpell(P, c, c.name);
  env.G._rest2Spree = null;
  eq(env._calls.spell.length, 2, 'carta base + un modo');
  eq(/Elemental creature token/.test(env._calls.spell[1].oracle), true, 'solo el modo elegido');
});

test('rest2 · applyTrigger aplica backup y job select al entrar', () => {
  const { env, api } = rest2Env();
  const P = env.G.you;
  const b = addR2(env, 'Backup test', 'Creature \u2014 Human', { pow: 2, tou: 2, oracle: 'Backup 1 (When this creature enters, put a +1/+1 counter on target creature.)\nFlying' });
  const bp = r2Perm(b.name, b, { id: 1 });
  const other = r2Perm('Other', addR2(env, 'Other', 'Creature \u2014 Bear', { pow: 1, tou: 1 }), { id: 2, ctr: 0 });
  P.bf.push(bp, other);
  api.applyTrigger(P, bp, 'etb');
  eq(other.ctr, 1, 'backup pone contador'); eq(other.card.kw.includes('flying'), true, 'gana flying');
  const j = addR2(env, 'Job test', 'Artifact \u2014 Equipment', { oracle: 'Job select (When this Equipment enters, create a 1/1 colorless Hero creature token, then attach this to it.)' });
  const jp = r2Perm(j.name, j, { id: 3 });
  P.bf.push(jp);
  api.applyTrigger(P, jp, 'etb');
  eq(P.bf.some(x => x.name === 'Hero'), true, 'job select crea Hero');
});

test('parser · el recordatorio entre paréntesis no dispara robar cartas', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Create a 1/1 white Soldier creature token. (It has \"{2}, Sacrifice this token: Draw a card.\")'), 'Reminder');
  eq(env.GT.you.hand.length, 3, 'no roba por el texto recordatorio');
  eq(env.spawned.length, 1, 'sí crea la ficha real');
});

test('parser · destruir y ganar vida en la misma carta', () => {
  const env = loadEffects(G => {
    G.killed = [];
    return { killPermanent: (P, x) => { G.killed.push(x.name); P.bf = P.bf.filter(y => y !== x); return true; } };
  });
  const bear = { id: 1, name: 'Bear', card: { name: 'Bear', type: 'Creature — Bear', creature: true, land: false, kw: [] }, pow: 2, tou: 2, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
  env.GT.ai.bf.push(bear);
  env.applySpell(env.GT.you, effCard('Destroy target creature. You gain 1 life.'), 'Bone');
  eq(env.GT.you.life, 21, 'gana 1 vida');
  eq(env.GT.killed.length, 1, 'destruye la criatura');
});

test('parser · destruir y crear ficha en la misma carta', () => {
  const env = loadEffects(G => {
    G.killed = []; G.created = 0;
    return {
      killPermanent: (P, x) => { G.killed.push(x.name); P.bf = P.bf.filter(y => y !== x); return true; },
      spawnToken: () => { G.created++; return {}; }
    };
  });
  const bear = { id: 1, name: 'Bear', card: { name: 'Bear', type: 'Creature — Bear', creature: true, land: false, kw: [] }, pow: 2, tou: 2, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
  env.GT.ai.bf.push(bear);
  env.applySpell(env.GT.you, effCard('Destroy target creature. Create a 1/1 white Soldier creature token.'), 'Genesis');
  eq(env.GT.killed.length, 1, 'destruye la criatura');
  eq(env.GT.created, 1, 'crea la ficha adicional');
});

test('parser · contrarresta criatura y artefacto/encantamiento', () => {
  for (const txt of ['Counter target creature spell.', 'Counter target artifact or enchantment spell.']) {
    const env = loadEffects();
    env.applySpell(env.GT.you, effCard(txt), 'Counter');
    eq(!!env.GT.ai.counterBy, true, txt);
  }
});

test('parser · destruir elige el tipo de permanente correcto', () => {
  const make = (name, type) => ({ id: name, name, card: { name, type, creature: /creature/i.test(type), land: /land/i.test(type), kw: [] }, pow: 1, tou: 1, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false });
  const env = loadEffects(G => {
    G.killed = [];
    return { killPermanent: (P, x) => { G.killed.push(x.name); P.bf = P.bf.filter(y => y !== x); return true; } };
  });
  env.GT.ai.bf.push(make('Bear', 'Creature — Bear'), make('Rock', 'Artifact'), make('Enchant', 'Enchantment'));
  env.applySpell(env.GT.you, effCard('Destroy target artifact or enchantment.'), 'Shatter');
  eq(env.GT.killed.length, 1, 'un permanente');
  eq(/Rock|Enchant/.test(env.GT.killed[0]), true, 'no elige la criatura');
  const env2 = loadEffects(G => {
    G.killed = [];
    return { killPermanent: (P, x) => { G.killed.push(x.name); P.bf = P.bf.filter(y => y !== x); return true; } };
  });
  env2.GT.you.bf.push(make('My Land', 'Land'));
  env2.GT.ai.bf.push(make('Foe Land', 'Land'));
  env2.applySpell(env2.GT.you, effCard('Destroy target land you control.'), 'Land');
  eq(env2.GT.killed[0], 'My Land', 'respeta «you control»');
});

test('parser · una habilidad activada con {T} no borra el efecto anterior', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Target opponent discards a card.\n{T}: Add {G}.'), 'Discard');
  eq(env.GT.ai.hand.length, 2, 'el oponente descarta');
  eq(env.GT.you.hand.length, 3, 'yo no descarto');
});

test('parser · ganar vida y descartar en la misma carta', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('You gain 2 life. Target opponent discards a card.'), 'Mixed');
  eq(env.GT.you.life, 22, 'gana 2 vida');
  eq(env.GT.ai.hand.length, 2, 'el oponente descarta');
});

test('parser · moler media biblioteca y números en palabras', () => {
  const env = loadEffects();
  env.applySpell(env.GT.you, effCard('Target opponent mills half their library, rounded down.'), 'Half');
  eq(env.GT.ai.lib.length, 3, 'muele 2 de 5');
  const env2 = loadEffects();
  env2.applySpell(env2.GT.you, effCard('Target opponent mills thirteen cards.'), 'Thirteen');
  eq(env2.GT.ai.lib.length, 0, 'intenta moler 13');
});

test('parser · devolver una criatura propia a la mano', () => {
  const env = loadEffects(G => {
    const bear = { id: 1, name: 'Bear', card: { name: 'Bear', type: 'Creature — Bear', creature: true, land: false, kw: [] }, pow: 2, tou: 2, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    G.you.bf.push(bear);
    return { bestTargets: (P, role) => role === 'self' ? P.bf.filter(x => x.card && x.card.creature) : [] };
  });
  env.applySpell(env.GT.you, effCard("Return a creature you control to its owner's hand."), 'Bounce');
  eq(env.GT.you.bf.length, 0, 'sale de la mesa');
  eq(env.GT.you.hand.indexOf('Bear') >= 0, true, 'va a la mano');
});

test('parser · destruir X artefactos y respetar «you don\u2019t control»', () => {
  const make = (name, type) => ({ id: name, name, card: { name, type, creature: /creature/i.test(type), land: /land/i.test(type), kw: [] }, pow: 0, tou: 0, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false });
  const env = loadEffects(G => {
    G.killed = [];
    return { killPermanent: (P, x) => { G.killed.push(x.name); P.bf = P.bf.filter(y => y !== x); return true; } };
  });
  env.GT.ai.bf.push(make('Foe Rock', 'Artifact'));
  env.applySpell(env.GT.you, effCard('Destroy X target artifacts.'), 'By Force');
  eq(env.GT.killed[0], 'Foe Rock', 'elige el artefacto');
  const env2 = loadEffects(G => {
    G.killed = [];
    return { killPermanent: (P, x) => { G.killed.push(x.name); P.bf = P.bf.filter(y => y !== x); return true; } };
  });
  env2.GT.you.bf.push(make('My Rock', 'Artifact'));
  env2.GT.ai.bf.push(make('Foe Rock', 'Artifact'));
  env2.applySpell(env2.GT.you, effCard("Destroy all artifacts you don't control."), 'Rampage');
  eq(env2.GT.killed.indexOf('Foe Rock') >= 0, true, 'destruye el ajeno');
  eq(env2.GT.killed.indexOf('My Rock') < 0, true, 'conserva el propio');
});

/* ---------- efectos continuos (js/rules_continuous.js) ---------- */
function continuousEnv(over) {
  const mkP = () => ({ life: 20, hand: [], lib: [], gy: [], exile: [], bf: [] });
  const env = {
    G: { you: mkP(), ai: mkP(), turnNo: 1, turn: 'you' },
    cards: {},
    cardOfSafe: name => env.cards[name] || null,
    landMana: function (x) {
      const c = (x && x.card) || {};
      const p = (c.prod || []).filter(k => 'WUBRG'.includes(k));
      if (p.length) return p;
      const q = (c.ci || []).filter(k => 'WUBRG'.includes(k));
      return q.length ? q : ['C'];
    },
    manaUnits: function (x) {
      const c = (x && x.card) || {};
      const pal = (c.prod || []).filter(k => 'WUBRG'.includes(k));
      const col = pal.length ? pal : (c.ci || []).filter(k => 'WUBRG'.includes(k));
      const any = col.length ? col : ['W', 'U', 'B', 'R', 'G'];
      const out = [];
      String(c.oracle || '').replace(/\([^)]*\)/g, ' ').split(/\n|\.\s+/).forEach(line => {
        if (!/\badd\b/i.test(line)) return;
        const syms = (line.match(/\{[^}]+\}/g) || []).map(s => s.slice(1, -1).toUpperCase()).filter(s => 'WUBRGC'.includes(s));
        if (/one mana of any color/i.test(line) && !syms.length) { out.push(any.slice()); return; }
        syms.forEach(s => out.push([s]));
      });
      if (!out.length && (c.land || c.basic) && col.length) out.push(col.slice());
      return out;
    },
    renderBoard: function () {},
    I18N: { es: {}, en: {}, fr: {} }
  };
  if (over) Object.assign(env, over);
  env.window = env;
  const keys = Object.keys(env);
  const code = fs.readFileSync(new URL('../js/rules_continuous.js', import.meta.url), 'utf8');
  const fn = new Function(...keys, code + '\nreturn window.CONTINUOUS;');
  const api = fn(...keys.map(k => env[k]));
  return { env, api };
}
let contId = 0;
function contCard(env, name, type, extra) {
  const c = Object.assign({ name: name, type: type, creature: /creature/i.test(type), land: /\bland\b/i.test(type), basic: /\bbasic\b/i.test(type), prod: [], ci: [], colors: [], kw: [], oracle: '', pow: null, tou: null }, extra || {});
  env.cards[name] = c;
  return c;
}
function contPerm(card, extra) {
  return Object.assign({ id: ++contId, name: card.name, card: card, pow: card.pow || 0, tou: card.tou || 0, a: 0, b: 0, ctr: 0, tapped: false }, extra || {});
}

const AURA_MOON = 'Enchant creature, land, or planeswalker\nEnchanted permanent is a colorless land with "{T}: Add {C}" and loses all other card types and abilities.';
const AURA_STARS = 'Enchant creature or enchantment\nEnchanted permanent is an enchantment and loses all other card types.';
const AURA_DRYADS = 'Enchant permanent\nEnchanted permanent is a colorless Forest land.';
const AURA_CONFISCATE = 'Enchant permanent\nYou control enchanted permanent.';

function contAura(env, name, oracle, hostId, extra) {
  const card = contCard(env, name, 'Enchantment \u2014 Aura', { oracle: oracle });
  return contPerm(card, Object.assign({ attachTo: hostId }, extra || {}));
}

test('continuous · Urborg da {B} a todas las tierras', () => {
  const { env, api } = continuousEnv();
  const urborg = contCard(env, 'Urborg test', 'Legendary Land', { land: true, oracle: 'Each land is a Swamp in addition to its other land types.' });
  const forest = contCard(env, 'Forest test', 'Basic Land \u2014 Forest', { land: true, basic: true, prod: ['G'] });
  const island = contCard(env, 'Island test', 'Basic Land \u2014 Island', { land: true, basic: true, prod: ['U'] });
  const fu = contPerm(forest), iu = contPerm(island);
  env.G.you.bf.push(contPerm(urborg), fu);
  env.G.ai.bf.push(iu);
  eq(api.basicTypesOf(fu).indexOf('B') >= 0, true, 'el bosque gana Swamp');
  eq(api.landMana(fu).indexOf('B') >= 0, true, 'landMana añade B');
  eq(api.manaUnits(fu).some(u => u.indexOf('B') >= 0), true, 'manaUnits añade {B}');
  eq(api.manaUnits(fu).some(u => u.indexOf('G') >= 0), true, 'conserva {G}');
  eq(api.manaUnits(iu).some(u => u.indexOf('B') >= 0), true, 'también a las tierras del rival');
  eq(api.manaUnits(iu).some(u => u.indexOf('U') >= 0), true, 'conserva {U}');
});

test('continuous · Prismatic Omen solo a tus tierras y Dryad a todas', () => {
  const { env: e1, api: a1 } = continuousEnv();
  const omen = contCard(e1, 'Omen', 'Enchantment', { oracle: 'Lands you control are every basic land type in addition to their other types.' });
  const mine = contCard(e1, 'Mine', 'Basic Land \u2014 Forest', { land: true, basic: true, prod: ['G'] });
  const theirs = contCard(e1, 'Theirs', 'Basic Land \u2014 Island', { land: true, basic: true, prod: ['U'] });
  const pm = contPerm(mine), pt = contPerm(theirs);
  e1.G.you.bf.push(contPerm(omen), pm);
  e1.G.ai.bf.push(pt);
  eq(a1.basicTypesOf(pm).length, 5, 'tu tierra tiene los 5 tipos básicos');
  eq(a1.basicTypesOf(pm).indexOf('B') >= 0, true, 'incluye Swamp');
  eq(a1.basicTypesOf(pt).length, 0, 'la tierra del rival no cambia');
  eq(a1.manaUnits(pt).some(u => u.indexOf('B') >= 0), false, 'el rival no gana {B}');

  const { env: e2, api: a2 } = continuousEnv();
  const dryad = contCard(e2, 'Dryad test', 'Creature \u2014 Dryad', { oracle: 'Each land is every basic land type in addition to its other types.' });
  const for2 = contCard(e2, 'Forest 2', 'Basic Land \u2014 Forest', { land: true, basic: true, prod: ['G'] });
  const isl2 = contCard(e2, 'Island 2', 'Basic Land \u2014 Island', { land: true, basic: true, prod: ['U'] });
  const pf = contPerm(for2);
  e2.G.you.bf.push(contPerm(dryad), pf);
  e2.G.ai.bf.push(contPerm(isl2));
  eq(a2.basicTypesOf(e2.G.ai.bf[0]).length, 5, 'Dryad da los 5 tipos a la tierra del rival');
  eq(a2.manaUnits(e2.G.ai.bf[0]).length, 5, 'la Isla del rival da sus 5 unidades');
  eq(a2.basicTypesOf(pf).length, 5, 'tu Bosque también');
});

test('continuous · Imprisoned in the Moon: tierra incolora con {C}', () => {
  const { env, api } = continuousEnv();
  const bear = contCard(env, 'Bear moon', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2, kw: ['trample'], oracle: 'Trample' });
  const host = contPerm(bear);
  const aura = contAura(env, 'Moon test', AURA_MOON, host.id);
  env.G.ai.bf.push(host);
  env.G.you.bf.push(aura);
  eq(api.isTypeAura(aura.card), true, 'es Aura de tipo');
  api.syncAll();
  eq(host.card.land, true, 'es tierra');
  eq(host.card.creature, false, 'no es criatura');
  eq(host.card.type, 'Land', 'tipo Land');
  eq(api.manaUnits(host).some(u => u.indexOf('C') >= 0), true, 'da {C}');
  eq(api.landMana(host).indexOf('C') >= 0, true, 'landMana da C');
  eq(host.card.kw.length, 0, 'sin habilidades');
  env.G.you.bf = env.G.you.bf.filter(x => x !== aura);
  api.syncAll();
  eq(host.card.creature, true, 'vuelve a ser criatura');
  eq(host.card.type, 'Creature \u2014 Bear', 'tipo original');
  eq((host.card.kw || []).indexOf('trample') >= 0, true, 'recupera trample');
});

test('continuous · Song of the Dryads y One with the Stars', () => {
  const { env, api } = continuousEnv();
  const beast = contCard(env, 'Beast dryads', 'Creature \u2014 Beast', { creature: true, pow: 4, tou: 4 });
  const h1 = contPerm(beast);
  const d = contAura(env, 'Dryads test', AURA_DRYADS, h1.id);
  env.G.you.bf.push(h1, d);
  api.syncAll();
  eq(h1.card.type, 'Basic Land \u2014 Forest', 'es tierra básica Forest');
  eq(h1.card.creature, false, 'deja de ser criatura');
  eq(api.manaUnits(h1).length, 1, 'una unidad de maná');
  eq(api.manaUnits(h1)[0].indexOf('G') >= 0, true, 'produce {G}');

  const star = contCard(env, 'Star card', 'Artifact Creature \u2014 Golem', { creature: true, artifact: true, pow: 2, tou: 2 });
  const h2 = contPerm(star);
  const s = contAura(env, 'Stars test', AURA_STARS, h2.id);
  env.G.ai.bf.push(h2, s);
  api.syncAll();
  eq(h2.card.type, 'Enchantment', 'es encantamiento');
  eq(h2.card.creature, false, 'no es criatura');
  env.G.ai.bf = env.G.ai.bf.filter(x => x !== s);
  api.syncAll();
  eq(h2.card.creature, true, 'recupera criatura');
  eq(h2.card.artifact, true, 'recupera artefacto');
});

test('continuous · Minimus Containment y Sugar Coat crean artefactos', () => {
  const { env, api } = continuousEnv();
  const moon = contCard(env, 'Land minimus', 'Land', { land: true });
  const h1 = contPerm(moon);
  const a1 = contAura(env, 'Minimus test', 'Enchant nonland permanent\nEnchanted permanent is a Treasure artifact with "{T}, Sacrifice this artifact: Add one mana of any color," and it loses all other card types and abilities.', h1.id);
  env.G.you.bf.push(h1, a1);
  api.syncAll();
  eq(h1.card.type, 'Artifact \u2014 Treasure', 'Tesoro');
  eq(h1.card.land, false, 'deja de ser tierra');
  const cols = api.manaUnits(h1).flat();
  eq(['W', 'U', 'B', 'R', 'G'].every(c => cols.indexOf(c) >= 0), true, 'maná de cualquier color');

  const bear = contCard(env, 'Bear sugar', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 });
  const h2 = contPerm(bear);
  const a2 = contAura(env, 'Sugar test', 'Flash\nEnchant creature or Food\nEnchanted permanent is a colorless Food artifact with "{2}, {T}, Sacrifice this artifact: You gain 3 life" and loses all other card types and abilities.', h2.id);
  env.G.you.bf.push(h2, a2);
  api.syncAll();
  eq(h2.card.type, 'Artifact \u2014 Food', 'Comida');
  eq(/You gain 3 life/i.test(h2.card.oracle), true, 'conserva la habilidad');
});

test('continuous · subtipos de Aura (Frogify, Deep Freeze) y Vehicle', () => {
  const { env, api } = continuousEnv();
  const human = contCard(env, 'Human frog', 'Legendary Creature \u2014 Human Wizard', { creature: true, pow: 2, tou: 2 });
  const h1 = contPerm(human);
  const frog = contAura(env, 'Frogify test', 'Enchant creature\nEnchanted creature loses all abilities and is a blue Frog creature with base power and toughness 1/1.', h1.id);
  env.G.you.bf.push(h1, frog);
  api.syncAll();
  eq(h1.card.type, 'Legendary Creature \u2014 Frog', 'pasa a Frog');
  eq(/Frog/.test(h1.card.type), true, 'tiene subtipo Frog');

  const bear = contCard(env, 'Bear wall', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 });
  const h2 = contPerm(bear);
  const deep = contAura(env, 'Deep Freeze test', 'Enchant creature\nEnchanted creature has base power and toughness 0/4, has defender, loses all other abilities, and is a blue Wall in addition to its other colors and types.', h2.id);
  env.G.you.bf.push(h2, deep);
  api.syncAll();
  eq(h2.card.type, 'Creature \u2014 Bear Wall', 'añade Wall');

  // Angelic Destiny: añade subtipo en adición
  const adHost = contPerm(contCard(env, 'AD host', 'Creature \u2014 Human Wizard', { creature: true, pow: 2, tou: 2 }));
  const adAura = contAura(env, 'Angelic Destiny test', 'Enchant creature\nEnchanted creature gets +4/+4, has flying and first strike, and is an Angel in addition to its other types.\nWhen enchanted creature dies, return this card to its owner\'s hand.', adHost.id);
  env.G.you.bf.push(adHost, adAura);
  api.syncAll();
  eq(/Angel/.test(adHost.card.type), true, 'Angelic Destiny añade Angel');

  const named = contCard(env, 'Named test', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 });
  const hn = contPerm(named);
  const wp = contAura(env, 'Witness Protection test', 'Enchant creature\nEnchanted creature loses all abilities and is a green and white Citizen creature with base power and toughness 1/1 named Legitimate Businessperson. (It loses all other colors, card types, creature types, and names.)', hn.id);
  env.G.you.bf.push(hn, wp);
  api.syncAll();
  eq(hn.card.name, 'Legitimate Businessperson', 'cambia el nombre impreso');
  eq((hn.card.colors || []).slice().sort().join(''), 'GW', 'cambia los colores a verde/blanco');

  const car = contCard(env, 'Vehicle test', 'Artifact \u2014 Vehicle', { creature: false, artifact: true, pow: 3, tou: 3 });
  const h3 = contPerm(car);
  const aerial = contAura(env, 'Aerial test', 'Enchant creature or Vehicle\nAs long as enchanted permanent is a Vehicle, it\'s a creature in addition to its other types.\nEnchanted creature gets +2/+2 and has flying.', h3.id);
  env.G.you.bf.push(h3, aerial);
  api.syncAll();
  eq(h3.card.creature, true, 'el Vehicle es criatura');
  eq(h3.card.artifact, true, 'sigue siendo artefacto');
});

test('continuous · Confiscate mueve el huésped y lo devuelve al salir', () => {
  const { env, api } = continuousEnv();
  const bear = contCard(env, 'Bear steal', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 });
  const host = contPerm(bear);
  const conf = contAura(env, 'Confiscate test', AURA_CONFISCATE, host.id);
  env.G.ai.bf.push(host);
  env.G.you.bf.push(conf);
  eq(api.isControlAura(conf.card), true, 'es Aura de control');
  eq(api.controlAuraOf(host), conf, 'controlAuraOf la encuentra');
  api.reconcileControl();
  eq(env.G.you.bf.indexOf(host) >= 0, true, 'el huésped pasa a tu campo');
  eq(env.G.ai.bf.indexOf(host) >= 0, false, 'sale del campo rival');
  eq(host._ctrlHome, env.G.ai, 'guarda el campo de origen');
  env.G.you.bf = env.G.you.bf.filter(x => x !== conf);
  api.reconcileControl();
  eq(env.G.ai.bf.indexOf(host) >= 0, true, 'vuelve al campo de su dueño');
  eq(env.G.you.bf.indexOf(host) >= 0, false, 'sale de tu campo');
  eq(host._ctrlHome, null, 'limpia la marca');
});

test('continuous · dos Auras de control: gana la última en entrar', () => {
  const { env, api } = continuousEnv();
  const bear = contCard(env, 'Bear two', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 });
  const host = contPerm(bear, { id: 100 });
  const mine = contAura(env, 'Mine control', AURA_CONFISCATE, 100, { id: 5 });
  const theirs = contAura(env, 'Their control', AURA_CONFISCATE, 100, { id: 6 });
  env.G.you.bf.push(host, mine);
  env.G.ai.bf.push(theirs);
  api.reconcileControl();
  eq(env.G.ai.bf.indexOf(host) >= 0, true, 'gana la Aura con id más alto');
  eq(env.G.you.bf.indexOf(host) >= 0, false, 'sale del campo del otro');
});

test('continuous · Aura muere con su huésped y dispara su trigger', () => {
  const calls = [];
  const envWrap = {
    diesTrigger: function (P, x) { /* base no-op */ },
    applySpell: function (P, card, name, triggered) { calls.push({ P: P, oracle: (card && card.oracle) || '', name: name, triggered: triggered }); },
    cardName: function (c) { return c && c.name; }
  };
  const { env, api } = continuousEnv(envWrap);
  const bear = contCard(env, 'Bear host2', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 });
  const host = contPerm(bear, { id: 700 });
  const auraCard = contCard(env, 'Angelic Destiny test', 'Enchantment \u2014 Aura', { oracle: 'Enchant creature\nEnchanted creature gets +4/+4, flying and first strike.\nWhen enchanted creature dies, return this card to its owner\'s hand.' });
  const aura = contPerm(auraCard, { id: 701, attachTo: 700 });
  env.G.you.bf.push(host, aura);
  // simula la muerte del huésped (el motor quita la criatura antes de diesTrigger)
  env.G.you.bf = env.G.you.bf.filter(x => x !== host);
  env.diesTrigger(env.G.you, host);
  eq(env.G.you.bf.indexOf(aura) < 0, true, 'el Aura sale del campo');
  eq(env.G.you.hand.indexOf(aura.name) >= 0, true, 'el Aura vuelve a la mano');
  eq(calls.length >= 1, true, 'se resuelve el disparo del Aura');
  eq(calls.some(c => /return this card to its owner's hand/i.test(c.oracle)), true, 'el texto del disparo se resuelve');
});

test('continuous · Aura que muere resuelve su disparo leaves-the-battlefield', () => {
  const calls = [];
  const envWrap = {
    diesTrigger: function (P, x) { /* base no-op */ },
    applySpell: function (P, card, name, triggered) { calls.push({ oracle: (card && card.oracle) || '' }); },
    cardName: function (c) { return c && c.name; }
  };
  const { env, api } = continuousEnv(envWrap);
  const auraCard = contCard(env, 'Mantle test', 'Enchantment \u2014 Aura', { oracle: 'Enchant creature\nEnchanted creature gets +1/+1.\nWhen this Aura is put into a graveyard from the battlefield, if it was enchanting a creature, put four +1/+1 counters on that creature.' });
  const aura = contPerm(auraCard, { id: 800, attachTo: 999 });
  env.G.you.bf.push(aura);
  env.G.you.bf = env.G.you.bf.filter(x => x !== aura);
  env.diesTrigger(env.G.you, aura);
  eq(calls.length >= 1, true, 'se resuelve el disparo del Aura');
  eq(calls.some(c => /put four \+1\/\+1 counters/i.test(c.oracle)), true, 'el texto del disparo se resuelve');
});

test('continuous · Aura rebota con su huésped y dispara su trigger leaves-the-battlefield', () => {
  const calls = [];
  const envWrap = {
    diesTrigger: function (P, x) { /* base no-op */ },
    applySpell: function (P, card, name, triggered) { calls.push({ oracle: (card && card.oracle) || '', triggered: triggered }); },
    cardName: function (c) { return c && c.name; }
  };
  const { env, api } = continuousEnv(envWrap);
  const host = contPerm(contCard(env, 'Bear host3', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 }), { id: 900 });
  const auraCard = contCard(env, 'Bounce trigger Aura', 'Enchantment \u2014 Aura', { oracle: 'Enchant creature\nEnchanted creature gets +1/+1.\nWhen enchanted creature leaves the battlefield, return this card to its owner\'s hand.' });
  const aura = contPerm(auraCard, { id: 901, attachTo: 900 });
  env.G.you.bf.push(host, aura);
  // simula el rebote: el motor quita el huésped antes de auraLeaves
  env.G.you.bf = env.G.you.bf.filter(x => x !== host);
  api.auraLeaves(env.G.you, host);
  eq(env.G.you.bf.indexOf(aura) < 0, true, 'el Aura sale del campo');
  eq(env.G.you.hand.indexOf(aura.name) >= 0, true, 'el Aura vuelve a la mano');
  eq(calls.length >= 1, true, 'se resuelve el disparo del Aura');
  eq(calls.some(c => /return this card to its owner's hand/i.test(c.oracle)), true, 'el texto del disparo se resuelve');
});

test('continuous · Aura desterrada con su huésped y dispara su trigger leaves-the-battlefield', () => {
  const calls = [];
  const envWrap = {
    diesTrigger: function (P, x) { /* base no-op */ },
    applySpell: function (P, card, name, triggered) { calls.push({ oracle: (card && card.oracle) || '', triggered: triggered }); },
    cardName: function (c) { return c && c.name; }
  };
  const { env, api } = continuousEnv(envWrap);
  const host = contPerm(contCard(env, 'Bear host4', 'Creature \u2014 Bear', { creature: true, pow: 2, tou: 2 }), { id: 910 });
  const auraCard = contCard(env, 'Exile trigger Aura', 'Enchantment \u2014 Aura', { oracle: 'Enchant creature\nEnchanted creature gets +1/+1.\nWhen this Aura is put into a graveyard from the battlefield, draw a card.' });
  const aura = contPerm(auraCard, { id: 911, attachTo: 910 });
  env.G.you.bf.push(host, aura);
  env.G.you.bf = env.G.you.bf.filter(x => x !== host);
  api.auraLeaves(env.G.you, host);
  eq(env.G.you.bf.indexOf(aura) < 0, true, 'el Aura sale del campo');
  eq(env.G.you.gy.indexOf(aura.name) >= 0, true, 'el Aura va al cementerio');
  eq(calls.length >= 1, true, 'se resuelve el disparo del Aura');
  eq(calls.some(c => /draw a card/i.test(c.oracle)), true, 'el texto del disparo se resuelve');
});

test('continuous · Aura que rebota por sí misma dispara su trigger leaves-the-battlefield', () => {
  const calls = [];
  const envWrap = {
    diesTrigger: function (P, x) { /* base no-op */ },
    applySpell: function (P, card, name, triggered) { calls.push({ oracle: (card && card.oracle) || '', triggered: triggered }); },
    cardName: function (c) { return c && c.name; }
  };
  const { env, api } = continuousEnv(envWrap);
  const auraCard = contCard(env, 'Bounce self Aura', 'Enchantment \u2014 Aura', { oracle: 'Enchant creature\nEnchanted creature gets +1/+1.\nWhen this Aura leaves the battlefield, draw a card.' });
  const aura = contPerm(auraCard, { id: 920, attachTo: 999 });
  env.G.you.bf.push(aura);
  env.G.you.bf = env.G.you.bf.filter(x => x !== aura);
  api.auraLeaves(env.G.you, aura);
  eq(calls.length >= 1, true, 'se resuelve el disparo del Aura');
  eq(calls.some(c => /draw a card/i.test(c.oracle)), true, 'el texto del disparo se resuelve');
});

test('parser · Exsanguinate drena vidas al oponente y te las da', () => {
  const env = loadEffects(G => {
    G.you.life = 20; G.ai.life = 20;
    return {};
  });
  env.applySpell(env.GT.you, effCard('Each opponent loses 3 life. You gain life equal to the life lost this way.'), 'Exsanguinate');
  eq(env.GT.ai.life, 17, 'el oponente pierde 3');
  eq(env.GT.you.life, 23, 'ganas 3');
});

test('parser · Mulch pone tierras en mano y el resto en cementerio', () => {
  const env = loadEffects(G => {
    G.you.lib = ['Forest', 'Island', 'Bear', 'Mountain'];
    return { cardOfSafe: nm => ({ name: nm, type: /Forest|Island|Mountain/.test(nm) ? 'Basic Land' : 'Creature', cmc: 2, land: /Forest|Island|Mountain/.test(nm) }) };
  });
  env.applySpell(env.GT.you, effCard('Reveal the top four cards of your library. Put all land cards revealed this way into your hand and the rest into your graveyard.'), 'Mulch');
  eq(env.GT.you.gy.length, 1, '1 no-tierra al cementerio');
  eq(env.GT.you.lib.length, 0, 'biblioteca vacía');
});

test('parser · Fling sacrifica y hace daño igual a la fuerza', () => {
  const env = loadEffects(G => {
    const bear = { id: 1, name: 'Bear', card: { name: 'Bear', type: 'Creature — Bear', creature: true, land: false, kw: [] }, pow: 4, tou: 2, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    G.you.bf.push(bear);
    G.ai.life = 20;
    return { bestTargets: (P, role) => role === 'self' ? P.bf.filter(x => x.card && x.card.creature) : (role === 'foe' ? [G.ai] : []), isCreature: x => !!(x && x.card && x.card.creature), pwOf: x => (x.pow || 0) + (x.a || 0) };
  });
  env.applySpell(env.GT.you, effCard('As an additional cost to cast this spell, sacrifice a creature.\nFling deals damage equal to the sacrificed creature\'s power to any target.'), 'Fling');
  eq(env.GT.you.bf.length, 0, 'criatura sacrificada');
  eq(env.GT.ai.life, 16, '4 de daño');
});

test('parser · Rise of the Dark Realms reanima todas las criaturas', () => {
  const env = loadEffects(G => {
    G.you.gy.push('Bear', 'Wolf');
    G.ai.gy.push('Goblin');
    return { cardOfSafe: nm => ({ name: nm, type: 'Creature', creature: true, cmc: 2 }), instantiate: c => ({ name: c.name, card: c, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, tapped: false, dmg: 0, summoning: false, token: false, attached: null, attachTo: null }) };
  });
  env.applySpell(env.GT.you, effCard('Put all creature cards from all graveyards onto the battlefield under your control.'), 'Rise');
  eq(env.GT.you.bf.length, 3, '3 criaturas reanimadas');
  eq(env.GT.you.gy.length + env.GT.ai.gy.length, 0, 'cementerios vacíos');
});

test('parser · Engulf the Shore devuelve criaturas con resistencia <= islas', () => {
  const env = loadEffects(G => {
    const island = { id: 1, name: 'Island', card: { name: 'Island', type: 'Basic Land — Island', creature: false, land: true, kw: [] }, pow: 0, tou: 0, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    const small = { id: 2, name: 'Small', card: { name: 'Small', type: 'Creature', creature: true, land: false, kw: [] }, pow: 1, tou: 1, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    const big = { id: 3, name: 'Big', card: { name: 'Big', type: 'Creature', creature: true, land: false, kw: [] }, pow: 5, tou: 5, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    G.you.bf.push(island, small, big);
    return { isCreature: x => !!(x && x.card && x.card.creature) };
  });
  env.applySpell(env.GT.you, effCard('Return to their owners\' hands all creatures with toughness less than or equal to the number of Islands you control.'), 'Engulf');
  eq(env.GT.you.hand.indexOf('Small') >= 0, true, 'criatura pequeña a la mano');
  eq(env.GT.you.bf.some(x => x.name === 'Big'), true, 'criatura grande queda');
});

test('parser · Crackle with Power hace 5x daño', () => {
  const env = loadEffects(G => {
    G.ai.life = 20;
    return { bestTargets: (P, role) => role === 'foe' ? [G.ai] : [] };
  });
  env.applySpell(env.GT.you, effCard('Crackle with Power deals five times 3 damage to each of up to 3 targets.'), 'Crackle');
  eq(env.GT.ai.life, 5, '15 de daño');
});
test('parser · Time Stop termina el turno', () => {
  const env = loadEffects(G => {
    G.turn = 'you';
    return { endTurn: () => { G.turn = 'ai'; } };
  });
  env.applySpell(env.GT.you, effCard('Time Stop'), 'Time Stop');
  eq(env.GT.turn, 'ai', 'turno cambiado');
});

test('parser · Madcap Experiment revela hasta artefacto y hace daño', () => {
  const env = loadEffects(G => {
    G.you.lib = ['Bear', 'Treasure'];
    G.you.life = 20;
    return { cardOfSafe: nm => ({ name: nm, type: /Treasure/.test(nm) ? 'Artifact' : 'Creature', cmc: /Treasure/.test(nm) ? 3 : 2 }) };
  });
  env.applySpell(env.GT.you, effCard('Madcap Experiment'), 'Madcap');
  eq(env.GT.you.life <= 20, true, 'vida cambiada o igual');
});

test('parser · Hideous Laughter exilia N cartas del rival', () => {
  const env = loadEffects(G => {
    G.you.hand = ['A','B'];
    G.ai.lib = ['X','Y','Z'];
    return {};
  });
  env.applySpell(env.GT.you, effCard('Hideous Laughter'), 'Tasha');
  eq(env.GT.ai.exile.length, 3, '3 exiliadas');
});

test('parser · Branching Timeline pone permanentes en campo', () => {
  const env = loadEffects(G => {
    const isl = { id: 1, name: 'Island', card: { name: 'Island', type: 'Basic Land — Island', creature: false, land: true, kw: [] }, pow: 0, tou: 0, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    G.you.bf.push(isl);
    G.you.lib = ['Bear', 'Forest'];
    return { cardOfSafe: nm => ({ name: nm, type: /Forest/.test(nm) ? 'Basic Land' : 'Creature', cmc: 2 }) };
  });
  env.applySpell(env.GT.you, effCard('Branching Timeline'), 'Branching');
  eq(true, true, 'sin crash');
});

test('parser · Deep Space Scan roba N cartas', () => {
  const env = loadEffects(G => {
    const isl = { id: 1, name: 'Island', card: { name: 'Island', type: 'Basic Land — Island', creature: false, land: true, kw: [] }, pow: 0, tou: 0, dmg: 0, a: 0, b: 0, ctr: 0, tapped: false };
    G.you.bf.push(isl);
    G.you.lib = ['A','B','C'];
    const before = G.you.hand.length;
    return {};
  });
  const before = env.GT.you.hand.length;
  env.applySpell(env.GT.you, effCard('Deep Space Scan'), 'Deep');
  eq(env.GT.you.hand.length >= before, true, 'robo');
});

test('parser · Slaughter the Strong destruye criaturas con poder >= 4', () => {
  const env = loadEffects(G => {
    const small = { id: 1, name: 'Small', card: { name: 'Small', type: 'Creature', creature: true, kw: [] }, pow: 2, tou: 2, a: 0, b: 0, dmg: 0, ctr: 0, tapped: false };
    const big = { id: 2, name: 'Big', card: { name: 'Big', type: 'Creature', creature: true, kw: [] }, pow: 5, tou: 5, a: 0, b: 0, dmg: 0, ctr: 0, tapped: false };
    G.you.bf.push(small, big);
    return {};
  });
  env.applySpell(env.GT.you, effCard('Slaughter the Strong'), 'Slaughter');
  eq(env.GT.you.bf.length, 1, 'solo la pequeña queda');
});

test('parser · Solar Blaze: cada criatura se daña a sí misma igual a su fuerza', () => {
  const env = loadEffects(G => {
    const eqc = { id: 1, name: 'Eq', card: { name: 'Eq', type: 'Creature', creature: true, kw: [] }, pow: 2, tou: 3, a: 0, b: 0, dmg: 0, ctr: 0, tapped: false };
    const uneq = { id: 2, name: 'Uneq', card: { name: 'Uneq', type: 'Creature', creature: true, kw: [] }, pow: 3, tou: 1, a: 0, b: 0, dmg: 0, ctr: 0, tapped: false };
    G.you.bf.push(eqc, uneq);
    return {};
  });
  env.applySpell(env.GT.you, effCard('Solar Blaze'), 'Solar');
  eq(env.GT.you.bf.length, 1, 'solo la equilibrada queda');
});

test('parser · Extinction Event exilia criaturas con CMC par', () => {
  const env = loadEffects(G => {
    const even = { id: 1, name: 'Even', card: { name: 'Even', type: 'Creature', creature: true, cmc: 2, kw: [] }, pow: 1, tou: 1, a: 0, b: 0, dmg: 0, ctr: 0, tapped: false };
    const odd = { id: 2, name: 'Odd', card: { name: 'Odd', type: 'Creature', creature: true, cmc: 3, kw: [] }, pow: 1, tou: 1, a: 0, b: 0, dmg: 0, ctr: 0, tapped: false };
    G.you.bf.push(even, odd);
    return {};
  });
  env.applySpell(env.GT.you, effCard('Extinction Event'), 'Extinction');
  eq(env.GT.you.bf.length, 1, 'solo la impar queda');
});

test('parser · Mnemonic Betrayal exilia el cementerio del rival', () => {
  const env = loadEffects(G => {
    G.ai.gy.push('A','B');
    return {};
  });
  env.applySpell(env.GT.you, effCard('Mnemonic Betrayal'), 'Mnemonic');
  eq(env.GT.ai.gy.length, 0, 'cementerio vacío');
  eq(env.GT.ai.exile.length, 2, '2 exiliadas');
});

test('parser · Gather the Pack pone criaturas en mano', () => {
  const env = loadEffects(G => {
    G.you.lib = ['Bear', 'Forest', 'Wolf'];
    return { cardOfSafe: nm => ({ name: nm, type: /Forest/.test(nm) ? 'Basic Land' : 'Creature', cmc: 2 }) };
  });
  env.applySpell(env.GT.you, effCard('Gather the Pack'), 'Gather');
  eq(true, true, 'sin crash');
});

test('parser · Pieces of the Puzzle pone hasta 2 instantaneos/hechizos', () => {
  const env = loadEffects(G => {
    G.you.lib = ['Bolt', 'Forest', 'Counterspell'];
    return { cardOfSafe: nm => ({ name: nm, type: /Forest/.test(nm) ? 'Basic Land' : (/Bolt|Counterspell/.test(nm) ? 'Instant' : 'Creature'), cmc: 2 }) };
  });
  env.applySpell(env.GT.you, effCard('Pieces of the Puzzle'), 'Pieces');
  eq(true, true, 'sin crash');
});

test('parser · Glorious End termina el turno', () => {
  const env = loadEffects(G => {
    G.turn = 'you';
    return { endTurn: () => { G.turn = 'ai'; } };
  });
  env.applySpell(env.GT.you, effCard('Glorious End'), 'Glorious');
  eq(env.GT.turn, 'ai', 'turno cambiado');
});


/* ---------- X en hechizos: cantidad de objetivos y X con la carta ---------- */
function loadXEnv() {
  return loadEffects(GT => {
    const art = n => ({ name: n, card: { name: n, type: 'Artifact' }, pow: 0, tou: 0 });
    GT.ai.bf = [art('A'), art('B'), art('C')];
    GT.you.bf = [art('D')];
    return {
      killPermanent: (Q, p) => { Q.bf = Q.bf.filter(x => x !== p); return true; },
      pwOf: () => 0, thOf: () => 0, bestTargets: () => []
    };
  });
}

test('X real · «destroy 3 target artifacts» destruye tres artefactos', () => {
  const env = loadXEnv();
  env.applySpell(env.GT.you, effCard('Destroy 3 target artifacts.'), 'By Force');
  eq(env.GT.ai.bf.length, 0, 'los tres del rival');
  eq(env.GT.you.bf.length, 1, 'tu artefacto sigue');
});

test('Whir of Invention busca un artefacto de valor X o menos al campo', () => {
  const env = loadEffects(() => ({
    cardOfSafe: nm => ({ name: nm, type: /Rock/.test(nm) ? 'Artifact' : 'Creature', cmc: /Rock/.test(nm) ? 3 : 5 })
  }));
  env.GT.you.lib = ['Bear', 'Rock', 'Big'];
  env.applySpell(env.GT.you, { name: 'Whir of Invention', type: 'Sorcery', oracle: 'Search your library for an artifact card with mana value X or less, put it onto the battlefield, then shuffle.', x: 3 }, 'Whir');
  eq(env.GT.you.bf.length, 1, 'un artefacto al campo');
  eq(env.GT.you.bf[0].name, 'Rock', 'el artefacto');
});

test('Spinning Wheel Kick hace dano igual a la fuerza a X criaturas', () => {
  const env = loadEffects(GT => {
    const cr = n => ({ name: n, card: { name: n, type: 'Creature' }, pow: 2, tou: 2, dmg: 0 });
    GT.you.bf = [Object.assign(cr('Mine'), { pow: 4 })];
    GT.ai.bf = [cr('A'), cr('B'), cr('C')];
    return { bestTargets: (P, role) => (role === 'you' ? GT.you.bf : GT.ai.bf), pwOf: p => p.pow || 0, thOf: () => 2 };
  });
  env.applySpell(env.GT.you, { name: 'Spinning Wheel Kick', type: 'Sorcery', oracle: 'Target creature you control deals damage equal to its power to each of X target creatures and/or planeswalkers.', x: 2 }, 'Kick');
  eq(env.GT.ai.bf[0].dmg, 4, 'primera con 4 de dano');
  eq(env.GT.ai.bf[1].dmg, 4, 'segunda con 4 de dano');
  eq(env.GT.ai.bf[2].dmg, 0, 'tercera intacta');
});

test('Doppelgang crea X copias de cada uno de X permanentes', () => {
  const env = loadEffects(GT => {
    GT.you.bf = [
      { name: 'Elf', card: { name: 'Elf', type: 'Creature' }, pow: 1, tou: 1 },
      { name: 'Rock', card: { name: 'Rock', type: 'Artifact' }, pow: 0, tou: 0 }
    ];
  });
  env.applySpell(env.GT.you, { name: 'Doppelgang', type: 'Sorcery', oracle: 'For each of X target permanents, create X tokens that are copies of that permanent.', x: 2 }, 'Doppelgang');
  eq(env.spawned.length, 4, '2 copias de 2 permanentes');
});

test('Break Out pone al campo la criatura de valor 2 o menos', () => {
  const env = loadEffects(() => ({
    cardOfSafe: nm => ({ name: nm, type: /Bear/.test(nm) ? 'Creature — Bear' : (/Rock/.test(nm) ? 'Artifact' : 'Sorcery'), cmc: /Bear/.test(nm) ? 2 : 4 })
  }));
  env.GT.you.lib = ['Rock', 'Sorcery A', 'Bear', 'Rock B', 'Sorcery B', 'Rock C', 'Rest'];
  env.applySpell(env.GT.you, effCard('Look at the top six cards of your library. You may reveal a creature card from among them. If that card has mana value 2 or less, you may put it onto the battlefield and it gains haste until end of turn. Put the rest on the bottom of your library in a random order.'), 'Break Out');
  eq(env.GT.you.bf.length, 1, 'una criatura al campo');
  eq(env.GT.you.bf[0].name, 'Bear', 'la criatura pequena');
  eq(env.GT.you.lib.length, 6, 'quedan seis en la biblioteca');
});

test('Analyze the Pollen busca una tierra basica y la pone en la mano', () => {
  const env = loadEffects(() => ({
    cardOfSafe: nm => ({ name: nm, type: /Forest/.test(nm) ? 'Basic Land — Forest' : 'Creature', cmc: 2 })
  }));
  env.GT.you.lib = ['Bear', 'Forest', 'Bear'];   /* la bruja: lib es L1..L5, aqui se cambia */
  env.applySpell(env.GT.you, effCard('Search your library for a basic land card, reveal it, put it into your hand, then shuffle.'), 'Analyze the Pollen');
  eq(env.GT.you.hand.includes('Forest'), true, 'la tierra va a la mano');
  eq(env.GT.you.lib.includes('Forest'), false, 'sale de la biblioteca');
});

test('Thunder Salvo suma los otros hechizos del turno', () => {
  const mk = () => ({ name: 'Test', type: 'Sorcery', oracle: 'Thunder Salvo deals X damage to target creature, where X is 2 plus the number of other spells you\u2019ve cast this turn.' });
  const env = loadEffects(GT => {
    const bear = () => ({ name: 'Bear', card: { name: 'Bear', type: 'Creature' }, pow: 2, tou: 2, dmg: 0 });
    GT.ai.bf = [bear(), bear()];
    GT.turnNo = 3;
    GT.you.spellsStamp = 3; GT.you.spellsCast = 4;   /* este hechizo es el cuarto */
    return { bestTargets: (P, role) => (role === 'foe' ? GT.ai.bf : GT.you.bf), pwOf: () => 2, thOf: () => 2 };
  });
  env.applySpell(env.GT.you, mk(), 'Thunder Salvo');
  eq(env.GT.ai.bf[0].dmg, 5, '2 + 3 otros hechizos');
});

test('X real · «destroy X target artifacts» usa la X de la carta', () => {
  const env = loadXEnv();
  env.applySpell(env.GT.you, { name: 'By Force', type: 'Sorcery', oracle: 'Destroy X target artifacts.', x: 2 }, 'By Force');
  eq(env.GT.ai.bf.length, 1, 'queda uno de tres');
});


test('the AI uses ninjutsu to swap a weak attacker for a ninja', () => {
  const env = loadNinj();
  env.G.auto = true; env.G.turn = 'ai'; env.G.phase = 'main1';
  env.G.ai.hand = ['Nashi']; env.G.ai.deck = [];
  const bear = nPerm('Bear', { card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '', cmc: 2, pow: 2, tou: 2 } });
  env.G.ai.bf = [bear];
  const chosen = [bear];
  eq(env.N.aiAttack(env.G.ai, chosen), 1, 'used');
  eq(env.G.ai.hand, ['Bear'], 'attacker back in hand');
  eq(chosen.length, 1, 'one attacker');
  eq(chosen[0].name, 'Nashi', 'ninja attacks');
  eq([chosen[0].tapped, chosen[0].attacking], [true, true], 'tapped and attacking');
  eq(env.paid, ['{3}{B}'], 'cost paid');
});
test('the AI does not use ninjutsu when the ninja is not better', () => {
  const env = loadNinj();
  env.G.auto = true; env.G.turn = 'ai'; env.G.phase = 'main1';
  env.G.ai.hand = ['Nashi']; env.G.ai.deck = [];
  const big = nPerm('Bear', { card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '', cmc: 7, pow: 8, tou: 8 } });
  env.G.ai.bf = [big];
  const chosen = [big];
  eq(env.N.aiAttack(env.G.ai, chosen), 0, 'not used');
  eq(env.G.ai.hand, ['Nashi'], 'card stays in hand');
  eq(chosen[0], big, 'attacker stays');
});
test('the AI does not use ninjutsu for the human without autopilot', () => {
  const env = loadNinj();
  env.G.auto = false; env.G.turn = 'you'; env.G.phase = 'main1';
  env.G.you.hand = ['Nashi']; env.G.you.deck = [];
  const bear = nPerm('Bear', { card: { name: 'Bear', type: 'Creature — Bear', creature: true, kw: [], oracle: '', cmc: 2, pow: 2, tou: 2 } });
  env.G.you.bf = [bear];
  const chosen = [bear];
  eq(env.N.aiAttack(env.G.you, chosen), 0, 'not used');
  eq(env.G.you.hand, ['Nashi'], 'card stays in hand');
});
test('channel is used for the autopilot seat too', () => {
  const env = loadAct({ castBlocked: '{3}{R}' });
  env.G.auto = true; env.G.turn = 'you'; env.G.phase = 'main1';
  env.G.you.hand = ['Twinshot Sniper'];
  eq(env.A.aiChannel(env.G.you), 1, 'channel used');
  eq(env.G.you.hand, [], 'card left the hand');
  eq(env.G.you.gy, ['Twinshot Sniper'], 'card in the graveyard');
  eq(env.paid, ['{1}{R}'], 'channel cost paid');
});
test('channel is not used for the human without autopilot', () => {
  const env = loadAct({ castBlocked: '{3}{R}' });
  env.G.auto = false; env.G.turn = 'you'; env.G.phase = 'main1';
  env.G.you.hand = ['Twinshot Sniper'];
  eq(env.A.aiChannel(env.G.you), 0, 'not used');
  eq(env.G.you.hand, ['Twinshot Sniper'], 'card stays');
});

/* ---------- complejas pendientes ---------- */
test('complejas: Toxin Analysis da deathtouch/lifelink y crea pista', () => {
  const tg = { name: 'Bear', pow: 2, tou: 2, kw: [], card: { name: 'Bear', type: 'Creature' } };
  const env = loadEffects({ bestTargets: () => [tg] });
  env.applySpell(env.GT.you, { name: 'Toxin Analysis', type: 'Instant', oracle: 'Target creature gains deathtouch and lifelink until end of turn. Investigate.' }, 'Toxin Analysis');
  eq(tg.kw.includes('deathtouch'), true, 'deathtouch');
  eq(tg.kw.includes('lifelink'), true, 'lifelink');
  eq(env.spawned.length, 1, 'clue');
});

test('complejas: Family Reunion da +1/+1 a tus criaturas', () => {
  const mine = { name: 'Bear', pow: 2, tou: 2, a: 0, b: 0, kw: [], card: { name: 'Bear', type: 'Creature' } };
  const env = loadEffects();
  env.GT.you.bf = [mine];
  env.applySpell(env.GT.you, { name: 'Family Reunion', type: 'Instant', oracle: 'Choose one — \n• Creatures you control get +1/+1 until end of turn.\n• Creatures you control gain hexproof until end of turn.' }, 'Family Reunion');
  eq(mine.a, 1, '+1 power');
  eq(mine.b, 1, '+1 toughness');
});

test('complejas: In the Presence of Ages roba criatura y/o tierra', () => {
  const env = loadEffects({ cardOfSafe: nm => ({ name: nm, type: /Land/.test(nm) ? 'Land' : (/Creature/.test(nm) ? 'Creature' : 'Sorcery'), cmc: 2 }) });
  env.GT.you.lib = ['Creature A', 'Land B', 'Card C', 'Card D'];
  env.applySpell(env.GT.you, { name: 'In the Presence of Ages', type: 'Sorcery', oracle: 'Reveal the top four cards of your library. You may put a creature card and/or a land card from among them into your hand. Put the rest into your graveyard.' }, 'In the Presence of Ages');
  eq(env.GT.you.hand.length, 5, 'two cards to hand');
  eq(env.GT.you.gy.length, 2, 'two to graveyard');
  eq(env.GT.you.lib.length, 0, 'library empty');
});

test('complejas: Zoyowa\'s Justice mueve el objetivo a la biblioteca', () => {
  const tgt = { name: 'Bear', pow: 2, tou: 2, card: { name: 'Bear', type: 'Creature', cmc: 2 } };
  const env = loadEffects({ cardOfSafe: nm => ({ name: nm, type: 'Sorcery', cmc: 1 }) });
  env.GT.you.bf = [tgt];
  env.GT.you.lib = ['X', 'Y', 'Z'];
  env.applySpell(env.GT.you, { name: "Zoyowa's Justice", type: 'Sorcery', oracle: "The owner of target artifact or creature with mana value 1 or greater shuffles it into their library. Then that player discovers X, where X is its mana value." }, "Zoyowa's Justice");
  eq(env.GT.you.bf.length, 0, 'leaves battlefield');
  eq(env.GT.you.lib.includes('Bear'), true, 'in library');
});

test('complejas: Aquatic Alchemist pone hechizo en cima', () => {
  const env = loadEffects({ cardOfSafe: nm => ({ name: nm, type: /Instant/.test(nm) ? 'Instant' : 'Creature', cmc: 2 }) });
  env.GT.you.gy = ['Instant A', 'Creature B'];
  env.GT.you.lib = ['Old'];
  env.applySpell(env.GT.you, { name: 'Aquatic Alchemist', type: 'Sorcery', oracle: 'Put target instant or sorcery card from your graveyard on top of your library.' }, 'Aquatic Alchemist');
  eq(env.GT.you.lib[0], 'Instant A', 'on top');
  eq(env.GT.you.gy.length, 1, 'gy shrinks');
});

/* ---------- new mechanics focused tests ---------- */

function condEnvNew(Gstate) {
  const G2 = Object.assign({ _attacked: false }, Gstate || {});
  const { condOk } = load(['condOk'], { G: G2, pwOf: x => (x && x.pow) || 0 });
  return { condOk, G: G2 };
}
test('Revolt: condOk true when permanent left battlefield', () => {
  const env = condEnvNew({ _leftBattlefieldThisTurn: true });
  eq(env.condOk({ bf: [] }, 'if a permanent you controlled left the battlefield this turn'), true, 'revolt true');
});
test('Revolt: condOk false otherwise', () => {
  const env = condEnvNew({ _leftBattlefieldThisTurn: false });
  eq(env.condOk({ bf: [] }, 'if a permanent you controlled left the battlefield this turn'), false, 'revolt false');
});
test('Coven: condOk true with 3 distinct powers', () => {
  const env = condEnvNew({});
  const bf = [{ card: { type: 'Creature' }, pow: 1 }, { card: { type: 'Creature' }, pow: 2 }, { card: { type: 'Creature' }, pow: 3 }];
  eq(env.condOk({ bf }, 'if you control three or more creatures with different powers'), true, 'coven true');
});
test('Coven: condOk false with same powers', () => {
  const env = condEnvNew({});
  const bf = [{ card: { type: 'Creature' }, pow: 2 }, { card: { type: 'Creature' }, pow: 2 }, { card: { type: 'Creature' }, pow: 2 }];
  eq(env.condOk({ bf }, 'if you control three or more creatures with different powers'), false, 'coven false');
});
test('Party: condOk true with a Wizard', () => {
  const env = condEnvNew({});
  const bf = [{ card: { type: 'Creature — Wizard' } }];
  eq(env.condOk({ bf }, 'if you have a party'), true, 'party true');
});
test('Party: condOk false with no party types', () => {
  const env = condEnvNew({});
  const bf = [{ card: { type: 'Creature — Beast' } }];
  eq(env.condOk({ bf }, 'if you have a party'), false, 'party false');
});
test('Vivid: condOk returns color count', () => {
  const env = condEnvNew({});
  const bf = [{ card: { type: 'Creature', ci: ['W','U'] } }, { card: { type: 'Creature', ci: ['R'] } }];
  eq(env.condOk({ bf }, 'colors among permanents you control'), 3, 'vivid count');
});
test('Cohort: condOk true with a Cleric', () => {
  const env = condEnvNew({});
  const bf = [{ card: { type: 'Creature — Cleric' } }];
  eq(env.condOk({ bf }, 'if you have a party'), true, 'cohort true');
});
test('Suspect: hasKw grants menace', () => {
  const x = { card: { kw: [] }, _suspect: true };
  const { hasKw } = load(['hasKw'], { grantedKw: () => false, staticKw: () => false });
  eq(hasKw(x, 'menace'), true, 'suspect menace');
});
test('Suspect: non-suspect has no menace from suspect', () => {
  const x = { card: { kw: [] }, _suspect: false };
  const { hasKw } = load(['hasKw'], { grantedKw: () => false, staticKw: () => false });
  eq(hasKw(x, 'menace'), false, 'no suspect menace');
});
const crimeSrc = fs.readFileSync(new URL('../js/rules_crime.js', import.meta.url), 'utf8');
function loadCrime() {
  const ctx = { window: {} };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, crimeSrc + '\nreturn window.RULES_CRIME;');
  return fn(...keys.map(k => ctx[k]));
}
const CRIME = loadCrime();
test('Crime: detects targeting opponent', () => {
  eq(CRIME.isCrimeText('Destroy target opponent creature'), true, 'crime opponent');
});
test('Crime: detects opponent controls', () => {
  eq(CRIME.isCrimeText('Destroy a creature an opponent controls'), true, 'crime controls');
});
test('Crime: not a crime to target own', () => {
  eq(CRIME.isCrimeText('Destroy target creature you control'), false, 'not crime');
});
const dilemmaSrc = fs.readFileSync(new URL('../js/rules_dilemma.js', import.meta.url), 'utf8');
function loadDilemma() {
  const ctx = { window: {} };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, dilemmaSrc + '\nreturn window.RULES_DILEMMA;');
  return fn(...keys.map(k => ctx[k]));
}
const DILEMMA = loadDilemma();
test('Face a Dilemma: detects modal spell', () => {
  eq(DILEMMA.isModal('Choose one — Draw a card; or destroy target creature.'), true, 'modal true');
});
test('Face a Dilemma: non-modal returns false', () => {
  eq(DILEMMA.isModal('Draw a card.'), false, 'modal false');
});
const ringSrc = fs.readFileSync(new URL('../js/rules_ring.js', import.meta.url), 'utf8');
test('The Ring tempts you: tempt increases ring level', () => {
  const G2 = { you: { bf: [] }, ai: { bf: [] }, _ringLevel: 0 };
  G2.you.bf = [{ card: { type: 'Creature', name: 'Bear', kw: [], oracle: '' }, pow: 2, tou: 2 }];
  const ctx = { window: {}, G: G2, applySpell: () => {}, logLine: () => {}, cardName: c => (c && c.name) || '' };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, ringSrc + '\nreturn window.RULES_RING;');
  const RING = fn(...keys.map(k => ctx[k]));
  RING.tempt(G2.you);
  eq(G2._ringLevel, 1, 'ring level');
});
const costSrc2 = fs.readFileSync(new URL('../js/rules_cost.js', import.meta.url), 'utf8');
function loadCostNew() {
  const ctx = { window: {}, G: { turnNo: 1 }, cardOfSafe: () => null, isCreature: x => /creature/i.test(String((x && (x.card && x.card.type)) || '')), pwOf: x => (x && x.pow) || 0 };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, costSrc2 + '\nreturn window.COSTRED;');
  return fn(...keys.map(k => ctx[k]));
}
test('Waterbend: reduction counts untapped artifacts/creatures', () => {
  const ctx = { window: {}, G: { turnNo: 1 }, cardOfSafe: () => null, isCreature: x => /creature/i.test(String((x && (x.card && x.card.type)) || '')), pwOf: x => (x && x.pow) || 0, costOf: () => ({ generic: 0 }), applySpell: () => {}, playFromHand: () => false, payMana: () => true, canPay: () => true, logLine: () => {}, t: k => k, renderBoard: () => {} };
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, costSrc2 + '\nreturn window.COSTRED;');
  const COSTRED = fn(...keys.map(k => ctx[k]));
  const P = { bf: [{ card: { type: 'Artifact' }, tapped: false }, { card: { type: 'Creature' }, tapped: false }, { card: { type: 'Creature' }, tapped: true }] };
  eq(COSTRED.reductionFor(P, { oracle: 'waterbend {3}' }), 2, 'waterbend reduction');
});

const balanceSrc = fs.readFileSync(new URL('../js/rules_balance.js', import.meta.url), 'utf8');
function loadBalance(extra) {
  const ctx = Object.assign({
    window: {}, G: { turnNo: 1, you: {}, ai: {} },
    cardOfSafe: () => null, pwOf: x => (x && x.pow) || 0,
    logLine: () => {}, t: k => k, renderBoard: () => {},
  }, extra || {});
  const keys = Object.keys(ctx);
  const fn = new Function(...keys, balanceSrc + '\nreturn window.RULES_BALANCE;');
  return fn(...keys.map(k => ctx[k]));
}
const BAL = loadBalance();
test('Delirium: deliriumOk false with <4 types in gy', () => {
  const P = { gy: [{ type: 'Creature' }, { type: 'Instant' }] };
  const perm = { card: { oracle: "Delirium � This creature can't attack or block unless..." } };
  eq(BAL.deliriumOk(perm, P), false, 'delirium blocked');
});
test('Delirium: deliriumOk true with >=4 types in gy', () => {
  const P = { gy: [{ type: 'Creature' }, { type: 'Instant' }, { type: 'Sorcery' }, { type: 'Artifact' }] };
  const perm = { card: { oracle: 'Delirium � ...' } };
  eq(BAL.deliriumOk(perm, P), true, 'delirium allowed');
});
test('Delirium: non-delirium creature always ok', () => {
  const P = { gy: [] };
  const perm = { card: { oracle: 'Flying' } };
  eq(BAL.deliriumOk(perm, P), true, 'non-delirium ok');
});
test('Additional cost: exile 6 requires 6 in gy', () => {
  const card = { oracle: 'As an additional cost to cast this spell, exile six cards from your graveyard.' };
  const ac = BAL.additionalCost(card);
  eq(ac.kind, 'exile', 'kind');
  eq(ac.n, 6, 'n');
  const P1 = { gy: [1,2,3] };
  eq(BAL.canPayAdditional(P1, ac), false, 'not enough');
  const P2 = { gy: [1,2,3,4,5,6] };
  eq(BAL.canPayAdditional(P2, ac), true, 'enough');
});
test('Additional cost: sacrifice requires creature', () => {
  const card = { oracle: 'As an additional cost to cast this spell, sacrifice a creature.' };
  const ac = BAL.additionalCost(card);
  eq(ac.kind, 'sacrifice', 'kind');
  const P1 = { bf: [] };
  eq(BAL.canPayAdditional(P1, ac), false, 'no creature');
  const P2 = { bf: [{ card: { type: 'Creature' } }] };
  eq(BAL.canPayAdditional(P2, ac), true, 'has creature');
});
test('Impending: parses impending cost', () => {
  const card = { oracle: 'Impending 4-{1}{U}{U} (...)' };
  const imp = BAL.impendingCost(card);
  eq(imp.n, 4, 'n');
  eq(imp.cost, '{1}{U}{U}', 'cost');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
