# -*- coding: utf-8 -*-
"""Torneo de 1024 Dominarias (DOM), cada una con una coleccion de cartas distinta.

Single elimination, Bo3 with one veto each. Reuses the Herald match engine from
sim_tournament.py. Each team gets its own 5 colour packs (8 creatures + 4 spells
per colour) sampled from the DOM legal pool.

Usage: python tools/war/sim_tournament_dom1024.py [--seed=1024]
Out:   data/war/worlds_dom1024.json and TORNEO-DOM1024.md
"""
import json, os, random, sys, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "war"))
import sim_tournament as E
import build_collections as B

COLORS = E.COLORS
NAME = E.NAME
OUT_JSON = None
OUT_MD = None
NTEAMS = 1024


def build_dom_pool():
    raw = json.load(open(os.path.join(B.CACHE, "dom.json"), encoding="utf-8"))
    B._CURRENT_CODE = "dom"
    cards = B.legal(raw)
    by_colour = {c: [x for x in cards if x["colors"][0] == c] for c in COLORS}
    records = {}
    for c in COLORS:
        records[c] = [B.record(x) for x in by_colour[c]]
    return records, len(cards)


def make_collection(uid, records, rng, legal_count):
    packs = {}
    sig_parts = []
    for col in COLORS:
        creatures_pool = [r for r in records[col] if "Creature" in r["type"]]
        spells_pool = [r for r in records[col] if "Creature" not in r["type"]]
        creatures = rng.sample(creatures_pool, 8)
        spells = rng.sample(spells_pool, 4)
        pack = {"colour": col, "creatures": creatures, "spells": spells,
                "lands": 8, "size": len(creatures) + len(spells) + 8}
        pack["stats"] = B.pack_stats(pack)
        packs[col] = pack
        sig_parts.append(tuple(sorted(r["name"] for r in creatures + spells)))
    pairs = []
    for i, a in enumerate(COLORS):
        for b in COLORS[i + 1:]:
            pa, pb = packs[a]["stats"], packs[b]["stats"]
            synergy = 0.0
            if pa["removal"] + pb["removal"] >= 4:
                synergy += 1.2
            if pa["evasion"] + pb["evasion"] >= 4:
                synergy += 0.8
            if abs(pa["power"] - pb["power"]) < 6:
                synergy += 0.4
            pairs.append({"key": a + b,
                          "strength": round(pa["power"] + pb["power"] + synergy, 2)})
    pairs.sort(key=lambda p: -p["strength"])
    power = round(sum(packs[c]["stats"]["power"] for c in COLORS) / 5, 2)
    return packs, pairs, power, tuple(sig_parts)


def build_teams(seed):
    records, legal_count = build_dom_pool()
    teams = []
    seen = set()
    for uid in range(1, NTEAMS + 1):
        attempt = 0
        while True:
            rng = random.Random(seed * 1000003 + uid * 1013 + attempt * 7919)
            packs, pairs, power, sig = make_collection(uid, records, rng, legal_count)
            if sig not in seen:
                seen.add(sig)
                break
            attempt += 1
        teams.append({
            "uid": uid,
            "code": "dom",
            "set": "Dominaria",
            "player": "Dominaria #%d" % uid,
            "packs": packs,
            "pairs": pairs,
            "power": power,
            "legal": legal_count,
            "tagline": "",
            "avatar": "",
        })
    return teams


