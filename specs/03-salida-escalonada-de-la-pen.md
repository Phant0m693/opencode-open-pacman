# SPEC 03 — Salida escalonada de los fantasmas de la pen

> **Status:** Approved
> **Depends on:** SPEC 01, SPEC 02
> **Date:** 2026-12-21
> **Objective:** Hacer que los fantasmas salgan de la pen en un orden escalonado de 0, 2, 4 y 6 segundos de tiempo jugable, en lugar de salir los cuatro simultáneamente.

## Alcance

**In:**

- Definir en `src/js/game.js` los retrasos `GHOST_RELEASE_DELAYS`: `aggressive` 0 ms, `ambusher` 2000 ms, `flanker` 4000 ms y `random` 6000 ms.
- Añadir `elapsedMs: 0` y `lastTime: null` al estado que devuelve `createGame()` y reiniciar ambos campos en `resetPositions()`.
- Avanzar `elapsedMs` en `update(game)` con tiempo real de `performance.now()` mientras la partida está en `'playing'`, descartando deltas superiores a `MAX_FRAME_DELTA_MS = 100`.
- Mantener quietos a los fantasmas que aún no han cumplido su retraso, en su celda de `GHOST_STARTS`, con `dir: 'up'` y `exitedPen: false`.
- Cuando vence el retraso de un fantasma, aplicar sin cambios la lógica de salida de SPEC 02: BFS a `PEN_EXIT`, puerta transitable hasta salir, `exitedPen: true` al llegar a una celda alineada con `y <= 11` y puerta bloqueada después.
- Conservar fuera de la pen el comportamiento de rol de SPEC 01 y la salida simultánea de SPEC 02 solo como base geométrica de la ruta.
- Conservar velocidades, reglas de vidas, colisiones, puntuación, victoria, derrota, reinicio y carga de scripts.

**Out of scope (para futuras specs):**

- Salida basada en dots comidos o encadenada a que el fantasma anterior cruce la puerta.
- Animación de espera, balanceo o movimiento de los fantasmas dentro de la pen.
- Fantasmas en estado de ojos que vuelven a la pen.
- Power pellets, modo asustado, comer fantasmas o modos clásicos con temporizadores.
- BFS para `ambusher` o `flanker` fuera de la pen.
- Colisiones o separación entre fantasmas.
- Menú o botón de pausa explícito.
- Cambios al laberinto, velocidades, puntuación, vidas, controles, pantallas, estilos o carga de scripts.
- Pruebas automatizadas o herramientas de build.

## Modelo de datos

Esta feature añade dos campos de reloj al estado de la partida y una tabla de retrasos por rol. No añade persistencia.

```js
// src/js/game.js — retraso antes de poder salir de la pen, por rol (ms de tiempo jugable)
const GHOST_RELEASE_DELAYS = {
  aggressive: 0,
  ambusher: 2000,
  flanker: 4000,
  random: 6000,
};
const MAX_FRAME_DELTA_MS = 100;

// src/js/game.js — estado de la partida creado en createGame()
{
  elapsedMs: 0,     // ms jugables desde el último createGame() o resetPositions()
  lastTime: null,   // último performance.now() procesado; null reinicia el reloj
  ghosts: [
    {
      x: 12, y: 14, dir: 'up', speed: GHOST_SPEED,
      kind: 'aggressive', exitedPen: false,
    },
    // ... los otros tres fantasmas de GHOST_STARTS
  ],
}
```

Convenciones:

- `exitedPen` conserva el significado de SPEC 02: `false` dentro de la pen y `true` desde la primera celda alineada con `y <= 11`.
- `GHOST_RELEASE_DELAYS` se indexa por `kind` y no añade campos al fantasma.
- `elapsedMs` y `lastTime` viven en el objeto de partida; no hay persistencia.
- `elapsedMs` solo aumenta dentro de `update(game)` con `state === 'playing'`.
- En el primer `update` tras `createGame()` o `resetPositions()`, `lastTime` es `null`: se fija a `performance.now()` y el delta de ese frame es `0`. El rojo (`aggressive`, retraso `0`) ya no está en espera y decide dirección en ese mismo update.
- En cada update posterior se calcula `rawDelta = now - lastTime`, se actualiza `lastTime = now` y se suma `rawDelta` a `elapsedMs` solo si `rawDelta <= MAX_FRAME_DELTA_MS`; si es mayor, no se suma nada. Así la pestaña oculta o un bloqueo del navegador no liberan fantasmas de golpe.
- Un fantasma está en espera si `!g.exitedPen && game.elapsedMs < GHOST_RELEASE_DELAYS[ g.kind ]`. Mientras lo está, `x`, `y`, `dir` y `exitedPen` no cambian.
- Un fantasma liberado sigue en espera solo hasta que `elapsedMs` alcanza su retraso; a partir de ahí avanza con la lógica de SPEC 02, aunque `exitedPen` siga en `false` hasta llegar a `y <= 11`.
- `resetPositions()` deja `elapsedMs = 0`, `lastTime = null`, posiciones iniciales, `dir = 'up'` y `exitedPen = false` en los cuatro fantasmas.

