# miniGhost · tools/blender/models_birds.py
# "Сова-хранительница" (owl) and "Ворон-вестник" (raven): low-poly bird hero models.
# Blender axes: +Z up, front = -Y, +X = figure's left. Feet / base at z=0, centred at origin.
import math
from ghostmesh import (
    MeshBuilder, box, beam, octahedron, ellipsoid, ering, loft, tube, disc_xz, rad, lerp,
)


# =============================================================================
# OWL  (~0.50 m tall, raised ear tufts, amber eyes, folded wings)
# =============================================================================
def build_owl():
    mb = MeshBuilder("owl")

    # ------------------------------------------------------------------ body
    ellipsoid(mb, (0, 0.030, 0.236), (0.112, 0.118, 0.170), "feather_dark", seg=8, stacks=4, rot=(rad(10), 0, 0))
    # warm chest plumage plate
    ellipsoid(mb, (0, -0.048, 0.232), (0.086, 0.070, 0.130), "owl_chest", seg=8, stacks=4, rot=(rad(8), 0, 0))

    # chevron feather marks on the chest
    chevrons = [(0.310, 0.044), (0.274, 0.052), (0.238, 0.054), (0.202, 0.048)]
    for zc, w in chevrons:
        def chest_y(x, z):
            q = 1.0 - (x / 0.086) ** 2 - ((z - 0.232) / 0.130) ** 2
            return -0.048 - 0.070 * math.sqrt(max(0.05, q)) - 0.009
        p_mid = (0.0, chest_y(0.0, zc - 0.010), zc - 0.010)
        for s in (-1, 1):
            p_end = (s * w, chest_y(s * w, zc + 0.016), zc + 0.016)
            beam(mb, p_mid, p_end, 0.016, 0.012, 0.010, 0.010, "feather_mid")

    # ------------------------------------------------------------------ head
    ellipsoid(mb, (0, 0.006, 0.382), (0.102, 0.098, 0.086), "feather_dark", seg=8, stacks=4)
    # dark crown plate for silhouette
    ellipsoid(mb, (0, 0.020, 0.428), (0.082, 0.080, 0.042), "feather_mid", seg=6, stacks=3)
    # brow ridges over the facial discs
    for s in (-1, 1):
        beam(mb, (s * 0.010, -0.122, 0.441), (s * 0.086, -0.094, 0.428),
             0.022, 0.016, 0.014, 0.012, "feather_mid")
        # glowing eyes: rim -> face disc -> socket -> iris -> pupil -> flat glint
        disc_xz(mb, s * 0.045, 0.386, 0.061, 0.062, -0.114, -0.078, 6, "feather_mid")
        disc_xz(mb, s * 0.045, 0.386, 0.051, 0.052, -0.120, -0.098, 8, "owl_face")
        disc_xz(mb, s * 0.044, 0.388, 0.034, 0.035, -0.127, -0.116, 8, "owl_eye_dark")
        disc_xz(mb, s * 0.044, 0.388, 0.026, 0.027, -0.133, -0.124, 8, "owl_iris")
        disc_xz(mb, s * 0.044, 0.388, 0.012, 0.013, -0.139, -0.130, 6, "owl_pupil")
        gx, gz, gy, gr = s * 0.037, 0.397, -0.141, 0.0055
        mb.tri((gx - gr, gy, gz), (gx, gy, gz + gr * 1.2), (gx + gr, gy, gz), "owl_glint")
        mb.tri((gx + gr, gy, gz), (gx, gy, gz - gr * 1.2), (gx - gr, gy, gz), "owl_glint")
        # feather ticks on the facial disc (small highlights)
        octahedron(mb, (s * 0.078, -0.108, 0.364), (0.012, 0.008, 0.018), "feather_dark")

    # hooked beak (four-sided, slightly curved down)
    ellipsoid(mb, (0, -0.122, 0.377), (0.029, 0.024, 0.023), "owl_beak", seg=6, stacks=2)
    tube(mb, [(0, -0.118, 0.380), (0, -0.137, 0.370), (0, -0.149, 0.349)],
         [(0.029, 0.026), (0.022, 0.020), (0.004, 0.004)], "owl_beak", sides=4, caps=True)

    # raised ear tufts (layered, with lighter tips)
    for s in (-1, 1):
        tube(mb, [(s * 0.060, 0.022, 0.438), (s * 0.084, 0.023, 0.470), (s * 0.103, 0.028, 0.507)],
             [(0.030, 0.024), (0.022, 0.018), (0.004, 0.004)], "feather_mid", sides=4, caps=True)
        tube(mb, [(s * 0.042, 0.020, 0.445), (s * 0.055, 0.022, 0.471), (s * 0.064, 0.026, 0.488)],
             [(0.018, 0.016), (0.012, 0.011), (0.003, 0.003)], "feather_dark", sides=3, caps=True)

    # ------------------------------------------------------------------ wings
    for s in (-1, 1):
        # main folded wing blade
        beam(mb, (s * 0.100, 0.034, 0.328), (s * 0.086, 0.102, 0.086),
             0.086, 0.052, 0.030, 0.024, "feather_wing")
        # covert layer
        beam(mb, (s * 0.108, 0.026, 0.322), (s * 0.112, 0.070, 0.196),
             0.076, 0.048, 0.050, 0.034, "feather_mid")
        # three long primary feather tips peeking below the body
        for k, (p0, p1, w0, w1) in enumerate([
            ((s * 0.074, 0.080, 0.190), (s * 0.048, 0.130, 0.072), 0.038, 0.018),
            ((s * 0.090, 0.074, 0.196), (s * 0.076, 0.120, 0.058), 0.038, 0.018),
            ((s * 0.102, 0.064, 0.204), (s * 0.106, 0.100, 0.082), 0.036, 0.016),
        ]):
            beam(mb, p0, p1, w0, 0.024, w1, 0.012, "feather_wing")
        # one pale edge flash per wing
        beam(mb, (s * 0.106, 0.066, 0.196), (s * 0.112, 0.100, 0.076), 0.014, 0.016, 0.008, 0.009, "feather_mid")

    # ------------------------------------------------------------------ tail
    for off, mat, tip_z in [(-0.048, "feather_mid", 0.046), (0.0, "feather_wing", 0.034), (0.048, "feather_mid", 0.046)]:
        beam(mb, (off * 0.30, 0.092, 0.115), (off, 0.190, tip_z), 0.040, 0.022, 0.030, 0.012, mat)

    # ------------------------------------------------------------------ legs + talons
    for s in (-1, 1):
        # feathered "trousers"
        ellipsoid(mb, (s * 0.050, 0.008, 0.082), (0.046, 0.050, 0.058), "feather_mid", seg=6, stacks=2)
        # tarsus
        beam(mb, (s * 0.050, 0.004, 0.060), (s * 0.050, -0.002, 0.022),
             0.030, 0.034, 0.032, 0.036, "owl_feet")
        # foot pad
        ellipsoid(mb, (s * 0.050, -0.008, 0.023), (0.038, 0.048, 0.021), "owl_feet", seg=6, stacks=2)
        # three forward toes + one back toe, all touching z = 0
        for dx in (-0.028, 0.0, 0.028):
            tube(mb, [(s * 0.050 + dx * 0.45, -0.014, 0.019), (s * 0.050 + dx * 1.20, -0.072, 0.011), (s * 0.050 + dx * 1.45, -0.102, 0.004)],
                 [0.013, 0.010, 0.0035], "owl_beak", sides=3, caps=True)
        tube(mb, [(s * 0.050, 0.010, 0.018), (s * 0.050, 0.056, 0.011), (s * 0.050, 0.078, 0.004)],
             [0.012, 0.009, 0.0035], "owl_beak", sides=3, caps=True)

    return mb


