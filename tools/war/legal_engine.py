# -*- coding: utf-8 -*-
"""Legal War of the Worlds tournament simulator.

Rebuilds worlds.json from the card pools in collections_js.json with a
rules-aware engine: lands and mana colours are enforced, one land per turn,
summoning sickness, combat, blocking, first strike, flying/reach, trample,
deathtouch, lifelink, vigilance, haste, tokens, removal, burn, pump, draw,
lifegain, drain, auras/equipment and simple ETB effects.

The engine is deterministic.  It plays the five Swiss rounds plus top four
and final again; the final champion can therefore change.

Usage: python tools/war/legal_engine.py
"""
import copy
import json
import os
import random
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORLDS = os.path.join(ROOT, "data", "war", "worlds.json")
COLL = os.path.join(ROOT, "data", "war", "collections.json")
COLL_JS = os.path.join(ROOT, "data", "war", "collections_js.json")
RESULTS = os.path.join(ROOT, "data", "war", "results.json")
TOKENS = os.path.join(ROOT, "data", "war", "tokens.json")

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
LAND_COLOR = {"W": "Plains", "U": "Island", "B": "Swamp", "R": "Mountain", "G": "Forest"}
LAND_NAME = {v: k for k, v in LAND_COLOR.items()}
COLOR_TOKEN = {"W": "white", "U": "blue", "B": "black", "R": "red", "G": "green"}
NUMWORDS = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
            "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
COST_RE = re.compile(r"\{([WUBRG0-9X])\}")
COLOR_WORD = {"white": "W", "blue": "U", "black": "B", "red": "R", "green": "G"}
EVERGREEN_WORDS = [("double strike", "double_strike"), ("first strike", "first_strike"),
                   ("deathtouch", "deathtouch"), ("indestructible", "indestructible"),
                   ("hexproof", "hexproof"), ("lifelink", "lifelink"),
                   ("trample", "trample"), ("vigilance", "vigilance"),
                   ("flying", "flying"), ("reach", "reach"), ("menace", "menace"),
                   ("haste", "haste"), ("flash", "flash"), ("defender", "defender"),
                   ("ward", "ward"), ("protection", "protection")]


def colors_in(text):
    t = (text or "").lower()
    return {v for k, v in COLOR_WORD.items() if re.search(r"\b%s\b" % k, t)}


def parse_protection(text):
    low = (text or "").lower()
    cols = set()
    for m in re.finditer(r"protection from ([^.(\n]+)", low):
        seg = m.group(1)
        if "color of your choice" in seg or "chosen color" in seg:
            cols.add("*")
        else:
            cols |= colors_in(seg)
    return cols


def parse_ward(text):
    low = (text or "").lower()
    m = re.search(r"ward\s*[\u2014-]\s*pay (\d+) life", low)
    if m:
        return {"life": int(m.group(1))}
    m = re.search(r"ward\s*((?:\{[^}]+\})+)-", low)
    if not m:
        m = re.search(r"ward\s*((?:\{[^}]+\})+)", low)
    if m:
        return {"cost": parse_cost(m.group(1))}
    m = re.search(r"ward\s*[\u2014-]\s*((?:\{[^}]+\})+)", low)
    if m:
        return {"cost": parse_cost(m.group(1))}
    return None


def parse_equip(text):
    low = (text or "").lower()
    m = re.search(r"\bequip\s*((?:\{[^}]+\})+)", low)
    if m:
        return parse_cost(m.group(1))
    return None


def numword(s):
    s = (s or "").strip().lower()
    if s in NUMWORDS:
        return NUMWORDS[s]
    try:
        return int(s)
    except ValueError:
        return 1


def parse_cost(cost):
    """Return (generic, colored dict) for the front face of a card."""
    cost = (cost or "").split("//")[0].strip()
    generic, pips = 0, {}
    for sym in COST_RE.findall(cost):
        if sym.isdigit():
            generic += int(sym)
        elif sym in COLORS:
            pips[sym] = pips.get(sym, 0) + 1
        # X is treated as 0 for simplicity; X spells are legal at X=0.
    return generic, pips


def can_pay(cost, land_colors):
    """If cost can be paid from land_colors, return remaining colours, else None."""
    generic, pips = cost
    avail = list(land_colors)
    for col, need in pips.items():
        if avail.count(col) < need:
            return None
        for _ in range(need):
            avail.remove(col)
    if len(avail) < generic:
        return None
    for _ in range(generic):
        # Spend a colour with the largest surplus first, preserving scarce pips.
        avail.sort(key=lambda c: (-avail.count(c), COLORS.index(c)))
        avail.pop(0)
    return avail


def spent_colours(before, after):
    """Colours of lands spent when a pool shrinks from before to after."""
    left = list(after)
    spent = []
    for c in before:
        if c in left:
            left.remove(c)
        else:
            spent.append(c)
    return spent


NUM_TO_WORD = {0: "zero", 1: "one", 2: "two", 3: "three", 4: "four", 5: "five",
               6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten",
               11: "eleven", 12: "twelve", 13: "thirteen", 14: "fourteen",
               15: "fifteen", 16: "sixteen", 20: "twenty"}

KEYWORD_LESSON = {
    "flying": "Flying means it can only be blocked by a creature with flying or reach.",
    "reach": "Reach means it can block creatures with flying.",
    "vigilance": "Vigilance means it does not tap when it attacks.",
    "haste": "Haste means it can attack or use tap abilities the turn it enters.",
    "trample": "Trample means excess combat damage goes to the defending player.",
    "deathtouch": "Deathtouch means any amount of its damage destroys the creature.",
    "lifelink": "Lifelink means its damage also gains its controller that much life.",
    "first strike": "First strike means it deals combat damage before creatures without first strike.",
    "double strike": "Double strike means it deals combat damage in both damage steps.",
    "menace": "Menace means it can only be blocked by two or more creatures.",
    "defender": "Defender means it can block, but it cannot attack.",
    "flash": "Flash means it can be cast at any time, as if it were an instant.",
    "hexproof": "Hexproof means opponents cannot target it with spells or abilities.",
    "indestructible": "Indestructible means damage and destroy effects do not destroy it.",
    "ward": "Ward means a spell or ability that targets it is countered unless its controller pays the ward cost.",
    "protection": "Protection means it cannot be blocked, targeted, enchanted or damaged by that quality.",
    "prowess": "Prowess means it gets plus one plus one until end of turn whenever you cast a noncreature spell.",
}

ACTION_LESSON = [
    (r"\bsurveil\b", "Surveil means look at the top card of your library, then you may put it into your graveyard."),
    (r"\bscry\b", "Scry means look at the top cards of your library, then put any number on the bottom and the rest back on top."),
    (r"\bmill\b", "Mill means put that many cards from the top of a library into the graveyard."),
    (r"\bfight\b", "Fight means the two creatures deal damage to each other equal to their power."),
    (r"\bcounter target\b", "Counter means stop that spell: it goes to the graveyard and does nothing."),
    (r"\bcreate\b[^.]*\btoken\b", "Create means put that token onto the battlefield."),
    (r"\bsacrifice\b", "Sacrifice means put that permanent into its owner's graveyard."),
    (r"\bexile\b", "Exile means remove that card from the game."),
    (r"\bequip\b", "Equip means pay the equip cost to attach this Equipment to a creature you control."),
    (r"\battach\b", "Attach means place the Equipment or Aura onto that creature."),
    (r"\{T\}", "Tap means turn the permanent sideways; a tapped permanent cannot attack or block, unless an effect untaps it."),
]


def sanitize_oracle(text):
    """Turn Magic rules text into plain words that speech can read."""
    t = text or ""
    color_word = {"W": "white", "U": "blue", "B": "black", "R": "red", "G": "green"}

    def mana_seq(m):
        syms = re.findall(r"\{([^}]+)\}", m.group(0))
        if syms == ["T"]:
            return "tap"
        if syms == ["Q"]:
            return "untap"
        parts = []
        counts = {}
        generic = 0
        for s in syms:
            if s in color_word:
                counts[s] = counts.get(s, 0) + 1
            elif s.isdigit():
                generic += int(s)
            elif s == "X":
                parts.append("X mana")
        if generic:
            parts.append("%s generic mana" % NUM_TO_WORD.get(generic, generic))
        for c in "WUBRG":
            n = counts.get(c, 0)
            if n == 1:
                parts.append(color_word[c] + " mana")
            elif n > 1:
                parts.append("%s %s mana" % (NUM_TO_WORD.get(n, n), color_word[c]))
        return " and ".join(parts) if parts else "mana"

    t = re.sub(r"(?:\{[^}]+\})+", mana_seq, t)
    t = t.replace("+1/+1", "plus one plus one").replace("-1/-1", "minus one minus one")
    t = t.replace("\u2212", "-").replace("\u2014", ",").replace("\u2013", "-")
    t = re.sub(r"\s*\n+\s*", " ", t)
    t = re.sub(r"\s+,", ",", t)
    return re.sub(r"\s+", " ", t).strip()


def card_lesson(db, world, name):
    """A didactic explanation of a card for the broadcast commentary."""
    c = db.meta.get((world, name))
    if not c:
        return ""
    typ = (c.get("type") or "").replace("\ufffd", ",")
    typ = re.sub(r"\s*[\u2014\u2013]\s*", ", ", typ)
    typ = re.sub(r"\s+", " ", typ).strip()
    type_l = typ.lower()
    cmc = c.get("cmc") or 0
    mw = NUM_TO_WORD.get(cmc, str(cmc))
    cols = [COLOR_WORD.get(k, "").lower() for k in (c.get("colors") or []) if COLOR_WORD.get(k)]
    colstr = ""
    if len(cols) == 1:
        colstr = cols[0] + " "
    elif len(cols) > 1:
        colstr = " and ".join(cols) + " "
    art = "an" if type_l[:1] in "aeiou" else "a"
    if c.get("pow") is not None and c.get("tou") is not None:
        head = "%s is %s %s/%s %s%s, with mana value %s." % (
            name, art, c["pow"], c["tou"], colstr, type_l, mw)
    else:
        head = "%s is %s %s%s, with mana value %s." % (name, art, colstr, type_l, mw)
    parts = [head]
    oracle = c.get("oracle") or ""
    low = oracle.lower()
    kws = [k.lower() for k in (c.get("kw") or [])]
    for k in ("flying", "reach", "vigilance", "haste", "trample", "deathtouch",
              "lifelink", "first strike", "double strike", "menace", "defender",
              "flash", "hexproof", "indestructible", "ward", "protection", "prowess"):
        if re.search(r"\b%s\b" % re.escape(k), low) or k in kws or k.replace(" ", "_") in kws:
            les = KEYWORD_LESSON.get(k)
            if les:
                parts.append(les)
    lines = []
    kw_only = {"flying", "first", "strike", "double", "vigilance", "haste", "trample",
               "deathtouch", "lifelink", "reach", "menace", "defender", "flash",
               "hexproof", "indestructible", "ward", "protection", "prowess", "and", "or"}
    for ln in oracle.split("\n"):
        s = ln.strip()
        if not s:
            continue
        words = re.sub(r"[(),.]", " ", s.lower()).split()
        if words and all(w in kw_only for w in words):
            continue
        lines.append(s)
    rest = sanitize_oracle(" ".join(lines))
    rest = re.sub(r"^(?:(?:flying|reach|vigilance|haste|trample|deathtouch|lifelink|"
                  r"first strike|double strike|menace|defender|flash|hexproof|"
                  r"indestructible|ward|protection|prowess)\b[ ,]*\s*)+", "", rest,
                  flags=re.I).strip()
    if rest:
        parts.append("Its rules text says: " + rest)
    for pat, les in ACTION_LESSON:
        if re.search(pat, low) and les not in parts:
            parts.append(les)
    return " ".join(parts)


def split_lesson(text, limit=190):
    """Split a long explanation into short subtitle-sized rows."""
    parts = re.split(r"(?<=[.!?])\s+", text or "")
    chunks = []
    cur = ""
    for p in parts:
        p = p.strip()
        while len(p) > limit:
            cut = p.rfind(", ", 0, limit)
            if cut < 80:
                cut = p.rfind(" ", 0, limit)
            if cut <= 0:
                cut = limit
            pre, p = p[:cut + 1].strip(), p[cut + 1:].strip()
            if cur:
                chunks.append(cur)
                cur = ""
            if pre:
                chunks.append(pre)
        if not p:
            continue
        if cur and len(cur) + 1 + len(p) > limit:
            chunks.append(cur)
            cur = p
        else:
            cur = (cur + " " + p).strip()
    if cur:
        chunks.append(cur)
    return [c for c in chunks if c]


def norm_type(t):
    return (t or "").replace("\ufffd", "—")


def first_sentence(text):
    text = text.strip()
    m = re.match(r"(.+?\.)(?:\s|$)", text)
    return m.group(1) if m else text


def token_color(world_color):
    return COLOR_TOKEN.get(world_color, "white")


_TOKEN_DB = None


def load_tokens():
    global _TOKEN_DB
    if _TOKEN_DB is None:
        try:
            _TOKEN_DB = json.load(open(TOKENS, encoding="utf-8"))
        except Exception:
            _TOKEN_DB = {}
    return _TOKEN_DB


