# miniGhost · tools/blender/build_heroes.py
# Entry point for the running Blender MCP addon (127.0.0.1:9876).
# Builds all hero GLBs inside an isolated temporary scene and restores the host scene;
# it never saves the host .blend file and never touches existing scene objects.
import bpy
import sys
import os
import json
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT_DIR = os.path.join(ROOT, "assets", "models")
REPORT_PATH = os.path.join(HERE, "build_report.json")
os.makedirs(OUT_DIR, exist_ok=True)

from ghostmesh import hex_linear  # noqa: E402
from palette import PALETTE  # noqa: E402
from models_armor import build_armor  # noqa: E402
from models_gargoyle import build_gargoyle  # noqa: E402
from models_bust import build_bust  # noqa: E402
from models_birds import build_owl, build_raven  # noqa: E402

MODEL_SPECS = [
    {"key": "armor", "builder": build_armor, "target_height": 1.95, "center_xz": True},
    {"key": "gargoyle", "builder": build_gargoyle, "target_height": 0.85, "center_xz": False},
    {"key": "bust", "builder": build_bust, "target_height": 1.15, "center_xz": False},
    {"key": "owl", "builder": build_owl, "target_height": 0.50, "center_xz": False},
    {"key": "raven", "builder": build_raven, "target_height": 0.47, "center_xz": False},
]

TMP_SCENE_NAME = "miniGhost_heroes_BUILD_TMP"
PREFIX = "__mg_"


def make_material(export_name, spec):
    mat = bpy.data.materials.new(export_name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    rgb = hex_linear(spec["color"])
    bsdf.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    bsdf.inputs["Metallic"].default_value = float(spec.get("metallic", 0.0))
    bsdf.inputs["Roughness"].default_value = float(spec.get("roughness", 0.5))
    if "emission" in spec:
        e = hex_linear(spec["emission"])
        bsdf.inputs["Emission Color"].default_value = (e[0], e[1], e[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = float(spec.get("emission_strength", 1.0))
    # double-sided flat cards/sheets remain visible from both sides in Three.js
    mat.use_backface_culling = False
    mat.diffuse_color = (rgb[0], rgb[1], rgb[2], 1.0)
    try:
        mat.roughness = float(spec.get("roughness", 0.5))
        mat.metallic = float(spec.get("metallic", 0.0))
    except Exception:
        pass
    return mat


def build_object(mb, key, collection, created_mats):
    mesh = bpy.data.meshes.new(PREFIX + key + "_mesh")
    verts = []
    faces = []
    face_mat_keys = []
    for mat_key, a, b, c in mb.tris:
        i = len(verts)
        verts.extend((a, b, c))
        faces.append((i, i + 1, i + 2))
        face_mat_keys.append(mat_key)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    # flat shading on every triangle
    mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))

    mat_keys = sorted(set(face_mat_keys))
    mat_index = {}
    mat_names = {}
    for mi, mk in enumerate(mat_keys):
        if mk not in PALETTE:
            raise KeyError("material '%s' is not in palette" % mk)
        export_name = "%s_%s" % (key, mk)
        mat = make_material(export_name, PALETTE[mk])
        mesh.materials.append(mat)
        created_mats.append(mat)
        mat_index[mk] = mi
        mat_names[mk] = {
            "name": export_name,
            "color": PALETTE[mk]["color"],
            "metallic": PALETTE[mk].get("metallic", 0.0),
            "roughness": PALETTE[mk].get("roughness", 0.5),
            **({"emission": PALETTE[mk]["emission"], "emission_strength": PALETTE[mk]["emission_strength"]} if "emission" in PALETTE[mk] else {}),
        }
    mesh.polygons.foreach_set("material_index", [mat_index[mk] for mk in face_mat_keys])
    mesh.update()

    obj = bpy.data.objects.new(PREFIX + key, mesh)
    collection.objects.link(obj)
    obj["minighost_model"] = key
    return obj, mat_names


def export_glb(obj, path, key):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    res = bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_morph=False,
        export_skins=False,
        export_extras=False,
        export_vertex_color="NONE",
        export_all_vertex_colors=False,
        export_unused_images=False,
        export_unused_textures=False,
        check_existing=False,
    )
    obj.select_set(False)
    return sorted(res)


# =============================================================================
# isolated scene setup
# =============================================================================
orig_window = bpy.context.window
orig_scene = orig_window.scene if orig_window is not None else bpy.context.scene
orig_file = bpy.data.filepath
pre_objects = set(o.name for o in bpy.data.objects)
tmp_scene = None
tmp_coll = None
created_objs = []
created_mats = []
created_meshes = []
report = {
    "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
    "blender_version": bpy.app.version_string,
    "host_file": orig_file,
    "isolated": True,
    "models": {},
    "cleanup": {},
}

