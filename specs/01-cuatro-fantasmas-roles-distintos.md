# SPEC 01 — Cuatro fantasmas con roles distintos

> **Status:** Implemented
> **Depends on:** Ninguna
> **Date:** 2026-12-18
> **Objective:** Pasar de dos a cuatro fantasmas y dar a cada uno un comportamiento de movimiento distinto, incluido un perseguidor agresivo que sigue la ruta más corta hacia Pac-Man a la misma velocidad que los demás.

## Alcance

**In:**

- Definir cuatro fantasmas en `GHOST_STARTS` (`src/js/maze.js`): rojo `aggressive`, rosa `ambusher`, cian `flanker` y naranja `random`.
- Mantener los roles fijos durante toda la partida, sin temporizadores ni cambios de modo.
- Hacer que `aggressive` siga la ruta más corta real hacia la celda actual de Pac-Man mediante BFS sobre celdas transitables para fantasmas, incluido el túnel.
- Hacer que `ambusher` apunte a la celda situada 4 celdas delante de Pac-Man y elija en cada cruce la dirección permitida con menor distancia Manhattan a ese objetivo.
- Hacer que `flanker` apunte a la celda calculada con el vector desde la celda del fantasma `aggressive` hasta 2 celdas delante de Pac-Man, y elija la dirección permitida con menor distancia Manhattan a ese objetivo.
- Mantener `random` eligiendo al azar entre las direcciones permitidas, como el fantasma `random` actual.
- Conservar la velocidad `GHOST_SPEED = 0.1` celdas/frame para los cuatro fantasmas y la prohibición de girar 180° salvo en callejones sin salida.
- Asociar cada rol a un color distinto en `src/js/render.js` mediante `GHOST_COLORS` indexado por `kind`.
- Conservar las reglas actuales de vidas, colisiones, puntuación, victoria, derrota y reinicio.

**Fuera de alcance (para futuras specs):**

- Modos clásicos con temporizadores scatter/chase y modo asustado.
- Power pellets, comer fantasmas y ojos que vuelven a la pen.
- Salida escalonada de la pen o tiempos de reaparición distintos por fantasma.
- Fantasma agresivo con velocidad superior a la de los demás.
- Búsqueda de ruta óptima para `ambusher`, `flanker` o `random`.
- Colisiones o separación entre fantasmas.
- Cambios al laberinto, controles, pantallas, estilos o carga de scripts.
- Pruebas automatizadas (el repositorio no tiene framework de pruebas ni build).

## Modelo de datos

Esta feature no añade persistencia ni estado por frame. Reutiliza el campo `kind` de cada fantasma y añade constantes de configuración.

```js
// src/js/maze.js — orden fijo: rojo, rosa, cian, naranja
const GHOST_STARTS = [
  { x: 12, y: 14, kind: 'aggressive' }, // rojo
  { x: 13, y: 14, kind: 'ambusher' },   // rosa
  { x: 14, y: 14, kind: 'flanker' },    // cian
  { x: 15, y: 14, kind: 'random' },     // naranja
];

// src/js/game.js — parámetros de los roles
const AMBUSHER_LOOKAHEAD = 4; // celdas delante de Pac-Man
const FLANKER_PIVOT = 2;      // celdas delante de Pac-Man para el pivote

// src/js/render.js — color por rol
const GHOST_COLORS = {
  aggressive: '#ff0000', // rojo
  ambusher: '#ffb8ff',   // rosa
  flanker: '#00ffff',    // cian
  random: '#ffb852',     // naranja
};
```

Convenciones:

- Cada fantasma en `game.ghosts` conserva `{ x, y, dir, speed, kind }` sin campos nuevos.
- Coordenadas: celda `(x, y)`, origen arriba-izquierda.
- Celda de Pac-Man: `{ x: Math.round( pacman.x ), y: Math.round( pacman.y ) }`.
- Objetivo de `ambusher`: celda de Pac-Man + `AMBUSHER_LOOKAHEAD` × `DIRS[ pacman.dir ]`.
- Pivote de `flanker`: celda de Pac-Man + `FLANKER_PIVOT` × `DIRS[ pacman.dir ]`.
- Objetivo de `flanker`: `2 × pivote − celdaRojo`, donde `celdaRojo` es la celda redondeada del fantasma `aggressive`.
- Los objetivos pueden caer fuera del laberinto o sobre muros; solo se usan para calcular distancias.
- Opciones comunes: direcciones que `canMove( ..., 'ghost' )` permite y que no son `OPPOSITE[ g.dir ]`; si no hay ninguna, se permite la opuesta.
- Empates de distancia: se elige la primera dirección en el orden de `ghostChoices`, derivado de `Object.keys( DIRS )` (`left`, `right`, `up`, `down`).
- En `ambusher` y `flanker`, la distancia Manhattan se mide desde la celda vecina candidata sin envolver el túnel, igual que el `hunter` previo; solo el BFS de `aggressive` envuelve el túnel en `TUNNEL_ROW`.

