# SPEC 04 — Movimiento independiente de la tasa de refresco

> **Status:** Implemented
> **Depends on:** SPEC 01, SPEC 02, SPEC 03
> **Date:** 2026-12-21
> **Objective:** Hacer que la velocidad de movimiento de Pac-Man y de los fantasmas, y la animación de la boca, sea independiente de la tasa de refresco mediante una simulación de paso fijo a 60 Hz.

## Alcance

**In:**

- Definir en `src/js/game.js` la constante `SIM_STEP_MS = 1000 / 60` y añadir `accumulatorMs: 0` al estado que devuelve `createGame()`.
- Reiniciar `elapsedMs`, `lastTime` y `accumulatorMs` en `resetPositions()`.
- Cambiar `update(game)` para acumular el tiempo real entre frames con `performance.now()` y ejecutar la simulación en ticks fijos de `SIM_STEP_MS` mientras `accumulatorMs >= SIM_STEP_MS` y `game.state === 'playing'`.
- Ejecutar en cada tick, en este orden, el avance de `elapsedMs` en `SIM_STEP_MS`, el movimiento de Pac-Man, el movimiento de los fantasmas, las colisiones, la pérdida de vidas y la comprobación de victoria o derrota.
- Descartar por completo los deltas superiores a `MAX_FRAME_DELTA_MS = 100`: no se acumulan, no ejecutan ticks y no avanzan `elapsedMs`.
- Mantener `PACMAN_SPEED = 0.125` y `GHOST_SPEED = 0.1` como celdas por tick de 60 Hz (7,5 y 6 celdas/s) y conservar la alineación en celdas enteras cada 8 y 10 ticks.
- Mantener `GHOST_RELEASE_DELAYS` (0, 2000, 4000 y 6000 ms) y hacer que `elapsedMs` avance solo con ticks de simulación, de modo que las esperas sigan midiendo tiempo jugable.
- Dibujar a partir de la última posición simulada, sin interpolación entre ticks.
- Sustituir el contador `frame` de `src/js/main.js` por el timestamp de `requestAnimationFrame` en milisegundos y pasarlo a `draw(ctx, game, nowMs)`.
- Calcular la apertura de la boca en `src/js/render.js` con `Math.sin(nowMs * 0.018)`, equivalente a la fórmula actual a 60 Hz, para que la boca se anime a la misma velocidad sea cual sea la tasa de refresco y siga animándose en inicio, victoria y derrota.
- Sustituir la parte de SPEC 03 que movía al fantasma `aggressive` en el primer `update`: ahora el primer `update` solo inicializa el reloj y el movimiento empieza en el primer tick.
- Conservar las reglas y comportamientos de SPEC 01, SPEC 02 y SPEC 03, la carga de scripts y la ausencia de dependencias.

**Out of scope (para futuras specs):**

- Interpolación visual entre ticks o suavizado a 120/144 Hz.
- Cambiar las velocidades objetivo, la IA de fantasmas, los retrasos de salida, el laberinto, la puntuación, las vidas o las colisiones.
- Recuperar el tiempo transcurrido con la pestaña oculta o tras frames de más de 100 ms.
- Pausa explícita, menú, controles, pantallas, estilos o textos.
- Cambiar la animación de otros elementos distintos de la boca.
- Pruebas automatizadas, build o dependencias.
- Cambios a `src/index.html` o `src/js/maze.js`.

## Modelo de datos

Esta feature añade un campo de reloj al estado de la partida y una constante de render. No añade persistencia.

```js
// src/js/game.js — paso fijo y velocidades por tick de simulación
const SIM_STEP_MS = 1000 / 60; // ≈ 16,667 ms por tick
const MAX_FRAME_DELTA_MS = 100;
const PACMAN_SPEED = 0.125; // celdas por tick de 60 Hz → 7,5 celdas/s
const GHOST_SPEED = 0.1;    // celdas por tick de 60 Hz → 6 celdas/s

// src/js/game.js — estado de la partida creado en createGame()
{
  elapsedMs: 0,     // ms jugables; avanza SIM_STEP_MS por cada tick ejecutado
  lastTime: null,   // último performance.now() procesado; null reinicia el reloj
  accumulatorMs: 0, // ms reales pendientes de convertir en ticks
  // ... resto del estado de SPEC 01–03 sin cambios
}

// src/js/render.js — animación de boca por tiempo real
const MOUTH_RADIANS_PER_MS = 0.018; // 0,3 rad/frame a 60 Hz = 18 rad/s
draw( ctx, game, nowMs ); // nowMs: timestamp de requestAnimationFrame en ms
```

