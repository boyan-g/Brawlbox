// Pixel renderer for the host screen. Draws at the level's size plus the HUD strip
// (480x270 game pixels for the Normal arena, bigger for Large/Huge), scaled up crisp by CSS.
// The canvas itself is twice that size: everything is drawn in game pixels through a 2x transform,
// except the characters, whose sprite pixels are half a game pixel (see chars.js).
// Static layer (background + tiles) is cached and rebuilt when tiles change.

import { T, W as LW, VW, LH, VH, COLORS, PHYS } from './game/const.js';
import { TL, TP } from './game/tiles.js';
import { makeRng } from './game/rng.js';
import { ITEMS } from './game/moves.js';
import { hurtBox } from './game/physics.js';
import { spriteCanvas, drawSprite } from './sprites.js';
import { rigFor, charFrame, mapPose, animPose, silhouette, AX, GY } from './chars.js';

export const THEME_PAL = {
  temple: { sky: ['#1a1330', '#3b2646'], far: '#2b2140', far2: '#33284b', base: '#6c5c86', light: '#9d8cb5', dark: '#3d3152', top: '#6fb35a', top2: '#4b8a44', mortar: '#56496d', plank: '#a87a52', plankDark: '#6b4a32', accent: '#e8c35a', lava: ['#ff5a1f', '#ffb03a', '#ffe58a'] },
  frost:  { sky: ['#0a1a2e', '#22406a'], far: '#17314f', far2: '#1d3a5d', base: '#5a7fa5', light: '#a8cfee', dark: '#34506e', top: '#f1faff', top2: '#c4e2f6', mortar: '#4b6b8e', plank: '#a3cfee', plankDark: '#5d86aa', accent: '#bdf4ff', lava: ['#ff5a1f', '#ffb03a', '#ffe58a'] },
  forge:  { sky: ['#190c09', '#43200f'], far: '#2a1510', far2: '#371b12', base: '#5d5a66', light: '#918e9c', dark: '#37353e', top: '#8a8796', top2: '#6a6775', mortar: '#47454e', plank: '#77737f', plankDark: '#3e3c45', accent: '#ff9a3c', lava: ['#ff4a12', '#ff9a1f', '#ffe066'] },
  sky:    { sky: ['#4fa8e8', '#cdeeff'], far: '#a9daf6', far2: '#8fcbef', base: '#8a5d3b', light: '#b48054', dark: '#5c3b24', top: '#5ccf5c', top2: '#3e9e46', mortar: '#7a4f31', plank: '#c99c64', plankDark: '#8a6238', accent: '#ffe066', lava: ['#ff5a1f', '#ffb03a', '#ffe58a'] },
  lab:    { sky: ['#060a14', '#121c34'], far: '#0e1629', far2: '#16223d', base: '#2d3b58', light: '#4f6a96', dark: '#19223a', top: '#3fd6d0', top2: '#238c88', mortar: '#25314b', plank: '#4a5d82', plankDark: '#273451', accent: '#3fd6d0', lava: ['#6a22e8', '#a85cff', '#ecd2ff'] },
};

const SKIN = '#f2c79b';
const INK = '#14121c';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; };
const DYNAMIC = new Set([TL.LAVA, TL.CONV_L, TL.CONV_R, TL.CRUMBLE, TL.SPRING, TL.FAN]);

function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
function disk(c, cx, cy, r, col) {
  c.fillStyle = col;
  for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.8)); c.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
}
function ring(c, cx, cy, r, col) {
  c.fillStyle = col;
  const n = Math.max(8, Math.floor(r * 6));
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; c.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1); }
}
function pline(c, x0, y0, x1, y1, col, th = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  c.fillStyle = col;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, o = th > 1 ? Math.floor(th / 2) : 0;
  for (let i = 0; i < 64; i++) {
    c.fillRect(x0 - o, y0 - o, th, th);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// A line drawn as horizontal runs `w` pixels wide (a torso that stays the same width when leaning)
function wideLine(c, x0, y0, x1, y1, w, col) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  c.fillStyle = col;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), o = Math.floor(w / 2);
  for (let i = 0; i <= n; i++) {
    const px = Math.round(x0 + (x1 - x0) * i / n), py = Math.round(y0 + (y1 - y0) * i / n);
    c.fillRect(px - o, py, w, 1);
  }
}

// ---------- slash shapes for each kind of melee move
const D2R = Math.PI / 180;
const WEAPON_REACH = { sword: 14, hammer: 13, nunchaku: 11, spear: 24 };
function slashFor(d, weapon) {
  const heavy = d.heavy ? 1 : 0;
  const arc = (cx, cy, r, a0, a1, th, ry = 1) => ({ kind: 'arc', cx, cy, r, a0, a1, th: th + heavy, ry });
  const line = (x0, y0, x1, y1, th, twin) => ({ kind: 'line', x0, y0, x1, y1, th: th + heavy, twin });
  switch (d.pose) {
    case 'punch': case 'punch2': return arc(-1, -1, 9, -0.8, 0.45, 2);
    case 'palm': return arc(-2, -1, 12, -1.0, 0.8, 3);
    case 'grab': return arc(-1, -1, 9, -0.6, 0.4, 1);
    case 'kick': case 'airkick': return arc(-1, 0, 11, 1.1, -0.6, 3);
    case 'uppercut': return arc(0, -2, 10, 0.7, -1.9, 3);
    case 'rising': return arc(0, -4, 12, 0.9, -2.2, 3);
    case 'flipkick': return arc(0, -3, 10, 1.2, -2.4, 3);
    case 'sweep': return arc(0, 3, 12, Math.PI + 0.25, -0.25, 3, 0.35);
    case 'spin': return arc(0, 0, 11, -Math.PI / 2, Math.PI * 1.5 - 0.3, 2, 0.9);
    case 'stomp': return line(-1, 4, -1, 16, 2, [3, -2]);
    case 'plunge': return line(0, 4, 0, 18, 2, [3, -1]);
    case 'thrust': { const r = weapon ? WEAPON_REACH[weapon] || 18 : 14; return line(4, -1, 4 + r, -1, 2, [0, 3]); }
    case 'upthrust': { const r = weapon ? WEAPON_REACH[weapon] || 18 : 14; return line(0, -6, 0, -6 - r, 2, [3, 0]); }
    case 'slash': case 'upslash': case 'lowslash': case 'slam': {
      if (!d.swing) return arc(-1, -1, 10, -0.8, 0.6, 2);
      let a0 = d.swing[0] * D2R, a1 = d.swing[1] * D2R;
      if (Math.abs(a1 - a0) > Math.PI * 2) a1 = a0 + Math.sign(a1 - a0) * Math.PI * 2;
      const r = WEAPON_REACH[weapon] || 12, th = weapon === 'hammer' ? 5 : weapon === 'nunchaku' ? 2 : 3;
      return arc(0, d.pose === 'lowslash' ? 1 : -1.5, r, a0, a1, th);
    }
  }
  return null;
}

// A straight white slash that tapers to points at both ends
function streak(c, x, y, ang, len, th, alpha) {
  const ca = Math.cos(ang), sa = Math.sin(ang), n = Math.max(2, Math.ceil(len));
  c.globalAlpha = Math.min(1, alpha * 1.4);
  c.fillStyle = '#ffffff';
  for (let i = 0; i <= n; i++) {
    const u = i / n, w = Math.max(0.6, th * Math.sin(Math.PI * u));
    const px = x + ca * (u - 0.5) * len, py = y + sa * (u - 0.5) * len;
    for (let o = -w / 2; o <= w / 2; o += 0.8) c.fillRect(Math.round(px - sa * o), Math.round(py + ca * o), 1, 1);
  }
  c.globalAlpha = 1;
}

