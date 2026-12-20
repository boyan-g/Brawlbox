// The World runs one match on one level: fighters, projectiles, items, tiles that change, particles.
// It is host-authoritative and DOM-free. Call step(getInput) 60 times a second; read world.events for sounds/haptics.

import { T, VW, LH, STEP, PHYS } from './const.js';
import { TL, TP, BREAK_HP, CRUMBLE_DELAY, REGROW_CRUMBLE, REGROW_BREAK, SPIKE_DIR } from './tiles.js';
import { moveX, moveY, overlapTiles, eachTile, rectsOverlap, embedded, hurtBox } from './physics.js';
import { Fighter, updateFighter, NO_INPUT, eachTileUnderFeet } from './fighter.js';
import { ITEMS } from './moves.js';

const ITEM_LIFE = 20;

export class World {
  constructor(levelDef, opts = {}) {
    this.def = levelDef;
    this.level = levelDef.clone();
    this.mode = opts.mode || 'match';         // 'warmup' (endless) or 'match' (stocks)
    this.stocks = opts.stocks ?? 3;
    this.itemsOn = opts.items !== false;
    this.canKO = true;
    this.locked = false;                       // true during the countdown
    this.fighters = [];
    this.projectiles = [];
    this.items = [];
    this.particles = [];
    this.events = [];
    this.movers = this.level.movers.map((m, i) => ({ ...m, i, x: m.x1, y: m.y1, dx: 0, dy: 0, h: 4 }));
    this.zones = this.level.zones;
    this.portals = this.level.portals;
    this.crumbles = new Map();                 // tile index -> seconds since stepped on
    this.tileHP = new Map();                   // tile index -> hits left (breakables)
    this.regrow = [];                          // { x, y, id, t }
    this.springT = new Map();                  // tile index -> time it fired (animation)
    this.time = 0; this.freeze = 0;
    this.shakeT = 0; this.shakeMag = 0;
    this.itemT = 2.5 + Math.random() * 2;
    this.over = false; this.winnerId = null;
    this.pw = this.level.w * T; this.ph = this.level.h * T;                 // level size in pixels
    this.areaK = Math.sqrt((this.level.w * this.level.h) / (48 * 25));      // 1 in the Normal arena
  }

  emit(type, data) { this.events.push(Object.assign({}, data, { type })); }
  shake(mag, t) { if (mag > this.shakeMag || this.shakeT <= 0) { this.shakeMag = mag; this.shakeT = t; } }

  // ---------- fighters

  addFighter(id, colorIdx, name, slot) {
    const f = new Fighter(id, colorIdx, name);
    f.stocks = this.stocks;
    const sp = this.level.spawns[slot % this.level.spawns.length] || { x: this.level.w >> 1, y: this.level.h - 3 };
    this.placeAt(f, sp);
    f.face = sp.x < this.level.w / 2 ? 1 : -1;
    f.invulnT = 0.5;
    this.fighters.push(f);
    return f;
  }
  removeFighter(id) {
    const f = this.get(id);
    if (f && f.weapon && !f.dead) this.dropItem(f.weapon, f.cx, f.cy, 0, -120);
    this.fighters = this.fighters.filter(x => x.id !== id);
  }
  get(id) { return this.fighters.find(f => f.id === id); }
  placeAt(f, sp) {
    const p = this.level.standPos(sp.x, sp.y);
    f.x = p.x; f.y = p.y; f.vx = 0; f.vy = 0; f.grounded = true; f.groundId = this.level.get(sp.x, sp.y);
  }

  respawn(f) {
    const alive = this.fighters.filter(o => !o.dead && o !== f);
    let best = null, bestD = -1;
    for (const sp of this.level.spawns) {
      const sx = sp.x * T + 5, sy = sp.y * T - 6;
      let d = 1e9;
      for (const o of alive) d = Math.min(d, Math.hypot(o.cx - sx, o.cy - sy));
      if (!alive.length) d = Math.random();
      if (d > bestD) { bestD = d; best = sp; }
    }
    Object.assign(f, {
      dead: false, pct: 0, state: 'free', atk: null, stunT: 0, launched: false, dashT: 0, dive: false,
      chargeT: 0, gdir: 1, rot: 0, weapon: null, feather: 0, invulnT: PHYS.respawnInvuln, lastHitBy: null,
      airJumps: PHYS.airJumps, dashes: 1,
    });
    this.placeAt(f, best || { x: this.level.w >> 1, y: this.level.h - 3 });
    this.emit('spawn', { id: f.id, x: f.cx, y: f.cy });
    this.puff(f.cx, f.cy, 14, { c: '#ffffff', sp: 60, life: 0.5 });
  }

