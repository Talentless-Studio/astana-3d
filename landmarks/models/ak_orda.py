"""Ak Orda, the presidential palace (2004): two stone wings, a round colonnade, a blue dome with golden ribs and a spire.

Front (-Y) = west-south-west, towards Baiterek; +Y = the river. Plan from OpenStreetMap made symmetric (both wings are equal on
the photos); levels measured on two frontal photos and tied to the official 86 m (see SOURCES-b.md). z = 0 is the paving.
"""
import math
from kit import Geo, TAU, ngon, offset, rect

ID = 'ak_orda'
META = dict(name_kk='Ақорда', name_ru='Акорда', name_en='Ak Orda Presidential Palace', lat=51.1258002, lon=71.4463838, rotation_deg=256.25, height_m=86,
            osm_ids=['way/166198046', 'relation/19117252', 'relation/19117253', 'way/1385550966', 'way/1458078028', 'way/1458078029'])
WARM = '#ffdcae'
COLOURS = {
    'wall': ('#dcd7ca', 0, .72, WARM, .16), 'wall2': ('#cfc8b9', 0, .78, WARM, .08), 'trim': ('#ebe7dc', 0, .62, WARM, .42), 'floodlit': ('#e4dfd2', 0, .66, WARM, .62),
    'led': ('#efebe1', 0, .60, WARM, 1.25), 'base': '#b39a8c', 'stone': '#a98f82', 'roof': '#b7b6b2', 'metal': ('#c3c6c8', .35, .45, '#dfe8ff', .10),
    'glass': '#3d617c', 'window_lit': ('#46657c', .1, .22, '#ffd08a', 1.3), 'frame': '#c9ced0', 'blue': ('#2a72b8', .15, .34, '#7cc4ff', .20), 'blue2': ('#2467ae', .15, .34, '#7cc4ff', .12),
    'gold': ('#d2a032', .75, .30, '#ffc24a', .62), 'door': '#6b3f22', 'flag': ('#1fa6c4', 0, .7, '#1fa6c4', .25), 'crown': ('#a8763a', .5, .42, '#ffb050', .35)}
SMOOTH = 34
HAS_HI = False
SHOTS = {
    'front': dict(az=0, dist=330, lens=100, target=(0, 0, 42), z=5, shift=True),
    'side': dict(az=62, el=7, target=(0, 4, 38)),
    'quarter': dict(az=-36, el=18, target=(0, 2, 36)),
    'top': dict(az=180, el=38, target=(0, 4, 30)),
    'night': dict(az=0, dist=330, lens=100, target=(0, 0, 42), z=5, shift=True, night=True),
    'close': dict(az=38, el=2, dist=95, lens=36, target=(8, -18, 20), z=2)}

PL, F1, F1T, F2, F2T, F3, F3T, PAR, TOP = 2.2, 12.8, 14.0, 25.2, 26.4, 30.1, 31.8, 35.1, 38.7
W, WI, YF, YB, CF, CB = 51.4, 26.5, -24.5, 36.5, -16.4, 25.2    # wings: outer, inner, front, back; centre: front, back
RB, CY = 15.9, -15.1                                             # the round bow
BODY = 39.5


def frame(a, b):
    """Context arguments of a wall from a to b: local x along it, -y outwards."""
    return dict(x=a[0], y=a[1], rot=math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))), math.dist(a, b)


def pier(g, a, b, u0, u1, z0, z1):
    """Rusticated corner: raised courses with grooves between them."""
    k, L = frame(a, b); n = max(1, round((z1 - z0) / 1.5)); h = (z1 - z0) / n
    with g.at(**k):
        for i in range(n):
            p, q = z0 + i * h + .07, z0 + (i + 1) * h - .07
            R = lambda d, i, zz: [(u0 + i, -d, zz), (u1 - i, -d, zz)]
            f = lambda A, B: g.face([A[0], A[1], B[1], B[0]], 'wall')
            f(R(0, 0, p), R(.2, 0, p + .1)); f(R(.2, 0, p + .1), R(.2, 0, q - .1)); f(R(.2, 0, q - .1), R(0, 0, q))
            for u, s in ((u0, 1), (u1, -1)):
                e = [(u, 0, p), (u, 0, q), (u, -.2, q - .1), (u, -.2, p + .1)]
                g.face(e[::-1] if s < 0 else e, 'wall')


def pilaster(g, u, w, z0, z1, d=.35, mat='trim'):
    g.box(u - w / 2, -d, z0, u + w / 2, .1, z1, mat, faces='sew')
    g.box(u - w / 2 - .14, -d - .16, z1 - .75, u + w / 2 + .14, .1, z1 - .3, mat, faces='sewtb')


