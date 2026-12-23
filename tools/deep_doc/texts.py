# -*- coding: utf-8 -*-
"""Textos de las páginas que se regeneran del Documento profundo (ES/EN/FR).

Se usan en build.py. Cada página se escribe como HTML sencillo y se maqueta con
el CSS de DOC_CSS para parecerse a las páginas originales (Segoe UI, A4).
A4 se genera desde data/herald_study.js; el resto está aquí.
"""

DOC_CSS = """
@page { size: 594.96pt 841.92pt; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 9.58pt; line-height: 1.456;
       color: #161a20; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { padding: 0 47.56pt 50pt 48pt; }
h1 { font-size: 20.53pt; line-height: 1.11; color: #14181d; font-weight: 700;
     margin: 0; padding-top: 54.2pt; padding-bottom: 8.9pt; }
p { margin: 0 0 4.4pt 0; }
p.note { font-style: italic; margin: 5pt 0 7pt 0; }
h2.sub { font-size: 12.71pt; line-height: 1.3; color: #8a6a1e; font-weight: 700; margin: 13.5pt 0 5.6pt 0; }
h2.sub2 { font-size: 10.36pt; line-height: 1.3; color: #14181d; font-weight: 700; margin: 12.5pt 0 5.6pt 0; }
h1, h2.sub, h2.sub2, h3.ask { page-break-after: avoid; }
p { orphans: 2; widows: 2; }
li { page-break-inside: avoid; }
ul { margin: 0 0 6pt 0; padding: 0 0 0 12.5pt; list-style: none; }
li { position: relative; margin: 0 0 2.6pt 0; padding-left: 0; }
li::before { content: ''; position: absolute; left: -11.3pt; top: 3.7pt; width: 3.7pt; height: 3.7pt;
             background: #161a20; }
ul.plain { padding-left: 0; }
ul.plain li::before { display: none; }
b { font-weight: 700; }
table.t { width: 100%; border-collapse: collapse; font-size: 8.21pt; line-height: 1.44;
          margin: 0 0 7pt 0; page-break-inside: auto; }
table.t th, table.t td { border: 0.66pt solid #c9ced6; padding: 2.0pt 3.7pt 1.8pt 3.7pt;
                         text-align: left; vertical-align: top; }
table.t th { background: #eef0f3; font-weight: 700; }
table.t tr { page-break-inside: avoid; }
table.t thead { display: table-header-group; }
.newpage { page-break-before: always; }
/* portada */
.cover { padding: 43pt 37pt 0 37pt; height: 841.92pt; }
.cover .panel { background: #10151c; height: 698.2pt; padding: 54.7pt 57.5pt 0 47pt; position: relative; }
.cover .eyebrow { font-size: 8.4pt; font-weight: 700; letter-spacing: 2.05pt; color: #d9b35c; }
.cover h1.title { padding: 0; margin: 17.9pt 0 0 0; font-size: 36.18pt; line-height: 1.034; color: #f2efe6; max-width: 416pt; }
.cover .sub { font-size: 13.68pt; line-height: 1.34; color: #cfd5dd; margin: 10.2pt 0 0 0; max-width: 400pt; }
.cover .rule { height: 0.8pt; background: #333f4e; margin: 16.6pt 0 0 0; width: 416pt; }
.cover .lead { font-size: 9.39pt; line-height: 1.565; color: #b9c1cb; margin: 12.8pt 0 0 0; max-width: 416pt; }
.cover ul { padding-left: 11pt; margin: 13.1pt 0 0 0; max-width: 430pt; }
.cover li { font-size: 8.99pt; line-height: 1.39; color: #d7dce3; margin: 0 0 3.3pt 0; }
.cover li::before { background: #d7dce3; width: 3pt; height: 3pt; top: 3.4pt; left: -9.7pt; }
.cover .foot { position: absolute; left: 47pt; right: 0; bottom: 38.1pt; width: 427.5pt; }
.cover .foot .fl { height: 0.8pt; background: #333f4e; margin-bottom: 7.1pt; }
.cover .foot .ft { font-size: 8.02pt; line-height: 1.46; color: #93a0ae; }
.cover .foot .ft b { color: #d9b35c; }
/* introducción */
.eyebrow2 { font-size: 7.82pt; line-height: 1.3; font-weight: 700; letter-spacing: 1.25pt; color: #8a6a1e;
            padding-top: 55.7pt; margin: 0; }
h1.h-sm { font-size: 21.51pt; line-height: 1.12; color: #161a20; padding-top: 2.0pt; padding-bottom: 7.1pt; }
h3.ask { font-size: 11.24pt; line-height: 1.3; font-weight: 700; color: #14181d; margin: 10.1pt 0 6pt 0; }
.askbox { border: 0.73pt solid #14181d; border-radius: 3pt; background: #f7f8fa; padding: 2.9pt 9pt 5.2pt 8.9pt;
          margin: 0 0 10pt 0; }
.askbox ul { padding-left: 12.2pt; margin: 0; }
.askbox li { margin: 0 0 2.2pt 0; }
.askbox li::before { left: -11.6pt; top: 4.6pt; }
/* índice */
ul.idx { padding-left: 12.5pt; margin: -0.5pt 0 0 0; }
ul.idx li { margin: 0 0 2.3pt 0; }
/* preguntas */
ol.q { margin: 3pt 0 0 0; padding: 0 0 0 12pt; }
ol.q li { margin: 0 0 2.4pt 0; padding-left: 1.8pt; }
ol.q li::marker { color: #161a20; }
"""

# ---------------------------------------------------------------- portada
COVER = {
    'es': {
        'eyebrow': 'HERALDO · DOCUMENTO DE TRABAJO',
        'title': 'Documento profundo para revisión experta',
        'sub': 'Reglas, filosofía, organización, riesgos y estudios internos del formato Heraldo',
        'lead': 'Todo el material del proyecto reunido en un solo documento: el documento maestro completo, el catálogo de sets 2015–2026 y la comparativa de costes con Pauper.',
        'bullets': [
            'Documento maestro del formato (capítulos 1–23, manual de reglas, anexo multijugador, glosario y manifiesto)',
            'Capítulos 22 y 23: Heraldo como primer formato para crear mazos y como sistema de aprendizaje',
            'Anexos de estudios internos: catálogo de sets 2015–2026 y comparativa de costes con Pauper',
            'Preguntas abiertas para el revisor',
        ],
        'foot': '<b>Heraldo</b> · Versión 1.2 · 23 de diciembre de 2026 · Documento interno de trabajo · Español (hay ediciones en inglés y francés del cuerpo principal)',
    },
    'en': {
        'eyebrow': 'HERALD · WORKING DOCUMENT',
        'title': 'In-depth document for expert review',
        'sub': 'Rules, philosophy, organisation, risks and internal studies of the Herald format',
        'lead': 'All the material of the project in one document: the complete master document, the 2015–2026 set catalogue and the cost comparison with Pauper.',
        'bullets': [
            'Master document of the format (chapters 1–23, rules manual, multiplayer annex, glossary and manifesto)',
            'Chapters 22 and 23: Herald as your first deck-building format and as a learning system',
            'Internal study annexes: 2015–2026 set catalogue and cost comparison with Pauper',
            'Open questions for the reviewer',
        ],
        'foot': '<b>Heraldo</b> · Version 1.2 · 23 December 2026 · Internal working document · English (Spanish and French editions of the main body exist)',
    },
    'fr': {
        'eyebrow': 'HÉRAUT · DOCUMENT DE TRAVAIL',
        'title': 'Document approfondi pour relecture par des experts',
        'sub': 'Règles, philosophie, organisation, risques et études internes du format Héraut',
        'lead': 'Tout le matériel du projet dans un seul document : le document maître complet, le catalogue des sets 2015–2026 et la comparaison des coûts avec Pauper.',
        'bullets': [
            'Document maître du format (chapitres 1–23, manuel des règles, annexe multijoueur, glossaire et manifeste)',
            'Chapitres 22 et 23 : Héraut comme premier format de création de decks et comme système d’apprentissage',
            'Annexes d’études internes : catalogue des sets 2015–2026 et comparaison des coûts avec Pauper',
            'Questions ouvertes pour le relecteur',
        ],
        'foot': '<b>Heraldo</b> · Version 1.2 · 23 décembre 2026 · Document interne de travail · Français (des éditions espagnole et anglaise du corps principal existent)',
    },
}

