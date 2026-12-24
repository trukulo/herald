# -*- coding: utf-8 -*-
"""Genera un Markdown detallado de un torneo (worlds.json)."""
import json, os, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORLDS = os.path.join(ROOT, "data", "war", "worlds.json")
COLL = os.path.join(ROOT, "data", "war", "collections.json")
OUT = os.path.join(ROOT, "TORNEO-SEED335.md")

data = json.load(open(WORLDS, encoding="utf-8"))
coll = json.load(open(COLL, encoding="utf-8"))
worlds = {w["code"]: w for w in coll["sets"]}
sets_by_code = {w["code"]: w for w in coll["sets"]}

# player name -> set code
player_to_code = {w["player"]: w["code"] for w in coll["sets"]}

# card name -> info (first occurrence), and per-set map
card_info_global = {}
card_info_by_set = {}
for w in coll["sets"]:
    code = w["code"]
    card_info_by_set[code] = {}
    for col in "WUBRG":
        pack = w["packs"][col]
        for c in pack["creatures"] + pack["spells"]:
            info = {"set": code, "color": col, "name": c["name"], "cmc": c["cmc"],
                    "type": c["type"], "role": c.get("role", ""), "pt": c.get("pt", ""),
                    "score": c.get("score", 0)}
            card_info_global.setdefault(c["name"], info)
            card_info_by_set[code].setdefault(c["name"], info)

def card_role(code, name):
    ci = card_info_by_set.get(code, {}).get(name) or card_info_global.get(name)
    return (ci or {}).get("role", "")

def card_color(code, name):
    ci = card_info_by_set.get(code, {}).get(name) or card_info_global.get(name)
    return (ci or {}).get("color", "")

def card_cmc(code, name):
    ci = card_info_by_set.get(code, {}).get(name) or card_info_global.get(name)
    return (ci or {}).get("cmc", "")

L = []
def w(s=""):
    L.append(s)

w("# Torneo War of the Worlds — detalle completo")
w()
w("- **Semilla:** %s" % data["seed"])
w("- **Formato:** %s" % data["format"])
w("- **Comentaristas:** %s (play) y %s (colour)" % (data["cast"]["play"], data["cast"]["colour"]))
w("- **Campeón:** %s (%s)" % (data["champion"], player_to_code.get(data["champion"], "")))
w("- **Matches jugados:** %d" % len(data["matches"]))
w("- **Games jugados:** %d" % sum(len(m["games"]) for m in data["matches"]))
w()
w("## Sets participantes (%d)" % len(data["worlds"]))
w()
w("| Código | Set | Jugador | Power | Grupo |")
w("|---|---|---|---|---|")
grp_of = {s["code"]: s["group"] for s in data["standings"]}
for wld in data["worlds"]:
    w("| %s | %s | %s | %s | %d |" % (wld["code"], wld["set"], wld["player"], wld["power"], grp_of.get(wld["code"], 0)))
w()

# Groups
w("## Grupos")
w()
for g in data["groups"]:
    w("### Grupo %d" % g["group"])
    w()
    w("| Pos | Código | Jugador | Puntos |")
    w("|---|---|---|---|")
    for i, c in enumerate(g["codes"], 1):
        w("| %d | %s | %s | %.0f |" % (i, c, sets_by_code[c]["player"], g["points"][c]))
    w()

# Standings
w("## Clasificación final (standings)")
w()
w("| Pos | Código | Jugador | Set | Puntos | Power | Grupo |")
w("|---|---|---|---|---|---|---|")
for i, s in enumerate(data["standings"], 1):
    w("| %d | %s | %s | %s | %.0f | %s | %d |" % (i, s["code"], s["player"], s["set"], s["points"], s["power"], s["group"]))
w()

# Playoffs
w("## Playoffs")
w()
po = data["playoffs"]
w("- **R16 match ids:** %s" % ", ".join(str(x) for x in po["r16"]))
w("- **QF match ids:** %s" % ", ".join(str(x) for x in po["qf"]))
w("- **SF match ids:** %s" % ", ".join(str(x) for x in po["semis"]))
w("- **Final match id:** %s" % ", ".join(str(x) for x in po["final"]))
w()

# map match id -> match
mbyid = {m["id"]: m for m in data["matches"]}

