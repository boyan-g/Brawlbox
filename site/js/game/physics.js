// Box-vs-tile movement. Boxes are { x, y, w, h } with x/y the top-left corner, in pixels.
// Moves in steps of at most 4 px so nothing tunnels through a 10 px tile.

import { T, PHYS } from './const.js';
import { TP, TL } from './tiles.js';

const EPS = 0.001;
const STEP_PX = 4;

// When several tiles are touched at once, report the most interesting one.
function priority(id) {
  const p = TP[id];
  if (p.spike) return 6;
  if (p.spring) return 5;
  if (p.bounce) return 4;
  if (p.crumble) return 3;
  if (p.conveyor || p.sticky || p.friction < 1) return 2;
  if (p.breakable) return 1;
  return 0;
}

export function moveX(L, e, dx) {
  let rem = dx;
  while (rem !== 0) {
    const step = rem > 0 ? Math.min(rem, STEP_PX) : Math.max(rem, -STEP_PX);
    e.x += step; rem -= step;
    const col = step > 0 ? Math.floor((e.x + e.w - EPS) / T) : Math.floor(e.x / T);
    const r0 = Math.floor(e.y / T), r1 = Math.floor((e.y + e.h - EPS) / T);
    let hit = null;
    for (let r = r0; r <= r1; r++) {
      const id = L.get(col, r);
      if (TP[id].solid && (!hit || priority(id) > priority(hit.id))) hit = { dir: Math.sign(step), tx: col, ty: r, id };
    }
    if (hit) {
      e.x = step > 0 ? col * T - e.w : (col + 1) * T;
      return hit;
    }
  }
  return null;
}

// drop: ignore one-way platforms (dropping through). movers: moving one-way platforms.
export function moveY(L, e, dy, drop, movers) {
  let rem = dy;
  while (rem !== 0) {
    const step = rem > 0 ? Math.min(rem, STEP_PX) : Math.max(rem, -STEP_PX);
    const prevBottom = e.y + e.h;
    e.y += step; rem -= step;
    const row = step > 0 ? Math.floor((e.y + e.h - EPS) / T) : Math.floor(e.y / T);
    const c0 = Math.floor(e.x / T), c1 = Math.floor((e.x + e.w - EPS) / T);
    let hit = null;
    for (let c = c0; c <= c1; c++) {
      const id = L.get(c, row), p = TP[id];
      const blocks = p.solid || (p.oneway && step > 0 && !drop && prevBottom <= row * T + EPS);
      if (blocks && (!hit || priority(id) > priority(hit.id))) hit = { dir: Math.sign(step), tx: c, ty: row, id };
    }
    if (hit) {
      e.y = step > 0 ? row * T - e.h : (row + 1) * T;
      return hit;
    }
    if (step > 0 && movers && !drop) {
      for (const m of movers) {
        if (prevBottom <= m.y + EPS && e.y + e.h >= m.y && e.x + e.w > m.x && e.x < m.x + m.w) {
          e.y = m.y - e.h;
          return { dir: 1, mover: m, id: TL.ONEWAY, tx: -1, ty: -1 };
        }
      }
    }
  }
  return null;
}

// Is any part of the box inside a tile that matches pred(props, id)?
export function overlapTiles(L, x, y, w, h, pred) {
  const c0 = Math.floor(x / T), c1 = Math.floor((x + w - EPS) / T);
  const r0 = Math.floor(y / T), r1 = Math.floor((y + h - EPS) / T);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const id = L.get(c, r);
      if (pred(TP[id], id)) return { tx: c, ty: r, id };
    }
  return null;
}

export function eachTile(L, x, y, w, h, fn) {
  const c0 = Math.floor(x / T), c1 = Math.floor((x + w - EPS) / T);
  const r0 = Math.floor(y / T), r1 = Math.floor((y + h - EPS) / T);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(c, r, L.get(c, r));
}

export const embedded = (L, e) => !!overlapTiles(L, e.x, e.y, e.w, e.h, p => p.solid);

// Which side wall is the box touching (-1 left, 1 right, 0 none)? Ignores floor/ceiling contact.
export function wallContact(L, e, prefer) {
  const r0 = Math.floor((e.y + 2) / T), r1 = Math.floor((e.y + e.h - 3) / T);
  const side = (col) => {
    for (let r = r0; r <= r1; r++) { const p = TP[L.get(col, r)]; if (p.solid && !p.spike) return true; }
    return false;
  };
  const left = side(Math.floor((e.x - 0.5) / T));
  const right = side(Math.floor((e.x + e.w + 0.5) / T));
  if (left && right) return prefer || 1;
  return left ? -1 : right ? 1 : 0;
}

export const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
// The box a fighter gets hit in: the body, scaled by PHYS.hurtSize around its centre.
export const hurtBox = (f) => {
  const s = PHYS.hurtSize;
  if (s === 1) return f;
  const w = f.w * s, h = f.h * s;
  return { x: f.x + (f.w - w) / 2, y: f.y + (f.h - h) / 2, w, h };
};
export const approach = (v, target, amount) => v < target ? Math.min(v + amount, target) : Math.max(v - amount, target);
