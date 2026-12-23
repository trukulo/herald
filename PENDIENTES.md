# Pendientes de reglas · los 16 sets de Heraldo

## Simulaciones que se bloqueaban (12/12/2026, arreglado)

«Probar mazo» se quedaba parado en una partida porque `aiCast` esperaba 1 s por
cada carta lanzada (pausa de la partida normal) y el tope de la partida solo se
miraba entre turnos. Ahora en el banco (`__simFast`) no hay espera, `aiCast`
mira el tope en cada vuelta (`__simDeadline`), el hilo se cede entre partidas y
no entre turnos, y el tope sube a 6 s. Medido: 30 partidas, mediana 53 ms y
máxima 407 ms; una tanda de 20 partidas en 2,6 s, 0 descartadas. Detalle en
`CAMBIOS.md`.

**Segunda causa, arreglada el 12/12/2026: los modales.** Una partida de STX con
cartas «Choose two — • …» se quedaba congelada. `js/rules_core.js` leía el
texto con `en` (la carta entera) en vez de `oracle` (el modo elegido), así que
cada modo se releía como la carta entera y elegía modos sin fin; una partida
llegó a 44.000 llamadas a `checkDeaths`. Ya se lee `oracle` primero y el modo
lleva su texto también en `en`. La pareja RG de FDN usaba el mismo camino: de
0,7-1,4 s por partida a 40 ms como máximo.

Medido después: 40 partidas de parejas blancas de STX, mediana 20 ms y máxima
46 ms; 100 partidas mezclando cinco sets, mediana 18 ms y máxima 39 ms, ninguna
descartada. Detalle en `CAMBIOS.md`.

## Modo horda (12/12/2026)

- **Bloqueos contra la horda (probado).** Con una criatura propia sin girar, el
  turno de la horda abre «Declara bloqueos» con sus atacantes y el contador
  «1/2 bloqueados». Al aceptar, el bloqueador muere, el atacante sin bloquear
  pega al jugador y el turno vuelve a él. Si la horda te mata, sale «Has
  perdido» y «Repetir nivel N».
- **Vida de la horda = 40 (interna).** El motor sigue viendo 40 y cada daño se
  convierte en mills al instante, para no tocar `checkLife`. En pantalla no se
  ve: en su sitio va «N turnos». Si algún efecto cura a la horda, no hace nada.
- **Se gana vaciando su biblioteca (40 de daño) y su campo.** La regla base
  pide las dos cosas (pedido del jugador): con cartas fuera pero criaturas
  vivas, sale «remata sus N criatura(s)» y la partida sigue. Probado por
  separado: biblioteca vacía con 1 criatura → no gana y sale el aviso; al
  quitarla → «Has ganado», «¡Has vaciado la horda! Nivel 1 superado.» y botón
  «Repetir nivel 1». Sin probar una partida entera ganada así jugando turnos.
- **Partidas ganadas con el piloto (niveles 1 y 2).** Nivel 1 en 7 turnos con
  16 vidas; nivel 2 en 9 turnos con 20 vidas. En las dos la horda quedó a 0
  cartas, el registro dijo «Guardado: nivel N», `best` subió y «Repetir nivel
  N» arrancó otra partida limpia. Con el piloto el nivel 5 se pierde: oleada de
  2 y +1/+1 pegan más rápido de lo que el mazo vacía 40 cartas.
- **3 segundos de gracia al empezar.** El motor pone la vida de la IA en 20 al
  iniciar; la capa espera 3 s antes de convertir bajadas de vida en mills. Si
  en esos 3 s hicieras daño real, no se molería.
- **Pilas de la horda (arreglado).** La biblioteca y el cementerio de la horda
  son objetos de cubo, no nombres de carta, y la pila los descartaba (contador a
  0 y aviso en consola). Ahora `pile()` en `index.html` saca el nombre del
  objeto (`name`, `card.name` o `n`): la biblioteca marca 40 y no sale el aviso.
- **Turno en «ai» al perder (arreglado).** Cuando la horda mataba al jugador,
  `G.turn` se quedaba en `ai`. Ahora el enganche de `endGame` de la horda lo
  devuelve a `you` al terminar la partida. El motor ya no hace nada con `G.over`
  activo, así que el cambio solo es de aspecto.
- **Zoom de cartas en bloqueos y selecciones (revisado 12/12/2026).** Ya estaba montado: las cartas de `block_arena.js`, de `#jPileView` y de la ventana de elección `#lgPick` (`lib_gy.js`) llevan `data-nm`, y el oyente del tablero abre `#cardZoom` (z 9997, por encima del panel de bloqueos 9600 y de la elección 9700). Comprobado: hover en una carta del panel de bloqueos → vista grande con su imagen; hover en una carta de un montón → lo mismo. Nuevo: al enfocar una carta con Tab también sale (antes solo el ratón). En un móvil táctil el zoom ya se abre con una pulsación larga (12/12/2026, `js/zoom_touch.js`; prueba `node tests/zoom_touch.mjs`, 7 en verde). Sin probar en un móvil de verdad.
- **Mazo a elección (nuevo).** Al pulsar un nivel se abre «Preparar partida»: colección guardada con dos colores a mano, colección al azar con dos colores al azar, o un mazo de 40 propio. «Jugar» monta la horda contra ese mazo. Probado: colección FDN con Azul/Negro (mazo «Colección FDN · 11/12/2026», capitán Rune-Scarred Demon) y colección al azar (mazo «Heraldo BU», colores B/U); en los dos la horda arrancó con 40 cartas y el contador «40 turnos». «Repetir nivel 1» reusó el mazo anterior sin abrir la pantalla. Cancelar con Escape o «Volver» limpia la espera. Sin probar: un mazo propio de 40 (aquí no hay ninguno guardado) y el botón «Volver» con ratón.
- **Panel de logros tapaba «Repetir nivel N» (arreglado).** Al terminar, el
  panel de logros se abría encima del diálogo y el clic con ratón no llegaba al
  botón (el clic por código sí). Ahora la capa de horda cierra ese panel antes
  de enseñar el botón. Probado con clic real: «Has perdido» en el turno de la
  horda deja `G.turn` en `you`, el botón dice «Repetir nivel 1» y responde al
  ratón; repite con 40 cartas, tumba y campo vacíos, 20 vidas y «35 turnos» en
  el contador.
- **Nivel 10 muy duro.** 24 criaturas con media 18,3 de P/T, oleada de 3 y
  +2/+2 global. Está pensado como último nivel; si el jugador lo pide, bajar
  `THRESH` del cubo 10 en `tools/horde_cubes.mjs` y regenerar.

## Ajustes de mesa (12/12/2026)

Cuatro cambios de aspecto pedidos por el jugador. Ninguno toca reglas.

1. **Zoom al declarar bloqueos.** Las cartas de `js/block_arena.js` llevan ahora
   `data-nm` con el nombre de la carta. El oyente del tablero abre `#cardZoom` al
   pasar el ratón, igual que en la mano y el campo. El zoom ya estaba por encima
   del panel de bloqueos (`z-index` 9997 contra 9600).
2. **Encantamientos a la derecha.** `index.html` (`applyPerm`) marca las cartas
   con tipo «Enchantment» con la clase `ench`. En `css/herald_board_ui.css` esas
   cartas van al final de la fila (`order`) y con `margin-left:auto`, así que
   quedan pegadas al borde derecho de su campo con 4 px de margen (3 px en
   pantallas de 900 px o menos). Las criaturas siguen a la izquierda.
