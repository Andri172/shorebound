// weather.js — the island's clock and sky. One cycle is a day: dawn, day,
// dusk, night. Each new day rolls its own weather; rain soaks warmth away and
// shrinks the fire, clear days are for ranging far. The main loop asks this
// for the light level, the phase name and whether it is night.

import { DAY_SECONDS, DAWN_END, DUSK_START, NIGHT_START, NIGHT_END } from './config.js';
import { makeRng } from './random.js';

export const PHASES = { DAWN: 'Dawn', DAY: 'Day', DUSK: 'Dusk', NIGHT: 'Night' };

export class Sky {
  constructor(seed) {
    this.rng = makeRng(seed ^ 0x9e3779b9);
    this.time = DAY_SECONDS * 0.10; // wake mid-morning on day 1
    this.day = 1;
    this.weather = 'Clear';
    this.justDawned = false;
  }

  /** 0..1 through the current day. */
  get cycle() { return this.time / DAY_SECONDS; }

  get phase() {
    const c = this.cycle;
    if (c < DAWN_END) return PHASES.DAWN;
    if (c < DUSK_START) return PHASES.DAY;
    if (c < NIGHT_START) return PHASES.DUSK;
    if (c < NIGHT_END) return PHASES.NIGHT;
    return PHASES.DAWN;
  }

  get isNight() { return this.phase === PHASES.NIGHT; }
  get isDark() { const c = this.cycle; return c >= NIGHT_START - 0.03 || c < DAWN_END - 0.02; }

  /** 0 = full daylight, 1 = deepest night; smooth through dawn and dusk. */
  darkness() {
    const c = this.cycle;
    if (c < DAWN_END) return 1 - (c / DAWN_END) * 0.85 - 0.15 + 0.15 * (1 - c / DAWN_END);
    if (c < DUSK_START) return 0;
    if (c < NIGHT_START) return (c - DUSK_START) / (NIGHT_START - DUSK_START);
    if (c < NIGHT_END) return 1;
    return 1 - (c - NIGHT_END) / (1 - NIGHT_END);
  }

  rollWeather() {
    if (this.day === 1) { this.weather = 'Clear'; return; }
    const roll = this.rng.next();
    this.weather = roll < 0.34 ? 'Rain' : roll < 0.55 ? 'Breeze' : 'Clear';
  }

  /** Advance the clock; returns true on the frame a new day begins. */
  update(dt) {
    this.justDawned = false;
    this.time += dt;
    if (this.time >= DAY_SECONDS) {
      this.time -= DAY_SECONDS;
      this.day += 1;
      this.rollWeather();
      this.justDawned = true;
      return true;
    }
    return false;
  }

  /** Sleeping in the lean-to: skip what is left of the night. */
  sleepToDawn() {
    if (!this.isNight) return false;
    this.time = DAY_SECONDS * NIGHT_END + 1;
    return true;
  }

  /** "Day 3 · Dusk" for the HUD. */
  label() { return `Day ${this.day} · ${this.phase}`; }
}
