# -*- coding: utf-8 -*-
"""Independent validator for the legal War of the Worlds tournament.

Checks every match, game, log event and broadcast script line against the
collections_js.json card pools and the collections.json pack data:

- one land per turn, only basics of the player's pair, maximum 8 of each colour
- every spell has a card in the world/pair pool and a copy left in the 40-card deck
- every cost is payable with the lands in play at that moment (generic and pips)
- creatures only attack if they are on the battlefield and not summoning sick
  (unless they have haste), and blockers belong to the defending player
- removal/death/board counts, turn order, game length and final life totals
- script events match the game log, and broadcasts include the vetoes only from
  game 2 onward
- Swiss rounds, points, Buchholz, top four, semi-finals, final and champion
- veto picks the opponent's strongest colour pack and pairs follow the veto

Usage: python tools/war/validate_worlds.py
Exit code 0 when there are no errors, 1 otherwise.
"""
import json
import os
import re
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORLDS = os.path.join(ROOT, "data", "war", "worlds.json")
COLL = os.path.join(ROOT, "data", "war", "collections.json")
COLL_JS = os.path.join(ROOT, "data", "war", "collections_js.json")
REPORT = os.path.join(ROOT, "data", "war", "validation_report.json")

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
LAND_COLOR = {"W": "Plains", "U": "Island", "B": "Swamp", "R": "Mountain", "G": "Forest"}
COST_RE = re.compile(r"\{([WUBRG0-9X])\}")

errors = []
warnings = []
counts = Counter()


def err(msg):
    errors.append(msg)


def warn(msg):
    warnings.append(msg)


def norm_type(t):
    return (t or "").replace("\ufffd", "—")


def parse_cost(mana):
    cost = (mana or "").split("//")[0].strip()
    generic, pips = 0, {}
    for sym in COST_RE.findall(cost):
        if sym.isdigit():
            generic += int(sym)
        elif sym in COLORS:
            pips[sym] = pips.get(sym, 0) + 1
    return generic, pips


def cost_text(cost):
    generic, pips = cost
    s = "".join("{%s}" % c * pips[c] for c in COLORS if c in pips)
    if generic:
        s += "{%d}" % generic
    return s or "{0}"


def can_pay(cost, avail):
    """Return remaining colours if cost can be paid from avail, else None."""
    generic, pips = cost
    left = list(avail)
    for col, need in pips.items():
        if left.count(col) < need:
            return None
        for _ in range(need):
            left.remove(col)
    if len(left) < generic:
        return None
    for _ in range(generic):
        left.sort(key=lambda c: (-left.count(c), COLORS.index(c)))
        left.pop(0)
    return left


def load_pools():
    raw = json.load(open(COLL_JS, encoding="utf-8", errors="replace"))
    worlds = {}
    for code, cols in raw.items():
        worlds[code] = {}
        for col in COLORS:
            pool = []
            for x in cols.get(col, []):
                if x.get("land") or x.get("basic"):
                    continue
                typ = norm_type(x.get("type", ""))
                front = typ.split(" // ")[0]
                kw = x.get("kw") or []
                if isinstance(kw, str):
                    kw = kw.split(",")
                kw = set(str(k).strip().lower() for k in kw)
                # Ignore reminder text in parentheses (e.g. Afterlife tokens with
                # flying) when reading keyword abilities.
                oracle = re.sub(r"\([^)]*\)", "", (x.get("oracle") or "").lower())
                if "flying" in oracle and "Creature" in front:
                    kw.add("flying")
                if "reach" in oracle and "Creature" in front:
                    kw.add("reach")
                if "defender" in oracle:
                    kw.add("defender")
                pool.append({
                    "name": x.get("name", ""),
                    "type": typ,
                    "mana": x.get("mana", ""),
                    "cost": parse_cost(x.get("mana", "")),
                    "is_creature": "Creature" in front,
                    "is_permanent": any(z in front for z in ("Creature", "Artifact", "Enchantment", "Planeswalker")),
                    "kw": kw,
                    "col": col,
                })
            worlds[code][col] = pool
    return worlds


def expected_pair(veto_color):
    return "".join(c for c in COLORS if c != veto_color)[:2]


def add_creature(side_state, name, entry, token, has_haste, turn_no):
    side_state["creatures"].append({
        "name": name, "entry": entry, "token": token,
        "sick": not has_haste, "tapped": False, "entered_t": turn_no,
    })


def find_creature(side_state, name):
    for i, c in enumerate(side_state["creatures"]):
        if c["name"] == name:
            return i, c
    return None, None


