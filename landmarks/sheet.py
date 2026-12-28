"""Render the check sheet of a landmark from its GLB (what the web and the film will really load).

    Blender -b --factory-startup -P landmarks/sheet.py -- <id>[_hi] <temp dir> [view ...]
    python3 landmarks/sheet.py <id> <temp dir>            # joins the views into sheets/<id>.jpg (needs Pillow)

Views: front side quarter top night close, plus the ones a model lists in SHOTS = {name: dict(az, el, dist, lens, target, size, z, shift, zoom, night, sun)}.
Angles are in degrees: az = where the camera stands, 0 = in front of the model (its -Y side), counter-clockwise from above.
"""
import math, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
VIEWS = ['front', 'side', 'quarter', 'top', 'night', 'close']


def join(mid, tmp):
    """Two rows of three: front, side, quarter / top, night, close (a model names its own `close` view in SHOTS)."""
    from PIL import Image
    ims = [Image.open(f) for v in VIEWS if (f := pathlib.Path(tmp) / f'{mid}_{v}.png').exists()]
    ims = [i.convert('RGB') for i in ims]
    W, gap = 2400, 8
    rows = []
    for r in (ims[:3], ims[3:]):
        k = (W - gap * (len(r) - 1)) / sum(i.width / i.height for i in r)
        rows.append([i.resize((round(i.width / i.height * k), round(k)), Image.LANCZOS) for i in r])
    sh = Image.new('RGB', (W, sum(r[0].height for r in rows) + gap), 'white'); y = 0
    for r in rows:
        x = 0
        for i in r:
            sh.paste(i, (x, y)); x += i.width + gap
        y += r[0].height + gap
    out = HERE / 'sheets' / f'{mid}.jpg'; out.parent.mkdir(exist_ok=True)
    for q in (90, 84, 78, 72, 64):
        sh.save(out, quality=q, optimize=True)
        if out.stat().st_size < 395_000:
            break
    print(out, sh.size, out.stat().st_size // 1024, 'KB')


def terrain(meta, span=1500, step=20):
    """Ground of the map round a model that stands in the mountains: the repository's elevation grid in the frame of the model."""
    import numpy as np
    sys.path.insert(0, str(HERE.parent / 'blender'))
    from import_astana import Ground, project
    n = 2 * span // step + 1; a = np.linspace(-span, span, n); x, y = np.meshgrid(a, a); t = math.radians(meta['rotation_deg']); x0, y0 = project(meta['lon'], meta['lat'])
    g = Ground(); z = g.at(x0 + x * math.cos(t) - y * math.sin(t), y0 + x * math.sin(t) + y * math.cos(t)) - float(g.at(np.array(x0), np.array(y0)))
    quads = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)]
    return np.stack([x, y, z], -1).reshape(-1, 3).tolist(), quads


