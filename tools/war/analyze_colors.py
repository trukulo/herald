# -*- coding: utf-8 -*-
"""Analisis de colores y parejas a partir de un lote de torneos smart."""
import argparse
import collections
import json
import os
import sys

COLORS = ["W", "U", "B", "R", "G"]
COLOR_NAME = {"W": "Blanco", "U": "Azul", "B": "Negro", "R": "Rojo", "G": "Verde"}
COLOUR_RATE = {"W": 0.497, "U": 0.397, "B": 0.510, "R": 0.545, "G": 0.498}


def pct(x, n):
    return (100.0 * x / n) if n else 0.0


def fmt_pct(x, n):
    return "%.1f%%" % pct(x, n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default=r"C:/Users/Usuario/AppData/Local/Temp/lote1000_smart.json")
    ap.add_argument("--worlds", default="data/war/worlds.json")
    ap.add_argument("--out", default="effectcraft/war/color_study_smart.md")
    a = ap.parse_args()

    with open(a.input, encoding="utf-8") as f:
        data = json.load(f)
    tournaments = data["tournaments"]

    worlds = json.load(open(a.worlds, encoding="utf-8"))
    wmap = {w["code"]: w for w in worlds["worlds"]}

    # aggregates
    pair_stats = collections.defaultdict(lambda: {
        "games": 0, "wins": 0, "losses": 0,
        "first_games": 0, "first_wins": 0,
        "turns": 0,
        "life_win": 0, "life_win_n": 0,
        "life_loss": 0, "life_loss_n": 0,
        "as_a": 0, "wins_as_a": 0,
        "as_b": 0, "wins_as_b": 0,
    })
    color_stats = collections.defaultdict(lambda: {
        "games": 0, "wins": 0, "losses": 0,
        "first_games": 0, "first_wins": 0,
        "turns": 0,
    })
    oriented = collections.defaultdict(lambda: {"games": 0, "wins": 0})  # (pa,pb) oriented A vs B
    world_pair_stats = collections.defaultdict(lambda: collections.defaultdict(lambda: {"games": 0, "wins": 0}))
    world_color_stats = collections.defaultdict(lambda: collections.defaultdict(lambda: {"games": 0, "wins": 0}))
    ban_events = []  # list of dicts
    ban_counts = collections.Counter()
    postban_pair_stats = collections.defaultdict(lambda: {"games": 0, "wins": 0})
    candidate_sum = collections.defaultdict(lambda: {"score_sum": 0.0, "n": 0})
    candidate_chosen = collections.Counter()
    candidate_min_match = 0
    candidate_total = 0
    candidate_margin_sum = 0.0

    total_games = 0
    total_first_wins = 0
    total_games_first = 0

    for t in tournaments:
        for m in t["matches"]:
            x = m["x"]
            y = m["y"]
            gmap = {g["n"]: g for g in m["games"]}
            pending = {}
            audit_entries = m["audit"] if m.get("audit") else [{"game": g["n"]} for g in m["games"]]
            for entry in audit_entries:
                if isinstance(entry, dict) and entry.get("type") == "veto":
                    player = entry["player"]
                    chosen = entry["chosen"]
                    pending[player] = chosen
                    ban_counts[chosen] += 1
                    cands = entry["candidates"]
                    maxc = max(cands, key=lambda c: c["score"])
                    chosen_cand = next(c for c in cands if c["color"] == chosen)
                    candidate_total += 1
                    minc = min(cands, key=lambda c: c["score"])
                    if chosen == minc["color"]:
                        candidate_min_match += 1
                    candidate_margin_sum += (maxc["score"] - chosen_cand["score"])
                    for c in cands:
                        candidate_sum[c["color"]]["score_sum"] += c["score"]
                        candidate_sum[c["color"]]["n"] += 1
                    candidate_chosen[chosen] += 1
                else:
                    gn = entry.get("game")
                    game = gmap.get(gn)
                    if game is None:
                        continue
                    pa = game["pa"]
                    pb = game["pb"]
                    winner = game["winner"]
                    first = game["first"]
                    firstWon = game["firstWon"]
                    turns = game["turns"]
                    aLife = game["aLife"]
                    bLife = game["bLife"]

                    total_games += 1

                    # pair appearances
                    for p, side in ((pa, "a"), (pb, "b")):
                        st = pair_stats[p]
                        st["games"] += 1
                        st["turns"] += turns
                        if side == "a":
                            st["as_a"] += 1
                            if winner == "a":
                                st["wins_as_a"] += 1
                        else:
                            st["as_b"] += 1
                            if winner == "b":
                                st["wins_as_b"] += 1
                        if (side == "a" and winner == "a") or (side == "b" and winner == "b"):
                            st["wins"] += 1
                        else:
                            st["losses"] += 1

                    # color appearances
                    for c in pa:
                        cs = color_stats[c]
                        cs["games"] += 1
                        cs["turns"] += turns
                        if winner == "a":
                            cs["wins"] += 1
                        else:
                            cs["losses"] += 1
                    for c in pb:
                        cs = color_stats[c]
                        cs["games"] += 1
                        cs["turns"] += turns
                        if winner == "b":
                            cs["wins"] += 1
                        else:
                            cs["losses"] += 1

                    # oriented matchup
                    oriented[(pa, pb)]["games"] += 1
                    if winner == "a":
                        oriented[(pa, pb)]["wins"] += 1

                    # life aggregates by winning/losing pair
                    if winner == "a":
                        wp, lp = pa, pb
                        wlife, llife = aLife, bLife
                    else:
                        wp, lp = pb, pa
                        wlife, llife = bLife, aLife
                    pair_stats[wp]["life_win"] += wlife
                    pair_stats[wp]["life_win_n"] += 1
                    pair_stats[lp]["life_loss"] += llife
                    pair_stats[lp]["life_loss_n"] += 1

                    # first player
                    first_pair = pa if first == "a" else pb
                    pair_stats[first_pair]["first_games"] += 1
                    if firstWon:
                        pair_stats[first_pair]["first_wins"] += 1
                    for c in first_pair:
                        color_stats[c]["first_games"] += 1
                        if firstWon:
                            color_stats[c]["first_wins"] += 1
                    total_games_first += 1
                    if firstWon:
                        total_first_wins += 1

                    # world attribution
                    world_pair_stats[x][pa]["games"] += 1
                    if winner == "a":
                        world_pair_stats[x][pa]["wins"] += 1
                    world_pair_stats[y][pb]["games"] += 1
                    if winner == "b":
                        world_pair_stats[y][pb]["wins"] += 1
                    for c in pa:
                        world_color_stats[x][c]["games"] += 1
                        if winner == "a":
                            world_color_stats[x][c]["wins"] += 1
                    for c in pb:
                        world_color_stats[y][c]["games"] += 1
                        if winner == "b":
                            world_color_stats[y][c]["wins"] += 1

                    # veto linkage: pending bans from previous veto entries
                    for player_code, banned in list(pending.items()):
                        if player_code == x:
                            side_pair = pa
                            won = (winner == "a")
                        elif player_code == y:
                            side_pair = pb
                            won = (winner == "b")
                        else:
                            continue
                        ban_events.append({
                            "player": player_code,
                            "banned": banned,
                            "pair": side_pair,
                            "won": won,
                            "game": gn,
                        })
                        postban_pair_stats[side_pair]["games"] += 1
                        if won:
                            postban_pair_stats[side_pair]["wins"] += 1
                    pending.clear()

    # derived lists
    pairs_sorted = sorted(pair_stats.keys())
    # ensure all 10 pairs present (some may be missing)
    all_pairs = sorted(set([g["pa"] for t in tournaments for m in t["matches"] for g in m["games"]] +
                           [g["pb"] for t in tournaments for m in t["matches"] for g in m["games"]]))

    # write markdown
    lines = []
    lines.append("# Estudio de colores y combinaciones — 1000 torneos (smart)")
    lines.append("")
    lines.append("Fuente: `%s` (semillas %d-%d, %d torneos, %d partidos/series, %d juegos)." % (
        a.input, data["seeds"][0], data["seeds"][-1], len(tournaments),
        sum(len(t["matches"]) for t in tournaments), total_games))
    lines.append("")
    lines.append("Leyenda de colores: W=Blanco, U=Azul, B=Negro, R=Rojo, G=Verde. Las parejas son combinaciones de dos colores (ej. WR = Blanco+Rojo).")
    lines.append("")

    # 1. Color individual
    lines.append("## 1. Importancia de cada color (juegos)")
    lines.append("")
    lines.append("| Color | Nombre | Partidas jugadas | Victorias | Derrotas | Win rate | Partidas como primero | Win rate del primero | Turnos medios |")
    lines.append("|---|---|---:|---:|---:|---:|---:|---:|---:|")
    for c in COLORS:
        st = color_stats[c]
        lines.append("| %s | %s | %d | %d | %d | %s | %d | %s | %.2f |" % (
            c, COLOR_NAME[c], st["games"], st["wins"], st["losses"],
            fmt_pct(st["wins"], st["games"]), st["first_games"],
            fmt_pct(st["first_wins"], st["first_games"]),
            st["turns"] / st["games"] if st["games"] else 0.0))
    lines.append("")
    # total color appearances
    total_color_app = sum(color_stats[c]["games"] for c in COLORS)
    lines.append("Apariciones totales de colores (cada pareja tiene 2 colores y hay 2 jugadores por juego): %d (4 por juego x %d juegos)." % (total_color_app, total_games))
    lines.append("")

    # 2. Prior vs simulado
    lines.append("## 2. Tasa previa (COLOUR_RATE) vs tasa simulada")
    lines.append("")
    lines.append("| Color | Tasa previa | Win rate simulado | Diferencia (pp) |")
    lines.append("|---|---:|---:|---:|")
    for c in COLORS:
        st = color_stats[c]
        sim = pct(st["wins"], st["games"])
        prior = COLOUR_RATE[c] * 100.0
        lines.append("| %s | %.1f%% | %.1f%% | %+.1f |" % (c, prior, sim, sim - prior))
    lines.append("")

    # 3. Pairs
    lines.append("## 3. Combinaciones de dos colores (parejas)")
    lines.append("")
    lines.append("| Pareja | Partidas | Victorias | Derrotas | Win rate | Como jugador A | Win A | Como jugador B | Win B | Primero | Win primero | Turnos medios | Vida media del ganador |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for p in sorted(all_pairs):
        st = pair_stats[p]
        lines.append("| %s | %d | %d | %d | %s | %d | %s | %d | %s | %d | %s | %.2f | %.2f |" % (
            p, st["games"], st["wins"], st["losses"], fmt_pct(st["wins"], st["games"]),
            st["as_a"], fmt_pct(st["wins_as_a"], st["as_a"]),
            st["as_b"], fmt_pct(st["wins_as_b"], st["as_b"]),
            st["first_games"], fmt_pct(st["first_wins"], st["first_games"]),
            st["turns"] / st["games"] if st["games"] else 0.0,
            st["life_win"] / st["life_win_n"] if st["life_win_n"] else 0.0))
    lines.append("")

    # 4. Synergy
    lines.append("## 4. Sinergia de color (lift de la pareja sobre la media de sus colores)")
    lines.append("")
    lines.append("Lift = win rate de la pareja - media de los win rates de los dos colores que la forman. Positivo = sinergia; negativo = anti-sinergia.")
    lines.append("")
    lines.append("| Pareja | Win rate pareja | Media de colores | Lift (pp) |")
    lines.append("|---|---:|---:|---:|")
    color_wr = {c: pct(color_stats[c]["wins"], color_stats[c]["games"]) for c in COLORS}
    for p in sorted(all_pairs):
        st = pair_stats[p]
        wr = pct(st["wins"], st["games"])
        base = (color_wr[p[0]] + color_wr[p[1]]) / 2.0
        lines.append("| %s | %.1f%% | %.1f%% | %+.1f |" % (p, wr, base, wr - base))
    lines.append("")

    # 5. Matchup matrix
    lines.append("## 5. Enfrentamientos directos entre parejas (win rate de la fila)")
    lines.append("")
    header = "| vs | " + " | ".join(all_pairs) + " |"
    lines.append(header)
    lines.append("|---|" + "---:|" * len(all_pairs))
    for p in all_pairs:
        row = ["%s" % p]
        for q in all_pairs:
            if p == q:
                row.append("50.0%")
                continue
            g1 = oriented[(p, q)]
            g2 = oriented[(q, p)]
            total = g1["games"] + g2["games"]
            if total == 0:
                row.append("-")
                continue
            wins_p = g1["wins"] + (g2["games"] - g2["wins"])
            row.append("%.1f%%" % pct(wins_p, total))
        lines.append("| " + " | ".join(row) + " |")
    lines.append("")
    lines.append("Número de juegos por enfrentamiento (fila vs columna):")
    lines.append("")
    lines.append(header)
    lines.append("|---|" + "---:|" * len(all_pairs))
    for p in all_pairs:
        row = ["%s" % p]
        for q in all_pairs:
            if p == q:
                g = oriented[(p, p)]["games"]
                row.append(str(g))
                continue
            g1 = oriented[(p, q)]
            g2 = oriented[(q, p)]
            row.append(str(g1["games"] + g2["games"]))
        lines.append("| " + " | ".join(row) + " |")
    lines.append("")

    # 6. First player
    lines.append("## 6. Ventaja de empezar (primer jugador)")
    lines.append("")
    lines.append("Gana el que empieza: %d de %d juegos (%.1f%%)." % (total_first_wins, total_games_first, pct(total_first_wins, total_games_first)))
    lines.append("")
    lines.append("| Pareja del primero | Partidas | Victorias del primero | Win rate |")
    lines.append("|---|---:|---:|---:|")
    for p in sorted(all_pairs):
        st = pair_stats[p]
        if st["first_games"] == 0:
            continue
        lines.append("| %s | %d | %d | %s |" % (p, st["first_games"], st["first_wins"], fmt_pct(st["first_wins"], st["first_games"])))
    lines.append("")

    # 7. Veto
    lines.append("## 7. Veto de color (juegos 2 y 3)")
    lines.append("")
    total_bans = sum(ban_counts.values())
    lines.append("Baneos totales: %d (2 por serie que llega a juego 2; 2 mas si hay juego 3)." % total_bans)
    lines.append("")
    lines.append("| Color baneado | Baneos | % de baneos | Win rate de la pareja resultante (del que banea) |")
    lines.append("|---|---:|---:|---:|")
    # post-ban win rate by banned color
    ban_color_post = collections.defaultdict(lambda: {"games": 0, "wins": 0})
    for ev in ban_events:
        ban_color_post[ev["banned"]]["games"] += 1
        if ev["won"]:
            ban_color_post[ev["banned"]]["wins"] += 1
    for c in COLORS:
        st = ban_color_post[c]
        lines.append("| %s | %d | %s | %s |" % (
            c, ban_counts[c], fmt_pct(ban_counts[c], total_bans),
            fmt_pct(st["wins"], st["games"])))
    lines.append("")
    lines.append("Parejas resultantes tras el veto (juego 2 o 3):")
    lines.append("")
    lines.append("| Pareja | Partidas | Victorias del jugador que la usa | Win rate |")
    lines.append("|---|---:|---:|---:|")
    for p in sorted(all_pairs):
        st = postban_pair_stats[p]
        if st["games"] == 0:
            continue
        lines.append("| %s | %d | %d | %s |" % (p, st["games"], st["wins"], fmt_pct(st["wins"], st["games"])))
    lines.append("")

    # candidate analysis
    lines.append("### 7.1 Decision del veto (modo smart)")
    lines.append("")
    lines.append("En modo smart, cada jugador elige el color a banear segun una tabla de enfrentamientos (pair_matchups.json).")
    lines.append("")
    lines.append("El color elegido coincide con el de menor puntuacion esperada (el que deja al rival mas debil) en %d de %d vetos (%.1f%%)." % (
        candidate_min_match, candidate_total, pct(candidate_min_match, candidate_total)))
    lines.append("Margen medio entre la mejor opcion y la elegida: %.3f puntos." % (candidate_margin_sum / candidate_total if candidate_total else 0.0))
    lines.append("")
    lines.append("| Color | Puntuacion media como candidato a banear | Veces elegido | % elegido |")
    lines.append("|---|---:|---:|---:|")
    for c in COLORS:
        cs = candidate_sum[c]
        avg = cs["score_sum"] / cs["n"] if cs["n"] else 0.0
        lines.append("| %s | %.3f | %d | %s |" % (c, avg, candidate_chosen[c], fmt_pct(candidate_chosen[c], candidate_total)))
    lines.append("")

    # 8. Worlds
    lines.append("## 8. Mundos y su mejor pareja")
    lines.append("")
    lines.append("| Mundo | Jugador | Poder | Mejor pareja declarada | Pareja mas usada (real) | Win rate de esa pareja (global) | Titulos en 1000 torneos |")
    lines.append("|---|---|---:|---|---|---:|---:|")
    # titles from data? compute from tournaments
    titles = collections.Counter()
    for t in tournaments:
        titles[t["championCode"]] += 1
    for code, w in wmap.items():
        # most used pair for this world
        wp = world_pair_stats[code]
        if wp:
            most = max(wp.items(), key=lambda kv: kv[1]["games"])
            most_pair = most[0]
            most_games = most[1]["games"]
            # global win rate of that pair
            gst = pair_stats[most_pair]
            gwr = pct(gst["wins"], gst["games"])
        else:
            most_pair = "-"
            gwr = 0.0
        lines.append("| %s | %s | %.2f | %s | %s (%d partidas) | %.1f%% | %d |" % (
            code, w["player"], w["power"], w.get("best_pair", "-"),
            most_pair, (world_pair_stats[code][most_pair]["games"] if most_pair in world_pair_stats[code] else 0),
            gwr, titles.get(code, 0)))
    lines.append("")

    # 9. World pair usage detail (top 3)
    lines.append("## 9. Uso de parejas por mundo (top 3 por partidas)")
    lines.append("")
    for code, w in wmap.items():
        wp = world_pair_stats[code]
        if not wp:
            continue
        top = sorted(wp.items(), key=lambda kv: -kv[1]["games"])[:3]
        parts = []
        for p, st in top:
            parts.append("%s: %d partidas, %.1f%% win" % (p, st["games"], pct(st["wins"], st["games"])))
        lines.append("- **%s (%s)**: %s" % (code, w["player"], "; ".join(parts)))
    lines.append("")

    # 11. Win rate por color y por set
    lines.append("## 11. Win rate por color y por set (mundo)")
    lines.append("")
    lines.append("Win rate del mundo cuando juega una pareja que contiene ese color. Entre parentesis: apariciones del color en ese mundo.")
    lines.append("")
    lines.append("| Mundo | Jugador | W | U | B | R | G |")
    lines.append("|---|---|---:|---:|---:|---:|---:|")
    for code, w in wmap.items():
        cells = [code, w["player"]]
        for c in COLORS:
            st = world_color_stats[code][c]
            cells.append("%.1f%% (%d)" % (pct(st["wins"], st["games"]), st["games"]))
        lines.append("| " + " | ".join(cells) + " |")
    # global row
    gcells = ["GLOBAL", "-"]
    for c in COLORS:
        st = color_stats[c]
        gcells.append("%.1f%% (%d)" % (pct(st["wins"], st["games"]), st["games"]))
    lines.append("| " + " | ".join(gcells) + " |")
    lines.append("")

    # 10. Conclusions
    lines.append("## 10. Hallazgos principales")
    lines.append("")
    # top colors
    sorted_colors = sorted(COLORS, key=lambda c: -pct(color_stats[c]["wins"], color_stats[c]["games"]))
    lines.append("- Color mas fuerte: **%s** (%.1f%% de victorias en %d apariciones). Color mas debil: **%s** (%.1f%%)." % (
        sorted_colors[0], pct(color_stats[sorted_colors[0]]["wins"], color_stats[sorted_colors[0]]["games"]),
        color_stats[sorted_colors[0]]["games"],
        sorted_colors[-1], pct(color_stats[sorted_colors[-1]]["wins"], color_stats[sorted_colors[-1]]["games"])))
    top_pair = max(all_pairs, key=lambda p: pct(pair_stats[p]["wins"], pair_stats[p]["games"]))
    # require min games
    eligible = [p for p in all_pairs if pair_stats[p]["games"] >= 1000]
    top_pair = max(eligible, key=lambda p: pct(pair_stats[p]["wins"], pair_stats[p]["games"])) if eligible else top_pair
    bot_pair = min(eligible, key=lambda p: pct(pair_stats[p]["wins"], pair_stats[p]["games"])) if eligible else all_pairs[0]
    lines.append("- Mejor pareja (min. 1000 partidas): **%s** (%.1f%%). Peor: **%s** (%.1f%%)." % (
        top_pair, pct(pair_stats[top_pair]["wins"], pair_stats[top_pair]["games"]),
        bot_pair, pct(pair_stats[bot_pair]["wins"], pair_stats[bot_pair]["games"])))
    lines.append("- Ventaja de empezar: %.1f%% (casi neutra, pero medible)." % pct(total_first_wins, total_games_first))
    # best ban
    if total_bans:
        best_ban = max(COLORS, key=lambda c: ban_color_post[c]["wins"] / ban_color_post[c]["games"] if ban_color_post[c]["games"] else 0)
        lines.append("- Color mas baneado: **%s** (%d baneos, %.1f%%). Color cuyo baneo da mayor win rate al que banea: **%s** (%.1f%%)." % (
            ban_counts.most_common(1)[0][0], ban_counts.most_common(1)[0][1],
            pct(ban_counts.most_common(1)[0][1], total_bans),
            best_ban, pct(ban_color_post[best_ban]["wins"], ban_color_post[best_ban]["games"])))
        lines.append("- El veto smart elige el color de menor puntuacion esperada en %.1f%% de los casos." % pct(candidate_min_match, candidate_total))
    else:
        lines.append("- Sin vetos (modo no-veto): no hay datos de baneo.")
    lines.append("")

    with open(a.out, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("written", a.out)


if __name__ == "__main__":
    main()
