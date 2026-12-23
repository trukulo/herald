#!/usr/bin/env python3
"""Build the Herald collection guide for Ravnica Allegiance (RNA) as a PDF."""

import concurrent.futures
import io
import json
import os
import subprocess
import sys
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, "effectcraft", "cache", "rna.json")
NOTES = os.path.join(ROOT, "tools", "guide_rna", "notes")
OUT_DIR = os.path.join(ROOT, "guides")
OUT_PDF = os.path.join(OUT_DIR, "Herald-Ravnica-Allegiance-Guide-EN.pdf")
IMG_DIR = os.path.join(tempfile.gettempdir(), "herald_guide_rna")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
HEX = {"W": "#a8863f", "U": "#2f6f95", "B": "#5a4a63", "R": "#b04b38", "G": "#4a7a4a"}
BANNER = {"cover": "Spawn of Mayhem"}
PAIR = {
    "WU": ("Tempo and fliers", "White holds the ground while blue draws and bounces. The Azorius plan: addendum rewards casting on your turn."),
    "WB": ("Grind", "Black answers, white goes wide. The Orzhov plan: afterlife leaves tokens behind."),
    "WR": ("Fastest clock", "White tokens plus red burn. A quick pair."),
    "WG": ("Widest board", "White tokens plus green size. A wide-board pair."),
    "UB": ("Control", "Blue counters and bounces, black kills. A control pair."),
    "UR": ("Spells and burn", "Blue draws, red burns. A spell-heavy pair."),
    "UG": ("Ramp and size", "Green ramps, blue draws. The Simic plan: adapt grows bodies."),
    "BR": ("Removal and reach", "Black kills, red burns. The Rakdos plan: spectacle discounts spells."),
    "BG": ("Graveyard", "Black and green share removal and size. A midrange pair."),
    "RG": ("Midrange", "Green size plus red removal. The Gruul plan: riot chooses haste or a counter."),
}

