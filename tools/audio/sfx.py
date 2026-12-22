"""miniGhost · tools/audio/sfx.py — эффекты: монтаж записей (public domain / CC0) + синтез.
Запуск: python -I tools/audio/sfx.py <папка исходных записей> <папка wav> [префикс…]
Записи читаются только через ffmpeg в виде сырых чисел. Каждый эффект — функция в R (реестр)."""
import site, subprocess, sys
from pathlib import Path
sys.path.append(site.getusersitepackages())
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import synth as S
from synth import *

SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('.')
_cache = {}


class Missing(Exception):
    pass


def rec(name):
    if name not in _cache:
        f = next((p for p in SRC.glob(name + '.*') if p.suffix in ('.ogg', '.oga', '.wav', '.flac')), None)
        if not f:
            raise Missing(name)
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
        x = np.frombuffer(r, '<f4').astype(float)
        _cache[name] = x - x.mean()
    return _cache[name]


def speed(x, k):
    n = int(len(x) / k)
    if k > 1:
        x = fft_filter(x, lp(SR * .45 / k, 6))
    return np.interp(np.arange(n) * k, np.arange(len(x)), x)


def cut(name, a, b, k=1.0, h=70, l=13000, g=1.0, fi=.004, fo=.04):
    """Фрагмент записи: фильтры, скорость, фейды; пик приводится к g."""
    x = rec(name)
    i, j = max(0, int((a - .05) * SR)), int((b + .05) * SR)
    y = fft_filter(x[i:j], lambda f: hp(h, 3)(f) * lp(l, 2)(f))[int(a * SR) - i:][:int((b - a) * SR)]
    y = fade(y, fi, min(fo, (b - a) * .5))
    if k != 1:
        y = speed(y, k)
    return y / (np.max(np.abs(y)) + 1e-9) * g


def lay(*parts):
    """parts: (сдвиг, сигнал[, громкость])"""
    n = max(int(p[0] * SR) + len(p[1]) for p in parts)
    y = np.zeros(n)
    for p in parts:
        i = int(p[0] * SR)
        y[i:i + len(p[1])] += p[1] * (p[2] if len(p) > 2 else 1)
    return y


def pk(x, g=1.0):
    return x / (np.max(np.abs(x)) + 1e-9) * g


def verb(x, rt=1.2, mix=.25, bright=4500, size=1, tail=None, seed=5):
    ir = make_ir(rt, .012, bright, size, seed)[0]
    w = convolve(x, ir)
    y = np.zeros(len(w))
    y[:len(x)] = x
    y += w * mix
    n = min(len(y), len(x) + int((tail or rt) * SR))
    return fade(y[:n], .001, min(.4, n / SR * .3))


def thud(f=80, d=.18, k=.6, g=1.0):
    t = tline(d)
    return fade(np.sin(2 * np.pi * np.cumsum(f * (k + (1 - k) * np.exp(-t * 30))) / SR) * np.exp(-t * 6.9 / d), .002, .02) * g


def swish(d, f0, f1, q=1.0, a=.4, g=1.0, curve=1.0):
    y = swept_noise(d, f0, f1, q, curve)
    n = len(y)
    return pk(y * env(n, [(0, 0), (d * a, 1), (d, 0)]) ** 1.6, g)


def grains(d, rate, f0, f1, g=1.0, ln=(.002, .01), decay=0.0):
    """Россыпь микро-щелчков (треск, песок, хруст)."""
    y = np.zeros(int(d * SR))
    for _ in range(int(rate * d)):
        t = rng.uniform(0, d)
        n = int(rng.uniform(*ln) * SR)
        x = noise(n + 400)
        f = rng.uniform(f0, f1)
        x = fft_filter(x, bp(f, f * .35))[:n] * np.exp(-np.linspace(0, 6, n))
        i = int(t * SR)
        m = min(n, len(y) - i)
        y[i:i + m] += pk(x)[:m] * rng.uniform(.15, 1) ** 2 * np.exp(-decay * t)
    return pk(y, g)


def chord(notes, d, vowel, atk, rel):
    return lay(*[(0, choir(m, d, .5, vowel, 4, atk, rel)[j % 2], .85 ** j) for j, m in enumerate(notes)])


R = {}


def sfx(name, n=1, loud=-16, peak=.86, q=4):
    def deco(fn):
        for i in range(n):
            R[f'{name}_{i + 1}' if n > 1 else name] = (fn, i, loud, peak)
        return fn
    return deco


# ---- шаги ------------------------------------------------------------------------
KNOCK = [('knocking_on_wood_or_door', a, b) for a, b in ((.21, .40), (2.18, 2.36), (4.43, 4.6))]


@sfx('step_stone', 6)
def _(i):
    grav = [(1.42, 1.62), (14.1, 14.3), (31.0, 31.2), (44.0, 44.2), (17.0, 17.2), (22.6, 22.8)][i]
    r = rng.uniform(.92, 1.1)
    heel = modal(310 * r, [(1, 1, .07), (2.7, .7, .05), (5.1, .5, .03), (9.4, .35, .018), (14.2, .2, .012)], .12, .0008)
    ck = fft_filter(noise(int(.02 * SR)), bp(2300 * r, 900)) * np.exp(-tline(.02) * 260)
    scr = cut('assorted_gravel_rock_and_stones', *grav, h=700, l=6500, fi=.03, fo=.09)
    return verb(lay((0, thud(96 * r, .1), .8), (0, pk(heel), .42), (0, pk(ck), .3), (.012, scr, .13 + .05 * (i % 3)), (.075, pk(ck), .12), (.075, thud(120, .06), .28)), .5, .1, 3500)


