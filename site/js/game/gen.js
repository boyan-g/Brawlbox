// Rule-based random arena generator.
//
// Every level is a closed box, mirrored left/right so no spawn is better than another.
// Steps: shell -> floor profile -> pits -> zones (reserved space) -> pillars -> platforms
// (each new platform is placed within jump reach of an existing surface) -> special tiles ->
// portals / moving platforms -> spawns / item spots -> validation with the nav graph
// (every spawn reachable from every other, no spot you can get stuck in, most of the level usable).
// A failed attempt is retried with the next sub-seed, so a seed code always gives the same level.

import { T, ARENAS } from './const.js';
import { TL, TP } from './tiles.js';
import { Level } from './level.js';
import { makeRng } from './rng.js';
import { buildNav, reachable, nodeAt } from './nav.js';

export const THEMES = {
  temple: {
    name: 'Sunken Temple', pit: 0.55, pitKind: 'lava',
    plat: { oneway: 5, solid: 3, crumble: 1, bounce: 0.6, slime: 0.6 },
    floor: { none: 6, slime: 1 }, pillars: 0.65, breakables: 0.9, spikes: 0.5, icicles: 0,
    springs: 0.5, portals: 0.6, movers: 0.35, flip: 0, low: 0, wind: 0,
  },
  frost: {
    name: 'Frost Cavern', pit: 0.5, pitKind: 'spikes',
    plat: { oneway: 3, solid: 3, ice: 4, crumble: 1.5 },
    floor: { ice: 3, none: 2 }, pillars: 0.5, breakables: 0.5, spikes: 0.5, icicles: 0.85,
    springs: 0.5, portals: 0.2, movers: 0.3, flip: 0, low: 0, wind: 0,
  },
  forge: {
    name: 'Iron Forge', pit: 0.75, pitKind: 'lava',
    plat: { oneway: 4, solid: 3, conveyor: 2.5, crumble: 0.5 },
    floor: { conveyor: 2, none: 3 }, pillars: 0.5, breakables: 0.6, spikes: 0.45, icicles: 0,
    springs: 0.4, portals: 0.15, movers: 0.6, flip: 0, low: 0, wind: 0.65,
  },
  sky: {
    name: 'Sky Garden', pit: 0.25, pitKind: 'spikes',
    plat: { oneway: 6, solid: 2, bounce: 2.5, slime: 0.4 },
    floor: { bounce: 1, none: 5 }, pillars: 0.3, breakables: 0.6, spikes: 0.3, icicles: 0,
    springs: 0.8, portals: 0.2, movers: 0.8, flip: 0, low: 0.6, wind: 0.35,
  },
  lab: {
    name: 'Void Lab', pit: 0.4, pitKind: 'lava',
    plat: { oneway: 4, solid: 3, bounce: 1, conveyor: 1 },
    floor: { none: 4, conveyor: 1 }, pillars: 0.5, breakables: 0.7, spikes: 0.4, icicles: 0,
    springs: 0.4, portals: 0.8, movers: 0.5, flip: 0.7, low: 0, wind: 0,
  },
};
export const THEME_KEYS = Object.keys(THEMES);

