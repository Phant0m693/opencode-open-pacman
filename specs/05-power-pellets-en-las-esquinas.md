# SPEC 05 — Power pellets en las cuatro esquinas

> **Status:** Implemented
> **Depends on:** SPEC 01, SPEC 02, SPEC 03, SPEC 04
> **Date:** 2026-12-21
> **Objective:** Añadir cuatro power pellets coleccionables en las esquinas clásicas del laberinto que suman 50 puntos, cuentan para la victoria y se dibujan grandes y parpadeantes, sin modificar todavía el comportamiento de los fantasmas.

## Alcance

**In:**

- Representar los power pellets con el tile `4` en `src/js/maze.js`, usando el carácter `o` en `MAZE_STR`, y sustituir los dots de `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`.
- Mantener el tile `4` transitable para Pac-Man y para los fantasmas; solo Pac-Man lo consume.
- Contar por separado los tiles `2` (dots) y `4` (power pellets) en `createGame()`, conservar `dotsRemaining` solo para dots y añadir `powerPelletsRemaining` para los power pellets.
- Consumir un power pellet cuando Pac-Man está alineado en su celda: cambiarla a `0`, sumar 50 puntos y restar 1 a `powerPelletsRemaining`.
- Declarar la victoria cuando `dotsRemaining` y `powerPelletsRemaining` son `0`, manteniendo el orden actual de movimiento, colisiones y comprobación de victoria.
- Conservar los power pellets comidos al perder una vida, igual que los dots: `resetPositions()` no restaura `game.grid` ni los contadores; `createGame()` sí restaura el estado completo.
- Dibujar cada tile `4` como un círculo de radio 5 px del color de los dots (`#ffb897`), centrado en la celda, que alterna 200 ms visible y 200 ms oculto con el `nowMs` de `draw`.
- Mantener el parpadeo activo en `start`, `playing`, `won` y `lost`, sin intervenir en la simulación.
- Conservar sin cambios las reglas de SPEC 01–04: roles, salida escalonada de 0/2/4/6 s, puerta, túnel, simulación a 60 Hz, velocidades, vidas, colisiones, dots, boca, controles y pantallas.

**Out of scope (para futuras specs):**

- Modo asustado: fantasmas azules, huida, inversión de dirección, ralentización, temporizador y aviso parpadeante (futura SPEC 06).
- Comer fantasmas, combos de 200/400/800/1600 puntos, ojos que vuelven a la pen y renacimiento de los fantasmas (futura SPEC 07).
- Cualquier efecto inmediato de comer un power pellet sobre los fantasmas en esta spec; al comerlo no cambian color, dirección, velocidad, rol ni retraso de salida.
- Mostrar los power pellets restantes en el HUD, textos nuevos, sonidos, partículas u otras animaciones.
- Cambios a la geometría del laberinto (muros, puerta, túnel), velocidades, IA de fantasmas, salida de la pen, colisiones, vidas, valor de los dots o condición de derrota.
- Pausa, menú, controles o pantallas.
- Persistencia entre sesiones.
- Cambios a `src/index.html`, `src/js/main.js` o `src/css/style.css`; scripts nuevos, módulos ES, dependencias, build o pruebas automatizadas.

## Modelo de datos

Esta feature añade un código de tile, un contador de partida y constantes de dibujo. No añade persistencia.

```js
// src/js/maze.js — códigos de tile
// 0 vacío · 1 pared · 2 dot · 3 puerta · 4 power pellet ('o' en MAZE_STR)
// Posiciones: (1,3), (26,3), (1,23) y (26,23)
parseTile( 'o' ) === 4;

// src/js/game.js — estado que devuelve createGame()
{
  dotsRemaining: 275,          // solo tiles 2; antes de esta spec eran 279
  powerPelletsRemaining: 4,    // tiles 4 presentes en game.grid
  // ... resto del estado de SPEC 01–04 sin cambios
}

// src/js/render.js — aspecto y parpadeo
const POWER_PELLET_RADIUS = 5; // px; los dots mantienen 2.5 px
const PELLET_BLINK_MS = 200;   // 200 ms visible + 200 ms oculto
// visible = Math.floor( nowMs / PELLET_BLINK_MS ) % 2 === 0
```

Convenciones:

