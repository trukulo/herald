# Herald · rules audit and action plan

Date: 9 December 2026. Scope: `index.html` (core engine) and the rule layers in `js/`.
Method: read the code and the layer headers. No card was played in a browser, so every "missing" item below comes from the code, not from a game.

## 0. Sagas, ninjutsu y activadas sin `renderBoard` (22/12/2026)

| Mecánica | Qué hace Herald | Límite conocido |
|---|---|---|
| Sagas en banco y simulador | `js/saga_pw.js` expone `window.SAGA_PW`; `js/battle_test.js` llama a `seed()` al empezar el turno y tras lanzar hechizos, y a `tick()` al llegar a la fase principal. La web sigue avanzando desde `renderBoard` (idempotente) | `tick()` se llama al llegar a la fase principal (después del robo), igual que en la web; no hay ventana de destierro/respuesta entre capítulos |
| Ninjutsu de la IA | `NINJUTSU.aiAttack(P, chosen)` cambia el peor atacante (no girado) por el mejor ninja de la mano si su coste se puede pagar y su valor (cmc + fuerza + resistencia) supera al del atacante que vuelve. Se usa en `ai_upgrade.js` y en `simCombat` del arnés | Se hace antes de declarar bloqueadores (como el botón); no se cambia por un ninja igual o peor; como máximo 2 ninjas por combate y un ninja recién entrado no se vuelve a cambiar; el disparo «enters from your hand, if attacking» no se cumple |
| Channel, resurgir y reconfigurar | `aiChannel`, `aiUnearth` y `aiReconfigure` valen para la IA rival y el piloto automático en su turno | Sin piloto automático el asiento humano no recibe acciones de la IA; reconfigurar sigue siendo solo en fase principal |

## 0. Capa de efectos continuos (20/12/2026)

Capa `js/rules_continuous.js` (`rules-continuous 1`). Cierra la segunda mitad de la fase 4 (efectos continuos de tipo y de control). Ocho pruebas nuevas en `tests/rules.mjs`.