## Plan de implementación

1. **Añadir el reloj jugable y los retrasos.** En `src/js/game.js`, definir `GHOST_RELEASE_DELAYS` con `0`, `2000`, `4000` y `6000` ms y `MAX_FRAME_DELTA_MS = 100`. Añadir `elapsedMs: 0` y `lastTime: null` al objeto que devuelve `createGame()`. Reiniciar ambos campos en `resetPositions()`. Al inicio de `update(game)`, avanzar `elapsedMs` con `performance.now()` según la regla de descarte de deltas. Prueba manual: iniciar una partida y comprobar que los cuatro fantasmas siguen saliendo como en SPEC 02 (aún no hay espera), que perder una vida y reiniciar no produce errores y que la consola queda limpia.
2. **Bloquear el movimiento hasta que venza el retraso.** Al comienzo de `moveGhost(game, g)`, antes de la comprobación de alineación, salir sin mover si `!g.exitedPen && game.elapsedMs < GHOST_RELEASE_DELAYS[ g.kind ]`. Prueba manual: iniciar la partida sin perder vidas; el rojo se mueve en el primer frame jugable, mientras rosa, cian y naranja permanecen quietos en sus celdas de `GHOST_STARTS`. A los ~2 s empieza a moverse el rosa, a los ~4 s el cian y a los ~6 s el naranja. Comprobar que cada fantasma liberado cruza la puerta, sigue la ruta de SPEC 02, retoma su rol de SPEC 01 al salir y que ninguno vuelve a entrar. Ocultar la pestaña durante más de 6 s y volver: los tiempos continúan aproximadamente donde estaban y no se liberan todos de golpe. Perder una vida y pulsar Reiniciar: la secuencia escalonada se repite desde el rojo.

## Criterios de aceptación

- [ ] `createGame()` incluye `elapsedMs: 0`, `lastTime: null` y cuatro fantasmas con `exitedPen: false`.
- [ ] En el primer `update(game)` con `state: 'playing'` tras `createGame()` o `resetPositions()`, `elapsedMs` sigue en `0`, `aggressive` avanza desde su celda inicial y los otros tres fantasmas permanecen en su celda de `GHOST_STARTS` con `dir: 'up'` y `exitedPen: false`.
- [ ] Mientras `game.elapsedMs < GHOST_RELEASE_DELAYS[ g.kind ]` y `exitedPen` es `false`, el fantasma no cambia `x`, `y` ni `dir`.
- [ ] En el mismo `update` en que `elapsedMs` alcanza o supera `2000`, `ambusher` deja de esperar y comienza a moverse; lo mismo ocurre con `flanker` al alcanzar `4000` y con `random` al alcanzar `6000`.
- [ ] Con la pestaña visible, el inicio de movimiento de los fantasmas ocurre a 0 ms, 2000 ms, 4000 ms y 6000 ms de tiempo jugable acumulado, con una tolerancia de un frame.
- [ ] `elapsedMs` solo avanza durante `update(game)` con `state === 'playing'`; no avanza en `'start'`, `'won'` o `'lost'`.
- [ ] Si entre dos updates consecutivos pasan más de `100` ms, ese delta no se suma a `elapsedMs`; tras ocultar la pestaña más de 6 s y volver, los fantasmas restantes no se liberan todos de golpe.
- [ ] Un fantasma liberado con `exitedPen: false` sigue la ruta BFS a `PEN_EXIT` de SPEC 02 con la puerta transitable y pasa a `exitedPen: true` en la primera celda alineada con `y <= 11`.
- [ ] Los cuatro fantasmas salen de la pen; tras salir, la puerta (tile `3`) les queda bloqueada y ninguno vuelve a las celdas interiores de la pen.
- [ ] Fuera de la pen se conserva el comportamiento de SPEC 01: BFS de `aggressive` hacia Pac-Man, distancia Manhattan de `ambusher` y `flanker`, y elección aleatoria de `random`, todos con la puerta bloqueada.
- [ ] Al perder una vida, `resetPositions` pone `elapsedMs: 0`, `lastTime: null`, `exitedPen: false`, posiciones iniciales y `dir: 'up'`; los cuatro repiten la salida escalonada.
- [ ] Al pulsar Reiniciar, `createGame()` restaura el reloj y los fantasmas, y la salida escalonada se repite desde el rojo.
- [ ] Se conservan `PACMAN_SPEED = 0.125` y `GHOST_SPEED = 0.1`, y las reglas existentes: 3 vidas, colisión a menos de 0.5 celdas, 10 puntos por dot, victoria al agotar los dots y derrota al quedarse sin vidas.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas; `src/js/maze.js` no cambia.
- [ ] La consola del navegador no muestra errores al cargar, jugar, esperar la salida escalonada, perder una vida y reiniciar.

