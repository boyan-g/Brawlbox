// HUD close-ups: a 20x20 animated portrait per character, Doom style. Each portrait is a base drawing
// (letters + palette); eyes, brows and mouth are drawn on top for the expression, damage builds up as
// health drops (level 0..4), and every character has its own idle animation and way of getting hurt.

const INK = '#14121c';
const MOUTH = '#6e2620', TEETH = '#fff6e0', TONGUE = '#e8707a', BLOOD = '#d4303a';
const BRUISE = '#a06cb0', BRUISE_D = '#5e2e70';

export const EXPR = {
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

// little pseudo-random helpers for idle animations (stable per time slot)
const hash = (n) => { let h = (n * 374761393) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const every = (t, period, len, seed = 0) => { const k = Math.floor((t + seed) / period); const u = (t + seed) - k * period; return u < len ? u / len : -1; };   // 0..1 during the event, -1 otherwise

// ---------------------------------------------------------------- the portraits
// Coordinates: eyes.x = left edge of each eye, eyes.y = top row. Mouth centre mx, row my.
const F = {};

F.gopnik = {
  pal: { K: INK, C: '#5fcde4', c: '#3b9fc2', S: '#eec39a', s: '#d9a066', B: '#8f563b', Y: '#fbf236', y: '#c9a52a' },
  base: [
    '....................',
    '.....KKKKKKKKK......',
    '...KKCCCCCCCCCKK....',
    '..KCCCCCCCCCCCCCK...',
    '..KCCCCCCCCcCCCCCK..',
    '..KCCCCCCCCCCCCCCCKK',
    '..KccccccccccccccccK',
    '..KBSSSSSSSSSSSSKKK.',
    '.KsBSSSSSSSSSSSSBK..',
    '.KsSSSSSSSSSSSSSSsK.',
    '.KsSSSSSSSSSSSSSSsK.',
    '..KSSSSSSSSSSSSSSK..',
    '..KSSSSSSSSSSSSSSK..',
    '..KSSSSSSSSSSSSSSK..',
    '..KsBSSSSSSSSSSBsK..',
    '...KBBSSSSSSSSBBK...',
    '...KsBBBBBBBBBBsK...',
    '....KKSSSSSSSSKK....',
    '...KYySSSSSSSSyYK...',
    '..KSSSYYYYYYYYSSSK..',
  ],
  skin: 'Ss', shade: '#d9a066',
  eyes: { style: 'human', x: [5, 12], y: 9 },
  brows: { color: '#5a3420' },
  nose: { x: 9, y: 11, color: '#d9a066' },
  mouth: { style: 'human', mx: 9, my: 14, gold: true },
  mini: ['.CC.', 'CCCC', 'SSSS', '.SS.'],
  over(s) {
    const { P, t, expr, level } = s;
    // chewing gum: jaw shifts while idle, and now and then a pink bubble
    const b = every(t, 7, 1.4, 1.3);
    if (expr === 'idle' && b >= 0) {
      const r = b < 0.8 ? Math.round(b / 0.8 * 3) : 0;
      if (b < 0.8) { P(10 - r, 14 - r, '#ff8fc8', 2 * r + 1, 2 * r + 1); P(9 - r, 15 - r, '#ff8fc8', 1, Math.max(1, r * 2 - 1)); P(10 - r + 1, 14 - r, '#ffd0ea'); }
      else if (b < 0.9) { P(7, 13, '#ff8fc8'); P(13, 13, '#ff8fc8'); P(8, 16, '#ff8fc8'); P(12, 16, '#ff8fc8'); }
    }
    if (level >= 3) { P(13, 6, INK, 4); P(14, 5, INK, 2); }       // brim torn
    if (level >= 2) { P(4, 12, '#f5d6b0', 3); P(5, 11, '#ffffff'); P(5, 13, '#ffffff'); }  // plaster on the cheek
  },
};

F.furi = {
  pal: { K: INK, O: '#df7126', o: '#b55a1c', G: '#6abe30', g: '#4e9a2a', D: '#8f563b', d: '#6e3f2a' },
  base: [
    '....................',
    '......KKKKKKKK......',
    '....KKOOOOOOOOKK....',
    '...KOOOOOOOOOOOOK...',
    '..KOOOOOOOOOOOOOOK..',
    '..KGGGGGGGGGGGGGOOKK',
    '..KooooooooooooooooK',
    '..KDDDDDDDDDDDDDKKK.',
    '.KdDDDDDDDDDDDDDDdK.',
    '.KdDDDDDDDDDDDDDDdK.',
    '.KdDDDDDDDDDDDDDDdK.',
    '..KDDDDDDDDDDDDDDK..',
    '..KDDDDDDDDDDDDDDK..',
    '..KDDDDDDDDDDDDDDK..',
    '..KDDDDDDDDDDDDDDK..',
    '...KDDDDDDDDDDDDK...',
    '....KDDDDDDDDDDK....',
    '.....KKDDDDDDKK.....',
    '...KGGGgDDDDgGGGK...',
    '..KGGGGGGGDGGGGGGK..',
  ],
  skin: 'Dd', shade: '#6e3f2a',
  eyes: { style: 'glow', x: [5, 12], y: 9, w: 3, h: 2, color: '#fbf236', core: '#fffbd0', lid: '#4a2818' },
  brows: { color: '#3a2016' },
  nose: { x: 9, y: 11, color: '#6e3f2a' },
  mouth: { style: 'human', mx: 9, my: 14, color: '#d95763', lip: true },
  bruise: ['#4a2a5a', '#2e1838'],
  mini: ['.OO.', 'OOOO', 'DDDD', '.DD.'],
  over(s) {
    const { P, t, level } = s;
    if (level >= 4) return;   // lost the leaf
    // the leaf on the cap sways
    const w = Math.sin(t * 2.2) > 0.3 ? 1 : Math.sin(t * 2.2) < -0.6 ? -1 : 0;
    const droop = level >= 3 ? 1 : 0, col = level >= 2 ? '#a8b83a' : '#6abe30', dk = level >= 2 ? '#7a8a2a' : '#4e9a2a';
    P(4, 2, dk); P(3, 1 + droop, col); P(2 + w, 0 + droop, col, 2); P(1 + w, 1 + droop, col); P(2 + w, 1 + droop, dk);
  },
};

F.ninjinja = {
  pal: { K: INK, A: '#5b6ee1', a: '#4655b8', L: '#5fcde4', l: '#3ea8c4' },
  base: [
    '....................',
    '......KKKKKKK.......',
    '....KKAAAAAAAKK.....',
    '...KAAAAAAAAAAAK....',
    '..KAAAAAAAAAAAAAK...',
    '..KAAAAAAAAAAAAAK...',
    '.KAAAAAAAAAAAAAAAK..',
    '.KLLLLLLLLLLLLLLLK..',
    '.KaLLLLLLLLLLLLLaK..',
    '.KaLLLLLLLLLLLLLaK..',
    '.KaLLLLLLLLLLLLLaK..',
    '.KLLLLLLLLLLLLLLLK..',
    '.KaAAAAAAAAAAAAAaK..',
    '.KaAAAAAAAAAAAAAaK..',
    '..KAAAAAAAAAAAAAK...',
    '..KaAAAAAAAAAAAaK...',
    '...KAAAAAAAAAAAK....',
    '....KKAAAAAAAKK.....',
    '...KAAAAAAAAAAAK....',
    '..KAAAAALLLAAAAAK...',
  ],
  skin: 'L', shade: '#3ea8c4',
  eyes: { style: 'glow', x: [5, 11], y: 9, w: 3, h: 1, color: '#fbf236', core: '#ffffff', lid: '#3ea8c4' },
  brows: { color: '#4655b8', y: 8 },
  mouth: { style: 'mask', mx: 9, my: 14, fold: '#4655b8' },
  bruise: ['#4655b8', '#2c357a'],
  mini: ['.AA.', 'LLLL', 'AAAA', '.AA.'],
  over(s) {
    const { P, t, level } = s;
    // the band's tails flutter on the right
    const w = Math.floor(t * 7) % 3;
    P(17, 8, '#5fcde4'); P(18, 8 + (w === 1 ? 1 : 0), '#5fcde4'); P(19, 7 + w, '#5fcde4'); P(18, 10, '#3ea8c4'); P(19, 11 - (w === 2 ? 1 : 0), '#3ea8c4');
    if (level >= 3) { P(12, 13, '#eec39a', 3, 2); P(12, 13, INK); }   // torn mask, skin showing
    if (level >= 4) { P(4, 3, '#eec39a', 2); P(5, 4, '#eec39a'); }
  },
};

F.carchi = {
  pal: { K: INK, Y: '#fbf236', y: '#c9a52a', R: '#e03434', B: '#5fcde4', S: '#d9a066', s: '#b87e4a', E: '#663931', e: '#4e2a24' },
  base: [
    '...Y.....YY.....Y...',
    '...YY...YYYY...YY...',
    '...YYYYYYYYYYYYYY...',
    '...YyBYYyRRyYYBYY...',
    '...yyyyyyyyyyyyyy...',
    '..KEEEEEEEEEEEEEEK..',
    '..KESSSSSSSSSSSSEK..',
    '..KESSSSSSSSSSSSEK..',
    '.KEESSSSSSSSSSSSEEK.',
    '.KESSSSSSSSSSSSSSEK.',
    '.KESSSSSSSSSSSSSSEK.',
    '..KSSSSSSSSSSSSSSK..',
    '..KESSSSSSSSSSSSEK..',
    '..KEEEEESSSSEEEEEK..',
    '..KEEEEEESSEEEEEEK..',
    '..KEEEEEEEEEEEEEEK..',
    '...KEEEEEeEEEEEEK...',
    '...KEEeEEEEEEeEEK...',
    '....KEEEEEEEEEEK....',
    '.....KKEEEEEEKK.....',
  ],
  skin: 'S', shade: '#b87e4a',
  eyes: { style: 'human', x: [5, 12], y: 9 },
  brows: { color: '#663931' },
  nose: { x: 9, y: 11, color: '#b87e4a' },
  mouth: { style: 'human', mx: 9, my: 14 },
  mini: ['Y.YY', 'YYYY', 'SSSS', 'EEEE'],
  over(s) {
    const { P, t, level } = s;
    // the crown's jewels twinkle
    const k = Math.floor(t * 3) % 7;
    if (k === 0) P(10, 3, '#ffffff'); if (k === 3) P(5, 3, '#ffffff'); if (k === 5) P(14, 3, '#ffffff');
    if (level >= 3) { P(16, 0, '#0d0b14'); P(15, 1, '#0d0b14', 2); P(14, 3, '#3a2a10'); }   // a point snapped, a gem gone
    if (level >= 4) { P(9, 0, '#0d0b14', 2); P(8, 2, INK); P(9, 3, INK); P(10, 4, INK); P(6, 16, '#2a1a14', 3); P(11, 17, '#2a1a14', 2); }   // cracked crown, singed beard
  },
};

F.baba = {
  pal: { K: INK, H: '#cbdbfc', h: '#9badb7', S: '#d9a066', s: '#b87e4a', P: '#e8909a', B: '#5b6ee1', W: '#ffffff' },
  base: [
    '.......KKKKK........',
    '......KHHHHHK.......',
    '.....KKHHHHHKK......',
    '...KKHHHHHHHHHKK....',
    '..KHHHHHHHHHHHHHK...',
    '..KHHHhhhhhhhhHHHK..',
    '..KHHSSSSSSSSSSHHK..',
    '..KHSSSSSSSSSSSSHK..',
    '..KHSSSSSSSSSSSSHK..',
    '.KHHSSSSSSSSSSSSHHK.',
    '.KHHSSSSSSSSSSSSHHK.',
    '.KHHSSSSSSSSSSSSHHK.',
    '.KHHPSSSSSSSSSSPHHK.',
    '.KHhSSSSSSSSSSSShHK.',
    '.KHhSSSSSSSSSSSShHK.',
    '.KHhKSSSSSSSSSSKhHK.',
    '.KHhKKSSSSSSSSKKhHK.',
    '.KHhBBKKSSSSKKBBhHK.',
    '.KHBBBBBBWWBBBBBBHK.',
    'KHBBBBBBBWWBBBBBBBHK',
  ],
  skin: 'SP', shade: '#b87e4a',
  eyes: { style: 'human', x: [5, 12], y: 9, pupil: '#2a7fa0' },
  brows: { color: '#9badb7' },
  nose: { x: 9, y: 11, color: '#b87e4a' },
  mouth: { style: 'human', mx: 9, my: 14, color: '#8a3a30' },
  mini: ['.HH.', 'HSSH', 'HSSH', 'BBBB'],
  over(s) {
    const { P, t, level, look } = s;
    // round glasses, with a glint now and then
    const x0 = 4 + look, x1 = 11 + look;
    P(x0, 8, '#9badb7', 5); P(x0, 11, '#9badb7', 5); P(x0, 9, '#9badb7', 1, 2); P(x0 + 4, 9, '#9badb7', 1, 2);
    P(x1, 8, '#9badb7', 5); P(x1, 11, '#9badb7', 5); P(x1, 9, '#9badb7', 1, 2); P(x1 + 4, 9, '#9badb7', 1, 2);
    P(x0 + 5, 9, '#9badb7', 2);
    const g = every(t, 5, 0.3, 2);
    if (g >= 0) { P(x1 + 1, 9, '#ffffff'); P(x1 + 2, 8, '#ffffff'); }
    if (level >= 3) { P(x0 + 1, 9, '#ffffff'); P(x0 + 2, 10, '#ffffff'); P(x0 + 3, 11, '#ffffff'); }   // cracked lens
    if (level >= 2) { P(15, 2, '#ffffff'); P(16, 1, '#cbdbfc'); P(4, 3, '#ffffff'); }   // hair coming loose
  },
};

F.baqn = {
  pal: { K: INK, N: '#3f3f74', n: '#2e2e5c', G: '#37946e', g: '#2a7357', W: '#ffffff', w: '#cbdbfc', Y: '#fbf236' },
  base: [
    '.KK.................',
    'KNNK................',
    '.KNNKK..............',
    '..KNNNKK............',
    '...KNNNNKK..........',
    '...KNNNNNNNKK.......',
    'KKKNNNNNNNNNNNKKKK..',
    'KNNNNnnnnnnnnNNNNNK.',
    '.KKGGGGGGGGGGGGGKK..',
    '..KGGGGGGGGGGGGGK...',
    '..KGGGGGGGGGGGGGK...',
    '..KGGGGGGGGGGGGGK...',
    '..KGGWWWWWWWWWGGK...',
    '..KGWWWWWWWWWWWGK...',
    '..KWWWWWWWWWWWWWK...',
    '..KWWWWWWWWWWWWWK...',
    '...KWWWWWwWWWWWK....',
    '...KWWwWWWWWWwWK....',
    '....KWWWWWWWWWK.....',
    '.....KKWWWWWKK......',
  ],
  skin: 'G', shade: '#2a7357',
  eyes: { style: 'glow', x: [5, 11], y: 9, w: 2, h: 2, color: '#fbf236', core: '#ffffff', lid: '#1e5a44' },
  brows: { color: '#cbdbfc' },
  nose: { x: 8, y: 11, color: '#2a7357', w: 2 },
  mouth: { style: 'human', mx: 8, my: 14, color: '#2a1a3a' },
  bruise: ['#7a4a8a', '#3a1e4a'],
  mini: ['.NN.', 'NNNN', 'GYGY', 'WWWW'],
  over(s) {
    const { P, t, level } = s;
    // a little star drifts off the hat's tip
    const u = every(t, 4.5, 1.2, 0.7);
    if (u >= 0) { const y = 1 - Math.round(u * 3), x = 3 + Math.round(u * 2); P(x, y, '#fbf236'); if (u < 0.6) { P(x - 1, y, '#fff3a0'); P(x + 1, y, '#fff3a0'); P(x, y - 1, '#fff3a0'); P(x, y + 1, '#fff3a0'); } }
    if (level >= 3) { P(1, 1, '#0d0b14', 2); P(0, 0, '#0d0b14', 2); P(2, 2, INK); }   // hat tip bitten off
    if (level >= 4) { P(5, 17, '#3a3020', 2); P(11, 16, '#3a3020'); P(8, 18, '#3a3020'); }   // singed beard
  },
};

F.darvenqk = {
  pal: { K: INK, G: '#4b692f', g: '#3a5226', L: '#6a8f40', T: '#6b4a2a' },
  base: [
    '.........K..........',
    '........KGK.........',
    '.......KGLGK........',
    '......KGGGgGK.......',
    '.....KGLGGGGGK......',
    '....KGGGGgGGLGK.....',
    '...KKGGGGGGGGGKK....',
    '.....KGGLGGGgGK.....',
    '....KGGGGGGGGGGK....',
    '...KGGGGGGGGGGGGK...',
    '..KGLGGGGGGGGGLGGK..',
    '.KKGGGGGGGGGGGGGGKK.',
    '...KGgGGGGGGGGgGK...',
    '..KGGGGGGGGGGGGGGK..',
    '.KGGLGGGGGGGGGGLGGK.',
    'KGGGGGGgGGGGgGGGGGGK',
    'KKKGGGGGGGGGGGGGKKK.',
    '...KKGGGGGGGGGKK....',
    '......KKTTTTKK......',
    '.......KTTTTK.......',
  ],
  noBruise: true,
  skin: 'GgL', shade: '#3a5226',
  eyes: { style: 'glow', x: [7, 11], y: 9, w: 1, h: 2, color: '#fbf236', core: '#ffffff', lid: '#2a3a1a' },
  mouth: { style: 'hollow', mx: 9, my: 13, color: '#1a2410' },
  fixed: true,
  bruise: ['#8f563b', '#6b4a2a'],
  mini: ['.GG.', 'GGGG', 'GGGG', '.TT.'],
  over(s) {
    const { P, t, level } = s;
    // needles rustle
    for (let i = 0; i < 3; i++) { const k = Math.floor(t * 5) + i * 7; const x = 4 + Math.floor(hash(k) * 12), y = 3 + Math.floor(hash(k + 3) * 12); P(x, y, '#6a8f40'); }
    // a little bird visits the top now and then
    const b = every(t, 11, 3, 5);
    if (b >= 0) { P(10, 0, '#e03434', 2); P(11, 0, INK); P(12, 0, '#fbf236'); }
    // damage: needles go brown, sap runs, a branch snaps
    const dead = [[5, 9], [13, 10], [4, 14], [15, 14], [8, 4], [11, 7], [6, 12], [12, 15], [3, 11], [16, 13]];
    dead.slice(0, level * 3).forEach(([x, y]) => P(x, y, '#8f6a3b'));
    if (level >= 3) { const d = Math.floor(t * 2) % 4; P(13, 12 + d, '#f0a030'); }
    if (level >= 4) { P(1, 11, '#0d0b14', 2); P(0, 15, '#0d0b14', 2); P(18, 11, '#0d0b14'); }
  },
};

F.demo = {
  pal: { K: INK, H: '#e8c070', h: '#a07a30', Y: '#fbf236', y: '#c9a82a', R: '#e03434', r: '#a82430', C: '#306082' },
  base: [
    'K..................K',
    'KHK..............KHK',
    '.KHK............KHK.',
    '.KHHK..........KHHK.',
    '..KHhK........KhHK..',
    '..KKHHKKKKKKKKHHKK..',
    '...KYYYYYYYYYYYYK...',
    '..KYYYYYYYYYYYYYYK..',
    '..KYYYYYYYYYYYYYYK..',
    'RKyYYYYYYYYYYYYYYyKR',
    'RKyYYYYYYYYYYYYYYyKR',
    'RRKYYYYYYYYYYYYYYKRR',
    'RRKyYYYYYYYYYYYYyKRR',
    'RRRKYYYYYYYYYYYYKRRR',
    'RRRKyYYYYYYYYYYyKRRR',
    'RRRRKYYYYYYYYYYKRRRR',
    'rRRRRKyYYYYYYyKRRRRr',
    '.rRRRRKKyYYyKKRRRRr.',
    '..rRRRRCKKKKCRRRRr..',
    '...KCCCCCCYCCCCCCK..',
  ],
  skin: 'Yy', shade: '#c9a82a',
  eyes: { style: 'glow', x: [5, 12], y: 9, w: 3, h: 1, color: '#e03434', core: '#ffb0a0', lid: '#8a6a10' },
  brows: { color: '#8a6a10', fixedAngry: true },
  nose: { x: 9, y: 11, color: '#c9a82a' },
  mouth: { style: 'human', mx: 9, my: 13, color: '#5a1010', fangs: true },
  bruise: ['#d07a30', '#a04a20'],
  mini: ['H..H', 'YYYY', 'YRRY', 'R..R'],
  over(s) {
    const { P, t, level, E } = s;
    // a goatee, and little flames between the horns when angry (smoke otherwise)
    P(9, 16, '#8a6a10', 2); P(9, 17, '#8a6a10', 2);
    if (E.brows === 'angry' || E.mouth === 'teeth') { const k = Math.floor(t * 10) % 2; P(9, 3 + k, '#ff9a3c'); P(10, 4 - k, '#ffd24a'); P(9, 5, '#e03434', 2); }
    else { const u = every(t, 3, 1.5, 0.4); if (u >= 0) P(1 + (u > 0.5 ? 1 : 0), 2 - Math.round(u * 2), '#8a8494'); }
    if (level >= 3) { P(18, 0, '#0d0b14', 2); P(17, 1, '#0d0b14', 3); P(17, 2, INK); }   // horn chipped
    if (level >= 4) { P(6, 6, '#8a6a10'); P(7, 7, '#8a6a10'); P(7, 8, '#8a6a10'); P(14, 11, '#8a6a10'); P(15, 12, '#8a6a10'); }   // cracks
  },
};

F.gushti = {
  pal: { K: INK, G: '#37946e', g: '#2a7357', W: '#ffffff', w: '#d8e4ea', D: '#8f563b', R: '#e03434', O: '#df7126' },
  base: [
    '..KKKKK....KKKKK....',
    '.KWWWWWK..KWWWWWK...',
    '.KWWWWWK..KWWWWWK...',
    '.KwWWWWKKKKwWWWWK...',
    'KGKwwwKGGGGKwwwKGK..',
    'KGGKKKGGGGGGKKKGGGK.',
    'KGGGGGGGGGGGGGGGGGK.',
    'KGGGGGGGGGGGGGGGGGGK',
    'KGGGGGGGgGGgGGGGGGGK',
    'KGgGGGGGGGGGGGGGGgGK',
    'KGGGGGGGGGGGGGGGGGGK',
    '.KGGGGGGGGGGGGGGGGK.',
    '.KGGGGGGGGGGGGGGGGK.',
    '..KGGGGGGGGGGGGGGK..',
    '...KKGGGGGGGGGGKK...',
    '.....KKGGGGGGKK.....',
    '......KGDDDDGK......',
    '...KRRROOGGOORRRK...',
    '..KRRRROOOOOORRRRK..',
    '.KRRRRRRRRRRRRRRRRK.',
  ],
  skin: 'Gg', shade: '#2a7357',
  eyes: { style: 'big', balls: [[2, 1, 5, 3], [11, 1, 5, 3]], pupil: '#595652', lid: '#2a7357' },
  mouth: { style: 'frog', x0: 3, x1: 16, my: 10, color: '#5a2a1a' },
  bruise: ['#5a3a7a', '#2e1838'],
  fixed: true,
  mini: ['W..W', 'GGGG', 'GDDG', 'RRRR'],
  over(s) {
    const { P, t, expr, level } = s;
    // a fly buzzes around; now and then the tongue snaps it out of the air
    const cyc = 6, u = ((t % cyc) + cyc) % cyc;
    const fx = Math.round(10 + Math.sin(t * 3.1) * 6), fy = Math.round(13 + Math.sin(t * 4.7) * 2);
    if (expr === 'idle' && u > 5.2) {
      const k = (u - 5.2) / 0.8, len = Math.round(Math.sin(k * Math.PI) * 7);
      for (let i = 0; i < len; i++) P(10 + i, 11 + Math.round(i * 0.25), '#e8707a');
      if (k < 0.5) P(fx, fy, '#222', 1, 1);
    } else if (u < 4.6) { P(fx, fy, '#222'); if (Math.floor(t * 20) % 2) P(fx, fy - 1, '#cbdbfc'); }
    if (level >= 3) { P(3, 1, '#5a3a7a', 3); P(2, 2, '#5a3a7a'); }   // swollen eye lid
    if (level >= 4) { P(15, 5, BLOOD); P(15, 6, BLOOD); P(14, 12, '#5a3a7a', 2); }
  },
};

F.ivan = {
  pal: { K: '#4a3a5c', B: '#000000', b: '#1c1626', R: '#e03434' },
  base: [
    '..K..........K......',
    '.KBK........KBK.....',
    '.KBBK......KBBK.....',
    '..KBBK....KBBK......',
    '..KBBBKKKKBBBK......',
    '..KBBBBBBBBBBBK.....',
    '.KBBBBBBBBBBBBBK....',
    '.KBBBBBBBBBBBBBBK...',
    '.KBBBBBBBBBBBBBBBK..',
    '.KBBBBBBBBBBBBBBBBK.',
    '.KBBBBBBBBBBBBBBBBBK',
    '.KBBBBBBBBBBBBBBBBBK',
    '..KBBBBBBBBBBBBBBBK.',
    '..KBBBBBBBBBBBBBKK..',
    '...KBBBBBBBBBBBK....',
    '....KBBBBBBBBBK.....',
    '.....KBBBBBBBK......',
    '....KBBBBBBBBBK.....',
    '...KBBBBBBBBBBBK....',
    '..KBBBBBBBBBBBBBK...',
  ],
  noBruise: true,
  skin: 'B', shade: '#1c1626',
  eyes: { style: 'glow', x: [8, 13], y: 8, w: 2, h: 2, color: '#e03434', core: '#ffb0a0', lid: '#3a0a10', pulse: true },
  mouth: { style: 'hollow', mx: 13, my: 12, color: '#3a0a10', teeth: '#e8e0d0' },
  bruise: ['#4a1a24', '#7a1a20'],
  mini: ['B..B', 'BBBB', 'BRBR', '.BB.'],
  over(s) {
    const { P, t, level } = s;
    // smoke curls off the horns
    const u = every(t, 2.5, 1.6, 0.2);
    if (u >= 0) { const y = 0 - Math.round(u * 2); P(2 + Math.round(Math.sin(u * 6)), y + 2, '#3a3448'); P(13 + Math.round(Math.cos(u * 6)), y + 2, '#3a3448'); }
    // damage: glowing cracks
    const cr = '#e03434';
    if (level >= 2) { P(4, 10, cr); P(5, 11, cr); }
    if (level >= 3) { P(10, 5, cr); P(11, 6, cr); P(11, 7, cr); }
    if (level >= 4) { P(6, 14, cr); P(7, 15, cr); P(15, 10, cr); P(16, 11, cr); }
  },
};

F.kon = {
  pal: { K: INK, R: '#d95763', r: '#b0404f', P: '#45283c', p: '#33202e', Y: '#fbf236' },
  base: [
    '....................',
    '.......KKKKKK.......',
    '......KRRRRRRK......',
    '.....KRRRRRRRRK.....',
    '....KRRRRRRRRRRK....',
    '....KRRRRRRRRRRK....',
    '....KRRRRRRRRRRK....',
    '...KrRRRRRRRRRRrK...',
    '...KrRRRRRRRRRRrK...',
    '....KRRRRRRRRRRK....',
    '....KRRRRRRRRRRK....',
    '....KRRRRRRRRRRK....',
    '....KrRRRRRRRRrK....',
    '...KPKRRRRRRRRKPK...',
    '..KPPPKRRRRRRKPPPK..',
    '.KPPPPPKRRRRKPPPPPK.',
    'KPPPPPPPKRRKPPPPPPPK',
    'KPPPPPPPPKKPPPPPPPPK',
    'KPPPPPPPPPPPPPPPPPPK',
    'KPPPPPPPPPPPPPPPPPPK',
  ],
  skin: 'Rr', shade: '#b0404f',
  eyes: { style: 'glow', x: [6, 11], y: 8, w: 2, h: 1, color: '#fbf236', core: '#ffffff', lid: '#7a2a34' },
  brows: { color: '#7a2a34', y: 7, fixedAngry: true },
  nose: { x: 9, y: 9, color: '#b0404f', w: 2 },
  mouth: { style: 'human', mx: 8, my: 11, color: '#5a1a20' },
  bruise: ['#7a3a8a', '#4a1a5a'],
  mini: ['.RR.', 'RYRY', 'PRRP', 'PPPP'],
  over(s) {
    const { P, t, E, level } = s;
    // a vein throbs on his forehead, faster when he's angry
    const sp = E.brows === 'angry' ? 9 : 3;
    if (Math.sin(t * sp) > 0) { P(12, 3, '#8a2a50'); P(13, 4, '#8a2a50'); P(12, 5, '#8a2a50'); }
    // steam from the nostrils when angry
    if (E.mouth === 'teeth' || E.brows === 'angry') { const k = Math.floor(t * 6) % 3; P(8 - k, 10 + (k > 1 ? 1 : 0), '#e8e8f0'); P(11 + k, 10 + (k > 1 ? 1 : 0), '#e8e8f0'); }
    if (level >= 4) { P(6, 3, '#f0e0d0', 1, 3); P(5, 4, '#f0e0d0', 3, 1); }   // scar
  },
};

F.maistora = {
  pal: { K: INK, A: '#6abe30', a: '#4f9a22', W: '#ffffff', R: '#e03434', r: '#b02a30', E: '#37946e' },
  base: [
    '....................',
    '...KKK..KKK.........',
    '..KAAAK.KAAAK.......',
    '..KAAAKKKAAAKK......',
    '.KAAAAAAAAAAAAKKKK..',
    '.KAAAAAAAAAAAAAAAAK.',
    '.KAAAAAAAAAAAAAAAAAK',
    '.KAAAAAAAAAAAAAAAKAK',
    '.KAAAAAAAAAAAAAAAAAK',
    '.KaWAWAWAWAWAWAWAWK.',
    '.KaKKKKKKKKKKKKKKKK.',
    '.KaWAWAWAWAWAWAWAK..',
    '.KaAAAAAAAAAAAAAK...',
    '.KaAAAAAAAAAAAAK....',
    '..KaaAAAAAAAAK......',
    '...KRRRRRRRRK.......',
    '..KRRRRRRRRRRK......',
    '.KRRrRRRRRRRRKRK....',
    '.KEEEEEEEEEEEKRRK...',
    'KEEEEEEEEEEEEEKRK...',
  ],
  skin: 'Aa', shade: '#4f9a22',
  eyes: { style: 'glow', x: [4, 10], y: 2, w: 1, h: 2, color: '#fbf236', core: '#ffffff', lid: '#4f9a22' },
  mouth: { style: 'croc', y0: 9, y1: 11, x0: 2, x1: 17 },
  bruise: ['#7a4a8a', '#3a1e4a'],
  fixed: true,
  mini: ['A.A.', 'AAAA', 'WAWA', 'RRRR'],
  over(s) {
    const { P, t, level } = s;
    if (level >= 2) P(7, 9, '#0d0b14');            // a tooth knocked out
    if (level >= 3) { P(13, 11, '#0d0b14'); P(5, 5, '#7a4a8a', 2); }
    if (level >= 4) { P(11, 18, '#0d0b14'); P(12, 17, '#0d0b14'); P(16, 6, BLOOD); P(17, 7, BLOOD); }
  },
};

F.marin3 = {
  pal: { K: INK, D: '#663931', F: '#8f563b', f: '#74432e', L: '#d9a066', Y: '#fbf236' },
  base: [
    '.K.K.K......K.K.K...',
    '..KDKDK....KDKDK....',
    '.KDDDDK...KDDDDK....',
    '..KKDDK...KDDKK.....',
    '....KDDKKKDDK.......',
    '...KFFFFFFFFFK......',
    '..KFFFFFFFFFFFK.....',
    '.KFFFFFFFFFFFFFK....',
    '.KFFFFFFFFFFFFFFK...',
    'KFFFFFFFFFFFFFFFFK..',
    'KFFFFFFFFFFFFFFFFK..',
    'KFFfFFFFFFFFFFfFFK..',
    'KFFFFFFFFFFFFFFFFFK.',
    'KFfFFFFFFFFFFFFfFFK.',
    'KFFFfFFFFFFFFfFFFFFK',
    'KLFFFFFFFFFFFFFFFLFK',
    'KLLFLFFFLFFFLFFLLLLK',
    '.KLLLLFLLLLFLLLLLLK.',
    '..KLKLLKLLLKLLKLLK..',
    '...K.KK.KKK.KK.KK...',
  ],
  skin: 'Ff', shade: '#74432e',
  eyes: { style: 'glow', x: [6, 10], y: 10, w: 1, h: 2, color: '#fbf236', core: '#ffffff', lid: '#4a2818' },
  mouth: { style: 'hollow', mx: 8, my: 13, color: '#3a1e14' },
  bruise: ['#5a3a5a', '#3a1e3a'],
  fixed: true,
  mini: ['D..D', 'FFFF', 'FYYF', 'LLLL'],
  over(s) {
    const { P, t, level } = s;
    // fur ruffles
    const k = Math.floor(t * 4) % 4; P(3 + k * 3, 6 + (k % 2), '#a06a48');
    // a bird perches on an antler now and then
    const b = every(t, 9, 3.2, 2);
    if (b >= 0 && level < 3) { P(12, -0 + 0, '#5fcde4', 2); P(13, -0, INK); P(14, 0, '#fbf236'); P(12, 1, '#3b8fb0'); }
    if (level >= 3) { P(12, 0, '#0d0b14', 4); P(11, 1, '#0d0b14', 4); P(12, 2, INK); }   // antler snapped
    if (level >= 4) { P(4, 9, '#0d0b14'); P(15, 12, '#0d0b14'); P(14, 13, '#0d0b14'); }   // fur torn out
  },
};

F.mister = {
  pal: { K: INK, R: '#e03434', r: '#b02a30', W: '#ffffff', C: '#663931', E: '#595652', e: '#45423f', G: '#99e550' },
  base: [
    '..KKK........KKK....',
    '.KWWWK......KWWWK...',
    '.KWWWK......KWWWK...',
    '..KKKK......KKKK....',
    '...KK..KKKKK..KK....',
    '..KKRRRRRRRRRRRKK...',
    '.KRRRWWRRRRRWWRRRK..',
    'KRRRRWWRRRRRWWRRRRK.',
    'KRRRRRRRRWWRRRRRRRK.',
    'KRWRRRRRRWWRRRRRWRRK',
    'KrrrrrrrrrrrrrrrrrrK',
    '.KCCCCCCCCCCCCCCCCK.',
    '..KKKKEEEEEEEKKKK...',
    '......KEEEEEEK......',
    '......KEGEEGEK......',
    '......KEGGGGEK......',
    '......KEGRRGEK......',
    '......KEEGGEEK......',
    '.....KEEEEEEEEK.....',
    '....KEEEEEEEEEEK....',
  ],
  skin: 'E', shade: '#45423f',
  eyes: { style: 'big', balls: [[2, 1, 3, 2], [13, 1, 3, 2]], pupil: INK, lid: '#e03434', small: true },
  mouth: { style: 'none' },
  bruise: ['#7a7a90', '#4a4a58'],
  fixed: true,
  mini: ['W..W', 'RRRR', 'RWRR', '.EE.'],
  over(s) {
    const { P, t, level, E, expr } = s;
    // the face on his chest reacts too
    if (E.mouth === 'open' || E.mouth === 'o' || E.mouth === 'teeth') { P(9, 16, '#5a1010', 2); P(9, 17, '#e03434', 2); }
    if (expr === 'dead') { P(8, 14, INK); P(11, 14, INK); }
    // spores puff from under the cap
    const u = every(t, 3.5, 1.2, 1);
    if (u >= 0) { const y = 11 - Math.round(u * 3); P(1 - Math.round(u), y, '#e8e0b0'); P(18 + Math.round(u), y + 1, '#e8e0b0'); }
    // damage: bites out of the cap, spots knocked off
    if (level >= 1) P(12, 7, '#e03434', 2);
    if (level >= 2) { P(18, 7, '#0d0b14'); P(17, 8, '#0d0b14'); P(18, 8, INK); }
    if (level >= 3) { P(0, 8, '#0d0b14', 2); P(1, 9, '#0d0b14'); P(5, 6, '#e03434', 2); }
    if (level >= 4) { P(9, 5, '#0d0b14', 3); P(10, 6, '#0d0b14'); P(8, 13, '#45423f'); }
  },
};

F.terorqga = {
  pal: { K: '#4a3a5c', B: '#000000', b: '#1c1626', S: '#eec39a', s: '#d9a066', R: '#e03434', r: '#b02a30', O: '#df7126', o: '#b85a1c' },
  base: [
    '....................',
    '......KKKKKKK.......',
    '....KKBBBBBBBKK.....',
    '...KBBBBBBBBBBBK....',
    '..KBBBBBBBBBBBBBK...',
    '..KBBBBBBBBBBBBBK...',
    '.KBBBBBBBBBBBBBBBK..',
    '.KBBBBBBBBBBBBBBBK..',
    '.KBBSSSSSSSSSSSBBK..',
    '.KBSSSSSSSSSSSSSBK..',
    '.KBSSSSSSSSSSSSSBK..',
    '.KBBsSSSSSSSSSsBBK..',
    '.KBBBBBBBBBBBBBBBK..',
    '..KBBBBBBBBBBBBBK...',
    '..KBBBBBBBBBBBBBK...',
    '...KbBBBBBBBBBbK....',
    '...KRRRRRRRRRRRK....',
    '..KRRrRRRRRRRrRRK...',
    '.KOOOORRRRRRROOOOK..',
    'KOOOOOOORRROOOOOOOK.',
  ],
  skin: 'Ss', shade: '#d9a066',
  eyes: { style: 'human', x: [5, 12], y: 9, w: 3 },
  brows: { color: '#000000', y: 8 },
  mouth: { style: 'mask', mx: 9, my: 14, fold: '#1c1626' },
  mini: ['.BB.', 'BSSB', 'BBBB', 'RRRR'],
  restless: true,
  over(s) {
    const { P, level } = s;
    if (level >= 3) { P(12, 13, '#eec39a', 3); P(13, 14, '#eec39a', 2); P(12, 13, BLOOD); }   // torn balaclava
    if (level >= 4) { P(5, 4, '#eec39a', 2); P(6, 5, '#eec39a'); }
  },
};

F.turtleboi = {
  pal: { K: INK, H: '#d9a066', h: '#b8804a', G: '#6abe30', g: '#4f9a22', Y: '#fbf236', y: '#d9c22a' },
  base: [
    '.......K..K.........',
    '......KHKKHK.K......',
    '.....KHHKHHKKHK.....',
    '....KHHHHHHHHHK.....',
    '...KHHhHHHHhHHHK....',
    '...KHHHHHHHHHHHK....',
    '...KGGGGGGGGGGGK....',
    '..KGGGGGGGGGGGGGK...',
    '..KGGGGGGGGGGGGGK...',
    '..KGGGGGGGGGGGGGK...',
    '..KGGGGGGGGGGGGGK...',
    '..KgGGGGGGGGGGGgK...',
    '..KgGGGGGGGGGGGgK...',
    '...KGGGGGGGGGGGK....',
    '...KgGGGGGGGGGgK....',
    '....KKGGGGGGGKK.....',
    '.....KKGGGGGKK......',
    '..KKgggGYYGgggKK....',
    '.KggggGYYYYGggggK...',
    'KgggggGYYYYGgggggK..',
  ],
  skin: 'Gg', shade: '#4f9a22',
  eyes: { style: 'dots', x: [5, 11], y: 9, w: 2, h: 2, color: '#323c39' },
  mouth: { style: 'human', mx: 8, my: 13, color: '#2a4a1a', small: true },
  mini: ['HHHH', 'GGGG', 'GKGK', 'YYYY'],
  over(s) {
    const { P, t, level } = s;
    // the hair spikes bounce
    const k = Math.sin(t * 5) > 0.5 ? 1 : 0;
    if (level < 3) { P(7, 0 - k + 1, '#d9a066'); P(10, 0 + k, '#d9a066'); P(13, 1 - k, '#d9a066'); }
    if (level >= 3) { P(4, 1, '#0d0b14', 11, 2); P(5, 2, '#d9a066', 9); }   // flattened hair
    if (level >= 2) { P(13, 11, '#e8a0a0', 2); }
  },
};

F.uruspiq = {
  pal: { K: '#4a3a5c', A: '#222034', a: '#2e2b45', S: '#9badb7', s: '#6e7f8a', d: '#4a5560', D: '#6abe30', R: '#e03434' },
  base: [
    '.........K..........',
    '........KAK.........',
    '.......KAAAK........',
    '......KAAaAAK.......',
    '.....KAAAAAAAK......',
    '....KAAAAAAAAAK.....',
    '...KAAAAAAAAAAaK....',
    '..KAAAAddddddAAAK...',
    '..KAAAdssssssdAAK...',
    '.KAAAdssSSSSssdAAK..',
    '.KAAAsSSSSSSSSsAAK..',
    '.KAAAsSSSSSSSSsAAK..',
    '.KAAAsSSSSSSSSsAAK..',
    '.KAaAdsSSSSSSsdAaAK.',
    '.KAAAAdsSSSSsdAAAAK.',
    'KAAAAAAddddddAAAAAAK',
    'KAAAADAAAAAAAADAAAAK',
    'KAAAAADAAAAAADAAAAAK',
    'KAaAAAADDAADDAAAaAAK',
    'KAAAAAAAADDAAAAAAAAK',
  ],
  skin: 'Ss', shade: '#6e7f8a',
  eyes: { style: 'glow', x: [7, 11], y: 10, w: 2, h: 1, color: '#e03434', core: '#ffb0a0', lid: '#4a5560', pulse: true },
  mouth: { style: 'human', mx: 9, my: 13, color: '#3a3a48', small: true },
  bruise: ['#5a5a78', '#3a3a50'],
  mini: ['.AA.', 'ASSA', 'ARRA', 'AAAA'],
  over(s) {
    const { P, t, level } = s;
    // the amulet glints
    if (Math.floor(t * 2) % 5 === 0) P(9, 19, '#d8ffb0', 2);
    if (level >= 2) { P(12, 11, '#4a5560'); P(13, 12, '#4a5560'); }
    if (level >= 3) { P(6, 3, '#0d0b14'); P(5, 4, '#0d0b14', 2); P(7, 4, INK); }   // hood torn
    if (level >= 4) { P(8, 9, '#4a5560'); P(9, 10, '#4a5560'); P(10, 11, '#4a5560'); }
  },
};

F.asd = {
  pal: { K: INK, R: '#ad2421', r: '#c64542', S: '#efae4a', s: '#e79a21', E: '#3a2416', G: '#424142', L: '#5a5d5a' },
  base: [
    '.....K....K.........',
    '....KRK..KrK..K.....',
    '...KRrRKKRrRKKRK....',
    '..KRRrRRRRrRRRrRK...',
    '..KRRRrrRRRrrRRRRK..',
    '.KRRRRRRRRRRRRRRRK..',
    '.KRRRRRRRRRRRRRRRRK.',
    '..KRRSSSSSSSSSSSRRK.',
    '..KRSSSSSSSSSSSSSRK.',
    '..KRSSSSSSSSSSSSSK..',
    '..KsSSSSSSSSSSSSSK..',
    '..KsSSSSSSSSSSSSSK..',
    '..KSSSSSSSSSSSSSSK..',
    '..KSSSSSSSSSSSSSSK..',
    '..KsSSSSSSSSSSSSsK..',
    '...KSSSSSSSSSSSSK...',
    '....KsSSSSSSSSsK....',
    '.....KKSSSSSSKK.....',
    '...KGGGKSSSSKGGGK...',
    '..KGGGGGKKKKGGGGGK..',
  ],
  skin: 'Ss', shade: '#e79a21',
  eyes: { style: 'human', x: [5, 12], y: 9 },
  brows: { color: '#7a1a14' },
  nose: { x: 9, y: 11, color: '#e79a21' },
  mouth: { style: 'human', mx: 9, my: 14 },
  mini: ['RRRR', 'RSSR', 'SSSS', 'GGGG'],
  over(s) {
    const { P, t, level } = s;
    // the hair flickers like flames
    const k = Math.floor(t * 8);
    for (let i = 0; i < 3; i++) { const x = 3 + Math.floor(hash(k + i * 11) * 13), y = 1 + Math.floor(hash(k + i * 5) * 4); P(x, y, i ? '#e85a3a' : '#ffb04a'); }
    if (level >= 3) { P(4, 1, '#0d0b14', 3); P(4, 2, '#3a2a2a', 3); P(12, 2, '#3a2a2a', 2); }   // singed hair
  },
};

F.berus = {
  pal: { K: INK, P: '#76428a', p: '#5c3270', I: '#a06cb0', G: '#9badb7', Y: '#fbf236' },
  base: [
    '..KK..........KK....',
    '.KPPK........KPPK...',
    '.KPIK........KIPK...',
    '.KPIPK......KPIPK...',
    '.KPIPK......KPIPK...',
    '..KPIPK....KPIPK....',
    '..KPPPKKKKKKPPPK....',
    '...KPPPPPPPPPPPK....',
    '..KPPPPPPPPPPPPPK...',
    '..KPPPPPPPPPPPPPK...',
    '.KpPPPPPPPPPPPPPpK..',
    '.KpPPPPPPPPPPPPPpK..',
    '..KPPPPPPPPPPPPPK...',
    '..KPPPPPPPPPPPPPK...',
    '...KpPPPPPPPPPpK....',
    '....KKPPPPPPPKK.....',
    '......KKPPPKK.......',
    '....KKPPPGPPPKK.....',
    '..KKPPPPGGGPPPPKK...',
    '.KPPPPPPPGPPPPPPPK..',
  ],
  skin: 'Pp', shade: '#5c3270',
  eyes: { style: 'glow', x: [5, 11], y: 10, w: 3, h: 2, color: '#fbf236', core: '#ffffff', lid: '#3a1e4a' },
  brows: { color: '#3a1e4a' },
  mouth: { style: 'human', mx: 9, my: 13, color: '#2a1030', fangs: true, small: true },
  bruise: ['#4a2a5a', '#2a1238'],
  mini: ['P..P', 'PPPP', 'PYYP', '.PP.'],
  over(s) {
    const { P, t, level } = s;
    // an ear twitches
    const u = every(t, 3.2, 0.4, 0.5);
    if (u >= 0) { P(1, 0, '#0d0b14', 4); P(0, 1, '#0d0b14'); P(2, 0, INK, 2); P(0, 0, INK); }
    if (level >= 3) { P(15, 2, '#0d0b14'); P(16, 3, '#0d0b14'); P(14, 2, INK); }   // notched ear
    if (level >= 4) { P(16, 0, '#0d0b14', 3); P(15, 1, '#0d0b14', 3); }
  },
};

F.shadow = {
  pal: { K: '#4a3a5c', B: '#000000', b: '#1c1626', R: '#d44646' },
  base: [
    'K...................',
    'KBK.........K.......',
    '.KBK.......KBK......',
    '..KBK.....KBBK......',
    '..KBBKKKKKBBK.......',
    '...KBBBBBBBBBK......',
    '..KBBBBBBBBBBBK.....',
    '.KBBBBBBBBBBBBBK....',
    '.KBBBBBBBBBBBBBBK...',
    '.KBBBBBBBBBBBBBBBK..',
    '.KBBBBBBBBBBBBBBBK..',
    '..KBBBBBBBBBBBBBBK..',
    '..KBBBBBBBBBBBBBK...',
    '...KBBBBBBBBBBBK....',
    '....KBBBBBBBBBK.....',
    '.....KBBBBBBBK......',
    '......KBBBBBK.......',
    '....KKBBBBBBBKK.....',
    '..KKBBBBBBBBBBBKK...',
    '.KBBBBBBBBBBBBBBBK..',
  ],
  noBruise: true,
  skin: 'B', shade: '#1c1626',
  eyes: { style: 'glow', x: [6, 11], y: 9, w: 2, h: 1, color: '#d44646', core: '#ffb0a0', lid: '#3a0a10', pulse: true },
  mouth: { style: 'hollow', mx: 9, my: 12, color: '#3a0a10', teeth: '#d8d0c8' },
  bruise: ['#4a1a24', '#7a1a20'],
  mini: ['B..B', 'BBBB', 'BRRB', '.BB.'],
  over(s) {
    const { P, t, level } = s;
    // wisps of shadow drift up
    for (let i = 0; i < 2; i++) { const u = ((t * 0.6 + i * 0.5) % 1); P(Math.round(4 + i * 9 + Math.sin(u * 7 + i) * 1.5), Math.round(14 - u * 14), '#2a2236'); }
    const cr = '#d44646';
    if (level >= 2) { P(4, 11, cr); P(5, 12, cr); }
    if (level >= 3) { P(12, 6, cr); P(13, 7, cr); P(13, 8, cr); }
    if (level >= 4) { P(7, 15, cr); P(8, 16, cr); P(15, 10, cr); }
  },
};

// ---------------------------------------------------------------- drawing
const baseCache = new Map();
function baseOf(id) {
  let b = baseCache.get(id);
  if (!b) {
    const f = F[id];
    b = f.base.map(r => (r + '....................').slice(0, 20));
    while (b.length < 20) b.push('....................');
    baseCache.set(id, b);
  }
  return b;
}
export const hasPortrait = (id) => !!F[id];

// draw the portrait for character `id` into a 20x20 square at (x0, y0)
export function drawPortrait(c, x0, y0, id, { expr = 'idle', look = 0, blink = false, level = 0, t = 0 } = {}) {
  const f = F[id];
  if (!f) return false;
  const P = (x, y, col, w = 1, h = 1) => {
    if (x < 0) { w += x; x = 0; } if (y < 0) { h += y; y = 0; }
    if (x + w > 20) w = 20 - x; if (y + h > 20) h = 20 - y;
    if (w <= 0 || h <= 0) return;
    c.fillStyle = col; c.fillRect(x0 + x, y0 + y, w, h);
  };
  const E = EXPR[expr] || EXPR.idle;
  const base = baseOf(id);
  const isSkin = (x, y) => x >= 0 && y >= 0 && x < 20 && y < 20 && f.skin.includes(base[y][x]);
  const lx = f.fixed ? 0 : Math.max(-1, Math.min(1, look | 0));
  const plook = Math.max(-1, Math.min(1, look | 0));
  const s = { P, t, expr, E, level, look: lx, plook, blink, f };

  // base drawing
  for (let y = 0; y < 20; y++) {
    const row = base[y];
    let x = 0;
    while (x < 20) {
      const ch = row[x];
      if (ch === '.') { x++; continue; }
      let w = 1; while (x + w < 20 && row[x + w] === ch) w++;
      P(x, y, f.pal[ch] || '#ff00ff', w);
      x += w;
    }
  }
  if (f.under) f.under(s);

  // bruises on skin, in the order they appear as health drops
  const [b1, b2] = f.bruise || [BRUISE, BRUISE_D];
  const ox = f.eyes.x ? f.eyes.x[0] - 5 : 0, oy = f.eyes.y != null ? f.eyes.y - 9 : 0;
  const sp = (x, y, col, w = 1, h = 1) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (isSkin(x + i + ox, y + j + oy)) P(x + i + ox + lx, y + j + oy, col); };
  if (!f.noBruise) {
    if (level >= 1) { sp(4, 12, BLOOD); sp(5, 13, BLOOD); }
    if (level >= 2) { sp(12, 11, b1, 3); sp(11, 7, BLOOD, 2); }
    if (level >= 3) { sp(4, 8, b2, 1, 3); sp(5, 11, b2, 3); sp(8, 8, b2, 1, 3); sp(5, 7, b1, 3); }
    if (level >= 4) { sp(11, 8, b2, 1, 3); sp(15, 8, b2, 1, 3); sp(13, 12, '#c99ab8', 2); sp(13, 13, '#c99ab8'); }
  }

  drawEyes(s);
  drawBrows(s);
  if (f.nose) { const n = f.nose; P(n.x + lx, n.y, n.color, 1); P(n.x + lx, n.y + 1, n.color, n.w || 2); }
  drawMouth(s);
  if (f.over) f.over(s);

  // sweat, and z's when asleep
  if (level >= 2 && Math.sin(t * 2.3) > 0.2) P(1, 8 + ((t * 4) | 0) % 3, '#bff3ff');
  if (expr === 'sleep') { const z = ((t * 2) | 0) % 2; P(16, 1 + z, '#ffffff', 2); P(17, 2 + z, '#ffffff'); P(16, 3 + z, '#ffffff', 2); }
  return true;
}

function drawEyes(s) {
  const { P, f, E, blink, level, look, plook, t } = s;
  const e = f.eyes;
  const eyes = blink && E.eyes !== 'x' && E.eyes !== 'wide' ? 'shut' : E.eyes;
  if (e.style === 'big') {
    e.balls.forEach(([bx, by, bw, bh], k) => {
      const cx = bx + Math.floor((bw - 2) / 2) + 1 + plook, cy = by + Math.floor((bh - 2) / 2);
      const ps = e.small ? 1 : 2;
      if (eyes === 'shut') { P(bx, by, e.lid, bw, bh); P(bx, by + bh - 1, INK, bw); }
      else if (eyes === 'x') { P(bx + 1, by, INK); P(bx + bw - 2, by, INK); P(bx + Math.floor(bw / 2), by + 1, INK); P(bx + 1, by + bh - 1, INK); P(bx + bw - 2, by + bh - 1, INK); }
      else if (eyes === 'wide') P(cx, cy, e.pupil);
      else P(Math.min(bx + bw - ps, Math.max(bx, cx - (ps === 2 ? 1 : 0))), Math.min(by + bh - ps, cy), eyes === 'god' ? '#ffd24a' : e.pupil, ps, ps);
      if (k === 0 && level >= 3 && eyes === 'open') P(bx, by, e.lid, bw);   // swollen
    });
    return;
  }
  const w = e.w || 3, h = e.h || 2;
  for (let k = 0; k < 2; k++) {
    const x = e.x[k] + look, y = e.y;
    if (e.style === 'human') {
      if (eyes === 'open' || eyes === 'god') {
        P(x, y, eyes === 'god' ? '#ffe066' : '#ffffff', w, h);
        P(x + 1 + plook, y, eyes === 'god' ? '#fffbe0' : (e.pupil || INK), 1, h);
        if (k === 0 && level >= 3 && eyes === 'open') P(x, y, f.shade, w);
      } else if (eyes === 'wide') { P(x, y - 1, '#ffffff', w, h + 1); P(x + 1, y, e.pupil || INK); }
      else if (eyes === 'shut') { P(x, y + h - 1, INK, w); P(k === 0 ? x : x + w - 1, y + h - 2, INK); }
      else if (eyes === 'x') { P(x, y - 1, INK); P(x + 2, y - 1, INK); P(x + 1, y, INK); P(x, y + 1, INK); P(x + 2, y + 1, INK); }
    } else if (e.style === 'glow') {
      const pulse = e.pulse && Math.sin(t * 3 + k) > 0.6;
      if (eyes === 'open') {
        P(x + (w > 1 ? 0 : plook), y, e.color, w, h);
        if (e.core && (w > 1 || pulse)) P(x + (w > 1 ? (plook > 0 ? w - 1 : plook < 0 ? 0 : Math.floor(w / 2)) : plook), y, pulse ? '#ffffff' : e.core);
        if (k === 0 && level >= 3) P(x, y, f.shade, w);
      } else if (eyes === 'god') P(x, y, '#ffffff', w, h);
      else if (eyes === 'wide') { P(x - (w < 2 ? 1 : 0), y - 1, e.color, Math.max(w, 2) + (w < 2 ? 1 : 0), h + 1); P(x + Math.floor(w / 2), y, '#ffffff'); }
      else if (eyes === 'shut') P(x, y + h - 1, e.lid, w);
      else if (eyes === 'x') { P(x - 1, y - 1, e.color); P(x + w, y - 1, e.color); P(x + Math.floor(w / 2), y, e.color); P(x - 1, y + 1, e.color); P(x + w, y + 1, e.color); }
    } else if (e.style === 'dots') {
      if (eyes === 'open' || eyes === 'god') { P(x + plook * 0, y, eyes === 'god' ? '#ffd24a' : e.color, w, h); P(x, y, '#ffffff'); }
      else if (eyes === 'wide') { P(x - 1, y - 1, '#ffffff', w + 2, h + 2); P(x, y, e.color, w, h); }
      else if (eyes === 'shut') P(x, y + h - 1, INK, w);
      else if (eyes === 'x') { P(x - 1, y - 1, INK); P(x + w, y - 1, INK); P(x, y, INK, w); P(x - 1, y + h, INK); P(x + w, y + h, INK); }
    }
  }
}

function drawBrows(s) {
  const { P, f, E, look } = s;
  const b = f.brows;
  if (!b) return;
  const e = f.eyes, w = e.w || 3;
  const by = (b.y != null ? b.y : e.y - 1) + (E.eyes === 'wide' ? -1 : 0);
  const kind = b.fixedAngry && E.brows === 'flat' ? 'angry' : E.brows;
  const [l, r] = e.x.map(x => x + look);
  if (kind === 'flat') { P(l, by, b.color, w); P(r, by, b.color, w); }
  else if (kind === 'angry') { P(l, by - 1, b.color); P(l + 1, by, b.color, w - 1); P(r, by, b.color, w - 1); P(r + w - 1, by - 1, b.color); }
  else if (kind === 'worried') { P(l, by, b.color, w - 1); P(l + w - 1, by - 1, b.color); P(r, by - 1, b.color); P(r + 1, by, b.color, w - 1); }
}

function drawMouth(s) {
  const { P, f, E, look, level } = s;
  const m = f.mouth;
  if (!m || m.style === 'none') return;
  const col = m.color || MOUTH;
  if (m.style === 'mask') {   // hidden: the cloth moves
    const mx = m.mx + look, my = m.my;
    if (E.mouth === 'open' || E.mouth === 'o') P(mx, my, m.fold, 2, 2);
    else if (E.mouth === 'teeth' || E.mouth === 'grin') { P(mx - 2, my, m.fold, 6); P(mx - 1, my + 1, m.fold, 4); }
    else if (E.mouth === 'frown') { P(mx - 1, my, m.fold, 4); }
    return;
  }
  if (m.style === 'hollow') {   // a dark hole that opens when hurt
    const mx = m.mx, my = m.my;
    switch (E.mouth) {
      case 'open': case 'o': P(mx, my, col, 2, 2); break;
      case 'teeth': case 'grin': P(mx - 2, my, col, 5, 2); if (m.teeth) { P(mx - 2, my, m.teeth); P(mx, my, m.teeth); P(mx + 2, my, m.teeth); } break;
      case 'frown': P(mx - 1, my + 1, col, 3); break;
      case 'tongue': P(mx - 1, my, col, 3); P(mx, my + 1, TONGUE); break;
      default: P(mx, my, col, 2); break;
    }
    return;
  }
  if (m.style === 'frog') {   // a wide line across the face that opens
    const { x0, x1, my } = m;
    if (E.mouth === 'open' || E.mouth === 'o') { P(x0 + 2, my, col, x1 - x0 - 3); P(x0 + 3, my + 1, '#2a1010', x1 - x0 - 5, 2); P(x0 + 6, my + 2, TONGUE, 4); }
    else if (E.mouth === 'teeth' || E.mouth === 'grin') { P(x0, my - 1, col); P(x1, my - 1, col); P(x0, my, col, x1 - x0 + 1); P(x0 + 2, my + 1, col, x1 - x0 - 3); }
    else if (E.mouth === 'frown') { P(x0 + 1, my, col, x1 - x0 - 1); P(x0, my + 1, col); P(x1, my + 1, col); }
    else if (E.mouth === 'tongue') { P(x0 + 1, my, col, x1 - x0 - 1); P(x0 + 7, my + 1, TONGUE, 2, 3); }
    else P(x0 + 1, my, col, x1 - x0 - 1);
    return;
  }
  if (m.style === 'croc') {   // the jaw drops open
    const { y0, x0, x1 } = m;
    const open = E.mouth === 'open' || E.mouth === 'o' ? 2 : E.mouth === 'teeth' || E.mouth === 'grin' ? 1 : 0;
    if (open) {
      P(x0 + 1, y0 + 1, '#2a0a10', x1 - x0 - 1, open);
      if (E.mouth === 'open') P(x0 + 4, y0 + 2, TONGUE, 5);
    }
    if (E.mouth === 'tongue') P(x0 + 9, y0 + 2, TONGUE, 3, 2);
    return;
  }
  // human
  const mx = m.mx + look, my = m.my;
  const teeth = m.teeth || TEETH;
  switch (E.mouth) {
    case 'line': if (m.small) P(mx, my, col, 2); else P(mx - 1, my, col, 4); break;
    case 'tight': P(mx, my, col, 2); break;
    case 'frown': P(mx - 1, my, col, 4); P(mx - 2, my + 1, col); P(mx + 3, my + 1, col); break;
    case 'teeth': P(mx - 2, my - 1, col, 6); P(mx - 2, my, teeth, 6); P(mx, my, col); P(mx + 2, my, col); P(mx - 2, my + 1, col, 6); break;
    case 'grin':
      P(mx - 3, my - 1, col); P(mx + 4, my - 1, col); P(mx - 3, my, col); P(mx - 2, my, teeth, 6); P(mx + 4, my, col); P(mx - 2, my + 1, col, 6);
      if (m.gold) P(mx + 1, my, '#fbf236');
      if (m.fangs) { P(mx - 2, my + 1, teeth); P(mx + 3, my + 1, teeth); }
      break;
    case 'open': P(mx, my - 1, col, 2); P(mx - 1, my, col, 4); P(mx - 1, my + 1, col, 4); P(mx, my + 2, col, 2); P(mx, my + 1, TONGUE, 2); if (m.fangs) { P(mx - 1, my, teeth); P(mx + 2, my, teeth); } break;
    case 'o': P(mx, my, col, 2, 2); break;
    case 'tongue': P(mx - 1, my, col, 4); P(mx + 1, my + 1, TONGUE, 2); P(mx + 2, my + 2, TONGUE); break;
  }
  if (level >= 3 && E.mouth !== 'tongue') P(mx, my - 1, BLOOD);
}

// 4x4 life icon
export function drawMini(c, x, y, id) {
  const f = F[id];
  if (!f || !f.mini) return false;
  f.mini.forEach((row, j) => { for (let i = 0; i < 4; i++) { const ch = row[i]; if (ch !== '.') { c.fillStyle = f.pal[ch] || '#fff'; c.fillRect(x + i, y + j, 1, 1); } } });
  return true;
}