def cover_html(lang):
    c = COVER[lang]
    lis = ''.join('<li>%s</li>' % b for b in c['bullets'])
    return ('<div class="cover"><div class="panel">'
            '<div class="eyebrow">%s</div>'
            '<h1 class="title">%s</h1>'
            '<div class="sub">%s</div>'
            '<div class="rule"></div>'
            '<div class="lead">%s</div>'
            '<ul>%s</ul>'
            '<div class="foot"><div class="fl"></div><div class="ft">%s</div></div>'
            '</div></div>' % (c['eyebrow'], c['title'], c['sub'], c['lead'], lis, c['foot']))

# ---------------------------------------------------------------- introducción (p2)
INTRO = {
    'es': {
        'eyebrow': 'INTRODUCCIÓN',
        'title': 'Cómo leer este documento',
        'paras': [
            'Este documento reúne el reglamento y todo el análisis de diseño producido hasta el 23 de diciembre de 2026. Está pensado para que una persona experta en juegos de cartas coleccionables lo revise sin contexto previo y señale problemas, incoherencias o decisiones que no se sostienen.',
            'El cuerpo principal es el documento maestro del formato, en su versión vigente. Incluye el manual de reglas del jugador, la filosofía del formato, la organización de torneos, la estrategia de comunicación y los riesgos del proyecto. El capítulo 22 analiza Heraldo como primer formato de creación de mazos y su efecto en grupos casuales; el capítulo 23 lo compara con Standard y Pauper como sistema de aprendizaje. Los capítulos 18 y 19 (retos y riesgos, hoja de ruta) y las preguntas del final son los puntos donde más se pide opinión crítica.',
        ],
        'askTitle': 'Qué se pide al revisor',
        'ask': [
            '¿Las reglas básicas (una colección de 100 cartas de un solo set, paquetes de color, heraldo, 40 cartas) son comprensibles en una primera lectura?',
            '¿El heraldo como criatura en la zona de mando con impuesto y sin daño de comandante es una buena solución de juego?',
            '¿El veto de color y la prohibición de repetir pareja dentro de un Bo3 equilibran la adaptación entre partidas sin alargar la preparación?',
            '¿Las reglas de tierras básicas (cualquier básica entra) y el baneo de Secret Lairs como colección crean algún agujero?',
            '¿Heraldo funciona de verdad como primer formato para crear mazos y reduce la diferencia de nivel en grupos casuales (capítulo 22)?',
            '¿Es Heraldo, como sostiene el capítulo 23, uno de los mejores sistemas para aprender Magic? ¿Qué parte es aprendizaje y qué parte es azar?',
            '¿Los riesgos del capítulo 18 están bien identificados? ¿Falta alguno importante?',
            '¿Los datos del catálogo de sets y de la comparativa de costes (anexos A4 y A5) son suficientes para sostener las conclusiones?',
        ],
        'noteTitle': 'Nota sobre los idiomas y los datos',
        'note': [
            'El cuerpo principal se entrega en español, inglés y francés (tres archivos distintos). Los anexos de estudios internos (catálogo de sets y comparativa de costes) se incluyen en las tres ediciones.',
            'Todos los datos de la web (sets, precios, cartas) son estimaciones con fecha. La fecha de cada estudio aparece en su encabezado.',
        ],
    },
    'en': {
        'eyebrow': 'INTRODUCTION',
        'title': 'How to read this document',
        'paras': [
            'This document gathers the rulebook and all design analysis produced up to 23 December 2026. It is meant for a trading-card-game expert to review without prior context and name problems, inconsistencies or decisions that do not hold.',
            'The main body is the current version of the master document of the format. It includes the player rules manual, the philosophy of the format, tournament organisation, communication strategy and the risks of the project. Chapter 22 analyses Herald as a first deck-building format and its effect on casual groups; chapter 23 compares it with Standard and Pauper as a learning system. Chapters 18 and 19 (risks and roadmap) and the questions at the end are the places where critical opinion matters most.',
        ],
        'askTitle': 'What the reviewer is asked',
        'ask': [
            'Are the core rules (a 100-card collection from one set, colour packs, the herald, 40 cards) clear on a first read?',
            'Is the herald as a creature in the command zone, with a tax and no commander damage, a good game solution?',
            'Do the colour veto and the no-repeat colour pair inside a Bo3 balance adaptation between games without slowing down setup?',
            'Do the basic-land rule (any basic land counts) and the Secret Lairs collection ban leave any hole?',
            'Does Herald really work as a first deck-building format and reduce the skill gap in casual groups (chapter 22)?',
            'Is Herald, as chapter 23 argues, one of the best systems for learning Magic? Which part is learning and which part is luck?',
            'Are the risks in chapter 18 well identified? Is any important one missing?',
            'Are the data in the set catalogue and the cost comparison (annexes A4 and A5) enough to support the conclusions?',
        ],
        'noteTitle': 'Note on languages and data',
        'note': [
            'The main body is delivered in Spanish, English and French (three separate files). The internal study annexes (set catalogue and cost comparison) appear in all three editions.',
            'All web data (sets, prices, cards) are estimates with a date. The date of each study is in its heading.',
        ],
    },
    'fr': {
        'eyebrow': 'INTRODUCTION',
        'title': 'Comment lire ce document',
        'paras': [
            'Ce document réunit le règlement et toute l’analyse de design produite jusqu’au 23 décembre 2026. Il est pensé pour qu’une personne experte en jeux de cartes à collectionner le relise sans contexte préalable et signale les problèmes, les incohérences ou les décisions qui ne tiennent pas.',
            'Le corps principal est la version en vigueur du document maître du format. Il contient le manuel des règles du joueur, la philosophie du format, l’organisation des tournois, la stratégie de communication et les risques du projet. Le chapitre 22 analyse Héraut comme premier format de création de decks et son effet sur les groupes décontractés ; le chapitre 23 le compare avec Standard et Pauper comme système d’apprentissage. Les chapitres 18 et 19 (risques et feuille de route) et les questions de la fin sont les endroits où l’avis critique est le plus utile.',
        ],
        'askTitle': 'Ce qui est demandé au relecteur',
        'ask': [
            'Les règles de base (une collection de 100 cartes d’un seul set, paquets de couleur, héraut, 40 cartes) sont-elles claires à la première lecture ?',
            'Le héraut comme créature en zone de commandement, avec taxe et sans dégâts de commandant, est-il une bonne solution de jeu ?',
            'Le veto de couleur et l’interdiction de répéter une paire dans un Bo3 équilibrent-ils l’adaptation entre les parties sans allonger la préparation ?',
            'Les règles des terrains de base (tout terrain de base compte) et le bannissement de Secret Lairs comme collection laissent-ils un trou ?',
            'Héraut fonctionne-t-il vraiment comme premier format de création de decks et réduit-il l’écart de niveau dans les groupes décontractés (chapitre 22) ?',
            'Héraut est-il, comme le soutient le chapitre 23, l’un des meilleurs systèmes pour apprendre Magic ? Quelle part relève de l’apprentissage et quelle part du hasard ?',
            'Les risques du chapitre 18 sont-ils bien identifiés ? En manque-t-il un important ?',
            'Les données du catalogue de sets et de la comparaison des coûts (annexes A4 et A5) suffisent-elles à soutenir les conclusions ?',
        ],
        'noteTitle': 'Note sur les langues et les données',
        'note': [
            'Le corps principal est livré en espagnol, en anglais et en français (trois fichiers distincts). Les annexes d’études internes (catalogue des sets et comparaison des coûts) figurent dans les trois éditions.',
            'Toutes les données de la web (sets, prix, cartes) sont des estimations datées. La date de chaque étude figure dans son en-tête.',
        ],
    },
}

