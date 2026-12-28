"""Astana Opera (2013): a white peristyle temple of eight by eight columns with a bronze quadriga, and the dark mansard roofs of
the auditorium and the stage tower behind it.

Plan from OpenStreetMap and an aerial, heights solved from photos (see SOURCES-d.md). The front (-Y) looks south, over the
square. The inscription is a blank panel between two gilt rules; the figures are plain silhouettes on purpose.
"""
import math
from kit import Geo, TAU, rect, offset

ID = 'astana_opera'
META = dict(name_kk='«Астана Опера» театры', name_ru='Театр «Астана Опера»', name_en='Astana Opera',
            lat=51.135406, lon=71.410637, rotation_deg=-14.05, height_m=46.5,
            osm_ids=['way/917478479', 'way/240909217', 'way/502370339'])
HAS_HI = False
SMOOTH = 35
LIGHT = '#ffdcae'
COLOURS = {'column': ('#d6d1c6', 0, .5, LIGHT, .40), 'trim': ('#d8d2c5', 0, .55, LIGHT, .30), 'wall': ('#c6b9a7', 0, .65, LIGHT, .24), 'wall2': ('#a99c8d', 0, .7, LIGHT, .16),
           'relief': ('#bdb4a6', 0, .65, LIGHT, .16), 'pale': ('#cdc7bc', 0, .65, LIGHT, .13), 'soffit': ('#cfc4ae', 0, .7, '#ffcf92', .42), 'stone': ('#a8a39b', 0, .8, LIGHT, .05),
           'roof': ('#33363a', .3, .5, None, 0), 'terrace': ('#b1a99c', 0, .85, None, 0), 'dark': ('#26282b', .3, .5, None, 0),
           'gold': ('#b8913c', .8, .35, '#ffb550', .25), 'door': ('#7a4a26', .3, .5, '#ff9c4a', .22), 'grille': ('#8a6a38', .6, .45, '#ffae55', .35), 'bronze': ('#241f1b', .6, .45, '#ffc890', .05)}
SHOTS = {
    'front': dict(az=0, el=0, z=2, target=(0, 0, 21), dist=190, lens=50, shift=True, size=(1300, 960)),
    'side': dict(az=88, el=4, target=(0, 4, 18), dist=290, lens=50, size=(1500, 760)),
    'quarter': dict(az=-33, el=14, target=(-4, -8, 12), dist=260, lens=50, size=(1500, 900)),
    'top': dict(size=(900, 1100)),
    'night': dict(az=-22, el=2, target=(0, -40, 19), dist=150, lens=42, size=(1400, 860), night=True),
    'close': dict(az=-14, el=-8, target=(-8, -78, 25), dist=62, lens=38, size=(1400, 900)),
    'visitor': dict(az=0, el=0, z=2, target=(0, -78, 19), dist=100, lens=34, shift=True, size=(1400, 860)),
}
CX, CY0, CY1 = 31.0, -77.2, -18.8                    # column axes
CAP, EAVE, APEX = 22.2, 27.0, 36.2
M = (APEX - 27.4) / 33.8                             # slope of the gable
DX, DY = 2 * CX / 7, (CY1 - CY0) / 7


def column(g, x, y, n=16, full=True):
    g.box(x - 1.45, y - 1.45, .1, x + 1.45, y + 1.45, .5, 'column', faces='nsewt')
    g.revolve([(1.38, .5), (1.42, .75), (1.08, 1.05), (1.05, 7.5), (.9, 19.75), (1.02, 19.9), (.92, 20.05)] if full else [(1.38, .5), (1.4, .75), (1.08, 1.05), (.9, 19.75), (1.02, 19.9), (.92, 20.05)], n, 'column', x, y)
    m = 11 if full else 6                            # bell: a wreath of upright leaves, tips turned out
    R = lambda r, z, k=1.0: [(x + (r if i % 2 else r * k) * math.cos(TAU * i / (2 * m)), y + (r if i % 2 else r * k) * math.sin(TAU * i / (2 * m)), z) for i in range(2 * m)]
    g.loft([R(.92, 20.05), R(1.04, 20.8, .86), R(1.3, 21.25, .8), R(1.1, 21.4)], 'column')
    g.box(x - 1.42, y - 1.42, 21.95, x + 1.42, y + 1.42, CAP + .05, 'column')
    g.box(x - 1.12, y - 1.12, 21.35, x + 1.12, y + 1.12, 21.95, 'column', faces='nsewb')
    for a in (45, 135, 225, 315):                    # corner volutes
        with g.at(x, y, 0, a):
            g.tube((1.42, -.24, 21.45), (1.42, .24, 21.45), .5, 9 if full else 6, 'column', caps=True)
            if full:
                for s in (-1, 1):
                    q = [(1.42 + .24 * math.cos(TAU * i / 5), s * .3, 21.45 + .24 * math.sin(TAU * i / 5)) for i in range(5)]; g.face(q if s < 0 else q[::-1], 'relief')