## Plan de implementación

1. **Definir los cuatro fantasmas y sus colores.** En `src/js/maze.js`, reemplazar `GHOST_STARTS` por las cuatro entradas del modelo de datos. En `src/js/render.js`, cambiar `GHOST_COLORS` a un objeto por `kind` y hacer que `draw` elija `GHOST_COLORS[ g.kind ]`. En `src/js/game.js`, cambiar la comprobación de `'hunter'` por `'aggressive'` para que el rojo conserve temporalmente la persecución codiciosa actual; `ambusher`, `flanker` y `random` usan la rama aleatoria existente hasta el paso 3. Prueba manual: abrir `src/index.html`, ver cuatro fantasmas en la pen con colores rojo, rosa, cian y naranja, y comprobar que la partida sigue siendo jugable y la consola no muestra errores.

2. **Implementar la ruta óptima del fantasma `aggressive`.** En `src/js/game.js`, extraer `ghostChoices( grid, g )` con la lógica actual de opciones y fallback de callejón sin salida. Añadir `bfsFirstStep( grid, from, target, choices )`, que calcula distancias BFS desde la celda de Pac-Man sobre celdas transitables para `'ghost'` envolviendo el túnel en `TUNNEL_ROW`, y devuelve la primera dirección permitida que minimiza la distancia restante. Usar `bfsFirstStep` en la rama `aggressive` con la celda redondeada de Pac-Man como objetivo y `choices` como direcciones candidatas. Prueba manual: jugar y comprobar que el rojo elige el camino más corto hacia Pac-Man, también a través del túnel, sin girar 180° salvo en callejones sin salida.

3. **Implementar los objetivos de `ambusher` y `flanker`.** En `src/js/game.js`, añadir `pickTowardTarget( choices, from, target )`, que elige la dirección permitida con menor distancia Manhattan entre la celda vecina y el objetivo. En `decideGhost`, calcular para `ambusher` el objetivo a `AMBUSHER_LOOKAHEAD` celdas delante de Pac-Man y para `flanker` el pivote a `FLANKER_PIVOT` celdas delante de Pac-Man, la celda redondeada del fantasma `aggressive` (buscado por `kind`) y el objetivo `2 × pivote − celdaRojo`. Aplicar `pickTowardTarget` en ambas ramas y dejar la rama aleatoria solo para `random`. Prueba manual: jugar y comprobar que el rosa apunta delante de Pac-Man, el cian flanquea según la posición del rojo y el naranja sigue eligiendo direcciones al azar, sin errores en consola.

## Criterios de aceptación

- [ ] Al iniciar la partida aparecen cuatro fantasmas dentro de la pen, en la fila 14 y columnas 12, 13, 14 y 15, y los cuatro se mueven desde el primer frame de juego.
- [ ] Cada fantasma se dibuja con el color de su rol: rojo `#ff0000` para `aggressive`, rosa `#ffb8ff` para `ambusher`, cian `#00ffff` para `flanker` y naranja `#ffb852` para `random`.
- [ ] El fantasma `aggressive` elige en cada celda alineada la dirección permitida que forma parte de una ruta de longitud mínima hacia la celda actual de Pac-Man, según BFS sobre celdas transitables para fantasmas y con el túnel de la fila 14 envuelto.
- [ ] El fantasma `aggressive` se mueve a `0.1` celdas/frame, igual que los demás, y no gira 180° salvo cuando no tiene otra dirección permitida.
- [ ] El fantasma `ambusher` elige en cada celda alineada la dirección permitida que minimiza la distancia Manhattan a la celda situada 4 celdas delante de Pac-Man en su dirección actual.
- [ ] El fantasma `flanker` elige en cada celda alineada la dirección permitida que minimiza la distancia Manhattan a la celda `2 × pivote − celdaRojo`, con `pivote = celdaPacMan + 2 × direcciónPacMan` y `celdaRojo` redondeada a celda entera.
- [ ] El fantasma `random` elige al azar entre las direcciones permitidas en cada celda alineada.
- [ ] Ningún rol elige una dirección bloqueada por `canMove( ..., 'ghost' )` ni gira 180° cuando existe otra opción.
- [ ] Los objetivos fuera del laberinto o sobre muros no provocan errores ni movimientos a través de paredes.
- [ ] Al perder una vida, los cuatro fantasmas y Pac-Man vuelven a sus posiciones iniciales; al reiniciar con el botón, `createGame()` restaura el estado completo con cuatro fantasmas.
- [ ] Las reglas existentes se mantienen: 3 vidas, pérdida de vida con colisión a menos de 0.5 celdas, 10 puntos por dot, victoria al agotar los dots y derrota al quedarse sin vidas.
- [ ] La consola del navegador no muestra errores al cargar, jugar, perder y reiniciar.
- [ ] `src/index.html` sigue cargando `maze.js`, `game.js`, `render.js` y `main.js` en ese orden, sin módulos ES ni dependencias nuevas.

