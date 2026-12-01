// player.js — the castaway: position and movement, the four survival meters
// (health, hunger, thirst, warmth), the inventory, and every verb the player
// has — gather from a node, swing at a creature, eat and drink, build and
// craft, cook at a fire, sleep in a lean-to, and light the signal pyre.
// The main loop calls these; rendering only reads the state they leave.

import {
  PLAYER_SPEED, PLAYER_RADIUS, SWING_RANGE, SWING_COOLDOWN, INTERACT_RANGE,
  HUNGER_DRAIN, THIRST_DRAIN, WARMTH_DRAIN_NIGHT, WARMTH_DRAIN_RAIN, WARMTH_RESTORE,
  STARVE_HEALTH_DRAIN, FOODS, WATERSKIN_DRINK, RECIPES, FIRE_RADIUS,
  SCORE_PER_GATHER,
} from './config.js';
import { WORLD_W, WORLD_H } from './config.js';
import { clamp, dist2 } from './random.js';

export const ITEM_ORDER = ['wood', 'stone', 'fiber', 'berry', 'rawMeat', 'cookedMeat'];
export const ITEM_NAMES = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fibre', berry: 'Berries',
  rawMeat: 'Raw Meat', cookedMeat: 'Cooked Meat',
};

export class Player {
  constructor(world) {
    this.x = world.spawn.x;
    this.y = world.spawn.y;
    this.r = PLAYER_RADIUS;
    this.face = -Math.PI / 2; // facing up the beach
    this.walkCycle = 0;
    this.moving = false;
    this.health = 100;
    this.hunger = 82;
    this.thirst = 78;
    this.warmth = 100;
    this.inv = { wood: 0, stone: 0, fiber: 0, berry: 0, rawMeat: 0, cookedMeat: 0 };
    this.hasWaterskin = false;
    this.skinFilled = false;
    this.hasAxe = false;
    this.swingTimer = 0;
    this.swingAnim = 0;
    this.hurtFlash = 0;
    this.gathered = 0;   // lifetime pickups, for the score
    this.kills = 0;
    this.dead = false;
    this.deathCause = '';
  }

  addItem(kind, n, game) {
    this.inv[kind] = (this.inv[kind] ?? 0) + n;
    this.gathered += n;
    game.floaters.push({ x: this.x, y: this.y - 34, text: `+${n} ${ITEM_NAMES[kind]}`, color: '#ffe9a8', t: 0 });
    game.score += SCORE_PER_GATHER * n;
  }

  canAfford(needs) { return Object.entries(needs).every(([k, v]) => (this.inv[k] ?? 0) >= v); }
  pay(needs) { for (const [k, v] of Object.entries(needs)) this.inv[k] -= v; }

  move(dt, axis, world) {
    this.moving = axis.x !== 0 || axis.y !== 0;
    if (this.moving) {
      this.face = Math.atan2(axis.y, axis.x);
      this.walkCycle += dt * 9;
      const nx = this.x + axis.x * PLAYER_SPEED * dt;
      const ny = this.y + axis.y * PLAYER_SPEED * dt;
      // Water is a wall except at the pond's edge, where you wade a step in.
      if (world.isLand(nx, this.y) || world.isPond(nx, this.y)) this.x = clamp(nx, this.r, WORLD_W - this.r);
      if (world.isLand(this.x, ny) || world.isPond(this.x, ny)) this.y = clamp(ny, this.r, WORLD_H - this.r);
    }
  }

