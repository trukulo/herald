# -*- coding: utf-8 -*-
"""Escenarios de Core Set 2020 con el motor real (Playwright).

Uso: python tools/m20_check.py   (termina con código 1 si algo falla)
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "war"))
import sim_web as S  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

SCENARIO = r"""async (name) => {
  window.setTimeout = () => 0; window.setInterval = () => 0;
  const deck = {name:'t', cards:Array(40).fill('Forest'), identity:['W','U']};
  const A = mkPlayer('A', deck, 0), B = mkPlayer('B', deck, 1);
  Object.assign(G, {you:A, ai:B, seats:[A,B], alive:[true,true], mode:'duel', active:1, turn:'ai',
    turnNo:5, phase:'main1', log:[], over:false, busy:false, auto:true, selected:new Set(), stack:[], _seenBf:new Set()});
  const put = (P, n) => { const x = instantiate(n); x.summoning = false; P.bf.push(x); return x; };
  ['Plains','Island','Swamp','Mountain','Forest'].forEach(l => { for (let i = 0; i < 3; i++) put(B, l); });
  put(B, 'Yoked Ox'); put(A, 'Yoked Ox'); put(A, 'Cloudkin Seer');
  A.lib = Array(6).fill('Plains'); B.lib = ['Plains','Island','Swamp','Forest','Plains','Island','Swamp'];
  A.hand = []; B.hand = [name, 'Plains', 'Island', 'Swamp', 'Forest']; A.cmd = B.cmd = null;
  await aiCast(B, 1);
  try { window.SAGA_PW.seed(); window.SAGA_PW.tick(); } catch (e) {}
  checkDeaths();
  return {life:[A.life, B.life], hand:B.hand.length, lib:B.lib.length, gy:B.gy.length,
    lands:B.bf.filter(x => x.card.land).length, mine:B.bf.filter(x => !x.card.land).map(x => x.name),
    foe:A.bf.map(x => x.name)};
}"""

CASES = [
    ("Bishop of Wings", "no gana vida al entrar", lambda r: r["life"] == [20, 20]),
    ("Dread Presence", "ni roba ni daña al entrar",
     lambda r: r["lib"] == 7 and "Cloudkin Seer" in r["foe"]),
    ("Cavalier of Gales", "roba 3 y devuelve 2", lambda r: r["lib"] == 6 and r["hand"] == 5),
    ("Ajani, Inspiring Leader", "las 2 vidas son del rival", lambda r: r["life"] == [22, 20]),
    ("Yarok's Wavecrasher", "devuelve otra criatura",
     lambda r: "Yarok's Wavecrasher" in r["mine"] and "Yoked Ox" not in r["mine"]),
    ("Cavalier of Thorns", "pone una tierra y muele 4", lambda r: r["lands"] == 16 and r["gy"] == 4),
    ("Cavalier of Flame", "roba lo que descarta", lambda r: r["gy"] > 0 and r["lib"] == 7 - r["gy"]),
    ("Chandra's Flame Wave", "daña a las criaturas", lambda r: "Cloudkin Seer" not in r["foe"]),
]


async def main():
    httpd, url = S.start_server()
    cards, bad = S.build_cards(), 0
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=S.BROWSER_ARGS)
            for name, what, ok in CASES:
                ctx, page = await S.open_page(browser, url, cards, open(S.JS, encoding="utf-8").read())
                r = await page.evaluate(SCENARIO, name)
                good = ok(r)
                bad += not good
                print("%s %s: %s%s" % ("ok " if good else "MAL", name, what, "" if good else "  %s" % r))
                await ctx.close()
            await browser.close()
    finally:
        httpd.shutdown()
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    asyncio.run(main())
