"""Nur Alem, the Kazakhstan pavilion of EXPO-2017 (Adrian Smith + Gordon Gill, 2017): a glass sphere of 80 m with a wind scoop
cut north to south through its top, two turbines in it, on a podium of flared blue glass under a pale metal canopy.

Plan from OpenStreetMap, diameter published, heights measured from photographs (see SOURCES-a.md). Front (-Y): the southern
mouth of the scoop.
"""
import math
from kit import Geo, TAU

ID = 'nur_alem'
META = dict(name_kk='Нұр Әлем', name_ru='Нур Алем', name_en='Nur Alem', lat=51.089315, lon=71.416156, rotation_deg=347.0, height_m=88.0,
            osm_ids=['way/454857501', 'way/1461813334', 'way/1461813335', 'way/1461813336'])
HAS_HI = False
SMOOTH = 25
COLOURS = {'glass': ('#1f525c', .62, .12, '#1c8fa8', .34), 'glass2': ('#235962', .62, .13, '#1f9ab0', .40), 'glass3': ('#1b4954', .62, .12, '#1a7c9c', .30), 'window_lit': ('#2c6a70', .5, .14, '#8fdcd8', .62),
           'seam': ('#12262b', .3, .4, '#0f4a5c', .15), 'pv': ('#a9adbb', .35, .32, '#7fd0ff', .30), 'metal': ('#c4c8cb', .45, .36, '#bfe6ff', .22), 'trim': ('#b9bdc0', .25, .5, '#9fdcff', .35),
           'white': ('#e6e8e8', .1, .4, '#dff2ff', .45), 'dark': ('#24282b', .3, .5, None, 0), 'blue': ('#1c4070', .55, .13, '#3d86e0', .36), 'blue2': ('#224b80', .55, .13, '#4a90e8', .43),
           'lobby': ('#3a3f40', .2, .2, '#ffdca6', 1.0), 'stone': ('#cacdcf', .42, .38, '#bfe6ff', .19), 'soffit': ('#c2c0ba', .1, .6, '#ffe8c4', .32), 'concrete': ('#b0aea9', 0, .85, None, 0), 'beacon': ('#c84a3c', 0, .5, '#ff3020', 5.0)}
SHOTS = {
    'front': dict(az=0, el=0, z=1.7, target=(0, 0, 40), dist=235, lens=48, shift=True, size=(1150, 860)),
    'side': dict(az=77, el=0, z=1.7, target=(0, 0, 40), dist=235, lens=48, shift=True, size=(1150, 860)),
    'quarter': dict(az=34, el=24, target=(0, -4, 36), dist=250, lens=48, size=(1150, 860)),
    'top': dict(size=(900, 900)),
    'night': dict(az=-28, el=10, target=(0, 0, 40), dist=235, lens=46, size=(1150, 860), night=True),
    'close': dict(az=8, el=30, target=(0, -10, 74), dist=85, lens=42, size=(1150, 860)),
}

R, ZC = 40.0, 45.0                              # sphere: radius published, height of the centre measured
YB, RS = 7.0, 38.3                              # half width of the bridge over the scoop, radius of its underside
KX = .053                                       # curve of the scoop across
zf = lambda y: 74 - 12 * (y / 36) ** 2          # floor of the scoop on the axis
# podium on the ground, south crescent (OSM way/1461813335), and outer edge of the canopy (way/1461813336)
PODIUM = [(-36.5, -14.8), (-42.7, -26.3), (-43.2, -29.5), (-40.4, -34.3), (-36.7, -38.6), (-33.1, -42), (-28.6, -45), (-23.7, -47.7), (-18.8, -49.9), (-13, -51.6), (-7.4, -52.6), (-1.9, -53.3), (3.6, -53.1),
          (9.9, -52.2), (15.3, -50.7), (20.5, -48.9), (25, -46.9), (30.4, -43.9), (34.6, -40.4), (38.6, -36.7), (41.8, -32.3), (45.2, -27.4), (47.8, -22.1), (50.2, -16.7), (51.8, -11.2), (52.8, -5.9),
          (53.3, .4), (53.3, 5.5), (52.8, 11), (51.2, 16.7), (49.4, 22), (46.8, 27), (42.1, 28), (29.8, 25.3)]
