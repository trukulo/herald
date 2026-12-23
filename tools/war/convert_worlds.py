# -*- coding: utf-8 -*-
"""Convert the real engine results in data/war/worlds.json to the old format.

Keeps the old metadata (seed, format, cast, worlds, cards) and rebuilds the
matches, games, logs, scripts, rounds, standings and playoffs from the engine
output.  The engine wrote set names, 0-based ids, a/b winners and simplified
script lines.  The site and the video renderer expect player names, 1-based
ids, SF/F round labels, "Game N." script lines and "Game N goes to X" lines.

Veto rule: game 1 has no veto.  The vetoes are announced and used only for
games 2 and 3 (game 3 only when needed, best of three).

Usage: python tools/war/convert_worlds.py
"""
import copy
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORLDS = os.path.join(ROOT, "data", "war", "worlds.json")
COLL = os.path.join(ROOT, "data", "war", "collections.json")
COLL_JS = os.path.join(ROOT, "data", "war", "collections_js.json")
RESULTS = os.path.join(ROOT, "data", "war", "results.json")
TEMP = "C:/Users/Usuario/AppData/Local/Temp"
OLD_BACKUP = os.path.join(TEMP, "worlds_old_backup.json")
NEW_BACKUP = os.path.join(TEMP, "worlds_new_engine_raw.json")

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_collections as bc


def rna_collection():
    """Build the old-format RNA collection from the Scryfall cache."""
    import build_collections as bc
    raw = json.load(open(os.path.join(ROOT, "effectcraft", "cache", "rna.json"),
                         encoding="utf-8"))
    cards = bc.legal(raw)
    by_colour = {c: [x for x in cards if x["colors"][0] == c] for c in COLORS}
    packs = {}
    for col in COLORS:
        pool = [bc.record(c) for c in by_colour[col]]
        creatures = bc.pick_creatures([r for r in pool if "Creature" in r["type"]])
        spells = bc.pick_spells([r for r in pool if "Creature" not in r["type"]])
        pack = {"colour": col, "creatures": creatures, "spells": spells,
                "lands": 8, "size": len(creatures) + len(spells) + 8}
        pack["stats"] = bc.pack_stats(pack)
        packs[col] = pack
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
    return {
        "packs": packs, "pairs": pairs, "legal": len(cards),
        "power": round(sum(packs[c]["stats"]["power"] for c in COLORS) / 5, 2),
    }


def js_packs(cards_js):
    """Old-format packs built from the exact card pool used by the engine."""
    packs = {}
    for col in COLORS:
        creatures, spells = [], []
        for c in cards_js[col]:
            if c.get("land") or c.get("basic"):
                continue
            typ = c.get("type", "")
            orc = c.get("oracle", "") or ""
            fake = {"type_line": typ, "oracle_text": orc,
                    "rarity": c.get("rarity"), "cmc": c.get("cmc") or 0,
                    "power": c.get("pow"), "toughness": c.get("tou")}
            sc = bc.score(fake)
            rec = {
                "name": c["name"], "type": typ,
                "cmc": c.get("cmc") or 0,
                "pt": ("%s/%s" % (c["pow"], c["tou"])
                       if c.get("pow") is not None and c.get("tou") is not None else ""),
                "rarity": c.get("rarity"), "role": bc.role(fake),
                "dead": bc._lint_card(fake),
                "text": orc.replace("\n", " "), "img": c.get("img", ""),
                "score": round(sc, 2),
                "stars": bc.star(sc, "creature" if "Creature" in typ else "spell"),
            }
            if "Creature" in typ:
                creatures.append(rec)
            else:
                spells.append(rec)
        pack = {"colour": col, "creatures": creatures, "spells": spells,
                "lands": 8, "size": len(creatures) + len(spells) + 8}
        pack["stats"] = bc.pack_stats(pack)
        packs[col] = pack
    return packs


def pair_for(veto):
    """Two-colour pair used by the engine: first two colours not vetoed."""
    pa = "".join([c for c in COLORS if c != veto["b"]][:2])
    pb = "".join([c for c in COLORS if c != veto["a"]][:2])
    return pa, pb


def img_maps(old_cards, coll_js):
    cards = dict(old_cards)
    pt = {}
    card_set = {}
    for code in coll_js:
        for col in coll_js[code]:
            for c in coll_js[code][col]:
                name = c.get("name", "")
                if name:
                    card_set[name] = code
                    if c.get("img"):
                        cards[name] = c["img"]
                    if c.get("pow") is not None and c.get("tou") is not None:
                        pt[name] = "%s/%s" % (c["pow"], c["tou"])
    return cards, pt, card_set


