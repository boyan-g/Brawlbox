# How Brawlbox is built

A guide to the code for adding pieces, weapons, themes and modes. Back to the [README](../README.md).

## Code map

```
site/index.html          the three screens: home, big screen (host), phone controller (pad)
site/css/style.css
site/js/main.js          picks the screen from the address (?host, ?join=CODE)
site/js/host.js          big screen: lobby, QR code, players, match flow, results, HUD, sounds, haptics
site/js/pad.js           phone controller: floating stick, 5 buttons, status bar, menu
site/js/net.js           PeerJS (WebRTC) transport, and BroadcastChannel for ?local testing
site/js/input.js         phone / keyboard / gamepad input -> one input format
site/js/render.js        pixel renderer: themes, tiles, fighters, weapons, effects (canvas at 2x, see below)
site/js/chars.js         the 20 playable characters: rig drawn live from sprites/characters/rigs.json
site/js/faces.js         HUD close-ups: an animated 20x20 portrait per character, life icons
site/js/sprites.js       pixel-art sprites as text (weapons, items)
site/js/sfx.js           synthesized sound effects (no audio files)
site/js/tuner.js         tuning panel UI (sliders, presets, hitbox view, site-wide settings.json)
site/js/hud.js           bottom HUD: pixel cards, Doom-style faces, bitmap digits (names are HTML in a pixel font)
site/fonts/              Press Start 2P pixel font (SIL Open Font License), Latin and Cyrillic
site/sprites/characters/ sprite sheets, characters.json and rigs.json (all made by tools/sprites/build.py)
tools/sprites/           the character generator and the original drawings (see its README)

site/js/game/            the game itself; no browser APIs, so it also runs in Node
  const.js               sizes, colours, all movement and knockback tuning (PHYS)
  tiles.js               the tile library
  level.js               Level class and the save format
  physics.js             box-vs-tile movement and collision
  fighter.js             a fighter: movement, attacks, dashes, weapons
  moves.js               attack definitions and the item library
  world.js               one match: fighters, projectiles, items, changing tiles, particles, KOs
  gen.js                 random level generator and themes
  nav.js                 reachability graph (level validation, CPU pathing)
  bot.js                 CPU fighters
  rng.js                 seeded random numbers
  tuning.js              the tuning panel's settings and presets
```

## The loop

`host.js` runs `world.step()` 60 times a second (fixed step), then `renderer.draw()` once per screen refresh.
`world.step(getInput)` asks for each fighter's input (phone, keyboard, gamepad or bot), moves everything, and
pushes events (`hit`, `ko`, `jump`, `boom`…) to `world.events`. The host turns those into sounds, phone
vibration and pop-up text.

Everything in `site/js/game/` is deterministic given the inputs and has no DOM, so `tools/sim.mjs` can play
hundreds of CPU matches in seconds to check changes.

## Units and tuning

Tiles are 10×10 pixels; a level is 48×25 tiles (480×250 pixels) plus a 20 px HUD strip, so the canvas is
480×270, exactly ×4 on a 1080p screen. Fighters are 8×13 pixels. Speeds are pixels per second.

All the feel numbers are in `PHYS` in `const.js`: run speed, jump heights, coyote and buffer times, wall jump,
dash, gravity, and for combat `koSpeed` (how hard a slam must be to KO), `techMul`, `launchGrav`, `launchDecay`.
After changing knockback, run `node tools/sim.mjs 30 4` and look at "damage % at KO" (currently a median of about 160%).

## The tuning panel

`site/js/game/tuning.js` lists every slider: its range and step, and how it reads and writes `PHYS`. Jumps,
springs, pogo, wall jumps and jelly are shown as **heights in tiles** and turned into launch speeds using
gravity, so changing gravity changes airtime but not jump height. To add a slider, add `PHYS.yourValue` in
`const.js`, make the game read `PHYS.yourValue` where it's used, and add an entry to `TUNING`.
Presets only store the values that differ from default, so older presets keep working when new sliders are added.
`site/js/tuner.js` is the panel UI. Settings are saved in the browser's localStorage (`bb.tuning`, `bb.presets`).

Site-wide settings come from `site/settings.json`, which the panel's **Download for website** button writes:

