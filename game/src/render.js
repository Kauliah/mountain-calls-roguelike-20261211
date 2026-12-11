// render.js — canvas ASCII rendering and the HUD. One job: draw the whole
// game state onto a 1280x800 canvas so the map, the quest, the clue, the gear
// and the run's outcome all read at a glance, even shrunk to a screenshot.
import { MAP_W, MAP_H, TILES, tileAt, enemyAt, itemAt } from './world.js';
import { GEAR, REGIONS } from './data.js';
import { questStatus } from './game.js';

const TILE_W = 15;
const TILE_H = 17;
const MAP_X = 16;
const MAP_Y = 16;
const HUD_X = 756;
const HUD_W = 508;
const LOG_Y = 530;
const MAP_FONT = '15px monospace';
const HUD_FONT = '14px monospace';

const TILE_COLORS = {
  '#': '#5a6b7a',
  '.': '#565664',
  '>': '#ffd75e',
  '<': '#ffd75e',
  '=': '#c9a86a',
  '~': '#2a3550',
  '%': '#6a5a4a',
  E: '#7fd08a',
  S: '#8fd3e8',
};

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

// How far the player can see: the cave is dark without a torch, and the
// storm that follows the quest narrows every view.
export function visibilityRadius(game) {
  if (game.region === 3 && game.gear.torch === 0) return 1;
  if (game.region === 3) return 8;
  if (game.storm) return 16;
  return 99;
}

function drawMap(ctx, game) {
  const { world } = game;
  const region = world.regions[game.region];
  const radius = visibilityRadius(game);
  ctx.font = MAP_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const px = MAP_X + x * TILE_W + TILE_W / 2;
      const py = MAP_Y + y * TILE_H + TILE_H / 2;
      const dist = Math.max(Math.abs(x - game.px), Math.abs(y - game.py));
      const tile = region.grid[y][x];
      if (dist > radius) {
        ctx.fillStyle = '#0a0c10';
        ctx.fillRect(MAP_X + x * TILE_W, MAP_Y + y * TILE_H, TILE_W, TILE_H);
        continue;
      }
      // Floor decor (grass, snow, pines) under everything else.
      const decor = region.decor.find((d) => d.x === x && d.y === y);
      if (tile === TILES.FLOOR && decor) {
        ctx.fillStyle = decor.color;
        ctx.fillText(decor.glyph, px, py);
        continue;
      }
      if (tile === TILES.FLOOR) {
        ctx.fillStyle = TILE_COLORS['.'];
        ctx.fillText('.', px, py);
        continue;
      }
      if (tile === TILES.WALL) {
        // Only walls next to open ground are drawn, so rooms and corridors
        // stand out and the solid rock between them stays blank.
        let nearOpen = false;
        for (let dy = -1; dy <= 1 && !nearOpen; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < MAP_W && ny < MAP_H && region.grid[ny][nx] !== TILES.WALL) {
              nearOpen = true;
              break;
            }
          }
        }
        if (!nearOpen) continue;
        ctx.fillStyle = TILE_COLORS['#'];
        ctx.fillText('#', px, py);
        continue;
      }
      ctx.fillStyle = TILE_COLORS[tile] || '#888888';
      ctx.fillText(tile, px, py);
    }
  }
  // The carved clue stone.
  const clue = world.clue;
  if (game.region === clue.region && Math.max(Math.abs(clue.x - game.px), Math.abs(clue.y - game.py)) <= radius) {
    ctx.fillStyle = game.clueFound ? '#8fd3e8' : '#ffffff';
    ctx.fillText('?', MAP_X + clue.x * TILE_W + TILE_W / 2, MAP_Y + clue.y * TILE_H + TILE_H / 2);
  }
  // The quest target at the summit (relic or shrine).
  if (game.region === 8 && world.target.kind !== 'beast') {
    const t = world.target;
    if (Math.max(Math.abs(t.x - game.px), Math.abs(t.y - game.py)) <= radius) {
      ctx.fillStyle = t.color;
      ctx.fillText(t.glyph, MAP_X + t.x * TILE_W + TILE_W / 2, MAP_Y + t.y * TILE_H + TILE_H / 2);
    }
  }
  // Items.
  for (const item of region.items) {
    if (Math.max(Math.abs(item.x - game.px), Math.abs(item.y - game.py)) > radius) continue;
    const def = GEAR[item.kind];
    ctx.fillStyle = def.color;
    ctx.fillText(def.glyph, MAP_X + item.x * TILE_W + TILE_W / 2, MAP_Y + item.y * TILE_H + TILE_H / 2);
  }
  // Enemies.
  for (const enemy of region.enemies) {
    if (enemy.hp <= 0) continue;
    if (Math.max(Math.abs(enemy.x - game.px), Math.abs(enemy.y - game.py)) > radius) continue;
    ctx.fillStyle = enemy.color;
    ctx.fillText(enemy.glyph, MAP_X + enemy.x * TILE_W + TILE_W / 2, MAP_Y + enemy.y * TILE_H + TILE_H / 2);
  }
  // The adventurer.
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('@', MAP_X + game.px * TILE_W + TILE_W / 2, MAP_Y + game.py * TILE_H + TILE_H / 2);
  ctx.font = MAP_FONT;
}

