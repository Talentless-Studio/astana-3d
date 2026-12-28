"""Hazret Sultan Mosque, 2012: white marble, one large and eight small domes with a raised net, four minarets of 77 m.

Front (-Y) = north-east, the portal over the wide stairs; +Y = south-west, the qibla wall. The plan is the OpenStreetMap outline made
symmetric; levels are measured on two photos whose scale is checked on the 71 m between the minarets (see SOURCES-b.md).
z = 0 is the paving; the mosque stands on a podium with black and white panels, its floor at FL. Origin = centre of the main dome.
"""
import math
from kit import Geo, TAU, ngon, offset, rect

ID = 'hazret_sultan'
META = dict(name_kk='Әзірет Сұлтан мешіті', name_ru='Мечеть Хазрет Султан', name_en='Hazret Sultan Mosque', lat=51.1252735, lon=71.4718685, rotation_deg=128.78, height_m=77,
            osm_ids=['way/240860325'] + [f'way/{i}' for i in range(502393085, 502393091)] + ['way/1373017401'])
COLD = '#dfe9ff'
COLOURS = {
    'wall': ('#d8d8d4', 0, .60, COLD, .24), 'wall2': ('#c9c9c4', 0, .66, COLD, .20), 'white': ('#e6e6e2', 0, .50, COLD, .15), 'floodlit': ('#dfdfda', 0, .58, COLD, .75), 'trim': ('#dcdcd7', 0, .58, COLD, .42),
    'led': ('#f2f3f4', 0, .55, '#d5e2ff', 2.0), 'soffit': ('#e3cb93', 0, .62, '#ffeccb', .22), 'crown': ('#d9c9a2', 0, .62, '#ffeccb', .10), 'stone': ('#b9b7b1', 0, .80, COLD, .03), 'base': '#c9c7c1',
    'dark': ('#1d1e21', .1, .35, None, 0), 'glass': '#33454f', 'window_lit': ('#3b4b52', .1, .25, '#ffd79a', 1.3), 'green': ('#63b09c', 0, .50, '#8fe8d2', .30), 'frame': ('#9fb5aa', 0, .60, COLD, .22), 'blue': ('#357a91', 0, .50, '#79c8e6', .20),
    'red': ('#c07a3c', 0, .55, '#ffbf7a', .22), 'door': ('#4a3325', 0, .6, '#ff9a4a', .10), 'gold': ('#d6a63a', .80, .28, '#ffc24a', .22), 'metal': ('#6a6863', .1, .6, None, 0), 'roof': '#c3c2bd', 'concrete': ('#a9a8a4', 0, .7, COLD, .16)}
SMOOTH = 30
HAS_HI = False
SHOTS = {
    'front': dict(az=0, dist=230, lens=66, target=(0, -60, 36), z=5, shift=True),
    'side': dict(az=130, el=3, dist=250, lens=58, target=(0, 0, 36)),
    'quarter': dict(az=-40, el=20, target=(0, -40, 26), zoom=.8),
    'top': dict(az=180, el=3, dist=330, lens=78, target=(0, 0, 38), z=5, shift=True),
    'night': dict(az=-36, el=4, target=(0, -35, 32), zoom=.72, night=True),
    'close': dict(az=-22, el=2, dist=95, lens=48, target=(2, -100, 17), z=2)}

FL = 4.4                                                         # floor above the paving
HALF = [(9, 41), (16, 37), (32.4, 32), (35.3, 17.2), (39.05, 8.2), (39.05, -8.2), (35.3, -16.2), (32.4, -30.8), (25.2, -38), (27.3, -48), (29.9, -79), (27.6, -88.5)]


def og(w, zs, z1, n=5):
    """Pointed arch over an opening of half width w, from the right springing point over the tip to the left one."""
    h = z1 - zs; r = []
    for i in range(n + 1):
        t = i / n * math.pi / 2; r.append((w * math.cos(t) ** .8 if i < n else 0, zs + h * (math.sin(t) * .80 + .20 * (i / n) ** 2)))
    return r + [(-x, z) for x, z in r[-2::-1]]


