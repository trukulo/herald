/* Herald · habilidades explicadas junto al zoom de la carta.
   Al ampliar una carta (ratón, Tab o pulsación larga) aparece a su lado un panel con cada habilidad que lleva
   (Vuela, Vínculo vital, Arrollar…) y una explicación corta en el idioma elegido; en planeswalkers y sagas explica
   también cómo funcionan. No toca el zoom: lo escucha. El texto de las explicaciones es propio, no el de reglas. */
(function () {
  'use strict';
  if (window.__ZOOM_ABILITIES__) return;
  window.__ZOOM_ABILITIES__ = true;

  var ICON = {
    flying: '🕊️', reach: '🕸️', trample: '🐾', 'first strike': '⚔️', 'double strike': '⚔️', deathtouch: '☠️', lifelink: '❤️',
    vigilance: '👁️', haste: '⚡', menace: '👥', defender: '🛡️', hexproof: '✨', shroud: '🚫', indestructible: '💎', ward: '🔰',
    prowess: '🔥', flash: '⚡', equip: '🔧', protection: '🛡️', cycling: '🔄', kicker: '➕', scry: '🔮', surveil: '🔮',
    proliferate: '📈', convoke: '🤝', planeswalker: '✦', saga: '📜'
  };
  var ORDER = ['flying', 'reach', 'trample', 'first strike', 'double strike', 'deathtouch', 'lifelink', 'vigilance', 'haste', 'menace', 'defender',
    'hexproof', 'shroud', 'indestructible', 'ward', 'protection', 'prowess', 'flash', 'equip', 'cycling', 'kicker', 'scry', 'surveil', 'proliferate', 'convoke'];

  /* nombre en cada idioma: se reutiliza el de las chapas del tablero (KW_LABEL) y aquí solo lo que falta */
  var EXTRA = {
    shroud: { es: 'Velo', en: 'Shroud', fr: 'Linceul' }, protection: { es: 'Protección', en: 'Protection', fr: 'Protection' },
    cycling: { es: 'Reciclar', en: 'Cycling', fr: 'Cycling' }, kicker: { es: 'Potenciar', en: 'Kicker', fr: 'Kicker' },
    scry: { es: 'Adivinar', en: 'Scry', fr: 'Scry' }, surveil: { es: 'Vigilar', en: 'Surveil', fr: 'Surveil' },
    proliferate: { es: 'Proliferar', en: 'Proliferate', fr: 'Proliférer' }, convoke: { es: 'Convocar', en: 'Convoke', fr: 'Convoke' },
    planeswalker: { es: 'Planeswalker', en: 'Planeswalker', fr: 'Planeswalker' }, saga: { es: 'Saga', en: 'Saga', fr: 'Saga' }
  };

  var D = {
    es: {
      flying: 'Solo puede ser bloqueada por criaturas con Vuela o con Alcance.',
      reach: 'Puede bloquear a las criaturas que vuelan.',
      trample: 'Si le sobra daño después de acabar con el bloqueador, el resto va al jugador o planeswalker al que ataca.',
      'first strike': 'Hace su daño de combate antes que las demás: si acaba con el rival primero, no recibe daño.',
      'double strike': 'Hace daño de combate dos veces: en el golpe inicial y en el normal.',
      deathtouch: 'Basta cualquier cantidad de daño suyo a una criatura para destruirla.',
      lifelink: 'El daño que hace también te da esa misma cantidad de vidas.',
      vigilance: 'Atacar no la gira, así que sigue disponible para bloquear.',
      haste: 'Puede atacar y usar habilidades de girar en el mismo turno en que entra.',
      menace: 'Solo puede ser bloqueada por dos o más criaturas a la vez.',
      defender: 'No puede atacar.',
      hexproof: 'Tus rivales no pueden elegirla como objetivo de sus hechizos ni habilidades.',
      shroud: 'Nadie puede elegirla como objetivo, ni siquiera tú.',
      indestructible: 'No la destruyen el daño ni los efectos de «destruir». Aun así puede ser exiliada, sacrificada o morir por resistencia 0.',
      ward: 'Si un rival la elige como objetivo, debe pagar el coste indicado o su hechizo o habilidad se anula.',
      protection: 'No puede ser dañada, bloqueada, equipada, encantada ni elegida como objetivo por lo que tenga la cualidad indicada.',
      prowess: 'Cada vez que lanzas un hechizo que no sea de criatura, recibe +1/+1 hasta el final del turno.',
      flash: 'Puedes lanzarla en cualquier momento en que podrías lanzar un instantáneo.',
      equip: 'Paga su coste para unir este equipo a una criatura tuya. Solo en tu fase principal.',
      cycling: 'Paga su coste y descártala para robar una carta.',
      kicker: 'Puedes pagar un coste adicional al lanzarla para conseguir un efecto extra.',
      scry: 'Mira las primeras cartas de tu biblioteca y decide cuáles se quedan arriba y cuáles van al fondo.',
      surveil: 'Mira las primeras cartas de tu biblioteca y decide cuáles se quedan arriba y cuáles van al cementerio.',
      proliferate: 'Elige permanentes o jugadores que tengan contadores y añade uno más de cada tipo.',
      convoke: 'Tus criaturas pueden girarse para ayudar a pagar este hechizo.',
      planeswalker: 'Una vez por turno, en tu fase principal, activa una de sus habilidades de lealtad: las «+» suben su lealtad y las «−» la bajan. Con 0 de lealtad se va al cementerio. Los rivales pueden atacarlo. Selecciónalo en tu campo para usarlo.',
      saga: 'Cada turno recibe un contador de relato y resuelve el capítulo siguiente. Tras el último capítulo se sacrifica.'
    },
    en: {
      flying: 'Can only be blocked by creatures with Flying or Reach.',
      reach: 'Can block creatures that fly.',
      trample: 'If damage is left after dealing with the blocker, the rest goes to the player or planeswalker it attacks.',
      'first strike': 'Deals combat damage before the others: if it finishes the opponent first, it takes no damage.',
      'double strike': 'Deals combat damage twice: in the early strike and in the regular one.',
      deathtouch: 'Any amount of damage it deals to a creature is enough to destroy it.',
      lifelink: 'The damage it deals also gains you that much life.',
      vigilance: 'Attacking doesn’t tap it, so it can still block.',
      haste: 'It can attack and use tap abilities the turn it enters.',
      menace: 'Can only be blocked by two or more creatures at once.',
      defender: 'It can’t attack.',
      hexproof: 'Your opponents can’t choose it as the target of their spells or abilities.',
      shroud: 'Nobody can choose it as a target, not even you.',
      indestructible: 'Damage and “destroy” effects don’t destroy it. It can still be exiled, sacrificed or die from 0 toughness.',
      ward: 'If an opponent targets it, they must pay the listed cost or their spell or ability is countered.',
      protection: 'Can’t be damaged, blocked, equipped, enchanted or targeted by anything with the listed quality.',
      prowess: 'Each time you cast a noncreature spell, it gets +1/+1 until end of turn.',
      flash: 'You can cast it any time you could cast an instant.',
      equip: 'Pay its cost to attach this equipment to a creature you control. Only in your main phase.',
      cycling: 'Pay its cost and discard it to draw a card.',
      kicker: 'You may pay an extra cost as you cast it to get an additional effect.',
      scry: 'Look at the top cards of your library and decide which stay on top and which go to the bottom.',
      surveil: 'Look at the top cards of your library and decide which stay on top and which go to the graveyard.',
      proliferate: 'Choose permanents or players with counters and add one more counter of each kind.',
      convoke: 'Your creatures can tap to help pay for this spell.',
      planeswalker: 'Once per turn, in your main phase, activate one loyalty ability: “+” abilities raise its loyalty, “−” abilities lower it. At 0 loyalty it goes to the graveyard. Opponents can attack it. Select it on your side to use it.',
      saga: 'Each turn it gets a lore counter and resolves the next chapter. After the last chapter it is sacrificed.'
    },
    fr: {
      flying: 'Ne peut être bloquée que par des créatures avec Vol ou Portée.',
      reach: 'Peut bloquer les créatures qui volent.',
      trample: 'S’il reste des dégâts après avoir réglé le bloqueur, le reste va au joueur ou au planeswalker attaqué.',
      'first strike': 'Inflige ses dégâts de combat avant les autres : si elle achève l’adversaire d’abord, elle ne subit rien.',
      'double strike': 'Inflige des dégâts de combat deux fois : à la première frappe et à la frappe normale.',
      deathtouch: 'N’importe quelle quantité de dégâts qu’elle inflige à une créature suffit à la détruire.',
      lifelink: 'Les dégâts infligés vous font aussi gagner autant de points de vie.',
      vigilance: 'Attaquer ne la engage pas : elle peut encore bloquer.',
      haste: 'Elle peut attaquer et utiliser des capacités d’engagement dès son arrivée.',
      menace: 'Ne peut être bloquée que par deux créatures ou plus.',
      defender: 'Elle ne peut pas attaquer.',
      hexproof: 'Vos adversaires ne peuvent pas la cibler avec leurs sorts ou capacités.',
      shroud: 'Personne ne peut la cibler, vous non plus.',
      indestructible: 'Ni les dégâts ni les effets « détruire » ne la détruisent. Elle peut être exilée, sacrifiée ou mourir à 0 d’endurance.',
      ward: 'Si un adversaire la cible, il doit payer le coût indiqué ou son sort ou sa capacité est contrecarré.',
      protection: 'Ne peut être blessée, bloquée, équipée, enchantée ni ciblée par ce qui possède la qualité indiquée.',
      prowess: 'Chaque fois que vous lancez un sort non-créature, elle gagne +1/+1 jusqu’à la fin du tour.',
      flash: 'Vous pouvez la lancer à tout moment où vous pourriez lancer un éphémère.',
      equip: 'Payez son coût pour attacher cet équipement à une de vos créatures. Seulement en phase principale.',
      cycling: 'Payez son coût et défaussez-la pour piocher une carte.',
      kicker: 'Vous pouvez payer un coût supplémentaire au lancement pour un effet en plus.',
      scry: 'Regardez les cartes du dessus de votre bibliothèque ; choisissez lesquelles restent dessus et lesquelles vont dessous.',
      surveil: 'Regardez les cartes du dessus de votre bibliothèque ; choisissez lesquelles restent dessus et lesquelles vont au cimetière.',
      proliferate: 'Choisissez des permanents ou joueurs avec des marqueurs et ajoutez-en un de chaque type.',
      convoke: 'Vos créatures peuvent s’engager pour aider à payer ce sort.',
      planeswalker: 'Une fois par tour, en phase principale, activez une capacité de loyauté : les « + » augmentent sa loyauté, les « − » la réduisent. À 0, il va au cimetière. Les adversaires peuvent l’attaquer. Sélectionnez-le pour l’utiliser.',
      saga: 'Chaque tour, il reçoit un marqueur d’histoire et résout le chapitre suivant. Après le dernier chapitre, il est sacrifié.'
    }
  };

  function lang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return D[l] ? l : 'es';
  }
  function nameOf(k, L) {
    try { if (typeof KW_LABEL !== 'undefined' && KW_LABEL[k] && KW_LABEL[k][L]) return KW_LABEL[k][L]; } catch (e) { }
    return (EXTRA[k] && (EXTRA[k][L] || EXTRA[k].en)) || k;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* qué habilidades lleva la carta: las anotadas en `kw` y las que aparecen en su texto */
  function keysFor(card) {
    var found = {};
    if (!card) return [];
    (card.kw || []).forEach(function (k) { k = String(k).toLowerCase(); if (D.es[k]) found[k] = 1; });
    var text = String(card.oracle || '').toLowerCase().replace(/\([^)]*\)/g, ' ');
    ORDER.forEach(function (k) {
      var re = new RegExp('(^|[^a-z])' + k.replace(' ', '\\s') + '([^a-z]|$)');
      if (re.test(text)) found[k] = 1;
    });
    var type = String(card.type || '').toLowerCase();
    if (/planeswalker/.test(type)) found.planeswalker = 1;
    if (/saga/.test(type)) found.saga = 1;
    var out = ORDER.filter(function (k) { return found[k]; });
    if (found.planeswalker) out.push('planeswalker');
    if (found.saga) out.push('saga');
    return out.slice(0, 6);
  }

  var panel = null, lastEl = null;
  function ensure() {
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'cardZoomKw';
    panel.setAttribute('aria-hidden', 'true');
    document.body.appendChild(panel);
    return panel;
  }
  function hide() { if (panel) panel.classList.remove('on'); }

  function cardFor(el) {
    if (!el || !el.dataset) return null;
    try {
      var id = +el.dataset.perm;
      if (id && typeof G !== 'undefined' && G) {
        var all = ((G.you && G.you.bf) || []).concat((G.ai && G.ai.bf) || []);
        var p = all.filter(function (x) { return x && x.id === id; })[0];
        if (p && p.card) return p.card;
      }
    } catch (e) { }
    try { return (typeof cardOf === 'function' && cardOf(el.dataset.nm)) || null; } catch (e) { return null; }
  }

  function place(anchorRect, cardRect) {
    var p = ensure();
    var vw = innerWidth, vh = innerHeight, gap = 8;   /* pegado a la carta ampliada */
    var w = Math.min(340, Math.max(220, Math.round(vw * 0.26)));
    p.style.width = w + 'px';
    var spaceR = vw - anchorRect.right - gap - 8, spaceL = anchorRect.left - gap - 8;
    /* se prefiere el lado contrario a la carta sobre la que está el ratón, para no taparla */
    var cardLeftOfZoom = cardRect ? cardRect.right <= anchorRect.left + 4 : true;
    var order = cardLeftOfZoom ? ['R', 'L'] : ['L', 'R'];
    var left = null;
    for (var i = 0; i < order.length && left == null; i++) {
      if (order[i] === 'R' && spaceR >= w) { left = anchorRect.right + gap; p.classList.add('at-r'); p.classList.remove('at-l'); }
      if (order[i] === 'L' && spaceL >= w) { left = anchorRect.left - gap - w; p.classList.add('at-l'); p.classList.remove('at-r'); }
    }
    if (left == null) return false;
    p.style.left = Math.round(left) + 'px';
    /* mismo borde superior y misma altura que la carta ampliada: se lee como un anexo suyo */
    var top = Math.max(8, Math.round(anchorRect.top));
    p.style.top = top + 'px';
    p.style.setProperty('--zk-h', Math.max(120, Math.min(vh - 16 - (top - 8), Math.round(anchorRect.height))) + 'px');
    return true;
  }

  function render() {
    var z = document.getElementById('cardZoom'), info = document.getElementById('cardZoomInfo');
    var shown = (z && z.classList.contains('on')) ? z : (info && info.classList.contains('on') ? info : null);
    if (!shown || !lastEl || innerWidth < 700) { hide(); return; }
    var card = cardFor(lastEl);
    var keys = keysFor(card);
    if (!keys.length) { hide(); return; }
    var L = lang(), p = ensure();
    var cname = '';
    try { cname = (typeof cardName === 'function' ? cardName(card) : '') || card.name || ''; } catch (e) { cname = card.name || ''; }
    p.innerHTML = '<div class="zk-box"><div class="zk-hd">' + esc(cname) + '</div>' + keys.map(function (k) {
      return '<div class="zk"><span class="zk-i" aria-hidden="true">' + (ICON[k] || '•') + '</span><div><b>' + esc(nameOf(k, L)) + '.</b><p>' + esc(D[L][k]) + '</p></div></div>';
    }).join('') + '</div>';
    var ok = place(shown.getBoundingClientRect(), lastEl.isConnected ? lastEl.getBoundingClientRect() : null);
    p.classList.toggle('on', ok);
  }

  var raf = 0;
  function sync() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; render(); }); }

  /* escucha: guarda la carta señalada y vuelve a pintar cuando el zoom aparece, se mueve o se oculta */
  document.addEventListener('mouseover', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-nm]') : null;
    if (t) { lastEl = t; sync(); }
  }, true);
  document.addEventListener('focusin', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-nm]') : null;
    if (t) { lastEl = t; sync(); }
  }, true);
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse') return;
    var t = e.target && e.target.closest ? e.target.closest('[data-nm]') : null;
    if (t) lastEl = t;
  }, true);
  function watch() {
    ['cardZoom', 'cardZoomInfo'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.__zkObs) return;
      el.__zkObs = true;
      new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    });
  }
  document.addEventListener('langchange', sync);
  window.addEventListener('resize', sync);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  window.addEventListener('load', watch);
  window.HeraldZoomAbilities = { keysFor: keysFor, text: function (k, l) { return D[l || lang()][k]; } };
})();
