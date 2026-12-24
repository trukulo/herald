# -*- coding: utf-8 -*-
"""War of the Worlds: twelve Herald sets, one Swiss tournament, Bo3 with vetoes.

Reads data/war/collections.json, plays a Swiss of five rounds plus a top four.
Every match is a best of three: each player first bans one of the opponent's
five colour packs, then builds a 40-card deck from two of the four packs left.
The loser of a game may change pair for the next game.

Writes data/war/worlds.json: standings, every game, a turn-by-turn log, the
commentary script and the card images the board view needs.

The match engine is a small simulation, not the browser engine: creatures, one
land a turn, removal, pump and combat with blockers. It gives a believable
story with real card names; it does not settle rules questions.

Usage: python tools/war/sim_tournament.py [--seed=335]
Out:   data/war/worlds.json
"""
import json
import os
import random
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "war", "collections.json")
OUT = os.path.join(ROOT, "data", "war", "worlds.json")

COLORS = ["W", "U", "B", "R", "G"]
NAME = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
CAST = ("Marta", "Chad")
PLAY = "Marta Vale"
COLOR = "Chad Okafor"

BANTER = {
    "blb": ["Squeak squeak, tiny sword, big plans.", "I am small, I am fluffy, I am lethal."],
    "eld": ["I quest for glory. And for lunch.", "My horse is imaginary. My sword is not."],
    "dom": ["I have died four times. It never sticks.", "History is written by the goblins."],
    "neo": ["Ninjutsu is just arriving fashionably late.", "My deck is cyberpunk. My win rate is not."],
    "rav": ["Ten guilds, one unpaid parking fine.", "I pay my taxes in mana."],
    "grn": ["Attack first. Read the card later.", "Boros: we go face, then we think."],
    "ecl": ["I am small, angry and very hard to hit.", "Lorwyn remembers. Lorwyn holds grudges."],
    "ori": ["I read the whole library. Then I drew a card.", "Before the fame, I was a 1/1."],
    "m19": ["I am the final boss of a core set.", "Bow before the elder dragon, mortal."],
    "m20": ["Everything burns. Especially my hand.", "I brought five copies of the same spell."],
    "m21": ["I am late for every turn, including mine.", "Time is a resource. I am overdrawn."],
    "fdn": ["I am the beginner who keeps winning.", "Foundations: simple cards, rude results."],
    "ltr": ["One ring to rule them all. One deck to lose them.", "I walk to Mordor. Slowly."],
    "fin": ["Materia in the opening hand. Again.", "Cloud: I am not a hero. I am a 3/2."],
    "trk": ["Make it so. Then draw a card.", "I am the captain now. Of a 40-card deck."],
    "tla": ["I bend mana, not just elements.", "Avatar state: lethal on turn four."],
    "msh": ["With great power comes great topdecks.", "I am your friendly neighbourhood 2/2."],
    "mid": ["Gothic horror, one card at a time.", "The night is dark and full of removal."],
    "fra": ["Reality bends. So does the mana curve.", "I am the planeswalker who reshaped worlds."],
    "eoe": ["Space: the final frontier for mana.", "I ride dragons across the stars."],
    "otj": ["Wanted dead or alive. Preferably alive.", "I am the outlaw with a deck and a plan."],
    "dsk": ["Enter the house. Don't leave.", "Horror is just a bad draw step."],
    "mom": ["Phyrexia is everywhere. So is the mana.", "One more compleation for the road."],
    "vow": ["Blood and mana. Mostly mana.", "I came for the wedding. I stayed for the deck."],
}


# ------------------------------------------------------------------ cards
def deck_of(world, pair):
    cards = []
    for col in pair:
        pack = world["packs"][col]
        for c in pack["creatures"] + pack["spells"]:
            cards.append(dict(c, kind="creature" if "Creature" in c["type"] else "spell"))
    return cards, 12


def pt(card):
    if not card.get("pt"):
        return (0, 0)
    a, b = card["pt"].split("/")
    try:
        return (int(a), int(b))
    except ValueError:
        return (1, 1)


class Side:
    def __init__(self, world, pair, name, seed):
        self.world = world
        self.pair = pair
        self.name = name
        self.rng = random.Random(seed)
        cards, lands = deck_of(world, pair)
        self.library = cards + [None] * lands
        self.rng.shuffle(self.library)
        self.hand = []
        self.board = []
        self.lands = 0
        self.life = 20
        self.mana = 0
        for _ in range(5):
            self.draw()

    def draw(self):
        if self.library:
            c = self.library.pop()
            if c is not None:
                self.hand.append(c)

    def power(self, c):
        return max(0, pt(c["card"])[0] + c.get("plus", 0) + c.get("tmp_p", 0))

    def tough(self, c):
        return pt(c["card"])[1] + c.get("plus_t", c.get("plus", 0)) + c.get("tmp_t", 0) - c.get("dmg", 0)

    def best_creature(self, pool=None):
        pool = self.board if pool is None else pool
        return max(pool, key=lambda c: (self.power(c) + self.tough(c)), default=None)