def window(g, x, z0, z1, w, kind='win', cols=4, rows=3, solid=0.0, lit=.5, edge=0):
    """Opening on a wall in the plane y = 0 (outside is -y): stone surround, glass, gilt bars; `solid` = share closed by the grille."""
    a, b = x - w / 2, x + w / 2; t, d = .45, .28
    g.box(a - t, -d, z0, a, 0, z1 + t, 'trim', faces='sewt'); g.box(b, -d, z0, b + t, 0, z1 + t, 'trim', faces='sewt'); g.box(a, -d, z1, b, 0, z1 + t, 'trim', faces='sbt')
    zs = z0 + (z1 - z0) * solid
    if solid:
        g.face([(a, -.07, z0), (b, -.07, z0), (b, -.07, zs), (a, -.07, zs)], 'grille')
    g.pane([(a, -.07, zs), (b, -.07, zs), (b, -.07, z1), (a, -.07, z1)], lit)
    for i in range(1 - edge, cols + edge):
        u = a + .07 + (w - .14) * i / cols
        g.face([(u - .07, -.14, z0), (u + .07, -.14, z0), (u + .07, -.14, z1), (u - .07, -.14, z1)], 'gold')
    for i in range(1 - edge, rows + edge):
        v = zs + .08 + (z1 - zs - .16) * i / rows
        g.face([(a, -.13, v - .08), (b, -.13, v - .08), (b, -.13, v + .08), (a, -.13, v + .08)], 'gold')
    if kind == 'ped':                                # small pediment on a lintel
        c, e, z = w / 2 + .95, .5, z1 + t
        g.box(x - c, -e, z, x + c, 0, z + .22, 'trim', faces='sewtb')
        g.face([(x - c, -e + .1, z + .22), (x + c, -e + .1, z + .22), (x, -e + .1, z + 1.55)], 'trim')
        for s in (-1, 1):
            q = [(x + s * c, -e + .1, z + .22), (x, -e + .1, z + 1.55), (x, 0, z + 1.55), (x + s * c, 0, z + .22)]
            g.face(q if s < 0 else q[::-1], 'trim')
    else:                                            # sill
        g.box(a - .6, -.42, z0 - .3, b + .6, 0, z0, 'trim', faces='sewtb')


def wall(g, L, top, wins=(), pil=(), joints=11, edge=0):
    """Dressing of a wall 0..L in the plane y = 0: plinth, joints of the lower storey, string course, pilasters, windows."""
    g.box(0, -.35, -.5, L, 0, 1.1, 'trim', faces='sewt')
    g.box(0, -.3, 13.0, L, 0, 13.55, 'trim', faces='sewtb')
    skip = sorted([(x - w / 2 - .5, x + w / 2 + .5, z0, z1 + 2.2) for x, z0, z1, w, *_ in wins if z0 < 9] + [(a - .02, b + .02, 0, 99) for a, b in pil])
    if joints:
        for k in range(joints):
            z = 2.1 + k * 11 / joints; u = 0
            for a, b, p, q in skip + [(L, L, 0, 99)]:
                if q < z:
                    continue
                if a - u > .2:
                    g.face([(u, -.05, z), (a, -.05, z), (a, -.05, z + .1), (u, -.05, z + .1)], 'wall2')
                u = max(u, b)
    for a, b in pil:
        g.box(a, -.42, 1.1, b, 0, 12.5, 'wall', faces='sew'); g.box(a - .15, -.6, 12.5, b + .15, 0, 13.0, 'trim', faces='sewtb')
        g.box(a, -.42, 13.55, b, 0, top - .6, 'wall', faces='sew'); g.box(a - .15, -.6, top - .6, b + .15, 0, top, 'trim', faces='sewtb')
    for x, z0, z1, w, kind, solid in wins:
        window(g, x, z0, z1, w, kind, 4 if edge else 3 if w > 3 else 2, 3 if z0 > 9 else 2, solid, edge=edge)


def side(p, q):                                      # local frame of the wall from p to q, outside on the right
    return dict(x=p[0], y=p[1], rot=math.degrees(math.atan2(q[1] - p[1], q[0] - p[0])))


