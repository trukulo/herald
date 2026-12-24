# -*- coding: utf-8 -*-
"""Torneo de 4096 equipos con sets combinados.

Cada equipo pertenece a uno de los 48 sets (azar uniforme). Cada equipo recibe
una coleccion unica: por color se muestrean 8 criaturas + 4 hechizos del pool
legal de su set (RNG determinista). Dos equipos del mismo set nunca comparten
coleccion completa.

Eliminacion directa, Bo3. Vetos:
- Game 1: sin veto.
- Game 2: veto 1 de cada jugador.
- Game 3: veto 2, distinto al veto 1 del mismo jugador.

Salidas:
- data/war/worlds_4096.json
- TORNEO-4096.md
- campeones.json  (mejor equipo de cada set con su listado de cartas)
"""
import json, os, random, sys, collections as C

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "war"))
import sim_tournament as E
import build_collections as B

COLORS = E.COLORS
NAME = E.NAME
NTEAMS = 4096
RECORD_CACHE = {}


def set_records(code):
    if code in RECORD_CACHE:
        return RECORD_CACHE[code]
    raw = json.load(open(os.path.join(B.CACHE, code + ".json"), encoding="utf-8"))
    B._CURRENT_CODE = code
    cards = B.legal(raw)
    by_colour = {c: [x for x in cards if x["colors"][0] == c] for c in COLORS}
    recs = {c: [B.record(x) for x in by_colour[c]] for c in COLORS}
    RECORD_CACHE[code] = recs
    return recs


def make_collection(records, rng):
    packs = {}
    sig = []
    for col in COLORS:
        cre = [r for r in records[col] if "Creature" in r["type"]]
        spl = [r for r in records[col] if "Creature" not in r["type"]]
        chosen_cre = rng.sample(cre, min(8, len(cre)))
        chosen_spl = rng.sample(spl, min(4, len(spl)))
        pack = {"colour": col, "creatures": chosen_cre, "spells": chosen_spl,
                "lands": 8, "size": len(chosen_cre) + len(chosen_spl) + 8}
        pack["stats"] = B.pack_stats(pack)
        packs[col] = pack
        sig.append(tuple(sorted(r["name"] for r in chosen_cre + chosen_spl)))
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
    return packs, pairs, power, tuple(sig)


def build_teams(seed, set_list):
    teams = []
    seen = set()
    for uid in range(1, NTEAMS + 1):
        attempt = 0
        while True:
            rng = random.Random(seed * 1000003 + uid * 1013 + attempt * 7919)
            s = set_list[rng.randrange(len(set_list))]
            code, set_name = s["code"], s["set"]
            recs = set_records(code)
            packs, pairs, power, sig = make_collection(recs, rng)
            key = (code, sig)
            if key not in seen:
                seen.add(key)
                break
            attempt += 1
        teams.append({
            "uid": uid,
            "code": code,
            "world": "%s_%d" % (code, uid),
            "set": set_name,
            "player": "%s #%d" % (set_name, uid),
            "packs": packs,
            "pairs": pairs,
            "power": power,
            "legal": sum(len(recs[c]) for c in COLORS),
            "tagline": "",
            "avatar": "",
        })
        if uid % 512 == 0:
            print("teams", uid, flush=True)
    return teams


