# -*- coding: utf-8 -*-
"""War of the Worlds: bulk tournaments on the real web rules engine.

Loads index.html in headless Chromium (Playwright) and reuses the silent
AI-vs-AI harness of js/battle_test.js (window.__battleTest.game), so every
game is played by the page engine (rules, stack, combat, AI) with no board
painting. tools/war/wow_web_sim.js adds the tournament layer: two groups of
six, round robin, top four per group, quarter-finals, semi-finals and final,
Bo3 with one veto per colour and no repeated pair. Before game 1 each player
rolls a d20 and the highest roll starts; games 2 and 3 alternate the starter.
The starter does not draw a card in their first turn (rule of the format).

Every tournament runs in its own process and its own browser, with a seeded
RNG per game (Math.random and crypto.getRandomValues), so the result only
depends on the seed. A tournament hash excludes wall-clock fields.

Usage:
  python tools/war/sim_web.py --seeds 336 --workers 1 --out salida.json
  python tools/war/sim_web.py --start 336 --count 20 --workers 2 --out salida.json
  python tools/war/sim_web.py --parity 336

Nothing in data/ is modified.
"""
import argparse
import asyncio
import concurrent.futures
import functools
import hashlib
import http.server
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time

from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
COLL = os.path.join(ROOT, "data", "war", "collections.json")
COLL_JS = os.path.join(ROOT, "data", "war", "collections_js.json")
WORLDS = os.path.join(ROOT, "data", "war", "worlds.json")
JS = os.path.join(HERE, "wow_web_sim.js")
BASIC = {"W": "Plains", "U": "Island", "B": "Swamp", "R": "Mountain", "G": "Forest"}

PREP = r"""
() => {
  window.__simFast = true;
  window.__simNoYield = true;     /* breathe() does not yield: page timers never run mid-game */
  window.__simGameMs = 3600000;   /* no clock cut: the game ends by life or by the 40-turn cap */
  /* Virtual clock: Date.now() advances 1 ms per read, deterministically. It is the
     smallest advance that still lets the engine's time windows expire. A frozen clock
     broke them: ward's 60 ms stamp (target._wardAt) never expired, so one payment
     covered the target for the whole game. One read = 1 ms keeps the intent: reads
     inside one resolution are 1 ms apart (ward 60 ms and magecraft 300 ms still
     dedupe a double ask) and separate resolutions expire after N reads instead of N
     real ms. performance.now() is frozen at 0: only visual code and the ms metric
     use it, not rules. Watchdogs that count real seconds are turned off instead of
     measured in reads: turnUnstick below and aiGuard (20 s closes an AI turn). */
  try {
    window.__vt = 1800000000000;
    Date.now = function () { return ++window.__vt; };
    performance.now = function () { return 0; };
  } catch (e) {}
  try { if (window.__turnUnstick && window.__turnUnstick._cfg) window.__turnUnstick._cfg(1e12, 1e12); } catch (e) {}
  try { if (window.__aiGuard) window.__aiGuard.limit = 1e12; } catch (e) {}
  /* Visual effects off. board_cinematic_v21 hooks playFromHand / resolveCombat and its
     sparks call Math.random(); how many sparks run depends on real time (slot/release
     timers), so the game's random stream is not reproducible under load. */
  try { if (window.HeraldFX && window.HeraldFX.quality) window.HeraldFX.quality('off', false); } catch (e) {}
  /* NOTE: page timers are blocked only while a tournament runs (see wow_web_sim.js),
     after the delayed install handlers of the page have run (breathe can yield again
     with the virtual clock, so blocked timers must not be re-armed mid-tournament). */
  ['renderBoard','renderPhase','renderCommand','renderLog','jBanner','toast','burstAt','jimpact','floatAt','paint']
    .forEach(function(fn){ try{ if(typeof window[fn]==='function') window[fn]=function(){}; }catch(e){} });
  /* endGame(winner) knows who wins (life 0, empty library, Atemsis...): keep it in
     G._simWinner so the harness does not guess by remaining life. endDraw marks a draw. */
  try { endGame = function(w){ if (G && !G.over) { G.over = true; G._simWinner = (w === 'you' || w === 'ai') ? w : null; } }; } catch (e) {}
  try { endDraw = function(){ if (G && !G.over) { G.over = true; G._simWinner = 'draw'; } }; } catch (e) {}
  /* the engine shuffles with crypto.getRandomValues; route it through Math.random
     so the per-game seed of the harness controls the whole game */
  try {
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues = function (buf) {
        for (var i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 4294967296) >>> 0;
        return buf;
      };
    }
  } catch (e) {}
  return true;
}
"""


