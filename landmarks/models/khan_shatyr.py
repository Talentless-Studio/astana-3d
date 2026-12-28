"""Khan Shatyr (Foster + Partners, 2010): a leaning tent of silver ETFE cushions on a cable net, 150 m to the tip of its mast,
over an egg-shaped concrete apron with a ring of round roof lights, on a green mound.

Outlines of the apron, the foot of the net and the lawn from OpenStreetMap; heights published; the curve of the net and the
place of the mast measured on the architects' section and site plan (see SOURCES-a.md). The front (-Y) is the entrance with
its stairs, east-south-east, on the axis of the boulevard.
"""
import bisect, math
from kit import Geo, TAU

ID = 'khan_shatyr'
META = dict(name_kk='«Хан Шатыр» сауда-ойын-сауық орталығы', name_ru='Торгово-развлекательный центр «Хан Шатыр»', name_en='Khan Shatyr',
            lat=51.132513, lon=71.403870, rotation_deg=75.8, height_m=150.0,
            osm_ids=[f'way/{i}' for i in (460703779, 108292453, 507953472, 507953468, 507953465, 460703777, 460703778)])
HAS_HI = False
SMOOTH = 9
COLOURS = {'led': ('#c9cdd2', .22, .34, '#2f8fff', .66), 'led2': ('#c2c7cc', .24, .32, '#2a86fa', .58), 'led3': ('#d1d4d8', .20, .36, '#3c9cff', .76),
           'seam': ('#9aa0a7', .3, .5, '#1a5fd0', .35), 'concrete': ('#c3c0ba', 0, .80, None, 0), 'wall2': ('#b8b5af', 0, .82, None, 0), 'dark': ('#3c4043', .3, .5, None, 0),
           'metal': ('#c6cacd', .55, .35, None, 0), 'skylight': ('#6f9a94', .2, .15, '#bfe6ff', .7), 'louvre': ('#4d5257', .4, .45, '#cfe4ff', .55), 'crown': ('#d9dcde', .2, .4, '#e6f1ff', 1.3),
           'white': ('#eceeee', .1, .4, '#7fb8ff', .35), 'glass': ('#31464f', .25, .16, '#ffdca0', .15), 'window_lit': ('#4b616a', .15, .2, '#ffd596', 1.5),
           'stone': ('#b9b3a9', 0, .85, None, 0), 'trim': ('#d3cfc7', 0, .7, None, 0), 'ground': ('#6f8a48', 0, 1, None, 0), 'floodlight': ('#fff3d6', 0, .4, '#ffe6b0', 3.0)}
SHOTS = {
    'front': dict(az=0, el=0, z=1.7, target=(0, 0, 66), dist=360, lens=46, shift=True, size=(1150, 800)),
    'side': dict(az=90, el=0, z=6, target=(0, 0, 66), dist=430, lens=54, shift=True, size=(1150, 800)),
    'quarter': dict(az=38, el=24, target=(0, 0, 45), dist=430, lens=48, size=(1150, 800)),
    'top': dict(size=(900, 900)),
    'night': dict(az=-24, el=9, target=(0, 0, 58), dist=400, lens=48, size=(1150, 800), night=True),
    'close': dict(az=6, el=0, z=2.2, target=(0, -100, 20), dist=100, lens=28, size=(1150, 760)),
}

APRON = [(6.9, -99.7), (20.3, -94.9), (32.2, -88.4), (41.1, -80.9), (53.8, -69.0), (67.1, -51.1), (75.3, -34.3), (78.9, -20.0), (82.5, -3.0), (81.7, 17.0), (78.3, 35.8), (70.6, 55.3), (57.6, 72.8), (40.6, 86.2), (20.7, 94.8), (-.8, 98.0),
         (-22.3, 95.5), (-42.4, 87.5), (-59.3, 74.9), (-72.6, 59.7), (-80.7, 43.8), (-84.2, 29.7), (-86.6, 14.9), (-86.9, -1.2), (-83.2, -20.0), (-76.6, -40.5), (-68.0, -56.6), (-56.5, -71.6), (-40.5, -85.2), (-25.3, -95.0), (-9.4, -100.2)]