def face_wall(g, a, b):
    """Local frame of a wall from a to b: x along it from its middle, -y outwards."""
    return g.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])))


def lancet(g, u, z0, zs, z1, w, fill='glass', rim='trim', t=.3, d=.22, lit=.35, n=3, y=.07):
    """Pointed window laid on a wall: pane .07 in front of it, a raised rim round it."""
    p = [(w, z0)] + og(w, zs, z1, n) + [(-w, z0)]; o = [(w + t, z0)] + og(w + t, zs, z1 + t * 1.3, n) + [(-w - t, z0)]
    pts = [(u + x, -y, z) for x, z in p]
    g.pane(pts, lit) if fill == 'glass' else g.face(pts, fill)
    if rim:
        for (a, b), (c, e) in zip(zip(p, p[1:]), zip(o, o[1:])):
            P = lambda q, y: (u + q[0], -y, q[1])
            g.face([P(a, d), P(c, d), P(e, d), P(b, d)], rim); g.face([P(c, d), P(c, 0), P(e, 0), P(e, d)], rim)
            if d > .3:
                g.face([P(a, .07), P(a, d), P(b, d), P(b, .07)], rim)


def panel(g, x0, z0, x1, z1, mat, d=.1):
    g.box(x0, -d, z0, x1, 0, z1, mat, faces='sewt' if d > .15 else 'st')


def rosette(g, u, z, r, mat='green', d=.12, n=10, rim=None):
    P = lambda k, y: [(u + k * math.cos(TAU * i / n), -y, z + k * math.sin(TAU * i / n)) for i in range(n)]
    g.face(P(r, d), mat)
    if rim:
        a, b, c = P(r, d + .06), P(r * 1.3, d + .06), P(r * 1.3, 0)
        for i in range(n):
            j = (i + 1) % n; g.face([a[i], b[i], b[j], a[j]], rim); g.face([b[i], c[i], c[j], b[j]], rim)


def cornice(g, poly, z0, z1, out, top='soffit', teal=.8):
    """Cream cornice flaring outwards, a teal ornament band under it."""
    h = z1 - z0; R = lambda d, z: [(*p, z) for p in offset(poly, d)]
    if teal:
        g.band(poly, z0 - teal - .15, z0 - .15, .12, 'frame')
    g.loft([R(0, z0), R(out * .35, z0), R(out * .5, z0 + h * .4), R(out, z0 + h * .6), R(out, z1), R(-.5, z1)], ['soffit', 'soffit', 'soffit', top, 'soffit'])


PROF = [(0, .955), (.12, 1.0), (.27, .985), (.42, .92), (.56, .80), (.69, .62), (.80, .43), (.90, .235), (1, .02)]


def prof(t):
    x = t * (len(PROF) - 1); s = min(len(PROF) - 2, int(x)); u = x - s; p = [PROF[max(0, min(len(PROF) - 1, s + k))] for k in (-1, 0, 1, 2)]
    c = lambda i: .5 * (2 * p[1][i] + (p[2][i] - p[0][i]) * u + (2 * p[0][i] - 5 * p[1][i] + 4 * p[2][i] - p[3][i]) * u * u + (3 * p[1][i] - p[0][i] - 3 * p[2][i] + p[3][i]) * u ** 3)
    return c(0), c(1)