@sfx('step_wood', 6)
def _(i):
    nm, a, b = KNOCK[i % 3]
    r = rng.uniform(.62, .78)
    y = cut(nm, a, b, k=r, l=1700, fo=.1)
    parts = [(0, y, .8), (0, thud(88, .14), .75), (.085, speed(y, 1.25), .3)]
    if i in (1, 4):
        x = [(.77, 1.07), (0, 0), (0, 0), (0, 0), (2.33, 2.54)][i] if i == 4 else (.77, 1.07)
        parts.append((.05, cut('creaky_wooden_swivel_chair', *x, k=.8, h=250, l=3200, fi=.05, fo=.1), .16))
    return verb(lay(*parts), .35, .07, 3000)


@sfx('step_carpet', 5)
def _(i):
    a, b = [(1.39, 1.58), (2.45, 2.63), (3.70, 3.85), (4.82, 4.96), (5.93, 6.11)][i]
    y = cut('hardcover_books_dropped', a, b, k=rng.uniform(.62, .75), l=420, fi=.012, fo=.12)
    br = fft_filter(noise(int(.16 * SR)), lambda f: bp(1500, 900)(f)) * env(int(.16 * SR), [(0, 0), (.03, 1), (.16, 0)]) ** 2
    return lay((0, y, .9), (.01, pk(br), .1), (.09, thud(70, .09), .25))


# ---- кот и мыши ------------------------------------------------------------------
MEOW = [('meow_of_a_pleading_cat', .28, 1.55, 200), ('meow_of_a_siamese_cat_freemaster2', .02, 1.15, 200), ('meow_of_a_pleading_cat', 6.68, 7.62, 200),
        ('2015_11_24', .12, .98, 250), ('meow_of_a_pleading_cat', 3.6, 4.87, 200)]


@sfx('cat_meow', 5)
def _(i):
    nm, a, b, h = MEOW[i]
    return verb(cut(nm, a, b, h=h, l=9000, fi=.02, fo=.08), .7, .08)


@sfx('cat_purr_loop')
def _(i):
    x = fft_filter(rec('purring_cat'), lambda f: hp(38, 3)(f) * lp(5200)(f) * (1 + 1.2 * np.exp(-((f - 120) / 90) ** 2)))
    return ('loop', x[int(.9 * SR):int(8.7 * SR)], .5)


@sfx('cat_pounce', 2, -17)
def _(i):
    return lay((0, swish(.28, 500, 1700 + 300 * i, .8, .5), .4), (.24, thud(74, .16), .9), (.235, cut('hardcover_books_dropped', 2.45, 2.6, k=.8, l=700), .5), (.3, grains(.12, 60, 2500, 6000), .06))


@sfx('mouse_squeak', 4, -18)
def _(i):
    parts, t = [], 0
    for _ in range(2 + i % 3):
        d = rng.uniform(.045, .085)
        tt = tline(d)
        f = rng.uniform(4200, 5600) * (1 + rng.uniform(.12, .3) * np.sin(np.pi * tt / d * rng.uniform(.7, 1.2)))
        ph = 2 * np.pi * np.cumsum(f) / SR
        y = (np.sin(ph + .5 * np.sin(ph * .5)) + .25 * np.sin(2 * ph)) * np.sin(np.pi * tt / d) ** .7
        parts.append((t, y + noise(len(y)) * .03 * np.sin(np.pi * tt / d), rng.uniform(.6, 1)))
        t += d + rng.uniform(.03, .08)
    return verb(lay(*parts), .4, .08)


# ---- огонь, вода, ветер -----------------------------------------------------------
@sfx('fire_loop')
def _(i):
    x = rec('barbecue')[int(23 * SR):int(41 * SR)]
    x = fft_filter(x, lambda f: hp(260, 2)(f) * lp(11000)(f))
    n = len(x)
    low = fft_filter(noise(n), lambda f: bp(95, 60)(f) + .3 * bp(260, 120)(f))
    lfo = np.interp(np.arange(n) / SR, np.arange(0, n / SR + .3, .17), rng.uniform(.45, 1, len(np.arange(0, n / SR + .3, .17))))
    crack = lay(*[(rng.uniform(.3, n / SR - .6), cut('bones_breaking_wood_fire_ice_crackling', *s, h=350, l=9000), rng.uniform(.12, .4)) for s in FCR * 2])[:n]
    crack = np.pad(crack, (0, n - len(crack)))
    return ('loop', x / np.std(x) * .10 + low / np.std(low) * lfo * .085 + crack * .3, 1.2)


FCR = [(8.03, 8.2), (10.2, 10.35), (19.6, 19.8), (21.4, 21.6), (24.4, 24.6), (43.7, 43.95)]


@sfx('fire_crackle', 5, -19)
def _(i):
    return lay((0, cut('bones_breaking_wood_fire_ice_crackling', *FCR[i], h=300, l=10000), 1), (rng.uniform(.05, .15), grains(.35, 45, 1200, 6500, decay=5), .5))


@sfx('fire_stoke')
def _(i):
    return lay((0, cut('hitting_wooden_pole', 1.29, 1.5, k=.7, l=2200), .7), (.22, cut('hitting_wooden_pole', 3.56, 3.9, k=.62, l=1800), .55), (.15, swish(1.3, 180, 700, .7, .35), .7),
               (.3, grains(1.3, 60, 1000, 6500, decay=1.6), .65), (.5, cut('bones_breaking_wood_fire_ice_crackling', *FCR[4], h=300), .6), (.95, cut('bones_breaking_wood_fire_ice_crackling', *FCR[1], h=300), .4))


