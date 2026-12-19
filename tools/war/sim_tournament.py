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
        return pt(c["card"])[0] + c.get("pump", 0)

    def tough(self, c):
        return pt(c["card"])[1] + c.get("pump", 0) - c.get("dmg", 0)

    def best_creature(self):
        return max(self.board, key=lambda c: (self.power(c) + self.tough(c)), default=None)


def play_turn(me, foe):
    ev = []
    if me.lands < 12:
        me.lands += 1
        ev.append({"k": "land", "who": me.name, "n": me.lands})
    me.mana = me.lands
    me.draw()

    guard = 0
    while guard < 12:
        guard += 1
        castable = [c for c in me.hand if c["cmc"] <= me.mana]
        if not castable:
            break
        # 1. Remove the biggest threat if possible.
        removal = [c for c in castable if c["kind"] == "spell" and c["role"] in ("removal", "answer", "counter")]
        if removal and foe.board:
            c = min(removal, key=lambda x: x["cmc"])
            target = foe.best_creature()
            me.mana -= c["cmc"]
            me.hand.remove(c)
            foe.board.remove(target)
            ev.append({"k": "remove", "who": me.name, "card": c["name"], "img": c["img"],
                       "target": target["card"]["name"], "timg": target["card"]["img"]})
            continue
        # 2. Draw spells: more cards, more mana used.
        draws = [c for c in castable if c["kind"] == "spell" and c["role"] == "draw"]
        if draws:
            c = min(draws, key=lambda x: x["cmc"])
            me.mana -= c["cmc"]
            me.hand.remove(c)
            me.draw()
            me.draw()
            ev.append({"k": "draw", "who": me.name, "card": c["name"], "img": c["img"]})
            continue
        # 3. Creatures: best value, prefer spending more mana.
        creatures = [c for c in castable if c["kind"] == "creature"]
        if creatures:
            c = max(creatures, key=lambda x: (x["score"] + x["cmc"] * 0.35, x["cmc"]))
            me.mana -= c["cmc"]
            me.hand.remove(c)
            me.board.append({"card": c, "dmg": 0, "pump": 0})
            ev.append({"k": "creature", "who": me.name, "card": c["name"], "pt": c["pt"],
                       "img": c["img"]})
            continue
        # 4. Other useful spells (no dead pump without a creature).
        spells = [c for c in castable if c["kind"] == "spell" and (c["role"] not in ("aura", "trick") or me.board)]
        if spells:
            c = min(spells, key=lambda x: x["cmc"])
            me.mana -= c["cmc"]
            me.hand.remove(c)
            if c["role"] == "draw":
                me.draw()
                me.draw()
                ev.append({"k": "draw", "who": me.name, "card": c["name"], "img": c["img"]})
            elif c["role"] in ("aura", "trick"):
                tgt = me.best_creature()
                if tgt:
                    tgt["pump"] = tgt.get("pump", 0) + 2
                ev.append({"k": "pump", "who": me.name, "card": c["name"], "img": c["img"],
                           "target": (tgt or {}).get("card", {}).get("name", "")})
            elif c["role"] in ("removal", "counter"):
                if foe.board:
                    target = foe.best_creature()
                    foe.board.remove(target)
                    ev.append({"k": "remove", "who": me.name, "card": c["name"], "img": c["img"],
                               "target": target["card"]["name"], "timg": target["card"]["img"]})
                else:
                    foe.life -= 2
                    ev.append({"k": "burn", "who": me.name, "card": c["name"], "img": c["img"],
                               "dmg": 2})
            else:
                me.life += 2
                ev.append({"k": "utility", "who": me.name, "card": c["name"], "img": c["img"]})
            continue
        break

    attackers = list(me.board)
    if attackers:
        blocked = 0
        dmg = 0
        for a in attackers:
            ap, ah = me.power(a), me.tough(a)
            if foe.board:
                blk = max(foe.board, key=lambda b: (pt(b["card"])[1], pt(b["card"])[0]))
                bp, bh = foe.power(blk), foe.tough(blk)
                blocked += 1
                a["dmg"] += bp
                blk["dmg"] += ap
                if me.tough(a) <= 0 and a in me.board:
                    me.board.remove(a)
                    ev.append({"k": "die", "who": me.name, "card": a["card"]["name"],
                               "img": a["card"]["img"]})
                if foe.tough(blk) <= 0 and blk in foe.board:
                    foe.board.remove(blk)
                    ev.append({"k": "die", "who": foe.name, "card": blk["card"]["name"],
                               "img": blk["card"]["img"]})
            else:
                dmg += ap
        if dmg:
            foe.life -= dmg
            ev.append({"k": "attack", "who": me.name, "dmg": dmg, "life": max(foe.life, 0),
                       "n": len(attackers) - blocked})
        elif blocked:
            ev.append({"k": "blocks", "who": foe.name, "n": blocked})
    return ev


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
    "burn": ["{w} sends {c} at the face for two.", "{c} burns for two. No creature, no problem."],
    "draw": ["{c} refills the hand for {w}.", "{w} casts {c} and draws two more."],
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
                lives[other(e["who"])] -= e.get("dmg", 0)
            elif e["k"] == "utility":
                lives[e["who"]] += 2
            elif e["k"] == "creature":
                boards[e["who"]] += 1
            elif e["k"] == "die":
                boards[e["who"]] -= 1
            elif e["k"] in ("remove", "counter"):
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


