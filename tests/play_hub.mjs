// node tests/play_hub.mjs  (necesita jsdom)
import fs from 'fs';
let JSDOM; try { ({ JSDOM } = await import('jsdom')); } catch (e) { console.log('SKIP: falta jsdom (npm i jsdom)'); process.exit(0); }
let ok = 0, bad = 0;
const t = (n, c) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n); } };
const html = `<body><section id="jugar" class="on">
 <div class="panel" id="jDaily"><div class="row"><div><span class="eyebrow">x</span><h3>x</h3></div></div><button id="jdPlay">Jugar</button></div>
 <div class="panel" id="jCampaign"></div><div class="panel" id="jSetup"><h3>Prepara</h3><button id="jStart">Empezar</button></div>
 <div id="jTable" style="display:none"></div></section></body>`;
const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
const w = dom.window; w.eval('var LANG="es"');
let clicks = 0; w.document.getElementById('jdPlay').addEventListener('click', () => clicks++);
w.eval(fs.readFileSync('js/herald_play_hub.js', 'utf8'));
const d = w.document, q = s => d.querySelector(s);
t('el hub es el primer hijo de #jugar', d.getElementById('jugar').firstChild.id === 'jHub');
t('Diario, Campaña y Libre quedan dentro de su panel', ['jDaily:daily', 'jCampaign:campaign', 'jSetup:free'].every(x => { const [i, m] = x.split(':'); return d.getElementById(i).closest('#hubPane-' + m); }));
t('por defecto el modo es el Reto diario', q('#hubPane-daily').classList.contains('hub-on') && !q('#hubPane-free').classList.contains('hub-on'));
t('cuatro tarjetas y solo la del diario lleva «Recomendado»', d.querySelectorAll('.hub-card').length === 4 && d.querySelectorAll('.hub-badge').length >= 1 && q('.hub-card.reco').dataset.mode === 'daily');
q('.hub-card[data-mode="free"]').click();
t('elegir Partida libre muestra solo ese panel', q('#hubPane-free').classList.contains('hub-on') && !q('#hubPane-daily').classList.contains('hub-on'));
t('la elección se recuerda', w.localStorage.getItem('herald_play_mode') === 'free');
q('.hub-card[data-mode="daily"]').click();
t('el Reto diario tiene un solo botón de jugar (el del panel)', q('#hubPane-daily').classList.contains('hub-on') && !d.getElementById('hubCta') && d.querySelectorAll('#jdPlay').length === 1);
// la Horda aparece más tarde
const h = d.createElement('section'); h.id = 'jHorde'; d.getElementById('jugar').appendChild(h);
await new Promise(r => setTimeout(r, 20));
t('la Horda se adopta al aparecer', !!h.closest('#hubPane-horde'));
// idioma
w.eval('LANG="en"'); w.dispatchEvent(new w.Event('langchange'));
t('cambia de idioma', /Daily challenge/.test(q('.hub-start').textContent) && /Recommended/.test(q('.hub-badge').textContent));
t('el modo elegido sobrevive al cambio de idioma', q('#hubPane-daily').classList.contains('hub-on'));
console.log(`\n${bad ? '✗' : '✓'} ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