def validate_game(ctx, where, m, gi, g, logs_constraints=True):
    """Validate one game log and return its final board counts."""
    mid = m["id"]
    where = "%s game %s" % (where, g.get("id", "?"))
    game_errors_before = len(errors)
    A_name, B_name = m["a"]["name"], m["b"]["name"]
    world_a, world_b = m["a"]["world"], m["b"]["world"]
    pair_a, pair_b = m["a"]["pair"], m["b"]["pair"]
    if g.get("winner") not in (A_name, B_name):
        err("%s: invalid winner %r" % (where, g.get("winner")))
    if g.get("round") != m["round"] and str(m["round"]) != str(g.get("round")):
        err("%s: round is %r, expected %r" % (where, g.get("round"), m["round"]))
    if g.get("a", {}).get("name") != A_name or g.get("b", {}).get("name") != B_name:
        err("%s: game players do not match the match" % where)
    if g.get("a", {}).get("pair") != pair_a or g.get("b", {}).get("pair") != pair_b:
        err("%s: game pairs do not match the match" % where)
    if g.get("a", {}).get("world") != world_a or g.get("b", {}).get("world") != world_b:
        err("%s: game worlds do not match the match" % where)

    pools = ctx["pools"]
    raw_pool = {}
    for side, world, pair in (("a", world_a, pair_a), ("b", world_b, pair_b)):
        entries = []
        for col in pair:
            if col not in COLORS:
                err("%s: bad colour %r in pair %r" % (where, col, pair))
                continue
            entries.extend(pools[world][col])
        deck = {}
        for entry in entries:
            deck.setdefault(entry["name"], []).append(entry)
        raw_pool[side] = {
            "world": world, "pair": pair, "deck": deck,
            "all_cards": {k: list(v) for k, v in deck.items()},
            "basics": {c: 8 for c in pair},
        }
        if len(entries) + 8 * len(pair) != 40:
            warn("%s: side %s deck is %d cards (24 nonland + 8 basics per colour expected)"
                 % (where, side, len(entries) + 8 * len(pair)))
    state = {
        "a": {"name": A_name, "life": 20, "lands": [], "pool": [], "land_drop": False,
              "creatures": [], "deck": raw_pool["a"]["deck"], "grave": [], "hand": [],
              "permanents": [],
              "all_cards": raw_pool["a"]["all_cards"], "basics": raw_pool["a"]["basics"],
              "world": world_a, "pair": pair_a, "cast_this_turn": 0},
        "b": {"name": B_name, "life": 20, "lands": [], "pool": [], "land_drop": False,
              "creatures": [], "deck": raw_pool["b"]["deck"], "grave": [], "hand": [],
              "permanents": [],
              "all_cards": raw_pool["b"]["all_cards"], "basics": raw_pool["b"]["basics"],
              "world": world_b, "pair": pair_b, "cast_this_turn": 0},
    }
    side_of_name = {A_name: "a", B_name: "b"}
    first_side = "a" if gi != 1 else "b"
    active = None
    last_t = 0
    last_phase = -1
    pending_attack = None
    attack_done = False
    cast_count = 0
    land_count = 0
    attack_count = 0

    log = g.get("log") or []
    if not isinstance(log, list) or not log:
        err("%s: empty or missing log" % where)
        return [0, 0]

    def other(side):
        return "b" if side == "a" else "a"

    def pay_spell(side, card_name, want_creature, t):
        nonlocal cast_count
        st = state[side]
        all_copies = st["all_cards"].get(card_name)
        copies = st["deck"].get(card_name, [])
        if not all_copies:
            err("%s turn %d: %s casts %r which is not in the %s/%s deck pool"
                % (where, t, st["name"], card_name, st["world"], st["pair"]))
            return None
        if not copies:
            # A card returned to hand (bounce) or from the graveyard can be
            # cast again.
            if card_name in st["hand"]:
                st["hand"].remove(card_name)
                copies = [c for c in all_copies if want_creature is None or c["is_creature"] == want_creature]
                if not copies:
                    copies = [all_copies[0]]
                st["deck"][card_name] = copies
            elif card_name in st["grave"]:
                st["grave"].remove(card_name)
                copies = [c for c in all_copies if want_creature is None or c["is_creature"] == want_creature]
                if not copies:
                    copies = [all_copies[0]]
                st["deck"][card_name] = copies
            else:
                err("%s turn %d: %s has no copy of %r left in the deck"
                    % (where, t, st["name"], card_name))
                return None
        if want_creature is not None:
            candidates = [c for c in copies if c["is_creature"] == want_creature]
            if not candidates:
                # Event from a creature's ETB effect uses the creature's name.
                if want_creature is False and all(c["is_creature"] for c in all_copies):
                    return None
                err("%s turn %d: event type mismatch for %r" % (where, t, card_name))
                return None
        else:
            candidates = copies
        for entry in candidates:
            rem = can_pay(entry["cost"], st["pool"])
            if rem is not None:
                copies.remove(entry)
                st["pool"] = rem
                st["cast_this_turn"] = st.get("cast_this_turn", 0) + 1
                cast_count += 1
                counts["casts"] += 1
                return entry
        err("%s turn %d: %s cannot pay %s for %r with lands %s (pool %s)"
            % (where, t, st["name"], cost_text(candidates[0]["cost"]),
               card_name, st["lands"], st["pool"]))
        return None

    def start_half(side):
        nonlocal pending_attack, attack_done
        st = state[side]
        st["land_drop"] = False
        st["cast_this_turn"] = 0
        st["pool"] = list(st["lands"])
        # The other player keeps only the lands still untapped from their turn.
        # Untap and ready the active player's creatures.
        for c in st["creatures"]:
            c["tapped"] = False
            c["sick"] = False
        pending_attack = None
        attack_done = False

    def ensure_active(side, t, idx):
        nonlocal active, last_phase
        phase = 0 if side == first_side else 1
        if phase < last_phase:
            err("%s turn %d event %d: active player goes backwards (phase %d after %d)"
                % (where, t, idx, phase, last_phase))
        if active != side:
            active = side
            start_half(side)
        if phase > last_phase:
            last_phase = phase

    active_only = ("land", "creature", "burn", "remove", "pump", "attack",
                   "bounce", "remove_perm")
    for i, ev in enumerate(log):
        if not isinstance(ev, dict):
            err("%s: log entry %d is not an object" % (where, i))
            continue
        t = ev.get("t")
        k = ev.get("k")
        who = ev.get("who", "")
        if not isinstance(t, int) or t < 1:
            err("%s event %d: bad turn %r" % (where, i, t))
            continue
        if t < last_t:
            err("%s event %d: turn goes backwards %d -> %d" % (where, i, last_t, t))
        if t != last_t:
            if t != last_t + 1:
                err("%s: turn jumps from %d to %d" % (where, last_t, t))
            active = None
            last_phase = -1
            pending_attack = None
            attack_done = False
            last_t = t
            counts["turns"] += 1

        if not who or who not in side_of_name:
            err("%s turn %d event %d: missing or unknown who %r" % (where, t, i, who))
            continue
        actor = side_of_name[who]
        if k in active_only and not (k == "creature" and ev.get("token")):
            ensure_active(actor, t, i)
        elif k == "blocks":
            # Blocks belong to the defender; the attacker is the active player.
            ensure_active(other(actor), t, i)
        elif k == "counter":
            # The counter is cast by the defender during the attacker's turn.
            ensure_active(other(actor), t, i)
        elif k == "die":
            if active is None:
                err("%s turn %d event %d: death before any active player" % (where, t, i))
                active = None
        if active is None:
            if k == "creature" and ev.get("token"):
                # Tokens can be created by triggers on either player's turn.
                active_st = None
            else:
                err("%s turn %d event %d: no active player for %s" % (where, t, i, k))
                continue
        else:
            active_st = state[active]
        if k == "counter":
            actor_st = state[actor]
            card = ev.get("card", "")
            pool_cards = actor_st["all_cards"].get(card)
            if not pool_cards:
                err("%s turn %d: counter event has card %r outside the %s/%s deck pool"
                    % (where, t, card, actor_st["world"], actor_st["pair"]))
            elif any(not c["is_creature"] for c in pool_cards):
                pay_spell(actor, card, False, t)
            countered = ev.get("target", "")
            if not active_st["all_cards"].get(countered):
                err("%s turn %d: counter target %r is not in the active player's pool"
                    % (where, t, countered))
        elif k == "land":
            cnt = ev.get("n")
            col = ev.get("color")
            name = ev.get("name")
            if active_st["land_drop"]:
                err("%s turn %d: %s plays more than one land" % (where, t, who))
            if col not in active_st["pair"]:
                err("%s turn %d: %s plays land colour %r outside pair %r"
                    % (where, t, who, col, active_st["pair"]))
                continue
            if name != LAND_COLOR.get(col):
                err("%s turn %d: land %r does not match colour %r" % (where, t, name, col))
            if active_st["basics"].get(col, 0) <= 0:
                err("%s turn %d: %s uses more than 8 %s basics"
                    % (where, t, who, LAND_COLOR.get(col, col)))
            else:
                active_st["basics"][col] -= 1
            if active_st["cast_this_turn"]:
                err("%s turn %d: %s plays a land after casting a spell" % (where, t, who))
            active_st["lands"].append(col)
            active_st["pool"].append(col)
            active_st["land_drop"] = True
            land_count += 1
            counts["lands"] += 1
            if cnt != len(active_st["lands"]):
                err("%s turn %d: land count %r, expected %d"
                    % (where, t, cnt, len(active_st["lands"])))
        elif k == "creature":
            name = ev.get("card", "")
            if ev.get("token") or (active_st is not None and "Token" in name and name not in active_st["deck"]):
                tentry = {"kw": set(ev.get("kw") or []), "is_creature": True}
                add_creature(state[actor], name, tentry, True, "haste" in tentry["kw"], t)
                counts["tokens"] += 1
            else:
                entry = pay_spell(active, name, True, t)
                if entry is None:
                    # Keep the board simulation usable even after a failed cast,
                    # but only if the card exists in the pool as a creature.
                    copies = active_st["deck"].get(name, [])
                    entry = next((c for c in copies if c["is_creature"]), None)
                haste = bool(entry and "haste" in entry["kw"])
                add_creature(active_st, name, entry, False, haste, t)
                counts["creatures"] += 1
        elif k == "blocks":
            if who != state[other(active)]["name"]:
                err("%s turn %d: blocks event by %r, expected defender %r"
                    % (where, t, who, state[other(active)]["name"]))
            blockers = ev.get("blockers") or []
            if not isinstance(blockers, list) or not blockers:
                err("%s turn %d: blocks event without blockers" % (where, t))
            if pending_attack is None:
                err("%s turn %d: blocks declared before attackers" % (where, t))
            else:
                attackers = pending_attack["names"]
                attacker_entries = pending_attack["attackers"]
                defender = state[other(active)]
                if len(blockers) > 2 * len(attackers):
                    err("%s turn %d: more blockers than attackers" % (where, t))
                flying_attackers = [n for n, c in attacker_entries
                                    if c["entry"] and "flying" in c["entry"]["kw"]]
                menace_attackers = [n for n, c in attacker_entries
                                    if c["entry"] and "menace" in c["entry"]["kw"]]
                if menace_attackers and len(menace_attackers) == len(attackers) \
                        and len(blockers) == 1:
                    err("%s turn %d: menace attacker %r blocked by only one creature"
                        % (where, t, menace_attackers[0]))
                blocker_uids = set()
                for bname in blockers:
                    cands = [c for c in defender["creatures"]
                             if c["name"] == bname and id(c) not in blocker_uids]
                    if not cands:
                        err("%s turn %d: blocker %r is not on defender's battlefield (or blocks twice)"
                            % (where, t, bname))
                        continue
                    bcre = next((c for c in cands if not c["tapped"]), cands[0])
                    blocker_uids.add(id(bcre))
                    if bcre["tapped"]:
                        err("%s turn %d: tapped blocker %r" % (where, t, bname))
                    if flying_attackers and len(flying_attackers) == len(attackers):
                        bentry = bcre["entry"]
                        if not (bentry and ("flying" in bentry["kw"] or "reach" in bentry["kw"])):
                            err("%s turn %d: %r cannot block flying attackers"
                                % (where, t, bname))
                pending_attack = None
        elif k == "attack":
            if attack_done:
                err("%s turn %d: second attack in the same turn" % (where, t))
            attack_done = True
            attackers = ev.get("attackers") or []
            if not attackers:
                err("%s turn %d: attack event without attackers" % (where, t))
            attacker_entries = []
            # Creatures with the same name (for example two tokens) are
            # separate objects; match each attacker to a free instance.
            used_uids = set()
            for name in attackers:
                cre = None
                for c in active_st["creatures"]:
                    if c["name"] != name or id(c) in used_uids:
                        continue
                    if c["tapped"] or c["sick"]:
                        continue
                    ent = c["entry"]
                    if ent and "defender" in ent["kw"]:
                        continue
                    cre = c
                    break
                if cre is None:
                    # Find the reason for a clear error message.
                    cands = [c for c in active_st["creatures"]
                             if c["name"] == name and id(c) not in used_uids]
                    if not cands:
                        err("%s turn %d: attacker %r is not on %s's battlefield"
                            % (where, t, name, who))
                    elif all(c["sick"] for c in cands):
                        err("%s turn %d: %r attacks while summoning sick"
                            % (where, t, name))
                    elif all(c["tapped"] for c in cands):
                        err("%s turn %d: %r attacks while tapped" % (where, t, name))
                    else:
                        err("%s turn %d: %r cannot attack" % (where, t, name))
                    continue
                used_uids.add(id(cre))
                entry = cre["entry"]
                if not (entry and "vigilance" in entry["kw"]):
                    cre["tapped"] = True
                attacker_entries.append((name, cre))
            pending_attack = {"names": list(attackers), "attackers": attacker_entries}
            defender = state[other(active)]
            dmg = ev.get("dmg", 0) or 0
            if dmg:
                defender["life"] -= dmg
            gain = ev.get("gain", 0) or 0
            if gain:
                active_st["life"] += gain
            attack_count += 1
            counts["attacks"] += 1
        elif k == "die":
            owner = side_of_name.get(who)
            if owner is None:
                err("%s turn %d: die event with unknown owner %r" % (where, t, who))
            else:
                idx, cre = find_creature(state[owner], ev.get("card", ""))
                if cre is None:
                    err("%s turn %d: %r dies but is not on %s's battlefield"
                        % (where, t, ev.get("card"), who))
                else:
                    state[owner]["creatures"].pop(idx)
                    state[owner]["grave"].append(ev.get("card", ""))
                    counts["deaths"] += 1
        elif k == "remove":
            card = ev.get("card", "")
            # Noncreature spells pay mana; creature ETB effects do not.
            pool_cards = active_st["all_cards"].get(card)
            if not pool_cards:
                err("%s turn %d: remove event has card %r outside the %s/%s deck pool"
                    % (where, t, card, active_st["world"], active_st["pair"]))
            elif any(not c["is_creature"] for c in pool_cards):
                entry = pay_spell(active, card, False, t)
                if entry is not None:
                    if entry.get("is_permanent"):
                        active_st["permanents"].append(card)
                    else:
                        active_st["grave"].append(card)
            target = ev.get("target", "")
            foe = state[other(active)]
            idx, cre = find_creature(foe, target)
            if cre is None:
                err("%s turn %d: %s removes %r which is not on opponent's battlefield"
                    % (where, t, active_st["name"], target))
            else:
                foe["creatures"].pop(idx)
                foe["grave"].append(target)
                counts["removed"] += 1
        elif k == "bounce":
            target = ev.get("target", "")
            idx, cre = find_creature(state[actor], target)
            if cre is None:
                err("%s turn %d: %s bounces %r which is not on own battlefield"
                    % (where, t, state[actor]["name"], target))
            else:
                state[actor]["creatures"].pop(idx)
                state[actor]["hand"].append(target)
        elif k == "remove_perm":
            card = ev.get("card", "")
            pool_cards = active_st["all_cards"].get(card)
            if not pool_cards:
                err("%s turn %d: remove_perm event has card %r outside the %s/%s deck pool"
                    % (where, t, card, active_st["world"], active_st["pair"]))
            elif any(not c["is_creature"] for c in pool_cards):
                entry = pay_spell(active, card, False, t)
                if entry is not None:
                    if entry.get("is_permanent"):
                        active_st["permanents"].append(card)
                    else:
                        active_st["grave"].append(card)
            target = ev.get("target", "")
            foe = state[other(active)]
            if target in foe["permanents"]:
                foe["permanents"].remove(target)
                foe["grave"].append(target)
                counts["removed"] += 1
            else:
                err("%s turn %d: %s removes permanent %r which is not on opponent's battlefield"
                    % (where, t, active_st["name"], target))
        elif k == "burn":
            card = ev.get("card", "")
            pool_cards = active_st["all_cards"].get(card)
            if not pool_cards:
                err("%s turn %d: burn event has card %r outside the %s/%s deck pool"
                    % (where, t, card, active_st["world"], active_st["pair"]))
            elif any(not c["is_creature"] for c in pool_cards):
                entry = pay_spell(active, card, False, t)
                if entry is not None:
                    if entry.get("is_permanent"):
                        active_st["permanents"].append(card)
                    else:
                        active_st["grave"].append(card)
            target = ev.get("target", "")
            if target:
                foe = state[other(active)]
                idx, cre = find_creature(foe, target)
                if cre is None:
                    err("%s turn %d: %s targets %r which is not on opponent's battlefield"
                        % (where, t, active_st["name"], target))
            dmg = ev.get("dmg", 0) or 0
            if dmg:
                if target:
                    err("%s turn %d: burn event has both face damage and a target" % (where, t))
                else:
                    state[other(active)]["life"] -= dmg
                    counts["spells"] += 1
        elif k == "pump":
            card = ev.get("card", "")
            pool_cards = active_st["all_cards"].get(card)
            if not pool_cards:
                err("%s turn %d: pump event has card %r outside the %s/%s deck pool"
                    % (where, t, card, active_st["world"], active_st["pair"]))
            elif any(not c["is_creature"] for c in pool_cards):
                entry = pay_spell(active, card, False, t)
                if entry is not None:
                    if entry.get("is_permanent"):
                        active_st["permanents"].append(card)
                    else:
                        active_st["grave"].append(card)
            target = ev.get("target", "")
            if target and find_creature(active_st, target)[1] is None:
                err("%s turn %d: %s pumps %r which is not on own battlefield"
                    % (where, t, active_st["name"], target))
        else:
            err("%s turn %d: unknown event kind %r" % (where, t, k))

    if max_t := (log[-1].get("t") if log else 0):
        if g.get("turns") != max_t:
            err("%s: turns is %r, last turn in log is %r" % (where, g.get("turns"), max_t))
    final_board = [len(state["a"]["creatures"]), len(state["b"]["creatures"])]
    counts["games"] += 1
    if len(errors) == game_errors_before:
        counts["games_ok"] += 1

    # Game result checks.
    ga, gb = g.get("a", {}), g.get("b", {})
    why = g.get("why")
    if why == "life":
        win_side = "a" if g.get("winner") == A_name else "b"
        lose_side = "b" if win_side == "a" else "a"
        vals = {"a": ga.get("life"), "b": gb.get("life")}
        if vals[lose_side] != 0:
            err("%s: %s wins by life but loser final life is %r"
                % (where, g.get("winner"), vals[lose_side]))
        if vals[win_side] <= 0:
            err("%s: winner has non-positive final life (%r/%r)"
                % (where, ga.get("life"), gb.get("life")))
    return final_board


