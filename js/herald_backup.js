/* Herald · copia de seguridad de todos tus datos (se guardan solo en este navegador).
     · Exportar: un único archivo .json con las colecciones (IndexedDB), mazos, ajustes e historial (localStorage)
     · Importar: restaura ese archivo; antes descarga una copia de lo que hay ahora, por si acaso
   Los cachés (traducciones, red) no se incluyen: se vuelven a generar solos. */
(function () {
  'use strict';
  var LS_KEEP = /^(cj2_|heraldo|brawl_|captain|cx_|tcg_|sfx_|herald)/i;
  var LS_SKIP = /(cache|loc2)/i;
  var DBS = ['herald_tcg_db', 'captain_tcg_db'];
  var STORE = 'kv';
  var LAST = 'herald_backup_last';
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  var TX = {
    es: { exp: 'Exportar datos', imp: 'Importar datos', last: 'Última copia: ', never: 'sin copia todavía', okExp: 'Copia guardada.', okImp: 'Datos restaurados. Se recarga la página…',
      bad: 'El archivo no es una copia de seguridad de Heraldo.', conf: 'Se van a restaurar {n} elementos y a REEMPLAZAR los datos actuales con el mismo nombre. Antes se descargará una copia de lo que tienes ahora. ¿Continuar?', err: 'No se pudo: ', tip: 'Guarda todas tus colecciones, mazos y ajustes en un archivo' },
    en: { exp: 'Export data', imp: 'Import data', last: 'Last backup: ', never: 'no backup yet', okExp: 'Backup saved.', okImp: 'Data restored. Reloading…',
      bad: 'That file is not a Herald backup.', conf: '{n} items will be restored and will REPLACE current data with the same name. A backup of what you have now is downloaded first. Continue?', err: 'Failed: ', tip: 'Saves all your collections, decks and settings to a file' },
    fr: { exp: 'Exporter les données', imp: 'Importer les données', last: 'Dernière copie : ', never: 'pas encore de copie', okExp: 'Copie enregistrée.', okImp: 'Données restaurées. Rechargement…',
      bad: 'Ce fichier n’est pas une sauvegarde Héraut.', conf: '{n} éléments seront restaurés et REMPLACERONT les données actuelles du même nom. Une copie de l’existant est téléchargée avant. Continuer ?', err: 'Échec : ', tip: 'Enregistre toutes vos collections, decks et réglages dans un fichier' }
  };
  function T() { return TX[LG]; }
  function say(m) { try { if (typeof toast === 'function') { toast(m); return; } } catch (e) {} try { console.log(m); } catch (e) {} }

  /* ---------- IndexedDB ---------- */
  function dbExists(name) {
    if (!indexedDB.databases) return Promise.resolve(true);        /* sin la API se prueba abriendo */
    return indexedDB.databases().then(function (l) { return (l || []).some(function (d) { return d.name === name; }); }, function () { return true; });
  }
  function openDb(name) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(name);
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function readKv(name) {
    return dbExists(name).then(function (ex) {
      if (!ex) return null;
      return openDb(name).then(function (db) {
        if (!db.objectStoreNames.contains(STORE)) { db.close(); return null; }
        return new Promise(function (res, rej) {
          var out = {}, tx = db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE), c = st.openCursor();
          c.onsuccess = function () {
            var cur = c.result;
            if (cur) { try { JSON.stringify(cur.value); out[String(cur.key)] = cur.value; } catch (e) {} cur.continue(); }
            else { db.close(); res(out); }
          };
          c.onerror = function () { db.close(); rej(c.error); };
        });
      });
    });
  }
  function writeKv(name, data) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(name, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(STORE)) { db.close(); return rej(new Error('sin almacén kv')); }
        var tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        Object.keys(data).forEach(function (k) { st.put(data[k], k); });
        tx.oncomplete = function () { db.close(); res(); };
        tx.onerror = function () { db.close(); rej(tx.error); };
      };
    });
  }

  /* ---------- exportar ---------- */
  function collect() {
    var ls = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (LS_KEEP.test(k) && !LS_SKIP.test(k) && k !== LAST) ls[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return Promise.all(DBS.map(function (n) { return readKv(n).catch(function () { return null; }); })).then(function (all) {
      var idb = {};
      DBS.forEach(function (n, i) { if (all[i] && Object.keys(all[i]).length) idb[n] = all[i]; });
      return { app: 'herald', version: 1, date: new Date().toISOString(), ls: ls, idb: idb };
    });
  }
  function count(o) {
    var n = Object.keys(o.ls || {}).length;
    Object.keys(o.idb || {}).forEach(function (d) { n += Object.keys(o.idb[d]).length; });
    return n;
  }
  function download(obj, nameHint) {
    var blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nameHint || ('heraldo-copia-' + new Date().toISOString().slice(0, 10) + '.json');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function exportData() {
    return collect().then(function (o) {
      download(o);
      try { localStorage.setItem(LAST, o.date); } catch (e) {}
      paintLast();
      say(T().okExp + ' (' + count(o) + ')');
      return o;
    });
  }

  /* ---------- importar ---------- */
  function valid(o) { return o && o.app === 'herald' && o.version === 1 && typeof o.ls === 'object' && typeof o.idb === 'object'; }
  function restore(o) {
    if (!valid(o)) return Promise.reject(new Error(T().bad));
    var jobs = [];
    Object.keys(o.ls || {}).forEach(function (k) {
      if (LS_KEEP.test(k) && !LS_SKIP.test(k)) { try { localStorage.setItem(k, o.ls[k]); } catch (e) {} }
    });
    Object.keys(o.idb || {}).forEach(function (d) { if (DBS.indexOf(d) >= 0) jobs.push(writeKv(d, o.idb[d])); });
    return Promise.all(jobs);
  }
  function importFile(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var o;
      try { o = JSON.parse(fr.result); } catch (e) { return say(T().bad); }
      if (!valid(o)) return say(T().bad);
      if (!window.confirm(T().conf.replace('{n}', count(o)))) return;
      collect().then(function (cur) { download(cur, 'heraldo-antes-de-importar-' + Date.now() + '.json'); return restore(o); })
        .then(function () { say(T().okImp); setTimeout(function () { location.reload(); }, 1200); })
        .catch(function (e) { say(T().err + ((e && e.message) || e)); });
    };
    fr.readAsText(file);
  }

  /* ---------- interfaz: pie de página ---------- */
  function paintLast() {
    var s = document.getElementById('hpBkLast');
    if (!s) return;
    var d = null;
    try { d = localStorage.getItem(LAST); } catch (e) {}
    s.textContent = T().last + (d ? new Date(d).toLocaleDateString() : T().never);
  }
  function inject() {
    if (document.getElementById('hpBk')) return;
    var foot = document.querySelector('footer');
    if (!foot) return;
    var box = document.createElement('span');
    box.id = 'hpBk'; box.className = 'hp-bk';
    box.innerHTML = '<button type="button" class="hp-bkbtn" id="hpBkExp" title="' + T().tip + '">⬇ ' + T().exp + '</button>' +
      '<button type="button" class="hp-bkbtn" id="hpBkImp">⬆ ' + T().imp + '</button>' +
      '<input type="file" id="hpBkFile" accept="application/json,.json" hidden>' +
      '<small id="hpBkLast"></small>';
    foot.appendChild(box);
    document.getElementById('hpBkExp').addEventListener('click', function () { exportData().catch(function (e) { say(T().err + ((e && e.message) || e)); }); });
    document.getElementById('hpBkImp').addEventListener('click', function () { document.getElementById('hpBkFile').click(); });
    document.getElementById('hpBkFile').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
    paintLast();
  }
  inject();
  window.__heraldBackup = { collect: collect, restore: restore, exportData: exportData, importFile: importFile, valid: valid };
})();
