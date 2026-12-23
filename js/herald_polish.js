/* Herald · pulido rápido: tooltips en montones, pista de atajo y botón "volver arriba". */
(function(){
  'use strict';
  var L=(document.documentElement.lang||'es').slice(0,2);
  if(['es','en','fr'].indexOf(L)<0)L='es';
  var tips=L==='fr'
    ?{Lib:'Bibliothèque',Gy:'Cimetière',Ex:'Exil',Cmd:'Zone de commandement'}
    :(L==='en'
      ?{Lib:'Library',Gy:'Graveyard',Ex:'Exile',Cmd:'Command zone'}
      :{Lib:'Biblioteca',Gy:'Cementerio',Ex:'Exilio',Cmd:'Zona de mando'});
  ['Ai','My'].forEach(function(w){Object.keys(tips).forEach(function(k){
    var el=document.getElementById('j'+w+k);
    if(el&&!el.title)el.title=tips[k]+(w==='Ai'?(L==='fr'?' · IA':(L==='en'?' · AI':' · IA')):(L==='fr'?' · à vous':(L==='en'?' · yours':' · tuya')));
  });});

  var next=document.getElementById('jNext');
  if(next&&!document.getElementById('hpKeyHint')){
    var h=document.createElement('span');h.id='hpKeyHint';
    h.innerHTML=(L==='fr'?'ou appuyez sur ':L==='en'?'or press ':'o pulsa ')+'<kbd>'+(L==='fr'?'Espace':L==='en'?'Space':'Espacio')+'</kbd>';
    next.insertAdjacentElement('afterend',h);
    var sync=function(){h.style.display=next.offsetParent?'':'none'};
    sync();new MutationObserver(sync).observe(next,{attributes:true,attributeFilter:['style','class']});
  }

  var t=document.createElement('button');
  t.id='hpTop';t.type='button';t.textContent='↑';t.setAttribute('aria-label',L==='fr'?'Retour en haut':L==='en'?'Back to top':'Volver arriba');
  t.onclick=function(){window.scrollTo({top:0})};
  document.body.appendChild(t);
  var tick=false;
  addEventListener('scroll',function(){
    if(tick)return;tick=true;
    requestAnimationFrame(function(){t.classList.toggle('show',scrollY>600);tick=false});
  },{passive:true});
})();

