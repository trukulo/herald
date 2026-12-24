# -*- coding: utf-8 -*-
"""Genera un Markdown detallado del torneo swiss48 (worlds_swiss48.json)."""
import json, os, sys, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORLDS = next((x.split("=", 1)[1] for x in sys.argv if x.startswith("--worlds=")), os.path.join(ROOT, "data", "war", "worlds_swiss48.json"))
COLL = os.path.join(ROOT, "data", "war", "collections.json")
OUT = next((x.split("=", 1)[1] for x in sys.argv if x.startswith("--out=")), os.path.join(ROOT, "TORNEO-swiss48-detalle.md"))

data = json.load(open(WORLDS, encoding="utf-8"))
coll = json.load(open(COLL, encoding="utf-8"))
sets_by_code = {w["code"]: w for w in coll["sets"]}
player_to_code = {w["player"]: w["code"] for w in coll["sets"]}

card_info_by_set = {}
card_info_global = {}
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

w("# Torneo swiss48 — detalle completo (mazos, jugadas y vetos)")
w()
w("- **Nombre:** swiss48 (oficial)")
w("- **Semilla:** %s" % data["seed"])
w("- **Formato:** %s" % data["format"])
w("- **Equipos:** %d" % data["teams"])
w("- **Partidas (matches):** %d" % len(data["all_matches"]))
w("- **Games:** %d" % sum(len(m["games"]) for m in data["all_matches"]))
w("- **Campeón:** %s (%s)" % (data["champion"], data["champion_code"]))
w()

# Sets participantes
w("## Sets participantes (%d)" % len(sets_by_code))
w()
w("| Código | Set | Jugador | Power |")
w("|---|---|---|---|")
for code, ws in sorted(sets_by_code.items(), key=lambda x: x[0]):
    w("| %s | %s | %s | %s |" % (code, ws["set"], ws["player"], ws["power"]))
w()

# Mazos completos por set
w("## Mazos por set (todas las cartas)")
w()
for code, ws in sorted(sets_by_code.items(), key=lambda x: x[0]):
    w("### %s — %s (%s)" % (code, ws["set"], ws["player"]))
    w()
    total = 0
    for col in "WUBRG":
        pack = ws["packs"][col]
        creatures = pack["creatures"]
        spells = pack["spells"]
        if not creatures and not spells:
            continue
        w("**Color %s** (%d cartas)" % (col, len(creatures) + len(spells)))
        w()
        if creatures:
            w("Criaturas:")
            for c in creatures:
                pt = c.get("pt", "")
                w("- %s (CMC %s, %s) %s — %s" % (c["name"], c["cmc"], pt, c["type"], c.get("role", "")))
        if spells:
            w("Hechizos:")
            for c in spells:
                w("- %s (CMC %s) %s — %s" % (c["name"], c["cmc"], c["type"], c.get("role", "")))
        w()
        total += len(creatures) + len(spells)
    w("Total cartas del mazo: %d" % total)
    w()

mbyid = {m["id"]: m for m in data["all_matches"]}

def match_header(m):
    wa = m["a"]; wb = m["b"]
    ca = wa["world"]; cb = wb["world"]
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