def token_art(card, op):
    """Pick the official token card printed for this source card and stats."""
    entries = load_tokens().get("%s|%s" % (card.get("world", ""), card.get("name", "")), [])
    want_col = op.get("color") or ""
    want_fly = bool(op.get("flying"))
    best = None
    best_score = -1
    for t in entries:
        try:
            if t.get("pow") is not None and int(t.get("pow")) != op.get("pow"):
                continue
            if t.get("tou") is not None and int(t.get("tou")) != op.get("tou"):
                continue
        except (TypeError, ValueError):
            pass
        score = 0
        if want_col and want_col in (t.get("colors") or []):
            score += 2
        if want_fly and "Flying" in (t.get("keywords") or []):
            score += 1
        if score > best_score:
            best_score = score
            best = t
    return best


class CardDB:
    def __init__(self):
        raw = json.load(open(COLL_JS, encoding="utf-8", errors="replace"))
        self.by_world = {}
        self.meta = {}
        old_coll = json.load(open(COLL, encoding="utf-8"))
        self.scores = {}
        for s in old_coll.get("sets", []):
            for col in COLORS:
                pack = (s.get("packs") or {}).get(col) or {}
                for c in pack.get("creatures", []) + pack.get("spells", []):
                    self.scores[(s["code"], c["name"])] = c.get("score", 1.0)
        for code, cols in raw.items():
            self.by_world[code] = {}
            for col in COLORS:
                cards = []
                for x in cols.get(col, []):
                    if x.get("land") or x.get("basic"):
                        continue
                    cards.append(self.make_card(code, col, x))
                self.by_world[code][col] = cards
                for c in cards:
                    self.meta[(code, c["name"])] = c

    def make_card(self, code, pack_col, x):
        typ = norm_type(x.get("type", ""))
        front_type = typ.split(" // ")[0]
        oracle = (x.get("oracle") or x.get("en") or "").replace("\n", " ").strip()
        # Remove reminder text in parentheses (Gift, Food, offspring, etc.) so
        # its examples are not parsed as the card's own effects.
        oracle = re.sub(r"\([^)]*\)", "", oracle)
        oracle = re.sub(r"\s+", " ", oracle).strip()
        kw = set(k.lower() for k in (x.get("kw") or []))
        low = oracle.lower()
        if "flying" in low and "creature" in front_type.lower():
            kw.add("flying")
        c = {
            "name": x.get("name", ""),
            "type": typ,
            "oracle": oracle,
            "mana": x.get("mana", ""),
            "cmc": x.get("cmc") or 0,
            "cost": parse_cost(x.get("mana", "")),
            "colors": list(x.get("colors") or x.get("ci") or [pack_col]),
            "img": x.get("img", ""),
            "pow": x.get("pow"),
            "tou": x.get("tou"),
            "kw": kw,
            "pack_col": pack_col,
            "world": code,
            "is_creature": "Creature" in front_type,
            "is_land": False,
            "basic": False,
            "is_instant_sorcery": ("Instant" in front_type or "Sorcery" in front_type),
            "is_permanent": any(z in front_type for z in ("Creature", "Artifact", "Enchantment", "Planeswalker")),
            "is_aura_equip": ("Aura" in typ or "Equipment" in typ),
            "score": self.scores.get((code, x.get("name", "")), 1.0),
            "faces": x.get("faces") or [],
        }
        c["ops"] = self.parse_ops(c)
        c["etb_ops"] = self.parse_etb(c)
        c["attack_ops"] = self.parse_trigger(c, "attack")
        c["death_ops"] = self.parse_trigger(c, "dies")
        c["static"] = self.parse_static(c)
        c["counter_spell"] = bool(re.search(r"counter target (?:spell|creature spell|noncreature spell|artifact spell|instant or sorcery spell)", low))
        c["counter_creature_only"] = "counter target creature spell" in low
        c["counter_noncreature_only"] = "counter target noncreature spell" in low
        c["hexproof"] = "hexproof" in kw
        c["hexproof_from"] = set()
        hm = re.search(r"hexproof from ([^.(\n]+)", low)
        if hm:
            c["hexproof_from"] = colors_in(hm.group(1))
        c["indestructible"] = "indestructible" in kw
        c["flash"] = "flash" in kw
        c["protection"] = parse_protection(oracle)
        c["ward"] = parse_ward(oracle)
        c["equip_cost"] = parse_equip(oracle)
        c["haste"] = "haste" in kw
        c["flying"] = "flying" in kw
        c["reach"] = "reach" in kw
        c["trample"] = "trample" in kw
        c["deathtouch"] = "deathtouch" in kw
        c["lifelink"] = "lifelink" in kw
        c["vigilance"] = "vigilance" in kw
        c["first_strike"] = "first strike" in kw
        c["double_strike"] = "double strike" in kw
        c["defender"] = "defender" in kw
        c["menace"] = "menace" in kw
        c["prowess"] = "prowess" in kw
        # Beanstalk Giant has * / * equal to lands you control.
        c["dynamic_pt"] = bool(re.search(r"power and toughness are each equal to the number of lands you control", low))
        # Extra rules text handled by the engine.
        c["mentor"] = "mentor" in kw
        c["enters_tapped"] = bool(re.search(r"enters (?:the battlefield )?tapped", low))
        c["blocks_only_flying"] = bool(re.search(r"can block only creatures with flying", low))
        c["flying_if_artifact"] = bool(re.search(r"as long as you control an artifact or enchantment, this creature has flying", low))
        c["life_plus_one"] = bool(re.search(r"if you would gain life, you gain that much life plus 1 instead", low))
        th = re.search(r"threshold\s*[\u2014-]\s*as long as there are seven or more cards in your graveyard, this creature gets \+(\d+)/\+(\d+)( and can't be blocked)?", low)
        c["threshold"] = ({"pow": int(th.group(1)), "tou": int(th.group(2)),
                           "unblockable": bool(th.group(3))} if th else None)
        pi = re.search(r"this creature gets \+(\d+)/\+(\d+) for each basic island you control", low)
        c["per_island"] = (int(pi.group(1)), int(pi.group(2))) if pi else None
        wp = re.search(r"this creature gets \+(\d+)/\+(\d+) as long as any player controls a white permanent", low)
        c["white_perm"] = (int(wp.group(1)), int(wp.group(2))) if wp else None
        l25 = re.search(r"this creature gets \+(\d+)/\+(\d+) as long as you have 25 or more life", low)
        c["life25"] = (int(l25.group(1)), int(l25.group(2))) if l25 else None
        c["cast_trigger"] = None
        ct = re.search(r"whenever you cast an instant or sorcery spell, this creature gets \+(\d+)/\+(\d+) until end of turn", low)
        if ct:
            c["cast_trigger"] = {"kind": "instant_sorcery", "pow": int(ct.group(1)), "tou": int(ct.group(2))}
        ct2 = re.search(r"whenever you cast a spell with mana value (\d+) or greater, this creature gets \+(\d+)/\+(\d+)(?: and gains (\w+))? until end of turn", low)
        if ct2:
            c["cast_trigger"] = {"kind": "cmc_ge", "n": int(ct2.group(1)), "pow": int(ct2.group(2)),
                                 "tou": int(ct2.group(3)), "kw": [ct2.group(4)] if ct2.group(4) else []}
        c["combat_damage_trigger"] = None
        if re.search(r"whenever this creature deals combat damage to a player, that player discards a card", low):
            c["combat_damage_trigger"] = {"t": "discard", "n": 1}
        elif re.search(r"whenever this creature deals combat damage to a player, that player loses life equal to the number of creature cards in your graveyard", low):
            c["combat_damage_trigger"] = {"t": "lose_grave_creatures"}
        al = re.search(r"afterlife (\d+)", low)
        if al:
            c["death_ops"] = list(c.get("death_ops") or []) + [
                {"t": "token", "n": int(al.group(1)), "pow": 1, "tou": 1,
                 "flying": True, "color": "W"}]
        return c

    # -------------------------------------------------------------- parsing
    def parse_ops(self, card):
        txt = card["oracle"]
        low = txt.lower()
        # Modal spells: "Choose one — • ... • ...".  Keep the modes separate so
        # the engine picks one legal mode instead of applying every bullet.
        if ("choose one" in low or "choose two" in low or "choose one or both" in low) and "•" in txt:
            modes = []
            for part in re.split(r"•", txt)[1:]:
                part = part.strip()
                if not part:
                    continue
                temp = dict(card)
                temp["oracle"] = part
                mops = self._parse_single(temp)
                if mops:
                    modes.append(mops)
            if modes:
                card["modes"] = modes
                return []
        return self._parse_single(card)

    def _parse_single(self, card):
        txt = card["oracle"]
        low = txt.lower()
        ops = []
        # Removal / bounce / exile effects.  Bouncing a permanent you control is
        # not removal of an opponent's creature.
        bounce = re.search(r"return target ([^.]*?) to (?:its|their) owner'?s hand", low)
        if bounce:
            clause = bounce.group(1)
            if "you control" not in clause:
                ops.append({"t": "remove", "how": "bounce"})
            # Bouncing your own permanent is not removal of an opponent's card.
        elif (re.search(r"(?:destroy|exile) target (?:attacking, blocking, or tapped )?(?:creature|token creature|nontoken creature)", low) \
                or re.search(r"(?:destroy|exile) target creature", low) \
                or re.search(r"exile target creature", low) \
                or re.search(r"exile target nonland permanent", low) \
                or re.search(r"exile target permanent", low) \
                or re.search(r"destroy target (?:nonland )?permanent", low)):
            # Skip artifact/enchantment-only removal and own-creature blink
            # effects ("exile target creature you control").
            if not re.search(r"(?:destroy|exile) target artifact or enchantment\.?$", low.strip()) \
                    and not re.search(r"(?:destroy|exile) target [^.]*?you control", low):
                how = "exile" if re.search(r"\bexile\b", low) else "destroy"
                ops.append({"t": "remove", "how": how})
        # Edict effects: target opponent sacrifices a creature.
        if re.search(r"(?:target opponent|target player|each opponent) sacrifices (?:a|an) creature", low):
            ops.append({"t": "sacrifice"})
        elif re.search(r"each player sacrifices (?:a|an) creature", low):
            ops.append({"t": "sacrifice"})
            ops.append({"t": "self_sacrifice"})
        # Damage.
        dm = re.search(r"deals? (\d+|x) damage", low)
        if dm:
            n = dm.group(1)
            amount = None if n == "x" else int(n)
            can_face = bool(re.search(r"any target|target player|target opponent|each opponent|each player", low))
            can_creature = bool(re.search(r"any target|target creature|each creature", low))
            ops.append({"t": "damage", "n": amount, "face": can_face, "creature": can_creature,
                        "all_opp": bool(re.search(r"each creature (?:you don't control|your opponents control|target player controls|that player controls)", low)),
                        "all_own": bool(re.search(r"each creature you control", low))})
        # Draw.
        d = re.search(r"\bdraw (a|an|one|two|three|four|five|six|seven|\d+) cards?", low)
        if d and "target player draws" not in low and "that player draws" not in low:
            ops.append({"t": "draw", "n": numword(d.group(1))})
        # Own life gain.
        g = re.search(r"you gain (\d+) life", low)
        if g:
            ops.append({"t": "gain", "n": int(g.group(1))})
        # Opponent life loss (without assuming the caster also gains life).
        lose = re.search(r"(?:each opponent|target opponent|that player|an opponent)[^.]*? loses (\d+) life", low)
        if lose:
            ops.append({"t": "lose", "n": int(lose.group(1))})
        # Explicit drain where the caster also gains the same fixed amount.
        dr = re.search(r"each opponent loses (\d+) life and you gain that much life", low)
        if dr:
            ops.append({"t": "drain", "n": int(dr.group(1))})
        # Discard, mill, scry/surveil and tap/untap effects.
        disc = re.search(r"(?:target opponent|target player|each opponent) discards? (a|an|one|two|three|\d+) cards?", low)
        if disc:
            ops.append({"t": "discard", "n": numword(disc.group(1))})
        elif re.search(r"discard (a|an|one|two|three|\d+) cards?", low) and "you discard" in low:
            ops.append({"t": "self_discard", "n": numword(re.search(r"discard (a|an|one|two|three|\d+) cards?", low).group(1))})
        mill = re.search(r"\bmills? (a|an|one|two|three|four|five|six|\d+) cards?", low)
        if mill:
            target = "opp" if ("target player" in low or "that player" in low or "target opponent" in low) and "you mill" not in low else "self"
            ops.append({"t": "mill", "n": numword(mill.group(1)), "target": target})
        # Recursion from your own graveyard (return a card to hand).
        if re.search(r"return target (?:permanent|creature|artifact|enchantment|land|instant(?: or sorcery)?|sorcery) card from your graveyard to your hand", low):
            ops.append({"t": "regrow"})
        # Look at the top two cards: take one and mill the other.
        if re.search(r"look at the top (?:two|2) cards of your library", low) and \
                re.search(r"put (?:one of them|one) into your hand", low):
            ops.append({"t": "draw", "n": 1})
            ops.append({"t": "mill", "n": 1, "target": "self"})
        # Search for a basic land (ramp / land fixing).
        if re.search(r"search your library for (?:a|an|up to (?:two|three|four)) (?:basic )?land card", low):
            ops.append({"t": "search_land"})
        # Each player discards -> both players discard one.
        if re.search(r"each player discards? (a|an|one|two|three|\d+) cards?", low):
            w = re.search(r"each player discards? (a|an|one|two|three|\d+) cards?", low)
            ops.append({"t": "discard", "n": numword(w.group(1))})
            ops.append({"t": "self_discard", "n": numword(w.group(1))})
        surv = re.search(r"(?:surveil|scry) (\d+|a|one|two|three)", low)
        if surv:
            ops.append({"t": "surveil", "n": numword(surv.group(1)),
                        "mill": "surveil" in low})
        if re.search(r"tap (?:up to (?:one|two) )?target creature", low):
            ops.append({"t": "tap"})
        if re.search(r"untap (?:up to (?:one|two) )?target creature", low) or \
                re.search(r"untap it", low):
            ops.append({"t": "untap"})
        # Fight: target creature you control fights another target creature.
        if re.search(r"\bfights? target creature", low) or re.search(r"\bfights? another target creature", low):
            if "you control" in low or "target creature you control" in low:
                ops.append({"t": "fight"})
        # Tokens.
        for tm in re.finditer(r"create ([^.]*?)creature tokens?", low):
            chunk = tm.group(1)
            pm = re.search(r"(\d+)\s*/\s*(\d+)", chunk)
            if pm:
                cm = re.match(r"\s*(a|an|one|two|three|four|five|six|\d+)", chunk)
                cnt = numword(cm.group(1)) if cm else 1
                tcol = card.get("pack_col", "W")
                for cname, cleft in (("white", "W"), ("blue", "U"), ("black", "B"),
                                     ("red", "R"), ("green", "G")):
                    if cname in chunk:
                        tcol = cleft
                        break
                ops.append({"t": "token", "n": cnt, "pow": int(pm.group(1)), "tou": int(pm.group(2)),
                            "flying": "flying" in chunk, "color": tcol})
        # +1/+1 counters on own creatures / target.  Skip conditional
        # "instead put" wording so modal/replacement text is not double-counted.
        if re.search(r"put (?:a |one |two |\d+ )?\+1/\+1 counters? on", low) and "instead put" not in low:
            if "each creature you control" in low:
                ops.append({"t": "pump", "all": True, "pow": 1, "tou": 1, "permanent": True})
            elif re.search(r"target creature", low):
                count = 2 if re.search(r"put two \+1/\+1 counters", low) else 1
                mt = 2 if re.search(r"(?:each of )?up to two target creatures", low) else 1
                ops.append({"t": "pump", "all": False, "pow": count, "tou": count,
                            "permanent": True, "max_targets": mt})
            elif re.search(r"this creature", low):
                count = 2 if re.search(r"put two \+1/\+1 counters", low) else 1
                ops.append({"t": "self_counters", "n": count})
        # -1/-1 counters on a target or this creature.
        neg = re.search(r"put (?:a |one |two |three |four |five |six |\d+ )?-1/-1 counters? on", low)
        if neg:
            word = re.search(r"put (a|an|one|two|three|four|five|six|\d+) -1/-1 counters? on", low)
            n = numword(word.group(1)) if word else 1
            if "target creature" in low:
                ops.append({"t": "minus_counters", "n": n})
            elif "this creature" in low:
                ops.append({"t": "self_counters", "n": -n})
        # Aura/equipment static boost.
        am = re.search(r"(?:enchanted|equipped) creature gets \+(\d+)/\+(\d+)", low)
        if am:
            ops.append({"t": "aura", "pow": int(am.group(1)), "tou": int(am.group(2))})
        # Target creature gets +X/+Y or -X/-Y until end of turn (with optional
        # controller wording such as "target creature you control gets").
        pm = re.search(r"target creature(?: you control| an opponent controls)? gets \+(\d+)/\+(\d+)", low)
        if pm:
            ops.append({"t": "pump", "all": False, "pow": int(pm.group(1)), "tou": int(pm.group(2)),
                        "permanent": False})
        mm = re.search(r"target creature(?: you control| an opponent controls)? gets -(\d+)/-(\d+)", low)
        if mm:
            ops.append({"t": "debuff", "pow": int(mm.group(1)), "tou": int(mm.group(2))})
        # "It gets +X/+Y" in triggers: treat as a pump on one own creature.
        itp = re.search(r"\bit gets \+(\d+)/\+(\d+)", low)
        if itp and not pm:
            ops.append({"t": "pump", "all": False, "pow": int(itp.group(1)), "tou": int(itp.group(2)),
                        "permanent": False})
        # Keyword grants: "target creature ... gains hexproof / deathtouch and
        # lifelink / trample and haste ... until end of turn".
        gm = re.search(r"target ([A-Z][a-z]+) gains?", card["oracle"])
        if (re.search(r"\bgains?\b", low) and "target creature" in low) or \
                (re.search(r"\bgains?\b", low) and re.search(r"target (?:another )?[A-Za-z]+ you control", card["oracle"])) or \
                gm:
            tail = low[low.find("gains"):]
            tail = tail.split(".")[0]
            gkw = []
            for phrase, name in EVERGREEN_WORDS:
                if phrase in tail and name != "protection":
                    gkw.append(name)
            gprot = parse_protection(tail)
            if "protection" in tail and not gprot:
                gprot = {"*"}
            if gkw or gprot:
                ops.append({"t": "grant", "kw": gkw, "protection": sorted(gprot),
                            "filter": gm.group(1).lower() if gm else None})
        # "This creature gets +X/+Y until end of turn" (attack triggers, etc.).
        sp = re.search(r"this creature gets \+(\d+)/\+(\d+) until end of turn", low)
        if sp:
            ops.append({"t": "pump", "all": False, "pow": int(sp.group(1)), "tou": int(sp.group(2)),
                        "permanent": False, "self": True})
        # Valley Rotcaller: each opponent loses X life and you gain X life.
        dx = re.search(r"each opponent loses x life and you gain x life, where x is the number of other ([\w, ]+?) you control", low)
        if dx:
            types = [t.strip().lower().rstrip("s") for t in re.split(r",| and ", dx.group(1)) if t.strip()]
            ops.append({"t": "drain_x", "types": types})
        # Gravelgill Scoundrel: tap another creature, then can't be blocked.
        if re.search(r"tap another untapped creature you control\. if you do, this creature can't be blocked this turn", low):
            ops.append({"t": "unblockable"})
        # Flock Impostor: return another creature you control to hand.
        if re.search(r"return up to one other target creature you control to its owner'?s hand", low):
            ops.append({"t": "bounce_own"})
        # Rambunctious Mutt: destroy target artifact or enchantment.
        if re.search(r"(?:destroy|exile) target artifact or enchantment(?: an opponent controls)?", low):
            ops.append({"t": "remove_perm"})
        return ops

    def parse_trigger(self, card, kind):
        """Parse simple attack/dies triggers from the card's rules text."""
        if not card.get("is_permanent") or not card.get("oracle"):
            return []
        if kind == "attack":
            pat = r"when(?:ever)? (?:this creature|~|it) attacks"
        else:
            pat = r"when(?:ever)? (?:this creature|~|it) dies"
        ops = []
        for sentence in re.split(r"(?<=\.)\s+", card["oracle"]):
            low = sentence.lower()
            m = re.search(pat, low)
            if not m:
                continue
            clause = sentence[m.end():].lstrip(" ,;:")
            if not clause:
                continue
            temp = dict(card)
            temp["oracle"] = clause
            toks = self.parse_ops(temp)
            if "seven or more cards in your graveyard" in clause.lower():
                for op in toks:
                    op["threshold"] = True
            ops.extend(toks)
        return ops

    def parse_etb(self, card):
        if not card["is_permanent"] or not card["oracle"]:
            return []
        low = card["oracle"].lower()
        if "enters" not in low:
            return []
        extra = []
        # "This creature enters with ... counters" replacement effects.
        m = re.search(r"enters with (a|an|one|two|three|four|five|six|seven|\d+) (\+1/\+1|-1/-1) counters?", low)
        if m:
            n = numword(m.group(1))
            if m.group(2) == "-1/-1":
                n = -n
            extra.append({"t": "self_counters", "n": n})
        # Keep only sentences that describe an enters-the-battlefield trigger.
        parts = re.split(r"(?<=\.)\s+", card["oracle"])
        chosen = []
        take_next = False
        for part in parts:
            pl = part.lower()
            if take_next and re.match(r"^(?:you |then |if you do|each |draw |create |gain |lose )", pl.strip()):
                chosen.append(part)
                take_next = False
                continue
            take_next = False
            if "enters" in pl and re.search(r"\bwhen\b|\bwhenever\b", pl):
                chosen.append(part)
                take_next = True
        if not chosen:
            return extra
        temp = dict(card)
        temp["oracle"] = " ".join(chosen)
        ops = self.parse_ops(temp)
        ops.extend(extra)
        return ops

    def parse_static(self, card):
        """Global or lord boost from a permanent's rules text."""
        if not card["is_permanent"]:
            return None
        low = card["oracle"].lower()
        if re.search(r"creatures you control with power or toughness 1 or less can't be blocked", low):
            return {"unblockable_small": True}
        m = re.search(r"other creatures you control with flying get \+(\d+)/\+(\d+)", low)
        if m:
            return {"other": True, "flying_only": True, "pow": int(m.group(1)), "tou": int(m.group(2))}
        # Check "other ..." wording first so a lord that says "other creatures
        # you control get +1/+1" does not boost itself.
        m = re.search(r"other (?:[^.]*? )?creatures you control get \+(\d+)/\+(\d+)", low)
        if m:
            return {"other": True, "pow": int(m.group(1)), "tou": int(m.group(2))}
        m = re.search(r"other [^.]*? you control get \+(\d+)/\+(\d+)", low)
        if m:
            return {"other": True, "pow": int(m.group(1)), "tou": int(m.group(2))}
        m = re.search(r"(?<!other )creatures you control get \+(\d+)/\+(\d+)", low)
        if m:
            return {"global": True, "pow": int(m.group(1)), "tou": int(m.group(2))}
        m = re.search(r"creatures your opponents control get -(\d+)/-(\d+)", low)
        if m:
            return {"opp_debuff": True, "pow": int(m.group(1)), "tou": int(m.group(2))}
        return None


