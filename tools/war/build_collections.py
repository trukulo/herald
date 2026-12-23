# -*- coding: utf-8 -*-
"""Build the twelve collections for the War of the Worlds tournament.

For every set it keeps the Herald-legal cards (monocolour, no lands), scores
them, and builds the five 20-card packs that a Herald collection needs:
8 creatures + 4 spells + 8 basic lands. It then ranks the ten colour pairs.

Out: data/war/collections.json

Usage: python tools/war/build_collections.py
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, "effectcraft", "cache")
OUT = os.path.join(ROOT, "data", "war", "collections.json")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    import pool_lint
    _lint_card = pool_lint.lint_card
except Exception:      # sin el linter, la curación sigue funcionando
    pool_lint = None


    def _lint_card(card, pool_types=None):
        return None


COLORS = ["W", "U", "B", "R", "G"]
NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}

WORLDS = [
    ("blb", "Bloomburrow", "Ajani", "A mouse with a sword and no plan B.",
     dict(skin="#f6dcc0", hair="#8a5a2b", style="ears", acc="sword", shirt="#c9a227")),
    ("eld", "Throne of Eldraine", "Garruk", "A knight who quests for snacks.",
     dict(skin="#f3cba6", hair="#e8c15a", style="long", acc="helm", shirt="#7b4b8a")),
    ("dom", "Dominaria", "Teferi", "Goblin intern. Dies a lot. Comes back.",
     dict(skin="#d99a6c", hair="#3a2a1e", style="spiky", acc="goggles", shirt="#b23a2f")),
    ("neo", "Kamigawa: Neon Dynasty", "Tamiyo", "Ninja by night, streamer by day.",
     dict(skin="#f0c9a4", hair="#1f6f8b", style="ponytail", acc="visor", shirt="#1f8b8b")),
    ("rav", "Ravnica: City of Guilds", "Jace", "Ten guilds, one unpaid parking fine.",
     dict(skin="#e8bf95", hair="#5b5b5b", style="bold", acc="signet", shirt="#4a6b8a")),
    ("grn", "Guilds of Ravnica", "Gideon", "Attacks first. Reads the card later.",
     dict(skin="#f4d2b0", hair="#c0392b", style="bun", acc="torch", shirt="#c0392b")),
    ("ecl", "Lorwyn Eclipsed", "Nissa", "Small, angry, and very hard to hit.",
     dict(skin="#f7e0c8", hair="#6b4a2f", style="curly", acc="lantern", shirt="#4f7a4f")),
    ("ori", "Magic Origins", "Liliana", "He read the whole library. Then drew a card.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#2f6f95")),
    ("m19", "Core Set 2019", "Nicol Bolas", "Gains life. Loses friends.",
     dict(skin="#e9c39b", hair="#d9b44a", style="mane", acc="pridemate", shirt="#c9a227")),
    ("m20", "Core Set 2020", "Chandra", "Brought five copies of the same burn spell.",
     dict(skin="#e0ab84", hair="#2b2b2b", style="wild", acc="flame", shirt="#d4552f")),
    ("m21", "Core Set 2021", "Ugin", "Late for every turn, including his own.",
     dict(skin="#eec9a2", hair="#8f8f8f", style="bald", acc="clock", shirt="#3f6f8f")),
    ("fdn", "Foundations", "Sorin", "The beginner who somehow keeps winning.",
     dict(skin="#f2d3b3", hair="#a0522d", style="bob", acc="shield", shirt="#8a6d3b")),
]

# chibi portraits from effectcraft/avatars (gen_avatars.py, ComfyUI)
PORTRAIT = {
    "blb": "ajani", "eld": "garruk", "dom": "teferi", "neo": "tamiyo",
    "rav": "jace", "grn": "gideon", "ecl": "nissa", "ori": "liliana",
    "m19": "bolas", "m20": "chandra", "m21": "ugin", "fdn": "sorin",
}

KEYWORDS = {
    "flying": 1.6, "deathtouch": 1.0, "lifelink": 0.8, "first strike": 0.6,
    "double strike": 1.4, "trample": 0.5, "vigilance": 0.3, "haste": 0.4,
    "menace": 0.5, "reach": 0.2, "flash": 0.3, "indestructible": 0.8,
    "hexproof": 0.5, "ward": 0.4, "protection": 0.4,
}
RARITY = {"common": 0.0, "uncommon": 0.3, "rare": 0.8, "mythic": 1.2}

REMOVAL = re.compile(r"(destroy target|exile target|deals? \d+ damage to (target|any)|"
                     r"target creature gets -|fight target|sacrifices? a creature|"
                     r"return target .* to (its|their) owner's hand)", re.I)
DRAW = re.compile(r"draw (a|two|three|four|\d+) cards?", re.I)
RAMP = re.compile(r"add (\{[WUBRG]\}|\{|one mana)|search your library for a (basic )?land", re.I)
TOKEN = re.compile(r"create (a|two|three|\d+) .*token", re.I)
PUMP = re.compile(r"gets? \+[0-9X]", re.I)


def num(x):
    try:
        return float(str(x))
    except (TypeError, ValueError):
        return 0.0


def role(card):
    t = (card.get("oracle_text") or "").lower()
    tl = card["type_line"]
    if _lint_card(card):
        return "dead"      # carta muerta por mecanica ausente: no cuenta como interaccion
    if "Creature" not in tl:
        if "Enchant" in tl and "Aura" in tl:
            return "aura"
        if "counter target" in t:
            return "counter"
        if REMOVAL.search(t):
            return "removal"
        if DRAW.search(t):
            return "draw"
        if RAMP.search(t):
            return "ramp"
        if PUMP.search(t):
            return "trick"
        return "utility"
    if REMOVAL.search(t) and "enters" in t:
        return "answer"
    if TOKEN.search(t):
        return "threat"
    return "threat"


def score(card):
    t = (card.get("oracle_text") or "").lower()
    kw = sum(v for k, v in KEYWORDS.items() if k in t)
    r = RARITY.get(card.get("rarity"), 0.0)
    cmc = max(float(card.get("cmc") or 0), 0.0)
    if "Creature" in card["type_line"]:
        eff = (num(card.get("power")) + num(card.get("toughness"))) / max(cmc, 1.0)
        bonus = 0.0
        if "enters" in t:
            bonus += 0.5
        if "whenever" in t and "attacks" in t:
            bonus += 0.5
        if "renown" in t or "prowess" in t:
            bonus += 0.5
        if "counter" in t:
            bonus += 0.4
        if DRAW.search(t):
            bonus += 0.6
        if REMOVAL.search(t):
            bonus += 0.5
        return eff + kw * 0.55 + bonus * 0.6 + r
    base = 0.8
    if REMOVAL.search(t):
        base = 2.6
    elif "counter target" in t:
        base = 1.5
    elif DRAW.search(t):
        base = 1.5
    elif RAMP.search(t):
        base = 1.2
    elif TOKEN.search(t):
        base = 1.4
    elif PUMP.search(t):
        base = 1.1
    return base + kw * 0.3 + r - cmc * 0.12


def star(score_value, kind):
    """Map the raw score to the five stars the guide uses."""
    if kind == "creature":
        cuts = [1.6, 2.2, 2.8, 3.6]
    else:
        cuts = [1.2, 1.8, 2.4, 3.2]
    n = 1
    for c in cuts:
        if score_value >= c:
            n += 1
    return min(n, 5)


def legal(cards):
    out = []
    for c in cards:
        if "Land" in c["type_line"]:
            continue
        if len(c.get("colors") or []) != 1 or len(c.get("color_identity") or []) != 1:
            continue
        if (c.get("layout") or "") in ("token", "double_faced_token", "art_series"):
            continue
        out.append(c)
    return out


def record(c):
    img = (c.get("image_uris") or {}).get("normal", "")
    s = score(c)
    return {
        "name": c["name"],
        "type": c["type_line"],
        "cmc": c.get("cmc") or 0,
        "pt": ("%s/%s" % (c.get("power"), c.get("toughness"))) if c.get("power") else "",
        "rarity": c.get("rarity"),
        "role": role(c),
        "dead": _lint_card(c),
        "text": (c.get("oracle_text") or "").replace("\n", " "),
        "img": img,
        "score": round(s, 2),
        "stars": star(s, "creature" if "Creature" in c["type_line"] else "spell"),
    }


def pick_creatures(cards, n=8):
    """Eight creatures: two cheap, three mid, two big, one best of the rest."""
    by_cost = sorted(cards, key=lambda c: -c["score"])
    buckets = [[c for c in by_cost if c["cmc"] <= 2],
               [c for c in by_cost if 3 <= c["cmc"] <= 4],
               [c for c in by_cost if c["cmc"] >= 5]]
    want = [2, 3, 2]
    out = []
    for bucket, k in zip(buckets, want):
        out.extend(bucket[:k])
    used = {c["name"] for c in out}
    for c in by_cost:
        if len(out) >= n:
            break
        if c["name"] not in used:
            out.append(c)
            used.add(c["name"])
    return out[:n]


def pick_spells(cards, n=4):
    by_cost = sorted(cards, key=lambda c: (-c["score"], c["cmc"]))
    out, used = [], set()
    for want in ("removal", "removal", "draw", "trick", "aura", "counter", "ramp", "utility"):
        for c in by_cost:
            if c["name"] in used:
                continue
            if c["role"] == want:
                out.append(c)
                used.add(c["name"])
                break
        if len(out) >= n:
            break
    for c in by_cost:
        if len(out) >= n:
            break
        if c["name"] not in used:
            out.append(c)
            used.add(c["name"])
    return out[:n]


def pack_stats(pack):
    creatures = pack["creatures"]
    removal = sum(1 for s in pack["spells"]
                  if s["role"] in ("removal", "counter", "answer") and not s.get("dead"))
    evasion = sum(1 for c in creatures if "flying" in c["text"].lower()
                  or "menace" in c["text"].lower() or "trample" in c["text"].lower())
    body = sum(float(c["pt"].split("/")[0]) + float(c["pt"].split("/")[1]) for c in creatures if c["pt"])
    p = round(sum(c["score"] for c in creatures) + sum(s["score"] for s in pack["spells"]), 2)
    return {"power": p, "removal": removal, "evasion": evasion, "body": round(body, 1)}


def main():
    sets = []
    for code, set_name, player, tagline, avatar in WORLDS:
        raw = json.load(open(os.path.join(CACHE, code + ".json"), encoding="utf-8"))
        cards = legal(raw)
        by_colour = {c: [x for x in cards if x["colors"][0] == c] for c in COLORS}
        packs = {}
        for col in COLORS:
            pool = [record(c) for c in by_colour[col]]
            creatures = pick_creatures([r for r in pool if "Creature" in r["type"]])
            spells = pick_spells([r for r in pool if "Creature" not in r["type"]])
            pack = {"colour": col, "creatures": creatures, "spells": spells,
                    "lands": 8, "size": len(creatures) + len(spells) + 8}
            pack["stats"] = pack_stats(pack)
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
                pairs.append({"key": a + b, "strength": round(pa["power"] + pb["power"] + synergy, 2)})
        pairs.sort(key=lambda p: -p["strength"])
        sets.append({
            "code": code, "set": set_name, "player": player, "tagline": tagline,
            "avatar": avatar, "legal": len(cards),
            "portrait": "effectcraft/avatars/%s.png" % PORTRAIT[code],
            "packs": packs, "pairs": pairs,
            "power": round(sum(packs[c]["stats"]["power"] for c in COLORS) / 5, 2),
        })
        print("%-4s %-24s legal %3d  best pair %s %.1f" % (code, set_name, len(cards),
                                                           pairs[0]["key"], pairs[0]["strength"]))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"generated": "2026-12-14", "sets": sets}, open(OUT, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("written", OUT)


if __name__ == "__main__":
    main()