```json
{ "default": "House rules", "presets": { "House rules": { "run": 160 } } }
```

The host fetches it once at startup (no cache). A missing or broken file is ignored. Its presets are listed
first, and `default` names one of them or a built-in. `bb.tuning` remembers which version of the website's
default the local settings were made against (`siteHash`): if that differs, the website's default is applied,
so a new push reaches every screen while local tweaks survive reloads in between.

## CPU difficulty

`BOT_LEVELS` in `bot.js` holds the three profiles. The biggest differences are `react` (time between fight
decisions; Hard is every frame), `attackCD`, `aggro`, `dodge`, `tech` and walking `speed`. Check the order still
holds after changes with `node tools/sim.mjs 60 3 mix` (currently Hard wins about 95% of three-way matches,
Normal about 5%, Easy almost never).

## Moving while attacking

Ground attacks don't stop you dead. When one starts you keep `attackKeep` of your speed, then brake at
`attackFriction` instead of the normal ground braking, and you can steer at `attackWalk` × run speed.
When the hitbox comes out, `lunge` (per move in `moves.js`, scaled by `lungeMul`) pushes you forward, but only
if you weren't already moving forward faster. Shooting uses `walk: 0.7`, so you can walk while you fire.
All four are sliders in the tuning panel's **Attacks** section.

## Hitbox sizes

Every move's hitbox is `box: [x, y, w, h]` in `moves.js`, relative to the fighter's centre. `PHYS.atkSize`
(**Attack size**) scales all four numbers in `World.attackBox`, so boxes grow outward from the fighter and reach
further; the ground-pound shockwave and the slash effects scale with it. `PHYS.hurtSize` (**Hurtbox size**) scales
the box fighters get hit in (`hurtBox()` in `physics.js`) around their centre. It's used for melee hits,
projectiles, shockwaves and explosions, but not for collision with the level, so fighters still fit the same gaps.
Bots scale their attack range with both. With **Show hitboxes** on, the green box is the hurtbox and a faint white
box shows the body when the two differ.

## Arena sizes

`ARENAS` in `const.js` lists the sizes (Normal 48×25, Large 64×34, Huge 80×43 tiles). Each is 16:9 including the
HUD strip, so the stage on screen never changes shape; only the canvas resolution does. Fighters, physics and jump
reach are identical, so bigger arenas use the same platform-spacing rules and just place more of everything. In
`gen.js`, `kx`, `ky` and `ka` (width, height and area compared with Normal) scale lengths and counts. They're exactly 1
for Normal, so Normal levels are byte-for-byte the same as before the sizes existed. The renderer resizes the
canvas when a world's level size changes; the HUD reads the canvas size. CSS has `--px` (a UI unit, the same in every
arena) and `--gpx` (one game pixel, smaller in bigger arenas).

## Characters

Every player gets one of 20 characters (`CHARACTERS` in `chars.js`), drawn from the drawings in
`tools/sprites/source`. Nothing is pre-drawn per move: `tools/sprites/build.py` exports each character's rig to
`rigs.json` (head and torso as pixel parts, limb lengths, widths and colours, shoes, costume pieces like robes,
capes, scarves and tails), and `chars.js` draws a frame from a pose with the same rig as the Python tool: two-bone
IK for arms and legs, brush strokes in the character's colours, far limbs darker, a dark edge where a near limb
crosses the body. Frames are cached by pose.

`render.js` still describes every pose for a 13 px ninja (`poseFor`: punches, kicks, weapon swings, wall slides,
gliding...). `mapPose()` turns that into the rig's terms: feet as fractions of leg length from the hip, hands as
fractions of arm length from the shoulder, so each character keeps its own proportions. Weapon swings move the
arm around the shoulder by the swing angle. Standing and running use the designed idle and run cycles instead.
The weapon is drawn at the near hand, the outline (and its red/yellow flash when launched or charging) is added
at draw time, and the hitbox doesn't change.

The canvas is twice the game's size and everything is drawn through a 2x transform, so the levels look exactly
as before, while a character's pixel is half a game pixel: the drawings keep their detail at the same size as the
old ninjas. `renderer.width` / `height` give the size in game pixels. The old ninja is still there as a fallback
while `rigs.json` loads.