# -------------------------------------------------------------- card text
NUM = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7}
N = r"(a|an|one|two|three|four|five|six|seven|x|\d+)"
KEYWORDS = ("flying", "reach", "first strike", "double strike", "deathtouch", "lifelink",
            "trample", "haste", "defender", "vigilance")


def num(word, x=2):
    return x if word == "x" else NUM.get(word) or int(word)


def clean(text):
    return re.sub(r"\([^)]*\)", "", text or "").lower().replace("\u2212", "-")


def keywords(card):
    """Palabras clave impresas: solo las lineas que son una lista de ellas."""
    out = set()
    for line in clean(card.get("text")).split("\n"):
        for part in re.split(r"[,;]|\.\s", line):
            part = part.strip(" .")
            if part in KEYWORDS:
                out.add(part)
    low = clean(card.get("text"))
    for k in KEYWORDS:
        if re.match(r"^%s\b(?! (?:counter|to|until))" % k, low):
            out.add(k)
    return out


def effects(text, x=2):
    """Lista de (efecto, valores) que el texto hace al resolverse. Lo que no se entiende no hace nada."""
    t = clean(text)
    out = []
    if re.search(r"counter target", t):
        return [("counter",)]
    m = re.search(r"(?:destroy|exile) (?:up to one )?(?:another )?target ([a-z,' ]*?)(creature|permanent|planeswalker)", t)
    if m and "graveyard" not in m.group(1):
        out.append(("kill",))
    elif re.search(r"(?:destroy|exile) (?:all|each) (?:other )?creature", t):
        out.append(("wipe",))
    if re.search(r"return (?:up to \w+ )?target [a-z ,]*?(?:creature|nonland permanent)[^.]*? to (?:its|their) owner", t):
        out.append(("bounce",))
    m = re.search(r"deals " + N + r" damage to (any target|target creature or planeswalker|target creature|each creature|each opponent|target (?:player|opponent)[a-z ]*)", t)
    if m:
        n, tg = num(m.group(1), x), m.group(2)
        kind = "sweep" if tg == "each creature" else "face" if ("opponent" in tg or "player" in tg) else "any" if tg == "any target" else "ping"
        out.append((kind, n))
    m = re.search(r"(?:target creature|enchanted creature|equipped creature|it) (?:you control |an opponent controls )?gets? ([+-])(\d+|x)/([+-])(\d+|x)", t)
    if m:
        p_ = num(m.group(2), x) * (-1 if m.group(1) == "-" else 1)
        q = num(m.group(4), x) * (-1 if m.group(3) == "-" else 1)
        out.append(("shrink" if (p_ < 0 or q < 0) else "pump", p_, q))
    elif re.search(r"enchanted creature (?:can't attack|can't block|doesn't untap|loses all abilities)", t):
        out.append(("lock",))
    elif re.search(r"(?:^|\. |\n)(?:other )?creatures you control get \+(\d+)/\+(\d+)", t):
        m = re.search(r"creatures you control get \+(\d+)/\+(\d+)", t)
        out.append(("team", int(m.group(1)), int(m.group(2))))
    m = re.search(r"put " + N + r" \+1/\+1 counters? on (?:up to \w+ )?(?:each|another target|target) ?[a-z]*", t)
    if m:
        out.append(("counters", num(m.group(1), x)))
    m = re.search(r"(?:^|\. |\n|, |then |you )draws? " + N + r" cards?", t)
    if m:
        out.append(("draw", num(m.group(1), x)))
    m = re.search(r"you gain " + N + r" life", t)
    if m:
        out.append(("gain", num(m.group(1), x)))
    m = re.search(r"create " + N + r" (?:tapped )?(\d+)/(\d+) [a-z, ]*?([a-z]+)(?: artifact)? creature tokens?", t)
    if m:
        out.append(("token", num(m.group(1), x), int(m.group(2)), int(m.group(3)), m.group(4).title()))
    return out


def spell_effects(card, x=2):
    """En una carta modal se elige un solo modo: el primero que haga algo."""
    text = card.get("text") or ""
    if re.search(r"choose one", text, re.I) and "\u2022" in text:
        for mode in text.split("\u2022")[1:]:
            got = effects(mode, x)
            if got:
                return got
        return []
    return effects(text, x)


