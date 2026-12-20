// Attack and item library.
//
// Attack fields (times in seconds, distances in pixels):
//   start/active/rec  startup, hitbox-live time, recovery
//   box [x, y, w, h]  hitbox relative to the fighter's centre, facing right, gravity down
//   dmg               damage %; base/growth: launch speed = base + growth * (victim % / 100)
//   ang               launch angle in degrees above forward (negative = downward spike)
//   next              combo follow-up when attack is pressed again
//   lunge / hop       forward / upward push when the hitbox comes out (px/s; you keep moving forward if already faster)
//   walk              share of run speed you can steer with during the move (default PHYS.attackWalk)
//   both              hits to either side (launch away from the attacker)
//   pogo              bounces you up if it hits anything (fighters, spikes, blocks)
//   multi             re-hits the same target every N seconds while active
//   grab              throws the victim in the stick direction
//   heavy             charged with the Heavy button (more damage and launch)
//   swing [a0, a1]    weapon angle sweep for drawing (degrees, 0 = forward, -90 = up)
//   pose              which body pose the renderer uses
//   shock             makes a shockwave on landing

const A = (o) => Object.assign({ start: 0.05, active: 0.08, rec: 0.18, box: [2, -6, 12, 8], dmg: 5, base: 120, growth: 120, ang: 35, pose: 'punch' }, o);

export const UNARMED = {
  g_neutral: A({ start: 0.04, active: 0.05, rec: 0.09, box: [3, -6, 9, 6], dmg: 3, base: 60, growth: 25, lunge: 100, ang: 20, next: 'jab2', pose: 'punch' }),
  jab2: A({ start: 0.04, active: 0.05, rec: 0.09, box: [3, -6, 9, 6], dmg: 3, base: 60, growth: 25, lunge: 100, ang: 20, next: 'kick3', pose: 'punch2' }),
  kick3: A({ start: 0.06, active: 0.07, rec: 0.2, box: [2, -4, 12, 7], dmg: 6, base: 150, growth: 120, ang: 35, lunge: 150, pose: 'kick' }),
  g_side: A({ start: 0.08, active: 0.08, rec: 0.22, box: [2, -5, 13, 8], dmg: 8, base: 150, growth: 190, ang: 32, lunge: 170, pose: 'kick' }),
  g_up: A({ start: 0.06, active: 0.09, rec: 0.22, box: [-5, -20, 12, 14], dmg: 7, base: 170, growth: 160, lunge: 60, ang: 82, pose: 'uppercut' }),
  g_down: A({ start: 0.07, active: 0.08, rec: 0.2, box: [-11, 1, 23, 6], dmg: 6, base: 120, growth: 120, lunge: 40, ang: 25, both: true, pose: 'sweep' }),
  a_neutral: A({ start: 0.05, active: 0.14, rec: 0.14, box: [-10, -9, 20, 18], dmg: 6, base: 120, growth: 110, ang: 40, both: true, pose: 'spin' }),
  a_side: A({ start: 0.06, active: 0.1, rec: 0.16, box: [2, -6, 12, 9], dmg: 7, base: 140, growth: 170, ang: 35, pose: 'airkick' }),
  a_up: A({ start: 0.05, active: 0.1, rec: 0.16, box: [-6, -20, 12, 13], dmg: 6, base: 150, growth: 150, ang: 85, pose: 'flipkick' }),
  a_down: A({ start: 0.05, active: 0.14, rec: 0.14, box: [-4, 4, 8, 9], dmg: 6, base: 110, growth: 120, ang: -65, pogo: true, pose: 'stomp' }),
  h_side: A({ start: 0.1, active: 0.09, rec: 0.3, box: [2, -7, 15, 10], dmg: 13, base: 180, growth: 290, ang: 38, lunge: 140, heavy: true, pose: 'palm' }),
  h_up: A({ start: 0.08, active: 0.12, rec: 0.3, box: [-6, -22, 12, 22], dmg: 12, base: 190, growth: 280, ang: 84, hop: 230, heavy: true, pose: 'rising' }),
  h_down: A({ start: 0.1, active: 0.1, rec: 0.3, box: [-13, 0, 26, 8], dmg: 12, base: 170, growth: 270, ang: 40, both: true, heavy: true, pose: 'stomp' }),
  ha_down: A({ start: 0.1, active: 0.12, rec: 0.25, box: [-5, 2, 10, 11], dmg: 12, base: 150, growth: 230, ang: -75, heavy: true, pose: 'stomp' }),
  grab: A({ start: 0.05, active: 0.07, rec: 0.28, box: [2, -8, 11, 12], dmg: 7, base: 190, growth: 200, lunge: 80, ang: 35, grab: true, pose: 'grab' }),
};