@sfx('candle_light')
def _(i):
    return verb(lay((0, cut('cheap_cigarette_lighter', .09, .4, h=500, l=9500), .55), (.16, swish(.55, 300, 1300, .7, .3), .5), (.3, grains(.5, 30, 2000, 7000, decay=4), .16),
                    (.22, harp(81, 1.8, .4), .2), (.32, harp(88, 1.8, .4), .16)), 1.4, .22)


@sfx('candle_flare', 1, -16)
def _(i):
    y = lay((0, swish(1.3, 140, 1500, .6, .25), .9), (.12, grains(1.2, 40, 1500, 7000, decay=2), .2))
    ch = chord((69, 76, 81), 1.6, 'a', .4, 1.2)
    return verb(lay((0, y), (.12, pk(ch), .42), (.15, harp(69, 2.6, .5), .3), (.27, harp(76, 2.6, .5), .3), (.39, harp(81, 2.6, .5), .3), (.51, harp(88, 2.4, .5), .26)), 2.6, .3)


@sfx('wind_loop')
def _(i):
    x = rec('howling_wind')
    seg = x[int(20 * SR):int(48 * SR)]
    return ('loop', fft_filter(seg, lambda f: hp(60, 2)(f) * lp(4200)(f)), 3.0)


@sfx('water_loop')
def _(i):
    try:
        x = rec('fountain_in_toulouse')[int(12 * SR):int(28 * SR)]
    except Missing:
        x = rec('la_fontaine_de_la_place')[int(58 * SR):int(74 * SR)]
    return ('loop', fft_filter(x, lambda f: hp(220, 2)(f) * lp(9000)(f)), 1.5)


@sfx('water_drip', 4, -20)
def _(i):
    f = [780, 1010, 640, 1240][i]
    t = tline(.16)
    y = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.1 * (t / .16) ** 1.6)) / SR) * np.exp(-t * 34)
    k = grains(.02, 200, 2500, 6000)
    return verb(lay((0, k, .12), (.012, fade(y, .002, .03)), (.13 + .03 * i, fade(speed(y, 1.3), .002, .03), .3)), 1.8, .5, 5000, tail=1.4)


@sfx('bubbles', 3, -20)
def _(i):
    parts = []
    for _ in range(7 + i * 2):
        f, d = rng.uniform(150, 420), rng.uniform(.05, .12)
        t = tline(d)
        parts.append((rng.uniform(0, .9), fade(np.sin(2 * np.pi * np.cumsum(f * (1 + .9 * (t / d) ** 2)) / SR) * np.sin(np.pi * t / d), .003, .01), rng.uniform(.3, 1)))
    return fft_filter(lay(*parts), lp(2600))


@sfx('cauldron_stir')
def _(i):
    return lay((0, R['bubbles_3'][0](2), .7), (.5, R['bubbles_2'][0](1), .6), (0, swish(1.5, 260, 620, .8, .4), .45), (.35, cut('hitting_a_wire_cage', .8, 1.5, k=.8, h=180, l=2200), .22), (1.05, cut('hitting_a_wire_cage', 4.44, 5.1, k=.86, h=180, l=2200), .16))


@sfx('fountain_start')
def _(i):
    x = rec('la_fontaine_de_la_place')[int(60 * SR):int(63.2 * SR)]
    x = pk(fft_filter(x, lambda f: hp(200)(f) * lp(9000)(f))) * env(len(x), [(0, 0), (.9, .15), (1.8, 1), (2.6, .8), (3.2, 0)])
    return verb(lay((0, cut('open_metallic_door', .3, 1.05, k=.7, l=2600), .3), (.45, R['bubbles_3'][0](2), .7), (.5, x, .9)), 1.2, .18)


@sfx('thunder', 3, -14, .9)
def _(i):
    a, b = [(6.32, 12.0), (67.85, 74.5), (88.3, 95.5)][i]
    y = cut('storm_thunderbolts', a, b, k=.88, h=32, l=6500, fi=.01, fo=2.2)
    n = len(y)
    low = fft_filter(noise(n), lambda f: bp(48, 24)(f)) * env(n, [(0, 0), (.15, 1), (1.6, .7), (n / SR, 0)])
    return lay((0, y), (.05, pk(low), .28))


# ---- двери, замки, механизмы --------------------------------------------------------
@sfx('door_open', 2)
def _(i):
    a, b, k = [(5.84, 7.05, .62), (4.31, 5.6, .55)][i]
    return verb(lay((0, cut('springlocked_cellar_door', 4.22, 4.55, k=.8, l=5000), .55), (.22, cut('squeaky_door', a, b, k=k, h=110, l=5200, fi=.06, fo=.25), .6),
                    (.3, swish(1.7, 90, 260, .8, .5), .3), (1.95, thud(58, .32), .7), (1.95, cut('knocking_on_wood_or_door', 2.18, 2.4, k=.45, l=900), .6)), 1.6, .16, 3500)


@sfx('door_locked', 2)
def _(i):
    p = [(0, cut('rusty_metal_door_clasp', 10.02, 10.35, k=.9, l=6500), .55), (.3, cut('knocking_on_wood_or_door', 2.18, 2.38, k=.5, l=1100), .9), (.31, thud(66, .2), .5),
         (.52, cut('rusty_metal_door_clasp', 10.1, 10.35, k=1.02, l=6500), .4), (.66, cut('knocking_on_wood_or_door', .21, .42, k=.52, l=1100), .75)]
    return verb(lay(*(p if i == 0 else p[:3] + [(.6, p[4][1], .5)])), 1.0, .14, 3500)


@sfx('lock_click', 3, -18)
def _(i):
    y = [cut('springlocked_cellar_door', 4.22, 4.4, k=1.15), cut('springlocked_cellar_door', 5.77, 5.87, h=300, k=.9), cut('rusty_metal_door_clasp', 4.6, 4.85, k=1.2, h=300)][i]
    return lay((0, y, .8), (.004, thud(170, .06), .3))


