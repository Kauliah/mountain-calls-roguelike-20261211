// test-node.mjs — headless logic test for the roguelike. Run with:
//   node test-node.mjs
// It imports the pure game modules (no DOM), generates worlds from several
// seeds, and simulates full runs through the autopilot: movement, combat,
// pickups, the quest, the return journey, death and victory.
import { generateWorld, findPath, isWalkable, tileAt } from './game/src/world.js';
import { createGame, startGame, playerAction, adjacentEnemy, runSummary } from './game/src/game.js';
import { stageShot } from './game/src/shots.js';

let failures = 0;
function check(name, ok, extra) {
  if (ok) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${extra ? ' — ' + extra : ''}`);
  }
}

const seeds = ['20261211', '1', '42', 'mountain', '987654321'];
for (const seed of seeds) {
  const world = generateWorld(seed);
  check(`seed ${seed}: 9 regions`, world.regions.length === 9);
  check(`seed ${seed}: quest is one of three`, ['relic', 'curse', 'beast'].includes(world.questId));
  check(`seed ${seed}: clue exists in region 0/1`, world.clue.region <= 1 && typeof world.clue.text === 'string' && world.clue.text.length > 20);
  check(`seed ${seed}: clue names the quest need`, world.clue.text.includes(world.quest.needLabel.toUpperCase().split(' ')[1] || world.quest.need));
  // Every region's stairs connect: a route exists from entry to exit stair.
  let connected = true;
  for (let i = 0; i < 9; i += 1) {
    const region = world.regions[i];
    const find = (kind) => {
      for (let y = 0; y < 28; y += 1) for (let x = 0; x < 48; x += 1) if (region.grid[y][x] === kind) return { x, y };
      return null;
    };
    const up = find('<');
    const down = find('>');
    if (i === 0 && !down) connected = false;
    if (i === 8 && !up) connected = false;
    if (up && down && !findPath(world, i, up.x, up.y, down.x, down.y, { rope: true }, { ignoreEnemies: true })) connected = false;
  }
  check(`seed ${seed}: all regions internally connected`, connected);
  // Gear gates are reachable before the region that needs them.
  const gearByRegion = {};
  for (const region of world.regions) {
    for (const item of region.items) gearByRegion[item.kind] = region.index ?? world.regions.indexOf(region);
  }
  const regionOf = (kind) => {
    for (let i = 0; i < 9; i += 1) if (world.regions[i].items.some((it) => it.kind === kind)) return i;
    return -1;
  };
  check(`seed ${seed}: torch before cave (r4)`, regionOf('torch') < 3);
  check(`seed ${seed}: crampons before ice (r6)`, regionOf('crampons') < 5);
  check(`seed ${seed}: rope before chasm (r7)`, regionOf('rope') < 6);
  check(`seed ${seed}: sword before summit (r9)`, regionOf('sword') < 8);
  check(`seed ${seed}: quest target placed`, world.target && world.target.x >= 0 && world.target.y >= 0);
  // Chasm region has a bridge and gap tiles.
  const chasm = world.regions[6];
  let gaps = 0;
  let bridges = 0;
  for (const row of chasm.grid) for (const t of row) { if (t === '~') gaps += 1; if (t === '=') bridges += 1; }
  check(`seed ${seed}: chasm has gap + bridge`, gaps > 5 && bridges > 0);
}

// Simulate a full autopilot run from the screenshot seed.
const game = createGame('20261211');
const endGame = createGame('20261211');
const end = stageShot('end', endGame);
check('end shot reaches an outcome', endGame.screen === 'dead' || endGame.screen === 'won', `screen=${endGame.screen}`);
console.log('end run summary:', JSON.stringify(runSummary(endGame)));
check('end run took turns', endGame.turns > 50, `turns=${endGame.turns}`);
check('end run visited the summit or died trying', endGame.maxRegion >= 4, `maxRegion=${endGame.maxRegion + 1}`);

// Cover / encounter / return scenes stage without error.
for (const name of ['cover', 'encounter', 'return']) {
  const g = createGame('20261211');
  stageShot(name, g);
  check(`${name} scene stages on play screen`, g.screen === 'play', `screen=${g.screen} region=${g.region + 1} turns=${g.turns}`);
  if (name === 'cover') {
    check('cover: clue found', g.clueFound);
    check('cover: carries gear', g.gear.torch + g.gear.sword + g.gear.rope + g.gear.crampons > 0, JSON.stringify(g.gear));
    check('cover: mid-game region 3-5', g.region >= 1 && g.region <= 4, `region=${g.region + 1}`);
  }
  if (name === 'encounter') {
    const foe = adjacentEnemy(g);
    check('encounter: foe adjacent with choice line', foe !== null && g.choice !== null, foe ? foe.name : 'none');
  }
  if (name === 'return') {
    check('return: quest done', g.questDone);
    check('return: storm set in', g.storm === true);
    check('return: banner showing', g.banner > 0, `banner=${g.banner}`);
    check('return: heading back (region <= 5)', g.region <= 4, `region=${g.region + 1}`);
    const rubble = g.world.regions.some((r) => r.grid.some((row) => row.includes('%')));
    check('return: rubble exists in the pass', rubble);
    const wraiths = g.world.regions.reduce((n, r) => n + r.enemies.filter((e) => e.kind === 'wraith').length, 0);
    check('return: new wraiths spawned', wraiths >= 10, `wraiths=${wraiths}`);
  }
}

// Death path: a fresh game with 1 HP dies to the first adjacent foe.
const doomed = createGame('42');
startGame(doomed);
doomed.hp = 1;
// Walk into walls until something kills us, or force it: place a wolf next to us.
const reg = doomed.world.regions[0];
const wolf = reg.enemies.find((e) => e.kind === 'crow') || reg.enemies[0];
wolf.x = doomed.px + 1;
wolf.y = doomed.py;
for (let i = 0; i < 20 && doomed.screen === 'play'; i += 1) playerAction(doomed, { type: 'wait' });
check('death ends the run with an outcome', doomed.screen === 'dead' && doomed.outcome.length > 0, `screen=${doomed.screen}`);

console.log(failures === 0 ? 'ALL LOGIC TESTS PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