class CardInst:
    """A card instance on the battlefield."""
    def __init__(self, card, owner, uid, token=False):
        self.card = card
        self.name = card["name"]
        self.owner = owner
        self.uid = uid
        self.token = token
        self.counters = 0
        self.temp_pow = 0
        self.temp_tou = 0
        self.tapped = False
        self.sick = not card.get("haste", False)
        self.entered_t = 0
        self.boosts = []  # permanent aura/equipment bonuses (pow, tou)
        self.damage = 0
        self.img = card.get("img", "")
        self.pt_text = ""
        self.base_pow = card.get("pow") or 0
        self.base_tou = card.get("tou") or 0
        self.kw = set(card.get("kw") or [])
        self.dynamic_pt = card.get("dynamic_pt", False)
        self.defender = "defender" in self.kw
        self.temp_kw = set()
        self.temp_protection = set()
        self.temp_unblockable = False
        self.lethal = False

    def has(self, k):
        if k in self.kw or k in self.temp_kw:
            return True
        if self.card.get(k):
            return True
        return bool(self.card.get(k.replace(" ", "_")))


class Player:
    def __init__(self, name, world, pair, db, seed, side):
        self.name = name
        self.world = world
        self.pair = pair
        self.side = side
        self.db = db
        self.rng = random.Random(seed)
        self.life = 20
        self.library = []
        self.hand = []
        self.creatures = []
        self.other_permanents = []
        self.graveyard = []
        self.lands = []  # colours in play
        self.land_drop = False
        self.pool = []
        self.decked = False
        self.uid = 0
        # 40-card deck: all 24 nonland cards of the two colours, 8 basics each.
        for col in pair:
            for card in db.by_world[world][col]:
                self.library.append(card)
            for _ in range(8):
                self.library.append({"_land": col, "name": LAND_COLOR[col]})
        self.rng.shuffle(self.library)
        for _ in range(7):
            self.draw()

    def draw(self, log_list=None):
        if not self.library:
            self.decked = True
            return None
        c = self.library.pop()
        self.hand.append(c)
        return c

    def lands_in_hand(self):
        return [c["_land"] for c in self.hand if c.get("_land")]

    def nonland_hand(self):
        return [c for c in self.hand if not c.get("_land")]


