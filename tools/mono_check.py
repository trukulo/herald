#!/usr/bin/env python3
"""Comprobación de comportamiento de js/rules_mono.js con el motor real (Chromium sin cabeza).
   Uso:  python3 tools/mono_check.py        (necesita: pip install playwright && playwright install chromium)
   Lanza cartas sintéticas y comprueba el estado final. Sin red: sirve la carpeta del proyecto en local."""
import json, sys, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 8771), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()

SETUP = r"""
(spec)=>{
  const mk=(n,t,p,tt,o,mc,cols)=>normCard({name:n,type_line:t,oracle_text:o||'',mana_cost:mc||'{1}',cmc:(mc||'{1}').split('{').length-1,colors:cols||[],color_identity:cols||[],power:p,toughness:tt});
  CARD['T Bear']=mk('T Bear','Creature — Bear','2','2');
  CARD['T Ogre']=mk('T Ogre','Creature — Ogre','4','4');
  CARD['T Foe']=mk('T Foe','Creature — Goblin','3','3');
  CARD['T Foe5']=mk('T Foe5','Creature — Giant','5','5');
  CARD['T Ench']=mk('T Ench','Enchantment','','','Test.','{1}{W}',['W']);
  CARD['T Devo']=mk('T Devo','Creature — Elf','1','1','','{B}{B}{B}',['B']);
  CARD['T Knight']=mk('T Knight','Creature — Human Knight','2','2','','{1}{W}',['W']);
  const card=mk('T Spell',spec.type,spec.p||'',spec.t||'',spec.text,spec.cost||'{0}',spec.cols||['W']);
  CARD['T Spell']=card;
  const dk=()=>({cards:[...Array(40)].map((_,i)=>'T Bear'),captain:null});
  G.over=false;G.mode='duel';G.turn='you';G.phase='main1';G.pending=null;G.busy=false;
  G.you=mkPlayer('Yo',dk(),0);G.ai=mkPlayer('IA',dk(),1);G.seats=[G.you,G.ai];G.alive=[true,true];G.log=[];
  const put=(P,n)=>{const x=instantiate(n,false,P.deck);x.summoning=false;P.bf.push(x);return x};
  (spec.mine||[]).forEach(n=>put(G.you,n)); (spec.foes||[]).forEach(n=>put(G.ai,n));
  G.you.lib=spec.lib||G.you.lib; G.you.gy=spec.gy||[]; G.you.hand=['T Spell'];
  if(spec.foeLife)G.ai.life=spec.foeLife;
  const ok=playFromHand(G.you,0,false);
  let g=0;while(g++<10){const bx=document.getElementById('rulesPick');if(!bx)break;
    const bs=[...bx.querySelectorAll('[data-i]:not([disabled])')];if(!bs.length){bx.remove();break}
    const want=(spec.pick||'theirs');let b=bs.find(x=>x.dataset.side===want&&(!spec.pickName||x.innerText.indexOf(spec.pickName)>=0))||bs.find(x=>spec.pickName&&x.innerText.indexOf(spec.pickName)>=0)||bs.find(x=>x.dataset.side===want)||bs[0];b.click()}
  const P=G.you,A=G.ai,f=x=>x.bf.map(y=>y.card.name+':'+pwOf(y)+'/'+thOf(y)+(y.dmg?'d'+y.dmg:'')+(y.tapped?'T':'')+(y.stun?'S'+y.stun:'')+'['+(y.card.kw||[]).join(',')+']');
  return {ok,you:{life:P.life,hand:P.hand,gy:P.gy,lib:P.lib.length,bf:f(P)},ai:{life:A.life,bf:f(A),gy:A.gy},log:G.log.map(l=>l.t)};
}
"""
T = []
def case(name, spec, check): T.append((name, spec, check))
has = lambda lst, s: any(s in x for x in lst)

case('pump +keywords (hexproof, indestructible)', dict(type='Instant', text='Target creature you control gets +2/+2 and gains hexproof and indestructible until end of turn.', mine=['T Bear'], foes=['T Foe'], pick='mine'),
     lambda r: has(r['you']['bf'], 'T Bear:4/4') and has(r['you']['bf'], 'hexproof,indestructible'))
case('gains keyword only', dict(type='Instant', text='Target creature gains deathtouch and lifelink until end of turn.', mine=['T Bear'], foes=['T Foe'], pick='mine'),
     lambda r: has(r['you']['bf'], 'deathtouch,lifelink'))