def build_deck(world, pair, label):
    cards = []
    for c in pair:
        p = world["packs"][c]
        cards.extend(x["name"] for x in p["creatures"])
        cards.extend(x["name"] for x in p["spells"])
    for c in pair:
        cards.extend([BASIC[c]] * 8)
    best, bs = None, -1
    for c in pair:
        for x in world["packs"][c]["creatures"]:
            try:
                pw, to = [int(v) for v in str(x.get("pt", "0/0")).split("/")]
            except Exception:
                pw, to = 0, 0
            sc = (x.get("cmc") or 0) * 2 + pw + to
            if sc > bs or (sc == bs and (best is None or x["name"] < best)):
                bs, best = sc, x["name"]
    return {"name": label, "cards": cards, "captain": best, "commander": best,
            "identity": list(pair), "sets": world["code"].upper(), "source": world["code"],
            "basicArt": {}, "basicArtLang": ""}


MATCHUP = os.path.join(ROOT, "data", "war", "pair_matchups.json")
# tasas de color del lote200b (juegos ganados por quien juega ese color); sesgo suave
COLOUR_RATE = {"W": 0.497, "U": 0.397, "B": 0.510, "R": 0.545, "G": 0.498}


def payload_from_coll(coll, worlds, shuffle_groups=False, smart=False, no_veto=False, balanced=False):
    """Payload from a collections dict (so a season can mutate its packs)."""
    by_code = {s["code"]: s for s in coll["sets"]}
    wmap = {w["code"]: w for w in worlds["worlds"]}
    sets = {}
    for code, w in wmap.items():
        s = by_code[code]
        sets[code] = {
            "code": code,
            "player": w["player"],
            "pairs": [[p["key"], p["strength"]] for p in s["pairs"]],
            "decks": {p["key"]: build_deck(s, p["key"], "%s · %s" % (w["player"], p["key"]))
                      for p in s["pairs"]},
        }
    out = {
        "sets": sets,
        "shuffleGroups": bool(shuffle_groups),
        "groups": worlds["groups"],
        "names": {c: wmap[c]["player"] for c in wmap},
        "power": {c: wmap[c]["power"] for c in wmap},
    }
    if smart:
        out["smart"] = True
        out["colorRate"] = COLOUR_RATE
        try:
            out["matchup"] = json.load(open(MATCHUP, encoding="utf-8"))
        except Exception:
            out["matchup"] = {}
    if no_veto:
        out["noVeto"] = True
    if balanced:
        out["balanced"] = True
        out["noVeto"] = True
    return out


def build_payload(shuffle_groups=False, smart=False, no_veto=False, balanced=False):
    coll = json.load(open(COLL, encoding="utf-8"))
    worlds = json.load(open(WORLDS, encoding="utf-8"))
    return payload_from_coll(coll, worlds, shuffle_groups, smart, no_veto, balanced)


def build_cards():
    """Card definitions for the web engine (data/war/collections_js.json)."""
    raw = open(COLL_JS, encoding="utf-8", errors="replace").read()
    cj = json.loads(raw)
    out = {}
    for cols in cj.values():
        for lst in cols.values():
            for c in lst:
                out[c["name"]] = c
                if " // " in c["name"]:
                    out[c["name"].split(" // ")[0]] = c
    return out


def canonical(o):
    """Drop wall-clock fields before hashing / comparing results."""
    if isinstance(o, dict):
        return {k: canonical(v) for k, v in sorted(o.items()) if k not in ("wall_ms", "ms")}
    if isinstance(o, list):
        return [canonical(x) for x in o]
    return o


