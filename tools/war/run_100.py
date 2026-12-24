import json, subprocess, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "data", "war", "agg_100.json")

codes_order = None
# accumulators
wins = {}          # set code -> total game wins
games = {}         # set code -> total games
points = {}        # set code -> total points
champions = {}     # player -> count
finalists = {}     # player -> count (reached final)
playoff_qual = {}  # set code -> count qualified
group_pts = {}     # set code -> list of points per tournament
match_wins = {}    # set code -> match wins

N = 100
for seed in range(1, N+1):
    subprocess.run([sys.executable, os.path.join(ROOT,"tools","war","sim_tournament.py"),
                    f"--seed={seed}"], check=True, capture_output=True)
    d = json.load(open(os.path.join(ROOT,"data","war","worlds.json"), encoding="utf-8"))
    if codes_order is None:
        codes_order = [s["code"] for s in d["standings"]]
    # standings points
    for s in d["standings"]:
        c = s["code"]
        points[c] = points.get(c,0) + s["points"]
        group_pts.setdefault(c, []).append(s["points"])
    # games win/loss from matches
    for m in d["matches"]:
        for g in m["games"]:
            for side in (g["a"], g["b"]):
                pass
            a = g["a"]["world"]; b = g["b"]["world"]
            games[a] = games.get(a,0)+1
            games[b] = games.get(b,0)+1
            if g["winner"] == g["a"]["name"]:
                wins[a] = wins.get(a,0)+1
            else:
                wins[b] = wins.get(b,0)+1
    # match wins
    for m in d["matches"]:
        if m.get("round","").startswith("G"):
            w = m["winner"]
            # find world of winner
            for c in codes_order:
                if d and False: pass
    # qualified
    for grp in d["groups"]:
        for c in sorted(grp["points"], key=lambda k:-grp["points"][k])[:4]:
            playoff_qual[c] = playoff_qual.get(c,0)+1
    # champion
    ch = d["champion"]
    champions[ch] = champions.get(ch,0)+1
    # finalists: from playoffs final match
    # find final match: last match in playoffs with round containing "F" or final
    finals = [m for m in d["matches"] if m.get("round") == "F"]
    for m in finals:
        for side in (m["a"], m["b"]):
            finalists[side["name"]] = finalists.get(side["name"],0)+1
    print(f"seed {seed} done, champion {ch}")

# build summary
summary = {
  "n": N,
  "sets": []
}
for c in codes_order:
    w = wins.get(c,0); g = games.get(c,0)
    summary["sets"].append({
        "code": c,
        "avg_points": round(points.get(c,0)/N,2),
        "winrate": round(w/g*100,2) if g else 0,
        "games": g,
        "wins": w,
        "playoff_qual": playoff_qual.get(c,0),
        "playoff_pct": round(playoff_qual.get(c,0)/N*100,1),
    })
summary["champions"] = sorted(champions.items(), key=lambda x:-x[1])
summary["finalists"] = sorted(finalists.items(), key=lambda x:-x[1])

json.dump(summary, open(OUT,"w",encoding="utf-8"), ensure_ascii=False, indent=1)
print("written", OUT)