  /** Drain and restore the meters for one frame; sets `dead` when health runs out. */
  updateMeters(dt, sky, world, game) {
    this.hunger = clamp(this.hunger - HUNGER_DRAIN * dt, 0, 100);
    this.thirst = clamp(this.thirst - THIRST_DRAIN * dt, 0, 100);

    const nearFire = game.structures.some((s) => s.kind === 'campfire' && dist2(this.x, this.y, s.x, s.y) < FIRE_RADIUS * FIRE_RADIUS);
    const inLeanTo = game.structures.some((s) => s.kind === 'leanTo' && dist2(this.x, this.y, s.x, s.y) < 52 * 52);
    this.nearFire = nearFire;
    if (nearFire || inLeanTo) this.warmth = clamp(this.warmth + WARMTH_RESTORE * dt, 0, 100);
    else if (sky.isNight) this.warmth = clamp(this.warmth - WARMTH_DRAIN_NIGHT * dt, 0, 100);
    else if (sky.weather === 'Rain') this.warmth = clamp(this.warmth - WARMTH_DRAIN_RAIN * dt, 0, 100);
    else this.warmth = clamp(this.warmth + WARMTH_RESTORE * 0.4 * dt, 0, 100);

    let bleeding = false;
    if (this.hunger <= 0 || this.thirst <= 0 || this.warmth <= 0) {
      this.health = clamp(this.health - STARVE_HEALTH_DRAIN * dt, 0, 100);
      bleeding = true;
      if (this.health <= 0 && !this.dead) {
        this.dead = true;
        this.deathCause = this.thirst <= 0 ? 'Thirst took you under a foreign sun.'
          : this.warmth <= 0 ? 'The night cold took you before the dawn.'
          : 'Hunger took you within sight of the shore.';
      }
    }
    // A fed, watered, warm body mends itself slowly.
    if (!bleeding && this.hunger > 55 && this.thirst > 55 && this.warmth > 40) {
      this.health = clamp(this.health + 1.1 * dt, 0, 100);
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.4);
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.swingAnim = Math.max(0, this.swingAnim - dt * 3.2);
  }

  damage(amount, game) {
    this.health = clamp(this.health - amount, 0, 100);
    this.hurtFlash = 1;
    game.sound.hurt();
    if (this.health <= 0 && !this.dead) {
      this.dead = true;
      this.deathCause = 'The island\'s teeth were sharper than yours.';
    }
  }

  /** What E would do right now, for the HUD prompt: {label, act} or null. */
  contextAction(world, game) {
    const p = game.player;
    // The pyre, once built, outranks everything: light it and go home.
    const pyre = game.structures.find((s) => s.kind === 'pyre' && dist2(p.x, p.y, s.x, s.y) < 90 * 90);
    if (pyre && !game.won) return { label: 'E — Light the signal pyre', act: 'lightPyre' };
    const fire = game.structures.find((s) => s.kind === 'campfire' && dist2(p.x, p.y, s.x, s.y) < 56 * 56);
    if (fire && p.inv.rawMeat > 0) return { label: 'E — Cook raw meat', act: 'cook' };
    const leanTo = game.structures.find((s) => s.kind === 'leanTo' && dist2(p.x, p.y, s.x, s.y) < 56 * 56);
    if (leanTo && game.sky.isNight) return { label: 'E — Sleep until dawn', act: 'sleep' };
    if (world.isPond(p.x, p.y) || this.nearPondEdge(world)) {
      if (p.hasWaterskin && !p.skinFilled) return { label: 'E — Fill the waterskin', act: 'fillSkin' };
      return { label: 'E — Drink from the pond', act: 'drinkPond' };
    }
    const node = world.nearestNode(p.x, p.y, INTERACT_RANGE);
    if (node) {
      const labels = {
        pine: 'E — Chop the pine', palm: 'E — Chop the palm', bush: 'E — Pick berries',
        grass: 'E — Pull fibre grass', rock: 'E — Pry a stone loose', driftwood: 'E — Take driftwood',
      };
      return { label: labels[node.kind], act: 'gather', node };
    }
    return null;
  }

  nearPondEdge(world) {
    for (const [dx, dy] of [[26, 0], [-26, 0], [0, 26], [0, -26]]) {
      if (world.isPond(this.x + dx, this.y + dy)) return true;
    }
    return false;
  }

  /** Run the context action E offers. */
  interact(world, game) {
    const ctx = this.contextAction(world, game);
    if (!ctx) return;
    const s = game.sound;
    if (ctx.act === 'gather') {
      const node = ctx.node;
      node.hits += 1;
      s.chop();
      const hitsNeeded = node.kind === 'pine' || node.kind === 'palm' ? (this.hasAxe ? 2 : 3) : 1;
      if (node.hits >= hitsNeeded) {
        node.hits = 0;
        node.charges -= 1;
        if (node.kind === 'pine' || node.kind === 'palm') this.addItem('wood', this.hasAxe ? 4 : 3, game);
        else if (node.kind === 'bush') this.addItem('berry', 2, game);
        else if (node.kind === 'grass') this.addItem('fiber', 1, game);
        else if (node.kind === 'rock') this.addItem('stone', 1, game);
        else if (node.kind === 'driftwood') this.addItem('wood', 1, game);
        s.pickup();
      }
    } else if (ctx.act === 'drinkPond') {
      this.thirst = 100;
      s.drink(); s.splash();
      game.toast('You drink deep from the pond.');
    } else if (ctx.act === 'fillSkin') {
      this.skinFilled = true;
      s.splash();
      game.toast('Waterskin filled.');
    } else if (ctx.act === 'cook') {
      this.inv.rawMeat -= 1;
      this.inv.cookedMeat += 1;
      s.eat();
      game.toast('Meat sizzles over the fire. +1 Cooked Meat');
    } else if (ctx.act === 'sleep') {
      game.sleepThroughNight();
    } else if (ctx.act === 'lightPyre') {
      game.lightPyre();
    }
  }