def etb_effects(card, x=2):
    m = re.search(r"when (?:this creature|[^,.\n]+?) enters(?: the battlefield)?, ([^\n]+)", clean(card.get("text")))
    return effects(m.group(1), x) if m else []


# ------------------------------------------------------------------- turn
def new_body(card, sick=True):
    return {"card": card, "dmg": 0, "plus": 0, "plus_t": 0, "tmp_p": 0, "tmp_t": 0,
            "sick": sick, "lock": False, "kw": keywords(card)}


def bury(side, c, ev):
    if c in side.board:
        side.board.remove(c)
        ev.append({"k": "die", "who": side.name, "card": c["card"]["name"], "img": c["card"].get("img", "")})


def sweep_dead(me, foe, ev):
    for side in (me, foe):
        for c in list(side.board):
            if side.tough(c) <= 0:
                bury(side, c, ev)


def plan(me, foe, card, effs):
    """Devuelve objetivos si lanzar la carta ahora sirve de algo; None si conviene guardarla."""
    if not effs:
        return {}
    k = effs[0][0]
    if k == "counter":
        return None
    if k in ("kill", "bounce", "lock"):
        return {"t": foe.best_creature()} if foe.board else None
    if k in ("ping", "shrink"):
        if k == "ping":
            ok = [c for c in foe.board if foe.tough(c) <= effs[0][1]]
        else:
            ok = [c for c in foe.board if foe.tough(c) + effs[0][2] <= 0] or foe.board
        return {"t": foe.best_creature(ok)} if ok else None
    if k == "any":
        ok = [c for c in foe.board if foe.tough(c) <= effs[0][1]]
        return {"t": foe.best_creature(ok)}   # sin presa, a la cara
    if k in ("pump", "counters"):
        ok = [c for c in me.board if not c["lock"]]
        return {"t": me.best_creature(ok)} if ok else None
    if k == "team":
        return {} if me.board else None
    if k == "wipe":
        return {} if len(foe.board) > len(me.board) else None
    if k == "sweep":
        lost = sum(1 for c in foe.board if foe.tough(c) <= effs[0][1])
        mine = sum(1 for c in me.board if me.tough(c) <= effs[0][1])
        return {} if lost > mine else None
    return {}


def resolve(me, foe, card, effs, aim, ev, permanent=False):
    base = {"who": me.name, "card": card["name"], "img": card.get("img", "")}
    said = False

    def say(kind, **more):
        ev.append(dict(base, k=kind, **more))

    for e in effs:
        k = e[0]
        t = aim.get("t")
        on = {"target": t["card"]["name"], "timg": t["card"].get("img", "")} if t else {}
        if k in ("kill", "shrink", "lock") and t in foe.board:
            if k == "kill" or (k == "shrink" and foe.tough(t) + e[2] <= 0):
                foe.board.remove(t)
                say("remove", **on)
            else:
                if k == "shrink":
                    who = "plus" if permanent else "tmp_p"
                    t[who] += e[1]
                    t["plus_t" if permanent else "tmp_t"] += e[2]
                else:
                    t["lock"] = True
                say("utility", gain=0, **on)
            said = True
        elif k == "bounce" and t in foe.board:
            foe.board.remove(t)
            if "cmc" in t["card"]:   # una ficha rebotada desaparece
                foe.hand.append(t["card"])
            say("bounce", foe=True, **on)
            said = True
        elif k in ("ping", "any") and t in foe.board:
            t["dmg"] += e[1]
            say("burn", dmg=e[1], **on)
            said = True
        elif k in ("any", "face"):
            foe.life -= e[1]
            say("burn", dmg=e[1])
            said = True
        elif k == "sweep":
            for side in (me, foe):
                for c in side.board:
                    c["dmg"] += e[1]
            say("utility", gain=0)
            said = True
        elif k == "wipe":
            for side in (me, foe):
                for c in list(side.board):
                    bury(side, c, ev)
            say("utility", gain=0)
            said = True
        elif k in ("pump", "counters", "team"):
            tgts = list(me.board) if k == "team" else [t] if t in me.board else []
            p_, q = (e[1], e[1]) if k == "counters" else (e[1], e[2])
            keep = k == "counters" or (permanent and k != "team")
            for c in tgts:
                c["plus" if keep else "tmp_p"] += p_
                c["plus_t" if keep else "tmp_t"] += q
            if tgts:
                say("pump", target=tgts[0]["card"]["name"], targets=[c["card"]["name"] for c in tgts],
                    pow=p_, tou=q, permanent=keep)
                said = True
        elif k == "draw":
            for _ in range(e[1]):
                me.draw()
            say("draw", n=e[1])
            said = True
        elif k == "gain":
            me.life += e[1]
            say("utility", gain=e[1])
            said = True
        elif k == "token":
            for _ in range(e[1]):
                tok = {"name": e[4] + " token", "pt": "%d/%d" % (e[2], e[3]), "img": "", "text": ""}
                me.board.append(new_body(tok))
                ev.append({"k": "creature", "who": me.name, "card": tok["name"], "pt": tok["pt"], "img": ""})
            said = True
    if not said:
        say("utility", gain=0)
    sweep_dead(me, foe, ev)


