# miniGhost · tools/blender/models_gargoyle.py
# "Каменный страж" — a crouching winged gargoyle on a weathered octagonal plinth, ~0.85 m.
# Budget: < 1500 flat-shaded triangles. Blender axes: +Z up, front = -Y, +X = figure's left.
import math
from ghostmesh import (
    MeshBuilder, box, beam, octahedron, ellipsoid, ering, loft, tube, rad,
)


def build_gargoyle():
    mb = MeshBuilder("gargoyle")
    n8 = 8

    # =====================================================================
    # OCTAGONAL WEATHERED PLINTH (top at z = 0.16)
    # =====================================================================
    loft(mb, [
        ering(0, 0, 0.000, 0.300, 0.244, n8),
        ering(0, 0, 0.050, 0.320, 0.262, n8),
        ering(0, 0, 0.108, 0.268, 0.225, n8),
    ], "stone_dark")
    # lighter top slab (lower cap hidden inside the base)
    loft(mb, [
        ering(0, 0, 0.104, 0.272, 0.228, n8),
        ering(0, 0, 0.160, 0.258, 0.216, n8),
    ], "stone", cap_start=False, cap_end=True)
    # stone_light bevelled rim
    loft(mb, [
        ering(0, 0, 0.142, 0.279, 0.235, n8),
        ering(0, 0, 0.160, 0.262, 0.220, n8),
    ], "stone_light", cap_start=False, cap_end=False)
    # carved rune notches on the front of the plinth
    for x in (-0.075, 0.0, 0.075):
        h = 0.064 if x == 0.0 else 0.044
        box(mb, (x, -0.258, 0.062), (0.022, 0.020, h), "stone_dark")
    # moss patches on the plinth
    for center, radii in [
        ((-0.205, -0.170, 0.163), (0.060, 0.042, 0.013)),
        ((0.225, 0.115, 0.163), (0.050, 0.036, 0.012)),
        ((0.302, 0.035, 0.086), (0.020, 0.060, 0.028)),
    ]:
        octahedron(mb, center, radii, "moss")

    # =====================================================================
    # PELVIS / TORSO / CHEST
    # =====================================================================
    ellipsoid(mb, (0, 0.020, 0.355), (0.155, 0.135, 0.118), "stone", seg=8, stacks=3)
    ellipsoid(mb, (0, -0.030, 0.495), (0.160, 0.142, 0.162), "stone", seg=8, stacks=4, rot=(rad(14), 0, 0))
    # lighter chest / belly plate
    ellipsoid(mb, (0, -0.116, 0.488), (0.100, 0.068, 0.112), "stone_light", seg=6, stacks=3, rot=(rad(12), 0, 0))
    # sternum and belly ridges
    beam(mb, (0, -0.182, 0.548), (0, -0.171, 0.452), 0.030, 0.028, 0.036, 0.028, "stone_dark")
    beam(mb, (-0.060, -0.160, 0.417), (0.060, -0.160, 0.421), 0.026, 0.026, 0.026, 0.026, "stone_dark")
    # spine spikes down the back
    for center, radii in [
        ((0, 0.125, 0.545), (0.036, 0.072, 0.050)),
        ((0, 0.140, 0.472), (0.032, 0.065, 0.044)),
        ((0, 0.140, 0.398), (0.028, 0.058, 0.040)),
    ]:
        octahedron(mb, center, radii, "stone_dark")

    # =====================================================================
    # HEAD: skull, muzzle, brow, ember eyes, fangs, horns
    # =====================================================================
    ellipsoid(mb, (0, -0.158, 0.655), (0.104, 0.108, 0.092), "stone", seg=8, stacks=4, rot=(rad(6), 0, 0))
    # thick neck
    beam(mb, (0, -0.055, 0.565), (0, -0.125, 0.640), 0.112, 0.112, 0.100, 0.100, "stone_dark")
    # muzzle (projects forward and slightly down)
    beam(mb, (0, -0.218, 0.646), (0, -0.330, 0.604), 0.112, 0.090, 0.080, 0.058, "stone", ref=(0, 0, 1))
    # nose pad
    octahedron(mb, (0, -0.344, 0.612), (0.034, 0.024, 0.026), "stone_dark")
    # dark mouth gap and lower jaw
    box(mb, (0, -0.292, 0.583), (0.074, 0.078, 0.026), "gargoyle_dark", rot=(rad(-12), 0, 0))
    beam(mb, (0, -0.238, 0.570), (0, -0.316, 0.555), 0.108, 0.042, 0.070, 0.030, "stone_dark", ref=(0, 0, 1))
    # fangs (upper pair + inner lower pair)
    for s in (-1, 1):
        octahedron(mb, (s * 0.037, -0.326, 0.585), (0.014, 0.014, 0.038), "stone_light")
        octahedron(mb, (s * 0.028, -0.302, 0.563), (0.011, 0.011, 0.026), "stone_light")
        # cheek spikes
        octahedron(mb, (s * 0.103, -0.195, 0.612), (0.025, 0.036, 0.032), "stone_dark")
        # heavy scowling brow ridges
        beam(mb, (s * 0.022, -0.236, 0.688), (s * 0.096, -0.198, 0.704),
             0.050, 0.044, 0.036, 0.034, "stone_dark")
        # dark eye sockets + glowing ember eyes
        octahedron(mb, (s * 0.060, -0.249, 0.661), (0.036, 0.020, 0.026), "gargoyle_dark")
        octahedron(mb, (s * 0.062, -0.264, 0.660), (0.024, 0.014, 0.017), "gargoyle_ember")

    # curved horns: dark root, pale worn tip
    for s in (-1, 1):
        pts = [
            (s * 0.074, -0.136, 0.718),
            (s * 0.118, -0.118, 0.754),
            (s * 0.158, -0.078, 0.786),
            (s * 0.178, -0.030, 0.822),
            (s * 0.160, 0.012, 0.858),
        ]
        tube(mb, pts[0:2], [0.050, 0.042], "stone_dark", sides=4, caps=False)
        tube(mb, pts[1:5], [0.042, 0.032, 0.023, 0.006], "stone_light", sides=4, caps=True)

    # =====================================================================
    # DIGITIGRADE LEGS + CLAWS planted on the plinth
    # =====================================================================
    for s in (-1, 1):
        hip = (s * 0.118, 0.035, 0.345)
        knee = (s * 0.198, -0.085, 0.300)
        ankle = (s * 0.196, 0.022, 0.200)
        toe = (s * 0.206, -0.108, 0.178)
        beam(mb, hip, knee, 0.118, 0.124, 0.088, 0.094, "stone")
        octahedron(mb, knee, (0.062, 0.072, 0.066), "stone_light")
        beam(mb, knee, ankle, 0.086, 0.092, 0.062, 0.068, "stone_dark")
        octahedron(mb, ankle, (0.050, 0.054, 0.052), "stone")
        beam(mb, ankle, toe, 0.078, 0.064, 0.070, 0.048, "stone_dark", ref=(0, 0, 1))
        for dx in (-0.045, 0.0, 0.045):
            p0 = (s * 0.206 + dx, -0.118, 0.174)
            p1 = (s * 0.206 + dx * 1.3, -0.196, 0.160)
            tube(mb, [p0, p1], [0.019, 0.006], "stone_light", sides=3, caps=True)
        # heel spur claw
        tube(mb, [(s * 0.196, 0.060, 0.190), (s * 0.196, 0.108, 0.172)], [0.020, 0.006], "stone_light", sides=3, caps=True)

    # =====================================================================
    # ARMS: shoulders, elbows, forearms, hands gripping the plinth edge
    # =====================================================================
    for s in (-1, 1):
        shoulder = (s * 0.168, -0.040, 0.540)
        elbow = (s * 0.262, -0.112, 0.402)
        wrist = (s * 0.212, -0.252, 0.248)
        palm = (s * 0.202, -0.295, 0.195)
        ellipsoid(mb, shoulder, (0.092, 0.096, 0.088), "stone", seg=6, stacks=3)
        beam(mb, shoulder, elbow, 0.105, 0.112, 0.086, 0.090, "stone")
        octahedron(mb, elbow, (0.064, 0.072, 0.066), "stone")
        # elbow spike pointing back/out
        octahedron(mb, (s * 0.294, -0.085, 0.416), (0.040, 0.046, 0.086), "stone_light")
        beam(mb, elbow, wrist, 0.090, 0.094, 0.070, 0.074, "stone")
        ellipsoid(mb, palm, (0.074, 0.078, 0.056), "stone_dark", seg=6, stacks=2)
        for dx in (-0.048, 0.0, 0.048):
            p0 = (s * 0.202 + dx, -0.330, 0.183)
            p1 = (s * 0.202 + dx * 1.22, -0.378, 0.160)
            tube(mb, [p0, p1], [0.022, 0.006], "stone_light", sides=3, caps=True)
        # thumb claw pointing inward
        tube(mb, [(s * 0.160, -0.286, 0.193), (s * 0.132, -0.332, 0.163)], [0.020, 0.006], "stone_light", sides=3, caps=True)

    # =====================================================================
    # WINGS: bat-like stone membranes with ribbed fingers
    # =====================================================================
    for s in (-1, 1):
        root = (s * 0.086, 0.085, 0.512)
        joint = (s * 0.246, 0.074, 0.718)
        T = (s * 0.386, 0.050, 0.802)
        O = (s * 0.458, 0.094, 0.602)
        SC1 = (s * 0.388, 0.112, 0.573)
        M1 = (s * 0.352, 0.120, 0.476)
        SC2 = (s * 0.296, 0.126, 0.506)
        M2 = (s * 0.258, 0.128, 0.424)
        SC3 = (s * 0.196, 0.118, 0.458)
        I = (s * 0.152, 0.105, 0.388)
        R = (s * 0.082, 0.082, 0.456)
        boundary = [T, O, SC1, M1, SC2, M2, SC3, I, R, root]
        # membrane fan from the wing joint
        for i in range(len(boundary) - 1):
            mb.tri(joint, boundary[i], boundary[i + 1], "stone_wing")
        # wing arm (shoulder -> joint)
        tube(mb, [root, (s * 0.170, 0.076, 0.612), joint], [0.042, 0.038, 0.032], "stone_dark", sides=4, caps=True)
        # wing fingers as chunky faceted ribs (slightly forward of the membrane); open ends save triangles
        j2 = (joint[0], joint[1] - 0.010, joint[2])
        fingers = [(T, 0.036, 0.010), (O, 0.032, 0.009), (M1, 0.030, 0.008), (M2, 0.028, 0.008), (I, 0.026, 0.007)]
        for tip, w0, w1 in fingers:
            p1 = (tip[0], tip[1] - 0.010, tip[2])
            beam(mb, j2, p1, w0, w0 * 0.82, w1, w1 * 0.82, "stone_dark", caps=False)
        # wing thumb claw on the joint + faceted knuckle
        octahedron(mb, (s * 0.252, 0.060, 0.748), (0.022, 0.024, 0.050), "stone_light")
        octahedron(mb, joint, (0.046, 0.046, 0.048), "stone_light")

    # =====================================================================
    # TAIL curled around the right side of the plinth
    # =====================================================================
    tail_pts = [
        (0.020, 0.130, 0.328),
        (0.118, 0.212, 0.278),
        (0.245, 0.238, 0.220),
        (0.352, 0.150, 0.186),
        (0.365, 0.040, 0.178),
        (0.328, -0.054, 0.174),
    ]
    tube(mb, tail_pts, [0.056, 0.048, 0.038, 0.029, 0.020, 0.010], "stone", sides=4, caps=True)
    # spade-like tail tip
    octahedron(mb, (0.300, -0.080, 0.174), (0.052, 0.030, 0.022), "stone_light", rot=(0, 0, rad(28)))
    # ridge scales on the tail
    for p in tail_pts[1:3]:
        octahedron(mb, (p[0], p[1], p[2] + 0.040), (0.026, 0.030, 0.036), "stone_dark")

    # =====================================================================
    # MOSS accents on shoulders, head and wing roots
    # =====================================================================
    for center, radii, rot in [
        ((-0.186, -0.012, 0.598), (0.060, 0.052, 0.022), (0, rad(18), 0)),
        ((0.074, -0.132, 0.735), (0.048, 0.042, 0.016), (0, rad(-16), rad(12))),
        ((0.120, 0.110, 0.552), (0.040, 0.034, 0.018), (rad(20), 0, 0)),
        ((-0.230, 0.072, 0.492), (0.038, 0.040, 0.018), (0, rad(24), 0)),
    ]:
        ellipsoid(mb, center, radii, "moss", seg=6, stacks=2, rot=rot)

    return mb
