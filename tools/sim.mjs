// Headless test: generates levels and runs CPU-only matches in Node.
//   node tools/sim.mjs            -> 20 matches of 4 bots, prints stats
//   node tools/sim.mjs 50 6       -> 50 matches of 6 bots
//   node tools/sim.mjs 30 4 easy  -> CPU level: easy | normal | hard | mix (mix = levels take turns, reports wins per level)
//   node tools/sim.mjs 20 6 hard large -> arena size: normal | large | huge
// Checks for crashes, NaN positions, fighters stuck in walls, and reports how KOs happen.

import { generate, THEME_KEYS } from '../site/js/game/gen.js';
import { World } from '../site/js/game/world.js';
import { Bot, BOT_LEVEL_KEYS } from '../site/js/game/bot.js';
import { STEP, PHYS } from '../site/js/game/const.js';
import { embedded } from '../site/js/game/physics.js';

// BB_TUNE='{"atkSize":2}' overrides PHYS values for the run
if (process.env.BB_TUNE) Object.assign(PHYS, JSON.parse(process.env.BB_TUNE));
const matches = +process.argv[2] || 20;
const players = +process.argv[3] || 4;
const levelArg = process.argv[4] || 'hard';
const sizeArg = process.argv[5] || 'normal';
const moodArg = process.argv[6] || '';       // level style: clean, calm, balanced, chaos, playground, danger (none = wild)
const wins = {}, entries = {};
const maxSecs = 240;

let totalKO = 0, koPct = [], causes = {}, durations = [], timeouts = 0, problems = 0, events = {};
const t0 = Date.now();
for (let m = 0; m < matches; m++) {
  const seed = (sizeArg !== 'normal' ? sizeArg + '-' : '') + (moodArg ? moodArg + '-' : '') + THEME_KEYS[m % THEME_KEYS.length] + '-M' + m;
  const level = generate(seed);
  const W = new World(level, { mode: 'match', stocks: 3, items: true });
  const bots = [];
  const levelOf = {};
  for (let i = 0; i < players; i++) {
    const lv = levelArg === 'mix' ? BOT_LEVEL_KEYS[(i + m) % BOT_LEVEL_KEYS.length] : levelArg;
    W.addFighter(i + 1, i, 'CPU' + (i + 1), i); bots.push(new Bot(i + 1, lv));
    levelOf[i + 1] = lv; entries[lv] = (entries[lv] || 0) + 1;
  }
  const byId = new Map(bots.map(b => [b.id, b]));
  let frames = 0;
  const pctBefore = new Map();
  while (!W.over && frames < maxSecs * 60) {
    for (const f of W.fighters) if (!f.dead) pctBefore.set(f.id, f.pct);
    W.step(id => byId.get(id).input(W, STEP));
    frames++;
    for (const e of W.events) {
      events[e.type] = (events[e.type] || 0) + 1;
      if (e.type === 'ko') { totalKO++; causes[e.cause] = (causes[e.cause] || 0) + 1; koPct.push(pctBefore.get(e.id) || 0); }
    }
    W.events.length = 0;
    for (const f of W.fighters) {
      if (f.dead) continue;
      if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) { problems++; console.log('NaN position', seed, f.id); f.x = 100; f.y = 100; }
      if (embedded(W.level, f)) { problems++; console.log('embedded', seed, f.id, f.x.toFixed(1), f.y.toFixed(1), f.state); }
    }
  }
  if (!W.over) timeouts++;
  else if (W.winnerId != null) wins[levelOf[W.winnerId]] = (wins[levelOf[W.winnerId]] || 0) + 1;
  durations.push(frames / 60);
}
koPct.sort((a, b) => a - b);
const q = p => koPct[Math.floor(p * (koPct.length - 1))] ?? 0;
console.log(`${matches} matches x ${players} bots in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('match length (s): avg', (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1), 'timeouts', timeouts);
console.log('KOs', totalKO, 'by cause', causes);
console.log('damage % at KO: 25th', q(0.25), 'median', q(0.5), '75th', q(0.75));
console.log('events', events);
if (levelArg === 'mix') for (const k of BOT_LEVEL_KEYS) console.log(`${k}: won ${wins[k] || 0} of ${matches} matches (${entries[k] || 0} fighters entered)`);
console.log(problems ? `PROBLEMS: ${problems}` : 'no problems found');
