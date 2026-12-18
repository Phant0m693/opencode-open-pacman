# AGENTS.md

Vanilla JS Pac-Man MVP: static HTML/CSS/JS with no package manager, build, test, or lint setup. Verify changes manually in a browser.

## Run and verify

- Open `src/index.html` directly, or serve it with `python -m http.server -d src 8000`.
- There is no test suite or build step. Check the browser console and play (arrow keys to move, button to start/restart).
- Canvas is fixed at 560x620 for a 28x31 grid (`TILE = 20` in `src/js/render.js`). If maze dimensions change, update the canvas size in `src/index.html` and `#game-wrap` in `src/css/style.css` together.

## Architecture and gotchas

- Plain classic scripts, not ES modules; load order in `src/index.html` matters: `maze.js` -> `game.js` -> `render.js` -> `main.js`. Scripts share top-level globals via `window` (`MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`; `createGame`, `update`, `DIRS`; `draw`). Any new script must load before `main.js` and follow this pattern.
- `MAZE` is pristine; `createGame()` deep-copies it into `game.grid`. Gameplay mutates `game.grid`; rendering reads `game.grid`, never `MAZE`.
- Tile codes: `1` wall, `2` dot, `3` pen door, `0` empty. Pac-Man is blocked by walls and door; ghosts only by walls. Row 14 (`TUNNEL_ROW`) wraps horizontally.
- Actors use fractional cell coordinates (origin top-left). Speeds in `game.js` (`PACMAN_SPEED = 0.125`, `GHOST_SPEED = 0.1` cells/frame) are chosen so actors hit integer cells every 8/10 frames, which is where `aligned()` handles turns, eating, and ghost decisions. Avoid speeds that never align on integer cells.
- `hunter` ghosts chase greedily by Manhattan distance; `random` ghosts pick randomly. Collision radius is 0.5 cell, 3 lives, 10 points per dot.

## Conventions

- Keep comments, UI text, and README in Spanish to match existing code and `<html lang="es">`.
- Match JS style: 2-space indent, single quotes, spaces inside parentheses/brackets (e.g. `foo( x, y )`).
- This is a spec-driven learning repo using `.agents/skills/spec` and `.agents/skills/spec-impl` (pinned in `skills-lock.json`). Specs belong in `specs/NN-slug.md`: `/spec` creates `Draft` specs, and `/spec-impl` only accepts `Approved` specs and branches as `spec-NN-slug`. `specs/.spec-config.yml` controls `AutoCreateBranch` (default `true`) and `AutoCommitSteps` (default `false`). Check `specs/` before implementing a feature.
