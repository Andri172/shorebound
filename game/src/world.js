// world.js — grows the island from a seed: a sand ring around grass and
// forest, a fresh-water pond, and every harvestable node the player lives on
// (pines and palms to chop, berry bushes, grass tufts for fibre, rock piles,
// driftwood on the tide line). Nodes carry charges and regrow at dawn, so the
// island can feed a careful player forever but never all at once.

import { WORLD_W, WORLD_H } from './config.js';
import { makeRng, dist2 } from './random.js';

export const TILE = 64;

// Terrain kinds, painted per tile.
export const T_WATER = 0, T_SAND = 1, T_GRASS = 2, T_FOREST = 3, T_POND = 4;

export class World {
  constructor(seed) {
    this.seed = seed;
    const rng = makeRng(seed);
    this.cols = Math.ceil(WORLD_W / TILE);
    this.rows = Math.ceil(WORLD_H / TILE);
    this.tiles = new Uint8Array(this.cols * this.rows);
    this.growTerrain(rng);
    this.nodes = [];
    this.scatterNodes(rng);
    this.decor = [];
    this.scatterDecor(rng);
  }

  tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return T_WATER;
    return this.tiles[ty * this.cols + tx];
  }
  terrainAt(x, y) { return this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE)); }
  isLand(x, y) { const t = this.terrainAt(x, y); return t === T_SAND || t === T_GRASS || t === T_FOREST; }
  isPond(x, y) { return this.terrainAt(x, y) === T_POND; }
  /** True when the point is on sand close to water — where the pyre belongs. */
  isBeach(x, y) {
    if (this.terrainAt(x, y) !== T_SAND) return false;
    for (let r = 1; r <= 2; r++) {
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
        if (this.tileAt(Math.floor(x / TILE) + dx, Math.floor(y / TILE) + dy) === T_WATER) return true;
      }
    }
    return false;
  }

  growTerrain(rng) {
    const cx = WORLD_W / 2, cy = WORLD_H / 2;
    // A blobby island: distance from centre, wobbled by a few sine waves.
    const wob = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
    for (let ty = 0; ty < this.rows; ty++) {
      for (let tx = 0; tx < this.cols; tx++) {
        const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
        const dx = (x - cx) / (WORLD_W * 0.46), dy = (y - cy) / (WORLD_H * 0.46);
        let d = Math.sqrt(dx * dx + dy * dy);
        d += 0.10 * Math.sin(Math.atan2(dy, dx) * 3 + wob[0])
           + 0.07 * Math.sin(Math.atan2(dy, dx) * 5 + wob[1])
           + 0.05 * Math.sin(x * 0.004 + wob[2]);
        let t = T_WATER;
        if (d < 0.86) t = T_SAND;
        if (d < 0.74) t = T_GRASS;
        if (d < 0.52) t = T_FOREST;
        this.tiles[ty * this.cols + tx] = t;
      }
    }
    // Carve the pond into the grass on one side of the island.
    this.pond = { x: cx + WORLD_W * 0.21, y: cy - WORLD_H * 0.16, r: 118 };
    for (let ty = 0; ty < this.rows; ty++) {
      for (let tx = 0; tx < this.cols; tx++) {
        const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
        if (dist2(x, y, this.pond.x, this.pond.y) < this.pond.r * this.pond.r) {
          if (this.tiles[ty * this.cols + tx] !== T_WATER) this.tiles[ty * this.cols + tx] = T_POND;
        }
      }
    }
    // The castaway washes up on the south beach.
    this.spawn = { x: cx, y: cy + WORLD_H * 0.335 };
  }

  addNode(kind, x, y, charges) {
    this.nodes.push({ kind, x, y, charges, maxCharges: charges, hits: 0, sway: Math.random() * 6.28 });
  }

  scatterNodes(rng) {
    const place = (kind, count, terrainWanted, charges, minGap = 54) => {
      let placed = 0, guard = 0;
      while (placed < count && guard++ < count * 60) {
        const x = rng.range(70, WORLD_W - 70), y = rng.range(70, WORLD_H - 70);
        if (!terrainWanted.includes(this.terrainAt(x, y))) continue;
        if (dist2(x, y, this.spawn.x, this.spawn.y) < 90 * 90) continue;
        if (this.nodes.some((n) => dist2(x, y, n.x, n.y) < minGap * minGap)) continue;
        this.addNode(kind, x, y, charges);
        placed++;
      }
    };
    place('pine', 46, [T_FOREST, T_GRASS], 3, 66);
    place('palm', 20, [T_SAND, T_GRASS], 3, 66);
    place('bush', 26, [T_GRASS, T_FOREST], 3, 60);
    place('grass', 40, [T_GRASS, T_FOREST, T_SAND], 2, 44);
    place('rock', 16, [T_GRASS, T_FOREST, T_SAND], 3, 70);
    // Driftwood washes up on the tide line: sand only, near the spawn beach.
    place('driftwood', 12, [T_SAND], 1, 50);
  }

  scatterDecor(rng) {
    // Pure set dressing: pebbles, shells, flowers, tuft shadows.
    for (let i = 0; i < 260; i++) {
      const x = rng.range(20, WORLD_W - 20), y = rng.range(20, WORLD_H - 20);
      const t = this.terrainAt(x, y);
      if (t === T_WATER || t === T_POND) continue;
      this.decor.push({ x, y, kind: rng.pick(['pebble', 'shell', 'flower', 'tuft']), r: rng.range(2, 5), rot: rng.range(0, 6.28) });
    }
  }

  /** The nearest live node of any kind within range of a point, or null. */
  nearestNode(x, y, range) {
    let best = null, bestD = range * range;
    for (const n of this.nodes) {
      if (n.charges <= 0) continue;
      const d = dist2(x, y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  /** Dawn renewal: bushes fruit again, tufts regrow, felled trees stay down a day. */
  regrow() {
    for (const n of this.nodes) {
      if (n.kind === 'bush' || n.kind === 'grass') n.charges = n.maxCharges;
      else if ((n.kind === 'pine' || n.kind === 'palm') && n.charges === 0 && Math.random() < 0.4) n.charges = n.maxCharges;
      n.hits = 0;
    }
  }
}
