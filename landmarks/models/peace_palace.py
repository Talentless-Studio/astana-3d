"""Palace of Peace and Reconciliation (Foster + Partners, 2006): a pyramid 62 m wide and 62 m high on a grass mound. Pale granite
in steel triangles of 12 m, five rows of them, the two upper rows of blue stained glass; rhombic windows in the lowest row.

Plan from OpenStreetMap, sizes published (see SOURCES-a.md). The way in runs level through the mound from both ends of the
footway of the map; the front (-Y) is the western one, towards the Kazakh Eli column.
"""
import math
from kit import Geo, TAU

ID = 'peace_palace'
META = dict(name_kk='Бейбітшілік және келісім сарайы', name_ru='Дворец мира и согласия', name_en='Palace of Peace and Reconciliation',
            lat=51.123123, lon=71.463456, rotation_deg=255.3, height_m=77.0, osm_ids=['way/166197368'])
HAS_HI = False
SMOOTH = 12
COLOURS = {'wall': ('#cfc8ba', 0, .62, '#ffdfae', .22), 'wall2': ('#cac3b5', 0, .62, '#ffdfae', .20), 'stone': ('#d6d0c3', 0, .60, '#ffdfae', .24), 'metal': ('#b4b8ba', .45, .40, '#ffeccc', .22),
           'glass': ('#1f3f7a', .25, .14, '#3f7dff', .75), 'blue': ('#2b5396', .22, .16, '#5b9cff', 1.05), 'gold': ('#46649a', .25, .16, '#ffcf6a', .95),
           'window_lit': ('#27405f', .2, .15, '#ffd596', 1.3), 'lobby': ('#2f3a40', .2, .2, '#ffdca0', .7), 'concrete': ('#b3afa7', 0, .85, None, 0), 'trim': ('#c9c5bd', 0, .75, None, 0),
           'dark': ('#26282a', .2, .5, None, 0), 'paving': ('#a8a49c', 0, .9, None, 0), 'ground': ('#7c8a4e', 0, 1, None, 0), 'floodlight': ('#fff3d6', 0, .4, '#ffe6b0', 5.0)}
SHOTS = {
    'front': dict(az=0, el=0, z=1.7, target=(0, 0, 38), dist=205, lens=46, shift=True, size=(1150, 860)),
    'side': dict(az=90, el=0, z=6, target=(0, 0, 38), dist=260, lens=56, shift=True, size=(1150, 860)),
    'quarter': dict(az=32, el=20, target=(0, 0, 28), dist=270, lens=50, size=(1150, 860)),
    'top': dict(size=(900, 900)),
    'night': dict(az=-28, el=8, target=(0, 0, 36), dist=230, lens=48, size=(1150, 860), night=True),
    'close': dict(az=3, el=0, z=2.0, target=(0, -31, 24), dist=62, lens=26, shift=True, size=(900, 1150)),
}

B, H, Z0 = 31.0, 62.0, 15.0                     # half of the base, height of the pyramid, top of the mound
R_OUT = 100.0                                   # foot of the mound (estimated)
W0, W1 = 10.5, 17.0                             # half width of the way in at the door and at the street
Y_DOOR = -34.0


def face_frame(q):
    """Points of one face: u across, v up the face 0..1 (the face narrows to the top), e = metres in front of it."""
    c, s = math.cos(TAU / 4 * q), math.sin(TAU / 4 * q); L = math.hypot(H, B); ny, nz = -H / L, B / L
    def P(u, v, e=0.0):
        x, y, z = u * B, -B * (1 - v) + ny * e, Z0 + H * v + nz * e
        return (x * c - y * s, x * s + y * c, z)
    return P


