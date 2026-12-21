# SPEC 06 — Modo asustado de los fantasmas

> **Status:** Implemented
> **Depends on:** SPEC 01, SPEC 02, SPEC 03, SPEC 04, SPEC 05
> **Date:** 2026-12-21
> **Objective:** Añadir el modo asustado de 6 segundos que activa cada power pellet, con fantasmas azules que se mueven al azar y más lentos, aviso parpadeante en los últimos 2 segundos y reinicio al perder una vida, sin permitir aún comerlos.

## Alcance

**In:**

- Definir en `src/js/game.js` las constantes `FRIGHTENED_DURATION_MS = 6000` y `FRIGHTENED_GHOST_SPEED = 0.05`.
- Añadir `frightenedUntilMs: 0` al estado de la partida y `frightened: false` a cada fantasma.
- Al comer un power pellet, fijar `frightenedUntilMs = game.elapsedMs + FRIGHTENED_DURATION_MS`; si ya había modo asustado, reiniciar el contador a 6000 ms.
- Hacer que los fantasmas que ya han salido de la pen (`exitedPen: true`) pasen a `frightened: true`, bajen a `speed = FRIGHTENED_GHOST_SPEED` e inviertan su dirección una vez al entrar en modo asustado.
- No asustar a los fantasmas que siguen dentro de la pen (`exitedPen: false`); si el modo sigue activo cuando cruzan a una celda alineada con `y <= 11`, pasan a estar asustados en ese momento.
- Caducar el modo al inicio del tick en que `game.elapsedMs >= game.frightenedUntilMs`, poniendo `frightenedUntilMs = 0` y `frightened = false` en todos los fantasmas, sin invertir direcciones.
- Mientras un fantasma está asustado, elegir al azar en cada celda alineada entre `ghostChoices( grid, g, false )`, ignorando su rol.
- Conservar la alineación en celdas enteras al cambiar de velocidad: al caducar el modo, el fantasma mantiene `0.05` hasta su siguiente celda alineada y ahí recupera `GHOST_SPEED`.
- Mantener en esta spec la regla de colisión actual: tocar un fantasma asustado sigue restando una vida; SPEC 07 sustituirá esa regla por comérselo.
- Reiniciar `frightenedUntilMs`, `frightened` y las velocidades en `resetPositions()` y `createGame()`.
- Dibujar el cuerpo de los fantasmas asustados de azul `#2121ff` y alternar con blanco `#ffffff` cada 200 ms durante los últimos 2000 ms de modo asustado, usando el tiempo jugable restante.
- Conservar sin cambios las reglas de SPEC 01–05: roles, salida escalonada de 0/2/4/6 s, puerta, túnel, tick fijo de 60 Hz, power pellets, puntos, victoria, vidas y colisiones.

**Out of scope (para futuras specs):**

- Comer fantasmas asustados, combos de 200/400/800/1600 puntos, ojos que vuelven a la pen y renacimiento (futura SPEC 07).
- Cambiar en esta spec la colisión con un fantasma asustado; sigue restando vida hasta SPEC 07.
- Modos scatter/chase, tablas de duración o velocidad por nivel, frutas, vidas extra o puntuaciones adicionales.
- Contador de combo o estado asustado en el HUD, textos, sonidos, partículas u otras animaciones.
- Cambios a las posiciones o puntos de los power pellets, al laberinto, a los retrasos de salida, a los roles de los fantasmas o a la condición de victoria.
- Pausa, menú, controles o pantallas.
- Persistencia entre sesiones.
- Cambios a `src/js/maze.js`, `src/index.html`, `src/js/main.js` o `src/css/style.css`; scripts nuevos, módulos ES, dependencias, build o pruebas automatizadas.

## Modelo de datos

Esta feature añade un contador de tiempo al estado de la partida, una bandera por fantasma y constantes de movimiento y dibujo. No añade persistencia.

