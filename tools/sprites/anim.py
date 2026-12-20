"""Shared animations. Every pose is written in body-relative units, so it fits any character:
  feet: ankle target x as a fraction of leg length from the hip, lift as a fraction of leg length
  hands: target relative to the shoulder, as fractions of arm length (x forward, y down)
  bob: hip moves down this many pixels; lean: torso and head shift forward; head: extra head offset
"""

# leg pose: (x, lift, toe)   toe = shoe tilt in degrees, + = toe pointing down
# arm pose: (x, y)
ANIMS = {
    'idle': {
        'fps': 6, 'loop': True,
        'frames': [
            dict(bob=1, lean=0, head=(0, 0), near=(0.42, 0, 0), far=(-0.34, 0, 0),
                 armN=(0.55, 0.55), armF=(0.75, 0.35)),
            dict(bob=1, lean=0, head=(0, 0), near=(0.42, 0, 0), far=(-0.34, 0, 0),
                 armN=(0.55, 0.57), armF=(0.75, 0.37)),
            dict(bob=2, lean=0, head=(0, 1), near=(0.42, 0, 0), far=(-0.34, 0, 0),
                 armN=(0.55, 0.64), armF=(0.75, 0.44)),
            dict(bob=2, lean=0, head=(0, 1), near=(0.42, 0, 0), far=(-0.34, 0, 0),
                 armN=(0.55, 0.62), armF=(0.75, 0.42)),
        ],
    },
    'run': {
        'fps': 12, 'loop': True,
        # near leg phases 0..5, far leg = phase + 3. Arms swing against the legs.
        'frames': [],
    },
    'attack': {
        'fps': 14, 'loop': False, 'hit': 2,
        'frames': [
            # wind up: lean back, near fist pulled to the chest
            dict(bob=1, lean=-1, head=(-1, 0), near=(0.42, 0, 0), far=(-0.40, 0, 0),
                 armN=(0.20, 0.45), armF=(0.80, 0.25)),
            dict(bob=2, lean=-1, head=(-1, 0), near=(0.45, 0, 0), far=(-0.45, 0, 0),
                 armN=(-0.15, 0.45), armF=(0.82, 0.22)),
            # strike: step in, arm straight out at shoulder height
            dict(bob=2, lean=2, head=(1, 0), near=(0.62, 0, 0), far=(-0.42, 0, 0), dx=2,
                 armN=(1.0, -0.02), armF=(0.10, 0.60)),
            dict(bob=2, lean=2, head=(1, 0), near=(0.62, 0, 0), far=(-0.42, 0, 0), dx=2,
                 armN=(0.98, 0.0), armF=(0.10, 0.60)),
            # recover
            dict(bob=1, lean=1, head=(0, 0), near=(0.52, 0, 0), far=(-0.38, 0, 0), dx=1,
                 armN=(0.70, 0.25), armF=(0.45, 0.45)),
            dict(bob=1, lean=0, head=(0, 0), near=(0.44, 0, 0), far=(-0.35, 0, 0),
                 armN=(0.55, 0.55), armF=(0.75, 0.35)),
        ],
    },
}

# Run cycle: one leg through 6 phases (x, lift, toe)
RUN_LEG = [
    (0.62, 0.00, 0),     # contact, heel strike in front
    (0.16, 0.00, 0),     # down, weight on it
    (-0.40, 0.03, 35),   # push off, toe down
    (-0.56, 0.42, 55),   # back kick
    (0.02, 0.50, 25),    # passing, knee up
    (0.50, 0.24, -10),   # reaching forward
]
RUN_BOB = [1, 2, 0, 1, 2, 0]
# hands: near arm forward when the near leg is back
RUN_ARM = [
    (-0.42, 0.52),  # back
    (-0.12, 0.64),
    (0.32, 0.40),
    (0.62, 0.10),   # forward, fist raised
    (0.32, 0.40),
    (-0.12, 0.64),
]


def _run_frames():
    out = []
    for i in range(6):
        out.append(dict(
            run=True, bob=RUN_BOB[i], lean=1, head=(0, -1 if RUN_BOB[i] == 0 else 0),
            near=RUN_LEG[i], far=RUN_LEG[(i + 3) % 6],
            armN=RUN_ARM[i], armF=RUN_ARM[(i + 3) % 6],
        ))
    return out


ANIMS['run']['frames'] = _run_frames()
ORDER = ['idle', 'run', 'attack']
