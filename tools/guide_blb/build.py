#!/usr/bin/env python3
"""Build the Herald collection guide for Bloomburrow (BLB) as a PDF.

Reads the Scryfall cache in effectcraft/cache/blb.json, keeps only cards that
are legal in a Herald pack (single colour, no lands), joins the hand-written
notes in tools/guide_blb/notes/*.json, renders one HTML file and prints it to
guides/Herald-Bloomburrow-Guide-EN.pdf with headless Chrome.

    python tools/guide_blb/build.py

Images are cached in the system temp folder, so a rebuild is fast.
"""

import concurrent.futures
import io
import json
import math
import os
import subprocess
import sys
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, "effectcraft", "cache", "blb.json")
NOTES = os.path.join(ROOT, "tools", "guide_blb", "notes")
OUT_DIR = os.path.join(ROOT, "guides")
OUT_PDF = os.path.join(OUT_DIR, "Herald-Bloomburrow-Guide-EN.pdf")
IMG_DIR = os.path.join(tempfile.gettempdir(), "herald_guide_blb")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
HEX = {"W": "#a8863f", "U": "#2f6f95", "B": "#5a4a63", "R": "#b04b38", "G": "#4a7a4a"}
BANNER = {"cover": "Beza, the Bounding Spring"}
PAIR = {
    "WU": ("Fliers and tricks", "Small fliers plus cheap bounce. The pair that wins the air and never runs out of cards."),
    "WB": ("Life and drain", "White gains, black makes them lose. A slow pair that wins any race."),
    "WR": ("Valiant Mice", "Target your own creatures, grow them and attack. The fastest pair in the set."),
    "WG": ("Wide Rabbits", "Tokens and anthems next to green counters. The widest board in the format."),
    "UB": ("Threshold", "Cards, surveil and a full graveyard. Both colours pay for the same seven cards."),
    "UR": ("Spells", "Otters with prowess and red pingers turn every trick into damage."),
    "UG": ("Ramp and fliers", "Green holds the ground and ramps, blue draws and attacks the air."),
    "BR": ("Removal and reach", "The best cheap removal plus drain. Kill the blocker, attack, finish."),
    "BG": ("Forage", "Food, Squirrels and reanimation. Every sacrifice becomes a card."),
    "RG": ("Expend", "Spend four mana every turn and both colours pay you for it."),
}

CHAPTER = {
    "W": {
        "line": "Small bodies, lifelink and a wide board of animals.",
        "does": "White is the colour of the small and the many: Rabbits, Mice, Bats and Birds, most of them at one "
                "and two mana, with lifegain and anthems that reward a wide board. It has the best cheap fliers and "
                "the cleanest answers to any permanent. Its weakness is size: almost nothing in white wins a fight "
                "alone, so the pack must attack with numbers.",
        "creatures": "Flowerfoot Swordmaster, Brightblade Stoat, Nettle Guard, Valley Questcaller, Hop to It, "
                     "Warren Warleader, Shrike Force",
        "answers": "Banishing Light, Parting Gust, Repel Calamity, Starfall Invocation, Sonar Strike",
        "value": "Caretaker's Talent, Hop to It, Season of the Burrow, Valley Questcaller, Star Charter",
        "pairs": [("WU", "Fliers plus cards. Small bodies in the air and a trick for every combat."),
                  ("WB", "Lifegain and drain. Every point you gain is a point they lose."),
                  ("WR", "The fastest white pack: valiant Mice, haste and first strike."),
                  ("WG", "Rabbits and anthems. The widest board in the format.")],
        "traps": "Brave-Kin Duo and Seasoned Warrenguard are bodies, not plans. Builder's Talent needs artifacts or "
                 "Auras to grow. Beza gives value but never ends a game alone.",
    },
    "U": {
        "line": "Tempo, small fliers and cards, with Otters and Rats.",
        "does": "Blue is the colour of the small trick: cheap bounce, cheap counters and creatures that grow with "
                "every spell. It has almost no removal that kills a creature, so it survives by tapping, bouncing and "
                "copying. Otters and Birds attack the air, and Rats fill the graveyard for threshold.",
        "creatures": "Mockingbird, Plumecreed Escort, Shoreline Looter, Kitsa, Splash Lasher, Knightfisher, Eddymurk Crab",
        "answers": "Long River's Pull, Into the Flood Maw, Sugar Coat, Spellgyre, Charmed Sleep, Kitnap",
        "value": "Stormchaser's Talent, Gossip's Talent, Valley Floodcaller, Thieving Otter, Season of Weaving",
        "pairs": [("WU", "Tempo and fliers. The pair that stalls best, and wins late."),
                  ("UB", "Threshold: both colours want seven cards in the graveyard."),
                  ("UR", "Spells. Otters and prowess turn every trick into damage."),
                  ("UG", "Ramp into fliers. Green blocks, blue draws and attacks.")],
        "traps": "Portent of Calamity and Mind Spring need eight mana. Thought Shucker wants a full graveyard. "
                 "Mockingbird copies nothing on an empty board.",
    },
    "B": {
        "line": "Removal, drain and the graveyard.",
        "does": "Black is the colour of the trade: the cheapest removal in the set, creatures that die well and "
                "cards that come back. It also drains, because Bats and Squirrels turn every point of life gained into "
                "a point lost. Its bodies are small for the cost, so the removal and the graveyard must do the work.",
        "creatures": "Ravine Raider, Agate-Blade Assassin, Starscape Cleric, Darkstar Augur, Persistent Marshstalker, "
                     "Maha, Its Feathers Night",
        "answers": "Fell, Feed the Cycle, Nocturnal Hunger, Early Winter, Consumed by Greed",
        "value": "Scavenger's Talent, Bandit's Talent, Diresight, Sinister Monolith, Coiling Rebirth",
        "pairs": [("WB", "The most controlling pair. Both packs answer, neither finishes fast."),
                  ("UB", "Answers plus cards. Hard to beat once it stabilises."),
                  ("BR", "Removal and reach. Black kills, red finishes."),
                  ("BG", "Forage and reanimation. Every sacrifice becomes a card.")],
        "traps": "Stargaze costs life and cards. Huskburster Swarm costs eight without a full graveyard. "
                 "Coiling Rebirth needs a creature in the yard.",
    },
    "R": {
        "line": "Speed, cheap removal and spells that add damage.",
        "does": "Red is the fastest colour and the one that punishes every spell: Mice with haste, Otters that ping, "
                "Lizards that grow. Its removal is the cheapest in the set and its creatures end games in two "
                "attacks. It has no card draw except looting, so every card must deal damage, trade or finish.",
        "creatures": "Heartfire Hero, Brazen Collector, Emberheart Challenger, Manifold Mouse, Hearthborn Battler, "
                     "Valley Flamecaller, Quaketusk Boar",
        "answers": "Take Out the Trash, Agate Assault, Rabid Gnaw, Wildfire Howl, Flame Lash",
        "value": "Artist's Talent, Festival of Embers, Byway Barterer, Stormsplitter, Season of the Bold",
        "pairs": [("WR", "The fastest pair: valiant Mice, first strike and burn."),
                  ("UR", "Spells. Every trick adds damage from two creatures."),
                  ("BR", "Removal plus reach. Black covers what red cannot kill."),
                  ("RG", "Expend: both colours pay you for four mana a turn.")],
        "traps": "Hoarder's Overflow needs four mana every turn. Festival of Embers exiles every card you lose. "
                 "Sunspine Lynx turns off your own lifegain too.",
    },
    "G": {
        "line": "Best bodies per mana, counters and tokens.",
        "does": "Green has the biggest bodies for the cost, the only real ramp and the best tokens: Squirrels, "
                "Frogs, Raccoons and Rabbits. It has almost no removal, only fights and reach, so it wins by making "
                "more creatures than the other pack can answer. Counters and Food pay for the rest.",
        "creatures": "Mistbreath Elder, Pawpatch Recruit, Valley Mightcaller, Tender Wildguide, Keen-Eyed Curator, "
                     "Honored Dreyleader, Fecund Greenshell",
        "answers": "Longstalk Brawl, Rabid Bite, Polliwallop, Pawpatch Formation, Hivespine Wolverine",
        "value": "Hunter's Talent, Innkeeper's Talent, Honored Dreyleader, Lumra, Season of Gathering",
        "pairs": [("WG", "The widest board: tokens, anthems and counters."),
                  ("UG", "Ramp into fliers. Green holds the ground, blue draws."),
                  ("BG", "Forage and Food. Green feeds the graveyard and black uses it."),
                  ("RG", "The biggest creatures plus the cheapest removal.")],
        "traps": "Colossification needs the creature to survive one turn. Fecund Greenshell needs ten lands. "
                 "Stocking the Pantry needs counters to exist.",
    },
}

