// Playable characters, drawn live from a rig: the head and torso are pixel parts from the drawings in
// tools/sprites/source, arms and legs are brush strokes through two-bone IK. Same rig as
// tools/sprites/rig.py (which makes the sprite sheets); the data comes from sprites/characters/rigs.json.
// Frames are in "sprite pixels", which are half a game pixel (the game canvas is drawn at 2x).

export const CHARACTERS = [
  ['gopnik', 'Gopnik'], ['furi', 'Furi'], ['ninjinja', 'Ninjinja'], ['carchi', 'Carchi'], ['baba', 'Baba'],
  ['baqn', 'Baqn'], ['darvenqk', 'Darvenqk'], ['demo', 'Demo'], ['gushti', 'Gushti'], ['ivan', 'Ivan'],
  ['kon', 'Kon'], ['maistora', 'Maistora'], ['marin3', 'Marin'], ['mister', 'Mister'], ['terorqga', 'Terorqga'],
  ['turtleboi', 'Turtleboi'], ['uruspiq', 'Uruspiq'], ['asd', 'Asd'], ['berus', 'Berus'], ['shadow', 'Shadow'],
];
export const CHAR_IDS = CHARACTERS.map(c => c[0]);
export const charName = (id) => (CHARACTERS.find(c => c[0] === id) || [0, 'Ninja'])[1];

// frame size and anchor (the point between the feet, on the ground)
export const FW = 72, FH = 64, AX = 36, GY = 54;
const OUTLINE = '#1a1222';

let RIGS = null, loading = null;
const rigs = new Map();
export function loadCharacters(base = '') {
  if (!loading) {
    loading = fetch(base + 'sprites/characters/rigs.json')
      .then(r => r.json())
      .then(d => { RIGS = d; for (const id of Object.keys(d.chars)) rigs.set(id, new Rig(d.chars[id])); return true; })
      .catch(() => false);
  }
  return loading;
}
export const charsReady = () => !!RIGS;
export const rigFor = (id) => rigs.get(id) || null;

// ---------------------------------------------------------------- colours
const hexc = (h) => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const pack = (c) => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
const unpack = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255];
function shade(c, f = 0.62) {   // far limbs: darker, slightly cooler (same as rig.py)
  let [r, g, b] = c;
  r *= f; g *= f; b *= f; b = Math.min(255, b + 10); r = Math.max(0, r - 4);
  return [r | 0, g | 0, b | 0];
}
const pyRound = (v) => (Math.abs(v - Math.trunc(v)) === 0.5 ? 2 * Math.round(v / 2) : Math.round(v));   // Python's round()

// ---------------------------------------------------------------- pixel buffer
class Buf {
  constructor(w = FW, h = FH) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  put(x, y, v) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = v; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  disc(cx, cy, r, v) {
    const x0 = Math.floor(cx - r - 1), x1 = Math.ceil(cx + r + 1), y0 = Math.floor(cy - r - 1), y1 = Math.ceil(cy + r + 1);
    const rr = r * r + 1e-6;
    let hit = false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rr) { this.put(x, y, v); hit = true; }
    }
    if (!hit) this.put(Math.floor(cx), Math.floor(cy), v);
  }
  stroke(pts, prof, step = 0.2) {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    total = total || 1e-6;
    let s0 = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.floor(L / step));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const [r, v] = prof(s0 + L * t, total);
        this.disc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r, v);
      }
      s0 += L;
    }
  }
  poly(pts, v) {
    let ymin = Infinity, ymax = -Infinity;
    for (const p of pts) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    for (let y = Math.floor(ymin); y <= Math.ceil(ymax); y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= yc && yc < y2) || (y2 <= yc && yc < y1)) xs.push(x1 + (yc - y1) * (x2 - x1) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) this.put(x, y, v);
      }
    }
  }
  // draw fn(tmp) on top, with a 1px line of colour sep where it lies over something of a similar colour
  layer(fn, sep, keepOut) {
    const tmp = new Buf(this.w, this.h);
    const ret = fn(tmp);
    const W = this.w, D = this.d, T = tmp.d;
    if (sep) {
      for (let i = 0; i < T.length; i++) {
        if (!T[i]) continue;
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const qx = x + dx, qy = y + dy;
          if (qx < 0 || qy < 0 || qx >= W || qy >= this.h) continue;
          const j = qy * W + qx;
          if (T[j] || !D[j]) continue;
          if (keepOut.some(([kx, ky, kr]) => (qx + 0.5 - kx) ** 2 + (qy + 0.5 - ky) ** 2 <= kr * kr)) continue;
          const a = unpack(T[i]), c = unpack(D[j]);
          if (Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2]) > 150) continue;
          D[j] = sep;
        }
      }
    }
    for (let i = 0; i < T.length; i++) if (T[i]) D[i] = T[i];
    return ret;
  }
  blit(part, ox, oy) {
    const { rows, cols } = part;
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      for (let i = 0; i < r.length; i++) { const v = cols[r[i]]; if (v) this.put(ox + i, oy + j, v); }
    }
  }
}

