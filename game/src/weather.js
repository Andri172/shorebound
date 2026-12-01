// Shorebound — weather and the sky. Rain arrives in slow fronts, drifts with
// the wind, and soaks the player unless they are by the fire or under the
// lean-to. Also owns the sun and moon positions the renderer draws.

import { makeRng } from './random.js';

export function createWeather(seed) {
  const rng = makeRng(`weather-${seed}`);
  return {
    rain: 0, // 0 = dry, 1 = downpour
    rainTarget: 0,
    wind: 0.4 + rng() * 0.6,
    windDir: rng() * Math.PI * 2,
    drops: [],
    changeTimer: 18 + rng() * 20,
    rng,
  };
}

// Advance the weather. Rain fronts build and break over tens of seconds.
export function tickWeather(weather, dt) {
  weather.changeTimer -= dt;
  if (weather.changeTimer <= 0) {
    weather.changeTimer = 16 + weather.rng() * 26;
    weather.rainTarget = weather.rng() < 0.38 ? 0.35 + weather.rng() * 0.65 : 0;
    weather.wind = 0.2 + weather.rng() * 0.9;
    weather.windDir += (weather.rng() - 0.5) * 1.2;
  }
  const rate = weather.rainTarget > weather.rain ? 0.05 : 0.03;
  weather.rain += Math.sign(weather.rainTarget - weather.rain) * rate * dt;
  weather.rain = Math.max(0, Math.min(1, weather.rain));

  // Keep a field of falling drops around the camera, recycled as they land.
  const want = Math.floor(weather.rain * 90);
  while (weather.drops.length < want) {
    weather.drops.push({
      x: weather.rng() * 1100 - 70,
      y: -20 - weather.rng() * 60,
      speed: 520 + weather.rng() * 260,
    });
  }
  while (weather.drops.length > want) weather.drops.pop();
  for (const drop of weather.drops) {
    drop.y += drop.speed * dt;
    drop.x += Math.cos(weather.windDir) * weather.wind * 90 * dt;
    if (drop.y > 640) {
      drop.y = -20;
      drop.x = weather.rng() * 1100 - 70;
    }
  }
}

export function isRaining(weather) {
  return weather.rain > 0.25;
}

// Sun height above the horizon, -1 at midnight to 1 at noon.
export function sunHeight(world) {
  return Math.cos(world.timeOfDay * Math.PI * 2 - Math.PI * 0.1);
}

// Where the sun or moon sits on the sky strip the renderer draws.
export function skyBody(world) {
  const night = world.timeOfDay > 0.55 || world.timeOfDay < 0.06;
  const progress = night
    ? (world.timeOfDay > 0.55 ? (world.timeOfDay - 0.55) / 0.51 : (world.timeOfDay + 0.45) / 0.51)
    : (world.timeOfDay - 0.06) / 0.49;
  return { kind: night ? 'moon' : 'sun', x: 0.08 + 0.84 * progress, y: 0.62 - 0.42 * Math.sin(progress * Math.PI) };
}
