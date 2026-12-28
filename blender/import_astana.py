"""Imports the 3D map of Astana into Blender (tested on 5.2). Needs only what Blender ships with.

From another script or the Python console:

    import sys; sys.path.append("/path/to/astana-3d/blender")
    from import_astana import import_city, project

    city = import_city()                                       # everything, about ten seconds
    city = import_city(center=project(76.9575, 43.2451), radius=1500)   # one district

As a script, to get a .blend:

    blender --background --python blender/import_astana.py -- --radius 5000 --save city.blend

Units are metres, X east, Y north, Z above sea level, origin at Republic Square.

The buildings are one mesh with these face attributes:
    building_id  INT    OSM way id, negative for a relation
    height       FLOAT  metres
    source       INT    0 height tag, 1 floor count, 2 estimate
    known        FLOAT  1 when the height comes from OpenStreetMap, 0 when it is an estimate
    rand         FLOAT  0..1, the same for all faces of a building
    distance     FLOAT  metres from `center` to the building
    kind         INT    index in KINDS
    in_city      FLOAT  1 inside the administrative boundary
    roof         FLOAT  1 on roofs
and a corner attribute UVMap: metres along the wall, metres above the ground (for windows).
"""

import gzip
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"  # terrain, lines and areas
TILES = ROOT / "public" / "data"  # buildings, shared with the browser
KINDS = ("house", "flats", "shop", "office", "industry", "school", "health", "faith", "garage", "shed", "canopy", "other")
SKIRT = 3.0  # walls go this far below the lowest corner, so that no house hangs over a slope

# ------------------------------------------------------------------ projection (see shared/projection.ts)

LAT0, LON0 = 51.1283, 71.4304
_A, _F = 6378137.0, 1 / 298.257223563
_N = _F / (2 - _F)
_RECT = _A / (1 + _N) * (1 + _N**2 / 4 + _N**4 / 64)
_ALPHA = (_N / 2 - 2 * _N**2 / 3 + 5 * _N**3 / 16, 13 * _N**2 / 48 - 3 * _N**3 / 5, 61 * _N**3 / 240)
_E2 = 2 * math.sqrt(_N) / (1 + _N)


def _forward(lon, lat):
    s = math.sin(math.radians(lat))
    t = math.sinh(math.atanh(s) - _E2 * math.atanh(_E2 * s))
    dl = math.radians(lon - LON0)
    xi = math.atan2(t, math.cos(dl))
    eta = math.atanh(math.sin(dl) / math.hypot(1, t))
    e = eta + sum(a * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, a in enumerate(_ALPHA, 1))
    n = xi + sum(a * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, a in enumerate(_ALPHA, 1))
    return _RECT * e, _RECT * n


def project(lon, lat):
    """WGS84 degrees to local metres."""
    e, n = _forward(lon, lat)
    return e, n - _forward(LON0, LAT0)[1]


# ------------------------------------------------------------------ files (see shared/container.ts)

_SIZE = {"u8": 1, "i8": 1, "u16": 2, "i16": 2, "u32": 4, "i32": 4}


class File:
    def __init__(self, path):
        raw = Path(path).read_bytes()
        self.raw = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
        magic, length = struct.unpack_from("<4sI", self.raw)
        if magic != b"ALM1":
            raise ValueError(f"{path} is not an ALM1 file")
        self.header = json.loads(self.raw[8 : 8 + length])
        self.body = 8 + length

    def raw_column(self, name):
        s = self.header["arrays"][name]
        size = _SIZE[s["type"]]
        planes = np.frombuffer(self.raw, np.uint8, s["n"] * size, self.body + s["at"]).reshape(size, s["n"])
        v = planes[0].astype(np.int64)
        for b in range(1, size):
            v |= planes[b].astype(np.int64) << (8 * b)
        if s["type"][0] == "i":
            v = (v >> 1) ^ -(v & 1)
        if s.get("delta"):
            v = np.cumsum(v)
        return v + s.get("bias", 0)

    def column(self, name):
        """The array in metres, or the plain numbers when it has no scale."""
        v = self.raw_column(name)
        scale = self.header["arrays"][name].get("scale")
        return v * scale if scale else v