class Game:
    def __init__(self, A, B, mid, gi, round_no, first_side):
        self.players = {"a": A, "b": B}
        self.first_side = first_side
        self.round_no = round_no
        self.mid = mid
        self.gi = gi
        self.log = []
        self.active_side = first_side
        self.current_round = 1
        self.turn_no = {"a": 0, "b": 0}
        self.uid = 0
        self.over = False
        self.pending_taps = []
        self.pending_buffs = []

    def other(self, side):
        return "b" if side == "a" else "a"

    def name(self, side):
        return self.players[side].name

    def board_counts(self):
        return [len(self.players["a"].creatures), len(self.players["b"].creatures)]

    def snap(self, ev):
        ev["_life"] = [max(0, self.players["a"].life), max(0, self.players["b"].life)]
        ev["_board"] = self.board_counts()
        ev["_active"] = self.name(self.active_side)
        return ev

    def add_tap(self, player, before, after):
        spent = spent_colours(before, after)
        if not spent:
            return
        if self.pending_taps and self.pending_taps[-1]["who"] == player.name:
            self.pending_taps[-1]["colors"].extend(spent)
        else:
            self.pending_taps.append({"who": player.name, "colors": spent})

    def flush_taps(self, card, player):
        if self.pending_taps:
            self.add({"k": "burn", "who": player.name, "card": card["name"],
                      "img": card.get("img", ""), "dmg": 0, "target": "",
                      "timg": "", "tdmg": 0})

    def add(self, ev):
        ev["t"] = self.current_round
        if self.pending_buffs:
            ev["buffs"] = self.pending_buffs
            self.pending_buffs = []
        if self.pending_taps:
            ev["taps"] = self.pending_taps
            self.pending_taps = []
        self.log.append(self.snap(ev))
        return ev

    def unit_pow(self, u):
        p = u.base_pow
        if u.dynamic_pt:
            p = len(self.players[u.owner].lands)
        for b in u.boosts:
            p += b[0]
        if u.card.get("static"):
            pass
        p += u.counters + u.temp_pow
        # Lord bonuses from other creatures / permanents.
        p += self.lord_bonus(u)[0]
        # Conditional bonuses from the card's own text.
        c = u.card
        th = c.get("threshold")
        if th and len(self.players[u.owner].graveyard) >= 7:
            p += th["pow"]
        pi = c.get("per_island")
        if pi:
            p += pi[0] * self.players[u.owner].lands.count("U")
        wp = c.get("white_perm")
        if wp and self.any_white_permanent():
            p += wp[0]
        l25 = c.get("life25")
        if l25 and self.players[u.owner].life >= 25:
            p += l25[0]
        # Opponent debuffs (e.g. "Creatures your opponents control get -1/-0").
        for side in ("a", "b"):
            if side == u.owner:
                continue
            q = self.players[side]
            for other in q.creatures:
                st = other.card.get("static") or {}
                if st.get("opp_debuff"):
                    p -= st["pow"]
            for perm in q.other_permanents:
                st = perm.get("static") or {}
                if st.get("opp_debuff"):
                    p -= st["pow"]
        return max(0, p)

    def unit_tou_raw(self, u):
        t = u.base_tou
        if u.dynamic_pt:
            t = len(self.players[u.owner].lands)
        for b in u.boosts:
            t += b[1]
        t += u.counters + u.temp_tou
        t += self.lord_bonus(u)[1]
        c = u.card
        th = c.get("threshold")
        if th and len(self.players[u.owner].graveyard) >= 7:
            t += th["tou"]
        pi = c.get("per_island")
        if pi:
            t += pi[1] * self.players[u.owner].lands.count("U")
        wp = c.get("white_perm")
        if wp and self.any_white_permanent():
            t += wp[1]
        l25 = c.get("life25")
        if l25 and self.players[u.owner].life >= 25:
            t += l25[1]
        for side in ("a", "b"):
            if side == u.owner:
                continue
            q = self.players[side]
            for other in q.creatures:
                st = other.card.get("static") or {}
                if st.get("opp_debuff"):
                    t -= st["tou"]
            for perm in q.other_permanents:
                st = perm.get("static") or {}
                if st.get("opp_debuff"):
                    t -= st["tou"]
        return t

    def unit_tou(self, u):
        return max(0, self.unit_tou_raw(u) - u.damage)

    def is_dead(self, u):
        raw = self.unit_tou_raw(u)
        if raw <= 0:
            return True
        if u.has("indestructible"):
            return False
        if u.lethal:
            return True
        return u.damage >= raw

    def lord_bonus(self, u):
        bp = bt = 0
        p = self.players[u.owner]
        for other in p.creatures:
            st = other.card.get("static")
            if not st:
                continue
            if st.get("other") and other is u:
                continue
            if st.get("flying_only") and not self.has_flying(u):
                continue
            if st.get("global") or st.get("other"):
                bp += st["pow"]
                bt += st["tou"]
        for perm in p.other_permanents:
            st = perm.get("static")
            if st and st.get("global"):
                bp += st["pow"]
                bt += st["tou"]
        return bp, bt

    def make_token(self, owner_side, name, pow_, tou_, kw=None, img=""):
        c = {"name": name, "type": "Creature — Token", "oracle": "", "mana": "",
             "cmc": 0, "cost": (0, {}), "colors": [], "img": img, "pow": pow_, "tou": tou_,
             "kw": set(kw or []), "pack_col": "W", "world": "", "is_creature": True,
             "is_land": False, "basic": False, "is_instant_sorcery": False,
             "is_permanent": True, "is_aura_equip": False, "score": 0.0, "faces": [],
             "ops": [], "etb_ops": [], "static": None, "counter_spell": False,
             "haste": "haste" in (kw or []), "flying": "flying" in (kw or []),
             "reach": "reach" in (kw or []), "trample": False, "deathtouch": False,
             "lifelink": False, "vigilance": False, "first_strike": False,
             "double_strike": False, "defender": False, "menace": False, "prowess": False,
             "dynamic_pt": False, "hexproof": False, "hexproof_from": set(),
             "indestructible": False, "protection": set(), "ward": None, "flash": False,
             "equip_cost": None, "counter_spell": False, "counter_creature_only": False,
             "counter_noncreature_only": False}
        self.uid += 1
        u = CardInst(c, owner_side, self.uid, token=True)
        u.sick = not c["haste"]
        u.entered_t = self.turn_no[owner_side]
        u.pt_text = "%d/%d" % (pow_, tou_)
        return u

    def add_creature(self, side, card):
        self.uid += 1
        u = CardInst(card, side, self.uid)
        if card.get("enters_tapped"):
            u.tapped = True
        u.entered_t = self.turn_no[side]
        u.pt_text = ("%s/%s" % (card.get("pow"), card.get("tou"))
                     if card.get("pow") is not None and card.get("tou") is not None else "")
        self.players[side].creatures.append(u)
        return u

    # ------------------------------------------------------------ effects
    def can_pay_ward(self, side, u):
        ward = u.card.get("ward")
        if not ward:
            return True
        p = self.players[side]
        if ward.get("life"):
            return p.life > ward["life"]
        return can_pay(ward["cost"], p.pool) is not None

    def pay_ward(self, side, u):
        ward = u.card.get("ward")
        if not ward:
            return True
        p = self.players[side]
        if ward.get("life"):
            if p.life <= ward["life"]:
                return False
            p.life -= ward["life"]
            return True
        before = list(p.pool)
        rem = can_pay(ward["cost"], p.pool)
        if rem is None:
            return False
        self.add_tap(p, before, rem)
        p.pool = rem
        return True

    def has_flying(self, u):
        if u.has("flying"):
            return True
        if u.card.get("flying_if_artifact"):
            p = self.players[u.owner]
            for c in p.other_permanents:
                t = c.get("type") or ""
                if "Artifact" in t or "Enchantment" in t:
                    return True
        return False

    def any_white_permanent(self):
        for side in ("a", "b"):
            q = self.players[side]
            for u in q.creatures:
                if "W" in (u.card.get("colors") or []):
                    return True
            for c in q.other_permanents:
                if "W" in (c.get("colors") or []):
                    return True
        return False

    def life_gain_bonus(self, side):
        p = self.players[side]
        n = 0
        for u in p.creatures:
            if u.card.get("life_plus_one"):
                n += 1
        for c in p.other_permanents:
            if c.get("life_plus_one"):
                n += 1
        return n

    def is_protected(self, u, source_card):
        if source_card is None:
            return False
        prot = set(u.card.get("protection") or []) | set(u.temp_protection)
        if "*" in prot:
            return True
        return bool(prot & set(source_card.get("colors") or []))

    def legal_opp_targets(self, side, card):
        foe = self.players[self.other(side)]
        cands = list(foe.creatures)
        if card is None:
            return cands
        src_cols = set(card.get("colors") or [])
        kept = []
        for c in cands:
            # Hexproof and protection: cannot be targeted by the opponent.
            if c.has("hexproof"):
                continue
            hx_from = set(c.card.get("hexproof_from") or [])
            if src_cols & hx_from:
                continue
            if self.is_protected(c, card):
                continue
            # Ward: the spell or ability is countered unless the caster can
            # pay the ward cost.
            if not self.can_pay_ward(side, c):
                continue
            kept.append(c)
        return kept

    def target_opp_creature(self, side, op=None, card=None):
        foe = self.players[self.other(side)]
        if not foe.creatures:
            return None
        cands = self.legal_opp_targets(side, card)
        low = op.get("_low", "") if op else ""
        m = re.search(r"power (\d+) or (greater|less)", low)
        if m:
            n = int(m.group(1))
            if m.group(2) == "greater":
                cands = [c for c in cands if self.unit_pow(c) >= n]
            else:
                cands = [c for c in cands if self.unit_pow(c) <= n]
        if not cands:
            return None
        return max(cands, key=lambda c: (self.unit_pow(c) + self.unit_tou(c), c.name))

    def target_own_creature(self, side):
        p = self.players[side]
        if not p.creatures:
            return None
        return max(p.creatures, key=lambda c: (self.unit_pow(c) + self.unit_tou(c), c.name))

    def apply_ops(self, side, card, ops, source_kind, etb_target=None, source_unit=None):
        """Apply parsed effects. Returns list of emitted log events (already added)."""
        p = self.players[side]
        foe_side = self.other(side)
        foe = self.players[foe_side]
        events = []
        has_pump = any(o.get("t") == "pump" for o in ops)

        def find_source():
            if source_unit is not None and source_unit in p.creatures:
                return source_unit
            for cand in reversed(p.creatures):
                if cand.card is card or cand.card.get("name") == card.get("name"):
                    return cand
            return None
        for op in ops:
            if self.over:
                break
            kind = op["t"]
            if kind == "remove":
                tgt = etb_target if etb_target is not None else self.target_opp_creature(side, op, card)
                if tgt is None:
                    continue
                if op.get("how") == "destroy" and tgt.has("indestructible"):
                    continue
                if not self.pay_ward(side, tgt):
                    continue
                if tgt in foe.creatures:
                    foe.creatures.remove(tgt)
                    foe.graveyard.append(tgt.card)
                ev = self.add({"k": "remove", "who": p.name, "card": card["name"],
                               "img": card.get("img", ""), "target": tgt.name,
                               "timg": tgt.img, "dmg": 0})
                events.append(ev)
            elif kind == "damage":
                amount = op["n"]
                if amount is None:
                    amount = 0
                if amount <= 0:
                    continue
                done_face = False
                if op.get("all_opp") and foe.creatures:
                    ev = self.add({"k": "burn", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "dmg": 0,
                                   "target": "", "timg": "", "tdmg": 0})
                    events.append(ev)
                    for c in list(foe.creatures):
                        self.deal_to_creature(c, amount, card)
                        if self.is_dead(c):
                            self.kill_creature(c, events)
                    continue
                # Prefer killing a valuable opposing creature when possible.
                tgt = None
                if op.get("creature") and foe.creatures:
                    cands = self.legal_opp_targets(side, card)
                    killable = [c for c in cands if self.unit_tou(c) <= amount or self.is_dead(c)]
                    if killable:
                        tgt = max(killable, key=lambda c: self.unit_pow(c) + self.unit_tou(c))
                    elif not op.get("face") and cands:
                        tgt = max(cands, key=lambda c: self.unit_pow(c) + self.unit_tou(c))
                if tgt is not None and not self.pay_ward(side, tgt):
                    tgt = None
                if tgt is not None:
                    self.deal_to_creature(tgt, amount, card)
                    ev = self.add({"k": "burn", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "dmg": 0,
                                   "target": tgt.name, "timg": tgt.img, "tdmg": amount})
                    events.append(ev)
                    if self.is_dead(tgt):
                        self.kill_creature(tgt, events)
                elif op.get("face"):
                    foe.life -= amount
                    done_face = True
                    ev = self.add({"k": "burn", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "dmg": amount,
                                   "target": "", "timg": "", "tdmg": 0})
                    events.append(ev)
                if done_face:
                    pass
            elif kind == "sacrifice":
                tgt = self.target_opp_creature(side, op)
                if tgt is not None:
                    foe.creatures.remove(tgt)
                    foe.graveyard.append(tgt.card)
                    ev = self.add({"k": "remove", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "target": tgt.name,
                                   "timg": tgt.img, "dmg": 0})
                    events.append(ev)
            elif kind == "self_sacrifice":
                if p.creatures:
                    victim = min(p.creatures, key=lambda c: self.unit_pow(c) + self.unit_tou(c))
                    self.kill_creature(victim, events)
            elif kind == "fight":
                own = self.target_own_creature(side)
                tgt = self.target_opp_creature(side, op, card)
                if own is not None and tgt is not None and self.pay_ward(side, tgt):
                    pw = self.unit_pow(own)
                    ot = self.unit_pow(tgt)
                    self.deal_to_creature(tgt, pw, own.card, own.has("deathtouch"))
                    self.deal_to_creature(own, ot, tgt.card, tgt.has("deathtouch"))
                    if own.has("lifelink"):
                        p.life += pw + self.life_gain_bonus(side)
                    if tgt.has("lifelink"):
                        foe.life += ot + self.life_gain_bonus(foe_side)
                    ev = self.add({"k": "burn", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "dmg": 0,
                                   "target": tgt.name, "timg": tgt.img, "tdmg": pw})
                    events.append(ev)
                    if self.is_dead(tgt):
                        self.kill_creature(tgt, events)
                    if own in p.creatures and self.is_dead(own):
                        self.kill_creature(own, events)
            elif kind == "tap":
                tgt = self.target_opp_creature(side, op, card)
                if tgt is not None and self.pay_ward(side, tgt):
                    tgt.tapped = True
            elif kind == "untap":
                tgt = self.target_own_creature(side)
                if tgt is not None:
                    tgt.tapped = False
            elif kind == "self_counters":
                src = find_source()
                if src is not None:
                    src.counters += op["n"]
                    events.append(self.add({"k": "pump", "who": p.name, "card": card["name"],
                                            "img": card.get("img", ""), "target": src.name,
                                            "timg": src.img, "targets": [src.name],
                                            "pow": op["n"], "tou": op["n"], "permanent": True,
                                            "ctr": src.counters, "dmg": 0}))
            elif kind == "minus_counters":
                tgt = self.target_opp_creature(side, op, card)
                if tgt is not None and self.pay_ward(side, tgt):
                    tgt.counters -= op["n"]
                    ev = self.add({"k": "burn", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "dmg": 0,
                                   "target": tgt.name, "timg": tgt.img, "tdmg": 0,
                                   "_note": "gets -%d/-%d" % (op["n"], op["n"])})
                    events.append(ev)
                    if self.is_dead(tgt):
                        self.kill_creature(tgt, events)
            elif kind == "lose":
                foe.life -= op["n"]
            elif kind == "discard":
                for _ in range(op["n"]):
                    if not foe.hand:
                        break
                    spells = [c for c in foe.hand if not c.get("_land")]
                    victim = max(spells or foe.hand, key=lambda c: c.get("cmc", 0))
                    foe.hand.remove(victim)
                    foe.graveyard.append(victim)
            elif kind == "self_discard":
                for _ in range(op["n"]):
                    if not p.hand:
                        break
                    spells = [c for c in p.hand if not c.get("_land")]
                    victim = min(spells or p.hand, key=lambda c: c.get("cmc", 0))
                    p.hand.remove(victim)
                    p.graveyard.append(victim)
            elif kind == "mill":
                target = foe if op.get("target") == "opp" else p
                for _ in range(op["n"]):
                    if not target.library:
                        target.decked = True
                        break
                    target.graveyard.append(target.library.pop())
            elif kind == "surveil":
                # Simplified surveil: put nonland cards from the top into the
                # graveyard.  Scry is tracked as a no-op here.
                if op.get("mill"):
                    for _ in range(min(op["n"], len(p.library))):
                        top = p.library[-1]
                        if top.get("_land") or top.get("land") or top.get("basic"):
                            break
                        p.graveyard.append(p.library.pop())
            elif kind == "regrow":
                # Return the best nonland card from our graveyard to hand.
                grave = [c for c in p.graveyard if not c.get("_land") and c.get("name")]
                if grave:
                    best = max(grave, key=lambda c: (c.get("cmc") or 0, c.get("score") or 0))
                    p.graveyard.remove(best)
                    p.hand.append(best)
            elif kind == "search_land":
                for i in range(len(p.library) - 1, -1, -1):
                    c = p.library[i]
                    if c.get("_land") or c.get("land") or c.get("basic"):
                        p.library.pop(i)
                        p.hand.append(c)
                        break
            elif kind == "draw":
                for _ in range(op["n"]):
                    p.draw()
                    if p.decked:
                        break
            elif kind == "gain":
                p.life += op["n"] + self.life_gain_bonus(side)
            elif kind == "drain":
                foe.life -= op["n"]
                p.life += op["n"] + self.life_gain_bonus(side)
            elif kind == "token":
                tinfo = token_art(card, op)
                kw = [str(k).lower() for k in ((tinfo or {}).get("keywords") or [])]
                if not kw and op.get("flying"):
                    kw = ["flying"]
                timg = (tinfo or {}).get("img") or card.get("img", "")
                for _ in range(op["n"]):
                    nm = "%d/%d %s Token" % (op["pow"], op["tou"], COLOR_TOKEN.get(op.get("color", "W"), "white"))
                    tok = self.make_token(side, nm, op["pow"], op["tou"], kw=kw, img=timg)
                    p.creatures.append(tok)
                    ev = self.add({"k": "creature", "who": p.name, "card": tok.name,
                                   "pt": tok.pt_text, "img": tok.img, "token": True, "ctr": 0,
                                   "kw": sorted(tok.kw)})
                    events.append(ev)
            elif kind == "pump":
                if op.get("threshold") and len(p.graveyard) < 7:
                    continue
                if op.get("self"):
                    src = find_source()
                    targets = [src] if src is not None else []
                elif op.get("all"):
                    targets = list(p.creatures)
                else:
                    n = min(int(op.get("max_targets") or 1), len(p.creatures))
                    targets = sorted(p.creatures, key=lambda c: (self.unit_pow(c) + self.unit_tou(c), c.name),
                                     reverse=True)[:n]
                for tgt in targets:
                    if op.get("permanent"):
                        tgt.counters += op["pow"]
                    else:
                        tgt.temp_pow += op["pow"]
                        tgt.temp_tou += op["tou"]
                if targets:
                    events.append(self.add({"k": "pump", "who": p.name, "card": card["name"],
                                            "img": card.get("img", ""), "target": targets[0].name,
                                            "timg": targets[0].img, "dmg": 0,
                                            "targets": [t.name for t in targets],
                                            "pow": op["pow"], "tou": op["tou"],
                                            "permanent": bool(op.get("permanent")),
                                            "ctr": targets[0].counters if op.get("permanent") and len(targets) == 1 else 0}))
            elif kind == "debuff":
                tgt = self.target_opp_creature(side, op, card)
                if tgt is None or not self.pay_ward(side, tgt):
                    continue
                # -X/-Y is a power/toughness change, not damage.
                tgt.temp_pow -= op["pow"]
                tgt.temp_tou -= op["tou"]
                events.append(self.add({"k": "burn", "who": p.name, "card": card["name"],
                                        "img": card.get("img", ""), "dmg": 0,
                                        "target": tgt.name, "timg": tgt.img, "tdmg": 0,
                                        "_note": "gets -%d/-%d" % (op["pow"], op["tou"])}))
                if self.is_dead(tgt):
                    self.kill_creature(tgt, events)
            elif kind == "grant":
                tgt = None
                flt = op.get("filter")
                if flt:
                    cands = [c for c in p.creatures if flt in (c.card.get("type") or "").lower()]
                    if cands:
                        tgt = max(cands, key=lambda c: (self.unit_pow(c) + self.unit_tou(c), c.name))
                if tgt is None:
                    tgt = self.target_own_creature(side)
                if tgt is not None:
                    for k in op.get("kw") or []:
                        tgt.temp_kw.add(k)
                    prot = set(op.get("protection") or [])
                    if "*" in prot:
                        # Protection from the colour of your choice: choose the
                        # most common colour among the opponent's creatures.
                        counts = {}
                        for c in foe.creatures:
                            for col in (c.card.get("colors") or []):
                                counts[col] = counts.get(col, 0) + 1
                        if counts:
                            prot = {max(counts, key=lambda c: (counts[c], c))}
                        else:
                            prot = set()
                    tgt.temp_protection |= prot
                    if not has_pump:
                        events.append(self.add({"k": "pump", "who": p.name, "card": card["name"],
                                                "img": card.get("img", ""), "target": tgt.name,
                                                "timg": tgt.img, "dmg": 0}))
            elif kind == "drain_x":
                types = op.get("types") or []
                src = find_source()
                n = 0
                for c in p.creatures:
                    if c is src:
                        continue
                    tl = (c.card.get("type") or "").lower()
                    if any(t in tl for t in types):
                        n += 1
                if n:
                    foe.life -= n
                    p.life += n + self.life_gain_bonus(side)
            elif kind == "unblockable":
                src = find_source()
                if src is not None:
                    others = [c for c in p.creatures if c is not src and not c.tapped]
                    if others:
                        victim = min(others, key=lambda c: (self.unit_pow(c) + self.unit_tou(c), c.name))
                        victim.tapped = True
                        src.temp_unblockable = True
            elif kind == "bounce_own":
                src = find_source()
                others = [c for c in p.creatures if c is not src and not c.token]
                if others:
                    victim = min(others, key=lambda c: (self.unit_pow(c) + self.unit_tou(c), c.name))
                    p.creatures.remove(victim)
                    p.hand.append(victim.card)
                    ev = self.add({"k": "bounce", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "target": victim.name,
                                   "timg": victim.img, "dmg": 0})
                    events.append(ev)
            elif kind == "remove_perm":
                if foe.other_permanents:
                    victim = max(foe.other_permanents, key=lambda c: (c.get("cmc") or 0, c.get("name") or ""))
                    foe.other_permanents.remove(victim)
                    foe.graveyard.append(victim)
                    ev = self.add({"k": "remove_perm", "who": p.name, "card": card["name"],
                                   "img": card.get("img", ""), "target": victim.get("name", ""),
                                   "timg": victim.get("img", ""), "dmg": 0})
                    events.append(ev)
            elif kind == "aura":
                tgt = etb_target if etb_target is not None else self.target_own_creature(side)
                if tgt is not None:
                    tgt.boosts.append((op["pow"], op["tou"]))
                    events.append(self.add({"k": "pump", "who": p.name, "card": card["name"],
                                            "img": card.get("img", ""), "target": tgt.name,
                                            "timg": tgt.img, "dmg": 0}))
        return events

    def deal_to_creature(self, u, amount, source_card=None, deathtouch=False):
        if source_card is not None and self.is_protected(u, source_card):
            return
        if amount > 0:
            if deathtouch or (source_card is not None and (
                    source_card.get("deathtouch") or "deathtouch" in (source_card.get("kw") or []))):
                u.lethal = True
        u.damage += amount

    def kill_creature(self, u, events=None):
        p = self.players[u.owner]
        if u in p.creatures:
            p.creatures.remove(u)
        p.graveyard.append(u.card)
        ev = self.add({"k": "die", "who": p.name, "card": u.name, "img": u.img,
                       "token": bool(u.token)})
        if events is not None:
            events.append(ev)
        # Simple dies triggers (create a token, draw, lose life, removal...).
        dops = (u.card or {}).get("death_ops") or []
        if dops and not u.token and not self.over:
            self.apply_ops(u.owner, u.card, dops, "death")
        return ev

    # ------------------------------------------------------ spells and combat
    def ops_priority(self, side, ops, cmc):
        """Return a priority if these effects are useful now, else None."""
        p = self.players[side]
        foe = self.players[self.other(side)]
        prio = None
        for op in ops:
            t = op["t"]
            pr = None
            if t == "remove" and foe.creatures:
                pr = 100 + cmc
            elif t == "sacrifice" and foe.creatures:
                pr = 98 + cmc
            elif t == "damage":
                if op.get("face"):
                    pr = 85 + (op.get("n") or 0) - cmc * 0.5
                if op.get("creature") and foe.creatures:
                    kill = any(self.unit_tou(x) <= (op.get("n") or 0) for x in foe.creatures)
                    pr = max(pr or 0, (95 if kill else 70) + cmc * 0.5)
                if op.get("all_opp") and foe.creatures:
                    pr = max(pr or 0, 95 + cmc)
            elif t == "debuff" and foe.creatures:
                pr = 75 + cmc
            elif t == "minus_counters" and foe.creatures:
                pr = 75 + cmc
            elif t == "pump" and p.creatures:
                pr = 45 + (op.get("pow") or 0)
            elif t == "aura" and p.creatures:
                pr = 40
            elif t == "grant" and p.creatures:
                pr = 62
            elif t == "fight" and p.creatures and foe.creatures:
                pr = 92 + cmc
            elif t == "tap" and foe.creatures:
                pr = 50
            elif t == "untap" and p.creatures:
                pr = 30
            elif t in ("draw", "gain", "lose", "drain", "token", "mill",
                       "discard", "self_discard", "surveil"):
                pr = 65 if t in ("draw", "surveil") else 60
            elif t in ("regrow", "search_land", "self_sacrifice"):
                pr = 58
            elif t in ("self_counters",):
                pr = 40
            if pr is not None and (prio is None or pr > prio):
                prio = pr
        return prio

    def choose_mode(self, side, card):
        best = None
        for ops in card.get("modes") or []:
            pr = self.ops_priority(side, ops, card.get("cmc", 0))
            if pr is not None and (best is None or pr > best[0]):
                best = (pr, ops)
        return best

    def castable_candidates(self, side):
        p = self.players[side]
        foe = self.players[self.other(side)]
        out = []
        for c in list(p.nonland_hand()):
            if c.get("counter_spell") and not c.get("modes") and not c.get("ops"):
                continue
            cost = c["cost"]
            if can_pay(cost, p.pool) is None:
                continue
            if c.get("is_aura_equip"):
                if not p.creatures:
                    continue
                if not any(op["t"] == "aura" for op in c["ops"]):
                    continue
                prio = 35 + c["cmc"]
            elif c.get("is_creature"):
                prio = 55 + c.get("score", 1.0) + c["cmc"] * 0.4
            elif c.get("modes"):
                best = self.choose_mode(side, c)
                if best is None:
                    if c.get("is_permanent") and not c.get("is_instant_sorcery"):
                        prio = 15 + c["cmc"] * 0.2
                    else:
                        continue
                else:
                    prio = best[0]
            else:
                prio2 = self.ops_priority(side, c["ops"], c["cmc"])
                if prio2 is None:
                    if c.get("is_permanent") and not c.get("is_instant_sorcery"):
                        prio = 15 + c["cmc"] * 0.2
                    else:
                        continue
                else:
                    prio = prio2
            out.append((prio, c["cmc"], c))
        out.sort(key=lambda z: (-z[0], -z[1], z[2]["name"]))
        return out

    def cast_spell(self, side, card):
        p = self.players[side]
        foe = self.players[self.other(side)]
        before = list(p.pool)
        rem = can_pay(card["cost"], p.pool)
        if rem is None:
            return False
        self.add_tap(p, before, rem)
        p.pool = rem
        p.hand.remove(card)
        # Opponent may counter the spell if they hold a counterspell and can
        # pay its cost with their available lands.
        if not card.get("counter_spell") and self.try_counter(side, card):
            return True
        # "Whenever you cast ..." triggers on your creatures.
        for u in list(p.creatures):
            ct = u.card.get("cast_trigger")
            if not ct:
                continue
            ok = False
            if ct["kind"] == "instant_sorcery" and card.get("is_instant_sorcery"):
                ok = True
            elif ct["kind"] == "cmc_ge" and (card.get("cmc") or 0) >= ct["n"]:
                ok = True
            if not ok:
                continue
            u.temp_pow += ct["pow"]
            u.temp_tou += ct["tou"]
            for k in ct.get("kw") or []:
                u.temp_kw.add(k)
            self.add({"k": "pump", "who": p.name, "card": u.card["name"],
                      "img": u.card.get("img", ""), "target": u.name,
                      "timg": u.img, "targets": [u.name], "pow": ct["pow"],
                      "tou": ct["tou"], "permanent": False, "dmg": 0})
        # Prowess triggers: noncreature spell boosts creatures with prowess.
        if not card.get("is_creature"):
            buffs = []
            for u in p.creatures:
                if u.card.get("prowess") or "prowess" in u.kw:
                    u.temp_pow += 1
                    u.temp_tou += 1
                    buffs.append({"target": u.name, "pow": 1, "tou": 1})
            if buffs:
                self.pending_buffs.extend(buffs)
        if card.get("is_creature"):
            u = self.add_creature(side, card)
            ops = card.get("etb_ops") or []
            # Counters that the creature enters with.
            for op in ops:
                if op["t"] == "self_counters":
                    u.counters += op["n"]
            self.add({"k": "creature", "who": p.name, "card": card["name"],
                      "pt": u.pt_text, "img": card.get("img", ""), "ctr": u.counters})
            ops = [op for op in ops if op["t"] != "self_counters"]
            if ops:
                etgt = None
                for op in ops:
                    if op["t"] in ("remove", "damage", "debuff", "minus_counters"):
                        etgt = self.target_opp_creature(side, op, card)
                        if etgt is not None:
                            break
                self.apply_ops(side, card, ops, "etb", etb_target=etgt)
            if u in p.creatures and self.is_dead(u):
                self.kill_creature(u)
            self.flush_taps(card, p)
            return True
        if card.get("is_aura_equip"):
            equip_cost = card.get("equip_cost")
            aura_ops = [op for op in card["ops"] if op["t"] == "aura"]
            if equip_cost is not None:
                # Equipment enters, then its equip ability can be paid to
                # attach it to a creature you control.
                if p.creatures:
                    before2 = list(p.pool)
                    rem2 = can_pay(equip_cost, p.pool)
                    if rem2 is not None:
                        self.add_tap(p, before2, rem2)
                        p.pool = rem2
                        self.apply_ops(side, card, aura_ops, "spell")
                p.other_permanents.append(card)
                self.flush_taps(card, p)
                return True
            self.apply_ops(side, card, aura_ops, "spell")
            self.flush_taps(card, p)
            return True
        if card.get("modes"):
            best = self.choose_mode(side, card)
            ops = best[1] if best else []
        else:
            ops = card["ops"]
        # Spells whose own event text is not a removal/burn/pump event need a
        # visible cast event before their effects (token/draw/lifegain/drain).
        effect_has_cast_event = any(
            op["t"] in ("remove", "remove_perm", "pump", "aura", "sacrifice", "self_sacrifice",
                        "fight", "minus_counters", "grant") or
            (op["t"] == "damage" and op.get("n") and op.get("n") > 0 and
             (op.get("face") or (op.get("creature") and foe.creatures))) or
            op["t"] == "debuff"
            for op in ops)
        if not effect_has_cast_event and ops:
            self.add({"k": "burn", "who": p.name, "card": card["name"],
                      "img": card.get("img", ""), "dmg": 0, "target": "", "timg": "",
                      "tdmg": 0})
        if ops:
            self.apply_ops(side, card, ops, "spell")
        else:
            self.add({"k": "burn", "who": p.name, "card": card["name"],
                      "img": card.get("img", ""), "dmg": 0, "target": "", "timg": "",
                      "tdmg": 0})
        if card.get("is_permanent") and not card.get("is_instant_sorcery"):
            p.other_permanents.append(card)
        self.flush_taps(card, p)
        return True

    def try_counter(self, side, card):
        """The defending player counters the spell if able."""
        foe_side = self.other(side)
        foe = self.players[foe_side]
        for cc in list(foe.nonland_hand()):
            if not cc.get("counter_spell"):
                continue
            if cc.get("counter_creature_only") and not card.get("is_creature"):
                continue
            if cc.get("counter_noncreature_only") and card.get("is_creature"):
                continue
            before = list(foe.pool)
            rem = can_pay(cc["cost"], foe.pool)
            if rem is None:
                continue
            self.add_tap(foe, before, rem)
            foe.pool = rem
            foe.hand.remove(cc)
            foe.graveyard.append(cc)
            self.players[side].graveyard.append(card)
            self.add({"k": "counter", "who": foe.name, "card": cc["name"],
                      "img": cc.get("img", ""), "target": card["name"],
                      "timg": card.get("img", ""), "dmg": 0})
            return True
        return False

    def play_land(self, side):
        p = self.players[side]
        if p.land_drop:
            return False
        lands = p.lands_in_hand()
        if not lands:
            return False
        demand = {c: 0 for c in COLORS}
        for c in p.nonland_hand():
            _, pips = c["cost"]
            for col, n in pips.items():
                demand[col] = demand.get(col, 0) + n
        in_play = {c: p.lands.count(c) for c in COLORS}
        def val(col):
            return demand.get(col, 0) * 2 - in_play.get(col, 0) * 3
        col = max(lands, key=lambda c: (val(c), -COLORS.index(c), COLORS.index(c)))
        # Remove one matching land card from hand.
        for c in list(p.hand):
            if c.get("_land") == col:
                p.hand.remove(c)
                break
        p.lands.append(col)
        p.land_drop = True
        self.add({"k": "land", "who": p.name, "n": len(p.lands), "name": LAND_COLOR[col],
                  "color": col})
        return True

    def combat(self, side):
        p = self.players[side]
        foe_side = self.other(side)
        foe = self.players[foe_side]
        attackers = []
        for u in p.creatures:
            if u.tapped or u.sick or u.has("defender"):
                continue
            if self.unit_pow(u) <= 0:
                continue
            attackers.append(u)
        if not attackers:
            return
        for u in attackers:
            if not u.has("vigilance"):
                u.tapped = True
        # Attack triggers resolve before the defender declares blockers.
        for u in list(attackers):
            if u in p.creatures and (u.card or {}).get("attack_ops") and not self.over:
                self.apply_ops(side, u.card, u.card["attack_ops"], "attack", source_unit=u)
        attackers = [u for u in attackers if u in p.creatures]
        if not attackers:
            return
        # Mentor: when this creature attacks, put a +1/+1 counter on another
        # attacking creature with lesser power.
        for u in list(attackers):
            if u not in p.creatures or not u.card.get("mentor"):
                continue
            others = [a for a in attackers if a is not u and a in p.creatures
                      and self.unit_pow(a) < self.unit_pow(u)]
            if others:
                tgt = max(others, key=lambda a: (self.unit_pow(a), self.unit_tou(a), a.name))
                tgt.counters += 1
                self.add({"k": "pump", "who": p.name, "card": u.card["name"],
                          "img": u.card.get("img", ""), "target": tgt.name,
                          "timg": tgt.img, "targets": [tgt.name], "pow": 1, "tou": 1,
                          "permanent": True, "ctr": tgt.counters, "dmg": 0})
        board_before_combat = self.board_counts()
        pre_life = [max(0, self.players["a"].life), max(0, self.players["b"].life)]
        # Attackers are declared before blockers are declared.
        attack_ev = self.add({"k": "attack", "who": p.name, "dmg": 0,
                              "life": pre_life[1 if side == "a" else 0],
                              "n": len(attackers),
                              "attackers": [u.name for u in attackers],
                              "tapped": [u.name for u in attackers if u.tapped], "gain": 0})
        # Defender chooses blockers.
        blockers = [u for u in foe.creatures if not u.tapped]
        assignments = {}  # attacker uid -> list of blockers
        used = set()
        def can_block(atk, blk):
            if blk.uid in used:
                return False
            if atk.temp_unblockable:
                return False
            if atk.card.get("threshold") and atk.card["threshold"].get("unblockable") \
                    and len(p.graveyard) >= 7:
                return False
            # Tetsuko Umezawa: small creatures you control can't be blocked.
            if (self.unit_pow(atk) <= 1 or self.unit_tou(atk) <= 1) and \
                    any((c.card.get("static") or {}).get("unblockable_small") for c in p.creatures):
                return False
            if self.has_flying(atk) and not (self.has_flying(blk) or blk.has("reach")):
                return False
            if blk.card.get("blocks_only_flying") and not self.has_flying(atk):
                return False
            a_prot = set(atk.card.get("protection") or []) | set(atk.temp_protection)
            if a_prot and (("*" in a_prot) or (a_prot & set(blk.card.get("colors") or []))):
                return False
            return True
        for atk in sorted(attackers, key=lambda z: -self.unit_pow(z)):
            ap = self.unit_pow(atk)
            at = self.unit_tou(atk)
            menace = atk.has("menace")
            scored = []
            for blk in blockers:
                if not can_block(atk, blk):
                    continue
                bp = self.unit_pow(blk)
                bt = self.unit_tou(blk)
                first_a = atk.has("first_strike") or atk.has("double_strike")
                deatht_a = atk.has("deathtouch")
                # Approximate outcome score: killer survives > trade > chump.
                kills_b = bp * (2 if blk.has("double_strike") else 1) >= at
                kills_a = ap >= bt or deatht_a
                if first_a and not kills_b:
                    kills_a = False
                if kills_b and kills_a:
                    score = ap * 0.8 + at * 0.4 - bp * 0.4 - bt * 0.3
                elif kills_a and not kills_b:
                    score = ap * 1.2 + at * 0.5
                elif kills_b and not kills_a:
                    score = bt * 0.8 - ap * 0.4
                else:
                    score = -2.0 if foe.life > ap + 2 else 0.2
                scored.append((score, blk))
            scored.sort(key=lambda z: (-z[0], z[1].name))
            if menace:
                # Menace (CR 702.111): a menace attacker can only be blocked
                # by two or more creatures.
                if len(scored) >= 2 and scored[0][0] > 0:
                    chosen = [scored[0][1], scored[1][1]]
                else:
                    chosen = []
            else:
                chosen = [scored[0][1]] if scored and scored[0][0] > 0 else []
            if chosen:
                assignments[atk.uid] = chosen
                for b in chosen:
                    used.add(b.uid)
        if assignments:
            bnames = [b.name for blks in assignments.values() for b in blks]
            self.add({"k": "blocks", "who": foe.name, "n": len(bnames),
                      "blockers": bnames, "dmg": 0})
        # Combat damage in two steps: first/double strike, then normal/double.
        dmg_to_player = 0
        lifelink_gain = 0
        deaths = []
        hit_player = set()
        def strikes(u):
            return u.has("first_strike") or u.has("double_strike")
        def normal(u):
            if u.has("double_strike"):
                return True
            if u.has("first_strike"):
                return False
            return True
        for step in (1, 2):
            # All combat damage in a step is dealt simultaneously.  Each pair
            # deals if the creature that deals has first strike (step 1),
            # normal strike (step 2) or double strike (both steps).
            step_dmg = 0
            step_gain = 0
            step_creature_dmg = []
            for atk in attackers:
                if atk not in p.creatures:
                    continue
                blks = [b for b in (assignments.get(atk.uid) or []) if b in foe.creatures]
                a_deals = (step == 1 and strikes(atk)) or (step == 2 and normal(atk))
                ap = self.unit_pow(atk)
                if a_deals and ap > 0:
                    if blks:
                        trample = atk.has("trample")
                        deatht = atk.has("deathtouch")
                        remaining = ap
                        for bi, blk in enumerate(blks):
                            if remaining <= 0:
                                break
                            bt = self.unit_tou_raw(blk) - blk.damage
                            lethal = 1 if deatht else max(0, bt)
                            if bi < len(blks) - 1:
                                to_blk = min(remaining, lethal)
                            elif trample:
                                to_blk = min(remaining, lethal)
                            else:
                                to_blk = remaining
                            step_creature_dmg.append((blk, to_blk, atk.card, deatht))
                            remaining -= to_blk
                        if trample and remaining > 0:
                            step_dmg += remaining
                            hit_player.add(atk.uid)
                        if atk.has("lifelink"):
                            step_gain += ap
                    else:
                        if assignments.get(atk.uid):
                            # Blocked attacker whose blockers all died in the
                            # first-strike step: only trample reaches the player.
                            if atk.has("trample"):
                                step_dmg += ap
                                hit_player.add(atk.uid)
                                if atk.has("lifelink"):
                                    step_gain += ap
                        else:
                            step_dmg += ap
                            hit_player.add(atk.uid)
                            if atk.has("lifelink"):
                                step_gain += ap
                for blk in blks:
                    b_deals = (step == 1 and strikes(blk)) or (step == 2 and normal(blk))
                    if b_deals:
                        bp = self.unit_pow(blk)
                        if bp > 0:
                            step_creature_dmg.append((atk, bp, blk.card, blk.has("deathtouch")))
                            if blk.has("lifelink"):
                                step_gain += bp
            for target, amount, src_card, dt in step_creature_dmg:
                self.deal_to_creature(target, amount, src_card, dt)
            dmg_to_player += step_dmg
            lifelink_gain += step_gain
            if step_dmg:
                foe.life -= step_dmg
            if step_gain:
                p.life += step_gain + self.life_gain_bonus(side)
            # Remove dead creatures after this step.
            for atk in list(attackers):
                if atk in p.creatures and self.is_dead(atk):
                    deaths.append(atk)
                    p.creatures.remove(atk)
                    p.graveyard.append(atk.card)
            for blks in assignments.values():
                for blk in blks:
                    if blk in foe.creatures and self.is_dead(blk):
                        deaths.append(blk)
                        foe.creatures.remove(blk)
                        foe.graveyard.append(blk.card)
            if foe.life <= 0:
                self.over = True
                break
        # Combat damage triggers (e.g. "whenever this creature deals combat
        # damage to a player, that player discards a card").
        if not self.over:
            for atk in attackers:
                if atk.uid not in hit_player:
                    continue
                trig = atk.card.get("combat_damage_trigger")
                if not trig:
                    continue
                if trig["t"] == "discard":
                    for _ in range(trig.get("n", 1)):
                        if not foe.hand:
                            break
                        spells = [c for c in foe.hand if not c.get("_land")]
                        victim = max(spells or foe.hand, key=lambda c: c.get("cmc", 0))
                        foe.hand.remove(victim)
                        foe.graveyard.append(victim)
                elif trig["t"] == "lose_grave_creatures":
                    n = sum(1 for c in p.graveyard if c.get("is_creature"))
                    if n:
                        foe.life -= n
                if foe.life <= 0:
                    self.over = True
        # Fill the damage result into the already declared attack event.
        attack_ev["dmg"] = dmg_to_player
        attack_ev["life"] = max(foe.life, 0)
        attack_ev["gain"] = lifelink_gain
        attack_ev["_life_after"] = [max(0, self.players["a"].life),
                                    max(0, self.players["b"].life)]
        # The attack line keeps the pre-damage board and life; the die lines
        # that follow remove the dead creatures.  Log deaths one by one with
        # sequential board snapshots.
        running = [len(self.players["a"].creatures), len(self.players["b"].creatures)]
        for d in deaths:
            side_idx = 0 if d.owner == "a" else 1
            running[side_idx] += 1
        for d in deaths:
            side_idx = 0 if d.owner == "a" else 1
            running[side_idx] -= 1
            ev = self.add({"k": "die", "who": self.name(d.owner), "card": d.name,
                           "img": d.img, "token": bool(d.token)})
            ev["_board"] = list(running)

    def cleanup_hand(self, side):
        p = self.players[side]
        while len(p.hand) > 7:
            # Keep lands if short on lands in play, otherwise discard worst card.
            lands = [c for c in p.hand if c.get("_land")]
            spells = [c for c in p.hand if not c.get("_land")]
            if len(p.lands) < 4 and lands and len(lands) > 2:
                victim = spells[-1] if spells else lands[-1]
            else:
                victim = min(p.hand, key=lambda c: (c.get("cmc", 0) if not c.get("_land") else 99))
            p.hand.remove(victim)
            p.graveyard.append(victim)

    def play_turn(self, side):
        p = self.players[side]
        self.active_side = side
        self.turn_no[side] += 1
        # Untap and ready creatures.
        for u in p.creatures:
            u.tapped = False
            u.sick = False
            u.temp_pow = 0
            u.temp_tou = 0
            u.temp_unblockable = False
            u.damage = 0
            u.lethal = False
        # The other player keeps only the lands still untapped from their turn.
        p.land_drop = False
        p.pool = []
        # Draw step (first player skips the draw on their first turn).
        if not (side == self.first_side and self.turn_no[side] == 1):
            p.draw()
            if p.decked:
                self.over = True
                return
        self.play_land(side)
        p.pool = list(p.lands)
        guard = 0
        while not self.over and guard < 12:
            guard += 1
            cands = self.castable_candidates(side)
            if not cands:
                break
            prio, cmc, card = cands[0]
            if not self.cast_spell(side, card):
                break
        if self.over:
            return
        self.combat(side)
        if self.over:
            return
        # "Until end of turn" keyword grants expire at end of turn.
        for u in p.creatures:
            u.temp_kw = set()
            u.temp_protection = set()
            u.temp_unblockable = False
        self.cleanup_hand(side)

    def check_over(self):
        if self.over:
            return True
        a, b = self.players["a"], self.players["b"]
        if a.life <= 0 or a.decked or b.life <= 0 or b.decked:
            self.over = True
            return True
        return False

    def run(self):
        while self.current_round <= 45 and not self.over:
            order = [self.first_side, self.other(self.first_side)]
            for side in order:
                self.play_turn(side)
                if self.check_over():
                    break
            if not self.over:
                self.current_round += 1
        a, b = self.players["a"], self.players["b"]
        if a.life <= 0 and b.life <= 0:
            winner = "a" if a.life >= b.life else "b"
        elif a.life <= 0 or a.decked:
            winner = "b"
        elif b.life <= 0 or b.decked:
            winner = "a"
        elif a.life >= b.life:
            winner = "a"
        else:
            winner = "b"
        why = "life"
        if (winner == "a" and a.decked) or (winner == "b" and b.decked):
            why = "deck"
        elif self.current_round > 45:
            why = "clock"
        return winner, why, min(self.current_round, 45)