def try_counter(me, foe, card, ev):
    """El rival contrarresta con el mana que dejo sin usar."""
    for c in foe.hand:
        if c["kind"] == "spell" and c["cmc"] <= foe.mana and spell_effects(c) == [("counter",)] and card["cmc"] >= 2:
            if "noncreature" in clean(c.get("text")) and card["kind"] == "creature":
                continue
            foe.hand.remove(c)
            foe.mana -= c["cmc"]
            ev.append({"k": "counter", "who": foe.name, "card": c["name"], "img": c.get("img", ""),
                       "target": card["name"]})
            return True
    return False


def cast(me, foe, c, effs, aim, ev):
    x = int(max(0, me.mana - c["cmc"]))
    me.mana -= c["cmc"]
    me.hand.remove(c)
    if try_counter(me, foe, c, ev):
        return
    if c["kind"] == "creature":
        me.board.append(new_body(c))
        ev.append({"k": "creature", "who": me.name, "card": c["name"], "pt": c["pt"], "img": c["img"]})
        effs = etb_effects(c, x)
        if effs:
            aim = plan(me, foe, c, effs)
            if aim is not None:
                resolve(me, foe, c, effs, aim, ev)
        return
    stays = "Instant" not in c["type"] and "Sorcery" not in c["type"]
    resolve(me, foe, c, effs, aim, ev, permanent=stays)


def play_turn(me, foe):
    ev = []
    if me.lands < 12:
        me.lands += 1
        ev.append({"k": "land", "who": me.name, "n": me.lands})
    me.mana = me.lands
    for c in me.board:
        c["sick"] = False
    me.draw()

    for _ in range(12):
        options = []
        for c in me.hand:
            if c["cmc"] > me.mana:
                continue
            if c["kind"] == "creature":
                options.append((2, c["score"] + c["cmc"] * 0.35, c, [], {}))
                continue
            effs = spell_effects(c, int(max(0, me.mana - c["cmc"])))
            aim = plan(me, foe, c, effs)
            if aim is None:
                continue
            first = effs[0][0] if effs else ""
            rank = 3 if first in ("kill", "bounce", "wipe", "sweep", "lock", "ping", "shrink") else 1
            options.append((rank, -c["cmc"], c, effs, aim))
        if not options:
            break
        _, _, c, effs, aim = max(options, key=lambda o: (o[0], o[1]))
        cast(me, foe, c, effs, aim, ev)
        if me.life <= 0 or foe.life <= 0:
            break

    combat(me, foe, ev)
    for side in (me, foe):
        for c in side.board:
            c["dmg"] = c["tmp_p"] = c["tmp_t"] = 0
    return ev


def combat(me, foe, ev):
    attackers = [a for a in me.board
                 if not a["lock"] and "defender" not in a["kw"] and me.power(a) > 0
                 and (not a["sick"] or "haste" in a["kw"])]
    if not attackers or foe.life <= 0:
        return
    free = [b for b in foe.board if not b["lock"]]
    total = sum(me.power(a) for a in attackers)
    dmg = blocked = 0
    for a in sorted(attackers, key=me.power, reverse=True):
        ap = me.power(a)
        can = [b for b in free if "flying" not in a["kw"] or b["kw"] & {"flying", "reach"}]
        # bloquea si sobrevive, si mata al atacante o si la vida aprieta
        good = [b for b in can if foe.tough(b) > ap or foe.power(b) >= me.tough(a) or "deathtouch" in b["kw"]]
        pick = good or (can if total >= foe.life else [])
        if not pick:
            dmg += ap
            if "lifelink" in a["kw"]:
                me.life += ap
            continue
        b = max(pick, key=lambda c: (foe.tough(c) > ap, foe.power(c) >= me.tough(a), -c["card"].get("cmc", 0)))
        free.remove(b)
        blocked += 1
        lethal = 1 if "deathtouch" in a["kw"] else max(0, foe.tough(b))
        bp = foe.power(b)
        first_a = a["kw"] & {"first strike", "double strike"}
        first_b = b["kw"] & {"first strike", "double strike"}
        a_kills = ap >= lethal and ap > 0
        b_kills = bp >= me.tough(a) or ("deathtouch" in b["kw"] and bp > 0)
        if first_a and not first_b and a_kills:
            b_kills = False
        if first_b and not first_a and b_kills:
            a_kills = False
        if "trample" in a["kw"] and ap > lethal:
            dmg += ap - lethal
        if "lifelink" in a["kw"]:
            me.life += ap
        if "lifelink" in b["kw"]:
            foe.life += bp
        if b_kills:
            bury(me, a, ev)
        if a_kills:
            bury(foe, b, ev)
    if dmg:
        foe.life -= dmg
        ev.append({"k": "attack", "who": me.name, "dmg": dmg, "life": max(foe.life, 0),
                   "n": len(attackers) - blocked})
    elif blocked:
        ev.append({"k": "blocks", "who": foe.name, "n": blocked})