def chevron(g, d0, d1, y0, y1, mat, zc=EAVE, xt=33.8, faces='sbt', n=False):
    """Pair of raking boards between d0 and d1 below the gable line, cut off by the horizontal cornice at zc."""
    f = lambda d: min(xt, (APEX - d - zc) / M); Z = lambda d, x: APEX - d - M * x
    a, b = f(d0), f(d1)
    for s in (-1, 1):
        P = [(0, Z(d1, 0)), (s * b, Z(d1, b))] + ([(s * a, zc)] if zc < Z(d0, a) - .01 else []) + [(s * a, Z(d0, a)), (0, Z(d0, 0))]
        if s < 0: P = P[::-1]
        if 's' in faces: g.face([(x, y0, z) for x, z in P], mat)
        if 'n' in faces: g.face([(x, y1, z) for x, z in P[::-1]], mat)
        t = [(0, y0, Z(d0, 0)), (s * a, y0, Z(d0, a)), (s * a, y1, Z(d0, a)), (0, y1, Z(d0, 0))]
        u = [(0, y0, Z(d1, 0)), (s * b, y0, Z(d1, b)), (s * b, y1, Z(d1, b)), (0, y1, Z(d1, 0))]
        if 't' in faces: g.face(t if s > 0 else t[::-1], mat)
        if 'b' in faces: g.face(u[::-1] if s > 0 else u, mat)


def scroll(g, x, z, r, turns, a0, d, y, w=.17):
    """Spiral tendril of the relief."""
    k = max(8, int(turns * 11))
    g.polytube([(x + r * (1 - .82 * i / k) * math.cos(a0 + d * TAU * turns * i / k), y, z + r * (1 - .82 * i / k) * math.sin(a0 + d * TAU * turns * i / k)) for i in range(k + 1)], w, 3, 'trim')


