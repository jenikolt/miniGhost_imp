"""miniGhost · tools/audio/music.py — четыре бесшовные темы замка.
Лейтмотив — «Вальс шкатулки» (WALTZ из js/core/audio.js): E A C | B A G | F D F | E D – | E A C | D C A | B G# E | A –.
Запуск: python tools/audio/music.py <папка для wav> [имя темы…]"""
import sys
from pathlib import Path
import numpy as np
from synth import *

MOTIF = [(76, 0, 1), (81, 1, 1), (84, 2, 1), (83, 3, 1), (81, 4, 1), (79, 5, 1), (77, 6, 1), (74, 7, 1), (77, 8, 1), (76, 9, 1), (74, 10, 2),
         (76, 12, 1), (81, 13, 1), (84, 14, 1), (86, 15, 1), (84, 16, 1), (81, 17, 1), (83, 18, 1), (80, 19, 1), (76, 20, 1), (81, 21, 2.6)]
MAJOR = [(76, 0, 1), (81, 1, 1), (85, 2, 1), (83, 3, 1), (81, 4, 1), (80, 5, 1), (78, 6, 1), (74, 7, 1), (78, 8, 1), (76, 9, 1), (73, 10, 2),
         (76, 12, 1), (81, 13, 1), (85, 14, 1), (86, 15, 1), (85, 16, 1), (81, 17, 1), (83, 18, 1), (80, 19, 1), (76, 20, 1), (81, 21, 2.6)]

C = {  # аккорды: бас + голоса в среднем регистре
    'Am': (45, [57, 60, 64]), 'Em': (40, [55, 59, 64]), 'Em/G': (43, [55, 59, 64]), 'Dm': (38, [57, 62, 65]), 'Dm/F': (41, [57, 62, 65]),
    'F': (41, [57, 60, 65]), 'E7': (40, [56, 62, 64]), 'E': (40, [56, 59, 64]), 'G': (43, [55, 59, 62]), 'G/B': (47, [55, 59, 62]),
    'C': (36, [55, 60, 64]), 'C/E': (40, [55, 60, 64]), 'C/G': (43, [55, 60, 64]), 'Bo': (47, [57, 62, 65]), 'Esus': (40, [57, 59, 64]),
    'A': (45, [57, 61, 64]), 'A/C#': (37, [57, 61, 64]), 'E/G#': (44, [56, 59, 64]), 'D': (38, [57, 62, 66]), 'F#m': (42, [57, 61, 66]),
    'Bm': (47, [59, 62, 66]), 'Bm7': (47, [57, 62, 66]), 'E7M': (40, [56, 62, 64]), 'Dmaj7': (38, [57, 61, 66]),
}


def h(s=.010):
    return rng.normal(0, s)


def line(mx, inst, notes, t0, beat, gain, pan=0, send=.4, tr=0, v=.6, legato=1.0, **kw):
    for i, (m, b, d) in enumerate(notes):
        vv = np.clip(v * (1 + (.12 if b % 3 == 0 else -.03)) + rng.normal(0, .035), .15, 1)
        t = t0 + b * beat + h()
        if inst in (musicbox, celesta, harp, kalimba, pizz):
            y = inst(m + tr, v=vv)
        else:
            y = inst(m + tr, d * beat * legato, vv, **kw)
        mx.add(t, y, gain, pan, send)


def arp(mx, chords, t0, beat, gain, pan=-.3, send=.35, pattern=(0, 1, 2, 3, 2, 1), step=.5, v=.45, tr=0, inst=harp):
    """Арпеджио арфы: бас, затем волна по аккорду."""
    for i, c in enumerate(chords):
        b, vo = C[c]
        ns = [b] + vo + [vo[0] + 12]
        for j, k in enumerate(pattern):
            t = t0 + (i * 3 + j * step) * beat + h(.007)
            mx.add(t, inst(ns[k] + tr, v=np.clip(v + (.18 if j == 0 else 0) + rng.normal(0, .04), .1, 1)), gain * (1.1 if j == 0 else .8), pan + .08 * k, send)


def pad(mx, chords, t0, beat, gain, inst=strings, send=.5, v=.4, tr=0, bars=1, low=True, **kw):
    for i, c in enumerate(chords):
        b, vo = C[c]
        for m in ([b + 12] if low else []) + vo:
            mx.add(t0 + i * 3 * beat * bars, inst(m + tr, 3 * beat * bars, v, **kw), gain, 0, send)


