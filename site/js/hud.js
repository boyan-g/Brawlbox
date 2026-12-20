// Bottom HUD, drawn into the game canvas as pixel art: one card per fighter with a Doom-style face
// (looks around, winces when hit, gets bruised as health drops), damage %, lives and the held weapon.
// Only the names are HTML (so any alphabet works), in a pixel font.

import { COLORS, PHYS } from './game/const.js';
import { ITEMS } from './game/moves.js';
import { spriteCanvas } from './sprites.js';
import { THEME_PAL } from './render.js';
import { drawPortrait, drawMini, hasPortrait } from './faces.js';

// The HUD covers the bottom 26 px of the canvas: the 20 px strip plus the bottom of the level's outer wall.
const HUD_H = 26;
const CARD_H = 24;
const INK = '#14121c';

// ---------- tiny bitmap fonts
const BIG = {   // 5x7, chunky
  '0': ['.###.', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'],
  '1': ['..##.', '.###.', '..##.', '..##.', '..##.', '..##.', '.####'],
  '2': ['.###.', '##.##', '...##', '..##.', '.##..', '##...', '#####'],
  '3': ['####.', '...##', '...##', '.###.', '...##', '...##', '####.'],
  '4': ['...##', '..###', '.#.##', '#..##', '#####', '...##', '...##'],
  '5': ['#####', '##...', '####.', '...##', '...##', '##.##', '.###.'],
  '6': ['.###.', '##...', '##...', '####.', '##.##', '##.##', '.###.'],
  '7': ['#####', '...##', '...##', '..##.', '.##..', '.##..', '.##..'],
  '8': ['.###.', '##.##', '##.##', '.###.', '##.##', '##.##', '.###.'],
  '9': ['.###.', '##.##', '##.##', '.####', '...##', '...##', '.###.'],
  '%': ['##..#', '##.##', '...#.', '..#..', '.#...', '##.##', '#..##'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
};
const MINI = {  // 3x5 (some wider)
  '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'], '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '###', '..#', '###'], '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'], '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'], 'x': ['...', '#.#', '.#.', '#.#', '...'],
  'E': ['###', '#..', '##.', '#..', '###'], 'H': ['#.#', '#.#', '###', '#.#', '#.#'], 'N': ['#..#', '##.#', '#.##', '#..#', '#..#'],
  'inf': ['.....', '.#.#.', '#.#.#', '.#.#.', '.....'],
};
function glyph(c, g, x, y, color) {
  c.fillStyle = color;
  for (let j = 0; j < g.length; j++) for (let i = 0; i < g[j].length; i++) if (g[j][i] === '#') c.fillRect(x + i, y + j, 1, 1);
}
function text(c, font, s, x, y, color, shadow) {
  let cx = x;
  for (const ch of s) {
    const g = font[ch]; if (!g) { cx += 3; continue; }
    if (shadow) glyph(c, g, cx + 1, y + 1, shadow);
    glyph(c, g, cx, y, color);
    cx += g[0].length + 1;
  }
  return cx - x - 1;
}
const textWidth = (font, s) => [...s].reduce((w, ch) => w + (font[ch] ? font[ch][0].length + 1 : 3), -1);
const rect = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

// ---------- the face (20x20)
const SKIN = '#f2c79b', SKIN_D = '#d99d72', BROW = '#3a2418', MOUTH = '#6e2620', TEETH = '#fff6e0';
const BLOOD = '#d4303a', BRUISE = '#a06cb0', BRUISE_D = '#5e2e70', TONGUE = '#e8707a';
const HOOD = [[6, 13], [4, 15], [3, 16], [2, 17], [2, 17], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [1, 18], [2, 17], [2, 17], [3, 16], [4, 15], [6, 13]];
const SKIN_ROWS = { 7: [3, 16], 8: [3, 16], 9: [3, 16], 10: [3, 16], 11: [3, 16], 12: [3, 16], 13: [3, 16], 14: [4, 15], 15: [4, 15], 16: [5, 14], 17: [7, 12] };

const EXPR = {
  idle:   { eyes: 'open', brows: 'flat', mouth: 'line' },
  fight:  { eyes: 'open', brows: 'angry', mouth: 'tight' },
  angry:  { eyes: 'open', brows: 'angry', mouth: 'teeth' },
  pain:   { eyes: 'shut', brows: 'worried', mouth: 'teeth' },
  ouch:   { eyes: 'wide', brows: 'worried', mouth: 'open' },
  scared: { eyes: 'wide', brows: 'worried', mouth: 'o' },
  hurt:   { eyes: 'open', brows: 'worried', mouth: 'frown' },
  grin:   { eyes: 'open', brows: 'angry', mouth: 'grin' },
  god:    { eyes: 'god', brows: 'flat', mouth: 'grin' },
  dead:   { eyes: 'x', brows: 'flat', mouth: 'tongue' },
  sleep:  { eyes: 'shut', brows: 'flat', mouth: 'line' },
};

// level: 0 (fresh) .. 4 (beaten up)
export function drawFace(c, x0, y0, colorIdx, { expr = 'idle', look = 0, blink = false, level = 0, t = 0 } = {}) {
  const col = COLORS[colorIdx] || COLORS[0];
  const P = (x, y, color, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(x0 + x, y0 + y, w, h); };
  const E = EXPR[expr] || EXPR.idle;
  const lx = Math.max(-1, Math.min(1, look | 0));

  // hood, outline and shading
  HOOD.forEach(([a, b], y) => { P(a, y, INK, b - a + 1); if (y > 0 && y < 19) P(a + 1, y, col.main, b - a - 1); });
  for (let y = 3; y < 17; y++) P(HOOD[y][1] - 1, y, col.dark);
  P(5, 1, col.light, 3); P(4, 2, col.light, 2);
  // skin
  for (const y in SKIN_ROWS) { const [a, b] = SKIN_ROWS[y]; P(a, +y, SKIN, b - a + 1); }
  P(14, 8, SKIN_D, 2, 8); P(6, 17, SKIN_D, 6); P(5, 16, SKIN_D); P(14, 16, SKIN_D);
  // headband with a knot and tails that flutter
  P(2, 5, col.light, 16); P(2, 6, col.light, 16);
  const wv = Math.sin(t * 6) > 0 ? 1 : 0;
  P(17, 6, col.dark); P(18, 7, col.light); P(19, 8 + wv, col.light); P(18, 9, col.light); P(19, 10 - wv, col.light);   // knot + two ribbon ends
  if (level >= 3) { P(8, 5, col.main, 2, 2); P(8, 6, INK); }   // torn headband

  // bruises under the features
  if (level >= 1) { P(4 + lx, 12, BLOOD); P(5 + lx, 13, BLOOD); }
  if (level >= 2) { P(12 + lx, 11, BRUISE, 3); P(11 + lx, 7, BLOOD, 2); }
  if (level >= 3) { P(4 + lx, 9, BRUISE_D, 1, 2); P(5 + lx, 11, BRUISE_D, 3); P(8 + lx, 9, BRUISE_D, 1, 2); P(5 + lx, 8, BRUISE, 3); }
  if (level >= 4) { P(11 + lx, 9, BRUISE_D, 1, 2); P(15 + lx, 9, BRUISE_D, 1, 2); P(13 + lx, 12, '#c99ab8', 2); P(13 + lx, 13, '#c99ab8'); }

  // eyes (left eye at x 5..7, right at 12..14)
  const ex = [5 + lx, 12 + lx];
  const eyes = blink && E.eyes !== 'x' && E.eyes !== 'wide' ? 'shut' : E.eyes;
  const browUp = eyes === 'wide' ? -1 : 0;
  for (let k = 0; k < 2; k++) {
    const x = ex[k];
    if (eyes === 'open' || eyes === 'god') {
      P(x, 9, eyes === 'god' ? '#ffe066' : '#ffffff', 3, 2);
      P(x + 1 + lx, 9, eyes === 'god' ? '#fffbe0' : INK, 1, 2);
      if (k === 0 && level >= 3 && eyes === 'open') P(x, 9, SKIN_D, 3);   // swollen eye half shut
    } else if (eyes === 'wide') {
      P(x, 8, '#ffffff', 3, 3); P(x + 1, 9, INK);
    } else if (eyes === 'shut') {
      P(x, 10, INK, 3); P(k === 0 ? x : x + 2, 9, INK);
    } else if (eyes === 'x') {
      P(x, 8, INK); P(x + 2, 8, INK); P(x + 1, 9, INK); P(x, 10, INK); P(x + 2, 10, INK);
    }
  }
  // brows
  const by = 8 + browUp;
  if (E.brows === 'flat') { P(ex[0], by, BROW, 3); P(ex[1], by, BROW, 3); }
  if (E.brows === 'angry') { P(ex[0], by - 1, BROW); P(ex[0] + 1, by, BROW, 2); P(ex[1], by, BROW, 2); P(ex[1] + 2, by - 1, BROW); }
  if (E.brows === 'worried') { P(ex[0], by, BROW, 2); P(ex[0] + 2, by - 1, BROW); P(ex[1], by - 1, BROW); P(ex[1] + 1, by, BROW, 2); }
  if (E.brows === 'flat' && level >= 3) P(ex[0], by, BRUISE_D, 3);

  // nose
  P(9 + lx, 11, SKIN_D); P(9 + lx, 12, SKIN_D, 2);
  // mouth (centre at mx, row 14)
  const mx = 9 + lx;
  switch (E.mouth) {
    case 'line': P(mx - 1, 14, MOUTH, 4); break;
    case 'tight': P(mx, 14, MOUTH, 2); break;
    case 'frown': P(mx - 1, 14, MOUTH, 4); P(mx - 2, 15, MOUTH); P(mx + 3, 15, MOUTH); break;
    case 'teeth': P(mx - 2, 13, MOUTH, 6); P(mx - 2, 14, TEETH, 6); P(mx, 14, MOUTH); P(mx + 2, 14, MOUTH); P(mx - 2, 15, MOUTH, 6); break;
    case 'grin': P(mx - 3, 13, MOUTH); P(mx + 4, 13, MOUTH); P(mx - 3, 14, MOUTH); P(mx - 2, 14, TEETH, 6); P(mx + 4, 14, MOUTH); P(mx - 2, 15, MOUTH, 6); break;
    case 'open': P(mx, 13, MOUTH, 2); P(mx - 1, 14, MOUTH, 4); P(mx - 1, 15, MOUTH, 4); P(mx, 16, MOUTH, 2); P(mx, 15, TONGUE, 2); break;
    case 'o': P(mx, 14, MOUTH, 2, 2); break;
    case 'tongue': P(mx - 1, 14, MOUTH, 4); P(mx + 1, 15, TONGUE, 2); P(mx + 2, 16, TONGUE); break;
  }
  // blood over everything
  if (level >= 3) { P(mx, 13, BLOOD); }
  if (level >= 4) { P(16, 8, BLOOD); P(16, 9, BLOOD); P(15, 10, BLOOD); P(mx + 3, 15, BLOOD); P(6, 2, INK); P(7, 3, INK); P(15, 4, INK); }
  if (level >= 2 && Math.sin(t * 2.3) > 0.2) P(3, 8 + ((t * 4) | 0) % 3, '#bff3ff');   // sweat
  if (expr === 'sleep') { const z = ((t * 2) | 0) % 2; P(16, 1 + z, '#ffffff', 2); P(17, 2 + z, '#ffffff'); P(16, 3 + z, '#ffffff', 2); }
}

// ---------- per-fighter face state
class FaceState {
  constructor() { this.look = 0; this.lookT = 1; this.blinkT = 2 + Math.random() * 3; this.blink = 0; this.expr = null; this.exprT = 0; this.lastPct = 0; this.shakeT = 0; }
  update(dt, f) {
    this.exprT -= dt; this.shakeT -= dt;
    this.lookT -= dt;
    if (this.lookT <= 0 && this.exprT <= 0) { this.look = [-1, 0, 0, 1][(Math.random() * 4) | 0]; this.lookT = 0.6 + Math.random() * 1.6; }
    this.blinkT -= dt; this.blink -= dt;
    if (this.blinkT <= 0) { this.blink = 0.12; this.blinkT = 2 + Math.random() * 4; }
    if (f && f.pct > this.lastPct) this.shakeT = 0.3;
    if (f) this.lastPct = f.pct;
  }
  set(expr, t, look) { this.expr = expr; this.exprT = t; if (look !== undefined) { this.look = look; this.lookT = t + 0.3; } }
  current(f, W, online, health) {
    if (!online) return 'sleep';
    if (!f || f.dead) return 'dead';
    if (this.exprT > 0) return this.expr;
    if (f.state === 'stun' && f.launched && Math.hypot(f.vx, f.vy) > PHYS.koSpeed * 0.8) return 'scared';
    if (f.state === 'stun') return 'pain';
    if (f.invulnT > 0.3) return 'god';
    if (f.state === 'charge') return 'angry';
    if (f.state === 'attack') return 'fight';
    if (health < 0.25) return 'hurt';
    return 'idle';
  }
}

export function healthOf(f) { return f ? Math.max(0, Math.min(1, 1 - f.pct / Math.max(1, PHYS.hpRange))) : 0; }
const levelOf = (h) => (h > 0.8 ? 0 : h > 0.6 ? 1 : h > 0.4 ? 2 : h > 0.2 ? 3 : 4);

const CPU_TAG = { easy: ['E', '#6be07a'], normal: ['N', '#f5c33b'], hard: ['H', '#ff6a6a'] };

// vw, vh: canvas size in game pixels
export function cardRects(n, vw = 480, vh = 270) {
  const gap = 2;
  const cw = Math.min(80, Math.floor((vw - 6 - gap * (n - 1)) / Math.max(1, n)));
  const total = n * cw + gap * (n - 1);
  const x0 = Math.floor((vw - total) / 2);
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (cw + gap), y: vh - HUD_H + 1, w: cw, h: CARD_H }));
}

