/* Herald · editor de colecciones: reorganización de la pantalla (solo cambia la disposición,
   la lógica sigue siendo la de cap_coll.js: mismos elementos, mismos ids, mismos eventos).
     · barra superior fija con título, contador y Guardar (antes estaba al final de la página)
     · ajustes de la colección (elegir, nombre, set, idioma) plegados en un bloque propio
     · el sobre que editas arriba y, debajo, las cartas disponibles con sus filtros
     · pestañas de color con barra de progreso 0/20
     · atajos: Ctrl+S guarda, Enter en el filtro añade la primera carta de la lista */
(function () {
  'use strict';
  var sec = document.getElementById('sobres');
  if (!sec) return;
  var ES = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2) === 'es';
  var FR = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2) === 'fr';
  function $(id) { return document.getElementById(id); }
  function div(cls) { var d = document.createElement('div'); d.className = cls; return d; }

  function headerHeight() {
    var h = document.querySelector('header');
    document.documentElement.style.setProperty('--hp-hdr', (h ? h.offsetHeight : 56) + 'px');
  }

  function decorateTabs() {
    var wrap = $('ccColors');
    if (!wrap) return;
    Array.prototype.forEach.call(wrap.querySelectorAll('button[data-c]'), function (b) {
      var m = /(\d+)\s*\/\s*(\d+)\s*$/.exec(b.textContent || '');
      if (!m) return;
      var n = +m[1], max = +m[2] || 20;
      b.style.setProperty('--p', Math.min(100, Math.round(n / max * 100)) + '%');
      b.classList.toggle('full', n >= max);
    });
    var head = document.querySelector('#t-coll .hp-colhead');
    if (head) {
      var on = wrap.querySelector('button[data-c]:not(.sec)');
      head.textContent = (FR ? 'Votre paquet · ' : (ES ? 'Tu sobre · ' : 'Your pack · ')) + (on ? on.textContent : '');
    }
  }

  function organize() {
    var root = $('t-coll');
    if (!root || root.dataset.hpEd) return;
    var need = ['ccTitle', 'ccSave', 'ccAvail', 'ccCards', 'ccFilter', 'ccSearch', 'ccPick', 'ccName', 'ccColors', 'ccView', 'ccViewAvail', 'ccSaved', 'ccHint', 'ccStatus'];
    for (var i = 0; i < need.length; i++) if (!$(need[i])) return;
    var panel = $('ccTitle').closest('.panel');
    if (!panel) return;
    root.dataset.hpEd = '1';
    root.classList.add('hp-ed');

    var rowTitle = $('ccTitle').closest('.row'),
      fieldPick = $('ccPick').closest('.field'),
      rowMeta = $('ccName').closest('.row'),
      status = $('ccStatus'),
      colors = $('ccColors'),
      rowSearch = $('ccSearch').closest('.row'),
      rowView = $('ccView').closest('.row'),
      cards = $('ccCards'),
      rowFilters = $('ccFilter').closest('.row'),
      availTitle = rowFilters.previousElementSibling,
      rowViewAvail = $('ccViewAvail').closest('.row'),
      avail = $('ccAvail'),
      ana = $('ccAnalysis'),
      saved = $('ccSaved').closest('.panel'),
      rowSave = $('ccSave').closest('.row'),
      saveBtn = $('ccSave'),
      hintEl = $('ccHint'),
      hasName = !!$('ccName').value;

    /* barra fija: título + contador | aviso + Guardar */
    var bar = div('hp-bar');
    bar.appendChild(rowTitle);
    var act = div('hp-act');
    act.appendChild(hintEl);
    act.appendChild(saveBtn);
    bar.appendChild(act);
    saveBtn.title = FR ? 'Enregistrer (Ctrl+S)' : (ES ? 'Guardar (Ctrl+S)' : 'Save (Ctrl+S)');
    /* banco de partidas: prueba el mazo que se está editando */
    var bTest = document.createElement('button');
    bTest.type = 'button'; bTest.className = 'btn sec sm'; bTest.id = 'ccTest';
    bTest.textContent = FR ? '▶ Tester le deck' : (ES ? '▶ Probar mazo' : '▶ Test deck');
    bTest.title = FR ? 'Jouez des parties test avec ce deck, sans toucher la table' : (ES ? 'Juega partidas de prueba con este mazo, sin mover la mesa' : 'Play test games with this deck');
    bTest.addEventListener('click', function () {
      if (typeof window.openDeckTest === 'function') window.openDeckTest();
    });
    act.appendChild(bTest);
    /* copiar la colección a texto: solo nombres, en inglés y en su idioma */
    var bCopy = document.createElement('button');
    bCopy.type = 'button'; bCopy.className = 'btn sec sm'; bCopy.id = 'ccCopy';
    bCopy.textContent = FR ? 'Copier la liste' : (ES ? 'Copiar lista' : 'Copy list');
    bCopy.title = FR ? 'Copie les noms par couleur («W - nom dans votre langue — nom en anglais»), triés par votre langue' : (ES ? 'Copia los nombres por color («W - nombre en tu idioma — nombre en inglés»), ordenados por tu idioma' : 'Copies the names by colour (“W - your language name — English name”), sorted by your language');
    bCopy.addEventListener('click', function () {
      if (window.__capColl && window.__capColl.copyCurrent) window.__capColl.copyCurrent();
    });
    act.appendChild(bCopy);
    /* enlace para compartir: el mazo viaja en el ancla, sin servidor */
    var bShare = document.createElement('button');
    bShare.type = 'button'; bShare.className = 'btn sec sm'; bShare.id = 'ccShare';
    bShare.textContent = FR ? '🔗 Lien' : (ES ? '🔗 Enlace' : '🔗 Link');
    bShare.title = FR ? 'Copie un lien qui ouvre cette collection dans un autre navigateur (le deck est dans le lien)' : (ES ? 'Copia un enlace que abre esta colección en otro navegador (el mazo va dentro del enlace)' : 'Copies a link that opens this collection in another browser (the deck is inside the link)');
    bShare.addEventListener('click', function () {
      try { window.__heraldShare.copy(window.__capColl.current()); } catch (e) {}
    });
    act.appendChild(bShare);

    /* ajustes de la colección */
    var det = document.createElement('details');
    det.className = 'hp-meta';
    det.open = !hasName;
    var sum = document.createElement('summary');
    sum.textContent = FR ? 'Collection, nom et set' : (ES ? 'Colección, nombre y set' : 'Collection, name & set');
    det.appendChild(sum);
    det.appendChild(fieldPick);
    det.appendChild(rowMeta);
    det.appendChild(status);

    /* columnas */
    var left = div('hp-col hp-pack');
    var head = document.createElement('h4');
    head.className = 'hp-colhead';
    left.appendChild(head);
    /* acciones del sobre: completar con el criterio del generador y deshacer */
    var C = function () { return window.__capColl; };
    var tt = function (k, fb) { try { return C().t(k); } catch (e) { return fb; } };
    var tools = div('hp-tools');
    var bAuto = document.createElement('button');
    bAuto.type = 'button'; bAuto.className = 'btn sm'; bAuto.id = 'ccAutoFill';
    bAuto.textContent = '✨ ' + tt('autoFill', FR ? 'Compléter avec critères' : (ES ? 'Completar con criterio' : 'Complete with criteria'));
    bAuto.title = tt('autoFillTip', '');
    bAuto.addEventListener('click', function () { if (C() && C().autoFill) C().autoFill(); setTimeout(syncUndo, 0); });
    var bUndo = document.createElement('button');
    bUndo.type = 'button'; bUndo.className = 'btn sec sm'; bUndo.id = 'ccUndo'; bUndo.disabled = true;
    bUndo.textContent = '↶ ' + tt('undo', FR ? 'Annuler' : (ES ? 'Deshacer' : 'Undo'));
    bUndo.title = (FR ? 'Annuler (Ctrl+Z)' : (ES ? 'Deshacer (Ctrl+Z)' : 'Undo (Ctrl+Z)'));
    bUndo.addEventListener('click', function () { if (C() && C().undo) C().undo(); setTimeout(syncUndo, 0); });
    tools.appendChild(bAuto); tools.appendChild(bUndo);
    left.appendChild(tools);
    function syncUndo() { try { bUndo.disabled = !(C() && C().canUndo && C().canUndo()); } catch (e) {} }
    root.addEventListener('click', function () { setTimeout(syncUndo, 30); });
    root.addEventListener('change', function () { setTimeout(syncUndo, 30); });
    left.appendChild(rowSearch);
    left.appendChild(rowView);
    left.appendChild(cards);

    var right = div('hp-col hp-avail');
    if (availTitle) right.appendChild(availTitle);
    right.appendChild(rowFilters);
    right.appendChild(rowViewAvail);
    right.appendChild(avail);

    var cols = div('hp-cols');
    cols.appendChild(left);
    cols.appendChild(right);

    panel.appendChild(bar);
    panel.appendChild(det);
    panel.appendChild(colors);
    panel.appendChild(cols);
    if (ana) panel.appendChild(ana);
    var testHost = $('ccTestHost');
    if (testHost) panel.appendChild(testHost);
    if (saved) panel.appendChild(saved);
    if (rowSave && rowSave.parentNode) rowSave.parentNode.removeChild(rowSave);
    /* la barra va la primera */
    panel.insertBefore(bar, panel.firstChild);

    new MutationObserver(decorateTabs).observe(colors, { childList: true, subtree: true, characterData: true });
    decorateTabs();
    headerHeight();
  }

  /* Enter en el filtro: añade la primera carta de la lista; Ctrl+S: guardar */
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t && t.id === 'ccFilter' && e.key === 'Enter') {
      var first = $('ccAvail') && ($('ccAvail').querySelector('[data-addavail]') || $('ccAvail').querySelector('[data-avail]'));
      if (first) { e.preventDefault(); first.click(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && String(e.key).toLowerCase() === 'z' && sec.classList.contains('on') &&
        !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && window.__capColl && window.__capColl.undo) {
      e.preventDefault();
      window.__capColl.undo();
      var u = $('ccUndo'); if (u) u.disabled = !(window.__capColl.canUndo && window.__capColl.canUndo());
      return;
    }
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 's' && sec.classList.contains('on') && $('ccSave')) {
      e.preventDefault();
      $('ccSave').click();
    }
  });

  /* el editor se monta (y se vuelve a montar al cambiar de idioma): se reorganiza cada vez */
  new MutationObserver(organize).observe(sec, { childList: true });
  addEventListener('resize', headerHeight);
  addEventListener('load', function () { headerHeight(); organize(); });
  organize();
})();
