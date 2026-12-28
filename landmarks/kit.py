"""kit.py: a small mesh kit for the Astana landmark models (Blender 5, bpy + numpy only).

Everything is metres, Z up, origin at ground centre. A building is one `Geo`: a flat list of polygons with a
material slot name each; `to_object()` turns it into one mesh with one slot per material, `export()` writes a GLB.

Slots shared by all models (a scene may swap them by name): wall, wall2, trim, base, glass, window_lit, gold, roof,
metal, dark, red, snow, stone ... Colours of `wall` and `roof` differ per building, the names do not.
`window_lit` faces carry UV = (random 0..1 per window, height 0..1), so windows can be switched one by one.
"""
import math, random
import bpy, bmesh
from mathutils import Matrix, Vector

TAU = math.tau

# slot: (sRGB hex, metallic, roughness, emission hex or None, emission strength)
PALETTE = {
    'wall':       ('#d9cda6', 0.0, 0.80, None, 0),
    'wall2':      ('#b9ad8c', 0.0, 0.80, None, 0),
    'trim':       ('#f1ede2', 0.0, 0.65, None, 0),
    'base':       ('#8b8378', 0.0, 0.90, None, 0),
    'stone':      ('#b5aca0', 0.0, 0.85, None, 0),
    'concrete':   ('#a9a59c', 0.0, 0.90, None, 0),
    'glass':      ('#2c4356', 0.25, 0.16, None, 0),
    'window_lit': ('#3a4c5a', 0.10, 0.25, '#ffc46b', 2.2),
    'gold':       ('#d6a63a', 0.85, 0.30, None, 0),
    'roof':       ('#7c7f80', 0.0, 0.70, None, 0),
    'metal':      ('#b9bec2', 0.75, 0.38, None, 0),
    'dark':       ('#3b3d40', 0.2, 0.60, None, 0),
    'red':        ('#c23a2b', 0.0, 0.55, None, 0),
    'white':      ('#f4f4f1', 0.0, 0.55, None, 0),
    'blue':       ('#2f74b8', 0.0, 0.50, None, 0),
    'green':      ('#2f8f7c', 0.0, 0.50, None, 0),
    'door':       ('#6d4526', 0.0, 0.60, None, 0),
    'snow':       ('#f3f6fa', 0.0, 0.85, None, 0),
    'ice':        ('#cfe6f2', 0.1, 0.15, None, 0),
    'frame':      ('#5c7c8c', 0.2, 0.45, None, 0),
    'soffit':     ('#a97f3c', 0.0, 0.70, None, 0),
    'crown':      ('#dcc27a', 0.45, 0.40, '#ff9d33', 0.5),
    'crown_dim':  ('#d6c088', 0.25, 0.45, '#ff8a22', 0.25),
    'led':        ('#cfcaba', 0.0, 0.60, '#38cfe0', 1.1),
    'floodlit':   ('#cfcaba', 0.0, 0.60, '#38cfe0', 0.30),
    'beacon':     ('#ff3b2f', 0.0, 0.40, '#ff2a1a', 6.0),
    'floodlight': ('#fff3d6', 0.0, 0.40, '#ffe6b0', 6.0),
}


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


def material(slot, spec):
    col, metal, rough, emit, power = spec
    m = bpy.data.materials.new(slot)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*srgb(col), 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = power
    m.diffuse_color = (*srgb(col), 1)
    m.use_backface_culling = False
    return m


def ngon(n, r, cx=0, cy=0, a0=0.0, rx=None, ry=None):
    """Regular polygon / ellipse, counter-clockwise."""
    rx, ry = rx or r, ry or r
    return [(cx + rx * math.cos(a0 + TAU * i / n), cy + ry * math.sin(a0 + TAU * i / n)) for i in range(n)]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def area(poly):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1])) / 2


def ccw(poly):
    return list(poly) if area(poly) > 0 else list(poly)[::-1]