def play_game(a, b, rng, gid):
    log = []
    turn = 1
    while turn <= 24 and a.life > 0 and b.life > 0:
        for me, foe in ((a, b), (b, a)):
            for e in play_turn(me, foe):
                e["t"] = turn
                log.append(e)
            if foe.life <= 0:
                break
        turn += 1
    if a.life <= 0 and b.life > 0:
        winner, why = b, "life"
    elif b.life <= 0 and a.life > 0:
        winner, why = a, "life"
    else:
        winner, why = (a if a.life >= b.life else b), "clock"
    return {"id": gid, "winner": winner.name, "why": why,
            "a": {"name": a.name, "pair": a.pair, "world": a.world["code"], "life": max(a.life, 0)},
            "b": {"name": b.name, "pair": b.pair, "world": b.world["code"], "life": max(b.life, 0)},
            "turns": min(turn, 24), "log": log}


# --------------------------------------------------------------- talking
LINES = {
    "land": ["{w} makes a land drop. Number {n}.", "Land {n} for {w}. Slow and steady.",
             "{w} plays land {n} and sets the pace."],
    "creature": ["{c} enters for {w}. {pt} on the table.", "{w} casts {c}. That is a {pt}.",
                 "Here comes {c} for {w}. The board grows."],
    "remove": ["{c} answers {t}. That is clean removal from {w}.", "{w} points {c} at {t}. Gone.",
               "Big trade: {c} kills {t}."],
    "burn": ["{w} fires off {c} for {dmg}.", "{c} burns for {dmg}."],
    "bounce": ["{c} sends {t} back to hand.", "{w} bounces {t} with {c}."],
    "counter": ["{w} counters {t} with {c}.", "{c} says no to {t}."],
    "utility": ["{w} casts {c}.", "{c} resolves for {w}."],
    "draw": ["{c} refills the hand for {w}.", "{w} casts {c} and draws {n}."],
    "pump": ["{c} suits up {t}. That is a bigger threat now.", "{w} puts {c} on {t}. Careful."],
    "attack": ["{w} attacks with {n} and hits for {dmg}! Life down to {life}.",
               "Combat: {w} sends {n} in. {dmg} damage, {life} life left for the other side.",
               "{w} turns the team sideways. {dmg} damage!"],
    "blocks": ["{w} blocks with {n} creatures. No damage gets through.",
               "{w} throws blockers in the way. {n} on defence."],
    "die": ["{c} dies. {w} loses a body.", "{c} goes to the graveyard.", "And {c} is gone."],
    "win": ["That is the game. {w} takes it.", "{w} wins it!", "It is over. {w} with the win."],
}
COLOUR = [
    "Look at the curve. Two one-drops and a set. That is how you build.",
    "Removal wins this format. I have said it all day.",
    "You cannot beat a deck that draws this well. Nobody can.",
    "That was a topdeck. Pure luck, and I love it.",
    "Cards in hand: that is the real score.",
    "This is why you do not keep a one-land hand.",
]
SPICE = ["Oh, that is spicy.", "Are you serious?", "That is a punt.", "He did not read the card.",
         "Textbook.", "Unbelievable.", "That is the whole game right there."]
_used_spice = set()
_used_colour = set()


def _number(text):
    """Fix '1 attackers' / '1 creatures' after the template is filled in."""
    return (text.replace(" 1 attackers", " 1 attacker")
                .replace(" 1 creatures", " 1 creature")
                .replace(" 1 blockers", " 1 blocker"))