def render(mid, tmp, want):
    import bpy
    from mathutils import Vector
    sys.path[:0] = [str(HERE), str(HERE / 'models')]
    import importlib
    base = mid.removesuffix('_hi')
    mod = importlib.import_module(base)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(HERE / 'out' / f'{mid}.glb'))
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    pts = [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
    pts = [v for v in pts if v.z >= -.01]                    # foundations do not count
    lo = Vector([min(v[i] for v in pts) for i in range(3)]); hi = Vector([max(v[i] for v in pts) for i in range(3)])
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 24
    for k, v in (('use_raytracing', False), ('shadow_ray_count', 2), ('shadow_step_count', 8)):
        if hasattr(sc.eevee, k):
            setattr(sc.eevee, k, v)
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'
    # ground
    size = (hi - lo).length * 12; hills = getattr(mod, 'TERRAIN', False)
    me = bpy.data.meshes.new('ground'); v, f = terrain(mod.META) if hills else ([(-size, -size, 0), (size, -size, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)])
    me.from_pydata(v, [], f); me.shade_smooth()
    gr = bpy.data.objects.new('ground', me); sc.collection.objects.link(gr)
    gm = bpy.data.materials.new('ground'); gb = next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    gb.inputs['Roughness'].default_value = 1; me.materials.append(gm); soil = (.33, .36, .30, 1)
    if hills:                                                # the hillside goes on in the colour of the model's own ground
        from kit import srgb
        soil = tuple(srgb(mod.COLOURS['ground'][0]))[:3] + (1,)
    w = bpy.data.worlds.new('w'); sc.world = w
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg is None:
        bg = w.node_tree.nodes.new('ShaderNodeBackground'); out = w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0], out.inputs[0])
    sun = bpy.data.lights.new('sun', 'SUN'); sun.angle = math.radians(1.5)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    cam.clip_start, cam.clip_end = .5, size * 4
    emits = {}
    for m in bpy.data.materials:
        for n in (m.node_tree.nodes if m.node_tree else []):
            if n.type == 'BSDF_PRINCIPLED' and m.name != 'ground':
                emits[m.name] = (n, n.inputs['Emission Strength'].default_value)
    shots = {'front': dict(az=0, el=4), 'side': dict(az=90, el=4), 'quarter': dict(az=-38, el=16), 'top': dict(az=0, el=89.9), 'night': dict(az=-38, el=10, night=True), 'close': dict(az=28, el=2)}
    for k, v in getattr(mod, 'SHOTS', {}).items():
        shots[k] = {**shots.get(k, {}), **v}
    ctr = (lo + hi) / 2
    for name in want or VIEWS:
        s = shots[name]; night = s.get('night', False)
        dim = hi - lo
        W, H = s.get('size', (640, 960) if dim.z > 1.35 * max(dim.x, dim.y) else (960, 760))
        sc.render.resolution_x, sc.render.resolution_y = W, H
        lens = s.get('lens', 70); cam.lens = lens; cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36
        fx = 36 / lens / 2; fy = fx * H / W
        a, e = math.radians(s['az'] - 90), math.radians(s['el'])
        d = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
        tgt = Vector(s['target']) if 'target' in s else ctr.copy()
        fwd = -d; right = Vector((-math.sin(a), math.cos(a), 0)); up = right.cross(fwd)
        if 'dist' in s:
            dist = s['dist']
        else:
            corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
            dist = max(max(abs((c - tgt).dot(right)) / fx, abs((c - tgt).dot(up)) / fy) - (c - tgt).dot(fwd) for c in corners) * 1.05 * s.get('zoom', 1)
        co.location = tgt + d * dist
        if co.location.z < 1.6 and s['el'] < 20 and not hills:
            co.location.z = 1.6
        if 'z' in s:                                         # eye level of a photographer
            co.location.z = s['z']
        dirv = tgt - co.location
        co.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler() if s['el'] < 89 else (0, 0, math.radians(s['az']))
        if s.get('shift'):                                   # architectural lens: keep verticals vertical, look level
            co.rotation_euler = (math.radians(90), 0, math.radians(s['az'])); cam.shift_y = (tgt.z - co.location.z) / dist * lens / 36
        else:
            cam.shift_y = 0
        saz = math.radians(s['az'] - 90 + s.get('sun', 48)); sel = math.radians(40)
        sd = Vector((math.cos(sel) * math.cos(saz), math.cos(sel) * math.sin(saz), math.sin(sel)))
        so.rotation_euler = (-sd).to_track_quat('-Z', 'Y').to_euler()
        if night:
            sun.energy, sun.color = .22, (.55, .68, 1); bg.inputs[0].default_value = (.010, .017, .045, 1); bg.inputs[1].default_value = 1
            gb.inputs['Base Color'].default_value = (.05, .06, .08, 1)
        else:
            sun.energy, sun.color = 3.1, (1, .955, .88); bg.inputs[0].default_value = (.62, .69, .80, 1); bg.inputs[1].default_value = .85
            gb.inputs['Base Color'].default_value = soil
        for m, (n, p) in emits.items():
            n.inputs['Emission Strength'].default_value = p if night else 0
        sc.render.filepath = str(pathlib.Path(tmp) / f'{mid}_{name}.png')
        bpy.ops.render.render(write_still=True)
        print('VIEW', name, sc.render.filepath, flush=True)


if __name__ == '__main__':
    if '--' in sys.argv:
        a = sys.argv[sys.argv.index('--') + 1:]
        render(a[0], a[1], a[2:])
    else:
        join(sys.argv[1], sys.argv[2])