function ik(a, t, l1, l2, bend) {
  const dx = t[0] - a[0], dy = t[1] - a[1];
  let d = Math.hypot(dx, dy);
  d = Math.max(1e-4, Math.min(d, l1 + l2 - 1e-4));
  const ang = Math.atan2(dy, dx);
  const A = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const j1 = [a[0] + l1 * Math.cos(ang + A), a[1] + l1 * Math.sin(ang + A)];
  const j2 = [a[0] + l1 * Math.cos(ang - A), a[1] + l1 * Math.sin(ang - A)];
  let j = (j1[0] - j2[0]) * bend > 0 ? j1 : j2;
  if (Math.abs(j1[0] - j2[0]) < 1e-6) j = (j1[1] - j2[1]) * bend < 0 ? j1 : j2;
  return [j, [a[0] + d * Math.cos(ang), a[1] + d * Math.sin(ang)]];
}

// ---------------------------------------------------------------- the rig
class Rig {
  constructor(s) {
    this.s = s;
    this.id = s.name;
    const part = (p) => {
      const cols = {};
      'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').forEach((ch, i) => { if (p.pal[i]) cols[ch] = pack(hexc(p.pal[i])); });
      return { x: p.x, y: p.y, rows: p.rows, cols };
    };
    this.head = part(s.head); this.torso = part(s.torso);
    this.hipH = s.groundSrc - s.hip[1];
    this.ankleH = s.leg.ankleH;
    this.L = this.hipH - this.ankleH;
    this.l1 = this.L * (s.leg.thighFrac || 0.5); this.l2 = this.L - this.l1;
    this.A = s.arm.upper + s.arm.fore;
    this.outline = s.outline || OUTLINE;
    this.sep = pack(hexc(this.outline));
    this.tints = new Map();
    // height above the ground, for things drawn over the head
    this.top = this.hipH + (s.hip[1] - Math.min(s.head.y, s.torso.y));
  }
  tint(hex, far) {
    const k = hex + (far ? '1' : '0');
    let v = this.tints.get(k);
    if (v === undefined) {
      const fm = this.s.farMap || {};
      v = pack(far ? (fm[hex] ? hexc(fm[hex]) : shade(hexc(hex))) : hexc(hex));
      this.tints.set(k, v);
    }
    return v;
  }
  profile(segs, far) {
    return (s) => {
      for (const [until, r, col] of segs) if (until === null || s <= until) return [r, this.tint(col, far)];
      const l = segs[segs.length - 1];
      return [l[1], this.tint(l[2], far)];
    };
  }
  leg(b, hip, [x, lift, toe], far) {
    const leg = this.s.leg;
    const at = [hip[0] + x * this.L, GY - this.ankleH - lift * this.L];
    const [knee, ankle] = ik(hip, at, this.l1, this.l2, +1);
    b.stroke([hip, knee, ankle], this.profile(leg.profile, far));
    const sh = leg.shoe, col = this.tint(sh.color, far);
    const bk = sh.back, t = sh.toe, h = sh.h, inset = sh.inset || 0;
    const a = toe * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const tf = (pts) => pts.map(([px, py]) => [ankle[0] + px * ca - py * sa, ankle[1] + px * sa + py * ca]);
    b.poly(tf([[-bk + inset, 0], [t - 1 - inset, 0], [t, h * 0.5], [t, h], [-bk, h]]), col);
    if (sh.sole) b.poly(tf([[-bk, h - 1], [t, h - 1], [t, h], [-bk, h]]), this.tint(sh.sole, far));
    return [knee, ankle];
  }
  arm(b, sh, [x, y], far) {
    const arm = this.s.arm;
    const [elbow, hand] = ik(sh, [sh[0] + x * this.A, sh[1] + y * this.A], arm.upper, arm.fore, -1);
    b.stroke([sh, elbow, hand], this.profile(arm.profile, far));
    b.disc(hand[0], hand[1], arm.handR || 1.0, this.tint(arm.hand, far));
    return hand;
  }

  // pose: { dx, bob, lean, head:[x,y], near:[x,lift,toe], far:[...], armN:[x,y], armF:[x,y], run }
  // (feet as fractions of leg length from the hip, hands as fractions of arm length from the shoulder)
  draw(pose) {
    const s = this.s, b = new Buf();
    const hipF = [AX + (pose.dx || 0), GY - this.hipH + pose.bob];
    const lean = pose.lean || 0;
    const tdx = Math.max(-1, Math.min(1, lean));
    const ox = hipF[0] - s.hip[0] + tdx, oy = hipF[1] - s.hip[1];
    const to = (p) => [p[0] + ox, p[1] + oy];
    const shN = to(s.shoulderNear), shF = to(s.shoulderFar);
    const hipN = [hipF[0] + s.leg.hipNear, hipF[1]], hipB = [hipF[0] + s.leg.hipFar, hipF[1]];
    const ctx = { pose, to, hip: hipF };
    const extras = (layer) => { for (const e of s.extras) if (e.layer === layer) EXTRAS[e.type](b, ctx, e, this); };

    extras('back');
    const handF = this.arm(b, shF, pose.armF, true);
    const [kf, af] = this.leg(b, hipB, pose.far, true);
    const [kn, an] = b.layer((t) => this.leg(t, hipN, pose.near, false), this.sep, [[hipN[0], hipN[1], 3.5]]);
    ctx.knees = [kn, kf]; ctx.ankles = [an, af];
    extras('under');
    b.blit(this.torso, pyRound(ox + this.torso.x), pyRound(oy + this.torso.y));
    const hd = pose.head || [0, 0];
    b.blit(this.head, pyRound(ox + this.head.x + (lean - tdx) + hd[0]), pyRound(oy + this.head.y + hd[1]));
    extras('mid');
    const hand = b.layer((t) => this.arm(t, shN, pose.armN, false), this.sep, [[shN[0], shN[1], s.arm.sepKeep || 2.6]]);
    extras('front');
    return { buf: b, hand, handFar: handF, sh: shN };
  }
}