function drawChoiceBar(ctx, game) {
  const y = 500;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (game.choice) {
    const e = game.choice.enemy;
    ctx.fillStyle = '#3a2a12';
    ctx.fillRect(MAP_X, y, MAP_W * TILE_W, 24);
    ctx.strokeStyle = '#ffb347';
    ctx.strokeRect(MAP_X, y, MAP_W * TILE_W, 24);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 14px monospace';
    const stones = game.gear.stone > 0 ? `[T]hrow stone (${game.gear.stone})` : '[T]hrow stone (none)';
    ctx.fillText(`A ${e.name} blocks the path — [F]ight  ${stones}  [R]un`, MAP_X + 10, y + 12);
  } else {
    ctx.fillStyle = '#3a3f4a';
    ctx.font = '14px monospace';
    ctx.fillText('Arrows / WASD / hjklyubn to move — bump a foe to attack · E herb · . wait', MAP_X + 2, y + 12);
  }
}

function drawLog(ctx, game) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '14px monospace';
  const wrapped = [];
  for (const entry of game.log) wrapped.push(...wrapText(entry, 84));
  const lines = wrapped.slice(-7);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#e8e8e8' : '#9a9aa8';
    ctx.fillText(line, MAP_X, LOG_Y + i * 20 + 10);
  });
}

function drawHud(ctx, game) {
  const { world } = game;
  const region = world.regions[game.region];
  let y = 30;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', HUD_X, y);
  y += 8;
  ctx.strokeStyle = '#3a3f4a';
  ctx.beginPath();
  ctx.moveTo(HUD_X, y);
  ctx.lineTo(HUD_X + HUD_W, y);
  ctx.stroke();
  y += 22;

  const label = (text) => {
    ctx.fillStyle = '#8fd3e8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(text, HUD_X, y);
    y += 18;
  };
  const value = (text, color) => {
    ctx.fillStyle = color || '#e8e8e8';
    ctx.font = '14px monospace';
    for (const line of wrapText(text, 58)) {
      ctx.fillText(line, HUD_X, y);
      y += 17;
    }
  };

  label('SEED');
  value(game.seed);
  y += 6;
  label(`REGION ${game.region + 1}/9`);
  value(`${region.name} — ${region.blurb}`, '#ffffff');
  y += 6;
  label('QUEST');
  value(`${world.quest.label}: ${world.quest.target}`, '#ffd75e');
  value(`Status: ${questStatus(game)}`);
  y += 6;
  label('CLUE');
  if (game.clueFound) value(world.clue.text, '#c9e8f0');
  else value('not yet found — seek the carved stone', '#9a9aa8');
  y += 6;
  label('GEAR');
  const gearBits = [];
  for (const kind of ['torch', 'rope', 'crampons', 'sword', 'shield']) {
    if (game.gear[kind] > 0) gearBits.push(`${GEAR[kind].glyph} ${GEAR[kind].name}`);
  }
  if (game.gear.herb > 0) gearBits.push(`+ herb x${game.gear.herb}`);
  if (game.gear.stone > 0) gearBits.push(`o stone x${game.gear.stone}`);
  value(gearBits.length > 0 ? gearBits.join('  ·  ') : 'empty hands — gear lies in the pass', gearBits.length > 0 ? '#e8e8e8' : '#9a9aa8');
  y += 6;
  label('HEALTH');
  const barW = 220;
  const frac = Math.max(0, game.hp / game.maxHp);
  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(HUD_X, y - 7, barW, 14);
  ctx.fillStyle = frac > 0.5 ? '#7fd08a' : frac > 0.25 ? '#ffb347' : '#e05a5a';
  ctx.fillRect(HUD_X, y - 7, Math.round(barW * frac), 14);
  ctx.fillStyle = '#e8e8e8';
  ctx.font = '14px monospace';
  ctx.fillText(`HP ${game.hp}/${game.maxHp}`, HUD_X + barW + 10, y);
  y += 24;
  label('TURNS  ·  KILLS');
  value(`${game.turns} turns  ·  ${game.kills} kills`);
  y += 10;
  if (game.returning) {
    ctx.fillStyle = '#ff8a5a';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('!! THE STORM IS IN — GET DOWN !!', HUD_X, y);
    y += 20;
  }
  ctx.fillStyle = '#9a9aa8';
  ctx.font = '13px monospace';
  ctx.fillText('Move: arrows / WASD / hjkl', HUD_X, y);
  y += 17;
  ctx.fillText('F fight · T throw stone · R run · E herb', HUD_X, y);
  y += 17;
  ctx.fillText('. wait · Enter begin · R restart', HUD_X, y);
  y += 30;
  ctx.fillStyle = '#6a6a78';
  ctx.font = '12px monospace';
  for (const line of wrapText('All art is original ASCII drawn by this game. No external assets.', 62)) {
    ctx.fillText(line, HUD_X, y);
    y += 15;
  }
}

