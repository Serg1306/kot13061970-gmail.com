// 78 SEO-страниц «Совместимость по восточному гороскопу»: пары знаков года (Крыса, Бык … Свинья)
// и общая страница /sovmestimost-vostok/ с таблицей 12 × 12.
// Запуск из корня репозитория: node site/lyubov-v-cifrah/tools/make_vostok_pages.mjs
// Процент — тот же балл «Восточный год», что в compat.js (scoreEastern); если там поменяется правило, поменяйте score() здесь.
// Скрипт заново пишет папку sovmestimost-vostok/ и блок <!-- vostok --> в sitemap-sovmestimost.xml.
// Оформление и калькулятор — как у make_number_pages.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(SITE, 'sovmestimost-vostok');
const BASE = 'https://lyubovvcifrah.ru';
const DIR = '/sovmestimost-vostok/';
const TODAY = new Date().toISOString().slice(0, 10);

/* ---------- знаки (порядок как ANIMALS в compat.js: Крыса = 0) ---------- */
// [slug, именительный, родительный, годы рождения, характер в паре]
const A = [
  ['krysa', 'Крыса', 'Крысы', '1972, 1984, 1996, 2008', 'Крыса обаятельна, сообразительна и практична. В отношениях она заботлива, бережлива и умеет найти выход из любой ситуации, но не любит, когда её планы нарушают.'],
  ['byk', 'Бык', 'Быка', '1973, 1985, 1997, 2009', 'Бык надёжен, терпелив и трудолюбив. Он не спешит с признаниями, но если выбрал, то всерьёз и надолго. Ему важны порядок, верность и спокойный дом.'],
  ['tigr', 'Тигр', 'Тигра', '1974, 1986, 1998, 2010', 'Тигр смел, энергичен и независим. Ему нужны яркие чувства, движение и партнёр, который уважает его свободу и не пытается приручить.'],
  ['krolik', 'Кролик', 'Кролика', '1975, 1987, 1999', 'Кролик (Кот) мягок, тактичен и ценит уют. Он избегает ссор, тонко чувствует настроение партнёра и создаёт вокруг себя спокойную атмосферу.'],
  ['drakon', 'Дракон', 'Дракона', '1976, 1988, 2000', 'Дракон харизматичен и полон энергии. Он любит большие планы, щедр в любви и ждёт от партнёра восхищения и поддержки.'],
  ['zmeya', 'Змея', 'Змеи', '1977, 1989, 2001', 'Змея мудра, интуитивна и загадочна. Она выбирает партнёра долго и внимательно, зато потом очень предана, хотя бывает ревнива.'],
  ['loshad', 'Лошадь', 'Лошади', '1978, 1990, 2002', 'Лошадь общительна, весела и любит движение. В отношениях ей важны искренность, свобода и общие приключения, а рутина быстро утомляет.'],
  ['koza', 'Коза', 'Козы', '1979, 1991, 2003', 'Коза (Овца) мягкая, творческая и чувствительная. Ей нужна забота, стабильность и партнёр, рядом с которым спокойно и красиво.'],
  ['obezyana', 'Обезьяна', 'Обезьяны', '1980, 1992, 2004', 'Обезьяна остроумна, изобретательна и легка на подъём. С ней не бывает скучно, но ей нужен партнёр с чувством юмора и быстрым умом.'],
  ['petuh', 'Петух', 'Петуха', '1981, 1993, 2005', 'Петух честен, прямолинеен и трудолюбив. Он ценит порядок и внешний блеск и ждёт от партнёра такой же открытости и аккуратности.'],
  ['sobaka', 'Собака', 'Собаки', '1982, 1994, 2006', 'Собака верна, справедлива и готова защищать близких. В отношениях она ищет доверие и взаимную поддержку, а ложь не прощает.'],
  ['svinya', 'Свинья', 'Свиньи', '1983, 1995, 2007', 'Свинья (Кабан) добродушна, щедра и любит радости жизни. Она искренняя, легко прощает и создаёт в доме атмосферу праздника.'],
];

