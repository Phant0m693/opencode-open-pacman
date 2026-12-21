# SPEC 07 — Comer fantasmas y ojos que vuelven a la pen

> **Status:** Implemented
> **Depends on:** SPEC 01, SPEC 02, SPEC 03, SPEC 04, SPEC 05, SPEC 06
> **Date:** 2026-12-21
> **Objective:** Permitir que Pac-Man coma fantasmas asustados con combos de 200, 400, 800 y 1600 puntos y que los fantasmas comidos vuelvan como ojos a la pen, renazcan y salgan de nuevo para reanudar su rol.

## Alcance

**In:**

- Definir en `src/js/maze.js` la celda `PEN_REVIVE = { x: 13, y: 14 }` y exponerla como `window.PEN_REVIVE`.
- Definir en `src/js/game.js` las constantes `EYES_SPEED = 0.2` y `GHOST_EAT_SCORES = [ 200, 400, 800, 1600 ]`.
- Añadir `ghostCombo: 0` al estado de la partida y `eyes: false` a cada fantasma.
- Reiniciar `ghostCombo` a 0 cada vez que se come un power pellet, al caducar el modo asustado, al perder una vida y al crear una partida nueva.
- Al comer un power pellet, no asustar ni invertir a los fantasmas que ya son ojos.
- Al colisionar con un fantasma asustado, comerlo en lugar de perder una vida: sumar la puntuación del combo, incrementar `ghostCombo`, poner `frightened = false` y `eyes = true`.
- Mantener la colisión con fantasmas normales como mortal y con prioridad sobre los fantasmas asustados si ambas ocurren en el mismo tick; ignorar las colisiones con ojos.
- Hacer que los ojos vuelvan a la pen por la ruta más corta a `PEN_REVIVE`, con la puerta transitable y a `0.2` celdas/tick una vez alcanzan una celda alineada.
- Hacer que al llegar a `PEN_REVIVE` el fantasma renazca y empiece a salir de la pen en el mismo tick, sin esperar su retraso de salida; si el modo asustado sigue activo al cruzar a `y <= 11`, se asusta según SPEC 06.
- Dibujar a los fantasmas en estado de ojos solo con sus ojos, sin cuerpo ni aviso parpadeante.
- Conservar sin cambios las reglas de SPEC 01–06: roles, salida escalonada de 0/2/4/6 s, puerta, túnel, tick fijo de 60 Hz, power pellets, puntos, modo asustado de 6 s, aviso parpadeante, vidas, victoria y derrota.

**Out of scope (para futuras specs):**

- Cambiar la duración, velocidad, movimiento aleatorio, inversión o aviso parpadeante del modo asustado de SPEC 06, salvo las interacciones de combo y colisión descritas aquí.
- Modos scatter/chase, tablas de duración o velocidad por nivel, frutas, vidas extra o puntuaciones adicionales.
- Esperas o animaciones de renacimiento dentro de la pen, movimiento de los ojos dentro de la pen o vueltas por la casa antes de salir.
- Colisiones o separación entre fantasmas.
- Mostrar el combo en el HUD, textos, sonidos, partículas u otras animaciones.
- Cambios a las posiciones o puntos de los power pellets, al laberinto, a los retrasos de salida, a los roles o a la condición de victoria.
- Pausa, menú, controles o pantallas.
- Persistencia entre sesiones.
- Cambios a `src/index.html`, `src/js/main.js` o `src/css/style.css`; scripts nuevos, módulos ES, dependencias, build o pruebas automatizadas.

## Modelo de datos

Esta feature añade una celda de geometría, dos constantes de juego, un contador de combo y una bandera por fantasma. No añade persistencia.

```js
// src/js/maze.js — celda interior de la pen donde renacen los ojos
const PEN_REVIVE = { x: 13, y: 14 };
window.PEN_REVIVE = PEN_REVIVE;

// src/js/game.js — velocidad de los ojos y puntuación por fantasma comido
const EYES_SPEED = 0.2; // celdas/tick; alinea cada 5 ticks (12 celdas/s)
const GHOST_EAT_SCORES = [ 200, 400, 800, 1600 ];

// src/js/game.js — estado que devuelve createGame()
{
  ghostCombo: 0, // fantasmas comidos desde el último power pellet
  ghosts: [
    {
      x: 12, y: 14, dir: 'up', speed: GHOST_SPEED,
      kind: 'aggressive', exitedPen: false,
      frightened: false,
      eyes: false,
    },
    // ... los otros tres fantasmas de GHOST_STARTS
  ],
  // ... resto del estado de SPEC 01–06 sin cambios
}

// src/js/render.js — dibujo de ojos
// drawGhostEyes( ctx, g ): dibuja solo los dos ojos, sin cuerpo
```