def tournament_hash(t):
    data = json.dumps(canonical(t), sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(data.encode("utf-8")).hexdigest()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class LocalServer(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256   # two browsers load ~140 scripts at once
    allow_reuse_address = True


def start_server():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = LocalServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, "http://127.0.0.1:%d" % httpd.server_address[1]


BROWSER_ARGS = [
    "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding", "--disable-background-networking",
]


# "engine installed": every delayed install handler that changes rules is in place.
# Only stable flags: wrapper flags on functions can move when another layer re-wraps
# (war's resolveCombat.__hw disappears at ~2 s, herald_mass's __heraldMass is never on
# the surface). What stays: rules_fix installLate (aiBlocks.__tapAtk, 600 ms after load)
# and the rival layer (startGame/endGame/aiCast __rv, 900 ms and load+400 ms); the
# synchronous layer installs (EVERGREEN, rulesMono) happen on load, before readyState
# 'complete'. war only records combats when __simFast is off, so it is not awaited.
ENGINE_READY = """() => document.readyState==='complete'
  && typeof window.__battleTest==='object'
  && typeof window.startGame==='function' && window.startGame.__rv===true
  && typeof window.endGame==='function' && window.endGame.__rv===true
  && typeof window.aiCast==='function' && window.aiCast.__rv===true
  && typeof window.cardOfSafe==='function'
  && typeof window.aiBlocks==='function' && window.aiBlocks.__tapAtk===true
  && typeof window.EVERGREEN==='object' && typeof window.__rulesMono==='object'"""


async def open_page(browser, url, cards, js):
    ctx = await browser.new_context()
    page = await ctx.new_page()

    async def block_remote(r):
        await r.abort()

    # only abort external traffic; local files go straight to the local server
    await page.route(re.compile(r"^https?://(?!127\.0\.0\.1[:/])"), block_remote)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:200]))
    page.on("requestfailed", lambda r: errs.append("reqfail: " + r.url[-70:]))
    await page.goto(url + "/index.html", wait_until="domcontentloaded", timeout=120000)
    ok = False
    for _ in range(480):
        try:
            ok = await page.evaluate(ENGINE_READY)
        except Exception as e:
            errs.append("eval: " + str(e)[:120])
            ok = False
        if ok:
            break
        await asyncio.sleep(0.25)
    if not ok:
        try:
            st = await page.evaluate("() => ({rs: document.readyState, bt: typeof window.__battleTest, sg: typeof window.startGame, cs: typeof window.cardOfSafe, tapAtk: !!(window.aiBlocks && window.aiBlocks.__tapAtk), rvStart: !!(window.startGame && window.startGame.__rv), rvEnd: !!(window.endGame && window.endGame.__rv), rvCast: !!(window.aiCast && window.aiCast.__rv), evergreen: typeof window.EVERGREEN, mono: typeof window.__rulesMono, scripts: document.scripts.length})")
        except Exception as e:
            st = "diag eval failed: %s" % e
        raise RuntimeError("web engine did not become ready (%s); page errors: %s" % (st, errs[:5]))
    # no fixed wait: ENGINE_READY above already confirmed the engine is installed
    await page.evaluate(PREP)
    await page.evaluate("""(cards) => {
      Object.keys(cards).forEach(function(k){ CARD[k] = cards[k]; });
      return Object.keys(CARD).length;
    }""", cards)
    await page.add_script_tag(content=js)
    await page.evaluate("() => window.__wowTournament !== undefined")
    return ctx, page


async def play_one(seed, url, payload, js, cards):
    """One tournament in a fresh browser and a fresh page."""
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=BROWSER_ARGS)
        try:
            ctx, page = await open_page(browser, url, cards, js)
            t0 = time.time()
            res = await page.evaluate("([p, s]) => window.__wowTournament(p, s)", [payload, seed])
            wall = int((time.time() - t0) * 1000)
            await ctx.close()
        finally:
            await browser.close()
    return res, wall


def run_one_process(seed, url, out_path, shuffle_groups=False, smart=False, no_veto=False, balanced=False):
    payload = build_payload(shuffle_groups, smart, no_veto, balanced)
    cards = build_cards()
    js = open(JS, encoding="utf-8").read()
    res, wall = asyncio.run(play_one(seed, url, payload, js, cards))
    entry = {"seed": seed, "hash": tournament_hash(res), "wall_ms": wall, "tournament": res}
    json.dump(entry, open(out_path, "w", encoding="utf-8"), ensure_ascii=False)
    return entry


def run_batch(seeds, workers, url, tmpdir, shuffle_groups=False, smart=False, no_veto=False, balanced=False):
    """Run one subprocess per tournament; up to `workers` at the same time."""
    results = {}

    def task(seed):
        out = os.path.join(tmpdir, "t_%d.json" % seed)
        cmd = [sys.executable, os.path.abspath(__file__), "--one", str(seed), "--out", out, "--url", url]
        if shuffle_groups:
            cmd.append("--shuffle-groups")
        if smart:
            cmd.append("--smart")
        if no_veto:
            cmd.append("--no-veto")
        if balanced:
            cmd.append("--balanced")
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
        if r.returncode != 0 or not os.path.exists(out):
            raise RuntimeError("seed %d failed (rc %d): %s" % (
                seed, r.returncode, (r.stderr or r.stdout or "")[-600:]))
        return json.load(open(out, encoding="utf-8"))

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, workers)) as ex:
        futs = {ex.submit(task, s): s for s in seeds}
        for f in concurrent.futures.as_completed(futs):
            e = f.result()
            results[e["seed"]] = e
    return results