/* ---------- расчёт (как scoreEastern в compat.js) ---------- */
function score(i, j) {
  const d = Math.abs(i - j);
  if (d === 6) return 35;
  if (i % 4 === j % 4 && i !== j) return 95;
  if (i === j) return 75;
  if ((i + j) % 12 === 1) return 88;
  return 64;
}
const PLURAL = ['Крыс', 'Быков', 'Тигров', 'Кроликов', 'Драконов', 'Змей', 'Лошадей', 'Коз', 'Обезьян', 'Петухов', 'Собак', 'Свиней'];
const TRIANGLE = ['Крыса, Дракон и Обезьяна', 'Бык, Змея и Петух', 'Тигр, Лошадь и Собака', 'Кролик, Коза и Свинья'];
function kind(i, j) {
  const s = score(i, j), a = A[i], b = A[j];
  if (s === 95) return { s, label: 'Союзники', why: `${a[1]} и ${b[1]} входят в один «треугольник союзников» (${TRIANGLE[i % 4]}). По восточной традиции это лучшее сочетание: схожие цели и темп жизни.` };
  if (s === 88) return { s, label: 'Тайные друзья', why: `${a[1]} и ${b[1]} — «тайные друзья» восточного круга. Внешне пара может казаться непохожей, но в трудную минуту вы надёжно поддерживаете друг друга.` };
  if (s === 75) return { s, label: 'Зеркальная пара', why: `Оба родились в год ${a[2]}: у вас похожие привычки и реакции, вы понимаете друг друга без слов. Но и слабые места у пары общие.` };
  if (s === 35) return { s, label: 'Противоположности', why: `${a[1]} и ${b[1]} стоят напротив друг друга в восточном круге. Это сочетание считается конфликтным: вы часто смотрите на одну ситуацию с разных сторон.` };
  return { s, label: 'Нейтральная пара', why: `${a[1]} и ${b[1]} — нейтральное сочетание: восточный гороскоп не обещает ни особой лёгкости, ни особых трудностей. Многое решают характеры и другие системы.` };
}
const TEXT = {
  95: ['Вам легко договориться о главном: как жить, к чему стремиться и что важно в доме. Такие пары быстро становятся командой.', 'Сходство может обернуться соперничеством: оба хотят одного и того же и тянут одеяло на себя.', 'Делите роли: кто отвечает за деньги, кто за отдых, кто за дом. Тогда сходство будет силой, а не поводом спорить.'],
  88: ['Вы дополняете друг друга: чего не хватает одному, есть у другого. Отношения крепнут с годами.', 'Поначалу вы можете казаться друг другу слишком разными, и первые месяцы требуют терпения.', 'Не судите по первому впечатлению: дайте друг другу время раскрыться.'],
  75: ['Похожие взгляды и привычки: вам не нужно объяснять, почему для вас что-то важно.', 'Общие слабые места усиливаются: если оба упрямы или оба вспыльчивы, ссоры будут яркими.', 'Привносите в пару новое: хобби, поездки, знакомства — то, чего не было у каждого из вас.'],
  64: ['Ровное сочетание без острых углов: вы можете строить отношения в своём темпе.', 'Восточный гороскоп не даёт подсказок, поэтому важны общие интересы и умение говорить.', 'Посмотрите на другие системы — число судьбы и знак зодиака подскажут больше.'],
  35: ['Противоположности притягиваются: в такой паре много страсти и интереса друг к другу.', 'Споры о мелочах возможны чаще, чем у других пар, и каждый уверен в своей правоте.', 'Договоритесь о правилах спора: без упрёков и обобщений. Цифры показывают зоны напряжения, а не приговор.'],
};