```js
// src/js/game.js — constantes del modo asustado
const FRIGHTENED_DURATION_MS = 6000;  // ms de tiempo jugable
const FRIGHTENED_GHOST_SPEED = 0.05;  // celdas/tick; alinea cada 20 ticks (3 celdas/s)

// src/js/game.js — estado que devuelve createGame()
{
  frightenedUntilMs: 0, // fin del modo en la escala de elapsedMs; 0 = inactivo
  ghosts: [
    {
      x: 12, y: 14, dir: 'up', speed: GHOST_SPEED,
      kind: 'aggressive', exitedPen: false,
      frightened: false,
    },
    // ... los otros tres fantasmas de GHOST_STARTS
  ],
  // ... resto del estado de SPEC 01–05 sin cambios
}

// src/js/render.js — colores y aviso parpadeante
const FRIGHTENED_COLOR = '#2121ff';
const FRIGHTENED_FLASH_COLOR = '#ffffff';
const FRIGHTENED_FLASH_MS = 2000;
const FRIGHTENED_FLASH_INTERVAL_MS = 200;
```

Convenciones:

- El modo asustado está activo mientras `game.frightenedUntilMs > 0 && game.elapsedMs < game.frightenedUntilMs`.
- `frightenedUntilMs` se expresa en la misma escala que `elapsedMs`: al comer un power pellet en el tick actual vale `game.elapsedMs + 6000`; otro power pellet lo sobrescribe con `game.elapsedMs + 6000` aunque el modo ya estuviera activo.
- El temporizador solo avanza con `elapsedMs`, es decir, con ticks de simulación mientras `game.state === 'playing'`; no avanza en `start`, `won` o `lost`, ni con deltas descartados de más de 100 ms.
- Orden de cada tick en `update(game)`: (1) `elapsedMs += SIM_STEP_MS`; (2) caducar el modo si corresponde; (3) `movePacman()`, que puede comer un power pellet y activar o recargar el modo; (4) mover fantasmas; (5) colisiones; (6) comprobar victoria o derrota.
- Al comer un power pellet: `frightenedUntilMs = game.elapsedMs + FRIGHTENED_DURATION_MS`. Cada fantasma con `exitedPen: true` y `frightened: false` pasa a `frightened: true`, recibe `speed = FRIGHTENED_GHOST_SPEED` e invierte `dir` con `OPPOSITE[ g.dir ]`. Los fantasmas con `frightened: true` solo conservan su estado y su dirección mientras se recarga el temporizador. Los fantasmas con `exitedPen: false` no cambian.
- Al caducar el modo (inicio del tick con `frightenedUntilMs > 0 && elapsedMs >= frightenedUntilMs`): `frightenedUntilMs = 0` y `frightened = false` en todos los fantasmas. No se invierte ninguna dirección.
- Un fantasma que cruza la puerta hacia `y <= 11` mientras el modo sigue activo pasa a `frightened: true` y `speed = 0.05` en esa celda alineada, antes de `decideGhost()`; no invierte la dirección. Si el modo ya caducó, sale como fantasma normal.
- `g.frightened` solo es `true` para fantasmas fuera de la pen con el modo activo. Un fantasma que acaba de salir del modo asustado puede seguir con `g.speed = 0.05` hasta su siguiente celda alineada aunque `g.frightened` ya sea `false`.
- Cambio de velocidad y alineación: entrar en modo asustado puede pasar de `0.1` a `0.05` a mitad de celda porque todo múltiplo de `0.1` también es múltiplo de `0.05` y se alcanza una celda entera en 20 ticks o menos. Al caducar el modo, `g.speed` no vuelve a `0.1` a mitad de celda: en la siguiente celda alineada, `moveGhost()` pone `g.speed = GHOST_SPEED` antes de decidir y avanzar. Si el fantasma ya está alineado cuando caduca el modo, recupera `0.1` en ese mismo tick.
- `decideGhost(game, g)`: si `g.frightened` es `true`, elige `ghostChoices( grid, g, false )[ Math.floor( Math.random() * choices.length ) ]` y sale antes de las ramas de rol. La puerta sigue bloqueada y se mantiene la prohibición de girar 180° salvo en callejones sin salida.
- `resetPositions()` pone `frightenedUntilMs = 0`, `frightened = false` y `speed = GHOST_SPEED` en los cuatro fantasmas, además de reiniciar posiciones, `dir`, `exitedPen` y relojes. No restaura el grid ni los contadores de SPEC 05.
- `createGame()` devuelve `frightenedUntilMs: 0` y los cuatro fantasmas con `frightened: false` y `speed: GHOST_SPEED`.
- Render: solo los fantasmas con `g.frightened === true` usan el aspecto asustado; los demás conservan `GHOST_COLORS[ g.kind ]`. Se conserva la forma actual de `drawGhost` y sus ojos; solo cambia el color del cuerpo.
- Aviso parpadeante: con `remaining = game.frightenedUntilMs - game.elapsedMs`, si `remaining > FRIGHTENED_FLASH_MS` el cuerpo es `FRIGHTENED_COLOR`; si `0 < remaining <= FRIGHTENED_FLASH_MS`, se calcula `phase = Math.floor( ( FRIGHTENED_FLASH_MS - remaining ) / FRIGHTENED_FLASH_INTERVAL_MS )` y se usa `FRIGHTENED_COLOR` si `phase` es par o `FRIGHTENED_FLASH_COLOR` si es impar. Son 10 ventanas de 200 ms (5 azules y 5 blancas) al final de los 6000 ms.
- El aviso usa `elapsedMs` y `frightenedUntilMs`, no el `nowMs` de render; por eso avanza solo con tiempo jugable y se congela si la partida sale de `'playing'`.