def talk(match, rng, sets_by_code):
    a, b = match["a"], match["b"]
    script = []
    voice = 0
    lives = {a["name"]: 20, b["name"]: 20}
    boards = {a["name"]: 0, b["name"]: 0}
    used_by_kind = {}

    def say(text, sfx="", big=False, who=None, ev=None):
        nonlocal voice
        text = _number(text)
        name = who or CAST[voice % 2]
        voice += 1
        row = {"who": name, "t": len(script), "text": text, "sfx": sfx, "big": big,
               "life": [max(lives[a["name"]], 0), max(lives[b["name"]], 0)],
               "board": [max(boards[a["name"]], 0), max(boards[b["name"]], 0)]}
        if ev:
            row["ev"] = {"k": ev["k"], "who": ev["who"], "card": ev.get("card", ""),
                          "img": ev.get("img", ""), "target": ev.get("target", ""),
                          "timg": ev.get("timg", ""), "dmg": ev.get("dmg", 0)}
        script.append(row)

    def pick(pool, used=None):
        """One rng.choice call, then a fixed alternate if that text was just used."""
        choice = rng.choice(pool)
        if used is not None and len(pool) > 1:
            if choice in used:
                i = pool.index(choice)
                for step in range(1, len(pool)):
                    alt = pool[(i + step) % len(pool)]
                    if alt not in used:
                        choice = alt
                        break
            used.add(choice)
            if len(used) >= len(pool):
                used.clear()
        return choice

    def other(n):
        return b["name"] if n == a["name"] else a["name"]

    rnd = match.get("round", 1)
    stage = {"SF": "the semi-final", "F": "the final"}.get(rnd, "round %s" % rnd)
    say("Welcome to War of the Worlds. I am %s." % PLAY, "crowd", True, "Marta")
    say("And I am %s. %s brings %s against %s with %s. This is %s, best of three."
        % (COLOR, a["name"], sets_by_code[a["world"]]["set"], b["name"],
           sets_by_code[b["world"]]["set"], stage), "", True, "Chad")
    veto = match.get("veto") or {}
    if veto:
        say("First the vetoes. %s bans the %s pack of %s."
            % (a["name"], NAME[veto["a"]], b["name"]), "zap")
        say("And %s bans the %s pack of %s. Both decks are locked."
            % (b["name"], NAME[veto["b"]], a["name"]), "zap")

    for gi, game in enumerate(match.get("games") or []):
        say("Game %d. %s on %s, %s on %s."
            % (gi + 1, game["a"]["name"], game["a"]["pair"], game["b"]["name"], game["b"]["pair"]),
            "", True, "Marta")
        last_turn = 0
        for e in game["log"]:
            if e["t"] != last_turn:
                last_turn = e["t"]
                if e["t"] in (1, 3, 6, 9, 12):
                    say("Turn %d." % e["t"], "")
            if e["k"] == "attack":
                lives[other(e["who"])] = e.get("life", 0)
            elif e["k"] == "burn":
                if not e.get("target"):
                    lives[other(e["who"])] -= e.get("dmg", 0)
            elif e["k"] == "utility":
                lives[e["who"]] += e.get("gain", 0)
            elif e["k"] == "creature":
                boards[e["who"]] += 1
            elif e["k"] == "die":
                boards[e["who"]] -= 1
            elif e["k"] in ("remove", "bounce"):
                boards[other(e["who"])] -= 1
            pool = LINES.get(e["k"]) or []
            if not pool:
                continue
            text = pick(pool, used_by_kind.setdefault(e["k"], set())).format(
                w=e["who"], c=e.get("card", ""), t=e.get("target", ""),
                n=e.get("n", 1), dmg=e.get("dmg", 0), life=e.get("life", 0), pt=e.get("pt", ""))
            sfx = {"attack": "hit", "remove": "zap", "creature": "cast", "die": "crack",
                   "burn": "zap", "pump": "cast", "draw": "draw"}.get(e["k"], "")
            say(text, sfx, e["k"] in ("attack", "remove"), ev=e)
            if rng.random() < 0.16:
                say(pick(SPICE, _used_spice) + " " + pick(COLOUR, _used_colour), "")
        won = game["winner"]
        score_now = (sum(1 for g in match["games"][:gi + 1] if g["winner"] == a["name"]),
                     sum(1 for g in match["games"][:gi + 1] if g["winner"] == b["name"]))
        decided = max(score_now) == 2
        if decided:
            win_line = "That is lethal! %s takes the game, and the match!" % won
        else:
            win_line = LINES["win"][1 if gi % 2 == 0 else 2].format(w=won)
        say(win_line, "win", True, "Marta" if rng.random() < 0.5 else "Chad")
        say("Game %d goes to %s. Final life: %s %d, %s %d."
            % (gi + 1, won, game["a"]["name"], game["a"]["life"],
               game["b"]["name"], game["b"]["life"]), "", False, "Chad")
        lives = {a["name"]: 20, b["name"]: 20}
        boards = {a["name"]: 0, b["name"]: 0}

    w_games = match["score"][0] if match["winner"] == a["name"] else match["score"][1]
    l_games = match["score"][1] if match["winner"] == a["name"] else match["score"][0]
    say("The match goes to %s, %d games to %d." % (match["winner"], w_games, l_games), "win", True, "Marta")
    say(rng.choice(["That is how you play a best of three.", "See you in the next round.",
                    "Somebody call a judge. That was a beating."]), "", False, "Chad")
    return script


