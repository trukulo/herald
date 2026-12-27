/* table_fx: cartas que viajan, choques, carta de la IA en grande y flechas. Solo dibuja. */
(function () {
  var KEY = 'tfx-off', root = document.documentElement, on = true;
  try { on = localStorage.getItem(KEY) !== '1' && !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var btn = document.createElement('button'); btn.id = 'tfxBtn'; btn.type = 'button';
  var ATTX = {
    es: { lbl: 'Animaciones', on: 'sí', off: 'no', tip: 'Activar o desactivar las animaciones de la mesa' },
    en: { lbl: 'Animations', on: 'on', off: 'off', tip: 'Turn table animations on or off' },
    fr: { lbl: 'Animations', on: 'oui', off: 'non', tip: 'Activer ou désactiver les animations de la table' }
  };
  function fxLang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return ['es', 'en', 'fr'].indexOf(l) >= 0 ? l : 'es';
  }
  function paintBtn() {
    var tx = ATTX[fxLang()] || ATTX.es;
    btn.textContent = tx.lbl + ': ' + (on ? tx.on : tx.off);
    btn.title = tx.tip; btn.setAttribute('aria-label', btn.textContent); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    root.classList.toggle('tfx-on', on);
  }
  document.addEventListener('langchange', paintBtn);
  btn.onclick = function () { on = !on; try { localStorage.setItem(KEY, on ? '0' : '1'); } catch (e) {} prev = null; paintBtn(); };
  (document.body || document.documentElement).appendChild(btn); paintBtn();

  var prev = null, queued = false, combatAt = 0;
  var $ = function (id) { return document.getElementById(id); };
  var live = function () { return on && !window.__simFast && typeof G !== 'undefined' && G && G.you && !G.auto && document.body.classList.contains('playing'); };
  var rect = function (el) { var r = el && el.getBoundingClientRect(); return r && r.width ? r : null; };
  var el = function (id) { return document.querySelector('#jTable .bcard[data-perm="' + id + '"]'); };
  var mid = function (r) { return [r.left + r.width / 2, r.top + r.height / 2]; };

  function ghost(node, r) {
    var g = node.cloneNode(true);
    g.removeAttribute('data-perm'); g.removeAttribute('id');
    g.className += ' tfx'; g.style.cssText += ';position:fixed!important;left:' + r.left + 'px!important;top:' + r.top + 'px!important;width:' + r.width + 'px!important;height:' + r.height + 'px!important;opacity:1';
    document.body.appendChild(g); return g;
  }
  var lastSound = {};
  function sound(name, delay) {
    setTimeout(function () {
      if (Date.now() - (lastSound[name] || 0) < 70) return;
      lastSound[name] = Date.now();
      if (window.SFX) window.SFX.play(name);   /* respeta el boton de silencio */
    }, delay || 0);
  }
  function fly(node, from, to, opts) {
    if (!node || !from || !to) return;
    var wait = (opts && opts.delay) || 0;
    sound('slide', wait);
    if (!(opts && opts.out)) sound('place', wait + 360);
    var g = ghost(node, to), a = mid(from), b = mid(to), s = from.width / to.width;
    var frames = [{ transform: 'translate(' + (a[0] - b[0]) + 'px,' + (a[1] - b[1]) + 'px) scale(' + s + ') rotate(-6deg)' }, { transform: 'none' }];
    if (opts && opts.out) frames = [{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (b[0] - a[0]) + 'px,' + (b[1] - a[1]) + 'px)', opacity: 0 }];
    var an = g.animate(frames, { duration: 420, delay: (opts && opts.delay) || 0, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' });
    an.onfinish = an.oncancel = function () { g.remove(); };
  }
  function num(r, text, delay) {
    if (!r) return;
    var d = document.createElement('div'); d.className = 'tfx-num'; d.textContent = text;
    d.style.left = mid(r)[0] + 'px'; d.style.top = mid(r)[1] + 'px';
    document.body.appendChild(d);
    d.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.25)', offset: .25 }, { opacity: 0, transform: 'translateY(-46px)' }], { duration: 1100, delay: delay, fill: 'both' }).onfinish = function () { d.remove(); };
  }
  function spot(name) {
    var src = '';
    try { src = cardImg(cardOfSafe(name)); } catch (e) {}
    if (!src) return;
    var i = document.createElement('img'); i.className = 'tfx-spot'; i.alt = name; i.src = src;
    document.querySelectorAll('.tfx-spot').forEach(function (x) { x.remove(); });
    document.body.appendChild(i);
    i.animate([{ opacity: 0, scale: .7 }, { opacity: 1, scale: 1, offset: .15 }, { opacity: 1, scale: 1, offset: .8 }, { opacity: 0, scale: .9 }], { duration: 1300, fill: 'both' }).onfinish = function () { i.remove(); };
  }
  function arrow(from, to) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    var a = from, b = mid(to), cx = (a[0] + b[0]) / 2, cy = Math.min(a[1], b[1]) - 70;
    var ang = Math.atan2(b[1] - cy, b[0] - cx), tip = function (d) { return (b[0] - 18 * Math.cos(ang + d)) + ' ' + (b[1] - 18 * Math.sin(ang + d)); };
    p.setAttribute('d', 'M' + a + ' Q' + cx + ' ' + cy + ' ' + b + ' M' + tip(.5) + ' L' + b + ' L' + tip(-.5));
    svg.setAttribute('class', 'tfx-svg'); svg.appendChild(p); document.body.appendChild(svg);
    svg.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: 1200, fill: 'both' }).onfinish = function () { svg.remove(); };
  }

  function snapshot() {
    var s = { perms: {}, hand: [], gy: { you: G.you.gy.slice(), ai: G.ai.gy.slice() }, game: G.you };
    ['you', 'ai'].forEach(function (side) {
      G[side].bf.forEach(function (x) {
        var n = el(x.id), r = rect(n);
        if (n) n.style.setProperty('--tilt', (((Number(x.id) || String(x.id).length) * 37) % 5 - 2) * .5 + 'deg');
        if (r) s.perms[x.id] = { side: side, name: x.name || x.card.name, node: n.cloneNode(true), rect: r, dmg: x.dmg || 0, pt: x.a + '/' + x.b };
      });
    });
    var cards = document.querySelectorAll('#jYouHand .hcard');
    G.you.hand.forEach(function (name, i) { if (cards[i]) s.hand.push({ name: name, node: cards[i], rect: rect(cards[i]) }); });
    return s;
  }

  function sync() {
    queued = false;
    if (!live()) { prev = null; return; }
    var now = snapshot(), old = prev; prev = now;
    if (!old || old.game !== now.game) { if (!now.perms || !Object.keys(now.perms).length) sound('shuffle'); return; }
    var delay = Date.now() - combatAt < 700 ? 520 : 0, hit = [], deadNames = [], id;
    var left = old.hand.slice();
    now.hand.forEach(function (c) {          /* robar: del mazo a la mano */
      var i = left.findIndex(function (o) { return o.name === c.name; });
      if (i >= 0) left.splice(i, 1); else fly(c.node, rect($('jMyLib')), c.rect);
    });
    for (id in now.perms) {
      var p = now.perms[id], o = old.perms[id];
      if (!o) {                              /* jugar: de la mano (o del rival) a la mesa */
        var from = null;
        if (p.side === 'you') { var h = left.find(function (c) { return c.name === p.name; }); from = h && h.rect; }
        else { from = rect($('jAiLib')); if (!/land/i.test((el(id) || {}).className || '')) spot(p.name); }
        var node = el(id);
        if (node && from) { node.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 420 }); fly(node, from, p.rect); }
      } else if (p.dmg > o.dmg || p.pt !== o.pt) hit.push(p.rect);
    }
    for (id in old.perms) {
      var d = old.perms[id];
      if (now.perms[id] || G[d.side].bf.some(function (x) { return String(x.id) === id; })) continue;
      var me = d.side === 'you', grew = now.gy[d.side].length > old.gy[d.side].length;
      deadNames.push(d.name); hit.push(d.rect);   /* morir: al cementerio; si no, se desvanece */
      fly(d.node, d.rect, rect($(grew ? (me ? 'jMyGy' : 'jAiGy') : (me ? 'jMyLib' : 'jAiLib'))) || d.rect, { out: true, delay: delay });
    }
    ['you', 'ai'].forEach(function (side) {   /* hechizos: carta grande (IA) y flechas a lo afectado */
      now.gy[side].slice(old.gy[side].length).forEach(function (name) {
        var type = '';
        try { type = cardOfSafe(name).type || ''; } catch (e) {}
        if (!/instant|sorcery|instant[áa]neo|conjuro/i.test(type) || deadNames.indexOf(name) >= 0) return;
        if (side === 'ai') spot(name);
        if (Date.now() - combatAt > 700) hit.slice(0, 5).forEach(function (r) { arrow([innerWidth / 2, innerHeight * (side === 'ai' ? .3 : .7)], r); });
      });
    });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(function () { requestAnimationFrame(sync); }); } }

  var paint = renderBoard;
  renderBoard = function () { var r = paint.apply(this, arguments); queue(); return r; };

  var fight = resolveCombat;
  resolveCombat = function (atkP, defP, attackers, blocks) {
    try {
      if (live()) {
        combatAt = Date.now();
        (attackers || []).forEach(function (a) {
          var n = el(a.id), r = rect(n);
          if (!r) return;
          var bs = [].concat((blocks || {})[a.id] || []).map(function (b) { return defP.bf.find(function (x) { return x.id === (b.id || b); }); }).filter(Boolean);
          var br = bs.length && rect(el(bs[0].id)), a0 = mid(r);
          var goal = br ? mid(br) : [a0[0], innerHeight * (atkP === G.you ? .16 : .8)];
          var g = ghost(n, r), dx = (goal[0] - a0[0]) * .75, dy = (goal[1] - a0[1]) * .75;
          g.animate([{ transform: 'none' }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.08)', offset: .55 }, { transform: 'none' }], { duration: 650, easing: 'ease-in-out' }).onfinish = function () { g.remove(); };
          if (br) {
            num(br, '-' + pwOf(a), 340);
            var back = bs.reduce(function (t, b) { return t + pwOf(b); }, 0);
            if (back > 0) num(r, '-' + back, 420);
          } else num({ left: goal[0], top: goal[1], width: 0, height: 0 }, '-' + pwOf(a), 340);
        });
      }
    } catch (e) { console.warn('table_fx', e); }
    return fight.apply(this, arguments);
  };

  /* la IA deja un poco mas de aire para que se vea cada jugada */
  var pace = window.__aiPace;
  if (pace) window.__aiPace = function (ms) { var v = pace.apply(this, arguments); return live() && ms >= 500 ? Math.round(v * 1.25) : v; };

  /* Otras capas de efectos preguntan si esta ya mueve las cartas (vuelo y embestida),
     para no dibujar una segunda copia de la misma carta. */
  window.TableFX = { live: live };
})();
