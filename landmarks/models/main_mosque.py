"""Grand Mosque of Astana, 2022: a court with cloisters under rows of white domes, a hall with a blue dome of 62 m, four minarets of 130 m.

Front (-Y) = north-east, the stairs and the pool; +Y = south-west, the hall. The plan follows the many parts drawn in OpenStreetMap, made
symmetric; heights are measured on a frontal photo tied to the 130 m of the minarets (see SOURCES-b.md; the storey heights in
OpenStreetMap are guesses and are not used). z = 0 is the floor of the raised terrace. Origin = middle of the four minarets.
"""
import math
from kit import Geo, TAU, ngon, offset, rect

ID = 'main_mosque'
META = dict(name_kk='Астана бас мешіті', name_ru='Главная мечеть Астаны', name_en='Astana Grand Mosque', lat=51.0731164, lon=71.4108958, rotation_deg=129.3, height_m=130,
            osm_ids=['relation/18901938', 'way/1372024708'] + [f'way/{i}' for i in range(1373679764, 1373679891) if i != 1373679881] + [f'way/{i}' for i in range(1373716016, 1373716077)])
WARM = '#ffc27a'
COLOURS = {
    'wall': ('#d5c7ae', 0, .74, WARM, .24), 'wall2': ('#c6b799', 0, .80, WARM, .22), 'white': ('#dfd5c4', 0, .60, WARM, .16), 'trim': ('#dfd3bd', 0, .66, WARM, .42), 'floodlit': ('#d9ccb4', 0, .70, WARM, .72),
    'led': ('#ebe4d6', 0, .60, '#ffd08c', 1.7), 'base': '#a79c8c', 'stone': ('#c9c2b6', 0, .55, WARM, .05), 'roof': '#c6bdae', 'soffit': ('#cdbd9f', 0, .75, WARM, .60),
    'blue': ('#2f8cc8', .10, .33, '#4aa4ff', .07), 'blue2': ('#2477b0', .10, .33, '#4aa4ff', .05), 'green': ('#3c8c9a', 0, .50, '#56c3d2', .16), 'crown': ('#a48a5c', .25, .45, WARM, .12),
    'glass': '#4a4a3c', 'window_lit': ('#5b5340', .1, .3, '#ffc878', 1.5), 'dark': '#3f3a33', 'door': ('#7a3f1c', 0, .52, '#ff9a4a', .16), 'gold': ('#d6a63a', .8, .28, '#ffb84a', .35)}
SMOOTH = 30
HAS_HI = False
SHOTS = {
    'front': dict(az=0, dist=420, lens=78, target=(0, 0, 62), z=8, shift=True),
    'side': dict(az=52, el=5, target=(0, 40, 52), zoom=.72),
    'quarter': dict(az=-40, el=17, target=(0, 45, 40), zoom=.66),
    'top': dict(az=148, el=24, target=(0, 62, 34), zoom=.62),
    'night': dict(az=-40, el=22, target=(0, 45, 40), zoom=.66, night=True),
    'close': dict(az=-14, el=2, dist=95, lens=34, target=(2, -60, 17), z=2)}

ROOF = 11.4                                                      # cloisters


def og(w, zs, z1, n=3):
    """Pointed arch over an opening of half width w, from the right springing point over the tip to the left one."""
    h = z1 - zs; r = []
    for i in range(n + 1):
        t = i / n * math.pi / 2; r.append((w * math.cos(t) ** .8 if i < n else 0, zs + h * (math.sin(t) * .78 + .22 * (i / n) ** 2)))
    return r + [(-x, z) for x, z in r[-2::-1]]


def face_wall(g, a, b):
    """Local frame of a wall from a to b: x along it from its middle, -y outwards."""
    return g.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])))


