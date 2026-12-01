// Shorebound — the survivor. Owns the player's body, meters and pack, and
// every action the player takes: walking, gathering, crafting, building,
// eating, drinking and sleeping. Pure logic; rendering and input live
// elsewhere, so the rules can be tested without a browser.

import { DAY_LENGTH, FOOD, METERS, PLAYER, RECIPES } from './config.js';
import { hitNode, nearPond, nearestNode } from './world.js';

export function createPlayer(world) {
  return {
    x: world.width * 0.5,
    y: world.height * 0.88,
    facing: -Math.PI / 2,
    moving: false,
    running: false,
    health: 100,
    hunger: 82,
    thirst: 78,
    warmth: 88,
    // The pack: six slots the player eats from with keys 1-6.
    pack: [
      { item: 'berries', count: 2 },
      { item: 'meatRaw', count: 0 },
      { item: 'meatCooked', count: 0 },
      { item: 'waterskin', count: 0 },
    ],
    wood: 0,
    stone: 0,
    fibre: 0,
    hasAxe: false,
    water: 0, // sips left in the waterskin
    swingTimer: 0,
    gatherTimer: 0,
    gatherTarget: null,
    sleeping: false,
    dead: false,
    rescued: false,
    message: '',
    messageTimer: 0,
    cookedAtFire: 0,
  };
}

export function packCount(player, item) {
  const slot = player.pack.find((s) => s.item === item);
  return slot ? slot.count : 0;
}

export function addToPack(player, item, amount) {
  let slot = player.pack.find((s) => s.item === item);
  if (!slot) {
    slot = { item, count: 0 };
    player.pack.push(slot);
  }
  slot.count = Math.min(PLAYER.carryMax, slot.count + amount);
}

export function say(player, text, seconds = 2.5) {
  player.message = text;
  player.messageTimer = seconds;
}

function clampMeters(player) {
  for (const key of ['health', 'hunger', 'thirst', 'warmth']) {
    player[key] = Math.max(0, Math.min(100, player[key]));
  }
}

// One tick of survival: meters drain, the sun moves, health follows. `nearFire`
// and `inLeanto` are supplied by main.js each frame. Returns true while alive.
export function tickSurvival(player, world, dt, nearFire, inLeanto, raining) {
  if (player.dead || player.rescued) return false;
  world.timeOfDay += dt / DAY_LENGTH;
  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
  }
  const night = isNight(world);
  const drainScale = player.running ? 1.35 : 1;
  player.hunger -= METERS.hungerDrain * drainScale * dt;
  player.thirst -= METERS.thirstDrain * drainScale * dt;
  if (night && !nearFire && !inLeanto) player.warmth -= METERS.warmthDrainNight * dt;
  if (raining && !nearFire && !inLeanto) player.warmth -= METERS.warmthDrainRain * dt;
  if (nearFire) player.warmth += METERS.warmthGainFire * dt;
  if (inLeanto && night) player.warmth += 0.4 * dt;
  if (player.hunger <= 0) player.health -= METERS.healthDrainStarving * dt;
  if (player.thirst <= 0) player.health -= METERS.healthDrainStarving * dt;
  if (player.warmth <= 0) player.health -= METERS.healthDrainFreezing * dt;
  if (player.hunger > 40 && player.thirst > 40 && player.warmth > 40) {
    player.health += METERS.healthRegenFed * dt;
  }
  if (player.messageTimer > 0) player.messageTimer -= dt;
  if (player.swingTimer > 0) player.swingTimer -= dt;
  clampMeters(player);
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
    return false;
  }
  return true;
}

export function isNight(world) {
  return world.timeOfDay > 0.55 || world.timeOfDay < 0.06;
}

export function daylight(world) {
  // 0 at midnight, 1 at noon. Drives the renderer's sky and light.
  const t = world.timeOfDay;
  if (t < 0.06) return 0.12;
  if (t < 0.14) return 0.12 + ((t - 0.06) / 0.08) * 0.88;
  if (t < 0.5) return 1;
  if (t < 0.58) return 1 - ((t - 0.5) / 0.08) * 0.88;
  return 0.12;
}

