// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PEN_EXIT, PEN_REVIVE, PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const SIM_STEP_MS = 1000 / 60; // ≈ 16,667 ms por tick
const PACMAN_SPEED = 0.125; // celdas/tick de 60 Hz -> alinea cada 8 ticks (7,5 celdas/s)
const GHOST_SPEED = 0.1;    // celdas/tick de 60 Hz -> alinea cada 10 ticks (6 celdas/s)
const FRIGHTENED_DURATION_MS = 6000;  // ms de tiempo jugable
const FRIGHTENED_GHOST_SPEED = 0.05;  // celdas/tick; alinea cada 20 ticks (3 celdas/s)
const EYES_SPEED = 0.2; // celdas/tick; alinea cada 5 ticks (12 celdas/s)
const GHOST_EAT_SCORES = [ 200, 400, 800, 1600 ];

// Retraso antes de poder salir de la pen, por rol (ms de tiempo jugable)
const GHOST_RELEASE_DELAYS = {
  aggressive: 0,
  ambusher: 2000,
  flanker: 4000,
  random: 6000,
};
const MAX_FRAME_DELTA_MS = 100;

const AMBUSHER_LOOKAHEAD = 4; // celdas delante de Pac-Man
const FLANKER_PIVOT = 2;      // celdas delante de Pac-Man para el pivote

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  let powerPellets = 0;
  for ( const row of grid ) {
    for ( const v of row ) {
      if ( v === 2 ) dots++;
      else if ( v === 4 ) powerPellets++;
    }
  }

  return {
    state: 'start',
    elapsedMs: 0,
    frightenedUntilMs: 0, // fin del modo en la escala de elapsedMs; 0 = inactivo
    ghostCombo: 0, // fantasmas comidos desde el ultimo power pellet
    lastTime: null,
    accumulatorMs: 0,
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    powerPelletsRemaining: powerPellets,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      exitedPen: false,
      frightened: false,
      eyes: false,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado por pared (1); por puerta (3) salvo que doorOpen
function isWall( grid, x, y, actor, doorOpen ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  if ( v === 3 && actor === 'ghost' && !doorOpen ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor, doorOpen ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor, doorOpen );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Comer power pellet.
    if ( grid[ p.y ][ p.x ] === 4 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 50;
      game.powerPelletsRemaining--;
      game.frightenedUntilMs = game.elapsedMs + FRIGHTENED_DURATION_MS;
      game.ghostCombo = 0;
      for ( const g of game.ghosts ) {
        if ( g.exitedPen && !g.frightened && !g.eyes ) {
          g.frightened = true;
          g.speed = FRIGHTENED_GHOST_SPEED;
          g.dir = OPPOSITE[ g.dir ];
        }
      }
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Direcciones permitidas para un fantasma, sin giro de 180 salvo callejon.
function ghostChoices( grid, g, doorOpen ) {
  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( grid, g.x, g.y, dir, 'ghost', doorOpen )
  );
  // Sin salida (callejon): permitir el giro de 180.
  return options.length ? options : [ '' + OPPOSITE[ g.dir ] ];
}

// Direcciones permitidas para unos ojos, incluido el giro de 180.
function eyeChoices( grid, g ) {
  return Object.keys( DIRS ).filter(
    ( dir ) => canMove( grid, g.x, g.y, dir, 'ghost', true )
  );
}

// Primera direccion (de choices) sobre una ruta minima hasta target.
// BFS desde target sobre celdas transitables para 'ghost', envolviendo
// el tunel en TUNNEL_ROW.
function bfsFirstStep( grid, from, target, choices, doorOpen ) {
  const width = grid[ 0 ].length;
  const height = grid.length;
  const dist = grid.map( ( row ) => row.map( () => Infinity ) );

  if ( target.x >= 0 && target.x < width && target.y >= 0 && target.y < height &&
       !isWall( grid, target.x, target.y, 'ghost', doorOpen ) ) {
    dist[ target.y ][ target.x ] = 0;
    const queue = [ { x: target.x, y: target.y } ];
    for ( let head = 0; head < queue.length; head++ ) {
      const cell = queue[ head ];
      for ( const dir of Object.keys( DIRS ) ) {
        const d = DIRS[ dir ];
        let nx = cell.x + d.x;
        const ny = cell.y + d.y;
        if ( ny === TUNNEL_ROW ) {
          if ( nx < 0 ) nx += width;
          else if ( nx >= width ) nx -= width;
        }
        if ( nx < 0 || nx >= width || ny < 0 || ny >= height ) continue;
        if ( isWall( grid, nx, ny, 'ghost', doorOpen ) ) continue;
        if ( dist[ ny ][ nx ] !== Infinity ) continue;
        dist[ ny ][ nx ] = dist[ cell.y ][ cell.x ] + 1;
        queue.push( { x: nx, y: ny } );
      }
    }
  }

  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    let nx = from.x + d.x;
    const ny = from.y + d.y;
    if ( ny === TUNNEL_ROW ) {
      if ( nx < 0 ) nx += width;
      else if ( nx >= width ) nx -= width;
    }
    if ( nx < 0 || nx >= width || ny < 0 || ny >= height ) continue;
    if ( dist[ ny ][ nx ] < bestDist ) {
      bestDist = dist[ ny ][ nx ];
      best = dir;
    }
  }
  return best;
}

// Direccion permitida cuya celda vecina queda mas cerca (Manhattan) de target.
function pickTowardTarget( choices, from, target ) {
  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    const dist = Math.abs( from.x + d.x - target.x ) + Math.abs( from.y + d.y - target.y );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  return best;
}

function decideGhost( game, g ) {
  const grid = game.grid;
  const p = game.pacman;
  const from = { x: g.x, y: g.y };

  if ( g.eyes ) {
    g.dir = bfsFirstStep( grid, from, PEN_REVIVE, eyeChoices( grid, g ), true );
    return;
  }

  if ( !g.exitedPen ) {
    const choices = ghostChoices( grid, g, true );
    g.dir = bfsFirstStep( grid, from, PEN_EXIT, choices, true );
    return;
  }

  const choices = ghostChoices( grid, g, false );
  if ( g.frightened ) {
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
    return;
  }
  if ( g.kind === 'aggressive' ) {
    const target = { x: Math.round( p.x ), y: Math.round( p.y ) };
    g.dir = bfsFirstStep( grid, from, target, choices, false );
  } else if ( g.kind === 'ambusher' ) {
    const pd = DIRS[ p.dir ];
    const target = {
      x: Math.round( p.x ) + AMBUSHER_LOOKAHEAD * pd.x,
      y: Math.round( p.y ) + AMBUSHER_LOOKAHEAD * pd.y,
    };
    g.dir = pickTowardTarget( choices, from, target );
  } else if ( g.kind === 'flanker' ) {
    const pd = DIRS[ p.dir ];
    const pivot = {
      x: Math.round( p.x ) + FLANKER_PIVOT * pd.x,
      y: Math.round( p.y ) + FLANKER_PIVOT * pd.y,
    };
    const red = game.ghosts.find( ( gh ) => gh.kind === 'aggressive' );
    const redCell = red ? { x: Math.round( red.x ), y: Math.round( red.y ) } : pivot;
    const target = {
      x: 2 * pivot.x - redCell.x,
      y: 2 * pivot.y - redCell.y,
    };
    g.dir = pickTowardTarget( choices, from, target );
  } else {
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
  }
}

function moveGhost( game, g ) {
  if ( !g.exitedPen && game.elapsedMs < GHOST_RELEASE_DELAYS[ g.kind ] ) return;

  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    if ( g.eyes && g.x === PEN_REVIVE.x && g.y === PEN_REVIVE.y ) {
      // Renace y sigue en el mismo tick con la salida normal de la pen.
      g.eyes = false;
      g.frightened = false;
      g.exitedPen = false;
      g.dir = 'up';
      g.speed = GHOST_SPEED;
    } else if ( g.eyes ) {
      g.speed = EYES_SPEED;
    }
    if ( !g.exitedPen && g.y <= 11 ) {
      g.exitedPen = true;
      if ( game.frightenedUntilMs > 0 && game.elapsedMs < game.frightenedUntilMs ) {
        g.frightened = true;
        g.speed = FRIGHTENED_GHOST_SPEED;
      }
    }
    // Al caducar, 0.05 se conserva hasta esta celda alineada; aqui se restaura.
    // Los ojos conservan EYES_SPEED puesta arriba.
    if ( !g.eyes ) {
      g.speed = g.frightened ? FRIGHTENED_GHOST_SPEED : GHOST_SPEED;
    }
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost', g.eyes || !g.exitedPen ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  game.elapsedMs = 0;
  game.frightenedUntilMs = 0;
  game.ghostCombo = 0;
  game.lastTime = null;
  game.accumulatorMs = 0;
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
    g.exitedPen = false;
    g.frightened = false;
    g.eyes = false;
    g.speed = GHOST_SPEED;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  if ( game.state !== 'playing' ) return;

  const now = performance.now();
  // Primer update tras createGame()/resetPositions(): solo inicializa el reloj.
  if ( game.lastTime === null ) {
    game.lastTime = now;
    return;
  }

  const rawDelta = now - game.lastTime;
  game.lastTime = now;
  // Deltas grandes (p. ej. pestaña oculta): se descarta el tramo completo.
  if ( rawDelta > MAX_FRAME_DELTA_MS ) return;

  game.accumulatorMs += rawDelta;

  // El epsilon absorbe el error de coma flotante en múltiplos exactos (p. ej. 50 ms).
  while ( game.accumulatorMs + 1e-9 >= SIM_STEP_MS && game.state === 'playing' ) {
    game.accumulatorMs -= SIM_STEP_MS;
    if ( game.accumulatorMs < 0 ) game.accumulatorMs = 0;
    game.elapsedMs += SIM_STEP_MS;

    if ( game.frightenedUntilMs > 0 && game.elapsedMs >= game.frightenedUntilMs ) {
      game.frightenedUntilMs = 0;
      game.ghostCombo = 0;
      game.ghosts.forEach( ( g ) => { if ( !g.eyes ) g.frightened = false; } );
    }

    movePacman( game );
    game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

    // Primero los peligrosos: si hay colision mortal se corta el tick
    // sin comer fantasmas asustados. Los ojos se ignoran en ambas pasadas.
    let ended = false;
    for ( const g of game.ghosts ) {
      if ( !g.frightened && !g.eyes && collides( game.pacman, g ) ) {
        game.lives--;
        if ( game.lives <= 0 ) {
          game.state = 'lost';
          ended = true;
        } else {
          // resetPositions() reinicia reloj y acumulador; no quedan ticks.
          resetPositions( game );
          ended = true;
        }
        break;
      }
    }
    if ( ended ) break;

    for ( const g of game.ghosts ) {
      if ( g.frightened && !g.eyes && collides( game.pacman, g ) ) {
        game.score += GHOST_EAT_SCORES[ Math.min( game.ghostCombo, 3 ) ];
        game.ghostCombo++;
        g.frightened = false;
        g.eyes = true;
      }
    }

    if ( game.dotsRemaining <= 0 && game.powerPelletsRemaining <= 0 ) game.state = 'won';
  }
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
