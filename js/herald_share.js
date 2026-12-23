/* Heraldo · enlace para compartir una colección
   El mazo viaja dentro del ancla de la URL (#deck=…): los nombres de los cinco
   sobres, comprimidos con deflate y en base64url. Sin servidor de por medio:
   al abrir el enlace, el navegador lo descomprime y lo carga en el editor.
   Si el navegador no tiene CompressionStream, el JSON va sin comprimir. */
(function () {
  'use strict';
  var ES = String(document.documentElement.lang || 'es').slice(0, 2) !== 'en';
  var FR = String(document.documentElement.lang || 'es').slice(0, 2) === 'fr';
  var COLORS = ['W', 'U', 'B', 'R', 'G'];

  function note(msg, bad) {
    try { if (window.__capColl && window.__capColl.note) window.__capColl.note(msg, bad); } catch (e) {}
  }

  /* ---------- base64url ---------- */
  function b64url(bytes) {
    var s = '', i;
    for (i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(txt) {
    var s = String(txt || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesOf(str) { return new TextEncoder().encode(str); }

  /* ---------- mazo → dato corto (solo nombres) ---------- */
  function pack(col) {
    var p = {};
    COLORS.forEach(function (c) {
      p[c] = ((col && col.packs && col.packs[c]) || []).map(function (x) {
        return String((x && x.name) || x || '').trim();
      }).filter(Boolean);
    });
    return { n: String((col && col.name) || ''), s: String((col && col.set) || '').toLowerCase(),
      l: String((col && col.lang) || 'es'), p: p };
  }

  function deflate(str) {
    if (typeof CompressionStream !== 'function' || typeof Response !== 'function') return Promise.resolve(null);
    try {
      var c = new CompressionStream('deflate-raw');
      return new Response(new Blob([str]).stream().pipeThrough(c)).arrayBuffer()
        .then(function (b) { return new Uint8Array(b); }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('no inflate'));
    var d = new DecompressionStream('deflate-raw');
    return new Response(new Blob([bytes]).stream().pipeThrough(d)).text();
  }

  function encode(col) {
    var raw = JSON.stringify(pack(col));
    return deflate(raw).then(function (z) {
      return z ? 'z' + b64url(z) : 'j' + b64url(bytesOf(raw));
    });
  }
  function decode(payload) {
    var p = String(payload || '');
    if (!p) return Promise.reject(new Error('vacío'));
    var body = p.slice(1), json;
    if (p.charAt(0) === 'z') json = inflate(unb64url(body));
    else if (p.charAt(0) === 'j') json = Promise.resolve(new TextDecoder().decode(unb64url(body)));
    else json = Promise.reject(new Error('formato'));
    return json.then(function (txt) {
      var o = JSON.parse(txt);
      if (!o || typeof o !== 'object' || !o.p) throw new Error('formato');
      /* claves cortas → colección del editor */
      return { name: o.n || '', set: o.s || '', lang: o.l || 'es', packs: o.p };
    });
  }

  function copyText(txt) {
    return new Promise(function (res, rej) {
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = txt; ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
          document.body.appendChild(ta); ta.select();
          var ok = document.execCommand('copy');
          document.body.removeChild(ta);
          if (ok) res(); else rej(new Error('copy'));
        } catch (e) { rej(e); }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(res, fallback);
      else fallback();
    });
  }

  /* ---------- enlace y carga ---------- */
  function linkFor(col) {
    return encode(col).then(function (payload) {
      return location.origin + location.pathname + location.search + '#deck=' + payload;
    });
  }
  /* si el navegador no deja escribir el portapapeles, el enlace sale en un cuadro */
  function showLink(url) {
    try { window.prompt(FR ? 'Copiez le lien du deck :' : (ES ? 'Copia el enlace del mazo:' : 'Copy the deck link:'), url); } catch (e) {}
  }
  function copyLink(col) {
    return linkFor(col).then(function (url) {
      return copyText(url).then(function () {
        note(FR ? 'Lien copié : ouvrez-le pour charger le deck.' : (ES ? 'Enlace copiado: ábrelo para cargar el mazo.' : 'Link copied: open it to load the deck.'));
        return url;
      }, function () {
        showLink(url);
        note(FR ? 'Le navigateur n’a pas copié : copiez le lien depuis la boîte.' : (ES ? 'El navegador no dejó copiar solo: copia el enlace del cuadro.' : 'The browser did not copy it: copy the link from the box.'));
        return url;
      });
    }).catch(function (e) {
      note((FR ? 'Impossible de créer le lien : ' : (ES ? 'No se pudo crear el enlace: ' : 'Could not make the link: ')) + ((e && e.message) || e), true);
    });
  }
  function apply(col) {
    return new Promise(function (res, rej) {
      var tries = 0;
      (function wait() {
        if (window.__capColl && window.__capColl.loadShared && window.__capColl.ready) return res(window.__capColl.ready().then(function () { return window.__capColl.loadShared(col); }));
        if (++tries > 120) return rej(new Error('editor no listo'));
        setTimeout(wait, 100);
      })();
    }).then(function () {
      try { if (typeof setTab === 'function') setTab('coll'); } catch (e) {}
      try { if (typeof go === 'function') go('sobres'); } catch (e) {}
    });
  }
  function loadHash(hash) {
    var m = /^#?(?:deck|d)=([^&]+)$/.exec(String(hash || ''));
    if (!m) return false;
    note(FR ? 'Chargement du deck depuis le lien…' : (ES ? 'Cargando el mazo del enlace…' : 'Loading the deck from the link…'));
    decode(m[1]).then(apply).then(function () {
      note(FR ? 'Deck chargé depuis le lien. Enregistrez-le pour le garder.' : (ES ? 'Mazo cargado desde el enlace. Guárdalo para conservarlo.' : 'Deck loaded from the link. Save it to keep it.'));
    }).catch(function () {
      note(FR ? 'Le lien du deck est cassé ou utilise un format que ce navigateur ne lit pas.' : (ES ? 'El enlace del mazo está roto o usa un formato que este navegador no lee.' : 'The deck link is broken or uses a format this browser cannot read.'), true);
    });
    return true;
  }

  /* el ancla de un mazo no navega: se carga y se quita */
  var prevGo = (typeof go === 'function') ? go : null;
  if (prevGo) window.go = function (id) {
    var s = String(id || '');
    if (/^(?:deck|d)=/.test(s) && loadHash('#' + s)) return;
    return prevGo.apply(this, arguments);
  };

  window.__heraldShare = { encode: encode, decode: decode, linkFor: linkFor, copy: copyLink, apply: apply };

  /* el ancla se guarda en el <head> y se quita antes de que enrute la página */
  if (window.__heraldHash) { var h = window.__heraldHash; window.__heraldHash = ''; loadHash(h); }
  addEventListener('hashchange', function () {
    if (/^#(?:deck|d)=/.test(location.hash)) loadHash(location.hash);
  });
  addEventListener('DOMContentLoaded', function () { if (location.hash) loadHash(location.hash); });
})();
