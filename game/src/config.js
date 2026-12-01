// Shorebound — tuning constants. One file, one job: every number the game
// balances on lives here so the other modules stay about behaviour, not magic
// numbers. All times are in game-seconds; a full day lasts DAY_LENGTH.

export const WORLD = {
  width: 1760,
  height: 1240,
  viewWidth: 960,
  viewHeight: 600,
  seed: 7,
};

export const DAY_LENGTH = 300; // one full day/night cycle, in seconds
export const DAY_START = 0.08; // dawn begins shortly after the clock starts

// Meters drain per second of game time. Hunger and thirst drain faster at
// night and while running; warmth falls in rain and darkness unless the
// player is near a lit campfire or asleep in the lean-to.
export const METERS = {
  max: 100,
  hungerDrain: 0.055,
  thirstDrain: 0.075,
  warmthDrainNight: 0.09,
  warmthDrainRain: 0.05,
  warmthGainFire: 0.9,
  healthDrainStarving: 0.35,
  healthDrainFreezing: 0.3,
  healthRegenFed: 0.25,
  sleepHeal: 45,
};

export const PLAYER = {
  radius: 14,
  walkSpeed: 150,
  runSpeed: 215,
  swingReach: 46,
  swingArc: 1.9,
  swingCooldown: 0.45,
  gatherTime: 0.6,
  carryMax: 99,
};

export const RECIPES = {
  waterskin: { fibre: 4, name: 'Waterskin', blurb: 'Carry pond water. Drink with Q.' },
  axe: { wood: 3, stone: 2, name: 'Stone Axe', blurb: 'Chop trees for double wood. Swing with Space.' },
  campfire: { wood: 5, stone: 3, name: 'Campfire', blurb: 'Warmth, light, and a place to cook meat.' },
  leanto: { wood: 8, fibre: 6, name: 'Lean-to', blurb: 'Sleep through the night. Press E inside it after dark.' },
  pyre: { wood: 12, stone: 4, name: 'Signal Pyre', blurb: 'Light it on the beach to call the rescue ship.' },
};

export const FOOD = {
  berries: { hunger: 14, thirst: 4, name: 'Berries' },
  meatCooked: { hunger: 38, thirst: 2, name: 'Cooked Boar' },
  meatRaw: { hunger: 10, thirst: 0, name: 'Raw Boar' },
};

export const CREATURES = {
  boar: { radius: 16, speed: 70, chargeSpeed: 165, hp: 3, damage: 9, meat: 2 },
  wolf: { radius: 13, speed: 118, hp: 2, damage: 13, meat: 1 },
  wolvesPerNight: 3,
  boars: 4,
};

// Staged screenshot scenes. shots.js sets the world to one of these states
// when the page loads with ?shot=<name>&seed=<n>; the seed fixes the island.
export const SHOTS = ['cover', 'gather', 'night', 'signal'];