def wing_wall(g, a, b, n, corner=(4.4, 4.4)):
    """Wing: rusticated corners, n bays of tall windows, two storeys above the belt, the attic row."""
    k, L = frame(a, b); c0, c1 = corner; p = (L - c0 - c1) / n
    cs = [c0 + p * (i + .5) for i in range(n)]; cols = [(c - .98, c + .98) for c in cs]
    g.facade(a, b, 0, PL, [], [], 'base')
    g.facade(a, b, PL, F1, cols, [(3.0, 12.0)], 'wall', .45, .22, frame='frame')
    g.facade(a, b, F1T, F2, cols, [(14.9, 18.0), (20.6, 23.7)], 'wall', .45, .22)
    m = max(2, round((L - 2) / 3.4)); q = (L - 2) / m; at = [1 + q * (i + .5) for i in range(m)]
    g.facade(a, b, F2T, F3, [(c - 1, c + 1) for c in at], [(27.0, 29.6)], 'floodlit', .35, .2)
    for u0, u1 in ((0, c0 - .35), (L - c1 + .35, L)):
        if u1 - u0 > 1:
            pier(g, a, b, u0, u1, PL, F1); pier(g, a, b, u0, u1, F1T, F2)
    with g.at(**k):
        for i in range(n + 1):
            u = c0 + p * i; w = min(.95, p - 2.2)
            pilaster(g, u, w, PL, F1); pilaster(g, u, w, F1T, F2)
        for c in cs:
            g.box(c - .98, -.08, 18.35, c + .98, 0, 20.25, 'floodlit', faces='sewtb')
            g.box(c - .98, .2, 7.2, c + .98, .45, 7.7, 'frame', faces='stb')
        for i in range(m + 1):
            u = 1 + q * i; g.box(u - .32, -.28, F2T, u + .32, 0, F3, 'trim', faces='sew')


def glass_wall(g, a, b, n, edge=.6, door=False):
    """Recessed centre: two storeys of tall glazing between giant pilasters, attic row above."""
    k, L = frame(a, b); p = (L - 2 * edge) / n; cs = [edge + p * (i + .5) for i in range(n)]; h = p / 2 - .62
    g.facade(a, b, 0, PL, [], [], 'base')
    g.facade(a, b, PL, F2, [(c - h, c + h) for c in cs], [(2.8, 12.6), (13.9, 24.6)], 'wall', .6, .25, mull=1)
    g.facade(a, b, F2T, F3, [(c - 1, c + 1) for c in cs], [(27.0, 29.6)], 'floodlit', .35, .2)
    with g.at(**k):
        for i in range(n + 1):
            pilaster(g, edge + p * i, 1.15, PL, F2, .5, 'floodlit')
            g.box(edge + p * i - .32, -.28, F2T, edge + p * i + .32, 0, F3, 'trim', faces='sew')
        for c in cs:
            for z in (5.3, 7.8, 10.2, 16.6, 19.3, 22):
                g.box(c - h, .45, z, c + h, .6, z + .16, 'frame', faces='stb')
        if door:
            g.box(L / 2 - 2.1, -.7, 0, L / 2 + 2.1, .3, 7.4, 'trim', faces='sewt'); g.box(L / 2 - 1.4, -.8, 0, L / 2 + 1.4, -.6, 6.2, 'door', faces='sewt')


def lozenge(g, u, z, w, h, d=.1, mat='trim'):
    c = [(u - w, -.02, z), (u, -.02, z - h), (u + w, -.02, z), (u, -.02, z + h)]
    for i in range(4):
        g.face([c[i], c[(i + 1) % 4], (u, -d, z)], mat)


