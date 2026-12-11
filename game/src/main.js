// main.js — boot and keyboard input. One job: start a seeded run, draw it
// every animation frame, and turn key presses into game turns. When the
// page carries ?shot=<name>&seed=<n>, stage that screenshot scene instead
// of waiting for a player.
import { createGame, startGame, playerAction } from './game.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed') || String(Date.now() % 100000000);
const shotParam = params.get('shot');

const game = createGame(seedParam);

if (shotParam) {
  // A screenshot scene: the autopilot plays real turns, then we draw once.
  stageShot(shotParam, game);
  render(ctx, game);
} else {
  const KEY_MOVES = {
    ArrowUp: [-0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
    y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  };
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && game.screen === 'title') {
      startGame(game);
      event.preventDefault();
      return;
    }
    if ((event.key === 'r' || event.key === 'R') && (game.screen === 'dead' || game.screen === 'won')) {
      window.location.reload();
      return;
    }
    if (game.screen !== 'play') return;
    const move = KEY_MOVES[event.key] || KEY_MOVES[event.key.toLowerCase()];
    if (move) {
      playerAction(game, { type: 'move', dx: move[0], dy: move[1] });
      event.preventDefault();
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'f') playerAction(game, { type: 'fight' });
    else if (key === 't') playerAction(game, { type: 'throw' });
    else if (key === 'e') playerAction(game, { type: 'herb' });
    else if (key === '.') playerAction(game, { type: 'wait' });
    // 'r' steps back from a foe (the run option of the choice line).
    else if (key === 'r' && game.choice) playerAction(game, { type: 'flee' });
  });
  const frame = () => {
    render(ctx, game);
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
}
