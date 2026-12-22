# miniGhost · tools/blender/extras/mgx.py
# Геометрия-кит второго поколения для Blender-моделей: чистый Python, координаты сразу
# как в игре (glTF: X вправо, Y вверх, Z вперёд, метры). Модель состоит из частей (Part)
# с собственной точкой вращения — в GLB это отдельные узлы, которые игра может анимировать.
# Каждый замкнутый примитив сам проверяет знак объёма и разворачивает грани наружу.
import math

TAU = math.pi * 2
D = math.pi / 180


def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def mul(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def norm(a):
    l = math.sqrt(dot(a, a))
    return (0.0, 1.0, 0.0) if l < 1e-12 else (a[0] / l, a[1] / l, a[2] / l)


def lerp3(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def rot(p, r):
    """Повороты в градусах: сначала Z, затем X, затем Y (как порядок 'YXZ' в three.js)."""
    x, y, z = p
    if r[2]:
        c, s = math.cos(r[2] * D), math.sin(r[2] * D); x, y = x * c - y * s, x * s + y * c
    if r[0]:
        c, s = math.cos(r[0] * D), math.sin(r[0] * D); y, z = y * c - z * s, y * s + z * c
    if r[1]:
        c, s = math.cos(r[1] * D), math.sin(r[1] * D); x, z = x * c + z * s, -x * s + z * c
    return (x, y, z)


class Part:
    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot, self.tris, self.stack = name, pivot, [], []

    # --- стек преобразований: with p.at((x,y,z), rot=(..), scale=..): ... ---
    def at(self, pos=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        s = scale if isinstance(scale, tuple) else (scale,) * 3
        part = self

        class _Ctx:
            def __enter__(self): part.stack.append((pos, rot, s)); return part
            def __exit__(self, *a): part.stack.pop()
        return _Ctx()

    def _x(self, p):
        for pos, r, s in reversed(self.stack):
            p = add(rot((p[0] * s[0], p[1] * s[1], p[2] * s[2]), r), pos)
        return p

    def solid(self, tris, mat):
        t = [tuple(self._x(p) for p in tri) for tri in tris]
        n = len(t) * 3
        c = tuple(sum(p[i] for tri in t for p in tri) / n for i in range(3))
        vol = sum(dot(sub(a, c), cross(sub(b, c), sub(d, c))) for a, b, d in t)
        if vol < 0:
            t = [(a, d, b) for a, b, d in t]
        for a, b, d in t:
            q = cross(sub(b, a), sub(d, a))
            if dot(q, q) > 1e-16:
                self.tris.append((mat, a, b, d))

    def sheet(self, tris, mat, back=None):
        """Тонкий лист: обе стороны отдельными треугольниками (материалы в игре односторонние)."""
        for tri in tris:
            a, b, c = (self._x(p) for p in tri)
            self.tris.append((mat, a, b, c)); self.tris.append((back or mat, a, c, b))

    # --- примитивы ---
    def box(self, c, size, mat, bevel=0.0, rot=(0, 0, 0), taper=(1, 1)):
        """taper — масштаб верхней грани по X и Z; bevel — фаска на всех 12 рёбрах."""
        hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
        b = min(bevel, hx * .95, hy * .95, hz * .95)
        tr = []
        with self.at(c, rot):
            def T(p):
                k = (p[1] + hy) / (2 * hy)
                return (p[0] * (1 + (taper[0] - 1) * k), p[1], p[2] * (1 + (taper[1] - 1) * k))
            q = lambda a, b_, c_, d_: tr.extend([(a, b_, c_), (a, c_, d_)])
            if b <= 0:
                v = [T((sx * hx, sy * hy, sz * hz)) for sy in (-1, 1) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                q(v[0], v[1], v[2], v[3]); q(v[7], v[6], v[5], v[4])
                for i in range(4):
                    j = (i + 1) % 4; q(v[i], v[i + 4], v[j + 4], v[j])
            else:
                V = {}
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        for sz in (-1, 1):
                            V[sx, sy, sz, 0] = T((sx * hx, sy * (hy - b), sz * (hz - b)))
                            V[sx, sy, sz, 1] = T((sx * (hx - b), sy * hy, sz * (hz - b)))
                            V[sx, sy, sz, 2] = T((sx * (hx - b), sy * (hy - b), sz * hz))
                def face(pts):  # ориентация наружу от центра
                    n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))
                    m = tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))
                    if dot(n, m) < 0: pts = pts[::-1]
                    for i in range(1, len(pts) - 1): tr.append((pts[0], pts[i], pts[i + 1]))
                for s in (-1, 1):
                    face([V[s, a, d, 0] for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                    face([V[a, s, d, 1] for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                    face([V[a, d, s, 2] for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                    for t in (-1, 1):
                        face([V[s, t, -1, 0], V[s, t, 1, 0], V[s, t, 1, 1], V[s, t, -1, 1]])
                        face([V[s, -1, t, 0], V[s, 1, t, 0], V[s, 1, t, 2], V[s, -1, t, 2]])
                        face([V[-1, s, t, 1], V[1, s, t, 1], V[1, s, t, 2], V[-1, s, t, 2]])
                        for u in (-1, 1): face([V[s, t, u, 0], V[s, t, u, 1], V[s, t, u, 2]])
            self.solid(tr, mat)

    def loft(self, rings, mat, caps=True, open_=False, back=None):
        n = len(rings[0]); tr = []
        for lo, hi in zip(rings, rings[1:]):
            for i in range(n):
                k = (i + 1) % n
                tr += [(lo[i], hi[i], hi[k]), (lo[i], hi[k], lo[k])]
        if open_:
            self.sheet(tr, mat, back); return
        if caps:
            for R, flip in ((rings[0], False), (rings[-1], True)):
                c = tuple(sum(p[i] for p in R) / n for i in range(3))
                for i in range(n):
                    k = (i + 1) % n
                    tr.append((c, R[k], R[i]) if flip else (c, R[i], R[k]))
        self.solid(tr, mat)

    def lathe(self, prof, mat, seg=12, c=(0, 0, 0), rot=(0, 0, 0), open_=False, phase=0.0, sq=(1, 1), wob=None, back=None):
        """Тело вращения вокруг Y; prof = [(радиус, y)…]; sq — сплющивание X/Z; wob(a, j) — модуляция радиуса."""
        rings = []
        for j, (r, y) in enumerate(prof):
            R = []
            for i in range(seg):
                a = phase + TAU * i / seg; k = max(r, 1e-4) * (wob(a, j) if wob else 1)
                R.append((math.sin(a) * k * sq[0], y, math.cos(a) * k * sq[1]))
            rings.append(R)
        with self.at(c, rot): self.loft(rings, mat, open_=open_, back=back)

    def cyl(self, a, b, r0, r1, mat, seg=8):
        self.tube([a, b], [r0, r1], mat, seg)

    def tube(self, pts, radii, mat, seg=6, ref=(0, 0, 1), closed=False):
        """Трубка по ломаной; радиус — число или (вдоль side, вдоль other). ref задаёт ось 'side'."""
        n = len(pts); rings = []
        rr = radii if isinstance(radii, list) else [radii] * n
        side = None
        for i, p in enumerate(pts):
            if closed: t = sub(pts[(i + 1) % n], pts[i - 1])
            elif i == 0: t = sub(pts[1], pts[0])
            elif i == n - 1: t = sub(pts[-1], pts[-2])
            else: t = add(norm(sub(pts[i + 1], p)), norm(sub(p, pts[i - 1])))
            t = norm(t)
            base = side if side else ref
            if abs(dot(norm(base), t)) > .97: base = (1, 0, 0) if abs(t[0]) < .9 else (0, 1, 0)
            side = norm(sub(base, mul(t, dot(base, t)))); oth = cross(t, side)
            w = rr[i] if isinstance(rr[i], tuple) else (rr[i], rr[i])
            rings.append([add(p, add(mul(side, math.cos(TAU * k / seg) * w[0]), mul(oth, math.sin(TAU * k / seg) * w[1]))) for k in range(seg)])
        if closed:
            tr = []
            for i in range(n):
                lo, hi = rings[i], rings[(i + 1) % n]
                for k in range(seg):
                    m = (k + 1) % seg; tr += [(lo[k], hi[k], hi[m]), (lo[k], hi[m], lo[m])]
            self.solid(tr, mat)
        else: self.loft(rings, mat)

    def ring(self, c, R, r, mat, seg=16, tseg=6, rot=(0, 0, 0), arc=(0, 360), sq=(1, 1)):
        """Тор в плоскости XY (ось Z)."""
        full = arc[1] - arc[0] >= 360; m = seg if full else seg + 1
        pts = [(math.cos((arc[0] + (arc[1] - arc[0]) * i / seg) * D) * R * sq[0], math.sin((arc[0] + (arc[1] - arc[0]) * i / seg) * D) * R * sq[1], 0) for i in range(m)]
        with self.at(c, rot): self.tube(pts, r, mat, tseg, closed=full)

    def ell(self, c, r, mat, seg=10, rings=6, rot=(0, 0, 0)):
        r = r if isinstance(r, tuple) else (r, r, r); tr = []
        P = lambda i, j: (r[0] * math.sin(math.pi * j / rings) * math.sin(TAU * i / seg), -r[1] * math.cos(math.pi * j / rings), r[2] * math.sin(math.pi * j / rings) * math.cos(TAU * i / seg))
        for j in range(rings):
            for i in range(seg):
                a, b, c_, d = P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)
                if j > 0: tr.append((a, c_, d))
                if j < rings - 1: tr.append((a, b, c_))
        with self.at(c, rot): self.solid(tr, mat)

    def gem(self, c, r, mat, rot=(0, 0, 0)): self.ell(c, r, mat, 4, 2, rot)

    def plate(self, poly, z0, z1, mat, bevel=0.0, c=(0, 0, 0), rot=(0, 0, 0)):
        """Выдавленный контур в плоскости XY от z0 до z1 (перед = z1), с фаской по передней кромке."""
        if sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly))) < 0: poly = poly[::-1]
        n = len(poly); inner = poly
        if bevel:
            inner = []
            for i in range(n):
                p, a, b = poly[i], poly[i - 1], poly[(i + 1) % n]
                e1, e2 = norm((p[0] - a[0], p[1] - a[1], 0)), norm((b[0] - p[0], b[1] - p[1], 0))
                m = norm((-(e1[1] + e2[1]), e1[0] + e2[0], 0)); k = max(.45, m[0] * -e1[1] + m[1] * e1[0])
                inner.append((p[0] + m[0] * bevel / k, p[1] + m[1] * bevel / k))
        tr = []
        for tri in earclip(inner): tr.append(tuple((x, y, z1) for x, y in tri))
        for tri in earclip(poly): tr.append(tuple((x, y, z0) for x, y in tri[::-1]))
        zb = z1 - bevel
        for i in range(n):
            j = (i + 1) % n; a, b = poly[i], poly[j]
            tr += [((*a, z0), (*b, z0), (*b, zb)), ((*a, z0), (*b, zb), (*a, zb))]
            if bevel: tr += [((*a, zb), (*b, zb), (*inner[j], z1)), ((*a, zb), (*inner[j], z1), (*inner[i], z1))]
        with self.at(c, rot): self.solid(tr, mat)

    def grid(self, rows, mat, back=None):
        tr = []
        for a, b in zip(rows, rows[1:]):
            for i in range(len(a) - 1): tr += [(a[i], b[i], b[i + 1]), (a[i], b[i + 1], a[i + 1])]
        self.sheet(tr, mat, back)


def earclip(poly):
    idx = list(range(len(poly))); out = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 2000:
        guard += 1
        for k in range(len(idx)):
            a, b, c = poly[idx[k - 1]], poly[idx[k]], poly[idx[(k + 1) % len(idx)]]
            if cr(a, b, c) <= 1e-12: continue
            if any(cr(a, b, poly[j]) >= -1e-12 and cr(b, c, poly[j]) >= -1e-12 and cr(c, a, poly[j]) >= -1e-12 for j in idx if poly[j] not in (a, b, c)): continue
            out.append((a, b, c)); idx.pop(k); break
        else: break
    for i in range(1, len(idx) - 1): out.append((poly[idx[0]], poly[idx[i]], poly[idx[i + 1]]))
    return out


def arc(cx, cy, r, a0, a1, n, sq=(1, 1)):
    return [(cx + math.cos((a0 + (a1 - a0) * i / n) * D) * r * sq[0], cy + math.sin((a0 + (a1 - a0) * i / n) * D) * r * sq[1]) for i in range(n + 1)]


def bez(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append(tuple(u ** 3 * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t ** 3 * p3[k] for k in range(len(p0))))
    return out


# Палитра (sRGB). Значение: hex или (hex, emissive hex, сила).
PAL = {
    'wood': '#7a4a2a', 'wood_dark': '#4a2c1c', 'wood_light': '#a8713f', 'wood_red': '#7d3324', 'bark': '#5b4632',
    'brass': '#c99a4e', 'brass_dark': '#8a6432', 'gold': '#e6bd62', 'copper': '#b5704c', 'copper_dark': '#7f4a34', 'copper_light': '#cb8f68',
    'iron': '#59626c', 'iron_dark': '#343b44', 'steel': '#a9b4bf', 'silver': '#cfd8e0', 'silver_dark': '#8794a3',
    'bone': '#ddd0b0', 'bone_dark': '#a8987a', 'ivory': '#efe4c8', 'ebony': '#2e2833', 'ink': '#1c1a22', 'soot': '#262228',
    'marble': '#c9ccc8', 'marble_light': '#e2e4de', 'marble_dark': '#8f9896', 'stone': '#737c78', 'stone_dark': '#4e5755', 'moss': '#66783f',
    'red': '#a33038', 'red_dark': '#6b1f2b', 'blue': '#3e5f86', 'blue_dark': '#28405e', 'teal': '#4f8f8a', 'cream': '#e8d9b4', 'white': '#eee9dc',
    'fur': '#8a5a36', 'fur_dark': '#5c3a26', 'fur_light': '#c79a6b', 'bat': '#4a3b52', 'bat_dark': '#2f2638', 'bat_pink': '#a06a7a',
    'leaf': '#4f8a45', 'leaf_dark': '#2f5f38', 'leaf_light': '#86b558', 'mouth': '#c43f5c', 'mouth_dark': '#7d2140', 'terracotta': '#a9553a', 'terra_dark': '#7a3a2a', 'soil': '#3b2a20',
    'heather': '#a85ea8', 'heather_light': '#d38fd0', 'wax': '#e9dcb8', 'paper': '#e6d6a8', 'paper_dark': '#bda77a',
    'ghost': '#9fc4bd', 'ghost_light': '#c9e6dc', 'ghost_dark': '#5f8a88', 'wool': '#d9cfc0', 'roof': '#475a78', 'roof_light': '#5f769a',
    'ember': ('#ffb45c', '#ff8c2e', 1.0), 'lamp': ('#ffd98a', '#ffb84a', 1.0), 'spirit': ('#c8fff0', '#7fe8d0', 1.0), 'rose': ('#ffb0c4', '#ff6f9a', 1.0), 'seed': ('#fff0b0', '#ffc860', 1.0), 'tear': ('#bfe8ff', '#6fc4f0', 1.0),
}
