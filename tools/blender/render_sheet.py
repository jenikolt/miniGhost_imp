# miniGhost · tools/blender/render_sheet.py
# Blender MCP still: imports the five exported GLBs into an isolated temp scene, stages a dark
# gothic gallery with Cycles and renders qa/blender-models.render.png (composited with typography
# into qa/blender-models.png by tools/blender/compose_sheet.py). Never saves the host .blend.
import bpy
import os
import sys
import math
import json
import time
import traceback
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
QA_DIR = os.path.join(ROOT, "qa")
CFG_PATH = os.path.join(HERE, "render_cfg.json")
CFG = {
    "res_x": 1920, "res_y": 1080, "samples": 64, "denoise": True,
    "out": "qa/blender-models.render.png", "exposure": 0.45, "look": "AgX - Medium High Contrast",
}
if os.path.exists(CFG_PATH):
    try:
        CFG.update(json.load(open(CFG_PATH, "r", encoding="utf-8")))
    except Exception as e:
        OUT["notes"].append("render_cfg.json read failed: %s" % e)

OUT_PATH = os.path.join(ROOT, CFG["out"].replace("/", os.sep))
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

DATA_KINDS = ("objects", "meshes", "materials", "lights", "cameras", "worlds", "collections", "curves", "images", "node_groups", "textures")
pre = {}
for kind in DATA_KINDS:
    coll = getattr(bpy.data, kind)
    pre[kind] = set(x.name for x in coll)
pre_scenes = set(s.name for s in bpy.data.scenes)

orig_window = bpy.context.window
orig_scene = orig_window.scene if orig_window is not None else bpy.context.scene
orig_file = bpy.data.filepath
TMP_NAME = "miniGhost_heroes_RENDER_TMP"
t0 = time.time()


def srgb_to_lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexlin(h):
    h = h.lstrip("#")
    return (srgb_to_lin(int(h[0:2], 16)), srgb_to_lin(int(h[2:4], 16)), srgb_to_lin(int(h[4:6], 16)))


def rgba(h, a=1.0):
    c = hexlin(h)
    return (c[0], c[1], c[2], a)


