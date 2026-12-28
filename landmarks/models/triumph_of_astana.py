"""Triumph of Astana (2006): a housing block in the manner of the Moscow high-rises. Seven sections: a stepped tower of 39
floors with a round lantern and a lattice spire, two towers of 24 floors, four corner blocks of 16; every pier ends in a pinnacle.

Plan from OpenStreetMap and an aerial, heights of the tiers solved from photos (see SOURCES-c.md). The front (-Y) looks south-west;
the round pavilion with a glass dome before it is not in OSM.
"""
import math
from kit import Geo, TAU, ngon, rect

ID = 'triumph_of_astana'
META = dict(name_kk='«Астана Салтанаты» тұрғын үй кешені', name_ru='Жилой комплекс «Триумф Астаны»', name_en='Triumph of Astana',
            lat=51.140467, lon=71.414857, rotation_deg=-42.4, height_m=142.0,
            osm_ids=['way/240909255'] + [f'way/{i}' for i in range(460703789, 460703797)])
HAS_HI = False
SMOOTH = 25
WARM = '#ffb46a'
COLOURS = {'wall': ('#9c6a36', 0, .85, WARM, .05), 'wall2': ('#b98f62', 0, .85, WARM, .08), 'trim': ('#dcc5a6', 0, .75, WARM, .12), 'crown': ('#e3cfb2', 0, .7, WARM, .38), 'base': ('#8d7a66', 0, .9, None, 0),
           'roof': ('#565b57', 0, .85, None, 0), 'stone': ('#8f7a69', 0, .9, None, 0), 'glass': ('#3f7a80', .25, .18, None, 0), 'window_lit': ('#4a858a', .15, .2, '#ffc983', 1.5),
           'metal': ('#d9cdbb', .3, .5, WARM, .5), 'frame': ('#cfd6d3', .1, .5, None, 0), 'dark': ('#3a3b39', .1, .7, None, 0), 'dome': ('#2f8f9c', .35, .15, '#58c9d6', .35)}
SHOTS = {
    'front': dict(az=0, el=4, target=(0, 0, 62), dist=330, lens=62, size=(1000, 1000)),
    'quarter': dict(az=38, el=20, target=(0, 0, 50), dist=330, lens=58, size=(1100, 1000)),
    'photo': dict(az=202, el=3, target=(0, 0, 74), dist=500, lens=105, size=(900, 1000)),
    'top': dict(size=(900, 900)),
    'night': dict(az=30, el=7, target=(0, 0, 62), dist=330, lens=60, size=(900, 1000), night=True),
    'close': dict(az=25, el=8, target=(0, 0, 108), dist=130, lens=50, size=(900, 1000)),
}
FL = 3.15                                       # floor height
P = .36                                         # half a pier
OUT = .38                                       # a pier stands out of the wall
SIDES = {'s': (0, 1), 'e': (1, 2), 'n': (2, 3), 'w': (3, 0)}


