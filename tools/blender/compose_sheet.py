# miniGhost · tools/blender/compose_sheet.py
# Adds editorial typography, frame, gradient and vignette to the raw Cycles sheet
# (qa/blender-models.render.png) and writes qa/blender-models.png (1920×1080).
# Requires Pillow + numpy (system Python is fine); fonts are the same as in the game assets.
import os
import sys
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.path.join(ROOT, "qa", "blender-models.render.png")
OUT = os.path.join(ROOT, "qa", "blender-models.png")

SERIF = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", "georgia.ttf")
SERIF_B = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", "georgiab.ttf")
SERIF_I = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", "georgiai.ttf")
MONO = "C:/Windows/Fonts/consola.ttf"
MONO_B = "C:/Windows/Fonts/consolab.ttf"
for p in (SERIF, SERIF_B, SERIF_I):
    if not os.path.exists(p):
        raise SystemExit("font missing: " + p)
if not os.path.exists(MONO):
    MONO = SERIF
if not os.path.exists(MONO_B):
    MONO_B = SERIF_B

W, H = 1920, 1080
GOLD = (208, 170, 110)
GOLD_BRIGHT = (224, 186, 124)
INK = (243, 236, 222)
SOFT = (200, 191, 175)
MUTED = (144, 138, 127)
DARK = (5, 6, 9)

base = Image.open(RAW).convert("RGB")
if base.size != (W, H):
    base = base.resize((W, H), Image.LANCZOS)

# ---------------------------------------------------------------- atmosphere pass
arr = np.asarray(base).astype(np.float32)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
nx = (xx - W * 0.5) / (W * 0.5)
ny = (yy - H * 0.47) / (H * 0.5)
rad = np.sqrt((nx / 1.02) ** 2 + (ny / 0.98) ** 2)
vig = np.clip((rad - 0.55) / 0.72, 0.0, 1.0) ** 1.7 * 0.58
# extra corner darkening
corner = np.clip((np.maximum(np.abs(nx), np.abs(ny)) - 0.68) / 0.6, 0.0, 1.0) ** 1.5 * 0.32
dark_alpha = np.clip(vig + corner, 0.0, 0.82)[..., None]
print_rgb = np.array([4.0, 5.0, 8.0], dtype=np.float32)
arr = arr * (1.0 - dark_alpha) + print_rgb * dark_alpha
# top gradient for header legibility
top_a = np.clip(1.0 - yy / 290.0, 0.0, 1.0) ** 1.5 * 0.60
# bottom gradient for legend
bot_a = np.clip((yy - 800.0) / 280.0, 0.0, 1.0) ** 1.25 * 0.93
grad_a = np.clip(top_a + bot_a, 0.0, 0.95)[..., None]
arr = arr * (1.0 - grad_a) + print_rgb * grad_a
# very gentle film grain
rng = np.random.default_rng(20261222)
grain = rng.normal(0.0, 2.6, size=(H, W, 1)).astype(np.float32)
arr = np.clip(arr + grain, 0.0, 255.0)
base = Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def font(path, size):
    return ImageFont.truetype(path, size)


def tracked_width(text, fnt, tracking):
    return sum(fnt.getlength(ch) for ch in text) + tracking * max(0, len(text) - 1)


def draw_tracked(layer, x, y, text, fnt, fill, tracking=0.0, align="left", shadow=None, shadow_blur=0):
    """Draw letter-spaced text on an RGBA layer. Returns the width."""
    w = tracked_width(text, fnt, tracking)
    if align == "right":
        x = x - w
    elif align == "center":
        x = x - w * 0.5
    if shadow:
        sh = Image.new("RGBA", layer.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(sh)
        cx = x
        for ch in text:
            d.text((cx, y + shadow[1]), ch, font=fnt, fill=shadow[0])
            cx += fnt.getlength(ch) + tracking
        if shadow_blur > 0:
            sh = sh.filter(ImageFilter.GaussianBlur(shadow_blur))
        layer.alpha_composite(sh)
    d = ImageDraw.Draw(layer)
    cx = x
    for ch in text:
        d.text((cx, y), ch, font=fnt, fill=fill)
        cx += fnt.getlength(ch) + tracking
    return w


overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))

# ---------------------------------------------------------------- header (top-left)
f_eyebrow = font(MONO_B, 12)
f_h1 = font(SERIF_B, 76)
f_sub = font(SERIF_I, 22)
f_spec = font(MONO, 11)
f_spec_b = font(MONO_B, 11)