def new_mat(name, color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0, noise=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba(color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = rgba(emission)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if noise:
        col2, scale, bump = noise
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = scale
        tex.inputs["Detail"].default_value = 5.0
        tex.inputs["Roughness"].default_value = 0.6
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = rgba(color)
        ramp.color_ramp.elements[1].position = 0.68
        ramp.color_ramp.elements[1].color = rgba(col2)
        nt.links.new(tex.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
        if bump:
            bumpn = nt.nodes.new("ShaderNodeBump")
            bumpn.inputs["Strength"].default_value = bump
            nt.links.new(tex.outputs["Fac"], bumpn.inputs["Height"])
            nt.links.new(bumpn.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def emit_mat(name, color, strength, gradient_to=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    if gradient_to:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.15
        ramp.color_ramp.elements[0].color = rgba(color)
        ramp.color_ramp.elements[1].position = 0.9
        ramp.color_ramp.elements[1].color = rgba(gradient_to)
        nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
        nt.links.new(sep.outputs["Y"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], em.inputs["Color"])
    else:
        em.inputs["Color"].default_value = rgba(color)
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def add_box(name, center, size, mat, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center, rotation=(0.0, 0.0, rot_z))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (size[0], size[1], size[2])
    ob.data.materials.append(mat)
    return ob


def add_plane_xy(name, center, rx, ry, mat, verts=96):
    bpy.ops.mesh.primitive_circle_add(vertices=verts, radius=1.0, fill_type="NGON", location=center)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (rx, ry, 1.0)
    ob.data.materials.append(mat)
    return ob


def add_poly_xz(name, cx, y, cz, pts_xz, mat):
    """Flat polygon in the XZ plane facing -Y (camera side). pts_xz CCW when seen from -Y."""
    cx0 = sum(p[0] for p in pts_xz) / len(pts_xz)
    cz0 = sum(p[1] for p in pts_xz) / len(pts_xz)
    verts = [(cx + cx0, y, cz + cz0)]
    for x, z in pts_xz:
        verts.append((cx + x, y, cz + z))
    faces = []
    n = len(pts_xz)
    for i in range(n):
        faces.append((0, 1 + i, 1 + (i + 1) % n))
    me = bpy.data.meshes.new(name + "_mesh")
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


def lancet_pts(w, h):
    hw, hh = w * 0.5, h * 0.5
    return [
        (-hw, -hh), (hw, -hh), (hw, hh - h * 0.36), (hw * 0.78, hh - h * 0.22),
        (hw * 0.46, hh - h * 0.08), (hw * 0.17, hh - h * 0.012), (0.0, hh),
        (-hw * 0.17, hh - h * 0.012), (-hw * 0.46, hh - h * 0.08),
        (-hw * 0.78, hh - h * 0.22), (-hw, hh - h * 0.36),
    ]


def add_area(name, loc, target, energy, color, size, shape="DISK"):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy = energy
    ld.color = color
    ld.shape = shape
    ld.size = size
    ob = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob


def add_point(name, loc, energy, color, radius=0.05):
    ld = bpy.data.lights.new(name, "POINT")
    ld.energy = energy
    ld.color = color
    ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    return ob


def make_pedestal(name, x, y, top, w, d, mat_body, mat_dark, mat_trim, mat_cap):
    base_h, cap_h = 0.08, 0.075
    add_box(name + "_base", (x, y, base_h * 0.5), (w + 0.16, d + 0.16, base_h), mat_dark)
    shaft_h = top - base_h - cap_h
    add_box(name + "_shaft", (x, y, base_h + shaft_h * 0.5), (w, d, shaft_h), mat_body)
    add_box(name + "_cap", (x, y, top - cap_h * 0.5), (w + 0.10, d + 0.10, cap_h), mat_cap)
    for bz in (base_h + 0.018, top - cap_h - 0.02):
        add_box(name + "_band", (x, y, bz), (w + 0.016, d + 0.016, 0.022), mat_trim)
    # recessed-looking front panel
    ph = max(0.12, shaft_h * 0.42)
    add_box(name + "_panel", (x, y - d * 0.5 - 0.004, base_h + shaft_h * 0.52), (w * 0.56, 0.012, ph), mat_dark)
    # small carved diamond on the panel
    add_box(name + "_stud", (x, y - d * 0.5 - 0.016, base_h + shaft_h * 0.52), (0.055, 0.022, 0.055), mat_trim, rot_z=math.radians(45))


def make_candle(name, x, y, h, r, mats, shadow=True):
    add_plane_xy(name + "_dish", (x, y, 0.014), r * 2.3, r * 2.3, mats["brass"], verts=20)
    add_cylinder = None
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=r, depth=h, location=(x, y, 0.022 + h * 0.5))
    wax = bpy.context.active_object; wax.name = name + "_wax"; wax.data.materials.append(mats["wax"])
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=r * 0.78, radius2=0.0, depth=r * 3.2, location=(x, y, 0.022 + h + r * 1.5))
    fl = bpy.context.active_object; fl.name = name + "_flame"; fl.data.materials.append(mats["flame"])
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r * 0.62, location=(x, y, 0.022 + h + r * 0.9))
    core = bpy.context.active_object; core.name = name + "_flame_core"; core.data.materials.append(mats["flame_core"])
    core.scale = (0.8, 0.8, 1.4)
    add_point(name + "_light", (x, y - 0.02, 0.022 + h + r * 2.0), 6.0, (1.0, 0.50, 0.22), radius=0.06)


try:
    # ---------------------------------------------------------------- isolated scene
    old = bpy.data.scenes.get(TMP_NAME)
    if old is not None:
        bpy.data.scenes.remove(old)
    sc = bpy.data.scenes.new(TMP_NAME)
    if orig_window is not None:
        orig_window.scene = sc
    bpy.context.view_layer.update()

    world = bpy.data.worlds.new("__mg_render_world")
    world.use_nodes = True
    sc.world = world
    wbg = world.node_tree.nodes.get("Background")
    wbg.inputs["Color"].default_value = (0.008, 0.010, 0.018, 1.0)
    wbg.inputs["Strength"].default_value = 0.16

    r = sc.render
    r.engine = "CYCLES"
    r.resolution_x = int(CFG["res_x"])
    r.resolution_y = int(CFG["res_y"])
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8"
    r.image_settings.compression = 35
    r.film_transparent = False
    r.filepath = OUT_PATH
    r.use_file_extension = True
    sc.cycles.device = "CPU"
    sc.cycles.samples = int(CFG["samples"])
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = bool(CFG.get("denoise", True))
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 4
    sc.cycles.transmission_bounces = 2
    sc.cycles.transparent_max_bounces = 6
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = CFG.get("look", "AgX - Medium High Contrast")
    except Exception as e:
        OUT["notes"].append("color management fallback: %s" % e)
        try:
            sc.view_settings.view_transform = "Filmic"
        except Exception:
            pass
    sc.view_settings.exposure = float(CFG.get("exposure", 0.45))

    # ---------------------------------------------------------------- materials
    M = {}
    M["floor"] = new_mat("__mg_floor", "#101117", metallic=0.42, roughness=0.32, noise=("#1d1f28", 12.0, 0.08))
    M["carpet"] = new_mat("__mg_carpet", "#250d13", roughness=0.95, noise=("#160609", 42.0, 0.22))
    M["carpet_dark"] = new_mat("__mg_carpet_dark", "#120608", roughness=0.97, noise=("#1d0a0e", 36.0, 0.2))
    M["trim"] = new_mat("__mg_trim", "#a17a42", metallic=0.92, roughness=0.32)
    M["trim_dark"] = new_mat("__mg_trim_dark", "#6c4e29", metallic=0.85, roughness=0.44)
    M["wall"] = new_mat("__mg_wall", "#08090e", roughness=0.93, noise=("#101119", 5.5, 0.35))
    M["stone"] = new_mat("__mg_stone", "#1e2027", roughness=0.86, noise=("#2a2d36", 9.0, 0.2))
    M["stone_light"] = new_mat("__mg_stone_light", "#30323b", roughness=0.8, noise=("#3f424d", 8.0, 0.18))
    M["stone_dark"] = new_mat("__mg_stone_dark", "#0e0f13", roughness=0.91, noise=("#17181f", 10.0, 0.16))
    M["brass"] = new_mat("__mg_brass", "#a87e43", metallic=0.9, roughness=0.32)
    M["wax"] = new_mat("__mg_wax", "#cdb88f", roughness=0.56)
    M["flame"] = emit_mat("__mg_flame", "#ff8c2e", 7.0, gradient_to="#ffc76a")
    M["flame_core"] = emit_mat("__mg_flame_core", "#ffe0a0", 13.0)
    M["frame_stone"] = new_mat("__mg_frame_stone", "#1a1b22", roughness=0.86)
    M["mullion"] = new_mat("__mg_mullion", "#090a0e", roughness=0.72)

    # ---------------------------------------------------------------- architecture
    add_box("__mg_floor_slab", (0, -0.4, -0.05), (32.0, 24.0, 0.10), M["floor"])
    # ellipse carpet with brass borders, centred under the group
    add_plane_xy("__mg_carpet_brass_outer", (-0.10, -0.50, 0.006), 3.86, 1.95, M["trim"], 128)
    add_plane_xy("__mg_carpet_red", (-0.10, -0.50, 0.010), 3.78, 1.91, M["carpet"], 128)
    add_plane_xy("__mg_carpet_inner_brass", (-0.10, -0.50, 0.014), 3.15, 1.59, M["trim_dark"], 128)
    add_plane_xy("__mg_carpet_inner_dark", (-0.10, -0.50, 0.018), 3.10, 1.565, M["carpet_dark"], 128)
    add_plane_xy("__mg_carpet_inner_brass2", (-0.10, -0.50, 0.022), 2.45, 1.24, M["trim_dark"], 128)
    add_plane_xy("__mg_carpet_inner_dark2", (-0.10, -0.50, 0.026), 2.41, 1.22, M["carpet"], 128)

    # back wall, pilasters, rail
    add_box("__mg_wall", (0, 2.95, 3.2), (24.0, 0.16, 8.4), M["wall"])
    for px in (-5.2, -2.45, 0.30, 3.05, 5.8):
        add_box("__mg_pilaster", (px, 2.78, 2.6), (0.28, 0.24, 5.2), M["stone_dark"])
        add_box("__mg_pilaster_cap", (px, 2.75, 5.17), (0.42, 0.34, 0.16), M["stone"])
        add_box("__mg_pilaster_base", (px, 2.75, 0.14), (0.40, 0.32, 0.28), M["stone"])
    add_box("__mg_wainscot_rail", (0, 2.76, 0.74), (24.0, 0.10, 0.08), M["stone"])

    # gothic stained-glass windows (lowered so their pointed arches stay in frame)
    window_defs = [
        dict(x=-2.58, z=2.08, w=1.00, h=2.34, deep="#2a1408", glow="#e09a48", strength=1.55,
             panes=["#f1b55b", "#c97530", "#8f3d1e", "#e7c277", "#b65329", "#dd8a3c"]),
        dict(x=0.30, z=2.14, w=1.15, h=2.52, deep="#08202b", glow="#6fb4cb", strength=1.50,
             panes=["#8fd1de", "#3f86a8", "#1d4c64", "#b7e4e8", "#2e6d8e", "#5fa4bd"]),
        dict(x=3.14, z=2.08, w=1.00, h=2.34, deep="#26100a", glow="#d7744a", strength=1.55,
             panes=["#ef9a58", "#bd5735", "#7e2f21", "#e9b36c", "#a8452a", "#d17a42"]),
    ]
    for i, wd in enumerate(window_defs):
        xc, zc, w, h = wd["x"], wd["z"], wd["w"], wd["h"]
        # outer stone frame + deep gradient glass
        add_poly_xz("__mg_win_frame_%d" % i, xc, 2.72, zc, lancet_pts(w + 0.24, h + 0.24), M["frame_stone"])
        mat_deep = emit_mat("__mg_win_deep_%d" % i, wd["deep"], wd["strength"] * 0.42, gradient_to=wd["glow"])
        add_poly_xz("__mg_win_deep_%d" % i, xc, 2.70, zc - 0.01, lancet_pts(w, h), mat_deep)
        # patchwork stained-glass panes in the lower/middle body of the lancet
        z_body = zc - 0.10
        for row in range(3):
            z_lo = z_body - h * 0.33 + row * h * 0.225
            z_hi = z_lo + h * 0.205
            for col in range(2):
                x_lo = xc - w * 0.355 + col * w * 0.36
                x_hi = x_lo + w * 0.34
                pcol = wd["panes"][(row * 2 + col + i) % len(wd["panes"])]
                pmat = emit_mat("__mg_pane_%d_%d_%d" % (i, row, col), pcol, wd["strength"] * (0.85 + 0.12 * ((row + col) % 2)))
                add_poly_xz("__mg_pane_%d_%d_%d" % (i, row, col), 0.0, 2.685, 0.0,
                            [(x_lo, z_lo), (x_hi, z_lo), (x_hi, z_hi), (x_lo, z_hi)], pmat)
        # lead came / mullions in front of the glass
        add_box("__mg_win_mull_%d" % i, (xc, 2.672, zc - 0.08), (0.052, 0.036, h * 0.86), M["mullion"])
        for dz in (-0.32, -0.05, 0.22, 0.50):
            if abs(dz * h) < h * 0.38:
                add_box("__mg_win_bar_%d" % i, (xc, 2.672, zc + dz), (w * 0.80, 0.036, 0.048), M["mullion"])
        # small circular trefoil in the head of the arch
        tre_r = w * 0.115
        tre_z = zc + h * 0.265
        add_poly_xz("__mg_win_trefoil_stone_%d" % i, xc, 2.668, tre_z,
                    [(math.cos(a) * tre_r * 1.32, math.sin(a) * tre_r * 1.32) for a in [k * math.pi / 8 for k in range(16)]], M["frame_stone"])
        add_poly_xz("__mg_win_trefoil_glass_%d" % i, xc, 2.662, tre_z,
                    [(math.cos(a) * tre_r, math.sin(a) * tre_r) for a in [k * math.pi / 8 for k in range(16)]], emit_mat("__mg_trefoil_%d" % i, wd["glow"], wd["strength"] * 0.9))
    # rose window above the centre arch (vertical disc in the XZ plane)
    rx0, rz0, ry0 = 0.30, 2.98, 2.69
    add_poly_xz("__mg_rose_stone", rx0, 2.70, rz0, [(math.cos(a) * 0.38, math.sin(a) * 0.38) for a in [k * math.pi / 14 for k in range(28)]], M["frame_stone"])
    add_poly_xz("__mg_rose_glass", rx0, 2.68, rz0, [(math.cos(a) * 0.29, math.sin(a) * 0.29) for a in [k * math.pi / 14 for k in range(28)]], emit_mat("__mg_rose_emit", "#3a1414", 1.2, gradient_to="#c9664b"))
    add_box("__mg_rose_v", (rx0, 2.665, rz0), (0.05, 0.036, 0.54), M["mullion"])
    add_box("__mg_rose_h", (rx0, 2.665, rz0), (0.54, 0.036, 0.05), M["mullion"])

    # ---------------------------------------------------------------- pedestals
    make_pedestal("__mg_ped_raven", -2.78, -0.50, 0.84, 0.56, 0.52, M["stone_light"], M["stone_dark"], M["trim"], M["stone"])
    make_pedestal("__mg_ped_owl", 2.33, -0.42, 0.69, 0.48, 0.44, M["stone_light"], M["stone_dark"], M["trim"], M["stone"])
    make_pedestal("__mg_ped_garg", 1.02, -0.12, 0.29, 1.18, 0.84, M["stone"], M["stone_dark"], M["trim"], M["stone_light"])

    # ---------------------------------------------------------------- candles
    candle_mats = {"wax": M["wax"], "flame": M["flame"], "flame_core": M["flame_core"], "brass": M["brass"]}
    make_candle("__mg_candle_1", -1.07, -0.74, 0.24, 0.030, candle_mats)
    make_candle("__mg_candle_2", -1.18, -0.62, 0.36, 0.026, candle_mats)
    make_candle("__mg_candle_3", 0.39, -0.78, 0.26, 0.030, candle_mats)
    make_candle("__mg_candle_4", 0.52, -0.68, 0.17, 0.025, candle_mats)
    make_candle("__mg_candle_5", 1.73, -0.82, 0.21, 0.028, candle_mats)

    # ---------------------------------------------------------------- import + place the hero GLBs
    layout = {
        "raven":    dict(x=-2.78, y=-0.50, top=0.84, ry=math.radians(11.5)),
        "armor":    dict(x=-1.70, y=0.12, top=0.012, ry=math.radians(5.7)),
        "bust":     dict(x=-0.30, y=-0.28, top=0.012, ry=math.radians(3.4)),
        "gargoyle": dict(x=1.02, y=-0.12, top=0.292, ry=math.radians(-5.7)),
        "owl":      dict(x=2.33, y=-0.42, top=0.692, ry=math.radians(-9.2)),
    }
    imported_report = {}
    for key in ("raven", "armor", "bust", "gargoyle", "owl"):
        glb = os.path.join(ROOT, "assets", "models", key + ".glb")
        before = set(o.name for o in bpy.data.objects)
        res = bpy.ops.import_scene.gltf(filepath=glb)
        new_objs = [o for o in bpy.data.objects if o.name not in before]
        roots = [o for o in new_objs if o.parent is None]
        for o in roots:
            l = layout[key]
            o.location = (l["x"], l["y"], l["top"])
            o.rotation_euler = (0.0, 0.0, l["ry"])
        bpy.context.view_layer.update()
        tris = 0
        for o in new_objs:
            if o.type == "MESH" and o.data:
                me = o.data
                tris += sum(max(1, len(p.vertices) - 2) for p in me.polygons)
        imported_report[key] = {"newObjects": len(new_objs), "roots": [o.name for o in roots], "triangles": tris}
        OUT["notes"].append("imported %s: %d tris, roots=%s" % (key, tris, [o.name for o in roots]))

    # ---------------------------------------------------------------- lights
    add_area("__mg_key_area", (-3.3, -4.7, 5.2), (-0.2, 0.0, 1.1), 820.0, (1.0, 0.80, 0.60), 2.2)
    add_area("__mg_top_soft", (0.5, -2.6, 5.9), (0.0, 0.0, 1.1), 115.0, (1.0, 0.86, 0.72), 2.6)
    add_area("__mg_fill_cool", (4.3, -3.6, 3.2), (0.9, 0.0, 1.0), 250.0, (0.44, 0.58, 1.0), 2.6)
    add_area("__mg_rim_warm_left", (-4.1, 3.0, 3.7), (-1.2, 0.0, 1.25), 880.0, (1.0, 0.50, 0.26), 1.4)
    add_area("__mg_rim_cool_right", (4.2, 3.2, 3.2), (1.3, 0.0, 1.0), 980.0, (0.36, 0.52, 1.0), 1.4)
    add_area("__mg_rim_back_center", (0.2, 3.9, 1.9), (0.0, 0.0, 1.2), 130.0, (1.0, 0.58, 0.32), 1.0)
    # dedicated soft accents for the raven and owl on their pedestals
    add_area("__mg_raven_accent", (-3.6, -2.6, 2.3), (-2.78, -0.5, 1.15), 95.0, (1.0, 0.72, 0.48), 0.8)
    add_area("__mg_owl_accent", (3.3, -2.7, 2.4), (2.33, -0.42, 1.0), 115.0, (0.68, 0.80, 1.0), 0.8)

    # ---------------------------------------------------------------- camera
    cam_data = bpy.data.cameras.new("__mg_camera")
    cam_data.lens = 38.0
    cam_data.sensor_width = 36.0
    cam = bpy.data.objects.new("__mg_camera", cam_data)
    sc.collection.objects.link(cam)
    cam.location = (-0.12, -7.15, 1.62)
    cam.rotation_euler = (Vector((-0.12, -0.22, 1.02)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam

    # ---------------------------------------------------------------- render
    OUT["imported"] = imported_report
    OUT["render_settings"] = {
        "engine": "CYCLES", "device": "CPU", "samples": sc.cycles.samples,
        "resolution": [r.resolution_x, r.resolution_y], "denoise": bool(sc.cycles.use_denoising),
        "out": OUT_PATH, "exposure": sc.view_settings.exposure, "view_transform": sc.view_settings.view_transform, "look": sc.view_settings.look,
    }
    t_render = time.time()
    OUT["render_result"] = sorted(bpy.ops.render.render(write_still=True))
    OUT["render_seconds"] = round(time.time() - t_render, 1)
    OUT["render_exists"] = os.path.exists(OUT_PATH)
    if OUT["render_exists"]:
        OUT["render_bytes"] = os.path.getsize(OUT_PATH)
    t_end = time.time()
finally:
    try:
        if orig_window is not None and orig_scene is not None:
            orig_window.scene = orig_scene
        for kind in ("objects", "meshes", "curves", "materials", "lights", "cameras", "worlds", "images", "node_groups", "textures"):
            coll = getattr(bpy.data, kind)
            for name in [x.name for x in coll]:
                if name not in pre[kind]:
                    try:
                        coll.remove(coll[name], do_unlink=True)
                    except Exception:
                        pass
        for s in list(bpy.data.scenes):
            if s.name not in pre_scenes:
                try:
                    bpy.data.scenes.remove(s)
                except Exception:
                    pass
        for c in list(bpy.data.collections):
            if c.name not in pre["collections"]:
                try:
                    bpy.data.collections.remove(c)
                except Exception:
                    pass
    except Exception as e:
        OUT["cleanup_error"] = str(e)
    post = {kind: set(x.name for x in getattr(bpy.data, kind)) for kind in DATA_KINDS}
    OUT["cleanup"] = {
        "scene": bpy.context.scene.name if bpy.context.scene else None,
        "restored_scene": bool(bpy.context.scene == orig_scene) if orig_scene is not None else False,
        "host_file_unchanged": bpy.data.filepath == orig_file,
        "leftovers": {k: sorted(post[k] - pre[k]) for k in DATA_KINDS if post[k] - pre[k]},
        "lost": {k: sorted(pre[k] - post[k]) for k in DATA_KINDS if pre[k] - post[k]},
        "saved": False,
        "total_seconds": round(time.time() - t0, 1),
    }
