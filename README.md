# Heraldo

Página única del formato **Heraldo** (Herald / Héraut): documento maestro, generador de sobres y
tablero de juego, todo en la misma página.

## Cómo abrirla

- **Servida** (recomendado, las colecciones guardadas necesitan un origen):
  `python -m http.server 8000 --bind 127.0.0.1` dentro de esta carpeta y abrir
  <http://127.0.0.1:8000/>.
- **Doble clic** en `index.html`: el juego abre y se puede jugar; el almacenamiento de Chromium en
  `file://` es frágil, así que lo guardado puede perderse.

Los sobres y las cartas se piden a la API pública de Scryfall, así que hace falta conexión para
generar mazos nuevos.

## Qué hay aquí

| archivo | qué es |
|---|---|
| `index.html` | el tablero unificado, ya en modo Heraldo y sin enlaces a otros formatos (la URL va sin `?format=`) |
| `js/` | los scripts que ese HTML carga (motor, capas de mesa y reglas, capas del Heraldo) |
| `css/` | las hojas de estilo de esas capas |
| `img/` | el arte de la portada y los fondos que usa la mesa |
| `data/` | el documento maestro en ES/EN/FR (`herald_doc.js`) y los datos locales que se cargan |

Nada de esta carpeta enlaza a otras páginas del proyecto: se puede publicar sola.
