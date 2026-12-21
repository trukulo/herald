// node tests/zoom_abilities.mjs — panel de habilidades junto al zoom
import fs from 'fs';
let JSDOM; try { ({ JSDOM } = await import('jsdom')); } catch (e) { console.log('SKIP: falta jsdom'); process.exit(0); }
let ok = 0, bad = 0; const t = (n, c) => { if (c) { ok++; console.log('  ✓', n); } else { bad++; console.log('  ✗', n); } };
const dom = new JSDOM('<body><img id="cardZoom"><div id="cardZoomInfo"></div><div id="c" data-nm="Halcon"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window; const d = w.document;
w.eval('var LANG="es"; var KW_LABEL={flying:{es:"Vuela",en:"Flying"},lifelink:{es:"Vínculo vital",en:"Lifelink"}}; var G={you:{bf:[]},ai:{bf:[]}}; function cardOf(n){return n==="Halcon"?{name:"Halcon",kw:["Flying","Lifelink"],oracle:"Flying, lifelink",type:"Creature — Bird"}:(n==="Jace"?{name:"Jace",kw:[],oracle:"+1: Draw a card.",type:"Legendary Planeswalker — Jace"}:null)}');
Object.defineProperty(w, 'innerWidth', { value: 1400, configurable: true }); Object.defineProperty(w, 'innerHeight', { value: 800, configurable: true });
const rect = (l, tp, wd, ht) => ({ left: l, top: tp, right: l + wd, bottom: tp + ht, width: wd, height: ht });
d.getElementById('c').getBoundingClientRect = () => rect(300, 400, 60, 84);
d.getElementById('cardZoom').getBoundingClientRect = () => rect(380, 40, 500, 700);
w.eval(fs.readFileSync('js/zoom_abilities.js', 'utf8'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const hover = () => d.getElementById('c').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
hover(); d.getElementById('cardZoom').classList.add('on'); await wait(60);
const p = d.getElementById('cardZoomKw');
t('aparece el panel con la carta ampliada', p && p.classList.contains('on'));
t('explica Vuela y Vínculo vital', /Vuela\./.test(p.textContent) && /Vínculo vital\./.test(p.textContent) && /bloqueada/.test(p.textContent));
t('se coloca al lado contrario de la carta señalada (derecha del zoom) y pegado a ella', parseInt(p.style.left) >= 880 && parseInt(p.style.left) <= 892 && p.style.top === '40px' && p.classList.contains('at-r'));
t('lleva el nombre de la carta como cabecera', /Halcon/.test(p.querySelector('.zk-hd').textContent));
w.eval('LANG="en"'); w.dispatchEvent(new w.Event('langchange')); await wait(60);
t('cambia de idioma', /Can only be blocked/.test(p.textContent) && /Lifelink\./.test(p.textContent));
d.getElementById('cardZoom').classList.remove('on'); await wait(60);
t('se oculta con el zoom', !p.classList.contains('on'));
d.getElementById('c').dataset.nm = 'Jace'; hover(); d.getElementById('cardZoom').classList.add('on'); await wait(60);
t('un planeswalker explica la lealtad', /loyalty/i.test(p.textContent));
d.getElementById('c').dataset.nm = 'Otra'; hover(); d.getElementById('cardZoom').classList.remove('on'); d.getElementById('cardZoom').classList.add('on'); await wait(60);
t('sin habilidades no se muestra nada', !p.classList.contains('on'));
console.log(`\n${bad ? '✗' : '✓'} ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
