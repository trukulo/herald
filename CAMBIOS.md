# Heraldo · cambios de esta versión

## 2026-12-24 · Swiss-48 con los campeones del torneo de 4096 (guion y cartas para vídeo)

- **4096 equipos (ya generado, seed 41):** `data/war/worlds_4096.json` (4096 equipos, 4095 eliminatorias) y `campeones.json` (48 mejores equipos, uno por set). Los mazos se reconstruyen completos desde `effectcraft/cache/<code>.json`: 2.878 cartas, 0 sin registro, potencias idénticas al 4096. Guardados en `data/war/decks_campeones_4096.json`.
- **Swiss-48 de campeones:** nuevo `tools/war/sim_swiss48_champs.py`; mismo formato que el swiss48 oficial (superior 48→24→12→6→3, recuperación 45→1, Final Four; 92 partidas Bo3). Semilla 2026: 92 partidas, 229 games, 16.927 líneas de guion. Campeón: **Ikoria: Lair of Behemoths #1812**; subcampeón: Streets of New Capenna #2464; semifinalistas: Throne of Eldraine #3608 y The Lost Caverns of Ixalan #4018.
- **Emisión (`data/war/worlds_swiss48_champs.json`, 13,6 MB):** formato de `worlds.json`: 48 `worlds` con mazos completos, 92 `matches` con `script`, `games`, `log` y vetos, `cards` (2.888 nombres → imagen), `card_data` (2.839 fichas completas), `final_four`, `standings`, `rounds`, `playoffs`. Resumen en `TORNEO-swiss48-champs.md`.
- **Vídeos:** `js/war.js` acepta `war.html?data=data/war/worlds_swiss48_champs.json` y mezcla `card_data` en el mapa de cartas; `effectcraft/war/board_capture.py` acepta `--worlds=` y pasa el `?data=`. Probado en headless: el archivo nuevo carga 48 mundos y 92 partidas, y reproduce el guion de la final (match 92).

## 2026-12-24 · Tablero del torneo (War of the Worlds) para vídeo

- **Contador de mano grande:** la mano de cada jugador lleva una placa fija con el número de cartas (`#wwHandCountA/B`, 38 px) que no se desplaza ni se recorta. Las cartas de la mano se solapan en abanico para caber siempre en el asiento, sin barra de desplazamiento (`js/war.js` → `layoutHand`).
- **Colocación y tamaño como el tablero normal:** el ancho de las cartas del campo sale del alto del campo (proporción 745/1040, `layoutField`), tierras con pila vertical por color, carriles sin topes del 30 %/22 % y solapamiento antes de encoger; `ResizeObserver` recoloca al cambiar de tamaño.
- **Plantilla y rejilla (`war.html`, `css/war.css`):** rejilla con áreas (standings + mundos en la columna izquierda, mesa al centro, panel derecho) que ya no deja un hijo fuera de sitio; barra superior con Play/Pausa, selector de partida, velocidad, volumen y comprobación de reglas, oculta durante la emisión; panel de reglas flotante.
- **Arranque:** `buildBracket` acepta `playoffs.final` como lista (`[87]`), que antes dejaba la página sin datos; retratos ausentes (`effectcraft/avatars/*.png`) caen al avatar dibujado.
- `js/war.js` y `css/war.css` pasan a `?v=20261224a`.

## 2026-12-24 · Interfaz ordenada, velocidad de la IA y preparación en 3 pasos

- **Velocidad de la IA:** selector x1 (ahora), x2, x4 y x8 dentro de ⚙, junto al piloto. Se guarda en `herald_ai_speed`; `js/ai_upgrade.js` añade los modos y acelera también las pausas mínimas.
- **Mesa (⚙ y panel):** dentro de ⚙ quedan sonido, animaciones, efectos, modo compacto, piloto, velocidad de la IA, reiniciar y conceder. Fuera quedan fases, vidas, deshacer y el botón principal. El turno de la IA y los retos pasan al panel lateral plegable; sin ventanas flotantes ni pestaña de retos. Textos ES/EN/FR y `#jAuto` traducido desde el arranque.
- **Menú de 4 apartados:** Jugar · Mazos (sobres, sets, generador) · Aprender (formato, manual, guías, por qué, documento) · Imprimir. El logo vuelve al inicio; el idioma queda en un rincón. `js/herald_ui_v25.js` + `css/herald_ui_v25.css`.
- **Portada:** botón grande «Jugar», «Continuar partida» si hay partida guardada y los últimos mazos (con Jugar/Ver).
- **Preparación en 3 pasos:** mazo, heraldo y rival + dificultad. Las opciones de colores manuales quedan en «Opciones avanzadas»; se recuerda la última elección.
- **Un solo idioma:** se oculta el selector de idioma de cartas y las cartas siguen al idioma de la interfaz. Barra de deshacer y retos traducidos y repintados al cambiar de idioma.
- `sw.js` sube a `2026-12-24-014` y precachea la capa nueva. La sección «Tus últimos mazos» se muestra en la portada y el selector de idioma de cartas queda oculto también en móvil.

## 2026-12-24 · Core Set 2020 en el simulador e importación de sets

- «Importar JSON» de la biblioteca reconoce un set de sobres y lo guarda en Colecciones (antes: «no es una biblioteca válida»).
- Disparos «whenever a/an X enters» ya no saltan al entrar la propia carta si no es X (Bishop of Wings, Dread Presence).
- Un permanente con «choose one» en un disparo posterior ya no elige modo al lanzarse.
- Cavalier of Gales devuelve 2 cartas (se eligen solas, también para el jugador).
- Ajani, Inspiring Leader −3: la vida es del rival.
- Corregidos Yarok's Wavecrasher, Cavalier of Thorns, Cavalier of Flame y Chandra's Flame Wave.
- `data/war/collections_js.json` regenerado para los 46 sets (`tools/war/rebuild_collections_js.py`).
- Comprobación nueva: `python tools/m20_check.py`.
- Mesa: botón ⚙ (piloto, reiniciar, conceder, efectos) y panel lateral plegable (`js/mesa_orden.js`).
- Sin regenerar: `data/war/worlds.json` (el torneo publicado).

## v24m · Web: documento profundo actualizado y paradoja de las cartas únicas (23/12/2026)

- **Web, bloque «Análisis Profundo»:** textos nuevos en ES/EN/FR que anuncian el capítulo 23 y los anexos A4 y A5 en los tres PDF; nota «Novedad (23/12/2026)».
- **Web, sección «Por qué Heraldo»:** bloque «La paradoja de las cartas únicas» con tres cifras (24 cartas distintas por partida, ~60 cartas únicas en la colección, 9–15 nombres en Standard o Pauper) y nota que remite al capítulo 23 (claves why2.para* en ES/EN/FR).
- `sw.js` sube a `2026-12-23-011`; `js/herald_guides.js?v=20261223b`.

## v24l · Documento profundo: capítulo 23, anexos A1–A3 fuera y anexos en EN/FR (23/12/2026)

- **Nuevo capítulo 23 «¿Es Heraldo uno de los mejores sistemas para aprender Magic?»** en ES, EN y FR: compara la construcción de mazos en Heraldo (hasta 60 cartas únicas, 24 distintas por partida, 10 parejas obligadas) con Standard y Pauper (9–15 nombres de hechizo), lo que enseña Heraldo, sus límites reales (azar, pila, base de maná, banquillo, metajuego) y las métricas que harían falta para afirmarlo. Añadido a portada, introducción, índice, preguntas al revisor y marcadores.
- **Anexos:** fuera A1 (generador de sobres), A2 (reglas monocolor) y A3 (motor de reglas) en la edición ES; se quedan A4 (catálogo de sets 2015–2026) y A5 (coste frente a Pauper). Los anexos A4 y A5 se añaden también a EN y FR, traducidos (A4 generado desde `data/herald_study.js`).
- **Páginas regeneradas:** portada, introducción, índice, capítulo 23, portada de anexos y preguntas al revisor; pies «página N de M» rehechos en todas las páginas. Páginas: ES 55 (antes 58), EN 54 (antes 47), FR 57 (antes 50).
- **Herramienta:** `tools/deep_doc/build.py` (+ `texts.py`) regenera los tres PDF a partir de los originales; `build.py --preview` vuelca solo las páginas nuevas.
- **Web, bloque «Análisis Profundo»:** textos actualizados (capítulos 1–23; anexos de sets y costes en los tres idiomas), ES/EN/FR. `sw.js` sube a `2026-12-23-010`; `js/herald_guides.js?v=20261223a`.

## v24k · Arreglo de etiquetas visibles en «Por qué Heraldo» (23/12/2026)

- El bloque «En un grupo casual» mostraba las etiquetas `<b>…</b>` como texto porque `applyI18n` escribe texto plano. Se quitaron las etiquetas en los tres idiomas (ES/EN/FR) y en el HTML estático. `sw.js` sube a `2026-12-23-009`.

## v24j · Guías de set actualizadas y regeneradas (23/12/2026)

- Las 12 guías de set (BLB, DOM, ECL, ELD, FDN, GRN, M19, M20, M21, NEO, ORI, RNA) se regeneraron con los scripts de `tools/guide_*/build.py`.
- Página «How to use this guide»: la caja «Herald in one minute» recoge las reglas vigentes (cualquier tierra básica entra, Secret Lairs como set prohibido, heraldo criatura, mulligan de 5 con 1/2/3 cartas al fondo, dado, el primero no roba).
- «What is legal in a pack»: añade que cualquier tierra básica cuenta (también Snow-Covered y Wastes).
- Nueva página final «10 · Quick reference» en cada guía: Heraldo Pro en un minuto (Bo3, veto al rival, sin repetir color de veto ni pareja, el perdedor elige quién empieza), por qué Heraldo es un buen primer formato (capítulo 22: ecosistema cerrado, menos decisiones, sinergias, grupos casuales), tabla del set (colección, mazo, vida, coste estimado 2026) y «qué cambió el 23/12/2026».
- Páginas: FDN 29; BLB, DOM, ELD, GRN 21; M20, M21, ECL, NEO, ORI 22; M19 21; RNA 20.

## v24i · Heraldo como primer formato de creación de mazos + Análisis Profundo en la web (23/12/2026)

- **Documento maestro (ES/EN/FR):** nuevo capítulo 22 «Heraldo como primer formato para crear mazos»: ecosistema cerrado, menos decisiones, aprender sinergias, efecto en grupos casuales (todos crean su mazo, menos diferencia de nivel) y límites/comprobaciones. Añadido al índice y referencia en 13.1.
- **Web, sección «Por qué Heraldo»:** bloque «Tu primer formato para crear mazos» con tres tarjetas (ecosistema cerrado, menos decisiones, aprender sinergias), cuatro puntos sobre grupos casuales y nota de hipótesis (claves why2.first* en ES/EN/FR).
- **Web, sección «Guías»:** nuevo bloque «Análisis Profundo · Deep Research» con enlaces a los tres PDF profundos (ES/EN/FR) en guides/.
- **PDF profundos regenerados** con el capítulo 22: ES 58 páginas, EN 47, FR 50 (marcadores actualizados).
- `sw.js` sube a `2026-12-23-008`; `data/herald_doc.js?v=20261223f` y `js/herald_guides.js?v=20261222e`.

## v24h · Ajustes de reglas y limpieza de la web (23/12/2026)

- **Mulligan:** texto explícito en ES/EN/FR: en el primer mulligan pones 1 carta al fondo, en el segundo 2, en el tercero 3, y así.
- **Secret Lairs (SLD):** solo se banea el set como colección. Se quitan las referencias a «no de nombres / impresión legal» del documento, la tarjeta de la web y la FAQ.
- **Tierras básicas:** cualquier carta que sea tierra básica entra, de cualquier impresión (también Snow-Covered y Wastes). Se quita la condición de «sin efectos adicionales». Wastes (sin color) va en el paquete que elija el jugador.
- **Multijugador:** si todos quedan a la vez a 0 o menos vidas, empate grupal (anexo, 14.11, tarjeta de la web y PDF).
- **Vetos (Bo3):** cada jugador veta en secreto uno de los cinco colores; el veto afecta solo al rival; un jugador no puede vetar dos veces el mismo color en el mismo Bo3. Actualizados manual, capítulo 8 (incluido el ejemplo), web y PDF.
- **Jefe final de la campaña:** sigue como excepción guionizada (Nicol Bolas, Dragon-God).
- **Web:** se quitan los botones «Ver el documento maestro» y «Resumen en 6 reglas» del final del manual; `sw.js` sube a `2026-12-23-007`.

## v24g · Dudas de reglas resueltas y arreglos de la web (23/12/2026)

- **Mulligan de 5:** no hay mulligan gratuito ni límite. Cada mulligan devuelve la mano y robas 5 nuevas; al
  quedarte pones al fondo 1 carta por mulligan hecho, desde el primero (1 mulligan → mano de 4; 2 → mano de 3…).
  Coincide con el motor (`playerMulligan`). Actualizado en el manual, 4.6, 7.3, ejemplo de Foundations, FAQ y
  tarjeta «Apertura» de la web (ES/EN/FR).
- **Baneo de Secret Lairs (SLD):** es el set como colección, no los nombres. Una carta impresa en un set legal vale
  con esa impresión. Corregido en manual, 4.5, 4.7 y `js/herald_cards.js` («un solo set prohibido», ES/EN/FR).
- **Heraldo planeswalker:** la regla sigue siendo criatura (la web solo ofrece criaturas). Se documenta la
  excepción guionizada del jefe final de la campaña (Nicol Bolas, Dragon-God) en manual, FAQ y 5.1.
- **Error de sintaxis en `index.html`** (FR `fmt.proP` con apóstrofo recto): corregido; vuelve a funcionar con
  doble clic (`file://`).
- **Título y logo:** `document.title` ya no pone «Brawl» (usa el nombre del formato, Heraldo), logo inicial
  «Heraldo» y título de impresión con el nombre del formato.
- `sw.js` sube a `2026-12-23-006`; `data/herald_doc.js?v=20261223d` y `js/herald_cards.js?v=20261223b`.

## v24f · Hoja de mesa imprimible en PDF (23/12/2026)

- Nuevo `guides/Herald-Manual-Reglas-ES.pdf`: **una página A4** con el manual de mesa (colección, qué cartas entran
  con tabla, mazo y heraldo, inicio de partida, cómo se juega, flujo del Bo3 con su alcance, dudas rápidas y
  multijugador marcado como experimento no oficial). Generado con Chrome headless desde una hoja HTML propia.
- La sección «Manual de reglas» (`js/herald_manual.js`, ES/EN/FR) muestra al final un bloque «Para imprimir» con
  el enlace de descarga al PDF. PDF añadido a `PRECACHE` de `sw.js` (versión `2026-12-23-005`);
  `js/herald_manual.js?v=20261223b` en `index.html`.

## v24e · Inicio de partida y Bo3 acotado al enfrentamiento (23/12/2026)

- **Manual de reglas**, apartados nuevos 9 y 10 (ES/EN/FR): orden de inicio de una partida (vetar color solo en
  partidas 2 y 3, elegir colores, enseñarlos a la vez, decidir heraldo, enseñar heraldos a la vez, quién empieza y
  a jugar), dado en la partida 1, el jugador inicial no roba en su primer turno y el perdedor elige quién empieza
  la siguiente. Heraldo Pro explicado como encuentro Bo3.
- **Vetos y parejas acotados al Bo3:** los vetos y la prohibición de repetir pareja de colores valen solo dentro de
  ese Bo3, no para el torneo completo; cada nuevo Bo3 empieza limpio. Aclarado en el capítulo 8 reescrito, en 7.2,
  en 14.2 y en las tarjetas «Mejor de tres» y «Heraldo Pro» de «El formato».
- `sw.js` sube a `2026-12-23-004`; `data/herald_doc.js?v=20261223c` en `index.html`.

## v24d · Manual de reglas del Heraldo y multijugador como experimento (23/12/2026)

- Nuevo capítulo **«Manual de reglas del Heraldo»** en `data/herald_doc.js` (ES/EN/FR): el reglamento del jugador
  para 1 contra 1 (colección, qué cartas entran, mazo, heraldo, preparación, cómo se juega y dudas frecuentes).
- **Identidad de color aclarada:** manda el color de la carta, no su tipo. Se permiten los artefactos y otras cartas
  de color (un artefacto blanco entra en el paquete blanco; uno negro, en el negro). Se prohíben las cartas
  incoloras (artefactos incoloros, Vacío/Devoid y tierras incoloras salvo las básicas) y las multicolores.
  Corregido en «Empieza aquí», glosario, secciones 4.3 y 4.6 del documento, y en `index.html`,
  `js/herald_cards.js` y `js/herald_play_hub.js`.
- **Multijugador aparte:** capítulo «Anexo · Multijugador (experimento, no oficial)», separado del manual, y
  sección 14.11 marcada como experimento no aprobado oficialmente. Las menciones de 25 vidas en 4.6 remiten al anexo.
- `sw.js` sube a `2026-12-23-003`; `?v=` de `data/herald_doc.js`, `js/herald_cards.js` y `js/herald_play_hub.js`
  actualizados en `index.html`.
- **Inconsistencias corregidas tras revisar las reglas:** el ejemplo de Foundations ya no dice que las 2 tierras de
  mando «son parte de la mano inicial» (no cuentan como cartas en la mano), y la tarjeta «Multijugador (3-4)» de
  «El formato» lleva ahora «experimento, no oficial» en ES/EN/FR.
- **Sección propia en la web:** «Manual de reglas» (`#reglas`, botón de navegación justo después de «El formato»),
  pintada por `js/herald_manual.js` (nuevo, ES/EN/FR) desde `window.__HERALD_DOC`: manual 1 contra 1, índice de
  apartados y anexo de multijugador separado y marcado como experimento no oficial. Enlaza con «Documento» y
  «El formato». Añadido a `PRECACHE` de `sw.js`.

## v24c · Frases 2025–2026 revisadas con la caché (22/12/2026)

- Se revisaron las frases de FRA, SOS, EOE, SPM, TMT, MSH y TRK contra el texto real de sus cartas en
  `effectcraft/cache`. Correcciones: FRA no va de exilio, va de Jace, prepared y Empower Jace; SOS usa prepared,
  Repartee, Infusion, Opus e Increment; EOE usa Spacecraft con Station, Warp y Void; SPM usa Web-slinging, Mayhem y
  Connive; TMT usa Sneak, Alliance y Disappear; MSH usa Power-up y Teamwork (no «team-up»); TRK usa Station, Beam me
  up, Strange new worlds y Face a dilemma. Se quitaron las afirmaciones sin respaldo (artefactos de telaraña,
  artefactos de entrenamiento, «muchas cartas incoloras»).
- Datos usados: keywords por set del campo `keywords` de la caché y porcentaje de cartas de dos colores (FRA 26 %,
  SOS 32 %, EOE 10 %, SPM 26 %, TMT 23 %, MSH 23 %, TRK 18 %).
- **Prueba en partida real (banco de mazos, motor completo).** 2 partidas por carta, 9 copias en un mazo de 20. Expel
  no se llegó a lanzar. Cosmic Hunger, Square Up, On the Job y Flunk se lanzaron, pero el rival no tenía criatura a la
  que apuntar en ese momento, así que no se vio el efecto. On the Job creó una pista (visible en el registro) y aun así
  escribió «se resuelve sin efecto». Hallazgo: la IA lanza hechizos con objetivo cuando no hay objetivo legal.
- `sw.js` sube a `2026-12-22-028`.

## v24b · Frase propia por set y lote 3 de reglas (22/12/2026)

- **Estudio de sets:** las 54 expansiones tienen ahora una frase propia (54 textos distintos) sobre su mecánica y su
  contenido. Sigue sin ranking, sin nota de fuerza y sin la lista de solo comunes e infrecuentes.
- **Lote 3 de reglas (20 cartas).** En `applySpell`: Officious Interrogation, On the Job, Out Cold, Slice from the
  Shadows, Faerie Fencing, Flunk, Terror Tide, Calamitous Cave-In, Frantic Firebolt, Triumphant Chomp, Square Up,
  Lash of Malice, Mordenkainen's Polymorph, Mercurial Transformation, Relic's Roar, Pollen-Shield Hare, Disturbed
  Slumber, Betrayal at the Vault, Cosmic Hunger y Expel. 5 pruebas nuevas.
- **Medida:** `node tests/rules.mjs` 591 en verde. Auditoría central 3250/3615 (89,9 %). `forge_gap` 0 huecos.
  `x_probe` 149/149. Con capas: 339 cartas sin acción central, 138 resueltas y **201 rotas** (antes 223).
  `sw.js` sube a `2026-12-22-027`.

## v24a · Sin fuerza de sets, estudio descriptivo y lote 2 de reglas (22/12/2026)

- **Fuera la fuerza medida de la web.** Se borran `js/set_ratings.js` y `data/herald_strength.js`, se quitan sus dos
  etiquetas `script` de `index.html` y sus entradas de `sw.js`. La tabla de Sets ya no tiene columna «Fuerza» (estrellas
  y % de victorias), no ordena por ella y no deja notas de simulación. Cada fila mantiene total, colores, Heraldo,
  dificultad y los tres precios.
- **Estudio de sets, sin ranking.** `data/herald_study.js` pasa a una lista plana de 54 sets con año, coste y por qué
  destaca. Fuera «Lista 1 / Lista 2», los tiers 16–25, 26–38 y 39–53 y la lista de solo comunes e infrecuentes.
  `renderStudy` (en `js/cap_coll.js`) pinta una sola tabla ordenada por año.