CANOPY = [(-43.2, -29.5), (-45.6, -34.5), (-48.7, -39.4), (-51.7, -43.1), (-55.9, -47.9), (-60.2, -51.7), (-64.5, -55.2), (-72.4, -59.7), (-68, -58), (-63.3, -57.2), (-56.9, -57.4), (-51.1, -58.2), (-44.6, -60.3),
          (-38.4, -63.8), (-32.2, -67.6), (-26.4, -73.2), (-21.9, -78.3), (-17.6, -75.4), (-12.8, -73), (-7.5, -71.4), (-1.8, -70.8), (4.4, -71.9), (10.4, -74.3), (15, -77.1), (19, -80.7), (21.7, -76.7), (25.2, -72.2),
          (29.4, -68), (34.3, -64.5), (40.8, -60.1), (47.5, -56.8), (54.6, -54.4), (60.2, -52.9), (65.8, -52.7), (64.7, -47.7), (64.3, -42.7), (64.8, -37.7), (66.2, -33.1), (69, -28.4), (72.4, -24.9), (76.3, -22),
          (80.4, -19.7), (74.6, -14.9), (71.3, -10.3), (69.2, -5.7), (67.9, -1.8), (67.2, 2.5), (66.9, 6.9), (67.1, 12.6), (67.8, 16.9), (69.1, 20.7), (71.1, 24), (73.2, 26.4), (79.5, 31.2), (63.7, 25.1),
          (59.1, 24.6), (54.2, 24.8), (45.2, 27.8)]


def half_width(y, r=R):
    """Where the scoop meets a sphere of radius r, at this y (0 past its end)."""
    f = lambda x: x * x + y * y + (zf(y) + KX * x * x - ZC) ** 2 - r * r
    if f(0) >= 0:
        return 0.0
    a, b = 0.0, 30.0
    for _ in range(40):
        m = (a + b) / 2; a, b = (m, b) if f(m) < 0 else (a, m)
    return a


