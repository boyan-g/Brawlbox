// The tile library. Add a tile: give it an id here, its behaviour flags in TP,
// and a look in render.js (drawTile). The generator and editor pick it up from THEMES / TILE_LIST.

export const TL = {
  EMPTY: 0,
  SOLID: 1,     // theme block
  ONEWAY: 2,    // jump up through it, stand on top, down+jump drops through
  ICE: 3,       // slippery
  SLIME: 4,     // slow and sticky, lower jumps
  BOUNCE: 5,    // jelly: bounces you back up
  SPIKE_U: 6,   // spikes facing up
  SPIKE_D: 7,   // facing down
  SPIKE_L: 8,   // facing left
  SPIKE_R: 9,   // facing right
  LAVA: 10,     // KO on touch
  CONV_L: 11,   // conveyor moving left
  CONV_R: 12,   // conveyor moving right
  CRUMBLE: 13,  // falls apart shortly after you step on it, grows back
  BREAK: 14,    // breakable block: hit it, bomb it, dive into it
  SPRING: 15,   // launches you high
  FAN: 16,      // blows air upward (pairs with a wind zone)
  METAL: 17,    // indestructible block, alternative look
};

const base = {
  solid: false, oneway: false, friction: 1, sticky: false, bounce: false, spike: null,
  lava: false, conveyor: 0, crumble: false, breakable: false, spring: false, fan: false,
};
const def = (name, o) => Object.assign({}, base, { name }, o);

export const TP = [];
TP[TL.EMPTY] = def('Empty', {});
TP[TL.SOLID] = def('Block', { solid: true });
TP[TL.ONEWAY] = def('One-way platform', { oneway: true });
TP[TL.ICE] = def('Ice', { solid: true, friction: 0.1 });
TP[TL.SLIME] = def('Slime', { solid: true, sticky: true });
TP[TL.BOUNCE] = def('Bounce jelly', { solid: true, bounce: true });
TP[TL.SPIKE_U] = def('Spikes ▲', { solid: true, spike: 'u' });
TP[TL.SPIKE_D] = def('Spikes ▼', { solid: true, spike: 'd' });
TP[TL.SPIKE_L] = def('Spikes ◀', { solid: true, spike: 'l' });
TP[TL.SPIKE_R] = def('Spikes ▶', { solid: true, spike: 'r' });
TP[TL.LAVA] = def('Lava', { lava: true });
TP[TL.CONV_L] = def('Conveyor ◀', { solid: true, conveyor: -1 });
TP[TL.CONV_R] = def('Conveyor ▶', { solid: true, conveyor: 1 });
TP[TL.CRUMBLE] = def('Crumbling block', { solid: true, crumble: true });
TP[TL.BREAK] = def('Breakable block', { solid: true, breakable: true });
TP[TL.SPRING] = def('Spring', { solid: true, spring: true });
TP[TL.FAN] = def('Fan', { solid: true, fan: true });
TP[TL.METAL] = def('Metal block', { solid: true });

export const TILE_LIST = Object.keys(TL).map(k => TL[k]);
export const SPIKE_DIR = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
export const BREAK_HP = 3;
export const CRUMBLE_DELAY = 0.45;
export const REGROW_CRUMBLE = 4;
export const REGROW_BREAK = 14;

// Surfaces you can stand on
export const isFloor = id => TP[id].solid || TP[id].oneway;
