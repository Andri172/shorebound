// Shorebound — the island's creatures. Boars roam by day and charge when the
// player comes close; wolves arrive after dark, circle the firelight and hunt
// anyone caught away from the flame. Pure logic; render.js draws them.

import { CREATURES, PLAYER } from './config.js';
import { isNight } from './player.js';
import { makeRng, range } from './random.js';

export function createCreatures(world) {
  const rng = makeRng(`creatures-${world.seed}`);
  const boars = [];
  for (let i = 0; i < CREATURES.boars; i++) {
    boars.push({
      kind: 'boar',
      x: 200 + rng() * (world.width - 400),
      y: 200 + rng() * (world.height - 400),
      hp: CREATURES.boar.hp,
      state: 'graze',
      stateTimer: 2 + rng() * 4,
      angle: rng() * Math.PI * 2,
      flash: 0,
    });
  }
  return { boars, wolves: [], wolvesSpawnedTonight: false, rng };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function stepToward(c, tx, ty, speed, dt) {
  const d = Math.hypot(tx - c.x, ty - c.y);
  if (d < 1) return;
  c.x += ((tx - c.x) / d) * speed * dt;
  c.y += ((ty - c.y) / d) * speed * dt;
  c.angle = Math.atan2(ty - c.y, tx - c.x);
}

function stepAway(c, tx, ty, speed, dt) {
  const d = Math.hypot(tx - c.x, ty - c.y) || 1;
  c.x += ((c.x - tx) / d) * speed * dt;
  c.y += ((c.y - ty) / d) * speed * dt;
}

export function spawnWolves(world, creatures) {
  const { rng } = creatures;
  for (let i = 0; i < CREATURES.wolvesPerNight; i++) {
    const angle = rng() * Math.PI * 2;
    const r = 420 + rng() * 160;
    creatures.wolves.push({
      kind: 'wolf',
      x: world.camp.x + Math.cos(angle) * r,
      y: world.camp.y + Math.sin(angle) * r,
      hp: CREATURES.wolf.hp,
      state: 'stalk',
      stateTimer: 3 + rng() * 3,
      angle: rng() * Math.PI * 2,
      flash: 0,
    });
  }
  creatures.wolvesSpawnedTonight = true;
}

// One tick for every creature. Returns events main.js turns into sounds and
// messages: { kind: 'hurt', damage } when the player is bitten or gored.
export function tickCreatures(world, creatures, player, dt) {
  const events = [];
  const night = isNight(world);
  if (night && !creatures.wolvesSpawnedTonight) spawnWolves(world, creatures);
  if (!night) {
    creatures.wolves = [];
    creatures.wolvesSpawnedTonight = false;
  }

  const fire = world.fire;
  const nearFire = fire && fire.lit && dist(player, fire) < 150;

  for (const boar of creatures.boars) {
    if (boar.flash > 0) boar.flash -= dt;
    boar.stateTimer -= dt;
    const d = dist(boar, player);
    if (boar.state === 'graze') {
      if (d < 130 && !player.sleeping) {
        boar.state = 'charge';
        boar.stateTimer = 2.2;
      } else if (boar.stateTimer <= 0) {
        boar.angle = creatures.rng() * Math.PI * 2;
        boar.stateTimer = 2 + creatures.rng() * 4;
      }
      boar.x += Math.cos(boar.angle) * 24 * dt;
      boar.y += Math.sin(boar.angle) * 24 * dt;
    } else if (boar.state === 'charge') {
      stepToward(boar, player.x, player.y, CREATURES.boar.chargeSpeed, dt);
      if (d < CREATURES.boar.radius + PLAYER.radius + 4) {
        player.health -= CREATURES.boar.damage;
        events.push({ kind: 'hurt', damage: CREATURES.boar.damage, by: 'boar' });
        boar.state = 'graze';
        boar.stateTimer = 3;
        stepAway(boar, player.x, player.y, 120, 0.6);
      } else if (boar.stateTimer <= 0) {
        boar.state = 'graze';
        boar.stateTimer = 3;
      }
    }
    boar.x = Math.max(40, Math.min(world.width - 40, boar.x));
    boar.y = Math.max(40, Math.min(world.height - 40, boar.y));
  }

  for (const wolf of creatures.wolves) {
    if (wolf.flash > 0) wolf.flash -= dt;
    wolf.stateTimer -= dt;
    const d = dist(wolf, player);
    const fireDist = fire && fire.lit ? dist(wolf, fire) : Infinity;
    if (wolf.state === 'stalk') {
      // Wolves pace at the edge of the firelight, waiting for an opening.
      if (nearFire) {
        const target = 170;
        if (fireDist > target + 20) stepToward(wolf, fire.x, fire.y, 60, dt);
        else if (fireDist < target - 20) stepAway(wolf, fire.x, fire.y, 60, dt);
        else wolf.angle += 0.5 * dt;
        wolf.x += Math.cos(wolf.angle + Math.PI / 2) * 40 * dt;
        wolf.y += Math.sin(wolf.angle + Math.PI / 2) * 40 * dt;
      } else if (d < 220 && !player.sleeping) {
        wolf.state = 'hunt';
        wolf.stateTimer = 6;
      } else {
        stepToward(wolf, player.x, player.y, 42, dt);
      }
      if (wolf.stateTimer <= 0) wolf.stateTimer = 4;
    } else if (wolf.state === 'hunt') {
      stepToward(wolf, player.x, player.y, CREATURES.wolf.speed, dt);
      if (d < CREATURES.wolf.radius + PLAYER.radius + 4) {
        player.health -= CREATURES.wolf.damage;
        events.push({ kind: 'hurt', damage: CREATURES.wolf.damage, by: 'wolf' });
        wolf.state = 'stalk';
        wolf.stateTimer = 4;
        stepAway(wolf, player.x, player.y, 140, 0.5);
      } else if (wolf.stateTimer <= 0) {
        wolf.state = 'stalk';
        wolf.stateTimer = 4;
      }
    }
    wolf.x = Math.max(30, Math.min(world.width - 30, wolf.x));
    wolf.y = Math.max(30, Math.min(world.height - 30, wolf.y));
  }
  return events;
}

// The player's swing: hurt every creature inside the swing arc. Returns the
// creatures hit and any meat dropped by a kill.
export function applySwing(world, creatures, player) {
  const hits = [];
  const drops = [];
  const reach = PLAYER.swingReach;
  const arc = PLAYER.swingArc;
  const check = (list) => {
    for (const c of list) {
      const d = Math.hypot(c.x - player.x, c.y - player.y);
      if (d > reach + c.radius) continue;
      const ang = Math.atan2(c.y - player.y, c.x - player.x);
      let diff = Math.abs(ang - player.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > arc) continue;
      c.hp -= player.hasAxe ? 2 : 1;
      c.flash = 0.25;
      hits.push(c);
      if (c.hp <= 0) {
        const def = CREATURES[c.kind];
        drops.push({ item: 'meatRaw', amount: def.meat });
        if (c.kind === 'boar') {
          // A fresh boar wanders in from the treeline after a while.
          const rng = creatures.rng;
          creatures.boars.push({
            kind: 'boar',
            x: 80 + rng() * (world.width - 160),
            y: 80 + rng() * (world.height - 160),
            hp: CREATURES.boar.hp,
            state: 'graze',
            stateTimer: 4,
            angle: rng() * Math.PI * 2,
            flash: 0,
          });
        }
      }
    }
  };
  check(creatures.boars);
  check(creatures.wolves);
  creatures.boars = creatures.boars.filter((b) => b.hp > 0);
  creatures.wolves = creatures.wolves.filter((w) => w.hp > 0);
  return { hits, drops };
}

export function threatNearby(creatures, player, maxDist = 320) {
  let nearest = null;
  let best = maxDist;
  for (const c of [...creatures.boars, ...creatures.wolves]) {
    const d = dist(c, player);
    if (d < best) {
      best = d;
      nearest = c;
    }
  }
  return nearest;
}