## Plan de implementación

1. **Activar el modo asustado, su comportamiento y el color azul.** En `src/js/game.js`, definir `FRIGHTENED_DURATION_MS = 6000` y `FRIGHTENED_GHOST_SPEED = 0.05`; añadir `frightenedUntilMs: 0` a `createGame()` y `frightened: false` a cada fantasma. Al consumir un tile `4` en `movePacman()`, fijar `frightenedUntilMs = game.elapsedMs + FRIGHTENED_DURATION_MS` y, por cada fantasma con `exitedPen: true` y `frightened: false`, marcarlo asustado, poner `speed = FRIGHTENED_GHOST_SPEED` e invertir `dir`; los que ya estaban asustados solo recargan el temporizador y los de la pen no cambian. En `update()`, tras sumar `SIM_STEP_MS` a `elapsedMs` y antes de `movePacman()`, caducar el modo si `elapsedMs >= frightenedUntilMs`: poner `frightenedUntilMs = 0` y `frightened = false` en todos los fantasmas. En `moveGhost()`, cuando un fantasma sale de la pen (`exitedPen` pasa a `true` con `y <= 11`) y el modo sigue activo, marcarlo asustado y bajar su velocidad; mientras `frightened` sea `true`, mantener `speed = 0.05`; cuando deje de estarlo, conservar `0.05` hasta la siguiente celda alineada y ahí restaurar `GHOST_SPEED` antes de decidir y avanzar. En `decideGhost()`, si `g.frightened` es `true`, elegir al azar entre `ghostChoices( grid, g, false )` antes de las ramas de rol. En `resetPositions()`, poner `frightenedUntilMs = 0`, `frightened = false` y `speed = GHOST_SPEED` en los cuatro fantasmas. En `src/js/render.js`, definir `FRIGHTENED_COLOR = '#2121ff'`, usar ese color para el cuerpo cuando `g.frightened` sea `true` y conservar `GHOST_COLORS` para el resto. Prueba manual: comer un power pellet y comprobar que los fantasmas ya fuera se vuelven azules, invierten una vez su dirección y se mueven al azar más despacio; que los que salen de la pen durante el modo se vuelven azules al salir; que a los ~6 s vuelven a su color y rol y retoman `0.1` sin quedarse atascados ni atravesar muros; que comer otro power pellet antes de tiempo recarga el contador sin invertir de nuevo a los ya asustados; que perder una vida reinicia el modo y las velocidades; y que tocar un fantasma azul sigue restando vida en esta spec. Consola sin errores.