/* ---------- разметка (как в make_number_pages.mjs) ---------- */
const STYLE = `:root{--card:#2e0611;--ink:#f6e4e8;--muted:#d4b8c0;--line:#6b2238;--rose:#ff7aa6;--sea:#8eaaff;--btn:#d42a64;--fd:"Golos Text","Segoe UI",system-ui,sans-serif;--fs:"Great Vibes","Segoe Script",cursive}
*{box-sizing:border-box}body{margin:0;background:#470a1b;color:var(--ink);font:400 1rem/1.65 var(--fd)}
a{color:var(--rose)}.wrap{max-width:760px;margin:0 auto;padding:1.2rem 1rem 3rem}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:1.2rem}
.logo{font-family:var(--fs);font-size:2rem;color:var(--ink);text-decoration:none}.age{border:1.5px solid var(--ink);border-radius:999px;padding:.05rem .55rem;font-weight:700;font-size:.85rem}
h1,h2{font-weight:700;line-height:1.15}h1{font-size:clamp(1.7rem,5.5vw,2.5rem);margin:.2rem 0 .8rem}h2{font-size:1.35rem;margin:1.6rem 0 .5rem}
.card{background:var(--card);border-radius:22px;padding:1.3rem;box-shadow:inset 0 0 0 1px rgb(246 228 232 / .12)}.score{display:flex;gap:1rem;align-items:center;flex-wrap:wrap}
.pct{font-weight:700;font-size:3.4rem;line-height:1;color:#fff}.pct small{font-size:1.6rem}.muted{color:var(--muted)}
.cta{display:inline-block;margin-top:1rem;background:var(--btn);color:#fff;border-radius:999px;padding:.75rem 1.3rem;font-weight:600;text-decoration:none}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:.4rem;padding:0;list-style:none}.grid a{display:block;background:var(--card);border-radius:12px;padding:.45rem .7rem;text-decoration:none;color:var(--ink);font-size:.92rem}.grid b{color:var(--muted);font-weight:600;float:right}
.tbl{overflow-x:auto}table{border-collapse:separate;border-spacing:3px;width:100%;min-width:620px}th,td{text-align:center;font-size:.82rem}th{color:var(--muted);font-weight:600;padding:.2rem}td a{display:block;padding:.4rem 0;border-radius:8px;text-decoration:none;color:#fff;font-weight:600}
.s95{background:#b3214f}.s88{background:#8d1b40}.s75{background:#6e1735}.s64{background:#5e1430}.s35{background:#3a0a1b;color:var(--muted)!important}
.legend{display:flex;flex-wrap:wrap;gap:.4rem 1rem;font-size:.85rem;color:var(--muted);margin:.6rem 0 0;padding:0;list-style:none}.legend i{display:inline-block;width:.9rem;height:.9rem;border-radius:4px;vertical-align:-2px;margin-right:.35rem}
dt{font-weight:700;margin-top:.9rem}dd{margin:.2rem 0 0}
.crumbs{font-size:.85rem;color:var(--muted)}.crumbs a{color:inherit}footer{margin-top:2.5rem;color:var(--muted);font-size:.85rem}footer a{color:inherit}`;
const CALC_CSS = '.seo-calc{margin-top:1.2rem}.seo-calc h2{margin-top:0}.seo-calc form{display:grid;gap:.8rem;margin-top:.6rem}.seo-calc label{display:grid;gap:.2rem;font-weight:600}.seo-calc button.cta{border:0;font:inherit;font-weight:600;cursor:pointer;justify-self:start}.seo-calc .cta2{background:transparent;box-shadow:inset 0 0 0 1.5px var(--rose);color:#fff}';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (i, j) => `${A[i][0]}-${A[j][0]}.html`;
const cta = c => `href="/calc" data-goal="seo_cta" data-from="vostok-${c}"`;
const FOOT = `<footer><p>Описание носит развлекательный характер. Сервис знакомств для лиц старше 18 лет.</p>
<p>ООО «ЦИФРА И РЕШЕНИЕ», ИНН 6684050640 · <a href="/oferta.html">Оферта</a> · <a href="/privacy.html">Политика конфиденциальности</a> · <a href="/recommendations.html">Правила подбора</a></p></footer>`;
const year = i => A[i][3].split(', ')[1] || A[i][3].split(', ')[0];
const calcBlock = (from, i = 4, j = 8) => `<section class="card seo-calc" aria-labelledby="seoCalcT">
<h2 id="seoCalcT">Узнайте точный процент вашей пары</h2>
<p class="muted">Восточный год — только одна из четырёх систем. Выберите обе даты рождения: посчитаем число судьбы, знак, восточный год и аркан пары. Бесплатно и без регистрации.</p>
<form action="/para/" method="get">
<label>Ваша дата рождения<input type="date" name="a" min="1920-01-01" value="${year(i)}-06-15" required></label>
<label>Дата партнёра<input type="date" name="b" min="1920-01-01" value="${year(j)}-09-20" required></label>
<button class="cta" type="submit" data-goal="seo_calc" data-from="vostok-${from}">Узнать совместимость</button>
</form>
<a class="cta cta2" href="/#join" data-goal="seo_cta seo_join" data-from="vostok-${from}-join">Посмотреть, кто на сайте подходит вам — бесплатно</a>
</section>`;

