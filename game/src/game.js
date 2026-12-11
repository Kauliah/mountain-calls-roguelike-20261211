// game.js — the state machine of the run: turns, combat, the quest, the
// return journey, and winning or dying. One job: take a seeded world and a
// player action, and advance the run one turn. Rendering and input live
// elsewhere; this file never touches the DOM.
import { createRng } from './rng.js';
import { ENEMIES, ENTER_LINES, GEAR } from './data.js';
import {
  generateWorld, tileAt, enemyAt, itemAt, isWalkable, findPath,
  regionConnected, MAP_W, MAP_H, TILES,
} from './world.js';

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function createGame(seed) {
  const world = generateWorld(seed);
  const game = {
    world,
    seed: String(seed),
    rng: createRng(`${seed}:combat`),
    screen: 'title', // title | play | dead | won
    region: 0,
    px: world.start.x,
    py: world.start.y,
    hp: 40,
    maxHp: 40,
    gear: { torch: 0, rope: 0, crampons: 0, sword: 0, shield: 0, herb: 0, stone: 0 },
    turns: 0,
    kills: 0,
    maxRegion: 0,
    clueFound: false,
    questDone: false,
    returning: false,
    storm: false,
    banner: 0,
    log: [],
    outcome: '',
    choice: null,
    started: false,
  };
  addLog(game, 'The mountain calls. Press ENTER to begin the climb.');
  return game;
}

export function startGame(game) {
  if (game.screen !== 'title') return;
  game.screen = 'play';
  game.started = true;
  addLog(game, ENTER_LINES[0]);
  addLog(game, `Quest: ${game.world.quest.label} — ${game.world.quest.target}.`);
  addLog(game, 'Find the carved stone. It names what the mountain wants.');
  updateChoice(game);
}

export function addLog(game, text) {
  game.log.push(text);
  if (game.log.length > 60) game.log.splice(0, game.log.length - 60);
}

// The enemy standing next to the player, if any — the ordinary encounter
// that offers the run's real tactical choice.
export function adjacentEnemy(game) {
  for (const [dx, dy] of DIRS8) {
    const e = enemyAt(game.world, game.region, game.px + dx, game.py + dy);
    if (e) return e;
  }
  return null;
}

export function updateChoice(game) {
  if (game.screen !== 'play') {
    game.choice = null;
    return;
  }
  const e = adjacentEnemy(game);
  game.choice = e ? { enemy: e } : null;
}

function weaponDamage(game) {
  if (game.gear.sword > 0) return game.rng.int(4, 6);
  return game.rng.int(2, 3);
}

function attackEnemy(game, enemy) {
  const dmg = weaponDamage(game);
  enemy.hp -= dmg;
  addLog(game, `You hit the ${enemy.name} for ${dmg}.`);
  if (enemy.hp <= 0) {
    game.kills += 1;
    addLog(game, `The ${enemy.name} falls. (${game.kills} kill${game.kills === 1 ? '' : 's'})`);
    if (enemy.boss) completeQuest(game, 'beast');
  }
  return dmg;
}

function enemyAttack(game, enemy) {
  let dmg = game.rng.int(enemy.dmg[0], enemy.dmg[1]);
  if (game.gear.shield > 0) dmg = Math.max(0, dmg - 1);
  game.hp -= dmg;
  if (dmg > 0) addLog(game, `The ${enemy.name} hits you for ${dmg}.`);
  else addLog(game, `Your shield turns the ${enemy.name}'s blow aside.`);
  if (game.hp <= 0) {
    game.hp = 0;
    die(game, `Slain by a ${enemy.name} in ${game.world.regions[game.region].name}.`);
  }
}

function die(game, why) {
  if (game.screen !== 'play') return;
  game.screen = 'dead';
  game.outcome = why;
  addLog(game, `You died. ${why}`);
}

function win(game) {
  if (game.screen !== 'play') return;
  game.screen = 'won';
  game.outcome = `You came down from ${game.world.regions[8].name} alive, the quest done, through a changed pass.`;
  addLog(game, 'You made it down. The mountain lets you go.');
}

function completeQuest(game, how) {
  if (game.questDone) return;
  game.questDone = true;
  game.returning = true;
  game.storm = true;
  game.banner = 40;
  const q = game.world.quest;
  addLog(game, q.done);
  addLog(game, 'THE PASS HAS CHANGED');
  addLog(game, 'A storm rolls over the ridge.');
  addLog(game, 'Corridors collapse into rubble behind you.');
  addLog(game, 'A shortcut gate grinds open at the summit.');
  changePass(game);
}

