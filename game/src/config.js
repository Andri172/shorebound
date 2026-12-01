// config.js — every tuning number for Shorebound in one place: world size, the day
// clock, how fast the survival meters drain, what each build costs and what food
// gives back. The rest of the game reads these and never hard-codes its own.

export const VIEW_W = 1280;
export const VIEW_H = 960;

export const WORLD_W = 2560;
export const WORLD_H = 1920;

// One full day, in seconds of play. Dawn eases in, the day is for gathering,
// dusk warns, and the night is when the island bites.
export const DAY_SECONDS = 170;
export const DAWN_END = 0.07;    // fraction of the cycle: first light
export const DUSK_START = 0.52;  // fraction: sun low, get home
export const NIGHT_START = 0.62; // fraction: full dark
export const NIGHT_END = 0.97;   // fraction: night lifts

export const PLAYER_SPEED = 178;         // px per second
export const PLAYER_RADIUS = 15;
export const SWING_RANGE = 58;
export const SWING_COOLDOWN = 0.38;
export const INTERACT_RANGE = 62;

// Meter drains, points per second of play.
export const HUNGER_DRAIN = 100 / 330;   // empty in ~5.5 minutes unfed
export const THIRST_DRAIN = 100 / 260;   // thirst bites sooner than hunger
export const WARMTH_DRAIN_NIGHT = 100 / 95;
export const WARMTH_DRAIN_RAIN = 100 / 150;
export const WARMTH_RESTORE = 100 / 7;   // standing by a fire or in a lean-to
export const STARVE_HEALTH_DRAIN = 3.2;  // health lost per second with an empty meter

export const FOODS = {
  berry:      { hunger: 26, thirst: 6,  health: 0 },
  rawMeat:    { hunger: 22, thirst: 0,  health: -6 },
  cookedMeat: { hunger: 62, thirst: 0,  health: 8 },
};
export const WATERSKIN_DRINK = 55;      // thirst restored per drink

// Build and craft costs, in inventory counts.
export const RECIPES = {
  campfire: { name: 'Campfire',    key: '1', needs: { wood: 5 },                 blurb: 'Warmth, light and cooked meat. Wolves keep their distance.' },
  leanTo:   { name: 'Lean-to',     key: '2', needs: { wood: 10, fiber: 4 },      blurb: 'A roof of palm and pine. Sleep here to skip the night.' },
  waterskin:{ name: 'Waterskin',   key: '3', needs: { fiber: 3 },                blurb: 'Carry pond water with you. Fill it at the pond, drink anywhere.' },
  stoneAxe: { name: 'Stone Axe',   key: '4', needs: { wood: 2, stone: 2 },       blurb: 'Chop twice as fast and hit twice as hard. Permanent.' },
  pyre:     { name: 'Signal Pyre', key: '5', needs: { wood: 20, fiber: 8, stone: 4 }, blurb: 'Build it on the sand and light it: the rescue ship will see the smoke.' },
};

export const FIRE_RADIUS = 120;          // warmth + light around a campfire
export const PYRE_SMOKE_SECONDS = 9;     // the rescue cinematic length

export const SCORE_PER_DAY = 1000;
export const SCORE_PER_GATHER = 5;
export const SCORE_PER_KILL = 150;
