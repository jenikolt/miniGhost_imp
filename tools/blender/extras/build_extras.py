# miniGhost · tools/blender/extras/build_extras.py
# Сборка новых GLB в запущенном Blender (MCP): python tools/blender/mcp_client.py exec tools/blender/extras/build_extras.py
# Работает в отдельной временной сцене; чужие данные не трогает и .blend не сохраняет.
# Фильтр моделей: файл qa/_extras/only.txt (ключи через пробел) — собрать только их.
import bpy, sys, os, json, importlib
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
if HERE not in sys.path: sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import mgx; importlib.reload(mgx)
REG = {}
for n in ('items', 'house_west', 'house_east', 'creatures'):
    if os.path.exists(os.path.join(HERE, n + '.py')):
        m = __import__(n); importlib.reload(m); REG.update(m.MODELS)
only = os.path.join(ROOT, 'qa', '_extras', 'only.txt')
if os.path.exists(only):
    keys = open(only).read().split(); REG = {k: v for k, v in REG.items() if k in keys}


def lin(h):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))


SETS = ('objects', 'meshes', 'materials', 'collections', 'scenes', 'images', 'node_groups')
snap = lambda: {k: {d.name for d in getattr(bpy.data, k)} for k in SETS}
before = snap(); window = bpy.context.window; host = window.scene
mine = []; mats = {}; report = {}
scene = bpy.data.scenes.new('mgx_tmp_scene'); mine_scene = scene
try:
    window.scene = scene
    def material(name):
        if name in mats: return mats[name]
        v = mgx.PAL[name]; hexv, em, k = v if isinstance(v, tuple) else (v, None, 0)
        m = bpy.data.materials.new('mgx_' + name); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*lin(hexv), 1); b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = .85
        if em: b.inputs['Emission Color'].default_value = (*lin(em), 1); b.inputs['Emission Strength'].default_value = k
        m.use_backface_culling = True; mats[name] = m; return m
    for key, fn in REG.items():
        parts = fn(); objs = []; tri = 0; lo, hi = [9] * 3, [-9] * 3; used = set()
        for p in parts:
            verts, faces, ids, names = [], [], [], []
            for mat, *t in p.tris:
                if mat not in names: names.append(mat)
                ids.append(names.index(mat)); faces.append((len(verts), len(verts) + 1, len(verts) + 2))
                for v in t:
                    for i in range(3): lo[i] = min(lo[i], v[i]); hi[i] = max(hi[i], v[i])
                    q = mgx.sub(v, p.pivot); verts.append((q[0], -q[2], q[1]))
            me = bpy.data.meshes.new('mgx_' + key + '__' + p.name); me.from_pydata(verts, [], faces)
            for n in names: me.materials.append(material(n))
            me.polygons.foreach_set('material_index', ids); me.polygons.foreach_set('use_smooth', [False] * len(faces)); me.update()
            ob = bpy.data.objects.new('mgx_' + key + '__' + p.name, me); ob.location = (p.pivot[0], -p.pivot[2], p.pivot[1])
            scene.collection.objects.link(ob); objs.append(ob); mine.append((ob, me)); tri += len(faces); used |= set(names)
        for o in scene.objects: o.select_set(o in objs)
        scene.view_layers[0].objects.active = objs[0]; scene.view_layers[0].update()
        path = os.path.join(ROOT, 'assets', 'models', key + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_normals=True, export_texcoords=False,
                                  export_materials='EXPORT', export_animations=False, export_cameras=False, export_lights=False, export_skins=False, export_morph=False, export_extras=False, export_vertex_color='NONE', check_existing=False)
        report[key] = {'triangles': tri, 'materials': len(used), 'nodes': [p.name for p in parts], 'pivots': {p.name: [round(v, 4) for v in p.pivot] for p in parts},
                       'min': [round(v, 3) for v in lo], 'max': [round(v, 3) for v in hi], 'bytes': os.path.getsize(path)}
finally:
    window.scene = host
    for ob, me in mine:
        bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me, do_unlink=True)
    for m in mats.values(): bpy.data.materials.remove(m, do_unlink=True)
    bpy.data.scenes.remove(scene)
    after = snap()
    OUT['cleanup'] = {'host_scene': window.scene.name, 'added': {k: sorted(after[k] - before[k]) for k in SETS if after[k] - before[k]}, 'lost': {k: sorted(before[k] - after[k]) for k in SETS if before[k] - after[k]}, 'dirty': bpy.data.is_dirty, 'saved': False}
rp = os.path.join(HERE, 'extras_report.json'); old = json.load(open(rp)) if os.path.exists(rp) else {}
old.update(report); json.dump(dict(sorted(old.items())), open(rp, 'w'), indent=1)
OUT['models'] = {k: (v['triangles'], v['materials'], v['min'], v['max'], v['bytes']) for k, v in report.items()}
