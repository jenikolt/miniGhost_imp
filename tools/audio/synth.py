"""miniGhost · tools/audio/synth.py — офлайн-инструменты (только numpy).
Аддитивный/модальный синтез: шкатулка, арфа, челеста, струнные, хор, орган, флейта, колокол,
плюс реверберация свёрткой и «круговой» микшер для бесшовных петель."""
import numpy as np

SR = 44100
rng = np.random.default_rng(1897)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tline(d):
    return np.arange(int(round(d * SR))) / SR


def fade(x, a=0.003, r=0.02):
    n, m = max(1, int(a * SR)), max(1, int(r * SR))
    x = x.copy()
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m)
    return x


def env(n, pts):
    """Огибающая по точкам [(сек, уровень)…]."""
    t = np.arange(n) / SR
    return np.interp(t, [p[0] for p in pts], [p[1] for p in pts])


def fft_filter(x, fn):
    """Фильтр произвольной формы fn(freqs)->gain, нулевая фаза."""
    n = len(x)
    N = 1 << int(np.ceil(np.log2(n + 4096)))
    X = np.fft.rfft(x, N)
    f = np.fft.rfftfreq(N, 1 / SR)
    return np.fft.irfft(X * fn(f), N)[:n]


def lp(fc, o=2):
    return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * o))


def hp(fc, o=2):
    return lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * o))


def bp(fc, bw):
    return lambda f: np.exp(-0.5 * ((f - fc) / bw) ** 2)


def noise(n):
    return rng.standard_normal(n)


def swept_noise(d, f0, f1, q=1.2, curve=1.0):
    """Шум через движущийся резонанс (STFT-формовка) — «дыхание», порывы, взмахи."""
    n = int(d * SR)
    W, H = 1024, 256
    x = noise(n + W * 2)
    out = np.zeros(n + W * 2)
    win = np.hanning(W)
    fr = np.fft.rfftfreq(W, 1 / SR)
    for i in range(0, n + W, H):
        p = min(1, i / n) ** curve
        fc = f0 * (f1 / f0) ** p
        g = 1 / np.sqrt(1 + (q * (fr / fc - fc / np.maximum(fr, 1))) ** 2) ** 2
        out[i:i + W] += np.fft.irfft(np.fft.rfft(x[i:i + W] * win) * g) * win
    y = out[W // 2:W // 2 + n]
    return y / (np.sqrt(np.mean(y ** 2)) + 1e-9)


# ---- инструменты: функция(нота, длительность, сила 0..1) -> моно ---------------
def modal(f, parts, d, atk=0.001):
    """parts: (отношение, амплитуда, T60)"""
    t = tline(d)
    y = np.zeros(len(t))
    for r, a, t60 in parts:
        if f * r > SR * 0.45:
            continue
        y += a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.28)) * np.exp(-6.91 * t / t60)
    return fade(y, atk, min(0.08, d * 0.2))


def musicbox(m, d=2.6, v=0.8):
    f = hz(m)
    k = np.clip((84 - m) / 24 + 1, 0.55, 1.7)   # низкие язычки звенят дольше
    det = 1 + rng.normal(0, 0.0006)
    y = modal(f * det, [(1, 1, 2.3 * k), (1.003, .28, 1.9 * k), (2.0, .16 * v, 1.0 * k), (3.01, .05 * v, .6 * k),
                        (6.27, .16 * v, .22), (17.5, .05 * v, .05)], d * k)
    c = noise(int(.012 * SR))
    c = fft_filter(c, lambda q: bp(4200, 1500)(q)) * np.linspace(1, 0, len(c)) ** 2
    y[:len(c)] += c * .16 * v
    return y * v


def celesta(m, d=2.2, v=.7):
    return modal(hz(m), [(1, 1, 1.9), (2.0, .1, .9), (4.02, .22 * v, .5), (10.1, .05 * v, .09)], d, .002) * v