def main():
    global OUT_JSON, OUT_MD
    seed = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--seed=")), 1024)
    OUT_JSON = os.path.join(ROOT, "data", "war", "worlds_dom1024.json")
    OUT_MD = os.path.join(ROOT, "TORNEO-DOM1024.md")
    rng = random.Random(seed)
    teams = build_teams(seed)
    assert len(teams) == NTEAMS
    rng.shuffle(teams)

    all_matches = []
    current = list(teams)
    round_idx = 0
    while len(current) > 1:
        label = "R%d" % (round_idx + 1)
        nxt = []
        for i in range(0, len(current), 2):
            wa = current[i]; wb = current[i + 1]
            mid = len(all_matches) + 1
            m = E.play_series(wa, wb, rng, mid, label, seed)
            m["a_uid"] = wa["uid"]; m["b_uid"] = wb["uid"]
            all_matches.append(m)
            wname = m["winner"]
            nxt.append(wa if wname == wa["player"] else wb)
        current = nxt
        round_idx += 1
        print("round", label, "matches", len(all_matches), flush=True)

    champion = current[0]

    # team records
    team_record = {t["player"]: {"mw": 0, "ml": 0, "gw": 0, "gl": 0} for t in teams}
    color_stats = {c: {"played": 0, "won": 0} for c in COLORS}
    for m in all_matches:
        for g in m["games"]:
            gwa = g["a"]["name"]; gwb = g["b"]["name"]; gw = g["winner"]
            if gw == gwa:
                team_record[gwa]["gw"] += 1; team_record[gwb]["gl"] += 1
            else:
                team_record[gwb]["gw"] += 1; team_record[gwa]["gl"] += 1
            for side in (g["a"], g["b"]):
                for ch in side["pair"]:
                    color_stats[ch]["played"] += 1
                    if gw == side["name"]:
                        color_stats[ch]["won"] += 1
        w = m["winner"]
        loser = m["b"]["name"] if m["a"]["name"] == w else m["a"]["name"]
        team_record[w]["mw"] += 1
        team_record[loser]["ml"] += 1

    name_to_team = {t["player"]: t for t in teams}
    rounds_matches = C.OrderedDict()
    for m in all_matches:
        rounds_matches.setdefault(m["round"], []).append(m)
    round_labels_sorted = sorted(rounds_matches.keys(), key=lambda x: int(x[1:]))
    last = round_labels_sorted[-1]
    final_m = rounds_matches[last][0]
    champ_name = final_m["winner"]
    runner_name = final_m["a"]["name"] if final_m["b"]["name"] == champ_name else final_m["b"]["name"]

    semi_label = round_labels_sorted[-2]
    semi_losers = []
    for m in rounds_matches[semi_label]:
        semi_losers.append(m["a"]["name"] if m["winner"] == m["b"]["name"] else m["b"]["name"])
    quarter_label = round_labels_sorted[-3]
    quarter_losers = []
    for m in rounds_matches[quarter_label]:
        quarter_losers.append(m["a"]["name"] if m["winner"] == m["b"]["name"] else m["b"]["name"])

    def tkey(name):
        r = team_record[name]
        return (r["mw"], r["gw"] - r["gl"], r["gw"])

    semi_losers_sorted = sorted(semi_losers, key=tkey, reverse=True)
    quarter_losers_sorted = sorted(quarter_losers, key=tkey, reverse=True)
    top8 = [(champ_name, "Campeón"), (runner_name, "Subcampeón")]
    for n in semi_losers_sorted:
        top8.append((n, "Semifinalista"))
    for n in quarter_losers_sorted:
        top8.append((n, "Cuartofinalista"))

    out = {
        "seed": seed,
        "format": "%d Dominaria teams, each with a distinct card collection; single-elimination, Bo3 with one veto each" % NTEAMS,
        "teams": len(teams),
        "champion": champion["player"],
        "champion_power": champion["power"],
        "runner_up": runner_name,
        "runner_up_power": name_to_team[runner_name]["power"],
        "rounds": [{"label": rl, "matches": len(rounds_matches[rl])} for rl in round_labels_sorted],
        "top8": [{"pos": i + 1, "team": n, "tier": t,
                  "power": name_to_team[n]["power"],
                  "match_wins": team_record[n]["mw"],
                  "game_record": "%d-%d" % (team_record[n]["gw"], team_record[n]["gl"])}
                 for i, (n, t) in enumerate(top8)],
        "champion_deck": name_to_team[champ_name]["packs"],
        "runner_up_deck": name_to_team[runner_name]["packs"],
        "color_stats": color_stats,
        "all_matches": all_matches,
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    json.dump(out, open(OUT_JSON, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # ---- MD ----
    L = []
    def w(s=""):
        L.append(s)
    w("# Torneo DOM1024 — 1024 Dominarias con colecciones distintas")
    w()
    w("- **Semilla:** %d" % seed)
    w("- **Formato:** %s" % out["format"])
    w("- **Equipos:** %d" % len(teams))
    w("- **Partidas (matches):** %d" % len(all_matches))
    w("- **Games:** %d" % sum(len(m["games"]) for m in all_matches))
    w("- **Campeón:** %s (power %.2f)" % (champ_name, champion["power"]))
    w("- **Subcampeón:** %s (power %.2f)" % (runner_name, name_to_team[runner_name]["power"]))
    w()

    def deck_md(title, team):
        w("## %s" % title)
        w()
        w("- **Equipo:** %s" % team["player"])
        w("- **Power:** %.2f" % team["power"])
        w()
        for col in COLORS:
            pack = team["packs"][col]
            w("### Color %s (%s)" % (col, NAME[col]))
            w()
            w("**Criaturas (%d):**" % len(pack["creatures"]))
            w()
            for c in pack["creatures"]:
                w("- %s (CMC %s, %s) — %s" % (c["name"], c["cmc"], c.get("pt", ""), c["type"]))
            w()
            w("**Hechizos (%d):**" % len(pack["spells"]))
            w()
            for c in pack["spells"]:
                w("- %s (CMC %s) — %s" % (c["name"], c["cmc"], c["type"]))
            w()

    deck_md("Mazo del campeón — %s" % champ_name, name_to_team[champ_name])
    deck_md("Mazo del subcampeón — %s" % runner_name, name_to_team[runner_name])

    w("## Final")
    w()
    w("- **Campeón:** %s" % champ_name)
    w("- **Subcampeón:** %s" % runner_name)
    if final_m["winner"] == final_m["a"]["name"]:
        cs, os_ = final_m["score"][0], final_m["score"][1]
    else:
        cs, os_ = final_m["score"][1], final_m["score"][0]
    w("- **Resultado:** %s gana %d-%d" % (final_m["winner"], cs, os_))
    for g in final_m["games"]:
        gv = g.get("veto") or {}
        gnum = g["id"].split(".")[-1]
        if gv:
            w("- **Game %s:** veto A %s, veto B %s | pares %s vs %s | gana %s" % (
                gnum, gv.get("a"), gv.get("b"), g["a"]["pair"], g["b"]["pair"], g["winner"]))
        else:
            w("- **Game %s:** sin veto | pares %s vs %s | gana %s" % (
                gnum, g["a"]["pair"], g["b"]["pair"], g["winner"]))
    w()

    w("## 8 posiciones finales")
    w()
    w("| Pos | Equipo | Tier | Power | Match wins | Game record |")
    w("|---|---|---|---|---|---|")
    for i, (n, t) in enumerate(top8, 1):
        r = team_record[n]
        w("| %d | %s | %s | %.2f | %d | %d-%d |" % (i, n, t, name_to_team[n]["power"], r["mw"], r["gw"], r["gl"]))
    w()

    w("## Winrate por color (por game)")
    w()
    w("| Color | Apariciones | Ganados | Winrate |")
    w("|---|---|---|---|")
    for c in COLORS:
        s = color_stats[c]
        wr = (s["won"] / s["played"] * 100) if s["played"] else 0
        w("| %s (%s) | %d | %d | %.1f%% |" % (c, NAME[c], s["played"], s["won"], wr))
    w()

    w("## Rondas")
    w()
    w("| Ronda | Equipos al inicio | Matches |")
    w("|---|---|---|")
    tc = NTEAMS
    for rl in round_labels_sorted:
        w("| %s | %d | %d |" % (rl, tc, len(rounds_matches[rl])))
        tc //= 2
    w()

    w("## Apéndice — todos los matches")
    w()
    for rl in round_labels_sorted:
        w("### %s" % rl)
        w()
        for m in rounds_matches[rl]:
            vs = []
            for g in m["games"]:
                gv = g.get("veto") or {}
                if gv:
                    vs.append("G%s veto A->%s B->%s" % (g["id"].split(".")[-1], gv.get("a"), gv.get("b")))
            extra = (" | " + "; ".join(vs)) if vs else ""
            w("- Match %d: %s vs %s → **%s** (%d-%d)%s" % (m["id"], m["a"]["name"], m["b"]["name"], m["winner"], m["score"][0], m["score"][1], extra))
        w()

    open(OUT_MD, "w", encoding="utf-8").write("\n".join(L))
    print("champion:", champ_name, "power", champion["power"])
    print("runner_up:", runner_name, "power", name_to_team[runner_name]["power"])
    print("matches", len(all_matches), "games", sum(len(m["games"]) for m in all_matches))
    print("written", OUT_JSON, OUT_MD)


if __name__ == "__main__":
    main()