function changePass(game) {
  const { world } = game;
  // New wraiths spawn through the pass.
  for (let i = 0; i < 8; i += 1) {
    const region = world.regions[i];
    for (let n = 0; n < 2; n += 1) {
      const base = ENEMIES.wraith;
      const spot = randomFloorFar(world, i, game, 6);
      if (!spot) continue;
      region.enemies.push({
        kind: 'wraith', glyph: base.glyph, color: base.color, name: base.name,
        x: spot.x, y: spot.y, hp: base.hp, maxHp: base.hp,
        dmg: base.dmg, sight: base.sight, xp: base.xp, fled: false,
      });
    }
  }
  // Some corridors collapse into rubble — but never so much that the pass
  // stops connecting: every collapse is checked by flood fill first.
  for (let i = 0; i < 8; i += 1) {
    const region = world.regions[i];
    const from = i === 0 ? { x: world.start.x, y: world.start.y } : stairPos(region, TILES.UP);
    const to = stairPos(region, TILES.DOWN);
    if (!from || !to) continue;
    let collapsed = 0;
    for (let tries = 0; tries < 40 && collapsed < 5; tries += 1) {
      const x = game.rng.int(1, MAP_W - 2);
      const y = game.rng.int(1, MAP_H - 2);
      if (region.grid[y][x] !== TILES.FLOOR) continue;
      if (Math.abs(x - game.px) + Math.abs(y - game.py) < 3 && i === game.region) continue;
      region.grid[y][x] = TILES.RUBBLE;
      if (!regionConnected(world, i, from, to, { rope: true })) {
        region.grid[y][x] = TILES.FLOOR; // would cut the pass: undo it.
      } else {
        collapsed += 1;
      }
    }
  }
  // The shortcut gate opens at the summit, and the trailhead exit appears.
  const summit = world.regions[8];
  const gateSpot = nearestFloor(world, 8, summit.rooms[0].x, summit.rooms[0].y);
  if (gateSpot && summit.grid[gateSpot.y][gateSpot.x] === TILES.FLOOR) {
    summit.grid[gateSpot.y][gateSpot.x] = TILES.GATE;
  }
  const r0 = world.regions[0];
  r0.grid[world.start.y][world.start.x] = TILES.EXIT;
}

function stairPos(region, kind) {
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      if (region.grid[y][x] === kind) return { x, y };
    }
  }
  return null;
}

function nearestFloor(world, regionIndex, x, y) {
  const region = world.regions[regionIndex];
  for (let r = 0; r < 8; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx > 0 && ny > 0 && nx < MAP_W - 1 && ny < MAP_H - 1 && region.grid[ny][nx] === TILES.FLOOR) {
          return { x: nx, y: ny };
        }
      }
    }
  }
  return null;
}

function randomFloorFar(world, regionIndex, game, minDist) {
  const region = world.regions[regionIndex];
  for (let tries = 0; tries < 60; tries += 1) {
    const x = game.rng.int(1, MAP_W - 2);
    const y = game.rng.int(1, MAP_H - 2);
    if (region.grid[y][x] !== TILES.FLOOR) continue;
    if (regionIndex === game.region && Math.abs(x - game.px) + Math.abs(y - game.py) < minDist) continue;
    if (enemyAt(world, regionIndex, x, y)) continue;
    return { x, y };
  }
  return null;
}

// --- the turn ---------------------------------------------------------------

// One player action. `action` is { type: 'move', dx, dy } or
// { type: 'fight' | 'throw' | 'flee' | 'herb' | 'wait' }.
export function playerAction(game, action) {
  if (game.screen !== 'play') return;
  let acted = false;
  if (action.type === 'move') acted = doMove(game, action.dx, action.dy);
  else if (action.type === 'fight') acted = doFight(game);
  else if (action.type === 'throw') acted = doThrow(game);
  else if (action.type === 'flee') acted = doFlee(game);
  else if (action.type === 'herb') acted = doHerb(game);
  else if (action.type === 'wait') acted = true;
  if (!acted) return; // bumped a wall, no stone, nothing to do: no turn spent.
  game.turns += 1;
  // Slow recovery: walking the pass knits you back together, a little.
  if (game.turns % 15 === 0 && game.hp > 0 && game.hp < game.maxHp) game.hp += 1;
  if (game.banner > 0) game.banner -= 1;
  enemiesAct(game);
  updateChoice(game);
}

