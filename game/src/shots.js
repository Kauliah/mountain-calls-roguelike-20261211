// shots.js — the screenshot scenes behind ?shot=cover|encounter|return|end.
// One job: play the real rules forward from a fresh seeded world with a
// simple autopilot (pathfind to the objective, fight when strong, throw a
// stone or step back when weak, use a herb when hurt), so every frame is
// what a short game really looks like and the same seed always gives the
// same frame. Nothing here is staged: no teleports, no invented state.
import { createGame, startGame, playerAction, adjacentEnemy, fleeStep } from './game.js';
import { findPath, tileAt, enemyAt, itemAt, TILES } from './world.js';

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Where the autopilot wants to go next, in the current region.
function objective(game) {
  const { world } = game;
  const region = world.regions[game.region];
  if (game.returning) {
    if (game.region === 8) return stairTile(region, TILES.GATE);
    if (game.region === 0) return { x: world.start.x, y: world.start.y };
    return stairTile(region, TILES.UP);
  }
  // The summit: the quest target, or the beast itself.
  if (game.region === 8) {
    if (world.questId === 'beast') {
      const boss = region.enemies.find((e) => e.boss && e.hp > 0);
      if (boss) return { x: boss.x, y: boss.y, enemy: boss };
    }
    return { x: world.target.x, y: world.target.y };
  }
  // The carved stone first, while it is still ahead of us.
  if (!game.clueFound && world.clue.region === game.region) {
    return { x: world.clue.x, y: world.clue.y };
  }
  // Hurt? Stock up on herbs from this region first.
  if (game.hp <= 22 && game.gear.herb < 4) {
    let herb = null;
    let herbDist = Infinity;
    for (const item of region.items) {
      if (item.kind !== 'herb') continue;
      const d = Math.abs(item.x - game.px) + Math.abs(item.y - game.py);
      if (d < herbDist) {
        herbDist = d;
        herb = { x: item.x, y: item.y };
      }
    }
    if (herb) return herb;
  }
  // Low on stones? Pocket the nearest one — a thrown stone ends a bad fight.
  if (game.gear.stone < 3) {
    let stone = null;
    let stoneDist = Infinity;
    for (const item of region.items) {
      if (item.kind !== 'stone') continue;
      const d = Math.abs(item.x - game.px) + Math.abs(item.y - game.py);
      if (d < stoneDist) {
        stoneDist = d;
        stone = { x: item.x, y: item.y };
      }
    }
    if (stone) return stone;
  }
  const needed = ['torch', 'rope', 'crampons', 'sword', 'shield'];
  let best = null;
  let bestDist = Infinity;
  for (const item of region.items) {
    if (!needed.includes(item.kind) || game.gear[item.kind] > 0) continue;
    const d = Math.abs(item.x - game.px) + Math.abs(item.y - game.py);
    if (d < bestDist) {
      bestDist = d;
      best = { x: item.x, y: item.y };
    }
  }
  if (best) return best;
  // Otherwise, down the pass.
  return stairTile(region, TILES.DOWN);
}

function stairTile(region, kind) {
  for (let y = 0; y < region.grid.length; y += 1) {
    for (let x = 0; x < region.grid[y].length; x += 1) {
      if (region.grid[y][x] === kind) return { x, y };
    }
  }
  return null;
}

// One autopilot decision. Returns the action to take this turn.
function autopilot(game) {
  const foe = adjacentEnemy(game);
  // Hurt? Heal first — a herb is worth more than a swing.
  if (game.hp <= 18 && game.gear.herb > 0) return { type: 'herb' };
  // The boss hits hard: top up before trading blows with it.
  if (foe && foe.boss && game.hp <= 28 && game.gear.herb > 0) return { type: 'herb' };
  if (foe) {
    // Count how many foes stand next to us: a swarm is a reason to run.
    let adjacent = 0;
    for (const [dx, dy] of DIRS8) {
      if (enemyAt(game.world, game.region, game.px + dx, game.py + dy)) adjacent += 1;
    }
    if (adjacent >= 2 && game.hp < 28) {
      if (game.gear.stone > 0) return { type: 'throw' };
      if (fleeStep(game, foe)) return { type: 'flee' };
      return { type: 'fight' }; // cornered: fight rather than stall
    }
    if (game.hp <= 10) {
      if (game.gear.stone > 0) return { type: 'throw' };
      if (fleeStep(game, foe)) return { type: 'flee' };
      return { type: 'fight' }; // cornered: fight rather than stall
    }
    if (foe.boss && game.hp < 24 && game.gear.stone > 0) return { type: 'throw' };
    return { type: 'fight' };
  }
  const goal = objective(game);
  if (!goal) return { type: 'wait' };
  const path = findPath(game.world, game.region, game.px, game.py, goal.x, goal.y, game.gear, { ignoreEnemies: true });
  if (!path || path.length === 0) {
    // No route (a bridge without a rope, say): wander toward open ground.
    const step = DIRS8[game.rng.int(0, DIRS8.length - 1)];
    return { type: 'move', dx: step[0], dy: step[1] };
  }
  const step = path[0];
  return { type: 'move', dx: step.x - game.px, dy: step.y - game.py };
}

// Play up to `maxTurns` autopilot turns, stopping early when `stop(game)`
// says so. Returns true when the stop fired.
function playUntil(game, maxTurns, stop) {
  let lastTurns = game.turns;
  let stalled = 0;
  for (let i = 0; i < maxTurns; i += 1) {
    if (game.screen !== 'play') return true;
    if (stop && stop(game)) return true;
    playerAction(game, autopilot(game));
    // A failed action spends no turn: if nothing advances for a long while
    // the pilot is stuck (a cornered flee, say) — stop rather than spin.
    if (game.turns === lastTurns) {
      stalled += 1;
      if (stalled > 200) return false;
    } else {
      lastTurns = game.turns;
      stalled = 0;
    }
  }
  return false;
}

/**
 * Set `game` to the named scene and return the screen to draw.
 * cover: mid-game in region 3-4, clue found, gear in hand.
 * encounter: the player stands next to a foe with the choice line showing.
 * return: the quest done, coming back through the changed pass.
 * end: the run played out to victory or death.
 */
export function stageShot(name, game) {
  startGame(game);
  if (name === 'encounter') {
    // Stop the moment a foe stands next to the player — before any swing —
    // so the tactical-choice line is on screen. Prefer a wolf.
    playUntil(game, 500, (g) => {
      const foe = adjacentEnemy(g);
      return foe !== null && (foe.kind === 'wolf' || g.turns > 260);
    });
    return { screen: game.screen };
  }
  if (name === 'return') {
    playUntil(game, 2500, (g) => g.questDone);
    // Come back down: through the shortcut gate to the Scree Slope, then a
    // few steps into the changed pass so the rubble and wraiths are in view.
    playUntil(game, 600, (g) => g.region <= 4 && g.questDone);
    playUntil(game, 3, () => false);
    return { screen: game.screen };
  }
  if (name === 'end') {
    playUntil(game, 6000, () => false);
    return { screen: game.screen };
  }
  // cover (and any other name): mid-game in the crags, clue found, gear
  // carried, deep enough into the run that its story is already showing.
  playUntil(game, 300, (g) => (g.region === 2 && g.turns >= 138 && g.clueFound) || g.turns >= 260);
  return { screen: game.screen };
}

export { tileAt, enemyAt, itemAt };
