# Heraldo — paquete para revisión por otra IA

Este zip contiene el código de la web. Sirve para revisarlo y corregirlo.
Falta `img/` e `icons/` (solo son imágenes): el código las usa, pero no hacen
falta para leer ni editar la lógica.

## Qué es

Una sola página (`index.html`) que hace tres cosas:

1. Muestra el documento del formato Heraldo.
2. Genera sobres y mazos.
3. Juega partidas contra la máquina, con campaña, desafío diario y horda.

No hay servidor ni base de datos. Todo va en el navegador.

## Cómo abrirlo

```
python -m http.server 8000 --bind 127.0.0.1
```

Y abrir <http://127.0.0.1:8000/>.

Las cartas se piden a la API pública de Scryfall. Para generar mazos nuevos
hace falta conexión. Lo ya guardado en el navegador funciona sin red.

## Qué hay en cada carpeta

| ruta | qué es |
|---|---|
| `index.html` | la página entera: marcado, estilos propios, motor de juego y reglas base (1,3 MB) |
| `js/` | los módulos que carga el HTML: motor, mesa, reglas por set, y las capas del Heraldo (campaña, diario, horda, generador, galería, historial…) |
| `css/` | las hojas de estilo |
| `data/` | el documento maestro en ES/EN/FR y los datos locales |
| `tests/rules.mjs` | pruebas de reglas: `node tests/rules.mjs` |
| `tools/` | scripts de análisis para revisar cartas y mecánicas; no se cargan en la página |
| `sw.js` | service worker con la lista de archivos en caché |
| `CAMBIOS.md` | historial de cambios, lo más nuevo arriba |

## Reglas del proyecto

- **Sin backend.** Solo `localStorage`, el hash de la URL y JSON estáticos.
- **Tres idiomas: ES, EN y FR.** Los textos van en un diccionario `TX` por
  idioma dentro de cada módulo, o en `I18N` con `data-i18n` en el HTML.
  `setLang()` cambia el idioma y dispara el evento `langchange`; cada módulo
  escucha ese evento y se vuelve a pintar.
- **Caché.** Si tocas un archivo de `js/`, sube el `?v=` de su etiqueta en
  `index.html` y la `VERSION` de `sw.js`. Si no, el navegador sirve el viejo.
- **Pruebas.** `node tests/rules.mjs` tiene que quedar en verde.
- **Comprobación de sintaxis.** `node --check js/archivo.js`.

## Por dónde empezar

- El motor de juego y las reglas base están en `index.html`, en funciones
  sueltas (`playFromHand`, `renderBoard`, `endGame`, `mkPlayer`…).
- Las reglas por mecánica están repartidas en `js/rules_*.js`.
- Las capas del Heraldo son `js/herald_*.js` y `js/cap_*.js`.
- La campaña, que es lo último que se tocó, está en `js/herald_campaign.js`.
- Las reglas de cartas monocolor añadidas el 17/12/2026 están en `js/rules_mono.js`
  (envuelve `applySpell`, `untapAll`, `endTurn`, `finishAiTurn`). Pruebas:
  `node tests/rules_mono.mjs` y `python3 tools/mono_check.py` (necesita Playwright).
  Pendiente por familias: `INFORME-MONO.md`.
- Habilidades perennes y acciones de palabra clave: `js/rules_evergreen.js` (bloqueos legales, Fight, Equipar).
  Auditoría: `python3 tools/evergreen_check.py`; pruebas de Node: `node tests/rules_evergreen.mjs`.
- Tarea en bucle de reglas de Forge (sets 2015 → hoy, primero los 12 sets de
  War of the Worlds): `TAREA-FORGE.md`. Se mide con `node tools/forge_gap.mjs`,
  que usa `tools/forge_keywords.json` (copia de `Keyword.java` de Card-Forge/forge).
