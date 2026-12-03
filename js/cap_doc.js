/* Documento maestro del Heraldo dentro del tablero (capa `cap-doc`, 3 dic 2026).
   Unificación: la antigua página herald.html ya no es una página aparte. Su documento
   (ES/EN/FR, en `data/herald_doc.js`) se pinta en la sección #documento del tablero y se
   enlaza desde la cabecera. Solo actúa en Heraldo (`FORMAT === 'captain'`; en `Herald/` lo
   fija el build): en los demás formatos no hay sección, ni botón, ni nada.
   Lector: un capítulo (H1) por página, con pager «anterior / siguiente», contador y título,
   barra de progreso, índice con el capítulo activo y sus apartados, y el modo «leer seguido»
   que devuelve el documento entero de un tirón (como la página antigua). */
(function () {
  /* fuera del Heraldo la sección no existe: se quita el hueco vacío del tablero */
  if (typeof FORMAT === 'undefined' || FORMAT !== 'captain') {
    var drop = function () {
      var s = document.getElementById('documento');
      if (s) s.parentNode.removeChild(s);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', drop);
    else drop();
    return;
  }
  var DOC = window.__HERALD_DOC || {};
  if (!DOC.es && !DOC.en) return;

  var TX = {
    es: { nav: 'Documento', title: 'Documento maestro del Heraldo',
      sub: 'El formato entero, con sus reglas y el porqué de cada una. Los botones cambian solo el idioma del documento; el tablero sigue en el suyo.',
      toc: 'Índice', cover: 'Portada', prev: 'Anterior', next: 'Siguiente',
      flowOn: 'Leer seguido', flowOff: 'Leer por páginas',
      foot: 'Documento del formato Heraldo · se lee igual que la antigua página del formato, ahora dentro del tablero.' },
    en: { nav: 'Document', title: 'Herald master document',
      sub: 'The whole format, its rules and the reason for each one. The buttons change only the document language; the board keeps its own.',
      toc: 'Contents', cover: 'Cover', prev: 'Previous', next: 'Next',
      flowOn: 'Read all', flowOff: 'Read by pages',
      foot: 'Herald format document · same text as the old format page, now inside the board.' },
    fr: { nav: 'Document', title: 'Document maître du Héraut',
      sub: 'Le format complet, ses règles et le pourquoi de chacune. Les boutons ne changent que la langue du document ; le plateau garde la sienne.',
      toc: 'Sommaire', cover: 'Couverture', prev: 'Précédent', next: 'Suivant',
      flowOn: 'Lire d\'un trait', flowOff: 'Lire par pages',
      foot: 'Document du format Héraut · le même texte que l\'ancienne page du format, maintenant dans le plateau.' }
  };
  var LANGS = ['es', 'en', 'fr'];
  var lang = '';
  try { lang = localStorage.getItem('heraldo:doclang') || ''; } catch (e) {}
  if (!DOC[lang]) {
    var cur = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    lang = DOC[cur] ? cur : 'es';
  }
  var page = 0, flow = false, data = null;

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
  }
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\\])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return s;
  }
  function slug(s, used) {
    var b = String(s).toLowerCase()
      .replace(/[áàâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
      .replace(/[óòôö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n')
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

  /* Markdown → capítulos (un H1 = una página). El primer H1 es el título del documento:
     no abre página propia porque el hero ya lo lleva; su texto va en la portada. */
  function render(md) {
    var lines = String(md).split(/\r?\n/), chapters = [], used = {}, list = [], i = 0;
    var cur = { id: 'portada', title: '', html: [], subs: [] };
    chapters.push(cur);
    function flushList() {
      if (!list.length) return;
      cur.html.push(renderList(list));
      list = [];
    }
    var seenH1 = false;
    while (i < lines.length) {
      var raw = lines[i], t = raw.trim();
      if (!t) { flushList(); i++; continue; }
      if (/^\|/.test(t) && i + 1 < lines.length && isSep(lines[i + 1])) {
        flushList();
        var head = cells(t), rows = [];
        i += 2;
        while (i < lines.length && /^\|/.test(lines[i].trim())) { rows.push(cells(lines[i].trim())); i++; }
        cur.html.push('<table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + rows.map(function (r) {
            return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table>');
        continue;
      }
      var hm = /^(#{1,4})\s+(.*)$/.exec(t);
      if (hm) {
        flushList();
        var lvl = hm[1].length, txt = hm[2].replace(/\s+#+\s*$/, '').trim();
        var id = slug(txt, used);
        if (lvl === 1) {
          if (!seenH1) {
            seenH1 = true;                 /* título del documento: ya está en el hero */
          } else {
            cur = { id: id, title: txt, html: ['<h1 id="' + id + '">' + inline(txt) + '</h1>'], subs: [] };
            chapters.push(cur);
          }
        } else {
          cur.html.push('<h' + lvl + ' id="' + id + '">' + inline(txt) + '</h' + lvl + '>');
          if (lvl === 2) cur.subs.push({ id: id, txt: txt });
        }
        i++; continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flushList(); cur.html.push('<hr>'); i++; continue; }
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
      cur.html.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    flushList();
    return { chapters: chapters.filter(function (c) { return c.html.length || c.title; }) };
  }

  function labels() {
    var t = TX[lang] || TX.es;
    var nav = document.querySelector('#nav [data-go="documento"]');
    if (nav) nav.textContent = t.nav;
    var h = el('hdocTitle'); if (h) h.textContent = t.title;
    var s = el('hdocSub'); if (s) s.textContent = t.sub;
    var tl = el('hdocTocTitle'); if (tl) tl.textContent = t.toc;
    var f = el('hdocFoot'); if (f) f.textContent = t.foot;
    Array.prototype.forEach.call(document.querySelectorAll('[data-hdoc-lang]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-hdoc-lang') === lang);
    });
  }

  /* La página se guarda por idioma y por capítulo (id), no por número: ES tiene 23
     páginas y EN/FR 20, así que un índice fijo saltaría de capítulo al cambiar. */
  function memo(l) { return 'heraldo:doc:' + l; }
  function numOf(t) { var m = /^(\d+)\b/.exec(t || ''); return m ? m[1] : ''; }
  function savePage() {
    var c = data && data.chapters[page];
    if (!c) return;
    try { localStorage.setItem(memo(lang), c.id); } catch (e) {}
  }
  function loadPage(at) {
    var id = '';
    try { id = localStorage.getItem(memo(lang)) || ''; } catch (e) {}
    page = 0;
    if (id) { data.chapters.forEach(function (c, i) { if (c.id === id) page = i; }); return; }
    /* idioma sin posición guardada: se busca el mismo capítulo por su número y, si a ese
       idioma le falta (el inglés no tiene los capítulos 2-4), el anterior más cercano */
    var n = parseInt(numOf(at), 10) || 0;
    if (!n) return;
    data.chapters.forEach(function (c, i) {
      var k = parseInt(numOf(c.title), 10) || 0;
      if (k && k <= n) page = i;
    });
  }

  function draw() {
    var t = TX[lang] || TX.es, n = data.chapters.length;
    if (page > n - 1) page = n - 1;
    if (page < 0) page = 0;
    var chap = data.chapters[page] || data.chapters[0];

    var body = el('hdocBody');
    if (body) {
      body.innerHTML = flow
        ? data.chapters.map(function (c) { return c.html.join('\n'); }).join('\n')
        : (chap.html.join('\n') || '');
    }

    var toc = el('hdocToc');
    if (toc) {
      toc.innerHTML = data.chapters.map(function (c, idx) {
        if (!c.title && idx > 0) return '';
        var on = !flow && idx === page;
        var out = '<a class="lvl1' + (on ? ' on' : '') + '" href="#" data-hdoc-page="' + idx + '">' + esc(c.title || t.cover) + '</a>';
        if (on) {
          out += c.subs.map(function (s) {
            return '<a class="lv2" href="#" data-hdoc-jump="' + s.id + '">' + esc(s.txt) + '</a>';
          }).join('');
        }
        return out;
      }).join('');
    }

    var pg = el('hdocPager');
    if (pg) {
      pg.hidden = flow;                       /* en «leer seguido» no hay páginas que pasar */
      if (!flow) pg.innerHTML =
        '<button type="button" class="hdoc-pg" data-hdoc-page="' + (page - 1) + '"' + (page > 0 ? '' : ' disabled') + '>‹ ' + esc(t.prev) + '</button>' +
        '<span class="hdoc-count"><b>' + (page + 1) + '</b> / ' + n + '</span>' +
        '<button type="button" class="hdoc-pg" data-hdoc-page="' + (page + 1) + '"' + (page < n - 1 ? '' : ' disabled') + '>' + esc(t.next) + ' ›</button>';
    }
    var mode = el('hdocMode');
    if (mode) mode.textContent = flow ? t.flowOff : t.flowOn;

    var bar = el('hdocProg');
    if (bar) bar.style.width = (flow ? 100 : Math.round((page + 1) / n * 100)) + '%';
    var title = el('hdocChapter');
    if (title) title.textContent = flow ? '' : (chap.title || t.cover);

    labels();
  }

  function go(i) {
    var n = data ? data.chapters.length : 0;
    if (!n) return;
    page = Math.max(0, Math.min(n - 1, i));
    savePage();
    var top = el('documento');
    var off = top ? top.getBoundingClientRect().top : 0;
    draw();
    if (top && off < 0) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function pick(l) {
    if (!DOC[l] || l === lang) return;
    var at = data && data.chapters[page] ? data.chapters[page].title : '';
    savePage();
    lang = l;
    try { localStorage.setItem('heraldo:doclang', l); } catch (e) {}
    data = render(DOC[lang] || DOC.es || '');
    loadPage(at);
    draw();
  }

  function build() {
    if (el('hdocBody') || !DOC.es) return;
    var sec = el('documento');
    if (!sec) return;
    sec.innerHTML =
      '<div class="hdoc-hero">' +
        '<h1 id="hdocTitle"></h1><p id="hdocSub"></p>' +
        '<div class="hdoc-langs">' + LANGS.map(function (l) {
          return '<button type="button" data-hdoc-lang="' + l + '">' + l.toUpperCase() + '</button>';
        }).join('') + '</div>' +
      '</div>' +
      '<div class="hdoc-wrap"><aside class="hdoc-toc"><h2 id="hdocTocTitle"></h2><div id="hdocToc"></div></aside>' +
      '<article class="hdoc-page"><div class="hdoc-progress"><i id="hdocProg"></i></div>' +
      '<div class="hdoc-head"><p class="hdoc-chapter" id="hdocChapter"></p>' +
      '<button type="button" class="hdoc-mode" id="hdocMode" data-hdoc-flow></button></div>' +
      '<div class="hdoc-body" id="hdocBody"></div>' +
      '<nav class="hdoc-pager" id="hdocPager"></nav></article></div>' +
      '<p class="hdoc-foot" id="hdocFoot"></p>';
    Array.prototype.forEach.call(sec.querySelectorAll('[data-hdoc-lang]'), function (b) {
      b.onclick = function () { pick(b.getAttribute('data-hdoc-lang')); };
    });
    sec.addEventListener('click', function (e) {
      var node = e.target.closest ? e.target.closest('[data-hdoc-page],[data-hdoc-jump],[data-hdoc-flow]') : null;
      if (!node) return;
      e.preventDefault();
      if (node.hasAttribute('data-hdoc-flow')) { flow = !flow; draw(); return; }
      if (node.hasAttribute('data-hdoc-jump')) {
        var t = el(node.getAttribute('data-hdoc-jump'));
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (node.tagName === 'BUTTON' && node.disabled) return;
      flow = false;
      go(parseInt(node.getAttribute('data-hdoc-page'), 10) || 0);
    });
    data = render(DOC[lang] || DOC.es || '');
    loadPage();
    draw();
  }

  function addNav() {
    var nav = el('nav');
    if (!nav || nav.querySelector('[data-go="documento"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-go', 'documento');
    b.textContent = (TX[lang] || TX.es).nav;
    var play = nav.querySelector('[data-go="jugar"]');
    nav.insertBefore(b, play || null);
  }

  function boot() { addNav(); build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('langchange', function () {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (DOC[l] && l !== lang) pick(l); else labels();
  });
  window.__capDoc = { pick: pick, go: go };
})();