function drawBanner(ctx, game) {
  if (game.banner <= 0 || game.screen !== 'play') return;
  const text = 'THE PASS HAS CHANGED';
  ctx.font = 'bold 28px monospace';
  const w = ctx.measureText(text).width + 40;
  const x = MAP_X + (MAP_W * TILE_W - w) / 2;
  const y = 180;
  ctx.fillStyle = 'rgba(20, 10, 5, 0.92)';
  ctx.fillRect(x, y, w, 52);
  ctx.strokeStyle = '#ff8a5a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, 52);
  ctx.fillStyle = '#ffb347';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, MAP_X + (MAP_W * TILE_W) / 2, y + 27);
  ctx.lineWidth = 1;
}

function drawOverlay(ctx, game, title, titleColor, lines) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.985)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 44px monospace';
  ctx.fillText(title, 640, 150);
  ctx.fillStyle = '#e8e8e8';
  ctx.font = '16px monospace';
  let y = 230;
  for (const line of lines) {
    ctx.fillText(line, 640, y);
    y += 28;
  }
  ctx.fillStyle = '#8fd3e8';
  ctx.font = '14px monospace';
  ctx.fillText('All art is original ASCII drawn by this game. No external assets.', 640, 740);
}

export function render(ctx, game) {
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, 1280, 800);
  if (game.screen === 'title') {
    drawTitle(ctx, game);
    return;
  }
  drawMap(ctx, game);
  drawChoiceBar(ctx, game);
  drawLog(ctx, game);
  drawHud(ctx, game);
  drawBanner(ctx, game);
  if (game.screen === 'dead') {
    drawOverlay(ctx, game, 'YOU DIED', '#e05a5a', [
      game.outcome,
      '',
      `Quest: ${game.world.quest.label} — ${game.questDone ? 'done' : 'not done'}`,
      `Region reached: ${game.maxRegion + 1} of 9 (${game.world.regions[game.maxRegion].name})`,
      `Turns: ${game.turns}   Kills: ${game.kills}`,
      '',
      'Press R to climb again.',
    ]);
  } else if (game.screen === 'won') {
    drawOverlay(ctx, game, 'YOU CAME DOWN ALIVE', '#7fd08a', [
      game.outcome,
      '',
      `Quest: ${game.world.quest.label} — done`,
      `Regions crossed: 9 of 9, there and back`,
      `Turns: ${game.turns}   Kills: ${game.kills}`,
      '',
      'The mountain lets you go. Press R to climb again.',
    ]);
  }
}

function drawTitle(ctx, game) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 46px monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 640, 120);
  ctx.fillStyle = '#8fd3e8';
  ctx.font = '18px monospace';
  ctx.fillText('an original ASCII roguelike  ·  nine regions, one quest, one way down', 640, 165);
  ctx.fillStyle = '#e8e8e8';
  ctx.font = '16px monospace';
  const lines = [
    'Climb the pass: Trailhead Meadow to the Summit, nine regions chained by stairs.',
    'Each climb sets one quest — recover a relic, break a curse, or drive out a beast.',
    'A carved stone early in the pass names the quest and the gear it needs.',
    'Gear gates danger: a torch for the dark cave, crampons for the ice, a rope for the chasm.',
    'Finish the quest and the mountain stirs — storm, wraiths, rubble, a shortcut gate.',
    'Come back down alive. Death ends the run. Walking slowly knits +1 HP every 15 turns.',
    '',
    'Move: arrows / WASD / hjklyubn · bump a foe to attack',
    'F fight · T throw a stone · R step back · E use a herb · . wait',
    '',
    `Seed: ${game.seed}    Quest: ${game.world.quest.label}`,
    '',
    'PRESS ENTER TO BEGIN',
  ];
  let y = 240;
  for (const line of lines) {
    ctx.fillText(line, 640, y);
    y += 30;
  }
  ctx.fillStyle = '#6a6a78';
  ctx.font = '13px monospace';
  ctx.fillText('All art is original ASCII drawn by this game. No external assets.', 640, 740);
}

export { REGIONS };