def top_wall(g, a, b, n, lit=.2):
    """Set-back top storey over the centre: a strip of windows and a row of lozenges."""
    k, L = frame(a, b); p = L / n; cs = [p * (i + .5) for i in range(n)]
    g.facade(a, b, F3, TOP, [(c - p / 2 + .22, c + p / 2 - .22) for c in cs], [(33.2, 35.2)], 'wall', .3, lit)
    with g.at(**k):
        for i in range(max(1, n // 2)):
            lozenge(g, L / max(1, n // 2) * (i + .5), 36.6, 1.05, .42)


def balustrade(g, a, b):
    k, L = frame(a, b); n = max(1, round(L / 8)); p = L / n
    with g.at(**k):
        g.box(0, -.25, F3T, L, .25, 32.6, 'trim', faces='snt'); g.box(0, -.32, 34.7, L, .32, PAR, 'floodlit', faces='sntb')
        for i in range(n + 1):
            u = min(max(p * i, .6), L - .6); g.box(u - .6, -.36, 32.6, u + .6, .36, 34.7, 'trim', faces='snew')
        for i in range(n):
            m = 5
            for j in range(m):
                u = p * i + .6 + (p - 1.2) * (j + .5) / m; g.box(u - .16, -.16, 32.6, u + .16, .16, 34.7, 'trim', faces='snew')


def cornice(g, poly, z0, z1, out, line=False):
    h = z1 - z0
    g.band(poly, z0, z0 + h * .45, out * .45, 'floodlit', .08); g.band(poly, z0 + h * .45, z1, out, 'led' if line else 'floodlit', .15, bottom='trim')


def arc(r, a0, a1, n, z):
    """Points round the bow; angles in degrees from its front, going counter-clockwise from above."""
    return [(r * math.sin(math.radians(a0 + (a1 - a0) * i / n)), CY - r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), z) for i in range(n + 1)]


def bow(g):
    A, N = 86, 28
    def skin(prof, mats, a=A, n=N):
        g.loft([arc(r, -a, a, n, z) for r, z in prof], mats, closed=False)
    # steps, floor, glass wall behind the columns with its balcony
    skin([(20.2, -2), (20.2, .4), (19.5, .4), (19.5, .8), (18.8, .8), (18.8, 1.2), (18.1, 1.2), (18.1, 1.6), (17.4, 1.6), (17.4, PL), (11.0, PL)], ['stone', 'stone'] * 5, 74)
    for s in (-1, 1):                                             # planters close the flight of steps
        with g.at(0, CY, 0, s * 77.5):
            g.box(-1.5, -20.6, -2, 1.5, -15.6, 2.9, 'base', top='stone', faces='snewt')
    R, n = 11.6, 16
    for z0, z1 in ((PL, 12.4), (14.3, 24.6)):
        lo, hi = arc(R, -A, A, n, z0), arc(R, -A, A, n, z1)
        for i in range(n):
            g.pane([lo[i], lo[i + 1], hi[i + 1], hi[i]], .3, .5)
        for i in range(n + 1):
            
            with g.at(0, CY, 0, -A + 2 * A * i / n):
                g.box(-.09, -R - .12, z0, .09, -R + .1, z1, 'frame', faces='sew')
        for z in [z0 + 2.5 * j for j in range(1, int((z1 - z0) / 2.5) + 1)]:
            g.loft([arc(r, -A, A, n, q) for r, q in ((R + .13, z), (R + .13, z + .15))], 'frame', closed=False)
    skin([(R, 12.4), (12.6, 12.4), (13.3, 13.2), (13.3, 14.5), (13.0, 14.5), (13.0, 14.3), (R, 14.3)], ['trim', 'trim', 'floodlit', 'trim', 'trim', 'stone'], n=16)
    g.box(-2.6, CY - 12.7, PL, 2.6, CY - 11, 9.6, 'trim', faces='sewt')                                     # the entrance
    pts = [(-1.6, PL)] + [(1.6, PL), (1.6, 6.4)] + [(1.6 * math.cos(math.radians(t)), 6.4 + 1.6 * math.sin(math.radians(t))) for t in (30, 60, 90, 120, 150)] + [(-1.6, 6.4)]
    g.face([(x, CY - 12.78, z) for x, z in pts], 'door')
    # the giant order: eight columns
    for i in range(8):
        t = math.radians(-73.5 + 21 * i); x, y = 14.7 * math.sin(t), CY - 14.7 * math.cos(t)
        g.box(x - 1.3, y - 1.3, PL, x + 1.3, y + 1.3, PL + .5, 'trim', faces='snewt')
        g.revolve([(1.22, PL + .5), (1.22, PL + .9), (.98, PL + 1.2), (.98, 9), (.86, 22.6), (.98, 22.7), (.98, 23.0), (.88, 23.1), (1.3, 24.1), (1.3, F2 - .5)], 12, 'floodlit', x, y)
    # entablature, ring of small windows, cornice, drum storey with the ribbon window
    skin([(R, 24.6), (13.6, 24.6), (13.6, F2 - .5), (16.0, F2 - .5), (16.0, F2 + .2), (16.7, F2 + .5), (16.7, F2T - .05), (15.7, F2T - .05)], ['trim', 'trim', 'soffit', 'floodlit', 'trim', 'floodlit', 'trim'])
    n = 21; w = 2 * A / n
    pr, qr = F2T - .05, F3 + .05
    for i in range(n):
        a = -A + w * i; b = a + w; c, d = a + w * .24, b - w * .24; P = lambda r, t, z: (r * math.sin(math.radians(t)), CY - r * math.cos(math.radians(t)), z)
        Q = lambda r, t0, t1, z0, z1, m: g.face([P(r, t0, z0), P(r, t1, z0), P(r, t1, z1), P(r, t0, z1)], m)
        r, e = 15.7, 15.35
        Q(r, a, b, pr, 27.0, 'floodlit'); Q(r, a, b, 29.6, qr, 'floodlit'); Q(r, a, c, 27, 29.6, 'floodlit'); Q(r, d, b, 27, 29.6, 'floodlit')
        g.face([P(r, c, 27), P(r, d, 27), P(e, d, 27), P(e, c, 27)], 'trim'); g.face([P(e, c, 29.6), P(e, d, 29.6), P(r, d, 29.6), P(r, c, 29.6)], 'trim')
        g.face([P(r, c, 27), P(e, c, 27), P(e, c, 29.6), P(r, c, 29.6)], 'trim'); g.face([P(e, d, 27), P(r, d, 27), P(r, d, 29.6), P(e, d, 29.6)], 'trim')
        g.pane([P(e, c, 27), P(e, d, 27), P(e, d, 29.6), P(e, c, 29.6)], .35)
        with g.at(0, CY, 0, a):
            g.box(-.3, -15.98, pr, .3, -15.6, qr, 'trim', faces='sew')
    r = 15.2
    skin([(15.7, qr), (16.2, qr), (16.2, 30.8), (16.9, 31.1), (16.9, F3T + .05), (r, F3T + .05)], ['trim', 'floodlit', 'trim', 'led', 'trim'])
    n = 32; w = 2 * A / n
    for i in range(n):
        a = -A + w * i; b = a + w; m = (a + b) / 2; glass = 10 < abs(m) < 58
        Q(r, a, b, F3T + .05, 33.4, 'floodlit'); Q(r, a, b, 35.8, 37.5, 'floodlit')
        if glass:
            g.pane([P(r - .3, a, 33.4), P(r - .3, b, 33.4), P(r - .3, b, 35.8), P(r - .3, a, 35.8)], .5)
            g.face([P(r, a, 33.4), P(r, b, 33.4), P(r - .3, b, 33.4), P(r - .3, a, 33.4)], 'trim'); g.face([P(r - .3, a, 35.8), P(r - .3, b, 35.8), P(r, b, 35.8), P(r, a, 35.8)], 'trim')
            with g.at(0, CY, 0, a):
                g.box(-.09, -r - .02, 33.4, .09, -r + .3, 35.8, 'frame', faces='sew')
        else:
            Q(r, a, b, 33.4, 35.8, 'floodlit')
    skin([(r, 37.5), (15.7, 37.5), (15.7, 38.0), (16.4, 38.3), (16.4, TOP + .15), (15.6, TOP + .15), (15.6, TOP + .02), (0, TOP + .02)], ['trim', 'floodlit', 'trim', 'led', 'floodlit', 'roof', 'roof'])
    y = CY - r                                                    # plain round boss, no emblem
    g.loft([[(q * math.cos(TAU * i / 16), y - d, 35.0 + q * math.sin(TAU * i / 16)) for i in range(16)] for q, d in ((1.75, -.2), (1.75, .3), (1.4, .42), (1.2, .25))], 'crown', None, 'crown')
    g.tube((0, CY - 13.2, TOP), (0, CY - 13.2, 49.5), .11, 6, 'metal', .06, True)
    f = [(.1 + 4.4 * i / 5, CY - 13.2 + .35 * math.sin(i * 1.5), 49.2 - .1 * i) for i in range(6)]
    for p, q in zip(f, f[1:]):
        g.face([(*p[:2], p[2] - 2.2), (*q[:2], q[2] - 2.2), q, p], 'flag')


def dome(g):
    R, Z, H = 14.2, 43.0, 14.6
    g.revolve([(17.0, TOP), (17.0, 39.7), (16.3, 39.9), (16.3, 40.9), (15.6, 41.1), (15.6, 42.0), (14.9, 42.2), (14.9, Z), (R, Z)], 36, 'metal')
    N, K = 48, 15
    def pt(i, j, d=0):                                            # j = 0 .. K up the dome, a little pointed like the real one
        t = j / K * .93 * math.pi / 2; r = (R + d) * math.cos(t) ** .94; return (r * math.cos(TAU * i / N), r * math.sin(TAU * i / N), Z + (H + d) * math.sin(t))
    for j in range(K):                                            # rhombic scales in two blues
        for i in range(N):
            s = i + (j % 2) / 2
            if j == 0:
                g.face([pt(i, 0), pt(i + 1, 0), pt(i + .5, 1)], 'blue')
            if j < K - 1:
                g.face([pt(s, j), pt(s + .5, j + 1), pt(s, j + 2), pt(s - .5, j + 1)], 'blue' if j % 2 else 'blue2')
    for i in range(12):                                           # ribs and the belt of golden dots
        c = (i + .5) * 4; hw = lambda j: .30 + .18 * j / K; P = [[pt(c - hw(j), j, -.1), pt(c - hw(j), j, .16), pt(c + hw(j), j, .16), pt(c + hw(j), j, -.1)] for j in range(K)]
        for a, b in zip(P, P[1:]):
            for k in range(3):
                g.face([a[k], a[k + 1], b[k + 1], b[k]], 'gold')
        for m in (-1.25, 0, 1.25):
            q = c + 2 + m; g.face([pt(q - .22, 2.0, .1), pt(q, 1.55, .1), pt(q + .22, 2.0, .1), pt(q, 2.45, .1)], 'gold')
    # lantern neck, spire, ball held by two horns
    g.revolve([(2.9, 57.0), (2.9, 58.3), (2.5, 58.5), (2.5, 60.6), (3.1, 60.9), (3.1, 61.9), (2.8, 61.9), (2.8, 61.5), (0, 61.5)], 20, ['metal', 'metal', 'trim', 'metal', 'metal', 'metal', 'metal', 'metal'])
    for i in range(10):
        with g.at(rot=36 * i):
            g.box(-.42, -2.6, 58.9, .42, -2.4, 60.3, 'glass', faces='sewtb')
    g.revolve([(1.55, 61.5), (1.35, 63.5), (1.2, 67), (.42, 81.6), (.62, 81.7), (.62, 82.0), (.25, 82.3), (.25, 83.4)], 8, 'gold', a0=TAU / 16)
    g.revolve([(1.4 * math.cos(math.radians(t)), 84.6 + 1.4 * math.sin(math.radians(t))) for t in (-88, -60, -30, 0, 30, 60, 89)], 16, 'gold')
    for s in (-1, 1):
        w = [(s * 2.0 * math.sin(math.radians(t)), 0, 84.7 - 2.0 * math.cos(math.radians(t))) for t in (0, 25, 50, 72)]
        for i, (p, q) in enumerate(zip(w, w[1:])):
            g.tube(p, q, .2 - .05 * i, 5, 'gold', .15 - .05 * i, True)


def build(fine=False):
    g = Geo(7)
    for s in (1, -1):
        with g.at(sx=s):
            w = [((WI, YF), (W, YF), 5), ((W, YF), (W, YB), 15), ((W, YB), (WI, YB), 5)]
            for a, b, n in w:
                wing_wall(g, a, b, n)
                balustrade(g, a, b)
            for a, b in (((WI, YB), (WI, CB)), ((WI, CF), (WI, YF))):
                wing_wall(g, a, b, 1, (3.4, 1.0) if a[1] == YB else (1.0, 3.4))
            balustrade(g, (WI, YB), (WI, CB)); balustrade(g, (WI, CF), (WI, YF))
            glass_wall(g, (14.4, CF), (WI, CF), 3)
            top_wall(g, (14.4, CF), (BODY, CF), 8); top_wall(g, (BODY, CF), (BODY, CB), 14)
            g.prism(rect(WI, YF, W, YB), -2, 0, 'base')
    glass_wall(g, (WI, CB), (-WI, CB), 9, .6, True); top_wall(g, (BODY, CB), (-BODY, CB), 26)
    g.prism(rect(-WI, CF, WI, CB), -2, 0, 'base')
    H = [(-W, YF), (-WI, YF), (-WI, CF), (WI, CF), (WI, YF), (W, YF), (W, YB), (WI, YB), (WI, CB), (-WI, CB), (-WI, YB), (-W, YB)]
    cornice(g, H, F1, F1T, .55); cornice(g, H, F2, F2T, .75); cornice(g, H, F3, F3T, 1.35, True)
    g.band(H, PL - .35, PL, .3, 'base', .08)
    for s in (1, -1):
        with g.at(sx=s):
            g.cap(rect(WI, YF, W, YB), F3T, 'roof')
    body = rect(-BODY, CF, BODY, CB)
    cornice(g, body, 37.9, TOP, .5); g.cap(body, TOP, 'roof')
    bow(g); dome(g)
    return g
