// Shorebound — the game loop. Wires input, world, creatures, weather, audio
// and the renderer together, and owns the frame: move, gather, fight, sleep,
// rescue. The page loads this module from game/index.html.

import { WORLD } from './config.js';
import { buildWorld, isWater } from './world.js';
import { createPlayer, tickSurvival, movePlayer, startGather, updateGather, swing, craft, build, eatSlot, drink, interact, wakeUp, updateRescue, isNight } from './player.js';
import { createCreatures, tickCreatures, applySwing, threatNearby } from './creatures.js';
import { createWeather, tickWeather, isRaining } from './weather.js';
import { createRenderer, followPlayer, drawFrame } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, sfx, startFireCrackle, stopFireCrackle } from './audio.js';
import { parseShotQuery, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);

export function newGame(seed = WORLD.seed) {
  const world = buildWorld(seed);
  const player = createPlayer(world);
  const creatures = createCreatures(world);
  const weather = createWeather(seed);
  return {
    world,
    player,
    creatures,
    weather,
    seed,
    started: false,
    buildOpen: false,
    shipTimer: 0,
    hurtFlash: 0,
    nearestThreat: null,
    sleepUntil: 0,
  };
}

const game = newGame();
const input = createInput(canvas);

function blocked(x, y) {
  if (x < 24 || x > game.world.width - 24 || y < 24 || y > game.world.height - 24) return true;
  if (isWater(game.world, x, y)) return true;
  for (const node of game.world.nodes) {
    if (node.kind === 'pine' || node.kind === 'palm') {
      if (Math.hypot(node.x - x, node.y - y) < 20) return true;
    }
  }
  return false;
}

function nearFire() {
  const f = game.world.fire;
  return !!f && f.lit && Math.hypot(game.player.x - f.x, game.player.y - f.y) < 150;
}

function inLeanto() {
  const l = game.world.leanto;
  return !!l && Math.hypot(game.player.x - l.x, game.player.y - l.y) < 56;
}

function doSwing() {
  if (!game.started || game.player.sleeping) return;
  if (!swing(game.player)) return;
  ensureAudio();
  sfx.swing();
  const { hits, drops } = applySwing(game.world, game.creatures, game.player);
  if (hits.length > 0) {
    sfx.hit();
    renderer.shake = 0.5;
    for (const drop of drops) {
      game.player.pack.find((s) => s.item === drop.item).count += drop.amount;
      game.player.message = `+${drop.amount} raw boar — cook it at the fire.`;
      game.player.messageTimer = 3;
    }
  }
}

function doInteract() {
  if (!game.started) {
    game.started = true;
    ensureAudio();
    return;
  }
  if (game.buildOpen) {
    game.buildOpen = false;
    return;
  }
  ensureAudio();
  const result = interact(game.player, game.world);
  if (result === 'gather') sfx.chop();
  else if (result === 'cooked') sfx.cook();
  else if (result === 'pyre-lit') sfx.fire();
  else if (result === 'sleep') {
    sfx.sleep();
    game.sleepUntil = performance.now() + 2500;
  }
}

function doBuildMenu() {
  if (!game.started) return;
  game.buildOpen = !game.buildOpen;
}

function doBuildChoice(index) {
  if (!game.buildOpen) return;
  const keys = ['campfire', 'leanto', 'pyre', 'axe', 'waterskin'];
  const key = keys[index];
  if (!key) return;
  ensureAudio();
  const ok = key === 'axe' || key === 'waterskin' ? craft(game.player, key) : build(game.player, game.world, key);
  if (ok) {
    sfx.craft();
    game.buildOpen = false;
  } else {
    game.player.message = 'Not enough materials for that yet.';
    game.player.messageTimer = 2;
  }
}

// Keyboard bindings.
input.on('e', doInteract);
input.on(' ', doSwing);
input.on('b', doBuildMenu);
input.on('q', () => {
  if (game.started) {
    ensureAudio();
    if (drink(game.player, game.world)) sfx.drink();
  }
});
input.on('enter', () => {
  if (!game.started) {
    game.started = true;
    ensureAudio();
  }
});
input.on('r', () => {
  if (game.player.dead) location.reload();
});
input.on('escape', () => {
  game.buildOpen = false;
});
for (let i = 1; i <= 6; i++) {
  input.on(String(i), () => {
    if (game.buildOpen) doBuildChoice(i - 1);
    else if (game.started && eatSlot(game.player, i - 1)) sfx.pickup();
  });
}
input.on('click', (x, y) => {
  if (!game.started) {
    game.started = true;
    ensureAudio();
  }
});

// A staged screenshot scene (?shot=cover&seed=7) starts the game already
// playing, at the scene's fixed state, with no title screen.
const shot = parseShotQuery(location.search);
if (shot) {
  stageShot(game, shot.shot);
  game.started = true;
  // The shot scenes freeze the clock a touch so the render is stable.
  game.frozen = true;
}

let last = performance.now();
let time = 0;
let lastHowl = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  const { player, world, creatures, weather } = game;

  if (game.started && !player.dead && !player.rescued) {
    if (player.sleeping) {
      if (now >= game.sleepUntil) wakeUp(player, world);
    } else {
      const mv = input.moveVector();
      player.running = input.running();
      movePlayer(player, mv.x, mv.y, dt, blocked);
      updateGather(player, world, dt, (kind) => {
        if (kind === 'pine' || kind === 'palm') sfx.chop();
        else sfx.pickup();
      });
      tickWeather(weather, dt);
      const alive = tickSurvival(player, world, dt, nearFire(), inLeanto(), isRaining(weather));
      const events = tickCreatures(world, creatures, player, dt);
      for (const ev of events) {
        if (ev.kind === 'hurt') {
          game.hurtFlash = 0.6;
          renderer.shake = 0.8;
          sfx.hurt();
          if (ev.by === 'wolf') sfx.grunt();
          player.message = ev.by === 'wolf' ? 'A wolf bites you! Get to the fire!' : 'The boar gores you!';
          player.messageTimer = 2;
        }
      }
      if (!alive) {
        sfx.lose();
        stopFireCrackle();
      }
      updateRescue(player, world, dt, game);
      if (player.rescued) {
        sfx.win();
        stopFireCrackle();
      }
      if (isNight(world) && now - lastHowl > 20000) {
        lastHowl = now;
        sfx.howl();
      }
      if (nearFire()) startFireCrackle();
      else stopFireCrackle();
      game.nearestThreat = threatNearby(creatures, player);
    }
    if (game.hurtFlash > 0) game.hurtFlash -= dt;
  }

  if (!game.frozen) followPlayer(renderer, player);
  else {
    // Staged shots frame the player in the middle of the view.
    renderer.camera.x = Math.max(0, Math.min(world.width - WORLD.viewWidth, player.x - WORLD.viewWidth / 2));
    renderer.camera.y = Math.max(0, Math.min(world.height - WORLD.viewHeight, player.y - WORLD.viewHeight / 2));
  }
  drawFrame(renderer, game, time);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