def pyramid(g):
    n, m = 5, 7                                                                  # big triangles to a side, small ones to a big one
    N = n * m
    for q in range(4):
        P = face_frame(q); X = lambda i, j: (-1 + (2 * i + j) / N, j / N)         # node i of row j on the net of small triangles
        for j in range(N):
            for i in range(N - j):
                a, b, c = X(i, j), X(i + 1, j), X(i, j + 1)
                blue = j >= 3 * m
                def tone():
                    r = g.rnd.random()
                    return ('gold' if r < .08 else 'blue' if r < .45 else 'glass') if blue else ('wall' if r < .5 else 'wall2' if r < .8 else 'stone')
                g.face([P(*a), P(*b), P(*c)], tone())
                if i < N - j - 1:
                    g.face([P(*b), P(*X(i + 1, j + 1)), P(*c)], tone())
        # steel bands on the big triangles, flat bars 12 cm proud of the granite; the corner posts are made separately
        def bar(p, r, w):
            """Bar between two nodes (u, v); w = half width in metres, measured in the plane of the face."""
            S = math.hypot(H, B); a, b = (p[0] * B, p[1] * S), (r[0] * B, r[1] * S); L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); nn = (-d[1], d[0])
            Q = lambda t, s, e: P((t[0] + nn[0] * s) / B, (t[1] + nn[1] * s) / S, e)
            g.face([Q(a, -w, .12), Q(b, -w, .12), Q(b, w, .12), Q(a, w, .12)], 'metal')
            g.face([Q(a, -w, 0), Q(b, -w, 0), Q(b, -w, .12), Q(a, -w, .12)], 'metal'); g.face([Q(b, w, 0), Q(a, w, 0), Q(a, w, .12), Q(b, w, .12)], 'metal')
        for j in range(1, n):
            v = j / n; bar((-1 + v, v), (1 - v, v), .50)
            u = -1 + 2 * j / n
            for s in (-1, 1):                                                    # diagonals from the foot to the edge
                top = (1 - s * u) / 2 if s > 0 else (1 + u) / 2                  # they run parallel to the other edge
                bar((u, 0), (u + s * top, top), .50)
        bar((-1, .008), (1, .008), .55)
        # rhombic windows at half height of the lowest row
        for k in (-2, -1.5, -.5, 0, .5, 1.5, 2):
            u, v = k * 2 / n, .5 / n; du, dv = 1.25 / B, 2.3 / math.hypot(H, B)
            r = g.rnd.random(); mat = 'window_lit' if r < .6 else 'glass'
            g.face([P(u, v - dv, .06), P(u + du, v, .06), P(u, v + dv, .06), P(u - du, v, .06)], mat, [(r, .25)] * 4)
    # corner posts, folded over the edges
    L = math.hypot(H, B)
    for q in range(4):
        P, Q = face_frame(q), face_frame((q + 1) % 4); w = .8
        a, b, c = [P(1 - w / B, 0, .16), P(1 + .2 / B, 0, .16), Q(-1 + w / B, 0, .16)], [P(.012 - .01, 1 - .012, .16), P(.014, 1 - .012, .16), Q(-.002, 1 - .012, .16)], None
        g.face([a[0], a[1], b[1], b[0]], 'metal'); g.face([a[1], a[2], b[2], b[1]], 'metal')
        lo, hi = P(1 - w / B, 0, 0), P(.002, 1 - .012, 0)
        g.face([lo, a[0], b[0], hi], 'metal')
        lo, hi = Q(-1 + w / B, 0, 0), Q(-.002, 1 - .012, 0)
        g.face([a[2], lo, hi, b[2]], 'metal')
    s = .55; z = Z0 + H * (1 - .012)
    g.loft([[(-s, -s, z), (s, -s, z), (s, s, z), (-s, s, z)], [(-.05, -.05, Z0 + H), (.05, -.05, Z0 + H), (.05, .05, Z0 + H), (-.05, .05, Z0 + H)]], 'metal', 'metal', 'metal')
    # dark joint and kerb round the foot
    r = lambda d, z: [(-d, -d, z), (d, -d, z), (d, d, z), (-d, d, z)]
    g.loft([r(33.2, Z0 - 1.6), r(33.2, Z0 + .12), r(31.4, Z0 + .12), r(31.4, Z0 - .2), r(30.8, Z0 - .2)], ['trim', 'trim', 'dark', 'dark'])


