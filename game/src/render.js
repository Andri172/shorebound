// Shorebound — the renderer. Draws the whole game on one canvas: island,
// pond and beach, every tree and stone, the survivor, boars and wolves, the
// campfire's light, the HUD in the same hand-drawn art, and the day/night
// sky. All art is drawn by this file's own code — no images anywhere.

import { WORLD } from './config.js';
import { daylight, isNight } from './player.js';
import { heightAt, isWater } from './world.js';
import { skyBody } from './weather.js';

const VIEW_W = WORLD.viewWidth;
const VIEW_H = WORLD.viewHeight;

// Palette: warm sand, deep green, cold night blue. The HUD reuses these so
// the interface reads as part of the world.
export const PALETTE = {
  sand: '#d9c08a',
  sandDark: '#c2a76c',
  grass: '#5d8a4a',
  grassDark: '#476b38',
  forest: '#3c6b34',
  water: '#3f7d9e',
  waterDeep: '#2c5f7c',
  night: '#0d1b33',
  fire: '#ff9a3c',
  fireCore: '#ffd23c',
  hudBg: 'rgba(12, 20, 12, 0.72)',
  hudText: '#f2e8c9',
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  return { canvas, ctx, camera: { x: 0, y: 0 }, shake: 0 };
}

function clampCamera(renderer, world) {
  const cam = renderer.camera;
  cam.x = Math.max(0, Math.min(world.width - VIEW_W, cam.x));
  cam.y = Math.max(0, Math.min(world.height - VIEW_H, cam.y));
}

export function followPlayer(renderer, player) {
  renderer.camera.x = player.x - VIEW_W / 2;
  renderer.camera.y = player.y - VIEW_H / 2;
  clampCamera(renderer, { width: WORLD.width, height: WORLD.height });
}

