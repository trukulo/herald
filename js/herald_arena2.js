/* Mesa estilo Arena: ficha al pasar el ratón, registro de efectos y animaciones */
(function(){
  const LOG=[], calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const h=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const text=c=>String((c&&c.oracle)||'');
  const lines=c=>text(c).split(/\n+/).map(s=>s.trim()).filter(Boolean);

  /* ---- registro: qué dice la carta y qué cambió de verdad en el juego ---- */
  function snap(){
    const s={};
    [['Tú',G.you],['IA',G.ai]].forEach(([n,P])=>{
      if(!P)return;
      s[n+': vida']=P.life; s[n+': cartas en mano']=P.hand.length; s[n+': cartas en cementerio']=P.gy.length;
      s[n+': cartas en biblioteca']=(P.lib||[]).length;
      P.bf.forEach(x=>{const k=n+': '+x.card.name+' #'+x.id;
        s[k]='en mesa';s[k+' contadores']=x.ctr||0;s[k+' modificador']=(x.a||0)+'/'+(x.b||0);s[k+' girada']=!!x.tapped;s[k+' daño']=x.dmg||0});
    });
    return s;
  }
  function diff(a,b){
    return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>a[k]!==b[k])
      .filter(k=>(k in a&&k in b)||/#\d+$/.test(k))
      .map(k=>!(k in a)?k+' entra':!(k in b)?k+' sale':k+': '+a[k]+' → '+b[k]);
  }
  function record(card,effect,how,run){
    let before; try{before=snap()}catch(e){return run()}
    let failed='';
    try{return run()}
    catch(e){failed=e.message;throw e}
    finally{try{
      const changes=diff(before,snap());
      LOG.push({turno:G.turnNo,carta:(card&&card.name)||'?',origen:how,texto_de_la_carta:text(card),texto_que_leyo_el_simulador:effect,cambios:changes,error:failed});
      if(LOG.length>500)LOG.shift(); paint();
    }catch(e){}}
  }
  function install(){
    const base=applySpell;
    applySpell=function(P,card,srcName){
      const full=(card&&card.name&&deckCard(card.name,P.deck))||card;
      return record(full,text(card),srcName||'hechizo',()=>base.apply(this,arguments));
    };
  }

  /* ---- panel del registro ---- */
  const btn=document.createElement('button');btn.id='hxBtn';btn.className='btn sec sm';btn.textContent='Registro de efectos';
  const panel=document.createElement('div');panel.id='hxLog';panel.hidden=true;
  function paint(){
    if(panel.hidden)return;
    panel.innerHTML='<button class="btn sec sm" id="hxSave">Descargar registro</button>'+
      (LOG.length?LOG.slice(-60).reverse().map(e=>`<div><b>T${h(e.turno)} · ${h(e.carta)}</b><br>Leyó: ${h(e.texto_que_leyo_el_simulador)||'(nada)'}<br>${e.cambios.length?'Hizo: '+h(e.cambios.join('; ')):'<span class="no">Sin cambios detectados: revisar</span>'}${e.error?'<br><span class="no">Error: '+h(e.error)+'</span>':''}</div>`).join(''):'<div>Aún no se ha resuelto ningún efecto.</div>');
    panel.querySelector('#hxSave').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(LOG,null,2)],{type:'application/json'}));a.download='registro_efectos.json';a.click()};
  }
  btn.onclick=()=>{panel.hidden=!panel.hidden;paint()};
  document.body.append(btn,panel);

  /* ---- ficha al pasar el ratón ---- */
  const KW=[['flying','Vuela','Solo pueden bloquearla criaturas que vuelen o tengan alcance.'],['trample','Arrolla','El daño de combate sobrante pasa al jugador.'],['deathtouch','Toque mortal','Cualquier daño que haga a una criatura es letal.'],['lifelink','Vínculo vital','El daño que hace te suma esas vidas.'],['vigilance','Vigilancia','No se gira al atacar.'],['haste','Prisa','Puede atacar y usar {T} el turno en que entra.'],['reach','Alcance','Puede bloquear criaturas que vuelan.'],['first strike','Daña primero','Hace su daño de combate antes.'],['double strike','Daña dos veces','Hace daño primero y en el paso normal.'],['menace','Amenaza','Hacen falta dos o más criaturas para bloquearla.'],['hexproof','Antimaleficio','Tus rivales no pueden hacerla objetivo.'],['indestructible','Indestructible','El daño y «destruir» no la matan.'],['flash','Destello','Puedes lanzarla en cualquier momento que podrías lanzar un instantáneo.'],['ward','Rebatir','Quien la haga objetivo debe pagar el coste o pierde ese hechizo o habilidad.']];
  const tip=document.createElement('div');tip.id='hxTip';tip.hidden=true;document.body.append(tip);
  function lookup(el){
    if(el.dataset.perm){for(const P of [G.you,G.ai]){const x=P.bf.find(v=>String(v.id)===el.dataset.perm);if(x)return x.card}}
    const n=el.dataset.nm;return n?deckCard(n,G.you.deck):null;
  }
  document.addEventListener('pointerover',e=>{
    const el=e.target.closest&&e.target.closest('#jTable .bcard,#jTable .hcard');
    if(!el||e.pointerType==='touch'){tip.hidden=true;return}
    let c;try{c=lookup(el)}catch(_){}
    if(!c){tip.hidden=true;return}
    let img='';try{img=cardImg(c)}catch(_){}
    const seen=LOG.filter(x=>x.carta===c.name&&x.cambios.length);
    const t=text(c).toLowerCase()+' '+(c.kw||[]).join(' ').toLowerCase();
    const kw=KW.filter(k=>new RegExp('\\b'+k[0]+'\\b').test(t));
    tip.innerHTML=(img?`<img src="${h(img)}" alt="">`:'')+'<div class="side">'+
      kw.map(k=>`<p><b>${k[1]}</b><br>${k[2]}</p>`).join('')+
      (img?'':`<b>${h(cardName(c))}</b>`)+lines(c).map(l=>`<p>${h(l)}</p>`).join('')+
      (seen.length?`<small class="ok">El simulador aplicó: ${h(seen[seen.length-1].cambios.join('; '))}</small>`:'<small>Sin efectos registrados todavía.</small>')+'</div>';
    tip.hidden=false;
    /* siempre en el lado contrario a la carta, para no taparla */
    const place=()=>{const r=el.getBoundingClientRect(),w=tip.offsetWidth,H=tip.offsetHeight;
      const left=r.left+r.width/2<innerWidth/2?Math.min(innerWidth-w-12,innerWidth*.8-w):Math.min(140,innerWidth-w-8);
      tip.style.left=Math.max(8,left)+'px';
      tip.style.top=(r.top>H+80?70:r.top+r.height/2<innerHeight/2?Math.max(8,innerHeight-H-12):70)+'px';};
    place();const i=tip.querySelector('img');if(i)i.onload=place;
  });
  document.addEventListener('pointerout',e=>{const el=e.target.closest&&e.target.closest('.bcard,.hcard');if(el&&!el.contains(e.relatedTarget))tip.hidden=true});
  document.addEventListener('pointerdown',()=>{tip.hidden=true});

  /* ---- animaciones: entrada de cartas y cambios de vida ---- */
  function anim(){
    if(calm)return;
    ['jYouBf','jAiBf','jYouLand','jAiLand'].forEach(id=>{const z=document.getElementById(id);if(!z)return;
      new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.dataset&&n.dataset.perm)n.animate([{opacity:0,translate:'0 -30px',scale:1.25},{opacity:1,translate:'0 0',scale:1}],{duration:260,easing:'cubic-bezier(.2,.8,.3,1)'})}))).observe(z,{childList:true});
    });
    ['jLifeYou','jLifeAi'].forEach(id=>{const el=document.getElementById(id);if(!el)return;let last=parseInt(el.textContent,10);
      new MutationObserver(()=>{const v=parseInt(el.textContent,10),d=v-last;last=v;if(!d||isNaN(d))return;
        const r=el.getBoundingClientRect(),f=document.createElement('span');f.className='hxNum';f.textContent=(d>0?'+':'')+d;f.style.cssText=`left:${r.left}px;top:${r.top}px;color:${d>0?'#7ee29a':'#ff6b5e'}`;document.body.append(f);
        f.animate([{translate:'0 0',opacity:1},{translate:'0 -46px',opacity:0}],{duration:800,easing:'ease-out'}).onfinish=()=>f.remove();
        el.animate([{scale:1},{scale:1.3},{scale:1}],{duration:280});
      }).observe(el,{childList:true,characterData:true,subtree:true});
    });
  }
  const start=()=>setTimeout(()=>{install();anim()},900);
  if(document.readyState==='complete')start();else addEventListener('load',start);
})();