def string_pluck(m, d=3.0, v=.7, pos=.22, bright=1.0, damp=1.0):
    """Арфа/пиццикато: модальная струна с точкой щипка и негармоничностью."""
    f = hz(m)
    t60 = np.clip(5.2 * (220 / f) ** .55, .9, 7) * damp
    parts = []
    for n in range(1, 26):
        a = abs(np.sin(np.pi * n * pos)) / n ** (1.25 + .5 * (1 - v)) * np.exp(-n * f / (5200 * bright))
        parts.append((n * np.sqrt(1 + 7e-5 * n * n), a, t60 / (1 + .16 * (n - 1) + .012 * n * n)))
    y = modal(f, parts, min(d, t60), .0015)
    b = fft_filter(noise(int(.05 * SR)), lambda q: bp(260, 160)(q)) * np.exp(-tline(.05) * 90)
    y[:len(b)] += b[:len(y)] * .25 * v
    return y * v


def harp(m, d=3.4, v=.6):
    return string_pluck(m, d, v)


def pizz(m, d=.9, v=.8):
    return string_pluck(m, d, v, pos=.3, bright=.45, damp=.28) * 1.25


def kalimba(m, d=1.5, v=.7):
    return modal(hz(m), [(1, 1, 1.1), (2.0, .05, .5), (5.4, .13 * v, .16), (14.7, .03, .04)], d, .003) * v


def _osc_sum(f, d, amps, vib=(5.1, .0035, .5), detune=0.0, drift=.0012):
    """Гармонический осциллятор с вибрато (фаза интегрируется)."""
    t = tline(d)
    ph0 = rng.uniform(0, 6.28)
    vd = np.clip((t - vib[2] * .4) / max(vib[2], .05), 0, 1)
    wob = np.interp(t, np.linspace(0, max(d, .1), 2 + int(d * 2.5)), rng.normal(0, drift, 2 + int(d * 2.5)))
    inst = f * (1 + detune) * (1 + vib[1] * vd * np.sin(2 * np.pi * vib[0] * t + ph0) + wob)
    ph = 2 * np.pi * np.cumsum(inst) / SR
    y = np.zeros(len(t))
    for i, a in enumerate(amps):
        if a and f * (i + 1) < 15000:
            y += a * np.sin((i + 1) * ph + rng.uniform(0, 6.28))
    return y


def _adsr(n, a, r, sus=1.0):
    d = n / SR
    a = min(a, d * .5)
    r = min(r, d * .5)
    e = env(n, [(0, 0), (a * .5, .42), (a, 1), (max(a, d - r), sus), (d - r * .5, sus * .35), (d, 0)])
    return e


def strings(m, d, v=.5, voices=4, atk=.45, rel=.7):
    """Мягкая струнная секция: стерео [2,n]."""
    f = hz(m)
    n = int((d + rel) * SR)
    amps = [1 / k ** (1.15) * np.exp(-k * f / (1500 + 1500 * v)) for k in range(1, 22)]
    out = np.zeros((2, n))
    for i in range(voices):
        y = _osc_sum(f, n / SR, amps, (4.6 + rng.uniform(0, 1.2), .003, .6), rng.normal(0, .0022))[:n]
        p = (i + .5) / voices
        out[0, :len(y)] += y * np.cos(p * np.pi / 2)
        out[1, :len(y)] += y * np.sin(p * np.pi / 2)
    return out * _adsr(n, atk, rel) * v / voices ** .6


def cello(m, d, v=.6, rel=.35):
    f = hz(m)
    n = int((d + rel) * SR)
    body = lambda k: 1 + 1.3 * np.exp(-((k * f - 240) / 90) ** 2) + .9 * np.exp(-((k * f - 520) / 160) ** 2) + .5 * np.exp(-((k * f - 1400) / 400) ** 2)
    y = _osc_sum(f, n / SR, [body(k) / k ** 1.25 * np.exp(-k * f / 3200) for k in range(1, 26)], (5.3, .0055, .5))[:n]
    bow = fft_filter(noise(n), bp(1900, 900))
    bow /= np.std(bow) + 1e-9
    return (y + bow * .02) * _adsr(n, .14, rel) * v * .55


def flute(m, d, v=.5, rel=.18):
    f = hz(m)
    n = int((d + rel) * SR)
    y = _osc_sum(f, n / SR, [1, .32 * v + .08, .12 * v, .05 * v, .02], (5.0, .005, .55))[:n]
    br = fft_filter(noise(n), bp(f * 2, f * .9))
    br /= np.std(br) + 1e-9
    e = _adsr(n, .09, rel)
    return (y + br * (.05 + .12 * np.exp(-np.arange(n) / SR * 16))) * e * v * .7


