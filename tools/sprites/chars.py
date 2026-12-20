from rig import hexc
"""Character specs. Coordinates are in the source image (after mirroring when mirror=True).
Every character faces right. Torsos are redrawn in a 3/4 view; heads are cut from the source art."""

def rect(x0, y0, x1, y1):
    return {(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)}


GOPNIK = dict(
    src='gopnik.png', mirror=True,
    pal=dict(S='#eec39a', s='#d9a066', B='#8f563b', Y='#fbf236', y='#c9a52a', g='#9badb7', N='#3f3f74', n='#30305e'),
    head=dict(box=(13, 1, 20, 7)),
    torso=dict(origin=(12, 8), ascii=[
        '..sSSs...',
        '.sYSSYS..',
        'sSSYSSYS.',
        'sSSSYYSS.',
        'sSSSSYSB.',
        'sSSSYYYS.',
        'sSSSSYSs.',
        '.sSSSySs.',
        '.sSSSSSs.',
        '.sSSSSSs.',
        '..sSSSSs.',
        '.ggggYgg.',
        'nNNNNNNNN',
        'nNNNNNNNNn',
    ]),
    hip=(15.5, 22), groundSrc=31,
    shoulderNear=(15.0, 10.0), shoulderFar=(16.5, 10.0),
    leg=dict(ankleH=3, hipNear=1.5, hipFar=-1.5,
             profile=[(3.5, 2.6, '#3f3f74'), (None, 2.1, '#3f3f74')],
             shoe=dict(color='#000000', back=2, toe=4, h=3, inset=1, sole='#e4e6ee')),
    arm=dict(upper=4, fore=4, hand='#d9a066', handR=1.3,
             profile=[(1.2, 2.0, '#eec39a'), (4, 1.6, '#eec39a'), (None, 1.3, '#eec39a')]),
)


FURI = dict(
    src='furi.png', mirror=False,
    pal=dict(G='#6abe30', g='#4e9a2a', K='#000000', C='#8f563b', B='#5b6ee1', b='#4655b8', c='#8f563b', d='#fbf236', e='#d95763'),
    head=dict(box=(5, 1, 23, 10),
              edits={(13, 5): 'c', (13, 6): 'c', (17, 5): 'c', (17, 6): 'c',
                     (15, 5): 'd', (15, 6): 'd', (18, 5): 'd', (18, 6): 'd',
                     (14, 8): 'c', (15, 8): 'c', (17, 8): 'e'}),
    torso=dict(origin=(11, 11), ascii=[
        '..gGCCCG.',
        '.gGGGCGGG',
        'gGGGGGGGG',
        'gGGGGGGGG',
        'gGGGGKGKG',
        'gGGGGKKKG',
        'gGGGGKGGG',
        'gGGGGKKKG',
        'gGGGGKGKG',
        'gGGGGGGGG',
        '.gGGGGGGG',
        'bBBBBBBBB',
        'bBBBBBBBB',
        'bBBBBBBBB',
    ]),
    hip=(15.5, 24.0), groundSrc=32,
    shoulderNear=(14.5, 13.0), shoulderFar=(16.0, 13.0),
    leg=dict(ankleH=2, hipNear=1.2, hipFar=-1.2,
             profile=[(None, 1.15, '#5b6ee1')],
             shoe=dict(color='#d86e00', back=1, toe=3, h=2, inset=1)),
    arm=dict(upper=4.5, fore=4.5, hand='#8f563b', handR=1.1,
             profile=[(1.8, 1.4, '#6abe30'), (None, 1.0, '#8f563b')]),
)

NINJINJA = dict(
    src='ninjinja.png', mirror=True,
    pal=dict(A='#5b6ee1', a='#4655b8', L='#5fcde4'),
    head=dict(box=(15, 0, 20, 6)),
    torso=dict(origin=(14, 7), ascii=[
        '..LAAL.',
        '.AAALLA',
        'aAAAAAAA',
        'aAAAALAA',
        'aAAALLA.',
        '.aAALLA.',
        '.aAALLA.',
        '.aAAAAA.',
        '.aAAAAA.',
        '.aAAAA..',
        '..aAAA..',
        '.LAALLA.',
        'aAALLLAA',
        'aAAAAAAAA',
    ]),
    hip=(17.5, 21.0), groundSrc=31,
    shoulderNear=(17.0, 9.5), shoulderFar=(18.5, 9.5),
    leg=dict(ankleH=1, hipNear=1.0, hipFar=-1.0, thighFrac=0.5,
             profile=[(6.2, 2.1, '#5b6ee1'), (None, 0.6, '#5fcde4')],
             shoe=dict(color='#5fcde4', back=0, toe=2, h=1, inset=0)),
    arm=dict(upper=3.6, fore=3.6, hand='#5fcde4', handR=0.9, sepKeep=2.0,
             profile=[(None, 0.85, '#5b6ee1')]),
)


