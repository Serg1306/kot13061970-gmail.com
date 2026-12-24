// Генерирует SEO-страницы «Совместимость Овна и Тельца», «Совместимость чисел судьбы 3 и 7»,
// «Совместимость Крысы и Быка» для «Любовь в цифрах».
//
// Запуск из корня репозитория (после make_city_pages.py — он пишет goroda/compat.js и city.css):
//     node site/lyubov-v-cifrah/tools/make_pair_pages.mjs [--base-url https://lyubovvcifrah.ru]
//
// Что создаётся (в site/lyubov-v-cifrah/):
//     sovmestimost/index.html            — список всех пар;
//     sovmestimost/zodiak-<a>-<b>.html   — 78 пар знаков зодиака;
//     sovmestimost/chislo-<a>-<b>.html   — 66 пар чисел судьбы (1–9, 11, 22);
//     sovmestimost/vostok-<a>-<b>.html   — 78 пар знаков восточного года;
//     адреса страниц добавляются в sitemap.xml (прежние адреса /sovmestimost/ заменяются).
// Оценки берутся из goroda/compat.js (копия функций index.html), поэтому совпадают с калькулятором сайта.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '..');
const OUT = path.join(SITE, 'sovmestimost');
const BRAND = 'Любовь в цифрах';
const arg = process.argv.indexOf('--base-url');
const BASE = (arg > 0 ? process.argv[arg + 1] : 'https://lyubovvcifrah.ru').replace(/\/$/, '');
const TODAY = new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------- расчёт из goroda/compat.js
const sandbox = { module: { exports: {} } };
vm.runInNewContext(fs.readFileSync(path.join(SITE, 'goroda', 'compat.js'), 'utf8'), sandbox);
const C = sandbox.module.exports;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };

// ---------------------------------------------------------------- справочники
// [slug, именительный, родительный, стихия, дата-пример, описание в паре]
const SIGNS = [
  ['kozerog', 'Козерог', 'Козерога', 'земля', '1990-01-08', 'Козерог в отношениях серьёзен и надёжен: не бросает слов на ветер, строит планы на годы вперёд и проявляет любовь делами, а не громкими признаниями.'],
  ['vodoley', 'Водолей', 'Водолея', 'воздух', '1990-02-05', 'Водолей ценит свободу и интересный разговор. Ему важно, чтобы партнёр был другом и единомышленником, а не только возлюбленным.'],
  ['ryby', 'Рыбы', 'Рыб', 'вода', '1990-03-07', 'Рыбы — романтики и мечтатели. Они чутко слышат настроение партнёра, готовы заботиться и ждут в ответ нежности и внимания.'],
  ['oven', 'Овен', 'Овна', 'огонь', '1990-04-05', 'Овен влюбляется быстро и ярко, любит инициативу и не терпит скуки. Ему нужен партнёр, который не боится его темперамента.'],
  ['telec', 'Телец', 'Тельца', 'земля', '1990-05-05', 'Телец ищет стабильность и уют. Он верен, нетороплив в решениях и ценит, когда о нём заботятся вкусной едой, теплом и спокойствием.'],
  ['bliznecy', 'Близнецы', 'Близнецов', 'воздух', '1990-06-05', 'Близнецы общительны и любопытны. В отношениях им важны лёгкость, юмор и новые впечатления, а долгие паузы в разговоре их тяготят.'],
  ['rak', 'Рак', 'Рака', 'вода', '1990-07-07', 'Рак — домашний и заботливый знак. Он раскрывается не сразу, зато умеет создавать тёплую атмосферу и бережно хранит отношения.'],
  ['lev', 'Лев', 'Льва', 'огонь', '1990-08-07', 'Лев щедр, великодушен и любит быть в центре внимания. Ему важно восхищение партнёра, и сам он умеет красиво ухаживать.'],
  ['deva', 'Дева', 'Девы', 'земля', '1990-09-07', 'Дева внимательна к деталям и проявляет любовь через заботу о мелочах. Она ценит порядок, честность и продуманность.'],
  ['vesy', 'Весы', 'Весов', 'воздух', '1990-10-07', 'Весы стремятся к гармонии и красоте. Они дипломатичны, не любят конфликтов и ищут партнёра, с которым можно делить всё поровну.'],
  ['skorpion', 'Скорпион', 'Скорпиона', 'вода', '1990-11-07', 'Скорпион чувствует глубоко и страстно. Он не размениваться на поверхностные связи и ждёт от партнёра полной искренности.'],
  ['strelec', 'Стрелец', 'Стрельца', 'огонь', '1990-12-07', 'Стрелец оптимистичен и любит путешествия, идеи и свободу. Ему нужен партнёр-спутник, с которым интересно открывать мир.'],
];
SIGNS[10][5] = SIGNS[10][5].replace('не размениваться', 'не разменивается');