3. **Teatro de guerra arriba.** `css/herald_war.css`: el panel pasa de
   `bottom:104px` a `top:84px` (60 px en móvil), con `max-height` del 30 % de la
   pantalla (26 % en móvil). Ya no tapa la mano del jugador. El botón «⚔» sigue
   abajo.
4. **Botones del medio por encima.** `css/herald_board_ui.css`: `.jmid` sube a
   `z-index:90`, por encima de las cartas (que llegan a 15 al pasar el ratón), y
   su botón «Ir a combate» lleva sombra. Los botones de ataque y fase quedan
   siempre visibles.

Probado en el navegador (desafío del día, 780 px): al pasar el ratón por una
carta en «Declara bloqueos» sale la vista grande con su imagen; dos
encantamientos en el campo quedan al borde derecho con 8 px hasta el borde
interior y 3 px de margen; el panel de guerra mide desde `top:60px` con
`max-height:234px`; `.jmid` tiene `z-index:90`. Consola: solo los 404 de fichas
de Scryfall. `node --check` bien en `block_arena.js` y `sw.js`.

No visto: captura de pantalla y el aspecto con ratón real (los eventos se
lanzaron por código).

## Mentor de reglas (idea 4) · 11/12/2026

`js/herald_mentor.js` y `css/herald_mentor.css`, cargados al final de
`index.html`. Cuando una jugada no se puede hacer, sale un aviso corto con el
motivo. No cambia reglas ni corta clics: solo lee el estado y avisa.

- **Motivos**: no es tu turno, hechizo de velocidad de conjuro en el combate,
  tierra ya jugada este turno, falta de maná (con el detalle de colores y
  genérico que falta), heraldo ya en el campo y criatura que no puede atacar
  (ya atacó, acaba de entrar o tiene defensor).
- **Sin bloquear**: el aviso escucha el clic en la mano, en la zona de mando y
  en tus criaturas, pero no llama a `preventDefault` ni a
  `stopImmediatePropagation`. El zoom, el menú de la carta y el juego siguen
  funcionando. El aviso tiene `pointer-events:none`; solo la «×» recibe el
  ratón. El botón «Lanzar» del heraldo desactivado deja pasar el clic a `#jCmd`
  para poder explicarlo.
- **Solo cuando el motor dice que no**: en la mano se usa `handOk`; si la carta
  es legal no sale nada. Los instantáneos y las cartas con destello no reciben
  el aviso de «no es tu turno». Con el piloto automático o `__simFast` está en
  silencio.
- El aviso se cierra solo a los 9 s, con la «×» o con Escape. Textos en español,
  inglés y francés.

Probado en el navegador (desafío del día, 780 px): clic en un hechizo de 2 maná
con 0 maná → «pide {1}{R} y solo tienes 0 maná disponible. Te falta 1 maná rojo y
1 maná genérico»; clic en la zona de mando → «Impervious Greatwurm pide
{7}{G}{G}{G}…»; criatura recién creada en combate → «Una criatura sin prisa no
puede atacar el turno en que entra al campo»; con el turno de la IA, las
criaturas avisan «La IA está jugando» y los instantáneos no reciben ese aviso
(solo el de maná, que es cierto). La «×» cierra el aviso y el clic de la mano
sigue llegando al juego. Consola: solo los 404 de fichas de Scryfall.
`node --check` bien en `herald_mentor.js` y `sw.js`.

No visto: el aspecto en una captura y el clic con ratón de verdad (se usó
`element.click()`). Fuera: motivos como hexproof, falta de objetivo legal o
cartas que el motor rechaza por otras reglas; en esos casos no sale aviso.

## Variantes con logros (idea 8) · 11/12/2026

`js/herald_achievements.js` y `css/herald_achievements.css`, cargados al final de
`index.html`. Cada partida propone tres retos opcionales y, al ganar, cada reto
cumplido da una medalla. No cambia reglas, mazos, vidas ni la IA: solo lee la
mesa al terminar.

- **Retos** (8 en total, se eligen 3 al azar por partida): ganar en el turno 8 o
  antes, sin criaturas tuyas en el cementerio, con 15 vidas o más, con 25 o más,
  con 3 o menos, con la mano vacía, con 3 criaturas o más en tu campo, o con 10
  cartas o más en la biblioteca. Se comprueban al ganar; en la lista solo se
  marcan cuando la partida termina.
- **Panel**: sale solo al empezar la partida (12 s) con los tres retos; luego
  queda el botón «🏅» con el marcador `n/3`. El panel se abre y se cierra con
  ese botón o con la «×». Al ganar se queda abierto con la línea «Victoria · n
  de 3 retos». Al abrirlo se oculta el teatro de guerra para no taparse.
- **Medallas**: `localStorage` → `herald_medals_v1` (`n`, `games`, `wins`,
  `by` por reto y `last` con las 200 últimas). El pie del panel enseña el total.
- **Apagado**: el botón «Apagar retos» deja la partida sin retos ni medallas
  (`herald_retos_off`); el panel dice «Retos apagados.» y se puede volver a
  encender. Con el piloto automático o `__simFast` no se apunta nada, y en
  mesas de 3-4 no sale el botón.
- **Textos** en español, inglés y francés.
- Aproximación: «sin criaturas en el cementerio» cuenta las cartas de criatura
  del cementerio, vengan de morir o de descartes.

Probado en el navegador (campaña de WOE y desafío del día, 780 px): el panel
sale al empezar con los tres retos; una victoria con la biblioteca en 10 o más
da «Victoria · 1 de 3 retos» y la medalla `library`; otra con cementerio limpio,
biblioteca y 2 vidas da «Victoria · 3 de 3 retos» y tres medallas (total 5); el
botón «🏅» marca `3/3`. Con «Apagar retos» el panel queda en «Retos apagados.»,
la partida siguiente no cambia las medallas y el botón queda atenuado; al
encenderlos vuelve a contar. Las medallas y el apagado siguen tras recargar.
Consola: solo los 404 de fichas de Scryfall que ya había. `node --check` bien en
`herald_achievements.js` y `sw.js`; `node tests/rules.mjs` sigue en 370 en verde.
Datos de prueba borrados.

No visto: el aspecto en una captura (el panel del navegador falla al capturar) y
el clic real del ratón en la «×» (se probó con `element.click()`).

## Teatro de guerra (idea 7) · 11/12/2026

`js/herald_war.js` y `css/herald_war.css`, cargados al final de `index.html`.
Cada combate deja un resumen visual en la mesa: quién atacó, quién bloqueó,
quiénes cayeron y cuánta vida se perdió. No cambia reglas ni la IA: solo lee la
mesa antes y después de `resolveCombat` y pinta.

- **Panel**: fila por atacante con nombre y tamaño, el bloqueador o «sin
  bloqueo», y una etiqueta «cae» / «resiste». Debajo, el daño al jugador, la
  vida antes y después y las bajas de cada lado.
- **Historial**: las seis últimas entradas del combate en botones «T4 · tú · 2 ⚡
  · ☠ 1». Al pulsar uno vuelve a ese combate en el panel.
- **Cierre**: el panel se va solo a los 9 s y deja el botón «⚔» para abrirlo
  otra vez. La «×» lo apaga del todo (se guarda en `herald_war_off`) hasta que
  se vuelve a abrir con el botón.