# eyebrow with short gold rule
d = ImageDraw.Draw(overlay)
d.rectangle((66, 63, 108, 64), fill=GOLD + (220,))
draw_tracked(overlay, 122, 56, "MINIGHOST · АССЕТЫ ЗАМКА", f_eyebrow, GOLD, tracking=2.7)
# headline
draw_tracked(overlay, 64, 92, "Герои полуночи", f_h1, INK + (255,), tracking=0.3, shadow=((0, 0, 0, 190), 5), shadow_blur=10)
# italic subtitle with a dark soft shadow
draw_tracked(overlay, 67, 196, "Пять низкополигональных моделей: из Blender MCP — в GLB и Three.js", f_sub, SOFT + (255,), tracking=0.2, shadow=((0, 0, 0, 220), 2), shadow_blur=5)

# ---------------------------------------------------------------- spec block (top-right)
spec = [
    ("BLENDER", "5.0 · GLTF 2.0"),
    ("ГЕОМЕТРИЯ", "6 468 tris · 5 GLB"),
    ("МАТЕРИАЛЫ", "flat PBR · 0 текстур"),
    ("ВЕС", "GLB 533 КБ · 5 файлов"),
    ("THREE.JS", "GLTFLoader.parse · 5/5 OK"),
    ("РЕНДЕР", "Blender Cycles · 1080p"),
]
sx = 1854
sy = 58
lh = 22
for i, (label, value) in enumerate(spec):
    y = sy + i * lh
    wv = tracked_width(value, f_spec, 1.45)
    draw_tracked(overlay, sx, y, value, f_spec, (204, 196, 180, 255), tracking=1.45, align="right", shadow=((0, 0, 0, 235), 2), shadow_blur=4)
    wl = tracked_width(label, f_spec_b, 1.65)
    draw_tracked(overlay, sx - wv - 20, y, label, f_spec_b, GOLD_BRIGHT, tracking=1.65, align="right", shadow=((0, 0, 0, 235), 2), shadow_blur=4)
    if i < len(spec) - 1:
        d = ImageDraw.Draw(overlay)
        d.rectangle((sx - 440, y + 18, sx, y + 19), fill=(230, 210, 180, 26))

# ---------------------------------------------------------------- footer legend
cols = [66.0, 429.6, 793.2, 1156.8, 1520.4]
legend = [
    ("01", "Ворон-вестник", "raven · 0.47 м · 1140 tris", "уголь · синева · кора"),
    ("02", "Дозорный", "armor · 1.95 м · 1448 tris", "сталь · латунь · ткань"),
    ("03", "Скорбящая хозяйка", "bust · 1.15 м · 1454 tris", "мрамор · камень · латунь"),
    ("04", "Каменный страж", "gargoyle · 0.85 м · 1354 tris", "камень · мох · янтарь"),
    ("05", "Сова-хранительница", "owl · 0.50 м · 1072 tris", "перо · охра · янтарь"),
]
f_idx = font(MONO, 10)
f_name = font(SERIF_B, 19)
f_meta = font(MONO, 11)
f_tag = font(MONO, 9.5)
d = ImageDraw.Draw(overlay)
for cx, (idx, name, meta, tag) in zip(cols, legend):
    # vertical gold rule
    d.rectangle((int(cx), 982, int(cx) + 1, 1034), fill=GOLD + (105,))
    draw_tracked(overlay, cx + 14, 997, idx, f_idx, GOLD, tracking=1.3)
    tx = cx + 42
    draw_tracked(overlay, tx, 978, name, f_name, (243, 235, 221, 255), tracking=0.2, shadow=((0, 0, 0, 200), 2), shadow_blur=4)
    draw_tracked(overlay, tx, 1008, meta, f_meta, GOLD_BRIGHT, tracking=1.05)
    draw_tracked(overlay, tx, 1028, tag, f_tag, MUTED + (255,), tracking=0.85)

# ---------------------------------------------------------------- frame + corner marks
d = ImageDraw.Draw(overlay)
d.rectangle((22, 22, W - 23, H - 23), outline=(200, 164, 106, 60), width=1)
cm = 18
for (x0, y0, sx_, sy_) in [(22, 22, 1, 1), (W - 23, 22, -1, 1), (22, H - 23, 1, -1), (W - 23, H - 23, -1, -1)]:
    d.line((x0, y0, x0 + sx_ * cm, y0), fill=GOLD_BRIGHT + (220,), width=2)
    d.line((x0, y0, x0, y0 + sy_ * cm), fill=GOLD_BRIGHT + (220,), width=2)

final = Image.alpha_composite(base, overlay).convert("RGB")
final.save(OUT, "PNG", optimize=True)
print("saved", OUT, final.size, round(os.path.getsize(OUT) / 1024, 1), "KiB; raw:", round(os.path.getsize(RAW) / 1024, 1), "KiB")