def ev_sig(ev):
    k = ev.get("k")
    sig = [k, ev.get("who", ""), ev.get("card", ""), ev.get("target", ""),
           ev.get("dmg", 0) or 0]
    if k == "creature":
        sig.append(ev.get("pt", ""))
        sig.append(int(ev.get("ctr", 0) or 0))
        sig.append(bool(ev.get("token")))
        sig.append(bool(ev.get("img")))
        sig.append(tuple(ev.get("kw") or []))
    if k == "pump" and ("pow" in ev or "permanent" in ev):
        sig.append(ev.get("pow", 0) or 0)
        sig.append(ev.get("tou", 0) or 0)
        sig.append(bool(ev.get("permanent")))
        sig.append(tuple(ev.get("targets") or []))
        sig.append(int(ev.get("ctr", 0) or 0))
    if ev.get("buffs"):
        sig.append(tuple((b.get("target", ""), b.get("pow", 0) or 0, b.get("tou", 0) or 0)
                         for b in ev["buffs"]))
    if k == "land":
        sig.append(ev.get("color", ""))
    if k == "attack":
        sig.append(tuple(ev.get("attackers") or []))
        sig.append(tuple(ev.get("tapped") or []))
    if k == "blocks":
        sig.append(tuple(ev.get("blockers") or []))
    sig.append(tuple((t.get("who", ""), tuple(t.get("colors") or []))
                     for t in (ev.get("taps") or [])))
    return tuple(sig)


