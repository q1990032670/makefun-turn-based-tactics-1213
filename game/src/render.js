// Canvas renderer: hand-drawn terrain, unit silhouettes distinct per class,
// movement/attack overlays that never hide the board, particles and floating
// combat numbers. Everything is vector shapes — no image assets.

import { BOARD_W, BOARD_H, CLASSES } from './data.js';
import { tileHash } from './rng.js';

export const TILE = 64;
export const BOARD_PX_W = BOARD_W * TILE;
export const BOARD_PX_H = BOARD_H * TILE;

const px = (t) => t * TILE;
const center = (t) => t * TILE + TILE / 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------------- terrain ---------------- */

function drawPlain(ctx, x, y, dark) {
  ctx.fillStyle = dark ? '#4a6b3a' : '#52753f';
  ctx.fillRect(px(x), py(y), TILE, TILE);
  ctx.strokeStyle = 'rgba(30,48,24,0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const gx = px(x) + 8 + tileHash(x, y, i) * 48;
    const gy = py(y) + 12 + tileHash(y, x, i + 9) * 42;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 2, gy - 6, gx + 5, gy - 8);
    ctx.moveTo(gx + 4, gy);
    ctx.quadraticCurveTo(gx + 5, gy - 5, gx + 9, gy - 6);
    ctx.stroke();
  }
  if (tileHash(x, y, 31) > 0.82) {
    ctx.fillStyle = '#e8d98a';
    const fx = px(x) + 14 + tileHash(x, y, 32) * 36;
    const fy = py(y) + 14 + tileHash(x, y, 33) * 36;
    for (let p = 0; p < 5; p++) {
      ctx.beginPath();
      ctx.arc(fx + Math.cos(p * 1.257) * 3.4, fy + Math.sin(p * 1.257) * 3.4, 2.2, 0, 6.29);
      ctx.fill();
    }
  }
}
const py = (t) => t * TILE;

function drawPine(ctx, cx, cy, s, tone) {
  ctx.fillStyle = '#4a3520';
  ctx.fillRect(cx - 2 * s, cy + 8 * s, 4 * s, 7 * s);
  const greens = ['#274d2c', '#2f5c33', '#3a6e3c'];
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.6) * s;
    const top = cy - (16 - i * 8) * s;
    ctx.fillStyle = greens[(i + tone) % 3];
    ctx.beginPath();
    ctx.moveTo(cx - w, top + 13 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w, top + 13 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16 * s);
  ctx.lineTo(cx + 5 * s, cy - 7 * s);
  ctx.lineTo(cx, cy - 7 * s);
  ctx.closePath();
  ctx.fill();
}

