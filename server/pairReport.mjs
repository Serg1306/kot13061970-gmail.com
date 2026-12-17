// «Полный разбор пары» (платная услуга pair_report, 99 ₽, можно без регистрации). Считается по тем же правилам, что
// бесплатный процент (site/lyubov-v-cifrah/compat.js через server/compat.mjs), и раскладывает пару по темам: портреты
// обоих в любви, где легко и где искрит, как говорить, матрица и квадраты Пифагора пары, быт и деньги, год и месяцы пары,
// удачные даты и советы. Тексты только на сервере (здесь и в server/report/*): без оплаты их не получить.
import { lvc } from './compat.mjs';
import { matrix, pythagoras } from './birthReport.mjs';
import { ARC } from './report/arcana.mjs';
import { LIFE, YEAR } from './report/numbers.mjs';
import { CELL } from './report/pythagoras.mjs';
import { ANIMAL, SIGN } from './report/signs.mjs';
import { LOVE_EL, MONTH2 } from './report/extra.mjs';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Дата рождения для разбора: настоящая дата, не раньше 1930 года и не в будущем.
export function validBirth(s) {
  const m = DATE_RE.exec(typeof s === 'string' ? s : '');
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && +m[1] >= 1930 && d.getTime() <= Date.now();
}

/* ---------- тексты ---------- */
const NUM = {
  1: ['лидер и первопроходец', 'любит решать сам и начинать новое', 'говорить прямо и коротко и признавать идеи'],
  2: ['дипломат и романтик', 'чувствует настроение и ценит нежность', 'говорить мягко и чаще спрашивать о самочувствии'],
  3: ['душа компании', 'живёт лёгкостью, юмором и вниманием', 'шутить, хвалить вслух и не превращать разговор в отчёт'],
  4: ['надёжный строитель', 'ценит порядок, планы и сдержанные обещания', 'договариваться конкретно: что, когда и кто делает'],
  5: ['искатель свободы', 'загорается новым и не терпит рутины', 'предлагать, а не требовать, и оставлять пространство'],
  6: ['хранитель дома', 'проявляет любовь заботой и ждёт того же', 'замечать заботу и благодарить за мелочи'],
  7: ['мыслитель', 'любит побыть наедине и поговорить о глубоком', 'не торопить с ответом и спрашивать «почему»'],
  8: ['стратег', 'ценит силу, результат и честность в делах', 'говорить по делу и уважать границы и время'],
  9: ['мудрый идеалист', 'много отдаёт и ищет общие высокие цели', 'говорить о мечтах и смыслах, а не только о быте'],
  11: ['вдохновитель с тонкой интуицией', 'чувствует больше, чем говорит', 'бережно относиться к предчувствиям и не высмеивать их'],
  22: ['мастер больших планов', 'строит надолго и с размахом', 'поддерживать масштаб и помогать с первыми шагами'],
};
const EL = {
  огонь: { who: 'Огонь', talk: 'говорит горячо и быстро, вспыхивает и так же быстро остывает', need: 'восхищение и движение' },
  земля: { who: 'Земля', talk: 'говорит по делу, ценит факты и сделанное, а не обещания', need: 'стабильность и понятные планы' },
  воздух: { who: 'Воздух', talk: 'любит обсуждать идеи, легко переключается с темы на тему', need: 'общение и свобода' },
  вода: { who: 'Вода', talk: 'говорит через чувства и намёки, долго помнит интонацию', need: 'эмоциональная близость и бережность' },
};
const EL_PAIR = {
  'огонь+огонь': 'Два огня: много страсти и споров. Договоритесь, что ссоры не выходят за один вечер.',
  'земля+земля': 'Две земли: надёжно, но может не хватать сюрпризов. Планируйте не только дела, но и приключения.',
  'воздух+воздух': 'Два воздуха: легко и интересно, но решения откладываются. Назначайте сроки для важного.',
  'вода+вода': 'Две воды: глубокое понимание, но обиды копятся молча. Проговаривайте чувства вслух.',
  'воздух+огонь': 'Воздух раздувает огонь: вы заряжаете друг друга идеями. Следите, чтобы азарт не сменился усталостью.',
  'вода+земля': 'Вода питает землю: тихий, надёжный союз. Не забывайте о романтике и словах любви.',
  'земля+огонь': 'Огонь торопит, земля держит: один зажигает, другой доводит до конца. Цените обе роли.',
  'вода+огонь': 'Огонь и вода: сильное притяжение и сильный пар. Остывайте до разговора, а не во время.',
  'воздух+земля': 'Воздух предлагает, земля проверяет. Работает, когда идеи одного становятся планом другого.',
  'вода+воздух': 'Воздух думает, вода чувствует. Объясняйте не только «что», но и «как мне от этого».',
};
const EAST = {
  allies: 'союзники по восточному кругу: близкие ценности, вам легко быть командой',
  friends: '«тайные друзья»: тихая поддержка, которую не всегда видно со стороны',
  same: 'один знак года: похожие привычки, но и одинаковые слабые места',
  clash: 'противоположные знаки круга: притяжение и частые споры о мелочах',
  neutral: 'нейтральное сочетание: всё решают ваши характеры и договорённости',
};
const ARC_TIP = {
  1: 'Начинайте вместе новое: курс, поездку, общий проект.', 2: 'Берегите доверие: никаких секретов в телефоне.',
  3: 'Создавайте уют: общий ужин раз в неделю без гаджетов.', 4: 'Распределите роли и не вмешивайтесь в зону другого.',
  5: 'Заведите свои семейные традиции, даже маленькие.', 6: 'Каждый день выбирайте друг друга: говорите, за что цените.',
  7: 'Путешествуйте: дорога сближает вас сильнее всего.', 8: 'Договаривайтесь честно, особенно о деньгах.',
  9: 'Уважайте тишину друг друга: молчание у вас не ссора.', 10: 'Не бойтесь перемен: они работают на вас.',
  11: 'Уступайте по очереди: сила пары в том, чтобы не бороться.', 12: 'Смотрите на спор глазами партнёра, прежде чем отвечать.',
  13: 'Отпускайте старые обиды: ваш союз про новую главу.', 14: 'Держите спокойный ритм и не копите напряжение.',
  15: 'Говорите о ревности сразу, пока она маленькая.', 16: 'Стройте фундамент: общие правила важнее эмоций.',
  17: 'Мечтайте вслух и делайте шаг к общей мечте каждый месяц.', 18: 'Будьте открытыми: недосказанность у вас превращается в тревогу.',
  19: 'Зовите друзей: радость у вас умножается в компании.', 20: 'Познакомьтесь с семьями: корни важны для вашей пары.',
  21: 'Цените то, что есть: вам хорошо вместе почти везде.', 22: 'Оставляйте место спонтанности: сюрпризы держат вашу искру.',
};
const PART_GOOD = {
  num: 'Числа судьбы сходятся: у вас похожий ритм жизни, вы редко тянете в разные стороны.',
  zod: 'Знаки и стихии дружат: темпераменты совпадают, легко понять настроение друг друга.',
  east: 'Восточный круг на вашей стороне: общие ценности и взгляд на семью.',
  arc: 'Аркан пары сильный: у союза есть ясный смысл, ради которого хочется стараться.',
};
// Если даже слабая сторона пары высокая, «искрить» будет мягко.
const PART_MILD = {
  num: 'Числа судьбы почти не спорят, но темп у вас всё же разный: не торопите друг друга с решениями.',
  zod: 'Стихии в целом дружат, но в усталости реагируете по-разному. Договоритесь о паузе, когда устали оба.',
  east: 'По восточному кругу мелкие разногласия возможны в быту: решайте их сразу, не копите.',
  arc: 'Аркан пары хороший, но и ему нужна забота: не принимайте лёгкость отношений как должное.',
};
const PART_SPARK = {
  num: 'Числа судьбы разные: один спешит, другой взвешивает. Договоритесь о темпе важных решений.',
  zod: 'Стихии спорят: реакции разные, и мелочь может задеть. Делайте паузу, прежде чем отвечать.',
  arc: 'Аркан пары требует работы: отношения будут учить вас терпению и честности.',
};