## Decisiones

- **Sí:** cuatro roles fijos `aggressive`, `ambusher`, `flanker` y `random`. Cubren cuatro comportamientos distinguibles sin introducir temporizadores ni modos que cambien el estado del juego.
- **Sí:** `aggressive` usa BFS sobre celdas transitables para fantasmas y mantiene `GHOST_SPEED = 0.1`. Es la única forma de garantizar la ruta más corta real, y conservar la velocidad actual preserva la alineación en celdas enteras cada 10 frames.
- **Sí:** `ambusher` y `flanker` eligen por distancia Manhattan a su celda objetivo en cada cruce, sin BFS. Sus objetivos pueden caer fuera del laberinto o sobre muros, así que la heurística codiciosa evita proyectar objetivos y mantiene el código pequeño.
- **Sí:** valores clásicos de 4 celdas de anticipación para `ambusher` y 2 celdas para el pivote de `flanker`. Son las referencias conocidas de Pac-Man y hacen que los roles se sientan distintos sin parámetros arbitrarios.
- **Sí:** `flanker` localiza al fantasma `aggressive` por `kind` en `game.ghosts`, no por índice. Así el cálculo no depende del orden de `GHOST_STARTS`.
- **Sí:** velocidad idéntica para los cuatro y sin salida escalonada. El usuario eligió que el agresivo persiga por ruta óptima a la misma velocidad y que los cuatro empiecen en la pen y se muevan de inmediato.
- **Sí:** color asignado por `kind` en `GHOST_COLORS`. Evita que un cambio de orden en `GHOST_STARTS` desincronice color y comportamiento.
- **Sí:** objetivos calculados sobre celdas redondeadas. `flanker` puede decidir cuando el rojo está entre celdas; redondear evita objetivos fraccionarios sin modificar la posición real.
- **Sí:** desempate por el orden de `ghostChoices`, heredado de `Object.keys( DIRS )`. Mantiene decisiones deterministas entre ejecuciones.
- **Sí:** `ambusher` y `flanker` calculan la distancia Manhattan sobre la celda vecina sin envolver el túnel. Conserva la heurística del `hunter` anterior; solo el BFS de `aggressive` necesita envolver el túnel para ser exacto.
- **No:** temporizadores scatter/chase, modo asustado o power pellets. No fueron pedidos y habrían exigido dividir la feature en más specs.
- **No:** velocidad superior para `aggressive`. El usuario eligió ruta óptima a la misma velocidad; además una velocidad nueva arriesga romper la alineación en celdas enteras.
- **No:** BFS para `ambusher`, `flanker` o `random`. Sus objetivos no son necesariamente celdas transitables y el coste extra no aporta al comportamiento pedido.
- **No:** salida escalonada, colisiones entre fantasmas o cambios de UI. Quedan fuera del alcance de esta spec.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El BFS de `aggressive` no envuelve el túnel o cuenta mal las celdas visitadas y elige rutas largas o entra en un bucle. | Normalizar los vecinos de `TUNNEL_ROW` con el ancho del laberinto antes de validar límites, usar la matriz de distancias como marca de visitado y probar una persecución que cruce el túnel. |
| El cálculo de `flanker` usa la posición fraccionaria del rojo o de Pac-Man y produce un objetivo incoherente. | Redondear ambas celdas antes de calcular el pivote y el objetivo; el objetivo solo se usa para comparar distancias. |
| Los objetivos de `ambusher` y `flanker` caen fuera del laberinto o sobre un muro. | Tratar el objetivo solo como referencia numérica de distancia; las direcciones siguen saliendo de `ghostChoices`, que filtra con `canMove( ..., 'ghost' )`. |
| Los cuatro fantasmas comparten celdas contiguas en la pen y pueden solaparse visualmente. | Es un comportamiento aceptado y queda fuera de alcance; no hay colisiones entre fantasmas en el juego actual. |
| Un cambio futuro de velocidad rompe la alineación en celdas enteras que necesitan `decideGhost` y el BFS. | Mantener `GHOST_SPEED = 0.1` para los cuatro fantasmas en esta spec; cualquier velocidad nueva debe justificar su alineación en otra spec. |

## Qué **no** está en esta spec

- Modos clásicos con temporizadores scatter/chase, modo asustado, power pellets, comer fantasmas y ojos que vuelven a la pen.
- Salida escalonada de la pen y tiempos de reaparición distintos por fantasma.
- Fantasma agresivo más rápido que los demás.
- Búsqueda de ruta óptima para `ambusher`, `flanker` o `random`.
- Colisiones o separación entre fantasmas.
- Cambios al laberinto, vidas, puntuación, controles, pantallas, estilos o carga de scripts.
- Pruebas automatizadas o herramientas de build.

Cada una de esas ideas, si llega, va en su propia spec.
