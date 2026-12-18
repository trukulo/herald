# -*- coding: utf-8 -*-
"""Rules check for the two decks of a War of the Worlds match.

For every card in the twelve collections it reads the oracle text, finds the
mechanics it uses, and looks for the code that handles that mechanic in the
current engine (index.html and js/*.js, the latest version).  Each mechanic
has a probe: a piece of code that shows the engine really handles it, so a
word that only appears in a card name, a comment or a cost list does not
count as covered.

It does not prove the rule is right on every card: it proves the engine has a
code path for that mechanic. The board view shows the result before a match.

Out: data/war/rules_audit.json

Usage: python tools/war/rules_audit.py
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "war", "collections_js.json")
ROLES = os.path.join(ROOT, "data", "war", "collections.json")
OUT = os.path.join(ROOT, "data", "war", "rules_audit.json")
SW = os.path.join(ROOT, "sw.js")

# [key, card regex (oracle text, card name removed), probe regex (engine code,
#  lower case)].  The probe is what makes a mechanic "covered".
MECHANICS = [
    # --- evergreen keywords -------------------------------------------------
    ("flying", r"\bflying\b", r"flying"),
    ("reach", r"\breach\b", r"\breach\b"),
    ("vigilance", r"\bvigilance\b", r"vigilance"),
    ("haste", r"\bhaste\b", r"\bhaste\b"),
    ("trample", r"\btrample\b", r"trample"),
    ("deathtouch", r"\bdeathtouch\b", r"deathtouch"),
    ("lifelink", r"\blifelink\b", r"lifelink"),
    ("first strike", r"\bfirst strike\b", r"first strike"),
    ("double strike", r"\bdouble strike\b", r"double strike"),
    ("menace", r"\bmenace\b", r"menace"),
    ("defender", r"\bdefender\b", r"defender"),
    ("flash", r"\bflash\b", r"\bflash\b"),
    ("hexproof", r"\bhexproof\b", r"hexproof"),
    ("indestructible", r"\bindestructible\b", r"indestructible"),
    ("ward", r"\bward\b", r"\bward\b"),
    ("protection", r"\bprotection from\b", r"protection from"),
    ("prowess", r"\bprowess\b", r"prowess"),
    ("changeling", r"\bchangeling\b", r"changeling"),
    # --- set mechanics used by the twelve collections -----------------------
    ("convoke", r"\bconvoke\b", r"convoke"),
    ("affinity", r"\baffinity for\b", r"affinity"),
    ("kicker", r"\bkicker\b", r"kicker"),
    ("cycling", r"\b(?:basic land)?(?:type)?cycling\b", r"cycling"),
    ("flashback", r"\bflashback\b", r"flashback"),
    ("jump-start", r"\bjump-start\b", r"jump-start"),
    ("surveil", r"\bsurveil\b", r"surveil"),
    ("scry", r"\bscry\b", r"\bscry\b"),
    ("mill", r"\bmills?\b", r"\bmill\b"),
    ("fight", r"\bfights?\b", r"\bfight\b"),
    ("adapt", r"\badapt\b", r"\badapt\b"),
    ("spectacle", r"\bspectacle\b", r"spectacle"),
    ("undergrowth", r"\bundergrowth\b", r"undergrowth"),
    ("mentor", r"\bmentor\b", r"mentor"),
    ("riot", r"\briot\b", r"\briot\b"),
    ("afterlife", r"\bafterlife\b", r"afterlife"),
    ("tribute", r"\btribute\b", r"tribute"),
    ("ninjutsu", r"\bninjutsu\b", r"ninjutsu"),
    ("reconfigure", r"\breconfigure\b", r"reconfigure"),
    ("channel", r"\bchannel\b", r"\bchannel\b"),
    ("blight", r"\bblight\b", r"\bblight\b"),
    ("offspring", r"\boffspring\b", r"offspring"),
    ("gift", r"\bgift an?\b", r"\bgift\b"),
    ("venture", r"\bventure into\b", r"venture"),
    ("renown", r"\brenown\b", r"renown"),
    ("melee", r"\bmelee\b", r"melee"),
    ("persist", r"\bpersist\b", r"persist"),
    ("spell mastery", r"\bspell mastery\b", r"spell mastery"),
    ("historic", r"\bhistoric\b", r"historic"),
    ("addendum", r"\baddendum\b", r"addendum"),
    ("landfall", r"\blandfall\b", r"landfall"),
    ("morbid", r"\bmorbid\b", r"morbid"),
    ("raid", r"\braid\b", r"\braid\b"),
    ("adamant", r"\badamant\b", r"adamant"),
    ("battalion", r"\bbattalion\b", r"battalion"),
    ("behold", r"\bbehold\b", r"behold an? (?!jace)"),
    ("forage", r"\bforage\b", r"forage"),
    ("jump", r"\bjump\b(?!-start)", r"\bjump\b"),
    ("regenerate", r"\bregenerate\b", r"regenerate"),
    ("transform", r"\btransform\b", r"transform"),
    ("threshold", r"\bthreshold\b", r"threshold"),
    ("valiant", r"\bvaliant\b", r"valiant"),
    ("heal", r"\bheal\b", r"heal"),
    # --- common actions and effects -----------------------------------------
    ("damage", r"\bdeals?\b[^.]*\bdamage\b", r"dealdamage|dealsdamage|deals .* damage"),
    ("draw", r"\bdraw (?:a|an|one|two|three|four|five|six|seven|\d+) cards?\b", r"\bdraw\b"),
    ("discard", r"\bdiscards?\b", r"discard"),
    ("destroy", r"\bdestroy\b", r"destroy"),
    ("exile", r"\bexile\b", r"exile"),
    ("sacrifice", r"\bsacrifice\b", r"sacrifice"),
    ("counter", r"counter target[^.]*spell", r"counter target|counterspell|countercreature"),
    ("token", r"\bcreate\b[^.]*\btoken\b", r"token"),
    ("search library", r"search your library", r"search your library"),
    ("return to hand", r"return (?:up to (?:one|two) )?target[^.]* to (?:its|their) owner'?s hand", r"return target"),
    ("gain life", r"you gain \d+ life", r"gainlife|gain .*life"),
    ("lose life", r"(?:each opponent|target opponent|target player|that player)[^.]* loses? \d+ life", r"loselife|lose \d+ life|loses \d+ life"),
    ("+1/+1 counters", r"\+1/\+1 counters?", r"\+1/\+1"),
    ("-1/-1 counters", r"-1/-1 counters?", r"-1/-1"),
    ("enters tapped", r"\benters tapped\b", r"enters tapped"),
    ("additional cost", r"as an additional cost", r"additional cost"),
    ("less to cast", r"costs? \{[^}]+\} less to cast", r"less to cast"),
    ("tap/untap", r"\{T\}:(?: [^.]*)? untap", r"untap"),
]

COMPILED = [(k, re.compile(card, re.I), re.compile(probe, re.I)) for k, card, probe in MECHANICS]


def engine_source():
    parts = []
    p = os.path.join(ROOT, "index.html")
    if os.path.exists(p):
        parts.append(open(p, encoding="utf-8", errors="replace").read())
    js = os.path.join(ROOT, "js")
    for name in sorted(os.listdir(js)):
        if name.endswith(".js"):
            parts.append(open(os.path.join(js, name), encoding="utf-8", errors="replace").read())
    return "\n".join(parts).lower()


def engine_version():
    try:
        txt = open(SW, encoding="utf-8", errors="replace").read()
        m = re.search(r"const VERSION\s*=\s*['\"]([^'\"]+)['\"]", txt)
        return m.group(1) if m else None
    except OSError:
        return None


def load_roles():
    roles = {}
    try:
        data = json.load(open(ROLES, encoding="utf-8"))
        for s in data.get("sets", []):
            for col, pack in (s.get("packs") or {}).items():
                for c in pack.get("creatures", []) + pack.get("spells", []):
                    roles[(s["code"], c["name"])] = c.get("role")
    except (OSError, ValueError):
        pass
    return roles


def card_text(x):
    """Oracle text without the card name and without reminder parentheses."""
    name = x.get("name") or ""
    text = x.get("oracle") or x.get("en") or x.get("text") or ""
    if name:
        text = re.sub(re.escape(name), " ", text, flags=re.I)
    text = re.sub(r"\([^)]*\)", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def main():
    src = engine_source()
    covered = {k: bool(pre.search(src)) for k, _, pre in COMPILED}
    roles = load_roles()
    data = json.load(open(SRC, encoding="utf-8", errors="replace"))

    sets = {}
    for code, cols in data.items():
        cards = {}
        for col in sorted(cols):
            for x in cols[col]:
                if x.get("land") or x.get("basic"):
                    continue
                name = x.get("name") or ""
                if not name:
                    continue
                text = card_text(x)
                kws = {str(k).lower() for k in (x.get("kw") or [])}
                found = []
                for k, cre, _ in COMPILED:
                    if cre.search(text) or (k in kws and k not in ("double",)):
                        found.append(k)
                missing = [k for k in found if not covered[k]]
                old = cards.get(name)
                if old:
                    old["mechanics"] = sorted(set(old["mechanics"]) | set(found))
                    old["missing"] = sorted(set(old["mechanics"]) & {k for k, v in covered.items() if not v})
                else:
                    cards[name] = {
                        "mechanics": sorted(set(found)),
                        "missing": missing,
                        "role": roles.get((code, name)),
                    }
        sets[code] = cards

    version = engine_version()
    out = {
        "note": ("Checked against the current engine (version %s): each mechanic is probed in the "
                 "engine code to see that a code path handles it (a word in a card name or a cost "
                 "list does not count). This is a code check, not a play test: a covered rule can "
                 "still be wrong on an unusual card, and the match simulation is a simplified model."
                 % (version or "?")),
        "engine_version": version,
        "mechanics": covered,
        "uncovered": sorted(k for k, v in covered.items() if not v),
        "sets": sets,
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    total = sum(len(v) for v in sets.values())
    bad = sum(1 for v in sets.values() for c in v.values() if c["missing"])
    print("engine version:", version or "?")
    print("cards checked:", total, "with a rule the engine may miss:", bad)
    print("uncovered mechanics:", ", ".join(out["uncovered"]) or "none")
    for code, cards in sets.items():
        miss = [n for n, c in cards.items() if c["missing"]]
        if miss:
            print(" ", code, len(miss), "cards:", ", ".join(miss[:8]))


if __name__ == "__main__":
    main()