def mound(g):
    """Grass from the kerb down to the park; two level ways in cut through it."""
    n, S = 40, [0, .1, .22, .36, .5, .64, .78, .9, 1]
    def pt(phi, s):
        c, d = math.cos(phi), math.sin(phi); r0 = 33.2 / max(abs(c), abs(d)); r = r0 + (R_OUT - r0) * s
        return r * c, r * d
    zt = lambda s: Z0 * (1 + math.cos(math.pi * s)) / 2 - .25 * s
    W = lambda s: W0 + (W1 - W0) * s
    def edge(s):
        """Angle from the axis where the way in begins."""
        a = .3
        for _ in range(30):
            x, y = pt(math.pi / 2 - a, s); a *= W(s) / x
        return a
    for h in (0, 1):
        with g.at(rot=180 * h):
            rows = []
            for s in S:
                e = edge(s); rows.append([(*pt(-math.pi / 2 + e + (math.pi - 2 * e) * i / n, s), zt(s)) for i in range(n + 1)])
            g.loft(rows[::-1], 'ground', closed=False)
            for k, sd in ((0, 1), (n, 1)):                                       # concrete walls of the ways in (east side of this one, west side of the other)
                for p, q in zip(rows, rows[1:]):
                    p, q = p[k], q[k]; f = [(p[0], p[1], -2), (q[0], q[1], -2), (q[0], q[1], q[2] + .6), (p[0], p[1], p[2] + .6)]
                    g.face(f[::-1] if k == 0 else f, 'concrete')
                    o = lambda v: (v[0] + .6, v[1], v[2] + .6); i_ = lambda v: (v[0], v[1], v[2] + .6)
                    t = [i_(p), i_(q), o(q), o(p)]; g.face(t[::-1] if k == 0 else t, 'trim')
                    b = [(o(p)[0], p[1], p[2] - .3), (o(q)[0], q[1], q[2] - .3), o(q), o(p)]; g.face(b if k == 0 else b[::-1], 'trim')
            # floor and front of the way in
            m = 6; ys = [Y_DOOR + (-R_OUT - 2 - Y_DOOR) * i / m for i in range(m + 1)]; w = lambda y: W0 + (W1 - W0) * min(1, (y + 33.2) / (33.2 - R_OUT))
            for a, b in zip(ys, ys[1:]):
                g.face([(-w(b), b, .06), (w(b), b, .06), (w(a), a, .06), (-w(a), a, .06)], 'paving')
            x = W0 - 1.2; c = 8; X = [-x + 2 * x * i / c for i in range(c + 1)]
            for a, b in zip(X, X[1:]):
                for z0, z1 in ((.1, 2.9), (3.05, 6.2)):
                    g.pane([(a + .08, Y_DOOR, z0), (b - .08, Y_DOOR, z0), (b - .08, Y_DOOR, z1), (a + .08, Y_DOOR, z1)], .7, .05, 'lobby', 'dark')
                g.box(a - .08, Y_DOOR - .12, 0, a + .08, Y_DOOR + .1, 6.3, 'dark')
            g.box(x - .08, Y_DOOR - .12, 0, x + .08, Y_DOOR + .1, 6.3, 'dark')
            g.face([(-x, Y_DOOR - .02, 2.9), (x, Y_DOOR - .02, 2.9), (x, Y_DOOR - .02, 3.05), (-x, Y_DOOR - .02, 3.05)], 'dark')
            for s in (-1, 1):
                a, b = sorted((s * x, s * (W0 + .1))); g.box(a, Y_DOOR - .3, -.5, b, Y_DOOR + .5, 6.3, 'dark')
            # slab over the doors with a blank dark board, wall up to the kerb
            g.box(-W0 - .8, -39.4, 6.2, W0 + .8, -33.1, 7.2, 'concrete', bottom='trim')
            g.box(-W0 - .8, -39.8, 7.2, W0 + .8, -39.0, 9.4, 'dark'); g.box(-W0 - .8, -39.0, 7.2, W0 + .8, -33.1, 9.1, 'concrete', top='trim', faces='nt')
            g.face([(-W0 - .8, -33.22, 9.1), (W0 + .8, -33.22, 9.1), (W0 + .8, -33.22, Z0 + .12), (-W0 - .8, -33.22, Z0 + .12)], 'concrete')
            for a in (-6, 0, 6):
                g.box(a - .35, -37.4, 6.08, a + .35, -36.7, 6.2, 'floodlight')
    # floodlights on posts round the pyramid
    for q in range(4):
        with g.at(rot=90 * q):
            for x in (-30, -19, -13 if q % 2 == 0 else -8, 13 if q % 2 == 0 else 8, 19, 30):
                y = -40.5; r0 = 33.2 / max(abs(math.sin(math.atan2(y, x))), abs(math.cos(math.atan2(y, x)))); s = (math.hypot(x, y) - r0) / (R_OUT - r0); z = zt(max(0, s))
                g.tube((x, y, z - .3), (x, y, z + 1.5), .07, 4, 'dark')
                g.box(x - .4, y - .35, z + 1.5, x + .4, y + .3, z + 2.3, 'dark'); g.face([(x + .32, y + .33, z + 1.6), (x - .32, y + .33, z + 1.6), (x - .32, y + .33, z + 2.2), (x + .32, y + .33, z + 2.2)], 'floodlight')


def build(hi=False):
    g = Geo(5)
    pyramid(g); mound(g)
    return g
