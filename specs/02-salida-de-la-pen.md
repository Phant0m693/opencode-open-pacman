# SPEC 02 — Salida de la pen y bloqueo de reentrada

> **Status:** Approved
> **Depends on:** SPEC 01
> **Date:** 2026-12-21
> **Objective:** Hacer que los cuatro fantasmas salgan de la pen por la puerta siguiendo la ruta más corta a una celda exterior y que, una vez fuera, no puedan volver a entrar.

## Alcance

**In:**

- Definir en `src/js/maze.js` la celda de salida `PEN_EXIT = { x: 13, y: 11 }`, justo encima de la puerta, y exponerla como `window.PEN_EXIT`.
- Añadir el campo booleano `exitedPen` a cada fantasma de `game.ghosts`, inicializado en `false` por `createGame()` y reiniciado en `resetPositions()`.
- Mientras `exitedPen` sea `false`, ignorar el rol del fantasma y elegir en cada celda alineada la primera dirección de `ghostChoices` que minimiza la distancia BFS a `PEN_EXIT`, envolviendo el túnel en `TUNNEL_ROW`.
- Marcar `exitedPen = true` la primera vez que el fantasma está en una celda alineada con `y <= 11`, es decir, cuando ya ha cruzado la puerta hacia la fila 11.
- Tratar la puerta (tile `3`, fila 12, columnas 13 y 14) como muro para un fantasma con `exitedPen: true`; mientras `exitedPen` sea `false`, la puerta sigue siendo transitable para que pueda salir.
- Mantener la puerta como muro para Pac-Man en todos los casos.
- Conservar exactamente el comportamiento de rol de SPEC 01 una vez fuera de la pen: BFS para `aggressive`, distancia Manhattan a los objetivos de `ambusher` y `flanker`, y elección aleatoria para `random`.
- Conservar la salida simultánea de los cuatro fantasmas sin temporizadores y la velocidad `GHOST_SPEED = 0.1` celdas/frame.
- Conservar las reglas actuales de vidas, colisiones, puntuación, victoria, derrota y reinicio.

**Fuera de alcance (para futuras specs):**

- Salida escalonada de la pen con retrasos o temporizadores por fantasma.
- Fantasmas en estado de ojos que vuelven a la pen.
- Colisiones o separación entre fantasmas mientras salen por la misma puerta.
- BFS para `ambusher` o `flanker` fuera de la pen.
- Power pellets, modo asustado, comer fantasmas o modos clásicos con temporizadores.
- Cambios al laberinto, velocidades, puntuación, vidas, controles, pantallas, estilos o carga de scripts.
- Pruebas automatizadas (el repositorio no tiene framework de pruebas ni build).

## Modelo de datos

Esta feature añade una constante de geometría y un campo de estado por fantasma. No añade persistencia.

```js
// src/js/maze.js — celda de salida, encima de la puerta
const PEN_EXIT = { x: 13, y: 11 };

// src/js/game.js — cada fantasma en game.ghosts
{
  x: 13,
  y: 14,
  dir: 'up',
  speed: GHOST_SPEED,
  kind: 'ambusher',
  exitedPen: false,
}

// src/js/game.js — parámetro de puerta en las funciones de movimiento
isWall( grid, x, y, actor, doorOpen )
canMove( grid, x, y, dir, actor, doorOpen )
ghostChoices( grid, g, doorOpen )
bfsFirstStep( grid, from, target, choices, doorOpen )
```

Convenciones:

- Zona de spawn: filas 13 a 15 con columnas 11 a 16 (interior de la pen) más la fila 12 con columnas 13 y 14 (puerta, tile `3`).
- `PEN_EXIT` está en la fila 11, columna 13. Ambas celdas de la puerta conectan con la fila 11, así que la ruta BFS es válida para cualquier fantasma de la pen.
- `doorOpen` vale `false` por defecto: con `doorOpen` falso, `isWall` trata el tile `3` como muro para `'ghost'`. Para `'pacman'` el tile `3` es siempre muro, independientemente de `doorOpen`.
- `exitedPen` empieza en `false`, pasa a `true` en la primera celda alineada con `y <= 11` y no vuelve a cambiar salvo en `resetPositions()` o `createGame()`.
- `exitedPen` sustituye la convención de SPEC 01 de que el fantasma no tenía campos nuevos además de `{ x, y, dir, speed, kind }`.

## Plan de implementación

