# Character sprites

Turns the hand-drawn characters in `source/` into animated sprite sheets for the game.

```
python3 tools/sprites/build.py            # all characters in chars.py
python3 tools/sprites/build.py gopnik     # just one
```

Needs Python 3 with Pillow (`pip install pillow`). Output goes to `site/sprites/characters/`:

| File | What it is |
| --- | --- |
| `<name>.png` | sprite sheet with a dark outline (reads well on busy backgrounds) |
| `<name>_flat.png` | the same without the outline, closer to the original drawings |
| `characters.json` | frame size, anchor, animations (row, frame count, fps, loop, hit frame), and per character the fist position in every frame |
| `rigs.json` | the rigs themselves, which the game uses to draw the characters live in any pose (`site/js/chars.js`) |

Sheet layout: one animation per row (idle 4 frames, run 6, attack 6), each frame 48×40 pixels. The anchor
`[24, 40]` is the point between the feet on the ground. Characters face right; flip horizontally to face left.
The attack's `hit` frame is when the punch connects.

## How it works

- `chars.py` describes each character: the head is cut straight from the source drawing, the torso is
  redrawn in a 3/4 view facing right (letters + palette), and arms and legs are given as lengths, widths
  and colours (sleeve, skin, trousers, shoes...). Extras like carchi's cape and robe are small functions.
- `anim.py` holds the animations, written in body-relative units (feet and fists as fractions of leg and
  arm length), so every character uses the same ones. Change a pose there and every sheet changes.
- `rig.py` draws limbs as pixel brush strokes through two-bone IK, shades the far arm and leg darker,
  adds a dark edge where a near limb crosses the body in a similar colour, and outlines the result.
- Extras in `chars.py`: `robe(...)` (dresses and robes that follow the legs, optional front trim and hem
  line), `scarf(...)`, `tail(...)` and carchi's cape. A spec can also set `outline` (a lighter outline for
  very dark characters) and `farMap` (the colour to use for far limbs instead of a darker shade).
- Heads and torsos can be cut from the source (`box`, with `edits`, `clear` and `clearColors`) or drawn
  as letters (`ascii` + `origin`). The four tall drawings (asd, berus, 4.png as `shadow`) are redrawn
  as letters at fighter height. unnamed.gif is not used.

## Adding a character

Copy one of the specs in `chars.py`, point `src` at the drawing in `source/`, set `mirror=True` if it
faces left, set the head box, draw the torso letters, measure hip height and limb lengths from the
drawing, add it to `CHARS` and run `build.py`.
