// Seeded random numbers, so a level code always rebuilds the same level.

function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

export function makeRng(seed) {
  let a = hashSeed(String(seed));
  const next = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    float: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: p => next() < p,
    pick: arr => arr[Math.floor(next() * arr.length)],
    // weighted({ a: 3, b: 1 }) -> 'a' three times as often as 'b'
    weighted(obj) {
      let sum = 0;
      for (const k in obj) sum += Math.max(0, obj[k]);
      let x = next() * sum;
      for (const k in obj) { x -= Math.max(0, obj[k]); if (x < 0) return k; }
      return Object.keys(obj)[0];
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      return arr;
    },
  };
  return r;
}

const SEED_ALPH = 'BCDFGHJKLMNPQRSTVWXZ23456789';
export function randomSeed() {
  let s = '';
  for (let i = 0; i < 5; i++) s += SEED_ALPH[Math.floor(Math.random() * SEED_ALPH.length)];
  return s;
}