class Ground:
    """The elevation grid; `at` gives the height of the drawn triangles, not a smoother surface."""

    def __init__(self, data=DATA):
        f = File(data / "terrain.bin")
        h = f.header
        self.west, self.south = h["origin"]
        self.step, self.cols, self.rows = h["step"], h["cols"], h["rows"]
        self.z = np.cumsum(np.cumsum(f.raw_column("z").reshape(self.rows, self.cols), axis=0), axis=1) * h["arrays"]["z"]["scale"]

    def at(self, x, y):
        fx = np.clip((x - self.west) / self.step, 0, self.cols - 1.001)
        fy = np.clip((y - self.south) / self.step, 0, self.rows - 1.001)
        i, j = fx.astype(np.int64), fy.astype(np.int64)
        u, v = fx - i, fy - j
        sw, se, nw, ne = self.z[j, i], self.z[j, i + 1], self.z[j + 1, i], self.z[j + 1, i + 1]
        return np.where(u > v, sw + (se - sw) * u + (ne - se) * v, sw + (ne - nw) * u + (nw - sw) * v)


# ------------------------------------------------------------------ meshes


def _mesh(name, points, corners, starts, collection, material=None):
    """points (n, 3), corners: vertex of every loop, starts: first loop of every face."""
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", np.asarray(points, np.float32).ravel())
    mesh.loops.add(len(corners))
    mesh.loops.foreach_set("vertex_index", np.asarray(corners, np.int32))
    mesh.polygons.add(len(starts))
    mesh.polygons.foreach_set("loop_start", np.asarray(starts, np.int32))
    mesh.update(calc_edges=True)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if material:
        mesh.materials.append(material)
    return obj


def _face_attribute(mesh, name, values):
    kind = "INT" if np.issubdtype(values.dtype, np.integer) else "FLOAT"
    mesh.attributes.new(name, kind, "FACE").data.foreach_set("value", values.astype(np.int32 if kind == "INT" else np.float32))


def _uv(mesh, uv):
    mesh.uv_layers.new(name="UVMap").uv.foreach_set("vector", np.asarray(uv, np.float32).ravel())