def offset(poly, d):
    """Miter offset of a counter-clockwise polygon, d > 0 outwards."""
    out, n = [], len(poly)
    for i in range(n):
        p, q, r = Vector(poly[i - 1]), Vector(poly[i]), Vector(poly[(i + 1) % n])
        a, b = (q - p).normalized(), (r - q).normalized()
        na, nb = Vector((a.y, -a.x)), Vector((b.y, -b.x))
        m = na + nb
        k = d / max(.35, m.dot(na)) if m.length > 1e-6 else d
        out.append((q.x + m.x * k, q.y + m.y * k) if m.length > 1e-6 else (q.x + na.x * d, q.y + na.y * d))
    return out


class Geo:
    def __init__(self, seed=1):
        self.v, self.f, self.m, self.uv = [], [], [], []
        self.rnd = random.Random(seed)
        self.mat = Matrix.Identity(4)
        self.stack = []

    # -- transform ---------------------------------------------------------------------------------------------------
    def at(self, x=0, y=0, z=0, rot=0, sx=1, sy=1, sz=1):
        """with g.at(...): local frame (metres, degrees about Z)."""
        g, m = self, Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Diagonal((sx, sy, sz, 1))

        class Ctx:
            def __enter__(s):
                g.stack.append(g.mat); g.mat = g.mat @ m
            def __exit__(s, *a):
                g.mat = g.stack.pop()
        return Ctx()

    def using(self, m):
        g = self

        class Ctx:
            def __enter__(s):
                g.stack.append(g.mat); g.mat = g.mat @ m
            def __exit__(s, *a):
                g.mat = g.stack.pop()
        return Ctx()

    # -- primitives --------------------------------------------------------------------------------------------------
    def face(self, pts, mat, uv=None):
        i = len(self.v)
        pts = [self.mat @ Vector(p) for p in pts]
        if self.mat.determinant() < 0:
            pts = pts[::-1]
        self.v += [tuple(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))
        self.m.append(mat); self.uv.append(uv)

    def cap(self, poly, z, mat, up=True):
        p = [(x, y, z) for x, y in poly]
        self.face(p if up else p[::-1], mat)

    def prism(self, poly, z0, z1, side, top=None, bottom=None, mats=None):
        """Vertical walls over a plan polygon; `mats` = slot per side."""
        poly = ccw(poly); n = len(poly)
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]
            s = mats[i] if mats else side
            if s:
                self.face([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], s)
        if top:
            self.cap(poly, z1, top)
        if bottom:
            self.cap(poly, z0, bottom, False)

    def loft(self, rings, mats, cap0=None, cap1=None, closed=True):
        """Skin between rings of equal length (3D points, counter-clockwise from above, going up)."""
        n = len(rings[0])
        for j in range(len(rings) - 1):
            r, s = rings[j], rings[j + 1]
            m = mats if isinstance(mats, str) else mats[j]
            for i in range(n if closed else n - 1):
                k = (i + 1) % n
                mm = m if isinstance(m, str) else m[i % len(m)]
                if mm is None:
                    continue
                q = [r[i], r[k], s[k], s[i]]
                u = [q[0]]
                for p in q[1:]:
                    if (Vector(p) - Vector(u[-1])).length > 1e-5:
                        u.append(p)
                if (Vector(u[0]) - Vector(u[-1])).length < 1e-5:
                    u.pop()
                if len(u) > 2:
                    self.face(u, mm)
        if cap0:
            self.face(list(rings[0])[::-1], cap0)
        if cap1:
            self.face(list(rings[-1]), cap1)

    def revolve(self, prof, n, mats, cx=0, cy=0, a0=0.0, cap0=None, cap1=None):
        """prof = [(radius, z)] from bottom to top."""
        rings = [[(cx + r * math.cos(a0 + TAU * i / n), cy + r * math.sin(a0 + TAU * i / n), z) for i in range(n)] for r, z in prof]
        self.loft(rings, mats, cap0, cap1)

    def box(self, x0, y0, z0, x1, y1, z1, mat, top=None, bottom=None, faces='nsewtb'):
        P = lambda *p: p
        t, b = top or mat, bottom or mat
        if 's' in faces: self.face([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], mat)
        if 'e' in faces: self.face([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], mat)
        if 'n' in faces: self.face([P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1)], mat)
        if 'w' in faces: self.face([P(x0, y1, z0), P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1)], mat)
        if 't' in faces: self.face([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], t)
        if 'b' in faces: self.face([P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0), P(x0, y0, z0)], b)

    def cbox(self, x0, y0, z0, x1, y1, z1, mat, c=.12, top=None, bottom=True):
        """Box with chamfered vertical corners and a chamfered top edge (cheap bevel that catches light)."""
        c = min(c, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3)
        def ring(i, z):
            a, b, d, e = x0 + i, y0 + i, x1 - i, y1 - i
            return [(a + c, b, z), (d - c, b, z), (d, b + c, z), (d, e - c, z), (d - c, e, z), (a + c, e, z), (a, e - c, z), (a, b + c, z)]
        self.loft([ring(0, z0), ring(0, z1 - c), ring(c, z1)], mat, mat if bottom else None, top or mat)

    def cprism(self, poly, z0, z1, side, top=None, c=.15, bottom=None):
        """Prism with a chamfered top edge."""
        poly = ccw(poly); q = offset(poly, -c)
        self.loft([[(*p, z0) for p in poly], [(*p, z1 - c) for p in poly], [(*p, z1) for p in q]], side, bottom, top or side)

    def band(self, poly, z0, z1, out, mat, c=0.0, top=None, bottom=None):
        """Belt course that sticks out of a wall by `out`."""
        poly = ccw(poly); o = offset(poly, out)
        i = offset(poly, out - c) if c else o
        R = lambda p, z: [(*q, z) for q in p]
        if c:
            self.loft([R(poly, z0), R(i, z0), R(o, z0 + c), R(o, z1 - c), R(i, z1), R(poly, z1)], [bottom or mat, mat, mat, mat, top or mat])
        else:
            self.loft([R(poly, z0), R(o, z0), R(o, z1), R(poly, z1)], [bottom or mat, mat, top or mat])

    def tube(self, p, q, r, n, mat, r2=None, caps=False, a0=0.0):
        p, q = Vector(p), Vector(q); d = (q - p)
        if d.length < 1e-6:
            return
        d.normalize(); u = d.cross(Vector((0, 0, 1)))
        if u.length < 1e-3:
            u = Vector((1, 0, 0))
        u.normalize(); w = d.cross(u); r2 = r if r2 is None else r2
        R = lambda c, k: [tuple(c + u * (k * math.cos(a0 + TAU * i / n)) + w * (k * math.sin(a0 + TAU * i / n))) for i in range(n)]
        self.loft([R(p, r), R(q, r2)], mat, mat if caps else None, mat if caps else None)

    def beam(self, p, q, w, h, mat):
        """Square bar between two points (w sideways, h along its up)."""
        p, q = Vector(p), Vector(q); d = (q - p).normalized()
        u = d.cross(Vector((0, 0, 1)))
        u = Vector((1, 0, 0)) if u.length < 1e-3 else u.normalized()
        t = d.cross(u).normalized()  # u, t, d right-handed, else every face looks inwards
        R = lambda c: [tuple(c + u * a * w / 2 + t * b * h / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        self.loft([R(p), R(q)], mat, mat, mat)

    def polytube(self, pts, r, n, mat, closed=False):
        """Round bar along a polyline (mitred joints)."""
        P = [Vector(p) for p in pts]; k = len(P); rings = []; ref = None
        for i in range(k):
            a = P[i - 1] if (i or closed) else P[i]
            b = P[(i + 1) % k] if (i < k - 1 or closed) else P[i]
            d = (b - a).normalized()
            if ref is None:
                ref = d.cross(Vector((0, 0, 1)))
                ref = Vector((1, 0, 0)) if ref.length < 1e-3 else ref.normalized()
            u = (ref - d * ref.dot(d)).normalized(); w = d.cross(u); ref = u
            rings.append([tuple(P[i] + u * (r * math.cos(TAU * j / n)) + w * (r * math.sin(TAU * j / n))) for j in range(n)])
        if closed:
            rings.append(rings[0])
        self.loft(rings, mat, None if closed else mat, None if closed else mat)

    # -- windows -----------------------------------------------------------------------------------------------------
    def pane(self, pts, lit=.4, h=0.5, lit_mat='window_lit', dark='glass'):
        r = self.rnd.random()
        m = lit_mat if self.rnd.random() < lit else dark
        self.face(pts, m, [(r, h)] * len(pts))

    def facade(self, a, b, z0, z1, cols, rows, wall='wall', depth=.25, lit=.4, reveal=None, h0=None, h1=None,
               frame=None, mull=0, dark='glass', split=False):
        """Wall from plan point a to b (outside on the right hand) with real openings, no overlapping faces.

        cols = [(u0, u1)] metres along the wall, rows = [(z0, z1)] absolute. frame = slot of a thin frame round each
        window (flat, in the plane of the glass), mull = number of vertical bars.
        """
        a, b = Vector(a), Vector(b); L = (b - a).length; d = (b - a) / L; nrm = Vector((d.y, -d.x))
        h0, h1 = z0 if h0 is None else h0, z1 if h1 is None else h1
        P = lambda u, z, e=0.0: (a.x + d.x * u - nrm.x * e, a.y + d.y * u - nrm.y * e, z)
        cols, rows = sorted(cols), sorted(rows); reveal = reveal or wall
        us = [0.0] + [u for c in cols for u in c] + [L]
        def solid(za, zb):
            if zb - za < 1e-4:
                return
            if split:
                for i in range(len(us) - 1):
                    if us[i + 1] - us[i] > 1e-4:
                        self.face([P(us[i], za), P(us[i + 1], za), P(us[i + 1], zb), P(us[i], zb)], wall)
            else:
                self.face([P(0, za), P(L, za), P(L, zb), P(0, zb)], wall)
        z = z0
        for r0, r1 in rows:
            solid(z, r0)
            u = 0.0
            for c0, c1 in cols:
                if c0 - u > 1e-4:
                    self.face([P(u, r0), P(c0, r0), P(c0, r1), P(u, r1)], wall)
                e = depth
                if e:
                    self.face([P(c0, r0), P(c1, r0), P(c1, r0, e), P(c0, r0, e)], reveal)
                    self.face([P(c1, r0), P(c1, r1), P(c1, r1, e), P(c1, r0, e)], reveal)
                    self.face([P(c1, r1), P(c0, r1), P(c0, r1, e), P(c1, r1, e)], reveal)
                    self.face([P(c0, r1), P(c0, r0), P(c0, r0, e), P(c0, r1, e)], reveal)
                hh = ((r0 + r1) / 2 - h0) / max(1e-3, h1 - h0); right = c1
                if frame:
                    t = min(.12, (c1 - c0) * .12)
                    o = [(c0, r0), (c1, r0), (c1, r1), (c0, r1)]; i_ = [(c0 + t, r0 + t), (c1 - t, r0 + t), (c1 - t, r1 - t), (c0 + t, r1 - t)]
                    for k in range(4):
                        j = (k + 1) % 4
                        self.face([P(*o[k], e), P(*o[j], e), P(*i_[j], e), P(*i_[k], e)], frame)
                    c0, c1, r0_, r1_ = c0 + t, c1 - t, r0 + t, r1 - t
                else:
                    r0_, r1_ = r0, r1
                if mull:
                    w, t = (c1 - c0) / (mull + 1), .05
                    rr, mm = self.rnd.random(), ('window_lit' if self.rnd.random() < lit else dark)
                    x = c0
                    for k in range(mull + 1):
                        xe = c0 + w * (k + 1) - (t if k < mull else 0)
                        self.face([P(x, r0_, e), P(xe, r0_, e), P(xe, r1_, e), P(x, r1_, e)], mm, [(rr, hh)] * 4)
                        if k < mull:
                            self.face([P(xe, r0_, e), P(xe + 2 * t, r0_, e), P(xe + 2 * t, r1_, e), P(xe, r1_, e)], frame or reveal)
                            x = xe + 2 * t
                else:
                    self.pane([P(c0, r0_, e), P(c1, r0_, e), P(c1, r1_, e), P(c0, r1_, e)], lit, hh, dark=dark)
                u = right
            if L - u > 1e-4:
                self.face([P(u, r0), P(L, r0), P(L, r1), P(u, r1)], wall)
            z = r1
        solid(z, z1)

    # -- whole-mesh ops ----------------------------------------------------------------------------------------------
    def merge(self, o):
        i = len(self.v)
        self.v += [tuple(self.mat @ Vector(p)) for p in o.v]
        flip = self.mat.determinant() < 0
        self.f += [tuple(k + i for k in (f[::-1] if flip else f)) for f in o.f]
        self.m += o.m; self.uv += o.uv
        return self

    def bevel(self, width, segments=1, angle=28):
        """Round the hard edges of this Geo (use it on a part, then merge the part)."""
        names = sorted(set(self.m)); bm = bmesh.new()
        vs = [bm.verts.new(p) for p in self.v]
        for f, m in zip(self.f, self.m):
            try:
                bm.faces.new([vs[i] for i in f]).material_index = names.index(m)
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
        bmesh.ops.bevel(bm, geom=es, offset=width, offset_type='OFFSET', segments=segments, profile=.5, affect='EDGES', clamp_overlap=True, material=-1)
        self.v, self.f, self.m, self.uv = [], [], [], []
        for f in bm.faces:
            i = len(self.v); self.v += [tuple(v.co) for v in f.verts]
            self.f.append(tuple(range(i, i + len(f.verts)))); self.m.append(names[f.material_index]); self.uv.append(None)
        bm.free()
        return self

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def to_object(self, name, colours=None, smooth=38):
        """colours = {slot: hex or full spec} overrides for this building."""
        me = bpy.data.meshes.new(name); me.from_pydata(self.v, [], self.f)
        slots = [s for s in PALETTE if s in self.m] + sorted({s for s in self.m if s not in PALETTE})
        for s in slots:
            spec = PALETTE.get(s, PALETTE['wall']); o = (colours or {}).get(s)
            if isinstance(o, str):
                spec = (o, *spec[1:])
            elif o:
                spec = o
            me.materials.append(material(s, spec))
        me.polygons.foreach_set('material_index', [slots.index(m) for m in self.m])
        uv = me.uv_layers.new(name='win')
        flat = []
        for f, u in zip(self.f, self.uv):
            for k in range(len(f)):
                flat += u[k] if u else (0.0, 0.0)
        uv.data.foreach_set('uv', flat)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
        # weld inside one material only: parts of different buildings slots keep hard borders
        for i in range(len(slots)):
            vs = list({v for f in bm.faces if f.material_index == i for v in f.verts})
            bmesh.ops.remove_doubles(bm, verts=vs, dist=2e-4)
        bm.to_mesh(me); bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(smooth))
        me.update(); me.validate()
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        return ob


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'


def stats(ob):
    me = ob.data; me.calc_loop_triangles()
    lo = [min(v.co[i] for v in me.vertices) for i in range(3)]; hi = [max(v.co[i] for v in me.vertices) for i in range(3)]
    return dict(tris=len(me.loop_triangles), slots=[m.name for m in me.materials], size=[round(h - l, 2) for l, h in zip(lo, hi)], z=[round(lo[2], 2), round(hi[2], 2)])


def export(ob, path):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_normals=True, export_texcoords=True, export_materials='EXPORT', export_animations=False,
                              export_cameras=False, export_lights=False, export_extras=False)