# =============================================================================
# RAVEN  (~0.47 m tall including plinth, perched on a gnarled branch)
# =============================================================================
def build_raven():
    mb = MeshBuilder("raven")

    # ------------------------------------------------------------------ plinth
    n8 = 8
    loft(mb, [
        ering(0, 0, 0.000, 0.160, 0.140, n8),
        ering(0, 0, 0.030, 0.176, 0.156, n8),
        ering(0, 0, 0.055, 0.164, 0.144, n8),
        ering(0, 0, 0.070, 0.140, 0.124, n8),
    ], "stone_dark")
    loft(mb, [
        ering(0, 0, 0.062, 0.148, 0.132, n8),
        ering(0, 0, 0.078, 0.138, 0.124, n8),
    ], "stone")
    # carved notches on the front of the base
    for x in (-0.046, 0.0, 0.046):
        box(mb, (x, -0.145, 0.043), (0.018, 0.016, 0.034), "stone_dark")
    # moss on the plinth
    for center, radii in [
        ((-0.118, -0.085, 0.083), (0.046, 0.034, 0.010)),
        ((0.118, 0.060, 0.083), (0.040, 0.032, 0.010)),
        ((0.163, 0.012, 0.045), (0.016, 0.046, 0.024)),
        ((-0.020, 0.105, 0.082), (0.032, 0.022, 0.009)),
    ]:
        octahedron(mb, center, radii, "moss")

    # ------------------------------------------------------------------ gnarled perch branch
    branch_pts = [
        (-0.155, 0.030, 0.102), (-0.080, 0.010, 0.116), (0.020, 0.000, 0.122),
        (0.112, 0.012, 0.116), (0.160, -0.006, 0.106),
    ]
    tube(mb, branch_pts, [0.022, 0.028, 0.031, 0.027, 0.017], "bark", sides=5, caps=True)
    tube(mb, [(-0.095, 0.020, 0.118), (-0.128, 0.022, 0.154), (-0.150, 0.028, 0.184)],
         [0.017, 0.011, 0.004], "bark_light", sides=4, caps=True)
    tube(mb, [(0.108, 0.014, 0.116), (0.154, 0.044, 0.154)], [0.014, 0.004], "bark", sides=4, caps=True)
    # bark ridge knots
    for c, r in [((-0.040, 0.000, 0.121), (0.018, 0.030, 0.030)), ((0.082, 0.008, 0.119), (0.016, 0.026, 0.028))]:
        octahedron(mb, c, r, "bark_light")

    # ------------------------------------------------------------------ body
    ellipsoid(mb, (0, 0.028, 0.258), (0.074, 0.100, 0.125), "raven_black", seg=8, stacks=4, rot=(rad(24), 0, 0))
    # breast mass
    ellipsoid(mb, (0, -0.050, 0.270), (0.064, 0.056, 0.098), "raven_black", seg=8, stacks=3, rot=(rad(22), 0, 0))
    # neck
    ellipsoid(mb, (0, -0.038, 0.352), (0.050, 0.054, 0.056), "raven_black", seg=6, stacks=3)

    # shaggy throat hackles (sheen tips)
    hackles = [
        (-0.038, -0.060, 0.322, -0.058, -0.095, 0.262, "raven_wing", 0.024),
        (-0.012, -0.072, 0.328, -0.020, -0.112, 0.258, "raven_blue", 0.024),
        (0.014, -0.072, 0.328, 0.024, -0.110, 0.260, "raven_blue", 0.024),
        (0.040, -0.060, 0.322, 0.060, -0.094, 0.264, "raven_wing", 0.024),
    ]
    for x0, y0, z0, x1, y1, z1, mat, r0 in hackles:
        tube(mb, [(x0, y0, z0), ((x0 + x1) * 0.5 + 0.004, (y0 + y1) * 0.5 - 0.008, (z0 + z1) * 0.5), (x1, y1, z1)],
             [r0, r0 * 0.72, 0.004], mat, sides=4, caps=True)

    # ------------------------------------------------------------------ head
    ellipsoid(mb, (0, -0.060, 0.395), (0.054, 0.068, 0.055), "raven_black", seg=8, stacks=3, rot=(rad(6), 0, 0))
    # crown sheen plates
    ellipsoid(mb, (0, -0.040, 0.430), (0.044, 0.054, 0.024), "raven_wing", seg=6, stacks=3, rot=(rad(8), 0, 0))
    for s in (-1, 1):
        # darker eye socket + glowing ember eye on the side of the head
        octahedron(mb, (s * 0.039, -0.088, 0.400), (0.022, 0.026, 0.024), "raven_black")
        octahedron(mb, (s * 0.050, -0.091, 0.402), (0.011, 0.014, 0.013), "raven_eye")

    # long hooked beak
    tube(mb, [(0, -0.100, 0.397), (0, -0.145, 0.390), (0, -0.188, 0.375), (0, -0.219, 0.356)],
         [(0.033, 0.029), (0.026, 0.023), (0.014, 0.012), (0.003, 0.003)], "raven_beak", sides=4, caps=True)
    # lower mandible hint
    tube(mb, [(0, -0.104, 0.385), (0, -0.142, 0.380), (0, -0.176, 0.370)],
         [(0.019, 0.012), (0.014, 0.010), (0.003, 0.003)], "raven_beak", sides=3, caps=True)
    # nostrils and cere
    for s in (-1, 1):
        octahedron(mb, (s * 0.013, -0.126, 0.400), (0.007, 0.012, 0.006), "raven_black")

    # raised crest feathers
    tube(mb, [(0, -0.025, 0.438), (0, 0.002, 0.458), (0, 0.020, 0.474)],
         [(0.018, 0.016), (0.013, 0.012), (0.003, 0.003)], "raven_blue", sides=4, caps=True)
    for s in (-1, 1):
        tube(mb, [(s * 0.018, -0.030, 0.432), (s * 0.030, 0.008, 0.463)],
             [(0.014, 0.012), (0.003, 0.003)], "raven_wing", sides=4, caps=True)

    # ------------------------------------------------------------------ folded wings
    for s in (-1, 1):
        # main wing pad
        ellipsoid(mb, (s * 0.060, 0.052, 0.270), (0.040, 0.105, 0.125), "raven_black", seg=8, stacks=3, rot=(rad(22), 0, 0))
        # covert layer
        ellipsoid(mb, (s * 0.069, 0.044, 0.296), (0.034, 0.076, 0.084), "raven_wing", seg=6, stacks=3, rot=(rad(24), 0, 0))
        # long primaries layered toward the tail
        beam(mb, (s * 0.064, 0.090, 0.250), (s * 0.050, 0.216, 0.104), 0.046, 0.022, 0.021, 0.009, "raven_wing")
        beam(mb, (s * 0.079, 0.060, 0.242), (s * 0.086, 0.186, 0.134), 0.042, 0.020, 0.018, 0.008, "raven_black")
        beam(mb, (s * 0.047, 0.076, 0.222), (s * 0.035, 0.196, 0.086), 0.038, 0.018, 0.018, 0.008, "raven_black")
        # blue sheen streak over the shoulder of the wing
        beam(mb, (s * 0.072, 0.048, 0.304), (s * 0.076, 0.158, 0.164), 0.027, 0.013, 0.014, 0.008, "raven_blue")

    # ------------------------------------------------------------------ tail fan
    tail_feathers = [
        (-0.054, 0.100, "raven_wing", 0.046),
        (0.0, 0.086, "raven_blue", 0.052),
        (0.054, 0.100, "raven_wing", 0.046),
    ]
    for x_tip, z_tip, mat, w0 in tail_feathers:
        beam(mb, (x_tip * 0.25, 0.102, 0.222), (x_tip, 0.278, z_tip),
             w0, 0.024, 0.028, 0.010, mat)
    # upper tail coverts
    for off in (-0.030, 0.030):
        beam(mb, (off * 0.3, 0.112, 0.232), (off, 0.200, 0.128), 0.034, 0.018, 0.022, 0.010, "raven_black")

    # ------------------------------------------------------------------ legs + talons gripping the branch
    for s in (-1, 1):
        # feathered thigh tuft
        ellipsoid(mb, (s * 0.038, 0.030, 0.165), (0.031, 0.040, 0.045), "raven_black", seg=6, stacks=2)
        # tarsus down to the branch
        beam(mb, (s * 0.040, 0.032, 0.162), (s * 0.043, 0.002, 0.128), 0.026, 0.026, 0.024, 0.024, "raven_beak")
        # toes: one back, three forward, curled over the branch
        toes = [
            [(s * 0.043, 0.018, 0.128), (s * 0.046, 0.050, 0.121), (s * 0.048, 0.066, 0.111)],
            [(s * 0.043, 0.004, 0.129), (s * 0.060, -0.022, 0.124), (s * 0.066, -0.042, 0.109)],
            [(s * 0.043, 0.002, 0.129), (s * 0.044, -0.030, 0.122), (s * 0.046, -0.052, 0.106)],
            [(s * 0.043, 0.002, 0.129), (s * 0.028, -0.026, 0.122), (s * 0.022, -0.040, 0.108)],
        ]
        for toe in toes:
            tube(mb, toe, [0.011, 0.009, 0.0035], "raven_beak", sides=3, caps=True)

    return mb