def match_header(m):
    wa = m["a"]; wb = m["b"]
    ca = player_to_code.get(wa["name"], "")
    cb = player_to_code.get(wb["name"], "")
    w("### Match %s — Ronda %s" % (m["id"], m["round"]))
    w()
    w("- **Jugador A:** %s (%s, set %s)" % (wa["name"], ca, sets_by_code[ca]["set"] if ca in sets_by_code else ""))
    w("- **Jugador B:** %s (%s, set %s)" % (wb["name"], cb, sets_by_code[cb]["set"] if cb in sets_by_code else ""))
    w("- **Veto A (banea color del rival):** %s" % m["veto"]["a"])
    w("- **Veto B (banea color del rival):** %s" % m["veto"]["b"])
    w("- **Par A (colores jugados):** %s" % wa["pair"])
    w("- **Par B (colores jugados):** %s" % wb["pair"])
    w("- **Resultado:** %s gana %s-%s" % (m["winner"], m["score"][0], m["score"][1]))
    w("- **Games jugados:** %d" % len(m["games"]))
    w()

def game_detail(g, code_a, code_b):
    w("#### Game %s (id %s)" % (g["id"].split(".")[-1], g["id"]))
    w()
    w("- **Ganador:** %s (%s)" % (g["winner"], "vida" if g["why"]=="life" else g["why"]))
    w("- **Turnos:** %d" % g["turns"])
    w("- **Vida final:** %s %d — %s %d" % (g["a"]["name"], g["a"]["life"], g["b"]["name"], g["b"]["life"]))
    w("- **Par A:** %s | **Par B:** %s" % (g["a"]["pair"], g["b"]["pair"]))
    w()
    # events grouped by turn
    byturn = C.defaultdict(list)
    for e in g["log"]:
        byturn[e["t"]].append(e)
    w("**Log de eventos por turno:**")
    w()
    for t in sorted(byturn):
        evs = byturn[t]
        parts = []
        for e in evs:
            k = e["k"]
            who = e["who"]
            if k == "land":
                parts.append("%s: land %d" % (who, e["n"]))
            elif k == "creature":
                parts.append("%s: creature %s (%s)" % (who, e["card"], e.get("pt","")))
            elif k == "remove":
                parts.append("%s: remove %s -> %s" % (who, e["card"], e.get("target","")))
            elif k == "draw":
                parts.append("%s: draw %s" % (who, e["card"]))
            elif k == "pump":
                parts.append("%s: pump %s on %s" % (who, e["card"], e.get("target","")))
            elif k == "burn":
                parts.append("%s: burn %s for %d" % (who, e["card"], e.get("dmg",0)))
            elif k == "utility":
                parts.append("%s: utility %s" % (who, e["card"]))
            elif k == "attack":
                parts.append("%s: attack %d dmg (life rival %d)" % (who, e.get("dmg",0), e.get("life",0)))
            elif k == "blocks":
                parts.append("%s: blocks %d" % (who, e.get("n",0)))
            elif k == "die":
                parts.append("%s: die %s" % (who, e["card"]))
            else:
                parts.append("%s: %s" % (who, k))
        w("- **Turno %d:** %s" % (t, " | ".join(parts)))
    w()

# Group stage matches
w("## Detalle de partidas — fase de grupos")
w()
# order matches by id
for m in sorted(data["matches"], key=lambda x: x["id"]):
    if m["round"].startswith("G"):
        match_header(m)
        ca = player_to_code.get(m["a"]["name"], "")
        cb = player_to_code.get(m["b"]["name"], "")
        for g in m["games"]:
            game_detail(g, ca, cb)
        w("---")
        w()

# Playoffs detail
w("## Detalle de partidas — playoffs")
w()
playoff_ids = set(po["r16"] + po["qf"] + po["semis"] + po["final"])
for m in sorted(data["matches"], key=lambda x: x["id"]):
    if m["id"] in playoff_ids:
        match_header(m)
        ca = player_to_code.get(m["a"]["name"], "")
        cb = player_to_code.get(m["b"]["name"], "")
        for g in m["games"]:
            game_detail(g, ca, cb)
        w("---")
        w()

# Card usage stats
w("## Uso de cartas")
w()
# Count events by card name globally
card_event_counts = C.Counter()
card_event_by_type = C.defaultdict(C.Counter)
for m in data["matches"]:
    for g in m["games"]:
        for e in g["log"]:
            if "card" in e and e["card"]:
                card_event_counts[e["card"]] += 1
                card_event_by_type[e["card"]][e["k"]] += 1

w("### Top 60 cartas por apariciones en eventos (todas las partidas)")
w()
w("| # | Carta | Apariciones | Tipos de evento |")
w("|---|---|---|---|")
for i, (name, cnt) in enumerate(card_event_counts.most_common(60), 1):
    types = ", ".join("%s:%d" % (k, v) for k, v in card_event_by_type[name].items())
    w("| %d | %s | %d | %s |" % (i, name, cnt, types))