- `MAZE` sigue siendo la fuente prístina. `createGame()` copia `MAZE` a `game.grid`; el tile `4` solo se modifica en `game.grid` al comerlo y `MAZE` nunca se muta.
- `MAZE` contiene 276 tiles `2` y 4 tiles `4`; `createGame()` limpia la celda de inicio de Pac-Man antes de contar, por lo que la partida empieza con 275 dots y 4 power pellets (279 coleccionables, el mismo total que antes).
- El tile `4` es transitable para Pac-Man y fantasmas porque `isWall()` solo bloquea `1` y `3`; no cambian `isWall()` ni `canMove()`.
- Solo `movePacman()` consume tiles `4`, en la misma rama alineada en la que consume los dots. Los fantasmas pueden atravesar un power pellet sin modificarlo.
- La comprobación de victoria sigue al final del tick, después de mover a los fantasmas y resolver colisiones; si en ese tick hay colisión, la colisión mantiene su prioridad actual.
- `resetPositions()` no modifica `game.grid`, `dotsRemaining`, `powerPelletsRemaining` ni `score`. Solo `createGame()` restaura el laberinto y los contadores.
- `PELLET_BLINK_MS = 200` produce ventanas de 200 ms: el power pellet se dibuja cuando `Math.floor( nowMs / PELLET_BLINK_MS ) % 2 === 0` y se omite en la ventana siguiente. El ciclo completo dura 400 ms.
- El parpadeo es solo visual: no cambia `game.state`, el reloj, los contadores ni la lógica de juego. Un power pellet oculto sigue siendo tile `4` en `game.grid` y se puede comer.
- Los power pellets se dibujan con `DOT_COLOR` (`#ffb897`) y radio `5` px, centrados en la celda, después de `drawDots()` y antes de Pac-Man y los fantasmas.

## Plan de implementación

1. **Añadir, consumir y dibujar los power pellets.** En `src/js/maze.js`, actualizar el comentario de códigos de tile, sustituir por `o` los dots de `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)` y hacer que `parseTile( 'o' )` devuelva `4`. En `src/js/game.js`, contar tiles `2` y `4` por separado en `createGame()`, devolver `powerPelletsRemaining` junto a `dotsRemaining`, consumir el tile `4` en la rama alineada de `movePacman()` sumando 50 puntos y restando 1 al contador, y comprobar la victoria con `game.dotsRemaining <= 0 && game.powerPelletsRemaining <= 0`. En `src/js/render.js`, añadir `POWER_PELLET_RADIUS = 5` y `drawPowerPellets( ctx, grid )`, que dibuje cada tile `4` como un círculo de color `DOT_COLOR`, y llamarla desde `draw()` después de `drawDots()`. Prueba manual: iniciar una partida y ver cuatro círculos grandes en las esquinas clásicas; comer uno y comprobar que suma 50 puntos y desaparece; comer un dot normal y comprobar que suma 10; perder una vida después de comer un power pellet y comprobar que no reaparece ni se recupera el contador; comer todos los coleccionables y comprobar que la partida termina en victoria; pulsar Reiniciar y comprobar que vuelven los cuatro. Consola sin errores.

2. **Añadir el parpadeo por tiempo de render.** En `src/js/render.js`, definir `PELLET_BLINK_MS = 200`, hacer que `drawPowerPellets( ctx, grid, nowMs )` salga sin dibujar cuando `Math.floor( nowMs / PELLET_BLINK_MS ) % 2 !== 0`, y pasar `nowMs` desde `draw()`. Prueba manual: a 60 Hz y a 120 Hz, comprobar que cada power pellet alterna 200 ms visible y 200 ms oculto con un ciclo de 400 ms; comprobar que el parpadeo sigue activo en inicio, victoria y derrota; comprobar que un power pellet oculto se puede comer y que al comerlo deja de dibujarse; comprobar que la velocidad, los ticks y la salida escalonada no cambian; consola sin errores.

## Criterios de aceptación