Convenciones:

- Un tick de simulación dura `SIM_STEP_MS = 1000 / 60` ms; 60 ticks equivalen a 1 s de tiempo jugable.
- `PACMAN_SPEED` y `GHOST_SPEED` conservan su valor numérico, pero pasan a significar celdas por tick de simulación, no por frame renderizado. A 60 ticks/s equivalen a 7,5 y 6 celdas/s.
- `accumulatorMs` guarda solo tiempo real pendiente de simular; tras un `update` normal queda en el intervalo `[0, SIM_STEP_MS)`.
- `lastTime` es el último `performance.now()` procesado. `null` indica que el próximo `update` solo inicializa el reloj y no ejecuta ticks.
- `elapsedMs` es tiempo jugable simulado: avanza `SIM_STEP_MS` por tick y nunca por delta bruto de render.
- `nowMs` es el timestamp de `requestAnimationFrame` en milisegundos y se usa solo para la boca; no interviene en la simulación.
- `MOUTH_RADIANS_PER_MS = 0.018` rad/ms equivale a `0.3` rad/frame a 60 Hz; un ciclo completo de la boca dura ≈ 349 ms.

Reglas de `update(game)`:

- Si `game.state !== 'playing'`, `update(game)` no modifica el reloj, el acumulador ni las posiciones.
- En el primer `update` tras `createGame()` o `resetPositions()`, `lastTime` es `null`: se fija a `performance.now()` y el update termina sin ejecutar ticks.
- En los updates siguientes se calcula `rawDelta = now - lastTime` y se actualiza `lastTime = now`. Si `rawDelta > MAX_FRAME_DELTA_MS`, el tramo se descarta completo: no se suma a `accumulatorMs`, no ejecuta ticks y no avanza `elapsedMs`.
- Si `rawDelta <= MAX_FRAME_DELTA_MS`, se suma a `accumulatorMs`. Mientras `accumulatorMs >= SIM_STEP_MS` y `game.state === 'playing'`, se resta `SIM_STEP_MS` al acumulador, se suma `SIM_STEP_MS` a `elapsedMs` y se ejecuta un tick con la lógica existente: movimiento de Pac-Man, movimiento de fantasmas, colisiones, pérdida de vidas y comprobación de victoria o derrota.
- Si un tick deja la partida en `'won'` o `'lost'`, o llama a `resetPositions()` tras una colisión, el bucle se detiene y no se ejecutan más ticks en ese update.
- Un update con `rawDelta` de 50 ms ejecuta 3 ticks y suma 50 ms a `elapsedMs` (salvo que la partida termine o se reinicie); uno de 100 ms ejecuta como máximo 6 ticks.

## Plan de implementación

1. **Añadir el acumulador y el paso fijo en `src/js/game.js`.** Definir `SIM_STEP_MS = 1000 / 60`. Añadir `accumulatorMs: 0` al objeto que devuelve `createGame()` y reiniciar `elapsedMs`, `lastTime` y `accumulatorMs` en `resetPositions()`. Reorganizar `update(game)` para que solo ejecute ticks completos cuando `state === 'playing'`, descarte deltas mayores de `MAX_FRAME_DELTA_MS` y avance `elapsedMs` una vez por tick, antes del movimiento. Mantener `PACMAN_SPEED`, `GHOST_SPEED`, `GHOST_RELEASE_DELAYS` y la lógica de movimiento, colisiones y victoria/derrota sin cambios. Prueba manual: a 120 Hz, iniciar una partida y comprobar que Pac-Man y los fantasmas ya no van al doble de velocidad que a 60 Hz (≈7,5 y 6 celdas/s en un tramo recto), que la salida escalonada sigue en 0/2/4/6 s, que perder una vida y reiniciar funciona y que la consola queda limpia.

