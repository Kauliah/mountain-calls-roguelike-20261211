// world.js — seeded generation of the nine-region mountain pass.
// One job: from a seed, build the nine connected regions (rooms, corridors,
// stairs, gear, enemies, the carved clue stone and the summit quest target),
// and answer the map questions the game asks: what is at a tile, is it
// walkable, and can a route be found through it.
import { createRng } from './rng.js';
import {
  REGIONS, ENEMIES, REGION_ENEMIES, REGION_ENEMY_COUNT,
  GEAR, GEAR_PLACEMENT, QUESTS, QUEST_ORDER,
} from './data.js';

export const MAP_W = 48;
export const MAP_H = 28;

// Tile glyphs. '#' wall, '.' floor, '>' stairs down, '<' stairs up,
// '=' rope bridge over the chasm, '~' chasm gap, '%' collapsed rubble,
// 'E' trailhead exit (appears on the return journey), 'S' shortcut gate.
export const TILES = { WALL: '#', FLOOR: '.', DOWN: '>', UP: '<', BRIDGE: '=', GAP: '~', RUBBLE: '%', EXIT: 'E', GATE: 'S' };

function emptyGrid() {
  const grid = [];
  for (let y = 0; y < MAP_H; y += 1) grid.push(new Array(MAP_W).fill(TILES.WALL));
  return grid;
}

function carveRoom(grid, x, y, w, h) {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      if (xx > 0 && xx < MAP_W - 1 && yy > 0 && yy < MAP_H - 1) grid[yy][xx] = TILES.FLOOR;
    }
  }
}

function carveCorridor(grid, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  while (x !== x1) {
    grid[y][x] = TILES.FLOOR;
    x += x1 > x ? 1 : -1;
  }
  while (y !== y1) {
    grid[y][x] = TILES.FLOOR;
    y += y1 > y ? 1 : -1;
  }
  grid[y][x] = TILES.FLOOR;
}

function randomFloorTile(rng, grid, avoid) {
  for (let tries = 0; tries < 400; tries += 1) {
    const x = rng.int(1, MAP_W - 2);
    const y = rng.int(1, MAP_H - 2);
    if (grid[y][x] !== TILES.FLOOR) continue;
    if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
    return { x, y };
  }
  return null;
}

// Build one region: 4-6 rooms joined by corridors, a chasm band in region 7.
function buildRegion(rng, index) {
  const grid = emptyGrid();
  const rooms = [];
  const count = rng.int(4, 6);
  for (let i = 0; i < count; i += 1) {
    const w = rng.int(6, 11);
    const h = rng.int(4, 7);
    const x = rng.int(1, MAP_W - w - 1);
    const y = rng.int(1, MAP_H - h - 1);
    carveRoom(grid, x, y, w, h);
    rooms.push({ x: x + Math.floor(w / 2), y: y + Math.floor(h / 2), w, h, rx: x, ry: y });
  }
  for (let i = 1; i < rooms.length; i += 1) {
    carveCorridor(grid, rooms[i - 1].x, rooms[i - 1].y, rooms[i].x, rooms[i].y);
  }
  // Region 7 (Chasm Crossing): a vertical band of gap with one rope bridge.
  // The band is carved through everything, then a guaranteed crossing is
  // rebuilt: a horizontal bridge row plus vertical connectors from each
  // stair to that row, so the region always stays connected.
  if (index === 6) {
    const bandX = rng.int(18, 28);
    const bridgeY = rng.int(6, MAP_H - 7);
    for (let y = 1; y < MAP_H - 1; y += 1) {
      if (y >= bridgeY - 1 && y <= bridgeY + 1) continue;
      grid[y][bandX] = TILES.GAP;
      grid[y][bandX + 1] = TILES.GAP;
    }
    for (let y = bridgeY - 1; y <= bridgeY + 1; y += 1) {
      grid[y][bandX] = TILES.BRIDGE;
      grid[y][bandX + 1] = TILES.BRIDGE;
    }
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (grid[bridgeY][x] === TILES.WALL) grid[bridgeY][x] = TILES.FLOOR;
    }
    const first = rooms[0];
    const last = rooms[rooms.length - 1];
    for (const room of [first, last]) {
      const y0 = Math.min(room.y, bridgeY);
      const y1 = Math.max(room.y, bridgeY);
      for (let y = y0; y <= y1; y += 1) {
        if (room.x >= bandX && room.x <= bandX + 1) {
          if (grid[y][room.x] !== TILES.BRIDGE) grid[y][room.x] = TILES.BRIDGE;
        } else if (grid[y][room.x] === TILES.WALL || grid[y][room.x] === TILES.GAP) {
          grid[y][room.x] = TILES.FLOOR;
        }
      }
    }
  }
  return { grid, rooms };
}