The host gives each new player and CPU a random character nobody else has (`randomChar` in `host.js`); the phone's
**Random character** button asks for another one in the lobby.

To change a character's look, edit `tools/sprites/chars.py` and run `python3 tools/sprites/build.py`: it rewrites
the sheets and `rigs.json`. A new character also needs an entry in `CHARACTERS` and a portrait in `faces.js`.

## The HUD

`hud.js` draws over the bottom 26 pixels of the canvas, which only ever show the level's outer wall.
Each card shows the character's close-up from `faces.js`: a 20×20 base drawing per character (letters and a
palette) with eyes, brows and mouth drawn on top for the expression. Eyes come in styles (`human`, `glow`, `dots`,
`big` eyeballs), mouths too (`human`, `mask` for covered faces, `hollow`, `frog`, `croc`), so a new expression is a
new entry in `EXPR`. Bruises land only on skin pixels, and each character's `over()` adds its own idle animation
and damage: gopnik blows gum bubbles and his cap brim tears, furi's leaf sways and wilts, the tree loses needles
and leaks sap, the croc loses teeth, the mushroom's cap gets bitten, gushti's tongue snaps a fly, and so on. The
life icons are each character's 4×4 `mini`. The ninja face in `hud.js` is the fallback. `FaceState.current()` picks the expression from what the fighter is doing, and `Hud.onEvent()`
reacts to world events (hits, KOs, pickups). Bruise level 0–4 and the health bars come from
`1 − damage% / PHYS.hpRange`.

## Knockback

`launch speed = base + growth × (victim's damage % / 100)`, with `dmg`, `base`, `growth` and the launch angle
set per attack. Heavy attacks scale damage and growth by how long they were charged. A launched fighter tumbles
with reduced gravity, and its speed drops by `launchDecay` per second. When it hits a surface faster than
`koSpeed` it's KO'd (unless it teched in time and was going less than `koSpeed × techMul`). Slower than that, it bounces.

## Adding a tile

1. `tiles.js`: add an id to `TL` and its behaviour flags in `TP` (`solid`, `oneway`, `friction`, `sticky`,
   `bounce`, `spike`, `lava`, `conveyor`, `crumble`, `breakable`, `spring`, `fan`).
2. Behaviour that the flags don't cover goes in `fighter.js` (`onLand`, `onWallHit`, `onCeiling`) or in
   `world.js` (`updateTiles` for anything with a timer).
3. Its look: `render.js`, `drawStaticTile` for tiles that never change or `drawDynamicTiles` (and the `DYNAMIC`
   set) for animated ones.
4. To make the generator use it: add it to a theme in `gen.js` (`plat` weights for platform surfaces, `floor`
   weights for floors) or write a placement step.

## Adding a weapon

1. `moves.js`: write its moveset (keys `g_neutral`, `g_side`, `g_up`, `g_down`, `a_*` for aerials, `h_*` for
   heavies; missing keys fall back sensibly) and add it to `ITEMS` with a spawn `weight`. Ranged weapons use the
   shared `shoot()` move and add a `case` in `fireWeapon()` in `fighter.js` for their projectile.
2. Projectile behaviour (bouncing, sticking, returning, exploding) is in `updateProjectiles()` in `world.js`.
3. Sprite: add a text sprite to `sprites.js` (`pivot` = where the hand holds it), and its held angle in
   `poseFor()` in `render.js`.
4. Slash trail: `slashFor()` in `render.js` picks a crescent or streak from the move's `pose` and `swing`;
   set the weapon's reach in `WEAPON_REACH` there.

## Adding a theme

Add an entry to `THEMES` in `gen.js` (how often each piece appears) and a palette to `THEME_PAL` in
`render.js`, plus a background in `drawBackground()`.

## The generator's rules

1. Closed box: walls, ceiling and a two-row base.
2. The left half is generated and mirrored to the right (conveyors and side spikes flip direction).
3. Floor: segments of 3 to 8 tiles, height steps of at most 2.
4. Pits (lava or spikes, 3 to 6 wide, sometimes with a crumbling or breakable bridge).
5. Zones first, with their space reserved: gravity flip (with a landing platform under it), low gravity, fan updrafts.
6. Pillars from the floor or ceiling, sometimes with spikes.
7. Platforms: each new one goes 3 to 6 rows above a surface that already exists and within jump reach of it,
   with 3 rows of headroom above, 2 below and 2 columns either side.