  kill(f, cause) {
    if (f.dead) return;
    f.dead = true; f.respawnT = PHYS.respawnT; f.falls++;
    if (this.mode === 'match') f.stocks = Math.max(0, f.stocks - 1);
    const killer = f.lastHitBy && this.time - f.lastHitT < 8 ? this.get(f.lastHitBy) : null;
    if (killer && killer !== f) killer.kos++;
    if (f.weapon) { this.dropItem(f.weapon, f.cx, f.cy - 4, (Math.random() - 0.5) * 120, -160); f.weapon = null; }
    f.state = 'free'; f.atk = null; f.onMover = null;
    this.emit('ko', { id: f.id, by: killer ? killer.id : null, cause, x: f.cx, y: f.cy, stocks: f.stocks });
  }

  // Launched into a surface too fast
  splat(f, hit, speed) {
    const x = f.cx, y = f.cy;
    this.kill(f, 'splat');
    this.freeze = Math.max(this.freeze, 0.12);
    this.shake(6, 0.45);
    const col = f.color;
    this.puff(x, y, 34, { colorIdx: col, sp: 220, life: 0.9, size: 2 });
    this.puff(x, y, 18, { c: '#ffffff', sp: 140, life: 0.4 });
    this.particles.push({ kind: 'ring', x, y, r: 4, vr: 220, life: 0.35, max: 0.35, c: '#ffffff' });
    if (hit && hit.tx >= 0 && TP[hit.id].breakable) this.damageTile(hit.tx, hit.ty, 99);
  }

  // ---------- combat

  hitFighter(att, v, spec, dir, charge = 0) {
    if (v.dead) return;
    const c = spec.heavy ? (charge || 0) : 0;
    const dmgMul = spec.heavy ? 0.75 + 0.75 * c : 1;
    const kbMul = spec.heavy ? 0.7 + 0.6 * c : 1;
    const dmg = Math.max(1, Math.round(spec.dmg * dmgMul * PHYS.dmgMul));
    v.pct = Math.min(999, v.pct + dmg);
    let speed = (spec.base + spec.growth * kbMul * (v.pct / 100)) * PHYS.kbMul;
    let [dx, dy] = dir;
    const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
    if (v.grounded && dy * v.gdir > 0.2) { dy = -dy * 0.6; speed *= 0.7; }   // spiking a grounded fighter pops them up
    v.vx = dx * speed; v.vy = dy * speed;
    v.state = 'stun'; v.atk = null; v.chargeT = 0; v.dashT = 0; v.dive = false;
    v.stunT = (0.1 + speed * 0.00095) * PHYS.hitstunMul;
    v.launched = speed > PHYS.tumbleMin; v.launchSpeed = speed;
    v.grounded = false; v.onMover = null; v.techT = 0;
    if (att && att !== v) { v.lastHitBy = att.id; att.dmgDealt += dmg; }
    v.lastHitT = this.time;
    v.hurtFlash = 0.2;
    this.freeze = Math.max(this.freeze, Math.min(0.15, 0.02 + dmg * 0.0045 + (speed > 400 ? 0.03 : 0)) * PHYS.hitstopMul);
    if (speed > 300) this.shake(Math.min(5, speed / 140), 0.25);
    this.emit('hit', { x: v.cx, y: v.cy, speed, dmg, att: att ? att.id : null, vic: v.id, heavy: !!spec.heavy, melee: !!spec.pose });
    this.puff(v.cx, v.cy, 6 + Math.min(14, dmg), { c: '#fff7c2', sp: 90 + speed * 0.3, life: 0.25 });
    if (speed > 330) this.particles.push({ kind: 'ring', x: v.cx, y: v.cy, r: 2, vr: 160, life: 0.2, max: 0.2, c: '#fff7c2' });
  }

