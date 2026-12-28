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
  const board=P=>P.bf.filter(x=>!x.card.land).map(x=>x.card.name+'#'+x.id+(x.card.creature?' '+pwOf(x)+'/'+Math.max(0,(x.tou||0)+(x.b||0)+(x.ctr||0)-(x.mctr||0)):'')+(x.tapped?' girada':'')+(x.ctr?' ctr'+x.ctr:'')).join(', ')||'-';
  const state=()=>'mesa tú: '+board(G.you)+' | mesa IA: '+board(G.ai)+' | cementerio tú: '+(G.you.gy.join(', ')||'-')+' | cementerio IA: '+(G.ai.gy.join(', ')||'-')+' | exilio: '+[...(G.you.exile||[]),...(G.ai.exile||[])].join(', ');
  const targets=ch=>[...new Set(ch.map(c=>(c.match(/(?:Tú|IA): (.+? #\d+)/)||[])[1]).filter(Boolean))].join(', ')||'ninguno detectado';
  function record(card,effect,how,run){
    let before; try{before=snap()}catch(e){return run()}
    let failed='';
    try{return run()}
    catch(e){failed=e.message;throw e}
    finally{try{
      const changes=diff(before,snap());
      LOG.push({turno:G.turnNo,carta:(card&&card.name)||'?',origen:how,texto_de_la_carta:text(card),texto_que_leyo_el_simulador:effect,cambios:changes,error:failed});
      if(LOG.length>500)LOG.shift(); paint();
      const e=LOG[LOG.length-1];e.objetivos=targets(changes);e.estado=state();
      if(!changes.length)setTimeout(()=>{try{e.cambios=diff(before,snap());e.tardio=true;e.objetivos=targets(e.cambios);e.estado=state();paint()}catch(_){}},900);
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
  function byName(n){return n?deckCard(n,G.you.deck)||deckCard(n,G.ai.deck):null}
  function lookup(el){
    const d=el.dataset;
    if(d.perm){for(const P of [G.you,G.ai]){const x=P.bf.find(v=>String(v.id)===d.perm);if(x)return x.card}}
    if(d.cmdland!==undefined){const l=(G.you.cmdLands||[])[+d.cmdland];return l&&l.card}
    if(d.nm)return byName(d.nm);
    const top=a=>byName(a&&a[a.length-1]);
    const pile={jMyCmd:()=>G.you.cmd&&byName(G.you.cmd.name),jAiCmd:()=>G.ai.cmd&&byName(G.ai.cmd.name),jMyGy:()=>top(G.you.gy),jAiGy:()=>top(G.ai.gy),jMyEx:()=>top(G.you.exile),jAiEx:()=>top(G.ai.exile)}[el.id];
    if(pile)return pile();
    if(el.tagName==='IMG'){
      /* heraldo, pila y demás imágenes: se reconocen por su ilustración */
      for(const P of [G.you,G.ai]){
        const names=[P.cmd&&P.cmd.name,...P.hand,...P.gy,...(P.exile||[]),...P.bf.map(x=>x.card.name)].filter(Boolean);
        for(const n of names){const c=byName(n);if(c&&[cardImg(c),c.sm,c.img,locSmall(c)].includes(el.getAttribute('src')))return c}
      }
    }
    if(el.tagName==='IMG'&&el.closest('#jCmd'))return G.you.cmd&&byName(G.you.cmd.name);
    return null;
  }
  const ZONES='.bcard,.hcard,.jcmdland,.pmini,[data-nm]';
  /* primero la carta que contiene la imagen; la imagen suelta solo si no hay carta */
  const zone=t=>t&&t.closest&&(t.closest(ZONES)||t.closest('img'));
  document.addEventListener('pointerover',e=>{
    const el=e.target.closest&&document.body.classList.contains('playing')&&!e.target.closest('#hxTip')&&zone(e.target);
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
    /* fija y centrada: arriba para cartas de la mitad inferior, abajo para las de la superior */
    const r=el.getBoundingClientRect(),low=r.top+r.height/2>innerHeight/2;
    tip.style.left='50%';tip.style.transform='translateX(-50%)';
    tip.style.top=low?'8px':'auto';tip.style.bottom=low?'auto':'8px';
  });
  document.addEventListener('pointerout',e=>{const el=e.target.closest&&zone(e.target);if(el&&!el.contains(e.relatedTarget))tip.hidden=true});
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
  const ERR=[];addEventListener('error',e=>ERR.push(e.message));
  function report(){
    const L=['REGISTRO DE PARTIDA HERALD · '+new Date().toLocaleString(),
      'Turno '+G.turnNo+' · vida tú '+G.you.life+' · vida IA '+G.ai.life,'','== Partida =='];
    (G.log||[]).forEach(x=>L.push(String(x.t||x).replace(/<[^>]+>/g,'')));
    L.push('','== Efectos resueltos ==');
    LOG.forEach(e=>L.push('T'+e.turno+' '+e.carta+' | leyó: '+e.texto_que_leyo_el_simulador+' | hizo: '+(e.cambios.join('; ')||'SIN CAMBIOS')+(e.tardio&&e.cambios.length?' (tardío: puede incluir otras acciones)':'')+(e.error?' | ERROR '+e.error:'')+' | afectados: '+e.objetivos+'\n    '+e.estado));
    const seen=new Map();LOG.forEach(e=>seen.set(e.carta,e.texto_de_la_carta));
    L.push('','== Texto de las cartas ==');seen.forEach((t,n)=>L.push(n+': '+t.replace(/\n/g,' / ')));
    if(ERR.length)L.push('','== Errores ==',...ERR);
    return L.join('\n');
  }
  const copy=document.createElement('button');copy.id='hxCopy';copy.className='btn';copy.textContent='Copiar registro de partida';copy.hidden=true;document.body.append(copy);
  copy.onclick=async()=>{
    const txt=report();
    try{await navigator.clipboard.writeText(txt);copy.textContent='Registro copiado'}
    catch(e){const a=document.createElement('textarea');a.id='hxText';a.value=txt;document.body.append(a);a.select();
      if(document.execCommand('copy')){a.remove();copy.textContent='Registro copiado'}else copy.textContent='Pulsa Ctrl+C para copiarlo'}
  };
  let over=false;
  setInterval(()=>{let o=false;try{o=!!G.over&&!!G.you}catch(e){}
    if(o===over)return;over=o;copy.hidden=!o;copy.textContent='Copiar registro de partida';
    if(!o){LOG.length=0;ERR.length=0;const a=document.getElementById('hxText');if(a)a.remove()}},600);
  const start=()=>setTimeout(()=>{install();anim()},900);
  if(document.readyState==='complete')start();else addEventListener('load',start);
})();