Convenciones:

- Modos de fantasma: `eyes: true` implica `frightened: false`; `frightened: true` solo ocurre con `exitedPen: true`, `eyes: false` y modo asustado activo; con ambas banderas en `false` el fantasma es normal y usa su rol.
- Al comer un power pellet: `ghostCombo = 0`, se recarga `frightenedUntilMs = game.elapsedMs + 6000` y se aplica SPEC 06 solo a los fantasmas con `exitedPen: true`, `frightened: false` y `eyes: false`. Los ojos y los fantasmas de la pen no se asustan ni invierten su dirección.
- Al caducar el modo asustado: `frightenedUntilMs = 0`, `ghostCombo = 0` y `frightened = false` en todos los fantasmas; los ojos no cambian su estado, su velocidad ni su ruta.
- Puntuación: al comer un fantasma asustado se usa `GHOST_EAT_SCORES[ Math.min( game.ghostCombo, 3 ) ]` y después `game.ghostCombo++`. El primer fantasma del modo da 200, el segundo 400, el tercero 800 y el cuarto o posterior 1600, sin producir `undefined` ni `NaN`.
- Al comer un fantasma asustado: `g.frightened = false` y `g.eyes = true`; se conservan `x`, `y`, `dir`, `exitedPen` y `speed` actuales. Si el fantasma estaba entre celdas, sigue avanzando a su velocidad actual (normalmente `0.05`) hasta la siguiente celda alineada.
- Ojos: en cada celda alineada, si no están en `PEN_REVIVE`, ponen `speed = EYES_SPEED` y eligen con `bfsFirstStep( grid, from, PEN_REVIVE, eyeChoices( grid, g ), true )`. `eyeChoices( grid, g )` devuelve todas las direcciones de `DIRS` permitidas por `canMove( grid, g.x, g.y, dir, 'ghost', true )`, incluida la opuesta a `g.dir`. Así los ojos toman en cada celda el primer paso de una ruta mínima real a la pen, con la puerta transitable, y no quedan obligados a seguir de frente.
- Velocidad de ojos y alineación: al pasar a ojos entre celdas no se cambia la velocidad hasta la siguiente celda alineada; en ella se pone `0.2` (múltiplo exacto que alinea cada 5 ticks). Si el fantasma ya está alineado al ser comido, el cambio se aplica en su siguiente celda alineada. `0.2` celdas/tick equivalen a 12 celdas/s.
- Puerta: en `moveGhost()` y en las decisiones de ojos se usa `doorOpen = g.eyes || !g.exitedPen`; los ojos y los fantasmas que aún no han salido pueden cruzar la puerta, mientras que un fantasma normal o asustado con `exitedPen: true` la tiene bloqueada.
- Renacimiento: cuando un fantasma con `eyes: true` está en una celda alineada en `PEN_REVIVE`, en ese mismo tick se pone `eyes = false`, `frightened = false`, `exitedPen = false`, `dir = 'up'` y `speed = GHOST_SPEED`, y conserva la posición `(13, 14)`. A continuación, en ese mismo tick, `decideGhost()` elige la ruta de salida a `PEN_EXIT` con la puerta abierta y el fantasma empieza a moverse a `0.1`. No espera `GHOST_RELEASE_DELAYS[ g.kind ]`: cuando un fantasma llega a ser comido ya estaba fuera de la pen, así que `elapsedMs` superó su retraso, y `elapsedMs` no disminuye dentro de una vida.
- Al salir de la pen, si el modo asustado sigue activo cuando el fantasma renacido alcanza una celda alineada con `y <= 11`, se aplica SPEC 06: `frightened = true`, `speed = 0.05`, sin invertir la dirección y eligiendo dirección al azar en esa celda. Si el modo ya caducó, sale como fantasma normal y retoma su rol.
- Colisiones en `update(game)`, después de mover Pac-Man y los fantasmas: (1) primero se recorren los fantasmas peligrosos (`!g.frightened && !g.eyes`) en el orden de `game.ghosts`; si alguno colisiona, se pierde vida, se aplica `resetPositions()` o `'lost'` y se corta el tick como hasta ahora, sin comer fantasmas asustados en ese tick; (2) si no hubo colisión peligrosa, se recorren los fantasmas comestibles (`g.frightened && !g.eyes`) en el orden de `game.ghosts` y se comen todos los que colisionen, sumando puntos e incrementando `ghostCombo` en secuencia; (3) los ojos se ignoran en ambas pasadas.
- Varios fantasmas asustados en el mismo tick se comen en el orden de `game.ghosts` (`aggressive`, `ambusher`, `flanker`, `random`) y reciben puntuaciones consecutivas.
- `resetPositions()` pone `ghostCombo = 0`, `eyes = false`, `frightened = false`, `speed = GHOST_SPEED`, `frightenedUntilMs = 0`, posiciones iniciales, `dir = 'up'` y `exitedPen = false`. No reinicia `score`, `lives`, `game.grid`, `dotsRemaining` ni `powerPelletsRemaining`.
- `createGame()` devuelve `ghostCombo: 0`, `frightenedUntilMs: 0` y los cuatro fantasmas con `eyes: false`, `frightened: false`, `speed: GHOST_SPEED` y `exitedPen: false`.
- Render: si `g.eyes` es `true`, se dibujan solo los dos ojos actuales (`#fff` con pupilas `#0000bb`) mirando según `g.dir`, sin cabeza, falda, color de rol ni aviso parpadeante. Si `g.eyes` es `false`, se aplica el aspecto de SPEC 06: azul o azul/blanco si `g.frightened`, o `GHOST_COLORS[ g.kind ]` en caso normal.