- **Silencio**: con el piloto automático o en el banco de partidas no aparece.
- **Textos** en español, inglés y francés.
- El nombre del turno sale de `G.turnNo`; el combate se numera aparte.

Probado en el navegador (campaña de WOE, 780 px): un 3/3 contra un 2/2 muestra
«Muro de prueba · 2/2 · CAE» y «bajas: IA −1»; un 4/4 sin bloqueo muestra «sin
bloqueo», «Daño al jugador: 4», «Vida: 20 → 16» y la vida del jugador baja a 16.
El panel se cierra solo a los 9 s, deja el botón «⚔», y al pulsarlo vuelve con el
historial; al pulsar la entrada anterior vuelve a pintar el combate 1. Consola:
solo los 404 de fichas de Scryfall que ya había. `node --check` bien en
`herald_war.js` y `sw.js`; `node tests/rules.mjs` sigue en 370 en verde.

No visto: el aspecto en una captura (el panel del navegador da error al
capturar), y el clic real del jugador en «Ir a combate» (el combate se lanzó con
`resolveCombat`, la misma función que usa ese botón).

## Rival con personalidad (idea 6) · 11/12/2026

`js/herald_rival.js`, cargado al final de `index.html`. La IA deja de ser
anónima: cada partida la juega uno de cuatro rivales, con nombre, estilo y
comentarios. No cambia reglas, vidas ni costes.

- **Rivales**: Reyna la Temeraria (agresiva), Maestro Oren (defensiva), Nix, la
  Sombra (tramposa) y Tamsin la Acaparadora (codiciosa). Se elige al azar y no
  repite el de la partida anterior (`localStorage` → `herald_rival_last`). El
  nombre y el estilo salen en un cartel al empezar.
- **Comentarios**: al empezar, al pasar turno, al lanzar, al recibir daño, al
  matar o perder una criatura y al ganar o perder. Van al registro y a un aviso
  corto con `«Nombre»` delante; mínimo 9 s entre uno y otro. En español, inglés
  y francés.
- **Estilo**: solo preferencias de la IA. Agresiva ataca con todo y valora las
  criaturas baratas; defensiva prefiere removal y criaturas de resistencia 4 o
  más y ataca solo si el combate sale bien; tramposa prefiere instantáneos;
  codiciosa prefiere robar y las cartas caras. Enganches en `js/ai_upgrade.js`
  (`rank` y `planAttackers`) vía `window.RIVAL`.
- **Silencio**: con el piloto automático o en el banco de partidas no habla y no
  cambia la IA.
- Aproximación: en mesa de 4 el rival es el asiento 1; los demás asientos no
  hablan. La personalidad no cambia los bloqueos, solo el ataque y el orden de
  lanzamiento.

Probado en el navegador (1280 px, campaña de WOE): cartel del rival, línea
«🎭 Maestro Oren · rival defensiva · espera su momento», saludo al empezar,
frase al lanzar la IA una carta, «Calculado. Casi.» tras 2 de daño de combate y
una sola frase al perder la partida. `node --check` bien en `herald_rival.js`,
`ai_upgrade.js` y `sw.js`; `node tests/rules.mjs` sigue en 370 en verde.

## Copiar colección a texto (11/12/2026)

Botón «Copiar lista» en el editor de colecciones (`js/cap_coll.js`, barra de
`js/herald_editor.js`) y en cada colección guardada.

- Una línea por carta única, sin cantidades ni cabecera.
- Agrupada por color en el orden W, U, B, R, G y con la letra del color delante:
  `W - Lightning Bolt`. El color es el del sobre donde está la carta (las
  básicas salen con el color de su sobre).
- Nombres: primero el del idioma de la colección y detrás el inglés,
  `W - Relámpago — Lightning Bolt`. Con la colección en EN sale solo el inglés.
  Las cartas sin impresión en ese idioma salen solo en inglés.
- Dentro de cada color manda el nombre en el idioma de la colección
  (`localeCompare` con ese idioma); las que no tienen nombre localizado se
  ordenan por su nombre en inglés.
- Los nombres localizados salen de Scryfall (`printed_name`) con
  `fetchLocSet(idioma, set)`, no de una traducción automática. Si un set no tiene
  esa carta en el idioma, queda solo el nombre en inglés.
- Probado en el navegador: colección FDN, 65 nombres únicos, primeras líneas
  `W - Ángel de irrevocabilidad — Angel of Finality`, `W - Devout Decree`
  (sin nombre en español), `G - Alas rotas — Broken Wings`; con EN solo el inglés.
  Copiar desde la barra y desde la lista de guardadas dio «Lista copiada: 65
  nombres». Consola: solo los 404 conocidos.

## Guardados que fallan (11/12/2026) · a medias

`store.set` de `index.html` avisaba «No se pudo guardar en el navegador.» sin más
datos. Ahora:

- Si el almacén está lleno, `pruneStore` suelta lo que se puede volver a pedir
  (la caché de cartas vistas baja a las últimas 600, y se borran
  `cj2_netcache_v2`, `cj2_loc2` y `cj2_tok2`) y reintenta una vez. Así un guardado
  normal no falla por culpa de la caché.
- Si aun así falla, el aviso dice el nombre del error (p. ej.
  `(QuotaExceededError)`) y la consola deja `[store] no se pudo guardar` con el
  detalle. Con eso se puede saber la causa.

Probado en el navegador: `store.set`/`store.get` de un valor pequeño va bien; la
caché de este perfil son 2,8 MB y aun así se pudieron escribir 20 MB de prueba
(borrados después), así que aquí no es falta de espacio.

**Lo que salía de verdad (11/12/2026): «No se pudo guardar: Failed to fetch».**
Ese texto es el error de red del navegador, no un fallo del almacén. Salía al
cargar las cartas de un set (editor de colecciones y generador): si Scryfall no
respondía, el error acababa en el aviso de guardado. Arreglado:

- Las cartas del set se leen primero de `effectcraft/cache/SSSS.json` (la misma
  caché del desafío del día). Así el editor y el generador cargan sin conexión.
  Solo si falta el archivo se pide a Scryfall.
- Si no hay conexión, el aviso es «sin conexión con Scryfall. Revisa tu conexión
  y vuelve a intentarlo.», en tu idioma; ya no sale «Failed to fetch».
- Al guardar una colección, el aviso «Guardada» sale antes de recargar el set, y
  un fallo al cargar ya no se confunde con un fallo al guardar.

Probado en el navegador: WOE y THB cargan del archivo (THB sin ninguna petición
a Scryfall); con la red a Scryfall cortada a propósito, el editor y el generador
dicen el aviso nuevo en castellano.

## El panel de la campaña tapaba el tablero (11/12/2026)

`css/herald_daily.css`: el desafío del día ya se ocultaba al empezar la partida
(`#jugar.playing`), pero la campaña no. Ahora `#jugar.playing #jCampaign` también
se oculta: durante el duelo solo se ve la mesa. Probado con «Empezar campaña»
(WOE): la clase `playing` entra en `#jugar` y el panel queda en `display:none`
mientras sale el mulligan; «Reiniciar» devuelve la pantalla de preparación y el
panel vuelve.

Además, el aviso «No se pudo cargar la colección.» se borra cuando la colección
termina de cargar bien, para que no quede un error viejo en el panel.

## Desafío del día sin el archivo de la caché (11/12/2026)