// Level styles: how much of everything. Each value scales the theme's own odds (1 = as the theme says).
//   floor: [height steps, max height]   pit/zones/...: multipliers   plat: [min, max] platforms   platLen: [min, max]
//   special: odds of the non-plain platforms (crumble, bounce, slime, ice, conveyor), a number or per type
//   rolls: how many tries for pits, spikes and movers   minPlaced / minNodes: what a level needs to be accepted
// 'wild' is the original generator: a code without a style still makes exactly the same level.
export const MOODS = {
  clean: {
    name: 'Clean', about: 'Flat floor, a few plain platforms, no hazards',
    floor: [[0], 0], pit: 0, bridge: 0, zones: 0, pillars: 0.35, plat: [4, 5], platLen: [5, 9], special: 0, floorSpecial: 0,
    ledges: 0.3, springs: 0, breakables: 0.35, spikes: 0, icicles: 0, movers: 0, portals: 0, rolls: 1, minPlaced: 3, minNodes: 45,
  },
  calm: {
    name: 'Calm', about: 'Gentle floor, mostly plain platforms, the odd hazard',
    floor: [[-1, 0, 0, 0, 1], 2], pit: 0.35, bridge: 0.85, zones: 0.3, pillars: 0.5, plat: [4, 6], platLen: [4, 8], special: 0.3, floorSpecial: 0.35,
    ledges: 0.45, springs: 0.5, breakables: 0.6, spikes: 0.25, icicles: 0.3, movers: 0.35, portals: 0.35, rolls: 1, minPlaced: 3, minNodes: 60,
  },
  balanced: {
    name: 'Balanced', about: 'A bit of everything, not too much',
    floor: [[-1, -1, 0, 0, 0, 1, 1], 3], pit: 0.65, bridge: 0.65, zones: 0.6, pillars: 0.75, plat: [5, 7], platLen: [3, 8], special: 0.6, floorSpecial: 0.6,
    ledges: 0.5, springs: 0.8, breakables: 0.8, spikes: 0.6, icicles: 0.6, movers: 0.65, portals: 0.65, rolls: 1, minPlaced: 4, minNodes: 75,
  },
  wild: {
    name: 'Wild', about: 'The original: anything the theme has',
    floor: [[-2, -1, 0, 0, 0, 1, 2], 4], pit: 1, bridge: 0.45, zones: 1, pillars: 1, plat: [5, 8], platLen: [3, 8], special: 1, floorSpecial: 1,
    ledges: 0.55, springs: 1, breakables: 1, spikes: 1, icicles: 1, movers: 1, portals: 1, rolls: 1, minPlaced: 4, minNodes: 90,
  },
  chaos: {
    name: 'Chaos', about: 'Everything, turned up',
    floor: [[-2, -1, 0, 1, 2], 4], pit: 1.5, bridge: 0.35, zones: 1.7, pillars: 1.4, plat: [7, 10], platLen: [3, 7], special: 1.8, floorSpecial: 2,
    ledges: 0.7, springs: 1.6, breakables: 1.5, spikes: 1.6, icicles: 1.5, movers: 1.7, portals: 1.5, rolls: 2, minPlaced: 5, minNodes: 90,
  },
  playground: {
    name: 'Playground', about: 'Springs, bouncers, movers and portals; nothing that hurts',
    floor: [[-1, 0, 0, 0, 1], 2], pit: 0, bridge: 0, zones: 1.4, pillars: 0.5, plat: [6, 8], platLen: [3, 8],
    special: { bounce: 2.5, slime: 1.5, crumble: 0.3, ice: 1, conveyor: 1 }, addPlat: { bounce: 1.2 }, floorSpecial: 1.2, addFloor: { bounce: 1 },
    ledges: 0.6, springs: 2, breakables: 1.2, spikes: 0, icicles: 0, movers: 1.7, portals: 1.6, rolls: 1, minPlaced: 4, minNodes: 75,
  },
  danger: {
    name: 'Danger', about: 'Fewer platforms, lots of spikes and lava',
    floor: [[-1, 0, 0, 0, 1], 2], pit: 1.7, bridge: 0.75, zones: 0.4, pillars: 1.2, plat: [4, 6], platLen: [3, 7],
    special: { crumble: 2.5, bounce: 0.5, slime: 0.5, ice: 0.6, conveyor: 0.6 }, floorSpecial: 0.5,
    ledges: 0.5, springs: 0.6, breakables: 0.5, spikes: 2.2, icicles: 1.6, movers: 0.6, portals: 0.4, rolls: 2, minPlaced: 3, minNodes: 65,
  },
};
export const MOOD_KEYS = Object.keys(MOODS);

