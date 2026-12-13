# Banco de partidas en la fase de diseño de mazos

Estado: **hecho**. El banco vive en la pantalla de diseño (pestaña **Mazos**), no en Jugar.

## 1 · Cómo funciona ahora

- Botón **«▶ Probar mazo»** en la barra superior del editor, al lado de Guardar.
- Panel plegable debajo del análisis del sobre (`#ccTestHost`, dentro de `#sobres`).
- Al pulsar **Calcular** se juegan **las 10 parejas de color a la vez** con la colección
  abierta, con los cambios **sin guardar**. No hay que elegir mazo.
- La elección de heraldo se guarda entre visitas (`heraldo:battle:heralds`). Si la carta ya no
  está en la colección, esa pareja vuelve a automático.
- Cada pareja lleva su heraldo. En «Heraldo por pareja» se elige, pareja a pareja:
  **automático** (la mejor criatura: `pickHerald()`), **al azar** (se elige una vez y se
  queda) o **una criatura concreta** de esa pareja. Por defecto, automático.
- El heraldo es **solo una criatura**: una tierra nunca vale. Si una pareja no tiene
  ninguna criatura, no se prueba; el panel lo dice y nombra las parejas.
- El rival de cada partida es una **pareja al azar de otra colección guardada**. Si no hay
  otra colección, se usan otras parejas de esta misma.
- Partidas por pareja: **10** por defecto (máximo 50). Una tanda completa son
  10 mazos × 10 = 100 partidas.
- Se alterna el asiento. Tope por partida: 40 turnos y 15 s; si se atasca, se descarta.
- Hay **Cancelar**: corta al terminar el turno en curso y guarda lo jugado.

## 2 · La página no se bloquea, y va rápido

Cede el hilo solo cuando se han gastado **12 ms** de trabajo (`breathe()`): la página
responde y no se pierde un turno de reloj en cada turno de juego.

Con la pestaña oculta, el navegador frena `setTimeout` a 1 s por llamada y una tanda
tardaba minutos. En ese caso se usa un `MessageChannel`, que no se frena.

Medido (pestaña en segundo plano, el caso peor): **30 partidas en 0,94 s** (31 ms por
partida). Antes de este cambio, 30 partidas tardaban unos 8 s, y con la pestaña oculta
podían pasar de un minuto. 100 partidas deberían salir en unos 3 s.

Cada partida tiene un tope de **3 s**. Una partida normal dura 30-80 ms, pero con
tableros grandes o muchas idas y venidas el motor puede tardar mucho más: antes esas
partidas podían llegar a 15 s cada una. Ahora se cortan en seco y no se guardan; el
panel dice cuántas se descartaron y cuánto duró la más lenta. Así una tanda no se queda
colgada en una sola partida.

## 3 · De dónde salen las cartas

`cap_coll.js` expone lo que se está editando:

```js
__capColl.current()  // { name, set, idx, packs:{W,U,B,R,G}, dirty }
__capColl.list()     // todas las colecciones guardadas, con sus packs por color
```

`current()` lee **memoria**, así que incluye cartas añadidas o quitadas sin guardar.
`js/herald_editor.js` coloca el botón en la barra y mueve `#ccTestHost` debajo del análisis.

## 4 · Resultados y validez

- Firma de la colección: `c1:<hash>` sobre set + los cinco sobres (nombres ordenados por color).
- Se guarda en `localStorage['heraldo:battle:v2']` con filas por pareja.
- Cada tanda se **suma** a lo anterior. Se guarda por pareja, así que si se cierra el
  navegador lo jugado queda.
- Si cambias una carta de cualquier color, la firma cambia: el panel avisa
  «La colección cambió desde la última prueba», ofrece «Ver el anterior» y, al calcular,
  guarda ese resultado como **antes/ahora**.
- «Borrar» limpia el registro de esta colección.
- Límite: 40 colecciones guardadas; se tira la más vieja.

## 5 · Qué enseña

Cabecera: partidas, winrate, turnos, mano mala, errores, tandas.

Por pareja (10 filas): partidas, victorias, winrate, turnos, turno del primer heraldo
(«nunca» si no se lanzó), tierras jugadas en los turnos 1-5 y errores.

Antes/ahora: winrate, turnos y mano mala, con el cambio en cada número. Cambia también
si cambias un heraldo, porque el heraldo entra en la firma.

## 6 · Cómo leer los números

- Mide **el motor**, no la mesa real: la defensa bloquea con `aiBlocks`, los dos asientos
  usan la misma IA, y faltan costes X, lanzar desde el cementerio y el reparto de daño a
  planeswalkers (fase 2 de `PLAN-REGLAS.md`). Sirve para comparar versiones de la misma
  colección, no como porcentaje real.
- «Mano mala» = manos con menos de 2 tierras o más de 5 después del mulligan. Un sobre de
  8 tierras en 40 cartas da un valor alto por matemática (P(≤1 tierra en 5 cartas) ≈ 74 %),
  no por un fallo. Compara entre versiones.
- El rival «aleatorio de otras colecciones» mezcla sets: el resultado es una media contra
  el campo, no contra un mazo concreto.

## 7 · Ficheros tocados

| Fichero | Qué |
|---|---|
| `js/battle_test.js` | Banco completo: partida simulada, las 10 parejas, registro, panel |
| `js/cap_coll.js` | `__capColl.current()` / `list()`, hueco `#ccTestHost`, textos |
| `js/herald_editor.js` | Botón en la barra y sitio del panel bajo el análisis |
| `js/cap_setup.js` | `__capSetup.decks()` (mazos de 40 guardados), por si se usan |
| `index.html` | Versiones de script |
| `CAMBIOS.md` | Registro de cambios |

## 8 · Límites de una partida

- 40 turnos como máximo.
- 3 s de reloj como máximo. Si se pasa, la partida no cuenta.
- La victoria por vida se decide entre turnos; por eso hay partidas que acaban en 3 s y
otras que llegan al tope.

## 9 · Pendiente / ideas

- Probar contra un mazo de 40 concreto (ya hay datos; falta el selector).
- Repetir solo una pareja cuando el resto ya tiene datos suficientes.
