(function(){
  'use strict';
  const SELECT='.card,.bcard,.hcard';
  const reduce=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let ghost=null, dragging=null, moved=false;

  /* Tilt: the card turns a part of the way to the pointer on each frame, not in
     one jump. DAMP 0.18 is a smooth follow; 1 would be instant and stiff.
     The step uses the real frame time, so a slow machine sees the same curve. */
  const DAMP=0.18, MAX_RY=9, MAX_RX=7;
  const tilts=new Map();
  let rafId=0, lastT=0;

  function frame(t){
    const dt=Math.min(48,lastT?t-lastT:16.7); lastT=t;
    const k=1-Math.pow(1-DAMP,dt/16.7);
    let live=false;
    tilts.forEach((s,el)=>{
      s.x+=(s.tx-s.x)*k; s.y+=(s.ty-s.y)*k;
      el.style.setProperty('--fx-ry',(s.x*MAX_RY).toFixed(2)+'deg');
      el.style.setProperty('--fx-rx',(-s.y*MAX_RX).toFixed(2)+'deg');
      const busy=Math.abs(s.tx-s.x)>0.003||Math.abs(s.ty-s.y)>0.003;
      if(busy) live=true;
      else if(s.off){
        el.classList.remove('fx-tilt');
        el.style.removeProperty('--fx-rx');
        el.style.removeProperty('--fx-ry');
        tilts.delete(el);
      }
    });
    if(live){rafId=requestAnimationFrame(frame);}
    else {rafId=0;lastT=0;}
  }
  function wake(){if(!rafId)rafId=requestAnimationFrame(frame);}

  function cardAt(e){return e.target&&e.target.closest?e.target.closest(SELECT):null}
  function zonesAt(x,y){
    return [...document.querySelectorAll('.jzone,#jYouBf,#jAiBf,#jYouLand,#jAiLand')]
      .filter(z=>{const r=z.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom});
  }
  function clearZones(){document.querySelectorAll('.fx-drop-target').forEach(z=>z.classList.remove('fx-drop-target'))}

  /* v23: la inclinación solo con ratón (hover real) y con calidad media o alta; en táctil o con
     calidad baja no hace nada (cada movimiento recalculaba estilos de la carta). */
  const canTilt=()=>{
    const h=document.documentElement.dataset.hfx;
    return !reduce&&h!=='low'&&h!=='off'&&window.matchMedia&&window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  };
  document.addEventListener('pointermove',e=>{
    const el=cardAt(e);
    if(el&&!dragging&&canTilt()){
      const r=el.getBoundingClientRect();
      if(r.width&&r.height){
        const px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
        let s=tilts.get(el);
        if(!s){s={x:0,y:0,tx:0,ty:0,off:false};tilts.set(el,s);el.classList.add('fx-tilt');}
        s.tx=px;s.ty=py;s.off=false;
        wake();
      }
    }
    if(dragging&&ghost){
      moved=true;
      /* transform, not left/top: the browser moves the ghost on the GPU */
      ghost.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0) translate(-50%,-50%) scale(1.02)';
      clearZones();zonesAt(e.clientX,e.clientY).forEach(z=>z.classList.add('fx-drop-target'));
    }
  },{passive:true});
  document.addEventListener('pointerout',e=>{
    const el=e.target&&e.target.closest?e.target.closest(SELECT):null;
    if(el&&!el.contains(e.relatedTarget)){
      const s=tilts.get(el);
      if(s){s.tx=0;s.ty=0;s.off=true;wake();}
    }
  },true);

  document.addEventListener('pointerdown',e=>{
    const el=cardAt(e);
    if(!el||e.button!==0)return;
    dragging=el;moved=false;
  },true);
  document.addEventListener('pointermove',e=>{
    if(!dragging||ghost)return;
    if(Math.hypot(e.movementX,e.movementY)>2){
      ghost=document.createElement('div');ghost.className='fx-drag-ghost';
      const img=dragging.querySelector('img');
      if(img&&img.src){ghost.innerHTML='<img src="'+img.src.replace(/"/g,'&quot;')+'" alt="" style="width:84px;height:117px;object-fit:cover;border-radius:7px;box-shadow:0 18px 38px #000">';}
      else ghost.textContent=(dragging.dataset.nm||dragging.title||'Carta');
      ghost.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0) translate(-50%,-50%) scale(1.02)';
      document.body.appendChild(ghost);
      dragging.classList.add('moving');
    }
  },{passive:true});
  document.addEventListener('pointerup',e=>{
    if(!dragging)return;
    const zone=zonesAt(e.clientX,e.clientY)[0];
    clearZones();
    if(zone&&moved){
      zone.classList.add('fx-drop-target');
      setTimeout(()=>zone.classList.remove('fx-drop-target'),320);
      const note=document.createElement('div');note.className='fx-float-note';
      note.textContent='Colocar';
      note.style.left=e.clientX+'px';note.style.top=e.clientY+'px';
      document.body.appendChild(note);setTimeout(()=>note.remove(),820);
      /* the card lands with one short squash */
      if(!reduce){
        dragging.classList.remove('entering');
        dragging.classList.add('fx-landing');
        setTimeout(()=>dragging&&dragging.classList.remove('fx-landing'),360);
      }
    }
    if(ghost){ghost.remove();ghost=null}
    dragging.classList.remove('moving');
    const s=tilts.get(dragging);
    if(s){s.tx=0;s.ty=0;s.off=true;wake();}
    dragging=null;moved=false;
  },true);

  /* New cards enter one after the other: 24 ms of difference per place in the
     row, at most 8 steps (192 ms). A longer row would look slow. */
  function enter(el){
    if(el.dataset.fxSeen==='1')return;
    el.dataset.fxSeen='1';
    const h=document.documentElement.dataset.hfx;
    if(reduce||h==='low'||h==='off')return;   /* sin animación de entrada en calidad baja */
    const sib=el.parentNode?[...el.parentNode.children].indexOf(el):0;
    const delay=Math.min(Math.max(sib,0),8)*24;
    if(delay)el.style.setProperty('--mo-delay',delay+'ms');
    el.classList.add('entering');
    setTimeout(()=>{
      el.classList.remove('entering');
      el.style.removeProperty('--mo-delay');
    },380+delay);
  }
  /* v23: antes cada mutación del documento (chispas, textos flotantes, líneas del registro…) hacía un
     querySelectorAll sobre TODA la página. Ahora se anotan solo los nodos añadidos y se procesan una
     vez por frame. */
  const SEL_CARD='.card,.bcard,.hcard';
  const pendingNodes=new Set();
  let scheduled=0;
  function flush(){
    scheduled=0;
    pendingNodes.forEach(n=>{
      if(!n.isConnected)return;
      if(n.matches&&n.matches(SEL_CARD))enter(n);
      if(n.querySelectorAll)n.querySelectorAll(SEL_CARD).forEach(enter);
    });
    pendingNodes.clear();
  }
  function markRender(){
    document.querySelectorAll(SEL_CARD).forEach(enter);
  }
  markRender();
  const observer=new MutationObserver(list=>{
    for(const m of list){
      for(const n of m.addedNodes){
        if(n.nodeType!==1)continue;
        /* ignora las capas de efectos y los avisos flotantes */
        const c=n.className;
        if(typeof c==='string'&&/(^|\s)(fx-juice-ripple|fx-float-note|fx-drag-ghost|hc-|hp-float|floatdmg|jparticle)/.test(c))continue;
        if(n.id==='heraldCineFX')continue;
        pendingNodes.add(n);
      }
    }
    if(pendingNodes.size&&!scheduled)scheduled=requestAnimationFrame(flush);
  });
  observer.observe(document.documentElement,{childList:true,subtree:true});
})();