export class Hud {
  constructor(el) { this.el = el; this.cards = []; this.faces = new Map(); this.t = 0; this.vw = 480; this.vh = 270; }

  // cards: [{ fid, name, bot: 'easy'|'normal'|'hard'|null, leader, online }]
  setCards(cards) {
    this.cards = cards;
    const { vw, vh } = this;
    const rects = cardRects(cards.length, vw, vh);
    this.el.innerHTML = cards.map((c, i) => {
      const r = rects[i];
      return `<div class="hn" style="left:${(r.x + 25) / vw * 100}%;top:${(r.y + 2) / vh * 100}%;width:${(r.w - 27 - (c.bot || c.leader ? 6 : 0)) / vw * 100}%">${esc(c.name)}</div>`;
    }).join('');
    for (const c of cards) if (!this.faces.has(c.fid)) this.faces.set(c.fid, new FaceState());
  }

  onEvent(e, W) {
    const face = (id) => this.faces.get(id);
    switch (e.type) {
      case 'hit': {
        const v = face(e.vic), vic = W.get(e.vic), att = e.att != null ? W.get(e.att) : null;
        const look = att && vic ? Math.sign(att.cx - vic.cx) : undefined;
        if (v) v.set(e.speed > 380 || e.dmg >= 12 ? 'ouch' : 'pain', e.speed > 380 ? 0.8 : 0.5, look);
        if (att && face(att.id) && !(face(att.id).exprT > 0)) face(att.id).set('fight', 0.25);
        break;
      }
      case 'ko': if (e.by != null && face(e.by)) face(e.by).set('grin', 1.3); break;
      case 'pickup': if (face(e.id)) face(e.id).set('grin', 0.8); break;
      case 'tech': if (face(e.id)) face(e.id).set('grin', 0.6); break;
    }
  }