// ---------------------------------------------------------------- costume pieces (same as chars.py)
const EXTRAS = {
  robe(b, ctx, e) {
    const hip = ctx.hip, [kn, kf] = ctx.knees, [an, af] = ctx.ankles;
    const t = hip[1] - e.top, h = Math.max(kn[1], kf[1]) + e.drop;
    const xs = [kn[0], kf[0], an[0] * 0.3 + kn[0] * 0.7, af[0] * 0.3 + kf[0] * 0.7];
    let lo = Math.min(...xs) - e.pad, hi = Math.max(...xs) + e.pad;
    lo = Math.min(lo, hip[0] - e.back); hi = Math.max(hi, hip[0] + e.front);
    b.poly([[hip[0] - e.back, t], [hip[0] + e.front, t], [hi, h], [lo, h]], pack(hexc(e.color)));
    if (e.trim) {
      const tc = pack(hexc(e.trim)), end = e.trimLen == null ? h : Math.min(h, t + e.trimLen);
      for (let i = Math.trunc(t) + 1; i < Math.trunc(end); i++) {
        const u = (i - t) / Math.max(1, h - t);
        const x = hip[0] + e.front + (hi - hip[0] - e.front) * u - 1.5;
        for (let k = 0; k < e.trimW; k++) b.put(pyRound(x) - k, i, tc);
      }
    }
    if (e.hem) {
      const hc = pack(hexc(e.hem)), y = pyRound(h) - 1;
      for (let x = pyRound(lo); x <= pyRound(hi); x++) if (b.get(x, y)) b.put(x, y, hc);
    }
  },
  scarf(b, ctx, e) {
    const pose = ctx.pose, [x0, y0] = ctx.to(e.at), L = e.length, col = pack(hexc(e.color));
    const wave = (pose.bob % 2) * 0.8;
    const pts = pose.run
      ? [[x0, y0], [x0 - L * 0.4, y0 + 1.5 + wave], [x0 - L * 0.75, y0 + 1.0 - wave], [x0 - L, y0 + 2.2]]
      : [[x0, y0], [x0 - 1.5, y0 + L * 0.5], [x0 - 2.5 - wave * 0.5, y0 + L]];
    b.stroke(pts, () => [e.width, col]);
  },
  tail(b, ctx, e) {
    const pose = ctx.pose, [x0, y0] = ctx.to(e.at), col = pack(hexc(e.color));
    const sw = (pose.bob - 1) * 0.8;
    const pts = pose.run
      ? [[x0, y0], [x0 - 4, y0 + 1], [x0 - 8, y0 - 0.5 + sw], [x0 - 10.5, y0 - 3 + sw], [x0 - 10, y0 - 5.5 + sw]]
      : [[x0, y0], [x0 - 3, y0 + 3], [x0 - 6.5, y0 + 3.5 + sw * 0.5], [x0 - 9, y0 + 1 + sw], [x0 - 9.5, y0 - 2.5 + sw]];
    b.stroke(pts, (s, tot) => [e.width * (1 - 0.45 * s / Math.max(tot, 1)), col]);
  },
  cape(b, ctx, e) {   // carchi's cape
    const pose = ctx.pose, to = ctx.to, run = !!pose.run;
    const flare = pose.cape != null ? pose.cape : run ? 3.5 : 0;
    const wob = (pose.bob % 2) * 0.6;
    const [sx, sy] = to([11.0, 11.5]), [fx, fy] = to([16.5, 11.5]);
    const hem = 25.6 - (run ? 1.8 : 0);
    const [hx, hy] = to([6.5, hem]);
    b.poly([[sx, sy], [fx, fy], [fx - 1, fy + 3], [to([13.5, hem])[0] - flare * 0.4, hy], [hx - flare - wob, hy - flare * 0.35], [sx - 1.5 - flare * 0.5, sy + 5]], pack(hexc(e.color)));
    b.poly([[sx + 1, sy + 2], [fx - 1.5, fy + 2], [to([13.0, hem])[0] - flare * 0.4, hy - 1], [to([10.5, hem])[0] - flare * 0.6, hy - 1]], pack(hexc(e.inner)));
  },
};