function page({ url, title, desc, crumbs, body, ld }) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="theme-color" content="#170b12">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="rating" content="adult">
<meta property="og:type" content="article"><meta property="og:site_name" content="Любовь в цифрах"><meta property="og:locale" content="ru_RU">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${BASE}/og-image.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts/fonts.css">
<style>${STYLE}${CALC_CSS}</style>
<link rel="stylesheet" href="/stranicy.css?v=1">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<div class="wrap">
<header><a class="logo" href="/"><b>Любовь</b> <i>в цифрах</i></a><span class="age">18+</span></header>
<p class="crumbs">${crumbs}</p>
${body}
${FOOT}
</div>
<script src="/wheel-date.js" defer></script>
<script src="/cookie-metrika.js" defer></script>
</body>
</html>
`;
}

const FAQ_HOW = ['Как узнать свой знак по восточному гороскопу?', 'Знак определяется по году рождения, а восточный Новый год наступает в конце января или в феврале. Родившимся в январе и начале февраля стоит смотреть знак предыдущего года. Калькулятор на сайте учитывает это сам.'];
const FAQ_SYS = ['Восточный гороскоп решает всё?', 'Нет. В нашем подборе это одна из четырёх систем (25% итогового процента) вместе с числом судьбы, знаком зодиака и арканом пары.'];

function pairPage(i, j) {
  const a = A[i], b = A[j], k = kind(i, j), [plus, minus, tip] = TEXT[k.s];
  const url = `${BASE}${DIR}${slug(i, j)}`;
  const name = i === j ? `двух ${PLURAL[i]}` : `${a[2]} и ${b[2]}`;
  const title = `Совместимость ${a[2]} и ${b[2]} по восточному гороскопу — Любовь в цифрах`;
  const desc = `${a[1]} и ${b[1]}: совместимость ${k.s}% по восточному гороскопу (${k.label.toLowerCase()}). Что сближает пару, где сложности и совет. Точный процент — по датам рождения.`;
  const faqQ = `Подходят ли друг другу ${a[1]} и ${b[1]}?`;
  const faqA = `По восточному гороскопу — на ${k.s}% (${k.label.toLowerCase()}). ${k.why}`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: `Совместимость ${a[2]} и ${b[2]}`, description: desc, inLanguage: 'ru', url, dateModified: TODAY,
      publisher: { '@type': 'Organization', name: 'Любовь в цифрах', url: BASE + '/' } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [[faqQ, faqA], FAQ_HOW, FAQ_SYS].map(([q, x]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: x } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Главная', BASE + '/'], ['Совместимость по восточному гороскопу', BASE + DIR], [`${a[1]} и ${b[1]}`, url]].map(([n, item], p) => ({ '@type': 'ListItem', position: p + 1, name: n, item })) },
  ];
  const link = (x, y) => { const [p, q] = x <= y ? [x, y] : [y, x]; return `<li><a href="${DIR}${slug(p, q)}">${A[x][1]} + ${A[y][1]} <b>${score(x, y)}%</b></a></li>`; };
  const others = (x, skip) => A.map((_, y) => y).filter(y => y !== skip).map(y => link(x, y)).join('\n');
  const body = `<h1>Совместимость ${esc(name)} по восточному гороскопу</h1>
