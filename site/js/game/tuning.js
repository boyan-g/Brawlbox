// Game feel settings for the tuning panel. Each entry reads and writes PHYS live.
// Vertical boosts (jumps, springs, pogo...) are set as heights in tiles, so changing
// gravity changes how floaty the game feels without changing how high you jump.

import { PHYS, T } from './const.js';

const hToV = (tiles) => Math.sqrt(2 * PHYS.gravity * Math.max(0, tiles) * T);
const vToH = (v) => v * v / (2 * PHYS.gravity * T);
const HEIGHT_KEYS = ['jumpV', 'djumpV', 'wallJumpVY', 'pogoV', 'springV', 'bounceMin'];

const direct = (k) => ({ get: () => PHYS[k], set: (v) => { PHYS[k] = v; } });
const height = (k) => ({ get: () => vToH(PHYS[k]), set: (v) => { PHYS[k] = hToV(v); } });

export const TUNING = [
  // ---- running
  { group: 'Running', key: 'run', label: 'Run speed', min: 40, max: 260, step: 1, unit: 'px/s', ...direct('run') },
  { group: 'Running', key: 'accelGround', label: 'Ground acceleration', min: 200, max: 6000, step: 50, unit: 'px/s²', help: 'How fast you reach full speed', ...direct('accelGround') },
  { group: 'Running', key: 'decelGround', label: 'Ground braking', min: 200, max: 6000, step: 50, unit: 'px/s²', help: 'How fast you stop when you let go', ...direct('decelGround') },
  { group: 'Running', key: 'accelAir', label: 'Air control', min: 100, max: 4000, step: 50, unit: 'px/s²', ...direct('accelAir') },
  { group: 'Running', key: 'decelAir', label: 'Air drag', min: 0, max: 3000, step: 20, unit: 'px/s²', help: 'Slowing down in the air when you let go', ...direct('decelAir') },

  // ---- jumping (gravity first: it keeps the heights below)
  {
    group: 'Jumping', key: 'gravity', label: 'Gravity', min: 300, max: 2600, step: 10, unit: 'px/s²',
    help: 'Higher = snappier and shorter airtime. Jump heights stay the same',
    get: () => PHYS.gravity,
    set: (v) => { const hs = HEIGHT_KEYS.map(k => [k, vToH(PHYS[k])]); PHYS.gravity = v; for (const [k, h] of hs) PHYS[k] = hToV(h); },
  },
  { group: 'Jumping', key: 'jumpH', label: 'Jump height', min: 1, max: 12, step: 0.1, unit: 'tiles', ...height('jumpV') },
  { group: 'Jumping', key: 'djumpH', label: 'Double jump height', min: 0.5, max: 10, step: 0.1, unit: 'tiles', ...height('djumpV') },
  { group: 'Jumping', key: 'airJumps', label: 'Air jumps', min: 0, max: 4, step: 1, unit: '', ...direct('airJumps') },
  { group: 'Jumping', key: 'jumpCut', label: 'Short hop', min: 0.1, max: 1, step: 0.05, unit: '×', help: 'Upward speed kept when you let go of Jump early (1 = no short hops)', ...direct('jumpCut') },
  { group: 'Jumping', key: 'apexHang', label: 'Hang at the top', min: 0.2, max: 1, step: 0.05, unit: '×', help: 'Gravity at the top of a held jump. Lower = more hang time', ...direct('apexHang') },
  { group: 'Jumping', key: 'fallGravMul', label: 'Fall gravity', min: 0.5, max: 3, step: 0.05, unit: '×', help: 'Extra gravity while falling. Higher = less floaty', ...direct('fallGravMul') },
  { group: 'Jumping', key: 'maxFall', label: 'Max fall speed', min: 80, max: 800, step: 5, unit: 'px/s', ...direct('maxFall') },
  { group: 'Jumping', key: 'fastFall', label: 'Fast fall speed', min: 100, max: 1000, step: 5, unit: 'px/s', help: 'Holding down in the air', ...direct('fastFall') },
  { group: 'Jumping', key: 'coyote', label: 'Coyote time', min: 0, max: 0.3, step: 0.01, unit: 's', help: 'Can still jump this long after running off a ledge', ...direct('coyote') },
  { group: 'Jumping', key: 'buffer', label: 'Jump buffer', min: 0, max: 0.3, step: 0.01, unit: 's', help: 'Jump pressed this early before landing still counts', ...direct('buffer') },

  // ---- walls
  { group: 'Walls', key: 'wallSlide', label: 'Wall slide speed', min: 0, max: 320, step: 5, unit: 'px/s', ...direct('wallSlide') },
  { group: 'Walls', key: 'wallJumpVX', label: 'Wall jump push', min: 0, max: 450, step: 5, unit: 'px/s', ...direct('wallJumpVX') },
  { group: 'Walls', key: 'wallJumpH', label: 'Wall jump height', min: 0.5, max: 10, step: 0.1, unit: 'tiles', ...height('wallJumpVY') },
  { group: 'Walls', key: 'wallLock', label: 'Wall jump lock', min: 0, max: 0.5, step: 0.01, unit: 's', help: 'How long before you can steer back toward the wall', ...direct('wallLock') },

  // ---- dash
  { group: 'Dash', key: 'dashV', label: 'Dash speed', min: 100, max: 800, step: 5, unit: 'px/s', ...direct('dashV') },
  { group: 'Dash', key: 'dashT', label: 'Dash duration', min: 0.03, max: 0.4, step: 0.01, unit: 's', ...direct('dashT') },
  { group: 'Dash', key: 'dashCD', label: 'Dash cooldown', min: 0, max: 1.5, step: 0.02, unit: 's', ...direct('dashCD') },
  { group: 'Dash', key: 'dashInvuln', label: 'Dash invincibility', min: 0, max: 0.4, step: 0.01, unit: 's', ...direct('dashInvuln') },

  // ---- bouncy things
  { group: 'Bounces', key: 'pogoH', label: 'Pogo height', min: 0.5, max: 10, step: 0.1, unit: 'tiles', help: 'Down-attack bounce off fighters, spikes and blocks', ...height('pogoV') },
  { group: 'Bounces', key: 'springH', label: 'Spring height', min: 2, max: 25, step: 0.1, unit: 'tiles', ...height('springV') },
  { group: 'Bounces', key: 'bounceH', label: 'Jelly bounce (minimum)', min: 1, max: 15, step: 0.1, unit: 'tiles', ...height('bounceMin') },
  { group: 'Bounces', key: 'conveyor', label: 'Conveyor speed', min: 0, max: 200, step: 5, unit: 'px/s', ...direct('conveyor') },

  // ---- attacking while moving
  { group: 'Attacks', key: 'lungeMul', label: 'Attack forward step', min: 0, max: 3, step: 0.05, unit: '×', help: 'How far every attack steps you forward (0 = attacks stay in place)', ...direct('lungeMul') },
  { group: 'Attacks', key: 'attackKeep', label: 'Momentum kept', min: 0, max: 1, step: 0.05, unit: '×', help: 'Share of your running speed carried into a ground attack', ...direct('attackKeep') },
  { group: 'Attacks', key: 'attackFriction', label: 'Attack slide braking', min: 100, max: 4000, step: 50, unit: 'px/s²', help: 'Lower = attacks slide further. The old behaviour was about 1900', ...direct('attackFriction') },
  { group: 'Attacks', key: 'atkSize', label: 'Attack size', min: 50, max: 250, step: 5, unit: '%', help: 'Size of every melee hitbox, growing outward from the fighter. Bigger = longer reach', get: () => PHYS.atkSize * 100, set: (v) => { PHYS.atkSize = v / 100; } },
  { group: 'Attacks', key: 'hurtSize', label: 'Hurtbox size', min: 50, max: 250, step: 5, unit: '%', help: 'How big a target fighters are for hits and projectiles. Doesn\'t change how they fit through gaps', get: () => PHYS.hurtSize * 100, set: (v) => { PHYS.hurtSize = v / 100; } },
  { group: 'Attacks', key: 'attackWalk', label: 'Walk while attacking', min: 0, max: 1, step: 0.05, unit: '× run', help: 'How fast you can steer forward during a ground attack', ...direct('attackWalk') },

  // ---- combat
  { group: 'Combat', key: 'dmgMul', label: 'Damage', min: 0.25, max: 3, step: 0.05, unit: '×', ...direct('dmgMul') },
  { group: 'Combat', key: 'kbMul', label: 'Knockback', min: 0.3, max: 3, step: 0.05, unit: '×', help: 'How far hits send you', ...direct('kbMul') },
  { group: 'Combat', key: 'koSpeed', label: 'KO impact speed', min: 150, max: 900, step: 5, unit: 'px/s', help: 'Slamming into a surface faster than this is a KO. Lower = earlier KOs', ...direct('koSpeed') },
  { group: 'Combat', key: 'launchDecay', label: 'Launch slowdown', min: 0, max: 900, step: 10, unit: 'px/s²', help: 'How quickly a launched fighter loses speed', ...direct('launchDecay') },
  { group: 'Combat', key: 'launchGrav', label: 'Launch gravity', min: 0.1, max: 1.5, step: 0.05, unit: '×', ...direct('launchGrav') },
  { group: 'Combat', key: 'hitstunMul', label: 'Hitstun', min: 0.2, max: 3, step: 0.05, unit: '×', help: 'How long you can\'t act after being hit', ...direct('hitstunMul') },
  { group: 'Combat', key: 'hitstopMul', label: 'Hit freeze', min: 0, max: 3, step: 0.05, unit: '×', help: 'The short freeze on impact', ...direct('hitstopMul') },
  { group: 'Combat', key: 'techWindow', label: 'Tech window', min: 0, max: 0.6, step: 0.01, unit: 's', help: 'How early before impact a tech press counts', ...direct('techWindow') },
  { group: 'Combat', key: 'techMul', label: 'Tech save limit', min: 1, max: 2.5, step: 0.05, unit: '× KO', help: 'Teching saves you up to this many times the KO speed', ...direct('techMul') },
  { group: 'Combat', key: 'hpRange', label: 'Health bar empty at', min: 50, max: 500, step: 5, unit: '%', help: 'Damage % where the health bars and faces hit empty. KOs usually happen around 120-190%', ...direct('hpRange') },
  { group: 'Combat', key: 'respawnInvuln', label: 'Respawn invincibility', min: 0, max: 5, step: 0.1, unit: 's', ...direct('respawnInvuln') },

  // ---- match
  { group: 'Match', key: 'gameSpeed', label: 'Game speed', min: 0.25, max: 2, step: 0.05, unit: '×', ...direct('gameSpeed') },
  { group: 'Match', key: 'itemRate', label: 'Item frequency', min: 0, max: 4, step: 0.1, unit: '×', help: '0 = no items', ...direct('itemRate') },
  { group: 'Match', key: 'maxItems', label: 'Max items at once', min: 0, max: 10, step: 1, unit: '', ...direct('maxItems') },
];