def dome(g, x, y, z0, r, h, n, rows, seg, w, teal=False, fin=2.4):
    """White pointed dome with a raised diagonal net and a golden finial."""
    def P(i, t, d=0.0):
        a, b = prof(t); k = r * b + d; an = TAU * i / n
        return (x + k * math.cos(an), y + k * math.sin(an), z0 + h * a + d * .3)
    m = rows + 2
    g.revolve([(r * prof(j / m)[1], z0 + h * prof(j / m)[0]) for j in range(m + 1)], seg, 'white', x, y, cap1='white')
    T = lambda j: j / rows * .86
    for j in range(rows):
        k = w * (1 - .55 * j / rows) / r * n / TAU
        for i in range(n):
            s = i + (j % 2) / 2
            for e in (-.5, .5):
                q = [P(s - k, T(j), .1 + r * .012), P(s + k, T(j), .1 + r * .012), P(s + e + k, T(j + 1), .1 + r * .012), P(s + e - k, T(j + 1), .1 + r * .012)]
                g.face(q, 'crown')
    if teal:
        for i in range(n):
            s = i + .5; a, b = T(1) + .02, T(3) - .05
            g.face([P(s + .5, a, .2), P(s + .72, (a + b) / 2, .2), P(s + .5, b, .2), P(s + .28, (a + b) / 2, .2)], 'green')
    z = z0 + h; k = fin / 2.4
    g.revolve([(.34 * k, z - .2 * k), (.13 * k, z + .3 * k), (.32 * k, z + .7 * k), (.13 * k, z + 1.05 * k), (.02, z + 2.4 * k)], 6, 'gold', x, y)


def minaret(g, x, y):
    """Square foot with black niches, three tiers of an octagonal shaft on flaring balconies, lantern, white cap."""
    with g.at(x, y):
        b, t = 3.55, 4.7; sq = lambda h, z: [(-h, -h, z), (h, -h, z), (h, h, z), (-h, h, z)]
        g.prism(rect(-3.75, -3.75, 3.75, 3.75), -2, FL, 'dark', top='trim')
        g.loft([sq(b, FL), sq(b, 20.6), sq(b + .18, 20.7), sq(b + .18, 21.0), sq(b + .35, 21.5), sq(t - .1, 23.0), sq(t, 23.1), sq(t, 23.9), sq(t - .4, 23.9), sq(t - .4, 23.5)],
               ['wall', 'trim', 'trim', 'floodlit', 'floodlit', 'trim', 'trim', 'trim', 'trim'], cap1='roof')
        for k in range(4):
            with g.at(rot=90 * k):
                with g.at(0, -b):
                    lancet(g, 0, FL + .4, 13.0, 15.0, 1.45, 'dark', 'trim', .28, .3); g.box(-1, -.1, FL + .9, 1, -.07, 12.8, 'metal', faces='s')
                    lancet(g, 0, 16.2, 17.9, 19.7, 1.45, 'dark', 'trim', .22); rosette(g, 0, 17.8, 1.0, 'metal', .11, 8)
                with g.at(0, -3.75):
                    panel(g, -2.6, .8, 2.6, 3.7, 'base', .06)
        A = TAU / 16; prof_ = [(2.98, 23.5), (2.98, 25.0), (2.75, 25.2)]; mats = ['trim', 'trim']
        for z0, z1, z2, z3, r, R, r2 in ((25.2, 37.6, 41.2, 42.3, 2.75, 3.4, 2.5), (42.3, 51.6, 55.3, 56.4, 2.5, 3.2, 2.28), (56.4, 63.2, 66.0, 67.0, 2.28, 2.95, 2.0)):
            s = [(r, z1)]
            for q in range(3):                                    # stepped corbels under a balcony
                a, c = r + (R - r) * q / 3, r + (R - r) * (q + 1) / 3; h = (z2 - z1) / 3
                s += [(c, z1 + h * (q + .35)), (c, z1 + h * (q + 1))]
            s += [(R + .12, z2 + .05), (R + .12, z3), (R - .15, z3), (R - .15, z3 - .7), (r2 + .15, z3 - .7), (r2 + .15, z3 + .4), (r2, z3 + .5)]
            prof_ += s; mats += ['wall'] + ['floodlit'] * 6 + ['floodlit', 'led', 'trim', 'trim', 'roof', 'trim', 'trim']
        prof_ += [(2.0, 71.2), (2.3, 71.4), (2.3, 71.7), (2.42, 71.9), (2.42, 72.3), (1.95, 72.35)]; mats += ['floodlit', 'trim', 'blue', 'trim', 'floodlit', 'trim']
        g.revolve(prof_, 8, mats, a0=A)
        g.revolve([(1.95, 72.35), (1.98, 72.8), (1.6, 73.8), (.55, 74.75), (.1, 74.95)], 12, 'white')
        g.revolve([(.3, 74.8), (.12, 75.2), (.3, 75.5), (.12, 75.8), (.02, 77.0)], 6, 'gold')
        for k in range(8):
            with g.at(rot=45 * k):
                for r, z0, z1, w in ((2.75, 27.3, 33.4, .32), (2.5, 44.5, 49.2, .3), (2.28, 58.3, 61.4, .27), (2.0, 68.2, 70.6, .34)):
                    y = -r * math.cos(A) - .06; m = 'dark' if z0 > 68 else 'green'
                    g.face([(w, y, z0), (w, y, z1 - .6), (0, y, z1), (-w, y, z1 - .6), (-w, y, z0)][::-1], m)
                with g.at(0, -2.75 * math.cos(A)):
                    rosette(g, 0, 35.6, .62, 'trim', .12, 6)


