# -*- coding: utf-8 -*-
"""swiss48 con los campeones del torneo de 4096 equipos.

Toma los 48 mejores equipos por set de campeones.json (salida de
sim_tournament_4096.py, seed 41), reconstruye sus mazos con las cartas
completas de effectcraft/cache/<code>.json y juega el mismo formato swiss48
de sim_tournament_de.py: ruta superior 48->24->12->6->3, recuperacion
45->1 y Final Four (92 partidas Bo3).

Guarda:
- data/war/worlds_swiss48_champs.json : listo para war.html y los videos.
  Mismo formato de emision que data/war/worlds.json:
  worlds (48 mazos completos), matches (92, con script, games y log),
  cards (nombre -> imagen), card_data (ficha completa de cada carta),
  final_four, playoffs, standings, rounds, champion.
- data/war/decks_campeones_4096.json : los 48 mazos completos de los
  campeones de set del 4096.
- TORNEO-swiss48-champs.md : resumen legible.

Uso:
  python tools/war/sim_swiss48_champs.py [--seed=2026]
      [--champions=campeones.json] [--out=...] [--md=...]
"""
import json, os, random, sys, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "war"))
import sim_tournament as E
import sim_tournament_de as D
import build_collections as B

COLORS = E.COLORS
NAME = E.NAME
NTEAMS = 48


def arg(name, default):
    pre = "--" + name + "="
    for a in sys.argv:
        if a.startswith(pre):
            return a[len(pre):]
    return default


def full_records(code):
    """All Herald-legal cards of one set with their full record (img, text...)."""
    raw = json.load(open(os.path.join(B.CACHE, code + ".json"), encoding="utf-8"))
    B._CURRENT_CODE = code
    return {x["name"]: B.record(x) for x in B.legal(raw)}


def make_champion_team(champ, set_info, uid):
    code = champ["code"]
    recs = full_records(code)
    packs = {}
    missing = 0
    for col in COLORS:
        cp = (champ.get("packs") or {}).get(col) or {}
        creatures, spells = [], []
        for x in cp.get("creatures", []):
            if x["name"] in recs:
                creatures.append(recs[x["name"]])
            else:
                missing += 1
        for x in cp.get("spells", []):
            if x["name"] in recs:
                spells.append(recs[x["name"]])
            else:
                missing += 1
        pack = {"colour": col, "creatures": creatures, "spells": spells,
                "lands": 8, "size": len(creatures) + len(spells) + 8}
        pack["stats"] = B.pack_stats(pack)
        packs[col] = pack
    pairs = []
    for i, a in enumerate(COLORS):
        for b in COLORS[i + 1:]:
            pa, pb = packs[a]["stats"], packs[b]["stats"]
            syn = 0.0
            if pa["removal"] + pb["removal"] >= 4:
                syn += 1.2
            if pa["evasion"] + pb["evasion"] >= 4:
                syn += 0.8
            if abs(pa["power"] - pb["power"]) < 6:
                syn += 0.4
            pairs.append({"key": a + b,
                          "strength": round(pa["power"] + pb["power"] + syn, 2)})
    pairs.sort(key=lambda p: -p["strength"])
    power = round(sum(packs[c]["stats"]["power"] for c in COLORS) / 5, 2)
    return {
        "uid": uid,
        "code": code,
        "set": champ.get("set") or set_info.get("set", code),
        "player": champ["equipo"],
        "packs": packs,
        "pairs": pairs,
        "power": power,
        "legal": set_info.get("legal", 0),
        "tagline": set_info.get("tagline", ""),
        "avatar": set_info.get("avatar", {}),
        "portrait": set_info.get("portrait", ""),
        "rec_wins": 0,
        "faced": set(),
        "seed_rank": champ.get("rank"),
        "seed_power": champ.get("power"),
        "seed_match_wins": champ.get("match_wins"),
        "seed_game_record": champ.get("game_record"),
        "_missing": missing,
    }


