/* sfx.js — sonidos básicos sintetizados para los tableros (Web Audio API) */
(function(){
  const LS_KEY='sfx_muted';
  let ctx=null, master=null, muted=false;
  try{ muted = localStorage.getItem(LS_KEY)==='1'; }catch(e){}

  function ensure(){
    if(ctx) return ctx;
    try{ ctx=new (window.AudioContext||window.webkitAudioContext)(); master=ctx.createGain(); master.gain.value=muted?0:0.35; master.connect(ctx.destination); }catch(e){ ctx=null; }
    return ctx;
  }
  function unlock(){ const c=ensure(); if(c&&c.state==='suspended') try{c.resume();}catch(e){} }
  window.addEventListener('pointerdown', unlock, {once:true, capture:true});
  window.addEventListener('keydown', unlock, {once:true, capture:true});

  function tone(freq, dur, type, gain, slide){
    const c=ensure(); if(!c||muted) return;
    const t0=c.currentTime;
    const osc=c.createOscillator(); osc.type=type||'sine';
    const g=c.createGain();
    osc.frequency.setValueAtTime(Math.max(1,freq), t0);
    if(slide) try{ osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq+slide), t0+dur); }catch(e){}
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain||0.3, t0+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0+dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0+dur+0.02);
  }
  function noise(dur, filterFreq, gain){
    const c=ensure(); if(!c||muted) return;
    const sr=c.sampleRate, len=Math.max(1, (sr*dur)|0);
    const buf=c.createBuffer(1,len,sr);
    const d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    const src=c.createBufferSource(); src.buffer=buf;
    const filt=c.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value=filterFreq||800;
    const g=c.createGain(); g.gain.setValueAtTime(gain||0.3, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime+dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(); src.stop(c.currentTime+dur);
  }

  const S={
    click(){ tone(660,0.05,'square',0.12); },
    card(){ noise(0.1,1400,0.18); tone(520,0.1,'triangle',0.2,-140); },
    /* sonidos de mesa: deslizar una carta, ponerla y barajar */
    slide(){ noise(0.09,3200,0.09); setTimeout(()=>noise(0.07,2200,0.07),45); },
    place(){ noise(0.035,1400,0.2); tone(120,0.07,'sine',0.18,-40); },
    shuffle(){ for(let i=0;i<9;i++) setTimeout(()=>noise(0.04,2400+(i%3)*500,0.11), i*55+(i>4?90:0)); },
    land(){ tone(180,0.16,'sine',0.3,-60); noise(0.05,350,0.12); },
    draw(){ tone(900,0.04,'sine',0.15); },
    damage(){ tone(170,0.16,'sawtooth',0.35,-100); noise(0.08,280,0.18); },
    heal(){ tone(523,0.1,'sine',0.22); tone(659,0.1,'sine',0.22); },
    attack(){ noise(0.08,2200,0.22); tone(360,0.08,'triangle',0.18,-80); },
    block(){ tone(200,0.07,'square',0.25); tone(110,0.1,'sine',0.18); },
    die(){ tone(150,0.35,'sawtooth',0.38,-90); noise(0.25,220,0.25); },
    turn(){ tone(523,0.08,'sine',0.18); tone(784,0.12,'sine',0.18); },
    win(){ [523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,0.14,'sine',0.28), i*110)); },
    lose(){ [392,330,262,196].forEach((f,i)=>setTimeout(()=>tone(f,0.16,'sine',0.28), i*140)); },
    mulligan(){ noise(0.22,1600,0.18); },
    error(){ tone(150,0.18,'square',0.28); },
    mana(){ tone(1050,0.035,'sine',0.1); },
    counter(){ tone(1180,0.045,'square',0.13); }
  };

  let lastClick=0;
  function markClick(){ lastClick=Date.now(); }
  function recentClick(){ return (Date.now()-lastClick)<220; }

  window.SFX = {
    play(n){ try{ (S[n]||S.click)(); }catch(e){} },
    setMuted(v){
      muted=!!v;
      try{ localStorage.setItem(LS_KEY, v?'1':'0'); }catch(e){}
      if(master) master.gain.value = muted?0:0.35;
      const b=document.getElementById('sfxToggle'); if(b) b.textContent = muted?'🔇':'🔊';
    },
    isMuted(){ return muted; }
  };

  // toggle button
  function makeToggle(){
    if(document.getElementById('sfxToggle')) return;
    const b=document.createElement('button');
    b.id='sfxToggle'; b.type='button'; b.textContent=muted?'🔇':'🔊';
    try { var _sl = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2); var _lb = _sl === 'en' ? 'Sound' : (_sl === 'fr' ? 'Son' : 'Sonido'); b.setAttribute('aria-label', _lb); b.title = _lb; } catch (e) { b.setAttribute('aria-label', 'Sonido'); }
    Object.assign(b.style,{position:'fixed',bottom:'14px',left:'14px',zIndex:999999,width:'34px',height:'34px',borderRadius:'50%',border:'1px solid rgba(255,255,255,.2)',background:'rgba(0,0,0,.6)',color:'#fff',cursor:'pointer',fontSize:'16px',lineHeight:'1',padding:'0'});
    b.addEventListener('click',e=>{e.stopPropagation(); window.SFX.setMuted(!muted);});
    (document.body||document.documentElement).appendChild(b);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', makeToggle, {once:true});
  else makeToggle();
  try { document.addEventListener('langchange', function(){ var b=document.getElementById('sfxToggle'); if(!b) return; var _sl=String((typeof LANG!=='undefined'&&LANG)||document.documentElement.lang||'es').slice(0,2); var _lb=_sl==='en'?'Sound':(_sl==='fr'?'Son':'Sonido'); b.setAttribute('aria-label', _lb); b.title=_lb; }); } catch(e) {}

  // observers
  let lastLife={you:0,ai:0}, lastHand=-1, lastAiHand=-1, lastYouBf=-1, lastYouLand=-1, lastAiBf=-1, lastOver=false, logSeen=0, lastTurnText='', lastMull=false;
  function readInt(el){ const v=parseInt((el&&el.textContent)||'0',10); return isNaN(v)?0:v; }
  function initBaseline(){
    try{
      lastLife.you=readInt(document.getElementById('jLifeYou'));
      lastLife.ai=readInt(document.getElementById('jLifeAi'));
      const hand=document.getElementById('jYouHand'); lastHand=hand?hand.children.length:-1;
      const ybf=document.getElementById('jYouBf'); lastYouBf=ybf?ybf.children.length:-1;
      const yl=document.getElementById('jYouLand'); lastYouLand=yl?yl.children.length:-1;
      const abf=document.getElementById('jAiBf'); lastAiBf=abf?abf.children.length:-1;
      const ah=document.getElementById('jAiHand'); lastAiHand=ah?ah.children.length:-1;
      const mull=document.getElementById('jMullOver'); lastMull=mull?isShown(mull):false;
      const over=document.getElementById('jOver'); lastOver=over?over.classList.contains('on'):false;
      const turn=document.getElementById('jTurn'); lastTurnText=turn?turn.textContent:'';
      const log=document.getElementById('jLog'); logSeen=log?log.querySelectorAll('.line').length:0;
    }catch(e){}
  }
  function checkLife(){
    const ly=document.getElementById('jLifeYou'), la=document.getElementById('jLifeAi');
    if(ly){
      const v=readInt(ly);
      if(lastLife.you && v<lastLife.you && !recentClick()) SFX.play('damage');
      else if(lastLife.you && v>lastLife.you && !recentClick()) SFX.play('heal');
      lastLife.you=v;
    }
    if(la){
      const v=readInt(la);
      if(lastLife.ai && v<lastLife.ai && !recentClick()) SFX.play('damage');
      else if(lastLife.ai && v>lastLife.ai && !recentClick()) SFX.play('heal');
      lastLife.ai=v;
    }
  }
  function checkHand(){
    const el=document.getElementById('jYouHand');
    if(el){ const n=el.children.length; if(lastHand>=0&&n>lastHand&&!recentClick()) SFX.play('draw'); lastHand=n; }
    const ah=document.getElementById('jAiHand');
    if(ah){ const n=ah.children.length; if(lastAiHand>=0&&n>lastAiHand&&!recentClick()) SFX.play('draw'); lastAiHand=n; }
  }
  function checkBf(){
    const ybf=document.getElementById('jYouBf'), yl=document.getElementById('jYouLand'), abf=document.getElementById('jAiBf');
    if(ybf){const n=ybf.children.length; if(lastYouBf>=0&&n>lastYouBf&&!recentClick()) SFX.play('card'); else if(lastYouBf>=0&&n<lastYouBf&&!recentClick()) SFX.play('die'); lastYouBf=n;}
    if(yl){const n=yl.children.length; if(lastYouLand>=0&&n>lastYouLand&&!recentClick()) SFX.play('land'); lastYouLand=n;}
    if(abf){const n=abf.children.length; if(lastAiBf>=0&&n>lastAiBf&&!recentClick()) SFX.play('card'); else if(lastAiBf>=0&&n<lastAiBf&&!recentClick()) SFX.play('die'); lastAiBf=n;}
  }
  function isShown(el){
    if(!el) return false;
    const cs=getComputedStyle(el);
    return cs.display!=='none' && cs.visibility!=='hidden' && el.getClientRects().length>0;
  }
  function checkMull(){
    const el=document.getElementById('jMullOver'); if(!el) return;
    const on=isShown(el);
    if(on&&!lastMull) SFX.play('mulligan');
    lastMull=on;
  }
  function checkOver(){
    const el=document.getElementById('jOver'); if(!el) return;
    const on=el.classList.contains('on');
    if(on && !lastOver){
      const txt=(el.textContent||'').toLowerCase();
      const ttl=((document.getElementById('jOverT')||{}).textContent||'').trim().toLowerCase();
      if(/^(tablas|draw|égalité)/.test(ttl)) { /* empate: sin jingle de victoria ni de derrota */ }
      else if(/gan|win|vict|ganado/.test(txt)) SFX.play('win'); else SFX.play('lose');
    }
    lastOver=on;
  }
  function checkTurn(){
    const el=document.getElementById('jTurn'); if(!el) return;
    const txt=el.textContent||'';
    if(txt && txt!==lastTurnText){ lastTurnText=txt; if(!recentClick()) SFX.play('turn'); }
  }
  function checkLog(){
    const el=document.getElementById('jLog'); if(!el) return;
    const n=el.querySelectorAll('.line').length;
    if(n>logSeen && !recentClick()){
      if(!checkLog._t){ checkLog._t=setTimeout(()=>{checkLog._t=null;},60); SFX.play('mana'); }
    }
    logSeen=n;
  }
  let tickTimer=null;
  function tick(){
    checkLife(); checkHand(); checkBf(); checkOver(); checkTurn(); checkLog(); checkMull();
  }
  function scheduleTick(){ if(tickTimer) return; tickTimer=setTimeout(()=>{tickTimer=null;tick();},40); }
  function start(){
    initBaseline();
    const targets=['jLifeYou','jLifeAi','jYouHand','jAiHand','jYouBf','jYouLand','jAiBf','jOver','jLog','jTurn','jMullOver'].map(id=>document.getElementById(id)).filter(Boolean);
    const obs=new MutationObserver(scheduleTick);
    targets.forEach(el=>{ try{ obs.observe(el,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']}); }catch(e){} });
    try{ obs.observe(document.body,{childList:true,subtree:false}); }catch(e){}
    tick();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();

  // global click sounds
  document.addEventListener('click',e=>{
    markClick();
    const t=e.target; if(!t) return;
    if(t.closest('.bcard,.hcard,.pack')){ SFX.play('card'); return; }
    if(t.closest('button,select,[role=button],.btn')){ SFX.play('click'); return; }
  }, true);

  // mulligan detection via log keyword (soft)
})();
