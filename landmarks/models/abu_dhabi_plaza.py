"""Abu Dhabi Plaza (2022): the tallest tower of Central Asia, 310.8 m, and four lower blocks round a shopping podium.

Plans from OpenStreetMap (building parts), roofs from an aerial, heights of the shoulders and of the louvred service floors
solved from a photo with a known camera (see SOURCES-c.md). The front (-Y) looks south, to the park and the light metro.
Signs are left out.
"""
import math
from kit import Geo, TAU, rect

ID = 'abu_dhabi_plaza'
META = dict(name_kk='Абу-Даби Плаза', name_ru='Абу-Даби Плаза', name_en='Abu Dhabi Plaza',
            lat=51.121972, lon=71.427932, rotation_deg=-14.5, height_m=310.8,
            osm_ids=['way/762780007'] + [f'way/{i}' for i in (486561786, 486561787, 486561788, 486561789, 486561790)]
            + [f'way/{i}' for i in range(1373723360, 1373723371)])
HAS_HI = False
SMOOTH = 5
COLOURS = {'glass': ('#8fa7a9', .45, .14, None, 0), 'window_lit': ('#8fa7a9', .45, .14, '#ffd9a0', 1.1), 'frame': ('#a3b5b5', .4, .28, None, 0), 'dark': ('#33393c', .3, .5, None, 0),
           'metal': ('#c3c8c8', .45, .42, None, 0), 'trim': ('#d9d9d3', .1, .6, None, 0), 'wall': ('#a89f90', .05, .7, None, 0), 'stone': ('#cbbfa8', 0, .8, '#ffd9a0', .06),
           'roof': ('#bdb9af', 0, .85, None, 0), 'base': ('#a99a84', 0, .9, None, 0), 'green': ('#4c7a3a', 0, .95, None, 0), 'sky': ('#5d8b98', .4, .15, '#bfe6ef', .35),
           'led': ('#e8ebea', .1, .5, '#e9f4ff', 1.5)}
SHOTS = {
    'front': dict(az=0, el=6, target=(0, 0, 150), dist=620, lens=62, size=(900, 1100)),
    'side': dict(az=90, el=6, target=(0, 0, 150), dist=620, lens=62, size=(900, 1100)),
    'quarter': dict(az=-32, el=24, target=(5, 0, 120), dist=640, lens=62, size=(1000, 1100)),
    'top': dict(size=(900, 900)),
    'night': dict(az=24, el=9, target=(0, 0, 140), dist=640, lens=62, size=(900, 1100), night=True),
    'close': dict(az=8, el=30, target=(5, -40, 15), dist=230, lens=38, size=(1200, 900)),
    'photo': dict(az=170, el=1, target=(15, 0, 150), dist=700, lens=68, size=(900, 1100)),
    'crown': dict(az=160, el=-6, target=(5, 53, 295), dist=130, lens=50, size=(900, 900)),
}
SIDE = {'s': (0, 1), 'e': (1, 2), 'n': (2, 3), 'w': (3, 0)}


def skin(g, a, b, z0, z1, fl=4.05, louv=(), bay=9.2, lit=.2, fins=(), wall=None):
    """Curtain wall from a to b (outside on the right): floors of panes with a pale spandrel, dark joints, bands of louvres,
    a field of vertical metal fins (fins = (u0, u1) in metres). wall = slot of solid cladding with a strip of windows per bay."""
    L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (d[1], -d[0])
    W = lambda u, z, e=0: (a[0] + d[0] * u + n[0] * e, a[1] + d[1] * u + n[1] * e, z)
    q = lambda u0, u1, p, r, m, e=0, uv=None: g.face([W(u0, p, e), W(u1, p, e), W(u1, r, e), W(u0, r, e)], m, uv)

    def bar(u, w, e, p, r, m):
        g.face([W(u - w, p), W(u - w, p, e), W(u - w, r, e), W(u - w, r)], m)
        q(u - w, u + w, p, r, m, e)
        g.face([W(u + w, p, e), W(u + w, p), W(u + w, r), W(u + w, r, e)], m)
    cuts = [z0] + [min(max(z, z0), z1) for lv in sorted(louv) for z in lv] + [z1]
    nb = max(1, round(L / bay)); cols = nb * 2; w = L / cols
    for i in range(len(cuts) - 1):
        p, r = cuts[i], cuts[i + 1]
        if r - p < .3:
            continue
        if i % 2:                                                                # louvres
            q(0, L, p, r, 'dark'); k = max(3, round(L / 1.25))
            for j in range(k):
                q((j + .28) * L / k, (j + .80) * L / k, p + .15, r - .15, 'metal', .12)
            continue
        if wall:
            q(0, L, p, r, wall)
        m = max(1, round((r - p) / fl)); h = (r - p) / m
        for f in range(m):
            za = p + f * h
            if wall:
                for c in range(nb):
                    u = (c + .5) * L / nb; k = min(1.5, L / nb * .3)
                    g.pane([W(u - k, za + .35, .08), W(u + k, za + .35, .08), W(u + k, za + h - .1, .08), W(u - k, za + h - .1, .08)], lit, za / 311)
                continue
            q(0, L, za, za + .6, 'frame'); run = 0
            for c in range(cols + 1):
                on = c < cols and g.rnd.random() < lit
                if on or c == cols:
                    if c > run:
                        q(run * w, c * w, za + .6, za + h, 'glass')
                    if on:
                        q(c * w, (c + 1) * w, za + .6, za + h, 'window_lit', 0, [(g.rnd.random(), za / 311)] * 4)
                    run = c + 1
        if not wall:
            for c in range(1, nb):
                bar(c * L / nb, .13, .16, p, r, 'dark')
    if fins:
        k = max(2, round((fins[1] - fins[0]) / 1.9))
        for j in range(k + 1):
            bar(fins[0] + (fins[1] - fins[0]) * j / k, .3, .55, z0, z1, 'metal')


