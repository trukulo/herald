# -*- coding: utf-8 -*-
"""Curation linter for the twelve War of the Worlds collections.

Marks cards whose text depends on a sub-rule, card type or cycle that does not
exist in the format pools.  Example: Gates Ablaze needs Gate lands (the format
uses only basic lands), and Fade into Antiquity only answers artifacts or
enchantments (not creatures).  The scoring in build_collections.py must not
count these cards as interaction ("removal").

Rules:
  - fixed rules: a regex over the oracle text and a reason (see RULES);
  - absent type: the text mentions a card type (Vehicle, Aura, Equipment, Gate,
    Saga, ...) and no card in the set's pools has that type.

Output: data/war/pool_lint.json
Usage:  python tools/war/pool_lint.py
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "war", "collections_js.json")
OUT = os.path.join(ROOT, "data", "war", "pool_lint.json")

# (key, card regex over oracle text, reason).  A card that matches is not
# counted as interaction: its text cannot answer the creatures of the format.
RULES = [
    ("gates", r"\bgates?\b",
     "needs Gate lands; no deck in the format plays Gates (only basic lands)"),
    ("hate-artifacto", r"\b(exile|destroy) target artifact( or enchantment)?\b",
     "only answers artifacts/enchantments, not creatures"),
    ("hate-encantamiento", r"\b(exile|destroy) target (artifact or )?enchantment\b",
     "only answers enchantments, not creatures"),
]

# Card types the text may REQUIRE ("Vehicle you control", "target Aura",
# "number of Gates"); if the set pools have none, the card is dead.  A card that
# only says "target creature or planeswalker" still answers creatures and is not
# a dead card; tokens are made by the engine and are not cards in the pools.
TYPE_REFS = [
    ("Vehicle", r"\btarget [^.]*\bvehicle\b|\bvehicles? you control", r"\bvehicle\b"),
    ("Aura", r"\btarget [^.]*\baura\b|\bauras? you control", r"\baura\b"),
    ("Equipment", r"\btarget [^.]*\bequipment\b|\bequipment you control", r"\bequipment\b"),
    ("Gate", r"\bgates? you control|number of gates", r"\bgate\b"),
    ("Saga", r"\btarget [^.]*\bsaga\b|\bsagas? you control", r"\bsaga\b"),
]


def text_of(card):
    return (card.get("oracle") or card.get("oracle_text") or "").replace("\n", " ")


def type_of(card):
    return card.get("type") or card.get("type_line") or ""


def lint_card(card, pool_types=None):
    """Return the reason why `card` is dead in the format, or None."""
    t = text_of(card).lower()
    if not t:
        return None
    for key, pat, reason in RULES:
        if re.search(pat, t, re.I):
            return reason
    if pool_types is not None:
        # quitar el texto recordatorio entre paréntesis: "(Equipment, Auras you
        # control, and counters are modifications.)" no pide un Aura
        t2 = re.sub(r"\([^)]*\)", " ", t)
        for typ, ref, own in TYPE_REFS:
            if re.search(ref, t2, re.I) and not re.search(own, type_of(card).lower()):
                if pool_types.get(typ, 0) <= 0:
                    return "refers to %s; the set pools have no %s" % (typ, typ)
    return None


def pool_type_counts(pool):
    counts = {typ: 0 for typ, _, _ in TYPE_REFS}
    for c in pool:
        tl = type_of(c).lower()
        for typ, _, own in TYPE_REFS:
            if re.search(own, tl):
                counts[typ] += 1
    return counts


def lint_pools(collections_js):
    """Return {set: {colour: [{name, reason}]}} for one collections_js map."""
    out = {}
    for code, cols in collections_js.items():
        whole = [c for lst in cols.values() for c in lst]
        types = pool_type_counts(whole)
        dead = {}
        for col, lst in cols.items():
            rows = []
            for c in lst:
                if c.get("land") or c.get("basic"):
                    continue
                reason = lint_card(c, types)
                if reason:
                    rows.append({"name": c["name"], "reason": reason})
            if rows:
                dead[col] = rows
        if dead:
            out[code] = dead
    return out


def lint_by_name(collections_js):
    """Map (set, name) -> reason, for build_collections.py."""
    res = {}
    for code, cols in lint_pools(collections_js).items():
        for col, rows in cols.items():
            for r in rows:
                res[(code, r["name"])] = r["reason"]
    return res


def main():
    raw = open(SRC, encoding="utf-8", errors="replace").read()
    cj = json.loads(raw)
    dead = lint_pools(cj)
    total = 0
    for code in sorted(dead):
        print("== %s" % code)
        for col in "WUBRG":
            for r in dead[code].get(col, []):
                total += 1
                print("   %s  %-28s %s" % (col, r["name"], r["reason"]))
    print("total: %d dead card(s)" % total)
    json.dump({"total": total, "sets": dead}, open(OUT, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("written", OUT)


if __name__ == "__main__":
    main()
