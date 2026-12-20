"""Pixel-art character rig: head and torso cut from the original art, arms and legs drawn as
joint-driven brush strokes in the character's own colours. One set of animations drives every character.

Frame: FW x FH pixels, feet on the ground line GROUND (last row of foot pixels is GROUND-1),
character centred on ANCHOR_X and facing right.
"""
import math, json
from PIL import Image, ImageOps

FW, FH = 48, 40
ANCHOR_X, GROUND = 24, 40
OUTLINE = (26, 18, 34, 255)


def hexc(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade(c, f=0.62):
    """Darker version for limbs on the far side: darker, slightly cooler."""
    r, g, b = c[:3]
    r, g, b = r * f, g * f, b * f
    b = min(255, b + 10)
    r = max(0, r - 4)
    return (int(r), int(g), int(b), 255)


def lighten(c, f=0.25):
    r, g, b = c[:3]
    return (int(r + (255 - r) * f), int(g + (255 - g) * f), int(b + (255 - b) * f), 255)


# ---------------------------------------------------------------- canvas helpers
class Canvas:
    def __init__(self, w=FW, h=FH):
        self.w, self.h = w, h
        self.px = {}   # (x, y) -> rgba

    def put(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h and c is not None:
            self.px[(x, y)] = c

    def blit(self, part, ox, oy):
        """part: dict (x, y) -> rgba, placed with its origin at (ox, oy)"""
        for (x, y), c in part.items():
            self.put(x + ox, y + oy, c)

    def disc(self, cx, cy, r, c):
        x0, x1 = int(math.floor(cx - r - 1)), int(math.ceil(cx + r + 1))
        y0, y1 = int(math.floor(cy - r - 1)), int(math.ceil(cy + r + 1))
        rr = r * r + 1e-6
        hit = False
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rr:
                    self.put(x, y, c); hit = True
        if not hit:
            self.put(int(math.floor(cx)), int(math.floor(cy)), c)

    def stroke(self, pts, profile, step=0.2):
        """Brush along a polyline. profile(s, total) -> (radius, colour) by distance along the line."""
        segs = list(zip(pts[:-1], pts[1:]))
        total = sum(math.dist(a, b) for a, b in segs) or 1e-6
        s0 = 0.0
        for a, b in segs:
            L = math.dist(a, b)
            n = max(1, int(L / step))
            for i in range(n + 1):
                t = i / n
                x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                r, c = profile(s0 + L * t, total)
                self.disc(x, y, r, c)
            s0 += L

    def poly(self, pts, c):
        """Fill a polygon (pixel centres inside)."""
        ys = [p[1] for p in pts]
        for y in range(int(math.floor(min(ys))), int(math.ceil(max(ys))) + 1):
            yc = y + 0.5
            xs = []
            n = len(pts)
            for i in range(n):
                (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
                if (y1 <= yc < y2) or (y2 <= yc < y1):
                    xs.append(x1 + (yc - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            for k in range(0, len(xs) - 1, 2):
                for x in range(int(math.ceil(xs[k] - 0.5)), int(math.floor(xs[k + 1] - 0.5)) + 1):
                    self.put(x, y, c)

    def layer(self, fn, sep=None, keep_out=()):
        """Draw fn(tmp_canvas) on top, with a 1px line of colour sep where it overlaps what's already
        drawn, so a near limb reads in front of the body. keep_out: [(x, y, r)] zones without that line."""
        tmp = Canvas(self.w, self.h)
        fn(tmp)
        if sep:
            for (x, y) in list(tmp.px):
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if q in tmp.px or q not in self.px:
                        continue
                    if any((q[0] + 0.5 - kx) ** 2 + (q[1] + 0.5 - ky) ** 2 <= kr * kr for kx, ky, kr in keep_out):
                        continue
                    a, c = tmp.px[(x, y)], self.px[q]
                    if sum(abs(a[i] - c[i]) for i in range(3)) > 150:   # colours already differ enough
                        continue
                    self.px[q] = shade(c, 0.55) if sep == 'auto' else sep
        self.px.update(tmp.px)

    def image(self, outline=True, color=OUTLINE):
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.px.items():
            im.putpixel((x, y), c)
        if outline:
            out = im.copy()
            for (x, y) in list(self.px):
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if q not in self.px and 0 <= q[0] < self.w and 0 <= q[1] < self.h:
                        out.putpixel(q, color)
            im = out
        return im


# ---------------------------------------------------------------- parts from the source art
def load_part(src, box, mirror=False, clear=(), edits=None, pal=None):
    """Cut box (x0, y0, x1, y1 inclusive) from the source image. Returns dict local (x, y) -> rgba.
    clear: list of (x, y) in source coords to drop. edits: {(x, y): 'letter' or None} in source coords."""
    im = Image.open(src).convert('RGBA')
    if mirror:
        im = ImageOps.mirror(im)
    x0, y0, x1, y1 = box
    part = {}
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if (x, y) in clear:
                continue
            p = im.getpixel((x, y))
            if p[3] > 0:
                part[(x - x0, y - y0)] = p
    for (x, y), v in (edits or {}).items():
        if v is None:
            part.pop((x - x0, y - y0), None)
        else:
            part[(x - x0, y - y0)] = hexc(pal[v]) if pal and v in pal else hexc(v)
    return part


def ascii_part(rows, pal):
    """rows of letters (space or . = empty), pal: letter -> hex. Returns dict local (x, y) -> rgba."""
    part = {}
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in ' .':
                continue
            part[(x, y)] = hexc(pal[ch])
    return part


# ---------------------------------------------------------------- IK
def ik(a, target, l1, l2, bend):
    """Two-bone IK from a toward target. bend=+1 puts the middle joint forward (+x) (knees),
    -1 puts it backward (elbows). Returns (joint, end)."""
    ax, ay = a
    tx, ty = target
    dx, dy = tx - ax, ty - ay
    d = math.hypot(dx, dy)
    d = max(1e-4, min(d, l1 + l2 - 1e-4))
    ang = math.atan2(dy, dx)
    cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    A = math.acos(max(-1, min(1, cosA)))
    j1 = (ax + l1 * math.cos(ang + A), ay + l1 * math.sin(ang + A))
    j2 = (ax + l1 * math.cos(ang - A), ay + l1 * math.sin(ang - A))
    # choose by bend direction
    j = j1 if (j1[0] - j2[0]) * bend > 0 else j2
    if abs(j1[0] - j2[0]) < 1e-6:
        j = j1 if (j1[1] - j2[1]) * bend < 0 else j2
    end = (ax + d * math.cos(ang), ay + d * math.sin(ang))
    return j, end
