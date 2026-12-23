#!/usr/bin/env node
/* Precio de una buena colección Herald por set.
 *
 * Usa el mismo criterio que el generador de sobres (js/pack_ai.js):
 * 12 hechizos legales por color, 5 colores = 60 hechizos, más 40 tierras
 * básicas al precio más bajo de la caché. Para cada color se generan 21
 * sobres con semillas fijas y se toma la mediana de su precio, para que el
 * dato sea estable y representativo de una buena colección.
 *
 * Escribe el campo "deck" dentro de data/herald_prices.js.
 * Requiere la caché local effectcraft/cache/<set>.json.
 *
 * Uso: node tools/herald_deck_prices.mjs
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, 'effectcraft/cache');
const PRICES_FILE = path.join(ROOT, 'data/herald_prices.js');
const COLORS = ['W', 'U', 'B', 'R', 'G'];
const BASIC_NAMES = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
const SEEDS = Array.from({ length: 21 }, (_, i) => i + 1);

function usd(c) {
  const v = (c.prices || {}).usd;
  const n = v == null || v === '' ? 0 : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function loadAI() {
  const code = fs.readFileSync(path.join(ROOT, 'js/pack_ai.js'), 'utf8');
  const sandbox = {
    window: {}, LANG: 'en', console,
    document: { documentElement: { lang: 'en' } }
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.__packAI;
}

function readCache(code) {
  const file = path.join(CACHE_DIR, code.toLowerCase() + '.json');
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function norm(c) {
  const tl = String(c.type_line || '');
  const face = (c.card_faces && c.card_faces[0]) || {};
  return {
    name: c.name,
    type: tl,
    en: (c.oracle_text || face.oracle_text || '').toLowerCase(),
    oracle: c.oracle_text || face.oracle_text || '',
    mana: c.mana_cost || face.mana_cost || '',
    cmc: c.cmc || 0,
    pow: c.power != null ? parseInt(c.power, 10) || 0 : 0,
    tou: c.toughness != null ? parseInt(c.toughness, 10) || 0 : 0,
    kw: (c.keywords || []).map(k => String(k).toLowerCase()),
    rarity: String(c.rarity || 'common').toLowerCase(),
    ci: c.color_identity || [],
    land: /land/i.test(tl),
    creature: /creature/i.test(tl),
    set: c.set,
    promo_types: c.promo_types || [],
    price: usd(c)
  };
}

function legalPool(raw, code) {
  const list = raw.filter(c => c && c.name)
    .filter(c => !/land/i.test(String(c.type_line || '')))
    .filter(c => String(c.set || '').toLowerCase() === code.toLowerCase())
    .filter(c => !(c.promo_types || []).includes('thelist'))
    .filter(c => (c.color_identity || []).length === 1)
    .map(norm);
  const seen = new Set();
  return list.filter(c => {
    const k = c.name.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function median(values) {
  const a = values.slice().sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

function main() {
  const AI = loadAI();
  if (!AI || typeof AI.buildPack !== 'function') throw new Error('pack_ai.js no expone buildPack');

  // las 40 básicas se pagan al precio más bajo de la caché (cualquier básica vale)
  const basicMin = {};
  for (const f of fs.readdirSync(CACHE_DIR)) {
    if (!f.endsWith('.json')) continue;
    let raw;
    try { raw = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, f), 'utf8')); } catch (e) { continue; }
    for (const c of raw) {
      for (const col of COLORS) {
        if (c.name !== BASIC_NAMES[col] || !c.prices || !c.prices.usd) continue;
        const p = usd(c);
        if (p > 0 && (basicMin[col] == null || p < basicMin[col])) basicMin[col] = p;
      }
    }
  }
  const basicsCost = COLORS.reduce((s, col) => s + (basicMin[col] == null ? 0.1 : basicMin[col]) * 8, 0);

  const setsSrc = fs.readFileSync(path.join(ROOT, 'data/herald_sets.js'), 'utf8');
  const arr = JSON.parse(setsSrc.slice(setsSrc.indexOf('['), setsSrc.indexOf('];', setsSrc.indexOf('[')) + 1));
  const playable = arr.filter(x =>
    x.premier !== false &&
    String(x.released || '').slice(0, 4) >= '2015' &&
    !['PLST', 'SLD'].includes(x.code) &&
    COLORS.every(c => (x.colors || {})[c] >= 12));

  const pricesSrc = fs.readFileSync(PRICES_FILE, 'utf8');
  const start = pricesSrc.indexOf('window.__HERALD_PRICES=');
  const jsonStart = pricesSrc.indexOf('{', start);
  const jsonEnd = pricesSrc.lastIndexOf('}');
  const prices = JSON.parse(pricesSrc.slice(jsonStart, jsonEnd + 1));

  let done = 0;
  for (const s of playable) {
    const raw = readCache(s.code);
    if (!raw || !prices[s.code]) { console.log('skip', s.code, 'sin caché o sin precios'); continue; }
    const pool = legalPool(raw, s.code);
    let total = basicsCost;
    let ok = true;
    for (const col of COLORS) {
      const cards = pool.filter(c => c.ci[0] === col);
      if (!cards.length) { ok = false; break; }
      const samples = SEEDS.map(seed => {
        const pack = AI.buildPack(cards, { seed });
        return pack.reduce((a, c) => a + c.price, 0);
      });
      total += median(samples);
    }
    if (!ok) { console.log('skip', s.code, 'sin cartas legales en algún color'); continue; }
    const entry = prices[s.code];
    entry.deck = Math.round(total * 100) / 100;
    // orden estable de claves
    const ordered = {};
    Object.keys(entry).sort().forEach(k => { ordered[k] = entry[k]; });
    prices[s.code] = ordered;
    done++;
    console.log(s.code.padEnd(4), s.name.slice(0, 26).padEnd(27), '$' + ordered.deck.toFixed(2));
  }

  const today = new Date().toISOString().slice(0, 10);
  const hdr = '/* Precios orientativos de cada set: Scryfall, una copia de cada carta unica, USD sin foil.\n' +
    '   "set" = cartas monocolor seleccionables para Heraldo (sin tierras ni The List);\n' +
    '   "noTop3" = lo mismo sin las tres cartas mas caras\n' +
    '   ("top3" y "top3Names" dicen cuanto y cuales). "deck" = una buena coleccion Herald\n' +
    '   (5 sobres de 12 hechizos legales + 40 basicas; ver tools/herald_deck_prices.mjs).\n' +
    '   Generado por tools/herald_set_data.py y tools/herald_deck_prices.mjs el ' + today + '. */\n';
  const orderedAll = {};
  Object.keys(prices).sort().forEach(k => { orderedAll[k] = prices[k]; });
  fs.writeFileSync(PRICES_FILE, hdr + 'window.__HERALD_PRICES=' + JSON.stringify(orderedAll) + ';\n', 'utf8');
  console.log('sets con Precio Deck:', done, '· basicas:', basicsCost.toFixed(2));
}

main();