// ---------------------------------------------------------------- frames as canvases (cached)
const cache = new Map();
function key(id, p) {
  const r = (v) => Math.round(v * 20);
  return id + '|' + [p.dx || 0, p.bob, p.lean || 0, ...(p.head || [0, 0]), ...p.near, ...p.far, ...p.armN, ...p.armF, p.run ? 1 : 0].map(r).join(',');
}
// Returns { canvas, hand: [x, y], handFar } in frame pixels (FW x FH, anchor AX, GY), or null if not loaded.
export function charFrame(id, pose) {
  const rig = rigs.get(id);
  if (!rig) return null;
  const k = key(id, pose);
  let f = cache.get(k);
  if (f) return f;
  const { buf, hand, handFar, sh } = rig.draw(pose);
  const cv = document.createElement('canvas');
  cv.width = FW; cv.height = FH;
  const img = new ImageData(new Uint8ClampedArray(buf.d.buffer.slice(0)), FW, FH);
  cv.getContext('2d').putImageData(img, 0, 0);
  f = { canvas: cv, hand, handFar, sh, rig };
  if (cache.size > 800) cache.clear();
  cache.set(k, f);
  return f;
}

// The designed idle and run animations (from tools/sprites/anim.py)
export function animPose(name, t) {
  if (!RIGS) return null;
  const frames = RIGS.anims[name], fps = RIGS.fps[name];
  return frames[Math.floor(t * fps) % frames.length];
}

// A canvas of one idle frame with the outline: for the phone, lobby and results.
export function previewCanvas(id, t = 0, scale = 1) {
  const p = animPose('idle', t);
  const f = p && charFrame(id, p);
  if (!f) return null;
  const cv = document.createElement('canvas');
  cv.width = FW * scale; cv.height = FH * scale;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const sil = silhouette(f.canvas, f.rig.outline);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) c.drawImage(sil, dx * scale, dy * scale, FW * scale, FH * scale);
  c.drawImage(f.canvas, 0, 0, FW * scale, FH * scale);
  return cv;
}

export function silhouette(src, color, out) {
  const cv = out || document.createElement('canvas');
  if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
  const c = cv.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, cv.width, cv.height);
  c.drawImage(src, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height);
  c.globalCompositeOperation = 'source-over';
  return cv;
}

// ---------------------------------------------------------------- the game's poses -> the rig
// The game describes poses for its 13 px ninja (see poseFor in render.js): joints relative to the feet,
// in game pixels. Feet become fractions of leg length, hands fractions of arm length, so each
// character keeps its own proportions.
export function mapPose(P, rig) {
  const lift = (y) => -y / 4;
  const foot = (f, back) => {
    const l = lift(f[1]);
    return [(f[0] - P.hip[0]) / 4, l, l > 0.05 ? (back ? 40 : 12) : 0];
  };
  const shF = [P.sh[0] + 2, P.sh[1] + 1], shB = [P.sh[0] - 2, P.sh[1] + 1];
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  return {
    dx: Math.round(P.hip[0] * 2),
    bob: Math.round((P.hip[1] + 4) * rig.hipH / 4),
    lean: Math.round((P.sh[0] - P.hip[0]) * 2),
    head: [clamp(Math.round((P.head[0] - P.sh[0]) * 2), 3), clamp(Math.round((P.head[1] - P.sh[1] + 3) * 2), 3)],
    near: foot(P.fF, false), far: foot(P.fB, true),
    armN: P.swingAng != null && P.weapon ? [Math.cos(P.swingAng) * 0.9, Math.sin(P.swingAng) * 0.9] : [(P.hF[0] - shF[0]) / 5, (P.hF[1] - shF[1]) / 5],
    armF: [(P.hB[0] - shB[0]) / 5, (P.hB[1] - shB[1]) / 5],
  };
}