// [slug, именительный, родительный, год-пример, описание]
const ANIMALS = [
  ['krysa', 'Крыса', 'Крысы', 1984, 'Крыса обаятельна, сообразительна и практична. В отношениях она заботлива и умеет находить выход из любой ситуации.'],
  ['byk', 'Бык', 'Быка', 1985, 'Бык надёжен, терпелив и трудолюбив. Он не спешит с признаниями, но если выбрал — то всерьёз и надолго.'],
  ['tigr', 'Тигр', 'Тигра', 1986, 'Тигр смел, энергичен и независим. Ему нужны яркие чувства и партнёр, который уважает его свободу.'],
  ['krolik', 'Кролик', 'Кролика', 1987, 'Кролик (Кот) мягок, тактичен и ценит уют. Он избегает ссор и создаёт вокруг себя спокойную атмосферу.'],
  ['drakon', 'Дракон', 'Дракона', 1988, 'Дракон харизматичен и полон энергии. Он любит большие планы и ждёт от партнёра восхищения и поддержки.'],
  ['zmeya', 'Змея', 'Змеи', 1989, 'Змея мудра, интуитивна и загадочна. Она выбирает партнёра долго и внимательно, зато потом очень предана.'],
  ['loshad', 'Лошадь', 'Лошади', 1990, 'Лошадь общительна, весела и любит движение. В отношениях ей важны искренность, свобода и общие приключения.'],
  ['koza', 'Коза', 'Козы', 1991, 'Коза (Овца) мягкая, творческая и чувствительная. Ей нужна забота, стабильность и партнёр, рядом с которым спокойно.'],
  ['obezyana', 'Обезьяна', 'Обезьяны', 1992, 'Обезьяна остроумна, изобретательна и легка на подъём. С ней не бывает скучно, но ей нужен партнёр с чувством юмора.'],
  ['petuh', 'Петух', 'Петуха', 1993, 'Петух честен, прямолинеен и трудолюбив. Он ценит порядок и ждёт от партнёра такой же открытости.'],
  ['sobaka', 'Собака', 'Собаки', 1994, 'Собака верна, справедлива и готова защищать близких. В отношениях она ищет доверие и взаимную поддержку.'],
  ['svinya', 'Свинья', 'Свиньи', 1995, 'Свинья (Кабан) добродушна, щедра и любит радости жизни. Она искренняя и легко прощает, если чувствует любовь.'],
];

const NUMBERS = {
  1: 'Единица — лидер и первопроходец. Ей важно принимать решения и двигаться вперёд, в паре она берёт инициативу на себя.',
  2: 'Двойка — дипломат и партнёр. Она чутко слышит другого, ценит близость и разговоры, а одиночество переносит тяжело.',
  3: 'Тройка — творчество и общение. Она легка, весела и любит, когда в отношениях много эмоций и впечатлений.',
  4: 'Четвёрка — надёжность и порядок. Она строит отношения основательно, по плану, и ценит стабильность.',
  5: 'Пятёрка — свобода и перемены. Ей нужны движение, новизна и партнёр, который не будет держать слишком крепко.',
  6: 'Шестёрка — забота и семья. Она создаёт уют, любит заботиться и ждёт гармонии и верности.',
  7: 'Семёрка — глубина и анализ. Ей нужно личное пространство и партнёр, с которым интересно говорить о важном.',
  8: 'Восьмёрка — сила и достижения. Она целеустремлённа, ценит успех и ищет партнёра, на которого можно опереться.',
  9: 'Девятка — идеалист и гуманист. Она щедра душой, романтична и ищет в отношениях общий смысл.',
  11: 'Число 11 — особое, интуитивное и вдохновенное. Такие люди тонко чувствуют партнёра, но бывают ранимы.',
  22: 'Число 22 — особое число созидателя. Такие люди строят большие планы и ищут партнёра, готового строить вместе.',
};

// Дата-пример с нужным числом судьбы (для калькулятора на странице).
function dateWithLife(n, year) {
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) {
    const s = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (C.lifePath(parse(s)) === n) return s;
  }
  for (let y = year + 1; y < year + 40; y++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) {
    const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (C.lifePath(parse(s)) === n) return s;
  }
  throw new Error('нет даты для числа ' + n);
}

