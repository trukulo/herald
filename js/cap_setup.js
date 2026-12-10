/* Heraldo (3 dic 2026): unica pantalla de preparacion. Primero se elige la
   coleccion (los cinco sobres de 20 guardados en la IndexedDB `captain_tcg_db`,
   capa `cap-gen`, o un mazo de 40 ya mezclado) y despues dos de sus colores; el
   mazo son esos dos sobres. Al confirmar deja el par en window.__capDeckPair y
   pulsa #jStart. Lee tambien los mazos de 20 de herald.html para no perder nada
   de lo que ya hubiera guardado. */
(function(){
  if(typeof FORMAT==='undefined'||FORMAT!=='captain')return;
  var COLORS=['W','U','B','R','G'], made=false, EXT=null, cols=[], picked=null, defCap=null, fullDeck=null;
  var pool=null, poolSet='', poolName='';
  /* El editor y el generador de Herald guardan en `herald_tcg_db`; en el
     tablero unificado la base sigue siendo `captain_tcg_db`. */
  var IDB_NAME=(window.__CAPTAIN_ONLY===true)?'herald_tcg_db':'captain_tcg_db';
  function el(id){return document.getElementById(id)}
  /* el idioma de herald.html manda al entrar */
  try{
    var L=localStorage.getItem('heraldo:lang')||localStorage.getItem('captain_lang');
    if(L&&typeof setLang==='function'){
      var cur=String(document.documentElement.lang||'').slice(0,2).toLowerCase();
      if(cur!==String(L).slice(0,2).toLowerCase())setLang(L);
    }
  }catch(e){}
  function decks40(){try{return (state.packs||[]).filter(function(p){return p&&Array.isArray(p.cards)&&!!p.commander&&(p.cards.length===40||p.cards.length===39)})}catch(e){return[]}}
  function idbOpen(){
    return new Promise(function(res,rej){
      try{
        var req=indexedDB.open(IDB_NAME,1);
        req.onupgradeneeded=function(e){var db=e.target.result;if(!db.objectStoreNames.contains('kv'))db.createObjectStore('kv')};
        req.onsuccess=function(e){res(e.target.result)};
        req.onerror=function(e){rej(e.target.error||e)};
      }catch(e){rej(e)}
    });
  }
  function idbGet(key){
    return idbOpen().then(function(db){
      return new Promise(function(res,rej){
        try{
          var r=db.transaction('kv','readonly').objectStore('kv').get(key);
          r.onsuccess=function(){res(r.result)};
          r.onerror=function(){rej(r.error)};
        }catch(e){rej(e)}
      });
    });
  }
  function names(cards){return (cards||[]).map(function(x){return (x&&x.name)||String(x)}).filter(Boolean)}
  /* Las colecciones nuevas guardan la ficha completa. Al preparar la partida se
     vuelca en `CARD` para que sagas y planeswalkers conserven texto y lealtad
     incluso en otro navegador o tras vaciar la caché de cartas. */
  function hydrate(cards){
    (cards||[]).forEach(function(c){
      if(!c||typeof c!=='object'||!c.name)return;
      if(!Object.prototype.hasOwnProperty.call(c,'oracle_text')&&c.loyalty==null)return;
      if(typeof window.normCard!=='function')return;
      var have=(typeof cardOfSafe==='function')?cardOfSafe(c.name):null;
      var raw=Object.assign({},c);
      if(have&&!have.stub){
        if(!raw.image_uris&&!raw.img&&have.img)raw.image_uris={normal:have.img,small:have.sm||have.img};
        if(raw.type_line==null)raw.type_line=have.type;
        if(raw.oracle_text==null)raw.oracle_text=have.oracle;
        if(raw.color_identity==null)raw.color_identity=have.ci;
        if(raw.mana_cost==null)raw.mana_cost=have.mana;
        if(raw.power==null&&have.pow!=null)raw.power=have.pow;
        if(raw.toughness==null&&have.tou!=null)raw.toughness=have.tou;
        if(raw.keywords==null)raw.keywords=have.kw;
        if(raw.loyalty==null&&have.loyalty!=null)raw.loyalty=have.loyalty;
        if(raw.rarity==null)raw.rarity=have.rarity;
        if(raw.set==null)raw.set=have.set;
      }
      try{window.normCard(raw)}catch(e){}
    });
  }
  /* colecciones (5 sobres) y mazos de 40, sin copiarlos al almacen de aqui */
  function loadExt(){
    if(EXT)return Promise.resolve(EXT);
    var out=[];
    return idbGet('collections').then(function(arr){
      (Array.isArray(arr)?arr:[]).forEach(function(c,ci){
        var setCode=String(c.set||'').toLowerCase();
        if(!c||setCode==='plst'||setCode==='sld')return; /* The List y Secret Lair no valen */
        /* Heraldo solo juega expansiones principales (premier sets). */
        if(typeof window.__heraldIsPremier==='function'&&!window.__heraldIsPremier(setCode))return;
        var all=(c&&c.packs)||{},packs={},total=0,colors=[];
        COLORS.forEach(function(col){
          hydrate(all[col]);
          var cs=names(all[col]);
          if(cs.length){packs[col]=cs;total+=cs.length;colors.push(col)}
        });
        if(total)out.push({id:'idb:'+ci,kind:'collection',name:(c.name||'Colección'),
          set:String(c.set||'').toLowerCase(),packs:packs,colors:colors,total:total});
      });
      return idbGet('decks');
    }).then(function(dk){
      (Array.isArray(dk)?dk:[]).forEach(function(d,di){
        hydrate(d&&d.cards);
        var cs=names(d&&d.cards);
        if(cs.length===20)out.push({id:'idbdeck:'+di,kind:'deck',name:(d.name||'Mazo'),cards:cs,colors:(d.color?[d.color]:[])});
      });
      EXT=out;return out;
    }).catch(function(){EXT=[];return EXT});
  }
  function colorName(c){return t('color.'+c)}
  function uniqueCreatures(cards){
    var seen={},out=[];
    (cards||[]).forEach(function(n){
      var c=cardOfSafe(n)||{};
      if(!c.creature||c.land)return;
      if(seen[n])return;seen[n]=1;out.push({name:n,cmc:c.cmc||0,legendary:!!c.legendary});
    });
    return out.sort(function(a,b){return (b.legendary?1:0)-(a.legendary?1:0)||b.cmc-a.cmc||a.name.localeCompare(b.name)});
  }
  function buildUI(){
    made=true;
    var opts=COLORS.map(function(c){return '<option value="'+c+'">'+colorName(c)+'</option>'}).join('');
    document.body.insertAdjacentHTML('beforeend',
      '<div id="cpsOver" role="dialog" aria-modal="true" aria-labelledby="cpsTitle">'
      +'<div class="cps-card">'
      +'<h2 id="cpsTitle"></h2><p class="cps-sub" id="cpsSub"></p>'
      +'<div id="cpsStep1">'
      +'<div class="cps-row"><label><span id="cpsAL"></span><select id="cpsA"></select></label></div>'
      +'<div class="cps-note" id="cpsNote" style="display:none"></div>'
      +'<div class="cps-mode" id="cpsColL"></div>'
      +'<div class="cps-modes">'
      +'<label class="cps-rad"><input type="radio" name="cpsMode" value="random" checked><span id="cpsRandL"></span></label>'
      +'<label class="cps-rad"><input type="radio" name="cpsMode" value="colors"><span id="cpsPickL"></span></label>'
      +'</div>'
      +'<div class="cps-colors on" id="cpsColorRow">'
      +'<label><span id="cpsC1L"></span><select id="cpsC1">'+opts+'</select></label>'
      +'<label><span id="cpsC2L"></span><select id="cpsC2">'+opts+'</select></label>'
      +'</div>'
      +'<div class="cps-actions"><button type="button" class="btn" id="cpsNext"></button>'
      +'<button type="button" class="btn sec" id="cpsBack1"></button>'
      +'<span class="mu sm" id="cpsStatus"></span></div>'
      +'</div>'
      +'<div id="cpsStep2" style="display:none">'
      +'<div class="cps-count mu sm" id="cpsCount"></div>'
      +'<div class="cps-list" id="cpsList" role="listbox"></div>'
      +'<div class="cps-actions"><button type="button" class="btn" id="cpsGo"></button>'
      +'<button type="button" class="btn sec" id="cpsBack2"></button>'
      +'<span class="mu sm" id="cpsStatus2"></span></div>'
      +'</div>'
      +'</div></div>');
    el('cpsNext').onclick=next; el('cpsBack1').onclick=back;
    el('cpsBack2').onclick=function(){showStep(1)}; el('cpsGo').onclick=go;
    el('cpsA').onchange=function(){fillColors();syncNote()};
    Array.prototype.forEach.call(document.querySelectorAll('input[name="cpsMode"]'),function(r){r.onchange=syncMode});
    el('cpsOver').addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();back()}});
    syncMode();
  }
  function texts(){
    el('cpsTitle').textContent=t('cps.title');
    el('cpsSub').textContent=t('cps.sub')+' '+t('cps.rival');
    el('cpsAL').textContent=t('cps.collection'); el('cpsColL').textContent=t('cps.colors');
    el('cpsRandL').textContent=t('cps.colRandom'); el('cpsPickL').textContent=t('cps.colPick');
    el('cpsC1L').textContent=t('cps.c1'); el('cpsC2L').textContent=t('cps.c2');
    el('cpsNext').textContent=t('cps.next'); el('cpsBack1').textContent=t('cps.back');
    el('cpsBack2').textContent=t('cps.back'); el('cpsGo').textContent=t('cps.capGo');
    el('cpsStatus').textContent=''; el('cpsStatus2').textContent='';
  }
  function syncMode(){
    var m=document.querySelector('input[name="cpsMode"]:checked');
    var pick=!!m&&m.value==='colors';
    var full=isFullSel(el('cpsA')&&el('cpsA').value);
    el('cpsC1').disabled=!pick||full; el('cpsC2').disabled=!pick||full;
    el('cpsColorRow').classList.toggle('on',!full);
    if(!pick&&!full)randomizeColors();
  }
  function isFullSel(v){return String(v||'').indexOf('deck:')===0}
  function currentCollection(){
    var v=String((el('cpsA')&&el('cpsA').value)||'');
    if(!v||v==='gen')return null;
    return (EXT||[]).filter(function(o){return o.id===v})[0]||null;
  }
  function collectionColors(){
    var c=currentCollection();
    return (c&&c.colors&&c.colors.length)?c.colors.slice():COLORS.slice();
  }
  function fillColors(){
    var colors=collectionColors();
    [el('cpsC1'),el('cpsC2')].forEach(function(sel){
      if(!sel)return;
      var keep=sel.value;
      sel.innerHTML=colors.map(function(c){return '<option value="'+c+'">'+colorName(c)+'</option>'}).join('');
      sel.value=colors.indexOf(keep)>=0?keep:colors[0];
    });
    if(el('cpsC1').value===el('cpsC2').value){
      el('cpsC2').value=colors[1]||colors[0];
    }
    syncMode();
  }
  function randomizeColors(){
    var colors=collectionColors();
    if(colors.length<2)return;
    var a=colors[Math.floor(Math.random()*colors.length)],b=a;
    while(b===a)b=colors[Math.floor(Math.random()*colors.length)];
    el('cpsC1').value=a; el('cpsC2').value=b;
  }
  function syncNote(){
    var col=currentCollection();
    var full=isFullSel(el('cpsA').value);
    el('cpsNote').style.display=full?'':'none';
    el('cpsNote').textContent=full?t('cps.fullDeck'):'';
    syncMode();
    if(col&&col.kind==='collection'&&el('cpsStatus')){
      el('cpsStatus').textContent=col.name+' · '+col.colors.map(colorName).join(' · ');
    }
  }
  function fillCollections(){
    var out='<option value="gen">'+t('cps.random')+'</option>';
    (EXT||[]).filter(function(x){return x.kind==='collection'}).forEach(function(x){
      out+='<option value="'+esc(x.id)+'">'+esc(x.name)+' · '+x.colors.length+' '+t('cps.colors').toLowerCase()+'</option>';
    });
    decks40().forEach(function(p){
      out+='<option value="deck:'+esc(String(p.id))+'">'+t('cps.full')+' · '+esc(packName(p))+'</option>';
    });
    el('cpsA').innerHTML=out;
    fillColors();
    syncNote();
    if(!(EXT||[]).length)el('cpsStatus').textContent=t('cps.empty');
  }
  function showStep(n){
    el('cpsStep1').style.display=n===1?'':'none';
    el('cpsStep2').style.display=n===2?'':'none';
  }
  function genPack(col,set){
    var sc=String(set||'fdn').toLowerCase();
    return window.fdnBuild(col,20,sc).then(function(g){return {cards:(g.cards||[]).slice(),colors:[col],set:sc}});
  }
  function packSet(p){return String((p&&(p.sets||p.set))||'').toLowerCase()}
  function randomColor(avoid){
    var free=COLORS.filter(function(c){return !avoid||avoid.indexOf(c)<0});
    var list=free.length?free:COLORS;
    return list[Math.floor(Math.random()*list.length)];
  }
  function fromDeck(p){
    var cards=(p.cards||[]).slice();
    if(p.commander&&cards.indexOf(p.commander)<0)cards.push(p.commander);
    return {cards:cards,colors:(p.identity||[]).slice(),full:true,cap:p.commander||null,name:packName(p),set:packSet(p)};
  }
  function fromCollection(col,c1,c2){
    var a=(col.packs&&col.packs[c1])||[],b=(col.packs&&col.packs[c2])||[];
    return {cards:a.concat(b),colors:[c1,c2],set:col.set||'',name:col.name||''};
  }
  async function next(){
    var st=el('cpsStatus'), btn=el('cpsNext');
    var sel=String(el('cpsA').value||'');
    btn.disabled=true; st.textContent=t('cps.prep');
    try{
      var A=null;
      if(isFullSel(sel)){
        var id=sel.slice(5);
        var d=decks40().filter(function(x){return String(x.id)===id})[0];
        if(!d)throw new Error(t('cps.err',{e:'mazo'}));
        A=fromDeck(d);
      }else if(sel&&sel!=='gen'){
        var col=currentCollection();
        if(!col||col.kind!=='collection')A=null;
        else{
          var c1=el('cpsC1').value,c2=el('cpsC2').value;
          if(c1===c2)throw new Error(t('cms.same'));
          if(!col.packs[c1]||!col.packs[c2])throw new Error(t('cps.missingColors'));
          A=fromCollection(col,c1,c2);
        }
      }
      if(!A){
        /* coleccion al azar: dos sobres nuevos del mismo set (FDN por defecto) */
        var cc=collectionColors();
        var a=el('cpsC1').value,b=el('cpsC2').value;
        if(cc.indexOf(a)<0)a=randomColor([]);
        if(cc.indexOf(b)<0||b===a)b=randomColor([a]);
        var pa=await genPack(a,'fdn'), pb=await genPack(b,'fdn');
        A={cards:pa.cards.concat(pb.cards),colors:[a,b],set:'fdn',name:''};
      }
      pool=(A.cards||[]).slice();
      cols=(A.colors||[]).slice();
      poolSet=A.set||'';
      poolName=A.name||'';
      fullDeck=A.full?A.name:null; defCap=A.cap||null;
      var cre=uniqueCreatures(pool);
      if(!cre.length)throw new Error(t('cps.capNone'));
      picked=(defCap&&cre.some(function(x){return x.name===defCap}))?defCap:cre[0].name;
      el('cpsCount').textContent=t('cps.count',{n:cre.length})+(fullDeck?' · '+fullDeck:'')+(poolName?' · '+poolName:'');
      el('cpsList').innerHTML=cre.map(function(x){
        return '<button type="button" class="cps-cap'+(x.name===picked?' on':'')+'" data-nm="'+esc(x.name)+'">'
          +'<span class="nm">'+esc(cardName(cardOf(x.name)||{name:x.name}))+'</span>'
          +'<span class="mu xs">'+(x.legendary?t('cm.an.cmdT')+' · ':'')+'CMC '+(x.cmc||0)+'</span></button>';
      }).join('');
      Array.prototype.forEach.call(el('cpsList').querySelectorAll('.cps-cap'),function(b){
        b.onclick=function(){
          picked=b.getAttribute('data-nm');
          Array.prototype.forEach.call(el('cpsList').querySelectorAll('.cps-cap'),function(o){o.classList.remove('on')});
          b.classList.add('on');
        };
      });
      st.textContent='';
      showStep(2);
      el('cpsGo').focus();
    }catch(e){
      console.error('heraldo setup',e);
      st.textContent=t('cps.err',{e:(e&&e.message)||e});
    }finally{btn.disabled=false}
  }
  function autoCaptain(cards){
    var cre=uniqueCreatures(cards);
    return cre.length?cre[0].name:(cards[0]||'');
  }
  async function go(){
    var st=el('cpsStatus2'), btn=el('cpsGo');
    btn.disabled=true; st.textContent=t('cps.prep');
    try{
      var cap=picked||autoCaptain(pool);
      var body=(pool||[]).length-((pool||[]).indexOf(cap)>=0?1:0);
      if(body!==39){st.textContent=t('cps.badSize',{c:body});btn.disabled=false;return}
      /* el set de la coleccion manda; el rival juega con el mismo set */
      var sc=String(poolSet||'fdn').toLowerCase();
      var fromCol=sc!=='fdn';
      var name=poolName||('Heraldo '+cols.join(''));
      var deck={id:'cap_you_'+Date.now(),name:name,cards:pool.slice(),
        captain:cap,commander:cap,identity:cols.slice(),sets:sc.toUpperCase(),
        source:fromCol?'collection':'fdn',basicArt:{},basicArtLang:''};
      var a=await genPack(randomColor([]),sc);
      var b=await genPack(randomColor(a.colors),sc);
      var ocards=(a.cards||[]).concat(b.cards||[]);
      var ocol=a.colors.concat(b.colors);
      var ocap=autoCaptain(ocards);
      var opp={id:'cap_ai_'+Date.now(),name:poolName?poolName+' · IA':'Heraldo '+ocol.join(''),cards:ocards,
        captain:ocap,commander:ocap,identity:ocol,sets:sc.toUpperCase(),
        source:fromCol?'collection':'fdn',basicArt:{},basicArtLang:''};
      window.__capLast={mine:deck,opp:opp};
      window.__capDeckPair={mine:deck,opp:opp};
      st.textContent='';
      el('cpsOver').classList.remove('on');
      el('jStart').click();
    }catch(e){
      console.error('heraldo start',e);
      st.textContent=t('cps.err',{e:(e&&e.message)||e});
    }finally{btn.disabled=false}
  }
  function back(){
    /* ya no hay pagina aparte: sin portal (paquete) se cierra el panel */
    if(window.__CAPTAIN_ONLY){el('cpsOver').classList.remove('on');return}
    location.href='index.html';
  }
  function open(){
    if(!made)buildUI();
    texts(); showStep(1);
    el('cpsOver').classList.add('on');
    el('cpsStatus').textContent=t('cps.loading');
    loadExt().then(function(){fillCollections();el('cpsStatus').textContent='';try{el('cpsNext').focus()}catch(e){}});
  }
  /* API para la capa cap-pro (encuentro Pro bo3) */
  window.__capApi={gen:genPack,cap:autoCaptain,
    close:function(){el('cpsOver').classList.remove('on')},
    start:function(m,o){window.__capDeckPair={mine:m,opp:o};el('cpsOver').classList.remove('on');el('jStart').click();}};
  /* el generador (capa cap-gen) avisa al guardar: la lista de colecciones se relee */
  window.__capSetup={resetExt:function(){EXT=null},decks:decks40};
  var start=el('jStart'), base=start.onclick;
  start.onclick=function(ev){
    /* la Forja (play_bridge) manda su propio mazo en ?d=: no abrir la pantalla */
    try{if(new URLSearchParams(location.search).get('d'))return false}catch(e){}
    if(window.__capDeckPair)return base.call(this,ev);
    open(); return false;
  };
})();
