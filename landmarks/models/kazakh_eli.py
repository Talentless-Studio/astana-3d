"""Kazakh Eli (2009): a white marble column of 91 m with the golden bird Samruk, on Independence Square, and the arcade behind it.

Plan of the column and of the arcade from OpenStreetMap and an aerial, total height published, all other heights read off photos
(see SOURCES-c.md). The front (-Y) looks west, over the square; the arcade stands on the +Y side. The reliefs in the four
niches are abstract on purpose.
"""
import math
from kit import Geo, TAU, ngon, rect, offset

ID = 'kazakh_eli'
META = dict(name_kk='«Қазақ елі» монументі', name_ru='Монумент «Қазақ Елі»', name_en='Kazakh Eli Monument',
            lat=51.122117, lon=71.469894, rotation_deg=-104.4, height_m=91.0,
            osm_ids=['way/506032169', 'way/1383270849', 'way/1383270850', 'way/1383270851', 'way/1381414255'])
HAS_HI = False
SMOOTH = 35
LIGHT = '#ffe9c8'
COLOURS = {'wall': ('#cfcec9', .02, .5, LIGHT, .30), 'wall2': ('#adaca8', .02, .6, LIGHT, .20), 'trim': ('#dbd9d2', .02, .45, LIGHT, .42), 'stone': ('#c9c5bd', 0, .8, LIGHT, .06),
           'gold': ('#d9a032', .85, .28, '#ffb03a', .55), 'gold2': ('#c48c28', .85, .35, '#ff9d2a', .25), 'dark': ('#1f1f20', .4, .4, None, 0), 'door': ('#3a2f28', .6, .45, '#ffb870', .10),
           'metal': ('#b4b9bc', .7, .35, LIGHT, .2), 'floodlight': ('#fff3d6', 0, .4, '#ffe6b0', 6.0)}
SHOTS = {
    'front': dict(az=0, el=0, z=2, target=(0, 0, 45), dist=190, lens=50, shift=True, size=(900, 1080)),
    'side': dict(az=62, el=6, target=(0, 8, 44), dist=210, lens=55, size=(900, 1080)),
    'quarter': dict(az=-30, el=26, target=(0, 12, 34), dist=215, lens=55, size=(1000, 1080)),
    'top': dict(size=(900, 900)),
    'night': dict(az=28, el=5, target=(0, 8, 42), dist=215, lens=55, size=(900, 1080), night=True),
    'close': dict(az=-12, el=-12, target=(0, 0, 81), dist=42, lens=52, size=(900, 1080)),
    'foot': dict(az=-38, el=2, target=(0, 10, 9), dist=75, lens=35, size=(1400, 800)),
}
sq = lambda r, z, c=0.0: [(-r, -r, z), (r, -r, z), (r, r, z), (-r, r, z)]


