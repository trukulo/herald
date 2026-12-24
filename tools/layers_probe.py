# -*- coding: utf-8 -*-
"""Medida de las cartas sin accion central, contando las capas rules_*.js.

Toma la lista de `tools/text_parser_audit.mjs --noaction` (cartas cuyo texto no
hace nada en el applySpell central de index.html) y ejecuta en el navegador el
applySpell real, con las capas ya cargadas, sobre un estado falso.

Para cada carta mira si cambia algo del estado o si devuelve true.

Uso: python tools/layers_probe.py [--url http://127.0.0.1:8000/] [--cards 600]
"""
import json
import os
import re
import subprocess
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(ROOT, "effectcraft", "cache")
DEFAULT_URL = "http://127.0.0.1:8000/"

PROBE_JS = """
(payload) => {
  const card = payload.card, mode = payload.mode || 0;
  const seen = { n: 0 };
  const mk = nm => ({ name: nm, life: 20, hand: ['Hand A', 'Hand B', 'Hand C'],
    lib: ['Lib 1', 'Forest', 'Lib 3', 'Island', 'Lib 5', 'Lib 6', 'Lib 7', 'Lib 8'],
    gy: ['Gy Creature', 'Gy Rock', 'Gy Instant', 'Gy Sorcery', 'Gy Land'],
    exile: [], bf: [], deck: [] });
  const perm = (nm, ty) => ({ id: Math.random(), name: nm, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0,
    pow: /Creature/.test(ty) ? 2 : 0, tou: /Creature/.test(ty) ? 2 : 0,
    card: { name: nm, type: ty, creature: /Creature/.test(ty), land: /Land/.test(ty), kw: [], oracle: '', colors: [], ci: [], cmc: 2, mana: '' } });

  let G0 = null;
  try { G0 = (typeof G !== 'undefined') ? G : window.G; } catch (e) {}
  if (!G0 || typeof G0 !== 'object') { G0 = {}; try { window.G = G0; } catch (e) {} }
  G0.you = mk('Tú'); G0.ai = mk('IA'); G0.turn = 'you'; G0.over = false; G0.turnNo = 1;
  G0.stack = []; G0.priority = 'you'; G0.phase = 'main1';
  const you = G0.you, ai = G0.ai;
  you.mana = { W: 3, U: 3, B: 3, R: 3, G: 3, C: 3 };
  ai.mana = { W: 3, U: 3, B: 3, R: 3, G: 3, C: 3 };

  /* un tablero con todas las piezas que miran las cartas: criaturas de varios
     tamaños, atacantes y bloqueadores, tierras giradas o no, tokens, aura,
     artefacto, encantamiento y planeswalker con lealtad */
  const defs = {
    'Mi Bear': 'Creature — Bear', 'Mi Rock': 'Artifact', 'Mi Seal': 'Enchantment',
    'Mi Big': 'Creature — Giant', 'Mi Land': 'Land', 'Mi Token': 'Creature — Cat',
    'Mi Walker': 'Planeswalker — Test', 'Mi Aura': 'Enchantment — Aura',
  };
  const mine = {};
  Object.keys(defs).forEach(k => { mine[k] = perm(k, defs[k]); });
  mine['Mi Big'].pow = 4; mine['Mi Big'].tou = 4;
  mine['Mi Aura'].attached = 'Mi Bear';
  mine['Mi Token'].token = true;
  mine['Mi Walker'].loyalty = 4; mine['Mi Walker'].t = 'pw';
  mine['Mi Land'].card.land = true; mine['Mi Land'].card.type = 'Basic Land — Forest';
  you.bf = Object.keys(mine).map(k => mine[k]);

  const tapped = perm('Su Tapped', 'Creature — Soldier'); tapped.tapped = true;
  const flyer = perm('Su Flyer', 'Creature — Spirit'); flyer.kw = ['flying'];
  const attacker = perm('Su Attacker', 'Creature — Goblin'); attacker.attacking = true; attacker.summoned = false;
  const blocker = perm('Su Blocker', 'Creature — Wall'); blocker.blocking = 'Mi Bear'; blocker.summoned = false;
  const big = perm('Su Big', 'Creature — Wurm'); big.pow = 5; big.tou = 5;
  const theirLand = perm('Su Forest', 'Basic Land — Forest'); theirLand.card.land = true;
  const theirCave = perm('Su Cave', 'Land — Cave'); theirCave.card.land = true;
  const theirLand2 = perm('Su Island', 'Basic Land — Island'); theirLand2.card.land = true; theirLand2.tapped = true;
  ai.bf = [perm('Su Bear', 'Creature — Bear'), perm('Su Wall', 'Creature — Wall'), perm('Su Rock', 'Artifact'),
    perm('Su Land', 'Land'), perm('Su Seal', 'Enchantment'), perm('Su Walker', 'Planeswalker'), tapped, flyer,
    attacker, blocker, big, theirLand, theirLand2, theirCave];

  /* segundo y tercer perfil: tablero casi vacio, y tablero con un hechizo en
     la pila. Una carta vale si funciona en cualquiera de los tres. */
  if (mode === 1) {
    you.bf = []; ai.bf = [];
  } else if (mode === 2) {
    you.bf = [perm('Mi Bear', 'Creature — Bear'), perm('Mi Land', 'Basic Land — Forest')];
    ai.bf = [perm('Su Bear', 'Creature — Bear'), perm('Su Forest', 'Basic Land — Forest')];
    G0.stack = [{ name: 'Stack Spell', card: { name: 'Stack Spell', type: 'Instant', creature: false, land: false,
      kw: [], oracle: 'Draw a card.', colors: [], ci: [], cmc: 2, mana: '{1}{U}' }, caster: 'ai' }];
  }

  const stub = (name, fn) => { try { window[name] = fn; } catch (e) { return null; } };
  stub('logLine', () => { seen.n++; });
  stub('toast', () => {});
  stub('renderBoard', () => {});
  stub('renderPhase', () => {});
  stub('applyTrigger', () => {});
  /* terminar el turno y terminar la partida dejan rastro: asi una carta como
     Time Stop cuenta como resuelta en vez de salir rota */
  stub('checkLife', (Q) => { if (Q && Q.life <= 0) { G0.over = true; } });
  stub('checkDeaths', () => {
    [G0.you, G0.ai].forEach(Q => {
      Q.bf = (Q.bf || []).filter(p => !(p && p.tou > 0 && (p.dmg || 0) >= p.tou && !p.indestructible));
    });
  });
  stub('endGame', () => { G0.over = true; });
  stub('endTurn', () => {
    G0.turn = G0.turn === 'you' ? 'ai' : 'you';
    G0.turnNo = (G0.turnNo || 1) + 1;
  });

  /* foto: vida, zonas y cada permanente con sus propiedades y palabras clave */
  const permSig = p => Object.keys(p).sort().map(k => {
    if (k === 'id' || k === 'card' || k.charAt(0) === '_') return '';
    let v = p[k];
    if (v == null || typeof v === 'function') return k + ':';
    if (typeof v === 'object') return k + ':' + (Array.isArray(v) ? JSON.stringify(v) : 'obj');
    return k + ':' + String(v);
  }).filter(Boolean).join('|');
  const sideSig = Q => JSON.stringify([Q.life, Q.hand, Q.lib, Q.gy, Q.exile, Q.mana, (Q.bf || []).map(permSig)]);
  const snap = () => sideSig(G0.you) + '#' + sideSig(G0.ai) +
    '#' + JSON.stringify([G0.over, G0.turn, G0.turnNo, (G0.stack || []).map(x => (x && (x.name || x.card && x.card.name)) || String(x))]);
  const before = snap();
  let ret = null, err = null;
  try {
    const obj = { name: card.name, type: card.type, mana: card.mana, oracle: card.oracle,
      cmc: card.cmc, creature: false, land: false, kw: [], colors: [], ci: [] };
    if (/\\{X\\}/i.test(String(card.mana || ''))) { obj.x = 3; obj.oracle = String(card.oracle || '').replace(/\\bX\\b/g, '3'); }
    ret = window.applySpell(you, obj, card.name);
  } catch (e) { err = String((e && e.message) || e); }
  const after = snap();
  return { ret: !!ret, changed: before !== after, logs: seen.n, err: err, before: before, after: after };
}
"""