  attackBox(f, def) {
    let [ox, oy, w, h] = def.box;
    const s = PHYS.atkSize;
    if (s !== 1) { ox *= s; oy *= s; w *= s; h *= s; }   // grows outward from the fighter's centre
    if (f.face < 0) ox = -ox - w;
    if (f.gdir < 0) oy = -oy - h;
    return { x: f.cx + ox, y: f.cy + oy, w, h };
  }

  attackHits(f, a) {
    const d = a.def;
    const r = this.attackBox(f, d);
    a.box = r;
    let pogo = false;
    for (const v of this.fighters) {
      if (v === f || v.dead || v.invulnT > 0) continue;
      if (!rectsOverlap(r, hurtBox(v))) continue;
      const last = a.hitIds.get(v.id);
      if (last !== undefined && (!d.multi || this.time - last < d.multi)) continue;
      let face = f.face;
      if (d.both) face = Math.sign(v.cx - f.cx) || f.face;
      let dir;
      if (d.grab) {
        const inp = f.inp || NO_INPUT;
        const m = Math.hypot(inp.x, inp.y);
        if (m < 0.35) dir = [face * Math.cos(0.6), -Math.sin(0.6) * f.gdir];
        else if (inp.y * f.gdir > 0.5 && Math.abs(inp.x) < 0.5) dir = [face * 0.3, -0.95 * f.gdir];   // down throw pops up
        else dir = [inp.x / m, Math.min(inp.y / m, -0.3) * (f.gdir > 0 ? 1 : -1)];
      } else {
        const ang = d.ang * Math.PI / 180;
        dir = [Math.cos(ang) * face, -Math.sin(ang) * f.gdir];
      }
      this.hitFighter(f, v, d, dir, a.charge);
      a.hit = true; a.hitIds.set(v.id, this.time);
      if (d.pogo) pogo = true;
    }
    // Bat away projectiles
    for (const p of this.projectiles) {
      if (p.owner === f.id || p.stuck || p.reflected === a) continue;
      if (!rectsOverlap(r, p)) continue;
      const sp = Math.max(260, Math.hypot(p.vx, p.vy)) * 1.1;
      p.vx = f.face * sp * 0.95; p.vy = -sp * 0.3; p.owner = f.id; p.hitIds = new Set(); p.reflected = a;
      if (p.type === 'boomerang') p.t = 0;
      this.emit('reflect', { x: p.x, y: p.y, id: f.id });
      this.puff(p.x, p.y, 6, { c: '#ffffff', sp: 80, life: 0.2 });
    }
    // Blocks and spikes
    eachTile(this.level, r.x, r.y, r.w, r.h, (tx, ty, id) => {
      const p = TP[id];
      if (p.breakable) {
        const i = ty * this.level.w + tx;
        if (!a.broke.has(i)) { a.broke.add(i); this.damageTile(tx, ty, d.heavy ? 3 : d.dmg >= 9 ? 2 : 1); }
        if (d.pogo) pogo = true;
      } else if (p.spike && d.pogo) pogo = true;
    });
    if (pogo && !a.pogoed && !f.grounded) {
      a.pogoed = true;
      f.vy = -PHYS.pogoV * f.gdir; f.airJumps = PHYS.airJumps; f.dashes = 1;
      this.emit('pogo', { x: f.cx, y: f.y + f.h, id: f.id });
    }
  }

  spikeHit(f, dirKey) {
    if (f.invulnT > 0 || f.spikeT > 0 || f.dead) return;
    f.spikeT = 0.5;
    const [nx, ny] = SPIKE_DIR[dirKey];
    const dir = ny !== 0 ? [(Math.random() - 0.5) * 0.5, ny] : [nx, -0.6];
    this.hitFighter(null, f, { dmg: 10, base: 270, growth: 120 }, dir);
    f.invulnT = 0.12;
    this.emit('spike', { x: f.cx, y: f.cy, id: f.id });
  }

