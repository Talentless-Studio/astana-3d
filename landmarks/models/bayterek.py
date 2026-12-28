"""Bayterek (2002): a tower like a poplar with a golden egg. Sixteen white fins rise from a round terrace, close to a tube, open
into lattice at half height and flare to sixteen spears round a mirrored sphere 22 m across.

Plan from OpenStreetMap (a star of 16 fins, a circle of 22 m), heights published, the profile of the fins solved from a
photo (see SOURCES-a.md). The front (-Y) is the main stair, on the axis of the boulevard, east-south-east.
"""
import math
from kit import Geo, TAU, ngon

ID = 'bayterek'
META = dict(name_kk='Бәйтерек монументі', name_ru='Монумент «Байтерек»', name_en='Bayterek Tower',
            lat=51.128286, lon=71.430457, rotation_deg=75.8, height_m=105.0, osm_ids=['way/230401645', 'way/230401644'])
HAS_HI = False
SMOOTH = 20
COLOURS = {'wall': ('#eceae4', .05, .45, '#ffd08a', .22), 'lattice': ('#e6e4de', .10, .42, '#ffd9a0', .42), 'rim': ('#d8d6cf', .1, .5, '#ffcf8a', .5),
           'gold': ('#c99a3c', .80, .22, '#ffb84a', 1.5), 'gold2': ('#dcb768', .75, .20, '#ffc25e', .75), 'gold3': ('#8f8152', .70, .16, '#c98a30', .10),
           'seam': ('#6d5a30', .5, .4, None, 0), 'glass': ('#30474f', .30, .14, None, 0), 'window_lit': ('#46626c', .20, .18, '#ffd08a', 1.0),
           'frame': ('#4a4f50', .3, .5, '#ffcf8a', .06), 'base': ('#4b423d', .05, .45, None, 0), 'stone': ('#b9b2a8', 0, .85, None, 0),
           'trim': ('#cfc8bd', 0, .7, None, 0), 'green': ('#5f7f3f', 0, .95, None, 0), 'dark': ('#22272a', .2, .4, None, 0), 'metal': ('#b9bec2', .6, .4, None, 0)}
SHOTS = {
    'front': dict(az=8, el=0, z=1.7, target=(0, 0, 53), dist=183, lens=50, shift=True, size=(700, 1080)),
    'quarter': dict(az=30, el=22, target=(0, 0, 50), dist=250, lens=58, size=(760, 1080)),
    'top': dict(size=(800, 800)),
    'night': dict(az=-20, el=6, target=(0, 0, 52), dist=240, lens=60, size=(700, 1080), night=True),
    'close': dict(az=20, el=-18, target=(0, 0, 84), dist=95, lens=50, size=(1000, 900)),
    'foot': dict(az=14, el=0, z=2.2, target=(0, 0, 9), dist=62, lens=32, size=(1100, 720)),
}

N, STEP = 16, TAU / 16
A0 = -math.pi / 2 + STEP / 2                    # the stair looks between two fins
DECK = 4.4
#        z, ridge radius, inner radius, half angle of a fin (share of half a step)
FIN = [(4.4, 8.25, 6.75, .42), (12, 7.65, 6.30, .56), (21, 7.00, 5.85, .78), (30, 6.45, 5.45, 1.0), (38, 6.05, 5.15, 1.0), (46, 5.80, 4.95, 1.0),
       (52, 5.80, 4.90, 1.0), (58, 6.05, 4.90, 1.0), (63.5, 6.75, 5.30, .97), (68.5, 7.90, 6.10, .90), (73.5, 9.55, 7.40, .82), (78.5, 11.55, 9.20, .68), (83.5, 13.70, 11.40, .48), (88, 15.80, 14.1, .22), (91.3, 17.3, 17.3, 0)]
SOLID, HOLES = 6, 8                             # up to FIN[5] closed skin, up to FIN[7] skin with holes, then trusses
ZC, R = 88.0, 11.0


def P(r, a, z):
    return (r * math.cos(a), r * math.sin(a), z)


def mix(p, q, t):
    return tuple(a + (b - a) * t for a, b in zip(p, q))


def at(i, z):
    """Left edge, ridge and right edge of fin i at height z."""
    k = max(j for j in range(len(FIN) - 1) if FIN[j][0] <= z + 1e-6); a, b = FIN[k], FIN[k + 1]; t = (z - a[0]) / (b[0] - a[0])
    ro, ri, w = (a[j] + (b[j] - a[j]) * t for j in (1, 2, 3)); c = A0 + i * STEP; h = STEP / 2 * w
    return P(ri, c - h, z), P(ro, c, z), P(ri, c + h, z)