def temple(g):
    g.box(-33.6, -79.8, -2, 33.6, -16.2, .1, 'stone', faces='nsewt')
    for i in range(8):
        column(g, -CX + DX * i, CY0, 15)
    for s in (-1, 1):
        for k in range(1, 8):
            column(g, s * CX, CY0 + DY * k, 11, False)
        column(g, s * 4.43, -66.4, 12, False)
    # walls: two blocks and the recess with the doors between them
    W, T = 27.5, 23.4
    P = [(-W, -69), (-12.9, -69), (-12.9, -60.5), (12.9, -60.5), (12.9, -69), (W, -69), (W, -16.2), (-W, -16.2)]
    g.prism(P, .1, T, 'wall')
    for s in (-1, 1):
        a = -W if s < 0 else 12.9
        with g.at(a, -69):
            c = 9.5 if s < 0 else 5.1
            pil = [(0, 1.6), (12.9, 14.6)]
            wall(g, 14.6, T, (), pil + [(4.2, 5.7) if s < 0 else (8.9, 10.4)], joints=0)
            for k in range(11):                      # joints, open round the niche
                z = 2.1 + k; h = 2.45 if z < 7.6 else 0
                for u0, u1 in ((1.6, 4.2 if s < 0 else c - h), (5.7 if s < 0 else c + h, c - h if s < 0 else 8.9), (c + h if s < 0 else 10.4, 12.9)):
                    if u1 - u0 > .2 and h: g.face([(u0, -.05, z), (u1, -.05, z), (u1, -.05, z + .1), (u0, -.05, z + .1)], 'wall2')
                if not h:
                    for u0, u1 in ((1.6, 4.2), (5.7, 12.9)) if s < 0 else ((1.6, 8.9), (10.4, 12.9)):
                        g.face([(u0, -.05, z), (u1, -.05, z), (u1, -.05, z + .1), (u0, -.05, z + .1)], 'wall2')
            arc = [(c + 1.75 * math.cos(math.pi * i / 10), 5.0 + 1.75 * math.sin(math.pi * i / 10)) for i in range(11)]
            g.face([(c - 1.75, -.08, 1.1), (c + 1.75, -.08, 1.1)] + [(u, -.08, v) for u, v in arc], 'wall2')
            g.polytube([(c + 1.95, -.12, 1.1)] + [(c + (u - c) * 1.11, -.12, 5 + (v - 5) * 1.11) for u, v in arc] + [(c - 1.95, -.12, 1.1)], .24, 4, 'trim')
            g.box(c - 1.0, -2.3, .1, c + 1.0, -.4, 1.5, 'trim', faces='sewt')           # bronze musician, a plain silhouette
            e = lambda x, y, z, a, b: [(c + x + a * math.cos(TAU * i / 7), -1.35 + y + b * math.sin(TAU * i / 7), z) for i in range(7)]
            g.loft([e(0, 0, 1.5, .8, .7), e(0, -.1, 2.5, .75, .75), e(0, .1, 2.9, .5, .45), e(0, .1, 3.7, .55, .38), e(0, .1, 4.0, .2, .18), e(0, .05, 4.2, .27, .27), e(0, .05, 4.6, .2, .2)], 'bronze', None, 'bronze')
            g.beam((c - .8 * s, -2.0, 2.3), (c + .5 * s, -1.9, 4.6), .16, .3, 'bronze'); g.tube((c + .5 * s, -1.4, 3.6), (c + .3 * s, -2.0, 3.3), .15, 5, 'bronze')
    with g.at(-12.9, -60.5):
        wall(g, 25.8, T, [(12.9 + 8.6 * k, 14.6, 19.9, 4.7, 'win', 0) for k in (-1, 0, 1)] + [(12.9 + 8.6 * k, .1, 10.1, 4.7, 'ped', .62) for k in (-1, 0, 1)], edge=1)
        for k in (-1, 0, 1):
            x = 12.9 + 8.6 * k
            g.box(x - 1.9, -.45, .1, x + 1.9, -.15, 3.1, 'door', faces='sewt')
            g.box(x - .05, -.52, .1, x + .05, -.45, 3.1, 'gold', faces='sew')
            for i in range(9):                       # panels of the grille
                g.box(x - 2.2 + i * .5, -.2, 3.3, x - 2.0 + i * .5, -.08, 6.1, 'gold', faces='sew')
            g.box(x - 2.4, -.75, 15.5, x + 2.4, -.6, 15.65, 'trim', faces='sewtb')
            for i in range(9):
                g.box(x - 2.35 + i * .56, -.72, 14.6, x - 2.15 + i * .56, -.6, 15.5, 'trim', faces='sew')
    for s in (-1, 1):
        p, q = ((W, -69), (W, -16.2)) if s > 0 else ((-W, -16.2), (-W, -69))
        u = [(CY0 + DY * (k + .5) + 69) if s > 0 else -16.2 - (CY0 + DY * (k + .5)) for k in range(1, 7)]
        with g.at(**side(p, q)):
            wall(g, 52.8, T, [(x, 14.4, 19.5, 3.7, 'win', 0) for x in u] + [(x, 1.1, 10.1, 3.9, 'ped', .5 if i % 2 else 0) for i, x in enumerate(u)], [(0, 1.4), (51.4, 52.8)], 6)
        with g.at(**side(*(((-12.9, -69), (-12.9, -60.5)) if s < 0 else ((12.9, -60.5), (12.9, -69))))):
            wall(g, 8.5, T, (), [])
    # ceiling of the porch: beams on the column axes, a lighter grid between them
    g.cap(rect(-30.1, -76.3, 30.1, -18), T, 'soffit', False)
    g.prism([(-30.1, -76.3), (30.1, -76.3), (30.1, -17.8), (-30.1, -17.8)][::1], CAP, T, None)
    I, O = rect(-30.1, -76.3, 30.1, -18.0), rect(-31.85, -78.05, 31.85, -17.95)
    R = lambda p, z: [(*c, z) for c in p]
    g.loft([R(I, T), R(I, CAP), R(O, CAP)], ['trim', 'trim'])
    for i in range(1, 7):
        x = -CX + DX * i; e = -69 if abs(x) > 12.9 else -60.5
        g.box(x - .6, -76.3, 22.5, x + .6, e, T, 'soffit', faces='ewb')
        for f in (1 / 3, 2 / 3):
            if i < 6: g.box(x + DX * f - .15, -76.3, 23.0, x + DX * f + .15, e if abs(x + DX * f) > 12.9 else -60.5, T, 'soffit', faces='ewb')
    for y, w, d in ((-74, .15, 23.05), (-71.6, .15, 23.05), (-68.3, .6, 22.55), (-65.6, .15, 23.05), (-63, .15, 23.05)):
        X = 30.1 if y < -69 else 12.9
        g.box(-X, y - w, d, X, y + w, T, 'soffit', faces='nsb')
    for s in (-1, 1):
        for k in range(1, 7):
            y = CY0 + DY * k
            a, b = sorted((s * 27.5, s * 30.1)); g.box(a, y - .5, 22.5, b, y + .5, T, 'soffit', faces='nsb')
    # entablature
    E = lambda o, z: R(rect(-31.85 - o, -78.05 - o, 31.85 + o, -17.95 + o), z)
    prof = [(0, CAP), (0, 22.75), (.1, 22.75), (.1, 23.3), (.3, 23.45), (.3, 23.65), (0, 23.65), (0, 25.45), (.3, 25.6), (.3, 26.0), (1.45, 26.05), (1.45, 26.45), (1.75, 26.6), (1.95, 26.85), (1.95, EAVE), (.4, EAVE)]
    g.loft([E(*p) for p in prof], ['trim'] * 6 + ['column'] + ['trim'] * 8)
    for i in range(73):                              # modillions
        x = -31.5 + i * .875
        g.box(x - .22, -79.3, 25.66, x + .22, -78.3, 26.05, 'trim', faces='sewb')
    for s in (-1, 1):
        for i in range(40):
            y = -76.9 + i * 1.47; a, b = sorted((s * 32.1, s * 33.1))
            g.box(a, y - .22, 25.66, b, y + .22, 26.05, 'trim', faces='nsb' + ('e' if s > 0 else 'w'))
    for z in (23.95, 25.1):
        g.box(-20.5, -78.13, z, 20.5, -78.05, z + .1, 'gold', faces='stb')
    # gables, front and back: raking cornice in steps, the field with the relief
    for y, s in ((-80, 1), (-16, -1)):
        with g.at(0, y, 0, 0 if s > 0 else 180):
            chevron(g, 0, .55, 0, 3.0, 'trim', faces='sbtn'); 
            for c in ((.55, .95, .3), (.95, 1.35, .55), (1.35, 2.3, 1.65)) if s > 0 else ((.55, 2.3, .9),):
                chevron(g, *c, 2.4, 'trim', faces='sb')
            x = (APEX - 2.3 - EAVE) / M
            g.face([(-x, 2.35, EAVE), (x, 2.35, EAVE), (0, 2.35, APEX - 2.3)], 'relief')
            if s > 0:
                for i in range(1, 34):               # raking modillions
                    for t in (-1, 1):
                        x = t * i * .88; z = APEX - 1.35 - M * abs(x)
                        if z - .45 < EAVE: continue
                        a, b = x - .22, x + .22; za, zb = z - t * -M * .22, z - t * M * .22
                        F = [(a, za - .4), (b, zb - .4), (b, zb), (a, za)]
                        g.face([(u, .7, v) for u, v in F], 'trim'); g.face([(a, 1.65, za - .4), (b, 1.65, zb - .4), (b, .7, zb - .4), (a, .7, za - .4)], 'trim')
                        g.face([(a, 1.65, za - .4), (a, .7, za - .4), (a, .7, za), (a, 1.65, za)], 'trim'); g.face([(b, .7, zb - .4), (b, 1.65, zb - .4), (b, 1.65, zb), (b, .7, zb)], 'trim')
                y = 2.3
                for t in (-1, 1):
                    #     x, z above the cornice, radius, turns, start, direction
                    for X, Z, r, n, a, d in ((1.6, 1.35, 1.05, 1.5, 3.1, -1), (2.0, 3.9, 1.25, 1.5, 3.3, 1), (1.3, 5.6, .7, 1.2, 0, 1), (4.6, 2.0, 1.45, 1.6, 3.6, 1), (4.7, 4.35, .8, 1.2, .5, -1), (7.8, 1.6, 1.3, 1.5, 2.6, -1),
                                             (7.4, 3.7, .75, 1.2, 4, 1), (10.8, 2.1, 1.25, 1.5, 3.6, 1), (10.4, .6, .5, 1, 1, -1), (13.6, 1.3, 1.1, 1.5, 2.6, -1), (13.3, 2.95, .5, 1, 0, 1), (16.3, 1.45, .95, 1.4, 3.6, 1), (18.8, .95, .8, 1.3, 2.6, -1),
                                             (21.0, .75, .62, 1.2, 3.6, 1), (23, .5, .4, 1, 2.6, -1)):
                        scroll(g, t * X, EAVE + Z, r, n, a if t > 0 else math.pi - a, d * t, y)
                    H = lambda u: (APEX - 2.6 - EAVE - M * u)
                    g.polytube([(t * u, y, EAVE + H(u) * (.46 - .36 * math.cos(u * TAU / 6.1))) for u in [.3 + .78 * i for i in range(31)]], .15, 3, 'trim')
                    for i in range(24):              # leaves between the tendrils
                        u = .9 + i * .92; v = EAVE + H(u) * (.86, .3, .62, .1)[i % 4]; q = .3 + .1 * (i % 3); a = i * 2.4
                        ca, sa = q * math.cos(a), q * math.sin(a)
                        P = [(t * u - ca, v - sa), (t * u + .45 * sa, v - .45 * ca), (t * u + ca, v + sa), (t * u - .45 * sa, v + .45 * ca)]
                        C = (t * u, y - .16, v)
                        for j in range(4): g.face([(P[j][0], y + .04, P[j][1]), (P[(j + 1) % 4][0], y + .04, P[(j + 1) % 4][1]), C], 'trim')
                g.polytube([(0, y, EAVE + .3), (0, y, EAVE + 5.8)], .2, 4, 'trim')
                g.tube((0, y + .1, EAVE + 3), (0, y - .25, EAVE + 3), .55, 8, 'trim', .3, caps=True)
    # roof between the gables, louvred boxes beside the ridge
    y0, y1, d = -77.0, -19.0, .5
    for s in (-1, 1):
        q = [(0, y0, APEX - d), (s * 32.4, y0, APEX - d - M * 32.4), (s * 32.4, y1, APEX - d - M * 32.4), (0, y1, APEX - d)]
        g.face(q if s > 0 else q[::-1], 'roof')
        a, b = sorted((s * 32.4, s * 32.75)); g.box(a, y0, EAVE, b, y1, EAVE + .5, 'trim', faces='ewt')
        for y in (-64, -54.8, -45.6, -36.4, -27.2):
            a, b = sorted((s * 7.6, s * 13.2)); z = APEX - d - M * 7.4
            g.box(a, y - 2.3, z - 1.9, b, y + 2.3, z + .1, 'dark', top='roof', faces='nstew')
    g.box(-1.6, -78, APEX - 1.1, 1.6, -71.5, APEX + .35, 'dark', faces='nsewt')