// ---------- spikes (cached per direction)
const spikeCache = {};
function spikeTile(dir) {
  if (spikeCache[dir]) return spikeCache[dir];
  const grid = [];
  for (let j = 0; j < 10; j++) grid.push(new Array(10).fill(null));
  for (const cx of [1, 4, 7]) {
    for (let j = 1; j <= 7; j++) {
      const wide = j >= 4;
      if (wide) { grid[j][cx] = '#eef0f5'; grid[j][cx + 1] = '#c3c8d3'; grid[j][cx + 2] = '#8b92a3'; }
      else { grid[j][cx + 1] = j === 1 ? '#ffffff' : '#dfe3ea'; }
    }
  }
  for (let i = 0; i < 10; i++) { grid[8][i] = '#5f6676'; grid[9][i] = '#3c4150'; }
  const c = mk(10, 10), x = c.getContext('2d');
  for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) {
    const col = grid[j][i]; if (!col) continue;
    let px = i, py = j;
    if (dir === 'd') py = 9 - j;
    if (dir === 'l') { px = j; py = i; }
    if (dir === 'r') { px = 9 - j; py = i; }
    x.fillStyle = col; x.fillRect(px, py, 1, 1);
  }
  return (spikeCache[dir] = c);
}

// ---------- background
function drawBackground(cv, L, P) {
  const c = cv.getContext('2d');
  const VW = cv.width, LH = cv.height, sx = VW / 480, sy = LH / 250, sa = sx * sy;   // all 1 in the Normal arena
  const rng = makeRng(L.seed + ':bg');
  const g = c.createLinearGradient(0, 0, 0, LH);
  g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, VW, LH);
  switch (L.theme) {
    case 'temple': {
      for (let y = 0; y < LH; y += 12) for (let x = (y / 12 % 2) * 12; x < VW; x += 24) rect(c, x, y, 23, 11, P.far2);
      for (let i = 0; i < Math.ceil(9 * sx); i++) {
        const x = i * 58 + rng.int(-6, 6), w = 14;
        rect(c, x, 20, w, LH, P.far); rect(c, x - 3, 16, w + 6, 5, P.far); rect(c, x + 2, 24, 2, LH, P.far2);
        for (let a = 0; a < 22; a++) { const ang = Math.PI + a / 21 * Math.PI; rect(c, Math.round(x + w + 22 + Math.cos(ang) * 22), Math.round(40 + Math.sin(ang) * 18), 3, 3, P.far); }
      }
      for (let i = 0; i < Math.round(18 * sx); i++) { const x = rng.int(0, VW), len = rng.int(6, 30); for (let k = 0; k < len; k++) rect(c, x + Math.round(Math.sin(k * 0.5) * 1.5), k, 1, 1, '#2f4a33'); }
      break;
    }
    case 'frost': {
      for (let i = 0; i < Math.round(40 * sx); i++) { const x = rng.int(0, VW), len = rng.int(8, 50), w = rng.int(3, 8); for (let k = 0; k < len; k++) { const ww = Math.max(1, Math.round(w * (1 - k / len))); rect(c, x - (ww >> 1), k, ww, 1, k % 7 === 0 ? P.far2 : P.far); } }
      for (let i = 0; i < Math.round(10 * sx); i++) { const x = rng.int(0, VW), h = rng.int(20, 60), w = rng.int(6, 14); for (let k = 0; k < h; k++) { const ww = Math.max(1, Math.round(w * Math.min(1, k / 8))); rect(c, x - (ww >> 1), LH - k, ww, 1, P.far2); } }
      for (let i = 0; i < Math.round(90 * sa); i++) rect(c, rng.int(0, VW), rng.int(0, LH), 1, 1, 'rgba(255,255,255,0.35)');
      break;
    }
    case 'forge': {
      for (let i = 0; i < Math.round(12 * sx); i++) { const x = rng.int(0, VW), w = rng.int(10, 24), top = rng.int(20, Math.round(120 * sy)); rect(c, x, top, w, LH, P.far); for (let y = top + 8; y < LH; y += rng.int(14, 24)) rect(c, x + 3, y, 3, 2, 'rgba(255,154,60,0.45)'); }
      for (let i = 0; i < Math.round(6 * sy); i++) { const y = rng.int(30, LH - 30); rect(c, 0, y, VW, 3, P.far2); rect(c, 0, y + 3, VW, 1, '#1a0b07'); }
      for (let i = 0; i < Math.round(5 * sa); i++) { const cx = rng.int(20, VW - 20), cy = rng.int(30, LH - 40), r = rng.int(10, 22); ring(c, cx, cy, r, P.far2); ring(c, cx, cy, r - 1, P.far2); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; rect(c, Math.round(cx + Math.cos(a) * (r + 2)) - 1, Math.round(cy + Math.sin(a) * (r + 2)) - 1, 3, 3, P.far2); } }
      break;
    }
    case 'sky': {
      for (let i = 0; i < Math.round(4 * sx); i++) { const x = rng.int(-30, VW), y = rng.int(Math.round(150 * sy), Math.round(230 * sy)), w = rng.int(60, 120); for (let k = 0; k < 14; k++) { const ww = Math.round(w * (1 - k / 14)); rect(c, x + (w - ww) / 2, y + k, ww, 1, P.far2); } rect(c, x, y - 3, w, 3, '#9ad8a8'); }
      for (let i = 0; i < Math.round(9 * sa); i++) { const cx = rng.int(0, VW), cy = rng.int(10, Math.round(150 * sy)), n = rng.int(3, 6); for (let k = 0; k < n; k++) disk(c, cx + k * 9 - n * 4, cy + rng.int(-3, 3), rng.int(5, 10), 'rgba(255,255,255,0.75)'); }
      break;
    }
    case 'lab': {
      for (let x = 0; x < VW; x += 20) rect(c, x, 0, 1, LH, P.far2);
      for (let y = 0; y < LH; y += 20) rect(c, 0, y, VW, 1, P.far2);
      for (let i = 0; i < Math.round(10 * sa); i++) { const x = rng.int(0, VW - 40), y = rng.int(10, LH - 40), w = rng.int(20, 50), h = rng.int(14, 30); rect(c, x, y, w, h, P.far); rect(c, x + 2, y + 2, w - 4, 1, '#1d2d4d'); for (let k = 0; k < 4; k++) rect(c, x + 3 + k * 4, y + h - 4, 2, 1, rng.chance(0.5) ? '#3fd6d0' : '#a565f0'); }
      break;
    }
  }
  // vignette
  const v = c.createRadialGradient(VW / 2, LH / 2, 80 * sx, VW / 2, LH / 2, 300 * sx);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  c.fillStyle = v; c.fillRect(0, 0, VW, LH);
}