@sfx('lock_open')
def _(i):
    return verb(lay((0, cut('rusty_metal_door_clasp', 8.1, 8.25, h=200), .3), (.1, cut('rusty_metal_door_clasp', 4.6, 5.35, k=.85), .5), (.85, cut('springlocked_cellar_door', 4.22, 4.57, k=.78), .9), (.87, thud(84, .2), .6)), 1.0, .15)


@sfx('unlock')
def _(i):
    return verb(lay((0, R['lock_open'][0](0), .75), *[(1.0 + j * .11, harp(m, 2.4, .55), .3) for j, m in enumerate((69, 73, 76, 81))], (1.35, celesta(93, 1.8, .4), .14)), 1.8, .18)


@sfx('lever_pull')
def _(i):
    return verb(lay((0, cut('rusty_metal_door_clasp', 12.62, 13.9, k=.72, l=5000, fo=.2), .55), (.4, cut('metal_cabinet_door_jarring', 2.4, 3.6, k=.7, l=3000, fi=.1), .3), (1.75, cut('metal_drop_thump', .05, .7, k=.8), .9), (1.75, thud(60, .3), .7)), 1.4, .18, 3500)


@sfx('chain_rattle', 3, -18)
def _(i):
    parts = []
    for j in range(16 + 5 * i):     # звенья: короткие модальные удары железа
        f = rng.uniform(900, 2300)
        x = modal(f, [(1, .8, .10), (2.31, 1, .08), (3.87, .7, .05), (5.9, .4, .03)], .14, .0006)
        parts.append((abs(rng.normal(.25 + .3 * (j % 3), .16)), pk(x), rng.uniform(.15, 1) ** 1.5))
    parts.append((0, cut('rusty_metal_door_clasp_02', *[(16.28, 17.3), (17.55, 18.1), (12.14, 12.59)][i], k=.85, h=250), .4))
    return verb(lay(*parts), 1.1, .16)


@sfx('stone_grind')
def _(i):
    x = rec('assorted_gravel_rock_and_stones')[int(47.45 * SR):int(49.7 * SR)]
    y = pk(fft_filter(speed(x, .6), lambda f: hp(45)(f) * lp(2600)(f)))
    n = len(y)
    lowr = fft_filter(noise(n), bp(75, 40))
    return verb(lay((0, y * env(n, [(0, 0), (.25, 1), (n / SR - .5, .9), (n / SR, 0)]), .8), (0, pk(lowr) * env(n, [(0, 0), (.3, 1), (n / SR - .3, 1), (n / SR, 0)]), .5), (n / SR - .15, thud(48, .4), .9)), 1.6, .16, 3000)


@sfx('mouse_trap', 1, -17)
def _(i):
    return lay((0, cut('springlocked_cellar_door', 15.95, 16.12, h=250), 1), (.003, cut('hitting_wooden_pole', .1, .19, k=1.1), .7), (.03, pk(modal(1750, [(1, 1, .3), (2.4, .6, .2), (4.1, .3, .1)], .35)), .25), (.12, cut('hitting_wooden_pole', 3.37, 3.44, k=1.3), .25))


CREAK = [('creaky_wooden_casket', .08, 1.1, .8), ('door_handle_creaking', .4, 1.15, .75), ('door_handle_creaking', 1.7, 2.7, .7), ('squeaky_door', 1.09, 1.6, .5), ('creaky_wooden_swivel_chair', 3.68, 4.66, .75)]


@sfx('creak', 5, -20)
def _(i):
    nm, a, b, k = CREAK[i]
    return verb(cut(nm, a, b, k=k, h=120, l=3800, fi=.08, fo=.25), 1.2, .2, 3500)


@sfx('ladder_creak')
def _(i):
    return verb(lay((0, cut('creaky_wooden_casket', .08, 1.12, k=.72, l=4500, fi=.03), .7), (.5, cut('creaky_wooden_swivel_chair', 3.68, 4.14, k=.7), .35), (1.35, cut('knocking_on_wood_or_door', .21, .4, k=.6, l=1500), .55)), .7, .1)


@sfx('swing_creak')
def _(i):
    return verb(lay((0, cut('open_metallic_door', 1.91, 2.7, k=.85, h=250, l=5000, fi=.1, fo=.3), .6), (1.1, cut('open_metallic_door', 3.64, 4.5, k=.8, h=250, l=5000, fi=.12, fo=.35), .5), (.2, cut('door_handle_creaking', .4, 1.1, k=.6, l=2500, fi=.1), .25)), 1.3, .18)


@sfx('chest_open')
def _(i):
    return verb(lay((0, cut('rusty_metal_door_clasp', 4.6, 5.3, k=.95), .35), (.5, cut('creaky_wooden_casket', .08, 1.12, k=.62, l=5000), .65), (.7, cut('door_handle_creaking', .4, 1.1, k=.55, l=2600, fi=.1), .35), (2.1, cut('knocking_on_wood_or_door', 4.43, 4.65, k=.5, l=1200), .8), (2.1, thud(70, .22), .55)), .8, .1)


# ---- книги, стекло, посуда, металл -----------------------------------------------------
PAGES = [(6.97, 7.85), (8.33, 9.1), (10.53, 11.4), (17.71, 18.5), (19.31, 20.2)]


@sfx('page_turn', 5, -20)
def _(i):
    if i == 4:
        return cut('turning_a_page', 1.14, 2.4, h=300, l=11000, fi=.03, fo=.2)
    return cut('book_paper_pages_assorted', *PAGES[i], h=350, l=11000, fi=.03, fo=.15)


