# -*- coding: utf-8 -*-
"""Apply the curation lint to data/war/collections.json.

Marks dead cards (pool_lint) in the packs, lowers the removal count of the
packs that had them, and recomputes pair synergy with the same formula as
build_collections.py.  Keeps the rest of collections.json untouched.

Usage: python tools/war/apply_lint.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pool_lint
import build_collections as bc

COLL = os.path.join(ROOT, "data", "war", "collections.json")
COLL_JS = os.path.join(ROOT, "data", "war", "collections_js.json")

raw = open(COLL_JS, encoding="utf-8", errors="replace").read()
cj = json.loads(raw)
dead = pool_lint.lint_by_name(cj)
coll = json.load(open(COLL, encoding="utf-8"))
changed = 0
for st in coll["sets"]:
    code = st["code"]
    for col in "WUBRG":
        pack = st["packs"][col]
        for group in ("creatures", "spells"):
            for rec in pack[group]:
                reason = dead.get((code, rec["name"]))
                if reason:
                    if rec.get("dead") != reason or rec.get("role") != "dead":
                        changed += 1
                    rec["dead"] = reason
                    rec["role"] = "dead"
        pack["stats"]["removal"] = sum(
            1 for s in pack["spells"]
            if s["role"] in ("removal", "counter", "answer") and not s.get("dead"))
    pairs = []
    packs = st["packs"]
    for i, a in enumerate("WUBRG"):
        for b in "WUBRG"[i + 1:]:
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
    st["pairs"] = pairs
json.dump(coll, open(COLL, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("annotated %d record(s)" % changed)
for st in coll["sets"]:
    print(st["code"], "removal:", {c: st["packs"][c]["stats"]["removal"] for c in "WUBRG"},
          "top:", st["pairs"][0]["key"], st["pairs"][0]["strength"])
