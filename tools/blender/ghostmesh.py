# miniGhost · tools/blender/ghostmesh.py
# Pure-Python low-poly mesh builder used by the Blender MCP modelling scripts.
# Coordinates here are Blender's (X right, Y back / front = -Y, Z up).
# Blender's glTF exporter converts this to glTF (X right, Y up, Z front).
import math

TAU = math.pi * 2.0


# ----------------------------------------------------------------------------
# small vector helpers
# ----------------------------------------------------------------------------
def vadd(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def vsub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vmul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def vdot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vcross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vlen(a):
    return math.sqrt(vdot(a, a))


def vnorm(a):
    l = vlen(a)
    if l < 1e-12:
        return (0.0, 0.0, 1.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def vlerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def lerp(a, b, t):
    return a + (b - a) * t


def rad(deg):
    return deg * math.pi / 180.0


def rot_vec(p, rot):
    """Rotate vector p by Euler XYZ (radians), applied X then Y then Z."""
    x, y, z = p
    rx, ry, rz = rot
    if rx:
        c, s = math.cos(rx), math.sin(rx)
        y, z = y * c - z * s, y * s + z * c
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        x, z = x * c + z * s, -x * s + z * c
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        x, y = x * c - y * s, x * s + y * c
    return (x, y, z)


def xform(p, center=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    q = (p[0] * scale[0], p[1] * scale[1], p[2] * scale[2])
    q = rot_vec(q, rot)
    return (q[0] + center[0], q[1] + center[1], q[2] + center[2])


def srgb_to_linear(c):
    c = c / 255.0
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_linear(hex_str):
    h = hex_str.lstrip('#')
    return (
        srgb_to_linear(int(h[0:2], 16)),
        srgb_to_linear(int(h[2:4], 16)),
        srgb_to_linear(int(h[4:6], 16)),
    )


# ----------------------------------------------------------------------------
# mesh accumulator
# ----------------------------------------------------------------------------
class MeshBuilder:
    def __init__(self, name):
        self.name = name
        self.tris = []  # list of (material_key, p0, p1, p2)
        self.notes = []

    def tri(self, p0, p1, p2, mat):
        self.tris.append((mat, tuple(p0), tuple(p1), tuple(p2)))

    def quad(self, p0, p1, p2, p3, mat):
        self.tri(p0, p1, p2, mat)
        self.tri(p0, p2, p3, mat)

    def poly(self, points, mat):
        for i in range(1, len(points) - 1):
            self.tri(points[0], points[i], points[i + 1], mat)

    def add_builder(self, other, offset=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0)):
        """Append another builder's triangles with an optional rigid transform about its origin."""
        for mat, a, b, c in other.tris:
            self.tri(
                xform(a, offset, rot, scale),
                xform(b, offset, rot, scale),
                xform(c, offset, rot, scale),
                mat,
            )

    def scale(self, factor, pivot=(0.0, 0.0, 0.0)):
        px, py, pz = pivot
        self.tris = [
            (mat,
             (px + (a[0] - px) * factor, py + (a[1] - py) * factor, pz + (a[2] - pz) * factor),
             (px + (b[0] - px) * factor, py + (b[1] - py) * factor, pz + (b[2] - pz) * factor),
             (px + (c[0] - px) * factor, py + (c[1] - py) * factor, pz + (c[2] - pz) * factor))
            for mat, a, b, c in self.tris
        ]

    def translate(self, dx=0.0, dy=0.0, dz=0.0):
        self.tris = [
            (mat, (a[0] + dx, a[1] + dy, a[2] + dz), (b[0] + dx, b[1] + dy, b[2] + dz), (c[0] + dx, c[1] + dy, c[2] + dz))
            for mat, a, b, c in self.tris
        ]

    def bounds(self):
        xs, ys, zs = [], [], []
        for _, a, b, c in self.tris:
            for p in (a, b, c):
                xs.append(p[0]); ys.append(p[1]); zs.append(p[2])
        return {
            "min": (min(xs), min(ys), min(zs)),
            "max": (max(xs), max(ys), max(zs)),
            "size": (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)),
            "center": ((min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5, (min(zs) + max(zs)) * 0.5),
        }

    def raw_vertex_count(self):
        return len(self.tris) * 3

    def material_counts(self):
        out = {}
        for mat, *_ in self.tris:
            out[mat] = out.get(mat, 0) + 1
        return out


# ----------------------------------------------------------------------------
# primitives
# ----------------------------------------------------------------------------
def box(mb, center, size, mat, top=(1.0, 1.0), bottom=(1.0, 1.0), rot=(0.0, 0.0, 0.0), top_shift=(0.0, 0.0)):
    """Tapered box. size = full extents (w, d, h); top/bottom scale XY ends; top_shift shifts top centre."""
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    bx, by = bottom
    tx, ty = top
    bs, ts = (top_shift[0] * 0.5, top_shift[1] * 0.5)
    local = [
        (-hx * bx, -hy * by, -hz), (hx * bx, -hy * by, -hz), (hx * bx, hy * by, -hz), (-hx * bx, hy * by, -hz),
        (-hx * tx + bs, -hy * ty + ts, hz), (hx * tx + bs, -hy * ty + ts, hz), (hx * tx + bs, hy * ty + ts, hz), (-hx * tx + bs, hy * ty + ts, hz),
    ]
    v = [xform(p, center, rot) for p in local]
    mb.quad(v[0], v[1], v[2], v[3], mat)  # bottom
    mb.quad(v[5], v[4], v[7], v[6], mat)  # top
    mb.quad(v[1], v[5], v[6], v[2], mat)  # right
    mb.quad(v[4], v[0], v[3], v[7], mat)  # left
    mb.quad(v[3], v[2], v[6], v[7], mat)  # back (+Y)
    mb.quad(v[0], v[4], v[5], v[1], mat)  # front (-Y)


def beam(mb, p0, p1, w0, d0, w1, d1, mat, ref=None, shift0=(0.0, 0.0), shift1=(0.0, 0.0), caps=True):
    """Rectangular tapered prism between arbitrary points.
    w = width along local 'side', d = depth along local 'other'.
    With the default ref=(0,1,0) and a vertical beam, side is +X and other is +Y.
    """
    axis = vsub(p1, p0)
    if vlen(axis) < 1e-9:
        return
    axis = vnorm(axis)
    if ref is None:
        ref = (0.0, 0.0, 1.0) if abs(axis[1]) > 0.92 else (0.0, 1.0, 0.0)
    side = vnorm(vcross(ref, axis))
    other = vcross(axis, side)
    s0 = vadd(vmul(side, shift0[0]), vmul(other, shift0[1]))
    s1 = vadd(vmul(side, shift1[0]), vmul(other, shift1[1]))
    a = [vadd(vadd(p0, s0), vadd(vmul(side, sx * w0 * 0.5), vmul(other, sy * d0 * 0.5))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b = [vadd(vadd(p1, s1), vadd(vmul(side, sx * w1 * 0.5), vmul(other, sy * d1 * 0.5))) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    mb.quad(b[3], b[2], b[1], b[0], mat)  # end cap
    if caps:
        mb.quad(a[0], a[1], a[2], a[3], mat)  # start cap
    mb.quad(a[0], b[0], b[1], a[1], mat)
    mb.quad(a[1], b[1], b[2], a[2], mat)
    mb.quad(a[2], b[2], b[3], a[3], mat)
    mb.quad(a[3], b[3], b[0], a[0], mat)


def octahedron(mb, center, radii, mat, rot=(0.0, 0.0, 0.0)):
    """Diamond / double pyramid (8 triangles). radii = (x, y, z) half extents."""
    rx, ry, rz = radii
    local = [
        (0, 0, -rz), (rx, 0, 0), (0, ry, 0), (-rx, 0, 0), (0, -ry, 0), (0, 0, rz),
    ]
    v = [xform(p, center, rot) for p in local]
    bottom, top = v[0], v[5]
    ring = [v[1], v[2], v[3], v[4]]
    for i in range(4):
        a, b = ring[i], ring[(i + 1) % 4]
        mb.tri(a, b, top, mat)
        mb.tri(b, a, bottom, mat)


def ellipsoid(mb, center, radii, mat, seg=8, stacks=4, rot=(0.0, 0.0, 0.0)):
    """Low-poly UV ellipsoid: seg=8, stacks=4 gives 48 flat-shaded triangles."""
    rx, ry, rz = radii
    rings = []
    for j in range(1, stacks):
        lat = -math.pi * 0.5 + math.pi * j / stacks
        cl = math.cos(lat)
        sl = math.sin(lat)
        ring = []
        for i in range(seg):
            a = TAU * i / seg
            p = (rx * cl * math.sin(a), -ry * cl * math.cos(a), rz * sl)
            ring.append(xform(p, center, rot))
        rings.append(ring)
    south = xform((0, 0, -rz), center, rot)
    north = xform((0, 0, rz), center, rot)
    for i in range(seg):
        mb.tri(south, rings[0][(i + 1) % seg], rings[0][i], mat)
    for j in range(len(rings) - 1):
        lo, hi = rings[j], rings[j + 1]
        for i in range(seg):
            k = (i + 1) % seg
            mb.quad(lo[i], lo[k], hi[k], hi[i], mat)
    for i in range(seg):
        mb.tri(rings[-1][i], rings[-1][(i + 1) % seg], north, mat)


def ering(cx, cy, z, rx, ry, n=8, rot=0.0):
    """Elliptical ring; vertex 0 is the front (-Y) when rot=0; CCW seen from +Z."""
    pts = []
    for k in range(n):
        a = rot + TAU * k / n
        pts.append((cx + rx * math.sin(a), cy - ry * math.cos(a), z))
    return pts


def chamfer_ring(hx, hy, ch, z, cx=0.0, cy=0.0):
    """Rounded-square / chamfered rectangle ring (8 points), CCW seen from +Z."""
    c = min(ch, hx * 0.9, hy * 0.9)
    pts = [
        (hx - c, -hy), (hx, -hy + c), (hx, hy - c), (hx - c, hy),
        (-hx + c, hy), (-hx, hy - c), (-hx, -hy + c), (-hx + c, -hy),
    ]
    return [(cx + x, cy + y, z) for x, y in pts]


def loft(mb, rings, mat, cap_start=True, cap_end=True, close=True):
    """Connect a list of same-length rings (bottom to top, CCW from the top axis)."""
    n = len(rings[0])
    m = n if close else n - 1
    for j in range(len(rings) - 1):
        lo, hi = rings[j], rings[j + 1]
        for i in range(m):
            k = (i + 1) % n
            mb.quad(lo[i], lo[k], hi[k], hi[i], mat)
    if cap_start:
        c = (sum(p[0] for p in rings[0]) / n, sum(p[1] for p in rings[0]) / n, sum(p[2] for p in rings[0]) / n)
        for i in range(n):
            mb.tri(c, rings[0][(i + 1) % n], rings[0][i], mat)
    if cap_end:
        c = (sum(p[0] for p in rings[-1]) / n, sum(p[1] for p in rings[-1]) / n, sum(p[2] for p in rings[-1]) / n)
        for i in range(n):
            mb.tri(c, rings[-1][i], rings[-1][(i + 1) % n], mat)


def tube(mb, points, radii, mat, sides=6, caps=True, ref=None):
    """Tapered low-poly tube along a 3D polyline (horns, tails, beaks, branches)."""
    n = len(points)
    rings = []
    for i, p in enumerate(points):
        if i == 0:
            t = vsub(points[1], points[0])
        elif i == n - 1:
            t = vsub(points[-1], points[-2])
        else:
            t = vadd(vnorm(vsub(points[i + 1], points[i])), vnorm(vsub(points[i], points[i - 1])))
        t = vnorm(t)
        r_use = ref
        if r_use is None:
            r_use = (0.0, 0.0, 1.0) if abs(t[1]) > 0.92 else (0.0, 1.0, 0.0)
        side = vnorm(vcross(r_use, t))
        other = vcross(t, side)
        rr = radii[i] if isinstance(radii, (list, tuple)) else radii
        if isinstance(rr, (list, tuple)):
            rw, rd = rr
        else:
            rw = rd = rr
        ring = []
        for k in range(sides):
            a = TAU * k / sides
            ring.append(vadd(p, vadd(vmul(side, math.cos(a) * rw), vmul(other, math.sin(a) * rd))))
        rings.append(ring)
    for j in range(n - 1):
        lo, hi = rings[j], rings[j + 1]
        for k in range(sides):
            k2 = (k + 1) % sides
            mb.quad(lo[k], lo[k2], hi[k2], hi[k], mat)
    if caps:
        c0 = points[0]
        c1 = points[-1]
        for k in range(sides):
            k2 = (k + 1) % sides
            mb.tri(c0, rings[0][k2], rings[0][k], mat)
            mb.tri(c1, rings[-1][k], rings[-1][k2], mat)


# ----------------------------------------------------------------------------
# 2D polygon triangulation + extruded plates / sheets
# ----------------------------------------------------------------------------
def _poly_area(poly):
    s = 0.0
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return s * 0.5


def _point_in_tri(p, a, b, c, eps=1e-9):
    def sign(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
    d1 = sign(p, a, b)
    d2 = sign(p, b, c)
    d3 = sign(p, c, a)
    has_neg = (d1 < -eps) or (d2 < -eps) or (d3 < -eps)
    has_pos = (d1 > eps) or (d2 > eps) or (d3 > eps)
    return not (has_neg and has_pos)


def ear_clip(poly):
    """Triangulate a simple 2D polygon. Returns list of 3 coordinate pairs (CCW)."""
    pts = [(float(x), float(y)) for x, y in poly]
    # drop consecutive duplicates
    clean = []
    for p in pts:
        if not clean or abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) > 1e-9:
            clean.append(p)
    if len(clean) > 2 and abs(clean[0][0] - clean[-1][0]) + abs(clean[0][1] - clean[-1][1]) < 1e-9:
        clean.pop()
    pts = clean
    if _poly_area(pts) < 0:
        pts.reverse()
    n = len(pts)
    if n < 3:
        return []
    if n == 3:
        return [(pts[0], pts[1], pts[2])]
    idx = list(range(n))
    out = []
    guard = 0
    while len(idx) > 3 and guard < 1000:
        guard += 1
        ear_found = False
        m = len(idx)
        for k in range(m):
            ia, ib, ic = idx[(k - 1) % m], idx[k], idx[(k + 1) % m]
            a, b, c = pts[ia], pts[ib], pts[ic]
            cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if cross <= 1e-10:
                continue
            inside = False
            for j in idx:
                if j in (ia, ib, ic):
                    continue
                if _point_in_tri(pts[j], a, b, c):
                    inside = True
                    break
            if inside:
                continue
            out.append((a, b, c))
            idx.pop(k)
            ear_found = True
            break
        if not ear_found:
            # fall back to a fan for degenerate / self-touching outlines
            break
    if len(idx) == 3:
        out.append((pts[idx[0]], pts[idx[1]], pts[idx[2]]))
    elif len(idx) > 3:
        for i in range(1, len(idx) - 1):
            out.append((pts[idx[0]], pts[idx[i]], pts[idx[i + 1]]))
    return out


def plate_xz(mb, outline_xz, y_front, y_back, mat):
    """Extruded polygon whose outline is drawn in the XZ plane (front view), thickness along Y."""
    tris = ear_clip(outline_xz)
    for a, b, c in tris:
        mb.tri((a[0], y_front, a[1]), (b[0], y_front, b[1]), (c[0], y_front, c[1]), mat)
        mb.tri((a[0], y_back, a[1]), (c[0], y_back, c[1]), (b[0], y_back, b[1]), mat)
    pts = [(float(x), float(z)) for x, z in outline_xz]
    if _poly_area(pts) < 0:
        pts.reverse()
    n = len(pts)
    for i in range(n):
        ax, az = pts[i]
        bx, bz = pts[(i + 1) % n]
        mb.quad((ax, y_front, az), (ax, y_back, az), (bx, y_back, bz), (bx, y_front, bz), mat)


def disc_xz(mb, cx, cz, rx, rz, y_front, y_back, n, mat, start=math.pi * 0.5):
    """Flat n-gon disc facing forward (-Y), used for eyes, plaques, medallions."""
    pts = []
    for k in range(n):
        a = start + TAU * k / n
        pts.append((cx + rx * math.cos(a), cz + rz * math.sin(a)))
    plate_xz(mb, pts, y_front, y_back, mat)


def sheet_grid(mb, rows, mat, flip=False):
    """Open quad sheet from a list of rows of 3D points (cape / veil / membranes)."""
    for j in range(len(rows) - 1):
        a, b = rows[j], rows[j + 1]
        for i in range(len(a) - 1):
            if flip:
                mb.quad(a[i], a[i + 1], b[i + 1], b[i], mat)
            else:
                mb.quad(a[i], b[i], b[i + 1], a[i + 1], mat)


def diamond_badge(mb, center, width, height, thickness, mat, y_axis=True):
    """Flat diamond stud/plaque. y_axis=True: lies in XZ plane facing -Y; else XY plane facing +Z."""
    cx, cy, cz = center
    if y_axis:
        box(mb, center, (width, thickness, height), mat, rot=(0, rad(45), 0))
    else:
        box(mb, center, (width, thickness, height), mat, rot=(0, 0, rad(45)))
