/* ============================================================
   Teatro de guerra (idea 7)
   Resumen visual del combate, turno a turno.

   · Cada combate se apunta un instante antes y después de
     `resolveCombat`: quién atacó, quién bloqueó, quién cayó y
     cuánta vida se perdió.
   · El resumen sale en un panel flotante sobre la mesa, con una
     fila por atacante. Al cerrarse queda el botón «⚔» para ver
     el historial de los últimos combates.
   · No cambia reglas ni la IA: solo lee la mesa y pinta.
   ============================================================ */
(function () {
  'use strict';

  var VERSION = '20261211d';
  var OFF_KEY = 'herald_war_off';
  var SHOW_MS = 9000;
  var HIST_MAX = 6;

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  var TX = {
    es: {
      title: 'Teatro de guerra', turn: 'Turno {n}', combat: 'Combate {n}',
      you: 'Tú', ai: 'IA', unblocked: 'sin bloqueo', dies: 'cae', lives: 'resiste',
      dmg: 'Daño al jugador: {n}', life: 'Vida: {a} → {b}', dead: 'bajas',
      nobody: 'Nadie cayó.', empty: 'Aún no hay combates.',
      close: 'Cerrar el resumen', open: 'Abrir el teatro de guerra', hist: 'Antes'
    },
    en: {
      title: 'War theatre', turn: 'Turn {n}', combat: 'Combat {n}',
      you: 'You', ai: 'AI', unblocked: 'unblocked', dies: 'falls', lives: 'holds',
      dmg: 'Damage to player: {n}', life: 'Life: {a} → {b}', dead: 'losses',
      nobody: 'Nothing died.', empty: 'No combats yet.',
      close: 'Close the summary', open: 'Open the war theatre', hist: 'Earlier'
    },
    fr: {
      title: 'Théâtre de guerre', turn: 'Tour {n}', combat: 'Combat {n}',
      you: 'Toi', ai: 'IA', unblocked: 'sans bloqueur', dies: 'tombe', lives: 'tient',
      dmg: 'Dégâts au joueur : {n}', life: 'Vie : {a} → {b}', dead: 'pertes',
      nobody: 'Rien n’est tombé.', empty: 'Pas encore de combat.',
      close: 'Fermer le résumé', open: 'Ouvrir le théâtre de guerre', hist: 'Avant'
    }
  };

  function T(k, v) {
    var s = (TX[LG] || TX.es)[k] || (TX.es[k] || k);
    return String(s).replace(/\{(\w+)\}/g, function (m, k2) {
      return (v && v[k2] != null) ? String(v[k2]) : m;
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function g() { return (typeof G !== 'undefined' && G) ? G : null; }
  function num(n) { return (typeof n === 'number' && isFinite(n)) ? n : 0; }
  function cardNm(card) {
    try { return (typeof cardName === 'function') ? cardName(card) : (card && (card.name || card.en)) || '?'; }
    catch (e) { return (card && card.name) || '?'; }
  }
  function powOfP(x) { try { return num(pwOf(x)); } catch (e) { return 0; } }
  function thOfP(x) { try { return num(thOf(x)); } catch (e) { return 0; } }
  function onField(P, id) { return !!(P && P.bf && P.bf.some(function (x) { return String(x.id) === String(id); })); }

  /* ---------- estado ---------- */
  var rows = [];        /* combates, del más viejo al más nuevo */
  var nCombat = 0;
  var lastRec = 0;      /* evita el doble apunte de varias capas envolviendo resolveCombat */
  var panel = null, rowsEl = null, footEl = null, histEl = null, turnEl = null, tab = null;
  var hideTimer = 0;
  var userOff = false;
  try { userOff = localStorage.getItem(OFF_KEY) === '1'; } catch (e) {}

  function alive() {
    var s = g();
    return !!(s && s.you && s.ai && !s.over);
  }

  function record(atkP, defP, attackers, blocks, before) {
    var s = g();
    if (!s || !attackers || !attackers.length) return;
    var now = Date.now();
    if (now - lastRec < 150) return;
    lastRec = now;

    var isYou = atkP === s.you;
    var side = isYou ? 'you' : 'ai';
    var pre = before.pre || {};

    function still(id) {
      var x = pre[id];
      if (!x) return true;
      return onField(x.side === 'you' ? s.you : s.ai, id);
    }

    var list = (attackers || []).map(function (a) {
      var b0 = pre[a.id] || { name: cardNm(a.card), pow: powOfP(a), tou: thOfP(a) };
      var ids = [].concat(blocks && blocks[a.id] != null ? blocks[a.id] : []);
      var bs = ids.map(function (id) { return pre[id]; }).filter(Boolean);
      return {
        name: b0.name, pow: b0.pow, tou: b0.tou,
        aSide: side,
        aDies: !still(a.id),
        bs: bs.map(function (b) { return { name: b.name, pow: b.pow, tou: b.tou, dies: !still(b.id) }; })
      };
    });

    var lifeBefore = num(before.defLife), lifeAfter = num(defP.life);
    var dmg = Math.max(0, lifeBefore - lifeAfter);
    var deadYou = 0, deadAi = 0;
    Object.keys(pre).forEach(function (k) {
      if (still(k)) return;
      if (pre[k].side === 'you') deadYou++; else deadAi++;
    });

    nCombat++;
    rows.push({
      n: nCombat, turnNo: num(before.turnNo), by: side,
      rows: list, dmg: dmg, lifeBefore: lifeBefore, lifeAfter: lifeAfter,
      deadYou: deadYou, deadAi: deadAi
    });
    if (rows.length > HIST_MAX) rows = rows.slice(-HIST_MAX);

    render();
    if (!userOff) open(true);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { open(false); }, SHOW_MS);
  }

  /* ---------- pintado ---------- */
  function sideName(id) { return id === 'you' ? T('you') : T('ai'); }

  function rowHtml(r) {
    var out = '<div class="hw-row is-' + r.aSide + '">';
    out += '<div class="hw-side"><b>' + esc(r.name) + '</b><span>' + r.pow + '/' + r.tou + '</span></div>';
    out += '<div class="hw-arrow">➜</div>';
    if (!r.bs.length) {
      out += '<div class="hw-side hw-free"><b>' + esc(T('unblocked')) + '</b></div>';
    } else {
      out += '<div class="hw-side hw-blocks">' + r.bs.map(function (b) {
        return '<b>' + esc(b.name) + '</b><span>' + b.pow + '/' + b.tou + '</span>' +
          '<i class="hw-tag ' + (b.dies ? 'is-dead' : 'is-live') + '">' + esc(b.dies ? T('dies') : T('lives')) + '</i>';
      }).join('') + '</div>';
    }
    out += '<i class="hw-tag hw-atk ' + (r.aDies ? 'is-dead' : 'is-live') + '">' +
      esc(r.aDies ? T('dies') : T('lives')) + '</i>';
    out += '</div>';
    return out;
  }

  function lastHtml() {
    var r = rows[rows.length - 1];
    if (!r) return '<div class="hw-empty">' + esc(T('empty')) + '</div>';
    var out = '';
    if (r.turnNo) out += '<div class="hw-turn">' + esc(T('turn', { n: r.turnNo })) + ' · ' + esc(T('combat', { n: r.n })) + '</div>';
    out += r.rows.map(rowHtml).join('');
    return out;
  }

  function footHtml() {
    var r = rows[rows.length - 1];
    if (!r) return '';
    var parts = [];
    if (r.dmg > 0) parts.push(T('dmg', { n: r.dmg }));
    parts.push(T('life', { a: r.lifeBefore, b: r.lifeAfter }));
    var d = [];
    if (r.deadYou) d.push(T('you') + ' −' + r.deadYou);
    if (r.deadAi) d.push(T('ai') + ' −' + r.deadAi);
    parts.push((T('dead') + ': ' + (d.length ? d.join(' · ') : T('nobody'))));
    return parts.map(esc).join(' · ');
  }

  function histHtml() {
    if (rows.length < 2) return '';
    var prev = rows.slice(0, -1).reverse();
    return '<div class="hw-hist-title">' + esc(T('hist')) + '</div>' + prev.map(function (r) {
      var bits = [sideName(r.by)];
      if (r.dmg) bits.push(r.dmg + ' ⚡');
      if (r.deadYou || r.deadAi) bits.push('☠ ' + (r.deadYou + r.deadAi));
      return '<button class="hw-hist-row" type="button" data-n="' + r.n + '"><span>T' + (r.turnNo || r.n) + '</span>' + esc(bits.join(' · ')) + '</button>';
    }).join('');
  }

  function render() {
    if (!panel) return;
    turnEl.textContent = (rows.length && rows[rows.length - 1].turnNo) ? T('turn', { n: rows[rows.length - 1].turnNo }) : '';
    rowsEl.innerHTML = lastHtml();
    footEl.textContent = footHtml();
    histEl.innerHTML = histHtml();
    histEl.querySelectorAll('.hw-hist-row').forEach(function (b) {
      b.addEventListener('click', function () {
        var n = +b.getAttribute('data-n');
        var r = rows.filter(function (x) { return x.n === n; })[0];
        if (!r) return;
        rowsEl.innerHTML = (r.turnNo ? '<div class="hw-turn">' + esc(T('turn', { n: r.turnNo })) + ' · ' + esc(T('combat', { n: r.n })) + '</div>' : '') +
          r.rows.map(rowHtml).join('');
        footEl.textContent = (function () {
          var parts = [];
          if (r.dmg > 0) parts.push(T('dmg', { n: r.dmg }));
          parts.push(T('life', { a: r.lifeBefore, b: r.lifeAfter }));
          return parts.join(' · ');
        })();
      });
    });
    if (tab) tab.classList.toggle('has' , !!rows.length);
  }

  function build() {
    if (panel) return;
    panel = document.createElement('div');
    panel.id = 'hwPanel';
    panel.className = 'hw-panel';
    panel.setAttribute('role', 'status');
    panel.innerHTML =
      '<div class="hw-head"><span class="hw-title">⚔ ' + esc(T('title')) + '</span>' +
      '<span class="hw-turn" id="hwTurn"></span>' +
      '<button class="hw-close" type="button" aria-label="' + esc(T('close')) + '">×</button></div>' +
      '<div class="hw-body" id="hwRows"></div>' +
      '<div class="hw-foot" id="hwFoot"></div>' +
      '<div class="hw-hist" id="hwHist"></div>';
    document.body.appendChild(panel);
    rowsEl = panel.querySelector('#hwRows');
    footEl = panel.querySelector('#hwFoot');
    histEl = panel.querySelector('#hwHist');
    turnEl = panel.querySelector('#hwTurn');
    panel.querySelector('.hw-close').addEventListener('click', function () {
      userOff = true;
      try { localStorage.setItem(OFF_KEY, '1'); } catch (e) {}
      open(false);
    });

    tab = document.createElement('button');
    tab.id = 'hwTab';
    tab.className = 'hw-tab';
    tab.type = 'button';
    tab.textContent = '⚔';
    tab.setAttribute('aria-label', T('open'));
    tab.title = T('title');
    tab.addEventListener('click', function () {
      userOff = false;
      try { localStorage.removeItem(OFF_KEY); } catch (e) {}
      render();
      open(panel.classList.contains('is-open') ? false : true);
    });
    document.body.appendChild(tab);
  }

  function open(on) {
    build();
    panel.classList.toggle('is-open', !!on);
    if (on) { clearTimeout(hideTimer); }
    tab.classList.toggle('is-shown', !on);
  }

  /* ---------- enganche ---------- */
  var wrapped = null;

  function install() {
    if (typeof resolveCombat !== 'function') return false;
    if (resolveCombat === wrapped) return true;     /* ya envuelto por nosotros */
    var base = resolveCombat;
    var fn = function (atkP, defP, attackers, blocks) {
      var s = g();
      var take = !!(s && attackers && attackers.length && !s.auto && !window.__simFast && !s.over);
      var before = null;
      if (take) {
        before = { pre: {}, defLife: num(defP.life), turnNo: num(s.turnNo) };
        [s.you, s.ai].forEach(function (P) {
          var side = P === s.you ? 'you' : 'ai';
          (P && P.bf ? P.bf : []).forEach(function (x) {
            before.pre[x.id] = { id: x.id, name: cardNm(x.card), pow: powOfP(x), tou: thOfP(x), side: side };
          });
        });
      }
      var r = base.apply(this, arguments);
      if (take) { try { record(atkP, defP, attackers, blocks, before); } catch (e) {} }
      return r;
    };
    fn.__hw = true;
    wrapped = fn;
    resolveCombat = fn;
    return true;
  }

  build();
  install();
  setTimeout(install, 900);
  window.addEventListener('load', function () { setTimeout(install, 500); });

  window.WAR = {
    version: VERSION,
    get combats() { return rows.slice(); },
    show: function () { render(); open(true); },
    hide: function () { open(false); }
  };
})();
