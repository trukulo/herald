# -*- coding: utf-8 -*-
"""War of the Worlds season on the real web engine, with mazo rotation.

Runs a list of tournaments one after another in the same page (so the decks can
change between tournaments).  After a tournament, a world that lost a lot of
series swaps the weakest card of each colour for another card of the same set
and colour.  A card that was just added cannot be replaced for 5 tournaments,
and a card that was removed cannot come back for 5 tournaments.

Options:
  --start S --count N      seeds S .. S+N-1 (shuffled groups; default 336, 50)
  --smart                  veto/pair choice that responds to the opponent
  --rotate                 apply the deck rotation after each tournament
  --out file.json          results, swaps and final packs
  --swap-after-loss P      series win ratio that counts as "lost a lot" (0.40)

Usage: python tools/war/sim_season.py --start 336 --count 50 --smart --rotate --out salida.json
"""
import argparse
import asyncio
import collections
import copy
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sim_web
import build_collections as bc

ROOT = sim_web.ROOT
CACHE = os.path.join(ROOT, "effectcraft", "cache")
COLORS = ["W", "U", "B", "R", "G"]
COOLDOWN = 5


def js_card(c, code):
    """Scryfall cache card -> web engine card object (same shape as collections_js)."""
    imgs = c.get("image_uris") or {}
    typ = c.get("type_line") or ""
    def num(v):
        try:
            return int(str(v))
        except Exception:
            return None
    try:
        price = float((c.get("prices") or {}).get("usd") or 0)
    except Exception:
        price = 0.0
    return {"name": c["name"], "type": typ, "oracle": c.get("oracle_text") or "",
            "en": c.get("oracle_text") or "", "cmc": c.get("cmc") or 0,
            "mana": c.get("mana_cost") or "", "colors": c.get("colors") or [],
            "ci": c.get("color_identity") or [], "prod": [], "pow": num(c.get("power")),
            "tou": num(c.get("toughness")), "rarity": c.get("rarity"),
            "kw": [k.lower() for k in (c.get("keywords") or [])], "img": imgs.get("normal", ""),
            "sm": imgs.get("small", ""), "loyalty": c.get("loyalty"), "defense": c.get("defense"),
            "legendary": "Legendary" in typ, "land": "Land" in typ,
            "creature": "Creature" in typ, "basic": "Basic" in typ, "set": code,
            "price": price, "faces": []}


def ascii_name(s):
    try:
        s.encode("ascii")
        return True
    except Exception:
        return False


def load_candidates(codes):
    """Legal cards per set/colour that can enter a pack (single face, ASCII name)."""
    cands, scores, cache_by = {}, {}, {}
    for code in codes:
        raw = json.load(open(os.path.join(CACHE, code + ".json"), encoding="utf-8"))
        legal = bc.legal(raw)
        cands[code] = {c: [] for c in COLORS}
        cache_by[code] = {}
        for c in raw:
            if ascii_name(c.get("name", "")):
                cache_by[code][c["name"]] = c
        for c in legal:
            nm = c.get("name", "")
            if not ascii_name(nm) or "//" in nm or (c.get("layout") or "normal") != "normal":
                continue
            tl = c.get("type_line") or ""
            if "Land" in tl or "Battle" in tl:
                continue
            if len(c.get("colors") or []) != 1 or len(c.get("color_identity") or []) != 1:
                continue
            if bc._lint_card(c):
                continue
            col = c["colors"][0]
            sc = round(bc.score(c), 3)
            cands[code][col].append((sc, nm, c))
            scores[(code, nm)] = sc
        for col in COLORS:
            cands[code][col].sort(key=lambda x: (-x[0], x[1]))
    return cands, scores, cache_by


def series_record(matches):
    w = collections.Counter(); l = collections.Counter()
    for m in matches:
        if m["winnerCode"] == m["x"]:
            w[m["x"]] += 1; l[m["y"]] += 1
        else:
            w[m["y"]] += 1; l[m["x"]] += 1
    return w, l


def compact(t):
    return {
        "seed": t["seed"], "champion": t["champion"], "championCode": t["championCode"],
        "groups": t["groups"], "stats": t["stats"], "records": t["records"],
        "matches": [{"x": m["x"], "y": m["y"], "winnerCode": m["winnerCode"], "score": m["score"],
                     "games": [{"n": g["n"], "pa": g["pa"], "pb": g["pb"], "veto": g.get("veto"),
                                "winner": g["winner"], "turns": g.get("turns")} for g in m["games"]]}
                    for m in t["matches"]],
    }


