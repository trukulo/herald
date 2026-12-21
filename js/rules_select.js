/* ============================================================
   rules-select · selector web reutilizable con filtros
   ------------------------------------------------------------
   Ventana modal para elegir una o varias cartas/permanentes.
   Sirve a las capas de reglas (forage, saddle, teamwork, delve,
   station, conspire, changeling…).

     SELECT.open({
       title, sub, art,
       options: [{ id, label, sub, tip, tag, side, power, value,
                   img, dis, kw }],
       min: 1, max: 1,               // número de opciones
       minTotal: 0, totalKey: 'power', // suma mínima (poder, valor…)
       totalLabel: 'Poder', totalFn: sel => '3',
       validate: sel => true,        // validación propia
       filters: [{ key, label, test(o) }],
       search: true,                 // caja de búsqueda
       allowSkip: false, skipLabel: 'No hacerlo',
       noClose: false,
       ai: options => [0],           // elección automática / botón «Elegir por mí»
       onPick: (indices, opts) => {},
       onSkip: () => {}
     })

   `SELECT.filterOptions(options, state)` es puro (se prueba en Node).
   ============================================================ */
(() => {
  const VERSION = 'rules-select 1';
  if (typeof window === 'undefined') return;
  if (window.SELECT && window.SELECT.version) return;

  const low = s => String(s == null ? '' : s).toLowerCase();

  const TXT = {
    es: {
      all: 'Todas', creature: 'Criaturas', artifact: 'Artefactos', enchantment: 'Encantamientos',
      planeswalker: 'Planeswalkers', land: 'Tierras', other: 'Otras', mine: 'Mías', theirs: 'Suyas',
      search: 'Buscar…', pick: 'Elegir', skip: 'No hacerlo', close: 'Cerrar',
      auto: 'Elegir por mí', chosen: '{k} elegidas', chosenOf: '{k}/{n}', total: '{l}: {v}',
      needMin: 'Elige al menos {n}.', needMax: 'Elige como máximo {n}.', needTotal: 'Falta {l}: {v}.'
    },
    en: {
      all: 'All', creature: 'Creatures', artifact: 'Artifacts', enchantment: 'Enchantments',
      planeswalker: 'Planeswalkers', land: 'Lands', other: 'Other', mine: 'Mine', theirs: 'Theirs',
      search: 'Search…', pick: 'Choose', skip: 'Skip', close: 'Close',
      auto: 'Choose for me', chosen: '{k} chosen', chosenOf: '{k}/{n}', total: '{l}: {v}',
      needMin: 'Choose at least {n}.', needMax: 'Choose at most {n}.', needTotal: 'Missing {l}: {v}.'
    },
    fr: {
      all: 'Toutes', creature: 'Créatures', artifact: 'Artefacts', enchantment: 'Enchantements',
      planeswalker: 'Planeswalkers', land: 'Terrains', other: 'Autres', mine: 'Les miennes', theirs: 'Les siennes',
      search: 'Chercher…', pick: 'Choisir', skip: 'Ne pas faire', close: 'Fermer',
      auto: 'Choisir pour moi', chosen: '{k} choisies', chosenOf: '{k}/{n}', total: '{l} : {v}',
      needMin: 'Choisissez au moins {n}.', needMax: 'Choisissez au plus {n}.', needTotal: 'Manque {l} : {v}.'
    }
  };
  const lang = () => {
    try { return (typeof LANG === 'string' && TXT[LANG]) ? LANG : 'es'; } catch (e) { return 'es'; }
  };
  const T = (k, vars) => {
    let s = (TXT[lang()] && TXT[lang()][k]) || TXT.es[k] || k;
    if (vars) Object.keys(vars).forEach(x => { s = s.split('{' + x + '}').join(String(vars[x])); });
    return s;
  };
  try {
    if (typeof I18N === 'object' && I18N) {
      ['es', 'en', 'fr'].forEach(l => {
        if (!I18N[l]) return;
        Object.keys(TXT[l]).forEach(k => {
          const key = 'sel.' + k;
          if (!I18N[l][key]) I18N[l][key] = TXT[l][k];
        });
      });
    }
  } catch (e) {}

  function optTags(o) {
    const out = [];
    const raw = (o && (o.tags || o.tag)) || '';
    if (Array.isArray(raw)) raw.forEach(x => x && out.push(low(x)));
    else if (raw) String(raw).split(/[\s,|]+/).forEach(x => x && out.push(low(x)));
    if (o && o.creature) out.push('creature');
    if (o && o.land) out.push('land');
    if (o && o.side) out.push(low(o.side));
    return out.filter((x, i) => out.indexOf(x) === i);
  }

  /* Opciones visibles tras búsqueda, chips de tipo, lado y filtros propios.
     state = { q, chip, filters: {clave: true|false}, filter: 'clave' } */
  function filterOptions(options, state) {
    const st = state || {};
    const list = Array.isArray(options) ? options : [];
    const q = low(st.q || '').trim();
    const chip = st.chip || 'all';
    const active = st.filter || null;
    const defs = Array.isArray(st.filters) ? st.filters : [];
    const def = active ? defs.filter(f => f && f.key === active)[0] : null;
    const out = [];
    list.forEach((o, i) => {
      if (!o) return;
      if (q) {
        const hay = low([o.label, o.sub, o.tip, o.name, o.kw].join(' '));
        if (hay.indexOf(q) < 0) return;
      }
      if (chip && chip !== 'all') {
        const tags = optTags(o);
        if (tags.indexOf(chip) < 0) return;
      }
      if (def && typeof def.test === 'function' && !def.test(o)) return;
      out.push(i);
    });
    return out;
  }

  const TOTAL = {
    power: o => Number(o && (o.power != null ? o.power : o.p)) || 0,
    value: o => Number(o && (o.value != null ? o.value : o.cmc)) || 0,
    count: () => 1
  };
  function totalOf(selOptions, key) {
    const fn = typeof key === 'function' ? key : (TOTAL[key] || TOTAL.count);
    return selOptions.reduce((a, o) => a + (Number(fn(o)) || 0), 0);
  }

  function typeChips(options) {
    const keys = ['all'];
    const has = k => options.some(o => optTags(o).indexOf(k) >= 0);
    ['creature', 'artifact', 'enchantment', 'planeswalker', 'land'].forEach(k => { if (has(k)) keys.push(k); });
    const known = ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'mine', 'theirs'];
    if (options.some(o => optTags(o).some(t => known.indexOf(t) < 0 && t.length > 1))) keys.push('other');
    if (has('mine') && has('theirs')) keys.push('mine', 'theirs');
    return keys;
  }

  function defaultAi(options, req) {
    const r = req || {};
    const list = (options || []).map((o, i) => ({ o, i })).filter(x => x.o && !x.o.dis);
    const max = Math.max(1, Number(r.max != null ? r.max : 1));
    const min = Math.max(0, Number(r.min != null ? r.min : 1));
    const key = r.totalKey || 'power';
    const sorted = list.slice().sort((a, b) => (Number((b.o && b.o.value) || 0) - Number((a.o && a.o.value) || 0)) || a.i - b.i);
    const out = [];
    if (r.minTotal != null) {
      let tot = 0;
      for (const x of sorted) {
        if (out.length >= max) break;
        out.push(x.i); tot += Number((x.o && x.o[key]) || 0);
        if (out.length >= min && tot >= Number(r.minTotal)) break;
      }
      return out.length >= min && tot >= Number(r.minTotal) ? out : (sorted[0] ? [sorted[0].i] : []);
    }
    sorted.slice(0, Math.max(min, max > 1 ? min : 1)).forEach(x => out.push(x.i));
    return out;
  }

  function available() {
    try { return typeof document !== 'undefined' && !!document.body && typeof document.createElement === 'function'; }
    catch (e) { return false; }
  }

  function human(P) {
    try {
      return !!(typeof G !== 'undefined' && G && P === G.you && !G.auto
        && !(typeof MP !== 'undefined' && MP && MP.live && MP.role === 'guest'));
    } catch (e) { return false; }
  }

  function close() {
    const old = document.getElementById('rulesSelect');
    if (old) old.remove();
  }

  function open(req) {
    if (!available() || !req) return null;
    close();
    const options = Array.isArray(req.options) ? req.options.slice() : [];
    if (!options.length) return null;
    const min = Math.max(0, Number(req.min != null ? req.min : 1));
    const max = Math.max(min || 1, Number(req.max != null ? req.max : Math.max(1, min)));
    const box = document.createElement('div');
    box.id = 'rulesSelect';
    const custom = Array.isArray(req.filters) ? req.filters.filter(f => f && f.key) : [];
    const chips = typeChips(options);
    const hasTypes = chips.length > 1 || req.chips === true;
    const state = {
      q: '', chip: 'all', filter: null,
      filters: custom.filter(f => f.test && !options.some(o => optTags(o).indexOf(low(f.key)) >= 0))
    };
    const sel = [];
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const chipLabel = k => T(k);
    const customChips = custom.filter(f => state.filters.indexOf(f) >= 0);
    const art = req.art ? `<div class="rsel-art"><img src="${esc(req.art)}" alt=""></div>` : '';
    box.innerHTML = `<div class="rsel" role="dialog" aria-modal="true">
      <div class="rsel-hd">${esc(req.title || '')}</div>
      ${req.sub ? `<div class="rsel-sub">${esc(req.sub)}</div>` : ''}
      ${art}
      ${(req.search !== false && (options.length >= 6 || req.search)) ? `<input class="rsel-q" type="search" placeholder="${esc(T('search'))}" aria-label="${esc(T('search'))}">` : ''}
      ${hasTypes || customChips.length ? `<div class="rsel-chips">
        ${hasTypes ? chips.map(k => `<button type="button" data-chip="${esc(k)}"${k === 'all' ? ' class="on"' : ''}>${esc(chipLabel(k))}</button>`).join('') : ''}
        ${hasTypes && customChips.length ? '<span class="rsel-sep"></span>' : ''}
        ${customChips.map(f => `<button type="button" data-filter="${esc(f.key)}">${esc(f.label || f.key)}</button>`).join('')}
      </div>` : ''}
      <div class="rsel-opts"></div>
      <div class="rsel-ft">
        <span class="rsel-info"></span>
        <button type="button" class="rsel-ai">${esc(T('auto'))}</button>
        ${req.allowSkip ? `<button type="button" class="rsel-skip">${esc(req.skipLabel || T('skip'))}</button>` : ''}
        ${max > 1 ? `<button type="button" class="rsel-ok" disabled>${esc(req.okLabel || T('pick'))}</button>` : ''}
      </div>
      ${req.noClose ? '' : `<button type="button" class="rsel-x" aria-label="${esc(T('close'))}">×</button>`}
    </div>`;
    document.body.appendChild(box);

    const optsEl = box.querySelector('.rsel-opts');
    const infoEl = box.querySelector('.rsel-info');
    const okEl = box.querySelector('.rsel-ok');
    const visible = () => filterOptions(options, {
      q: state.q, chip: state.chip, filter: state.filter, filters: state.filters
    });

    const chosenOpts = () => sel.map(i => options[i]).filter(Boolean);
    const totalText = () => {
      const so = chosenOpts();
      if (typeof req.totalFn === 'function') return req.totalFn(so);
      if (req.totalLabel) return T('total', { l: req.totalLabel, v: totalOf(so, req.totalKey || 'power') });
      return '';
    };
    const valid = () => {
      const so = chosenOpts();
      if (sel.length < min) return false;
      if (sel.length > max) return false;
      if (req.minTotal != null && totalOf(so, req.totalKey || 'power') < Number(req.minTotal)) return false;
      if (typeof req.validate === 'function' && !req.validate(so)) return false;
      return true;
    };
    const paint = () => {
      const list = visible();
      optsEl.innerHTML = list.length
        ? list.map(i => {
            const o = options[i] || {};
            const at = sel.indexOf(i);
            return `<button type="button" class="rsel-opt${at >= 0 ? ' sel' : ''}" data-i="${i}"${o.dis ? ' disabled' : ''}${o.tip ? ` title="${esc(o.tip)}"` : ''}>
              ${o.img ? `<img class="rsel-th" src="${esc(o.img)}" alt="">` : ''}
              <span class="rsel-lab">${esc(o.label || o.name || '')}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>
              ${at >= 0 && max > 1 ? `<b class="rsel-ord">${at + 1}</b>` : ''}
            </button>`;
          }).join('')
        : `<div class="rsel-empty">—</div>`;
      optsEl.querySelectorAll('.rsel-opt').forEach(b => {
        b.onclick = () => {
          const i = +b.dataset.i;
          if (options[i] && options[i].dis) return;
          if (max <= 1) {
            sel.length = 0; sel.push(i);
            finish([i]);
            return;
          }
          const at = sel.indexOf(i);
          if (at >= 0) sel.splice(at, 1);
          else if (sel.length < max) sel.push(i);
          paint();
        };
      });
      let info = '';
      if (max > 1) info = sel.length ? T('chosenOf', { k: sel.length, n: max }) : '';
      else if (min > 1) info = T('chosenOf', { k: sel.length, n: min });
      const tt = totalText();
      if (tt) info += (info ? ' · ' : '') + tt;
      if (!valid()) {
        if (sel.length < min) info += (info ? ' · ' : '') + T('needMin', { n: min });
        else if (req.minTotal != null && totalOf(chosenOpts(), req.totalKey || 'power') < Number(req.minTotal)) {
          info += (info ? ' · ' : '') + T('needTotal', { l: req.totalLabel || req.totalKey || '', v: req.minTotal });
        }
      }
      if (infoEl) infoEl.textContent = info;
      if (okEl) okEl.disabled = !valid();
    };
    const finish = indices => {
      const copy = (indices || []).slice();
      const so = copy.map(i => options[i]).filter(Boolean);
      close();
      try { if (typeof req.onPick === 'function') req.onPick(copy, so); } catch (e) {}
    };
    const skip = () => {
      close();
      try { if (typeof req.onSkip === 'function') req.onSkip(); } catch (e) {}
    };
    box.querySelectorAll('[data-chip]').forEach(b => {
      b.onclick = () => {
        state.chip = b.dataset.chip;
        box.querySelectorAll('[data-chip]').forEach(x => x.classList.toggle('on', x === b));
        paint();
      };
    });
    box.querySelectorAll('[data-filter]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.filter;
        state.filter = state.filter === k ? null : k;
        box.querySelectorAll('[data-filter]').forEach(x => x.classList.toggle('on', x.dataset.filter === state.filter));
        paint();
      };
    });
    const qEl = box.querySelector('.rsel-q');
    if (qEl) qEl.oninput = () => { state.q = qEl.value || ''; paint(); };
    const ok = box.querySelector('.rsel-ok');
    if (ok) ok.onclick = () => { if (valid()) finish(sel); };
    const sk = box.querySelector('.rsel-skip');
    if (sk) sk.onclick = skip;
    const x = box.querySelector('.rsel-x');
    if (x) x.onclick = () => { if (typeof req.onSkip === 'function') skip(); else close(); };
    const ai = box.querySelector('.rsel-ai');
    if (ai) ai.onclick = () => {
      let pick = [];
      try {
        pick = typeof req.ai === 'function' ? (req.ai(options) || []) : defaultAi(options, req);
      } catch (e) { pick = defaultAi(options, req); }
      const clean = (pick || []).filter(i => options[i] && !options[i].dis).slice(0, max);
      if (!clean.length) return;
      finish(clean);
    };
    const onKey = ev => {
      if (ev.key === 'Escape' && !req.noClose) {
        try { document.removeEventListener('keydown', onKey); } catch (e) {}
        if (typeof req.onSkip === 'function') skip(); else close();
      }
    };
    try { document.addEventListener('keydown', onKey); } catch (e) {}
    paint();
    return box;
  }

  window.SELECT = {
    version: VERSION,
    open, close, available, human,
    filterOptions, defaultAi, totalOf, typeChips, optTags, TXT
  };
})();