def clarinet(m, d, v=.5, rel=.12):
    f = hz(m)
    n = int((d + rel) * SR)
    y = _osc_sum(f, n / SR, [1, .04, .42, .03, .2 * v, .02, .1 * v, 0, .05 * v], (4.6, .0025, .6))[:n]
    return y * _adsr(n, .05, rel) * v * .6


VOWEL = {'a': [(730, 90, 1), (1090, 110, .5), (2440, 170, .14), (3400, 250, .05)],
         'o': [(480, 70, 1), (850, 90, .42), (2410, 170, .06), (3300, 250, .02)],
         'u': [(325, 60, 1), (700, 80, .25), (2300, 170, .03), (3200, 250, .012)],
         'e': [(530, 70, 1), (1840, 120, .35), (2480, 170, .18), (3500, 250, .05)],
         'i': [(290, 60, 1), (2250, 130, .28), (3000, 190, .18), (3700, 250, .06)]}


def choir(m, d, v=.5, vowel='u', voices=5, atk=.7, rel=1.1):
    f = hz(m)
    n = int((d + rel) * SR)
    F = VOWEL[vowel]
    amps = []
    for k in range(1, 34):
        q = k * f
        amps.append(sum(a / (1 + ((q - c) / (b * 1.3)) ** 2) for c, b, a in F) / k ** .55 + .05 / k ** 2)
    out = np.zeros((2, n))
    for i in range(voices):
        y = _osc_sum(f, n / SR, amps, (4.7 + rng.uniform(0, 1), .006, .9), rng.normal(0, .0032), .0022)[:n]
        p = (i + .5) / voices
        out[0, :len(y)] += y * np.cos(p * np.pi / 2)
        out[1, :len(y)] += y * np.sin(p * np.pi / 2)
    br = fft_filter(noise(n), lambda q: sum(a * np.exp(-((q - c) / (b * 2)) ** 2) for c, b, a in F))
    br /= np.std(br) + 1e-9
    out += br * .03
    return out * _adsr(n, atk, rel) * v / voices ** .6 * 1.2


def organ(m, d, v=.5, stops=(1, 0, .7, .3, .35, 0, .12), atk=.05, rel=.14):
    """Регистры: 8', 16', 4', 2⅔', 2', 1⅗', 1⅓'."""
    ratios = (1, .5, 2, 3, 4, 5, 6)
    n = int((d + rel) * SR)
    y = np.zeros(n)
    t = np.arange(n) / SR
    for r, s in zip(ratios, stops):
        if not s:
            continue
        f = hz(m) * r
        # у каждого ряда труб чуть свой строй, атака-«чифф» и лёгкое дыхание меха
        det = 1 + rng.normal(0, .0007)
        for k, a in ((1, 1), (2, .33), (3, .18), (4, .07), (5, .04)):
            if f * k < 14000:
                y += s * a * np.sin(2 * np.pi * f * det * k * t + rng.uniform(0, 6.28))
        ch = fft_filter(noise(int(.09 * SR)), bp(f * 3, f * .5 + 60))
        ch /= np.std(ch) + 1e-9
        ln = min(len(ch), n)
        y[:ln] += s * .1 * ch[:ln] * np.exp(-tline(.09)[:ln] * 38)
    wind = fft_filter(noise(n), bp(1500, 900))
    y += wind / (np.std(wind) + 1e-9) * .012
    y *= 1 + .012 * np.sin(2 * np.pi * 5.6 * t)
    return y * _adsr(n, atk, rel) * v * .4


def bell(f, d=7.0, v=1.0, bright=1.0):
    """Церковный колокол: hum, prime, tierce (малая терция), quint, nominal…, с биениями дублетов."""
    parts = [(.5, .55, 9.0), (1, .8, 6.0), (1.19, .72, 4.6), (1.5, .32, 3.4), (2.0, .85, 3.4), (2.51, .3 * bright, 2.0),
             (2.66, .26 * bright, 1.8), (3.01, .3 * bright, 1.5), (4.17, .24 * bright, 1.0), (5.43, .17 * bright, .7),
             (6.79, .12 * bright, .5), (8.21, .08 * bright, .32), (9.7, .06 * bright, .22)]
    p2 = []
    for r, a, t in parts:
        p2 += [(r * .9994, a * .6, t), (r * 1.0007, a * .45, t * .92)]
    y = modal(f, p2, d, .002)
    k = fft_filter(noise(int(.09 * SR)), lambda q: bp(900, 500)(q) + .5 * bp(2600, 900)(q)) * np.exp(-tline(.09) * 70)
    y[:len(k)] += k * .9
    return y * v * .4