def _keyhole(xy, rings):
    """Roof triangles of a building with courtyards; `rings` are index arrays, the outer one first."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon

    flat = np.concatenate(rings)
    tris = np.array(tessellate_polygon([[Vector((*xy[i], 0)) for i in r] for r in rings]), np.int64).reshape(-1, 3)
    tris = flat[tris]
    a, b, c = xy[tris[:, 0]], xy[tris[:, 1]], xy[tris[:, 2]]
    down = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]) < 0
    tris[down] = tris[down][:, ::-1]
    return tris


def osm_id(ref):
    """123 or "way/123" → 123, "relation/45" → -45, the way building_id stores them."""
    if isinstance(ref, str):
        kind, number = ref.split("/")
        return -int(number) if kind == "relation" else int(number)
    return int(ref)


def read_buildings(tiles=TILES, center=(0.0, 0.0), radius=None, skip=()):
    """All buildings (or those within `radius` of `center`) as flat arrays."""
    index = json.loads((tiles / "index.json").read_text())
    size = index["tile"]
    parts = {k: [] for k in ("id", "info", "rings", "corners", "x", "y", "base", "height")}
    for t in index["tiles"]:
        if radius is not None:
            dx = max(t["x"] - center[0], 0, center[0] - t["x"] - size)
            dy = max(t["y"] - center[1], 0, center[1] - t["y"] - size)
            if math.hypot(dx, dy) > radius + 200:
                continue
        f = File(tiles / "buildings" / f"{t['key']}.bin")
        ox, oy = f.header["origin"]
        for k in parts:
            v = f.column(k)
            parts[k].append(v + ox if k == "x" else v + oy if k == "y" else v)
    b = {k: np.concatenate(v) if v else np.zeros(0) for k, v in parts.items()}
    ring_owner = np.repeat(np.arange(len(b["id"])), b["rings"])
    corner_owner = np.repeat(ring_owner, b["corners"])
    n = np.maximum(np.bincount(corner_owner, minlength=len(b["id"])), 1)
    cx = np.bincount(corner_owner, b["x"], len(n)) / n
    cy = np.bincount(corner_owner, b["y"], len(n)) / n
    b["distance"] = np.hypot(cx - center[0], cy - center[1])
    keep = np.ones(len(n), bool)
    if radius is not None:
        keep &= b["distance"] <= radius
    if len(skip):
        keep &= ~np.isin(b["id"], np.array([osm_id(s) for s in skip], np.int64))
    if not keep.all():
        ring_keep, corner_keep = keep[ring_owner], keep[corner_owner]
        b["x"], b["y"], b["corners"] = b["x"][corner_keep], b["y"][corner_keep], b["corners"][ring_keep]
        for k in ("id", "info", "rings", "base", "height", "distance"):
            b[k] = b[k][keep]
    return b


def _buildings(b, collection, material):
    n = len(b["x"])
    count = len(b["id"])
    ring_first = np.cumsum(b["corners"]) - b["corners"]
    ring_owner = np.repeat(np.arange(count), b["rings"])
    owner = np.repeat(ring_owner, b["corners"])
    here = np.arange(n)
    after = here + 1
    after[ring_first + b["corners"] - 1] = ring_first

    low = b["base"][owner] - SKIRT
    high = (b["base"] + b["height"])[owner]
    points = np.empty((2 * n, 3), np.float64)
    points[:n, 0] = points[n:, 0] = b["x"]
    points[:n, 1] = points[n:, 1] = b["y"]
    points[:n, 2], points[n:, 2] = low, high

    walls = np.stack([here, after, after + n, here + n], axis=1)
    length = np.hypot(b["x"][after] - b["x"], b["y"][after] - b["y"])
    run = np.cumsum(length) - length
    run -= run[np.repeat(ring_first, b["corners"])]
    tall = b["height"][owner]
    wall_uv = np.stack([run, np.full(n, -SKIRT), run + length, np.full(n, -SKIRT), run + length, tall, run, tall], axis=1).reshape(-1, 2)

    # roofs: one polygon a building, triangles where there is a courtyard
    first_ring = np.cumsum(b["rings"]) - b["rings"]
    plain = b["rings"] == 1
    roof_corner = plain[owner]
    roof_size = b["corners"][first_ring[plain]]
    loops = [walls.ravel(), here[roof_corner] + n]
    sizes = [np.full(n, 4), roof_size]
    owners = [owner, np.flatnonzero(plain)]
    xy = points[:n, :2]
    for k in np.flatnonzero(~plain):
        rings = [np.arange(ring_first[r], ring_first[r] + b["corners"][r]) for r in range(first_ring[k], first_ring[k] + b["rings"][k])]
        tris = _keyhole(xy, rings)
        loops.append(tris.ravel() + n)
        sizes.append(np.full(len(tris), 3))
        owners.append(np.full(len(tris), k))
    loops, sizes, face_owner = np.concatenate(loops), np.concatenate(sizes), np.concatenate(owners)
    obj = _mesh("Buildings", points, loops, np.cumsum(sizes) - sizes, collection, material)

    mesh = obj.data
    mesh.shade_flat()
    info = b["info"].astype(np.int64)
    source = info & 3
    # the same fraction for a building in every import: a hash of its OSM id
    rand = np.modf(np.abs(b["id"]) * 0.6180339887498949)[0]
    for name, values in {
        "building_id": b["id"].astype(np.int64),
        "height": b["height"],
        "source": source,
        "known": (source < 2).astype(np.float64),
        "rand": rand,
        "distance": b["distance"],
        "kind": info >> 4,
        "in_city": ((info >> 2) & 1).astype(np.float64),
    }.items():
        _face_attribute(mesh, name, values[face_owner])
    _face_attribute(mesh, "roof", (np.arange(len(face_owner)) >= n).astype(np.float64))
    _uv(mesh, np.concatenate([wall_uv, points[loops[4 * n :] , :2]]))
    return obj


def _terrain(ground, step, center, radius, collection, material):
    s = max(int(round(step / ground.step)), 1)
    x = ground.west + np.arange(0, ground.cols, s) * ground.step
    y = ground.south + np.arange(0, ground.rows, s) * ground.step
    z = ground.z[::s, ::s]
    if radius is not None:
        i = np.flatnonzero(np.abs(x - center[0]) <= radius + step)
        j = np.flatnonzero(np.abs(y - center[1]) <= radius + step)
        x, y, z = x[i[0] : i[-1] + 1], y[j[0] : j[-1] + 1], z[j[0] : j[-1] + 1, i[0] : i[-1] + 1]
    cols, rows = len(x), len(y)
    points = np.stack([np.tile(x, rows), np.repeat(y, cols), z.ravel()], axis=1)
    k = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)[None]).ravel()
    # starting at the south-west corner makes Blender split the quad along the same diagonal as `Ground.at`
    quads = np.stack([k, k + 1, k + cols + 1, k + cols], axis=1)
    obj = _mesh("Terrain", points, quads.ravel(), np.arange(len(quads)) * 4, collection, material)
    obj.data.polygons.foreach_set("use_smooth", np.ones(len(quads), bool))
    return obj


WIDTH = {"motorway": 14, "trunk": 13, "primary": 13, "secondary": 11, "tertiary": 9, "street": 6.5, "service": 4, "pedestrian": 6, "rail": 3, "aerialway": 1.2, "river": 9, "stream": 3, "canal": 5}
ROADS = ("motorway", "trunk", "primary", "secondary", "tertiary", "street", "service", "pedestrian")


def _ribbons(name, lines, classes, ground, center, radius, lift, collection, material, piece=25.0):
    """Polylines of the given classes as strips that follow the ground."""
    names = lines.header["classes"]
    cls, count = lines.raw_column("class"), lines.raw_column("points")
    lanes, flags = lines.raw_column("lanes"), lines.raw_column("flags")
    x, y = lines.column("x"), lines.column("y")
    wanted = np.isin(cls, [names.index(c) for c in classes]) & ((flags & 2) == 0)
    owner = np.repeat(np.arange(len(cls)), count)
    if radius is not None:
        near = np.hypot(x - center[0], y - center[1]) <= radius
        wanted &= np.bincount(owner, near, len(cls)) > 0
    keep = wanted[owner]
    x, y, owner = x[keep], y[keep], owner[keep]
    if len(x) < 2:
        return None

    # split long segments, so that the strip bends with the ground
    same = owner[1:] == owner[:-1]
    length = np.hypot(np.diff(x), np.diff(y))
    parts = np.where(same, np.maximum(np.ceil(length / piece), 1), 1).astype(np.int64)
    parts = np.append(parts, 1)
    src = np.repeat(np.arange(len(x)), parts)
    t = (np.arange(len(src)) - np.repeat(np.cumsum(parts) - parts, parts)) / np.repeat(parts, parts)
    nxt = np.minimum(src + 1, len(x) - 1)
    px, py, po = x[src] + (x[nxt] - x[src]) * t, y[src] + (y[nxt] - y[src]) * t, owner[src]

    link = po[1:] == po[:-1]
    dx, dy = np.diff(px), np.diff(py)
    d = np.maximum(np.hypot(dx, dy), 1e-6)
    ux, uy = np.where(link, dx / d, 0), np.where(link, dy / d, 0)
    tx, ty = np.append(ux, 0) + np.insert(ux, 0, 0), np.append(uy, 0) + np.insert(uy, 0, 0)
    size = np.maximum(np.hypot(tx, ty), 1e-6)
    miter = np.minimum(2 / size, 1.6)  # wider in a bend, so that the strip keeps its width
    width = np.array([WIDTH[c] for c in names])[cls]
    width = np.where((lanes > 0) & (cls < 6), np.clip(lanes * 3.4 + 1, 5, 24), width)
    half = width[po] / 2 * miter
    nx, ny = -ty / size * half, tx / size * half
    lx, ly, rx, ry = px + nx, py + ny, px - nx, py - ny
    n = len(px)
    top = lift + 0.04 * (len(names) - cls[po])  # big roads over small ones
    points = np.empty((2 * n, 3))
    points[:n] = np.stack([lx, ly, ground.at(lx, ly) + top], axis=1)
    points[n:] = np.stack([rx, ry, ground.at(rx, ry) + top], axis=1)

    a = np.flatnonzero(link)
    quads = np.stack([a + n, a + 1 + n, a + 1, a], axis=1)
    obj = _mesh(name, points, quads.ravel(), np.arange(len(quads)) * 4, collection, material)
    run = np.insert(np.cumsum(np.where(link, d, 0)), 0, 0)
    w = width[po[a]]
    _uv(obj.data, np.stack([run[a], 0 * w, run[a + 1], 0 * w, run[a + 1], w, run[a], w], axis=1).reshape(-1, 2))
    _face_attribute(obj.data, "road_class", cls[po[a]])
    _face_attribute(obj.data, "width", w.astype(np.float64))
    return obj


def _areas(name, areas, classes, ground, center, radius, lift, collection, material):
    x, y, index = areas.column("x"), areas.column("y"), areas.raw_column("index").reshape(-1, 3)
    pick = [areas.header["ranges"][c] for c in classes]
    tris = np.concatenate([index[a : a + n] for a, n in pick])
    if radius is not None:
        tris = tris[np.hypot(x[tris[:, 0]] - center[0], y[tris[:, 0]] - center[1]) <= radius]
    if not len(tris):
        return None
    used, tris = np.unique(tris, return_inverse=True)
    x, y = x[used], y[used]
    points = np.stack([x, y, ground.at(x, y) + lift], axis=1)
    return _mesh(name, points, tris.ravel(), np.arange(len(tris.reshape(-1, 3))) * 3, collection, material)


def import_city(
    center=None,
    radius=None,
    *,
    buildings=True,
    terrain=True,
    roads=True,
    water=True,
    parks=True,
    terrain_step=30,
    terrain_radius=None,
    skip=(),
    materials=None,
    collection="Astana",
):
    """Builds the city and returns a dict of objects: terrain, buildings, roads, rails, cables, water, rivers, parks.

    center          local metres, use project(lon, lat); the middle of the map by default
    radius          metres; None is the whole map. The terrain is not cut unless terrain_radius is given,
                    because the steppe goes on for 15 km around the centre
    terrain_step    30 is the full grid (4 million quads), 60 or 90 are lighter
    skip            OSM ids of buildings to leave out: 123, "way/123", "relation/45" (or -45)
    materials       dict with any of the keys terrain, buildings, roads, water, parks
    collection      name of the collection to fill
    """
    center = tuple(center) if center else (0.0, 0.0)
    mat = materials or {}
    target = bpy.data.collections.get(collection) or bpy.data.collections.new(collection)
    if target.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(target)
    ground = Ground()
    out = {}
    if terrain:
        out["terrain"] = _terrain(ground, terrain_step, center, terrain_radius, target, mat.get("terrain"))
    if buildings:
        out["buildings"] = _buildings(read_buildings(TILES, center, radius, skip), target, mat.get("buildings"))
    if roads or water:
        lines = File(DATA / "lines.bin")
        if roads:
            out["roads"] = _ribbons("Roads", lines, ROADS, ground, center, radius, 0.3, target, mat.get("roads"))
            out["rails"] = _ribbons("Rails", lines, ("rail",), ground, center, radius, 0.3, target, mat.get("roads"))
        if water:
            out["rivers"] = _ribbons("Rivers", lines, ("river", "stream", "canal"), ground, center, radius, 0.2, target, mat.get("water"))
    if water or parks:
        areas = File(DATA / "areas.bin")
        if water:
            out["water"] = _areas("Water", areas, ("water",), ground, center, radius, 0.25, target, mat.get("water"))
        if parks:
            out["parks"] = _areas("Parks", areas, ("park", "wood", "grass", "cemetery"), ground, center, radius, 0.12, target, mat.get("parks"))
    return {k: v for k, v in out.items() if v}


def _main(argv):
    import argparse
    import time

    p = argparse.ArgumentParser(prog="import_astana.py")
    p.add_argument("--center", nargs=2, type=float, metavar=("LON", "LAT"))
    p.add_argument("--radius", type=float)
    p.add_argument("--terrain-step", type=float, default=30)
    p.add_argument("--save", help="write a .blend here")
    a = p.parse_args(argv)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t = time.perf_counter()
    objects = import_city(project(*a.center) if a.center else None, a.radius, terrain_step=a.terrain_step)
    print(f"imported in {time.perf_counter() - t:.1f} s")
    for name, obj in objects.items():
        print(f"  {name:10} {len(obj.data.vertices):>9} vertices {len(obj.data.polygons):>9} faces")
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(a.save).resolve()))


if __name__ == "__main__":
    _main(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
