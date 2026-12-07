/* Herald · imprimir: lo que rodea a la hoja de proxies.
     · «Hoja de calibración»: regla de 100 mm y la cuadrícula 3 × 3 a tamaño real, con una segunda
       cara para comprobar el doble cara a contraluz
     · «Ajuste del reverso» en mm (X / Y): corrige el desfase propio de cada impresora; se recuerda
       y lo usa la hoja de reversos
     · guía de cortes y de escala bajo los botones
     · el aviso del reverso decía «imprime los reversos espejados»: no hace falta, todos los dorsos
       son iguales y la hoja de reversos va ya preparada para doble cara por el borde largo */
(function () {
  'use strict';
  var sec = document.getElementById('imprimir');
  if (!sec) return;
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  function $(id) { return document.getElementById(id); }
  var KEY = 'herald_print_back_off';

  var TX = {
    es: {
      calib: 'Hoja de calibración', calibTip: 'Una hoja de prueba para comprobar la escala (100 %) y el centrado del doble cara antes de gastar papel.',
      offT: 'Ajuste del reverso', offP: 'Si al imprimir a doble cara el dorso no coincide con el anverso, desplázalo (mm). Positivo: derecha / abajo.',
      offX: 'Horizontal (mm)', offY: 'Vertical (mm)', offReset: 'Poner a 0',
      apart: 'Reversos aparte (impresora sin doble cara)', apartTip: 'Imprime primero todos los anversos y después todos los reversos: da la vuelta al montón por el borde largo y vuelve a meterlo.',
      guideT: 'Antes de imprimir',
      g1: 'Escala <b>100 %</b> («Tamaño real»): nunca «Ajustar a la página». Cada carta sale de <b>63,5 × 88,9 mm</b> (2,5 × 3,5 in), el tamaño estándar de Magic.',
      g2: 'Las 9 cartas van <b>pegadas</b>, sin huecos: no hay que recortar carta a carta. Cortes por hoja: <b>2 verticales + 2 horizontales</b> por dentro y <b>4</b> para quitar el borde blanco (8 pasadas de guillotina).',
      g3: 'Las marcas están en el <b>margen</b>, fuera de las cartas: no se imprime nada encima del arte.',
      g4: 'Doble cara: <b>volteando por el borde largo</b>. Prueba primero con la hoja de calibración.',
      fit: function (p) { return p === 'letter' ? 'Letter: la cuadrícula ocupa 190,5 × 266,7 mm; sobran ~12,7 mm arriba y abajo en total. Mínimo de margen del navegador: 4 mm.' : 'A4: la cuadrícula ocupa 190,5 × 266,7 mm; sobran ~30 mm de alto en total. Mínimo de margen del navegador: 4 mm.'; },
      backTip: 'Si no eliges imagen, el reverso lleva el emblema del Heraldo. Todos los dorsos son iguales: no hace falta imprimirlos espejados, solo elegir doble cara por el borde largo.',
      cal: { title: 'Calibración', t1: 'Mide la regla: debe medir exactamente 100 mm.', t2: 'Si mide menos, la impresora ha escalado la página: usa «Tamaño real / 100 %».',
        t3: 'Cada recuadro mide 63,5 × 88,9 mm.', back: 'REVERSO', t4: 'Sujeta las dos hojas a contraluz: los recuadros deben coincidir. Si no, ajusta el reverso en milímetros.' }
    },
    en: {
      calib: 'Calibration sheet', calibTip: 'A test page to check scale (100%) and two-sided alignment before wasting paper.',
      offT: 'Back offset', offP: 'If the back does not line up with the front when printed two-sided, shift it (mm). Positive: right / down.',
      offX: 'Horizontal (mm)', offY: 'Vertical (mm)', offReset: 'Reset to 0',
      apart: 'Backs separately (no duplex printer)', apartTip: 'Prints all fronts first and then all backs: flip the stack on the long edge and feed it back in.',
      guideT: 'Before you print',
      g1: 'Scale <b>100%</b> (“Actual size”): never “Fit to page”. Each card comes out at <b>63.5 × 88.9 mm</b> (2.5 × 3.5 in), the standard Magic size.',
      g2: 'The 9 cards sit <b>edge to edge</b>, no gaps: no cutting card by card. Cuts per sheet: <b>2 vertical + 2 horizontal</b> inside and <b>4</b> to trim the white edge (8 guillotine passes).',
      g3: 'The marks are in the <b>margin</b>, outside the cards: nothing is printed over the art.',
      g4: 'Two-sided: <b>flip on the long edge</b>. Try the calibration sheet first.',
      fit: function (p) { return p === 'letter' ? 'Letter: the grid is 190.5 × 266.7 mm; about 12.7 mm of height is left in total. Minimum browser margin: 4 mm.' : 'A4: the grid is 190.5 × 266.7 mm; about 30 mm of height is left in total. Minimum browser margin: 4 mm.'; },
      backTip: 'With no image, the back carries the Herald emblem. All backs are identical: no need to mirror them, just choose two-sided on the long edge.',
      cal: { title: 'Calibration', t1: 'Measure the ruler: it must be exactly 100 mm.', t2: 'If it is shorter, the printer scaled the page: use “Actual size / 100%”.',
        t3: 'Each box is 63.5 × 88.9 mm.', back: 'BACK', t4: 'Hold both sheets up to the light: the boxes must match. If not, adjust the back offset in millimetres.' }
    },
    fr: {
      calib: 'Feuille de calibrage', calibTip: 'Une page d’essai pour vérifier l’échelle (100 %) et l’alignement recto-verso avant de gaspiller du papier.',
      offT: 'Réglage du dos', offP: 'Si le dos ne tombe pas sur le recto en recto-verso, décalez-le (mm). Positif : droite / bas.',
      offX: 'Horizontal (mm)', offY: 'Vertical (mm)', offReset: 'Remettre à 0',
      apart: 'Dos séparés (imprimante sans recto-verso)', apartTip: 'Imprime d’abord toutes les faces puis tous les dos : retournez la pile sur le bord long et remettez-la.',
      guideT: 'Avant d’imprimer',
      g1: 'Échelle <b>100 %</b> (« Taille réelle ») : jamais « Ajuster à la page ». Chaque carte mesure <b>63,5 × 88,9 mm</b> (2,5 × 3,5 in), le format standard de Magic.',
      g2: 'Les 9 cartes sont <b>jointives</b>, sans espace : pas de découpe carte par carte. Coupes par feuille : <b>2 verticales + 2 horizontales</b> à l’intérieur et <b>4</b> pour retirer le bord blanc (8 passes de massicot).',
      g3: 'Les repères sont dans la <b>marge</b>, hors des cartes : rien n’est imprimé sur l’illustration.',
      g4: 'Recto-verso : <b>retournement bord long</b>. Essayez d’abord la feuille de calibrage.',
      fit: function (p) { return p === 'letter' ? 'Letter : la grille fait 190,5 × 266,7 mm ; il reste ~12,7 mm de hauteur au total. Marge minimale du navigateur : 4 mm.' : 'A4 : la grille fait 190,5 × 266,7 mm ; il reste ~30 mm de hauteur au total. Marge minimale du navigateur : 4 mm.'; },
      backTip: 'Sans image, le dos porte l’emblème du Héraut. Tous les dos sont identiques : inutile de les mettre en miroir, choisissez simplement le recto-verso bord long.',
      cal: { title: 'Calibrage', t1: 'Mesurez la règle : elle doit faire exactement 100 mm.', t2: 'Si elle est plus courte, l’imprimante a réduit la page : utilisez « Taille réelle / 100 % ».',
        t3: 'Chaque case mesure 63,5 × 88,9 mm.', back: 'DOS', t4: 'Tenez les deux feuilles à contre-jour : les cases doivent coïncider. Sinon, réglez le dos en millimètres.' }
    }
  };
  function T() { return TX[LG]; }

  /* ---------- texto del aviso del reverso ---------- */
  function fixBackTip() {
    try {
      if (typeof I18N !== 'undefined') ['es', 'en', 'fr'].forEach(function (l) { if (I18N[l]) I18N[l]['pr.backTip'] = TX[l].backTip; });
    } catch (e) {}
    /* solo se escribe si el texto es distinto: reescribirlo igual dispararía otra vez el observador (bucle) */
    var tip = sec.querySelector('[data-i18n="pr.backTip"]');
    if (tip && tip.textContent !== T().backTip) tip.textContent = T().backTip;
  }

  /* ---------- ajuste del reverso (se recuerda) ---------- */
  function loadOff() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveOff() {
    try { localStorage.setItem(KEY, JSON.stringify({ x: $('pBackDx').value, y: $('pBackDy').value })); } catch (e) {}
  }

  function inject() {
    if ($('pBackDx')) return;
    var warn = sec.querySelector('[data-i18n="pr.backTip"]');
    var tx = T(), off = loadOff();
    if (warn) {
      var box = document.createElement('div');
      box.id = 'hpBackOff';
      box.innerHTML =
        '<h4>' + tx.offT + '</h4><p class="mu xs">' + tx.offP + '</p>' +
        '<div class="hp-offrow">' +
        '<label>' + tx.offX + '<input id="pBackDx" type="number" step="0.1" min="-10" max="10" value="' + (off.x || 0) + '"></label>' +
        '<label>' + tx.offY + '<input id="pBackDy" type="number" step="0.1" min="-10" max="10" value="' + (off.y || 0) + '"></label>' +
        '<button type="button" class="btn sec sm" id="pBackOffReset">' + tx.offReset + '</button></div>';
      warn.parentNode.insertBefore(box, warn.nextSibling);
      $('pBackDx').addEventListener('input', saveOff);
      $('pBackDy').addEventListener('input', saveOff);
      $('pBackOffReset').addEventListener('click', function () { $('pBackDx').value = 0; $('pBackDy').value = 0; saveOff(); });
    }
    var duplexBox = $('pDuplex');
    if (duplexBox && !$('pBacksApart')) {
      var lab = duplexBox.closest('label');
      if (lab) {
        var l2 = document.createElement('label');
        l2.className = lab.className; l2.setAttribute('style', lab.getAttribute('style') || ''); l2.title = tx.apartTip;
        l2.innerHTML = '<input type="checkbox" id="pBacksApart" style="width:auto"> <span>' + tx.apart + '</span>';
        lab.parentNode.insertBefore(l2, lab.nextSibling);
        var sync = function () { var on = duplexBox.checked; $('pBacksApart').disabled = !on; l2.style.opacity = on ? '' : '.5'; };
        duplexBox.addEventListener('change', sync); sync();
      }
    }
    var proxy = $('pProxy');
    if (proxy && !$('pCalib')) {
      var b = document.createElement('button');
      b.className = 'btn sec'; b.id = 'pCalib'; b.type = 'button'; b.textContent = tx.calib; b.title = tx.calibTip;
      proxy.parentNode.insertBefore(b, $('pList') || null);
      b.addEventListener('click', printCalibration);
    }
    if (proxy && !$('hpGuide')) {
      var g = document.createElement('div');
      g.id = 'hpGuide';
      g.innerHTML = '<h4>' + tx.guideT + '</h4><ul><li>' + tx.g1 + '</li><li>' + tx.g2 + '</li><li>' + tx.g3 + '</li><li>' + tx.g4 + '</li></ul><p class="mu xs" id="hpFit"></p>';
      var row = proxy.parentNode;
      row.parentNode.insertBefore(g, row.nextSibling);
      updateFit();
    }
  }
  function updateFit() {
    var f = $('hpFit'), p = $('pPaper');
    if (f && p) f.textContent = T().fit(p.value);
  }

  /* ---------- hoja de calibración ---------- */
  function printCalibration() {
    var w = window.open('', '_blank');
    if (!w) { try { toast(t('print.popups')); } catch (e) {} return; }
    var tx = T(), c = tx.cal;
    var paper = $('pPaper') ? $('pPaper').value : 'a4';
    var size = paper === 'letter' ? '215.9mm 279.4mm' : '210mm 297mm';
    var dx = parseFloat(($('pBackDx') || {}).value) || 0, dy = parseFloat(($('pBackDy') || {}).value) || 0;
    var ruler = '<svg class="ruler" viewBox="0 0 100 12" width="100mm" height="12mm" stroke="#000" stroke-width=".2" fill="none">';
    for (var i = 0; i <= 100; i++) {
      var len = i % 10 === 0 ? 6 : (i % 5 === 0 ? 4 : 2.2);
      ruler += '<line x1="' + i + '" y1="0" x2="' + i + '" y2="' + len + '"></line>';
      if (i % 10 === 0) ruler += '<text x="' + i + '" y="10.4" font-size="3" text-anchor="middle" fill="#000" stroke="none" font-family="Arial">' + i + '</text>';
    }
    ruler += '<line x1="0" y1="0" x2="100" y2="0"></line></svg>';
    function cells(back) {
      var out = '';
      for (var n = 1; n <= 9; n++) out += '<div class="cc' + (back ? ' bk' : '') + '"><span>' + (back ? c.back + ' ' : '') + n + '</span></div>';
      return out;
    }
    var html = '<!DOCTYPE html><html lang="' + LG + '"><head><meta charset="utf-8"><title>' + c.title + '</title><style>' +
      '@page{size:' + size + ';margin:4mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'body{margin:0;font-family:Arial,sans-serif;background:#fff}' +
      '.sheet{position:relative;display:grid;width:190.5mm;height:266.7mm;grid-template-columns:repeat(3,63.5mm);grid-auto-rows:88.9mm;margin:0 auto;page-break-after:always}' +
      '.sheet:last-child{page-break-after:auto}' +
      '.cc{border:.25mm solid #000;display:flex;align-items:center;justify-content:center;font:700 9mm Georgia,serif;color:#0003;position:relative}' +
      '.cc.bk{border:.25mm dashed #000}' +
      '.cc::before,.cc::after{content:"";position:absolute;background:#000}.cc::before{left:50%;top:calc(50% - 4mm);width:.2mm;height:8mm}.cc::after{top:50%;left:calc(50% - 4mm);height:.2mm;width:8mm}' +
      '.note{position:absolute;left:0;right:0;font:3.2mm/1.4 Arial;color:#000;padding:0 3mm}' +
      '.ruler{position:absolute;left:5mm}' +
      '@media screen{body{background:#3a4250;padding:14px}.sheet{background:#fff;margin:0 auto 22px;box-shadow:0 6px 24px #0009}}' +
      '</style></head><body>' +
      '<section class="sheet">' + cells(false) +
        '<div class="note" style="top:90.6mm"><b>' + c.title + '</b><br>' + c.t1 + '<br>' + c.t2 + '<br>' + c.t3 + '</div>' +
        '<div style="position:absolute;left:5mm;top:111mm">' + ruler.replace('class="ruler"', '') + '</div>' +
      '</section>' +
      '<section class="sheet" style="transform:translate(' + dx + 'mm,' + dy + 'mm)">' + cells(true) +
        '<div class="note" style="top:90.6mm"><b>' + c.back + ' · X ' + dx + ' mm · Y ' + dy + ' mm</b><br>' + c.t4 + '</div>' +
      '</section></body></html>';
    if (window.openPrintSheet) window.openPrintSheet(html, w);
    else { w.document.open(); w.document.write(html); w.document.close(); }
  }

  /* ---------- arranque ---------- */
  function boot() { inject(); fixBackTip(); updateFit(); }
  boot();
  var p = $('pPaper'); if (p) p.addEventListener('change', updateFit);
  /* si la interfaz se vuelve a pintar (cambio de idioma), se reaplica; con protección contra bucles */
  var busy = false;
  new MutationObserver(function () {
    if (busy) return;
    busy = true;
    try { inject(); fixBackTip(); } finally { setTimeout(function () { busy = false; }, 50); }
  }).observe(sec, { childList: true, subtree: true });
  document.addEventListener('langchange', function () {
    LG = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2);
    if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
    var old = $('hpBackOff'); if (old) old.remove();
    var g = $('hpGuide'); if (g) g.remove();
    var cb = $('pCalib'); if (cb) cb.remove();
    var ab = $('pBacksApart'); if (ab && ab.closest('label')) ab.closest('label').remove();
    inject(); fixBackTip();
  });
  window.__heraldPrint = { printCalibration: printCalibration };
})();