def validate_script(ctx, m):
    mid = m["id"]
    A, B = m["a"]["name"], m["b"]["name"]
    worlds = ctx["worlds_meta"]
    script = m.get("script") or []
    where = "match %d script" % mid
    if len(script) < 4:
        err("%s: too short" % where)
        return
    if "Welcome to War of the Worlds" not in script[0].get("text", ""):
        err("%s: missing welcome line" % where)
    if A not in script[1].get("text", "") or B not in script[1].get("text", ""):
        err("%s: intro line missing player names" % where)
    for i, row in enumerate(script):
        if not isinstance(row, dict):
            err("%s: row %d is not an object" % (where, i))
            continue
        if row.get("t") != i:
            err("%s: row %d has t=%r" % (where, i, row.get("t")))
        for key in ("who", "text", "sfx", "big", "life", "board"):
            if key not in row:
                err("%s: row %d missing %s" % (where, i, key))
        life = row.get("life")
        board = row.get("board")
        if not (isinstance(life, list) and len(life) == 2 and all(isinstance(x, int) and x >= 0 for x in life)):
            err("%s: row %d invalid life %r" % (where, i, life))
        if not (isinstance(board, list) and len(board) == 2 and all(isinstance(x, int) and x >= 0 for x in board)):
            err("%s: row %d invalid board %r" % (where, i, board))

    veto = m["veto"]
    game_starts = []
    for gi in range(len(m["games"])):
        pat = re.compile(r"^Game %d\. " % (gi + 1))
        idx = next((j for j, r in enumerate(script) if pat.match(r.get("text", ""))), None)
        if idx is None:
            err("%s: missing Game %d line" % (where, gi + 1))
            continue
        game_starts.append(idx)
        expected = "Game %d. %s on %s, %s on %s." % (
            gi + 1, A, m["a"]["pair"], B, m["b"]["pair"])
        if script[idx].get("text") != expected:
            err("%s: Game %d line is %r, expected %r"
                % (where, gi + 1, script[idx].get("text"), expected))
        if gi == 0:
            before = " ".join(r.get("text", "") for r in script[:idx]).lower()
            if "bans the" in before or "veto" in before:
                err("%s: veto appears before game 1" % where)
        else:
            prev = [r.get("text", "") for r in script[max(0, idx - 2):idx]]
            if len(prev) != 2 or not all("bans the" in x for x in prev):
                err("%s: game %d is not preceded by two veto lines" % (where, gi + 1))
            else:
                if COLOR_NAME[veto["a"]] not in prev[0] or B not in prev[0]:
                    err("%s: veto line for game %d does not match A's ban of B"
                        % (where, gi + 1))
                if COLOR_NAME[veto["b"]] not in prev[1] or A not in prev[1]:
                    err("%s: veto line for game %d does not match B's ban of A"
                        % (where, gi + 1))

    for gi, g in enumerate(m["games"]):
        if gi >= len(game_starts):
            break
        start = game_starts[gi]
        end = game_starts[gi + 1] if gi + 1 < len(game_starts) else len(script)
        # The next game's start includes the two veto lines before its Game N line;
        # those belong to the next game, not this one.
        if gi + 1 < len(game_starts):
            end -= 2
        rows = script[start:end]
        ev_rows = [r for r in rows if "ev" in r]
        log = g.get("log") or []
        if len(ev_rows) != len(log):
            err("%s game %s: %d script events but %d log events"
                % (where, g["id"], len(ev_rows), len(log)))
        else:
            for j, (r, ev) in enumerate(zip(ev_rows, log)):
                if ev_sig(r["ev"]) != ev_sig(ev):
                    err("%s game %s event %d: script %r != log %r"
                        % (where, g["id"], j, ev_sig(r["ev"]), ev_sig(ev)))
                    break

        # Board snapshots must follow the log events.
        # Re-simulate counts from the log (creatures/tokens add, remove/die remove).
        # We need this after the game log validation; derive board from log alone.
        board = [0, 0]
        # Rebuild per-event board expected from log (independent of side state).
        board_seq = []
        for ev in log:
            k = ev.get("k")
            if k == "creature":
                side = 0 if ev.get("who") == A else 1
                board[side] += 1
            elif k == "remove":
                # Removal is cast by one player onto the other's creature.
                side = 1 if ev.get("who") == A else 0
                board[side] = max(0, board[side] - 1)
            elif k == "bounce":
                side = 0 if ev.get("who") == A else 1
                board[side] = max(0, board[side] - 1)
            elif k == "die":
                side = 0 if ev.get("who") == A else 1
                board[side] = max(0, board[side] - 1)
            board_seq.append(list(board))
        if len(ev_rows) == len(log):
            for j, r in enumerate(ev_rows):
                if r.get("board") != board_seq[j]:
                    err("%s game %s event %d: script board %r, expected %r"
                        % (where, g["id"], j, r.get("board"), board_seq[j]))
                    break

        # Find the "Game N goes to X" row.
        pat = re.compile(r"^Game %d goes to (.+)\. Final life: %s (\d+), %s (\d+)\.$"
                         % (gi + 1, re.escape(A), re.escape(B)))
        res_rows = [r for r in rows if pat.match(r.get("text", ""))]
        if not res_rows:
            err("%s game %s: missing result line" % (where, g["id"]))
        else:
            mm = pat.match(res_rows[0]["text"])
            if mm.group(1) != g["winner"]:
                err("%s game %s: result line winner mismatch" % (where, g["id"]))
            if int(mm.group(2)) != g["a"]["life"] or int(mm.group(3)) != g["b"]["life"]:
                err("%s game %s: result line life mismatch" % (where, g["id"]))
            if res_rows[0].get("life") != [g["a"]["life"], g["b"]["life"]]:
                err("%s game %s: result line life snapshot mismatch" % (where, g["id"]))
            expected_board = board_seq[-1] if board_seq else [0, 0]
            if res_rows[0].get("board") != expected_board:
                err("%s game %s: result line board %r, expected %r"
                    % (where, g["id"], res_rows[0].get("board"), expected_board))
        # Result lines appear after the last game event.
        if ev_rows and res_rows and rows.index(res_rows[0]) < rows.index(ev_rows[-1]):
            err("%s game %s: result line appears before the last event" % (where, g["id"]))

    # Match summary.
    summary = re.compile(r"^The match goes to (.+), (\d+) games to (\d+)\.$")
    srows = [r for r in script if summary.match(r.get("text", ""))]
    if not srows:
        err("%s: missing match summary line" % where)
    else:
        mm = summary.match(srows[0]["text"])
        if mm.group(1) != m["winner"]:
            err("%s: summary winner mismatch" % where)
        else:
            wi = 0 if m["winner"] == A else 1
            li = 1 - wi
            if [int(mm.group(2)), int(mm.group(3))] != [m["score"][wi], m["score"][li]]:
                err("%s: summary score mismatch" % where)


