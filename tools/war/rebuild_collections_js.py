# -*- coding: utf-8 -*-
"""Regenera data/war/collections_js.json desde collections.json + effectcraft/cache.

El simulador (sim_web.build_cards) lee ese archivo; si se queda atrás respecto a
los sobres, las cartas que falten se juegan en blanco.

Uso: python tools/war/rebuild_collections_js.py
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sim_season import js_card  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
WAR = os.path.join(ROOT, "data", "war")
OUT = os.path.join(WAR, "collections_js.json")
BASIC = {"W": "Plains", "U": "Island", "B": "Swamp", "R": "Mountain", "G": "Forest"}
FACE = ("oracle_text", "mana_cost", "power", "toughness", "colors", "image_uris", "loyalty")


def walk(o):
    if isinstance(o, dict):
        if "name" in o and "type_line" in o:
            yield o
        else:
            for v in o.values():
                yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)


def load_cache(code):
    path = os.path.join(ROOT, "effectcraft", "cache", code + ".json")
    out = {}
    if not os.path.exists(path):
        return out
    with open(path, encoding="utf-8", errors="replace") as fh:
        for c in walk(json.load(fh)):
            if not c.get("oracle_text") and c.get("card_faces"):
                c = dict(c, **{k: v for k, v in c["card_faces"][0].items() if k in FACE})
            out.setdefault(c["name"], c)
            out.setdefault(c["name"].split(" // ")[0], c)
    return out


def main():
    with open(os.path.join(WAR, "collections.json"), encoding="utf-8") as fh:
        coll = json.load(fh)
    with open(OUT, encoding="utf-8", errors="replace") as fh:
        old = json.load(fh)
    old_by_name = {c["name"]: c for s in old.values() for l in s.values() for c in l}
    any_cache = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "effectcraft", "cache", "*.json"))):
        for k, v in load_cache(os.path.basename(f)[:-5]).items():
            any_cache.setdefault(k, (v, os.path.basename(f)[:-5]))
    res, missing = {}, []
    for s in coll["sets"]:
        code, own = s["code"], load_cache(s["code"])
        res[code] = {}
        for col, pack in s["packs"].items():
            cards = [old_by_name[BASIC[col]]] * 8
            for entry in pack["creatures"] + pack["spells"]:
                name = entry["name"]
                if name in own:
                    cards.append(dict(js_card(own[name], code), name=name))
                elif name in any_cache:
                    c, src = any_cache[name]
                    cards.append(dict(js_card(c, src), name=name))
                elif name in old_by_name:
                    cards.append(old_by_name[name])
                else:
                    missing.append((code, name))
            res[code][col] = cards
    if missing:
        sys.exit("faltan %d cartas, no se escribe nada: %s" % (len(missing), missing[:10]))
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(res, fh, ensure_ascii=False, separators=(",", ":"))
    print("sets %d, %d bytes" % (len(res), os.path.getsize(OUT)))


if __name__ == "__main__":
    main()