export const TUNING_GROUPS = [...new Set(TUNING.map(d => d.group))];
const byKey = Object.fromEntries(TUNING.map(d => [d.key, d]));

export function currentValues() {
  const o = {};
  for (const d of TUNING) o[d.key] = +d.get().toFixed(4);
  return o;
}

// The values PHYS starts with (taken when this file loads)
export const DEFAULTS = currentValues();

export function setValue(key, v) {
  const d = byKey[key];
  if (!d || !Number.isFinite(+v)) return;
  d.set(Math.max(d.min, Math.min(d.max, +v)));
}

// Apply a preset: anything it doesn't mention goes back to default. Gravity goes first so heights stick.
export function applyValues(vals) {
  const all = Object.assign({}, DEFAULTS, vals || {});
  setValue('gravity', all.gravity);
  for (const d of TUNING) if (d.key !== 'gravity') setValue(d.key, all[d.key]);
}

export function isDefault(key, v) {
  const d = byKey[key];
  return Math.abs((v ?? d.get()) - DEFAULTS[key]) < d.step / 2;
}

// Only the values that differ from default (what gets saved and shared)
export function diffFromDefault(vals) {
  const o = {};
  for (const d of TUNING) if (Math.abs(vals[d.key] - DEFAULTS[d.key]) >= d.step / 2) o[d.key] = vals[d.key];
  return o;
}