/* ---------- расчёт ---------- */
export const digitSum = n => String(n).split('').reduce((a, c) => a + +c, 0);
export const reduce9 = n => { while (n > 9) n = digitSum(n); return n; };
export const famOf = n => reduce9(n === 11 ? 2 : n === 22 ? 4 : n);
export function eastRelation(a, b) {
  const d = Math.abs(a.i - b.i);
  if (d === 6) return 'clash';
  if (a.i === b.i) return 'same';
  if (a.i % 4 === b.i % 4) return 'allies';
  if ((a.i + b.i) % 12 === 1) return 'friends';
  return 'neutral';
}
export const arc22 = n => { while (n > 22) n = n > 99 ? digitSum(n) : n - 22; return n || 22; };
export const personalYear = (p, year) => reduce9(digitSum(`${p.d}${p.m}${year}`));
export const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const cap = t => t[0].toUpperCase() + t.slice(1);
// Квадраты Пифагора рядом: у кого какой качества больше и как это сочетается в паре.
function pythPair(c1, c2) {
  return Array.from({ length: 9 }, (_, k) => k + 1).map(i => {
    const [name] = CELL[i], x = c1[i], y = c2[i];
    const how = x === 0 && y === 0 ? 'у обоих этой цифры нет — это общая зона роста: развивайте её вместе и не ждите от партнёра того, чего нет и у вас'
      : Math.abs(x - y) >= 2 ? `сильнее ${x > y ? 'у вас' : 'у партнёра'}: в этом ${x > y ? 'вы' : 'партнёр'} ведёт, а другой учится — хорошее дополнение, если не давить`
      : x === y ? 'поровну: здесь вы похожи и понимаете друг друга с полуслова'
      : `чуть больше ${x > y ? 'у вас' : 'у партнёра'}: разница небольшая и скорее помогает`;
    return { title: `${name}: у вас ${x}, у партнёра ${y}`, text: `${cap(how)}.` };
  });
}
const fmt = d => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });

// Удачные даты: число дня (сумма цифр даты) совпадает с числом судьбы одного из вас или с числом пары.
function luckyDates(n1, n2, from = Date.now(), days = 45, max = 5) {
  const pairNum = reduce9(famOf(n1) + famOf(n2));
  const want = new Map([[famOf(n1), 'ваше число дня'], [famOf(n2), 'число дня партнёра'], [pairNum, 'число вашей пары']]);
  const out = [];
  const start = new Date(from); start.setUTCHours(0, 0, 0, 0);
  for (let i = 1; i <= days && out.length < max; i++) {
    const d = new Date(start.getTime() + i * 864e5);
    const day = reduce9(digitSum(`${d.getUTCDate()}${d.getUTCMonth() + 1}${d.getUTCFullYear()}`));
    if (want.has(day)) out.push({ date: d.toISOString().slice(0, 10), title: fmt(d), why: `${want.get(day)} (${day})` });
  }
  return { pairNum, dates: out };
}

export function pairReport(a, b, now = Date.now()) {
  const L = lvc();
  const pa = L.parse(a), pb = L.parse(b);
  const n1 = L.lifePath(pa), n2 = L.lifePath(pb), z1 = L.zodiac(pa), z2 = L.zodiac(pb), e1 = L.eastern(pa), e2 = L.eastern(pb);
  const c = L.compat(a, b);
  const sorted = [...c.parts].sort((x, y) => y.v - x.v);
  const elKey = [z1.el, z2.el].sort().join('+');
  const rel = eastRelation(e1, e2);
  const lucky = luckyDates(n1, n2, now);
  const you = NUM[n1], them = NUM[n2];
  const eastLine = { title: 'Восточный круг', text: `${e1.name} и ${e2.name} — ${EAST[rel]}.` };
  const spark = p => p.v >= 80 ? PART_MILD[p.key] : p.key === 'east' ? eastLine.text : PART_SPARK[p.key];
  const weak = sorted.slice(-2).reverse();
  const eastGood = rel === 'allies' || rel === 'friends';
  // матрица пары: точки обеих матриц складываются
  const m1 = matrix(pa), m2 = matrix(pb);
  const pm = k => arc22(m1[k] + m2[k]);
  const center = pm('E'), meet = pm('A'), money = arc22(arc22(m1.C + m1.H) + arc22(m2.C + m2.H)), love = arc22(arc22(m1.D + m1.H) + arc22(m2.D + m2.H)), aim = arc22(center + pm('personal'));
  const an = k => `${k}, ${ARC[k].name}`;
  const py1 = pythagoras(pa), py2 = pythagoras(pb);
  const N1 = LIFE[n1], N2 = LIFE[n2], S1 = SIGN[z1.name], S2 = SIGN[z2.name], LE1 = LOVE_EL[z1.el], LE2 = LOVE_EL[z2.el];
  const nowD = new Date(now), year = nowD.getUTCFullYear();
  const pairYear = yy => reduce9(personalYear(pa, yy) + personalYear(pb, yy));
  const yearItem = yy => { const v = pairYear(yy), Y = YEAR[v]; return { title: `${yy}: год пары ${v}, ${Y[0]}`, text: `${Y[1]} Для пары. ${Y[2]} ${Y[4]} Лично у вас — ${YEAR[personalYear(pa, yy)][0]}, у партнёра — ${YEAR[personalYear(pb, yy)][0]}.` }; };
  const months = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(Date.UTC(year, nowD.getUTCMonth() + i, 1));
    const v = reduce9(pairYear(dt.getUTCFullYear()) + dt.getUTCMonth() + 1), M2 = MONTH2[v];
    return { title: `${cap(MONTHS[dt.getUTCMonth()])} ${dt.getUTCFullYear()}: месяц пары ${v}`, text: `${M2[0]}. ${M2[1]}` };
  });
  const portrait = (who, n, N, z, S, LE, e) => ({
    paras: [`${who === 'you' ? 'Вы' : 'Партнёр'}: число судьбы ${n} (${N.who.toLowerCase()}), ${z.name} — стихия ${z.el}, восточный год ${e.name}.`, N.love, S[5]],
    items: [
      { title: 'Сильные стороны', text: `${cap(N.strengths.join(', '))}.` },
      { title: 'Ловушки', text: `${cap(N.shadow.join(', '))}.` },
      { title: 'Язык любви', text: LE[0] },
      { title: 'Идеальное свидание', text: LE[1] },
      { title: 'Как покорить', text: LE[2] },
      { title: 'Что разрушает отношения', text: LE[3] },
      { title: 'По восточному году', text: ANIMAL[e.name][1] },
    ],
  });
  const sections = [
    {
      key: 'main', title: 'Главное о паре',
      paras: [
        `Совместимость ${c.total}%: ${L.verdictOf(c.total).toLowerCase()}. Код пары: числа судьбы ${n1} и ${n2}, ${z1.name} и ${z2.name} (${z1.el} и ${z2.el}), ${e1.name} и ${e2.name}, аркан пары ${an(c.pairArcanum)}, центр матрицы пары ${an(center)}.`,
        ARC[center].plus,
      ],
      items: [
        { title: 'Чем пара сильна', text: `${PART_GOOD[sorted[0].key]} ${EL_PAIR[elKey]}` },
        { title: 'Ловушка пары', text: ARC[center].minus },
        { title: 'Любовь в паре', text: ARC[center].love },
        { title: 'Задача пары', text: ARC[aim].purpose },
      ],
    },
    {
      key: 'systems', title: 'Четыре системы',
      items: c.parts.map(p => ({ title: `${p.t}: ${p.v}%`, text: p.why })),
    },
    {
      key: 'easy', title: 'Где вам легко',
      items: [
        ...sorted.slice(0, 2).filter(p => p.v >= 70).map(p => ({ title: p.t, text: PART_GOOD[p.key] })),
        { title: 'Стихии', text: EL_PAIR[elKey] },
        ...(eastGood ? [eastLine] : []),
      ],
    },
    {
      key: 'spark', title: 'Где будет искрить',
      items: [
        ...weak.map(p => ({ title: p.t, text: spark(p) })),
        ...(eastGood || weak.some(p => p.key === 'east') ? [] : [eastLine]),
      ],
    },
    { key: 'you', title: `Вы в любви: число ${n1}, ${z1.name}`, ...portrait('you', n1, N1, z1, S1, LE1, e1) },
    { key: 'partner', title: `Партнёр в любви: число ${n2}, ${z2.name}`, ...portrait('partner', n2, N2, z2, S2, LE2, e2) },
    {
      key: 'talk', title: 'Как говорить друг с другом',
      items: [
        { title: `Вы: число ${n1}, ${z1.name}`, text: `Число ${n1} — ${you[0]}: ${you[1]}. Стихия ${EL[z1.el].who}: ${EL[z1.el].talk}. Вам важны ${EL[z1.el].need}.` },
        { title: `Партнёр: число ${n2}, ${z2.name}`, text: `Число ${n2} — ${them[0]}: ${them[1]}. Стихия ${EL[z2.el].who}: ${EL[z2.el].talk}. Партнёру важны ${EL[z2.el].need}.` },
        { title: 'Подсказка вам', text: `С партнёром лучше ${them[2]}.` },
        { title: 'Подсказка партнёру', text: `С вами лучше ${you[2]}.` },
      ],
    },
    {
      key: 'stars', title: `Знаки и восточный год: ${z1.name} и ${z2.name}, ${e1.name} и ${e2.name}`,
      paras: [S1[2], S2[2], EL_PAIR[elKey]],
      items: [
        { title: `Вы: ${z1.glyph} ${z1.name}`, text: `${cap(S1[3].join(', '))}; слабые места — ${S1[4].join(', ')}.` },
        { title: `Партнёр: ${z2.glyph} ${z2.name}`, text: `${cap(S2[3].join(', '))}; слабые места — ${S2[4].join(', ')}.` },
        { title: `Год ${e1.name}`, text: ANIMAL[e1.name][0] },
        { title: `Год ${e2.name}`, text: ANIMAL[e2.name][0] },
        eastLine,
      ],
    },
    {
      key: 'matrix', title: 'Матрица судьбы пары',
      paras: ['Матрица пары складывается из двух личных матриц: каждая точка — сумма ваших точек, сведённая к аркану от 1 до 22. Она показывает, ради чего вы встретились и где у союза сила.'],
      items: [
        { title: `Центр пары: ${an(center)}`, text: ARC[center].plus },
        { title: `Энергия знакомства: ${an(meet)}`, text: ARC[meet].love },
        { title: `Любовь пары: ${an(love)}`, text: ARC[love].love },
        { title: `Деньги пары: ${an(money)}`, text: ARC[money].money },
        { title: `Предназначение пары: ${an(aim)}`, text: ARC[aim].purpose },
        { title: 'Совет матрицы', text: ARC[center].tip },
      ],
    },
    {
      key: 'pyth', title: 'Квадраты Пифагора рядом',
      paras: [`Квадрат Пифагора показывает, сколько в человеке каждой из девяти энергий. Ваши рабочие числа: ${py1.work.join(', ')}; у партнёра: ${py2.work.join(', ')}. Там, где у одного много, а у другого мало, вы дополняете друг друга.`],
      items: pythPair(py1.counts, py2.counts),
    },
    {
      key: 'home', title: 'Быт и деньги',
      paras: [`Вы. ${N1.money}`, `Партнёр. ${N2.money}`],
      items: [
        { title: `Деньги пары по матрице: ${an(money)}`, text: ARC[money].money },
        { title: 'Кто за что отвечает', text: n1 === n2 ? 'У вас одно число судьбы: подходы к делам похожи, поэтому договоритесь о ролях заранее, иначе оба будете тянуть одно и то же.' : `Вы — ${N1.who.toLowerCase()}, партнёр — ${N2.who.toLowerCase()}. Отдайте каждому ту часть быта и денег, где его сильные стороны: ${N1.strengths[0]} у вас и ${N2.strengths[0]} у партнёра.` },
        { title: 'Работа вам', text: N1.work },
        { title: 'Работа партнёру', text: N2.work },
        { title: 'Как восстанавливаться вместе', text: `Вам: ${N1.energy} Партнёру: ${N2.energy}` },
      ],
    },
    {
      key: 'year', title: 'Год пары',
      paras: ['Год пары — сумма ваших личных годов. Он подсказывает, на что у союза есть силы прямо сейчас.'],
      items: [yearItem(year), yearItem(year + 1)],
    },
    { key: 'months', title: 'Месяцы пары на год вперёд', items: months },
    {
      key: 'dates', title: 'Удачные даты для свидания',
      text: `Число вашей пары — ${lucky.pairNum}. Хорошие дни — когда сумма цифр даты сводится к числу одного из вас или пары.`,
      items: lucky.dates.map(d => ({ title: d.title, text: d.why, date: d.date })),
    },
    {
      key: 'tips', title: 'Советы для пары',
      items: [
        { title: `Аркан пары ${c.pairArcanum}, ${c.arc[0]}`, text: `${c.arc[1]} ${ARC_TIP[c.pairArcanum]}` },
        { title: 'О разногласиях', text: spark(sorted.at(-1)) },
        { title: 'Вам', text: N1.tip },
        { title: 'Партнёру', text: N2.tip },
        { title: 'Главное', text: 'Проценты показывают, где вам легко, а где придётся договариваться. Решают всё равно разговор и внимание друг к другу.' },
      ],
    },
  ];
  return {
    a, b, total: c.total,
    you: { num: n1, sign: z1.name, glyph: z1.glyph, el: z1.el, animal: e1.name },
    partner: { num: n2, sign: z2.name, glyph: z2.glyph, el: z2.el, animal: e2.name },
    sections,
  };
}
