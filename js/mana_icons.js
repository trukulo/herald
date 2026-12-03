/* ===== mana-icons · coste de maná y color como iconos =====
   `manaPipsHtml('{2}{G}')`  → pips de colores del coste
   `colorPips(card)`         → puntos de color de la carta (WUBRG, o C)
   `cardManaHtml(card)`      → coste + color, para poner al lado del título

   Sustituye el texto «{2}{G}» de la búsqueda de cartas (Forja de mazos y
   buscador de los tableros) por símbolos de maná como los de Magic, dibujados
   con CSS (sin imágenes externas, así funcionan también sin red). */
(function () {
  'use strict';

  var WORDS = {
    es: {W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde', C: 'incoloro', colors: 'Colores'},
    en: {W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless', colors: 'Colors'},
    fr: {W: 'blanc', U: 'bleu', B: 'noir', R: 'rouge', G: 'vert', C: 'incolore', colors: 'Couleurs'}
  };
  function lang() {
    try { if (typeof LANG !== 'undefined' && LANG) return LANG; } catch (e) {}
    return 'es';
  }
  function word(k) {
    var w = WORDS[lang()] || WORDS.es;
    return w[k] || k;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c];
    });
  }

  /* un símbolo suelto: {W}, {3}, {X}, {W/U}… */
  function symbol(x) {
    var t = String(x == null ? '' : x).toUpperCase();
    if (/^[WUBRGC]$/.test(t)) return '<span class="mpip ' + t + '" title="' + esc(word(t)) + '">' + t + '</span>';
    if (/^\d+$/.test(t)) return '<span class="mpip N" title="{' + esc(t) + '}">' + esc(t) + '</span>';
    if (t === 'X') return '<span class="mpip X" title="{X}">X</span>';
    if (t === 'S') return '<span class="mpip C" title="{S}">S</span>';
    /* híbridos y phyrexianos: pastilla con el texto del símbolo */
    return '<span class="mpip hy" title="{' + esc(t) + '}">' + esc(t.replace(/\//g, '')) + '</span>';
  }

  window.manaPipsHtml = function (cost) {
    var s = String(cost || '');
    if (!s) return '';
    var out = '';
    s.replace(/\{([^}]+)\}/g, function (m, x) { out += symbol(x); return m; });
    return out ? '<span class="mc cost">' + out + '</span>' : '';
  };

  function colorsOf(card) {
    if (!card) return [];
    var c = (card.colors && card.colors.length) ? card.colors
          : ((card.ci && card.ci.length) ? card.ci : []);
    if (!c.length) {
      /* sin campo de colores: se deducen del coste */
      var m = String(card.mana || card.mana_cost || '').match(/\{[WUBRG]\}/g) || [];
      c = m.map(function (x) { return x.charAt(1); });
    }
    var out = [];
    c.forEach(function (k) {
      k = String(k).toUpperCase();
      if ('WUBRG'.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k);
    });
    return out;
  }

  window.colorPips = function (card) {
    var cols = colorsOf(card);
    if (!cols.length) cols = ['C'];
    return '<span class="mc ci" title="' + esc(word('colors')) + '">' +
      cols.map(function (k) { return '<i class="cpip ' + k + '"></i>'; }).join('') +
      '</span>';
  };

  window.cardManaHtml = function (card) {
    if (!card) return '';
    return window.manaPipsHtml(card.mana != null ? card.mana : card.mana_cost) + window.colorPips(card);
  };

  /* ---------- fondo de la fila con el color de la carta ----------
     Color SÓLIDO: grís si es incolora, amarillo si es blanca, azul/negro/rojo/
     verde para el resto, y un degradado sólido con una banda por color si tiene
     varios. Cada color trae su tinta (texto) para que se lea bien: oscura sobre
     el amarillo y el gris claro, clara sobre los colores hondos. */
  var SOLID = {
    W: '#f2c53d', U: '#2f6fbf', B: '#3b3350',
    R: '#c33f27', G: '#35824a', C: '#8d959e'
  };
  /* las bandas de un degradado se hunden un poco para que la tinta clara se lea
     sobre todas ellas (un amarillo puro y un azul no admiten la misma tinta) */
  function deepen(hex, k) {
    var n = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
      .map(function (v) { return Math.max(0, Math.round(v * k)); });
    return '#' + n.map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function rowTint(cols) {
    var bg = cols.map(function (k) { return SOLID[k] || SOLID.C; });
    /* un solo color: tinta oscura sobre el amarillo y el gris, clara en el resto */
    var dark = cols.some(function (k) { return k === 'W' || k === 'C'; });
    var ink = dark ? '#16170c' : '#f6fafd';
    if (bg.length > 1) {
      bg = bg.map(function (h) { return deepen(h, 0.62); });
      ink = '#f7fbff';
    }
    var img = bg.length === 1
      ? 'linear-gradient(180deg,' + bg[0] + ',' + bg[0] + ')'
      : 'linear-gradient(100deg,' + bg.map(function (h, i) {
          return h + ' ' + (i / bg.length * 100).toFixed(1) + '%';
        }).join(',') + ',' + bg[bg.length - 1] + ' 100%)';
    return 'background:' + img + ';--row-ink:' + ink + ';';
  }
  /* ` data-colors="WU" style="background:…;--row-ink:…"`, o '' si no hay carta */
  window.colorRowAttr = function (card) {
    if (!card) return '';
    var cols = colorsOf(card);
    if (!cols.length) cols = ['C'];
    return ' data-colors="' + cols.join('') + '" style="' + rowTint(cols) + '"';
  };
})();