MECHANICS = [
    ("Gift", "About 40 cards ask you to promise a gift: the opponent gets a Food, a Fish or a card, and you get a "
             "bigger effect. The gift arrives before the spell resolves, so a Fish can block and a card can be "
             "answered. Promise it when the extra effect wins the game, not when a 1/1 changes nothing."),
    ("Offspring", "Pay an extra cost and the creature enters with a 1/1 copy of itself. Two bodies from one card, and "
                  "the copy also carries the enters trigger. White, red and green have most of them. The extra cost is "
                  "usually two, so a three-drop becomes a five-mana play that leaves six power."),
    ("Valiant", "When you target your own creature for the first time each turn, it gets a bonus. Auras, tricks and "
                "abilities all turn it on, so a pack with six cheap tricks gets the bonus every turn. The bonus is "
                "small; the value is that it makes a pump spell into two effects."),
    ("Class", "An enchantment with three levels, paid one at a time. The first level is a small effect, the third "
              "usually wins the game. A Class is slow and never dies to creature removal, so it is the best place "
              "for the pack's engine."),
    ("Forage and Food", "Forage means exiling three cards from your graveyard or sacrificing a Food. About 15 cards "
                        "use it, and more make Food. A pack with forage needs a full graveyard, so it also wants "
                        "surveil, mill or a sacrifice outlet."),
    ("Tribes", "Every colour has two animal families: Rabbits and Mice (white), Bats (white and black), Birds "
               "(white and blue), Frogs (blue and green), Otters (blue and red), Rats (blue and black), Raccoons "
               "(red and green), Squirrels (black and green). Four cards of one family are a plan; two are a "
               "coincidence."),
]

STEPS = [
    ("1. Pick the identity of each pack first", "Decide what each colour is before you choose cards: white wide, "
     "blue tempo, black removal, red speed, green size. Five packs that do the same thing lose to the same thing."),
    ("2. Count the answers", "Each pack needs three or more cards that deal with a permanent you cannot attack "
     "through. Removal, counters, bounce and fights all count; an Aura counts only if the body survives."),
    ("3. Fill the curve, not the best cards", "8 creatures and 4 spells. Aim for two creatures at 1-2 mana, three "
     "at 3-4, two at 5 or more, one wildcard. A pack of six five-drops does nothing until turn five."),
    ("4. Check the theme, not the colour", "Gift, offspring, valiant, a Class, forage, a tribe: pick one per pack "
     "and give it four cards. A pack with two of everything is a pack with no plan."),
    ("5. Test it", "Save the collection in the Herald editor and run the pack tester. It reports the win rate of "
     "the ten pairs, the turn the herald lands and the bad hands. Change one card, test again."),
    ("6. Change one card at a time", "You cannot tell what worked if you change three. The tester keeps the old "
     "numbers so you can compare before and after."),
]


FIRST_PAGE = 12   # cards that fit next to the chapter header and the intro
PER_PAGE = 22     # cards in a full page of two columns


