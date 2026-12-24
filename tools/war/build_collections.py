# -*- coding: utf-8 -*-
"""Build the collections for the War of the Worlds tournament.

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
except Exception:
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
    ("ltr", "The Lord of the Rings", "Frodo", "One ring, nine walkers, no plan B.",
     dict(skin="#f0c9a4", hair="#5b3a1e", style="curly", acc="ring", shirt="#3f6f4f")),
    ("fin", "Final Fantasy", "Cloud", "Materia, swords and a lot of drama.",
     dict(skin="#f4d2b0", hair="#f0e68c", style="spiky", acc="sword", shirt="#4a6b8a")),
    ("trk", "Star Trek", "Picard", "Make it so. Then draw a card.",
     dict(skin="#e8bf95", hair="#c0c0c0", style="bald", acc="visor", shirt="#2f4b6e")),
    ("tla", "Avatar: The Last Airbender", "Aang", "Bends mana, not just elements.",
     dict(skin="#f3cba6", hair="#1f1f1f", style="bald", acc="arrow", shirt="#f4a460")),
    ("msh", "Marvel Super Heroes", "Spider-Man", "With great power comes great topdecks.",
     dict(skin="#d99a6c", hair="#3a2a1e", style="spiky", acc="mask", shirt="#b22222")),
    ("mid", "Innistrad", "Arlinn", "Gothic horror, one card at a time.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("fra", "Reality Fracture", "Nahiri", "Reality bends. So does the mana curve.",
     dict(skin="#e8bf95", hair="#c0c0c0", style="bald", acc="visor", shirt="#8a6d3b")),
    ("eoe", "Edge of Eternities", "Sarkhan", "Space: the final frontier for mana.",
     dict(skin="#f3cba6", hair="#1f1f1f", style="bald", acc="arrow", shirt="#4a6b8a")),
    ("otj", "Outlaws of Thunder Junction", "Annie", "Wanted dead or alive. Preferably alive.",
     dict(skin="#f4d2b0", hair="#f0e68c", style="spiky", acc="sword", shirt="#b22222")),
    ("dsk", "Duskmourn: House of Horror", "Valgavoth", "Enter the house. Don't leave.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("thb", "Theros Beyond Death", "Elspeth", "Gods are dead. The mana is not.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("tmt", "Teenage Mutant Ninja Turtles", "Donatello", "Cowabunga. Then draw a card.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("lci", "The Lost Caverns of Ixalan", "Huatli", "Dinosaurs, caves and a lot of mana.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("mkm", "Murders at Karlov Manor", "Kaya", "A murder mystery in Ravnica.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("znr", "Zendikar Rising", "Ashaya", "The land rises. So does the curve.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("snc", "Streets of New Capenna", "Giada", "Five families, one city, no parking.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("emn", "Eldritch Moon", "Gisa", "Cosmic horror meets mana fixing.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("woe", "Wilds of Eldraine", "Rowan", "Fairy tales with a mana cost.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("stx", "Strixhaven: School of Mages", "Will", "Study hard. Topdeck harder.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("sos", "Secrets of Strixhaven", "Zimone", "Secrets hidden in the syllabus.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("iko", "Ikoria: Lair of Behemoths", "Vivien", "Monsters, mutate and more monsters.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("dmu", "Dominaria United", "Karn", "Dominaria, united against phyrexia.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("khm", "Kaldheim", "Valki", "Vikings, gods and snow-covered lands.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("xln", "Ixalan", "Vona", "Pirates, dinosaurs and treasure.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("war", "War of the Spark", "Tezzeret", "Planeswalkers everywhere. Mana nowhere.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("tdm", "Tarkir: Dragonstorm", "Narset", "Dragons, storms and a lot of fire.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("kld", "Kaladesh", "Saheeli", "Inventors, aether and artifice.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("afr", "Adventures in the Forgotten Realms", "Drizzt", "Dungeons, dragons and d20s.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("one", "Phyrexia: All Will Be One", "Elesh", "Compleation is just a keyword.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("bro", "The Brothers' War", "Urza", "Two brothers, one war, zero mana.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("rna", "Ravnica Allegiance", "Ral", "Guilds at war. Mana at stake.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("dtk", "Dragons of Tarkir", "Atarka", "Dragons rule. Humans pay mana.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("bfz", "Battle for Zendikar", "Ob Nixilis", "Eldrazi everywhere. Mana nowhere.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("frf", "Fate Reforged", "Yasova", "Time travel and a lot of mana.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("mom", "March of the Machine", "Karn", "Phyrexia everywhere. Mana nowhere.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
    ("vow", "Crimson Vow", "Sorin", "Vampires, blood and a lot of mana.",
     dict(skin="#f2cba8", hair="#2f4b6e", style="short", acc="book", shirt="#4a3a5a")),
]

PORTRAIT = {
    "blb": "ajani", "eld": "garruk", "dom": "teferi", "neo": "tamiyo",
    "rav": "jace", "grn": "gideon", "ecl": "nissa", "ori": "liliana",
    "m19": "bolas", "m20": "chandra", "m21": "ugin", "fdn": "sorin",
    "ltr": "garruk", "fin": "jace", "trk": "tamiyo", "tla": "nissa",
    "msh": "bolas", "mid": "liliana", "fra": "nissa", "eoe": "jace",
    "otj": "bolas", "dsk": "liliana",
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

COND_COUNTERS = re.compile(r"enters with (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten) -1/-1 counters?", re.I)
WORD_NUM = {"a":1,"an":1,"one":1,"two":2,"three":3,"four":4,"five":5,"six":6,
            "seven":7,"eight":8,"nine":9,"ten":10}

DEAD_CARDS = {
    "ecl": {"Moonshadow", "Dawnhand Dissident", "Spinerock Tyrant"},
    "grn": set(),
    "m19": {"Novice Knight", "Demon of Catastrophes", "Phylactery Lich", "Gigantosaurus"},
    "m21": {"Archfiend's Vessel"},
    "msh": {"Whiplash, Vengeful Engineer"},
}

_CURRENT_CODE = None


def effective_pt(card):
    t = (card.get("oracle_text") or "").lower()
    try:
        p = int(card.get("power"))
        u = int(card.get("toughness"))
    except (ValueError, TypeError):
        return 0.0, 0.0
    m = COND_COUNTERS.search(t)
    if m:
        n = m.group(1)
        n = int(n) if n.isdigit() else WORD_NUM.get(n, 1)
        p = max(p - n, 0)
        u = max(u - n, 0)
    return float(p), float(u)


def role(card):
    global _CURRENT_CODE
    if _CURRENT_CODE and card.get("name") in DEAD_CARDS.get(_CURRENT_CODE, set()):
        return "dead"
    t = (card.get("oracle_text") or "").lower()
    tl = card["type_line"]
    if _lint_card(card):
        return "dead"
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
    global _CURRENT_CODE
    if _CURRENT_CODE and card.get("name") in DEAD_CARDS.get(_CURRENT_CODE, set()):
        return 0.0
    t = (card.get("oracle_text") or "").lower()
    kw = sum(v for k, v in KEYWORDS.items() if k in t)
    r = RARITY.get(card.get("rarity"), 0.0)
    cmc = max(float(card.get("cmc") or 0), 0.0)
    if "Creature" in card["type_line"]:
        p, u = effective_pt(card)
        eff = (p + u) / max(cmc, 1.0)
        eff = min(eff, 6.0)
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
    def _ptsum(s):
        try:
            a, b = s.split("/")
            return float(a) + float(b)
        except (ValueError, AttributeError):
            return 0.0
    body = sum(_ptsum(c["pt"]) for c in creatures if c["pt"])
    p = round(sum(c["score"] for c in creatures) + sum(s["score"] for s in pack["spells"]), 2)
    return {"power": p, "removal": removal, "evasion": evasion, "body": round(body, 1)}


def main():
    global _CURRENT_CODE
    sets = []
    for code, set_name, player, tagline, avatar in WORLDS:
        _CURRENT_CODE = code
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
            "portrait": "effectcraft/avatars/%s.png" % code,
            "packs": packs, "pairs": pairs,
            "power": round(sum(packs[c]["stats"]["power"] for c in COLORS) / 5, 2),
        })
        print("%-4s %-24s legal %3d  best pair %s %.1f" % (code, set_name, len(cards),
                                                           pairs[0]["key"], pairs[0]["strength"]))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"generated": "2026-12-23", "sets": sets}, open(OUT, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("written", OUT)


if __name__ == "__main__":
    main()