function drawTerrainTile(ctx, state, x, y, time) {
  const ch = state.rows[y][x];
  const dark = (x + y) % 2 === 0;
  const X = px(x);
  const Y = py(y);
  switch (ch) {
    case 'F': {
      ctx.fillStyle = dark ? '#3c5c33' : '#42663a';
      ctx.fillRect(X, Y, TILE, TILE);
      drawPine(ctx, X + 20, Y + 30, 1.05, x % 3);
      drawPine(ctx, X + 44, Y + 24, 0.85, y % 3);
      drawPine(ctx, X + 34, Y + 46, 0.95, (x + y) % 3);
      break;
    }
    case 'H': {
      ctx.fillStyle = dark ? '#6d7a42' : '#76844a';
      ctx.fillRect(X, Y, TILE, TILE);
      ctx.fillStyle = '#8a9455';
      ctx.beginPath();
      ctx.ellipse(X + 32, Y + 42, 27, 17, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#9aa55f';
      ctx.beginPath();
      ctx.ellipse(X + 32, Y + 38, 19, 12, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,80,40,0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(X + 32, Y + 44, 23, 13, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillStyle = '#7c7f72';
      ctx.beginPath();
      ctx.arc(X + 16, Y + 48, 4.5, 0, 6.29);
      ctx.arc(X + 50, Y + 44, 3.4, 0, 6.29);
      ctx.fill();
      break;
    }
    case '~': {
      const grad = ctx.createLinearGradient(X, Y, X, Y + TILE);
      grad.addColorStop(0, '#2b6ea8');
      grad.addColorStop(1, '#1d4f7d');
      ctx.fillStyle = grad;
      ctx.fillRect(X, Y, TILE, TILE);
      ctx.strokeStyle = 'rgba(190,230,255,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = Y + 14 + i * 18 + Math.sin(time / 620 + x + i * 2.1) * 2.4;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const wx = X + 6 + s * 13;
          const yy = wy + Math.sin(time / 480 + s * 1.4 + y) * 2;
          if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
        }
        ctx.stroke();
      }
      break;
    }
    case '=': {
      ctx.fillStyle = '#1d4f7d';
      ctx.fillRect(X, Y, TILE, TILE);
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(X, Y + 12, TILE, 40);
      ctx.fillStyle = '#9c7142';
      for (let i = 0; i < 5; i++) ctx.fillRect(X + 3 + i * 13, Y + 14, 10, 36);
      ctx.fillStyle = '#6e4c28';
      ctx.fillRect(X, Y + 9, TILE, 5);
      ctx.fillRect(X, Y + 50, TILE, 5);
      ctx.fillStyle = '#543a1e';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(X + 8 + i * 13, Y + 11.5, 1.8, 0, 6.29);
        ctx.arc(X + 8 + i * 13, Y + 52.5, 1.8, 0, 6.29);
        ctx.fill();
      }
      break;
    }
    case '#': {
      ctx.fillStyle = dark ? '#5d5a66' : '#65626e';
      ctx.fillRect(X, Y, TILE, TILE);
      ctx.strokeStyle = 'rgba(30,28,38,0.5)';
      ctx.lineWidth = 1.4;
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        ctx.moveTo(X, Y + 16 + r * 16);
        ctx.lineTo(X + TILE, Y + 16 + r * 16);
        ctx.stroke();
        for (let c = 0; c < 3; c++) {
          const bx = X + ((r % 2) * 16) + c * 24 + 8;
          ctx.beginPath();
          ctx.moveTo(bx, Y + r * 16);
          ctx.lineTo(bx, Y + 16 + r * 16);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#4c4956';
      for (let i = 0; i < 4; i++) ctx.fillRect(X + 3 + i * 16, Y + 2, 10, 8);
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(X + 52, Y + 6);
      ctx.lineTo(X + 62, Y + 10);
      ctx.lineTo(X + 52, Y + 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a3644';
      ctx.fillRect(X + 50, Y + 5, 2.4, 20);
      break;
    }
    case 'V': {
      drawPlain(ctx, x, y, dark);
      ctx.fillStyle = '#e6d3ac';
      ctx.fillRect(X + 14, Y + 30, 36, 24);
      ctx.fillStyle = '#a34a32';
      ctx.beginPath();
      ctx.moveTo(X + 9, Y + 32);
      ctx.lineTo(X + 32, Y + 13);
      ctx.lineTo(X + 55, Y + 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6e4c28';
      ctx.fillRect(X + 27, Y + 40, 10, 14);
      ctx.fillStyle = '#ffd76b';
      ctx.fillRect(X + 18, Y + 37, 7, 7);
      ctx.fillRect(X + 40, Y + 37, 7, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      const puff = (time / 900 + tileHash(x, y, 7)) % 1;
      ctx.beginPath();
      ctx.arc(X + 46, Y + 12 - puff * 12, 3 + puff * 4, 0, 6.29);
      ctx.fill();
      break;
    }
    case 'M': {
      ctx.fillStyle = dark ? '#55565e' : '#5d5e66';
      ctx.fillRect(X, Y, TILE, TILE);
      ctx.fillStyle = '#6d6e78';
      ctx.beginPath();
      ctx.moveTo(X + 2, Y + 58);
      ctx.lineTo(X + 24, Y + 14);
      ctx.lineTo(X + 40, Y + 58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7d7e88';
      ctx.beginPath();
      ctx.moveTo(X + 26, Y + 58);
      ctx.lineTo(X + 46, Y + 22);
      ctx.lineTo(X + 62, Y + 58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eef2f5';
      ctx.beginPath();
      ctx.moveTo(X + 24, Y + 14);
      ctx.lineTo(X + 29, Y + 24);
      ctx.lineTo(X + 24, Y + 27);
      ctx.lineTo(X + 19, Y + 23);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(X + 46, Y + 22);
      ctx.lineTo(X + 50, Y + 30);
      ctx.lineTo(X + 46, Y + 32);
      ctx.lineTo(X + 42, Y + 29);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'L': {
      const glow = 0.5 + 0.5 * Math.sin(time / 700 + x * 1.7 + y * 2.3);
      ctx.fillStyle = '#3a1c10';
      ctx.fillRect(X, Y, TILE, TILE);
      ctx.fillStyle = `rgba(230, 90, 25, ${0.75 + glow * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(X + 32, Y + 34, 28, 20, 0.3, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 170, 60, ${0.7 + glow * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(X + 26, Y + 30, 16, 10, -0.4, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,12,6,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(X + 4, Y + 20);
      ctx.lineTo(X + 24, Y + 34);
      ctx.lineTo(X + 44, Y + 26);
      ctx.lineTo(X + 60, Y + 42);
      ctx.stroke();
      break;
    }
    case 'R': {
      drawPlain(ctx, x, y, dark);
      ctx.fillStyle = '#a68a5c';
      ctx.fillRect(X, Y + 20, TILE, 24);
      ctx.fillStyle = 'rgba(120,95,60,0.7)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(X + 8 + tileHash(x, y, i + 40) * 48, Y + 24 + tileHash(y, x, i + 50) * 16, 2.4, 0, 6.29);
        ctx.fill();
      }
      break;
    }
    default:
      drawPlain(ctx, x, y, dark);
  }
  ctx.strokeStyle = 'rgba(16,24,16,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(X + 0.5, Y + 0.5, TILE - 1, TILE - 1);
}

/* ---------------- units ---------------- */

function drawWeapon(ctx, cls, cx, cy, s, facing, color, dark, time) {
  ctx.lineCap = 'round';
  const fx = facing;
  switch (cls) {
    case 'knight': case 'captain': {
      // Shield on the off side, sword raised on the facing side.
      ctx.fillStyle = dark;
      roundRect(ctx, cx - fx * 17 * s - 7 * s, cy - 2 * s, 14 * s, 20 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx - fx * 17 * s, cy + 8 * s, 4 * s, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = '#dfe6ee';
      ctx.lineWidth = 3.4 * s;
      ctx.beginPath();
      ctx.moveTo(cx + fx * 13 * s, cy + 4 * s);
      ctx.lineTo(cx + fx * 24 * s, cy - 16 * s);
      ctx.stroke();
      ctx.strokeStyle = '#8a6420';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(cx + fx * 10 * s, cy + 1 * s);
      ctx.lineTo(cx + fx * 16 * s, cy + 7 * s);
      ctx.stroke();
      break;
    }
    case 'archer': {
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.arc(cx + fx * 15 * s, cy - 4 * s, 17 * s, fx > 0 ? -1.25 : Math.PI - 1.9, fx > 0 ? 1.25 : Math.PI + 1.9, fx < 0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)';
      ctx.lineWidth = 1.2 * s;
      const bowX = cx + fx * 15 * s + fx * Math.cos(1.25) * 17 * s;
      ctx.beginPath();
      ctx.moveTo(bowX, cy - 4 * s - Math.sin(1.25) * 17 * s);
      ctx.lineTo(bowX, cy - 4 * s + Math.sin(1.25) * 17 * s);
      ctx.stroke();
      break;
    }
    case 'mage': case 'hexer': {
      ctx.strokeStyle = '#5d4023';
      ctx.lineWidth = 3.4 * s;
      ctx.beginPath();
      ctx.moveTo(cx + fx * 14 * s, cy + 16 * s);
      ctx.lineTo(cx + fx * 17 * s, cy - 18 * s);
      ctx.stroke();
      const pulse = 0.75 + 0.25 * Math.sin(time / 300 + cx);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12 * pulse;
      ctx.beginPath();
      ctx.arc(cx + fx * 17 * s, cy - 21 * s, 5.4 * s, 0, 6.29);
      ctx.fill();
      ctx.shadowBlur = 0;
      break;
    }
    case 'cleric': case 'acolyte': {
      ctx.strokeStyle = '#8a7a4a';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.moveTo(cx + fx * 14 * s, cy + 16 * s);
      ctx.lineTo(cx + fx * 15 * s, cy - 16 * s);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.6 * s;
      ctx.beginPath();
      ctx.moveTo(cx + fx * 15 * s, cy - 24 * s);
      ctx.lineTo(cx + fx * 15 * s, cy - 12 * s);
      ctx.moveTo(cx + fx * 15 * s - 5 * s, cy - 20 * s);
      ctx.lineTo(cx + fx * 15 * s + 5 * s, cy - 20 * s);
      ctx.stroke();
      break;
    }
    case 'rogue': case 'stalker': {
      ctx.strokeStyle = '#dfe6ee';
      ctx.lineWidth = 2.8 * s;
      for (const sideSign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + sideSign * 13 * s, cy + 5 * s);
        ctx.lineTo(cx + sideSign * 21 * s, cy - 6 * s);
        ctx.stroke();
      }
      break;
    }
    case 'brute': {
      ctx.strokeStyle = '#5d4023';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(cx + fx * 12 * s, cy + 12 * s);
      ctx.lineTo(cx + fx * 22 * s, cy - 14 * s);
      ctx.stroke();
      ctx.fillStyle = '#c7cedb';
      ctx.beginPath();
      ctx.moveTo(cx + fx * 22 * s, cy - 20 * s);
      ctx.quadraticCurveTo(cx + fx * 34 * s, cy - 12 * s, cx + fx * 24 * s, cy - 2 * s);
      ctx.lineTo(cx + fx * 19 * s, cy - 8 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'skirmisher': {
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(cx - fx * 8 * s, cy + 14 * s);
      ctx.lineTo(cx + fx * 24 * s, cy - 20 * s);
      ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath();
      ctx.moveTo(cx + fx * 24 * s, cy - 20 * s);
      ctx.lineTo(cx + fx * 30 * s, cy - 27 * s);
      ctx.lineTo(cx + fx * 20 * s, cy - 16 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default: break;
  }
}

function drawHeadgear(ctx, cls, cx, cy, s, color, dark) {
  switch (cls) {
    case 'knight': case 'brute': {
      ctx.fillStyle = '#aab4c4';
      ctx.beginPath();
      ctx.arc(cx, cy, 10.5 * s, Math.PI, 0);
      ctx.lineTo(cx + 10.5 * s, cy + 4 * s);
      ctx.lineTo(cx - 10.5 * s, cy + 4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 12 * s, 4 * s, 7 * s, 0.5, 0, 6.29);
      ctx.fill();
      if (cls === 'brute') {
        ctx.strokeStyle = '#e8ddc4';
        ctx.lineWidth = 3.4 * s;
        ctx.lineCap = 'round';
        for (const sideSign of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + sideSign * 10 * s, cy - 4 * s);
          ctx.quadraticCurveTo(cx + sideSign * 18 * s, cy - 8 * s, cx + sideSign * 17 * s, cy - 16 * s);
          ctx.stroke();
        }
      }
      break;
    }
    case 'captain': {
      ctx.fillStyle = '#3a2c4a';
      ctx.beginPath();
      ctx.arc(cx, cy, 11 * s, Math.PI, 0);
      ctx.lineTo(cx + 11 * s, cy + 5 * s);
      ctx.lineTo(cx - 11 * s, cy + 5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76b';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 7 * s - 3 * s, cy - 9 * s);
        ctx.lineTo(cx + i * 7 * s, cy - 18 * s);
        ctx.lineTo(cx + i * 7 * s + 3 * s, cy - 9 * s);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'mage': {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(cx - 4 * s, cy - 6 * s);
      ctx.quadraticCurveTo(cx + 2 * s, cy - 30 * s, cx + 13 * s, cy - 33 * s);
      ctx.quadraticCurveTo(cx + 8 * s, cy - 18 * s, cx + 9 * s, cy - 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 5 * s, 14 * s, 4 * s, 0, 0, 6.29);
      ctx.fill();
      break;
    }
    case 'hexer': {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(cx, cy - 1 * s, 12 * s, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(cx + 12 * s, cy + 6 * s);
      ctx.lineTo(cx - 12 * s, cy + 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8ddc4';
      ctx.lineWidth = 3 * s;
      ctx.lineCap = 'round';
      for (const sideSign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + sideSign * 9 * s, cy - 8 * s);
        ctx.quadraticCurveTo(cx + sideSign * 17 * s, cy - 12 * s, cx + sideSign * 16 * s, cy - 20 * s);
        ctx.stroke();
      }
      break;
    }
    case 'rogue': case 'stalker': {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(cx, cy - 1 * s, 11.5 * s, Math.PI, 0);
      ctx.lineTo(cx + 11.5 * s, cy + 3 * s);
      ctx.lineTo(cx - 11.5 * s, cy + 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1c1626';
      ctx.fillRect(cx - 9 * s, cy - 1 * s, 18 * s, 5 * s);
      break;
    }
    default: { // archer, cleric, acolyte, skirmisher: hood or cap in class color
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(cx, cy - 1 * s, 11.5 * s, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(cx + 13 * s, cy + 8 * s, cx + 8 * s, cy + 9 * s);
      ctx.lineTo(cx - 8 * s, cy + 9 * s);
      ctx.quadraticCurveTo(cx - 13 * s, cy + 8 * s, cx - 11.5 * s, cy - 1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 8 * s, 8 * s, 3.4 * s, 0, 0, 6.29);
      ctx.fill();
    }
  }
}

export function drawUnit(ctx, unit, time, opts = {}) {
  const vx = unit.vx ?? unit.x;
  const vy = unit.vy ?? unit.y;
  const cx = center(vx) + (opts.lungeX || 0);
  const bob = opts.still ? 0 : Math.sin(time / 520 + unit.id * 1.7) * 1.4;
  const cy = center(vy) + 6 + bob + (opts.lungeY || 0);
  const cls = CLASSES[unit.cls];
  const big = unit.cls === 'brute' || unit.cls === 'captain';
  const s = big ? 1.14 : 1;
  const facing = unit.facing || 1;
  const done = unit.acted && unit.side === 'player' && !opts.ignoreActed;

  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  if (opts.flash > 0) ctx.globalAlpha = Math.max(0.35, 1 - opts.flash * 0.5);

  // Ground shadow + side ring: teal for heroes, crimson for foes.
  ctx.fillStyle = 'rgba(10,16,10,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22 * s, 19 * s, 6.5 * s, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(63,208,201,0.9)' : 'rgba(255,90,110,0.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22 * s, 19 * s, 6.5 * s, 0, 0, 6.29);
  ctx.stroke();

  // Cape behind captains and knights.
  if (unit.cls === 'captain' || unit.cls === 'knight') {
    ctx.fillStyle = unit.cls === 'captain' ? '#6e1f2a' : '#1f4a5e';
    ctx.beginPath();
    ctx.moveTo(cx - 11 * s, cy - 12 * s);
    ctx.quadraticCurveTo(cx - facing * 24 * s, cy + 8 * s, cx - facing * 15 * s, cy + 24 * s);
    ctx.lineTo(cx + 4 * s, cy + 22 * s);
    ctx.lineTo(cx + 8 * s, cy - 10 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Cloak body in side colors with class-color trim.
  const bodyGrad = ctx.createLinearGradient(cx, cy - 14 * s, cx, cy + 24 * s);
  if (unit.side === 'player') {
    bodyGrad.addColorStop(0, '#2e7f96');
    bodyGrad.addColorStop(1, '#17475c');
  } else {
    bodyGrad.addColorStop(0, '#a83a44');
    bodyGrad.addColorStop(1, '#5e1d28');
  }
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 10 * s, cy - 12 * s);
  ctx.quadraticCurveTo(cx - 16 * s, cy + 10 * s, cx - 13 * s, cy + 23 * s);
  ctx.lineTo(cx + 13 * s, cy + 23 * s);
  ctx.quadraticCurveTo(cx + 16 * s, cy + 10 * s, cx + 10 * s, cy - 12 * s);
  ctx.quadraticCurveTo(cx, cy - 17 * s, cx - 10 * s, cy - 12 * s);
  ctx.fill();
  ctx.strokeStyle = cls.color;
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.moveTo(cx - 12 * s, cy + 20 * s);
  ctx.lineTo(cx + 12 * s, cy + 20 * s);
  ctx.stroke();
  // Belt + chest emblem.
  ctx.fillStyle = 'rgba(20,14,8,0.55)';
  ctx.fillRect(cx - 11 * s, cy + 8 * s, 22 * s, 4 * s);
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  ctx.arc(cx, cy - 2 * s, 4.4 * s, 0, 6.29);
  ctx.fill();

  drawWeapon(ctx, unit.cls, cx, cy, s, facing, cls.color, cls.dark, time);

  // Head.
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(cx, cy - 16 * s, 9.6 * s, 0, 6.29);
  ctx.fill();
  drawHeadgear(ctx, unit.cls, cx, cy - 17 * s, s, cls.color, cls.dark);
  // Eyes.
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(cx + facing * 3.4 * s - 3 * s, cy - 15 * s, 1.5 * s, 0, 6.29);
  ctx.arc(cx + facing * 3.4 * s + 3 * s, cy - 15 * s, 1.5 * s, 0, 6.29);
  ctx.fill();

  ctx.restore();

  // HP bar with shield segment, name plate for heroes and the boss.
  const barW = 46;
  const barX = cx - barW / 2;
  const barY = cy - 44 * s;
  ctx.fillStyle = 'rgba(12,10,18,0.78)';
  roundRect(ctx, barX - 1.5, barY - 1.5, barW + 3, 9, 4);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.45 ? '#7ee08a' : frac > 0.22 ? '#ffc46b' : '#ff5a6e';
  if (frac > 0) {
    roundRect(ctx, barX, barY, barW * frac, 6, 3);
    ctx.fill();
  }
  if (unit.shield > 0) {
    ctx.fillStyle = '#bfe3ff';
    const shieldW = Math.min(barW, (unit.shield / unit.maxHp) * barW);
    roundRect(ctx, barX + barW * frac, barY, Math.min(shieldW, barW * (1 - frac) + 6), 6, 3);
    ctx.fill();
  }
  ctx.fillStyle = '#fff7e8';
  ctx.font = '700 9.5px "Avenir Next", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(unit.hp), cx, barY + 5.6);

  if (unit.side === 'player' || unit.cls === 'captain') {
    ctx.font = '800 11px "Avenir Next", "Segoe UI", sans-serif';
    const label = unit.cls === 'captain' ? '★ VEX' : unit.name;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = unit.cls === 'captain' ? 'rgba(90,50,8,0.88)' : 'rgba(14,26,34,0.82)';
    roundRect(ctx, cx - w / 2, barY - 17, w, 14, 7);
    ctx.fill();
    ctx.fillStyle = unit.cls === 'captain' ? '#ffd76b' : '#c9f5f1';
    ctx.fillText(label, cx, barY - 6.4);
  }

  // Status pips: poison drop, shield, acted check.
  let pipX = cx + 18;
  const pipY = cy - 30 * s;
  if (unit.poison > 0) {
    ctx.fillStyle = '#96dc5a';
    ctx.beginPath();
    ctx.moveTo(pipX, pipY - 6);
    ctx.quadraticCurveTo(pipX + 5, pipY + 2, pipX, pipY + 5);
    ctx.quadraticCurveTo(pipX - 5, pipY + 2, pipX, pipY - 6);
    ctx.fill();
    pipX += 13;
  }
  if (unit.shield > 0) {
    ctx.fillStyle = '#bfe3ff';
    ctx.beginPath();
    ctx.moveTo(pipX, pipY - 6);
    ctx.lineTo(pipX + 5, pipY - 3);
    ctx.lineTo(pipX + 5, pipY + 2);
    ctx.quadraticCurveTo(pipX, pipY + 7, pipX - 5, pipY + 2);
    ctx.lineTo(pipX - 5, pipY - 3);
    ctx.closePath();
    ctx.fill();
    pipX += 13;
  }
  if (done) {
    ctx.strokeStyle = '#7ee08a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 22, pipY);
    ctx.lineTo(cx - 18, pipY + 5);
    ctx.lineTo(cx - 11, pipY - 6);
    ctx.stroke();
  }
}

/* ---------------- overlays & scene ---------------- */

function drawTileOverlay(ctx, x, y, fill, stroke) {
  ctx.fillStyle = fill;
  roundRect(ctx, px(x) + 3, py(y) + 3, TILE - 6, TILE - 6, 9);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    roundRect(ctx, px(x) + 3, py(y) + 3, TILE - 6, TILE - 6, 9);
    ctx.stroke();
  }
}

// view: {state, time, selected, cursor, moveTiles, targetIds, path, threat,
//        aoe, hoverTile, floaters, particles, shake, still}
export function drawScene(ctx, view) {
  const { state, time } = view;
  ctx.save();
  if (view.shake > 0) {
    const m = view.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }

  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) drawTerrainTile(ctx, state, x, y, time);
  }

  // Danger zone when inspecting an enemy.
  if (view.threat) {
    for (const k of view.threat) {
      const [x, y] = k.split(',').map(Number);
      drawTileOverlay(ctx, x, y, 'rgba(255,70,90,0.16)', null);
    }
  }
  // Movement range.
  if (view.moveTiles) {
    for (const node of view.moveTiles.values()) {
      if (view.selected && node.x === view.selected.x && node.y === view.selected.y) continue;
      drawTileOverlay(ctx, node.x, node.y, 'rgba(80,170,255,0.30)', 'rgba(160,215,255,0.55)');
    }
  }
  // Area-of-effect preview (Ember Nova).
  if (view.aoe) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 1) continue;
        const x = view.aoe.x + dx;
        const y = view.aoe.y + dy;
        if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) continue;
        drawTileOverlay(ctx, x, y, 'rgba(255,140,40,0.42)', 'rgba(255,196,107,0.9)');
      }
    }
  }
  // Planned path dots.
  if (view.path && view.path.length > 1) {
    ctx.fillStyle = 'rgba(255,247,232,0.95)';
    for (const step of view.path.slice(1)) {
      ctx.beginPath();
      ctx.arc(center(step.x), center(step.y), 5, 0, 6.29);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,60,90,0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // Units sorted by row so lower ones overlap naturally.
  const units = state.units.filter((u) => u.alive)
    .sort((a, b) => (a.vy ?? a.y) - (b.vy ?? b.y));
  for (const unit of units) {
    const fx = view.unitFx?.get(unit.id) || {};
    drawUnit(ctx, unit, time, { ...fx, still: view.still });
  }

  // Target reticles over attackable / healable units.
  if (view.targetIds) {
    for (const id of view.targetIds) {
      const unit = state.units.find((u) => u.id === id);
      if (!unit || !unit.alive) continue;
      const cx = center(unit.vx ?? unit.x);
      const cy = center(unit.vy ?? unit.y) + 4;
      const r = 27 + Math.sin(time / 220) * 2.4;
      ctx.strokeStyle = view.targetColor || '#ff5a6e';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a0 = (Math.PI / 2) * i + 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0, a0 + 0.62);
        ctx.stroke();
      }
    }
  }

  // Selection ring.
  if (view.selected && view.selected.alive) {
    const cx = center(view.selected.vx ?? view.selected.x);
    const cy = center(view.selected.vy ?? view.selected.y) + 26;
    ctx.strokeStyle = '#ffd76b';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 26 + Math.sin(time / 260) * 2, 9, 0, 0, 6.29);
    ctx.stroke();
  }

  // Keyboard / hover cursor brackets.
  const cursor = view.cursor;
  if (cursor) {
    const X = px(cursor.x);
    const Y = py(cursor.y);
    ctx.strokeStyle = 'rgba(255,247,232,0.95)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const L = 14;
    const corners = [[X + 3, Y + 3, 1, 1], [X + TILE - 3, Y + 3, -1, 1], [X + 3, Y + TILE - 3, 1, -1], [X + TILE - 3, Y + TILE - 3, -1, -1]];
    for (const [cx0, cy0, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx0 + sx * L, cy0);
      ctx.lineTo(cx0, cy0);
      ctx.lineTo(cx0, cy0 + sy * L);
      ctx.stroke();
    }
  }

  // Particles.
  if (view.particles) {
    for (const p of view.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Floating combat numbers.
  if (view.floaters) {
    ctx.textAlign = 'center';
    for (const f of view.floaters) {
      const age = (time - f.born) / 1150;
      if (age < 0 || age > 1) continue;
      ctx.globalAlpha = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3;
      ctx.font = `900 ${f.big ? 30 : 21}px "Avenir Next", "Segoe UI", sans-serif`;
      const fx = center(f.x);
      const fy = center(f.y) - 34 - age * 42;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(16,10,20,0.85)';
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  // Soft vignette so the board sits in the page.
  const grad = ctx.createRadialGradient(
    BOARD_PX_W / 2, BOARD_PX_H / 2, BOARD_PX_H * 0.52,
    BOARD_PX_W / 2, BOARD_PX_H / 2, BOARD_PX_W * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(8,6,16,0.30)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOARD_PX_W, BOARD_PX_H);
}