FOOT = [(3.7, -79.3), (11.5, -76.5), (19.4, -72.1), (25.8, -66.8), (36.1, -57.1), (46.4, -43.2), (52.4, -31.0), (56.4, -20.1), (58.0, -6.8), (57.3, 8.1), (54.8, 22.4), (49.3, 36.2), (40.4, 48.2), (28.7, 57.5), (15.0, 63.4), (.3, 65.5),
        (-14.5, 63.8), (-28.3, 58.3), (-40.2, 49.4), (-49.6, 38.8), (-54.9, 28.2), (-57.4, 18.1), (-59.3, 6.4), (-59.6, -5.0), (-56.7, -19.4), (-51.3, -36.0), (-45.0, -48.1), (-36.5, -59.1), (-24.1, -69.7), (-13.2, -76.7), (-4.4, -79.5)]
LAWN = [(13.9, -148.1), (25.7, -145.7), (56.2, -129.6), (82.7, -106.1), (101.2, -78.4), (116.9, -47.7), (123.4, -.2), (120.3, 39.9), (112.7, 75.0), (90.1, 105.9), (48.0, 134.3), (22.4, 143.0), (-2.9, 146.9), (-22.1, 146.4),
        (-43.6, 142.0), (-88.6, 120.6), (-109.5, 100.2), (-125.1, 77.1), (-135.0, 54.9), (-141.1, 25.0), (-142.3, -6.4), (-136.3, -33.7), (-122.5, -74.1), (-95.1, -110.2), (-73.7, -130.0), (-44.5, -144.5), (-20.9, -150.7)]
AX, AY = 0.0, 28.0                              # middle of the steel ring that carries the net
Z_FOOT, Z_APRON, Z_RING, Z_TOP = 20.5, 11.0, 88.5, 103.0
# share of the way from the foot of the net to the ring -> share of the height, front and back side of the section
FRONT = [(0, 0), (.2, .092), (.384, .229), (.536, .354), (.662, .48), (.78, .627), (.907, .818), (1, 1)]
BACK = [(0, 0), (.35, .252), (.676, .539), (.865, .764), (.973, .908), (1, 1)]


def polar(poly):
    """Radius of an outline seen from the axis, by angle, softened."""
    q = sorted((math.atan2(y - AY, x - AX) % TAU, math.hypot(x - AX, y - AY)) for x, y in poly); q = [(q[-1][0] - TAU, q[-1][1])] + q + [(q[0][0] + TAU, q[0][1])]; A = [a for a, _ in q]
    def raw(a):
        i = max(1, min(len(q) - 1, bisect.bisect(A, a % TAU))); (a0, r0), (a1, r1) = q[i - 1], q[i]
        x0, y0, x1, y1 = r0 * math.cos(a0), r0 * math.sin(a0), r1 * math.cos(a1), r1 * math.sin(a1)  # the chord, not an arc between two points
        c, s = math.cos(a), math.sin(a); d = c * (y1 - y0) - s * (x1 - x0)
        return (x0 * (y1 - y0) - y0 * (x1 - x0)) / d
    return lambda a: sum(raw(a + k * .02) for k in (-2, -1, 0, 1, 2)) / 5


def curve(tab, h):
    """Way for a height (the tables run the other way round), monotone between the measured points."""
    for (t0, h0), (t1, h1) in zip(tab, tab[1:]):
        if h <= h1 + 1e-9:
            return t0 + (t1 - t0) * (h - h0) / (h1 - h0)
    return 1.0


def smooth(tab, h):
    d = .035
    return sum(curve(tab, max(0, min(1, h + k * d))) for k in (-1, 0, 1)) / 3 if 0 < h < 1 else float(h)


def lerp(p, q, t):
    return tuple(a + (b - a) * t for a, b in zip(p, q))


