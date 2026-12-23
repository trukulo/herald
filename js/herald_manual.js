/* ============================================================
   Herald · «Manual de reglas» como punto propio de la web
   (sección #reglas, justo después de «El formato»).
   Pinta el capítulo «Manual de reglas del Heraldo» y, separado y
   marcado, el «Anexo · Multijugador (experimento, no oficial)»,
   leyendo `window.__HERALD_DOC` (ES/EN/FR). No cambia reglas: solo
   muestra el documento maestro. Se repinta con `langchange`.
   ============================================================ */
(function () {
  'use strict';
  var DOC = window.__HERALD_DOC || {};
  if (!DOC.es && !DOC.en) return;
  if (window.__HERALD_MANUAL__) return;
  window.__HERALD_MANUAL__ = true;

  var TX = {
    es: {
      nav: 'Manual de reglas',
      eyebrow: 'Reglamento del jugador',
      title: 'Manual de reglas del Heraldo',
      lede: 'El reglamento completo para jugar partidas de 1 contra 1: qué necesitas, qué cartas entran, cómo se monta el mazo, cómo funciona el heraldo y cómo se prepara la partida. El multijugador va aparte, como experimento no oficial.',
      toc: 'En este manual',
      foot: 'Manual del jugador · Heraldo. El documento maestro completo, con la filosofía y los eventos, está en «Documento».',
      pdfT: 'Para imprimir: hoja de mesa en PDF',
      pdfS: 'Una página A4 con las reglas resumidas: colección, cartas que entran, inicio de partida, Bo3 y multijugador (experimental). Lista para imprimir y tener en la mesa.',
      pdfB: 'Descargar el PDF'
    },
    en: {
      nav: 'Rules manual',
      eyebrow: 'Player rulebook',
      title: 'Herald Rules Manual',
      lede: 'The complete rulebook for 1 vs 1 games: what you need, which cards may enter, how the deck is built, how the herald works and how to set up the game. Multiplayer sits apart, as a non-official experiment.',
      toc: 'In this manual',
      foot: 'Player’s manual · Herald. The full master document, with the philosophy and events, is in “Document”.',
      pdfT: 'For printing: one-page table sheet (PDF)',
      pdfS: 'One A4 page with the rules summarised: collection, legal cards, game start, Bo3 and multiplayer (experimental). Ready to print and keep on the table. The PDF is in Spanish.',
      pdfB: 'Download the PDF'
    },
    fr: {
      nav: 'Manuel des règles',
      eyebrow: 'Règlement du joueur',
      title: 'Manuel des règles du Héraut',
      lede: 'Le règlement complet pour jouer en 1 contre 1 : ce qu’il te faut, quelles cartes entrent, comment monter le deck, comment marche le héraut et comment préparer la partie. Le multijoueur est à part, comme expérience non officielle.',
      toc: 'Dans ce manuel',
      foot: 'Manuel du joueur · Héraut. Le document maître complet, avec la philosophie et les événements, est dans « Document ».',
      pdfT: 'Pour imprimer : feuille de table en PDF',
      pdfS: 'Une page A4 avec les règles résumées : collection, cartes admises, début de partie, Bo3 et multijoueur (expérimental). Prête à imprimer et à garder sur la table. Le PDF est en espagnol.',
      pdfB: 'Télécharger le PDF'
    }
  };

  function lang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    return DOC[l] ? l : 'es';
  }
  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
  }
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\\])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    return s;
  }
  function slug(s, used) {
    var b = String(s).toLowerCase()
      .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
      .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').replace(/ç/g, 'c')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sec';
    var id = b, n = 2;
    while (used[id]) { id = b + '-' + (n++); }
    used[id] = 1;
    return id;
  }
  function cells(line) {
    line = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return line.split('|').map(function (c) { return c.trim(); });
  }
  function isSep(line) {
    return /^\|?[\s:|-]+\|?$/.test(line.trim()) && /-/.test(line);
  }
  function renderList(items) {
    var out = [], stack = [];
    function closeTo(n) { while (stack.length > n) { out.push('</li></' + stack.pop() + '>'); } }
    items.forEach(function (it) {
      var tag = it.ordered ? 'ol' : 'ul';
      var want = it.level + 1;
      closeTo(want);
      if (stack.length < want) { while (stack.length < want) { out.push('<' + tag + '>'); stack.push(tag); } }
      else { out.push('</li>'); }
      out.push('<li>' + inline(it.text));
    });
    closeTo(0);
    return out.join('');
  }

  /* Markdown → un capítulo (H1 = título) con sus apartados H2 para el índice. */
  function renderChapter(md, used, kind) {
    var lines = String(md).split(/\r?\n/), html = [], subs = [], list = [], i = 0;
    function flushList() {
      if (!list.length) return;
      html.push(renderList(list));
      list = [];
    }
    while (i < lines.length) {
      var raw = lines[i], t = raw.trim();
      if (!t) { flushList(); i++; continue; }
      if (/^\|/.test(t) && i + 1 < lines.length && isSep(lines[i + 1])) {
        flushList();
        var head = cells(t), rows = [];
        i += 2;
        while (i < lines.length && /^\|/.test(lines[i].trim())) { rows.push(cells(lines[i].trim())); i++; }
        html.push('<table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + rows.map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table>');
        continue;
      }
      var hm = /^(#{1,4})\s+(.*)$/.exec(t);
      if (hm) {
        flushList();
        var lvl = hm[1].length, txt = hm[2].replace(/\s+#+\s*$/, '').trim();
        var id = slug(kind + '-' + txt, used);
        html.push('<h' + lvl + ' id="' + id + '">' + inline(txt) + '</h' + lvl + '>');
        if (lvl === 2) subs.push({ id: id, txt: txt });
        i++; continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flushList(); html.push('<hr>'); i++; continue; }
      var lm = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(raw);
      if (lm) {
        var indent = lm[1].replace(/\t/g, '    ').length;
        list.push({ level: Math.min(3, Math.floor(indent / 2)), ordered: /\d/.test(lm[2]), text: lm[3] });
        i++; continue;
      }
      flushList();
      var para = [t];
      i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||-{3,}$|\s*([-*+]|\d+[.)])\s)/.test(lines[i].trim())) {
        para.push(lines[i].trim()); i++;
      }
      html.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    flushList();
    return { html: html.join('\n'), subs: subs };
  }

  /* Separa el documento en capítulos por H1 y devuelve el que encaja con `re`. */
  function chapter(md, re) {
    var lines = String(md).split(/\r?\n/), cur = null, keep = false, out = [];
    for (var i = 0; i < lines.length; i++) {
      if (/^# /.test(lines[i])) { keep = re.test(lines[i]); cur = keep; }
      if (cur) out.push(lines[i]);
    }
    return out.join('\n');
  }

  function build() {
    var sec = el('reglas');
    if (window.__CAPTAIN_ONLY !== true && !(typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain')) {
      if (sec && sec.parentNode) sec.parentNode.removeChild(sec);
      return;
    }
    if (!sec) return;
    if (!sec.dataset.ready) {
      sec.innerHTML =
        '<span class="eyebrow" id="rulEyebrow"></span>' +
        '<h1 style="font-size:clamp(30px,4.6vw,50px)" id="rulTitle"></h1>' +
        '<p class="lede mu" id="rulLede" style="max-width:62ch;margin-top:12px"></p>' +
        '<div id="rulToc" style="margin:14px 0 6px;padding:10px 12px;border:1px solid var(--line,#2b3442);border-radius:12px;background:#0b0f14a8;font-size:.8rem;line-height:1.5"></div>' +
        '<div id="rulBody" class="hdoc-body"></div>' +
        '<div id="rulPdf" style="margin:20px 0 0;padding:12px 14px;border:1px solid var(--line,#2b3442);border-radius:12px;background:#0b0f14a8;max-width:74ch;display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between">' +
          '<div style="min-width:200px;flex:1 1 280px"><strong id="rulPdfT" style="display:block;margin-bottom:2px"></strong><span id="rulPdfS" class="mu" style="font-size:.85rem;opacity:.8"></span></div>' +
          '<a class="btn sec" id="rulPdfA" href="guides/Herald-Manual-Reglas-ES.pdf" target="_blank" rel="noopener" download></a>' +
        '</div>' +
        '<p class="mu xs" id="rulFoot" style="margin-top:14px;max-width:74ch;opacity:.65"></p>';
      sec.addEventListener('click', function (e) {
        var a = e.target.closest ? e.target.closest('[data-rul-jump]') : null;
        if (!a) return;
        e.preventDefault();
        var t = el(a.getAttribute('data-rul-jump'));
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      sec.dataset.ready = '1';
    }
    draw();
  }

  function draw() {
    var l = lang(), t = TX[l] || TX.es, md = DOC[l] || DOC.es || '';
    var manMd = chapter(md, /MANUAL DE REGLAS|RULES MANUAL|MANUEL DES RÈGLES/i);
    var annMd = chapter(md, /ANEXO\s*·\s*MULTIJUGADOR|ANNEX\s*·\s*MULTIPLAYER|ANNEXE\s*·\s*MULTIJOUEUR/i);
    if (!manMd) return;
    var used = {}, man = renderChapter(manMd, used, 'm'), ann = annMd ? renderChapter(annMd, used, 'a') : null;

    var nb = el('navRules'); if (nb) nb.textContent = t.nav;
    var e1 = el('rulEyebrow'); if (e1) e1.textContent = t.eyebrow;
    var e2 = el('rulTitle'); if (e2) e2.textContent = t.title;
    var e3 = el('rulLede'); if (e3) e3.textContent = t.lede;
    var e6 = el('rulFoot'); if (e6) e6.textContent = t.foot;
    var e7 = el('rulPdfT'); if (e7) e7.textContent = t.pdfT;
    var e8 = el('rulPdfS'); if (e8) e8.textContent = t.pdfS;
    var e9 = el('rulPdfA'); if (e9) e9.textContent = t.pdfB;

    var toc = el('rulToc');
    if (toc) {
      toc.innerHTML = man.subs.length
        ? '<strong style="display:block;margin-bottom:4px;font-size:.68rem;letter-spacing:.12em;text-transform:uppercase;opacity:.6">' + esc(t.toc) + '</strong>' +
          man.subs.map(function (s) {
            return '<a href="#" data-rul-jump="' + s.id + '" style="display:inline-block;margin:2px 14px 2px 0;color:#e8c574;text-decoration:none">' + esc(s.txt) + '</a>';
          }).join('')
        : '';
    }
    var body = el('rulBody');
    if (body) body.innerHTML = man.html + (ann ? '\n' + ann.html : '');
  }

  function boot() { build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('langchange', function () { draw(); });
  window.__heraldManual = { draw: draw, lang: lang };
})();