def intro_html(lang):
    t = INTRO[lang]
    ps = ''.join('<p>%s</p>' % p for p in t['paras'])
    ask = ''.join('<li>%s</li>' % q for q in t['ask'])
    note = ''.join('<p>%s</p>' % p for p in t['note'])
    return ('<div class="eyebrow2">%s</div><h1 class="h-sm">%s</h1>'
            '<div class="body">%s<h3 class="ask">%s</h3><div class="askbox"><ul>%s</ul></div>'
            '<h3 class="ask">%s</h3>%s</div>' % (
                t['eyebrow'], t['title'], ps, t['askTitle'], ask, t['noteTitle'], note))

# ---------------------------------------------------------------- índice (p5)
INDEX = {
    'es': {'title': 'ÍNDICE', 'new': '23. ¿ES HERALDO UNO DE LOS MEJORES SISTEMAS PARA APRENDER MAGIC?'},
    'en': {'title': 'TABLE OF CONTENTS', 'new': '23. IS HERALD ONE OF THE BEST WAYS TO LEARN MAGIC?'},
    'fr': {'title': 'SOMMAIRE', 'new': '23. HÉRAUT EST-IL L’UN DES MEILLEURS SYSTÈMES POUR APPRENDRE MAGIC ?'},
}

def index_html(lang, items):
    lis = ''.join('<li>%s</li>' % x for x in items)
    return '<h1>%s</h1><ul class="idx">%s</ul>' % (INDEX[lang]['title'], lis)

# ---------------------------------------------------------------- capítulo 23
CH23_TITLE = {
    'es': '23. ¿ES HERALDO UNO DE LOS MEJORES SISTEMAS PARA APRENDER MAGIC?',
    'en': '23. IS HERALD ONE OF THE BEST WAYS TO LEARN MAGIC?',
    'fr': '23. HÉRAUT EST-IL L’UN DES MEILLEURS SYSTÈMES POUR APPRENDRE MAGIC ?',
}
CH23_SUBS = {
    'es': ['23.1. La paradoja: reglas más simples, más cartas distintas',
           '23.2. Por qué jugar más cartas distintas enseña (la parte que gana Heraldo)',
           '23.3. Lo que no enseña o enseña peor (límites reales)',
           '23.4. Veredicto realista',
           '23.5. Qué habría que medir'],
    'en': ['23.1. The paradox: simpler rules, more distinct cards',
           '23.2. Why playing more distinct cards teaches (the part Herald wins)',
           '23.3. What it does not teach, or teaches worse (real limits)',
           '23.4. Realistic verdict',
           '23.5. What would need to be measured'],
    'fr': ['23.1. Le paradoxe : des règles plus simples, plus de cartes différentes',
           '23.2. Pourquoi jouer plus de cartes différentes apprend (ce que Héraut gagne)',
           '23.3. Ce qu’il n’enseigne pas, ou enseigne moins bien (limites réelles)',
           '23.4. Verdict réaliste',
           '23.5. Ce qu’il faudrait mesurer'],
}