## Plan de implementación

1. **Añadir el estado de ojos, su retorno a la pen, el renacimiento y su dibujo.** En `src/js/maze.js`, definir `PEN_REVIVE = { x: 13, y: 14 }` y exponerlo como `window.PEN_REVIVE`. En `src/js/game.js`, definir `EYES_SPEED = 0.2`; añadir `eyes: false` a cada fantasma en `createGame()` y reiniciarlo en `resetPositions()` junto con `frightened` y `speed`; añadir `eyeChoices( grid, g )`, que devuelve todas las direcciones de `DIRS` para las que `canMove( grid, g.x, g.y, dir, 'ghost', true )` es cierto, incluida la opuesta; en `decideGhost()`, si `g.eyes`, elegir `bfsFirstStep( grid, from, PEN_REVIVE, eyeChoices( grid, g ), true )` y salir antes de las demás ramas. En `moveGhost()`, usar `doorOpen = g.eyes || !g.exitedPen` en `canMove()`; en la rama alineada, si `g.eyes` y está en `PEN_REVIVE`, revivir con `eyes = false`, `frightened = false`, `exitedPen = false`, `dir = 'up'`, `speed = GHOST_SPEED` y continuar en el mismo tick con la salida normal; si sigue siendo ojos y no está en el destino, poner `speed = EYES_SPEED` antes de decidir y avanzar. Si el fantasma está entre celdas, conservar su velocidad actual hasta la siguiente celda alineada. En `src/js/render.js`, añadir `drawGhostEyes( ctx, g )` y usarla en el bucle de `draw()` cuando `g.eyes` sea `true` para dibujar solo los ojos, sin cuerpo. Prueba manual: iniciar, esperar a que un fantasma salga de la pen y, desde la consola del navegador, marcar `game.ghosts[0].eyes = true`; comprobar que se dibuja solo con ojos, que acelera a `0.2` al llegar a una celda, cruza la puerta hacia `(13,14)`, renace con su color de rol y vuelve a salir; repetir con otro fantasma, perder una vida y comprobar que todo vuelve a la normalidad sin errores en consola.

2. **Comer fantasmas asustados, sumar combos y reiniciar el contador.** En `src/js/game.js`, definir `GHOST_EAT_SCORES = [ 200, 400, 800, 1600 ]` y añadir `ghostCombo: 0` a `createGame()`. Reiniciar `ghostCombo = 0` en `resetPositions()`, al caducar el modo asustado y cada vez que se come un power pellet (dentro de la activación o recarga del modo); en el bucle de power pellet, saltar los fantasmas con `eyes: true`. Sustituir la comprobación de colisiones de `update()` por dos pasadas: primero los fantasmas peligrosos (`!g.frightened && !g.eyes`), con la lógica actual de perder vida, `resetPositions()` o `'lost'` y corte del tick; si no hubo colisión peligrosa, recorrer en orden `game.ghosts` los fantasmas asustados (`g.frightened && !g.eyes`) que colisionen, sumar `GHOST_EAT_SCORES[ Math.min( game.ghostCombo, 3 ) ]`, incrementar `ghostCombo`, poner `g.frightened = false` y `g.eyes = true`, y continuar con los demás. No cambiar `x`, `y`, `dir`, `exitedPen` ni `speed` al comer el fantasma. Prueba manual: comer un power pellet, comer fantasmas asustados en el mismo modo y comprobar 200, 400, 800 y 1600 puntos; comer otro power pellet y comprobar que el siguiente vuelve a dar 200; perder una vida y comprobar que el combo se reinicia; comprobar que un fantasma normal sigue restando vida aunque en el mismo tick coincida con uno asustado; que dos fantasmas asustados en el mismo tick se comen en orden y puntúan de forma consecutiva; que tocar unos ojos no hace nada; que el fantasma comido se vuelve ojos y vuelve a la pen, renace y sale; y que la consola queda limpia.

