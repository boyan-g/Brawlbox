"""Builds sprite sheets for the characters in chars.py using the shared animations in anim.py."""
import math, json, os, sys
from PIL import Image
from rig import Canvas, load_part, ascii_part, ik, hexc, shade, OUTLINE, FW, FH, ANCHOR_X, GROUND
from anim import ANIMS, ORDER
import chars

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source')
OUT = os.path.join(HERE, '..', '..', 'site', 'sprites', 'characters')


class Char:
    def __init__(self, spec):
        self.s = spec
        src = os.path.join(SRC, spec['src'])
        pal = spec.get('pal', {})
        h, t = spec['head'], spec['torso']
        def part(d):
            if 'ascii' in d:
                return ascii_part(d['ascii'], pal), d['origin']
            p = load_part(src, d['box'], spec.get('mirror'), set(d.get('clear', [])), d.get('edits'), pal)
            drop = {hexc(c) for c in d.get('clearColors', [])}
            p = {k: v for k, v in p.items() if v not in drop}
            return p, d['box'][:2]
        self.head, self.hbox = part(h)
        self.torso, self.tbox = part(t)
        self.hip = spec['hip']                    # source coords of the hip centre
        self.groundSrc = spec['groundSrc']        # source row just below the feet
        self.hipH = self.groundSrc - self.hip[1]
        leg = spec['leg']
        self.ankleH = leg['ankleH']
        self.L = self.hipH - self.ankleH          # hip to ankle, straight
        self.l1 = self.L * leg.get('thighFrac', 0.5)
        self.l2 = self.L - self.l1
        arm = spec['arm']
        self.A = arm['upper'] + arm['fore']
        self.oc = hexc(spec['outline']) if 'outline' in spec else OUTLINE

    # --------------------------------------------------------------- limbs
    def tint(self, col, far):
        c = hexc(col)
        if not far:
            return c
        fm = self.s.get('farMap', {})
        return hexc(fm[col]) if col in fm else shade(c)

    def leg_profile(self, far):
        leg = self.s['leg']
        segs = leg['profile']    # list of (until_distance, radius, colour)

        def prof(s, total):
            for until, r, col in segs:
                if until is None or s <= until:
                    return r, self.tint(col, far)
            return segs[-1][1], self.tint(segs[-1][2], far)
        return prof

    def arm_profile(self, far):
        arm = self.s['arm']
        segs = arm['profile']

        def prof(s, total):
            for until, r, col in segs:
                if until is None or s <= until:
                    return r, self.tint(col, far)
            return segs[-1][1], self.tint(segs[-1][2], far)
        return prof

    def draw_leg(self, cv, hip, pose, far):
        x, lift, toe = pose
        leg = self.s['leg']
        ankle_t = (hip[0] + x * self.L, GROUND - self.ankleH - lift * self.L)
        knee, ankle = ik(hip, ankle_t, self.l1, self.l2, +1)
        cv.stroke([hip, knee, ankle], self.leg_profile(far))
        # shoe: polygon around the ankle, tilted by toe angle
        sh = leg['shoe']
        col = self.tint(sh['color'], far)
        b, t, h, inset = sh['back'], sh['toe'], sh['h'], sh.get('inset', 0)
        pts = [(-b + inset, 0), (t - 1 - inset, 0), (t, h * 0.5), (t, h), (-b, h)]
        a = math.radians(toe)
        ca, sa = math.cos(a), math.sin(a)
        ax, ay = ankle[0], ankle[1]
        P = [(ax + px * ca - py * sa, ay + px * sa + py * ca) for px, py in pts]
        cv.poly(P, col)
        if sh.get('sole'):
            sole = [(-b, h - 1), (t, h - 1), (t, h), (-b, h)]
            cv.poly([(ax + px * ca - py * sa, ay + px * sa + py * ca) for px, py in sole], self.tint(sh['sole'], far))
        return knee, ankle

    def draw_arm(self, cv, shoulder, target, far):
        arm = self.s['arm']
        tgt = (shoulder[0] + target[0] * self.A, shoulder[1] + target[1] * self.A)
        elbow, hand = ik(shoulder, tgt, arm['upper'], arm['fore'], -1)
        cv.stroke([shoulder, elbow, hand], self.arm_profile(far))
        cv.disc(hand[0], hand[1], arm.get('handR', 1.0), self.tint(arm['hand'], far))
        return elbow, hand

    # --------------------------------------------------------------- frame
    def frame(self, pose, outline=True):
        s = self.s
        cv = Canvas()
        dx = pose.get('dx', 0)
        hipF = (ANCHOR_X + dx, GROUND - self.hipH + pose['bob'])
        lean = pose.get('lean', 0)
        tdx = max(-1, min(1, lean))
        # source -> frame offset for the torso
        ox = hipF[0] - self.hip[0] + tdx
        oy = hipF[1] - self.hip[1]
        to = lambda p: (p[0] + ox, p[1] + oy)
        ctx = dict(pose=pose, to=to, hip=hipF, char=self)

        shN, shF = to(s['shoulderNear']), to(s['shoulderFar'])
        hipN = (hipF[0] + s['leg']['hipNear'], hipF[1])
        hipFar = (hipF[0] + s['leg']['hipFar'], hipF[1])

        if 'back' in s: s['back'](cv, ctx)
        _, handF = self.draw_arm(cv, shF, pose['armF'], True)
        kf, af = self.draw_leg(cv, hipFar, pose['far'], True)
        res = {}
        cv.layer(lambda t: res.update(n=self.draw_leg(t, hipN, pose['near'], False)), sep=self.oc if outline else 'auto',
                 keep_out=[(hipN[0], hipN[1], 3.5)])
        kn, an = res['n']
        ctx['knees'], ctx['ankles'] = (kn, kf), (an, af)
        if 'under' in s: s['under'](cv, ctx)
        cv.blit(self.torso, int(round(ox + self.tbox[0])), int(round(oy + self.tbox[1])))
        hx = int(round(ox + self.hbox[0] + (lean - tdx) + pose['head'][0]))
        hy = int(round(oy + self.hbox[1] + pose['head'][1]))
        cv.blit(self.head, hx, hy)
        if 'mid' in s: s['mid'](cv, ctx)
        cv.layer(lambda t: res.update(a=self.draw_arm(t, shN, pose['armN'], False)), sep=self.oc if outline else 'auto',
                 keep_out=[(shN[0], shN[1], s['arm'].get('sepKeep', 2.6))])
        if 'front' in s: s['front'](cv, ctx)
        self.last = dict(hand=[round(res['a'][1][0], 1), round(res['a'][1][1], 1)],
                         handFar=[round(handF[0], 1), round(handF[1], 1)])
        return cv.image(outline, self.oc)