def rotate(seed, coll, worlds_by_code, matches, cands, scores, cache_by, protected, removed,
           threshold, swaps):
    """After a bad tournament, swap the weakest card of each colour of that world."""
    w, l = series_record(matches)
    codes = [x["code"] for x in coll["sets"]]
    for code in codes:
        n = w[code] + l[code]
        if n < 3:
            continue
        ratio = w[code] / float(n)
        if ratio > threshold:
            continue
        st = worlds_by_code[code]
        for col in COLORS:
            pack = st["packs"][col]
            cur = []
            for grp in ("creatures", "spells"):
                for i, rec in enumerate(pack[grp]):
                    cur.append((scores.get((code, rec["name"]), rec.get("score", 0.0)), rec["name"], grp, i, rec))
            cur_names = {x[1] for x in cur}
            room = [x for x in cur if seed >= protected.get((code, x[1]), -999999)]
            if not room:
                continue
            room.sort(key=lambda x: (x[0], x[1]))
            weak = room[0]
            repl = None
            for sc, nm, c in cands[code][col]:
                if nm in cur_names:
                    continue
                if seed < removed.get((code, nm), -999999):
                    continue
                if seed < protected.get((code, nm), -999999):
                    continue
                repl = (sc, nm, c)
                break
            if not repl:
                continue
            sc, nm, c = repl
            newrec = bc.record(c)
            pack[weak[2]][weak[3]] = newrec
            protected[(code, nm)] = seed + COOLDOWN
            removed[(code, weak[1])] = seed + COOLDOWN
            pack["stats"] = bc.pack_stats(pack)
            swaps.append({"seed": seed, "set": code, "colour": col, "out": weak[1],
                          "in": nm, "out_score": round(weak[0], 2), "in_score": round(sc, 2),
                          "series": "%d-%d" % (w[code], l[code])})


async def run_season(seeds, smart, do_rotate, out_path, threshold):
    coll0 = json.load(open(sim_web.COLL, encoding="utf-8"))
    # worlds.json has old art text in mixed encoding; sim_web also reads it strictly
    worlds = json.loads(open(sim_web.WORLDS, encoding="utf-8", errors="replace").read())
    coll = copy.deepcopy(coll0)
    codes = [s["code"] for s in coll["sets"]]
    cands, scores, cache_by = load_candidates(codes)
    cards = sim_web.build_cards()
    for code in codes:
        for col in COLORS:
            for sc, nm, c in cands[code][col]:
                if nm not in cards:
                    cards[nm] = js_card(c, code)
    js = open(sim_web.JS, encoding="utf-8").read()
    protected, removed, swaps = {}, {}, []
    tours = []
    httpd, url = sim_web.start_server()
    try:
        from playwright.async_api import async_playwright
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=sim_web.BROWSER_ARGS)
            ctx, page = await sim_web.open_page(browser, url, cards, js)
            t0 = time.time()
            for seed in seeds:
                payload = sim_web.payload_from_coll(coll, worlds, True, smart)
                res = await page.evaluate("([p, s]) => window.__wowTournament(p, s)", [payload, seed])
                tours.append(compact(res))
                if do_rotate:
                    by_code = {s["code"]: s for s in coll["sets"]}
                    rotate(seed, coll, by_code, res["matches"], cands, scores, cache_by,
                           protected, removed, threshold, swaps)
                print("seed %-6d champion %-12s swaps %d (%.0f s)" % (
                    seed, res["champion"], len(swaps), time.time() - t0), flush=True)
            await ctx.close()
            await browser.close()
    finally:
        httpd.shutdown()
    out = {"seeds": seeds, "smart": bool(smart), "rotate": bool(do_rotate),
           "threshold": threshold, "tournaments": tours, "swaps": swaps}
    if out_path:
        games = sum(sum(len(m["games"]) for m in t["matches"]) for t in tours)
        out["summary"] = {"games": games,
                          "timeouts": sum(t["stats"]["timeouts"] for t in tours),
                          "errs": sum(t["stats"]["errs"] for t in tours),
                          "failed": sum(t["stats"]["failed"] for t in tours),
                          "draws": sum(t["stats"]["draws"] for t in tours)}
        json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False)
        print("written", out_path, out["summary"])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=336)
    ap.add_argument("--count", type=int, default=50)
    ap.add_argument("--smart", action="store_true")
    ap.add_argument("--rotate", action="store_true")
    ap.add_argument("--out", default="")
    ap.add_argument("--swap-after-loss", type=float, default=0.40)
    a = ap.parse_args()
    seeds = list(range(a.start, a.start + a.count))
    asyncio.run(run_season(seeds, a.smart, a.rotate, a.out, a.swap_after_loss))


if __name__ == "__main__":
    main()