const MIRROR = { [TL.CONV_L]: TL.CONV_R, [TL.CONV_R]: TL.CONV_L, [TL.SPIKE_L]: TL.SPIKE_R, [TL.SPIKE_R]: TL.SPIKE_L };
const mirrorTile = id => MIRROR[id] ?? id;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function generate(seed, opts = {}) {
  // A level code is "SEED", optionally with an arena size, a style and/or a theme in front:
  // "K7F2Q", "frost-K7F2Q", "calm-K7F2Q", "huge-chaos-frost-K7F2Q". No size means Normal, no style means Wild.
  const parts = String(seed || 'BRAWL').trim().split('-');
  let forced = opts.theme && THEMES[opts.theme] ? opts.theme : null;
  let size = opts.size && ARENAS[opts.size] ? opts.size : 'normal';
  let mood = opts.mood && MOODS[opts.mood] ? opts.mood : 'wild';
  while (parts.length > 1) {
    const w = parts[0].toLowerCase();
    if (ARENAS[w]) { size = w; parts.shift(); }
    else if (MOODS[w]) { mood = w; parts.shift(); }
    else if (THEMES[w]) { forced = w; parts.shift(); }
    else break;
  }
  const seedStr = parts.join('-').toUpperCase();
  const baseRng = makeRng(seedStr);
  const picked = baseRng.pick(THEME_KEYS);
  const theme = forced || picked;
  const code = (size !== 'normal' ? size + '-' : '') + (mood !== 'wild' ? mood + '-' : '') + (forced && forced !== picked ? forced + '-' : '') + seedStr;
  const A = ARENAS[size];
  const finish = (L, attempts) => { L.seed = code; L.size = size; L.mood = mood; L.name = THEMES[theme].name; L.attempts = attempts; L.dirty = []; return L; };
  for (let attempt = 0; attempt < 60; attempt++) {
    const rng = makeRng(seedStr + '#' + attempt);
    const L = tryGenerate(rng, theme, A, MOODS[mood]);
    if (L) return finish(L, attempt + 1);
  }
  return finish(fallback(theme, A), -1);
}