def mirror(poly):
    return poly + [(-x, y) for x, y in poly[::-1]]


def walls(g, a, b, z1):
    """Long marble walls: blind pointed arches with green rosettes, or windows on the gallery."""
    L = math.dist(a, b)
    if L < 5:
        return
    with face_wall(g, a, b):
        gal = min(a[1], b[1]) < -31; n = max(1, round(L / (5.6 if gal else 5.0))); p = L / n
        for i in range(n):
            u = -L / 2 + p * (i + .5)
            if gal:
                lancet(g, u, FL + 1.2, 7.4, 8.6, .8, 'glass', 'trim', .22); lancet(g, u, 9.6, 11.7, 13.0, .8, 'glass', 'trim', .22)
                panel(g, u + p / 2 - .3, FL, u + p / 2 + .3 if i < n - 1 else u + p / 2, z1 - 3, 'trim', .25)
            else:
                lancet(g, u, FL, z1 - 5.6, z1 - 2.9, p / 2 - .85, 'wall2', 'trim', .3); rosette(g, u, z1 - 5.4, .95, 'green', .13, 8)
        if not gal:
            for u in (-L / 2 + .35, L / 2 - .35):
                g.box(u - .3, -.1, FL, u + .3, 0, z1 - 7.5, 'dark', faces='sewt')


def bay(g, half, y, side):
    """Projecting bay with black marble: three pointed arches (side entrances) or one tall niche (mihrab)."""
    with g.at(0, y):
        if side:
            g.box(-half + .8, -.1, FL, half - .8, 0, 22.6, 'dark', faces='sewt')
            for u in (-4.6, 0, 4.6):
                lancet(g, u, FL, 14.5 + (u == 0) * 1.2, 18.4 + (u == 0) * 1.6, 1.85, None or 'dark', 'floodlit', .36, .7)
                lancet(g, u, FL, 7.6, 9.2, 1.2, 'door', 'trim', .2, .34, y=.18); lancet(g, u, 10.6, 13, 14.6, .95, 'glass', 'trim', .2, .34, .8, y=.18)
        else:
            g.box(-3.2, -.1, 16, 3.2, 0, 22.6, 'dark', faces='sewt')
            lancet(g, 0, FL, 14.6, 18.4, 2.6, 'dark', 'floodlit', .55, .6)
            lancet(g, 0, FL + 1, 14, 16.2, 1.05, 'wall2', 'trim', .18, .34, y=.18)
            for s in (-1, 1):
                lancet(g, s * 5.6, FL, 14.2, 16.4, 1.0, 'dark', 'trim', .3, .4)


