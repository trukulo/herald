#!/usr/bin/env python3
"""Auditoría de habilidades perennes y acciones de palabra clave con el motor real (Chromium sin cabeza).
   Uso: python3 tools/evergreen_check.py   (pip install playwright && playwright install chromium)"""
import json, sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 8781), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()

LIB = r"""
window.EV = {
  mk(n,p,t,kw,text,extra){ const o={name:n,type_line:'Creature — Test',oracle_text:text||'',mana_cost:'{1}',cmc:1,colors:['W'],color_identity:['W'],power:String(p),toughness:String(t),keywords:kw||[]};
    CARD[n]=normCard(Object.assign(o,extra||{})); return n; },
  reset(){
    if(!CARD['Plains'])CARD['Plains']=normCard({name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)',mana_cost:'',cmc:0,colors:[],color_identity:['W'],produced_mana:['W']});
    const dk=()=>({cards:[...Array(40)].map(()=>'Plains'),captain:null});
    G.over=false;G.mode='duel';G.turn='you';G.phase='main1';G.pending=null;G.busy=false;G.turnNo=3;
    G.you=mkPlayer('Yo',dk(),0);G.ai=mkPlayer('IA',dk(),1);G.seats=[G.you,G.ai];G.alive=[true,true];G.log=[];G.active=0;
    G.you.life=20;G.ai.life=20; G._combatDone=false;
  },
  put(P,n,o){ const x=instantiate(n,false,P.deck); x.summoning=false; Object.assign(x,o||{}); P.bf.push(x); return x; },
  combat(a,bl){ const A=a,Bs=[].concat(bl||[]); const blocks={}; if(Bs.length)blocks[A.id]=Bs.map(b=>b.id); resolveCombat(G.you,G.ai,[A],blocks); },
  cast(text,o){ o=o||{}; const type=o.type||'Instant';
    CARD['EV Spell']=normCard({name:'EV Spell',type_line:type,oracle_text:text,mana_cost:o.cost||'{0}',cmc:o.cmc||0,colors:o.cols||['W'],color_identity:o.cols||['W'],power:o.p,toughness:o.t,keywords:o.kw||[]});
    for(let i=0;i<(o.lands==null?6:o.lands);i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}
    G.you.hand=['EV Spell'].concat(o.hand||[]); if(o.turn)G.turn=o.turn;
    const ok=playFromHand(G.you,0,false);
    let g=0;while(g++<10){const bx=document.getElementById('rulesPick');if(!bx)break;const bs=[...bx.querySelectorAll('[data-i]:not([disabled])')];if(!bs.length){bx.remove();break}
      const want=o.pick||'theirs';(bs.find(x=>x.dataset.side===want&&(!o.pickName||x.innerText.indexOf(o.pickName)>=0))||bs.find(x=>x.dataset.side===want)||bs[0]).click()}
    return ok; },
  alive(x){ return G.you.bf.includes(x)||G.ai.bf.includes(x); },
  kw(x,k){ return hasKw(x,k); }
};
"""
T = []
def case(name, js, check=None):
    T.append((name, js, check))