CH23 = {
    'es': """
<p>El capítulo 22 explica por qué Heraldo es un buen primer formato para crear mazos. Este capítulo da un paso más y pregunta si es, además, una de las mejores formas de aprender Magic. La respuesta honesta es que hoy no se sabe: no hay partidas medidas. Lo que se puede hacer es comparar lo que el formato obliga a hacer con lo que se hace en Standard y en Pauper, señalar en qué gana, en qué no y qué habría que medir para afirmarlo.</p>

<h2 class="sub">__S0__</h2>
<p>En Standard y en Pauper un mazo tiene 60 cartas y un máximo de cuatro copias. Una lista competitiva típica usa entre 9 y 15 nombres de hechizo distintos, muchos en cuatro copias, más tierras; el banquillo añade otros cuatro a ocho nombres entre partidas.</p>
<p>En Heraldo, una colección tiene 100 cartas: 60 cartas distintas del set (12 por color, sin repetir) y 40 tierras básicas. Cada partida mezcla dos paquetes y pone 24 cartas distintas en el mazo (12 + 12). Un Bo3 puede usar hasta 36 cartas distintas y, a lo largo de una velada o de la colección completa, se llega a las 60 cartas únicas del set más el heraldo elegido.</p>
<table class="t c23">
<thead><tr><th style="width:24%">En una partida o una velada</th><th style="width:37%">Standard / Pauper</th><th style="width:39%">Heraldo</th></tr></thead>
<tbody>
<tr><td>Cartas del mazo</td><td>60 + 15 de banquillo</td><td>40 (dos paquetes) de una colección de 100</td></tr>
<tr><td>Nombres de hechizo distintos en una partida</td><td>9–15</td><td>24, todos distintos</td></tr>
<tr><td>Nombres distintos en varias partidas</td><td>15–20 con banquillo</td><td>hasta 36 en un Bo3; 60 en la colección</td></tr>
<tr><td>Copias por carta</td><td>hasta 4</td><td>1 (singleton), salvo tierras básicas</td></tr>
<tr><td>Tierras que se construyen</td><td>17–24, con no básicas</td><td>8 básicas por paquete, fijas</td></tr>
<tr><td>Combinaciones de color</td><td>una, la que elija el jugador</td><td>10 parejas; el Bo3 prohíbe repetir pareja y el veto quita un color</td></tr>
<tr><td>Banquillo</td><td>15 cartas</td><td>no hay: se cambia de paquete y de heraldo</td></tr>
</tbody></table>
<p>La paradoja es real. Heraldo quita decisiones de construcción (no hay base de maná que diseñar, ni proporción de copias, ni banquillo), pero multiplica las cartas distintas que pasan por la mesa. Es más simple de preparar y más variado de jugar.</p>

<h2 class="sub">__S1__</h2>
<ul>
<li><b>Cada carta cuenta.</b> Con una copia de cada carta no hay un motor que se repita cuatro veces: cada turno obliga a valorar una carta distinta y a decidir si es la que toca. En Standard y Pauper muchas decisiones se automatizan porque la mano siempre tiene las mismas piezas.</li>
<li><b>Se aprende el set, no un mazo.</b> Las 60 cartas salen de una sola expansión. En una velada se ven docenas de cartas del mismo set y sus mecánicas, y se entiende cómo se relacionan; en Standard se aprende un mazo y se ve el mismo motor cien veces.</li>
<li><b>Curva y roles, color a color.</b> Cada paquete pide 8 criaturas, 4 hechizos y 8 tierras. Construir bien un paquete es un curso completo de curva, quitadores, evasión y recursos.</li>
<li><b>Las diez combinaciones se usan de verdad.</b> En un Bo3 no se puede repetir pareja y el veto quita un color al rival: en un solo encuentro se juegan varias parejas distintas. Nadie termina la colección sin hacer funcionar los cinco paquetes. En Standard o Pauper un jugador nuevo puede pasar meses con una sola pareja de colores.</li>
<li><b>El heraldo es una decisión visible.</b> Elegir la criatura que lidera y ver si el mazo la acompaña enseña sinergia con consecuencias inmediatas.</li>
<li><b>Sin lista que copiar.</b> No hay netdecking útil: cada colección es distinta y el rival no llega con una lista publicada. El que más sabe gana por criterio, no por acceso a la mejor lista.</li>
<li><b>La retroalimentación es rápida.</b> Con un pool pequeño, un cambio (quitar un quitador, cambiar el heraldo, jugar una pareja nueva) se nota en pocas partidas. El bucle de aprender, probar y corregir es corto.</li>
</ul>

<h2 class="sub">__S2__</h2>
<ul>
<li><b>No enseña a construir un mazo clásico.</b> Las ratios de cuatro copias, la base de maná con tierras dobles, el banquillo de 15 y el cálculo de probabilidades son habilidades centrales de Standard, Pauper y Commander. En Heraldo no se practican.</li>
<li><b>La pila y la velocidad de instantáneo.</b> Con tierras básicas y sin banquillo, muchos mazos juegan al tablero. El juego a tiempo real, las respuestas en la pila y las líneas de contrajuego se aprenden menos que en un formato competitivo.</li>
<li><b>El azar.</b> Con 24 cartas distintas y sin copias, cada mano es más variable. Parte de la igualdad de nivel del capítulo 22 viene del azar, no solo del aprendizaje: un jugador con más experiencia gana menos partidas de las que ganaría en Standard. Y más azar es también una señal más ruidosa para aprender.</li>
<li><b>El metajuego.</b> Standard y Pauper enseñan a preparar un entorno: saber qué se juega, qué ataca y qué se responde. En Heraldo el entorno es el grupo y el set elegido; no hay un meta público.</li>
<li><b>No es el único.</b> El Limited (Sellado y Booster Draft) también construye con un pool acotado que cambia cada vez y es el mejor entrenamiento conocido para evaluar cartas. Heraldo tiene menos variedad por sesión, pero más estabilidad: la misma colección, identidad propia y un coste mucho menor. Commander enseña expresión y sinergia, con una barrera de entrada mucho más alta.</li>
</ul>

<h2 class="sub">__S3__</h2>
<p>Con la evidencia actual, que es de diseño y no de partidas medidas, Heraldo es un candidato serio a uno de los mejores formatos para aprender la parte creativa de Magic: construir con un pool acotado, valorar cartas de un set, hacer funcionar todas las combinaciones de colores y adaptarse al rival. Para la parte competitiva (pila, velocidad de instantáneo, banquillo, metajuego) Standard y Pauper siguen siendo superiores, y Limited compite con Heraldo como mejor escuela de evaluación de cartas.</p>
<p>Decir «el mejor sistema de aprendizaje de Magic» no es defendible hoy. Decir que es una de las mejores puertas de entrada por coste, claridad y variedad de cartas, y un laboratorio excelente para dominar las combinaciones de colores, sí lo es como hipótesis de trabajo.</p>
<p>Para convertirla en afirmación haría falta un estudio con jugadores nuevos, divididos en grupos (Heraldo, Standard o Pauper, Limited), con las mismas sesiones y pruebas comunes: construir una colección con ayuda, explicar por qué entra cada carta, jugar un Bo3 y, después, pasar a un formato tradicional.</p>

<h2 class="sub">__S4__</h2>
<ul>
<li>Tiempo hasta tener una colección jugable y tiempo hasta construirla sin ayuda.</li>
<li>Número de parejas de colores distintas y de cartas distintas usadas por sesión.</li>
<li>Calidad de las decisiones: cuántas cartas del paquete sabe justificar el jugador.</li>
<li>Diferencia de victorias entre el jugador con más experiencia y el menos experiente en 50 partidas, antes y después del veto.</li>
<li>Transferencia: resultado en Standard o Pauper después de 20 horas con cada sistema.</li>
<li>Satisfacción y abandono a los tres meses.</li>
</ul>
<p>La hipótesis de trabajo es que Heraldo acorta el tiempo hasta que un jugador nuevo construye y defiende un mazo propio, y que la ventaja se mantiene mientras el objetivo sea aprender a crear y adaptarse. Los datos de las métricas serán los que digan si el formato es, además, uno de los mejores sistemas para aprender Magic.</p>
""",
    'en': """
<p>Chapter 22 explains why Herald is a good first deck-building format. This chapter goes one step further and asks whether it is also one of the best ways to learn Magic. The honest answer is that today we do not know: no games have been measured. What we can do is compare what the format forces players to do with what is done in Standard and Pauper, point out where it wins and where it does not, and say what would need to be measured to claim it.</p>

<h2 class="sub">__S0__</h2>
<p>In Standard and Pauper a deck has 60 cards and a maximum of four copies. A typical competitive list uses between 9 and 15 different spell names, many of them as four copies, plus lands; the sideboard adds another four to eight names between games.</p>
<p>In Herald, a collection has 100 cards: 60 different cards from the set (12 per colour, no repeats) and 40 basic lands. Each game mixes two packs and puts 24 different cards in the deck (12 + 12). A Bo3 can use up to 36 different cards and, over an evening or across the whole collection, you reach the 60 unique cards of the set plus the chosen herald.</p>
<table class="t c23">
<thead><tr><th style="width:24%">In a game or a session</th><th style="width:37%">Standard / Pauper</th><th style="width:39%">Herald</th></tr></thead>
<tbody>
<tr><td>Cards in the deck</td><td>60 + 15 sideboard</td><td>40 (two packs) from a 100-card collection</td></tr>
<tr><td>Different spell names in one game</td><td>9–15</td><td>24, all different</td></tr>
<tr><td>Different names across several games</td><td>15–20 with sideboard</td><td>up to 36 in a Bo3; 60 across the collection</td></tr>
<tr><td>Copies per card</td><td>up to 4</td><td>1 (singleton), except basic lands</td></tr>
<tr><td>Lands you build</td><td>17–24, with non-basics</td><td>8 basics per pack, fixed</td></tr>
<tr><td>Colour combinations</td><td>one, the one the player picks</td><td>10 pairs; a Bo3 forbids repeating a pair and the veto removes one colour</td></tr>
<tr><td>Sideboard</td><td>15 cards</td><td>none: you change packs and herald</td></tr>
</tbody></table>
<p>The paradox is real. Herald removes deck-building decisions (no mana base to design, no copy ratios, no sideboard), but it multiplies the different cards that reach the table. It is simpler to prepare and more varied to play.</p>

<h2 class="sub">__S1__</h2>
<ul>
<li><b>Every card counts.</b> With one copy of each card there is no engine repeated four times: every turn forces you to rate a different card and decide whether it is the right one. In Standard and Pauper many decisions become automatic because your hand always holds the same pieces.</li>
<li><b>You learn the set, not a deck.</b> The 60 cards come from one expansion. In one evening you see dozens of cards from the same set and their mechanics, and you understand how they relate; in Standard you learn one deck and see the same engine a hundred times.</li>
<li><b>Curve and roles, colour by colour.</b> Each pack asks for 8 creatures, 4 spells and 8 lands. Building a pack well is a full course in curve, removal, evasion and resources.</li>
<li><b>The ten combinations are really used.</b> In a Bo3 you cannot repeat a pair and the veto removes one colour from the opponent: several different pairs are played in a single match. Nobody finishes the collection without making the five packs work. In Standard or Pauper a new player can spend months with a single colour pair.</li>
<li><b>The herald is a visible decision.</b> Choosing the creature that leads and seeing whether the deck supports it teaches synergy with immediate consequences.</li>
<li><b>No list to copy.</b> There is no useful netdecking: every collection is different and the opponent does not arrive with a published list. The player who knows more wins on judgement, not on access to the best list.</li>
<li><b>Feedback is fast.</b> In a small pool, one change (cut a removal spell, change the herald, play a new pair) shows up within a few games. The loop of learn, test and correct is short.</li>
</ul>

<h2 class="sub">__S2__</h2>
<ul>
<li><b>It does not teach you to build a classic deck.</b> Four-copy ratios, a mana base with dual lands, the 15-card sideboard and probability maths are central skills of Standard, Pauper and Commander. In Herald they are not practised.</li>
<li><b>The stack and instant speed.</b> With basic lands and no sideboard, many decks play on the board. Real-time play, responses on the stack and control lines are learned less than in a competitive format.</li>
<li><b>Luck.</b> With 24 different cards and no copies, every hand is more variable. Part of the equal footing of chapter 22 comes from luck, not only from learning: an experienced player wins fewer games than they would in Standard. And more luck is also a noisier signal for learning.</li>
<li><b>The metagame.</b> Standard and Pauper teach you to prepare for an environment: what is played, what attacks and what answers it. In Herald the environment is the group and the chosen set; there is no public meta.</li>
<li><b>It is not the only one.</b> Limited (Sealed and Booster Draft) also builds from a bounded pool that changes every time and is the best known training for card evaluation. Herald has less variety per session but more stability: the same collection, its own identity and a much lower cost. Commander teaches expression and synergy, with a much higher entry barrier.</li>
</ul>

<h2 class="sub">__S3__</h2>
<p>With the current evidence, which comes from design and not from measured games, Herald is a serious candidate to be one of the best formats for learning the creative side of Magic: building from a bounded pool, rating the cards of a set, making all colour combinations work and adapting to the opponent. For the competitive side (stack, instant speed, sideboard, metagame) Standard and Pauper remain better, and Limited competes with Herald as the best school for card evaluation.</p>
<p>Calling it "the best learning system in Magic" is not defensible today. Calling it one of the best entry points by cost, clarity and variety of cards, and an excellent lab for mastering colour combinations, is defensible as a working hypothesis.</p>
<p>To turn it into a claim, a study with new players would be needed, split into groups (Herald, Standard or Pauper, Limited), with the same sessions and common tests: build a collection with help, explain why each card goes in, play a Bo3 and then move to a traditional format.</p>

<h2 class="sub">__S4__</h2>
<ul>
<li>Time to have a playable collection and time to build it without help.</li>
<li>Number of different colour pairs and different cards used per session.</li>
<li>Quality of decisions: how many cards in the pack the player can justify.</li>
<li>Win difference between the most and least experienced player over 50 games, before and after the veto.</li>
<li>Transfer: results in Standard or Pauper after 20 hours with each system.</li>
<li>Satisfaction and drop-out after three months.</li>
</ul>
<p>The working hypothesis is that Herald shortens the time until a new player builds and defends their own deck, and that the advantage holds while the goal is learning to build and adapt. The numbers from those metrics will tell whether the format is also one of the best systems for learning Magic.</p>
""",
    'fr': """
<p>Le chapitre 22 explique pourquoi Héraut est un bon premier format de création de decks. Ce chapitre va plus loin et demande si c’est aussi l’une des meilleures façons d’apprendre Magic. La réponse honnête est qu’on ne le sait pas encore : aucune partie n’a été mesurée. Ce que l’on peut faire, c’est comparer ce que le format impose avec ce qui se fait en Standard et en Pauper, dire où il gagne, où il perd et ce qu’il faudrait mesurer pour l’affirmer.</p>

<h2 class="sub">__S0__</h2>
<p>En Standard et en Pauper, un deck compte 60 cartes et au maximum quatre copies. Une liste compétitive typique utilise entre 9 et 15 noms de sorts différents, souvent en quatre copies, plus les terrains ; le sideboard ajoute quatre à huit autres noms entre les parties.</p>
<p>À Héraut, une collection compte 100 cartes : 60 cartes différentes du set (12 par couleur, sans doublon) et 40 terrains de base. Chaque partie mélange deux paquets et met 24 cartes différentes dans le deck (12 + 12). Un Bo3 peut utiliser jusqu’à 36 cartes différentes et, au fil d’une soirée ou de la collection entière, on arrive aux 60 cartes uniques du set plus le héraut choisi.</p>
<table class="t c23">
<thead><tr><th style="width:24%">Sur une partie ou une soirée</th><th style="width:37%">Standard / Pauper</th><th style="width:39%">Héraut</th></tr></thead>
<tbody>
<tr><td>Cartes du deck</td><td>60 + 15 de sideboard</td><td>40 (deux paquets) d’une collection de 100</td></tr>
<tr><td>Noms de sorts différents sur une partie</td><td>9–15</td><td>24, tous différents</td></tr>
<tr><td>Noms différents sur plusieurs parties</td><td>15–20 avec le sideboard</td><td>jusqu’à 36 sur un Bo3 ; 60 sur la collection</td></tr>
<tr><td>Copies par carte</td><td>jusqu’à 4</td><td>1 (singleton), sauf les terrains de base</td></tr>
<tr><td>Terrains à construire</td><td>17–24, avec des non-base</td><td>8 bases par paquet, fixes</td></tr>
<tr><td>Combinaisons de couleurs</td><td>une, celle que choisit le joueur</td><td>10 paires ; le Bo3 interdit de répéter une paire et le veto retire une couleur</td></tr>
<tr><td>Sideboard</td><td>15 cartes</td><td>aucun : on change de paquet et de héraut</td></tr>
</tbody></table>
<p>Le paradoxe est réel. Héraut retire des décisions de construction (pas de base de mana à concevoir, pas de ratio de copies, pas de sideboard), mais multiplie les cartes différentes qui passent sur la table. C’est plus simple à préparer et plus varié à jouer.</p>

<h2 class="sub">__S1__</h2>
<ul>
<li><b>Chaque carte compte.</b> Avec une copie de chaque carte, aucun moteur ne se répète quatre fois : chaque tour oblige à évaluer une carte différente et à décider si c’est la bonne. En Standard et en Pauper, beaucoup de décisions s’automatisent parce que la main contient toujours les mêmes pièces.</li>
<li><b>On apprend le set, pas un deck.</b> Les 60 cartes viennent d’une seule extension. En une soirée, on voit des dizaines de cartes du même set et leurs mécaniques, et on comprend comment elles s’articulent ; en Standard, on apprend un deck et on voit le même moteur cent fois.</li>
<li><b>Courbe et rôles, couleur par couleur.</b> Chaque paquet demande 8 créatures, 4 sorts et 8 terrains. Bien construire un paquet est un cours complet de courbe, de removal, d’évasion et de ressources.</li>
<li><b>Les dix combinaisons servent vraiment.</b> Sur un Bo3, on ne peut pas répéter une paire et le veto retire une couleur à l’adversaire : plusieurs paires différentes se jouent dans une seule rencontre. Personne ne termine la collection sans faire fonctionner les cinq paquets. En Standard ou en Pauper, un nouveau joueur peut passer des mois avec une seule paire de couleurs.</li>
<li><b>Le héraut est une décision visible.</b> Choisir la créature qui mène et voir si le deck la soutient enseigne la synergie avec des conséquences immédiates.</li>
<li><b>Aucune liste à copier.</b> Le netdecking ne sert à rien : chaque collection est différente et l’adversaire n’arrive pas avec une liste publiée. Celui qui sait plus gagne par jugement, pas par accès à la meilleure liste.</li>
<li><b>Le retour est rapide.</b> Sur un pool réduit, un changement (retirer un removal, changer le héraut, jouer une nouvelle paire) se voit en quelques parties. La boucle apprendre, tester et corriger est courte.</li>
</ul>

<h2 class="sub">__S2__</h2>
<ul>
<li><b>Il n’enseigne pas à construire un deck classique.</b> Les ratios de quatre copies, la base de mana avec des terrains doubles, le sideboard de 15 et le calcul de probabilités sont des compétences centrales en Standard, Pauper et Commander. À Héraut, on ne les pratique pas.</li>
<li><b>La pile et la vitesse d’instantané.</b> Avec des terrains de base et sans sideboard, beaucoup de decks jouent sur le tableau. Le jeu en temps réel, les réponses sur la pile et les lignes de contrôle s’apprennent moins que dans un format compétitif.</li>
<li><b>Le hasard.</b> Avec 24 cartes différentes et sans copies, chaque main est plus variable. Une partie de l’égalité de niveau du chapitre 22 vient du hasard, pas seulement de l’apprentissage : un joueur expérimenté gagne moins de parties qu’en Standard. Et plus de hasard, c’est aussi un signal plus bruyant pour apprendre.</li>
<li><b>Le métajeu.</b> Standard et Pauper enseignent à préparer un environnement : savoir ce qui se joue, ce qui attaque et ce qui répond. À Héraut, l’environnement est le groupe et le set choisi ; il n’y a pas de méta public.</li>
<li><b>Ce n’est pas le seul.</b> Le Limited (Sellé et Booster Draft) construit aussi avec un pool borné qui change à chaque fois et c’est le meilleur entraînement connu pour évaluer les cartes. Héraut a moins de variété par session, mais plus de stabilité : la même collection, une identité propre et un coût bien plus faible. Commander enseigne l’expression et la synergie, avec une barrière d’entrée bien plus haute.</li>
</ul>

<h2 class="sub">__S3__</h2>
<p>Avec les preuves actuelles, qui viennent du design et non de parties mesurées, Héraut est un candidat sérieux au titre de l’un des meilleurs formats pour apprendre la partie créative de Magic : construire avec un pool borné, évaluer les cartes d’un set, faire fonctionner toutes les combinaisons de couleurs et s’adapter à l’adversaire. Pour la partie compétitive (pile, vitesse d’instantané, sideboard, métajeu), Standard et Pauper restent supérieurs, et le Limited rivalise avec Héraut comme meilleure école d’évaluation des cartes.</p>
<p>Dire « le meilleur système d’apprentissage de Magic » n’est pas défendable aujourd’hui. Dire que c’est l’une des meilleures portes d’entrée par le coût, la clarté et la variété des cartes, et un excellent laboratoire pour maîtriser les combinaisons de couleurs, l’est comme hypothèse de travail.</p>
<p>Pour en faire une affirmation, il faudrait une étude avec des joueurs débutants, répartis en groupes (Héraut, Standard ou Pauper, Limited), avec les mêmes séances et des tests communs : construire une collection avec de l’aide, expliquer pourquoi chaque carte entre, jouer un Bo3 puis passer à un format traditionnel.</p>

<h2 class="sub">__S4__</h2>
<ul>
<li>Temps jusqu’à une collection jouable et temps jusqu’à la construire sans aide.</li>
<li>Nombre de paires de couleurs différentes et de cartes différentes utilisées par séance.</li>
<li>Qualité des décisions : combien de cartes du paquet le joueur sait justifier.</li>
<li>Écart de victoires entre le joueur le plus expérimenté et le moins expérimenté sur 50 parties, avant et après le veto.</li>
<li>Transfert : résultat en Standard ou en Pauper après 20 heures avec chaque système.</li>
<li>Satisfaction et abandon au bout de trois mois.</li>
</ul>
<p>L’hypothèse de travail est que Héraut raccourcit le temps jusqu’à ce qu’un nouveau joueur construise et défende son propre deck, et que l’avantage tient tant que le but est d’apprendre à créer et à s’adapter. Les chiffres de ces métriques diront si le format est aussi l’un des meilleurs systèmes pour apprendre Magic.</p>
""",
}