// ---------- static tiles
function block(c, x, y, px, py, P, theme, L) {
  const S = (xx, yy) => TP[L.get(xx, yy)].solid;
  const U = !S(x, y - 1), D = !S(x, y + 1), Lf = !S(x - 1, y), R = !S(x + 1, y);
  const h = hash(x, y);
  rect(c, px, py, T, T, P.base);
  if (theme === 'temple') {
    rect(c, px, py + 4, T, 1, P.mortar); rect(c, px, py + 9, T, 1, P.mortar);
    rect(c, px + (y % 2 ? 2 : 7), py, 1, 4, P.mortar); rect(c, px + (y % 2 ? 7 : 2), py + 5, 1, 4, P.mortar);
    if (h % 5 === 0) rect(c, px + (h >> 4) % 8, py + 1 + (h >> 8) % 2, 2, 1, P.light);
  } else if (theme === 'frost') {
    for (let k = 0; k < 3; k++) rect(c, px + ((h >> (k * 4)) % 9), py + ((h >> (k * 4 + 2)) % 9), 1, 1, P.light);
    if (h % 3 === 0) pline(c, px + 1, py + 8, px + 5, py + 4, P.mortar);
  } else if (theme === 'forge') {
    rect(c, px + 1, py + 1, 1, 1, P.light); rect(c, px + 8, py + 1, 1, 1, P.light); rect(c, px + 1, py + 8, 1, 1, P.light); rect(c, px + 8, py + 8, 1, 1, P.light);
    if (x % 2 === 0) rect(c, px + 9, py, 1, T, P.mortar);
  } else if (theme === 'sky') {
    for (let k = 0; k < 4; k++) rect(c, px + ((h >> (k * 3)) % 9), py + ((h >> (k * 3 + 1)) % 9), 1, 1, k % 2 ? P.dark : P.light);
  } else {
    rect(c, px + 1, py + 1, 8, 1, P.light); rect(c, px + 1, py + 1, 1, 8, P.light); rect(c, px + 1, py + 8, 8, 1, P.dark); rect(c, px + 8, py + 1, 1, 8, P.dark);
    if (h % 9 === 0) rect(c, px + 4, py + 4, 2, 2, P.accent);
  }
  if (Lf) rect(c, px, py, 1, T, P.light);
  if (R) rect(c, px + T - 1, py, 1, T, P.dark);
  if (D) rect(c, px, py + T - 1, T, 1, P.dark);
  if (U) {
    if (theme === 'frost') { rect(c, px, py - 1, T, 1, P.top); rect(c, px, py, T, 2, P.top); rect(c, px, py + 2, T, 1, P.top2); if (h % 3 === 0) rect(c, px + (h >> 5) % 7, py - 2, 3, 1, P.top); }
    else if (theme === 'sky') { rect(c, px, py, T, 2, P.top); rect(c, px, py + 2, T, 1, P.top2); for (let k = 0; k < 3; k++) if ((h >> (k * 5)) % 3 === 0) rect(c, px + (h >> (k * 3 + 7)) % 10, py - 1 - ((h >> k) % 2), 1, 1 + ((h >> k) % 2), P.top); }
    else if (theme === 'temple') { rect(c, px, py, T, 2, P.top); rect(c, px, py + 2, T, 1, P.top2); if (h % 4 === 0) rect(c, px + (h >> 6) % 9, py + 3, 1, 1 + (h >> 3) % 3, P.top2); }
    else if (theme === 'lab') { rect(c, px, py, T, 1, P.top); rect(c, px, py + 1, T, 1, P.top2); }
    else { rect(c, px, py, T, 1, P.top); rect(c, px, py + 1, T, 1, P.light); }
  }
  // hanging decoration under ceilings
  if (D && (theme === 'temple' || theme === 'sky') && h % 7 === 0 && !S(x, y + 2)) {
    const len = 4 + (h >> 4) % 10;
    for (let k = 0; k < len; k++) rect(c, px + 4 + Math.round(Math.sin(k * 0.6 + h) * 1), py + T + k, 1, 1, theme === 'temple' ? '#3f7a3a' : '#4fae4f');
  }
  if (D && theme === 'frost' && h % 3 === 0 && !S(x, y + 1)) { for (let k = 0; k < 3 + (h >> 4) % 3; k++) rect(c, px + 4, py + T + k, k < 2 ? 2 : 1, 1, '#d8f0ff'); }
}

function drawStaticTile(c, L, x, y, id, P, W) {
  const px = x * T, py = y * T, h = hash(x, y), theme = L.theme;
  switch (id) {
    case TL.SOLID: case TL.METAL: block(c, x, y, px, py, P, theme, L); break;
    case TL.ONEWAY: {
      const lt = L.get(x - 1, y) !== TL.ONEWAY, rt = L.get(x + 1, y) !== TL.ONEWAY;
      if (theme === 'frost') {
        rect(c, px, py, T, 3, P.plank); rect(c, px, py, T, 1, '#ffffff'); rect(c, px, py + 3, T, 1, P.plankDark);
        if (h % 3 === 0) rect(c, px + (h >> 4) % 8 + 1, py + 4, 1, 2, P.plank);
      } else if (theme === 'lab' || theme === 'forge') {
        rect(c, px, py, T, 3, P.plank); rect(c, px, py, T, 1, P.light); rect(c, px, py + 3, T, 1, P.plankDark);
        for (let k = 1; k < T; k += 3) rect(c, px + k, py + 1, 1, 1, P.plankDark);
        if (theme === 'lab') rect(c, px, py + 3, T, 1, (x % 2) ? P.accent : P.plankDark);
      } else {
        rect(c, px, py, T, 3, P.plank); rect(c, px, py, T, 1, '#e0b07a'); rect(c, px, py + 3, T, 1, P.plankDark);
        rect(c, px + (h % 8) + 1, py + 1, 2, 1, P.plankDark);
        if (x % 3 === 0) rect(c, px + T - 1, py, 1, 3, P.plankDark);
      }
      if (lt) rect(c, px + 1, py + 4, 1, 2, P.plankDark);
      if (rt) rect(c, px + 8, py + 4, 1, 2, P.plankDark);
      break;
    }
    case TL.ICE: {
      rect(c, px, py, T, T, '#8fd0f2'); rect(c, px, py, T, 2, '#eaf9ff'); rect(c, px, py + 2, T, 1, '#c3e9fb');
      rect(c, px + T - 1, py, 1, T, '#4f93c4'); rect(c, px, py + T - 1, T, 1, '#4f93c4');
      rect(c, px + 2 + (h % 3), py + 4, 1, 1, '#ffffff'); rect(c, px + 3 + (h % 3), py + 3, 1, 1, '#ffffff'); rect(c, px + 4 + (h % 3), py + 5, 1, 1, '#d6f3ff');
      break;
    }
    case TL.SLIME: {
      block(c, x, y, px, py, P, theme, L);
      rect(c, px, py, T, 3, '#7be04f'); rect(c, px, py, T, 1, '#c7ff9a'); rect(c, px, py + 3, T, 1, '#4fb02e');
      rect(c, px + h % 9, py + 4, 1, 1 + (h >> 3) % 3, '#4fb02e'); rect(c, px + (h >> 5) % 9, py + 4, 1, 1, '#4fb02e');
      break;
    }
    case TL.BOUNCE: {
      rect(c, px, py, T, T, '#ff69b0'); rect(c, px, py, T, 2, '#ff9fcf'); rect(c, px + T - 1, py, 1, T, '#b5306f'); rect(c, px, py + T - 1, T, 1, '#b5306f');
      rect(c, px + 2, py + 2, 2, 1, '#ffffff'); rect(c, px + 2, py + 3, 1, 1, '#ffd6ea');
      if (L.get(x - 1, y) !== TL.BOUNCE) c.clearRect(px, py, 1, 1);
      if (L.get(x + 1, y) !== TL.BOUNCE) c.clearRect(px + 9, py, 1, 1);
      break;
    }
    case TL.SPIKE_U: c.drawImage(spikeTile('u'), px, py); break;
    case TL.SPIKE_D: c.drawImage(spikeTile('d'), px, py); break;
    case TL.SPIKE_L: c.drawImage(spikeTile('l'), px, py); break;
    case TL.SPIKE_R: c.drawImage(spikeTile('r'), px, py); break;
    case TL.BREAK: {
      const hp = W ? (W.tileHP.get(y * L.w + x) ?? 3) : 3;
      rect(c, px, py, T, T, '#a87a4a'); rect(c, px, py, T, 1, '#d1a46c'); rect(c, px, py, 1, T, '#c08f58');
      rect(c, px + T - 1, py, 1, T, '#5a3a22'); rect(c, px, py + T - 1, T, 1, '#5a3a22');
      rect(c, px + 1, py + 4, 8, 1, '#7e5530'); pline(c, px + 1, py + 1, px + 8, py + 8, '#8e6238');
      rect(c, px + 1, py + 1, 1, 1, '#e3cda3'); rect(c, px + 8, py + 1, 1, 1, '#e3cda3'); rect(c, px + 1, py + 8, 1, 1, '#e3cda3'); rect(c, px + 8, py + 8, 1, 1, '#e3cda3');
      if (hp <= 2) pline(c, px + 6, py, px + 4, py + 5, '#2e1d10');
      if (hp <= 1) { pline(c, px + 4, py + 5, px + 7, py + 9, '#2e1d10'); pline(c, px, py + 6, px + 4, py + 5, '#2e1d10'); c.clearRect(px + 8, py, 2, 2); }
      break;
    }
  }
}

// ---------- fighter poses (facing right, origin at the feet, y up is negative)
function basePose() { return { head: [0, -11], sh: [0, -8], hip: [0, -4], hF: [2, -5], hB: [-2, -5], fF: [2, 0], fB: [-2, 0], weapon: null }; }

