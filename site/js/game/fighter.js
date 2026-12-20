// A fighter: movement (Ori/Silksong-style), attacks, dashes, weapons.
// The World owns fighters and calls updateFighter() once per 1/60 s step.

import { PHYS, T } from './const.js';
import { TP, SPIKE_DIR } from './tiles.js';
import { moveX, moveY, wallContact, approach, eachTile } from './physics.js';
import { UNARMED, ITEMS, pickMove } from './moves.js';

export const NO_INPUT = Object.freeze({
  x: 0, y: 0,
  jump: false, attack: false, heavy: false, dash: false, item: false,
  jumpP: false, attackP: false, heavyP: false, dashP: false, itemP: false,
  jumpR: false, attackR: false, heavyR: false, dashR: false, itemR: false,
});

export class Fighter {
  constructor(id, colorIdx, name) {
    this.id = id; this.color = colorIdx; this.name = name;
    this.x = 0; this.y = 0; this.w = 8; this.h = 13; this.vx = 0; this.vy = 0;
    this.face = 1; this.gdir = 1;
    this.pct = 0; this.stocks = 3; this.dead = false; this.respawnT = 0; this.invulnT = 0;
    this.grounded = false; this.groundId = 0; this.onMover = null;
    this.coyoteT = 0; this.bufT = 0; this.airJumps = PHYS.airJumps; this.dashes = 1;
    this.dashT = 0; this.dashCD = 0; this.dashVX = 0; this.dashVY = 0; this.dive = false;
    this.wallDir = 0; this.lastWallDir = 0; this.wallT = 0; this.wallLockT = 0; this.wallJumpDir = 0;
    this.jumpHeld = false; this.dropT = 0; this.sliding = false; this.gliding = false;
    this.state = 'free'; this.atk = null; this.chargeT = 0;
    this.stunT = 0; this.launched = false; this.launchSpeed = 0; this.techT = 0; this.techLock = 0; this.spikeT = 0;
    this.weapon = null; this.feather = 0; this.pickCD = 0; this.portalCD = 0;
    this.lastHitBy = null; this.lastHitT = -99;
    this.kos = 0; this.falls = 0; this.dmgDealt = 0;
    this.animT = 0; this.squash = 0; this.hurtFlash = 0; this.rot = 0;
    this.inp = NO_INPUT;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  get moves() { return this.weapon ? (ITEMS[this.weapon.type].moves || UNARMED) : UNARMED; }
}

// 8-way aim from the stick; neutral = facing direction.
export function aim8(inp, face) {
  const m = Math.hypot(inp.x, inp.y);
  if (m < 0.35) return [face, 0];
  const a = Math.round(Math.atan2(inp.y, inp.x) / (Math.PI / 4)) * (Math.PI / 4);
  const x = Math.abs(Math.cos(a)) < 1e-6 ? 0 : Math.cos(a), y = Math.abs(Math.sin(a)) < 1e-6 ? 0 : Math.sin(a);
  return [x, y];
}

function stickDir(inp, iy) {
  const ax = Math.abs(inp.x), ay = Math.abs(inp.y);
  if (ay > 0.45 && ay >= ax * 0.8) return iy < 0 ? 'up' : 'down';
  if (ax > 0.4) return 'side';
  return 'neutral';
}

export function updateFighter(W, f, inp, dt) {
  if (f.dead) return;
  const L = W.level;
  f.inp = inp;
  f.animT += dt;
  f.invulnT = Math.max(0, f.invulnT - dt);
  f.dashCD -= dt; f.wallLockT -= dt; f.dropT -= dt; f.pickCD -= dt; f.portalCD -= dt;
  f.spikeT -= dt; f.techLock -= dt; f.techT -= dt; f.hurtFlash -= dt;
  f.squash *= Math.pow(0.85, dt * 60);
  if (f.feather > 0) f.feather -= dt;

  // Gravity zones
  const zf = W.zoneFor(f);
  if (zf.gdir !== f.gdir) {
    f.gdir = zf.gdir; f.grounded = false; f.onMover = null; f.coyoteT = 0;
    W.emit('flip', { x: f.cx, y: f.cy, id: f.id });
  }
  const gd = f.gdir;
  const iy = inp.y * gd;   // stick y relative to gravity (+ = toward the floor)

  // ---- actions
  if (f.state === 'stun') {
    // Tech: press jump or dash just before hitting a surface. Mashing doesn't work (lockout).
    if ((inp.jumpP || inp.dashP) && f.techLock <= 0) { f.techT = PHYS.techWindow; f.techLock = Math.max(0.6, PHYS.techWindow + 0.3); }
  } else {
    if (inp.jumpP) f.bufT = PHYS.buffer; else f.bufT -= dt;
    combatInput(W, f, inp, iy, dt);
  }
  if (f.state === 'attack') updateAttack(W, f, inp, dt);

  const ground = f.grounded ? TP[f.groundId] : null;
  const stunned = f.state === 'stun';

  // ---- horizontal
  if (f.dashT > 0) {
    f.dashT -= dt;
    f.vx = f.dashVX; f.vy = f.dashVY;
    if (f.dashT <= 0) { f.vx *= 0.6; if (f.dashVY * gd < 0) f.vy *= 0.45; }
  } else if (stunned) {
    f.vx += inp.x * 240 * dt;   // a little drift influence while launched
    f.vx = approach(f.vx, 0, (f.launched ? PHYS.launchDecay : f.grounded ? 900 : 200) * dt);
  } else {
    let target = Math.abs(inp.x) > 0.7 ? Math.sign(inp.x) * PHYS.run : Math.abs(inp.x) > 0.25 ? inp.x * PHYS.run : 0;
    if (ground && ground.sticky) target *= 0.5;
    if (f.state === 'charge') target = f.grounded ? 0 : target * 0.4;
    if (f.state === 'attack') {
      if (f.grounded) {
        // keep moving a little: steer forward at a walk, backward at half that
        const walk = (f.atk.def.walk ?? PHYS.attackWalk) * PHYS.run;
        const sx = Math.abs(inp.x) > 0.25 ? Math.sign(inp.x) : 0;
        target = sx * walk * (sx === f.face ? 1 : 0.5) * (ground && ground.sticky ? 0.5 : 1);
      } else target *= 0.85;
    }
    if (f.wallLockT > 0 && target !== 0 && Math.sign(target) === -f.wallJumpDir) target *= 0.25;
    const ice = ground && ground.friction < 1;
    let acc;
    if (f.grounded) {
      const braking = target === 0 || (f.vx !== 0 && Math.sign(target) !== Math.sign(f.vx));
      acc = braking ? (ice ? PHYS.iceDecel : PHYS.decelGround) : (ice ? PHYS.iceAccel : PHYS.accelGround);
      if (f.state === 'attack') acc = ice ? Math.min(PHYS.attackFriction, PHYS.iceDecel) : PHYS.attackFriction;   // slide, don't stop dead
    } else acc = target === 0 ? PHYS.decelAir : PHYS.accelAir;
    // keep extra speed from dashes, springs and wall jumps while airborne
    if (!f.grounded && Math.abs(f.vx) > PHYS.run && target !== 0 && Math.sign(target) === Math.sign(f.vx)) acc = 160;
    f.vx = approach(f.vx, target, acc * dt);
    if (f.state === 'free' && Math.abs(inp.x) > 0.3 && !f.sliding) f.face = Math.sign(inp.x);
  }

  // ---- jumping
  if (f.state === 'free' && f.dashT <= 0) {
    if (f.bufT > 0) {
      const onOneway = f.grounded && gd === 1 && (TP[f.groundId].oneway || f.onMover);
      if (onOneway && iy > 0.55) {
        f.dropT = 0.2; f.grounded = false; f.onMover = null; f.bufT = 0;
      } else if (f.grounded || f.coyoteT > 0) {
        const sticky = ground && ground.sticky;
        f.vy = -PHYS.jumpV * (sticky ? 0.72 : 1) * gd;
        f.grounded = false; f.coyoteT = 0; f.bufT = 0; f.jumpHeld = true; f.onMover = null;
        W.emit('jump', { x: f.cx, y: gd > 0 ? f.y + f.h : f.y, id: f.id });
      } else if (f.wallT > 0) {
        f.wallJumpDir = -f.lastWallDir;
        f.vx = f.wallJumpDir * PHYS.wallJumpVX; f.vy = -PHYS.wallJumpVY * gd;
        f.wallLockT = PHYS.wallLock; f.face = f.wallJumpDir; f.jumpHeld = true; f.bufT = 0; f.wallT = 0;
        W.emit('walljump', { x: f.lastWallDir > 0 ? f.x + f.w : f.x, y: f.cy, id: f.id });
      } else if (f.airJumps > 0) {
        f.vy = -PHYS.djumpV * gd; f.airJumps--; f.jumpHeld = true; f.bufT = 0;
        if (Math.abs(inp.x) > 0.3 && Math.sign(inp.x) !== Math.sign(f.vx)) f.vx = Math.sign(inp.x) * PHYS.run * 0.8;
        W.emit('djump', { x: f.cx, y: gd > 0 ? f.y + f.h : f.y, id: f.id });
      }
    }
    if (f.jumpHeld && !inp.jump && f.vy * gd < 0) { f.vy *= PHYS.jumpCut; f.jumpHeld = false; }
  }
  if (f.vy * gd >= 0) f.jumpHeld = false;

  // ---- vertical forces
  f.sliding = false; f.gliding = false;
  if (f.dashT <= 0) {
    let g = PHYS.gravity * zf.gmul;
    let maxFall = PHYS.maxFall * (zf.gmul < 1 ? 0.6 : 1);
    if (stunned && f.launched) g *= PHYS.launchGrav;
    else if (f.jumpHeld && Math.abs(f.vy) < 50) g *= PHYS.apexHang;   // a little hang at the top of a jump
    else if (f.vy * gd > 0) g *= PHYS.fallGravMul;
    if (!stunned && f.state !== 'attack') {
      if (!f.grounded && f.wallDir !== 0 && inp.x * f.wallDir > 0.3 && f.vy * gd > 0 && f.state === 'free') {
        maxFall = PHYS.wallSlide; f.sliding = true; f.face = -f.wallDir;
        f.airJumps = PHYS.airJumps; f.dashes = 1;
      } else if (f.feather > 0 && inp.jump && f.vy * gd > 0 && !f.grounded && f.state === 'free') {
        maxFall = PHYS.glideFall; f.gliding = true;
      } else if (!f.grounded && iy > 0.7 && f.vy * gd > -30 && f.state === 'free') {
        maxFall = PHYS.fastFall; g *= 1.4;
      }
      if (f.state === 'charge' && !f.grounded) maxFall = Math.min(maxFall, 110);
    }
    const fall = f.vy * gd;
    if (fall < maxFall) f.vy = gd * Math.min(maxFall, fall + g * dt);
    else f.vy = gd * Math.max(maxFall, fall - (stunned ? PHYS.launchDecay : 1600) * dt);
    if (zf.wind) {
      f.vy -= zf.wind * dt;
      if (f.vy < -240) f.vy = approach(f.vy, -240, 2200 * dt);
    }
  }

  // ---- move and collide
  let extra = 0;
  if (f.grounded && ground && ground.conveyor) extra = ground.conveyor * PHYS.conveyor * dt;
  const preVX = f.vx, preVY = f.vy;
  const hx = moveX(L, f, f.vx * dt + extra);
  if (hx) onWallHit(W, f, hx, preVX);
  f.wallDir = f.grounded || f.state === 'stun' ? 0 : wallContact(L, f, Math.sign(inp.x));
  if (f.wallDir) { f.wallT = 0.09; f.lastWallDir = f.wallDir; } else f.wallT -= dt;

  const wasGrounded = f.grounded;
  if (f.dead) return;
  const hy = moveY(L, f, f.vy * dt, f.dropT > 0, gd === 1 ? W.movers : null);
  f.grounded = false; f.onMover = null;
  if (hy && !f.dead) {
    if (hy.dir === gd) onLand(W, f, hy, preVY);
    else onCeiling(W, f, hy, preVY);
  }
  if (f.grounded) f.coyoteT = 0;
  else if (wasGrounded && f.vy * gd >= 0 && f.state !== 'stun' && f.dropT <= 0) f.coyoteT = PHYS.coyote;
  else f.coyoteT -= dt;

  // ---- stun timer
  if (f.state === 'stun') {
    f.stunT -= dt;
    if (f.launched && Math.hypot(f.vx, f.vy) < 150) f.launched = false;
    if (f.launched) f.rot += dt * 16 * (f.vx >= 0 ? 1 : -1);
    if (f.stunT <= 0) { f.state = 'free'; f.launched = false; f.rot = 0; }
  } else f.rot = 0;
}

// ---------- input -> actions

function combatInput(W, f, inp, iy, dt) {
  if (f.state === 'charge') {
    f.chargeT += dt;
    if (!inp.heavy || f.chargeT >= 1.0) {
      const c = Math.min(1, f.chargeT / 0.9);
      f.state = 'free';
      startMove(W, f, inp, iy, true, c);
    }
    return;
  }
  let cancel = false;
  if (f.state === 'attack') {
    const a = f.atk, d = a.def;
    if (inp.attackP && d.next) a.queued = true;
    cancel = a.hit && a.t > d.start + d.active;   // landing a hit lets you cancel the recovery
    if (!cancel) return;
  }
  if (f.state !== 'free' && !cancel) return;
  if (f.dashT > 0) return;

  if (inp.dashP && f.dashCD <= 0 && (f.grounded || f.dashes > 0)) { endAttack(f); startDash(W, f, inp); return; }
  if (inp.itemP) {
    endAttack(f);
    if (f.weapon) throwWeapon(W, f, inp);
    else startAttack(W, f, UNARMED.grab, 0, 'grab', inp);
    return;
  }
  const w = f.weapon && ITEMS[f.weapon.type];
  if (inp.heavyP) {
    endAttack(f);
    if (w && w.kind === 'ranged' && !w.charge) { startMove(W, f, inp, iy, false, 0.6); return; }
    f.state = 'charge'; f.chargeT = 0;
    W.emit('charge', { id: f.id });
    return;
  }
  if (inp.attackP) {
    endAttack(f);
    startMove(W, f, inp, iy, false, w && w.charge ? 0.15 : 0);
    if (cancel && f.state === 'attack') f.atk.cancelled = true;
  }
  if (inp.jumpP && cancel) endAttack(f);
}

function endAttack(f) { if (f.state === 'attack') { f.state = 'free'; f.atk = null; } }

function startMove(W, f, inp, iy, heavy, charge) {
  const dir = stickDir(inp, iy);
  const air = !f.grounded;
  let key;
  if (heavy) key = (air && dir === 'down' ? 'ha_' : 'h_') + (dir === 'neutral' ? 'side' : dir);
  else key = (air ? 'a_' : 'g_') + dir;
  const def = pickMove(f.moves, key);
  if (dir === 'side' || (Math.abs(inp.x) > 0.4 && def.fire)) f.face = Math.sign(inp.x);
  startAttack(W, f, def, charge, key, inp);
}

function startAttack(W, f, def, charge, key, inp) {
  if (f.grounded && f.state !== 'attack') f.vx *= PHYS.attackKeep;   // carry most of your run into the attack
  f.state = 'attack';
  f.atk = {
    def, key, t: 0, charge, hit: false, queued: false, fired: false, lunged: false, pogoed: false,
    hitIds: new Map(), broke: new Set(), aim: aim8(inp, f.face), box: null,
  };
  if (def.fire && f.atk.aim[0]) f.face = Math.sign(f.atk.aim[0]);
  W.emit('swing', { id: f.id, heavy: !!def.heavy, weapon: f.weapon ? f.weapon.type : null, fire: !!def.fire });
}

function updateAttack(W, f, inp, dt) {
  const a = f.atk, d = a.def;
  a.t += dt;
  const t0 = d.start, t1 = d.start + d.active, t2 = t1 + d.rec;
  if (a.t >= t0 && !a.lunged) {
    a.lunged = true;
    const k = d.heavy ? 1 + 0.3 * (a.charge || 0) : 1;
    if (d.lunge) {
      // step forward, unless you're already moving forward faster than the step
      const v = d.lunge * k * PHYS.lungeMul;
      if (!(Math.sign(f.vx) === f.face && Math.abs(f.vx) > v)) f.vx = f.face * v;
    }
    if (d.hop) { f.vy = -d.hop * f.gdir * k; f.grounded = false; }
    if (d.fire) fireWeapon(W, f, a);
    if (d.shockNow && f.grounded) W.shockwave(f, d.heavy ? 1.3 : 1);
  }
  if (a.t >= t0 && a.t < t1 && !d.fire) W.attackHits(f, a);
  else a.box = null;
  if (a.t >= t2) {
    const nextDef = a.queued && d.next ? f.moves[d.next] : null;
    if (nextDef) startAttack(W, f, nextDef, 0, d.next, inp);
    else endAttack(f);
  }
}

function startDash(W, f, inp) {
  let [dx, dy] = aim8(inp, f.face);
  const gd = f.gdir;
  if (f.grounded && dy * gd > 0) { dy = 0; dx = dx === 0 ? f.face : Math.sign(dx); }
  const m = Math.hypot(dx, dy) || 1;
  dx /= m; dy /= m;
  f.dashT = PHYS.dashT; f.dashVX = dx * PHYS.dashV; f.dashVY = dy * PHYS.dashV;
  f.dashCD = PHYS.dashCD; if (!f.grounded) f.dashes--;
  f.invulnT = Math.max(f.invulnT, PHYS.dashInvuln);
  f.dive = !f.grounded && dy * gd > 0.5;
  if (dx) f.face = Math.sign(dx);
  if (dy * gd < 0) { f.grounded = false; f.onMover = null; }
  f.jumpHeld = false;
  W.emit('dash', { x: f.cx, y: f.cy, id: f.id, dx, dy });
}

function throwWeapon(W, f, inp) {
  let [ax, ay] = aim8(inp, f.face);
  if (ay === 0) { ax = Math.sign(ax) * 0.94; ay = -0.34; }
  const w = f.weapon; f.weapon = null; f.pickCD = 0.45;
  W.addProjectile({
    type: 'thrown', item: w, x: f.cx - 4, y: f.cy - 4, w: 8, h: 8,
    vx: ax * 420 + f.vx * 0.3, vy: ay * 420, grav: 420, owner: f.id,
    dmg: 8, base: 150, growth: 120, life: 3, spin: true,
  });
  W.emit('throw', { id: f.id });
}

function fireWeapon(W, f, a) {
  const w = f.weapon; if (!w) return;
  const [ax, ay] = a.aim; const c = a.charge || 0;
  const cx = f.cx + ax * 5, cy = f.cy - 2 * f.gdir + ay * 5;
  const P = (o) => W.addProjectile(Object.assign({ owner: f.id, life: 2 }, o));
  switch (w.type) {
    case 'bow': {
      const sp = 300 + 380 * c;
      P({ type: 'arrow', x: cx - 3, y: cy - 1, w: 6, h: 2, vx: ax * sp, vy: ay * sp, grav: 280 * (1 - 0.75 * c),
        dmg: 5 + 8 * c, base: 100 + 90 * c, growth: 90 + 160 * c, life: 4, stick: true });
      break;
    }
    case 'blaster':
      if (c > 0.5) P({ type: 'bigbolt', x: cx - 4, y: cy - 3, w: 8, h: 6, vx: ax * 430, vy: ay * 430, grav: 0, dmg: 9, base: 170, growth: 190, life: 1.5 });
      else P({ type: 'bolt', x: cx - 2, y: cy - 1, w: 5, h: 3, vx: ax * 560, vy: ay * 560, grav: 0, dmg: 4, base: 90, growth: 60, life: 1.2 });
      break;
    case 'shuriken':
      P({ type: 'star', x: cx - 2, y: cy - 2, w: 4, h: 4, vx: ax * 430, vy: ay * 430, grav: 0, dmg: 5, base: 110, growth: 70, bounces: 1, life: 1.6, spin: true });
      break;
    case 'boomerang':
      P({ type: 'boomerang', x: cx - 3, y: cy - 3, w: 7, h: 7, vx: ax * 340, vy: ay * 340, grav: 0, dmg: 7, base: 130, growth: 110, outT: 0.42, life: 4, spin: true });
      f.weapon = null; f.pickCD = 0.3;
      W.emit('shoot', { id: f.id, item: w.type });
      return;
    case 'bombs': {
      const vy = ay < -0.5 ? -340 : ay > 0.5 ? 80 : -210;
      P({ type: 'bomb', x: cx - 3, y: cy - 3, w: 6, h: 6, vx: ax * 230 + f.vx * 0.4, vy: vy * f.gdir, grav: 700, bounce: 0.4, fuse: 1.4 + (1 - c) * 0.2, life: 5, spin: true });
      break;
    }
  }
  w.ammo--;
  if (w.ammo <= 0) { f.weapon = null; W.emit('empty', { id: f.id }); }
  W.emit('shoot', { id: f.id, item: w.type });
}

// ---------- collisions

function onWallHit(W, f, hit, v) {
  const p = TP[hit.id];
  if (f.state === 'stun' && f.launched) { impact(W, f, hit, Math.abs(v), 'x'); return; }
  if (p.spike && SPIKE_DIR[p.spike][0] === -hit.dir) { W.spikeHit(f, p.spike); return; }
  if (f.dashT > 0) f.dashT = 0;
  f.vx = 0;
}

function onLand(W, f, hit, v) {
  const p = TP[hit.id], speed = Math.abs(v), gd = f.gdir;
  if (f.state === 'stun' && f.launched && impact(W, f, hit, speed, 'y')) return;
  if (p.spike && SPIKE_DIR[p.spike][1] === -hit.dir) { W.spikeHit(f, p.spike); return; }
  if (p.spring) {
    f.vy = -PHYS.springV * gd; f.airJumps = PHYS.airJumps; f.dashes = 1; f.jumpHeld = false; f.dive = false;
    W.springAnim(hit.tx, hit.ty);
    W.emit('spring', { x: f.cx, y: f.y + f.h, id: f.id });
    return;
  }
  if (p.bounce && speed > 60) {
    f.vy = -Math.max(speed * 0.85, PHYS.bounceMin) * gd; f.airJumps = PHYS.airJumps; f.dashes = 1; f.dive = false;
    W.emit('boing', { x: f.cx, y: f.y + f.h, id: f.id });
    return;
  }
  f.grounded = true; f.groundId = hit.id; f.onMover = hit.mover || null; f.vy = 0;
  f.airJumps = PHYS.airJumps; f.dashes = 1;
  if (speed > 180) { f.squash = Math.min(1, speed / 450); W.emit('land', { x: f.cx, y: gd > 0 ? f.y + f.h : f.y, id: f.id, speed }); }
  if (f.dive) { f.dive = false; W.shockwave(f, 0.8); }
  if (f.state === 'stun' && !f.launched) f.stunT = Math.min(f.stunT, 0.12);
  if (f.state === 'attack' && f.atk.key && f.atk.key.startsWith('a')) endAttack(f);   // aerials end on landing
}

function onCeiling(W, f, hit, v) {
  const p = TP[hit.id];
  if (f.state === 'stun' && f.launched) { impact(W, f, hit, Math.abs(v), 'y'); return; }
  if (p.spike && SPIKE_DIR[p.spike][1] === -hit.dir) { W.spikeHit(f, p.spike); return; }
  if (f.dashT > 0) f.dashT = 0;
  f.vy = 0; f.jumpHeld = false;
}

// A launched fighter hits a surface: KO if fast enough (unless teched), otherwise bounce.
function impact(W, f, hit, speed, axis) {
  const p = TP[hit.id];
  if (speed >= PHYS.koSpeed && W.canKO) {
    if (f.techT > 0 && speed < PHYS.koSpeed * PHYS.techMul) { tech(W, f, hit, axis); return true; }
    W.splat(f, hit, speed);
    return true;
  }
  if (f.techT > 0) { tech(W, f, hit, axis); return true; }
  const n = SPIKE_DIR[p.spike];
  if (p.spike && ((axis === 'x' && n[0] === -hit.dir) || (axis === 'y' && n[1] === -hit.dir))) { W.spikeHit(f, p.spike); return true; }
  if (p.breakable && speed > 220) W.damageTile(hit.tx, hit.ty, 2);
  if (axis === 'x') f.vx = -f.vx * 0.5; else f.vy = -f.vy * 0.45;
  f.launchSpeed *= 0.5;
  if (speed > 140) W.emit('bump', { x: f.cx, y: f.cy, speed, id: f.id });
  if (axis === 'y' && hit.dir === f.gdir && Math.abs(f.vy) < 130) {
    f.vy = 0; f.grounded = true; f.groundId = hit.id; f.launched = false;
    f.stunT = Math.min(f.stunT, 0.15);
  }
  return true;
}

function tech(W, f, hit, axis) {
  f.state = 'free'; f.stunT = 0; f.launched = false; f.techT = 0; f.rot = 0;
  f.invulnT = Math.max(f.invulnT, 0.3);
  if (axis === 'x') { f.vx = -hit.dir * 110; f.vy = -150 * f.gdir; }
  else if (hit.dir === f.gdir) { f.vy = 0; f.vx *= 0.2; f.grounded = true; f.groundId = hit.id; }
  else { f.vy = 0; }
  W.emit('tech', { x: f.cx, y: f.cy, id: f.id });
}

// Tiles under the feet (for crumbling blocks)
export function eachTileUnderFeet(L, f, fn) {
  const y = f.gdir > 0 ? f.y + f.h + 1 : f.y - 1;
  eachTile(L, f.x, y, f.w, 0.5, fn);
}

export { T };