def cards_of_audit(limit):
    out = subprocess.run(["node", "tools/text_parser_audit.mjs", "--noaction",
                          "--cards", str(limit)], cwd=ROOT, capture_output=True, text=True,
                         encoding="utf-8", errors="replace").stdout
    rows = []
    for line in out.splitlines():
        m = re.match(r"^\s*\[([A-Z0-9]+)\]\s*(.+?)\s*::\s*(.+)$", line)
        if m:
            rows.append((m.group(1), m.group(2).strip()))
    return rows


def card_data(set_code, name):
    path = os.path.join(CACHE, set_code.lower() + ".json")
    try:
        cards = json.load(open(path, encoding="utf-8"))
    except Exception:
        return None
    for c in cards:
        if c.get("name") != name:
            continue
        faces = c.get("card_faces") or []
        face = next((f for f in faces if re.search(r"\b(Instant|Sorcery)\b", f.get("type_line") or "")), None) if faces else None
        return {
            "name": c.get("name"),
            "type": (face or {}).get("type_line") or c.get("type_line") or "",
            "mana": (face or {}).get("mana_cost") or c.get("mana_cost") or "",
            "oracle": (face or {}).get("oracle_text") or c.get("oracle_text") or "",
            "cmc": c.get("cmc") or 0,
        }
    return None


