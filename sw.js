/* Heraldo · service worker: instalable y con uso sin conexión.
   · La aplicación (HTML, CSS, JS, datos) se guarda al instalar y se sirve primero de la red (para recibir
     actualizaciones) y, si no hay conexión, de lo guardado.
   · Las imágenes de cartas se guardan al verlas y se sirven de lo guardado (las ya vistas funcionan sin conexión).
   · Las respuestas de la API de Scryfall se guardan como respaldo si falla la red.
   Sin conexión no se pueden cargar sets ni cartas que no se hayan visto antes. */
const VERSION = '2026-12-28-engine';
const SHELL = 'herald-shell-' + VERSION;
const IMG = 'herald-img-v1', API = 'herald-api-v1', EXT = 'herald-ext-v1';
const KEEP = [SHELL, IMG, API, EXT];
const LIMITS = {}; LIMITS[IMG] = 800; LIMITS[API] = 250; LIMITS[EXT] = 60;
const PRECACHE = ["./", "css/herald_ui_v25.css", "js/herald_ui_v25.js", "css/table_fx.css", "js/table_fx.js", "js/rules_enter.js", "css/board_big_v24.css", "js/board_big_v24.js", "index.html", "js/game_engine.js", "js/herald_domain.js", "js/turn_unstick.js", "css/zoom_abilities.css", "js/zoom_abilities.js", "css/herald_play_hub.css", "js/herald_play_hub.js", "css/herald_guides.css", "js/herald_guides.js", "js/board_perf_v23.js", "css/board_gamejuice_v20.css", "js/board_gamejuice_v20.js", "css/board_cinematic_v21.css", "js/board_cinematic_v21.js", "manifest.json", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "css/arena_mat.css", "css/arena_v15_final.css", "css/arena_v16_feedback.css", "css/arena_v17_tablero.css", "css/basics_art.css", "css/block_arena.css", "css/board.css", "css/board2.css", "css/board3.css", "css/board_motion.css", "css/brawl_narrow.css", "css/brawl_no_brackets.css", "css/cap_doc.css", "css/cap_gen.css", "css/cap_pro.css", "css/cap_setup.css", "css/captain_board.css", "css/cm_ux_v2_style_brawl.css", "css/commander_upgrade_style_brawl.css", "css/deck_gen.css", "css/deck_preview.css", "css/deck_compare.css", "css/deck_search.css", "css/fdn_label.css", "css/gamepad_support.css", "css/herald_achievements.css", "css/herald_board_ui.css", "css/herald_daily.css", "css/herald_cards.css", "css/herald_gallery.css", "css/herald_history.css", "css/herald_meta.css", "css/herald_horde.css", "css/herald_mentor.css", "css/herald_polish.css", "css/herald_skin.css", "css/herald_war.css", "css/home_fit.css", "css/lib_gy.css", "css/mana_icons.css", "css/mull_arena.css", "css/playmat_v12.css", "css/playmat_v13_arena_brawl.css", "css/playmat_v14_fit.css", "css/rules_core.css", "css/rules_select.css", "css/rules_counters.css", "css/rules_more.css", "css/rules_poison.css", "css/saga_pw.css", "css/undo_layer.css", "css/v3_mat_brawl.css", "css/zoom_any.css", "js/ai_upgrade.js", "js/auto_phase.js", "js/battle_test.js", "js/block_arena.js", "js/board_motion.js", "js/bracket_rules.js", "js/cap_border.js", "js/cap_coll.js", "js/cap_doc.js", "js/cap_gen.js", "js/pack_ai.js", "js/cap_pro.js", "js/herald_achievements.js", "js/herald_cache.js", "js/cap_setup.js", "js/deck_preview.js", "js/deck_compare.js", "js/deck_search.js", "js/forge_compat.js", "js/format_config.js", "js/gamepad_support.js", "js/herald_a11y.js", "js/herald_backup.js", "js/herald_campaign.js", "js/herald_horde.js", "js/herald_horde_cubes.js", "js/herald_daily.js", "js/herald_editor.js", "js/herald_share.js", "js/herald_check.js", "js/herald_cards.js", "js/herald_history.js", "js/herald_gallery.js", "css/ux_pro.css", "js/ux_pro.js", "js/herald_mass.js", "js/rules_mono.js", "js/rules_evergreen.js", "js/rules_select.js", "js/rules_wow.js", "js/rules_rest1.js", "js/rules_rest2.js", "js/rules_continuous.js", "css/pt_tags.css", "js/pt_tags.js", "js/herald_meta.js", "js/herald_game.js", "js/herald_mentor.js", "js/herald_polish.js", "js/herald_print.js", "js/herald_rival.js", "js/herald_war.js", "js/herald_pwa.js", "js/herald_rules_fix.js", "js/herald_tutorial.js", "js/lib_gy.js", "js/mana_icons.js", "js/mesa_orden.js", "js/mull_arena.js", "js/net_cache.js", "js/play_bridge.js", "js/print_sheet.js", "js/rules_core.js", "js/rules_neo_dtk.js", "js/rules_neo_stx.js", "js/rules_drawtrig.js", "js/rules_cond.js", "js/rules_static.js", "js/rules_turnhook.js", "js/rules_more.js", "js/rules_sets.js", "js/rules_sets2.js", "js/rules_sets3.js", "js/rules_sets4.js", "css/rules_sets4.css", "js/rules_sets5.js", "css/rules_sets5.css", "js/rules_sets6.js", "css/rules_sets6.css", "js/rules_sets7.js", "css/rules_sets7.css", "js/rules_sets8.js", "js/rules_sets9.js", "js/rules_replace.js", "js/rules_blight.js", "js/rules_dropkick.js", "js/rules_bombardment.js", "js/rules_ninjutsu.js", "js/rules_poison.js", "js/rules_cost.js", "js/rules_activate.js", "js/rules_proto.js", "js/rules_devotion.js", "js/rules_keywords2.js", "js/rules_more2.js", "js/rules_extra.js", "js/rules_delirium.js", "js/rules_random.js", "js/rules_counters.js", "js/rules_banish.js", "css/rules_sets9.css", "css/rules_sets8.css", "js/rules_ai_instant.js", "js/rules_targets.js", "js/saga_pw.js", "js/sfx.js", "js/undo_layer.js", "js/zoom_any.js", "js/zoom_touch.js", "data/herald_doc.js", "js/herald_manual.js", "guides/Herald-Manual-Reglas-ES.pdf", "data/herald_prices.js", "data/herald_sets.js", "data/herald_study.js", "data/herald_types.js"];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { return null; }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return /^herald-/.test(k) && KEEP.indexOf(k) < 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function trim(name) {
  if (!LIMITS[name]) return Promise.resolve();      /* la caché de la aplicación no se recorta */
  return caches.open(name).then(function (c) {
    return c.keys().then(function (ks) {
      var over = ks.length - LIMITS[name];
      return over > 0 ? Promise.all(ks.slice(0, over).map(function (k) { return c.delete(k); })) : null;
    });
  });
}
function withTimeout(p, ms) {
  return new Promise(function (res, rej) {
    var t = setTimeout(function () { rej(new Error('timeout')); }, ms);
    p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
  });
}
/* la clave de la caché de la aplicación no lleva «?v=…»: así cada archivo se guarda una sola vez */
function shellKey(req) { var u = new URL(req.url); return new Request(u.origin + u.pathname); }
function networkFirst(req, cacheName, fallbackUrl, plainKey) {
  return withTimeout(fetch(req), 5000).then(function (r) {
    if (r && r.ok) { var copy = r.clone(); caches.open(cacheName).then(function (c) { return c.put(plainKey ? shellKey(req) : req, copy); }).then(function () { return trim(cacheName); }); }
    return r;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (m) {
      return m || (fallbackUrl ? caches.match(fallbackUrl, { ignoreSearch: true }) : null) || Response.error();
    });
  });
}
/* los recursos de otros dominios (imágenes, tipografías) se piden con CORS para no guardar respuestas opacas
   (que en Chrome ocupan mucho cupo); si el servidor no lo permite se sirve la petición original sin guardar */
function cacheFirstCors(req, cacheName) {
  return caches.open(cacheName).then(function (c) {
    return c.match(req.url).then(function (hit) {
      if (hit) return hit;
      return fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' })).then(function (r) {
        if (r && r.ok) { c.put(req.url, r.clone()).then(function () { return trim(cacheName); }); }
        return r;
      }).catch(function () { return fetch(req); });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (url.origin === self.location.origin) {
    e.respondWith(networkFirst(req, SHELL, req.mode === 'navigate' ? './index.html' : null, true));
    return;
  }
  var h = url.hostname;
  if (h === 'cards.scryfall.io' || h === 'svgs.scryfall.io') { e.respondWith(cacheFirstCors(req, IMG)); return; }
  if (h === 'api.scryfall.com') { e.respondWith(networkFirst(req, API, null)); return; }
  if (h === 'fonts.googleapis.com' || h === 'fonts.gstatic.com') { e.respondWith(cacheFirstCors(req, EXT)); return; }
});
