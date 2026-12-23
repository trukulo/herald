#!/usr/bin/env python3
"""Build the Herald collection guide for Kamigawa: Neon Dynasty (NEO) as a PDF.

Reads the Scryfall cache in effectcraft/cache/neo.json, keeps only cards that
are legal in a Herald pack (single colour, no lands), joins the hand-written
notes in tools/guide_neo/notes/*.json, renders one HTML file and prints it to
guides/Herald-Neon-Kamigawa-Guide-EN.pdf with headless Chrome.

    python tools/guide_neo/build.py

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
CACHE = os.path.join(ROOT, "effectcraft", "cache", "neo.json")
NOTES = os.path.join(ROOT, "tools", "guide_neo", "notes")
OUT_DIR = os.path.join(ROOT, "guides")
OUT_PDF = os.path.join(OUT_DIR, "Herald-Neon-Kamigawa-Guide-EN.pdf")
IMG_DIR = os.path.join(tempfile.gettempdir(), "herald_guide_neo")
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
HEX = {"W": "#a8863f", "U": "#2f6f95", "B": "#5a4a63", "R": "#b04b38", "G": "#4a7a4a"}
BANNER = {"cover": "Ao, the Dawn Sky"}
PAIR = {
    "WU": ("Vehicles and tempo", "White crews and holds the ground, blue flies over and bounces the blocker."),
    "WB": ("The lone attacker", "Samurai that reward attacking alone, with the best removal behind them."),
    "WR": ("Modified aggro", "Equipment and counters on cheap bodies, plus the cheapest burn."),
    "WG": ("Enchantments", "Auras and enchantment creatures on both sides, and the biggest bodies."),
    "UB": ("Ninjas", "Both packs attack with unblocked creatures and take a card for it."),
    "UR": ("Artifacts", "Vehicles and reconfigure on both sides. The fastest pair in the set."),
    "UG": ("Ramp into fliers", "Green holds the ground and ramps, blue draws and flies over."),
    "BR": ("Removal and reach", "Black kills the blocker, red finishes. No long game needed."),
    "BG": ("Sacrifice and counters", "Every body becomes a card, a counter or a bigger body."),
    "RG": ("The biggest and the fastest", "The cheapest removal plus the biggest creatures. Attack every turn."),
}

CHAPTER = {
    "W": {
        "line": "Vehicles, Samurai and enchantment creatures.",
        "does": "White is the colour of the lone attacker: Samurai that reward attacking with one creature, Equipment "
                "that attaches itself, and enchantment creatures that count for two themes at once. It has the best "
                "cheap removal and the best sweeper. Its weakness is card draw, so the pack must win before the hands "
                "are empty.",
        "creatures": "Hotshot Mechanic, Mothrider Patrol, Selfless Samurai, Blade-Blizzard Kitsune, Cloudsteel Kirin, "
                     "Ao, the Dawn Sky",
        "answers": "March of Otherworldly Light, Banishing Slash, Wanderer's Intervention, Repel the Vile, Farewell",
        "value": "Spirited Companion, Touch the Spirit Realm, Norika Yamazaki, The Wandering Emperor, Imperial Oath",
        "pairs": [("WU", "White crews and holds the ground, blue flies over and bounces the blocker."),
                  ("WB", "Samurai on one side, removal on the other."),
                  ("WR", "Equipment and counters on cheap bodies, plus the cheapest burn."),
                  ("WG", "Auras and enchantment creatures on both sides, and the biggest bodies.")],
        "traps": "Brilliant Restoration needs a full graveyard of artifacts. Sky-Blessed Samurai costs seven without "
                 "Auras. Imperial Oath is six mana for three bodies.",
    },
    "U": {
        "line": "Ninjas, Vehicles and artifacts.",
        "does": "Blue is the colour of the small trick and the artifact: ninjutsu puts a body into play for two mana, "
                "Vehicles attack for more than they cost, and The Reality Chip plays from the top of the library. It "
                "has counters and bounce instead of removal, so it wins by never letting the other pack resolve.",
        "creatures": "Network Disruptor, Moon-Circuit Hacker, Thousand-Faced Shadow, Covert Technician, Mindlink Mech, "
                     "Jin-Gitaxias, Progress Tyrant",
        "answers": "Spell Pierce, Essence Capture, Tamiyo's Compleation, Moonsnare Specialist, Invoke the Winds",
        "value": "Thirst for Knowledge, The Reality Chip, Replication Specialist, Tezzeret, Kairi, the Swirling Sky",
        "pairs": [("WU", "The pair that stalls best, and wins late."),
                  ("UB", "Both colours attack with unblocked creatures and take a card."),
                  ("UR", "Reconfigure and Vehicles on both sides."),
                  ("UG", "Green holds the ground, blue draws and flies over.")],
        "traps": "March of Swirling Mist needs cards to pitch. Futurist Sentinel needs three power to crew. "
                 "Jin-Gitaxias costs seven, so it is a finisher and not a plan.",
    },
    "B": {
        "line": "Ninjas, sacrifice and the best removal.",
        "does": "Black has the best removal and the best Ninjas. It trades one for one, then draws more cards than the "
                "other pack, and it pays for cards with bodies and life. Its creatures are small for the cost, so the "
                "removal and the Ninjas must do the work.",
        "creatures": "Leech Gauntlet, Dokuchi Silencer, Nezumi Prowler, Mukotai Ambusher, Biting-Palm Ninja, Junji, "
                     "the Midnight Sky",
        "answers": "Assassin's Ink, March of Wretched Sorrow, Twisted Embrace, Soul Transfer, Debt to the Kami",
        "value": "Reckoner's Bargain, Dockside Chef, Unforgiving One, Invoke Despair, Okiba Salvage",
        "pairs": [("WB", "The most controlling pair. Both packs answer, neither finishes fast."),
                  ("UB", "Hard to beat once it stabilises."),
                  ("BR", "Black kills the blocker, red finishes."),
                  ("BG", "Every body becomes a card, a counter or a bigger body.")],
        "traps": "Blade of the Oni needs a body to hold it. Dokuchi Shadow-Walker costs six without ninjutsu. "
                 "Invoke Despair does little against a board with no permanents.",
    },
    "R": {
        "line": "Speed, modified creatures and burn.",
        "does": "Red is the fastest colour: hasty bodies, cheap removal and Equipment that turns a 1/1 into a threat. "
                "Half its cards pay for modified creatures, so a red pack with four Equipment hits harder than its "
                "cards suggest. It has no card draw except looting.",
        "creatures": "Rabbit Battery, Reinforced Ronin, Lizard Blades, Upriser Renegade, Thundering Raiju, "
                     "Atsushi, the Blazing Sky",
        "answers": "Voltage Surge, Kami's Flare, Flame Discharge, Twinshot Sniper, Seismic Wave",
        "value": "Experimental Synthesizer, Dragonspark Reactor, Goro-Goro, Scrap Welder, Invoke Calamity",
        "pairs": [("WR", "The fastest pair: Equipment, first strike and burn."),
                  ("UR", "Every Vehicle and every reconfigure turns the payoffs on."),
                  ("BR", "Black covers what red cannot kill."),
                  ("RG", "Counters and Equipment on the biggest bodies.")],
        "traps": "Explosive Singularity costs ten without a board. Unstoppable Ogre dies to anything. "
                 "March of Reckless Joy needs red cards to pitch.",
    },
    "G": {
        "line": "Best bodies per mana, Auras and Shrines.",
        "does": "Green has the best bodies for the cost, the only real ramp and the best Auras. It wins by making one "
                "big creature and putting counters on it, or by turning lands into Spirits. It has fights and reach "
                "instead of removal.",
        "creatures": "Fang of Shigeki, Coiling Stalker, Kami of Transience, Kodama of the West Tree, "
                     "Spring-Leaf Avenger, Kura, the Boundless Sky",
        "answers": "Master's Rebuke, Fade into Antiquity, Spinning Wheel Kick, Bamboo Grove Archer, Blossom Prancer",
        "value": "Roaring Earth, Shigeki, Weaver of Harmony, Invoke the Ancients, Season of Renewal",
        "pairs": [("WG", "The widest board: Auras, counters and enchantment creatures."),
                  ("UG", "Green holds the ground and ramps, blue draws."),
                  ("BG", "Green makes the bodies, black uses them."),
                  ("RG", "The biggest creatures plus the cheapest removal.")],
        "traps": "March of Burgeoning Life needs a creature worth copying. Greater Tanuki costs six. "
                 "Boon of Boseiju needs a big permanent to be worth a card.",
    },
}

MECHANICS = [
    ("Ninjutsu", "Return an unblocked attacker to hand and put the Ninja into play tapped and attacking for its "
                 "ninjutsu cost. It is a two-mana body at instant speed, and it turns every small flier into a threat. "
                 "About 20 cards have it, and most of them draw, discard or kill on damage."),
    ("Reconfigure", "An artifact creature that attaches to another creature for a cost, like an Equipment. While "
                    "attached it is not a creature, so it survives every sweeper. About 15 cards have it, and they "
                    "are the cheapest stats in the set."),
    ("Modified", "A creature is modified if it has a counter, an Equipment or an Aura of yours. More than 20 cards "
                 "check it: Kami's Flare, Flame Discharge, Thundering Raiju, Kodama of the West Tree. A pack with "
                 "four Equipment turns all of them on."),
    ("Vehicles", "Artifacts that become creatures when you tap creatures with total power equal to the crew cost. "
                 "They dodge sorcery-speed removal and they carry Equipment. White and blue have the best ones, and "
                 "several cards care about them."),
    ("Channel", "Discard the card from your hand and pay a cost for an effect. It is a spell on a permanent, so a "
                "card is never dead: Twinshot Sniper is removal twice, and Greater Tanuki is a land."),
    ("Artifact and enchantment", "The set's glue: about 20 cards ask you to control both, from Banishing Slash to "
                                 "Assassin's Ink. A pack with three artifacts and three Auras gets the bonus on "
                                 "every one of them, and that is the cheapest value in Neon Dynasty."),
]

STEPS = [
    ("1. Pick the identity of each pack first", "Decide what each colour is before you choose cards: white Vehicles, "
     "blue Ninjas, black removal, red speed, green size. Five packs that do the same thing lose to the same thing."),
    ("2. Count the answers", "Each pack needs three or more cards that deal with a permanent you cannot attack "
     "through. Removal, counters, bounce and fights all count; an Aura counts only if the body survives."),
    ("3. Fill the curve, not the best cards", "8 creatures and 4 spells. Aim for two creatures at 1-2 mana, three "
     "at 3-4, two at 5 or more, one wildcard. A pack of six five-drops does nothing until turn five."),
    ("4. Check the theme, not the colour", "Ninjutsu, reconfigure, modified, Vehicles, Shrines, artifact and Aura: "
     "pick one per pack and give it four cards. A pack with two of everything is a pack with no plan."),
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
<title>Herald — Kamigawa: Neon Dynasty Collection Guide</title>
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
    <div class="eyebrow">Herald · Collection Guide · Nº 5</div>
    <h1 style="font-size:46pt">Neon<br>Dynasty</h1>
    <h2>Kamigawa · how to build five 20-card packs that work together</h2>
    <div style="margin-top:6mm;font-size:8.5pt;color:#cfc7b6;max-width:120mm">
      {len(legal)} pack-legal cards, every one analysed. What each colour does, what it lacks,
      which cards carry a pack and which ones waste a slot.
    </div>
    <div class="facts">
      <div><b>{len(legal)}</b>cards analysed</div>
      <div><b>5</b>colour chapters</div>
      <div><b>10</b>pairs reviewed</div>
      <div><b>NEO</b>Kamigawa: Neon Dynasty, 18 February 2022</div>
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
<p>Every legal card in Kamigawa: Neon Dynasty is here with a picture, a score out of five and one sentence on what it
does for a pack. Each colour chapter opens with what the colour does, what it lacks, the cards that fill each slot and the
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
colour names the plans that work in Neon Dynasty.</p>
</div>
<div>
<h4>What this guide does not do</h4>
<p>It does not give you a finished 20-card pack. Two collections with the same cards can want different packs,
because the other four colours decide what a pack must cover.</p>
<p>It does not measure your local metagame. Neon Dynasty is a 2022 set, and its best cards are known.</p>
<p>It does not replace testing. Save your five packs in the Herald editor and run the pack tester: it plays the ten
colour pairs and reports the win rate of each. That number is about the engine, not about a real opponent.</p>
</div>
</div>

<h3>How to read a card</h3>
<p class="small">Each entry shows the picture, the name and cost, the type and size, a score out of five, one role
tag and one sentence. <b>Herald pick</b> marks the creatures that make good heralds: they are cheap enough to cast
twice, or they do something when they die. Every score is for a 20-card pack, not for a 40-card deck.</p>

<h3>The five colours of Neon Dynasty</h3>
<table>
<thead><tr><th>Colour</th><th>Identity</th><th>Heralds</th><th>Cost of the plan</th></tr></thead>
<tbody>
<tr><td><b>White</b></td><td>Vehicles, Samurai, enchantment creatures</td><td>Hotshot Mechanic, Selfless Samurai</td><td>Slow: needs the lone attacker to pay off</td></tr>
<tr><td><b>Blue</b></td><td>Ninjas, Vehicles, artifacts</td><td>Network Disruptor, Moon-Circuit Hacker</td><td>No card that kills a creature</td></tr>
<tr><td><b>Black</b></td><td>Removal, Ninjas, sacrifice</td><td>Leech Gauntlet, Dokuchi Silencer</td><td>Small bodies for the cost</td></tr>
<tr><td><b>Red</b></td><td>Speed, modified creatures, burn</td><td>Rabbit Battery, Reinforced Ronin</td><td>No long game, no draw</td></tr>
<tr><td><b>Green</b></td><td>Size, ramp, Auras</td><td>Fang of Shigeki, Coiling Stalker</td><td>Almost no removal</td></tr>
</tbody></table>
<p class="small">Every colour has one plan it does better than the other four. A collection with five different plans
is harder to beat than five copies of the best cards.</p>

<div class="box" style="margin-top:4mm">
<h4 style="margin-top:0">Five heralds worth building around</h4>
<p><b>Selfless Samurai</b> (white, two) is a 2/2 that saves a creature and gives lifelink.
<b>Moon-Circuit Hacker</b> (blue, two) arrives with ninjutsu for one blue and filters every turn.
<b>Leech Gauntlet</b> (black, two) is a 2/2 lifelink that becomes an Aura when it dies.
<b>Rabbit Battery</b> (red, one) is a hasty 1/1 that reconfigures for one red.
<b>Fang of Shigeki</b> (green, one) trades with anything, so the tax never matters.</p>
<p class="small">A herald arrives from the command zone and returns there when it dies, so cheap and resilient
beats big and fragile. Every one of these five is worth a slot in any of its colour's pairs.</p>
</div>
'''))

    # ---- set at a glance
    html.append(page(f'''
<div class="chap"><span class="num">02</span><h2>Neon Dynasty at a glance</h2><span class="sub">{total} cards in the cache · released 18 February 2022</span></div>
<div class="cols2 intro" style="margin-bottom:3mm">
<div>
<h4 style="margin-top:0">The set in four sentences</h4>
<p>Kamigawa: Neon Dynasty is the cyberpunk set of 2022: artifacts and enchantments side by side, Vehicles, Ninjas,
Shrines and the modified theme. Almost every card asks you to control an artifact, an Aura, or both.</p>
<p>Its removal is best in black and red, conditional in white and green, and absent in blue.
Its card advantage comes from blue and black, from Equipment in red and white, and from Auras in green and white.</p>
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
<p><b>Rewards:</b> modified creatures with Kami's Flare and Thundering Raiju, Ninjas with Moon-Circuit Hacker and
Prosperous Thief, Vehicles with Mindlink Mech and Mobilizer Mech, Shrines with the five Go-Shintai, and any pack
that holds an artifact and an Aura at the same time. Every colour has at least one card that turns a normal pack
into a good one.</p>
<p><b>Thin:</b> blue has no card that kills a creature. Green has no answer to a flier except reach. Red has no card
draw and no way to win a long game. White has no haste, so it cannot punish a slow start.</p>
</div>

<h4>Three ways to start a Neon Dynasty collection</h4>
<p><b>If you like creatures:</b> green and red. Kodama of the West Tree, Spring-Leaf Avenger and Thundering Raiju
give four packs that attack well; the fifth (blue) supplies the cards and the counterspells.</p>
<p><b>If you like answers:</b> black and white. Assassin's Ink, March of Wretched Sorrow and Farewell cover every
threat, and the three remaining packs only need to finish the game.</p>
<p><b>If you like a project:</b> modified. Lizard Blades, Rabbit Battery, Kodama of the West Tree and Thundering
Raiju turn twelve cheap red and green cards into one engine.</p>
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
<tr><td><b>White</b></td><td>Answers to any permanent, Vehicles, life and the air</td><td>Card draw and a fast start</td></tr>
<tr><td><b>Blue</b></td><td>Cards, fliers, Ninjas and the only hard counters</td><td>Cheap answers, because blue cannot kill a creature</td></tr>
<tr><td><b>Black</b></td><td>The best removal, Ninjas, sacrifice and reanimation</td><td>A clock: black trades but does not close fast</td></tr>
<tr><td><b>Red</b></td><td>The cheapest removal, Equipment and the fastest start</td><td>Cards and a plan for turn six and later</td></tr>
<tr><td><b>Green</b></td><td>The best bodies per mana, ramp, Auras and trample</td><td>Answers to fliers and to artifacts</td></tr>
</tbody></table>

<h3>Build one collection, step by step</h3>
{"".join(f'<p><b>{t}.</b> {d}</p>' for t, d in STEPS)}

<h3>Six mistakes that cost games</h3>
<div class="cols2">
<p><b>1. Eight creatures, none of them small.</b> A pack of five-drops does nothing until turn five. Two creatures
at 1-2 mana are not optional.</p>
<p><b>2. Counting an Aura as removal.</b> Akki War Paint and Favor of Jukai are good, but they do not answer the
creature that is already beating you.</p>
<p><b>3. Paying for a theme with two cards.</b> Two Ninjas, two Shrines or two modified payoffs are text, not a
plan. Four is the number.</p>
<p><b>4. Ignoring the partner's removal.</b> Blue and green have almost none. If both your packs lack answers, the
40 cannot beat a 6/6.</p>
<p><b>5. Playing a six-drop herald.</b> The recast tax turns it into a dead card. The best heralds cost one to three.</p>
<p><b>6. Filling the last slots with 1s.</b> A 1-score card is worse than a second copy of a basic-land plan: take a
3 you already passed instead, or accept 7 lands and a stronger spell.</p>
</div>

<div class="box" style="margin-top:3mm">
<h4 style="margin-top:0">A last word on scores</h4>
<p>A 2 in one colour can be a 4 in another pack. Tamiyo's Compleation is a 4 in any blue pack; Guardians of Oboro
is a 3 with Equipment and a 1 without. The note under the score says which pack it is talking about.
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
<p class="small" style="margin-bottom:3mm">Every legal card of Kamigawa: Neon Dynasty, in colour and cost order, with the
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

<h3>Kamigawa: Neon Dynasty (NEO) in numbers</h3>
<table>
<thead><tr><th>Item</th><th>Value</th></tr></thead>
<tbody>
<tr><td>Collection</td><td>100 cards: five packs of 20, one per colour, all from Kamigawa: Neon Dynasty</td></tr>
<tr><td>Recommended pack</td><td>8 creatures + 4 spells + 8 basic lands</td></tr>
<tr><td>Deck for a game</td><td>Two packs, 40 cards: 1 creature herald and 2 command lands set aside</td></tr>
<tr><td>Colour pairs</td><td>10 (WU, WB, WR, WG, UB, UR, UG, BR, BG, RG)</td></tr>
<tr><td>Starting life</td><td>20; the starting player does not draw on their first turn</td></tr>
<tr><td>Estimated cost in 2026</td><td>~32 € for about 60 playable single-colour cards of this set (Cardmarket)</td></tr>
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
    out_html = os.path.join(tempfile.gettempdir(), "herald_guide_neo.html")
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
