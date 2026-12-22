"""miniGhost · tools/audio/fetch.py — скачивает исходные записи с Wikimedia Commons (только CC0/public domain).
Список — tools/audio/sources.json. Лицензия каждого файла перепроверяется перед загрузкой.
Запуск: python -I tools/audio/fetch.py <папка>. Паузы и Retry-After соблюдаются: сервер ограничивает частоту."""
import json, re, subprocess, sys, time
from pathlib import Path

UA = 'game-asset-fetch/1.0 (offline game build script)'
API = 'https://commons.wikimedia.org/w/api.php'
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
src = json.loads((Path(__file__).parent / 'sources.json').read_text(encoding='utf8'))
todo = {s['title']: s for s in src if not (out / s['file']).exists()}
titles = list(todo)
for b in range(0, len(titles), 40):
    args = ['curl', '-s', '-A', UA, API]
    for kv in ('format=json', 'action=query', 'maxlag=5', 'prop=imageinfo', 'iiprop=url|extmetadata', 'iiextmetadatafilter=LicenseShortName', 'titles=' + '|'.join('File:' + t for t in titles[b:b + 40])):
        args += ['--data-urlencode', kv]
    pages = json.loads(subprocess.run(args, capture_output=True).stdout)['query']['pages'].values()
    for p in pages:
        t, ii = p['title'][5:], p['imageinfo'][0]
        lic = ii['extmetadata'].get('LicenseShortName', {}).get('value', '')
        if not re.search('CC0|ublic domain', lic):
            print('ПРОПУСК: лицензия', lic, t)
            continue
        part, head = out / 'part.tmp', out / 'head.tmp'
        for _ in range(5):
            code = subprocess.run(['curl', '-sL', '-A', UA, '-D', str(head), '-o', str(part), '-w', '%{http_code}', ii['url']], capture_output=True, text=True).stdout
            if code == '200':
                part.replace(out / todo[t]['file'])
                print('ok', lic, t, flush=True)
                break
            m = re.search(r'retry-after:\s*(\d+)', head.read_text(errors='ignore'), re.I)
            time.sleep(int(m.group(1)) + 5 if m else 60)
        time.sleep(12)