## Decisiones

- **Sí:** reloj de tiempo real con `performance.now()` acumulado en `elapsedMs`, como pidió el usuario, en lugar de frames o dots. Los milisegundos transcurridos son independientes de la tasa de refresco.
- **Sí:** retrasos de 0, 2000, 4000 y 6000 ms para `aggressive`, `ambusher`, `flanker` y `random`, en el orden de `GHOST_STARTS`. El usuario confirmó "2 segundos por cada fantasma" como 0/2/4/6 s y que el rojo arranca de inmediato.
- **Sí:** `GHOST_RELEASE_DELAYS` indexado por `kind` en `src/js/game.js`. Sigue la convención de los roles de SPEC 01 y deja `src/js/maze.js` limitado a geometría.
- **Sí:** un único reloj de partida (`elapsedMs`, `lastTime`) compartido por los cuatro fantasmas. Evita cuatro temporizadores y callbacks `setTimeout` que puedan sobrevivir a un reinicio o una pérdida de vida.
- **Sí:** descartar deltas mayores de `MAX_FRAME_DELTA_MS = 100`. Si la pestaña queda oculta, el primer frame al volver no libera a todos los fantasmas de golpe, como pidió el usuario; 100 ms cubre frames de hasta 10 fps.
- **Sí:** los fantasmas en espera quedan totalmente quietos en su celda de `GHOST_STARTS`, con `dir: 'up'` y `exitedPen: false`. Es lo más simple y coincide con la opción elegida.
- **Sí:** reiniciar reloj y fantasmas en `resetPositions()` y `createGame()`. Cada vida y cada partida nueva repiten la secuencia escalonada completa, como pidió el usuario.
- **Sí:** inicializar `lastTime` en el primer `update` con delta 0. El rojo, con retraso 0, sale en el primer update jugable, tal como se confirmó, sin necesitar un flag adicional de "reloj iniciado".
- **No:** contadores en frames, contadores de dots o salida encadenada a que el fantasma anterior cruce la puerta. El usuario eligió tiempo real y tiempos fijos desde el inicio.
- **No:** animación de espera, movimiento por la pen o colisiones entre fantasmas. Quedan fuera de alcance.
- **No:** cambios al laberinto, velocidades, UI, reglas de juego o carga de scripts.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| `resetPositions()` no reinicia `elapsedMs` o `lastTime` y la siguiente vida libera fantasmas de inmediato o sin escalonar. | Reiniciar ambos campos en `resetPositions()` y verificar la repetición de la secuencia tras perder una vida. |
| Ocultar la pestaña acumula un delta enorme y libera a los cuatro fantasmas a la vez al volver. | Descartar deltas mayores de `MAX_FRAME_DELTA_MS`; probar ocultando la pestaña más de 6 s. |
| Un frame lento en primer plano supera 100 ms y descuenta tiempo, retrasando la liberación. | Aceptado: el desfase es de como máximo un frame descartado y evita saltos mayores; 100 ms permite hasta 10 fps. |
| La condición de espera bloquea también a un fantasma ya liberado que aún no ha marcado `exitedPen: true`. | La condición exige `elapsedMs < GHOST_RELEASE_DELAYS[ g.kind ]`; al liberarse, `elapsedMs` ya no baja hasta el siguiente reset, así que el fantasma sigue avanzando con BFS. |
| Un fantasma con retraso 0 queda bloqueado si se usa `<=` en lugar de `<`. | Usar `elapsedMs < delay`; con `elapsedMs = 0` y retraso `0`, la condición de espera es falsa y el rojo avanza en el primer update. |
| Los tiempos reales varían ligeramente según el frame en que `update` observa el umbral. | Los criterios permiten una tolerancia de un frame y los retrasos de 2 s son muy superiores a 16.7 ms. |

## Qué **no** está en esta spec

- Salida basada en dots comidos o encadenada a la salida del fantasma anterior.
- Animación de espera o movimiento de los fantasmas dentro de la pen.
- Fantasmas en estado de ojos que vuelven a la pen.
- Power pellets, modo asustado y comer fantasmas.
- BFS para `ambusher` o `flanker` fuera de la pen.
- Colisiones o separación entre fantasmas.
- Menú o botón de pausa explícito.
- Cambios al laberinto, velocidades, puntuación, vidas, UI, controles o carga de scripts.
- Pruebas automatizadas o herramientas de build.

Cada una de esas ideas, si llega, va en su propia spec.