def carchi_cape(cv, ctx):
    """Red cape hanging from the shoulders down the back. Streams back when running."""
    pose, to = ctx['pose'], ctx['to']
    run = pose.get('run', False)
    flare = pose.get('cape', 3.5 if run else 0)
    wob = (pose.get('bob', 0) % 2) * 0.6
    sx, sy = to((11.0, 11.5))
    fx, fy = to((16.5, 11.5))
    hem = 25.6 + pose.get('bob', 0) * 0 - (1.8 if run else 0)
    hx, hy = to((6.5, hem))
    pts = [(sx, sy), (fx, fy), (fx - 1, fy + 3),
           (to((13.5, hem))[0] - flare * 0.4, hy),
           (hx - flare - wob, hy - flare * 0.35),
           (sx - 1.5 - flare * 0.5, sy + 5)]
    cv.poly(pts, (224, 52, 52, 255))
    # darker inside of the cape along the body
    cv.poly([(sx + 1, sy + 2), (fx - 1.5, fy + 2), (to((13.0, hem))[0] - flare * 0.4, hy - 1), (to((10.5, hem))[0] - flare * 0.6, hy - 1)],
            (160, 34, 44, 255))


def robe(color, trim=None, trim_w=1, trim_len=None, top=3.0, back=3.5, front=4.0, pad=2.4, drop=2.2, hem=None):
    """A robe or dress from the waist to below the knees that follows the legs.
    trim: colour of a stripe down the front edge (trim_w wide, trim_len rows long or all the way).
    hem: colour of a 1px line along the bottom."""
    col = hexc(color)

    def draw(cv, ctx):
        hip = ctx['hip']
        kn, kf = ctx['knees']
        an, af = ctx['ankles']
        t = hip[1] - top
        h = max(kn[1], kf[1]) + drop
        xs = [kn[0], kf[0], an[0] * 0.3 + kn[0] * 0.7, af[0] * 0.3 + kf[0] * 0.7]
        lo, hi = min(xs) - pad, max(xs) + pad
        lo, hi = min(lo, hip[0] - back), max(hi, hip[0] + front)
        cv.poly([(hip[0] - back, t), (hip[0] + front, t), (hi, h), (lo, h)], col)
        if trim:
            tc = hexc(trim)
            end = h if trim_len is None else min(h, t + trim_len)
            for i in range(int(t) + 1, int(end)):
                u = (i - t) / max(1, h - t)
                x = hip[0] + front + (hi - hip[0] - front) * u - 1.5
                for k in range(trim_w):
                    cv.put(int(round(x)) - k, i, tc)
        if hem:
            hc = hexc(hem)
            y = int(round(h)) - 1
            for x in range(int(round(lo)), int(round(hi)) + 1):
                if (x, y) in cv.px:
                    cv.put(x, y, hc)
    draw.spec = dict(type='robe', color=color, trim=trim, trimW=trim_w, trimLen=trim_len, top=top, back=back,
                     front=front, pad=pad, drop=drop, hem=hem)
    return draw


def scarf(color, at, length=6.0, width=0.8):
    """A scarf end tied at `at` (source coords) that hangs down the back and streams out when running."""
    col = hexc(color)

    def draw(cv, ctx):
        pose, to = ctx['pose'], ctx['to']
        x0, y0 = to(at)
        wave = (pose.get('bob', 0) % 2) * 0.8
        if pose.get('run'):
            pts = [(x0, y0), (x0 - length * 0.4, y0 + 1.5 + wave), (x0 - length * 0.75, y0 + 1.0 - wave), (x0 - length, y0 + 2.2)]
        else:
            pts = [(x0, y0), (x0 - 1.5, y0 + length * 0.5), (x0 - 2.5 - wave * 0.5, y0 + length)]
        cv.stroke(pts, lambda s_, tot: (width, col))
    draw.spec = dict(type='scarf', color=color, at=list(at), length=length, width=width)
    return draw