def main():
    seed = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--seed=")), 41)
    out_json = os.path.join(ROOT, "data", "war", "worlds_4096.json")
    out_md = os.path.join(ROOT, "TORNEO-4096.md")
    out_champ = os.path.join(ROOT, "campeones.json")

    coll = json.load(open(os.path.join(ROOT, "data", "war", "collections.json"), encoding="utf-8"))
    set_list = [{"code": s["code"], "set": s["set"]} for s in coll["sets"]]
    assert set_list

    rng = random.Random(seed)
    teams = build_teams(seed, set_list)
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
            nxt.append(wa if m["winner"] == wa["player"] else wb)
        current = nxt
        round_idx += 1
        print("round", label, "matches", len(all_matches), flush=True)

    champion = current[0]

    team_record = {t["uid"]: {"mw": 0, "gw": 0, "gl": 0} for t in teams}
    name_to_team = {t["player"]: t for t in teams}
    color_stats = {c: {"played": 0, "won": 0} for c in COLORS}
    for m in all_matches:
        ua, ub = m["a_uid"], m["b_uid"]
        for g in m["games"]:
            ga, gb, gw = g["a"]["name"], g["b"]["name"], g["winner"]
            if gw == ga:
                team_record[ua]["gw"] += 1; team_record[ub]["gl"] += 1
            else:
                team_record[ub]["gw"] += 1; team_record[ua]["gl"] += 1
            for side in (g["a"], g["b"]):
                for ch in side["pair"]:
                    color_stats[ch]["played"] += 1
                    if gw == side["name"]:
                        color_stats[ch]["won"] += 1
        if m["winner"] == m["a"]["name"]:
            team_record[ua]["mw"] += 1
        else:
            team_record[ub]["mw"] += 1

    def tkey(uid):
        r = team_record[uid]
        return (r["mw"], r["gw"] - r["gl"], r["gw"], name_to_team_by_uid[uid]["power"])

    name_to_team_by_uid = {t["uid"]: t for t in teams}

    best_by_set = {}
    for t in teams:
        cur = best_by_set.get(t["code"])
        if cur is None or tkey(t["uid"]) > tkey(cur["uid"]):
            best_by_set[t["code"]] = t

    rounds_matches = C.OrderedDict()
    for m in all_matches:
        rounds_matches.setdefault(m["round"], []).append(m)
    order = sorted(rounds_matches.keys(), key=lambda x: int(x[1:]))
    final_m = rounds_matches[order[-1]][0]
    champ_name = final_m["winner"]
    runner_name = final_m["b"]["name"] if champ_name == final_m["a"]["name"] else final_m["a"]["name"]
    champ_team = name_to_team[champ_name]
    runner_team = name_to_team[runner_name]

    # campeones.json
    champs = []
    for code in sorted(best_by_set, key=lambda c: best_by_set[c]["set"]):
        t = best_by_set[code]
        r = team_record[t["uid"]]
        champs.append({
            "set": t["set"],
            "code": code,
            "equipo": t["player"],
            "power": t["power"],
            "match_wins": r["mw"],
            "game_record": "%d-%d" % (r["gw"], r["gl"]),
            "packs": {
                c: {
                    "creatures": [{"name": x["name"], "cmc": x["cmc"],
                                   "pt": x.get("pt", ""), "type": x["type"]}
                                  for x in t["packs"][c]["creatures"]],
                    "spells": [{"name": x["name"], "cmc": x["cmc"],
                                "type": x["type"]}
                               for x in t["packs"][c]["spells"]],
                } for c in COLORS
            },
        })
    def _gd(c):
        w, l = c["game_record"].split("-")
        return int(w) - int(l)
    champs.sort(key=lambda x: (x["match_wins"], _gd(x), x["power"]), reverse=True)
    for i, c in enumerate(champs, 1):
        c["rank"] = i
    json.dump({"torneo": "Torneo de 4096 equipos (sets combinados)",
               "seed": seed, "total_sets": len(champs), "campeones": champs},
              open(out_champ, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    out = {
        "seed": seed,
        "format": "%d equipos con sets combinados; eliminacion directa, Bo3; veto solo game 2/3 y sin repetir" % NTEAMS,
        "teams": len(teams),
        "champion": champ_name,
        "champion_code": champ_team["code"],
        "runner_up": runner_name,
        "runner_up_code": runner_team["code"],
        "rounds": [{"label": rl, "matches": len(rounds_matches[rl])} for rl in order],
        "champion_deck": champ_team["packs"],
        "runner_up_deck": runner_team["packs"],
        "color_stats": color_stats,
        "all_matches": all_matches,
    }
    json.dump(out, open(out_json, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    L = []
    def w(s=""):
        L.append(s)
    w("# Torneo 4096 — sets combinados")
    w()
    w("- **Semilla:** %d" % seed)
    w("- **Equipos:** %d" % len(teams))
    w("- **Sets:** %d" % len(set_list))
    w("- **Formato:** %s" % out["format"])
    w("- **Partidas:** %d" % len(all_matches))
    w("- **Games:** %d" % sum(len(m["games"]) for m in all_matches))
    w("- **Campeón:** %s (power %.2f)" % (champ_name, champ_team["power"]))
    w("- **Subcampeón:** %s (power %.2f)" % (runner_name, runner_team["power"]))
    w()
    w("## Final")
    w()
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
    w("## Mejor equipo por set (%d sets)" % len(champs))
    w()
    w("| Rank | Set | Equipo | Power | Match wins | Games |")
    w("|---|---|---|---|---|---|")
    for c in champs:
        w("| %d | %s | %s | %.2f | %d | %s |" % (c["rank"], c["set"], c["equipo"],
                                                 c["power"], c["match_wins"], c["game_record"]))
    w()
    w("## Rondas")
    w()
    w("| Ronda | Equipos al inicio | Matches |")
    w("|---|---|---|")
    tc = NTEAMS
    for rl in order:
        w("| %s | %d | %d |" % (rl, tc, len(rounds_matches[rl])))
        tc //= 2
    w()
    w("> Listado completo de cartas por set: `campeones.json`.")
    open(out_md, "w", encoding="utf-8").write("\n".join(L))

    # export importable para la web de Herald (formato de coleccion)
    def export_deck(team, label, fn):
        packs = {}
        for c in COLORS:
            pack = team["packs"][c]
            packs[c] = [x["name"] for x in pack["creatures"] + pack["spells"]]
        json.dump({"name": label, "set": team["code"].lower(), "lang": "es", "packs": packs},
                  open(os.path.join(ROOT, fn), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    export_deck(champ_team, champ_name + " (Campeón 4096)", "TORNEO-4096-campeon.json")
    export_deck(runner_team, runner_name + " (Subcampeón 4096)", "TORNEO-4096-subcampeon.json")

    print("champion:", champ_name, "power", champ_team["power"])
    print("runner_up:", runner_name, "power", runner_team["power"])
    print("matches", len(all_matches), "games", sum(len(m["games"]) for m in all_matches))
    print("written", out_json, out_md, out_champ)


if __name__ == "__main__":
    main()