def holed(g, a, b, c, d, n, m, mat):
    """Quad a b (below) c d (above) with an n-high column of square openings, edges m wide."""
    for k in range(n):
        p, q, r, s = mix(a, d, k / n), mix(b, c, k / n), mix(b, c, (k + 1) / n), mix(a, d, (k + 1) / n)
        I = lambda u, v: mix(mix(p, q, u), mix(s, r, u), v)
        o = [p, q, r, s]; i = [I(m, m), I(1 - m, m), I(1 - m, 1 - m), I(m, 1 - m)]
        for j in range(4):
            e = (j + 1) % 4
            g.face([o[j], o[e], i[e], i[j]], mat)


def fins(g):
    for i in range(N):
        low = [at(i, z[0]) for z in FIN[:HOLES]]
        for k in range(HOLES - 1):
            (a, b, c), (d, e, f) = low[k], low[k + 1]
            if k < SOLID - 1:
                g.face([a, b, e, d], 'wall'); g.face([b, c, f, e], 'wall')
            else:
                n = 4
                holed(g, a, b, e, d, n, .20 if k == SOLID - 1 else .15, 'wall'); holed(g, b, c, f, e, n, .20 if k == SOLID - 1 else .15, 'wall')
            if k < 3:                                                            # back of a free fin
                g.face([c, a, d, f], 'wall')
        zs = [58, 60.8, 63.5, 66, 68.5, 71, 73.5, 76, 78.5, 81, 83.5, 86, 88, 91.3]
        pts = [at(i, min(z, 91.29)) for z in zs]
        g.polytube([p[1] for p in pts], .17, 5, 'lattice')
        for s in (0, 2):
            g.polytube([p[s] for p in pts], .13, 4, 'lattice')
            for k in range(len(zs) - 2):
                a, b = (pts[k][1], pts[k + 1][s]) if k % 2 else (pts[k][s], pts[k + 1][1])
                g.tube(a, b, .075, 3, 'lattice')
        for k in range(2, len(zs) - 1, 2):
            g.tube(pts[k][0], pts[k][2], .07, 3, 'lattice'); g.tube(pts[k][0], pts[k][1], .07, 3, 'lattice'); g.tube(pts[k][1], pts[k][2], .07, 3, 'lattice')
        nxt = [at((i + 1) % N, min(z, 91.29)) for z in zs]
        for k in (2, 4, 6):                                                      # bracing between neighbours
            g.tube(pts[k][2], nxt[k + 1][0], .065, 3, 'lattice'); g.tube(nxt[k][0], pts[k + 1][2], .065, 3, 'lattice')
        g.tube(pts[8][2], nxt[8][0], .10, 4, 'lattice'); g.tube(pts[10][1], nxt[10][1], .06, 3, 'lattice')


def core(g):
    """Lift shaft behind the fins: dark glass with frames."""
    zs = [DECK, 9, 14, 19, 24, 29, 34, 39, 44, 49, 54, 59, 64, 69, 74, 78.5]; n = 12
    for z0, z1 in zip(zs, zs[1:]):
        for k in range(n):
            a, b = TAU * k / n, TAU * (k + 1) / n; r = 3.7
            g.pane([P(r, a, z0 + .35), P(r, b, z0 + .35), P(r, b, z1), P(r, a, z1)], .35, z0 / 105)
            g.face([P(r, a, z0), P(r, b, z0), P(r, b, z0 + .35), P(r, a, z0 + .35)], 'frame')
    for k in range(n):
        a = TAU * k / n
        g.tube(P(3.8, a, DECK), P(3.8, a, 78.5), .11, 3, 'frame')
    # glazed entrance ring at the foot with a pale lintel
    n = 48; r = 7.0
    for k in range(n):
        a, b = TAU * k / n, TAU * (k + 1) / n - .012
        g.pane([P(r, a, DECK), P(r, b, DECK), P(r, b, DECK + 3.7), P(r, a, DECK + 3.7)], .7, .05)
        g.face([P(r, b, DECK), P(r, b + .012, DECK), P(r, b + .012, DECK + 3.7), P(r, b, DECK + 3.7)], 'frame')
    g.revolve([(r, DECK + 3.7), (r + .25, DECK + 3.7), (r + .25, DECK + 4.7), (3.7, DECK + 5.0)], n, ['trim', 'trim', 'dark'])