def tail(color, at, width=0.8):
    """A thin tail from `at` (source coords) curling up behind; swings with the step."""
    col = hexc(color)

    def draw(cv, ctx):
        pose, to = ctx['pose'], ctx['to']
        x0, y0 = to(at)
        b = pose.get('bob', 0)
        run = pose.get('run', False)
        sw = (b - 1) * 0.8
        if run:
            pts = [(x0, y0), (x0 - 4, y0 + 1), (x0 - 8, y0 - 0.5 + sw), (x0 - 10.5, y0 - 3 + sw), (x0 - 10, y0 - 5.5 + sw)]
        else:
            pts = [(x0, y0), (x0 - 3, y0 + 3), (x0 - 6.5, y0 + 3.5 + sw * 0.5), (x0 - 9, y0 + 1 + sw), (x0 - 9.5, y0 - 2.5 + sw)]
        cv.stroke(pts, lambda s_, tot: (width * (1 - 0.45 * s_ / max(tot, 1)), col))
    draw.spec = dict(type='tail', color=color, at=list(at), width=width)
    return draw


carchi_robe = robe('#cbdbfc', trim='#fbf236')
carchi_cape.spec = dict(type='cape', color='#e03434', inner='#a0222c')


CARCHI = dict(
    src='carchi.png', mirror=False,
    pal=dict(d='#d9a066', e='#663931', f='#000000', a='#fbf236', R='#e03434', r='#a02230', E='#663931', D='#d9a066', W='#cbdbfc', Y='#fbf236'),
    head=dict(box=(11, 0, 17, 11),
              edits={(13, 6): 'd', (13, 7): 'd', (15, 6): 'd', (15, 7): 'd',
                     (14, 6): 'f', (14, 7): 'f', (16, 6): 'f', (16, 7): 'f',
                     (12, 5): 'd', (13, 5): 'e', (14, 5): 'e', (15, 5): 'd', (16, 5): 'e', (17, 5): 'e'}),
    torso=dict(origin=(10, 12), ascii=[
        '.RREEEEEER',
        'rRREEEEEER',
        'rRRREEEEE.',
        'rRRREEEEE.',
        'rRRRREEE..',
        'rRRRREEE..',
        'rRRRRWWW..',
        '.rRRWWWW..',
    ]),
    hip=(14.5, 21.0), groundSrc=31,
    shoulderNear=(13.5, 13.0), shoulderFar=(15.0, 13.0),
    leg=dict(ankleH=1, hipNear=1.0, hipFar=-1.0,
             profile=[(None, 0.6, '#d9a066')],
             shoe=dict(color='#d9a066', back=0, toe=2, h=1, inset=0)),
    arm=dict(upper=3.8, fore=3.8, hand='#d9a066', handR=1.0,
             profile=[(None, 1.2, '#e03434')]),
    back=carchi_cape, under=carchi_robe,
)


BABA = dict(
    src='baba.png', mirror=False,
    pal=dict(H='#cbdbfc', h='#9badb7', S='#d9a066', E='#5fcde4', B='#5b6ee1', b='#4655b8', W='#cbdbfc'),
    head=dict(origin=(11, 6), ascii=[
        '..HHHHHH..',
        '.HHHHHHHHH',
        'HHHHHHHHHH',
        'hHHHSSSSSH',
        'hHHSSESSES',
        'hHHSSESSES',
        'hHHSSSSSS.',
        'h.HHSSSS..',
    ]),
    torso=dict(origin=(11, 14), ascii=[
        'hBBBSSBB.',
        'hBBBBWBBB',
        'hBBBBBBBB',
        '.BBBBBBBB',
        '.bBBBBBBB',
        '.bBBBBBB.',
        '.bBBBBBB.',
    ]),
    hip=(15.5, 20.5), groundSrc=28,
    shoulderNear=(14.5, 15.5), shoulderFar=(16.0, 15.5),
    leg=dict(ankleH=1, hipNear=1.0, hipFar=-1.0, profile=[(None, 0.6, '#d9a066')],
             shoe=dict(color='#d9a066', back=0, toe=2, h=1)),
    arm=dict(upper=3.2, fore=3.2, hand='#d9a066', handR=0.9, profile=[(None, 1.0, '#5b6ee1')]),
    under=robe('#5b6ee1', top=1.5, back=3.5, front=4.0, pad=2.2, drop=1.6, hem='#cbdbfc'),
)