- [ ] `MAZE` contiene tile `4` exactamente en `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`, no contiene tile `2` en esas celdas y el resto de celdas conserva su valor anterior.
- [ ] `MAZE` no cambia durante la partida: comer un power pellet modifica `game.grid`, no `MAZE`.
- [ ] `createGame()` devuelve `dotsRemaining: 275` y `powerPelletsRemaining: 4`; `game.grid` contiene exactamente cuatro tiles `4` en las posiciones indicadas y 275 tiles `2`; la suma de ambos contadores es 279, igual que el total de dots antes de esta spec.
- [ ] El tile `4` es transitable para Pac-Man y para los fantasmas: `isWall()` devuelve `false` y `canMove()` permite entrar en él para ambos actores.
- [ ] Un fantasma que atraviesa una celda con tile `4` no la modifica, no reduce `powerPelletsRemaining` y no suma puntos.
- [ ] Cuando Pac-Man alineado come un power pellet, la celda de `game.grid` pasa a `0`, `game.score` aumenta exactamente en 50, `powerPelletsRemaining` baja en 1 y `dotsRemaining` no cambia.
- [ ] Comer un dot normal mantiene el comportamiento anterior: la celda pasa a `0`, `game.score` aumenta exactamente en 10 y `dotsRemaining` baja en 1 sin tocar `powerPelletsRemaining`.
- [ ] Comer un power pellet no cambia el comportamiento de los fantasmas en esta spec: conservan su color de rol, velocidad, dirección, lógica de decisión y retraso de salida; no huyen ni se ralentizan.
- [ ] La partida no termina en victoria mientras quede al menos un dot o un power pellet; con `dotsRemaining === 0` y un power pellet pendiente sigue en `'playing'`, y con `powerPelletsRemaining === 0` y un dot pendiente también.
- [ ] Al comer el último coleccionable, la partida pasa a `'won'` en ese tick, salvo que en el mismo tick ocurra una colisión, que mantiene su prioridad actual.
- [ ] Si Pac-Man pierde una vida después de comer uno o más power pellets, `resetPositions()` no restaura `game.grid`, no reinicia `powerPelletsRemaining`, `dotsRemaining` ni `score`, y los power pellets comidos siguen en `0`; los que no se comieron siguen en `4`.
- [ ] Al pulsar Reiniciar, `createGame()` restaura los cuatro power pellets, `powerPelletsRemaining: 4`, `dotsRemaining: 275`, `score: 0`, `lives: 3` y el resto del estado inicial.
- [ ] Cada tile `4` se dibuja, cuando está visible, como un círculo de radio 5 px y color `#ffb897` centrado en su celda; los dots de tile `2` siguen con radio 2.5 px.
- [ ] El parpadeo usa `nowMs`: cada power pellet está visible durante 200 ms y oculto durante los 200 ms siguientes, con ciclo completo de 400 ms, tanto a 60 Hz como a 120 Hz con tolerancia de un frame.
- [ ] El parpadeo sigue activo en `start`, `playing`, `won` y `lost` y no modifica `elapsedMs`, `accumulatorMs`, posiciones, contadores ni reglas de juego.
- [ ] Un power pellet oculto por el parpadeo sigue siendo tile `4` en `game.grid`, se puede comer y, tras comérselo, deja de dibujarse en ambas fases.
- [ ] Se conservan las reglas de SPEC 01–04: tick fijo de 60 Hz, `PACMAN_SPEED = 0.125`, `GHOST_SPEED = 0.1`, salida escalonada de 0/2/4/6 s, roles y BFS, puerta, túnel, 3 vidas, colisiones a menos de 0.5 celdas, 10 puntos por dot, victoria y derrota.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas; `src/js/main.js`, `src/css/style.css` e `src/index.html` no cambian.
- [ ] La consola del navegador no muestra errores al cargar, iniciar, comer dots y power pellets, ver el parpadeo a 60 Hz y 120 Hz, perder una vida, ganar y reiniciar.

## Decisiones