<div class="card">
<div class="score"><div class="pct">${k.s}<small>%</small></div><div><b>${k.label}</b><br><span class="muted">${a[1]} (${a[3]}) + ${b[1]} (${b[3]})</span></div></div>
<p>${k.why}</p>
<p class="muted">Восточный год — одна из четырёх систем. Точный процент пары считается по полным датам рождения: число судьбы, знак и стихия, восточный год и аркан пары.</p>
<a class="cta" ${cta(`${a[0]}-${b[0]}`)}>Проверить совместимость по дате рождения</a>
</div>
${calcBlock(`${a[0]}-${b[0]}`, i, j)}
<h2>${a[1]} в отношениях</h2><p>${a[4]}</p>
${i === j ? '' : `<h2>${b[1]} в отношениях</h2><p>${b[4]}</p>`}
<h2>Что сближает пару</h2><p>${plus}</p>
<h2>Где возможны сложности</h2><p>${minus}</p>
<h2>Совет паре</h2><p>${tip}</p>
<h2>Вопросы и ответы</h2>
<dl><dt>${esc(faqQ)}</dt><dd>${esc(faqA)}</dd><dt>${FAQ_HOW[0]}</dt><dd>${FAQ_HOW[1]}</dd><dt>${FAQ_SYS[0]}</dt><dd>${FAQ_SYS[1]}</dd></dl>
<h2>${a[1]}: совместимость с другими знаками</h2>
<ul class="grid">
${others(i, j)}
</ul>
${i === j ? '' : `<h2>${b[1]}: совместимость с другими знаками</h2>\n<ul class="grid">\n${others(j, i)}\n</ul>`}
<p><a href="${DIR}">Все пары восточного гороскопа</a> · <a href="/sovmestimost-znakov/">Совместимость знаков зодиака</a> · <a href="/sovmestimost-chisel/">Совместимость чисел судьбы</a></p>`;
  return page({ url, title, desc, crumbs: `<a href="/">Главная</a> › <a href="${DIR}">Совместимость по восточному гороскопу</a>`, body, ld });
}

function hubPage() {
  const url = BASE + DIR;
  const title = 'Совместимость по восточному гороскопу: таблица 12 × 12 — Любовь в цифрах';
  const desc = 'Совместимость знаков восточного гороскопа по году рождения: таблица всех пар от Крысы до Свиньи с процентами и описанием отношений. Проверьте свою пару бесплатно.';
  const idx = A.map((_, i) => i);
  const cell = (i, j) => { const [p, q] = i <= j ? [i, j] : [j, i]; return `<td><a class="s${score(i, j)}" href="${DIR}${slug(p, q)}" title="${A[i][1]} и ${A[j][1]}">${score(i, j)}</a></td>`; };
  const rows = idx.map(i => `<tr><th scope="row">${A[i][1]}</th>${idx.map(j => cell(i, j)).join('')}</tr>`).join('\n');
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Совместимость по восточному гороскопу', description: desc, inLanguage: 'ru', url },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [FAQ_HOW, FAQ_SYS].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const body = `<h1>Совместимость по восточному гороскопу</h1>
<div class="card"><p>Восточный гороскоп делит людей на 12 знаков по году рождения. Найдите в таблице свой знак и знак партнёра и откройте описание пары. А точный процент для вас двоих дадут полные даты рождения.</p>
<a class="cta" ${cta('hub')}>Проверить совместимость по дате рождения</a></div>
${calcBlock('hub')}
<h2>Таблица совместимости, %</h2>
<div class="tbl"><table>
<thead><tr><th scope="col"></th>${idx.map(j => `<th scope="col">${A[j][1]}</th>`).join('')}</tr></thead>
<tbody>
${rows}
</tbody></table></div>
<ul class="legend"><li><i class="s95"></i>95 — союзники</li><li><i class="s88"></i>88 — тайные друзья</li><li><i class="s75"></i>75 — один знак</li><li><i class="s64"></i>64 — нейтрально</li><li><i class="s35"></i>35 — противоположности</li></ul>
<h2>Треугольники союзников</h2>
<p>Знаки восточного круга образуют четыре «треугольника союзников»: <b>${TRIANGLE.join('</b>; <b>')}</b>. Знаки одного треугольника ладят лучше всего, а стоящие напротив друг друга в круге — спорят чаще других.</p>
<h2>Вопросы и ответы</h2>
<dl><dt>${FAQ_HOW[0]}</dt><dd>${FAQ_HOW[1]}</dd><dt>${FAQ_SYS[0]}</dt><dd>${FAQ_SYS[1]}</dd></dl>
${idx.map(i => `<h2>${A[i][1]} (${A[i][3]})</h2>\n<ul class="grid">\n${idx.map(j => { const [p, q] = i <= j ? [i, j] : [j, i]; return `<li><a href="${DIR}${slug(p, q)}">${A[i][1]} + ${A[j][1]} <b>${score(i, j)}%</b></a></li>`; }).join('\n')}\n</ul>`).join('\n')}
<p><a href="/sovmestimost-znakov/">Совместимость знаков зодиака</a> · <a href="/sovmestimost-chisel/">Совместимость чисел судьбы</a> · <a href="/calc">Калькулятор совместимости по дате рождения</a></p>`;
  return page({ url, title, desc, crumbs: '<a href="/">Главная</a>', body, ld });
}

/* ---------- запись ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
const urls = [BASE + DIR];
fs.writeFileSync(path.join(OUT, 'index.html'), hubPage());
for (let i = 0; i < 12; i++) for (let j = i; j < 12; j++) {
  fs.writeFileSync(path.join(OUT, slug(i, j)), pairPage(i, j));
  urls.push(BASE + DIR + slug(i, j));
}
const smPath = path.join(SITE, 'sitemap-sovmestimost.xml');
const block = `  <!-- vostok -->\n${urls.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n  <!-- /vostok -->\n`;
let sm = fs.readFileSync(smPath, 'utf8').replace(/  <!-- vostok -->[\s\S]*?<!-- \/vostok -->\n/, '');
sm = sm.replace('</urlset>', block + '</urlset>');
fs.writeFileSync(smPath, sm);
console.log(`${urls.length - 1} страниц пар + индекс → ${path.relative(process.cwd(), OUT)}`);