  draw(c, W, dt) {
    this.t += dt;
    const k = c.getTransform ? c.getTransform().a || 1 : 1;   // the game canvas is drawn at 2x
    const VW = Math.round(c.canvas.width / k), VH = Math.round(c.canvas.height / k), HY = VH - HUD_H;
    if (VW !== this.vw || VH !== this.vh) { this.vw = VW; this.vh = VH; this.setCards(this.cards); }   // arena size changed
    const P = THEME_PAL[W.level.theme] || THEME_PAL.temple;
    // strip
    rect(c, 0, HY, VW, VH - HY, P.dark);
    for (let y = HY + 2; y < VH; y += 2) for (let x = (y / 2) % 2 ? 1 : 3; x < VW; x += 4) rect(c, x, y, 1, 1, 'rgba(0,0,0,0.25)');
    rect(c, 0, HY, VW, 1, INK); rect(c, 0, HY + 1, VW, 1, P.light); rect(c, 0, VH - 1, VW, 1, INK);
    const rects = cardRects(this.cards.length, VW, VH);
    this.cards.forEach((card, i) => this.drawCard(c, rects[i], card, W.get(card.fid), W, dt));
  }

  drawCard(c, r, card, f, W, dt) {
    const face = this.faces.get(card.fid) || new FaceState();
    face.update(dt, f);
    const colorIdx = f ? f.color : 0, col = COLORS[colorIdx];
    const out = f && W.mode === 'match' && f.dead && f.stocks <= 0;
    const health = healthOf(f);
    // frame
    rect(c, r.x, r.y, r.w, r.h, INK);
    rect(c, r.x + 1, r.y + 1, r.w - 2, r.h - 2, col.dark);
    for (let y = r.y + 3; y < r.y + r.h - 2; y += 2) for (let x = r.x + 24 + ((y >> 1) % 2 ? 0 : 2); x < r.x + r.w - 2; x += 4) rect(c, x, y, 1, 1, 'rgba(0,0,0,0.22)');
    rect(c, r.x + 1, r.y + 1, r.w - 2, 1, col.main); rect(c, r.x + 1, r.y + r.h - 2, r.w - 2, 1, 'rgba(0,0,0,0.45)');
    // portrait
    rect(c, r.x + 1, r.y + 1, 22, 22, col.main);
    rect(c, r.x + 2, r.y + 2, 20, 20, '#0d0b14');
    const expr = out ? 'dead' : face.current(f, W, card.online, health);
    const fo = { expr, look: face.look, blink: face.blink > 0, level: f ? levelOf(health) : 0, t: this.t + card.fid * 1.7 };
    if (!(card.char && hasPortrait(card.char) && drawPortrait(c, r.x + 2, r.y + 2, card.char, fo))) drawFace(c, r.x + 2, r.y + 2, colorIdx, fo);
    // damage %
    const tx = r.x + 25;
    if (f && !out) {
      const pct = Math.round(f.pct);
      const heat = Math.min(1, f.pct / 180);
      const color = `rgb(255,${Math.round(255 - heat * 190)},${Math.round(255 - heat * 225)})`;
      const j = face.shakeT > 0 ? Math.round((Math.random() - 0.5) * 2) : 0;
      text(c, BIG, pct + '%', tx + j, r.y + 8 + (face.shakeT > 0 ? Math.round((Math.random() - 0.5) * 2) : 0), color, INK);
    } else text(c, BIG, '-', tx, r.y + 8, '#8a8494', INK);
    // lives
    const ly = r.y + 17;
    if (W.mode === 'match' && f) {
      const n = Math.max(0, f.stocks), room = r.w - 27 - 14;
      const life = (x) => { if (!(card.char && drawMini(c, x, ly, card.char))) this.head(c, x, ly, col); };
      if (n * 5 - 1 <= room && n <= 4) for (let k = 0; k < n; k++) life(tx + k * 5);
      else if (n > 0) { life(tx); text(c, MINI, 'x' + n, tx + 5, ly - 0, '#ffffff'); }
    } else glyph(c, MINI.inf, tx, ly - 1, '#cfc8e8');   // warm-up: endless lives
    // weapon (or feather) on the right of the lives row
    const wt = f && f.weapon ? f.weapon.type : f && f.feather > 0 ? 'feather' : null;
    if (wt) this.weapon(c, wt, r.x + r.w - 3, ly + 2, f.weapon && ITEMS[wt].kind === 'ranged' && wt !== 'boomerang' ? f.weapon.ammo : null, r.y + r.h - 1);
    // CPU level / leader tag, top-right
    if (card.bot && CPU_TAG[card.bot]) {
      const [l, cl] = CPU_TAG[card.bot], w = textWidth(MINI, l);
      rect(c, r.x + r.w - w - 4, r.y + 2, w + 2, 7, INK); text(c, MINI, l, r.x + r.w - w - 3, r.y + 3, cl);
    } else if (card.leader) {
      const sx = r.x + r.w - 7, sy = r.y + 3;
      rect(c, sx + 2, sy, 1, 5, '#f5c33b'); rect(c, sx, sy + 2, 5, 1, '#f5c33b'); rect(c, sx + 1, sy + 1, 3, 3, '#f5c33b');
    }
    if (out) { c.fillStyle = 'rgba(10,8,16,0.55)'; c.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); }
    else if (!card.online) { c.fillStyle = 'rgba(10,8,16,0.35)'; c.fillRect(r.x + 23, r.y + 1, r.w - 24, r.h - 2); }
  }

  head(c, x, y, col) {   // 4x4 life icon: a tiny ninja head
    rect(c, x + 1, y, 2, 1, col.main); rect(c, x, y + 1, 4, 1, col.light); rect(c, x, y + 2, 4, 1, col.main); rect(c, x + 1, y + 2, 2, 1, '#f2c79b'); rect(c, x + 1, y + 3, 2, 1, col.main);
  }

  weapon(c, type, right, cy, ammo, bottom) {
    const s = spriteCanvas(type), sil = silhouette(type);
    const tall = s.h > s.w;
    const w = tall ? s.h : s.w, h = tall ? s.w : s.h;
    const x = right - w, y = Math.min(Math.round(cy - h / 2), bottom - h);   // stay inside the card
    const put = (img, dx, dy) => {
      c.save();
      if (tall) { c.translate(x + w + dx, y + dy); c.rotate(Math.PI / 2); c.drawImage(img, 0, 0); }
      else c.drawImage(img, x + dx, y + dy);
      c.restore();
    };
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(sil, dx, dy);   // dark outline so it reads on any colour
    put(s.canvas, 0, 0);
    if (ammo != null) { const t = String(ammo); text(c, MINI, t, x - textWidth(MINI, t) - 2, cy - 2, '#ffe7a3'); }
  }
}

const silCache = new Map();
function silhouette(type) {
  if (silCache.has(type)) return silCache.get(type);
  const s = spriteCanvas(type), cv = document.createElement('canvas');
  cv.width = s.w; cv.height = s.h;
  const x = cv.getContext('2d');
  x.drawImage(s.canvas, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = INK; x.fillRect(0, 0, s.w, s.h);
  silCache.set(type, cv);
  return cv;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
