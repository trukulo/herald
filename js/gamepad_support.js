(function(){
  'use strict';
  let active=false, poll=0, gpIndex=null, focused=null, repeat=0;
  let prev=new Uint8Array(16);
  const hud=document.createElement('div');
  hud.id='gpHud';hud.className='gp-hud';
  hud.innerHTML='<i>🎮</i><span>Mandos: listo</span>';
  document.addEventListener('DOMContentLoaded',()=>document.body&&document.body.appendChild(hud));
  if(document.readyState==='complete'||document.readyState==='interactive')document.body&&document.body.appendChild(hud);

  function visible(el){
    if(!el||el.disabled||el.hidden||el.getAttribute('aria-hidden')==='true')return false;
    const s=getComputedStyle(el),r=el.getBoundingClientRect();
    return s.display!=='none'&&s.visibility!=='hidden'&&r.width>3&&r.height>3&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
  }
  function candidates(){
    return [...document.querySelectorAll('button,a[href],input,select,[tabindex],[data-nm],.bcard,.hcard,.pile-mini')]
      .filter(visible).filter(el=>!el.closest('#hoverCard,.toast,#cardZoom'));
  }
  function setFocus(el){
    if(!el)return;
    if(focused&&focused!==el)focused.classList.remove('gp-focus');
    focused=el;focused.classList.add('gp-focus');
    try{focused.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'})}catch(e){}
  }
  function center(el){const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}
  function nearest(dx,dy){
    const list=candidates();if(!list.length)return;
    if(!focused||!list.includes(focused))return setFocus(list[0]);
    const a=center(focused);let best=null,bestScore=Infinity;
    list.forEach(el=>{
      if(el===focused)return;
      const b=center(el);
      const vx=b.x-a.x,vy=b.y-a.y;
      const forward=(dx&&vx*dx>0)||(dy&&vy*dy>0);
      if(!forward)return;
      const primary=dx?Math.abs(vx):Math.abs(vy);
      const secondary=dx?Math.abs(vy):Math.abs(vx);
      const score=primary+secondary*2.2;
      if(score<bestScore){bestScore=score;best=el}
    });
    if(best)setFocus(best);
  }
  function click(el){
    if(!el)return;
    try{el.click()}catch(e){}
  }
  function closeOverlay(){
    for(const sel of ['#rulesPick','#lgPick','#jPileView','#cardZoom','.hovercard']){
      const el=document.querySelector(sel);
      if(el&&(!getComputedStyle(el).visibility||getComputedStyle(el).display!=='none')){
        if(el.id==='rulesPick'||el.id==='lgPick'||el.id==='jPileView')el.remove?el.classList.remove('on'):null;
        el.classList.remove('on');
      }
    }
  }
  function padPulse(gp,i){
    const v=gp.buttons[i]&&gp.buttons[i].pressed?1:0;
    if(v&&!prev[i]){prev[i]=1;return true}
    if(!v)prev[i]=0;return false;
  }
  function updateHud(){
    hud.classList.toggle('on',active);
    hud.innerHTML='<i>🎮</i><span>A confirmar · B volver · Y piloto · Start fase</span>';
  }
  function handle(gp){
    if(padPulse(gp,0))click(focused);                 // A
    if(padPulse(gp,1))closeOverlay();                 // B
    if(padPulse(gp,3)){                               // Y
      const el=document.querySelector('#jAuto,#deckAuto');
      if(el)click(el);
    }
    if(padPulse(gp,9)){                               // Start
      const el=document.querySelector('#jNext,#jTurnNext,#jEnd,#end');
      if(el)click(el);
    }
    if(padPulse(gp,12))nearest(0,-1);                 // up
    if(padPulse(gp,13))nearest(0,1);                  // down
    if(padPulse(gp,14))nearest(-1,0);                 // left
    if(padPulse(gp,15))nearest(1,0);                  // right
  }
  function pollGamepad(){
    poll=requestAnimationFrame(pollGamepad);
    const pads=navigator.getGamepads?navigator.getGamepads():[];
    const gp=[...pads].find(p=>p&&p.connected);
    if(!gp){if(active){active=false;updateHud()}return}
    active=true;gpIndex=gp.index;updateHud();
    handle(gp);
    const ax=(gp.axes[0]||0),ay=(gp.axes[1]||0);
    if(Math.abs(ax)+Math.abs(ay)>.72){
      repeat++;if(repeat>8){nearest(Math.abs(ax)>Math.abs(ay)?Math.sign(ax):0,Math.abs(ay)>=Math.abs(ax)?Math.sign(ay):0);repeat=0}
    }else repeat=0;
  }
  function connected(e){
    gpIndex=e.gamepad.index;active=true;
    prev=new Uint8Array(16);updateHud();
  }
  window.addEventListener('gamepadconnected',connected);
  window.addEventListener('gamepaddisconnected',e=>{
    if(gpIndex===e.gamepad.index){active=false;gpIndex=null;updateHud()}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Tab')active=false;
  });
  if(navigator.getGamepads){
    document.addEventListener('DOMContentLoaded',()=>pollGamepad());
    if(document.readyState==='complete'||document.readyState==='interactive')pollGamepad();
  }
  window.__gamepadSupport={get active(){return active},focus:setFocus,next:()=>nearest(1,0),prev:()=>nearest(-1,0)};
})();
