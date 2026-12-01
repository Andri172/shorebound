// main.js — Shorebound's conductor. It owns the game state (title, playing,
// paused, build menu, over, won), runs the fixed-step loop, routes input to
// the player, advances the sky, spawns the night's wolves, and ties the
// systems together: dawn regrows the island, sleep skips the dark, and a lit
// pyre calls the rescue ship. Rendering reads this state; it never writes it.

import { DAY_SECONDS, RECIPES, SCORE_PER_DAY, PYRE_SMOKE_SECONDS } from './config.js';
import { World } from './world.js';
import { Sky } from './weather.js';
import { Player } from './player.js';
import { CreaturePack } from './creatures.js';
import { Input } from './input.js';
import { SoundKit } from './audio.js';
import { Renderer } from './render.js';
import { makeRng } from './random.js';
import { stageShotScene } from './shots.js';

const BUILD_ORDER = ['campfire', 'leanTo', 'waterskin', 'stoneAxe', 'pyre'];

export class Game {
  constructor(seed = 7) {
    this.world = new World(seed);
    this.sky = new Sky(seed);
    this.player = new Player(this.world);
    this.creatures = new CreaturePack(this.world, makeRng(seed ^ 0x51ab));
    this.sound = new SoundKit();
    this.input = new Input();
    this.renderer = new Renderer(document.getElementById('game'));
    this.structures = [];
    this.floaters = [];
    this.toasts = [];
    this.state = 'title';
    this.time = 0;
    this.score = 0;
    this.pyreLit = false;
    this.rescueT = 0;
    this.wolvesNight = -1; // the day number whose wolves have already come
    this.won = false;
  }

  toast(text) {
    this.toasts.push({ text, t: 0, alpha: 1 });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  start() {
    if (this.state !== 'title') return;
    this.state = 'playing';
    this.sound.unlock();
    this.toast('Day 1. The tide left you, and not much else. Gather before dark.');
  }

  sleepThroughNight() {
    if (!this.sky.sleepToDawn()) return;
    const p = this.player;
    p.hunger = Math.max(0, p.hunger - 12);
    p.thirst = Math.max(0, p.thirst - 12);
    p.health = Math.min(100, p.health + 15);
    p.warmth = 92;
    this.wolvesNight = this.sky.day; // the pack will not come twice
    this.toast('You sleep under the lean-to and wake with the light.');
  }

  lightPyre() {
    if (this.pyreLit) return;
    this.pyreLit = true;
    this.rescueT = PYRE_SMOKE_SECONDS;
    this.score += 500;
    this.sound.win();
    this.toast('The pyre catches! Smoke climbs into the morning sky…');
  }

  onDawn() {
    this.world.regrow();
    this.score += SCORE_PER_DAY;
    // Restock the boars the island lost.
    const alive = this.creatures.list.filter((c) => c.kind === 'boar' && !c.dead).length;
    for (let i = alive; i < 7; i++) {
      const spot = this.creatures.findSpot(this.world, this.creatures.rng, 260);
      if (spot) {
        const boar = this.creatures.list.find((c) => c.kind === 'boar' && c.dead);
        if (boar) { Object.assign(boar, { x: spot.x, y: spot.y, hp: boar.maxHp, dead: false, state: 'wander' }); }
      }
    }
    this.toast(this.sky.weather === 'Rain' ? `Day ${this.sky.day}. Rain. The fire will struggle; so will you.` : `Day ${this.sky.day}. ${this.sky.weather}. The island provides — barely.`);
    if (this.sky.weather === 'Rain') this.sound.thunder();
  }

  update(dt) {
    this.time += dt;
    for (const f of this.floaters) f.t += dt / 1.1;
    this.floaters = this.floaters.filter((f) => f.t < 1);
    for (const t of this.toasts) { t.t += dt; t.alpha = t.t > 2.6 ? Math.max(0, 1 - (t.t - 2.6) / 0.8) : 1; }
    this.toasts = this.toasts.filter((t) => t.alpha > 0);
    for (const s of this.structures) s.t += dt;

    if (this.state !== 'playing') return;
    const p = this.player;

    if (this.sky.update(dt)) this.onDawn();
    // Nightfall brings the pack, worse every night.
    if (this.sky.isNight && this.wolvesNight !== this.sky.day) {
      this.wolvesNight = this.sky.day;
      const count = this.sky.day <= 1 ? 0 : Math.min(3, this.sky.day - 1);
      if (count > 0) {
        this.creatures.spawnWolves(this, count);
        this.toast('Wolves are moving in the dark. Stay by the fire.');
      }
    }

    p.move(dt, this.input.axis(), this.world);
    p.updateMeters(dt, this.sky, this.world, this);
    this.creatures.update(dt, this);
    this.sound.setFireLevel(p.nearFire ? 1 : 0);

    if (p.dead && this.state === 'playing') {
      this.state = 'over';
      this.sound.lose();
      this.sound.setFireLevel(0);
    }
    if (this.pyreLit && !this.won) {
      this.rescueT -= dt;
      if (this.rescueT <= 0) {
        this.won = true;
        this.state = 'won';
        this.score += this.sky.day * 100;
      }
    }
  }

  handleInput() {
    const inp = this.input;
    if (this.state === 'title') {
      if (inp.hit('Enter') || inp.hit('Space')) this.start();
      return;
    }
    if (this.state === 'over' || this.state === 'won') {
      if (inp.hit('KeyR')) window.location.reload();
      return;
    }
    if (inp.hit('KeyM')) { this.sound.toggleMute(); this.toast(this.sound.muted ? 'Sound off.' : 'Sound on.'); }
    if (this.state === 'build') {
      if (inp.hit('KeyB', 'Escape')) { this.state = 'playing'; return; }
      for (let i = 0; i < BUILD_ORDER.length; i++) {
        if (inp.hit(`Digit${i + 1}`, `Numpad${i + 1}`)) {
          if (this.player.build(BUILD_ORDER[i], this)) this.state = 'playing';
          return;
        }
      }
      return;
    }
    if (this.state === 'paused') {
      if (inp.hit('KeyP', 'Escape')) this.state = 'playing';
      return;
    }
    // Playing.
    if (inp.hit('KeyP', 'Escape')) { this.state = 'paused'; return; }
    if (inp.hit('KeyB')) { this.state = 'build'; return; }
    if (inp.hit('KeyE')) this.player.interact(this.world, this);
    if (inp.hit('Space')) this.player.swing(this);
    if (inp.hit('KeyQ')) this.player.drinkSkin(this);
    for (let i = 0; i < 6; i++) {
      if (inp.hit(`Digit${i + 1}`, `Numpad${i + 1}`)) { this.player.useSlot(i, this); return; }
    }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.handleInput();
    this.update(dt);
    this.renderer.draw(this);
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  run() {
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
}

// Boot: a ?shot=<scene>&seed=<n> URL stages a scene for the screenshots.
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const game = new Game(seed);
if (params.get('shot')) {
  stageShotScene(game, params.get('shot'));
  game.state = 'playing';
}
window.__shorebound = game;
game.run();