# ------------------------------------------------------------- the Swiss
def pick_pair(world, banned, rng, prefer=None):
    """Best pair that does not use a banned colour."""
    for p in world["pairs"]:
        if banned and banned in p["key"]:
            continue
        if prefer and p["key"] == prefer:
            continue
        return p["key"]
    return world["pairs"][0]["key"]


def _strongest_ban(opponent_world, prev=None):
    """Colour of the opponent to veto: strongest pack not vetoed before."""
    cands = [c for c in COLORS if c != prev]
    return max(cands, key=lambda c: opponent_world["packs"][c]["stats"]["power"])


def play_series(wa, wb, rng, mid, round_no, seed):
    """Bo3: game 1 has no veto, game 2 uses veto 1, game 3 uses veto 2.

    A player cannot veto the same colour twice in the same match.  The veto
    applies only to its game.  The loser may change pair for the next game."""
    games, score = [], [0, 0]
    prev_pair_a = prev_pair_b = None
    last_winner = None
    veto_a_prev = veto_b_prev = None
    veto_used = {"a": None, "b": None}
    for gi in range(3):
        if gi == 0:
            veto = {}
            pa = pick_pair(wa, None, rng)
            pb = pick_pair(wb, None, rng)
        else:
            # A vetoes a colour of B; B vetoes a colour of A.
            ban_a = _strongest_ban(wb, veto_a_prev)  # A's veto (banned from B)
            ban_b = _strongest_ban(wa, veto_b_prev)  # B's veto (banned from A)
            veto_a_prev, veto_b_prev = ban_a, ban_b
            veto = {"a": ban_a, "b": ban_b}
            prefer_a = prev_pair_a if last_winner == "a" else None
            prefer_b = prev_pair_b if last_winner == "b" else None
            pa = pick_pair(wa, ban_b, rng, prefer=prefer_a)
            pb = pick_pair(wb, ban_a, rng, prefer=prefer_b)
        veto_used = veto
        A = Side(wa, pa, wa["player"], seed + mid * 13 + gi * 101)
        B = Side(wb, pb, wb["player"], seed + mid * 29 + gi * 211)
        g = play_game(A, B, rng, "%d.%d" % (mid, gi + 1))
        g["round"] = round_no
        g["veto"] = veto
        games.append(g)
        if g["winner"] == wa["player"]:
            score[0] += 1
            last_winner = "a"
        else:
            score[1] += 1
            last_winner = "b"
        prev_pair_a, prev_pair_b = pa, pb
        if max(score) == 2:
            break
    winner = wa["player"] if score[0] > score[1] else wb["player"]
    m = {"id": mid, "round": round_no, "winner": winner, "score": score,
         "a": {"name": wa["player"], "world": wa["code"], "pair": games[0]["a"]["pair"],
               "life": games[-1]["a"]["life"]},
         "b": {"name": wb["player"], "world": wb["code"], "pair": games[0]["b"]["pair"],
               "life": games[-1]["b"]["life"]},
         "veto": veto_used, "games": games}
    return m




