# -*- coding: utf-8 -*-
"""Rules check for the two decks of a War of the Worlds match.

For every card in the twelve collections it reads the oracle text, finds the
mechanics it uses, and looks for code that handles that mechanic in the engine
(index.html and js/*.js). It does not prove the rule is correct: it proves the
engine has code for the word. The board view shows the result before a match.

Out: data/war/rules_audit.json

Usage: python tools/war/rules_audit.py
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "war", "collections.json")
OUT = os.path.join(ROOT, "data", "war", "rules_audit.json")

MECHANICS = {
    "flying": r"\bflying\b", "deathtouch": r"\bdeathtouch\b", "lifelink": r"\blifelink\b",
    "first strike": r"\bfirst strike\b", "double strike": r"\bdouble strike\b",
    "trample": r"\btrample\b", "vigilance": r"\bvigilance\b", "haste": r"\bhaste\b",
    "menace": r"\bmenace\b", "reach": r"\breach\b", "flash": r"\bflash\b",
    "hexproof": r"\bhexproof\b", "indestructible": r"\bindestructible\b", "ward": r"\bward\b",
    "prowess": r"\bprowess\b", "renown": r"\brenown\b", "spell mastery": r"spell mastery",
    "scry": r"\bscry\b", "surveil": r"\bsurveil\b", "mill": r"\bmill\b", "fight": r"\bfight\b",
    "explore": r"\bexplore\b", "convoke": r"\bconvoke\b", "delve": r"\bdelve\b",
    "kicker": r"\bkicker\b", "flashback": r"\bflashback\b", "escape": r"\bescape\b",
    "mutate": r"\bmutate\b", "ninjutsu": r"\bninjutsu\b", "reconfigure": r"\breconfigure\b",
    "channel": r"\bchannel\b", "blight": r"\bblight\b", "offspring": r"\boffspring\b",
    "gift": r"\bgift\b", "plot": r"\bplot\b", "disguise": r"\bdisguise\b", "cloak": r"\bcloak\b",
    "morph": r"\bmorph\b", "disturb": r"\bdisturb\b", "casualty": r"\bcasualty\b",
    "enlist": r"\benlist\b", "hideaway": r"\bhideaway\b", "prototype": r"\bprototype\b",
    "unearth": r"\bunearth\b", "devotion": r"\bdevotion\b", "delirium": r"\bdelirium\b",
    "toxic": r"\btoxic\b", "oil counter": r"oil counter", "shield counter": r"shield counter",
    "role token": r"role token", "case": r"\bcase\b", "room": r"\broom\b", "battle": r"\bbattle\b",
    "daybound": r"\bdaybound\b", "venture": r"\bventure\b", "energy": r"\{E\}",
    "treasure": r"\btreasure\b", "food": r"\bfood\b", "clue": r"\bclue\b", "blood": r"\bblood\b",
    "monarch": r"\bmonarch\b", "amass": r"\bamass\b", "proliferate": r"\bproliferate\b",
    "adapt": r"\badapt\b", "afterlife": r"\bafterlife\b", "spectacle": r"\bspectacle\b",
    "affinity": r"\baffinity\b", "cycling": r"\bcycling\b", "undergrowth": r"\bundergrowth\b",
    "mentor": r"\bmentor\b", "riot": r"\briot\b", "evolve": r"\bevolve\b", "undying": r"\bundying\b",
    "bolster": r"\bbolster\b", "support": r"\bsupport\b", "connive": r"\bconnive\b",
    "melee": r"\bmelee\b", "bushido": r"\bbushido\b", "exalted": r"\bexalted\b",
    "cascade": r"\bcascade\b", "foretell": r"\bforetell\b", "learn": r"\blearn\b",
    "magecraft": r"\bmagecraft\b", "impending": r"\bimpending\b", "bargain": r"\bbargain\b",
}


def engine_source():
    parts = []
    for name in ("index.html",):
        p = os.path.join(ROOT, name)
        if os.path.exists(p):
            parts.append(open(p, encoding="utf-8", errors="replace").read().lower())
    js = os.path.join(ROOT, "js")
    for name in sorted(os.listdir(js)):
        if name.endswith(".js"):
            parts.append(open(os.path.join(js, name), encoding="utf-8", errors="replace").read().lower())
    return "\n".join(parts)


def main():
    src = engine_source()
    data = json.load(open(SRC, encoding="utf-8"))
    covered = {k: bool(re.search(p, src)) for k, p in MECHANICS.items()}

    sets = {}
    for w in data["sets"]:
        cards = {}
        for col, pack in w["packs"].items():
            for c in pack["creatures"] + pack["spells"]:
                text = (c.get("text") or "").lower()
                found = [k for k, p in MECHANICS.items() if re.search(p, text)]
                missing = [k for k in found if not covered[k]]
                cards[c["name"]] = {"mechanics": found, "missing": missing, "role": c["role"]}
        sets[w["code"]] = cards

    out = {
        "note": "A mechanic is 'covered' when the engine code mentions it. This is a code check, "
                "not a play test: a covered rule can still be wrong on an unusual card.",
        "mechanics": covered,
        "uncovered": sorted(k for k, v in covered.items() if not v),
        "sets": sets,
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    total = sum(len(v) for v in sets.values())
    bad = sum(1 for v in sets.values() for c in v.values() if c["missing"])
    print("cards checked:", total, "with an uncovered mechanic:", bad)
    print("uncovered mechanics:", ", ".join(out["uncovered"]) or "none")
    for code, cards in sets.items():
        miss = [n for n, c in cards.items() if c["missing"]]
        if miss:
            print(" ", code, len(miss), "cards:", ", ".join(miss[:6]))


if __name__ == "__main__":
    main()