  shockwave(f, power) {
    const gd = f.gdir;
    const fy = gd > 0 ? f.y + f.h : f.y;
    const s = PHYS.atkSize;
    const r = { x: f.cx - 22 * s, y: gd > 0 ? fy - 8 * s : fy - 2 * s, w: 44 * s, h: 10 * s };
    for (const v of this.fighters) {
      if (v === f || v.dead || v.invulnT > 0 || !rectsOverlap(r, hurtBox(v))) continue;
      const s = Math.sign(v.cx - f.cx) || 1;
      this.hitFighter(f, v, { dmg: Math.round(5 * power), base: 150, growth: 90 * power }, [s * 0.5, -0.87 * gd]);
    }
    eachTileUnderFeet(this.level, f, (tx, ty, id) => { if (TP[id].breakable) this.damageTile(tx, ty, 2); });
    this.particles.push({ kind: 'ring', x: f.cx, y: fy, r: 2, vr: 180, life: 0.25, max: 0.25, c: '#ffffff', flat: true });
    this.puff(f.cx, fy, 12, { c: '#d9d0c0', sp: 120, life: 0.4, up: true });
    this.shake(2.5 * power, 0.2);
    this.emit('shock', { x: f.cx, y: fy, id: f.id });
  }

  explode(p) {
    const x = p.x + p.w / 2, y = p.y + p.h / 2, R = 30;
    for (const v of this.fighters) {
      if (v.dead || v.invulnT > 0) continue;
      const d = Math.hypot(v.cx - x, v.cy - y);
      const reach = R + 6 * PHYS.hurtSize;
      if (d > reach) continue;
      const k = Math.max(0.45, 1 - d / reach);
      let dx = v.cx - x, dy = v.cy - y - 6;
      if (Math.abs(dx) + Math.abs(dy) < 1) dy = -1;
      this.hitFighter(this.get(p.owner) || null, v, { dmg: Math.round(16 * k), base: 220 * k, growth: 290 * k }, [dx, dy]);
    }
    const L = this.level;
    for (let ty = Math.floor((y - R) / T); ty <= Math.floor((y + R) / T); ty++)
      for (let tx = Math.floor((x - R) / T); tx <= Math.floor((x + R) / T); tx++) {
        if (Math.hypot(tx * T + 5 - x, ty * T + 5 - y) > R) continue;
        const id = L.get(tx, ty);
        if (TP[id].breakable) this.damageTile(tx, ty, 99);
        else if (TP[id].crumble) this.touchCrumble(tx, ty);
      }
    for (const q of this.projectiles) if (q !== p && q.type === 'bomb' && Math.hypot(q.x - x, q.y - y) < R) q.fuse = Math.min(q.fuse, 0.08);
    for (const it of this.items) {
      const d = Math.hypot(it.x - x, it.y - y);
      if (d < R) { it.vx += Math.sign(it.x - x || 1) * 160; it.vy -= 200; }
    }
    this.particles.push({ kind: 'ring', x, y, r: 3, vr: 260, life: 0.25, max: 0.25, c: '#ffe08a' });
    this.puff(x, y, 30, { c: '#ffb347', sp: 200, life: 0.5, size: 2 });
    this.puff(x, y, 16, { c: '#5a4a46', sp: 90, life: 0.9, size: 2, up: true });
    this.shake(5, 0.35);
    this.freeze = Math.max(this.freeze, 0.05);
    this.emit('boom', { x, y });
  }

  // ---------- tiles

  touchCrumble(tx, ty) {
    const i = ty * this.level.w + tx;
    if (!this.crumbles.has(i)) { this.crumbles.set(i, 0); this.emit('crack', { x: tx * T + 5, y: ty * T }); }
  }
  springAnim(tx, ty) { this.springT.set(ty * this.level.w + tx, this.time); }