def build_game_obj(game, A, B, mid, gi, round_label, winner):
    winner_name = A.name if winner == "a" else B.name
    return {
        "id": "%d.%d" % (mid, gi + 1),
        "winner": winner_name,
        "why": "life",
        "a": {"name": A.name, "pair": A.pair, "world": A.world, "life": max(A.life, 0)},
        "b": {"name": B.name, "pair": B.pair, "world": B.world, "life": max(B.life, 0)},
        "turns": game.current_round,
        "log": [{k: v for k, v in ev.items() if not k.startswith("_")} for ev in game.log],
        "round": round_label,
    }
    
def build_game_script_rows(events, A, B, mid, gi, db, explained=None, first_name=None):
    """Convert log events (with snapshots) into final broadcast script rows."""
    rows = []
    last_active = None
    last_turn = None
    if explained is None:
        explained = set()

    def say(who, text, ev=None, sfx="", big=False, life=None, board=None):
        row = {"who": who, "t": 0, "text": text, "sfx": sfx, "big": bool(big),
               "life": list(life) if life is not None else [20, 20],
               "board": list(board) if board is not None else [0, 0]}
        if ev:
            row["ev"] = {"k": ev.get("k", ""), "who": ev.get("who", ""),
                         "card": ev.get("card", ""), "img": ev.get("img", ""),
                         "target": ev.get("target", ""), "timg": ev.get("timg", ""),
                         "color": ev.get("color", ""), "dmg": ev.get("dmg", 0),
                         "tapped": list(ev.get("tapped") or []),
                         "attackers": list(ev.get("attackers") or []),
                         "blockers": list(ev.get("blockers") or []),
                         "taps": [{"who": t.get("who", ""),
                                   "colors": list(t.get("colors") or [])}
                                  for t in (ev.get("taps") or [])]}
            if ev.get("pt"):
                row["ev"]["pt"] = ev["pt"]
            if "ctr" in ev:
                row["ev"]["ctr"] = ev.get("ctr", 0) or 0
            if ev.get("token"):
                row["ev"]["token"] = True
            if ev.get("kw"):
                row["ev"]["kw"] = list(ev.get("kw") or [])
            if "pow" in ev or "permanent" in ev:
                row["ev"]["pow"] = ev.get("pow", 0) or 0
                row["ev"]["tou"] = ev.get("tou", 0) or 0
                row["ev"]["permanent"] = bool(ev.get("permanent"))
                row["ev"]["targets"] = list(ev.get("targets") or [])
            if ev.get("buffs"):
                row["ev"]["buffs"] = [{"target": b.get("target", ""),
                                        "pow": b.get("pow", 0) or 0,
                                        "tou": b.get("tou", 0) or 0}
                                       for b in ev["buffs"]]
        rows.append(row)

    # We need the active player for turn headers; snapshots hold _active.
    for ev in events:
        active = ev.get("_active") or ev.get("who")
        speaker = "Marta" if active == A.name else "Chad"
        if active != last_active or ev.get("t") != last_turn:
            # A round holds one turn for each player: real turn number = 2 per round.
            rnd = ev.get("t", 1)
            if first_name is None:
                first_name = active
            turn_no = 2 * (rnd - 1) + (1 if active == first_name else 2)
            say("Marta", "Turn %d." % turn_no, life=ev.get("_life"), board=ev.get("_board"))
            rows[-1]["turnOf"] = active
            last_active = active
            last_turn = ev.get("t")
        k = ev["k"]
        life = ev.get("_life", [20, 20])
        board = ev.get("_board", [0, 0])
        who_name = ev.get("who", "")
        if k == "land":
            say(speaker, "%s plays %s." % (who_name, ev.get("name", "a land")),
                {"k": "land", "who": who_name, "color": ev.get("color", "")},
                "crack", False, life, board)
        elif k == "creature":
            if ev.get("token"):
                say(speaker, "%s creates a %s." % (who_name, ev.get("card", "token")),
                    ev, "cast", False, life, board)
            else:
                ctr = int(ev.get("ctr") or 0)
                if ctr > 0:
                    txt = "%s casts %s with %s +1/+1 counter%s." % (
                        who_name, ev.get("card", ""),
                        "a" if ctr == 1 else str(ctr), "" if ctr == 1 else "s")
                else:
                    txt = "%s casts %s." % (who_name, ev.get("card", ""))
                say(speaker, txt, ev, "cast", False, life, board)
        elif k == "burn":
            card = ev.get("card", "")
            if ev.get("target"):
                if ev.get("_note"):
                    txt = "%s casts %s. %s %s." % (who_name, card, ev.get("target"), ev["_note"])
                else:
                    txt = "%s casts %s. %s takes %d damage." % (
                        who_name, card, ev.get("target"), ev.get("tdmg", 0))
            elif ev.get("dmg", 0) > 0:
                opp = B.name if who_name == A.name else A.name
                txt = "%s casts %s. %s takes %d damage." % (who_name, card, opp, ev.get("dmg", 0))
            else:
                txt = "%s casts %s." % (who_name, card)
            say(speaker, txt, ev, "cast", False, life, board)
        elif k == "remove":
            say(speaker, "%s casts %s, removing %s." % (who_name, ev.get("card", ""), ev.get("target", "")),
                ev, "zap", True, life, board)
        elif k == "bounce":
            say(speaker, "%s casts %s, returning %s to hand." % (who_name, ev.get("card", ""), ev.get("target", "")),
                ev, "zap", False, life, board)
        elif k == "remove_perm":
            say(speaker, "%s casts %s, destroying %s." % (who_name, ev.get("card", ""), ev.get("target", "")),
                ev, "zap", True, life, board)
        elif k == "pump":
            tgt = ev.get("target", "")
            targets = ev.get("targets") or ([tgt] if tgt else [])
            if ev.get("permanent") and targets:
                n = int(ev.get("pow") or 1)
                amount = ("a" if n == 1 else str(n))
                plural = "" if n == 1 else "s"
                txt = "%s casts %s. %s puts %s +1/+1 counter%s on %s." % (
                    who_name, ev.get("card", ""), ev.get("card", ""), amount, plural,
                    " and ".join(targets))
            else:
                txt = "%s casts %s%s." % (who_name, ev.get("card", ""), (" on " + tgt) if tgt else "")
            say(speaker, txt, ev, "cast", False, life, board)
        elif k == "blocks":
            say(speaker, "%s blocks with %s." % (who_name, ", ".join(ev.get("blockers", []))),
                {"k": "blocks", "who": who_name, "dmg": 0, "n": ev.get("n", 1),
                 "blockers": list(ev.get("blockers") or [])},
                "hit", False, life, board)
        elif k == "attack":
            names = ev.get("attackers") or []
            txt = "%s attacks with %s." % (who_name, ", ".join(names))
            after_life = ev.get("_life_after", life)
            say(speaker, txt, {"k": "attack", "who": who_name, "dmg": ev.get("dmg", 0),
                              "n": ev.get("n", len(names)),
                              "attackers": list(names),
                              "tapped": list(ev.get("tapped") or [])},
                "hit", bool(ev.get("dmg", 0) >= 5), life, board)
            if ev.get("dmg", 0) > 0:
                say("Marta", "%s deals %d damage." % (who_name, ev.get("dmg", 0)),
                    None, "hit", bool(ev.get("dmg", 0) >= 5), after_life, board)
            if ev.get("gain"):
                say("Marta", "%s gains %d life." % (who_name, ev.get("gain", 0)),
                    None, "", False, after_life, board)
        elif k == "counter":
            cspk = "Marta" if who_name == A.name else "Chad"
            say(cspk, "%s casts %s, countering %s." % (who_name, ev.get("card", ""),
                ev.get("target", "")), ev, "zap", True, life, board)
        elif k == "die":
            say(speaker, "%s dies." % ev.get("card", ""), {"k": "die", "who": who_name,
                "card": ev.get("card", ""), "img": ev.get("img", "")}, "crack", False, life, board)
        if k in ("creature", "burn", "remove", "pump", "counter") and ev.get("card") and not ev.get("token"):
            cname = ev.get("card")
            if cname not in explained:
                cworld = A.world if who_name == A.name else B.world
                lesson = card_lesson(db, cworld, cname)
                if lesson:
                    explained.add(cname)
                    ev_speaker = "Marta" if who_name == A.name else "Chad"
                    for chunk in split_lesson(lesson, 520):
                        say(ev_speaker, chunk, None, "", False, life, board)
    return rows