BAQN = dict(
    src='baqn.png', mirror=False,
    pal=dict(N='#3f3f74', n='#2e2e5c', W='#ffffff', w='#cbdbfc', G='#37946e', b='#37946e', c='#fbf236'),
    head=dict(box=(6, 0, 20, 12), clear={(12, 12)},
              edits={(15, 11): 'b', (15, 12): 'b', (17, 11): 'b', (17, 12): 'b',
                     (16, 11): 'c', (16, 12): 'c', (18, 11): 'c', (18, 12): 'c'}),
    torso=dict(origin=(12, 13), ascii=[
        '.GGGGGGW..',
        'NNNGWWWWN.',
        'NNNNWWWWNN',
        'NNNNWWWWNN',
        'NNNNWWWWNN',
        'nNNNWWWWNN',
        'nNNNNWWWNN',
        'nNNNNWWWN.',
        'nNNNNWWwN.',
    ]),
    hip=(17.0, 22.5), groundSrc=32,
    shoulderNear=(16.0, 15.0), shoulderFar=(17.5, 15.0),
    leg=dict(ankleH=2, hipNear=1.0, hipFar=-1.0, profile=[(None, 0.7, '#3f3f74')],
             shoe=dict(color='#cbdbfc', back=0, toe=3, h=2, inset=1)),
    arm=dict(upper=3.6, fore=3.6, hand='#37946e', handR=0.9, profile=[(None, 1.1, '#3f3f74')]),
    under=robe('#3f3f74', trim='#ffffff', trim_w=2, trim_len=4, top=1.5, back=3.5, front=4.0, pad=2.4, drop=2.0),
)

DARVENQK = dict(
    src='darvenqk.png', mirror=True,
    farMap={'#3a5226': '#2b3d1c'},
    head=dict(box=(10, 2, 27, 11)),
    torso=dict(box=(8, 12, 28, 22)),
    hip=(18.0, 22.5), groundSrc=30,
    shoulderNear=(17.0, 15.0), shoulderFar=(19.0, 15.0),
    leg=dict(ankleH=1, hipNear=2.0, hipFar=-2.0, profile=[(3.0, 1.6, '#4b692f'), (None, 1.1, '#4b692f')],
             shoe=dict(color='#4b692f', back=1, toe=1, h=1)),
    arm=dict(upper=4.0, fore=4.0, hand='#4b692f', handR=1.0, profile=[(None, 0.7, '#3a5226')]),
)

DEMO = dict(
    src='demo monster.png', mirror=False,
    pal=dict(Y='#fbf236', y='#c9a82a', R='#e03434', r='#a82430', C='#306082', c='#234a66', a='#fbf236', b='#e03434'),
    head=dict(box=(11, 0, 19, 9),
              edits={(14, 6): 'a', (14, 7): 'a', (16, 6): 'a', (16, 7): 'a',
                     (15, 6): 'b', (15, 7): 'b', (17, 6): 'b', (17, 7): 'b'}),
    torso=dict(origin=(11, 10), ascii=[
        'RR.YYY...',
        'RRRYYYRR.',
        '.RRRYRRR.',
        '.cCRRRYCC',
        'cCCCYRYCC',
        'cCCCCYCCC',
        'cCCCCYCC.',
        'cCCCYCYC.',
        'cCCCCYCC.',
        'cCCCYCYC.',
        '.cCCCYCC.',
        '.cCCYCCC.',
        '.cCCCCCC.',
    ]),
    hip=(15.5, 22.5), groundSrc=32,
    shoulderNear=(14.5, 13.5), shoulderFar=(16.0, 13.5),
    leg=dict(ankleH=2, hipNear=1.2, hipFar=-1.2, profile=[(None, 0.7, '#306082')],
             shoe=dict(color='#fbf236', back=1, toe=2, h=2, inset=1)),
    arm=dict(upper=4.0, fore=4.0, hand='#fbf236', handR=1.0, profile=[(None, 0.9, '#306082')]),
)


_gp = {}
for _y in (3, 4, 5):
    _gp.update({(11, _y): 'b', (12, _y): 'c', (20, _y): 'b', (21, _y): 'c'})