  damageTile(tx, ty, amount) {
    const L = this.level, id = L.get(tx, ty);
    if (!TP[id].breakable) return;
    const i = ty * L.w + tx;
    const hp = (this.tileHP.get(i) ?? BREAK_HP) - amount;
    if (hp <= 0) {
      this.tileHP.delete(i);
      L.set(tx, ty, TL.EMPTY);
      this.regrow.push({ x: tx, y: ty, id, t: REGROW_BREAK });
      this.debris(tx, ty, '#b08a5a');
      this.emit('break', { x: tx * T + 5, y: ty * T + 5 });
    } else {
      this.tileHP.set(i, hp);
      L.dirty.push(i); L.version++;
      this.puff(tx * T + 5, ty * T + 5, 4, { c: '#d8c09a', sp: 60, life: 0.3 });
      this.emit('chip', { x: tx * T + 5, y: ty * T + 5 });
    }
  }

  debris(tx, ty, c) {
    for (let k = 0; k < 8; k++) this.particles.push({
      kind: 'chunk', x: tx * T + 2 + Math.random() * 6, y: ty * T + 2 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 120, g: 600, life: 0.7, max: 0.7, c, size: 2,
    });
  }

  updateTiles(dt) {
    const L = this.level;
    for (const [i, t] of this.crumbles) {
      const nt = t + dt;
      if (nt >= CRUMBLE_DELAY) {
        this.crumbles.delete(i);
        const tx = i % L.w, ty = Math.floor(i / L.w);
        if (L.get(tx, ty) !== TL.CRUMBLE) continue;
        L.set(tx, ty, TL.EMPTY);
        this.regrow.push({ x: tx, y: ty, id: TL.CRUMBLE, t: REGROW_CRUMBLE });
        this.debris(tx, ty, '#a88a62');
        this.emit('crumble', { x: tx * T + 5, y: ty * T + 5 });
      } else this.crumbles.set(i, nt);
    }
    for (let k = this.regrow.length - 1; k >= 0; k--) {
      const g = this.regrow[k];
      g.t -= dt;
      if (g.t > 0) continue;
      const r = { x: g.x * T, y: g.y * T, w: T, h: T };
      const blocked = this.fighters.some(f => !f.dead && rectsOverlap(r, f)) || this.items.some(it => rectsOverlap(r, it));
      if (blocked) { g.t = 0.5; continue; }
      L.set(g.x, g.y, g.id);
      this.regrow.splice(k, 1);
      this.puff(g.x * T + 5, g.y * T + 5, 5, { c: '#ffffff', sp: 30, life: 0.3 });
    }
  }

  // ---------- zones, movers, portals

  zoneFor(f) {
    let gdir = 1, gmul = 1, wind = 0;
    const cx = f.cx, cy = f.cy;
    for (const z of this.zones) {
      if (cx < z.x || cx > z.x + z.w) continue;
      if (z.type === 'flip') {
        const m = f.gdir < 0 ? -3 : 3;    // hysteresis so it never flickers on the edge
        if (cy > z.y + m && cy < z.y + z.h - m) gdir = -1;
      } else if (cy > z.y && cy < z.y + z.h) {
        if (z.type === 'low') gmul = 0.45;
        if (z.type === 'wind') wind = z.force || 2300;
      }
    }
    return { gdir, gmul, wind };
  }

  updateMovers(dt) {
    for (const m of this.movers) {
      const ph = (this.time / m.period + (m.phase || 0)) * Math.PI * 2;
      const k = (1 - Math.cos(ph)) / 2;
      const nx = m.x1 + (m.x2 - m.x1) * k, ny = m.y1 + (m.y2 - m.y1) * k;
      m.dx = nx - m.x; m.dy = ny - m.y; m.x = nx; m.y = ny;
    }
    for (const f of this.fighters) {
      const m = f.onMover;
      if (!m || f.dead) continue;
      if (f.x + f.w <= m.x - 1 || f.x >= m.x + m.w + 1) { f.onMover = null; continue; }
      moveX(this.level, f, m.dx);
      f.y = m.y - f.h;
    }
  }

  checkPortals(e) {
    if (e.portalCD > 0) return;
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    for (const p of this.portals) {
      if (cx < p.x || cx > p.x + p.w || cy < p.y || cy > p.y + p.h) continue;
      const q = this.portals[p.to];
      if (!q) return;
      e.x = q.x + q.w / 2 - e.w / 2;
      e.y = q.y + q.h - e.h - 1;
      e.portalCD = 0.5;
      this.emit('portal', { x: q.x + q.w / 2, y: q.y + q.h / 2 });
      this.puff(p.x + 5, p.y + 10, 8, { c: '#b48cff', sp: 60, life: 0.35 });
      this.puff(q.x + 5, q.y + 10, 8, { c: '#b48cff', sp: 60, life: 0.35 });
      return;
    }
  }

