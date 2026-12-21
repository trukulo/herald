// Tarea en bucle: reglas de los sets de 2015 a hoy segun Forge (Card-Forge/forge)
// que faltan en Herald.
//
// Referencia de Forge: tools/forge_keywords.json (copia de
// forge-game/src/main/java/forge/game/keyword/Keyword.java).
// Sets: premier desde 2015 con cartas en effectcraft/cache (data/herald_sets.js).
// Prioridad: primero los 12 sets de War of the Worlds (data/war/worlds.json),
// despues el resto.
//
// Uso:
//   node tools/forge_gap.mjs              tabla por mecanica (HUECO primero)
//   node tools/forge_gap.mjs --cards      cartas afectadas por cada hueco
//   node tools/forge_gap.mjs --write      actualiza TAREA-FORGE.md
//   node tools/forge_gap.mjs --update     refresca la copia de Keyword.java
//   node tools/forge_gap.mjs --watch      repite la medida cuando cambia el codigo
//
// Salida: codigo 0 cuando no hay huecos; codigo 1 mientras quede alguno.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const hasFlag = f => args.includes(f);
const CACHE = path.join(root, 'effectcraft', 'cache');
const KW_FILE = path.join(root, 'tools', 'forge_keywords.json');
const KW_URL = 'https://raw.githubusercontent.com/Card-Forge/forge/master/forge-game/src/main/java/forge/game/keyword/Keyword.java';

/* ------------------------------------------------------------------ */
/* 1 · Snapshot de Forge (Keyword.java)                                */
/* ------------------------------------------------------------------ */