def lancet(g, u, z0, zs, z1, w, fill='glass', rim='trim', t=.3, d=.22, lit=.6, n=3, y=.08, side=True):
    """Pointed opening laid on a wall: pane y in front of it, a raised rim round it."""
    p = [(w, z0)] + og(w, zs, z1, n) + [(-w, z0)]; o = [(w + t, z0)] + og(w + t, zs, z1 + t * 1.3, n) + [(-w - t, z0)]
    pts = [(u + x, -y, z) for x, z in p]
    g.pane(pts, lit) if fill == 'glass' else g.face(pts, fill)
    if rim:
        P = lambda q, e: (u + q[0], -e, q[1])
        for a, b, c, e in zip(p, p[1:], o, o[1:]):
            g.face([P(a, d), P(c, d), P(e, d), P(b, d)], rim)
            if side:
                g.face([P(c, d), P(c, 0), P(e, 0), P(e, d)], rim)
            if d > .3:
                g.face([P(a, y), P(a, d), P(b, d), P(b, y)], rim)


def panel(g, x0, z0, x1, z1, mat, d=.1):
    g.box(x0, -d, z0, x1, 0, z1, mat, faces='sewt' if d > .2 else 'st')


PROF = [(0, .995), (.18, .99), (.37, .935), (.55, .83), (.71, .69), (.85, .5), (.94, .31), (1, .02)]


def prof(t):
    x = t * (len(PROF) - 1); s = min(len(PROF) - 2, int(x)); u = x - s; p = [PROF[max(0, min(len(PROF) - 1, s + k))] for k in (-1, 0, 1, 2)]
    c = lambda i: .5 * (2 * p[1][i] + (p[2][i] - p[0][i]) * u + (2 * p[0][i] - 5 * p[1][i] + 4 * p[2][i] - p[3][i]) * u * u + (3 * p[1][i] - p[0][i] - 3 * p[2][i] + p[3][i]) * u ** 3)
    return c(0), c(1)


def finial(g, x, y, z, h):
    k = h / 4
    g.revolve([(.45 * k, z - .3 * k), (.2 * k, z + .5 * k), (.5 * k, z + 1.1 * k), (.18 * k, z + 1.7 * k), (.03, z + 4 * k)], 6, 'gold', x, y)


def blue_dome(g, x, y, z0, r, h, n=28, rows=4, fin=3.0):
    """Ribbed blue dome: gores in two blues that stand out like the rolls of the real cladding."""
    q = [prof(j / rows) for j in range(rows + 1)]
    g.revolve([(r * b, z0 + h * a) for a, b in q], n, [('blue', 'blue2')] * rows, x, y)
    if fin:
        finial(g, x, y, z0 + h, fin)


def white_dome(g, x, y, z, r=3.8, h=4.3, half=4.6, up=1.2, rows=3):
    """Eight-ribbed white dome on a square foot that folds into an octagon."""
    A = TAU / 16; oc = ngon(8, r * 1.09, x, y, A); sq = [(x + half * (1 if math.cos(A + TAU * i / 8) > 0 else -1), y + half * (1 if math.sin(A + TAU * i / 8) > 0 else -1)) for i in range(8)]
    R = lambda p, zz: [(*q, zz) for q in p]
    g.loft([R(sq, z), R(sq, z + up * .3), R(ngon(8, r * .985, x, y, A), z + up)], ['trim', 'white'])
    q = [prof(j / rows) for j in range(rows + 1)]
    g.revolve([(r * b, z + up + h * a) for a, b in q], 8, 'white', x, y, A)


def cornice(g, poly, z0, z1, out, mat='trim', line=None):
    h = z1 - z0
    g.band(poly, z0, z0 + h * .5, out * .45, mat); g.band(poly, z0 + h * .5, z1, out, line or mat, bottom=mat)


def cloister(g, a, b, n, y=0, z=ROOF, low=True):
    """Cloister wall: lancets with lattices between flat piers, teal band under the parapet."""
    L = math.dist(a, b)
    g.face([(*a, 0), (*b, 0), (*b, z), (*a, z)], 'wall')
    with face_wall(g, a, b):
        panel(g, -L / 2, 9.75, L / 2, 10.75, 'green', .12); panel(g, -L / 2, 9.15, L / 2, 9.4, 'green', .1)
        g.box(-L / 2, -.4, 10.95, L / 2, 0, z + .5, 'floodlit', faces='stb')
        g.box(-L / 2, -.3, 0, L / 2, 0, .7, 'base', faces='st')
        for i in range(n):
            u = -L / 2 + L / n * (i + .5); w = min(1.25, L / n / 2 - .8)
            lancet(g, u, .7, 5.4, 7.3, w, 'glass', 'trim', .38, .2, n=2, side=False)
            if i:
                panel(g, u - L / n / 2 - .32, .7, u - L / n / 2 + .32, 9.0, 'floodlit', .16)