## Criterios de aceptación

- [ ] `src/js/maze.js` define `PEN_REVIVE = { x: 13, y: 14 }` y lo expone como `window.PEN_REVIVE`; las paredes, la puerta, el túnel y las celdas de SPEC 05 no cambian.
- [ ] `createGame()` incluye `ghostCombo: 0` y cuatro fantasmas con `eyes: false`; `resetPositions()` reinicia `ghostCombo`, `eyes`, `frightened`, `speed`, `frightenedUntilMs`, posiciones, `dir` y `exitedPen` sin reiniciar `score`, `lives`, `game.grid` ni los contadores de coleccionables.
- [ ] Comer un power pellet pone `ghostCombo = 0` aunque el modo asustado ya estuviera activo; recarga el temporizador de SPEC 06 y no cambia `frightened`, `dir`, `speed` ni `eyes` de los fantasmas que ya son ojos.
- [ ] Al caducar el modo asustado se pone `ghostCombo = 0`, además de `frightenedUntilMs = 0` y `frightened = false` en los fantasmas no ojos; los ojos conservan `eyes: true`, su velocidad y su ruta.
- [ ] Dentro de un mismo modo asustado, el primer fantasma comido suma 200 puntos, el segundo 400, el tercero 800 y el cuarto o posterior 1600; `ghostCombo` aumenta en 1 por cada fantasma comido y nunca se usa un índice fuera de `GHOST_EAT_SCORES`.
- [ ] Comer otro power pellet reinicia el combo: el siguiente fantasma comido en el modo recargado suma 200 aunque antes se hubieran comido uno o más fantasmas.
- [ ] Perder una vida reinicia `ghostCombo` a 0: tras el reinicio, el primer fantasma comido en el siguiente modo asustado suma 200.
- [ ] Al colisionar con un fantasma asustado, Pac-Man no pierde vida ni se reinician posiciones: el fantasma pasa a `eyes: true`, `frightened: false`, se suma la puntuación que corresponda y se incrementa `ghostCombo`; Pac-Man conserva su posición, dirección y vidas.
- [ ] La colisión con un fantasma normal o no asustado sigue restando una vida exactamente como antes; si en el mismo tick coinciden un fantasma normal y uno o más asustados, se aplica primero la pérdida de vida o derrota y no se come ningún fantasma asustado en ese tick.
- [ ] Si en el mismo tick coinciden dos o más fantasmas asustados, se comen todos en el orden de `game.ghosts` y reciben puntuaciones consecutivas (200, 400, etc.); cada uno queda con `eyes: true` y `frightened: false`.
- [ ] Tocar un fantasma con `eyes: true` no resta vida, no suma puntos y no modifica `ghostCombo`; los ojos pueden solaparse con Pac-Man.
- [ ] Un fantasma comido entre celdas conserva `x`, `y`, `dir`, `exitedPen` y `speed` (normalmente `0.05`) hasta su siguiente celda alineada; en ella ajusta `speed = EYES_SPEED` antes de decidir y avanzar, sin desalinearse ni atravesar muros.
- [ ] Un fantasma con `eyes: true` avanza a `0.2` celdas/tick (≈12 celdas/s), alinea cada 5 ticks y en cada celda alineada elige el primer paso de una ruta mínima BFS a `PEN_REVIVE`, usando todas las direcciones permitidas con la puerta transitable, incluida la contraria a su dirección actual.
- [ ] Desde cualquier celda transitable fuera de la pen, un fantasma con `eyes: true` alcanza `PEN_REVIVE` cruzando la puerta si hace falta; no usa su rol, no es comido, no daña a Pac-Man y no le afectan los power pellets nuevos ni la caducidad del modo asustado.
- [ ] Al llegar a `PEN_REVIVE` en una celda alineada, el fantasma renace con `eyes: false`, `frightened: false`, `exitedPen: false`, `dir: 'up'`, `speed: GHOST_SPEED` y posición `(13, 14)`; en ese mismo tick `decideGhost()` elige la ruta a `PEN_EXIT` con la puerta abierta y el fantasma empieza a moverse a `0.1` sin esperar `GHOST_RELEASE_DELAYS`.
- [ ] Un fantasma renacido cruza la puerta y llega a `y <= 11`; si el modo asustado sigue activo en esa celda alineada, pasa a `frightened: true` y `speed: 0.05` sin invertir la dirección y elige al azar como en SPEC 06; si el modo ya caducó, sale como fantasma normal y retoma su rol.
- [ ] Un fantasma con `eyes: true` se dibuja solo con sus dos ojos (`#fff` y pupilas `#0000bb`) mirando según `g.dir`, sin cuerpo, sin color de rol y sin aviso parpadeante; un fantasma renacido o normal se dibuja con el cuerpo y color que le correspondan según SPEC 06.
- [ ] Se conservan las reglas de SPEC 01–06: tick fijo de 60 Hz, `PACMAN_SPEED = 0.125`, `GHOST_SPEED = 0.1`, salida escalonada de 0/2/4/6 s, roles y BFS, puerta, túnel, 3 vidas, colisiones normales a menos de 0.5 celdas, 10 puntos por dot, 50 por power pellet, modo asustado de 6 s con movimiento aleatorio a `0.05`, aviso parpadeante, cuatro power pellets y victoria al comer todos los coleccionables.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas; `src/js/main.js`, `src/index.html` y `src/css/style.css` no cambian.
- [ ] La consola del navegador no muestra errores al cargar, comer fantasmas con combos, ver ojos volver y renacer, perder una vida con ojos en juego, ganar y reiniciar.