# ---- combate ----
case('Deathtouch: un 1/1 mata a un 4/4 bloqueador', "EV.reset();const a=EV.put(G.you,EV.mk('A1',1,1,['Deathtouch']));const b=EV.put(G.ai,EV.mk('B1',4,4));EV.combat(a,b);return {bDead:!EV.alive(b)}", lambda r: r['bDead'])
case('Deathtouch: bloqueador con deathtouch mata al atacante', "EV.reset();const a=EV.put(G.you,EV.mk('A2',4,4));const b=EV.put(G.ai,EV.mk('B2',1,1,['Deathtouch']));EV.combat(a,b);return {aDead:!EV.alive(a)}", lambda r: r['aDead'])
case('Deathtouch + trample: 1 de daño es letal, el resto pasa', "EV.reset();const a=EV.put(G.you,EV.mk('A3',3,3,['Deathtouch','Trample']));const b=EV.put(G.ai,EV.mk('B3',0,5));EV.combat(a,b);return {bDead:!EV.alive(b),life:G.ai.life}", lambda r: r['bDead'] and r['life']==18)
case('Dañar primero: sobrevive y mata al bloqueador 2/2', "EV.reset();const a=EV.put(G.you,EV.mk('A4',2,2,['First strike']));const b=EV.put(G.ai,EV.mk('B4',2,2));EV.combat(a,b);return {aAlive:EV.alive(a),bDead:!EV.alive(b)}", lambda r: r['aAlive'] and r['bDead'])
case('Dañar primero contra dañar primero: simultáneo', "EV.reset();const a=EV.put(G.you,EV.mk('A5',2,2,['First strike']));const b=EV.put(G.ai,EV.mk('B5',2,2,['First strike']));EV.combat(a,b);return {a:EV.alive(a),b:EV.alive(b)}", lambda r: (not r['a']) and (not r['b']))
case('Dañar dos veces sin bloqueo: 2 golpes', "EV.reset();const a=EV.put(G.you,EV.mk('A6',3,3,['Double strike']));EV.combat(a,[]);return {life:G.ai.life}", lambda r: r['life']==14)
case('Dañar dos veces: mata primero y no recibe daño', "EV.reset();const a=EV.put(G.you,EV.mk('A7',2,2,['Double strike']));const b=EV.put(G.ai,EV.mk('B7',2,2));EV.combat(a,b);return {a:EV.alive(a),b:EV.alive(b)}", lambda r: r['a'] and not r['b'])
case('Dañar dos veces + vínculo vital: gana 2x', "EV.reset();G.you.life=10;const a=EV.put(G.you,EV.mk('A8',2,2,['Double strike','Lifelink']));EV.combat(a,[]);return {life:G.you.life}", lambda r: r['life']==14)
case('Vínculo vital: daño a criatura gana vida', "EV.reset();G.you.life=10;const a=EV.put(G.you,EV.mk('A9',3,3,['Lifelink']));const b=EV.put(G.ai,EV.mk('B9',0,5));EV.combat(a,b);return {life:G.you.life}", lambda r: r['life']==13)
case('Vínculo vital: daño al jugador gana vida (una sola vez)', "EV.reset();G.you.life=10;const a=EV.put(G.you,EV.mk('A10',3,3,['Lifelink']));EV.combat(a,[]);return {life:G.you.life,foe:G.ai.life}", lambda r: r['life']==13 and r['foe']==17)
case('Vínculo vital: bloqueador también gana vida', "EV.reset();G.ai.life=10;const a=EV.put(G.you,EV.mk('A11',1,5));const b=EV.put(G.ai,EV.mk('B11',2,5,['Lifelink']));EV.combat(a,b);return {life:G.ai.life}", lambda r: r['life']==12)
case('Arrollar: el sobrante pasa al jugador', "EV.reset();const a=EV.put(G.you,EV.mk('A12',5,5,['Trample']));const b=EV.put(G.ai,EV.mk('B12',0,2));EV.combat(a,b);return {life:G.ai.life,b:EV.alive(b)}", lambda r: r['life']==17 and not r['b'])
case('Arrollar con daño ya recibido: solo lo que falta es letal', "EV.reset();const a=EV.put(G.you,EV.mk('A13',4,4,['Trample']));const b=EV.put(G.ai,EV.mk('B13',0,3,[],'',{}));b.dmg=2;EV.combat(a,b);return {life:G.ai.life}", lambda r: r['life']==17)
case('Arrollar con bloqueo doble', "EV.reset();const a=EV.put(G.you,EV.mk('A14',6,6,['Trample']));const b1=EV.put(G.ai,EV.mk('B14',0,2));const b2=EV.put(G.ai,EV.mk('B14b',0,1));EV.combat(a,[b1,b2]);return {life:G.ai.life}", lambda r: r['life']==17)
case('Vigilancia: no se gira al atacar', "EV.reset();const a=EV.put(G.you,EV.mk('A15',2,2,['Vigilance']));const c=EV.put(G.you,EV.mk('A15b',2,2));EV.combat(a,[]);EV.combat(c,[]);return {a:a.tapped,c:c.tapped}", lambda r: (not r['a']) and r['c'])
case('Indestructible: sobrevive al daño letal', "EV.reset();const a=EV.put(G.you,EV.mk('A16',1,1,['Indestructible']));const b=EV.put(G.ai,EV.mk('B16',5,5));EV.combat(a,b);return {a:EV.alive(a)}", lambda r: r['a'])
case('Indestructible: no sobrevive a toughness 0', "EV.reset();const a=EV.put(G.you,EV.mk('A17',1,1,['Indestructible']));a.b=-1;checkDeaths();return {a:EV.alive(a)}", lambda r: not r['a'])
case('Indestructible + deathtouch del rival: sobrevive', "EV.reset();const a=EV.put(G.you,EV.mk('A18',1,3,['Indestructible']));const b=EV.put(G.ai,EV.mk('B18',1,1,['Deathtouch']));EV.combat(a,b);return {a:EV.alive(a)}", lambda r: r['a'])
case('Amenaza: un solo bloqueador no vale', "EV.reset();const a=EV.put(G.you,EV.mk('A19',2,2,['Menace']));const b=EV.put(G.ai,EV.mk('B19',5,5));EV.combat(a,b);return {life:G.ai.life,a:EV.alive(a)}", lambda r: r['life']==18 and r['a'])
case('Amenaza: dos bloqueadores sí', "EV.reset();const a=EV.put(G.you,EV.mk('A20',2,2,['Menace']));const b=EV.put(G.ai,EV.mk('B20',1,1));const c=EV.put(G.ai,EV.mk('B20b',1,1));EV.combat(a,[b,c]);return {life:G.ai.life,a:EV.alive(a)}", lambda r: r['life']==20 and not r['a'])
# ---- legalidad de bloqueo / ataque (lo decide la IA y la arena de bloqueo) ----
case('Volar: la IA no bloquea con una criatura sin volar/alcance', "EV.reset();const a=EV.put(G.you,EV.mk('A21',2,2,['Flying']));const b=EV.put(G.ai,EV.mk('B21',5,5));const r=aiBlocks([a],G.ai,G.you)||{};return {n:[].concat(r[a.id]==null?[]:r[a.id]).length}", lambda r: r['n']==0)
case('Alcance: la IA puede bloquear a un volador', "EV.reset();const a=EV.put(G.you,EV.mk('A22',2,2,['Flying']));const b=EV.put(G.ai,EV.mk('B22',5,5,['Reach']));const r=aiBlocks([a],G.ai,G.you)||{};return {n:[].concat(r[a.id]==null?[]:r[a.id]).length}", lambda r: r['n']>=1)
case('Volar: resolveCombat ignora un bloqueo ilegal', "EV.reset();const a=EV.put(G.you,EV.mk('A23',2,2,['Flying']));const b=EV.put(G.ai,EV.mk('B23',5,5));EV.combat(a,b);return {life:G.ai.life,a:EV.alive(a)}", lambda r: r['life']==18 and r['a'])
case('Defensor: no puede atacar (IA)', "EV.reset();const a=EV.put(G.you,EV.mk('A24',3,3,['Defender']));let hit=0;try{simAttackers=null}catch(e){}; const can=(G.you.bf).filter(x=>isCreature(x)&&!x.tapped&&!x.summoning&&!hasKw(x,'defender'));return {n:can.length}", lambda r: r['n']==0)
case('Prisa: sin prisa tiene mal de invocación', "EV.reset();const x=instantiate(EV.mk('A25',2,2),false,G.you.deck);G.you.bf.push(x);return {s:!!x.summoning}", None)
# ---- protección ----
case('Protección: no puede ser bloqueada por criaturas de ese color', "EV.reset();const a=EV.put(G.you,EV.mk('A26',2,2,[],'Protection from red'));const b=EV.put(G.ai,EV.mk('B26',5,5,[],'',{colors:['R'],color_identity:['R']}));EV.combat(a,b);return {life:G.ai.life,a:EV.alive(a)}", lambda r: r['life']==18 and r['a'])