function drawTerrain(renderer, world) {
  const { ctx, camera } = renderer;
  const tile = 88;
  const x0 = Math.max(0, Math.floor(camera.x / tile) * tile);
  const y0 = Math.max(0, Math.floor(camera.y / tile) * tile);
  for (let y = y0; y < camera.y + VIEW_H + tile; y += tile) {
    for (let x = x0; x < camera.x + VIEW_W + tile; x += tile) {
      const h = heightAt(world, x + tile / 2, y + tile / 2);
      let fill;
      if (h < 0.12) fill = PALETTE.waterDeep;
      else if (h < 0.2) fill = PALETTE.water;
      else if (h < 0.3) fill = PALETTE.sand;
      else if (h < 0.45) fill = PALETTE.sandDark;
      else fill = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0 ? PALETTE.grass : PALETTE.grassDark;
      ctx.fillStyle = fill;
      ctx.fillRect(x - camera.x, y - camera.y, tile + 1, tile + 1);
      // A few grass blades on the green tiles, placed by a stable hash.
      if (h >= 0.3) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        if (hash > 0.45) {
          ctx.strokeStyle = 'rgba(30, 60, 25, 0.5)';
          ctx.lineWidth = 1.5;
          const bx = x - camera.x + (hash * tile) % tile;
          const by = y - camera.y + ((hash * 7) % 1) * tile;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + 3, by - 8);
          ctx.stroke();
        }
      }
    }
  }
  // The pond: a still blue ellipse with a pale rim.
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath();
  ctx.ellipse(world.pond.x - camera.x, world.pond.y - camera.y, world.pond.rx, world.pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 244, 220, 0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawNode(renderer, node, time) {
  const { ctx, camera } = renderer;
  const x = node.x - camera.x;
  const y = node.y - camera.y;
  const sway = Math.sin(time * 1.2 + node.sway) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  if (node.kind === 'pine') {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(-3, 0, 6, 14);
    ctx.fillStyle = node.hitsLeft < node.maxHits ? '#2f5b2a' : '#3c6b34';
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.lineTo(-20, -6);
    ctx.lineTo(20, -6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.lineTo(-14, -24);
    ctx.lineTo(14, -24);
    ctx.closePath();
    ctx.fill();
  } else if (node.kind === 'palm') {
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(-3, -10, 6, 26);
    ctx.strokeStyle = '#4a7a35';
    ctx.lineWidth = 5;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(Math.cos(a) * 22, -10 + Math.sin(a) * 22 - 8, Math.cos(a) * 34, -10 + Math.sin(a) * 34 + 6);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a4a20';
    ctx.beginPath();
    ctx.arc(4, -8, 4, 0, Math.PI * 2);
    ctx.arc(-4, -6, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'berry') {
    ctx.fillStyle = '#2f5b2a';
    ctx.beginPath();
    ctx.arc(-8, -4, 12, 0, Math.PI * 2);
    ctx.arc(8, -6, 12, 0, Math.PI * 2);
    ctx.arc(0, -14, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c23b5e';
    for (const [bx, by] of [[-8, -10], [6, -14], [0, -4], [10, -4]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'fibre') {
    ctx.strokeStyle = '#b8a95a';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4, 0);
      ctx.quadraticCurveTo(i * 6, -14, i * 8, -20 - Math.abs(i) * -2);
      ctx.stroke();
    }
  } else if (node.kind === 'stone') {
    ctx.fillStyle = '#8a8d90';
    ctx.beginPath();
    ctx.ellipse(0, -4, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a9adb0';
    ctx.beginPath();
    ctx.ellipse(-3, -7, 8, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // A fading ring shows a node is spent.
  if (node.hitsLeft < node.maxHits) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${node.hitsLeft}/${node.maxHits}`, x, y - 52);
  }
}

function drawStructure(renderer, world) {
  const { ctx, camera } = renderer;
  if (world.fire) {
    const x = world.fire.x - camera.x;
    const y = world.fire.y - camera.y;
    ctx.fillStyle = '#6e6e6e';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 26, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a2c14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 18, y + 2);
    ctx.lineTo(x + 18, y + 8);
    ctx.moveTo(x + 18, y + 2);
    ctx.lineTo(x - 18, y + 8);
    ctx.stroke();
    if (world.fire.lit) {
      const flick = 1 + Math.sin(Date.now() / 90) * 0.12;
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(x, y - 34 * flick);
      ctx.quadraticCurveTo(x + 12, y - 8, x, y + 4);
      ctx.quadraticCurveTo(x - 12, y - 8, x, y - 34 * flick);
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.moveTo(x, y - 20 * flick);
      ctx.quadraticCurveTo(x + 7, y - 4, x, y + 4);
      ctx.quadraticCurveTo(x - 7, y - 4, x, y - 20 * flick);
      ctx.fill();
    }
  }
  if (world.leanto) {
    const x = world.leanto.x - camera.x;
    const y = world.leanto.y - camera.y;
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.moveTo(x - 34, y + 12);
    ctx.lineTo(x - 30, y - 26);
    ctx.lineTo(x + 30, y - 26);
    ctx.lineTo(x + 34, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4a7a35';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 12, y - 26);
      ctx.lineTo(x + i * 14, y + 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#2c1f10';
    ctx.fillRect(x - 12, y - 8, 24, 20);
  }
  if (world.pyre) {
    const x = world.pyre.x - camera.x;
    const y = world.pyre.y - camera.y;
    ctx.fillStyle = '#5a3a22';
    ctx.strokeStyle = '#4a2c14';
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x - 20 + i * 13, y + 10);
      ctx.lineTo(x - 14 + i * 13, y - 22);
      ctx.stroke();
    }
    if (world.pyre.lit) {
      ctx.fillStyle = PALETTE.fire;
      ctx.beginPath();
      ctx.moveTo(x, y - 52);
      ctx.quadraticCurveTo(x + 18, y - 12, x, y + 6);
      ctx.quadraticCurveTo(x - 18, y - 12, x, y - 52);
      ctx.fill();
      ctx.fillStyle = 'rgba(220, 220, 220, 0.55)';
      ctx.beginPath();
      ctx.ellipse(x + 10, y - 90, 12, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(renderer, player, time) {
  const { ctx, camera } = renderer;
  const x = player.x - camera.x;
  const y = player.y - camera.y;
  const bob = player.moving ? Math.sin(time * 10) * 2 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12 - bob, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: a castaway in a torn shirt, axe on the shoulder when owned.
  ctx.fillStyle = '#c98a4a';
  ctx.beginPath();
  ctx.arc(0, -6, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(0, -22, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2e1e';
  ctx.beginPath();
  ctx.arc(0, -26, 8, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#202020';
  ctx.beginPath();
  ctx.arc(-3, -23, 1.4, 0, Math.PI * 2);
  ctx.arc(3, -23, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Facing tick.
  ctx.strokeStyle = '#e8b98a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(Math.cos(player.facing) * 14, -6 + Math.sin(player.facing) * 14);
  ctx.stroke();
  if (player.hasAxe) {
    ctx.save();
    ctx.translate(10, -14);
    ctx.rotate(0.7);
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(0, 10);
    ctx.stroke();
    ctx.fillStyle = '#9aa0a3';
    ctx.fillRect(-2, -14, 10, 8);
    ctx.restore();
  }
  // Swing arc flash.
  if (player.swingTimer > 0.25) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 34, player.facing - 0.9, player.facing + 0.9);
    ctx.stroke();
  }
  // Gather progress ring.
  if (player.gatherTimer > 0 && player.gatherTarget) {
    const p = 1 - player.gatherTimer / 0.6;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 22, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  if (player.sleeping) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('z z z', x + 18, y - 34);
  }
}

function drawCreature(renderer, c, time) {
  const { ctx, camera } = renderer;
  const x = c.x - camera.x;
  const y = c.y - camera.y;
  const flash = c.flash > 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (c.kind === 'boar') {
    ctx.fillStyle = flash ? '#fff' : '#6b4a35';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(16, -4, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8d8b0';
    ctx.beginPath();
    ctx.moveTo(20, -10);
    ctx.lineTo(24, -16);
    ctx.lineTo(26, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2e8c9';
    ctx.beginPath();
    ctx.moveTo(22, 2);
    ctx.lineTo(28, 0);
    ctx.lineTo(22, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(18, -6, 1.6, 0, Math.PI * 2);
    ctx.fill();
    // Bristled back.
    ctx.strokeStyle = '#3a2a1e';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 6, -9);
      ctx.lineTo(i * 6 + 2, -15);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = flash ? '#fff' : '#5a5f6b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(13, -5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, -11);
    ctx.lineTo(12, -18);
    ctx.lineTo(15, -11);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, -11);
    ctx.lineTo(18, -18);
    ctx.lineTo(21, -11);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#4a4f5b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, -2);
    ctx.quadraticCurveTo(-22, -10, -18, -16);
    ctx.stroke();
    // Eyes glow at night.
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.arc(15, -7, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (c.hp < (c.kind === 'boar' ? 3 : 2)) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 14, y - 28, 28, 4);
    ctx.fillStyle = '#e84a3c';
    ctx.fillRect(x - 14, y - 28, 28 * (c.hp / (c.kind === 'boar' ? 3 : 2)), 4);
  }
}

function drawNightOverlay(renderer, world, weather) {
  const { ctx } = renderer;
  const light = daylight(world);
  const darkness = 1 - light;
  if (darkness <= 0.03) return;
  ctx.fillStyle = `rgba(8, 14, 40, ${darkness * 0.62})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Firelight: a warm hole in the darkness around every lit flame.
  const flames = [];
  if (world.fire && world.fire.lit) flames.push(world.fire);
  if (world.pyre && world.pyre.lit) flames.push(world.pyre);
  for (const f of flames) {
    const x = f.x - renderer.camera.x;
    const y = f.y - renderer.camera.y;
    const radius = 190 + Math.sin(Date.now() / 120) * 12;
    const grad = ctx.createRadialGradient(x, y, 10, x, y, radius);
    grad.addColorStop(0, 'rgba(255, 170, 60, 0.5)');
    grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // The moon in the sky strip.
  const body = skyBody(world);
  if (body.kind === 'moon') {
    ctx.fillStyle = '#e8ecf2';
    ctx.beginPath();
    ctx.arc(body.x * VIEW_W, body.y * 90, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,190,205,0.7)';
    ctx.beginPath();
    ctx.arc(body.x * VIEW_W - 4, body.y * 90 - 3, 3, 0, Math.PI * 2);
    ctx.arc(body.x * VIEW_W + 5, body.y * 90 + 4, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRain(renderer, weather) {
  const { ctx } = renderer;
  if (weather.rain < 0.1) return;
  ctx.strokeStyle = `rgba(180, 200, 230, ${0.25 + weather.rain * 0.35})`;
  ctx.lineWidth = 1;
  for (const drop of weather.drops) {
    ctx.beginPath();
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - 4, drop.y + 14);
    ctx.stroke();
  }
}

// ---- HUD ----

function meterBar(ctx, x, y, label, value, color) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(x, y, 168, 20);
  ctx.fillStyle = color;
  ctx.fillRect(x + 62, y + 5, 100 * Math.max(0, value / 100), 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(x + 62, y + 5, 100, 10);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + 14);
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x + 166, y + 14);
  ctx.textAlign = 'left';
}

const ITEM_LABELS = {
  berries: 'Berries',
  meatRaw: 'Raw Boar',
  meatCooked: 'Cooked Boar',
  waterskin: 'Waterskin',
};

export function drawHud(renderer, game) {
  const { ctx } = renderer;
  const { player, world, weather, creatures } = game;
  // Top-left: the four meters.
  meterBar(ctx, 12, 12, 'HEALTH', player.health, '#d94a3c');
  meterBar(ctx, 12, 36, 'HUNGER', player.hunger, '#e8a13c');
  meterBar(ctx, 12, 60, 'THIRST', player.thirst, '#3c8fd9');
  meterBar(ctx, 12, 84, 'WARMTH', player.warmth, '#ff7a3c');
  // Top-right: day, clock and weather.
  const hour = Math.floor(world.timeOfDay * 24);
  const minute = Math.floor((world.timeOfDay * 24 - hour) * 60);
  const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const night = isNight(world);
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(VIEW_W - 196, 12, 184, 44);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`DAY ${world.day}  ${clock}`, VIEW_W - 22, 29);
  ctx.font = '12px sans-serif';
  ctx.fillText(night ? 'Night — wolves hunt' : weather.rain > 0.25 ? 'Rain — stay warm' : 'Daylight — gather', VIEW_W - 22, 47);
  ctx.textAlign = 'left';
  // Objective line under the clock.
  const goal = world.pyre && world.pyre.lit
    ? 'The ship is coming — stay alive!'
    : world.pyre
      ? 'Light the pyre on the beach (E)'
      : world.fire
        ? 'Build the signal pyre: 12 wood, 4 stone (B)'
        : 'Gather wood and stone — build a campfire (B)';
  ctx.fillStyle = 'rgba(12, 20, 12, 0.6)';
  ctx.fillRect(VIEW_W - 196, 60, 184, 22);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(goal, VIEW_W - 22, 75);
  ctx.textAlign = 'left';
  // Bottom: the pack and the gathered stock.
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(12, VIEW_H - 74, 560, 62);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('PACK  (1-6 eat · Q drink · E gather · B build · Space swing)', 22, VIEW_H - 56);
  ctx.font = '12px sans-serif';
  player.pack.forEach((slot, i) => {
    const label = ITEM_LABELS[slot.item] ?? slot.item;
    ctx.fillStyle = slot.count > 0 ? PALETTE.hudText : 'rgba(242,232,201,0.4)';
    ctx.fillText(`${i + 1} ${label} ×${slot.count}`, 22 + i * 118, VIEW_H - 36);
  });
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`Wood ${player.wood} · Stone ${player.stone} · Fibre ${player.fibre}${player.hasAxe ? ' · Axe' : ''}${player.water > 0 ? ` · Water ${player.water}` : ''}`, 22, VIEW_H - 20);
  // Build menu, when open.
  if (game.buildOpen) {
    const items = [
      ['Campfire', '5 wood, 3 stone'],
      ['Lean-to', '8 wood, 6 fibre'],
      ['Signal Pyre', '12 wood, 4 stone'],
      ['Stone Axe', '3 wood, 2 stone'],
      ['Waterskin', '4 fibre'],
    ];
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(VIEW_W / 2 - 150, VIEW_H / 2 - 96, 300, 170);
    ctx.strokeStyle = '#f2e8c9';
    ctx.strokeRect(VIEW_W / 2 - 150, VIEW_H / 2 - 96, 300, 170);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD  (press the number)', VIEW_W / 2, VIEW_H / 2 - 72);
    ctx.font = '12px sans-serif';
    items.forEach(([name, cost], i) => {
      ctx.fillText(`${i + 1}. ${name} — ${cost}`, VIEW_W / 2, VIEW_H / 2 - 48 + i * 22);
    });
    ctx.font = '11px sans-serif';
    ctx.fillText('B or Esc closes', VIEW_W / 2, VIEW_H / 2 + 58);
    ctx.textAlign = 'left';
  }
  // The player's own message line.
  if (player.messageTimer > 0 && player.message) {
    ctx.fillStyle = 'rgba(12, 20, 12, 0.72)';
    const w = ctx.measureText(player.message).width + 24;
    ctx.fillRect(VIEW_W / 2 - w / 2, VIEW_H - 108, w, 26);
    ctx.fillStyle = '#fff';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(player.message, VIEW_W / 2, VIEW_H - 90);
    ctx.textAlign = 'left';
  }
  // A red flash at the screen edge when hurt.
  if (game.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200, 30, 20, ${Math.min(0.4, game.hurtFlash)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Threat warning.
  if (game.nearestThreat && !player.dead) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${game.nearestThreat.kind === 'wolf' ? 'Wolf' : 'Boar'} close — swing with Space!`, VIEW_W / 2, 118);
    ctx.textAlign = 'left';
  }
}

function drawTitleScreen(renderer, game) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(8, 16, 10, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#f2e8c9';
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('SHOREBOUND', VIEW_W / 2, 150);
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillStyle = '#e8c98a';
  ctx.fillText('You washed ashore alone. Survive the island. Light the pyre. Go home.', VIEW_W / 2, 186);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#f2e8c9';
  const lines = [
    'WASD / arrows — move · Shift — run · E — gather / use · Space — swing',
    'B — build (campfire, lean-to, signal pyre) · 1-6 — eat · Q — drink',
    'Chop pines and palms, pick berries, pull fibre, drink from the pond.',
    'Boars charge by day. Wolves hunt by night — stay in the firelight.',
    'Cook meat at the fire. Sleep in the lean-to to reach the dawn.',
    'Build the signal pyre on the beach and light it to call the rescue ship.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 250 + i * 28));
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#ffd23c';
  ctx.fillText('Press ENTER or click to begin', VIEW_W / 2, 470);
  ctx.textAlign = 'left';
}

function drawEndScreen(renderer, game) {
  const { ctx } = renderer;
  const won = game.player.rescued;
  ctx.fillStyle = won ? 'rgba(20, 50, 30, 0.85)' : 'rgba(40, 10, 10, 0.85)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#f2e8c9';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(won ? 'RESCUED!' : 'THE ISLAND KEEPS YOU', VIEW_W / 2, 220);
  ctx.font = '16px sans-serif';
  ctx.fillText(
    won
      ? `The ship saw your smoke on day ${game.world.day}. You survived ${game.world.day} day${game.world.day > 1 ? 's' : ''} on Shorebound.`
      : `You survived ${game.world.day} day${game.world.day > 1 ? 's' : ''}. Press R to wash ashore again.`,
    VIEW_W / 2,
    270,
  );
  if (!won) {
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffd23c';
    ctx.fillText('Press R to try again', VIEW_W / 2, 320);
  }
  ctx.textAlign = 'left';
}

// The frame: world, then light, then weather, then HUD, then screens.
export function drawFrame(renderer, game, time) {
  const { ctx, camera } = renderer;
  const { world, player, creatures, weather } = game;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Daylight sky tint behind the island.
  const light = daylight(world);
  ctx.fillStyle = light > 0.6 ? '#9ec8e8' : light > 0.3 ? '#7a9cc0' : '#16233f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawTerrain(renderer, world);
  // Draw everything in depth order: nodes, structures, creatures, player.
  const drawables = [];
  for (const node of world.nodes) drawables.push({ y: node.y, draw: () => drawNode(renderer, node, time) });
  drawables.push({ y: world.camp.y, draw: () => drawStructure(renderer, world) });
  for (const c of [...creatures.boars, ...creatures.wolves]) {
    drawables.push({ y: c.y, draw: () => drawCreature(renderer, c, time) });
  }
  drawables.push({ y: player.y, draw: () => drawPlayer(renderer, player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  // A rescue ship sails in once the pyre burns.
  if (world.pyre && world.pyre.lit) {
    const p = Math.min(1, game.shipTimer / 6);
    const sx = VIEW_W - 180 + p * 60;
    const sy = 60 + Math.sin(time * 0.8) * 3;
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(sx - 30, sy, 60, 10);
    ctx.fillStyle = '#f2e8c9';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 34);
    ctx.lineTo(sx + 26, sy);
    ctx.lineTo(sx, sy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('A ship! It sees the smoke!', VIEW_W / 2, 150);
    ctx.textAlign = 'left';
  }
  drawNightOverlay(renderer, world, weather);
  drawRain(renderer, weather);
  if (game.started) drawHud(renderer, game);
  if (!game.started) drawTitleScreen(renderer, game);
  if (player.dead || player.rescued) drawEndScreen(renderer, game);
  // Camera shake after a hit.
  if (renderer.shake > 0) {
    renderer.shake -= 0.016;
    camera.x += (Math.random() - 0.5) * renderer.shake * 8;
    camera.y += (Math.random() - 0.5) * renderer.shake * 8;
  }
}
