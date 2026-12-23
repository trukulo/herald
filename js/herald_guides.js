/* ===== herald-guides · guías de set en PDF y vídeo =====
   Lista los PDF de guides/ y enlaza los vídeos guía de los sets ya publicados.
   El visor abre el PDF o el vídeo dentro de la web; el botón «Abrir en nueva
   pestaña» queda como alternativa. Si un recurso falla, el enlace directo sigue ahí. */
(function () {
  'use strict';
  var VERSION = 'guides 3';

  var GUIDES = [
    { code: 'ECL', name: 'Lorwyn Eclipsed', year: 2026, pdf: 'guides/Herald-Lorwyn-Eclipsed-Guide-EN.pdf', video: 'U6grLvK4pag' },
    { code: 'FDN', name: 'Foundations', year: 2024, pdf: 'guides/Herald-Foundations-Guide-EN.pdf', video: 'vaSFnoP6gwo' },
    { code: 'BLB', name: 'Bloomburrow', year: 2024, pdf: 'guides/Herald-Bloomburrow-Guide-EN.pdf', video: '5IYohBcdWjg' },
    { code: 'NEO', name: 'Kamigawa: Neon Dynasty', year: 2022, pdf: 'guides/Herald-Neon-Kamigawa-Guide-EN.pdf', video: 'APr5TpCDaEc' },
    { code: 'M21', name: 'Core Set 2021', year: 2020, pdf: 'guides/Herald-Core-Set-2021-Guide-EN.pdf', video: 'r7AyzQQVZzU' },
    { code: 'M20', name: 'Core Set 2020', year: 2019, pdf: 'guides/Herald-Core-Set-2020-Guide-EN.pdf', video: 'gAbTy1mWe5g' },
    { code: 'ELD', name: 'Throne of Eldraine', year: 2019, pdf: 'guides/Herald-Eldraine-Guide-EN.pdf', video: '4N7lMXRXZ5w' },
    { code: 'RNA', name: 'Ravnica Allegiance', year: 2019, pdf: 'guides/Herald-Ravnica-Allegiance-Guide-EN.pdf', video: 'dzgmXD6S8zI' },
    { code: 'GRN', name: 'Guilds of Ravnica', year: 2018, pdf: 'guides/Herald-Guilds-of-Ravnica-Guide-EN.pdf', video: 'TEJIC1in3nM' },
    { code: 'M19', name: 'Core Set 2019', year: 2018, pdf: 'guides/Herald-Core-Set-2019-Guide-EN.pdf', video: 'I8FgsjUNt_k' },
    { code: 'DOM', name: 'Dominaria', year: 2018, pdf: 'guides/Herald-Dominaria-Guide-EN.pdf', video: 'FFCGiaYAaTg' },
    { code: 'ORI', name: 'Magic Origins', year: 2015, pdf: 'guides/Herald-Origins-Guide-EN.pdf', video: 'SyCdmvqSUkw' }
  ];

  var TXT = {
    es: {
      'nav.guides': 'Guías',
      'guides.deepEyebrow': 'Análisis Profundo · Deep Research',
      'guides.deepT': 'Documento profundo para revisión experta',
      'guides.deepP': 'El documento maestro completo, actualizado: incluye el capítulo 23 «¿Es Heraldo uno de los mejores sistemas para aprender Magic?» y los anexos A4 (catálogo de sets 2015–2026) y A5 (coste frente a Pauper), además de las preguntas abiertas para revisar el formato. En español, inglés y francés.',
      'guides.deepNote': 'Novedad (23/12/2026): el capítulo 23 y los anexos A4 y A5 ya están en los tres PDF, en español, inglés y francés.',
      'guides.eyebrow': 'Guías de set',
      'guides.title': 'Guías',
      'guides.desc': 'Guías en PDF de los sets analizados, con la valoración carta a carta. Los sets con vídeo tienen también su guía en YouTube.',
      'guides.newTab': 'Abrir en nueva pestaña',
      'guides.close': 'Cerrar',
      'guides.pdf': 'Abrir PDF',
      'guides.video': 'Ver vídeo',
      'guides.pdfVideo': 'PDF',
      'guides.videoTag': 'Vídeo',
      'guides.pdfMeta': 'Guía en PDF · inglés',
      'guides.viewPdf': 'Guía en PDF',
      'guides.viewVideo': 'Guía en vídeo'
    },
    en: {
      'nav.guides': 'Guides',
      'guides.deepEyebrow': 'Deep Research · Deep Analysis',
      'guides.deepT': 'In-depth document for expert review',
      'guides.deepP': 'The complete master document, updated: it includes chapter 23 "Is Herald one of the best systems for learning Magic?" and annexes A4 (2015–2026 set catalogue) and A5 (cost versus Pauper), plus the open questions to review the format. In Spanish, English and French.',
      'guides.deepNote': 'New (23/12/2026): chapter 23 and annexes A4 and A5 are now in all three PDFs, in Spanish, English and French.',
      'guides.eyebrow': 'Set guides',
      'guides.title': 'Guides',
      'guides.desc': 'PDF guides for every analysed set, with card-by-card ratings. Sets with a video also have their guide on YouTube.',
      'guides.newTab': 'Open in new tab',
      'guides.close': 'Close',
      'guides.pdf': 'Open PDF',
      'guides.video': 'Watch video',
      'guides.pdfVideo': 'PDF',
      'guides.videoTag': 'Video',
      'guides.pdfMeta': 'PDF guide · English',
      'guides.viewPdf': 'PDF guide',
      'guides.viewVideo': 'Video guide'
    },
    fr: {
      'nav.guides': 'Guides',
      'guides.deepEyebrow': 'Analyse approfondie · Deep Research',
      'guides.deepT': 'Document profond pour relecture par des experts',
      'guides.deepP': 'Le document maître complet, mis à jour : il inclut le chapitre 23 « Héraut est-il l’un des meilleurs systèmes pour apprendre Magic ? » et les annexes A4 (catalogue des sets 2015–2026) et A5 (coût face à Pauper), ainsi que les questions ouvertes pour relire le format. En espagnol, anglais et français.',
      'guides.deepNote': 'Nouveauté (23/12/2026) : le chapitre 23 et les annexes A4 et A5 figurent maintenant dans les trois PDF, en espagnol, en anglais et en français.',
      'guides.eyebrow': 'Guides de set',
      'guides.title': 'Guides',
      'guides.desc': 'Guides PDF des sets analysés, avec la note carte par carte. Les sets en vidéo ont aussi leur guide sur YouTube.',
      'guides.newTab': 'Ouvrir dans un nouvel onglet',
      'guides.close': 'Fermer',
      'guides.pdf': 'Ouvrir le PDF',
      'guides.video': 'Voir la vidéo',
      'guides.pdfVideo': 'PDF',
      'guides.videoTag': 'Vidéo',
      'guides.pdfMeta': 'Guide PDF · anglais',
      'guides.viewPdf': 'Guide PDF',
      'guides.viewVideo': 'Guide vidéo'
    }
  };

  function lang() {
    try {
      if (typeof LANG === 'string' && LANG) return String(LANG).toLowerCase().slice(0, 2);
      return String(document.documentElement.lang || 'es').toLowerCase().slice(0, 2);
    } catch (e) { return 'es'; }
  }
  function T(k) {
    var L = lang();
    var d = TXT[L] || TXT.es;
    if (d && d[k] != null) return d[k];
    return TXT.es[k] || k;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* añade las claves al diccionario común para que applyI18n las traduzca */
  try {
    if (typeof I18N === 'object' && I18N) {
      ['es', 'en', 'fr'].forEach(function (l) { if (I18N[l]) Object.assign(I18N[l], TXT[l]); });
    }
  } catch (e) {}

  function render() {
    var box = document.getElementById('guidesGrid');
    if (!box) return;
    var html = '';
    GUIDES.forEach(function (g, i) {
      html += '<article class="guide-card">' +
        '<div class="gcode"><span class="gbadge">' + esc(g.code) + '</span><span>' + esc(g.year) + '</span></div>' +
        '<h3>' + esc(g.name) + '</h3>' +
        '<p class="gmeta">' + esc(T('guides.pdfMeta')) + (g.video ? '<span class="gv">' + esc(T('guides.videoTag')) + '</span>' : '') + '</p>' +
        '<div class="guide-actions">' +
        '<button type="button" class="btn sm gfull" data-guide-pdf="' + i + '">' + esc(T('guides.pdf')) + '</button>' +
        (g.video ? '<button type="button" class="btn sm sec gfull" data-guide-video="' + i + '">' + esc(T('guides.video')) + '</button>' : '') +
        '</div></article>';
    });
    box.innerHTML = html;
  }

  function openViewer(kind, g) {
    var ov = document.getElementById('guideView');
    var body = document.getElementById('guideViewBody');
    var title = document.getElementById('guideViewTitle');
    var open = document.getElementById('guideViewOpen');
    if (!ov || !body || !g) return;
    var url, label;
    if (kind === 'video' && g.video) {
      url = 'https://www.youtube-nocookie.com/embed/' + g.video + '?rel=0';
      label = T('guides.viewVideo') + ': ' + g.name;
      open.href = 'https://youtu.be/' + g.video;
      open.textContent = T('guides.newTab');
    } else {
      url = g.pdf + '#view=FitH';
      label = T('guides.viewPdf') + ': ' + g.name;
      open.href = g.pdf;
      open.textContent = T('guides.newTab');
    }
    if (title) title.textContent = label;
    body.innerHTML = kind === 'video'
      ? '<iframe title="' + esc(label) + '" src="' + esc(url) + '" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>'
      : '<iframe title="' + esc(label) + '" src="' + esc(url) + '"></iframe>';
    ov.classList.toggle('gv-pdf', kind !== 'video');
    ov.classList.add('on');
  }
  function closeViewer() {
    var ov = document.getElementById('guideView');
    var body = document.getElementById('guideViewBody');
    if (ov) { ov.classList.remove('on'); ov.classList.remove('gv-pdf'); }
    if (body) body.innerHTML = '';
  }

  function install() {
    render();
    document.addEventListener('click', function (e) {
      var pdf = e.target.closest ? e.target.closest('[data-guide-pdf]') : null;
      if (pdf) {
        var g = GUIDES[+pdf.getAttribute('data-guide-pdf')];
        if (g) openViewer('pdf', g);
        return;
      }
      var vid = e.target.closest ? e.target.closest('[data-guide-video]') : null;
      if (vid) {
        var g2 = GUIDES[+vid.getAttribute('data-guide-video')];
        if (g2) openViewer('video', g2);
        return;
      }
      if (e.target && (e.target.id === 'guideView' || e.target.id === 'guideViewClose')) closeViewer();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeViewer();
    });
    try { if (typeof applyI18n === 'function') applyI18n(); } catch (e) {}
    try { var ov = document.getElementById('guideView'); if (ov) ov.setAttribute('aria-label', T('guides.title')); } catch (e) {}
  }

  document.addEventListener('langchange', function () {
    try { if (typeof LANG === 'string' && LANG) document.documentElement.lang = LANG; } catch (e) {}
    render();
    try { if (typeof applyI18n === 'function') applyI18n(); } catch (e) {}
    try { var ov = document.getElementById('guideView'); if (ov) ov.setAttribute('aria-label', T('guides.title')); } catch (e) {}
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();

  window.HERALD_GUIDES = { version: VERSION, list: GUIDES.slice(), open: openViewer, close: closeViewer };
})();