def clip(poly, f):
    """Part of a polygon where f <= 0."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        a, b = f(p), f(q)
        if a <= 0:
            out.append(p)
        if (a < 0 < b) or (b < 0 < a):
            t = a / (a - b); out.append(tuple(p[i] + (q[i] - p[i]) * t for i in range(3)))
    clean = []
    for p in out:
        if not clean or math.dist(p, clean[-1]) > .02:
            clean.append(p)
    if len(clean) > 1 and math.dist(clean[0], clean[-1]) <= .02:
        clean.pop()
    return clean if len(clean) > 2 else None


def sphere(g):
    n, m = 72, 32; w = .04; lo = -math.asin((ZC - 12.5) / R)
    def pt(i, fi, j, fj):
        b = lo + (math.pi / 2 - lo) * (j + fj) / m; a = TAU * (i + fi) / n + .22 * b                  # the seams lean a little
        return R * math.cos(b) * math.cos(a), R * math.cos(b) * math.sin(a), ZC + R * math.sin(b)
    F = lambda p: p[2] - zf(p[1]) - KX * p[0] ** 2
    for j in range(m):
        for i in range(n):
            r = g.rnd.random(); low = j < 9
            mat = 'window_lit' if r < (.045 if j < 21 else .015) else ('glass3' if low else 'glass2') if r < .45 else 'glass' if r < .9 else 'glass3'
            t = .055
            for fi, fk, fj, fl, mm in ((w, 1, t, 1, mat), (0, w, 0, 1, 'seam'), (w, 1, 0, t, 'seam')):
                q = [pt(i, fi, j, fj), pt(i, fk, j, fj), pt(i, fk, j, fl), pt(i, fi, j, fl)]
                if j == m - 1 and fl == 1:
                    q = q[:3]                                                                         # the pole
                if max(p[2] for p in q) < 60:
                    g.face(q, mm); continue
                for part in (clip(q, lambda p: p[1] + YB), clip(q, lambda p: YB - p[1])):
                    part = part and clip(part, F)
                    if part:
                        g.face(part, mm)
                c = clip(q, lambda p: p[1] - YB); c = c and clip(c, lambda p: -YB - p[1])
                if c:
                    g.face(c, mm)


def scoop(g):
    a, b = 30.0, 40.0
    for _ in range(40):
        c = (a + b) / 2; a, b = (c, b) if half_width(c) > 0 else (a, c)
    ym = a - .001; c = 10
    row = lambda y: [(half_width(y) * (-1 + 2 * i / c), y, zf(y) + KX * (half_width(y) * (-1 + 2 * i / c)) ** 2) for i in range(c + 1)]
    ys, ms = [-ym], []
    k = 11; d = (ym - 14) / k                                                                         # rows of panels at both mouths, thin joints between them
    for i in range(k):
        ys += [-ym + d * (i + .88), -ym + d * (i + 1)]; ms += ['pv', 'dark']
    ys += [-YB, 0]; ms += ['trim', 'trim']
    ys, ms = ys + [-y for y in ys[-2::-1]], ms + ms[::-1]
    g.loft([row(y) for y in ys], ms, closed=False)
    # rim along the cut
    for s in (-1, 1):
        t = [YB + (ym - YB) * math.sin(math.pi / 2 * i / 14) for i in range(15)]
        pts = [(-half_width(y), s * y, zf(y) + KX * half_width(y) ** 2) for y in t]; pts += [(-x, y, z) for x, y, z in pts[-2::-1]]
        g.polytube(pts, .42, 6, 'metal')
    # bridge: underside and edges
    e = 12
    def arc(y, r):
        x = half_width(y, r); return [(x * (-1 + 2 * i / e), y, ZC + math.sqrt(r * r - y * y - (x * (-1 + 2 * i / e)) ** 2)) for i in range(e + 1)]
    A = [arc(y, RS) for y in (-YB, 0, YB)]
    for p, q in zip(A, A[1:]):
        for i in range(e):
            g.face([p[i], q[i], q[i + 1], p[i + 1]], 'soffit')
    for y, s in ((-YB, 1), (YB, -1)):
        o, i_ = arc(y, R + .06), arc(y, RS)
        for i in range(e):
            f = [i_[i], i_[i + 1], o[i + 1], o[i]]; g.face(f if s > 0 else f[::-1], 'white')
    # turbines on the axis of the bridge
    g.tube((0, 0, zf(0) - .2), (0, 0, ZC + RS + .1), .38, 10, 'white')
    for x in (-6.2, 6.2):
        z = 79.5; top = ZC + math.sqrt(RS ** 2 - x * x)
        g.tube((x, .5, zf(0) + KX * x * x - .3), (x, .5, top + .1), .2, 8, 'white'); g.tube((x, -.95, z), (x, .8, z), .34, 10, 'white', caps=True)
        for q in range(3):
            a = TAU * q / 3 + (.5 if x > 0 else .2); d, p = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
            P = lambda r, s, y: (x + d[0] * r + p[0] * s, y, z + d[1] * r + p[1] * s)
            g.loft([[P(r, -s, -.62), P(r, 0, -.62 - h), P(r, s, -.62), P(r, 0, -.62 + h)] for r, s, h in ((.2, .2, .15), (.9, .36, .1), (2.85, .1, .04))], 'white', cap1='white')
    # masts on the top
    for i in range(7):
        x = -9 + 3 * i; z = ZC + math.sqrt(R * R - x * x)
        g.tube((x, 0, z - .3), (x, 0, z + 2.5), .13, 6, 'white'); g.box(x - .75, -.12, z + 2.3, x + .75, .12, z + 2.55, 'white')
        g.tube((x, 0, z + 2.5), (x, 0, z + 3.0), .07, 5, 'beacon' if i in (0, 3, 6) else 'white', caps=True)


def walk(poly, step):
    """Points every step along a closed polygon, as a function of the distance."""
    L = [0]
    for p, q in zip(poly, poly[1:] + poly[:1]):
        L.append(L[-1] + math.dist(p, q))
    def at(s):
        s %= L[-1]; i = max(k for k in range(len(poly)) if L[k] <= s); p, q = poly[i], poly[(i + 1) % len(poly)]; t = (s - L[i]) / (L[i + 1] - L[i])
        return p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
    return at, L[-1], round(L[-1] / step)


def podium(g):
    a0, a1 = math.radians(44), math.radians(201)
    base = PODIUM + [(34 * math.cos(a0 + (a1 - a0) * i / 24), 34 * math.sin(a0 + (a1 - a0) * i / 24)) for i in range(25)]
    at, L, n = walk(base, 2.6); H = 12.4
    def pt(s, z):
        x, y = at(s + 3.0 * z / H); r = math.hypot(x, y); d = 8.5 * min(1, max(0, (r - 36) / 12)) * (1 - (1 - z / H) ** 1.5); k = (r - d) / r         # flared at the foot
        return x * k, y * k, z
    zs = [-2, .35, .47, 4.3, 4.42, 8.3, 8.42, H]; w = .05
    for i in range(n):
        s0, s1, s2 = L * i / n, L * (i + w) / n, L * (i + 1) / n
        x, y = at(s1); door = -42 < math.degrees(math.atan2(y, x)) < -29 or -103 < math.degrees(math.atan2(y, x)) < -92
        for k in range(len(zs) - 1):
            a, b = zs[k], zs[k + 1]; r = g.rnd.random()
            m = 'concrete' if k == 0 else 'dark' if k % 2 else ('lobby' if door and k < 6 else 'blue2' if r < .3 else 'blue')
            g.face([pt(s1, a), pt(s2, a), pt(s2, b), pt(s1, b)], m); g.face([pt(s0, a), pt(s1, a), pt(s1, b), pt(s0, b)], 'concrete' if k == 0 else 'dark')


def canopy(g):
    a0, a1 = math.radians(36), math.radians(211)
    raw = CANOPY + [(37 * math.cos(a0 + (a1 - a0) * i / 30), 37 * math.sin(a0 + (a1 - a0) * i / 30)) for i in range(31)]
    out, last = [], None
    ang0 = math.atan2(raw[0][1], raw[0][0])
    for p in raw:                                                                                     # keep the points in order round the centre
        a = (math.atan2(p[1], p[0]) - ang0) % TAU
        if last is None or a > last + 1e-3:
            out.append(p); last = a
    ring = lambda f, z: [(*f(x, y), z(math.hypot(x, y))) for x, y in out]
    to = lambda r: (lambda x, y: (x * r / math.hypot(x, y), y * r / math.hypot(x, y)))
    inn = lambda d: (lambda x, y: (x * (1 - d / math.hypot(x, y)), y * (1 - d / math.hypot(x, y))))
    mid = lambda x, y: (lambda r: (x * r / math.hypot(x, y), y * r / math.hypot(x, y)))(24.5 + (math.hypot(x, y) - 24.5) * .5)
    z0 = lambda r: 12.0
    k = len(out); tone = ['stone' if i % 2 else 'metal' for i in range(k)]
    g.loft([ring(to(24.5), lambda r: 12.4), ring(mid, lambda r: 12.3), ring(inn(.7), z0), ring(lambda x, y: (x, y), lambda r: 12.5), ring(lambda x, y: (x, y), lambda r: 13.3), ring(inn(.5), lambda r: 13.6),
            ring(mid, lambda r: 14.5), ring(to(25.0), lambda r: 14.8)], ['soffit', 'soffit', 'metal', 'white', 'metal', tone, tone])
    # slender columns under the arms
    rad = [math.hypot(*p) for p in out]
    for i, r in enumerate(rad):
        if r > 70 and r >= max(rad[i - 1], rad[(i + 1) % k]):                                         # a pair at every tip
            for d in (3.5, 14):
                x, y = (v * (1 - d / r) for v in out[i]); g.tube((x, y, -.5), (x, y, 12.15), .3, 8, 'white')
        elif r < 70 and r > 60 and r <= min(rad[i - 1], rad[(i + 1) % k]):                            # one in every bay
            x, y = (v * (1 - 2 / r) for v in out[i]); g.tube((x, y, -.5), (x, y, 12.15), .3, 8, 'white')


def build(hi=False):
    g = Geo(9)
    sphere(g); scoop(g); podium(g); canopy(g)
    return g