  // ---------- items

  dropItem(w, x, y, vx, vy) {
    this.items.push({ type: w.type, ammo: w.ammo, x: x - 4, y: y - 4, w: 8, h: 8, vx, vy, life: ITEM_LIFE, t: 0 });
  }

  spawnItem() {
    const spots = this.level.itemSpots;
    if (!spots.length) return;
    const free = spots.filter(s => !this.items.some(it => Math.abs(it.x - s.x * T) < 14 && Math.abs(it.y - s.y * T) < 24));
    if (!free.length) return;
    const s = free[Math.floor(Math.random() * free.length)];
    let sum = 0; for (const k in ITEMS) sum += ITEMS[k].weight;
    let r = Math.random() * sum, type = 'sword';
    for (const k in ITEMS) { r -= ITEMS[k].weight; if (r < 0) { type = k; break; } }
    const x = s.x * T + 5, y = s.y * T - 14;
    this.items.push({ type, ammo: ITEMS[type].ammo, x: x - 4, y: y - 4, w: 8, h: 8, vx: 0, vy: -60, life: ITEM_LIFE, t: 0 });
    this.puff(x, y, 10, { c: '#fff5b0', sp: 50, life: 0.4 });
    this.emit('itemspawn', { x, y, item: type });
  }

  updateItems(dt) {
    const L = this.level;
    if (this.itemsOn && !this.locked) {
      this.itemT -= dt;
      if (this.itemT <= 0) {
        this.itemT = PHYS.itemRate > 0 ? (6 + Math.random() * 5) / PHYS.itemRate / this.areaK : 1;
        if (PHYS.itemRate > 0 && this.items.length < Math.round(PHYS.maxItems * this.areaK)) this.spawnItem();
      }
    }
    for (let k = this.items.length - 1; k >= 0; k--) {
      const it = this.items[k];
      it.t += dt; it.life -= dt;
      it.vy = Math.min(300, it.vy + 700 * dt);
      const hx = moveX(L, it, it.vx * dt);
      if (hx) it.vx = -it.vx * 0.3;
      const hy = moveY(L, it, it.vy * dt, false, this.movers);
      it.grounded = !!(hy && hy.dir > 0);
      if (hy) { it.vy = hy.dir > 0 && Math.abs(it.vy) > 120 ? -it.vy * 0.3 : 0; if (it.grounded) it.vx *= Math.pow(0.02, dt); }
      if (it.life <= 0 || overlapTiles(L, it.x, it.y + 2, it.w, it.h - 2, p => p.lava) || it.y > this.ph + 20) { this.items.splice(k, 1); continue; }
      // pickup
      for (const f of this.fighters) {
        if (f.dead || f.state === 'stun') continue;
        if (!rectsOverlap({ x: it.x - 2, y: it.y - 2, w: it.w + 4, h: it.h + 4 }, f)) continue;
        const def = ITEMS[it.type];
        if (def.kind === 'power') {
          if (it.type === 'heart') f.pct = Math.max(0, f.pct - 40);
          if (it.type === 'feather') f.feather = 20;
        } else {
          if (f.weapon || f.pickCD > 0) continue;
          f.weapon = { type: it.type, ammo: it.ammo ?? def.ammo };
        }
        this.items.splice(k, 1);
        this.emit('pickup', { id: f.id, item: it.type, x: f.cx, y: f.cy });
        this.puff(f.cx, f.cy, 8, { c: '#fff5b0', sp: 50, life: 0.3 });
        break;
      }
    }
  }

  // ---------- projectiles

  addProjectile(p) {
    p.hitIds = new Set(); p.t = 0; p.rot = 0; p.portalCD = 0;
    this.projectiles.push(p);
    return p;
  }