const SWORD = {
  g_neutral: A({ start: 0.05, active: 0.07, rec: 0.1, box: [2, -10, 17, 12], dmg: 5, base: 90, growth: 60, lunge: 100, ang: 25, next: 's2', swing: [-70, 40], pose: 'slash' }),
  s2: A({ start: 0.05, active: 0.07, rec: 0.1, box: [2, -10, 17, 12], dmg: 5, base: 90, growth: 60, lunge: 100, ang: 25, next: 's3', swing: [40, -70], pose: 'slash' }),
  s3: A({ start: 0.07, active: 0.08, rec: 0.22, box: [1, -13, 19, 16], dmg: 9, base: 170, growth: 190, ang: 35, lunge: 150, swing: [-100, 50], pose: 'slash' }),
  g_side: A({ start: 0.07, active: 0.08, rec: 0.22, box: [2, -9, 19, 11], dmg: 9, base: 160, growth: 200, ang: 30, lunge: 180, swing: [-15, 15], pose: 'thrust' }),
  g_up: A({ start: 0.06, active: 0.09, rec: 0.2, box: [-9, -24, 18, 16], dmg: 8, base: 170, growth: 180, lunge: 60, ang: 85, swing: [-160, -20], pose: 'upslash' }),
  g_down: A({ start: 0.06, active: 0.08, rec: 0.2, box: [-2, 0, 20, 6], dmg: 7, base: 130, growth: 140, lunge: 70, ang: 20, swing: [20, 60], pose: 'lowslash' }),
  a_neutral: A({ start: 0.05, active: 0.14, rec: 0.14, box: [-15, -12, 30, 22], dmg: 7, base: 130, growth: 130, ang: 40, both: true, swing: [-180, 180], pose: 'spin' }),
  a_side: A({ start: 0.06, active: 0.09, rec: 0.16, box: [2, -11, 19, 14], dmg: 8, base: 150, growth: 180, ang: 35, swing: [-80, 50], pose: 'slash' }),
  a_down: A({ start: 0.05, active: 0.14, rec: 0.14, box: [-3, 4, 6, 15], dmg: 7, base: 130, growth: 130, ang: -60, pogo: true, swing: [90, 90], pose: 'plunge' }),
  h_side: A({ start: 0.09, active: 0.09, rec: 0.3, box: [1, -15, 22, 20], dmg: 14, base: 200, growth: 310, ang: 38, lunge: 150, heavy: true, swing: [-110, 60], pose: 'slash' }),
  h_up: A({ start: 0.08, active: 0.1, rec: 0.3, box: [-11, -26, 22, 20], dmg: 13, base: 200, growth: 300, ang: 86, heavy: true, swing: [-175, -5], pose: 'upslash' }),
  h_down: A({ start: 0.09, active: 0.1, rec: 0.3, box: [-18, -2, 36, 9], dmg: 13, base: 180, growth: 280, ang: 40, both: true, heavy: true, swing: [-10, 190], pose: 'lowslash' }),
};
SWORD.a_up = SWORD.g_up;