def build_match_script(match, A, B, setA, setB, pa, pb, games, A_name, B_name, rows_by_game):
    script = []
    stage = {"SF": "the semi-final", "F": "the final"}.get(match["round"], "round %s" % match["round"])
    def say(who, text, sfx="", big=False, life=(20, 20), board=(0, 0), ev=None):
        row = {"who": who, "t": len(script), "text": text, "sfx": sfx or "",
               "big": bool(big), "life": list(life), "board": list(board)}
        if ev:
            row["ev"] = ev
        script.append(row)
    say("Marta", "Welcome to War of the Worlds. I am Marta Vale.", "crowd", True)
    say("Chad", "And I am Chad Okafor. %s brings %s against %s with %s. This is %s, best of three."
        % (A_name, setA, B_name, setB, stage), "", True)
    veto = match["veto"]
    for gi, g in enumerate(games):
        if gi >= 1:
            lead = "The vetoes are in." if gi == 1 else "The vetoes for game %d." % (gi + 1)
            say("Marta", "%s %s bans the %s pack of %s." % (lead, A_name, COLOR_NAME[veto["a"]], B_name), "zap")
            say("Chad", "And %s bans the %s pack of %s. Both decks are locked."
                % (B_name, COLOR_NAME[veto["b"]], A_name), "zap")
        say("Marta", "Game %d. %s on %s, %s on %s." % (gi + 1, A_name, pa, B_name, pb),
            "", True, [20, 20], [0, 0])
        rows = rows_by_game[gi]
        for r in rows:
            r = dict(r)
            r["t"] = len(script)
            script.append(r)
        # Win / game result lines.
        won = g["winner"]
        finals = [g["a"]["life"], g["b"]["life"]]
        board = rows[-1]["board"] if rows else [0, 0]
        won_a = sum(1 for gg in games[:gi + 1] if gg["winner"] == A_name)
        won_b = sum(1 for gg in games[:gi + 1] if gg["winner"] == B_name)
        decided = max(won_a, won_b) >= 2
        if decided:
            say("Marta", "That is lethal! %s takes the game, and the match!" % won, "win", True, finals, board)
        else:
            wline = ("%s wins it!" if gi % 2 == 0 else "It is over. %s with the win.") % won
            say("Marta", wline, "win", True, finals, board)
        say("Chad", "Game %d goes to %s. Final life: %s %d, %s %d."
            % (gi + 1, won, A_name, finals[0], B_name, finals[1]), "", False, finals, board)
    mwin = match["winner"]
    w_games = match["score"][0] if mwin == A_name else match["score"][1]
    l_games = match["score"][1] if mwin == A_name else match["score"][0]
    say("Marta", "The match goes to %s, %d games to %d." % (mwin, w_games, l_games), "win", True)
    say("Chad", ["That is how you play a best of three.", "See you in the next round.",
                 "Somebody call a judge. That was a beating."][match["id"] % 3], "", False)
    return script