def ch23_html(lang):
    body = CH23[lang]
    for i, s in enumerate(CH23_SUBS[lang]):
        body = body.replace('__S%d__' % i, s)
    return '<h1>%s</h1>%s' % (CH23_TITLE[lang], body)

# ---------------------------------------------------------------- anexos
ANNEX_INTRO = {
    'es': {
        'title': 'Anexos · Estudios internos',
        'paras': ['Estos anexos reúnen los estudios internos que sostienen el diseño y las herramientas del formato. Se incluyen en las tres ediciones (español, inglés y francés), con la fecha de cada medición.'],
        'items': [
            ('A4 · Catálogo de sets 2015–2026', ': año, coste estimado y rasgos de cada expansión principal.'),
            ('A5 · Coste frente a Pauper', ': comparativa económica de 2026.'),
        ],
    },
    'en': {
        'title': 'Annexes · Internal studies',
        'paras': ['These annexes gather the internal studies that support the design and the tools of the format. They appear in the three editions (Spanish, English and French), with the date of each measurement.'],
        'items': [
            ('A4 · Set catalogue 2015–2026', ': year, estimated cost and traits of each premier set.'),
            ('A5 · Cost: Herald versus Pauper', ': 2026 cost comparison.'),
        ],
    },
    'fr': {
        'title': 'Annexes · Études internes',
        'paras': ['Ces annexes réunissent les études internes qui soutiennent le design et les outils du format. Elles figurent dans les trois éditions (espagnol, anglais et français), avec la date de chaque mesure.'],
        'items': [
            ('A4 · Catalogue des sets 2015–2026', ' : année, coût estimé et traits de chaque extension principale.'),
            ('A5 · Coût : Héraut face à Pauper', ' : comparaison économique de 2026.'),
        ],
    },
}

