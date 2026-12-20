// CPU fighter. Produces the same input objects a phone does, so it plays by the same rules.
// Uses the nav graph to get around and simple heuristics to fight.

import { T, PHYS } from './const.js';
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

// Difficulty profiles. Ranges [min, max] are picked at random each time.
//   think     seconds between route re-plans        react   seconds between fight decisions (0 = every frame)
//   aggro     chance to take an opening              attackCD pause after an attack
//   dodge     chance to dash away from an attack     tech / di  chance to tech a launch / drift out of it
//   heavy / grab / dashIn  how often those get used  speed   walking stick strength (jumps are always full speed)
//   idle      chance to stop and stand for a moment  itemRange how far it goes for a weapon
//   mistake   chance to swing from too far away
export const BOT_LEVELS = {
  easy: {
    name: 'Easy', think: [0.35, 0.6], react: [0.3, 0.5], aggro: 0.5, attackCD: [0.6, 1.0],
    dodge: 0, tech: 0.03, di: 0.15, heavy: 0.08, grab: 0.03, dashIn: 0, rangedCD: [1.2, 2.0],
    speed: 0.62, idle: 0.2, itemRange: 80, mistake: 0.25,
  },
  normal: {
    name: 'Normal', think: [0.22, 0.38], react: [0.14, 0.24], aggro: 0.75, attackCD: [0.35, 0.6],
    dodge: 0.12, tech: 0.15, di: 0.4, heavy: 0.2, grab: 0.08, dashIn: 0.04, rangedCD: [0.8, 1.2],
    speed: 1, idle: 0.05, itemRange: 120, mistake: 0.1,
  },
  hard: {
    name: 'Hard', think: [0.14, 0.26], react: [0, 0], aggro: 1, attackCD: [0.19, 0.41],
    dodge: 0.16, tech: 0.31, di: 0.62, heavy: 0.3, grab: 0.12, dashIn: 0.019, rangedCD: [0.45, 0.63],
    speed: 1, idle: 0, itemRange: 150, mistake: 0,
  },
};
export const BOT_LEVEL_KEYS = Object.keys(BOT_LEVELS);
const rnd = ([a, b]) => a + Math.random() * (b - a);

export class Bot {
  constructor(id, level = 'normal') {
    this.id = id; this.setLevel(level);
    this.reactT = 0; this.idleT = 0;
    this.hold = { jump: 0, attack: 0, heavy: 0, dash: 0, item: 0 };
    this.prev = { jump: false, attack: false, heavy: false, dash: false, item: false };
    this.thinkT = 0; this.path = null; this.pathI = 0; this.goal = null; this.targetId = null;
    this.stuckT = 0; this.lastX = 0; this.lastY = 0; this.wander = 0; this.attackCD = 0; this.moveX = 0; this.moveY = 0;
  }

  setLevel(level) { this.level = BOT_LEVELS[level] ? level : 'normal'; this.P = BOT_LEVELS[this.level]; }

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
    const P = this.P;
    this.attackCD -= dt;

    // ---- launched: drift and try to tech
    if (f.state === 'stun') {
      if (this.diRoll === undefined) this.diRoll = Math.random() < P.di;
      this.moveX = this.diRoll ? -Math.sign(f.vx) : 0;
      // one tech attempt per launch, when a surface is close
      if (f.launched && !this.techTried) {
        const ahead = 22;
        const tx = Math.floor((f.cx + Math.sign(f.vx) * ahead) / T), ty = Math.floor((f.cy + Math.sign(f.vy) * ahead * 0.6) / T);
        if (TP[W.level.get(tx, Math.floor(f.cy / T))].solid || TP[W.level.get(Math.floor(f.cx / T), ty)].solid) {
          this.techTried = true;
          if (Math.random() < P.tech) this.press('jump');
        }
      }
      return;
    }
    this.techTried = false; this.diRoll = undefined;

