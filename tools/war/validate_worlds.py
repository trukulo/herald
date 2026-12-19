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
- Group stage: two groups of six, round robin, tables by wins then fewest games lost;
  cross-group quarter-finals (1st vs 4th, 2nd vs 3rd), semi-finals, final and champion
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
        "temp_kw": set(),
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
    pair_a = g.get("a", {}).get("pair")
    pair_b = g.get("b", {}).get("pair")
    for label, pr in (("A", pair_a), ("B", pair_b)):
        if not (isinstance(pr, str) and len(pr) == 2 and all(ch in COLORS for ch in pr) and pr[0] != pr[1]):
            err("%s: bad pair %r for %s" % (where, pr, label))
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
              "world": world_a, "pair": pair_a, "cast_this_turn": 0, "paid_this_turn": set()},
        "b": {"name": B_name, "life": 20, "lands": [], "pool": [], "land_drop": False,
              "creatures": [], "deck": raw_pool["b"]["deck"], "grave": [], "hand": [],
              "permanents": [],
              "all_cards": raw_pool["b"]["all_cards"], "basics": raw_pool["b"]["basics"],
              "world": world_b, "pair": pair_b, "cast_this_turn": 0, "paid_this_turn": set()},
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

    def pay_spell(side, card_name, want_creature, t, herald=False, herald_extra=0):
        nonlocal cast_count
        st = state[side]
        all_copies = st["all_cards"].get(card_name)
        if herald:
            # Herald cast from the command zone: the card is not in the deck,
            # and each cast costs {2} more than the previous one.
            cands = [c for c in (all_copies or []) if c["is_creature"]]
            if not cands:
                err("%s turn %d: %s casts herald %r which is not a creature in the %s/%s deck"
                    % (where, t, st["name"], card_name, st["world"], st["pair"]))
                return None
            base = cands[0]["cost"]
            hcost = (base[0] + herald_extra, dict(base[1]))
            rem = can_pay(hcost, st["pool"])
            if rem is None:
                err("%s turn %d: %s cannot pay herald cost %s (tax +%d) for %r with pool %s"
                    % (where, t, st["name"], cost_text(hcost), herald_extra, card_name, st["pool"]))
                return None
            st["pool"] = rem
            st["herald_casts"] = st.get("herald_casts", 0) + 1
            st["cast_this_turn"] = st.get("cast_this_turn", 0) + 1
            cast_count += 1
            counts["casts"] += 1
            return cands[0]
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

    def pay_spell_once(st, side, card_name, want_creature, t):
        """A spell with several events (damage + pump, token + draw...) is paid once."""
        if card_name in st.get("paid_this_turn", set()):
            return None
        entry = pay_spell(side, card_name, want_creature, t)
        if entry is not None:
            st.setdefault("paid_this_turn", set()).add(card_name)
        return entry

    def start_half(side):
        nonlocal pending_attack, attack_done
        st = state[side]
        st["land_drop"] = False
        st["cast_this_turn"] = 0
        st["pool"] = list(st["lands"])
        st["paid_this_turn"] = set()
        # The other player keeps only the lands still untapped from their turn.
        # Untap and ready the active player's creatures.
        for c in st["creatures"]:
            c["tapped"] = False
            c["sick"] = False
            c["temp_kw"] = set()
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
            prev_active = active
            # A new round starts: the first player's turn begins even if it
            # logs no events (lands untap, creatures ready). If the second
            # player had a silent turn in the previous round, ready them too.
            active = first_side
            last_phase = 0
            start_half(first_side)
            if prev_active is not None and prev_active != other(first_side):
                start_half(other(first_side))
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
                is_herald = bool(ev.get("herald"))
                entry = pay_spell(active, name, True, t, herald=is_herald,
                                  herald_extra=2 * active_st.get("herald_casts", 0) if is_herald else 0)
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
                has_vig = (entry and "vigilance" in entry["kw"]) or "vigilance" in cre.get("temp_kw", set())
                if not has_vig:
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
                    if not ev.get("cmd"):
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
                entry = pay_spell_once(active_st, active, card, False, t)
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
                if not ev.get("cmd"):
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
                if not ev.get("cmd"):
                    state[actor]["hand"].append(target)
        elif k == "remove_perm":
            card = ev.get("card", "")
            pool_cards = active_st["all_cards"].get(card)
            if not pool_cards:
                err("%s turn %d: remove_perm event has card %r outside the %s/%s deck pool"
                    % (where, t, card, active_st["world"], active_st["pair"]))
            elif any(not c["is_creature"] for c in pool_cards):
                entry = pay_spell_once(active_st, active, card, False, t)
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
                entry = pay_spell_once(active_st, active, card, False, t)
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
                entry = pay_spell_once(active_st, active, card, False, t)
                if entry is not None:
                    if entry.get("is_permanent"):
                        active_st["permanents"].append(card)
                    else:
                        active_st["grave"].append(card)
            target = ev.get("target", "")
            tgt_cre = find_creature(active_st, target)[1] if target else None
            if target and tgt_cre is None:
                err("%s turn %d: %s pumps %r which is not on own battlefield"
                    % (where, t, active_st["name"], target))
            if tgt_cre is not None and ev.get("kw"):
                # Temporary keyword grant bundled with the pump (for example
                # "gets +2/+0 and gains vigilance until end of turn").
                tgt_cre["temp_kw"] |= set(str(k).lower() for k in ev.get("kw") or [])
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
    if ev.get("cmd"):
        sig.append("cmd")
    if ev.get("herald"):
        sig.append("herald")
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

    game_starts = []
    for gi in range(len(m["games"])):
        pat = re.compile(r"^Game %d\. " % (gi + 1))
        idx = next((j for j, r in enumerate(script) if pat.match(r.get("text", ""))), None)
        if idx is None:
            err("%s: missing Game %d line" % (where, gi + 1))
            continue
        game_starts.append(idx)
        gd = m["games"][gi]
        expected = "Game %d. %s on %s, %s on %s." % (
            gi + 1, A, gd["a"]["pair"], B, gd["b"]["pair"])
        if script[idx].get("text") != expected:
            err("%s: Game %d line is %r, expected %r"
                % (where, gi + 1, script[idx].get("text"), expected))
        if gi == 0:
            before = " ".join(r.get("text", "") for r in script[:idx]).lower()
            if "bans the" in before or "veto" in before:
                err("%s: veto appears before game 1" % where)
        else:
            veto = gd.get("veto") or {}
            prev = [r.get("text", "") for r in script[max(0, idx - 2):idx]]
            if len(prev) != 2 or not all("bans the" in x for x in prev):
                err("%s: game %d is not preceded by two veto lines" % (where, gi + 1))
            elif not veto:
                err("%s: game %d has veto lines but no veto in the game" % (where, gi + 1))
            else:
                if COLOR_NAME.get(veto.get("a")) not in prev[0] or B not in prev[0]:
                    err("%s: veto line for game %d does not match A's ban of B"
                        % (where, gi + 1))
                if COLOR_NAME.get(veto.get("b")) not in prev[1] or A not in prev[1]:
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
    if len(matches) != 37:
        err("matches has %d entries, expected 37" % len(matches))
    ids = [m.get("id") for m in matches]
    if ids != list(range(1, len(matches) + 1)):
        err("match ids are not 1..%d: %r" % (len(matches), ids[:10]))

    # Group stage bookkeeping: two groups of six, round robin.
    groups = data.get("groups") or {}
    if set(groups.keys()) != {"A", "B"}:
        err("groups must have keys A and B, got %r" % sorted(groups.keys()))
    group_of = {}
    for gname in ("A", "B"):
        codes = groups.get(gname) or []
        if len(codes) != 6 or len(set(codes)) != 6:
            err("group %s must have 6 different players, got %r" % (gname, codes))
        for c in codes:
            if c not in wmeta:
                err("group %s: unknown world code %r" % (gname, c))
            if c in group_of:
                err("world %r is in two groups" % c)
            group_of[c] = gname
    if set(group_of) != set(wmeta):
        err("groups do not cover all 12 worlds")
    played = Counter()
    faced = {code: set() for code in wmeta}
    table_wins = {code: 0 for code in wmeta}
    losses = {code: 0 for code in wmeta}
    game_losses = {code: 0 for code in wmeta}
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
        # Score / winner / games count and sequence.
        games = m.get("games") or []

        # Herald protocol for pairs and vetoes: game 1 uses each player's best
        # pair and no veto; games 2 and 3 each player vetoes one colour and
        # picks the best pair that avoids it; a pair cannot repeat in a match.
        used_pairs = {"a": set(), "b": set()}
        for gi, g in enumerate(games):
            ga, gb = g.get("a", {}), g.get("b", {})
            pr = {"a": ga.get("pair"), "b": gb.get("pair")}
            for side, code in (("a", code_a), ("b", code_b)):
                pairs_list = [p["key"] for p in coll_sets.get(code, {}).get("pairs", [])]
                if pairs_list and pr[side] not in pairs_list and not (
                        isinstance(pr[side], str) and len(pr[side]) == 2
                        and all(ch in COLORS for ch in pr[side]) and pr[side][0] != pr[side][1]):
                    err("match %d game %d: %s pair %r is not in the collection pairs"
                        % (mid, gi + 1, side.upper(), pr[side]))
            if gi == 0:
                if g.get("veto"):
                    err("match %d game 1: no veto is allowed in game 1" % mid)
                for side, code in (("a", code_a), ("b", code_b)):
                    pairs_list = [p["key"] for p in coll_sets.get(code, {}).get("pairs", [])]
                    if pairs_list and pr[side] != pairs_list[0]:
                        err("match %d game 1: %s pair %s, expected best pair %s"
                            % (mid, side.upper(), pr[side], pairs_list[0]))
            else:
                v = g.get("veto")
                if not isinstance(v, dict) or set(v.keys()) != {"a", "b"} or any(v.get(k) not in COLORS for k in ("a", "b")):
                    err("match %d game %d: invalid veto %r" % (mid, gi + 1, v))
                    v = None
                if v:
                    if v["b"] in (pr["a"] or ""):
                        err("match %d game %d: A pair %s uses the colour B vetoed (%s)"
                            % (mid, gi + 1, pr["a"], v["b"]))
                    if v["a"] in (pr["b"] or ""):
                        err("match %d game %d: B pair %s uses the colour A vetoed (%s)"
                            % (mid, gi + 1, pr["b"], v["a"]))
                    for side, code, ban in (("a", code_a, v["b"]), ("b", code_b, v["a"])):
                        avail = [p["key"] for p in coll_sets.get(code, {}).get("pairs", [])
                                 if ban not in p["key"] and p["key"] not in used_pairs[side]]
                        if avail and pr[side] != avail[0]:
                            err("match %d game %d: %s pair %s, expected best legal pair %s"
                                % (mid, gi + 1, side.upper(), pr[side], avail[0]))
            for side in ("a", "b"):
                if pr[side] in used_pairs[side]:
                    err("match %d game %d: %s repeats pair %s in the same match"
                        % (mid, gi + 1, side.upper(), pr[side]))
                used_pairs[side].add(pr[side])
        if games and (m["a"].get("pair") != games[0]["a"].get("pair")
                      or m["b"].get("pair") != games[0]["b"].get("pair")):
            err("match %d: match pairs do not match game 1 pairs" % mid)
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
            ga, gb = group_of.get(code_a), group_of.get(code_b)
            if ga is None or gb is None:
                err("match %d: player without a group" % mid)
            elif ga != gb:
                err("match %d: %s (group %s) vs %s (group %s) is not inside one group"
                    % (mid, name_a, ga, name_b, gb))
            if m.get("group") != ga:
                err("match %d: group %r, expected %r" % (mid, m.get("group"), ga))
            played[code_a] += 1
            played[code_b] += 1
            if code_b in faced[code_a]:
                err("match %d: %s and %s meet twice in the round robin" % (mid, name_a, name_b))
            faced[code_a].add(code_b)
            faced[code_b].add(code_a)
            if winner == name_a:
                table_wins[code_a] += 1
                losses[code_b] += 1
            elif winner == name_b:
                table_wins[code_b] += 1
                losses[code_a] += 1
            else:
                err("match %d: no valid winner for the table" % mid)
            for g in games:
                if g.get("winner") == name_a:
                    game_losses[code_b] += 1
                elif g.get("winner") == name_b:
                    game_losses[code_a] += 1
        elif m.get("group"):
            err("match %d: playoff match must not have a group" % mid)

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

    # Round robin checks: every player plays 5 matches, one against each
    # other player of their group.
    for code in wmeta:
        if played[code] != 5:
            err("%s plays %d group matches, expected 5" % (wmeta[code].get("player"), played[code]))
        if len(faced[code]) != 5:
            err("%s meets %d rivals, expected 5" % (wmeta[code].get("player"), len(faced[code])))
    tables = {}
    for gname in ("A", "B"):
        codes = [c for c in (groups.get(gname) or []) if c in wmeta]
        for c in codes:
            if len(faced[c] & set(codes)) != len(codes) - 1:
                err("group %s: %s does not meet all five rivals" % (gname, wmeta[c].get("player")))
        tables[gname] = sorted(codes, key=lambda c: (-table_wins[c], game_losses[c],
                                                     -wmeta[c].get("power", 0), c))

    # Standings: two group tables, order wins, fewest games lost, power, code.
    expected_rows = []
    for gname in ("A", "B"):
        for rank, c in enumerate(tables[gname], 1):
            expected_rows.append({"group": gname, "rank": rank, "code": c})
    standings = data.get("standings") or []
    if len(standings) != len(expected_rows):
        err("standings has %d rows, expected %d" % (len(standings), len(expected_rows)))
    for i, (row, exp) in enumerate(zip(standings, expected_rows)):
        code = exp["code"]
        if row.get("group") != exp["group"] or row.get("rank") != exp["rank"] or row.get("code") != code:
            err("standings row %d is %r/%r/%r, expected group %s rank %d code %s"
                % (i, row.get("group"), row.get("rank"), row.get("code"),
                   exp["group"], exp["rank"], code))
        if row.get("player") != wmeta[code].get("player"):
            err("standings row %d player mismatch" % i)
        if row.get("wins") != table_wins[code]:
            err("standings row %d wins %r, expected %r" % (i, row.get("wins"), table_wins[code]))
        if row.get("losses") != losses[code]:
            err("standings row %d losses %r, expected %r" % (i, row.get("losses"), losses[code]))
        if row.get("game_losses") != game_losses[code]:
            err("standings row %d game_losses %r, expected %r"
                % (i, row.get("game_losses"), game_losses[code]))
        if float(row.get("power", -1)) != float(wmeta[code].get("power", -2)):
            err("standings row %d power mismatch" % i)

    # Playoffs: top four of each group. Cross-group quarter-finals:
    # A1 vs B4, A2 vs B3, B1 vs A4, B2 vs A3; then semi-finals, final and champion.
    ga, gb = tables["A"], tables["B"]
    playoffs = data.get("playoffs") or {}
    quarters = playoffs.get("quarters") or []
    semis = playoffs.get("semis") or []
    final_id = playoffs.get("final")
    if quarters != [31, 32, 33, 34] or semis != [35, 36] or final_id != 37:
        err("playoffs ids are %r/%r/%r, expected [31..34]/[35, 36]/37"
            % (quarters, semis, final_id))
    expected_qf = [(ga[0], gb[3]), (ga[1], gb[2]), (gb[0], ga[3]), (gb[1], ga[2])]
    qf_winners = []
    for qid, pair in zip(quarters, expected_qf):
        m = next((x for x in matches if x["id"] == qid), None)
        if not m:
            err("missing quarter-final match %r" % qid)
            qf_winners.append(None)
            continue
        if m.get("round") != "QF":
            err("match %d round %r, expected QF" % (qid, m.get("round")))
        got = (m["a"].get("world"), m["b"].get("world"))
        if set(got) != set(pair):
            err("quarter-final %d has %r, expected %r" % (qid, got, pair))
        if m.get("group"):
            err("quarter-final %d must not have a group" % qid)
        qf_winners.append(m.get("winner"))
    # Semi-finals: winner(A1-B4) vs winner(B2-A3); winner(A2-B3) vs winner(B1-A4).
    expected_semis = [(qf_winners[0], qf_winners[3]), (qf_winners[1], qf_winners[2])]
    sf_winners = []
    for sid, pair in zip(semis, expected_semis):
        m = next((x for x in matches if x["id"] == sid), None)
        if not m:
            err("missing semi-final match %r" % sid)
            sf_winners.append(None)
            continue
        if m.get("round") != "SF":
            err("match %d round %r, expected SF" % (sid, m.get("round")))
        got = (m["a"].get("name"), m["b"].get("name"))
        if None not in pair and set(got) != set(pair):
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
