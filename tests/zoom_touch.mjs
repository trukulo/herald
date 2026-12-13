/* Herald · prueba de la pulsación larga para el zoom (js/zoom_touch.js).
   Monta un documento falso, carga el archivo real y lanza eventos de puntero.
   Run: node tests/zoom_touch.mjs */
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../js/zoom_touch.js', import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const HOLD = 420;                              // el mismo valor que en el archivo
const after = () => sleep(HOLD + 80);          // deja que venza el temporizador
const before = () => sleep(HOLD - 200);        // suelta el dedo antes de tiempo

let ok = 0, bad = 0;
const is = (name, cond, extra) => {
  if (cond) { ok++; console.log('  ok   ' + name); }
  else { bad++; console.log('  FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

function card(name) {
  const el = { tagName: 'DIV', dataset: { nm: name } };
  el.closest = sel => (sel === '[data-nm]' ? el : null);
  return el;
}

function mount() {
  const L = {};
  const doc = {
    addEventListener(t, fn) { (L[t] = L[t] || []).push(fn); },
    fire(t, ev) {
      ev.preventDefault = () => { ev.pd = (ev.pd || 0) + 1; };
      ev.stopPropagation = () => { ev.sp = (ev.sp || 0) + 1; };
      (L[t] || []).forEach(fn => fn(ev));
      return ev;
    }
  };
  const calls = { zoom: [], hide: 0 };
  const win = {
    document: doc,
    hideZoom: () => { calls.hide++; },
    showZoom: el => { calls.zoom.push(el.dataset.nm); }
  };
  const fn = new Function('window', 'document', 'navigator', 'hideZoom', 'showZoom', src);
  fn(win, doc, { vibrate: () => { } }, win.hideZoom, win.showZoom);
  return { doc, calls, win };
}

const press = (doc, el, opts = {}) => doc.fire('pointerdown', {
  pointerType: opts.type || 'touch', clientX: opts.x || 100, clientY: opts.y || 100,
  target: el || { tagName: 'DIV', closest: () => null }
});

console.log('zoom_touch');

/* 1 · pulsación larga sobre una carta: abre el zoom y traga el clic siguiente */
{
  const { doc, calls } = mount();
  const c = card('Lightning Bolt');
  press(doc, c);
  await after();
  is('pulsación larga abre el zoom', calls.zoom.length === 1 && calls.zoom[0] === 'Lightning Bolt', JSON.stringify(calls.zoom));
  const ev = doc.fire('click', { target: c });
  is('el clic siguiente no elige la carta', ev.pd === 1 && ev.sp === 1);
  const ev2 = doc.fire('click', { target: c });
  is('el segundo clic pasa', !ev2.pd && !ev2.sp);
}

/* 2 · toque corto: no abre nada */
{
  const { doc, calls } = mount();
  press(doc, card('Island'));
  await before();
  doc.fire('pointerup', {});
  await after();
  is('toque corto no abre el zoom', calls.zoom.length === 0, JSON.stringify(calls.zoom));
}

/* 3 · mover el dedo más de 12 px cancela */
{
  const { doc, calls } = mount();
  press(doc, card('Mountain'));
  doc.fire('pointermove', { clientX: 100, clientY: 140 });
  await after();
  is('arrastrar cancela la pulsación', calls.zoom.length === 0);
}

/* 4 · el ratón no se toca */
{
  const { doc, calls } = mount();
  press(doc, card('Forest'), { type: 'mouse' });
  await after();
  is('con ratón no hay pulsación larga', calls.zoom.length === 0);
}

/* 5 · toque fuera cierra la vista grande */
{
  const { doc, calls } = mount();
  press(doc);
  is('toque en el vacío cierra el zoom', calls.hide === 1, String(calls.hide));
}

console.log('\n' + ok + ' ok, ' + bad + ' fallos');
process.exit(bad ? 1 : 0);
