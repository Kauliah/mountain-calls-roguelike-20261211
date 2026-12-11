# mountain-calls-roguelike-20261211

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Kauliah/mountain-calls-roguelike-20261211/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Kauliah/mountain-calls-roguelike-20261211/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original ASCII roguelike in the browser. One
seeded mountain pass of nine connected regions, from Trailhead Meadow to the
Summit. Each seed sets exactly one quest: recover the Sunstone Relic, break
the curse on the summit shrine, or drive out the Mountain Beast. A carved
stone early in the pass names the quest and the gear it needs. Gear gates
danger: a torch for the pitch-dark Whispering Cave, crampons for the
slippery Icefall Ledge, a rope for the broken bridge over the Chasm.
Goats, wolves, crows, cave bats, bandits, ice wraiths and rock trolls stand
in the way, and every ordinary encounter offers a real choice: fight, throw
a stone to scare the foe off, or step back and lose the turn.

Finish the quest and the mountain stirs: a storm sets in, new wraiths
spawn, corridors collapse into rubble, and a shortcut gate grinds open.
The pass has changed — and you still have to climb back down alive.
Death ends the run, and the run reports its outcome: quest, region
reached, turns, kills.

All art is original ASCII drawn by this game. No external assets, no
network requests — the game is static files that open in desktop Chrome.

## Run it

Open `game/index.html` in a desktop browser, or serve `game/` with any
static server:

```sh
cd game && python3 -m http.server 8000
# open http://localhost:8000/
```

Move with arrows / WASD / hjklyubn, bump a foe to attack. `F` fight,
`T` throw a stone, `R` step back, `E` use a herb, `.` wait. Add
`?shot=cover|encounter|return|end&seed=20261211` to the URL to see the
autopilot play a screenshot scene.

## How it is built

- `game/src/rng.js` — seeded random numbers (mulberry32)
- `game/src/data.js` — regions, enemies, gear, quests and clues
- `game/src/world.js` — seeded generation of the nine-region pass
- `game/src/game.js` — turns, combat, the quest, the return journey, win/lose
- `game/src/render.js` — canvas ASCII rendering and the HUD
- `game/src/shots.js` — screenshot scenes played by a real autopilot
- `game/src/main.js` — boot and keyboard input

`main.ts` (Node 22, standard library only) hands the game in: it copies
`game/` and `screenshots/` to `/output` and writes `dossier.json` with
the make.fun library in `vendor/makefun-game.ts`.

<sub>Entered on [make.fun](https://make.fun/?ref=1807xzra&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