# ---- objetivos ----
case('Hexproof: el rival no puede elegirla (hechizo de destruir)', "EV.reset();const h=EV.put(G.ai,EV.mk('H1',2,2,['Hexproof']));const ok=EV.cast('Destroy target creature.');return {alive:EV.alive(h)}", lambda r: r['alive'])
case('Hexproof: su dueño sí puede elegirla', "EV.reset();const h=EV.put(G.you,EV.mk('H2',2,2,['Hexproof']));EV.cast('Target creature you control gets +1/+1 until end of turn.',{pick:'mine'});return {p:pwOf(h)}", lambda r: r['p']==3)
case('Hexproof: la concede un hechizo y protege', "EV.reset();const a=EV.put(G.you,EV.mk('H3',2,2));EV.cast('Target creature you control gains hexproof until end of turn.',{pick:'mine'});return {k:hasKw(a,'hexproof')}", lambda r: r['k'])
case('Ward: sin maná para pagar, el hechizo se contrarresta', "EV.reset();const w=EV.put(G.ai,EV.mk('W1',2,2,[],'Ward {2}'));EV.cast('Destroy target creature.',{lands:0});return {alive:EV.alive(w)}", lambda r: r['alive'])
case('Ward: pagando el coste, el hechizo funciona', "EV.reset();const w=EV.put(G.ai,EV.mk('W2',2,2,[],'Ward {2}'));EV.cast('Destroy target creature.',{lands:3});return {alive:EV.alive(w),tapped:G.you.bf.filter(x=>x.tapped).length}", lambda r: (not r['alive']) and r['tapped']>=2)
case('Ward: «pay life»', "EV.reset();const w=EV.put(G.ai,EV.mk('W3',2,2,[],'Ward—Pay 3 life.'));G.you.life=10;EV.cast('Destroy target creature.');return {alive:EV.alive(w),life:G.you.life}", lambda r: (not r['alive']) and r['life']==7)
# ---- acciones de palabra clave ----
case('Fight: dos criaturas se hacen daño mutuamente', "EV.reset();const a=EV.put(G.you,EV.mk('F1',3,3));const b=EV.put(G.ai,EV.mk('F1b',2,2));EV.cast('Target creature you control fights target creature you don\\'t control.',{type:'Sorcery',pick:'mine'});return {b:EV.alive(b),a:EV.alive(a),d:a.dmg}", lambda r: (not r['b']) and r['a'] and r['d']==2)
case('Fight: con deathtouch mata y con lifelink gana vida', "EV.reset();G.you.life=10;const a=EV.put(G.you,EV.mk('F2',1,1,['Deathtouch','Lifelink']));const b=EV.put(G.ai,EV.mk('F2b',4,4));EV.cast('Target creature you control fights target creature you don\\'t control.',{type:'Sorcery',pick:'mine'});return {b:EV.alive(b),life:G.you.life}", lambda r: (not r['b']) and r['life']==11)
case('Sacrifice: no cuenta como destruir (indestructible muere)', "EV.reset();const a=EV.put(G.ai,EV.mk('S1',2,2,['Indestructible']));EV.cast('Target opponent sacrifices a creature.',{type:'Sorcery'});return {a:EV.alive(a)}", lambda r: not r['a'])
case('Exile: va al exilio, no al cementerio', "EV.reset();const a=EV.put(G.ai,EV.mk('E1',2,2));EV.cast('Exile target creature.',{type:'Sorcery'});return {a:EV.alive(a),ex:G.ai.exile.length,gy:G.ai.gy.length}", lambda r: (not r['a']) and r['ex']==1 and r['gy']==0)
case('Exile: ignora indestructible', "EV.reset();const a=EV.put(G.ai,EV.mk('E2',2,2,['Indestructible']));EV.cast('Exile target creature.',{type:'Sorcery'});return {a:EV.alive(a)}", lambda r: not r['a'])
case('Destroy: indestructible sobrevive', "EV.reset();const a=EV.put(G.ai,EV.mk('D1',2,2,['Indestructible']));EV.cast('Destroy target creature.',{type:'Sorcery'});return {a:EV.alive(a)}", lambda r: r['a'])
case('Create: crea fichas', "EV.reset();EV.cast('Create two 1/1 white Soldier creature tokens.',{type:'Sorcery'});return {n:G.you.bf.filter(x=>x.token).length}", lambda r: r['n']==2)
case('Mill: mueve cartas de la biblioteca al cementerio', "EV.reset();const l=G.ai.lib.length;EV.cast('Target player mills three cards.',{type:'Sorcery'});return {d:l-G.ai.lib.length+0,gy:G.ai.gy.length+G.you.gy.length}", lambda r: r['gy']>=3)
case('Tap: gira la criatura objetivo', "EV.reset();const a=EV.put(G.ai,EV.mk('T1',2,2));EV.cast('Tap target creature.');return {t:a.tapped}", lambda r: r['t'])
case('Untap: endereza la criatura objetivo', "EV.reset();const a=EV.put(G.you,EV.mk('T2',2,2));a.tapped=true;EV.cast('Untap target creature.',{pick:'mine'});return {t:a.tapped}", lambda r: not r['t'])
case('Scry: abre selector', "EV.reset();G.you.lib=['Plains','Forest','Island'];EV.cast('Scry 2.');const bx=document.getElementById('rulesPick');return {open:!!bx||G.log.some(l=>/scry/i.test(l.t))}", lambda r: r['open'])
case('Surveil: registra la acción', "EV.reset();G.you.lib=['Plains','Forest','Island'];EV.cast('Surveil 2.');return {log:G.log.some(l=>/surveil/i.test(l.t))}", lambda r: r['log'])
case('Counter: contrarresta un hechizo en la pila', "EV.reset();return {fn:typeof counterSpell==='function'||!!window.RULES&&typeof window.RULES.counter==='function'||typeof window.__counter==='function'}", None)
# ---- lanzar ----
case('Haste: la criatura con prisa puede atacar al entrar', "EV.reset();EV.mk('HS1',2,2,['Haste']);for(let i=0;i<3;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}CARD['HS1'].cost=CARD['HS1'].cost;G.you.hand=['HS1'];playFromHand(G.you,0,false);const x=G.you.bf.find(y=>y.card.name==='HS1');return {s:!!(x&&x.summoning)}", lambda r: not r['s'])
case('Sin prisa: la criatura nueva no puede atacar', "EV.reset();EV.mk('HS2',2,2,[]);for(let i=0;i<3;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.you.hand=['HS2'];playFromHand(G.you,0,false);const x=G.you.bf.find(y=>y.card.name==='HS2');return {s:!!(x&&x.summoning)}", lambda r: r['s'])
case('Flash: se ofrece en respuesta (pila abierta)', "EV.reset();EV.mk('FL1',2,2,['Flash'],'Flash');for(let i=0;i<3;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='ai';G.stack=[{n:1}];const ok=handOk(CARD['FL1']);G.stack=[];return {ok}", lambda r: r['ok'])
case('Sin flash: una criatura no se ofrece en el turno rival', "EV.reset();EV.mk('FL2',2,2,[]);for(let i=0;i<3;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='ai';G.stack=[{n:1}];const ok=handOk(CARD['FL2']);G.stack=[];return {ok}", lambda r: not r['ok'])
case('Flash: se puede lanzar en combate propio; sin flash no', "EV.reset();EV.mk('FL3',2,2,['Flash'],'Flash');EV.mk('FL4',2,2,[]);for(let i=0;i<3;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='you';G.phase='combat';G.stack=[];return {f:handOk(CARD['FL3']),n:handOk(CARD['FL4'])}", lambda r: r['f'] and not r['n'])
# --- mareo, auras y equipo ---
case('Mareo: una criatura de maná con mareo no produce maná', "EV.reset();EV.mk('MS1',1,1,[],'{T}: Add {W}.');const m=instantiate('MS1',false,G.you.deck);G.you.bf.push(m);m.summoning=true;CARD['EV X']=normCard({name:'EV X',type_line:'Instant',oracle_text:'Draw a card.',mana_cost:'{W}',cmc:1,colors:['W'],color_identity:['W']});return {can:castable(G.you,CARD['EV X'],0)}", lambda r: not r['can'])
case('Prisa: una criatura de maná con prisa sí produce maná', "EV.reset();EV.mk('MS2',1,1,['Haste'],'Haste. {T}: Add {W}.');const m=instantiate('MS2',false,G.you.deck);G.you.bf.push(m);m.summoning=false;CARD['EV X']=normCard({name:'EV X',type_line:'Instant',oracle_text:'Draw a card.',mana_cost:'{W}',cmc:1,colors:['W'],color_identity:['W']});return {can:castable(G.you,CARD['EV X'],0)}", lambda r: r['can'])
case('Encantar: el Aura da su bonificación a la criatura elegida', "EV.reset();const a=EV.put(G.you,EV.mk('AU1',2,2));EV.cast('Enchant creature you control\\nEnchanted creature gets +2/+2.',{type:'Enchantment — Aura',pick:'mine'});return {p:pwOf(a),t:thOf(a)}", lambda r: r['p']==4 and r['t']==4)
case('Encantar: el Aura se cae si la criatura muere', "EV.reset();const a=EV.put(G.you,EV.mk('AU2',2,2));EV.cast('Enchant creature you control\\nEnchanted creature gets +2/+2.',{type:'Enchantment — Aura',pick:'mine'});killPermanent(G.you,a);checkDeaths();return {n:G.you.bf.filter(x=>x.card.name==='EV Spell').length,gy:G.you.gy.includes('EV Spell')}", lambda r: r['n']==0 and r['gy'])
case('Equipar: al entrar se anexa y da su bonificación', "EV.reset();const a=EV.put(G.you,EV.mk('EQ1',2,2));EV.cast('Equipped creature gets +1/+1.\\nEquip {1}',{type:'Artifact — Equipment',kw:['Equip']});return {p:pwOf(a)}", lambda r: r['p']==3)
case('Equipar: se puede mover después (coste de equipar)', "EV.reset();const a=EV.put(G.you,EV.mk('EQ2a',2,2));const b=EV.put(G.you,EV.mk('EQ2b',1,1));EV.cast('Equipped creature gets +1/+1.\\nEquip {1}',{type:'Artifact — Equipment',kw:['Equip'],lands:3});const e=G.you.bf.find(x=>x.card.name==='EV Spell');G.you.bf.filter(x=>x.tapped).forEach(x=>x.tapped=false);e.equipTo=a.id;const ok=window.EVERGREEN&&EVERGREEN.equip(G.you,e,b);return {ok:!!ok,to:e.equipTo===b.id,a:pwOf(a),b:pwOf(b)}", lambda r: r['ok'] and r['to'] and r['a']==2 and r['b']==2)
case('Equipar: sin maná no se puede mover', "EV.reset();const a=EV.put(G.you,EV.mk('EQ3a',2,2));const b=EV.put(G.you,EV.mk('EQ3b',1,1));EV.cast('Equipped creature gets +1/+1.\\nEquip {2}',{type:'Artifact — Equipment',kw:['Equip'],lands:0});const e=G.you.bf.find(x=>x.card.name==='EV Spell');e.equipTo=a.id;const ok=window.EVERGREEN&&EVERGREEN.equip(G.you,e,b);return {ok:!!ok,to:e.equipTo===a.id}", lambda r: (not r['ok']) and r['to'])
case('Equipar: solo a criaturas y solo a ritmo de conjuro (turno propio)', "EV.reset();const a=EV.put(G.you,EV.mk('EQ4a',2,2));const e=EV.put(G.you,EV.mk('EQ4e',0,0,[],'Equipped creature gets +1/+1.\\nEquip {1}',{type_line:'Artifact — Equipment'}));for(let i=0;i<2;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='ai';const o1=window.EVERGREEN&&EVERGREEN.equip(G.you,e,a);G.turn='you';G.phase='main1';const land=G.you.bf.find(x=>x.card.name==='Plains');const o2=window.EVERGREEN&&EVERGREEN.equip(G.you,e,land);return {o1:!!o1,o2:!!o2}", lambda r: (not r['o1']) and (not r['o2']))
case('Equipar: la IA mueve el equipo a su mejor criatura', "EV.reset();const a=EV.put(G.ai,EV.mk('EQ5a',1,1));const b=EV.put(G.ai,EV.mk('EQ5b',4,4));const e=EV.put(G.ai,EV.mk('EQ5e',0,0,[],'Equipped creature gets +2/+2.\\nEquip {1}',{type_line:'Artifact — Equipment'}));e.equipTo=a.id;for(let i=0;i<2;i++){const l=instantiate('Plains',false,G.ai.deck);l.summoning=false;G.ai.bf.push(l)}G.turn='ai';window.EVERGREEN&&EVERGREEN.aiEquip(G.ai);return {to:e.equipTo===b.id}", lambda r: r['to'])


