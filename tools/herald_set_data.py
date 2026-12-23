# -*- coding: utf-8 -*-
"""Datos por set para la tabla de Colecciones.

Para cada set principal desde 2015 baja las cartas de Scryfall (una por carta,
sin variantes de arte) y calcula:

  * precio del set: suma de una copia de cada carta monocolor seleccionable
    para Heraldo (pool legal: identidad de color exactamente uno, sin tierras
    ni cartas de The List), en USD y no foil.
  * precio sin el top 3: esa suma menos las tres cartas más caras. Así se ve
    lo que cuesta el pool cuando el dinero no lo ponen tres bombas.
  * tipos de carta por color del pool legal: criaturas, instantáneos,
    conjuros, encantamientos, artefactos, planeswalkers y otros. Pool legal =
    identidad de color exactamente uno (monocolor), sin tierras no básicas y
    sin cartas incoloras.

Escribe data/herald_prices.js y data/herald_types.js.

Uso: python tools/herald_set_data.py [--force]
"""
import json
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
import tempfile

CACHE = os.path.join(ROOT, "effectcraft", "cache")
OUT_PRICES = os.path.join(ROOT, "data", "herald_prices.js")
OUT_TYPES = os.path.join(ROOT, "data", "herald_types.js")
UA = "HeraldSetData/1.0 (fan format web tool)"
DELAY = 0.12
COLORS = ["W", "U", "B", "R", "G"]


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.loads(r.read().decode("utf-8"))


def load_codes():
    src = open(os.path.join(ROOT, "data", "herald_sets.js"), encoding="utf-8").read()
    i = src.index("window.__HERALD_SETS")
    j = src.index("];", i)
    data = json.loads(src[src.index("[", i): j + 1])
    out = []
    for s in data:
        if s.get("premier") is False:
            continue
        if str(s.get("released") or "")[:4] < "2015":
            continue
        if s.get("code") in ("PLST", "SLD"):
            continue
        # solo colecciones jugables: 12 cartas legales o mas de cada color, la misma
        # regla que usa la tabla. Los sets anunciados a medias no se descargan.
        colors = s.get("colors") or {}
        if any(int(colors.get(c) or 0) < 12 for c in COLORS):
            continue
        out.append(s["code"])
    return out


def fetch_set(code, force=False):
    path = os.path.join(CACHE, "%s.json" % code)
    if os.path.exists(path) and not force:
        return json.load(open(path, encoding="utf-8"))
    cards, url = [], "https://api.scryfall.com/cards/search?q=e%%3A%s%%20game%%3Apaper&unique=cards&order=set" % code.lower()
    while url:
        page = get(url)
        cards.extend(page.get("data") or [])
        url = page.get("next_page")
        time.sleep(DELAY)
    json.dump(cards, open(path, "w", encoding="utf-8"))
    return cards


def usd(c):
    v = (c.get("prices") or {}).get("usd")
    try:
        return float(v) if v not in (None, "") else 0.0
    except (TypeError, ValueError):
        return 0.0


def type_key(c):
    tl = str(c.get("type_line") or "").lower()
    if "creature" in tl:
        return "creature"
    if "planeswalker" in tl:
        return "planeswalker"
    if "instant" in tl:
        return "instant"
    if "sorcery" in tl:
        return "sorcery"
    if "enchantment" in tl:
        return "enchantment"
    if "artifact" in tl:
        return "artifact"
    if "land" in tl:
        return "land"
    return "other"


def main():
    os.makedirs(CACHE, exist_ok=True)
    force = "--force" in sys.argv
    codes = load_codes()
    prices, types = {}, {}
    for code in codes:
        try:
            cards = fetch_set(code, force)
        except Exception as e:  # noqa: BLE001
            print("skip", code, e)
            continue
        # una copia de cada carta única, sin foil
        uniq = {}
        for c in cards:
            if c.get("layout") in ("token", "emblem", "art_series", "double_faced_token"):
                continue
            if "paper" not in (c.get("games") or []):
                continue
            # solo cartas impresas en ese set: e:CODE también trae hojas extra y bonus sheets
            if str(c.get("set") or "").lower() != code.lower():
                continue
            if c.get("promo") or c.get("digital"):
                continue
            if "thelist" in (c.get("promo_types") or []):
                continue
            uniq.setdefault(c.get("name"), c)
        # pool legal de Heraldo: hechizos monocolor (sin tierras ni incoloras)
        pool = [c for c in uniq.values()
                if len(c.get("color_identity") or []) == 1
                and c.get("color_identity")[0] in COLORS
                and "land" not in str(c.get("type_line") or "").lower()]
        rows = sorted(pool, key=usd, reverse=True)
        total = sum(usd(c) for c in rows)
        top3 = rows[:3]
        top3_sum = sum(usd(c) for c in top3)
        prices[code] = {
            "set": round(total, 2),
            "noTop3": round(total - top3_sum, 2),
            "top3": round(top3_sum, 2),
            "top3Names": [c.get("name") for c in top3 if usd(c) > 0],
            "cards": len(rows),
            "updated": time.strftime("%Y-%m-%d"),
        }
        tc = {}
        for col in COLORS:
            tc[col] = {"creature": 0, "instant": 0, "sorcery": 0, "enchantment": 0,
                       "artifact": 0, "planeswalker": 0, "other": 0, "land": 0}
        for c in uniq.values():
            ci = c.get("color_identity") or []
            if len(ci) != 1 or ci[0] not in COLORS:
                continue
            k = type_key(c)
            if k == "land" and not c.get("basic_land") and str(c.get("type_line") or "").lower().count("basic") == 0:
                continue
            tc[ci[0]][k] += 1
        types[code] = tc
        print("%-5s %8.2f  sin top3 %8.2f  cartas %d" % (code, total, total - top3_sum, len(rows)), flush=True)

    upd = time.strftime("%Y-%m-%d")
    hdr_p = ("/* Precios orientativos de cada set: Scryfall, una copia de cada carta unica, USD sin foil.\n"
             "   \"set\" = cartas monocolor seleccionables para Heraldo (sin tierras ni The List);\n"
             "   \"noTop3\" = lo mismo sin las tres cartas mas caras\n"
             "   (\"top3\" y \"top3Names\" dicen cuanto y cuales). Generado por tools/herald_set_data.py el %s. */\n" % upd)
    open(OUT_PRICES, "w", encoding="utf-8").write(
        hdr_p + "window.__HERALD_PRICES=" + json.dumps(prices, ensure_ascii=False, sort_keys=True) + ";\n")
    hdr_t = ("/* Tipos de carta por color en cada set: pool legal monocolor sin tierras no basicas.\n"
             "   Generado por tools/herald_set_data.py el %s. */\n" % upd)
    open(OUT_TYPES, "w", encoding="utf-8").write(
        hdr_t + "window.__HERALD_TYPES=" + json.dumps(types, ensure_ascii=False, sort_keys=True) + ";\n")
    print("sets:", len(prices))
    # añade "deck" (precio de una buena colección Herald) con el criterio de js/pack_ai.js
    try:
        import subprocess
        subprocess.run(["node", os.path.join(HERE, "herald_deck_prices.mjs")], check=False)
    except Exception as e:  # noqa: BLE001
        print("aviso: no se pudo calcular Precio Deck:", e)


if __name__ == "__main__":
    main()