`js/herald_daily.js`: si no se puede leer `effectcraft/cache/SSSS.json`, el set
se pide a Scryfall con la misma función de la página (`searchCards`, 3 páginas).
Así el desafío y la campaña funcionan cuando la carpeta de la caché no está
(página publicada sin ella, servidor caído o abierta como archivo). Si tampoco
hay conexión, el aviso dice qué archivo falta; el siguiente intento vuelve a
probar en vez de quedarse con el error.

Probado en el navegador con la lectura de la caché bloqueada: `dayData` de THB,
WOE, SNC y DMU sacó 100 cartas y un mazo de 40; «Jugar ese día» con
`HRLD-261207-RZCE` abrió el duelo DMU (negro + rojo contra verde + blanco) y el
mulligan. Con la caché y Scryfall bloqueados el aviso fue «No se pudo cargar:
falta effectcraft/cache/dmu.json y no hay conexión con Scryfall» y al soltar el
bloqueo el mismo intento ya cargó. `node --check` bien.

## Desafío del día (11/12/2026)

`js/herald_daily.js` y `css/herald_daily.css`, cargados al final de `index.html`.

- **Semilla de la fecha.** `herald-daily|AAAA-MM-DD` elige uno de los 16 sets de
  `effectcraft/cache` y reparte 100 cartas (20 por color, sin repetir nombre).
  Al publicar hay que subir también `effectcraft/cache` (25 MB); el service
  worker no lo guarda para no inflar la instalación.
- **Tú y el rival.** Cada uno juega 23 hechizos de dos colores de esa colección +
  17 tierras básicas; el rival lleva la otra pareja de colores. La partida sale
  de `startGame` en modo duelo, 20 vidas.
- **Código para compartir.** `HRLD-AAMMDD-XXXX`, con suma de control: otro día se
  abre con «Jugar ese día» o con `?daily=HRLD-…`.
- **Racha.** `localStorage` → `herald_daily_v1` (`results` por fecha, `best`).
  Solo cuenta la primera partida de cada fecha; el resultado se anota al
  terminar (`endGame`).

Probado en el navegador (1280 px, `http://127.0.0.1:8791/Herald/index.html`):

- Hoy 11/12/2026 la semilla da **ONE · Phyrexia: All Will Be One**. Panel con
  código `HRLD-261211-TND6`, racha 0.
- Colección de 100 cartas; mazo de 40 (23 hechizos + 17 tierras) para cada lado;
  heraldo «Solphim, Mayhem Dominus» contra «Drivnod, Carnage Dominus».
- «Jugar el desafío» abre la mesa a 20 vidas, 5 en mano, 32 en biblioteca (40 −
  heraldo − 5 − 2 tierras de mando) y el mulligan de 5. El panel se oculta
  mientras se juega.
- `endGame('you')` guarda `{"2026-12-11":"win"}` y la racha sube a 1; mejor 1.
- «Jugar ese día» con un código del 01/01/2026 carga **RNA · Ravnica
  Allegiance** (verde + azul contra negro + rojo) y también arranca.
- `?daily=HRLD-260101-A35Q` rellena el código y lleva a «Jugar», sin arrancar
  solo. Un código con suma de control falsa se rechaza.
- Consola: solo los 404 conocidos de Scryfall.
- Al pulsar «Reiniciar» con una partida viva sale un `confirm()` del motor: en
  esta prueba el diálogo dejó la pestaña esperando. No es un fallo del desafío;
  es el aviso «¿Reiniciar la partida?» que ya tenía el juego.
- Datos de prueba borrados: `herald_daily_v1` y `tcg_game_v1`.

## Campaña (idea 3) · primera versión jugable (11/12/2026)

`js/herald_campaign.js`, cargado después del desafío del día; panel en «Jugar»
(`#jCampaign`). Reutiliza las piezas de `herald_daily.js` (`helpers`): semilla,
colección de 100 cartas y constructor de mazos.

- **Tres capítulos.** La colección sale de la fecha en que se empieza y no
  cambia; tu mazo de 40 es el mismo en los tres. El rival usa las tres parejas
  de colores que sobran (una por capítulo), así que cada duelo es distinto.
- **Avance.** Ganar pasa al capítulo siguiente; perder repite el mismo. Se
  guarda en `localStorage` → `herald_campaign_v1` (`date`, `wins`) y se retoma al
  recargar. «Nueva campaña» pide confirmación si ya hay capítulos ganados.
- **Dificultad.** El rival va de menos a más sin tocar reglas ni vidas: el
  capítulo 1 juega sin raras ni míticas, el 2 sin míticas y el 3 con todo. Cada
  capítulo enseña su nivel y el heraldo del rival.
- **Botón.** «Empezar campaña» → «Continuar · capítulo N» → «Campaña terminada»
  (desactivado). El contador de la derecha marca de 3.
- **Medalla.** Al ganar los tres capítulos se guarda una medalla en
  `localStorage` → `herald_campaign_medals_v1` (fecha, set, colección y día),
  hasta 100. El panel enseña cuántas hay y la última.
- **Colección elegida (11/12/2026).** Un desplegable «Colección» en el panel
  deja jugar la campaña con una de las colecciones guardadas; si no eliges
  ninguna, sigue usando la del día. La colección se copia entera dentro del
  avance (`coll`), así los tres capítulos usan las mismas cartas aunque luego
  edites la colección. Tu mazo sale de los dos colores con más cartas de esa
  colección; el rival se arma con el mismo set, con la escalada de dificultad
  de siempre. La medalla apunta el set y el nombre de la colección usada.
  Cambiar de colección a mitad de campaña pide confirmación y reinicia el
  avance. Si la colección elegida desaparece, se vuelve a la del día y se avisa.

Probado en el navegador (1280 px, `http://127.0.0.1:8791/Herald/index.html`):

- Hoy 11/12/2026 toca **WOE · Wilds of Eldraine**: colección de 100 cartas, tu
  mazo verde + rojo de 40, rivales negro + blanco, negro + azul y blanco + azul.
- Pulsar «Empezar campaña» arranca el duelo (sale el mulligan «Mantener 5»).
- `endGame('you')` deja 1 de 3, el capítulo 1 en «ganado» y el 2 «en curso».
- Tras recargar sigue en el capítulo 2 y la línea de la colección mantiene set y
  colores. Con 3 de 3 el botón queda en «Campaña terminada».
- Rivales del día: capítulo 1 con 0 raras, capítulo 2 con 8 raras, capítulo 3
  con 7 raras y 1 mítica (WOE). Heraldo del rival 1 y 2: «Old Flitterfang»; del
  3: «Syr Ginger, the Meal Ender».
- `endGame('you')` en el capítulo 3 deja 3 de 3, el botón en «Campaña
  terminada» y la medalla «WOE · Wilds of Eldraine (2026-12-11)».
- Con la colección guardada «Colección FDN · 11/12/2026» elegida en el
  desplegable: 60 cartas jugables (sin tierras básicas), mazo azul + blanco de
  40 con Lyra Dawnbringer de heraldo, rivales BR, UB y RG. Al empezar sale el
  mulligan con cartas de esa colección (Mocking Sprite, Disenchant, Devout
  Decree). Con 3 de 3: medalla «FDN · Foundations · «Colección FDN ·
  11/12/2026» (2026-12-11)».
- Al elegir «Colección del día» vuelve a WOE · Wilds of Eldraine.
- La elección se mantiene al recargar y el desplegable marca la colección.
- `node --check` bien en `herald_campaign.js`, `herald_daily.js` y `sw.js`.
- Datos de prueba borrados: avance a 0 de 3 y medalla de prueba.

