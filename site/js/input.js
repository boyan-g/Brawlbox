// Input sources for the host: phone controllers, keyboard, gamepads.
// Phones send held buttons plus press counters, so a tap shorter than a network packet is never lost.

import { BTN } from './game/const.js';

const clamp1 = v => Math.max(-1, Math.min(1, v || 0));

export class InputState {
  constructor() {
    this.x = 0; this.y = 0; this.held = 0;
    this.cnt = new Array(BTN.length).fill(0); this.prevCnt = this.cnt.slice(); this.prevHeld = 0;
    this.seq = -1; this.last = 0; this.resync = true;
  }
  // Message from a phone: { s: seq, x: -100..100, y, b: held bitmask, p: [press counters] }
  fromPad(m) {
    if (typeof m.s === 'number') {
      if (!this.resync && this.seq >= 0 && m.s <= this.seq && this.seq - m.s < 100000) return;  // late, out of order
      this.seq = m.s;
    }
    this.x = clamp1(m.x / 100); this.y = clamp1(m.y / 100); this.held = m.b | 0;
    if (Array.isArray(m.p)) for (let i = 0; i < BTN.length; i++) this.cnt[i] = (m.p[i] | 0) & 255;
    if (this.resync) { this.prevCnt = this.cnt.slice(); this.prevHeld = this.held; this.resync = false; }
    this.last = performance.now();
  }
  clear() { this.x = 0; this.y = 0; this.held = 0; }
  // Local devices: set held state; presses are derived from held edges.
  setLocal(x, y, held) { this.x = clamp1(x); this.y = clamp1(y); this.held = held; this.last = performance.now(); }

  sample() {
    const o = { x: this.x, y: this.y };
    for (let i = 0; i < BTN.length; i++) {
      const b = BTN[i], bit = 1 << i;
      const held = !!(this.held & bit), was = !!(this.prevHeld & bit);
      const presses = (this.cnt[i] - this.prevCnt[i] + 256) & 255;
      const pressed = presses > 0 || (held && !was);
      o[b] = held; o[b + 'P'] = pressed; o[b + 'R'] = (!held && was) || (pressed && !held);
      this.prevCnt[i] = this.cnt[i];
    }
    this.prevHeld = this.held;
    return o;
  }
}

// Keyboard: arrows/WASD move, Space jump, J attack, K heavy, L dash, H throw.
const KEYMAP = {
  Space: 0, KeyZ: 0,
  KeyJ: 1, KeyX: 1,
  KeyK: 2, KeyC: 2,
  KeyL: 3, ShiftLeft: 3, ShiftRight: 3,
  KeyH: 4, KeyV: 4,
};
const DIRS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };

export class KeyboardInput {
  constructor(onGameKey) {
    this.state = new InputState(); this.state.resync = false;
    this.keys = new Set(); this.onGameKey = onGameKey;
    addEventListener('keydown', (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (!(e.code in KEYMAP) && !(e.code in DIRS)) return;
      e.preventDefault();
      this.keys.add(e.code); this.update();
      if (!e.repeat && this.onGameKey) this.onGameKey(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.update(); });
    addEventListener('blur', () => { this.keys.clear(); this.update(); });
  }
  update() {
    let x = 0, y = 0, held = 0;
    for (const k of this.keys) {
      if (DIRS[k] === 'l') x -= 1; if (DIRS[k] === 'r') x += 1; if (DIRS[k] === 'u') y -= 1; if (DIRS[k] === 'd') y += 1;
      if (k in KEYMAP) held |= 1 << KEYMAP[k];
    }
    this.state.setLocal(x, y, held);
  }
}

// Gamepads (standard mapping): A jump, X attack, Y heavy, B / RT dash, LB / LT / RB throw.
const PADMAP = [[0, 0], [2, 1], [3, 2], [1, 3], [7, 3], [4, 4], [5, 4], [6, 4]];
export class GamepadInputs {
  constructor() { this.states = new Map(); }
  // Returns indexes of pads that pressed something this poll (for joining).
  poll() {
    const pressed = [];
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      let st = this.states.get(gp.index);
      if (!st) { st = new InputState(); st.resync = false; this.states.set(gp.index, st); }
      let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
      if (Math.hypot(x, y) < 0.25) { x = 0; y = 0; }
      const B = (i) => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
      if (B(14)) x = -1; if (B(15)) x = 1; if (B(12)) y = -1; if (B(13)) y = 1;
      let held = 0;
      for (const [bi, bit] of PADMAP) if (B(bi)) held |= 1 << bit;
      if (held && !st.held) pressed.push(gp.index);
      st.start = B(9);
      st.setLocal(x, y, held);
    }
    return pressed;
  }
}
