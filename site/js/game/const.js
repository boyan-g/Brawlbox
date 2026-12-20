// Shared constants. Everything in js/game/ is DOM-free, so it also runs in Node (tools/sim.mjs).

export const T = 10;            // tile size in pixels
export const W = 48;            // level width in tiles
export const H = 25;            // level height in tiles
export const VW = W * T;        // 480: game view width (pixels)
export const LH = H * T;        // 250: level area height
export const HUD_H = 20;        // HUD strip under the level
export const VH = LH + HUD_H;   // 270: full canvas height (x4 = 1080p)
export const STEP = 1 / 60;     // fixed simulation step

// Arena sizes. Fighters and physics are the same in all of them; bigger arenas just have more tiles,
// so everything looks smaller on screen. Each is 16:9 with the 20 px HUD strip under the level.
export const ARENAS = {
  normal: { name: 'Normal', w: 48, h: 25 },   // 480x270 canvas, x4 on 1080p
  large:  { name: 'Large',  w: 64, h: 34 },   // 640x360, x3
  huge:   { name: 'Huge',   w: 80, h: 43 },   // 800x450
};
export const MAX_PLAYERS = 8;

export const COLORS = [
  { name: 'Red',    main: '#e8484f', dark: '#8c1f33', light: '#ffa293' },
  { name: 'Blue',   main: '#3f8cf0', dark: '#1d3f8c', light: '#a3ccff' },
  { name: 'Green',  main: '#4fcf5a', dark: '#1d6b36', light: '#b4f2a6' },
  { name: 'Yellow', main: '#f5c33b', dark: '#8c5a12', light: '#fff09a' },
  { name: 'Purple', main: '#a565f0', dark: '#4d2391', light: '#dabaff' },
  { name: 'Orange', main: '#f0823a', dark: '#8c3a12', light: '#ffc396' },
  { name: 'Cyan',   main: '#34d4cc', dark: '#11666b', light: '#acfff6' },
  { name: 'Pink',   main: '#f067b4', dark: '#8c1f62', light: '#ffbadf' },
];

// Buttons, in the order the controller sends them
export const BTN = ['jump', 'attack', 'heavy', 'dash', 'item'];

// Movement and combat tuning. Pixels and seconds.
export const PHYS = {
  gravity: 980,
  maxFall: 320,
  fastFall: 470,
  run: 118,
  accelGround: 1500, decelGround: 1900,
  accelAir: 950, decelAir: 420,
  iceAccel: 260, iceDecel: 110,
  jumpV: 300,          // ~5 tiles
  djumpV: 265,         // +~3.5 tiles
  airJumps: 1,
  jumpCut: 0.45,       // releasing jump early cuts upward speed
  apexHang: 0.55,      // gravity multiplier at the top of a held jump
  fallGravMul: 1.15,   // gravity multiplier while falling
  coyote: 0.09,        // can still jump this long after leaving a ledge
  buffer: 0.11,        // jump pressed this early before landing still counts
  wallSlide: 60,
  wallJumpVX: 170, wallJumpVY: 275, wallLock: 0.13,
  dashV: 295, dashT: 0.13, dashCD: 0.3, dashInvuln: 0.09,
  pogoV: 270,
  springV: 480,
  bounceMin: 330,
  conveyor: 55,
  glideFall: 42,
  // Knockback
  koSpeed: 360,        // slamming into a surface faster than this while launched = KO
  techMul: 1.35,       // a tech survives impacts up to koSpeed * techMul
  techWindow: 0.22,    // a tech press counts this long before impact
  launchGrav: 0.5,     // gravity multiplier while launched
  launchDecay: 250,    // launch speed lost per second (horizontal)
  tumbleMin: 230,      // launches faster than this tumble
  respawnT: 1.6,
  respawnInvuln: 2,
  dmgMul: 1, kbMul: 1, hitstunMul: 1, hitstopMul: 1,
  // Moving while attacking
  attackKeep: 0.85,     // share of your running speed kept when a ground attack starts
  attackFriction: 700,  // braking during ground attacks (was a hard stop); lower = longer slides
  attackWalk: 0.35,     // share of run speed you can steer with while attacking on the ground
  lungeMul: 1,          // scales every attack's forward step
  atkSize: 1,           // scales every melee hitbox outward from the fighter (and the stomp shockwave)
  hurtSize: 1,          // scales the box you get hit in, around the fighter's centre (not the body that collides with walls)
  hpRange: 180,         // damage % at which the health bar (and the HUD face) is empty
  // Match
  gameSpeed: 1,
  itemRate: 1,         // item spawn frequency multiplier (0 = none)
  maxItems: 3,
};
// Everything above can be changed live from the tuning panel (js/game/tuning.js).
// PHYS is a shared object, so code must read PHYS.x when it needs it, not copy values at load time.
