/* Herald · pantalla «Jugar» ordenada.
   Antes: Reto diario, Campaña, Preparar partida, Horda, Historial y Meta apiladas a la vez, sin explicar nada.
   Ahora: (1) una guía corta de cómo se juega, (2) cuatro tarjetas de modo bien diferenciadas con el Reto
   diario recomendado para jugar rápido, y (3) solo el panel del modo elegido, con sus pasos numerados.
   No cambia reglas ni lógica: reubica los paneles que ya existen (#jDaily, #jCampaign, #jSetup, #jHorde,
   #jHistory, #jMeta) y delega los botones en los suyos. Textos en ES/EN/FR; se repinta con `langchange`. */
(function () {
  'use strict';
  if (window.__HERALD_PLAY_HUB__) return;
  window.__HERALD_PLAY_HUB__ = true;

  var KEY = 'herald_play_mode';
  var MODES = ['daily', 'campaign', 'free', 'horde'];
  var ICON = { daily: '⚡', campaign: '🗺️', free: '🎴', horde: '🜏' };
  var PANEL = { daily: 'jDaily', campaign: 'jCampaign', free: 'jSetup', horde: 'jHorde' };

  var TX = {
    es: {
      title: 'Jugar', lead: 'Gana dejando la vida de la IA a 0. Tu mazo son 40 cartas de una expansión y un heraldo que empieza en la zona de mando.',
      cta: 'Jugar el Reto diario', ctaSub: 'Para jugar rápido, empieza por el Reto diario: no hay que preparar nada.',
      recommended: 'Recomendado', recoLong: 'Recomendado para empezar',
      modesTitle: 'Elige cómo quieres jugar',
      how: '¿Cómo se juega?', turnTitle: 'Un turno, en cuatro pasos',
      turn: [['Roba', 'Al empezar el turno robas una carta.'], ['Juega', 'Una tierra por turno y los hechizos que puedas pagar con tu maná.'],
        ['Ataca', 'Tus criaturas atacan a la IA; ella puede bloquear.'], ['Termina', 'Pulsa «Siguiente» (o la barra espaciadora) para pasar de fase y acabar el turno.']],
      rulesTitle: 'Las reglas del formato en 2 minutos',
      rules: ['Una colección es una expansión principal de Magic.', 'Cinco paquetes de 20 cartas, uno por color.',
        'En cada partida mezclas dos paquetes: 40 cartas.', 'Eliges un heraldo (una criatura) que empieza en la zona de mando.',
        'Empiezas con 2 tierras básicas fijas a la vista, 5 cartas en mano y 20 vidas.', 'Sin cartas de otros sets, ni multicolores ni incoloras (salvo básicas). Los artefactos de color sí entran.'],
      tutorial: 'La primera partida trae una guía sobre la mesa; luego puedes repetirla con «?».',
      stepsTitle: 'Cómo se prepara', more: 'Tu historial y estadísticas',
      go: 'Elegir este modo', chosen: 'Modo elegido',
      m: {
        daily: { n: 'Reto diario', tag: 'Rápido', prep: 'Nada que preparar', who: 'Para jugar ya',
          d: 'Una partida lista: mazo y rival ya montados, iguales para todo el mundo hoy. Ganar suma racha.',
          s: ['Pulsa «Jugar el desafío».', 'Juega la partida contra la IA.', 'Si ganas, suma un día a tu racha.'] },
        campaign: { n: 'Campaña', tag: 'Largo', prep: 'Elegir colección', who: 'Para progresar',
          d: 'Diez gremios de Rávnica y un jefe final, en orden. Tu avance queda guardado.',
          s: ['Elige una colección (o la del día).', 'Pulsa «Empezar campaña».', 'Gana cada capítulo para abrir el siguiente.'] },
        free: { n: 'Partida libre', tag: 'A tu medida', prep: 'Montar tu mazo', who: 'Para tu propio mazo',
          d: 'Tu combinación de sobres contra la IA. Tú decides colección, colores, heraldo y dificultad.',
          s: ['Pulsa «Empezar partida»: se abre la preparación en tres pasos.', 'Paso 1: elige tu mazo (colección, colores en «Opciones avanzadas» o un mazo de 40).',
            'Paso 2: elige tu heraldo. Paso 3: rival y dificultad; pulsa «Empezar partida».'] },
        horde: { n: 'Horda', tag: 'Medio', prep: 'Elegir mazo', who: 'Para un reto distinto',
          d: 'La horda juega sola: no tiene mano ni maná. 10 niveles; ganas vaciando su biblioteca y su campo.',
          s: ['Elige un nivel del 1 al 10.', 'Elige tu mazo en «Preparar partida» y pulsa Jugar.', 'Hazle 40 de daño y elimina sus criaturas antes de quedarte sin vidas.'] }
      }
    },
    en: {
      title: 'Play', lead: 'You win by taking the AI’s life to 0. Your deck is 40 cards from one expansion plus a herald that starts in the command zone.',
      cta: 'Play the Daily challenge', ctaSub: 'To play fast, start with the Daily challenge: nothing to prepare.',
      recommended: 'Recommended', recoLong: 'Recommended to start',
      modesTitle: 'Choose how you want to play',
      how: 'How do you play?', turnTitle: 'One turn, in four steps',
      turn: [['Draw', 'At the start of your turn you draw a card.'], ['Play', 'One land per turn, plus any spells you can pay for with your mana.'],
        ['Attack', 'Your creatures attack the AI; it can block.'], ['End', 'Press “Next” (or the space bar) to move on and end the turn.']],
      rulesTitle: 'The format rules in 2 minutes',
      rules: ['A collection is one main Magic expansion.', 'Five packs of 20 cards, one per colour.',
        'Each game you mix two packs: 40 cards.', 'You pick a herald (a creature) that starts in the command zone.',
        'You start with 2 fixed basic lands in view, 5 cards in hand and 20 life.', 'No cards from other sets, no multicolour or colourless cards (basic lands aside). Coloured artifacts do count.'],
      tutorial: 'Your first match has a guide on the table; you can replay it later with “?”.',
      stepsTitle: 'How to set it up', more: 'Your history and stats',
      go: 'Choose this mode', chosen: 'Selected mode',
      m: {
        daily: { n: 'Daily challenge', tag: 'Quick', prep: 'Nothing to prepare', who: 'To play right now',
          d: 'A ready-made match: deck and opponent already built, the same for everyone today. Winning extends your streak.',
          s: ['Press “Play the challenge”.', 'Play the match against the AI.', 'Win to add a day to your streak.'] },
        campaign: { n: 'Campaign', tag: 'Long', prep: 'Pick a collection', who: 'To make progress',
          d: 'Ten Ravnica guilds and a final boss, in order. Your progress is saved.',
          s: ['Pick a collection (or today’s).', 'Press “Start campaign”.', 'Win each chapter to unlock the next.'] },
        free: { n: 'Free match', tag: 'Your way', prep: 'Build your deck', who: 'For your own deck',
          d: 'Your pack combination against the AI. You choose collection, colours, herald and difficulty.',
          s: ['Press “Start game”: the setup opens in three steps.', 'Step 1: pick your deck (collection, colours in “Advanced options” or a 40-card deck).',
            'Step 2: pick your herald. Step 3: opponent and difficulty; press “Start game”.'] },
        horde: { n: 'Horde', tag: 'Medium', prep: 'Pick a deck', who: 'For a different challenge',
          d: 'The horde plays itself: no hand, no mana. 10 levels; you win by emptying its library and its board.',
          s: ['Pick a level from 1 to 10.', 'Pick your deck in “Prepare match” and press Play.', 'Deal it 40 damage and remove its creatures before you run out of life.'] }
      }
    },
    fr: {
      title: 'Jouer', lead: 'Vous gagnez en amenant la vie de l’IA à 0. Votre deck : 40 cartes d’une extension et un héraut qui commence en zone de commandement.',
      cta: 'Jouer le défi du jour', ctaSub: 'Pour jouer vite, commencez par le défi du jour : rien à préparer.',
      recommended: 'Conseillé', recoLong: 'Conseillé pour commencer',
      modesTitle: 'Choisissez comment jouer',
      how: 'Comment jouer ?', turnTitle: 'Un tour, en quatre étapes',
      turn: [['Piochez', 'Au début du tour, vous piochez une carte.'], ['Jouez', 'Un terrain par tour et les sorts que votre mana permet de payer.'],
        ['Attaquez', 'Vos créatures attaquent l’IA ; elle peut bloquer.'], ['Terminez', 'Appuyez sur « Suivant » (ou la barre d’espace) pour finir le tour.']],
      rulesTitle: 'Les règles du format en 2 minutes',
      rules: ['Une collection est une extension principale de Magic.', 'Cinq paquets de 20 cartes, un par couleur.',
        'À chaque partie, deux paquets : 40 cartes.', 'Vous choisissez un héraut (une créature) qui commence en zone de commandement.',
        'Vous commencez avec 2 terrains de base fixes visibles, 5 cartes en main et 20 points de vie.', 'Pas de cartes d’autres sets, ni multicolores ni incolores (sauf terrains de base). Les artefacts de couleur comptent.'],
      tutorial: 'La première partie a un guide sur la table ; vous pourrez le rejouer avec « ? ».',
      stepsTitle: 'Comment préparer', more: 'Votre historique et statistiques',
      go: 'Choisir ce mode', chosen: 'Mode choisi',
      m: {
        daily: { n: 'Défi du jour', tag: 'Rapide', prep: 'Rien à préparer', who: 'Pour jouer tout de suite',
          d: 'Une partie prête : deck et adversaire déjà montés, identiques pour tous aujourd’hui. Gagner prolonge la série.',
          s: ['Appuyez sur « Jouer le défi ».', 'Jouez la partie contre l’IA.', 'Gagnez pour ajouter un jour à votre série.'] },
        campaign: { n: 'Campagne', tag: 'Long', prep: 'Choisir une collection', who: 'Pour progresser',
          d: 'Dix guildes de Ravnica et un boss final, dans l’ordre. Votre progression est sauvegardée.',
          s: ['Choisissez une collection (ou celle du jour).', 'Appuyez sur « Commencer la campagne ».', 'Gagnez chaque chapitre pour ouvrir le suivant.'] },
        free: { n: 'Partie libre', tag: 'Sur mesure', prep: 'Monter votre deck', who: 'Pour votre propre deck',
          d: 'Votre combinaison de paquets contre l’IA. Vous choisissez collection, couleurs, héraut et difficulté.',
          s: ['Appuyez sur « Commencer » : la préparation s’ouvre en trois étapes.', 'Étape 1 : choisissez votre deck (collection, couleurs dans « Options avancées » ou un deck de 40).',
            'Étape 2 : choisissez votre héraut. Étape 3 : adversaire et difficulté ; appuyez sur « Commencer ».'] },
        horde: { n: 'Horde', tag: 'Moyen', prep: 'Choisir un deck', who: 'Pour un autre défi',
          d: 'La horde joue seule : ni main ni mana. 10 niveaux ; vous gagnez en vidant sa bibliothèque et son terrain.',
          s: ['Choisissez un niveau de 1 à 10.', 'Choisissez votre deck dans « Préparer la partie » et appuyez sur Jouer.', 'Infligez-lui 40 dégâts et éliminez ses créatures avant de tomber à 0.'] }
      }
    }
  };

  function lang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return TX[l] ? l : 'es';
  }
  function T() { return TX[lang()]; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function stored() { try { var v = localStorage.getItem(KEY); if (MODES.indexOf(v) >= 0) return v; } catch (e) { } return 'daily'; }
  var cur = stored();

  /* ---------- estructura (se crea una vez) ---------- */
  var hub = null;
  function build() {
    var sec = $('jugar');
    if (!sec) return false;
    if ($('jHub')) { hub = $('jHub'); return true; }
    hub = document.createElement('div');
    hub.id = 'jHub';
    hub.innerHTML = '<div id="jHubTop"></div><div id="jHubPanes"></div>';
    sec.insertBefore(hub, sec.firstChild);
    var panes = $('jHubPanes');
    MODES.forEach(function (m) {
      var p = document.createElement('section');
      p.className = 'hub-pane'; p.dataset.mode = m; p.id = 'hubPane-' + m;
      p.setAttribute('role', 'tabpanel');
      p.innerHTML = '<div class="hub-steps"></div><div class="hub-slot"></div>';
      panes.appendChild(p);
    });
    var more = document.createElement('details');
    more.className = 'hub-more'; more.id = 'hubMore';
    more.innerHTML = '<summary></summary><div class="hub-more-body"></div>';
    panes.appendChild(more);
    return true;
  }

  /* los paneles existentes se mueven a su sitio; los que se crean más tarde (Horda, Historial, Meta) se adoptan al aparecer */
  function adopt() {
    MODES.forEach(function (m) {
      var el = $(PANEL[m]); var pane = $('hubPane-' + m);
      if (el && pane) { var slot = pane.querySelector('.hub-slot'); if (el.parentNode !== slot) slot.appendChild(el); }
    });
    var body = document.querySelector('#hubMore .hub-more-body');
    ['jHistory', 'jMeta'].forEach(function (id) {
      var el = $(id); if (el && body && el.parentNode !== body) body.appendChild(el);
    });
  }

  /* ---------- pintado (se repite con el idioma) ---------- */
  function paint() {
    if (!hub) return;
    var t = T(), k;
    var top = $('jHubTop');
    var turn = t.turn.map(function (x, i) { return '<li><b>' + (i + 1) + '</b><div><strong>' + esc(x[0]) + '</strong><span>' + esc(x[1]) + '</span></div></li>'; }).join('');
    var rules = t.rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    var cards = MODES.map(function (m) {
      var d = t.m[m], on = m === cur;
      return '<button type="button" role="tab" class="hub-card' + (m === 'daily' ? ' reco' : '') + (on ? ' on' : '') + '" data-mode="' + m + '" aria-selected="' + on + '" aria-controls="hubPane-' + m + '">' +
        (m === 'daily' ? '<em class="hub-badge">★ ' + esc(t.recommended) + '</em>' : '') +
        '<span class="hub-ico" aria-hidden="true">' + ICON[m] + '</span>' +
        '<strong>' + esc(d.n) + '</strong><span class="hub-tag">' + esc(d.tag) + '</span>' +
        '<span class="hub-d">' + esc(d.d) + '</span>' +
        '<dl><div><dt>⏱</dt><dd>' + esc(d.tag) + '</dd></div><div><dt>🧰</dt><dd>' + esc(d.prep) + '</dd></div><div><dt>👤</dt><dd>' + esc(d.who) + '</dd></div></dl>' +
        '<span class="hub-pick">' + esc(on ? '✓ ' + t.chosen : t.go) + '</span></button>';
    }).join('');
    top.innerHTML =
      '<div class="hub-hero"><div><h2>' + esc(t.title) + '</h2><p>' + esc(t.lead) + '</p></div>' +
      '<p class="hub-start">★ ' + esc(t.ctaSub) + '</p></div>' +
      '<details class="hub-how"' + (seen() ? '' : ' open') + '><summary>' + esc(t.how) + '</summary>' +
      '<h4>' + esc(t.turnTitle) + '</h4><ol class="hub-turn">' + turn + '</ol>' +
      '<h4>' + esc(t.rulesTitle) + '</h4><ul class="hub-rules">' + rules + '</ul>' +
      '<p class="hub-note">' + esc(t.tutorial) + '</p></details>' +
      '<h3 class="hub-h">' + esc(t.modesTitle) + '</h3><div class="hub-cards" role="tablist">' + cards + '</div>';
    MODES.forEach(function (m) {
      var d = t.m[m], pane = $('hubPane-' + m); if (!pane) return;
      pane.querySelector('.hub-steps').innerHTML =
        '<div class="hub-steps-h"><span aria-hidden="true">' + ICON[m] + '</span><div><h3>' + esc(d.n) + (m === 'daily' ? ' <em class="hub-badge sm">★ ' + esc(t.recoLong) + '</em>' : '') + '</h3><p>' + esc(d.d) + '</p></div></div>' +
        '<p class="hub-steps-t">' + esc(t.stepsTitle) + '</p><ol class="hub-steps-l">' + d.s.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
    });
    var sum = document.querySelector('#hubMore summary'); if (sum) sum.textContent = t.more;
    show();
  }

  function seen() { try { return localStorage.getItem('herald_play_hub_seen') === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem('herald_play_hub_seen', '1'); } catch (e) { } }

  function show() {
    MODES.forEach(function (m) {
      var p = $('hubPane-' + m); if (p) p.classList.toggle('hub-on', m === cur);
    });
    var t = T();
    Array.prototype.forEach.call(document.querySelectorAll('#jHub .hub-card'), function (b) {
      var on = b.dataset.mode === cur;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on));
      var pk = b.querySelector('.hub-pick'); if (pk) pk.textContent = on ? '✓ ' + t.chosen : t.go;
    });
    var sec = $('jugar'); if (sec) sec.setAttribute('data-hub-mode', cur);
  }

  function select(m, scroll) {
    if (MODES.indexOf(m) < 0) return;
    cur = m;
    try { localStorage.setItem(KEY, m); } catch (e) { }
    show();
    if (scroll) {
      var p = $('hubPane-' + m);
      if (p && p.scrollIntoView) { try { p.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { p.scrollIntoView(); } }
    }
  }

  function wire() {
    hub.addEventListener('click', function (e) {
      var how = e.target.closest && e.target.closest('.hub-how summary');
      if (how) markSeen();
      var card = e.target.closest && e.target.closest('.hub-card');
      if (card) { select(card.dataset.mode, true); return; }
    });
  }

  function mount() {
    if (!build()) return;
    if (!hub.__wired) { hub.__wired = true; wire(); }
    adopt(); paint();
    var sec = $('jugar');
    if (sec && !sec.__hubObs) {
      sec.__hubObs = true;
      new MutationObserver(function () { if (!$('jHub')) { mount(); return; } adopt(); }).observe(sec, { childList: true });
      /* Historial y Meta se insertan dentro de #jugar o de nuestro contenedor: vigilamos también el bloque de paneles */
    }
  }

  document.addEventListener('langchange', function () { paint(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.addEventListener('load', mount);
  window.HeraldPlayHub = { select: select, mode: function () { return cur; } };
})();