def hall(g):
    P = mirror(HALF)[::-1]; Z = 20.8
    hallp = mirror(HALF[:8])[::-1]; gall = mirror(HALF[8:])[::-1]; gall = [(-20.4, -90), (20.4, -90), (27.6, -88.5), (27.6, -79), (29.9, -79), (29.9, -48), (27.3, -48), (27.3, -38), (25.2, -38), (25.2, -30), (-25.2, -30), (-25.2, -38), (-27.3, -38), (-27.3, -48), (-29.9, -48), (-29.9, -79), (-27.6, -79), (-27.6, -88.5)]
    H = [(-32.4, -30.8), (32.4, -30.8), (32.4, -16.2), (35.3, -16.2), (35.3, -8.2), (39.05, -8.2), (39.05, 8.2), (35.3, 8.2), (35.3, 17.2), (32.4, 17.2), (32.4, 32), (16, 32), (16, 37), (9, 37), (9, 41),
         (-9, 41), (-9, 37), (-16, 37), (-16, 32), (-32.4, 32), (-32.4, 17.2), (-35.3, 17.2), (-35.3, 8.2), (-39.05, 8.2), (-39.05, -8.2), (-35.3, -8.2), (-35.3, -16.2), (-32.4, -16.2)]
    for poly, z1, base in ((H, Z, .5), (gall, 17.6, .5)):
        q = offset(poly, base)
        g.prism(q, -2, FL, 'dark', top=None); g.loft([[(*p, FL) for p in q], [(*p, FL) for p in poly]], 'trim')
        for a, b in zip(q, q[1:] + q[:1]):                        # white panels of the podium
            L = math.dist(a, b); n = int(L / 4.6)
            if (a[1] + b[1]) / 2 > -89 and n:
                with face_wall(g, a, b):
                    for i in range(n):
                        u = -L / 2 + L / n * (i + .5); panel(g, u - L / n / 2 + .55, .8, u + L / n / 2 - .55, 3.6, 'base', .07)
        g.prism(poly, FL, z1 - 1.2, 'wall')
        cornice(g, poly, z1 - 1.2, z1, 1.0, 'floodlit'); g.cap(offset(poly, -.5), z1, 'roof')
        for a, b in zip(poly, poly[1:] + poly[:1]):
            if not (abs((a[0] + b[0]) / 2) < 1 or (abs(a[0]) > 39 and abs(b[0]) > 39) or abs(a[1] + b[1]) / 2 > 89):
                walls(g, a, b, z1)
    # raised bays of the side entrances and of the mihrab
    for rot, d, half, side in ((90, 39.05, 8.2, 1), (-90, 39.05, 8.2, 1), (180, 41, 9, 0)):
        with g.at(rot=rot):
            q = [(-half, -d - .25), (half, -d - .25), (half, -28), (-half, -28)]
            g.prism(q, FL, 23.0, 'wall'); cornice(g, q, 23.0, 24.4, 1.0, 'floodlit', 0); g.cap(offset(q, -.5), 24.4, 'roof')
            bay(g, half, -d - .25, side)
            if side:                                              # stairs to the side doors
                for i in range(6):
                    g.box(-7, -d - 1 - 1.1 * (6 - i), -.5, 7, -d + .2, FL * (i + 1) / 6, 'stone', faces='sewt')
    # tiers under the main dome
    t2 = [(29.5, -13), (29.5, 13), (13, 29.5), (-13, 29.5), (-29.5, 13), (-29.5, -13), (-13, -29.5), (13, -29.5)]
    g.prism(t2, Z, 23.0, 'wall'); cornice(g, t2, 23.0, 24.0, .8, 'soffit', .7); g.cap(offset(t2, -.5), 24.0, 'roof')
    t3 = ngon(8, 23.6, a0=TAU / 16)
    g.prism(t3, 24, 27.2, 'soffit'); g.band(t3, 27.2, 27.8, .5, 'soffit', .1); g.cap(t3, 27.8, 'roof')
    for a, b in zip(t3, t3[1:] + t3[:1]):
        L = math.dist(a, b)
        with face_wall(g, a, b):
            for i in range(9):
                u = -L / 2 + L / 9 * (i + .5); lancet(g, u, 24.7, 26, 26.8, .62, 'dark', None, n=2)
    N = 28; r = 13.9
    g.revolve([(15.2, 27.8), (15.2, 28.3), (r, 28.3), (r, 31.6), (14.35, 31.8), (14.35, 32.3), (14.7, 32.5), (14.7, 32.9), (13.4, 32.9)], 40, ['soffit', 'soffit', 'soffit', 'soffit', 'floodlit', 'soffit', 'crown', 'crown'])
    for i in range(N):
        with g.at(rot=360 / N * (i + .5)):
            with g.at(0, -r * math.cos(TAU / 80)):
                lancet(g, 0, 28.8, 30.0, 31.0, .46, 'dark', 'wall', .24, .2, n=2)
    dome(g, 0, 0, 32.9, 14.1, 15.0, 28, 9, 40, .17, True, 2.2)
    g.tube((0, 0, 48.8), (0, 0, 50), .1, 6, 'gold')               # crescent
    c = [(1.0 * math.sin(math.radians(t)), 0, 50.05 - 1.0 * math.cos(math.radians(t))) for t in range(-10, 251, 26)]
    for i, (p, q) in enumerate(zip(c, c[1:])):
        k = lambda j: .05 + .2 * math.sin(math.pi * j / (len(c) - 1)); g.tube(p, q, k(i), 5, 'gold', k(i + 1))
    for k in range(4):                                            # four larger domes on the axes, four smaller ones at the corners
        with g.at(rot=90 * k):
            q = rect(-6.2, -29.2, 6.2, -16.4); g.prism(q, 24, 25.0, 'wall'); g.cap(q, 25.0, 'roof')
            g.revolve([(5.75, 25), (5.75, 25.7), (5.5, 25.8), (5.5, 26.1), (5.0, 26.1)], 28, 'soffit', 0, -22.8)
            dome(g, 0, -22.8, 26.1, 5.23, 5.3, 14, 5, 16, .06, False, 2.05)
            g.revolve([(4.3, Z), (4.3, Z + .5), (3.6, Z + .5)], 20, 'soffit', 24.3, -24.3)
            dome(g, 24.3, -24.3, Z + .4, 3.8, 3.0, 10, 4, 14, .05, False, 1.05)
    # raised blocks and the low dome of the gallery
    for q, z in ((rect(-14, -84, 14, -52), 20.2), (rect(-10.6, -78, 10.6, -57), 22.6)):
        g.prism(q, 17.6 if z < 21 else 20.2, z - .9, 'wall'); cornice(g, q, z - .9, z, .8, 'soffit', 0); g.cap(offset(q, -.5), z, 'roof')
    dome(g, 0, -67.5, 22.6, 8.4, 4.0, 14, 3, 20, .07, False, 1.6)