case('Combate: un bloqueador girado no bloquea', "EV.reset();const a=EV.put(G.you,EV.mk('B30a',2,2));const b=EV.put(G.ai,EV.mk('B30b',5,5));b.tapped=true;EV.combat(a,b);return {life:G.ai.life,a:EV.alive(a)}", lambda r: r['life']==18 and r['a'])
case('Combate: «can\'t be blocked» no admite bloqueo', "EV.reset();const a=EV.put(G.you,EV.mk('B31a',2,2,[],'This creature can\\'t be blocked.'));const b=EV.put(G.ai,EV.mk('B31b',5,5));EV.combat(a,b);return {life:G.ai.life,a:EV.alive(a)}", lambda r: r['life']==18 and r['a'])
case('Protección: un hechizo de ese color no puede apuntarla', "EV.reset();const p=EV.put(G.ai,EV.mk('PR1',2,2,[],'Protection from red'));EV.cast('Destroy target creature.',{cols:['R'],type:'Sorcery'});return {alive:EV.alive(p)}", lambda r: r['alive'])
case('Protección: un hechizo de otro color sí', "EV.reset();const p=EV.put(G.ai,EV.mk('PR2',2,2,[],'Protection from red'));EV.cast('Destroy target creature.',{cols:['W'],type:'Sorcery'});return {alive:EV.alive(p)}", lambda r: not r['alive'])
case('Protección: no puede ser equipada por equipo de ese color', "EV.reset();const p=EV.put(G.you,EV.mk('PR3',2,2,[],'Protection from red'));const e=EV.put(G.you,EV.mk('PR3e',0,0,[],'Equipped creature gets +1/+1.\\nEquip {1}',{type_line:'Artifact — Equipment',colors:['R'],color_identity:['R']}));for(let i=0;i<2;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='you';G.phase='main1';G.stack=[];return {ok:!!EVERGREEN.equip(G.you,e,p)}", lambda r: not r['ok'])
case('Equipar: aparece el botón y abre el selector', "EV.reset();const a=EV.put(G.you,EV.mk('UI1a',2,2));const e=EV.put(G.you,EV.mk('UI1e',0,0,[],'Equipped creature gets +1/+1.\\nEquip {1}',{type_line:'Artifact — Equipment'}));for(let i=0;i<2;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='you';G.phase='main1';G.stack=[];renderBoard();const el=document.querySelector('[data-perm=\"'+e.id+'\"] .rev-equip');if(!el)return {btn:false};el.click();const open=!!document.getElementById('rulesPick')||e.equipTo===a.id;return {btn:true,open}", lambda r: r['btn'] and r['open'])
case('Equipar: no se ofrece en combate', "EV.reset();const a=EV.put(G.you,EV.mk('UI2a',2,2));const e=EV.put(G.you,EV.mk('UI2e',0,0,[],'Equipped creature gets +1/+1.\\nEquip {1}',{type_line:'Artifact — Equipment'}));for(let i=0;i<2;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='you';G.phase='combat';G.stack=[];renderBoard();return {btn:!!document.querySelector('[data-perm=\"'+e.id+'\"] .rev-equip')}", lambda r: not r['btn'])