CHAPTER = {
    "W": {
        "line": "Tokens, afterlife and addendum.",
        "does": "White in Ravnica Allegiance builds a wide board and leaves tokens behind with afterlife. It has good removal and the best value engine in Smothering Tithe, but almost no card draw.",
        "creatures": "Resolute Watchdog, Concordia Pegasus, Hero of Precinct One, Impassioned Orator, Ministrant of Obligation, Civic Stalwart, Spirit of the Spires, Syndicate Messenger",
        "answers": "Sky Tether, Summary Judgment, Unbreakable Formation, Bring to Trial, Expose to Daylight",
        "value": "Afterlife leaves Spirits behind. Smothering Tithe is the best ramp engine. Hero of Precinct One makes tokens from multicolour spells.",
        "pairs": [("WB", "Afterlife: white's tokens survive removal."), ("WU", "Addendum: casting on your turn draws cards."), ("WR", "Fastest: tokens plus burn."), ("WG", "Wide board: tokens plus size.")],
        "traps": "Prowling Caracal is a 3/1 with no upside. Caregiver costs a card for one life. Gate Hound needs Gates.",
    },
    "U": {
        "line": "Tempo, adapt and cards.",
        "does": "Blue has no cheap removal. It has tempo: bounce, counters and draw, plus adapt to grow bodies. The plan is to survive four turns, then take over with a flier or a stolen creature.",
        "creatures": "Pteramander, Benthic Biomancer, Faerie Duelist, Sage's Row Savant, Coral Commando, Gateway Sneak, Skatewing Spy, Skitter Eel",
        "answers": "Quench, Essence Capture, Arrester's Admonition, Code of Constraint, Slimebind",
        "value": "Adapt grows small bodies into big ones. Precognitive Perception and Shimmer of Possibility filter draws. Verity Circle draws when opponents tap.",
        "pairs": [("UB", "Control: blue counters, black kills."), ("UR", "Spells: blue draws, red burns."), ("UG", "Adapt: blue and green grow bodies."), ("WU", "Tempo: white holds, blue draws.")],
        "traps": "Humongulus is a 2/5 with no upside. Persistent Petitioners is a mill body only. Wall of Lost Thoughts is a wall.",
    },
    "B": {
        "line": "Removal, spectacle and the graveyard.",
        "does": "Black has the best removal and spectacle discounts. It pays life for cards and turns the graveyard into a resource. Its bodies are weak for the cost, so it wins by trading one for one.",
        "creatures": "Gutterbones, Orzhov Enforcer, Bloodmist Infiltrator, Vindictive Vampire, Undercity Scavenger, Blade Juggler, Orzhov Racketeers, Debtors' Transport",
        "answers": "Grotesque Demise, Undercity's Embrace, Consign to the Pit, Clear the Stage, Cry of the Carnarium",
        "value": "Spectacle discounts spells when you dealt damage. Afterlife leaves tokens. Priest of Forgotten Gods is an engine.",
        "pairs": [("BR", "Spectacle: black and red discount spells."), ("BG", "Midrange: black and green share size."), ("UB", "Control: blue counters, black kills."), ("WB", "Afterlife: black and white leave tokens.")],
        "traps": "Catacomb Crocodile is a 3/4 with no upside. Thirsting Shade is a mana sink. Plague Wight is a 2/1.",
    },
    "R": {
        "line": "Speed, riot and spectacle.",
        "does": "Red is the fastest colour. It has riot to choose haste or a counter, and spectacle to discount spells. It has no card draw except Light Up the Stage, so every card must deal damage.",
        "creatures": "Tin Street Dodger, Feral Maaka, Burning-Tree Vandal, Ghor-Clan Wrecker, Spikewheel Acrobat, Rubblebelt Recluse, Dagger Caster, Skarrgan Hellkite",
        "answers": "Scorchmark, Ragefire, Skewer the Critics, Electrodominance, Flames of the Raze-Boar",
        "value": "Riot chooses haste or +1/+1. Spectacle discounts burn. Light Up the Stage is the best red draw.",
        "pairs": [("BR", "Spectacle: black and red discount spells."), ("RG", "Riot: red and green choose haste or size."), ("UR", "Spells: blue draws, red burns."), ("WR", "Fastest: tokens plus burn.")],
        "traps": "Rubblebelt Recluse can't block. Feral Maaka is a 2/2. Torpid Moloch needs a land.",
    },
    "G": {
        "line": "Size, adapt and ramp.",
        "does": "Green has the best creatures for their cost and the only real ramp. It adapts to grow bodies and untaps lands. It has no removal beyond fight effects.",
        "creatures": "Saruli Caretaker, Territorial Boar, Silhana Wayfinder, Sauroform Hybrid, Gatebreaker Ram, Enraged Ceratok, Gruul Beastmaster, Trollbred Guardian",
        "answers": "Titanic Brawl, Tower Defense, Root Snare, Sagittars' Volley, Gift of Strength",
        "value": "Adapt grows bodies. Wilderness Reclamation untaps lands. Guardian Project draws when creatures enter. Biogenic Ooze builds a board.",
        "pairs": [("UG", "Adapt: blue and green grow bodies."), ("RG", "Riot: red and green choose haste or size."), ("WG", "Wide board: tokens plus size."), ("BG", "Midrange: black and green share size.")],
        "traps": "Wrecking Beast is a 6/6 with no upside. Mammoth Spider is slow. Ivy Dancer is narrow.",
    },
}

MECHANICS = [
    ("Adapt", "Pay a cost to put +1/+1 counters on a creature that has no counters. Simic uses it to grow small bodies into big ones. Pteramander, Benthic Biomancer and Growth-Chamber Guardian adapt cheaply."),
    ("Addendum", "A bonus if you cast the spell during your main phase. Azorius uses it to reward casting on your turn. Arrester's Admonition bounces or draws; Unbreakable Formation gives indestructible."),
    ("Riot", "When a creature with riot enters, choose haste or a +1/+1 counter. Gruul uses it to choose speed or size. Skarrgan Hellkite and Gruul Beastmaster riot."),
    ("Spectacle", "A discount if an opponent lost life this turn. Rakdos uses it to make spells cheaper. Skewer the Critics and Light Up the Stage have spectacle."),
    ("Afterlife", "When a creature with afterlife dies, make that many 1/1 Spirit tokens. Orzhov uses it to leave tokens behind. Ministrant of Obligation and Orzhov Enforcer have afterlife."),
    ("Guilds", "Ravnica Allegiance has five guilds: Azorius (white-blue, addendum), Orzhov (white-black, afterlife), Gruul (red-green, riot), Rakdos (black-red, spectacle) and Simic (blue-green, adapt)."),
]

