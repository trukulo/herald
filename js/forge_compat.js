/* Forge compatibility core for Magic TruTools.
 * Independent JavaScript implementation. It does not copy Card-Forge Java
 * implementation or its engine-specific card scripts.
 */
(function (root) {
  'use strict';

  const NUM_WORDS = {a:1, an:1, one:1, two:2, three:3, four:4, five:5,
    six:6, seven:7, eight:8, nine:9, ten:10};

  /* Texto de reglas en inglés (`en` es la copia explícita, `oracle` es
     Scryfall). Nunca el texto traducido que se muestra en la carta. */
  function enText(c) { return String((c && (c.en || c.oracle_en || c.oracle)) || ''); }

  function numberFrom(value) {
    if (/^\d+$/.test(String(value))) return Number(value);
    return NUM_WORDS[String(value || '').toLowerCase()] || 0;
  }

  /* El estado vive en la constante `G` de cada tablero (declaración léxica),
     no en `window.G`: hay que resolverla con `typeof` o la foto sale vacía. */
  function currentGame() {
    try { if (root.G) return root.G; } catch (e) {}
    try { if (typeof G !== 'undefined' && G) return G; } catch (e) {}
    return null;
  }

  /* Foto del estado por jugador **y por facetas** (F1.1 del plan: un efecto, una
     vez). Se mira cada zona y la vida por separado, no un resumen de todo: así
     una carta con dos efectos no pierde el segundo porque el motor base ya haya
     movido otra cosa. En «Destroy target creature. You gain 3 life.» el motor
     destruye (campo) y el compilador sigue viendo la vida intacta, de modo que
     cobra las 3 vidas una vez y solo una. */
  function stateSnapshot() {
    const G = currentGame();
    if (!G) return null;
    const side = p => p ? {
      life: p.life | 0,
      hand: (p.hand || []).length,
      field: (p.bf || []).length,
      graveyard: (p.gy || []).length,
      library: (p.deck || []).length,
      exiled: (p.exile || p.ex || []).length,
      marks: (p.bf || []).reduce((n, x) => n + (x.a || 0) + (x.b || 0) + (x.dmg || 0) +
        (x.tapped ? 1 : 0) + (x.loyalty || 0), 0)
    } : null;
    return {you: side(G.you), ai: side(G.ai)};
  }

  /* ¿El motor base ya movió esta faceta de este jugador? Sin foto (una llamada
     directa al compilador, como en el banco de pruebas) se contesta que no. */
  function movedByBase(snap, player, facet) {
    if (!snap || !player) return false;
    const G = currentGame();
    const who = G && player === G.you ? 'you' : 'ai';
    const before = snap.before && snap.before[who];
    const after = snap.after && snap.after[who];
    return !!(before && after && before[facet] !== after[facet]);
  }

  function splitSentences(text) {
    return String(text || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\n+/g, '. ')
      .split(/\.(?:\s+|$)/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  class Zone {
    constructor(name, owner) {
      this.name = name;
      this.owner = owner || null;
      this.cards = [];
    }
    add(card) { if (card && !this.cards.includes(card)) this.cards.push(card); return card; }
    remove(card) {
      const i = this.cards.indexOf(card);
      if (i >= 0) return this.cards.splice(i, 1)[0];
      return null;
    }
  }

  class Stack {
    constructor() { this.items = []; }
    push(item) { this.items.push(item); return item; }
    pop() { return this.items.pop() || null; }
    resolve() {
      const item = this.pop();
      if (item && typeof item.resolve === 'function') item.resolve();
      return item;
    }
    empty() { return this.items.length === 0; }
  }

  class TurnTracker {
    constructor() { this.turn = 0; this.step = 'beginning'; this.active = null; }
    advance() { this.turn++; this.step = 'untap'; }
  }

  class TriggerManager {
    constructor() { this.handlers = []; this.events = []; }
    on(event, handler) { this.handlers.push({event, handler}); return () => this.off(event, handler); }
    off(event, handler) { this.handlers = this.handlers.filter(h => h.event !== event || h.handler !== handler); }
    emit(event, data) {
      this.events.push({event, data, at: Date.now()});
      const copy = this.handlers.filter(h => h.event === event).map(h => h.handler);
      copy.forEach(handler => handler(data || {}));
    }
  }

  class ReplacementManager {
    constructor() { this.rules = []; }
    add(rule) { this.rules.push(rule); return () => { this.rules = this.rules.filter(r => r !== rule); }; }
    apply(event, value, context) {
      let result = value;
      for (const rule of this.rules) {
        if (rule.event === event && rule.matches(context || {})) result = rule.replace(result, context || {});
      }
      return result;
    }
  }

  class TargetResolver {
    constructor(game) { this.game = game; }
    player(value, source) {
      const G = this.game || root.G;
      if (!G) return null;
      if (value === 'you') return G.you === source ? G.you : G.you;
      if (value === 'opponent' || value === 'that opponent') return source && source === G.you ? G.ai : G.you;
      if (value === 'each opponent') return [G.you, G.ai];
      if (value === 'each player') return [G.you, G.ai].filter(Boolean);
      return null;
    }
  }

  class AbilityCompiler {
    compile(card) {
      /* Siempre inglés: `en` (copia explícita) u `oracle` (Scryfall). El texto
         traducido que se muestra en la carta no se compila. */
      const oracle = String(card && (card.en || card.oracle_en || card.oracle) || '');
      /* Las cláusulas condicionadas a un coste opcional («if this spell was kicked/bargained», «if the gift was promised»…)
         las resuelve la capa de ese coste; aquí se aplicarían siempre, aunque no se hubiera pagado. */
      const OPTIONAL_COND = /\bif (?:it|this (?:spell|creature|permanent|card)|that spell) (?:was|were) (?:kicked|bargained|promised|foretold|evoked|escaped|cast from|cast with|cast using)|\bif (?:the )?gift (?:was )?promised|\bif (?:this spell )?(?:was )?(?:kicked|bargained)\b|\bif you (?:did not|didn['’]t) (?:pay|sacrifice|discard)|\bif at least three (?:white|blue|black|red|green) mana was spent/i;
      const clauses = splitSentences(oracle).filter(t => !OPTIONAL_COND.test(t));
      const abilities = [];
      const properties = [];
      if(/\bhexproof\b/i.test(oracle))properties.push('hexproof');
      if(/\bward\b/i.test(oracle))properties.push('ward');
      if(/\bprotection from\b/i.test(oracle))properties.push('protection');
      if(/\bprevent/i.test(oracle))properties.push('prevent');
      if(/\bflash\b/i.test(oracle))properties.push('flash');
      if(/\bequip\b/i.test(oracle))properties.push('equip');
      if(/\bcrew\b/i.test(oracle))properties.push('crew');
      if(/\blandfall\b/i.test(oracle))properties.push('landfall');
      if(/\btransform\b/i.test(oracle)||String(card.layout||'').toLowerCase().includes('transform'))properties.push('transform');
      if(/\bprepare|prepared\b/i.test(oracle))properties.push('prepared');
      if(/\bsaga\b/i.test(oracle)||String(card.type||'').toLowerCase().includes('saga'))properties.push('saga');
      clauses.forEach((text, index) => {
        const lower = text.toLowerCase();
        const nDraw = lower.match(/\bdraw (?:a|one|(?:\d+)|two|three|four|five)\b/);
        const nLife = lower.match(/\byou gain (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const nGainTarget = lower.match(/\b(?:target player|that player) gains (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const nLoseYou = lower.match(/\byou lose (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const nLoseTarget = lower.match(/\b(?:target player|that player) loses (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const nLoseOpp = lower.match(/\b(?:target opponent|that opponent) loses (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const nLoseEachOpp = lower.match(/\beach opponent loses (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const nLoseEach = lower.match(/\beach player loses (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) life\b/);
        const counterSpell = /\bcounter target (?:spell|noncreature spell)\b/i.test(text);
        const gainControl = /\bgain control of target\b|\byou gain control\b/i.test(text);
        const copyEffect = /\bcopy (?:target|that|this)\b|\bcreate a copy of\b/i.test(text);
        const untapEffect = /\buntap (?:target|each|all)\b/i.test(text);
        const dmgFace = lower.match(/\bdeals? (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) damage to (?:target opponent|target player|each opponent|the player or planeswalker)\b/);
        const counter = lower.match(/\bput (?:a|one|(?:\d+)|two|three|four|five|six|seven|eight|nine|ten) \+1\/\+1 counters?\b/);
        const mill = lower.match(/\b(?:mill|puts? .* from (?:the|each) player'?s library) (\d+|a|one|two|three|four|five|six|seven|eight|nine|ten) cards?\b/);
        const returnGy = /\breturn .* from (?:your|a|the) graveyard\b/i.test(text);
        const searchLib = /\bsearch (?:your library|your graveyard, hand, and\/or library)\b/i.test(text);
        const token = /\b(?:create|creates?|put).*(?:token|treasure|clue|food|soldier|zombie|spirit|artifact)\b/i.test(text);
        const sacrifice = /\bsacrifice\b/i.test(text);
        const exile = /\bexile\b/i.test(text);
        const trig = /\b(?:when|whenever|at the beginning|at end of|before)\b/i.test(text);

        const effects = [];
        if (nDraw) effects.push({kind:'draw', amount: numberFrom((nDraw[0].match(/\b(a|one|two|three|four|five|\d+)\b/) || [,'one'])[1])});
        if (nLife) effects.push({kind:'gainLife', amount:numberFrom(nLife[1]), target:'you'});
        if (nGainTarget) effects.push({kind:'gainLife', amount:numberFrom(nGainTarget[1]), target:'target player'});
        if (nLoseYou) effects.push({kind:'loseLife', amount:numberFrom(nLoseYou[1]), target:'you'});
        if (nLoseTarget) effects.push({kind:'loseLife', amount:numberFrom(nLoseTarget[1]), target:'target player'});
        if (nLoseOpp) effects.push({kind:'loseLife', amount:numberFrom(nLoseOpp[1]), target:'opponent'});
        if (nLoseEachOpp) effects.push({kind:'loseLife', amount:numberFrom(nLoseEachOpp[1]), target:'each opponent'});
        if (nLoseEach) effects.push({kind:'loseLife', amount:numberFrom(nLoseEach[1]), target:'each player'});
        if (dmgFace) effects.push({kind:'damageFace', amount:numberFrom(dmgFace[1])});
        if (counterSpell) effects.push({kind:'counterSpell', text});
        if (gainControl) effects.push({kind:'gainControl', text});
        if (copyEffect) effects.push({kind:'copy', text});
        if (untapEffect) effects.push({kind:'untap', text});
        if (counter) effects.push({kind:'counter'});
        if (mill) effects.push({kind:'mill', amount:numberFrom(mill[1])});
        if (returnGy) effects.push({kind:'returnFromGraveyard', text});
        if (searchLib) effects.push({kind:'searchLibrary', text});
        if (token) effects.push({kind:'createToken', text});
        if (exile) effects.push({kind:'exile', text});
        if (sacrifice) effects.push({kind:'sacrifice', text});

        if (trig) abilities.push({kind:'trigger', text, index, effects});
        else if (effects.length) abilities.push({kind:'resolve', text, index, effects});
      });
      abilities.properties=properties;
      return abilities;
    }

    compileAll(cards) {
      const out = [];
      (cards || []).forEach(card => out.push({name:card.name, set:card.set, abilities:this.compile(card)}));
      return out;
    }
  }

  class ForgeCompatEngine {
    constructor() {
      this.version = '1.0.0';
      this.stack = new Stack();
      this.turn = new TurnTracker();
      this.triggers = new TriggerManager();
      this.replacements = new ReplacementManager();
      this.compiler = new AbilityCompiler();
      this.zones = new Map();
      this.installed = false;
    }

    zone(name, owner) {
      const key = `${owner && owner.name || 'shared'}:${name}`;
      if (!this.zones.has(key)) this.zones.set(key, new Zone(name, owner));
      return this.zones.get(key);
    }

    pushStack(item) { return this.stack.push(item); }
    resolveTop() { return this.stack.resolve(); }
    counterTop(reason) {
      const item=this.stack.pop();
      if(item&&typeof root.logLine==='function')root.logLine((reason||'Spell')+' countered: '+(item.sourceName||item.card&&item.card.name||'Spell'),'sys');
      return item;
    }

    planCard(card) { return this.compiler.compile(card); }

    countInText(text) {
      const m = String(text || '').match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
      return m ? numberFrom(m[1]) : 0;
    }

    gainLife(player, amount, source) {
      if (!player || amount <= 0) return 0;
      const old = player.life;
      const replaced = this.replacements.apply('gainLife', amount, {player, source});
      player.life += replaced;
      this.triggers.emit('gainLife', {player, amount:replaced, source});
      return player.life - old;
    }

    loseLife(player, amount, source) {
      if (!player || amount <= 0) return 0;
      const old = player.life;
      const replaced = this.replacements.apply('loseLife', amount, {player, source});
      player.life -= replaced;
      this.triggers.emit('loseLife', {player, amount:replaced, source});
      if (typeof root.checkLife === 'function') root.checkLife();
      return old - player.life;
    }

    damagePlayer(player, amount, source) {
      if (!player || amount <= 0) return 0;
      /* Único camino: el embudo de la capa rules-core, que es quien sabe de
         protección y de escudos (Forge: keyword/Protection.java y
         replacement/ReplaceDamage.java). Restar aquí la vida a pelo cobraba dos
         veces la parte prevenida; no hay respaldo porque la capa va enlazada en
         los cuatro tableros. */
      const dealt = root.RULES.dealDamage(player, player, amount, null, String(source || ''), 'spell');
      if (dealt > 0) this.triggers.emit('damage', {player, amount: dealt, source});
      return dealt;
    }

    /* Aplica lo que el motor base no movió, **faceta a faceta** (`snap` trae la
       foto de antes y la de después de la llamada base). Cada efecto mira solo la
       parte del estado que él toca: vida del jugador que la recibe, campo del que
       gana el control, marcas del que desgira… */
    resolveMissingEffects(sourcePlayer, card, sourceName, snap) {
      if (!sourcePlayer || !card) return {handled:false, effects:[]};
      const G = currentGame();
      const opponent = sourcePlayer === (G && G.you) ? (G && G.ai) : (G && G.you);
      const plan = this.planCard(card);
      const moved = (player, facet) => movedByBase(snap, player, facet);
      let handled = false;
      const effects = [];

      plan.filter(a => a.kind === 'resolve').forEach(ability => {
        ability.effects.forEach(effect => {
          if (effect.kind === 'gainLife') {
            /* «target player gains N life» no elige objetivo aquí: se cobra al
               lanzador, como hasta ahora (elegir es cosa del motor). */
            /* «its controller gains N life» (Ajani −3): la vida es del dueño del
               objetivo, que aquí es el rival */
            const toFoe = /(?:its|that [a-z]+'s) controller gains \d+ life/i.test(String(card.oracle || ''));
            const gainer = toFoe && opponent ? opponent : sourcePlayer;
            if (moved(gainer, 'life')) return;
            handled = true;
            effects.push(effect);
            this.gainLife(gainer, effect.amount, sourceName);
          } else if (effect.kind === 'loseLife') {
            const who = effect.target === 'each player' ? [G && G.you, G && G.ai]
              : effect.target === 'each opponent' ? [G && G.you, G && G.ai].filter(p => p && p !== sourcePlayer)
              : effect.target === 'you' ? [sourcePlayer]
              : [opponent];
            const pending = who.filter(p => p && !moved(p, 'life'));
            if (!pending.length) return;
            handled = true;
            effects.push(effect);
            pending.forEach(p => this.loseLife(p, effect.amount, sourceName));
          } else if (effect.kind === 'draw') {
            /* «Draw two cards» que el motor no robó: se roba por la función
               real, que es la que dispara el trigger de robo. */
            if (moved(sourcePlayer, 'hand') || moved(sourcePlayer, 'library')) return;
            handled = true;
            effects.push(effect);
            const n = Math.max(0, effect.amount | 0);
            if (n && typeof root.draw === 'function') root.draw(sourcePlayer, n);
            else if (n) {
              for (let i = 0; i < n; i++) {
                const c = (sourcePlayer.deck || sourcePlayer.lib || []).shift();
                if (c) (sourcePlayer.hand || []).push(c);
              }
            }
          } else if (effect.kind === 'damageFace') {
            if (!opponent || moved(opponent, 'life')) return;
            handled = true;
            effects.push(effect);
            this.damagePlayer(opponent, effect.amount, sourceName);
          } else if (effect.kind === 'counterSpell') {
            /* Legado: los contrarrestos de verdad los lleva la pila (`stack-layer`);
               esta marca solo queda para los hechizos con modo, que no pasan por ella. */
            handled = true;
            effects.push(effect);
            sourcePlayer.counterReady = sourcePlayer.counterReady || [];
            sourcePlayer.counterReady.push({source:sourceName,at:Date.now()});
            if (typeof root.logLine==='function') { const g2=currentGame(); root.logLine('Counter ready: '+sourceName, sourcePlayer===(g2&&g2.you)?'you':'ai'); }
          } else if (effect.kind === 'gainControl') {
            if (!opponent || moved(opponent, 'field') || moved(sourcePlayer, 'field')) return;
            handled=true;effects.push(effect);
            const foe=opponent;
            if(G&&foe&&Array.isArray(foe.bf)&&foe.bf.length){
              const perm=foe.bf[0];
              foe.bf=foe.bf.filter(x=>x!==perm);sourcePlayer.bf.push(perm);
              if(typeof root.logLine==='function')root.logLine('Gained control: '+(perm.card&&perm.card.name||perm.name),sourcePlayer===G.you?'you':'ai');
            }
          } else if (effect.kind === 'copy') {
            if (moved(sourcePlayer, 'field')) return;
            handled=true;effects.push(effect);
            if(typeof root.instantiate==='function'&&card.name){
              const copy=root.instantiate(card.name,false,sourcePlayer.deck||{});
              if(copy)sourcePlayer.bf.push(copy);
            }
          } else if (effect.kind === 'untap') {
            if (moved(sourcePlayer, 'marks')) return;
            handled=true;effects.push(effect);
            (sourcePlayer.bf||[]).forEach(x=>x.tapped=false);
          }
        });
      });
      if (handled && typeof root.renderBoard === 'function') root.renderBoard();
      return {handled, effects};
    }

    install() {
      if (this.installed) return true;
      this.installed = true;

      if (typeof root.applySpell === 'function') {
        const original = root.applySpell;
        const engine = this;
        root.applySpell = function (player, card, sourceName, quiet, self) {
          const before = stateSnapshot();
          /* `self` es el permanente que dispara la habilidad: sin reenviarlo,
             «this creature» de una habilidad disparada apunta a otra criatura. */
          const did = original.call(this, player, card, sourceName, quiet, self);
          /* Se pasa al compilador la foto de antes y la de después: él decide, por
             efecto y por faceta, qué falta aplicar (F1.1). */
          const compat = engine.resolveMissingEffects(player, card, sourceName,
            {before, after: stateSnapshot()});
          return did || compat.handled;
        };
      }

      if (typeof root.draw === 'function') {
        const originalDraw = root.draw;
        const engine = this;
        root.draw = function (player, amount) {
          const result = originalDraw.call(this, player, amount);
          engine.triggers.emit('draw', {player, amount:amount || 1});
          return result;
        };
      }

      if (typeof root.killPermanent === 'function') {
        const originalKill = root.killPermanent;
        const engine = this;
        root.killPermanent = function (player, permanent) {
          const result = originalKill.call(this, player, permanent);
          if (result) engine.triggers.emit('dies', {player, permanent});
          return result;
        };
      }

      if (typeof root.checkLife === 'function') {
        const originalCheckLife = root.checkLife;
        const engine = this;
        root.checkLife = function () {
          const result = originalCheckLife.call(this);
          engine.triggers.emit('stateBasedLifeCheck', {game:root.G || null});
          return result;
        };
      }

      if (typeof root.bestTargets === 'function') {
        const originalBestTargets = root.bestTargets;
        const engine = this;
        root.bestTargets = function (player, role) {
          const list = originalBestTargets.call(this, player, role) || [];
          if (role !== 'foe') return list;
          return list.filter(target => {
            if (!target || !target.card) return true;
            const oracle = String(enText(target.card) || '').toLowerCase();
            if (/\bhexproof\b/.test(oracle) && !/\bhexproof\s+from\b/.test(oracle)) return false;
            if (/\bprotection from\b/.test(oracle) && root.G && root.G._src) {
              const srcText=String(root.G._src.card&&root.G._src.card.oracle||'').toLowerCase();
              const srcColors=(root.G._src.card&&root.G._src.card.ci||[]).join('').toLowerCase();
              const protects=oracle.match(/protection from ([a-z]+)/g)||[];
              const blocked=protects.some(p=>{
                const c=p.replace('protection from ','').trim();
                return srcText.includes(c)||srcColors.includes({white:'w',blue:'u',black:'b',red:'r',green:'g'}[c]||'');
              });
              if(blocked)return false;
            }
            if (/\bward\b/.test(oracle)) {
              engine.replacements.add({
                event:'ward', matches:c=>c.target===target,
                replace:(value)=>{engine.triggers.emit('ward',{target,player});return value}
              });
            }
            return true;
          });
        };
      }

      if (typeof root.startGame === 'function') {
        root.__forgeCompat = this;
      }
      return true;
    }

    async analyze(cards) {
      const data = cards || [];
      const plan = this.compiler.compileAll(data);
      const categories = {
        triggers:0, resolves:0, life:0, draw:0, counters:0,
        tokens:0, exile:0, graveyard:0, library:0, sacrifice:0,
        properties:{}
      };
      plan.forEach(entry => {
        (entry.abilities.properties||[]).forEach(prop=>{
          categories.properties[prop]=(categories.properties[prop]||0)+1;
        });
        entry.abilities.forEach(a=>{
        if (a.kind === 'trigger') categories.triggers++;
        if (a.kind === 'resolve') categories.resolves++;
        a.effects.forEach(e => {
          if (/Life|Life/.test(e.kind)) categories.life++;
          if (e.kind === 'draw') categories.draw++;
          if (e.kind === 'counter') categories.counters++;
          if (e.kind === 'createToken') categories.tokens++;
          if (e.kind === 'exile') categories.exile++;
          if (e.kind === 'returnFromGraveyard') categories.graveyard++;
          if (e.kind === 'searchLibrary') categories.library++;
          if (e.kind === 'sacrifice') categories.sacrifice++;
        });
        });
      });
      return {cardCount:data.length, planCount:plan.length, categories};
    }
  }

  const engine = new ForgeCompatEngine();
  root.ForgeCompat = engine;
  root.ForgeCompatCompiler = AbilityCompiler;
  root.ForgeCompatEngine = ForgeCompatEngine;
  root.__forgeCompat = engine;
  root.addEventListener && root.addEventListener('DOMContentLoaded', () => engine.install());
  if (root.document && root.document.readyState === 'complete') engine.install();
})(window);