def split_cards(n):
    """Balanced page sizes: the intro page, then even pages of at most PER_PAGE."""
    if n <= FIRST_PAGE:
        return [n]
    rest = n - FIRST_PAGE
    pages = math.ceil(rest / PER_PAGE)
    base, extra = divmod(rest, pages)
    return [FIRST_PAGE] + [base + (1 if i < extra else 0) for i in range(pages)]


def load_cards():
    raw = json.load(open(CACHE, encoding="utf-8"))
    notes = {}
    for c in COLORS:
        notes.update(json.load(open(os.path.join(NOTES, c + ".json"), encoding="utf-8")))
    legal, illegal = [], []
    for card in raw:
        ok = ("Land" not in card["type_line"]
              and len(card.get("color_identity") or []) == 1
              and len(card.get("colors") or []) == 1)
        card["note"] = notes.get(card["name"])
        (legal if ok else illegal).append(card)
    order = {c: i for i, c in enumerate(COLORS)}
    legal.sort(key=lambda c: (order[c["colors"][0]], c["cmc"], c["name"]))
    return raw, legal, illegal


def _get(url, path, width):
    req = urllib.request.Request(url, headers={"User-Agent": "HeraldGuide/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(data)).convert("RGB")
        im = im.resize((width, round(width * im.height / im.width)))
        im.save(path, "JPEG", quality=78, optimize=True)
    except ImportError:
        open(path, "wb").write(data)


def download_images(cards, banners):
    os.makedirs(IMG_DIR, exist_ok=True)
    todo = []
    for card in cards:
        path = os.path.join(IMG_DIR, card["id"] + ".jpg")
        if not os.path.exists(path):
            todo.append((card["image_uris"]["normal"], path, 250))
    by_name = {c["name"]: c for c in cards}
    for name in banners:
        card = by_name.get(name)
        if not card:
            continue
        path = os.path.join(IMG_DIR, "art_" + card["id"] + ".jpg")
        if not os.path.exists(path):
            todo.append((card["image_uris"]["art_crop"], path, 900))
    print("images to download:", len(todo))
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for i, _ in enumerate(pool.map(lambda a: _get(*a), todo), 1):
            if i % 50 == 0:
                print("  ", i)
    return IMG_DIR


def esc(text):
    return (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


MANA_HEX = {"W": "#efe6c4", "U": "#a9cbe0", "B": "#a9a3ae", "R": "#e0a79b", "G": "#a8c4a4"}


def mana(cost):
    import re as _re
    out = []
    for tok in _re.findall(r"\{([^}]+)\}", cost or ""):
        if "/" in tok:
            out.append(f'<span class="msym hy">{esc(tok)}</span>')
        elif tok in MANA_HEX:
            out.append(f'<span class="msym" style="background:{MANA_HEX[tok]}">{tok}</span>')
        else:
            out.append(f'<span class="msym">{esc(tok)}</span>')
    return "".join(out)


def stars(score):
    out = []
    for i in range(1, 6):
        cls = "on" if i <= score else "off"
        out.append(f'<i class="{cls}"></i>')
    return "".join(out)


def type_line(card):
    t = card["type_line"]
    pt = ""
    if card.get("power") is not None:
        pt = f' <b>{card["power"]}/{card["toughness"]}</b>'
    return esc(t) + pt


def card_entry(card, img_dir):
    note = card["note"]
    herald = ' <span class="pick">Herald pick</span>' if note.get("h") else ""
    icons = {"common": "C", "uncommon": "U", "rare": "R", "mythic": "M"}
    return f'''<div class="entry">
  <div class="thumb"><img src="file:///{os.path.join(img_dir, card["id"] + ".jpg").replace(os.sep, "/")}" alt=""></div>
  <div class="body">
    <div class="name">{esc(card["name"])}<span class="cost">{mana(card["mana_cost"])}</span></div>
    <div class="type">{type_line(card)} <span class="rar">{icons[card["rarity"]]}</span></div>
    <div class="rate">{stars(note["s"])}<span class="tag">{esc(note["t"])}</span>{herald}</div>
    <div class="note">{esc(note["n"])}</div>
  </div>
</div>'''


def page(body, cls=""):
    return f'<section class="page {cls}">{body}</section>'


def table(head, rows, cls=""):
    h = "".join(f"<th>{c}</th>" for c in head)
    r = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in row) + "</tr>" for row in rows)
    return f'<table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{r}</tbody></table>'


def build_html(raw, legal, illegal, img_dir, out_html):
    by_color = {c: [x for x in legal if x["colors"][0] == c] for c in COLORS}
    total = len(raw)
    lands = [c for c in illegal if "Land" in c["type_line"]]
    multi = [c for c in illegal if "Land" not in c["type_line"]
             and len(c.get("colors") or []) > 1 or (len(c.get("colors") or []) == 1
             and len(c.get("color_identity") or []) > 1)]
    multi = [c for c in multi if "Land" not in c["type_line"]]
    colorless = [c for c in illegal if "Land" not in c["type_line"]
                 and len(c.get("colors") or []) == 0]
    print(f"set {total} · legal {len(legal)} · lands {len(lands)} · multicolour {len(multi)} · colourless {len(colorless)}")

    # Where is the set thin? bucket counts per colour.
    def bucket(cmc):
        if cmc <= 1:
            return "1"
        if cmc == 2:
            return "2"
        if cmc == 3:
            return "3"
        if cmc == 4:
            return "4"
        if cmc == 5:
            return "5"
        return "6+"

    curve = []
    for c in COLORS:
        counts = {b: 0 for b in ["1", "2", "3", "4", "5", "6+"]}
        for card in by_color[c]:
            counts[bucket(card["cmc"])] += 1
        curve.append([COLOR_NAME[c], len(by_color[c])] + [str(counts[b]) for b in ["1", "2", "3", "4", "5", "6+"]])

    rarity = []
    for c in COLORS:
        row = [COLOR_NAME[c]]
        for rar in ["common", "uncommon", "rare", "mythic"]:
            row.append(str(sum(1 for x in by_color[c] if x["rarity"] == rar)))
        rarity.append(row)

    def art(name):
        card = next((c for c in legal if c["name"] == name), None)
        if not card:
            return ""
        return "file:///" + os.path.join(img_dir, "art_" + card["id"] + ".jpg").replace(os.sep, "/")

    cover_art = art(BANNER["cover"])
    picks = sum(1 for c in legal if c["note"].get("h"))

    html = []
    html.append(f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Herald — Bloomburrow Collection Guide</title>
<style>
@page {{ size: A4; margin: 10mm 10mm 11mm 10mm; }}
@page:first {{ margin: 0; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  font-size: 8.2pt; line-height: 1.32; color: #1d2228; -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
h1, h2, h3, h4 {{ margin: 0; font-weight: 700; letter-spacing: -0.01em; }}
p {{ margin: 0 0 2mm; }}
.page {{ page-break-after: always; }}
.page:last-child {{ page-break-after: auto; }}
.small {{ font-size: 7pt; color: #5a6572; }}
.mono {{ font-family: Consolas, monospace; }}
.rule {{ height: 1.1mm; background: #1d2228; margin: 2mm 0 3mm; }}

/* cover */
.cover {{ background: #12161c; color: #f3eee4; padding: 0; position: relative; height: 297mm; overflow: hidden; }}
.cover .art {{ position: absolute; inset: 0; }}
.cover .art img {{ width: 100%; height: 100%; object-fit: cover; object-position: 50% 18%; opacity: 0.72; }}
.cover .shade {{ position: absolute; inset: 0; background: linear-gradient(180deg, rgba(12,15,20,0.78) 0%, rgba(12,15,20,0.45) 28%, rgba(12,15,20,0.25) 45%, rgba(12,15,20,0.93) 82%); }}
.cover .inner {{ position: relative; padding: 18mm 18mm 16mm; height: 100%; display: flex; flex-direction: column; }}
.eyebrow {{ font-size: 7.5pt; letter-spacing: 0.32em; text-transform: uppercase; color: #cbb98d; }}
.cover h1 {{ font-family: Georgia, "Times New Roman", serif; font-size: 54pt; line-height: 0.94; margin: 4mm 0 2mm; }}
.cover h2 {{ font-family: Georgia, serif; font-weight: 400; font-size: 15pt; color: #e6ddc9; max-width: 130mm; }}
.cover .facts {{ margin-top: auto; display: flex; gap: 8mm; border-top: 0.4mm solid rgba(255,255,255,0.35); padding-top: 4mm; }}
.cover .facts div {{ font-size: 7.5pt; color: #d8d2c4; }}
.cover .facts b {{ display: block; font-size: 12pt; color: #fff; }}

/* headings */
.chap {{ display: flex; align-items: baseline; gap: 4mm; border-bottom: 0.5mm solid #cfd6dd; padding-bottom: 1.5mm; margin-bottom: 3mm; }}
.chap .num {{ font-size: 20pt; font-weight: 800; }}
.chap h2 {{ font-size: 17pt; }}
.chap .sub {{ font-size: 8pt; color: #5a6572; margin-left: auto; }}
h3 {{ font-size: 10pt; margin: 4mm 0 1.5mm; }}
h4 {{ font-size: 8.5pt; margin: 3mm 0 1mm; text-transform: uppercase; letter-spacing: 0.08em; color: #46505c; }}

/* boxes */
.box {{ border: 0.3mm solid #cfd6dd; border-radius: 1.6mm; padding: 2.5mm 3mm; background: #f7f8f9; }}
.box.tight p:last-child {{ margin-bottom: 0; }}
.cols2 {{ column-count: 2; column-gap: 6mm; }}
.intro p {{ break-inside: avoid; page-break-inside: avoid; }}
.cols3 {{ column-count: 3; column-gap: 5mm; }}
.lead {{ font-size: 9pt; line-height: 1.4; }}
.kicker {{ font-size: 7pt; text-transform: uppercase; letter-spacing: 0.12em; color: #7a8593; }}

/* tables */
table {{ width: 100%; border-collapse: collapse; font-size: 7.4pt; margin-bottom: 3mm; }}
th {{ text-align: left; font-size: 6.6pt; text-transform: uppercase; letter-spacing: 0.06em;
  color: #4b5561; border-bottom: 0.4mm solid #1d2228; padding: 1mm 1.5mm; }}
td {{ padding: 1mm 1.5mm; border-bottom: 0.2mm solid #e3e7ea; vertical-align: top; }}
tr:nth-child(even) td {{ background: #f6f7f8; }}
td.n, th.n {{ text-align: right; }}

/* cards */
.cards {{ display: grid; grid-template-columns: 1fr 1fr; gap: 1mm 4.5mm; }}
.entry {{ display: flex; gap: 2.2mm; break-inside: avoid; page-break-inside: avoid;
  border: 0.25mm solid #dde2e6; border-radius: 1.4mm; padding: 0.8mm; }}
.thumb {{ flex: 0 0 15mm; }}
.thumb img {{ width: 15mm; display: block; border-radius: 1mm; }}
.entry .body {{ flex: 1; min-width: 0; }}
.name {{ font-weight: 700; font-size: 8.3pt; }}
.cost {{ float: right; font-size: 7pt; color: #4b5561; }}
.type {{ font-size: 6.4pt; color: #5a6572; }}
.rar {{ font-weight: 700; color: #8b95a1; }}
.rate {{ display: flex; align-items: center; gap: 1.2mm; margin: 0.8mm 0; }}
.rate i {{ width: 2.2mm; height: 2.2mm; border-radius: 0.5mm; display: inline-block; background: #dfe4e8; }}
.rate i.on {{ background: #b08d4f; }}
.msym {{ display: inline-flex; align-items: center; justify-content: center; min-width: 3.2mm; height: 3.2mm;
  border-radius: 50%; background: #c9ced4; color: #1d2228; font-size: 5.3pt; font-weight: 700; margin-left: 0.5mm;
  vertical-align: 0.2mm; font-family: "Segoe UI", Arial, sans-serif; }}
.msym.hy {{ min-width: 5.4mm; border-radius: 1.6mm; font-size: 4.4pt; }}
.cost {{ float: right; }}
.gal {{ display: flex; gap: 2mm; }}
.gal div {{ flex: 1; }}
.tag {{ font-size: 6.2pt; text-transform: uppercase; letter-spacing: 0.05em; color: #3d4753; background: #eceff2;
  padding: 0.2mm 1mm; border-radius: 0.6mm; }}
.pick {{ font-size: 6.2pt; text-transform: uppercase; letter-spacing: 0.05em; color: #fff; background: #1d2228;
  padding: 0.2mm 1mm; border-radius: 0.6mm; }}
.note {{ font-size: 7pt; line-height: 1.28; }}

/* chapter header */
.chead {{ color: #fff; padding: 3.6mm 4.5mm 3.4mm; border-radius: 1.8mm; margin-bottom: 3.5mm; position: relative;
  overflow: hidden; border-left: 1.4mm solid rgba(255,255,255,0.35); }}
.chead .big {{ position: absolute; right: 6mm; bottom: -3mm; font-family: Georgia, serif; font-weight: 700;
  font-size: 44pt; line-height: 1; color: rgba(255,255,255,0.16); }}
.chead > * {{ position: relative; z-index: 2; }}
.chead h2 {{ font-size: 19pt; }}
.chead .line {{ font-size: 9pt; opacity: 0.92; }}
.chead .stats {{ font-size: 7pt; opacity: 0.8; margin-top: 1mm; }}

/* checklist */
.check {{ font-size: 6.4pt; line-height: 1.35; margin-bottom: 0; table-layout: fixed; }}
.check td {{ padding: 0.05mm 0.6mm; border-bottom: 0.15mm solid #e8ebee; background: none !important; }}
.check td:first-child {{ width: 7mm; white-space: nowrap; }}
.checkwrap {{ display: grid; grid-template-columns: repeat(5, 1fr); gap: 3mm; }}
.checkwrap > div {{ min-width: 0; }}
.check .bx {{ display: inline-block; width: 1.6mm; height: 1.6mm; border: 0.25mm solid #8b95a1; }}
.check td.n {{ width: 5mm; }}
</style></head><body>''')

    # ---- cover
    html.append(f'''<section class="page cover">
  <div class="art"><img src="{cover_art}" alt=""></div>
  <div class="shade"></div>
  <div class="inner">
    <div class="eyebrow">Herald · Collection Guide · Nº 3</div>
    <h1>Bloomburrow</h1>
    <h2>How to build five 20-card packs that work together</h2>
    <div style="margin-top:6mm;font-size:8.5pt;color:#cfc7b6;max-width:120mm">
      {len(legal)} pack-legal cards, every one analysed. What each colour does, what it lacks,
      which cards carry a pack and which ones waste a slot.
    </div>
    <div class="facts">
      <div><b>{len(legal)}</b>cards analysed</div>
      <div><b>5</b>colour chapters</div>
      <div><b>10</b>pairs reviewed</div>
      <div><b>BLB</b>Bloomburrow, 2 August 2024</div>
      <div><b>Dec 2026</b>edition</div>
    </div>
  </div>
</section>''')

    # ---- how to use
    html.append(page(f'''
<div class="chap"><span class="num">01</span><h2>How to use this guide</h2><span class="sub">Read this page first</span></div>
<div class="box tight" style="margin-bottom:4mm">
<h4 style="margin-top:0">Herald in one minute</h4>
<p>One collection is one premier set. You build five packs of 20 cards, one per colour: single-colour, no duplicates
except basic lands (any basic land counts, any printing), no colourless cards, no nonbasic lands. Secret Lairs (SLD)
is the only banned set. The recommended shape is <b>8 creatures + 4 spells + 8 basic lands</b>; any legal 20 is a pack.</p>
<p>For a game take two packs of different colours (40 cards) and pick one creature as your <b>herald</b> (not a
planeswalker); each cast from the command zone after the first costs {mana('{2}')} more. One basic land of each colour
starts face up there; shuffle the other 37, draw 5, start at 20 life. Roll a die; the starting player does not draw on
their first turn. <b>Mulligan of 5 from the first:</b> bottom 1 card at the first mulligan, 2 at the second, 3 at the third...</p>
</div>

<h3>What this guide gives you</h3>
<p>Every legal card in Bloomburrow is here with a picture, a score out of five and one sentence on what it does for a
pack. Each colour chapter opens with what the colour does, what it lacks, the cards that fill each slot and the
pairs that suit it. The scores are the opinion of this guide, not a rule. The rule is the format document.</p>

<table>
<thead><tr><th>Score</th><th>Means</th><th>What to do with it</th></tr></thead>
<tbody>
<tr><td><b>5</b></td><td>Best in its colour. Decides games.</td><td>Always in the pack. Build the pack around it.</td></tr>
<tr><td><b>4</b></td><td>Strong. Good in any pack of that colour.</td><td>First slots you fill.</td></tr>
<tr><td><b>3</b></td><td>Playable.</td><td>Fits when the pack needs the effect or the cost.</td></tr>
<tr><td><b>2</b></td><td>Weak or narrow.</td><td>Only to reach 20 cards, or with a clear reason.</td></tr>
<tr><td><b>1</b></td><td>Costs a slot.</td><td>Leave it out. The note says why.</td></tr>
</tbody></table>

<div class="cols2">
<div>
<h4>Three rules for every pack</h4>
<p><b>Curve.</b> Two creatures at 1-2 mana, three at 3-4, two at 5 or more, one of any cost. A pack that cannot act
on turn two loses to one that can.</p>
<p><b>Answers.</b> Three or more cards that deal with a permanent you cannot attack through. Removal, counters,
bounce and fight effects all count.</p>
<p><b>One plan.</b> Four cards that do the same thing are a plan. Two are a coincidence. The chapter for each
colour names the plans that work in Bloomburrow.</p>
</div>
<div>
<h4>What this guide does not do</h4>
<p>It does not give you a finished 20-card pack. Two collections with the same cards can want different packs,
because the other four colours decide what a pack must cover.</p>
<p>It does not measure your local metagame. Bloomburrow is a 2024 set, and its best cards are known.</p>
<p>It does not replace testing. Save your five packs in the Herald editor and run the pack tester: it plays the ten
colour pairs and reports the win rate of each. That number is about the engine, not about a real opponent.</p>
</div>
</div>

<h3>How to read a card</h3>
<p class="small">Each entry shows the picture, the name and cost, the type and size, a score out of five, one role
tag and one sentence. <b>Herald pick</b> marks the creatures that make good heralds: they are cheap enough to cast
twice, or they do something when they die. Every score is for a 20-card pack, not for a 40-card deck.</p>

<h3>The five families of Bloomburrow</h3>
<table>
<thead><tr><th>Colour</th><th>Identity</th><th>Heralds</th><th>Cost of the plan</th></tr></thead>
<tbody>
<tr><td><b>White</b></td><td>Rabbits and Mice: wide board, lifelink, anthems</td><td>Flowerfoot Swordmaster, Brightblade Stoat</td><td>Small bodies: needs numbers to win a fight</td></tr>
<tr><td><b>Blue</b></td><td>Otters and Rats: tempo, fliers, cards</td><td>Mockingbird, Kitsa</td><td>No removal that kills a creature</td></tr>
<tr><td><b>Black</b></td><td>Bats and Squirrels: removal, drain, graveyard</td><td>Ravine Raider, Starscape Cleric</td><td>Small bodies for the cost</td></tr>
<tr><td><b>Red</b></td><td>Mice and Otters: speed, cheap removal, spells</td><td>Heartfire Hero, Emberheart Challenger</td><td>No long game, no draw</td></tr>
<tr><td><b>Green</b></td><td>Frogs and Squirrels: size, counters, tokens</td><td>Pawpatch Recruit, Mistbreath Elder</td><td>Almost no removal</td></tr>
</tbody></table>
<p class="small">Every colour has one plan it does better than the other four. A collection with five different plans
is harder to beat than five copies of the best cards.</p>

<div class="box" style="margin-top:4mm">
<h4 style="margin-top:0">Five heralds worth building around</h4>
<p><b>Maha, Its Feathers Night</b> (black, five) is a 6/5 flier that makes every enemy creature a 1/1 in combat.
<b>Kitsa, Otterball Elite</b> (blue, two) loots every turn and copies a spell. <b>Shrike Force</b> (white, three)
is a 1/3 with double strike and flying. <b>Heartfire Hero</b> (red, one) costs three to recast and deals its power
when it dies. <b>Mistbreath Elder</b> (green, one) grows every turn and returns itself to hand.</p>
<p class="small">A herald arrives from the command zone and returns there when it dies, so cheap and resilient
beats big and fragile. Every one of these five is worth a slot in any of its colour's pairs.</p>
</div>
'''))

    # ---- set at a glance
    html.append(page(f'''
<div class="chap"><span class="num">02</span><h2>Bloomburrow at a glance</h2><span class="sub">{total} cards in the cache · released 2 August 2024</span></div>
<div class="cols2 intro" style="margin-bottom:3mm">
<div>
<h4 style="margin-top:0">The set in four sentences</h4>
<p>Bloomburrow is the animal set of 2024: small creatures, eight families of animals and four mechanics that work
together. Almost every card costs three or less, and the best rares reward a board rather than a single big body.</p>
<p>Its removal is best in black, cheap in red, conditional in white and green, and absent in blue.
Its card advantage comes from blue and black, from tokens in white and green, and from Classes in every colour.</p>
</div>
<div>
<h4 style="margin-top:0">What is legal in a pack</h4>
<p>{len(legal)} cards fit a Herald pack: single colour, not a land. The other {len(illegal)} are out:
{len(lands)} lands, {len(multi)} multicolour and {len(colorless)} colourless. Basic lands are the only colourless
cards, and they are counted in the 8 lands of each pack. Any basic land counts, from any printing: also
Snow-Covered basics and Wastes.</p>
<p>There is no rarity limit. A pack may hold every mythic of its colour, but a 20-card pack with four mythics has no
room for a curve.</p>
</div>
</div>

<h4>Cards per colour and cost</h4>
{table(["Colour", "Legal", "1", "2", "3", "4", "5", "6+"], curve, "n")}
<p class="small">Read it as availability: every colour has more two- and three-drops than anything else, and
green and white are the deepest at five or more. A pack that needs a one-drop should look at red or green.</p>

<h4>Rarity per colour</h4>
{table(["Colour", "Common", "Uncommon", "Rare", "Mythic"], rarity, "n")}

<h3>The six mechanics that matter</h3>
{table(["Mechanic", "What it does, and what it asks of a pack"], [[f"<b>{n}</b>", t] for n, t in MECHANICS])}

<h3>What the set rewards, and where it is thin</h3>
<div class="cols2">
<p><b>Rewards:</b> a wide board with an anthem, tokens with Caretaker's Talent, valiant Mice with cheap tricks,
forage with a full graveyard, and a Class that survives every sweeper. Every colour has at least one card that
turns a normal pack into a good one.</p>
<p><b>Thin:</b> blue has no card that kills a creature and no creature at two mana with real defence. Green has no
answer to a flier except reach. Red has no card draw and no way to win a long game. White has no haste, so it
cannot punish a slow start.</p>
</div>

<h4>Three ways to start a Bloomburrow collection</h4>
<p><b>If you like creatures:</b> green and red. Pawpatch Recruit, Honored Dreyleader and Quaketusk Boar give four
packs that attack well; the fifth (blue) supplies the cards and the counterspells.</p>
<p><b>If you like answers:</b> black and white. Fell, Feed the Cycle and Banishing Light cover every threat, and
the three remaining packs only need to finish the game.</p>
<p><b>If you like a project:</b> Food and forage. Scavenger's Talent, Heaped Harvest, Bushy Bodyguard and Rottenmouth
Viper turn fifteen small green and black cards into one engine.</p>
'''))

    # ---- colour chapters
    for idx, c in enumerate(COLORS, start=3):
        ch = CHAPTER[c]
        cards = by_color[c]
        herald_picks = [x["name"] for x in cards if x["note"].get("h")]
        stat = f'{len(cards)} legal cards · {sum(1 for x in cards if "Creature" in x["type_line"])} creatures · ' \
               f'{sum(1 for x in cards if "Creature" not in x["type_line"])} spells · {len(herald_picks)} herald picks'
        chunks = split_cards(len(cards))
        offset = 0
        for page_no, size in enumerate(chunks):
            part = cards[offset:offset + size]
            offset += size
            head = f'''
<div class="chead" style="background:#{HEX[c].lstrip('#')}">
  <div class="eyebrow" style="color:rgba(255,255,255,0.75)">Colour {idx-2} of 5</div>
  <h2>{COLOR_NAME[c]}</h2>
  <div class="line">{ch["line"]}</div>
  <div class="stats">{stat}</div>
  <div class="big">{c}</div>
</div>
<div class="cols2 intro">
<div>
<h4 style="margin-top:0">What the colour does</h4>
<p>{ch["does"]}</p>
<h4>The pack, slot by slot</h4>
<p><b>Creatures (8):</b> {ch["creatures"]}.</p>
<p><b>Answers (3+):</b> {ch["answers"]}.</p>
<p><b>Value and tricks:</b> {ch["value"]}.</p>
</div>
<div>
<h4 style="margin-top:0">Heralds from this colour</h4>
<p>{", ".join(herald_picks)}. A herald that costs three or less can be cast twice in one game; the recast tax
turns a six-drop herald into a dead card.</p>
<h4>Pairs</h4>
{"".join(f'<p><b>{p} · {PAIR[p][0]}.</b> {txt}</p>' for p, txt in ch["pairs"])}
<h4>Watch out</h4>
<p>{ch["traps"]}</p>
</div>
</div>
<h4>Every legal {COLOR_NAME[c].lower()} card, by cost</h4>
<div class="cards">{"".join(card_entry(x, img_dir) for x in part)}</div>
''' if page_no == 0 else f'''
<h4 style="margin-top:0">{COLOR_NAME[c]} cards, continued</h4>
<div class="cards">{"".join(card_entry(x, img_dir) for x in part)}</div>
'''
            html.append(page(head))

    # ---- pairs
    pair_rows = []
    for a in range(len(COLORS)):
        for b in range(a + 1, len(COLORS)):
            key = COLORS[a] + COLORS[b]
            pair_rows.append([f"<b>{key}</b>", PAIR[key][0], PAIR[key][1]])
    html.append(page(f'''
<div class="chap"><span class="num">08</span><h2>The ten pairs</h2><span class="sub">What each partner adds</span></div>
<p class="lead">A pack is not judged alone. It is played with four possible partners, and the best pack in the set is
the one that covers what its partners lack. This table is the short version; the colour chapters carry the details.</p>
{table(["Pair", "Identity", "How to build it"], pair_rows)}

<h4>What each colour gives, and what it needs back</h4>
<table>
<thead><tr><th>Colour</th><th>Gives its partner</th><th>Needs from its partner</th></tr></thead>
<tbody>
<tr><td><b>White</b></td><td>Answers to any permanent, anthems, life and the air</td><td>Card draw and a fast start</td></tr>
<tr><td><b>Blue</b></td><td>Cards, fliers, tempo and the only hard counters</td><td>Cheap answers, because blue cannot kill a creature</td></tr>
<tr><td><b>Black</b></td><td>The best removal, drain, reanimation</td><td>A clock: black trades but does not close fast</td></tr>
<tr><td><b>Red</b></td><td>The cheapest removal and the fastest start</td><td>Cards and a plan for turn six and later</td></tr>
<tr><td><b>Green</b></td><td>The best bodies per mana, ramp, trample</td><td>Answers to fliers and to artifacts</td></tr>
</tbody></table>

<h3>Build one collection, step by step</h3>
{"".join(f'<p><b>{t}.</b> {d}</p>' for t, d in STEPS)}

<h3>Six mistakes that cost games</h3>
<div class="cols2">
<p><b>1. Eight creatures, none of them small.</b> A pack of five-drops does nothing until turn five. Two creatures
at 1-2 mana are not optional.</p>
<p><b>2. Counting an Aura as removal.</b> Feather of Flight and War Squeak are good, but they do not answer
the creature that is already beating you.</p>
<p><b>3. Paying for a theme with two cards.</b> Two Otters, two valiant payoffs or two Food cards are text, not a
plan. Four is the number.</p>
<p><b>4. Ignoring the partner's removal.</b> Blue and green have almost none. If both your packs lack answers, the
40 cannot beat a 6/6.</p>
<p><b>5. Playing a six-drop herald.</b> The recast tax turns it into a dead card. The best heralds cost one to three.</p>
<p><b>6. Filling the last slots with 1s.</b> A 1-score card is worse than a second copy of a basic-land plan: take a
3 you already passed instead, or accept 7 lands and a stronger spell.</p>
</div>

<div class="box" style="margin-top:3mm">
<h4 style="margin-top:0">A last word on scores</h4>
<p>A 2 in one colour can be a 4 in another pack. Sugar Coat is a 4 in any blue pack; Stocking the Pantry is a
3 with six counters and a 1 without them. The note under the score says which pack it is talking about.
Read the score as a starting point and the note as the reason.</p>
</div>
'''))

    # ---- checklist
    rows = []
    for c in COLORS:
        for card in by_color[c]:
            rows.append(f'''<tr><td><span class="bx"></span> <b>{c}</b></td><td>{esc(card["name"])}</td>
<td class="n">{card["note"]["s"]}</td></tr>''')
    ncol = 5 if len(rows) > 300 else 3
    step = (len(rows) + ncol - 1) // ncol
    chunks = [rows[i:i + step] for i in range(0, len(rows), step)]
    check_cols = "".join(
        '<div><table class="check"><tbody>' + "".join(ch) + "</tbody></table></div>" for ch in chunks)
    grid_style = f"grid-template-columns: repeat({ncol}, 1fr)"
    html.append(page(f'''
<div class="chap"><span class="num">09</span><h2>Checklist</h2><span class="sub">{len(legal)} cards · tick what you own</span></div>
<p class="small" style="margin-bottom:3mm">Every legal card of Bloomburrow, in colour and cost order, with the
colour, its score and a box to tick. Use it to check a collection before you build, or to see at a glance what a
colour is missing. The letter is the colour of the pack the card belongs to.</p>
<div class="checkwrap" style="{grid_style}">{check_cols}</div>
'''))

    html.append(page('''
<div class="chap"><span class="num">10</span><h2>Quick reference</h2><span class="sub">Pro, first format and what changed</span></div>

<div class="box tight" style="margin-bottom:4mm">
<h4 style="margin-top:0">Herald Pro in one minute (best of three)</h4>
<p>First to two wins. Game 1 has no veto. In games 2 and 3 each player secretly vetoes one of the five colours;
<b>the veto affects only the opponent</b>, and a player cannot veto the same colour twice in the same Bo3. A colour pair
already played in that Bo3 cannot be repeated. Between games you may change packs and herald, but not your 100 cards.
The loser of the previous game chooses who starts the next one. Vetoes and played pairs reset at the start of every new
Bo3: they belong to one Bo3, not to the tournament.</p>
</div>

<div class="box tight" style="margin-bottom:4mm">
<h4 style="margin-top:0">Why Herald is a good first format</h4>
<p>Herald is a closed ecosystem: one set, five packs and only three decisions (the set, the 20 slots of each colour, and
two packs plus a herald for each game). The restriction is the lesson: each pack is a theme, the colour pair combines
two plans and the herald is a real card of those 40. In a casual group everyone can build a deck, nobody wins by copying
a list and the skill gap is smaller: depth comes from the collection and from adaptation, not from the number of cards.</p>
</div>

<h3>Bloomburrow (BLB) in numbers</h3>
<table>
<thead><tr><th>Item</th><th>Value</th></tr></thead>
<tbody>
<tr><td>Collection</td><td>100 cards: five packs of 20, one per colour, all from Bloomburrow</td></tr>
<tr><td>Recommended pack</td><td>8 creatures + 4 spells + 8 basic lands</td></tr>
<tr><td>Deck for a game</td><td>Two packs, 40 cards: 1 creature herald and 2 command lands set aside</td></tr>
<tr><td>Colour pairs</td><td>10 (WU, WB, WR, WG, UB, UR, UG, BR, BG, RG)</td></tr>
<tr><td>Starting life</td><td>20; the starting player does not draw on their first turn</td></tr>
<tr><td>Estimated cost in 2026</td><td>~26 € for about 60 playable single-colour cards of this set (Cardmarket)</td></tr>
<tr><td>Basic lands</td><td>Any card that is a basic land counts, from any printing (also Snow-Covered basics and Wastes)</td></tr>
<tr><td>Banned</td><td>Secret Lairs (SLD) as a collection, set only</td></tr>
<tr><td>Full rules</td><td>Rules manual in the web (ES/EN/FR) and the one-page sheet guides/Herald-Manual-Reglas-ES.pdf</td></tr>
</tbody>
</table>

<h3>What changed on 23 December 2026</h3>
<ul>
<li><b>Mulligan of 5 from the first:</b> bottom 1 card at the first mulligan, 2 at the second, 3 at the third...</li>
<li><b>Basic lands:</b> any card that is a basic land counts (also Snow-Covered basics and Wastes); the old limit of
"no additional effects" is gone.</li>
<li><b>Secret Lairs:</b> the ban is on the set as a collection; there are no banned card names.</li>
<li><b>Vetoes:</b> the veto affects only the opponent, and nobody can veto the same colour twice in the same Bo3.</li>
<li><b>Herald:</b> must be a creature; the campaign final boss is the only scripted exception.</li>
<li><b>Multiplayer (experiment):</b> if all players are at 0 or less life at the same time, it is a group draw.</li>
</ul>
'''))

    html.append("</body></html>")
    open(out_html, "w", encoding="utf-8").write("\n".join(html))
    return out_html


def main():
    raw, legal, illegal = load_cards()
    missing = [c["name"] for c in legal if not c.get("note")]
    if missing:
        sys.exit("cards without a note: " + ", ".join(missing))
    extra = set()
    for c in COLORS:
        extra.update(json.load(open(os.path.join(NOTES, c + ".json"), encoding="utf-8")))
    extra -= {c["name"] for c in legal}
    if extra:
        print("notes with no card:", ", ".join(sorted(extra)))
    print("herald picks:", sum(1 for c in legal if c["note"].get("h")))
    for c in COLORS:
        print(" ", c, len([x for x in legal if x["colors"][0] == c]), "cards ->", split_cards(len([x for x in legal if x["colors"][0] == c])))
    img_dir = download_images(legal, list(BANNER.values()))
    os.makedirs(OUT_DIR, exist_ok=True)
    out_html = os.path.join(tempfile.gettempdir(), "herald_guide_blb.html")
    build_html(raw, legal, illegal, img_dir, out_html)
    url = "file:///" + out_html.replace(os.sep, "/")
    if not os.path.exists(CHROME):
        sys.exit("Chrome not found at " + CHROME)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    "--virtual-time-budget=30000", "--print-to-pdf=" + OUT_PDF, url], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("PDF:", OUT_PDF, os.path.getsize(OUT_PDF) // 1024, "KB")


if __name__ == "__main__":
    main()