function tryGenerate(rng, themeKey, A, M = MOODS.wild) {
  const TH = THEMES[themeKey];
  // the style's platform and floor odds
  const plainType = k => k === 'oneway' || k === 'solid';
  const platW = {}, floorW = {};
  for (const [k, v] of Object.entries(TH.plat)) platW[k] = plainType(k) ? v : v * (typeof M.special === 'object' ? (M.special[k] ?? 1) : M.special);
  for (const [k, v] of Object.entries(M.addPlat || {})) platW[k] = (platW[k] || 0) + v;
  for (const [k, v] of Object.entries(TH.floor)) floorW[k] = k === 'none' ? v : v * M.floorSpecial;
  for (const [k, v] of Object.entries(M.addFloor || {})) floorW[k] = (floorW[k] || 0) + v;
  const W = A.w, H = A.h;
  const MID = W / 2;              // columns 0..MID-1 are the left half
  const FLOOR = H - 3;            // top row of a flat floor
  const mx = x => W - 1 - x;      // mirror column
  // How much bigger than the Normal arena (all exactly 1 for Normal, so Normal levels never change)
  const kx = W / 48, ky = H / 25, ka = kx * ky;
  const L = new Level(W, H);
  L.theme = themeKey;
  const reserved = new Uint8Array(W * H);          // cells platforms must not use
  const set = (x, y, v) => { L.set(x, y, v); L.set(mx(x), y, mirrorTile(v)); };
  const get = (x, y) => L.get(x, y);
  const empty = (x, y) => get(x, y) === TL.EMPTY;
  const reserve = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L.inside(x, y)) { reserved[y * W + x] = 1; reserved[y * W + mx(x)] = 1; } };

  // ---- shell
  for (let x = 0; x < W; x++) { L.set(x, 0, TL.SOLID); L.set(x, H - 1, TL.SOLID); L.set(x, H - 2, TL.SOLID); }
  for (let y = 0; y < H; y++) { L.set(0, y, TL.SOLID); L.set(W - 1, y, TL.SOLID); }

  // ---- floor profile (left half, mirrored)
  const ft = new Array(W).fill(FLOOR);
  let x = 1, h = rng.int(0, 2);
  while (x < MID) {
    const len = rng.int(3, Math.round(8 * kx));
    const nh = clamp(h + rng.pick(M.floor[0]), 0, Math.round(M.floor[1] * ky));
    for (let i = 0; i < len && x < MID; i++) ft[x++] = FLOOR - nh;
    h = nh;
  }
  for (let c = 1; c < MID; c++) { ft[mx(c)] = ft[c]; for (let y = ft[c]; y <= H - 3; y++) set(c, y, TL.SOLID); }

  // ---- pits
  const pitCols = new Set();
  for (let pi = 0; pi < Math.max(1, Math.round(ka * 0.6 * M.rolls)); pi++) if (rng.chance(TH.pit * M.pit)) {
    let cols = [];
    if (rng.chance(0.5)) { const half = rng.int(2, 3); for (let c = MID - half; c < MID; c++) cols.push(c); }
    else { const wd = rng.int(3, 5), x0 = rng.int(5, MID - 3 - wd); for (let c = x0; c < x0 + wd; c++) cols.push(c); }
    const left = cols[0] - 1, right = cols[cols.length - 1] + 1;
    for (const c of cols) {
      pitCols.add(c); pitCols.add(mx(c));
      for (let y = 1; y <= H - 2; y++) if (get(c, y) !== TL.EMPTY && y < H - 2) set(c, y, TL.EMPTY);
      if (TH.pitKind === 'lava') { set(c, H - 3, TL.LAVA); set(c, H - 2, TL.LAVA); }
      else { set(c, H - 3, TL.SPIKE_U); set(c, H - 2, TL.SOLID); }
    }
    // keep the pit sides solid down to the base
    for (const c of [left, right]) if (c >= 1 && c < MID) for (let y = ft[c]; y <= H - 2; y++) set(c, y, TL.SOLID);
    if (rng.chance(M.bridge)) {
      const by = Math.max(ft[left], ft[right < MID ? right : left]);
      for (const c of cols) set(c, by, rng.chance(0.75) ? TL.CRUMBLE : TL.BREAK);
    }
  }

  // ---- zones (reserve their space before platforms)
  if (rng.chance(TH.flip * M.zones)) {
    const k = rng.int(4, Math.round(6 * kx)), zr = rng.int(5, 7);
    L.zones.push({ type: 'flip', x: (MID - k) * T, y: T, w: 2 * k * T, h: zr * T });
    reserve(MID - k - 1, 1, MID - 1, zr + 2);
  }
  if (rng.chance(TH.low * M.zones)) {
    const k = rng.int(Math.round(6 * kx), Math.round(9 * kx)), y0 = rng.int(2, 5), y1 = rng.int(Math.round(13 * ky), Math.round(17 * ky));
    L.zones.push({ type: 'low', x: (MID - k) * T, y: y0 * T, w: 2 * k * T, h: (y1 - y0) * T });
  }
  const fans = [];
  for (let wi = 0; wi < Math.round(kx); wi++) if (rng.chance(TH.wind * M.zones)) {
    for (let tries = 0; tries < 20; tries++) {
      const c = rng.int(3, MID - 4);
      if (pitCols.has(c) || pitCols.has(c + 1) || ft[c] !== ft[c + 1]) continue;
      if (wi > 0 && (reserved[(ft[c] - 2) * W + c] || reserved[(ft[c] - 2) * W + c + 1])) continue;
      const top = Math.max(3, ft[c] - rng.int(9, 12));
      fans.push({ c, y: ft[c], top });
      reserve(c - 1, top, c + 2, ft[c] - 1);
      break;
    }
  }

  // ---- pillars
  const pillars = [];
  for (let pli = 0; pli < Math.round(kx); pli++) if (rng.chance(TH.pillars * M.pillars)) {
    for (let tries = 0; tries < 20; tries++) {
      const px = rng.int(5, MID - 5), pw = rng.int(1, 2);
      let bad = pillars.some(p => px + pw + 2 >= p.x0 && px - 2 <= p.x1);
      for (let c = px - 1; c <= px + pw; c++) if (pitCols.has(c) || reserved[(FLOOR - 2) * W + c]) bad = true;
      if (bad) continue;
      if (rng.chance(0.6)) {
        const ph = rng.int(3, 5), top = Math.min(ft[px], ft[px + pw - 1]) - ph;
        for (let c = px; c < px + pw; c++) for (let y = top; y < ft[c]; y++) set(c, y, TL.SOLID);
        pillars.push({ x0: px, x1: px + pw - 1, y0: top, y1: FLOOR, floor: true });
        if (rng.chance(TH.spikes * M.spikes * 0.6)) for (let y = top + 1; y < top + 3; y++) set(px, y, TL.SPIKE_L);
      } else {
        const ph = rng.int(3, 5);
        for (let c = px; c < px + pw; c++) for (let y = 1; y <= ph; y++) set(c, y, TL.SOLID);
        if (rng.chance(Math.max(TH.icicles * M.icicles, TH.spikes * M.spikes))) for (let c = px; c < px + pw; c++) set(c, ph + 1, TL.SPIKE_D);
        pillars.push({ x0: px, x1: px + pw - 1, y0: 1, y1: ph + 1, floor: false });
      }
      break;
    }
  }

  // ---- platforms: each one within jump reach of a surface that already exists
  const surfaces = [];
  for (let c = 1; c < MID;) {
    if (pitCols.has(c)) { c++; continue; }
    let e = c;
    while (e + 1 < MID && ft[e + 1] === ft[c] && !pitCols.has(e + 1)) e++;
    surfaces.push({ x0: c, x1: e, y: ft[c] });
    c = e + 1;
  }
  for (const p of pillars) if (p.floor) surfaces.push({ x0: p.x0, x1: p.x1, y: p.y0 });
  // a landing platform under the gravity-flip zone so you can jump into it
  const flipZ = L.zones.find(z => z.type === 'flip');
  if (flipZ) {
    const zb = (flipZ.y + flipZ.h) / T, k = flipZ.w / T / 2;
    const y = zb + rng.int(3, 4);
    for (let c = MID - k + 1; c < MID; c++) set(c, y, TL.ONEWAY);
    surfaces.push({ x0: MID - k + 1, x1: MID - 1, y });
  }
  // ledges on the side walls (good for wall jumps)
  for (let li = 0; li < Math.round(ky); li++) if (rng.chance(M.ledges)) {
    const y = rng.int(7, H - 9), len = rng.int(2, 4);
    let ok = true;
    for (let yy = y - 3; yy <= y + 2 && ok; yy++) for (let c = 1; c <= len + 2 && ok; c++) if (!empty(c, yy) || reserved[yy * W + c]) ok = false;
    if (ok && ft[1] >= y + 3) { for (let c = 1; c <= len; c++) set(c, y, TL.SOLID); surfaces.push({ x0: 1, x1: len, y }); }
  }
  const target = Math.round(rng.int(M.plat[0], M.plat[1]) * ka);
  let placed = 0;
  for (let tries = 0; placed < target && tries < 400 * ka; tries++) {
    const S = rng.pick(surfaces);
    const type = rng.weighted(platW);
    const thick = type === 'solid' && rng.chance(0.3) ? 2 : 1;
    const y = S.y - rng.int(3, 6);
    if (y < 4) continue;
    let x0, x1;
    if (rng.chance(0.22)) { const half = rng.int(2, Math.round(5 * kx)); x0 = MID - half; x1 = MID - 1; }
    else {
      const len = rng.int(M.platLen[0], Math.round(M.platLen[1] * kx));
      const lo = Math.max(1, S.x0 - len - 2), hi = Math.min(MID - 2 - len, S.x1 + 3);
      if (hi < lo) continue;
      x0 = rng.int(lo, hi); x1 = x0 + len - 1;
      if (x1 > MID - 3) continue;
    }
    // free space around: 3 rows above, 2 below (+1 for thick), 2 columns either side
    let ok = true;
    for (let yy = y - 3; yy <= y + 1 + thick && ok; yy++)
      for (let xx = x0 - 2; xx <= x1 + 2 && ok; xx++) {
        if (xx < 1 || xx > W - 2) continue;
        if (yy < 1) { ok = false; break; }
        if (!empty(xx, yy) || reserved[yy * W + xx]) ok = false;
      }
    for (let c = x0; c <= x1 && ok; c++) if (ft[c] < y + 3 + thick) ok = false;
    if (!ok) continue;
    const id = { oneway: TL.ONEWAY, solid: TL.SOLID, crumble: TL.CRUMBLE, bounce: TL.BOUNCE, slime: TL.SLIME, ice: TL.ICE, conveyor: rng.chance(0.5) ? TL.CONV_L : TL.CONV_R }[type];
    for (let c = x0; c <= x1; c++) { set(c, y, id); if (thick === 2) set(c, y + 1, TL.SOLID); }
    if (type === 'solid' && rng.chance(TH.icicles * M.icicles * 0.5 + TH.spikes * M.spikes * 0.15) && empty(x0, y + thick + 1)) {
      for (let c = x0 + 1; c < x1; c++) if (rng.chance(0.5)) set(c, y + thick, TL.SPIKE_D);
    }
    surfaces.push({ x0, x1: Math.min(x1, MID - 1), y });
    placed++;
  }
  if (placed < Math.round(M.minPlaced * ka)) return null;

  // ---- floor surfaces (ice, conveyors, bounce patches)
  for (const S of surfaces.filter(s => s.y >= FLOOR - 4)) {
    const kind = rng.weighted(floorW);
    if (kind === 'none') continue;
    if (S.x1 - S.x0 < 2) continue;
    if (kind === 'ice') for (let c = S.x0; c <= S.x1; c++) if (get(c, S.y) === TL.SOLID) set(c, S.y, TL.ICE);
    if (kind === 'conveyor') { const d = rng.chance(0.5) ? TL.CONV_L : TL.CONV_R; for (let c = S.x0; c <= S.x1; c++) if (get(c, S.y) === TL.SOLID) set(c, S.y, d); }
    if (kind === 'bounce') { const c = rng.int(S.x0, Math.max(S.x0, S.x1 - 1)); for (let k = 0; k < 2; k++) if (get(c + k, S.y) === TL.SOLID) set(c + k, S.y, TL.BOUNCE); }
    if (kind === 'slime') for (let c = S.x0; c <= Math.min(S.x1, S.x0 + 3); c++) if (get(c, S.y) === TL.SOLID) set(c, S.y, TL.SLIME);
  }

  // ---- fans + wind zones
  for (const f of fans) {
    set(f.c, f.y, TL.FAN); set(f.c + 1, f.y, TL.FAN);
    for (let y = f.top; y < f.y; y++) { set(f.c, y, TL.EMPTY); set(f.c + 1, y, TL.EMPTY); }
    const z = (c) => ({ type: 'wind', x: c * T, y: f.top * T, w: 2 * T, h: (f.y - f.top) * T, force: 2300 });
    L.zones.push(z(f.c), z(mx(f.c + 1)));
  }

  // ---- springs where there's a tall open column
  const openAbove = (c, y, n) => { for (let k = 1; k <= n; k++) if (!empty(c, y - k)) return false; return true; };
  if (rng.chance(TH.springs * M.springs)) {
    const cands = [];
    for (const S of surfaces) for (let c = S.x0; c <= S.x1; c++) {
      if (c < 2 || c > MID - 2) continue;
      const t = get(c, S.y);
      if ((t === TL.SOLID || t === TL.ICE) && openAbove(c, S.y, 9) && openAbove(c - 1, S.y, 3) && openAbove(c + 1, S.y, 3)) cands.push({ c, y: S.y });
    }
    rng.shuffle(cands);
    for (const s of cands.slice(0, Math.round(rng.int(1, 2) * kx))) set(s.c, s.y, TL.SPRING);
  }

  // ---- breakable blocks: crate stacks on floors
  if (rng.chance(TH.breakables * M.breakables)) {
    const n = Math.round(rng.int(1, 2) * ka);
    for (let k = 0, tries = 0; k < n && tries < 30 * ka; tries++) {
      const S = rng.pick(surfaces);
      const c = rng.int(S.x0, S.x1), wd = rng.chance(0.5) ? 1 : 2, ht = rng.int(1, 2);
      if (c + wd - 1 > Math.min(S.x1, MID - 2)) continue;
      let ok = true;
      for (let cc = c; cc < c + wd; cc++) { if (get(cc, S.y) !== TL.SOLID && get(cc, S.y) !== TL.ONEWAY) ok = false; if (!openAbove(cc, S.y, ht + 3)) ok = false; }
      if (!ok) continue;
      for (let cc = c; cc < c + wd; cc++) for (let yy = 1; yy <= ht; yy++) set(cc, S.y - yy, TL.BREAK);
      k++;
    }
  }

  // ---- spike patches on the floor
  for (let si = 0; si < Math.round(kx * M.rolls); si++) if (rng.chance(TH.spikes * M.spikes)) {
    const floors = surfaces.filter(s => s.y >= FLOOR - 4 && s.x1 - s.x0 >= 4);
    if (floors.length) {
      const S = rng.pick(floors), wd = rng.int(1, 3), c = rng.int(S.x0 + 1, S.x1 - wd);
      for (let cc = c; cc < c + wd; cc++) if (get(cc, S.y) === TL.SOLID && openAbove(cc, S.y, 3)) set(cc, S.y, TL.SPIKE_U);
    }
  }
  // ---- icicles under the ceiling
  if (rng.chance(TH.icicles * M.icicles)) {
    for (let k = 0; k < Math.round(3 * kx); k++) {
      const c = rng.int(3, MID - 3), wd = rng.int(2, 3);
      for (let cc = c; cc < c + wd; cc++) if (empty(cc, 1) && empty(cc, 2) && empty(cc, 3) && !reserved[W + cc]) set(cc, 1, TL.SPIKE_D);
    }
  }

  // ---- moving platforms
  // a new moving platform's path must stay clear of the ones already placed
  const moverClash = (x1, y1, x2, y2) => L.movers.some(m => x1 < Math.max(m.x1, m.x2) + m.w + 2 * T && x2 > Math.min(m.x1, m.x2) - 2 * T && y1 < Math.max(m.y1, m.y2) + 4 * T && y2 > Math.min(m.y1, m.y2) - 4 * T);
  for (let mi = 0; mi < Math.round(kx * M.rolls); mi++) if (rng.chance(TH.movers * M.movers)) {
    if (rng.chance(0.55)) {
      for (let tries = 0; tries < 20; tries++) {
        const r = rng.int(6, H - 8), span = rng.int(4, Math.round(8 * kx));
        let ok = !moverClash((MID - span) * T, r * T, (MID + span) * T, r * T);
        for (let yy = r - 3; yy <= r + 2 && ok; yy++) for (let c = MID - span - 2; c <= MID + span + 1 && ok; c++) if (!empty(c, yy)) ok = false;
        if (!ok) continue;
        L.movers.push({ x1: (MID - span) * T, y1: r * T, x2: (MID + span) * T - 30, y2: r * T, w: 30, period: rng.float(5, 7), phase: 0 });
        break;
      }
    } else {
      for (let tries = 0; tries < 20; tries++) {
        const c = rng.int(2, 6), top = rng.int(5, 9);
        const bot = Math.min(ft[c], ft[c + 1], ft[c + 2]) - 3;
        if (bot - top < 5) continue;
        let ok = !moverClash(c * T, top * T, (c + 3) * T, bot * T);
        for (let yy = top - 3; yy <= bot + 1 && ok; yy++) for (let cc = c - 1; cc <= c + 3 && ok; cc++) if (cc >= 1 && !empty(cc, yy)) ok = false;
        if (!ok) continue;
        const ph = rng.float(0, 1);
        L.movers.push({ x1: c * T, y1: bot * T, x2: c * T, y2: top * T, w: 30, period: rng.float(4, 6), phase: ph });
        L.movers.push({ x1: (mx(c + 2)) * T, y1: bot * T, x2: (mx(c + 2)) * T, y2: top * T, w: 30, period: L.movers[L.movers.length - 1].period, phase: ph });
        break;
      }
    }
  }

  // ---- navigation graph (static tiles only: breakables count as walls, movers and portals don't help)
  const nav = buildNav(L);
  if (nav.nodes.length < M.minNodes * ka) return null;

  const hazardNear = (c, y) => {
    for (let yy = y - 3; yy <= y + 1; yy++) for (let xx = c - 2; xx <= c + 2; xx++) { const p = TP[get(xx, yy)]; if (p.spike || p.lava) return true; }
    return false;
  };
  const inZone = (c, y) => L.zones.some(z => c * T + 5 > z.x && c * T + 5 < z.x + z.w && (y - 1) * T > z.y - 10 && (y - 1) * T < z.y + z.h + 10);
  const plain = id => id === TL.SOLID || id === TL.ONEWAY || id === TL.ICE || id === TL.METAL;

  // ---- portals: two crossing pairs (low-left <-> high-right and high-left <-> low-right)
  if (rng.chance(TH.portals * M.portals)) {
    const cand = nav.nodes.filter(n => n.x >= 2 && n.x <= MID - 4 && plain(get(n.x, n.y)) && !hazardNear(n.x, n.y) && !inZone(n.x, n.y) && empty(n.x, n.y - 3));
    const low = cand.filter(n => n.y >= H - 10), high = cand.filter(n => n.y <= H - 13);
    if (low.length && high.length) {
      const a = rng.pick(low), b = rng.pick(high);
      const P = (n, c) => ({ x: c * T, y: (n.y - 2) * T, w: T, h: 2 * T });
      // 0: low-left, 1: high-right, 2: high-left, 3: low-right
      L.portals.push({ ...P(a, a.x), to: 1 }, { ...P(b, mx(b.x)), to: 0 }, { ...P(b, b.x), to: 3 }, { ...P(a, mx(a.x)), to: 2 });
    }
  }
  const inPortal = (c, y) => L.portals.some(p => Math.abs(p.x - c * T) < 2 * T && Math.abs(p.y + 2 * T - y * T) < 2 * T);

  // ---- spawns: farthest-point sampling on the left half, mirrored
  const sc = nav.nodes.filter(n => n.x >= 1 && n.x <= MID - 2 && plain(get(n.x, n.y)) && !hazardNear(n.x, n.y) && !inZone(n.x, n.y) && !inPortal(n.x, n.y) && empty(n.x, n.y - 3));
  if (sc.length < 6) return null;
  const picks = [rng.pick(sc)];
  while (picks.length < 4) {
    let best = null, bd = -1;
    for (const n of sc) {
      let d = 1e9;
      for (const p of picks) d = Math.min(d, Math.hypot(n.x - p.x, (n.y - p.y) * 1.2));
      if (d > bd) { bd = d; best = n; }
    }
    if (bd < 3) break;
    picks.push(best);
  }
  if (picks.length < 4) return null;
  for (const p of picks) { L.spawns.push({ x: p.x, y: p.y }, { x: mx(p.x), y: p.y }); }

  // ---- item spots: away from spawns
  const ic = nav.nodes.filter(n => n.x >= 2 && n.x <= MID - 2 && !hazardNear(n.x, n.y) && !TP[get(n.x, n.y)].spring && !inPortal(n.x, n.y) && !inZone(n.x, n.y));
  rng.shuffle(ic);
  ic.sort((a, b) => spawnDist(L, b) - spawnDist(L, a));
  for (const n of ic.slice(0, Math.round(2 * kx))) L.itemSpots.push({ x: n.x, y: n.y }, { x: mx(n.x), y: n.y });

  // ---- validation
  const s0 = nodeAt(nav, L.spawns[0].x, L.spawns[0].y);
  if (s0 < 0) return null;
  const fwd = reachable(nav, s0), rev = reachable(nav, s0, true);
  for (const s of [...L.spawns, ...L.itemSpots]) {
    const j = nodeAt(nav, s.x, s.y);
    if (j < 0 || !fwd[j] || !rev[j]) return null;
  }
  let nf = 0;
  for (let i = 0; i < nav.nodes.length; i++) {
    if (fwd[i]) nf++;
    if (!rev[i]) return null;                  // a spot you could get stuck in
  }
  if (nf < nav.nodes.length * 0.8) return null;
  L.navStats = { nodes: nav.nodes.length, reach: nf / nav.nodes.length };
  return L;
}