def token_owner(seg, card):
    """Owner of a token that only appears in an attack line."""
    pat = re.compile(r"(?:^|[,.\s])" + re.escape(card) + r"(?:$|[,.\s])")
    found = None
    for s in seg or []:
        mm = re.match(r"^(Player|AI) attacks with (.+)\.$", s.get("text", ""))
        if mm and pat.search(mm.group(2)):
            found = "a" if mm.group(1) == "Player" else "b"
    return found


def convert_log(g, A, B, cards, pt_map, card_set, code_a, code_b, seg=None):
    """Old-format event list with player names and richer attack events."""
    out = []
    land_n = {"a": 0, "b": 0}
    active = {"a": [], "b": []}
    owner = {}
    life = {"a": 20, "b": 20}
    log = g.get("log") or []
    i = 0
    def norm_side(v):
        return "a" if v in ("a", "A") else ("b" if v in ("b", "B") else None)

    while i < len(log):
        e = log[i]
        k = e["k"]
        side = norm_side(e.get("who"))
        who = A if side == "a" else (B if side == "b" else e.get("who"))
        t = e.get("t", 0)
        if k == "land":
            land_n[side] += 1
            out.append({"k": "land", "who": who, "n": land_n[side], "t": t})
        elif k == "creature":
            card = e.get("card", "")
            active[side].append(card)
            owner[card] = side
            out.append({"k": "creature", "who": who, "card": card,
                        "pt": pt_map.get(card, ""),
                        "img": e.get("img") or cards.get(card, ""), "t": t})
        elif k == "burn":
            card = e.get("card", "")
            out.append({"k": "burn", "who": who, "card": card,
                        "img": e.get("img") or cards.get(card, ""),
                        "dmg": 0, "t": t})
        elif k == "attack":
            dmg = 0
            if i + 1 < len(log) and log[i + 1].get("k") == "hit" \
                    and norm_side(log[i + 1].get("who")) == side:
                dmg = log[i + 1].get("dmg", 0)
                i += 1
            foe = "b" if side == "a" else "a"
            life[foe] = max(0, life[foe] - dmg)
            out.append({"k": "attack", "who": who, "dmg": dmg,
                        "life": life[foe], "n": e.get("n", 1), "t": t})
        elif k == "hit":
            # Already merged into the attack event above when possible.
            pass
        elif k == "die":
            card = e.get("card", "")
            side_owner = None
            if card in active["a"]:
                active["a"].remove(card)
                side_owner = "a"
            elif card in active["b"]:
                active["b"].remove(card)
                side_owner = "b"
            elif card in owner:
                side_owner = owner[card]
            else:
                cs = card_set.get(card)
                side_owner = "a" if cs == code_a else ("b" if cs == code_b else None)
                if side_owner is None:
                    side_owner = token_owner(seg, card)
            wname = A if side_owner == "a" else (B if side_owner == "b" else who)
            out.append({"k": "die", "who": wname, "card": card,
                        "img": e.get("img") or cards.get(card, ""), "t": t})
        i += 1
    return out


def split_script(m):
    starts = [i for i, s in enumerate(m["script"])
              if re.match(r"^Game \d+ begins\.$", s.get("text", ""))]
    if len(starts) != len(m["games"]):
        raise RuntimeError("match %s: %d script games vs %d games"
                           % (m["id"], len(starts), len(m["games"])))
    starts.append(len(m["script"]))
    return [m["script"][starts[i]:starts[i + 1]] for i in range(len(m["games"]))]


