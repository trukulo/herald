# -*- coding: utf-8 -*-
"""Fetch Ravnica: City of Guilds (RAV) into effectcraft/cache/rav.json.

The other sets already have a cache file in effectcraft/cache; RAV did not.

Usage: python tools/war/fetch_rav.py
"""
import json
import os
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "effectcraft", "cache", "rav.json")
API = "https://api.scryfall.com/cards/search"
HEAD = {"User-Agent": "HeraldWar/1.0", "Accept": "application/json"}


def get(url):
    req = urllib.request.Request(url, headers=HEAD)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            print("retry", e)
            time.sleep(3 + attempt * 3)
    raise SystemExit("cannot reach Scryfall")


def main():
    url = API + "?" + urllib.parse.urlencode({"q": "set:rav unique:cards", "order": "name"})
    cards = []
    while url:
        page = get(url)
        cards.extend(page.get("data", []))
        print("got", len(cards), "of", page.get("total_cards"))
        url = page.get("next_page")
        time.sleep(0.1)
    json.dump(cards, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
    print("saved", len(cards), "->", OUT)


if __name__ == "__main__":
    main()