case('+3/-3 kills a 3-toughness creature', dict(type='Instant', text='Target creature gets +3/-3 until end of turn.', mine=['T Bear'], foes=['T Foe']),
     lambda r: not r['ai']['bf'] and 'T Foe' in r['ai']['gy'])
case('-X/-X with devotion', dict(type='Sorcery', text='Target creature an opponent controls gets -X/-X until end of turn, where X is your devotion to black.', mine=['T Devo'], foes=['T Foe'], cols=['B']),
     lambda r: not r['ai']['bf'])
case('mass pump +1/+3 y se endereza', dict(type='Instant', text='Creatures you control get +1/+3 until end of turn. Untap them.', mine=['T Bear', 'T Ogre'], foes=['T Foe']),
     lambda r: has(r['you']['bf'], 'T Bear:3/5') and has(r['you']['bf'], 'T Ogre:5/7'))
case('Bite: mi criatura hace daño igual a su fuerza', dict(type='Sorcery', text="Target creature you control deals damage equal to its power to target creature you don't control.", mine=['T Ogre'], foes=['T Foe'], pick='theirs', pickName='T Foe'),
     lambda r: not r['ai']['bf'])
case('daño igual al número de criaturas', dict(type='Instant', text='Spell deals damage to target creature equal to the number of creatures you control.', mine=['T Bear', 'T Ogre', 'T Devo'], foes=['T Foe']),
     lambda r: not r['ai']['bf'])
case('mirar 4 y quedarse con una (resto abajo)', dict(type='Instant', text='Look at the top four cards of your library. Put one of them into your hand and the rest on the bottom of your library in any order.', lib=['T Ogre', 'T Bear', 'T Bear', 'T Bear', 'T Foe', 'T Foe']),
     lambda r: len(r['you']['hand']) == 1 and r['you']['lib'] == 5)
case('mirar y revelar una criatura (filtro)', dict(type='Sorcery', text='Look at the top five cards of your library. You may reveal a creature card from among them and put it into your hand. Put the rest on the bottom of your library in a random order.', lib=['T Ench', 'T Ench', 'T Ogre', 'T Ench', 'T Ench', 'T Foe']),
     lambda r: r['you']['hand'] == ['T Ogre'] and r['you']['lib'] == 5)
case('buscar tierra básica a la mano', dict(type='Sorcery', text='Search your library for a basic land card, reveal it, put it into your hand, then shuffle.', lib=['T Bear', 'Plains', 'T Ogre']),
     lambda r: r['you']['hand'] == ['Plains'] and r['you']['lib'] == 2)
case('buscar tierra básica al campo girada', dict(type='Sorcery', text='Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.', lib=['T Bear', 'Forest', 'T Ogre']),
     lambda r: has(r['you']['bf'], 'Forest') and r['you']['lib'] == 2)
case('reanimar del cementerio al campo', dict(type='Sorcery', text='Return target creature card from your graveyard to the battlefield.', gy=['T Ogre', 'T Bear']),
     lambda r: any(x.startswith('T Ogre') or x.startswith('T Bear') for x in r['you']['bf']) and len(r['you']['gy']) == 1 + 1)
case('del cementerio a la mano (hasta dos)', dict(type='Sorcery', text='Return up to two target creature cards from your graveyard to your hand.', gy=['T Ogre', 'T Bear', 'T Ench']),
     lambda r: sorted(r['you']['hand']) == ['T Bear', 'T Ogre'] or len(r['you']['hand']) == 2)
case('devolver todas las criaturas de valor ≤2', dict(type='Sorcery', text='Return all creature cards with mana value 2 or less from your graveyard to the battlefield.', gy=['T Bear', 'T Knight', 'T Ogre']),
     lambda r: len(r['you']['bf']) >= 1)
case('rebote de criatura enemiga', dict(type='Instant', text="Return target creature an opponent controls to its owner's hand.", mine=['T Bear'], foes=['T Foe']),
     lambda r: not r['ai']['bf'])
case('destruir encantamiento', dict(type='Instant', text='Destroy target enchantment.', foes=['T Ench', 'T Foe']),
     lambda r: has(r['ai']['bf'], 'T Foe') and not has(r['ai']['bf'], 'T Ench'))
case('Gray Merchant: drenaje por devoción', dict(type='Sorcery', text='Each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way.', mine=['T Devo'], cols=['B']),
     lambda r: r['ai']['life'] == 17 and r['you']['life'] == 23)
case('ganar vida igual a la devoción', dict(type='Sorcery', text='You gain life equal to your devotion to black.', mine=['T Devo'], cols=['B']),
     lambda r: r['you']['life'] == 23)