// The whole pass: nine regions, the quest, the clue stone, the gear.
export function generateWorld(seed) {
  const rng = createRng(seed);
  const questId = QUEST_ORDER[rng.int(0, QUEST_ORDER.length - 1)];
  const quest = QUESTS[questId];
  const regions = [];
  for (let i = 0; i < 9; i += 1) {
    const built = buildRegion(rng, i);
    const region = {
      index: i,
      name: REGIONS[i].name,
      blurb: REGIONS[i].blurb,
      grid: built.grid,
      rooms: built.rooms,
      items: [],
      enemies: [],
      decor: [],
    };
    // Scattered decor tiles on floors (purely visual).
    for (let n = 0; n < 26; n += 1) {
      const t = randomFloorTile(rng, built.grid, null);
      if (t) region.decor.push({ x: t.x, y: t.y, glyph: REGIONS[i].decor, color: REGIONS[i].decorColor });
    }
    regions.push(region);
  }

  // Stairs: '>' in the last room of regions 1-8, '<' in the first room of 2-9.
  const stairs = [];
  for (let i = 0; i < 9; i += 1) {
    const region = regions[i];
    const first = region.rooms[0];
    const last = region.rooms[region.rooms.length - 1];
    if (i > 0) {
      region.grid[first.y][first.x] = TILES.UP;
      stairs.push({ region: i, x: first.x, y: first.y, kind: 'up' });
    }
    if (i < 8) {
      region.grid[last.y][last.x] = TILES.DOWN;
      stairs.push({ region: i, x: last.x, y: last.y, kind: 'down' });
    }
  }

  // The carved clue stone: in region 1 or 2, a few rooms in.
  const clueRegion = rng.int(0, 1);
  const clueRoom = regions[clueRegion].rooms[1] || regions[clueRegion].rooms[0];
  const clue = { x: clueRoom.x, y: clueRoom.y, region: clueRegion, text: quest.clue };

  // Guaranteed gear, placed before the region that needs it.
  const placed = [];
  for (const spec of GEAR_PLACEMENT) {
    const region = regions[spec.region];
    const spot = randomFloorTile(rng, region.grid, [{ x: clue.x, y: clue.y }]);
    if (spot) {
      region.items.push({ kind: spec.kind, x: spot.x, y: spot.y });
      placed.push({ kind: spec.kind, region: spec.region });
    }
  }
  // Herbs and stones scattered through the pass.
  for (let i = 0; i < 9; i += 1) {
    const region = regions[i];
    const herbs = rng.int(2, 3);
    const stones = rng.int(2, 4);
    for (let n = 0; n < herbs; n += 1) {
      const spot = randomFloorTile(rng, region.grid, null);
      if (spot) region.items.push({ kind: 'herb', x: spot.x, y: spot.y });
    }
    for (let n = 0; n < stones; n += 1) {
      const spot = randomFloorTile(rng, region.grid, null);
      if (spot) region.items.push({ kind: 'stone', x: spot.x, y: spot.y });
    }
  }

  // Enemies per region.
  for (let i = 0; i < 9; i += 1) {
    const region = regions[i];
    const kinds = REGION_ENEMIES[i];
    for (let n = 0; n < REGION_ENEMY_COUNT[i]; n += 1) {
      const kind = kinds[rng.int(0, kinds.length - 1)];
      const spot = randomFloorTile(rng, region.grid, null);
      if (!spot) continue;
      const base = ENEMIES[kind];
      region.enemies.push({
        kind, glyph: base.glyph, color: base.color, name: base.name,
        x: spot.x, y: spot.y, hp: base.hp, maxHp: base.hp,
        dmg: base.dmg, sight: base.sight, xp: base.xp, fled: false,
      });
    }
  }

  // The quest target at the summit (region 9), in its last room.
  const summit = regions[8];
  const targetRoom = summit.rooms[summit.rooms.length - 1];
  let target = null;
  if (questId === 'relic') {
    target = { kind: 'relic', x: targetRoom.x, y: targetRoom.y, glyph: '$', color: '#ffd75e', name: 'Sunstone Relic' };
  } else if (questId === 'curse') {
    target = { kind: 'shrine', x: targetRoom.x, y: targetRoom.y, glyph: 'A', color: '#c9a86a', name: 'cursed shrine' };
  } else {
    // The beast is an enemy, not an item: it waits in the last room.
    const base = ENEMIES.beast;
    const boss = {
      kind: 'beast', glyph: base.glyph, color: base.color, name: base.name,
      x: targetRoom.x, y: targetRoom.y, hp: base.hp, maxHp: base.hp,
      dmg: base.dmg, sight: base.sight, xp: base.xp, fled: false, boss: true,
    };
    summit.enemies.push(boss);
    target = { kind: 'beast', x: targetRoom.x, y: targetRoom.y, name: 'Mountain Beast' };
  }

  // Player starts in region 1's first room.
  const startRoom = regions[0].rooms[0];
  return {
    seed: String(seed),
    questId,
    quest,
    regions,
    clue,
    target,
    start: { region: 0, x: startRoom.x, y: startRoom.y },
    placedGear: placed,
  };
}