def annex_intro_html(lang):
    t = ANNEX_INTRO[lang]
    ps = ''.join('<p>%s</p>' % p for p in t['paras'])
    lis = ''.join('<li><b>%s</b>%s</li>' % (a, b) for a, b in t['items'])
    return '<h1>%s</h1>%s<ul>%s</ul>' % (t['title'], ps, lis)

A4_TEXT = {
    'es': {
        'title': 'Anexo A4 · Catálogo de sets 2015–2026: año, coste y rasgos',
        'head': ['Set', 'Código', 'Año', 'Coste aprox.', 'Rasgos'],
        'updated': 'Actualizado el ',
    },
    'en': {
        'title': 'Annex A4 · Set catalogue 2015–2026: year, cost and traits',
        'head': ['Set', 'Code', 'Year', 'Approx. cost', 'Traits'],
        'updated': 'Updated on ',
    },
    'fr': {
        'title': 'Annexe A4 · Catalogue des sets 2015–2026 : année, coût et traits',
        'head': ['Set', 'Code', 'Année', 'Coût approx.', 'Traits'],
        'updated': 'Mis à jour le ',
    },
}

def a4_html(lang, study):
    t = A4_TEXT[lang]
    head = ''.join('<th>%s</th>' % h for h in t['head'])
    rows = []
    for s in study['sets']:
        rows.append('<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>' % (
            s['name'], s['code'], s['year'], s['cost'], s['why'][lang]))
    width = ('<colgroup><col style="width:16.74%"><col style="width:7.19%"><col style="width:5.15%">'
             '<col style="width:8.07%"><col style="width:62.85%"></colgroup>')
    return ('<h1>%s</h1><p>%s</p><p class="note">%s</p>'
            '<table class="t c4">%s<thead><tr>%s</tr></thead><tbody>%s</tbody></table>'
            '<p>%s</p><p>%s%s.</p>') % (
        t['title'], study['scope'][lang] + ' ' + study['note'][lang], study['method'][lang],
        width, head, ''.join(rows), study['gap'][lang], t['updated'], study['updated'])

