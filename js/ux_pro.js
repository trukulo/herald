/* Heraldo · UX profesional. Solo presentación: no cambia textos ni estructura.
   · mantiene visible la pestaña activa en la barra de navegación (móvil y tabletas)
   · mide la cabecera para el desplazamiento de anclas
   · al cambiar de sección, vuelve arriba y mueve el foco al contenido (lectores de pantalla y teclado) */
(function () {
  'use strict';
  var nav = document.getElementById('nav');
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function centerActive() {
    if (!nav) return;
    var on = nav.querySelector('button.on');
    if (!on || nav.scrollWidth <= nav.clientWidth + 2) return;
    var left = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
    try { nav.scrollTo({ left: left, behavior: reduce ? 'auto' : 'smooth' }); } catch (e) { nav.scrollLeft = left; }
  }
  function measure() {
    var h = document.querySelector('header');
    if (h) root.style.setProperty('--ux-header-h', h.offsetHeight + 'px');
  }

  if (nav) {
    nav.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-go]');
      if (!b) return;
      setTimeout(function () {
        centerActive();
        if (!document.body.classList.contains('playing')) {
          try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (x) { window.scrollTo(0, 0); }
        }
      }, 30);
    });
    new MutationObserver(function (m) {
      for (var i = 0; i < m.length; i++) if (m[i].attributeName === 'class') { centerActive(); break; }
    }).observe(nav, { attributes: true, subtree: true, attributeFilter: ['class'] });
  }
  window.addEventListener('resize', function () { measure(); centerActive(); }, { passive: true });
  document.addEventListener('langchange', function () { setTimeout(measure, 50); });
  window.addEventListener('load', function () { measure(); centerActive(); });
  measure();
})();
