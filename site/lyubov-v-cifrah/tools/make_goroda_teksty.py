"""Свои тексты для страниц российских городов (29.12.2026): Яндекс снял страницы как малоценные,
потому что они отличались только названием города. Тексты — goroda_teksty.json, правьте их там и запускайте:
    python3 tools/make_goroda_teksty.py
Скрипт меняет в goroda/<город>.html только блоки ниже калькулятора и дату. make_city_pages.py после него не запускать."""
import json, re, html, datetime, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
D = json.load(open(R / 'tools/goroda_teksty.json', encoding='utf-8'))
DAY = datetime.date.today().isoformat()
NEAR = {'moskva':'sankt-peterburg nizhniy-novgorod voronezh','sankt-peterburg':'moskva kaliningrad','novosibirsk':'omsk krasnoyarsk','ekaterinburg':'pervouralsk revda nizhniy-tagil kamensk-uralskiy asbest serov krasnoturinsk chelyabinsk perm tyumen','pervouralsk':'ekaterinburg revda nizhniy-tagil','nizhniy-tagil':'ekaterinburg pervouralsk serov','kamensk-uralskiy':'ekaterinburg asbest chelyabinsk','serov':'krasnoturinsk nizhniy-tagil ekaterinburg','asbest':'ekaterinburg kamensk-uralskiy nizhniy-tagil','revda':'pervouralsk ekaterinburg nizhniy-tagil','krasnoturinsk':'serov nizhniy-tagil ekaterinburg','kazan':'nizhniy-novgorod samara ufa','nizhniy-novgorod':'moskva kazan','krasnodar':'sochi rostov-na-donu','samara':'kazan ufa volgograd','rostov-na-donu':'krasnodar volgograd voronezh','voronezh':'moskva rostov-na-donu','chelyabinsk':'ekaterinburg ufa tyumen','omsk':'novosibirsk tyumen','ufa':'chelyabinsk samara kazan','krasnoyarsk':'novosibirsk irkutsk','perm':'ekaterinburg kazan','volgograd':'rostov-na-donu samara','tyumen':'ekaterinburg omsk chelyabinsk','sochi':'krasnodar rostov-na-donu','kaliningrad':'sankt-peterburg moskva','vladivostok':'irkutsk krasnoyarsk','irkutsk':'krasnoyarsk vladivostok'}
assert set(NEAR) == set(D)
# Свердловская область: если в городе мало анкет с фото, показываем людей из соседних (живые анкеты, compat.js).
OBL = 'ekaterinburg pervouralsk nizhniy-tagil kamensk-uralskiy serov asbest revda krasnoturinsk'.split()
OBL_NAMES = 'Екатеринбург,Первоуральск,Нижний Тагил,Каменск-Уральский,Полевской,Краснотурьинск,Качканар,Сухой Лог,Сухой лог,Реж,Алапаевск,Кировград,Ревда,Асбест,Серов'
LIVE = {**{c: OBL_NAMES for c in OBL}, **{c: 'Челябинск,Пермь,Тюмень,Уфа,Екатеринбург' for c in 'chelyabinsk perm tyumen ufa'.split()}}
e = lambda s: html.escape(s, quote=False)
read = lambda c: (R / f'goroda/{c}.html').read_text(encoding='utf-8')
H1 = {c: re.search(r'<h1>(.*?)</h1>', read(c)).group(1) for c in D}
NAME = {c: re.search(r'data-city-live="(.*?)"', read(c)).group(1) for c in D}
COST = ['Сколько стоит знакомство?', 'Регистрация, анкета, симпатии и переписка после взаимной симпатии бесплатны. VIP-статус и монеты — по желанию, цены указаны на странице «Цены».']
def sub(pat, new, s, what):
    s, n = re.subn(pat, lambda m: new, s, count=1, flags=re.S)
    assert n == 1, what
    return s