def ring_point(a, r=10.0, z=Z_RING):
    """The ring leans: its front edge is 4 m higher than the back."""
    return (AX + r * math.cos(a), AY + r * math.sin(a), z - 2.2 * math.sin(a) * r / 10)


def net(g, foot):
    """192 cable bays, each a cushion with a ridge; sixteen rows, staggered in tone like the real strips."""
    n, rows = 192, 15; hs = [0, .035, .08, .13, .185, .245, .31, .38, .455, .53, .61, .69, .77, .85, .925, 1]
    rings = []
    for h in hs:
        ring = []
        for i in range(n):
            a = TAU * i / n; R = foot(a); w = (1 + math.sin(a)) / 2; w = w * w * (3 - 2 * w)
            t = smooth(FRONT, h) * (1 - w) + smooth(BACK, h) * w
            q = ring_point(a); r = R + (10 - R) * t; z = Z_FOOT + (q[2] - Z_FOOT) * h
            puff = (.36 if i % 2 else 0) * (r / 60) ** .5 * (0 if h in (0, 1) else 1)
            ring.append((AX + (r + puff * .5) * math.cos(a), AY + (r + puff * .5) * math.sin(a), z + puff))
        rings.append(ring)
    tone = ('led', 'led2', 'led', 'led3')
    for j in range(rows):
        for i in range(0, n, 2):
            m = tone[(g.rnd.randrange(4) + j) % 4]; k = i // 2 / (n // 2); h0, h1 = hs[j], hs[j + 1]
            for e in (0, 1):
                a, b = i + e, (i + e + 1) % n
                g.face([rings[j][a], rings[j][b], rings[j + 1][b], rings[j + 1][a]], m, [(k, h0), (k, h0), (k, h1), (k, h1)])
    for j in (4, 8, 12):                                                         # the heavier ring cables
        g.polytube([(x, y, z + .12) for x, y, z in rings[j][::2]], .16, 3, 'seam', closed=True)
    # steel edge beam at the foot, dark collar at the top
    e = [(lerp((AX, AY, 0), p, 1 + 1.0 / math.hypot(p[0] - AX, p[1] - AY))[:2]) for p in rings[0][::2]]; f = [p[:2] for p in rings[0][::2]]
    g.loft([[(*p, Z_FOOT - .5) for p in e], [(*p, Z_FOOT + .25) for p in e], [(*p, Z_FOOT + .25) for p in f], [(*p, Z_FOOT - .2) for p in f]], ['dark', 'dark', 'dark'])


def basket(g):
    """Leaning lantern over the ring: collar with openings, louvres, lid, mast."""
    n = 32; dy = 2.6
    def ring(r, t, dz=0.0):
        s = 1 - t
        return [(AX + r * math.cos(TAU * i / n), AY + dy * t + r * math.sin(TAU * i / n), Z_RING + (Z_TOP - 1.0 - Z_RING) * t + dz - 2.2 * s * math.sin(TAU * i / n) * r / 10 + .9 * t * -math.sin(TAU * i / n) * r / 6.3) for i in range(n)]
    g.loft([ring(9.9, 0, -.9), ring(10.6, 0, -.5), ring(10.5, .05), ring(10.0, .06)], 'white')
    g.loft([ring(10.0, .06), ring(9.4, .22)], 'white')
    g.loft([ring(9.4, .22), ring(9.1, .30)], [['window_lit' if i % 4 == 0 else 'white' for i in range(n)]])
    k = 8
    for j in range(k):
        t0, t1 = .30 + .70 * j / k, .30 + .70 * (j + 1) / k; r = lambda t: 9.1 - 2.8 * (t - .30) / .70
        g.loft([ring(r(t0), t0), ring(r(t0) + .25, t0 + .012), ring(r(t1) + .10, t1 - .035), ring(r(t1) - .2, t1 - .03), ring(r(t1), t1)], ['crown', 'louvre', 'louvre', 'crown'])
    top = ring(6.3, 1); g.loft([top, ring(5.6, 1, .4)], 'dark', None, 'dark')
    # mast, 47 m, it leans on to the back
    a, b = (AX, AY + 2.9, Z_TOP - 1.4), (AX, AY + 14.4, 150.0); d = lambda t: lerp(a, b, t)
    for t0, t1, r0, r1 in ((0, .06, 1.25, .95), (.06, .5, .95, .62), (.5, .9, .62, .34), (.9, 1, .20, .12)):
        g.tube(d(t0), d(t1), r0, 10, 'white', r1)
    g.box(AX - .3, AY + 14.1, 149.0, AX + .3, AY + 14.7, 149.6, 'beacon')