A5_TEXT = {
    'es': {
        'title': 'Anexo A5 · Coste: Heraldo frente a Pauper',
        'intro': 'Comparación de costes de 2026 usada en la web del proyecto: ser competitivo en Heraldo cuesta entre 3 y 5 veces menos que en Pauper. La diferencia está en qué se compra.',
        'head': ['Concepto', 'Heraldo', 'Pauper'],
        'rows': [
            ('Entrada competitiva', '~18–26 € (ORI, FDN, BLB, M19, M20)', '~65–160 € (media ~100 €)'),
            ('Opción más barata', 'ORI (~18–26 €), FDN (~24 €), BLB (~26 €)', 'Mono Red Rally (~50 $) o versiones sin staples caros'),
            ('Techo habitual', '~32–35 € (NEO, franjas altas de MH/UB)', '150–165 $+ (Dimir Faeries, UB Control, dic. 2026)'),
            ('Qué encarece', 'Raras/míticas puntuales del set (sin tierras no básicas ni artefactos)', 'Playsets ×4 de comunes sin reimpresión y sideboard'),
            ('Variedad por ese dinero', '10 parejas de color en la misma colección, Bo3 con vetos', '1 mazo (staples reutilizables entre arquetipos)'),
            ('Mantenimiento', 'Casi 0 € (colección cerrada por set)', 'Variable con cada set nuevo o Universes Beyond'),
        ],
        'note': 'Los precios de Heraldo son los de Cardmarket para sets premier 2015–2026; los de Pauper, snapshots de meta y TCGplayer de 2026. Los costes de Heraldo son estimaciones para ~60 cartas monocolor jugables por set (ver anexo A4).',
        'h2': 'Tres lecturas para el jugador',
        'bullets': [
            ('La ironía de la rareza.', 'En Pauper el coste se dispara por cuellos de botella de oferta (se juegan 4 copias de una común que salió una o pocas veces) y por el sideboard. En Heraldo se juega singleton: una copia por carta.'),
            ('Coste real frente a coste por hora de juego.', 'Con ~24 € de FDN o ~26 € de BLB hay un mundo entero listo para Bo3 con vetos. Por el precio de un mazo Tier 1 de Pauper de 100–150 € se arman entre 4 y 6 colecciones completas de Heraldo.'),
            ('Dónde gana Pauper.', 'Sus staples son más líquidas y reutilizables en otros formatos (Commander, Modern). En Heraldo, una vez pagados los 20–30 €, muchas cartas son bulk del set: el dinero se amortiza jugando, no revendiendo.'),
        ],
        'closeLead': 'Argumento de cierre del análisis:',
        'close': 'el argumento más fuerte no es «es más barato que Pauper», sino que por menos de lo que cuesta un mazo Tier 1 de Pauper (~100 €) se tiene un formato competitivo completo con 3 o 4 mundos para rotar en el grupo.',
    },
    'en': {
        'title': 'Annex A5 · Cost: Herald versus Pauper',
        'intro': '2026 cost comparison used on the project website: being competitive in Herald costs 3 to 5 times less than in Pauper. The difference is what you buy.',
        'head': ['Concept', 'Herald', 'Pauper'],
        'rows': [
            ('Competitive entry', '~€18–26 (ORI, FDN, BLB, M19, M20)', '~€65–160 (average ~€100)'),
            ('Cheapest competitive option', 'ORI (~€18–26), FDN (~€24), BLB (~€26)', 'Mono Red Rally (~$50) or versions without expensive staples'),
            ('Usual ceiling', '~€32–35 (NEO, high MH/UB bands)', '$150–165+ (Dimir Faeries, UB Control, Dec 2026)'),
            ('What drives the price', 'Spot rares/mythics of the set (no non-basic lands or artifacts)', 'Playsets ×4 of commons with few reprints and the sideboard'),
            ('Variety for that money', '10 color pairs in the same collection, BO3 with vetoes', '1 deck (staples reused across archetypes)'),
            ('Maintenance', 'Almost €0 (collection closed per set)', 'Variable with each new set or Universes Beyond'),
        ],
        'note': 'Herald prices are Cardmarket’s for premier sets 2015–2026; Pauper’s are 2026 meta snapshots and TCGplayer. Herald costs are estimates for ~60 playable monocolor cards per set (see annex A4).',
        'h2': 'Three takeaways for the player',
        'bullets': [
            ('The irony of rarity.', 'In Pauper the cost spikes from supply bottlenecks (×4 of a single printing) and the sideboard. In Herald, being singleton and excluding non-basic lands and artifacts, you can run rares and mythics and still stay at €18–26.'),
            ('Real cost vs. cost per hour of play.', 'With ~€24 of FDN or ~€26 of BLB you have a whole world ready for BO3 with vetoes. For the price of one Tier 1 Pauper deck (~€100–150), a player builds 4 to 6 complete Herald collections.'),
            ('Where Pauper wins.', 'Its staples are more liquid and reusable in other formats (Commander, Modern). In Herald, once you have paid €20–30, many cards are set bulk: the money pays off by playing the collection, not by reselling it.'),
        ],
        'closeLead': 'Closing argument of the analysis:',
        'close': 'the strongest argument is not "it is cheaper than Pauper", but that for less than a Tier 1 Pauper deck costs (~€100) you get a complete competitive format with 3 or 4 different worlds to rotate in your group.',
    },
    'fr': {
        'title': 'Annexe A5 · Coût : Héraut face à Pauper',
        'intro': 'Comparaison des coûts de 2026 utilisée sur la web du projet : être compétitif en Héraut coûte 3 à 5 fois moins qu’en Pauper. La différence tient à ce qu’on achète.',
        'head': ['Concept', 'Héraut', 'Pauper'],
        'rows': [
            ('Entrée compétitive', '~18–26 € (ORI, FDN, BLB, M19, M20)', '~65–160 € (moyenne ~100 €)'),
            ('Option la moins chère', 'ORI (~18–26 €), FDN (~24 €), BLB (~26 €)', 'Mono Red Rally (~50 $) ou versions sans staples chers'),
            ('Plafond habituel', '~32–35 € (NEO, bandes hautes de MH/UB)', '150–165 $+ (Dimir Faeries, UB Control, déc. 2026)'),
            ('Ce qui fait monter le prix', 'Rares/mythiques ponctuelles du set (sans terrains non base ni artefacts)', 'Playsets ×4 de communes sans réimpression et sideboard'),
            ('Variété pour ce prix', '10 paires de couleurs dans la même collection, BO3 avec vetos', '1 deck (staples réutilisables entre archétypes)'),
            ('Entretien', 'Presque 0 € (collection fermée par set)', 'Variable à chaque nouveau set ou Universes Beyond'),
        ],
        'note': 'Les prix de Héraut sont ceux de Cardmarket pour les sets premier 2015–2026 ; ceux de Pauper sont des snapshots de meta et TCGplayer 2026. Les coûts de Héraut sont des estimations pour ~60 cartes monocolores jouables par set (voir annexe A4).',
        'h2': 'Trois lectures pour le joueur',
        'bullets': [
            ('L’ironie de la rareté.', 'En Pauper, le coût explose par goulets d’étranglement d’offre (×4 d’une seule impression) et le sideboard. En Héraut, en étant singleton et en excluant terrains non base et artefacts, on peut jouer rares et mythiques et rester à 18–26 €.'),
            ('Coût réel vs. coût par heure de jeu.', 'Avec ~24 € de FDN ou ~26 € de BLB, vous avez un monde entier prêt pour le BO3 avec vetos. Pour le prix d’un deck Tier 1 de Pauper (~100–150 €), un joueur monte 4 à 6 collections complètes de Héraut.'),
            ('Où Pauper gagne.', 'Ses staples sont plus liquides et réutilisables (Commander, Modern). En Héraut, une fois payés les 20–30 €, beaucoup de cartes sont du bulk du set : l’argent s’amortit en jouant la collection, pas en la revendant.'),
        ],
        'closeLead': 'Argument de clôture de l’analyse :',
        'close': 'l’argument le plus fort n’est pas « c’est moins cher que Pauper », mais : pour moins que ne coûte un deck Tier 1 de Pauper (~100 €), vous avez un format compétitif complet avec 3 ou 4 mondes différents à faire tourner dans votre groupe.',
    },
}