2. **Animar la boca con tiempo real en `src/js/render.js` y `src/js/main.js`.** Eliminar `frame` y el incremento por frame de `main.js`; hacer que `loop(nowMs)` reciba el timestamp de `requestAnimationFrame` y llame a `draw(ctx, game, nowMs)`. Iniciar el bucle con `requestAnimationFrame(loop)`. En `render.js`, añadir `MOUTH_RADIANS_PER_MS = 0.018`, cambiar `drawPacman` y `draw` para recibir `nowMs` y calcular la apertura con `Math.sin(nowMs * MOUTH_RADIANS_PER_MS)`. Prueba manual: a 60 Hz y a 120 Hz, comprobar que la boca tarda ≈0,35 s por ciclo, que se sigue animando en las pantallas de inicio, victoria y derrota, que el movimiento no cambia y que la consola queda limpia.

## Criterios de aceptación

- [ ] `createGame()` incluye `elapsedMs: 0`, `lastTime: null` y `accumulatorMs: 0`; `resetPositions()` reinicia los tres campos.
- [ ] `PACMAN_SPEED` sigue siendo `0.125` y `GHOST_SPEED` sigue siendo `0.1`, interpretados como celdas por tick de 60 Hz (7,5 y 6 celdas/s).
- [ ] Con la misma secuencia de entradas, la velocidad media en un tramo recto es ≈7,5 celdas/s para Pac-Man y ≈6 celdas/s para cada fantasma liberado, con tolerancia de un tick, tanto a 60 Hz como a 120 Hz.
- [ ] El número de ticks ejecutados por segundo real es 60 (±1) tanto a 60 Hz como a 120 Hz; a 120 Hz los actores no se mueven más de una vez por tick.
- [ ] En el primer `update(game)` con `state: 'playing'` tras `createGame()` o `resetPositions()`, no se ejecuta ningún tick: `elapsedMs` sigue en `0`, `accumulatorMs` sigue en `0` y ningún actor cambia de posición.
- [ ] Un update con `rawDelta` de 50 ms ejecuta 3 ticks y suma 50 ms a `elapsedMs`; uno de 100 ms ejecuta como máximo 6 ticks.
- [ ] Si entre dos updates consecutivos pasan más de 100 ms, ese tramo se descarta: no se ejecutan ticks, `elapsedMs` no avanza y los actores no se mueven; tras ocultar la pestaña más de 6 s y volver, los fantasmas no se liberan de golpe.
- [ ] `elapsedMs` solo avanza durante ticks con `state === 'playing'`; con `'start'`, `'won'` o `'lost'`, `update(game)` no modifica reloj, acumulador ni posiciones.
- [ ] `aggressive` se mueve en el primer tick ejecutado; `ambusher` empieza en el tick en que `elapsedMs` alcanza 2000 ms (tick 120), `flanker` a los 4000 ms (tick 240) y `random` a los 6000 ms (tick 360), con tolerancia de un tick.
- [ ] Si un tick deja la partida en `'won'` o `'lost'`, no se ejecutan más ticks en ese update; si un tick resta una vida y llama a `resetPositions()`, `accumulatorMs` queda en `0`, `lastTime` en `null` y `elapsedMs` en `0`, sin ticks adicionales en ese update.
- [ ] Giros, consumo de dots, roles y BFS de fantasmas, puerta, túnel, colisiones a menos de 0.5 celdas, 3 vidas, 10 puntos por dot, victoria, derrota y reinicio se comportan igual que antes con la simulación a 60 ticks/s.
- [ ] `render.js` dibuja `p.x`, `p.y`, `g.x` y `g.y` directamente, sin posiciones previas ni interpolación entre ticks.
- [ ] `main.js` ya no usa un contador `frame`; `draw(ctx, game, nowMs)` recibe el timestamp de `requestAnimationFrame`.
- [ ] La boca de Pac-Man completa un ciclo en ≈0,35 s tanto a 60 Hz como a 120 Hz y sigue animándose en inicio, victoria y derrota.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas; `src/js/maze.js` no cambia.
- [ ] La consola del navegador no muestra errores al cargar, iniciar, jugar a 60 Hz y 120 Hz, perder una vida y reiniciar.

## Decisiones