// Walk one step. `blocked(x, y)` is supplied by main.js (water, nodes, bounds).
export function movePlayer(player, dx, dy, dt, blocked) {
  if (player.dead || player.rescued || player.sleeping) return;
  const speed = player.running ? PLAYER.runSpeed : PLAYER.walkSpeed;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) {
    player.moving = false;
    return;
  }
  const nx = player.x + (dx / len) * speed * dt;
  const ny = player.y + (dy / len) * speed * dt;
  player.facing = Math.atan2(dy, dx);
  player.moving = true;
  if (!blocked(nx, player.y)) player.x = nx;
  if (!blocked(player.x, ny)) player.y = ny;
}

// Start gathering the nearest node, or report why nothing happens.
export function startGather(player, world) {
  if (player.gatherTimer > 0 || player.sleeping) return;
  const node = nearestNode(world, player.x, player.y, 64);
  if (!node) {
    say(player, 'Nothing to gather here. Walk up to a tree, bush, grass or stone.');
    return;
  }
  player.gatherTarget = node;
  player.gatherTimer = PLAYER.gatherTime;
}

// Finish a gather once its timer runs out. Called by main.js each frame.
export function updateGather(player, world, dt, onChop) {
  if (player.gatherTimer <= 0) return;
  player.gatherTimer -= dt;
  if (player.gatherTimer > 0) return;
  const node = player.gatherTarget;
  player.gatherTarget = null;
  if (!node || node.hitsLeft <= 0) return;
  const got = hitNode(world, node, player.hasAxe);
  if (!got) return;
  if (got.item === 'wood') player.wood += got.amount;
  else if (got.item === 'stone') player.stone += got.amount;
  else if (got.item === 'fibre') player.fibre += got.amount;
  else addToPack(player, got.item, got.amount);
  if (onChop) onChop(node.kind);
  say(player, `+${got.amount} ${got.item}${got.spent ? ' — it is spent.' : ''}`);
}

// Swing the axe (or fists) at whatever creature is in reach.
export function swing(player) {
  if (player.swingTimer > 0 || player.sleeping) return false;
  player.swingTimer = PLAYER.swingCooldown;
  return true;
}

export function canCraft(player, recipeKey) {
  const recipe = RECIPES[recipeKey];
  if (!recipe) return false;
  if (recipeKey === 'waterskin') return player.fibre >= recipe.fibre;
  if (recipeKey === 'axe') return player.wood >= recipe.wood && player.stone >= recipe.stone;
  return false;
}

export function craft(player, recipeKey) {
  const recipe = RECIPES[recipeKey];
  if (!recipe || !canCraft(player, recipeKey)) return false;
  if (recipeKey === 'waterskin') {
    player.fibre -= recipe.fibre;
    addToPack(player, 'waterskin', 1);
    player.water = 5;
  } else if (recipeKey === 'axe') {
    player.wood -= recipe.wood;
    player.stone -= recipe.stone;
    player.hasAxe = true;
  }
  say(player, `Crafted a ${recipe.name}. ${recipe.blurb}`);
  return true;
}

export function canBuild(player, world, key) {
  const recipe = RECIPES[key];
  if (!recipe) return false;
  if (key === 'campfire' && world.fire) return false;
  if (key === 'leanto' && world.leanto) return false;
  if (key === 'pyre' && world.pyre) return false;
  return player.wood >= recipe.wood && player.stone >= (recipe.stone ?? 0) && player.fibre >= (recipe.fibre ?? 0);
}

export function build(player, world, key) {
  if (!canBuild(player, world, key)) return false;
  const recipe = RECIPES[key];
  player.wood -= recipe.wood;
  player.stone -= recipe.stone ?? 0;
  player.fibre -= recipe.fibre ?? 0;
  if (key === 'campfire') {
    world.fire = { x: world.camp.x, y: world.camp.y, lit: true };
    say(player, 'Campfire built and lit. Warmth, light, and a place to cook.');
  } else if (key === 'leanto') {
    world.leanto = { x: world.camp.x + 56, y: world.camp.y + 30 };
    say(player, 'Lean-to built. Sleep in it after dark with E.');
  } else if (key === 'pyre') {
    world.pyre = { x: world.pyreSpot.x, y: world.pyreSpot.y, lit: false };
    say(player, 'Signal pyre built on the beach. Light it with E when you are ready.');
  }
  return true;
}

