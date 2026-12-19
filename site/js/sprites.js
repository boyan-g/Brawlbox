// Pixel-art sprites as text. Each character is a palette colour, '.' is transparent.
// `pivot` is where the hand holds it (for weapons) or its centre.

const PAL = {
  k: '#14121c', s: '#c9d2df', w: '#ffffff', g: '#e8c35a', h: '#8a5a32', d: '#4f321f', e: '#5f6676',
  r: '#e8484f', R: '#a12838', b: '#3f8cf0', y: '#f5c33b', o: '#f0823a', l: '#8fe9ff', n: '#2a2833',
  p: '#ff7aa8', c: '#bff3ff', m: '#7a8296', f: '#ffd9a0',
};

export const SPRITES = {
  sword: { pivot: [1, 1], rows: [
    '...g.........',
    'hhhgssssssssw',
    '...g.........',
  ] },
  spear: { pivot: [4, 1], rows: [
    '................s..',
    'hhhhhhhhhhhhhhhsssw',
    '................s..',
  ] },
  hammer: { pivot: [1, 3], rows: [
    '.........eee',
    '.........sss',
    '.........sws',
    'hhhhhhhhhsss',
    '.........sss',
    '.........sss',
    '.........eee',
  ] },
  nunchaku: { pivot: [1, 1], rows: [
    '.....m.....',
    'dhhh.m.hhhd',
    '...........',
  ] },
  bow: { pivot: [2, 5], rows: [
    'wh..',
    'w.h.',
    'w..h',
    'w..h',
    'w..h',
    'w.gh',
    'w..h',
    'w..h',
    'w..h',
    'w.h.',
    'wh..',
  ] },
  blaster: { pivot: [1, 3], rows: [
    '..eeeeee.',
    '.essssbll',
    '.eekeeee.',
    '.dd......',
    '.dd......',
  ] },
  shuriken: { pivot: [2, 2], rows: [
    '..s..',
    '.sms.',
    'smwms',
    '.sms.',
    '..s..',
  ] },
  boomerang: { pivot: [1, 1], rows: [
    'hhhhh',
    'hhhh.',
    'hh...',
    'hh...',
    'h....',
  ] },
  bombs: { pivot: [3, 3], rows: [
    '....yo',
    '...nn.',
    '.nnnn.',
    'nnwnnn',
    'nnnnnn',
    'nnnnnn',
    '.nnnn.',
  ] },
  heart: { pivot: [3, 3], rows: [
    '.rr.rr.',
    'rwrrrrr',
    'rrrrrrr',
    '.rrrrR.',
    '..rRR..',
    '...R...',
  ] },
  feather: { pivot: [2, 4], rows: [
    '...w',
    '..wc',
    '.wcc',
    '.wcc',
    'wcc.',
    'wc..',
    'c...',
    'm...',
  ] },
};

const cache = new Map();
// Returns a canvas for the sprite (scale 1)
export function spriteCanvas(name) {
  if (cache.has(name)) return cache.get(name);
  const sp = SPRITES[name];
  const c = document.createElement('canvas');
  c.width = sp.rows[0].length; c.height = sp.rows.length;
  const x = c.getContext('2d');
  sp.rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      x.fillStyle = PAL[ch] || '#f0f';
      x.fillRect(i, j, 1, 1);
    }
  });
  const out = { canvas: c, pivot: sp.pivot, w: c.width, h: c.height };
  cache.set(name, out);
  return out;
}

// Draw a sprite rotated around its pivot, with nearest-neighbour pixels
export function drawSprite(ctx, name, x, y, angle = 0, flipY = false) {
  const s = spriteCanvas(name);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (angle) ctx.rotate(angle);
  if (flipY) ctx.scale(1, -1);
  ctx.drawImage(s.canvas, -s.pivot[0], -s.pivot[1]);
  ctx.restore();
}