async function updateSnapshot() {
  const res = await fetch(KW_URL, { headers: { 'User-Agent': 'HeraldGap/1.0' } });
  if (!res.ok) throw new Error('Keyword.java HTTP ' + res.status);
  const java = await res.text();
  const keywords = [...java.matchAll(/^\s+([A-Z][A-Z_0-9]*)\(\"([^\"]*)\"/gm)]
    .map(m => ({ id: m[1], name: m[2] }))
    .filter(k => k.id !== 'UNDEFINED' && k.name);
  const snap = { source: 'Card-Forge/forge', url: KW_URL, fetched: new Date().toISOString().slice(0, 10), count: keywords.length, keywords };
  fs.writeFileSync(KW_FILE, JSON.stringify(snap, null, 1) + '\n');
  console.log('Forge Keyword.java: ' + keywords.length + ' palabras clave guardadas en tools/forge_keywords.json (' + snap.fetched + ')');
  return snap;
}

/* ------------------------------------------------------------------ */
/* 2 · Sets y cartas                                                   */
/* ------------------------------------------------------------------ */

function today() { return new Date().toISOString().slice(0, 10); }

function loadSets() {
  const src = fs.readFileSync(path.join(root, 'data', 'herald_sets.js'), 'utf8');
  const arr = JSON.parse(src.slice(src.indexOf('['), src.indexOf(']') + 1));
  return arr.filter(s => s.premier && s.released >= '2015' && s.released <= today());
}

function loadWorlds() {
  const w = JSON.parse(fs.readFileSync(path.join(root, 'data', 'war', 'worlds.json'), 'utf8'));
  const map = new Map();
  for (const x of w.worlds || []) map.set(String(x.code || '').toLowerCase(), { player: x.player || '', set: x.set || '' });
  return map;
}

function loadCards(sets, worlds) {
  const cards = [];
  const missing = [];
  for (const st of sets) {
    const code = String(st.code || '').toLowerCase();
    const file = path.join(CACHE, code + '.json');
    if (!fs.existsSync(file)) { missing.push(st.code); continue; }
    const isWow = worlds.has(code);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const c of data) {
      const text = c.oracle_text || (c.card_faces || []).map(f => f.oracle_text || '').join('\n') || '';
      const kws = Array.isArray(c.keywords) ? c.keywords : [];
      if (!text && !kws.length) continue;
      const ownNames = [c.name, ...(c.card_faces || []).map(f => f.name)].filter(Boolean);
      let scanText = text;
      for (const nm of ownNames) scanText = scanText.split(nm).join(' ');
      cards.push({ name: c.name, set: code, setCode: String(st.code || ''), wow: isWow, text, scanText, kws });
    }
  }
  return { cards, missing };
}

/* ------------------------------------------------------------------ */
/* 3 · Sondas: codigo del motor que trata cada mecanica                */
/* ------------------------------------------------------------------ */

// Palabras clave de Forge (id de Keyword.java -> sonda en Herald).
// null = no hay codigo que la trate: es un HUECO.
const KW_PROBES = {
  FLYING: /hasKw\([^)]*'flying'/,
  TRAMPLE: /hasKw\([^)]*'trample'/,
  HASTE: /hasKw\([^)]*'haste'/,
  VIGILANCE: /'vigilance'/,
  LIFELINK: /'lifelink'/,
  DEATHTOUCH: /'deathtouch'/,
  MENACE: /'menace'/,
  REACH: /'reach'/,
  FLASH: /flashOffers/,
  ENCHANT: /function attachAura/,
  EQUIP: /equipInfo/,
  FIRST_STRIKE: /'first strike'/,
  DOUBLE_STRIKE: /'double strike'/,
  INDESTRUCTIBLE: /'indestructible'/,
  HEXPROOF: /'hexproof'/,
  WARD: /'ward'/,
  DEFENDER: /'defender'/,
  PROTECTION: /protection from/i,
  PROWESS: /prowessPump/,
  FLASHBACK: /flashbackInfo/,
  CYCLING: /cycleCard/,
  TYPECYCLING: /cycleCard/,
  CREW: /doCrew/,
  KICKER: /kickCost/,
  CONVOKE: /withConvoke/,
  AFFINITY: /affinity for/i,
  TOXIC: /\\btoxic \(\\d\+\)/,
  MUTATE: /mutateCostOf/,
  DAYBOUND: /daybound/i,
  NIGHTBOUND: /nightbound/i,
  DISTURB: /mode: 'disturb'/,
  BARGAIN: /rs2\.bargain/,
  GIFT: /giftInfo/,
  ESCAPE: /rm\.escapeCast/,
  UNEARTH: /unearthCost/,
  PROTOTYPE: /doProto/,
  RECONFIGURE: /doReconfig/,
  RIOT: /resolveRiot/,
  DASH: /rnd\.dash/,
  EXPLOIT: /rnd\.exploit/,
  RENOWN: /renown \(\\d\+\)/,
  NINJUTSU: /doNinjutsu/,
  MENTOR: /rm\.mentor/,
  FABRICATE: /fabricate \(\\d\+\)/,
  CASUALTY: /casualty/i,
  REBOUND: /rm\.reboundCast/,
  ENLIST: /enlist/i,
  AFFLICT: /afflict \(\\d\+\)/,
  AFTERLIFE: /afterlife \(\\d\+\)/,
  FOR_MIRRODIN: /mirrodin/i,
  JUMP_START: /mode: 'jump'/,
  SPECTACLE: /spectacleOK/,
  COMPLEATED: /compleated/i,
  INGEST: /rm\.ingest/,
  TRAINING: /rm\.training/,
  STORM: /rm\.stormCopy/,
  HIDEAWAY: /hideaway/i,
  EVOKE: /em = o\.match\(\/evoke/,
  IMPENDING: /impendingInfo/,
  OFFSPRING: /offspringInfo/,
  PLOT: /plotInfo/,
  DISGUISE: /flipInfo/,
  CLOAK: /cloakTop/,
  MEGAMORPH: /flipInfo/,
  MORPH: /flipInfo/,
  SADDLE: /saddleInfo|doSaddle/,
  START_YOUR_ENGINES: /startYourEngines|hasStartEngines/,
  DECAYED: /hasDecayed|sacrificeDecayed/,
  FORETELL: /foretellInfo|doForetell/,
  WITHER: /hasKw\(x,\s*'wither'\)/,
  BATTLE_CRY: /rm\.battlecry/,
  CASCADE: /doCascade/,
  FEAR: /ev === 'fear'/,
  PERSIST: /rm\.persist/,
  EXALTED: /rm\.exalted/,
  INTIMIDATE: /ev === 'intimidate'/,
  OVERLOAD: /overloadCostStr/,
  SUSPEND: /suspendCard/,
  UNDYING: /rm\.undying/,
  MADNESS: /madnessInfo/,
  MELEE: /melee/i,
  READ_AHEAD: /read ahead/i,
  // Huecos (sin sonda):
  BACKUP: /backupInfo|applyBackup/, SPREE: /spreeInfo|applySpree/, CRAFT: /craftInfo|doCraft/, BLITZ: /blitzInfo|blitzCast/, MAYHEM: /mayhemInfo|mayhemCast/,
  ASCEND: /ascendInfo|cityBlessing/, AFTERMATH: /aftermathInfo|aftermathCast/, HAUNT: null, DEVOUR: /devourInfo|devourApply/, UNLEASH: null,
  CONSPIRE: /conspireInfo/, ECHO: /echoInfo|echoUpkeep/, EXTORT: /extortInfo|triggerExtort/, FADING: /fadingInfo|fadingUpkeep/, FRENZY: null,
  MIRACLE: /miracleInfo|miracleCast/, MYRIAD: null, OFFERING: null, PROVOKE: null, RAMPAGE: null,
  SPLIT_SECOND: /hasSplitSecond|splitSecondLock/, SQUAD: null, SUNBURST: /sunburstInfo|sunburstCount/, UNDAUNTED: /undauntedInfo|undauntedDiscount/,
  SNEAK: /sneakInfo|sneakCast/, SURGE: /surgeInfo|surgeOK/, WARP: /warpInfo|warpCast/, STATION: /stationInfo|doStation/, FIREBENDING: /firebendingInfo|firebendAttack/,
  MOBILIZE: /mobilizeInfo|mobilizeAttack/, HARMONIZE: /harmonizeInfo|harmonizeCast/, TEAMWORK: /teamworkInfo|teamworkCast/, TIERED: /tieredInfo|tieredCast/, PARADIGM: /paradigmInfo|paradigmResolve/,
  INCREMENT: /incrementInfo|triggerIncrement/, JOB_SELECT: /jobSelectInfo|applyJobSelect/, BEAM_ME_UP: /beamMeUpInfo|beamMeUpCast/, WEB_SLINGING: /webSlingingInfo|webSlingingCast/,
  STORIED: /storiedOn|checkStoried/, SKULK: /hasSkulk|skulkBlockOk/, DELVE: /delveInfo|delveDiscount/, ESCALATE: /escalateInfo|escalateCostObj/, AWAKEN: /awakenInfo|doAwaken/,
  IMPROVISE: /withImprovise|improviseDiscount/, COMPANION: /companionInfo|companionPay/, ETERNALIZE: /eternalizeInfo|doEternalize/, EMBALM: /embalmInfo|doEmbalm/,
  EMERGE: /emergeInfo|emergeCostFor/, CHANGELING: /hasChangeling|syncPerm/, DEVOID: /hasDevoid|applyDevoid/
};

// Deteccion en el texto de la carta (solo para palabras que no salen tal cual
// en la lista `keywords` de Scryfall).
const KW_TEXT = {
  TYPECYCLING: /\b(?:type|land|plains|island|swamp|mountain|forest)cycling\b/i,
  FOR_MIRRODIN: /for mirrodin!/i,
};

// Frases y mecanicas con nombre propio (lista historica de rules_gap + extras).
const EXTRAS = [
  ['spree', 'spree', /spree\s*\(choose one or more/i, /spreeInfo|applySpree/],
  ['bargained', 'if it was bargained', /if it was bargained/i, /rs2\.bargain/],
  ['impending', 'impending', /\bimpending\s+\d/i, /rs4\.impending/],
  ['survival', 'survival —', /^survival\s*—/im, /survivalEffect/],
  ['compleated', 'compleated', /\bcompleated\b/i, /compleated/i],
  ['hideaway', 'hideaway', /\bhideaway\b/i, /hideaway/i],
  ['enlist', 'enlist', /\benlist\b/i, /enlist/i],
  ['casualty', 'casualty', /\bcasualty\s+\d/i, /casualty/i],
  ['for mirrodin', 'for mirrodin!', /for mirrodin!/i, /mirrodin/i],
  ['channel', 'channel —', /^channel\s*—/im, /rs\.channel|channel\b/],
  ['unearth', 'unearth', /\bunearth\b/i, /unearth/i],
  ['prototype', 'prototype', /\bprototype\b/i, /prototype/i],
  ['reconfigure', 'reconfigure', /\breconfigure\b/i, /reconfigure/i],
  ['read ahead', 'read ahead', /read ahead/i, /read ahead/i],
  ['decayed', 'decayed', /\bdecayed\b/i, /hasDecayed|sacrificeDecayed/],
  ['endure', 'endure', /\bendure\s+\d/i, null],
  ['cipher', 'cipher', /\bcipher\b/i, null],
  ['seek', 'seek', /\bseek\b/i, null],
  ['ring tempts', 'the ring tempts you', /the ring tempts you/i, null],
  ['rad', 'rad counter', /\brad counter/i, null],
  ['page ctr', 'page counter', /\bpage counter/i, /nctr|window\.ctrn/],
  ['wish ctr', 'wish counter', /\bwish counter/i, /nctr|window\.ctrn/],
  ['fellowship ctr', 'fellowship counter', /\bfellowship counter/i, /nctr|window\.ctrn/],
  ['divinity ctr', 'divinity counter', /\bdivinity counter/i, /nctr|window\.ctrn/],
  ['revival ctr', 'revival counter', /\brevival counter/i, /nctr|window\.ctrn/],
  ['task ctr', 'task counter', /\btask counter/i, /nctr|window\.ctrn/],
  ['backup', 'backup', /\bbackup\s+\d/i, /backupInfo|applyBackup/],
  ['exploit', 'exploit', /\bexploit\b/i, /exploit/i],
  ['offspring', 'offspring', /\boffspring\b/i, /offspring/i],
  ['plot', 'plot', /^plot\s/i, /plotInfo/],
  ['saddle', 'saddle', /\bsaddle\s+\d/i, null],
  ['disguise', 'disguise', /\bdisguise\s*\{/i, /flipInfo/],
  ['cloak', 'cloak', /\bcloak\b/i, /cloakTop/],
  ['manifest dread', 'manifest dread', /manifest dread/i, /cloakTop/],
  ['venture', 'venture into', /venture into/i, /venture/i],
  ['initiative', 'take the initiative', /take the initiative/i, /initiative/i],
  ['eerie', 'eerie', /\beerie\b/i, /eerie/i],
  ['delirium', 'delirium', /\bdelirium\b/i, /window\.delirium/],
  ['threshold', 'threshold', /\bthreshold\b/i, /threshold/i],
  ['undergrowth', 'undergrowth', /\bundergrowth\b/i, /undergrowth/i],
  ['domain', 'domain', /\bdomain\b/i, /domain/i],
  ['devotion', 'devotion to', /devotion to/i, /devotion/i],
  ['monstrosity', 'monstrosity', /\bmonstrosity\b/i, /monstrosity/i],
  ['bestow', 'bestow', /\bbestow\b/i, /bestow/i],
  ['unless pays', 'counter unless pays', /counter target [^.]*unless [^.]*pays/i, /taxpaid|unless .*pays/i],
  ['copy spell', 'copy that spell', /copy (this|that) spell/i, /copyStatic|copyOnce|copyNext/i],
  ['blink', 'exile then return', /exile target creature you control,? then return/i, /blink/],
  ['cant block', "can't block", /can't block/i, /can't block/i],
  ['lose abilities', 'loses all abilities', /loses all abilities/i, /loses all abilities/i],
  ['draw discard', 'draw then discard', /draw .*then discard/i, /then discard/i],
  ['minus ctr', '-1/-1 counter', /-1\/-1 counter/i, /mctr/i],
  ['kw ctr', 'keyword counter', /(flying|first strike|deathtouch|lifelink|vigilance|trample|reach|haste) counter/i, /mctr|keyword counter/i],
  ['poison', 'poison counter', /poison counter/i, /poison/i],
  ['reveal hand', 'reveal their hand', /reveal (their|your) hand/i, /revealHandEffect|thoughtStalkerEffect/],
  ['gain control', 'gain control of', /gain control of/i, /gain control/i],
  ['at random', 'at random', /at random/i, /rdm\.random/i],
  ['where X', 'where X is', /where x is/i, /where x is/i],
  ['x spell', 'spell with X', /^\{x\}|\{x\}[^}]*—/im, /_x\b|\bx =|\bxvalue/i],
  ['monarch', 'the monarch', /the monarch/i, /monarch/i],
  ['city blessing', 'city’s blessing', /city.s blessing/i, /city/i],
  ['energy', 'energy counter', /\benergy counter/i, /energy/i],
  ['treasure', 'treasure token', /treasure token/i, /treasure/i],
  ['clue', 'clue token', /clue token/i, /clue/i],
  ['food', 'food token', /food token/i, /food/i],
  ['blood', 'blood token', /blood token/i, /blood/i],
  ['powerstone', 'powerstone token', /powerstone token/i, /powerstone/i],
  ['role', 'role token', /role token|an aura role/i, /role/i],
  ['room', 'room', /\broom\b.*unlock|unlock a room/i, /unlock/i],
  ['fight', 'fights', /\bfights?\b/i, /\bfight/i],
  ['adapt', 'adapt', /\badapt\s+\d/i, /adapt/i],
  ['riot', 'riot', /\briot\b/i, /riot/i],
  ['spectacle', 'spectacle', /\bspectacle\b/i, /spectacleOK/],
  ['escape top', 'exile the top card', /exile the top card/i, /exile the top/i],
  // Mecanicas con nombre propio de sets recientes (no salen en Keyword.java).
  ['behold', 'behold', /\bbehold\b/i, /beholdInfo/],
  ['forage', 'forage', /\bforage\b/i, /forageInfo/],
  ['valiant', 'valiant', /\bvaliant\b/i, /valiantInfo/],
  ['adamant', 'adamant', /\badamant\b/i, /adamantInfo/],
  ['modified', 'modified', /\bmodified\b/i, /isModified/],
  ['magecraft', 'magecraft', /\bmagecraft\b/i, /magecraft/],
  ['learn', 'learn', /\blearn\b/i, /RULES_NEO_STX/],
  ['blight', 'blight', /\bblights?\b/i, /window\.BLIGHT/],
  ['alliance', 'alliance', /\balliance\s*[—–-]/i, /allianceBase/],
  ['raid', 'raid', /\braid\s*[—–-]/i, /\^raid\\b/],
  ['landfall', 'landfall', /\blandfall\b/i, /eerie\|constellation\|landfall/],
  ['surveil', 'surveil', /\bsurveil\b/i, /autoKeep/],
  ['explore', 'explore', /\bexplore\b/i, /doExplore/],
  ['connive', 'connive', /\bconnive\b/i, /doConnive/],
  ['celebration', 'celebration', /\bcelebration\s*[—–-]/i, /celebrationOn|celebrationCount/],
  ['parley', 'parley', /\bparley\b/i, null],
  ['enrage', 'enrage', /\benrage\b/i, /enrageInfo|triggerEnrage/],
  ['freerunning', 'freerunning', /\bfreerunning\b/i, null],
  ['battle defense', 'battle defense', /defense counter/i, /battleEnter/],
  ['oil counter', 'oil counter', /\boil counter/i, /oilBonus/],
  ['shield counter', 'shield counter', /\bshield counter/i, /shieldBreak/],
  ['case file', 'case file', /\bSolved\s*—/i, /caseInfo/],
  ['max speed', 'max speed', /\bmax speed\b/i, /maxSpeedInfo|hasMaxSpeed/],
];

/* ------------------------------------------------------------------ */
/* 4 · Motor de Herald                                                 */
/* ------------------------------------------------------------------ */

function loadEngine() {
  /* Solo cuenta el codigo que la pagina carga de verdad: index.html y los
     scripts con <script src> del HTML. Un archivo suelto en js/ no cuenta. */
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const files = ['index.html'];
  for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+\.js)(?:\?[^"]*)?"/gi)) {
    const rel = String(m[1]).replace(/^\.\//, '');
    if (/^https?:/i.test(rel)) continue;
    if (!fs.existsSync(path.join(root, rel))) continue;
    if (files.includes(rel)) continue;
    files.push(rel);
  }
  let text = '';
  for (const f of files) text += '\n/* ' + f + ' */\n' + fs.readFileSync(path.join(root, f), 'utf8');
  return text;
}

const normKw = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function buildMechanics(snap) {
  const mechs = [];
  const kwNames = new Set();
  for (const k of snap.keywords) {
    kwNames.add(normKw(k.name));
    const probe = Object.prototype.hasOwnProperty.call(KW_PROBES, k.id) ? KW_PROBES[k.id] : null;
    const textRe = KW_TEXT[k.id] || new RegExp('\\b' + k.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    const kwDisplay = k.name;
    const id = k.id;
    mechs.push({
      id: id.toLowerCase(), label: k.name, kind: 'forja', probe,
      test(card) {
        if (card.kws.some(x => {
          const n = normKw(x);
          if (id === 'TYPECYCLING') return n.endsWith('cycling') && n !== 'cycling';
          return n === normKw(kwDisplay);
        })) return true;
        return textRe.test(card.scanText);
      }
    });
  }
  for (const [id, label, cardRe, probe] of EXTRAS) {
    if (kwNames.has(normKw(label))) continue;
    mechs.push({ id, label, kind: 'frase', probe, test(card) { return cardRe.test(card.text); } });
  }
  return mechs;
}

/* ------------------------------------------------------------------ */
/* 5 · Medida                                                          */
/* ------------------------------------------------------------------ */

function measure(snap, sets, worlds, cards) {
  const mechs = buildMechanics(snap);
  const engine = loadEngine();
  const probeOk = p => {
    if (!p) return false;
    try {
      const flags = p.flags.includes('i') ? p.flags : p.flags + 'i';
      return new RegExp(p.source, flags).test(engine);
    } catch (e) { return false; }
  };
  const rows = [];
  for (const m of mechs) {
    const hit = cards.filter(c => m.test(c));
    if (!hit.length) continue;
    const wowCards = hit.filter(c => c.wow);
    const restCards = hit.filter(c => !c.wow);
    const uniq = list => new Set(list.map(c => c.set + '|' + c.name));
    const wowSets = [...new Set(wowCards.map(c => c.setCode))].sort();
    const restSets = [...new Set(restCards.map(c => c.setCode))].sort();
    rows.push({
      id: m.id, label: m.label, kind: m.kind,
      wowN: uniq(wowCards).size, restN: uniq(restCards).size,
      wowSets, restSets, wowCards, restCards,
      ok: probeOk(m.probe), probe: m.probe ? String(m.probe) : ''
    });
  }
  return rows;
}

function summarize(rows, only) {
  const list = rows.filter(r => only === 'wow' ? r.wowN > 0 : only === 'rest' ? r.restN > 0 : true);
  const gaps = list.filter(r => !r.ok);
  const gapCards = new Set();
  for (const g of gaps) {
    for (const c of (only === 'rest' ? g.restCards : g.wowCards)) gapCards.add(c.set + '|' + c.name);
  }
  return { total: list.length, ok: list.length - gaps.length, gaps: gaps.length, gapCards: gapCards.size, gapRows: gaps };
}

const sortRows = (a, b) => Number(a.ok) - Number(b.ok) || (b.wowN - a.wowN) || (b.restN - a.restN) || a.label.localeCompare(b.label);

function fmtSets(list, max = 8) {
  const s = list.slice(0, max).join(' ');
  return list.length > max ? s + ' +' + (list.length - max) : s;
}
const sampleCards = (cards, n = 2) => [...new Set(cards.map(c => c.name))].slice(0, n).join('; ');

function report(rows, sets, worlds, snap, cards, opts) {
  const L = [];
  const wowCodes = sets.filter(s => worlds.has(String(s.code).toLowerCase())).map(s => s.code);
  L.push('FORGE GAP · reglas de Forge (sets 2015 -> ' + today().slice(0, 4) + ') que faltan en Herald');
  L.push('Referencia: Card-Forge/forge Keyword.java (' + (snap.count || snap.keywords.length) + ' palabras clave, copia ' + (snap.fetched || '?') + ') + frases del motor');
  L.push('Sets: ' + sets.length + ' premier con caché · ' + wowCodes.length + ' de War of the Worlds: ' + wowCodes.join(' '));
  if (cards.length === 0) L.push('AVISO: no hay cartas en la caché.');

  const printGroup = (title, only, cardsOf) => {
    L.push('');
    L.push('== ' + title + ' ==');
    const list = rows.filter(r => only === 'wow' ? r.wowN > 0 : r.restN > 0).sort(sortRows);
    if (!list.length) { L.push('  (sin mecánicas)'); return; }
    const w = Math.max(...list.map(r => r.label.length), 6);
    for (const r of list) {
      const n = only === 'wow' ? r.wowN : r.restN;
      const setsOf = only === 'wow' ? r.wowSets : r.restSets;
      const label = r.label.padEnd(w);
      const status = r.ok ? 'OK   ' : 'HUECO';
      L.push('  ' + status + ' ' + String(n).padStart(4) + '  ' + label + '  ' + fmtSets(setsOf).padEnd(24) + '  ' + sampleCards(only === 'wow' ? r.wowCards : r.restCards, 2));
    }
    if (opts.cards) {
      L.push('');
      L.push('  Cartas en HUECO (' + title + '):');
      for (const r of list.filter(x => !x.ok)) {
        L.push('  -- ' + r.label + ' (' + (only === 'wow' ? r.wowN : r.restN) + ')');
        const seen = new Set();
        for (const c of (only === 'wow' ? r.wowCards : r.restCards)) {
          const key = c.set + '|' + c.name;
          if (seen.has(key)) continue; seen.add(key);
          L.push('     ' + c.setCode + '  ' + c.name + ' · ' + c.text.replace(/\n/g, ' | ').slice(0, 150));
        }
      }
    }
  };

  printGroup('1 · WAR OF THE WORLDS (prioridad 1)', 'wow', 'wow');
  printGroup('2 · RESTO DE SETS PREMIER 2015 -> HOY (prioridad 2)', 'rest', 'rest');

  const sWow = summarize(rows, 'wow');
  const sRest = summarize(rows, 'rest');
  const sAll = summarize(rows, 'all');
  L.push('');
  L.push('RESUMEN');
  L.push('  War of the Worlds: ' + sWow.total + ' mecánicas con cartas · ' + sWow.ok + ' con código · ' + sWow.gaps + ' HUECOS · ' + sWow.gapCards + ' carta(s) afectada(s)');
  L.push('  Resto de sets:     ' + sRest.total + ' mecánicas con cartas · ' + sRest.ok + ' con código · ' + sRest.gaps + ' HUECOS · ' + sRest.gapCards + ' carta(s) afectada(s)');
  L.push('  Total:             ' + sAll.total + ' mecánicas con cartas · ' + sAll.ok + ' con código · ' + sAll.gaps + ' HUECOS');
  if (sWow.gaps) L.push('BUCLE: quedan ' + sAll.gaps + ' huecos (' + sWow.gaps + ' en War of the Worlds). Arregla primero War of the Worlds y vuelve a medir. Código 1.');
  else if (sRest.gaps) L.push('BUCLE: War of the Worlds está a cero. Quedan ' + sRest.gaps + ' huecos en el resto. Código 1.');
  else L.push('BUCLE: 0 huecos en todos los sets 2015 -> hoy. La tarea se para. Código 0.');
  return { text: L.join('\n'), sWow, sRest, sAll };
}

function markdown(rows, sets, worlds, snap, sum) {
  const L = [];
  const wow = sets.filter(s => worlds.has(String(s.code).toLowerCase()));
  L.push('Medido el ' + today() + ' con `tools/forge_gap.mjs` (Forge `Keyword.java`: ' + (snap.count || snap.keywords.length) + ' palabras clave, copia ' + (snap.fetched || '?') + ').');
  L.push('');
  L.push('| Grupo | Mecánicas con cartas | Con código | Huecos | Cartas afectadas |');
  L.push('|---|---|---|---|---|');
  L.push('| 1 · War of the Worlds (' + wow.length + ' sets) | ' + sum.sWow.total + ' | ' + sum.sWow.ok + ' | ' + sum.sWow.gaps + ' | ' + sum.sWow.gapCards + ' |');
  L.push('| 2 · Resto de sets 2015 → hoy (' + (sets.length - wow.length) + ' sets) | ' + sum.sRest.total + ' | ' + sum.sRest.ok + ' | ' + sum.sRest.gaps + ' | ' + sum.sRest.gapCards + ' |');
  L.push('| Total | ' + sum.sAll.total + ' | ' + sum.sAll.ok + ' | ' + sum.sAll.gaps + ' | ' + (sum.sWow.gapCards + sum.sRest.gapCards) + ' |');
  L.push('');
  L.push(sum.sAll.gaps ? '**Bucle activo:** quedan ' + sum.sAll.gaps + ' huecos. Primero War of the Worlds; después el resto.' : '**Bucle cerrado:** 0 huecos en todos los sets de 2015 a hoy.');
  const table = (title, only) => {
    const gaps = rows.filter(r => !r.ok && (only === 'wow' ? r.wowN > 0 : r.restN > 0))
      .sort((a, b) => (only === 'wow' ? b.wowN - a.wowN : b.restN - a.restN) || a.label.localeCompare(b.label));
    L.push('');
    L.push('### ' + title + ' (' + gaps.length + ')');
    if (!gaps.length) { L.push('Ninguno.'); return; }
    L.push('| Mecánica | Cartas | Sets | Ejemplo |');
    L.push('|---|---|---|---|');
    for (const r of gaps) {
      const cards = only === 'wow' ? r.wowCards : r.restCards;
      L.push('| ' + r.label + ' | ' + (only === 'wow' ? r.wowN : r.restN) + ' | ' + fmtSets(only === 'wow' ? r.wowSets : r.restSets, 6) + ' | ' + sampleCards(cards, 2).slice(0, 70) + ' |');
    }
  };
  table('Huecos · War of the Worlds', 'wow');
  table('Huecos · resto de sets', 'rest');
  L.push('');
  L.push('La tabla completa (con las mecánicas OK) sale por consola: `node tools/forge_gap.mjs`.');
  return L.join('\n');
}

function writeTask(ctx, sum) {
  const file = path.join(root, 'TAREA-FORGE.md');
  if (!fs.existsSync(file)) return;
  const src = fs.readFileSync(file, 'utf8');
  const a = '<!-- FORGE:START -->', b = '<!-- FORGE:END -->';
  const i = src.indexOf(a), j = src.indexOf(b);
  if (i < 0 || j < 0 || j < i) { console.log('TAREA-FORGE.md no tiene las marcas FORGE:START / FORGE:END'); return; }
  const block = a + '\n' + markdown(ctx.rows, ctx.sets, ctx.worlds, ctx.snap, sum) + '\n' + b;
  fs.writeFileSync(file, src.slice(0, i) + block + src.slice(j + b.length));
  console.log('TAREA-FORGE.md actualizado.');
}

/* ------------------------------------------------------------------ */
/* 6 · Principal                                                       */
/* ------------------------------------------------------------------ */

async function main() {
  let snap;
  if (hasFlag('--update') || !fs.existsSync(KW_FILE)) {
    try { snap = await updateSnapshot(); }
    catch (e) {
      console.error('No se pudo bajar Keyword.java de Forge: ' + e.message);
      if (!fs.existsSync(KW_FILE)) process.exit(2);
      snap = JSON.parse(fs.readFileSync(KW_FILE, 'utf8'));
    }
  } else {
    snap = JSON.parse(fs.readFileSync(KW_FILE, 'utf8'));
  }

  const sets = loadSets();
  const worlds = loadWorlds();
  const { cards, missing } = loadCards(sets, worlds);
  const rows = measure(snap, sets, worlds, cards);
  const out = report(rows, sets, worlds, snap, cards, { cards: hasFlag('--cards') });
  console.log(out.text);
  if (missing.length) console.log('\nSet(s) premier sin caché (no medidos): ' + missing.join(' '));
  if (hasFlag('--write')) writeTask({ rows, sets, worlds, snap }, out);
  const gaps = out.sWow.gaps + out.sRest.gaps;
  if (hasFlag('--watch')) {
    // Bucle: repite la medida cuando cambie el codigo o la cache.
    console.log('\nBucle activo: vigilando js/, index.html, tools/forge_gap.mjs y effectcraft/cache (Ctrl+C para salir)…');
    const watchPaths = [path.join(root, 'js'), path.join(root, 'tools'), path.join(root, 'effectcraft', 'cache'), path.join(root, 'index.html')];
    const stamp = () => {
      let s = 0;
      const walk = p => {
        const st = fs.statSync(p);
        if (st.isDirectory()) { for (const e of fs.readdirSync(p)) { if (e.startsWith('_')) continue; walk(path.join(p, e)); } }
        else s = Math.max(s, st.mtimeMs);
      };
      for (const p of watchPaths) { try { walk(p); } catch (e) {} }
      return s;
    };
    let last = stamp();
    setInterval(() => {
      const now = stamp();
      if (now === last) return;
      last = now;
      const timer = setTimeout(async () => {
        clearTimeout(timer);
        const fresh = loadCards(sets, worlds);
        const r2 = measure(snap, sets, worlds, fresh.cards);
        const o2 = report(r2, sets, worlds, snap, fresh.cards, { cards: hasFlag('--cards') });
        console.log('\n--- nueva medida (' + new Date().toLocaleTimeString('es-ES') + ') ---');
        console.log(o2.text);
      }, 900);
    }, 2000);
    return;
  }
  process.exitCode = gaps ? 1 : 0;
}

main().catch(e => { console.error(e); process.exit(2); });