function doMove(game, dx, dy) {
  const nx = game.px + dx;
  const ny = game.py + dy;
  const enemy = enemyAt(game.world, game.region, nx, ny);
  if (enemy) {
    attackEnemy(game, enemy); // bump to attack
    return true;
  }
  const tile = tileAt(game.world, game.region, nx, ny);
  if (tile === TILES.WALL || tile === TILES.RUBBLE || tile === TILES.GAP) {
    return false;
  }
  if (tile === TILES.BRIDGE && game.gear.rope === 0) {
    addLog(game, 'The bridge is broken — you need a rope to cross.');
    return false;
  }
  // Icefall Ledge: without crampons you slip.
  if (game.region === 5 && game.gear.crampons === 0 && game.rng.chance(0.25)) {
    const dmg = game.rng.int(1, 2);
    game.hp -= dmg;
    addLog(game, `You slip on the ice and take ${dmg} damage.`);
    if (game.hp <= 0) {
      game.hp = 0;
      die(game, 'You slipped on the Icefall Ledge and never got up.');
      return true;
    }
    return true; // the slip eats the turn
  }
  game.px = nx;
  game.py = ny;
  onEnterTile(game, tile);
  return true;
}

function onEnterTile(game, tile) {
  const { world } = game;
  if (tile === TILES.DOWN) {
    changeRegion(game, game.region + 1, TILES.UP);
    return;
  }
  if (tile === TILES.UP) {
    changeRegion(game, game.region - 1, TILES.DOWN);
    return;
  }
  if (tile === TILES.GATE) {
    addLog(game, 'The shortcut gate hums — and sets you down deep on the Scree Slope.');
    changeRegion(game, 4, TILES.DOWN);
    return;
  }
  if (tile === TILES.EXIT && game.returning) {
    win(game);
    return;
  }
  // The carved clue stone.
  const clue = world.clue;
  if (!game.clueFound && game.region === clue.region && game.px === clue.x && game.py === clue.y) {
    game.clueFound = true;
    addLog(game, 'You find a carved stone, old as the mountain:');
    addLog(game, clue.text);
  }
  // Pick up an item.
  const item = itemAt(world, game.region, game.px, game.py);
  if (item) {
    game.gear[item.kind] += 1;
    world.regions[game.region].items = world.regions[game.region].items.filter((it) => it !== item);
    addLog(game, GEAR[item.kind].line);
  }
  // The quest target at the summit.
  if (game.region === 8 && !game.questDone) {
    const t = world.target;
    if (game.px === t.x && game.py === t.y) {
      if (t.kind === 'relic') completeQuest(game, 'relic');
      else if (t.kind === 'shrine') {
        if (game.gear.sword > 0) completeQuest(game, 'curse');
        else addLog(game, 'The curse resists your bare hands — you need a blade.');
      }
    }
  }
}

function changeRegion(game, next, arriveKind) {
  game.region = next;
  game.maxRegion = Math.max(game.maxRegion, next);
  const region = game.world.regions[next];
  const spot = stairPos(region, arriveKind) || { x: region.rooms[0].x, y: region.rooms[0].y };
  game.px = spot.x;
  game.py = spot.y;
  addLog(game, `— ${region.name} (region ${next + 1}/9) —`);
  addLog(game, ENTER_LINES[next]);
  if (next === 3 && game.gear.torch === 0) addLog(game, 'It is pitch dark. You can barely see your own feet.');
  if (next === 5 && game.gear.crampons === 0) addLog(game, 'The ice gleams. Without crampons every step is a gamble.');
  if (next === 6 && game.gear.rope === 0) addLog(game, 'The bridge hangs in tatters. You need a rope to cross.');
}

function doFight(game) {
  const enemy = adjacentEnemy(game);
  if (!enemy) {
    addLog(game, 'Nothing to fight here.');
    return false;
  }
  attackEnemy(game, enemy);
  return true;
}

function doThrow(game) {
  const enemy = adjacentEnemy(game);
  if (!enemy) {
    addLog(game, 'Nothing to throw at here.');
    return false;
  }
  if (game.gear.stone === 0) {
    addLog(game, 'You have no stones to throw.');
    return false;
  }
  game.gear.stone -= 1;
  if (game.rng.chance(0.5)) {
    // The stone scares it off: it flees three tiles away from the player.
    addLog(game, `You hurl a stone — the ${enemy.name} yelps and bolts!`);
    fleeEnemy(game, enemy, 3);
  } else {
    const dmg = game.rng.int(2, 4);
    enemy.hp -= dmg;
    addLog(game, `Your stone cracks against the ${enemy.name} for ${dmg}.`);
    if (enemy.hp <= 0) {
      game.kills += 1;
      addLog(game, `The ${enemy.name} falls. (${game.kills} kill${game.kills === 1 ? '' : 's'})`);
      if (enemy.boss) completeQuest(game, 'beast');
    }
  }
  return true;
}