def game_detail(g):
    w("#### Game %s (id %s)" % (g["id"].split(".")[-1], g["id"]))
    w()
    w("- **Ganador:** %s (%s)" % (g["winner"], "vida" if g["why"] == "life" else g["why"]))
    w("- **Turnos:** %d" % g["turns"])
    w("- **Vida final:** %s %d — %s %d" % (g["a"]["name"], g["a"]["life"], g["b"]["name"], g["b"]["life"]))
    w("- **Par A:** %s | **Par B:** %s" % (g["a"]["pair"], g["b"]["pair"]))
    w()
    byturn = C.defaultdict(list)
    for e in g["log"]:
        byturn[e["t"]].append(e)
    w("**Log de eventos por turno:**")
    w()
    for t in sorted(byturn):
        evs = byturn[t]
        parts = []
        for e in evs:
            k = e["k"]; who = e["who"]
            if k == "land":
                parts.append("%s: land %d" % (who, e["n"]))
            elif k == "creature":
                parts.append("%s: creature %s (%s)" % (who, e["card"], e.get("pt", "")))
            elif k == "remove":
                parts.append("%s: remove %s -> %s" % (who, e["card"], e.get("target", "")))
            elif k == "draw":
                parts.append("%s: draw %s" % (who, e["card"]))
            elif k == "pump":
                parts.append("%s: pump %s on %s" % (who, e["card"], e.get("target", "")))
            elif k == "burn":
                parts.append("%s: burn %s for %d" % (who, e["card"], e.get("dmg", 0)))
            elif k == "utility":
                parts.append("%s: utility %s" % (who, e["card"]))
            elif k == "attack":
                parts.append("%s: attack %d dmg (life rival %d)" % (who, e.get("dmg", 0), e.get("life", 0)))
            elif k == "blocks":
                parts.append("%s: blocks %d" % (who, e.get("n", 0)))
            elif k == "die":
                parts.append("%s: die %s" % (who, e["card"]))
            else:
                parts.append("%s: %s" % (who, k))
        w("- **Turno %d:** %s" % (t, " | ".join(parts)))
    w()

# Group matches by phase
phases = [
    ("Superior R1 (48 -> 24)", "SR1"),
    ("Superior R2 (24 -> 12)", "SR2"),
    ("Superior R3 (12 -> 6)", "SR3"),
    ("Superior R4 (6 -> 3)", "SR4"),
    ("Recuperación (45 -> 1)", "Rec"),
    ("Final Four", None),
]

for title, rnd in phases:
    w("## %s" % title)
    w()
    if rnd is not None:
        ms = [m for m in data["all_matches"] if m["round"] == rnd]
    else:
        ms = [m for m in data["all_matches"] if m["round"] in ("FF-SF", "FF-F")]
    for m in sorted(ms, key=lambda x: x["id"]):
        match_header(m)
        for g in m["games"]:
            game_detail(g)
        w("---")
        w()

# Final Four summary
w("## Final Four")
w()
for e in data["final_four"]:
    w("- **%s:** %s (%s, %s) — %s, %s" % (e["pos"], e["team"], e["set_code"], e["set"], e["tier"], e["game_record"]))
w()

# Set stats
w("## Estadísticas por set")
w()
w("| Código | Set | Matches jugados | Matches ganados | Games jugados | Games ganados |")
w("|---|---|---|---|---|---|")
for code, st in sorted(data["set_stats"].items()):
    ws = sets_by_code.get(code, {})
    w("| %s | %s | %d | %d | %d | %d |" % (code, ws.get("set", code), st["played"], st["won"], st["gplayed"], st["gwon"]))
w()

# Champion path
w("## Camino del campeón")
w()
champ = data["champion"]
w("Campeón: **%s** (%s)" % (champ, data["champion_code"]))
w()
champ_matches = [m for m in data["all_matches"] if m["winner"] == champ or m["a"]["name"] == champ or m["b"]["name"] == champ]
w("Partidas del campeón: %d" % len(champ_matches))
w()
for m in sorted(champ_matches, key=lambda x: x["id"]):
    if m["a"]["name"] == champ:
        cs = m["score"][0]; os_ = m["score"][1]
    else:
        cs = m["score"][1]; os_ = m["score"][0]
    opp = m["b"]["name"] if m["a"]["name"] == champ else m["a"]["name"]
    oppcode = (m["b"]["world"] if m["a"]["name"] == champ else m["a"]["world"])
    res = "GANA" if m["winner"] == champ else "PIERDE"
    w("- Match %s (%s): vs %s (%s) — %s, %d-%d" % (m["id"], m["round"], opp, oppcode, res, cs, os_))
w()

open(OUT, "w", encoding="utf-8").write("\n".join(L))
print("written", OUT, "lines", len(L))
print("size bytes", os.path.getsize(OUT))
