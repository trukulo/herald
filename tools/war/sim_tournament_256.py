# -*- coding: utf-8 -*-
"""War of the Worlds: 256 teams, single-elimination bracket, Bo3 with vetoes.

Each team is an instance of one of the 46 Herald sets (name: "Set #N").
Output: data/war/worlds_256.json and TORNEO-256.md
"""
import json, os, random, sys, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "war", "collections.json")
# placeholders, set in main
OUT_JSON = None
OUT_MD = None

# reuse engine from sim_tournament
sys.path.insert(0, os.path.join(ROOT, "tools", "war"))
import sim_tournament as E

COLORS = E.COLORS
NAME = E.NAME

def main():
    global OUT_JSON, OUT_MD
    seed = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--seed=")), 2025)
    nteams = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--teams=")), 256)
    OUT_JSON = os.path.join(ROOT, "data", "war", "worlds_%d.json" % nteams)
    OUT_MD = os.path.join(ROOT, "TORNEO-%d.md" % nteams)
    rng = random.Random(seed)
    data = json.load(open(SRC, encoding="utf-8"))
    worlds = {w["code"]: w for w in data["sets"]}
    order = [w["code"] for w in data["sets"]]

    # build teams
    base = nteams // len(order)
    rem = nteams % len(order)
    teams = []
    uid = 1
    for idx, code in enumerate(order):
        cnt = base + (1 if idx < rem else 0)
        wset = worlds[code]
        for i in range(1, cnt + 1):
            teams.append({
                "uid": uid,
                "code": code,
                "set": wset["set"],
                "player": "%s #%d" % (wset["set"], i),
                "packs": wset["packs"],
                "pairs": wset["pairs"],
                "power": wset["power"],
                "legal": wset["legal"],
                "tagline": wset.get("tagline", ""),
                "avatar": wset.get("avatar", ""),
            })
            uid += 1
    assert len(teams) == nteams

    rng.shuffle(teams)

    all_matches = []
    current = list(teams)
    round_idx = 0
    while len(current) > 1:
        label = "R%d" % (round_idx + 1)
        nxt = []
        for i in range(0, len(current), 2):
            wa = current[i]; wb = current[i+1]
            mid = len(all_matches) + 1
            m = E.play_series(wa, wb, rng, mid, label, seed)
            m["round_label"] = label
            m["a_uid"] = wa["uid"]; m["b_uid"] = wb["uid"]
            all_matches.append(m)
            winner_name = m["winner"]
            winner_team = wa if winner_name == wa["player"] else wb
            nxt.append(winner_team)
        current = nxt
        round_idx += 1

    champion = current[0]

    # ---- stats ----
    set_stats = {code: {"played":0,"won":0,"gplayed":0,"gwon":0} for code in order}
    color_stats = {c: {"played":0,"won":0} for c in COLORS}

    for m in all_matches:
        ca = m["a"]["world"]; cb = m["b"]["world"]
        na = m["a"]["name"]; nb = m["b"]["name"]
        win = m["winner"]
        set_stats[ca]["played"] += 1
        set_stats[cb]["played"] += 1
        if win == na:
            set_stats[ca]["won"] += 1
        else:
            set_stats[cb]["won"] += 1
        for g in m["games"]:
            ga = g["a"]["world"]; gb = g["b"]["world"]
            gwa = g["a"]["name"]; gwb = g["b"]["name"]
            gw = g["winner"]
            set_stats[ga]["gplayed"] += 1
            set_stats[gb]["gplayed"] += 1
            if gw == gwa:
                set_stats[ga]["gwon"] += 1
            else:
                set_stats[gb]["gwon"] += 1
            for side in (g["a"], g["b"]):
                for ch in side["pair"]:
                    color_stats[ch]["played"] += 1
                    if gw == side["name"]:
                        color_stats[ch]["won"] += 1

    # team match/game records
    team_record = {}
    for t in teams:
        team_record[t["player"]] = {"mw":0,"ml":0,"gw":0,"gl":0}
    for m in all_matches:
        for g in m["games"]:
            gwa = g["a"]["name"]; gwb = g["b"]["name"]; gw = g["winner"]
            if gw == gwa:
                team_record[gwa]["gw"] += 1; team_record[gwb]["gl"] += 1
            else:
                team_record[gwb]["gw"] += 1; team_record[gwa]["gl"] += 1
        w = m["winner"]
        loser = m["b"]["name"] if m["a"]["name"]==w else m["a"]["name"]
        team_record[w]["mw"] += 1
        team_record[loser]["ml"] += 1

    name_to_team = {t["player"]: t for t in teams}

    # rounds map
    rounds_matches = C.OrderedDict()
    for m in all_matches:
        rounds_matches.setdefault(m["round"], []).append(m)

    round_labels_sorted = sorted(rounds_matches.keys(), key=lambda x: int(x[1:]))
    last = round_labels_sorted[-1]
    final_m = rounds_matches[last][0]
    champ_name = final_m["winner"]
    runner_name = final_m["a"]["name"] if final_m["b"]["name"]==champ_name else final_m["b"]["name"]

    semi_label = round_labels_sorted[-2]
    semi_losers = []
    for m in rounds_matches[semi_label]:
        semi_losers.append(m["a"]["name"] if m["winner"]==m["b"]["name"] else m["b"]["name"])

    quarter_label = round_labels_sorted[-3]
    quarter_losers = []
    for m in rounds_matches[quarter_label]:
        quarter_losers.append(m["a"]["name"] if m["winner"]==m["b"]["name"] else m["b"]["name"])

    def tkey(name):
        r = team_record[name]
        return (r["mw"], r["gw"]-r["gl"], r["gw"])

    semi_losers_sorted = sorted(semi_losers, key=tkey, reverse=True)
    quarter_losers_sorted = sorted(quarter_losers, key=tkey, reverse=True)

    top8 = []
    top8.append((champ_name, "Campeón"))
    top8.append((runner_name, "Subcampeón"))
    for n in semi_losers_sorted:
        top8.append((n, "Semifinalista"))
    for n in quarter_losers_sorted:
        top8.append((n, "Cuartofinalista"))

    # write json
    out = {
        "seed": seed,
        "format": "%d teams single-elimination, Bo3 with one veto each" % nteams,
        "teams": len(teams),
        "sets": len(order),
        "champion": champion["player"],
        "champion_code": champion["code"],
        "rounds": [{"label": rl, "matches": len(rounds_matches[rl])} for rl in round_labels_sorted],
        "all_matches": all_matches,
        "set_stats": set_stats,
        "color_stats": color_stats,
        "top8": [{"pos": i+1, "team": n, "set_code": name_to_team[n]["code"],
                  "set": name_to_team[n]["set"], "tier": t,
                  "match_wins": team_record[n]["mw"], "game_record": "%d-%d" % (team_record[n]["gw"], team_record[n]["gl"])} for i,(n,t) in enumerate(top8)],
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    json.dump(out, open(OUT_JSON, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # ---- MD ----
    L = []
    def w(s=""): L.append(s)
    w("# Torneo %d equipos — eliminatorias" % nteams)
    w()
    w("- **Semilla:** %d" % seed)
    w("- **Formato:** %s" % out["format"])
    w("- **Equipos:** %d (instancias de %d sets)" % (len(teams), len(order)))
    w("- **Partidas (matches):** %d" % len(all_matches))
    w("- **Games:** %d" % sum(len(m["games"]) for m in all_matches))
    w("- **Campeón:** %s (%s)" % (champion["player"], champion["code"]))
    w()
    w("## Rondas")
    w()
    # team counts per round
    tc = nteams
    w("| Ronda | Equipos al inicio | Matches |")
    w("|---|---|---|")
    for rl in round_labels_sorted:
        w("| %s | %d | %d |" % (rl, tc, len(rounds_matches[rl])))
        tc //= 2
    w()

    w("## Winrate por set (partidas/matches)")
    w()
    w("| # | Código | Set | PJ | PG | Winrate | Games W-L | Game WR |")
    w("|---|---|---|---|---|---|---|---|")
    rows = []
    for code in order:
        s = set_stats[code]
        wr = (s["won"]/s["played"]*100) if s["played"] else 0
        gwr = (s["gwon"]/s["gplayed"]*100) if s["gplayed"] else 0
        rows.append((code, worlds[code]["set"], s["played"], s["won"], wr, s["gwon"], s["gplayed"]-s["gwon"], gwr))
    rows.sort(key=lambda r: (-r[4], -r[2]))
    for i, r in enumerate(rows, 1):
        w("| %d | %s | %s | %d | %d | %.1f%% | %d-%d | %.1f%% |" % (i, r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7]))
    w()

    w("## Winrate por color (por game)")
    w()
    w("| Color | Games jugados (apariciones) | Games ganados | Winrate |")
    w("|---|---|---|---|")
    for c in COLORS:
        s = color_stats[c]
        wr = (s["won"]/s["played"]*100) if s["played"] else 0
        w("| %s (%s) | %d | %d | %.1f%% |" % (c, NAME[c], s["played"], s["won"], wr))
    w()

    w("## 8 posiciones finales")
    w()
    w("| Pos | Equipo | Set (código) | Tier | Match wins | Game record |")
    w("|---|---|---|---|---|---|")
    for i, (n, t) in enumerate(top8, 1):
        tm = name_to_team[n]
        r = team_record[n]
        w("| %d | %s | %s (%s) | %s | %d | %d-%d |" % (i, n, tm["set"], tm["code"], t, r["mw"], r["gw"], r["gl"]))
    w()

    w("## Final")
    w()
    w("- **Campeón:** %s (%s)" % (champ_name, name_to_team[champ_name]["code"]))
    w("- **Subcampeón:** %s (%s)" % (runner_name, name_to_team[runner_name]["code"]))
    fm = final_m
    if fm["winner"] == fm["a"]["name"]:
        c_score, o_score = fm["score"][0], fm["score"][1]
    else:
        c_score, o_score = fm["score"][1], fm["score"][0]
    w("- **Resultado final:** %s gana %d-%d" % (fm["winner"], c_score, o_score))
    w("- **Veto final:** A banea %s, B banea %s" % (fm["veto"]["a"], fm["veto"]["b"]))
    w("- **Pares final:** A %s vs B %s" % (fm["a"]["pair"], fm["b"]["pair"]))
    w()

    w("## Semifinalistas y cuartofinalistas")
    w()
    w("Semifinalistas (3º/4º): " + ", ".join("%s (%s)" % (n, name_to_team[n]["code"]) for n in semi_losers_sorted))
    w()
    w("Cuartofinalistas (5º-8º): " + ", ".join("%s (%s)" % (n, name_to_team[n]["code"]) for n in quarter_losers_sorted))
    w()

    w("## Apéndice — todos los matches")
    w()
    for rl in round_labels_sorted:
        w("### %s" % rl)
        w()
        for m in rounds_matches[rl]:
            w("- Match %d: %s vs %s → **%s** (%d-%d)" % (m["id"], m["a"]["name"], m["b"]["name"], m["winner"], m["score"][0], m["score"][1]))
        w()

    open(OUT_MD, "w", encoding="utf-8").write("\n".join(L))
    print("matches", len(all_matches), "games", sum(len(m["games"]) for m in all_matches))
    print("champion:", champion["player"], champion["code"])
    print("written", OUT_MD)

if __name__ == "__main__":
    main()