export function poseFor(f, t) {
  const P = basePose();
  const wt = f.weapon ? f.weapon.type : null;
  const holdAngles = { sword: -1.1, spear: -1.3, hammer: -2.0, nunchaku: 1.2, bow: 0, blaster: 0, shuriken: 0, boomerang: -0.5, bombs: 0 };
  if (wt) P.weapon = { name: wt, hand: 'F', angle: holdAngles[wt] ?? 0 };
  if (f.state === 'stun') {
    Object.assign(P, { hF: [4, -10], hB: [-4, -7], fF: [3, 1], fB: [-3, -2], head: [1, -11] });
    return P;
  }
  if (f.state === 'charge') {
    const sh = Math.sin(t * 40) > 0 ? 1 : 0;
    Object.assign(P, { head: [-1 + sh, -9], sh: [-1, -6], hip: [0, -3], hF: [-4, -5], hB: [-3, -4], fF: [3, 0], fB: [-3, 0] });
    if (P.weapon) P.weapon.angle = -2.4;
    return P;
  }
  if (f.state === 'attack' && f.atk) {
    const a = f.atk, d = a.def;
    const k = a.t < d.start ? 0 : Math.min(1, (a.t - d.start) / Math.max(0.01, d.active));
    const wind = a.t < d.start;
    switch (d.pose) {
      case 'punch': Object.assign(P, wind ? { hF: [0, -7] } : { hF: [6, -7], hB: [-1, -6], head: [1, -11], fF: [3, 0], fB: [-3, 0] }); break;
      case 'punch2': Object.assign(P, wind ? { hB: [0, -7] } : { hB: [6, -7], hF: [0, -6], head: [1, -11], fF: [3, 0], fB: [-3, 0] }); break;
      case 'kick': Object.assign(P, wind ? { fF: [1, -3] } : { fF: [7, -5], fB: [-2, 0], hF: [1, -8], hB: [-3, -7], head: [-1, -11] }); break;
      case 'airkick': Object.assign(P, { fF: wind ? [2, -3] : [7, -4], fB: [-2, -2], hF: [2, -9], hB: [-3, -8] }); break;
      case 'uppercut': Object.assign(P, wind ? { hF: [2, -4], head: [0, -10] } : { hF: [2, -15], hB: [-2, -6], head: [1, -11] }); break;
      case 'sweep': Object.assign(P, { head: [-1, -8], sh: [-1, -6], hip: [0, -3], fF: wind ? [3, 0] : [7, 0], fB: [-3, 0], hF: [-3, -3], hB: [-1, -2] }); break;
      case 'spin': Object.assign(P, { fF: [6, -5], fB: [-5, -5], hF: [4, -9], hB: [-4, -9] }); P.spin = (a.t / Math.max(0.1, d.start + d.active)) * Math.PI * 2; break;
      case 'flipkick': Object.assign(P, { fF: wind ? [2, -6] : [1, -14], fB: [-2, -1], hF: [3, -6], hB: [-3, -6], head: [1, -9] }); break;
      case 'stomp': Object.assign(P, { fF: [1, 3], fB: [-1, 3], hF: [3, -10], hB: [-3, -10], head: [0, -12], hip: [0, -3] }); break;
      case 'palm': Object.assign(P, wind ? { hF: [-3, -7], hB: [-3, -6], head: [-1, -10] } : { hF: [7, -7], hB: [6, -8], fF: [4, 0], fB: [-4, 0], head: [2, -10], sh: [1, -8] }); break;
      case 'rising': Object.assign(P, wind ? { head: [0, -9], sh: [0, -6], hip: [0, -3] } : { hF: [2, -16], hB: [-1, -14], fF: [1, -1], fB: [-1, 0], head: [1, -12] }); break;
      case 'grab': Object.assign(P, { hF: wind ? [2, -7] : [6, -8], hB: wind ? [1, -6] : [6, -6], head: [1, -11], fF: [3, 0], fB: [-3, 0] }); break;
      case 'shoot': {
        const [ax, ay] = a.aim || [1, 0];
        const ang = Math.atan2(ay * f.gdir, Math.abs(ax) || (ay ? 0 : 1));
        Object.assign(P, { hF: [Math.round(Math.cos(ang) * 5), Math.round(-8 + Math.sin(ang) * 5)], hB: [2, -6] });
        if (P.weapon) P.weapon.angle = ang;
        break;
      }
      default: {
        // weapon swings
        const sw = d.swing || [0, 0];
        let ang = (wind ? sw[0] : a.t > d.start + d.active ? sw[1] : sw[0] + (sw[1] - sw[0]) * k) * Math.PI / 180;
        if (d.pose === 'thrust' || d.pose === 'upthrust') {
          const ext = wind ? -2 : (d.thrust || 6) * (a.t > d.start + d.active ? 0.5 : 1);
          const dir = d.pose === 'upthrust' ? [0, -1] : [Math.cos(ang), Math.sin(ang)];
          Object.assign(P, { hF: [Math.round(2 + dir[0] * ext), Math.round(-7 + dir[1] * ext)], fF: [3, 0], fB: [-3, 0] });
          if (d.pose === 'upthrust') ang = -Math.PI / 2;
        } else if (d.pose === 'plunge') {
          Object.assign(P, { hF: [0, -1], hB: [-2, -8], fF: [2, -2], fB: [-2, -1] }); ang = Math.PI / 2;
        } else {
          const r = 5;
          Object.assign(P, { hF: [Math.round(Math.cos(ang) * r), Math.round(-8 + Math.sin(ang) * r)], fF: [3, 0], fB: [-3, 0] });
          P.swingAng = ang;   // characters swing the arm around the shoulder
          if (d.pose === 'lowslash') Object.assign(P, { head: [0, -9], sh: [0, -6], hip: [0, -3] });
        }
        if (P.weapon) P.weapon.angle = ang;
        else Object.assign(P, { hF: [6, -7] });
      }
    }
    return P;
  }
  if (f.dashT > 0) {
    Object.assign(P, { head: [3, -9], sh: [2, -7], hip: [-1, -4], hF: [5, -7], hB: [-4, -6], fF: [1, -1], fB: [-5, -2] });
    return P;
  }
  if (!f.grounded) {
    if (f.sliding) Object.assign(P, { hB: [-4, -9], hF: [2, -6], fB: [-3, -1], fF: [1, 0], head: [1, -11] });
    else if (f.gliding) Object.assign(P, { hF: [5, -9], hB: [-5, -9], fF: [1, 0], fB: [-2, 0] });
    else if (f.vy * f.gdir < 0) Object.assign(P, { fF: [2, -2], fB: [-2, -1], hF: [2, -10], hB: [-2, -9] });
    else Object.assign(P, { hF: [3, -8], hB: [-3, -8], fF: [1, 0], fB: [-2, -1] });
    return P;
  }
  if (Math.abs(f.vx) > 20) {
    const p = f.animT * 13;
    const s = Math.sin(p), co = Math.cos(p);
    Object.assign(P, {
      head: [1, -11 + (Math.abs(s) > 0.7 ? 0 : 1) - 1 + 1], sh: [1, -8],
      fF: [Math.round(3 * s), -Math.round(Math.max(0, co) * 2)], fB: [-Math.round(3 * s), -Math.round(Math.max(0, -co) * 2)],
      hF: [Math.round(-2 * s) + 1, -6], hB: [Math.round(2 * s) - 1, -6],
    });
    return P;
  }
  const bob = Math.sin(f.animT * 3) > 0.6 ? 1 : 0;
  P.head = [0, -11 + bob]; P.sh = [0, -8 + bob];
  return P;
}

export class Renderer {
  constructor(canvas) {
    this.k = 2;   // canvas pixels per game pixel
    this.cv = canvas; canvas.width = VW * this.k; canvas.height = VH * this.k;
    this.ctx = canvas.getContext('2d');
    this.cc = mk(112, 96); this.cs = mk(112, 96);   // a character + weapon at sprite resolution, and its outline
    this.bg = mk(VW, LH); this.stat = mk(VW, LH);
    this.fc = mk(64, 48); this.fs = mk(64, 48);
    this.world = null; this.version = -1; this.dyn = [];
    this.vw = VW; this.lh = LH;
    this.trails = new Map();
    this.flashT = 0; this.time = 0;
    this.debug = { hitboxes: false };
    this.hpShow = new Map();
    this.fx = []; this.slashed = new WeakMap();   // slash effects; attacks that already made one
  }
  flash(t = 0.08) { this.flashT = t; }
  get width() { return this.vw; }            // in game pixels, HUD strip included
  get height() { return this.lh + 20; }

