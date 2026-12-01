// shots.js — stages the four screenshot scenes named in shots.json. Each one
// sets the clock, the camp and the pack to a real moment of play — the first
// morning with a fire and a lean-to already raised, a midday chop with a boar
// closing in, a night with wolves at the firelight's edge, and the dawn the
// signal pyre is lit — so the maker's screenshots are honest renders of the
// game's own systems, taken with ?shot=<name>&seed=7.

import { DAY_SECONDS } from './config.js';

function stockCamp(game) {
  const s = game.world.spawn;
  game.structures.push({ kind: 'campfire', x: s.x - 52, y: s.y - 30, t: 0 });
  game.structures.push({ kind: 'leanTo', x: s.x + 66, y: s.y - 44, t: 0 });
  game.player.x = s.x + 6;
  game.player.y = s.y + 6;
  game.player.face = -2.2;
}

function setMeters(game, health, hunger, thirst, warmth) {
  const p = game.player;
  p.health = health; p.hunger = hunger; p.thirst = thirst; p.warmth = warmth;
}

const SCENES = {
  // The cover: day one, mid-morning — a camp already raised on the beach,
  // the pack started, every meter and the road home on screen.
  cover(game) {
    stockCamp(game);
    game.sky.time = DAY_SECONDS * 0.16;
    const p = game.player;
    p.inv.wood = 6; p.inv.stone = 2; p.inv.fiber = 3; p.inv.berry = 4;
    setMeters(game, 100, 88, 84, 100);
    game.score = 350;
    game.toast('Day 1. Fire lit, lean-to raised. Now — a signal.');
  },

  // Midday in the pines: one swing from timber, axe in hand, and a boar
  // deciding whether the castaway is worth charging.
  gather(game) {
    game.sky.time = DAY_SECONDS * 0.30;
    const p = game.player;
    const pine = game.world.nodes.find((n) => n.kind === 'pine');
    p.x = pine.x - 34; p.y = pine.y + 16;
    p.face = Math.atan2(pine.y - p.y, pine.x - p.x);
    pine.hits = 2;
    p.hasAxe = true;
    p.inv.wood = 7; p.inv.stone = 3; p.inv.fiber = 2; p.inv.berry = 2; p.inv.rawMeat = 1;
    setMeters(game, 96, 64, 58, 100);
    p.swingAnim = 0.8;
    game.floaters.push({ x: p.x + 16, y: p.y - 40, text: '+3 Wood', color: '#ffe9a8', t: 0.3 });
    const boar = game.creatures.list.find((c) => c.kind === 'boar');
    if (boar) { boar.x = p.x + 218; boar.y = p.y - 118; boar.face = Math.atan2(p.y - boar.y, p.x - boar.x); boar.state = 'wander'; boar.stateT = 99; }
    game.toast('Something in the trees is watching you work.');
  },

  // Night two: the fire is a small country of light, and the wolves are
  // citizens of everything outside it.
  night(game) {
    stockCamp(game);
    game.sky.day = 2;
    game.sky.time = DAY_SECONDS * 0.78;
    game.wolvesNight = 2;
    const p = game.player;
    p.x = game.world.spawn.x - 16;
    p.y = game.world.spawn.y - 6;
    p.face = 2.6;
    p.inv.wood = 9; p.inv.stone = 1; p.inv.fiber = 2; p.inv.berry = 1; p.inv.rawMeat = 1; p.inv.cookedMeat = 1;
    setMeters(game, 88, 52, 60, 46);
    game.creatures.spawnWolves(game, 2);
    const wolves = game.creatures.list.filter((c) => c.kind === 'wolf');
    if (wolves[0]) { wolves[0].x = p.x - 190; wolves[0].y = p.y - 90; wolves[0].state = 'pace'; }
    if (wolves[1]) { wolves[1].x = p.x + 250; wolves[1].y = p.y + 120; wolves[1].state = 'stalk'; }
    game.toast('Night 2. The wolves keep to the edge of the light.');
  },

  // Dawn of day five: the pyre lit, the smoke going up straight, and a sail
  // on the horizon answering it.
  signal(game) {
    game.sky.day = 5;
    game.sky.time = DAY_SECONDS * 0.045;
    const s = game.world.spawn;
    game.structures.push({ kind: 'campfire', x: s.x - 120, y: s.y - 60, t: 0 });
    game.structures.push({ kind: 'leanTo', x: s.x - 190, y: s.y - 84, t: 0 });
    // The pyre stands on open sand by the water, as the build rules demand:
    // walk south from the camp until the beach check says yes.
    let pyreSpot = { x: s.x + 90, y: s.y + 26 };
    for (let y = s.y; y < s.y + 320; y += 8) {
      if (game.world.isBeach(s.x + 60, y)) { pyreSpot = { x: s.x + 60, y }; break; }
    }
    game.structures.push({ kind: 'pyre', x: pyreSpot.x, y: pyreSpot.y, t: 0 });
    const p = game.player;
    p.x = pyreSpot.x - 58; p.y = pyreSpot.y + 8;
    p.face = 0.5;
    p.hasAxe = true; p.hasWaterskin = true; p.skinFilled = true;
    p.inv.wood = 3; p.inv.stone = 1; p.inv.berry = 2; p.inv.cookedMeat = 1;
    setMeters(game, 92, 70, 76, 88);
    game.pyreLit = true;
    game.rescueT = 999;
    game.score = 4650;
    game.toast('The signal is lit. Hold on — help is coming.');
  },
};

export function stageShotScene(game, name) {
  const scene = SCENES[name];
  if (scene) scene(game);
}