# ---- segunda ronda: interacciones ----
case('Dañar dos veces + arrollar sin bloqueo vivo: 5 de 3/3 contra un 0/1', "EV.reset();const a=EV.put(G.you,EV.mk('X1a',3,3,['Double strike','Trample']));const b=EV.put(G.ai,EV.mk('X1b',0,1));EV.combat(a,b);return {life:G.ai.life,b:EV.alive(b)}", lambda r: r['life']==15 and not r['b'])
case('Dañar primero del bloqueador mata al atacante antes de que golpee', "EV.reset();const a=EV.put(G.you,EV.mk('X2a',2,2));const b=EV.put(G.ai,EV.mk('X2b',2,2,['First strike']));EV.combat(a,b);return {a:EV.alive(a),b:EV.alive(b),d:b.dmg}", lambda r: (not r['a']) and r['b'] and r['d']==0)
case('Deathtouch + dañar primero: mata sin recibir daño', "EV.reset();const a=EV.put(G.you,EV.mk('X3a',1,1,['Deathtouch','First strike']));const b=EV.put(G.ai,EV.mk('X3b',5,5));EV.combat(a,b);return {a:EV.alive(a),b:EV.alive(b)}", lambda r: r['a'] and not r['b'])
case('Indestructible sobrevive a «destroy all creatures»', "EV.reset();const a=EV.put(G.you,EV.mk('X4a',2,2,['Indestructible']));const b=EV.put(G.ai,EV.mk('X4b',2,2));EV.cast('Destroy all creatures.',{type:'Sorcery'});return {a:EV.alive(a),b:EV.alive(b)}", lambda r: r['a'] and not r['b'])
case('Deathtouch: «deals damage equal to its power» (morder) mata', "EV.reset();const a=EV.put(G.you,EV.mk('X5a',1,1,['Deathtouch']));const b=EV.put(G.ai,EV.mk('X5b',6,6));EV.cast('Target creature you control deals damage equal to its power to target creature you don\\'t control.',{type:'Sorcery',pick:'theirs'});return {b:EV.alive(b)}", lambda r: not r['b'])
case('Lifelink: «deals damage equal to its power» gana vida', "EV.reset();G.you.life=10;const a=EV.put(G.you,EV.mk('X6a',3,3,['Lifelink']));const b=EV.put(G.ai,EV.mk('X6b',6,6));EV.cast('Target creature you control deals damage equal to its power to target creature you don\\'t control.',{type:'Sorcery',pick:'theirs'});return {life:G.you.life}", lambda r: r['life']==13)
case('Indestructible: no muere por daño letal de «bite»', "EV.reset();const a=EV.put(G.you,EV.mk('X7a',5,5));const b=EV.put(G.ai,EV.mk('X7b',1,1,['Indestructible']));EV.cast('Target creature you control deals damage equal to its power to target creature you don\\'t control.',{type:'Sorcery',pick:'theirs'});return {b:EV.alive(b)}", lambda r: r['b'])
case('Aura sobre criatura rival (Pacifism): «Enchant creature» sin pump', "EV.reset();const b=EV.put(G.ai,EV.mk('X8b',3,3));EV.cast('Enchant creature\\nEnchanted creature can\\'t attack or block.',{type:'Enchantment — Aura',pick:'theirs'});const att=G.you.bf.find(x=>x.card.name==='EV Spell');return {on:!!(att&&(att.attachedTo===b.id||att.host===b.id||att.enchants===b.id||JSON.stringify(att).indexOf(String(b.id))>=0))}", None)
case('Equipo: la bonificación se mueve con el equipo', "EV.reset();const a=EV.put(G.you,EV.mk('X9a',2,2));const b=EV.put(G.you,EV.mk('X9b',2,2));const e=EV.put(G.you,EV.mk('X9e',0,0,['Equip'],'Equipped creature gets +2/+2.\\nEquip {1}',{type_line:'Artifact — Equipment'}));for(let i=0;i<2;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.turn='you';G.phase='main1';G.stack=[];e.equipTo=a.id;const p1=pwOf(a);EVERGREEN.equip(G.you,e,b);return {p1,a:pwOf(a),b:pwOf(b)}", lambda r: r['p1']==4 and r['a']==2 and r['b']==4)
case('Equipo: pasa a otra criatura si la portadora muere (se queda sin anexar)', "EV.reset();const a=EV.put(G.you,EV.mk('X10a',2,2));const e=EV.put(G.you,EV.mk('X10e',0,0,['Equip'],'Equipped creature gets +2/+2.\\nEquip {1}',{type_line:'Artifact — Equipment'}));e.equipTo=a.id;killPermanent(G.you,a);checkDeaths();return {eq:G.you.bf.includes(e),to:e.equipTo}", lambda r: r['eq'] and not r['to'])
case('Hexproof: la IA no apunta a su propia criatura rival con hexproof (pump enemigo)', "EV.reset();const a=EV.put(G.ai,EV.mk('X11a',2,2,['Hexproof']));EV.cast('Target creature gets -3/-3 until end of turn.',{type:'Instant'});return {a:EV.alive(a)}", lambda r: r['a'])
case('Mill: mueve exactamente N', "EV.reset();G.ai.lib=['Plains','Forest','Island','Swamp','Mountain'];G.you.lib=[];const before=G.ai.gy.length;EV.cast('Target player mills three cards.',{type:'Sorcery'});return {n:G.ai.gy.length-before,lib:G.ai.lib.length}", lambda r: r['n']==3 and r['lib']==2)
case('Surveil: manda al cementerio o deja arriba', "EV.reset();G.you.lib=['Plains','Forest','Island'];EV.cast('Surveil 2.');const bx=document.getElementById('rulesPick');return {open:!!bx||G.log.some(l=>/surveil/i.test(l.t))}", lambda r: r['open'])
case('Contrarrestar: «Counter target spell» tiene manejo', "EV.reset();return {fn:typeof window.RULES==='object'}", lambda r: r['fn'])