try:
    existing = bpy.data.scenes.get(TMP_SCENE_NAME)
    if existing is not None:
        bpy.data.scenes.remove(existing)
    tmp_scene = bpy.data.scenes.new(TMP_SCENE_NAME)
    tmp_coll = bpy.data.collections.new(TMP_SCENE_NAME + "_collection")
    tmp_scene.collection.children.link(tmp_coll)
    if orig_window is not None:
        orig_window.scene = tmp_scene
    else:
        bpy.context.window.scene = tmp_scene
    bpy.context.view_layer.update()

    for spec in MODEL_SPECS:
        key = spec["key"]
        t0 = time.time()
        mb = spec["builder"]()

        # normalize: put the lowest vertex on z=0 (ground plane), then scale to target height
        bounds0 = mb.bounds()
        mb.translate(0.0, 0.0, -bounds0["min"][2])
        bounds1 = mb.bounds()
        height0 = bounds1["size"][2]
        factor = float(spec["target_height"]) / height0
        mb.scale(factor)
        bounds2 = mb.bounds()

        if spec.get("center_xz"):
            cx = bounds2["center"][0]
            cy = bounds2["center"][1]
            mb.translate(-cx, -cy, 0.0)
            bounds2 = mb.bounds()

        obj, mat_names = build_object(mb, key, tmp_coll, created_mats)
        created_objs.append(obj)
        created_meshes.append(obj.data)
        bpy.context.view_layer.update()

        glb_path = os.path.join(OUT_DIR, key + ".glb")
        export_result = export_glb(obj, glb_path, key)
        b = mb.bounds()
        report["models"][key] = {
            "key": key,
            "file": "assets/models/%s.glb" % key,
            "bytes": os.path.getsize(glb_path),
            "triangles": len(mb.tris),
            "raw_vertices": mb.raw_vertex_count(),
            "source_height_before_fit": round(height0, 6),
            "fit_scale": round(factor, 6),
            "bounds_blender_xyz": {
                "min": [round(v, 5) for v in b["min"]],
                "max": [round(v, 5) for v in b["max"]],
                "size": [round(v, 5) for v in b["size"]],
                "center": [round(v, 5) for v in b["center"]],
            },
            "height_m": round(b["size"][2], 4),
            "width_m": round(b["size"][0], 4),
            "depth_m": round(b["size"][1], 4),
            "materials_used": mat_names,
            "material_tri_counts": mb.material_counts(),
            "export_op_result": export_result,
            "seconds": round(time.time() - t0, 2),
        }
        OUT["notes"].append("built %s: %d tris, %.3f m, %.1f KiB" % (key, len(mb.tris), b["size"][2], os.path.getsize(glb_path) / 1024.0))

except Exception:
    report["error"] = traceback.format_exc()
    raise
finally:
    # restore the host scene without saving anything
    try:
        if orig_window is not None and orig_scene is not None:
            orig_window.scene = orig_scene
        created_mat_names = set(m.name for m in created_mats if m is not None)
        created_mesh_names = set(m.name for m in created_meshes if m is not None)
        created_obj_names = set(o.name for o in created_objs if o is not None)
        for mat in list(bpy.data.materials):
            if mat.name in created_mat_names or mat.name.startswith(PREFIX):
                try:
                    bpy.data.materials.remove(mat, do_unlink=True)
                except Exception:
                    pass
        for mesh in list(bpy.data.meshes):
            if mesh.name in created_mesh_names or mesh.name.startswith(PREFIX):
                try:
                    bpy.data.meshes.remove(mesh, do_unlink=True)
                except Exception:
                    pass
        for name in list(bpy.data.objects.keys()):
            if name in created_obj_names or name.startswith(PREFIX):
                try:
                    bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
                except Exception:
                    pass
        if tmp_scene is not None and tmp_scene.name in bpy.data.scenes:
            try:
                bpy.data.scenes.remove(tmp_scene)
            except Exception:
                pass
        if tmp_coll is not None and tmp_coll.name in bpy.data.collections:
            try:
                bpy.data.collections.remove(tmp_coll)
            except Exception:
                pass
    except Exception as cleanup_err:
        report["cleanup"]["cleanup_error"] = str(cleanup_err)

    post_objects = set(o.name for o in bpy.data.objects)
    report["cleanup"].update({
        "scene": bpy.context.scene.name if bpy.context.scene else None,
        "restored_scene": bool(bpy.context.scene == orig_scene) if orig_scene is not None else False,
        "host_file_unchanged": bpy.data.filepath == orig_file,
        "new_objects_left": sorted(post_objects - pre_objects),
        "lost_objects": sorted(pre_objects - post_objects),
        "saved": False,
    })
    if tmp_scene is not None:
        report["cleanup"]["temp_scene_removed"] = TMP_SCENE_NAME not in bpy.data.scenes
    try:
        with open(REPORT_PATH, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=1)
    except Exception as write_err:
        OUT["notes"].append("report write failed: %s" % write_err)

OUT["report_path"] = REPORT_PATH
OUT["summary"] = {k: {"tris": v["triangles"], "height_m": v["height_m"], "bytes": v["bytes"]} for k, v in report["models"].items()}
OUT["cleanup"] = report["cleanup"]