STEPS = [
    ("1. Pick the identity of each pack first", "Before you choose cards, decide what each colour is: white tokens, blue tempo, black removal, red burn, green size. Five packs that do the same thing lose to the same thing."),
    ("2. Count the answers", "Each pack needs 3 or more cards that deal with a permanent you cannot attack through. Removal, bounce, fight and discard all count."),
    ("3. Fill the curve, not the best cards", "8 creatures and 4 spells. Aim for 2 creatures at 1-2 mana, 3 at 3-4, 2 at 5+, one wildcard. A pack of six five-drops loses to a pack that plays on turn two."),
    ("4. Keep the 40 in mind", "Every pack is played with four possible partners. Ask what the partner adds: if white already has the answers, the blue pack can be greedier."),
    ("5. Test it", "Save the collection in the Herald editor and run the pack tester. It reports the win rate of the ten pairs, the turn the herald lands and bad hands. Change one card, test again."),
    ("6. Change one card at a time", "You cannot tell what worked if you change three. The tester keeps the old numbers so you can compare before and after."),
]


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
        im.save(path, "JPEG", quality=82, optimize=True)
    except ImportError:
        open(path, "wb").write(data)


def download_images(cards, banners):
    os.makedirs(IMG_DIR, exist_ok=True)
    todo = []
    for card in cards:
        path = os.path.join(IMG_DIR, card["id"] + ".jpg")
        if not os.path.exists(path):
            todo.append((card["image_uris"]["normal"], path, 300))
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
            if i % 25 == 0:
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
             and len(c.get("colors") or []) > 1]
    colorless = [c for c in illegal if "Land" not in c["type_line"]
                 and len(c.get("colors") or []) == 0]
    print(f"set {total} · legal {len(legal)} · lands {len(lands)} · multicolour {len(multi)} · colourless {len(colorless)}")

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

    html = []
    html.append(f'''<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Herald — Ravnica Allegiance Collection Guide</title>
<style>
@page {{ size: A4; margin: 10mm 10mm 11mm 10mm; }}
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

.cover {{ background: #12161c; color: #f3eee4; padding: 0; position: relative; height: 275mm; overflow: hidden; }}
.cover .art {{ position: absolute; inset: 0; }}
.cover .art img {{ width: 100%; height: 100%; object-fit: cover; object-position: 50% 22%; opacity: 0.7; }}
.cover .shade {{ position: absolute; inset: 0; background: linear-gradient(180deg, rgba(12,15,20,0.55) 0%, rgba(12,15,20,0.2) 35%, rgba(12,15,20,0.92) 78%); }}
.cover .inner {{ position: relative; padding: 16mm 14mm; height: 100%; display: flex; flex-direction: column; }}
.eyebrow {{ font-size: 7.5pt; letter-spacing: 0.32em; text-transform: uppercase; color: #cbb98d; }}
.cover h1 {{ font-family: Georgia, "Times New Roman", serif; font-size: 62pt; line-height: 0.94; margin: 4mm 0 2mm; }}
.cover h2 {{ font-family: Georgia, serif; font-weight: 400; font-size: 15pt; color: #e6ddc9; max-width: 130mm; }}
.cover .facts {{ margin-top: auto; display: flex; gap: 8mm; border-top: 0.4mm solid rgba(255,255,255,0.35); padding-top: 4mm; }}
.cover .facts div {{ font-size: 7.5pt; color: #d8d2c4; }}
.cover .facts b {{ display: block; font-size: 12pt; color: #fff; }}

.chap {{ display: flex; align-items: baseline; gap: 4mm; border-bottom: 0.5mm solid #cfd6dd; padding-bottom: 1.5mm; margin-bottom: 3mm; }}
.chap .num {{ font-size: 20pt; font-weight: 800; }}
.chap h2 {{ font-size: 17pt; }}
.chap .sub {{ font-size: 8pt; color: #5a6572; margin-left: auto; }}
h3 {{ font-size: 10pt; margin: 4mm 0 1.5mm; }}
h4 {{ font-size: 8.5pt; margin: 3mm 0 1mm; text-transform: uppercase; letter-spacing: 0.08em; color: #46505c; }}

.box {{ border: 0.3mm solid #cfd6dd; border-radius: 1.6mm; padding: 2.5mm 3mm; background: #f7f8f9; }}
.box.tight p:last-child {{ margin-bottom: 0; }}
.cols2 {{ column-count: 2; column-gap: 6mm; }}
.intro p {{ break-inside: avoid; page-break-inside: avoid; }}
.cols3 {{ column-count: 3; column-gap: 5mm; }}
.lead {{ font-size: 9pt; line-height: 1.4; }}
.kicker {{ font-size: 7pt; text-transform: uppercase; letter-spacing: 0.12em; color: #7a8593; }}

table {{ width: 100%; border-collapse: collapse; font-size: 7.4pt; margin-bottom: 3mm; }}
th {{ text-align: left; font-size: 6.6pt; text-transform: uppercase; letter-spacing: 0.06em;
  color: #4b5561; border-bottom: 0.4mm solid #1d2228; padding: 1mm 1.5mm; }}
td {{ padding: 1mm 1.5mm; border-bottom: 0.2mm solid #e3e7ea; vertical-align: top; }}
tr:nth-child(even) td {{ background: #f6f7f8; }}
td.n, th.n {{ text-align: right; }}

.cards {{ display: grid; grid-template-columns: 1fr 1fr; gap: 2mm 4.5mm; }}
.entry {{ display: flex; gap: 2.4mm; break-inside: avoid; page-break-inside: avoid;
  border: 0.25mm solid #dde2e6; border-radius: 1.4mm; padding: 1.5mm; }}
.thumb {{ flex: 0 0 17.6mm; }}
.thumb img {{ width: 17.6mm; display: block; border-radius: 1mm; }}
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

.chead {{ color: #fff; padding: 3.6mm 4.5mm 3.4mm; border-radius: 1.8mm; margin-bottom: 3.5mm; position: relative;
  overflow: hidden; break-before: page; page-break-before: always; border-left: 1.4mm solid rgba(255,255,255,0.35); }}
.chead .big {{ position: absolute; right: 6mm; bottom: -3mm; font-family: Georgia, serif; font-weight: 700;
  font-size: 44pt; line-height: 1; color: rgba(255,255,255,0.16); }}
.chead > * {{ position: relative; z-index: 2; }}
.chead h2 {{ font-size: 18pt; }}

.chead h2 {{ font-size: 19pt; }}
.chead .line {{ font-size: 9pt; opacity: 0.92; }}
.chead .stats {{ font-size: 7pt; opacity: 0.8; margin-top: 1mm; }}

.check {{ font-size: 6.4pt; margin-bottom: 0; }}
.check td {{ padding: 0.35mm 1mm; border-bottom: 0.15mm solid #e8ebee; background: none !important; }}
.check td.n {{ width: 4mm; }}
.check .bx {{ display: inline-block; width: 2mm; height: 2mm; border: 0.25mm solid #8b95a1; }}
</style></head><body>''')

    html.append(f'''<section class="page cover">
  <div class="art"><img src="{cover_art}" alt=""></div>
  <div class="shade"></div>
  <div class="inner">
    <div class="eyebrow">Herald · Collection Guide · Nº 5</div>
    <h1>Ravnica Allegiance</h1>
    <h2>How to build five 20-card packs that work together</h2>
    <div style="margin-top:6mm;font-size:8.5pt;color:#cfc7b6;max-width:120mm">
      146 pack-legal cards, every one analysed. What each colour does, what it lacks,
      which cards carry a pack and which ones waste a slot.
    </div>
    <div class="facts">
      <div><b>146</b>cards analysed</div>
      <div><b>5</b>colour chapters</div>
      <div><b>10</b>pairs reviewed</div>
      <div><b>RNA</b>Ravnica Allegiance, 25 January 2019</div>
      <div><b>Dec 2026</b>edition</div>
    </div>
  </div>
</section>''')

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
<p>Every legal card in Ravnica Allegiance is here with a picture, a score out of five and one sentence on what it does for a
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
<p><b>Answers.</b> Three or more cards that deal with a permanent you cannot attack through. Removal, bounce,
fight and discard all count.</p>
<p><b>One plan.</b> Four cards that do the same thing are a plan. Two are a coincidence. The chapter for each
colour names the plans that work in Ravnica Allegiance.</p>
</div>
<div>
<h4>What this guide does not do</h4>
<p>It does not give you a finished 20-card pack. Two collections with the same cards can want different packs,
because the other four colours decide what a pack must cover.</p>
<p>It does not measure your local metagame. Ravnica Allegiance is a 2019 set, and its best cards are known.</p>
<p>It does not replace testing. Save your five packs in the Herald editor and run the pack tester: it plays the ten
colour pairs and reports the win rate of each. That number is about the engine, not about a real opponent.</p>
</div>
</div>