def arcade(g, a, b, n, dep, z=8.6):
    """Open portico: pointed arches on piers, lit ceiling, its own flat roof. dep = depth behind the front."""
    L = math.dist(a, b); p = L / n; w = p / 2 - .62; za = 7.0
    with face_wall(g, a, b):
        for i in range(n):
            u = -L / 2 + p * (i + .5); arch = og(w, 5.0, za, 2); F = lambda *q: g.face([(u + x, y, zz) for x, y, zz in q], 'floodlit')
            F((-p / 2, 0, 0), (-w, 0, 0), (-w, 0, z), (-p / 2, 0, z)); F((w, 0, 0), (p / 2, 0, 0), (p / 2, 0, z), (w, 0, z))
            for (x0, z0), (x1, z1) in zip(arch, arch[1:]):
                F((x1, 0, z1), (x0, 0, z0), (x0, 0, z), (x1, 0, z)); F((x0, 0, z0), (x1, 0, z1), (x1, .9, z1), (x0, .9, z0))
            F((-w, 0, 0), (-w, .9, 0), (-w, .9, 5), (-w, 0, 5)); F((w, .9, 0), (w, 0, 0), (w, 0, 5), (w, .9, 5))
            g.box(u - p / 2 - .3, -.25, 0, u - p / 2 + .3, 0, z - .5, 'trim', faces='sew')
        g.box(-L / 2, .9, 7.3, L / 2, dep, 7.35, 'soffit', faces='b')
        g.box(-L / 2, -.35, z - .5, L / 2, 0, z + .2, 'led', faces='stb')
        g.box(-L / 2, 0, 0, L / 2, dep, z + .2, 'wall', top='roof', faces='ewt')


def gate(g, half, z1, dep, dw, dh, strips=True):
    """Portal block in its own frame, front at y = 0: wooden pointed door in a teal field, stepped frame, teal strips at the sides."""
    q = rect(-half, 0, half, dep); g.prism(q, 0, z1 - .8, 'wall'); cornice(g, q, z1 - .8, z1, .45, 'floodlit', 'led'); g.cap(q, z1, 'roof')
    f = dw + (2.3 if strips else 1.7); t = dh + (4.2 if strips else 2.6)
    for x in (-f - .35, f):
        g.box(x, -.55, 0, x + .35, 0, t + .35, 'floodlit', faces='sewt')
    g.box(-f, -.55, t, f, 0, t + .35, 'floodlit', faces='stb')
    if strips:
        g.box(-f, -.1, .3, f, 0, t, 'wall2', faces='s'); lancet(g, 0, .3, dh - 3.2, dh + 1.7, dw + 1.55, 'green', 'trim', .35, .34, y=.16)
        for s in (-1, 1):
            panel(g, s * (half - 1.45) - .75, .8, s * (half - 1.45) + .75, z1 - 2.6, 'green', .14)
            for i in range(9):
                u, z = s * (half - 1.45), 2 + (z1 - 5) * i / 8; g.face([(u - .42, -.2, z), (u, -.2, z - .62), (u + .42, -.2, z), (u, -.2, z + .62)], 'trim')
    else:
        g.box(-f, -.1, .3, f, 0, t, 'green', faces='s'); panel(g, -half + .8, t + .9, half - .8, t + 1.8, 'green', .12)
    lancet(g, 0, 0, dh - 3.0, dh, dw, 'door', 'led', .3, .62, y=.3); g.box(-.08, -.36, 0, .08, -.3, dh - .6, 'crown', faces='s')


