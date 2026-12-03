(function(){
  'use strict';
  const SELECT='.card,.bcard,.hcard';
  let ghost=null, dragging=null, moved=false;

  function cardAt(e){return e.target&&e.target.closest?e.target.closest(SELECT):null}
  function zonesAt(x,y){
    return [...document.querySelectorAll('.jzone,#jYouBf,#jAiBf,#jYouLand,#jAiLand')]
      .filter(z=>{const r=z.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom});
  }
  function clearZones(){document.querySelectorAll('.fx-drop-target').forEach(z=>z.classList.remove('fx-drop-target'))}

  document.addEventListener('pointermove',e=>{
    const el=cardAt(e);
    if(el&&!dragging){
      const r=el.getBoundingClientRect();
      if(r.width&&r.height){
        const px=(e.clientX-r.left)/r.width-.5,py=(e.clientY-r.top)/r.height-.5;
        el.classList.add('fx-tilt');
        el.style.setProperty('--fx-ry',(px*10).toFixed(2)+'deg');
        el.style.setProperty('--fx-rx',(-py*8).toFixed(2)+'deg');
      }
    }
    if(dragging&&ghost){
      moved=true;
      ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';
      clearZones();zonesAt(e.clientX,e.clientY).forEach(z=>z.classList.add('fx-drop-target'));
    }
  },{passive:true});
  document.addEventListener('pointerout',e=>{
    const el=e.target&&e.target.closest?e.target.closest(SELECT):null;
    if(el&&!el.contains(e.relatedTarget)){el.classList.remove('fx-tilt');el.style.removeProperty('--fx-rx');el.style.removeProperty('--fx-ry')}
  },true);

  document.addEventListener('pointerdown',e=>{
    const el=cardAt(e);
    if(!el||e.button!==0)return;
    dragging=el;moved=false;
  },true);
  document.addEventListener('pointermove',e=>{
    if(!dragging||ghost)return;
    if(Math.hypot(e.movementX,e.movementY)>2){
      ghost=document.createElement('div');ghost.className='fx-float-note';
      const img=dragging.querySelector('img');
      if(img&&img.src){ghost.innerHTML='<img src="'+img.src.replace(/"/g,'&quot;')+'" alt="" style="width:84px;height:117px;object-fit:cover;border-radius:7px;box-shadow:0 18px 38px #000">';}
      else ghost.textContent=(dragging.dataset.nm||dragging.title||'Carta');
      ghost.style.pointerEvents='none';document.body.appendChild(ghost);
      ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';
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
    }
    if(ghost){ghost.remove();ghost=null}
    dragging.classList.remove('moving');dragging.classList.remove('fx-tilt');
    dragging=null;moved=false;
  },true);

  function markRender(){
    document.querySelectorAll(SELECT).forEach(el=>{
      if(el.dataset.fxSeen==='1')return;
      el.dataset.fxSeen='1';el.classList.add('entering');
      setTimeout(()=>el.classList.remove('entering'),500);
    });
  }
  markRender();
  const observer=new MutationObserver(()=>markRender());
  observer.observe(document.documentElement,{childList:true,subtree:true});
})();