  rebuild(W) {
    const L = W.level, P = THEME_PAL[L.theme] || THEME_PAL.temple;
    // a different arena size: resize the canvas (HUD strip stays 20 px under the level)
    const vw = L.w * T, lh = L.h * T;
    if (vw !== this.vw || lh !== this.lh || this.cv.width !== vw * this.k || this.cv.height !== (lh + 20) * this.k) {
      this.vw = vw; this.lh = lh;
      this.cv.width = vw * this.k; this.cv.height = (lh + 20) * this.k;
      this.bg.width = this.stat.width = vw; this.bg.height = this.stat.height = lh;
      this.world = null;
    }
    if (this.world !== W) { drawBackground(this.bg, L, P); this.world = W; this.trails.clear(); this.hpShow.clear(); this.fx = []; }
    const c = this.stat.getContext('2d');
    c.clearRect(0, 0, this.vw, this.lh);
    c.drawImage(this.bg, 0, 0);
    this.dyn = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const id = L.get(x, y);
      if (!id) continue;
      if (DYNAMIC.has(id)) { this.dyn.push(y * L.w + x); continue; }
      drawStaticTile(c, L, x, y, id, P, W);
    }
    this.version = L.version; L.dirty.length = 0;
  }

  draw(W, dt) {
    this.time += dt;
    const c = this.ctx, L = W.level, P = THEME_PAL[L.theme] || THEME_PAL.temple, t = this.time;
    if (this.world !== W || this.version !== L.version) this.rebuild(W);
    c.setTransform(this.k, 0, 0, this.k, 0, 0);
    c.imageSmoothingEnabled = false;
    rect(c, 0, 0, this.vw, this.lh, '#000');
    c.save();
    if (W.shakeT > 0) c.translate(Math.round((Math.random() - 0.5) * W.shakeMag * 2), Math.round((Math.random() - 0.5) * W.shakeMag * 2));
    c.drawImage(this.stat, 0, 0);
    this.drawZones(c, W, t);
    this.drawDynamicTiles(c, W, P, t);
    this.drawPortals(c, W, t);
    this.drawMovers(c, W, P, t);
    for (const it of W.items) this.drawItem(c, it, t);
    for (const f of W.fighters) this.drawTrail(c, f);
    for (const f of W.fighters) if (!f.dead) this.drawFighter(c, f, W, t);
    this.spawnSlashes(W);
    this.drawSlashes(c, W, dt, false);
    this.drawBars(c, W, dt);
    for (const p of W.projectiles) this.drawProjectile(c, p, t);
    this.drawParticles(c, W);
    this.drawSlashes(c, W, dt, true);
    if (this.debug.hitboxes) this.drawHitboxes(c, W);
    c.restore();
    if (this.flashT > 0) { this.flashT -= dt; c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(0, 0, this.vw, this.lh); }
  }

  // ---------- slash effects
  // A white crescent (or a straight streak) traced by each melee attack, attached to the fighter.
  // Shapes are in "facing right, gravity down" space around the fighter's centre; angles: 0 = forward, + = down.
  spawnSlashes(W) {
    for (const f of W.fighters) {
      if (f.dead || f.state !== 'attack' || !f.atk) continue;
      const a = f.atk, d = a.def;
      if (d.fire || a.t < d.start || a.t > d.start + d.active) continue;
      const last = this.slashed.get(a);
      if (last !== undefined && !(d.multi && a.t - last > 0.08)) continue;
      this.slashed.set(a, a.t);
      const fx = slashFor(d, f.weapon ? f.weapon.type : null);
      if (!fx) continue;
      const s = PHYS.atkSize;
      if (s !== 1) { for (const k of ['cx', 'cy', 'r', 'x0', 'y0', 'x1', 'y1']) if (k in fx) fx[k] *= s; }
      const life = d.heavy ? 0.2 : 0.14;
      this.fx.push(Object.assign(fx, { fid: f.id, face: f.face, gdir: f.gdir, life, max: life }));
    }
  }

  // Bright slash marks where a melee hit lands
  hitFx(e, W) {
    const big = e.speed > 400;
    const len = 10 + Math.min(22, e.speed / 22);
    const ang = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.5);
    const life = big ? 0.2 : 0.14;
    this.fx.push({ kind: 'hit', x: e.x, y: e.y, ang, len, th: big ? 3 : 2, life, max: life, cross: big || Math.random() < 0.5 });
  }

  drawSlashes(c, W, dt, hits) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const s = this.fx[i];
      if ((s.kind === 'hit') !== hits) continue;
      s.life -= dt;
      if (s.life <= 0) { this.fx.splice(i, 1); continue; }
      const k = s.life / s.max;   // 1 -> 0
      if (s.kind === 'hit') {
        const grow = 0.6 + 0.4 * Math.min(1, (1 - k) * 4);
        streak(c, s.x, s.y, s.ang, s.len * grow, Math.max(1, s.th * k + 0.5), k);
        if (s.cross) streak(c, s.x, s.y, s.ang + (s.ang > 0 ? -1.35 : 1.35), s.len * 0.55 * grow, Math.max(1, (s.th - 1) * k + 0.5), k);
        continue;
      }
      const f = W.get(s.fid);
      if (!f || f.dead) { this.fx.splice(i, 1); continue; }
      const map = (lx, ly) => [f.cx + s.face * lx, f.cy + s.gdir * ly];
      c.globalAlpha = Math.min(1, k * 1.4);
      if (s.kind === 'arc') {
        const span = s.a1 - s.a0, n = Math.max(8, Math.ceil(Math.abs(span) * s.r * 1.6));
        const th = s.th * (0.55 + 0.45 * k);
        for (let j = 0; j <= n; j++) {
          const u = j / n, ang = s.a0 + span * u;
          const t2 = Math.max(0.6, th * Math.sin(Math.PI * Math.min(1, u * 1.15)));   // thickest just past the middle, pointed ends
          const ca = Math.cos(ang), sa = Math.sin(ang);
          for (let rr = s.r - t2 / 2; rr <= s.r + t2 / 2; rr += 0.8) {
            const [px, py] = map(s.cx + ca * rr, s.cy + sa * rr * (s.ry || 1));
            c.fillStyle = rr < s.r - t2 / 2 + 0.9 ? '#cfeaff' : '#ffffff';
            c.fillRect(Math.round(px), Math.round(py), 1, 1);
          }
        }
      } else if (s.kind === 'line') {
        const [x0, y0] = map(s.x0, s.y0), [x1, y1] = map(s.x1, s.y1);
        streak(c, (x0 + x1) / 2, (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0), Math.hypot(x1 - x0, y1 - y0), Math.max(1, s.th * k + 0.4), 1);
        if (s.twin) { const [a0, b0] = map(s.x0 + s.twin[0], s.y0 + s.twin[1]), [a1, b1] = map(s.x1 + s.twin[0], s.y1 + s.twin[1]); streak(c, (a0 + a1) / 2, (b0 + b1) / 2, Math.atan2(b1 - b0, a1 - a0), Math.hypot(a1 - a0, b1 - b0) * 0.8, 1, 1); }
      }
      c.globalAlpha = 1;
    }
  }

  // Debug view: fighter bodies (green, blue while invincible), live attack boxes (red), projectiles (yellow), items (cyan)
  drawHitboxes(c, W) {
    const box = (r, col) => {
      const x = Math.round(r.x), y = Math.round(r.y), w = Math.max(1, Math.round(r.w)), h = Math.max(1, Math.round(r.h));
      c.fillStyle = col; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
    };
    for (const f of W.fighters) {
      if (f.dead) continue;
      const hb = hurtBox(f);
      if (hb !== f) { c.globalAlpha = 0.45; box(f, '#ffffff'); c.globalAlpha = 1; }   // the body, when the hurtbox differs
      box(hb, f.invulnT > 0 ? '#4aa8ff' : '#4dff6a');
      if (f.state === 'attack' && f.atk && f.atk.box) { c.globalAlpha = 0.3; rect(c, f.atk.box.x, f.atk.box.y, f.atk.box.w, f.atk.box.h, '#ff2a2a'); c.globalAlpha = 1; box(f.atk.box, '#ff2a2a'); }
    }
    for (const p of W.projectiles) box(p, '#ffe14a');
    for (const it of W.items) box(it, '#3ff0ff');
  }

  drawZones(c, W, t) {
    for (const z of W.zones) {
      if (z.type === 'flip') {
        c.fillStyle = 'rgba(165,101,240,0.13)'; c.fillRect(z.x, z.y, z.w, z.h);
        for (let x = z.x; x < z.x + z.w; x += 4) { rect(c, x, z.y + z.h - 1, 2, 1, 'rgba(200,150,255,0.6)'); }
        for (let i = 0; i < 6; i++) {
          const ax = z.x + 6 + ((i * 37) % (z.w - 12)), ay = z.y + z.h - ((t * 30 + i * 23) % z.h);
          c.fillStyle = 'rgba(210,170,255,0.55)'; c.fillRect(Math.round(ax), Math.round(ay), 1, 3); c.fillRect(Math.round(ax) - 1, Math.round(ay) + 1, 3, 1);
        }
      } else if (z.type === 'low') {
        c.fillStyle = 'rgba(180,220,255,0.06)'; c.fillRect(z.x, z.y, z.w, z.h);
        for (let i = 0; i < 14; i++) { const ax = z.x + ((i * 53) % z.w), ay = z.y + z.h - ((t * 10 + i * 31) % z.h); rect(c, Math.round(ax), Math.round(ay), 1, 1, 'rgba(255,255,255,0.5)'); }
      } else if (z.type === 'wind') {
        for (let i = 0; i < 6; i++) { const ax = z.x + 2 + ((i * 7) % (z.w - 3)), ay = z.y + z.h - ((t * 140 + i * 41) % z.h); rect(c, Math.round(ax), Math.round(ay), 1, 5, 'rgba(255,255,255,0.35)'); }
      }
    }
  }

  drawDynamicTiles(c, W, P, t) {
    const L = W.level;
    for (const i of this.dyn) {
      const x = i % L.w, y = (i / L.w) | 0, id = L.get(x, y), px = x * T, py = y * T;
      switch (id) {
        case TL.LAVA: {
          const surf = L.get(x, y - 1) !== TL.LAVA;
          if (surf) {
            c.fillStyle = P.lava[1]; c.globalAlpha = 0.18; c.fillRect(px, py - 8, T, 8); c.globalAlpha = 1;
            for (let k = 0; k < T; k++) {
              const hh = 2 + Math.round(Math.sin(t * 3 + (px + k) * 0.45) * 1.2);
              rect(c, px + k, py + hh, 1, T - hh, P.lava[0]); rect(c, px + k, py + hh, 1, 1, P.lava[1]);
            }
            if (Math.sin(t * 2 + x * 1.7) > 0.93) rect(c, px + (x * 7) % 8, py + 1, 2, 1, P.lava[2]);
          } else {
            rect(c, px, py, T, T, P.lava[0]);
            rect(c, px + Math.round((t * 6 + x * 5) % 10), py + (x % 4) + 2, 2, 1, P.lava[1]);
          }
          break;
        }
        case TL.CONV_L: case TL.CONV_R: {
          const dir = id === TL.CONV_R ? 1 : -1;
          rect(c, px, py, T, T, '#3a3a46'); rect(c, px, py, T, 3, '#22222b'); rect(c, px, py + T - 1, T, 1, '#1a1a22');
          const off = ((t * PHYS.conveyor * dir) % 5 + 5) % 5;
          for (let k = -5; k < T + 5; k += 5) { const cx = Math.round(px + k + off); if (cx >= px && cx < px + T - 1) { rect(c, cx, py + 1, 1, 1, '#f5c33b'); rect(c, cx + (dir > 0 ? 1 : -1) < px ? cx : cx + (dir > 0 ? 1 : -1), py + 1, 1, 1, '#c99a2a'); } }
          rect(c, px + 2, py + 5, 2, 2, '#6b6b78'); rect(c, px + 6, py + 5, 2, 2, '#6b6b78');
          rect(c, px, py + 3, T, 1, '#55555f');
          break;
        }
        case TL.CRUMBLE: {
          const shaking = W.crumbles.has(i);
          const ox = shaking ? Math.round((Math.random() - 0.5) * 2) : 0, oy = shaking ? Math.round(Math.random()) : 0;
          rect(c, px + ox, py + oy, T, T, '#c9a46a'); rect(c, px + ox, py + oy, T, 1, '#e8cd98');
          rect(c, px + ox + T - 1, py + oy, 1, T, '#8a6a3e'); rect(c, px + ox, py + oy + T - 1, T, 1, '#8a6a3e');
          rect(c, px + ox + 3, py + oy + 2, 1, 3, '#8a6a3e'); rect(c, px + ox + 4, py + oy + 5, 3, 1, '#8a6a3e'); rect(c, px + ox + 7, py + oy + 6, 1, 2, '#8a6a3e');
          if (shaking) { rect(c, px + ox + 1, py + oy + 7, 3, 1, '#6a4a22'); rect(c, px + ox + 6, py + oy + 1, 1, 3, '#6a4a22'); }
          break;
        }
        case TL.SPRING: {
          const ft = W.springT.has(i) ? W.time - W.springT.get(i) : 9;
          const off = ft < 0.08 ? 3 : ft < 0.3 ? -3 : 0;
          rect(c, px + 1, py + 8, 8, 2, '#4a4a58'); rect(c, px, py + 9, T, 1, '#2c2c36');
          for (let k = 0; k < 3; k++) { const yy = py + 7 - k * 2 + Math.round(off * (k + 1) / 4); rect(c, px + (k % 2 ? 2 : 3), yy, 5, 1, '#c9d2df'); }
          rect(c, px + 1, py + 1 + off, 8, 2, '#e8484f'); rect(c, px + 1, py + 1 + off, 8, 1, '#ff9a8f');
          break;
        }
        case TL.FAN: {
          rect(c, px, py, T, T, '#45434e'); rect(c, px, py, T, 1, '#77737f'); rect(c, px, py + T - 1, T, 1, '#24232b');
          const fr = Math.floor(t * 20) % 2;
          for (let k = 0; k < 4; k++) rect(c, px + 1 + k * 2 + fr, py + 2, 1, 5, '#a9a6b3');
          rect(c, px, py + 2, T, 1, '#2c2b33');
          break;
        }
      }
    }
  }

  drawPortals(c, W, t) {
    W.portals.forEach((p, k) => {
      const col = k < 2 ? '#3fd6ff' : '#ff9a3c';
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      c.fillStyle = 'rgba(10,10,30,0.55)';
      for (let y = -8; y <= 8; y++) { const w = Math.round(4 * Math.sqrt(1 - (y / 9) ** 2)); c.fillRect(cx - w, cy + y, w * 2, 1); }
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; rect(c, Math.round(cx + Math.cos(a) * 4.5 - 0.5), Math.round(cy + Math.sin(a) * 9.5), 1, 1, col); }
      for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; rect(c, Math.round(cx + Math.cos(a) * 2.5 - 0.5), Math.round(cy + Math.sin(a) * 6), 1, 1, '#ffffff'); }
    });
  }

  drawMovers(c, W, P, t) {
    for (const m of W.movers) {
      const x = Math.round(m.x), y = Math.round(m.y);
      rect(c, x, y, m.w, 4, P.plank); rect(c, x, y, m.w, 1, '#ffffff'); rect(c, x, y + 3, m.w, 1, P.plankDark);
      rect(c, x + 2, y + 4, m.w - 4, 1, Math.sin(t * 20) > 0 ? P.accent : P.plankDark);
      rect(c, x, y, 1, 4, P.plankDark); rect(c, x + m.w - 1, y, 1, 4, P.plankDark);
    }
  }

  drawItem(c, it, t) {
    if (it.life < 3 && Math.floor(t * 10) % 2) return;
    const bob = it.grounded ? Math.round(Math.sin(t * 4 + it.x) * 1) : 0;
    const cx = it.x + 4, cy = it.y + 4 + bob;
    if (it.grounded) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(Math.round(it.x), Math.round(it.y + it.h), it.w, 1); }
    const sp = (t * 1.7 + it.x * 0.07) % 3;
    if (sp < 0.25) { const k = sp < 0.12 ? 2 : 1; rect(c, Math.round(cx + 4), Math.round(cy - 4 - k), 1, 2 * k + 1, '#fff5b0'); rect(c, Math.round(cx + 4 - k), Math.round(cy - 4), 2 * k + 1, 1, '#fff5b0'); }
    const ang = { sword: -0.8, spear: -0.6, hammer: -0.6, nunchaku: 0.3, bow: 0, blaster: 0 }[it.type] || 0;
    const s = spriteCanvas(it.type);
    drawSprite(c, it.type, cx - (s.w / 2 - s.pivot[0]) * Math.cos(ang), cy - (s.h / 2 - s.pivot[1]), ang);
    if ((t * 1.3 + it.x * 0.1) % 2 < 0.1) rect(c, Math.round(cx + 2), Math.round(cy - 3), 1, 1, '#ffffff');
  }

  drawProjectile(c, p, t) {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    switch (p.type) {
      case 'arrow': {
        const a = p.stuck ? (p.stuckA ?? (p.stuckA = Math.atan2(p.vy, p.vx))) : Math.atan2(p.vy, p.vx);
        c.save(); c.translate(Math.round(cx), Math.round(cy)); c.rotate(a);
        rect(c, -4, 0, 7, 1, '#8a5a32'); rect(c, 3, 0, 2, 1, '#e6e9ef'); rect(c, -5, -1, 2, 1, '#ffffff'); rect(c, -5, 1, 2, 1, '#ffffff');
        c.restore(); break;
      }
      case 'bolt': rect(c, Math.round(p.x - Math.sign(p.vx) * 4), Math.round(p.y + 1), 4, 1, 'rgba(143,233,255,0.4)'); rect(c, Math.round(p.x), Math.round(p.y), 5, 3, '#8fe9ff'); rect(c, Math.round(p.x + 1), Math.round(p.y + 1), 3, 1, '#ffffff'); break;
      case 'bigbolt': disk(c, cx, cy, 4, 'rgba(143,233,255,0.35)'); disk(c, cx, cy, 3, '#8fe9ff'); disk(c, cx, cy, 1, '#ffffff'); break;
      case 'star': drawSprite(c, 'shuriken', cx, cy, p.rot); break;
      case 'boomerang': drawSprite(c, 'boomerang', cx, cy, p.rot); break;
      case 'bomb':
        drawSprite(c, 'bombs', cx, cy, p.rot * 0.3);
        if (p.fuse < 0.5 && Math.floor(t * 16) % 2) disk(c, cx, cy + 1, 3, 'rgba(255,60,60,0.7)');
        break;
      case 'thrown': drawSprite(c, p.item.type, cx, cy, p.rot); break;
    }
  }

  drawParticles(c, W) {
    for (const p of W.particles) {
      const a = Math.max(0, p.life / p.max);
      const col = p.colorIdx != null ? COLORS[p.colorIdx].main : p.c || '#fff';
      if (p.kind === 'ring') {
        c.globalAlpha = a;
        if (p.flat) { for (let i = -1; i <= 1; i += 2) rect(c, Math.round(p.x + i * p.r), Math.round(p.y - 1), 2, 1, col); }
        else ring(c, p.x, p.y, p.r, col);
        c.globalAlpha = 1;
      } else {
        c.globalAlpha = Math.min(1, a * 1.5);
        rect(c, Math.round(p.x), Math.round(p.y), p.size || 1, p.size || 1, col);
        c.globalAlpha = 1;
      }
    }
  }

  drawTrail(c, f) {
    let tr = this.trails.get(f.id);
    if (!tr) this.trails.set(f.id, tr = []);
    const now = this.time;
    const fast = f.state === 'stun' && f.launched && Math.hypot(f.vx, f.vy) > PHYS.koSpeed * 0.9;
    if (!f.dead && (f.dashT > 0 || fast) && (!tr.length || now - tr[tr.length - 1].t > 0.02)) tr.push({ x: f.cx, y: f.cy, t: now, danger: fast });
    while (tr.length && now - tr[0].t > 0.16) tr.shift();
    for (const s of tr) {
      const a = 1 - (now - s.t) / 0.16;
      c.globalAlpha = a * 0.5;
      c.fillStyle = s.danger ? '#ff3a30' : COLORS[f.color].main;
      c.fillRect(Math.round(s.x - 3), Math.round(s.y - 5), 6, 10);
    }
    c.globalAlpha = 1;
  }

  drawFighter(ctx, f, W, t) {
    if (f.invulnT > 0 && f.state !== 'stun' && f.dashT <= 0 && Math.floor(t * 12) % 2 === 0) return;
    const rig = f.char ? rigFor(f.char) : null;
    if (rig) this.drawCharacter(ctx, f, W, t, rig);
    else this.drawNinja(ctx, f, W, t);
  }

  // A playable character: the game's pose (or the designed idle/run cycle) drawn by the rig at sprite
  // resolution, with the weapon in the near hand, then outlined and placed like the ninja.
  drawCharacter(ctx, f, W, t, rig) {
    const P = poseFor(f, t);
    const free = f.state !== 'attack' && f.state !== 'stun' && f.state !== 'charge' && !(f.dashT > 0) && f.grounded && !f.rot;
    let pose = null;
    if (free) pose = Math.abs(f.vx) > 20 ? animPose('run', f.animT) : animPose('idle', t + f.id * 0.37);
    if (!pose) pose = mapPose(P, rig);
    const fr = charFrame(f.char, pose);
    if (!fr) return this.drawNinja(ctx, f, W, t);
    // composite: frame + weapon + wings, anchor at (56, 70)
    const cc = this.cc, x = cc.getContext('2d'), OX = 56 - AX, OY = 70 - GY;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cc.width, cc.height);
    x.imageSmoothingEnabled = false;
    x.drawImage(fr.canvas, OX, OY);
    if (P.weapon || f.gliding) {
      x.setTransform(2, 0, 0, 2, 0, 0);   // weapons and wings are drawn in game pixels
      if (P.weapon) drawSprite(x, P.weapon.name, (fr.hand[0] + OX) / 2, (fr.hand[1] + OY) / 2, P.weapon.angle);
      if (f.gliding) {
        const sx = (fr.sh[0] + OX) / 2, sy = (fr.sh[1] + OY) / 2;
        rect(x, sx - 7, sy - 2, 4, 1, '#ffffff'); rect(x, sx + 4, sy - 2, 4, 1, '#ffffff'); rect(x, sx - 6, sy - 1, 3, 1, '#bff3ff'); rect(x, sx + 4, sy - 1, 3, 1, '#bff3ff');
      }
      x.setTransform(1, 0, 0, 1, 0, 0);
    }
    // outline colour: the character's own, or flashing when launched fast / charging
    const fast = f.state === 'stun' && f.launched && Math.hypot(f.vx, f.vy) > PHYS.koSpeed;
    let oc = rig.outline;
    if (fast) oc = Math.floor(t * 20) % 2 ? '#ff3a30' : '#ffd24a';
    else if (f.state === 'charge') oc = Math.floor(t * 16) % 2 ? '#fff3a0' : '#ffb347';
    const sil = silhouette(cc, oc, this.cs);

    ctx.save();
    const r2 = (v) => Math.round(v * 2) / 2;
    const feetY = f.gdir > 0 ? f.y + f.h : f.y;
    ctx.translate(r2(f.cx), r2(feetY));
    if (f.gdir < 0) ctx.scale(1, -1);
    if (f.face < 0) ctx.scale(-1, 1);
    const rot = f.rot || P.spin || 0;
    if (rot) { ctx.translate(0, -7); ctx.rotate(rot); ctx.translate(0, 7); }
    if (f.squash > 0.05) ctx.scale(1 + f.squash * 0.25, 1 - f.squash * 0.25);
    for (const [dx, dy] of [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]]) ctx.drawImage(sil, -28 + dx, -35 + dy, 56, 48);
    if (f.hurtFlash > 0 && Math.floor(t * 30) % 2) ctx.drawImage(silhouette(cc, '#ffffff', this.cs), -28, -35, 56, 48);
    else ctx.drawImage(cc, -28, -35, 56, 48);
    ctx.restore();
  }

  drawNinja(ctx, f, W, t) {
    const col = COLORS[f.color];
    const fc = this.fc, x = fc.getContext('2d');
    x.clearRect(0, 0, 64, 48);
    const O = [32, 36];
    const P = poseFor(f, t);
    const J = (p) => [O[0] + p[0], O[1] + p[1]];
    const knee = (hip, foot, s) => [(hip[0] + foot[0]) / 2 + s, (hip[1] + foot[1]) / 2];
    const hip = J(P.hip), sh = J(P.sh), head = J(P.head);
    head[1] += 1;   // head sits right on the shoulders: a shorter, sturdier ninja (the hitbox doesn't change)
    const fB = J(P.fB), fF = J(P.fF), hB = J(P.hB), hF = J(P.hF);
    const hipB = [hip[0] - 1, hip[1]], hipF = [hip[0] + 1, hip[1]];   // legs a little apart
    const shB = [sh[0] - 2, sh[1] + 1], shF = [sh[0] + 2, sh[1] + 1];  // arms from the shoulders' edges
    // back limbs
    const kB = knee(hipB, fB, 1);
    pline(x, hipB[0], hipB[1], kB[0], kB[1], col.dark, 2); pline(x, kB[0], kB[1], fB[0], fB[1], col.dark, 2);
    pline(x, shB[0], shB[1], hB[0], hB[1], col.dark, 2); rect(x, hB[0] - 1, hB[1] - 1, 2, 2, '#d9a87a');
    // torso: 5 px wide, rounded shoulders, belt
    wideLine(x, sh[0], sh[1] + 1, hip[0], hip[1], 5, col.main);
    rect(x, sh[0] - 1, sh[1], 3, 1, col.main);
    rect(x, hip[0] - 2, hip[1] - 1, 5, 1, INK); rect(x, hip[0] + 1, hip[1] - 1, 1, 1, col.light);
    // head: 6 px hood with a face band and two eyes
    const hx = head[0], hy = head[1];
    rect(x, hx - 3, hy - 2, 6, 5, col.main);
    x.clearRect(hx - 3, hy - 2, 1, 1); x.clearRect(hx + 2, hy - 2, 1, 1); x.clearRect(hx - 3, hy + 2, 1, 1);
    rect(x, hx - 2, hy - 1, 5, 1, col.light);
    rect(x, hx - 1, hy, 4, 1, SKIN); rect(x, hx, hy, 1, 1, INK); rect(x, hx + 2, hy, 1, 1, INK);
    const wav = Math.round(Math.sin(t * 12 + f.id) * 1);
    rect(x, hx - 4, hy - 1 + (f.grounded ? 0 : wav), 1, 1, col.light); rect(x, hx - 5, hy + wav, 1, 1, col.light);
    // front limbs
    const kF = knee(hipF, fF, 1);
    pline(x, hipF[0], hipF[1], kF[0], kF[1], col.dark, 2); pline(x, kF[0], kF[1], fF[0], fF[1], col.dark, 2);
    rect(x, fF[0], fF[1], 3, 1, INK); rect(x, fB[0] - 2, fB[1], 3, 1, INK);
    pline(x, shF[0], shF[1], hF[0], hF[1], col.main, 2); rect(x, hF[0] - 1, hF[1] - 1, 2, 2, SKIN);
    // weapon
    if (P.weapon) drawSprite(x, P.weapon.name, hF[0], hF[1], P.weapon.angle);
    // wings when gliding
    if (f.gliding) { rect(x, sh[0] - 7, sh[1] - 2, 4, 1, '#ffffff'); rect(x, sh[0] + 4, sh[1] - 2, 4, 1, '#ffffff'); rect(x, sh[0] - 6, sh[1] - 1, 3, 1, '#bff3ff'); rect(x, sh[0] + 4, sh[1] - 1, 3, 1, '#bff3ff'); }

    // outline silhouette
    const fs = this.fs, s = fs.getContext('2d');
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, 64, 48); s.drawImage(fc, 0, 0);
    s.globalCompositeOperation = 'source-in';
    const fast = f.state === 'stun' && f.launched && Math.hypot(f.vx, f.vy) > PHYS.koSpeed;
    let oc = INK;
    if (fast) oc = Math.floor(t * 20) % 2 ? '#ff3a30' : '#ffd24a';
    else if (f.state === 'charge') oc = Math.floor(t * 16) % 2 ? '#fff3a0' : '#ffb347';
    s.fillStyle = oc; s.fillRect(0, 0, 64, 48);
    s.globalCompositeOperation = 'source-over';

    ctx.save();
    const feetY = f.gdir > 0 ? f.y + f.h : f.y;
    ctx.translate(Math.round(f.cx), Math.round(feetY));
    if (f.gdir < 0) ctx.scale(1, -1);
    if (f.face < 0) ctx.scale(-1, 1);
    const rot = f.rot || P.spin || 0;
    if (rot) { ctx.translate(0, -6); ctx.rotate(rot); ctx.translate(0, 6); }
    if (f.squash > 0.05) ctx.scale(1 + f.squash * 0.25, 1 - f.squash * 0.25);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(fs, -O[0] + dx, -O[1] + dy);
    if (f.hurtFlash > 0 && Math.floor(t * 30) % 2) {
      s.globalCompositeOperation = 'source-in'; s.fillStyle = '#ffffff'; s.fillRect(0, 0, 64, 48); s.globalCompositeOperation = 'source-over';
      ctx.drawImage(fs, -O[0], -O[1]);
    } else ctx.drawImage(fc, -O[0], -O[1]);
    ctx.restore();

  }

  // Health bar over each fighter: green = health left, red underneath, white = damage just taken (drains away)
  drawBars(c, W, dt) {
    for (const f of W.fighters) {
      if (f.dead) { this.hpShow.delete(f.id); continue; }
      const hp = Math.max(0, Math.min(1, 1 - f.pct / Math.max(1, PHYS.hpRange)));
      let shown = this.hpShow.has(f.id) ? this.hpShow.get(f.id) : hp;
      shown = hp >= shown ? hp : Math.max(hp, shown - dt * 0.5);
      this.hpShow.set(f.id, shown);
      const bw = 12, bx = Math.round(f.cx - bw / 2);
      const rig = f.char ? rigFor(f.char) : null;
      const over = rig ? Math.max(0, Math.ceil(rig.top / 2) - f.h) : 0;   // characters taller than the hitbox
      const by = f.gdir > 0 ? Math.round(f.y - 5 - over) : Math.round(f.y + f.h + 3 + over);
      rect(c, bx, by, bw, 2, '#c4282e');
      if (shown > hp) rect(c, bx, by, Math.round(bw * shown), 2, '#ffffff');
      const gw = Math.round(bw * hp);
      if (gw > 0) { rect(c, bx, by, gw, 1, '#7dff6e'); rect(c, bx, by + 1, gw, 1, '#36c43c'); }
      // charge meter above the bar
      if (f.state === 'charge') {
        const k = Math.min(1, f.chargeT / 0.9), my = f.gdir > 0 ? by - 4 : by + 4;
        rect(c, bx - 1, my, bw + 2, 2, INK); rect(c, bx - 1, my, Math.round((bw + 2) * k), 2, k >= 1 ? '#ffffff' : '#ffb347');
      }
    }
  }
}

// Draw a small preview of a level (for the lobby)
export function levelThumb(L, scale = 1) {
  const P = THEME_PAL[L.theme] || THEME_PAL.temple;
  const cv = mk(L.w * scale, L.h * scale), c = cv.getContext('2d');
  c.fillStyle = P.sky[0]; c.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const id = L.get(x, y); if (!id) continue;
    c.fillStyle = id === TL.LAVA ? P.lava[0] : TP[id].spike ? '#ddd' : id === TL.ONEWAY ? P.plank : P.base;
    c.fillRect(x * scale, y * scale, scale, scale);
  }
  return cv;
}
export { LW };