GUSHTI = dict(
    src='gushti.png', mirror=False,
    pal=dict(R='#e03434', r='#b02a30', O='#df7126', G='#37946e', D='#8f563b', B='#306082', b='#ffffff', c='#595652'),
    head=dict(box=(2, 2, 29, 12), edits=_gp),
    torso=dict(origin=(12, 13), ascii=[
        '...GDG...',
        '.RRGGGRR.',
        'RROOGGOOR',
        'RRROOOOOR',
        'rRRRRRRRR',
        'rRRRRRRR.',
        'rRRRRRRR.',
        'rRRRRRRR.',
        'rRRRRRRR.',
        '.rRRRRRR.',
        '.rRRRRRR.',
        'BBBBBBBBB',
        'BBBBBBBBB',
    ]),
    hip=(16.5, 25.0), groundSrc=31,
    shoulderNear=(15.0, 15.0), shoulderFar=(16.5, 15.0),
    leg=dict(ankleH=1, hipNear=1.3, hipFar=-1.3, profile=[(None, 1.1, '#306082')],
             shoe=dict(color='#8f563b', back=1, toe=2, h=1)),
    arm=dict(upper=4.0, fore=4.0, hand='#37946e', handR=1.0,
             profile=[(2.0, 1.2, '#e03434'), (None, 1.0, '#e03434')]),
)

IVAN = dict(
    src='ivan.png', mirror=False, outline='#4a3a5c',
    farMap={'#000000': '#2b2336'},
    pal=dict(K='#000000'),
    head=dict(box=(11, 2, 22, 12)),
    torso=dict(origin=(11, 13), ascii=[
        '.KKKKKK',
        '.KKKKK.',
        'KKKKKK.',
        'KKKKK..',
        'KKKKK..',
        'KKKKKK.',
        'KKKKKK.',
        '.KKKKK.',
        '.KKKKKK',
    ]),
    hip=(14.0, 21.5), groundSrc=29,
    shoulderNear=(13.5, 13.5), shoulderFar=(15.0, 13.5),
    leg=dict(ankleH=1, hipNear=1.0, hipFar=-1.0, profile=[(None, 0.6, '#000000')],
             shoe=dict(color='#000000', back=1, toe=2, h=1)),
    arm=dict(upper=3.5, fore=3.5, hand='#000000', handR=0.8, sepKeep=2.0, profile=[(None, 0.6, '#000000')]),
)

KON = dict(
    src='kon.png', mirror=False,
    pal=dict(P='#45283c', p='#33202e', R='#d95763', S='#eec39a', B='#306082', b='#24496a', a='#d95763', y='#fbf236'),
    head=dict(box=(13, 0, 17, 4),
              edits={(14, 3): 'a', (15, 3): 'y', (16, 3): 'a', (17, 3): 'y'}),
    torso=dict(origin=(10, 5), ascii=[
        '.PRRRRRRRP',
        'PPPRRRRRPP',
        'PPPPRRRPPP',
        'PPPPPRPPPP',
        'pPPPPPPPPP',
        'pPPPPPPPPP',
        'pPPPPPPPPP',
        'pPPPPPPPP.',
        '.pPPPPPPP.',
        '.pPPPPPPP.',
        '.pPPPPPPP.',
        '..pPPPPPP.',
        '..pPPPPPP.',
        '..RRRRRRR.',
        '..RRRRRRR.',
        '.bBBBBBBB.',
    ]),
    hip=(15.5, 21.0), groundSrc=30,
    shoulderNear=(14.0, 7.5), shoulderFar=(16.0, 7.5),
    leg=dict(ankleH=2, hipNear=1.5, hipFar=-1.5,
             profile=[(4.5, 1.9, '#306082'), (None, 1.6, '#306082')],
             shoe=dict(color='#d95763', back=1, toe=3, h=2, inset=1)),
    arm=dict(upper=4.6, fore=4.2, hand='#eec39a', handR=1.4,
             profile=[(1.5, 2.2, '#45283c'), (4.6, 1.7, '#45283c'), (7.2, 1.4, '#45283c'), (8.0, 1.5, '#d95763'), (None, 1.3, '#eec39a')]),
)