def sphere(g):
    """Mirrored panels with fine seams: gold below, a pale belt, smoky gold on top."""
    cols, rows, s = 32, 16, .06
    lat = []
    for k in range(rows):
        a0, a1 = -math.pi / 2 + math.pi * k / rows, -math.pi / 2 + math.pi * (k + 1) / rows
        lat += [(a0, a1 - s / R * 1.6, True), (a1 - s / R * 1.6, a1, False)]
    for a0, a1, pane in lat:
        r0, r1, z0, z1 = R * math.cos(a0), R * math.cos(a1), ZC + R * math.sin(a0), ZC + R * math.sin(a1)
        h = (z0 + z1) / 2 - ZC; mat = 'gold' if h < -3.4 else 'gold2' if h < 3.4 else 'gold3'
        for i in range(cols):
            b0, b1 = TAU * i / cols, TAU * (i + 1) / cols - s / 5
            if r0 < .01 or r1 < .01:
                g.face([P(r0, b0, z0), P(r1, b0, z1), P(r1, b1, z1)][::1] if r0 < .01 else [P(r0, b0, z0), P(r0, b1, z0), P(r1, b0, z1)], mat)
                continue
            g.face([P(r0, b0, z0), P(r0, b1, z0), P(r1, b1, z1), P(r1, b0, z1)], mat if pane else 'seam')
            if pane:
                b2 = TAU * (i + 1) / cols
                g.face([P(r0, b1, z0), P(r0, b2, z0), P(r1, b2, z1), P(r1, b1, z1)], 'seam')
    # service ring under the sphere with its lamps, stays to the trusses
    g.revolve([(8.6, 80.45), (11.1, 80.3), (11.1, 80.7), (8.6, 80.7), (8.6, 80.45)], 32, ['frame', 'rim', 'rim', 'frame'])
    for i in range(N):
        a = A0 + i * STEP
        g.tube(P(11.0, a, 80.5), at(i, 80.5)[0], .09, 3, 'lattice'); g.tube(P(11.0, a, 80.5), at(i, 80.5)[2], .09, 3, 'lattice')
        x, y, _ = P(10.5, a, 0)
        g.box(x - .28, y - .28, 80.72, x + .28, y + .28, 81.15, 'floodlight')
    g.revolve([(4.6, 78.4), (4.6, 79.0), (3.7, 79.0)], 24, 'trim'); g.revolve([(3.7, 78.0), (4.6, 78.4)], 24, 'trim')
    g.revolve([(.9, ZC + R - .1), (.5, ZC + R + .5), (.22, ZC + R + .6)], 10, 'metal')
    g.tube((0, 0, ZC + R + .5), (0, 0, 105.0), .16, 6, 'metal', .05, True)


def plinth(g):
    """Round terrace in four quadrants of dark granite steps with beds; stairs on the axis, lower doors across it."""
    ring = [(26.0, 0.0), (23.6, 1.15), (21.2, 2.25), (18.8, 3.35)]; gap = math.radians(7.2); k = 14
    def arc(r, z, q, g0):
        return [P(r, q + g0 + (TAU / 4 - 2 * g0) * i / k, z) for i in range(k + 1)]
    for q in range(4):
        a = -math.pi / 2 + q * TAU / 4
        prof = [(26.0, -2.0, None)]
        for j, (r, z) in enumerate(ring):
            top = ring[j + 1][1] if j < 3 else DECK
            prof += [(r, top, 'base'), (r - .45, top, 'trim'), (r - .55, top + (.42 if j < 3 else 0), 'green'), ((ring[j + 1][0] if j < 3 else 17.6), top + (.42 if j < 3 else 0), 'green' if j < 3 else 'stone')]
        rows = [arc(r, z, a, gap * 23.5 / r) for r, z, _ in prof]
        g.loft(rows, [m for *_, m in prof[1:]], closed=False)
        for e in (0, k):                                                         # cheeks beside the stairs
            pts = [r[e] for r in rows] + [(rows[-1][e][0], rows[-1][e][1], -2)]
            g.face(pts if e else pts[::-1], 'base')
    n = 64
    g.face(ngon3(17.6, DECK, n), 'stone')
    w = 23.5 * math.sin(gap)
    for q in range(4):
        with g.at(rot=90 * q):
            if q % 2 == 0:                                                       # stair, 14 risers
                m = 14; y0, y1 = -26.4, -17.45
                for i in range(m):
                    a, b = y0 + (y1 - y0) * i / m, y0 + (y1 - y0) * (i + 1) / m; z = DECK * (i + 1) / m
                    g.face([(-w, a, z - DECK / m if i else -.6), (w, a, z - DECK / m if i else -.6), (w, a, z), (-w, a, z)], 'trim')
                    g.face([(-w, a, z), (w, a, z), (w, b, z), (-w, b, z)], 'stone')
                for s in (-1, 1):
                    g.beam((s * w * .98, y0, 1.0), (s * w * .98, y1, DECK + 1.0), .08, .08, 'metal')
            else:                                                                # lower door
                g.face([(-w, -26.4, .04), (w, -26.4, .04), (w, -17.3, .04), (-w, -17.3, .04)], 'stone')
                g.face([(-w, -17.3, 0), (w, -17.3, 0), (w, -17.3, 3.2), (-w, -17.3, 3.2)], 'window_lit', [(.4, .02)] * 4)
                g.box(-w, -18.6, 3.2, w, -17.2, DECK, 'base', top='trim')


def ngon3(r, z, n):
    return [(x, y, z) for x, y in ngon(n, r)]


def build(hi=False):
    g = Geo(7)
    plinth(g); core(g); fins(g); sphere(g)
    return g
