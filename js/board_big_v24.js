/* Tablero grande (v24): solo coloca y dimensiona; no toca reglas ni estado */
(function () {
  var play = document.querySelector('#jTable .jplay');
  if (!play) return;
  var $ = function (id) { return document.getElementById(id); };
  [['jAiLand', 'jAiBf'], ['jYouLand', 'jYouBf']].forEach(function (p) {
    var row = document.createElement('div'); row.className = 'jrow';
    var land = $(p[0]), bf = $(p[1]);
    play.insertBefore(row, land.nextElementSibling === bf ? land : bf);
    row.appendChild(land); row.appendChild(bf);
  });
  var wide = matchMedia('(min-width:761px)'), R = .716;

  function perms(box) { return [].slice.call(box.querySelectorAll('.bcard[data-perm]')); }
  function find(el) {
    var all = G.you.bf.concat(G.ai.bf);
    for (var i = 0; i < all.length; i++) if (String(all[i].id) === el.dataset.perm) return all[i];
  }
  function color(el) {
    var x = find(el), c = (x && x.card) || {};
    var k = (c.prod && c.prod.length ? c.prod : c.ci || []).filter(function (v) { return 'WUBRG'.indexOf(v) >= 0; });
    return k.length ? k.join('') : 'C';
  }
  function put(el, x, y, w, z) {
    var s = el.style;
    s.setProperty('width', w + 'px', 'important');
    s.setProperty('left', x + 'px', 'important');
    s.setProperty('top', y + 'px', 'important');
    s.zIndex = z;
  }
  /* reparte n cartas en un ancho; si no caben, se superponen */
  function spread(list, x0, width, h, w, align) {
    var n = list.length; if (!n) return;
    var tapped = list.some(function (e) { return e.classList.contains('tapped'); });
    var want = tapped ? w / R * .86 : w + 8;
    var step = n > 1 ? Math.min(want, (width - w) / (n - 1)) : 0;
    var used = w + step * (n - 1);
    var x = x0 + (align === 'right' ? width - used : (width - used) / 2);
    list.forEach(function (e, i) { e.toggleAttribute("data-ov", step < w && i < n - 1); put(e, x + step * i, (h - w / R) / 2, w, i + 1); });
  }
  function lands(box) {
    var list = perms(box), h = box.parentNode.clientHeight, piles = {};
    list.forEach(function (e) { var k = color(e); (piles[k] = piles[k] || []).push(e); });
    var keys = Object.keys(piles).sort(function (a, b) {
      var o = 'WUBRGC'; return a.length - b.length || o.indexOf(a) - o.indexOf(b);
    });
    var max = window.innerWidth * .28, n = Math.max(keys.length, 1);
    var w = Math.floor(Math.min(h * .64 * R, (max - 8 * n) / n));
    var ch = w / R;
    keys.forEach(function (k, p) {
      /* las giradas al fondo, las disponibles delante */
      var g = piles[k].sort(function (a, b) { return b.classList.contains('tapped') - a.classList.contains('tapped'); });
      var step = g.length > 1 ? Math.min(ch * .2, (h - ch - 6) / (g.length - 1)) : 0;
      g.forEach(function (e, i) { put(e, 4 + p * (w + 8), 3 + step * i, w, i + 1); });
    });
    box.parentNode.style.setProperty('--landw', Math.max(keys.length * (w + 8) + 4, 60) + 'px');
  }
  function field(box) {
    var list = perms(box), h = box.clientHeight, W = box.clientWidth - 16;
    var creatures = [], side = [];
    list.forEach(function (e) {
      var x = find(e);
      (x && x.card && x.card.creature ? creatures : side).push(e);
    });
    var w = Math.floor(Math.min((h - 8) * R, 240));
    var sideW = side.length ? Math.min(side.length * (w + 8), W * (creatures.length ? .34 : 1)) : 0;
    sideW = sideW && Math.max(sideW, w);
    spread(creatures, 8, W - (sideW ? sideW + 14 : 0), h, w, 'center');
    spread(side, 8 + W - sideW, sideW, h, w, 'right');
  }
  /* abanico: asoma algo más de media carta desde el borde inferior */
  function hand() {
    var box = $('jYouHand'), list = box.querySelectorAll('.hcard'), n = list.length;
    var w = Math.round(Math.max(100, Math.min(window.innerHeight * .215, 250)));
    var hh = Math.round(w / R * .57);
    /* ningun contenedor recorta la mano: las cartas siguen hasta el borde de la pantalla */
    for (var a = box; a && a !== document.body; a = a.parentElement) {
      a.style.setProperty('overflow', 'visible', 'important');
      a.style.setProperty('contain', 'none', 'important');
      a.style.setProperty('clip-path', 'none', 'important');
    }
    box.style.setProperty('--hw', w + 'px');
    box.style.setProperty('--hh', hh + 'px');
    box.style.setProperty('--rise', Math.max(0, Math.round(box.getBoundingClientRect().top + 10 + w / R - window.innerHeight + 18)) + 'px');
    var step = n > 1 ? Math.min(w * .64, (box.clientWidth * .75 - w) / (n - 1)) : 0;
    [].forEach.call(list, function (e, i) {
      e.style.setProperty('margin', '0 0 0 ' + (i ? step - w : 0) + 'px', 'important');
      e.style.zIndex = i + 1;
    });
  }
  var queued = false, mo;
  function layout() {
    queued = false;
    if (!wide.matches || typeof G === 'undefined' || !G || !G.you || !play.clientHeight) return;
    hand();
    ['jAiLand', 'jYouLand'].forEach(function (id) { lands($(id)); });
    ['jAiBf', 'jYouBf'].forEach(function (id) { field($(id)); });
    mo.takeRecords();
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(layout); } }
  mo = new MutationObserver(queue);
  mo.observe(play, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new ResizeObserver(queue).observe(play);
  queue();
})();
