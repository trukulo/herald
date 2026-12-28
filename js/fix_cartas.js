/* Arreglos de Vals macabro y Proclamadora de campeones */
(function(){
  const WALTZ=/return up to two target creature cards from your graveyard to your hand, then discard a card/i;
  const ANOINT=/target attacking creature gets \+1\/\+1 until end of turn/i;
  const attackers=P=>P.bf.filter(x=>x.attacking||(P===G.you&&G.selected&&G.selected.has(x.id))||(Array.isArray(G.attackers)&&G.attackers.includes(x)));
  const info=(P,n)=>deckCard(n,P.deck)||{};
  let base;
  const install=()=>{ base=applySpell;
  applySpell=function(P,card,srcName,quiet){
    const o=String(card&&card.oracle||'');
    if(WALTZ.test(o)){
      const cost=n=>+info(P,n).cmc||0;
      const back=P.gy.filter(n=>info(P,n).creature).sort((a,b)=>cost(b)-cost(a)).slice(0,2);
      back.forEach(n=>{P.gy.splice(P.gy.indexOf(n),1);P.hand.push(n)});
      if(P.hand.length){
        /* descarta una tierra si hay; si no, la carta más barata */
        let i=P.hand.findIndex(n=>info(P,n).land);
        if(i<0)i=P.hand.reduce((m,n,k)=>cost(n)<cost(P.hand[m])?k:m,0);
        const out=P.hand.splice(i,1)[0];P.gy.push(out);
        logLine(srcName+': vuelven '+back.length+' criaturas y se descarta '+cardName(info(P,out))+'.',P===G.you?'you':'ai');
      }
      renderBoard();return true;
    }
    if(ANOINT.test(o)){
      const x=attackers(P).sort((a,b)=>b.a-a.a)[0];
      if(x){x.a+=1;x.b+=1;x.tempBoost=(x.tempBoost||0)+1;logLine(srcName+': '+cardName(x.card)+' +1/+1.',P===G.you?'you':'ai');renderBoard()}
      return !!x;
    }
    return base.apply(this,arguments);
  };
  };
  /* se instala el último, por encima de las demás capas de reglas */
  if(document.readyState==='complete')setTimeout(install,500);else addEventListener('load',()=>setTimeout(install,500));
  /* sin atacantes no se gira la Proclamadora */
  (window.ABILITY_HOOKS=window.ABILITY_HOOKS||[]).push((P,perm,a)=>!ANOINT.test(a.eff)||attackers(P).length>0);
})();