def gallery():
    beat = 60 / 88
    mx = Mix(40 * 3 * beat, loop=True)
    bar = lambda n: n * 3 * beat
    A = ['Am', 'Em/G', 'Dm/F', 'Dm', 'Am', 'Dm/F', 'E7', 'Am']
    A2 = ['Am', 'C/G', 'F', 'C/E', 'Am', 'Dm', 'E7', 'Am']
    B = ['C', 'G/B', 'Am', 'Em', 'F', 'C/E', 'Dm', 'E']
    D = ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'Bo', 'E7']
    # A — шкатулка вспоминает мотив
    arp(mx, A, bar(0), beat, .42)
    pad(mx, A, bar(0), beat, .055, v=.35)
    line(mx, musicbox, MOTIF, bar(0), beat, .20, .22, .55, v=.6)
    # A2 — виолончель поёт октавой ниже, челеста отвечает
    arp(mx, A2, bar(8), beat, .40, pattern=(0, 2, 3, 4, 3, 2))
    pad(mx, A2, bar(8), beat, .06, v=.38)
    line(mx, cello, MOTIF, bar(8), beat, .30, -.12, .45, tr=-12, v=.6, legato=.98)
    line(mx, celesta, [(88, 4.5, 1), (84, 5, 1), (81, 10.5, 1), (86, 11, 1), (88, 16.5, 1), (93, 17, 1), (92, 22, 1), (88, 22.5, 1), (93, 23, 1)], bar(8), beat, .11, .4, .7, v=.45)
    # B — светлая середина в до мажоре
    arp(mx, B, bar(16), beat, .40)
    pad(mx, B, bar(16), beat, .07, v=.45)
    mb = [(79, 0, 2), (76, 2, 1), (74, 3, 2), (79, 5, 1), (72, 6, 2), (76, 8, 1), (71, 9, 3), (69, 12, 1), (72, 13, 1), (77, 14, 1), (79, 15, 2), (76, 17, 1), (77, 18, 1), (76, 19, 1), (74, 20, 1), (76, 21, 3)]
    line(mx, flute, mb, bar(16), beat, .21, .15, .6, v=.5)
    line(mx, cello, [(48, 0, 3), (47, 3, 3), (45, 6, 3), (52, 9, 3), (53, 12, 3), (52, 15, 3), (50, 18, 3), (52, 21, 3)], bar(16), beat, .16, -.2, .4, v=.45)
    # C — подъём и сомнение
    arp(mx, D, bar(24), beat, .40, pattern=(0, 1, 3, 4, 3, 1))
    pad(mx, D, bar(24), beat, .08, v=.5)
    mc = [(81, 0, 1), (77, 1, 1), (72, 2, 1), (83, 3, 2), (79, 5, 1), (79, 6, 1), (76, 7, 1), (71, 8, 1), (72, 9, 3), (74, 12, 1), (77, 13, 1), (81, 14, 1), (79, 15, 2), (77, 17, 1), (77, 18, 1), (74, 19, 1), (71, 20, 1), (68, 21, 1), (71, 22, 1), (74, 23, 1)]
    line(mx, cello, mc, bar(24), beat, .27, -.1, .45, tr=-12, v=.6)
    line(mx, flute, [(m, b, d) for m, b, d in mc if b >= 12], bar(24), beat, .12, .2, .6, v=.4)
    # A' — мотив возвращается, под ним длинная линия виолончели
    arp(mx, A, bar(32), beat, .36, v=.38)
    pad(mx, A, bar(32), beat, .05, v=.35)
    line(mx, musicbox, MOTIF, bar(32), beat, .19, .22, .6, v=.55)
    line(mx, cello, [(57, 0, 3), (55, 3, 3), (53, 6, 3), (50, 9, 3), (52, 12, 3), (53, 15, 3), (52, 18, 3), (45, 21, 3)], bar(32), beat, .19, -.2, .45, v=.45)
    return mx.render(make_ir(2.6, .022, 5200, 1.1)), -21