## Decisiones

- **Sí:** dividir el comportamiento clásico en tres specs y dejar en esta la colisión con fantasmas asustados, los combos y el ciclo de ojos. El usuario confirmó esta división y las reglas clásicas de combo y ojos.
- **Sí:** combo 200/400/800/1600 indexado por `ghostCombo`, con tope en 1600 y reinicio al comer un power pellet, al caducar el modo y al perder una vida. El usuario eligió el combo clásico reiniciado por power pellet; reiniciarlo también al caducar y al perder una vida evita arrastrar puntuaciones entre modos o vidas.
- **Sí:** `PEN_REVIVE = { x: 13, y: 14 }` como destino de los ojos. Está dentro de la pen, conecta con la puerta por la columna 13 y sirve como punto de renacimiento uniforme para los cuatro fantasmas.
- **Sí:** los ojos usan BFS con todas las direcciones permitidas, incluida la contraria. `ghostChoices()` prohíbe el giro de 180°; aplicado a ojos les impediría tomar la ruta más corta cuando el camino hacia la pen queda detrás, así que necesitan `eyeChoices()`.
- **Sí:** los ojos pueden cruzar la puerta con `doorOpen = g.eyes || !g.exitedPen`. Mantiene la puerta bloqueada para fantasmas normales y asustados ya salidos, pero permite que los ojos entren a la pen y que el fantasma renacido vuelva a salir.
- **Sí:** los ojos cambian a `0.2` celdas/tick solo en una celda alineada y renacen a `0.1` en `PEN_REVIVE`, que también es una celda alineada. Cambiar de `0.05` a `0.2` a mitad de celda dejaría residuos fraccionarios que nunca alinearían; `0.2` alinea cada 5 ticks y permite volver rápido.
- **Sí:** el fantasma comido se queda quieto en su celda actual en cuanto a estado y conserva su posición y dirección hasta la siguiente celda alineada, donde recalcula la ruta. Evita teletransportes y cambios de dirección instantáneos en medio de una pared o cruce.
- **Sí:** renacimiento inmediato en `PEN_REVIVE`, sin pausa y sin esperar el retraso de salida. El usuario eligió la opción clásica sin pausa de 1000 ms; el argumento de que `elapsedMs` ya superó el retraso del rol garantiza que la condición de SPEC 03 no bloquee al fantasma renacido.
- **Sí:** al cruzar a `y <= 11`, un fantasma renacido se asusta si el modo sigue activo, igual que cualquier fantasma que sale de la pen en SPEC 06. Mantiene una única regla de entrada al modo asustado.
- **Sí:** colisiones peligrosas primero, comestibles después y ojos ignorados. Si un fantasma normal y uno asustado coinciden con Pac-Man en el mismo tick, la vida perdida tiene prioridad y no se come nada; los ojos no son un peligro ni una puntuación.
- **Sí:** los ojos se dibujan solo con ojos, sin cuerpo. Es la representación clásica y hace visible que el fantasma está volviendo a la pen y no puede comerse ni dañar.
- **No:** pausa de renacimiento, esperas dentro de la pen, animaciones de regeneración, combos en el HUD, sonidos, partículas o cambios en el HUD. Quedan fuera de alcance.
- **No:** modos scatter/chase, tablas por nivel, frutas, vidas extra, cambios al laberinto, a los power pellets o a la condición de victoria.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Cambiar a `0.2` celdas/tick a mitad de celda deja un residuo fraccionario y los ojos nunca alcanzan una celda alineada. | Mantener la velocidad actual hasta la siguiente celda alineada y poner `EYES_SPEED` allí; renacer en `PEN_REVIVE`, que es entero, con velocidad `0.1`. |
| Los ojos quedan bloqueados por la puerta porque `exitedPen` sigue en `true` mientras vuelven. | Usar `doorOpen = g.eyes || !g.exitedPen` en `canMove()` y `true` en `bfsFirstStep()` y `eyeChoices()` de ojos; probar el cruce de la puerta. |
| `ghostChoices()` prohíbe el giro de 180° y los ojos no pueden volver por la ruta más corta cuando la pen queda detrás. | Usar `eyeChoices()` con todas las direcciones permitidas, incluida la opuesta, y BFS con la puerta abierta. |
| Un fantasma renacido sigue con `dir = 'down'` y la salida BFS no puede elegir `'up'` por la prohibición de 180°. | Al renacer, poner `dir = 'up'`, `exitedPen = false` y `speed = GHOST_SPEED`; verificar que empieza a salir en el mismo tick. |
| La comprobación de `GHOST_RELEASE_DELAYS` bloquea al fantasma renacido dentro de la pen. | Solo se bloquea a fantasmas con `exitedPen: false` que aún no han salido; al revivir, `elapsedMs` ya superó el retraso del rol porque el fantasma fue comido después de salir, y `elapsedMs` no baja dentro de una vida. Verificar el criterio de salida inmediata. |
| La pasada de colisiones come un fantasma asustado antes de detectar una colisión mortal en el mismo tick, o vuelve a procesar el mismo fantasma. | Separar primero la pasada de peligrosos y cortar el tick si hay colisión; después recorrer solo asustados, marcando cada uno como `eyes: true` al comerlo. |
| El combo no se reinicia al comer otro power pellet o al perder una vida y los puntos salen desplazados. | Reiniciar `ghostCombo = 0` en la activación o recarga del modo, en la caducidad y en `resetPositions()`; probar 200/400/800/1600, recarga y pérdida de vida. |
| El render sigue dibujando cuerpo de fantasma o aplicando el aviso parpadeante a un fantasma con ojos. | Comprobar `g.eyes` antes que `g.frightened` y antes de calcular el color; dibujar solo ojos y no aplicar flash. |
| Un nuevo power pellet o la caducidad del modo altera a un fantasma que ya es ojos y lo devuelve a estado asustado o normal antes de llegar a la pen. | Saltar `eyes: true` en la activación y recarga del modo y no tocar `eyes` ni la velocidad/ruta de ojos en la caducidad; verificar ambos casos. |

## Qué **no** está en esta spec

- Cambiar la duración, velocidad, movimiento aleatorio, inversión o aviso parpadeante del modo asustado de SPEC 06, salvo el combo y la colisión descritos.
- Modos scatter/chase, tablas de duración o velocidad por nivel, frutas, vidas extra o puntuaciones adicionales.
- Esperas o animaciones de renacimiento dentro de la pen, movimiento de los ojos dentro de la pen o vueltas por la casa antes de salir.
- Colisiones o separación entre fantasmas.
- Mostrar el combo en el HUD, textos, sonidos, partículas u otras animaciones.
- Cambios a las posiciones o puntos de los power pellets, al laberinto, a los retrasos de salida, a los roles o a la condición de victoria.
- Pausa, menú, controles o pantallas.
- Persistencia entre sesiones.
- Cambios a `src/index.html`, `src/js/main.js` o `src/css/style.css`, scripts nuevos, módulos ES, dependencias, build o pruebas automatizadas.

Cada una de esas ideas, si llega, va en su propia spec.