// --- map questions ---------------------------------------------------------

export function tileAt(world, regionIndex, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return TILES.WALL;
  return world.regions[regionIndex].grid[y][x];
}

export function enemyAt(world, regionIndex, x, y) {
  return world.regions[regionIndex].enemies.find((e) => e.x === x && e.y === y && e.hp > 0) || null;
}

export function itemAt(world, regionIndex, x, y) {
  return world.regions[regionIndex].items.find((it) => it.x === x && it.y === y) || null;
}

// Tile-only walkability: rope gates the bridge, rubble and gap never open,
// walls never open. (Enemies are handled separately: the player fights
// through a foe standing in a corridor, so routes ignore them.)
export function isTileWalkable(world, regionIndex, x, y, gear) {
  const tile = tileAt(world, regionIndex, x, y);
  if (tile === TILES.WALL || tile === TILES.RUBBLE || tile === TILES.GAP) return false;
  if (tile === TILES.BRIDGE && !gear.rope) return false;
  return true;
}

// Can the player step onto this tile? Rope gates the bridge, rubble and gap
// never open, walls never open.
export function isWalkable(world, regionIndex, x, y, gear) {
  if (!isTileWalkable(world, regionIndex, x, y, gear)) return false;
  if (enemyAt(world, regionIndex, x, y)) return false;
  return true;
}

// Breadth-first route from (sx, sy) to (tx, ty) in one region. Returns the
// list of steps (not including the start) or null when unreachable.
// `opts.ignoreEnemies` routes through foes (the player bumps to attack).
export function findPath(world, regionIndex, sx, sy, tx, ty, gear, opts = {}) {
  if (sx === tx && sy === ty) return [];
  const walkable = opts.ignoreEnemies ? isTileWalkable : isWalkable;
  const key = (x, y) => y * MAP_W + x;
  const prev = new Map();
  const seen = new Set([key(sx, sy)]);
  const queue = [{ x: sx, y: sy }];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (seen.has(key(nx, ny))) continue;
      // Diagonal steps must not cut a wall corner.
      if (dx !== 0 && dy !== 0) {
        const a = tileAt(world, regionIndex, cur.x + dx, cur.y);
        const b = tileAt(world, regionIndex, cur.x, cur.y + dy);
        if (a === TILES.WALL || b === TILES.WALL) continue;
      }
      const passable = (nx === tx && ny === ty)
        ? isTileWalkable(world, regionIndex, nx, ny, gear)
        : walkable(world, regionIndex, nx, ny, gear);
      if (!passable) continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), cur);
      if (nx === tx && ny === ty) {
        const path = [];
        let at = { x: tx, y: ty };
        while (!(at.x === sx && at.y === sy)) {
          path.unshift(at);
          at = prev.get(key(at.x, at.y));
        }
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

// Flood check used when the pass collapses: can the stairs still be reached?
export function regionConnected(world, regionIndex, from, to, gear) {
  return findPath(world, regionIndex, from.x, from.y, to.x, to.y, gear, { ignoreEnemies: true }) !== null;
}

export { GEAR };
