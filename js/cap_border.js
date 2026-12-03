/* cap-border · 3 dic 2026
   Bandera __CAPTAIN_ONLY: deja el borde cerrado cuando el tablero se entrega como
   ecosistema suelto (el paquete de Captain/Heraldo). Cierra logo, «← Portal»,
   selector de formato (cabecera y preparación), «Editar en la Forja» y «Fuentes».

   Se enciende de dos formas:
     · ?only=captain          · para probarlo sin exportar nada
     · window.__CAPTAIN_ONLY  · lo pone el paquete al construirse

   Con la bandera apagada este archivo no toca el DOM: los seis formatos quedan
   exactamente como estaban. Y solo actúa en el formato captain: `?only=captain`
   con otro formato no hace nada (el borde no significa nada ahí).

   No es una guarda de navegación: no intercepta clics ni peticiones. Lo que hace
   es que no exista la salida (display:none) y que el logo no tenga href. */
(function () {
  'use strict';
  if (window.__capBorder) return;                 /* ya cargada */

  var qs = new URLSearchParams(location.search);
  /* El paquete de un solo formato pone `__CAPTAIN_ONLY` al construirse: su formato ya
     está fijado y la URL va limpia, sin `?format=`. La consulta solo sirve para probarlo
     en el tablero del proyecto. */
  var packaged = window.__CAPTAIN_ONLY === true;
  if (!packaged && qs.get('only') !== 'captain') return;

  var fmt = packaged ? 'captain' : (qs.get('format') || '').toLowerCase();
  if (!fmt) {
    /* `?only=captain` a secas: el borde solo tiene sentido en Captain, así que se añade
       el formato una vez y se vuelve a entrar (sin bucle: ya lo lleva) */
    try {
      var u = new URL(location.href);
      u.searchParams.set('format', 'captain');
      location.replace(u.toString());
    } catch (e) {}
    return;
  }
  if (fmt !== 'captain') return;

  window.__CAPTAIN_ONLY = true;

  /* Lo que se cierra. Va por CSS y no borrando nodos porque dos de ellos
     (`#fmtPick` y `#jFormatRow`) los crea el propio tablero después de esta
     capa; una regla los alcanza igual, un remove() no. */
  var CLOSED = [
    '.navportal',   /* «← Portal»: sale al lanzador de los seis formatos */
    '.fmtpick',     /* selector de formato de la cabecera (#fmtPick) */
    '.fmtpage',     /* «↗ Página del formato»: recarga fuera de la mesa */
    '#jFormatRow',  /* selector de modo de la preparación (edh / brawl4) */
    '#edForge',     /* «Editar en la Forja»: otra app en otra pestaña */
    '.anasrcT',     /* rótulo «Fuentes» del análisis */
    '.analinks'     /* y sus enlaces a artículos de terceros */
  ];

  var st = document.createElement('style');
  st.id = 'cap-border-css';
  st.textContent = CLOSED.join(',') + '{display:none!important}';
  (document.head || document.documentElement).appendChild(st);

  /* el logo no se puede desactivar con CSS: se le quita el destino */
  function unlinkLogo() {
    var a = document.querySelector('header a.logo');
    if (!a) return;
    a.removeAttribute('href');
    a.removeAttribute('target');
    a.removeAttribute('title');
    a.style.cursor = 'default';
    if (!a.getAttribute('aria-label')) a.setAttribute('aria-label', 'Magic TruTools');
  }
  unlinkLogo();
  document.addEventListener('DOMContentLoaded', unlinkLogo);

  /* informe para las pruebas: qué encontró cada selector y el href del logo */
  window.__capBorder = function () {
    var out = { on: true, formato: fmt, reglas: CLOSED.slice() };
    CLOSED.forEach(function (s) { out[s] = document.querySelectorAll(s).length; });
    var a = document.querySelector('header a.logo');
    out['logo:href'] = a ? (a.getAttribute('href') || '') : 'sin logo';
    return out;
  };

  try { console.info('[cap-border] borde cerrado (' + CLOSED.length + ' reglas)'); } catch (e) {}
})();