def portal(g):
    """Three-part gate: flanks with black niches, the raised middle with stepped frames and a half dome over the doors."""
    Y0, Y1 = -100.7, -85.5; F, C = 24.3, 29.6
    for s in (-1, 1):
        with g.at(sx=s):
            q = [(11.3, Y0 + .9), (20.4, Y0 + .9), (20.4, Y1), (11.3, Y1)]
            g.prism(q, FL, F - 1, 'wall'); cornice(g, q, F - 1, F, 1.0, 'floodlit', 0); g.cap(offset(q, -.5), F, 'roof')
            g.band(q, 22.3, 23.1, .12, 'blue')
            for a, b, w in ((q[0], q[1], 9.1), (q[1], q[2], 14.3)):
                with face_wall(g, a, b):
                    h = min(w, 9.1) / 2 - .35
                    for u in (-h, h):
                        panel(g, u - .28, FL, u + .28, 21.8, 'concrete')
                    panel(g, -h + .28, 21.24, h - .28, 21.8, 'concrete')
                    panel(g, -h + .7, 14.3, h - .7, 15.9, 'concrete', .06)
                    g.box(-2.7, -.12, FL, 2.7, 0, 13.4, 'dark', faces='sewt')
                    lancet(g, 0, 13.0, 18.3, 20.2, 1.75, 'dark', 'trim', .3, .28); g.box(-1.75, -.16, 13.0, 1.75, -.0, 14.2, 'dark', faces='sew')
                    lancet(g, 0, 15.0, 18.0, 19.2, 1.0, 'white', None, n=4, y=.2); rosette(g, 0, 17.9, .62, 'blue', .3, 10, 'red')
                    lancet(g, 0, FL + .1, 12.0, 13.6, 1.1, 'metal', 'led', .16, .34, y=.2)
                    for u in (-2.35, 2.35):
                        g.box(u - .3, -.45, FL, u + .3, 0, 13.6, 'white', faces='sewt')
    # middle block: walls with the opening cut out of the front
    w, zs, za = 6.9, 15.9, 23.4; q = rect(-11.3, Y0, 11.3, Y1)
    g.prism(q, FL, C - 1.5, 'wall', mats=[None, 'wall', 'wall', 'wall']); cornice(g, q, C - 1.5, C, 1.1, 'led', 0); g.cap(offset(q, -.5), C, 'roof')
    with g.at(0, Y0):
        top = C - 1.5; arch = [(w, FL)] + og(w, zs, za, 7) + [(-w, FL)]; f = lambda P: g.face([(x, y, z) for x, y, z in P], 'wall')
        f([(-11.3, 0, FL), (-w, 0, FL), (-w, 0, top), (-11.3, 0, top)]); f([(w, 0, FL), (11.3, 0, FL), (11.3, 0, top), (w, 0, top)])
        for a, b in zip(arch[1:], arch[2:-1]):
            f([(b[0], 0, b[1]), (a[0], 0, a[1]), (a[0], 0, top), (b[0], 0, top)])
        def frame(u, z, t, d, mat, z0=FL):                        # ring of three bars
            g.box(-u - t, -d, z0, -u, 0, z + t, mat, faces='sewt'); g.box(u, -d, z0, u + t, 0, z + t, mat, faces='sewt'); g.box(-u, -d, z, u, 0, z + t, mat, faces='stb')
        frame(10.45, 27.0, .7, .14, 'blue'); frame(10.2, 26.75, .25, .5, 'led'); frame(9.3, 25.9, .8, .3, 'concrete'); frame(8.3, 24.95, .9, .42, 'trim'); frame(8.0, 24.7, .3, .75, 'led')
        panel(g, -7.8, 23.75, 7.8, 24.55, 'concrete')
        def ring(w0, a0, w1, a1, y0, y1, mat, n=7):               # archivolt from one arch line to another, at two depths
            p, q = og(w0, zs, a0, n), og(w1, zs, a1, n)
            for i in range(len(p) - 1):
                g.face([(p[i][0], y0, p[i][1]), (p[i + 1][0], y0, p[i + 1][1]), (q[i + 1][0], y1, q[i + 1][1]), (q[i][0], y1, q[i][1])], mat)
        ring(7.4, 24.0 - .3, w, za, -.2, -.2, 'trim'); ring(w, za, w, za, -.2, .5, 'trim')
        ring(w, za, 6.3, 22.7, .5, .5, 'green'); ring(6.3, 22.7, 5.7, 22.0, .5, .7, 'red'); ring(5.7, 22.0, 4.9, 21.0, .7, .7, 'green'); ring(4.9, 21.0, 4.9, 21.0, .7, 1.6, 'dark')
        n, K = 14, 6; A = og(4.9, zs, 21.0, 7)                    # half dome: the arch line shrinks towards its back
        rows = [[(x * (1 - (k / K) ** 2.2), 1.6 + 4.6 * math.sin(k / K * math.pi / 2), zs + (z - zs) * (1 - .55 * (k / K) ** 2)) for x, z in A] for k in range(K + 1)]
        for k in range(K):
            for i in range(len(A) - 1):
                g.face([rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]], ('green', 'wall2')[(i + k) % 2])
        g.face([(-w, 6.2, zs), (w, 6.2, zs), (w, 6.2, za), (-w, 6.2, za)], 'green'); g.face([(-w, .7, zs), (w, .7, zs), (w, 6.2, zs), (-w, 6.2, zs)][::-1], 'trim')
        for s in (-1, 1):                                         # reveals: white piers with a teal strip
            with g.at(sx=s):
                g.box(5.2, .3, FL, 6.9, 7, zs - .5, 'floodlit', faces='sw'); g.box(4.9, .0, zs - .5, 7.3, 7, zs, 'trim', faces='sewtb'); g.box(5.75, .2, FL + .4, 6.35, .3, zs - 1, 'blue', faces='sewt')
        g.face([(-5.3, 6.4, FL), (5.3, 6.4, FL), (5.3, 6.4, zs), (-5.3, 6.4, zs)], 'dark'); g.face([(-6.9, -.0, FL), (6.9, 0, FL), (6.9, 7, FL), (-6.9, 7, FL)], 'stone')
        with g.at(0, 6.3):
            panel(g, -5.2, 12.2, 5.2, 14.9, 'trim')
            for i in range(8):
                rosette(g, -4.5 + 9 * i / 7, 13.8, .46, 'door', .14, 6)
            for z in (4.4,):                                      # stepped screen of three arches and four doors
                lancet(g, 0, FL, 8.6, 12.0, 3.3, 'dark', 'floodlit', .22, .2, y=.1); lancet(g, 0, FL, 7.8, 11.0, 2.2, 'door', 'floodlit', .18, .34, y=.24)
            for u in (-4.1, -1.35, 1.35, 4.1):
                lancet(g, u, FL, 6.2, 7.4, .95, 'glass', 'floodlit', .14, .5, 1.0, y=.4)