def horse(g, x, y, z, rot, lean):
    """Rearing horse, 2.9 m to the ears, heading -y."""
    with g.at(x, y, z, rot, 1.3, 1.05, 1.08):
        e = lambda y, z, a, b, t: [(a * math.cos(TAU * i / 7), y + b * math.sin(TAU * i / 7) * math.sin(t), z + b * math.sin(TAU * i / 7) * math.cos(t)) for i in range(7)]
        # sections along the body from the croup to the muzzle: centre, half width, half height, tilt
        S = [(1.0, .95, .12, .16, .3), (.75, 1.1, .36, .42, .45), (.2, 1.35, .36, .4, .5), (-.4, 1.7, .38, .46, .6), (-.7, 2.05, .26, .38, 1.1), (-.85, 2.45, .18, .28, 1.3), (-.95, 2.78, .17, .22, .5), (-1.2, 2.72, .14, .18, -.4), (-1.5, 2.48, .1, .12, -.6)]
        g.loft([e(*s) for s in S], 'bronze', 'bronze', 'bronze')
        for s in (-1, 1):
            g.tube((s * .22, .75, 1.0), (s * .25, .45, .5), .24, 5, 'bronze', .13); g.tube((s * .25, .45, .5), (s * .25, .85, 0), .13, 5, 'bronze', .09)
            k = lean * s * .15
            g.tube((s * .22, -.55, 1.5), (s * .25, -1.15, 1.45 + k), .17, 5, 'bronze', .1); g.tube((s * .25, -1.15, 1.45 + k), (s * .25, -1.2, .95 + k), .1, 5, 'bronze', .07)
            g.tube((s * .1, -.88, 2.9), (s * .12, -.88, 3.15), .07, 4, 'bronze', .01)
        g.polytube([(0, 1.0, 1.05), (0, 1.35, .95), (0, 1.5, .4)], .13, 5, 'bronze')
        g.face([(0, -.55, 2.0), (0, -.72, 2.85), (0, -.4, 2.7), (0, -.2, 1.85)], 'bronze'); g.face([(0, -.55, 2.0), (0, -.72, 2.85), (0, -.4, 2.7), (0, -.2, 1.85)][::-1], 'bronze')