MAISTORA = dict(
    src='maistora.png', mirror=False,
    pal=dict(E='#37946e', e='#2a7357', A='#6abe30', R='#e03434', r='#b02a30'),
    head=dict(box=(8, 0, 23, 12), clearColors=['#e03434', '#37946e']),
    torso=dict(origin=(9, 12), ascii=[
        '..RRRREE.',
        '.EERRREEE',
        'EEEEEEEEE',
        'EEEEEEEEE',
        'eEEEEEEEE',
        'eEEEEEEE.',
        'eEEEEEEE.',
        'eEEEEEEE.',
        'eEEEEEEE.',
    ]),
    hip=(13.5, 21.0), groundSrc=31,
    shoulderNear=(12.5, 14.0), shoulderFar=(14.0, 14.0),
    leg=dict(ankleH=1, hipNear=1.0, hipFar=-1.0, profile=[(None, 0.6, '#6abe30')],
             shoe=dict(color='#6abe30', back=0, toe=2, h=1)),
    arm=dict(upper=3.6, fore=3.6, hand='#6abe30', handR=1.0, profile=[(None, 1.2, '#37946e')]),
    back=scarf('#e03434', at=(10.5, 12.5), length=6.0, width=0.9),
    under=robe('#37946e', top=1.5, back=3.8, front=4.2, pad=2.4, drop=2.4),
)


MARIN = dict(
    src='marin3.png', mirror=False,
    pal=dict(a='#8f563b', b='#fbf236'),
    head=dict(box=(6, 1, 21, 14),
              edits={(13, 13): 'a', (15, 13): 'a', (14, 13): 'b', (16, 13): 'b',
                     (13, 14): 'a', (15, 14): 'a', (14, 14): 'b', (16, 14): 'b'}),
    torso=dict(box=(3, 15, 24, 27)),
    hip=(13.5, 26.0), groundSrc=31,
    shoulderNear=(13.0, 17.0), shoulderFar=(14.5, 17.0),
    leg=dict(ankleH=1, hipNear=1.5, hipFar=-1.5, profile=[(None, 0.6, '#8f563b')],
             shoe=dict(color='#8f563b', back=1, toe=2, h=1)),
    arm=dict(upper=4.0, fore=4.0, hand='#d9a066', handR=1.0, profile=[(None, 1.3, '#8f563b')]),
)

MISTER = dict(
    src='mister.png', mirror=False,
    pal=dict(E='#595652', e='#45423f', F='#cbdbfc', G='#99e550', R='#e03434'),
    head=dict(box=(3, 1, 28, 16), clearColors=['#595652', '#cbdbfc', '#99e550']),
    torso=dict(origin=(11, 15), ascii=[
        '.EEEFFEE.',
        '.EEEFFEE.',
        'EEEEEEEEE',
        'eEEEGEEGE',
        'eEEEGEEGE',
        'eEEEGGGGE',
        'eEEEGRRGE',
        'eEEEEGGEE',
        '.eEEEGGE.',
        '.eEEEEEE.',
        '.eEEEEEE.',
    ]),
    hip=(15.5, 25.5), groundSrc=32,
    shoulderNear=(14.5, 17.0), shoulderFar=(16.0, 17.0),
    leg=dict(ankleH=2, hipNear=1.5, hipFar=-1.5, profile=[(None, 0.7, '#595652')],
             shoe=dict(color='#e03434', back=1, toe=2, h=2, inset=1)),
    arm=dict(upper=4.4, fore=4.4, hand='#e03434', handR=1.0, profile=[(None, 0.75, '#595652')]),
)

TERORQGA = dict(
    src='terorqga.png', mirror=False,
    pal=dict(K='#000000', R='#e03434', O='#df7126', o='#b85a1c', L='#99e550', F='#4b692f', f='#3a5226', a='#000000', b='#eec39a'),
    head=dict(box=(12, 2, 18, 9),
              edits={(14, 5): 'a', (14, 6): 'a', (16, 5): 'a', (16, 6): 'a',
                     (15, 5): 'b', (15, 6): 'b', (17, 5): 'b', (17, 6): 'b'}),
    torso=dict(origin=(11, 10), ascii=[
        '.ORRKKKRO',
        'OOORRRRRO',
        'OOOORRROO',
        'oOOOORROO',
        'oOOOOOOOO',
        'oOOOOOOO.',
        'oOOOOOOO.',
        'oOOOOOOO.',
        'oOOOOOOO.',
        '.oOOOOOO.',
        '.LLLLLLL.',
        'fFFFFFFFF',
        'fFFFFFFFF',
    ]),
    hip=(15.5, 22.5), groundSrc=31,
    shoulderNear=(14.5, 12.0), shoulderFar=(16.0, 12.0),
    leg=dict(ankleH=1, hipNear=1.3, hipFar=-1.3,
             profile=[(4.0, 1.5, '#4b692f'), (None, 1.0, '#4b692f')],
             shoe=dict(color='#99e550', back=1, toe=2, h=1)),
    arm=dict(upper=4.0, fore=4.0, hand='#eec39a', handR=0.9, profile=[(None, 1.0, '#df7126')]),
)

