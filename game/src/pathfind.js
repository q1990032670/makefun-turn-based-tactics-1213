// Movement and range geometry: Dijkstra over terrain costs, path rebuilding,
// and the set of tiles a unit threatens. Pure functions over a battle state.

import { BOARD_W, BOARD_H, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(state, x, y) {
  return TERRAIN[state.rows[y][x]];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile `unit` can reach this turn, with the cheapest cost to enter it.
// Allies may be passed through but not stopped on; enemies block entirely.
// Returns a Map of "x,y" -> {x, y, cost, prev} where prev rebuilds the path.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  // Small board: a simple array-backed priority scan is plenty.
  const frontier = [start];
  while (frontier.length) {
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].cost < frontier[bi].cost) bi = i;
    const cur = frontier.splice(bi, 1)[0];
    if (best.get(key(cur.x, cur.y)) !== cur) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      const known = best.get(k);
      if (!known || cost < known.cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(k, node);
        frontier.push(node);
      }
    }
  }
  // Tiles occupied by anyone (including the unit itself handled by caller)
  // are not legal stopping tiles, except the unit's own starting tile.
  for (const [k, node] of best) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Rebuild the step list from a reachableTiles node back to the unit.
export function pathTo(node) {
  const path = [];
  for (let n = node; n; n = n.prev) path.push({ x: n.x, y: n.y });
  return path.reverse();
}

// Effective attack range from a tile: hills stretch ranged weapons by one.
export function rangeFrom(state, unit, x, y) {
  let [lo, hi] = unit.range;
  if (hi >= 2 && terrainAt(state, x, y).id === 'hill') hi += 1;
  return [lo, hi];
}

export function inRange(state, unit, fromX, fromY, tx, ty, rangeBonus = 0) {
  const [lo, hi] = rangeFrom(state, unit, fromX, fromY);
  const d = manhattan(fromX, fromY, tx, ty);
  return d >= lo && d <= hi + rangeBonus;
}

// All tiles within [lo, hi] Manhattan distance of a point (for overlays).
export function ringTiles(cx, cy, lo, hi) {
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const d = manhattan(cx, cy, x, y);
      if (d >= lo && d <= hi) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Tiles an enemy could strike next turn (move + reach), used for the
// "danger zone" overlay when inspecting an enemy and by the AI's caution.
export function threatTiles(state, unit) {
  const threatened = new Set();
  const reach = reachableTiles(state, unit);
  const stops = [...reach.values()];
  if (!stops.length) stops.push({ x: unit.x, y: unit.y });
  for (const stop of stops) {
    const [lo, hi] = rangeFrom(state, unit, stop.x, stop.y);
    for (const t of ringTiles(stop.x, stop.y, lo, hi)) threatened.add(key(t.x, t.y));
  }
  return threatened;
}

// How many units of `side` threaten tile (x, y) right now (no movement).
export function threatCountAt(state, side, x, y) {
  let n = 0;
  for (const u of state.units) {
    if (!u.alive || u.side !== side) continue;
    if (inRange(state, u, u.x, u.y, x, y)) n++;
  }
  return n;
}