def block(g, x0, y0, x1, y1, z0, z1, low=None, skip='', fins=None, roof='roof', par=1.2, edge='metal', **kw):
    """Box of a tower: skin on every side (from `low[side]` where a neighbour hides it) and a roof behind a parapet."""
    c = rect(x0, y0, x1, y1); low = low or {}; fins = fins or {}
    for s, (i, j) in SIDE.items():
        if s not in skip and low.get(s, z0) < z1 - .2:
            skin(g, c[i], c[j], low.get(s, z0), z1 - par, fins=fins.get(s, ()), **kw)
    i = rect(x0 + .6, y0 + .6, x1 - .6, y1 - .6); R = lambda p, z: [(*q, z) for q in p]
    for s, (a, b) in SIDE.items():
        z = max(z1 - par, low.get(s, z0))
        if z < z1:
            g.face([(*c[a], z), (*c[b], z), (*c[b], z1), (*c[a], z1)], edge)
    g.loft([R(c, z1), R(i, z1), R(i, z1 - par + .1)], edge, None, roof)


def plant(g, x0, y0, x1, y1, z, h, mat='trim'):
    g.box(x0, y0, z, x1, y1, z + h, mat, top='roof', faces='nsewt')


def tall(g):
    x0, x1 = -13.7, 23.4; lv = ((92, 99), (189, 196), (279.6, 285.6))
    block(g, x0, 25.9, x1, 39.4, -2, 90.5, skip='n', lit=.24)                                         # southern shoulder
    block(g, x0, 66.4, x1, 79.8, -2, 187.5, skip='s', louv=lv[:1], lit=.24)                           # northern shoulder
    c = rect(x0, 39.4, x1, 66.4)
    skin(g, c[0], c[1], 89.5, 299, louv=lv, lit=.24); skin(g, c[2], c[3], 186.4, 299, louv=lv[1:], lit=.24)
    skin(g, c[1], c[2], -2, 299, louv=lv, lit=.2, fins=(4.6, 22.4)); skin(g, c[3], c[0], -2, 299, louv=lv, lit=.2, fins=(4.6, 22.4))
    # crown: two louvred side walls joined by a beam at each end, open to the sky
    g.cap(c, 299, 'dark'); H = 310.8
    for a, b, s in ((x0, x0 + 1.5, -1), (x1 - 1.5, x1, 1)):
        g.box(a, 39.4, 299, b, 66.4, H, 'metal', faces='nst' + ('w' if s < 0 else 'e'))
        g.box(a, 39.4, 299, b, 66.4, H, 'dark', faces='e' if s < 0 else 'w')
        for j in range(14):
            y = 41 + j * 1.8; u = (x0 if s < 0 else x1) + s * .1
            q = [(u, y, 300), (u, y + .9, 300), (u, y + .9, 308.6), (u, y, 308.6)]
            g.face(q if s > 0 else q[::-1], 'dark')
    for a, b in ((39.4, 40.9), (64.9, 66.4)):
        g.box(x0 + 1.5, a, 308.6, x1 - 1.5, b, H, 'metal', faces='nstb')
        g.box(x0 + 1.5, a, 299, x1 - 1.5, b, 299.7, 'led', faces='nst')
    plant(g, -11.6, 42.6, 21.3, 63.2, 299, 8.2, 'dark')