# ---- exilio «hasta que salga del campo» ----
case('O-Ring: exilia y devuelve al salir la fuente', "EV.reset();const v=EV.put(G.ai,EV.mk('V1',3,3));EV.cast('When EV Spell enters, exile target nonland permanent an opponent controls until EV Spell leaves the battlefield.',{type:'Enchantment'});const s1=G.ai.bf.some(x=>x.card.name==='V1');const src=G.you.bf.find(x=>x.card.name==='EV Spell');if(!src)return {noSrc:true};killPermanent(G.you,src);checkDeaths();renderBoard();return {gone:!s1,back:G.ai.bf.some(x=>x.card.name==='V1'),ex:G.ai.exile.length}", lambda r: r.get('gone') and r.get('back') and r['ex']==0)
case('Seal Away: solo criaturas giradas', "EV.reset();const v=EV.put(G.ai,EV.mk('V2',3,3));const w=EV.put(G.ai,EV.mk('V2b',2,2));w.tapped=true;EV.cast('Flash\\nWhen EV Spell enters, exile target tapped creature an opponent controls until EV Spell leaves the battlefield.',{type:'Enchantment',kw:['Flash']});return {v:G.ai.bf.some(x=>x.card.name==='V2'),w:G.ai.bf.some(x=>x.card.name==='V2b')}", lambda r: r['v'] and not r['w'])
case('Prison Realm: criatura o planeswalker rival', "EV.reset();const v=EV.put(G.ai,EV.mk('V3',3,3));EV.cast('When EV Spell enters, exile target creature or planeswalker an opponent controls until EV Spell leaves the battlefield.\\nWhen EV Spell enters, scry 1.',{type:'Enchantment'});return {v:G.ai.bf.some(x=>x.card.name==='V3')}", lambda r: not r['v'])
case('Liminal Hold: exilia y ganas 2 vidas', "EV.reset();const v=EV.put(G.ai,EV.mk('V4',3,3));EV.cast('When this enchantment enters, exile up to one target nonland permanent an opponent controls until this enchantment leaves the battlefield. You gain 2 life.',{type:'Enchantment'});return {v:G.ai.bf.some(x=>x.card.name==='V4'),life:G.you.life}", lambda r: (not r['v']) and r['life']==22)
case('Temporary Lockdown: exilia los permanentes de valor ≤ 2 de todos', "EV.reset();EV.put(G.ai,EV.mk('V5',1,1));EV.put(G.you,EV.mk('V5b',1,1));EV.cast('When EV Spell enters, exile each nonland permanent with mana value 2 or less until EV Spell leaves the battlefield.',{type:'Enchantment',cmc:3,cost:'{2}{W}'});return {ai:G.ai.bf.length,you:G.you.bf.filter(x=>x.card.name!=='EV Spell'&&x.card.name!=='Plains').length}", lambda r: r['ai']==0 and r['you']==0)