TURTLEBOI = dict(
    src='turtleboi.png', mirror=False,
    pal=dict(G='#6abe30', g='#4f9a22', Y='#fbf236', y='#d9c22a', b='#6abe30', c='#323c39'),
    head=dict(box=(12, 5, 18, 13),
              edits={(14, 11): 'b', (14, 12): 'b', (16, 11): 'b', (16, 12): 'b',
                     (15, 11): 'c', (15, 12): 'c', (17, 11): 'c', (17, 12): 'c'}),
    torso=dict(origin=(12, 14), ascii=[
        '..GGG..',
        '...GG..',
        '.gGYYG.',
        'ggGYYY.',
        'ggGYYY.',
        'ggGYYG.',
        '.gGYYG.',
        '..gYY..',
    ]),
    hip=(15.0, 21.5), groundSrc=26,
    shoulderNear=(14.5, 16.5), shoulderFar=(15.5, 16.5),
    leg=dict(ankleH=1, hipNear=0.8, hipFar=-0.8, profile=[(None, 0.6, '#6abe30')],
             shoe=dict(color='#6abe30', back=0, toe=1, h=1)),
    arm=dict(upper=2.6, fore=2.6, hand='#6abe30', handR=0.7, sepKeep=1.6, profile=[(None, 0.6, '#6abe30')]),
)

URUSPIQ = dict(
    src='uruspiq.png', mirror=False, outline='#4a3a5c',
    farMap={'#222034': '#191726'},
    pal=dict(A='#222034', a='#2e2b45', D='#6abe30', d='#4f9a22', B='#9badb7', b='#9badb7', c='#e03434'),
    head=dict(box=(10, 1, 21, 12),
              edits={(14, 7): 'b', (14, 8): 'b', (17, 7): 'b', (17, 8): 'b',
                     (15, 7): 'c', (15, 8): 'c', (18, 7): 'c', (18, 8): 'c'}),
    torso=dict(origin=(11, 13), ascii=[
        '.AAAAAAAA.',
        '.ADAAAADA.',
        'AAADAADAAA',
        'AAAADDAAAA',
        'AAAAADDAAA',
        'aAAAADDAAA',
        'aAAAAADAAA',
        'aAAAADAAA.',
    ]),
    hip=(15.5, 21.0), groundSrc=31,
    shoulderNear=(14.5, 14.5), shoulderFar=(16.0, 14.5),
    leg=dict(ankleH=1, hipNear=1.0, hipFar=-1.0, profile=[(None, 0.5, '#9badb7')],
             shoe=dict(color='#9badb7', back=0, toe=1, h=1)),
    arm=dict(upper=4.0, fore=4.0, hand='#9badb7', handR=0.9, profile=[(None, 1.3, '#222034')]),
    under=robe('#222034', top=1.5, back=4.2, front=4.5, pad=3.2, drop=2.6),
)


# ---- the tall ones, redrawn at fighter height (they were about 60 px tall)

ASD = dict(
    src='asd.gif', mirror=False,
    pal=dict(R='#ad2421', r='#c64542', S='#efae4a', s='#e79a21', E='#3a2416', K='#424142', k='#333234', L='#5a5d5a',
             M='#526dd6', O='#634931', o='#846552'),
    head=dict(origin=(12, 1), ascii=[
        '...R.....',
        '.RRR..R..',
        'RRrRR.RR.',
        'RRrrRRrR.',
        'RRRrrrrRR',
        'RRRRRRRRR',
        'RRsSSSSSS',
        'RRsSSESSE',
        'RsSSSESSE',
        '.sSSSSSSS',
        '..sSSSss.',
        '...sSS...',
    ]),
    torso=dict(origin=(11, 13), ascii=[
        '..KKKKK..',
        '.KKLKKKK.',
        'kKKLKKKKK',
        'kKKKKKKKK',
        'kKKKKKKKK',
        'kKKKKKKK.',
        '.kKKKKKK.',
        '.MMMMMMM.',
        '.OOOOOOOO',
        'OOOOOOOOO',
    ]),
    hip=(15.5, 23.0), groundSrc=32,
    shoulderNear=(14.5, 14.5), shoulderFar=(16.0, 14.5),
    leg=dict(ankleH=2, hipNear=1.3, hipFar=-1.3, profile=[(None, 1.3, '#634931')],
             shoe=dict(color='#526dd6', back=1, toe=3, h=2, inset=1)),
    arm=dict(upper=4.2, fore=4.2, hand='#efae4a', handR=1.0, profile=[(None, 1.1, '#424142')]),
)