def cellar():
    beat = 60 / 104
    mx = Mix(40 * 3 * beat, loop=True)
    bar = lambda n: n * 3 * beat
    tr = -7
    A = ['Am', 'Em', 'Dm', 'E7', 'Am', 'Dm/F', 'E7', 'Am']
    B = ['F', 'C/E', 'Dm', 'Am', 'F', 'Dm', 'Bo', 'E7']

    def oompah(ch, t0, g=1.0):
        for i, c in enumerate(ch):
            b, vo = C[c]
            t = t0 + i * 3 * beat
            mx.add(t + h(.006), pizz(b + tr + (12 if b + tr < 33 else 0), v=.85), .62 * g, -.1, .22)
            if i % 2:
                mx.add(t + 2 * beat + h(.006), pizz(b + tr + 7 + (12 if b + tr < 33 else 0), v=.55), .4 * g, -.1, .22)
            for q in (1, 2):
                for k, m in enumerate(vo[:2 if q == 1 else 3]):
                    mx.add(t + q * beat + .012 * k + h(.005), kalimba(m + tr, v=.42), .19 * g, .3 - .15 * k, .3)

    broken = [(76, 0, 1), (81, 1, 1), (84, 2, 1), (83, 3.67, .33), (81, 4, 1), (77, 6, 1), (74, 7.67, .33), (77, 8, 1), (76, 9, 2),
              (76, 12, 1), (81, 13, 1), (84, 14, .6), (86, 15, 1), (84, 16.67, .33), (81, 17, 1), (83, 18, .5), (80, 19, .5), (76, 20, .5), (81, 21, 2)]
    oompah(A, bar(0))
    oompah(A, bar(8))
    line(mx, kalimba, broken, bar(8), beat, .34, .2, .4, tr=tr, v=.6)
    oompah(B, bar(16))
    line(mx, clarinet, [(72, 0, 2), (69, 2, 1), (67, 3, 3), (65, 6, 1), (69, 7, 1), (74, 8, 1), (72, 9, 3), (69, 12, 1), (72, 13, 1), (77, 14, 1), (74, 15, 2), (72, 17, 1), (71, 18, 1), (74, 19, 1), (77, 20, 1), (76, 21, 2.5)], bar(16), beat, .27, -.25, .45, tr=tr + 0, v=.55)
    pad(mx, B, bar(16), beat, .045, v=.35, tr=tr + 12, low=False)
    oompah(A, bar(24))
    line(mx, clarinet, [(m, b, d * .85) for m, b, d in broken], bar(24), beat, .22, -.2, .45, tr=tr, v=.5)
    line(mx, kalimba, [(88, 5, 1), (86, 5.33, 1), (83, 5.67, 1), (89, 11, 1), (86, 11.33, 1), (81, 11.67, 1), (88, 17, 1), (84, 17.33, 1), (81, 17.67, 1), (93, 23, 1)], bar(24), beat, .2, .45, .5, tr=tr, v=.45)
    oompah(['Am', 'Am', 'Dm', 'Dm', 'Am', 'Am', 'E7', 'E7'], bar(32), .8)
    line(mx, kalimba, [(76, 0, 1), (81, 1, 1), (84, 2, 1), (77, 6, 1), (74, 7, 1), (76, 12, 1), (81, 13, 1), (84, 14, 1), (80, 18, 1), (76, 19, 1), (74, 21, 1), (71, 22, 1), (68, 23, 1)], bar(32), beat, .26, .2, .5, tr=tr, v=.5)
    # тёплый гул подземелья
    for i in range(5):
        for m in (38, 45):
            mx.add(bar(i * 8), strings(m, bar(8), .35, 3, atk=3.0, rel=3.0), .05, 0, .4)
    return mx.render(make_ir(1.35, .010, 3600, .7, seed=11)), -22


def chapel():
    beat = 1.12
    mx = Mix(24 * 3 * beat, loop=True, tail=9)
    bar = lambda n: n * 3 * beat
    A = ['Am', 'Em', 'Dm/F', 'F', 'Am', 'Dm', 'Esus', 'Am']
    B = ['F', 'C/E', 'Dm', 'Am', 'F', 'G', 'Esus', 'E']
    for i, ch in enumerate((A, B, A)):
        pad(mx, ch, bar(i * 8), beat, .10 if i != 1 else .13, choir, .6, .42, vowel='u' if i != 1 else 'o')
        for j, c in enumerate(ch):
            mx.add(bar(i * 8 + j), organ(C[c][0], 3 * beat, .5, stops=(1, .8, .12, 0, 0), atk=.5, rel=1.2), .16, 0, .45)
    # мотив в увеличении: сопрано хора
    line(mx, choir, [(m, b, d) for m, b, d in MOTIF], bar(0), beat, .19, .1, .7, tr=-5 + 5 - 12 + 12, v=.42, vowel='o', voices=3, atk=.22, rel=.7)
    mb = [(77, 0, 2), (76, 2, 1), (76, 3, 3), (74, 6, 1), (77, 7, 1), (81, 8, 1), (76, 9, 3), (72, 12, 1), (77, 13, 1), (81, 14, 1), (83, 15, 2), (79, 17, 1), (81, 18, 3), (80, 21, 3)]
    line(mx, choir, mb, bar(8), beat, .18, -.1, .7, v=.42, vowel='a', voices=4, atk=.3, rel=.8)
    # высокие капли арфы и ручной колокольчик
    arp(mx, A, bar(16), beat, .28, pan=.1, send=.8, pattern=(1, 2, 3, 4), step=.75, tr=12, v=.32)
    line(mx, celesta, [(m, b, d) for m, b, d in MOTIF if b < 12], bar(16), beat, .14, .3, .9, tr=12, v=.4)
    for b, m in ((0, 69), (4, 76), (8, 69), (12, 72), (16, 69), (20, 76)):
        mx.add(bar(b) + beat * 2, handbell(hz(m), 3.0, .5), .10, -.45 if b % 8 else .45, .9)
    mx.add(bar(16), bell(110, 8, .5, .4), .22, 0, .8)
    return mx.render(make_ir(5.0, .035, 4600, 2.0, seed=23)), -22