1. **Añadir la celda de salida y el estado `exitedPen`.** En `src/js/maze.js`, definir `PEN_EXIT = { x: 13, y: 11 }` y exportarlo con `window.PEN_EXIT = PEN_EXIT`. En `src/js/game.js`, añadir `exitedPen: false` a cada fantasma creado en `createGame()` y reiniciarlo a `false` en `resetPositions()`. Prueba manual: abrir `src/index.html`, iniciar una partida, perder una vida y reiniciar; la partida sigue funcionando como antes y la consola no muestra errores.

2. **Sacar de la pen a todos los fantasmas con BFS a `PEN_EXIT`.** En `src/js/game.js`, en `moveGhost`, después de redondear la posición cuando el fantasma está alineado, marcar `g.exitedPen = true` si `!g.exitedPen && g.y <= 11`. En `decideGhost`, si `!g.exitedPen`, calcular `const choices = ghostChoices( grid, g )`, asignar `g.dir = bfsFirstStep( grid, from, PEN_EXIT, choices )` y salir de la función antes de las ramas de rol. Prueba manual: iniciar y comprobar que rosa, cian y naranja salen de la pen por la puerta sin quedarse atascados, que el rojo también sale y que cada fantasma retoma su rol fuera de la pen; en este paso todavía pueden volver a entrar.

3. **Bloquear la puerta a los fantasmas que ya salieron.** En `src/js/game.js`, añadir el parámetro `doorOpen` a `isWall`, `canMove`, `ghostChoices` y `bfsFirstStep`; con `doorOpen` falso, `isWall` trata el tile `3` como muro para `'ghost'`. En `moveGhost` y `decideGhost`, pasar `!g.exitedPen` como `doorOpen` a `ghostChoices`, `canMove` y `bfsFirstStep`; la rama de salida de `decideGhost` usa `doorOpen = true` y las ramas de rol usan `doorOpen = false`. Prueba manual: jugar y comprobar que los cuatro salen de la pen, que ninguno vuelve a cruzar la puerta ni a las celdas interiores, que el rojo persigue igual que en SPEC 01 y que Pac-Man sigue sin poder cruzar la puerta; perder una vida y reiniciar para comprobar que los cuatro vuelven a salir.

## Criterios de aceptación

- [ ] Al iniciar una partida nueva, los cuatro fantasmas aparecen en la pen en las celdas de `GHOST_STARTS` y tienen `exitedPen: false`.
- [ ] En los primeros 100 frames de `update` desde el inicio, los cuatro fantasmas alcanzan una posición con `y <= 11`, es decir, salen de la pen, y `exitedPen` pasa a `true` en los cuatro.
- [ ] Mientras `exitedPen` es `false`, cada fantasma elige en cada celda alineada la primera dirección permitida que minimiza la distancia BFS a `PEN_EXIT`, sin usar la lógica de su rol.
- [ ] Los cuatro fantasmas salen de la pen cruzando la puerta (tile `3`, fila 12, columnas 13 o 14) y nunca atraviesan muros (tile `1`).
- [ ] Un fantasma con `exitedPen: true` no puede entrar en una celda con tile `3`: `canMove( ..., 'ghost', false )`, `ghostChoices( ..., false )` y `bfsFirstStep( ..., false )` la consideran muro.
- [ ] Ningún fantasma con `exitedPen: true` vuelve a las celdas interiores de la pen (filas 13 a 15, columnas 11 a 16) ni a la puerta.
- [ ] Fuera de la pen, `aggressive` sigue usando BFS a la celda actual de Pac-Man con la puerta bloqueada, `ambusher` y `flanker` mantienen sus objetivos y la distancia Manhattan de SPEC 01, y `random` sigue eligiendo al azar entre las direcciones permitidas.
- [ ] Pac-Man sigue sin poder cruzar la puerta (tile `3`).
- [ ] Al perder una vida, `resetPositions` devuelve posiciones y direcciones iniciales y pone `exitedPen: false` en los cuatro fantasmas; los cuatro vuelven a salir de la pen en los 100 frames siguientes.
- [ ] Al pulsar Reiniciar, `createGame()` crea cuatro fantasmas con `exitedPen: false` y la partida se comporta igual que al inicio.
- [ ] Se mantienen `PACMAN_SPEED = 0.125` y `GHOST_SPEED = 0.1`, sin temporizadores ni retrasos de salida.
- [ ] Se mantienen las reglas existentes: 3 vidas, pérdida de vida con colisión a menos de 0.5 celdas, 10 puntos por dot, victoria al agotar los dots y derrota al quedarse sin vidas.
- [ ] La consola del navegador no muestra errores al cargar, jugar, salir de la pen, perder una vida y reiniciar.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas.

## Decisiones