BERUS = dict(
    src='berus.png', mirror=False,
    pal=dict(P='#76428a', p='#5c3270', Y='#fbf236', G='#9badb7'),
    head=dict(origin=(12, 2), ascii=[
        '.P....P.',
        '.PP...PP',
        '.PP..PPP',
        '.PPP.PPP',
        '..PPPPP.',
        '..PPPPPP',
        '..PPYPYP',
        '...PPPPP',
        '....PPP.',
        '....PP..',
    ]),
    torso=dict(origin=(12, 12), ascii=[
        '.pPPPPP.',
        'pPPPPGPP',
        'pPPPGGGP',
        'pPPPPGPP',
        'pPPPPPP.',
        '.pPPPPP.',
        '..pPPP..',
        '..pPPP..',
        '.pPPPPP.',
        'pPPPPPPP',
    ]),
    hip=(16.0, 21.5), groundSrc=32,
    shoulderNear=(15.0, 13.0), shoulderFar=(16.5, 13.0),
    leg=dict(ankleH=1, hipNear=1.2, hipFar=-1.2, profile=[(4.0, 1.1, '#76428a'), (None, 0.8, '#76428a')],
             shoe=dict(color='#76428a', back=1, toe=3, h=1)),
    arm=dict(upper=4.6, fore=4.6, hand='#76428a', handR=1.0, profile=[(None, 0.8, '#76428a')]),
)

SHADOW = dict(
    src='4.png', mirror=False, outline='#4a3a5c',
    farMap={'#000000': '#2b2336'},
    pal=dict(K='#000000', R='#d44646'),
    head=dict(origin=(13, 1), ascii=[
        'K.......',
        'KK...K..',
        '.KK.KK..',
        '..KKKK..',
        '..KKKKK.',
        '..KKKKKK',
        '..KKKRKR',
        '..KKKKKK',
        '...KKKK.',
        '....KK..',
    ]),
    torso=dict(origin=(13, 11), ascii=[
        '..KKKK.',
        '.KKKKKK',
        'KKKKKKK',
        'KKKKKKK',
        'KKKKKK.',
        '.KKKKK.',
        '.KKKK..',
        '.KKKK..',
        '.KKKKK.',
        'KKKKKKK',
    ]),
    hip=(16.0, 20.5), groundSrc=32,
    shoulderNear=(15.5, 12.5), shoulderFar=(17.0, 12.5),
    leg=dict(ankleH=1, hipNear=1.2, hipFar=-1.2, profile=[(None, 0.9, '#000000')],
             shoe=dict(color='#000000', back=2, toe=3, h=1)),
    arm=dict(upper=4.6, fore=4.6, hand='#000000', handR=0.9, sepKeep=2.0, profile=[(None, 0.7, '#000000')]),
    back=tail('#000000', at=(14.0, 19.5), width=0.9),
)

CHARS = {'gopnik': GOPNIK, 'furi': FURI, 'ninjinja': NINJINJA, 'carchi': CARCHI,
         'baba': BABA, 'baqn': BAQN, 'darvenqk': DARVENQK, 'demo': DEMO,
         'gushti': GUSHTI, 'ivan': IVAN, 'kon': KON, 'maistora': MAISTORA,
         'marin3': MARIN, 'mister': MISTER, 'terorqga': TERORQGA, 'turtleboi': TURTLEBOI, 'uruspiq': URUSPIQ,
         'asd': ASD, 'berus': BERUS, 'shadow': SHADOW}

NAMES = {'gopnik': 'Gopnik', 'furi': 'Furi', 'ninjinja': 'Ninjinja', 'carchi': 'Carchi', 'baba': 'Baba', 'baqn': 'Baqn',
         'darvenqk': 'Darvenqk', 'demo': 'Demo', 'gushti': 'Gushti', 'ivan': 'Ivan', 'kon': 'Kon', 'maistora': 'Maistora',
         'marin3': 'Marin', 'mister': 'Mister', 'terorqga': 'Terorqga', 'turtleboi': 'Turtleboi', 'uruspiq': 'Uruspiq',
         'asd': 'Asd', 'berus': 'Berus', 'shadow': 'Shadow'}