def convert_script(m, mid, rid, A, B, setA, setB, pa, pb, games, cards, pt_map,
                   card_set, code_a, code_b):
    script = []
    veto = m["veto"]

    def say(who, text, sfx="", big=False, life=(20, 20), board=(0, 0), ev=None):
        row = {"who": who, "t": len(script), "text": text,
               "sfx": sfx or "", "big": bool(big),
               "life": [life[0], life[1]], "board": [board[0], board[1]]}
        if ev:
            row["ev"] = {"k": ev.get("k", ""), "who": ev.get("who", ""),
                         "card": ev.get("card", ""), "img": ev.get("img", ""),
                         "target": ev.get("target", ""),
                         "timg": ev.get("timg", ""), "dmg": ev.get("dmg", 0)}
        script.append(row)

    stage = {"SF": "the semi-final", "F": "the final"}.get(
        rid, "round %s" % rid)
    say("Marta", "Welcome to War of the Worlds. I am Marta Vale.",
        "crowd", True)
    say("Chad", "And I am Chad Okafor. %s brings %s against %s with %s. "
                "This is %s, best of three." % (A, setA, B, setB, stage),
        "", True)

    segs = split_script(m)
    for gi, g in enumerate(games):
        # Vetoes only for games 2 and 3.  Game 1 has no veto.
        if gi >= 1:
            lead = "The vetoes are in." if gi == 1 else "The vetoes for game %d." % (gi + 1)
            say("Marta", "%s %s bans the %s pack of %s."
                % (lead, A, COLOR_NAME[veto["a"]], B), "zap")
            say("Chad", "And %s bans the %s pack of %s. Both decks are locked."
                % (B, COLOR_NAME[veto["b"]], A), "zap")
        say("Marta", "Game %d. %s on %s, %s on %s."
            % (gi + 1, A, pa, B, pb), "", True)

        seg = segs[gi]
        log = g.get("log") or []
        lands = [e for e in log if e["k"] == "land"]
        casts = [e for e in log if e["k"] in ("creature", "burn")]
        attacks = [e for e in log if e["k"] == "attack"]
        dies = [e for e in log if e["k"] == "die"]
        li = ci = ai = di = 0
        active = {"a": [], "b": []}
        life = [20, 20]

        for k, s in enumerate(seg):
            txt = s.get("text", "")
            if re.match(r"^Game \d+ begins\.$", txt):
                continue
            if re.match(r"^Turn \d+\.$", txt):
                say(s.get("who", "Marta"), txt, "", s.get("big", False),
                    life, (len(active["a"]), len(active["b"])))
                continue

            mm = re.match(r"^(Player|AI) plays (.+)\.$", txt)
            if mm:
                side = "a" if mm.group(1) == "Player" else "b"
                name = A if side == "a" else B
                li += 1
                say(s.get("who", "Marta"), "%s plays %s." % (name, mm.group(2)),
                    s.get("sfx") or "", s.get("big", False), life,
                    (len(active["a"]), len(active["b"])),
                    {"k": "land", "who": name})
                continue

            mm = re.match(r"^(Player|AI) casts (.+)\.$", txt)
            if mm:
                side = "a" if mm.group(1) == "Player" else "b"
                name = A if side == "a" else B
                ev = casts[ci] if ci < len(casts) else {}
                ci += 1
                card = ev.get("card") or mm.group(2)
                img = ev.get("img") or cards.get(card, "")
                kind = ev.get("k", "creature")
                if kind == "burn":
                    evrow = {"k": "burn", "who": name, "card": card, "img": img}
                else:
                    active[side].append(card)
                    evrow = {"k": "creature", "who": name, "card": card, "img": img}
                say(s.get("who", "Marta"), "%s casts %s." % (name, card),
                    s.get("sfx") or "cast", s.get("big", False), life,
                    (len(active["a"]), len(active["b"])), evrow)
                continue

            mm = re.match(r"^(Player|AI) attacks with (.+)\.$", txt)
            if mm:
                side = "a" if mm.group(1) == "Player" else "b"
                name = A if side == "a" else B
                # Look ahead for this attack's damage line.
                dmg = 0
                for nxt in seg[k + 1:]:
                    nt = nxt.get("text", "")
                    if re.match(r"^Turn \d+\.$", nt) or re.match(r"^Game \d+", nt) \
                            or re.match(r"^(Player|AI) attacks with ", nt):
                        break
                    dm = re.match(r"^(Player|AI) deals (\d+) damage\.$", nt)
                    if dm and dm.group(1) == mm.group(1):
                        dmg = int(dm.group(2))
                        break
                ai += 1
                say(s.get("who", "Marta"), "%s attacks with %s."
                    % (name, mm.group(2)), s.get("sfx") or "hit",
                    s.get("big", False), life,
                    (len(active["a"]), len(active["b"])),
                    {"k": "attack", "who": name, "dmg": dmg})
                continue

            mm = re.match(r"^(Player|AI) deals (\d+) damage\.$", txt)
            if mm:
                side = "a" if mm.group(1) == "Player" else "b"
                name = A if side == "a" else B
                dmg = int(mm.group(2))
                if side == "a":
                    life[1] = max(0, life[1] - dmg)
                else:
                    life[0] = max(0, life[0] - dmg)
                say(s.get("who", "Marta"), "%s deals %d damage." % (name, dmg),
                    s.get("sfx") or "hit", bool(s.get("big")) or dmg >= 5,
                    life, (len(active["a"]), len(active["b"])))
                continue

            mm = re.match(r"^(.+) dies\.$", txt)
            if mm:
                card = mm.group(1)
                ev = dies[di] if di < len(dies) else {}
                di += 1
                owner = None
                if card in active["a"]:
                    active["a"].remove(card)
                    owner = "a"
                elif card in active["b"]:
                    active["b"].remove(card)
                    owner = "b"
                else:
                    cs = card_set.get(card)
                    owner = "a" if cs == code_a else ("b" if cs == code_b else None)
                    if owner is None:
                        owner = token_owner(seg, card) or "a"
                name = A if owner == "a" else B
                say(s.get("who", "Marta"), "%s dies." % card,
                    s.get("sfx") or "crack", s.get("big", False), life,
                    (len(active["a"]), len(active["b"])),
                    {"k": "die", "who": name, "card": card,
                     "img": ev.get("img") or cards.get(card, "")})
                continue

            mm = re.match(r"^(Player|AI|Draw) wins the game\.$", txt)
            if mm:
                win_side = g["winner"]
                if win_side == "a":
                    wname = A
                elif win_side == "b":
                    wname = B
                else:
                    wname = "Draw"
                finals = [g["a"]["life"], g["b"]["life"]]
                board = (len(active["a"]), len(active["b"]))
                won_a = sum(1 for gg in games[:gi + 1] if gg["winner"] == "a")
                won_b = sum(1 for gg in games[:gi + 1] if gg["winner"] == "b")
                decided = max(won_a, won_b) >= 2
                if win_side == "draw":
                    say("Marta", "It is a draw. Nobody takes this one.",
                        "win", True, finals, board)
                elif decided:
                    say("Marta", "That is lethal! %s takes the game, and the match!"
                        % wname, "win", True, finals, board)
                else:
                    wline = ("%s wins it!" if gi % 2 == 0
                             else "It is over. %s with the win.") % wname
                    say("Marta", wline, "win", True, finals, board)
                if win_side == "draw":
                    gline = ("Game %d ends in a draw. Final life: %s %d, %s %d."
                             % (gi + 1, A, finals[0], B, finals[1]))
                else:
                    gline = ("Game %d goes to %s. Final life: %s %d, %s %d."
                             % (gi + 1, wname, A, finals[0], B, finals[1]))
                say("Chad", gline, "", False, finals, board)
                continue

            raise RuntimeError("match %s game %d: unknown script line %r"
                               % (mid, gi + 1, txt))

    mwin = A if m["winner"] == "a" else B
    w_games = m["score"][0] if m["winner"] == "a" else m["score"][1]
    l_games = m["score"][1] if m["winner"] == "a" else m["score"][0]
    say("Marta", "The match goes to %s, %d games to %d."
        % (mwin, w_games, l_games), "win", True)
    say("Chad", ["That is how you play a best of three.",
                 "See you in the next round.",
                 "Somebody call a judge. That was a beating."][mid % 3], "", False)
    return script


