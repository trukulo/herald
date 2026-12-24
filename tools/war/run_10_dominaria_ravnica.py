# -*- coding: utf-8 -*-
import json, os, sys, random

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "war"))
import sim_tournament_de as S

DOMINARIA = {"Dominaria", "Dominaria United"}
RAVNICA = {"Ravnica: City of Guilds", "Guilds of Ravnica", "Ravnica Allegiance"}

results = []
for seed in range(2026, 2036):
    S.OUT_JSON = os.path.join(ROOT, "data", "war", "_tmp_seed%d.json" % seed)
    S.OUT_MD = os.path.join(ROOT, "data", "war", "_tmp_seed%d.md" % seed)
    sys.argv = ["x", "--seed=%d" % seed]
    S.main()
    d = json.load(open(S.OUT_JSON, encoding="utf-8"))
    # final four sets
    ff_sets = [e["set"] for e in d["final_four"]]
    champ = d["champion"]
    champ_set = None
    for t in d["all_matches"]:
        pass
    # find champion set from team name
    # champion name like "Set #1"; map via all_matches a/b world? easier: search set_stats keys? champion_code present
    champ_code = d["champion_code"]
    # map code->set name from collections
    coll = json.load(open(os.path.join(ROOT, "data", "war", "collections.json"), encoding="utf-8"))
    code2set = {w["code"]: w["set"] for w in coll["sets"]}
    champ_set = code2set.get(champ_code)
    # per-group final four counts
    dom_ff = [s for s in ff_sets if s in DOMINARIA]
    rav_ff = [s for s in ff_sets if s in RAVNICA]
    # set win rates
    # map set name -> code for set_stats (set_stats keyed by code)
    set2code = {w["set"]: w["code"] for w in coll["sets"]}
    def group_stats(group):
        mw = ml = gw = gl = 0
        for s in group:
            code = set2code.get(s)
            if code in d["set_stats"]:
                st = d["set_stats"][code]
                mw += st["won"]; ml += st["played"] - st["won"]
                gw += st["gwon"]; gl += st["gplayed"] - st["gwon"]
        return mw, ml, gw, gl
    dom_mw, dom_ml, dom_gw, dom_gl = group_stats(DOMINARIA)
    rav_mw, rav_ml, rav_gw, rav_gl = group_stats(RAVNICA)
    results.append({
        "seed": seed,
        "champion": champ,
        "champion_set": champ_set,
        "final_four": ff_sets,
        "dom_ff": dom_ff,
        "rav_ff": rav_ff,
        "dom_record": (dom_mw, dom_ml, dom_gw, dom_gl),
        "rav_record": (rav_mw, rav_ml, rav_gw, rav_gl),
        "set_stats": d["set_stats"],
    })

# cleanup temp
for seed in range(2026, 2036):
    for ext in (".json", ".md"):
        p = os.path.join(ROOT, "data", "war", "_tmp_seed%d%s" % (seed, ext))
        if os.path.exists(p):
            os.remove(p)

# print summary
print("=== 10 TORNEOS swiss48 (semillas 2026-2035) ===")
dom_champs = sum(1 for r in results if r["champion_set"] in DOMINARIA)
rav_champs = sum(1 for r in results if r["champion_set"] in RAVNICA)
print("Campeonatos: Dominaria=%d, Ravnica=%d" % (dom_champs, rav_champs))
dom_ff_total = sum(len(r["dom_ff"]) for r in results)
rav_ff_total = sum(len(r["rav_ff"]) for r in results)
print("Apariciones en Final Four (total): Dominaria=%d, Ravnica=%d" % (dom_ff_total, rav_ff_total))
dom_mw = sum(r["dom_record"][0] for r in results); dom_ml = sum(r["dom_record"][1] for r in results)
rav_mw = sum(r["rav_record"][0] for r in results); rav_ml = sum(r["rav_record"][1] for r in results)
print("Record de partidos (matches): Dominaria %d-%d, Ravnica %d-%d" % (dom_mw, dom_ml, rav_mw, rav_ml))
dom_gw = sum(r["dom_record"][2] for r in results); dom_gl = sum(r["dom_record"][3] for r in results)
rav_gw = sum(r["rav_record"][2] for r in results); rav_gl = sum(r["rav_record"][3] for r in results)
print("Record de games: Dominaria %d-%d, Ravnica %d-%d" % (dom_gw, dom_gl, rav_gw, rav_gl))

print("\nDetalle por torneo:")
for r in results:
    print("Seed %d: campeon=%s (%s) | FF=%s | dom_ff=%s rav_ff=%s" % (
        r["seed"], r["champion"], r["champion_set"], r["final_four"], r["dom_ff"], r["rav_ff"]))

# per-set breakdown
print("\nPor set (apariciones en FF / campeonatos):")
from collections import Counter
dom_set_ff = Counter()
rav_set_ff = Counter()
dom_set_champ = Counter()
rav_set_champ = Counter()
for r in results:
    for s in r["dom_ff"]:
        dom_set_ff[s]+=1
    for s in r["rav_ff"]:
        rav_set_ff[s]+=1
    if r["champion_set"] in DOMINARIA:
        dom_set_champ[r["champion_set"]]+=1
    if r["champion_set"] in RAVNICA:
        rav_set_champ[r["champion_set"]]+=1
print("Dominaria FF:", dict(dom_set_ff), "champs:", dict(dom_set_champ))
print("Ravnica FF:", dict(rav_set_ff), "champs:", dict(rav_set_champ))

# por set individual: winrate de matches promedio sobre 10 torneos
coll = json.load(open(os.path.join(ROOT, "data", "war", "collections.json"), encoding="utf-8"))
code2set = {w["code"]: w["set"] for w in coll["sets"]}
setnames = DOMINARIA | RAVNICA
agg = {s: {"mw":0,"ml":0,"gw":0,"gl":0} for s in setnames}
for r in results:
    for code, st in r["set_stats"].items():
        s = code2set.get(code)
        if s in agg:
            agg[s]["mw"] += st["won"]
            agg[s]["ml"] += st["played"] - st["won"]
            agg[s]["gw"] += st["gwon"]
            agg[s]["gl"] += st["gplayed"] - st["gwon"]
print("\nPor set (10 torneos):")
for s in sorted(setnames):
    a = agg[s]
    mw,ml = a["mw"],a["ml"]
    gw,gl = a["gw"],a["gl"]
    wr_m = (mw/(mw+ml)*100) if (mw+ml) else 0
    wr_g = (gw/(gw+gl)*100) if (gw+gl) else 0
    print("  %-28s matches %d-%d (%.1f%%)  games %d-%d (%.1f%%)" % (s, mw, ml, wr_m, gw, gl, wr_g))
results_out = results
json.dump(results, open(os.path.join(ROOT, "data", "war", "dominaria_vs_ravnica_10.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("\nGuardado: data/war/dominaria_vs_ravnica_10.json")