  /** Space: swing fists or the stone axe at whatever is in front. */
  swing(game) {
    if (this.swingTimer > 0) return;
    this.swingTimer = SWING_COOLDOWN;
    this.swingAnim = 1;
    game.sound.swing();
    const tx = this.x + Math.cos(this.face) * SWING_RANGE * 0.7;
    const ty = this.y + Math.sin(this.face) * SWING_RANGE * 0.7;
    for (const c of game.creatures.list) {
      if (c.dead) continue;
      if (dist2(tx, ty, c.x, c.y) < (c.r + 20) * (c.r + 20)) {
        c.hit(this.hasAxe ? 2 : 1, this.face, game);
        return;
      }
    }
    // A swing at a tree still chips it.
    const node = game.world.nearestNode(tx, ty, 40);
    if (node && (node.kind === 'pine' || node.kind === 'palm')) this.interact(game.world, game);
  }

  /** Number keys 1..6 eat or drink straight from the pack. */
  useSlot(index, game) {
    const kind = ITEM_ORDER[index];
    if (!kind) return;
    if (kind === 'berry' || kind === 'rawMeat' || kind === 'cookedMeat') {
      if (this.inv[kind] <= 0) return;
      this.inv[kind] -= 1;
      const f = FOODS[kind];
      this.hunger = clamp(this.hunger + f.hunger, 0, 100);
      this.thirst = clamp(this.thirst + f.thirst, 0, 100);
      this.health = clamp(this.health + f.health, 0, 100);
      game.sound.eat();
      game.toast(`You eat ${ITEM_NAMES[kind].toLowerCase()}.`);
    }
  }

  /** Drink from the waterskin (key Q). */
  drinkSkin(game) {
    if (!this.hasWaterskin) { game.toast('You need a waterskin — craft one from fibre (B).'); return; }
    if (!this.skinFilled) { game.toast('The waterskin is empty. Fill it at the pond.'); return; }
    this.skinFilled = false;
    this.thirst = clamp(this.thirst + WATERSKIN_DRINK, 0, 100);
    game.sound.drink();
    game.toast('You drink from the waterskin.');
  }

  /** Try to build or craft a recipe id at the player's feet. */
  build(recipeId, game) {
    const recipe = RECIPES[recipeId];
    if (!recipe) return false;
    if (recipeId === 'waterskin' && this.hasWaterskin) { game.toast('You already carry a waterskin.'); return false; }
    if (recipeId === 'stoneAxe' && this.hasAxe) { game.toast('Your stone axe is already keen.'); return false; }
    if (!this.canAfford(recipe.needs)) {
      const missing = Object.entries(recipe.needs)
        .filter(([k, v]) => (this.inv[k] ?? 0) < v)
        .map(([k, v]) => `${v - (this.inv[k] ?? 0)} more ${ITEM_NAMES[k].toLowerCase()}`)
        .join(', ');
      game.toast(`Not enough for a ${recipe.name}: ${missing}.`);
      return false;
    }
    if (recipeId === 'pyre' && !game.world.isBeach(this.x, this.y)) {
      game.toast('The signal pyre must stand on open sand by the water.');
      return false;
    }
    this.pay(recipe.needs);
    game.sound.build();
    if (recipeId === 'waterskin') { this.hasWaterskin = true; game.toast('Waterskin crafted. Fill it at the pond (E), drink with Q.'); return true; }
    if (recipeId === 'stoneAxe') { this.hasAxe = true; game.toast('Stone axe crafted. Chopping and fighting just got easier.'); return true; }
    const bx = this.x + Math.cos(this.face) * 44;
    const by = this.y + Math.sin(this.face) * 44;
    game.structures.push({ kind: recipeId, x: bx, y: by, t: 0 });
    game.toast(`${recipe.name} built.`);
    return true;
  }
}