def minaret(g, x, y):
    A = TAU / 16; b = 5.75
    with g.at(x, y):
        o = lambda r, z: [(*p, z) for p in ngon(8, r, a0=A)]; sq = lambda h, z: [(h * (1 if math.cos(A + TAU * i / 8) > 0 else -1), h * (1 if math.sin(A + TAU * i / 8) > 0 else -1), z) for i in range(8)]
        g.loft([sq(b + .3, -2), sq(b + .3, .9), sq(b, 1), sq(b, 23.2), o(5.75, 28.2), o(5.75, 28.8), o(5.55, 29)], ['base', 'base', 'wall', 'wall', 'trim', 'trim'])
        for k in range(4):
            with g.at(rot=90 * k):
                with g.at(0, -b):
                    g.box(-1.75, -.14, 5, 1.75, 0, 20.5, 'trim', faces='sewtb'); g.box(-1.4, -.2, 5.4, 1.4, -.14, 20.1, 'crown', faces='s')
                    for i in range(6):                            # lattice of the tall panel
                        z = 6.6 + 2.45 * i; g.face([(-1.25, -.27, z), (0, -.27, z - 1.1), (1.25, -.27, z), (0, -.27, z + 1.1)], 'wall')
        P, M = [(5.55, 29)], []
        for z0, z1, z2, z3, r, R, r2 in ((29, 49.4, 57.8, 60.6, 5.55, 7.35, 5.1), (60.6, 81.4, 88.8, 91.4, 5.1, 6.85, 4.75), (91.4, 102.6, 109.4, 111.6, 4.75, 6.3, 4.05)):
            m = z0 + (z1 - z0) * .42
            P += [(r, m), (r, z1), (r + .3, z1 + .2), (r + .3, z1 + 1.1), (r + (R - r) * .25, z1 + (z2 - z1) * .55), (R, z2), (R, z3), (R - .4, z3), (R - .4, z3 - 1.3), (r2, z3 - 1.3), (r2, z3)]
            M += ['floodlit', 'wall', 'trim', 'trim', 'floodlit', 'floodlit', 'led', 'trim', 'trim', 'roof', 'floodlit']
        P += [(4.05, 124.2), (4.3, 124.4), (4.3, 125.2), (3.75, 125.2)]; M += ['floodlit', 'trim', 'led', 'trim']
        g.revolve(P, 8, M, a0=A)
        for k in range(8):
            with g.at(rot=45 * k):
                for r, z0, z1 in ((5.55, 30.5, 48.4), (5.1, 62, 80.4), (4.75, 92.8, 101.6)):
                    e = -r * math.cos(A) - .07; h = (z1 - z0) / 4
                    for i in range(4):                            # bands of carved stone
                        g.face([(-r * .3, e, z0 + h * i), (r * .3, e, z0 + h * i), (r * .3, e, z0 + h * (i + .78)), (-r * .3, e, z0 + h * (i + .78))], 'wall2')
                with g.at(0, -4.05 * math.cos(A)):
                    lancet(g, 0, 113, 119.6, 121.8, .68, 'dark', None, n=2)
        blue_dome(g, 0, 0, 125.2, 3.8, 2.9, 16, 4, 0); g.revolve([(.35, 127.9), (.12, 128.4), (.34, 128.8), (.1, 129.2), (.02, 130)], 6, 'gold')