  updateProjectiles(dt) {
    const L = this.level;
    for (let k = this.projectiles.length - 1; k >= 0; k--) {
      const p = this.projectiles[k];
      p.t += dt; p.life -= dt; p.portalCD -= dt;
      if (p.spin) p.rot += dt * 20;
      let remove = false;
      if (p.type === 'bomb') { p.fuse -= dt; if (p.fuse <= 0) { this.explode(p); remove = true; } }
      if (p.life <= 0 && !remove) {
        if (p.type === 'bomb') this.explode(p);
        else if (p.type === 'thrown') this.dropItem(p.item, p.x + 4, p.y + 4, p.vx * 0.2, -60);
        else if (p.type === 'boomerang') this.dropItem({ type: 'boomerang', ammo: 1 }, p.x + 3, p.y + 3, 0, -60);
        remove = true;
      }
      if (remove) { this.projectiles.splice(k, 1); continue; }
      if (p.stuck) continue;

      if (p.type === 'boomerang' && p.t > p.outT) {
        const o = this.get(p.owner);
        if (!o || o.dead) { p.t = -99; p.life = Math.min(p.life, 0.01); }
        else {
          const dx = o.cx - (p.x + 3), dy = o.cy - (p.y + 3), d = Math.hypot(dx, dy) || 1;
          p.vx += (dx / d * 380 - p.vx) * Math.min(1, 6 * dt);
          p.vy += (dy / d * 380 - p.vy) * Math.min(1, 6 * dt);
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (!p.returning) { p.returning = true; p.hitIds = new Set(); }
          if (d < 9) {
            if (!o.weapon) o.weapon = { type: 'boomerang', ammo: 1 };
            else this.dropItem({ type: 'boomerang', ammo: 1 }, o.cx, o.cy, 0, -80);
            this.emit('catch', { id: o.id });
            this.projectiles.splice(k, 1);
            continue;
          }
        }
      } else {
        p.vy += (p.grav || 0) * dt;
        const pvx = p.vx, pvy = p.vy;
        const hx = moveX(L, p, p.vx * dt);
        const hy = hx ? null : moveY(L, p, p.vy * dt, true, null);
        const hit = hx || hy;
        if (hit) {
          if (TP[hit.id].breakable && (p.type !== 'bomb')) this.damageTile(hit.tx, hit.ty, p.type === 'bigbolt' ? 2 : 1);
          switch (p.type) {
            case 'arrow': p.stuck = true; p.life = Math.min(p.life, 3); this.emit('thunk', { x: p.x, y: p.y }); break;
            case 'star':
              if (p.bounces-- > 0) { if (hx) p.vx = -pvx; else p.vy = -pvy; }
              else { p.stuck = true; p.life = Math.min(p.life, 1.5); }
              break;
            case 'boomerang': p.t = p.outT + 0.001; break;
            case 'bomb':
              if (hx) p.vx = -pvx * 0.5;
              else { p.vy = Math.abs(pvy) > 80 ? -pvy * (p.bounce || 0.4) : 0; p.vx *= 0.7; }
              break;
            case 'thrown': this.dropItem(p.item, p.x + 4, p.y + 4, -pvx * 0.15, -80); remove = true; break;
            default: remove = true; this.puff(p.x, p.y, 4, { c: '#9ff', sp: 60, life: 0.2 });
          }
        }
      }
      if (!remove && p.portalCD <= 0) this.checkPortals(p);
      if (!remove && (overlapTiles(L, p.x, p.y, p.w, p.h, q => q.lava) || p.x < -20 || p.x > this.pw + 20 || p.y < -20 || p.y > this.ph + 20)) {
        if (p.type === 'bomb') this.explode(p);
        remove = true;
      }
      if (!remove) {
        for (const v of this.fighters) {
          if (v.dead || v.invulnT > 0 || p.hitIds.has(v.id)) continue;
          if (v.id === p.owner && !(p.type === 'bomb' && p.t > 0.3)) continue;
          if (!rectsOverlap(p, hurtBox(v))) continue;
          if (p.type === 'bomb') { this.explode(p); remove = true; break; }
          p.hitIds.add(v.id);
          const sx = Math.sign(p.vx) || 1;
          let dir;
          if (Math.abs(p.vy) > Math.abs(p.vx) * 1.5) dir = [sx * 0.3, Math.sign(p.vy)];
          else dir = [sx * Math.cos(0.45), -Math.sin(0.45)];
          this.hitFighter(this.get(p.owner) || null, v, p, dir);
          if (p.type === 'thrown') { this.dropItem(p.item, p.x + 4, p.y + 4, -p.vx * 0.2, -120); remove = true; }
          else if (p.type !== 'boomerang') remove = true;
          break;
        }
      }
      if (remove) this.projectiles.splice(k, 1);
    }
  }