def build(name, outline=True, info=None):
    c = Char(chars.CHARS[name])
    rows = []
    for an in ORDER:
        row = []
        for p in ANIMS[an]['frames']:
            row.append(c.frame(p, outline))
            if info is not None:
                info.setdefault(an, []).append(c.last)
        rows.append(row)
    cols = max(len(r) for r in rows)
    sheet = Image.new('RGBA', (cols * FW, len(rows) * FH), (0, 0, 0, 0))
    for ri, r in enumerate(rows):
        for ci, im in enumerate(r):
            sheet.paste(im, (ci * FW, ri * FH))
    return sheet, rows


def export(names):
    """Writes <name>.png (with outline), <name>_flat.png and characters.json into site/sprites/characters."""
    os.makedirs(OUT, exist_ok=True)
    man_path = os.path.join(OUT, 'characters.json')
    man = json.load(open(man_path)) if os.path.exists(man_path) else {}
    man.update({
        'frame': [FW, FH], 'anchor': [ANCHOR_X, GROUND], 'facing': 'right',
        'about': 'Each sheet: one animation per row, frames left to right. anchor = the point between the feet '
                 'on the ground. Characters face right; flip horizontally to face left. hands = fist position '
                 'of the near arm in each frame (frame pixels), for drawing weapons.',
        'anims': {an: dict(row=i, frames=len(ANIMS[an]['frames']), fps=ANIMS[an]['fps'], loop=ANIMS[an]['loop'],
                           **({'hit': ANIMS[an]['hit']} if 'hit' in ANIMS[an] else {}))
                  for i, an in enumerate(ORDER)},
    })
    man.setdefault('characters', {})
    for n in names:
        info = {}
        sheet, rows = build(n, True, info)
        sheet.save(os.path.join(OUT, f'{n}.png'))
        build(n, False)[0].save(os.path.join(OUT, f'{n}_flat.png'))
        top = min(f.getbbox()[1] for r in rows for f in r)
        man['characters'][n] = dict(sheet=f'{n}.png', flat=f'{n}_flat.png', source=chars.CHARS[n]['src'],
                                    height=GROUND - top, hands={an: [d['hand'] for d in v] for an, v in info.items()})
        print('wrote', n, sheet.size)
    with open(man_path, 'w') as f:
        json.dump(man, f, indent=1)


def part_rows(part):
    """dict (x, y) -> rgba  ->  {x, y, w, h, pal, rows} with one letter per pixel ('.' = empty)."""
    if not part:
        return None
    xs = [p[0] for p in part]; ys = [p[1] for p in part]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    pal, rows = [], []
    letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    for y in range(y0, y1 + 1):
        r = ''
        for x in range(x0, x1 + 1):
            c = part.get((x, y))
            if c is None:
                r += '.'
                continue
            h = '#%02x%02x%02x' % c[:3]
            if h not in pal:
                pal.append(h)
            r += letters[pal.index(h)]
        rows.append(r)
    return dict(x=x0, y=y0, rows=rows, pal=pal)


def export_rigs():
    """rigs.json: everything the game needs to draw the characters live (site/js/chars.js)."""
    out = {'about': 'Generated by tools/sprites/build.py. Coordinates are in each source drawing; x forward, y down.',
           'anims': {an: ANIMS[an]['frames'] for an in ('idle', 'run')},
           'fps': {an: ANIMS[an]['fps'] for an in ('idle', 'run')},
           'chars': {}}
    for n, spec in chars.CHARS.items():
        c = Char(spec)
        head, torso = part_rows(c.head), part_rows(c.torso)
        head['x'] += c.hbox[0]; head['y'] += c.hbox[1]
        torso['x'] += c.tbox[0]; torso['y'] += c.tbox[1]
        extras = []
        for k in ('back', 'under', 'mid', 'front'):
            if k in spec:
                extras.append(dict(layer=k, **spec[k].spec))
        out['chars'][n] = dict(
            name=chars.NAMES[n], head=head, torso=torso, hip=list(spec['hip']), groundSrc=spec['groundSrc'],
            shoulderNear=list(spec['shoulderNear']), shoulderFar=list(spec['shoulderFar']),
            leg=dict(spec['leg'], thighFrac=spec['leg'].get('thighFrac', 0.5)), arm=spec['arm'],
            outline=spec.get('outline', '#1a1222'), farMap=spec.get('farMap', {}), extras=extras)
    with open(os.path.join(OUT, 'rigs.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print('wrote rigs.json', os.path.getsize(os.path.join(OUT, 'rigs.json')), 'bytes')


if __name__ == '__main__':
    names = sys.argv[1:] or list(chars.CHARS)
    export(names)
    export_rigs()