def court(g):
    X, Y0, Y1, IX, I0, I1 = 72.2, -66.5, 66.0, 37.6, -42.0, 34.2
    for s in (1, -1):
        with g.at(sx=s):
            cloister(g, (22.9, Y0), (X - 5.4, Y0), 9)             # front
            cloister(g, (X, Y0), (X, -10.2), 9); cloister(g, (X, 1.0), (X, Y1), 11)
            arcade(g, (77.8, -53), (77.8, -13.4), 8, 5.6); arcade(g, (77.8, 4.9), (77.8, 44.2), 8, 5.6)
            for p, q, n in (((IX, I1), (IX, I0), 11), ((IX, I0), (22.9, I0), 3), ((22.9, I1), (IX, I1), 3)):
                cloister(g, p, q, n)
            g.face([(22.9, I0, 0), (22.9, -46.3, 0), (22.9, -46.3, ROOF), (22.9, I0, ROOF)][::-1], 'wall'); g.face([(22.9, 42, 0), (22.9, I1, 0), (22.9, I1, ROOF), (22.9, 42, ROOF)][::-1], 'wall')
            g.face([(22.9, -59.2, 0), (22.9, Y0, 0), (22.9, Y0, ROOF), (22.9, -59.2, ROOF)][::-1], 'wall')
            g.face([(IX, Y0, ROOF), (X, Y0, ROOF), (X, Y1, ROOF), (IX, Y1, ROOF)], 'roof'); g.face([(22.9, Y0, ROOF), (IX, Y0, ROOF), (IX, I0, ROOF), (22.9, I0, ROOF)], 'roof')
            g.face([(22.9, I1, ROOF), (IX, I1, ROOF), (IX, Y1, ROOF), (22.9, Y1, ROOF)], 'roof')
            g.face([(0, 42, ROOF), (22.9, 42, ROOF), (22.9, Y1, ROOF), (0, Y1, ROOF)], 'roof'); g.face([(9, -59, ROOF), (22.9, -59, ROOF), (22.9, -46.3, ROOF), (9, -46.3, ROOF)], 'roof')
            for y in [-53.2 + 9.55 * i for i in range(11)]:
                white_dome(g, 46.6, y, ROOF)
            for x in (27.9, 37.3):
                white_dome(g, x, -53.2, ROOF); white_dome(g, x, 42.3, ROOF)
            for y in (-45.9, -36.7, -27.5, -18.3, 8.3, 17.6, 26.8, 36.1):
                white_dome(g, 61.7, y, ROOF)
            white_dome(g, 16.6, 61.6, ROOF)
            g.box(46.6, 57, ROOF, 62.4, 65, 14, 'wall', top='roof', faces='snewt')
            # flanks of the two big portals
            with g.at(16.2, -59.4):
                gate(g, 6.6, 15.4, 13, 2.0, 9.2, False); white_dome(g, 0, 6.6, 15.4, 5.75, 6.2, 6.3, 3.0)
            with g.at(16.2, 41.8):
                gate(g, 6.6, 15.4, 14, 2.0, 9.2, False); white_dome(g, 0, 5, 15.4, 4.2, 5.2, 4.7, 2.2)
            # side portal: porch, block with a blue dome
            with g.at(82.7, -4.6, 0, 90):
                gate(g, 5.7, 14.6, 10.6, 2.0, 9.4, False); white_dome(g, 0, 5.5, 14.6, 3.8, 4.2, 4.6)
            q = rect(54.1, -12.6, 69.1, 2.4); g.prism(q, ROOF, 17.6, 'wall'); cornice(g, q, 16.9, 17.8, .4, 'floodlit'); g.cap(q, 17.8, 'roof')
            g.revolve([(7.9, 17.8), (7.9, 19.8), (7.5, 20.1), (7.5, 21.6), (7.1, 21.6)], 24, ['wall', 'trim', 'floodlit', 'trim'], 61.6, -5.1); blue_dome(g, 61.6, -5.1, 21.6, 7.1, 5.2, 24, 4, 2.4)
    for y, dep in ((-63.2, 19.1), (37.7, 19.1)):                  # big portals, outside and towards the court
        with g.at(0, y):
            gate(g, 9.5, 20.6, dep, 3.0, 12.4)
            g.revolve([(9.6, 20.6), (9.6, 22.2), (9.0, 22.6), (9.0, 25.2), (9.25, 25.4), (9.25, 25.8), (8.6, 25.8)], 28, ['wall', 'trim', 'floodlit', 'trim', 'trim', 'trim'], 0, 9.6); blue_dome(g, 0, 9.6, 25.8, 8.65, 6.1, 26, 4, 2.8)
    with g.at(0, -44.1, 0, 180):
        lancet(g, 0, 0, 9.4, 12.4, 3.0, 'door', 'trim', .6, .4, y=.2)
        for s in (-1, 1):
            with g.at(16.2 * s, -2.2):
                lancet(g, 0, 0, 6.4, 9.2, 2.0, 'door', 'trim', .6, .4, y=.2)
    white_dome(g, 0, 61.7, ROOF)
    g.face([(-IX, I0 - 5, .02), (IX, I0 - 5, .02), (IX, 42, .02), (-IX, 42, .02)], 'stone')