- **Lote 2 de reglas (25 cartas).** En `applySpell`: tutores que quedaban sin acción (Demonic Bargain, Final Parting,
  Fork in the Road, Harvest Season, Emergent Ultimatum, Beseech the Mirror, Slimefoot's Survey, Nissa's Pilgrimage,
  Verdant Mastery, Verdant Crescendo, Ruin in Their Wake, Beanstalk Giant, Nissa's Triumph, Oko's Hospitality,
  Dovin's Dismissal, Nissa's Encouragement, Mastermind's Acquisition, Coveted Prize, Dig Up) y seis de coste
  adicional (Nahiri's Sacrifice, Draconic Intervention, Channeled Force, Charge of the Forever-Beast, Ruthless
  Disposal, Vincent's Limit Break).
- **Medida con capas, más fina.** `tools/layers_probe.py` usa un tablero falso nuevo (atacante, bloqueador, token,
  aura, planeswalker, tierras giradas, maná y pila), `endTurn` y `endGame` dejan rastro y `checkDeaths` retira lo que
  muere. Cada carta se prueba en tres tableros y vale si cambia algo en cualquiera. Antes: 267 sin efecto; con el
  tablero nuevo: 248; después del lote 2: **223**. Resueltas por capas: 141.
- **Medidas.** `node tests/rules.mjs` 586 en verde (3 pruebas nuevas). Auditoría central 3225/3615 (89,2 %).
  `forge_gap` 0 huecos. `x_probe` 149/149. Comprobado en el navegador: la tabla de Sets no muestra «Fuerza», el
  estudio tiene 54 filas y no hay errores de página. `sw.js` sube a `2026-12-22-026`.

Todo lo nuevo vive en archivos propios, enlazados al final de `index.html`; se puede desactivar quitando su línea.

## v23i · Linter de curación y curación quirúrgica de rna, neo y m21 (22/12/2026)

- **Linter de curación** (`tools/war/pool_lint.py`): marca las cartas del simulador cuyo texto depende de una
  subregla, tipo o ciclo ausente en el formato. Ejemplos: Gates Ablaze y Archway Angel (necesitan Gates; el formato
  solo usa tierras básicas), Fade into Antiquity, Expose to Daylight, Deface y Return to Nature (solo responden a
  artefactos/encantamientos, no a criaturas), Light the Way, Kitsune Ace, Anchor to Reality (necesitan Vehículos) y
  Light-Paws, Unforgiving One, Ambitious Assault (necesitan Auras). Salida en `data/war/pool_lint.json`.
- `build_collections.py` y `convert_worlds.py` integran el linter: la carta queda con `role: dead` y `dead: motivo`,
  y `pack_stats` ya no la cuenta como `removal` (interacción). `tools/war/apply_lint.py` aplica las anotaciones a
  `data/war/collections.json` y recalcula la sinergia de parejas con la misma fórmula.
- **Prueba de curación quirúrgica**: 3 cartas por color en rna, neo y m21 (45 cambios; ver tabla en el informe).
  Aplicada en `data/war/collections.json`, `collections_js.json` y `worlds.json` (sin commit).
- **Lote de validación** (50 torneos, seeds 336–385, grupos sorteados, 2 workers): 0 errores, 0 timeouts, 0
  fallidas; paridad 336 OK (`49a7227a…`). El lote con linter solo y el lote con linter+curación muestran que la
  reordenación de parejas por el linter (al dejar de contar removal muerto) mueve mucho la tabla; la curación suma
  rna +18,6 pts de series sobre el lote con linter solo (+10,1 sobre el original), neo +2,0 (+12,3 sobre el original)
  y m21 −0,4 (−9,4 sobre el original; su G1 sube +7,0 pero su G2–G3 cae por las parejas tras veto).

## v23h · Reglas que no se aplicaban en el banco y el simulador (22/12/2026)

- **Sagas y planeswalkers sin pintar el tablero.** `js/saga_pw.js` solo avanzaba desde `renderBoard`; el banco
  (`js/battle_test.js`) y el simulador lo apagan, así que las sagas no ganaban contadores de relato ni resolvían
  capítulos y se quedaban como encantamientos vacíos. Ahora la capa expone `window.SAGA_PW` (`seed`, `tick`, …) y el
  arnés llama a `seed()` al empezar el turno y tras lanzar hechizos, y a `tick()` al llegar a la fase principal. La web
  sigue usando `renderBoard`; las dos llamadas son idempotentes.
- **La IA usa ninjutsu.** `js/rules_ninjutsu.js` solo lo ofrecía al jugador (botón «忍»). Nueva `aiAttack(P, chosen)`:
  en el combate, la IA rival o el piloto automático cambia su peor atacante por un ninja de la mano si el ninja mejora
  al que vuelve y puede pagar el coste. Se llama desde `ai_upgrade.js` (turno de ataque) y desde `simCombat` del arnés.
  Aproximaciones: se hace antes de declarar bloqueadores (igual que el botón), no cambia por un ninja igual o peor, y
  no se cambia un ninja dos veces en el mismo combate.
- **Channel, resurgir y reconfigurar para los dos asientos.** `aiChannel`, `aiUnearth` y `aiReconfigure` exigían
  `P === G.ai` y `G.turn === 'ai'`. En el banco y el simulador el asiento «you» con piloto automático nunca los usaba.
  Ahora se activan para la IA rival y para el piloto automático (`G.auto && P === G.you`), en su propio turno; sin
  piloto el asiento humano no recibe acciones de la IA.
- `ai_upgrade.js` llama a esas capas para cualquier asiento (cada capa decide); `index.html` y `sw.js` suben de versión.
- Pruebas: `node tests/rules.mjs` → 583 (5 nuevas: ninjutsu de la IA, no cambiarse por un ninja peor, no jugar por el
  humano sin piloto, channel con piloto, channel sin piloto). No se tocó el motor de reglas base ni las cartas.

## v23g · La IA ataca con criterio y juega más rápido (21/12/2026)

- **Error corregido en `attackOk()`.** Leía `P` (el jugador atacante) sin recibirlo: con `'use strict'` eso es un
  `ReferenceError` en cuanto el rival tenía algún bloqueador posible, y el ataque se abortaba (el vigilante cerraba el turno
  a los 20 s). Ahora `attackOk(P, a, blockers, defP)` recibe al jugador.
- **Combate por riesgo y recompensa.** Nueva `evaluateCombat()`: puntúa cada ataque (sin bloqueo, cada bloqueador legal y el
  bloqueo doble) con lo que se gana menos lo que se pierde, y mezcla el peor caso con la media. La decisión compara ese
  resultado con `riskTolerance()`, que sube con la ventaja de cartas (mano + criaturas), con la presión sobre la vida del
  rival y con el coste de no atacar (más a partir del turno 8), y baja para la criatura estrella, el comandante y cuando la
  vida propia es ≤ 6. La personalidad por colores sigue mandando (rojo/negro arriesgan más; azul/blanco, menos).
- **Ritmo.** La pausa visual de la IA se separa de la decisión (que ya era instantánea): `window.__aiSetSpeed('normal' |
  'fast' | 'instant')`, por defecto `fast` (60 %), se guarda en `localStorage` (`herald_ai_speed`). La pausa del ataque no
  baja de 200 ms para que se vea la embestida. Convive con `__aiPace` (v23).
- **Pruebas.** `__aiTest()` pasa de 16 a 23 comprobaciones; `node tests/ai_combat.mjs` las ejecuta sin navegador.
- **Decisiones que se perdían (revisión a fondo).** `ai_upgrade.js` sustituye `aiCast`, `aiAttack` y `aiBlocks` a los 100 ms
  de cargar, y con ello se caían los envoltorios que otras capas les habían puesto. Ahora se llaman de forma explícita:
  «no se pueden lanzar hechizos», resurgir/canalizar (`ACTIVATE`), reconfigurar (`PROTO`), equipar (`EVERGREEN.aiEquip`),
  subir de nivel (sets8), impulso de destierro (sets9), habilidades y lealtad, y el inicio de combate. Los bloqueos de la IA
  se filtran con las reglas (`RULES.canItBlock`, `EVERGREEN.sanitizeBlocks`): evasión, miedo, paso de tierra, amenaza.
  Los enganches se exponen con `window.aiUseAbilities` y `window.__aiExtra` (`index.html`, `rules_sets8.js`, `rules_sets9.js`).
- **Piloto automático.** `aiUseAbilities` solo aceptaba a `G.ai`, así que el piloto nunca activaba habilidades ni usaba la
  lealtad de sus planeswalkers; ahora lo hace. También ataca a planeswalkers rivales (salvo que el daño sea letal para el
  jugador) y ya no repite las habilidades dos veces por turno.
- **`aiCast`.** Una carta que no se podía lanzar (sin objetivo, etc.) cortaba todo el bucle y el turno terminaba con maná y
  cartas jugables; ahora se descarta esa carta y se sigue. El paro al azar con maná disponible queda solo para dificultad
  fácil y partidas «caóticas».
- **Ritmo.** `window.__aiPace` ahora respeta `__aiSetSpeed`, de modo que las pausas de `aiTurn` en `index.html` también
  se acortan (antes solo las de `ai_upgrade.js`).
- Pruebas nuevas: `node tests/ai_decisions.mjs` (12 comprobaciones con un motor simulado).
- No se ha tocado el motor de reglas ni las habilidades de las cartas.

## v23b · Planeswalkers, zoom con habilidades, ritmo de la IA y maná (21/12/2026)

- **Reto diario en un solo sitio de jugar.** Se quita el botón grande de la cabecera; queda la tarjeta (recomendada) que
  abre su panel y el botón «Jugar el desafío» de ese panel.
- **Planeswalkers.** Había dos campos de lealtad (`loyalty` y `loy`) que varias capas tocaban a la vez; `syncLoy` forzaba
  `loyalty = min(loy, loyalty)` y un «+1» hecho desde el panel nativo se deshacía solo (y el «+1» de robar, que solo tocaba
  `loy`, se perdía). Ahora manda el campo que cambió desde la última sincronización (`_loyLast`). Además: lealtad inicial con
  respaldo (no entra a 0 y muere si falta el dato), la IA elige habilidad con criterio (`window.__pwPick`: quitar amenazas,
  ultimate si puede, ventaja, o subir lealtad) en vez de la primera «+», y el panel muestra el texto de cada habilidad (en el
  idioma de las cartas si hay impresión localizada), no solo «+1».
- **Zoom con habilidades.** `js/zoom_abilities.js` + `css/zoom_abilities.css`: junto a la carta ampliada aparece un panel con
  cada habilidad (Vuela, Vínculo vital…) y su explicación en ES/EN/FR; en planeswalkers y sagas explica cómo funcionan. Se
  coloca en el lado contrario a la carta señalada y no sale en pantallas de menos de 700 px.
- **Ritmo de la IA.** `window.__aiPace`: las pausas de la IA van al 60 % y, pasados 5 s de turno, casi se omiten (aplica a
  `sleep`, a `wait` de `ai_upgrade.js` y a la Horda). El vigilante de turno bloqueado baja de 30 s a 20 s.
- **Maná.** `payMana`: el maná genérico se paga con la tierra del color que más sobra respecto a lo que pide la mano
  (antes, la primera que hubiera). La IA (`planCasts` en `ai_upgrade.js`) busca el conjunto de hasta 4 cartas que gasta más
  maná en vez de ir carta a carta por puntuación.

- **Turno de la IA parado en «X espera en la pila».** Causa: al lanzar la IA un hechizo, si el jugador tenía cualquier
  instantáneo o carta con destello pagable, el juego esperaba a que pulsara «Pasar» en una barra pequeña y fácil de no ver
  (y el vigilante de turno seguía contando). Ahora (`smartOpts`, `herald_stack_ask` = `smart` por defecto) solo se pregunta
  si hay contrahechizo contra un hechizo que lo valga o respuesta contra algo que no sea criatura; la barra es más visible y
  pasa sola a los 12 s; y el vigilante no cuenta mientras la barra está abierta. `always`/`never` cambian ese criterio.
- **Zoom.** El panel de habilidades va pegado a la carta ampliada, con su mismo borde superior y altura, nombre de la carta
  en la cabecera y una flecha hacia ella.
- **Piloto automático parado en la pila.** El juego preguntaba al «jugador» si quería responder al hechizo de la IA y, con el
  piloto, nadie puede pulsar nada: esperaba hasta el límite. Ahora con `G.auto` la pila no pregunta (`settle`, `askPlayer`), la
  ventana de destello del final del turno se salta (y para una persona baja de 20 a 10 s), el pago de «tributo» de un
  contrahechizo lo decide el piloto (paga si puede) y a una persona se le cierra sola a los 15 s sin pagar.
- **Vigilante general de turno parado.** `js/turn_unstick.js`: si en el turno de la IA no cambia nada (registro, pila, manos,
  campo, vidas) durante 6 s y no hay bloqueos pendientes, averigua qué lo retiene (barra de pila, destello, pago, selector, pila
  sin resolver, desconocido), lo libera (`__stackUnstick`), deja una línea en el registro y en la consola, y si 3,5 s después
  sigue igual cierra el turno. A una persona con la barra de respuesta abierta no se le quita la mano antes de 20 s.
- **Diagnóstico de turnos parados.** `turn_unstick.js` guarda los últimos errores internos (`error`, promesas rechazadas,
  `console.error`) y los añade a la línea del registro cuando libera un turno; `__turnUnstick.dump()` imprime y copia al
  portapapeles el estado (turno, fase, pila, barras abiertas, campos, últimas 14 líneas del registro y errores).
Pruebas nuevas: `tests/turn_unstick.mjs` (8), `tests/stack_ask.mjs` (6), `tests/pw_loyalty.mjs` (8), `tests/zoom_abilities.mjs` (7), `tests/mana_plan.mjs` (5); `play_hub.mjs` ajustado.
`sw.js` → `2026-12-20-011`. **No verificado en navegador real.**

## v23 · Pantalla «Jugar» ordenada y mesa más ligera (20/12/2026)

**Jugar.** `js/herald_play_hub.js` + `css/herald_play_hub.css` (ES/EN/FR): guía de turno y reglas en 2 minutos, cuatro
tarjetas de modo (Reto diario recomendado y con botón grande, Campaña, Partida libre, Horda) con duración, preparación y
público, y solo el panel del modo elegido, con sus pasos numerados. Reubica `#jDaily`, `#jCampaign`, `#jSetup`, `#jHorde`
(se adopta al aparecer), `#jHistory` y `#jMeta`; no toca la lógica. El modo elegido se recuerda (`herald_play_mode`).

**Rendimiento de la mesa.**
- Fuera los `backdrop-filter` de etiquetas, P/R, palabras clave, zonas y panel lateral (`visual_upgrade.css`) y de los raíles
  (`captain_board.css`, `arena_mat.css`); fuera `drop-shadow`/`filter` y `mix-blend-mode` por carta (v19, `board.css`).
- Sin `perspective`/`preserve-3d` en la mesa y las cartas; sin animaciones infinitas que repintan (brillo de zonas, destello,
  pulso de fase, destino de arrastre). Flotado de cartas y pulsos solo con `html[data-hfx="high"]`. El ripple anima `transform`,
  no `width/height`.
- Cartas del campo y de la mano con la imagen pequeña (146 px) en vez de la de 488 px.
- `board_motion.js`: observador incremental por frame (antes `querySelectorAll` de toda la página en cada mutación); inclinación
  solo con ratón y calidad media/alta. `herald_a11y.js`: barrido espaciado a 350 ms jugando y sin reaccionar a los efectos.
- `board_cinematic_v21.js` publica `data-hfx`; `HeraldFX.quality(q, persist)`.
- `js/board_perf_v23.js`: en modo Auto baja la calidad si la mediana de frame supera 26 ms; botón «Efectos» en la mesa.

`tests/play_hub.mjs` (10 comprobaciones jsdom). `node tests/rules.mjs` → 570; `tests/cinematic_v22.mjs` → 32. `sw.js` sube a
`2026-12-20-006`. **No verificado en navegador real**: el aspecto sin filtros y los FPS hay que mirarlos a ojo.

## v22 · Capa cinematográfica corregida (20/12/2026)

Revisión de `js/board_cinematic_v21.js` (v21 no funcionaba como se describía). Tres fallos reales:

- **`window.G` no existe.** `G` es un `const` global de un script clásico: no es propiedad de `window`. El módulo
  leía `window.G`, veía `undefined` y trataba siempre al jugador como humano (la IA nunca tenía su vuelo ni su dorso).
  Ahora se lee `G` por su nombre desnudo.
- **Selector de destino mal construido.** `$(zona)+' [data-perm=…]'` concatenaba un elemento DOM con un texto
  («[object HTMLDivElement] …»): selector inválido, `DOMException` sin capturar y ningún vuelo. Ahora se busca la carta
  nueva por `#jTable .bcard[data-perm="id"]`, y se vuelve a medir al aterrizar.
- **El combate dependía del nodo original.** `resolveCombat` repinta el tablero y el atacante muerto desaparece: el
  impacto se calculaba sobre un nodo desconectado (rect 0,0). Ahora las posiciones se capturan **antes** de llamar al
  motor y se animan copias en la capa `#heraldCineFX`; la carta real se oculta mientras y siempre se restaura (con
  temporizador de seguridad).

Mejoras: permanente nuevo detectado por la carta recién puesta (no por texto del tipo); dorso real de la IA y giro;
sombra y luz ambiental sin `filter` sobre la mesa; chispas reutilizadas (pool); tope de efectos simultáneos y calidad
`low/mid/high` según dispositivo, con bajada automática si el frame mediano pasa de 34 ms
(`HeraldFX.quality('low'|'mid'|'high'|'off')`); `prefers-reduced-motion` respetado; el motor siempre devuelve su
resultado aunque una animación falle; un parche que envuelva las funciones ya no provoca animaciones dobles.

`tests/cinematic_v22.mjs` (jsdom): 32 comprobaciones. Contra el v21 original falla (sin vuelo + excepción).
`node tests/rules.mjs` → 570 en verde. `sw.js` sube a `2026-12-20-005` y precachea los 4 archivos del tablero.
**No verificado en navegador real**: la prueba usa jsdom con la API de animación simulada; el aspecto, la fluidez y
los FPS en móvil hay que revisarlos a ojo.

## Capa de efectos continuos: tipo y control (20/12/2026)

Cierra la segunda mitad de la fase 4 de `PLAN-REGLAS.md`. Nuevo archivo `js/rules_continuous.js` (cargado al final de `index.html`, en `PRECACHE`; `sw.js` sube a `2026-12-20-005`).

- **Tipos básicos de tierra extra:** Urborg, Tomb of Yawgmoth y Yavimaya, Cradle of Growth dan su tipo básico a todas las tierras; Dryad of the Ilysian Grove a todas y Prismatic Omen solo a las tuyas. `manaUnits` y `landMana` añaden las unidades y colores de esos tipos sin repetir los que la tierra ya da.
- **Auras que cambian el tipo:** Imprisoned in the Moon (tierra incolora con {T}: Add {C} y sin habilidades), Song of the Dryads (tierra básica Forest), One with the Stars (encantamiento), Minimus Containment (Treasure) y Sugar Coat (Food); subtipos de Frogify, Deep Freeze, Kenrith's Transformation, Witness Protection, Eaten by Piranhas, Ichthyomorphosis, Noggle the Mind… y el Vehicle que pasa a criatura con Aerial Modification y Siege Modification. Al salir el Aura se recupera la carta original.
- **Auras que cambian el control:** «You control enchanted creature/permanent/…» (Confiscate, Control Magic, In Bolas's Clutches, Lay Claim, Enslave, Kitnap, Illusory Gains, Tractor Beam…). El huésped pasa al campo de quien controla el Aura; si el Aura sale, vuelve al campo de su dueño. Con dos Auras de control gana la de id más alto (marca de tiempo aproximada).
- **Energía en el panel:** `manaSummary` muestra «⚡ N» junto al maná cuando hay contadores de energía, con el texto en ES/EN/FR.
- Aproximaciones en `PLAN-REGLAS.md` (sección 0): el tipo de tierra no cambia la condición de «tierra básica» para búsquedas; una carta muerta bajo control ajeno va al cementerio de quien la controla; no hay marcas de tiempo reales.
- Pruebas: 8 nuevas en `tests/rules.mjs` (547 en verde). `node tools/forge_gap.mjs`: 185/185, 0 huecos, código 0. No se abrió el juego en el navegador: la parte visual de la energía y el control en partida real no están vistos.

## Lote 2 del resto: las 34 mecánicas restantes (20/12/2026)

El verificador `tools/forge_gap.mjs` pasa de **34 huecos (427 cartas)** a **0 huecos**: War of the Worlds sigue en 80/80 y el resto queda en 167/167 (185/185 en total).

- **`js/rules_rest2.js` (nuevo):**
  - **Foretell:** `foretellInfo`, `doForetell` (paga {2}, exilia boca abajo y marca el turno) y `castForetold` (solo en un turno posterior, por el coste de foretell y sin la línea de foretell).
  - **Aftermath:** detecta la cara trasera con aftermath en cartas partidas (`faces` o texto con `//`) y la lanza desde el cementerio; después la exilia.
  - **Spree / Tiered / Escalate:** lectura de modos y costes adicionales; coste combinado en `costOf`; resolución solo de los modos elegidos; selector web con búsqueda/chips cuando hay `window.SELECT` disponible; la IA elige los modos que puede pagar. Escalate suma su coste por cada modo extra.
  - **Backup:** al entrar pone N contadores a otra criatura propia (o a sí misma si no hay otra), le añade las palabras clave y le añade el texto de habilidades hasta el final del turno; se restaura el texto al final del turno.
  - **Craft:** exilia el material (artefacto del campo o del cementerio) y la propia carta, paga el coste y devuelve la cara trasera transformada; si no hay cara trasera, marca `_crafted`.
  - **Improvise:** descuenta el genérico por artefactos girados; en `playFromHand` gira artefactos solo si el maná normal no alcanza y los endereza si el lanzamiento falla.
  - **Embalm / Eternalize:** exilian la criatura del cementerio, crean una ficha copia (blanca Zombie para embalm; 4/4 negra Zombie para eternalize) sin coste de maná y sin la línea de la palabra clave.
  - **Awaken:** `awakenInfo`, `doAwaken` (contadores + tierra criatura Elemental 0/0 con haste) y `awakenCast` con coste de awaken.
  - **Job select:** al entrar crea una ficha 1/1 incolora Hero y equipa el Equipment a esa ficha (`equipTo`).
  - **Mayhem:** lanzar desde el cementerio si la carta se descartó este turno; se envuelve `discardOne` si existe.
  - **Blitz:** coste alternativo, haste, «when this creature dies, draw a card» y sacrificio al final del turno con robo; automático para la IA/piloto y API para el humano.
  - **Surge:** coste alternativo si ya se lanzó otro hechizo este turno; se usa en `playFromHand` cuando el coste de surge es igual o menor.
  - **Beam me up / Emerge / Harmonize / Web-slinging / Sneak:** costes alternativos desde el cementerio o la mano con devolución de criatura, sacrificio o giro; Emerge y Harmonize reducen el genérico por valor de maná o poder; Web-slinging devuelve una criatura girada; Sneak devuelve un atacante y entra girada.
  - **Companion:** valida las condiciones frecuentes del mazo (`companionDeckOk`) y `companionPay` pone la carta en la mano por {3} como conjuro.
  - **Increment:** al lanzar un hechizo, si el maná gastado supera poder o resistencia, pone un +1/+1; se aproxima el gasto con el valor de maná.
  - **Storied:** cuenta artefactos, legendarias y Sagas; con 3+ da la historia duradera para el resto de la partida y responde en `condOk`.
  - **Paradigm:** al resolver exilia la carta y registra su nombre; `paradigmMainPhase` lanza una copia sin pagar en cada primera fase principal.
  - **Devour:** `devourInfo` (incluye «devour land N»), candidatos y sacrificio que suma `multiplicador × sacrificadas` contadores.
  - **Echo / Extort / Fading / Miracle / Split second / Sunburst / Undaunted / Warp / Firebending:** pagar o sacrificar por echo y fading; extort con drenaje 1; milagro solo como primera carta robada; bloqueo de respuestas con split second (`canRespond`); contadores de carga por colores del maná; descuento por oponente; Warp con destierro al final del turno siguiente y lanzamiento posterior desde el destierro; Firebending añade maná rojo que dura hasta el final del combate.
- `index.html` carga `js/rules_rest2.js?v=20261220b`; `sw.js` sube a `VERSION = '2026-12-20-002'` y precachea `js/rules_rest2.js`.
- `tools/forge_gap.mjs`: sondas reales para las 34 mecánicas del lote (más las entradas `spree`/`backup` de frases). `tests/rules.mjs`: 35 pruebas nuevas (529 en total, todas en verde).
- `TAREA-FORGE.md`: registro del bucle 3.
- Aproximaciones anotadas en `PLAN-REGLAS.md`: costes alternativos con el coste impreso, Backup con objetivo automático, Craft sin cara trasera queda marcado, Increment usa el valor de maná, Extort paga siempre que se puede, Paradigm se lanza al llamar a `paradigmMainPhase`, Split second se comprueba con `canRespond`.




## Lote 1 del resto + selector web con filtros (20/12/2026)

El verificador `tools/forge_gap.mjs` baja de 47 huecos (756 cartas) a **34 huecos (427 cartas)**. War of the Worlds sigue en 80/80, 0 huecos; el resto queda en 133/167.

- **`js/rules_select.js` + `css/rules_select.css` (nuevos):** ventana modal reutilizable `window.SELECT.open(...)` con búsqueda, chips de filtro por tipo y lado (mías/suyas), filtros propios, multiselección con orden, total configurable (poder, valor, exiliadas), validación (`validate`), mínimo de total (`minTotal`), botón «Elegir por mí» y `allowSkip`. Las funciones puras `filterOptions`, `totalOf` y `defaultAi` se prueban en Node.
- **`js/rules_wow.js` conectado al selector:** Forage (elegir 3 cartas del cementerio o una Comida), mano revelada de Thought-Stalker Warlock (tierras deshabilitadas), objetivo de Nameless Inversion, criatura a copiar de Omni-Changeling, pareja de Conspire (comparten color) y coste Forage de habilidades activadas. La IA mantiene la elección automática.
- **`js/rules_rest1.js` (nuevo):**
  - **Devoid:** la carta queda incolora y conserva `ci`; se aplica también en `normCard`.
  - **Skulk:** `canItBlock`, `aiBlocks` y `resolveCombat` impiden bloquear con criaturas de mayor poder.
  - **Decayed:** no puede bloquear y se sacrifica al terminar el combate.
  - **Celebration:** cuenta permanentes no tierra que entraron este turno (no las tierras), condición en `condOk`, bonus estático (Armory Mice) y disparos de ataque/entrada/fin de paso sencillos.
  - **Ascend:** con 10+ permanentes obtienes la bendición de la ciudad para el resto de la partida; `condOk` responde a las condiciones y las habilidades «activate only if you have the city's blessing» se bloquean sin ella.
  - **Enrage:** detecta el daño por diferencia de `dmg` en hechizos, combate y `RULES.dealDamage`; resuelve contadores, vida, tokens, copia, daño, girar/enderezar, sacrificio, destierro temporal, maná y búsqueda de básica.
  - **Mobilize:** al atacar crea N fichas 1/1 rojas Warrior giradas y atacando (también `Mobilize X` por criaturas en el cementerio); entran en el combate actual y se sacrifican al inicio del siguiente turno vía `END_TURN_HOOKS`.
  - **Start your engines! / max speed:** velocidad 0→4; empieza en 1, sube una vez por turno propio cuando un rival pierde vida y se muestra en la cabecera de cada jugador. Las cláusulas «Max speed —» solo están activas a velocidad 4 (estáticas +N/+N, palabras clave, disparos y habilidades activadas bloqueadas).
  - **Saddle:** botón sobre el Mount, selector de criaturas propias no giradas con poder total ≥ N; el Mount queda ensillado hasta el final del turno y los disparos «attacks while saddled» se resuelven.
  - **Teamwork:** coste adicional opcional con selector y poder total ≥ N; las criaturas giradas disparan «becomes tapped to pay a teamwork cost»; el texto «choose both instead» / «instead» se reescribe según si se pagó.
  - **Delve:** selector de cartas del cementerio (o elección automática de la IA); las exiliadas descuentan {1} al genérico con `costOf`; vale también para «Spells you cast have delve» (Teval).
  - **Station:** botón sobre Spacecraft/Planet, selector de otra criatura propia para girar y poner contadores de carga igual a su poder; umbrales `N+` activan palabras clave/bonus, convierten en criatura artefacto al umbral indicado y bloquean habilidades de umbral inactivo.
- `index.html` carga `rules_select.css`, `rules_select.js` y `rules_rest1.js` con `?v=20261220a`; `rules_wow.js` sube a `20261220a`. `sw.js` sube a `VERSION = '2026-12-20-001'` y precachea los archivos nuevos.
- `tools/forge_gap.mjs`: sondas reales para las 12 mecánicas del lote (y para Start your engines / Decayed). `tests/rules.mjs`: 14 pruebas nuevas (494 en total, todas en verde).
- `TAREA-FORGE.md`: sección de revisiones globales cada **Z = 5 bucles** con lista de comprobación y registro de bucles.
- Aproximaciones anotadas en `PLAN-REGLAS.md`: Enrage exige que la criatura sobreviva y usa objetivos heurísticos; Mobilize sacrifica al empezar el turno siguiente; Station y Saddle tienen botón para el humano y la IA no activa Station sola; Teamwork con frases «instead» irregulares; Delve de Teval se aplica a hechizos propios.

## War of the Worlds: huecos de reglas cerrados (19/12/2026)

El verificador `tools/forge_gap.mjs` ahora lee solo el código que carga la página (`<script src>` de `index.html`), no todos los `js/rules_*.js`: dejó de contar `js/rules_sets10.js`, que no estaba cargado. Con la medida real, War of the Worlds tenía 6 huecos (59 cartas).

- **`js/rules_wow.js` (nuevo):**
  - **Changeling (22 cartas):** el permanente es de todos los tipos de criatura; también las fichas 1/1 Shapeshifter (Crib Swap, Personify), el equipo Stalactite Dagger y Omni-Changeling (entra como copia con changeling). Nameless Inversion da +3/-3 y quita todos los tipos de criatura hasta el final del turno.
  - **Adamant (17 cartas de ELD):** color indicado y variante «three mana of the same color» (Henge Walker, Clockwork Servant). Se apunta el color del maná pagado al lanzar; la cláusula se reescribe o se quita antes de resolver. Incluye «instead» (Slaying Fire, Once and Future), mill, Comida, vidas, vigilancia, scry y daño a controlador.
  - **Forage (8 cartas de BLB):** exiliar tres cartas del cementerio o sacrificar una Comida; «you may forage» al entrar, al empezar el combate y «Whenever you forage»; coste «forage or pay {B}» de Feed the Cycle; coste Forage de habilidades activadas (Camellia).
  - **Valiant (9 cartas de BLB):** una vez por turno cuando un hechizo o habilidad propio apunta a la criatura; los 9 efectos (contador, +1/+0 a Ratones, girar rival, +0/+2, +1/+0 y primero con scry, descartar y robar, mirar las 5 de arriba, exiliar la de arriba).
  - **Reveal their hand:** Thought-Stalker Warlock (BLB, mira si el rival perdió vida este turno) y Atemsis, All-Seeing (M20, seis valores de maná distintos en la mano hacen perder al rival).
  - **Conspire:** Raiding Schemes (ECL) da conspire a cada hechizo no criatura; se giran dos criaturas propias no giradas que compartan color con el hechizo y se resuelve una copia con los mismos objetivos.
- `index.html` y `sw.js` cargan y cachean la capa nueva. `sw.js` sube a `2026-12-19-135`.
- `tests/rules.mjs`: 8 pruebas nuevas de la capa (480 en total, todas en verde). `node tools/forge_gap.mjs`: War of the Worlds 80/80 mecánicas, 0 huecos.
- Aproximaciones anotadas en `PLAN-REGLAS.md`: Forage automático, Conspire sin elegir objetivos nuevos, Osteomancer Adept y Thornvault Forager parciales, y Celestial Reunion / coste Behold del flashback de Kindle the Inner Flame fuera de esta capa.

## Habilidades perennes y acciones de palabra clave (18/12/2026)

Se auditó cada habilidad perenne y cada acción de palabra clave con el motor real (`python3 tools/evergreen_check.py`, 48 escenarios en la primera pasada; fallaban 5 casos reales).

**Ya estaban bien:** Deathtouch, Defender, Double strike, First strike, Flash, Flying/Reach (IA y arena), Haste (incluido el mareo de las criaturas de maná), Hexproof, Indestructible, Lifelink (combate, doble golpe y bloqueador), Menace, Protection en combate, Trample (con deathtouch, daño previo y bloqueo doble), Vigilance, Enchant (Aura con bonificación y caída al morir la criatura), Sacrifice, Exile, Create, Mill, Tap/Untap, Scry y Surveil.

**Corregido:**
- **Ward:** si no podías pagar el coste, el hechizo se resolvía igual. El motor consulta los objetivos dos veces seguidas y el «sello» contra el doble pago devolvía «válido» en la segunda (`js/rules_core.js`).
- **Protection y «hexproof from [color]» frente a hechizos:** los filtros de objetivo leían `G._src.card`, que no existe (`G._src` guarda solo los colores), así que nunca vetaban nada. Ahora se guarda la carta origen en `G._srcCard`.
- **Bloqueos ilegales en `resolveCombat`:** un bloqueador sin flying/reach contra un volador, un bloqueador girado, una criatura «can't be blocked» o un «can't block» ya no bloquean (`js/rules_evergreen.js`).
- **Fight:** el daño ignoraba Deathtouch, Lifelink y Protection. Ahora es simultáneo y respeta las tres.
- **Equip:** el equipo solo se anexaba al entrar. Ahora es una habilidad activada a velocidad de conjuro (tu turno, fuera de combate, pila vacía): botón «⚔ Equipar» sobre el equipo con selector de criatura, coste real, calificadores («Equip legendary creature {3}») y sin poder equipar a una criatura con protección contra el equipo. La IA mueve el equipo a su mejor criatura si la mejora es de 2 de fuerza o más.
- `tests/rules_evergreen.mjs` (14 pruebas). `sw.js` sube a la versión 133 y cachea `js/rules_evergreen.js`.

### Segunda ronda (18/12/2026): interacciones y costes adicionales

- **Exilio «hasta que salga del campo»** (Banishing Light, Prison Realm, Seal Away, Liminal Hold…): `rules_banish.js` estaba bien escrito, pero otra capa lo esquivaba y el motor base exiliaba **para siempre**. Ahora la carta vuelve al salir la fuente. Además `rules_banish` entiende «tapped» (Seal Away), «other target» (Werefox Bodyguard), «non-Fox» y el exilio masivo «exile each…» (Temporary Lockdown).
- **Bargain nunca se pagaba:** `rules_sets2.js` llamaba a un `sacrifice` global que no existe, así que el bonus «if this spell was bargained» no se activaba jamás (22 cartas). Ahora se sacrifica una ficha, o un artefacto/encantamiento de valor ≤ 1 (no se tira una carta buena por un bonus pequeño).
- **`forge_compat.js` aplicaba siempre las cláusulas condicionadas a un coste opcional** («if this spell was bargained/kicked», adamant…), aunque no se hubieran pagado; ahora las deja a la capa que resuelve ese coste.
- **Behold (Lorwyn Eclipsed, 12 cartas monocolor):** «behold a Kithkin», «and exile it» (lo exiliado vuelve a la mano cuando la criatura deja el campo) y «or pay {2}» (sin candidato se paga; con candidato sale gratis). Sin candidato ni maná, no se puede lanzar. Se elige la carta/permanente más débil; no hay selector de coste.
- **Adamant (Throne of Eldraine, 15 cartas):** antes no existía y su bonus se aplicaba siempre. Se mira qué fuentes se giraron para pagar: hacen falta tres manás del color indicado (bonus y contador +1/+1 al entrar).
- **«Target creature you control deals damage equal to its power»** ahora respeta Deathtouch (Bite Down con un 1/1 con deathtouch mata).
- Comprobados y correctos: Constellation, Eerie, Landfall, Vivid (reducción de coste), Convoke, Impending, Kicker, Aura sobre criatura rival, mover equipo, indestructible frente a «destroy all», doble golpe + arrollar, dañar primero frente a deathtouch.
- Sigue pendiente: Changeling como «todos los tipos» (9 cartas), Aura «Enchant player» (Grievous Wound) y los «it fights» sin objetivo propio.
- `tools/evergreen_check.py` pasa de 48 a 155 escenarios.

### Cartas reportadas (19/12/2026): Searslicer Goblin, Imperious Perfect, Cat Collector

- **Searslicer Goblin** («Raid — At the beginning of your end step, if you attacked this turn, create a 1/1 Goblin»): el motor solo detectaba los disparadores cuya frase *empezaba* por «At the beginning of…», así que el prefijo de palabra de habilidad («Raid —», «Alliance —»…) los dejaba sin disparar. `findTriggers` ahora quita ese prefijo; la condición «if you attacked this turn» ya la evalúa la capa de condiciones.
- **Cat Collector** («Whenever you gain life for the first time during each of your turns, create a 1/1 Cat»): solo disparaba con hechizos y Comida. **Ganar vida con vínculo vital en combate** (con o sin bloqueo) y con `RULES.gainLife` (la usan varias capas) no avisaba a «whenever you gain life». Además no se respetaba «la primera vez en cada uno de tus turnos» (creaba un gato por cada ganancia) ni «tus turnos» (disparaba también en el turno rival). Todo corregido, sin doble disparo cuando una ganancia ya avisó por su cuenta.
- **Imperious Perfect** («{G}, {T}: Create a 1/1 Elf Warrior»): la habilidad funciona (botón «◈» sobre la carta y panel al seleccionarla, también tras pasar turnos), pero mientras la criatura tiene **mareo de invocación** no aparecía ningún botón y parecía que no tenía habilidad. Ahora sale un botón «◈» atenuado y el aviso dice el motivo (mareo de invocación, girada o sin maná). Si en tu partida falla estando enderezada, sin mareo y con un Bosque sin girar, dime en qué turno y con qué tierras, porque no he podido reproducirlo.
- **Descubierto de paso:** «Whenever you draw a card» disparaba **dos veces** (el motor y `rules_drawtrig.js` resolvían la misma frase) y «draw two cards» disparaba una sola vez; ahora una por carta robada. Las cartas con Alliance y «you gain N life» ganaban la vida doble (`rules_core.js` y `rules_more.js`).
- 23 escenarios nuevos en `tools/evergreen_check.py` (disparadores con redacción moderna, Raid, Alliance, robar, ganar vida).

### Tercera ronda (19/12/2026): familias que quedaban

- **Contadores:** «put N -1/-1 counters on target creature» con cualquier N (antes solo hasta tres) y **contadores de escudo** de un hechizo («Put a shield counter on target creature»). El contador de escudo ahora también absorbe el **daño letal** (combate y hechizos), no solo «destroy».
- **Contadores +1/+1 con dígito, «four», «five» o una X ya resuelta:** el motor base solo reconocía «a/two/three», así que **todos los hechizos «X +1/+1 counters» no hacían nada**.
- **«The owner puts it on the top or bottom of their library»** (Vanish from Sight, Desynchronize).
- **«Put all creature cards from all graveyards onto the battlefield under your control»** (Rise of the Dark Realms).
- **Buscar «up to two basic land cards and/or Gate cards»** al campo girado (Circuitous Route).
- **«Has base power and toughness 4/4 and gains flying and hexproof»** (Water Wings).
- **«Untap all creatures you control. Creatures you control with flying get +2/+2»** (Rally of Wings): el filtro «with flying» tras «you control» fallaba.
- **Aturdir «artifacts and/or creatures»** (Involuntary Cooldown).
- **Varias criaturas que hacen daño igual a su fuerza** («Tap one or two target untapped creatures you control. They each deal damage…», «up to two target creatures you control each deal…»).
- Comprobados y correctos: hechizos con X (daño, robo, fichas, −X/−X, vida, pérdida de vida, búsqueda por valor de maná, «{X}{X}»; los lanza la IA por `castFromHand` y el jugador por el selector de X de la interfaz) y la prevención de daño de criaturas.
- Con esto, las cartas monocolor sin efecto visible en la prueba bajan de 396 a 293 (de las 2.773).
- Sigue pendiente: mirar y exiliar con «you may cast the exiled card» (Feral Encounter, Keldon Flamesage, Discover the Impossible).

## Reglas de las cartas monocolor (17/12/2026)

Se midió con el motor real: se lanzó cada carta monocolor (sin artefactos, tierras ni multicolor) de los 16 sets jugables, con su texto de Forge, y se anotaron las que no hacían nada. De 2.773 cartas, **396 se resolvían sin ningún efecto visible**; ahora son **305** (−91), y gran parte de las que quedan son límites de la prueba (no hay artefactos que destruir, ni atacantes, ni objetivos válidos). Forge solo se usó como **referencia de qué falta**; el código es propio (`js/rules_mono.js`).

- **Pumps con palabras clave, X y negativos**: «gets +2/+2 and gains hexproof and indestructible», «gets +3/-3», «-X/-X where X is your devotion to black», «up to two target creatures each get…», «creatures you control get +1/+3… Untap them». Antes no hacían nada o solo hacían la mitad.
- **«Target creature you control deals damage equal to its power to target creature you don't control»** (Bite Down, Ram Through…) y **daño «igual a»** un recuento («equal to the number of creatures you control»).
- **Mirar las N primeras cartas** (Impulse, Anticipate, Commune with Nature, Silhana Wayfinder…), con filtro por tipo y el resto abajo o al cementerio.
- **Buscar en la biblioteca** (tierra básica, tipo, subtipo, valor de maná, «basic land or Gate») a la mano o al campo.
- **Volver del cementerio** a la mano o al campo (uno, «hasta N», «todas las de valor ≤ 2»).
- **Rebote** («return target … to its owner's hand») y **destruir** artefacto, encantamiento, tierra o planeswalker.
- **Vida/robo con «where X is…»** (Gray Merchant, «you gain life equal to your devotion», «draw X cards»), **amasar** al entrar y **contadores de palabra clave**.
- **Aturdimiento** (stun): la criatura girada no se endereza una fase de enderezar.
- **«Gain control… until end of turn»** (Act of Treason, Claim the Firstborn…): ahora la criatura vuelve a su dueño (o se sacrifica) al acabar el turno.
- **Error previo corregido** (`forge_compat.js`): los efectos de «gain control» lanzaban una excepción (`root.G` no existe) tras mover la criatura.
- **Selectores sin pisarse**: si un hechizo pide objetivo y además tiene «Scry N», la elección del objetivo se resuelve antes de abrir el scry (antes el segundo selector borraba el primero).
- Lo que la capa no entiende (condiciones «if», «unless», «for each»…) **no se toca** y sigue el comportamiento anterior.
- `tests/rules_mono.mjs` (30 pruebas) y `tools/mono_check.py` (27 escenarios con el motor real en Chromium). `tests/rules.mjs` sigue en 472. `sw.js` sube a la versión 132 y cachea `js/rules_mono.js`.
- Lo que sigue pendiente, por familias, en `INFORME-MONO.md`.

## Etiquetas +X/+X en las cartas (15/12/2026)

Antes la carta solo enseñaba el total («5/3»). Ahora cada fuente de bonificación aparece además como una etiqueta sobre la carta (`js/pt_tags.js` + `css/pt_tags.css`, enlazados en `index.html`; se desactivan quitando esas dos líneas). El total sigue siendo el del motor (`pwOf`/`thOf`).

- **Cada fuente tiene forma y color** (no solo color): ● contadores (dorada), ○ hasta fin de turno (azul), ▲ efecto permanente (verde azulado), ■ equipo con su nombre (violeta), ◆ aura con su nombre (rosa), ▲ efecto continuo (verde; señores, devoción, efectos de set…). Los negativos salen en rojo.
- **Se muestran hasta 3 etiquetas**; si hay más, una de «+N más».
- **El total se colorea** (verde si sube respecto a la base, rojo si baja) y su tooltip explica la suma: «Base 3/3 · Contadores +1/+1 · Equipo (Sword) +2/+2 = 6/6».
- **Vista ampliada**: bloque con la base y todas las etiquetas con su descripción.
- **Es fiel al motor**: lo que no se puede atribuir con seguridad (señores, devoción, sets…) se calcula por diferencia con el total real de `bonusOf`, así que nunca se inventa ni se pierde un punto aunque otras capas añadan bonificaciones.
- Funciona en ES, EN y FR, en escritorio y móvil; `permSig` incluye las etiquetas para que la carta se repinte al cambiar.
- `tests/rules.mjs`: 472 pruebas (9 nuevas). `sw.js` sube a la versión 131 y cachea los dos archivos.

## Revisión de reglas de juego (15/12/2026)

Auditoría con escenarios sobre el motor real (combate, apertura, mulligan, impuesto del heraldo, retorno a la zona de mando, vida y victoria, bloqueos, efectos masivos). Combate base, apertura, mulligan, impuesto del heraldo y jugada de tierra ya eran correctos. Corregido:

- **Vida negativa en mesa de 3-4** (`clampLives`, `rules_core.js`): se recortaba a 0 en los asientos 0 y 1. Ahora se conserva (regla «puntos negativos»).
- **Tablas** (`checkLife` + `endDraw`, `index.html`): en duelo, si los dos llegan a 0 a la vez es empate (CR 104.4a) en lugar de derrota; en mesa de 3-4, si nadie queda en positivo también. No cuenta en historial, campaña, diario ni logros, y no suena el jingle de victoria.
- **Eliminados que seguían contando** como «con vidas positivas» en mesa de 3-4: ahora solo cuentan los que siguen en la mesa.
- **«No puedes perder la partida»** ahora se respeta también cuando el rival está a 0 a la vez.
- **Primer robo de la IA** (`aiTurnForSeat`): en duelo, quien empieza no roba en su primer turno; la IA robaba. Corregida también una referencia rota (`seatIdx`) en `aiTurn`.
- **Bloqueo del jugador** (`startBlocks`, `askBlocks`, `js/block_arena.js`): antes no se podía bloquear criaturas con amenaza y solo había un bloqueador por atacante. Ahora se admiten varios bloqueadores por atacante y la amenaza exige dos o más; si queda uno solo, se avisa y ese bloqueo no se hace.
- **Efectos masivos** (nuevo `js/herald_mass.js`): «destroy all creatures with power 4 or greater» destruía todas las criaturas; ahora aplica el filtro (tipo, girada/atacando/bloqueando, fuerza, resistencia, valor de maná, palabras clave, quién las controla). Nuevos: «exile all», «return all … to their owners' hands», «put all … on the bottom of their owners' libraries», y «each creature gets -X/-X until end of turn» (antes afectaba a un solo objetivo). Si la frase tiene algo que no entiende, no la toca. El heraldo vuelve siempre a la zona de mando.
- **Sacrificio forzado**: «target opponent sacrifices a creature» no se reconocía (solo «player»).
- **Fin de turno** (`herald_rules_fix.js`): el daño y los efectos «hasta fin de turno» caducan al terminar cada turno, para los dos jugadores (antes, al desenderezar su dueño). «Cada criatura obtiene −X/−X» se anota como temporal, no queda permanente.
- **Un solo objetivo → biblioteca** (`herald_mass.js`): «put target … on top of / on the bottom of its owner's library», «… into its owner's library second from the top» y «the owner of target … shuffles it into their library» (Chaos Warp, sin la parte de revelar). Respeta hexproof y protección; el jugador elige entre varios objetivos; el heraldo vuelve a la zona de mando.
- **Sacrificio forzado**: el selector ya no se puede cerrar con «×» (se podía evitar el efecto).
- **Amenaza y la IA** (`ai_upgrade.js`): la IA ya no intenta bloqueos sueltos ilegales contra amenaza y hace dobles bloqueos legales. Corregido también el cálculo de «conecta» (disparadores de daño al jugador) para listas de bloqueadores y amenaza.
- `tests/rules.mjs`: 463 pruebas (37 nuevas). `sw.js` sube a la versión 130 y cachea `js/herald_mass.js`.

Pendiente conocido: «shuffle target creature into its owner's library» con esa redacción literal no existe como carta real, así que no se ha añadido; Chaos Warp no revela ni pone en juego la carta superior.

## Mejora de usabilidad, accesibilidad y diseño adaptable (13/12/2026)

Solo cambia la presentación: no se ha tocado ningún texto ni la mesa de juego. Archivos nuevos: `css/ux_pro.css` (se carga la última) y `js/ux_pro.js`, enlazados al final de `index.html`; se desactivan quitando esas dos líneas.

- **Móvil que funciona de verdad:** faltaba `<meta name="viewport">`, así que los teléfonos renderizaban la página a 980 px. Añadida.
- **Barra de navegación inferior en móvil** con iconos y etiquetas legibles; la sección activa se mantiene a la vista.
- **Idioma accesible en móvil:** `board.css` ocultaba el selector de idioma y de cartas por debajo de 700 px; vuelven a verse en la cabecera.
- **Contenedor único (1240 px):** una regla pensada para el constructor (`#hp-main:has(.tabp.on)`) dejaba todas las secciones a todo el ancho. Ahora cada sección se centra y comparte márgenes.
- **Cabecera de escritorio** en minúsculas, 14 px, con objetivos de 44 px; en tabletas la navegación pasa a una segunda fila deslizable.
- **Legibilidad:** texto base 16,5 px, más contraste en el gris secundario, etiquetas mínimas de 12 px, medida de lectura limitada.
- **Accesibilidad:** foco visible de 3 px en todo, controles de al menos 44 px en táctil, campos a 16 px (iOS no hace zoom), `prefers-contrast` y `prefers-reduced-motion`.
- **Botones flotantes** (sonido, ayuda, atajos, subir, accesibilidad, paginador del documento) reubicados para no taparse entre sí ni con la barra inferior.
- **Rejillas responsivas:** portada, reglas (3, 2 o 1 columnas), «Por qué», constructor de mazos (los campos ya no se aplastan), tabla de Sets (con sombras de desplazamiento y cabecera fija), Jugar (dos columnas, lo principal arriba) e Imprimir.
- `sw.js` sube a la versión 128 y cachea los dos archivos nuevos.

## Campaña: capítulo 11, el jefe final (13/12/2026)

Tras los diez gremios llega **Nicol Bolas**. El capítulo 11 (`js/herald_campaign.js`) usa un mazo de **War of the Spark** en Grixis (azul, negro y rojo) y su heraldo es **Nicol Bolas, Dragon-God**, un planeswalker: el único rival multicolor de la campaña.

El mazo se arma aparte de los gremios porque tiene tres colores y el heraldo no es una criatura: 23 cartas y 17 tierras (6 islas, 6 pantanos, 5 montañas). Lleva a Bolas, sus cartas de firma (Bolas's Citadel, God-Eternal Kefnet, God-Eternal Bontu, Enter the God-Eternals, Widespread Brutality, Deliver Unto Evil), cinco planeswalkers y una curva de criaturas 4 / 6 / 5. Una revisión posterior quitó de la lista a God-Eternal Rhonas y Oketra, que son verdes y blancas y no entran en Grixis. El nivel del capítulo es «jefe final» y el botón pasa a «Campaña terminada» al ganarlo.

Probado en la página: el capítulo 11 sale como «Nicol Bolas · azul + negro + rojo · jefe final · heraldo: Nicol Bolas, Dragon-God»; el mazo tiene 40 cartas con el heraldo dentro, arranca la partida («Capítulo 11 de 11: rival azul + negro + rojo») y el planeswalker se lanza desde la zona de mando: «Nicol Bolas, Dragon-God entra con 4 de lealtad». Al ganar, la campaña queda en 11 de 11, suena la medalla y el botón se desactiva. `node tests/rules.mjs` → 426 en verde. `sw.js` sube a `2026-12-13-126`.

## Un solo idioma: documento, generador y «Jugar» (13/12/2026)

La capa que pinta su propio texto nunca recibía el aviso de cambio de idioma: `setLang` llamaba a `applyI18n` y nadie escuchaba. Ahora `setLang` lanza el evento `langchange`, y las capas que lo necesitan repintan al momento.

- **Documento** (`js/cap_doc.js`): fuera los botones ES/EN/FR propios y el `localStorage` `heraldo:doclang`. El documento sigue el idioma de la cabecera y repinta al cambiarlo, en el mismo capítulo si existe en ese idioma.
- **Generador** (`js/cap_gen.js`): todos los textos del panel y de los avisos salen de su diccionario (ES/EN/FR), incluidos los estados, la lista de colecciones, el botón de repetir sobre y las estadísticas del sobre. Al cambiar el idioma se rehacen el panel, los sobres ya generados y la lista de colecciones.
- **Jugar**: los rótulos fijos del desafío del día y de la campaña van por `data-i18n` (claves `jd.*` y `cmq.*`). Los textos dinámicos de `js/herald_daily.js` y `js/herald_campaign.js` pasan por un diccionario propio: racha, meta del día, estados, avisos, confirmaciones, capítulos, niveles de dificultad, medallas y nombres de color. La campaña rehace los mazos al cambiar de idioma porque el nombre del mazo lo lleva dentro. El modo horda ya tenía los tres idiomas; solo le faltaba escuchar el aviso.

Probado en la página con EN, FR y vuelta a ES: el documento cambia de texto y ya no tiene botones propios; el generador dice «Generate 5 packs» y «Premier set (Scryfall)»; el día pasa a «Daily challenge · Play the challenge» y la campaña a «Ten guilds of Ravnica, one per chapter · Start campaign», con la lista de capítulos en inglés; la horda muestra «Comment ça marche et comment gagner». `node tests/rules.mjs` → 426 en verde. `sw.js` sube a `2026-12-13-125`.

## Generador de sobres con criterio de draft (13/12/2026)

Nuevo motor `js/pack_ai.js`: puntúa cada carta por **valor** (cuerpo frente a coste, palabras clave, tipo de efecto, rareza), **sinergia** con lo que ya hay en el sobre (misma palabra clave, mismo tema, huecos de función) y **curva**. Monta los 12 hechizos del sobre con 8 criaturas repartidas 3 / 3 / 2 por coste, al menos un quitador, una fuente de valor y dos candidatas a heraldo, con topes de dos raras, una mítica, una Aura, un Equipo y un Defensor. Sortea entre las cuatro mejores para que dos sobres no salgan iguales; con semilla fija se repite.

El editor de colecciones tiene ahora el panel **«La mejor carta para este sobre»**: dice cuál es la mejor que queda, su nota sobre 10 y hasta cuatro motivos (valor, hueco de quitador, hueco de curva, tema compartido, heraldo), y un botón para añadirla.

Medido con 60 sobres por color y set en FDN, DOM, GRN, NEO y STX: el generador pone quitador, valor y dos heraldos en el 100 % de los sobres; 12 cartas al azar fallan el quitador en el 8-25 % y los dos heraldos en el 7-29 %. La sinergia media sube de 0,67-0,77 a 0,91-1,03 y el valor medio por carta entre 0,05 y 0,62 puntos. El estudio completo, con el modelo y los números, está en `ESTUDIO-SOBRES.md`.

Probado en la página: «Generar 5 sobres» da 20 cartas por color (8 básicas + 12), y en el editor el panel sugiere «Sun-Blessed Healer» y el botón la añade (19 → 20 en el sobre W). `node tests/rules.mjs` → 426 en verde. `sw.js` sube a `2026-12-13-124` y precarga `js/pack_ai.js`.

## Campaña: los diez gremios de Rávnica (13/12/2026)

La campaña deja de ser tres duelos y pasa a ser **diez capítulos, uno por gremio de Rávnica**, con cartas de GRN y RNA (`js/herald_campaign.js`). El rival de cada capítulo es el gremio con su heraldo icónico al mando: Aurelia (Boros), Lazav (Dimir), Izoni (Golgari), Niv-Mizzet (Izzet), Trostani (Selesnya), Lavinia (Azorius), Nikya (Gruul), Teysa (Orzhov), Rakdos (Rakdos) y Vannifar (Simic).

Cada mazo de gremio se arma con las cartas de sus dos colores en GRN o RNA y el heraldo entra siempre, aunque el nivel del capítulo no deje raras; también entran dos cartas de firma (Tajic, Judith, Hydroid Krasis…). El nivel sube como antes: capítulos 1-3 sin raras ni míticas, 4-6 sin míticas, 7-10 con todo. Tu mazo no cambia: sale de tu colección o del set del día.

Probado en la página: los diez mazos tienen 40 cartas, el heraldo es el capitán y está en el mazo; el capítulo 1 arranca («Capítulo 1 de 10: rival blanco + rojo») y al ganar pasa al 2 con «Continuar · capítulo 2». `node tests/rules.mjs` → 426 en verde. `sw.js` sube a `2026-12-13-123`.

## Orden A-Z/maná, tabla por rival y nombres en tu idioma (13/12/2026)

- **«Cartas legales»** (`js/herald_cards.js`): dos botones nuevos, «A-Z» y «Maná», junto a los colores. A-Z ordena por el nombre que se enseña (el del idioma de las cartas); Maná ordena por coste y, a igual coste, por nombre.
- **Metagame** (`js/herald_meta.js`, `css/herald_meta.css`): segunda tabla «Por rival» con partidas, ganadas y porcentaje contra cada personalidad, usando el campo `rival` del historial. Las partidas sin rival no entran.
- **Comprobador** (`js/herald_check.js`): la lista puede venir con los nombres en tu idioma. Se piden a Scryfall (`fetchLocSet`) y se convierten al inglés del pool antes de comparar; el panel lo dice. Con nombres en inglés sigue igual.

Probado en la página: con ES, la lista de 100 con nombres españoles sale válida y la de inglés también; una carta de otro color sigue dando ««Abrade» es de color Rojo y va en Blanco». La tabla muestra «Tamsin la Acaparadora · 2 · 1 · 50 %». `node tests/rules.mjs` → 426 en verde. `sw.js` sube a `2026-12-13-121`.

## Historial: nombre del rival (13/12/2026)

La línea del historial salía como «Rival · Desafío del día…» porque el nombre no se guardaba. La capa del rival borra `RIVAL.current` al cerrar la partida, antes de que el historial lo lea, y además el desafío del día empezaba sin rival elegido. Ahora `js/herald_history.js` se queda el nombre en cuanto hay rival (`RIVAL.persona(id).name`) y, si el arranque no pasó por el enganche del rival, pide uno con `RIVAL.begin()` una sola vez por partida. Las partidas antiguas siguen como estaban («Rival»).

Probado con el desafío del día: la fila queda «Tamsin la Acaparadora · Desafío del día · Lorwyn Eclipsed · UW» y el registro guarda `rival`. `sw.js` sube a `2026-12-13-120`.

## «Cartas legales»: A-Z y nombre en el idioma de las cartas (13/12/2026)

La lista de `js/herald_cards.js` sale ahora de la A a la Z dentro de cada color (antes iba por valor de maná) y cada línea lleva el nombre en el idioma de las cartas elegido en la cabecera («Cartas: auto/ES/EN/FR»), con el inglés detrás: `Relámpago — Lightning Bolt`. El nombre local sale de Scryfall (`printed_name`, con `fetchLocSet`), así que es el de la carta de verdad, no una traducción; si el set no tiene esa impresión en ese idioma, queda el inglés. Con «Cartas: EN» la lista sale solo en inglés. La búsqueda encuentra también por el nombre local.

Probado en la página con FDN: con ES salen 392 cartas desde «Acogedora de gatos — Cat Collector»; con EN, «Adamant Will» y sin guiones; con FR, «À vous de jouer — Make Your Move» y 305 nombres en francés. `sw.js` sube a `2026-12-13-119`.

## NEO, GRN y STX: reglas que faltaban y medida nueva (13/12/2026)

Tres sets del fondo de la tabla. Se miró qué mecánica suya no tenía motor y se volvió a medir su fuerza con el motor actual.

**Capa nueva `js/rules_neo_stx.js`**, cargada tras `rules_static.js`:

- **NEO · «modified»** (13 cartas monocolor). Una criatura está modificada si lleva contadores, un Equipo o un Aura tuya pegado (se leen `ctr`/`mctr`, `equipTo` y `attachTo`). Se engancha donde el motor pregunta: `condOk` («if you control a modified creature», Ambitious Assault), `staticKw` («Modified creatures you control have trample», Kodama of the West Tree) y `bonusOf` («+2/+0 for each other modified creature», Upriser Renegade).
- **STX · magecraft** (15 cartas). El motor ya dispara «Whenever you cast …», pero no «Whenever you cast **or copy** an instant or sorcery spell», así que Archmage Emeritus, Clever Lumimancer, Dragonsguard Elite y compañía no hacían nada. La capa lanza el disparo al resolver el hechizo y resuelve la consecuencia con el propio `applySpell` (robar, contador, +2/+2, ficha, Tesoro, 1 de daño a cada rival, +X/+0 con el valor de maná del hechizo).
- **STX · learn** (19 cartas). Sin mesa auxiliar se juega como «descartas una carta y robas otra».

Fuera, anotado: Guardians of Oboro («can attack as though they didn't have defender»), Flame Discharge («X plus 2 if you controlled a modified creature»), los disparos al atacar o al morir de NEO (Thundering Raiju, Unforgiving One, Akki Ember-Keeper), la parte «reveal a Lesson» de learn y el «target creature can't block» de Smelt-Ward Minotaur.

**Medida** (`js/set_ratings.js`, 50 partidas por pareja, 500 por set, 0 descartadas, tres mazos por pareja con semilla fija):

| Set | Antes (tabla) | Sin la capa | Con la capa | Estrellas |
| --- | --- | --- | --- | --- |
| NEO | 35,5 % | 43,7 % | **41,5 %** (207-292-1) | 1★ |
| GRN | 31,9 % | 41,4 % | **43,1 %** (215-284-1) | 1★ |
| STX | 34,6 % | 31,5 % | **35,1 %** (175-324-1) | 1★ |

La diferencia entre «sin» y «con» está dentro del ruido de 500 partidas (±2 %), salvo STX, que sube 3,6 puntos: sus hechizos ya disparan magecraft y learn. Los tres siguen en 1★ porque el corte de 2★ es el 45 %. `data/herald_strength.js` guarda los números nuevos y la tabla de Sets los enseña en cualquier navegador.

Pruebas: `node tests/rules.mjs` → **426 en verde** (9 nuevas de modified, magecraft y learn). Comprobado en la página con cartas reales del motor: Upriser pasa de +0 a +2/+0 con una criatura modificada, `condOk` dice sí y no, `magecraft` roba una carta y `learn` descarta y roba. `sw.js` sube a `2026-12-13-118` y precarga la capa; el `?v=` de `herald_strength.js` sube a `20261213e`.

## Pie de página sin la línea del formato (13/12/2026)

El pie decía «Brawl · formato oficial de Magic: The Gathering, hecho por jugadores. Cartas y arte: Scryfall / Wizards of the Coast.» y no tiene sentido en Heraldo. Se quita esa línea; el pie solo conserva «Datos en tu navegador · sin cuentas». `sw.js` sube a `2026-12-13-116`.

## Exportar la colección en texto (13/12/2026)

Botón **«Descargar lista (.txt)»** en la galería (`js/herald_gallery.js`): baja la colección a un archivo de texto con una línea por carta y su cantidad, `W - 4 Plains`, agrupado por color y con cabeceras que empiezan por `//`. El comprobador de listas salta esas cabeceras, así que el archivo se puede volver a pegar tal cual y sale válido. El nombre del archivo es el mismo del JSON con extensión `.txt` (`heraldo-fdn-coleccion.txt`) y las palabras «carta/card/carte» siguen el idioma de la web.

Probado en la página: la colección guardada de FDN baja 100 cartas (65 líneas únicas), el texto pegado en el comprobador da «Lista válida: 100 cartas, 20 por color. FDN» y el estado del panel dice el nombre del archivo. Con la web en inglés las cabeceras dicen «100 cards» y «20 cards».

No visto: la bajada real del archivo (el navegador automatizado no confirma descargas) y una captura de pantalla.

## Galería de colecciones con JSON y metagame propio (13/12/2026)

- **`js/herald_gallery.js` y `css/herald_gallery.css`**: panel «Galería» en «Mazos», bajo el comprobador de listas. Elige una colección guardada o la que estás editando y enseña sus cartas con imagen, agrupadas por color, en una rejilla. «Descargar JSON» baja la colección a un archivo (`heraldo-fdn-coleccion.json`) con `{heraldo, name, set, lang, packs}`; «Abrir JSON» lee uno de esos archivos (o las claves cortas del enlace de compartir `n/s/l/p`) y lo carga en el editor. Las imágenes salen de `effectcraft/cache`; como esa caché no trae básicas, las cinco básicas de cada color salen como ficha con su nombre.
- **`js/herald_meta.js` y `css/herald_meta.css`**: panel «Metagame» en «Jugar», bajo el historial. Agrupa las partidas guardadas por pareja de colores (con `pair` nuevo en cada apunte del historial) y enseña partidas, ganadas, porcentaje y turnos de media, ordenado por partidas. Con menos de 5 partidas avisa de que el número es solo una pista. Se actualiza solo: el historial manda un evento `herald:history` al apuntar o borrar.

Probado en la página: la galería enseña 65 cartas únicas de FDN en 5 grupos (13 por color) con 60 imágenes; el archivo JSON sale con nombre `heraldo-fdn-coleccion.json`; `readJson` acepta el formato largo y el corto y rechaza un archivo sin set; el selector pasa de 1 a 2 opciones al leer las guardadas. En «Metagame» una tabla de prueba con cuatro partidas juntó `RB` y `BR` en `BR` (2 partidas, 100 %, 8 turnos) y `WU` al 50 %. Una partida del desafío terminada apuntó `pair:'WU'` y la tabla se actualizó sola. `node --check` bien en los tres archivos y en `sw.js`; `node tests/rules.mjs` → **417 en verde**. `sw.js` sube a `2026-12-13-113` y precarga los archivos nuevos. Datos de prueba borrados.

No visto: captura de pantalla y la bajada real del archivo (se comprobó el nombre y el contenido con la misma función que usa el botón; el navegador automatizado no confirma descargas).

## Cartas legales y lista de baneos, e historial de partidas (13/12/2026)

Dos entregas seguidas, cada una en su archivo.

- **`js/herald_cards.js` y `css/herald_cards.css`**: dos paneles en «Sets». «Cartas legales» deja elegir un set (57 expansiones principales, de la más nueva a la más vieja) y enseña su pool legal, agrupado por color, con el total por color, filtro por color y búsqueda por nombre o tipo. La lista son 392 cartas en FDN y 191 en DOM, que es lo que ya cuenta el editor (monocolor, sin tierras). Las cartas salen de `effectcraft/cache` con `HeraldCache`; Scryfall solo si falta el archivo. Debajo, «Qué no es legal» lista el baneo de **Secret Lairs (SLD)**, los sets que no son expansión principal (53, con su nombre en un desplegable), las cartas multicolores, las incoloras y las tierras no básicas.
- **`js/herald_history.js` y `css/herald_history.css`**: panel «Historial» en «Jugar». Cada partida terminada deja una línea en `localStorage` → `herald_history_v1` (resultado, rival con personalidad, mazo, set, turnos, vida y fecha) y el panel enseña el total, las victorias y el porcentaje. Se guardan las últimas 60 y se ven 15; «Borrar historial» pregunta antes. El apunte no envuelve `endGame` (varias capas lo envuelven y una puede dejar fuera el envoltorio de otra: así se perdió el primer intento): mira el diálogo de fin de partida `#jOver`, que el motor enciende siempre, y saca el resultado de su título. El panel se oculta mientras se juega, igual que el desafío y la campaña.

Probado en la página: FDN carga 392 cartas (W 83 · U 74 · B 80 · R 82 · G 73) y DOM 191; el filtro de color deja 74 azules, la búsqueda «dragon» 18; el cambio de set y el de idioma rehacen los paneles sin duplicarlos. Una partida del desafío terminada con «Has ganado» apuntó `{win:true, set:'ecl', turns:1, deck:'Desafío del día · Lorwyn Eclipsed · UW'}`, el panel dijo «1 partida · 1 ganadas (100 %)» y «Borrar historial» la dejó vacía. `node --check` bien en los dos archivos y en `sw.js`; `node tests/rules.mjs` → **417 en verde**. `sw.js` sube a `2026-12-13-112` y precarga los cuatro archivos. Datos de prueba borrados.

No visto: captura de pantalla y el clic real del ratón en «Borrar historial» (se llamó a la misma función que usa el botón, porque el `confirm()` del navegador automatizado interrumpe la prueba).

## Fuerza de DOM y FDN, y los contadores de estímulo (13/12/2026)

Medida nueva de los dos sets con `js/set_ratings.js` (50 partidas por pareja, 500 por set, 0 descartadas): **DOM 52,8 %** (264-236) y **FDN 55,0 %** (275-225). Antes de la tanda salió el fallo que explicaba la diferencia: **las criaturas con «If this creature was kicked, it enters with N +1/+1 counters» entraban siempre con los contadores**, con estímulo o sin él (Academy Drake, Baloth Gorger, Stronghold Confessor, Untamed Kavu, Grunn, Gnarlid Colony…). Las 16 cartas de DOM y FDN con ese texto jugaban con cartas que no tienen.

- **`kickerCounters(card)`** en `index.html`: devuelve los contadores de entrada y **0 si la frase va bajo «was kicked» y la carta no se pagó con estímulo**. La leen `playFromHand` y `resolvePermanent`.
- **`js/rules_more.js`**: la frase «if this creature was kicked» se recorta igual que «if this spell/it was kicked», también al lanzar criaturas.
- **`condOk`**: acepta la condición acabada en punto («if you control a Wizard.»). Antes el punto rompía el patrón y la condición quedaba sin leer (Academy Journeymage, Wizard's Lightning, Wizard's Retort, Arcane Epiphany).

Efecto en la medida: DOM baja de **59,8 % a 52,8 %** y FDN de **57,8 % a 55,0 %**. La horquilla por pareja se cierra: en DOM, BG pasaba del 82 % al 58 %, y RG del 76 % al 46 %. Los contadores gratis estaban inflando los mazos verde y negro.

Sigue raro, y no es una regla: **el azul es el color más flojo en los dos sets** (WU y UB en DOM al 40 %, UG/UB/WU en FDN al 46 %). Parece el mazo y la IA, no una regla que falte.

Lo que queda sin leer en estos dos sets (una carta cada uno, salvo el primero): «if an opponent lost life this turn» (Bloodtithe Collector, Stromkirk Bloodthief), «if you've gained 3 or more life this turn» (Sanguine Indulgence), «if there are thirteen or more creatures on the battlefield» (Blasphemous Edict), «if it has three or more +1/+1 counters» (Ordeal of Nylea) y los reemplazos «if it would die this turn, exile it instead» (4 cartas). Los tres primeros piden llevar la cuenta de vidas y de criaturas del turno.

Pruebas: `node tests/rules.mjs` → **417 en verde** (4 nuevas). Comprobado en la página: `kickerCounters` da 0 sin estímulo y 2 con estímulo, y `condOk` lee «if you control a Wizard.» con y sin punto. `data/herald_strength.js` actualizado para dom y fdn; el resto de la tabla sigue con el motor viejo. `sw.js` sube a `2026-12-13-100`.

## Estáticas «as long as» de DOM y FDN (13/12/2026)

Cinco criaturas llevaban su bonus escrito con «as long as» y el motor no lo leía: salían siempre con sus números y palabras clave de base. Capa nueva **`js/rules_static.js`**, cargada tras `rules_cond.js`:

- **Angel of Vitality** (FDN): +2/+2 con 25 o más vidas.
- **Twinblade Paladin** (FDN): doble filo con 25 o más vidas.
- **Ghitu Lavarunner** (DOM, FDN): +1/+0 y prisa con dos o más instantáneos y/o conjuros en el cementerio.
- **Kargan Dragonrider** (FDN): volar si controlas un Dragón.
- **Billowing Shriekmass** (FDN): umbral, +2/+1 con siete o más cartas en el cementerio.

La capa **no toca `perm.a`, `perm.b` ni `perm.card.kw`** (ahí escriben `rules_delirium` y otras). Se engancha donde el motor ya pregunta: envuelve `bonusOf` (la suma que entra en `pwOf`/`thOf`) y `staticKw` (la que mira `hasKw`). Así suma su bonus sobre el de las demás capas y no las pisa. La condición se lee con `window.condOk` («if …» delante) y, si no está, con un lector propio de vidas, cementerio y «controlas un <subtipo>». Condición desconocida: no se aplica nada.

No se lee todavía: «If you would gain life, you gain that much life plus 1 instead» (Angel of Vitality), que es un reemplazo y no una estática.

Pruebas: `node tests/rules.mjs` → **413 en verde** (8 nuevas). Comprobado en la página real con `pwOf`/`thOf`/`hasKw`: Angel 2/2 → 4/4 a 25 vidas y vuelve a 2/2 a 24, Twinblade gana doble filo, Lavarunner 1/2 → 2/2 con prisa, Shriekmass 4/4 con umbral, Dragonrider vuela solo con Dragón. `sw.js` sube a `2026-12-13-99`.

## Condiciones «if …» de los disparos (13/12/2026)

El fallo de Vanguardia leonina no era solo suyo: el motor **no leía las condiciones** que acompañan a un efecto, así que el efecto salía siempre. Revisados DOM y FDN, los casos que más se repiten son «si atacaste este turno» (10 cartas), «si controlas una criatura legendaria o un planeswalker» (6), «si una criatura murió este turno» (5), «si controlas una criatura de poder 4 o más» (4), «si hay siete o más cartas en tu cementerio» y «si tienes 25 o más vidas».

- **`condOk(P, texto)`** en `index.html` (expuesta como `window.condOk`): devuelve true, false o **null si no conoce la condición**. Lee «si atacaste este turno», morboso, umbral (cartas en el cementerio), instantáneos y/o conjuros en el cementerio, vidas, cartas en la mano, formidable (poder total), criatura legendaria o planeswalker, «si controlas N o más …», «si no controlas …» y «si controlas un/otro …» con tipo, subtipo, poder N o más y planeswalker por nombre (Chandra). La condición puede ir detrás del disparo («… on your turn, if …»).
- **`combatBegin`** usa `condOk` (antes `combatCond` miraba un solo patrón).
- **Capa nueva `js/rules_cond.js`**: envuelve `applySpell`. Si el efecto empieza por «if <condición conocida>,» y es falsa, no se aplica nada; si es verdadera, se quita la condición y se aplica el resto; si es desconocida, todo sigue como antes.

Pruebas: `node tests/rules.mjs` → **405 en verde** (11 nuevas). `sw.js` sube a `2026-12-13-98`.

Las estáticas «as long as» de estos dos sets ya se leen (ver la entrada de arriba). Sigue pendiente «si un rival perdió vida este turno» (Bloodtithe Collector), que necesita registrar la pérdida de vida del turno.

## Vanguardia leonina y el comienzo del combate (13/12/2026)

Leonin Vanguard no hacía lo que dice. Tenía dos fallos en `index.html`, dentro de `combatBegin`:

- **La condición «si controlas tres o más criaturas» no se miraba**: el efecto salía siempre. Nueva función `combatCond` (devuelve true, false o null si no conoce la condición) para «si controlas N o más criaturas/artefactos/tierras», «si controlas una criatura» y «si no controlas criaturas».
- **El motor solo bombea a otros**: entendía «target creature gets +N/+N» pero no «this creature gets +N/+N until end of turn», que es lo que dice la carta. Ahora ese bombeo se aplica a la propia criatura con `tempBoost`, y el resto de la frase («you gain 1 life») sigue su camino por `applySpell`.

Afecta a las 108 cartas monocolor del banco que empiezan por «At the beginning of combat on your turn». Pruebas: `node tests/rules.mjs` → 394 en verde (4 nuevas). `sw.js` sube a `2026-12-13-97`.

## M19 y «siempre que robes» (13/12/2026)

M19 no era malo: con la medida estable de `set_ratings.js` da **54,7 % y 52,7 %** (600 partidas cada tanda), no el 43,6 % guardado. Tiene la reserva monocolor más larga (242 cartas, 48 por color) y ninguna mecánica propia: solo palabras clave de siempre (volar, arrollar, vigilancia, dañar primero) más planeswalkers que ya estaban cubiertos. El 43,6 % venía del motor viejo y del sorteo de mazos.

Sí faltaba una plantilla: **«Whenever you draw a card, …»**, en 17 cartas monocolor de 15 sets (Psychic Corrosion en M19, Sphinx's Tutelage, Teferi's Tutelage, Sheoldred, Jace's Projection, Clinquant Skymage, Ominous Seas…). Nueva capa `js/rules_drawtrig.js`, cargada tras `rules_replace.js`:

- contador +1/+1 a sí mismo, muele 2, ganas N vidas, +N/+N hasta el final del turno y contador de lealtad a un planeswalker;
- también el «whenever an opponent draws a card, they lose N life» de Sheoldred;
- las que piden «you may pay {N}» (Tolarian Kraken, Nadir Kraken) se saltan: no se cobra maná sin preguntar.

Pruebas: `node tests/rules.mjs` → 390 en verde (5 nuevas). `sw.js` sube a `2026-12-13-96`.

## NEO y DTK: dash y exploit (13/12/2026)

Estudio del fondo de la tabla. Con una medida estable (ver más abajo) NEO da **42,9 %** y DTK **37,4 %** en 600 partidas cada uno; la tabla guardada dice 35,5 % y 35,6 %. Parte del fondo era el motor y parte la forma de medir. De sus mecánicas, tres no tenían nada en el motor; dos ya están:

- **Dash** (DTK, 10 cartas monocolor). Nueva capa `js/rules_neo_dtk.js`: si no hay maná para el coste normal y sí para el dash, la carta se lanza por el dash, entra con prisa y vuelve a la mano al cerrar el turno (gancho `window.END_TURN_HOOKS` de `rules_turnhook.js`).
- **Exploit** (DTK, 10 cartas monocolor). Al entrar la criatura se sacrifica la peor de las otras y se resuelve la frase «when this creature exploits a creature, …».
- **Modified** (NEO, 13 cartas monocolor) **sigue sin motor**: cada carta pide su propia condición («if you control a modified creature», «modified creatures you control have trample», «as long as this creature is modified»). Queda anotado, no se tocó.

Compare con y sin la capa (DTK 37,4 % frente a 38,5 %): las dos reglas no cambian el resultado, pero tampoco lo estropean.

**Y el hallazgo de fondo: la medida era una lotería.** `smartSpells` (el criterio del editor) elige con azar; cinco llamadas con las mismas cartas dan cinco mazos distintos. Como `set_ratings.js` montaba un solo mazo por pareja, cada tanda medía la suerte de ese sorteo: NEO salió 43,8 %, 62,8 % y 36,8 % con el mismo motor. Ahora `decksFor` monta **tres mazos por pareja con semilla fija** (`mulberry32`) y cada partida usa uno. Repetir la tanda da el mismo número (NEO 42,9 % dos veces seguidas).

Pruebas: `node tests/rules.mjs` → 385 en verde (6 nuevas de dash y exploit). `index.html` carga la capa tras `rules_proto.js`; `sw.js` sube a `2026-12-13-94`. Interruptores para comparar: `?nodtk` (capa apagada) y `?noexploit`.

## GRN: dos reglas que faltaban (13/12/2026)

Estudio del 31,9 % de GRN. Primero, dos mecánicas del set no tenían motor:

- **«Siempre que vigiles»** (`js/rules_more.js`, gancho `__surveilPayoff`): `applyScry` vigilaba pero nadie avisaba a los permanentes que esperan la vigilancia. Ahora Thoughtbound Phantasm y Dimir Spybug ganan su contador +1/+1, Whispering Snitch hace 1 de daño a cada rival (solo la primera vigilancia del turno) y Blood Operative vuelve del cementerio con tres o más criaturas dentro. `applyScry` llama al gancho al terminar.
- **Subestimación con X** (`js/rules_more.js` y `js/rules_core.js`): solo se leía «for each creature card in your graveyard». Las cartas con «where X is the number of creature cards in your graveyard» (Moodmark Painter, Vigorspore Wurm, Kraul Harpooner) dejaban la X sin resolver. Ahora se cambia +X/+X, +X/+0 y «reveal the top X cards» por el número real.

Medida con el motor actual, GRN da **49-52 % (3★) en 600 partidas por tanda**, no el 31,9 % guardado. El gancho de vigilancia no cambia el número (50,1 % sin él, 49,0 % y 52,0 % con él): la tabla de `data/herald_strength.js` se midió con un motor anterior (bucle de modales, `teamPump` y contabilidad de victorias se arreglaron después) y está vieja en todos los sets. `js/set_ratings.js` acepta ahora `run(40, {only:['grn']})` para medir un solo set. Pruebas: `node tests/rules.mjs` → 379 en verde (7 nuevas). `sw.js` sube a `2026-12-13-93`.

## Zoom con pulsación larga en el móvil (12/12/2026)

La vista grande de las cartas (`#cardZoom`) solo se abría con el ratón o con Tab. En una pantalla táctil no hay «hover», así que no había forma de ver una carta de cerca. Nueva capa `js/zoom_touch.js`, cargada tras `zoom_any.js`: una pulsación larga de 420 ms sobre cualquier carta abre el zoom; si el dedo se mueve más de 12 px o se suelta antes, no pasa nada, y el clic que viene depués de la pulsación larga no elige ni lanza la carta. Un toque en el vacío cierra la vista. Con el ratón todo sigue igual (los eventos «mouse» salen al momento). Las imágenes de listas que aún no llevan `data-nm` lo reciben del índice de `zoom_any.js`. Prueba: `node tests/zoom_touch.mjs` → 7 en verde (pulsación larga abre, clic cortado, segundo clic pasa, toque corto no abre, arrastrar cancela, ratón intacto, toque fuera cierra). `sw.js` sube a `2026-12-11-69` y precarga el archivo.

## Campaña: medallas por set (12/12/2026)

La línea de medallas del panel de campaña cuenta ahora cuántas hay de cada set (`FDN ×2, WOE ×1`, de más a menos) además del total y la última. Sin cambios en el almacén ni en las partidas. `index.html` sube el `?v=` de `herald_campaign.js`.

## Fin de partida: volver a «Jugar» (12/12/2026)

El botón del diálogo de fin de partida decía «Volver al análisis» y llevaba a la pantalla de mazos. Ahora dice «Volver» (`gp.back`: `Volver` / `Back` / `Retour`) y lleva a la sección «Jugar», que es donde se empieza la siguiente. `index.html`, línea del `#jOver`; `sw.js` sube a `2026-12-11-67`.

## Modo horda: 10 cubos, 10 niveles (12/12/2026)

- **Inspiración** (`Horde Magic`): la horda no es un jugador — no tiene mano, ni maná, ni vidas; su biblioteca es su vida. Cada turno revela una oleada, sus criaturas tienen prisa y atacan siempre, y el daño que recibe se convierte en cartas mills. Se gana al vaciar su biblioteca **y** su campo.
- **Adaptación a Heraldo** (`js/herald_horde.js`, `css/herald_horde.css`): juegas tu mazo de 40 con heraldo y 20 vidas. La horda usa un cubo de 40 cartas (24 criaturas y 16 hechizos simples: daño, drenaje, fichas o bombeo, sin objetivos que obliguen a elegir). Su «vida» son 40 cartas; cualquier daño recibido se convierte en mills. No bloquea. Panel «Modo horda» en `#jugar` con los 10 niveles, ✓ en los superados y botón «Repetir nivel N» en el diálogo de fin; el progreso se guarda en `herald_horde_v1`.
- **Matemática del cubo** (`tools/horde_cubes.mjs` → `js/herald_horde_cubes.js`): lee `effectcraft/cache` (16 sets), puntúa P/T + palabras clave + rareza y corta por umbral: la media de criaturas sube de 6,2 (nivel 1) a 18,3 (nivel 10). Parámetros por nivel: oleada 1→3 cartas, bombeo global +0/+0→+2/+2, preparación 4→2 turnos. Cada cubo se genera de 2-4 sets (9 y 10 mezclan todos). Resultado: 40 cartas y 16 hechizos en los diez.
- **Ganar**: cuando la horda se queda sin biblioteca (40 de daño en total: cada punto de daño pasa una carta a su tumba) **y** sin criaturas en el campo, como en la regla base de Horde Magic. Si la biblioteca está vacía pero le quedan criaturas, el registro avisa «remata sus N criatura(s)» y la partida sigue; al matar la última, gana. La capa comprueba esto en cada vuelta del vigilante de daño, así que también vale si la última criatura muere por combate o por removal tuyo.
- **Turnos en vez de vidas**: el número que el tablero pone junto a la IA (sus «vidas») no significa nada aquí. En su sitio, `js/herald_horde.js` esconde ese contador y enseña «N turnos»: las cartas que le quedan divididas por la oleada de su nivel. Se actualiza en cada repintado del tablero y se quita al reiniciar o al empezar otra partida (el contador de vidas vuelve a su sitio). El panel de niveles trae un desplegable «Cómo funciona y cómo se gana» con las cuatro reglas.
- **Piloto automático**: con `G.auto` encendido nadie pulsa «Aceptar bloqueos» y el turno de la horda se quedaba esperando. Ahora el piloto bloquea con `aiBlocks` y el turno sigue.
- **Pilas de la horda**: `pile()` (`index.html`) ahora acepta entradas que son objetos y les saca el nombre (`name`, `card.name` o `n`). Antes la biblioteca de la horda contaba 0 y salía un aviso en consola.
- **Arranque sin mills falsos**: el motor vuelve a poner la vida de la IA en 20 al empezar la partida; la capa lo confundía con daño y molía 20 cartas de golpe. Ahora hay 3 segundos de gracia desde que se monta la horda.
- **Motor**: se engancha a `aiTurnForSeat` (turno de la horda), a `startGame` (limpia la horda al empezar otra partida) y a `endGame` (ofrece repetir el nivel). El combate y los bloqueos son los del juego. «Reiniciar» con la horda viva atascaba el motor: la capa lo resuelve y corta el evento.
- `index.html` enlaza los dos scripts nuevos y el CSS; `sw.js` sube a `2026-12-11-53` y los precarga.
- **Turno al perder**: si la horda mataba al jugador, `G.turn` se quedaba en `ai`. El enganche de `endGame` lo devuelve a `you` cuando la partida ha terminado; con `G.over` activo el motor ya no hace nada, así que el cambio es de aspecto.
- **Zoom con teclado**: la vista grande (`#cardZoom`) también se abre al enfocar con Tab cualquier carta con `data-nm` (los botones del panel de bloqueos y de la ventana de elección). Antes solo respondía al ratón. `index.html`, junto al oyente de `mouseover`.
- **Elegir el mazo**: al pulsar un nivel se abre la pantalla de preparación del juego (`jStart`), donde el jugador elige colección y dos colores (a mano o al azar) o uno de sus mazos de 40; «Jugar» monta la horda contra ese mazo. Antes la horda forzaba el mazo del día. Solo si esa pantalla no existe (otra página) se usa el mazo del día. «Repetir nivel N» reusa el último mazo elegido sin volver a preguntar. Cancelar con «Volver» o Escape limpia la espera y no deja la horda enganchada.
- **Botón «Repetir nivel N» tapado**: el panel de logros se abre al terminar y quedaba por encima del botón, así que el clic del ratón no llegaba. La capa de horda cierra ese panel antes de enseñar el botón.

Probado en el navegador: panel con 10 niveles y ✓; nivel 8 revela 3 criaturas 8/8, ataca y hace 24 de daño; nivel 4 revela 2 criaturas y hace 11; daño sintético a la horda → mills (3 cartas) con la vida de vuelta a 40; biblioteca y campo vacíos → «¡Has vaciado la horda!», guarda el nivel y «Repetir nivel 4» arranca otra vez con 40 cartas; «Reiniciar» con la horda viva vuelve a la preparación sin colgarse; con una criatura propia, «Declara bloqueos» muestra 2 atacantes, el bloqueador muere, el otro hace 4 de daño (20 → 16) y el turno vuelve al jugador; en el turno siguiente la horda mata (vida 0, «Has perdido», «Repetir nivel 4»). Partidas ganadas de verdad con el piloto automático: nivel 1 en 7 turnos (jugador a 16 vidas) y nivel 2 en 9 turnos (a 20 vidas), las dos por vaciar la biblioteca de la horda. En la segunda el registro dijo «Guardado: nivel 2» y «¡Has vaciado la horda!», `herald_horde_v1` pasó a `{best:2,last:2}`, el diálogo enseñó «Has ganado» y «Repetir nivel 2», y ese botón arrancó otra partida con 40 cartas, 0 en la tumba y 4 turnos de preparación. El contador enseñó «40 turnos» al empezar (nivel 1 y 2) y «20 turnos» en el nivel 5, que tiene oleada de 2; mide 79×23 px y no se solapa con las pilas. La pila de la biblioteca de la horda marca 40 y ya no sale el aviso en consola. `node tests/rules.mjs` → 370 en verde.

| Archivo | Qué hace |
|---|---|
| `css/herald_polish.css`, `js/herald_polish.js` | Pulido visual y de uso (hover, foco, scroll, ayuda `?`, números flotantes de vida, aparición al hacer scroll) |
| `js/herald_rules_fix.js` | Reglas: comandante sin duplicar, descarte a 7, elegir leyenda, atacantes girados al declarar, efectos temporales |
| `js/herald_editor.js` | Editor de colecciones: barra fija con Guardar, ajustes plegables, completar con criterio, deshacer (Ctrl+Z) |
| `js/herald_print.js` | Imprimir: hoja de calibración, ajuste del reverso en mm, reversos aparte, guía |
| `js/herald_backup.js` | Exportar / importar todos los datos (pie de página) |
| `js/herald_game.js` | Resumen del turno de la IA, registro con iconos, resumen de fin de partida, modo compacto |
| `js/herald_tutorial.js` | Primera partida guiada (repetible desde `?`) |
| `js/herald_a11y.js` | Accesibilidad: saltar al contenido, diálogos, teclado en cartas, anuncio de vida |
| `js/herald_pwa.js`, `sw.js`, `manifest.json`, `icons/` | Instalable y con uso sin conexión |
| `js/rules_sets.js` | Reglas de sets modernos: fichas de Tesoro / Piedra de poder / Comida / Pista / Sangre, contadores de escudo, contadores de aceite y energía `{E}`, y monarca |
| `js/rules_sets2.js` | Segunda tanda: fichas de Rol (WOE), entradas de encantamiento y artefacto (constelación y eerie), regateo (bargain) y habitaciones (DSK) |
| `js/rules_sets3.js` | Tercera tanda: mutar (IKO) con fusión de permanentes y «whenever this creature mutates», y casos (MKM) con «To solve» y «Solved» |
| `js/rules_targets.js` | Cuarta tanda: selectores múltiples de objetivo («two target creatures», «each of up to two target creatures», «target creature and target artifact»), con un selector por objetivo y el efecto resuelto una vez por objetivo |
| `js/rules_sets4.js`, `css/rules_sets4.css` | Quinta tanda: impending (DSK), offspring y gift (BLB), plot (OTJ) e incubar (MOM) |
| `js/rules_sets5.js`, `css/rules_sets5.css` | Sexta tanda: batallas y sitios (MOM), con contadores de defensa, ataque y cara trasera |
| `js/rules_sets6.js`, `css/rules_sets6.css` | Séptima tanda: boca abajo (morph, megamorph, disfraz y capa) |
| `js/rules_sets7.js`, `css/rules_sets7.css` | Octava tanda: mazmorras, venture e iniciativa (AFR) |
| `js/rules_sets8.js`, `css/rules_sets8.css` | Novena tanda: clases (Class) de AFR con niveles 1-3 |
| `js/rules_ai_instant.js` | Décima tanda: la IA lanza instantáneos en tu turno (respuesta a tu hechizo y final de tu turno) |
| `js/rules_sets9.js`, `css/rules_sets9.css` | Undécima tanda: exiliar las N de arriba y poder jugarlas hasta el final del turno |
| `js/rules_turnhook.js` | Puente que arregla los disparos de mantenimiento de las capas |
| `js/rules_replace.js` | Efectos de reemplazo de mesa: prevención estática, daño doble, vida doble y robo doble |
| `js/rules_banish.js` | Destierro temporal: «exile … until this leaves the battlefield» (Plegaria vinculante, Oblivion Ring, Banishing Light, Portable Hole) |
| `js/rules_blight.js` | Blight de Eclipse (ECL): «blight N» pone N contadores -1/-1 en una criatura tuya, como coste o como efecto, y resuelve el «If you do» |
| `js/rules_dropkick.js` | Dropkick Bomber (FDN): antema «Other Goblins you control get +1/+1» y «{R}: otro Trasgo gana volar (lo eliges con el selector) y se sacrifica al hacer daño de combate» |
| `js/rules_bombardment.js` | Haphazard Bombardment (DOM): contadores de mira y destrucción al azar al final del turno. Blast Zone (WAR/BRO): contadores de carga, botón «＋X» y destrucción por valor de maná |
| `js/rules_ninjutsu.js` | Ninjutsu (NEO, 18 cartas): botón «忍» en la mano durante el combate; paga el coste, devuelve un atacante a la mano y la carta entra girada y atacando |
| `js/rules_cost.js` | «This spell costs {N} less to cast» (123 cartas): rebaja el maná genérico por cada tipo o subtipo tuyo, con condiciones «if you control …» y rebajas fijas |
| `js/rules_activate.js` | Channel (NEO): botón «⇢» en la mano que paga el coste, descarta la carta y resuelve el efecto. Unearth (BRO): botón «⚰» en el cementerio que devuelve la carta con prisa y la exilia al final del turno |
| `js/rules_proto.js` | Prototype (BRO): botón «⧉» en la mano que lanza la carta por su coste y tamaño de prototipo. Reconfigure (NEO): botón «⚙» en tu artefacto criatura que lo anexa a una criatura tuya o lo suelta |
| `js/rules_devotion.js` | Devoción (THB, 25 cartas): cuenta los símbolos de color de tus permanentes, rebaja el coste, da el P/T de los semidioses, apaga a los Dioses con devoción baja y resuelve el −X/−X, el drenaje, la vida, las fichas y el +X/+X |
| `js/rules_keywords2.js` | For mirrodin! (ONE): ficha Rebel 2/2 y equipo anexado. Hideaway (SNC): destierra una de las N de arriba y el botón «▶» juega la carta. Enlist (DMU): gira otra criatura al atacar y suma su fuerza. Casualty (SNC): sacrifica una criatura y copia el hechizo |
| `js/rules_more2.js` | Survival (DSK): disparo en la segunda fase principal si está girada. Compleated: paga 2 vidas y baja la lealtad. «Can't block» y «loses all abilities»: lee el texto y las Auras. «Draw then discard»: hace las dos acciones. Contadores -1/-1 y de palabra clave al entrar |
| `js/rules_extra.js` | «Unless pays»: el rival paga el impuesto o el hechizo se contrarresta. Copias de instantáneo o conjuro (preparada o estática). Parpadeo: «exile target creature you control, then return it» |
| `js/rules_delirium.js` | Delirium (DSK): condición de cuatro tipos, cláusula del hechizo, rebaja de coste, disparo y bonus estático |
| `js/rules_random.js` | «At random» (9 cartas): descarte, modo de Outlaws' Merriment, contador de Crystalline Giant, Gallia, Haktos, Hellraiser y Arcane Bombardment |
| `js/rules_counters.js`, `css/rules_counters.css` | Contadores con nombre (7 cartas): page, wish, divinity, fellowship, revival y task, con botón «◆» para activar sus habilidades |
| `js/rules_auras_pt.js` | Auras que fijan la fuerza y la resistencia base (Frogify, Deep Freeze, Witness Protection…): el huésped pasa a N/M con los contadores y los bonus encima |
| `js/herald_daily.js`, `css/herald_daily.css` | Desafío del día: colección de 100 cartas y mazo rival con semilla de la fecha, código para compartir, racha y mejor racha guardadas. Si falta `effectcraft/cache`, el set se pide a Scryfall |
| `js/herald_campaign.js` | Campaña (idea 3): tres duelos encadenados con la misma colección, elegida entre las guardadas o la del día, rival distinto y más fuerte en cada capítulo, avance y medallas guardadas con el set y la colección usados |
| `js/herald_rival.js` | Rival con personalidad (idea 6): cuatro rivales con nombre y estilo, comentarios en el registro y en el aviso, y pequeñas preferencias al lanzar y al atacar. Sin reglas nuevas |
| `js/herald_war.js`, `css/herald_war.css` | Teatro de guerra (idea 7): resumen visual de cada combate con atacantes, bloqueadores, bajas, daño y vida, botón «⚔» e historial de los seis últimos. El panel va arriba para no tapar la mano. Sin reglas nuevas |
| `css/herald_board_ui.css` | Mesa: encantamientos al borde derecho de su campo y botones del medio (atacar, fase) por encima de las cartas |
| `js/herald_mentor.js`, `css/herald_mentor.css` | Mentor de reglas (idea 4): aviso corto con el motivo cuando una jugada no es legal (turno, combate, tierra ya jugada, maná, heraldo en el campo, criatura que no puede atacar). No corta clics ni cambia reglas |
| `js/herald_achievements.js`, `css/herald_achievements.css` | Variantes con logros (idea 8): tres retos opcionales por partida (rápido, sin bajas, vida alta o baja, mano vacía, campo lleno, biblioteca), panel «🏅», medallas guardadas y botón para apagarlos. Sin reglas nuevas |
| `js/cap_coll.js`, `js/herald_editor.js` | Botón «Copiar lista»: copia los nombres de la colección, uno por línea y agrupados por color (`W - Nombre en tu idioma — English name`), ordenados por el idioma elegido y con los nombres reales de Scryfall |

Modificados: `js/ai_upgrade.js` (decisiones de la IA), `js/cap_gen.js` (criterio de sobres), `js/cap_coll.js` (completar, deshacer, duplicar, avisos),
`js/rules_more.js` y `index.html` (combate con `wither`/`infect`, hojas de impresión, etiquetas del `<head>`), `js/auto_phase.js` (auto-pase con tierras del mando y ventanas abiertas).

Tiempo de instantáneo (`index.html`): un instantáneo puede responder a un hechizo en la pila, en cualquier turno y también en el combate; una carta con destello se ofrece igual. Con la pila vacía, al final del turno de la IA se abre una ventana de destello (`flashOffers` y `flashWindow`) con los instantáneos y destellos que puedes pagar; si no tocas nada, se cierra sola a los 20 s.

## Rebote (10/12/2026, 19:45)

`applySpell` (`index.html`) solo devolvía a la mano cuando el texto decía `return target creature|permanent|artifact|enchantment`. La redacción más común del juego, **«return target nonland permanent to its owner's hand»**, no encajaba: el hechizo se resolvía sin efecto y se gastaba el maná. Ahora la rama acepta «nonland permanent», «artifact or creature», «creature or planeswalker» y «up to N target»; además, si el texto dice «you control», la carta vuelve a tu mano y no a la del rival. Afecta a Blink of an Eye, Callous Dismissal, Brazen Borrower y las demás cartas de la caché con esa redacción (90 textos). 4 pruebas en `tests/rules.mjs`. El resto de lo que salió en la verificación de 100 cartas está en `VERIFICACION-100-CARTAS.md`.

## Sin conexión e instalación
El modo sin conexión y «Instalar app» requieren abrir la web por **https** o **localhost** (p. ej. `python3 -m http.server` en esta carpeta).
Abierta como archivo (`file://`) todo funciona igual, salvo esas dos cosas. Sin conexión solo están disponibles las cartas y sets ya vistos.

Tierra de la zona de mando (`playCommandLand`): al jugarla sale de `cmdLands`, pasa al campo y el panel se repinta en el acto, también cuando la baja el piloto automático o la IA. El botón ahora usa su propio índice (antes siempre jugaba la primera).

Contadores (`index.html`, `js/rules_core.js`, `js/rules_more.js`): los +1/+1 y -1/-1 viven en `ctr`/`mctr`, aparte de los bonus temporales `a`/`b`. `addCtr` los suma y anula un +1/+1 contra un -1/-1; `pwOf`/`thOf` los leen. Proliferar, adaptar, amasar, reforzar, apoyar, confabular, disturbio, renombre, evolucionar, inmortalidad y persistencia miran solo contadores, no un pump del turno. Los pumps (destreza, bushido, melé) siguen en `a`/`b` con `tempBoost`. Utilidades de revisión: `node tools/counter_scan.mjs` (lista) y `node tools/counter_patch.mjs` (seco; `--write` aplica).

Bonos a otros (`index.html`, `js/rules_core.js`): el antema de fichas («Creature tokens you control get +1/+1», Intangible Virtue y similares) ya se aplica: la palabra que va entre «creatures» y «you control» filtra el grupo, también en el pump en equipo de un turno (`teamPump`). Las estáticas que regalan palabras clave («Other creatures you control have flying», «… get +1/+1 and have trample», «Creature tokens you control have vigilance») se leen en `staticKw` y `hasKw` las usa en combate, bloqueo y menús; antes solo el equipo regalaba palabras clave.

Selecciones (CR 601.2c): el objetivo de un hechizo de un solo objetivo se elige al lanzarlo, antes del efecto. Antes la pregunta llegaba después del daño y de «unless», así que un removal o un pump se resolvía sobre la mejor criatura sin preguntar al jugador. Además, «target creature card in your graveyard» ya no ofrece criaturas del campo: la carta no está en la mesa.

Costes X (`index.html`, capa `adv-rules-2`): un hechizo con `{X}` abre un selector con los valores que puedes pagar (el jugador); la IA paga el máximo. El maná genérico extra pasa por `canPay`/`payMana` y `castX` escribe el número en el texto antes de resolverlo. Antes X se leía como 1.

Lanzar desde el cementerio (`js/rules_more.js`): retrospectiva, salto inicial, escape y **disturbio**. En la vista del cementerio, una carta con coste alternativo lleva una insignia «↺». Escape exilia las cartas extra que pide. Una criatura con escape ahora **entra en el campo**: antes pagaba el coste y desaparecía. Si una carta lanzada desde el cementerio deja el campo, va al destierro.

Disturbio (`js/rules_more.js`): solo se ofrece en una carta de dos caras. Al lanzarla desde el cementerio, el permanente **entra transformado** (cara trasera) y queda marcado con `_fromGy`, así que si deja el campo va al destierro. El coste se lee de la línea «Disturb {…}» y esa línea no se vuelve a interpretar al resolver. `transformPermanent` ahora toma el tipo de la cara nueva: una trasera de encantamiento deja de contar como criatura y al revés. Antes disturbio no existía.

Animaciones del tablero (`css/board_motion.css`, `js/board_motion.js`): un juego de curvas para cada tipo de movimiento. `cubic-bezier(.22,1,.36,1)` para lo que entra o cae (empieza rápido y frena suave), `cubic-bezier(.55,0,.85,.35)` para lo que sale (más corto), y `cubic-bezier(.34,1.4,.64,1)` para el rebote pequeño de la caída. Regla de tiempos: 120 ms para color y filtros, 220 ms para el giro con el puntero, 340 ms para que entre una carta, 300 ms para la caída. Ningún movimiento pasa de 520 ms. Las cartas nuevas entran escalonadas 24 ms por posición (máximo 8 pasos), así una fila no aparece de golpe. El giro sigue al puntero con un filtro por fotograma (`DAMP` 0.18) y no de un salto: la carta gira suave y se detiene con el puntero. La carta fantasma del arrastre se mueve con `transform` (GPU) y no con `left`/`top`. El rebote nunca pasa del 3 % del tamaño. Con «reducir movimiento» del sistema todo esto se apaga.

Mutar y casos (`js/rules_sets3.js`): una criatura con «Mutate {…}» se lanza por el coste de mutar cuando hay una criatura propia no humana y ese coste se puede pagar y no es más caro que el normal. El permanente que entra se fusiona con el anfitrión: la carta de mutar queda encima (su fuerza y resistencia), el texto y las palabras clave de las dos cartas valen, los contadores se quedan y se dispara «whenever this creature mutates» con X igual a las veces que ha mutado. Aproximación: la carta de mutar va siempre encima y la elección es automática. Un caso (MKM) entra sin su parte «Solved»; al empezar el turno de su dueño se lee «To solve — …» (número de artefactos, criaturas, tierras, cartas en la mano o el cementerio, criatura muerta este turno, criaturas que entraron este turno) y, si se cumple, el texto «Solved» pasa a valer. Si la condición no se entiende, el caso no se resuelve y deja una línea en el registro.

Daño a planeswalkers (`index.html`, capa `adv-rules-2`): cada atacante guarda su propio objetivo en `_atkPw` y `resolveCombat` juega un combate por grupo, así dos atacantes pueden ir a dos planeswalkers distintos en el mismo ataque. Antes todo el daño iba al objetivo elegido.

Mecánicas de sets modernos (`js/rules_sets.js`, nuevo): las fichas con nombre ya tienen su habilidad real. **Tesoro** y **Oro** dan un maná de cualquier color y se sacrifican al gastarlo (antes se quedaban en mesa y se reutilizaban cada turno); **Piedra de poder** da `{C}`; **Comida** (`{2}`, girar, sacrificar: 3 vidas) y **Pista** (`{2}`, sacrificar: robar) ya se podían activar; **Sangre** pide además descartar una carta (`js/rules_core.js` lee ahora el coste de descarte). **Contadores de escudo**: el siguiente daño letal o la siguiente destrucción quitan un contador y el permanente sobrevive (`killPermanent`). **Contadores de aceite**: se leen al entrar, se ponen y se quitan con el texto, dan el bono `+X/+Y` y la palabra clave condicionados («mientras tenga N o más/menos contadores»), y la decadencia del mantenimiento sacrifica la criatura al quedarse sin aceite. **Energía `{E}`**: «you get {E}» suma contadores al jugador y una habilidad con coste `{E}` se ofrece en el selector de habilidades. **Monarca**: se gana con el texto, roba al final de su turno y cambia de manos con el daño de combate a un jugador. Aproximaciones anotadas en `PLAN-REGLAS.md`.

Segunda tanda de sets (`js/rules_sets2.js`, nuevo): **fichas de Rol** (Maldito, Monstruo, Real, Malvado, Joven Héroe y Hechicero) se crean anexadas a la criatura que pide el texto, dan su bono y su palabra clave, y sustituyen al Rol anterior del mismo jugador (ese Rol va al cementerio). **Entradas que el motor no miraba**: «whenever an enchantment you control enters» (constelación), «eerie» y «whenever an artifact you control enters» disparan ahora al entrar la permanente. **Regateo**: si hay una ficha, artefacto o encantamiento que sacrificar, se paga el coste y se aplican las frases «if it was bargained»; si no hay nada, esas frases se quitan. **Habitaciones** (DSK): al lanzar la carta se paga y se resuelve la puerta delantera, y la trasera queda como habilidad activada con su propio coste; al abrirla, la habitación queda abierta del todo y dispara «whenever you fully unlock a Room». Aproximaciones anotadas en `PLAN-REGLAS.md`.

Selectores de objetivo (`index.html` + `js/rules_core.js`): `targetSpecOf` lee a qué apunta el texto de la carta (tipo y lado) y `targetsForSpec` devuelve solo esas permanentes. El panel de elección muestra las cartas con su imagen, su tamaño o su tipo, y una fila de filtros (Todas / Criaturas / Artefactos / Encantamientos / Planeswalkers / Tierras / Otras / Mías / Suyas) que aparece cuando hay más de un tipo o de un lado. Antes solo ofrecía permanentes del rival y no miraba el texto: «destruye la criatura objetivo» podía listar tierras.

Selectores múltiples (`js/rules_targets.js`, nuevo): un texto que pide dos o más objetivos («Deal 1 damage to each of up to two target creatures», «Destroy target creature and target artifact», «any number of target creatures») pide cada objetivo en el mismo panel, uno detrás de otro, y después resuelve el efecto una vez por objetivo elegido, con `G._manualTarget` puesto. Los textos «divided as you choose» y los que apuntan a un jugador siguen por la vía de un solo objetivo. La capa reutiliza el panel de `js/rules_core.js` (`window.RULES.picker`) y cuenta los objetivos de una habilidad activada igual que los de un hechizo: si hay dos o más candidatos, el panel salta.

Casos: el texto «Solved — …» se escribía en el permanente y además se resolvía a mano al instante, así que un texto continuo caía dos veces. Ahora se escribe **una sola vez** y lo resuelve la capa que lee ese texto (continuo, o el disparo de «Whenever …» en el disparo siguiente).

Quinta tanda de sets (`js/rules_sets4.js`, nuevo): **impending** (DSK) se ofrece como coste alternativo cuando el normal no se puede pagar; el permanente entra con sus contadores de tiempo, deja de ser criatura y recupera el tipo al quitarse el último contador, al empezar tu paso final. **Offspring** (BLB) se paga como coste adicional y, al entrar, crea una ficha 1/1 que es una copia de la criatura. **Gift** (BLB) entrega el regalo al rival al lanzar (una carta robada o una ficha) y las frases «if it was gifted» se leen como ciertas. **Plot** (OTJ) tiene un botón «Tramar» en la mano: paga el coste de trama, exilia la carta y la guarda; en un turno posterior el exilio muestra «Lanzar gratis» y la carta se resuelve sin coste. La IA no trama cartas. **Incubar** (MOM): cada «Incubate N» del texto crea una ficha Incubadora con N contadores +1/+1, y con `{2}` a velocidad de conjuro se convierte en criatura Phyrexian 0/0 (los contadores la hacen crecer). Aproximaciones anotadas en `PLAN-REGLAS.md`.

Sexta tanda de sets (`js/rules_sets5.js`, nuevo): **batallas y sitios** (MOM). Una batalla entra al campo con sus contadores de defensa (el dato `defense` de la carta, que ahora guarda `normCard`). El contador aparece en la carta y, en tu fase de combate, el botón «⚔ N» de una batalla rival asigna tus atacantes elegidos a esa batalla. El daño de combate quita contadores; al quitar el último, la batalla se exilia y su controlador pone en el campo la cara trasera transformada. Aproximación: el protector es siempre el rival, atacar una batalla no admite bloqueadores y la IA no ataca batallas.

Octava tanda de sets (`js/rules_sets7.js`, nuevo): **mazmorras** de AFR (venture e iniciativa). Hay tres mazmorras con sus salas y efectos. «Venture into the dungeon» mete al jugador en una mazmorra (si no está en ninguna) o lo mueve a una sala siguiente; al entrar, la sala resuelve su efecto. «You take the initiative» da la iniciativa y hace venturar; con la iniciativa, el jugador ventura al empezar su turno. El indicador de la mesa muestra la mazmorra, la sala y la iniciativa. Aproximaciones: en Tomb of Annihilation las elecciones son automáticas (descartas la última carta, sacrificas lo más barato), «exile the top two and you may play them» las pone en la mano, la iniciativa no cambia de manos con el daño de combate y la IA elige siempre Lost Mine of Phandelver.

Arreglo de los disparos de mantenimiento (`js/rules_turnhook.js`, nuevo): `rules_core.js`, `rules_more.js` y las capas de sets envolvían `upkeepTriggers`, pero el motor llama a su copia interna, que no es global. Esos envoltorios no se ejecutaban: los contadores de suspender no bajaban, el rebote no se lanzaba y Fountain of Renewal no ganaba vida. El puente crea `window.upkeepTriggers` antes de esas capas y envuelve `untapAll`, que el motor sí llama al empezar cada turno, para ejecutar la cadena una vez.

Séptima tanda de sets (`js/rules_sets6.js`, nuevo): **permanentes boca abajo** para morph, megamorph, disfraz y capa. La carta se lanza boca abajo por `{3}` desde la mano (botón «▼»): es una criatura 2/2 sin nombre, texto ni habilidades, y la carta real queda guardada aparte. El botón «▲ coste» la gira boca arriba y paga el coste de morph o disfraz; megamorph pone un contador +1/+1. «Cloak/manifest the top card of your library» pone la carta de arriba boca abajo como 2/2. Si una carta boca abajo muere, el cementerio recupera su nombre real. Aproximaciones: no hay disparos de «cuando se gira boca arriba», el disfraz no da ward {2} y la IA no lanza cartas boca abajo.

Revisión de la quinta tanda (`js/rules_sets4.js`): tramar ya no se puede hacer en el turno del rival ni fuera de la fase principal, y si la carta tramada no se puede poner en el campo se queda en el exilio (antes se perdía). El regalo ahora se marca en la criatura nueva por su identificador, no por el nombre.

Día y noche (`js/rules_more.js`): ya estaba escrito (`isDayNight`, `applyNightState` y el recuento de hechizos en `G._spellCount`), y se revisó en esta tanda: al empezar un turno, si el anterior no tuvo hechizos se pasa a día y con dos o más a noche; cada permanente con daybound o nightbound gira a su cara del estado actual. Se añadió a la lista de reglas comprobadas.

Scry y surveil: ya funcionaban. `RULES.applyScry` muestra una carta cada vez para ponerla arriba o abajo (surveil: al cementerio), y el resto del hechizo («scry 2, then draw») espera a que las cartas vuelvan a la biblioteca. Con el piloto automático elige solo.

Zoom de fichas (`index.html`, `css/board.css`): la vista grande es una imagen, así que una ficha o una carta sin imagen no abría nada. Ahora esas cartas abren un panel de texto en el mismo sitio: nombre, tipo, texto y tamaño. Si la ficha tiene nombre que no está en la base de Scryfall, no se inventa el tipo. El panel sigue a la carta al hacer scroll y se cierra igual que el zoom.

Banco de partidas (`js/battle_test.js`): vive en la pantalla de diseño, en la pestaña Mazos. Botón «▶ Probar mazo» en la barra superior (junto a Guardar) y panel debajo del análisis del sobre. Juega **las 10 parejas de la colección abierta** (con cambios sin guardar) contra parejas al azar de **otras colecciones guardadas**. Heraldo por pareja, en «Heraldo por pareja»: automático (la mejor criatura), al azar (se elige una vez) o una criatura concreta de esa pareja. El heraldo es **siempre una criatura**: antes, si la pareja no tenía criaturas, se colaba una tierra. Ahora esa pareja no se prueba y el panel lo dice. 10 partidas por pareja por defecto. No hay que elegir mazo ni rival.

Cede el hilo solo cada 12 ms de trabajo (`breathe()`), así la página no se bloquea y el editor responde durante la tanda. Con la pestaña oculta usa un `MessageChannel`, porque el navegador frena `setTimeout` a 1 s. Medido: 30 partidas en 0,94 s. Se puede cancelar. Cada partida tiene tope de 40 turnos y 3 s: antes el tope era 15 s y una sola partida atascada podía detener la tanda mucho tiempo. Las partidas que pasan de 3 s se descartan (no cuentan) y el panel dice cuántas fueron y cuánto duró la más lenta. La carrera de 20 s que cortaba por fuera ya no existe: dejaba una partida vieja escribiendo en el motor a la vez que la siguiente.

Enseña partidas, winrate, turnos, mano inicial mala, errores y tandas en total, y una fila por pareja con victorias, winrate, turnos, turno del primer heraldo, tierras en los turnos 1-5 y errores.

La elección de heraldo de cada pareja se guarda entre visitas en `heraldo:battle:heralds`. Si la carta ya no está en la colección, esa pareja vuelve a automático.

Los resultados se guardan por firma de la colección (set + los cinco sobres) en `heraldo:battle:v2`. Cada tanda se SUMA a la anterior. Si cambias una carta, la firma cambia, el panel avisa «La colección cambió desde la última prueba» y guarda el resultado anterior para comparar antes/ahora. «Borrar» limpia el registro de esa colección.

El panel viejo de la pestaña Jugar se ha quitado. Diseño: `PLAN-BANCO-MAZOS.md`.

Novena tanda de sets (`js/rules_sets8.js`, nuevo): **clases** (AFR y las demás colecciones con «Enchantment — Class»). El texto de la carta se lee por tramos: el texto sin coste de nivel es el nivel 1, y cada línea «{coste}: Level N» (o «Level N —») abre el tramo del nivel N. La clase entra al nivel 1 y solo vale el texto de los niveles alcanzados. Subir de nivel es una acción a velocidad de conjuro (tu turno, fase principal, un nivel cada vez) y paga el coste del tramo siguiente; el botón «Nv N» aparece en la carta. Al subir, el texto del tramo nuevo se añade al permanente, así los disparos de «whenever / at the beginning» del nivel nuevo saltan en su ventana. Aproximaciones: un texto continuo del nivel nuevo se aplica una sola vez al subir, no como efecto continuo que se retira si la clase deja el campo; las tres clases de la IA suben solas tras lanzar sus hechizos.

Décima tanda (`js/rules_ai_instant.js`, nuevo): la IA lanza instantáneos en tu turno. Cuando un hechizo tuyo entra en la pila, la IA mira su mano y responde con un instantáneo útil (matar, exiliar, hacer daño o robar), que va encima del tuyo y se resuelve antes; el contrarresto sigue por su camino de siempre. Además, al cerrar tu turno, si a la IA le queda un instantáneo útil y tú no tienes con qué responder, lo lanza antes de pasar a su turno. La pila llevaba solo contrarrestos: un instantáneo de la IA en la mano no se jugaba nunca si tú no lanzabas algo que contrarrestar. Aproximaciones: como mucho 2 respuestas por turno tuyo, no gasta bonos pequeños (+X/+X o ganar vida), no usa {X} ni modos, y en tu paso final no lanza si tú podrías responder (para no dejar un panel abierto).

Undécima tanda (`js/rules_sets9.js`, nuevo): **«exile the top N cards, you may play them»**. Un hechizo con ese texto manda las N de arriba al destierro y las marca como jugables hasta que acabe la duración del texto («this turn» o «until the end of your next turn»). En la pila del destierro cada carta marcada lleva el botón «▶», que la juega pagando su coste normal (también tierras); si no se puede pagar, vuelve al destierro con su marca. Al cerrar el turno la marca «este turno» se va y la carta sigue en el destierro. La sala Runestone Caverns (Dungeon of the Mad Mage) usa esta capa en vez de mandar las cartas a la mano, y la IA juega sus cartas marcadas al terminar de lanzar hechizos (la más barata primero). Aproximaciones: las cartas marcadas solo se juegan en tu propio turno y las que no son instantáneas solo en la fase principal; «until the end of your next turn» se cuenta como dos turnos más; la IA no elige la mejor, juega la más barata que pueda pagar.

Revisión de a quién van los efectos (`index.html`, `applySpell`): varios efectos iban siempre al lanzador aunque el texto nombrara al rival. Ahora «target opponent discards» / «target player discards» descartan al rival y «each player discards» descarta en las dos manos; «each opponent mills» / «target player mills» muelen la biblioteca rival y «each player mills» muele las dos; «each player draws» roba para los dos y «each opponent draws» solo para el rival; «each player gains N life» da vida a los dos; y una ficha de «target opponent creates» se crea en el lado rival. Los sacrificios ya estaban bien: «each player sacrifices» sacrifica en las dos mesas, «each opponent» y «target player» en la del rival, y un «sacrifice a creature» normal lo paga quien lanza. Aproximaciones: «target player draws» sigue robando para quien lo lanza, y las variantes de varios discards o sacrificios («two creatures») siguen cobrando uno.

Final de turno (`js/rules_turnhook.js`, `js/rules_sets4.js`): el motor llamaba a su copia interna de `endStepTriggers`, que no es global, así que los envoltorios de final de turno de las capas nunca corrían (los contadores de tiempo de impending no bajaban nunca). `endTurn` tampoco es global, así que tampoco se puede envolver. El puente crea `window.END_TURN_HOOKS` y ejecuta la cadena al empezar el turno siguiente, con el jugador que acaba de terminar: el motor sube `turnNo` y llama a `untapAll`, que sí es global. Impending ya se registra ahí.

Dos descartes y dos sacrificios (`index.html`, `js/rules_core.js`): «discard two cards» descarta dos de verdad y «discard your hand» vacía la mano; antes se descartaba siempre una. «sacrifice two creatures», «each player sacrifices two creatures» y los edictos de dos cobran dos, y si no hay suficientes cobran las que haya. Con el jugador humano el selector elige la primera y las demás se eligen solas (el selector es de una en una y abrir dos a la vez rompía el segundo sacrificio). Sigue en una sola carta el coste adicional «as an additional cost to cast this spell, sacrifice two creatures».

Efectos de reemplazo (`js/rules_replace.js`, nuevo): las prevenciones de la carta que se resuelve ya existían, pero no las estáticas de mesa. Ahora una estática de cualquiera de las dos mesas cambia el daño antes de tocarlo: «If a source would deal damage to you, prevent 1 of that damage» (Urza's Armor), «prevent all combat damage that would be dealt to you», la misma frase para «a creature you control», «… it deals double that damage instead» (Gratuitous Violence, Furnace of Rath) y, además, «you gain twice that much life instead» (Rhox Faithmender) y «draw two cards instead» (Alhammarret's Archive). Los ganchos son cuatro: `dealDamage` y `gainLife`/`settleGain` de `js/rules_core.js`, el `draw` del motor y el daño de combate, que pasa por el puente `combatReplacement` de `index.html` (jugador, bloqueadores y arrollar). Si la capa falla, el daño y la vida siguen como siempre: el error se atrapa y se usa el valor de antes. Aproximaciones: la prevención se aplica al daño que llega y la duplicación a lo que queda (el orden que menos daño deja al que lo recibe); «a source you control» se comprueba con quien reparte el daño; la exclusión de Alhammarret's Archive no se mira.

Destierro temporal (`js/rules_banish.js`, nuevo): la Plegaria vinculante (Prayer of Binding) entraba al campo y no desterraba nada, porque su frase «exile up to one target nonland permanent an opponent controls until this enchantment leaves the battlefield» no encajaba en `handleExile` y el disparo de entrada se resuelve sin preguntar objetivo. Ahora la capa lee esa frase, pregunta la víctima con el selector del motor (solo las cartas que la frase permite: no tierras, con su límite de valor de maná, del lado que dice), aparta la carta y la devuelve al campo de su dueño cuando la fuente sale. Cubre también Oblivion Ring (la redacción vieja de dos frases), Banishing Light, Journey to Nowhere, Cast Out, Fairgrounds Warden y Portable Hole, y aplica el «you gain 2 life» de la misma habilidad. Aproximaciones: «up to one» no ofrece la opción de no elegir; la vuelta se comprueba al repintar el tablero o al destruir, no en el mismo instante; la carta vuelve sin daño pero con sus contadores.

Dropkick Bomber (`js/rules_dropkick.js`, nuevo): la carta no hacía nada de lo suyo. `bonusOf` solo leía antemas con la palabra «creatures», así que «Other Goblins you control get +1/+1» no daba el bono; ahora se leen también los antemas de subtipo («Goblins», «Elves»…), sin darlo a la propia carta cuando dice «other». La habilidad «{R}: Until end of turn, another target Goblin you control gains flying and "When this creature deals combat damage, sacrifice it"» abre el selector del motor con tus otros Trasgos (los que no son Dropkick Bomber), da volar al elegido hasta el final del turno (entra en `tempKw`, así que `herald_rules_fix` lo quita al cerrar el turno) y lo marca; al hacer daño de combate al jugador, `combatDamageTriggers` lo sacrifica. La IA y el piloto automático eligen el Trasgo de más potencia sin preguntar. 9 pruebas; la capa se reescribió más corta (`rules-dropkick 2`). Aproximación: solo se sacrifica si el daño llega al jugador (un Trasgo que solo mata al bloqueador se queda); la marca caduca con el número de turno.

Haphazard Bombardment y Blast Zone (`js/rules_bombardment.js`, nuevo): la primera entraba sin poner contadores de mira y su final de turno no destruía nada; ahora marca cuatro permanentes no encantamiento del rival (los de más valor, sin preguntar) y, con el puente `END_TURN_HOOKS`, destruye uno al azar si hay dos o más marcados. Blast Zone entra con su contador de carga, el botón «＋X» de la carta paga `{X}{X}` y pone X contadores (el motor no cobra {X} en habilidades), y «{3}, {T}, Sacrifice: Destroy each nonland permanent with mana value equal to the number of charge counters» destruye de verdad, contando el contador del propio permanente aunque la habilidad ya lo haya sacrificado. 7 pruebas nuevas; `node tests/rules.mjs` → 225 en verde. Aproximaciones: los cuatro de la mira se eligen solos, el final de turno corre al empezar el turno siguiente (no en el paso final exacto) y X en el botón va de 1 a 4.

Blight (`js/rules_blight.js`, nuevo): el texto «blight 1» / «blight 2» quedaba en la carta y no ponía nada; las 24 cartas de Eclipse perdían su coste o su efecto. Ahora la capa lee el número, elige una criatura tuya (la que sobrevive, y entre esas la de menos valor; si ninguna sobrevive, la de más resistencia), pone los contadores con `addCtr` (que ya anula +1/-1 y deja morir a la 0/0) y reescribe la recompensa para que el motor la resuelva: «If you do, X» pasa a «X», «If you don't, X» desaparece si se pagó, y «If this spell's additional cost was paid» pasa a su efecto, incluido el «instead» de Burning Curiosity y Cinder Strike y el «choose two» de Pyrrhic Strike. Cubre también el coste «blight 1 or pay {3}» (Bogslither's Embrace, Wild Unraveling), los disparos de ataque (Shadow Urchin) y «each opponent blights 1» (High Perfect Morcant). 16 pruebas nuevas; `node tests/rules.mjs` → 209 en verde. Aproximaciones: «you may blight N» se acepta solo si hay una criatura que sobreviva y no se pregunta; la alternativa de maná del coste no se cobra; «blight X» (Soul Immolation) se juega como blight 1; «then if it isn't your main phase» (Dose of Dawnglow) se aplica siempre; el coste de las habilidades activadas («{T}, Blight 1: …») no se cobra, solo se quita.

Ninjutsu (`js/rules_ninjutsu.js`, nuevo): las 18 cartas de NEO con «Ninjutsu {coste}» solo se podían lanzar por su coste normal. Ahora, en tu fase de combate, la carta de la mano lleva un botón «忍»: al pulsarlo se paga el coste de ninjutsu, un atacante tuyo vuelve a la mano y la carta entra al campo girada y atacando (se suma a los atacantes del combate y dispara sus «entra al campo»). Si hay varios atacantes, el selector del motor deja elegir cuál vuelve. 8 pruebas nuevas; `node tests/rules.mjs` → 233 en verde. Aproximaciones: el motor resuelve el combate de una vez, así que no hay ventana después de declarar bloqueadores y el botón se usa antes de atacar, con los atacantes ya marcados (si no hay ninguno marcado, se ofrece cualquiera que pueda atacar); la IA no usa ninjutsu; los disparos «enters from your hand» no se cumplen.

Rebajas de coste (`js/rules_cost.js`, nuevo): el motor cobraba siempre el coste completo de las 123 cartas con «This spell costs {N} less to cast». La capa envuelve `costOf` y resta maná genérico antes de cobrar: rebajas fijas, «for each <tipo o subtipo> you control» (artefactos, encantamientos, Equipment, Gate, Trasgos…, criaturas, tipos de tierra básica y colores distintos), «for each <tipo> card in your graveyard» e «if you control a/an <tipo o subtipo>» (también «a creature with power N or greater» y «a creature with <palabra clave>»). Quién lanza se deduce de la mano que tiene la carta, así que la mano, el aviso de maná y la IA ven el mismo coste. Lee 73 de las 123 cartas de la caché. 12 pruebas nuevas; `node tests/rules.mjs` → 245 en verde. Aproximaciones: solo se quita genérico (una carta de solo símbolos de color no se abarata); no se leen «if it targets …» (7 cartas), ni «where X is …» (devoción, mayor poder, vida perdida), ni «… this way» (bargain, vida pagada, cartas desterradas), ni «for each card exiled/sacrificed this way» (50 cartas sin leer).

Dos fichas en un hechizo (`index.html`, `tokenSpecs`): «Create a 1/1 red Dinosaur creature token with haste and a 1/1 white Human Soldier creature token» (Forbidden Friendship) creaba solo la primera, porque el lector se llevaba la segunda en la cola de la frase. Ahora se busca cada ficha por separado y se añade la que falte, sin duplicar la que ya salió. Dos pruebas nuevas en `tests/rules.mjs`.

Channel y Unearth (`js/rules_activate.js`, nuevo): las 23 cartas de NEO con «Channel — {coste}, Discard this card: efecto» y las 20 de BRO con «Unearth {coste}» solo se podían lanzar por su coste normal. Ahora la carta de la mano lleva un botón «⇢» (Channel): paga el coste, la descarta al cementerio y pasa el efecto a `applySpell`; si el texto dice «This ability costs {1} less to activate for each legendary creature you control», se resta genérico por cada criatura legendaria. En la vista del cementerio, una carta con Unearth lleva el botón «⚰»: paga el coste, entra al campo sin mareo de invocación y se exilia al empezar el turno siguiente con el puente `END_TURN_HOOKS`. Lee 21 de las 23 de Channel (Roaring Earth y Shigeki piden {X}) y las 20 de Unearth. 9 pruebas nuevas; `node tests/rules.mjs` → 254 en verde. Aproximaciones: el efecto de Channel se pasa tal cual, así que lo que el motor no lea (buscar en la biblioteca, «top or bottom») no se resuelve; Channel se ofrece en cualquier momento porque es una habilidad activada y el motor no tiene prioridad; Unearth solo a velocidad de conjuro para el jugador.

Cierre de la tanda de activaciones (mismo día): Channel con `{X}` ya se ofrece (Roaring Earth y Shigeki, las 23 de 23). La X se paga con genérico y sus dos efectos se resuelven en la capa: la tierra pasa a criatura 0/0 verde con X contadores +1/+1 y prisa, y las X cartas no legendarias vuelven del cementerio a la mano. Un permanente desenterrado que sale del campo por otra vía (muere, se sacrifica, vuelve a la mano) se exilia igual, como dice la regla. La IA usa las dos: en su turno desentierra su mejor carta del cementerio y canaliza las cartas que no puede lanzar por su coste normal. Se corrigió además el coste de Channel con dos símbolos iguales: `{GG}` se leía como un genérico y ahora se escribe `{G}{G}`. 5 pruebas nuevas; `node tests/rules.mjs` → 267 en verde. Comprobado en una página de prueba que carga `index.html` de verdad: los botones «⇢», «⚰», «⧉» y «⚙» aparecen en la mano, en la pila del cementerio y en la mesa, y el clic de prototipo lanza la carta como 2/2 y el de Unearth devuelve la criatura al campo.

Prototype y Reconfigure (`js/rules_proto.js`, nuevo): las 18 cartas de BRO con «Prototype {coste} — P/T» y las 14 de NEO con «Reconfigure {coste}» solo se podían lanzar por su coste normal y el artefacto nunca se anexaba. Ahora la carta de la mano con prototipo lleva un botón «⧉»: paga el coste de prototipo y el permanente entra al campo con la fuerza y la resistencia de prototipo, con sus tipos y habilidades (el clic normal de la carta sigue lanzándola por el coste completo y su tamaño normal). En tu campo, el artefacto criatura con reconfigure lleva un botón «⚙»: paga el coste y lo anexa a una criatura tuya (se elige con el selector del motor, que muestra nombre e imagen) o, si ya está anexado, lo suelta. Mientras está anexado su carta pasa a no criatura y con la palabra equipo, así que `bonusOf` y `grantedKw` del motor le dan el bono de «equipped creature gets +X/+Y», las palabras clave y la limpieza al salir del campo. Si la criatura anexada muere, el artefacto vuelve a ser criatura en el siguiente repintado. 8 pruebas nuevas; `node tests/rules.mjs` → 262 en verde. El permanente con prototipo toma el coste, el valor de maná y los colores del coste de prototipo (CR 718.4) y conserva tipos y habilidades. La IA usa Reconfigure: en su turno anexa su artefacto a la criatura más grande que tiene. Aproximaciones: Reconfigure solo a velocidad de conjuro para el jugador; no se disparan los «whenever this creature or equipped creature deals combat damage» como equipo. 4 pruebas nuevas; `node tests/rules.mjs` → 267 en verde.

Devoción (`js/rules_devotion.js`, nuevo): las 25 cartas de THB con «your devotion to …» contaban 0, así que Daybreak Chimera y Drag to the Underworld no se abarataban, Anax, Callaphe, Daxos, Renata y Tymaret no tenían su P/T, los Dioses eran criaturas siempre y los efectos con X no hacían nada. Ahora la capa cuenta los símbolos de color en el coste de tus permanentes (un híbrido `{W/U}` cuenta en los dos; Altar of the Pantheon suma 1 a cada color), rebaja el genérico de los dos hechizos con `costOf`, suma el P/T que falta con `bonusOf`, cambia `card.creature` a falso mientras la devoción no llega al umbral (Athreos y Klothys piden 7; el resto, 5) y resuelve dentro de `applySpell` el −X/−X (Blight-Breath Catoblepas), el −X/−0 (Threnody Singer), el drenaje de Gray Merchant, la vida de Setessan Petitioner, las fichas de Reverent Hoplite y el +X/+X de Klothys's Design. La IA usa las mismas reglas. 19 pruebas nuevas; `node tests/rules.mjs` → 286 en verde. Aproximaciones: Nyx Lotus (maná), Thassa's Oracle (mirar la biblioteca) y el definitivo de Elspeth (−8) quedan fuera; el −X/−X se marca con `tempBoostP`/`tempBoostT`, que `herald_rules_fix.js` borra al cerrar el turno; al apagar a un Dios se cambia una copia de `perm.card`, y otro efecto que reescriba esa carta puede perder la marca; los disparos de los Dioses siguen resolviéndose aunque no sean criatura.

Cuatro palabras clave más (`js/rules_keywords2.js`, nuevo): el escáner de los 16 sets marcó For mirrodin! (10 cartas de ONE), Hideaway (5 de SNC), Enlist (11 de DMU) y Casualty (12 de SNC) sin ninguna línea de código. Ahora el equipo con For mirrodin! crea un Rebel 2/2 al entrar y se anexa a él; el permanente con Hideaway destierra una de las N de arriba (la de más valor) y deja el resto al fondo, y un botón «▶» juega la carta escondida sin pagar su coste; la criatura con Enlist gira al atacar otra criatura libre y suma su fuerza hasta el final del turno (Guardian of New Benalia no dispara su «scry 2»); el hechizo con Casualty sacrifica la criatura de menos fuerza que llegue al umbral y se resuelve dos veces, también «Casualty X». 11 pruebas nuevas; `node tests/rules.mjs` → 297 en verde. Aproximaciones: la copia de Casualty usa el mismo objetivo y el sacrificio ocurre antes de resolver; Hideaway no espera a la condición de cada carta (atacar con 10 criaturas, lanzar un multicolor, robar la primera carta); `attachEquip` del motor puede anexar el equipo a otra criatura después del Rebel; Enlist no pregunta.

Huecos medidos de los 16 sets (`js/rules_more2.js` y `js/rules_extra.js`, nuevos): Survival dispara al entrar en la segunda fase principal si la criatura está girada; Compleated paga 2 vidas por símbolo Phyrexian cuando no hay fuente del color y baja 2 la lealtad; «This creature can't block» y «loses all abilities» se leen del texto y de las Auras anexadas (también el efecto del turno); «Draw N, then discard M» hace las dos acciones (antes solo descartaba); los contadores -1/-1 y los de palabra clave se ponen al entrar; «counter target spell unless its controller pays {N}» deja pagar al rival y, si no puede, contrarresta (Spell Stutter suma por Faerie); las copias de instantáneo o conjuro se resuelven dos veces (preparada para el siguiente hechizo o estática mientras el permanente esté en el campo, con Jin-Gitaxias una vez por turno); y «exile target creature you control, then return it» hace parpadear la criatura con sus disparos de entrada. 23 pruebas nuevas; `node tests/rules.mjs` → 320 en verde. Aproximaciones: la copia usa el mismo objetivo; «unless pays» paga siempre que pueda; Syncopate usa X = 2; el parpadeo elige la criatura de más fuerza; quedan fuera los contadores con X (11 cartas), los de nombre propio y Whirlwind Denial.

En el mismo cambio se corrigió `js/rules_activate.js`: leía el coste con `manaCost`, que no es global en el motor, así que Channel y Unearth se cobraban como 0. Ahora el coste se lee con `costOf`, como el resto de capas.

## Pendiente
- Channel y Unearth: hechos y con pruebas (`js/rules_activate.js`), pero falta verlos en una partida real; las 23 de Channel y las 20 de Unearth ya se leen.
- Prototype y Reconfigure: hechos y con pruebas (`js/rules_proto.js`), pero falta verlos en una partida real con cartas de BRO y NEO; el bono de equipo no dispara sus «combat damage» como equipo.
- Instantáneos de la IA: hechos y con pruebas (`js/rules_ai_instant.js`), pero falta verlos en una partida real con cartas de la mano de la IA.
- Mazmorras: las salas de Tomb of Annihilation eligen por ti. Falta probarlo en una partida real.
- «Exile the top N, you may play them»: hecho y con pruebas (`js/rules_sets9.js`), y la mazmorra ya lo usa; falta jugarlo en una partida real, con el botón «▶» de la pila del destierro.
- Blight: hecho y con pruebas (`js/rules_blight.js`), pero falta verlo en una partida real con cartas de ECL; el coste de las habilidades activadas con blight no se cobra todavía.
- Dropkick Bomber: hecho y con pruebas (`js/rules_dropkick.js`), pero falta verlo en una partida real; el sacrificio solo cuenta el daño al jugador.
- Ninjutsu: hecho y con pruebas (`js/rules_ninjutsu.js`), pero falta verlo en una partida real con cartas de NEO; se usa antes de atacar y la IA no lo usa.
- Rebajas de coste: hechas y con pruebas (`js/rules_cost.js`) para 73 de las 123 cartas; faltan las que dependen del objetivo, de «where X is», de «this way» (bargain, vida pagada) y del cementerio contado por la propia carta. Falta verlo en una partida real.
- Haphazard Bombardment y Blast Zone: hechos y con pruebas (`js/rules_bombardment.js`), pero falta verlos en una partida real; los cuatro de la mira se eligen solos y el botón de X llega hasta 4.
- Fenómenos de las capas nuevas (batallas, boca abajo, tramar, incubar): hechos y con pruebas, pero falta probarlos en una partida real con cartas de esos sets.
- Disfraz: falta el ward {2} mientras la carta está boca abajo, y los disparos de «cuando se gira boca arriba».
- Lista completa de reglas que faltan y plan por fases: `PLAN-REGLAS.md`.
- Pruebas de reglas: `node tests/rules.mjs`.

## Reglas: Delirium y la medida de huecos

- **Delirium** (`js/rules_delirium.js`, nuevo): las 20 cartas de DSK ya se leen. La capa cuenta los tipos de carta distintos del cementerio y, con cuatro o más, resuelve la cláusula «Delirium — If there are four or more…» del hechizo, aplica la rebaja de coste de Drag to the Roots con `costOf`, deja pasar los disparos con «if/while there are four or more…» y pone o quita el bonus «gets +1/+1 and has X» y el «can't block» de Patchwork Beastie al pintar. 10 pruebas nuevas; `node tests/rules.mjs` → 330 en verde. Aproximaciones: Let's Play a Game resuelve solo el primer modo; Demonic Counsel suma la cláusula en vez de cambiar la búsqueda; Patchwork Beastie deja de bloquear pero sigue pudiendo atacar; las habilidades activadas desde el cementerio (Balustrade Wurm, Resurrected Cultist) quedan fuera.
- **Medida de huecos** (`tools/rules_gap.mjs`, nuevo): cada mecánica tiene una sonda en el código, así que la fila sale HUECO cuando no hay código que la trate, aunque la palabra esté en la lista de costes de `rules_core.js`. `--cards` enseña las cartas de cada hueco. Resultado con «at random» hecho: 63 mecánicas con cartas, 57 con código, 7 cartas en 6 huecos.
- **Pendientes** (`PENDIENTES.md`, nuevo): lista viva con casillas. Solo quedan los seis contadores con nombre propio (7 cartas), que necesitan un almacén de contadores en el motor.
- `index.html` carga `js/rules_delirium.js` después de `rules_extra.js`; `sw.js` sube a la versión `2026-12-11-2` y precarga las dos capas.

## Reglas: «at random» (9 cartas)

- **Capa nueva** (`js/rules_random.js`): el motor no elegía nunca al azar, repetía siempre el primer elemento. La capa lee `Math.random` (o `window.RDM.rand` en las pruebas) y ya trata las nueve cartas: descarte al azar de Urgoros y Skullknocker Ogre al hacer daño de combate, modo y ficha al azar de Outlaws' Merriment en el mantenimiento, contador al azar de Crystalline Giant al empezar el combate, +1/+1 y prisa de Gallia a los Sátiros y su descarte al atacar con tres, el 2/3/4 al azar de Haktos con protección en el combate, la rebaja y la copia de Capricious Hellraiser, y la exilia y copia de Arcane Bombardment. Haphazard Bombardment ya estaba en `rules_bombardment.js`.
- 13 pruebas nuevas; `node tests/rules.mjs` → 342 en verde. Aproximaciones: Gallia descarta siempre que tenga mano; Haktos solo se protege en el combate; la ficha Pícaro hace su daño al rival; las copias no eligen objetivos nuevos.
- La sonda de «at random» en `tools/rules_gap.mjs` mira la clave `rdm.random` de la capa, no la palabra del texto.

## Reglas: contadores con nombre (7 cartas)

- **Capa nueva** (`js/rules_counters.js`): el motor guarda un solo número de contadores (`perm.ctr`, `perm.mctr`), así que no podía leer «page», «wish», «divinity», «fellowship», «revival» ni «task». La capa añade `perm.nctr`, un número por nombre, sin tocar `ctr`/`mctr` ni `addCtr`.
- **Tome of Legends**: entra con un page, suma otro al atacar (una vez por combate) y con {1}, {T} y un page roba una carta. **Wishclaw Talisman**: entra con tres wish y con {1}, {T} y uno busca la mejor carta de la biblioteca, baraja y pasa a un oponente. **Myojin of Night's Reach**: entra con divinity, es indestructible mientras lo tenga y al quitarlo cada oponente descarta su mano. **Nine-Lives Familiar**: entra con ocho revival y al morir vuelve al final del turno con uno menos. **Banner of Kinship**: elige el tipo más común, entra con un fellowship por criatura de ese tipo y les da +1/+1 por cada uno. **Heliod's Punishment**: entra con cuatro task, la criatura encantada gira para quitar uno y el Aura se destruye con el último. **Mazemind Tome**: pone page para adivinar o robar, y con cuatro se exilia y ganas 4 vidas.
- Botón «◆» en tus permanentes con estas habilidades; el jugador elige con el selector del motor. 11 pruebas nuevas; `node tests/rules.mjs` → 353 en verde.
- Aproximaciones: no hay comandante (Tome suma con cualquier criatura), Banner elige el tipo más común sin preguntar, Wishclaw busca la carta de más valor de maná que no sea tierra, Nine-Lives y Myojin entran siempre con sus contadores, la habilidad del Aura se ofrece en el Aura y gira al huésped, y la IA no usa estas habilidades.
- `index.html` carga `js/rules_counters.js` después de `rules_random.js`; `sw.js` sube a la versión `2026-12-11-3` y precarga la capa. `node tools/rules_gap.mjs` → 63 mecánicas, 63 con código, **0 huecos**.
- Prueba a mano del 11/12/2026: la insignia «◆» caía bajo el arte de la carta porque la capa no traía CSS. Nueva hoja `css/rules_counters.css` (arriba a la derecha, por encima de la imagen). Probado con Tome of Legends: la habilidad gira el artefacto, quita el page y roba.

## Tutorial: deja jugar con él abierto (11/12/2026)

- `css/herald_polish.css`: `#hpTutShade` pasa a `pointer-events:none` y el oscurecido baja de .74 a .34. El fondo transparente ya no se come los clics del tablero.
- `js/herald_tutorial.js`: las teclas de flecha e Intro solo se capturan si el foco está dentro de la tarjeta; Escape lo cierra y lo marca como visto; fuera el `aria-modal` porque ya no es modal. Eliminado el oyente del fondo.
- `js/auto_phase.js`: fuera el bloqueo por `#hpTutCard`; el pase automático del turno sigue con el tutorial abierto.
- `index.html`: sube el `?v=` de `css/herald_polish.css` (20261211a), `js/herald_tutorial.js` y `js/auto_phase.js` (20261211a). `sw.js` sube a `2026-12-11-5`.

## Posiciones de la pantalla de juego (11/12/2026)

- `js/undo_layer.js`: `startGame` quita el aviso «Partida guardada», que tapaba los botones del mulligan y se comía el clic de «Mantener 5».
- `css/undo_layer.css`: el aviso sube a `bottom:66px` y su `z-index` baja a 45 (debajo de las ventanas emergentes); la barra de deshacer sube a `bottom:60px` para no tapar la fila de abajo.
- Fila de abajo sin solapes: sonido `left:14`, «?» `left:56`, «Modo compacto» `left:96` y «Solitario» `left:226`, todos a `bottom:14`. En pantallas estrechas el compacto sube a `bottom:110`.
- `css/board.css`: el atajo de teclado pasa a `right:16px; bottom:58px` y deja libre la píldora del turno.
- `index.html`: `css/board.css`, `css/undo_layer.css`, `js/undo_layer.js` y `js/sfx.js` llevan ahora `?v=20261211a` (antes los dos de undo no tenían versión y el navegador los guardaba). `sw.js` sube a `2026-12-11-6`.

## Colecciones: fuera el Heraldo Económico (C+U)

- **Tabla de Sets** (`js/cap_coll.js`): fuera la columna «C+U» y la columna «Precio C+U», y las frases que las explicaban. Queda «Precio set» y la nueva **«Precio sin top 3»**: el total del set menos sus tres cartas más caras. Al pasar el ratón, la celda dice cuánto suman esas tres y cuáles son.
- **Detalle de cada set**: además de las rarezas por color, ahora enseña los **tipos de carta por color** del pool legal (criaturas, instantáneos, conjuros, encantamientos, artefactos, planeswalkers).
- **Datos**: `data/herald_prices.js` se regenera con `set`, `noTop3`, `top3`, `top3Names`, `cards` y `updated`; nuevo `data/herald_types.js` con los tipos por color. Los dos los escribe `tools/herald_set_data.py`, que baja las cartas de Scryfall y guarda caché en `tools/set_cache/`.
- **Generador** (`js/cap_gen.js`): fuera la casilla «Comunes e infrecuentes (económico)».
- **Documento** (`data/herald_doc.js`): retirada la sección 4.8 «Heraldo Económico» en ES/EN/FR con `tools/trim_doc_budget.py`.
- `sw.js` sube a la versión `2026-12-09-1` y precarga `data/herald_types.js`; `index.html` sube el `?v=` de `cap_coll.js`, `cap_gen.js`, `herald_doc.js`, `herald_prices.js` y añade el script de tipos.

## Cargar cartas sin conexión y fuera el «Failed to fetch» (11/12/2026)

- **Causa**: el aviso «No se pudo guardar: Failed to fetch» traía el error de red del navegador. El editor de colecciones y el generador pedían el set entero a Scryfall; si la petición fallaba, el texto inglés acababa en el aviso de guardado.
- **Caché primero** (`js/cap_coll.js`, `js/cap_gen.js`): las cartas del set se leen de `effectcraft/cache/SSSS.json`, la misma caché del desafío del día. La red solo se usa si falta el archivo, así que los dos paneles cargan sin conexión y sin esperas.
- **Aviso claro**: un fallo de red se dice en tu idioma («sin conexión con Scryfall. Revisa tu conexión y vuelve a intentarlo.»). Se comprueba la conexión con una petición corta y el aviso distingue «sin red» de «Scryfall no dio cartas».
- **Guardar no se confunde con cargar**: «Guardada» se avisa antes de recargar el set; si la recarga falla, no parece que falló el guardado.
- `index.html`: `cap_gen.js?v=20261211c`, `cap_coll.js?v=20261211f`. `sw.js` sube a `2026-12-11-25`.

## Caché en un solo sitio, laboratorio de mazos y Pirexianos (11/12/2026)

- **Caché y avisos de red, una sola vez** (`js/herald_cache.js`, nuevo): las cinco piezas que estaban copiadas en `js/cap_coll.js` y `js/cap_gen.js` — texto del fallo de red, paso de JSON de Scryfall a cartas, caché `effectcraft/cache/<set>.json`, sonda de conexión y carga del set — viven ahora en un archivo. El editor, el generador y el desafío del día usan las mismas; en los dos primeros solo queda un envoltorio que pasa el aviso ya traducido.
- **Idea 5 · Laboratorio de mazos** (`js/deck_compare.js` y `css/deck_compare.css`, nuevos): botón «⇄ Comparar» en la barra de «Mis mazos». Abre una ventana con dos desplegables (mazo A y mazo B) y enseña el resumen de cada mazo — cartas, criaturas, tierras, VMC media y colores — y las diferencias en cuatro grupos: solo en A, solo en B, cantidad distinta (`1 → 2`) y en los dos. No cambia `renderPacks` ni los ids del tablero.
- **Pirexianos: «Corrupted»** (`js/rules_phyrexian.js`, nuevo): las 18 cartas de ONE con esa frase actuaban sin mirar el veneno. Ahora la condición es real (el rival tiene 3 o más contadores de veneno): si no se cumple, la frase se quita antes de resolver; si se cumple, se añade lo que faltaba (Anoint with Affliction destierra cualquier criatura, Feed the Infection quita 3 vidas, Incisor Glider da +1/+1 al equipo, Phyrexian Atlas quita 1 vida al girarse, Goliath Hatchery roba por el tóxico, Skrelv's Hive hace su ficha y las palabras clave se ponen y se quitan). Aproximaciones: las habilidades activadas con «Activate only if…» no están en el motor, Viral Spawning usa el flashback sin mirar el veneno y Bring the Ending contrarresta igual.
- **Medida Pirexiana** (`tools/phyrexian_audit.mjs`, nuevo): 208 cartas de ONE y DMU con texto Pirexiano, 0 sin código. `tools/phyrexian_check.mjs` prueba el comportamiento con un motor falso: 15 comprobaciones, 0 fallos.
- `index.html`: `cap_gen.js?v=20261211d`, `cap_coll.js?v=20261211h`, `herald_daily.js?v=20261211f`; nuevos `herald_cache.js`, `rules_phyrexian.js`, `deck_compare.js` y `deck_compare.css`. `sw.js` sube a `2026-12-11-26` y precarga los cuatro.

Probado en el navegador: WOE desde la caché (276 cartas, cero peticiones a Scryfall); con Scryfall cortado y un set sin caché (BLB) sale «sin conexión con Scryfall.»; «⇄ Comparar» abre con dos mazos y agrupa «Solo en B», «Cantidad distinta» y «En los dos» con sus cantidades.

## Rival con personalidad (idea 6, 11/12/2026)

- **Cuatro rivales** (`js/herald_rival.js`, nuevo): Reyna la Temeraria (agresiva), Maestro Oren (defensiva), Nix, la Sombra (tramposa) y Tamsin la Acaparadora (codiciosa). Cada partida elige uno al azar y no repite el de la partida anterior (`localStorage` → `herald_rival_last`). El nombre y el estilo salen en un cartel al empezar y quedan en el registro.
- **Comentarios**: habla al empezar, cuando pasa turno, cuando lanza, cuando recibe daño, cuando mata o pierde una criatura y al ganar o perder. Van al registro y a un aviso corto, con `«Nombre»` delante. Hay un mínimo de 9 s entre comentarios para no inundar la mesa.
- **Estilo de juego**: no toca reglas, vidas ni costes. Solo cambia las preferencias de la IA: agresiva sube el peso de criaturas baratas con prisa y ataca con todo; defensiva prefiere el removal y las criaturas de resistencia 4 o más, gasta menos en cartas caras y ataca solo si el combate sale bien; tramposa prefiere instantáneos y removal; codiciosa prefiere robar y las cartas caras. Los dos enganches están en `js/ai_upgrade.js` (`rank` del lanzamiento y `planAttackers`), leídos con `window.RIVAL.castScore` y `window.RIVAL.attackChoice`.
- **Sin piloto automático**: con el piloto activo o en el banco de partidas (`__simFast`) el rival no habla y no cambia la IA, para no ensuciar las tandas.
- Textos en español, inglés y francés.
- `index.html`: nuevo `herald_rival.js?v=20261211b` al final. `sw.js` sube a `2026-12-11-28` y lo precarga.

Probado en el navegador (1280 px, campaña de WOE): sale el cartel del rival, el registro enseña «🎭 Maestro Oren · rival defensiva · espera su momento» y el saludo; al lanzar la IA una carta dice su frase; el combate hace 2 de daño y comenta «Calculado. Casi.»; al perder la partida habla una sola vez. `node --check` bien en `herald_rival.js`, `ai_upgrade.js` y `sw.js`; `node tests/rules.mjs` sigue en 370 en verde.

## Mecánicas de partida real arregladas (12/12/2026)

Cierra los cinco fallos que dejó la prueba en partida real del 12/12/2026
(`tools/probe_mechanics.js`, ahora 12 de 12 en verde).

- **Nombres traducidos.** `js/rules_bombardment.js` busca también el nombre
  inglés de la carta (`card.name`), no solo el que se pinta. Con la mesa en
  español ya reconoce «Zona de explosión» y «Aplastamiento al azar».
- **Gancho de habilidades** (`index.html`, `useAbility`): nueva lista
  `window.ABILITY_HOOKS`, que corre después de comprobar el coste y antes de
  pagar y sacrificar. Si un gancho devuelve `false`, la habilidad no se activa.
- **Blight activado** (`js/rules_blight.js`): la habilidad «{T}, Blight 1: …»
  cobra su coste con ese gancho; sin criatura que reciba los contadores, no se
  activa.
- **Blast Zone** (`js/rules_bombardment.js`): el botón «＋X» busca la carta en
  `#jYouLand` (las tierras no se pintan en `#jYouBf`) y la habilidad de {3}
  guarda la carga al activarse, porque se sacrifica a sí misma. El panel de X
  usa `window.RULES.picker`, así que el jugador elige.
- **Instantáneos de la IA** (`js/rules_ai_instant.js`): `respond()` y
  `endStepCast()` pasan a `castAi` el id de una criatura (`pickTarget`), con
  preferencia por las no legendarias cuando el texto lo pide.
- **Dropkick Bomber** (`js/rules_dropkick.js`): el motor ofrece la habilidad
  «{R}» porque «gains flying» entra en su lista de efectos admitidos. El volar
  solo se concede al activar la habilidad, no al lanzar la carta, y el selector
  del motor se abre para elegir el Trasgo.
- **Motor** (`index.html`): «Destroy target nonlegendary creature» se resuelve
  (la búsqueda pedía «destroy target creature» exacto). Las habilidades con
  coste `{X}` ya no se ofrecen en el panel; Blast Zone usa su botón.
- `index.html`: `rules_ai_instant.js?v=20261212d`, `rules_blight.js` y
  `rules_dropkick.js` a `20261212b`, `rules_bombardment.js?v=20261212b`.
  `sw.js` sube a `2026-12-12-72`.

Probado en el navegador con el banco en partida real: Channel, Unearth,
Prototype, Reconfigure, Ninjutsu, Blight, Dropkick Bomber, Haphazard
Bombardment, Blast Zone, mazmorra, instantáneo de la IA en respuesta (Cast Down
mata a un Glotón de cartílagos) y al final del turno. Consola: solo los 404 de
fichas de Scryfall. `node tests/rules.mjs` en 370, `node tests/zoom_touch.mjs`
en 7 y `tools/rules_gap.mjs` sin huecos. Aproximación que queda: el motor no
comprueba «nonlegendary» al resolver, así que Cast Down destruye una legendaria
si es la única criatura; la IA ya no la elige.

## Simulaciones que se bloqueaban (12/12/2026)

Una tanda de «Probar mazo» a veces se quedaba parada minutos en una partida:
el motor esperaba **1 segundo por cada carta** que lanzaba la IA
(`aiCast`), una pausa pensada para que el jugador vea la jugada. Un turno con
cinco cartas eran 5 s, y con el heraldo y más cartas, hasta 20 s. El tope por
partida (3 s) solo se miraba entre turnos, así que no cortaba esa espera.

- **Sin pausas en el banco** (`index.html`, `aiCast`): con `window.__simFast`
  no se espera después de lanzar, ni por el heraldo.
- **Tope dentro del turno**: `aiCast` mira `window.__simDeadline` en cada
  vuelta y suelta el turno si la partida ya pasó de su presupuesto.
  `js/battle_test.js` pone ese tope en cada partida y lo borra al acabar.
- **Cesión del hilo entre partidas, no entre turnos** (`js/battle_test.js`):
  una espera por turno hacía que el navegador la frenase a 1 s. Ahora se cede
  solo al terminar cada partida, con un canal de mensajes (`MessageChannel`),
  que el navegador no frena. `runAll` también admite `onGame` para ver el
  tiempo de cada partida.
- **Tope por partida a 6 s** (antes 3 s): las partidas normales duran 50-300 ms,
  así que 6 s solo corta un caso roto.
- `index.html`: `battle_test.js?v=20261212d`. `sw.js` sube a `2026-12-12-76`.

Medido en el navegador: 30 partidas seguidas, mediana 53 ms y la más lenta
407 ms, ninguna descartada. Una tanda completa del panel (10 mazos × 2
partidas) en 2,6 s, la más lenta 0,71 s, 0 descartadas. Antes de los cambios la
misma tanda llegaba a partidas de 4,8 s y el panel podía tardar minutos. Los
resultados guardados de prueba se borraron al terminar.

## El bucle de los modales que bloqueaba las simulaciones (12/12/2026)

Revisión del arreglo anterior. Quedaba un bloqueo de verdad: una partida con
cartas modales («Choose two — • …») se quedaba congelada y el navegador no
respondía.

- **Causa** (`js/rules_core.js`): la capa leía el texto con `enText`, que
  prefiere `card.en` (la carta entera) antes que `card.oracle` (lo que toca
  resolver). Al aplicar un modo elegido pasaba una copia con `oracle: modo`,
  pero `en` seguía siendo el texto completo, así que el modo se volvía a leer
  como «Choose two — • …» y elegía modos otra vez, sin fin. Cada vuelta
  aplicaba todos los modos y llamaba a `checkDeaths`: una partida llegó a
  44.000 llamadas y seguía. Lorehold Command lo disparaba; por eso STX y las
  parejas blancas eran las que se colgaban.
- **Arreglo**: `rulesApplySpell` usa `card.oracle` primero y, al aplicar un
  modo, la copia lleva el texto del modo también en `en`. Con eso cada modo se
  resuelve una vez.
- **Efecto en la lentitud**: la pareja RG de FDN (0,7-1,4 s por partida) usaba
  el mismo camino. Ahora la partida más lenta de 30 es 40 ms.
- **De paso**:
  - `tokenSpecs` (`index.html`) ya no crea dos fichas de una: «3/2 red and
    white Spirit» dejaba «And White Spirit» en el segundo pase y no reconocía
    la repetida. Lorehold Command ahora crea **una** ficha llamada Espíritu.
  - `teamPump` (`js/rules_core.js`) lee 90 caracteres de cola (no 40), así que
    «get +1/+0 and gain indestructible and haste until end of turn» sí se
    aplica y se quita del texto; antes quedaba el trozo y el motor decía «se
    resuelve sin efecto». Las palabras clave del trozo se dan con `tempKw`.
- Pruebas nuevas: el pump con prisa que deja el texto limpio y una sonda de que
  el resolutor de modos lee el modo elegido. `node tests/rules.mjs` → 372.
- `index.html`: `rules_core.js?v=20261212c`. `sw.js` sube a `2026-12-12-79`.

Medido en el navegador: 40 partidas de parejas blancas de STX (WB, WR, WG, WU)
con mediana 20 ms y máxima 46 ms, ninguna descartada ni colgada. 100 partidas
mezclando FDN, WOE, ONE, DMU y STX: mediana 18 ms, 90 % por debajo de 28 ms,
máxima 39 ms, ninguna descartada. Lorehold Command con dos modos: una ficha
3/2, +1/+0, indestructible y prisa. Consola: solo los 404 de fichas de
Scryfall.

## El banco de «Probar mazo» daba el punto a quien perdía (12/12/2026)

La tabla de partidas del editor parecía decir que el azul dominaba: DOM con WU
al 68 % y BG al 23 %. Era al revés. `js/battle_test.js` (`playGame`) asignaba la
victoria al jugador que llegaba a 0 vidas:

```js
if (A.life <= 0 && B.life > 0) winner = 1;   // 1 = A, que acaba de morir
else if (B.life <= 0 && A.life > 0) winner = 2;
```

Como casi todas las partidas acaban por daño, cada resultado salía cambiado. La
rama de desempate por vidas sí estaba bien, y por eso el fallo pasaba
desapercibido: parecía una diferencia de mazos, no un error de cuenta.

Arreglado: gana el que queda vivo (`A.life > 0 && B.life <= 0` → A). Comprobado
en el navegador con 10 partidas WU-BG: con la victoria (1) A siempre se queda
con vidas y B a 0, y al revés. `node --check` en verde.

Medida con la colección DOM montada con el criterio del propio editor
(`smartSpells`, 12 hechizos + 8 básicas por color), 360 partidas, 8 por
enfrentamiento y asientos alternos: BG 72,2 %, BR 61,1 %, WG 55,6 %, UB 55,6 %,
WB 52,8 %, WR 45,8 %, UG 44,4 %, RG 62,5 %, WU 29,2 %, UR 20,8 %. Las cifras
antiguas de DOM son casi el espejo exacto (WG 44 ↔ 55,6; UB 49 ↔ 55,6; BG 23 ↔
72,2). El azul no domina: en DOM es el color más flojo de la simulación.

Los resultados viejos (`heraldo:battle:v2`) estaban invertidos y no se podían
corregir uno a uno, así que **se borran solos al cargar** (21/12/2026): el
registro pasa a `heraldo:battle:v3` y `loadStore` vacía la clave `v2` antes de
leer. Los resultados guardados con el código arreglado usan `v3` y no se tocan.

- `index.html`: `battle_test.js?v=20261212e`. `sw.js` sube a `2026-12-12-80`.

## X de verdad en hechizos (21/12/2026)

La X pagada no llegaba a la carta. `castResolved` copiaba la carta con `Object.assign`
sin la X y `castX` solo cambiaba la X del texto, así que toda capa o rama que lee
`card.x` recibía `undefined` y usaba 1. Ahora `castX` deja `card.x = x` y
`castResolved` pasa `x` a `applySpell`.

Dos ramas del analizador central probaban el **nombre** de la carta contra el
texto de la carta («genesis wave», «displacement wave»), así que nunca entraban.
Ahora miran `card.name`.

Las listas de objetivos con X ya funcionan: «Destroy X target artifacts» o
«Destroy 3 target artifacts» borran esa cantidad (`destM` admite `N target` y
`twice x target`, y el tope sale de la cláusula o de `card.x`).

Además, dos cartas sueltas del bucle:

- **Thunder Salvo** (OTJ): cuenta los hechizos lanzados en el turno. Nuevo contador
  `P.spellsCast` con marca de turno (`P.spellsStamp`), que sube en las dos vías de
  lanzamiento; la carta usa «otros hechizos» (el suyo no cuenta).
- **Analyze the Pollen** (MKM): busca una tierra básica (o una criatura o tierra
  si no hay) y la pone en la mano. El coste «collect evidence» no se cobra: el
  motor no guarda la evidencia.

Medido con `node tools/x_probe.mjs` (applySpell central, X = 3): 120 de 149
hechizos con `{X}` hacen algo, 0 acciones esperadas sin ejecutar. Antes: 116.
Quedan 29 sin acción central: buscar en la biblioteca por valor de maná X, crear
copias con X, las «March of …» (coste adicional de exiliar cartas), repartir X
contadores y exiliar las X primeras cartas. `node tests/rules.mjs` en 574 en
verde (3 pruebas nuevas). `sw.js` a `2026-12-21-021`. El bucle deja 1 carta
compleja en `PENDIENTES-AUTO.md`: Break Out (MKM).

## Bucle de correcciones (21/12/2026)

Plan en `PLAN-CORRECCIONES.md`. Se fue en vueltas: cada carta del lote, su
prueba y la medida otra vez.

- **Fase A (cola de complejas):** Break Out, Doppelgang, Eliminate the
  Impossible, Expose the Culprit, Hustle y Analyze the Pollen.
- **Fase B (hechizos con X):** cerrada. `node tools/x_probe.mjs` da 149/149
  con acción, 0 acciones esperadas sin ejecutar. Antes de la vuelta: 116/149.
- **Familias nuevas en el analizador central:**
  - exiliar un permanente objetivo por tipo, lado y estado (con límite «up to N»
    y «any number of»), sin tocar los textos que devuelven la carta;
  - daño igual al número de tierras, criaturas o instantáneos y conjuros del
    cementerio;
  - buscar en la biblioteca y poner en la mano, por tipo y por básicas;
  - mirar las N de arriba y poner una o dos en la mano (el resto al fondo o al
    cementerio, según el texto);
  - exiliar las X de arriba, copias con X, ganar el control de X criaturas,
    repartir X contadores, buscar por valor de maná X.
- **Medida:** auditoría central de 83.9 % a 87.9 % (3176/3615). Siguen 439
  cartas sin acción central; las capas resuelven muchas.
- `node tests/rules.mjs` en 578 en verde. `forge_gap` 0 huecos.
  `sw.js` a `2026-12-21-022`.

### Medida con capas (`tools/layers_probe.py`, 21/12/2026)

La auditoría de textos solo mira el `applySpell` central. La nueva medida abre
la página en el navegador con las 46 capas `rules_*.js` cargadas y llama al
`applySpell` real sobre un tablero falso. Compara vida, zonas, tamaño, daño,
palabras clave y propiedades de cada permanente antes y después.

Dos controles: un texto inventado no cambia nada y Lightning Bolt cambia algo.
Los dos pasan.

De las 412 cartas sin acción central: 130 las resuelven las capas y 282 no
tienen efecto conocido. El 282 es un tope: el tablero falso no cubre todos los
casos y alguna función está anulada (Time Stop sale como rota y no lo está).

### Lote 1 de correcciones (21/12/2026)

Familias «look at the top» y «choose one»: 21 cartas. Entra un motor general de
«mira las N de arriba y pon hasta M de entre ellas» (a la mano o al campo, con
filtro de tipo y valor de maná), el sacrificio y el exilio forzados al rival,
la copia de un objetivo, robar el control de las criaturas de fuerza 4 o más y
«-X/-X y ganas X vidas».

Después del lote: auditoría central 88.5 % (3200/3615), 389 cartas sin acción
central, 122 resueltas por capas y **267 sin efecto**. `node tests/rules.mjs` en
578 en verde. `sw.js` a `2026-12-21-023`.

## Tablero a pantalla completa (13/12/2026)

Capa nueva `css/arena_v17_tablero.css`, inspirada en la mesa de Arena. **No
toca el fondo del jugador**: solo apaga paneles para que su fondo se vea entero.

- Al jugar, la cabecera del sitio y el panel «Prepara la partida» se ocultan y
  la mesa ocupa la ventana (`#jTable` a 100dvh). `main` y `#jugar` quedan a cero.
- La vida es un medallón redondo de 68 px con aro dorado, uno por jugador.
- Las zonas de mano, tierras y campo no llevan caja: el velo suave queda solo
  en el campo de batalla. Mano, tierras y campo propios ya salen sin borde ni
  imagen de fondo (comprobado con `getComputedStyle`).
- Los botones (Piloto, Reiniciar, Conceder, dificultad) pasan a un racimo
  pequeño arriba a la derecha, fuera del centro de la mesa.

Comprobado en el navegador: `header` oculto mientras `body.playing`, vida de
68 px en círculo, tierras y campo sin caja. La captura final no se pudo tomar
(error del puente de captura); la vista previa sí se vio con la mesa llena y el
fondo intacto, con el panel de la mano de la IA todavía oscuro a propósito.

`sw.js` sube a `2026-12-13-83` y precarga el archivo nuevo.

## Fuerza de los 16 sets y estrellas en la página de Sets (13/12/2026)

`js/set_ratings.js` (nuevo) juega las 10 parejas de cada set contra las de los
otros 15 y guarda el resultado en `heraldo:setratings:v1`. Mazos con el criterio
del propio editor (`smartSpells`): 12 cartas no básicas por color y 8 básicas del
mismo color; heraldo, la mejor criatura de las 24.

Tanda hecha: 50 partidas por pareja, 8.000 partidas, 0 descartadas, 500 por set.

| Set | Victorias | Estrellas |
|---|---|---|
| DOM | 61,8 % | ★★★★★ |
| ONE | 60,2 % | ★★★★★ |
| DSK | 57,4 % | ★★★★★ |
| WAR | 56,4 % | ★★★★☆ |
| FDN | 55,7 % | ★★★★☆ |
| THB | 55,7 % | ★★★★☆ |
| DMU | 52,0 % | ★★★☆☆ |
| WOE | 50,0 % | ★★★☆☆ |
| ECL | 49,2 % | ★★★☆☆ |
| IKO | 48,7 % | ★★★☆☆ |
| NEO | 46,4 % | ★★☆☆☆ |
| SNC | 46,3 % | ★★☆☆☆ |
| GRN | 44,6 % | ★☆☆☆☆ |
| ELD | 43,8 % | ★☆☆☆☆ |
| RNA | 40,4 % | ★☆☆☆☆ |
| BRO | 37,5 % | ★☆☆☆☆ |

La página de Sets tiene una columna «Fuerza» con las estrellas y el porcentaje.
Los sets medidos salen primero, ordenados de más a menos fuerza; el resto sigue
por fecha. Umbrales: 5 ≥ 57 %, 4 ≥ 53 %, 3 ≥ 48 %, 2 ≥ 45 %, 1 < 45 % (la media
del campo es 50 %). Comprobado en el navegador: 47 estrellas en la tabla y el
orden correcto.

## Editor de colecciones con aire de Arena (13/12/2026)

Capa `css/arena_v18_editor.css`: barra del sobre fija arriba, panel de análisis
pegado a la derecha y cartas que se levantan al pasar el ratón. Sin tocar el
fondo del jugador. **Sin verificar a ojo**: la captura salió con el editor vacío
(la colección no estaba cargada) y no dio tiempo a repetirla.

## «Volver» del fin de partida ya deja la pantalla de juego (13/12/2026)

El botón «Volver» del diálogo de fin de partida solo cambiaba de sección
(`data-go="jugar"`). La mesa seguía puesta y `body.playing` seguía activo, así
que se llegaba a «Jugar» sin ver dónde elegir la partida: ni desafío, ni
campaña, ni «Prepara la partida».

Ahora el botón hace lo mismo que «Reiniciar»: cierra el diálogo, oculta la mesa,
enseña `#jSetup`, quita `playing` de `body`, `main` y `#jugar` y refresca los
selectores. Comprobado en el navegador: tras pulsarlo, `#jSetup` visible, mesa
oculta, `body` sin `playing` y la pantalla con desafío, campaña y preparación a
la vista.

`sw.js` sube a `2026-12-13-84`.

## Las estrellas ya viajan con la web (13/12/2026)

La tanda de fuerza se guardaba solo en `localStorage` (`heraldo:setratings:v1`),
así que las estrellas salían en el navegador donde se midió y en ningún otro.
Ahora la medida está en `data/herald_strength.js` (`window.__HERALD_STRENGTH`) y
`js/set_ratings.js` la usa cuando no hay tanda propia. Comprobado: con
`localStorage` vacío, la tabla de Sets sigue enseñando las 47 estrellas y el
mismo orden.

BLB no aparece en la medida porque no está en `effectcraft/cache`: solo se
simularon los 16 sets con caché local. Para medirlo hay que traer sus cartas de
Scryfall y repetir la tanda.

`sw.js` sube a `2026-12-13-85` y precarga el archivo nuevo.

## Tanda completa: 55 sets (13/12/2026)

`tools/fetch_sets.mjs` baja de Scryfall las cartas de los sets jugables que
faltaban en `effectcraft/cache` (de 16 a 55). `js/set_ratings.js` pasa a jugar
los 55. Tanda: 40 partidas por pareja, 22.000 partidas, 0 descartadas.

Abre OTJ 78,8 %, BLB 73,0 %, FRA 63,5 %, MID 63,3 %. Cierra GRN 31,9 %,
FRF 34,5 %, STX 34,6 %, BFZ 35,1 %. ELD queda en 48,3 % (3 estrellas).

El resultado está en `data/herald_strength.js`, así que las estrellas salen sin
`localStorage`. Comprobado con `localStorage` vacío: 55 filas con estrellas y
170 estrellas en la tabla.

Por qué ELD no manda: sus mejores cartas son artefactos incoloros, Food y
sinergias de sacrificio. Heraldo no admite cartas incoloras y el motor casi no
juega Food (dos menciones en `index.html`), así que el set pierde su plan.

## Auditoría del analizador de textos de cartas (20/12/2026)

Se revisó si el analizador de textos de Herald se podía copiar de Forge. No:
Forge no analiza el texto oracle en tiempo de ejecución. Lee scripts
declarativos en `res/cardsfolder` (`K:`, `A:`, `T:`, `S:`, `R:`, `SVar:`,
`Oracle:`) con `CardStorageReader`/`CardRules.Reader`; `AbilityFactory`,
`Keyword`, `TriggerHandler` y `StaticAbility` los interpretan. `Oracle:` es
solo el texto visible. No hay un parser de texto natural reutilizable. Herald
mantiene su analizador por expresiones regulares y capas; la vía futura es
usar esos scripts como referencia o importarlos, no copiar un parser que no
existe.

Se añadió `tools/text_parser_audit.mjs`. Ejecuta el `applySpell` central real
sobre los 3615 instantáneos/conjuros de sets premier 2015→2026 y compara el
texto con las acciones observadas. Mide solo el analizador central: las capas
`js/rules_*.js` reescriben o resuelven muchas cartas antes. Resultado inicial:
2579/3615 con acción (71,3 %) y 1045 cartas con alguna acción esperada no
observada. Resultado final: 2674/3615 con acción (74,0 %), **2866 acciones
esperadas comprobadas y 0 fallos** en las 11 familias medidas. Quedan 941
cartas sin acción en el analizador central (búsquedas de biblioteca, X,
habilidades de capa y efectos que el analizador central no se propone resolver).

Correcciones en `index.html` (`applySpell` central):
- quita recordatorios entre paréntesis, texto entre comillas y costes
  adicionales antes de analizar;
- filtra líneas de habilidad activada una a una en vez de cortar todo en el
  primer símbolo de maná;
- contrarresta «counter target … spell» de cualquier tipo (`rules_core.js`
  también);
- destruye por tipo de permanente (incluidos muro, equipo, vehículo, sala,
  batalla y aura), con `X target`, «any number», «those», «that», «any of them»,
  «destroy it», `up to N target` y lados «you control» / «you don't control»;
- ejecuta efectos independientes de una misma carta aunque otro ya haya
  actuado: vida, pérdida de vida, fichas, daño, contadores +1/+1, descarte,
  moler, scry/surveil, reanimar/recuperar del cementerio y rebotar;
- devuelve a la mano con «owner's hand», «owners' hands», «your hand»,
  «return all», «return half», «any number» y desde cementerio o «from among
  them»; también devuelve hechizos objetivo;
- muele media biblioteca, «cards equal to your life total», «that many cards»
  y números en palabras hasta veinte; calcula X por tierras si el texto lo dice;
- el auditor separa modos «Choose one», «Spree» y «Choose up to … worth of
  modes», usa solo la cara Instant/Sorcery en dobles caras, instrumenta
todas las acciones por sus mensajes de registro y añade `--card` y
  `--noaction`.

Pruebas nuevas en `tests/rules.mjs` (10): recordatorio, destruir + vida,
destruir + ficha, contrarrestar tipos, elegir tipo de permanente, no cortar
por `{T}:`, vida + descarte, moler media biblioteca y números en palabras,
devolver criatura propia y destruir X artefactos / «you don't control». Total:
539 en verde. `node tools/forge_gap.mjs` sigue en 185/185 y código 0.
`sw.js` sube a `2026-12-20-004`.

## La capa del tablero ya no deja la pantalla en blanco (13/12/2026)

`css/arena_v17_tablero.css` escondía la cabecera y «Prepara la partida» con solo
`body.playing`. Si alguna salida de la partida dejaba `playing` puesto y ocultaba
la mesa, la pantalla de juego se quedaba vacía (fue lo que pasó con «Volver»).

Ahora esas tres reglas piden que la mesa esté a la vista:
`body.playing:has(#jTable:not([style*="display: none"]))`. Cualquier camino de
salida que oculte `#jTable` devuelve la cabecera y la preparación aunque
`playing` siga pegado.

Comprobado en el navegador con los dos estados: mesa visible + `playing` →
cabecera y preparación ocultas; mesa oculta + `playing` todavía activo →
cabecera `flex` y preparación `block` (pantalla usable).

`sw.js` sube a `2026-12-13-88`.

## Limpieza de las capas nuevas (13/12/2026)

Repaso de lo añadido en estas tandas, sin cambiar lo que ya funcionaba:

- `js/set_ratings.js`: fuera `row()` (nunca se usaba) y fuera las exportaciones
  que nadie llamaba (`data`, `clear`, `stars`, `sets`, `decks`). La consola
  expone solo `run`, `stop`, `status` y `report`. Comentario de cabecera al día
  (ya no son 16 sets).
- `css/arena_v17_tablero.css`: una sola regla para las cuatro zonas de cartas
  (la lista de clases duplicaba lo que ya hacía la regla de `.jzone`) y el
  apagado del degradado de la mano de la IA va en esa misma regla.
- `css/arena_v18_editor.css`: las dos reglas de `#edList` en una.
- Fuera las capturas de trabajo que quedaban en la raíz del proyecto.

Comprobado: `node tests/rules.mjs` → 372, 55 sets con estrellas en la página de
Sets y `__setRatings` con las cuatro funciones. `sw.js` sube a `2026-12-13-89`.

## Compartir un mazo y comprobar una lista (13/12/2026)

Dos funciones nuevas sin servidor, en el editor de colecciones:

- **Enlace para compartir** (`js/herald_share.js`, nuevo): el botón «🔗 Enlace» de la barra copia una URL con el mazo dentro del ancla (`#deck=…`). Los cinco sobres viajan como nombres, comprimidos con deflate y en base64url: una colección de 100 cartas ocupa unos 1.000 caracteres. Al abrir el enlace, el navegador lo descomprime y lo carga en el editor como colección sin guardar (aviso «Guárdalo para conservarlo»). Si el navegador no deja escribir el portapapeles, el enlace sale en un cuadro para copiarlo a mano. El ancla se guarda en el `<head>` y se quita antes de que enrute la página; `go()` ignora los anclas `deck=`.
- **Comprobar una lista** (`js/herald_check.js`, nuevo): panel bajo «Colecciones guardadas». Se pega la lista (una carta por línea, con el color delante o sin él, con cantidad opcional) y se compara con las cartas legales del set: dice las que no están, las que no son monocolor, las que van en otro color, las repetidas y los sobres que no llegan a 20 (las básicas sí se repiten, hasta 8). Si sale bien, «Cargar en el editor» la deja lista para guardar o probar. El set sale de la caché local o de Scryfall, como el resto del editor.
- `js/cap_coll.js`: `loadShared()` (abre una colección de fuera y resuelve las imágenes del pool) y `ready()` (espera a que la lista guardada esté leída, para que el enlace no la pise).
- `js/herald_editor.js`: botón «🔗 Enlace» en la barra. `index.html` y `sw.js` con los dos archivos nuevos.

Comprobado en la página: ida y vuelta del enlace exacta (953 caracteres, 20 por color); abrir un enlace deja «Prueba enlace» con 100 cartas y el aviso; la lista válida sale en verde y la rota enumera los fallos; «Cargar en el editor» deja las 100 cartas; el panel cambia de idioma sin perder el texto. `node tests/rules.mjs` → 417. `sw.js` sube a `2026-12-13-109`.


## v21 · Game Juice cinematográfico
- Invocaciones: vuelo de carta desde la mano/zona de mando al campo, giro 3D, elevación y aterrizaje luminoso.
- Combate: embestida de atacantes, partículas de impacto y retroceso visual.
- Hechizos: ráfaga de energía y destello de mesa con paleta derivada de la identidad de color/maná.
- Los efectos se disparan solo cuando el motor confirma una acción correcta; no alteran reglas ni resultados.
- Respeta `prefers-reduced-motion`.