@sfx('book_open')
def _(i):
    return lay((0, cut('hardcover_books_dropped', 2.45, 2.63, k=.8, l=900), .5), (.08, cut('book_paper_pages_assorted', *PAGES[3], h=300), .55), (.62, cut('hardcover_books_dropped', 3.7, 3.85, k=.62, l=700), .6))


@sfx('book_fall', 3)
def _(i):
    a, b = [(1.39, 1.6), (4.82, 5.0), (7.07, 7.25)][i]
    return verb(lay((0, cut('hardcover_books_dropped', a, b, k=.85, h=50), 1), (0, thud(72, .2), .5), (.09, cut('book_paper_pages_assorted', *PAGES[i], h=400), .16)), .8, .12, 3500)


@sfx('glass_ting', 4, -20)
def _(i):
    a, b = [(47.31, 48.3), (48.48, 49.5), (51.31, 52.3), (30.75, 31.8)][i]
    return verb(cut('binging_glass', a, b, h=500, fo=.35), 1.0, .14, 7000)


@sfx('bottle_clink', 3, -19)
def _(i):
    a, b = [(34.09, 34.6), (14.73, 15.0), (53.63, 54.0)][i]
    y = cut('binging_glass', a, b, k=.72, h=300, fo=.12)
    return verb(lay((0, y), (.11 + .03 * i, speed(y, 1.13), .5), (.0, thud(210, .05), .2)), .9, .16)


@sfx('wine_tap')
def _(i):
    try:
        y = cut('pouring_wine', 5.3, 8.0, h=180, l=9000, fi=.15, fo=.4)
    except Missing:
        y = swish(2.4, 700, 1500, .7, .3)
    return lay((0, cut('hitting_wooden_pole', 1.89, 1.98, k=.8), .5), (.1, cut('open_metallic_door', 1.95, 2.3, k=1.1, h=300, fi=.04), .2), (.35, y, .8), (3.05, cut('hitting_wooden_pole', .72, .79, k=.8), .35))


@sfx('bowl_place')
def _(i):
    return verb(lay((0, cut('chiming_pottery', 22.81, 23.5, h=150, fo=.3), .8), (0, cut('knocking_on_wood_or_door', .21, .36, k=.8, l=1500), .5), (.13, cut('chiming_pottery', 19.29, 19.8, h=300, fo=.25), .25)), .6, .1)


@sfx('pot_clang', 2)
def _(i):
    a, b = [(5.70, 6.45), (24.78, 25.8)][i]
    y = pk(modal((412, 356)[i], [(1, .7, 1.2), (1.62, 1, .8), (2.74, .8, .5), (3.9, .7, .3)], 1.3, .0008))
    return verb(lay((0, cut('metal_pot_and_lid_percu', a, b, h=140, fo=.25), .9), (0, y, .16)), 1.0, .14)


@sfx('armor_clank', 3)
def _(i):
    parts = []
    for j in range(5 + i):
        f = rng.uniform(520, 1500)
        parts.append((j * rng.uniform(.05, .11), .55 * pk(modal(f, [(1, .8, .35), (1.72, 1, .24), (2.9, .8, .15), (4.6, .5, .09), (7.1, .4, .05)], .45, .0006)), rng.uniform(.3, 1)))
    return verb(lay(*parts, (0, cut('metal_legs_guns_and_gizmos', *[(2.57, 3.55), (5.42, 6.5), (14.36, 15.2)][i], k=.8, h=180), .75), (0, thud(110, .1), .3)), 1.2, .18)


@sfx('chess_move', 3, -20)
def _(i):
    a, b = [(.72, .79), (3.37, 3.44), (2.46, 2.53)][i]
    return lay((0, swish(.12, 1800, 900, .8, .4), .06), (.1, cut('hitting_wooden_pole', a, b, k=.95, h=150), .9), (.1, thud(190, .05), .4))


@sfx('barrel_knock', 2)
def _(i):
    y = pk(modal((92, 104)[i], [(1, 1, .5), (1.52, .7, .35), (2.18, .5, .25), (3.4, .3, .12)], .7, .002))
    k = cut(*KNOCK[i], k=.55, l=1600)
    return verb(lay((0, y, .8), (0, k, .6), (.34, y, .6), (.34, k, .5)), 1.1, .2, 2600)


@sfx('clock_tick', 2, -20)
def _(i):
    a = (.04, 1.08)[0] if i == 0 else 1.05
    x = rec('clock_ticking')
    seg = x[int((8.0 if i == 0 else 9.0) * SR):int((9.0 if i == 0 else 10.0) * SR)]
    j = int(np.argmax(np.abs(fft_filter(seg, hp(300)))))
    t0 = (8.0 if i == 0 else 9.0) + j / SR - .012
    y = cut('clock_ticking', t0, t0 + .22, k=(.82, .74)[i], h=140, l=6500, fo=.12)
    return verb(lay((0, y), (.002, pk(modal((148, 124)[i], [(1, 1, .16), (2.3, .4, .08)], .2)), .5)), .8, .14, 3500)


@sfx('globe_spin')
def _(i):
    y = swish(2.3, 380, 700, 1.1, .2) * (1 + .35 * np.sin(2 * np.pi * np.cumsum(np.linspace(7, 2.2, int(2.3 * SR))) / SR))
    tick = [(sum(.09 * 1.13 ** q for q in range(j)), cut('hitting_wooden_pole', .72, .76, k=1.5, h=500), .30 * .9 ** j) for j in range(12)]
    return lay((0, y, .5), (0, cut('creaky_wooden_swivel_chair', .77, 1.07, k=.6), .4), *tick)