def pinnacle(g, x, y, z, h=4.6, r=.5):
    R = lambda k, zz: [(x + a * k, y + b * k, zz) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    g.loft([R(r, z), R(r, z + h * .38), R(.04, z + h)], 'crown')


def section(g, x0, y0, x1, y1, z0, z1, zones=(), low=None, skip='', wall='wall', pin=4.6, step=3.7, roof='roof', lit=.34, holes=None, blind=False):
    """One box of the building. zones = [(z from, z to, slot)] of paler wall; low = {side: z where it comes free of its neighbour};
    skip = sides that are never seen; holes = {side: (u0, u1, z)}: no windows there below z."""
    low = low or {}; holes = holes or {}
    c = rect(x0, y0, x1, y1); top = z1 + 1.1; seen = set()
    cuts = sorted({z0, top} | {z for a, b, _ in zones for z in (a, b) if z0 < z < top})
    for s, (i, j) in SIDES.items():
        if s in skip:
            continue
        a, b = c[i], c[j]; L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (d[1], -d[0]); zb = max(z0, low.get(s, z0))
        W = lambda u, z, e=0: (a[0] + d[0] * u + n[0] * e, a[1] + d[1] * u + n[1] * e, z)
        for p, q in zip(cuts, cuts[1:]):
            p = max(p, zb)
            if q - p > .01:
                m = next((m for r, t, m in zones if r <= (p + q) / 2 <= t), wall)
                g.face([W(0, p), W(L, p), W(L, q), W(0, q)], m)
        k = max(2, round(L / step)); w = L / k; hole = holes.get(s)
        for t in range(1, k):                                                    # piers between the bays
            u = t * w; pz = hole[2] if hole and hole[0] - .5 < u < hole[1] + .5 else zb
            if pz < z1:
                g.face([W(u - P, pz, 0), W(u - P, pz, OUT), W(u - P, top, OUT), W(u - P, top, 0)], 'trim')
                g.face([W(u - P, pz, OUT), W(u + P, pz, OUT), W(u + P, top, OUT), W(u - P, top, OUT)], 'trim')
                g.face([W(u + P, pz, OUT), W(u + P, pz, 0), W(u + P, top, 0), W(u + P, top, OUT)], 'trim')
                pinnacle(g, *W(u, 0, OUT - .5)[:2], top, pin)
        for f in range(math.ceil((zb + .3) / FL), 60):
            zw = f * FL + .85
            if zw + 1.9 > z1 + .2 or blind and zw > z0 + 2:
                break
            for t in range(k):
                u = (t + .5) * w; h = min(.86, w / 2 - P - .3)
                if hole and hole[0] - 1 < u < hole[1] + 1 and zw < hole[2] or f == 0:
                    continue
                g.pane([W(u - h, zw, .07), W(u + h, zw, .07), W(u + h, zw + 1.9, .07), W(u - h, zw + 1.9, .07)], lit, zw / 142)
    for (x, y, ss) in ((x0, y0, 'ws'), (x1, y0, 'se'), (x1, y1, 'en'), (x0, y1, 'nw')):
        if any(s in skip for s in ss):
            continue
        zb = max(z0, min(low.get(s, z0) for s in ss)); r = .72                    # corner posts
        g.box(x - r + .1 * (x == x1), y - r, zb, x + r, y + r - .1 * (y == y0), top + .2, 'trim'); pinnacle(g, x, y, top + .2, pin * 1.1, .6)
    inner = rect(x0 + .5, y0 + .5, x1 - .5, y1 - .5)
    g.loft([[(*p, top) for p in c], [(*p, top) for p in inner], [(*p, z1) for p in inner]], ['trim', 'trim'], None, roof)


def belt(g, x0, y0, x1, y1, z, h=1.0, out=.2):
    g.band(rect(x0, y0, x1, y1), z, z + h, out, 'trim')


def half(g):
    """Everything on the right of the axis."""
    pale = 'trim'
    # link to the middle tower, tower of 24 floors with a crown at each end
    section(g, 19.5, -10.5, 32.6, 7, -2, 66, [(62.5, 68, pale)], skip='ew')
    section(g, 32, -20.5, 45.6, 15.6, -2, 71.5, [(58.4, 60, pale), (69.4, 73, pale)], low={'s': 45, 'n': 45}, holes={'w': (8.6, 26.1, 67)}, pin=3.4)
    for a, b in ((-19.6, -8), (3.4, 14.7)):
        section(g, 33, a, 44.6, b, 71.5, 78.6, [(71, 80, pale)], pin=4.4, step=3.9, lit=.2, blind=True)
    # low wings and corner blocks
    for y0, y1, b0, b1 in ((-50.4, -20.5, -51.8, -31), (15.6, 39.4, 21.8, 42.8)):
        section(g, 33.4, y0, 46.3, y1, -2, 45, [(41, 47, pale)], skip='', low={'n': 71 if y0 < 0 else 0, 's': 71 if y0 > 0 else 0}, pin=2.6)
        section(g, 45.4, b0, 64.9, b1, -2, 52.4, [(-2, 4, pale), (46.4, 55, pale)], low={'w': 46}, pin=4)
        ym = (b0 + b1) / 2 + (-1.5 if y0 < 0 else 1.5)
        section(g, 52.4, ym - 5.6, 63.6, ym + 5.6, 52.4, 57.6, [(50, 60, pale)], pin=3.6, step=3.7, lit=.2)


def tower(g):
    pale = 'trim'; y = -1.8
    section(g, -20, y - 12, 20, y + 12, -2, 85.4, [(64, 66.2, pale), (79.4, 88, pale)], holes={'s': (13.5, 26.5, 101), 'n': (13.5, 26.5, 101)})
    section(g, -15.7, y - 11.5, 15.7, y + 11.5, 85.4, 101, [(94.5, 104, pale)], holes={'s': (9.2, 22.2, 101), 'n': (9.2, 22.2, 101)})
    section(g, -11.3, y - 11, 11.3, y + 11, 101, 113, [(107, 116, pale)], pin=4.2)
    for s in (-1, 1):                                                            # finned bay in the middle of both long sides
        a, b = sorted((y + s * 11.8, y + s * 14.6))
        section(g, -6.5, a, 6.5, b, -2, 101, [(64, 66.2, pale), (94.5, 104, pale)], skip='n' if s < 0 else 's', step=3.25, wall='wall2')
        with g.at(0, y, 0, 0, 1, -s, 1):                                         # its fins go on over the top tier
            for x in (-6.5, -3.25, 0, 3.25, 6.5):
                g.box(x - .45, -11.9, 100, x + .45, -11, 114.6, pale, faces='sewt')
    # lantern
    with g.at(0, y, 0):
        n = 32; r = 7.5
        g.revolve([(r - .5, 112.5), (r - .5, 116.2), (8.0, 116.6), (8.0, 117.5), (r, 117.6)], n, ['wall', 'trim', 'crown', 'trim'])
        g.revolve([(r, 117.6), (r, 121.6), (8.3, 121.9), (8.3, 123.1), (7.7, 123.1), (7.7, 122.6)], n, ['wall', 'trim', 'crown', 'trim', 'trim'], cap1='roof')
        for i in range(16):
            a = TAU * i / 16; Q = lambda t, z, q: (q * math.cos(a + t), q * math.sin(a + t), z)
            g.pane([Q(-.125, 118.1, r + .06), Q(.125, 118.1, r + .06), Q(.125, 121.2, r + .06), Q(-.125, 121.2, r + .06)], .8, .85)
            for t in (-TAU / 32,):
                g.beam(Q(t, 117.6, r + .1), Q(t, 121.7, r + .1), .45, .35, 'trim')
        # lattice spire
        R = lambda z: 3.7 + (1.35 - 3.7) * (z - 122.6) / 14.4
        legs = 10
        for i in range(legs):
            a = TAU * i / legs
            g.tube((R(122.6) * math.cos(a), R(122.6) * math.sin(a), 122.6), (1.35 * math.cos(a), 1.35 * math.sin(a), 137), .26, 4, 'metal', .2)
        for z in (124.6, 127, 129.4, 131.8, 134.2):
            g.polytube([(R(z) * math.cos(TAU * i / legs), R(z) * math.sin(TAU * i / legs), z) for i in range(legs)], .14, 3, 'metal', True)
        g.revolve([(1.2, 131.8), (.75, 137)], 8, 'metal')
        g.revolve([(1.3, 136.8), (1.65, 137), (1.65, 137.8), (.75, 138), (.04, 142)], 12, 'metal', cap0='metal')


def low_parts(g):
    """Terrace, rear block and the round pavilion with the dome."""
    g.prism(rect(-9, -30.2, 11, -15.6), -2, 6, 'trim', 'stone')
    g.prism(rect(-8.4, 8, 25, 57.2), -2, 7.2, 'wall', None); g.cprism(rect(-8.8, 9.4, 25.4, 57.6), 7.2, 8.2, 'trim', 'roof', .15, 'trim')
    for x in (-5, -1, 3, 7, 11, 15, 19, 22.4):
        g.pane([(x + 1.3, 57.27, 1), (x - 1.3, 57.27, 1), (x - 1.3, 57.27, 5.4), (x + 1.3, 57.27, 5.4)], .6, .03)
    cx, cy, r = 1.5, -58.8, 16.2
    # hall: a rectangle that runs into a half round
    a0 = math.asin((-52.5 - cy) / r)
    arc = [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in [-math.pi - a0 + (math.pi + 2 * a0) * i / 28 for i in range(29)]]
    body = [(-17, -30.2), (-17, -52.5)] + arc + [(20, -52.5), (20, -30.2)]
    g.prism(body, -2, 8.4, 'trim', None); g.cprism([(x, y) for x, y in body], 8.4, 9.6, 'crown', 'stone', .2)
    for p, q in zip(arc, arc[1:]):
        dx, dy = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dy); n = (dy / L * .08, -dx / L * .08)
        A = lambda t, z: (p[0] + dx * t + n[0], p[1] + dy * t + n[1], z)
        g.pane([A(.16, .6), A(.84, .6), A(.84, 6.9), A(.16, 6.9)], .7, .03)
    for x, s in ((-17, -1), (20, 1)):
        for y in range(-50, -31, 4):
            q = [(x + s * .08, y - 1.2, .8), (x + s * .08, y + 1.2, .8), (x + s * .08, y + 1.2, 6.8), (x + s * .08, y - 1.2, 6.8)]
            g.pane(q if s > 0 else q[::-1], .6, .03)
        with g.at(x - s * 2.4, -43, 9.6):                                        # stair heads on the roof
            g.cbox(-2.2, -4, 0, 2.2, 4, 3, 'trim', top='roof', bottom=False)
    for x in (-8.5, 1.5, 11.5):
        g.box(x - 2.4, -39, 9.6, x + 2.4, -32, 10.4, 'crown', top='dome', faces='nsewt')
    g.revolve([(r - 3.2, 9.6), (r - 3.2, 11.2), (r - 4, 11.2), (r - 4, 9.9)], 36, 'crown', cx, cy, cap1='stone')
    g.revolve([(6.9, 9.9), (6.9, 11.2), (6.4, 11.2), (5.3, 13.2), (3.2, 14.9), (.05, 16)], 24, ['crown', 'crown', 'dome', 'dome', 'dome'], cx, cy)
    g.box(cx - 3.4, cy - r - 3, 4.6, cx + 3.4, cy - r + .4, 5.2, 'crown')
    for x in (-3, 3):
        g.tube((cx + x, cy - r - 2.6, -2), (cx + x, cy - r - 2.6, 4.6), .28, 8, 'crown')


def build(hi=False):
    g = Geo(3)
    tower(g); half(g)
    with g.at(0, 0, 0, 0, -1, 1, 1):
        half(g)
    low_parts(g)
    return g