<h3>How to read a card</h3>
<p class="small">Each entry shows the picture, the name and cost, the type and size, a score out of five, one role
 tag and one sentence. <b>Herald pick</b> marks the creatures that make good heralds: they are cheap enough to cast
twice, or they do something when they die. Every score is for a 20-card pack, not for a 40-card deck.</p>

<h3>The five identities of Ravnica Allegiance</h3>
<table>
<thead><tr><th>Colour</th><th>Identity</th><th>Heralds</th><th>Cost of the plan</th></tr></thead>
<tbody>
<tr><td><b>White</b></td><td>Tokens, afterlife, addendum</td><td>Hero of Precinct One, Tithe Taker</td><td>Almost no card draw</td></tr>
<tr><td><b>Blue</b></td><td>Tempo, adapt, cards</td><td>Pteramander, Benthic Biomancer</td><td>No cheap removal</td></tr>
<tr><td><b>Black</b></td><td>Removal, spectacle, graveyard</td><td>Spawn of Mayhem, Priest of Forgotten Gods</td><td>Weak bodies for the cost</td></tr>
<tr><td><b>Red</b></td><td>Speed, riot, spectacle</td><td>Skarrgan Hellkite, Tin Street Dodger</td><td>No long game, no draw</td></tr>
<tr><td><b>Green</b></td><td>Size, adapt, ramp</td><td>Biogenic Ooze, Growth-Chamber Guardian</td><td>Answers only to fliers it can reach</td></tr>
</tbody></table>
<p class="small">Every colour has one plan it does better than the other four. A collection with five different plans
is harder to beat than five copies of the best cards.</p>