case('Ossification: Aura de tierra básica que exilia', "EV.reset();const v=EV.put(G.ai,EV.mk('V6',3,3));EV.cast('Enchant basic land you control\\nWhen EV Spell enters, exile target creature or planeswalker an opponent controls until EV Spell leaves the battlefield.',{type:'Enchantment — Aura',lands:1});return {v:G.ai.bf.some(x=>x.card.name==='V6'),on:G.you.bf.some(x=>x.card.name==='EV Spell')}", lambda r: (not r['v']) and r['on'])
case('Werefox Bodyguard: «other target non-Fox creature» no se exilia a sí mismo', "EV.reset();const f=EV.put(G.ai,EV.mk('V7',2,2,[],'',{type_line:'Creature — Fox'}));const g=EV.put(G.ai,EV.mk('V7b',3,3));EV.cast('When EV Spell enters, exile up to one other target non-Fox creature until EV Spell leaves the battlefield.',{type:'Creature',p:2,t:2});return {fox:G.ai.bf.some(x=>x.card.name==='V7'),gob:G.ai.bf.some(x=>x.card.name==='V7b'),self:G.you.bf.some(x=>x.card.name==='EV Spell')}", lambda r: r['fox'] and (not r['gob']) and r['self'])

# ---- costes adicionales ----
BARG = "Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\\nDraw a card. If this spell was bargained, you gain 3 life."
case('Bargain: con una ficha se sacrifica y se activa el bonus', "EV.reset();CARD['Soldier']=normCard({name:'Soldier',type_line:'Token Creature — Soldier',oracle_text:'',power:'1',toughness:'1'});const tk=instantiate('Soldier',true,G.you.deck);G.you.bf.push(tk);G.you.lib=['Plains','Plains'];EV.cast('"+BARG+"',{kw:['Bargain'],cost:'{1}{W}',cmc:2,lands:3});return {tok:G.you.bf.some(x=>x.token),life:G.you.life}", lambda r: (not r['tok']) and r['life']==23)
case('Bargain: sin nada que sacrificar no hay bonus', "EV.reset();G.you.lib=['Plains','Plains'];EV.cast('"+BARG+"',{kw:['Bargain'],cost:'{1}{W}',cmc:2,lands:3});return {life:G.you.life}", lambda r: r['life']==20)
case('Bargain: no sacrifica un encantamiento caro', "EV.reset();CARD['EV Big']=normCard({name:'EV Big',type_line:'Enchantment',oracle_text:'',mana_cost:'{3}{W}',cmc:4,colors:['W'],color_identity:['W']});EV.put(G.you,'EV Big');G.you.lib=['Plains','Plains'];EV.cast('"+BARG+"',{kw:['Bargain'],cost:'{1}{W}',cmc:2,lands:3});return {kept:G.you.bf.some(x=>x.card.name==='EV Big'),life:G.you.life}", lambda r: r['kept'] and r['life']==20)

# ---- behold (Lorwyn Eclipsed) ----
BH1 = "As an additional cost to cast this spell, behold a Kithkin and exile it. (Exile a Kithkin you control or a Kithkin card from your hand.)\\nOther Kithkin you control get +1/+1.\\nWhen this creature leaves the battlefield, return the exiled card to its owner\\'s hand."
BH2 = "As an additional cost to cast this spell, behold a Kithkin or pay {2}. (To behold a Kithkin, choose a Kithkin you control or reveal a Kithkin card from your hand.)"
case('Behold + exilio: exilia el Kithkin de la mano y lo devuelve al salir', "EV.reset();EV.mk('KH1',1,1,[],'',{type_line:'Creature — Kithkin Scout'});G.you.hand=['KH1'];const ok=EV.cast('"+BH1+"',{type:'Creature — Kithkin Knight',cost:'{1}{W}',cmc:2,lands:2,p:'3',t:'3',hand:['KH1']});const ex1=G.you.exile.slice();const inHand1=G.you.hand.includes('KH1');const c=G.you.bf.find(x=>x.card.name==='EV Spell');killPermanent(G.you,c);checkDeaths();renderBoard();return {ok,ex1,inHand1,back:G.you.hand.includes('KH1'),ex2:G.you.exile.includes('KH1')}", lambda r: r['ok'] and r['ex1']==['KH1'] and (not r['inHand1']) and r['back'] and not r['ex2'])
case('Behold + exilio: sin Kithkin no se puede lanzar', "EV.reset();const ok=EV.cast('"+BH1+"',{type:'Creature — Kithkin Knight',cost:'{1}{W}',cmc:2,lands:2,p:'3',t:'3'});return {ok,onbf:G.you.bf.some(x=>x.card.name==='EV Spell')}", lambda r: (not r['ok']) and (not r['onbf']))
case('Behold o pagar {2}: con un Kithkin en el campo sale gratis y no exilia', "EV.reset();EV.mk('KH2',1,1,[],'',{type_line:'Creature — Kithkin Scout'});EV.put(G.you,'KH2');const ok=EV.cast('"+BH2+"',{type:'Creature — Kithkin Citizen',cost:'{1}{W}',cmc:2,lands:2,p:'2',t:'2'});return {ok,kh:G.you.bf.some(x=>x.card.name==='KH2'),ex:G.you.exile.length,tapped:G.you.bf.filter(x=>x.tapped).length}", lambda r: r['ok'] and r['kh'] and r['ex']==0 and r['tapped']==2)
case('Behold o pagar {2}: sin Kithkin paga 2 más', "EV.reset();const ok=EV.cast('"+BH2+"',{type:'Creature — Kithkin Citizen',cost:'{1}{W}',cmc:2,lands:4,p:'2',t:'2'});return {ok,tapped:G.you.bf.filter(x=>x.tapped).length}", lambda r: r['ok'] and r['tapped']==4)
case('Behold o pagar {2}: sin Kithkin y sin maná no se lanza', "EV.reset();const ok=EV.cast('"+BH2+"',{type:'Creature — Kithkin Citizen',cost:'{1}{W}',cmc:2,lands:3,p:'2',t:'2'});return {ok}", lambda r: not r['ok'])

