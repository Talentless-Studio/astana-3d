"""Build the landmark models and write GLB files plus landmarks.json.

    Blender -b --factory-startup -P landmarks/build.py -- [id ...] [--hi]

Without ids every model in models/ is built. `--hi` also writes <id>_hi.glb for models that have a finer version.
"""
import fcntl, importlib, json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / 'models')]
import kit  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
hi = '--hi' in args
ids = [a for a in args if not a.startswith('--')] or sorted(p.stem for p in (HERE / 'models').glob('*.py') if not p.stem.startswith('_'))
OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
index = HERE / 'landmarks.json'
data = {}
ORDER = ['bayterek', 'khan_shatyr', 'ak_orda', 'peace_palace', 'hazret_sultan', 'nur_alem', 'main_mosque', 'kazakh_eli', 'abu_dhabi_plaza',
         'triumph_of_astana']

for mid in ids:
    mod = importlib.import_module(mid)
    for fine in ([False, True] if hi and getattr(mod, 'HAS_HI', True) else [False]):
        kit.reset()
        ob = mod.build(fine).to_object(mid, mod.COLOURS, getattr(mod, 'SMOOTH', 38))
        path = OUT / f"{mid}{'_hi' if fine else ''}.glb"
        kit.export(ob, path)
        st = kit.stats(ob)
        print('BUILT', path.name, st['tris'], 'tris', round(path.stat().st_size / 1024), 'KB', 'size', st['size'], 'z', st['z'], st['slots'], flush=True)
        if not fine:
            m = mod.META
            data[mid] = {'id': mid, **{k: m[k] for k in ('name_kk', 'name_ru', 'name_en', 'lon', 'lat', 'rotation_deg', 'height_m', 'osm_ids')},
                         'glb': f'landmarks/out/{mid}.glb', 'triangles': st['tris'], 'slots': st['slots']}
        else:
            data[mid]['glb_hi'] = f'landmarks/out/{mid}_hi.glb'; data[mid]['triangles_hi'] = st['tris']
with open(index, 'a+') as f:                                                 # two builds may run at once
    fcntl.flock(f, fcntl.LOCK_EX); f.seek(0)
    old = {d['id']: d for d in json.loads(f.read() or '[]')}
    for k, v in data.items():
        same = old.get(k, {}).get('triangles') == v['triangles']
        old[k] = {**({a: b for a, b in old.get(k, {}).items() if a in ('glb_hi', 'triangles_hi')} if same else {}), **v}
    rows = sorted(old.values(), key=lambda d: ORDER.index(d['id']) if d['id'] in ORDER else 99)
    f.truncate(0); f.write(json.dumps(rows, ensure_ascii=False, indent=1) + '\n')