@sfx('telescope_turn')
def _(i):
    tick = [(.1 + .105 * j, cut('springlocked_cellar_door', 5.77, 5.84, h=900, k=1.2), .3 + .1 * (j % 2)) for j in range(9)]
    return verb(lay((0, cut('metal_cabinet_door_jarring', .6, 1.9, k=.8, h=140, l=2600, fi=.12, fo=.3), .4), (.1, cut('winding_a_music_box', 1.24, 1.84, k=.75, h=300), .35), *tick, (1.15, cut('metal_drop_thump', .05, .4, k=1.1), .5)), 1.4, .16)


@sfx('orrery_turn')
def _(i):
    p = [(.25 + .42 * j, handbell(hz(m), 2.2, .5), .3) for j, m in enumerate((76, 81, 84, 83, 88, 93))]
    return verb(lay((0, swish(3.0, 160, 240, .9, .4), .3), (0, cut('winding_a_music_box', 2.14, 5.02, h=400, fi=.05, fo=.2), .22), *p), 3.2, .32, 6000, 1.6)


# ---- птицы и крылья ------------------------------------------------------------------
@sfx('owl_hoot', 2, -20)
def _(i):
    def hoot(d, f, v=1):
        t = tline(d)
        fr = f * (1 + .035 * np.sin(np.pi * t / d)) * (1 + .012 * np.sin(2 * np.pi * 6.5 * t))
        ph = 2 * np.pi * np.cumsum(fr) / SR
        y = np.sin(ph) + .1 * np.sin(2 * ph) + .04 * np.sin(3 * ph)
        b = fft_filter(noise(len(t)), bp(f * 1.1, 140))
        return (y + b / np.std(b) * .07) * env(len(t), [(0, 0), (d * .22, 1), (d * .7, .85), (d, 0)]) ** 1.3 * v
    f = (392, 365)[i]
    seq = [(0, hoot(.75, f)), (2.0, hoot(.16, f * .97, .45)), (2.4, np.concatenate([hoot(1.15, f * 1.01) * (1 - .28 * (np.sin(2 * np.pi * 13 * tline(1.15)) > 0) * np.linspace(1, 0, len(tline(1.15))))]))]
    return verb(lay(*(seq if i == 0 else seq[1:2] + [(.4, seq[2][1])])), 2.8, .35, 2600, 2)


@sfx('raven_caw', 3, -19)
def _(i):
    def caw(d, f):
        t = tline(d)
        fr = f * (1 + .12 * np.sin(np.pi * t / d) - .1 * t / d) * (1 + .04 * fft_filter(noise(len(t)), lp(60)) / .05 * .05)
        ph = np.cumsum(fr) / SR
        saw = 2 * (ph % 1) - 1
        jit = 1 + .55 * np.sign(np.sin(2 * np.pi * ph / 2))     # субгармоника — хрип
        x = saw * jit + noise(len(t)) * .5
        F = lambda q: bp(1250, 260)(q) + .75 * bp(1900, 300)(q) + .3 * bp(3100, 500)(q) + .12 * bp(600, 300)(q)
        return pk(fft_filter(x, F)) * env(len(t), [(0, 0), (.03, 1), (d * .6, .8), (d, 0)])
    n = (2, 1, 3)[i]
    return verb(lay(*[(j * .5 + rng.uniform(0, .05), caw(rng.uniform(.26, .36), rng.uniform(300, 345)), 1 - .15 * j) for j in range(n)]), 2.0, .22, 3500, 1.6)


@sfx('wings_flap', 2, -19)
def _(i):
    p = [(.115 * j * (1 + .04 * j), swish(.13, 420, 900 + 200 * (j % 2), .7, .35), .95 ** j * rng.uniform(.7, 1)) for j in range(9 + 2 * i)]
    p += [(.115 * j * (1 + .04 * j) + .03, thud(90, .07), .25) for j in range(9)]
    return lay(*p)


@sfx('bat_flutter', 3, -21)
def _(i):
    p = [(.052 * j + rng.uniform(0, .008), swish(.05, 1100, 2100, .8, .35), rng.uniform(.4, 1) * np.sin(np.pi * (j + 1) / 20)) for j in range(19)]
    for _ in range(3 + i):
        d = .035
        t = tline(d)
        p.append((rng.uniform(.1, .9), np.sin(2 * np.pi * np.cumsum(np.linspace(9200, 6100, len(t))) / SR) * np.sin(np.pi * t / d), .16))
    return verb(lay(*p), .8, .12)


# ---- призраки ------------------------------------------------------------------------
def whisper(seed, n):
    r = np.random.default_rng(seed)
    parts, t = [], 0
    for j in range(n):
        d = r.uniform(.13, .28)
        F = VOWEL['aouei'[r.integers(0, 5)]]
        F2 = VOWEL['aouei'[r.integers(0, 5)]]
        m = int(d * SR)
        x = r.standard_normal(m)
        sh = lambda G: (lambda q: sum(a ** .6 * np.exp(-((q - c * 1.12) / (b * 2.2)) ** 2) for c, b, a in G))
        w = np.linspace(0, 1, m)
        y = pk(fft_filter(x, sh(F))) * (1 - w) + pk(fft_filter(x, sh(F2))) * w
        parts.append((t, y * env(m, [(0, 0), (d * .25, 1), (d * .6, .8), (d, 0)])))
        if r.random() < .6:     # шипящая согласная
            c = int(r.uniform(.05, .11) * SR)
            s = pk(fft_filter(r.standard_normal(c), bp(r.uniform(3800, 6500), 1500))) * np.sin(np.pi * np.linspace(0, 1, c))
            parts.append((max(0, t - .05), s, .3))
        t += d + r.uniform(.0, .12) + (.18 if r.random() < .25 else 0)
    return lay(*parts)