  // ---------- particles

  puff(x, y, n, o = {}) {
    if (this.particles.length > 700) return;
    for (let i = 0; i < n; i++) {
      const a = o.up ? -Math.PI * Math.random() : Math.random() * Math.PI * 2;
      const s = (o.sp || 60) * (0.3 + Math.random() * 0.7);
      this.particles.push({
        kind: 'dot', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: o.g ?? 0,
        life: (o.life || 0.4) * (0.6 + Math.random() * 0.4), max: o.life || 0.4,
        c: o.c, colorIdx: o.colorIdx, size: o.size || 1,
      });
    }
  }

  updateParticles(dt) {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      if (p.kind === 'ring') { p.r += p.vr * dt; continue; }
      p.vy += (p.g || 0) * dt;
      p.vx *= Math.pow(0.1, dt); if (!p.g) p.vy *= Math.pow(0.1, dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }

  // ---------- main step

  step(getInput) {
    const dt = STEP;
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.freeze > 0) { this.freeze -= dt; this.updateParticles(dt * 0.25); return; }
    this.time += dt;
    this.updateMovers(dt);
    const L = this.level;
    for (const f of this.fighters) {
      // always read input (so press edges don't pile up while dead or frozen)
      let inp = getInput(f.id) || NO_INPUT;
      if (this.locked) inp = NO_INPUT;
      if (f.dead) {
        f.respawnT -= dt;
        if (f.respawnT <= 0 && (this.mode !== 'match' || f.stocks > 0)) this.respawn(f);
        continue;
      }
      updateFighter(this, f, inp, dt);
      if (f.dead) continue;
      // after movement: lava, crumbling floors, portals, safety
      if (overlapTiles(L, f.x + 1, f.y + 3, f.w - 2, f.h - 3, p => p.lava)) {
        const x = f.cx, y = f.y + f.h;
        this.kill(f, 'lava');
        this.puff(x, y, 24, { c: '#ffb347', sp: 160, life: 0.7, up: true, g: 400 });
        this.shake(4, 0.3);
        continue;
      }
      if (f.grounded) eachTileUnderFeet(L, f, (tx, ty, id) => { if (TP[id].crumble) this.touchCrumble(tx, ty); });
      this.checkPortals(f);
      if (embedded(L, f)) this.unstick(f);
      if (f.x < -T || f.x > this.pw + T || f.y < -2 * T || f.y > this.ph + 2 * T) { this.respawn(f); }
    }
    this.updateProjectiles(dt);
    this.updateItems(dt);
    this.updateTiles(dt);
    this.updateParticles(dt);
    this.checkEnd();
  }

  unstick(f) {
    const ox = f.x, oy = f.y;
    for (let d = 1; d <= 14; d++) {
      for (const [dx, dy] of [[0, -d], [d, 0], [-d, 0], [0, d], [d, -d], [-d, -d]]) {
        f.x = ox + dx; f.y = oy + dy;
        if (!embedded(this.level, f)) return;
      }
    }
    f.x = ox; f.y = oy;
    this.respawn(f);
  }

  contenders() { return this.fighters.filter(f => !(this.mode === 'match' && f.dead && f.stocks <= 0)); }

  checkEnd() {
    if (this.mode !== 'match' || this.over || this.fighters.length < 2) return;
    const alive = this.contenders();
    if (alive.length <= 1) {
      this.over = true;
      this.winnerId = alive.length ? alive[0].id : null;
      this.emit('game', { winner: this.winnerId });
    }
  }
}