def play_swiss48(teams, rng, seed):
    """Same bracket as sim_tournament_de.py (swiss48 official)."""
    all_matches = []
    upper_rounds = C.OrderedDict()
    recovery_matches = []
    recovery_pool = []
    mid_holder = [1, seed]
    current = list(teams)

    for label in ["SR1", "SR2", "SR3", "SR4"]:
        nxt, round_matches = [], []
        for i in range(0, len(current), 2):
            wa, wb = current[i], current[i + 1]
            m = E.play_series(wa, wb, rng, mid_holder[0], label, seed)
            m["a_uid"] = wa["uid"]
            m["b_uid"] = wb["uid"]
            all_matches.append(m)
            round_matches.append(m)
            mid_holder[0] += 1
            winner = wa if m["winner"] == wa["player"] else wb
            loser = wb if m["winner"] == wa["player"] else wa
            nxt.append(winner)
            loser["rec_wins"] = 0
            loser["faced"] = set()
            recovery_pool.append(loser)
        upper_rounds[label] = round_matches
        current = nxt
        pm = D.recovery_pass(recovery_pool, rng, mid_holder, "REC", cross=False)
        for m in pm:
            m["round"] = "Rec"
        recovery_matches.extend(pm)
        all_matches.extend(pm)

    upper_survivors = current  # 3 teams

    guard = 0
    while len(recovery_pool) > 1 and guard < 200:
        guard += 1
        pm = D.recovery_pass(recovery_pool, rng, mid_holder, "REC", cross=False)
        if not pm:
            pm = D.recovery_pass(recovery_pool, rng, mid_holder, "REC", cross=True)
        if not pm:
            break
        for m in pm:
            m["round"] = "Rec"
        recovery_matches.extend(pm)
        all_matches.extend(pm)

    recovery_champion = recovery_pool[0] if recovery_pool else None
    ff_teams = list(upper_survivors) + ([recovery_champion] if recovery_champion else [])
    assert len(ff_teams) == 4, "Final Four needs 4 teams, got %d" % len(ff_teams)
    ff_sorted = sorted(ff_teams, key=lambda t: (-t["power"], t["uid"]))
    sf_pairs = [(ff_sorted[0], ff_sorted[3]), (ff_sorted[1], ff_sorted[2])]
    finalfour = []
    sf_winners = []
    for a, b in sf_pairs:
        m = E.play_series(a, b, rng, mid_holder[0], "FF-SF", seed)
        m["a_uid"] = a["uid"]
        m["b_uid"] = b["uid"]
        all_matches.append(m)
        finalfour.append(m)
        mid_holder[0] += 1
        sf_winners.append(a if m["winner"] == a["player"] else b)
    a, b = sf_winners[0], sf_winners[1]
    m = E.play_series(a, b, rng, mid_holder[0], "FF-F", seed)
    m["a_uid"] = a["uid"]
    m["b_uid"] = b["uid"]
    all_matches.append(m)
    finalfour.append(m)
    mid_holder[0] += 1
    champion = a if m["winner"] == a["player"] else b

    return {
        "all_matches": all_matches,
        "upper_rounds": upper_rounds,
        "recovery_matches": recovery_matches,
        "finalfour_matches": finalfour,
        "upper_survivors": upper_survivors,
        "recovery_champion": recovery_champion,
        "champion": champion,
    }


def add_scripts(all_matches, teams, rng):
    """Commentary script for every match, same generator as worlds.json."""
    sets_by_code = {t["code"]: {"set": t["set"], "player": t["player"]} for t in teams}
    E._used_spice.clear()
    E._used_colour.clear()
    for m in all_matches:
        mm = dict(m)
        if mm.get("round") == "FF-SF":
            mm["round"] = "SF"
        elif mm.get("round") == "FF-F":
            mm["round"] = "F"
        m["script"] = E.talk(mm, rng, sets_by_code)
    return sets_by_code


def team_card_records(teams):
    recs = {}
    for t in teams:
        for col in COLORS:
            pack = t["packs"][col]
            for c in pack["creatures"] + pack["spells"]:
                recs[c["name"]] = c
    return recs


CARD_FIELDS = ("name", "type", "cmc", "pt", "text", "img", "role", "rarity", "stars", "score")


def card_data_of(rec):
    return {k: rec.get(k, "") for k in CARD_FIELDS if k in rec}