@sfx('ghost_whisper', 5, -19)
def _(i):
    a = whisper(40 + i, 5 + i % 3)
    b = whisper(80 + i, 4 + i % 3)
    return verb(lay((0, a), (.21, speed(b, .86), .5)), 3.0, .55, 5200, 1.8, tail=2.2)


@sfx('ghost_appear', 1, -17)
def _(i):
    d = 3.2
    rev = pk(verb(lay((0, harp(57, 2.5, .6)), (0, harp(64, 2.4, .6), .8)), 2.2, .6))[::-1][-int(1.6 * SR):]
    ch = chord((57, 64, 71), 1.6, 'u', 1.1, 1.4)
    return verb(lay((0, swish(d, 200, 1500, 1.3, .55), .5), (0, rev, .5), (.5, pk(ch), .65), (1.55, whisper(7, 4), .22), (1.6, celesta(88, 2, .4), .1)), 3.4, .4, 4800, 2, tail=2.2)


@sfx('ghost_vanish', 1, -18)
def _(i):
    ch = chord((64, 69), .7, 'o', .1, 1.7)
    t = np.linspace(0, 1, len(ch))
    ch = np.interp(np.cumsum(1 - .28 * t), np.arange(len(ch)), ch)   # соскальзывает вниз
    return verb(lay((0, swish(1.9, 1700, 190, 1.2, .12), .6), (0, pk(ch), .6), (.05, celesta(83, 1.6, .5), .16), (.2, celesta(76, 1.6, .5), .16), (.38, celesta(71, 1.8, .5), .16)), 3.2, .45, 4800, 2, tail=2.2)


# ---- музыкальные отклики ----------------------------------------------------------------
@sfx('note_pickup')
def _(i):
    return verb(lay((0, cut('book_paper_pages_assorted', *PAGES[1], h=500), .4), (.12, harp(74, 2, .6), .55), (.24, harp(81, 2, .6), .5), (.36, celesta(86, 1.8, .5), .3)), 1.8, .25)


@sfx('item_pickup')
def _(i):
    return verb(lay((0, swish(.25, 500, 1600, .8, .5), .12), *[(.05 + .09 * j, harp(m, 2.2, .6), .5) for j, m in enumerate((69, 74, 76, 81))], (.42, celesta(88, 2, .5), .28)), 2.0, .28)


@sfx('item_give')
def _(i):
    ch = pk(chord((64, 69), 1.2, 'a', .5, 1.2))
    return verb(lay(*[(.13 * j, harp(m, 2.6, .6), .5) for j, m in enumerate((57, 64, 69, 73, 76, 81))], (.7, musicbox(88, 2.4, .6), .3), (.9, musicbox(93, 2.4, .5), .25), (.35, ch, .28)), 2.8, .32)


@sfx('chime', 2, -18)
def _(i):
    return verb(lay(*[(.095 * j, handbell(hz(m), 2.4, .6), .8 - .12 * j) for j, m in enumerate(((81, 85, 88, 93), (81, 86, 88, 93))[i])]), 2.0, .25)


@sfx('star_chime', 2, -19)
def _(i):
    p = [(.075 * j + rng.uniform(0, .05), handbell(hz(m), 2.6, .5), rng.uniform(.4, .9)) for j, m in enumerate([(88, 93, 95, 100, 97, 105), (105, 100, 97, 95, 93, 88)][i])]
    return verb(lay(*p), 3.8, .5, 7500, 2)


@sfx('harp_string', 4, -18)
def _(i):
    return verb(lay((0, harp((57, 64, 69, 72)[i], 3.2, .7), 1), (.06, harp((64, 72, 76, 81)[i], 3, .5), .5)), 2.0, .22)


@sfx('bell_small', 2)
def _(i):
    return verb(handbell(880 * (1, 1.002)[i], 2.6, .8) + .3 * handbell(1108 * 1.001, 2.6, .5), 2.2, .24)


@sfx('bell', 1, -13, .9)
def _(i):
    return verb(bell(220, 7.5, .9, .7), 4.0, .22, 3500, 2, tail=.5)


@sfx('bell_strong', 1, -11, .92)
def _(i):
    return verb(lay((0, bell(220, 9, 1, 1.0)), (0, thud(62, .5), .16)), 4.5, .26, 4200, 2, tail=.8)


@sfx('organ', 1, -15)
def _(i):
    mx = Mix(5.6, tail=4)
    for t, ns, d in ((0, (45, 52, 57, 60, 64, 69), 1.9), (1.95, (41, 48, 57, 60, 65, 69), 1.5), (3.45, (40, 47, 56, 59, 64, 71), 1.9)):
        for m in ns:
            mx.add(t, organ(m, d, .5), .5, 0, .5)
        mx.add(t, organ(ns[0] - 12, d, .5, stops=(1, 0, .2, 0, 0)), .6, 0, .3)
    return mx.render(make_ir(3.6, .03, 4800, 2)).mean(0)[:int(8.5 * SR)] * env(int(8.5 * SR), [(0, 1), (6.5, 1), (8.5, 0)])


@sfx('music_box', 1, -17)
def _(i):
    beat = .46
    ml = [(76, 0), (81, 1), (84, 2), (83, 3), (81, 4), (79, 5), (77, 6), (74, 7), (77, 8), (76, 9), (74, 10), (76, 12), (81, 13), (84, 14), (86, 15), (84, 16), (81, 17), (83, 18), (80, 19), (76, 20), (81, 21)]
    acc = [(45, 0, (57, 60)), (52, 3, (59, 64)), (50, 6, (57, 65)), (50, 9, (57, 62)), (45, 12, (57, 60)), (53, 15, (57, 65)), (52, 18, (56, 62)), (45, 21, (57, 64))]
    p = [(b * beat + abs(rng.normal(0, .006)), musicbox(m, 2.6, .8), .8) for m, b in ml] + [(b * beat, musicbox(m + 12, 2.4, .5), .16) for m, b in ml]
    for m, b, vo in acc:
        p.append((b * beat, musicbox(m + 12, 2.6, .7), .42))
        p += [((b + 1 + j) * beat, musicbox(v + 12, 1.8, .5), .24) for j, v in enumerate(vo)]
    p.append((23 * beat, musicbox(93, 2.6, .5), .3))
    p += [(j * .115, cut('springlocked_cellar_door', 5.77, 5.81, h=2500, k=1.7), .012) for j in range(100)]
    return verb(lay(*p), 1.1, .14, 6500, .8, tail=1.0)[:int(13.6 * SR)] * env(int(13.6 * SR), [(0, 1), (13, 1), (13.6, 0)])