def hall_wall(g, a, b, z1, wins, zb=0, big=True):
    """Hall wall with tall lancets in a teal field."""
    L = math.dist(a, b); g.face([(*a, zb), (*b, zb), (*b, z1), (*a, z1)], 'wall')
    if not wins:
        return
    with face_wall(g, a, b):
        g.box(-L / 2, -.35, 0, L / 2, 0, .9, 'base', faces='st'); p = 5.6; w = wins * p / 2 + .5; t = min(z1 - 4, 21)
        for x in (-w - .5, w):
            panel(g, x, .9, x + .5, t + .5, 'floodlit', .4)
        g.box(-w, -.4, t, w, 0, t + .5, 'floodlit', faces='stb'); g.box(-w, -.1, .9, w, 0, t, 'green', faces='s')
        for i in range(wins):
            u = p * (i - (wins - 1) / 2); lancet(g, u, .9, t - 5.4, t - 1.8, 1.75, 'glass', 'led' if big else 'trim', .4, .28, .8, y=.2)
            g.box(u - .12, -.3, .9, u + .12, -.2, t - 2.6, 'trim', faces='s'); g.box(u - 1.75, -.3, t * .5, u + 1.75, -.2, t * .5 + .5, 'trim', faces='s')


def hall(g):
    CX, CY, Z = 0, 120.6, 29.0; X, Y0, Y1 = 54.6, 66.0, 174.2
    for s in (1, -1):
        with g.at(sx=s):
            for a, b, n in (((22.9, Y0), (X, Y0), 0), ((X, Y0), (X, 93.6), 2), ((X, 146), (X, Y1), 2), ((X, Y1), (25, Y1), 2)):
                hall_wall(g, a, b, Z, n)
            # side wing: two steps and three white domes
            for q, z, n in ((rect(X, 93.6, 65.8, 146), 23.0, 0), (rect(65.8, 99.8, 73.2, 140), 19.6, 3)):
                g.prism(q, 0, z, 'wall'); cornice(g, q, z - .9, z + .3, .4, 'floodlit', 'led'); g.cap(q, z + .02, 'roof')
                if n:
                    hall_wall(g, (73.25, 99.8), (73.25, 140), z - 1, 5, big=True)
            for y in (111.2, 120.4, 129.6):
                white_dome(g, 60, y, 23, 3.8, 4.2)
            q = rect(0, Y1, 25, 183.8); g.prism(q, 0, 23, 'wall'); g.cap(q, 23, 'roof'); q = rect(0, 183.8, 15.6, 187); g.prism(q, 0, 19.6, 'wall'); g.cap(q, 19.6, 'roof')
            white_dome(g, 9.2, 179.1, 23, 3.8, 4.2)
    white_dome(g, 0, 179.1, 23, 3.8, 4.2)
    hall_wall(g, (15.6, 187.05), (-15.6, 187.05), 18.6, 4); g.box(-22.9, Y0 - .02, ROOF, 22.9, Y0, Z, 'wall', faces='s')
    cornice(g, rect(-25, Y1, 25, 183.8), 22.1, 23.3, .4, 'floodlit', 'led'); cornice(g, rect(-15.6, 183.8, 15.6, 187), 18.7, 19.9, .4, 'floodlit', 'led')
    H = rect(-X, Y0, X, Y1); cornice(g, H, Z - 1.3, Z + .4, .7, 'floodlit', 'led'); g.cap(H, Z + .02, 'roof')
    A = TAU / 16
    with g.at(0, CY):
        def drum(x, y, r, z0, z1, n, mat='wall'):                 # round drum with a row of small windows
            g.revolve([(r + 1.1, z0), (r + 1.1, z0 + 1.2), (r + .55, z0 + 1.4), (r + .55, z1 - .8), (r + .9, z1 - .8), (r, z1 + .1)], 24, ['wall', 'trim', 'floodlit', 'trim', 'led'], x, y)
            for i in range(n):
                with g.at(x, y, 0, 360 * i / n):
                    e = -(r + .55) - .06; g.face([(-.42, e, z0 + 2.2), (.42, e, z0 + 2.2), (.42, e, z1 - 1.5), (-.42, e, z1 - 1.5)], 'dark')
        for x, y in ((36.4, 35.3), (-36.4, 35.3), (36.4, -35.3), (-36.4, -35.3)):
            sq = rect(x - 13.6, y - 13.6, x + 13.6, y + 13.6); g.prism(sq, Z, 30.6, 'wall', 'roof')
            drum(x, y, 10.8, 30.6, 36.6, 24); blue_dome(g, x, y, 36.6, 10.8, 8.0, 28, 4, 3.0)
        for k in range(4):                                        # half domes on the axes lean against the great octagon
            with g.at(rot=90 * k):
                sq = [(-17.2, -51.4), (17.2, -51.4), (17.2, -30), (-17.2, -30)]; g.prism(sq, Z, 30.2, 'wall', 'roof')
                with g.at(0, -37.05):                             # great arch behind the dome
                    lancet(g, 0, 30.2, 38.5, 48.2, 15.6, 'wall2', 'floodlit', 1.3, .8, n=5, y=.1)
                drum(0, -35, 14.7, 30.2, 35.0, 30); blue_dome(g, 0, -35, 35.0, 14.7, 10.2, 26, 4, 0)
        O = [(35.4, -13.4), (35.4, 13.4), (13.4, 35.4), (-13.4, 35.4), (-35.4, 13.4), (-35.4, -13.4), (-13.4, -35.4), (13.4, -35.4)]
        R = lambda d, z: [(*p, z) for p in offset(O, d)]
        g.loft([R(1.6, Z), R(1.6, 45.6), R(1.0, 46.4), R(0, 46.6), R(0, 47.4), R(-1.0, 47.6), R(-1.0, 55.4), R(-.2, 55.8), R(-.2, 57.4), R(-2.6, 57.8)], ['wall', 'trim', 'led', 'trim', 'trim', 'floodlit', 'trim', 'trim', 'trim'])
        T = offset(O, -1.0)
        for a, b in zip(T, T[1:] + T[:1]):
            L = math.dist(a, b); n = 13
            with face_wall(g, a, b):
                for i in range(n):
                    u = -L / 2 + L * (i + 1) / (n + 1); g.face([(u - .52, -.08, 48.6), (u + .52, -.08, 48.6), (u + .52, -.08, 53.4), (0 + u, -.08, 54.4), (u - .52, -.08, 53.4)], 'dark')
        g.cap(offset(O, -2.6), 57.8, 'roof')
        g.revolve([(32.4, 57.8), (32.4, 59.0), (31.4, 59.3), (31.4, 60.0), (30.6, 60.2), (30.6, 60.8), (30.2, 60.8)], 48, ['wall', 'trim', 'floodlit', 'trim', 'led', 'trim'])
        r, h, z0, n = 30.6, 22.4, 60.8, 48
        blue_dome(g, 0, 0, z0, r, h, n, 8, 5.0)
        for j in range(7):                                        # rows of golden medallions, smaller towards the top
            t = .07 + .095 * j; a, b = prof(t); a1, b1 = prof(t + .032); a0, b0 = prof(t - .032)
            for i in range(n):
                c = TAU * (i + .5) / n; k = TAU / n * .30; e = .42; P = lambda rr, aa, w: ((r * rr + e) * math.cos(c + w), (r * rr + e) * math.sin(c + w), z0 + h * aa + .12)
                g.face([P(b, a, -k), P(b0, a0, 0), P(b, a, k), P(b1, a1, 0)], 'crown')


def build(fine=False):
    g = Geo(5)
    court(g); hall(g)
    for x in (-72.2, 72.2):
        for y in (-66.5, 66.5):
            minaret(g, x, y)
    for s in (1, -1):                                             # foundations down to -2
        with g.at(sx=s):
            for x0, y0, x1, y1, f in ((0, -63.2, 22.9, -60, 's'), (22.9, -66.5, 72.2, 66, 'swe'), (72.2, -53, 77.8, -13.4, 'sen'), (72.2, 4.9, 77.8, 44.2, 'sen'), (72.2, -10.3, 82.7, 1.1, 'sen'),
                                      (54.6, 66, 72.2, 66, 'n'), (54.6, 66, 54.6, 174.2, 'e'), (54.6, 93.6, 65.8, 146, 'sen'), (65.8, 99.8, 73.2, 140, 'sen'), (0, 174.2, 54.6, 174.2, 'n'), (0, 183.8, 25, 183.8, 'n'), (25, 174.2, 25, 183.8, 'e'), (0, 187, 15.6, 187, 'n'), (15.6, 183.8, 15.6, 187, 'e')):
                g.box(x0, y0, -2, x1, y1, 0, 'base', faces=f)
    return g