2. **Añadir el aviso parpadeante de los últimos 2 segundos.** En `src/js/render.js`, definir `FRIGHTENED_FLASH_COLOR = '#ffffff'`, `FRIGHTENED_FLASH_MS = 2000` y `FRIGHTENED_FLASH_INTERVAL_MS = 200`. Para cada fantasma asustado, calcular `remaining = game.frightenedUntilMs - game.elapsedMs`; si `remaining > 2000`, usar `FRIGHTENED_COLOR`; si no, alternar `FRIGHTENED_COLOR` y `FRIGHTENED_FLASH_COLOR` cada 200 ms con la fase indicada en el modelo de datos. No tocar `update()`, `elapsedMs` ni `nowMs`. Prueba manual: a 60 Hz y a 120 Hz, comprobar que los fantasmas asustados son azules durante los primeros ~4 s y que en los últimos ~2 s alternan azul y blanco cada ~200 ms, con 5 ventanas de cada color; que comer otro power pellet devuelve el aviso al inicio de los 6 s; que al caducar el modo o perder una vida desaparece el aviso y vuelven los colores de rol; que el parpadeo se congela si la partida termina y no cambia la simulación; consola sin errores.

## Criterios de aceptación

- [ ] `createGame()` incluye `frightenedUntilMs: 0` y cuatro fantasmas con `frightened: false` y `speed: GHOST_SPEED`; `resetPositions()` reinicia `frightenedUntilMs`, `frightened` y `speed` en los cuatro.
- [ ] Comer un power pellet en un tick con `elapsedMs = t` fija `frightenedUntilMs = t + 6000`; el modo está activo mientras `elapsedMs < frightenedUntilMs`.
- [ ] Comer otro power pellet mientras el modo sigue activo sobrescribe `frightenedUntilMs` con `elapsedMs + 6000`, aunque quede poco tiempo para caducar.
- [ ] Desde el mismo tick en que se come el power pellet, los fantasmas con `exitedPen: true` pasan a `frightened: true`, `speed: 0.05` e invierten `dir` exactamente una vez.
- [ ] Comer otro power pellet mientras el modo sigue activo no vuelve a invertir la dirección de los fantasmas que ya estaban asustados; solo refresca el temporizador.
- [ ] Los fantasmas con `exitedPen: false` no se asustan al comer un power pellet y conservan su ruta de salida; si el modo sigue activo cuando alcanzan una celda alineada con `y <= 11`, pasan a `frightened: true` y `speed: 0.05` antes de decidir su dirección en esa celda, sin invertir la dirección.
- [ ] Una vez fuera de la pen, un fantasma asustado elige en cada celda alineada una dirección al azar entre `ghostChoices( grid, g, false )`, sin usar su rol, con la puerta bloqueada y sin girar 180° salvo en callejones sin salida.
- [ ] Un fantasma asustado avanza a `0.05` celdas/tick (≈3 celdas/s) y vuelve a alinear en celdas enteras como máximo cada 20 ticks; en un tramo recto sostenido su velocidad media es ≈3 celdas/s con tolerancia de un tick.
- [ ] El modo asustado dura ≈6000 ms de tiempo jugable (360 ticks con tolerancia de un tick) desde el último power pellet comido, tanto a 60 Hz como a 120 Hz; no avanza en `start`, `won`, `lost` ni con deltas descartados de más de 100 ms.
- [ ] Al caducar el modo, el tick que satisface `elapsedMs >= frightenedUntilMs` empieza poniendo `frightenedUntilMs = 0` y `frightened = false` en todos los fantasmas, sin invertir direcciones.
- [ ] Tras caducar el modo, un fantasma que estaba asustado conserva `speed = 0.05` hasta su siguiente celda alineada; en esa celda recupera `GHOST_SPEED` antes de decidir y avanzar, retoma su rol normal y no se queda desalineado ni atraviesa muros. Si ya estaba alineado, recupera `0.1` en ese mismo tick.
- [ ] Si en el mismo tick caduca el modo y Pac-Man come otro power pellet, primero se limpia el estado asustado y después el nuevo power pellet lo activa de nuevo y aplica la inversión y la velocidad correspondientes.
- [ ] En esta spec, la colisión de Pac-Man con un fantasma asustado sigue restando una vida exactamente como antes: si quedan vidas, `resetPositions()` deja `frightenedUntilMs: 0`, `frightened: false` y `speed: GHOST_SPEED`; si no quedan, la partida pasa a `'lost'`.
- [ ] Al pulsar Reiniciar, `createGame()` restaura `frightenedUntilMs: 0`, los cuatro fantasmas con `frightened: false` y `speed: GHOST_SPEED`, y el resto del estado inicial de SPEC 01–05.
- [ ] Un fantasma con `frightened: true` se dibuja con cuerpo `#2121ff` y la misma forma y ojos que antes; un fantasma con `frightened: false` usa el color de su rol de `GHOST_COLORS`, aunque todavía tenga `speed = 0.05` por estar terminando de volver a la velocidad normal.
- [ ] Durante los primeros 4000 ms de modo asustado (`remaining > 2000`), el cuerpo es `#2121ff`; en los últimos 2000 ms alterna `#2121ff` y `#ffffff` en ventanas de 200 ms, con 5 ventanas de cada color y tolerancia de un tick.
- [ ] El aviso parpadeante usa `elapsedMs` y `frightenedUntilMs`, no `nowMs`; se ve igual a 60 Hz y a 120 Hz, se reinicia con cada power pellet y se congela cuando la partida deja de estar en `'playing'`.
- [ ] El render del modo asustado no modifica `game.state`, `elapsedMs`, `accumulatorMs`, posiciones, contadores ni reglas de juego.
- [ ] Se conservan las reglas de SPEC 01–05: tick fijo de 60 Hz, `PACMAN_SPEED = 0.125`, `GHOST_SPEED = 0.1`, salida escalonada de 0/2/4/6 s, roles y BFS, puerta, túnel, 3 vidas, colisiones a menos de 0.5 celdas, 10 puntos por dot, 50 por power pellet, cuatro power pellets en las esquinas clásicas, parpadeo de power pellets y victoria al comer todos los coleccionables.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas; `src/js/maze.js`, `src/js/main.js`, `src/index.html` y `src/css/style.css` no cambian.
- [ ] La consola del navegador no muestra errores al cargar, comer power pellets, ver fantasmas asustados y su aviso a 60 Hz y 120 Hz, perder una vida, ganar y reiniciar.

