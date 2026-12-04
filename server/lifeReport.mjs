// «Деньги, быт и удачные периоды» (платная услуга life_report, 99 ₽): личный разбор по одной дате рождения.
// Как относитесь к деньгам, как устроен ваш быт, какие годы, месяцы и числа месяца у вас складываются удачнее.
// Расчёт — тот же, что у разбора по дате (личный год и месяц, личный день, матрица судьбы, квадрат Пифагора).
// Тексты — в server/report/*, только на сервере. Это развлекательный взгляд через числа, без обещаний и советов по вложениям.
import { lvc } from './compat.mjs';
import { ARC } from './report/arcana.mjs';
import { LIFE, YEAR } from './report/numbers.mjs';
import { SIGN } from './report/signs.mjs';
import { DAY_TIP, PYTH_LINES } from './report/extra.mjs';
import { DAY_LIFE, DAY_RATE, HOME_ELEM, HOME_STYLE, MONEY_ELEM, MONEY_STYLE, MONTH_LIFE, RATE, YEAR_LIFE } from './report/life.mjs';
import { MONTHS, arc22, digitSum, famOf, matrix, personalYear, pythagoras, reduce9 } from './birthReport.mjs';

const cap = t => t && t[0].toUpperCase() + t.slice(1);
const pmOf = (p, dt) => reduce9(personalYear(p, dt.getUTCFullYear()) + dt.getUTCMonth() + 1);
const list = a => a.length ? a.join(', ') : 'в этот период таких дней нет';