<div class="box" style="margin-top:4mm">
<h4 style="margin-top:0">Five heralds worth building around</h4>
<p><b>Spawn of Mayhem</b> (black, three) is a 4/4 flier with trample that closes games. <b>Skarrgan Hellkite</b> (red, four) is a 4/4 flier that riots.
<b>Biogenic Ooze</b> (green, four) builds a board each upkeep. <b>Pteramander</b> (blue, one) adapts into a 5/5 cheaply.
<b>Hero of Precinct One</b> (white, two) makes tokens from multicolour spells.</p>
<p class="small">A herald arrives from the command zone and returns there when it dies, so cheap and resilient
beats big and fragile. Every one of these five is worth a slot in any of its colour's pairs.</p>
</div>
'''))

    html.append(page(f'''
<div class="chap"><span class="num">02</span><h2>Ravnica Allegiance at a glance</h2><span class="sub">268 cards · released 25 January 2019</span></div>
<div class="cols2" style="margin-bottom:3mm">
<div>
<h4 style="margin-top:0">The set in four sentences</h4>
<p>Ravnica Allegiance is the second Ravnica set: five new guilds with five new mechanics. It is a multicolour set at heart,
but its single-colour cards are deep and each colour has a clear identity.</p>
<p>Its removal is cheap in black and red, conditional in white and green, and almost absent in blue.
Its card advantage comes from adapt, spectacle and afterlife.</p>
</div>
<div>
<h4 style="margin-top:0">What is legal in a pack</h4>
<p>{len(legal)} of the {total} cards fit a Herald pack: single colour, not a land. The other {len(illegal)} are out:
{len(lands)} lands, {len(multi)} multicolour and {len(colorless)} colourless. Basic lands are the only colourless
cards, and they are counted in the 8 lands of each pack. Any basic land counts, from any printing: also
Snow-Covered basics and Wastes.</p>
<p>There is no rarity limit. A pack may hold every mythic of its colour, but a 20-card pack with four mythics has no
room for a curve.</p>
</div>
</div>