def _ending(third, d, rays):
    mx = Mix(d, tail=.5)
    for j in range(3):
        mx.add(j * 1.35, bell(293.66 if not third else 220, 6.5, .9 - .15 * j, .6), .5, 0, .5)
    root = 50 if not third else 45
    for m, g in ((root, 1), (root + 7, .8), (root + 12, .8), (root + 16, .8), (root + 19, .7), (root + 24, .6)):
        mx.add(2.4, strings(m, d - 5.4, .55, 4, 1.8, 2.4), .16 * g, 0, .5)
        mx.add(2.8, choir(m + (12 if m < 55 else 0), d - 5.8, .5, 'a', 4, 2.0, 2.4), .10 * g, 0, .6)
    for j, m in enumerate(rays):
        mx.add(4.0 + j * .16, harp(m, 3.2, .6), .4, -.4 + .8 * j / len(rays), .6)
    return mx.render(make_ir(3.4, .03, 5200, 2))[:, :int(d * SR)] * env(int(d * SR), [(0, 1), (d - 2, 1), (d, 0)])


@sfx('ending', 1, -15)
def _(i):
    return _ending(False, 11.5, (62, 66, 69, 74, 78, 81, 86)).mean(0)


@sfx('dawn', 1, -15)
def _(i):
    return _ending(True, 12.5, (57, 61, 64, 69, 73, 76, 81, 85, 88, 93)).mean(0)


# ---- интерфейс и мелочи -------------------------------------------------------------------
@sfx('ui_click', 2, -21)
def _(i):
    return lay((0, cut('hitting_wooden_pole', *[(.72, .77), (3.37, 3.42)][i], k=1.35, h=300), .9), (.004, pk(modal(1050, [(1, 1, .05), (2.7, .4, .03)], .06)), .25))


@sfx('ui_open', 1, -20)
def _(i):
    return verb(lay((0, cut('book_paper_pages_assorted', *PAGES[4], h=400), .55), (.06, harp(69, 1.6, .5), .3), (.15, harp(76, 1.6, .5), .28)), 1.0, .15)


@sfx('ui_close', 1, -20)
def _(i):
    return verb(lay((0, cut('book_paper_pages_assorted', *PAGES[2], h=400), .5), (.02, harp(76, 1.2, .5), .25), (.11, harp(69, 1.5, .5), .28), (.25, cut('hardcover_books_dropped', 3.7, 3.82, k=.8, l=700), .25)), .9, .12)


@sfx('deny', 1, -19)
def _(i):
    return verb(lay((0, pizz(45, .8, .8), .8), (.17, pizz(44, .9, .8), .8), (0, cut('knocking_on_wood_or_door', .21, .35, k=.7, l=900), .3)), .8, .1)


@sfx('cheese_take', 1, -20)
def _(i):
    return lay((0, swish(.16, 900, 380, 1.1, .3), .4), (.06, grains(.12, 70, 700, 2600), .3), (.1, pizz(67, .6, .6), .35), (.18, pizz(72, .7, .6), .35))


def make_loop(x, xf):
    """Петля: равномощный кроссфейд хвоста с началом → сигнал, периодичный по длине."""
    m = int(xf * SR)
    L = len(x) - m
    y = x[:L].copy()
    w = np.linspace(0, 1, m)
    y[:m] = x[:m] * np.sin(w * np.pi / 2) + x[L:] * np.cos(w * np.pi / 2)
    return y


def loudness(x):
    """Максимальный RMS в окне 100 мс, дБ."""
    n = int(.1 * SR)
    c = np.cumsum(np.concatenate([[0], x ** 2]))
    if len(x) <= n:
        return 10 * np.log10(c[-1] / n + 1e-12)
    return 10 * np.log10(np.max(c[n:] - c[:-n]) / n + 1e-12)


if __name__ == '__main__':
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    want = sys.argv[3:]
    for name, (fn, i, db, ceil) in R.items():
        if want and not any(name.startswith(w) for w in want):
            continue
        S.rng = rng = np.random.default_rng(abs(hash_ := sum(ord(c) * 131 ** k for k, c in enumerate(name))) % 2 ** 32)
        try:
            y = fn(i)
        except Missing as e:
            print('НЕТ ЗАПИСИ', name, e)
            continue
        if isinstance(y, tuple):
            y = make_loop(y[1], y[2])
            y = norm_rms(y, -20, .62)
        else:
            y = fft_filter(np.pad(y, (0, 200)), hp(32))
            y = soft_limit(y * 10 ** ((db - loudness(y)) / 20), ceil)
            e = np.nonzero(np.abs(y) > 10 ** (-62 / 20))[0]      # обрезаем неслышимый хвост
            y = fade(y[:e[-1] + 1], .0008, min(.05, len(y) / SR * .2))
        write_wav(out / f'{name}.wav', y)
        print(f'{name:18s} {len(y) / SR:6.2f}s peak {np.max(np.abs(y)):.2f} loud {loudness(y):6.1f}')