const SPEAR = {
  g_neutral: A({ start: 0.07, active: 0.07, rec: 0.16, box: [4, -7, 26, 5], dmg: 8, base: 150, growth: 170, lunge: 90, ang: 22, swing: [0, 0], thrust: 8, pose: 'thrust' }),
  g_side: A({ start: 0.08, active: 0.08, rec: 0.2, box: [4, -7, 27, 5], dmg: 9, base: 160, growth: 200, ang: 25, lunge: 170, swing: [0, 0], thrust: 10, pose: 'thrust' }),
  g_up: A({ start: 0.07, active: 0.08, rec: 0.18, box: [-3, -31, 6, 25], dmg: 8, base: 170, growth: 180, ang: 88, swing: [-90, -90], thrust: 8, pose: 'upthrust' }),
  g_down: A({ start: 0.07, active: 0.07, rec: 0.18, box: [4, 2, 24, 4], dmg: 7, base: 130, growth: 140, lunge: 70, ang: 15, swing: [15, 15], thrust: 6, pose: 'lowslash' }),
  a_down: A({ start: 0.05, active: 0.14, rec: 0.14, box: [-3, 4, 6, 24], dmg: 7, base: 130, growth: 130, ang: -70, pogo: true, swing: [90, 90], pose: 'plunge' }),
  h_side: A({ start: 0.1, active: 0.09, rec: 0.3, box: [4, -7, 31, 6], dmg: 13, base: 200, growth: 300, ang: 30, lunge: 200, heavy: true, swing: [0, 0], thrust: 12, pose: 'thrust' }),
  h_up: A({ start: 0.09, active: 0.1, rec: 0.3, box: [-3, -34, 6, 28], dmg: 12, base: 200, growth: 290, ang: 88, heavy: true, swing: [-90, -90], thrust: 12, pose: 'upthrust' }),
  h_down: A({ start: 0.09, active: 0.12, rec: 0.3, box: [-28, -1, 56, 6], dmg: 12, base: 180, growth: 270, ang: 35, both: true, heavy: true, swing: [-180, 180], pose: 'spin' }),
};
SPEAR.a_neutral = SPEAR.g_neutral; SPEAR.a_side = SPEAR.g_neutral; SPEAR.a_up = SPEAR.g_up;

const HAMMER = {
  g_side: A({ start: 0.2, active: 0.08, rec: 0.3, box: [0, -14, 18, 22], dmg: 15, base: 220, growth: 320, lunge: 70, ang: 40, swing: [-130, 60], pose: 'slam' }),
  g_up: A({ start: 0.18, active: 0.09, rec: 0.3, box: [-10, -27, 20, 18], dmg: 14, base: 220, growth: 300, lunge: 40, ang: 85, swing: [-200, -60], pose: 'upslash' }),
  g_down: A({ start: 0.18, active: 0.08, rec: 0.32, box: [-17, -2, 34, 10], dmg: 13, base: 200, growth: 280, ang: 60, both: true, swing: [-100, 90], pose: 'slam', shockNow: true }),
  a_neutral: A({ start: 0.12, active: 0.14, rec: 0.2, box: [-16, -14, 32, 26], dmg: 12, base: 190, growth: 260, ang: 45, both: true, swing: [-180, 180], pose: 'spin' }),
  a_down: A({ start: 0.12, active: 0.14, rec: 0.2, box: [-6, 2, 12, 14], dmg: 14, base: 200, growth: 250, ang: -75, swing: [-90, 90], pose: 'plunge' }),
  h_side: A({ start: 0.22, active: 0.09, rec: 0.36, box: [0, -16, 21, 25], dmg: 20, base: 240, growth: 380, lunge: 100, ang: 40, heavy: true, swing: [-140, 60], pose: 'slam' }),
  h_up: A({ start: 0.2, active: 0.1, rec: 0.36, box: [-11, -30, 22, 22], dmg: 19, base: 240, growth: 360, ang: 86, heavy: true, swing: [-210, -60], pose: 'upslash' }),
  h_down: A({ start: 0.2, active: 0.09, rec: 0.36, box: [-20, -3, 40, 11], dmg: 18, base: 230, growth: 340, ang: 55, both: true, heavy: true, swing: [-100, 90], pose: 'slam', shockNow: true }),
};
HAMMER.g_neutral = HAMMER.g_side; HAMMER.a_side = HAMMER.g_side; HAMMER.a_up = HAMMER.g_up;

