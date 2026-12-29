"""Свои тексты для 78 страниц пар знаков (29.12.2026): прежние совпадали на 80%, и Яндекс снимал их как малоценные.
Тексты — znaki_teksty.txt. Запуск: python3 tools/make_znaki_teksty.py"""
import re, html, json, datetime, pathlib
R = pathlib.Path(__file__).resolve().parent.parent; D = R / 'sovmestimost-znakov'
DAY = datetime.date.today().isoformat(); e = lambda s: html.escape(s, quote=False)
rows = [l.split('|') for l in (R / 'tools/znaki_teksty.txt').read_text(encoding='utf-8').splitlines() if l and l[0] != '#']
assert len(rows) == 78 and all(len(r) == 4 and all(r) for r in rows)
sm = (R / 'sitemap-sovmestimost.xml').read_bytes().decode()
for k, a, b, c in rows:
    f = D / f'{k}.html'; s = f.read_bytes().decode('utf-8'); nl = '\r\n' if '\r\n' in s else '\n'
    for h, t in (('Что сближает пару', a), ('Где возможны сложности', b), ('Советы паре', c)):
        s, n = re.subn(rf'(<h2>{h}</h2><p>).*?(</p>)', lambda m: m[1] + e(t) + m[2], s, count=1, flags=re.S); assert n == 1, (k, h)
    x, y = k.split('-')
    ul = re.search(r'<ul class="grid">.*?</ul>', s, re.S)
    li = [l for l in re.findall(r'<li>.*?</li>', ul[0]) if re.search(r'/[a-z]+-[a-z]+\.html', l) and set(re.search(r'/([a-z]+-[a-z]+)\.html', l)[1].split('-')) & {x, y} and f'/{k}.html' not in l]
    assert li, k
    all_ = '<li><a href="https://lyubovvcifrah.ru/sovmestimost-znakov/">Все 78 пар</a></li>'
    s = s.replace(ul[0], '<ul class="grid">' + nl + nl.join(li + [all_]) + nl + '</ul>')
    s = re.sub(r'("dateModified":\s*")[^"]*', rf'\g<1>{DAY}', s)
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S): json.loads(m)
    f.write_bytes(s.encode('utf-8'))
    sm, n = re.subn(rf'(sovmestimost-znakov/{k}\.html</loc>\s*<lastmod>)[^<]*', rf'\g<1>{DAY}', sm)
(R / 'sitemap-sovmestimost.xml').write_bytes(sm.encode())
print('готово', len(rows), 'дат в карте:', sm.count(DAY))
