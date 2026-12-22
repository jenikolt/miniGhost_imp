# miniGhost · tools/blender/models_armor.py
# "Дозорный" — an empty suit of gothic plate armour, ~1.95 m, great helm and planted greatsword.
# Budget: < 1500 flat-shaded triangles. Blender axes: +Z up, front = -Y, +X = figure's left.
from ghostmesh import (
    MeshBuilder, box, beam, octahedron, ellipsoid, ering, loft, plate_xz,
    sheet_grid, rad, lerp,
)


def build_armor():
    mb = MeshBuilder("armor")

    # =====================================================================
    # LEGS: sabatons, greaves, poleyns, cuisses
    # =====================================================================
    for s in (-1, 1):
        # heel + instep block
        beam(mb, (s * 0.170, 0.110, 0.072), (s * 0.170, -0.055, 0.072),
             0.132, 0.144, 0.140, 0.144, "iron_dark")
        # bright steel pointed toe wedge, sole sits on z=0
        beam(mb, (s * 0.170, -0.050, 0.060), (s * 0.170, -0.282, 0.036),
             0.132, 0.120, 0.052, 0.072, "iron_light")
        # brass ankle cuff
        beam(mb, (s * 0.168, 0.020, 0.125), (s * 0.168, 0.020, 0.170),
             0.142, 0.160, 0.138, 0.154, "brass_dark")
        # greave (shin)
        beam(mb, (s * 0.168, 0.018, 0.135), (s * 0.156, -0.014, 0.530),
             0.134, 0.150, 0.160, 0.190, "iron")
        # poleyn: faceted diamond + projecting steel spike
        octahedron(mb, (s * 0.156, -0.100, 0.560), (0.084, 0.074, 0.108), "iron_light")
        octahedron(mb, (s * 0.156, -0.144, 0.565), (0.038, 0.036, 0.076), "steel")
        # cuisse (thigh)
        beam(mb, (s * 0.150, -0.004, 0.575), (s * 0.134, 0.000, 0.940),
             0.172, 0.190, 0.208, 0.228, "iron")

    # =====================================================================
    # FAULDS / SKIRT + BRASS HEM + FRONT TASSETS
    # =====================================================================
    n_skirt = 8
    loft(mb, [
        ering(0, 0, 0.840, 0.252, 0.186, n_skirt),
        ering(0, 0, 0.925, 0.228, 0.172, n_skirt),
        ering(0, 0, 1.015, 0.194, 0.148, n_skirt),
        ering(0, 0, 1.070, 0.178, 0.138, n_skirt),
    ], "iron_dark")
    # tarnished brass hem (open flared band)
    loft(mb, [
        ering(0, 0, 0.826, 0.258, 0.192, n_skirt),
        ering(0, 0, 0.862, 0.250, 0.185, n_skirt),
    ], "brass_dark", cap_start=False, cap_end=False)

    for s in (-1, 1):
        # hanging front tasset with a brass lower rim
        beam(mb, (s * 0.112, -0.150, 0.868), (s * 0.158, -0.180, 0.655),
             0.176, 0.056, 0.146, 0.046, "iron")
        beam(mb, (s * 0.157, -0.180, 0.676), (s * 0.161, -0.183, 0.644),
             0.154, 0.050, 0.146, 0.046, "brass_dark")

    # =====================================================================
    # TABARD (tattered crimson cloth over the front)
    # =====================================================================
    tabard_outline = [
        (-0.074, 1.068), (-0.086, 0.865), (-0.080, 0.650), (-0.048, 0.712),
        (-0.022, 0.585), (0.008, 0.668), (0.040, 0.598), (0.064, 0.690),
        (0.086, 0.865), (0.074, 1.068),
    ]
    plate_xz(mb, tabard_outline, -0.222, -0.184, "crimson")
    # brass trim across the top of the tabard
    box(mb, (0, -0.226, 1.045), (0.158, 0.022, 0.026), "brass")
    # one torn side ribbon at the hip
    plate_xz(mb, [(-0.155, 0.865), (-0.11, 0.865), (-0.135, 0.68), (-0.185, 0.60), (-0.17, 0.72)], -0.16, -0.132, "crimson_dark")

    # =====================================================================
    # CUIRASS: barrel torso, plackart, belt, crest, chain, gorget
    # =====================================================================
    n_t = 8
    loft(mb, [
        ering(0, 0, 1.030, 0.186, 0.140, n_t),
        ering(0, 0, 1.120, 0.200, 0.150, n_t),
        ering(0, 0, 1.265, 0.234, 0.168, n_t),
        ering(0, 0, 1.410, 0.270, 0.180, n_t),
        ering(0, 0, 1.515, 0.258, 0.156, n_t),
        ering(0, 0, 1.580, 0.176, 0.122, n_t),
    ], "iron")
    # plackart (overlapping lower breastplate, lighter steel edge)
    loft(mb, [
        ering(0, 0, 1.075, 0.204, 0.156, n_t),
        ering(0, 0, 1.160, 0.214, 0.162, n_t),
        ering(0, 0, 1.235, 0.238, 0.175, n_t),
    ], "iron_dark")
    # brass belt
    loft(mb, [
        ering(0, 0, 1.030, 0.202, 0.156, n_t),
        ering(0, 0, 1.085, 0.200, 0.156, n_t),
    ], "brass")
    # belt buckle: two stacked diamonds
    octahedron(mb, (0, -0.166, 1.057), (0.060, 0.036, 0.054), "brass_dark")
    octahedron(mb, (0, -0.198, 1.057), (0.036, 0.024, 0.036), "blood_gem")

    # heraldic lozenge on the breast
    octahedron(mb, (0, -0.193, 1.365), (0.084, 0.040, 0.130), "brass_dark")
    octahedron(mb, (0, -0.224, 1.365), (0.058, 0.028, 0.092), "brass")
    octahedron(mb, (0, -0.248, 1.365), (0.034, 0.022, 0.056), "blood_gem")

    # collar clasps and a draped chain of small brass links
    for s in (-1, 1):
        octahedron(mb, (s * 0.158, -0.140, 1.500), (0.042, 0.036, 0.042), "brass")
    for i in range(3):
        u = float(i - 1)
        x = u * 0.126
        z = 1.470 - 0.060 * (1.0 - u * u)
        y = -0.176 - 0.050 * (1.0 - u * u)
        octahedron(mb, (x, y, z), (0.022, 0.017, 0.028), "brass")

    # gorget
    loft(mb, [
        ering(0, 0, 1.575, 0.178, 0.134, n_t),
        ering(0, 0, 1.630, 0.134, 0.112, n_t),
        ering(0, 0, 1.680, 0.110, 0.098, n_t),
    ], "iron_dark")
    loft(mb, [
        ering(0, 0, 1.611, 0.148, 0.124, n_t),
        ering(0, 0, 1.637, 0.140, 0.118, n_t),
    ], "brass", cap_start=False, cap_end=False)

    # =====================================================================
    # PAULDRONS + ARMS + GAUNTLETS
    # =====================================================================
    pommel = (0.0, -0.280, 1.060)
    for s in (-1, 1):
        # big shoulder dome
        ellipsoid(mb, (s * 0.332, 0.000, 1.575), (0.174, 0.162, 0.128), "iron", seg=8, stacks=3)
        # lower lame
        ellipsoid(mb, (s * 0.378, 0.000, 1.494), (0.138, 0.148, 0.082), "iron_dark", seg=6, stacks=3)
        # raised crest ridge
        ellipsoid(mb, (s * 0.344, 0.000, 1.635), (0.076, 0.180, 0.060), "iron_light", seg=6, stacks=2)
        # outer gothic fin
        octahedron(mb, (s * 0.405, 0.004, 1.698), (0.032, 0.102, 0.072), "iron_light")
        # rerebrace (upper arm)
        beam(mb, (s * 0.330, 0.010, 1.530), (s * 0.388, -0.034, 1.265),
             0.134, 0.142, 0.108, 0.116, "iron")
        # couter (elbow cop)
        octahedron(mb, (s * 0.400, -0.044, 1.242), (0.074, 0.082, 0.092), "iron_light")
        # vambrace (forearm) reaching to the pommel
        beam(mb, (s * 0.386, -0.050, 1.222), (s * 0.132, -0.248, 1.073),
             0.102, 0.108, 0.086, 0.086, "iron")
        # brass forearm cuff
        q0 = (s * lerp(0.386, 0.132, 0.56), lerp(-0.050, -0.248, 0.56), lerp(1.222, 1.073, 0.56))
        q1 = (s * lerp(0.386, 0.132, 0.70), lerp(-0.050, -0.248, 0.70), lerp(1.222, 1.073, 0.70))
        beam(mb, q0, q1, 0.108, 0.110, 0.100, 0.102, "brass_dark")

        # gauntlet hand resting on the pommel
        ellipsoid(mb, (s * 0.086, -0.272, 1.070), (0.066, 0.076, 0.062), "iron_dark", seg=6, stacks=2)
        # armoured fingers curling around the front of the pommel
        for dx in (-0.030, 0.030):
            fx = s * 0.086 + dx
            beam(mb, (fx, -0.300, 1.066), (fx, -0.342, 1.026),
                 0.031, 0.048, 0.024, 0.030, "iron")

    # =====================================================================
    # GREATSWORD: planted point-down between the feet
    # =====================================================================
    # blade: diamond cross-section loft; tip touches z ~ 0.006, shoulders at z=0.920
    blade_rings = []
    for z, hw, ht in [
        (0.006, 0.008, 0.004),
        (0.085, 0.040, 0.011),
        (0.400, 0.060, 0.017),
        (0.720, 0.072, 0.020),
        (0.920, 0.094, 0.022),
    ]:
        cy = lerp(-0.300, -0.278, z / 0.92)
        blade_rings.append([
            (hw, cy, z), (0.0, cy + ht, z), (-hw, cy, z), (0.0, cy - ht, z),
        ])
    loft(mb, blade_rings, "steel")
    # dark fuller spine running up the front of the blade
    beam(mb, (0, -0.289, 0.110), (0, -0.292, 0.880), 0.020, 0.018, 0.028, 0.022, "iron_dark")
    # brass collar above the guard
    beam(mb, (0, -0.279, 0.924), (0, -0.279, 0.958), 0.070, 0.060, 0.058, 0.052, "brass_dark")
    # crossguard: brass bar with faceted diamond ends and upturned steel tips
    box(mb, (0, -0.279, 0.942), (0.340, 0.064, 0.050), "brass_dark", top=(0.80, 0.84))
    for s in (-1, 1):
        octahedron(mb, (s * 0.184, -0.279, 0.942), (0.050, 0.050, 0.068), "brass")
        octahedron(mb, (s * 0.218, -0.279, 0.980), (0.028, 0.030, 0.064), "steel")
    # grip: dark leather with a brass ferrule
    beam(mb, (0, -0.279, 0.964), (0, -0.279, 1.035), 0.052, 0.052, 0.048, 0.048, "leather")
    beam(mb, (0, -0.279, 0.986), (0, -0.279, 1.000), 0.060, 0.060, 0.058, 0.058, "brass")
    # faceted brass pommel with a garnet
    octahedron(mb, pommel, (0.064, 0.060, 0.070), "brass")
    octahedron(mb, (pommel[0], pommel[1] - 0.050, pommel[2]), (0.032, 0.026, 0.030), "blood_gem")

    # =====================================================================
    # GREAT HELM
    # =====================================================================
    helm_cy = -0.004
    n_h = 8
    loft(mb, [
        ering(0, helm_cy, 1.640, 0.122, 0.122, n_h),
        ering(0, helm_cy, 1.680, 0.145, 0.148, n_h),
        ering(0, helm_cy, 1.800, 0.151, 0.156, n_h),
        ering(0, helm_cy, 1.882, 0.134, 0.142, n_h),
        ering(0, helm_cy, 1.922, 0.086, 0.092, n_h),
        ering(0, helm_cy, 1.942, 0.024, 0.026, n_h),
    ], "iron")
    # angular face plate (visor)
    visor_outline = [
        (-0.104, 1.868), (-0.118, 1.805), (-0.095, 1.705), (-0.048, 1.668),
        (0.048, 1.668), (0.095, 1.705), (0.118, 1.805), (0.104, 1.868),
    ]
    plate_xz(mb, visor_outline, -0.180, -0.132, "iron_light")
    # dark T-shaped eye slit
    box(mb, (0, -0.185, 1.802), (0.194, 0.020, 0.036), "void", top=(0.94, 1.0), bottom=(0.94, 1.0))
    # ember eyes behind the slit
    for s in (-1, 1):
        octahedron(mb, (s * 0.046, -0.196, 1.803), (0.026, 0.010, 0.011), "ember")
    # vertical nasal bar splitting the slit
    beam(mb, (0, -0.183, 1.758), (0, -0.180, 1.878), 0.036, 0.034, 0.048, 0.034, "steel")
    octahedron(mb, (0, -0.202, 1.862), (0.024, 0.018, 0.024), "brass")
    # breathing vents: flat dark lozenges on the lower visor
    vent_positions = [(-0.042, 1.730), (-0.073, 1.728), (0.042, 1.730), (0.073, 1.728), (-0.042, 1.692), (0.042, 1.692)]
    for vx, vz in vent_positions:
        vy = -0.1825
        r1, r2 = 0.015, 0.016
        mb.tri((vx - r1, vy, vz), (vx, vy, vz + r2), (vx + r1, vy, vz), "void")
        mb.tri((vx + r1, vy, vz), (vx, vy, vz - r2), (vx - r1, vy, vz), "void")
    # brass brow band around the helm (above the visor)
    loft(mb, [
        ering(0, helm_cy, 1.862, 0.144, 0.150, n_h),
        ering(0, helm_cy, 1.880, 0.143, 0.150, n_h),
        ering(0, helm_cy, 1.900, 0.130, 0.140, n_h),
    ], "brass", cap_start=False, cap_end=False)
    # two brass brow rivets
    for s in (-1, 1):
        octahedron(mb, (s * 0.050, helm_cy - 0.148, 1.878), (0.018, 0.018, 0.020), "brass_dark")
    # gothic comb / crest ridge over the crown
    crest_pts = [(0, helm_cy - 0.152, 1.862), (0, helm_cy - 0.080, 1.922),
                 (0, helm_cy + 0.030, 1.945), (0, helm_cy + 0.134, 1.868)]
    for i in range(len(crest_pts) - 1):
        w0 = (0.046, 0.034, 0.040)[i]
        w1 = (0.034, 0.040, 0.052)[i]
        d = (0.050, 0.048, 0.048)[i]
        beam(mb, crest_pts[i], crest_pts[i + 1], w0, d, w1, d, "brass_dark")
    octahedron(mb, (0, helm_cy + 0.030, 1.952), (0.028, 0.052, 0.036), "brass")

    # =====================================================================
    # TATTERED CRIMSON CAPE (back, double-sided cloth sheet)
    # =====================================================================
    us = [-1.0, -0.5, 0.0, 0.5, 1.0]
    bottom_z = [0.72, 0.52, 0.64, 0.44, 0.70]
    ts = [0.0, 0.25, 0.50, 0.75, 1.0]
    rows = []
    for t in ts:
        row = []
        for i, u in enumerate(us):
            xw = lerp(0.250, 0.385, t)
            x = u * xw - 0.018 * t
            y = lerp(0.176, 0.300, t) - 0.068 * (u * u) * (1.0 - 0.42 * t) + 0.030 * (1 if i % 2 == 0 else -1) * (t ** 0.9) * 0.7
            z = lerp(1.560, bottom_z[i], t)
            row.append((x, y, z))
        rows.append(row)
    sheet_grid(mb, rows, "crimson_dark")
    # brass cloak clasps on the shoulders
    for s in (-1, 1):
        octahedron(mb, (s * 0.235, 0.035, 1.588), (0.038, 0.045, 0.030), "brass")

    return mb