def handbell(f, d=2.4, v=.8):
    return modal(f, [(1, 1, 2.4), (1.002, .4, 2.0), (2.0, .12, 1.4), (3.0, .35, .9), (5.4, .14, .35), (8.9, .06, .14)], d, .0015) * v


# ---- пространство и микс ---------------------------------------------------------
def make_ir(rt=2.4, pre=.018, bright=5200, size=1.0, seed=7, low=1.15):
    r = np.random.default_rng(seed)
    n = int((rt * 1.15 + pre) * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for c in range(2):
        for fc, bw, k in ((160, 130, low), (500, 260, 1.05), (1300, 620, .92), (3200, 1500, .62), (7500, 3000, .34)):
            if fc > bright * 1.8:
                continue
            x = fft_filter(r.standard_normal(n), bp(fc, bw))
            x /= np.std(x) + 1e-9
            out[c] += x * np.exp(-6.91 * t / (rt * k)) * (1 if fc < bright else .4)
        diff = np.clip(t / (.03 * size), 0, 1)
        out[c] *= diff * .05
        for j in range(9):
            i = int((.006 + .0085 * size * (j + r.uniform(0, 1)) ** 1.15) * SR)
            if i < n:
                out[c, i] += r.choice([-1, 1]) * .5 * .78 ** j
    out = np.pad(out, ((0, 0), (int(pre * SR), 0)))
    return out / np.sqrt(np.sum(out ** 2, axis=1).mean())


def convolve(x, ir):
    n = x.shape[-1] + ir.shape[-1]
    N = 1 << int(np.ceil(np.log2(n)))
    return np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)[..., :n]


class Mix:
    """Стерео-микшер. loop=True — хвосты нот и реверберации заворачиваются в начало."""

    def __init__(self, length, loop=False, tail=6.0):
        self.L = int(length * SR)
        self.loop = loop
        self.n = self.L + int(tail * SR)
        self.dry = np.zeros((2, self.n))
        self.wet = np.zeros((2, self.n))

    def add(self, t, y, gain=1.0, pan=0.0, send=.3):
        if y.ndim == 1:
            a = (pan + 1) * np.pi / 4
            y = np.stack([y * np.cos(a), y * np.sin(a)]) * 1.2
        elif pan:
            y = y * np.array([[1 - max(0, pan)], [1 + min(0, pan)]])
        i = int(t * SR)
        if self.loop:
            i %= self.L
        m = min(y.shape[1], self.n - i)
        if m <= 0:
            return
        self.dry[:, i:i + m] += y[:, :m] * gain
        self.wet[:, i:i + m] += y[:, :m] * gain * send

    def render(self, ir):
        w = convolve(self.wet, ir) if self.wet.any() else self.wet
        out = np.zeros((2, max(self.n, w.shape[1])))
        out[:, :self.n] += self.dry
        out[:, :w.shape[1]] += w
        if self.loop:
            y = np.zeros((2, self.L))
            for s in range(0, out.shape[1], self.L):
                seg = out[:, s:s + self.L]
                y[:, :seg.shape[1]] += seg
            return y
        return out


def soft_limit(x, ceil=.9):
    pk = np.max(np.abs(x))
    if pk <= ceil:
        return x
    k = ceil * .72
    a = np.abs(x)
    y = np.where(a > k, k + (ceil - k) * np.tanh((a - k) / (ceil - k)), a)
    return np.sign(x) * y


def norm_rms(x, db, ceil=.89):
    r = np.sqrt(np.mean(x ** 2)) + 1e-12
    return soft_limit(x * 10 ** (db / 20) / r, ceil)


def write_wav(path, x):
    import wave
    if x.ndim == 1:
        x = x[None]
    d = np.clip(x, -1, 1)
    d = d + (rng.random(d.shape) - rng.random(d.shape)) / 32768
    pcm = (np.clip(d, -1, 1) * 32767).astype('<i2').T.tobytes()
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(x.shape[0])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm)