def east(g):
    m = 78.2; lv = ((74, 80),)
    block(g, 57.7, 13.1, m, 79.9, -2, 133.4, louv=(*lv, (125.4, 132)), low={'e': 125.8}, fins={'s': (1.6, 18.9), 'n': (1.6, 18.9)}, lit=.24)
    block(g, m, 13.1, 99.1, 79.9, -2, 126, skip='w', louv=lv, lit=.24)
    block(g, 82.4, 27, 95.6, 71, 124.9, 130.4, louv=((125.4, 129.3),), par=.8)
    plant(g, 61, 20, 72, 62, 132.3, 1.6, 'wall')


def south(g):
    x0, x1 = 35.3, 99.1; a, b, c, d = -85.7, -75.8, -69.2, -59.2
    block(g, x0, a, x1, b, 9.4, 114.5, skip='n', lit=.26); block(g, x0, c, x1, d, -2, 120, skip='s', lit=.26)
    block(g, x0 + .8, b, x1 - .8, c, -2, 135, low={'s': 113.4, 'n': 118.9}, louv=((127.5, 133.8),), lit=.26)
    # two storeys of shops in pale stone under the southern face
    g.box(x0, a, -2, x1, b, 9.4, 'stone', faces='swe')
    for k in range(9):
        u = x0 + 3.55 + k * 7.09
        g.pane([(u - 2.7, a - .08, .3), (u + 2.7, a - .08, .3), (u + 2.7, a - .08, 7.6), (u - 2.7, a - .08, 7.6)], .8, .02)
    g.box(x0 - .3, a - 1.6, 8.3, x1 + .3, a, 9.0, 'trim')
    for x in range(5):
        plant(g, x0 + 4 + x * 12, a + 2, x0 + 13 + x * 12, b - 2, 113.4, 1.3, 'metal')


def hotel(g):
    x0, x1 = -88.4, -57.9
    block(g, x0, 11.7, x1, 79.8, -2, 53, fl=3.5, wall='wall', bay=4.4, lit=.4, edge='wall', low={'s': 0}, louv=((48.6, 51.8),), roof='roof')
    block(g, x0 + .7, -33.2, x1 - .7, 11.7, -2, 42, fl=3.5, wall='wall', bay=4.4, lit=.4, edge='wall', skip='n', roof='roof')
    for z, ya, yb in ((51.9, 17, 75), (40.9, -29, 7)):
        g.box(-79.5, ya, z, -78.6, yb, z + .8, 'wall', faces='nsewt')
        for k in range(4):
            y = ya + 6 + (yb - ya - 14) * k / 3
            plant(g, -69, y, -65, y + 6, z, 2.2, 'dark')


def west(g):
    """Residential block at the south-west corner."""
    x0, x1, y0, y1 = -88.3, -23.9, -85.8, -55
    block(g, x0, y0, x1, y1, 7.6, 49.5, fl=3.4, lit=.42, bay=8)
    block(g, x0 + 2.4, y0 + 2.4, x1 - 2.4, y1 - 2.4, 48.4, 55, louv=((48.5, 54),), par=1)
    plant(g, -72, -76, -40, -65, 54, 3.2, 'trim')
    g.box(x0, y0, -2, x1, y1, 7.6, 'stone', faces='swen')
    for k in range(9):
        u = x0 + 3.6 + k * 7.15
        g.pane([(u - 2.7, y0 - .08, .3), (u + 2.7, y0 - .08, .3), (u + 2.7, y0 - .08, 6.6), (u - 2.7, y0 - .08, 6.6)], .8, .02)
    g.box(x0 - .3, y0 - 1.6, 6.9, x1, y0, 7.5, 'trim')


def skylight(g, x0, y0, x1, y1, z, h=1.6, step=4.5):
    """Low glass lid with a grid of bars."""
    g.box(x0, y0, z, x1, y1, z + h, 'metal', top='sky', faces='nsewt')
    for a, b, hz in ((x0, x1, 1), (y0, y1, 0)):
        k = max(2, round((b - a) / step))
        for i in range(k + 1):
            u = a + (b - a) * i / k
            r = (u - .14, y0, u + .14, y1) if hz else (x0, u - .14, x1, u + .14)
            g.box(r[0], r[1], z + h, r[2], r[3], z + h + (.35 if hz else .22), 'trim', faces='nsewt')