def apron(g, foot, edge):
    n = 96; A = [TAU * i / n for i in range(n)]
    P = lambda a, r, z: (AX + r * math.cos(a), AY + r * math.sin(a), z)
    rs = [[P(a, foot(a) + 1.0 + (edge(a) - foot(a) - 1.0) * t, Z_FOOT - .3 + (Z_APRON - Z_FOOT + .3) * t) for a in A] for t in (1, .66, .33, 0)]
    for j in range(3):
        g.loft([rs[j], rs[j + 1]], [['concrete' if (i // 2 + j) % 3 else 'wall2' for i in range(n)]])
    lip = [P(a, edge(a) + .35, Z_APRON) for a in A]
    g.loft([[(x, y, Z_APRON - 1.1) for x, y, _ in lip], [(x, y, Z_APRON + .1) for x, y, _ in lip], rs[0]], ['dark', 'trim'])
    # roof lights: slanted drums, not over the entrance
    m = 38
    for i in range(m):
        a = TAU * (i + .5) / m - math.pi / 2
        if min(i, m - 1 - i) < 1:
            continue
        f, e = foot(a), edge(a); t = .64; r = f + 1 + (e - f - 1) * t; z = Z_FOOT - .3 + (Z_APRON - Z_FOOT + .3) * t
        with g.at(AX + r * math.cos(a), AY + r * math.sin(a), 0, math.degrees(a) + 90):   # -Y looks outwards
            k = 14; c = [(2.25 * math.cos(TAU * q / k), 2.25 * math.sin(TAU * q / k)) for q in range(k)]; T = lambda y: z + 3.2 + .62 * y
            g.loft([[(x, y, z - 2.2) for x, y in c], [(x, y, T(y)) for x, y in c], [(x * .86, y * .86, T(y * .86) - .05) for x, y in c], [(x * .86, y * .86, T(y * .86) - .5) for x, y in c]], ['metal', 'trim', 'dark'], None, 'skylight')


def mound(g, edge, lawn):
    """Lawn from the street up to the apron, open at the stairs; retaining walls, stairs, glazed front."""
    n = 92; zs = [(0, Z_APRON - 1.0), (.12, Z_APRON - 1.6), (.4, 6.4), (.7, 2.6), (.9, .55), (1, -.25)]
    w0, w1 = 9.5, 17.5; cx = -1.2; yt, yb = -100.5, -149.5                       # half width of the stairs at the top and at the street
    a0 = math.atan2(yt + 2 - AY, cx + w0 - AX); b0 = math.atan2(yt + 2 - AY, cx - w0 - AX) % TAU; a1 = math.atan2(yb - AY, cx + w1 - AX); b1 = math.atan2(yb - AY, cx - w1 - AX) % TAU
    rows = []
    for t, z in zs:
        s, e = a0 + (a1 - a0) * t, b0 + (b1 - b0) * t; row = []
        for i in range(n + 1):
            a = s + (e - s) * i / n; r = edge(a) + .3 + (lawn(a) - edge(a) - .3) * t
            row.append((AX + r * math.cos(a), AY + r * math.sin(a), z))
        rows.append(row)
    g.loft(rows[::-1], 'ground', closed=False)
    for k in (0, n):                                                             # walls beside the stairs, with a pale coping
        side = 1 if k == 0 else -1
        for p, q in zip(rows, rows[1:]):
            p, q = p[k], q[k]; f = [(p[0], p[1], -1), (q[0], q[1], -1), (q[0], q[1], q[2] + .5), (p[0], p[1], p[2] + .5)]
            g.face(f if side < 0 else f[::-1], 'stone')
            o = lambda v: (v[0] + side * .7, v[1], v[2] + .5); i_ = lambda v: (v[0], v[1], v[2] + .5)
            f = [i_(p), i_(q), o(q), o(p)]; g.face(f if side < 0 else f[::-1], 'trim')
            b = [(*o(p)[:2], p[2] - .4), (*o(q)[:2], q[2] - .4), o(q), o(p)]; g.face(b[::-1] if side < 0 else b, 'trim')
    # three flights up to the landing
    W = lambda y: w0 + (w1 - w0) * (y - yt) / (yb - yt) - .02; m = 30; H = 5.0; ys, z = yb + 1.0, 0.0
    for i in range(m):
        d = .95 if i % 10 else 3.2; y1 = ys + (d if i < m - 1 else 0); z1 = H * (i + 1) / m
        g.face([(cx - W(ys), ys, z if i else -.6), (cx + W(ys), ys, z if i else -.6), (cx + W(ys), ys, z1), (cx - W(ys), ys, z1)], 'trim')
        if i < m - 1:
            g.face([(cx - W(ys), ys, z1), (cx + W(ys), ys, z1), (cx + W(y1), y1, z1), (cx - W(y1), y1, z1)], 'stone')
        ys, z = y1, z1
    g.face([(cx - W(ys), ys, H), (cx + W(ys), ys, H), (cx + w0, -95.6, H), (cx - w0, -95.6, H)], 'stone')
    # glazed front under a dark visor
    c = 12; X = [cx - w0 + 2 * w0 * i / c for i in range(c + 1)]
    for a, b in zip(X, X[1:]):
        g.pane([(a + .07, -95.6, H), (b - .07, -95.6, H), (b - .07, -95.6, H + 2.9), (a + .07, -95.6, H + 2.9)], .9, .05)
        g.pane([(a + .07, -95.6, H + 3.1), (b - .07, -95.6, H + 3.1), (b - .07, -95.6, 11.2), (a + .07, -95.6, 11.2)], .75, .08)
        g.face([(a - .07, -95.6, H), (a + .07, -95.6, H), (a + .07, -95.6, 11.2), (a - .07, -95.6, 11.2)], 'metal')
        g.face([(a + .07, -95.6, H + 2.9), (b - .07, -95.6, H + 2.9), (b - .07, -95.6, H + 3.1), (a + .07, -95.6, H + 3.1)], 'metal')
    k = 24; up, lo = [], []
    for i in range(k + 1):
        u = -1 + 2 * i / k; x = cx + 24 * u; d = math.cos(u * math.pi / 2) ** .8 if abs(u) < 1 else 0; a = math.atan2(-99 - AY, x - AX); r = edge(a) + .3; y = AY + r * math.sin(a); x = AX + r * math.cos(a)
        up.append(((x, y + 1.6, Z_APRON + .9 + 1.0 * d), (x, y - .3 - 6.5 * d, Z_APRON + .4 + 1.5 * d), (x, y - .3 - 6.5 * d, Z_APRON - .6 + 1.2 * d), (x, y + 1.6, Z_APRON - 1.0 + .3 * d)))
    for p, q in zip(up, up[1:]):
        g.face([p[1], q[1], q[0], p[0]], 'metal'); g.face([p[2], q[2], q[1], p[1]], 'dark'); g.face([p[3], q[3], q[2], p[2]], 'trim')
    for x in (cx - 6.4, cx, cx + 6.4):
        g.box(x - .5, -99.6, Z_APRON - .55, x + .5, -98.9, Z_APRON - .42, 'floodlight')


def build(hi=False):
    g = Geo(3); foot, edge, lawn = polar(FOOT), polar(APRON), polar(LAWN)
    net(g, foot); basket(g); apron(g, foot, edge); mound(g, edge, lawn)
    return g