const NUNCHAKU = {
  g_neutral: A({ start: 0.02, active: 0.04, rec: 0.05, box: [2, -9, 13, 11], dmg: 2, base: 50, growth: 10, lunge: 80, ang: 15, next: 'n2', swing: [-60, 60], pose: 'slash' }),
  n2: A({ start: 0.02, active: 0.04, rec: 0.05, box: [2, -9, 13, 11], dmg: 2, base: 50, growth: 10, lunge: 80, ang: 15, next: 'n3', swing: [60, -60], pose: 'slash' }),
  n3: A({ start: 0.02, active: 0.04, rec: 0.05, box: [2, -9, 13, 11], dmg: 2, base: 50, growth: 10, lunge: 80, ang: 15, next: 'n4', swing: [-60, 60], pose: 'slash' }),
  n4: A({ start: 0.04, active: 0.06, rec: 0.2, box: [2, -10, 14, 13], dmg: 6, base: 170, growth: 160, lunge: 140, ang: 40, swing: [80, -110], pose: 'slash' }),
  g_side: A({ start: 0.05, active: 0.07, rec: 0.2, box: [2, -9, 15, 11], dmg: 7, base: 160, growth: 170, ang: 30, lunge: 150, swing: [-90, 40], pose: 'slash' }),
  g_up: A({ start: 0.03, active: 0.25, rec: 0.12, box: [-10, -22, 20, 14], dmg: 2, base: 80, growth: 20, ang: 85, multi: 0.06, swing: [-720, 0], pose: 'upslash' }),
  g_down: A({ start: 0.04, active: 0.07, rec: 0.18, box: [-12, 0, 24, 6], dmg: 5, base: 120, growth: 120, lunge: 60, ang: 25, both: true, swing: [30, 210], pose: 'lowslash' }),
  a_neutral: A({ start: 0.03, active: 0.24, rec: 0.12, box: [-14, -12, 28, 24], dmg: 2, base: 80, growth: 20, ang: 45, both: true, multi: 0.06, swing: [-720, 0], pose: 'spin' }),
  a_down: A({ start: 0.04, active: 0.14, rec: 0.14, box: [-4, 4, 8, 12], dmg: 6, base: 120, growth: 120, ang: -60, pogo: true, swing: [90, 90], pose: 'plunge' }),
  h_side: A({ start: 0.08, active: 0.09, rec: 0.28, box: [2, -11, 17, 15], dmg: 12, base: 190, growth: 270, ang: 36, lunge: 130, heavy: true, swing: [-180, 60], pose: 'slash' }),
  h_up: A({ start: 0.07, active: 0.1, rec: 0.28, box: [-10, -25, 20, 18], dmg: 11, base: 190, growth: 260, ang: 86, heavy: true, swing: [-200, 0], pose: 'upslash' }),
  h_down: A({ start: 0.08, active: 0.1, rec: 0.28, box: [-15, -1, 30, 8], dmg: 11, base: 180, growth: 250, ang: 40, both: true, heavy: true, swing: [-10, 190], pose: 'lowslash' }),
};
NUNCHAKU.a_side = NUNCHAKU.g_side; NUNCHAKU.a_up = NUNCHAKU.g_up;

// Ranged weapons use one "shoot" move; the projectile depends on the weapon.
const shoot = (rec) => ({ g_neutral: A({ start: 0.03, active: 0.02, rec, box: [0, 0, 0, 0], dmg: 0, fire: true, walk: 0.7, pose: 'shoot' }) });

export const ITEMS = {
  sword:     { name: 'Sword',     kind: 'melee',  weight: 3,   moves: SWORD },
  spear:     { name: 'Spear',     kind: 'melee',  weight: 2,   moves: SPEAR },
  hammer:    { name: 'Hammer',    kind: 'melee',  weight: 2,   moves: HAMMER },
  nunchaku:  { name: 'Nunchaku',  kind: 'melee',  weight: 2,   moves: NUNCHAKU },
  bow:       { name: 'Bow',       kind: 'ranged', weight: 2,   ammo: 10, moves: shoot(0.22), charge: true },
  blaster:   { name: 'Blaster',   kind: 'ranged', weight: 2,   ammo: 12, moves: shoot(0.14) },
  shuriken:  { name: 'Shuriken',  kind: 'ranged', weight: 2,   ammo: 6,  moves: shoot(0.14) },
  boomerang: { name: 'Boomerang', kind: 'ranged', weight: 1.6, ammo: 1,  moves: shoot(0.2) },
  bombs:     { name: 'Bombs',     kind: 'ranged', weight: 1.8, ammo: 3,  moves: shoot(0.3) },
  heart:     { name: 'Heart',     kind: 'power',  weight: 1.2 },
  feather:   { name: 'Feather',   kind: 'power',  weight: 1.2 },
};

// Find the move for a situation, falling back sensibly (air side -> ground side -> neutral).
export function pickMove(moves, key) {
  if (moves[key]) return moves[key];
  const [ga, dir] = key.split('_');
  if (ga === 'ha' && moves['h_' + dir]) return moves['h_' + dir];
  if (ga === 'a' && moves['g_' + dir]) return moves['g_' + dir];
  if (moves[ga + '_side']) return moves[ga + '_side'];
  if (ga === 'h' || ga === 'ha') return moves.h_side || moves.g_side || moves.g_neutral;
  return moves.g_neutral || moves.g_side;
}
