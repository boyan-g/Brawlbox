// CPU fighter. Produces the same input objects a phone does, so it plays by the same rules.
// Uses the nav graph to get around and simple heuristics to fight.

import { T } from './const.js';
import { TP } from './tiles.js';
import { buildNav, nearestNode, findPath } from './nav.js';
import { ITEMS } from './moves.js';
import { BTN } from './const.js';

// Nav graph of the live level (crumbled bridges and broken blocks change it), rebuilt at most twice a second
export function navFor(world) {
  const v = world.level.version;
  if (!world._nav || (world._navV !== v && world.time - (world._navT || 0) > 0.5)) {
    world._nav = buildNav(world.level); world._navV = v; world._navT = world.time;
    world._navGen = (world._navGen || 0) + 1;
  }
  return world._nav;
}

export class Bot {
  constructor(id, skill = 0.6) {
    this.id = id; this.skill = skill;
    this.hold = { jump: 0, attack: 0, heavy: 0, dash: 0, item: 0 };
    this.prev = { jump: false, attack: false, heavy: false, dash: false, item: false };
    this.thinkT = 0; this.path = null; this.pathI = 0; this.goal = null; this.targetId = null;
    this.stuckT = 0; this.lastX = 0; this.lastY = 0; this.wander = 0; this.attackCD = 0; this.moveX = 0; this.moveY = 0;
  }

  press(b, dur = 1 / 60) { if (this.hold[b] <= 0 && !this.prev[b]) this.hold[b] = dur; }

  input(W, dt) {
    const f = W.get(this.id);
    this.moveX = 0; this.moveY = 0;
    if (f && !f.dead && !W.locked) this.decide(W, f, dt);
    const out = { x: this.moveX, y: this.moveY };
    for (const b of BTN) {
      const held = this.hold[b] > 0;
      out[b] = held; out[b + 'P'] = held && !this.prev[b]; out[b + 'R'] = !held && this.prev[b];
      this.prev[b] = held; this.hold[b] -= dt;
    }
    return out;
  }

  decide(W, f, dt) {
    const nav = navFor(W);
    const sk = this.skill;
    this.attackCD -= dt;

    // ---- launched: drift and try to tech
    if (f.state === 'stun') {
      this.moveX = -Math.sign(f.vx) * (Math.random() < sk ? 1 : 0);
      // one tech attempt per launch, when a surface is close
      if (f.launched && !this.techTried) {
        const ahead = 22;
        const tx = Math.floor((f.cx + Math.sign(f.vx) * ahead) / T), ty = Math.floor((f.cy + Math.sign(f.vy) * ahead * 0.6) / T);
        if (TP[W.level.get(tx, Math.floor(f.cy / T))].solid || TP[W.level.get(Math.floor(f.cx / T), ty)].solid) {
          this.techTried = true;
          if (Math.random() < sk * 0.5) this.press('jump');
        }
      }
      return;
    }
    this.techTried = false;

    // ---- choose what to do
    if (this.navGen !== W._navGen) { this.navGen = W._navGen; this.thinkT = 0; }
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = 0.1 + (1 - sk) * 0.22 + Math.random() * 0.08;
      this.think(W, f, nav);
    }
    const t = this.targetId != null ? W.get(this.targetId) : null;