<h4>Cards per colour and cost</h4>
{table(["Colour", "Legal", "1", "2", "3", "4", "5", "6+"], curve, "n")}
<p class="small">Read it as availability: red and blue have the most cheap spells, green the most fives. A pack that
needs a two-drop should not look in green.</p>

<h4>Rarity per colour</h4>
{table(["Colour", "Common", "Uncommon", "Rare", "Mythic"], rarity, "n")}

<h3>The six mechanics that matter</h3>
{table(["Mechanic", "What it does, and what it asks of a pack"], [[f"<b>{n}</b>", t] for n, t in MECHANICS])}

<h3>What the set rewards, and where it is thin</h3>
<div class="cols2">
<p><b>Rewards:</b> adapt growing small bodies, spectacle discounting spells, afterlife leaving tokens, riot choosing
haste or a counter, and addendum rewarding casting on your turn. Every colour has at least one card that turns a
normal pack into a good one.</p>
<p><b>Thin:</b> blue has no cheap removal and no creature at two mana with real defence. Green has no answer to a
flier except reach. Red has no card draw except Light Up the Stage. White and black have no haste, so they cannot
punish a slow start.</p>
</div>

<h4>Three ways to start a Ravnica Allegiance collection</h4>
<p><b>If you like creatures:</b> green and red. Biogenic Ooze, Growth-Chamber Guardian and riot give four packs that attack well.</p>
<p><b>If you like answers:</b> black and white. Grotesque Demise, Skewer the Critics and Unbreakable Formation cover every threat.</p>
<p><b>If you like a project:</b> adapt and spectacle. Pteramander, Benthic Biomancer and Light Up the Stage turn a normal pack into a good one.</p>
'''))

    for idx, c in enumerate(COLORS, start=3):
        ch = CHAPTER[c]
        cards = by_color[c]
        herald_picks = [x["name"] for x in cards if x["note"].get("h")]
        stat = f'{len(cards)} legal cards · {sum(1 for x in cards if "Creature" in x["type_line"])} creatures · ' \
               f'{sum(1 for x in cards if "Creature" not in x["type_line"])} spells · {len(herald_picks)} herald picks'
        html.append(page(f'''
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
<div class="cards">{"".join(card_entry(x, img_dir) for x in cards)}</div>
'''))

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
<tr><td><b>White</b></td><td>Answers to one big creature, anthems, a wide board</td><td>Card draw and a finisher that does not need help</td></tr>
<tr><td><b>Blue</b></td><td>Cards, fliers, tempo and the only hard counters</td><td>Cheap answers, because blue cannot kill a creature</td></tr>
<tr><td><b>Black</b></td><td>The best removal, spectacle and graveyard value</td><td>A clock: black trades but does not close fast</td></tr>
<tr><td><b>Red</b></td><td>The cheapest removal and the fastest start</td><td>Cards and a plan for turn six and later</td></tr>
<tr><td><b>Green</b></td><td>The best bodies per mana, ramp, tokens</td><td>Answers to fliers and to artifacts</td></tr>
</tbody></table>

<h3>Build one collection, step by step</h3>
{"".join(f'<p><b>{t}.</b> {d}</p>' for t, d in STEPS)}

<h3>Six mistakes that cost games</h3>
<div class="cols2">
<p><b>1. Eight creatures, none of them small.</b> A pack of five-drops does nothing until turn five. Two creatures
at 1-2 mana are not optional.</p>
<p><b>2. Counting an Aura as removal.</b> Sky Tether and Sentinel's Mark are good, but they do not answer the creature that
is already beating you.</p>
<p><b>3. Three spectacle spells in one pack.</b> Each needs the opponent to have lost life. Two is plenty.</p>
<p><b>4. Ignoring the partner's removal.</b> Blue and green have almost none. If both your packs lack answers, the
40 cannot beat a 5/5.</p>
<p><b>5. Playing adapt without counters.</b> Adapt only works on creatures with no counters. Plan which bodies adapt.</p>
<p><b>6. Filling the last slots with 1s.</b> A 1-score card is worse than a second copy of a basic-land plan: take a
3 you already passed instead, or accept 7 lands and a stronger spell.</p>
</div>

<div class="box" style="margin-top:3mm">
<h4 style="margin-top:0">A last word on scores</h4>
<p>A 2 in one colour can be a 4 in another pack. Skewer the Critics is a 3 in any red pack; Spawn of Mayhem is a 5 in any black pack.
The note under the score says which pack it is talking about.
Read the score as a starting point and the note as the reason.</p>
</div>
'''))

    rows = []
    for c in COLORS:
        for card in by_color[c]:
            rows.append(f'''<tr><td><span class="bx"></span> <b>{c}</b></td><td>{esc(card["name"])}</td>
<td class="n">{card["note"]["s"]}</td></tr>''')
    third = (len(rows) + 2) // 3
    chunks = [rows[0:third], rows[third:2 * third], rows[2 * third:]]
    check_cols = "".join(
        '<div><table class="check"><tbody>' + "".join(ch) + "</tbody></table></div>" for ch in chunks)
    html.append(page(f'''
<div class="chap"><span class="num">09</span><h2>Checklist</h2><span class="sub">146 cards · tick what you own</span></div>
<p class="small" style="margin-bottom:3mm">Every legal card of Ravnica Allegiance, in colour and cost order, with the colour,
its score and a box to tick. Use it to check a collection before you build, or to see at a glance what a colour is
missing. The letter is the colour of the pack the card belongs to.</p>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5mm">{check_cols}</div>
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

<h3>Ravnica Allegiance (RNA) in numbers</h3>
<table>
<thead><tr><th>Item</th><th>Value</th></tr></thead>
<tbody>
<tr><td>Collection</td><td>100 cards: five packs of 20, one per colour, all from Ravnica Allegiance</td></tr>
<tr><td>Recommended pack</td><td>8 creatures + 4 spells + 8 basic lands</td></tr>
<tr><td>Deck for a game</td><td>Two packs, 40 cards: 1 creature herald and 2 command lands set aside</td></tr>
<tr><td>Colour pairs</td><td>10 (WU, WB, WR, WG, UB, UR, UG, BR, BG, RG)</td></tr>
<tr><td>Starting life</td><td>20; the starting player does not draw on their first turn</td></tr>
<tr><td>Estimated cost in 2026</td><td>~18 € – 35 € for about 60 playable single-colour cards of this set (Cardmarket)</td></tr>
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
    img_dir = download_images(legal, list(BANNER.values()))
    os.makedirs(OUT_DIR, exist_ok=True)
    out_html = os.path.join(tempfile.gettempdir(), "herald_guide_rna.html")
    build_html(raw, legal, illegal, img_dir, out_html)
    url = "file:///" + out_html.replace(os.sep, "/")
    if not os.path.exists(CHROME):
        sys.exit("Chrome not found at " + CHROME)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    "--virtual-time-budget=20000", "--print-to-pdf=" + OUT_PDF, url], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("PDF:", OUT_PDF, os.path.getsize(OUT_PDF) // 1024, "KB")


if __name__ == "__main__":
    main()