export function lifeReport(birth, now = Date.now()) {
  const L = lvc();
  const p = L.parse(birth);
  const n = L.lifePath(p), z = L.zodiac(p), e = L.eastern(p);
  const N = LIFE[n], S = SIGN[z.name], fam = famOf(n);
  const MS = MONEY_STYLE[fam], HS = HOME_STYLE[fam];
  const mx = matrix(p), py = pythagoras(p);
  const nowD = new Date(now), year = nowD.getUTCFullYear();
  const a = k => ARC[mx[k]];
  const moneyPt = arc22(mx.C + mx.H);
  const line = title => { const [, digits, texts] = PYTH_LINES.find(l => l[0] === title); const sum = digits.reduce((t, d) => t + py.counts[d], 0); return texts[sum >= 7 ? 3 : sum >= 5 ? 2 : sum >= 3 ? 1 : 0]; };
  const arcYear = yy => arc22(mx.A + mx.B + digitSum(yy));

  // Годы: текущий и восемь следующих — полный девятилетний цикл личного года.
  const years = Array.from({ length: 9 }, (_, i) => {
    const yy = year + i, v = personalYear(p, yy), Y = YEAR[v], T = YEAR_LIFE[v];
    return { yy, v, name: Y[0], mRate: T[0], mText: T[1], hRate: T[2], hText: T[3] };
  });
  const yearsBy = (key, rate) => years.filter(y => y[key] === rate).map(y => y.yy);
  const goodMoneyYears = yearsBy('mRate', 'good'), goodHomeYears = yearsBy('hRate', 'good');
  const carefulYears = yearsBy('mRate', 'care');

  // Месяцы: двенадцать, начиная с текущего.
  const months = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(Date.UTC(year, nowD.getUTCMonth() + i, 1)), pm = pmOf(p, dt), M = MONTH_LIFE[pm];
    return { label: `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`, pm, mRate: M[0], mText: M[1], hRate: M[2], hText: M[3] };
  });
  const monthsBy = (key, rate) => months.filter(m => m[key] === rate).map(m => m.label);

  // Дни: три ближайших месяца (с завтрашнего дня), личный день = личный месяц + число месяца.
  const base = new Date(Date.UTC(nowD.getUTCFullYear(), nowD.getUTCMonth(), nowD.getUTCDate()));
  const dayMonths = [];
  for (let k = 0; k < 3; k++) {
    const first = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + k, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const from = k === 0 ? base.getUTCDate() + 1 : 1;
    const pm = pmOf(p, first);
    const money = [], home = [], care = [];
    for (let d = from; d <= last; d++) {
      const pd = reduce9(pm + d), r = DAY_RATE[pd];
      if (r[0] === 'good') money.push(d);
      if (r[1] === 'good') home.push(d);
      if (r[0] === 'care') care.push(d);
    }
    if (from <= last) dayMonths.push({ label: `${MONTHS[first.getUTCMonth()]} ${first.getUTCFullYear()}`, from, last, money, home, care });
  }

  const best = (arr, fallback) => arr[0] || fallback;
  const sections = [
    {
      key: 'main', title: 'Главное: ваш код денег и быта',
      paras: [
        `Ваш код: число судьбы ${n} (${N.who.toLowerCase()}), знак ${z.name} — стихия ${z.el}, аркан денежной точки ${moneyPt}, ${ARC[moneyPt].name}.`,
        'Этот разбор — взгляд на деньги, повседневную жизнь и удачные периоды через вашу дату рождения: как вы зарабатываете, тратите и копите, как устраиваете дом и быт и когда события складываются легче. Это ориентир для размышления и развлечение, а не гарантия и не финансовый совет.',
      ],
      items: [
        { title: 'Ваш денежный стиль', text: `${MS[0]} ${MS[1]}` },
        { title: 'Ваш стиль быта', text: `${HS[0]}` },
        { title: 'Ближайшие удачные годы для денег', text: goodMoneyYears.length ? `${goodMoneyYears.join(', ')}: в эти годы личный год по нумерологии работает на дела и доход.` : 'В ближайшие девять лет выраженных «денежных» лет нет, зато есть годы подготовки: они дают основу для следующих.' },
        { title: 'Ближайшие удачные годы для дома и быта', text: goodHomeYears.length ? `${goodHomeYears.join(', ')}: хорошо для ремонта, переезда, порядка и семейных решений.` : 'Спокойных бытовых лет немного: выбирайте небольшие шаги.' },
        { title: 'Удачные месяцы для денег в ближайший год', text: monthsBy('mRate', 'good').join(', ') || 'Выраженных нет: хороши месяцы «ровно».' },
        { title: 'Главное правило', text: MS[3] },
      ],
    },
    {
      key: 'money', title: 'Деньги: как вы с ними обращаетесь',
      paras: [`По числу судьбы ${n}. ${N.money}`],
      items: [
        { title: 'Как вы тратите', text: MS[0] },
        { title: 'Как вы копите', text: MS[1] },
        { title: 'Где ловушка', text: MS[2] },
        { title: 'Подсказка', text: MS[3] },
        { title: `Деньги и стихия ${z.el}`, text: MONEY_ELEM[z.el] },
        { title: `Дело и заработок по знаку ${z.name}`, text: S[6] },
      ],
    },
    {
      key: 'moneymatrix', title: 'Деньги в матрице судьбы и квадрате Пифагора',
      paras: ['Матрица судьбы и психоматрица смотрят на деньги по-разному: матрица — через энергии (арканы), квадрат Пифагора — через количество цифр. Вместе они дают объёмную картину.'],
      items: [
        { title: `Точка года рождения: ${mx.C}, ${a('C').name}`, text: `То, через что вы реализуетесь материально. ${a('C').money} ${a('C').tip}` },
        { title: `Точка денег: ${moneyPt}, ${ARC[moneyPt].name}`, text: `Канал, по которому к вам приходят деньги. ${ARC[moneyPt].money} В минусе: ${ARC[moneyPt].minus}` },
        { title: `Таланты месяца рождения: ${mx.B}, ${a('B').name}`, text: `Что вы умеете, на чём можно строить доход. ${a('B').money}` },
        { title: 'Материальная стабильность по Пифагору', text: line('Материальная стабильность') },
        { title: 'Самооценка и цена труда', text: line('Самооценка') },
      ],
    },
    {
      key: 'home', title: 'Быт и повседневная жизнь',
      paras: [`${HS[0]} ${HS[1]}`],
      items: [
        { title: 'Из-за чего бывают споры', text: HS[2] },
        { title: 'Подсказка', text: HS[3] },
        { title: `Быт и стихия ${z.el}`, text: HOME_ELEM[z.el] },
        { title: 'Привычки и стабильность по Пифагору', text: line('Привычки и стабильность') },
        { title: 'Семейность по Пифагору', text: line('Семейность') },
        { title: `Зона комфорта: ${mx.E}, ${a('E').name}`, text: `Центр матрицы показывает, где вам легче всего и что наполняет силой дома. ${a('E').plus} Совет: ${a('E').tip}` },
        { title: 'Как восстанавливаться', text: N.energy },
      ],
    },
    {
      key: 'years', title: 'Удачные годы: ближайшие девять лет',
      paras: [
        'Личный год считается от вашего дня и месяца рождения и года: так получается девятилетний цикл от «начала» (1) до «завершения» (9). Для денег и быта у каждого года своя оценка: удачно, ровно или осторожно.',
        `Для денег благоприятнее: ${list(goodMoneyYears)}. Для дома и быта: ${list(goodHomeYears)}. Больше осторожности для денег: ${list(carefulYears)}.`,
      ],
      items: years.map(y => ({
        title: `${y.yy} — личный год ${y.v}, ${y.name}`,
        text: `Деньги: ${RATE[y.mRate]}. ${y.mText} Быт: ${RATE[y.hRate]}. ${y.hText} Энергия года по матрице: ${arcYear(y.yy)}, ${ARC[arcYear(y.yy)].name}.`,
      })),
    },
    {
      key: 'months', title: 'Удачные месяцы на год вперёд',
      paras: [
        `Лучше всего для денег: ${list(monthsBy('mRate', 'good'))}. Для дома и быта: ${list(monthsBy('hRate', 'good'))}. С осторожностью: ${list(monthsBy('mRate', 'care'))}.`,
        'Личный месяц — сумма личного года и номера месяца. «Осторожно» не значит «плохо»: это месяц, когда лучше проверять, считать и не торопиться.',
      ],
      items: months.map(m => ({
        title: `${m.label}: личный месяц ${m.pm}`,
        text: `Деньги: ${RATE[m.mRate]}, ${m.mText}. Быт: ${RATE[m.hRate]}, ${m.hText}.`,
      })),
    },
    {
      key: 'days', title: 'Удачные дни по числам месяца',
      paras: [
        'Личный день — сумма личного месяца и числа месяца, сведённая к одной цифре. Дни с цифрами 1, 4 и 8 удобнее для денежных дел, 2, 4, 6 и 9 — для домашних. Это не запрет, а подсказка, когда решение даётся легче.',
        ...dayMonths.map(m => `${cap(m.label)} (с ${m.from} по ${m.last} число). Для денежных дел: ${list(m.money)}. Для дома и порядка: ${list(m.home)}. Дни осторожности с деньгами (лучше проверить, а не подписывать): ${list(m.care)}.`),
      ],
      items: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => ({ title: `Личный день ${d}`, text: `${DAY_TIP[d]}. Для денег: ${RATE[DAY_RATE[d][0]]}; для быта: ${RATE[DAY_RATE[d][1]]}. Подходит для дел: ${DAY_LIFE[d]}.` })),
    },
    {
      key: 'tips', title: 'Советы',
      items: [
        { title: 'Денежный совет числа', text: MS[3] },
        { title: 'Бытовой совет числа', text: HS[3] },
        { title: 'На ближайший год', text: `Опирайтесь на ${best(monthsBy('mRate', 'good'), 'месяцы «ровно»')} для денежных решений, а на ${best(monthsBy('hRate', 'good'), 'спокойные месяцы')} — для домашних дел.` },
        { title: 'Важно', text: 'Нумерология и матрица судьбы — это способ посмотреть на себя, а не прогноз и не профессиональная консультация. Решения о деньгах, жилье и работе принимайте с учётом реальных обстоятельств и, при необходимости, советуясь со специалистом.' },
      ],
    },
  ];
  for (const s of sections) for (const it of s.items) it.text = cap(it.text);
  return { birth, num: n, sign: z.name, glyph: z.glyph, el: z.el, animal: e.name, arcanum: mx.A, arcName: ARC[mx.A].name, sections };
}