def main():
    url = DEFAULT_URL
    limit = 600
    args = sys.argv[1:]
    if "--url" in args:
        url = args[args.index("--url") + 1]
    if "--cards" in args:
        limit = int(args[args.index("--cards") + 1])
    try:
        urllib.request.urlopen(url, timeout=5).read()
    except Exception as e:  # noqa: BLE001
        print("servidor no disponible en", url, e)
        return 1

    rows = cards_of_audit(limit)
    print("cartas sin accion central:", len(rows))

    from playwright.sync_api import sync_playwright
    broken, covered, errors = [], [], []
    DETAIL = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.on("dialog", lambda d: d.dismiss())
        page.goto(url, wait_until="load", timeout=60000)
        page.wait_for_timeout(2500)
        has = page.evaluate("() => typeof window.applySpell")
        print("applySpell en la pagina:", has)
        if has != "function":
            browser.close()
            print("la pagina no expone applySpell")
            return 1
        for i, (code, name) in enumerate(rows):
            data = card_data(code, name)
            if not data:
                errors.append((code, name, "sin datos en cache"))
                continue
            runs = []
            for mode in (0, 1, 2):
                try:
                    runs.append(page.evaluate(PROBE_JS, {"card": data, "mode": mode}))
                except Exception as e:  # noqa: BLE001
                    errors.append((code, name, str(e)[:80]))
                    break
            if not runs:
                continue
            r = runs[0]
            err = next((x.get("err") for x in runs if x.get("err")), None)
            changed = any(x.get("changed") for x in runs)
            logs = max(x.get("logs") or 0 for x in runs)
            if err:
                errors.append((code, name, err[:80]))
            elif changed:
                covered.append((code, name))
            else:
                broken.append((code, name, r.get("ret"), logs))
            DETAIL.append({"set": code, "name": name, "ret": r.get("ret"),
                           "changed": changed, "logs": logs, "err": err,
                           "modes": [bool(x.get("changed")) for x in runs],
                           "before": r.get("before"), "after": r.get("after")})
            if (i + 1) % 100 == 0:
                print("  ...", i + 1)

        # las capas cargadas en la pagina
        layers = page.evaluate("() => Array.from(document.querySelectorAll('script[src*=\"rules_\"]')).length")
        print("capas rules_*.js cargadas:", layers)
        # controles: lo que no es una carta no puede cambiar nada, y un hechizo
        # conocido tiene que cambiar algo
        controls = [
            ("Control", "Texto inventado", "Haz una voltereta lateral y canta una cancion.", True),
            ("Control", "Otro texto inventado", "Mueve la mesa tres metros a la izquierda.", True),
            ("Control", "Lightning Bolt", "Lightning Bolt deals 3 damage to any target.", False),
        ]
        for code, name, text, must_be_empty in controls:
            r = page.evaluate(PROBE_JS, {"card": {"name": name, "type": "Sorcery", "mana": "{1}", "oracle": text, "cmc": 1}, "mode": 0})
            print("control", name, "->", "cambia" if r.get("changed") else "no cambia", "ret", r.get("ret"), "err", r.get("err"))
            if r.get("changed"):
                b = r.get("before") or ""
                a = r.get("after") or ""
                i = next((k for k in range(min(len(a), len(b))) if a[k] != b[k]), 0)
                print("   antes:", b[max(0, i - 40):i + 60])
                print("   luego:", a[max(0, i - 40):i + 60])
            if must_be_empty and r.get("changed"):
                print("AVISO: la medida da por resuelta una carta que no existe; no vale")
        browser.close()

    total = len(covered) + len(broken) + len(errors)
    print()
    print("RESUMEN de las cartas sin accion central")
    print("  medidas:            ", total)
    print("  resueltas por capas:", len(covered))
    print("  rotas de verdad:    ", len(broken))
    print("  con error al probar:", len(errors))
    out_path = os.path.join(os.environ.get("TEMP") or "/tmp", "herald_layers_probe.json")
    json.dump({"covered": covered, "broken": broken, "errors": errors},
              open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("  detalle en", out_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