def quadriga(g):
    z = APEX + .35
    g.box(-2.9, -77.8, z - .5, 2.9, -75.4, z, 'dark', faces='nsewtb')
    for x, r, l in ((-2.25, -16, 1), (-.8, -5, -1), (.8, 5, 1), (2.25, 16, -1)):
        horse(g, x, -76.7, z, r, l)
    for s in (-1, 1):                                # chariot
        g.tube((s * .85, -73.6, z + .75), (s * 1.0, -73.6, z + .75), .75, 12, 'bronze', caps=True)
    g.loft([[(-.8, -74.6, z + .5), (.8, -74.6, z + .5), (.8, -72.9, z + .5), (-.8, -72.9, z + .5)], [(-.8, -74.9, z + 1.7), (.8, -74.9, z + 1.7), (.8, -73.2, z + 1.0), (-.8, -73.2, z + 1.0)]], 'bronze', 'bronze', 'bronze')
    g.beam((0, -74.6, z + .8), (0, -76.4, z + 1.0), .12, .12, 'bronze')
    e = lambda x, y, q, a, b: [(x + a * math.cos(TAU * i / 8), y + b * math.sin(TAU * i / 8), z + q) for i in range(8)]
    y = -73.9; z += .75                              # driver with a raised arm and a lyre
    g.loft([e(0, y, .2, .46, .42), e(0, y, 2.1, .33, .28), e(0, y, 2.75, .46, .3), e(0, y, 3.1, .15, .14), e(0, y, 3.25, .22, .22), e(0, y, 3.5, .22, .22), e(0, y, 3.68, .1, .1), e(0, y, 4.0, .02, .02)], 'bronze', 'bronze', 'bronze')
    g.polytube([(.35, y, z + 2.85), (.8, y - .2, z + 3.0), (.7, y - .4, z + 3.6)], .1, 5, 'bronze'); g.polytube([(-.35, y, z + 2.85), (-.7, y - .3, z + 2.7), (-.75, y - .5, z + 3.1)], .1, 5, 'bronze')
    g.polytube([(-1.0, y - .5, z + 3.55), (-1.0, y - .5, z + 3.05), (-.75, y - .5, z + 2.85), (-.5, y - .5, z + 3.05), (-.5, y - .5, z + 3.55)], .06, 4, 'bronze')