function fleeEnemy(game, enemy, steps) {
  for (let i = 0; i < steps; i += 1) {
    let best = null;
    let bestDist = Math.abs(enemy.x - game.px) + Math.abs(enemy.y - game.py);
    for (const [dx, dy] of DIRS8) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      const d = Math.abs(nx - game.px) + Math.abs(ny - game.py);
      if (d > bestDist && isWalkable(game.world, game.region, nx, ny, { rope: true }) && !enemyAt(game.world, game.region, nx, ny)) {
        best = { x: nx, y: ny };
        bestDist = d;
      }
    }
    if (!best) break;
    enemy.x = best.x;
    enemy.y = best.y;
  }
  enemy.fled = true;
}

// The tile a step back from `enemy` would land on, or null when cornered.
export function fleeStep(game, enemy) {
  let best = null;
  let bestDist = -1;
  for (const [dx, dy] of DIRS8) {
    const nx = game.px + dx;
    const ny = game.py + dy;
    const d = Math.abs(nx - enemy.x) + Math.abs(ny - enemy.y);
    if (d > bestDist && isWalkable(game.world, game.region, nx, ny, game.gear)) {
      best = { x: nx, y: ny };
      bestDist = d;
    }
  }
  return best;
}

function doFlee(game) {
  const enemy = adjacentEnemy(game);
  if (!enemy) {
    addLog(game, 'Nothing to run from here.');
    return false;
  }
  // Step back: move to the walkable tile farthest from the foe.
  const best = fleeStep(game, enemy);
  if (!best) {
    addLog(game, 'No way back — you are cornered!');
    return false;
  }
  game.px = best.x;
  game.py = best.y;
  addLog(game, `You step back from the ${enemy.name}. It costs you the turn.`);
  onEnterTile(game, tileAt(game.world, game.region, game.px, game.py));
  return true;
}

function doHerb(game) {
  if (game.gear.herb === 0) {
    addLog(game, 'You carry no herbs.');
    return false;
  }
  if (game.hp >= game.maxHp) {
    addLog(game, 'You are already hale — save the herb.');
    return false;
  }
  game.gear.herb -= 1;
  game.hp = Math.min(game.maxHp, game.hp + 12);
  addLog(game, `You chew a herb and feel strength return. HP ${game.hp}/${game.maxHp}.`);
  return true;
}

// --- the enemies' turn ------------------------------------------------------

function enemiesAct(game) {
  if (game.screen !== 'play') return;
  const region = game.world.regions[game.region];
  for (const enemy of region.enemies) {
    if (enemy.hp <= 0 || game.screen !== 'play') continue;
    const dist = Math.max(Math.abs(enemy.x - game.px), Math.abs(enemy.y - game.py));
    if (dist <= 1) {
      enemyAttack(game, enemy);
      continue;
    }
    if (enemy.fled) {
      enemy.fled = false;
      continue; // a scared enemy spends its turn cowering
    }
    if (dist <= enemy.sight) {
      // Step toward the player along a real route.
      const path = findPath(game.world, game.region, enemy.x, enemy.y, game.px, game.py, { rope: true });
      if (path && path.length > 0) {
        const step = path[0];
        if (!enemyAt(game.world, game.region, step.x, step.y)) {
          enemy.x = step.x;
          enemy.y = step.y;
        }
      }
    } else if (game.rng.chance(0.4)) {
      // Wander.
      const [dx, dy] = DIRS8[game.rng.int(0, DIRS8.length - 1)];
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (isWalkable(game.world, game.region, nx, ny, { rope: true }) && !enemyAt(game.world, game.region, nx, ny)) {
        enemy.x = nx;
        enemy.y = ny;
      }
    }
  }
}

// --- outcome text -----------------------------------------------------------

export function questStatus(game) {
  if (game.questDone) return 'done — return to the trailhead';
  if (game.clueFound) return 'known — see the clue';
  return 'unknown — find the carved stone';
}

export function runSummary(game) {
  return {
    seed: game.seed,
    quest: game.world.quest.label,
    questDone: game.questDone,
    region: game.region + 1,
    maxRegion: game.maxRegion + 1,
    turns: game.turns,
    kills: game.kills,
    hp: game.hp,
    screen: game.screen,
    outcome: game.outcome,
  };
}
