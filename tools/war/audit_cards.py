# -*- coding: utf-8 -*-
import argparse, json, os, re

COLL = "data/war/collections.json"

def txt(c): return (c.get("text") or c.get("oracle") or "").strip()

def flags(c):
    t = txt(c).lower()
    out = []
    if re.search(r"counter target", t): out.append("counter")
    if re.search(r"return .* to .* hand|bounce", t): out.append("bounce")
    if re.search(r"\{x\}", t) or "{X}" in txt(c): out.append("X")
    if re.search(r"costs? .* less|costs? \{", t): out.append("cost-red")
    if re.search(r"choose (one|two|three|both|up to)", t): out.append("modal")
    if re.search(r"whenever|when .* enters|at the beginning|trigger", t): out.append("trigger")
    if re.search(r"if |unless |as long as", t): out.append("conditional")
    if re.search(r"\{t\}:|activate", t): out.append("activated")
    if re.search(r"flash", t): out.append("flash")
    if re.search(r"surveil|scry", t): out.append("scry/surveil")
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="effectcraft/war/card_audit_eld_u.md")
    a = ap.parse_args()
    coll = json.load(open(COLL, encoding="utf-8"))
    lines = []
    lines.append("# Auditoria de cartas: eld y color U")
    lines.append("")
    lines.append("Heuristica sobre el texto de las cartas en `data/war/collections.json`. Marca rasgos que la IA actual suele no aprovechar: counters, bounce, triggers, condicionales, cost reduction, modos, X, habilidades activadas, flash.")
    lines.append("")

    # eld set: all colors
    lines.append("## Set eld (Throne of Eldraine) — todas las cartas")
    lines.append("")
    eld = next(s for s in coll["sets"] if s["code"] == "eld")
    for color, pack in eld["packs"].items():
        lines.append("### Color %s" % color)
        lines.append("")
        lines.append("| Tipo | Carta | Coste | P/T | Rasgos | Texto (resumen) |")
        lines.append("|---|---|---:|---|---|---|")
        for c in pack.get("creatures", []):
            f = flags(c)
            lines.append("| Criatura | %s | %s | %s | %s | %s |" % (
                c["name"], c.get("cmc", ""), c.get("pt", ""), ", ".join(f) if f else "-", txt(c)[:80].replace("|", "/")))
        for c in pack.get("spells", []):
            f = flags(c)
            lines.append("| Hechizo | %s | %s | %s | %s | %s |" % (
                c["name"], c.get("cmc", ""), "-", ", ".join(f) if f else "-", txt(c)[:80].replace("|", "/")))
        lines.append("")

    # blue color across sets
    lines.append("## Color U (Azul) en todos los sets")
    lines.append("")
    lines.append("| Set | Carta | Tipo | Coste | Rasgos | Texto (resumen) |")
    lines.append("|---|---|---|---:|---|---|")
    for s in coll["sets"]:
        pack = s["packs"].get("U")
        if not pack: continue
        for c in pack.get("creatures", []):
            f = flags(c)
            lines.append("| %s | %s | Criatura | %s | %s | %s |" % (
                s["code"], c["name"], c.get("cmc", ""), ", ".join(f) if f else "-", txt(c)[:70].replace("|", "/")))
        for c in pack.get("spells", []):
            f = flags(c)
            lines.append("| %s | %s | Hechizo | %s | %s | %s |" % (
                s["code"], c["name"], c.get("cmc", ""), ", ".join(f) if f else "-", txt(c)[:70].replace("|", "/")))
    lines.append("")

    # summary counts
    lines.append("## Resumen de rasgos (color U, todos los sets)")
    lines.append("")
    counts = {}
    for s in coll["sets"]:
        pack = s["packs"].get("U")
        if not pack: continue
        for c in pack.get("creatures", []) + pack.get("spells", []):
            for f in flags(c):
                counts[f] = counts.get(f, 0) + 1
    lines.append("| Rasgo | Cartas |")
    lines.append("|---|---:|")
    for k in sorted(counts, key=lambda x: -counts[x]):
        lines.append("| %s | %d |" % (k, counts[k]))
    lines.append("")

    with open(a.out, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("written", a.out)

if __name__ == "__main__":
    main()
