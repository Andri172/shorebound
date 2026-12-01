// render.js — everything Shorebound draws, and nothing it decides. Terrain,
// harvest nodes, built structures, creatures and the castaway are painted to
// the world layer; then a lighting pass lays the night (and the firelight
// that pushes it back) over the top; then the HUD: meter bars, the day badge,
// the weather, the inventory strip, prompts and toasts. Screens (title,
// pause, build menu, game over, rescue) are drawn by the same hand so the
// screenshots and the live game can never drift apart.

import { VIEW_W, VIEW_H, FIRE_RADIUS, RECIPES } from './config.js';
import { TILE, T_WATER, T_SAND, T_GRASS, T_FOREST, T_POND } from './world.js';
import { ITEM_ORDER, ITEM_NAMES } from './player.js';
import { clamp, lerp } from './random.js';

const INK = '#1d150c';
const PARCH = 'rgba(24,18,10,0.82)';
const PARCH_EDGE = '#c9a86a';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.light = document.createElement('canvas');
    this.light.width = VIEW_W; this.light.height = VIEW_H;
    this.lctx = this.light.getContext('2d');
    this.t = 0;
  }

  cameraFor(p) {
    return {
      x: clamp(p.x - VIEW_W / 2, 0, Math.max(0, 2560 - VIEW_W)),
      y: clamp(p.y - VIEW_H / 2, 0, Math.max(0, 1920 - VIEW_H)),
    };
  }

  draw(game) {
    const { ctx } = this;
    const p = game.player;
    const cam = this.cameraFor(p);
    this.t = game.time;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    this.drawTerrain(ctx, game, cam);
    this.drawNodes(ctx, game);
    this.drawStructures(ctx, game);
    if (game.pyreLit) this.drawRescueShip(ctx, game);
    this.drawCreatures(ctx, game);
    if (!p.dead) this.drawPlayer(ctx, game);
    this.drawFloaters(ctx, game);
    ctx.restore();
    this.drawLighting(ctx, game, cam);
    this.drawRain(ctx, game);
    this.drawHud(ctx, game);
    if (game.state === 'title') this.drawTitle(ctx, game);
    if (game.state === 'paused') this.drawPause(ctx, game);
    if (game.state === 'build') this.drawBuildMenu(ctx, game);
    if (game.state === 'over') this.drawGameOver(ctx, game);
    if (game.state === 'won') this.drawVictory(ctx, game);
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(190,30,20,${p.hurtFlash * 0.22})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  // ---------- world ----------

  drawTerrain(ctx, game, cam) {
    const w = game.world;
    const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(w.cols - 1, Math.ceil((cam.x + VIEW_W) / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(w.rows - 1, Math.ceil((cam.y + VIEW_H) / TILE));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = w.tileAt(tx, ty);
        const x = tx * TILE, y = ty * TILE;
        ctx.fillStyle = [ '#2e6b8a', '#e6cf92', '#69a24b', '#49793a', '#3f8ea6' ][t];
        ctx.fillRect(x, y, TILE + 1, TILE + 1);
        if (t === T_GRASS || t === T_FOREST) {
          ctx.fillStyle = t === T_FOREST ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.05)';
          if ((tx * 7 + ty * 13) % 3 === 0) ctx.fillRect(x + 8, y + 10, 20, 5);
          if ((tx * 5 + ty * 11) % 4 === 0) ctx.fillRect(x + 34, y + 40, 16, 4);
        }
        if (t === T_SAND) {
          ctx.fillStyle = 'rgba(160,120,60,0.18)';
          if ((tx * 3 + ty * 7) % 4 === 0) ctx.fillRect(x + 12, y + 30, 14, 4);
        }
        if (t === T_WATER) {
          const ph = Math.sin(this.t * 1.3 + (tx + ty) * 0.9) * 0.5 + 0.5;
          ctx.fillStyle = `rgba(255,255,255,${0.05 + ph * 0.07})`;
          ctx.fillRect(x + 6, y + 18 + ph * 8, 26, 3);
          ctx.fillRect(x + 30, y + 44 - ph * 6, 20, 3);
        }
        if (t === T_POND) {
          ctx.fillStyle = 'rgba(255,255,255,0.13)';
          ctx.fillRect(x + 10, y + 22, 30, 3);
        }
      }
    }
    // Pond rim.
    ctx.strokeStyle = 'rgba(230,207,146,0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w.pond.x, w.pond.y, w.pond.r + 4, 0, Math.PI * 2);
    ctx.stroke();
    // Set dressing.
    for (const d of w.decor) {
      if (d.x < cam.x - 40 || d.x > cam.x + VIEW_W + 40 || d.y < cam.y - 40 || d.y > cam.y + VIEW_H + 40) continue;
      if (d.kind === 'pebble') { ctx.fillStyle = '#9a958c'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill(); }
      else if (d.kind === 'shell') { ctx.fillStyle = '#f3e3d3'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill(); }
      else if (d.kind === 'flower') { ctx.fillStyle = '#e86a92'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd94d'; ctx.fillRect(d.x - 1, d.y - 1, 2, 2); }
      else { ctx.strokeStyle = 'rgba(40,80,30,0.5)'; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3, d.y - 7); ctx.moveTo(d.x + 4, d.y); ctx.lineTo(d.x + 7, d.y - 6); ctx.stroke(); }
    }
  }

  drawNodes(ctx, game) {
    for (const n of game.world.nodes) {
      const sway = Math.sin(this.t * 1.4 + n.sway) * 2;
      if (n.kind === 'pine') {
        if (n.charges <= 0) { this.stump(ctx, n.x, n.y); continue; }
        ctx.fillStyle = '#6b4a2b'; ctx.fillRect(n.x - 4, n.y - 6, 8, 16);
        ctx.fillStyle = '#2c5d33';
        for (let i = 0; i < 3; i++) {
          const wdt = 34 - i * 8, yy = n.y - 12 - i * 15;
          ctx.beginPath(); ctx.moveTo(n.x - wdt / 2 + sway * (i + 1) * 0.4, yy + 12); ctx.lineTo(n.x + sway * (i + 1) * 0.4, yy - 10); ctx.lineTo(n.x + wdt / 2 + sway * (i + 1) * 0.4, yy + 12); ctx.closePath(); ctx.fill();
        }
        if (n.hits > 0) this.hitMarks(ctx, n.x, n.y - 4, n.hits);
      } else if (n.kind === 'palm') {
        if (n.charges <= 0) { this.stump(ctx, n.x, n.y); continue; }
        ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(n.x, n.y + 8); ctx.quadraticCurveTo(n.x + 8, n.y - 18, n.x + 16 + sway, n.y - 34); ctx.stroke();
        ctx.strokeStyle = '#3f7d3a'; ctx.lineWidth = 4;
        for (let i = 0; i < 5; i++) {
          const a = -0.4 - i * 0.5;
          ctx.beginPath(); ctx.moveTo(n.x + 16 + sway, n.y - 34);
          ctx.quadraticCurveTo(n.x + 16 + Math.cos(a) * 20, n.y - 34 + Math.sin(a) * 14 - 6, n.x + 16 + Math.cos(a) * 30, n.y - 34 + Math.sin(a) * 20 + 8);
          ctx.stroke();
        }
        ctx.fillStyle = '#7a5b26';
        ctx.beginPath(); ctx.arc(n.x + 13 + sway, n.y - 30, 4, 0, 7); ctx.arc(n.x + 20 + sway, n.y - 29, 4, 0, 7); ctx.fill();
      } else if (n.kind === 'bush') {
        ctx.fillStyle = '#3c6e35';
        ctx.beginPath(); ctx.arc(n.x, n.y, 17, 0, 7); ctx.arc(n.x - 12, n.y + 4, 12, 0, 7); ctx.arc(n.x + 12, n.y + 4, 12, 0, 7); ctx.fill();
        if (n.charges > 0) {
          ctx.fillStyle = '#d23c4e';
          const spots = [[-8, -6], [6, -10], [0, 4], [11, 2], [-13, 3]];
          for (let i = 0; i < n.charges + 2; i++) { const [sx, sy] = spots[i % spots.length]; ctx.beginPath(); ctx.arc(n.x + sx, n.y + sy, 3.4, 0, 7); ctx.fill(); }
        }
      } else if (n.kind === 'grass') {
        if (n.charges <= 0) continue;
        ctx.strokeStyle = '#c9b458'; ctx.lineWidth = 3;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(n.x + i * 5, n.y + 6);
          ctx.quadraticCurveTo(n.x + i * 5 + sway, n.y - 8, n.x + i * 6 + sway * 1.6, n.y - 16 - Math.abs(i)); ctx.stroke();
        }
      } else if (n.kind === 'rock') {
        if (n.charges <= 0) continue;
        ctx.fillStyle = '#8d8d94';
        ctx.beginPath(); ctx.moveTo(n.x - 16, n.y + 8); ctx.lineTo(n.x - 8, n.y - 10); ctx.lineTo(n.x + 6, n.y - 14); ctx.lineTo(n.x + 16, n.y + 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(n.x - 6, n.y - 9, 8, 4);
      } else if (n.kind === 'driftwood') {
        if (n.charges <= 0) continue;
        ctx.strokeStyle = '#a08454'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(n.x - 16, n.y + 4); ctx.quadraticCurveTo(n.x, n.y - 6, n.x + 17, n.y + 2); ctx.stroke();
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(n.x + 4, n.y - 2); ctx.lineTo(n.x + 14, n.y - 12); ctx.stroke();
      }
    }
  }

  stump(ctx, x, y) {
    ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - 7, y - 2, 14, 9);
    ctx.fillStyle = '#c9a86a'; ctx.fillRect(x - 7, y - 4, 14, 4);
  }

  hitMarks(ctx, x, y, hits) {
    ctx.fillStyle = 'rgba(30,20,10,0.75)';
    for (let i = 0; i < hits; i++) ctx.fillRect(x - 5 + i * 5, y - 3, 3, 7);
  }

  drawStructures(ctx, game) {
    for (const s of game.structures) {
      if (s.kind === 'campfire') {
        ctx.fillStyle = '#5d5d63';
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 15, s.y + Math.sin(a) * 11, 4.5, 0, 7); ctx.fill(); }
        ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(s.x - 11, s.y + 6); ctx.lineTo(s.x + 11, s.y - 4); ctx.moveTo(s.x - 10, s.y - 5); ctx.lineTo(s.x + 10, s.y + 7); ctx.stroke();
        const fl = 1 + Math.sin(this.t * 11 + s.x) * 0.16 + Math.sin(this.t * 23) * 0.07;
        ctx.fillStyle = '#ff9a2e';
        ctx.beginPath(); ctx.moveTo(s.x - 9, s.y + 5); ctx.quadraticCurveTo(s.x, s.y - 28 * fl, s.x + 9, s.y + 5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.moveTo(s.x - 4.5, s.y + 5); ctx.quadraticCurveTo(s.x, s.y - 15 * fl, s.x + 4.5, s.y + 5); ctx.closePath(); ctx.fill();
      } else if (s.kind === 'leanTo') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath(); ctx.ellipse(s.x + 4, s.y + 14, 40, 10, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(s.x - 30, s.y + 14); ctx.lineTo(s.x, s.y - 22); ctx.lineTo(s.x + 30, s.y + 14); ctx.stroke();
        ctx.strokeStyle = '#3f7d3a'; ctx.lineWidth = 6;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(s.x - 30 + (i + 2) * 4, s.y + 13 - Math.abs(i) * 1.5);
          ctx.lineTo(s.x + i * 7, s.y - 20 - Math.abs(i) * -1);
          ctx.lineTo(s.x + 30 - (2 - i) * 4, s.y + 13 - Math.abs(i) * 1.5); ctx.stroke();
        }
        ctx.fillStyle = '#8a6a3c'; ctx.fillRect(s.x - 20, s.y + 10, 40, 6);
      } else if (s.kind === 'pyre') {
        // A stacked tower of logs on the sand, waiting for a spark — or smoking.
        ctx.fillStyle = '#6b4a2b';
        for (let row = 0; row < 4; row++) {
          const wdt = 46 - row * 8, yy = s.y + 12 - row * 9;
          ctx.fillRect(s.x - wdt / 2, yy, wdt, 7);
          ctx.fillStyle = row % 2 ? '#7a5a34' : '#5d4126';
        }
        ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(s.x, s.y - 26); ctx.lineTo(s.x, s.y - 44); ctx.stroke();
        ctx.fillStyle = '#d8cfc0'; ctx.fillRect(s.x, s.y - 44, 16, 10);
        if (game.pyreLit) {
          const fl = 1 + Math.sin(this.t * 9) * 0.2;
          ctx.fillStyle = '#ff9a2e';
          ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 8); ctx.quadraticCurveTo(s.x, s.y - 40 * fl, s.x + 14, s.y + 8); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(230,230,230,0.5)';
          for (let i = 0; i < 4; i++) {
            const yy = s.y - 30 - ((this.t * 26 + i * 34) % 130);
            const xx = s.x + Math.sin(this.t * 2 + i * 2.4) * (6 + (s.y - yy) * 0.08);
            ctx.beginPath(); ctx.arc(xx, yy, 7 + (s.y - yy) * 0.06, 0, 7); ctx.fill();
          }
        }
      }
    }
  }

  /** Once the pyre is lit, a ship under sail crosses the southern water. */
  drawRescueShip(ctx, game) {
    const x = game.world.spawn.x + 330 + Math.sin(this.t * 0.3) * 6;
    const y = 1852 + Math.sin(this.t * 1.1) * 3;
    ctx.fillStyle = 'rgba(20,16,12,0.85)';
    ctx.beginPath();
    ctx.moveTo(x - 46, y); ctx.lineTo(x + 46, y); ctx.lineTo(x + 30, y + 13); ctx.lineTo(x - 30, y + 13); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 2, y - 44, 4, 44);
    ctx.fillStyle = 'rgba(243,227,194,0.92)';
    ctx.beginPath(); ctx.moveTo(x + 4, y - 42); ctx.lineTo(x + 4, y - 6); ctx.lineTo(x + 30, y - 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 4, y - 36); ctx.lineTo(x - 4, y - 8); ctx.lineTo(x - 24, y - 8); ctx.closePath(); ctx.fill();
  }

  drawCreatures(ctx, game) {
    for (const c of game.creatures.list) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(0, c.r * 0.8, c.r * 1.05, c.r * 0.36, 0, 0, 7); ctx.fill();
      const bob = Math.sin(c.walkCycle) * 1.6;
      ctx.translate(0, bob * 0.4);
      if (c.kind === 'boar') {
        ctx.fillStyle = c.flash > 0 ? '#c96a5a' : '#6e5646';
        ctx.beginPath(); ctx.ellipse(0, 0, 19, 13, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(Math.cos(c.face) * 13, Math.sin(c.face) * 9, 9, 0, 7); ctx.fill();
        ctx.fillStyle = '#f3ead8';
        const a = c.face;
        ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.5) * 18, Math.sin(a - 0.5) * 13); ctx.lineTo(Math.cos(a - 0.2) * 23, Math.sin(a - 0.2) * 16); ctx.lineTo(Math.cos(a - 0.65) * 15, Math.sin(a - 0.65) * 10); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#57453a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 16, -Math.sin(a) * 11); ctx.quadraticCurveTo(-Math.cos(a) * 24, -Math.sin(a) * 16 + 4, -Math.cos(a) * 22, -Math.sin(a) * 8); ctx.stroke();
        ctx.fillStyle = '#241a12';
        ctx.beginPath(); ctx.arc(Math.cos(a) * 19, Math.sin(a) * 12, 2.6, 0, 7); ctx.fill();
        if (c.dead) { ctx.rotate(Math.PI / 2); }
      } else {
        // Wolf: lean grey body, pricked ears, and eyes that catch the light.
        ctx.fillStyle = c.flash > 0 ? '#c96a5a' : '#7d828c';
        ctx.beginPath(); ctx.ellipse(0, 0, 18, 10, 0, 0, 7); ctx.fill();
        const a = c.face;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 14, Math.sin(a) * 8, 8, 0, 7); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - 0.6) * 16, Math.sin(a - 0.6) * 10);
        ctx.lineTo(Math.cos(a - 0.35) * 24, Math.sin(a - 0.35) * 14);
        ctx.lineTo(Math.cos(a - 0.8) * 12, Math.sin(a - 0.8) * 7);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#5d6169'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 15, -Math.sin(a) * 8); ctx.lineTo(-Math.cos(a) * 26, -Math.sin(a) * 12 - 3); ctx.stroke();
        const night = game.sky.isNight;
        ctx.fillStyle = night ? '#ffb02e' : '#241a12';
        ctx.beginPath(); ctx.arc(Math.cos(a) * 17, Math.sin(a) * 10 - 2, night ? 2.4 : 2, 0, 7); ctx.fill();
        if (c.dead) { ctx.rotate(Math.PI / 2); }
      }
      ctx.restore();
      if (c.dead) {
        ctx.fillStyle = 'rgba(120,30,20,0.5)';
        ctx.beginPath(); ctx.ellipse(c.x, c.y + 8, 16, 5, 0, 0, 7); ctx.fill();
      }
      if (!c.dead && c.hp < c.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(c.x - 15, c.y - c.r - 13, 30, 5);
        ctx.fillStyle = '#d84a3a'; ctx.fillRect(c.x - 15, c.y - c.r - 13, 30 * (c.hp / c.maxHp), 5);
      }
    }
  }

  drawPlayer(ctx, game) {
    const p = game.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 13, 14, 5, 0, 0, 7); ctx.fill();
    const bob = p.moving ? Math.abs(Math.sin(p.walkCycle)) * 2.4 : 0;
    ctx.translate(0, -bob);
    // Legs.
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 5;
    const stride = p.moving ? Math.sin(p.walkCycle) * 6 : 0;
    ctx.beginPath();
    ctx.moveTo(0, 4); ctx.lineTo(Math.cos(p.face + 1.9) * 8 + stride * 0.4, 13);
    ctx.moveTo(0, 4); ctx.lineTo(Math.cos(p.face - 1.9) * 8 - stride * 0.4, 13);
    ctx.stroke();
    // Body: a salt-faded red shirt.
    ctx.fillStyle = '#b6493a';
    ctx.beginPath(); ctx.ellipse(0, 0, 10.5, 12, 0, 0, 7); ctx.fill();
    // Head with a straw hat.
    ctx.fillStyle = '#d9a066';
    ctx.beginPath(); ctx.arc(0, -13, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#d8b25c';
    ctx.beginPath(); ctx.ellipse(0, -16, 11, 3.6, 0, 0, 7); ctx.fill();
    ctx.fillRect(-5, -21, 10, 5);
    // The tool arm: fists, or the stone axe once crafted.
    const armA = p.face + 0.7 + (p.swingAnim > 0 ? -Math.sin(p.swingAnim * Math.PI) * 1.5 : 0);
    const hx = Math.cos(armA) * 13, hy = Math.sin(armA) * 11;
    ctx.strokeStyle = '#d9a066'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(hx, hy); ctx.stroke();
    if (p.hasAxe) {
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(armA) * 11, hy + Math.sin(armA) * 11); ctx.stroke();
      ctx.fillStyle = '#9a9aa2';
      ctx.beginPath(); ctx.arc(hx + Math.cos(armA) * 12, hy + Math.sin(armA) * 12, 4.6, 0, 7); ctx.fill();
    }
    if (p.hasWaterskin) {
      ctx.fillStyle = '#8a6a3c';
      ctx.beginPath(); ctx.ellipse(-9, 5, 4.5, 6, 0.4, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  drawFloaters(ctx, game) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px Georgia, serif';
    for (const f of game.floaters) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(f.text, f.x + 1, f.y - f.t * 34 + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.t * 34);
    }
  }

  // ---------- light & weather ----------

  drawLighting(ctx, game, cam) {
    const dark = game.sky.darkness();
    const rainDim = game.sky.weather === 'Rain' ? 0.10 : 0;
    const alpha = clamp(dark * 0.88 + rainDim, 0, 0.93);
    const l = this.lctx;
    l.clearRect(0, 0, VIEW_W, VIEW_H);
    l.fillStyle = `rgba(10,14,38,${alpha})`;
    l.fillRect(0, 0, VIEW_W, VIEW_H);
    if (alpha > 0.03) {
      l.globalCompositeOperation = 'destination-out';
      const cut = (x, y, r, strength) => {
        const g = l.createRadialGradient(x, y, r * 0.15, x, y, r);
        g.addColorStop(0, `rgba(0,0,0,${strength})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        l.fillStyle = g;
        l.beginPath(); l.arc(x, y, r, 0, 7); l.fill();
      };
      const p = game.player;
      cut(p.x - cam.x, p.y - cam.y, 120, alpha * 0.85);
      for (const s of game.structures) {
        if (s.kind === 'campfire') cut(s.x - cam.x, s.y - cam.y, FIRE_RADIUS * (game.sky.weather === 'Rain' ? 1.5 : 1.9), alpha);
        if (s.kind === 'pyre' && game.pyreLit) cut(s.x - cam.x, s.y - cam.y, 300, alpha);
      }
      l.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(this.light, 0, 0);
    // Warm tint pooled around the fires.
    if (dark > 0.25) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of game.structures) {
        if (s.kind !== 'campfire' && !(s.kind === 'pyre' && game.pyreLit)) continue;
        const r = s.kind === 'pyre' ? 240 : 130;
        const g = ctx.createRadialGradient(s.x - cam.x, s.y - cam.y, 6, s.x - cam.x, s.y - cam.y, r);
        g.addColorStop(0, 'rgba(255,150,50,0.20)');
        g.addColorStop(1, 'rgba(255,150,50,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(s.x - cam.x, s.y - cam.y, r, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
    // A low sun washes dawn and dusk amber.
    const c = game.sky.cycle;
    if ((c > 0.45 && c < 0.66) || c < 0.10) {
      ctx.fillStyle = 'rgba(255,140,50,0.07)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  drawRain(ctx, game) {
    if (game.sky.weather !== 'Rain') return;
    ctx.strokeStyle = 'rgba(190,215,240,0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const x = ((i * 173.3 + this.t * 620) % (VIEW_W + 60)) - 30;
      const y = ((i * 311.7 + this.t * 880) % (VIEW_H + 40)) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15);
    }
    ctx.stroke();
  }

  // ---------- HUD ----------

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PARCH;
    ctx.strokeStyle = PARCH_EDGE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill(); ctx.stroke();
  }

  meter(ctx, x, y, w, label, value, color, icon) {
    ctx.fillStyle = '#f3e3c2';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${icon} ${label}`, x, y + 4);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 86, y - 8, w, 13);
    ctx.fillStyle = color;
    ctx.fillRect(x + 86, y - 8, w * clamp(value, 0, 100) / 100, 13);
    ctx.strokeStyle = 'rgba(243,227,194,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 86, y - 8, w, 13);
    if (value <= 22) {
      ctx.fillStyle = Math.sin(this.t * 7) > 0 ? '#ff6a55' : '#f3e3c2';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.fillText('!', x + 86 + w + 7, y + 4);
    }
  }

  drawHud(ctx, game) {
    if (game.state === 'title') return;
    const p = game.player;
    // Meters, top-left.
    this.panel(ctx, 14, 14, 300, 118);
    this.meter(ctx, 28, 40, 168, 'HEALTH', p.health, '#d84a3a', '♥');
    this.meter(ctx, 28, 66, 168, 'HUNGER', p.hunger, '#e89b3c', '🍖');
    this.meter(ctx, 28, 92, 168, 'THIRST', p.thirst, '#3f9ed8', '💧');
    this.meter(ctx, 28, 118, 168, 'WARMTH', p.warmth, '#e8d23c', '🔥');
    // Day badge, top-centre: sun or moon on a little arc.
    this.panel(ctx, VIEW_W / 2 - 105, 14, 210, 52);
    ctx.fillStyle = '#f3e3c2';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.sky.label(), VIEW_W / 2, 49);
    const cyc = game.sky.cycle;
    const ax = VIEW_W / 2 - 84 + cyc * 168;
    ctx.fillStyle = game.sky.isNight ? '#cfd8ec' : '#ffd94d';
    ctx.beginPath(); ctx.arc(ax, 26 - Math.sin(Math.min(cyc, 0.62) / 0.62 * Math.PI) * 8, 6, 0, 7); ctx.fill();
    // Weather + score, top-right.
    this.panel(ctx, VIEW_W - 224, 14, 210, 52);
    ctx.fillStyle = '#f3e3c2';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(`${game.sky.weather === 'Rain' ? '🌧' : game.sky.weather === 'Breeze' ? '🍃' : '☀'} ${game.sky.weather}`, VIEW_W - 172, 38);
    ctx.font = '14px Georgia, serif';
    ctx.fillText(`Score ${game.score}`, VIEW_W - 172, 58);
    // Inventory strip, bottom-centre.
    const invW = ITEM_ORDER.length * 62 + 16;
    this.panel(ctx, VIEW_W / 2 - invW / 2, VIEW_H - 84, invW, 70);
    ITEM_ORDER.forEach((kind, i) => {
      const x = VIEW_W / 2 - invW / 2 + 12 + i * 62;
      ctx.fillStyle = 'rgba(255,244,214,0.10)';
      ctx.fillRect(x, VIEW_H - 76, 54, 40);
      ctx.strokeStyle = 'rgba(201,168,106,0.6)';
      ctx.strokeRect(x, VIEW_H - 76, 54, 40);
      this.drawItemIcon(ctx, kind, x + 27, VIEW_H - 56);
      ctx.fillStyle = '#f3e3c2';
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(p.inv[kind] ?? 0), x + 44, VIEW_H - 42);
      ctx.font = '10px Georgia, serif';
      ctx.fillStyle = 'rgba(243,227,194,0.75)';
      ctx.fillText(`${i + 1} ${ITEM_NAMES[kind].split(' ')[0]}`, x + 27, VIEW_H - 22);
    });
    // Tool badges beside the strip.
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    const badges = [];
    if (p.hasAxe) badges.push('🪓 Stone Axe');
    if (p.hasWaterskin) badges.push(p.skinFilled ? '🫙 Skin: full (Q)' : '🫙 Skin: empty (Q)');
    badges.forEach((b, i) => ctx.fillText(b, VIEW_W / 2 + invW / 2 + 12, VIEW_H - 52 + i * 18));
    // Context prompt, above the strip.
    if (game.state === 'playing') {
      const ctxAction = p.contextAction(game.world, game);
      ctx.font = 'bold 17px Georgia, serif';
      ctx.textAlign = 'center';
      const prompt = ctxAction ? ctxAction.label : 'B — Build & craft · Space — Swing';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const tw = ctx.measureText(prompt).width + 30;
      ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - tw / 2, VIEW_H - 122, tw, 30, 8); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(prompt, VIEW_W / 2, VIEW_H - 101);
    }
    // Toasts, under the day badge.
    ctx.textAlign = 'center';
    game.toasts.forEach((t, i) => {
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillStyle = `rgba(0,0,0,${0.5 * t.alpha})`;
      ctx.fillText(t.text, VIEW_W / 2 + 1, 96 + i * 24 + 1);
      ctx.fillStyle = `rgba(255,233,168,${t.alpha})`;
      ctx.fillText(t.text, VIEW_W / 2, 96 + i * 24);
    });
    // Objective line, bottom-left: the road home, always in view.
    ctx.textAlign = 'left';
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillStyle = 'rgba(243,227,194,0.85)';
    const pyre = game.structures.some((s) => s.kind === 'pyre');
    const objective = game.won ? '' : pyre ? 'Objective: light the signal pyre on the beach!'
      : 'Objective: survive — build a Signal Pyre on the beach (B) and light it.';
    if (objective) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(12, VIEW_H - 34, ctx.measureText(objective).width + 16, 22);
      ctx.fillStyle = 'rgba(243,227,194,0.9)';
      ctx.fillText(objective, 20, VIEW_H - 19);
    }
  }

  drawItemIcon(ctx, kind, x, y) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'wood') {
      ctx.strokeStyle = '#8a6134'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(9, -5); ctx.stroke();
      ctx.fillStyle = '#c9a86a'; ctx.beginPath(); ctx.arc(9, -5, 3.4, 0, 7); ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#9a9aa2';
      ctx.beginPath(); ctx.moveTo(-9, 6); ctx.lineTo(-4, -6); ctx.lineTo(6, -7); ctx.lineTo(10, 5); ctx.closePath(); ctx.fill();
    } else if (kind === 'fiber') {
      ctx.strokeStyle = '#c9b458'; ctx.lineWidth = 2.6;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, 8); ctx.quadraticCurveTo(i * 6, -2, i * 8, -9); ctx.stroke(); }
    } else if (kind === 'berry') {
      ctx.fillStyle = '#d23c4e';
      ctx.beginPath(); ctx.arc(-4, 2, 5, 0, 7); ctx.arc(5, 3, 5, 0, 7); ctx.arc(0, -4, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f7d3a'; ctx.fillRect(-1, -11, 2.4, 5);
    } else if (kind === 'rawMeat') {
      ctx.fillStyle = '#c25b6e';
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 7, -0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f3e3d3'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(6, 4); ctx.lineTo(11, 9); ctx.stroke();
    } else if (kind === 'cookedMeat') {
      ctx.fillStyle = '#8a4f2a';
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 7, -0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f3e3d3'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(6, 4); ctx.lineTo(11, 9); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- screens ----------

  veil(ctx, a = 0.55) { ctx.fillStyle = `rgba(8,10,16,${a})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }

  bigTitle(ctx, text, y, size = 74) {
    ctx.textAlign = 'center';
    ctx.font = `bold ${size}px Georgia, serif`;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText(text, VIEW_W / 2 + 3, y + 3);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(text, VIEW_W / 2, y);
  }

  drawTitle(ctx, game) {
    this.veil(ctx, 0.35);
    this.bigTitle(ctx, 'S H O R E B O U N D', 300);
    ctx.fillStyle = '#f3e3c2';
    ctx.font = 'italic 21px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Washed ashore alone. Gather, build, keep the fire alive —', VIEW_W / 2, 348);
    ctx.fillText('and light the signal pyre on the beach to call the rescue ship.', VIEW_W / 2, 376);
    ctx.font = '18px Georgia, serif';
    const lines = [
      'WASD / Arrows — move        E — gather, drink, cook, sleep',
      'Space — swing (fight & chop)   1–6 — eat from your pack   Q — drink waterskin',
      'B — build & craft: campfire, lean-to, waterskin, stone axe, signal pyre',
      'By day the island feeds you. By night it hunts you. Fires keep the wolves off.',
    ];
    lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, 448 + i * 30));
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillStyle = Math.sin(this.t * 3) > -0.3 ? '#ffd94d' : '#f3e3c2';
    ctx.fillText('Press ENTER to climb out of the surf', VIEW_W / 2, 640);
  }

  drawPause(ctx, game) {
    this.veil(ctx);
    this.bigTitle(ctx, 'PAUSED', 400, 54);
    ctx.fillStyle = '#f3e3c2';
    ctx.font = '19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('P or Esc — back to the island      M — sound on/off', VIEW_W / 2, 470);
  }

  drawBuildMenu(ctx, game) {
    this.veil(ctx, 0.45);
    const w = 560, h = 396, x = VIEW_W / 2 - w / 2, y = 250;
    this.panel(ctx, x, y, w, h);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD & CRAFT', VIEW_W / 2, y + 44);
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = '#f3e3c2';
    ctx.fillText('Press the number to build it where you stand. B or Esc closes.', VIEW_W / 2, y + 70);
    Object.entries(RECIPES).forEach(([id, r], i) => {
      const yy = y + 108 + i * 52;
      const afford = game.player.canAfford(r.needs);
      const owned = (id === 'waterskin' && game.player.hasWaterskin) || (id === 'stoneAxe' && game.player.hasAxe);
      ctx.textAlign = 'left';
      ctx.font = 'bold 18px Georgia, serif';
      ctx.fillStyle = owned ? '#9db38a' : afford ? '#ffe9a8' : 'rgba(243,227,194,0.45)';
      const cost = Object.entries(r.needs).map(([k, v]) => `${v} ${ITEM_NAMES[k]}`).join(' + ');
      ctx.fillText(`${r.key}  ${r.name}`, x + 28, yy);
      ctx.textAlign = 'right';
      ctx.fillText(owned ? 'crafted ✓' : cost, x + w - 28, yy);
      ctx.textAlign = 'left';
      ctx.font = 'italic 13.5px Georgia, serif';
      ctx.fillStyle = 'rgba(243,227,194,0.8)';
      ctx.fillText(r.blurb, x + 28, yy + 20);
    });
  }

  drawGameOver(ctx, game) {
    this.veil(ctx, 0.62);
    this.bigTitle(ctx, 'THE ISLAND KEEPS YOU', 330, 56);
    ctx.fillStyle = '#f3e3c2';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.player.deathCause, VIEW_W / 2, 386);
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(`You survived ${game.sky.day} ${game.sky.day === 1 ? 'day' : 'days'} · Score ${game.score}`, VIEW_W / 2, 450);
    ctx.font = '19px Georgia, serif';
    ctx.fillText('Press R to wash ashore again', VIEW_W / 2, 520);
  }

  drawVictory(ctx, game) {
    this.veil(ctx, 0.30);
    this.bigTitle(ctx, 'RESCUED!', 320, 64);
    ctx.fillStyle = '#f3e3c2';
    ctx.font = 'italic 21px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('The smoke column rises, a horn answers from the horizon,', VIEW_W / 2, 372);
    ctx.fillText('and a ship\'s boat is rowing for your beach.', VIEW_W / 2, 400);
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText(`Home on day ${game.sky.day} · Score ${game.score}`, VIEW_W / 2, 466);
    ctx.font = '19px Georgia, serif';
    ctx.fillText('Press R to play the island again', VIEW_W / 2, 536);
  }
}