def write_summary(entries, workers, total_ms, out_path):
    tlist = [entries[s] for s in sorted(entries)]
    summary = {
        "seeds": [e["seed"] for e in tlist], "workers": workers, "total_ms": total_ms,
        "games": sum(sum(len(m["games"]) for m in e["tournament"]["matches"]) for e in tlist),
        "timeouts": sum(e["tournament"]["stats"]["timeouts"] for e in tlist),
        "errs": sum(e["tournament"]["stats"]["errs"] for e in tlist),
        "failed": sum(e["tournament"]["stats"]["failed"] for e in tlist),
        "draws": sum(e["tournament"]["stats"]["draws"] for e in tlist),
        "hashes": {str(e["seed"]): e["hash"] for e in tlist},
        "tournaments": [e["tournament"] for e in tlist],
    }
    if out_path:
        json.dump(summary, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return summary


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=336)
    ap.add_argument("--count", type=int, default=1)
    ap.add_argument("--seeds", default="")
    ap.add_argument("--workers", type=int, default=1)
    ap.add_argument("--out", default="")
    ap.add_argument("--parity", type=int, default=0, help="compare seed with workers=1 vs workers=2 (seeds S and S+1)")
    ap.add_argument("--one", type=int, default=0, help="internal: run one tournament in this process")
    ap.add_argument("--url", default="")
    ap.add_argument("--shuffle-groups", action="store_true", help="draw the two groups of six at random per seed")
    ap.add_argument("--smart", action="store_true", help="veto and pair choice that respond to the opponent (matchup table)")
    ap.add_argument("--no-veto", action="store_true", help="disable vetoes (test mode): always pick the best legal pair")
    ap.add_argument("--balanced", action="store_true", help="balanced pair selection: greedy color-balanced pair choice (test mode)")
    a = ap.parse_args()

    if a.one:
        run_one_process(a.one, a.url, a.out, a.shuffle_groups, a.smart, a.no_veto, a.balanced)
        return

    httpd, url = start_server()
    tmpdir = tempfile.mkdtemp(prefix="wow_sim_")
    try:
        if a.parity:
            s = a.parity
            r1 = run_batch([s], 1, url, tmpdir, a.shuffle_groups, a.smart, a.no_veto, a.balanced)[s]
            both = run_batch([s, s + 1], 2, url, tmpdir, a.shuffle_groups, a.smart, a.no_veto, a.balanced)
            r2 = both[s]
            h1, h2 = r1["hash"], r2["hash"]
            ok = h1 == h2
            print("parity seed %d: workers=1 %s" % (s, h1))
            print("parity seed %d: workers=2 %s" % (s, h2))
            print("PARITY", "OK (same result)" if ok else "FAIL (different result)")
            if a.out:
                json.dump({"w1": r1, "w2": r2}, open(a.out, "w", encoding="utf-8"), ensure_ascii=False)
            sys.exit(0 if ok else 1)

        seeds = [int(x) for x in a.seeds.split(",") if x.strip()] if a.seeds else list(range(a.start, a.start + a.count))
        t0 = time.time()
        entries = run_batch(seeds, a.workers, url, tmpdir, a.shuffle_groups, a.smart, a.no_veto, a.balanced)
        total_ms = int((time.time() - t0) * 1000)
        summary = write_summary(entries, a.workers, total_ms, a.out)
        print("seeds %d, workers %d, tournaments %d, games %d, total %.2f s (%.0f ms/tournament avg)" % (
            len(seeds), a.workers, len(summary["tournaments"]), summary["games"], total_ms / 1000.0,
            total_ms / max(1, len(seeds))))
        print("timeouts %d, engine errors %d, failed games %d, draws retried %d" % (
            summary["timeouts"], summary["errs"], summary["failed"], summary["draws"]))
        for e in sorted(entries.values(), key=lambda x: x["seed"]):
            t = e["tournament"]
            print("seed %-6d champion %-12s games %2d  %5d ms  %s" % (
                e["seed"], t["champion"], sum(len(m["games"]) for m in t["matches"]), e["wall_ms"], e["hash"][:12]))
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