// Rough numbers for the panel: how high and how long a full jump is
export function jumpInfo() {
  const g = PHYS.gravity, up = PHYS.jumpV / g;
  const h1 = vToH(PHYS.jumpV), h2 = h1 + vToH(PHYS.djumpV) * Math.min(1, PHYS.airJumps);
  const down = Math.sqrt(2 * h1 * T / (g * PHYS.fallGravMul));
  return { single: h1, double: PHYS.airJumps ? h2 : h1, air: up + down };
}

export const BUILTIN_PRESETS = {
  'Original': {},
  'Snappy': { gravity: 1400, fallGravMul: 1.4, apexHang: 0.6, run: 135, accelGround: 2600, decelGround: 3200, accelAir: 1500, decelAir: 900, dashV: 340, dashT: 0.11, jumpCut: 0.35, maxFall: 380, fastFall: 560 },
  'Floaty': { gravity: 680, fallGravMul: 1, apexHang: 0.45, run: 108, accelAir: 650, decelAir: 250, maxFall: 230, fastFall: 380, jumpH: 5.2, djumpH: 4, launchGrav: 0.4 },
  'Heavy hitters': { kbMul: 1.25, dmgMul: 1.2, koSpeed: 320, hitstopMul: 1.5, hitstunMul: 1.15 },
  'Chaos': { gameSpeed: 1.15, itemRate: 3, maxItems: 7, kbMul: 1.3, airJumps: 2, springH: 15, dashCD: 0.15 },
};
