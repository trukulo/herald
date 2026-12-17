# Estudio del generador de sobres

Cómo elige cartas Heraldo y qué se midió. Fecha: 13/12/2026.

## Qué problema resuelve

Un sobre de 20 cartas tiene 8 tierras básicas y 12 cartas de verdad. Un sobre bueno
no es el de las 12 cartas más caras: es el que te deja jugar. Para eso hacen falta
criaturas baratas, un quitador, una fuente de valor, dos candidatas a heraldo y una
curva que no se atasque. El generador antiguo ordenaba por rareza, cuerpo y tres
huecos fijos; no miraba la sinergia ni el conjunto de lo ya elegido.

## Modelo de puntuación (`js/pack_ai.js`)

Cada carta recibe tres notas.

**Valor (0-10).** Parte de 4,4.
- Criatura: cuerpo esperado 2 × coste + 1. Cada punto de diferencia suma o resta 0,42
  (tope −2,2 / +2,4). Cada palabra clave suma 0,42 (tope 2). Defensor resta 0,8; una
  criatura de 7+ con cuerpo menor que 9 resta 0,9; un 2/2 o mejor por 2 o menos suma 0,5.
- Hechizo: barrido +1,6; quitador +1,3; valor (robar, fichas, contadores) +0,8;
  rampa +0,4; Aura −1,0; coste X −0,4; coste 6+ −0,5.
- Rareza: infrecuente +0,2, rara +0,5, mítica +0,7.

**Sinergia (−2 a 6).** Compara la carta con lo que ya hay en el sobre:
- Misma palabra clave de evasión o combate que dos o más de tus criaturas: +0,45 cada una.
- Mismo tema (fichas, sacrificio, cementerio, contadores, hechizos, artefactos, vida): +0,7
  si ya tienes dos o más cartas de ese tema.
- Hueco de función: quitador cuando no tienes ninguno +1,4 (y −0,6 si ya tienes 3);
  fuente de valor cuando no tienes +0,8; truco de combate con dos ya −0,3.
- Hueco de curva: criatura en una banda con menos de lo pedido +0,9; banda ya llena −0,7.

**Peso de función.** Suma extra para el hueco de curva (+1,1), para el primer quitador
(+1,6), la primera fuente de valor (+0,9) y la segunda candidata a heraldo (+0,7).

Nota final = valor × 1,0 + sinergia × 1,35 + peso de función.

## Cómo monta el sobre

1. Un quitador si no hay ninguno.
2. Una fuente de valor si no hay ninguna.
3. Curva de criaturas 3 / 3 / 2 (coste ≤2, 3-4, 5+). Son 8 criaturas.
4. Criaturas hasta 8 y hechizos hasta 4.
5. Dos candidatas a heraldo (criatura de coste 3+ con habilidad): se cambia la criatura
   más floja que no lo sea.
6. Topes: 2 raras o míticas por sobre, 1 mítica, 1 Aura, 1 Equipo, 1 Defensor. Sin repetidas.

La elección no es determinista: se sortea entre las cuatro mejores con pesos 1 / 0,55 /
0,3 / 0,15. Dos sobres del mismo set salen distintos, pero siempre dentro del criterio.
Con una semilla fija (`buildPack(cards, {seed})`) el resultado se repite, que es lo que
usan las pruebas.

## Números

60 sobres por color y set, 5 sets (FDN, DOM, GRN, NEO, STX), 300 sobres por set.
Comparado con 12 cartas al azar del mismo pool.

| Set | Quitador | Valor | 2+ heraldos | Sinergia | Valor medio de carta | Curva ≤2 / 3-4 / 5+ |
|---|---|---|---|---|---|---|
| FDN nuevo | 100 % | 100 % | 100 % | 1,03 | 5,17 | 3 / 3 / 2 |
| FDN azar | 75 % | 93 % | 89 % | 0,70 | 4,55 | 2,40 / 3,31 / 1,85 |
| DOM nuevo | 100 % | 100 % | 100 % | 0,91 | 4,98 | 3 / 2,99 / 2,01 |
| DOM azar | 92 % | 84 % | 82 % | 0,67 | 4,56 | 1,82 / 3,14 / 1,94 |
| GRN nuevo | 100 % | 100 % | 100 % | 1,01 | 4,91 | 3 / 3 / 2 |
| GRN azar | 90 % | 90 % | 85 % | 0,72 | 4,58 | 2,57 / 2,71 / 1,60 |
| NEO nuevo | 100 % | 100 % | 100 % | 1,03 | 4,88 | 3 / 3 / 2 |
| NEO azar | 77 % | 88 % | 93 % | 0,77 | 4,53 | 2,86 / 3,07 / 1,23 |
| STX nuevo | 100 % | 100 % | 100 % | 1,00 | 4,83 | 3,20 / 3,20 / 1,60 |
| STX azar | 90 % | 98 % | 71 % | 0,67 | 4,78 | 2,20 / 2,98 / 0,76 |

Lectura:
- Un sobre al azar falla el quitador en 1 de cada 10 y las dos candidatas a heraldo en 1 de
  cada 5. El generador no falla nunca en los cinco sets medidos.
- La sinergia media sube de 0,67-0,77 a 0,91-1,03 (un 32-50 % más).
- El valor medio por carta sube entre 0,05 (STX) y 0,62 (FDN). No se busca la carta más
  cara: se busca la mejor para el hueco. Por eso el salto es pequeño y la curva no.
- Ningún sobre lleva repetidas.

## La mejor carta para un sobre

`pickBest(cards, list)` devuelve la carta de mayor nota que queda y hasta cuatro motivos,
escritos en el idioma de la web:

- «Es la de más valor de lo que queda (5,9/10): 5/5 · volar, vínculo vital, dañar primero.»
- «Te falta un quitador: no tienes ninguno.»
- «Rellena tu hueco de coste 5 o más (tienes 0, van 2).»
- «Encaja con tus 2 cartas de ganar vida.»
- «Candidata a heraldo: criatura de coste 5 con habilidad.»

El panel sale debajo del análisis del sobre, en el editor de colecciones, y el botón
«Añadir» mete la carta como cualquier otra.

## Límites

- El valor se calcula solo con el texto y las palabras clave: no entiende combinaciones
  raras entre dos cartas ni el ritmo real de una partida.
- Los temas se detectan con expresiones sobre el texto en inglés. Una carta con una frase
  poco común puede quedar fuera de su tema.
- Las bandas de curva son fijas (3 / 3 / 2). Un set con criaturas caras muy buenas puede
  pedir otra cosa; el tope de raras y la sinergia lo compensan en parte.
- No se mide contra partidas reales. La siguiente mejora sería comparar la tasa de victoria
  de mazos hechos con el generador y con sobres al azar en el banco de pruebas
  (`js/battle_test.js`).