// ---------------------------------------------------------------- тексты по уровню совместимости
const band = v => v >= 90 ? 'top' : v >= 80 ? 'high' : v >= 65 ? 'mid' : v >= 50 ? 'low' : 'hard';
const BAND = {
  top: { word: 'очень высокая', love: 'Между вами легко возникает ощущение «мы давно знакомы». Общий ритм и похожие ценности помогают быстро перейти от симпатии к настоящей близости.', life: 'В быту вы редко спорите о главном: как проводить выходные, сколько общаться с друзьями, что важно в доме. Договариваться получается почти без усилий.', tip: 'Не принимайте лёгкость как должное: устраивайте друг другу маленькие сюрпризы и оставляйте время на новое, чтобы не наступила рутина.' },
  high: { word: 'высокая', love: 'Притяжение сильное, и вам есть чем дополнить друг друга. Такие пары часто начинаются с долгого разговора, который не хочется заканчивать.', life: 'В повседневной жизни вы хорошо распределяете роли. Разногласия случаются, но обычно решаются одним честным разговором.', tip: 'Говорите о планах вслух: вы понимаете друг друга хорошо, но не умеете читать мысли.' },
  mid: { word: 'хорошая', love: 'У пары есть и общее, и разное. Это не «любовь с первого взгляда по расчёту», а союз, в котором интерес подогревается различиями.', life: 'В быту придётся договариваться: у вас разные привычки и темп. Зато такие пары учатся гибкости и редко скучают.', tip: 'Найдите одно общее дело — спорт, поездки, проект — и уделяйте ему время вдвоём. Оно станет опорой.' },
  low: { word: 'средняя', love: 'Вы смотрите на мир по-разному, поэтому притяжение может быть ярким, но непростым. Многое зависит от готовности слышать друг друга.', life: 'Разный темп жизни проявится в мелочах: кто-то любит планы, кто-то — спонтанность. Помогут понятные договорённости.', tip: 'Цифры показывают зоны напряжения, а не приговор. Обсудите заранее, что для каждого важно, и уважайте различия.' },
  hard: { word: 'непростая', love: 'По восточной традиции это сочетание считается конфликтным: вы часто будете видеть ситуацию с противоположных сторон.', life: 'Споры о мелочах возможны чаще, чем у других пар. Зато такие союзы закаляют характер и учат компромиссу.', tip: 'Договоритесь о правилах спора: без упрёков и обобщений. Цифры — подсказка, а решает встреча и желание быть вместе.' },
};

// ---------------------------------------------------------------- HTML
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LOGO_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="12" cy="16" r="9" fill="none" stroke="var(--rose)" stroke-width="2.5"/><circle cx="20" cy="16" r="9" fill="none" stroke="var(--sea)" stroke-width="2.5"/></svg>';
const THEME_JS = "<script>try{var t=JSON.parse(localStorage.getItem('lvc.theme'));if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>";

function head(title, desc, url, ld) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#f1e1f6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#24183a" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:locale" content="ru_RU">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${BASE}/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../icons/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="../icons/apple-touch-icon.png">
<link rel="stylesheet" href="../fonts/fonts.css">
<link rel="stylesheet" href="../goroda/city.css">
${THEME_JS}
<script type="application/ld+json">
${JSON.stringify(ld, null, 1)}
</script>
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="logo" href="../">${LOGO_SVG}${BRAND}</a>
  <span class="age" title="Только для совершеннолетних">18+</span>
  <nav>
    <a class="btn opt" href="./">Совместимость</a>
    <a class="btn rose" href="../?utm_source=seo&amp;utm_medium=pair#join">Регистрация</a>
  </nav>
</header>
`;
}

const FOOTER = `<footer>
  <nav aria-label="Документы">
    <a href="../">Главная</a>
    <a href="./">Совместимость пар</a>
    <a href="../goroda/">Знакомства по городам</a>
    <a href="../privacy.html">Политика конфиденциальности</a>
    <a href="../consent.html">Согласие на обработку данных</a>
    <a href="../terms.html">Пользовательское соглашение</a>
    <a href="../oferta.html">Оферта, оплата и возврат</a>
  </nav>
  <p>${BRAND} — знакомства по дате рождения. Только для лиц старше 18 лет. Расчёты совместимости носят развлекательный характер.</p>
  <p>© 2026 Любовь в цифрах · ООО «ЦИФРА И РЕШЕНИЕ», ОГРН 1269600036452, ИНН 6684050640</p>
