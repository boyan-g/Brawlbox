// Prints generated levels as text.  node tools/print-level.mjs K7F2Q frost-AB12
//   #  block   =  one-way   I ice   s slime   b bounce   ^v<> spikes   ~ lava   { } conveyors
//   c  crumbling   X breakable   S spring   F fan   @ spawn   * item spot

import { generate } from '../site/js/game/gen.js';
import { TL } from '../site/js/game/tiles.js';

const CH = {
  [TL.EMPTY]: '.', [TL.SOLID]: '#', [TL.ONEWAY]: '=', [TL.ICE]: 'I', [TL.SLIME]: 's', [TL.BOUNCE]: 'b',
  [TL.SPIKE_U]: '^', [TL.SPIKE_D]: 'v', [TL.SPIKE_L]: '<', [TL.SPIKE_R]: '>', [TL.LAVA]: '~',
  [TL.CONV_L]: '{', [TL.CONV_R]: '}', [TL.CRUMBLE]: 'c', [TL.BREAK]: 'X', [TL.SPRING]: 'S', [TL.FAN]: 'F', [TL.METAL]: 'M',
};
const seeds = process.argv.slice(2);
if (!seeds.length) seeds.push('K7F2Q');
for (const s of seeds) {
  const L = generate(s);
  console.log(`\n${L.seed}  ${L.name}  (attempts: ${L.attempts}, zones: ${L.zones.map(z => z.type).join(' ') || 'none'}, portals: ${L.portals.length}, movers: ${L.movers.length})`);
  for (let y = 0; y < L.h; y++) {
    let row = '';
    for (let x = 0; x < L.w; x++) {
      let c = CH[L.get(x, y)] || '?';
      if (L.spawns.some(p => p.x === x && p.y === y + 1)) c = '@';
      if (L.itemSpots.some(p => p.x === x && p.y === y + 1)) c = '*';
      row += c;
    }
    console.log(row);
  }
}