// Cook raw meat at a lit campfire.
export function cookAtFire(player, world) {
  if (!world.fire || !world.fire.lit) return false;
  if (Math.hypot(player.x - world.fire.x, player.y - world.fire.y) > 70) return false;
  if (packCount(player, 'meatRaw') <= 0) {
    say(player, 'No raw meat to cook. Boars carry meat — swing with Space.');
    return false;
  }
  addToPack(player, 'meatRaw', -1);
  addToPack(player, 'meatCooked', 1);
  player.cookedAtFire++;
  say(player, 'Cooked boar over the fire. +38 hunger when eaten.');
  return true;
}

export function eatSlot(player, slotIndex) {
  const slot = player.pack[slotIndex];
  if (!slot || slot.count <= 0) return false;
  const food = FOOD[slot.item];
  if (!food) return false;
  slot.count--;
  player.hunger += food.hunger;
  player.thirst += food.thirst;
  clampMeters(player);
  say(player, `Ate ${food.name}.`);
  return true;
}

export function drink(player, world) {
  if (packCount(player, 'waterskin') <= 0) {
    if (nearPond(world, player.x, player.y)) {
      player.thirst = Math.min(100, player.thirst + 22);
      say(player, 'Drank from the pond. Cold and clear.');
      return true;
    }
    say(player, 'No waterskin. Craft one (4 fibre), or drink at the pond.');
    return false;
  }
  if (player.water <= 0) {
    if (nearPond(world, player.x, player.y)) {
      player.water = 5;
      say(player, 'Refilled the waterskin at the pond.');
      return true;
    }
    say(player, 'Waterskin is empty. Refill it at the pond.');
    return false;
  }
  player.water--;
  player.thirst = Math.min(100, player.thirst + 26);
  say(player, `Drank from the waterskin. ${player.water} sips left.`);
  return true;
}

// Light the pyre, or sleep in the lean-to. Returns what happened.
export function interact(player, world) {
  if (player.sleeping) return 'sleeping';
  if (world.pyre && !world.pyre.lit && Math.hypot(player.x - world.pyre.x, player.y - world.pyre.y) < 70) {
    if (!world.fire) {
      say(player, 'You need a campfire first — carry its flame to the pyre.');
      return 'needs-fire';
    }
    world.pyre.lit = true;
    say(player, 'The pyre catches! Smoke climbs into the sky…', 5);
    return 'pyre-lit';
  }
  if (world.leanto && isNight(world) && Math.hypot(player.x - world.leanto.x, player.y - world.leanto.y) < 56) {
    player.sleeping = true;
    return 'sleep';
  }
  if (world.fire && world.fire.lit && Math.hypot(player.x - world.fire.x, player.y - world.fire.y) < 70) {
    return cookAtFire(player, world) ? 'cooked' : 'fire';
  }
  startGather(player, world);
  return 'gather';
}

// Sleep advances the clock to dawn and restores the body at a cost.
export function wakeUp(player, world) {
  if (!player.sleeping) return;
  player.sleeping = false;
  world.timeOfDay = 0.08;
  world.day += 1;
  player.health = Math.min(100, player.health + METERS.sleepHeal);
  player.hunger = Math.max(5, player.hunger - 18);
  player.thirst = Math.max(5, player.thirst - 22);
  player.warmth = 90;
  say(player, `Day ${world.day}. You wake at dawn, rested.`, 4);
}

// The rescue ship answers a lit pyre after a few seconds of smoke.
export function updateRescue(player, world, dt, state) {
  if (!world.pyre || !world.pyre.lit || player.rescued) return;
  state.shipTimer += dt;
  if (state.shipTimer > 6) {
    player.rescued = true;
    say(player, 'A ship turns toward the smoke. You are going home.', 8);
  }
}
