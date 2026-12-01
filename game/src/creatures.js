// creatures.js — the island's teeth. Boars root around the forest by day and
// charge anything that crowds them; wolves come down at night, hunt the
// player, and will not cross the light of a campfire. Both drop raw meat.
// Their whole behaviour is here: wander, notice, charge, bite, flee, die.

import { clamp, dist2 } from './random.js';
import { WORLD_W, WORLD_H, FIRE_RADIUS, SCORE_PER_KILL } from './config.js';

class Creature {
  constructor(kind, x, y, hp, speed, damage, radius) {
    this.kind = kind;
    this.x = x; this.y = y;
    this.hp = hp; this.maxHp = hp;
    this.speed = speed; this.damage = damage; this.r = radius;
    this.face = Math.random() * Math.PI * 2;
    this.state = 'wander';
    this.stateT = Math.random() * 2;
    this.biteT = 0;
    this.flash = 0;
    this.dead = false;
    this.walkCycle = Math.random() * 6;
  }

  hit(power, fromAngle, game) {
    this.hp -= power;
    this.flash = 1;
    // Knocked back a step from the blow.
    this.x += Math.cos(fromAngle) * 10;
    this.y += Math.sin(fromAngle) * 10;
    game.sound.grunt();
    if (this.hp <= 0 && !this.dead) {
      this.dead = true;
      game.player.kills += 1;
      game.score += SCORE_PER_KILL;
      game.player.addItem('rawMeat', this.kind === 'boar' ? 2 : 1, game);
      game.toast(this.kind === 'boar' ? 'The boar is down. +2 Raw Meat' : 'The wolf is down. +1 Raw Meat');
    } else if (this.kind === 'boar' && this.hp <= 1) {
      this.state = 'flee';
    } else {
      this.state = 'charge';
    }
  }
}

export class CreaturePack {
  constructor(world, rng) {
    this.world = world;
    this.rng = rng;
    this.list = [];
    // A standing population of boars in the woods.
    for (let i = 0; i < 7; i++) {
      const spot = this.findSpot(world, rng, 200);
      if (spot) this.list.push(new Creature('boar', spot.x, spot.y, 3, 96, 7, 17));
    }
  }

  findSpot(world, rng, awayFromSpawn) {
    for (let tries = 0; tries < 40; tries++) {
      const x = rng.range(90, WORLD_W - 90), y = rng.range(90, WORLD_H - 90);
      const t = world.terrainAt(x, y);
      if (t !== 2 && t !== 3) continue;
      if (dist2(x, y, world.spawn.x, world.spawn.y) < awayFromSpawn * awayFromSpawn) continue;
      return { x, y };
    }
    return null;
  }

  /** Nightfall: wolves slip out of the dark treeline toward the player. */
  spawnWolves(game, count) {
    const p = game.player;
    for (let i = 0; i < count; i++) {
      const ang = this.rng.range(0, Math.PI * 2);
      const d = 560 + this.rng.range(0, 160);
      let x = clamp(p.x + Math.cos(ang) * d, 40, WORLD_W - 40);
      let y = clamp(p.y + Math.sin(ang) * d, 40, WORLD_H - 40);
      if (!this.world.isLand(x, y)) { x = p.x + Math.cos(ang) * 300; y = p.y + Math.sin(ang) * 300; }
      this.list.push(new Creature('wolf', x, y, 2, 128, 9, 16));
    }
    if (count > 0) game.sound.howl();
  }

  update(dt, game) {
    const p = game.player;
    const night = game.sky.isNight;
    for (const c of this.list) {
      if (c.dead) continue;
      c.flash = Math.max(0, c.flash - dt * 5);
      c.biteT = Math.max(0, c.biteT - dt);
      c.walkCycle += dt * 8;
      const d2 = dist2(c.x, c.y, p.x, p.y);
      const nearFire = game.structures.some((s) => s.kind === 'campfire' && dist2(c.x, c.y, s.x, s.y) < FIRE_RADIUS * FIRE_RADIUS);

      if (c.kind === 'wolf') {
        if (!night) { c.state = 'flee'; } // wolves melt away at dawn
        else if (nearFire) { c.state = 'pace'; }
        else if (d2 < 460 * 460) c.state = 'charge';
        else c.state = 'stalk';
      } else {
        // Boar: placid until crowded, then it charges; hurt boars run.
        if (c.state !== 'flee') {
          if (d2 < 74 * 74) c.state = 'charge';
          else if (d2 > 190 * 190 && c.state === 'charge') c.state = 'wander';
        }
      }

      let vx = 0, vy = 0;
      const speedMul = c.state === 'charge' ? 1.55 : c.state === 'flee' ? 1.5 : c.state === 'stalk' ? 0.9 : 0.45;
      if (c.state === 'charge' || c.state === 'stalk') {
        const a = Math.atan2(p.y - c.y, p.x - c.x);
        vx = Math.cos(a); vy = Math.sin(a); c.face = a;
      } else if (c.state === 'flee') {
        const a = Math.atan2(c.y - p.y, c.x - p.x);
        vx = Math.cos(a); vy = Math.sin(a); c.face = a;
      } else if (c.state === 'pace') {
        // Circle the firelight, looking for a way in.
        const fire = game.structures.find((s) => s.kind === 'campfire');
        if (fire) {
          const a = Math.atan2(c.y - fire.y, c.x - fire.x) + dt * 0.7;
          const targetX = fire.x + Math.cos(a) * (FIRE_RADIUS + 26);
          const targetY = fire.y + Math.sin(a) * (FIRE_RADIUS + 26);
          vx = targetX - c.x; vy = targetY - c.y;
          const m = Math.hypot(vx, vy) || 1; vx /= m; vy /= m;
          c.face = Math.atan2(p.y - c.y, p.x - c.x);
        }
      } else {
        // Wander: pick a heading, amble, reconsider.
        c.stateT -= dt;
        if (c.stateT <= 0) { c.stateT = this.rng.range(1.5, 4); c.face = this.rng.range(0, Math.PI * 2); }
        vx = Math.cos(c.face); vy = Math.sin(c.face);
      }

      const nx = c.x + vx * c.speed * speedMul * dt;
      const ny = c.y + vy * c.speed * speedMul * dt;
      if (this.world.isLand(nx, c.y)) c.x = nx;
      if (this.world.isLand(c.x, ny)) c.y = ny;

      // Teeth.
      if (c.state === 'charge' && d2 < (c.r + p.r + 6) * (c.r + p.r + 6) && c.biteT <= 0) {
        c.biteT = 0.9;
        p.damage(c.damage, game);
        game.toast(c.kind === 'wolf' ? 'The wolf tears at you!' : 'The boar gores you!');
      }
    }
    // Dawn removes the wolves that fled off; corpses fade.
    this.list = this.list.filter((c) => !(c.kind === 'wolf' && !night && dist2(c.x, c.y, p.x, p.y) > 700 * 700));
  }
}