    // ---- stuck? do something random
    const moved = Math.abs(f.x - this.lastX) + Math.abs(f.y - this.lastY);
    this.lastX = f.x; this.lastY = f.y;
    if (moved < 0.3 && this.goal) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.stuckT > 0.8) {
      this.stuckT = 0; this.wander = 0.6; this.wanderDir = Math.random() < 0.5 ? -1 : 1;
      this.press('jump', 0.3);
      this.path = null;
    }
    if (this.wander > 0) {
      this.wander -= dt;
      this.moveX = this.wanderDir;
      if (!f.grounded && f.vy > -20 && f.airJumps > 0) this.press('jump', 0.25);
      return;
    }

    // ---- fight
    if (t && !t.dead && this.fight(W, f, t)) return;

    // ---- move along the path
    this.navigate(W, f, nav);
    this.avoidHazards(W, f);
  }

  think(W, f, nav) {
    // target: closest opponent, preferring ones with high damage
    let best = null, bs = 1e9;
    for (const o of W.fighters) {
      if (o === f || o.dead || o.invulnT > 0.8) continue;
      const s = Math.hypot(o.cx - f.cx, (o.cy - f.cy) * 1.4) - o.pct * 0.25;
      if (s < bs) { bs = s; best = o; }
    }
    this.targetId = best ? best.id : null;
    let gx = best ? best.cx : f.cx, gy = best ? best.y + best.h : f.y + f.h;
    // go for weapons when empty-handed
    if (!f.weapon) {
      let bi = null, bd = 150;
      for (const it of W.items) {
        if (ITEMS[it.type].kind === 'power' && !(it.type === 'heart' && f.pct > 40)) continue;
        const d = Math.hypot(it.x - f.cx, it.y - f.cy);
        if (d < bd) { bd = d; bi = it; }
      }
      if (bi) { gx = bi.x + 4; gy = bi.y + bi.h; }
    }
    this.goal = { x: gx, y: gy };
    const from = nearestNode(nav, f.cx, f.y + f.h + 2);
    const to = nearestNode(nav, gx, gy + 2);
    if (from >= 0 && to >= 0) { this.path = findPath(nav, from, to); this.pathI = 1; }
  }

  fight(W, f, t) {
    const w = f.weapon && ITEMS[f.weapon.type];
    const dx = t.cx - f.cx, dy = t.cy - f.cy, adx = Math.abs(dx);
    const sk = this.skill;
    if (t.invulnT > 0.2) return false;

    // dodge an attack that's about to land
    if (t.state === 'attack' && t.atk && t.atk.t < t.atk.def.start && adx < 26 && Math.abs(dy) < 18 && Math.random() < sk * 0.25) {
      this.moveX = -Math.sign(dx); this.moveY = -0.6; this.press('dash');
      return true;
    }
    if (f.state !== 'free' && f.state !== 'charge') return true;

    // holding a heavy charge: release when in range
    if (f.state === 'charge') {
      this.moveX = Math.sign(dx) * 0.9;
      if (adx < 24 || f.chargeT > 0.6) this.hold.heavy = 0; else this.hold.heavy = 0.05;
      return true;
    }

    if (w && w.kind === 'ranged') {
      if (Math.abs(dy) < 10 && adx < 200 && adx > 20 && this.attackCD <= 0) {
        this.moveX = Math.sign(dx) * 0.5;
        if (f.weapon.type === 'bow' && Math.random() < 0.3) this.press('heavy', 0.4); else this.press('attack');
        this.attackCD = 0.35 + (1 - sk) * 0.5;
        return true;
      }
      if (f.weapon.type === 'bombs' && adx < 90 && Math.abs(dy) < 40 && this.attackCD <= 0) {
        this.moveX = Math.sign(dx); this.press('attack'); this.attackCD = 0.8; return true;
      }
      if (adx < 22 && Math.abs(dy) < 14 && Math.random() < 0.2) { this.moveX = Math.sign(dx); this.press('item'); return true; }
      return false;
    }

    const reach = w ? (f.weapon.type === 'spear' ? 30 : 22) : 15;
    if (this.attackCD > 0) return false;
    if (adx < reach && Math.abs(dy) < 14) {
      this.attackCD = 0.12 + (1 - sk) * 0.35 + Math.random() * 0.1;
      if (t.pct > 80 && Math.random() < 0.3) { this.moveX = Math.sign(dx); this.press('heavy', 0.25 + Math.random() * 0.3); return true; }
      if (!w && adx < 12 && Math.random() < 0.12) { this.moveX = Math.sign(dx); this.press('item'); return true; }
      this.moveX = adx > 7 || Math.random() < 0.5 ? Math.sign(dx) : 0;
      if (!f.grounded && dy > 6) this.moveY = 1;
      this.press('attack');
      return true;
    }
    if (adx < reach && dy < -12 && dy > -38) {
      this.attackCD = 0.2 + (1 - sk) * 0.3;
      if (f.grounded && dy < -18) this.press('jump', 0.12);
      else { this.moveY = -1; this.press('attack'); }
      return true;
    }
    if (!f.grounded && dy > 8 && dy < 40 && adx < 12) { this.moveY = 1; this.press('attack'); this.attackCD = 0.25; return true; }
    // close the gap with a dash sometimes
    if (adx > 40 && adx < 110 && Math.abs(dy) < 12 && f.grounded && Math.random() < sk * 0.03) { this.moveX = Math.sign(dx); this.press('dash'); return true; }
    return false;
  }

  navigate(W, f, nav) {
    const goal = this.goal;
    if (!goal) return;
    if (!this.path || this.pathI >= this.path.length) {
      // no path or arrived: approach directly
      const dx = goal.x - f.cx;
      this.moveX = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
      if (goal.y < f.y - 12 && f.grounded) this.press('jump', 0.3);
      else if (goal.y < f.y - 12 && f.vy > -30 && f.airJumps > 0) this.press('jump', 0.25);
      return;
    }
    if (f.grounded) {
      const cur = nearestNode(nav, f.cx, f.y + f.h + 2);
      const k = this.path.indexOf(cur, this.pathI - 1);
      if (k >= 0) this.pathI = k + 1;
      if (this.pathI >= this.path.length) return;
    }
    const prevId = this.path[this.pathI - 1], nextId = this.path[this.pathI];
    const n = nav.nodes[nextId];
    const edge = nav.nodes[prevId] ? nav.nodes[prevId].edges.find(e => e.to === nextId) : null;
    const type = edge ? edge.type : 'walk';
    const tx = n.x * T + 5, ty = n.y * T;
    const dx = tx - f.cx, feet = f.gdir > 0 ? f.y + f.h : f.y, rise = feet - ty;
    this.moveX = Math.abs(dx) > 2 ? Math.sign(dx) : 0;

    if (type === 'through') { this.moveY = 1; if (f.grounded) this.press('jump'); return; }
    if (type === 'drop') return;
    if (type === 'spring') {
      const here = W.level.get(Math.floor(f.cx / T), Math.floor((f.y + f.h + 2) / T));
      if (f.grounded && TP[here].spring) this.press('jump', 0.1);
      return;
    }
    if (type === 'jump' || type === 'hop' || rise > 6) {
      if (f.grounded) {
        const need = type === 'hop' ? 40 : 14 + Math.max(0, 50 - rise);
        if (Math.abs(dx) < need || this.atEdge(W, f, Math.sign(dx))) this.press('jump', rise > 30 ? 0.35 : 0.22);
        else if (Math.abs(dx) < 4) this.press('jump', 0.35);
      } else if (f.vy > -50 && rise > 4 && f.airJumps > 0) this.press('jump', 0.3);
    }
  }

  atEdge(W, f, dir) {
    if (!dir) return false;
    const x = Math.floor((f.cx + dir * 7) / T), y = Math.floor((f.y + f.h + 2) / T);
    const p = TP[W.level.get(x, y)];
    return !(p.solid || p.oneway);
  }

  avoidHazards(W, f) {
    if (!f.grounded) return;
    // standing on a crumbling block over a hazard: get off it
    const under = W.level.get(Math.floor(f.cx / T), Math.floor((f.y + f.h + 2) / T));
    if (TP[under].crumble) {
      for (let y = Math.floor((f.y + f.h) / T) + 1; y <= Math.floor((f.y + f.h) / T) + 5; y++) {
        const p = TP[W.level.get(Math.floor(f.cx / T), y)];
        if (p.lava || p.spike === 'u') { if (!this.moveX) this.moveX = f.face; this.press('jump', 0.3); return; }
        if (p.solid && !p.crumble) break;
      }
    }
    if (!this.moveX) return;
    const x = Math.floor((f.cx + this.moveX * 9) / T);
    for (let y = Math.floor((f.y + f.h) / T); y <= Math.floor((f.y + f.h) / T) + 3; y++) {
      const p = TP[W.level.get(x, y)];
      if (p.lava || p.spike === 'u') { this.press('jump', 0.3); return; }
      if (p.solid) return;
    }
  }
}