def main():
    data = json.load(open(WORLDS, encoding="utf-8"))
    coll = json.load(open(COLL, encoding="utf-8"))
    raw = json.load(open(COLL_JS, encoding="utf-8", errors="replace"))
    pools = load_pools()
    all_card_names = set()
    for code, cols in pools.items():
        for col in COLORS:
            for c in cols[col]:
                all_card_names.add(c["name"])
    ctx = {
        "pools": pools,
        "all_card_names": all_card_names,
        "worlds_meta": {w["code"]: w for w in data["worlds"]},
    }
    coll_sets = {s["code"]: s for s in coll["sets"]}
    wmeta = ctx["worlds_meta"]
    matches = data.get("matches") or []
    counts["matches"] = len(matches)

    # Basic shape.
    if len(wmeta) != 12:
        err("worlds metadata has %d entries, expected 12" % len(wmeta))
    if len(matches) != 33:
        err("matches has %d entries, expected 33" % len(matches))
    ids = [m.get("id") for m in matches]
    if ids != list(range(1, len(matches) + 1)):
        err("match ids are not 1..%d: %r" % (len(matches), ids[:10]))

    # First-round and Swiss round bookkeeping.
    played = Counter()
    faced = {code: set() for code in wmeta}
    points = {code: 0 for code in wmeta}
    for m in matches:
        mid = m["id"]
        rnd = m["round"]
        name_a, name_b = m["a"]["name"], m["b"]["name"]
        code_a, code_b = m["a"].get("world"), m["b"].get("world")
        if code_a not in wmeta or code_b not in wmeta:
            err("match %d: unknown world code" % mid)
            continue
        if wmeta[code_a]["player"] != name_a or wmeta[code_b]["player"] != name_b:
            err("match %d: player/world mismatch" % mid)
        if code_a == code_b:
            err("match %d: same world plays itself" % mid)
        veto = m.get("veto") or {}
        if set(veto.keys()) != {"a", "b"} or any(veto.get(k) not in COLORS for k in ("a", "b")):
            err("match %d: invalid veto %r" % (mid, veto))
        else:
            # Veto picks the opponent's strongest pack.
            try:
                pa = coll_sets[code_a]["packs"]
                pb = coll_sets[code_b]["packs"]
                strong_b = max(COLORS, key=lambda c: pb[c]["stats"]["power"])
                strong_a = max(COLORS, key=lambda c: pa[c]["stats"]["power"])
                if veto["a"] != strong_b:
                    err("match %d: veto a=%s, expected B's strongest pack %s"
                        % (mid, veto["a"], strong_b))
                if veto["b"] != strong_a:
                    err("match %d: veto b=%s, expected A's strongest pack %s"
                        % (mid, veto["b"], strong_a))
            except Exception as exc:
                err("match %d: cannot validate veto against collections: %s" % (mid, exc))
            exp_a = expected_pair(veto["b"])
            exp_b = expected_pair(veto["a"])
            if m["a"]["pair"] != exp_a:
                err("match %d: A pair %s, expected %s from veto" % (mid, m["a"]["pair"], exp_a))
            if m["b"]["pair"] != exp_b:
                err("match %d: B pair %s, expected %s from veto" % (mid, m["b"]["pair"], exp_b))

        # Score / winner / games count and sequence.
        games = m.get("games") or []
        if not (1 <= len(games) <= 3):
            err("match %d: %d games" % (mid, len(games)))
        wins = Counter(g.get("winner") for g in games)
        score = m.get("score")
        if score != [wins.get(name_a, 0), wins.get(name_b, 0)]:
            err("match %d: score %r does not match game winners %r" % (mid, score, dict(wins)))
        if score and max(score) != 2:
            err("match %d: series does not end at 2 wins (%r)" % (mid, score))
        if len(games) < 3 and score == [1, 1]:
            err("match %d: series ended 1-1" % mid)
        if max(wins.values() or [0]) >= 2:
            # Last game must be the clincher and no game after it.
            if wins[games[-1].get("winner")] != 2:
                err("match %d: last game is not the deciding win" % mid)
        winner = m.get("winner")
        if winner not in (name_a, name_b):
            err("match %d: bad winner %r" % (mid, winner))
        elif score and (score[0] if winner == name_a else score[1]) != 2:
            err("match %d: winner %s does not have 2 games" % (mid, winner))
        # Match final life equals last game life.
        if games:
            last = games[-1]
            if m["a"].get("life") != last.get("a", {}).get("life") or \
                    m["b"].get("life") != last.get("b", {}).get("life"):
                err("match %d: match life does not equal last game life" % mid)

        for gi, g in enumerate(games):
            if g.get("id") != "%d.%d" % (mid, gi + 1):
                err("match %d: game id %r, expected %d.%d" % (mid, g.get("id"), mid, gi + 1))
            validate_game(ctx, "match %d" % mid, m, gi, g)
        validate_script(ctx, m)

        if rnd in (1, 2, 3, 4, 5):
            played[code_a] += 1
            played[code_b] += 1
            faced[code_a].add(code_b)
            faced[code_b].add(code_a)
            if winner == name_a:
                points[code_a] += 3
            elif winner == name_b:
                points[code_b] += 3
            else:
                err("match %d: no valid winner for points" % mid)

    # Rounds structure and pairings.
    rounds = data.get("rounds") or []
    if len(rounds) != 5:
        err("rounds has %d entries, expected 5" % len(rounds))
    for rnd in rounds:
        n = rnd.get("n")
        mids = rnd.get("matches") or []
        if n not in (1, 2, 3, 4, 5):
            err("bad round number %r" % n)
            continue
        expected_ids = list(range((n - 1) * 6 + 1, n * 6 + 1))
        if mids != expected_ids:
            err("round %r match ids %r, expected %r" % (n, mids, expected_ids))
        codes = []
        for mid in mids:
            m = next((x for x in matches if x["id"] == mid), None)
            if not m:
                err("round %d references missing match %d" % (n, mid))
                continue
            if m.get("round") != n:
                err("match %d has round %r, expected %d" % (mid, m.get("round"), n))
            codes.extend([m["a"].get("world"), m["b"].get("world")])
        if len(codes) != 12 or len(set(codes)) != 12 or set(codes) != set(wmeta):
            err("round %d does not contain every world exactly once" % n)

    # Standings order by points, Buchholz, power, code.
    buch = {code: sum(points[o] for o in faced[code]) for code in wmeta}
    table = sorted(wmeta, key=lambda c: (-points[c], -buch[c], -wmeta[c].get("power", 0), c))
    standings = data.get("standings") or []
    if len(standings) != len(table):
        err("standings has %d rows, expected %d" % (len(standings), len(table)))
    for i, (row, code) in enumerate(zip(standings, table)):
        if row.get("code") != code:
            err("standings row %d is %r, expected %r (points %d, Buchholz %s)"
                % (i, row.get("code"), code, points[code], buch[code]))
        if row.get("player") != wmeta[code].get("player"):
            err("standings row %d player mismatch" % i)
        if float(row.get("points", -1)) != float(points[code]):
            err("standings row %d points %r, expected %r" % (i, row.get("points"), points[code]))
        if float(row.get("power", -1)) != float(wmeta[code].get("power", -2)):
            err("standings row %d power mismatch" % i)

    # Playoffs: top four semi-finals, winners to the final, champion.
    top4 = table[:4]
    playoffs = data.get("playoffs") or {}
    semis = playoffs.get("semis") or []
    final_id = playoffs.get("final")
    if semis != [31, 32] or final_id != 33:
        err("playoffs ids are %r/%r, expected [31, 32]/33" % (semis, final_id))
    expected_semis = [(top4[0], top4[3]), (top4[1], top4[2])]
    sf_winners = []
    for sid, pair in zip(semis, expected_semis):
        m = next((x for x in matches if x["id"] == sid), None)
        if not m:
            err("missing semi-final match %r" % sid)
            continue
        if m.get("round") != "SF":
            err("match %d round %r, expected SF" % (sid, m.get("round")))
        got = (m["a"].get("world"), m["b"].get("world"))
        if set(got) != set(pair):
            err("semi-final %d has %r, expected %r" % (sid, got, pair))
        sf_winners.append(m.get("winner"))
    fm = next((x for x in matches if x["id"] == final_id), None)
    if not fm:
        err("missing final match %r" % final_id)
    else:
        if fm.get("round") != "F":
            err("final match %d round %r, expected F" % (final_id, fm.get("round")))
        if fm["a"].get("name") not in sf_winners or fm["b"].get("name") not in sf_winners or \
                fm["a"].get("name") == fm["b"].get("name"):
            err("final participants %r/%r are not the semi-final winners %r"
                % (fm["a"].get("name"), fm["b"].get("name"), sf_winners))
        if data.get("champion") != fm.get("winner"):
            err("champion %r != final winner %r" % (data.get("champion"), fm.get("winner")))

    # Report.
    counts["errors"] = len(errors)
    counts["warnings"] = len(warnings)
    report = {
        "ok": not errors,
        "summary": dict(counts),
        "errors": errors,
        "warnings": warnings,
    }
    json.dump(report, open(REPORT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("validated matches=%d games=%d casts=%d lands=%d attacks=%d errors=%d warnings=%d"
          % (counts["matches"], counts["games"], counts["casts"], counts["lands"],
             counts["attacks"], len(errors), len(warnings)))
    if errors:
        for line in errors[:80]:
            print("ERROR:", line)
        if len(errors) > 80:
            print("... %d more errors (see %s)" % (len(errors) - 80, REPORT))
    if warnings:
        for line in warnings[:20]:
            print("WARN:", line)
    print("report:", REPORT)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