for c, d in D.items():
    s = read(c); where = H1[c].replace('Знакомства ', '', 1)
    places = '\n'.join(f'        <li><b>{e(a)}</b> — {e(b)}.</li>' for a, b in d['places'])
    qs = d['q'] + [COST]
    live = f'''  <section class="block" id="lyudi" data-live-city="{e(NAME[c])}" data-near="{LIVE.get(c, '')}" hidden>
    <!--noindex--><h2>Уже на сайте</h2>
    <p>Анкеты можно смотреть без регистрации. Она нужна, чтобы написать, и она бесплатная.</p>
    <div class="live-people"></div><!--/noindex-->
  </section>

'''
    body = live + f'''  <section class="block" id="svidanie">
    <h2>Куда сходить на первое свидание {where}</h2>
    <p>{e(d['meet'])}</p>
    <ul class="ideas places">
{places}
    </ul>
  </section>

  <section class="block two">
    <div>
      <h2>Если на улице холодно</h2>
      <p>{e(d['cold'])}</p>
    </div>
    <div>
      <h2>Если вы живёте рядом</h2>
      <p>{e(d['near'])}</p>
    </div>
  </section>

  <section class="block" id="how">
    <h2>Как мы подбираем пару</h2>
    <p>Процент складывается из четырёх частей: число судьбы, знак и стихия, восточный год и аркан пары. Подробно, с примером: <a href="/sovety/sovmestimost-po-date-rozhdeniya.html">как считается совместимость</a>. Это повод начать разговор, а не приговор.</p>
    <p>Перед встречей загляните в советы: <a href="/sovety/pervoe-svidanie.html">первое свидание</a>. Встречайтесь в людном месте и не переводите деньги людям, с которыми познакомились в интернете.</p>
  </section>

  <section class="block faq" aria-labelledby="faqTitle">
    <h2 id="faqTitle">Частые вопросы</h2>
''' + '\n'.join(f'    <details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in qs) + '''
  </section>

'''
    s = sub(r'  <section class="block" id="(?:how|svidanie|lyudi)"[^>]*>.*?(?=  <section class="block final">)', body, s, c + ' body')
    chips = '\n'.join(f'    <li><a href="{n}.html">{NAME[n]}</a></li>' for n in NEAR[c].split())
    s = sub(r'<h2 id="other">.*?</ul>', f'<h2 id="other">Соседние города</h2>\n    <ul class="chips">\n{chips}\n    <li><a href="./">Все города</a></li>\n    </ul>', s, c + ' chips')
    faq = json.dumps([{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qs], ensure_ascii=False, indent=1)
    s = sub(r'"mainEntity": \[.*?\n   \]', '"mainEntity": ' + faq, s, c + ' faq') if '\n   ]' in s.split('"mainEntity"')[1] else sub(r'"mainEntity": \[.*?\n\]', '"mainEntity": ' + faq, s, c + ' faq2')
    desc = f'Знакомства {where}: анкеты видны без регистрации, подбор пары по дате рождения. Куда сходить: {", ".join(a for a, _ in d["places"][:2])}. Бесплатно, 18+.'
    old = re.search(r'<meta name="description" content="(.*?)">', s).group(1)
    s = s.replace(old, desc)
    title = f'Знакомства {where} без регистрации: анкеты с фото, бесплатно' if c in LIVE else f'Знакомства {where}: бесплатный сайт, подбор по дате рождения'
    s = s.replace(re.search(r'<title>(.*?)</title>', s)[1], title)
    s = sub(r'"dateModified": "[^"]*"', f'"dateModified": "{DAY}"', s, 'date')
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S): json.loads(m)
    (R / f'goroda/{c}.html').write_text(s, encoding='utf-8', newline='')
    sm = (R / 'sitemap.xml').read_bytes().decode()
    sm2 = re.sub(rf'(goroda/{c}\.html</loc><lastmod>)[^<]*', rf'\g<1>{DAY}', sm); (R / 'sitemap.xml').write_bytes(sm2.encode())
print('готово:', len(D))
