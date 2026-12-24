# -*- coding: utf-8 -*-
"""War of the Worlds: 48 teams, double-elimination style with recovery bracket.

Upper route: 48 -> 24 -> 12 -> 6 -> 3 (45 losers enter recovery).
Recovery: single elimination among the 45 losers (44 matches), one survivor.
Final Four: 3 upper survivors + 1 recovery survivor (3 matches).
Total: 24 + 12 + 6 + 3 + 44 + 3 = 92 matches.

Output: data/war/worlds_swiss48.json and TORNEO-swiss48.md (torneo oficial: swiss48)
"""
import json, os, random, sys, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "war", "collections.json")
OUT_JSON = os.path.join(ROOT, "data", "war", "worlds_swiss48.json")
OUT_MD = os.path.join(ROOT, "TORNEO-swiss48.md")

sys.path.insert(0, os.path.join(ROOT, "tools", "war"))
import sim_tournament as E

COLORS = E.COLORS
NAME = E.NAME


def make_team(wset, uid, inst=1):
    return {
        "uid": uid,
        "code": wset["code"],
        "set": wset["set"],
        "player": "%s #%d" % (wset["set"], inst),
        "packs": wset["packs"],
        "pairs": wset["pairs"],
        "power": wset["power"],
        "legal": wset["legal"],
        "tagline": wset.get("tagline", ""),
        "avatar": wset.get("avatar", ""),
        "rec_wins": 0,
        "faced": set(),
    }


def pair_group(teams, rng):
    """Pair teams of similar power, avoid repeats. Returns (pairs, unpaired)."""
    if len(teams) < 2:
        return [], list(teams)
    order = sorted(teams, key=lambda t: (-t["power"], t["uid"]))
    used = set()
    pairs = []
    # greedy: for each team (strongest first), find best available opponent
    remaining = list(order)
    while len(remaining) >= 2:
        a = remaining.pop(0)
        # find best opponent
        best = None
        best_key = None
        for cand in remaining:
            if cand["uid"] in a["faced"]:
                continue
            # similar power: minimize power diff, then prefer higher power
            key = (abs(cand["power"] - a["power"]), -cand["power"])
            if best_key is None or key < best_key:
                best_key = key
                best = cand
        if best is None:
            # all remaining already faced; pick closest power anyway
            best = min(remaining, key=lambda c: abs(c["power"] - a["power"]))
        remaining.remove(best)
        pairs.append((a, best))
        a["faced"].add(best["uid"])
        best["faced"].add(a["uid"])
    return pairs, remaining


def recovery_pass(pool, rng, mid_holder, label, cross=False):
    """One pass: pair same rec_wins groups (or, if cross, closest wins). Return matches played."""
    matches = []
    if cross:
        # pair by closest rec_wins: sort by rec_wins desc then power desc, pair adjacent
        pool_sorted = sorted(pool, key=lambda t: (-t["rec_wins"], -t["power"]))
        used = set()
        pairs = []
        remaining = list(pool_sorted)
        while len(remaining) >= 2:
            a = remaining.pop(0)
            # find closest rec_wins among remaining
            best = min(remaining, key=lambda c: (abs(c["rec_wins"] - a["rec_wins"]), abs(c["power"] - a["power"])))
            remaining.remove(best)
            pairs.append((a, best))
            a["faced"].add(best["uid"])
            best["faced"].add(a["uid"])
        unpaired = remaining
    else:
        # group by rec_wins
        groups = C.defaultdict(list)
        for t in pool:
            groups[t["rec_wins"]].append(t)
        pairs = []
        unpaired = []
        for rw, g in groups.items():
            p, u = pair_group(g, rng)
            pairs.extend(p)
            unpaired.extend(u)
    # play matches
    new_pool = list(unpaired)
    for a, b in pairs:
        m = E.play_series(a, b, rng, mid_holder[0], label, mid_holder[1])
        # store team refs not needed; match has names
        m["a_uid"] = a["uid"]
        m["b_uid"] = b["uid"]
        matches.append(m)
        mid_holder[0] += 1
        winner_name = m["winner"]
        winner_team = a if winner_name == a["player"] else b
        loser_team = b if winner_name == a["player"] else a
        winner_team["rec_wins"] += 1
        new_pool.append(winner_team)
    # replace pool contents
    pool[:] = new_pool
    return matches