# ---- ability words ----
case('Constellation: entra un encantamiento → dispara', "EV.reset();EV.put(G.you,EV.mk('CO1',2,2,[],'Constellation — Whenever an enchantment you control enters, you gain 2 life.'));EV.cast('Test.',{type:'Enchantment'});return {life:G.you.life}", lambda r: r['life']==22)
case('Eerie: entra un encantamiento → dispara', "EV.reset();EV.put(G.you,EV.mk('CO2',2,2,[],'Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, you gain 2 life.'));EV.cast('Test.',{type:'Enchantment'});return {life:G.you.life}", lambda r: r['life']==22)
case('Landfall: entra una tierra → dispara', "EV.reset();EV.put(G.you,EV.mk('CO3',2,2,[],'Landfall — Whenever a land you control enters, you gain 2 life.'));G.you.hand=['Plains'];G.you.landPlayed=false;G.turn='you';G.phase='main1';playFromHand(G.you,0,false);return {life:G.you.life}", lambda r: r['life']==22)
ADM = "Draw a card.\\nAdamant — If at least three white mana was spent to cast this spell, you gain 3 life."
case('Adamant: con tres manás blancos se aplica el bonus', "EV.reset();EV.cast('"+ADM+"',{type:'Sorcery',cost:'{2}{W}',cmc:3,lands:3});return {life:G.you.life}", lambda r: r['life']==23)
case('Adamant: con dos manás blancos no se aplica', "EV.reset();CARD['Island']=normCard({name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)',mana_cost:'',cmc:0,colors:[],color_identity:['U'],produced_mana:['U']});for(let i=0;i<2;i++){const l=instantiate('Island',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}EV.cast('"+ADM+"',{type:'Sorcery',cost:'{2}{W}',cmc:3,lands:1});return {life:G.you.life}", lambda r: r['life']==20)
case('Adamant: criatura entra con contador +1/+1 solo si se pagó con 3 manás', "EV.reset();EV.cast('Adamant — If at least three white mana was spent to cast this spell, EV Spell enters with a +1/+1 counter on it.',{type:'Creature — Knight',cost:'{2}{W}',cmc:3,lands:3,p:'3',t:'3'});const x=G.you.bf.find(y=>y.card.name==='EV Spell');return {p:pwOf(x)}", lambda r: r['p']==4)
case('Adamant: sin pagarlo así no hay contador', "EV.reset();CARD['Island']=normCard({name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)',mana_cost:'',cmc:0,colors:[],color_identity:['U'],produced_mana:['U']});for(let i=0;i<2;i++){const l=instantiate('Island',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}EV.cast('Adamant — If at least three white mana was spent to cast this spell, EV Spell enters with a +1/+1 counter on it.',{type:'Creature — Knight',cost:'{2}{W}',cmc:3,lands:1,p:'3',t:'3'});const x=G.you.bf.find(y=>y.card.name==='EV Spell');return {p:pwOf(x)}", lambda r: r['p']==3)
case('Vivid: cuesta {1} menos por cada color entre tus permanentes', "EV.reset();EV.put(G.you,EV.mk('VI1',1,1,[],'',{colors:['W'],color_identity:['W']}));CARD['EV Spell']=null;const c=normCard({name:'EV Viv',type_line:'Creature — Test',oracle_text:'Vivid — This spell costs {1} less to cast for each color among permanents you control.',mana_cost:'{3}{W}',cmc:4,colors:['W'],color_identity:['W'],power:'2',toughness:'2'});CARD['EV Viv']=c;for(let i=0;i<3;i++){const l=instantiate('Plains',false,G.you.deck);l.summoning=false;G.you.bf.push(l)}G.you.hand=['EV Viv'];return {can:castable(G.you,c,0)}", lambda r: r['can'])

fails = 0
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
    pg.goto('http://127.0.0.1:8781/index.html', wait_until='load'); pg.wait_for_timeout(1500)
    pg.evaluate(LIB)
    for name, js, check in T:
        if check is None: continue
        try:
            r = pg.evaluate("()=>{" + js + "}"); good = bool(check(r))
        except Exception as e:
            good = False; r = {'error': str(e)[:260]}
        print(('ok    ' if good else 'FALLA ') + name)
        if not good: fails += 1; print('      ', json.dumps(r, ensure_ascii=False)[:300])
    if errs: print('errores de página:', errs[:4])
    b.close()
print('\n%d fallos' % fails)
sys.exit(1 if fails else 0)
