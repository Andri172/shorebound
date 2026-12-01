// Shorebound — the island. Generates the whole world from a seed: a height
// field that carves sand, grass and forest, a pond, and every gatherable node
// placed so nothing overlaps the camp clearing or the beach. Pure data — no
// canvas, no DOM — so the world can be built and tested anywhere.

import { WORLD } from './config.js';
import { makeNoise, makeRng, range } from './random.js';

// Node kinds the player can gather from. Each carries what it yields and how
// many hits it takes before it is spent.
export const NODE_KINDS = {
  pine: { yield: 'wood', amount: 2, hits: 3, label: 'Pine' },
  palm: { yield: 'wood', amount: 2, hits: 2, label: 'Palm' },
  berry: { yield: 'berries', amount: 3, hits: 1, label: 'Berry Bush' },
  fibre: { yield: 'fibre', amount: 2, hits: 1, label: 'Fibre Grass' },
  stone: { yield: 'stone', amount: 2, hits: 2, label: 'Stone' },
};

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const noise = makeNoise(seed);
  const { width, height } = WORLD;

  // The pond sits in the island's north-west quarter; the camp clearing and
  // the beach pyre spot sit on the south shore.
  const pond = { x: width * 0.3, y: height * 0.26, rx: 150, ry: 95 };
  const camp = { x: width * 0.52, y: height * 0.72 };
  const pyreSpot = { x: width * 0.82, y: height * 0.9 };

  const nodes = [];
  function farFromCamp(x, y, min) {
    const dx = x - camp.x;
    const dy = y - camp.y;
    return Math.hypot(dx, dy) > min;
  }
  function inPond(x, y) {
    const dx = (x - pond.x) / pond.rx;
    const dy = (y - pond.y) / pond.ry;
    return dx * dx + dy * dy < 1.15;
  }
  function onLand(x, y) {
    const edge = Math.min(x, width - x, y, height - y);
    if (edge < 60) return false; // the surf line
    return !inPond(x, y);
  }

  const scatter = (kind, count, minCampDist) => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = 70 + rng() * (width - 140);
      const y = 70 + rng() * (height - 140);
      if (!onLand(x, y)) continue;
      if (!farFromCamp(x, y, minCampDist)) continue;
      if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 42)) continue;
      const def = NODE_KINDS[kind];
      nodes.push({
        id: nodes.length,
        kind,
        x,
        y,
        hitsLeft: def.hits,
        maxHits: def.hits,
        sway: rng() * Math.PI * 2,
      });
      placed++;
    }
  };

  scatter('pine', 26, 130);
  scatter('palm', 10, 130);
  scatter('berry', 14, 110);
  scatter('fibre', 18, 100);
  scatter('stone', 14, 110);

  // A few decorative rocks and tufts that are not gatherable.
  const decor = [];
  for (let i = 0; i < 40; i++) {
    const x = 60 + rng() * (width - 120);
    const y = 60 + rng() * (height - 120);
    if (!onLand(x, y) || !farFromCamp(x, y, 90)) continue;
    decor.push({ x, y, kind: rng() < 0.5 ? 'rock' : 'tuft', size: 4 + rng() * 7 });
  }

  return {
    seed,
    width,
    height,
    pond,
    camp,
    pyreSpot,
    nodes,
    decor,
    // Structures the player builds; null until built.
    fire: null, // { x, y, lit }
    leanto: null, // { x, y }
    pyre: null, // { x, y, lit }
    timeOfDay: 0.08, // 0..1, 0 = dawn, 0.5 = dusk
    day: 1,
    noise,
    rngState: range(rng, 0, 999999),
  };
}

// Height at a point: 0 at the surf, rising inland. Used for shading and for
// keeping the player on the island.
export function heightAt(world, x, y) {
  const nx = x / world.width;
  const ny = y / world.height;
  const edge = Math.min(nx, 1 - nx, ny, 1 - ny);
  const base = Math.min(1, edge / 0.12);
  return base * (0.55 + 0.45 * world.noise(nx, ny));
}

export function isWater(world, x, y) {
  if (heightAt(world, x, y) < 0.12) return true;
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const node of world.nodes) {
    if (node.hitsLeft <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestDist) {
      best = node;
      bestDist = d;
    }
  }
  return best;
}

// One gather hit on a node. Returns what was collected, or null when the
// node is spent. The node is removed from the world when its hits run out.
export function hitNode(world, node, hasAxe) {
  if (node.hitsLeft <= 0) return null;
  node.hitsLeft--;
  const def = NODE_KINDS[node.kind];
  const amount = def.amount * (hasAxe && def.yield === 'wood' ? 2 : 1);
  if (node.hitsLeft <= 0) {
    world.nodes = world.nodes.filter((n) => n !== node);
  }
  return { item: def.yield, amount, spent: node.hitsLeft <= 0 };
}

// Is the point close enough to drink from the pond?
export function nearPond(world, x, y) {
  const dx = (x - world.pond.x) / (world.pond.rx + 30);
  const dy = (y - world.pond.y) / (world.pond.ry + 30);
  return dx * dx + dy * dy < 1;
}