def main():
    seed = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--seed=")), 7)
    rng = random.Random(seed)
    _used_spice.clear()
    _used_colour.clear()
    data = json.load(open(SRC, encoding="utf-8"))
    worlds = {w["code"]: w for w in data["sets"]}
    order = [w["code"] for w in data["sets"]]

    rng.shuffle(order)
    ngroups = 12
    groups = [[] for _ in range(ngroups)]
    for i, code in enumerate(order):
        groups[i % ngroups].append(code)

    score = {code: 0.0 for code in order}
    losses = {code: 0 for code in order}
    life_total = {code: 0 for code in order}
    faced = {code: set() for code in order}
    matches = []
    mid = 1
    group_matches = {g: [] for g in range(ngroups)}

    for gi, grp in enumerate(groups):
        for a in range(len(grp)):
            for b in range(a + 1, len(grp)):
                x, y = grp[a], grp[b]
                m = play_series(worlds[x], worlds[y], rng, mid, "G%d" % (gi + 1), seed)
                m["script"] = talk(m, rng, worlds)
                m["group"] = gi + 1
                matches.append(m)
                group_matches[gi].append(mid)
                faced[x].add(y)
                faced[y].add(x)
                if m["winner"] == worlds[x]["player"]:
                    score[x] += 3
                    losses[y] += 1
                else:
                    score[y] += 3
                    losses[x] += 1
                for g in m["games"]:
                    life_total[x] += g["a"]["life"]
                    life_total[y] += g["b"]["life"]
                mid += 1

    group_standings = []
    tops = []
    seconds = []
    for gi, grp in enumerate(groups):
        st = sorted(grp, key=lambda c: (-score[c], losses[c], -life_total[c], -worlds[c]["power"]))
        group_standings.append({"group": gi + 1, "codes": st, "points": {c: score[c] for c in st},
                               "losses": {c: losses[c] for c in st}, "life": {c: life_total[c] for c in st}})
        tops.append(st[0])
        seconds.append(st[1])

    seconds_sorted = sorted(seconds, key=lambda c: (-score[c], losses[c], -life_total[c], -worlds[c]["power"]))
    best_seconds = seconds_sorted[:4]
    qualified = tops + best_seconds

    # playoffs: octavos (8 matches), then quarters, semis, final
    # seeding: 1A vs 4D, 2A vs 3D, ... simple 1..16 vs 16..1
    r16_pairs = []
    nq = len(qualified)
    for i in range(nq // 2):
        r16_pairs.append((qualified[i], qualified[nq - 1 - i]))

    def run_stage(pairs, round_label):
        nonlocal mid
        out_codes = []
        stage_matches = []
        for x, y in pairs:
            m = play_series(worlds[x], worlds[y], rng, mid, round_label, seed)
            m["script"] = talk(m, rng, worlds)
            matches.append(m)
            stage_matches.append(mid)
            mid += 1
            codes_map = {worlds[c]["player"]: c for c in order}
            wcode = codes_map[m["winner"]]
            out_codes.append(wcode)
        return out_codes, stage_matches

    r16_codes, r16_ids = run_stage(r16_pairs, "R16")
    qf_pairs = [(r16_codes[i], r16_codes[i + 1]) for i in range(0, len(r16_codes), 2)]
    qf_codes, qf_ids = run_stage(qf_pairs, "QF")
    sf_pairs = [(qf_codes[i], qf_codes[i + 1]) for i in range(0, len(qf_codes), 2)]
    sf_codes, sf_ids = run_stage(sf_pairs, "SF")
    final_pairs = [(sf_codes[0], sf_codes[1])]
    final_codes, final_ids = run_stage(final_pairs, "F")
    champion = worlds[final_codes[0]]["player"]

    cards = {}
    for w in data["sets"]:
        for col in COLORS:
            for c in w["packs"][col]["creatures"] + w["packs"][col]["spells"]:
                cards[c["name"]] = c["img"]

    table = sorted(order, key=lambda c: (-score[c], losses[c], -life_total[c], -worlds[c]["power"]))
    standings = [{"code": c, "player": worlds[c]["player"], "set": worlds[c]["set"],
                  "points": score[c], "power": worlds[c]["power"],
                  "group": next(gi + 1 for gi, grp in enumerate(groups) if c in grp)} for c in table]

    out = {
        "seed": seed,
        "format": "War of the Worlds: %d Herald sets, 12 groups of 4, group winners plus 4 best runners-up (16) to round of 16, quarter-finals, semi-finals and final, Bo3 with one veto each" % len(order),
        "cast": {"play": PLAY, "colour": COLOR},
        "worlds": [{"code": c, "set": worlds[c]["set"], "player": worlds[c]["player"],
                    "tagline": worlds[c]["tagline"], "avatar": worlds[c]["avatar"],
                    "portrait": worlds[c].get("portrait", ""), "power": worlds[c]["power"],
                    "best_pair": worlds[c]["pairs"][0]["key"], "legal": worlds[c]["legal"],
                    "banter": BANTER.get(c, [])} for c in order],
        "groups": group_standings,
        "rounds": [{"n": "G%d" % (gi + 1), "matches": group_matches[gi]} for gi in range(ngroups)],
        "matches": matches,
        "standings": standings,
        "playoffs": {"r16": r16_ids, "qf": qf_ids, "semis": sf_ids, "final": final_ids},
        "champion": champion,
        "cards": cards,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("matches", len(matches), "games", sum(len(m["games"]) for m in matches))
    for s in standings:
        print(" %-4s %-4s %-24s pts %.0f grp %d" % (s["code"], s["points"], s["player"], s["points"], s["group"]))
    print("champion:", champion)


if __name__ == "__main__":
    main()