Medallas por set, hechas el 12/12/2026: la línea cuenta cuántas hay de cada set
(`FDN ×2, WOE ×1`). Falta para más adelante: medallas por racha. La colección
elegible (guardada o del día) ya está hecha.

## Ideas marcadas para hacer (11/12/2026)

Orden pedido por el jugador: **4, 3, 5, 6, 7 y 8**. La 1 (desafío del día) ya
está empezada y la 2 (juramento del heraldo) queda como estaba.

- [~] 3 · Campaña: una serie de partidas encadenadas con la misma colección.
  Primera versión jugable (3 capítulos) hecha y probada; ver arriba.
- [x] 4 · Mentor de reglas: explica en el momento por qué una jugada no es legal.
  Hecho el 11/12/2026: aviso con seis motivos, sin cortar clics; ver la
  sección de arriba.
- [x] 5 · Laboratorio de mazos: comparar dos mazos y ver sus diferencias.
  Hecho el 11/12/2026: botón «⇄ Comparar» en «Mis mazos», dos
desplegables y las diferencias (solo en A, solo en B, cantidad distinta,
en los dos) con el resumen de cada mazo. Ver la sección de abajo.
- [x] 6 · Rival con personalidad: la IA con estilo y comentarios propios.
  Hecho el 11/12/2026: cuatro rivales (agresiva, defensiva, tramposa y
codiciosa) con nombre, cartel al empezar y comentarios; ver la sección de
arriba.
- [x] 7 · Teatro de guerra: resumen visual del combate turno a turno.
  Hecho el 11/12/2026: panel con las filas del combate, el daño y las bajas,
  botón «⚔» e historial de los seis últimos; ver la sección de arriba.
- [x] 8 · Variantes con logros: retos opcionales y medallas por partida.
  Hecho el 11/12/2026: tres retos por partida, panel «🏅» y medallas
  guardadas; ver la sección de arriba.

Lista viva para el bucle de corrección. Se mide con una orden:

```
node tools/rules_gap.mjs          # tabla por mecánica: OK / HUECO
node tools/rules_gap.mjs --cards  # además, las cartas de cada hueco
```

`OK` no quiere decir «la palabra sale en el código»: cada mecánica tiene una
sonda (el trozo de código que la trata, como `window.DELIRIUM`). Si la sonda no
aparece, la fila es `HUECO`, aunque la palabra esté en la lista de costes de
`rules_core.js`. Esa lista fue la causa de los falsos OK del escáner viejo.

## Medida actual (11/12/2026)

4573 cartas en la caché de los 16 sets. 63 mecánicas con cartas, 63 con código,
0 sin código. Cartas afectadas por los huecos: **0**.

**No queda ningún hueco.** El bucle se para: todas las mecánicas de los 16 sets
tienen código.

## Huecos que quedan

Ninguno.

## Fuera de alcance (no son huecos de la lista, ya anotados)

- Pirexianos «Corrupted» (`js/rules_phyrexian.js`): la condición del
  veneno ya se mira, pero las habilidades activadas con «Activate only
  if an opponent has three or more poison counters» (Chittering
  Skitterling, Fleshless Gladiator, Sinew Dancer, The Seedcore) no se
  ofrecen porque el motor no tiene habilidades activadas por carta.
  Viral Spawning usa el flashback sin comprobar el veneno y Bring the
  Ending contrarresta también sin el veneno: el hechizo no está en la
  pila.

Estos casos necesitan la pila o el maná pagado en X, que el motor no guarda.
Están en `PLAN-REGLAS.md`:

- contadores con X (11 cartas)
- Syncopate con X real y Whirlwind Denial
- copias que eligen otro objetivo
- «activated ability» caso por caso (1.275 cartas)

## Hecho

- [x] Devoción (25)
- [x] For mirrodin!, Hideaway, Enlist, Casualty (38)
- [x] Survival, Compleated, «can't block», «loses all abilities»,
      «draw then discard», contadores al entrar (189)