</footer>
</div>
`;

const calcCard = (d1, d2) => `    <div class="card calc" data-calc>
      <h2>Посчитайте вашу пару точно</h2>
      <div class="dates">
        <div class="field" style="--dot:var(--rose)"><label for="d1">Ваша дата рождения</label><input type="date" id="d1" name="d1" value="${d1}" min="1920-01-01" max="2010-12-31"></div>
        <div class="field" style="--dot:var(--sea)"><label for="d2">Дата партнёра</label><input type="date" id="d2" name="d2" value="${d2}" min="1920-01-01" max="2010-12-31"></div>
      </div>
      <div class="ring">
        <svg viewBox="0 0 200 200" aria-hidden="true"></svg>
        <div class="center" aria-live="polite"><div data-pct>—</div><div data-verdict></div></div>
      </div>
      <ul class="parts" data-parts></ul>
      <p class="hint">Калькулятор считает по двум датам все четыре системы сразу: число судьбы, знак зодиака, восточный год и аркан пары. Даты никуда не отправляются.</p>
      <noscript><p class="hint">Чтобы посчитать совместимость, включите JavaScript.</p></noscript>
    </div>`;

function pairPage({ file, title, h1, desc, kicker, crumb, score, why, aText, bText, aName, bName, same, d1, d2, related, section }) {
  const url = `${BASE}/sovmestimost/${file}`;
  const b = BAND[band(score)];
  const cta = `../?utm_source=seo&amp;utm_medium=pair&amp;utm_campaign=${file.replace('.html', '')}#join`;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: h1, description: desc, inLanguage: 'ru', dateModified: TODAY, mainEntityOfPage: url,
      publisher: { '@type': 'Organization', name: BRAND, url: BASE + '/' } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: BASE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Совместимость', item: `${BASE}/sovmestimost/` },
      { '@type': 'ListItem', position: 3, name: crumb, item: url }] },
  ] };
  return head(title, desc, url, ld) + `
<main>
  <nav class="crumbs" aria-label="Навигация">
    <ol><li><a href="../">Главная</a></li><li><a href="./">Совместимость</a></li><li aria-current="page">${esc(crumb)}</li></ol>
  </nav>

  <div class="hero">
    <div>
      <div class="kicker">${esc(kicker)}</div>
      <h1>${esc(h1)}</h1>
      <p class="lead">Совместимость ${esc(kicker)} — <b>${score}%</b>, ${b.word}. ${esc(why)}</p>
      <div class="cta">
        <a class="btn rose big" href="${cta}">Найти пару с совместимостью от 85%</a>
      </div>
    </div>
${calcCard(d1, d2)}
  </div>

  <section class="block two">
    <div>
      <h2>${esc(aName)}</h2>
      <p>${esc(aText)}</p>
    </div>
    <div>
      <h2>${esc(same ? 'Когда оба одного знака' : bName)}</h2>
      <p>${esc(same ? 'Два человека одного знака понимают друг друга с полуслова: похожие реакции, привычки и мечты. Обратная сторона — одинаковые слабые места, которые в паре усиливаются.' : bText)}</p>
    </div>
  </section>

  <section class="block">
    <h2>В любви</h2>
    <p>${esc(b.love)}</p>
    <h2>В быту</h2>
    <p>${esc(b.life)}</p>
    <h2>Совет паре</h2>
    <p>${esc(b.tip)}</p>
  </section>

  <section class="block final">
    <h2>Узнайте, кто подходит вам больше всего</h2>
    <p>На «${BRAND}» анкеты сортируются по совместимости с вашей датой рождения. Регистрация бесплатная и занимает минуту. Только для тех, кому исполнилось 18 лет.</p>
    <p><a class="btn rose big" href="${cta}">Зарегистрироваться бесплатно</a></p>
  </section>

  <section class="block" aria-labelledby="other">
    <h2 id="other">${esc(section)}</h2>
    <ul class="chips">
${related.map(r => `      <li><a href="${r.file}"${r.file === file ? ' aria-current="page"' : ''}>${esc(r.label)}</a></li>`).join('\n')}
    </ul>
  </section>
</main>
` + FOOTER + `<script src="../goroda/compat.js" defer></script>
</body>
</html>
`;
}

// ---------------------------------------------------------------- пары
const pages = [];