def terrace(g):
    """The raised court in front: retaining walls with white panels, round bastions, wide stairs between them."""
    X, Yb, Yf, S = 49.5, -55.5, -112.5, 34; T = FL + 1.05
    for s in (-1, 1):
        with g.at(sx=s):
            cy, r = -124, 12.0; a0, a1 = 64, -200                 # bastion arc, clockwise from the outer wall to the stairs
            arc = [(47.5 + r * math.cos(math.radians(t)), cy + r * math.sin(math.radians(t))) for t in range(-204, 65, 268 // 10)]
            wall = [(S, -108), (S, -119)] + arc + [(X, -110), (X, Yb), (30.4, Yb)]
            inn = [(S + .7, -108), (S + .7, -118)] + [(47.5 + (p[0] - 47.5) * .94, cy + (p[1] - cy) * .94) for p in arc] + [(X - .7, -110.4), (X - .7, Yb - .7), (30.4, Yb - .7)]
            for (a, b), (c, d) in zip(zip(wall, wall[1:]), zip(inn, inn[1:])):
                g.face([(*a, -2), (*b, -2), (*b, T), (*a, T)], 'dark'); g.face([(*a, T), (*b, T), (*d, T), (*c, T)], 'dark'); g.face([(*c, T), (*d, T), (*d, FL), (*c, FL)], 'dark')
                L = math.dist(a, b); n = max(1, round(L / 5.6))
                if L > 3:
                    with face_wall(g, a, b):
                        for i in range(n):
                            u = -L / 2 + L / n * (i + .5); h = L / n / 2 - .5
                            panel(g, u - h, 1.7, u + h, 4.3, 'base', .07); panel(g, u - h, .7, u + h, 1.7, 'floodlit', .075)
            g.face([(*p, FL) for p in inn[1:]] + [(30.4, -89, FL), (20, -89, FL), (20, -108, FL)], 'stone')
            g.beam((S - .5, -108, FL + .75), (S - .5, -131, .75), 1.1, 1.0, 'white')
    n = 16; y0, y1 = -108, -131
    g.box(-20, y0, FL - .3, 20, -89, FL, 'stone', faces='t')
    g.face([(-S - .7, y0, FL), (-20, y0, FL), (-20, y0 + .01, FL)], 'stone')
    for i in range(n):
        a, b = y1 + (y0 - y1) * i / n, y1 + (y0 - y1) * (i + 1) / n; z, z1 = FL * i / n, FL * (i + 1) / n
        g.face([(-S, a, z), (S, a, z), (S, a, z1), (-S, a, z1)], 'base'); g.face([(-S, a, z1), (S, a, z1), (S, b, z1), (-S, b, z1)], 'stone')
    g.box(-S, y1, -2, S, y0, 0, 'stone', faces='s')


def build(fine=False):
    g = Geo(11)
    hall(g); portal(g); terrace(g)
    for x in (-34.6, 34.6):
        for y in (-34.6, 34.6):
            minaret(g, x, y)
    return g