- **Sí:** dividir el comportamiento clásico en tres specs: esta SPEC 05 solo con los power pellets como objeto coleccionable, una futura SPEC 06 para el modo asustado y una futura SPEC 07 para comer fantasmas y los ojos que vuelven a la pen. El usuario pidió el comportamiento clásico completo dividido en varias specs; así cada entrega queda pequeña y verificable.
- **Sí:** representar los power pellets con el tile `4` y el carácter `o` en `MAZE_STR`, en las celdas clásicas `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`. El usuario confirmó esas cuatro posiciones. Reutiliza `game.grid` como única fuente de verdad y mantiene `src/js/maze.js` como módulo de geometría.
- **Sí:** sustituir los dots existentes en esas cuatro celdas por power pellets. Conserva el total de 279 coleccionables de la partida (275 dots y 4 power pellets) y la simetría del laberinto.
- **Sí:** 50 puntos por power pellet, frente a 10 por dot. Es el valor clásico y el usuario lo confirmó.
- **Sí:** dos contadores separados, `dotsRemaining` y `powerPelletsRemaining`, y victoria solo cuando ambos son 0. Conserva el significado de `dotsRemaining` de las specs anteriores; el usuario confirmó que los cuatro power pellets cuentan para la victoria.
- **Sí:** los power pellets comidos no reaparecen al perder una vida; solo `createGame()` los restaura. El usuario lo confirmó y coincide con el comportamiento actual de los dots.
- **Sí:** en esta spec el power pellet no tiene efecto sobre los fantasmas. Es la frontera acordada con la futura SPEC 06 y evita introducir un modo asustado a medias.
- **Sí:** círculo de radio 5 px, color `DOT_COLOR` (`#ffb897`), parpadeo de 200 ms visible / 200 ms oculto con `nowMs`. El usuario eligió el aspecto grande y parpadeante; usar el timestamp de render lo hace independiente de la tasa de refresco y sigue activo en inicio, victoria y derrota, igual que la boca en SPEC 04.
- **Sí:** el parpadeo no altera la simulación. La visibilidad es solo una decisión de `render.js`; un power pellet oculto sigue en `game.grid` y se puede comer.
- **No:** fusionar dots y power pellets en un único contador o renombrar `dotsRemaining`. Rompería el contrato y la claridad de las specs anteriores.
- **No:** guardar los power pellets en una estructura aparte del grid. Duplicaría estado y abriría la puerta a desincronizaciones entre dibujo, consumo y victoria.
- **No:** modo asustado, comer fantasmas, combos, ojos que vuelven, HUD adicional, sonidos, pausa, persistencia, pruebas automatizadas o dependencias. Quedan fuera de esta spec.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| La condición de victoria sigue mirando solo `dotsRemaining` y el nivel termina con power pellets sin comer. | Comprobar ambos contadores y verificar los dos casos parciales en los criterios de aceptación. |
| `createGame()` cuenta mal los tiles `4` o las celdas de inicio cambian el total esperado. | Contar ambos tiles recorriendo `grid` después de limpiar la celda de inicio y verificar 275 dots, 4 power pellets y 279 coleccionables. |
| El parpadeo se implementa con un contador de frames o con `elapsedMs`, por lo que depende de la tasa de refresco o se detiene fuera de `'playing'`. | Usar solo `nowMs` en `render.js` y verificar 60 Hz, 120 Hz y los estados `start`, `won` y `lost`. |
| Un power pellet oculto por el parpadeo se confunde con uno comido o se elimina del grid. | El parpadeo solo omite el dibujo; el tile `4` permanece en `game.grid` hasta que `movePacman()` lo consume. |
| Una modificación futura de `resetPositions()` restaura el grid y hace reaparecer los power pellets al perder una vida. | No tocar `resetPositions()` en esta spec y verificar que un power pellet comido sigue en `0` tras perder una vida. |
| Al cambiar cuatro dots por tiles `4`, algún código que asuma que todos los coleccionables son tile `2` deja de contar o dibujar parte del nivel. | Centralizar el recuento en `createGame()`, usar `powerPelletsRemaining` para la victoria y añadir `drawPowerPellets()` para el tile `4`. |

## Qué **no** está en esta spec

- Modo asustado: fantasmas azules, huida, inversión de dirección, ralentización, temporizador y aviso parpadeante (futura SPEC 06).
- Comer fantasmas, combos de 200/400/800/1600 puntos, ojos que vuelven a la pen y renacimiento (futura SPEC 07).
- Cualquier efecto de los power pellets sobre los fantasmas en esta spec.
- Contador de power pellets en el HUD, textos, sonidos, partículas u otras animaciones.
- Cambios a la geometría del laberinto, velocidades, IA, salida de la pen, colisiones, vidas, valor de los dots o derrota.
- Pausa, menú, controles o pantallas.
- Persistencia entre sesiones.
- Cambios a `src/index.html`, `src/js/main.js` o `src/css/style.css`, scripts nuevos, módulos ES, dependencias, build o pruebas automatizadas.

Cada una de esas ideas, si llega, va en su propia spec.