- **Sí:** ruta de salida fija con BFS a `PEN_EXIT` mientras `exitedPen` es `false`, ignorando el rol. Evita los mínimos locales de la distancia Manhattan dentro de la pen sin alterar el comportamiento de los roles fuera de ella.
- **Sí:** `PEN_EXIT = { x: 13, y: 11 }`. Es una celda transitable de la fila 11, justo encima de la puerta, y cualquier celda de la pen tiene ruta hasta ella a través del tile `3`.
- **Sí:** marcar `exitedPen` por posición (`y <= 11` en celda alineada) y no por alcanzar exactamente `PEN_EXIT`. Un fantasma puede salir por la columna 14 de la puerta y llegar a la fila 11 sin pisar `(13, 11)`.
- **Sí:** bloquear la puerta (tile `3`) a los fantasmas con `exitedPen: true`. Es la forma directa de impedir la reentrada que el usuario quiere corregir; volver como ojos queda para otra spec.
- **Sí:** parámetro `doorOpen` en `isWall`, `canMove`, `ghostChoices` y `bfsFirstStep`. Centraliza en una sola comprobación cuándo la puerta es transitable para un fantasma y mantiene el bloqueo también dentro del BFS.
- **Sí:** campo booleano `exitedPen` por fantasma, reiniciado en `createGame()` y `resetPositions()`. Es explícito y no depende de posiciones fraccionarias que puedan quedar en el umbral de la puerta.
- **Sí:** constante `PEN_EXIT` en `src/js/maze.js` y expuesta en `window`, junto a `TUNNEL_ROW`, `PACMAN_START` y `GHOST_STARTS`. La geometría del laberinto permanece en el módulo del laberinto.
- **Sí:** salida simultánea de los cuatro fantasmas, sin temporizadores. Mantiene lo acordado en SPEC 01 y el alcance de esta corrección.
- **Sí:** bloquear la puerta también al fantasma `aggressive` después de salir. Evita que el rojo vuelva a la pen aunque su BFS hacia Pac-Man pudiera encontrar una ruta por la puerta.
- **No:** BFS para `ambusher` y `flanker` fuera de la pen. SPEC 01 eligió la heurística codiciosa para ellos y el problema reportado es la salida y la reentrada.
- **No:** salida escalonada con temporizadores. El usuario eligió mantener la salida simultánea.
- **No:** colisiones o separación entre fantasmas. Quedan fuera del alcance y ya se aceptaron solapamientos en SPEC 01.
- **No:** fantasmas en estado de ojos que vuelven a la pen. Requiere reglas nuevas que merecen su propia spec.
- **No:** cambios al laberinto, velocidades, puntuación, vidas, UI o carga de scripts. La corrección se limita a la lógica de movimiento de fantasmas.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Los fantasmas se solapan al salir por las mismas celdas de la puerta. | Es un comportamiento ya aceptado en SPEC 01; no hay colisiones entre fantasmas y queda fuera de alcance. |
| `resetPositions` olvida reiniciar `exitedPen` y deja fantasmas dentro de la pen con la puerta bloqueada, atascados para siempre. | Reiniciar `exitedPen = false` en `resetPositions` y verificar con el criterio de aceptación tras perder una vida y reiniciar. |
| Algún llamado a `bfsFirstStep` o `canMove` no recibe `doorOpen` y calcula una ruta a través de la puerta para un fantasma ya salido, o bloquea la salida de uno que aún está dentro. | Pasar `!g.exitedPen` en todos los llamados de fantasmas y usar `doorOpen = true` solo en la rama de salida; probar salida, persecución cerca de la puerta y bloqueo tras salir. |
| Un fantasma sale por la columna 14 y no se marca `exitedPen`, por lo que la puerta no se le bloquea. | Marcar `exitedPen = true` por posición (`y <= 11` en celda alineada), no por alcanzar `PEN_EXIT`, y comprobar que los cuatro quedan bloqueados al salir. |
| Un fantasma fuera de la pen con rol `ambusher` o `flanker` tiene un objetivo dentro de la pen e intenta cruzar la puerta. | `ghostChoices` filtra con `canMove( ..., 'ghost', false )`, que trata el tile `3` como muro; los objetivos solo se usan como referencia de distancia. |

## Qué **no** está en esta spec

- Salida escalonada de la pen y temporizadores por fantasma.
- Fantasmas en estado de ojos que vuelven a la pen.
- Colisiones o separación entre fantasmas.
- BFS para `ambusher` o `flanker` fuera de la pen.
- Power pellets, modo asustado, comer fantasmas y modos clásicos con temporizadores.
- Cambios al laberinto, velocidades, puntuación, vidas, controles, pantallas, estilos o carga de scripts.
- Pruebas automatizadas o herramientas de build.

Cada una de esas ideas, si llega, va en su propia spec.