def podium(g):
    H = 15
    out = [(-58, 79.8), (-58, -32.9), (-88.3, -33.4), (-88.3, -54.9), (-23.9, -54.9), (-23.9, -60), (35.3, -60), (35.3, -59.3), (99.1, -59.2), (99.1, 13.0), (57.7, 13.0), (57.7, 79.9), (23.4, 79.8),
           (23.4, 25.9), (-13.7, 25.9), (-13.7, 79.8)]
    g.prism(out, -2, H, 'stone', 'base')
    def wall(a, b, z0, z1, w=5.2, fill=.78, lit=.6):
        L = math.dist(a, b); k = max(1, round(L / w)); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        P = lambda u, z: (a[0] + d[0] * u + d[1] * .08, a[1] + d[1] * u - d[0] * .08, z)
        for i in range(k):
            u, v = (i + .5 - fill / 2) * L / k, (i + .5 + fill / 2) * L / k
            g.pane([P(u, z0), P(v, z0), P(v, z1), P(u, z1)], lit, .03)
    for z0, z1 in ((.4, 6.4), (8.2, 13.6)):
        for a, b in (((99.1, -59.2), (99.1, 13)), ((-88.3, -33.4), (-88.3, -54.9)), ((-14, 79.8), (-57, 79.8)), ((57.6, 79.9), (23.5, 79.8))):
            wall(a, b, z0, z1)
    wall((-22, -60), (34, -60), 10.6, 14.2, fill=.94)
    # oval terrace over the main entrance: curved glass front, ring, lawn
    cx, cy, rx, ry, T = 5.7, -66.5, 29.2, 22.1, 10
    E = lambda t, k=0: (cx + (rx + k) * math.cos(t), cy + (ry + k) * math.sin(t))
    lim = math.asin((-60.2 - cy) / ry); n = 40
    ts = [-math.pi - lim + (math.pi + 2 * lim) * i / n for i in range(n + 1)]
    arc = [E(t) for t in ts]
    g.prism(arc, -2, T, 'glass', 'base')
    for t0, t1 in zip(ts, ts[1:]):
        p, q = E(t0, .07), E(t1, .07); e = .06
        mid = lambda k: (p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k)
        for a, b in ((.2, 4.6), (5.1, 9.3)):
            g.pane([(*mid(e), a), (*mid(1 - e), a), (*mid(1 - e), b), (*mid(e), b)], .75, .02)
    full = [TAU * i / 72 for i in range(72)]
    ring = lambda k, z: [(*E(t, k), z(t) if callable(z) else z) for t in full]
    up = lambda base: lambda t: base + 8 * max(0, math.sin(t)) ** .45                                 # the ring climbs over the roof at the back
    g.loft([ring(-1.1, up(T + .1)), ring(.5, up(T + .1)), ring(.5, up(T + 2.7)), ring(-1.1, up(T + 2.7)), ring(-1.1, up(T + .1))], ['trim', 'led', 'trim', 'trim'])
    g.box(-16, -85.2 + 3.4, T, 27, -73.5, T + .3, 'green', faces='nsewt')
    g.box(-19, -71.6, T, 30, -70.6, T + 1.2, 'trim', faces='nsewt')
    plant(g, -14, -66, 22, -61.5, T, 3.4)
    for x in (-23.9, 35.3):                                                      # corner infill to the neighbours
        s = 1 if x < 0 else -1; a, b = sorted((x, x + s * 5))
        g.box(a, -84.5, -2, b, -60, 7, 'stone', top='base', faces='nsewt')
    # roof garden, lids, plant rooms (from the aerial)
    plant(g, -56, 60, -29, 77.5, H, 4.2); plant(g, -54.5, 44, -38, 55, H, 5)
    plant(g, -43, -7, -12, 1, H, 3); plant(g, -20.5, -38, -9, -7, H, 4)
    plant(g, -22, -57.6, 20, -43, H, 2.4); plant(g, 21, -36, 33, -20, H, 3.6); plant(g, 60, -54, 92, -46, H, 2.6)
    g.box(-57, 24.6, H, -14.2, 28.6, H + 3.2, 'metal', top='sky', faces='nsewt')
    skylight(g, -13.5, 3, 24, 22.5, H, 2.2); skylight(g, 36, -14, 92, 0, H); skylight(g, 27.5, 30, 53.5, 72, H, 1.2, 6.5); skylight(g, -51, -31, -42, -18, H, 3, 4.5)
    g.box(-36, -38.5, H, -22, -9, H + .4, 'green', faces='nsewt')
    for k in range(9):
        y = -36.5 + k * 3.2
        g.box(-35, y, H + 2.6, -23, y + .5, H + 3.1, 'trim')
        for x in (-34.6, -23.6):
            g.box(x, y, H + .4, x + .4, y + .5, H + 2.6, 'trim', faces='nsew')
    for x0, y0, x1, y1 in ((-54, 34, -34, 41), (38, -40, 90, -28)):
        g.box(x0, y0, H, x1, y1, H + .35, 'green', faces='nsewt')


def build(hi=False):
    g = Geo(5)
    podium(g); tall(g); east(g); south(g); hotel(g); west(g)
    return g