    // ---- choose what to do
    if (this.navGen !== W._navGen) { this.navGen = W._navGen; this.thinkT = 0; }
    this.thinkT -= dt;
    if (this.thinkT <= 0) {
      this.thinkT = rnd(P.think);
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

    // ---- fight (decisions come at the difficulty's reaction speed)
    if (f.state === 'attack') return;              // let the attack play out
    if (t && !t.dead) {
      if (f.state === 'charge') { this.charge(f, t); return; }
      this.reactT -= dt;
      if (this.reactT <= 0) {
        this.reactT = rnd(P.react);
        if (this.fight(W, f, t)) return;
      }
    } else if (f.state === 'charge') { this.hold.heavy = 0; return; }

    // ---- move along the path
    if (this.idleT > 0) { this.idleT -= dt; return; }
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
      let bi = null, bd = this.P.itemRange;
      for (const it of W.items) {
        if (ITEMS[it.type].kind === 'power' && !(it.type === 'heart' && f.pct > 40)) continue;
        const d = Math.hypot(it.x - f.cx, it.y - f.cy);
        if (d < bd) { bd = d; bi = it; }
      }
      if (bi) { gx = bi.x + 4; gy = bi.y + bi.h; }
    }
    this.goal = { x: gx, y: gy };
    if (this.P.idle && Math.random() < this.P.idle) this.idleT = 0.4 + Math.random() * 0.6;
    const from = nearestNode(nav, f.cx, f.y + f.h + 2);
    const to = nearestNode(nav, gx, gy + 2);
    if (from >= 0 && to >= 0) { this.path = findPath(nav, from, to); this.pathI = 1; }
  }

  fight(W, f, t) {
    const w = f.weapon && ITEMS[f.weapon.type];
    const dx = t.cx - f.cx, dy = t.cy - f.cy, adx = Math.abs(dx);
    const P = this.P;
    if (t.invulnT > 0.2) return false;

    // dodge an attack that's about to land
    if (t.state === 'attack' && t.atk && t.atk.t < t.atk.def.start && adx < 26 && Math.abs(dy) < 18 && Math.random() < P.dodge) {
      this.moveX = -Math.sign(dx); this.moveY = -0.6; this.press('dash');
      return true;
    }
    if (f.state !== 'free') return true;
    if (Math.random() > P.aggro) return false;     // hesitates this time

    if (w && w.kind === 'ranged') {
      if (Math.abs(dy) < 10 && adx < 200 && adx > 20 && this.attackCD <= 0) {
        this.moveX = Math.sign(dx) * 0.5;
        if (f.weapon.type === 'bow' && Math.random() < 0.3) this.press('heavy', 0.4); else this.press('attack');
        this.attackCD = rnd(P.rangedCD);
        return true;
      }
      if (f.weapon.type === 'bombs' && adx < 90 && Math.abs(dy) < 40 && this.attackCD <= 0) {
        this.moveX = Math.sign(dx); this.press('attack'); this.attackCD = rnd(P.rangedCD) + 0.3; return true;
      }
      if (adx < 22 && Math.abs(dy) < 14 && Math.random() < 0.2) { this.moveX = Math.sign(dx); this.press('item'); return true; }
      return false;
    }

    const reach = ((w ? (f.weapon.type === 'spear' ? 30 : 22) : 15) * PHYS.atkSize + 4 * (PHYS.hurtSize - 1)) * (Math.random() < P.mistake ? 1.7 : 1);
    if (this.attackCD > 0) return false;
    if (adx < reach && Math.abs(dy) < 14) {
      this.attackCD = rnd(P.attackCD);
      if (t.pct > 80 && Math.random() < P.heavy) { this.moveX = Math.sign(dx); this.press('heavy', 0.25 + Math.random() * 0.3); return true; }
      if (!w && adx < 12 && Math.random() < P.grab) { this.moveX = Math.sign(dx); this.press('item'); return true; }
      this.moveX = adx > 7 || Math.random() < 0.5 ? Math.sign(dx) : 0;
      if (!f.grounded && dy > 6) this.moveY = 1;
      this.press('attack');
      return true;
    }
    if (adx < reach && dy < -12 && dy > -38) {
      this.attackCD = rnd(P.attackCD) + 0.05;
      if (f.grounded && dy < -18) this.press('jump', 0.12);
      else { this.moveY = -1; this.press('attack'); }
      return true;
    }
    if (!f.grounded && dy > 8 && dy < 40 && adx < 12) { this.moveY = 1; this.press('attack'); this.attackCD = rnd(P.attackCD); return true; }
    // close the gap with a dash sometimes
    if (adx > 40 && adx < 110 && Math.abs(dy) < 12 && f.grounded && Math.random() < P.dashIn) { this.moveX = Math.sign(dx); this.press('dash'); return true; }
    return false;
  }

  // holding a heavy charge: release when in range
  charge(f, t) {
    const dx = t.cx - f.cx;
    this.moveX = Math.sign(dx) * 0.9;
    if (Math.abs(dx) < 24 || f.chargeT > 0.6) this.hold.heavy = 0; else this.hold.heavy = 0.05;
  }

  navigate(W, f, nav) {
    const goal = this.goal;
    if (!goal) return;
    if (!this.path || this.pathI >= this.path.length) {
      // no path or arrived: approach directly
      const dx = goal.x - f.cx;
      this.moveX = Math.abs(dx) > 4 ? Math.sign(dx) * (f.grounded ? this.P.speed : 1) : 0;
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
    const walking = f.grounded && (type === 'walk' || type === 'drop') && !this.atEdge(W, f, Math.sign(dx));
    this.moveX = Math.abs(dx) > 2 ? Math.sign(dx) * (walking ? this.P.speed : 1) : 0;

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
    const x = Math.floor((f.cx + Math.sign(this.moveX) * 9) / T);
    for (let y = Math.floor((f.y + f.h) / T); y <= Math.floor((f.y + f.h) / T) + 3; y++) {
      const p = TP[W.level.get(x, y)];
      if (p.lava || p.spike === 'u') { this.press('jump', 0.3); return; }
      if (p.solid) return;
    }
  }
}