def arch(g, x0, x1, y0, y1, z0, spring, r, z1, mat, n=8, soffit=None, back=True):
    """Wall x0..x1 with a round-headed passage of radius r in the middle, from face y0 (front) to y1."""
    c = (x0 + x1) / 2
    a = [(c + r * math.cos(math.pi - math.pi * i / n), spring + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for y, s in ((y0, 1), (y1, -1)) if back else ((y0, 1),):
        F = lambda *p: g.face([(u, y, v) for u, v in (p if s > 0 else p[::-1])], mat)
        F((x0, z0), (c - r, z0), (c - r, spring), (x0, spring)); F((c + r, z0), (x1, z0), (x1, spring), (c + r, spring))
        F((x0, spring), a[0], *a[1:n // 2 + 1], (c, z1), (x0, z1)); F(*a[n // 2:], (x1, spring), (x1, z1), (c, z1))
    p = [(c - r, z0)] + a + [(c + r, z0)]
    for (u, v), (w, t) in zip(p, p[1:]):
        g.face([(u, y0, v), (w, y0, t), (w, y1, t), (u, y1, v)][::-1], soffit or mat)


def spike(g, x, y, z, h, r, mat='trim'):
    g.revolve([(r * .75, z), (r, z + h * .12), (r * .45, z + h * .26), (r * .6, z + h * .32), (.02, z + h)], 6, mat, x, y)


def stele(g):
    g.revolve([(13.2, -2), (13.2, .5), (12.6, .5), (12.6, 1.0), (12.0, 1.0), (12.0, 1.5)], 64, ['stone', 'stone', 'wall', 'wall', 'wall'], cap1='wall')
    o = lambda r, c, z: [(x, y, z) for x, y in ((-r + c, -r), (r - c, -r), (r, -r + c), (r, r - c), (r - c, r), (-r + c, r), (-r, r - c), (-r, -r + c))]
    g.loft([o(7.6, 2.3, 1.5), o(7.6, 2.3, 1.9), o(7.4, 2.2, 1.9), o(7.4, 2.2, 4.1), o(7.7, 2.3, 4.2), o(7.7, 2.3, 4.6)], ['trim', 'trim', 'wall', 'trim', 'trim'], None, 'wall')
    h = 4.7
    for k in range(4):
        with g.at(rot=90 * k):
            arch(g, -h, h, -h, -h + 1.5, 4.6, 9.3, 1.75, 12.9, 'wall', 12, back=False)
            # niche with an abstract bronze relief: standing folds under a sun
            g.face([(-1.8, -h + 1.45, 4.6), (1.8, -h + 1.45, 4.6), (1.8, -h + 1.45, 11.1), (-1.8, -h + 1.45, 11.1)], 'door')
            for i, (x, w, t) in enumerate(((-1.25, .34, 8.1), (-.6, .4, 8.9), (.1, .46, 9.3), (.8, .4, 8.7), (1.35, .3, 7.9))):
                y = -h + 1.45
                g.loft([[(x - w, y, 4.6), (x, y - .55, 4.6), (x + w, y, 4.6)], [(x - w * .8, y, t - 1), (x, y - .4, t - 1), (x + w * .8, y, t - 1)], [(x, y, t), (x, y - .05, t), (x, y, t)]], 'door', closed=False)
            g.box(-1.75, -h + .15, 4.6, 1.75, -h + 1.4, 5.1, 'door', faces='nst')
            for s in (-1, 1):                                                    # pillars beside the niche, imposts, corner column
                a, b = sorted((s * 1.95, s * 3.1))
                g.box(a, -h - .35, 4.6, b, -h, 9.0, 'trim', faces='sew'); g.box(a - .12, -h - .5, 9.0, b + .12, -h, 9.45, 'trim', faces='sewtb')
                for z in (5.6, 6.7, 7.8):
                    g.box(a - .03, -h - .4, z, b + .03, -h - .3, z + .09, 'wall2', faces='stb')
            g.polytube([(2.05 * math.cos(math.pi * i / 10), -h - .05, 9.45 + 2.05 * math.sin(math.pi * i / 10)) for i in range(11)], .2, 4, 'trim')
            g.revolve([(.75, 4.6), (.75, 5.1), (.55, 5.3), (.5, 11.9), (.72, 12.3), (.72, 12.9)], 10, 'trim', -h - .15, -h - .15)
            for i in range(17):                                                  # dentils
                x = -5.4 + i * .675
                g.box(x - .17, -5.62, 13.45, x + .17, -5.3, 13.8, 'trim', faces='sewb')
            # medallion on the die: ring, eight spokes, hub
            y = -3.1
            ring = [(1.95 * math.cos(TAU * i / 24), y - .06, 18.2 + 1.95 * math.sin(TAU * i / 24)) for i in range(24)]
            g.polytube(ring, .13, 4, 'trim', True)
            g.face([(x * .97, y - .07, 18.2 + (z - 18.2) * .97) for x, _, z in ring], 'wall2')
            for i in range(8):
                a = TAU * i / 8
                g.beam((.35 * math.cos(a), y - .1, 18.2 + .35 * math.sin(a)), (1.75 * math.cos(a), y - .1, 18.2 + 1.75 * math.sin(a)), .22, .12, 'trim')
            g.tube((0, y, 18.2), (0, y - .3, 18.2), .42, 8, 'trim', .3, caps=True)
        x, y = 5.35 * (1 if k in (0, 3) else -1), 5.35 * (1 if k < 2 else -1)
        spike(g, x, y, 15.5, 3.4, .42)
    S = lambda *p: g.loft([sq(r, z) for r, z in p[0]], p[1], p[2] if len(p) > 2 else None, p[3] if len(p) > 3 else None)
    S([(h, 12.9), (5.3, 12.9), (5.3, 13.9), (5.75, 14.1), (6.0, 14.6), (6.0, 15.1), (5.7, 15.5)], ['trim', 'wall', 'trim', 'trim', 'trim', 'trim'], None, 'wall')
    S([(3.6, 15.5), (3.6, 16.0), (3.1, 16.2), (3.1, 20.7), (3.4, 21.0), (3.85, 21.3), (3.85, 21.8), (3.5, 22.2)], ['trim', 'trim', 'wall', 'trim', 'trim', 'trim', 'trim'], None, 'trim')
    # shaft: drums with fine joints
    prof = [(3.05, 22.2), (3.05, 22.6), (2.75, 23.2)]; mats = ['trim', 'trim']
    for i in range(12):
        z = 23.2 + i * 3.77; r = 2.66 - .36 * i / 12; q = 2.66 - .36 * (i + 1) / 12
        prof += [(r, z), (q, z + 3.67), (q - .05, z + 3.67)]; mats += ['wall2', 'wall', 'wall2']
    prof += [(2.35, 68.5), (2.75, 68.8), (2.75, 69.5), (2.5, 69.6), (2.5, 70.0), (2.85, 70.2), (2.85, 71.0), (2.35, 71.2), (2.1, 72.4)]
    mats += ['trim'] * 9
    g.revolve(prof, 28, mats)
    g.revolve([(2.1, 72.4), (1.95, 73), (1.7, 83.2), (1.3, 83.5)], 20, 'metal')


def crest(g):
    """Four golden leaf plates with round shields, the ball."""
    #       z, half width, distance from the axis
    P = [(71.7, .06, 3.15), (73.2, .85, 2.85), (74.6, 1.35, 2.66), (75.8, 1.75, 2.56), (77.4, 2.0, 2.5), (78.9, 1.85, 2.52), (79.7, 1.5, 2.58), (80.8, 1.72, 2.78), (82.2, 1.15, 3.2), (83.2, .6, 3.6), (84.2, .06, 4.05)]
    t = .18

    def front(z):
        i = next(i for i in range(len(P) - 1) if z <= P[i + 1][0]); f = (z - P[i][0]) / (P[i + 1][0] - P[i][0])
        return P[i][2] + (P[i + 1][2] - P[i][2]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f
    for k in range(4):
        with g.at(rot=90 * k):
            f = [[(-w, -d + .12, z), (0, -d - .12, z), (w, -d + .12, z), (w, -d + .12 + t, z), (0, -d + t, z), (-w, -d + .12 + t, z)] for z, w, d in P]
            g.loft(f, 'gold', 'gold', 'gold')
            def Q(u, v, e=.05):                                                  # a point on the plate, e in front of it
                d, hw = front(v); return (u, -d - .12 + .24 * min(1, abs(u) / hw) - e, v)
            for zs in ((72.9, 73.6, 74.4, 75.2, 75.75), (78.9, 79.7, 80.8, 81.6, 82.4, 83.1)):          # openwork: a dark field with golden horns on it
                for z0, z1 in zip(zs, zs[1:]):
                    i0, i1 = (max(.03, front(z)[1] - .36) if z not in (zs[0], zs[-1]) else .03 for z in (z0, z1))
                    for s in (-1, 1):
                        q = [Q(0, z0), Q(s * i0, z0), Q(s * i1, z1), Q(0, z1)]
                        g.face(q if s > 0 else q[::-1], 'dark')
                g.polytube([Q(0, z, .08) for z in zs], .11, 4, 'gold')
            for z, r, up in ((74.7, .42, 1), (73.7, .24, 1), (79.8, .46, 1), (81.1, .46, 1), (82.2, .24, 1)):
                for s in (-1, 1):
                    g.polytube([Q(s * (r - r * math.cos(t)), z + up * r * 1.15 * math.sin(t), .09) for t in (0, .6, 1.2, 1.8, 2.5, 3.3, 4.1)], .09, 4, 'gold')
            z = 77.3; g.tube((0, -3.4, z), (0, -3.9, z), .12, 6, 'dark', .1); g.tube((0, -3.9, z), (0, -4.1, z - .5), .1, 6, 'dark', .02)
            g.tube((0, -2.5, z), (0, -2.95, z), 1.32, 20, 'gold', caps=True); g.tube((0, -2.95, z), (0, -3.05, z), 1.08, 20, 'dark', caps=True)
            g.tube((0, -3.05, z), (0, -3.45, z), .36, 8, 'gold', .16, caps=True)
            for i in range(8):
                a = TAU * i / 8; x, zz = .74 * math.cos(a), z + .74 * math.sin(a)
                g.tube((x, -3.05, zz), (x, -3.2, zz), .13, 5, 'gold', .05, caps=True)
    n = 12
    g.revolve([(1.45 * math.sin(math.pi * (i + .6) / (n + .6)), 84.75 - 1.45 * math.cos(math.pi * (i + .6) / (n + .6))) for i in range(n + 1)], 24, 'gold')


def bird(g):
    """Samruk: body upright, wings raised to both sides, head turned to its right."""
    ell = lambda x, y, z, a, b, n=10: [(x + a * math.cos(TAU * i / n), y + b * math.sin(TAU * i / n), z) for i in range(n)]
    with g.at(0, 0, 86.0):                                                       # 5 m high
        g.loft([ell(0, .35, .7, .3, .25), ell(0, .22, 1.1, .72, .6), ell(0, .05, 1.8, .98, .8), ell(0, -.08, 2.5, .95, .76), ell(0, -.12, 3.05, .68, .58), ell(-.06, -.15, 3.5, .47, .46),
                ell(-.14, -.2, 3.85, .47, .42), ell(-.18, -.2, 4.22, .4, .36), ell(-.14, -.18, 4.42, .08, .08)], 'gold', 'gold', 'gold')
        g.loft([ell(-.62, -.24, 3.5, .03, .03, 5), ell(-.68, -.25, 3.75, .2, .13, 5), ell(-.6, -.24, 3.98, .24, .16, 5), ell(-.4, -.22, 4.2, .12, .12, 5)], 'gold2', 'gold2', 'gold2')
        g.beam((.1, -.15, 4.1), (.55, 0, 4.35), .1, .18, 'gold2'); g.beam((.1, -.12, 3.8), (.6, .02, 3.9), .1, .16, 'gold2')
        for s in (-1, 1):                                                        # legs, talons
            g.tube((s * .38, .05, 1.35), (s * .42, -.05, .25), .34, 7, 'gold', .15); g.tube((s * .42, -.05, .3), (s * .45, -.1, -.2), .13, 6, 'gold2')
            for t in (-.3, 0, .3):
                g.tube((s * .42, -.08, .1), (s * .42 + t, -.55, -.15), .08, 4, 'gold2', .03)
        for i in range(5):                                                       # tail
            a = (i - 2) * .16
            g.loft([[(-.14 + a * 2.6, .85, -.3), (.14 + a * 2.6, .85, -.3), (.14 + a * 2.6, .95, -.3), (-.14 + a * 2.6, .95, -.3)], [(-.18 + a, .45, 1.0), (.18 + a, .45, 1.0), (.18 + a, .6, 1.0), (-.18 + a, .6, 1.0)]], 'gold', 'gold', 'gold')
        # wings: an arm from the shoulder to the wrist and three layers of feathers fanned from it
        arm = [(.6, 2.7), (1.3, 2.75), (2.0, 2.95), (2.6, 3.35), (2.95, 3.85), (3.05, 4.3)]
        for s in (-1, 1):
            with g.at(0, 0, 0, 0, s, 1, 1):
                g.polytube([(x, .02, z) for x, z in arm], .2, 6, 'gold')
                def pos(t):
                    i = min(int(t * 5), 4); f = t * 5 - i
                    return tuple(arm[i][j] + (arm[i + 1][j] - arm[i][j]) * f for j in (0, 1))
                for ln, m, y, k in ((1.0, 'gold', .12, 13), (.66, 'gold2', .02, 11), (.36, 'gold', -.08, 9)):
                    for i in range(k):
                        t = i / (k - 1); x, z = pos(t); a = math.radians(-84 + 150 * t ** 1.45); L = ln * (1.75 + .55 * math.sin(math.pi * t))
                        if t > .85:
                            L *= .45
                        d = (math.cos(a), math.sin(a)); n = (-d[1], d[0]); w = .2 + .07 * ln
                        o = [(-w * .8, 0), (-w * 1.1, L * .82), (-w * .55, L), (w * .55, L), (w * 1.1, L * .82), (w * .8, 0)]
                        p = [(x + n[0] * u + d[0] * v, z + n[1] * u + d[1] * v) for u, v in o[::-1]]; e = y + .015 * (i % 2)
                        top = [(q[0], q[1]) for q in p]
                        top = [(u, min(v, 5.0)) for u, v in top]
                        g.face([(u, e - .05, v) for u, v in top[::-1]], m); g.face([(u, e + .05, v) for u, v in top], m)
                        for q, r in zip(top, top[1:] + top[:1]):
                            g.face([(q[0], e - .05, q[1]), (r[0], e - .05, r[1]), (r[0], e + .05, r[1]), (q[0], e + .05, q[1])], m)


def arcade(g):
    """Curved arcade with a triumphal gate in the middle and a stepped block at each end."""
    Y = lambda x: 33.45 - 4.05 * (x / 44) ** 2
    for s in (-1, 1):
        n, x0, x1 = 11, 6.8, 40.2; w = (x1 - x0) / n
        for i in range(n):
            a, b = x0 + i * w, x0 + (i + 1) * w; L = math.hypot(b - a, Y(b) - Y(a)); rot = math.degrees(math.atan2(Y(b) - Y(a), b - a))
            xm, ym = (a + b) / 2, (Y(a) + Y(b)) / 2
            with g.at(s * xm, ym, 0, s * rot):
                h = L / 2 + .02
                arch(g, -h, h, -1.7, 1.7, -2, 5.3, 1.0, 7.4, 'wall', 8)
                for e, t in ((-1, 's'), (1, 'n')):                               # half pilasters on both ends of the bay, imposts
                    y0, y1 = sorted((e * 1.7, e * 2.0))
                    for p, q in ((-h, -h + .42), (h - .42, h)):
                        g.box(p, y0, -2, q, y1, 7.4, 'trim', faces=t + 'ew')
                    for z0, z1, o in ((7.4, 7.9, .35), (7.9, 8.9, .12), (8.9, 9.7, .55)):
                        y0, y1 = sorted((e * 1.7, e * (2.0 + o)))
                        g.box(-h, y0, z0, h, y1, z1, 'trim' if o > .2 else 'wall', faces=t + 'tb')
                g.face([(-h, -1.7, 9.7), (h, -1.7, 9.7), (h, 1.7, 9.7), (-h, 1.7, 9.7)], 'wall')
        # end block
        xe = s * 42.1; rot = s * math.degrees(math.atan2(Y(43) - Y(41), 2))
        with g.at(xe, Y(42.1), 0, rot):
            g.box(-2.1, -2.2, -2, 2.1, 2.2, 7.4, 'wall', faces='nsew'); g.box(-2.3, -2.5, 7.4, 2.3, 2.5, 7.9, 'trim'); g.box(-2.15, -2.25, 7.9, 2.15, 2.25, 8.9, 'wall', faces='nsew')
            g.box(-2.5, -2.75, 8.9, 2.5, 2.75, 9.75, 'trim')
            attic(g, 0, 9.75, 1.0)
    # gate
    H = 11.9
    arch(g, -6.9, 6.9, 31.0, 36.0, -2, 6.4, 3.05, H, 'wall', 16)
    for x in (-6.9, 6.9):
        q = [(x, 36.0, -2), (x, 31.0, -2), (x, 31.0, H), (x, 36.0, H)]
        g.face(q if x < 0 else q[::-1], 'wall')
    for y, e, t in ((31.0, -1, 's'), (36.0, 1, 'n')):
        for p, q in ((-6.9, -5.7), (-4.5, -3.3), (3.3, 4.5), (5.7, 6.9)):
            y0, y1 = sorted((y, y + e * .4)); g.box(p, y0, -2, q, y1, 6.3, 'trim', faces=t + 'ew')
        for p, q in ((-7.0, -3.05), (3.05, 7.0)):
            y0, y1 = sorted((y, y + e * .6)); g.box(p, y0, 6.3, q, y1, 6.9, 'trim', faces=t + 'ewtb')
        g.polytube([(3.35 * math.cos(math.pi * i / 14), y + e * .1, 6.9 + 3.3 * math.sin(math.pi * i / 14)) for i in range(15)], .28, 4, 'trim')
    c = lambda o, z: [(*p, z) for p in rect(-6.9 - o, 31 - o, 6.9 + o, 36 + o)]
    g.loft([c(0, 10.4), c(.35, 10.4), c(.35, 10.8), c(0, 10.8)], 'trim')
    g.loft([c(0, H), c(.45, H), c(.8, 12.4), c(.8, 12.9), c(.5, 13.1)], 'trim', None, 'wall')
    g.cbox(-3.4, 31.6, 13.1, 3.4, 35.4, 13.7, 'wall', .1, bottom=False)
    for x in (-5.2, 5.2):
        with g.at(x, 33.5, 0):
            attic(g, 0, 13.1, 1.15)


def attic(g, x, z, k):
    """Stepped pedestal with four thin spikes."""
    g.cbox(x - 1.7 * k, -1.7 * k, z, x + 1.7 * k, 1.7 * k, z + .8 * k, 'wall', .08, bottom=False)
    g.cbox(x - 1.15 * k, -1.15 * k, z + .8 * k, x + 1.15 * k, 1.15 * k, z + 2.0 * k, 'trim', .08, bottom=False)
    g.cbox(x - 1.35 * k, -1.35 * k, z + 2.0 * k, x + 1.35 * k, 1.35 * k, z + 2.4 * k, 'trim', .08)
    for a in (-.8, .8):
        for b in (-.8, .8):
            g.tube((x + a * k, b * k, z + 2.4 * k), (x + a * k, b * k, z + 4.7 * k), .11, 5, 'metal', .03)


def lamps(g):
    for k in range(8):
        a = TAU * (k + .5) / 8
        g.box(11 * math.cos(a) - .25, 11 * math.sin(a) - .25, 1.5, 11 * math.cos(a) + .25, 11 * math.sin(a) + .25, 1.85, 'dark', top='floodlight', faces='nsewt')


def build(hi=False):
    g = Geo(9)
    stele(g); crest(g); bird(g); arcade(g); lamps(g)
    return g