## Decisiones

- **Sí:** dividir el comportamiento clásico en tres specs y dejar en esta solo el modo asustado. El usuario confirmó la división; comer fantasmas, combos y ojos quedan para SPEC 07, y la colisión con un fantasma asustado sigue restando vida hasta entonces.
- **Sí:** duración de 6000 ms de tiempo jugable y recarga completa con cada power pellet. El usuario eligió 6 s con recarga; usar `elapsedMs` mantiene el temporizador atado a los ticks de 60 Hz y a los deltas descartados de SPEC 04.
- **Sí:** movimiento aleatorio y velocidad `0.05` celdas/tick (3 celdas/s). El usuario eligió la opción clásica; `0.05` alinea cada 20 ticks y conserva la condición de que los actores pisen celdas enteras.
- **Sí:** inversión de dirección solo al pasar de no asustado a asustado en un fantasma que ya está fuera. El usuario confirmó una inversión al empezar el modo; recargar el modo con otro power pellet no vuelve a invertir a los ya asustados y evita oscilaciones repetidas.
- **Sí:** los fantasmas de la pen no se asustan dentro; se asustan al cruzar a `y <= 11` si el modo sigue activo. El usuario eligió esta opción; preserva la ruta de salida de SPEC 02 y el retraso escalonado de SPEC 03.
- **Sí:** un único `frightenedUntilMs` global y una bandera `frightened` por fantasma. El tiempo compartido implementa la recarga de 6 s con un solo contador, y la bandera permite que unos fantasmas salgan del modo antes (los de la pen) y prepara el estado de ojos de SPEC 07.
- **Sí:** conservar `0.05` hasta la siguiente celda alineada al caducar el modo. Cambiar a `0.1` a mitad de celda dejaría posiciones con residuo de `0.05` que nunca volverían a alinear, rompiendo giros y colisiones.
- **Sí:** aviso azul/blanco en los últimos 2000 ms, en ventanas de 200 ms, calculado con tiempo jugable restante. El usuario lo confirmó; usar `elapsedMs` en lugar de `nowMs` mantiene el aviso sincronizado con el fin real del modo y detenido cuando la simulación no avanza.
- **Sí:** reiniciar todo el estado asustado en `resetPositions()` y `createGame()`. `elapsedMs` vuelve a 0 al perder una vida; sin limpiar `frightenedUntilMs` y las banderas, la siguiente vida arrancaría con fantasmas asustados o con tiempos incoherentes.
- **No:** comer fantasmas o cambiar la colisión en esta spec. Es la frontera acordada con SPEC 07.
- **No:** modos scatter/chase, tablas por nivel, HUD adicional, sonidos, pausa, persistencia, pruebas automatizadas o dependencias. Quedan fuera de alcance.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Al caducar el modo a mitad de celda, cambiar de `0.05` a `0.1` deja un residuo de `0.05` y el fantasma nunca vuelve a alinear. | Mantener `0.05` hasta la siguiente celda alineada y restaurar `GHOST_SPEED` en la rama alineada de `moveGhost()`; probar caducidad con fantasmas en celdas y entre celdas. |
| `resetPositions()` no limpia `frightenedUntilMs` o las banderas y, como `elapsedMs` vuelve a 0, la siguiente vida empieza asustada o con tiempos imposibles. | Reiniciar `frightenedUntilMs`, `frightened` y `speed` en `resetPositions()` y verificar el criterio tras perder una vida. |
| El temporizador usa `nowMs`, el acumulador o tiempo real en vez de `elapsedMs` y el modo dura distinto a 60 y 120 Hz o avanza con la pestaña oculta. | Calcular la caducidad solo con `elapsedMs` dentro de `update()` y verificar 6 s jugables a 60/120 Hz y con deltas descartados. |
| Los fantasmas de la pen se marcan asustados antes de salir y dejan de seguir la ruta de salida o el retraso escalonado. | Marcar `frightened` en `moveGhost()` solo al cruzar a `y <= 11`; no tocar la condición de retraso de SPEC 03. El fantasma elige dirección ese mismo tick, sin invertir. |
| Un power pellet comido en el mismo tick en que caduca el modo deja el estado en un orden ambiguo. | Caducar antes de `movePacman()`; si se come un power pellet en ese tick, se limpia primero y se activa de nuevo después. Verificar el caso en aceptación. |
| El aviso parpadeante se implementa con `nowMs` y se desincroniza del temporizador o sigue parpadeando tras ganar o perder. | Calcular el color con `frightenedUntilMs - elapsedMs` en `render.js` y comprobar que se congela fuera de `'playing'`. |
| La colisión con un fantasma azul sigue restando vida en esta spec y parece un fallo. | Es el comportamiento acordado hasta SPEC 07; queda documentado en alcance, decisiones y criterios, y SPEC 07 lo sustituye explícitamente. |
| El render usa una condición distinta de `g.frightened` y pinta de azul a un fantasma que ya terminó el modo pero sigue a `0.05` hasta alinearse. | Elegir el color solo por `g.frightened`; el estado de velocidad residual no altera el aspecto. |

## Qué **no** está en esta spec

- Comer fantasmas asustados, combos de 200/400/800/1600 puntos, ojos que vuelven a la pen y renacimiento (futura SPEC 07).
- Cambiar la colisión con un fantasma asustado; en esta spec sigue restando vida.
- Modos scatter/chase, tablas de duración o velocidad por nivel, frutas, vidas extra o puntuaciones adicionales.
- Contador de combo o estado asustado en el HUD, textos, sonidos, partículas u otras animaciones.
- Cambios a las posiciones o puntos de los power pellets, al laberinto, a los retrasos de salida, a los roles o a la condición de victoria.
- Pausa, menú, controles o pantallas.
- Persistencia entre sesiones.
- Cambios a `src/js/maze.js`, `src/index.html`, `src/js/main.js` o `src/css/style.css`, scripts nuevos, módulos ES, dependencias, build o pruebas automatizadas.

Cada una de esas ideas, si llega, va en su propia spec.