def mansard(g, r, z0, ze, z1, ins, wallm='pale', oculi=(), n=4):
    """Block on plan rectangle r: wall z0..ze, cornice, bulging dark slope up to a flat top with a white kerb at z1."""
    x0, y0, x1, y1 = r; A = lambda o, z: [(*c, z) for c in rect(x0 - o, y0 - o, x1 + o, y1 + o)]
    g.loft([A(0, z0), A(0, ze - 1.6), A(.25, ze - 1.5), A(.25, ze - 1.1), A(0, ze - 1.1), A(0, ze - .7), A(.7, ze - .3), A(.7, ze), A(-.1, ze)], [wallm] + ['trim'] * 7)
    f = [(-.1 - ins * (1 - math.cos(math.pi / 2 * i / n)), ze + (z1 - .9 - ze) * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)]
    g.loft([A(*p) for p in f], 'roof')
    k = -ins + .1
    g.loft([A(k - .3, z1 - 1.0), A(k + .4, z1 - .45), A(k + .4, z1), A(k - .5, z1), A(k - .5, z1 - .5)], ['trim', 'trim', 'trim', 'trim'], None, 'roof')
    h = z1 - .9 - ze
    for x, y, rot in oculi:                          # round dormers on the slope
        with g.at(x, y, ze + h * .42, rot):
            g.tube((0, 2.6, .5), (0, -.35, 0), .95, 9, 'dark'); g.tube((0, -.35, 0), (0, -.36, 0), .95, 9, 'dark', .7); g.face([(.7 * math.cos(TAU * i / 9), -.36, .7 * math.sin(TAU * i / 9)) for i in range(9)], 'roof')