// Знаки зодиака
const zodPairs = [];
for (let i = 0; i < 12; i++) for (let j = i; j < 12; j++) zodPairs.push([SIGNS[i], SIGNS[j]]);
for (const [a, b] of zodPairs) {
  const za = C.zodiac(parse(a[4])), zb = C.zodiac(parse(b[4]));
  if (za.name !== a[1] || zb.name !== b[1]) throw new Error(`дата не того знака: ${a[1]} ${b[1]}`);
  const [score] = C.scoreZodiac(za, zb);
  const same = a === b, opp = Math.abs(za.i - zb.i) === 6;
  const why = same ? `Оба — ${a[1]}, стихия ${a[3]}: вы хорошо понимаете друг друга, но рискуете заскучать.`
    : opp ? `${a[1]} и ${b[1]} стоят напротив друг друга в зодиакальном круге — классическое притяжение противоположностей.`
    : a[3] === b[3] ? `Оба знака стихии «${a[3]}»: у вас общий темперамент и похожий взгляд на жизнь.`
    : score >= 86 ? `Стихии ${a[3]} и ${b[3]} усиливают друг друга: один даёт то, чего не хватает другому.`
    : `Стихии ${a[3]} и ${b[3]} — разный темперамент: интересно, но непросто.`;
  const file = `zodiak-${a[0]}-${b[0]}.html`;
  const name = same ? `${a[2]} и ${a[2]}` : `${a[2]} и ${b[2]}`;
  pages.push({ group: 'zod', a, b, file, label: `${a[1]} + ${b[1]}`, render: rel => pairPage({
    file, title: `Совместимость ${name} в любви и отношениях — ${BRAND}`,
    h1: `Совместимость ${name}`, crumb: `${a[1]} и ${b[1]}`, kicker: 'по знаку зодиака',
    desc: `Совместимость ${name}: ${score}% по знаку и стихии. Как складываются отношения ${a[1]} и ${b[1]} в любви и в быту, совет паре и бесплатный калькулятор по дате рождения.`,
    score, why, aText: a[5], bText: b[5], aName: a[1], bName: b[1], same, d1: a[4], d2: b[4].replace('1990', '1992'),
    related: rel, section: `Совместимость ${a[2]} с другими знаками`,
  }) });
}

// Числа судьбы
const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22];
for (let i = 0; i < NUMS.length; i++) for (let j = i; j < NUMS.length; j++) {
  const x = NUMS[i], y = NUMS[j];
  const [score, why] = C.scoreNumerology(x, y);
  const file = `chislo-${x}-${y}.html`;
  const same = x === y;
  pages.push({ group: 'num', a: x, b: y, file, label: `${x} + ${y}`, render: rel => pairPage({
    file, title: `Совместимость чисел судьбы ${x} и ${y} — нумерология пары — ${BRAND}`,
    h1: `Совместимость чисел судьбы ${x} и ${y}`, crumb: `Числа ${x} и ${y}`, kicker: 'по нумерологии',
    desc: `Нумерология пары: совместимость чисел судьбы ${x} и ${y} — ${score}%. Что сближает и где искрит, совет паре и бесплатный расчёт совместимости по дате рождения.`,
    score, why, aText: NUMBERS[x], bText: NUMBERS[y], aName: `Число судьбы ${x}`, bName: `Число судьбы ${y}`, same,
    d1: dateWithLife(x, 1988), d2: dateWithLife(y, 1991), related: rel, section: `Число ${x} с другими числами`,
  }) });
}

// Восточный год
for (let i = 0; i < 12; i++) for (let j = i; j < 12; j++) {
  const a = ANIMALS[i], b = ANIMALS[j];
  const ea = C.eastern(parse(`${a[3]}-06-15`)), eb = C.eastern(parse(`${b[3]}-06-15`));
  if (ea.name !== a[1] || eb.name !== b[1]) throw new Error(`год не того знака: ${a[1]} ${b[1]}`);
  const [score] = C.scoreEastern(ea, eb);
  const d = Math.abs(ea.i - eb.i), same = i === j;
  const why = d === 6 ? `${a[1]} и ${b[1]} стоят напротив друг друга в восточном круге — такие пары часто спорят.`
    : ea.i % 4 === eb.i % 4 && !same ? `${a[1]} и ${b[1]} входят в один «треугольник союзников» — лучшее сочетание по восточной традиции.`
    : same ? `Оба родились в год ${a[2]}: похожие привычки и взгляды.`
    : (ea.i + eb.i) % 12 === 1 ? `${a[1]} и ${b[1]} — «тайные друзья» восточного круга: тихая, но прочная поддержка.`
    : `${a[1]} и ${b[1]} — нейтральное сочетание: многое зависит от вас самих.`;
  const file = `vostok-${a[0]}-${b[0]}.html`;
  const name = `${a[2]} и ${b[2]}`;
  pages.push({ group: 'east', a, b, file, label: `${a[1]} + ${b[1]}`, render: rel => pairPage({
    file, title: `Совместимость ${name} по восточному гороскопу — ${BRAND}`,
    h1: `Совместимость ${name}`, crumb: `${a[1]} и ${b[1]}`, kicker: 'по восточному гороскопу',
    desc: `Восточный гороскоп: совместимость ${name} — ${score}%. Отношения ${a[1]} и ${b[1]} в любви и в быту, совет паре и бесплатный калькулятор по дате рождения.`,
    score, why, aText: a[4], bText: b[4], aName: a[1], bName: b[1], same, d1: `${a[3]}-06-15`, d2: `${b[3]}-09-20`,
    related: rel, section: `${a[1]}: совместимость с другими знаками`,
  }) });
}