def main():
    seed = int(arg("seed", "2026"))
    champs_path = arg("champions", os.path.join(ROOT, "campeones.json"))
    if not os.path.isabs(champs_path):
        champs_path = os.path.join(ROOT, champs_path)
    out_json = arg("out", os.path.join(ROOT, "data", "war", "worlds_swiss48_champs.json"))
    out_md = arg("md", os.path.join(ROOT, "TORNEO-swiss48-champs.md"))
    out_decks = arg("decks", os.path.join(ROOT, "data", "war", "decks_campeones_4096.json"))

    champs_doc = json.load(open(champs_path, encoding="utf-8"))
    champs = champs_doc["campeones"]
    coll = json.load(open(os.path.join(ROOT, "data", "war", "collections.json"), encoding="utf-8"))
    sets_by_code_info = {s["code"]: s for s in coll["sets"]}

    teams = []
    uid = 1
    missing_cards = 0
    power_diff = 0
    for c in champs:
        info = sets_by_code_info.get(c["code"])
        if info is None:
            raise RuntimeError("set %s is not in collections.json" % c["code"])
        t = make_champion_team(c, info, uid)
        missing_cards += t.pop("_missing")
        if c.get("power") is not None and abs(float(c["power"]) - t["power"]) > 0.011:
            power_diff += 1
        teams.append(t)
        uid += 1
    assert len(teams) == NTEAMS, "expected %d champion teams, got %d" % (NTEAMS, len(teams))
    print("champion teams: %d | missing cards: %d | power mismatches: %d"
          % (len(teams), missing_cards, power_diff), flush=True)

    # Full deck file (the 48 best teams of each set from the 4096 tournament).
    decks = []
    for t in sorted(teams, key=lambda x: (x["seed_rank"] or 999, x["set"])):
        decks.append({
            "rank_4096": t["seed_rank"],
            "set": t["set"], "code": t["code"], "equipo": t["player"],
            "power": t["power"], "power_4096": t["seed_power"],
            "match_wins_4096": t["seed_match_wins"], "game_record_4096": t["seed_game_record"],
            "pairs": t["pairs"],
            "packs": {col: t["packs"][col] for col in COLORS},
            "deck": {col: [c["name"] for c in t["packs"][col]["creatures"]
                           + t["packs"][col]["spells"]] for col in COLORS},
        })
    json.dump({"torneo": "Torneo de 4096 equipos (sets combinados)",
               "fuente": "campeones.json", "seed": champs_doc.get("seed"),
               "total_sets": len(decks), "equipos": decks},
              open(out_decks, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("written", out_decks, flush=True)

    rng = random.Random(seed)
    rng.shuffle(teams)
    res = play_swiss48(teams, rng, seed)
    all_matches = res["all_matches"]
    upper_rounds = res["upper_rounds"]
    recovery_matches = res["recovery_matches"]
    finalfour = res["finalfour_matches"]
    champion_team = res["champion"]

    add_scripts(all_matches, teams, rng)
    print("matches: %d | games: %d | scripts: %d"
          % (len(all_matches), sum(len(m["games"]) for m in all_matches),
             sum(1 for m in all_matches if m.get("script"))), flush=True)

    # ---- stats (same as sim_tournament_de.py) ----
    set_stats = {t["code"]: {"played": 0, "won": 0, "gplayed": 0, "gwon": 0} for t in teams}
    color_stats = {c: {"played": 0, "won": 0} for c in COLORS}
    for m in all_matches:
        ca, cb = m["a"]["world"], m["b"]["world"]
        na, nb = m["a"]["name"], m["b"]["name"]
        if m["winner"] == na:
            set_stats[ca]["played"] += 1; set_stats[ca]["won"] += 1
            set_stats[cb]["played"] += 1
        else:
            set_stats[cb]["played"] += 1; set_stats[cb]["won"] += 1
            set_stats[ca]["played"] += 1
        for g in m["games"]:
            ga, gb = g["a"]["world"], g["b"]["world"]
            gwa, gwb = g["a"]["name"], g["b"]["name"]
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

    team_record = {t["player"]: {"mw": 0, "ml": 0, "gw": 0, "gl": 0} for t in teams}
    for m in all_matches:
        for g in m["games"]:
            gwa, gwb, gw = g["a"]["name"], g["b"]["name"], g["winner"]
            if gw == gwa:
                team_record[gwa]["gw"] += 1; team_record[gwb]["gl"] += 1
            else:
                team_record[gwb]["gw"] += 1; team_record[gwa]["gl"] += 1
        w = m["winner"]
        l = m["b"]["name"] if m["a"]["name"] == w else m["a"]["name"]
        team_record[w]["mw"] += 1
        team_record[l]["ml"] += 1
    name_to_team = {t["player"]: t for t in teams}

    final_m = finalfour[-1]
    runner_name = final_m["a"]["name"] if final_m["b"]["name"] == champion_team["player"] else final_m["b"]["name"]
    semi_losers = []
    for m in finalfour[:-1]:
        semi_losers.append(m["a"]["name"] if m["winner"] == m["b"]["name"] else m["b"]["name"])
    ff_list = [(champion_team["player"], "Campeon"), (runner_name, "Subcampeon")] + \
              [(n, "Semifinalista") for n in semi_losers]
    final_four = [{
        "pos": i + 1, "team": n, "set_code": name_to_team[n]["code"], "set": name_to_team[n]["set"],
        "tier": tier, "match_wins": team_record[n]["mw"],
        "game_record": "%d-%d" % (team_record[n]["gw"], team_record[n]["gl"]),
    } for i, (n, tier) in enumerate(ff_list)]

    def tkey(n):
        r = team_record[n]
        return (r["mw"], r["gw"] - r["gl"], r["gw"], name_to_team[n]["power"])

    standings = sorted(teams, key=lambda t: (-tkey(t["player"])[0], -tkey(t["player"])[1],
                                             -tkey(t["player"])[2], -t["power"], t["set"]))
    standings_out = [{
        "group": "Swiss48", "code": t["code"], "player": t["player"], "set": t["set"],
        "points": team_record[t["player"]]["mw"], "power": t["power"],
        "match_wins": team_record[t["player"]]["mw"], "match_losses": team_record[t["player"]]["ml"],
        "gw": team_record[t["player"]]["gw"], "gl": team_record[t["player"]]["gl"],
        "seed_rank_4096": t["seed_rank"],
    } for t in standings]

    recs = team_card_records(teams)
    card_data = {n: card_data_of(r) for n, r in recs.items()}
    cards = {n: (r.get("img") or "") for n, r in recs.items()}
    # Any extra card named only in a game log or script event.
    for m in all_matches:
        for g in m["games"]:
            for e in g.get("log") or []:
                n = e.get("card")
                if n and n not in cards:
                    cards[n] = e.get("img") or ""
        for row in m.get("script") or []:
            ev = row.get("ev") or {}
            n = ev.get("card")
            if n and n not in cards:
                cards[n] = ev.get("img") or ""

    worlds_out = []
    for t in sorted(teams, key=lambda x: x["set"]):
        r = team_record[t["player"]]
        worlds_out.append({
            "code": t["code"], "set": t["set"], "player": t["player"],
            "tagline": t["tagline"], "avatar": t["avatar"], "portrait": t["portrait"],
            "power": t["power"], "best_pair": t["pairs"][0]["key"], "legal": t["legal"],
            "banter": E.BANTER.get(t["code"], []),
            "team_4096": {"rank": t["seed_rank"], "power": t["seed_power"],
                          "match_wins": t["seed_match_wins"], "game_record": t["seed_game_record"]},
            "pairs": t["pairs"],
            "packs": {col: t["packs"][col] for col in COLORS},
            "swiss48": {"match_wins": r["mw"], "match_losses": r["ml"],
                        "game_record": "%d-%d" % (r["gw"], r["gl"])},
        })

    rounds_out = [{"n": lbl, "label": lbl, "matches": [m["id"] for m in ms]}
                  for lbl, ms in upper_rounds.items()]
    rounds_out.append({"n": "Rec", "label": "Recovery", "matches": [m["id"] for m in recovery_matches]})
    rounds_out.append({"n": "FF-SF", "label": "Final Four - semifinals",
                       "matches": [m["id"] for m in finalfour[:-1]]})
    rounds_out.append({"n": "FF-F", "label": "Final Four - final",
                       "matches": [m["id"] for m in finalfour[-1:]]})

    out = {
        "name": "swiss48-champs",
        "official": False,
        "seed": seed,
        "format": "swiss48 with the 48 best teams per set of the 4096 tournament: "
                  "upper route 48->24->12->6->3; recovery 45->1; Final Four 4->1 (92 matches)",
        "source_4096": {"file": "data/war/worlds_4096.json", "seed": champs_doc.get("seed"),
                        "teams": 4096, "champions": "campeones.json",
                        "decks": "data/war/decks_campeones_4096.json"},
        "cast": {"play": E.PLAY, "colour": E.COLOR},
        "teams": len(teams),
        "sets": len(teams),
        "champion": champion_team["player"],
        "champion_code": champion_team["code"],
        "upper_rounds": {lbl: [m["id"] for m in ms] for lbl, ms in upper_rounds.items()},
        "recovery_matches": len(recovery_matches),
        "finalfour_matches": len(finalfour),
        "worlds": worlds_out,
        "rounds": rounds_out,
        "playoffs": {"r16": [], "qf": [],
                     "semis": [m["id"] for m in finalfour[:-1]],
                     "final": [m["id"] for m in finalfour[-1:]]},
        "standings": standings_out,
        "final_four": final_four,
        "set_stats": set_stats,
        "color_stats": color_stats,
        "matches": all_matches,
        "cards": cards,
        "card_data": card_data,
    }
    os.makedirs(os.path.dirname(out_json), exist_ok=True)
    json.dump(out, open(out_json, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("written", out_json, flush=True)

    # ---- Markdown summary ----
    L = []
    def w(s=""):
        L.append(s)
    w("# Torneo swiss48 con los campeones del 4096")
    w()
    w("- **Semilla swiss48:** %d" % seed)
    w("- **Equipos:** %d (el mejor equipo de cada set del torneo de 4096, semilla %s)"
      % (len(teams), champs_doc.get("seed")))
    w("- **Mazos:** `data/war/decks_campeones_4096.json` (48 mazos completos)")
    w("- **Emision:** `data/war/worlds_swiss48_champs.json` (guion, partidas, cartas e imagenes)")
    w("- **Formato:** %s" % out["format"])
    w("- **Partidas:** %d" % len(all_matches))
    w("- **Games:** %d" % sum(len(m["games"]) for m in all_matches))
    w("- **Lineas de guion:** %d" % sum(len(m.get("script") or []) for m in all_matches))
    w("- **Campeon:** %s (%s)" % (champion_team["player"], champion_team["code"]))
    w()
    w("## Final Four")
    w()
    for m in finalfour:
        w("- Match %d (%s): %s vs %s -> **%s** (%d-%d)"
          % (m["id"], m["round"], m["a"]["name"], m["b"]["name"], m["winner"],
             m["score"][0], m["score"][1]))
    w()
    w("| Pos | Equipo | Set (codigo) | Tier | Match wins | Game record |")
    w("|---|---|---|---|---|---|")
    for e in final_four:
        w("| %d | %s | %s (%s) | %s | %d | %s |"
          % (e["pos"], e["team"], e["set"], e["set_code"], e["tier"], e["match_wins"], e["game_record"]))
    w()
    w("## Ruta superior")
    w()
    for lbl in ["SR1", "SR2", "SR3", "SR4"]:
        w("### %s" % lbl)
        w()
        for m in upper_rounds[lbl]:
            w("- Match %d: %s vs %s -> **%s** (%d-%d)"
              % (m["id"], m["a"]["name"], m["b"]["name"], m["winner"], m["score"][0], m["score"][1]))
        w()
    w("## Recuperacion")
    w()
    w("- Partidos: %d -> 1 superviviente: **%s (%s)**"
      % (len(recovery_matches), res["recovery_champion"]["player"], res["recovery_champion"]["code"]))
    w()
    w("## Los 48 equipos (mejor equipo de cada set en el 4096)")
    w()
    w("| Set | Equipo | Rank 4096 | Record 4096 | Power | swiss48 W-L | Games |")
    w("|---|---|---|---|---|---|---|")
    for t in sorted(teams, key=lambda x: (x["seed_rank"] or 999, x["set"])):
        r = team_record[t["player"]]
        w("| %s (%s) | %s | %s | %s | %.2f | %d-%d | %d-%d |"
          % (t["set"], t["code"], t["player"], t["seed_rank"], t["seed_game_record"],
             t["power"], r["mw"], r["ml"], r["gw"], r["gl"]))
    w()
    open(out_md, "w", encoding="utf-8").write("\n".join(L))
    print("written", out_md, flush=True)
    print("champion:", champion_team["player"], "(%s)" % champion_team["code"], flush=True)


if __name__ == "__main__":
    main()
