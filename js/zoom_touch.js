/* ============================================================
   zoom-touch · la vista grande (#cardZoom) en pantallas táctiles

   Problema: el zoom de las cartas se abre al pasar el ratón o con Tab. En un
   móvil o una tableta no hay «hover», así que no se podía ver una carta de
   cerca sin abrir su ventana.

   Solución: pulsación larga (420 ms) sobre cualquier carta. Al soltar, el clic
   de después no elige ni juega la carta: solo cierra el zoom si se toca fuera.
   Se arrastra más de 12 px y se cancela, para no estorbar al arrastre de cartas.

   No cambia nada con el ratón: los eventos de tipo «mouse» salen al instante.
   ============================================================ */
(() => {
  if (window.__zoomTouch) return;

  const HOLD = 420;          // ms con el dedo quieto
  const SLOP = 12;           // px de movimiento que cancelan la pulsación
  let timer = null, el = null, x0 = 0, y0 = 0, fired = false;

  /* la carta bajo el dedo: un `[data-nm]`, o una imagen que zoom_any sepa nombrar */
  function targetOf(e) {
    const t = e.target;
    if (!t || !t.closest) return null;
    const nm = t.closest('[data-nm]');
    if (nm) return nm;
    if (t.tagName !== 'IMG' || t.id === 'cardZoom') return null;
    const any = window.__zoomAny;
    const name = any && any.nameFor && any.nameFor(t.getAttribute('src') || t.currentSrc);
    if (!name) return null;
    t.dataset.nm = name;
    return t;
  }

  const stop = () => { clearTimeout(timer); timer = null; };

  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    stop();
    fired = false;
    el = targetOf(e);
    if (!el) { if (typeof hideZoom === 'function') hideZoom(); return; }
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => {
      timer = null; fired = true;
      if (typeof showZoom === 'function') showZoom(el);
      try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) { }
    }, HOLD);
  }, true);

  document.addEventListener('pointermove', e => {
    if (!timer) return;
    if (Math.abs(e.clientX - x0) > SLOP || Math.abs(e.clientY - y0) > SLOP) stop();
  }, true);

  document.addEventListener('pointerup', stop, true);
  document.addEventListener('pointercancel', stop, true);

  /* el clic que sigue a la pulsación larga no debe elegir ni lanzar la carta */
  document.addEventListener('click', e => {
    if (!fired) return;
    fired = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  window.__zoomTouch = { hold: HOLD };
})();
