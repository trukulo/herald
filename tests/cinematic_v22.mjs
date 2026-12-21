/* Prueba de la capa cinematográfica sin navegador: jsdom + un motor de juguete que imita lo
   importante del real (const G global, funciones globales, renderBoard que reconstruye el DOM
   de golpe). Uso:  npm i jsdom && node tests/cinematic_v22.mjs [ruta/al/modulo.js]            */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let JSDOM;
try { ({ JSDOM } = await import('jsdom')); } catch (e) { console.log('SKIP: falta jsdom (npm i jsdom)'); process.exit(0); }

const here = path.dirname(fileURLToPath(import.meta.url));
const modPath = process.argv[2] || path.join(here, '../js/board_cinematic_v21.js');
const code = fs.readFileSync(modPath, 'utf8');

let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log('  ✓', m); } else { fails++; console.log('  ✗', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---- motor de juguete (script clásico: const/function globales, como index.html) ---- */
const ENGINE = `
const G={you:{name:'you',life:20,hand:['Bear','Bolt','Forest','Fail'],bf:[],gy:[]},ai:{name:'ai',life:20,hand:['Bear','Bolt'],bf:[],gy:[]},turn:'you'};
let _id=1;
const CARDS={Bear:{name:'Bear',creature:true,type:'Creature — Bear',ci:['G'],mana:'{1}{G}'},
  Bolt:{name:'Bolt',type:'Instant',ci:['R'],mana:'{R}'},Forest:{name:'Forest',land:true,type:'Basic Land',ci:['G']},Fail:{name:'Fail',creature:true,type:'Creature',ci:['U'],mana:'{U}'}};
function cardOfSafe(n){return CARDS[n]||{name:n,stub:true}}
function cardImg(c){return 'img/'+c.name+'.jpg'}
function pwOf(p){return p.pw||2}
function esc(s){return String(s)}
function renderBoard(){ /* reconstruye TODO de golpe, como hace el motor real al jugar */
  const z=(sel,P)=>{const b=document.querySelector(sel);b.innerHTML=P.bf.map(p=>'<div class="bcard" data-perm="'+p.id+'"><img src="'+cardImg(p.card)+'"></div>').join('')};
  z('#jYouBf',G.you);z('#jAiBf',G.ai);
  document.querySelector('#jYouHand').innerHTML=G.you.hand.map((n,i)=>'<div class="hcard" data-hand="'+i+'"><img src="'+cardImg(cardOfSafe(n))+'"></div>').join('');
  document.querySelector('#jAiHand').innerHTML=G.ai.hand.map(()=>'<div class="bcard" style="background:url(back.jpg)"></div>').join('');
}
function playFromHand(P,idx,asCommander){
  const name=P.hand[idx];const card=cardOfSafe(name);
  if(name==='Fail')return false;
  P.hand.splice(idx,1);
  if(card.land){P.bf.push({id:_id++,card});renderBoard();return true}
  if(card.creature){P.bf.push({id:_id++,card,pw:3})}else{P.gy.push(name)}
  renderBoard();return true;
}
function resolveCombat(atkP,defP,attackers,blocks){
  attackers.forEach(a=>{
    const bid=blocks[a.id];
    if(bid!=null){const b=defP.bf.find(x=>x.id===bid);
      if(a.dies)atkP.bf=atkP.bf.filter(x=>x!==a); if(b&&b.dies)defP.bf=defP.bf.filter(x=>x!==b);}
    else defP.life-=a.pw||2;
  });
  renderBoard();           /* el nodo del atacante muerto desaparece aquí */
  return 'resolved';
}
`;

function rectFor(el) {           /* jsdom no maqueta: posición sintética estable por elemento */
  const id = el.closest('#jTable') ? 1 : 0;
  const zone = el.parentElement ? el.parentElement.id : '';
  const idx = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
  const base = { jYouHand: [100, 600], jAiHand: [100, 20], jYouBf: [100, 400], jAiBf: [100, 150], jCmd: [900, 500] }[zone] || [0, 0];
  const w = 60, h = 84, l = base[0] + idx * 70, t = base[1];
  if (el.id === 'jLifeAi') return { left: 20, top: 100, width: 40, height: 30, right: 60, bottom: 130 };
  if (el.id === 'jLifeYou') return { left: 20, top: 560, width: 40, height: 30, right: 60, bottom: 590 };
  if (el.id === 'jTable') return { left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700 };
  if (el.id === 'jCmd') return { left: 900, top: 500, width: 60, height: 84, right: 960, bottom: 584 };
  return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h };
}

async function build(opts = {}) {
  const dom = new JSDOM(`<!doctype html><body><div id="jTable">
    <div id="jAiHand"></div><div id="jAiBf"></div><div id="jYouBf"></div><div id="jYouHand"></div>
    <span id="jLifeAi">20</span><span id="jLifeYou">20</span><div id="jCmd"></div></div></body>`,
    { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = function () { return rectFor(this); };
  w.matchMedia = q => ({ matches: !!(opts.reduced && /reduced-motion/.test(q)), addEventListener() {}, addListener() {} });
  const anims = [];
  w.Element.prototype.animate = function (frames, o) {
    if (opts.animThrows) throw new Error('boom');
    const rec = { el: this, frames, o, cls: this.className, at: this.parentElement ? this.parentElement.style.left + ',' + this.parentElement.style.top : '' };
    anims.push(rec);
    const dur = Math.max(5, (o.duration || 100) / 25);
    rec.finished = new Promise(r => setTimeout(r, dur));
    return rec;
  };
  const ctx = dom.getInternalVMContext();
  new vm.Script(ENGINE).runInContext(ctx);
  w.document.readyState === 'loading' || 0;
  w.eval(`renderBoard()`);                       // función global: visible desde window
  return { dom, w, ctx, anims, run: s => new vm.Script(s).runInContext(ctx) };
}
const layerKids = w => [...w.document.querySelectorAll('#heraldCineFX > *')];
const loadMod = (t) => { new vm.Script(code, { filename: 'cinematic.js' }).runInContext(t.ctx); };

/* ================= pruebas ================= */
console.log('Módulo:', path.relative(process.cwd(), modPath));

console.log('\n1. Invocar una criatura (humano): vuelo desde la mano al campo');
{
  const t = await build(); loadMod(t);
  const before = t.run('G.you.hand.length');
  const r = t.run('playFromHand(G.you,0,false)');
  await wait(5);
  ok(r === true, 'el motor devuelve true (el resultado no cambia)');
  ok(before - 1 === t.run('G.you.hand.length'), 'el motor sí sacó la carta de la mano');
  const flights = layerKids(t.w).filter(n => n.classList.contains('hc-flight'));
  ok(flights.length === 1, 'aparece 1 carta en vuelo en la capa independiente (hay ' + flights.length + ')');
  const f = flights[0];
  ok(f && parseFloat(f.style.left) === 100 && parseFloat(f.style.top) === 600, 'sale de la posición de la mano capturada ANTES del repintado');
  const real = t.w.document.querySelector('#jYouBf .bcard');
  ok(real && real.classList.contains('hc-pending'), 'la carta real queda oculta mientras vuela');
  await wait(60);
  ok(!t.w.document.querySelector('.hc-pending'), 'al aterrizar la carta real vuelve a verse');
  ok(layerKids(t.w).filter(n => n.classList.contains('hc-flight')).length === 0, 'la copia en vuelo se elimina');
  ok(t.anims.some(a => a.el.classList && a.el.classList.contains('hc-core') ), 'hay explosión de aterrizaje');
}

console.log('\n2. Criatura de la IA: la carta llega boca abajo y se gira');
{
  const t = await build(); loadMod(t);
  t.run('playFromHand(G.ai,0,false)'); await wait(5);
  const f = layerKids(t.w).find(n => n.classList.contains('hc-flight'));
  ok(!!f, 'hay vuelo para la IA (con window.G habría sido siempre «humano»)');
  ok(f && f.querySelector('.hc-back'), 'lleva cara trasera para el giro');
  ok(f && /back\.jpg/.test(f.querySelector('.hc-back').style.backgroundImage), 'copia el dorso real de la mano de la IA');
  await wait(60);
}

console.log('\n3. Hechizo, tierra y jugada fallida');
{
  const t = await build(); loadMod(t);
  t.run('playFromHand(G.you,1,false)'); await wait(5);            // Bolt
  ok(layerKids(t.w).some(n => n.classList.contains('hc-orb')), 'el hechizo lanza un orbe');
  ok(!layerKids(t.w).some(n => n.classList.contains('hc-flight')), '…y no un vuelo de carta');
  await wait(60);
  const n0 = t.anims.length;
  t.run('G.you.hand.unshift("Forest")'); t.run('playFromHand(G.you,0,false)'); await wait(5);
  ok(t.anims.length === n0, 'una tierra no dispara nada (la anima el motor)');
  t.run('G.you.hand.unshift("Fail")'); const r = t.run('playFromHand(G.you,0,false)'); await wait(5);
  ok(r === false && t.anims.length === n0, 'una jugada rechazada por el motor no anima y devuelve false');
}

console.log('\n4. Combate: el atacante muere durante la resolución');
{
  const t = await build(); loadMod(t);
  t.run('G.you.bf.push({id:101,card:cardOfSafe("Bear"),pw:3,dies:true});G.ai.bf.push({id:202,card:cardOfSafe("Bear"),pw:2,dies:true});renderBoard()');
  const atkRect = t.w.document.querySelector('[data-perm="101"]').getBoundingClientRect();
  const r = t.run('resolveCombat(G.you,G.ai,[G.you.bf[0]],{101:202})');
  ok(r === 'resolved', 'el motor devuelve su resultado');
  ok(!t.w.document.querySelector('[data-perm="101"]'), 'el nodo original del atacante YA no existe tras el combate');
  await wait(5);
  const g = layerKids(t.w).find(n => n.classList.contains('hc-flight'));
  ok(!!g, 'la animación sigue existiendo (usa una copia)');
  ok(g && parseFloat(g.style.left) === atkRect.left && parseFloat(g.style.top) === atkRect.top, 'la copia parte de donde estaba el atacante antes de morir');
  await wait(500);   // el impacto cae a ~52 % de los 640 ms reales
  const bursts = t.anims.filter(a => a.el.classList && a.el.classList.contains('hc-core'));
  ok(bursts.length >= 1, 'se produce impacto');
  const b0 = layerKids(t.w); 
  ok(t.w.document.querySelectorAll('.hc-pending').length === 0, 'no queda ninguna carta oculta');
  const blockerGhost = t.anims.some(a => a.frames && a.frames.length === 3 && a.frames[2].opacity === 0);
  ok(blockerGhost, 'el bloqueador muerto se deshace en una copia');
}

console.log('\n5. Combate sin bloqueo: el impacto va a la vida del rival, no a (0,0)');
{
  const t = await build(); loadMod(t);
  t.run('G.you.bf.push({id:301,card:cardOfSafe("Bear"),pw:4});renderBoard()');
  t.run('resolveCombat(G.you,G.ai,[G.you.bf[0]],{})'); 
  await wait(600);
  const burst = [...t.w.document.querySelectorAll('.hc-burst')].concat([...(layerKids(t.w))]).find(n => n.classList && n.classList.contains('hc-burst'));
  const used = t.anims.filter(a => a.el.classList.contains('hc-core')).length;
  ok(used >= 1, 'hay explosión de impacto');
  const pos = t.anims.filter(a => a.el.classList.contains('hc-core')).map(a => a.at);
  ok(pos.includes('40px,115px'), 'un impacto (daño a la vida) cae en el centro de la vida del rival (40,115); posiciones: ' + pos.join(' | '));
  ok(pos.some(p => p !== '40px,115px' && /^[\d.]+px,[\d.]+px$/.test(p)), 'y el golpe de la criatura cae en su trayectoria hacia ella, no en el mismo sitio');
  ok(!pos.some(p => p === '0px,0px' || p === ',' ), 'ningún impacto cae en (0,0)');
  ok(t.run('G.ai.life') === 16, 'la vida del rival la cambia el motor (20→16)');
  ok(t.w.document.querySelectorAll('.hc-pending').length === 0, 'el atacante superviviente vuelve a verse');
}

console.log('\n6. Robustez');
{
  const t = await build({ animThrows: true }); loadMod(t);
  let r; try { r = t.run('playFromHand(G.you,0,false)'); } catch (e) { r = 'THROW'; }
  await wait(30);
  ok(r === true, 'si las animaciones lanzan error, el motor devuelve igualmente true');
  ok(t.w.document.querySelectorAll('.hc-pending').length === 0, 'y la carta no se queda invisible');
}
{
  const t = await build({ reduced: true }); loadMod(t);
  t.run('playFromHand(G.you,0,false)'); await wait(5);
  ok(t.anims.length === 0 && layerKids(t.w).length === 0, 'prefers-reduced-motion: no se anima nada');
}
{
  /* otro parche envuelve nuestra función ANTES del evento load: no debe animar dos veces */
  const t = await build(); loadMod(t);
  t.run('{const inner=playFromHand;playFromHand=function(){return inner.apply(this,arguments)}}');
  await wait(300);                               // deja correr boot() y su reintento
  t.run('playFromHand(G.you,0,false)'); await wait(5);
  ok(layerKids(t.w).filter(n => n.classList.contains('hc-flight')).length === 1, 'envuelto por otro parche: una sola carta en vuelo, sin doble gancho');
  await wait(60);
}

console.log('\n' + (fails ? '✗ ' + fails + ' fallos' : '✓ todo en verde') + ' (' + passes + ' comprobaciones OK)');
process.exit(fails ? 1 : 0);