- **Sí:** paso fijo de 60 Hz con acumulador. Conserva la alineación en celdas enteras cada 8 y 10 ticks y evita rehacer giros, dots, colisiones y decisiones de fantasmas. El usuario eligió esta estrategia.
- **Sí:** mantener las velocidades actuales a 60 Hz como referencia (7,5 celdas/s para Pac-Man y 6 celdas/s para los fantasmas). El usuario confirmó que el comportamiento actual a 60 Hz es el deseado.
- **Sí:** sin interpolación visual. El usuario eligió solo velocidad correcta; se acepta que a 120 Hz el movimiento se actualice visualmente 60 veces/s. Evita estado de posiciones previas y artefactos en túnel, choques o reinicios.
- **Sí:** descartar por completo deltas mayores de `MAX_FRAME_DELTA_MS = 100`. Reutiliza la regla de SPEC 03, evita teletransportes y liberaciones de golpe al volver de una pestaña oculta, y ahora también congela el movimiento en ese frame. El usuario eligió descartar el tramo.
- **Sí:** `elapsedMs` avanza por tick, antes del movimiento del tick, y no con el delta bruto. Mantiene los retrasos de salida en el mismo reloj que la simulación y conserva el orden de SPEC 03: cuando el reloj alcanza el umbral, el fantasma se mueve en ese mismo tick.
- **Sí:** el primer `update` tras `createGame()` o `resetPositions()` solo inicializa `lastTime` y no ejecuta ticks. Evita contar el tiempo anterior al inicio o al reinicio de vida. Sustituye el criterio de SPEC 03 que movía al rojo en el primer update; el retraso real es de un tick (≈16,7 ms).
- **Sí:** animar la boca con el timestamp de `requestAnimationFrame` y `0.018` rad/ms, en lugar de `game.elapsedMs`. Conserva la cadencia actual a 60 Hz y que la boca siga animándose en inicio, victoria y derrota, como hacía el contador `frame`. El usuario pidió incluir la boca.
- **Sí:** `accumulatorMs` en el estado de la partida, reiniciado en `createGame()` y `resetPositions()`; `update(game)` mantiene su firma y `draw` pasa a recibir `nowMs`. Son los cambios mínimos para desacoplar simulación y render.
- **No:** delta variable por frame en celdas/s. Obligaría a rehacer la detección de alineación para no saltarse giros, dots o decisiones; el usuario eligió paso fijo.
- **No:** interpolación visual entre ticks, recuperar tiempo de pestaña oculta o añadir pausa explícita. Quedan fuera de alcance.
- **No:** cambiar velocidades, IA, retrasos de salida, laberinto, reglas, controles, UI, estilos o carga de scripts. La feature se limita al reloj de simulación y a la animación de la boca.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| SPEC 03 exige que `aggressive` avance en el primer `update`; el nuevo diseño no ejecuta ticks en ese primer update. | La spec sustituye ese criterio de forma explícita; el retraso es de un tick (≈16,7 ms) y no afecta a la jugabilidad. |
| `resetPositions()` no reinicia `accumulatorMs` o `lastTime` y la siguiente vida arranca con ticks pendientes o sin reloj. | Reiniciar ambos campos en `resetPositions()` y comprobar el criterio de aceptación tras perder una vida. |
| El bucle de ticks sigue ejecutándose después de una colisión, victoria o derrota y provoca movimientos o liberaciones extra. | Comprobar `game.state === 'playing'` y el acumulador en cada iteración; reiniciar el acumulador en `resetPositions()` y verificar el criterio correspondiente. |
| La precisión de coma flotante hace que un frame a 60 Hz ejecute 0 o 2 ticks en lugar de 1. | Aceptado: la velocidad media sigue siendo correcta y los criterios permiten una tolerancia de un tick; no se añade interpolación. |
| Una llamada antigua a `draw` sin `nowMs` produce `NaN` en la boca. | Actualizar la única llamada, en `src/js/main.js`, e iniciar el bucle con `requestAnimationFrame(loop)` para recibir siempre el timestamp. |
| Un frame de más de 100 ms congela también el movimiento en ese frame, a diferencia del comportamiento anterior. | Es la consecuencia buscada de descartar el tramo; queda documentado en Decisiones y se verifica ocultando la pestaña. |

## Qué **no** está en esta spec

- Interpolación visual entre ticks o suavizado a 120/144 Hz.
- Movimiento con delta variable por frame.
- Recuperar el tiempo transcurrido con la pestaña oculta o tras frames de más de 100 ms.
- Pausa explícita, menú, controles, pantallas, estilos o textos.
- Cambios a las velocidades objetivo, IA de fantasmas, retrasos de salida, laberinto, puntuación, vidas o colisiones.
- Animación por tiempo de otros elementos distintos de la boca.
- Pruebas automatizadas, herramientas de build o dependencias nuevas.
- Cambios a `src/index.html` o `src/js/maze.js`.

Cada una de esas ideas, si llega, va en su propia spec.
