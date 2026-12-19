// A level: tile grid + zones, portals, moving platforms, spawn points and item spots.
// toJSON()/fromJSON() is the save format the level editor will use.

import { W, H, T } from './const.js';
import { TL } from './tiles.js';

export class Level {
  constructor(w = W, h = H) {
    this.w = w; this.h = h;
    this.tiles = new Uint8Array(w * h);
    this.theme = 'temple';
    this.seed = '';
    this.name = '';
    this.zones = [];      // { type: 'flip'|'low'|'wind', x, y, w, h } in pixels
    this.portals = [];    // { x, y, w, h, to } in pixels; `to` = index of partner
    this.movers = [];     // { x1, y1, x2, y2, w, period, phase } moving one-way platforms, pixels
    this.spawns = [];     // { x, y } tile coords of the floor tile a fighter stands on
    this.itemSpots = [];  // { x, y } same
    this.version = 0;     // bumps on every tile change (renderer redraws)
    this.dirty = [];      // changed tile indexes since the renderer last looked
  }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.inside(x, y) ? this.tiles[y * this.w + x] : TL.SOLID; }
  set(x, y, v) {
    if (!this.inside(x, y)) return;
    const i = y * this.w + x;
    if (this.tiles[i] === v) return;
    this.tiles[i] = v; this.version++; this.dirty.push(i);
  }
  fill(x0, y0, x1, y1, v) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, v);
  }
  // Fighter standing on floor tile (x, y): top-left corner of an 8x13 body
  standPos(x, y) { return { x: x * T + 1, y: y * T - 13 }; }

  clone() { return Level.fromJSON(this.toJSON()); }

  toJSON() {
    // Run-length encoded tiles: "id*count,id*count,..."
    const runs = [];
    let cur = this.tiles[0], n = 0;
    for (let i = 0; i < this.tiles.length; i++) {
      if (this.tiles[i] === cur) n++;
      else { runs.push(cur + '*' + n); cur = this.tiles[i]; n = 1; }
    }
    runs.push(cur + '*' + n);
    return {
      v: 1, w: this.w, h: this.h, theme: this.theme, seed: this.seed, name: this.name,
      tiles: runs.join(','),
      zones: this.zones.map(z => ({ ...z })),
      portals: this.portals.map(p => ({ ...p })),
      movers: this.movers.map(m => ({ ...m })),
      spawns: this.spawns.map(s => ({ ...s })),
      itemSpots: this.itemSpots.map(s => ({ ...s })),
    };
  }

  static fromJSON(o) {
    const L = new Level(o.w || W, o.h || H);
    L.theme = o.theme || 'temple'; L.seed = o.seed || ''; L.name = o.name || '';
    let i = 0;
    for (const run of String(o.tiles || '').split(',')) {
      if (!run) continue;
      const [id, n] = run.split('*').map(Number);
      for (let k = 0; k < n && i < L.tiles.length; k++) L.tiles[i++] = id;
    }
    L.zones = (o.zones || []).map(z => ({ ...z }));
    L.portals = (o.portals || []).map(p => ({ ...p }));
    L.movers = (o.movers || []).map(m => ({ ...m }));
    L.spawns = (o.spawns || []).map(s => ({ ...s }));
    L.itemSpots = (o.itemSpots || []).map(s => ({ ...s }));
    return L;
  }
}
