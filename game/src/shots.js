// Shorebound — staged screenshot scenes. When the page loads with
// ?shot=<name>&seed=<n>, the game is set to a fixed, deterministic state for
// that scene so the screenshots are real renders of the game's own code:
// cover shows the survivor by the campfire at midday with a boar near; gather
// shows wood being chopped; night shows the lean-to, the fire and wolves at
// the edge of the light; signal shows the lit pyre and the rescue ship.
// Nothing here fakes a render — it only plays the real game from a set state.

import { SHOTS } from './config.js';
import { buildWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCreatures } from './creatures.js';
import { createWeather } from './weather.js';

export function parseShotQuery(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') ?? 7);
  if (!shot || !SHOTS.includes(shot)) return null;
  return { shot, seed: Number.isFinite(seed) ? seed : 7 };
}

// Set a fresh game object to one staged scene. The world is always built
// from the same seed, so the island is identical in every shot.
export function stageShot(game, name) {
  const { world, player, creatures } = game;
  if (name === 'cover') {
    world.timeOfDay = 0.32; // bright midday
    world.day = 1;
    player.x = world.camp.x - 60;
    player.y = world.camp.y + 40;
    player.facing = 0.4;
    player.wood = 9;
    player.stone = 5;
    player.fibre = 4;
    player.pack[0].count = 3;
    player.hasAxe = true;
    world.fire = { x: world.camp.x, y: world.camp.y, lit: true };
    world.leanto = { x: world.camp.x + 56, y: world.camp.y + 30 };
    creatures.boars[0].x = player.x + 150;
    creatures.boars[0].y = player.y - 30;
    creatures.boars[0].state = 'charge';
    game.started = true;
  } else if (name === 'gather') {
    world.timeOfDay = 0.24; // late morning
    world.day = 1;
    const pine = world.nodes.find((n) => n.kind === 'pine');
    player.x = pine.x - 44;
    player.y = pine.y + 8;
    player.facing = 0;
    player.hasAxe = true;
    player.wood = 4;
    player.stone = 2;
    player.fibre = 3;
    player.gatherTarget = pine;
    player.gatherTimer = 0.35;
    game.started = true;
  } else if (name === 'night') {
    world.timeOfDay = 0.78; // deep night
    world.day = 2;
    world.fire = { x: world.camp.x, y: world.camp.y, lit: true };
    world.leanto = { x: world.camp.x + 56, y: world.camp.y + 30 };
    player.x = world.camp.x - 30;
    player.y = world.camp.y + 46;
    player.facing = -0.6;
    player.hasAxe = true;
    player.wood = 12;
    player.stone = 6;
    player.fibre = 5;
    player.warmth = 92;
    player.pack[2].count = 2; // cooked boar in the pack
    creatures.wolves = [
      { kind: 'wolf', x: world.camp.x + 190, y: world.camp.y - 60, hp: 2, state: 'stalk', stateTimer: 5, angle: 2.4, flash: 0 },
      { kind: 'wolf', x: world.camp.x - 180, y: world.camp.y - 90, hp: 2, state: 'stalk', stateTimer: 5, angle: -1.2, flash: 0 },
      { kind: 'wolf', x: world.camp.x + 60, y: world.camp.y + 190, hp: 2, state: 'stalk', stateTimer: 5, angle: 0.4, flash: 0 },
    ];
    creatures.wolvesSpawnedTonight = true;
    game.weather.rain = 0.55;
    game.started = true;
  } else if (name === 'signal') {
    world.timeOfDay = 0.42; // golden afternoon
    world.day = 3;
    world.fire = { x: world.camp.x, y: world.camp.y, lit: true };
    world.leanto = { x: world.camp.x + 56, y: world.camp.y + 30 };
    world.pyre = { x: world.pyreSpot.x, y: world.pyreSpot.y, lit: true };
    player.x = world.pyreSpot.x - 70;
    player.y = world.pyreSpot.y + 30;
    player.facing = 0.2;
    player.hasAxe = true;
    player.wood = 3;
    player.stone = 1;
    player.pack[2].count = 1;
    game.shipTimer = 4.2;
    game.started = true;
  }
}

// Build a fresh game set to one staged scene (used by the smoke test too).
export function buildStagedGame(name, seed = 7) {
  const world = buildWorld(seed);
  const player = createPlayer(world);
  const creatures = createCreatures(world);
  const weather = createWeather(seed);
  const game = { world, player, creatures, weather, started: false, buildOpen: false, shipTimer: 0, hurtFlash: 0, nearestThreat: null };
  stageShot(game, name);
  return game;
}
