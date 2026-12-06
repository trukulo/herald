/* Herald · pulido rápido: tooltips en montones, pista de atajo y botón "volver arriba". */
(function(){
  'use strict';
  var es=(document.documentElement.lang||'es').slice(0,2)==='es';
  var tips={Lib:es?'Biblioteca':'Library',Gy:es?'Cementerio':'Graveyard',Ex:es?'Exilio':'Exile',Cmd:es?'Zona de mando':'Command zone'};
  ['Ai','My'].forEach(function(w){Object.keys(tips).forEach(function(k){
    var el=document.getElementById('j'+w+k);
    if(el&&!el.title)el.title=tips[k]+(w==='Ai'?(es?' · IA':' · AI'):(es?' · tuya':' · yours'));
  });});

  var next=document.getElementById('jNext');
  if(next&&!document.getElementById('hpKeyHint')){
    var h=document.createElement('span');h.id='hpKeyHint';
    h.innerHTML=(es?'o pulsa ':'or press ')+'<kbd>'+(es?'Espacio':'Space')+'</kbd>';
    next.insertAdjacentElement('afterend',h);
    var sync=function(){h.style.display=next.offsetParent?'':'none'};
    sync();new MutationObserver(sync).observe(next,{attributes:true,attributeFilter:['style','class']});
  }

  var t=document.createElement('button');
  t.id='hpTop';t.type='button';t.textContent='↑';t.setAttribute('aria-label',es?'Volver arriba':'Back to top');
  t.onclick=function(){window.scrollTo({top:0})};
  document.body.appendChild(t);
  var tick=false;
  addEventListener('scroll',function(){
    if(tick)return;tick=true;
    requestAnimationFrame(function(){t.classList.toggle('show',scrollY>600);tick=false});
  },{passive:true});
})();