- [x] «Unless pays», copias de hechizo, parpadeo (64)
- [x] Channel (23), Unearth (20), Prototype (18), Reconfigure (14)
- [x] Bargain (20), Impending (5)
- [x] **Delirium (20)** · 11/12/2026, `js/rules_delirium.js`
- [x] **«At random» (9)** · 11/12/2026, `js/rules_random.js`
- [x] **Contadores con nombre (7)** · 11/12/2026, `js/rules_counters.js`
      page (Tome of Legends, Mazemind Tome), wish (Wishclaw Talisman),
      divinity (Myojin of Night's Reach), fellowship (Banner of Kinship),
      revival (Nine-Lives Familiar), task (Heliod's Punishment)

Cada entrega deja su prueba en `tests/rules.mjs`. Estado actual: 370 en verde.

## Verificación en partida real (11/12/2026)

Primera partida jugada en el navegador con las 66 capas cargadas: colección
FDN generada en «Generador», mazo de 40 y heraldo Shivan Dragon contra la IA.
El piloto automático jugó 9 turnos: tierras, Tesoro, robo, descarte, combate,
muertes, búsqueda en la biblioteca y el heraldo atacando.

- `window.CTRN`, `window.RDM` y `window.DELIRIUM` están cargados.
- La consola no muestra errores de ningún `rules_*.js`. Solo hay 404 de
  Scryfall al pedir fichas en español (`t:taken lang:es`), que ya pasaba antes.
- La capa de contadores no se ve en esta partida: el mazo no trae ninguna de
  sus 7 cartas.

## Mecánicas en partida real (12/12/2026)

Partida montada en el navegador con el motor de verdad (`mkPlayer` + los
botones y ganchos de cada capa) y las cartas cargadas desde
`effectcraft/cache`. Banco: `tools/probe_mechanics.js`; se lanza en la consola
de la página y deja el resultado en `window.__mechResult`. 12 comprobaciones de
12 en verde (12/12/2026, después de los arreglos de abajo).

| Mecánica | Carta de prueba | Resultado |
| --- | --- | --- |
| Channel | Careful Cultivation | Bien: botón «⇢», 2 tierras giradas, la carta al cementerio y ficha «Humano Monje» 1/1 |
| Unearth | Combat Courier | Bien: vuelve con prisa y se exilia al cerrar el turno |
| Prototype | Combat Thresher | Bien: entra 1/1 blanco con valor de maná 3 y conserva sus tipos |
| Reconfigure | Lion Sash | Bien: se anexa, deja de ser criatura, y al soltarse vuelve a serlo |
| Ninjutsu | Moon-Circuit Hacker | Bien: el atacante vuelve a la mano y el ninja entra girado y atacando (el botón «忍» sale con el atacante elegido) |
| Mazmorra | — (venturar) | Bien: entra en «Lost Mine of Phandelver», pasa de sala y pinta «🗝» |
| Instantáneos de la IA | Cast Down | Bien: la IA responde a tu hechizo con su instantáneo |
| Dropkick Bomber | Dropkick Bomber + Gristle Glutton | Bien: el +1/+1 a otros Trasgos se aplica; el botón «{R}» sale, abre el selector de Trasgo, da volar hasta el final del turno y el Trasgo se sacrifica al hacer daño de combate |
| Blight | Gristle Glutton | Bien: la habilidad «{T}, Blight 1: …» cobra su coste (contador -1/-1) y después descarta y roba |
| Haphazard Bombardment | Haphazard Bombardment | Bien: entran los 4 contadores de mira y al cerrar el turno se destruye uno al azar |
| Blast Zone | Blast Zone | Bien: entra con 1 contador de carga, el botón «＋X» pone más (y gira la tierra) y la habilidad de {3} destruye los permanentes del valor de maná igual a la carga |

### Arreglado el 12/12/2026

1. **Nombres.** `rules_bombardment.js` ya no compara solo el nombre que se
   pinta: mira también el inglés de la carta (`card.name`). Con la mesa en
   español reconoce «Zona de explosión» y «Aplastamiento al azar».
2. **Contador de carga al sacrificar.** Nuevo gancho del motor
   `window.ABILITY_HOOKS` (en `useAbility`, antes de pagar y sacrificar). La
   capa guarda ahí la carga de Blast Zone. Si el gancho devuelve `false`, la
   habilidad no se activa.
3. **Blight de una habilidad activada.** El mismo gancho cobra su coste: la
   habilidad de Gristle Glutton pone el contador -1/-1 y, si no hay criatura
   que lo reciba, no se activa. El botón «＋X» de Blast Zone sigue pagando con
   su selector y gira la tierra.
4. **Objetivo de la IA.** `respond()` y `endStepCast()` pasan a `castAi` el id
   de una criatura (`pickTarget`): la mejor del rival, o la propia si el texto
   pide «you control». Con «nonlegendary» no elige legendarias.
5. **Botón «{R}» de Dropkick Bomber.** El motor rechazaba esa habilidad porque
   el texto no estaba en su lista de efectos; ahora «gains flying» sí lo está.
   El efecto solo se aplica al activar la habilidad, no al lanzar la carta
   (antes regalaba el volar), y el selector del motor (`window.RULES.picker`)
   ya se abre para elegir el Trasgo.
6. **Motor.** «Destroy target nonlegendary creature» (Cast Down) se resuelve:
   la búsqueda pedía «destroy target creature» exacto. Las habilidades con
   coste `{X}` ya no se ofrecen en el panel (el motor no lo cobra); Blast Zone
   usa su botón «＋X».

Queda probado con cartas puestas desde el banco, no en una partida larga
jugada a mano. El motor no comprueba «nonlegendary» al resolver: si solo hay
una criatura legendaria, Cast Down la destruye (la IA ya no la elige).

## Tutorial y botón «◆» probados a mano (11/12/2026)

- **El tutorial ya no bloquea.** El fondo `#hpTutShade` tenía el ratón activo
  (`pointer-events:auto`) y estaba por encima del tablero: cada clic caía en él.
  Ahora es `pointer-events:none`, el oscurecido baja de .74 a .34 y las teclas
  (flechas, Intro) solo se capturan cuando el foco está en la tarjeta del
  tutorial. Escape lo cierra y lo marca como visto.
- **El tutorial ya no para el turno.** `js/auto_phase.js` trataba `#hpTutCard`
  como ventana abierta y no dejaba correr el pase automático.
- **Comprobado en la partida:** con el tutorial abierto en el paso 1 de 8,
  `document.elementFromPoint` sobre «Ir a combate» devolvía el propio botón (no
  el fondo) y el clic pasó la fase a principal 2 y el turno al 2. También se
  jugó una tierra, se lanzó el Tomo y se pulsó «◆» con el tutorial abierto. Los
  8 pasos avanzan, el tutorial se cierra y deja `herald_tutorial_done=1`.
- **El botón «◆» funcionaba a medias:** la capa no traía CSS, así que la
  insignia caía bajo el arte de la carta y el clic no llegaba. Nueva hoja
  `css/rules_counters.css` (arriba a la derecha, `z-index:9`).
- **Prueba del botón:** mazo de prueba con 31 copias de Tome of Legends contra
  la IA de Llanuras. El Tomo entró con un page, la insignia «◆» apareció en tu
  turno, el selector mostró «{1}, {T}, remove a page counter — Draw a card.» y
  al elegirla el Tomo se giró, el page bajó a 0 y la mano pasó de 6 a 7 con la
  biblioteca de 31 a 30. Sin errores en la consola; solo los 404 de fichas en
  español de Scryfall que ya había.
- **Aviso «Partida guardada» arreglado:** tapaba «Mantener 5» y se comía el
  clic. Ahora `startGame` lo quita (una partida nueva borra el guardado), sube
  a `bottom:66px` y su `z-index` baja a 45, por debajo de las ventanas
  emergentes. Probado: con partida guardada el aviso sale al cargar, desaparece
  al empezar y «Mantener 5» recibe el clic y cierra el mulligan.
- **Fila de abajo ordenada:** sonido, «?», «Modo compacto» y «Solitario» van en
  una sola fila con huecos (14 / 56 / 96 / 226 px); la barra de deshacer sube a
  `bottom:60px` y ya no los tapa. En el lado derecho, el atajo de teclado sube a
  `bottom:58px` y deja libre la píldora del turno.
- **Comprobado a 1280, 1024 y 760 px** (alto 900, recarga completa en cada
  ancho, midiendo rectángulos y buscando cruces entre los elementos fijos):
  - Aviso de partida guardada: 383-888, 255-760 y 123-628 px de ancho, con su
    borde inferior a 66 px del fondo. No cruza la fila de abajo (852-886).
  - Partida en curso: fila a `bottom:14` (sonido 14, «?» 56, compacto
    96-217, solitario 226-296), barra de deshacer arriba en `bottom:60`
    (798-840) y atajo de teclado en `bottom:58` (816-842) sobre la píldora
    (851-884). Cero cruces en los tres anchos.
  - Con 760 px el solitario se va arriba a la izquierda (8,8), como ya hacía
    su media query, y el aviso sigue sin tocarlo.
- Ojo al medir: si se baja a 760 y se sube a 1024 sin recargar, el navegador
  oculto deja el solitario en `left:8` (regla de 760 aplicada de más). Con
  recarga limpia vuelve a 226. No es un fallo de la página.
- Para que los cambios lleguen, `sw.js` sube a `2026-12-11-6` y `index.html`
  cambia el `?v=` de `herald_polish.css`, `rules_counters.css`,
  `herald_tutorial.js` y `auto_phase.js`.

## Las 6 cartas de contadores, probadas (11/12/2026)

Partida de prueba en el navegador (1280 × 900, mazo de Llanuras) y las seis
cartas puestas en el campo por consola. Todas pasan:

| Carta | Entra con | Al activar |
| --- | --- | --- |
| Wishclaw Talisman | 3 wish | 3→2, gira, roba la mejor carta (mano 5→6, biblioteca 32→31) y el artefacto pasa a la IA |
| Myojin of Night's Reach | 1 divinity + indestructible | pierde el divinity y el indestructible; la IA descarta su mano (3 cartas) |
| Nine-Lives Familiar | 8 revival | muere, el disparo de muerte lo aparta y al final del turno vuelve girado con 7 revival |
| Banner of Kinship | 3 fellowship (Espíritu) | las tres criaturas Espíritu ganan +3/+3 |
| Heliod's Punishment | 4 task | gira la criatura encantada y baja a 3; con el último task se destruye el Aura |
| Mazemind Tome | 0 page | adivinar 1 deja page 1 y gira; robar deja page 2 y roba; con page 4 se exilia y ganas 4 vidas |

La insignia «◆» se probó con un clic real del ratón sobre el Mazemind: abre el
selector con las dos habilidades, la de robar sale desactivada sin los dos
manás, y al elegir «Scry 1» el Tomo se gira, sube a page 1 y abre el selector
de adivinar. Sin errores en la consola; solo los 404 de fichas en español.

Queda sin probar a mano lo de siempre: dos de estas cartas en la misma mesa
del jugador con la IA jugando de verdad.

## Las 6 cartas lanzadas con su maná (11/12/2026)

Segunda prueba: las seis se lanzan de la mano, pagando su coste, contra la IA.
Mazo de 40: dos copias de cada carta, 16 Pantanos y 12 Llanuras. Las cartas se
metieron en la colección desde la caché local (`effectcraft/cache`), porque la
sesión solo tenía cargado FDN; los lanzamientos, el maná y los disparos son los
del juego.

| Carta | Coste | Qué pasó |
| --- | --- | --- |
| Mazemind Tome | {2} | Se giran dos tierras. {T} + {2}: page sube a 2, la mano sube 1 y la carta se gira |
| Nine-Lives Familiar | {1}{B}{B} | Dos copias, 3 tierras cada una; entra con 8 revival |
| Wishclaw Talisman | {1}{B} | Espera en la pila; resuelve con 3 wish. La habilidad de {1}: wish 2, roba la mejor carta (salió Myojin), se gira y pasa al rival |
| Myojin of Night's Reach | {5}{B}{B}{B} | Se giran 8 tierras; entra con divinity e indestructible. La habilidad deja al rival con la mano vacía y 4 cartas en el cementerio |
| Banner of Kinship | {5} | 2 fellowship (cat); las dos Gatas ganan +2/+2 |
| Heliod's Punishment | {1}{W} | Primera vez: el Aura entró y se fue al cementerio sin anexarse. Segunda vez: se anexó al Myojin del rival |

### Qué cambia respecto a la prueba por consola

1. **El maná manda.** La insignia no sale hasta que se puede pagar: con 4
tierras libres el Myojin no se podía lanzar, y la opción «Draw a card» del
Mazemind salía desactivada sin {2}. El maná se paga de verdad (las tierras se
giran y el registro dice el coste).
2. **La fatiga de invocación frena la habilidad.** El huésped del Aura fue el
Myojin del rival, recién lanzado; `canActivate` la rechaza mientras tenga
`summoning`. En la prueba por consola el huésped era mío y no tenía fatiga.
3. **El Aura puede ir a una criatura del rival.** La prueba por consola siempre
la puse en mi campo. Fallo encontrado y arreglado: `hostOf` solo buscaba en tu
campo; ahora busca en los dos (`js/rules_counters.js`).
4. **La primera Aura se quedó sin huésped.** Entró y se fue al cementerio, sin
pedir destino. La segunda, en la misma partida, sí se anexó. No sé por qué; hay
que repetirlo.
5. **La página se bloqueó dos veces** al cerrar el turno con el Aura sobre el
Myojin del rival. Hubo que recargar. No sé el bucle que la cuelga; es lo más
urgente de esta prueba.
6. **Dato raro de la caché:** FDN da Wishclaw Talisman como {1}{B}; la carta de
papel cuesta {1}. Conviene revisarlo.

Checks tras el arreglo: `node --check js/rules_counters.js` bien y
`node tests/rules.mjs` en 353. `sw.js` sube a `2026-12-11-7` y
`rules_counters.js` a `?v=20261211b`.

## Cuelgue al cerrar el turno y Aura sin huésped (11/12/2026)

Reproducido y arreglado lo que se podía reproducir; el cuelgue exacto no.

1. **La primera Aura entraba sin anexarse y moría.** Causa: `checkDeaths` (el
   envoltorio de auras de `index.html`) enterraba toda Aura cuyo huésped no
   estuviera en el campo de **su dueño**. Un Aura sobre una criatura del rival
   (Castigo de Heliod, Pacifismo, cualquier «Enchant creature» hostil) moría en
   el acto. Ahora busca el huésped en los dos campos. Comprobado en el
   navegador: el Aura sigue en el campo tras `checkDeaths()` y varios repintados.
2. **El Aura se quedaba sin texto.** `losesAll` de `js/rules_more2.js` leía el
   texto del propio Aura: «Enchanted creature … loses all abilities» hacía que
   el Aura se quitara a sí misma el texto y las palabras clave en cada repintado
   (`perm.card` nuevo cada vez, huésped sin habilidades / con ellas alternando).
   Ahora esa frase se ignora cuando habla de la criatura encantada. Esto es lo
   que se sospecha que colgaba la página al cerrar el turno: el vaivén de
   tarjetas nuevas en cada repintado. Tras el arreglo no se ha vuelto a colgar.
3. **Elegir huésped antes de entrar.** `lib_gy.js` pasa el huésped elegido a
   `attachAura` (`window.__auraTargetId`), y `attachAura` lo respeta. Si el
   campo preferido está vacío (`auraHost`), usa el otro antes que dejar el Aura
   sin destino. El jugador ve la ventana «Elegir a quién va el aura» y la carta
   no entra hasta que elige; sin huéspedes legales se queda en la mano.

### Probado en el navegador (http://127.0.0.1:8791/Herald/index.html)

- Castigo de Heliod lanzado de la mano ({1}{W}) contra un Myojin del rival: se
  anexa, conserva su texto, el Myojin pierde las habilidades y «no puede
  atacar».
- Cerrar el turno dos veces con el Aura sobre el Myojin del rival: sin cuelgue.
  La IA jugó sus turnos y el Aura siguió anexada.
- La IA lanzó su propio Castigo de Heliod y se anexó a mi criatura.
- Con dos huéspedes posibles (mi criatura y la del rival) el juego pide elegir;
  la carta no salió de la mano hasta el clic y se anexó al huésped elegido.
- La habilidad ◆ del Aura con clic real: task 4 → 3 y el huésped girado.

Lo que **no** he podido reproducir: el bloqueo del punto 5 de la tabla anterior.
Con los arreglos de arriba la página responde en todas las pruebas. Si vuelve a
pasar, anotar en qué paso y con qué cartas.

Checks: `node --check` de `lib_gy.js`, `rules_more2.js` y `rules_counters.js`
bien; `node tests/rules.mjs` → 353 en verde. `sw.js` a `2026-12-11-8`,
`lib_gy.js?v=20261211a` y `rules_more2.js?v=20261211a`.

## Auras y encantamientos, revisión a fondo (11/12/2026)

Repaso de las 92 Auras de los 16 sets. Se arreglaron cinco cosas que hacían
que muchas Auras fueran un adorno:

1. **A quién se puede anexar.** El motor y `lib_gy.js` miraban el texto entero
   de la carta, no la línea «Enchant …». Así, un Aura «Enchant land» aceptaba
   una criatura porque el texto mencionaba «creature» en otro sitio (New
   Horizons, Grafted Growth) y «Enchant creature you control» se saltaba la
   restricción cuando el texto tenía «you control» por otro motivo (Blanchwood
   Armor, All That Glitters). Ahora se lee solo la línea «Enchant …» y admite
   artefacto, criatura, encantamiento, planeswalker, tierra, tierra básica,
   «permanent», «sin volar», «que controlas» y «de un oponente». Un Aura no se
   anexa a una criatura con hexproof del rival, y «Enchant player» ya no se
   pega a un permanente.
2. **«Enchanted creature doesn't untap during its controller's untap step»**
   no hacía nada: `untapAll` desengiraba todo. Ahora `auraLocksUntap` mira las
   Auras anexadas (de los dos campos) y el huésped se queda girado; el daño y
   el mareo de invocación sí se limpian. Cubre Capture Sphere, Charmed Sleep,
   Bitter Chill, Starlight Snare, Mesmerizing Dose, Sleep with the Fishes,
   Stay Hidden, Weakstone's Subjugation, Tamiyo's Compleation y Blossombind
   («can't become untapped»).
3. **«When this Aura enters, tap enchanted creature»** no se aplicaba: la
   criatura entraba sin girar. Ahora se gira al anexar.
4. **Los bonos con signo no existían.** `bonusOf` solo leía `+N/+N`: Dead
   Weight (-2/-2) no mataba nada, Mire's Grasp (-3/-3) tampoco, y Mogis's Favor
   (+2/-1) no daba nada. Ahora acepta `+N/+M`, `-N/-M` y signos mezclados.
5. **«… for each … you control».** Blanchwood Armor, All That Glitters,
   Ethereal Armor y Born to Drive cuentan los permanentes que correspondan y
   multiplican el bono. Se recalcula al repintar, así que sigue a las tierras
   que entran o salen.
6. **Bono contado dos veces.** La capa `aura-rules` sumaba su propio +N/+N
   aunque el motor ya lo hiciera (Blanchwood daba +3 en vez de +2). Ahora hay
   una marca (`window.__aurasOwnBonus`) y no se suma dos veces.

### Probado en el navegador (http://127.0.0.1:8791/Herald/index.html)

- Dead Weight sobre una 2/2: baja a 0/0, muere y el Aura va al cementerio con
  ella.
- Blanchwood Armor con dos Bosques: 2/2 → 4/4; al quitar un Bosque baja.
- Mogis's Favor sobre una 4/4: 6/3 (signos mezclados).
- Charmed Sleep: el huésped queda girado tras `untapAll` y el daño se limpia;
  otra criatura sin Aura sí se desengira.

### Clic real de lanzamiento (11/12/2026, segunda tanda)

Probado el clic de verdad en la mano con dos huéspedes. **Fallo encontrado:**
la carta entraba sin ventana. El clic humano no pasa por `playFromHand`: el
tablero lo ata a un `castFromHand` interno que se salta las capas cargadas
después, así que el envoltorio de Auras de `lib_gy.js` nunca veía el clic y el
motor elegía el huésped por su cuenta. Ahora `lib_gy.js` escucha el clic en
captura (solo Auras) y lanza su propio flujo; el resto de cartas sigue su
camino de siempre.

- Dead Weight en la mano, Three Tree Mascot (mía) y Gingerbrute (IA) en el
  campo: sale «Elegir a quién va el aura» con las dos criaturas; la carta sigue
  en la mano y el campo no cambia hasta el clic.
- Elegida mi criatura (Gleaming Barrier 0/4): el Aura se anexa a ella, queda
  0/2 y la criatura del rival no cambia.
- Elegida la criatura del rival (Diamond Mare 1/3): el Aura se anexa a ella,
  queda 0/1 y mi criatura sigue 0/4.
- El clic de la ventana se hizo con `element.click()` sobre el botón: la
  entrada real de Playwright no llegaba a la página en este panel (los eventos
de ratón por coordenadas no disparaban ningún clic). El manejador es el mismo
que usa el jugador.

Lo que sigue sin verse con ratón real: el clic por coordenadas en el panel del
navegador.

### P/T base desde un Aura (11/12/2026, tercera tanda)

`js/rules_auras_pt.js` (nuevo): las Auras que dicen «base power and toughness
N/M» ya cambian el tamaño del huésped. Se leen Frogify, Deep Freeze, Witness
Protection, Kasmina's Transmutation, Ichthyomorphosis, Noggle the Mind, Unable
to Scream, Kenrith's Transformation y Mightstone's Animation. `pwOf`/`thOf`
son `const`, así que el cambio entra como delta en `bonusOf` (`set - pow`):
queda `set + pump + contadores`, el orden de capas. Funciona en los dos
campos y se deshace al quitar el Aura. Aproximación: no cambia tipos, colores
ni nombres (Frog, Wall, Citizen, «named Legitimate Businessperson»).

Probado en el navegador: Frogify sobre una 3/3 → 1/1; Deep Freeze sobre una
4/4 del rival → 0/4. 6 pruebas nuevas; 370 en verde.

### Lo que queda fuera (Auras de estos sets que aún no hacen su efecto)

- **Hecho el 20/12/2026** (`js/rules_continuous.js`): cambiar tipos y subtipos
  (Imprisoned in the Moon, One with the Stars, Song of the Dryads, Minimus
  Containment, Sugar Coat, Frogify, Deep Freeze, Vehicle → criatura) y robar el
  permanente encantado (Confiscate, In Bolas's Clutches, Duskmourn's Domination,
  Lay Claim, Control Magic…).
- **Hecho el 20/12/2026** (`js/rules_continuous.js` v4): ahora también cambian
  los colores y el nombre impreso en las Auras de P/T (Witness Protection →
  verde/blanco y «Legitimate Businessperson», Noggle the Mind → incoloro,
  Frogify → azul, Deep Freeze → azul, etc.).
- **Hecho el 20/12/2026**: disparos de Aura extendidos a bounce, destierro y
  sacrificio además de muerte (`auraLeaves` en la capa continua, llamada desde
  los caminos de rebote y destierro de `applySpell`). Sacrificio ya cubierto
  por `diesTrigger`.
- **Intentado el 20/12/2026** (`js/rules_continuous.js` v2): disparos al morir
  el huésped o al irse el Aura (Angelic Destiny, Demonic Vigor, Minion's
  Return, Mantle of the Wolf, Ordeal of Nylea, Most Wanted, Sticky Fingers,
  Bitter Chill, Gift of Wrath) envolviendo `diesTrigger`. Cubre solo la muerte
  (no bounce/destierro/sacrificio por otras vías) y no está probado en partida
  real.
- «Enchanted creature's activated abilities can't be activated» ya lo cubre
  `losesAll` de `rules_more2.js`, pero solo junto a «loses all abilities»;
  Demotion y Prison Sentence lo dicen por separado.

Checks: `node tests/rules.mjs` → 364 en verde (11 pruebas nuevas de Auras);
`node --check js/lib_gy.js` bien. `sw.js` a `2026-12-11-10` y
`lib_gy.js?v=20261211c`.

## Banco de mazos: la victoria iba al que perdía (arreglado el 12/12/2026)

`playGame` (`js/battle_test.js`) daba el punto al jugador que se quedaba a 0
vidas. Toda la tabla del panel salía invertida, y de ahí la impresión de que el
azul dominaba: en DOM, WU al 68 % era en realidad 32 %, y BG al 23 % era 72 %.
Ya gana el que queda vivo; las medidas nuevas están en `CAMBIOS.md`.

Resuelto el 21/12/2026: los resultados viejos de `heraldo:battle:v2` se borran
solos al cargar el panel. El registro nuevo usa `heraldo:battle:v3`.

## Verificado en navegador (20/12/2026)

- Energía en el panel: `manaSummary` muestra «⚡ N» cuando hay contadores.
- Auras de control (Confiscate): el huésped pasa al controlador del Aura y
  vuelve al dueño original al salir.
- Disparos de Aura al morir, bounce y destierro: el Aura sale del campo y va
  al cementerio sin crash.
- Witness Protection: el huésped queda «Legitimate Businessperson» verde/blanco.
- Angelic Destiny: el huésped gana el subtipo Angel.
