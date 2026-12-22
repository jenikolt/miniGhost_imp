"""miniGhost · tools/audio/encode.py — wav → assets/audio/*.mp3 и таблица петель js/core/audio-loops.js.
Петля кодируется с запасом LOOP_PAD с обеих сторон ([хвост|петля|начало]): сигнал вокруг стыка
периодичен, поэтому задержка mp3-декодера любого браузера на стык не влияет.
Запуск: python -I tools/audio/encode.py <папка wav>"""
import site, subprocess, sys, wave
from pathlib import Path
sys.path.append(site.getusersitepackages())
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT, PAD, SR = ROOT / 'assets' / 'audio', .25, 44100
src = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.mp3'):
    if not (src / (old.stem + '.wav')).exists():
        print('убираю лишний', old.name)
        old.unlink()
loops, total = {}, 0
for f in sorted(src.glob('*.wav')):
    with wave.open(str(f)) as w:
        ch, n = w.getnchannels(), w.getnframes()
        x = np.frombuffer(w.readframes(n), '<i2').reshape(-1, ch)
    music = f.stem.startswith('mus_')
    if music or f.stem.endswith('_loop'):
        p = int(PAD * SR)
        x = np.concatenate([x[-p:], x, x[:p], np.zeros((2400, ch), '<i2')])   # тишина в конце — запас на кадр mp3
        loops[f.stem] = round(n / SR, 7)
    q = ['-b:a', '112k'] if music else ['-q:a', '3' if f.stem in ('music_box', 'dawn', 'ending', 'organ') else '4']
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', *q, str(OUT / (f.stem + '.mp3'))], input=x.tobytes())
    if r.returncode:
        sys.exit('ffmpeg: ' + f.name)
    total += (OUT / (f.stem + '.mp3')).stat().st_size
body = ''.join(f"  {k}: {v},\n" for k, v in loops.items())
(ROOT / 'js/core/audio-loops.js').write_text('// miniGhost · js/core/audio-loops.js\n// Создано tools/audio/encode.py — не править руками. Длина петель в секундах; в файле перед петлёй\n// лежит LOOP_PAD её хвоста, после — LOOP_PAD её начала (стык не зависит от задержки декодера).\n'
    f'export const LOOP_PAD = {PAD};\nexport const LOOPS = {{\n{body}}};\n', encoding='utf8', newline='\n')
print(len(list(OUT.glob('*.mp3'))), 'файлов', f'{total / 1e6:.2f} МБ')