def a5_html(lang):
    t = A5_TEXT[lang]
    head = ''.join('<th>%s</th>' % h for h in t['head'])
    rows = ''.join('<tr><td>%s</td><td>%s</td><td>%s</td></tr>' % r for r in t['rows'])
    bullets = ''.join('<li><b>%s</b> %s</li>' % (a, b) for a, b in t['bullets'])
    return ('<h1>%s</h1><p>%s</p>'
            '<table class="t c5"><colgroup><col style="width:18.2%%"><col style="width:45.2%%"><col style="width:36.6%%"></colgroup>'
            '<thead><tr>%s</tr></thead><tbody>%s</tbody></table>'
            '<p class="note">%s</p><h2 class="sub2">%s</h2><ul>%s</ul>'
            '<p><b>%s</b> %s</p>') % (
        t['title'], t['intro'], head, rows, t['note'], t['h2'], bullets, t['closeLead'], t['close'])

# ---------------------------------------------------------------- preguntas (solo ES)
QUESTIONS_ES = {
    'title': 'Preguntas abiertas para el revisor',
    'intro': 'Preguntas concretas para orientar la revisión. No hay respuestas correctas: se pide criterio experto y, si es posible, una decisión por pregunta.',
    'items': [
        'Equilibrio entre colores: el documento recomienda 8 criaturas + 4 hechizos + 8 básicas por paquete, pero no hay datos de partidas reales. ¿Qué métrica medirías primero y con qué tamaño de muestra?',
        'El veto de color afecta solo al rival y no se puede repetir en el mismo Bo3. ¿El veto de la partida 2 condiciona demasiado la partida 3, o el límite de una vez por color lo contiene?',
        'La prohibición de repetir pareja de colores dentro del Bo3 puede dejar al rival sin ninguna pareja cómoda en la partida 3. ¿Debe ser una prohibición por jugador o global (como está escrita)?',
        'El heraldo no hace daño de comandante y vuelve siempre a la zona de mando. ¿Es suficiente para que perder el heraldo duela sin convertir la partida en «proteger al heraldo»?',
        'La colección es fija para todo el torneo y el Bo3 reinicia vetos y parejas. ¿La carga de preparación del torneo es aceptable para jugadores de tienda?',
        'Secret Lairs como set prohibido, sin baneos por nombre: ¿es sostenible a medida que salgan más impresiones legales de cartas del formato?',
        '¿Heraldo es de verdad un buen primer formato para crear mazos (capítulo 22) y uno de los mejores sistemas para aprender Magic (capítulo 23)? ¿El ecosistema cerrado enseña sinergia o solo acostumbra a un set? ¿Las ventajas en grupos casuales del capítulo 22 se sostienen en la práctica?',
        'El motor digital cubre una parte de Magic (ver capítulo 16). ¿Qué riesgos tiene para la credibilidad del formato presentar la web y el simulador como herramientas de apoyo?',
        'Monetización y propiedad: ¿la colección cerrada por set y sin tierras no básicas reduce el incentivo de compra de Wizards de forma fatal, o es un argumento a favor?',
        'Qué decisión concreta cambiarías primero: reglas, colección, heraldo o formato de evento. Solo una.',
    ],
}

def questions_es_html():
    q = QUESTIONS_ES
    lis = ''.join('<li>%s</li>' % x for x in q['items'])
    return '<h1>%s</h1><p>%s</p><ol class="q">%s</ol>' % (q['title'], q['intro'], lis)

# ---------------------------------------------------------------- pies de página
FOOTER = {
    'es': 'Heraldo · Documento profundo para revisión experta · español · página %d de %d',
    'en': 'Herald · In-depth document for expert review · English · página %d de %d',
    'fr': 'Héraut · Document approfondi pour relecture par des experts · français · página %d de %d',
}

BOOKMARKS = {
    'annex': {'es': 'Anexos · Estudios internos', 'en': 'Annexes · Internal studies', 'fr': 'Annexes · Études internes'},
    'a4': {
        'es': 'Anexo A4 · Catálogo de sets 2015–2026',
        'en': 'Annex A4 · Set catalogue 2015–2026',
        'fr': 'Annexe A4 · Catalogue des sets 2015–2026',
    },
    'a5': {
        'es': 'Anexo A5 · Coste: Heraldo frente a Pauper',
        'en': 'Annex A5 · Cost: Herald versus Pauper',
        'fr': 'Annexe A5 · Coût : Héraut face à Pauper',
    },
    'questions': {
        'es': 'Preguntas abiertas para el revisor',
        'en': 'Open questions for the reviewer',
        'fr': 'Questions ouvertes pour le relecteur',
    },
}