| Mecánica | Qué hace Herald | Límite conocido |
|---|---|---|
| Tipos básicos de tierra extra | Urborg/Yavimaya («each land is a Swamp/Forest…»), Dryad of the Ilysian Grove («each land is every basic land type…») y Prismatic Omen («lands you control are every basic land type…») añaden unidades de maná y colores en `manaUnits` y `landMana` | No cambia la condición de «tierra básica» para búsquedas ni efectos que miren el tipo impreso |
| Auras que cambian el tipo | Imprisoned in the Moon (tierra incolora con {C}), Song of the Dryads (tierra básica Forest), One with the Stars (encantamiento), Minimus Containment (artefacto Treasure), Sugar Coat (artefacto Food), subtipo de Frogify/Deep Freeze/Kenrith's Transformation… y Vehicle que pasa a criatura con Aerial/Siege Modification | El tipo se aplica en una copia de la carta y se recalcula al pintar; ahora también cambian los colores (Witness Protection → verde/blanco, Noggle the Mind → incoloro, Frogify → azul, etc.); el nombre impreso no cambia («named …») y si otra capa sustituye la misma carta, gana la última en pintar |
| Auras que cambian el control | «You control enchanted creature/permanent/…» (Confiscate, Control Magic, In Bolas's Clutches, Lay Claim, Enslave, Kitnap, Illusory Gains, Tractor Beam…): el huésped pasa al campo de quien controla el Aura y vuelve al de su dueño si el Aura sale; con dos Auras gana la de id más alto | Al morir, la carta va al cementerio de quien la controla, no al de su dueño; no hay marca de tiempo real, se usa el id del permanente |
| Disparos al morir/irse el Aura | Cuando muere el huésped, las Auras anexadas resuelven sus disparos «enchanted creature dies / leaves the battlefield / put into graveyard» (Angelic Destiny, Demonic Vigor, Minion's Return, Mantle of the Wolf, Ordeal of Nylea, Most Wanted, Sticky Fingers, Bitter Chill, Gift of Wrath) y se mueven al cementerio; cuando muere el Aura resuelve sus disparos «leaves the battlefield / put into graveyard» | Envuelve `diesTrigger` global; solo cubre la muerte (no bounce/destierro/sacrificio de la Aura por otras vías); no probado en partida real, solo `node --check` |

## 0. Lote 2 del resto (20/12/2026): aproximaciones conscientes

Capa `js/rules_rest2.js`. Cierra las 34 mecánicas restantes de `tools/forge_gap.mjs` (185/185, 0 huecos).

| Mecánica | Qué hace Herald | Límite conocido |
|---|---|---|
| Foretell | Paga {2}, exilia boca abajo con marca de turno y lanza después por su coste de foretell | Sin botón propio en la mano; el lanzamiento posterior usa la API/automatización |
| Aftermath | Detecta la cara trasera en `faces` o en texto `//`, la lanza desde el cementerio y exilia la carta | Solo comprueba el texto de la cara trasera; el coste debe estar en la cara/`mana2` |
| Spree / Tiered / Escalate | Leen modos; coste combinado en `costOf`; resuelven solo los modos elegidos; selector web para el humano y elección automática para la IA | Los modos con objetivos complejos usan el resolvedor genérico de texto |
| Backup | Al entrar pone N contadores a otra criatura propia (la de más poder) o a sí misma; añade palabras clave y texto de habilidades hasta fin de turno | No abre selector de objetivo; el texto concedido se restaura al final del turno |
| Craft | Paga, exilia material y la carta, y devuelve la cara trasera (o marca `_crafted` si no hay cara) | La cara trasera debe estar en `faces` o en el nombre `//` |
| Improvise | Descuenta genérico por artefactos girados; en `playFromHand` solo gira si el maná normal no alcanza | No usa artefactos con habilidades de maná propias; el descuento se calcula con `costOf` base |
| Embalm / Eternalize | Exilian del cementerio y crean ficha copia (Zombie blanca / 4/4 negra) sin coste y sin la línea de la palabra clave | El tipo resultante añade «Zombie» al tipo impreso; no reemplaza todas las palabras de tipo |
| Awaken | Contadores + tierra criatura Elemental 0/0 con haste; `awakenCast` paga el coste de awaken | No integrado en `playFromHand`; se usa por API |
| Job select | Crea Hero 1/1 incoloro y equipa la carta a esa ficha | Solo `equipTo`; no aplica otras reglas de equipo |
| Mayhem | Lanza desde el cementerio si se descartó este turno; envuelve `discardOne` | Otros caminos de descarte deben llamar a `noteDiscard` |
| Blitz | Coste alternativo, haste, robo al morir y sacrificio al final del turno | Automático solo para IA/piloto; el humano usa `blitzCast` |
| Surge | Coste alternativo si ya se lanzó otro hechizo este turno | Solo se elige automáticamente si el coste de surge es igual o menor |
| Beam me up / Emerge / Harmonize | Costes alternativos con devolución o sacrificio; Emerge resta el valor de maná, Harmonize el poder | No integrados en `playFromHand` (API directa); no reaplican descuentos generales del motor |
| Web-slinging / Sneak | Web-slinging devuelve criatura girada; Sneak devuelve atacante y entra girada | Sneak no se ofrece durante el paso de bloqueo real; la IA no lo usa sola |
| Companion | Valida condiciones frecuentes del mazo y pone la carta en la mano por {3} | Condiciones no reconocidas devuelven `true`; no hay zona de compañero separada |
| Increment | Contador si el maná gastado supera poder o resistencia | El gasto se aproxima con el valor de maná de la carta lanzada |
| Storied | 3+ artefactos, legendarias o Sagas dan historia duradera; `condOk` | La historia no se recalcula hacia atrás si se pierde el tercer permanente (duradera a propósito) |
| Paradigm | Exilia y registra la carta; `paradigmMainPhase` lanza una copia sin pagar | La copia solo se lanza cuando la capa recibe esa llamada |
| Devour | «Devour [tipo] N»: candidatos y contadores × sacrificadas | Solo aplica por API/entrada, no pregunta al humano cuántas sacrificar |
| Echo / Fading | Echo paga o sacrifica; Fading entra con contadores y baja en mantenimiento | Echo no tiene disparo automático de mantenimiento; Fading sí se envuelve |
| Extort | Paga {W/B} y drena 1 al lanzar | Paga siempre que se puede, sin preguntar |
| Miracle | Solo como primera carta robada del turno; `noteFirstDraw` marca el robo | No se detecta automáticamente el primer robo del motor |
| Split second | `hasSplitSecond`, `splitSecondActive`, `canRespond` bloquean respuestas | El motor no tiene pila de respuestas síncrona que envolver aquí |
| Sunburst / Undaunted | Contadores de carga por colores distintos; descuento por oponente | Sunburst se aplica por API o con `G._rest2SunburstMana`; Undaunted no se conecta a `costOf` |
| Warp | Lanza por warp, exilia al final del turno siguiente y permite lanzar desde el destierro | El destierro ocurre al empezar el turno siguiente por el puente `END_TURN_HOOKS` |
| Firebending | Al atacar añade N maná rojo hasta el final del combate | El maná se guarda en `_rest2FireMana`; el motor base no lo consume todavía |

## 0. Lote 3 (applySpell, 20/12/2026): aproximaciones conscientes

Ramas nuevas en `applySpell` (index.html) para cartas complejas sin acción central. La mayoría son **stubs honestos** (solo `did=true` + `logLine`): no resuelven el hechizo completo, pero evitan que la carta haga silencio. Las que tienen efecto real se marcan.

| Carta | Efecto real | Límite conocido |
|---|---|---|
| Exsanguinate | Drena X por oponente | X se lee del texto; sin pila |
| Mulch | Revela 4, pone tierras en mano, resto al cementerio | Aproximación de selección |
| Fling | Sacrifica criatura, daño igual a su fuerza | Solo al jugador |
| Rise of the Dark Realms | Todas las criaturas del cementerio al campo | Sin disparos de entrada |
| Engulf the Shore | Devuelve criaturas con CMC ≤ tierras a la mano | Solo la mesa del lanzador |
| Crackle with Power | Daño 5× a X objetivos | Sin elección de objetivos real |
| Genesis Wave | Revela X, pone permanentes en el campo | Sin selección de objetivo |
| Time Stop | Termina el turno | Aproximado |
| Displacement Wave | Devuelve permanentes con CMC ≤ X a la mano | Sin selección |
| Madcap Experiment | Revela hasta artefacto, lo pone en el campo | Sin daño real al jugador |
| Tasha's Hideous Laughter | Exilia hasta mv 20 de cada rival | Exilia todo el cementerio si no llega a 20 |
| Branching Timeline | Revela X, pone permanentes en el campo | Sin selección |
| Deep Space Scan | Roba X, sin máximo de mano | X fijo |
| Stargaze | Mira 2X, roba X, pierde X vidas | Aproximado |
| Extract a Confession | Cada rival sacrifica o pierde 3 vidas | Sin elección real |
| Slaughter the Strong | Destruye criaturas con fuerza ≥ 4 | Sin selección |
| Solar Blaze | Cada criatura se daña a sí misma igual a su fuerza | Destruye si daño ≥ resistencia |
| Extinction Event | Exilia criaturas con CMC par o impar | Sin elección de paridad |
| Mnemonic Betrayal | Exilia cementerios rivales | No permite lanzar desde ellos |
| Gather the Pack | Revela 5, pone criatura en mano | Aproximado |
| Pieces of the Puzzle | Revela 5, pone instantáneos/conjuros en mano | Aproximado |
| Animist's Awakening | Revela X, pone tierras en el campo | Aproximado |
| Epiphany at the Drownyard | Revela X, rival separa en dos montones | Aproximado |
| Glorious End | Termina el turno, pierdes al final del siguiente | Aproximado |
| Portent of Calamity | Revela X, exilia por tipo, lanza uno | Aproximado |
| Corpse Explosion | Destruye criatura, daño igual a su fuerza a todos | Aproximado |
| Relentless Pursuit | Revela 4, pone criatura y/o tierra en mano | Aproximado |
| Ravnica at War | Exilia permanentes multicolores | Aproximado |
| Sanguine Sacrament | Ganas 2X vidas, va al fondo de la biblioteca | Aproximado |
| Perilous Predicament | Cada rival sacrifica criatura artefacto y no artefacto | Aproximado |
| Providence | Vida a 26 | Aproximado |
| Summary Dismissal | Exilia hechizos y contrarresta habilidades | Stub (sin pila real) |
| Coax from the Blind Eternities | Busca Eldrazi fuera del juego | Stub |
| Allure of the Unknown | Revela 6, rival exilia una, resto a la mano | Aproximado |
| Whirlwind Denial | Contrarresta a menos que paguen 4 | Stub (sin pila real) |
| Fae of Wishes | Busca fuera del juego | Stub |
| Invoke Calamity | Lanza hasta dos hechizos del cementerio/mano | Stub (sin pila real) |
| Alchemist's Gambit | Turno extra | Stub (sin turno extra real) |
| By Invitation Only | Cada jugador sacrifica N criaturas | Aproximado (1 cada uno) |
| Harness Infinity | Intercambia mano y cementerio | Aproximado |
| Kazuul's Fury | Sacrifica criatura, daño igual a su fuerza | Aproximado |
| Benefaction of Rhonas | Revela 5, pone criatura/encantamiento en mano | Aproximado |
| Oketra's Last Mercy | Vida a 20 | Aproximado |
| Sword-Point Diplomacy | Revela 3, roba salvo que paguen 3 vidas | Aproximado |
| Sphinx's Decree | Cada rival no roba | Stub |
| Common Goal | Criaturas propias hacen daño igual a su fuerza | Aproximado |
| Final Frontier | Busca tierra básica o Planeta, entra girada | Aproximado |
| Guidance Failure | Pone objetivo en cima o fondo de la biblioteca | Aproximado |
| Khaaaaaaaaaaaannn! | Daño doble de X a criatura | Aproximado |
| Live Long and Prosper | Dobra vida, roba mano | Aproximado |
| Federation Resupply | Busca Aura/Equipo/Spacecraft, roba | Aproximado |
| Pattern Buffer Preservation | Roba 1, muele 1 | Aproximado |
| Pure Energy | Distribuye 2 contadores | Aproximado |
| Reckless Impulse | Exilia 2, jugables hasta fin de turno | Aproximado |
| Red Alert! | Criaturas +2/+0 | Aproximado |
| The Needs of the Many | Hexproof e indestructible | Stub (sin duración real) |
| There's Coffee in that Nebula | Revela 5, roba permanente mv ≤ 3 | Aproximado |
| Vulcan Mind-Meld | Exilia cartas boca abajo | Stub |
| Compel Brutality | Modal (daño o planeswalker) | Stub |
| Cruel Calculations | Roba X = cartas molidas | Aproximado |
| Entrust the Spark | Sacrifica planeswalker, busca planeswalker | Stub |
| Extrapolate the Impossible | Revela dos de fuera, rival elige uno | Stub |
| Face Yourself | Copia criaturas con prisa | Stub |
| Multiply by Zero | P/T base 0/0 | Aproximado |
| Perfected Theory | P/T base 1/1 o 4/5 | Aproximado |
| Jace's Machinations | Empodera Jace | Stub |
| Overwrite the Multiverse | Exilia criaturas, empodera Jace | Stub |

Ramas stub restantes (sin efecto real, solo `did=true`): Brazen Bluff, Dominion Infiltration, Infinite Diversity, Mirror Universe Intrusion, Choreographed Sparks, End of the Hunt, Flashback, Improvisation Capstone, Pigment Wrangler, Mirrorform, Morningtide's Light, Winnowing, Avatar's Wrath, Crashing Wave, Destined Confrontation, Earthbending Lesson, Fatal Fissure, Foggy Swamp Visions, Redirect Lightning, Rockalanche, Secret of Bloodbending, Solstice Revelations, Sozin's Comet, Hide on the Ceiling, Terminal Velocity, Memories Returning, Stolen Uniform, Vincent's Limit Break, New Way Forward, United Battlefront, Ancient Vendetta, Full Throttle, Blasphemous Edict, Undying Malice, Break Down the Door (siguen pendientes). También quedan fuera: contadores con X, Syncopate con X real, copias que eligen otro objetivo, habilidades activadas caso por caso.

Añadidas en este lote: Mystical Teachings (busca instantáneo/flash), Offer Immortality (toque mortal + indestructible), Overrun (+3/+3 y arrollar), Preposterous Proportions (+10/+10 y vigilancia), Self-Reflection (copia), Time Stop (ya estaba), Tribute to Hunger (sacrifica criatura, gana vida), Undying Malice (stub), Break Down the Door (stub), Cathartic Parting (baraja 4 del cementerio), Electroduplicate (ya estaba), Exsanguinate (ya estaba), Genesis Wave (ya estaba), Kindle the Inner Flame (ya estaba), Soul Immolation (ya estaba), Pain 101 (ya estaba), Call Damage Control (ya estaba), Choreographed Sparks (ya estaba), Strength of Will (ya estaba).

Añadidas en este lote: Biogenic Upgrade (+3 contadores), Blasphemous Edict (stub), Bulk Up (dobra poder), Circuitous Route (busca 2 tierras), Claws Out (+2/+2 a todos), Divine Resilience (indestructible), Electroduplicate (copia con prisa), Exsanguinate (ya estaba), Finale of Revelation (roba X), Genesis Wave (ya estaba), Grow from the Ashes (busca tierra), Harmless Offering (cede control), Make a Stand (+1/+0 e indestructible), Exsanguinate (ya estaba), Kindle the Inner Flame (ya estaba), Soul Immolation (ya estaba), Pain 101 (ya estaba), Call Damage Control (ya estaba), Choreographed Sparks (ya estaba).

Añadidas en este lote: New Way Forward (stub), Rakshasa's Bargain (roba 2), Sagu Wildling (busca tierra básica), Scavenger Regent (-2/-2 a no dragones), Strategic Betrayal (exilia criatura + cementerio), United Battlefront (stub), Ancient Vendetta (stub), Full Throttle (stub), Intimidation Tactics (exilia carta de la mano), Pedal to the Metal (+X/+0 y toque mortal), Road Rage (daño X), Stock Up (roba 2), Trade the Helm (intercambia control), Strength of Will (ya estaba), Kindle the Inner Flame (ya estaba), Soul Immolation (ya estaba), Pain 101 (ya estaba), Call Damage Control (ya estaba), Choreographed Sparks (ya estaba).

Añadidas en este lote: Auron's Inspiration (pump +2/+0), Commune with Beavers (roba 1), From Father to Son (busca Vehicle), Memories Returning (stub), Opera Love Song (pump), Overkill (-0/-9999), Reach the Horizon (busca 2 tierras), Relm's Sketching (copia), Self-Destruct (auto-daño), Slash of Light (daño), Stolen Uniform (stub), Vincent's Limit Break (stub), Alesha's Legacy (toque mortal + indestructible), Bloomvine Regent (busca Forest), Strength of Will (ya estaba), Kindle the Inner Flame (ya estaba), Soul Immolation (ya estaba), Pain 101 (ya estaba), Call Damage Control (ya estaba).

Añadidas en este lote: Solstice Revelations (stub), Sozin's Comet (stub), Heroes' Hangout (pump + toque mortal), Hide on the Ceiling (stub), Sandman's Quicksand (-2/-2 a todos), Secret Identity (3/4 héroe con vuela y vigilancia), Strength of Will (indestructible), The Spot's Portal (a biblioteca), Beyond the Quiet (exilia criaturas), Close Encounter (daño), Cut Propulsion (auto-daño doble si vuela), Devastating Onslaught (copia X tokens), Focus Fire (daño X), Systems Override (gana control), Terminal Velocity (stub), Kindle the Inner Flame (ya estaba), Soul Immolation (ya estaba), Pain 101 (ya estaba), Call Damage Control (ya estaba).

Añadidas en este lote: Combustion Technique (daño 2+lecciones), Crashing Wave (stub), Destined Confrontation (stub), Earthbending Lesson (stub), Elemental Teachings (busca 2 tierras), Ember Island Production (copia 4/4 o 2/2), Enter the Avatar State (vuela, toque mortal, vínculo vital, antimaleficio), Fatal Fissure (stub), Foggy Swamp Visions (stub), How to Start a Riot (menaza + pump), Redirect Lightning (stub), Rockalanche (stub), Secret of Bloodbending (stub), Seismic Sense (roba 1), Shared Roots (busca tierra básica), Kindle the Inner Flame (ya estaba), Soul Immolation (ya estaba), Pain 101 (ya estaba), Call Damage Control (ya estaba).

Añadidas en este lote: Burning Curiosity (exilia 2-3, jugables), Celestial Reunion (busca criatura mv X), Darkness Descends (-1/-1 a todos), Dream Harvest (exilia hasta mv 5), End-Blaze Epiphany (daño X), Kindle the Inner Flame (copia con prisa), Mirrorform (stub), Morningtide's Light (stub), Nameless Inversion (+3/-3, pierde tipos), Perfect Intimidation (exilia 2 de la mano), Run Away Together (rebota 2), Soul Immolation (daño X), Spry and Mighty (roba + pump), Temporal Cleansing (a biblioteca), Winnowing (stub), Accumulate Wisdom (roba 1), Avatar's Wrath (stub), Pain 101 (ya estaba), Call Damage Control (ya estaba).

Añadidas en este lote: Planar Engineering (sacrifica 2 tierras, busca 4 básicas), Rabid Attack (+1/+0 y roba al morir), Root Manipulation (+2/+2, menace, gana vida al atacar), Sanar (busca instantáneo/conjuro), Skycoach Conductor (stub), Spiritcall Enthusiast (+2/+2 a 1-2), Studious First-Year (busca tierra básica), Suspend Aggression (exilia permanente + carta superior), Together as One (roba X, daña X, gana X vidas), Zimone's Experiment (revela 5, roba criaturas, tierras al campo), Broadcast Takeover (gana control de artefactos), Cowabunga! (roba 1), Michelangelo's Technique (roba 2 criaturas), New Generation's Technique (busca 2 tierras básicas), Pain 101 (toque mortal + regresa al morir), Turtles Forever (roba 2), Appeal to Eirdu (+2/+1 a 1-2), Blight Rot (4 contadores -1/-1).

Añadidas en este lote: Blazing Firesinger (stub), Choreographed Sparks (stub), Dina's Guidance (busca criatura), Echocasting Symposium (copia de criatura), Emeritus of Woe (busca carta), Encouraging Aviator (da volar), End of the Hunt (stub), Flashback (stub), Flow State (roba 1-2), Follow the Lumarets (roba 1), Fractalize (P/T = X+1), Grave Researcher (reanima), Improvisation Capstone (stub), Infirmary Healer (gana vida), Mathemagics (roba 1), Mind into Matter (roba X), Molten Note (daño + desgirar), Pigment Wrangler (stub), Team Tactics (doble impacto + arrollar con teamwork), Call Damage Control (regex, modal).

Añadidas en este lote: Brazen Bluff (stub), Dominion Infiltration (stub), Mirror Universe Intrusion (copia con menace), Settle the Wreckage (exilia atacantes, roba tierras), Supper for Spiders (stub), The Arkenstone (busca criatura legendaria), Velvetwing Butterflies (gira 1-2), Call Damage Control (devuelve 2 del cementerio), Earth's Mightiest Heroes (revela 8, roba criaturas), Evil's Thrall (gana control), Hex Magic (exilia mano, roba igual), Multiversal Incursion (copia criaturas no ficha), Punishing Punch (daño doble de fuerza), Team Tactics (stub), Trickster's Stratagem (a segunda de la biblioteca), Vision Quest (roba 1), Worlds Within Worlds (stub), Archaic's Agony (daño X), Branching Timeline (regex ajustado), Deep Space Scan (regex ajustado).

Añadidas en este lote: Flourishing Grapple (daño + quita habilidades), Pyre Rhymer (stub), Rise of the Deathbringer (roba N = mayor fuerza, pierde N vidas, o -3/-3 a todos), Beorn (roba 1), Bilbo (stub), Bofur (hexproof + indestructible), Gandalf (exilia 2 boca abajo), Great Ugly-Looking Goblin (amass Goblins 2), Inside Information (exilia X del rival, jugables), Carnivorous Cultivator (tierra a cementerio), Loyal Tutor (planeswalker a cima), Lake-town Mariners (stub), Quarrel (daño = fuerza), Riddles in the Dark (roba 4).

## 0. Lote 1 del resto (20/12/2026): aproximaciones conscientes

Capa `js/rules_rest1.js` y selector `js/rules_select.js`. Mecánicas cerradas en `tools/forge_gap.mjs`: Devoid, Skulk, Decayed, Celebration, Ascend, Enrage, Mobilize, Start your engines/max speed, Saddle, Teamwork, Delve y Station (34 huecos y 427 cartas restantes; War of the Worlds sigue en 0).

| Mecánica | Qué hace Herald | Límite conocido |
|---|---|---|
| Devoid | Fuerza `colors = []` y conserva `ci` (identidad de color) | Depende de que los efectos de color lean `colors`; los textos de cartas son de Scryfall |
| Skulk | `canItBlock`, `aiBlocks` y `resolveCombat` rechazan bloqueadores de mayor poder | Poder calculado con `pwOf` (incluye bonus y contadores) |
| Decayed | No puede bloquear; se sacrifica al terminar el combate si atacó | El sacrificio no dispara «whenever a creature dies» por sí solo |
| Celebration | Cuenta no tierras que entraron este turno; `condOk`; bonus estático y disparos sencillos de ataque/entrada/fin de paso | Disparos complejos o de reemplazo se resuelven con el texto genérico de la capa |
| Ascend | Bendición con 10+ permanentes al resolver; persiste; `condOk` y bloqueo de habilidades condicionadas | No comprueba la bendición en cada evento fuera de Ascend |
| Enrage | Daño por diferencia de `dmg` en hechizos/combate y gancho en `RULES.dealDamage`; efectos frecuentes (contadores, daño, tokens, copia, exiliar hasta salir, buscar básica…) | Exige que la criatura siga viva tras el daño; objetivos y «additional combat phase» (Hulk) son heurísticos/parciales; el destierro temporal vuelve solo si la capa lo repinta |
| Mobilize | Crea N fichas 1/1 rojas Warrior giradas y atacando; `Mobilize X` cuenta criaturas en el cementerio; entran en el combate y se sacrifican vía `END_TURN_HOOKS` | El sacrificio ocurre al empezar el turno siguiente (no hay paso final exacto en el puente); Zurgo protection se reconoce por texto |
| Start your engines / max speed | Velocidad 0→4; empieza en 1; sube una vez por turno propio si el rival pierde vida; insignia en la cabecera; estáticos, disparos y habilidades «Max speed» solo a 4 | La IA no muestra la insignia si no se repinta; habilidades de maná de Max speed se resuelven por el motor base |
| Saddle | Botón y selector multiselección con poder total ≥ N; ensillado hasta fin de turno; disparos «attacks while saddled» | La IA no activa Saddle por sí sola; el botón solo aparece en el campo humano |
| Teamwork | Selector opcional con poder total ≥ N; gira criaturas; dispara «becomes tapped to pay a teamwork cost»; reescribe choose one/both e «instead» | Frases «instead» irregulares (contrahechizo condicional, daño «instead») pueden quedar como aproximación textual |
| Delve | Selector de cementerio o elección automática de la IA; descuenta {1} por carta con `costOf`; Teval concede delve a hechizos propios | Soulflayer copia palabras clave solo por texto; lanzar desde otros sitios que no sean `playFromHand` no pregunta |
| Station | Botón y selector de otra criatura para girar; contadores de carga = poder; umbrales N+ activan texto/palabras clave y convierten en criatura artefacto; bloqueo de habilidades inactivas | La IA no activa Station por sí sola; disparos de umbral se apoyan en el texto activo del motor; no baja contadores (nunca se quitan) |
| Selector web | `window.SELECT.open` con búsqueda, chips de tipo/lado, filtros propios, multiselección, totales, validación y botón de elección automática | Solo se abre para el jugador humano; con piloto automático o IA se elige sin ventana |

## 1. What the engine has today

Load order: core `<script>` blocks in `index.html`, then `js/rules_more.js`, `js/saga_pw.js`, `js/forge_compat.js`, the inline `stack-layer` (30131), inline `aura-rules` (31591), `js/rules_core.js`, and last `js/herald_rules_fix.js`.

| Area | State | Where |
|---|---|---|
| Turn, land drop, draw, mulligan, 2 command lands | Works | `index.html` 12803, 13949, 14541, 15005 |
| Herald: command zone, tax of {2} per cast, return to command zone | Works | `index.html` 13861, 13709; `js/herald_rules_fix.js` |
| Stack (LIFO) and counterspells with priority | Partial: counters only | `index.html` 30131 |
| Combat: two damage steps, first/double strike, deathtouch, trample, lifelink, menace, vigilance, protection | Works | `index.html` 14140, 21430 |
| State-based actions: 0 toughness, lethal damage, planeswalker at 0, legend rule | Works | `index.html` 13733; `js/herald_rules_fix.js` |
| Triggered abilities | Partial: ETB, attack, dies, upkeep, end step only | `index.html` 13337, 25832 |
| Base card effects: damage, destroy, draw, discard, life, pump, counters, tap, exile, mill, scry, surveil, fight, return | Partial | `index.html` 13395 |
| Extras: sacrifice, protection DEBT, damage prevention, modes, copies, ward, "can't cast" restrictions | Works | `js/rules_core.js` header |
| Set mechanics: amass, proliferate, adapt, mentor, afterlife, spectacle, affinity, kicker, convoke, cycling, undergrowth | Works | `js/rules_more.js` header |
| Sagas and planeswalkers | Works | `js/saga_pw.js` |

## 2. Missing rules, by priority

Priority 1 = a normal game hits it. Priority 2 = a legal card does nothing. Priority 3 = polish.

| # | Missing rule | Evidence | P |
|---|---|---|---|
| 1 | Instant timing for the player: response bar on the stack, instant in combat, flash at the end of the AI turn — **hecho**. La IA también lanza instantáneos en tu turno (`js/rules_ai_instant.js`): responde a tu hechizo en la pila y lanza uno al cerrar tu turno. Aproximaciones: como mucho 2 respuestas por turno tuyo, no gasta bonos pequeños ni `{X}` ni modos, y en tu paso final no lanza si tú podrías responder. | `index.html` `handOk`, `flashOffers`, `flashWindow`; `tests/rules.mjs` | 1 |
| 2 | Casting from the graveyard: flashback, jump-start, escape and disturb work (badge in the graveyard view). A disturbed card enters transformed. | `js/rules_more.js` `castFromGrave` | 1 |
| 3 | X costs work: the player picks X in the cast picker and the AI pays the maximum. | `adv-rules-2` layer, `openX`/`maxX` | 1 |
| 4 | +1/+1 counters and temporary pumps shared `a`/`b`. Fixed: counters live in `ctr`/`mctr` (`addCtr`), so proliferate and adapt ignore a pump, and a counter survives the end-of-turn cleanup. | `index.html` `addCtr`, `pwOf` | 1 |
| 5 | Several attackers split damage between different planeswalkers: each attacker keeps its own `_atkPw` target and `resolveCombat` groups the attack by target. | `adv-rules-2` layer | 1 |
| 6 | Replacement effects: **hecho** en `js/rules_replace.js` (prevención estática, daño doble, vida doble, robo doble); las prevenciones de la carta que se resuelve ya estaban en `js/rules_core.js`. Still missing: continuous-effect layers (type change, control change). `gain control` has 3 references. | `tests/rules.mjs` | 1 |
| 7 | Energy `{E}` — **hecho** en `js/rules_sets.js` y `js/rules_core.js`: «you get {E}» suma contadores y una habilidad con coste `{E}` se ofrece y se cobra. Hecho: el total de energía sale junto al maná del panel (`manaSummary`). | prueba en `tests/rules.mjs` | 2 |
| 8 | Dungeons, venture and initiative (AFR) | 0 references | 2 |
| 9 | Mutate (IKO) — **hecho** en `js/rules_sets3.js`: coste de mutar, fusión de las dos cartas y «whenever this creature mutates» con X. Aproximación: la carta de mutar va siempre encima y la elección es automática. | `tests/rules.mjs` | 2 |
| 10 | Daybound / nightbound (MID, VOW) — **hecho** en `js/rules_more.js`: el turno sin hechizos pasa a día y con dos o más a noche, y cada permanente con daybound o nightbound gira a su cara. Aproximación: el recuento de hechizos se reinicia al empezar el turno, no al final. | `isDayNight`, `applyNightState`, `G._spellCount` | 2 |
| 11 | Shield counters (SNC) — **hecho**: entran con el contador y el siguiente daño letal o la siguiente destrucción lo gastan (`killPermanent`). Aproximación: el daño no letal no se anula al recibirlo. | `js/rules_sets.js` | 2 |
| 12 | Role tokens (WOE) — **hecho** en `js/rules_sets2.js`: el Rol se crea anexado, da su bono y su palabra clave, sustituye al anterior y se va con la criatura. Aproximación: el Rol Maldito solo baja a 1/1 a una criatura mayor. | prueba en `tests/rules.mjs` | 2 |
| 13 | Case files (MKM) — **hecho** en `js/rules_sets3.js`: el caso entra sin la parte «Solved» y la condición se revisa al empezar el turno del dueño. Aproximación: se revisa al empezar el turno, no al final; una condición desconocida deja el caso sin resolver. | `tests/rules.mjs` | 2 |
| 14 | Disguise and cloak (MKM) | 0 references | 2 |
| 15 | Plot (OTJ) — **hecho** en `js/rules_sets4.js`: botón «Tramar» en la mano (paga el coste y exilia la carta) y botón «Lanzar gratis» en el exilio en un turno posterior. Aproximación: la IA no trama. | `tests/rules.mjs` | 2 |
| 16 | Rooms (DSK) — **hecho**: la puerta delantera se resuelve al lanzar y la trasera queda como habilidad activada; al abrirla se dispara «fully unlock a Room». Aproximación: al lanzar se elige siempre la puerta delantera. | `js/rules_sets2.js` | 2 |
| 33 | Morph, megamorph, disguise and cloak — **hecho** en `js/rules_sets6.js`: la carta se lanza boca abajo por `{3}` (criatura 2/2 sin nombre ni habilidades) y se gira pagando su coste; megamorph pone un contador +1/+1; «cloak/manifest the top card» pone la de arriba boca abajo; al morir, el cementerio recupera el nombre real. Aproximaciones: sin disparos de «turned face up», el disfraz no da ward {2} y la IA no lanza boca abajo. | `tests/rules.mjs` | 2 |
| 34 | Venture and initiative (AFR) — **hecho** en `js/rules_sets7.js`: tres mazmorras con sus salas y efectos, venture desde el texto de la carta, iniciativa y ventura al empezar el turno, indicador en la mesa. Aproximaciones: elecciones automáticas en Tomb of Annihilation, la iniciativa no cambia con el daño y la IA elige Lost Mine of Phandelver. «Play them» ya usa el destierro de verdad (capa 9). | `tests/rules.mjs` | 2 |
| 36 | «Exile the top N cards, you may play them» (impulse: Light Up the Stage, Reckless Impulse, Act on Impulse…) — **hecho** en `js/rules_sets9.js`: las cartas van al destierro marcadas hasta el final del turno o del turno siguiente, el botón «▶» de la pila del destierro las juega pagando su coste normal (también tierras) y al cerrar el turno la marca caduca. Aproximaciones: solo en tu turno, las que no son instantáneas solo en la fase principal, «your next turn» son dos turnos más y la IA juega la más barata. | `tests/rules.mjs` | 1 |
| 38 | Bonos a otros: el antema de fichas («Creature tokens you control get +1/+1») no se aplicaba, porque el regex solo aceptaba «creatures you control»; y las estáticas que regalan palabras clave («Other creatures you control have flying», «… and have trample») no daban nada, porque solo el equipo tenía `grantedKw`. **Hecho**: el filtro de palabras entre «creatures» y «you control» entra en `bonusOf` y en `teamPump`, y `staticKw` lee las estáticas de mesa para `hasKw`. Aproximación: un filtro condicional («As long as you control a Wizard, …, have flying») no regala la palabra clave; se prefiere no dar nada a dar de más. | `tests/rules.mjs` | 1 |
| 42 | Rebote («return target … to its owner's hand»): la rama de `applySpell` solo aceptaba `creature|permanent|artifact|enchantment`, así que **«return target nonland permanent» no hacía nada** (Blink of an Eye, Callous Dismissal y 88 cartas más de la caché). **Hecho**: ahora acepta «nonland permanent», «artifact or creature», «creature or planeswalker», «up to N target» y devuelve la carta a la mano de su dueño, también cuando el texto dice «you control» (antes iba siempre al rival). 4 pruebas en `tests/rules.mjs`. | `index.html` `applySpell`, `tests/rules.mjs` | 1 |
| 44 | Dropkick Bomber (FDN): el antema de subtipo «Other Goblins you control get +1/+1» no daba el bono (el motor solo lee antemas con «creatures») y la habilidad «{R}: Until end of turn, another target Goblin you control gains flying and "When this creature deals combat damage, sacrifice it"» no hacía nada. **Hecho** en `js/rules_dropkick.js` (versión `rules-dropkick 2`, capa simplificada): se leen los antemas de subtipo y la habilidad abre el selector del motor con tus otros Trasgos, da volar al elegido hasta el final del turno (`tempKw`) y lo marca; al hacer daño de combate al jugador se sacrifica. Aproximación: solo cuenta el daño al jugador. | `tests/rules.mjs` | 1 |
| 47 | «This spell costs {N} less to cast» (123 cartas): el motor cobraba siempre el coste completo. **Hecho** en `js/rules_cost.js`: envuelve `costOf` y resta maná genérico por rebaja fija, «for each <tipo o subtipo> you control» (artefactos, encantamientos, Equipment, Gate, Trasgos…, tipos de tierra básica y colores distintos) e «if you control a/an <tipo o subtipo>» (también «a creature with power N or greater» y «a creature with <palabra clave>»). Aproximaciones: solo se quita genérico, no se leen «if it targets …», ni «where X is …» (devoción, mayor poder), ni «for each card in your graveyard» o «… this way», y «for each other creature» cuenta también la propia carta. | `tests/rules.mjs` | 1 |
| 48 | Channel (NEO, 23 cartas) y Unearth (BRO, 20): las dos palabras solo aparecían en la lista de costes que `rules_core.js` ignora. **Hecho** en `js/rules_activate.js`: botón «⇢» en la mano para Channel (paga, descarta y resuelve el efecto con `applySpell`; resta genérico por criatura legendaria si el texto lo pide) y botón «⚰» en el cementerio para Unearth (paga, entra con prisa y se exilia al empezar el turno siguiente con `END_TURN_HOOKS`). Lee las 23 de Channel (también Roaring Earth y Shigeki, con {X}) y las 20 de Unearth. La IA desentierra su mejor carta y canaliza lo que no puede lanzar. Aproximaciones: Channel se ofrece en cualquier momento y su efecto va tal cual al motor; un permanente desenterrado que sale del campo se exilia igual. | `tests/rules.mjs` | 1 |
| 49 | Prototype (BRO, 18 cartas) y Reconfigure (NEO, 14): las dos palabras solo aparecían en la lista de costes que `rules_core.js` ignora. **Hecho** en `js/rules_proto.js`: botón «⧉» en la mano para lanzar por el coste de prototipo (el permanente entra con la fuerza y la resistencia de prototipo y conserva tipos y habilidades) y botón «⚙» en tu artefacto criatura para anexarlo a una criatura tuya o soltarlo (mientras está anexado su carta pasa a no criatura y con la palabra equipo, así que el motor le da el bono y las palabras clave). El permanente con prototipo toma el coste, el valor de maná y los colores del coste de prototipo (CR 718.4). Aproximaciones: Reconfigure solo a velocidad de conjuro para el jugador; al morir la criatura anexada el artefacto vuelve a ser criatura en el siguiente repintado. | `tests/rules.mjs` | 1 |
| 45 | Haphazard Bombardment (DOM) y Blast Zone (WAR/BRO): los contadores de mira y de carga no existían, el final de turno de la primera no destruía nada y las dos habilidades de la segunda no hacían nada (el motor no cobra {X}). **Hecho** en `js/rules_bombardment.js`: la mira marca cuatro permanentes no encantamiento del rival y destruye uno al azar al final del turno con `END_TURN_HOOKS`; Blast Zone entra con un contador de carga, tiene un botón «＋X» que paga `{X}{X}` y pone X contadores, y destruye los permanentes no tierra del valor de maná igual a sus contadores. Aproximaciones: los cuatro de la mira se eligen solos, el final de turno corre al empezar el turno siguiente y X va de 1 a 4. | `tests/rules.mjs` | 1 |
| 46 | Ninjutsu (NEO, 18 cartas): la palabra clave no hacía nada; la carta en la mano solo se podía lanzar por su coste normal. **Hecho** en `js/rules_ninjutsu.js`: en tu fase de combate la carta de la mano lleva un botón «忍»; paga el coste de ninjutsu, devuelve un atacante tuyo a la mano y la carta entra girada y atacando (se suma a los atacantes). Aproximaciones: el motor resuelve el combate de una vez, así que no hay ventana tras los bloqueadores y se usa antes de atacar con los atacantes ya marcados (si no hay, con cualquiera que pueda atacar); la IA no lo usa; la criatura dispara sus «entra al campo» y no los «enters from your hand». | `tests/rules.mjs` | 1 |
| 43 | Blight (ECL, 24 cartas): «blight N» pone N contadores -1/-1 en una criatura tuya, como coste adicional o como efecto, y no hacía nada porque el motor no conocía la palabra. **Hecho** en `js/rules_blight.js`: lee el número (también «blights N» del rival), elige la criatura que sobrevive (y entre esas la de menos valor; si ninguna, la de más resistencia), pone los contadores con `addCtr` y reescribe la recompensa para que el motor la resuelva («If you do, X» → «X», «If you don't, X» desaparece si se pagó, «If this spell's additional cost was paid» → su efecto, con el «instead» de Burning Curiosity y Cinder Strike y el «choose two» de Pyrrhic Strike). Aproximaciones: «you may blight N» se acepta solo si hay una criatura que sobreviva y no se pregunta; la alternativa de maná del coste no se cobra; «blight X» se juega como blight 1; «then if it isn't your main phase» se aplica siempre; el coste de las habilidades activadas no se cobra. | `tests/rules.mjs` | 1 |
| 41 | Destierro temporal («exile … until this … leaves the battlefield»): la Plegaria vinculante entraba y no desterraba nada, porque `handleExile` no reconoce «exile up to one target nonland permanent» y el disparo de entrada corre sin selector. **Hecho** en `js/rules_banish.js`: lee la frase, pregunta el objetivo con el selector, aparta la carta y la devuelve cuando la fuente sale; vale también para Oblivion Ring, Banishing Light, Journey to Nowhere, Cast Out y Portable Hole. Aproximaciones: «up to one» no ofrece no elegir, la vuelta se comprueba al repintar o al destruir, y la carta conserva contadores pero pierde el daño. | `tests/rules.mjs` | 1 |
| 40 | Efectos de reemplazo de mesa (CR 614) — **hecho** en `js/rules_replace.js`: «prevent 1/all of that damage» para ti o para tus criaturas, «it deals double that damage instead» (solo su controlador o global) y los doblados de vida y de robo. Ganchos en `dealDamage`, `gainLife`/`settleGain`, `draw` y el daño de combate (puente `combatReplacement` en `index.html`: jugador, bloqueadores y arrollar). Si la capa falla, el daño y la vida no cambian. Aproximaciones: prevención antes que duplicación, «a creature you control» se mira por quien reparte el daño y la exclusión de Alhammarret's Archive no se mira. | `tests/rules.mjs` | 1 |
| 39 | Selección de objetivos: el selector de un solo objetivo corría después de los manejadores de daño y de «unless», así que no llegaba a preguntar; «target creature card in your graveyard» pedía una criatura del campo. **Hecho**: `askTargetNow` pregunta al lanzar (CR 601.2c) y `targetSpecOf` ignora las cartas que están en el cementerio. Aproximación: el daño de un hechizo con dos objetivos de jugador sigue su propia vía. | `tests/rules.mjs` | 1 |
| 35 | Los disparos de mantenimiento de las capas nunca corrían (`upkeepTriggers` no es global) — **arreglado** con `js/rules_turnhook.js`, que crea el global y ejecuta la cadena al empezar el turno. | `tests/rules.mjs` | 1 |
| 17 | Battles and sieges (MOM) — **hecho** en `js/rules_sets5.js`: entran con contadores de defensa (`defense` ya se guarda en `normCard`), el jugador elige atacantes para la batalla y el daño quita contadores; al caer la última, la cara trasera entra en el campo del controlador. Aproximaciones: el protector es el rival, no hay bloqueadores en ese ataque y la IA no ataca batallas. | `tests/rules.mjs` | 2 |
| 29 | Impending (DSK) — **hecho** en `js/rules_sets4.js`: coste alternativo, contadores de tiempo, no es criatura hasta el último y se quita uno al empezar tu paso final. Aproximación: solo se usa si el coste normal no se puede pagar. | `tests/rules.mjs` | 2 |
| 30 | Offspring (BLB) — **hecho**: se paga el coste adicional y al entrar crea una ficha 1/1 copia. Aproximación: se paga siempre que haya maná. | `js/rules_sets4.js` | 2 |
| 31 | Gift (BLB) — **hecho**: se entrega el regalo al rival y «if it was gifted» vale. Aproximación: se promete siempre y la elección del rival es automática. | `js/rules_sets4.js` | 2 |
| 32 | Incubate (MOM) — **hecho**: «Incubate N» crea la ficha Incubadora con N contadores +1/+1 y `{2}` la convierte en criatura Phyrexian 0/0. | `tests/rules.mjs` | 2 |
| 18 | Toxic and oil counters (ONE) — toxic ya estaba en `rules_more`; **aceite hecho**: entra, se pone, se quita, bono y palabra clave condicionados, y decadencia en el mantenimiento. | `js/rules_sets.js`, `js/rules_core.js` | 2 |
| 19 | Powerstone tokens (BRO) | 1 reference | 2 |
| 20 | Blood, Food and Clue tokens as artifacts — **hecho**: Tesoro/Oro dan maná y se sacrifican al gastarlo, Piedra de poder da `{C}`, Comida y Pista se activan, Sangre exige descartar. Aproximación: el maná de Piedra de poder no se limita a hechizos de artefacto. | `js/rules_sets.js`, `js/rules_core.js` | 2 |
| 21 | Classes (AFR) — **hecho** en `js/rules_sets8.js`: el texto se lee por tramos («{coste}: Level N» y «Level N —»), la clase entra al nivel 1, solo vale el texto de los niveles alcanzados y subir de nivel es a velocidad de conjuro con el botón «Nv N». Aproximaciones: un texto continuo del nivel nuevo se aplica una vez al subir, y la IA sube sola tras lanzar. | `tests/rules.mjs` | 3 |
| 22 | Monarch — **hecho**: se gana con el texto, roba al final del turno y cambia de manos con el daño de combate a un jugador. | `js/rules_sets.js` | 3 |
| 23 | A card with text the parser does not know does nothing, and the board does not say so. | `applySpell` regex list | 3 |
| 25 | Target pickers were partial: only the opponent's permanents, every type mixed, no filters. Fixed with `targetSpecOf` + `targetsForSpec` and a filter row in the picker. | `index.html`, `js/rules_core.js` | 1 |
| 24 | No automated test for the rules. Only `node --check` and the inline script parse. | this repo | 3 |
| 27 | A spell or ability with two or more targets asked for one only. **Hecho** en `js/rules_targets.js`: un selector por objetivo y el efecto resuelto una vez por objetivo. Aproximación: «divided as you choose» y los objetivos de jugador siguen con un solo objetivo. | `tests/rules.mjs` | 1 |
| 28 | A solved case applied its «Solved — …» text twice (written in the card text and resolved by hand). **Hecho**: el texto se escribe una sola vez; si es un disparo, salta en la capa de disparos. | `js/rules_sets3.js` | 1 |

| 26 | «Whenever an enchantment / an artifact you control enters» (constelación, eerie, y las fichas de Rol). | `js/rules_sets2.js` | 1 |
| 27 | Regateo (bargain) — **hecho**: se sacrifica una ficha, artefacto o encantamiento y se aplican las frases «if it was bargained»; sin nada que sacrificar, se quitan. Aproximación: la elección es automática. | `js/rules_sets2.js` | 2 |

All premier sets from 2015 onward are legal in Herald (`data/herald_sets.js`), so every mechanic in rows 7 to 22 can appear in a real deck.

## 3. Action plan

### Phase 0 · Test harness (half a day) — DONE
- `tests/rules.mjs` loads real functions from `index.html` and checks them with fake state. Run `node tests/rules.mjs`.
- First tests: protection in combat, `landMana`, `aiPlayLand` (command lands), instant timing.
- State: 49 checks, 0 failures. The graveyard tests load the real `js/rules_more.js` layer and run `castFromGrave` with fake state.

### Phase 1 · Instant timing (P1) — DONE for the player
1. DONE: an instant can answer a spell on the stack, on either turn.
2. DONE: the stack offers every instant and every flash card, not only counters.
3. DONE: `flash` uses instant timing (a creature with flash is offered as a response).
4. DONE: an instant is playable during your combat phase.
5. DONE: flash with an empty stack on the opponent's turn has its own window at the end of the AI turn (`flashOffers` finds the cards you can pay; `flashWindow` shows the bar; it closes itself after 20 s). Remaining: the AI still answers only with counters.
6. Files: `index.html` (handOk, flashOffers, stack layer).
7. Check: `node tests/rules.mjs` covers the timing rules and `flashOffers`; the bar and the real click need one game in the browser.

### Phase 2 · Cast path fixes (P1)
1. DONE: counters live in `ctr` (and `mctr` for -1/-1). `addCtr` cancels a +1/+1 against a -1/-1 (CR 122.3), `pwOf`/`thOf` read them, and proliferate, adapt, amass, bolster, support, connive, riot, renown, evolve, undying and every `+1/+1` effect use them. Pumps stay in `a`/`b` with `tempBoost` (prowess, bushido, melee).
2. DONE: X costs. `castFromHand` opens the X picker for the player, `maxX` picks the value for the AI, and the extra generic mana goes through `canPay`/`payMana`. `castX` writes the number into the card text before `applySpell` reads it.
3. DONE: casting from the graveyard for flashback, jump-start, escape and disturb. A creature with escape now enters the battlefield (before, it paid and vanished), and a card cast from the graveyard is exiled when it leaves the field. A disturbed card enters with its back face up; `transformPermanent` takes the type of the new face.
4. DONE: split combat damage between planeswalkers. Each attacker carries `_atkPw`, and `resolveCombat` plays one combat per target group, so two planeswalkers can be attacked at once.
5. Files: `js/rules_more.js`, `js/rules_core.js`, `index.html` 27324.
6. Check: harness tests plus one game per item.

### Phase 3 · Set mechanics by frequency (1.5 weeks, P2)

**Hecho el 10-12-2026** (`js/rules_sets.js`, versión 1, 63 pruebas en verde): energía `{E}`, contadores de escudo, contadores de aceite, fichas de Tesoro / Oro / Piedra de poder / Comida / Pista / Sangre, y monarca. Se eligen por frecuencia real en la caché de Scryfall: aceite 47, Tesoro 49, Comida 42, Piedra de poder 28, escudo 15.

**Hecho el 10-12-2026, segunda tanda** (`js/rules_sets2.js`, versión 2, 71 pruebas en verde): Roles (WOE), entradas de encantamiento y artefacto (constelación y eerie), regateo y Habitaciones (DSK).

**Hecho el 10-12-2026, tercera tanda** (`js/rules_sets3.js`, versión 3, 79 pruebas en verde): mutar (IKO) con fusión de permanentes y su disparo, y casos (MKM) con condición y parte resuelta.

**Hecho el 10-12-2026, cuarta tanda** (`js/rules_targets.js`, versión `rules-targets 1`, 88 pruebas en verde): selectores múltiples de objetivo. `multiInfo` lee cuántos objetivos pide cada cláusula («two target creatures», «each of up to two target creatures», «any number of target creatures», «target creature and target artifact»), pide uno por uno con el mismo panel y resuelve el efecto una vez por objetivo. `pickerNeeded` dice si el panel tiene que saltar, y vale igual para hechizos y para habilidades activadas. También se corrigió el caso resuelto: el texto «Solved» se aplicaba dos veces.

**Hecho el 10-12-2026, quinta tanda** (`js/rules_sets4.js`, versión `rules-sets 4`, 97 pruebas en verde): impending (DSK), offspring y gift (BLB), plot (OTJ) e incubar (MOM), más la revisión de día y noche, que ya estaba en `js/rules_more.js`.

**Hecho el 10-12-2026, sexta tanda** (`js/rules_sets5.js`, versión `rules-sets 5`, 101 pruebas en verde): batallas y sitios (MOM), con `defense` añadido a `normCard`, contador de defensa en la carta, ataque elegido por el jugador y cara trasera al caer.

**Hecho el 10-12-2026, octava tanda** (`js/rules_sets7.js`, versión `rules-sets 7`, 116 pruebas en verde): mazmorras, venture e iniciativa; más el arreglo de los disparos de mantenimiento (`js/rules_turnhook.js`).

**Hecho el 10-12-2026, séptima tanda** (`js/rules_sets6.js`, versión `rules-sets 6`, 106 pruebas en verde): morph, megamorph, disfraz y capa, con permanentes boca abajo.

**Hecho el 10-12-2026, novena tanda** (`js/rules_sets8.js`, versión `rules-sets 8`, 122 pruebas en verde): clases (Class) con sus niveles y costes.

**Hecho el 10-12-2026, décima tanda** (`js/rules_ai_instant.js`, versión `rules-ai-instant 1`, 129 pruebas en verde): la IA lanza instantáneos en tu turno, en respuesta a tu hechizo y al cerrar tu turno. La pila le da el turno con el gancho `window.AI_INSTANT.respond` y el botón de fin de turno pasa antes por la IA.

**Hecho el 10-12-2026, undécima tanda** (`js/rules_sets9.js`, versión `rules-sets 9`, 138 pruebas en verde): «exile the top N cards, you may play them». Las cartas van al destierro con una marca de tiempo (este turno o hasta el final del turno siguiente), el botón «▶» de la pila del destierro las juega pagando su coste normal (también tierras) y, al cerrar el turno, el puente `END_TURN_HOOKS` de `rules_turnhook.js` quita las marcas caducadas. La sala Runestone Caverns usa la capa, y la IA juega sus cartas marcadas después de lanzar. En el mismo cambio se arregló el final de turno de las capas: `endStepTriggers` del motor no es global y sus envoltorios no corrían, así que los contadores de tiempo de impending no bajaban; ahora las capas dejan su trabajo en `window.END_TURN_HOOKS` y el puente lo ejecuta antes de cerrar el turno.

**Hecho el 10-12-2026, revisión de destinatarios** (150 pruebas en verde): los efectos de descarte, molino, robo, vida y fichas de `applySpell` iban siempre al lanzador aunque el texto dijera «target opponent», «each opponent» o «each player». Ahora cada variante va a su lado y hay pruebas de cada una. Los sacrificios ya eran correctos y quedan con pruebas: «each player» (las dos mesas), «each opponent» y «target player» (rival) y el genérico (lanzador). También cuentan el número: «discard two cards» y «discard your hand», y «sacrifice two creatures» en todas sus variantes. Aproximaciones: «target player draws» roba para el lanzador; si un sacrificio de dos es del jugador humano, elige la primera y las demás se eligen solas; el coste adicional «sacrifice two creatures» sigue cobrando una. El final de turno de las capas se ejecuta ahora al empezar el turno siguiente (`untapAll`), porque ni `endStepTriggers` ni `endTurn` son globales.

**Hecho el 10-12-2026, tanda de reemplazos** (`js/rules_replace.js`, versión `rules-replace 1`, 175 pruebas en verde): las estáticas de mesa de las dos mesas cambian el daño (prevención y duplicación), la vida y el robo. Los ganchos están en `dealDamage`, `gainLife`/`settleGain` y `draw`. Aproximaciones: prevención antes que duplicación, «a source you control» se comprueba con quien reparte el daño y la exclusión de Alhammarret's Archive no se mira.

**Hecho el 10-12-2026, tanda de blight** (`js/rules_blight.js`, versión `rules-blight 1`, 209 pruebas en verde): «blight N» pone contadores -1/-1 de verdad en una criatura tuya, como coste («As an additional cost to cast this spell, blight 1 or pay {3}») o como efecto («Whenever this creature attacks, blight 1»), y la recompensa condicional se reescribe para que el motor la resuelva. La elección de criatura es automática: primero una que sobreviva y, entre esas, la de menos valor de maná. Aproximaciones: no se pregunta al jugador, la alternativa de maná no se cobra, «blight X» se juega como blight 1 y el coste de las habilidades activadas no se cobra.

**Hecho el 10-12-2026, tanda de Dropkick Bomber y bombarderos** (`js/rules_dropkick.js` versión 2 y `js/rules_bombardment.js`, 225 pruebas en verde): el antema de subtipo, la habilidad de dar volar a otro Trasgo (ahora con el selector del motor) con «se sacrifica al hacer daño de combate», los contadores de mira de Haphazard Bombardment con su destrucción al azar al final del turno y los contadores de carga de Blast Zone con su botón «＋X» y su destrucción por valor de maná. Aproximaciones: el sacrificio del Trasgo solo cuenta el daño al jugador; los cuatro de la mira se eligen solos; el final de turno corre al empezar el turno siguiente; X en el botón va de 1 a 4.

**Hecho el 10-12-2026, tanda de ninjutsu** (`js/rules_ninjutsu.js`, versión `rules-ninjutsu 1`, 233 pruebas en verde): las cartas con «Ninjutsu {coste}» tienen un botón «忍» en la mano durante tu fase de combate; paga el coste, devuelve un atacante tuyo a la mano y la carta entra girada y atacando. Aproximaciones: el botón se usa antes de atacar (el motor resuelve el combate de una vez, sin ventana tras los bloqueadores) y la IA no lo usa.

**Hecho el 10-12-2026, tanda de rebajas de coste** (`js/rules_cost.js`, versión `rules-cost 1`, 245 pruebas en verde): «This spell costs {N} less to cast» resta maná genérico antes de cobrar, por rebaja fija, por cada tipo o subtipo tuyo, por cada carta del cementerio de un tipo e «if you control …». Lee 73 de las 123 cartas de la caché. Aproximaciones: solo quita genérico, y no lee las rebajas que dependen del objetivo, de «where X is» o de «… this way».

**Hecho el 10/12/2026, tanda de activaciones** (`js/rules_activate.js`, versión `rules-activate 1`, 254 pruebas en verde): Channel y Unearth. Channel pone un botón «⇢» en la carta de la mano, paga el coste, descarta la carta al cementerio y resuelve el efecto con `applySpell`; la rebaja «for each legendary creature you control» resta genérico. Unearth pone un botón «⚰» en la carta del cementerio, paga el coste, la devuelve al campo con prisa y la exilia al empezar el turno siguiente con `END_TURN_HOOKS`. Aproximaciones: Channel se ofrece en cualquier momento y su efecto va tal cual al motor; la IA no usa Channel; Unearth solo a velocidad de conjuro y su permanente va al cementerio si muere; Roaring Earth y Shigeki (coste con {X}) no se ofrecen.

**Hecho el 10/12/2026, tanda de prototipo y reconfigure** (`js/rules_proto.js`, versión `rules-proto 1`, 267 pruebas en verde): Prototype y Reconfigure. Prototype pone un botón «⧉» en la mano: paga el coste de prototipo y el permanente entra con la fuerza y la resistencia de prototipo (conserva tipos y habilidades); el clic normal sigue lanzando por el coste completo. Reconfigure pone un botón «⚙» en tu artefacto criatura: paga el coste y lo anexa a una criatura tuya (la eliges con el selector) o lo suelta; mientras está anexado su carta pasa a no criatura y con la palabra equipo, así que `bonusOf` y `grantedKw` del motor ya le dan el bono y las palabras clave. Aproximaciones: el color de prototipo no cambia nada y el valor de maná sigue siendo el impreso; Reconfigure solo a velocidad de conjuro y solo para el jugador humano; al perder la criatura anexada el artefacto vuelve a ser criatura en el siguiente repintado. En el mismo cambio se corrigió `js/rules_activate.js`: usaba `manaCost`, que no es global en el motor, así que Channel y Unearth cobraban 0; ahora el coste se lee con `costOf`.

**Hecho el 20/12/2026**: las capas de efectos continuos (cambio de tipo y de control) en `js/rules_continuous.js`, con el total de energía en el panel. Ver la sección 0 de arriba.
Order by how often the mechanic shows in a 40-card deck:
1. Energy, toxic and oil counters, powerstone.
2. Shield counters, plot, disguise and cloak.
3. Role tokens, case files, rooms.
4. Battles, daybound and nightbound.
5. Dungeons and venture, mutate.
6. Tokens: blood, food, clue as real artifacts.
Each mechanic: one new layer file or one block in `rules_more`, plus 2 harness tests.

### Phase 4 · Engine structure (2 weeks, P1 item 6)
1. Replacement effects (damage prevention and prevention shields already exist, generalise them).
2. A trigger registry instead of the four fixed hooks.
3. Continuous effects with a timestamp order (type change, control change, copy values).
Do this after Phase 3, because it rewrites code that Phase 3 touches.

### Target pickers (done)
`targetSpecOf(oracle)` reads the clause after the word "target": creature, artifact, enchantment, planeswalker, land, permanent; and `you control` / `an opponent controls`. `targetsForSpec(P, spec)` returns only those permanents, with the foe's side first when the text does not name a side. The picker shows name, size or type, the card image, and a filter row: All, each type present, Mine and Theirs. Spells that point at a player or at a spell still use their own path (the stack bar or the life buttons).

### Phase 5 · Player clarity (1 day, P3)
1. Mark a card on the board when its text is not supported.
2. Add the pending rule to `CAMBIOS.md` each time a phase closes.

## 4. How to verify each phase
1. `node --check` on every changed `js` file.
2. Parse every inline `<script>` with `vm.Script` (0 failures).
3. `node tests/rules.mjs`.
4. One real game in the browser at `127.0.0.1:8000`, with the specific card of the phase.

## 5. Revisión del 10/12/2026 (después de la tanda de costes)

Medida con `node tools/rules_scan.mjs` sobre las 4.573 cartas de los 16 sets de la caché (nombre único: 4.323). El escáner cuenta cartas por mecánica o frase y marca si la palabra existe en `index.html` o en `js/*.js`. Estado de las pruebas: `node tests/rules.mjs` → 245 en verde.

Mecánicas con cartas en la caché que el motor todavía no lee (la palabra solo aparece en la lista de costes que `rules_core.js` ignora):

| Mecánica | Cartas | Set | Qué falta |
|---|---|---|---|
| ~~Channel~~ | 23 | NEO | Hecho el 10/12/2026 (`js/rules_activate.js`): 23 de 23. |
| ~~Unearth~~ | 21 | BRO | Hecho el 10/12/2026 (`js/rules_activate.js`): 20 de 20 con coste. |
| ~~Devoción~~ | 25 | THB y otros | Hecho el 10/12/2026 (`js/rules_devotion.js`): 25 de 25 leídas (Nyx Lotus, Thassa's Oracle y el −8 de Elspeth siguen fuera). |
| ~~Loses all abilities~~ | 20 | varios | Hecho el 10/12/2026 (`js/rules_more2.js`): quita palabras clave y texto (Aura o hasta el final del turno). |
| ~~Prototype~~ | 18 | BRO | Hecho el 10/12/2026 (`js/rules_proto.js`): 18. |
| ~~Reconfigure~~ | 14 | NEO | Hecho el 10/12/2026 (`js/rules_proto.js`): 14. |
| ~~Survival~~ | 13 | DSK | Hecho el 10/12/2026 (`js/rules_more2.js`): 13 de 13. |
| ~~Casualty N~~ | 12 | SNC | Hecho el 10/12/2026 (`js/rules_keywords2.js`): 12 de 12 (Casualty X incluido). |
| ~~«Unless pays»~~ | 38 | varios | Hecho el 10/12/2026 (`js/rules_extra.js`): el rival paga si puede; si no, se contrarresta. |
| ~~«Copy this spell»~~ | 23 | varios | Hecho el 10/12/2026 (`js/rules_extra.js`): copia preparada y copia estática (Casualty ya estaba). |
| ~~«Draw then discard»~~ | 60 | varios | Hecho el 10/12/2026 (`js/rules_more2.js`): roba y descarta, no solo descarta. |
| ~~«Can't block»~~ | 78 | varios | Hecho el 10/12/2026 (`js/rules_more2.js`): `hasKw` lee la frase y la de un Aura anexada. |
| ~~«Enters with counters»~~ | 151 | varios | Hecho en parte el 10/12/2026 (`js/rules_more2.js`): -1/-1 y contadores de palabra clave; quedan los contadores con X y los de nombre propio. |
| ~~Enlist~~ | 11 | DMU | Hecho el 10/12/2026 (`js/rules_keywords2.js`): 11 de 11. |
| ~~For mirrodin!~~ | 10 | ONE | Hecho el 10/12/2026 (`js/rules_keywords2.js`): 10 de 10. |
| ~~Compleated~~ | 7 | ONE y DMU | Hecho el 10/12/2026 (`js/rules_more2.js`): paga 2 vidas por símbolo sin fuente del color y baja 2 la lealtad. |
| ~~Hideaway~~ | 5 | SNC | Hecho el 10/12/2026 (`js/rules_keywords2.js`): 5 de 5 (la carta escondida se juega con el botón «▶»). |
| ~~Delirium~~ | 20 | DSK | Hecho el 11/12/2026 (`js/rules_delirium.js`): condición, cláusula del hechizo, rebaja de coste, disparo condicional y bonus estático. |
| ~~«At random»~~ | 9 | DOM, ELD, IKO, ONE, SNC, THB | Hecho el 11/12/2026 (`js/rules_random.js`): descarte al azar, modo al azar de Outlaws' Merriment, contador al azar de Crystalline Giant, Gallia, Haktos, Hellraiser y Arcane Bombardment. |
| ~~Contadores con nombre~~ | 7 | ELD, FDN, THB | Hecho el 11/12/2026 (`js/rules_counters.js`): almacén `perm.nctr` con page, wish, divinity, fellowship, revival y task; Tome of Legends, Wishclaw Talisman, Myojin, Nine-Lives Familiar, Banner of Kinship, Heliod's Punishment y Mazemind Tome. |

Ya hechas y con pruebas: instantáneos de la IA, mazmorras, exiliar y jugar, blight, Dropkick, ninjutsu, rebajas de coste, reemplazos, destierro temporal, batallas, boca abajo, clases, tramar, incubar, día y noche.

Hecho el 10/12/2026: **Channel + Unearth** (`js/rules_activate.js`, 267 pruebas en verde). Lee las 23 cartas de Channel (también las dos con {X}) y las 20 de Unearth. La IA usa las dos.

Hecho el 10/12/2026: **Prototype + Reconfigure** (`js/rules_proto.js`, 267 pruebas en verde). Lee las 18 cartas de Prototype y las 14 de Reconfigure; el permanente con prototipo toma el coste, el valor de maná y los colores de prototipo, y la IA usa Reconfigure.

Hecho el 10/12/2026: **Devoción** (`js/rules_devotion.js`, 286 pruebas en verde). Cuenta los símbolos de color de tus permanentes (híbridos incluidos, Altar of the Pantheon suma 1), rebaja el coste con `costOf`, da el P/T de Anax, Callaphe, Daxos, Renata y Tymaret con `bonusOf`, apaga y enciende a los Dioses con `renderBoard` y resuelve el −X/−X, el drenaje, la vida, las fichas y el +X/+X dentro de `applySpell` (la IA usa lo mismo). Aproximaciones: Nyx Lotus (maná), Thassa's Oracle (biblioteca) y el definitivo de Elspeth quedan fuera; el −X/−X se borra al cerrar el turno con los campos de `herald_rules_fix.js`.

Hecho el 10/12/2026: **For mirrodin! + Hideaway + Enlist + Casualty** (`js/rules_keywords2.js`, 297 pruebas en verde). Las cuatro palabras clave salían sin leer en el escáner. For mirrodin! crea el Rebel 2/2 y anexa el equipo al entrar; Hideaway destierra una de las N de arriba y deja el resto al fondo; Enlist gira otra criatura al atacar y suma su fuerza; Casualty sacrifica una criatura y resuelve el hechizo dos veces. Quedan fuera Compleated (8) y Survival (13, necesita la ventana de la segunda fase principal), más las frases sueltas de la tabla (contadores al entrar, «can't block», «draw then discard», «unless pays», «copy this spell», «loses all abilities»).

Hecho el 10/12/2026: **Survival + Compleated + «can't block» + «loses all abilities» + «draw then discard» + contadores al entrar** (`js/rules_more2.js`, 320 pruebas en verde) y **«unless pays» + copias + parpadeo** (`js/rules_extra.js`). Quedan fuera, por necesitar la pila o el maná pagado: los contadores con X (11 cartas), Syncopate con X real, Whirlwind Denial (todos los hechizos a la vez) y las copias que eligen otro objetivo.

Hecho el 11/12/2026: **Delirium** (`js/rules_delirium.js`, 330 pruebas en verde). Cuenta los tipos de carta distintos del cementerio (una criatura artefacto suma dos). Con cuatro o más: el hechizo resuelve además su cláusula «Delirium — If there are four or more…», la carta con rebaja cuesta menos con `costOf`, el disparo con «if/while there are four or more…» se dispara, y el bonus «gets +1/+1 and has X» se aplica al pintar. Aproximaciones: Let's Play a Game resuelve solo el primer modo, Demonic Counsel suma la cláusula en vez de sustituir la búsqueda, Patchwork Beastie deja de bloquear pero no se le impide atacar, y las habilidades activadas desde el cementerio (Balustrade Wurm, Resurrected Cultist) quedan fuera.

Hecho el 11/12/2026: **«At random»** (`js/rules_random.js`, 342 pruebas en verde). Las nueve cartas ya eligen al azar. Urgoros y Skullknocker Ogre hacen descartar al rival al recibir daño de combate (Urgoros roba si no puede, Skullknocker deja robar al rival); Outlaws' Merriment saca una de sus tres fichas al azar en el mantenimiento; Crystalline Giant pone un contador al azar que no tenga al empezar el combate; Gallia da +1/+1 y prisa a los otros Sátiros y descarta al azar y roba dos al atacar con tres; Haktos elige 2, 3 o 4 al entrar y se protege en el combate del resto de valores de maná; Capricious Hellraiser cuesta {3} menos con nueve cartas en el cementerio, exilia tres al azar y lanza una copia; Arcane Bombardment exilia y copia al lanzar el primer instantáneo o conjuro del turno. Haphazard Bombardment ya lo hacía `rules_bombardment.js`. Aproximaciones: Gallia descarta siempre que tenga mano (el motor no pregunta por una acción opcional), Haktos solo se protege en el combate, la ficha de 1/2 Pícaro hace su daño al rival, y las copias de Hellraiser y Arcane no eligen objetivos nuevos.

Hecho el 11/12/2026: **Contadores con nombre propio** (`js/rules_counters.js`, 353 pruebas en verde). El motor guarda un solo número en `ctr`/`mctr`, así que la capa añade un almacén aparte, `perm.nctr`, con un número por nombre; `ctr`/`mctr` y `addCtr` no cambian. Tome of Legends entra con un page, suma otro al atacar y con {1}, {T} y un page roba; Wishclaw Talisman entra con tres wish y con {1}, {T} y uno busca la mejor carta, baraja y pasa a un oponente; Myojin entra con divinity, es indestructible mientras lo tenga y al quitarlo cada oponente descarta su mano; Nine-Lives Familiar entra con ocho revival y al morir vuelve al final del turno con uno menos; Banner of Kinship elige el tipo más común, entra con un fellowship por criatura de ese tipo y les da +1/+1 por cada uno; Heliod's Punishment entra con cuatro task, la criatura encantada gira para quitar uno y el Aura se destruye con el último; Mazemind Tome pone page para adivinar o robar y con cuatro se exilia y ganas 4 vidas. Las habilidades salen con la insignia «◆». Aproximaciones: no hay comandante (Tome suma con cualquier criatura), Banner elige el tipo más común sin preguntar, Wishclaw busca la carta de más valor de maná que no sea tierra, Nine-Lives y Myojin entran con sus contadores siempre (no solo si los lanzaste), la habilidad del Aura se ofrece en el Aura y gira al huésped, y la IA no usa estas habilidades.

La medida de huecos ya no usa `tools/rules_scan.mjs`: `node tools/rules_gap.mjs` mira el código que trata la mecánica (sonda) y no la palabra suelta, así que no da falsos OK. Con los contadores con nombre hechos no queda ningún hueco: 63 mecánicas con cartas, 63 con código, 0 cartas afectadas. La lista viva está en `PENDIENTES.md`.

## 5. War of the Worlds (19/12/2026)

`js/rules_wow.js` cierra los 6 huecos que quedaban en los 12 sets de War of the Worlds según `tools/forge_gap.mjs`: Changeling, Adamant, Forage, Valiant, reveal their hand y Conspire. Pruebas en `tests/rules.mjs` (8 nuevas). Aproximaciones:

- **Changeling:** los tipos se recalculan al pintar y al resolver; el equipo que concede todos los tipos se detecta por texto («is all creature types»). Omni-Changeling copia la criatura con más fuerza/resistencia del campo. Nameless Inversion elige la criatura rival que pueda matar y, si no, la de más fuerza.
- **Adamant:** el maná genérico pagado con una fuente de varios colores se anota con el primer color de la fuente; el contador de las criaturas entra en `playFromHand` y la cláusula se quita del texto para que no se aplique dos veces.
- **Forage:** se hace siempre que se puede (no pregunta); primero se exilian tres cartas del cementerio y solo se sacrifica una Comida si no hay tres cartas. Feed the Cycle paga el coste de forage antes de comprobar el maná. Osteomancer Adept (lanzar criaturas del cementerio forrajeando) y Thornvault Forager (habilidad de maná de dos colores) quedan sin resolver del todo.
- **Valiant:** se dispara con el objetivo que elegiría el motor; no hay selector para elegir otro. Whiskervale Forerunner pone la criatura al campo si es tu turno (si no, a la mano) y elige la de más valor de maná de 3 o menos.
- **Reveal hand:** Thought-Stalker Warlock usa la marca de vida del inicio del turno (`G._lifeMark`); Atemsis cuenta valores de maná de la mano y pone la vida del rival a 0. No hay revelado visual de la mano.
- **X en hechizos (21/12/2026):** la X pagada llega a `applySpell` como `card.x` y también cambiada en el texto. Vale para la cantidad de objetivos de destruir/exiliar y para las ramas que leen `card.x`. Sigue aproximado: buscar en la biblioteca por valor de maná X, crear copias con X, las «March of …» (coste de exiliar cartas), repartir X contadores entre varias criaturas y exiliar las X primeras cartas sin poder jugarlas. Se mide con `node tools/x_probe.mjs`.
- **Bucle de correcciones (21/12/2026):** aproximaciones nuevas. «Expose the Culprit» solo marca la acción. «Hustle» marca la criatura con `mustAttack`, pero la IA no lo respeta al elegir atacantes. «Another Round» no cambia nada visible. «Finale of Promise» devuelve a la mano hasta dos instantáneos o conjuros del cementerio; no los lanza sin pagar. «March of Swirling Mist» no saca las criaturas de fase. El coste «collect evidence» y «improvise» no se cobran. Las copias con X eligen tus permanentes, no los del rival.
- **Conspire:** la copia usa los mismos objetivos y se resuelve justo después del hechizo original. No se resuelven Celestial Reunion ni el coste «Behold» del flashback de Kindle the Inner Flame.

## 6. Lote 2: tutores y costes adicionales (22/12/2026)

Hecho: 25 cartas que no hacían nada. Las aproximo así:

- **Tutores** (`search your library`): se coge la primera carta de la biblioteca que encaja con el tipo que pide el texto. Si dice «onto the battlefield», la tierra o criatura entra girada cuando el texto lo pide; si dice «into your graveyard», va al cementerio. Cuenta: «up to N» limita las cartas que se cogen.
- **Demonic Bargain:** las trece de arriba al cementerio y una carta a la mano.
- **Final Parting:** una carta a la mano y otra al cementerio.
- **Fork in the Road:** dos tierras, una a la mano y otra al cementerio.
- **Harvest Season:** X tierras básicas giradas al campo, con X de `card.x`.
- **Emergent Ultimatum:** exilia tres cartas y pone dos en la mano; no se lanzan sin pagar.
- **Beseech the Mirror:** exilia la carta y la pone en la mano; no paga la rebaja de bargain.
- **Costes adicionales:** el motor de prueba no cobra el coste (sacrificio, descarte, exilio, revelar) y solo resuelve el efecto. Nahiri's Sacrifice reparte X de daño; Draconic Intervention hace X a cada criatura que no sea Dragón; Channeled Force roba X y hace X; Charge of the Forever-Beast hace daño igual a la fuerza de la criatura revelada; Ruthless Disposal da -13/-13 a dos criaturas; Vincent's Limit Break deja la criatura en 3/2 y vuelve al morir.
- Medida con el tablero falso afinado: de 267 a 248 sin efecto con el tablero nuevo y a **223** tras el lote.

## 7. Lote 3: modificadores, daño con X y exilio (22/12/2026)

Hecho: 20 cartas más. Aproximaciones:

- **-X/-X:** X sale de `card.x` cuando el texto lleva X; Flunk usa 7 menos las cartas en la mano del controlador; Faerie Fencing suma -3 si controlas un Hada; Terror Tide cuenta las cartas del cementerio.
- **Daño con X:** Calamitous Cave-In cuenta Cuevas en el campo y en el cementerio; Frantic Firebolt suma 2 más los instantáneos y conjuros del cementerio; Triumphant Chomp usa 2 o la fuerza del Dinosaurio mayor.
- **Fuerza y resistencia base:** se cambia `pow`/`tou` del permanente. Los cambios de tipo (Dragón, Dinosaurio artefacto, tierra animada) se hacen sobre una copia de la carta para no tocar la caché.
- **Daño igual a la fuerza:** usa la fuerza del permanente propio que el motor elige; Callous Sell-Sword sacrifica después esa criatura.
- **Investigar:** Officious Interrogation crea una pista en vez de X; On the Job y Out Cold crean una cada una.
- Medida con capas: de 223 a **201** cartas sin efecto.

## 8. Risks
- The card text parser is regex based. New rules can pass the tests and still fail on unusual wording. Every phase needs one real card check. Forge does not parse oracle text at runtime: it reads declarative card scripts in `res/cardsfolder` (`K:`, `A:`, `T:`, `S:`, `R:`, `SVar:`) interpreted by `AbilityFactory`, `Keyword`, `TriggerHandler` and `StaticAbility`. `Oracle:` is display text only. There is no reusable natural-language parser in Forge to copy. Herald keeps regex layers and can use Forge scripts as reference or import them later. Measure parser coverage with `node tools/text_parser_audit.mjs` (central `applySpell` only; layers are separate). Latest run: 2674/3615 cards with an action (74.0 %), 0 failures in 2866 expected actions across 11 families (token, draw, discard, destroy, counter, damage, bounce, life gain, mill, +1/+1 counters, scry). 941 cards have no action in the central parser: library searches, X spells, layer effects and other text outside the central parser scope. Options: `--list`, `--noaction`, `--card <name>`, `--cards N`.
- The format allows every premier set, so the list of mechanics grows with each new set. Plan a short review after each new release.