def dawn():
    beat = 60 / 98
    mx = Mix(40 * 3 * beat, loop=True)
    bar = lambda n: n * 3 * beat
    A = ['A', 'E/G#', 'D', 'A/C#', 'F#m', 'D', 'E7M', 'A']
    B = ['D', 'A/C#', 'Bm', 'F#m', 'D', 'A/C#', 'Bm7', 'E7M']
    # первый луч: шкатулка в мажоре
    arp(mx, A, bar(0), beat, .42)
    pad(mx, A, bar(0), beat, .06, v=.4)
    line(mx, musicbox, MAJOR, bar(0), beat, .2, .2, .5, v=.65)
    # флейта и струнные
    arp(mx, A, bar(8), beat, .42, pattern=(0, 2, 3, 4, 3, 2))
    pad(mx, A, bar(8), beat, .085, v=.5)
    line(mx, flute, MAJOR, bar(8), beat, .24, .12, .55, v=.55)
    line(mx, cello, [(57, 0, 3), (56, 3, 3), (54, 6, 3), (52, 9, 3), (54, 12, 3), (50, 15, 3), (52, 18, 3), (57, 21, 3)], bar(8), beat, .2, -.2, .4, v=.5)
    # B — виолончель ведёт
    mb = [(78, 0, 2), (81, 2, 1), (76, 3, 2), (73, 5, 1), (74, 6, 1), (78, 7, 1), (83, 8, 1), (81, 9, 3), (83, 12, 1), (81, 13, 1), (78, 14, 1), (76, 15, 2), (81, 17, 1), (74, 18, 2), (78, 20, 1), (76, 21, 2), (74, 23, 1)]
    arp(mx, B, bar(16), beat, .42)
    pad(mx, B, bar(16), beat, .09, v=.52)
    line(mx, cello, mb, bar(16), beat, .3, -.1, .45, tr=-12, v=.62)
    arp(mx, B, bar(24), beat, .42, pattern=(0, 1, 3, 4, 3, 2))
    pad(mx, B, bar(24), beat, .11, v=.6)
    line(mx, strings, mb, bar(24), beat, .2, 0, .5, v=.6, atk=.12, rel=.3)
    line(mx, celesta, [(88, 1.5, 1), (90, 2, 1), (93, 2.5, 1), (85, 4.5, 1), (88, 5, 1), (90, 7.5, 1), (95, 8, 1), (93, 10, 1), (90, 10.5, 1), (85, 11, 1), (86, 13.5, 1), (90, 14, 1), (88, 16.5, 1), (93, 17, 1), (90, 19.5, 1), (95, 20, 1), (92, 22, 1), (95, 22.5, 1), (98, 23, 1)], bar(24), beat, .12, .4, .7, v=.5)
    # A' — весь замок
    arp(mx, A, bar(32), beat, .42, pattern=(0, 1, 2, 3, 4, 3))
    pad(mx, A, bar(32), beat, .11, v=.6)
    pad(mx, A, bar(32), beat, .05, choir, .6, .45, vowel='a', low=False, tr=12)
    line(mx, strings, MAJOR, bar(32), beat, .2, 0, .5, v=.6, atk=.1, rel=.3)
    line(mx, musicbox, MAJOR, bar(32), beat, .15, .3, .6, tr=12, v=.55)
    for b in (32, 36):
        mx.add(bar(b), bell(220, 7, .6, .6), .16, -.3, .7)
    return mx.render(make_ir(2.8, .02, 6400, 1.2, seed=31)), -20.5


THEMES = {'mus_gallery': gallery, 'mus_cellar': cellar, 'mus_chapel': chapel, 'mus_dawn': dawn}

if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or THEMES:
        y, db = THEMES[name]()
        # кольцевой мастеринг: фильтр считаем на периодически продолженном сигнале
        N = y.shape[1]
        f = np.fft.rfftfreq(N, 1 / SR)
        g = hp(38)(f) * lp(13500, 3)(f) * (1 - .22 * np.exp(-((np.log2(np.maximum(f, 1) / 330)) / .6) ** 2))
        y = np.fft.irfft(np.fft.rfft(y) * g, N)
        y = norm_rms(y, db, .85)
        write_wav(out / f'{name}.wav', y)
        print(name, f'{N / SR:.2f}s rms {20 * np.log10(np.sqrt(np.mean(y ** 2))):.1f} peak {np.max(np.abs(y)):.2f}', flush=True)
