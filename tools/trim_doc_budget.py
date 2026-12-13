# -*- coding: utf-8 -*-
"""Quita del documento maestro la parte del «Heraldo Económico» (C+U).

Borra la sección 4.8 completa en los tres idiomas y la frase del requisito que
hablaba de la versión económica. El resto del documento no cambia.

Uso: python tools/trim_doc_budget.py
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(os.path.dirname(HERE), "data", "herald_doc.js")

BULLET = {
    "es": " Para la versión económica (solo comunes e infrecuentes, ver 4.8) necesita al menos 12 cartas de esas dos rarezas por color.",
    "en": " For the budget version (commons and uncommons only, see 4.8) it needs at least 12 cards of those two rarities per colour.",
    "fr": " Pour la version économique (uniquement des communes et des peu communes, voir 4.8), il faut au moins 12 cartes de ces deux raretés par couleur.",
}


def main():
    src = open(PATH, encoding="utf-8").read()
    i = src.index("{")
    j = src.rindex("}")
    doc = json.loads(src[i:j + 1])
    for lang, t in doc.items():
        a = t.index("## 4.8")
        b = t.index("\n# 5.")
        t = t[:a] + t[b + 1:]          # deja el «---» que separaba 4.7 y 5
        t = t.replace(BULLET[lang], "")
        doc[lang] = t
        print(lang, "secciones 4.8:", t.count("## 4.8"), "| C+U:", t.count("C+U"),
              "| económic:", len(re.findall(r"(?i)econ[oó]mic|economy|budget", t)))
    out = ("/* Documento maestro del Heraldo (ES/EN/FR). Fuente: data/herald_doc.js.\n"
           "   Actualizado el 9 dic 2026: sin la variante económica (C+U), sección 4.8 retirada. */\n"
           "window.__HERALD_DOC = " + json.dumps(doc, ensure_ascii=False, indent=2) + ";\n")
    open(PATH, "w", encoding="utf-8", newline="\n").write(out)
    print("escrito", PATH, os.path.getsize(PATH))


if __name__ == "__main__":
    main()