/* ================= RONDA 2 ================= */
(function(){
  'use strict';
  var L=(document.documentElement.lang||'es').slice(0,2);
  if(['es','en','fr'].indexOf(L)<0)L='es';

  /* números flotantes + aviso de vida baja */
  ['jLifeYou','jLifeAi'].forEach(function(id){
    var el=document.getElementById(id);if(!el)return;
    var last=parseInt(el.dataset.shown||el.textContent,10);
    new MutationObserver(function(){
      var v=parseInt(el.dataset.shown,10);if(isNaN(v))return;
      el.classList.toggle('hp-low',v>0&&v<=5);
      var d=v-last;last=v;
      if(!d||!el.offsetParent)return;
      var r=el.getBoundingClientRect(),f=document.createElement('div');
      f.className='hp-float '+(d<0?'hit':'gain');f.textContent=(d>0?'+':'−')+Math.abs(d);
      f.style.left=(r.left+r.width/2)+'px';f.style.top=(r.top-4)+'px';
      document.body.appendChild(f);setTimeout(function(){f.remove()},1200);
    }).observe(el,{attributes:true,attributeFilter:['data-shown']});
  });

  /* entrada animada solo para permanentes realmente nuevas */
  var seen=new Set();
  function scan(root,animate){
    root.querySelectorAll('.bcard[data-perm]').forEach(function(c){
      var k=c.dataset.perm;
      if(!seen.has(k)){seen.add(k);if(animate)c.classList.add('hp-enter')}
    });
  }
  ['jYouBf','jAiBf','jYouLand','jAiLand'].forEach(function(id){
    var z=document.getElementById(id);if(!z)return;
    scan(z,false);
    new MutationObserver(function(){scan(z,true)}).observe(z,{childList:true,subtree:true});
  });
  var jt=document.getElementById('jTable');
  if(jt)new MutationObserver(function(){if(!jt.offsetParent)seen.clear()}).observe(jt,{attributes:true,attributeFilter:['style','class']});

  /* ayuda de atajos: botón ? y tecla ? */
  var rows=[
    ['1 – 5',L==='fr'?'Aller à Accueil, Format, Mazos, Jouer, Imprimer':(L==='en'?'Go to Home, Format, Decks, Play, Print':'Ir a Inicio, Formato, Mazos, Jugar, Imprimir')],
    [L==='fr'?'Espace / N':(L==='en'?'Space / N':'Espacio / N'),L==='fr'?'Phase suivante (en partie)':(L==='en'?'Next phase (in game)':'Siguiente fase (en la partida)')],
    ['/',L==='fr'?'Aller au premier champ de recherche':(L==='en'?'Focus first search field':'Ir al primer campo de búsqueda')],
    ['Ctrl + K',L==='fr'?'Recherche rapide':(L==='en'?'Quick search':'Búsqueda rápida')],
    ['?',L==='fr'?'Afficher / masquer cette aide':(L==='en'?'Show / hide this help':'Mostrar / ocultar esta ayuda')],
    ['Esc',L==='fr'?'Fermer':(L==='en'?'Close':'Cerrar')]];
  var h=document.createElement('div');h.id='hpHelp';h.setAttribute('role','dialog');h.setAttribute('aria-modal','true');
  h.innerHTML='<div class="card"><h3>'+(L==='fr'?'Raccourcis':(L==='en'?'Keyboard shortcuts':'Atajos de teclado'))+'</h3><dl>'+
    rows.map(function(r){return'<dt><kbd>'+r[0]+'</kbd></dt><dd>'+r[1]+'</dd>'}).join('')+
    '</dl><div class="x">'+(L==='fr'?'Appuyez sur Échap ou cliquez en dehors pour fermer':(L==='en'?'Press Esc or click outside to close':'Pulsa Esc o haz clic fuera para cerrar'))+'</div></div>';
  document.body.appendChild(h);
  function tog(on){h.classList.toggle('on',on===undefined?!h.classList.contains('on'):on)}
  h.addEventListener('click',function(e){if(e.target===h)tog(false)});
  var b=document.createElement('button');b.id='hpHelpBtn';b.type='button';b.textContent='?';
  b.title=L==='fr'?'Raccourcis clavier':(L==='en'?'Keyboard shortcuts':'Atajos de teclado');b.setAttribute('aria-label',b.title);
  b.onclick=function(){tog()};document.body.appendChild(b);
  addEventListener('keydown',function(e){
    var t=e.target,typing=t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if(e.key==='Escape'&&h.classList.contains('on')){tog(false);return}
    if(e.key==='?'&&!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();tog()}
  });
})();

/* ================= RONDA 3 · aparición al hacer scroll ================= */
(function(){
  'use strict';
  if(!('IntersectionObserver' in window))return;
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var sel='#inicio .feature,#inicio .rule,#formato .rule,#porque .hw-world,#porque .hw-cols>.panel,#porque .hw-stats>div,#imprimir .panel';
  var io=new IntersectionObserver(function(es){
    es.forEach(function(e){
      if(!e.isIntersecting)return;
      var el=e.target;io.unobserve(el);
      var d=(+el.dataset.hpd||0)*60;
      setTimeout(function(){el.classList.add('hp-in')},d);
    });
  },{rootMargin:'0px 0px -6% 0px',threshold:.08});
  document.querySelectorAll(sel).forEach(function(el,i){
    el.classList.add('hp-rv');
    el.dataset.hpd=String(i%4);
    io.observe(el);
  });
})();

/* portada: sin vista ampliada al pasar el ratón por las cartas del abanico */
(function(){
  'use strict';
  addEventListener('mouseover',function(e){
    var t=e.target;
    if(t&&t.closest&&t.closest('#homeFan'))e.stopPropagation();
  },true);
})();

/* ================= REGLAS · el daño marcado se limpia al empezar CUALQUIER turno =================
   Antes `untapAll(P)` solo ponía `dmg=0` en los permanentes de quien empezaba su turno, así que una
   criatura que sobrevivía a un combate seguía "herida" durante todo el turno del rival (y al revés).
   En Magic el daño desaparece en el paso de limpieza de cada turno (514.2). */
(function(){
  'use strict';
  if(typeof untapAll!=='function'||typeof G==='undefined')return;
  var base=untapAll;
  untapAll=function(){
    try{
      var all=(G.seats&&G.seats.length)?G.seats:[G.you,G.ai];
      all.forEach(function(Q){if(Q&&Q.bf)Q.bf.forEach(function(x){if(x)x.dmg=0})});
    }catch(e){}
    return base.apply(this,arguments);
  };
})();