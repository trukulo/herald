/* Arreglos sacados de los registros de partida */
(function(){
  const full=c=>(c&&c.name&&cardOfSafe(c.name))||c||{};
  const info=(P,n)=>deckCard(n,P.deck)||{};
  const say=(P,m)=>logLine(m,P===G.you?'you':'ai');
  const advLine=c=>String(full(c).oracle||'').split('\n').find(l=>/\(Then exile this card/i.test(l))||'';
  const noRem=s=>s.replace(/\([^)]*\)/g,'').trim();
  let adventure=false;
  function install(){
    const spell=applySpell, play=playFromHand;
    applySpell=function(P,card,srcName,quiet){
      let o=String(card&&card.oracle||'');
      const name=String(card&&card.name||'');
      const run=t=>spell.call(this,P,Object.assign({},card,{oracle:t,en:t}),srcName,quiet);
      if(/exile target card from a graveyard\. when a creature card is exiled this way, put a \+1\/\+1 counter/i.test(o)){
        const Q=[G.you===P?G.ai:G.you,P].find(q=>q.gy.some(n=>info(q,n).creature));
        if(!Q){say(P,'Caldero: no hay cartas de criatura en los cementerios.');return false}
        const n=Q.gy.splice(Q.gy.findIndex(n=>info(Q,n).creature),1)[0];(Q.exile=Q.exile||[]).push(n);
        const x=P.bf.filter(v=>v.card.creature).sort((a,b)=>pwOf(b)-pwOf(a))[0];
        if(x)addCtr(x,1);
        say(P,'Caldero exilia '+n+(x?': +1/+1 en '+cardName(x.card):''));renderBoard();return true;
      }
      if(/look at the top four cards of your library\. if this spell was bargained/i.test(o)){
        const barg=P._bargained||(G.log||[]).slice(-6).some(l=>/^(Regateo|Bargain):/.test(l.t));
        const top=P.lib.splice(0,barg?8:4), cost=n=>info(P,n).land?0:1+(+info(P,n).cmc||0);
        const keep=top.slice().sort((a,b)=>cost(b)-cost(a)).slice(0,2);
        keep.forEach(n=>{top.splice(top.indexOf(n),1);P.hand.push(n)});
        P.lib.push(...top.sort(()=>Math.random()-.5));
        say(P,srcName+': mira '+(barg?8:4)+' y se queda '+keep.length+'.');renderBoard();return true;
      }
      if(/create x 1\/1 black rat creature token/i.test(o)){
        const lands=P.bf.filter(v=>isLand(v)&&!v.tapped);
        lands.forEach(v=>v.tapped=true);
        lands.forEach(()=>run('Create a 1/1 black Rat creature token with "This token can\'t block."'));
        P.bf.forEach(v=>{if(v.card.creature)v.summoning=false});
        say(P,srcName+': X = '+lands.length+'.');renderBoard();return true;
      }
      /* planeswalker al resolverse: sus habilidades de lealtad no se ejecutan */
      const L=/^\s*[+\u2212-]?\d+\s*:/;
      if(o.includes('\n')&&o.split('\n').some(l=>L.test(l))){o=o.split('\n').filter(l=>!L.test(l)).join('\n');return o.trim()?run(o):true}
      if(/^look at the top two cards of your library\. exile one of them and put the other into your hand\.?$/i.test(o.trim())){
        const top=P.lib.splice(0,2);
        if(top.length){top.sort((a,b)=>(+info(P,b).cmc||0)-(+info(P,a).cmc||0));P.hand.push(top[0]);if(top[1])(P.exile=P.exile||[]).push(top[1])}
        renderBoard();return true;
      }
      /* aventuras: cada mitad hace solo lo suyo */
      const a=name.includes(' // ')?noRem(advLine(card)):'';
      if(a){
        if(adventure)return run(a);
        if(o.includes(a)){o=o.split('\n').filter(l=>!l.includes(a)).join('\n');return o.trim()?run(o):true}
      }
      const r=spell.apply(this,arguments);
      if(name==='Ogre Chitterlord'&&/create two 1\/1 black rat/i.test(o)){
        const rats=P.bf.filter(v=>/^rat/i.test(v.card.name));
        if(rats.length>=5){rats.forEach(v=>{v.a+=2;v.tempBoostP=(v.tempBoostP||0)+2});say(P,'Ogre Chitterlord: las Ratas obtienen +2/+0.');renderBoard()}
      }
      return r;
    };
    playFromHand=function(P,idx,asCommander,asAdventure){
      const c=asCommander?null:cardOfSafe(P.hand[idx]);
      if(c&&/counter target creature spell/i.test(c.oracle||'')&&G.turn===(P===G.you?'you':'ai')){
        if(P===G.you)toast('Necesita un hechizo de criatura al que contrarrestar.');return false;
      }
      adventure=!!(asAdventure||P._asAdventure);
      try{return play.apply(this,arguments)}
      finally{
        adventure=false;
        /* una criatura de dos caras no tiene lealtad hasta transformarse */
        P.bf.forEach(v=>{const ty=String(v.card.type||'').split('//')[0];if(/creature/i.test(ty)&&!/planeswalker/i.test(ty)&&v.loyalty!=null){delete v.loyalty;delete v.loy}});
      }
    };
  }
  const go=()=>setTimeout(install,700);
  if(document.readyState==='complete')go();else addEventListener('load',go);
})();