w()

# Per-set card collection summary
w("### Colección por set (cartas totales y por color)")
w()
w("| Código | Set | Total cartas | W | U | B | R | G | Criaturas | Hechizos |")
w("|---|---|---|---|---|---|---|---|---|---|")
for wld in data["worlds"]:
    code = wld["code"]
    wset = sets_by_code[code]
    total = 0; bycol = {c:0 for c in "WUBRG"}; creatures=0; spells=0
    for col in "WUBRG":
        pack = wset["packs"][col]
        n = len(pack["creatures"]) + len(pack["spells"])
        bycol[col] = n
        total += n
        creatures += len(pack["creatures"])
        spells += len(pack["spells"])
    w("| %s | %s | %d | %d | %d | %d | %d | %d | %d | %d |" % (code, wld["set"], total, bycol["W"], bycol["U"], bycol["B"], bycol["R"], bycol["G"], creatures, spells))
w()

# Per-set card usage in tournament (count events where player's set matches)
# map player -> code already; event who is player name
usage_by_set = C.defaultdict(C.Counter)
usage_by_set_type = C.defaultdict(C.Counter)
for m in data["matches"]:
    for g in m["games"]:
        # determine set code for each player from g a/b world
        code_a = g["a"]["world"]; code_b = g["b"]["world"]
        name_a = g["a"]["name"]; name_b = g["b"]["name"]
        for e in g["log"]:
            if "card" not in e or not e["card"]:
                continue
            who = e["who"]
            code = code_a if who == name_a else (code_b if who == name_b else None)
            if code:
                usage_by_set[code][e["card"]] += 1
                usage_by_set_type[code][e["k"]] += 1

w("### Uso de cartas por set (apariciones en eventos, top 15 cada uno)")
w()
for wld in data["worlds"]:
    code = wld["code"]
    w("#### %s — %s (%s)" % (code, wld["set"], wld["player"]))
    w()
    ctr = usage_by_set[code]
    if not ctr:
        w("_Sin eventos registrados._")
        w()
        continue
    w("| # | Carta | Apariciones | Rol | Color | CMC |")
    w("|---|---|---|---|---|---|")
    for i, (name, cnt) in enumerate(ctr.most_common(15), 1):
        ci = card_info_by_set.get(code, {}).get(name) or card_info_global.get(name) or {}
        w("| %d | %s | %d | %s | %s | %s |" % (i, name, cnt, ci.get("role",""), ci.get("color",""), ci.get("cmc","")))
    w()
    # event type summary
    types = usage_by_set_type[code]
    w("Tipos de evento: " + ", ".join("%s: %d" % (k, v) for k, v in sorted(types.items())))
    w()

# Event type global summary
w("### Resumen global de eventos por tipo")
w()
gtype = C.Counter()
for m in data["matches"]:
    for g in m["games"]:
        for e in g["log"]:
            gtype[e["k"]] += 1
w("| Tipo | Cantidad |")
w("|---|---|")
for k, v in gtype.most_common():
    w("| %s | %d |" % (k, v))
w()

# Champion path
w("## Camino del campeón")
w()
champ_code = player_to_code.get(data["champion"], "")
w("Campeón: **%s** (%s, set %s)" % (data["champion"], champ_code, sets_by_code[champ_code]["set"] if champ_code in sets_by_code else ""))
w()
# find matches where champion played
champ_matches = [m for m in data["matches"] if m["winner"]==data["champion"] or m["a"]["name"]==data["champion"] or m["b"]["name"]==data["champion"]]
w("Partidas del campeón: %d" % len(champ_matches))
w()
for m in sorted(champ_matches, key=lambda x: x["id"]):
    if m["a"]["name"]==data["champion"]:
        champ_score = m["score"][0]; opp_score = m["score"][1]
    else:
        champ_score = m["score"][1]; opp_score = m["score"][0]
    opp = m["b"]["name"] if m["a"]["name"]==data["champion"] else m["a"]["name"]
    oppcode = player_to_code.get(opp,"")
    res = "GANA" if m["winner"]==data["champion"] else "PIERDE"
    w("- Match %s (%s): vs %s (%s) — %s, %d-%d" % (m["id"], m["round"], opp, oppcode, res, champ_score, opp_score))
w()

open(OUT, "w", encoding="utf-8").write("\n".join(L))
print("written", OUT, "lines", len(L))
print("size bytes", os.path.getsize(OUT))