function spawnDist(L, n) {
  let d = 1e9;
  for (const s of L.spawns) d = Math.min(d, Math.hypot(n.x - s.x, n.y - s.y));
  return d;
}

// A plain arena, used only if 60 attempts all fail
function fallback(theme, A) {
  const W = A.w, H = A.h, F = H - 3, kx = W / 48;
  const sx = x => Math.round(x * kx), mr = x => W - 1 - x;
  const L = new Level(W, H);
  L.theme = theme;
  for (let x = 0; x < W; x++) { L.set(x, 0, TL.SOLID); L.set(x, H - 1, TL.SOLID); L.set(x, H - 2, TL.SOLID); L.set(x, H - 3, TL.SOLID); }
  for (let y = 0; y < H; y++) { L.set(0, y, TL.SOLID); L.set(W - 1, y, TL.SOLID); }
  const plat = (x0, x1, y) => { for (let x = x0; x <= x1; x++) L.set(x, y, TL.ONEWAY); };
  const pair = (x0, x1, y) => { plat(x0, x1, y); plat(mr(x1), mr(x0), y); };
  pair(sx(6), sx(13), F - 5); plat(sx(19), mr(sx(19)), F - 9); pair(sx(8), sx(14), F - 13); plat(sx(21), mr(sx(21)), F - 16);
  const sp = (x, y) => [{ x, y }, { x: mr(x), y }];
  L.spawns = [...sp(sx(8), F), ...sp(sx(10), F - 5), ...sp(sx(22), F - 9), ...sp(sx(11), F - 13)];
  L.itemSpots = [...sp(sx(16), F), { x: W / 2 - 1, y: F - 16 }];
  L.dirty = [];
  return L;
}
