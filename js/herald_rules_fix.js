/* Herald · arreglos de reglas (primera pasada).
   1. El heraldo/comandante no se queda duplicado en cementerio o exilio: vuelve a la zona de mando.
   2. Descarte a 7 cartas al final del turno (la IA descarta sola; tú eliges).
   3. Regla de legendarios: se conserva la mejor copia y la otra "muere" de verdad (con sus disparos).
   4. Los atacantes se giran al declarar el ataque, no al resolverlo.
   5. Efectos "hasta final de turno" (bonos y palabras clave temporales) se limpian al empezar cada turno,
      también los de la IA; antes las palabras clave temporales se quedaban para siempre. */
(function(){
  'use strict';
  var MAX_HAND=7;
  function ok(){return typeof G!=='undefined'&&G&&G.you}
  function lang(){try{return (typeof LANG!=='undefined'&&LANG)||document.documentElement.lang||'es'}catch(e){return 'es'}}
  var ES=lang().slice(0,2)==='es';
  var FR=lang().slice(0,2)==='fr';
  function seats(){return (G.seats&&G.seats.length)?G.seats:[G.you,G.ai]}
  function say(txt,P){try{logLine(txt,P===G.you?'you':'ai')}catch(e){}}
  function nameOf(n){try{var c=cardOfSafe(n);return c?cardName(c):n}catch(e){return n}}

  /* ---------- 1 · el comandante no se duplica ---------- */
  function sweepCmd(){
    if(!ok())return;
    seats().forEach(function(P){
      if(!P||!P.cmd||!P.cmd.name)return;
      var n=P.cmd.name;
      /* Solo si el heraldo ya no está en el campo (CR 903.3c): mientras esté,
         una entrada con su nombre es de una copia, y esa copia sí se queda en
         el cementerio. Se quita como mucho una, la última. */
      if((P.bf||[]).some(function(x){return x&&x._cmd}))return;
      [P.gy,P.exile].forEach(function(arr){
        if(!Array.isArray(arr))return;
        for(var i=arr.length-1;i>=0;i--)if(arr[i]===n){arr.splice(i,1);break}
      });
    });
  }
  ['checkDeaths','killPermanent','renderBoard'].forEach(function(fn){
    if(typeof window[fn]!=='function')return;
    var base=window[fn];
    var wrapped=function(){
      var r;
      if(fn==='renderBoard')sweepCmd();
      if(fn==='checkDeaths')legendPass();
      r=base.apply(this,arguments);
      if(fn!=='renderBoard')sweepCmd();
      return r;
    };
    window[fn]=wrapped;
  });

  /* ---------- 3 · legendarios: se queda la mejor copia ---------- */
  function legendScore(P,x){
    var s=0;
    try{if(isCreature(x))s+=pwOf(x)+thOf(x)}catch(e){}
    s+=Math.max(0,Number(x.a)||0)+Math.max(0,Number(x.b)||0);
    (P.bf||[]).forEach(function(y){if(y&&y.equipTo===x.id)s+=3});
    return s;
  }
  var legendAsk = false;
  function removeLegendCopies(P, keep, list) {
    list.forEach(function (x) {
      if (x === keep) return;
      try { say(t('game.legendRule', { c: cardName(x.card) }), P); } catch (e) {}
      P.bf = P.bf.filter(function (y) { return y !== x; });
      P.bf.forEach(function (y) { if (y.equipTo === x.id) y.equipTo = null; });
      if (!x.token) P.gy.push(x.name);
      try { if (isCreature(x) && !G.over && typeof diesTrigger === 'function') diesTrigger(P, x); } catch (e) {}
    });
  }
  /* regla de las leyendas: tú eliges qué copia conservar (con una ventana); la IA y el piloto automático
     se quedan con la mejor. Mientras eliges no se retira nada. */
  function askLegend(P, list) {
    legendAsk = true;
    var ov = document.createElement('div'); ov.id = 'hpLegend'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    var card = document.createElement('div'); card.className = 'card';
    var h = document.createElement('h3'); h.textContent = FR ? 'Règle des légendes' : (ES ? 'Regla de las leyendas' : 'Legend rule');
    var p = document.createElement('p');
    p.textContent = (FR ? 'Vous contrôlez deux copies de «' : (ES ? 'Tienes dos copias de «' : 'You control two copies of “')) + cardName(list[0].card) + (FR ? '». Choisissez laquelle garder ; l’autre va au cimetière.' : (ES ? '». Elige cuál conservas; la otra va al cementerio.' : '”. Choose which to keep; the other goes to the graveyard.'));
    var grid = document.createElement('div'); grid.className = 'grid';
    list.forEach(function (x, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'dc';
      var src = ''; try { src = cardImg(x.card) || ''; } catch (e) {}
      if (src) { var im = document.createElement('img'); im.src = src; im.alt = cardName(x.card); im.draggable = false; b.appendChild(im); }
      var info = document.createElement('span'); info.className = 'lg-i';
      var pt = ''; try { if (isCreature(x)) pt = pwOf(x) + '/' + thOf(x); } catch (e) {}
      var eq = (P.bf || []).filter(function (y) { return y && y.equipTo === x.id; }).length;
      info.textContent = (pt ? pt : '') + (x.a || x.b ? ' (' + (x.a >= 0 ? '+' : '') + (x.a || 0) + '/' + (x.b >= 0 ? '+' : '') + (x.b || 0) + ')' : '') + (eq ? ' · ' + (FR ? 'équipement ' : (ES ? 'equipo ' : 'equip ')) + eq : '') + (i === 0 ? '' : '') ;
      b.appendChild(info);
      b.addEventListener('click', function () {
        removeLegendCopies(P, x, list);
        ov.remove(); legendAsk = false;
        try { renderBoard(); } catch (e) {}
        try { checkDeaths(); } catch (e) {}
      });
      grid.appendChild(b);
    });
    card.appendChild(h); card.appendChild(p); card.appendChild(grid); ov.appendChild(card); document.body.appendChild(ov);
  }
  function legendPass() {
    if (!ok()) return;
    seats().forEach(function (P) {
      if (!P || !P.bf) return;
      var groups = {};
      P.bf.forEach(function (x) {
        if (x && x.card && /legendary/i.test(x.card.type || '')) {
          var k = String(x.card.name || '').toLowerCase();
          (groups[k] = groups[k] || []).push(x);
        }
      });
      Object.keys(groups).forEach(function (k) {
        var list = groups[k]; if (list.length < 2) return;
        var live = typeof MP !== 'undefined' && MP && MP.live;
        if (P === G.you && !G.auto && !live && !G.over) {
          if (!legendAsk) askLegend(P, list);
          return;
        }
        list.sort(function (a, b) { return legendScore(P, b) - legendScore(P, a); });   /* estable: empate = la más antigua */
        removeLegendCopies(P, list[0], list);
      });
    });
  }

  /* ---------- 4 · los atacantes se giran al declarar ---------- */
  function tapAtk(list){
    try{(list||[]).forEach(function(a){if(a&&!hasKw(a,'vigilance'))a.tapped=true})}catch(e){}
  }
  if(typeof startBlocks==='function'){
    var sb=startBlocks;
    startBlocks=function(attackers){tapAtk(attackers);return sb.apply(this,arguments)};
  }
  /* `ai_upgrade.js` sustituye aiBlocks unos 100 ms después de cargar la página: este envoltorio
     se instala más tarde para quedar por encima y no perderse. */
  function installLate(){
    if(typeof aiBlocks==='function'&&!aiBlocks.__tapAtk){
      var ab=aiBlocks;
      aiBlocks=function(attackers){tapAtk(attackers);return ab.apply(this,arguments)};
      aiBlocks.__tapAtk=true;
    }
  }
  if(document.readyState==='complete')setTimeout(installLate,600);
  else addEventListener('load',function(){setTimeout(installLate,600)});

  /* ---------- 5 · efectos "hasta final de turno" ---------- */
  function clearAllTemp(){
    if(!ok())return;
    seats().forEach(function(P){
      if(!P||!P.bf)return;
      P.bf.forEach(function(x){
        if(!x)return;
        if(x.tempBoost){x.a-=x.tempBoost;x.b-=x.tempBoost;x.tempBoost=0}
        if(x.tempBoostP){x.a-=x.tempBoostP;x.tempBoostP=0}
        if(x.tempBoostT){x.b-=x.tempBoostT;x.tempBoostT=0}
        if(x.tempKw&&x.tempKw.length&&x.card&&Array.isArray(x.card.kw)){
          var kw=x.card.kw.slice();
          x.tempKw.forEach(function(w){var i=kw.indexOf(w);if(i>=0)kw.splice(i,1)});
          x.card.kw=kw;
        }
        x.tempKw=[];
      });
    });
  }

  /* ---------- 2 · descarte a 7 ---------- */
  function isLandName(n){try{return !!(cardOfSafe(n)||{}).land}catch(e){return false}}
  function cmcOfName(n){try{return +((cardOfSafe(n)||{}).cmc)||0}catch(e){return 0}}
  /* regla sencilla: sobran tierras → fuera tierras; si no, la carta más cara que aún no puede jugar */
  function pickDiscard(P){
    var hand=P.hand||[];
    var onBf=(P.bf||[]).filter(function(x){return x&&x.card&&x.card.land}).length;
    var inHand=hand.filter(isLandName).length;
    var best=-1,bestScore=-1e9;
    hand.forEach(function(n,i){
      var s;
      if(isLandName(n))s=onBf>=6?100:(onBf>=4&&inHand>1?60:-10);
      else{var c=cmcOfName(n);s=c>onBf+2?c*3:c}
      if(s>bestScore){bestScore=s;best=i}
    });
    return best<0?0:best;
  }
  function doDiscard(P,idxs){
    idxs.sort(function(a,b){return b-a}).forEach(function(i){
      var n=P.hand.splice(i,1)[0];
      if(n==null)return;
      P.gy.push(n);
      say((FR?'{p} défausse {c}.':(ES?'{p} descarta {c}.':'{p} discards {c}.')).replace('{p}',P.name||'').replace('{c}',nameOf(n)),P);
    });
  }
  function discardAuto(P,n){for(var k=0;k<n&&P.hand.length;k++)doDiscard(P,[pickDiscard(P)])}

  var open=false;
  function askDiscard(n,done){
    var P=G.you,sel=new Set();
    var ov=document.createElement('div');ov.id='hpDisc';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
    var card=document.createElement('div');card.className='card';
    var h=document.createElement('h3');
    var sub=document.createElement('p');
    var grid=document.createElement('div');grid.className='grid';
    var go=document.createElement('button');go.className='btn';go.type='button';
    function paint(){
      h.textContent=FR?('Défaussez '+n+(n===1?' carte':' cartes')):(ES?('Descarta '+n+(n===1?' carta':' cartas')):('Discard '+n+(n===1?' card':' cards')));
      sub.textContent=(FR?'Vous avez plus de 7 cartes à la fin du tour. Choisies : ': (ES?'Tienes más de 7 cartas al acabar el turno. Elegidas: ':'You have more than 7 cards at end of turn. Selected: '))+sel.size+' / '+n;
      go.textContent=FR?'Défausser':(ES?'Descartar':'Discard');go.disabled=sel.size!==n;
      Array.prototype.forEach.call(grid.children,function(b,i){b.classList.toggle('on',sel.has(i))});
    }
    P.hand.forEach(function(name,i){
      var b=document.createElement('button');b.type='button';b.className='dc';b.title=nameOf(name);
      var src='';try{var c=cardOfSafe(name);src=c?cardImg(c):''}catch(e){}
      if(src){var im=document.createElement('img');im.src=src;im.alt=nameOf(name);im.draggable=false;b.appendChild(im)}
      else b.textContent=nameOf(name);
      b.onclick=function(){if(sel.has(i))sel.delete(i);else if(sel.size<n)sel.add(i);paint()};
      grid.appendChild(b);
    });
    go.onclick=function(){
      if(sel.size!==n)return;
      doDiscard(P,Array.from(sel));
      ov.remove();
      try{renderBoard()}catch(e){}
      done();
    };
    card.appendChild(h);card.appendChild(sub);card.appendChild(grid);card.appendChild(go);
    ov.appendChild(card);document.body.appendChild(ov);paint();
  }
  if(typeof endTurn==='function'){
    var baseEnd=endTurn;
    endTurn=function(){
      var self=this,args=arguments;
      try{
        if(open)return;
        var live=typeof MP!=='undefined'&&MP&&MP.live;
        if(ok()&&!G.over&&!G.busy&&G.turn==='you'&&!live&&G.you.hand&&G.you.hand.length>MAX_HAND){
          var n=G.you.hand.length-MAX_HAND;
          if(G.auto){discardAuto(G.you,n);try{renderBoard()}catch(e){}}
          else{open=true;askDiscard(n,function(){open=false;baseEnd.apply(self,args)});return}
        }
      }catch(e){open=false}
      return baseEnd.apply(self,args);
    };
  }

  /* ---------- inicio de cualquier turno ---------- */
  if(typeof untapAll==='function'){
    var bu=untapAll;
    untapAll=function(){
      try{
        clearAllTemp();
        if(ok())seats().forEach(function(Q){
          if(Q&&Q!==G.you&&Q.hand&&Q.hand.length>MAX_HAND)discardAuto(Q,Q.hand.length-MAX_HAND);
        });
      }catch(e){}
      return bu.apply(this,arguments);
    };
  }
  /* ---------- paso de limpieza: al terminar CUALQUIER turno ----------
     El daño y los efectos «hasta fin de turno» caducan en el paso de limpieza de cada turno (CR 514.2),
     no cuando su dueño desengancha en el turno siguiente. */
  function cleanupAll(){
    clearAllTemp();
    seats().forEach(function(Q){if(Q&&Q.bf)Q.bf.forEach(function(x){if(x)x.dmg=0})});
  }
  if(typeof advanceTurn==='function'){
    var baseAdvance=advanceTurn;
    advanceTurn=function(){
      try{if(ok())cleanupAll()}catch(e){}
      return baseAdvance.apply(this,arguments);
    };
  }
  window.__heraldRulesFix={cleanupAll:cleanupAll,installLate:installLate,sweepCmd:sweepCmd,legendPass:legendPass,clearAllTemp:clearAllTemp,pickDiscard:pickDiscard};
})();
