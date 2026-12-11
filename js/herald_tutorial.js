/* Herald · primera partida guiada: un recorrido con foco sobre el tablero.
   Se muestra solo la primera vez que empieza una partida (se recuerda) y se puede repetir desde la ayuda («?»). */
(function () {
  'use strict';
  var KEY = 'herald_tutorial_done';
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  var TX = {
    es: { next: 'Siguiente', prev: 'Anterior', skip: 'Saltar', done: 'Entendido', never: 'No volver a mostrar', of: 'de', open: 'Ver el tutorial', title: '¿Cómo se juega?',
      steps: [
        ['#jLifeYou', 'Tu vida', 'Este es tu contador de vida. Si llega a 0, pierdes. El de la IA está en la parte de arriba: tu objetivo es dejarlo a 0.'],
        ['#jYouHand', 'Tu mano', 'Haz clic en una carta para jugarla. Las que se ven apagadas todavía no se pueden pagar o no es el momento. Pasa el ratón por encima para verla en grande.'],
        ['#jYouLand', 'Tus tierras', 'Las tierras producen el maná con el que pagas las cartas. Puedes jugar una por turno.'],
        ['#jCmd', 'Zona de mando', 'Aquí está tu heraldo, que puedes lanzar desde la zona de mando, y dos tierras básicas que puedes jugar desde aquí en lugar de desde la mano.'],
        ['#jPhaseBar', 'Las fases del turno', 'El turno pasa por fases: robar, jugar, atacar, jugar otra vez y terminar. Si no tienes ninguna jugada posible, el juego avanza solo.'],
        ['#jNext', 'Pasar de fase', 'Pulsa este botón cuando termines de jugar, o pulsa la barra espaciadora. Con él decides cuándo atacas y cuándo terminas el turno.'],
        ['#jLog', 'El registro', 'Aquí se anota todo lo que pasa, con iconos por tipo de acción. Al empezar tu turno verás además un resumen de lo que hizo la IA.'],
        ['#hpHelpBtn', 'Atajos y ayuda', 'Pulsa «?» en cualquier momento para ver todos los atajos de teclado. También puedes repetir este tutorial desde ahí.']
      ] },
    en: { next: 'Next', prev: 'Back', skip: 'Skip', done: 'Got it', never: 'Don’t show again', of: 'of', open: 'Show the tutorial', title: 'How to play',
      steps: [
        ['#jLifeYou', 'Your life', 'This is your life total. At 0 you lose. The AI’s is at the top: your goal is to bring it to 0.'],
        ['#jYouHand', 'Your hand', 'Click a card to play it. Dimmed cards can’t be paid for yet, or it isn’t the right moment. Hover a card to see it large.'],
        ['#jYouLand', 'Your lands', 'Lands produce the mana you pay with. You can play one per turn.'],
        ['#jCmd', 'Command zone', 'Your herald lives here and can be cast from the command zone, along with two basic lands you can play from here instead of from your hand.'],
        ['#jPhaseBar', 'Turn phases', 'A turn goes through phases: draw, play, attack, play again, end. If you have no possible play, the game moves on by itself.'],
        ['#jNext', 'Next phase', 'Press this button when you’re done, or hit the space bar. It’s how you decide when to attack and when to end your turn.'],
        ['#jLog', 'The log', 'Everything that happens is written here, with icons per action. At the start of your turn you also get a summary of what the AI did.'],
        ['#hpHelpBtn', 'Shortcuts and help', 'Press “?” any time to see all keyboard shortcuts. You can also replay this tutorial from there.']
      ] },
    fr: { next: 'Suivant', prev: 'Précédent', skip: 'Passer', done: 'Compris', never: 'Ne plus afficher', of: 'sur', open: 'Voir le tutoriel', title: 'Comment jouer',
      steps: [
        ['#jLifeYou', 'Votre vie', 'Voici votre total de vie. À 0, vous perdez. Celui de l’IA est en haut : votre but est de le mettre à 0.'],
        ['#jYouHand', 'Votre main', 'Cliquez sur une carte pour la jouer. Les cartes grisées ne peuvent pas encore être payées ou ce n’est pas le moment. Survolez une carte pour la voir en grand.'],
        ['#jYouLand', 'Vos terrains', 'Les terrains produisent le mana avec lequel vous payez. Vous pouvez en jouer un par tour.'],
        ['#jCmd', 'Zone de commandement', 'Votre héraut est ici et peut être lancé depuis la zone de commandement, avec deux terrains de base que vous pouvez jouer d’ici plutôt que de la main.'],
        ['#jPhaseBar', 'Les phases du tour', 'Un tour passe par des phases : pioche, jeu, attaque, jeu à nouveau, fin. Sans jeu possible, la partie avance toute seule.'],
        ['#jNext', 'Phase suivante', 'Appuyez sur ce bouton quand vous avez fini, ou sur la barre d’espace. C’est ainsi que vous décidez quand attaquer et quand finir le tour.'],
        ['#jLog', 'Le journal', 'Tout ce qui se passe y est noté, avec des icônes par action. Au début de votre tour, vous voyez aussi un résumé de ce qu’a fait l’IA.'],
        ['#hpHelpBtn', 'Raccourcis et aide', 'Appuyez sur « ? » à tout moment pour voir les raccourcis clavier. Vous pouvez aussi rejouer ce tutoriel depuis là.']
      ] }
  };
  function T() { return TX[LG]; }
  function $(s) { return document.querySelector(s); }
  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function mark() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }

  var run = null;
  function visible(el) { return !!el && !!(el.offsetParent || (el.getClientRects && el.getClientRects().length)); }
  function stepsNow() { return T().steps.filter(function (s) { return visible($(s[0])); }); }

  function close(save) {
    if (!run) return;
    if (save) mark();
    run.hole.remove(); run.card.remove(); run.shade.remove();
    removeEventListener('resize', run.reflow); removeEventListener('scroll', run.reflow, true); removeEventListener('keydown', run.key, true);
    run = null;
  }
  function place() {
    if (!run) return;
    var s = run.steps[run.i], el = $(s[0]);
    if (!visible(el)) { return go(1); }
    var r = el.getBoundingClientRect(), pad = 6;
    var hs = run.hole.style;
    hs.left = Math.max(0, r.left - pad) + 'px'; hs.top = Math.max(0, r.top - pad) + 'px';
    hs.width = (r.width + pad * 2) + 'px'; hs.height = (r.height + pad * 2) + 'px';
    var c = run.card, cw = Math.min(360, innerWidth - 24);
    c.style.width = cw + 'px';
    var below = r.bottom + 16, ch = c.offsetHeight || 180;
    var top = (below + ch < innerHeight) ? below : Math.max(12, r.top - ch - 16);
    if (top < 12) top = Math.min(innerHeight - ch - 12, r.bottom + 16);
    c.style.top = Math.max(12, top) + 'px';
    c.style.left = Math.min(innerWidth - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2)) + 'px';
  }
  function render() {
    var s = run.steps[run.i], tx = T(), last = run.i === run.steps.length - 1;
    run.card.innerHTML = '<div class="tt-n">' + (run.i + 1) + ' ' + tx.of + ' ' + run.steps.length + '</div><h3>' + s[1] + '</h3><p>' + s[2] + '</p>' +
      '<div class="tt-b"><button type="button" data-a="skip" class="tt-link">' + tx.skip + '</button><span class="tt-sp"></span>' +
      (run.i ? '<button type="button" data-a="prev" class="btn sec sm">' + tx.prev + '</button>' : '') +
      '<button type="button" data-a="next" class="btn sm">' + (last ? tx.done : tx.next) + '</button></div>' +
      (last ? '<label class="tt-never"><input type="checkbox" id="ttNever" checked> ' + tx.never + '</label>' : '');
    var el = $(s[0]);
    try { if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    place();
    var nb = run.card.querySelector('[data-a="next"]'); if (nb) nb.focus();
  }
  function go(d) {
    if (!run) return;
    var n = run.i + d;
    if (n >= run.steps.length) { var nv = run.card.querySelector('#ttNever'); close(!nv || nv.checked); return; }
    if (n < 0) n = 0;
    run.i = n; render();
  }
  function start(force) {
    if (run) return;
    if (!force && seen()) return;
    if (document.querySelector('#jMullOver.on')) return;     /* nunca encima del mulligan */
    var steps = stepsNow();
    if (steps.length < 2) return;
    var shade = document.createElement('div'); shade.id = 'hpTutShade';
    var hole = document.createElement('div'); hole.id = 'hpTutHole';
    var card = document.createElement('div'); card.id = 'hpTutCard'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', T().title);
    document.body.appendChild(shade); document.body.appendChild(hole); document.body.appendChild(card);
    run = { i: 0, steps: steps, hole: hole, card: card, shade: shade };
    run.reflow = function () { place(); };
    /* el tutorial no es modal: el jugador puede seguir jugando con él abierto.
       Las teclas del juego (barra, flechas) solo se tocan mientras el foco está
       dentro de la tarjeta del tutorial. */
    run.key = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (!run.card.contains(e.target)) return;
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(-1); }
    };
    addEventListener('resize', run.reflow); addEventListener('scroll', run.reflow, true); addEventListener('keydown', run.key, true);
    card.addEventListener('click', function (e) {
      var a = e.target && e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'next') go(1); else if (a === 'prev') go(-1); else if (a === 'skip') close(true);
    });

    render();
  }

  /* arranque automático: la primera vez que empieza una partida (body.playing), pero SOLO cuando el tablero
     está libre: sin ventana de mulligan ni ninguna otra abierta, con la mano ya repartida y un momento de calma.
     Así el tutorial nunca se ve encima del mulligan. */
  function playing() { return document.body.classList.contains('playing'); }
  function blocked() {
    return !!document.querySelector('.overlay.on, #hpDisc, #hpLegend, #hpHelp.on');
  }
  function handDealt() { return !!document.querySelector('#jYouHand .hcard'); }
  var poll = null, calm = 0;
  function stopPoll() { if (poll) { clearInterval(poll); poll = null; } calm = 0; }
  function maybeAuto() {
    if (seen() || run || poll || !playing()) return;
    poll = setInterval(function () {
      if (seen() || run || !playing()) { stopPoll(); return; }
      if (blocked() || !handDealt()) { calm = 0; return; }       /* mulligan abierto o mano sin repartir: se espera */
      calm += 300;
      if (calm >= 1200) { stopPoll(); start(false); }
    }, 300);
  }
  new MutationObserver(maybeAuto).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  maybeAuto();

  /* botón en la ayuda («?») */
  function helpBtn() {
    var card = document.querySelector('#hpHelp .card');
    if (!card || document.getElementById('hpTutOpen')) return;
    var b = document.createElement('button');
    b.id = 'hpTutOpen'; b.type = 'button'; b.className = 'btn sm'; b.textContent = '▶ ' + T().open; b.style.marginTop = '14px';
    b.addEventListener('click', function () {
      var h = document.getElementById('hpHelp'); if (h) h.classList.remove('on');
      if (!document.body.classList.contains('playing')) { try { if (typeof go === 'function') go('jugar'); } catch (e) {} }
      setTimeout(function () { start(true); }, 250);
    });
    card.appendChild(b);
  }
  helpBtn();
  setTimeout(helpBtn, 800);
  window.__heraldTutorial = { start: start, close: close, reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} } };
})();