// Связанные страницы: все пары с тем же первым знаком (и где он второй).
for (const p of pages) {
  const rel = pages.filter(q => q.group === p.group && (q.a === p.a || q.b === p.a));
  p.html = p.render(rel);
}

// ---------------------------------------------------------------- список
function indexPage() {
  const url = `${BASE}/sovmestimost/`;
  const sect = (g, title, intro) => `  <section class="block">
    <h2>${title}</h2>
    <p>${intro}</p>
    <ul class="chips">
${pages.filter(p => p.group === g).map(p => `      <li><a href="${p.file}">${esc(p.label)}</a></li>`).join('\n')}
    </ul>
  </section>`;
  const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Совместимость пар', url, inLanguage: 'ru' };
  return head(`Совместимость пар по знакам зодиака, числам судьбы и восточному гороскопу — ${BRAND}`,
    'Совместимость знаков зодиака, чисел судьбы и знаков восточного гороскопа: все пары с описанием отношений в любви и в быту и бесплатный калькулятор совместимости по дате рождения.', url, ld) + `
<main>
  <nav class="crumbs" aria-label="Навигация">
    <ol><li><a href="../">Главная</a></li><li aria-current="page">Совместимость</li></ol>
  </nav>
  <h1>Совместимость пар</h1>
  <p class="lead" style="color:var(--muted);font-size:1.1rem;margin:1rem 0 2rem">Выберите пару, чтобы узнать, как складываются отношения в любви и в быту. Точнее всего — полный расчёт по двум датам рождения: он учитывает четыре системы сразу.</p>
  <p><a class="btn rose big" href="../#calc">Посчитать совместимость по датам</a></p>
${sect('zod', 'Знаки зодиака', 'Совместимость по знаку и стихии: огонь, земля, воздух и вода.')}
${sect('num', 'Числа судьбы', 'Нумерология пары: число судьбы — сумма цифр даты рождения.')}
${sect('east', 'Восточный гороскоп', 'Совместимость по году рождения: 12 животных восточного круга.')}
</main>
` + FOOTER + `</body>
</html>
`;
}

// ---------------------------------------------------------------- запись
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.html')) fs.unlinkSync(path.join(OUT, f));
for (const p of pages) fs.writeFileSync(path.join(OUT, p.file), p.html);
fs.writeFileSync(path.join(OUT, 'index.html'), indexPage());

const smPath = path.join(SITE, 'sitemap.xml');
let sm = fs.readFileSync(smPath, 'utf8').replace(/\s*<url>\s*<loc>[^<]*\/sovmestimost\/[^<]*<\/loc>[\s\S]*?<\/url>/g, '');
const entries = [['/sovmestimost/', '0.8'], ...pages.map(p => [`/sovmestimost/${p.file}`, '0.6'])]
  .map(([u, pr]) => `  <url><loc>${BASE}${u}</loc><lastmod>${TODAY}</lastmod><changefreq>monthly</changefreq><priority>${pr}</priority></url>`).join('\n');
sm = sm.replace('</urlset>', entries + '\n</urlset>');
fs.writeFileSync(smPath, sm);
console.log(`Готово: страниц совместимости — ${pages.length} (знаки ${pages.filter(p => p.group === 'zod').length}, числа ${pages.filter(p => p.group === 'num').length}, восточный год ${pages.filter(p => p.group === 'east').length}), плюс sovmestimost/index.html; sitemap.xml обновлён.`);
