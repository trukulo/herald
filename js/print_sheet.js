/* Hoja de impresión compartida por game.html y cubedraft.html.
 *
 * openPrintSheet(html, win):
 *   escribe `html` en `win` (o abre una pestaña si no se pasa), espera a que carguen las
 *   imágenes y las fuentes de ese documento y lanza el diálogo de impresión, con tope de
 *   12 s para no dejar nunca una ventana muda. Devuelve la ventana, o null si el navegador
 *   bloquea la pestaña.
 *
 * La ventana debe abrirse en el propio clic del usuario: si se abre después de un await,
 * el navegador la bloquea. Por eso `win` es opcional — el tablero la abre antes de pedir
 * datos a Scryfall y aquí solo se rellena.
 */
(function () {
  'use strict';
  function openPrintSheet(html, win) {
    var w = win || window.open('', '_blank');
    if (!w) return null;
    try {
      w.document.open();
      w.document.write(html);
      w.document.close();
    } catch (e) { return w; }
    var fired = false;
    function fire() {
      if (fired) return;
      fired = true;
      try { w.focus(); w.print(); } catch (e) {}
    }
    function whenReady() {
      var imgs = [];
      try { imgs = [].slice.call(w.document.images); } catch (e) {}
      var waits = imgs.map(function (im) {
        if (im.complete) return Promise.resolve();
        return new Promise(function (r) {
          im.addEventListener('load', r, { once: true });
          im.addEventListener('error', r, { once: true });
        });
      });
      Promise.all(waits).then(function () {
        var fonts = Promise.resolve();
        try { if (w.document.fonts && w.document.fonts.ready) fonts = w.document.fonts.ready; } catch (e) {}
        fonts.then(function () { setTimeout(fire, 120); }, function () { setTimeout(fire, 120); });
      }, function () { setTimeout(fire, 120); });
    }
    if (w.document.readyState === 'complete') whenReady();
    else w.addEventListener('load', whenReady);
    setTimeout(fire, 12000);
    return w;
  }
  window.openPrintSheet = openPrintSheet;
})();