def pair_for(veto):
    pa = "".join([c for c in COLORS if c != veto["b"]][:2])
    pb = "".join([c for c in COLORS if c != veto["a"]][:2])
    return pa, pb


def play_series(wa, wb, coll_sets, db, mid, round_label, seed, veto, game_counter):
    A_name, B_name = wa["player"], wb["player"]
    pa, pb = pair_for(veto)
    games = []
    rows_by_game = []
    score = [0, 0]
    explained = set()
    for gi in range(3):
        sideA = Player(A_name, wa["code"], pa, db, seed * 100003 + mid * 1009 + gi * 37 + 1, "a")
        sideB = Player(B_name, wb["code"], pb, db, seed * 100003 + mid * 1009 + gi * 37 + 2, "b")
        first = "a" if gi != 1 else "b"
        game = Game(sideA, sideB, mid, gi, round_label, first)
        winner, why, turns = game.run()
        g = build_game_obj(game, sideA, sideB, mid, gi, round_label, winner)
        g["why"] = why
        g["turns"] = turns
        games.append(g)
        rows_by_game.append(build_game_script_rows(
            game.log, sideA, sideB, mid, gi, db, explained,
            first_name=(sideA.name if first == "a" else sideB.name)))
        if winner == "a":
            score[0] += 1
        else:
            score[1] += 1
        if max(score) == 2:
            break
    winner_name = A_name if score[0] > score[1] else B_name
    match = {
        "id": mid, "round": round_label, "winner": winner_name,
        "score": list(score), "veto": dict(veto), "games": games,
        "a": {"name": A_name, "world": wa["code"], "pair": pa, "life": games[-1]["a"]["life"]},
        "b": {"name": B_name, "world": wb["code"], "pair": pb, "life": games[-1]["b"]["life"]},
    }
    match["script"] = build_match_script(match, wa, wb, wa["set"], wb["set"], pa, pb, games,
                                         A_name, B_name, rows_by_game)
    return match