def main():
    old = json.load(open(OLD_BACKUP, encoding="utf-8"))
    if not os.path.exists(NEW_BACKUP):
        shutil.copyfile(WORLDS, NEW_BACKUP)
    raw_new = json.load(open(NEW_BACKUP, encoding="utf-8"))
    if "players" not in raw_new or "worlds" in raw_new:
        raise RuntimeError("engine backup is not the new format")
    coll_backup = os.path.join(TEMP, "collections_old_backup.json")
    if not os.path.exists(coll_backup):
        shutil.copyfile(COLL, coll_backup)

    coll = json.load(open(coll_backup, encoding="utf-8"))
    # Card names in collections_js.json are ASCII; ignore the one legacy dash
    # byte so card types and rules text stay readable in the site and video.
    coll_js = json.load(open(COLL_JS, encoding="utf-8", errors="replace"))
    cards, pt_map, card_set = img_maps(old["cards"], coll_js)

    # --- worlds metadata: old entries, with rav replaced by rna (Jace) ---
    rna = rna_collection()
    old_worlds = {w["code"]: copy.deepcopy(w) for w in old["worlds"]}
    rna_world = copy.deepcopy(old_worlds["rav"])
    rna_world.update({"code": "rna", "set": "Ravnica Allegiance",
                      "player": "Jace", "power": rna["power"],
                      "best_pair": rna["pairs"][0]["key"],
                      "legal": rna["legal"]})
    old_worlds["rna"] = rna_world
    worlds_meta = []
    for w in old["worlds"]:
        if w["code"] == "rav":
            worlds_meta.append(rna_world)
        else:
            worlds_meta.append(old_worlds[w["code"]])
    player_of = {w["code"]: w["player"] for w in worlds_meta}
    set_of = {w["code"]: w["set"] for w in worlds_meta}
    world_power = {w["code"]: w["power"] for w in worlds_meta}

    # --- convert matches ---
    matches = []
    for m in raw_new["matches"]:
        mid = m["id"] + 1
        rid = {6: "SF", 7: "F"}.get(m["round"], m["round"])
        code_a, code_b = m["a"]["world"], m["b"]["world"]
        A, B = player_of[code_a], player_of[code_b]
        pa, pb = pair_for(m["veto"])
        games = []
        raw_segs = split_script(m)
        for gi, g in enumerate(m["games"]):
            gw = {"a": A, "b": B}.get(g["winner"], "Draw")
            games.append({
                "id": "%d.%d" % (mid, gi + 1),
                "winner": gw,
                "why": "life" if g["winner"] in ("a", "b") else "draw",
                "a": {"name": A, "pair": pa, "world": code_a,
                      "life": g["a"]["life"]},
                "b": {"name": B, "pair": pb, "world": code_b,
                      "life": g["b"]["life"]},
                "turns": g["turns"],
                "log": convert_log(g, A, B, cards, pt_map, card_set,
                                   code_a, code_b, raw_segs[gi]),
                "round": rid,
            })
        script = convert_script(m, mid, rid, A, B, set_of[code_a], set_of[code_b],
                                pa, pb, m["games"], cards, pt_map,
                                card_set, code_a, code_b)
        last = games[-1]
        matches.append({
            "id": mid,
            "round": rid,
            "winner": A if m["winner"] == "a" else B,
            "score": list(m["score"]),
            "a": {"name": A, "world": code_a, "pair": pa,
                  "life": last["a"]["life"]},
            "b": {"name": B, "world": code_b, "pair": pb,
                  "life": last["b"]["life"]},
            "veto": dict(m["veto"]),
            "games": games,
            "script": script,
        })

    rounds = []
    for r in range(1, 6):
        ids = [mm["id"] for mm in matches if mm["round"] == r]
        rounds.append({"n": r, "matches": ids})
    semis = [mm["id"] for mm in matches if mm["round"] == "SF"]
    final = [mm["id"] for mm in matches if mm["round"] == "F"]
    standings = []
    for p in raw_new["players"]:
        code = p["code"]
        standings.append({
            "code": code, "player": player_of[code], "set": set_of[code],
            "points": float(p["score"]), "power": world_power[code],
        })
    standings.sort(key=lambda r: (-r["points"], -r["power"]))
    champion = player_of[raw_new["champion"]]

    out = {
        "seed": old["seed"],
        "format": old["format"],
        "cast": old["cast"],
        "worlds": worlds_meta,
        "rounds": rounds,
        "matches": matches,
        "standings": standings,
        "playoffs": {"semis": semis, "final": final[0]},
        "champion": champion,
        "cards": cards,
    }
    json.dump(out, open(WORLDS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("written", WORLDS, "matches", len(matches), "games",
          sum(len(x["games"]) for x in matches), "champion", champion)

    # --- collections.json: same card pools the engine used, for every set;
    #     rav is replaced by rna (Jace) so the site and renderer find RNA. ---
    packs_by_code = {code: js_packs(coll_js[code]) for code in coll_js}
    sets = []
    for s in coll["sets"]:
        if s["code"] == "rav":
            base = {k: s[k] for k in ("tagline", "avatar", "portrait") if k in s}
            sets.append({
                "code": "rna", "set": "Ravnica Allegiance", "player": "Jace",
                "tagline": base.get("tagline", ""),
                "avatar": base.get("avatar", {}),
                "legal": rna["legal"],
                "portrait": base.get("portrait", "effectcraft/avatars/jace.png"),
                "packs": packs_by_code["rna"], "pairs": rna["pairs"],
                "power": rna["power"],
            })
        else:
            ns = dict(s)
            ns["packs"] = packs_by_code[s["code"]]
            sets.append(ns)
    coll["sets"] = sets
    json.dump(coll, open(COLL, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("updated", COLL, "packs for", len(sets), "sets; rna",
          rna["power"], rna["pairs"][0]["key"], rna["legal"])

    # --- results ledger: matches 1 and 2 follow the new engine results ---
    ledger = {"results": []}
    for mm in matches[:2]:
        ledger["results"].append({
            "id": mm["id"], "round": mm["round"],
            "a": mm["a"]["name"], "b": mm["b"]["name"],
            "winner": mm["winner"], "score": list(mm["score"]),
            "games": [{"n": i, "winner": g["winner"],
                       "a": g["a"]["name"], "a_life": g["a"]["life"],
                       "b": g["b"]["name"], "b_life": g["b"]["life"]}
                      for i, g in enumerate(mm["games"], 1)],
        })
    json.dump(ledger, open(RESULTS, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("written", RESULTS)


if __name__ == "__main__":
    main()