case('robar según criaturas (where X)', dict(type='Sorcery', text='Draw X cards, where X is the number of creatures you control.', mine=['T Bear', 'T Ogre'], cols=['U']),
     lambda r: len(r['you']['hand']) == 2)
case('amasar', dict(type='Sorcery', text='Amass Zombies 2.', mine=['T Bear'], cols=['B']),
     lambda r: has(r['you']['bf'], 'Army:2/2') or has(r['you']['bf'], 'Zombie Army'))
case('contador de keyword', dict(type='Sorcery', text='Put a flying counter on target creature you control.', mine=['T Bear'], cols=['W'], pick='mine'),
     lambda r: has(r['you']['bf'], 'flying'))
case('girar y aturdir', dict(type='Sorcery', text="Tap target creature an opponent controls. Put a stun counter on it.", foes=['T Foe']),
     lambda r: has(r['ai']['bf'], 'T Foe:3/3TS1'))
case('duplicar la fuerza', dict(type='Instant', text="Double target creature's power until end of turn.", mine=['T Ogre'], foes=[], pick='mine'),
     lambda r: has(r['you']['bf'], 'T Ogre:8/4'))
case('el texto restante se sigue resolviendo (pump + Scry)', dict(type='Instant', text='Target creature gets +2/+1 and gains haste until end of turn. Scry 1.', mine=['T Bear'], foes=['T Foe'], pick='mine'),
     lambda r: has(r['you']['bf'], 'T Bear:4/3') and has(r['log'], 'Scry'))

STUN = r"""()=>{
  const A=G.ai; const x=A.bf[0]; x.tapped=true; x.stun=1;
  untapAll(A); const a=[x.tapped,x.stun];
  untapAll(A); const b=[x.tapped,x.stun];
  return {a,b};
}"""

THREAT = r"""()=>{
  const r1={you:G.you.bf.map(x=>x.card.name+(x.tapped?'T':'')),ai:G.ai.bf.map(x=>x.card.name)};
  window.__rulesMono.endThreats();
  const r2={you:G.you.bf.map(x=>x.card.name),ai:G.ai.bf.map(x=>x.card.name)};
  return {r1,r2};
}"""
fails = 0
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    pg.on('console', lambda m: errs.append('WARN ' + m.text[:160]) if m.type == 'warning' and 'rules_mono' in m.text else None)
    pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
    pg.goto('http://127.0.0.1:8771/index.html', wait_until='load'); pg.wait_for_timeout(1500)
    for name, spec, check in T:
        try:
            r = pg.evaluate(SETUP, spec); good = bool(check(r))
        except Exception as e:
            good = False; r = {'error': str(e)[:200]}
        print(('ok    ' if good else 'FALLA ') + name)
        if not good:
            fails += 1; print('      ', json.dumps(r, ensure_ascii=False)[:420])
    pg.evaluate(SETUP, dict(type='Instant', text='Test.', foes=['T Foe']))
    s = pg.evaluate(STUN)
    good = s['a'] == [True, 0] and s['b'][0] is False
    print(('ok    ' if good else 'FALLA ') + 'el aturdimiento mantiene girada una fase de enderezar'); fails += 0 if good else 1
    pg.evaluate(SETUP, dict(type='Sorcery', text='Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn.', foes=['T Foe5'], cols=['R']))
    t = pg.evaluate(THREAT)
    good = 'T Foe5' in t['r1']['you'] and not t['r1']['ai'] and 'T Foe5' in t['r2']['ai'] and 'T Foe5' not in t['r2']['you']
    print(('ok    ' if good else 'FALLA ') + 'robar criatura hasta el fin del turno y devolverla'); fails += 0 if good else 1
    if not good: print('      ', json.dumps(t))
    pg.evaluate(SETUP, dict(type='Sorcery', text='Gain control of target creature with mana value 3 or less until end of turn. Untap that creature. It gains haste until end of turn. Sacrifice it at the beginning of the next end step.', foes=['T Foe'], cols=['R']))
    t = pg.evaluate(THREAT)
    good = 'T Foe' in t['r1']['you'] and 'T Foe' not in t['r2']['you'] and 'T Foe' not in t['r2']['ai']
    print(('ok    ' if good else 'FALLA ') + 'robar y sacrificar al final del turno'); fails += 0 if good else 1
    if not good: print('      ', json.dumps(t))
    if errs: print('errores de página:', errs[:5]); fails += 1
    b.close()
print('\n%d/%d correctas' % (len(T) + 3 - fails, len(T) + 3))
sys.exit(1 if fails else 0)
