# miniGhost · tools/blender/models_bust.py
# "Скорбящая хозяйка" — a marble mourning bust with a carved veil and diadem on a dark pedestal, ~1.15 m.
# Blender axes: +Z up, front = -Y, +X = figure's left / viewer's right. Pedestal centred at origin.
import math
from ghostmesh import (
    MeshBuilder, box, beam, octahedron, ellipsoid, ering, loft, chamfer_ring, tube, sheet_grid, rad, lerp,
)


def build_bust():
    mb = MeshBuilder("bust")

    # =====================================================================
    # DARK PEDESTAL: stepped base, shaft, cornice, brass plaque
    # =====================================================================
    # base (dark), shaft and crown, kept as three clearly layered lofts
    loft(mb, [
        chamfer_ring(0.262, 0.242, 0.038, 0.000),
        chamfer_ring(0.284, 0.262, 0.042, 0.032),
        chamfer_ring(0.252, 0.232, 0.036, 0.088),
    ], "plinth_dark")
    loft(mb, [
        chamfer_ring(0.230, 0.212, 0.032, 0.088),
        chamfer_ring(0.178, 0.165, 0.025, 0.152),
        chamfer_ring(0.164, 0.151, 0.024, 0.452),
        chamfer_ring(0.180, 0.166, 0.026, 0.468),
    ], "plinth")
    # lighter crown collar + crown + top slab
    loft(mb, [
        chamfer_ring(0.180, 0.166, 0.026, 0.464),
        chamfer_ring(0.206, 0.190, 0.030, 0.498),
        chamfer_ring(0.226, 0.208, 0.034, 0.522),
    ], "plinth_edge")
    loft(mb, [
        chamfer_ring(0.226, 0.208, 0.034, 0.522),
        chamfer_ring(0.256, 0.238, 0.040, 0.580),
        chamfer_ring(0.264, 0.246, 0.040, 0.610),
        chamfer_ring(0.256, 0.238, 0.038, 0.625),
    ], "plinth")

    # engraved brass plaque on the shaft front
    box(mb, (0, -0.158, 0.318), (0.212, 0.026, 0.086), "brass_dark")
    box(mb, (0, -0.174, 0.318), (0.190, 0.014, 0.068), "brass")
    for x, w, h in [(-0.058, 0.026, 0.010), (-0.018, 0.018, 0.020), (0.024, 0.030, 0.010), (0.062, 0.014, 0.018)]:
        box(mb, (x, -0.183, 0.318), (w, 0.008, h), "plinth_dark")
    for sx in (-1, 1):
        for sz in (1,):
            octahedron(mb, (sx * 0.100, -0.186, 0.318 + sz * 0.035), (0.010, 0.008, 0.010), "brass_dark")
    # small brass diamond studs on the shaft sides
    for sx in (-1, 1):
        octahedron(mb, (sx * 0.164, 0.0, 0.335), (0.014, 0.032, 0.040), "brass_dark")

    # marble socle sitting on the pedestal
    loft(mb, [
        ering(0, 0, 0.625, 0.180, 0.156, 10),
        ering(0, 0, 0.650, 0.164, 0.140, 10),
        ering(0, 0, 0.696, 0.180, 0.148, 10),
    ], "marble_shadow")
    loft(mb, [
        ering(0, 0, 0.638, 0.186, 0.160, 10),
        ering(0, 0, 0.654, 0.178, 0.153, 10),
    ], "brass_dark", cap_start=False, cap_end=False)

    # =====================================================================
    # BUST TORSO (stola + palla drapery)
    # =====================================================================
    n_b = 10
    torso_spec = [
        (0.690, 0.172, 0.122),
        (0.730, 0.222, 0.138),
        (0.800, 0.260, 0.150),
        (0.870, 0.270, 0.152),
        (0.918, 0.246, 0.140),
        (0.950, 0.176, 0.114),
        (0.978, 0.104, 0.090),
        (1.005, 0.078, 0.079),
        (1.035, 0.069, 0.071),
        (1.060, 0.070, 0.074),
    ]

    def torso_rxy(z):
        if z <= torso_spec[0][0]:
            return torso_spec[0][1], torso_spec[0][2]
        if z >= torso_spec[-1][0]:
            return torso_spec[-1][1], torso_spec[-1][2]
        for i in range(len(torso_spec) - 1):
            z0, x0, y0 = torso_spec[i]
            z1, x1, y1 = torso_spec[i + 1]
            if z0 <= z <= z1:
                t = (z - z0) / (z1 - z0)
                return lerp(x0, x1, t), lerp(y0, y1, t)
        return torso_spec[-1][1], torso_spec[-1][2]

    def torso_front(x, z):
        rx, ry = torso_rxy(z)
        q = max(0.0, 1.0 - (x / rx) ** 2)
        return -ry * math.sqrt(q)

    loft(mb, [ering(0, 0, z, rx, ry, n_b) for z, rx, ry in torso_spec], "marble")

    # --- palla swath across the chest (left shoulder -> right hip) ---
    swath = [(0.192, 0.922), (0.128, 0.882), (0.052, 0.836), (-0.034, 0.792), (-0.112, 0.752), (-0.170, 0.714)]
    swath_w = [0.062, 0.084, 0.100, 0.100, 0.086, 0.070]
    for i in range(len(swath) - 1):
        x0, z0 = swath[i]
        x1, z1 = swath[i + 1]
        p0 = (x0, torso_front(x0, z0) - 0.020, z0)
        p1 = (x1, torso_front(x1, z1) - 0.020, z1)
        beam(mb, p0, p1, swath_w[i], 0.040, swath_w[i + 1], 0.040, "marble_shadow")
    # raised highlight fold along the upper edge of the swath
    swath_hi = [(0.176, 0.934), (0.110, 0.898), (0.036, 0.855), (-0.030, 0.818)]
    for i in range(len(swath_hi) - 1):
        x0, z0 = swath_hi[i]
        x1, z1 = swath_hi[i + 1]
        p0 = (x0, torso_front(x0, z0) - 0.036, z0)
        p1 = (x1, torso_front(x1, z1) - 0.036, z1)
        beam(mb, p0, p1, 0.032, 0.028, 0.042, 0.030, "marble")
    # second lower swath fold (parallel, lower toward the right hip)
    swath_lo = [(0.128, 0.842), (0.056, 0.798), (-0.036, 0.754)]
    for i in range(len(swath_lo) - 1):
        x0, z0 = swath_lo[i]
        x1, z1 = swath_lo[i + 1]
        p0 = (x0, torso_front(x0, z0) - 0.030, z0)
        p1 = (x1, torso_front(x1, z1) - 0.030, z1)
        beam(mb, p0, p1, 0.038, 0.028, 0.046, 0.030, "marble_shadow")

    # --- vertical gathered folds at the waist / lower bodice ---
    folds = [
        (-0.105, 0.700, -0.160, 0.820, 0.042, "marble_shadow"),
        (-0.030, 0.692, -0.048, 0.808, 0.034, "marble"),
        (0.050, 0.694, 0.070, 0.815, 0.034, "marble_shadow"),
        (0.120, 0.702, 0.182, 0.848, 0.044, "marble_shadow"),
    ]
    for xb, zb, xt, zt, w, mat in folds:
        p0 = (xb, torso_front(xb, zb) - 0.010, zb)
        p1 = (xt, torso_front(xt, zt) - 0.010, zt)
        beam(mb, p0, p1, w * 0.70, 0.028, w, 0.032, mat)

    # --- fibula brooch gathering the palla on the left shoulder ---
    fx, fz = 0.196, 0.920
    fy = torso_front(fx, fz) - 0.040
    octahedron(mb, (fx, fy, fz), (0.046, 0.030, 0.050), "brass")
    octahedron(mb, (fx, fy - 0.020, fz), (0.028, 0.022, 0.034), "brass_dark")
    octahedron(mb, (fx, fy - 0.036, fz), (0.014, 0.012, 0.022), "blood_gem")

    # --- delicate brass torque / pendant necklace ---
    for x in (-0.066, -0.033, 0.0, 0.033, 0.066):
        z = 0.958 - 0.022 * (1.0 - (x / 0.075) ** 2)
        y = torso_front(x, z) - 0.012
        octahedron(mb, (x, y, z), (0.013, 0.011, 0.017), "brass")
    pz = 0.910
    py = torso_front(0.0, pz) - 0.022
    octahedron(mb, (0, py + 0.004, pz), (0.028, 0.014, 0.044), "brass_dark")
    octahedron(mb, (0, py - 0.010, pz), (0.016, 0.013, 0.028), "blood_gem")

    # =====================================================================
    # NECK + HEAD
    # =====================================================================
    # (the neck top is already part of the torso loft; add a subtle collar crease)
    octahedron(mb, (0, -0.080, 0.984), (0.050, 0.014, 0.008), "marble_shadow")

    # cranium + face masses
    ellipsoid(mb, (0, 0.004, 1.078), (0.077, 0.088, 0.072), "marble", seg=10, stacks=4)
    ellipsoid(mb, (0, -0.024, 1.042), (0.061, 0.070, 0.068), "marble", seg=8, stacks=3)
    # cheekbones
    for s in (-1, 1):
        ellipsoid(mb, (s * 0.042, -0.062, 1.045), (0.028, 0.034, 0.036), "marble", seg=6, stacks=2)
    # chin
    ellipsoid(mb, (0, -0.086, 0.987), (0.032, 0.032, 0.026), "marble", seg=6, stacks=2)

    # nose: faceted bridge and tip
    tube(mb, [(0, -0.086, 1.088), (0, -0.108, 1.066), (0, -0.129, 1.043)],
         [(0.013, 0.012), (0.020, 0.018), (0.025, 0.021)], "marble_light", sides=4, caps=True)
    ellipsoid(mb, (0, -0.085, 1.085), (0.017, 0.020, 0.026), "marble", seg=6, stacks=2)
    for s in (-1, 1):
        octahedron(mb, (s * 0.018, -0.113, 1.040), (0.012, 0.010, 0.009), "marble_shadow")

    # brows, carved eye sockets, upper lids
    for s in (-1, 1):
        beam(mb, (s * 0.014, -0.090, 1.100), (s * 0.060, -0.070, 1.102),
             0.020, 0.020, 0.016, 0.017, "marble")
        octahedron(mb, (s * 0.035, -0.083, 1.080), (0.024, 0.015, 0.0135), "marble_hair")

    # mouth: two angled upper-lip segments, lower lip, shadow line
    for s in (-1, 1):
        beam(mb, (0, -0.100, 1.0115), (s * 0.027, -0.089, 1.006),
             0.013, 0.014, 0.008, 0.009, "marble_lip")
    ellipsoid(mb, (0, -0.094, 1.001), (0.025, 0.017, 0.009), "marble_lip", seg=6, stacks=2)
    octahedron(mb, (0, -0.103, 1.006), (0.024, 0.006, 0.0035), "marble_shadow")

    # =====================================================================
    # HAIR: waved coiffure, chignon, ringlets, carved back veil, diadem
    # =====================================================================
    # top hair cap, back mass and bun
    ellipsoid(mb, (0, 0.026, 1.104), (0.087, 0.080, 0.052), "marble_hair", seg=8, stacks=3)
    ellipsoid(mb, (0, 0.060, 1.078), (0.072, 0.060, 0.070), "marble_hair", seg=6, stacks=3)
    ellipsoid(mb, (0, 0.102, 1.090), (0.056, 0.047, 0.050), "marble_hair", seg=6, stacks=3)
    ellipsoid(mb, (0, 0.132, 1.064), (0.040, 0.030, 0.036), "marble_hair", seg=6, stacks=2)
    # side hair + waved ringlets framing the face
    for s in (-1, 1):
        ellipsoid(mb, (s * 0.070, 0.014, 1.074), (0.036, 0.064, 0.058), "marble_hair", seg=6, stacks=2)
        tube(mb, [
            (s * 0.044, 0.050, 1.132),
            (s * 0.082, 0.034, 1.086),
            (s * 0.086, 0.020, 1.046),
            (s * 0.072, 0.028, 1.010),
        ], [0.025, 0.028, 0.024, 0.013], "marble_hair", sides=4, caps=True)
        tube(mb, [
            (s * 0.066, 0.002, 1.106),
            (s * 0.085, -0.004, 1.066),
            (s * 0.079, 0.004, 1.030),
        ], [0.018, 0.018, 0.009], "marble_hair", sides=3, caps=True)
        # small spiral curl at the temple
        octahedron(mb, (s * 0.074, -0.018, 1.103), (0.022, 0.024, 0.028), "marble_hair")

    # carved veil falling from the back of the head over the shoulders
    us = [-1.0, -0.5, 0.0, 0.5, 1.0]
    veil_rows = []
    for t, xs, y0, yfold, z0, zc in [
        (0.0, 0.084, 0.075, 0.006, 1.126, 0.018),
        (0.33, 0.150, 0.118, 0.012, 1.060, 0.012),
        (0.66, 0.248, 0.130, 0.022, 0.985, 0.030),
        (1.0, 0.302, 0.156, 0.026, 0.892, 0.040),
    ]:
        row = []
        for u in us:
            x = u * xs
            y = y0 + yfold * (1.0 - u * u) + (0.010 + 0.006 * t) * math.cos(u * 3.2)
            z = z0 - zc * (u * u)
            if t == 1.0:
                z += [0.010, 0.028, -0.018, 0.020, 0.000][us.index(u)] * 0.8
            row.append((x, y, z))
        veil_rows.append(row)
    sheet_grid(mb, veil_rows, "marble_hair")
    # raised fold ridges on the veil
    pts = [(row[2][0], row[2][1] + 0.007, row[2][2] - 0.005) for row in veil_rows]
    tube(mb, pts, [0.014, 0.018, 0.022, 0.018], "marble_hair", sides=3, caps=False)

    # slender brass diadem with a garnet at the brow
    arc = [(-0.076, -0.019, 1.107), (-0.040, -0.056, 1.128),
           (0.040, -0.056, 1.128), (0.076, -0.019, 1.107)]
    for i in range(len(arc) - 1):
        beam(mb, arc[i], arc[i + 1], 0.018, 0.015, 0.019, 0.015, "brass")
    octahedron(mb, (0, -0.070, 1.134), (0.026, 0.018, 0.036), "brass")
    octahedron(mb, (0, -0.085, 1.134), (0.013, 0.012, 0.020), "blood_gem")
    return mb