def play_series(wa, wb, rng, mid, round_no, seed):
    """Bo3 with one veto each, then games. The loser may change pair."""
    ban_a = max(COLORS, key=lambda c: wa["packs"][c]["stats"]["power"])
    ban_b = max(COLORS, key=lambda c: wb["packs"][c]["stats"]["power"])
    pa = pick_pair(wa, ban_b, rng)
    pb = pick_pair(wb, ban_a, rng)
    games, score = [], [0, 0]
    for gi in range(3):
        A = Side(wa, pa, wa["player"], seed + mid * 13 + gi * 101)
        B = Side(wb, pb, wb["player"], seed + mid * 29 + gi * 211)
        g = play_game(A, B, rng, "%d.%d" % (mid, gi + 1))
        g["round"] = round_no
        games.append(g)
        if g["winner"] == wa["player"]:
            score[0] += 1
            pa = pick_pair(wa, ban_b, rng, prefer=pa)
            pb = pick_pair(wb, ban_a, rng)
        else:
            score[1] += 1
            pb = pick_pair(wb, ban_a, rng, prefer=pb)
            pa = pick_pair(wa, ban_b, rng)
        if max(score) == 2:
            break
    winner = wa["player"] if score[0] > score[1] else wb["player"]
    m = {"id": mid, "round": round_no, "winner": winner, "score": score,
         "a": {"name": wa["player"], "world": wa["code"], "pair": games[0]["a"]["pair"],
               "life": games[-1]["a"]["life"]},
         "b": {"name": wb["player"], "world": wb["code"], "pair": games[0]["b"]["pair"],
               "life": games[-1]["b"]["life"]},
         "veto": {"a": ban_a, "b": ban_b}, "games": games}
    return m


def main():
    seed = next((int(x.split("=")[1]) for x in sys.argv if x.startswith("--seed=")), 7)
    rng = random.Random(seed)
    _used_spice.clear()
    _used_colour.clear()
    data = json.load(open(SRC, encoding="utf-8"))
    worlds = {w["code"]: w for w in data["sets"]}
    order = [w["code"] for w in data["sets"]]

    score = {code: 0.0 for code in order}
    faced = {code: set() for code in order}
    matches, rounds_out = [], []
    mid = 1
    for rnd in range(1, 6):
        table = sorted(order, key=lambda c: (-score[c], rng.random()))
        free, pairs_out = list(table), []
        while len(free) > 1:
            x = free[0]
            foe = next((z for z in free[1:] if z not in faced[x]), free[1])
            free.remove(x)
            free.remove(foe)
            pairs_out.append((x, foe))
        mround = []
        for x, y in pairs_out:
            m = play_series(worlds[x], worlds[y], rng, mid, rnd, seed)
            m["script"] = talk(m, rng, worlds)
            matches.append(m)
            mround.append(mid)
            faced[x].add(y)
            faced[y].add(x)
            if m["winner"] == worlds[x]["player"]:
                score[x] += 3
            else:
                score[y] += 3
            mid += 1
        rounds_out.append({"n": rnd, "matches": mround})

    table = sorted(order, key=lambda c: (-score[c], -worlds[c]["power"]))
    top4 = table[:4]
    playoffs = []
    for x, y in ((top4[0], top4[3]), (top4[1], top4[2])):
        m = play_series(worlds[x], worlds[y], rng, mid, "SF", seed)
        m["script"] = talk(m, rng, worlds)
        matches.append(m)
        playoffs.append(mid)
        mid += 1
    sf = [m for m in matches if m.get("round") == "SF"]
    codes = {worlds[c]["player"]: c for c in order}
    x, y = codes[sf[0]["winner"]], codes[sf[1]["winner"]]
    m = play_series(worlds[x], worlds[y], rng, mid, "F", seed)
    m["script"] = talk(m, rng, worlds)
    matches.append(m)
    playoffs.append(mid)
    champion = m["winner"]

    cards = {}
    for w in data["sets"]:
        for col in COLORS:
            for c in w["packs"][col]["creatures"] + w["packs"][col]["spells"]:
                cards[c["name"]] = c["img"]

    standings = [{"code": c, "player": worlds[c]["player"], "set": worlds[c]["set"],
                  "points": score[c], "power": worlds[c]["power"]} for c in table]
    out = {
        "seed": seed,
        "format": "War of the Worlds: 12 Herald sets, Swiss of 5 rounds, top 8, quarter-finals, semi-finals and final, Bo3 with one veto each",
        "cast": {"play": PLAY, "colour": COLOR},
        "worlds": [{"code": c, "set": worlds[c]["set"], "player": worlds[c]["player"],
                    "tagline": worlds[c]["tagline"], "avatar": worlds[c]["avatar"],
                    "portrait": worlds[c].get("portrait", ""), "power": worlds[c]["power"],
                    "best_pair": worlds[c]["pairs"][0]["key"], "legal": worlds[c]["legal"],
                    "banter": BANTER.get(c, [])} for c in order],
        "rounds": rounds_out,
        "matches": matches,
        "standings": standings,
        "playoffs": {"semis": playoffs[:2], "final": playoffs[2]},
        "champion": champion,
        "cards": cards,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("matches", len(matches), "games", sum(len(m["games"]) for m in matches))
    for s in standings:
        print(" %-4s %-4s %-24s" % (s["code"], s["points"], s["player"]))
    print("champion:", champion)


if __name__ == "__main__":
    main()