def body(g):
    T = 21.3; Z = 22.4
    P = [(-55.95, 16.3), (-27.65, 16.3), (-27.65, -16.1), (27.65, -16.1), (27.65, 16.3), (55.95, 16.3), (55.95, 59.7), (46, 59.7), (46, 87.8), (20.5, 87.8), (20.5, 93), (-18.4, 93), (-18.4, 87.8), (-42.6, 87.8), (-42.6, 59.7), (-55.95, 59.7)]
    n = len(P)
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]
        g.face([(*a, -2), (*b, -2), (*b, T), (*a, T)], 'wall')
    R = lambda o, z: [(*c, z) for c in offset(P, o)]
    g.loft([R(0, T), R(.25, T + .1), R(.25, T + .4), R(.8, T + .6), R(.8, T + .95), R(.1, T + 1.1), R(.1, Z + .5), R(-.5, Z + .5), R(-.5, Z - .4)], 'trim')
    # flat roofs round the high parts (the front wall of the terrace is hidden by the temple)
    g.face([(x, y, Z - .4) for x, y in offset(P, -.5)], 'terrace')
    lo, up = (1.1, 10.1, 3.9, 'ped'), (14.4, 19.5, 3.7, 'win')
    def dress(p, q, us, pil=(), solid=(.5, 0), small=()):
        L = math.dist(p, q)
        with g.at(**side(p, q)):
            wall(g, L, T, [(u, *up, 0) for u in us] + [(u, *lo, solid[i % 2]) for i, u in enumerate(us)] + [(u, 14.4, 19.5, 2.1, 'win', 0) for u in small] + [(u, 1.1, 10.1, 2.1, 'win', .4) for u in small], pil, 5)
    for s in (-1, 1):
        x = 27.65
        p, q = ((x, -16.1), (x, 16.3)) if s > 0 else ((-x, 16.3), (-x, -16.1))
        dress(p, q, [(4.6 + 7.7 * k) if s > 0 else 32.4 - 4.6 - 7.7 * k for k in range(4)], solid=(.5, .5))
        p, q = ((x, 16.3), (55.95, 16.3)) if s > 0 else ((-55.95, 16.3), (-x, 16.3))
        dress(p, q, (4.8, 23.6) if s > 0 else (4.7, 23.5), [(18.8, 19.9), (27.2, 28.3)] if s > 0 else [(0, 1.1), (8.4, 9.5)])
        p, q = ((55.95, 16.3), (55.95, 59.7)) if s > 0 else ((-55.95, 59.7), (-55.95, 16.3))
        dress(p, q, (4.7, 38.7), [(0, 1.1), (8.4, 9.5), (33.9, 35), (42.3, 43.4)], small=(13.2, 17.45, 21.7, 25.95, 30.2))
        X = 46 if s > 0 else 42.6
        p, q = ((X, 59.7), (X, 87.8)) if s > 0 else ((-X, 87.8), (-X, 59.7))
        dress(p, q, (7, 21), solid=(.5, .5))
        for y in (16.3, 50.7):                       # corner turrets
            a, b = sorted((s * 47.3, s * 55.6)); y += .35 * (1 if y < 30 else -1)
            A = lambda o, z: [(*c, z) for c in rect(a + o, y + o, b - o, y + 8.3 + (.7 if y > 30 else 0) - o)]
            g.loft([A(.3, Z - .4), A(.3, Z + .75), A(.55, Z + .9), A(.9, Z + 1.9), A(1.5, Z + 2.5), A(1.3, Z + 2.55), A(1.3, Z + 2.9), A(1.8, Z + 2.9)], ['trim', 'trim', 'roof', 'roof', 'trim', 'trim', 'trim'], None, 'roof')
    dress((46, 87.8), (20.5, 87.8), (6.5, 19)); dress((-18.4, 87.8), (-42.6, 87.8), (6, 18.2))
    dress((20.5, 93), (-18.4, 93), (6, 19.45, 32.9), solid=(.5, .5))
    # link roof, stage tower, its wings, the rear tower
    z = Z - .4
    A = lambda o, h: [(*c, h) for c in ((-14.3 + o, -16.6), (14.3 - o, -16.6), (14.3 - o, 21), (-14.3 + o, 21))]
    g.loft([A(0, z), A(0, z + 1.2), A(-.4, z + 1.4), A(-.4, z + 1.8), A(.3, z + 1.8), A(1.2, z + 3.6), A(3, z + 4.6), A(2.7, z + 4.7), A(2.7, z + 5.4), A(3.5, z + 5.4)], ['pale', 'trim', 'trim', 'trim', 'roof', 'roof', 'trim', 'trim', 'trim'], None, 'roof')
    mansard(g, (-39.6, 22.2, 39.4, 58.2), z, 29.3, 35.2, 5.8)
    mansard(g, (-18.7, 19.8, 18.7, 62), z, 38.2, 46.5, 7.2, oculi=[(x, 20.2, 0) for x in (-8.6, 0, 8.6)] + [(s * 18.3, y, s * 90) for s in (-1, 1) for y in (31, 41, 51)], n=6)
    mansard(g, (-13.3, 58.4, 13.6, 84.3), z, 29.6, 35.4, 4.6)
    for s in (-1, 1):                                # small oval windows of the upper wings
        for x in (28.6, 32.4):
            with g.at(s * x, 22.2, 25.4):
                g.face([(.55 * math.cos(TAU * i / 10), -.07, .95 * math.sin(TAU * i / 10)) for i in range(10)], 'dark')


def build(hi=False):
    g = Geo(17)
    temple(g)
    quadriga(g)
    body(g)
    return g