def main():
    global OUT_JSON, OUT_MD
    seed = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--seed=")), 2026)
    rng = random.Random(seed)

    data = json.load(open(SRC, encoding="utf-8"))
    worlds = {w["code"]: w for w in data["sets"]}
    order = [w["code"] for w in data["sets"]]

    # build teams: one instance per set
    teams = []
    uid = 1
    for code in order:
        teams.append(make_team(worlds[code], uid, 1))
        uid += 1
    assert len(teams) == 48

    rng.shuffle(teams)

    all_matches = []
    upper_rounds = C.OrderedDict()  # label -> list matches
    upper_survivors = None
    recovery_losers_by_wave = []
    recovery_pool = []
    recovery_matches = []
    mid_holder = [1, seed]

    # ---- Upper route ----
    current = list(teams)
    upper_round_labels = ["SR1", "SR2", "SR3", "SR4"]
    upper_counts = [24, 12, 6, 3]
    for ri, label in enumerate(upper_round_labels):
        nxt = []
        round_matches = []
        losers_this = []
        for i in range(0, len(current), 2):
            wa = current[i]; wb = current[i + 1]
            m = E.play_series(wa, wb, rng, mid_holder[0], label, seed)
            m["a_uid"] = wa["uid"]; m["b_uid"] = wb["uid"]
            all_matches.append(m)
            round_matches.append(m)
            mid_holder[0] += 1
            winner_name = m["winner"]
            winner_team = wa if winner_name == wa["player"] else wb
            loser_team = wb if winner_name == wa["player"] else wa
            nxt.append(winner_team)
            losers_this.append(loser_team)
        upper_rounds[label] = round_matches
        recovery_losers_by_wave.append(losers_this)
        current = nxt
        # interleave recovery: add losers, one pass (same-win)
        for t in losers_this:
            t["rec_wins"] = 0
            t["faced"] = set()
            recovery_pool.append(t)
        # one recovery pass per upper wave (distributed as teams arrive)
        pass_matches = recovery_pass(recovery_pool, rng, mid_holder, "REC", cross=False)
        # label properly
        for m in pass_matches:
            m["round"] = "Rec"
        recovery_matches.extend(pass_matches)
        all_matches.extend(pass_matches)

    upper_survivors = current  # 3 teams

    # After all upper waves, continue recovery passes until 1 survivor
    pass_idx = 2  # for labeling only
    # run same-win passes
    while len(recovery_pool) > 1:
        # try same-win pass
        before = len(recovery_pool)
        pm = recovery_pass(recovery_pool, rng, mid_holder, "REC", cross=False)
        if pm:
            for m in pm:
                m["round"] = "Rec"
            recovery_matches.extend(pm)
            all_matches.extend(pm)
            continue
        # no same-win pairs: cross pass
        pm = recovery_pass(recovery_pool, rng, mid_holder, "REC", cross=True)
        if pm:
            for m in pm:
                m["round"] = "Rec"
            recovery_matches.extend(pm)
            all_matches.extend(pm)
            continue
        # safety break
        break

    recovery_champion_team = recovery_pool[0] if recovery_pool else None

    # ---- Final Four ----
    ff_teams = list(upper_survivors) + ([recovery_champion_team] if recovery_champion_team else [])
    # seed by power desc
    ff_teams_sorted = sorted(ff_teams, key=lambda t: (-t["power"], t["uid"]))
    # pairs: 1 vs 4, 2 vs 3
    sf_pairs = [(ff_teams_sorted[0], ff_teams_sorted[3]), (ff_teams_sorted[1], ff_teams_sorted[2])]
    finalfour_matches = []
    sf_winners = []
    for a, b in sf_pairs:
        m = E.play_series(a, b, rng, mid_holder[0], "FF-SF", seed)
        m["a_uid"] = a["uid"]; m["b_uid"] = b["uid"]
        all_matches.append(m)
        finalfour_matches.append(m)
        mid_holder[0] += 1
        wn = m["winner"]
        wteam = a if wn == a["player"] else b
        sf_winners.append(wteam)
    # final
    a, b = sf_winners[0], sf_winners[1]
    m = E.play_series(a, b, rng, mid_holder[0], "FF-F", seed)
    m["a_uid"] = a["uid"]; m["b_uid"] = b["uid"]
    all_matches.append(m)
    finalfour_matches.append(m)
    mid_holder[0] += 1
    champion_team = a if m["winner"] == a["player"] else b

    # ---- stats ----
    set_stats = {code: {"played": 0, "won": 0, "gplayed": 0, "gwon": 0} for code in order}
    color_stats = {c: {"played": 0, "won": 0} for c in COLORS}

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

    team_record = {}
    for t in teams:
        team_record[t["player"]] = {"mw": 0, "ml": 0, "gw": 0, "gl": 0}
    for m in all_matches:
        for g in m["games"]:
            gwa = g["a"]["name"]; gwb = g["b"]["name"]; gw = g["winner"]
            if gw == gwa:
                team_record[gwa]["gw"] += 1; team_record[gwb]["gl"] += 1
            else:
                team_record[gwb]["gw"] += 1; team_record[gwa]["gl"] += 1
        w = m["winner"]
        loser = m["b"]["name"] if m["a"]["name"] == w else m["a"]["name"]
        team_record[w]["mw"] += 1
        team_record[loser]["ml"] += 1

    name_to_team = {t["player"]: t for t in teams}

    # ---- json ----
    out = {
        "name": "swiss48",
        "official": True,
        "seed": seed,
        "format": "48 teams: upper route 48->24->12->6->3; recovery 45->1; Final Four 4->1 (92 matches)",
        "teams": len(teams),
        "sets": len(order),
        "champion": champion_team["player"],
        "champion_code": champion_team["code"],
        "upper_rounds": {lbl: [m["id"] for m in ms] for lbl, ms in upper_rounds.items()},
        "recovery_matches": len(recovery_matches),
        "finalfour_matches": len(finalfour_matches),
        "all_matches": all_matches,
        "set_stats": set_stats,
        "color_stats": color_stats,
        "final_four": [{"pos": i + 1, "team": None} for i in range(4)],
    }
    # fill final four positions
    # champion, runner-up, semi losers
    final_m = finalfour_matches[-1]
    runner_name = final_m["a"]["name"] if final_m["b"]["name"] == champion_team["player"] else final_m["b"]["name"]
    semi_losers = []
    for m in finalfour_matches[:-1]:
        semi_losers.append(m["a"]["name"] if m["winner"] == m["b"]["name"] else m["b"]["name"])
    ff_list = [(champion_team["player"], "Campeón"), (runner_name, "Subcampeón")]
    for n in semi_losers:
        ff_list.append((n, "Semifinalista"))
    out["final_four"] = [{"pos": i + 1, "team": n, "set_code": name_to_team[n]["code"],
                          "set": name_to_team[n]["set"], "tier": t,
                          "match_wins": team_record[n]["mw"],
                          "game_record": "%d-%d" % (team_record[n]["gw"], team_record[n]["gl"])}
                         for i, (n, t) in enumerate(ff_list)]
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    json.dump(out, open(OUT_JSON, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # ---- MD ----
    L = []
    def w(s=""): L.append(s)
    w("# Torneo swiss48 — doble eliminación con recuperación (oficial)")
    w()
    w("- **Semilla:** %d" % seed)
    w("- **Formato:** %s" % out["format"])
    w("- **Equipos:** %d (1 instancia de cada uno de los %d sets)" % (len(teams), len(order)))
    w("- **Partidas (matches):** %d" % len(all_matches))
    w("- **Games:** %d" % sum(len(m["games"]) for m in all_matches))
    w("- **Campeón:** %s (%s)" % (champion_team["player"], champion_team["code"]))
    w()
    w("## Fases")
    w()
    w("| Fase | Equipos | Partidos |")
    w("|---|---|---|")
    w("| Superior R1 | 48 → 24 | %d |" % len(upper_rounds["SR1"]))
    w("| Superior R2 | 24 → 12 | %d |" % len(upper_rounds["SR2"]))
    w("| Superior R3 | 12 → 6 | %d |" % len(upper_rounds["SR3"]))
    w("| Superior R4 | 6 → 3 | %d |" % len(upper_rounds["SR4"]))
    w("| Recuperación | 45 → 1 | %d |" % len(recovery_matches))
    w("| Final Four | 4 → 1 | %d |" % len(finalfour_matches))
    w("| **Total** | | **%d** |" % len(all_matches))
    w()
    w("## Ruta superior — resultados")
    w()
    for lbl in upper_round_labels:
        w("### %s" % lbl)
        w()
        for m in upper_rounds[lbl]:
            w("- Match %d: %s vs %s → **%s** (%d-%d)" % (m["id"], m["a"]["name"], m["b"]["name"], m["winner"], m["score"][0], m["score"][1]))
        w()
    w("### Supervivientes de la ruta superior (Final Four)")
    w()
    for t in upper_survivors:
        w("- %s (%s)" % (t["player"], t["code"]))
    w()
    w("## Recuperación")
    w()
    w("- Equipos que entraron: %d (perdedores de la ruta superior)" % (len(recovery_matches) + 1))
    w("- Partidos jugados: %d → 1 superviviente" % len(recovery_matches))
    w("- Superviviente: **%s (%s)**" % (recovery_champion_team["player"], recovery_champion_team["code"]))
    w()
    w("### Partidos de recuperación")
    w()
    for m in recovery_matches:
        w("- Match %d: %s vs %s → **%s** (%d-%d)" % (m["id"], m["a"]["name"], m["b"]["name"], m["winner"], m["score"][0], m["score"][1]))
    w()
    w("## Final Four")
    w()
    for m in finalfour_matches:
        w("- Match %d (%s): %s vs %s → **%s** (%d-%d)" % (m["id"], m["round"], m["a"]["name"], m["b"]["name"], m["winner"], m["score"][0], m["score"][1]))
    w()
    w("## 4 posiciones finales (Final Four)")
    w()
    w("| Pos | Equipo | Set (código) | Tier | Match wins | Game record |")
    w("|---|---|---|---|---|---|")
    for e in out["final_four"]:
        w("| %d | %s | %s (%s) | %s | %d | %s |" % (e["pos"], e["team"], e["set"], e["set_code"], e["tier"], e["match_wins"], e["game_record"]))
    w()
    w("## Winrate por set (partidas/matches)")
    w()
    w("| # | Código | Set | PJ | PG | Winrate | Games W-L | Game WR |")
    w("|---|---|---|---|---|---|---|---|")
    rows = []
    for code in order:
        s = set_stats[code]
        wr = (s["won"] / s["played"] * 100) if s["played"] else 0
        gwr = (s["gwon"] / s["gplayed"] * 100) if s["gplayed"] else 0
        rows.append((code, worlds[code]["set"], s["played"], s["won"], wr, s["gwon"], s["gplayed"] - s["gwon"], gwr))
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
        wr = (s["won"] / s["played"] * 100) if s["played"] else 0
        w("| %s (%s) | %d | %d | %.1f%% |" % (c, NAME[c], s["played"], s["won"], wr))
    w()

    open(OUT_MD, "w", encoding="utf-8").write("\n".join(L))
    print("matches", len(all_matches), "games", sum(len(m["games"]) for m in all_matches))
    print("recovery matches", len(recovery_matches))
    print("champion:", champion_team["player"], champion_team["code"])
    print("written", OUT_MD)


if __name__ == "__main__":
    main()