8. Special surfaces, springs (only under tall open space), crates, spike patches, icicles.
9. Portals (two crossing pairs) and moving platforms (horizontal across the middle, or elevators by the walls).
10. Spawns: 4 picked far apart on the left (farthest-point sampling), mirrored to 8. Item spots away from spawns.
11. Validation with `nav.js`: every spawn and item spot reachable from spawn 1 and back, every standable spot
    can get back to spawn 1 (nothing traps you), at least 80% of standable spots reachable. The reachability
    model is cautious (single and double jumps, no wall jumps or dashes), so real play always has more options.
12. If any rule fails, try again with the next sub-seed (usually 1 or 2 tries, about 2 ms per level).

### Level styles

`MOODS` in `gen.js` sets how much of everything goes in. Each value scales the theme's own odds, so a Calm Frost
Cavern still has ice and icicles, just less of them: `floor` (height steps and the highest the floor gets),
`pit` and `bridge`, `zones` (gravity flip, low gravity, fans), `pillars`, `plat` and `platLen` (how many platforms
and how long), `special` (odds of crumble, bounce, slime, ice and conveyor platforms, as one number or per type),
`floorSpecial`, `ledges`, `springs`, `breakables`, `spikes`, `icicles`, `movers`, `portals`, and `rolls` (how many
tries for pits, spike patches and movers). `minPlaced` and `minNodes` are what a level needs to be accepted, so
sparse styles aren't rejected for being sparse.

`wild` is the original generator with every value at 1, and a code without a style uses it, so old codes give
exactly the same levels (checked with a fingerprint of 180 levels across all sizes). To add a style, add an entry
to `MOODS`; it shows up in the lobby and works in codes. `node tools/sim.mjs 10 4 normal normal chaos` plays CPU
matches on a style.

## Level format (for the editor)

`Level.toJSON()` / `Level.fromJSON()`:

```jsonc
{
  "v": 1, "w": 48, "h": 25, "theme": "frost", "seed": "frost-K7F2Q", "name": "Frost Cavern",   // w/h: any arena size
  "tiles": "1*49,0*46,1*2,...",          // run-length: tileId*count, row by row
  "zones":   [{ "type": "flip", "x": 200, "y": 10, "w": 80, "h": 70 }],
  "portals": [{ "x": 30, "y": 160, "w": 10, "h": 20, "to": 1 }, ...],
  "movers":  [{ "x1": 160, "y1": 120, "x2": 290, "y2": 120, "w": 30, "period": 6, "phase": 0 }],
  "spawns":    [{ "x": 5, "y": 22 }, ...],   // tile the fighter stands on
  "itemSpots": [{ "x": 12, "y": 17 }, ...]
}
```

Zones, portals and movers are in pixels; spawns and item spots are tile coordinates.
The editor plan: paint with the tile list from `TILE_LIST`, place zones/portals/movers/spawns, run the same
`nav.js` checks live (show unreachable spots in red), test-play instantly by building a `World` from the level,
and share it as compressed JSON in a link.

## Phone ↔ screen messages

Phone → screen:
- `{ t: 'hello', pid, name }` on connect; `pid` is kept on the phone so reconnecting gets the same fighter back.
- `{ t: 'in', s, x, y, b, p }`: stick x/y (−100..100), held buttons bitmask `b`
  (jump, attack, heavy, dash, item), press counters `p` (a tap shorter than a packet still counts). Sent on every change
  and about 5 times a second as a heartbeat. The channel is unordered, so `s` drops late packets.
- `{ t: 'cmd', c: 'start' | 'newlevel' | 'color' | 'char' | 'leave' }` (`char`: a random character nobody else has)

Screen → phone:
- `{ t: 'welcome', color, char, charName }`, `{ t: 'st', phase, leader, pct, stocks, w, char, charName, ... }` 4 times a second,
  `{ t: 'buzz', p: [ms, ...] }` vibration, `{ t: 'full' }`.