def swiss_pairing(players, points, faced, buchholz):
    """Pair players within score groups, avoiding rematches, deterministic."""
    order = sorted(players, key=lambda code: (-points[code], -buchholz.get(code, 0.0),
                                              -players_power(code), code))
    # Greedy pairing in score order, allowing a one-point float if needed.
    unpaired = list(order)
    pairs = []
    while len(unpaired) > 1:
        x = unpaired.pop(0)
        # Prefer same points, then next closest points, never a previous opponent if possible.
        candidates = sorted(unpaired, key=lambda y: (abs(points[x] - points[y]),
                                                      0 if y not in faced[x] else 1,
                                                      -buchholz.get(y, 0.0),
                                                      y))
        foe = candidates[0]
        unpaired.remove(foe)
        pairs.append((x, foe))
    return pairs


def players_power(code):
    return _POWER.get(code, 0.0)


_POWER = {}


def choose_veto(wa, wb, coll_sets):
    # 'a' is the colour A bans from B (B's strongest pack); 'b' vice versa.
    pa = coll_sets[wa["code"]]["packs"]
    pb = coll_sets[wb["code"]]["packs"]
    # 'a' is the colour A bans from B: pick B's strongest pack.
    ban_a = max(COLORS, key=lambda c: pb[c]["stats"]["power"])
    # 'b' is the colour B bans from A: pick A's strongest pack.
    ban_b = max(COLORS, key=lambda c: pa[c]["stats"]["power"])
    return {"a": ban_a, "b": ban_b}


def main():
    old = json.load(open(WORLDS, encoding="utf-8"))
    coll = json.load(open(COLL, encoding="utf-8"))
    coll_sets = {s["code"]: s for s in coll["sets"]}
    db = CardDB()
    seed = old.get("seed", 335)
    worlds = old["worlds"]
    wmap = {w["code"]: w for w in worlds}
    players = [w["code"] for w in worlds]
    global _POWER
    _POWER = {w["code"]: w["power"] for w in worlds}
    points = {c: 0 for c in players}
    faced = {c: set() for c in players}
    matches = []
    rounds = []
    mid = 1
    # Keep the original first-round pairings.
    old_r1 = [(m["a"]["world"], m["b"]["world"]) for m in old["matches"] if m["round"] == 1]
    first_pairs = old_r1 if len(old_r1) == 6 else list(zip(players[0::2], players[1::2]))
    for rnd in range(1, 6):
        if rnd == 1:
            pairs = first_pairs
        else:
            # Buchholz after completed rounds.
            buch = {}
            for c in players:
                buch[c] = sum(points[o] for o in faced[c])
            pairs = swiss_pairing(players, points, faced, buch)
        mround = []
        for x, y in pairs:
            wa, wb = wmap[x], wmap[y]
            veto = choose_veto(wa, wb, coll_sets)
            m = play_series(wa, wb, coll_sets, db, mid, rnd, seed, veto, None)
            matches.append(m)
            mround.append(mid)
            faced[x].add(y)
            faced[y].add(x)
            if m["winner"] == wa["player"]:
                points[x] += 3
            else:
                points[y] += 3
            mid += 1
        rounds.append({"n": rnd, "matches": mround})
    buch = {c: sum(points[o] for o in faced[c]) for c in players}
    table = sorted(players, key=lambda c: (-points[c], -buch[c], -wmap[c]["power"], c))
    top4 = table[:4]
    playoffs = []
    for x, y in ((top4[0], top4[3]), (top4[1], top4[2])):
        wa, wb = wmap[x], wmap[y]
        veto = choose_veto(wa, wb, coll_sets)
        m = play_series(wa, wb, coll_sets, db, mid, "SF", seed, veto, None)
        matches.append(m)
        playoffs.append(mid)
        mid += 1
    sf_matches = [m for m in matches if m["round"] == "SF"]
    code_of = {w["player"]: w["code"] for w in worlds}
    fx = code_of[sf_matches[0]["winner"]]
    fy = code_of[sf_matches[1]["winner"]]
    veto = choose_veto(wmap[fx], wmap[fy], coll_sets)
    mfinal = play_series(wmap[fx], wmap[fy], coll_sets, db, mid, "F", seed, veto, None)
    matches.append(mfinal)
    playoffs.append(mid)
    champion = mfinal["winner"]
    standings = [{"code": c, "player": wmap[c]["player"], "set": wmap[c]["set"],
                  "points": float(points[c]), "power": wmap[c]["power"]} for c in table]
    cards = dict(old.get("cards") or {})
    for code, cols in json.load(open(COLL_JS, encoding="utf-8", errors="replace")).items():
        for col in COLORS:
            for x in cols.get(col, []):
                if x.get("name") and x.get("img"):
                    cards[x["name"]] = x["img"]
    out = {
        "seed": seed, "format": old.get("format"), "cast": old.get("cast"),
        "worlds": worlds, "rounds": rounds, "matches": matches,
        "standings": standings,
        "playoffs": {"semis": playoffs[:2], "final": playoffs[2]},
        "champion": champion, "cards": cards,
    }
    json.dump(out, open(WORLDS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("written", WORLDS, "matches", len(matches), "games",
          sum(len(m["games"]) for m in matches), "champion", champion)
    print("standings:")
    for s in standings:
        print("  %-4s %-4s %-12s %d pts" % (s["code"], s["player"], s["points"], s["points"]))
    ledger = {"results": []}
    for mm in matches[:2]:
        ledger["results"].append({
            "id": mm["id"], "round": mm["round"], "a": mm["a"]["name"], "b": mm["b"]["name"],
            "winner": mm["winner"], "score": list(mm["score"]),
            "games": [{"n": i, "winner": g["winner"], "a": g["a"]["name"],
                       "a_life": g["a"]["life"], "b": g["b"]["name"],
                       "b_life": g["b"]["life"]} for i, g in enumerate(mm["games"], 1)],
        })
    json.dump(ledger, open(RESULTS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("written", RESULTS)


if __name__ == "__main__":
    main()
