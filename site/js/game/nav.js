// Navigation graph over "standable" cells: where a fighter can stand, and which of those it can
// reach from each other with walking, jumping (single + double), springs and drops.
// The model is deliberately cautious (no wall jumps, no dashes), so a level that passes here
// is always playable. Used by the generator (validation) and by CPU bots (pathing).

import { TP } from './tiles.js';

const solid = (L, x, y) => TP[L.get(x, y)].solid;
const blocked = (L, x, y) => { const p = TP[L.get(x, y)]; return p.solid || p.lava; };
// columns from a to b inclusive
function cols(a, b) { const out = [], s = b >= a ? 1 : -1; for (let c = a; ; c += s) { out.push(c); if (c === b) break; } return out; }

export function isStandable(L, x, y) {
  if (y < 3 || x < 0 || x >= L.w || y >= L.h) return false;
  const p = TP[L.get(x, y)];
  if (!(p.solid || p.oneway)) return false;
  if (p.spike === 'u') return false;
  return !blocked(L, x, y - 1) && !blocked(L, x, y - 2);
}

// Up/down reach tables (tiles). dyUp = rows the target is above the source.
function maxDxUp(dyUp, spring) {
  if (spring) return dyUp <= 15 ? 5 : -1;
  if (dyUp <= 2) return 7;
  if (dyUp <= 4) return 6;
  if (dyUp <= 6) return 4;
  if (dyUp <= 7) return 3;
  return -1;
}

// Rise in column x from row y-1 up to row top, then travel along rows top/top+1 to column tx.
function pathUp(L, x, y, tx, ty) {
  const top = ty - 2;
  for (let r = y - 1; r >= top; r--) if (solid(L, x, r)) return false;
  for (const c of cols(x, tx)) if (solid(L, c, top) || solid(L, c, top + 1)) return false;
  return true;
}
// Travel along rows y-1/y-2 to column tx, then rise in column tx to the target (through one-ways only).
function pathAcrossThenUp(L, x, y, tx, ty) {
  for (const c of cols(x, tx)) if (solid(L, c, y - 1) || solid(L, c, y - 2)) return false;
  for (let r = y - 1; r >= ty - 2; r--) {
    if (r === ty) { if (solid(L, tx, r)) return false; continue; }
    if (solid(L, tx, r)) return false;
  }
  return true;
}
// Walk/drop: travel along rows y-1/y-2 to column tx, then fall in column tx down to the target.
// Falling stops on the first floor, so it must be the target.
function pathDown(L, x, y, tx, ty, throughOwn) {
  if (!throughOwn) for (const c of cols(x, tx)) if (blocked(L, c, y - 1) || blocked(L, c, y - 2)) return false;
  const startRow = throughOwn && tx === x ? y : y - 1;
  for (let r = startRow; r < ty; r++) {
    const p = TP[L.get(tx, r)];
    if (p.solid || p.lava) return false;
    if (p.oneway && !(throughOwn && r === y)) return false;   // would land on it first
  }
  return true;
}
// Same-height hop over a gap
function pathHop(L, x, y, tx) {
  for (const c of cols(x, tx)) if (solid(L, c, y - 1) || solid(L, c, y - 2) || solid(L, c, y - 3)) return false;
  return true;
}

export function buildNav(L) {
  const w = L.w, h = L.h;
  const index = new Int32Array(w * h).fill(-1);
  const nodes = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (isStandable(L, x, y)) { index[y * w + x] = nodes.length; nodes.push({ x, y, id: nodes.length, edges: [] }); }
  }
  for (const n of nodes) {
    const { x, y } = n;
    const p = TP[L.get(x, y)];
    const spring = p.spring, bounce = p.bounce, oneway = p.oneway;
    for (let ty = Math.max(1, y - 16); ty <= Math.min(h - 1, y + 20); ty++) {
      for (let tx = Math.max(0, x - 10); tx <= Math.min(w - 1, x + 10); tx++) {
        const j = index[ty * w + tx];
        if (j < 0 || j === n.id) continue;
        const dx = tx - x, adx = Math.abs(dx), dyUp = y - ty;
        let type = null;
        if (dyUp === 0) {
          if (adx === 1) type = 'walk';
          else if (adx <= 6 && pathHop(L, x, y, tx)) type = 'hop';
        } else if (dyUp > 0) {
          const lim = maxDxUp(dyUp, spring || (bounce && dyUp <= 8));
          if (lim >= 0 && adx <= lim && (pathUp(L, x, y, tx, ty) || pathAcrossThenUp(L, x, y, tx, ty))) type = spring ? 'spring' : 'jump';
        } else {
          const drop = -dyUp;
          if (adx <= Math.min(10, 3 + Math.floor(drop * 0.7))) {
            if (pathDown(L, x, y, tx, ty, false)) type = 'drop';
            else if (oneway && adx <= 2 && pathDown(L, x, y, tx, ty, true)) type = 'through';
          }
        }
        if (type) n.edges.push({ to: j, type, cost: type === 'walk' ? 1 : type === 'drop' || type === 'through' ? 1.5 + drop0(dyUp) : 2 + adx * 0.3 + Math.max(0, dyUp) * 0.4 });
      }
    }
  }
  return { nodes, index, w, h };
}
const drop0 = (dyUp) => (dyUp < 0 ? -dyUp * 0.1 : 0);

export function reachable(nav, start, reverse = false) {
  const seen = new Uint8Array(nav.nodes.length);
  if (start < 0) return seen;
  let adj = nav.nodes.map(n => n.edges.map(e => e.to));
  if (reverse) {
    const r = nav.nodes.map(() => []);
    nav.nodes.forEach(n => n.edges.forEach(e => r[e.to].push(n.id)));
    adj = r;
  }
  const q = [start]; seen[start] = 1;
  while (q.length) { const a = q.pop(); for (const b of adj[a]) if (!seen[b]) { seen[b] = 1; q.push(b); } }
  return seen;
}

export function nodeAt(nav, x, y) {
  if (x < 0 || y < 0 || x >= nav.w || y >= nav.h) return -1;
  return nav.index[y * nav.w + x];
}

// Nearest node to a pixel position (searching down first: the floor under someone)
export function nearestNode(nav, px, py, T = 10) {
  const tx = Math.floor(px / T), ty = Math.floor(py / T);
  for (let dy = 0; dy <= 6; dy++) {
    for (const dx of [0, -1, 1]) {
      const j = nodeAt(nav, tx + dx, ty + dy);
      if (j >= 0) return j;
    }
  }
  let best = -1, bd = 1e9;
  for (const n of nav.nodes) {
    const d = Math.abs(n.x - tx) + Math.abs(n.y - ty) * 1.5;
    if (d < bd) { bd = d; best = n.id; }
  }
  return best;
}

// Dijkstra (small graphs, simple array queue)
export function findPath(nav, from, to) {
  if (from < 0 || to < 0) return null;
  if (from === to) return [from];
  const N = nav.nodes.length;
  const dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const open = [from]; dist[from] = 0;
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[bi]]) bi = i;
    const a = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (a === to) break;
    for (const e of nav.nodes[a].edges) {
      const nd = dist[a] + e.cost;
      if (nd < dist[e.to]) { if (dist[e.to] === Infinity) open.push(e.to); dist[e.to] = nd; prev[e.to] = a; }
    }
  }
  if (prev[to] < 0) return null;
  const path = [to];
  for (let c = to; prev[c] >= 0; c = prev[c]) path.push(prev[c]);
  return path.reverse();
}
