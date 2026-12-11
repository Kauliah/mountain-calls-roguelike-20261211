// data.js — the static tables of the mountain: region names and flavour,
// enemy kinds, gear kinds, and the three quests with their true clues.
// One job: hold the game's content. No logic lives here.

// The nine chained regions of the pass, in climbing order.
export const REGIONS = [
  { name: 'Trailhead Meadow', blurb: 'Wild grass, a worn path, the mountain ahead.', decor: ',', decorColor: '#6f8f5a' },
  { name: 'Pinewood Ascent', blurb: 'Tall pines crowd the trail. Something moves.', decor: 'T', decorColor: '#4d7a4d' },
  { name: 'Goat Crags', blurb: 'Loose rock and bleating from the ledges.', decor: '*', decorColor: '#8a8f96' },
  { name: 'Whispering Cave', blurb: 'Dark as a held breath. Bring a torch.', decor: '.', decorColor: '#3a3f4a', dark: true },
  { name: 'Scree Slope', blurb: 'The ground slides under every step.', decor: '.', decorColor: '#7a6a55' },
  { name: 'Icefall Ledge', blurb: 'Blue ice. Without crampons you will slip.', decor: ',', decorColor: '#9fc4d8', icy: true },
  { name: 'Chasm Crossing', blurb: 'A black gap. Only a rope gets you over.', decor: '~', decorColor: '#4a5a7a', chasm: true },
  { name: 'Storm Ridge', blurb: 'Wind tears at the ridge. Hold on.', decor: '.', decorColor: '#7d8aa0' },
  { name: 'The Summit', blurb: 'The peak. Whatever the mountain called you for waits here.', decor: '*', decorColor: '#cfd6de' },
];

// Enemies: glyph, colour, hit points, damage range, how far they notice you.
export const ENEMIES = {
  goat:      { glyph: 'g', color: '#d8b26a', name: 'goat',      hp: 6,  dmg: [1, 2], sight: 4, xp: 1 },
  wolf:      { glyph: 'w', color: '#9aa7b8', name: 'wolf',      hp: 9,  dmg: [1, 3], sight: 5, xp: 2 },
  crow:      { glyph: 'c', color: '#8b8b8b', name: 'crow',      hp: 4,  dmg: [1, 1], sight: 6, xp: 1 },
  bat:       { glyph: 'b', color: '#b48ce0', name: 'cave bat',  hp: 5,  dmg: [1, 2], sight: 6, xp: 1 },
  bandit:    { glyph: 'B', color: '#e07a5f', name: 'bandit',    hp: 12, dmg: [2, 3], sight: 6, xp: 3 },
  wraith:    { glyph: 'W', color: '#8fd3e8', name: 'ice wraith',hp: 11, dmg: [2, 4], sight: 6, xp: 3 },
  troll:     { glyph: 'T', color: '#7fb069', name: 'rock troll',hp: 18, dmg: [2, 5], sight: 5, xp: 4 },
  beast:     { glyph: 'M', color: '#ff5a5a', name: 'Mountain Beast', hp: 26, dmg: [3, 5], sight: 8, xp: 10 },
};

// Which enemies may spawn in each region (by region index 0..8).
export const REGION_ENEMIES = [
  ['crow'],
  ['crow', 'goat'],
  ['goat', 'wolf'],
  ['bat', 'bandit'],
  ['wolf', 'bandit'],
  ['wraith', 'wolf'],
  ['troll', 'wraith'],
  ['wraith', 'troll', 'wolf'],
  ['beast'],
];

// How many enemies each region holds (before the return journey adds wraiths).
export const REGION_ENEMY_COUNT = [2, 3, 3, 3, 3, 3, 3, 4, 0]; // region 9 holds only the boss

// Gear: glyph, colour, name, and the line shown when it is picked up.
export const GEAR = {
  torch:    { glyph: '!', color: '#ffb347', name: 'torch',    line: 'You take the torch. The dark will not own you now.' },
  rope:     { glyph: '&', color: '#c9a86a', name: 'rope',     line: 'You coil the rope. The chasm can be crossed.' },
  crampons: { glyph: '*', color: '#8fd3e8', name: 'crampons', line: 'You strap on the crampons. The ice will hold you.' },
  sword:    { glyph: '/', color: '#dfe6ee', name: 'sword',    line: 'You draw the sword. It feels like it was waiting for you.' },
  shield:   { glyph: ']', color: '#7fa8d8', name: 'shield',   line: 'You raise the shield. Blows will glance off it.' },
  herb:     { glyph: '+', color: '#7fd08a', name: 'herb',     line: 'You gather a healing herb. (Press E to use one.)' },
  stone:    { glyph: 'o', color: '#b9b9b9', name: 'stone',    line: 'You pocket a smooth stone. (Press T near a foe to throw one.)' },
};

// Where each piece of gating gear is guaranteed to appear, before the region
// that needs it: torch before the cave, crampons before the ice, rope before
// the chasm, sword before the summit.
export const GEAR_PLACEMENT = [
  { kind: 'torch', region: 1 },
  { kind: 'sword', region: 2 },
  { kind: 'crampons', region: 4 },
  { kind: 'rope', region: 4 },
  { kind: 'shield', region: 3 },
];

// The three quests. Exactly one is set per seed.
export const QUESTS = {
  relic: {
    id: 'relic',
    label: 'Recover the relic',
    target: 'the Sunstone Relic',
    need: 'torch',
    needLabel: 'a torch',
    clue: 'THE STONE READS: THE SUNSTONE RELIC SLEEPS AT THE SUMMIT. CARRY A TORCH — THE CAVE HIDES IT.',
    done: 'You lift the Sunstone Relic. It is warm as a held coal.',
  },
  curse: {
    id: 'curse',
    label: 'Break the curse',
    target: 'the cursed shrine',
    need: 'sword',
    needLabel: 'a sword',
    clue: 'THE STONE READS: A CURSE SITS ON THE SUMMIT SHRINE. ONLY A BLADE CAN CUT IT — BRING A SWORD.',
    done: 'Your sword rings against the shrine. The curse breaks like ice.',
  },
  beast: {
    id: 'beast',
    label: 'Drive out the beast',
    target: 'the Mountain Beast',
    need: 'sword',
    needLabel: 'a sword',
    clue: 'THE STONE READS: THE MOUNTAIN BEAST NESTS AT THE SUMMIT. NO ONE FACES IT WITHOUT A SWORD.',
    done: 'The Mountain Beast falls. The pass can breathe again.',
  },
};

export const QUEST_ORDER = ['relic', 'curse', 'beast'];

// Flavour lines the log draws from when the player first enters a region.
export const ENTER_LINES = [
  'The trail begins. The mountain is waiting.',
  'Pine needles hush your steps.',
  'Hooves clatter on stone above you.',
  'The cave swallows the daylight.',
  'Scree shifts under your boots.',
  'Cold bites through your gloves.',
  'The chasm yawns below the bridge.',
  'The wind tries to push you off the ridge.',
  'The summit. The air is thin and bright.',
];
