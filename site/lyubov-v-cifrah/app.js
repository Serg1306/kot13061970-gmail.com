/* Скрипт главной и кабинета (вынесен из index.html, чтобы браузер его кэшировал). Словарь EN — здесь же. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('lvc.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('lvc.' + k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem('lvc.' + k); } catch {} }
  };
  // Языки сайта: русский — исходный, английский — словарь EN ниже, остальные словари лежат в i18n/<код>.json и грузятся при выборе.
  const LANGS = { ru: 'Русский', en: 'English', kk: 'Қазақша', uz: 'Oʻzbekcha', de: 'Deutsch', es: 'Español', fr: 'Français' };
  const LOCALES = { ru: 'ru-RU', en: 'en-GB', kk: 'kk-KZ', uz: 'uz-UZ', de: 'de-DE', es: 'es-ES', fr: 'fr-FR' };
  // первый визит: язык браузера, если он есть среди наших, иначе русский
  const browserLang = () => (navigator.languages || [navigator.language || '']).map(x => String(x).slice(0, 2).toLowerCase()).find(x => LANGS[x]) || 'ru';
  let LANG = LANGS[store.get('lang')] ? store.get('lang') : browserLang();
  // названия городов латиницей (как в английском) для языков на латинице
  const latin = () => !['ru', 'kk'].includes(LANG);
  // Живой режим: сайт работает с сервером (server/server.mjs). Без сервера — демо-режим, всё хранится в браузере.
  // OFFLINE: сайт открыт с сервера, но сервер не ответил. Тогда никаких анкет-примеров, только «Нет соединения».
  let OFFLINE = false;
  function showOffline(flash) {
    OFFLINE = true; $('#offline').hidden = false;
    if (flash) { $('#offline').animate?.([{ transform: 'translateX(-50%) scale(1.04)' }, { transform: 'translateX(-50%)' }], { duration: 260 }); }
  }
  async function retryConnection() {
    const b = $('#offlineRetry'); b.disabled = true;
    const ok = await fetch('/api/config', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.ok && /json/.test(r.headers.get('content-type') || '') && r.json()).then(c => c?.live).catch(() => false);
    if (ok) return location.reload();
    b.disabled = false; toast(tr('Всё ещё нет соединения. Попробуйте чуть позже.'));
  }
  const LIVE = { on: false, config: {}, me: null, call: async () => true, settings: async () => {}, pushOn() {}, pushOff() {}, signal() {}, sendText() {}, sendVoice() {} };
  const loc = () => LOCALES[LANG];
  // app.js может загрузиться и после события load (его подгружает boot.js), тогда выполняем сразу
  const onLoad = fn => document.readyState === 'complete' ? fn() : addEventListener('load', fn, { once: true });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- расчёты по дате ---------- */
  // «#7» вместо даты — человек скрыл возраст: сервер прислал только знак (индекс), даты у браузера нет.
  const parse = s => { if (s[0] === '#') return { zi: +s.slice(1) }; const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
  const digitSum = n => String(n).split('').reduce((a, c) => a + +c, 0);
  function lifePath({ y, m, d }) {
    let n = digitSum(`${d}${m}${y}`);
    while (n > 9 && n !== 11 && n !== 22) n = digitSum(n);
    return n;
  }
  const SIGNS = [
    ['Козерог', 'земля', '♑', 1, 19], ['Водолей', 'воздух', '♒', 2, 18], ['Рыбы', 'вода', '♓', 3, 20],
    ['Овен', 'огонь', '♈', 4, 19], ['Телец', 'земля', '♉', 5, 20], ['Близнецы', 'воздух', '♊', 6, 20],
    ['Рак', 'вода', '♋', 7, 22], ['Лев', 'огонь', '♌', 8, 22], ['Дева', 'земля', '♍', 9, 22],
    ['Весы', 'воздух', '♎', 10, 22], ['Скорпион', 'вода', '♏', 11, 21], ['Стрелец', 'огонь', '♐', 12, 21]
  ];
  // индекс знака по кругу: Козерог=0 … Стрелец=11
  function zodiac({ m, d, zi }) {
    let i = zi ?? m - 1;
    if (zi === undefined && d > SIGNS[m - 1][4]) i = m % 12;
    return { i, name: SIGNS[i][0], el: SIGNS[i][1], glyph: SIGNS[i][2] };
  }
  const ANIMALS = ['Крыса', 'Бык', 'Тигр', 'Кролик', 'Дракон', 'Змея', 'Лошадь', 'Коза', 'Обезьяна', 'Петух', 'Собака', 'Свинья'];
  // упрощение: восточный Новый год считаем 5 февраля
  function eastern({ y, m, d }) {
    const yy = (m < 2 || (m === 2 && d < 5)) ? y - 1 : y;
    const i = ((yy - 1900) % 12 + 12) % 12;
    return { i, name: ANIMALS[i] };
  }
  const arcanum = ({ d }) => d > 22 ? d - 22 : d;
  const ARCANA = {
    1: ['Маг', 'Пара инициатив: вместе легко начинать новое.', 80], 2: ['Жрица', 'Глубокое понимание без слов, важно доверие.', 82],
    3: ['Императрица', 'Тепло, забота, желание строить дом.', 92], 4: ['Император', 'Надёжная пара с ясными ролями и планами.', 78],
    5: ['Иерофант', 'Общие ценности и традиции, союз «на века».', 85], 6: ['Влюблённые', 'Сильное притяжение и выбор друг друга каждый день.', 96],
    7: ['Колесница', 'Пара в движении: путешествия, цели, азарт.', 80], 8: ['Справедливость', 'Честность и равноправие, нужно договариваться.', 72],
    9: ['Отшельник', 'Тихий союз двух глубоких людей.', 65], 10: ['Колесо фортуны', 'Яркие перемены, судьбоносная встреча.', 84],
    11: ['Сила', 'Страсть и сильные характеры, важно уступать.', 76], 12: ['Повешенный', 'Отношения учат терпению и смене взгляда.', 55],
    13: ['Перемены', 'Встреча, после которой многое меняется.', 62], 14: ['Умеренность', 'Гармония и спокойный ритм.', 90],
    15: ['Дьявол', 'Очень сильное влечение, следите за ревностью.', 68], 16: ['Башня', 'Бурный старт, нужно строить фундамент.', 50],
    17: ['Звезда', 'Вдохновляете друг друга, общие мечты.', 93], 18: ['Луна', 'Романтика и интуиция, нужна открытость.', 64],
    19: ['Солнце', 'Радость, лёгкость, много общих друзей.', 98], 20: ['Суд', 'Связь с семьёй и прошлым, второй шанс.', 74],
    21: ['Мир', 'Цельная пара, вам хорошо где угодно вместе.', 95], 22: ['Шут', 'Свобода и спонтанность, без рутины.', 70]
  };

  function scoreNumerology(a, b) {
    const fam = n => (n === 11 ? 2 : n === 22 ? 4 : n);
    const x = fam(a), y = fam(b);
    const g = n => [1, 5, 7].includes(n) ? 0 : [2, 4, 8].includes(n) ? 1 : 2;
    if (a === b) return [88, `Одинаковое число ${a}: вы смотрите на мир похоже.`];
    if (g(x) === g(y)) return [94, `Числа ${a} и ${b} из одной семьи, ритм жизни совпадает.`];
    const friendly = { 0: 2, 1: 2, 2: 1 }; // 1-5-7 ↔ 3-6-9, 2-4-8 ↔ 3-6-9
    if (friendly[g(x)] === g(y) || friendly[g(y)] === g(x)) return [72, `Числа ${a} и ${b} дополняют друг друга.`];
    return [52, `Числа ${a} и ${b} разные по темпу, нужно больше разговаривать.`];
  }
  function scoreZodiac(a, b) {
    const diff = Math.abs(a.i - b.i);
    if (a.i === b.i) return [80, `Оба ${a.name}: хорошо понимаете друг друга, но можете скучать.`];
    if (diff === 6) return [78, `${a.name} и ${b.name} напротив друг друга: притяжение противоположностей.`];
    if (a.el === b.el) return [92, `Одна стихия (${a.el}): общий темперамент.`];
    const pair = new Set([a.el, b.el]);
    if ((pair.has('огонь') && pair.has('воздух')) || (pair.has('земля') && pair.has('вода')))
      return [86, `${cap(a.el)} и ${b.el} усиливают друг друга.`];
    return [54, `${cap(a.el)} и ${b.el}: разный темперамент, интересно, но непросто.`];
  }
  function scoreEastern(a, b) {
    const d = Math.abs(a.i - b.i);
    if (d === 6) return [35, `${a.name} и ${b.name} стоят напротив в круге: частые споры.`];
    if (a.i % 4 === b.i % 4 && a.i !== b.i) return [95, `${a.name} и ${b.name} в одном треугольнике союзников.`];
    if (a.i === b.i) return [75, `Оба ${a.name}: похожие привычки.`];
    if ((a.i + b.i) % 12 === 1) return [88, `${a.name} и ${b.name}: тайные друзья по восточному кругу.`];
    return [64, `${a.name} и ${b.name}: нейтральное сочетание.`];
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);

  function compat(s1, s2) {
    const p1 = parse(s1), p2 = parse(s2);
    const n = scoreNumerology(lifePath(p1), lifePath(p2));
    const z = scoreZodiac(zodiac(p1), zodiac(p2));
    const e = scoreEastern(eastern(p1), eastern(p2));
    let pa = arcanum(p1) + arcanum(p2); if (pa > 22) pa -= 22;
    const ar = ARCANA[pa];
    const parts = [
      { key: 'num', t: 'Число судьбы', w: .30, v: n[0], why: n[1], c: 'var(--rose)' },
      { key: 'zod', t: 'Знак и стихия', w: .25, v: z[0], why: z[1], c: 'var(--sun)' },
      { key: 'east', t: 'Восточный год', w: .25, v: e[0], why: e[1], c: 'var(--sea)' },
      { key: 'arc', t: 'Аркан пары', w: .20, v: ar[2], why: `${pa}, ${ar[0]}: ${ar[1]}`, c: 'var(--plum)' }
    ];
    const total = Math.round(parts.reduce((a, p) => a + p.v * p.w, 0));
    return { total, parts, pairArcanum: pa, arc: ar };
  }
  const verdictOf = t => t >= 85 ? 'Редкое совпадение, пишите первыми' : t >= 72 ? 'Хорошая пара, есть о чём поговорить' : t >= 60 ? 'Можно попробовать' : 'Разные ритмы, но всё решает встреча';
  function ageOf(s) {
    const p = parse(s), now = new Date();
    if (p.zi !== undefined) return Infinity; // возраст скрыт: 18+ сервер уже проверил, а в окошки по возрасту такая анкета проходит через p.hideAge
    let a = now.getFullYear() - p.y;
    if (now.getMonth() + 1 < p.m || (now.getMonth() + 1 === p.m && now.getDate() < p.d)) a--;
    return a;
  }
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && +s.slice(0, 4) > 1900;

  /* ---------- кольцо в герое ---------- */
  const R = 84, C = 2 * Math.PI * R;
  function drawRing(res) {
    const svg = $('#ring');
    if (!svg.childElementCount) {
      svg.innerHTML = `<circle class="track" cx="100" cy="100" r="${R}" stroke-width="14"/>` +
        res.parts.map((p, i) => `<circle class="arc" data-i="${i}" cx="100" cy="100" r="${R}" stroke-width="14" stroke="${p.c}"/>`).join('');
    }
    // каждая система получает свой сектор кольца, заполненный по её оценке
    let offset = 0; const gap = 4;
    res.parts.forEach((p, i) => {
      const seg = C * p.w, len = Math.max(0, seg * p.v / 100 - gap);
      const arc = svg.querySelector(`[data-i="${i}"]`);
      arc.setAttribute('stroke-dasharray', `${len} ${C}`);
      arc.style.strokeDashoffset = -offset;
      offset += seg;
    });
    animateNumber($('#pct'), res.total);
    $('#venn').style.setProperty('--k', (res.total / 100).toFixed(3));
    $('#verdict').textContent = verdictOf(res.total);
    $('#legend').innerHTML = res.parts.map(p => `<li><span><span class="sw" style="background:${p.c}"></span>${p.t}</span><b>${p.v}</b></li>`).join('');
  }
  function animateNumber(el, to) {
    const from = parseInt(el.textContent) || 0, t0 = performance.now(), dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700;
    const step = now => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1;
      el.innerHTML = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))) + '<small>%</small>';
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Цели Яндекс Метрики (работают, только если посетитель разрешил Метрику в окне cookie).
  let metrikaGoalId = 0;
  // Цели Метрики. До загрузки счётчика (он ждёт согласия на cookie и /api/config) цели копятся и уходят после init.
  // signup, calc_done, pay_click, invite_share, cta_click (открыто окно регистрации), report_click (покупка разбора),
  // pair_share (поделиться разбором пары), pair_match («Кто в вашем городе совпадает»).
  const goalQueue = [];
  const goal = name => { try { if (metrikaGoalId && window.ym) window.ym(metrikaGoalId, 'reachGoal', name); else if (goalQueue.length < 20) goalQueue.push(name); } catch {} };
  let calcGoalSent = false;
  function updateHero() {
    const a = $('#d1').value, b = $('#d2').value;
    if (valid(a) && valid(b)) drawRing(compat(a, b));
    renderCarousel();
    renderCities();
    renderLive();
  }
  // Цель «расчёт» — когда посетитель сам ввёл обе даты (подстановка из ссылки не считается).
  const onDateInput = () => {
    if (!store.get('user') && valid($('#d1').value) && ageOf($('#d1').value) >= 18) store.set('guestBirth', $('#d1').value);
    updateHero();
    if (!calcGoalSent && valid($('#d1').value) && valid($('#d2').value)) { calcGoalSent = true; goal('calc_done'); }
  };
  $('#d1').addEventListener('input', onDateInput);
  $('#d2').addEventListener('input', onDateInput);

  /* ---------- демо-анкеты ---------- */
  // Города мира для подсказок при вводе: «название по-русски|по-английски|страна|country».
  const WORLD = 'Москва|Moscow|Россия|Russia;Санкт-Петербург|Saint Petersburg|Россия|Russia;Новосибирск|Novosibirsk|Россия|Russia;Екатеринбург|Yekaterinburg|Россия|Russia;Казань|Kazan|Россия|Russia;Нижний Новгород|Nizhny Novgorod|Россия|Russia;Челябинск|Chelyabinsk|Россия|Russia;Красноярск|Krasnoyarsk|Россия|Russia;Самара|Samara|Россия|Russia;Уфа|Ufa|Россия|Russia;Ростов-на-Дону|Rostov-on-Don|Россия|Russia;Омск|Omsk|Россия|Russia;Краснодар|Krasnodar|Россия|Russia;Воронеж|Voronezh|Россия|Russia;Пермь|Perm|Россия|Russia;Волгоград|Volgograd|Россия|Russia;Саратов|Saratov|Россия|Russia;Тюмень|Tyumen|Россия|Russia;Тольятти|Tolyatti|Россия|Russia;Ижевск|Izhevsk|Россия|Russia;Барнаул|Barnaul|Россия|Russia;Ульяновск|Ulyanovsk|Россия|Russia;Иркутск|Irkutsk|Россия|Russia;Хабаровск|Khabarovsk|Россия|Russia;Ярославль|Yaroslavl|Россия|Russia;Владивосток|Vladivostok|Россия|Russia;Махачкала|Makhachkala|Россия|Russia;Томск|Tomsk|Россия|Russia;Оренбург|Orenburg|Россия|Russia;Кемерово|Kemerovo|Россия|Russia;Рязань|Ryazan|Россия|Russia;Астрахань|Astrakhan|Россия|Russia;Пенза|Penza|Россия|Russia;Липецк|Lipetsk|Россия|Russia;Калининград|Kaliningrad|Россия|Russia;Тула|Tula|Россия|Russia;Курск|Kursk|Россия|Russia;Сочи|Sochi|Россия|Russia;Ставрополь|Stavropol|Россия|Russia;Тверь|Tver|Россия|Russia;Белгород|Belgorod|Россия|Russia;Архангельск|Arkhangelsk|Россия|Russia;Владимир|Vladimir|Россия|Russia;Мурманск|Murmansk|Россия|Russia;Якутск|Yakutsk|Россия|Russia;Сургут|Surgut|Россия|Russia;Смоленск|Smolensk|Россия|Russia;Калуга|Kaluga|Россия|Russia;Чебоксары|Cheboksary|Россия|Russia;Петрозаводск|Petrozavodsk|Россия|Russia;Севастополь|Sevastopol|Россия|Russia;Симферополь|Simferopol|Россия|Russia;Минск|Minsk|Беларусь|Belarus;Гомель|Gomel|Беларусь|Belarus;Брест|Brest|Беларусь|Belarus;Киев|Kyiv|Украина|Ukraine;Харьков|Kharkiv|Украина|Ukraine;Одесса|Odesa|Украина|Ukraine;Днепр|Dnipro|Украина|Ukraine;Львов|Lviv|Украина|Ukraine;Алматы|Almaty|Казахстан|Kazakhstan;Астана|Astana|Казахстан|Kazakhstan;Шымкент|Shymkent|Казахстан|Kazakhstan;Караганда|Karaganda|Казахстан|Kazakhstan;Ташкент|Tashkent|Узбекистан|Uzbekistan;Самарканд|Samarkand|Узбекистан|Uzbekistan;Бишкек|Bishkek|Киргизия|Kyrgyzstan;Душанбе|Dushanbe|Таджикистан|Tajikistan;Ашхабад|Ashgabat|Туркменистан|Turkmenistan;Баку|Baku|Азербайджан|Azerbaijan;Ереван|Yerevan|Армения|Armenia;Тбилиси|Tbilisi|Грузия|Georgia;Батуми|Batumi|Грузия|Georgia;Кишинёв|Chișinău|Молдова|Moldova;Рига|Riga|Латвия|Latvia;Вильнюс|Vilnius|Литва|Lithuania;Таллин|Tallinn|Эстония|Estonia;Варшава|Warsaw|Польша|Poland;Краков|Kraków|Польша|Poland;Прага|Prague|Чехия|Czechia;Братислава|Bratislava|Словакия|Slovakia;Будапешт|Budapest|Венгрия|Hungary;Вена|Vienna|Австрия|Austria;Берлин|Berlin|Германия|Germany;Мюнхен|Munich|Германия|Germany;Гамбург|Hamburg|Германия|Germany;Франкфурт-на-Майне|Frankfurt|Германия|Germany;Цюрих|Zurich|Швейцария|Switzerland;Женева|Geneva|Швейцария|Switzerland;Париж|Paris|Франция|France;Ницца|Nice|Франция|France;Лион|Lyon|Франция|France;Брюссель|Brussels|Бельгия|Belgium;Амстердам|Amsterdam|Нидерланды|Netherlands;Лондон|London|Великобритания|United Kingdom;Манчестер|Manchester|Великобритания|United Kingdom;Эдинбург|Edinburgh|Великобритания|United Kingdom;Дублин|Dublin|Ирландия|Ireland;Мадрид|Madrid|Испания|Spain;Барселона|Barcelona|Испания|Spain;Валенсия|Valencia|Испания|Spain;Лиссабон|Lisbon|Португалия|Portugal;Рим|Rome|Италия|Italy;Милан|Milan|Италия|Italy;Венеция|Venice|Италия|Italy;Неаполь|Naples|Италия|Italy;Афины|Athens|Греция|Greece;Белград|Belgrade|Сербия|Serbia;София|Sofia|Болгария|Bulgaria;Бухарест|Bucharest|Румыния|Romania;Копенгаген|Copenhagen|Дания|Denmark;Стокгольм|Stockholm|Швеция|Sweden;Осло|Oslo|Норвегия|Norway;Хельсинки|Helsinki|Финляндия|Finland;Стамбул|Istanbul|Турция|Turkey;Анталья|Antalya|Турция|Turkey;Анкара|Ankara|Турция|Turkey;Тель-Авив|Tel Aviv|Израиль|Israel;Иерусалим|Jerusalem|Израиль|Israel;Дубай|Dubai|ОАЭ|UAE;Абу-Даби|Abu Dhabi|ОАЭ|UAE;Доха|Doha|Катар|Qatar;Эр-Рияд|Riyadh|Саудовская Аравия|Saudi Arabia;Тегеран|Tehran|Иран|Iran;Каир|Cairo|Египет|Egypt;Касабланка|Casablanca|Марокко|Morocco;Лагос|Lagos|Нигерия|Nigeria;Найроби|Nairobi|Кения|Kenya;Кейптаун|Cape Town|ЮАР|South Africa;Йоханнесбург|Johannesburg|ЮАР|South Africa;Дели|Delhi|Индия|India;Мумбаи|Mumbai|Индия|India;Бангалор|Bangalore|Индия|India;Гоа|Goa|Индия|India;Пекин|Beijing|Китай|China;Шанхай|Shanghai|Китай|China;Гуанчжоу|Guangzhou|Китай|China;Шэньчжэнь|Shenzhen|Китай|China;Гонконг|Hong Kong|Китай|China;Тайбэй|Taipei|Тайвань|Taiwan;Токио|Tokyo|Япония|Japan;Осака|Osaka|Япония|Japan;Сеул|Seoul|Южная Корея|South Korea;Пусан|Busan|Южная Корея|South Korea;Улан-Батор|Ulaanbaatar|Монголия|Mongolia;Бангкок|Bangkok|Таиланд|Thailand;Пхукет|Phuket|Таиланд|Thailand;Паттайя|Pattaya|Таиланд|Thailand;Ханой|Hanoi|Вьетнам|Vietnam;Хошимин|Ho Chi Minh City|Вьетнам|Vietnam;Нячанг|Nha Trang|Вьетнам|Vietnam;Сингапур|Singapore|Сингапур|Singapore;Куала-Лумпур|Kuala Lumpur|Малайзия|Malaysia;Джакарта|Jakarta|Индонезия|Indonesia;Бали|Bali|Индонезия|Indonesia;Манила|Manila|Филиппины|Philippines;Сидней|Sydney|Австралия|Australia;Мельбурн|Melbourne|Австралия|Australia;Окленд|Auckland|Новая Зеландия|New Zealand;Нью-Йорк|New York|США|USA;Лос-Анджелес|Los Angeles|США|USA;Сан-Франциско|San Francisco|США|USA;Чикаго|Chicago|США|USA;Майами|Miami|США|USA;Бостон|Boston|США|USA;Сиэтл|Seattle|США|USA;Лас-Вегас|Las Vegas|США|USA;Вашингтон|Washington|США|USA;Торонто|Toronto|Канада|Canada;Ванкувер|Vancouver|Канада|Canada;Монреаль|Montreal|Канада|Canada;Мехико|Mexico City|Мексика|Mexico;Канкун|Cancún|Мексика|Mexico;Гавана|Havana|Куба|Cuba;Богота|Bogotá|Колумбия|Colombia;Лима|Lima|Перу|Peru;Сантьяго|Santiago|Чили|Chile;Буэнос-Айрес|Buenos Aires|Аргентина|Argentina;Сан-Паулу|São Paulo|Бразилия|Brazil;Рио-де-Жанейро|Rio de Janeiro|Бразилия|Brazil'.split(';').map(x => { const [ru, en, cru, cen] = x.split('|'); return { ru, en, cru, cen }; });
  // Демо-анкеты: российские города чаще, остальные — по всему миру
  const CITIES = ['Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань', 'Нижний Новгород', 'Краснодар', 'Самара', 'Ростов-на-Дону', 'Воронеж', 'Минск', 'Алматы', 'Ташкент', 'Тбилиси', 'Ереван', 'Берлин', 'Париж', 'Лондон', 'Нью-Йорк', 'Дубай', 'Стамбул', 'Прага', 'Барселона', 'Рим'];
  // Свои города, которые люди вписали сами, сохраняются и попадают в подсказки и фильтры.
  const customCities = () => store.get('customCities', []);
  // Приводит введённый город к единому написанию: «moscow» и «Москва» — один и тот же город.
  function normalizeCity(raw) {
    const v = raw.trim().replace(/\s+/g, ' ');
    if (!v) return '';
    const low = v.toLowerCase();
    const known = WORLD.find(c => c.ru.toLowerCase() === low || c.en.toLowerCase() === low) || customCities().find(c => c.toLowerCase() === low);
    if (known) return known.ru || known;
    return v[0].toLocaleUpperCase() + v.slice(1);
  }
  function rememberCity(city) {
    if (WORLD.some(c => c.ru === city)) return;
    const list = customCities(); if (!list.includes(city)) { list.push(city); store.set('customCities', list); }
    fillCityLists();
  }
  // Название города на языке сайта; свои города показываются так, как их вписали.
  const cityName = c => (latin() && (WORLD.find(w => w.ru === c) || {}).en) || c;
  const NAMES = {
    f: ['Анна', 'Мария', 'Екатерина', 'Ольга', 'Дарья', 'Алина', 'Виктория', 'Полина', 'Ксения', 'Наталья', 'Ирина', 'Елена', 'Светлана', 'Юлия', 'Вера', 'Софья', 'Татьяна', 'Марина', 'Алёна', 'Людмила'],
    m: ['Алексей', 'Дмитрий', 'Иван', 'Сергей', 'Андрей', 'Михаил', 'Никита', 'Артём', 'Павел', 'Максим', 'Илья', 'Роман', 'Олег', 'Владимир', 'Егор', 'Константин', 'Николай', 'Тимур', 'Глеб', 'Виктор']
  };
  const ABOUT = ['Люблю горы и утренний кофе', 'Читаю, бегаю, готовлю по выходным', 'Ищу человека для долгих прогулок', 'Работаю в IT, по вечерам играю на гитаре', 'Путешествую при любой возможности', 'Врач, люблю театр и тишину', 'Танцую сальсу, ищу партнёра не только по танцам', 'Собака, дача, старое кино', 'Фотографирую города и людей', 'Учусь рисовать акварелью', 'Хочу семью и уютный дом', 'Велосипед, книги, настолки'];
  const SCENES = ['sea-1', 'sea-2', 'mountains-1', 'mountains-2', 'city-1', 'city-2', 'forest-1', 'forest-2', 'cafe-1', 'cafe-2', 'balloons-1', 'balloons-2', 'flowers-1', 'flowers-2', 'books-1', 'books-2'];
  const VIDEOS = ['sea', 'snow', 'balloon', 'fire'];
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
  // Подробности анкеты, как в Мамбе. Списки должны совпадать с server/options.mjs.
  const GOALS = { rel: 'Серьёзные отношения', family: 'Создать семью', friends: 'Дружба', talk: 'Общение', flirt: 'Флирт и свидания' };
  const KIDS = { no: 'Детей нет', have: 'Есть дети', want: 'Хочу детей' };
  const SMOKE = { no: 'Не курю', some: 'Курю иногда', yes: 'Курю' };
  // поля анкеты «как на Mamba»: ключ совпадает с колонкой на сервере (CHOICES в server/options.mjs)
  const CHOICES = {
    marital: { label: 'Семейное положение', o: { single: 'Не в отношениях', divorced: 'В разводе', widowed: 'Вдовец / вдова', complicated: 'Всё сложно' } },
    body: { label: 'Телосложение', o: { slim: 'Стройное телосложение', athletic: 'Спортивное телосложение', average: 'Обычное телосложение', curvy: 'Несколько лишних кг', large: 'Крупное телосложение' } },
    drink: { label: 'Алкоголь', o: { no: 'Не пью', social: 'Пью в компании', yes: 'Пью' } },
    edu: { label: 'Образование', o: { school: 'Среднее образование', college: 'Среднее специальное', incomplete: 'Неоконченное высшее', higher: 'Высшее образование', degree: 'Учёная степень' } },
    home: { label: 'Проживание', o: { own: 'Своё жильё', rent: 'Снимаю жильё', parents: 'Живу с родителями', shared: 'Живу с соседями' } },
    income: { label: 'Материальное положение', o: { irregular: 'Непостоянный доход', small: 'Небольшой стабильный доход', middle: 'Средний доход', high: 'Высокий доход' } },
  };
  // Теги анкеты на карточке поиска: цель, дети, курение, алкоголь
  const tagsOf = p => [p.goal && GOALS[p.goal], p.kids && KIDS[p.kids], p.smoke && SMOKE[p.smoke], p.drink && CHOICES.drink.o[p.drink]].filter(Boolean);
  const SPOKEN = { ru: 'Русский', en: 'Английский', uk: 'Украинский', kk: 'Казахский', uz: 'Узбекский', de: 'Немецкий', es: 'Испанский', fr: 'Французский', it: 'Итальянский', tr: 'Турецкий', zh: 'Китайский', ar: 'Арабский', pt: 'Португальский', pl: 'Польский' };
  const MAX_LANGS = 5;
  const INTERESTS = ['Путешествия', 'Спорт', 'Йога', 'Бег', 'Велосипед', 'Горы', 'Море', 'Природа', 'Кино', 'Сериалы', 'Музыка', 'Концерты',
    'Театр', 'Книги', 'Кулинария', 'Кофе', 'Рестораны', 'Фотография', 'Рисование', 'Танцы', 'Игры', 'Психология',
    'Астрология', 'Нумерология', 'Животные', 'Автомобили', 'Бизнес', 'IT'];
  const MAX_INTERESTS = 8;
  const PEOPLE = (() => {
    const r = rng(1306), list = [];
    for (let i = 0; i < 160; i++) {
      const g = i % 2 ? 'm' : 'f';
      const y = 1966 + Math.floor(r() * 40), m = 1 + Math.floor(r() * 12), d = 1 + Math.floor(r() * 28);
      list.push({
        id: 'p' + i, g, name: NAMES[g][Math.floor(r() * 20)],
        birth: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        city: CITIES[Math.floor(r() * (r() < .35 ? 2 : r() < .55 ? 10 : CITIES.length))],
        about: ABOUT[Math.floor(r() * ABOUT.length)],
        verified: r() < .6, likesYou: r()
      });
    }
    // фото и видео: главное фото — аватарка по кругу (avatar-f-1…19, avatar-m-1…11), 2–6 сюжетных снимков, у части анкет короткое видео
    list.forEach((p, i) => {
      const q = rng(7000 + i), scenes = [...SCENES].sort(() => q() - .5);
      const media = [{ type: 'photo', src: `media/avatar-${p.g}-${1 + (i >> 1) % (p.g === 'f' ? 19 : 11)}.jpg` }];
      scenes.slice(0, 2 + Math.floor(q() * 5)).forEach(n => media.push({ type: 'photo', src: `media/${n}.jpg` }));
      if (q() < .45) {
        const v = VIDEOS[Math.floor(q() * VIDEOS.length)];
        media.splice(1 + Math.floor(q() * (media.length - 1)), 0, { type: 'video', src: `media/video-${v}.mp4`, poster: `media/video-${v}.jpg` });
      }
      p.media = media;
      const k = rng(9000 + i), keys = o => Object.keys(o);
      p.goal = keys(GOALS)[Math.floor(k() * 4)];
      p.interests = [...INTERESTS].sort(() => k() - .5).slice(0, 3 + Math.floor(k() * 4));
      p.height = p.g === 'f' ? 155 + Math.floor(k() * 26) : 168 + Math.floor(k() * 28);
      p.kids = k() < .8 ? keys(KIDS)[Math.floor(k() * 3)] : null;
      p.smoke = k() < .8 ? keys(SMOKE)[Math.floor(k() * 3)] : null;
      for (const [f, { o }] of Object.entries(CHOICES)) p[f] = k() < .7 ? keys(o)[Math.floor(k() * keys(o).length)] : null;
      p.langs = ['ru', ...(k() < .5 ? [['en', 'de', 'es', 'fr', 'it', 'tr'][Math.floor(k() * 6)]] : [])];
      p.online = k() < .3;
    });
    return list;
  })();
  // подробности анкеты одной строкой меток; общие с вами интересы выделены
  function detailsHtml(p, mine) {
    const meI = new Set(mine?.interests || []);
    const facts = [p.goal && GOALS[p.goal], p.height && `${p.height} см`, p.kids && KIDS[p.kids], p.smoke && SMOKE[p.smoke],
      ...Object.entries(CHOICES).map(([f, { o }]) => o[p[f]]), ...(p.langs || []).map(l => SPOKEN[l])].filter(Boolean);
    const ints = p.interests || [];
    if (!facts.length && !ints.length && !p.job) return '';
    return `<div class="details-chips">${p.job ? `<span class="chip" data-raw>${esc(p.job)}</span>` : ''}${facts.map(t => `<span class="chip">${t}</span>`).join('')}${ints.map(t => `<span class="chip${meI.has(t) ? ' common' : ''}">${t}</span>`).join('')}</div>`;
  }
  const commonInterests = (p, u) => (p.interests || []).filter(t => (u?.interests || []).includes(t));
  const onlineDot = p => p.online ? '<span class="online-dot" title="В сети" aria-label="В сети"></span>' : '';
  const ageTxt = p => p.hideAge ? '' : `, ${ageOf(p.birth)}`;
  const EL_COLOR = { 'огонь': '#8e1b43', 'воздух': '#4b3a78', 'вода': '#1e3a5f', 'земля': '#6b4423' };
  const avatar = (p, big, photo) => photo
    ? `<img class="ava${big ? ' big' : ''}" src="${photo}" alt="">`
    : `<div class="ava${big ? ' big' : ''}" style="background:${EL_COLOR[zodiac(parse(p.birth)).el]}" aria-hidden="true">${esc(p.name[0])}</div>`;
  const ICON_CAM = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2 4.3 3.5H2.5A1.5 1.5 0 0 0 1 5v7.5A1.5 1.5 0 0 0 2.5 14h11a1.5 1.5 0 0 0 1.5-1.5V5a1.5 1.5 0 0 0-1.5-1.5h-1.8L10.5 2zM8 5.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/></svg>';
  const ICON_PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>';

  /* ---------- регистрация ---------- */
  const opt = (list, all) => (all ? `<option value="">Любой</option>` : '') + list.map(c => `<option>${c}</option>`).join('');
  function fillCityLists() {
    // подсказки в поле «Город»: весь мир на языке сайта плюс свои города
    $('#cityList').innerHTML = WORLD.map(c => `<option value="${latin() ? c.en : c.ru}">${latin() ? c.cen : c.cru}</option>`).join('') +
      customCities().map(c => `<option value="${esc(c)}"></option>`).join('');
    const u = store.get('user'), cur = $('#fCityF').value;
    const inFilter = [...new Set([...CITIES, ...customCities(), ...(u ? [u.city] : [])])];
    $('#fCityF').innerHTML = `<option value="">Весь мир</option>` + inFilter.map(c => `<option value="${esc(c)}">${esc(cityName(c))}</option>`).join('');
    $('#fCityF').value = inFilter.includes(cur) ? cur : '';
  }
  fillCityLists();

  function factsOf(birth) {
    const p = parse(birth), z = zodiac(p), e = eastern(p);
    return { life: lifePath(p), z, e, arc: arcanum(p) };
  }
  $('#fBirth').addEventListener('input', () => {
    const v = $('#fBirth').value, box = $('#preview');
    if (!valid(v)) { box.classList.remove('show'); return; }
    const f = factsOf(v);
    box.innerHTML = `<div><span>Число судьбы</span><b>${f.life}</b></div><div><span>Знак</span><b>${f.z.glyph} ${f.z.name}</b></div><div><span>Восточный год</span><b>${f.e.name}</b></div><div><span>Аркан</span><b>${f.arc}, ${ARCANA[f.arc][0]}</b></div>`;
    box.classList.add('show');
    markStep(2);
  });
  $('#fName').addEventListener('input', () => markStep(1));
  $('#fAbout').addEventListener('input', () => markStep(3));
  function markStep(n) { [...$('#steps').children].forEach((li, i) => li.classList.toggle('on', i <= n)); }

  // «Ищу» по умолчанию — противоположный пол, пока человек сам не выбрал другое (вход через VK ID или Яндекс ID подставляет пол).
  let seekTouched = false;
  document.querySelectorAll('[name=s]').forEach(r => r.addEventListener('change', () => { seekTouched = true; }));
  function seekOpposite() {
    if (seekTouched) return;
    const g = document.querySelector('[name=g]:checked')?.value; if (!g) return;
    const r = $(g === 'm' ? '#sF' : '#sM'); if (r) r.checked = true;
  }
  document.querySelectorAll('[name=g]').forEach(r => r.addEventListener('change', seekOpposite));

  /* Короткая анкета (24.12.2026, просьба владельца: 48 из 131 вошли, но анкету не заполнили).
     Имя, пол и дата, которые передал VK ID или Яндекс ID, не спрашиваем заново — одна строка с «Изменить».
     Сверху — настоящие люди с сайта, подходящие по дате. Введённое хранится только в браузере (lvc.regDraft):
     подсказка VK на сервере живёт час, вернувшийся позже раньше видел пустые поля. */
  let regHint = null, regSent = {};
  const regGoal = name => { if (!regSent[name]) { regSent[name] = 1; goal(name); } };
  /* Сначала анкета, потом вход (24.12.2026, решение владельца: по журналу сервера две трети нажавших вход через VK ID или
     Яндекс ID на сайт не возвращались). Гость заполняет анкету, видит подходящих людей и только потом выбирает, как войти.
     До входа данные лежат в браузере человека (lvc.regDraft, 7 дней), на сервер уходят после входа и трёх согласий.
     preStage: form — анкета, save — «осталось сохранить». Вход для тех, у кого анкета есть, — прежний (loginMode). */
  let preStage = 'form', preMail = false;
  const guestReg = () => LIVE.on && !LIVE.authed && !loginMode && !editing && location.hash !== '#admin-login' && Boolean(LIVE.config?.emailLogin || LIVE.config?.codeLogin || LIVE.config?.oauth?.length);
  const regOn = () => !editing && (browsing() || guestReg());
  const pick = n => document.querySelector(`[name=${n}]:checked`)?.value || '';
  function saveDraft() {
    if (!regOn()) return;
    const pre = guestReg(), ok = pre && preStage === 'save' && ['#fConsent', '#fPublic'].every(i => $(i).checked);
    store.set('regDraft', { t: Date.now(), ready: pre && preStage === 'save', ok, name: $('#fName').value.trim(), birth: $('#fBirth').value, g: pick('g'), gp: Boolean(pick('g')), seek: seekTouched ? pick('s') : '', city: $('#fCity').value.trim(), known: Boolean(regHint) });
  }
  function fillDraft(hint) {
    let d = store.get('regDraft') || {}; const h = hint || {};
    if (!d.t || Date.now() - d.t > 7 * 864e5) { store.del('regDraft'); d = {}; }
    const name = d.name || h.name || '', birth = valid(d.birth || '') ? d.birth : valid(h.birth || '') ? h.birth : '', g = (d.gp || d.known || d.g === 'm' ? d.g : '') || h.g || ''; // до v92 «девушка» стояла заранее: такой черновик пол не подтверждает
    if (name) $('#fName').value = name;
    if (birth) { $('#fBirth').value = birth; $('#fBirth').dispatchEvent(new Event('input')); }
    if (g) { const x = $(g === 'm' ? '#gM' : '#gF'); if (x) x.checked = true; seekOpposite(); }
    if (d.seek) { const x = document.querySelector(`[name=s][value="${d.seek === 'm' || d.seek === 'f' ? d.seek : 'a'}"]`); if (x) { x.checked = true; seekTouched = true; } }
    if (d.city) $('#fCity').value = d.city;
    // строкой показываем только данные самого человека: из VK ID, Яндекс ID или то, что он уже вписал
    regHint = ((h.name && valid(h.birth || '') && h.g) || d.known) && name && birth && ageOf(birth) >= 18 && g ? { name, birth, g } : null;
    if (regHint) {
      saveDraft();
      // Анкета уже была готова и согласия даны до входа: не теряем эту отметку, иначе sendDraft() не сохранит её сам
      // (так было до v92 у всех, кому VK ID отдал имя, пол и дату: форма открывалась второй раз).
      if (d.ready) store.set('regDraft', { ...store.get('regDraft'), ready: true, ok: Boolean(d.ok) });
    }
  }
  function renderReg() {
    const pre = guestReg(), save = pre && preStage === 'save', on = regOn();
    const k = on && (save ? { name: $('#fName').value.trim(), birth: $('#fBirth').value, g: pick('g') } : pre ? null : regHint);
    const form = $('#regForm');
    // Первый экран, как у Мамбы (29.12.2026): только «Я мужчина» / «Я девушка», остальное — после выбора.
    form.classList.toggle('who', on && !pick('g'));
    form.classList.toggle('pre-form', pre && !save); form.classList.toggle('pre-save', save);
    if (pre) {
      form.classList.toggle('need-auth', save);
      $('#authStep').hidden = !save || !preMail;
      $('#preMail').hidden = !save || preMail || !(LIVE.config?.emailLogin || LIVE.config?.codeLogin);
      $('#regTitle').textContent = save ? 'Остался один шаг' : newTitle();
      const b = $('#regForm button[type=submit]');
      b.hidden = save && !preMail;
      if (!save) b.textContent = 'Показать мои совпадения';
    } else {
      $('#preMail').hidden = true; $('#regForm button[type=submit]').hidden = false;
      if (LIVE.on && !LIVE.authed && !editing) { form.classList.add('need-auth'); $('#authStep').hidden = false; }
    }
    form.classList.toggle('pre-mail', save && preMail);
    // ссылка между анкетой и входом: у гостя — внизу окна
    const sw = LIVE.on && !LIVE.authed && !editing && location.hash !== '#admin-login';
    $('#loginSwitch').hidden = !sw;
    if (sw) { $('#loginQ').textContent = loginMode ? 'Ещё нет анкеты?' : 'Уже есть анкета?'; $('#loginLink').textContent = loginMode ? 'Зарегистрироваться' : 'Войти'; }
    $('#regForm').classList.toggle('known', Boolean(k));
    $('#regKnown').hidden = !k;
    if (k) {
      $('#regKnownName').textContent = `${k.name}, ${ageOf(k.birth)}`;
      $('#regKnownRest').textContent = ` · ${k.birth.split('-').reverse().join('.')} · ${tr(k.g === 'm' ? 'мужчина' : 'девушка')}`;
    }
    const box = $('#regPeople'), top = on ? regPeople() : [];
    box.hidden = top.length < 2;
    if (!box.hidden) box.innerHTML = `<h3>${top[0].pct !== null ? 'Вам подходят' : 'Уже на сайте'}</h3>
      <div class="pr-faces">${top.map(({ p, pct }) => `<span class="pr-face"><img src="${esc(p.media[0].src)}" alt="">${pct !== null ? `<b data-raw>${pct}%</b>` : ''}<small data-raw>${esc(p.name)}${ageTxt(p)}</small></span>`).join('')}</div>`;
  }
  // Только анкеты с живым именем и фото, 18+, того пола, кого ищет человек; близкий возраст и свой город — выше.
  function regPeople() {
    // пока гость крутит колёсики, проценты не считаем: каждый расчёт — запрос к серверу
    const b = $('#fBirth').value, own = valid(b) && ageOf(b) >= 18 && !(guestReg() && preStage === 'form'), seek = pick('s'), city = normalizeCity($('#fCity').value);
    const base = PEOPLE.filter(p => visible(p) && p.hasPhoto && !p.media[0]?.noFace && goodName(p.name) && ageOf(p.birth) >= 18 && (seek === 'a' || p.g === seek));
    const near = own ? base.filter(p => Math.abs(ageOf(p.birth) - ageOf(b)) <= 12) : base;
    return (near.length >= 4 ? near : base).map(p => ({ p, pct: own ? pctOf(b, p) : null }))
      .sort((x, y) => ((y.pct ?? 0) + (y.p.city === city ? 6 : 0)) - ((x.pct ?? 0) + (x.p.city === city ? 6 : 0))).slice(0, 4).sort((x, y) => (y.pct ?? 0) - (x.pct ?? 0));
  }
  $('#regWho').addEventListener('click', e => {
    const g = e.target.closest('[data-who]')?.dataset.who; if (!g) return;
    const r = $(g === 'm' ? '#gM' : '#gF'); r.checked = true; $('#err').textContent = '';
    r.dispatchEvent(new Event('change', { bubbles: true }));
    $('#join').scrollTop = 0; $('#regTitle').focus({ preventScroll: true });
  });
  $('#regKnownEdit').addEventListener('click', () => {
    if (guestReg()) { preStage = 'form'; preMail = false; $('#err').textContent = ''; saveDraft(); renderReg(); return $('#fName').focus(); }
    regHint = null; saveDraft(); renderReg(); $('#fName').focus(); });
  $('#regForm').addEventListener('change', e => {
    e.target.closest('.check')?.classList.remove('need');
    if (!regOn()) return;
    regGoal(guestReg() ? 'pre_fill' : 'reg_fill'); saveDraft(); renderReg();
  });
  // Не отмечено согласие: показываем, какая именно галочка нужна, а не только текст внизу.
  function needCheck(id, msg) {
    $('#err').textContent = msg;
    const l = $(id).closest('.check'); l.classList.add('need');
    l.scrollIntoView({ block: 'center' }); $(id).focus({ preventScroll: true });
  }

  const NEED = [['#fConsent', 'Чтобы создать анкету, нужно согласие на обработку персональных данных.'], ['#fPublic', 'Без разрешения показывать анкету другие пользователи не смогут её увидеть.']];
  // Второй шаг: без трёх галочек не входим — после входа анкета сохраняется сама.
  function preReady() {
    const miss = NEED.find(([id]) => !$(id).checked);
    if (miss) { needCheck(...miss); return false; }
    $('#err').textContent = ''; saveDraft(); return true;
  }
  $('#oauthBox').addEventListener('click', e => {
    if (!guestReg()) return;
    const a = e.target.closest('a.oauth-btn'), m = e.target.closest('#preMail');
    if (!a && !m) return;
    if (!preReady()) return e.preventDefault();
    if (a) return goal('pre_login');
    preMail = true; LIVE.authUi(); $('#fEmail').focus();
  });
  // Вернулся со страницы VK ID или Яндекс ID кнопкой «Назад»: напоминаем, что можно войти по почте.
  addEventListener('pageshow', e => { if (e.persisted && guestReg() && preStage === 'save' && document.body.classList.contains('join-open')) $('#err').textContent = 'Можно войти по почте: пришлём код, VK и Яндекс не нужны.'; });
  // Вошёл с готовой анкетой: сохраняем её сразу, второй раз ничего не спрашиваем.
  async function sendDraft() {
    const d = store.get('regDraft'), city = d && normalizeCity(d.city || '');
    if (!d?.ready || !d.ok || !d.name || !valid(d.birth || '') || ageOf(d.birth) < 18 || !d.g || !city) return false;
    rememberCity(city);
    await LIVE.register({ name: d.name, birth: d.birth, city, about: '', g: d.g, seek: pick('s') });
    return Boolean(store.get('user'));
  }

  let loginMode = false;
  /* Анализ сайта, п. 4 (03.12.2026): регистрация — один экран без шагов «Далее»: имя, я/ищу, дата рождения
     (подставлена из калькулятора), город (определён по часовому поясу) и согласия. «О себе», рост, дети и прочее —
     потом, в анкете: каждое лишнее поле и каждый лишний шаг теряют часть людей. Код шагов оставлен выключенным. */
  var wStep = 1;
  const wizardOn = () => false;
  function showStep(n) {
    wStep = n;
    const f = $('#regForm'), on = wizardOn();
    f.classList.toggle('wizard', on); f.dataset.step = n;
    document.querySelectorAll('#regForm .wstep').forEach(x => x.classList.toggle('cur', !on || +x.dataset.step === n));
    $('#wizNum').textContent = n;
    $('#wizBack').hidden = !on || n === 1;
    const sub = $('#regForm button[type=submit]');
    if (on && n < 3) sub.textContent = 'Далее';
    else if (!loginMode) sub.textContent = store.get('user') ? 'Сохранить анкету' : 'Показать мои совпадения';
    markStep(on ? [0, 1, 2, 4][n] : 4);
    if (LIVE.on && !LIVE.authed) LIVE.authUi();
  }
  $('#wizBack').addEventListener('click', () => { $('#err').textContent = ''; showStep(Math.max(1, wStep - 1)); });
  function stepError(n, msg, field) { $('#err').textContent = msg; if (wizardOn()) showStep(n); $(field)?.focus(); }
  $('#regForm').addEventListener('submit', e => {
    e.preventDefault();
    if (OFFLINE) return showOffline(true);
    if (guestReg() && preStage === 'form') {
      const n = $('#fName').value.trim(), b = $('#fBirth').value;
      if (!n) return stepError(1, 'Введите имя, чтобы другие знали, как к вам обращаться.', '#fName');
      if (!valid(b)) return stepError(1, 'Укажите дату рождения: по ней считается совместимость.', '#fBirth');
      if (ageOf(b) < 18) return stepError(1, 'Регистрация доступна с 18 лет.', '#fBirth');
      if (!normalizeCity($('#fCity').value)) return stepError(1, 'Укажите город: выберите из подсказок или впишите свой.', '#fCity');
      $('#err').textContent = '';
      preStage = 'save'; preMail = false; regGoal('pre_ready');
      store.set('guestBirth', b); saveDraft(); LIVE.authUi();
      $('#join').scrollTop = 0; $('#regTitle').scrollIntoView({ block: 'center' }); return $('#regTitle').focus({ preventScroll: true });
    }
    if (guestReg() && !preReady()) return;
    if (LIVE.on && !LIVE.authed) return LIVE.authFirst();
    if (LIVE.on && loginMode) return LIVE.login();
    if (wizardOn() && wStep < 3) {
      if (wStep === 1) {
        if (!$('#fName').value.trim()) return stepError(1, 'Введите имя, чтобы другие знали, как к вам обращаться.', '#fName');
        if (!normalizeCity($('#fCity').value)) return stepError(1, 'Укажите город: выберите из подсказок или впишите свой.', '#fCity');
      } else {
        const b = $('#fBirth').value;
        if (!valid(b)) return stepError(2, 'Укажите дату рождения: по ней считается совместимость.', '#fBirth');
        if (ageOf(b) < 18) return stepError(2, 'Регистрация доступна с 18 лет.', '#fBirth');
      }
      $('#err').textContent = '';
      showStep(wStep + 1);
      $(`#regForm .wstep[data-step="${wStep}"] input:not([type=radio]):not([type=checkbox])`)?.focus();
      return;
    }
    if (regOn()) regGoal('reg_try');
    const name = $('#fName').value.trim(), birth = $('#fBirth').value;
    const err = $('#err');
    if (!name) return stepError(1, 'Введите имя, чтобы другие знали, как к вам обращаться.', '#fName');
    if (!valid(birth)) return stepError(2, 'Укажите дату рождения: по ней считается совместимость.', '#fBirth');
    if (ageOf(birth) < 18) return stepError(2, 'Регистрация доступна с 18 лет.', '#fBirth');
    if (!pick('g') || !pick('s')) return stepError(1, 'Укажите, кто вы и кого ищете.', '#gM');
    const city = normalizeCity($('#fCity').value);
    if (!city) return stepError(1, 'Укажите город: выберите из подсказок или впишите свой.', '#fCity');
    if (!editing && !$('#fConsent').checked) return needCheck('#fConsent', 'Чтобы создать анкету, нужно согласие на обработку персональных данных.');
    if (!editing && !$('#fPublic').checked) return needCheck('#fPublic', 'Без разрешения показывать анкету другие пользователи не смогут её увидеть.');
    err.textContent = '';
    rememberCity(city);
    const user = {
      name, birth, city, about: $('#fAbout').value.trim(),
      g: document.querySelector('[name=g]:checked').value, seek: document.querySelector('[name=s]:checked').value,
      // подробности заполняются при правке анкеты, при регистрации их нет
      ...(editing ? readDetails() : {})
    };
    if (LIVE.on) return LIVE.register(user);
    // демо-режим: анкета остаётся в браузере, на сайт уходит только отметка о новой регистрации
    if (!editing && !store.get('user') && /^https?:$/.test(location.protocol))
      fetch('/api/signup', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ src: store.get('src'), city, g: user.g }) }).catch(() => {});
    store.set('user', user);
    afterRegister(user);
  });
  function afterRegister(user) {
    if (editing) { setEditing(false); enterApp('me'); toast('Анкета сохранена.'); return; }
    if (store.get('wantAlert') && LIVE.on) { store.del('wantAlert'); LIVE.settings({ matchAlert: true }); setTimeout(() => toast('Подписка включена: напишем на почту, когда появится человек с совместимостью от 85%.'), 1500); }
    const a = ageOf(user.birth);
    setAgeWindow(a);
    fillCityLists();
    // лента сразу по своему городу, если там есть анкеты, иначе — весь мир
    $('#fCityF').value = PEOPLE.some(p => p.city === user.city) ? user.city : '';
    // как в приложениях знакомств: новичок сразу видит колоду анкет
    enterApp('likes');
  }

  /* ---------- приложение ---------- */
  let tab = 'feed';
  const likes = new Set(store.get('likes', []));
  const favs = new Set(store.get('favs', []));
  const passes = new Set(store.get('passes', []));
  const matches = new Set(store.get('matches', []));
  const save = () => { store.set('likes', [...likes]); store.set('passes', [...passes]); store.set('matches', [...matches]); };

  function enterApp(v) {
    if (OFFLINE) return showOffline(true);
    const u = store.get('user');
    if (!u) return;
    document.body.classList.add('in-app');
    if (!store.get('ageTouched') && valid(u.birth)) setAgeWindow(ageOf(u.birth));
    closeJoin();
    setEditing(false);
    setNav();
    seedDemo();
    renderMe();
    renderPhotos();
    renderWallet();
    setView(v || view);
    window.scrollTo(0, 0);
  }
  function renderMe() {
    const u = store.get('user'), f = factsOf(u.birth);
    $('#me').innerHTML = `${avatar(u, true, myPhotos[0]?.src)}
      <div><h2 style="font-size:1.8rem">${esc(u.name)}, ${ageOf(u.birth)}</h2>
        <div class="facts">${LIVE.on && LIVE.me?.hidden ? '<span class="chip">Анкета скрыта</span>' : ''}<span class="chip">${esc(u.city)}</span>${verifyState().status === 'approved' ? '<span class="chip verified-mark">✓ фото проверено</span>' : ''}<span class="chip">${f.z.glyph} ${f.z.name}</span><span class="chip">Число ${f.life}</span><span class="chip">${f.e.name}</span><span class="chip">Аркан ${f.arc}, ${ARCANA[f.arc][0]}</span></div>${detailsHtml(u)}</div>
      <button class="btn" id="editBtn" type="button">Изменить анкету</button>`;
    $('#editBtn').onclick = startEdit;
    $('#sideMe').innerHTML = `${avatar(u, false, myPhotos[0]?.src)}<span><b>${esc(u.name)}</b><span>${isVip() ? 'VIP, ' : ''}моя страница</span></span>`;
  }

  /* ---------- VIP, монеты, подарки и оплата через Т-Кассу ---------- */
  // Цены должны совпадать с CATALOG в server/tkassa.mjs: сумму к оплате задаёт сервер.
  const SHOP = {
    vip_3d: { title: 'VIP на 3 дня', price: 199, vipDays: 3 },
    vip_1m: { title: 'VIP на 30 дней', price: 599, vipDays: 30, hit: true },
    vip_3m: { title: 'VIP на 90 дней', price: 1290, vipDays: 90 },
    coins_30: { title: '30 монет', price: 29, coins: 30 },
    boost_1d: { title: 'Поднять анкету на сутки', price: 49, boostDays: 1 },
    coins_100: { title: '100 монет', price: 99, coins: 100 },
    coins_550: { title: '550 монет', price: 449, coins: 550, hit: true },
    coins_1200: { title: '1200 монет', price: 890, coins: 1200 },
    birth_report: { title: 'Разбор по дате рождения', price: 99, birthReport: true },
    life_report: { title: 'Деньги, быт и удачные периоды', price: 99, lifeReport: true },
    pair_report: { title: 'Полный разбор пары', price: 99, pairReport: true },
    friend_report: { title: 'Разбор совместимости друзей', price: 99, friendReport: true },
    friend_full_report: { title: 'Полный разбор друзей: дружба и работа', price: 199, friendReport: true },
    // Подарочные сертификаты (17.12.2026): покупаются без входа, код и открытка /podarok/<код> — на почту.
    gift_report: { title: 'Подарочный сертификат на разбор', price: 99, gift: true },
    gift_report_full: { title: 'Подарочный сертификат на любой разбор', price: 199, gift: true },
    gift_vip: { title: 'VIP на 30 дней в подарок', price: 599, gift: true }
  };
  // Разборы на двоих (пара и друзья): даты обоих — в store reportPair, на сервер уходят как pair: { a, b }.
  const twoDates = key => !!(SHOP[key]?.pairReport || SHOP[key]?.friendReport);
  const isReportKey = key => !!(SHOP[key]?.birthReport || SHOP[key]?.lifeReport || twoDates(key));
  const FRIEND_KIND = { friend: 'Дружба', friend_full: 'Дружба и работа' };
  const VIP_PERKS = ['Видно, кто вас лайкнул', 'Видно гостей анкеты', 'Симпатии без лимита', 'Режим невидимки', 'Можно скрыть возраст', 'Значок VIP в анкете'];
  const FREE_LIKES = 30, BOOST_COST = 50, DAY = 86400000;
  const GIFTS = [['rose', '🌹', 'Роза', 10], ['coffee', '☕', 'Кофе', 15], ['heart', '💝', 'Сердце', 20], ['bear', '🧸', 'Мишка', 40], ['star', '⭐', 'Звезда', 50]];
  // Покупки хранятся в этом браузере; в боевой версии их хранит сервер после уведомления Т-Кассы.
  const wallet = () => ({ coins: 0, vipUntil: 0, boostUntil: 0, invisible: false, hideAge: false, paid: [], ...store.get('wallet', {}) });
  const saveWallet = w => store.set('wallet', w);
  const isVip = () => wallet().vipUntil > Date.now() || Boolean(wallet().full);
  const rub = n => `${n.toLocaleString(loc())}\u00a0₽`;
  const dateRu = t => new Date(t).toLocaleDateString(loc(), { day: 'numeric', month: 'long' });
  const today = () => new Date().toISOString().slice(0, 10);
  const likesUsed = () => { const l = store.get('likesToday', {}); return l.d === today() ? l.n : 0; };
  const sentGifts = store.get('gifts', {});

  function renderWallet() {
    const w = wallet(), vip = isVip(), boosted = w.boostUntil > Date.now();
    $('#wallet').innerHTML = `
      ${w.full ? `<span class="plan-state">Полный доступ: все функции бесплатно</span>` : vip ? `<span class="vip-badge">VIP</span><span class="plan-state">VIP до ${dateRu(w.vipUntil)}</span>` : `<span class="plan-state">Бесплатный тариф</span>`}
      <span class="plan-state">Монеты: <b>${w.coins}</b></span>
      <button class="btn rose" type="button" data-shop="vip">${vip ? 'Продлить VIP' : 'Подключить VIP'}</button>
      <button class="btn" type="button" data-shop="coins">Купить монеты</button>
      ${boosted ? `<span class="chip">Анкета поднята до ${new Date(w.boostUntil).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}</span>`
        : `<button class="btn" type="button" data-boost>Поднять анкету за ${BOOST_COST} монет</button>`}`;
    renderInvite();
  }
  // Приглашения друзей (только живой режим): своя ссылка ?ref=<id>, бонус 7 дней VIP обоим, когда друг добавит фото.
  const inviteUrl = () => (LIVE.on && LIVE.me?.id ? `${location.origin}/?ref=${LIVE.me.id}` : pageUrl());
  function renderInvite() {
    const box = $('#inviteBox'); if (!box) return;
    box.hidden = !(LIVE.on && LIVE.me?.id);
    if (box.hidden) return;
    const r = LIVE.ref || { invited: 0, rewarded: 0 };
    box.innerHTML = `<h3 id="invTitle">Пригласите друзей — получите VIP</h3>
      <p>Когда друг зарегистрируется по вашей ссылке и добавит фото в анкету, вы оба получите 7 дней VIP.</p>
      <div class="inv-link"><input type="text" readonly value="${esc(inviteUrl())}" aria-label="Ваша ссылка-приглашение">
        <button class="btn rose" type="button" data-invite>Поделиться</button>
        <button class="btn" type="button" data-invite-copy>Скопировать ссылку</button></div>
      <div class="inv-stats"><span>Пришли по ссылке: <b data-raw>${r.invited}</b></span><span>Получено бонусов: <b data-raw>${r.rewarded}</b></span></div>`;
  }
  document.addEventListener('click', async e => {
    if (!e.target.closest('[data-invite-copy]')) return;
    try { await navigator.clipboard.writeText(inviteUrl()); toast('Ссылка скопирована: отправьте её другу.'); }
    catch { const i = $('#inviteBox input'); i?.select(); }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-boost]')) return;
    if (LIVE.me?.hidden) return toast('Анкета скрыта, поднимать её нет смысла. Сначала покажите её в «Настройках».');
    const w2 = wallet();
    if (!w2.full && w2.coins < BOOST_COST) return openShop('try', `Для поднятия анкеты нужно ${BOOST_COST} монет, у вас ${w2.coins}. Можно поднять её и без монет — за ${rub(SHOP.boost_1d.price)}.`);
    if (LIVE.on) return LIVE.boost();
    w2.coins -= BOOST_COST; w2.boostUntil = Date.now() + DAY; saveWallet(w2);
    addEvent('boost', null, 'Анкета поднята в поиске на сутки.');
    toast('Анкета поднята: сутки она показывается первой в поиске.'); afterWalletChange();
  });
  document.addEventListener('click', e => { const b = e.target.closest('[data-shop]'); if (b && !b.closest('#dlg')) openShop(b.dataset.shop); });

  const planCard = (key, perDay) => {
    const it = SHOP[key];
    return `<div class="plan${it.hit ? ' hit' : ''}"><span class="t">${it.title}</span><span class="p">${rub(it.price)}</span>
      <span class="d">${it.boostDays ? 'сутки первой в поиске' : perDay ? `${Math.round(it.price / it.vipDays)} ₽ в день` : `${(it.price / it.coins).toFixed(2).replace('.', ',')} ₽ за монету`}</span>
      <button class="btn rose" type="button" data-buy="${key}" aria-label="Оплатить ${it.title} за ${rub(it.price)}">Оплатить</button></div>`;
  };
  const shopHtml = () => `
      <div class="shop">
        <section class="shop-vip"><h4>VIP-статус</h4><ul class="perks">${VIP_PERKS.map(x => `<li>${x}</li>`).join('')}</ul></section>
        <div class="plans">${['vip_3d', 'vip_1m', 'vip_3m'].map(k => planCard(k, true)).join('')}</div>
        <section class="shop-try"><h4>Попробовать недорого</h4><ul class="perks"><li>Анкета первой в поиске на сутки — без монет</li><li>Маленький пакет монет на подарки</li></ul></section>
        <div class="plans">${['boost_1d', 'coins_30'].map(k => planCard(k)).join('')}</div>
        <section class="shop-coins"><h4>Монеты</h4><ul class="perks"><li>Поднять анкету на сутки: ${BOOST_COST} монет</li><li>Подарки: от 10 монет</li></ul></section>
        <div class="plans">${['coins_100', 'coins_550', 'coins_1200'].map(k => planCard(k)).join('')}</div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата проходит на защищённой странице Т-Кассы: банковские карты, СБП, T-Pay, SberPay. VIP не продлевается автоматически. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank">условия оферты</a>.</p>
      </div>`;
  function openShop(focus, note) {
    const w = wallet();
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">VIP и монеты</h3><div style="color:var(--muted)">${isVip() ? `VIP до ${dateRu(w.vipUntil)}, ` : ''}монет: ${w.coins}</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      ${note ? `<div class="pay-msg">${note}</div>` : ''}${shopHtml()}`;
    showDialog(null);
    if (focus === 'coins' || focus === 'try') $(focus === 'try' ? '#dlgBody .shop-try' : '#dlgBody .shop-coins').scrollIntoView({ block: 'start' });
  }
  /* ---------- полный разбор по дате рождения (99 ₽): покупка для конкретной даты, текст разбора даёт сервер ---------- */
  const PAIR_TOPICS = ['Главное о паре: сила, ловушка и задача союза', 'Портреты обоих в любви: язык любви, идеальное свидание, что разрушает', 'Где вам легко и где будет искрить', 'Как говорить друг с другом', 'Знаки и восточный год пары', 'Матрица судьбы пары: любовь, деньги, предназначение', 'Квадраты Пифагора рядом: в чём вы дополняете друг друга', 'Быт и деньги: кто за что отвечает', 'Год пары и 12 месяцев вперёд', 'Удачные даты для свиданий и советы'];
  const REPORT_TOPICS = ['Главное: сильные стороны и ловушки', 'Число судьбы, детство и число дня рождения', 'Квадрат Пифагора и его линии', 'Знак, декада, стихия и восточный год', 'Матрица судьбы, род и предназначение', 'Любовь, работа и деньги', 'Совместимость со всеми знаками и числами', 'Этапы жизни, личный год и прогноз', 'Месяцы, неделя и удачные дни для свиданий'];
  const birthRu = d => new Date(d + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' });
  const reportOfferHtml = (cls = '') => `<section class="report-offer ${cls}"><h3>Разбор по дате рождения <span class="rp-price">${rub(SHOP.birth_report.price)}</span></h3>
      <p>Введите свою дату рождения и получите личный разбор по пяти системам:</p>
      <ul>${REPORT_TOPICS.map(t => `<li>${t}</li>`).join('')}</ul>
      <button class="t-btn g3 g3-brand" type="button" data-report-open>Открыть разбор</button></section>`;
  let bootDone = false;
  // Вернуться к разбору после входа или после перехода со страницы калькулятора (/#report).
  function resumeReport() {
    if (!store.get('reportWant')) return;
    openBirthReport(store.get('reportBirth'));
  }
  // Разборы, купленные без входа: номер заказа и ключ хранятся в браузере, ссылка с ключом — ещё и в письме.
  const guestReports = () => { const l = store.get('guestReports', []); return Array.isArray(l) ? l : []; };
  function rememberGuestReport(inv, key, birth, partner, product) {
    if (!inv || !key) return;
    const old = guestReports().find(x => x.inv === inv);
    const l = guestReports().filter(x => x.inv !== inv); l.unshift({ inv, key, birth: birth || old?.birth || '', b: partner || old?.b || '', p: product || old?.p || '' });
    store.set('guestReports', l.slice(0, 10)); renderGuestReports();
  }
  function renderGuestReports() {
    const box = $('#rbMine'); if (!box) return;
    const l = guestReports();
    box.hidden = !l.length;
    box.innerHTML = l.length ? `<p>Ваши разборы на этом устройстве:</p>${l.map(x => `<button class="mx-rb-mine" type="button" data-report-inv="${esc(x.inv)}">${x.p === 'life_report' ? 'Деньги и быт · ' : x.p === 'friend_report' ? 'Дружба · ' : x.p === 'friend_full_report' ? 'Дружба и работа · ' : ''}${valid(x.birth) ? (valid(x.b) ? `${birthRu(x.birth)} + ${birthRu(x.b)}` : birthRu(x.birth)) : esc(x.inv)}</button>`).join('')}` : '';
  }
  // Бесплатная часть: что считается по дате (число, знак, восточный год, аркан). Тексты — после оплаты.
  const birthFactsHtml = b => { const f = factsOf(b); return `<div class="rp-facts"><div><span>Число судьбы</span><b>${f.life}</b></div><div><span>Знак</span><b>${f.z.glyph} ${f.z.name}</b></div><div><span>Восточный год</span><b>${f.e.name}</b></div><div><span>Аркан</span><b>${f.arc}, ${ARCANA[f.arc][0]}</b></div></div>`; };
  async function openBirthReport(birth) {
    store.del('reportWant');
    if (!valid(birth)) birth = store.get('user')?.birth || '';
    if (valid(birth)) store.set('reportBirth', birth);
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">Разбор по дате рождения</h3></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <div class="report-buy"><label class="rp-date"><span>Ваша дата рождения</span><input type="date" id="rpBirth" min="1930-01-01" value="${valid(birth) ? birth : ''}"></label>
        <div id="rpFacts">${valid(birth) ? birthFactsHtml(birth) : ''}</div>
        <p>Подробный личный разбор по пяти системам — нумерология, квадрат Пифагора, знак зодиака, восточный год и матрица судьбы. Двадцать один раздел:</p>
        <ul class="perks">${REPORT_TOPICS.map(t => `<li>${t}</li>`).join('')}</ul></div>
      <div class="shop"><div class="plans"><div class="plan hit"><span class="t">Разбор по дате рождения</span><span class="p">${rub(SHOP.birth_report.price)}</span>
        <span class="d">${LIVE.on && !LIVE.authed ? 'Без регистрации: разбор откроется сразу после оплаты, ссылка придёт на почту' : 'Разбор сохранится в профиле'}</span>
        <button class="btn rose" type="button" data-buy="birth_report" aria-label="Оплатить разбор за ${rub(SHOP.birth_report.price)}">${wallet().full ? 'Открыть бесплатно' : 'Оплатить'}</button></div></div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек придёт на почту. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank" rel="noopener">условия оферты</a>.</p><p class="fine">Расчёт носит развлекательный характер.</p></div>`;
    showDialog(null);
    $('#rpBirth').addEventListener('input', e => {
      const v = e.target.value;
      $('#rpFacts').innerHTML = valid(v) ? birthFactsHtml(v) : '';
      if (valid(v)) store.set('reportBirth', v); else store.del('reportBirth');
    });
  }
  const LIFE_TOPICS = ['Главное: ваш код денег и быта', 'Деньги: как вы тратите, копите и где ловушка', 'Деньги в матрице судьбы и квадрате Пифагора', 'Быт и повседневная жизнь: дом, роли, привычки, споры', 'Удачные годы: ближайшие девять лет для денег и быта', 'Удачные месяцы на год вперёд', 'Удачные дни по числам месяца', 'Советы'];
  // «Деньги, быт и удачные периоды» за 99 ₽: та же покупка по дате рождения, другой текст разбора (server/lifeReport.mjs).
  async function openLifeReport(birth) {
    if (!valid(birth)) birth = store.get('reportBirth') || store.get('user')?.birth || '';
    if (valid(birth)) store.set('reportBirth', birth);
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">Деньги, быт и удачные периоды</h3></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <div class="report-buy"><label class="rp-date"><span>Ваша дата рождения</span><input type="date" id="rpLifeBirth" min="1930-01-01" value="${valid(birth) ? birth : ''}"></label>
        <div id="rpLifeFacts">${valid(birth) ? birthFactsHtml(birth) : ''}</div>
        <p data-raw>Личный разбор по дате рождения: как вы обращаетесь с деньгами, как устроен ваш быт и когда события складываются удачнее. Восемь разделов, с годами, месяцами и числами месяца на ближайшее время:</p>
        <ul class="perks" data-raw>${LIFE_TOPICS.map(t => `<li>${t}</li>`).join('')}</ul></div>
      <div class="shop"><div class="plans"><div class="plan hit"><span class="t">Деньги, быт и удачные периоды</span><span class="p">${rub(SHOP.life_report.price)}</span>
        <span class="d">${LIVE.on && !LIVE.authed ? 'Без регистрации: разбор откроется сразу после оплаты, ссылка придёт на почту' : 'Разбор сохранится в профиле'}</span>
        <button class="btn rose" type="button" data-buy="life_report" aria-label="Оплатить разбор за ${rub(SHOP.life_report.price)}">${wallet().full ? 'Открыть бесплатно' : 'Оплатить'}</button></div></div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек придёт на почту. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank" rel="noopener">условия оферты</a>.</p><p class="fine">Расчёт носит развлекательный характер: это не прогноз дохода и не финансовая или иная консультация.</p></div>`;
    showDialog(null);
    $('#rpLifeBirth').addEventListener('input', e => {
      const v = e.target.value;
      $('#rpLifeFacts').innerHTML = valid(v) ? birthFactsHtml(v) : '';
      if (valid(v)) store.set('reportBirth', v); else store.del('reportBirth');
    });
  }
  // «Полный разбор вашей пары» из анкеты (17.12.2026): дату партнёра браузер не знает — сервер берёт её по id анкеты
  // (partner в /api/pay), а в самом разборе она скрыта. Только для вошедших: заказ привязан к своей анкете.
  function openPartnerPairBuy(p) {
    const u = store.get('user'); if (!p || !u || !valid(u.birth)) return;
    goal('pair_profile_click');
    const r = resOf(u.birth, p);
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">Полный разбор вашей пары</h3>
        <div style="color:var(--muted)" data-raw>${tr('Вы')} + ${esc(p.name)} · ${r.total}%</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <div class="report-buy"><p>Подробный разбор вашей пары по пяти системам — нумерология, квадрат Пифагора, знаки зодиака, восточный год и матрица судьбы. Пятнадцать разделов:</p>
        <ul class="perks">${PAIR_TOPICS.map(t => `<li>${t}</li>`).join('')}</ul>
        <p class="fine">Дата рождения партнёра в разборе скрыта: её знает только сайт, вы увидите знак, число и выводы.</p></div>
      <div class="shop"><div class="plans"><div class="plan hit"><span class="t">Полный разбор пары</span><span class="p">${rub(SHOP.pair_report.price)}</span>
        <span class="d">Разбор сохранится в профиле</span>
        <button class="btn rose" type="button" data-buy="pair_report" data-partner="${esc(p.id)}" aria-label="Оплатить разбор пары за ${rub(SHOP.pair_report.price)}">${wallet().full ? 'Открыть бесплатно' : 'Оплатить'}</button></div></div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек придёт на почту. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank" rel="noopener">условия оферты</a>.</p><p class="fine">Расчёт носит развлекательный характер.</p></div>`;
    showDialog(null);
  }
  // Полный разбор пары за 99 ₽: без регистрации, как разбор по дате рождения. Даты пары — из окна разбора.
  // Полный разбор пары за 99 ₽: без регистрации. Даты — из окна разбора, а если окно открыто из списка разборов
  // («Разборы» на главной, «Сервисы») — поля для двух дат прямо в окне.
  function openPairBuy(a, b) {
    if (!valid(a)) a = store.get('reportPair')?.a || store.get('user')?.birth || '';
    if (!valid(b)) b = '';
    const ask = !valid(a) || !valid(b);
    const head = (x, y) => valid(x) && valid(y) ? `${birthRu(x)} + ${birthRu(y)} · ${compat(x, y).total}%` : '';
    if (!ask) store.set('reportPair', { a, b });
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">Полный разбор пары</h3>
        <div style="color:var(--muted)" id="prPct">${head(a, b)}</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <div class="report-buy">${ask ? `<label class="rp-date"><span>Ваша дата рождения</span><input type="date" id="prA" min="1930-01-01" value="${valid(a) ? a : ''}"></label>
        <label class="rp-date"><span>Дата партнёра</span><input type="date" id="prB" min="1930-01-01" value=""></label>` : ''}
        <p>Подробный разбор вашей пары по пяти системам — нумерология, квадрат Пифагора, знаки зодиака, восточный год и матрица судьбы. Пятнадцать разделов:</p>
        <ul class="perks">${PAIR_TOPICS.map(t => `<li>${t}</li>`).join('')}</ul></div>
      <div class="shop"><div class="plans"><div class="plan hit"><span class="t">Полный разбор пары</span><span class="p">${rub(SHOP.pair_report.price)}</span>
        <span class="d">${LIVE.on && !LIVE.authed ? 'Без регистрации: разбор откроется сразу после оплаты, ссылка придёт на почту' : 'Разбор сохранится в профиле'}</span>
        <button class="btn rose" type="button" data-buy="pair_report" aria-label="Оплатить разбор пары за ${rub(SHOP.pair_report.price)}">${wallet().full ? 'Открыть бесплатно' : 'Оплатить'}</button></div></div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек придёт на почту. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank" rel="noopener">условия оферты</a>.</p><p class="fine">Расчёт носит развлекательный характер.</p></div>`;
    if (ask) {
      store.del('reportPair');
      const upd = () => { const x = $('#prA').value, y = $('#prB').value; $('#prPct').textContent = head(x, y); if (valid(x) && valid(y)) store.set('reportPair', { a: x, b: y }); else store.del('reportPair'); };
      $('#prA').addEventListener('input', upd); $('#prB').addEventListener('input', upd); upd();
    }
    showDialog(null);
  }
  // Разборы друзей (17.12.2026): по двум датам, без регистрации. Два варианта рядом: дружба за 99 ₽
  // и полный «дружба и работа» за 199 ₽. Тексты — server/friendReport.mjs.
  const FRIEND_TOPICS = ['Главное о дружбе: процент, сильная сторона, ловушка', 'Где вам легко вместе и где возможны трения', 'Какой вы друг и какой друг он: что нужно, что задевает, как поддержать', 'Как общаться и мириться', 'Как проводить время вместе', 'Квадраты Пифагора рядом', 'Удачные дни для встреч и советы'];
  const FRIEND_WORK_TOPICS = ['Совместимость в работе: свой процент', 'Роли в команде: кто ведёт, кто доводит до конца', 'Деньги и договорённости', 'Матрица общего дела и стоит ли открывать общее дело', 'Год и месяцы для общих дел, удачные дни для переговоров'];
  function openFriendBuy(a, b) {
    if (!valid(a)) a = store.get('reportPair')?.a || store.get('user')?.birth || '';
    if (!valid(b)) b = '';
    const save = () => { const x = $('#frA')?.value, y = $('#frB')?.value; if (valid(x) && valid(y)) store.set('reportPair', { a: x, b: y }); else store.del('reportPair'); };
    const note = LIVE.on && !LIVE.authed ? 'Без регистрации: разбор откроется сразу после оплаты, ссылка придёт на почту' : 'Разбор сохранится в профиле';
    const plan = (k, list) => `<div class="plan${k === 'friend_full_report' ? ' hit' : ''}"><span class="t">${SHOP[k].title}</span><span class="p">${rub(SHOP[k].price)}</span>
        <span class="d">${note}</span><ul class="perks" data-raw>${list.map(t => `<li>${t}</li>`).join('')}</ul>
        <button class="btn rose" type="button" data-buy="${k}" aria-label="Оплатить ${SHOP[k].title} за ${rub(SHOP[k].price)}">${wallet().full ? 'Открыть бесплатно' : 'Оплатить'}</button></div>`;
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">Разбор совместимости друзей</h3>
        <div style="color:var(--muted)" id="frPct"></div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <div class="report-buy"><label class="rp-date"><span>Ваша дата рождения</span><input type="date" id="frA" min="1930-01-01" value="${valid(a) ? a : ''}"></label>
        <label class="rp-date"><span>Дата друга</span><input type="date" id="frB" min="1930-01-01" value="${valid(b) ? b : ''}"></label>
        <p>Для друзей, подруг, коллег и компаньонов: насколько вам легко вместе и как беречь дружбу. В полном разборе — ещё совместимость в работе и общем деле.</p></div>
      <div class="shop"><div class="plans">${plan('friend_report', FRIEND_TOPICS)}${plan('friend_full_report', ['Всё из разбора дружбы', ...FRIEND_WORK_TOPICS])}</div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек придёт на почту. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank" rel="noopener">условия оферты</a>.</p><p class="fine">Расчёт носит развлекательный характер: это не бизнес-консультация.</p></div>`;
    const pct = () => { const x = $('#frA').value, y = $('#frB').value; $('#frPct').textContent = valid(x) && valid(y) ? `${birthRu(x)} + ${birthRu(y)}` : ''; save(); };
    $('#frA').addEventListener('input', pct); $('#frB').addEventListener('input', pct); pct();
    showDialog(null);
  }
  async function showReport(invId, key) {
    if (!key) key = guestReports().find(x => x.inv === invId)?.key;
    const r = key
      ? await fetch(`/api/report/guest?inv=${encodeURIComponent(invId)}&key=${encodeURIComponent(key)}`).then(x => x.ok ? x.json() : Promise.reject(x.status)).catch(st => { toast(st === 402 ? 'Оплата ещё обрабатывается. Разбор откроется, как только банк её подтвердит, — ссылка придёт на почту.' : 'Разбор не найден. Откройте его по ссылке из письма.'); return null; })
      : await LIVE.call('GET', '/api/report?inv=' + encodeURIComponent(invId));
    if (!r) return;
    const rep = r.report, friend = !!FRIEND_KIND[r.kind], pair = r.kind === 'pair' || friend, life = r.kind === 'life';
    const sec = x => `<section class="rp-sec" id="rp-${esc(x.key)}"><h4>${esc(x.title)}</h4>${(x.paras || []).map(t => `<p class="rp-para">${esc(t)}</p>`).join('')}${x.text ? `<p>${esc(x.text)}</p>` : ''}
      <ul>${x.items.map(i => `<li><b>${esc(i.title)}.</b> ${esc(i.text)}</li>`).join('')}</ul></section>`;
    const toc = rep.sections.length > 6 ? `<nav class="rp-toc" data-raw>${rep.sections.map(x => `<a href="#rp-${esc(x.key)}" data-rp-go="${esc(x.key)}">${esc(x.title)}</a>`).join('')}</nav>` : '';
    const top = friend
      ? `<div class="rp-top"><span class="rp-pct">${rep.friend}%</span><span class="rp-who" data-raw><span>${tr('в дружбе')}</span>${rep.work != null ? ` · <b>${rep.work}%</b> <span>${tr('в работе')}</span>` : ''}<br>${rep.you.glyph} ${esc(rep.you.sign)}, ${esc(rep.you.animal)}, число ${rep.you.num}<br>${rep.partner.glyph} ${esc(rep.partner.sign)}, ${esc(rep.partner.animal)}, число ${rep.partner.num}</span></div>`
      : pair
      ? `<div class="rp-top"><span class="rp-pct">${rep.total}%</span><span class="rp-who" data-raw>${rep.you.glyph} ${esc(rep.you.sign)}, ${esc(rep.you.animal)}, число ${rep.you.num}<br>${rep.partner.glyph} ${esc(rep.partner.sign)}, ${esc(rep.partner.animal)}, число ${rep.partner.num}</span></div>`
      : `<div class="rp-top"><span class="rp-pct">${rep.num}</span><span class="rp-who" data-raw>${rep.glyph} ${esc(rep.sign)}, ${esc(rep.animal)}<br>Аркан ${rep.arcanum}, ${esc(rep.arcName)}</span></div>`;
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">${friend ? SHOP[r.kind === 'friend' ? 'friend_report' : 'friend_full_report'].title : pair ? 'Полный разбор пары' : life ? 'Деньги, быт и удачные периоды' : 'Разбор по дате рождения'}</h3>
        <div style="color:var(--muted)">${pair ? `<span>${tr('Ваша дата')}</span>: ${birthRu(rep.a)} · <span>${tr(friend ? 'Дата друга' : 'Дата партнёра')}</span>: ${rep.partnerHidden ? `<span>${tr('скрыта')}</span>` : birthRu(rep.b)}` : birthRu(rep.birth)}</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      ${top}
      ${r.page ? `<div class="rp-save"><a class="btn rose" href="${esc(r.page)}?print=1" target="_blank" rel="noopener">Скачать PDF</a>
        <a class="btn ghost" href="${esc(r.page)}?download=1" download>Скачать файлом</a>
        <button class="btn ghost" type="button" data-rp-link="${esc(location.origin + r.page)}">Скопировать ссылку</button></div>
        <p class="fine">${tr('Ссылка открывает разбор на любом телефоне и компьютере без регистрации. В PDF: «Печать» → «Сохранить как PDF».')}</p>` : ''}
      ${LANG === 'ru' ? '' : '<p class="pay-msg">Разбор пока доступен только на русском языке.</p>'}
      ${toc}<div class="report" data-raw>${rep.sections.map(sec).join('')}</div>
      ${r.kind === 'birth' ? `<div class="rp-more"><h4>Ещё один разбор по вашей дате</h4><p>Деньги, быт и удачные периоды: как вы обращаетесь с деньгами, как устроен ваш быт, какие годы, месяцы и числа месяца у вас удачнее.</p><button class="btn ghost" type="button" data-life-open data-life-birth="${esc(rep.birth)}">Открыть · ${rub(SHOP.life_report.price)}</button></div>` : ''}
      <p class="fine">${key ? 'Разбор сохранён на этом устройстве (блок «Разбор по дате рождения» на главной), а ссылка на него — в письме на вашей почте.' : 'Разбор сохранён в профиле, в разделе «Мои разборы».'}</p><p class="fine">Расчёт носит развлекательный характер.</p>`;
    showDialog(null);
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-gift-open]')) { e.preventDefault(); return openGiftBuy(); }
    const al = e.target.closest('[data-alert-on]');
    if (al) { goal('alert_on'); al.disabled = true; LIVE.settings({ matchAlert: true }).then(() => { toast('Готово: напишем на почту, когда появится анкета от 85%.'); render(); }); return; }
    const ln = e.target.closest('[data-rp-link]');
    if (ln) { navigator.clipboard?.writeText(ln.dataset.rpLink).then(() => toast(tr('Ссылка скопирована')), () => prompt('', ln.dataset.rpLink)); return; }
    const go = e.target.closest('[data-rp-go]');
    if (go) { e.preventDefault(); document.getElementById('rp-' + go.dataset.rpGo)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
    const fo = e.target.closest('[data-friend-open]');
    if (fo) { e.preventDefault(); goal('friend_click'); const f = fo.closest('[data-friend-form]'); openFriendBuy(f?.a?.value, f?.b?.value); return; }
    const lo = e.target.closest('[data-life-open]');
    if (lo) { e.preventDefault(); goal('life_click'); openLifeReport(lo.dataset.lifeBirth || lo.closest('[data-life-form]')?.birth?.value || document.querySelector('[data-rb-form]')?.birth?.value || store.get('reportBirth')); return; }
    const o = e.target.closest('[data-report-open]'), inv = e.target.closest('[data-report-inv]');
    if (inv) return showReport(inv.dataset.reportInv);
    if (!o) return;
    goal('report_click');
    openBirthReport(o.closest('#calc') ? $('#d1')?.value : store.get('user')?.birth);
  });
  async function renderMyReports() {
    const boxes = [...document.querySelectorAll('[data-my-reports]')]; if (!LIVE.on || !LIVE.authed) return;
    const r = await api('GET', '/api/reports').catch(() => null);
    const html = !r?.reports.length ? '' : `<h4>Мои разборы</h4><ul class="my-reports">${r.reports.map(x => `<li><span>${FRIEND_KIND[x.kind] ? `${FRIEND_KIND[x.kind]} · ${birthRu(x.a)} + ${birthRu(x.b)}` : x.kind === 'pair' ? (x.partnerName != null ? `${birthRu(x.a)} + <span data-raw>${esc(x.partnerName || '…')}</span>` : `${birthRu(x.a)} + ${birthRu(x.b)}`) : x.kind === 'life' ? `Деньги и быт · ${birthRu(x.a)}` : birthRu(x.a)}</span>
      <button class="btn" type="button" data-report-inv="${esc(x.invId)}">Открыть</button></li>`).join('')}</ul>`;
    boxes.forEach(b => { b.innerHTML = html; });
  }
  // Все платные разборы одним списком (18.12.2026): «Сервисы» в кабинете; на главной тот же список — блок #razbory.
  const REPS = [['birth', 'Разбор по дате рождения', 'Характер, любовь, работа и деньги — 21 раздел', '99 ₽'], ['pair', 'Полный разбор пары', 'Сильные стороны, ссоры, деньги и быт, удачные месяцы — 15 разделов', '99 ₽'], ['friend', 'Разбор друзей', 'Дружба, а в полном разборе — ещё работа и общее дело', 'от 99 ₽'], ['life', 'Деньги, быт и удачные периоды', 'Как вы обращаетесь с деньгами, удачные годы, месяцы и дни', '99 ₽'], ['gift', 'Подарить разбор или VIP', 'Открытка со ссылкой и кодом придёт на почту', 'от 99 ₽']];
  const repsHtml = () => `<section class="reps"><h4>Разборы по дате рождения</h4><ul class="reps-grid">${REPS.map(([k, t, d, p]) => `<li><button class="rep" type="button" data-rep="${k}"><b>${t}</b><span>${d}</span><em>${p}</em></button></li>`).join('')}</ul></section>`;
  // Ссылка «Разборы» (#razbory) у вошедшего: блока главной в кабинете нет — открываем «Сервисы» (и при повторном нажатии)
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href="#razbory"]');
    if (a && document.body.classList.contains('in-app')) { e.preventDefault(); setView('services'); scrollTo(0, 0); }
  });
  document.addEventListener('click', e => {
    const r = e.target.closest('[data-rep]'); if (!r) return;
    const k = r.dataset.rep;
    if (k === 'birth') { goal('report_click'); openBirthReport(); }
    else if (k === 'pair') { goal('report_click'); openPairBuy(); }
    else if (k === 'friend') { goal('friend_click'); openFriendBuy(); }
    else if (k === 'life') { goal('life_click'); openLifeReport(); }
    else if (k === 'gift') openGiftBuy();
  });
  function renderServices() {
    const w = wallet(), vip = isVip(), boosted = w.boostUntil > Date.now();
    $('#servicesBox').innerHTML = `
      <div class="wallet">
        ${w.full ? `<span class="plan-state">Полный доступ: все функции бесплатно</span>` : vip ? `<span class="vip-badge">VIP</span><span class="plan-state">VIP до ${dateRu(w.vipUntil)}</span>` : `<span class="plan-state">Бесплатный тариф</span>`}
        <span class="plan-state">Монеты: <b>${w.coins}</b></span>
        ${boosted ? `<span class="chip">Анкета поднята до ${new Date(w.boostUntil).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}</span>` : `<button class="btn" type="button" data-boost>Поднять анкету за ${BOOST_COST} монет</button>`}
      </div><div class="my-reports-box" data-my-reports></div>${repsHtml()}${shopHtml()}`;
    renderMyReports();
  }
  // Демо-начисление: локально, пока Т-Касса не настроена или когда у сайта нет сервера оплаты вовсе.
  const demoAllowed = () => !LIVE.on && location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || payState.notConfigured || payState.noServer;
  const payState = { notConfigured: false };
  // VIP в подарок: код с открытки начисляется на анкету вошедшего человека.
  async function redeemGift() {
    const code = store.get('giftCode'); if (!code || !LIVE.on || !LIVE.authed) return;
    store.del('giftCode');
    const r = await fetch('/api/gift/redeem', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Requested-With': 'lvc' }, body: JSON.stringify({ code }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) { if (d.wallet) LIVE.setWallet(d.wallet); afterWalletChange(); goal('gift_redeem'); return toast(`Подарок получен: VIP на ${d.days} дней. Приятных знакомств!`); }
    toast({ used: 'Этот подарок уже получен.', expired: 'Срок подарочного сертификата истёк.', not_found: 'Подарочный код не найден.', unpaid: 'Сертификат ещё не оплачен — попробуйте чуть позже.' }[d.error] || 'Не удалось получить подарок. Попробуйте ещё раз.');
  }
  // Подарочные сертификаты (17.12.2026): три варианта, оплата без входа (почта нужна для чека и открытки).
  const GIFT_TOPICS = {
    gift_report: ['Получатель сам выберет разбор за 99 ₽: по дате рождения, пары, друзей или «Деньги и быт»', 'Открытка со ссылкой и кодом — на почту сразу после оплаты', 'Действует 1 год'],
    gift_report_full: ['Любой разбор на выбор, включая «Полный разбор друзей: дружба и работа»', 'Открытка со ссылкой и кодом — на почту сразу после оплаты', 'Действует 1 год'],
    gift_vip: ['VIP-статус на 30 дней на анкету получателя', 'Видно, кто лайкнул и кто заходил, симпатии без лимита, невидимка', 'Получатель активирует подарок после бесплатной регистрации']
  };
  function openGiftBuy() {
    goal('gift_click');
    const plan = k => `<div class="plan${k === 'gift_report_full' ? ' hit' : ''}"><span class="t">${SHOP[k].title}</span><span class="p">${rub(SHOP[k].price)}</span>
        <ul class="perks" data-raw>${GIFT_TOPICS[k].map(t => `<li>${t}</li>`).join('')}</ul>
        <button class="btn rose" type="button" data-buy="${k}" aria-label="Оплатить: ${SHOP[k].title}, ${rub(SHOP[k].price)}">Оплатить</button></div>`;
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">Подарить разбор или VIP</h3>
        <div style="color:var(--muted)">Подарок к Новому году, дню рождения или просто так</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <p>После оплаты придёт красивая открытка со ссылкой и кодом: её можно переслать или распечатать. Получатель откроет ссылку и сам введёт свою дату рождения.</p>
      <div class="shop"><div class="plans">${['gift_report', 'gift_report_full', 'gift_vip'].map(plan).join('')}</div>
        <div class="pay-box" aria-live="polite"></div>
        <p class="fine">Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек и открытка придут на почту. Нажимая «Оплатить», вы принимаете <a href="oferta.html" target="_blank" rel="noopener">условия оферты</a>.</p><p class="fine">Расчёт носит развлекательный характер.</p></div>`;
    showDialog(null);
  }
  async function startPayment(key, btn, email) {
    const box = btn.closest('.shop').querySelector('.pay-box'); box.innerHTML = '';
    btn.disabled = true; const label = btn.textContent; btn.textContent = 'Переходим к оплате…';
    try {
      const partner = key === 'pair_report' && LIVE.authed ? btn.dataset.partner : '';
      const isPair = twoDates(key) && !partner, rp = store.get('reportPair') || {};
      if (isPair && (!valid(rp.a) || !valid(rp.b))) { btn.disabled = false; btn.textContent = label; return toast(SHOP[key]?.friendReport ? 'Укажите обе даты рождения: вашу и друга.' : 'Укажите обе даты рождения: вашу и партнёра.'); }
      const guest = LIVE.on && (SHOP[key]?.gift || (!LIVE.authed && isReportKey(key)));
      const r = await fetch(guest ? '/api/pay/guest' : '/api/pay', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Requested-With': 'lvc' }, body: JSON.stringify({ product: key, ...(email ? { email } : {}), ...(SHOP[key]?.birthReport || SHOP[key]?.lifeReport ? { birth: store.get('reportBirth') } : {}), ...(isPair ? { pair: { a: rp.a, b: rp.b } } : {}), ...(partner ? { partner } : {}) }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.free && data.invId) { btn.disabled = false; btn.textContent = label; return showReport(data.invId); }
      if (r.ok && data.url) { if (data.key && !SHOP[key]?.gift) rememberGuestReport(data.invId, data.key, isPair ? rp.a : store.get('reportBirth'), isPair ? rp.b : '', key); store.set('pendingPay', { key, invId: data.invId, at: Date.now() }); location.href = data.url; return; }
      // Чек 54-ФЗ: банк требует почту покупателя, а при входе через VK ID её может не быть — спрашиваем один раз.
      if (data.error === 'need_email' || data.error === 'bad_email') {
        btn.disabled = false; btn.textContent = label;
        box.innerHTML = `<form class="pay-msg pay-email" data-pay-email="${key}" novalidate>
          <label for="payEmail">${data.error === 'bad_email' ? 'Проверьте почту: в адресе должен быть знак @ и домен.' : 'Куда прислать чек об оплате? Укажите почту, банк отправит чек туда.'}</label>
          <input type="email" id="payEmail" name="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="name@mail.ru" value="${esc(email || '')}">
          <button class="btn solid g3 g3-brand" type="submit">Перейти к оплате</button></form>`;
        box.querySelector('input').focus();
        box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      if (data.error === 'already_bought' && data.invId) { btn.disabled = false; btn.textContent = label; return showReport(data.invId); }
      if (data.error === 'not_configured') payState.notConfigured = true;
      throw new Error(data.error || 'http_' + r.status);
    } catch (err) {
      btn.disabled = false; btn.textContent = label;
      const notReady = payState.notConfigured || location.protocol === 'file:' || /^http_404$/.test(err.message) || err instanceof TypeError;
      if (/^http_404$/.test(err.message) || err instanceof TypeError) payState.noServer = true;
      box.innerHTML = `<div class="pay-msg">${notReady
        ? 'Оплата пока не подключена: владельцу сайта нужно указать данные магазина Т-Кассы.'
        : 'Не удалось перейти к оплате. Проверьте интернет и попробуйте ещё раз.'}
        ${notReady && demoAllowed() ? `<button class="btn" type="button" data-demo="${key}">Начислить в демо-режиме, без оплаты</button>` : ''}</div>`;
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  function grant(key, invId) {
    const it = SHOP[key], w = wallet();
    if (!it || (invId && w.paid.includes(invId))) return false;
    if (it.vipDays) w.vipUntil = Math.max(Date.now(), w.vipUntil) + it.vipDays * DAY;
    if (it.coins) w.coins += it.coins;
    if (it.boostDays) w.boostUntil = Math.max(Date.now(), w.boostUntil) + it.boostDays * DAY;
    if (invId) w.paid.push(invId);
    saveWallet(w);
    return true;
  }
  // почта для чека из окна оплаты
  document.addEventListener('submit', e => {
    const f = e.target.closest('[data-pay-email]'); if (!f) return;
    e.preventDefault();
    const key = f.dataset.payEmail, email = f.email.value.trim();
    const btn = f.closest('.shop').querySelector(`[data-buy="${key}"]`);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { f.email.setAttribute('aria-invalid', 'true'); f.email.focus(); return toast('Проверьте почту: в адресе должен быть знак @ и домен.'); }
    if (btn) startPayment(key, btn, email);
  });
  document.addEventListener('click', e => {
    const buy = e.target.closest('[data-buy]'), demo = e.target.closest('[data-demo]');
    if (buy) { goal('pay_click'); startPayment(buy.dataset.buy, buy); }
    if (demo) {
      grant(demo.dataset.demo); if ($('#dlg').open) $('#dlg').close();
      addEvent('pay', null, `Начислено в демо-режиме: ${SHOP[demo.dataset.demo].title}.`);
      toast(`Начислено в демо-режиме: ${SHOP[demo.dataset.demo].title}.`); afterWalletChange();
    }
  });
  function afterWalletChange() { if (document.body.classList.contains('in-app')) { renderMe(); renderWallet(); setView(view, { keepScroll: true }); } }

  // Возврат с Т-Кассы: SuccessURL приносит номер заказа, а оплату сервер проверяет сам (уведомление или запрос в Т-Кассу).
  async function handlePaymentReturn() {
    const q = new URLSearchParams(location.search);
    const clean = () => history.replaceState(null, '', location.pathname + location.hash);
    if (q.get('pay') === 'fail') { clean(); store.del('pendingPay'); toast('Оплата не завершена, деньги не списаны. Можно попробовать ещё раз.'); return; }
    // Ссылка из письма: /?report=<заказ>&key=<ключ> — разбор открывается без входа.
    if (q.get('report') && q.get('key')) {
      rememberGuestReport(q.get('report'), q.get('key'));
      const inv = q.get('report'), key = q.get('key'); clean(); return showReport(inv, key);
    }
    // Ссылка «Получить VIP» с открытки /podarok/…: код ждёт входа, затем начисляется (redeemGift).
    if (q.get('gift')) {
      store.set('giftCode', q.get('gift')); clean();
      if (LIVE.on && LIVE.authed) return redeemGift();
      toast('Войдите или зарегистрируйтесь — VIP в подарок начислится на вашу анкету.');
      location.hash = '#join'; return;
    }
    const invId = q.get('order');
    if (q.get('pay') !== 'ok' || !invId) return;
    try {
      let data = {};
      // Уведомление от банка может прийти на пару секунд позже, чем человек вернётся на сайт.
      for (let i = 0; i < 4; i++) {
        const r = await fetch('/api/pay-confirm', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Requested-With': 'lvc' }, body: JSON.stringify({ invId, ...(q.get('key') ? { key: q.get('key') } : {}) }) });
        data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (data.ok || !data.pending) break;
        await new Promise(res => setTimeout(res, 3000));
      }
      store.del('pendingPay');
      if (!data.ok) {
        toast(data.pending ? 'Оплата ещё обрабатывается. Как только банк её подтвердит, покупка появится в кабинете.' : 'Оплата не завершена, деньги не списаны. Можно попробовать ещё раз.');
      } else if (data.giftUrl) {
        // Подарочный сертификат: сразу открываем открытку (ссылка и код пришли и на почту).
        clean(); location.href = data.giftUrl; return;
      } else {
        const fresh = LIVE.on ? (data.wallet && LIVE.setWallet(data.wallet), data.fresh !== false) : grant(data.product, data.invId);
        if (fresh) addEvent('pay', null, `Оплата прошла: ${SHOP[data.product].title}.`);
        toast(fresh ? `Оплата прошла: ${SHOP[data.product].title}. Спасибо!` : 'Эта оплата уже зачислена.');
        afterWalletChange();
        if (isReportKey(data.product)) { store.del('reportWant'); if (q.get('key')) rememberGuestReport(data.invId, q.get('key')); showReport(data.invId, q.get('key') || undefined); }
      }
    } catch { toast('Не удалось подтвердить оплату. Если деньги списались, напишите нам, указав номер заказа ' + invId + '.'); }
    clean();
  }

  function renderPricing() {
    const vip = ['vip_3d', 'vip_1m', 'vip_3m'], coins = ['coins_100', 'coins_550', 'coins_1200'];
    const line = items => `<ul class="inline">${items.map(x => `<li>${x}</li>`).join('')}</ul>`;
    $('#pricing').innerHTML = `
      <article class="plan free"><h3>Бесплатно</h3><p class="who">Для всех, кто пришёл знакомиться.</p>
        ${line(['Анкета, до 10 фото', 'Подбор по дате рождения и разбор совместимости', `${FREE_LIKES} симпатий в день`, 'Просмотр анкет, фото и видео', 'Переписка при взаимной симпатии'])}
        <div class="foot"><span class="price">0 ₽</span><a class="t-btn g3 g3-brand" href="#join" id="priceJoin">Зарегистрироваться</a></div></article>
      <article class="plan vip"><h3>VIP-статус</h3><p class="who">Для тех, кто не хочет ждать взаимности.</p>
        ${line([...VIP_PERKS, ...vip.map(k => `${SHOP[k].title}: ${rub(SHOP[k].price)}`)])}
        <div class="foot"><span class="price">${rub(SHOP.vip_3d.price)}<small>от 3 дней</small></span><a class="t-btn g3 g3-brand" href="#join">Начать</a></div></article>
      <article class="extra"><h3>Монеты</h3>${line([`Поднять анкету в поиске на сутки: ${BOOST_COST} монет`, `Поднять анкету без монет: ${rub(SHOP.boost_1d.price)}`, ...['coins_30', ...coins].map(k => `${SHOP[k].title}: ${rub(SHOP[k].price)}`)])}</article>
      <article class="extra"><h3>Как оплатить</h3>${line(['Оплата через Т-Кассу: карты, СБП, T-Pay, SberPay', 'Чек приходит на почту', 'VIP не продлевается автоматически'])}<a href="oferta.html">Оферта, оплата и возврат</a></article>`;
  }

  /* ---------- мои фото: до 10 штук, хранятся в IndexedDB этого браузера ---------- */
  const MAX_PHOTOS = 10;
  let myPhotos = [];
  const idb = (() => {
    let dbp; const mem = {};
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('lvc', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
      const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv'));
      tx.oncomplete = () => res(q.result); tx.onerror = () => rej(tx.error);
    }));
    return {
      async get(k) { try { return await run('readonly', s => s.get(k)); } catch { return mem[k]; } },
      async set(k, v) { mem[k] = v; try { await run('readwrite', s => s.put(v, k)); return true; } catch { return false; } },
      async del(k) { delete mem[k]; try { await run('readwrite', s => s.delete(k)); } catch {} }
    };
  })();
  async function savePhotos() {
    if (LIVE.on) return;
    if (!await idb.set('photos', myPhotos)) $('#mpErr').textContent = 'Браузер не дал сохранить фото: они пропадут после перезагрузки страницы. Проверьте, что сайт не открыт в приватном режиме.';
  }
  function renderPhotos() {
    const n = myPhotos.length;
    $('#mpCount').textContent = `${n} из ${MAX_PHOTOS}`;
    $('#mpGrid').innerHTML = myPhotos.map((ph, i) => `
      <div class="tile">
        <img src="${ph.src}" alt="Моё фото ${i + 1}">
        ${i === 0 ? '<span class="badge main">Главное</span>' : ''}${ph.status === 'pending' ? '<span class="badge wait">на проверке</span>' : ph.status === 'rejected' ? '<span class="badge wait">отклонено</span>' : ''}
        <div class="tools">
          ${i ? `<button type="button" data-main="${i}" aria-label="Сделать фото ${i + 1} главным" title="Сделать главным">★</button>` : ''}
          <button type="button" data-del="${i}" aria-label="Удалить фото ${i + 1}" title="Удалить">×</button>
        </div>
      </div>`).join('') +
      (n < MAX_PHOTOS ? `<button type="button" class="add-tile" id="mpAdd"><b>+</b>${n ? 'Добавить ещё' : 'Добавить фото'}<span style="font-weight:400;font-size:.82rem">осталось ${MAX_PHOTOS - n}</span></button>` : '');
    renderMe(); renderVerify(); renderMeProgress();
  }
  async function toJpeg(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', .85);
    } finally { URL.revokeObjectURL(url); }
  }
  async function addPhotos(files) {
    const err = $('#mpErr'); err.textContent = '';
    const free = MAX_PHOTOS - myPhotos.length;
    const images = [...files].filter(f => f.type.startsWith('image/'));
    const notes = [];
    if (images.length < files.length) notes.push('Файлы, которые не являются фото, пропущены.');
    if (!free) { err.textContent = `В анкете уже ${MAX_PHOTOS} фото. Удалите какое-нибудь, чтобы добавить новое.`; return; }
    if (images.length > free) notes.push(`Добавлено ${free} из ${images.length}: в анкете может быть не больше ${MAX_PHOTOS} фото.`);
    const add = $('#mpAdd'); if (add) add.disabled = true;
    let broken = 0, refused = '';
    for (const f of images.slice(0, free)) {
      if (f.size > 25 * 1024 * 1024) { broken++; continue; }
      try {
        const src = await toJpeg(f);
        if (LIVE.on) { const r = await LIVE.call('POST', '/api/photos', { dataUrl: src }, err); if (r) { myPhotos = r.photos; inviteSoon(3000); } else refused = err.textContent || refused; }
        else myPhotos.push({ id: Date.now() + Math.random(), src });
      } catch { broken++; }
    }
    if (broken) notes.push(`Не удалось открыть ${broken} фото: файл повреждён или больше 25 МБ.`);
    // Отказ сервера (например, «на фото не видно лица») показываем один раз, не путая с битым файлом.
    if (refused) notes.unshift(refused);
    err.textContent = notes.join(' ');
    renderPhotos(); await savePhotos();
    if (images.length && images.length > broken && !refused) toast('Фото добавлены в анкету.');
  }
  $('#mpGrid').addEventListener('click', async e => {
    if (e.target.closest('#mpAdd')) return $('#mpInput').click();
    const del = e.target.closest('[data-del]'), main = e.target.closest('[data-main]');
    if (!del && !main) return;
    if (LIVE.on) {
      const r = del ? await LIVE.call('DELETE', '/api/photos/' + myPhotos[+del.dataset.del].id)
        : await LIVE.call('PUT', '/api/photos/order', { ids: [myPhotos[+main.dataset.main].id, ...myPhotos.filter((x, i) => i !== +main.dataset.main).map(x => x.id)] });
      if (r) myPhotos = r.photos;
    } else if (del) { myPhotos.splice(+del.dataset.del, 1); $('#mpErr').textContent = ''; }
    else { const [ph] = myPhotos.splice(+main.dataset.main, 1); myPhotos.unshift(ph); }
    renderPhotos(); await savePhotos();
  });
  $('#mpInput').addEventListener('change', e => { addPhotos(e.target.files); e.target.value = ''; });
  const grid = $('#mpGrid');
  grid.addEventListener('dragover', e => { e.preventDefault(); grid.classList.add('drag'); });
  grid.addEventListener('dragleave', () => grid.classList.remove('drag'));
  grid.addEventListener('drop', e => { e.preventDefault(); grid.classList.remove('drag'); addPhotos(e.dataTransfer.files); });
  $('#previewMe').addEventListener('click', () => previewMe());
  function previewMe() {
    const u = store.get('user'), f = factsOf(u.birth);
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">${esc(u.name)}${wallet().hideAge && isVip() ? '' : `, ${ageOf(u.birth)}`} ${isVip() ? '<span class="vip-badge">VIP</span>' : ''}</h3><div style="color:var(--muted)">${esc(u.city)}${verifyState().status === 'approved' ? ', фото проверено' : ''}${wallet().boostUntil > Date.now() ? ', анкета поднята' : ''}</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      ${myPhotos.length ? galleryHtml(myPhotos.map(ph => ({ type: 'photo', src: ph.src }))) : '<div class="empty">Фото пока нет. Анкеты с фото чаще получают симпатии.<br><button class="btn rose" type="button" data-step-act="photo" style="margin-top:.7rem">Добавить фото</button></div>'}
      ${u.about ? `<p class="about" data-raw>${esc(u.about)}</p>` : ''}
      <div class="facts" style="display:flex;flex-wrap:wrap;gap:.4rem"><span class="chip">${f.z.glyph} ${f.z.name}</span><span class="chip">Число ${f.life}</span><span class="chip">${f.e.name}</span><span class="chip">Аркан ${f.arc}</span></div>`;
    showDialog(null);
  }

  /* ---------- подтверждение фото: селфи с жестом ---------- */
  const GESTURES = ['Покажите знак «V» двумя пальцами у щеки', 'Поднимите открытую ладонь рядом с лицом', 'Покажите большой палец вверх', 'Прикоснитесь указательным пальцем к подбородку', 'Покажите три пальца рядом с лицом'];
  const verifyState = () => ({ status: 'none', ...store.get('verify', {}) });
  function renderVerify() {
    const box = $('#verifyBox'); if (!box) return;
    const v = verifyState();
    if (!v.gesture) { v.gesture = GESTURES[Math.floor(Math.random() * GESTURES.length)]; store.set('verify', v); }
    box.classList.toggle('ok', v.status === 'approved');
    box.innerHTML = v.status === 'approved' ? '<h3>Фото подтверждено</h3><p>В анкете стоит значок «фото проверено». Таким анкетам доверяют больше и чаще отвечают.</p>'
      : v.status === 'pending' ? `<h3>Селфи на проверке</h3><p>Модератор сравнит его с фото в анкете. Обычно это занимает до суток${LIVE.on ? '' : ' (в демо-версии — несколько секунд)'}.</p>`
      : `<h3>Подтвердите, что на фото вы</h3>
        <p>${v.status === 'rejected' ? 'Прошлое селфи не подошло: лицо должно быть хорошо видно, а жест — как в задании. Попробуйте ещё раз. ' : ''}Сделайте селфи с жестом ниже. Мы покажем его только модератору, а в анкете появится значок «фото проверено».</p>
        <div class="gesture">${v.gesture}</div>
        ${myPhotos.length ? '<button class="btn rose" type="button" id="selfieBtn" style="justify-self:start">Сделать селфи</button>' : '<p style="color:var(--muted)">Сначала добавьте своё фото в анкету.</p>'}`;
  }
  document.addEventListener('click', e => { if (e.target.closest('#selfieBtn')) $('#selfieInput').click(); });
  $('#selfieInput').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let src; try { src = await toJpeg(f); } catch { return toast('Не удалось открыть фото. Попробуйте ещё раз.'); }
    const v = verifyState();
    if (LIVE.on && !await LIVE.call('POST', '/api/verify', { dataUrl: src, gesture: v.gesture })) return;
    v.status = 'pending'; store.set('verify', v); renderVerify();
    toast('Селфи отправлено на проверку.');
    if (!LIVE.on) setTimeout(() => {
      store.set('verify', { ...verifyState(), status: 'approved' });
      addEvent('info', null, 'Фото подтверждено: в анкете появился значок «фото проверено».');
      notice('Фото подтверждено.'); renderVerify(); renderMe();
    }, 4000);
  });

  function leaveApp() { document.body.classList.remove('in-app'); setNav(); }
  // Шапка: зарегистрированный человек переходит между главной страницей и своей анкетой, не выходя из аккаунта.
  function setNav() {
    const u = store.get('user'), inApp = document.body.classList.contains('in-app');
    if (!u && editing) setEditing(false);
    $('#navJoin').textContent = u ? 'Выйти' : browsing() ? 'Закончить анкету' : 'Войти';
    $('#navJoin').classList.toggle('finish', browsing());
    $('#navJoin').href = u ? '#' : '#join';
    // Анализ сайта, п. 5: у вошедшего «Выйти» в шапке не показываем — выход в «Настройки → Аккаунт».
    $('#navJoin').hidden = Boolean(u);
    // «Регистрация» в шапке (24.12.2026, просьба владельца): новому человеку видна сразу, вошедшему не нужна
    $('#navReg').hidden = Boolean(u) || browsing();
    document.body.classList.toggle('guest', !u && !browsing());
    $('#navView').hidden = !u;
    $('#navView').textContent = inApp ? 'Главная' : 'Моя анкета';
    // кто уже зарегистрирован, тому кнопки главной открывают кабинет, а не регистрацию
    document.querySelectorAll('[data-cta]').forEach(a => { a.textContent = u ? 'Мои совпадения' : browsing() ? 'Закончить анкету' : a.dataset.cta || 'Создать анкету'; });
    $('#regForm button[type=submit]').textContent = u ? 'Сохранить анкету' : 'Показать мои совпадения';
    // зарегистрированным не предлагаем регистрацию снова: вместо формы — переход в анкету, форма только для правки
    $('#joined').hidden = !u || editing;
    $('.reg').hidden = Boolean(u) && !editing;
    $('#regTitle').textContent = u ? 'Изменить анкету' : newTitle();
    if (u) $('#joinedTitle').textContent = `Вы вошли как ${u.name}`;
    $('#priceJoin').hidden = Boolean(u);
    showStep(wizardOn() ? wStep : 1);
  }
  // Вошёл (VK ID, Яндекс ID или почта), но анкету ещё не заполнил: таким весь сайт напоминает закончить анкету.
  function browsing() { return LIVE.on && LIVE.authed && !store.get('user'); }
  function newTitle() { return browsing() ? 'Остался один шаг' : 'Регистрация за минуту'; }
  let editing = false;
  // правка анкеты: та же форма, но без шагов и галочек согласий (они даны при регистрации), с кнопкой «Отмена»
  function setEditing(on) { editing = on; $('#regForm').classList.toggle('edit-mode', on); $('#editCancel').hidden = !on; }
  function startEdit() {
    setEditing(true); fillForm(store.get('user')); $('#err').textContent = ''; leaveApp(); setNav(); showStep(1); openJoin();
  }
  $('#editCancel').addEventListener('click', () => enterApp('me'));
  $('#joinedOpen').addEventListener('click', () => enterApp());
  $('#joinedEdit').addEventListener('click', startEdit);
  function showHome() {
    const u = store.get('user');
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    route();
    leaveApp();
    if (u && $('#d1').value !== u.birth) $('#d1').value = u.birth;
    updateHero();
    window.scrollTo(0, 0);
  }
  $('#navView').addEventListener('click', () => document.body.classList.contains('in-app') ? showHome() : enterApp());
  document.querySelectorAll('[data-cta]').forEach(a => a.addEventListener('click', e => { if (store.get('user')) { e.preventDefault(); enterApp(); } else if (loginMode) setLoginMode(false); }));

  $('#navReg').addEventListener('click', () => { if (loginMode) setLoginMode(false); });

  /* Главная — первый экран, пары и подвал; калькулятор, расчёт, города и цены — на странице «Как это работает» (#how, #calc…).
     Регистрация и вход открываются окном поверх страницы по ссылке #join. */
  const MORE = ['calc', 'how', 'couples', 'cities', 'prices'];
  function route() {
    const h = location.hash.slice(1);
    if (h === 'admin-login' && LIVE.on && bootDone) return LIVE.adminLogin();
    // /#login — сразу вход для тех, у кого анкета уже есть (ссылка с /calc)
    if (h === 'login') { if (LIVE.on && !LIVE.authed) setLoginMode(true); openJoin(); return; }
    if (h === 'join' || h === 'admin-login') { if (LIVE.on && !LIVE.authed) LIVE.authUi(); openJoin(); return; }
    // /#report — переход со страницы калькулятора к полному разбору пары (даты уже в памяти браузера).
    if (h === 'report') { store.set('reportWant', true); history.replaceState(null, '', location.pathname + location.search); if (bootDone) resumeReport(); return; }
    // «Разборы» в шапке у вошедшего — раздел «Сервисы», где все разборы списком
    if (h === 'razbory' && document.body.classList.contains('in-app')) { history.replaceState(null, '', location.pathname + location.search); setView('services'); return; }
    closeJoin(true);
    const more = MORE.includes(h);
    document.body.classList.toggle('more', more);
    if (more) document.getElementById(h)?.classList.add('seen');
    if (more && !document.body.classList.contains('in-app')) requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView());
    heroVideos();
  }
  // Анализ сайта, п. 4: город в регистрации угадываем сами (выбор в «Уже на сайте» или часовой пояс), человек может поменять.
  // try: при открытии по ссылке #join функция может сработать раньше, чем объявлены tzCity и guestBirth.
  function guessCity() {
    try { if (store.get('user') || editing || $('#fCity').value) return; const c = store.get('liveCity') || tzCity(); if (c) $('#fCity').value = cityName(c); } catch {}
  }
  function guessBirth() {
    try { if (store.get('user') || editing || $('#fBirth').value) return; const b = guestBirth(); if (b) { $('#fBirth').value = b; $('#fBirth').dispatchEvent(new Event('input')); } } catch {}
  }
  function openJoin() {
    if (OFFLINE) return showOffline(true);
    guessCity(); guessBirth();
    goal('cta_click');
    if (document.body.classList.contains('in-app')) leaveApp();
    document.body.classList.add('join-open');
    renderReg();
    if (regOn()) regGoal(guestReg() ? 'pre_open' : 'reg_open');
    // готовая строка вместо полей: клавиатура телефона не должна закрывать анкету
    $(store.get('user') && !editing ? '#joinedOpen' : regOn() && (regHint || guestReg()) || loginMode ? '#regTitle' : '#fName').focus({ preventScroll: true });
  }
  function closeJoin(keepHash) {
    if (!document.body.classList.contains('join-open')) return;
    document.body.classList.remove('join-open');
    if (!keepHash && ['#join', '#login', '#admin-login'].includes(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }
  $('#joinClose').addEventListener('click', () => { if (editing) enterApp('me'); else closeJoin(); });
  $('#join').addEventListener('click', e => { if (e.target === e.currentTarget) $('#joinClose').click(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('join-open')) $('#joinClose').click(); });
  addEventListener('hashchange', route);
  // видео первого экрана грузится и играет, только когда его видно; при «уменьшить движение» остаётся кадр-постер
  function heroVideos() {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('in-app');
    document.querySelectorAll('.dark-hero video').forEach(v => { if (!still && v.offsetParent) v.play().catch(() => {}); else v.pause(); });
  }
  matchMedia('(max-width: 760px)').addEventListener('change', heroVideos);
  onLoad(heroVideos);
  // пары на главной: процент считается тем же расчётом, что и в калькуляторе
  document.querySelectorAll('#stories .story').forEach(f => {
    const { d1, d2 } = f.dataset, dm = d => d.slice(8) + '.' + d.slice(5, 7);
    f.querySelector('figcaption').innerHTML = `<b>${compat(d1, d2).total}%</b><span>${dm(d1)} и ${dm(d2)}: ${lifePath(parse(d1))} и ${lifePath(parse(d2))} по числу судьбы</span>`;
  });

  // Главная: появление частей разделов, наклон плиток, схема «много в одно», превью в списке городов
  (function initLanding() {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // схема: круги разбросаны слева, сжаты в ленту в центре, выстроены рядами справа
    const svg = $('#manyIntoOne'), dots = [];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 132; i++) {
      const zone = i % 3, r = 6;
      let x, y, c;
      if (zone === 0) { x = 20 + rnd() * 340; y = 20 + rnd() * 260; c = i % 2 ? 'you' : 'them'; }
      else if (zone === 1) { const j = Math.floor(i / 3); x = 420 + (j % 22) * 16; y = 134 + Math.floor(j / 22) * 16; c = j % 2 ? 'you' : 'them'; }
      else { const j = Math.floor(i / 3); x = 840 + (j % 11) * 32; y = 40 + Math.floor(j / 11) * 56; c = 'done'; }
      dots.push(`<circle class="${c}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" style="--d:${(x / 1200).toFixed(3)}"/>`);
    }
    svg.innerHTML = dots.join('');
    // части каждого раздела поднимаются по очереди, один раз; без скрипта всё видно сразу
    const parts = '.t-head > *, .t-calc-copy > *, .t-venn, .t-flow li, .system, .wall .tile, #pricing article, .t-many, .t-mark, .t-foot-text';
    if (!reduce && 'IntersectionObserver' in window) {
      document.querySelectorAll('#landing section, .t-foot').forEach(sec => {
        const items = [...sec.querySelectorAll(parts)];
        items.forEach((el, i) => { el.classList.add('rise'); el.style.setProperty('--i', i % 8); });
        new IntersectionObserver(([en], io) => {
          if (!en.isIntersecting) return;
          sec.classList.add('seen'); io.disconnect();
        }, { threshold: 0.12 }).observe(sec);
      });
    }
    // плитки с фото наклоняются за курсором
    document.querySelectorAll('.wall .tile').forEach(c => {
      c.addEventListener('pointermove', e => {
        const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
        c.style.setProperty('--ry', (x - 0.5) * 16 + 'deg'); c.style.setProperty('--rx', (0.5 - y) * 12 + 'deg');
      });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    });
    // список городов: при наведении на анкету её фото появляется в большом круге справа
    const prev = $('#cityPreview'), prevImg = $('#cityPreviewImg');
    $('#cityGrid').addEventListener('pointerover', e => {
      const b = e.target.closest('.slide'); if (!b || e.pointerType === 'touch') return;
      const src = b.querySelector('img')?.src; if (!src) return;
      if (prevImg.src !== src) prevImg.src = src;
      prev.classList.add('on');
    });
    $('#cityGrid').addEventListener('pointerleave', () => prev.classList.remove('on'));
  })();
  $('#fChoices').innerHTML = Object.entries(CHOICES).map(([f, { label, o }]) => `<div class="field"><label for="f_${f}">${label}</label><select id="f_${f}"><option value="">Не указано</option>${Object.entries(o).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`).join('');
  $('#fLangs').innerHTML = Object.entries(SPOKEN).map(([v, t]) => `<input type="checkbox" id="lang_${v}" value="${v}"><label for="lang_${v}">${t}</label>`).join('');
  $('#fLangs').addEventListener('change', e => {
    const on = $('#fLangs').querySelectorAll(':checked');
    if (on.length > MAX_LANGS) { e.target.checked = false; $('#langNote').textContent = `Можно выбрать до ${MAX_LANGS} языков.`; } else $('#langNote').textContent = '';
  });
  [['#fGoal', GOALS], ['#fKids', KIDS], ['#fSmoke', SMOKE]].forEach(([sel, o]) => $(sel).insertAdjacentHTML('beforeend', Object.entries(o).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')));
  $('#fInterests').innerHTML = INTERESTS.map((t, i) => `<input type="checkbox" id="int${i}" value="${t}"><label for="int${i}">${t}</label>`).join('');
  $('#fInterests').addEventListener('change', e => {
    const on = $('#fInterests').querySelectorAll(':checked');
    if (on.length > MAX_INTERESTS) { e.target.checked = false; $('#intNote').textContent = `Можно выбрать до ${MAX_INTERESTS} интересов.`; } else $('#intNote').textContent = '';
  });
  const readDetails = () => ({
    goal: $('#fGoal').value || null, kids: $('#fKids').value || null, smoke: $('#fSmoke').value || null,
    height: +$('#fHeight').value >= 140 && +$('#fHeight').value <= 220 ? Math.round(+$('#fHeight').value) : null,
    interests: [...$('#fInterests').querySelectorAll(':checked')].map(x => x.value),
    ...Object.fromEntries(Object.keys(CHOICES).map(f => [f, $(`#f_${f}`).value || null])),
    job: $('#fJob').value.trim().slice(0, 60) || null,
    langs: [...$('#fLangs').querySelectorAll(':checked')].map(x => x.value)
  });
  function fillForm(u) {
    $('#fName').value = u.name; $('#fBirth').value = u.birth; $('#fCity').value = cityName(u.city); $('#fAbout').value = u.about || '';
    $('#fGoal').value = u.goal || ''; $('#fKids').value = u.kids || ''; $('#fSmoke').value = u.smoke || ''; $('#fHeight').value = u.height || '';
    $('#fInterests').querySelectorAll('input').forEach(x => { x.checked = (u.interests || []).includes(x.value); });
    Object.keys(CHOICES).forEach(f => { $(`#f_${f}`).value = u[f] || ''; });
    $('#fJob').value = u.job || '';
    $('#fLangs').querySelectorAll('input').forEach(x => { x.checked = (u.langs || []).includes(x.value); });
    document.querySelector(`[name=g][value=${u.g}]`).checked = true;
    document.querySelector(`[name=s][value=${u.seek}]`).checked = true;
    $('#fBirth').dispatchEvent(new Event('input'));
  }
  $('#navJoin').addEventListener('click', async e => {
    // вошёл, но без анкеты: кнопка «Закончить анкету» открывает анкету, а не вход по почте
    if (browsing()) { if (loginMode) setLoginMode(false); return; }
    if (!store.get('user')) { if (LIVE.on && !loginMode) setLoginMode(true); return; }
    e.preventDefault();
    if (LIVE.on) { if (await ask('Выйти из аккаунта? Анкета, фото и переписка сохранятся, войти можно по почте.', 'Выйти')) LIVE.logout(); return; }
    if (!await ask('Выйти и удалить анкету, фото, переписку и симпатии из этого браузера? Купленные VIP и монеты сохранятся.', 'Выйти и удалить')) return;
    ['user', 'likes', 'passes', 'matches', 'chats', 'unread', 'friends', 'friendIn', 'friendOut', 'events', 'eventsSeen', 'postLikes', 'view', 'seeded', 'blocked', 'verify', 'gifts', 'favs'].forEach(store.del);
    blocked.clear(); favs.clear(); for (const k in sentGifts) delete sentGifts[k];
    likes.clear(); passes.clear(); matches.clear();
    for (const k in chats) delete chats[k]; for (const k in unread) delete unread[k];
    fr.list = []; fr.in = []; fr.out = []; events.length = 0; postLikes.clear(); myPosts = [];
    myPhotos = []; idb.del('photos'); idb.del('posts'); view = 'search';
    leaveApp(); window.scrollTo(0, 0);
  });


  const blocked = new Set(store.get('blocked', []));
  const visible = p => !blocked.has(p.id);
  function candidates() {
    const u = store.get('user');
    return PEOPLE
      .filter(p => visible(p) && (u.seek === 'a' || p.g === u.seek))
      .map(p => ({ ...p, age: ageOf(p.birth), res: resOf(u.birth, p) }))
      .filter(p => p.age >= 18)
      .sort((a, b) => b.res.total - a.res.total);
  }

  const doPass = id => { passes.add(id); save(); if (LIVE.on) LIVE.call('POST', '/api/pass', { id }); };
  // демо: «лайкнули» те, кто ответит взаимностью, «гости» — часть остальных; в живом режиме списки приходят с сервера
  const admirersOf = all => LIVE.on ? all.filter(p => LIVE.admirers.includes(p.id)) : all.filter(p => p.likesYou < .22 && !matches.has(p.id));
  const guestsOf = all => LIVE.on ? all.filter(p => LIVE.guests.includes(p.id)) : all.filter(p => p.likesYou >= .22 && p.likesYou < .4);
  // без VIP сервер сообщает только количество
  const admirersN = all => LIVE.on && !isVip() ? LIVE.admirersCount : admirersOf(all).length;
  const guestsN = all => LIVE.on && !isVip() ? LIVE.guestsCount : guestsOf(all).length;
  // Фотолинейка, как в Мамбе: сверху каждой вкладки — поднятые и VIP-анкеты, затем самые совместимые; своя анкета попадает сюда после поднятия
  /* Анализ сайта, п. 6 (03.12.2026): человеку 52 лет первыми показывались анкеты 18–19 лет (фильтр по умолчанию 18–60),
     а в фотолинейке были анкеты вроде «Тт» без фото. Теперь возраст по умолчанию — от «возраст − 12» до «возраст + 7»
     (человек может поменять ползунками, тогда его выбор не трогаем), а в фотолинейку и «Совпадение дня» берём
     только анкеты с фото и нормальным именем, сначала — подходящих по возрасту. */
  function setAgeWindow(a) {
    if (!(a >= 18)) return;
    $('#fAgeFrom').value = Math.max(18, Math.min(80, a - 12)); $('#fAgeTo').value = Math.max(18, Math.min(80, a + 7)); syncAge();
  }
  function goodName(n) { const t = String(n || '').trim(); return t.length >= 2 && /^[\p{L}][\p{L} '’.-]*$/u.test(t) && new Set(t.toLowerCase().replace(/[^\p{L}]/gu, '')).size > 1; };
  function showcase(p) { return p.hasPhoto !== false && (!p.media || p.media.length > 0) && goodName(p.name); }
  function inAgeWindow(p) { if (p.hideAge) return true; const a = ageOf(p.birth); return a >= +$('#fAgeFrom').value && a <= +$('#fAgeTo').value; }
  function renderPhotoline(all) {
    const box = $('#photoline'); if (!box) return;
    const top = all.filter(p => !blocked.has(p.id) && showcase(p)).sort((a, b) => (b.boosted || b.vip ? 1 : 0) - (a.boosted || a.vip ? 1 : 0) || inAgeWindow(b) - inAgeWindow(a) || b.res.total - a.res.total).slice(0, 16);
    const me = store.get('user'), boosted = wallet().boostUntil > Date.now();
    box.innerHTML = `<button class="pl-item pl-add" type="button" ${boosted ? 'disabled' : 'data-boost'} aria-label="${boosted ? 'Вы в фотолинейке' : `Попасть сюда за ${BOOST_COST} монет`}">
        <span class="pl-ava">${boosted ? avatar(me, false, myPhotos[0]?.src) : '+'}</span><span class="pl-name">${boosted ? 'Вы здесь' : 'Попасть сюда'}</span></button>
      ${top.map(p => `<button class="pl-item" type="button" data-pl="${p.id}" aria-label="${p.name}${ageTxt(p)}, ${p.res.total}%"><span class="pl-ava"><img src="${p.media[0].poster || p.media[0].src}" alt="" loading="lazy">${p.online ? '<span class="online-dot"></span>' : ''}</span><span class="pl-name">${p.name}</span><span class="pl-pct">${p.res.total}%</span></button>`).join('')}`;
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-pl]'); if (b) openPerson(b.dataset.pl); });
  // «Онлайн в вашем городе»: кто сейчас в сети в моём городе, самые совместимые первыми (только во вкладке «Поиск»)
  function renderNearby(all) {
    const box = $('#nearby'); if (!box) return;
    const city = store.get('user')?.city;
    const list = view === 'search' && city ? all.filter(p => p.online && p.city === city && !blocked.has(p.id)).sort((a, b) => b.res.total - a.res.total).slice(0, 20) : [];
    box.hidden = !list.length;
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="nb-head"><h3 id="nearbyTitle">Онлайн в вашем городе <span class="nb-n" data-raw>${list.length}</span></h3>
        <button class="btn" type="button" data-nearby-all>Показать всех</button></div>
      <div class="nb-row">${list.map(p => `<button class="nb-card" type="button" data-pl="${p.id}" aria-label="${esc(p.name)}${ageTxt(p)}, ${p.res.total}%">
        <img src="${p.media[0].poster || p.media[0].src}" alt="" loading="lazy"><span class="nb-pct">${p.res.total}%</span>
        <span class="nb-name"><span class="online-dot"></span>${esc(p.name)}${ageTxt(p)}</span></button>`).join('')}</div>`;
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-nearby-all]')) return;
    const city = store.get('user')?.city;
    if ([...$('#fCityF').options].some(o => o.value === city)) $('#fCityF').value = city;
    $('#fOnline').checked = true; $('#fMin').value = 0; $('#minOut').textContent = 0;
    render(); $('#feed').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  function render() {
    if (!store.get('user')) return;
    const all = candidates();
    renderPhotoline(all);
    $('#cLikes').textContent = likes.size || '';
    $('#cMatches').textContent = matches.size || '';
    const admirers = admirersOf(all), guests = guestsOf(all);
    $('#cAdmirers').textContent = $('#cAdmirers2').textContent = admirersN(all) || '';
    $('#cFavs').textContent = favs.size || '';
    $('#game').hidden = tab !== 'game';
    $('#feed').hidden = tab === 'game';
    updateCounters(all);
    // города и фильтры — и в списке «Поиск», и в колоде свайпа
    const filtered = tab === 'feed' || tab === 'game';
    $('#filters').style.display = filtered ? '' : 'none';
    $('#appCities').style.display = filtered ? '' : 'none';
    $('#filtersBtn').style.display = filtered ? '' : 'none';
    const left = Math.max(0, FREE_LIKES - likesUsed());
    $('#limitNote').textContent = isVip() || (tab !== 'feed' && tab !== 'game') ? '' : `Осталось симпатий сегодня: ${left} из ${FREE_LIKES}. С VIP без ограничений.`;
    renderDaily(all); renderNudges(); renderNearby(all);
    let list;
    if (filtered) {
      const min = +$('#fMin').value, from = +$('#fAgeFrom').value || 18, to = +$('#fAgeTo').value || 99, city = $('#fCityF').value;
      const goal = $('#fGoalF').value, online = $('#fOnline').checked, withPhoto = $('#fPhoto').checked, verified = $('#fVerified').checked;
      const kids = $('#fKidsF').value, smoke = $('#fSmokeF').value, drink = $('#fDrinkF').value;
      const base = all.filter(p => !likes.has(p.id) && !passes.has(p.id) && p.res.total >= min && (p.hideAge || (p.age >= from && p.age <= to))
        && (!goal || p.goal === goal) && (!kids || p.kids === kids) && (!smoke || p.smoke === smoke) && (!drink || p.drink === drink) && (!online || p.online) && (!withPhoto || p.hasPhoto !== false) && (!verified || p.verified));
      list = base.filter(p => !city || p.city === city);
      $('#appCities').innerHTML = cityChips(base, city);
      if (tab === 'game') return renderGame(list);
    } else if (tab === 'likes') list = all.filter(p => likes.has(p.id) && !matches.has(p.id));
    else if (tab === 'admirers') list = admirers;
    else if (tab === 'guests') list = guests;
    else if (tab === 'favs') list = all.filter(p => favs.has(p.id));
    else list = all.filter(p => matches.has(p.id));

    const feed = $('#feed');
    const locked = (tab === 'admirers' || tab === 'guests') && !isVip();
    feed.classList.toggle('locked', locked);
    feed.classList.toggle('mutual', tab === 'matches');
    const lockedN = locked ? (tab === 'admirers' ? admirersN(all) : guestsN(all)) : 0;
    if (LIVE.on && locked && lockedN) list = [];
    // «Сообщим, когда появится ваш человек»: в своём городе мало анкет от 85% — предлагаем подписку на письмо.
    const myCity = store.get('user')?.city;
    const near85 = myCity ? all.filter(p => p.city === myCity && p.res.total >= 85).length : 0;
    const alertBox = tab !== 'feed' || !LIVE.on || !LIVE.authed || near85 >= 3 ? ''
      : LIVE.me?.matchAlert ? '<p class="alert-on">✓ Напишем на почту, когда появится анкета с совместимостью от 85%.</p>'
      : `<div class="alert-box"><p><b>${near85 ? `В вашем городе пока ${near85} ${near85 === 1 ? 'анкета' : 'анкеты'} с совместимостью от 85%.` : 'В вашем городе пока нет анкет с совместимостью от 85%.'}</b> Сайт новый, люди добавляются каждый день. Мы напишем на почту, как только появится подходящий человек.</p><button class="btn rose" type="button" data-alert-on>Сообщить мне</button></div>`;
    if (!list.length && !(LIVE.on && lockedN)) {
      const msg = {
        feed: ['Под эти фильтры никто не подходит.', 'Снизьте порог совместимости или выберите «Любой» город.', '<button class="btn" type="button" id="relax">Сбросить фильтры</button>'],
        likes: ['Вы ещё никого не отметили.', 'Откройте «Свайпы» или анкету в поиске и нажмите «Нравится».', '<button class="btn" type="button" data-tab-go="game">К свайпам</button>'],
        matches: ['Взаимных симпатий пока нет.', 'Когда человек ответит на ваш лайк, он появится здесь и можно будет написать.', '<button class="btn" type="button" data-tab-go="game">К свайпам</button>'],
        admirers: ['Здесь будут люди, которым вы понравились.', 'Добавьте фото и поднимите анкету, чтобы вас замечали чаще.', '<button class="btn" type="button" data-tab-go="game">К свайпам</button>'],
        guests: ['Вашу анкету ещё никто не открывал.', 'Поднимите анкету, чтобы её чаще показывали в поиске.', ''],
        favs: ['В избранном пока никого.', 'Откройте анкету и нажмите «В избранное», чтобы вернуться к ней позже.', '']
      }[tab];
      feed.innerHTML = alertBox + `<div class="empty"><p style="margin-inline:auto;color:var(--ink);font-weight:600">${msg[0]}</p><p style="margin-inline:auto">${msg[1]}</p>${msg[2]}</div>`;
      const r = $('#relax'); if (r) r.onclick = () => { $('#fMin').value = 0; $('#minOut').textContent = 0; $('#fAgeFrom').value = 18; $('#fAgeTo').value = 80; syncAge(); $('#fCityF').value = ''; ['#fGoalF', '#fKidsF', '#fSmokeF', '#fDrinkF'].forEach(x => { $(x).value = ''; }); ['#fOnline', '#fPhoto', '#fVerified'].forEach(x => { $(x).checked = false; }); render(); };
      return;
    }
    const wall = locked ? `<div class="paywall"><div><h3>${tab === 'admirers' ? `Вам поставили симпатию: ${lockedN}` : `Вашу анкету смотрели ${lockedN} человек`}</h3>
      <p>Подключите VIP-статус, чтобы увидеть, кто это.</p></div><button class="btn" type="button" data-shop="vip">Подключить VIP</button></div>` : '';
    if (tab === 'matches') {
      feed.innerHTML = list.slice(0, 120).map(p => `<div class="m-tile" data-id="${p.id}"><div class="m-pic">
        <button class="m-photo" type="button" data-id="${p.id}" aria-label="${esc(p.name)}${ageTxt(p)}, совместимость ${p.res.total}%"><img src="${p.media[0].poster || p.media[0].src}" alt="" loading="lazy"><span class="m-pct">${p.res.total}%</span></button>
        <button class="m-write g3 g3-brand" type="button" data-goto="messages" data-thread="${p.id}" aria-label="Написать: ${esc(p.name)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 8 8 6 8-6"/></svg></button></div>
        <div class="m-info"><b>${onlineDot(p)}${esc(p.name)}${ageTxt(p)}</b><span${LIVE.on ? ' data-raw' : ''}>${esc(p.city)}</span></div></div>`).join('');
      return;
    }
    feed.innerHTML = wall + alertBox + list.slice(0, locked ? 8 : 60).map(p => {
      const f = factsOf(p.birth);
      const photos = p.hasPhoto === false ? 0 : p.media.filter(m => m.type === 'photo').length, hasVideo = p.media.some(m => m.type === 'video');
      return `<button class="person" type="button" data-id="${p.id}" ${locked ? 'tabindex="-1" aria-hidden="true"' : ''} aria-label="${p.name}${ageTxt(p)}, совместимость ${p.res.total}%, ${photos} фото${hasVideo ? ' и видео' : ''}">
        <div class="cover"><img src="${p.media[0].src}" alt="" loading="lazy">
          <span class="badges">${photos ? `<span class="badge">${ICON_CAM}${photos}</span>` : ''}${hasVideo ? `<span class="badge">${ICON_PLAY}видео</span>` : ''}</span></div>
        <div class="body">
          <div><div class="name">${onlineDot(p)}${p.name}${ageTxt(p)}</div><div class="sub">${p.city}${matches.has(p.id) ? ', <span class="tag">взаимно</span>' : p.verified ? ', фото проверено' : ''}</div><div class="sub">${f.z.glyph} ${f.z.name}${p.hideAge ? '' : `, число ${f.life}`}</div>${tagsOf(p).length ? `<div class="p-tags">${tagsOf(p).map(t => `<span>${t}</span>`).join('')}</div>` : ''}</div>
          <div class="score"><span class="n">${p.res.total}%</span><span class="bar">${p.res.parts.map(x => `<i style="width:${x.w * x.v}%;background:${x.c}"></i>`).join('')}</span></div>
        </div>
      </button>`;
    }).join('');
  }
  $('#feed').addEventListener('click', e => {
    const g = e.target.closest('[data-tab-go]'); if (g) { tab = g.dataset.tabGo; syncSubtabs(); return render(); }
    const b = e.target.closest('.person, .m-photo'); if (b) openPerson(b.dataset.id);
  });
  [['#fGoalF', GOALS], ['#fKidsF', KIDS], ['#fSmokeF', SMOKE], ['#fDrinkF', CHOICES.drink.o]].forEach(([sel, o]) =>
    $(sel).insertAdjacentHTML('beforeend', Object.entries(o).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')));
  ['#fGoalF', '#fKidsF', '#fSmokeF', '#fDrinkF', '#fOnline', '#fPhoto', '#fVerified'].forEach(sel => $(sel).addEventListener('change', render));
  ['#fMin', '#fAgeFrom', '#fAgeTo', '#fCityF'].forEach(s => $(s).addEventListener('input', () => { $('#minOut').textContent = $('#fMin').value; render(); }));
  // «Лайки» — группа: «Меня лайкнули», «Я лайкнул», «Избранное»; верхняя вкладка подсвечена, пока открыта любая из них
  const LIKE_GROUP = ['admirers', 'likes', 'favs'];
  const syncSubtabs = () => {
    const grp = LIKE_GROUP.includes(tab);
    document.querySelectorAll('#subtabs button').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === tab || (grp && x.dataset.tab === 'admirers')));
    document.querySelectorAll('#subtabs2 button').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === tab));
    $('#subtabs2').hidden = !grp || view !== 'likes';
  };
  document.querySelectorAll('#subtabs button, #subtabs2 button').forEach(b => b.addEventListener('click', () => {
    if (b.closest('#subtabs') && LIKE_GROUP.includes(tab) && b.dataset.tab === 'admirers') return;
    tab = b.dataset.tab; syncSubtabs(); render();
  }));

  // Симпатия: дневной лимит без VIP, взаимность в демо зависит от совместимости.
  function sendLike(p, res, box, inDialog) {
    if (!isVip() && likesUsed() >= FREE_LIKES) {
      box.innerHTML = `<div class="pay-msg">Сегодня вы уже отправили ${FREE_LIKES} симпатий. Завтра лимит обновится, а с VIP-статусом ограничений нет.<button class="btn rose" type="button" ${inDialog ? 'data-shop-in' : 'data-shop'}="vip" style="justify-self:start">Подключить VIP</button></div>`;
      return false;
    }
    if (!isVip()) store.set('likesToday', { d: today(), n: likesUsed() + 1 });
    likes.add(p.id);
    if (LIVE.on) { save(); LIVE.like(p, res); return true; }
    if (p.likesYou < res.total / 100 - .15) {
      matches.add(p.id);
      addEvent('match', p.id, `Взаимная симпатия: ${p.name}. Можно написать первым.`);
      celebrate(p, res.total);
    } else toast(`Симпатия отправлена. Сообщим, когда ${p.name} ответит.`);
    save();
    return true;
  }


  /* ---------- совпадение дня и число дня ---------- */
  // Личное число дня: число судьбы плюс цифры сегодняшней даты, сведённые к одной цифре.
  const DAY_TEXT = {
    1: 'День начинаний: напишите первым тому, кто давно нравится.',
    2: 'День партнёрства: хорошо отвечать на сообщения и договариваться о встрече.',
    3: 'День лёгкости: шутите, делитесь фото и историями.',
    4: 'День порядка: обновите анкету и добавьте свежие фото.',
    5: 'День перемен: загляните в анкеты из других городов.',
    6: 'День заботы: тёплое слово или подарок сработают лучше всего.',
    7: 'День тишины: присмотритесь к тем, кто вам уже ответил.',
    8: 'День решений: смело предлагайте встречу.',
    9: 'День завершений: отпустите старое и освободите место новому.'
  };
  function dayNumber(birth) {
    const t = new Date(), lp = lifePath(parse(birth));
    let n = lp + digitSum(`${t.getDate()}${t.getMonth() + 1}${t.getFullYear()}`);
    while (n > 9) n = digitSum(n);
    return n;
  }
  const hashStr = str => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  // Приглашение окном (23.12.2026): почта есть не у всех, поэтому зовём на самом сайте. Три случая — нет анкеты, нет фото,
  // не участвует в «Паре недели»; каждое окно показываем один раз (lvc.callSeen) и только когда ничего другого не открыто.
  const CALLS = {
    join: ['Осталось заполнить анкету', 'Вы вошли, но анкеты пока нет, поэтому другие люди вас не видят. Имя, дата рождения и город — это одна минута.', 'Заполнить анкету'],
    photo: ['Осталось добавить фото', 'С фото можно участвовать в «Паре недели»: каждую среду мы находим участникам по одному человеку, самому совместимому по дате рождения. Это бесплатно.', 'Добавить фото'],
    weekly: ['Выберем вам пару недели', 'Каждую среду в 17:00 по Москве мы находим участникам по одному человеку, самому совместимому по дате рождения. Это бесплатно, выйти можно в любой момент.', 'Участвовать'],
  };
  const callKind = () => (!LIVE.on || !LIVE.authed ? '' : browsing() ? 'join' : !LIVE.me ? '' : !myPhotos.length ? 'photo' : !LIVE.me.weekly && !LIVE.weeklyPair ? 'weekly' : '');
  let callTimer = 0;
  function inviteSoon(delay = 2500, tries = 60) {
    clearTimeout(callTimer);
    callTimer = setTimeout(() => {
      const kind = callKind(), seen = store.get('callSeen', {});
      if (!kind || seen[kind]) return;
      const busy = document.hidden || document.querySelector('dialog[open]') || document.body.classList.contains('join-open') || !$('#call').hidden || !$('#matchFx').hidden
        || document.documentElement.classList.contains('cookie-open') || document.activeElement?.matches('input, select, textarea') || view === 'messages' && document.body.classList.contains('in-app');
      if (busy) { if (tries > 0) inviteSoon(4000, tries - 1); return; }
      store.set('callSeen', { ...seen, [kind]: 1 });
      goal('call_' + kind);
      const [title, text, btn] = CALLS[kind];
      $('#dlgBody').innerHTML = `<div class="head"><h3>${title}</h3><button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
        <p>${text}</p><div class="actions"><button class="btn" type="button" data-close>Не сейчас</button><button class="btn rose" type="button" data-act="call">${btn}</button></div>`;
      showDialog(act => {
        if (act !== 'call') return;
        $('#dlg').close();
        if (kind === 'join') return openJoin();
        if (kind === 'photo') { setView('me'); return $('#mpInput').click(); }
        goal('weekly_on');
        LIVE.settings({ weekly: true }).then(() => { if (LIVE.me?.weekly) toast('Вы участвуете. Ждите пару в среду.'); render(); });
      });
    }, delay);
  }
  // «Пара недели» (23.12.2026, server/weekly.mjs): раз в неделю один человек из участников. Только живой режим.
  function weeklyHtml(all) {
    if (!LIVE.on || !LIVE.authed || !LIVE.me) return '';
    const head = '<span class="k">Пара недели</span>', w = LIVE.weeklyPair;
    if (w && !blocked.has(w.id)) {
      const p = all.find(x => x.id === w.id) || person(w.id), pic = p.media?.[0];
      if (p && p.name !== '…') return `<div class="alert-box wk"><button class="wk-ph" type="button" data-open="${p.id}" aria-label="Открыть анкету">${pic ? `<img src="${pic.poster || pic.src}" alt="">` : ''}</button>
        <div class="wk-t">${head}<p><b data-raw>${esc(p.name)}</b> <b data-raw>${w.pct}%</b></p><p>Мы выбрали вас друг для друга на эту неделю. Напишите первым — это бесплатно.</p></div>
        <button class="btn rose" type="button" data-open="${p.id}">Открыть анкету</button></div>`;
    }
    if (!LIVE.me.weekly) return `<div class="alert-box wk"><div class="wk-t">${head}<p>Каждую среду в 17:00 по Москве мы выбираем вам одного человека, самого совместимого среди участников. Это бесплатно.</p></div>
      <button class="btn rose" type="button" data-weekly-on>Участвовать</button></div>`;
    return `<div class="alert-box wk"><div class="wk-t">${head}<p>Вы участвуете. Подбор — в среду в 17:00 по Москве. Если подходящего человека не найдётся, попробуем через неделю.</p>
      ${myPhotos.length ? '' : '<p><b>Добавьте фото: без него подбор вас пропустит.</b></p>'}</div>
      <button class="btn rose" type="button" data-invite>Позвать друга</button></div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-weekly-on]'); if (!b) return;
    goal('weekly_on'); b.disabled = true;
    LIVE.settings({ weekly: true }).then(() => { if (LIVE.me?.weekly) toast('Вы участвуете. Ждите пару в среду.'); render(); });
  });
  function renderDaily(all) {
    const box = $('#daily'), u = store.get('user');
    box.hidden = tab !== 'feed';
    if (box.hidden) return;
    const n = dayNumber(u.birth);
    const fresh = all.filter(p => !likes.has(p.id) && !passes.has(p.id) && !matches.has(p.id) && showcase(p) && p.media?.[0]?.src);
    // Сначала анкеты, где на главном фото есть лицо; остальные — следом, если место осталось (решение владельца 23.12.2026).
    const nf = p => (p.media[0].noFace ? 1 : 0), faceFirst = arr => [...arr].sort((a, b) => nf(a) - nf(b));
    const pool = faceFirst(fresh.some(inAgeWindow) ? fresh.filter(inAgeWindow) : fresh).slice(0, 20);
    // Подбор на сегодня (17.12.2026, как ежедневный подбор у Teamo): до 8 самых совместимых анкет с фото,
    // каждый день новый порядок из лучших 16; на карточке — процент и одна строка «почему вы совпадаете».
    const best = [...pool].sort((a, b) => nf(a) - nf(b) || b.res.total - a.res.total).slice(0, 16);
    const seed = hashStr(today() + u.birth);
    const picks = best.map((p, i) => ({ p, k: hashStr(seed + ':' + p.id) % 1000 - (16 - i) * 20 })).sort((a, b) => nf(a.p) - nf(b.p) || a.k - b.k).slice(0, 8).map(x => x.p)
      .sort((a, b) => nf(a) - nf(b) || b.res.total - a.res.total);
    const why = p => { const top = p.res.parts.filter(x => x.why).sort((a, b) => b.v - a.v)[0]; return top.key === 'arc' ? `<span>Аркан пары</span> ${top.v}%` : esc(top.why); };
    box.innerHTML = weeklyHtml(all) + `<div class="day"><span class="k">Ваше число дня</span><p style="margin-top:.4rem"><b class="num">${n}</b>${DAY_TEXT[n]}</p></div>` +
      (picks.length ? `<div class="dsel"><div class="dsel-h"><span class="k">Подбор на сегодня</span><span class="dsel-n">обновляется каждый день</span></div>
        <div class="dsel-row">${picks.map(p => `<button class="dsel-card" type="button" data-open="${p.id}" aria-label="${esc(p.name)}${ageTxt(p)}, совместимость ${p.res.total}%">
          <span class="dsel-ph"><img src="${p.media[0].poster || p.media[0].src}" alt="" loading="lazy"><span class="dsel-pct">${p.res.total}%</span></span>
          <b${LIVE.on ? ' data-raw' : ''}>${esc(p.name)}${ageTxt(p)}</b><span class="dsel-why">${why(p)}</span></button>`).join('')}</div></div>` : '');
  }

  /* ---------- «Знакомства»: анкеты по одной ---------- */
  function renderGame(all) {
    const queue = all.filter(p => !likes.has(p.id) && !passes.has(p.id));
    const next = queue[0], after = queue[1];
    const pics = p => p.media.map(m => m.poster || m.src).filter(Boolean);
    const card = (p, back) => {
      const z = zodiac(parse(p.birth)), ph = pics(p);
      return `<div class="game-card${back ? ' back' : ''}"${back ? ' aria-hidden="true"' : ''} data-i="0">
        <div class="gc-photo"><img src="${ph[0]}" alt=""></div>
        ${ph.length > 1 ? `<div class="gc-bars" aria-hidden="true">${ph.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
        ${back ? '' : `<button class="gc-tap prev" type="button" data-game="prev" aria-label="Предыдущее фото"></button><button class="gc-tap next" type="button" data-game="next" aria-label="Следующее фото"></button>`}
        <span class="stamp like" aria-hidden="true">Нравится</span><span class="stamp nope" aria-hidden="true">Нет</span>
        <span class="pct">${p.res.total}%</span>
        <div class="gc-info"><b>${onlineDot(p)}${p.name}${ageTxt(p)}</b><p${LIVE.on ? ' data-raw' : ''}>${p.city}, ${z.name}.${p.goal ? ` ${GOALS[p.goal]}.` : ''} ${esc(p.about)}</p>${commonInterests(p, store.get('user')).length ? `<p class="gc-common">Общие интересы: ${commonInterests(p, store.get('user')).join(', ')}</p>` : ''}${back ? '' : `<button class="gc-more" type="button" data-game="open" aria-label="Открыть анкету: ${p.name}">i</button>`}</div>
      </div>`;
    };
    $('#game').innerHTML = next ? `<div class="deck">${after ? card(after, true) : ''}${card(next)}</div>
        <div class="gc-actions">
          <button class="round no" type="button" data-game="pass" aria-label="Пропустить">✕</button>
          <button class="round info" type="button" data-game="open" aria-label="Подробнее">i</button>
          <button class="round yes" type="button" data-game="like" aria-label="Нравится">♥</button>
        </div>
        <div id="gameMsg" aria-live="polite"></div>` : `<div class="empty"><p style="margin-inline:auto;color:var(--ink);font-weight:600">Анкеты по этим условиям закончились.</p><p style="margin-inline:auto">Выберите другой город, смягчите фильтры или зайдите завтра.</p></div>`;
    $('#game').dataset.id = next ? next.id : '';
  }
  function gameAct(act) {
    const p = PEOPLE.find(x => x.id === $('#game').dataset.id); if (!p) return;
    if (act === 'open') return openPerson(p.id);
    if (act === 'prev' || act === 'next') {
      const c = $('#game .game-card:not(.back)'), ph = p.media.map(m => m.poster || m.src).filter(Boolean);
      const i = Math.max(0, Math.min(ph.length - 1, +c.dataset.i + (act === 'next' ? 1 : -1)));
      c.dataset.i = i; c.querySelector('.gc-photo img').src = ph[i];
      c.querySelectorAll('.gc-bars i').forEach((b, k) => b.classList.toggle('on', k === i));
      return;
    }
    if (act === 'pass') { doPass(p.id); return render(); }
    if (sendLike(p, resOf(store.get('user').birth, p), $('#gameMsg'), false)) render();
  }
  // карточка улетает влево или вправо, потом срабатывает то же, что и кнопки
  function flyOut(act) {
    const c = $('#game .game-card:not(.back)');
    if (!c || matchMedia('(prefers-reduced-motion: reduce)').matches) return gameAct(act);
    const dir = act === 'like' ? 1 : -1;
    c.style.setProperty(act === 'like' ? '--like' : '--nope', 1);
    c.classList.add('gone'); c.style.transform = `translate(${dir * 140}%, 4%) rotate(${dir * 22}deg)`;
    setTimeout(() => gameAct(act), 170);
  }
  let drag = null, dragMoved = false;
  $('#game').addEventListener('pointerdown', e => {
    const c = e.target.closest('.game-card:not(.back)'); if (!c || e.button) return;
    drag = { c, x: e.clientX, y: e.clientY, dx: 0 }; dragMoved = false;
  });
  $('#game').addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragMoved && Math.abs(dx) < 8) return;
    if (!dragMoved) { dragMoved = true; drag.c.classList.add('dragging'); drag.c.setPointerCapture(e.pointerId); }
    drag.dx = dx;
    drag.c.style.transform = `translate(${dx}px, ${dy * 0.25}px) rotate(${dx / 18}deg)`;
    drag.c.style.setProperty('--like', Math.max(0, Math.min(1, dx / 110)));
    drag.c.style.setProperty('--nope', Math.max(0, Math.min(1, -dx / 110)));
  });
  const dragEnd = () => {
    if (!drag) return;
    const { c, dx } = drag; drag = null;
    c.classList.remove('dragging');
    if (Math.abs(dx) > 110) return flyOut(dx > 0 ? 'like' : 'pass');
    c.style.transform = ''; c.style.setProperty('--like', 0); c.style.setProperty('--nope', 0);
  };
  $('#game').addEventListener('pointerup', dragEnd);
  $('#game').addEventListener('pointercancel', dragEnd);
  $('#game').addEventListener('click', e => {
    if (dragMoved) { dragMoved = false; return; }
    const b = e.target.closest('[data-game]'); if (!b) return;
    const act = b.dataset.game;
    // кнопки срабатывают сразу (по ним кликают быстро и подряд), улетает карточка при свайпе и стрелках
    gameAct(act);
  });
  // стрелки на клавиатуре: ← пропустить, → нравится
  document.addEventListener('keydown', e => {
    if ($('#game').hidden || !document.body.classList.contains('in-app') || $('#dlg').open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowLeft') flyOut('pass');
    if (e.key === 'ArrowRight') flyOut('like');
  });

  // guestBirth: анкета открыта из карусели до регистрации, совместимость считаем с датой из калькулятора
  function openPerson(id, guestBirth) {
    const u = store.get('user'), p = person(id);
    if (LIVE.on && !guestBirth) LIVE.visit(id);
    const res = p.synth ? p.guestRes : resOf(guestBirth || u.birth, p), f = factsOf(p.birth), age = ageOf(p.birth);
    const liked = likes.has(id), matched = matches.has(id);
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.6rem">${p.name}${ageTxt(p)}${p.vip ? ' <span class="vip-badge">VIP</span>' : ''}</h3>
        <div class="sub" style="color:var(--muted)">${onlineDot(p)}${p.online ? 'в сети, ' : ''}${p.city}${p.verified ? ', фото проверено' : ''}</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      ${galleryHtml(p.media)}
      ${p.about ? `<p class="about"${LIVE.on ? ' data-raw' : ''}>${esc(p.about)}</p>` : ''}
      ${detailsHtml(p, guestBirth ? null : u)}
      <div class="facts" style="display:flex;flex-wrap:wrap;gap:.4rem"><span class="chip">${f.z.glyph} ${f.z.name}</span>${p.synth || p.hideAge ? '' : `<span class="chip">Число ${f.life}</span>`}${p.hideAge ? '' : `<span class="chip">${f.e.name}</span>`}${p.synth || p.hideAge ? '' : `<span class="chip">Аркан ${f.arc}</span>`}</div>
      <div style="display:flex;align-items:baseline;gap:.6rem"><span style="font-family:var(--font-display);font-size:3rem;line-height:1">${res.total}%</span><span style="color:var(--muted)">${verdictOf(res.total)}</span></div>
      <div class="breakdown">${res.parts.map(x => `<div class="item"><span class="t">${x.t}</span><span class="v">${x.v}</span><span class="meter"><i style="width:${x.v}%;background:${x.c}"></i></span><span class="why">${x.why}</span></div>`).join('')}</div>
      ${res.arc ? `<div class="arcana"><div class="num">${res.pairArcanum}</div><div><b>Аркан вашей пары: ${res.arc[0]}</b><p style="color:var(--muted);font-size:.93rem">${res.arc[1]}</p></div></div>` : '<p class="note">Человек скрыл возраст, поэтому подробности расчёта не показываем.</p>'}
      ${!guestBirth && !p.synth && !p.hideAge && LIVE.on && LIVE.authed && valid(u?.birth) ? `<div class="pp-buy"><button class="btn ghost" type="button" data-act="pairbuy"><span>Полный разбор вашей пары</span> · ${rub(SHOP.pair_report.price)}</button><span>15 разделов: сильные стороны, ссоры, деньги и быт, удачные месяцы</span></div>` : ''}
      ${guestBirth ? '' : `<div class="giftbox">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:1rem"><b>Подарок</b><span style="color:var(--muted);font-size:.9rem">Монет: ${wallet().coins}</span></div>
        ${sentGifts[id] ? `<p style="color:var(--muted);font-size:.9rem">Вы подарили: <span class="sent-gifts">${sentGifts[id].map(g => GIFTS.find(x => x[0] === g)[1]).join('')}</span></p>` : ''}
        <div class="gifts" style="margin-top:.5rem">${GIFTS.map(g => `<button class="gift" type="button" data-gift="${g[0]}" aria-label="Подарить: ${g[2]}, ${g[3]} монет"><span class="g">${g[1]}</span>${g[3]} монет</button>`).join('')}</div>
      </div>`}
      <div id="likeMsg" aria-live="polite"></div>
      ${!guestBirth && !matched && !canWrite(id) && !vipMayWrite(id) ? `<p class="note" style="margin:.4rem 0">${(person(id)?.writes === 'mutual') ? 'Этот человек принимает сообщения только при взаимной симпатии.' : 'Этот человек принимает сообщения без взаимной симпатии только при совместимости от 70%.'}</p>` : ''}
      <div class="actions">
        ${guestBirth ? '' : `<button class="btn" type="button" data-act="friend" ${fr.list.includes(id) || fr.out.includes(id) ? 'disabled' : ''}>${fr.list.includes(id) ? 'В друзьях' : fr.out.includes(id) ? 'Заявка отправлена' : fr.in.includes(id) ? 'Принять в друзья' : 'Добавить в друзья'}</button>`}
        ${!guestBirth && !matched && canWrite(id) ? `<button class="btn" type="button" data-act="write">Написать</button>` : ''}
        ${guestBirth ? `<a class="btn rose" href="#join" data-act="join">${browsing() ? 'Заполнить анкету, чтобы познакомиться' : 'Зарегистрироваться, чтобы познакомиться'}</a>` : matched ? `<button class="btn rose" type="button" data-act="write">Написать сообщение</button>` :
          liked ? `<button class="btn" type="button" disabled>Симпатия отправлена</button>` :
          `<button class="btn" type="button" data-act="pass">Пропустить</button><button class="btn rose" type="button" data-act="like">Нравится</button>`}
      </div>
      ${guestBirth ? '' : `<div class="safety"><button class="linkish" type="button" data-act="fav" aria-pressed="${favs.has(id)}">${favs.has(id) ? '★ В избранном' : '☆ В избранное'}</button><button class="linkish" type="button" data-act="report">Пожаловаться</button><button class="linkish" type="button" data-act="block">Заблокировать</button></div>`}`;
    const dlg = $('#dlg');
    showDialog(act => {
      if (act === 'like') {
        if (sendLike(p, res, $('#likeMsg'), true)) { dlg.close(); render(); }
      } else if (act === 'pass') { doPass(id); dlg.close(); render(); }
      else if (act === 'write') { dlg.close(); setView('messages', { thread: id }); }
      else if (act === 'friend') { friendAction(id, fr.in.includes(id) ? 'accept' : 'add'); openPerson(id); }
      else if (act === 'join') { dlg.close(); }
      else if (act === 'pairbuy') openPartnerPairBuy(p);
      else if (act === 'fav') { favs.has(id) ? favs.delete(id) : favs.add(id); store.set('favs', [...favs]); toast(favs.has(id) ? `${p.name} в избранном.` : `${p.name} убран(а) из избранного.`); openPerson(id); render(); }
      else if (act === 'report') openReport(id);
      else if (act === 'block') blockPerson(id);
    });
    $('#dlgBody').onclick = e => {
      if (e.target.closest('[data-shop-in]')) return openShop(e.target.closest('[data-shop-in]').dataset.shopIn);
      const gb = e.target.closest('[data-gift]'); if (!gb) return;
      const g = GIFTS.find(x => x[0] === gb.dataset.gift), w = wallet();
      if (!w.full && w.coins < g[3]) return openShop('coins', `Для подарка «${g[2]}» нужно ${g[3]} монет, у вас ${w.coins}.`);
      if (LIVE.on) return LIVE.gift(id, g, p);
      w.coins -= g[3]; saveWallet(w);
      (sentGifts[id] = sentGifts[id] || []).push(g[0]); store.set('gifts', sentGifts);
      addEvent('gift', id, `Вы подарили ${p.name}: ${g[1]} ${g[2]}.`);
      toast(`Подарок «${g[2]}» отправлен. ${p.name} увидит его в своей анкете.`);
      openPerson(id); renderWallet();
    };
  }



  /* ---------- право знать, что о вас хранится (ст. 14 152-ФЗ) ---------- */
  async function exportMyData() {
    if (LIVE.on) { location.href = '/api/account/export'; return; }
    // демо: всё лежит в этом браузере — собираем localStorage и фото
    const data = { exportedAt: new Date().toISOString(), note: 'Демо-версия: данные хранятся только в этом браузере.', items: {} };
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('lvc.')) data.items[k.slice(4)] = store.get(k.slice(4)); } } catch {}
    data.items.photos = myPhotos.length; data.items.posts = myPosts;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'lyubov-v-cifrah-data.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Файл с вашими данными скачан.');
  }

  /* ---------- уведомления браузера и установка как приложения ---------- */
  async function setSysNotify(box) {
    if (!box.checked) { store.set('sysNotify', false); if (LIVE.on) LIVE.pushOff(); return; }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') { box.checked = false; return toast('Уведомления запрещены в настройках браузера.'); }
    store.set('sysNotify', true);
    if (LIVE.on) LIVE.pushOn();
    toast('Уведомления включены.');
  }
  function sysNotify(msg) {
    if (!document.hidden || !store.get('sysNotify') || !('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification(tr('Любовь в цифрах'), { body: tr(msg), icon: 'icons/icon-192.png', tag: 'lvc' }); } catch {}
  }
  let installEvt = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'settings' && document.body.classList.contains('in-app')) renderSettings(); });
  addEventListener('appinstalled', () => { installEvt = null; toast('Приложение установлено.'); });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  function appInstallHtml() {
    if (standalone()) return '<p class="note">Сайт открыт как приложение.</p>';
    if (installEvt) return '<p class="note">Иконка «Любовь в цифрах» появится на экране телефона или компьютера, сайт будет открываться без адресной строки.</p><div class="row"><button class="btn rose" type="button" id="installBtn">Установить приложение</button></div>';
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return '<p class="note">На iPhone и iPad: откройте сайт в Safari, нажмите «Поделиться» и выберите «На экран Домой».</p>';
    return '<p class="note">Откройте сайт в Chrome, Яндекс Браузере или Edge и выберите в меню «Установить приложение» или «Добавить на главный экран».</p>';
  }
  async function installApp() { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; renderSettings(); }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) onLoad(() => navigator.serviceWorker.register('sw.js').catch(() => {}));

  /* ---------- жалобы и блокировка ---------- */
  const REASONS = [['fake', 'Фейковая анкета или чужие фото'], ['scam', 'Просит деньги, мошенничество'], ['rude', 'Оскорбления, грубость'], ['photos', 'Непристойные фото'], ['minor', 'Похоже, что младше 18 лет'], ['other', 'Другое']];
  function openReport(id) {
    const p = person(id);
    $('#dlgBody').innerHTML = `
      <div class="head"><div><h3 style="font-size:1.5rem">Жалоба на анкету</h3><div style="color:var(--muted)">${p.name}. Модератор проверит анкету в течение суток, человек не узнает, кто пожаловался.</div></div>
        <button class="x" type="button" aria-label="Закрыть" data-close>×</button></div>
      <form id="reportForm" class="reasons">
        ${REASONS.map(([k, t], i) => `<label><input type="radio" name="reason" value="${k}" ${i ? '' : 'checked'}> ${t}</label>`).join('')}
        <label for="reportText" class="sr">Подробности</label><textarea id="reportText" rows="3" maxlength="1000" placeholder="Подробности (необязательно)"></textarea>
        <label style="border:0;padding:.2rem 0"><input type="checkbox" id="reportBlock" checked> Заодно заблокировать</label>
        <div class="actions"><button class="btn" type="button" data-close>Отмена</button><button class="btn rose" type="submit">Отправить жалобу</button></div>
      </form>`;
    showDialog(null);
    $('#reportForm').onsubmit = async e => {
      e.preventDefault();
      const reason = $('#reportForm [name=reason]:checked').value, text = $('#reportText').value.trim(), alsoBlock = $('#reportBlock').checked;
      if (LIVE.on && !await LIVE.call('POST', '/api/report', { id, reason, text })) return;
      $('#dlg').close();
      if (alsoBlock) await blockPerson(id, true);
      toast('Спасибо! Жалоба отправлена модераторам.');
    };
  }
  async function blockPerson(id, silent) {
    const p = person(id);
    if (!silent && !await ask(`Заблокировать ${p.name}? Анкета пропадёт из поиска, сообщений и ленты, а вы — у этого человека.`, 'Заблокировать')) return;
    if (LIVE.on && !await LIVE.call('POST', '/api/block', { id })) return;
    blocked.add(id); store.set('blocked', [...blocked]);
    matches.delete(id); likes.delete(id); save();
    fr.list = without(fr.list, id); fr.in = without(fr.in, id); fr.out = without(fr.out, id); saveFr();
    delete unread[id]; if (thread === id) thread = null; saveChats();
    if ($('#dlg').open) $('#dlg').close();
    if (!silent) toast(`${p.name} заблокирован(а). Снять блокировку можно в «Настройках».`);
    if (document.body.classList.contains('in-app')) setView(view, { keepScroll: true });
    renderCarousel(); renderCities();
  }
  async function unblockPerson(id) {
    if (LIVE.on && !await LIVE.call('POST', '/api/unblock', { id })) return;
    blocked.delete(id); store.set('blocked', [...blocked]);
    toast('Блокировка снята.'); renderSettings(); renderCarousel(); renderCities();
  }

  /* ---------- взаимная симпатия: праздник с сердечками ---------- */
  function celebrate(p, pct) {
    const fx = $('#matchFx'), u = store.get('user');
    fx.innerHTML = `<div class="mf-card" role="dialog" aria-modal="true" aria-labelledby="mfTitle">
        <div class="mf-avas">${avatar(u, true, myPhotos[0]?.src)}${avatar(p, true, p.media[0]?.src)}<span class="mf-heart" aria-hidden="true">♥</span></div>
        <h2 id="mfTitle">Взаимно!</h2>
        <p>Вы и ${p.name} понравились друг другу${pct ? `. Совместимость ${pct}%` : ''}. Самое время написать первым.</p>
        <div class="actions"><button class="btn rose" type="button" data-mf="write">Написать</button><button class="btn" type="button" data-mf="close">Продолжить</button></div>
      </div>`;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const colors = ['#d93a63', '#f0638a', '#7a4fd1', '#2f6fd6', '#e8a21f'];
      for (let i = 0; i < 28; i++) {
        const h = document.createElement('span'); h.className = 'fx-heart'; h.textContent = i % 4 ? '♥' : '❤'; h.setAttribute('aria-hidden', 'true');
        h.style.cssText = `left:${Math.random() * 100}%;--s:${14 + Math.random() * 26}px;--c:${colors[i % colors.length]};--d:${2.6 + Math.random() * 2}s;--delay:${Math.random() * .9}s;--x:${(Math.random() - .5) * 160}px;--r:${(Math.random() - .5) * 120}deg`;
        fx.appendChild(h);
      }
    }
    fx.hidden = false;
    fx.querySelector('[data-mf=write]').focus();
    fx.onclick = e => {
      const b = e.target.closest('[data-mf]');
      if (!b && e.target !== fx) return;
      fx.hidden = true; fx.innerHTML = '';
      if (b?.dataset.mf === 'write') { if ($('#dlg').open) $('#dlg').close(); setView('messages', { thread: p.id }); }
    };
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#matchFx').hidden) $('#matchFx').click(); });

  /* ---------- разделы кабинета ---------- */
  const VIEWS = { likes: 'Симпатии', messages: 'Сообщения', guests: 'Гости', services: 'Сервисы', help: 'Помощь', search: 'Поиск', friends: 'Друзья', events: 'События', feed: 'Лента', settings: 'Настройки', me: 'Моя страница', menu: 'Главное меню' };
  let view = store.get('view', 'search');
  function setView(v, opts = {}) {
    if (!VIEWS[v]) v = 'search';
    view = v; store.set('view', v);
    if (v !== 'messages') document.body.classList.remove('in-chat');
    const listView = v === 'search' || v === 'likes' || v === 'guests';
    document.querySelectorAll('.side [data-view], .tabbar [data-view], .more-sheet [data-view]').forEach(b => b.setAttribute('aria-current', b.dataset.view === v ? 'page' : 'false'));
    const inMore = ['menu', 'guests', 'friends', 'events', 'feed', 'services', 'settings', 'help'].includes(v);
    $('.tabbar [data-more]').setAttribute('aria-current', inMore ? 'page' : 'false');
    closeMore();
    document.querySelectorAll('#app .view').forEach(sec => { sec.hidden = sec.dataset.v !== (listView ? 'list' : v); });
    if (listView) {
      if (v === 'search') tab = 'feed';
      else if (v === 'guests') tab = 'guests';
      else if (!['game', 'likes', 'matches', 'admirers', 'favs'].includes(tab)) tab = 'game';
      $('#listTitle').textContent = VIEWS[v];
      $('#subtabs').hidden = v !== 'likes';
      syncSubtabs(); render();
    } else { updateCounters(); renderPhotoline(candidates()); }
    if (v === 'messages') renderMessages(opts.thread);
    if (v === 'friends') renderFriends();
    if (v === 'events') { renderEvents(); store.set('eventsSeen', Date.now()); updateCounters(); }
    if (v === 'feed') renderPosts();
    if (v === 'services') renderServices();
    if (v === 'settings') renderSettings();
    if (v === 'menu') renderMenu();
    if (v === 'me') renderMeProgress();
    if (!opts.keepScroll) window.scrollTo(0, 0);
  }
  document.querySelector('.side').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-goto]'); if (b) { if ($('#dlg').open) $('#dlg').close(); setView(b.dataset.goto, { thread: b.dataset.thread }); } });
  // Главное меню: плитки разделов, как в приложениях знакомств
  const MENU_ICONS = {
    likes: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    messages: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 8 8 6 8-6"/>',
    friends: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.9-3 3-4.5 5.5-4.5s4.6 1.5 5.5 4.5"/><circle cx="17" cy="10" r="2.4"/><path d="M16.5 14.6c2.2 0 3.6 1.2 4.3 3.6"/>',
    guests: '<path d="M4 9c2-2.2 5-2.6 8-1 3-1.6 6-1.2 8 1v2.5c0 3-2.2 4.5-4.5 4.5-1.6 0-2.4-1-3.5-1s-1.9 1-3.5 1C6.2 16 4 14.5 4 11.500z"/><circle cx="8.7" cy="11.7" r="1"/><circle cx="15.3" cy="11.7" r="1"/>',
    events: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z"/><path d="M10 21h4"/>',
    services: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
    feed: '<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M9 9h6M9 13h6M9 17h3"/>',
    help: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.5 9.500a2.5 2.5 0 1 1 3.5 2.300c-.7.4-1 .9-1 1.700M12 17h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.600l2.1 2.100M16.3 16.300l2.1 2.100M18.4 5.600l-2.1 2.100M7.7 16.300l-2.1 2.1"/>'
  };
  function renderMenu(all = candidates()) {
    const box = $('#menuBox'); if (!box) return;
    const u = store.get('user'), w = wallet(), online = PEOPLE.filter(p => p.online && visible(p)).length;
    const counts = { likes: admirersN(all), guests: guestsN(all), messages: Object.values(unread).reduce((a, b) => a + b, 0), friends: fr.in.length, events: events.filter(ev => ev.t > store.get('eventsSeen', 0)).length };
    const tiles = ['likes', 'search', 'messages', 'friends', 'guests', 'events', 'services', 'feed', 'help', 'settings'];
    box.innerHTML = `<button class="menu-me" type="button" data-view="me">${avatar(u, false, myPhotos[0]?.src)}<span><b>${esc(u.name)}</b><span class="menu-link">Мой профиль ›</span>
        <span class="menu-coins">${isVip() ? 'VIP · ' : ''}Монет: <b>${w.coins}</b></span></span></button>
      ${online ? `<p class="menu-online"><b data-raw>${online}</b> человек онлайн</p>` : ''}
      <div class="menu-grid">${tiles.map(v => `<button class="menu-tile" type="button" data-view="${v}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MENU_ICONS[v]}</svg><span>${VIEWS[v]}</span>${counts[v] ? `<b class="menu-n">${counts[v]}</b>` : ''}</button>`).join('')}</div>`;
  }
  document.addEventListener('click', e => { const b = e.target.closest('#menuBox [data-view]'); if (b) setView(b.dataset.view); });
  function updateCounters(all = candidates()) {
    const set = (v, n) => document.querySelectorAll(`.side-nav [data-view="${v}"] .n, .tabbar [data-view="${v}"] .n, .more-sheet [data-view="${v}"] .n`).forEach(el => { el.textContent = n || ''; });
    set('likes', admirersN(all));
    set('guests', guestsN(all));
    set('messages', Object.values(unread).reduce((a, b) => a + b, 0));
    set('friends', fr.in.length);
    const seen = store.get('eventsSeen', 0);
    set('events', events.filter(ev => ev.t > seen).length);
    // на «Меню» — сумма цифр на его плитках (сообщения считает своя кнопка внизу)
    const more = admirersN(all) + guestsN(all) + fr.in.length + events.filter(ev => ev.t > seen).length;
    $('.tabbar [data-more] .n').textContent = more || '';
  }
  const ago = t => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'только что';
    if (m < 60) return `${m} мин назад`;
    if (m < 24 * 60) return `${Math.round(m / 60)} ч назад`;
    return new Date(t).toLocaleDateString(loc(), { day: 'numeric', month: 'long' });
  };
  // В живом режиме человек может ещё не быть в списке (написал из другого города) — показываем заглушку и догружаем.
  // Разбор с человеком: у скрывшего возраст его считает сервер (hres), у остальных — браузер.
  const resOf = (mine, p) => p.hres || compat(mine, p.birth);
  const person = id => PEOPLE.find(p => p.id === id) || (LIVE.on && id && id !== 'support' ? LIVE.stub(id) : undefined);
  const avatarOf = id => id === 'support' ? '<div class="ava sup-ava" aria-hidden="true">♥</div>' : avatar(person(id), false, person(id).media[0].src);
  const notice = msg => { if (store.get('notify', true)) toast(msg); sysNotify(msg); };

  /* ---------- события ---------- */
  const events = store.get('events', []);
  function addEvent(type, id, text) {
    events.unshift({ t: Date.now(), type, id, text });
    events.length = Math.min(events.length, 100);
    store.set('events', events);
    if (document.body.classList.contains('in-app')) { if (view === 'events') renderEvents(); updateCounters(); }
  }
  const EV_ICON = { like: '♥', guest: '👁', match: '💞', gift: '🎁', friend: '🤝', message: '✉', pay: '★', boost: '⬆', info: 'i' };
  function renderEvents() {
    const seen = store.get('eventsSeen', 0), vip = isVip();
    $('#eventsBox').innerHTML = events.length ? events.map(ev => {
      const p = ev.id && ev.id !== 'support' ? person(ev.id) : null;
      // кто лайкнул и кто заходил — видно только с VIP
      const hidden = (ev.type === 'like' || ev.type === 'guest') && !vip;
      const text = hidden ? (ev.type === 'like' ? 'Кто-то поставил вам симпатию.' : 'Кто-то посмотрел вашу анкету.') : ev.text;
      const btn = hidden ? '<button class="btn" type="button" data-shop="vip">Узнать с VIP</button>'
        : ev.type === 'message' ? `<button class="btn" type="button" data-goto="messages" data-thread="${ev.id}">Открыть</button>`
        : p ? `<button class="btn" type="button" data-open="${p.id}">Анкета</button>` : '';
      return `<li class="${ev.t > seen ? 'new' : ''}"><span class="ic" aria-hidden="true">${EV_ICON[ev.type] || 'i'}</span><span class="et">${esc(text)}<time>${ago(ev.t)}</time></span>${btn}</li>`;
    }).join('') : '<li>Событий пока нет.</li>';
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openPerson(b.dataset.open); });

  /* ---------- сообщения ---------- */
  const chats = store.get('chats', {}), unread = store.get('unread', {});
  const saveChats = () => { store.set('chats', chats); store.set('unread', unread); };
  // Писать без взаимности можно любому, если человек это разрешил («Кто может мне писать»: все / только взаимные / совместимость от 70%)
  const vipMayWrite = id => { const p = person(id), w = p?.writes || 'all'; return w === 'all' || (w === 'compat70' && (p.res?.total ?? 0) >= 70); };
  const canWrite = id => id === 'support' || matches.has(id) || fr.list.includes(id) || (chats[id] || []).length > 0 || vipMayWrite(id);
  const REPLIES = ['Привет! Приятно познакомиться 😊', 'Ого, у нас и правда высокая совместимость!', 'Привет! Как проходит день?', 'А какой у тебя знак по восточному календарю?', 'Люблю прогулки по вечерам. А ты?', 'Интересно, а чем ты занимаешься?', 'Давай как-нибудь выпьем кофе ☕', 'Я тоже верю, что числа не врут)'];
  let thread = null, chatTab = 'all';
  const nameOf = id => id === 'support' ? 'Поддержка «Любовь в цифрах»' : person(id).name;
  function renderMessages(open) {
    if (open) { thread = open; if (!chats[open]) chats[open] = []; }
    if (thread && (!canWrite(thread) || blocked.has(thread))) thread = null;
    if (replyTo && replyTo.thread !== thread) replyTo = null;
    if (thread) { if (LIVE.on && unread[thread]) LIVE.call('POST', '/api/messages/read', { with: thread }); delete unread[thread]; saveChats(); }
    const ids = [...new Set(['support', ...Object.keys(chats), ...matches])].filter(id => id === 'support' || (person(id) && !blocked.has(id)));
    const last = id => (chats[id] || []).slice(-1)[0];
    ids.sort((a, b) => (last(b)?.t || 0) - (last(a)?.t || 0));
    const shown = chatTab === 'unread' ? ids.filter(id => unread[id]) : ids;
    const unreadN = ids.filter(id => unread[id]).length;
    const tabs = `<div class="tabs chat-tabs" role="tablist" aria-label="Диалоги"><button role="tab" type="button" data-chat-tab="all" aria-selected="${chatTab === 'all'}">Все</button><button role="tab" type="button" data-chat-tab="unread" aria-selected="${chatTab === 'unread'}">Непрочитанные${unreadN ? `<span class="count">${unreadN}</span>` : ''}</button></div>`;
    const row = id => {
      const p = id === 'support' ? null : person(id), l = last(id);
      return `<button class="dialog-item${unread[id] ? ' is-new' : ''}" type="button" data-thread="${id}" aria-current="${id === thread}">
        ${avatarOf(id)}<span class="di"><b>${p ? `${esc(p.name)}${ageTxt(p)}${onlineDot(p)}` : nameOf(id)}</b>${p ? `<span class="di-city"${LIVE.on ? ' data-raw' : ''}>${esc(p.city || '')}</span>` : ''}<span class="di-last">${l ? (l.me ? 'Вы: ' : '') + preview(l, id) : (matches.has(id) ? 'Взаимная симпатия, напишите первым' : 'Напишите первым')}</span></span>
        ${unread[id] ? `<span class="un">${unread[id]}</span>` : ''}</button>`;
    };
    const list = tabs + (shown.length ? shown.map(row).join('') : '<p class="dialogs-empty">Непрочитанных сообщений нет.</p>');
    const msgs = thread ? (chats[thread] || []).map(msgHtml).join('') : '';
    $('#chat').classList.toggle('has-thread', Boolean(thread));
    document.body.classList.toggle('in-chat', Boolean(thread));
    fitChatViewport();
    $('#chat').innerHTML = `<div class="dialogs">${list}</div>
      <div class="thread">${thread ? `
        <div class="thread-head"><button class="btn back" type="button" data-back aria-label="К диалогам">‹</button>${avatarOf(thread)}<b>${nameOf(thread)}</b>
          ${thread !== 'support' ? `<span class="tools"><button class="btn" type="button" data-call="audio" aria-label="Аудиозвонок" title="Аудиозвонок">📞</button><button class="btn" type="button" data-call="video" aria-label="Видеозвонок" title="Видеозвонок">📹</button><button class="btn" type="button" data-open="${thread}">Анкета</button><button class="btn" type="button" data-report="${thread}" aria-label="Пожаловаться" title="Пожаловаться">⚑</button></span>` : ''}</div>
        <div class="msgs" id="msgs">${msgs || '<p class="thread-empty">Напишите первое сообщение. Можно начать с вашей совместимости.</p>'}</div>
        <div>${thread !== 'support' && !(chats[thread] || []).some(m => m.me) ? `<div class="icebreakers" data-raw><span class="k">${tr('Не знаете, с чего начать? Нажмите на подсказку:')}</span>${icebreakers(thread).map(t => `<button type="button" data-ice>${esc(t)}</button>`).join('')}</div>` : ''}<div class="typing" id="typing"></div><div class="rec-bar" id="recBar" hidden><span class="dot"></span><span id="recTime">0:00</span><span>Идёт запись. Нажмите ещё раз, чтобы отправить.</span><button class="linkish" type="button" id="recCancel">Отмена</button></div>
          <div class="reply-bar" id="replyBar"${replyTo ? '' : ' hidden'}>${replyBarHtml()}</div>
          <form class="send" id="sendForm"><div class="send-tools" id="sendTools" hidden><button class="btn icon" type="button" id="stickerBtn" aria-label="Стикеры" title="Стикеры" aria-expanded="false"><span class="ic">😊</span><span>Стикеры</span></button>${LIVE.on && thread !== 'support' ? `<button class="btn icon" type="button" id="photoBtn" aria-label="${tr('Отправить фото')}" title="${tr('Отправить фото')}"><span class="ic">📷</span><span>Фото</span></button><input type="file" id="photoFile" accept="image/jpeg,image/png,image/webp,image/*" hidden>` : ''}<button class="btn icon" type="button" id="micBtn" aria-label="Записать голосовое сообщение" title="Голосовое сообщение"><span class="ic">🎤</span><span>Голосовое</span></button></div><div class="send-row"><button class="btn icon" type="button" id="plusBtn" aria-label="Вложения: стикеры, фото, голос" aria-expanded="false" aria-controls="sendTools">＋</button><label for="msgText" class="sr">Сообщение</label><input id="msgText" maxlength="1000" autocomplete="off" placeholder="Сообщение"><button class="btn rose" type="submit" aria-label="Отправить">Отправить</button></div></form>
          <div class="stickers" id="stickers" hidden>${STICKERS.map(x => `<button type="button" data-sticker="${x}" aria-label="Стикер ${x}">${x}</button>`).join('')}</div>
          <div class="send-err" id="sendErr" role="alert"></div></div>`
      : '<div class="thread-empty">Выберите диалог слева. Написать новому человеку можно из его анкеты, кнопка «Написать».</div>'}</div>`;
    const box = $('#msgs'); if (box) {
      box.scrollTop = box.scrollHeight;
      // фото догружаются позже и сдвигают ленту: после загрузки снова прокручиваем вниз
      box.querySelectorAll('.msg-img img').forEach(im => { if (!im.complete) im.addEventListener('load', () => { box.scrollTop = box.scrollHeight; }, { once: true }); });
    }
    updateCounters();
  }
  $('#chat').addEventListener('click', e => {
    const ct = e.target.closest('[data-chat-tab]'); if (ct) { chatTab = ct.dataset.chatTab; return renderMessages(thread); }
    const d = e.target.closest('.dialog-item'); if (d) return renderMessages(d.dataset.thread);
    const c = e.target.closest('[data-call]'); if (c && thread) return startCall(thread, c.dataset.call === 'video');
    const rp = e.target.closest('[data-report]'); if (rp) return openReport(rp.dataset.report);
    if (e.target.closest('#plusBtn')) { const t = $('#sendTools'), on = t.hidden; t.hidden = !on; $('#plusBtn').setAttribute('aria-expanded', on); return; }
    if (e.target.closest('#micBtn')) return toggleRec();
    if (e.target.closest('#photoBtn')) return $('#photoFile').click();
    const ph = e.target.closest('[data-photo]'); if (ph) return openChatPhoto(ph.dataset.photo, ph.dataset.who);
    if (e.target.closest('#stickerBtn')) { const box = $('#stickers'), on = box.hidden; box.hidden = !on; $('#stickerBtn').setAttribute('aria-expanded', on); return; }
    const st = e.target.closest('[data-sticker]'); if (st) { $('#msgText').value = st.dataset.sticker; $('#stickers').hidden = true; return $('#sendForm').requestSubmit(); }
    if (e.target.closest('#recCancel')) return stopRec(true);
    const rb = e.target.closest('[data-reply]'); if (rb) return startReply(rb.dataset.reply);
    if (e.target.closest('[data-reply-cancel]')) { replyTo = null; $('#replyBar').hidden = true; $('#replyBar').innerHTML = ''; return $('#msgText').focus(); }
    const go = e.target.closest('[data-quote]');
    if (go) {
      const el = [...document.querySelectorAll('#msgs [data-mid]')].find(x => x.dataset.mid === go.dataset.quote);
      if (!el) return toast(tr('Это сообщение уже не в ленте переписки.'));
      el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); return;
    }
    const ice = e.target.closest('[data-ice]'); if (ice) { $('#msgText').value = ice.textContent; $('#msgText').focus(); return; }
    if (e.target.closest('[data-back]')) { thread = null; renderMessages(); }
  });
  // Свайп пузыря вправо на телефоне — «Ответить», как в мессенджерах.
  let swipe = null;
  $('#chat').addEventListener('touchstart', e => {
    const el = e.target.closest('.msg[data-mid]'); if (!el || e.touches.length > 1 || e.target.closest('audio, button')) return;
    swipe = { el, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
  }, { passive: true });
  $('#chat').addEventListener('touchmove', e => {
    if (!swipe) return;
    const dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y;
    if (!swipe.on && (Math.abs(dy) > 12 || dx < -8)) { swipe = null; return; }
    if (dx > 12) swipe.on = true;
    if (swipe.on) { swipe.dx = Math.max(0, Math.min(dx, 70)); swipe.el.style.transform = `translateX(${swipe.dx}px)`; }
  }, { passive: true });
  const endSwipe = () => {
    if (!swipe) return;
    const { el, dx } = swipe; swipe = null;
    el.style.transition = 'transform .2s ease-out'; el.style.transform = '';
    setTimeout(() => { el.style.transition = ''; }, 220);
    if (dx >= 55) startReply(el.dataset.mid);
  };
  $('#chat').addEventListener('touchend', endSwipe);
  $('#chat').addEventListener('touchcancel', () => { if (swipe) { swipe.dx = 0; endSwipe(); } });
  $('#chat').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#msgText'), text = input.value.trim(); if (!text || !thread) return;
    const id = thread, bad = msgBlocked(id, text);
    if (bad) { $('#sendErr').textContent = bad; return; }
    $('#sendErr').textContent = '';
    if (LIVE.on) return LIVE.sendText(id, text, replyTo && replyTo.thread === id ? replyTo : null);
    const reply = takeReply(id);
    chats[id].push({ me: 1, text, t: Date.now(), ...(reply ? { reply } : {}) }); saveChats(); renderMessages(); $('#msgText').focus();
    // демо-ответ собеседника
    const replies = chats[id].filter(m => !m.me).length;
    if (id !== 'support' && replies > 0 && Math.random() > .7) return;
    setTimeout(() => { if (thread === id && $('#typing')) $('#typing').textContent = `${nameOf(id)} печатает…`; }, 500);
    setTimeout(() => {
      const answer = id === 'support' ? 'Спасибо! Мы получили сообщение и ответим в течение дня.' : REPLIES[(replies + id.length) % REPLIES.length];
      chats[id].push({ me: 0, text: answer, t: Date.now() });
      const watching = view === 'messages' && thread === id && document.body.classList.contains('in-app');
      if (!watching) { unread[id] = (unread[id] || 0) + 1; addEvent('message', id, `${nameOf(id)}: «${answer}»`); notice(`Новое сообщение от ${nameOf(id)}`); }
      saveChats();
      if (view === 'messages' && document.body.classList.contains('in-app')) renderMessages(); else updateCounters();
    }, 1800 + Math.random() * 1200);
  });


  // Сообщение в ленте диалога: текст, голосовое или отметка о звонке.
  const fmtDur = sec => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
  const timeOf = t => new Date(t).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  // стикер — сообщение из одного-трёх эмодзи, показываем крупно
  const STICKERS = ['😊', '😍', '🥰', '😘', '😂', '😉', '🤗', '😎', '🙈', '🤩', '😇', '🥺', '🔥', '❤️', '💘', '💌', '💋', '💐', '🌹', '🌸', '☕', '🍷', '🥂', '🍕', '🎉', '👍', '🙏', '🤝', '🌙', '✨'];
  const STICKER_RX = /^(?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*){1,3}$/u;
  // Похоже на спам (зовут в мессенджер, называют цену) — сервер помечает первые сообщения; прячем, пока вы не ответили или не нажали «Показать»
  const spamShown = new Set(store.get('spamShown', []));
  const spamHidden = (m, id = thread) => m.spam && !m.me && !spamShown.has(m.id) && !(chats[id] || []).some(x => x.me);
  // «Ответить на сообщение»: ключ сообщения — id с сервера или время (в демо).
  const mkey = m => m.id ?? m.t;
  let replyTo = null; // { thread, id, me, text }
  const quoteText = q => q.text === '🎤' ? tr('Голосовое сообщение') : q.text === '📷' ? tr('Фото') : q.text === '📞' ? tr('Звонок') : q.text;
  const quoteWho = q => q.me ? tr('Вы') : nameOf(thread);
  function quoteHtml(q) {
    const orig = (chats[thread] || []).find(x => mkey(x) === q.id), hidden = orig && spamHidden(orig);
    return `<button type="button" class="msg-quote" data-quote="${esc(String(q.id))}"><b>${esc(quoteWho(q))}</b><span${q.me ? ' data-raw' : ''}>${hidden ? tr('Сообщение скрыто') : esc(quoteText(q))}</span></button>`;
  }
  function takeReply(id) {
    const r = replyTo && replyTo.thread === id ? replyTo : null; replyTo = null;
    return r && { id: r.id, me: r.me, text: r.text };
  }
  function startReply(key) {
    const m = (chats[thread] || []).find(x => String(mkey(x)) === String(key)); if (!m) return;
    const text = m.kind === 'voice' ? '🎤' : m.kind === 'image' ? '📷' : m.kind === 'call' ? '📞' : (m.text || '').slice(0, 140);
    replyTo = { thread, id: mkey(m), me: Boolean(m.me), text };
    const bar = $('#replyBar'); if (!bar) return;
    bar.hidden = false; bar.innerHTML = replyBarHtml(); $('#msgText').focus();
  }
  const replyBarHtml = () => replyTo ? `<div><b>${esc(quoteWho(replyTo))}</b><span${replyTo.me ? ' data-raw' : ''}>${esc(quoteText(replyTo))}</span></div><button type="button" data-reply-cancel aria-label="${tr('Отменить ответ')}">×</button>` : '';
  // Галочки как в мессенджерах: одна — отправлено, две — доставлено, две синие — прочитано. В поддержку и в демо их нет.
  const TICK = { sent: ['✓', 'Отправлено'], delivered: ['✓✓', 'Доставлено'], read: ['✓✓', 'Прочитано'] };
  const ticksHtml = m => { const t = m.me && m.st && TICK[m.st]; return t ? `<span class="tick ${m.st}" role="img" aria-label="${tr(t[1])}" title="${tr(t[1])}">${t[0]}</span>` : ''; };
  const metaHtml = m => `<span class="meta"><time>${timeOf(m.t)}</time>${ticksHtml(m)}${m.kind === 'call' ? '' : `<button type="button" class="msg-rep" data-reply="${esc(String(mkey(m)))}" aria-label="${tr('Ответить')}" title="${tr('Ответить')}">↩</button>`}</span>`;
  function msgHtml(m) {
    if (spamHidden(m)) return `<div class="msg spam"><span>Сообщение скрыто: похоже на рекламу или приглашение в другой мессенджер.</span>
      <span class="spam-act"><button class="linkish" type="button" data-spam-show="${m.id}">Показать</button><button class="linkish" type="button" data-spam-report="${m.id}">Пожаловаться</button></span><time>${timeOf(m.t)}</time></div>`;
    const q = m.reply ? quoteHtml(m.reply) : '', key = esc(String(mkey(m)));
    if (!m.kind && STICKER_RX.test(m.text || '')) return `<div class="msg sticker${m.me ? ' mine' : ''}" data-mid="${key}">${q}<span data-raw>${esc(m.text)}</span>${metaHtml(m)}</div>`;
    if (m.kind === 'image') return `<div class="msg photo${m.me ? ' mine' : ''}" data-mid="${key}">${q}<button type="button" class="msg-img" data-photo="${esc(m.src)}" data-who="${m.me ? '' : esc(thread)}" aria-label="${tr('Открыть фото')}"><img src="${esc(m.src)}" alt="${tr('Фото')}" loading="lazy" decoding="async"></button>${m.text ? `<span${m.me ? ' data-raw' : ''}>${esc(m.text)}</span>` : ''}${metaHtml(m)}</div>`;
    const body = m.kind === 'voice' ? `<audio controls preload="none" src="${m.src}"></audio><span style="font-size:.8rem;opacity:.75">Голосовое, ${fmtDur(m.dur || 0)}</span>`
      : m.kind === 'call' ? `<span class="call-log">${m.dur ? `📞 Звонок, ${fmtDur(m.dur)}` : '📞 Звонок без ответа'}</span>` : esc(m.text);
    return `<div class="msg${m.me ? ' mine' : ''}" data-mid="${key}">${q}${m.kind ? body : `<span${m.me ? ' data-raw' : ''}>${body}</span>`}${metaHtml(m)}</div>`;
  }
  document.addEventListener('click', async e => {
    const show = e.target.closest('[data-spam-show]'), rep = e.target.closest('[data-spam-report]');
    if (show) { spamShown.add(+show.dataset.spamShow); store.set('spamShown', [...spamShown].slice(-500)); return renderMessages(); }
    if (!rep || !thread) return;
    const m = (chats[thread] || []).find(x => x.id === +rep.dataset.spamReport);
    rep.disabled = true;
    if (LIVE.on && !await LIVE.call('POST', '/api/report', { id: thread, reason: 'scam', text: `Спам в сообщении: ${(m?.text || '').slice(0, 900)}` })) { rep.disabled = false; return; }
    toast('Жалоба отправлена. Модератор проверит переписку.');
  });
  const preview = (m, id) => spamHidden(m, id) ? 'Сообщение скрыто' : m.kind === 'voice' ? 'Голосовое сообщение' : m.kind === 'image' ? '📷 ' + tr('Фото') + (m.text ? ': ' + esc(m.text) : '') : m.kind === 'call' ? 'Звонок' : `<bdi${m.me ? ' data-raw' : ''}>${esc(m.text)}</bdi>`;
  // Фильтр от мошенников: номера карт не пропускаем никогда, ссылки и телефоны — пока собеседник ни разу не ответил.
  const CARD_RX = /(?:\d[ -]?){12,18}\d/, LINK_RX = /(https?:\/\/|www\.|t\.me\/|\b[\w-]+\.(ru|рф|com|net|org|su|me|io|info|online|site|app|xyz)\b)/i, PHONE_RX = /\+?\d[\d ()-]{8,}\d/;
  function msgBlocked(id, text) {
    if (CARD_RX.test(text.replace(/[^\d -]/g, ' '))) return 'Номера карт в переписке запрещены: так мы защищаем от мошенников.';
    const replied = id === 'support' || (chats[id] || []).some(m => !m.me);
    if (!replied && (LINK_RX.test(text) || PHONE_RX.test(text))) return 'Ссылки и телефоны можно отправить, когда собеседник вам ответит.';
    return '';
  }
  function pushMine(id, msg) {
    (chats[id] = chats[id] || []).push({ me: 1, t: Date.now(), ...msg });
    saveChats();
    if (view === 'messages' && thread === id) renderMessages();
  }


  /* ---------- нижнее меню на телефоне ---------- */
  // на телефоне клавиатура сжимает видимую область: подгоняем высоту окна переписки, чтобы строка ввода была над клавиатурой
  function fitChatViewport() {
    const vv = window.visualViewport;
    document.documentElement.style.setProperty('--vvh', vv ? vv.height + 'px' : '100dvh');
    if (vv && !fitChatViewport.on) {
      fitChatViewport.on = true;
      const f = () => { fitChatViewport(); const m = document.getElementById('msgs'); if (m && document.body.classList.contains('in-chat')) m.scrollTop = m.scrollHeight; };
      vv.addEventListener('resize', f);
    }
  }
  function openMore() { $('#moreSheet').hidden = false; $('#sheetShade').hidden = false; $('.tabbar [data-more]').setAttribute('aria-expanded', 'true'); $('#moreSheet button').focus(); }
  function closeMore() { $('#moreSheet').hidden = true; $('#sheetShade').hidden = true; $('.tabbar [data-more]').setAttribute('aria-expanded', 'false'); }
  document.querySelector('.tabbar').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-more')) return setView('menu');
    setView(b.dataset.view);
  });
  $('#moreSheet').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('#sheetShade').addEventListener('click', closeMore);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#moreSheet').hidden) closeMore(); });

  /* ---------- фильтры, возраст, «Как считаем» ---------- */
  $('#filtersBtn').addEventListener('click', () => {
    const open = $('#filters').classList.toggle('open');
    $('#filtersBtn').setAttribute('aria-expanded', open);
    $('#filtersBtn').textContent = open ? 'Скрыть фильтры' : 'Фильтры';
  });
  function syncAge(e) {
    const a = $('#fAgeFrom'), b = $('#fAgeTo');
    if (+a.value > +b.value) { if (e && e.target === a) b.value = a.value; else a.value = b.value; }
    $('#ageOut').textContent = `${a.value}–${b.value}`;
    const span = 80 - 18;
    $('#ageFill').style.left = `${(a.value - 18) / span * 100}%`;
    $('#ageFill').style.right = `${(80 - b.value) / span * 100}%`;
  }
  ['#fAgeFrom', '#fAgeTo'].forEach(id => $(id).addEventListener('input', e => { if (e.isTrusted) store.set('ageTouched', 1); syncAge(e); }));
  syncAge();
  $('#howMore').addEventListener('click', () => {
    const open = $('#how').classList.toggle('open');
    $('#howMore').setAttribute('aria-expanded', open);
    $('#howMore').textContent = open ? 'Свернуть' : 'Подробнее о расчёте';
  });

  /* ---------- первые шаги: заполненность анкеты ---------- */
  function profileSteps() {
    const u = store.get('user') || {}, v = verifyState();
    return [
      { done: myPhotos.length > 0, text: 'Добавьте главное фото', act: 'photo', w: 35 },
      { done: Boolean(u.about), text: 'Напишите пару слов о себе', act: 'about', w: 10 },
      { done: Boolean(u.goal) && (u.interests || []).length >= 3, text: 'Укажите цель знакомства и 3 интереса', act: 'about', w: 10 },
      { done: myPhotos.length >= 3, text: 'Добавьте ещё фото (лучше 3 и больше)', act: 'photo', w: 15 },
      { done: v.status === 'approved' || v.status === 'pending', text: 'Подтвердите фото селфи', act: 'verify', w: 20 },
      { done: true, text: 'Дата рождения и город', w: 10 }
    ];
  }
  function progressHtml(compact) {
    const steps = profileSteps(), pct = steps.reduce((a, s) => a + (s.done ? s.w : 0), 0);
    if (pct >= 100) return '';
    const todo = steps.filter(s => !s.done);
    return `<div class="progress-card"><div style="display:flex;justify-content:space-between;gap:1rem;align-items:baseline"><b>Анкета заполнена на ${pct}%</b>${compact ? '<button class="linkish" type="button" data-nudge="hide">Позже</button>' : ''}</div>
      <span class="bar"><i style="width:${pct}%"></i></span>
      <p style="color:var(--muted);font-size:.9rem;margin:0">Анкеты с фото и рассказом о себе получают заметно больше симпатий и ответов.</p>
      <ul>${(compact ? todo.slice(0, 2) : steps).map(s => `<li class="${s.done ? 'done' : ''}"><span>${s.text}</span>${!s.done && s.act ? `<button class="btn" type="button" data-step-act="${s.act}">${s.act === 'photo' ? 'Добавить' : s.act === 'about' ? 'Заполнить' : 'Подтвердить'}</button>` : ''}</li>`).join('')}</ul></div>`;
  }
  const photoNudgeHtml = () => `<div class="photo-nudge"><span class="pn-ava" aria-hidden="true">📷</span>
      <div><b>Добавьте фото</b><p>Сейчас вместо фото у вас число судьбы. Анкеты с фото получают заметно больше симпатий и ответов.</p>
      <div class="pn-act"><button class="btn rose" type="button" data-step-act="photo">Добавить фото</button><button class="linkish" type="button" data-nudge="photo-hide">Позже</button></div></div></div>`;
  function renderNudges() {
    const box = $('#nudges'); if (!box) return;
    const hidden = store.get('nudgeHidden') === today();
    // Без фото анкету почти не замечают: напоминаем в поиске и в колоде, «Позже» прячет до завтра.
    const noPhoto = !myPhotos.length && (tab === 'feed' || tab === 'game') && store.get('photoNudgeHidden') !== today();
    let html = noPhoto ? photoNudgeHtml() : tab === 'feed' && !hidden ? progressHtml(true) : '';
    // мало анкет рядом: в живом режиме зовём друзей
    if (LIVE.on && tab === 'feed' && candidates().length < 12) html += `<div class="invite-card"><b>Вы среди первых на сайте${store.get('user')?.city ? ` в городе ${esc(cityName(store.get('user').city))}` : ''}</b>
      <p style="margin:0;color:var(--muted)">Пока анкет немного. Пригласите друзей и подруг — чем больше людей, тем точнее подбор по дате рождения.</p>
      <p style="margin:0;color:var(--muted)">Когда друг зарегистрируется по вашей ссылке и добавит фото в анкету, вы оба получите 7 дней VIP.</p>
      <button class="btn rose" type="button" data-invite style="justify-self:start">Пригласить друзей</button></div>`;
    box.innerHTML = html;
  }
  function renderMeProgress() { const box = $('#meProgress'); if (box) box.innerHTML = progressHtml(false); renderMyReports(); }
  document.addEventListener('click', async e => {
    const h = e.target.closest('[data-nudge="hide"]'); if (h) { store.set('nudgeHidden', today()); return renderNudges(); }
    if (e.target.closest('[data-nudge="photo-hide"]')) { store.set('photoNudgeHidden', today()); return renderNudges(); }
    const a = e.target.closest('[data-step-act]');
    if (a) {
      const act = a.dataset.stepAct;
      if (act === 'photo') { setView('me'); $('#mpInput').click(); }
      if (act === 'about') startEdit();
      if (act === 'verify') { setView('me'); $('#verifyBox').scrollIntoView({ block: 'center' }); }
      return;
    }
    if (e.target.closest('[data-invite]')) {
      goal('invite_share');
      const url = inviteUrl(), text = tr('Присоединяйся к «Любовь в цифрах» — знакомства по дате рождения');
      if (navigator.share) { try { await navigator.share({ title: tr('Любовь в цифрах'), text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Ссылка скопирована: отправьте её друзьям.'); } catch { ask(`Отправьте друзьям ссылку: ${url}`, 'Готово'); }
    }
  });

  /* ---------- подсказки для первого сообщения ---------- */
  function icebreakers(id) {
    const u = store.get('user'), p = person(id);
    if (!u || !p || !p.birth) return [];
    const r = resOf(u.birth, p), a = factsOf(u.birth), b = factsOf(p.birth);
    const list = [phrase('ice1', `Привет, ${p.name}! У нас совместимость ${r.total}% — проверим, не врут ли цифры?`, { name: p.name, pct: r.total })];
    // общий интерес из анкет — самая живая тема для начала разговора (17.12.2026)
    const common = commonInterests(p, u)[0];
    if (common) list.push(phrase('ice5', `Вижу, ты тоже любишь «${common}» 🙂 Что тебе в этом нравится больше всего?`, { x: tr(common) }));
    if (a.life === b.life) list.push(phrase('ice2', `У нас обоих число судьбы ${a.life} — говорят, такие люди понимают друг друга без слов. Это правда?`, { n: a.life }));
    else list.push(phrase('ice3', `Я ${a.z.name}, а ты ${b.z.name}. Как думаешь, мы сойдёмся?`, { me: tr(a.z.name), you: tr(b.z.name) }));
    if (r.arc) list.push(phrase('ice4', `Наш аркан пары — «${r.arc[0]}». Звучит интригующе 🙂 Как думаешь, что это значит?`, { arc: tr(r.arc[0]) }));
    return list;
  }

  /* ---------- голосовые сообщения ---------- */
  let rec = null, recCancelled = false, recStart = 0, recTimer = 0;
  const MAX_REC = 120;
  const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
  // Фото в переписке: сжимаем до 1280 px (как фото анкеты), подпись берём из строки ввода. Сервер проверяет тип и размер ещё раз.
  $('#chat').addEventListener('change', async e => {
    if (e.target.id !== 'photoFile') return;
    const f = e.target.files[0]; e.target.value = ''; if (!f || !thread) return;
    const err = $('#sendErr'), id = thread, input = $('#msgText'), text = input.value.trim();
    if (!f.type.startsWith('image/')) { err.textContent = tr('Выберите картинку: JPG, PNG или WebP.'); return; }
    if (text && msgBlocked(id, text)) { err.textContent = msgBlocked(id, text); return; }
    err.textContent = ''; const btn = $('#photoBtn'); btn.disabled = true; btn.classList.add('busy');
    try {
      const ok = await LIVE.sendPhoto(id, await toJpeg(f), text, replyTo && replyTo.thread === id ? takeReply(id) : null);
      if (ok && $('#msgText')) $('#msgText').value = '';
    } catch { err.textContent = tr('Не удалось открыть эту картинку. Попробуйте другую.'); }
    finally { const b = $('#photoBtn'); if (b) { b.disabled = false; b.classList.remove('busy'); } }
  });
  // Фото на весь экран; от чужого фото можно пожаловаться. Закрывается по Esc, по нажатию на фон и по кнопке.
  function openChatPhoto(src, who) {
    const o = document.createElement('div'); o.className = 'photo-view'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', tr('Фото'));
    o.innerHTML = `<img src="${esc(src)}" alt="${tr('Фото')}"><div class="pv-bar"><button type="button" class="btn" data-pv-close>${tr('Закрыть')}</button>${who ? `<button type="button" class="btn" data-pv-report>${tr('Пожаловаться на фото')}</button>` : ''}</div>`;
    const close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    o.addEventListener('click', async e => {
      if (e.target.closest('[data-pv-report]')) {
        if (await LIVE.call('POST', '/api/report', { id: who, reason: 'photos', text: `Фото в переписке: ${location.origin}${src}` })) toast(tr('Жалоба отправлена. Модератор проверит переписку.'));
        return close();
      }
      if (e.target === o || e.target.closest('[data-pv-close]')) close();
    });
    document.addEventListener('keydown', onKey); document.body.appendChild(o); o.querySelector('button').focus();
  }
  async function toggleRec() {
    if (rec) return stopRec(false);
    const err = $('#sendErr');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { err.textContent = 'Этот браузер не умеет записывать звук.'; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { err.textContent = 'Нет доступа к микрофону. Разрешите его в настройках браузера.'; return; }
    const id = thread, mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const chunks = [];
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : {});
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop()); clearInterval(recTimer);
      const dur = Math.min(MAX_REC, Math.round((Date.now() - recStart) / 1000)), type = rec.mimeType;
      rec = null; showRec(false);
      if (recCancelled || dur < 1) return;
      const src = await blobToDataUrl(new Blob(chunks, { type }));
      if (LIVE.on) return LIVE.sendVoice(id, src, dur, takeReply(id));
      const reply = takeReply(id);
      pushMine(id, { kind: 'voice', src, dur, ...(reply ? { reply } : {}) });
    };
    recCancelled = false; recStart = Date.now(); rec.start();
    recTimer = setInterval(() => { const sec = (Date.now() - recStart) / 1000; const el = $('#recTime'); if (el) el.textContent = fmtDur(sec); if (sec >= MAX_REC) stopRec(false); }, 250);
    showRec(true); err.textContent = '';
  }
  function stopRec(cancel) { if (!rec) return; recCancelled = cancel; rec.stop(); }
  function showRec(on) {
    const bar = $('#recBar'), mic = $('#micBtn');
    if (bar) bar.hidden = !on;
    if (mic) { mic.classList.toggle('rec', on); mic.setAttribute('aria-label', on ? 'Отправить голосовое сообщение' : 'Записать голосовое сообщение'); }
  }

  /* ---------- звонки: WebRTC, сигналы идут через сервер ---------- */
  const callSt = { peer: null, pc: null, local: null, video: false, callId: '', started: 0, timer: 0, ice: [], incoming: null };
  const ICE = () => LIVE.config.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
  function callUi(id, status, mode) {
    const box = $('#call'), p = person(id);
    box.innerHTML = `<div class="cstage"><video class="remote" id="remoteVideo" autoplay playsinline></video><video class="local" id="localVideo" autoplay playsinline muted ${callSt.video ? '' : 'hidden'}></video>
        <div class="who">${avatar(p, true, p.media[0]?.src)}<b>${p.name}</b><span id="callStatus">${status}</span></div></div>
      <div class="cbar">${mode === 'in'
        ? '<button class="end" type="button" data-cl="decline" aria-label="Отклонить">✕</button><button class="ok" type="button" data-cl="accept" aria-label="Ответить">✓</button>'
        : `<button type="button" data-cl="mute" aria-pressed="false" aria-label="Выключить микрофон">🎙</button>${callSt.video ? '<button type="button" data-cl="cam" aria-pressed="false" aria-label="Выключить камеру">📷</button>' : ''}<button class="end" type="button" data-cl="hangup" aria-label="Завершить звонок">✕</button>`}</div>`;
    box.hidden = false; box.classList.remove('live');
    if (callSt.local) $('#localVideo').srcObject = callSt.local;
    box.querySelector('.cbar button:last-child').focus();
  }
  const setCallStatus = t => { const el = $('#callStatus'); if (el) el.textContent = t; };
  async function getMedia(video) {
    try { return await navigator.mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: 'user', width: { ideal: 1280 } } : false }); }
    catch { toast(video ? 'Нет доступа к камере или микрофону. Разрешите их в настройках браузера.' : 'Нет доступа к микрофону. Разрешите его в настройках браузера.'); return null; }
  }
  async function startCall(id, video) {
    if (callSt.peer) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return toast('Этот браузер не поддерживает звонки.');
    callSt.video = video; callSt.peer = id; callSt.callId = Math.random().toString(36).slice(2);
    callSt.local = await getMedia(video);
    if (!callSt.local) return endCall(false);
    callUi(id, 'Вызываем…', 'out');
    if (!LIVE.on) {
      // демо: соединиться не с кем, показываем, как выглядит звонок
      callSt.timer = setTimeout(() => setCallStatus('Не отвечает. В демо-версии звонки не соединяются: они заработают, когда сайт будет работать на сервере.'), 6000);
      return;
    }
    const pc = makePc(id);
    callSt.local.getTracks().forEach(t => pc.addTrack(t, callSt.local));
    await pc.setLocalDescription(await pc.createOffer());
    LIVE.signal(id, { type: 'offer', sdp: pc.localDescription.sdp, callId: callSt.callId, video });
    callSt.timer = setTimeout(() => { if (!callSt.started) { setCallStatus('Не отвечает.'); LIVE.signal(id, { type: 'hangup', callId: callSt.callId }); setTimeout(() => endCall(false), 2500); } }, 45000);
  }
  function makePc(id) {
    const pc = callSt.pc = new RTCPeerConnection({ iceServers: ICE() });
    pc.onicecandidate = e => e.candidate && LIVE.signal(id, { type: 'ice', candidate: e.candidate.toJSON(), callId: callSt.callId });
    pc.ontrack = e => { const v = $('#remoteVideo'); if (v && v.srcObject !== e.streams[0]) v.srcObject = e.streams[0]; };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !callSt.started) {
        callSt.started = Date.now(); clearTimeout(callSt.timer);
        if (callSt.video) $('#call').classList.add('live');
        callSt.timer = setInterval(() => setCallStatus(fmtDur((Date.now() - callSt.started) / 1000)), 1000);
      }
      if (pc.connectionState === 'failed') { setCallStatus('Связь прервалась.'); setTimeout(() => endCall(true), 1500); }
    };
    return pc;
  }
  async function onSignal(from, d) {
    if (d.type === 'offer') {
      if (callSt.peer) return LIVE.signal(from, { type: 'busy', callId: d.callId });
      callSt.peer = from; callSt.callId = d.callId; callSt.video = Boolean(d.video); callSt.incoming = d; callSt.ice = [];
      callUi(from, d.video ? 'Входящий видеозвонок' : 'Входящий звонок', 'in');
      notice(`Звонок от ${person(from)?.name || ''}`);
      callSt.timer = setTimeout(() => { if (!callSt.started && callSt.incoming) endCall(false); }, 45000);
      return;
    }
    if (from !== callSt.peer || d.callId !== callSt.callId) return;
    if (d.type === 'answer') await callSt.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
    if (d.type === 'ice') { if (callSt.pc?.remoteDescription) await callSt.pc.addIceCandidate(d.candidate).catch(() => {}); else callSt.ice.push(d.candidate); }
    if (d.type === 'hangup' || d.type === 'decline' || d.type === 'busy') { setCallStatus(d.type === 'busy' ? 'Занято.' : d.type === 'decline' ? 'Звонок отклонён.' : 'Звонок завершён.'); setTimeout(() => endCall(false), 1500); }
  }
  async function acceptCall() {
    const d = callSt.incoming, id = callSt.peer; callSt.incoming = null; clearTimeout(callSt.timer);
    callSt.local = await getMedia(callSt.video);
    if (!callSt.local) { LIVE.signal(id, { type: 'decline', callId: callSt.callId }); return endCall(false); }
    callUi(id, 'Соединяем…', 'out');
    const pc = makePc(id);
    callSt.local.getTracks().forEach(t => pc.addTrack(t, callSt.local));
    await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
    for (const c of callSt.ice.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    await pc.setLocalDescription(await pc.createAnswer());
    LIVE.signal(id, { type: 'answer', sdp: pc.localDescription.sdp, callId: callSt.callId });
  }
  function endCall(notify) {
    if (notify && callSt.peer && LIVE.on) LIVE.signal(callSt.peer, { type: 'hangup', callId: callSt.callId });
    const id = callSt.peer, dur = callSt.started ? Math.round((Date.now() - callSt.started) / 1000) : 0;
    clearTimeout(callSt.timer); clearInterval(callSt.timer);
    callSt.local?.getTracks().forEach(t => t.stop()); callSt.pc?.close();
    Object.assign(callSt, { peer: null, pc: null, local: null, started: 0, incoming: null, ice: [] });
    const box = $('#call'); box.hidden = true; box.innerHTML = '';
    if (id && !LIVE.on) pushMine(id, { kind: 'call', dur });
  }
  $('#call').addEventListener('click', e => {
    const b = e.target.closest('[data-cl]'); if (!b) return;
    const act = b.dataset.cl;
    if (act === 'accept') acceptCall();
    if (act === 'decline') { LIVE.on && LIVE.signal(callSt.peer, { type: 'decline', callId: callSt.callId }); endCall(false); }
    if (act === 'hangup') endCall(true);
    if (act === 'mute' || act === 'cam') {
      const on = b.getAttribute('aria-pressed') !== 'true';
      callSt.local?.getTracks().filter(t => t.kind === (act === 'mute' ? 'audio' : 'video')).forEach(t => { t.enabled = !on; });
      b.setAttribute('aria-pressed', on);
    }
  });

  /* ---------- друзья ---------- */
  const fr = { list: store.get('friends', []), in: store.get('friendIn', []), out: store.get('friendOut', []) };
  const saveFr = () => { store.set('friends', fr.list); store.set('friendIn', fr.in); store.set('friendOut', fr.out); };
  const without = (arr, id) => arr.filter(x => x !== id);
  function friendAction(id, act) {
    if (LIVE.on) return LIVE.friend(id, act);
    const p = person(id);
    if (act === 'add' && !fr.list.includes(id) && !fr.out.includes(id)) {
      fr.out.push(id); toast(`Заявка в друзья отправлена: ${p.name}.`);
      // демо: заявку принимают через пару секунд, если человек к вам расположен
      if (p.likesYou < .6) setTimeout(() => {
        if (!fr.out.includes(id)) return;
        fr.out = without(fr.out, id); fr.list.push(id); saveFr();
        addEvent('friend', id, `${p.name} принял(а) вашу заявку в друзья.`); notice(`${p.name} теперь в друзьях`);
        if (view === 'friends' && document.body.classList.contains('in-app')) renderFriends();
      }, 2500);
    }
    if (act === 'accept') { fr.in = without(fr.in, id); fr.list.push(id); addEvent('friend', id, `${p.name} теперь у вас в друзьях.`); toast(`${p.name} теперь в друзьях.`); }
    if (act === 'decline') fr.in = without(fr.in, id);
    if (act === 'cancel') fr.out = without(fr.out, id);
    if (act === 'remove') fr.list = without(fr.list, id);
    saveFr(); updateCounters();
    if (view === 'friends') renderFriends();
  }
  function renderFriends() {
    const card = (id, btns) => { const p = person(id); return `<div class="mini">${avatar(p, false, p.media[0].src).replace('<img', `<img data-open="${id}"`)}
      <div class="mi"><b>${p.name}${ageTxt(p)}</b><span>${p.city}</span></div><div class="ma">${btns}</div></div>`; };
    const block = (title, ids, btns, empty) => `<h3 class="block-h">${title}${ids.length ? ` <span style="color:var(--muted);font-size:1rem">${ids.length}</span>` : ''}</h3>
      ${ids.length ? `<div class="mini-list">${ids.map(id => card(id, btns(id))).join('')}</div>` : `<p class="empty" style="margin:.6rem 0 1.6rem">${empty}</p>`}`;
    $('#friendsBox').innerHTML =
      (fr.in.length ? block('Заявки в друзья', fr.in, id => `<button class="btn rose" type="button" data-fr="accept" data-id="${id}">Принять</button><button class="btn" type="button" data-fr="decline" data-id="${id}">Отклонить</button>`, '') : '') +
      block('Мои друзья', fr.list, id => `<button class="btn" type="button" data-goto="messages" data-thread="${id}">Написать</button><button class="btn" type="button" data-fr="remove" data-id="${id}" aria-label="Удалить из друзей">×</button>`, 'Друзей пока нет. Откройте анкету и нажмите «Добавить в друзья».') +
      (fr.out.length ? block('Отправленные заявки', fr.out, id => `<button class="btn" type="button" data-fr="cancel" data-id="${id}">Отменить</button>`, '') : '');
  }
  $('#friendsBox').addEventListener('click', e => { const b = e.target.closest('[data-fr]'); if (b) friendAction(b.dataset.id, b.dataset.fr); });

  /* ---------- лента ---------- */
  const POST_TEXTS = ['Отличный день: прогулка у реки до самого заката.', 'Кто тоже любит утренний кофе и тишину?', 'Выходные за городом без телефона — лучший отдых.', 'Нашлось новое уютное кафе, ищу компанию на субботу.', 'Посчитали совместимость с друзьями, смеялись весь вечер.', 'Наконец-то дочитана книга, начатая ещё весной.', 'Горы — лучшее лекарство от усталости.', 'Первый снег! Кто со мной на каток?', 'Пирог по бабушкиному рецепту удался.', 'Учусь играть на гитаре, пока получаются только три аккорда.'];
  const DEMO_POSTS = PEOPLE.filter((p, i) => i % 5 === 2).slice(0, 30).map((p, i) => ({
    id: 'd' + i, author: p.id, t: Date.now() - (i * 2.5 + 0.4) * 3600000,
    text: POST_TEXTS[i % POST_TEXTS.length], img: i % 3 === 2 ? null : `media/${SCENES[(i * 7) % SCENES.length]}.jpg`, likes: 3 + (i * 7) % 41
  }));
  let myPosts = [], postImg = null;
  const postLikes = new Set(store.get('postLikes', []));
  function renderPosts() {
    const u = store.get('user');
    const demo = DEMO_POSTS.filter(x => !blocked.has(x.author) && (u.seek === 'a' || person(x.author).g === u.seek));
    const all = [...myPosts.map(x => ({ ...x, mine: true })), ...demo].sort((a, b) => b.t - a.t);
    $('#postsBox').innerHTML = all.map(x => {
      const p = x.mine ? null : person(x.author), liked = postLikes.has(x.id);
      return `<article class="post">
        <div class="post-head">${x.mine ? avatar(u, false, myPhotos[0]?.src) : avatar(p, false, p.media[0].src)}
          ${x.mine ? `<div><b>${esc(u.name)}</b><span>${ago(x.t)}</span></div>` : `<button class="who" type="button" data-open="${p.id}"><b>${p.name}${ageTxt(p)}</b><span>${p.city}, ${ago(x.t)}</span></button>`}</div>
        ${x.text ? `<p${x.mine ? ' data-raw' : ''}>${esc(x.text)}</p>` : ''}
        ${x.img ? `<img class="pi" src="${x.img}" alt="" loading="lazy">` : ''}
        <div class="post-foot"><button type="button" data-plike="${x.id}" aria-pressed="${liked}">♥ ${(x.likes || 0) + (liked ? 1 : 0)}</button>
          ${x.mine ? `<button type="button" data-pdel="${x.id}">Удалить</button>` : `<button type="button" data-open="${p.id}">Анкета</button>`}</div>
      </article>`;
    }).join('');
  }
  $('#postsBox').addEventListener('click', async e => {
    const l = e.target.closest('[data-plike]'), d = e.target.closest('[data-pdel]');
    if (l && LIVE.on) return LIVE.postLike(l.dataset.plike);
    if (d && LIVE.on) { if (await ask('Удалить запись из ленты?', 'Удалить')) LIVE.postDel(d.dataset.pdel); return; }
    if (l) { const id = l.dataset.plike; postLikes.has(id) ? postLikes.delete(id) : postLikes.add(id); store.set('postLikes', [...postLikes]); renderPosts(); }
    if (d && await ask('Удалить запись из ленты?', 'Удалить')) { myPosts = myPosts.filter(x => x.id !== d.dataset.pdel); idb.set('posts', myPosts); renderPosts(); }
  });
  $('#postPhotoBtn').addEventListener('click', () => $('#postPhoto').click());
  $('#postPhoto').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { postImg = await toJpeg(f); $('#postImgPrev').innerHTML = `<img src="${postImg}" alt="Фото к записи">`; $('#postImgPrev').hidden = false; $('#postErr').textContent = ''; }
    catch { $('#postErr').textContent = 'Не удалось открыть файл. Выберите фото в формате JPG или PNG.'; }
  });
  $('#composer').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('#postText').value.trim();
    if (!text && !postImg) { $('#postErr').textContent = 'Напишите текст или добавьте фото.'; return; }
    if (LIVE.on) { const r = await LIVE.call('POST', '/api/posts', { text, dataUrl: postImg || undefined }, $('#postErr')); if (!r) return; myPosts.unshift(LIVE.toPost(r.post)); }
    else { myPosts.unshift({ id: 'm' + Date.now(), t: Date.now(), text, img: postImg, likes: 0 }); await idb.set('posts', myPosts); }
    $('#postText').value = ''; postImg = null; $('#postImgPrev').hidden = true; $('#postErr').textContent = '';
    toast('Запись опубликована в ленте.'); renderPosts();
  });

  /* ---------- настройки ---------- */
  const writePolicyNow = () => (LIVE.on && LIVE.me?.writePolicy) || store.get('writePolicy', 'all');
  function renderSettings() {
    const u = store.get('user'), w = wallet(), vip = isVip(), theme = store.get('theme', '');
    $('#settingsBox').innerHTML = `<div class="settings">
      <section><h3>Анкета</h3><p class="note">${esc(u.name)}, ${ageOf(u.birth)}, ${esc(u.city)}. Ищу: ${{ m: 'мужчину', f: 'девушку', a: 'не важно' }[u.seek]}.</p>
        <div class="row"><button class="btn" type="button" data-set="edit">Изменить анкету</button><button class="btn" type="button" data-set="preview">Посмотреть глазами других</button><button class="btn" type="button" data-view-go="me">Мои фото</button></div></section>
      <section><h3>Приватность</h3>
        ${LIVE.on ? `<label class="opt"><input type="checkbox" data-sw="hidden" ${LIVE.me?.hidden ? 'checked' : ''}> Скрыть мою анкету</label><p class="note">Бесплатно. Вас не будет в поиске, на главной и в подборах. Анкету увидят только друзья и те, с кем у вас взаимная симпатия или переписка.</p>` : ''}
        <label class="opt"><input type="checkbox" data-sw="invisible" ${w.invisible ? 'checked' : ''} ${vip ? '' : 'disabled'}> Невидимка: смотреть анкеты, не попадая в гости</label>
        <label class="opt"><input type="checkbox" data-sw="hideAge" ${w.hideAge ? 'checked' : ''} ${vip ? '' : 'disabled'}> Скрыть возраст в анкете</label>
        ${vip ? '' : '<p class="note">Доступно с VIP-статусом. <button class="btn" type="button" data-shop="vip" style="padding:.3rem .8rem;font-size:.85rem">Подключить VIP</button></p>'}</section>
      <section><h3>Кто может мне писать</h3>
        <label class="opt"><input type="radio" name="wp" value="all" ${writePolicyNow() === 'all' ? 'checked' : ''}> Все: взаимные симпатии, друзья и VIP</label>
        <label class="opt"><input type="radio" name="wp" value="mutual" ${writePolicyNow() === 'mutual' ? 'checked' : ''}> Только при взаимной симпатии и друзья</label>
        <label class="opt"><input type="radio" name="wp" value="compat70" ${writePolicyNow() === 'compat70' ? 'checked' : ''}> Без взаимности — только при совместимости от 70%</label>
        <p class="note">Ответить на ваше сообщение может любой, кому вы написали первым.</p></section>
      <section><h3>Оформление</h3><div class="row">
        <label class="opt"><input type="radio" name="th" value="" ${!theme ? 'checked' : ''}> Как в системе</label>
        <label class="opt"><input type="radio" name="th" value="light" ${theme === 'light' ? 'checked' : ''}> Светлая</label>
        <label class="opt"><input type="radio" name="th" value="dark" ${theme === 'dark' ? 'checked' : ''}> Тёмная</label></div></section>
      <section><h3>Уведомления</h3><label class="opt"><input type="checkbox" data-sw="notify" ${store.get('notify', true) ? 'checked' : ''}> Всплывающие уведомления о сообщениях и друзьях</label>
        ${'Notification' in window ? `<label class="opt"><input type="checkbox" data-sw="sysNotify" ${store.get('sysNotify') && Notification.permission === 'granted' ? 'checked' : ''}> ${LIVE.on && LIVE.config.vapidPublicKey ? 'Уведомления на телефон и компьютер, даже когда сайт закрыт' : 'Уведомления браузера, когда вкладка свёрнута'}</label>` : ''}
        ${LIVE.on ? `<label class="opt"><input type="checkbox" data-sw="notifyEmail" ${LIVE.me?.notifyEmail ? 'checked' : ''}> Письма на почту о взаимных симпатиях и новых сообщениях</label><label class="opt"><input type="checkbox" data-sw="matchAlert" ${LIVE.me?.matchAlert ? 'checked' : ''}> Письмо, когда появится анкета с совместимостью от 85% (не чаще раза в день)</label><label class="opt"><input type="checkbox" data-sw="weekly" ${LIVE.me?.weekly ? 'checked' : ''}> Участвовать в «Паре недели» (подбор по средам)</label>` : ''}</section>
      <section><h3>Заблокированные</h3>${blocked.size ? `<div class="blocked-list">${[...blocked].filter(person).map(id => `<div><span>${person(id).name}, ${person(id).city}</span><button class="btn" type="button" data-unblock="${id}">Разблокировать</button></div>`).join('')}</div>` : '<p class="note">Вы никого не блокировали.</p>'}</section>
      <section><h3>Приложение</h3>${appInstallHtml()}</section>
      <section><h3>Мои данные</h3><p class="note">Можно скачать всё, что сайт хранит о вас: анкету, согласия, симпатии, переписку и покупки.</p><div class="row"><button class="btn" type="button" data-set="export">Скачать мои данные</button>${store.get('cookieOk') ? '<button class="btn" type="button" data-set="cookies">Настройки cookie</button>' : ''}</div></section>
      <section><h3>Аккаунт</h3>${LIVE.on ? `<p class="note">${String(LIVE.me?.email || '').startsWith('+') ? 'Вход по номеру' : 'Вход по почте'} ${esc(LIVE.me?.email || '')}.</p><div class="row"><button class="btn" type="button" data-set="logout">Выйти</button><button class="btn" type="button" data-set="delete">Удалить анкету навсегда</button></div>`
        : '<p class="note">Анкета, фото, переписка и симпатии хранятся в этом браузере.</p><div class="row"><button class="btn" type="button" data-set="logout">Выйти и удалить анкету</button></div>'}</section>
    </div>`;
  }
  $('#settingsBox').addEventListener('click', e => {
    const ub = e.target.closest('[data-unblock]'); if (ub) return unblockPerson(ub.dataset.unblock);
    if (e.target.closest('#installBtn')) return installApp();
    const b = e.target.closest('[data-set], [data-view-go]'); if (!b) return;
    if (b.dataset.viewGo) return setView(b.dataset.viewGo);
    if (b.dataset.set === 'edit') startEdit();
    if (b.dataset.set === 'preview') previewMe();
    if (b.dataset.set === 'logout') $('#navJoin').click();
    if (b.dataset.set === 'delete') LIVE.deleteAccount();
    if (b.dataset.set === 'export') exportMyData();
    if (b.dataset.set === 'cookies') { store.del('cookieOk'); toast('Выбор cookie сброшен: спросим заново при следующем открытии сайта.'); renderSettings(); }
  });
  $('#settingsBox').addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'th') { if (t.value) { document.documentElement.dataset.theme = t.value; store.set('theme', t.value); } else { delete document.documentElement.dataset.theme; store.del('theme'); } return; }
    if (t.name === 'wp') {
      store.set('writePolicy', t.value);
      if (LIVE.on) LIVE.settings({ writePolicy: t.value });
      return toast({ all: 'Писать вам могут все.', mutual: 'Писать вам смогут только при взаимной симпатии.', compat70: 'Без взаимности вам смогут писать только при совместимости от 70%.' }[t.value]);
    }
    if (t.dataset.sw === 'notify') return store.set('notify', t.checked);
    if (t.dataset.sw === 'sysNotify') return setSysNotify(t);
    if (t.dataset.sw === 'notifyEmail') return LIVE.settings({ notifyEmail: t.checked });
    if (t.dataset.sw === 'weekly') { if (t.checked) goal('weekly_on'); return LIVE.settings({ weekly: t.checked }); }
    if (t.dataset.sw === 'matchAlert') { if (t.checked) goal('alert_on'); return LIVE.settings({ matchAlert: t.checked }); }
    if (t.dataset.sw === 'hidden') {
      LIVE.settings({ hidden: t.checked }).then(() => { if (LIVE.me?.hidden !== t.checked) return renderSettings(); renderMe(); toast(t.checked ? 'Анкета скрыта.' : 'Анкета снова видна.'); });
      return;
    }
    if (t.dataset.sw) { const w = wallet(); w[t.dataset.sw] = t.checked; saveWallet(w); if (LIVE.on) LIVE.settings({ [t.dataset.sw]: t.checked });
      toast(t.dataset.sw === 'invisible' ? (t.checked ? 'Невидимка включена.' : 'Невидимка выключена.') : (t.checked ? 'Возраст скрыт в анкете.' : 'Возраст снова виден.')); }
  });

  // Первое посещение кабинета: приветствие поддержки, пара заявок в друзья и событий, чтобы разделы не были пустыми.
  function seedDemo() {
    if (LIVE.on || store.get('seeded')) return;
    const all = candidates(), adm = admirersOf(all), gst = guestsOf(all), now = Date.now();
    chats.support = [{ me: 0, text: 'Добро пожаловать в «Любовь в цифрах»! Здесь можно задать вопрос о сайте, оплате или анкете.', t: now }];
    unread.support = 1; saveChats();
    fr.in = adm.slice(0, 2).map(p => p.id); saveFr();
    const ev = [
      ...gst.slice(0, 3).map((p, i) => ({ t: now - (i + 1) * 47 * 60000, type: 'guest', id: p.id, text: `${p.name} посмотрел(а) вашу анкету.` })),
      ...adm.slice(2, 4).map((p, i) => ({ t: now - (i + 1) * 95 * 60000, type: 'like', id: p.id, text: `${p.name} поставил(а) вам симпатию.` })),
      ...fr.in.map((id, i) => ({ t: now - (i + 1) * 30 * 60000, type: 'friend', id, text: `${person(id).name} хочет добавить вас в друзья.` })),
      { t: now - 1000, type: 'info', id: null, text: 'Анкета создана. Добавьте фото, чтобы вас чаще замечали.' }
    ].sort((a, b) => b.t - a.t);
    events.push(...ev); store.set('events', events);
    store.set('seeded', 1);
  }

  /* ---------- карусель анкет на главной ---------- */
  /* ---------- анкеты по городам ---------- */
  // Числа анкет показываем, только когда их много: «9 анкет» на сайте знакомств отпугивает (решение 02.12.2026).
  function many(n) { return n >= 30; }
  function cnt(n) { return many(n) ? `<span>${n}</span>` : ''; }
  // Кнопки городов; самые большие города первыми.
  function cityChips(list, active) {
    const n = {}; list.forEach(p => { n[p.city] = (n[p.city] || 0) + 1; });
    const own = [...new Set([...CITIES, ...customCities()])].filter(c => n[c]).sort((a, b) => n[b] - n[a]);
    return `<button type="button" data-city="" aria-pressed="${!active}">Весь мир${cnt(list.length)}</button>` +
      own.map(c => `<button type="button" data-city="${esc(c)}" aria-pressed="${active === c}">${esc(cityName(c))}${cnt(n[c])}</button>`).join('');
  }
  let homeCity = store.get('homeCity', ''), homeShown = 12;
  function renderCities() {
    const u = store.get('user'), mine = u ? u.birth : guestBirth();
    const g = u ? u.seek : document.querySelector('[name=cg]:checked').value;
    document.querySelector('#cities .city-tools .seg').style.display = u ? 'none' : '';
    const pool = PEOPLE.filter(p => visible(p) && ageOf(p.birth) >= 18 && (g === 'a' || p.g === g));
    if (homeCity && !pool.some(p => p.city === homeCity)) homeCity = '';
    const list = pool.filter(p => !homeCity || p.city === homeCity)
      .map(p => ({ p, pct: pctOf(mine, p) }))
      .sort((a, b) => (u ? 0 : b.p.hasPhoto - a.p.hasPhoto) || (b.pct ?? 0) - (a.pct ?? 0));
    $('#cities').hidden = !pool.length && !u;
    $('#cityBirthBox').hidden = Boolean(u);
    if (!u && document.activeElement !== $('#cityBirth')) $('#cityBirth').value = guestBirth();
    $('#homeCities').innerHTML = cityChips(pool, homeCity);
    $('#cityCount').textContent = many(list.length) ? `${list.length} анкет${homeCity ? `, ${homeCity}` : ''}` : '';
    $('#cityGrid').innerHTML = list.slice(0, homeShown).map(({ p, pct }) => {
      const z = zodiac(parse(p.birth));
      return `<button class="slide" type="button" data-id="${p.id}" aria-label="${p.name}${ageTxt(p)}, ${p.city}${pct !== null ? `, совместимость ${pct}%` : ''}">
        <img src="${p.media[0].src}" alt="" loading="lazy"><span class="shade"></span>
        ${pct !== null ? `<span class="pct">${pct}%</span>` : ''}
        ${p.media.some(m => m.type === 'video') ? `<span class="badge vid">${ICON_PLAY}видео</span>` : ''}
        <span class="info"><b>${p.name}${ageTxt(p)}</b><span>${p.city}</span><br><span>${z.name}</span></span>
      </button>`;
    }).join('');
    $('#cityMore').hidden = list.length <= homeShown;
    $('#homeCities').querySelectorAll(':scope > *').forEach((el, i) => el.style.setProperty('--n', i));
    $('#cityGrid').querySelectorAll('.slide').forEach((el, i) => el.style.setProperty('--n', i));
  }
  $('#homeCities').addEventListener('click', e => { const b = e.target.closest('[data-city]'); if (!b) return; homeCity = b.dataset.city; store.set('homeCity', homeCity); homeShown = 12; renderCities(); });
  // «Анкеты в моём городе» на первом экране: город из анкеты, иначе последний выбранный; без него — список всех городов на выбор
  $('#mxCity')?.addEventListener('click', e => {
    // Есть настоящие анкеты — ведём к блоку «Уже на сайте» прямо на главной.
    if (!$('#live').hidden) { e.preventDefault(); $('#live').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    const u = store.get('user');
    if (u && u.city) homeCity = u.city;
    homeShown = 12; renderCities();
  });
  document.querySelectorAll('[name=cg]').forEach(r => r.addEventListener('change', () => { homeShown = 12; renderCities(); }));
  $('#cityMore').addEventListener('click', () => { homeShown += 12; renderCities(); });
  $('#cityGrid').addEventListener('click', e => {
    const b = e.target.closest('.slide'); if (!b) return;
    if (store.get('user')) openPerson(b.dataset.id);
    else openGuest(b.dataset.id);
  });
  $('#appCities').addEventListener('click', e => { const b = e.target.closest('[data-city]'); if (!b) return; $('#fCityF').value = b.dataset.city; render(); });

  /* ---------- «Уже на сайте»: настоящие анкеты из города сразу под первым экраном ---------- */
  // Город посетителя без сторонних сервисов: из анкеты, из прошлого выбора или по часовому поясу браузера.
  const TZ_CITY = { 'Europe/Moscow': 'Москва', 'Asia/Yekaterinburg': 'Екатеринбург', 'Asia/Novosibirsk': 'Новосибирск', 'Europe/Samara': 'Самара',
    'Asia/Omsk': 'Омск', 'Asia/Krasnoyarsk': 'Красноярск', 'Asia/Irkutsk': 'Иркутск', 'Asia/Vladivostok': 'Владивосток', 'Europe/Kaliningrad': 'Калининград',
    'Europe/Volgograd': 'Волгоград', 'Asia/Barnaul': 'Барнаул', 'Asia/Tomsk': 'Томск', 'Asia/Yakutsk': 'Якутск', 'Asia/Almaty': 'Алматы',
    'Asia/Tashkent': 'Ташкент', 'Europe/Kyiv': 'Киев', 'Europe/Kiev': 'Киев', 'Europe/Minsk': 'Минск' };
  const tzCity = () => { try { return TZ_CITY[Intl.DateTimeFormat().resolvedOptions().timeZone] || ''; } catch { return ''; } };
  let liveCity = '';
  // Дата рождения гостя (из блока «Уже на сайте» или калькулятора) — чтобы проценты были честно про него.
  const guestBirth = () => { const b = store.get('guestBirth', ''); return valid(b) && ageOf(b) >= 18 ? b : ''; };
  function renderLive() {
    const pool = LIVE.on ? PEOPLE.filter(p => visible(p) && ageOf(p.birth) >= 18 && p.city) : [];
    $('#live').hidden = !pool.length;
    // Анализ сайта, п. 10 (03.12.2026): честное число анкет на первом экране — только от 30, как числа в городах (many()).
    const hc = $('#hCount'); if (hc) { hc.hidden = !many(pool.length); hc.querySelector('b').textContent = pool.length; }
    $('#liveHi').hidden = $('#fillBar').hidden = !browsing();
    if (!pool.length) return;
    const counts = {};
    pool.forEach(p => { counts[p.city] = (counts[p.city] || 0) + 1; });
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const u = store.get('user');
    liveCity = [liveCity, u?.city, store.get('liveCity'), tzCity()].find(c => c && counts[c]) || top[0];
    $('#liveCities').innerHTML = [liveCity, ...top.filter(c => c !== liveCity)].slice(0, 6)
      .map(c => `<button type="button" data-city="${esc(c)}" aria-pressed="${c === liveCity}">${esc(cityName(c))}${many(counts[c]) ? `<small>${counts[c]}</small>` : ''}</button>`).join('');
    const list = pool.filter(p => p.city === liveCity).sort((a, b) => (b.hasPhoto - a.hasPhoto) || (b.online - a.online));
    // Процент — только с датой из своей анкеты: у гостя в калькуляторе может стоять чужая дата-пример.
    const online = list.filter(p => p.online).length, mine = u ? u.birth : guestBirth();
    $('#liveBirthBox').hidden = Boolean(u);
    if (!u && document.activeElement !== $('#liveBirth')) $('#liveBirth').value = guestBirth();
    const fmt = (k, ru, n) => phrase(k, ru, { n }).replace('{n}', n);
    $('#liveCount').innerHTML = [many(list.length) ? fmt('liveCount', 'Анкет в этом городе: {n}', list.length) : '',
      online ? `<b>${fmt('liveOnline', 'сейчас на сайте: {n}', online)}</b>` : ''].filter(Boolean).join(' · ');
    $('#liveGrid').innerHTML = list.slice(0, browsing() ? 12 : 8).map(p => {
      const pct = pctOf(mine, p);
      return `<button class="mx-live-card" type="button" data-id="${esc(p.id)}" aria-label="${esc(p.name)}${ageTxt(p)}, ${esc(cityName(p.city))}">
        ${p.online ? '<i aria-hidden="true"></i>' : ''}<img src="${esc(p.media[0].src)}" alt="" loading="lazy">
        ${pct !== null ? `<span class="mx-live-pct">${pct}%</span>` : ''}<span><b>${esc(p.name)}${ageTxt(p)}</b>${zodiac(parse(p.birth)).name}</span></button>`;
    }).join('');
    const more = $('#liveMore');
    more.hidden = browsing();
    more.textContent = 'Смотреть все анкеты';
    // гость смотрит всех по городам без входа (24.12.2026, решение владельца)
    more.href = u ? '#join' : '#cities';
  }
  $('#liveCities').addEventListener('click', e => {
    const b = e.target.closest('[data-city]'); if (!b) return;
    liveCity = b.dataset.city; store.set('liveCity', liveCity); renderLive();
  });
  $('#liveGrid').addEventListener('click', e => {
    const b = e.target.closest('.mx-live-card'); if (!b) return;
    if (store.get('user')) openPerson(b.dataset.id);
    else if (browsing()) openJoin();
    else openGuest(b.dataset.id);
  });
  // Гость открывает анкету: процент — только с его собственной датой рождения.
  function openGuest(id) {
    if (guestBirth()) {
      const p = person(id);
      if (!p?.synth || p.guestRes?.b === guestBirth()) return openPerson(id, guestBirth());
      api('GET', '/api/people/' + encodeURIComponent(id) + '/compat?birth=' + encodeURIComponent(guestBirth()))
        .then(r => { p.guestRes = { ...r.res, b: guestBirth() }; openPerson(id, guestBirth()); }).catch(() => toast('Не получилось посчитать совместимость. Попробуйте ещё раз.'));
      return;
    }
    // в общем списке по городам — своё поле даты: блок «Уже на сайте» там не виден
    const box = $('#liveBirthBox');
    if (document.body.classList.contains('more') && !$('#cityBirthBox').hidden) { $('#cityBirthBox').scrollIntoView({ block: 'center' }); $('#cityBirth').focus({ preventScroll: true }); }
    else if (!$('#live').hidden && !box.hidden) { box.scrollIntoView({ block: 'center' }); $('#liveBirth').focus({ preventScroll: true }); }
    toast('Укажите дату рождения: так мы покажем совместимость с этим человеком.');
  }
  $('#cityBirth').addEventListener('change', e => {
    const b = e.target.value;
    if (valid(b) && ageOf(b) < 18) { toast('Сайт только для тех, кому есть 18 лет.'); return; }
    if (valid(b)) { store.set('guestBirth', b); renderLive(); renderCities(); }
  });
  $('#liveBirth').addEventListener('change', e => {
    const b = e.target.value;
    if (valid(b) && ageOf(b) < 18) { toast('Сайт только для тех, кому есть 18 лет.'); return; }
    if (valid(b)) { store.set('guestBirth', b); renderLive(); }
  });
  // Вошёл через VK ID или Яндекс ID, а анкеты ещё нет. Сразу после входа (сервер возвращает на /#join) открываем анкету:
  // раньше здесь показывали людей, и многие уходили, думая, что уже зарегистрировались (23.12.2026).
  // Если человек вернулся на сайт позже, окно само не открываем: людей видно, а закончить анкету напоминают шапка и плашка.
  function startBrowse() {
    renderLive();
    if ($('#live').hidden || location.hash === '#join') return openJoin();
    closeJoin();
    inviteSoon();
    if (!$('#fCity').value) $('#fCity').value = cityName(store.get('liveCity') || tzCity());
    requestAnimationFrame(() => $('#live').scrollIntoView({ block: 'start' }));
  }

  const CAROUSEL_OFF = true;
  const CAROUSEL = PEOPLE.filter((p, i) => i % 9 === 0 && ageOf(p.birth) >= 18).slice(0, 16);
  function renderCarousel() {
    // Блок «Сейчас на сайте» убран с главной 02.12.2026: те же анкеты уже есть в «Уже на сайте» и в городах.
    $('.carousel').hidden = true;
    if (CAROUSEL_OFF) return;
    const mine = store.get('user')?.birth || guestBirth(), track = $('#track');
    track.innerHTML = CAROUSEL.filter(visible).map(p => {
      const pct = pctOf(mine, p), z = zodiac(parse(p.birth));
      return `<button class="slide" type="button" data-id="${p.id}" aria-label="${p.name}${ageTxt(p)}, ${p.city}${pct !== null ? `, совместимость ${pct}%` : ''}">
        <img src="${p.media[0].src}" alt="" loading="lazy"><span class="shade"></span>
        ${pct !== null ? `<span class="pct">${pct}%</span>` : ''}
        ${p.media.some(m => m.type === 'video') ? `<span class="badge vid">${ICON_PLAY}видео</span>` : ''}
        <span class="info"><b>${p.name}${ageTxt(p)}</b><span>${p.city}</span><br><span>${z.name}</span></span>
      </button>`;
    }).join('');
  }
  const track = $('#track');
  const slideStep = () => (track.querySelector('.slide')?.offsetWidth || 172) + 14;
  function carMove(dir) {
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    if (dir > 0 && atEnd) track.scrollTo({ left: 0 });
    else if (dir < 0 && track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth });
    else track.scrollBy({ left: dir * slideStep() });
  }
  $('#carPrev').addEventListener('click', () => carMove(-1));
  $('#carNext').addEventListener('click', () => carMove(1));
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); carMove(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); carMove(-1); }
  });
  track.addEventListener('click', e => {
    const b = e.target.closest('.slide'); if (!b) return;
    // зарегистрированным — обычная анкета с симпатиями и подарками, гостям — с предложением зарегистрироваться
    if (store.get('user')) openPerson(b.dataset.id);
    else openGuest(b.dataset.id);
  });
  // автопрокрутка раз в 3 секунды; стоит на паузе, пока на карусель наведён курсор, фокус или палец, и при «уменьшить движение»
  let carHold = false;
  const carousel = $('.carousel');
  ['mouseenter', 'focusin', 'touchstart'].forEach(ev => carousel.addEventListener(ev, () => { carHold = true; }, { passive: true }));
  ['mouseleave', 'focusout'].forEach(ev => carousel.addEventListener(ev, () => { carHold = false; }));
  carousel.addEventListener('touchend', () => setTimeout(() => { carHold = false; }, 4000), { passive: true });
  if (!CAROUSEL_OFF && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => {
      if (!carHold && !document.hidden && !document.body.classList.contains('in-app') && !$('#dlg').open) carMove(1);
    }, 3000);
  }

  /* ---------- галерея: фото и видео анкеты ---------- */
  let gItems = [], gIndex = 0;
  function galleryHtml(items) {
    gItems = items; gIndex = 0;
    return `<div class="gallery">
      <div class="stage" id="gStage" aria-roledescription="галерея" aria-live="polite"></div>
      ${items.length > 1 ? `<div class="thumbs">${items.map((m, i) => `<button type="button" data-g="${i}" aria-label="${m.type === 'video' ? 'Видео' : 'Фото'} ${i + 1} из ${items.length}"><img src="${m.poster || m.src}" alt="" loading="lazy">${m.type === 'video' ? `<span class="play">${ICON_PLAY.replace('<svg', '<svg width="18" height="18" fill="currentColor"')}</span>` : ''}</button>`).join('')}</div>` : ''}
    </div>`;
  }
  function showMedia(i) {
    const st = $('#gStage'); if (!st || !gItems.length) return;
    gIndex = (i + gItems.length) % gItems.length;
    const m = gItems[gIndex], n = gItems.length;
    st.innerHTML = (m.type === 'video'
      ? `<video poster="${m.poster || ''}" controls playsinline loop preload="metadata" aria-label="Видео ${gIndex + 1} из ${n}"><source src="${m.src.replace('.mp4', '.webm')}" type="video/webm"><source src="${m.src}" type="video/mp4"></video>`
      : `<img src="${m.src}" alt="Фото ${gIndex + 1} из ${n}">`) +
      (n > 1 ? `<button class="nav prev" type="button" data-step="-1" aria-label="Предыдущее">‹</button><button class="nav next" type="button" data-step="1" aria-label="Следующее">›</button>` : '') +
      `<span class="badge counter">${gIndex + 1} из ${n}</span>`;
    document.querySelectorAll('.thumbs [data-g]').forEach(b => b.setAttribute('aria-current', +b.dataset.g === gIndex));
  }
  function showDialog(onAct) {
    const dlg = $('#dlg');
    dlg.onclick = e => {
      if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
      const step = e.target.closest('[data-step]'), th = e.target.closest('[data-g]');
      if (step) return showMedia(gIndex + +step.dataset.step);
      if (th) return showMedia(+th.dataset.g);
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act && onAct) onAct(act);
    };
    if ($('#gStage')) showMedia(0);
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  $('#dlg').addEventListener('keydown', e => {
    if (!$('#gStage') || e.target.closest('input, video')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); showMedia(gIndex + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); showMedia(gIndex - 1); }
  });
  let touchX = null;
  $('#dlg').addEventListener('touchstart', e => { touchX = e.target.closest('#gStage') ? e.touches[0].clientX : null; }, { passive: true });
  $('#dlg').addEventListener('touchend', e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 40) showMedia(gIndex + (dx < 0 ? 1 : -1));
  });
  $('#dlg').addEventListener('close', () => { const st = $('#gStage'); if (st) st.innerHTML = ''; });

  // Своё окно подтверждения: стандартный confirm() блокируется в некоторых встроенных просмотрщиках.
  function ask(text, yes = 'Да') {
    const d = $('#ask'); $('#askText').textContent = text; $('#askYes').textContent = yes; d.returnValue = '';
    d.showModal();
    return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }));
  }
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3400); }

  /* ---------- тема ---------- */
  const saved = store.get('theme'); if (saved) document.documentElement.dataset.theme = saved;
  $('#themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; store.set('theme', next);
  });
  /* ---------- языки ---------- */
  // Разметка и скрипты пишут текст по-русски; на другом языке переводчик подменяет текстовые узлы и подписи
  // по словарю (сначала целая фраза, затем самые длинные известные куски). Тексты пользователей ([data-raw]) не трогаем.
  // Ключи на «@» — не куски текста, а целые фразы с подстановками {имя}: заголовок вкладки и подсказки для первого сообщения.
  const EN = {"Остался один шаг":"One step left","По почте — пришлём код":"By email — we’ll send a code","Можно войти по почте: пришлём код, VK и Яндекс не нужны.":"You can sign in by email: we’ll send a code, no VK or Yandex needed.","Вход не завершён, анкета сохранена. Попробуйте ещё раз или войдите по почте.":"Sign-in was not completed, your profile is saved. Try again or sign in by email.","Изменить":"Edit","Вам подходят":"A good match for you","Отправить ему / ей":"Send it to them","Человек откроет ваш общий разбор. Регистрация для этого не нужна.":"They will open your shared reading. No sign-up needed.","Ссылка скопирована — отправьте её":"Link copied — send it","Зарегистрироваться бесплатно":"Sign up for free","Найдите того,":"Find the one","кто совпадёт":"who matches you","Знакомства по дате рождения. Рядом с каждой анкетой видно, насколько вы подходите друг другу и в чём именно.":"Dating by date of birth. Next to every profile you see how well you match, and in what.","Вход через VK, Яндекс или почту":"Sign in with VK, Yandex or email","Проверьте вашу пару":"Check your match","Процент, который":"A percentage","можно прочитать":"you can read","Совместимость складывается из четырёх систем. Мы показываем каждую, поэтому сразу есть о чём заговорить.":"Compatibility comes from four systems. We show each one, so you have something to talk about right away.","Анкета и просмотр анкет":"Your profile and browsing others","Первые сообщения: до 15 новым людям в день":"First messages: up to 15 new people a day","Ответы без ограничений":"Unlimited replies","Пара недели":"Match of the week","Каждую среду в 17:00 по Москве мы выбираем вам одного человека, самого совместимого среди участников. Участие бесплатное.":"Every Wednesday at 17:00 Moscow time we choose one person for you, the most compatible among the participants. Taking part is free.","Участвовать":"Take part","Ваш человек тоже ищет. Помогите ему вас найти.":"Your person is looking too. Help them find you.","Мужчина и женщина улыбаются друг другу в кафе":"A man and a woman smiling at each other in a café","Женщина и мужчина выходят навстречу друг другу из двух больших телефонов":"A woman and a man step towards each other out of two large phones","Пара встретилась на вечерней зимней улице":"A couple meeting on a winter street in the evening","Можно учитывать ваше посещение?":"May we count your visit?","Яндекс Метрика покажет, что на сайте удобно, а что нет. Она ставит cookie и передаёт Яндексу IP-адрес. Экран и переписку не записываем.":"Yandex Metrica shows what works on the site and what doesn't. It sets a cookie and passes your IP address to Yandex. We don't record your screen or your messages.","Разрешить":"Allow","@ice5":"I see you like “{x}” too 🙂 What do you love most about it?","Сообщить, когда появится человек на 85%+":"Notify me when an 85%+ match appears","Анкет пока немного. Зарегистрируйтесь бесплатно — мы напишем на почту, как только на сайте появится человек, совместимый с вами от 85%.":"There are few profiles so far. Sign up for free — we will email you as soon as someone 85%+ compatible with you joins.","Готово: напишем на почту, когда появится человек на 85%+.":"Done: we will email you when an 85%+ match appears.","Подписка включена: напишем на почту, когда появится человек с совместимостью от 85%.":"Subscribed: we will email you when someone 85%+ compatible joins.","Готово: напишем на почту, когда появится анкета от 85%.":"Done: we will email you when an 85%+ profile appears.","Письмо, когда появится анкета с совместимостью от 85% (не чаще раза в день)":"Email me when an 85%+ compatible profile appears (at most once a day)","✓ Напишем на почту, когда появится анкета с совместимостью от 85%.":"✓ We will email you when an 85%+ compatible profile appears.","В вашем городе пока нет анкет с совместимостью от 85%.":"No profiles with 85%+ compatibility in your city yet.","Сайт новый, люди добавляются каждый день. Мы напишем на почту, как только появится подходящий человек.":"The site is new and people join every day. We will email you as soon as a suitable person appears.","Сообщить мне":"Notify me","Подарить разбор или VIP":"Give a reading or VIP as a gift","Подарок к Новому году, дню рождения или просто так":"A gift for New Year, a birthday or just because","После оплаты придёт красивая открытка со ссылкой и кодом: её можно переслать или распечатать. Получатель откроет ссылку и сам введёт свою дату рождения.":"After payment you will receive a beautiful card with a link and a code: forward it or print it. The recipient opens the link and enters their own date of birth.","Подарочный сертификат на разбор":"Gift certificate for a reading","Подарочный сертификат на любой разбор":"Gift certificate for any reading","VIP на 30 дней в подарок":"VIP for 30 days as a gift","Выбрать подарок":"Choose a gift","🎁 Подарить разбор или VIP":"🎁 Give a reading or VIP","Открытка со ссылкой придёт на почту — перешлите её или распечатайте. От 99 ₽.":"The card with a link will be emailed to you — forward or print it. From 99 ₽.","Подарок к Новому году · от 99 ₽":"A New Year gift · from 99 ₽","Подарочный сертификат с красивой открыткой: получатель сам выберет разбор и введёт свою дату рождения. Ссылка и код придут на почту сразу после оплаты — перешлите или распечатайте. Действует год.":"A gift certificate with a beautiful card: the recipient chooses a reading and enters their own date of birth. The link and code are emailed right after payment — forward or print them. Valid for a year.","Подарить разбор":"Give a reading","Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек и открытка придут на почту. Нажимая «Оплатить», вы принимаете":"Payment on T-Kassa’s secure page: card, SBP, T-Pay, SberPay. The receipt and the card will be emailed to you. By clicking “Pay” you accept","Войдите или зарегистрируйтесь — VIP в подарок начислится на вашу анкету.":"Sign in or sign up — the VIP gift will be credited to your profile.","Этот подарок уже получен.":"This gift has already been redeemed.","Срок подарочного сертификата истёк.":"The gift certificate has expired.","Подарочный код не найден.":"Gift code not found.","Сертификат ещё не оплачен — попробуйте чуть позже.":"The certificate has not been paid yet — please try again a bit later.","Не удалось получить подарок. Попробуйте ещё раз.":"Could not redeem the gift. Please try again.","Дружба и работа":"Friendship and work","Всё из разбора дружбы":"Everything from the friendship report","Разбор совместимости друзей":"Friends compatibility report","Полный разбор друзей: дружба и работа":"Full friends report: friendship and work","Дата друга":"Friend’s date","Для друзей и коллег · без регистрации":"For friends and colleagues · no sign-up","Насколько вам легко вместе, где возможны трения, как общаться и мириться, удачные дни для встреч. В полном разборе — ещё совместимость в работе: роли в команде, деньги и договорённости, стоит ли открывать общее дело.":"How easy it is for you to be together, where friction may arise, how to talk and make up, lucky days to meet. The full report adds work compatibility: roles in a team, money and agreements, whether to start a business together.","Выбрать разбор · от 99 ₽":"Choose a report · from 99 ₽","Для друзей, подруг, коллег и компаньонов: насколько вам легко вместе и как беречь дружбу. В полном разборе — ещё совместимость в работе и общем деле.":"For friends, colleagues and business partners: how easy it is for you to be together and how to keep the friendship. The full report adds compatibility at work and in a shared business.","Расчёт носит развлекательный характер: это не бизнес-консультация.":"For entertainment only: this is not business advice.","Это друг или коллега? Разбор дружбы и работы":"A friend or colleague? Friendship and work report","в дружбе":"in friendship","в работе":"at work","Укажите обе даты рождения: вашу и друга.":"Enter both birth dates: yours and your friend’s.","Вас пригласил друг: 7 дней VIP в подарок, когда добавите фото в анкету.":"A friend invited you: 7 days of VIP as a gift once you add a photo to your profile.","Все":"All","Непрочитанные":"Unread","Диалоги":"Chats","Напишите первым":"Say hello first","Непрочитанных сообщений нет.":"No unread messages.","Выберите диалог слева. Написать новому человеку можно из его анкеты, кнопка «Написать».":"Pick a chat on the left. To message someone new, open their profile and tap Message.","Звонить можно после взаимной симпатии или когда человек вам написал.":"You can call after a mutual like or once the person has written to you.","Сегодня вы написали первым уже многим. Завтра лимит обновится, а с VIP ограничений нет.":"You've already messaged many new people today. The limit resets tomorrow; with VIP there is none.","Свайпы":"Swipe","Лайки":"Likes","Меня лайкнули":"Liked me","Я лайкнул":"I liked","К свайпам":"To swipe","Здесь будут люди, которым вы понравились.":"People who liked you will appear here.","Откройте «Свайпы» или анкету в поиске и нажмите «Нравится».":"Open Swipe or a profile in search and tap Like.","Написать: ":"Message: ","Ещё один разбор · без регистрации":"One more reading · no sign-up","Как вы обращаетесь с деньгами, как устроен ваш быт и когда события складываются удачнее: лучшие годы, месяцы и числа месяца на ближайшее время. Восемь разделов.":"How you handle money, how your home life works and when events go your way: the best years, months and days of the month ahead. Eight sections.","Деньги, быт и удачные периоды":"Money, home life and lucky periods","Деньги, быт и удачные периоды · 99 ₽":"Money, home life and lucky periods · 99 ₽","Другой разбор: деньги, быт, удачные годы, месяцы и дни":"Another reading: money, home life, lucky years, months and days","Анкет на сайте:":"Profiles on the site:","В бесплатном расчёте — 4 системы, в полном разборе добавлен квадрат Пифагора.":"The free check uses 4 systems; the full reading adds the Pythagoras square.","Вас позвали проверить совместимость. Дата того, кто позвал, уже стоит. Выберите свою дату рождения и нажмите «Узнать совместимость».":"You've been invited to check your compatibility. The inviter's date is already set. Pick your own date of birth and tap “Check compatibility”.","Выбрать свою дату":"Pick my date","Сохранить результат бесплатно":"Save the result for free","Проверь со мной: отправить ссылку":"Check with me: send a link","Проверь, насколько мы совместимы по датам рождения":"Check how compatible we are by our birthdays","Ссылка скопирована: отправьте её партнёру или другу.":"Link copied: send it to your partner or a friend.","Город определим сами, его можно поменять":"We'll detect your city; you can change it","Покрутите колёсики: выберите дату рождения.":"Spin the wheels to pick your birth date.","Покрутите колёсики: выберите обе даты рождения.":"Spin the wheels to pick both birth dates.","Узнать совместимость":"Check compatibility","Бесплатно и без регистрации":"Free, no sign-up","Нужна ли регистрация, чтобы узнать совместимость?":"Do I need to sign up to check compatibility?","Нет. Калькулятор, разбор пары и разбор по дате рождения работают без регистрации. Анкета нужна только для знакомства и переписки.":"No. The calculator, the couple reading and the birth date reading work without signing up. A profile is only needed for dating and chatting.","Установить приложение":"Install app","Частые вопросы":"Frequently asked questions","Что внутри":"What's inside","Проверить пару":"Check a match","Нет соединения":"No connection","Сайт не может связаться с сервером. Проверьте интернет: анкеты и переписка появятся, как только связь восстановится.":"The site can’t reach the server. Check your internet: profiles and chats will appear as soon as the connection is back.","Повторить":"Retry","Всё ещё нет соединения. Попробуйте чуть позже.":"Still no connection. Please try again a bit later.","Скачать PDF":"Download PDF","Скачать файлом":"Download as file","Ссылка скопирована":"Link copied","Ссылка открывает разбор на любом телефоне и компьютере без регистрации. В PDF: «Печать» → «Сохранить как PDF».":"The link opens your reading on any phone or computer, no sign-up needed. For PDF: “Print” → “Save as PDF”.","@rcTitle":"We have updated our documents","@rcText":"The “Love in Numbers” service now belongs to TSIFRA I RESHENIE LLC (ООО «ЦИФРА И РЕШЕНИЕ»), which has become the operator of your personal data. What data we process and why has not changed. To keep using your profile, please confirm your consent to the processing of your personal data and to showing your profile to other users.","@rcConsent":"Consent texts","@rcPolicy":"Privacy Policy","@rcLater":"Later","@rcOk":"I agree","@rcDone":"Thank you! Your consent has been saved.","Оплата ещё обрабатывается. Как только банк её подтвердит, покупка появится в кабинете.":"Payment is still processing. As soon as the bank confirms it, your purchase will appear in your account.","Готовлю видео для сторис…":"Making a story video…","Видео для сторис готово.":"Your story video is ready.","Картинка для сторис готова.":"Your story image is ready.","Видео сохранено: добавьте его в сторис.":"Video saved: add it to your story.","Поделиться в сторис":"Share to stories","совместимость по дате рождения":"birthday compatibility","Проверь свою пару":"Check your match","Проверь свою пару в «Любовь в цифрах»":"Check your match on Love in Numbers","Картинка сохранена: добавьте её в сторис.":"Image saved: add it to your story.","Я":"I am","Ищу":"Looking for","Имя":"Name","Город":"City","Тема":"Theme","Да":"Yes","до":"to","из":"of","и":"and","все":"all","Выйти":"Sign out","Регистрация":"Sign up","Главная":"Home","Моя анкета":"My profile","Как считаем":"How it works","Сменить тему":"Switch theme","Любой":"Any","Весь мир":"Whole world","мужчина":"man","девушка":"girl","мужчину":"a man","девушку":"a girl","не важно":"anyone","мужчины":"men","девушки":"girls","Дата рождения":"Date of birth","О себе":"About me","(необязательно)":"(optional)","Отмена":"Cancel","Удалить":"Delete","Открыть":"Open","Принять":"Accept","Отклонить":"Decline","Отменить":"Cancel request","Написать":"Message","Оплатить":"Pay","Анкета":"Profile","Аккаунт":"Account","Оформление":"Appearance","Приватность":"Privacy","Уведомления":"Notifications","Светлая":"Light","Тёмная":"Dark","Как в системе":"Match system","Симпатии":"Likes","Сообщения":"Messages","Гости":"Visitors","Сервисы":"Services","Помощь":"Help","Поиск":"Search","Друзья":"Friends","События":"Events","Лента":"Feed","Настройки":"Settings","Моя страница":"My page","моя страница":"my page","Разделы кабинета":"Account sections","Знакомства":"Discover","Мне понравились":"I liked","Взаимно":"Mutual","Взаимно!":"It's a match!","Вас лайкнули":"Liked you","Мои фото":"My photos","Мои друзья":"My friends","Заявки в друзья":"Friend requests","Отправленные заявки":"Sent requests","В друзьях":"Friends","Добавить в друзья":"Add friend","Принять в друзья":"Accept friend request","Заявка отправлена":"Request sent","Сообщение":"Message","Отправить":"Send","К диалогам":"Back to chats","печатает…":"is typing…","только что":"just now","мин назад":"min ago","ч назад":"h ago","Амуры":"Cupids","Амуры: включить":"Cupids: turn on","Амуры: выключить":"Cupids: turn off","Амуры снова летают.":"The cupids are flying again.","Амуры отдыхают. Включить можно той же кнопкой.":"The cupids are resting. Turn them back on with the same button.","Любовь в цифрах":"Love in Numbers","В какой бы части Земли ты ни находился, мы найдём твою половинку!":"Wherever on Earth you are, we'll find your other half!","Знакомства, где дата рождения говорит первой":"Dating where your birthday speaks first","Укажите свой день рождения, и мы покажем людей, с которыми у вас совпадают число судьбы, стихия, восточный знак и аркан пары. Анкеты отсортированы по совместимости, а не по случайности.":"Enter your birthday and we'll show people who share your life path number, element, Chinese sign and couple arcana. Profiles are sorted by compatibility, not by chance.","Найти свою пару":"Find your match","Мои совпадения":"My matches","Как устроен расчёт":"How the math works","Проверьте совместимость двух дат":"Check how two birthdays match","Ваша дата рождения":"Your date of birth","Дата партнёра":"Partner's date of birth","Редкое совпадение, пишите первыми":"A rare match, write first","Хорошая пара, есть о чём поговорить":"A good pair with plenty to talk about","Можно попробовать":"Worth a try","Разные ритмы, но всё решает встреча":"Different rhythms, but meeting decides","Сейчас на сайте":"Online now","Процент показывает совместимость с вашей датой из калькулятора ниже":"The percentage is compatibility with your date from the calculator below","Предыдущие анкеты":"Previous profiles","Следующие анкеты":"Next profiles","Анкеты, листаются стрелками":"Profiles, scroll with arrow keys","Анкеты по городам":"Profiles by city","Выберите город, чтобы посмотреть, кто там ищет пару. Процент на карточке показывает совместимость с вашей датой рождения.":"Pick a city to see who is looking for a partner there. The percentage on each card is compatibility with your date of birth.","Кого показать":"Who to show","Показать ещё":"Show more","анкет":"profiles","Четыре системы, одна цифра":"Four systems, one number","Каждая система даёт свою оценку от 0 до 100. Итог складывается по весам: нумерология весит больше всего, потому что в ней учитывается вся дата целиком. В анкете партнёра видно, из чего сложился процент.":"Each system gives its own score from 0 to 100. The total is weighted: numerology counts most because it uses the whole date. A partner's profile shows how the percentage was built.","Число судьбы":"Life path number","Складываем все цифры даты до одной (11 и 22 оставляем). Числа делятся на три «семьи»: внутри семьи пары понимают друг друга без слов.":"We add up all the digits of the date down to one (11 and 22 stay). Numbers fall into three \"families\": inside a family, couples understand each other without words.","Знак и стихия":"Sign and element","Огонь дружит с воздухом, земля с водой. Одна стихия даёт спокойствие, противоположные знаки дают притяжение.":"Fire gets along with air, earth with water. The same element brings calm, opposite signs bring attraction.","Близнецы (воздух) + Скорпион (вода)":"Gemini (air) + Scorpio (water)","Восточный год":"Chinese year","Двенадцать животных образуют четыре треугольника союзников. Знаки, стоящие напротив друг друга в круге, конфликтуют.":"Twelve animals form four triangles of allies. Signs opposite each other in the circle clash.","Лошадь + Дракон: нейтрально":"Horse + Dragon: neutral","Аркан пары":"Couple arcana","День рождения каждого переводим в аркан от 1 до 22, складываем и получаем аркан пары с коротким толкованием, как в матрице судьбы.":"Each birthday becomes an arcana from 1 to 22; we add them up to get the couple's arcana with a short reading, as in the destiny matrix.","13 + 5 = 18, Луна":"13 + 5 = 18, The Moon","Бесплатно и с VIP":"Free and with VIP","Знакомиться, смотреть анкеты и считать совместимость можно бесплатно. VIP-статус и монеты открывают дополнительные возможности. Оплата картой или через СБП в Т-Кассе.":"Meeting people, browsing profiles and checking compatibility are free. VIP status and coins unlock extra features. Pay by card or SBP via T-Kassa.","Бесплатно":"Free","Анкета, до 10 фото":"Profile with up to 10 photos","Подбор по дате рождения и разбор совместимости":"Matching by date of birth with a compatibility breakdown","симпатий в день":"likes a day","Просмотр анкет, фото и видео":"Browse profiles, photos and videos","Переписка при взаимной симпатии":"Chat once the like is mutual","VIP-статус":"VIP status","Монеты":"Coins","Как оплатить":"How to pay","Оплата через Т-Кассу: карты, СБП, T-Pay, SberPay":"Pay via T-Kassa: cards, SBP, T-Pay, SberPay","Чек приходит на почту":"The receipt is emailed to you","VIP не продлевается автоматически":"VIP does not renew automatically","Поднять анкету в поиске на сутки:":"Boost your profile in search for a day:","Подарки:":"Gifts:","монет":"coins","Зарегистрироваться":"Sign up","Оферта, оплата и возврат":"Offer, payment and refunds","Регистрация за минуту":"Sign up in a minute","Дата рождения нужна для расчёта. В анкете другие видят только возраст, знак и число судьбы, точная дата скрыта.":"Your date of birth is used for the calculation. Others see only your age, sign and life path number; the exact date stays hidden.","Имя и кого вы ищете":"Your name and who you're looking for","Дата рождения: сразу покажем ваши числа":"Date of birth: we'll show your numbers right away","Город и пара слов о себе":"City and a few words about yourself","До 10 фото в анкету":"Up to 10 photos in your profile","Лента людей с фото и видео, отсортированная по совместимости":"A feed of people with photos and videos, sorted by compatibility","Начните вводить, например Москва":"Start typing, for example London","Например: люблю походы и старое кино":"For example: I love hiking and old films","Мне исполнилось 18 лет, я согласен(на) с правилами сервиса":"I am 18 or older and I accept the terms of service","Показать мои совпадения":"Show my matches","Сохранить анкету":"Save profile","Изменить анкету":"Edit profile","Вы уже с нами":"You're already here","Вы вошли как":"Signed in as","Ваша анкета сохранена. Совпадения, симпатии и фото ждут в личном кабинете.":"Your profile is saved. Matches, likes and photos are waiting in your account.","Введите имя, чтобы другие знали, как к вам обращаться.":"Enter your name so people know what to call you.","Укажите дату рождения: по ней считается совместимость.":"Enter your date of birth: compatibility is calculated from it.","Регистрация доступна с 18 лет.":"You must be 18 or older to sign up.","Укажите город: выберите из подсказок или впишите свой.":"Enter your city: pick a suggestion or type your own.","Подтвердите, что вам есть 18 лет и вы согласны с правилами.":"Confirm that you are 18 or older and accept the terms.","Любовь в цифрах. Демо-версия: анкеты и их фото сгенерированы, ваши данные и фото хранятся только в вашем браузере.":"Love in Numbers. Demo version: profiles and their photos are generated; your data and photos stay only in your browser.","Расчёты носят развлекательный характер.":"Calculations are for entertainment.","Сайт знакомств, который подбирает партнёра по дате рождения: число судьбы, знак зодиака, восточный год и аркан пары.":"A dating site that matches partners by date of birth: life path number, zodiac sign, Chinese year and couple arcana.","фото проверено":"photo verified",", фото проверено":", photo verified","видео":"video","взаимно":"mutual","число":"number",", число":", number","Число":"Number","Аркан":"Arcana","Знак":"Sign","Аркан вашей пары:":"Your couple's arcana:","Подарок":"Gift","Вы подарили:":"You gave:","Нравится":"Like","Пропустить":"Skip","Симпатия отправлена":"Like sent","Зарегистрироваться, чтобы познакомиться":"Sign up to get acquainted","Числа":"Numbers","Одинаковое число":"Same number",": вы смотрите на мир похоже.":": you see the world alike.","из одной семьи, ритм жизни совпадает.":"are from the same family, your rhythms match.","дополняют друг друга.":"complement each other.","разные по темпу, нужно больше разговаривать.":"move at different paces; talk more.","Оба":"Both",": хорошо понимаете друг друга, но можете скучать.":": you understand each other well but may get bored.","напротив друг друга: притяжение противоположностей.":"are opposite each other: opposites attract.","Одна стихия (":"Same element (","): общий темперамент.":"): shared temperament.","усиливают друг друга.":"strengthen each other.",": разный темперамент, интересно, но непросто.":": different temperaments, interesting but not easy.","стоят напротив в круге: частые споры.":"stand opposite in the circle: frequent arguments.","в одном треугольнике союзников.":"are in the same triangle of allies.",": похожие привычки.":": similar habits.",": тайные друзья по восточному кругу.":": secret friends in the Chinese circle.",": нейтральное сочетание.":": a neutral combination.","Козерог":"Capricorn","Водолей":"Aquarius","Рыбы":"Pisces","Овен":"Aries","Телец":"Taurus","Близнецы":"Gemini","Рак":"Cancer","Лев":"Leo","Дева":"Virgo","Весы":"Libra","Скорпион":"Scorpio","Стрелец":"Sagittarius","земля":"earth","воздух":"air","вода":"water","огонь":"fire","Земля":"Earth","Воздух":"Air","Вода":"Water","Огонь":"Fire","Крыса":"Rat","Бык":"Ox","Тигр":"Tiger","Кролик":"Rabbit","Дракон":"Dragon","Змея":"Snake","Лошадь":"Horse","Коза":"Goat","Обезьяна":"Monkey","Петух":"Rooster","Собака":"Dog","Свинья":"Pig","Маг":"The Magician","Жрица":"The High Priestess","Императрица":"The Empress","Император":"The Emperor","Иерофант":"The Hierophant","Влюблённые":"The Lovers","Колесница":"The Chariot","Справедливость":"Justice","Отшельник":"The Hermit","Колесо фортуны":"Wheel of Fortune","Сила":"Strength","Повешенный":"The Hanged Man","Перемены":"Change","Умеренность":"Temperance","Дьявол":"The Devil","Башня":"The Tower","Звезда":"Star","Луна":"The Moon","Солнце":"The Sun","Суд":"Judgement","Мир":"The World","Шут":"The Fool","Пара инициатив: вместе легко начинать новое.":"A couple of initiative: starting new things together is easy.","Глубокое понимание без слов, важно доверие.":"Deep understanding without words; trust matters.","Тепло, забота, желание строить дом.":"Warmth, care and a wish to build a home.","Надёжная пара с ясными ролями и планами.":"A reliable couple with clear roles and plans.","Общие ценности и традиции, союз «на века».":"Shared values and traditions, a union \"for ages\".","Сильное притяжение и выбор друг друга каждый день.":"Strong attraction and choosing each other every day.","Пара в движении: путешествия, цели, азарт.":"A couple on the move: travel, goals, excitement.","Честность и равноправие, нужно договариваться.":"Honesty and equality; you need to negotiate.","Тихий союз двух глубоких людей.":"A quiet union of two deep people.","Яркие перемены, судьбоносная встреча.":"Bright changes, a fateful meeting.","Страсть и сильные характеры, важно уступать.":"Passion and strong characters; learn to give way.","Отношения учат терпению и смене взгляда.":"The relationship teaches patience and a new perspective.","Встреча, после которой многое меняется.":"A meeting after which much changes.","Гармония и спокойный ритм.":"Harmony and a calm rhythm.","Очень сильное влечение, следите за ревностью.":"Very strong attraction; watch out for jealousy.","Бурный старт, нужно строить фундамент.":"A stormy start; build a foundation.","Вдохновляете друг друга, общие мечты.":"You inspire each other and share dreams.","Романтика и интуиция, нужна открытость.":"Romance and intuition; openness is needed.","Радость, лёгкость, много общих друзей.":"Joy, ease and many friends in common.","Связь с семьёй и прошлым, второй шанс.":"Ties to family and the past, a second chance.","Цельная пара, вам хорошо где угодно вместе.":"A whole couple: you're happy together anywhere.","Свобода и спонтанность, без рутины.":"Freedom and spontaneity, no routine.","Люблю горы и утренний кофе":"I love mountains and morning coffee","Читаю, бегаю, готовлю по выходным":"I read, run and cook on weekends","Ищу человека для долгих прогулок":"Looking for someone for long walks","Работаю в IT, по вечерам играю на гитаре":"I work in IT and play guitar in the evenings","Путешествую при любой возможности":"I travel whenever I can","Врач, люблю театр и тишину":"Doctor; I love theatre and quiet","Танцую сальсу, ищу партнёра не только по танцам":"I dance salsa and look for a partner beyond the dance floor","Собака, дача, старое кино":"A dog, a country house, old films","Фотографирую города и людей":"I photograph cities and people","Учусь рисовать акварелью":"Learning watercolour painting","Хочу семью и уютный дом":"I want a family and a cosy home","Велосипед, книги, настолки":"Cycling, books, board games","Подобрано для вас":"Picked for you","Осталось симпатий сегодня:":"Likes left today:",". С VIP без ограничений.":". Unlimited with VIP.","Совместимость от":"Compatibility from","Возраст от":"Age from","Сбросить фильтры":"Reset filters","Под эти фильтры никто не подходит.":"Nobody matches these filters.","Снизьте порог совместимости или выберите «Любой» город.":"Lower the compatibility threshold or choose the whole world.","Вы ещё никого не отметили.":"You haven't liked anyone yet.","Откройте анкету в подборке и нажмите «Нравится».":"Open a profile and tap Like.","Взаимных симпатий пока нет.":"No mutual likes yet.","Когда человек ответит на ваш лайк, он появится здесь и можно будет написать.":"When someone likes you back, they'll appear here and you can write to them.","Новых симпатий пока нет.":"No new likes yet.","Добавьте фото и поднимите анкету, чтобы вас замечали чаще.":"Add photos and boost your profile to get noticed more.","Вашу анкету ещё никто не открывал.":"Nobody has opened your profile yet.","Поднимите анкету, чтобы её чаще показывали в поиске.":"Boost your profile so it shows up more in search.","Подключите VIP-статус, чтобы увидеть, кто это.":"Get VIP status to see who it is.","Подключить VIP":"Get VIP","Продлить VIP":"Extend VIP","Вы посмотрели все анкеты.":"You've seen all the profiles.","Загляните в «Поиск» с другими фильтрами или зайдите завтра.":"Try Search with other filters or come back tomorrow.","Подробнее":"Details","Сегодня вы уже отправили":"Today you've already sent","симпатий. Завтра лимит обновится, а с VIP-статусом ограничений нет.":"likes. The limit resets tomorrow; with VIP there's no limit.","Симпатия отправлена. Сообщим, когда":"Like sent. We'll let you know when","ответит.":"responds.","тоже отметил(а) вас. Можно написать первым.":"liked you too. You can write first.","Обычный аккаунт":"Regular account","Монеты:":"Coins:","Купить монеты":"Buy coins","Поднять анкету за":"Boost profile for","Анкета поднята до":"Profile boosted until","VIP до":"VIP until","Моя анкета глазами других":"My profile as others see it","До 10 фото. Первое фото главное: его видят в поиске. Можно перетащить файлы сюда.":"Up to 10 photos. The first one is the main photo shown in search. You can drag files here.","Добавить фото":"Add photo","Добавить ещё":"Add more","осталось":"left","Главное":"Main","Сделать главным":"Make main","Удалить фото":"Delete photo","Моё фото":"My photo","из 10":"of 10","Фото пока нет. Анкеты с фото чаще получают симпатии.":"No photos yet. Profiles with photos get more likes.","Фото добавлены в анкету.":"Photos added to your profile.","Файлы, которые не являются фото, пропущены.":"Files that aren't photos were skipped.","В анкете уже":"Your profile already has","фото. Удалите какое-нибудь, чтобы добавить новое.":"photos. Delete one to add a new one.","Добавлено":"Added",": в анкете может быть не больше":": a profile can have at most","фото.":"photos.","Не удалось открыть":"Could not open","фото: файл повреждён или больше 25 МБ.":"photo(s): the file is damaged or larger than 25 MB.","Браузер не дал сохранить фото: они пропадут после перезагрузки страницы. Проверьте, что сайт не открыт в приватном режиме.":"The browser didn't let us save the photos: they'll disappear after reloading. Make sure the site isn't open in a private window.","анкета поднята":"profile boosted","VIP и монеты":"VIP and coins","монет:":"coins:","Видно, кто вас лайкнул":"See who liked you","Видно гостей анкеты":"See profile visitors","Симпатии без лимита":"Unlimited likes","Режим невидимки":"Invisible mode","Можно скрыть возраст":"Hide your age","Значок VIP в анкете":"VIP badge on your profile","Поднять анкету на сутки:":"Boost your profile for a day:","Подарки: от 10 монет":"Gifts: from 10 coins","VIP на 3 дня":"VIP for 3 days","VIP на 30 дней":"VIP for 30 days","VIP на 90 дней":"VIP for 90 days","100 монет":"100 coins","550 монет":"550 coins","1200 монет":"1200 coins","₽ в день":"₽ a day","₽ за монету":"₽ per coin","Выгоднее":"Best value","Оплата проходит на защищённой странице Т-Кассы: банковские карты, СБП, T-Pay, SberPay. VIP не продлевается автоматически. Нажимая «Оплатить», вы принимаете":"Payment happens on T-Kassa's secure page: bank cards, SBP, T-Pay, SberPay. VIP does not renew automatically. By tapping Pay you accept the","условия оферты":"terms of the offer","Переходим к оплате…":"Opening payment…","Не удалось перейти к оплате. Проверьте интернет и попробуйте ещё раз.":"Couldn't open the payment page. Check your connection and try again.","Начислить в демо-режиме, без оплаты":"Credit in demo mode, without paying","Начислено в демо-режиме:":"Credited in demo mode:","Оплата прошла:":"Payment successful:",". Спасибо!":". Thank you!","Эта оплата уже зачислена.":"This payment has already been credited.","Оплата не завершена, деньги не списаны. Можно попробовать ещё раз.":"Payment wasn't completed and no money was taken. You can try again.","Не удалось подтвердить оплату. Если деньги списались, напишите нам, указав номер заказа":"Couldn't confirm the payment. If money was taken, write to us with the order number","Для поднятия анкеты нужно":"Boosting your profile needs","монет, у вас":"coins; you have","Для подарка «":"The gift «","» нужно":"» needs","Анкета поднята: сутки она показывается первой в поиске.":"Profile boosted: it shows first in search for a day.","Анкета поднята в поиске на сутки.":"Profile boosted in search for a day.","Роза":"Rose","Кофе":"Coffee","Сердце":"Heart","Мишка":"Teddy bear","Подарок «":"Gift «","» отправлен.":"» sent.","увидит его в своей анкете.":"will see it on their profile.","Вы подарили":"You gave","Подарить:":"Give:","Поддержка «Любовь в цифрах»":"Love in Numbers support","Вы:":"You:","Взаимная симпатия, напишите первым":"Mutual like, write first","Напишите первое сообщение. Можно начать с вашей совместимости.":"Write the first message. You could start with your compatibility.","Выберите диалог слева. Написать можно после взаимной симпатии, друзьям или с VIP.":"Pick a chat on the left. You can write after a mutual like, to friends or with VIP.","Новое сообщение от":"New message from","Добро пожаловать в «Любовь в цифрах»! Здесь можно задать вопрос о сайте, оплате или анкете.":"Welcome to Love in Numbers! Ask us anything about the site, payments or your profile here.","Спасибо! Мы получили сообщение и ответим в течение дня.":"Thank you! We got your message and will reply within a day.","Привет! Приятно познакомиться 😊":"Hi! Nice to meet you 😊","Ого, у нас и правда высокая совместимость!":"Wow, our compatibility really is high!","Привет! Как проходит день?":"Hi! How's your day going?","А какой у тебя знак по восточному календарю?":"What's your Chinese zodiac sign?","Люблю прогулки по вечерам. А ты?":"I love evening walks. And you?","Интересно, а чем ты занимаешься?":"So what do you do?","Давай как-нибудь выпьем кофе ☕":"Let's grab a coffee sometime ☕","Я тоже верю, что числа не врут)":"I also believe numbers don't lie)","Заявка в друзья отправлена:":"Friend request sent:","принял(а) вашу заявку в друзья.":"accepted your friend request.","теперь в друзьях":"is now your friend","теперь в друзьях.":"is now your friend.","теперь у вас в друзьях.":"is now on your friends list.","хочет добавить вас в друзья.":"wants to add you as a friend.","Друзей пока нет. Откройте анкету и нажмите «Добавить в друзья».":"No friends yet. Open a profile and tap Add friend.","Удалить из друзей":"Remove friend","Событий пока нет.":"No events yet.","Кто-то поставил вам симпатию.":"Someone liked you.","Кто-то посмотрел вашу анкету.":"Someone viewed your profile.","Узнать с VIP":"Find out with VIP","посмотрел(а) вашу анкету.":"viewed your profile.","поставил(а) вам симпатию.":"liked you.","Взаимная симпатия:":"It's a match:",". Можно написать первым.":". You can write first.","Анкета создана. Добавьте фото, чтобы вас чаще замечали.":"Profile created. Add photos to get noticed more.","Новая запись":"New post","Что у вас нового? Расскажите о себе или поделитесь фото":"What's new? Tell people about yourself or share a photo","Опубликовать":"Publish","Запись опубликована в ленте.":"Post published to the feed.","Напишите текст или добавьте фото.":"Write some text or add a photo.","Не удалось открыть файл. Выберите фото в формате JPG или PNG.":"Couldn't open the file. Choose a JPG or PNG photo.","Удалить запись из ленты?":"Delete this post from the feed?","Фото к записи":"Post photo","Отличный день: прогулка у реки до самого заката.":"A great day: a walk by the river until sunset.","Кто тоже любит утренний кофе и тишину?":"Who else loves morning coffee and quiet?","Выходные за городом без телефона — лучший отдых.":"A weekend out of town without a phone is the best rest.","Нашлось новое уютное кафе, ищу компанию на субботу.":"Found a cosy new café; looking for company on Saturday.","Посчитали совместимость с друзьями, смеялись весь вечер.":"We calculated compatibility with friends and laughed all evening.","Наконец-то дочитана книга, начатая ещё весной.":"Finally finished the book I started in spring.","Горы — лучшее лекарство от усталости.":"Mountains are the best cure for tiredness.","Первый снег! Кто со мной на каток?":"First snow! Who's coming skating?","Пирог по бабушкиному рецепту удался.":"Grandma's pie recipe turned out great.","Учусь играть на гитаре, пока получаются только три аккорда.":"Learning guitar, only three chords so far.","Как считается совместимость?":"How is compatibility calculated?","Мы сравниваем ваши даты рождения по четырём системам: число судьбы (30%), знак зодиака и стихия (25%), восточный год (25%) и аркан пары (20%). В анкете человека видно, из чего сложился процент.":"We compare your dates of birth with four systems: life path number (30%), zodiac sign and element (25%), Chinese year (25%) and couple arcana (20%). A person's profile shows how the percentage was built.","Кто видит мою дату рождения?":"Who sees my date of birth?","Никто. В анкете другие видят только возраст, знак и число судьбы. С VIP можно скрыть и возраст.":"Nobody. Others see only your age, sign and life path number. With VIP you can hide your age too.","Как написать человеку?":"How do I message someone?","Поставьте симпатию. Когда она станет взаимной, откроется переписка в разделе «Сообщения». С VIP-статусом можно писать сразу, а друзьям — всегда.":"Send a like. Once it's mutual, a chat opens in Messages. With VIP you can write right away, and you can always write to friends.","Что такое «Знакомства» в разделе «Симпатии»?":"What is Discover in Likes?","Это быстрый просмотр анкет по одной: нажмите сердце, если человек понравился, или крестик, чтобы пропустить. Бесплатно — 30 симпатий в день.":"A quick look at profiles one at a time: tap the heart if you like someone or the cross to skip. Free accounts get 30 likes a day.","Что даёт VIP-статус и монеты?":"What do VIP status and coins give me?","VIP показывает, кто вас лайкнул и кто заходил в анкету, снимает лимит симпатий, включает невидимку и скрытие возраста. Монеты тратятся на поднятие анкеты и подарки. Всё это — в разделе «Сервисы».":"VIP shows who liked you and who visited your profile, removes the like limit and unlocks invisible mode and hiding your age. Coins pay for profile boosts and gifts. All of this is in Services.","Как оплатить и вернуть деньги?":"How do I pay and get a refund?","Оплата проходит через Т-Кассу: карты, СБП, T-Pay, SberPay. VIP не продлевается автоматически. Условия возврата — в":"Payment goes through T-Kassa: cards, SBP, T-Pay, SberPay. VIP does not renew automatically. Refund terms are in the","оферте":"offer","Как удалить анкету?":"How do I delete my profile?","Откройте «Настройки» и нажмите «Выйти и удалить анкету».":"Open Settings and tap Sign out and delete profile.","Как не попасть на мошенников?":"How do I avoid scammers?","Не переводите деньги людям с сайта, не сообщайте коды из СМС и данные карты. Если кто-то просит деньги, напишите в поддержку.":"Never send money to people from the site and never share SMS codes or card details. If someone asks for money, write to support.","Не нашли ответ? Напишите нам в чате или на почту":"Didn't find an answer? Write to us in the chat or by email","Написать в поддержку":"Write to support","Ищу:":"Looking for:",". Ищу:":". Looking for:","Посмотреть глазами других":"See it as others do","Невидимка: смотреть анкеты, не попадая в гости":"Invisible: browse profiles without showing up as a visitor","Скрыть возраст в анкете":"Hide age on my profile","Доступно с VIP-статусом.":"Available with VIP status.","Всплывающие уведомления о сообщениях и друзьях":"Pop-up notifications about messages and friends","Анкета, фото, переписка и симпатии хранятся в этом браузере.":"Your profile, photos, chats and likes are stored in this browser.","Выйти и удалить анкету":"Sign out and delete profile","Выйти и удалить":"Sign out and delete","Невидимка включена.":"Invisible mode on.","Невидимка выключена.":"Invisible mode off.","Возраст скрыт в анкете.":"Age hidden on your profile.","Возраст снова виден.":"Age visible again.","Выйти и удалить анкету, фото, переписку и симпатии из этого браузера? Купленные VIP и монеты сохранятся.":"Sign out and delete your profile, photos, chats and likes from this browser? Purchased VIP and coins will be kept.","Закрыть":"Close","Предыдущее":"Previous","Следующее":"Next","Фото":"Photo","Видео":"Video","галерея":"gallery","Анна":"Anna","Мария":"Maria","Екатерина":"Ekaterina","Ольга":"Olga","Дарья":"Daria","Алина":"Alina","Виктория":"Victoria","Полина":"Polina","Ксения":"Ksenia","Наталья":"Natalia","Ирина":"Irina","Елена":"Elena","Светлана":"Svetlana","Юлия":"Yulia","Вера":"Vera","Софья":"Sofia","Татьяна":"Tatiana","Марина":"Marina","Алёна":"Alena","Людмила":"Lyudmila","Алексей":"Alexey","Дмитрий":"Dmitry","Иван":"Ivan","Сергей":"Sergey","Андрей":"Andrey","Михаил":"Mikhail","Никита":"Nikita","Артём":"Artem","Павел":"Pavel","Максим":"Maxim","Илья":"Ilya","Роман":"Roman","Олег":"Oleg","Владимир":"Vladimir","Егор":"Egor","Константин":"Konstantin","Николай":"Nikolay","Тимур":"Timur","Глеб":"Gleb","Виктор":"Viktor","Москва":"Moscow","Россия":"Russia","Санкт-Петербург":"Saint Petersburg","Новосибирск":"Novosibirsk","Екатеринбург":"Yekaterinburg","Казань":"Kazan","Нижний Новгород":"Nizhny Novgorod","Челябинск":"Chelyabinsk","Красноярск":"Krasnoyarsk","Самара":"Samara","Уфа":"Ufa","Ростов-на-Дону":"Rostov-on-Don","Омск":"Omsk","Краснодар":"Krasnodar","Воронеж":"Voronezh","Пермь":"Perm","Волгоград":"Volgograd","Саратов":"Saratov","Тюмень":"Tyumen","Тольятти":"Tolyatti","Ижевск":"Izhevsk","Барнаул":"Barnaul","Ульяновск":"Ulyanovsk","Иркутск":"Irkutsk","Хабаровск":"Khabarovsk","Ярославль":"Yaroslavl","Владивосток":"Vladivostok","Махачкала":"Makhachkala","Томск":"Tomsk","Оренбург":"Orenburg","Кемерово":"Kemerovo","Рязань":"Ryazan","Астрахань":"Astrakhan","Пенза":"Penza","Липецк":"Lipetsk","Калининград":"Kaliningrad","Тула":"Tula","Курск":"Kursk","Сочи":"Sochi","Ставрополь":"Stavropol","Тверь":"Tver","Белгород":"Belgorod","Архангельск":"Arkhangelsk","Мурманск":"Murmansk","Якутск":"Yakutsk","Сургут":"Surgut","Смоленск":"Smolensk","Калуга":"Kaluga","Чебоксары":"Cheboksary","Петрозаводск":"Petrozavodsk","Севастополь":"Sevastopol","Симферополь":"Simferopol","Минск":"Minsk","Беларусь":"Belarus","Гомель":"Gomel","Брест":"Brest","Киев":"Kyiv","Украина":"Ukraine","Харьков":"Kharkiv","Одесса":"Odesa","Днепр":"Dnipro","Львов":"Lviv","Алматы":"Almaty","Казахстан":"Kazakhstan","Астана":"Astana","Шымкент":"Shymkent","Караганда":"Karaganda","Ташкент":"Tashkent","Узбекистан":"Uzbekistan","Самарканд":"Samarkand","Бишкек":"Bishkek","Киргизия":"Kyrgyzstan","Душанбе":"Dushanbe","Таджикистан":"Tajikistan","Ашхабад":"Ashgabat","Туркменистан":"Turkmenistan","Баку":"Baku","Азербайджан":"Azerbaijan","Ереван":"Yerevan","Армения":"Armenia","Тбилиси":"Tbilisi","Грузия":"Georgia","Батуми":"Batumi","Кишинёв":"Chișinău","Молдова":"Moldova","Рига":"Riga","Латвия":"Latvia","Вильнюс":"Vilnius","Литва":"Lithuania","Таллин":"Tallinn","Эстония":"Estonia","Варшава":"Warsaw","Польша":"Poland","Краков":"Kraków","Прага":"Prague","Чехия":"Czechia","Братислава":"Bratislava","Словакия":"Slovakia","Будапешт":"Budapest","Венгрия":"Hungary","Вена":"Vienna","Австрия":"Austria","Берлин":"Berlin","Германия":"Germany","Мюнхен":"Munich","Гамбург":"Hamburg","Франкфурт-на-Майне":"Frankfurt","Цюрих":"Zurich","Швейцария":"Switzerland","Женева":"Geneva","Париж":"Paris","Франция":"France","Ницца":"Nice","Лион":"Lyon","Брюссель":"Brussels","Бельгия":"Belgium","Амстердам":"Amsterdam","Нидерланды":"Netherlands","Лондон":"London","Великобритания":"United Kingdom","Манчестер":"Manchester","Эдинбург":"Edinburgh","Дублин":"Dublin","Ирландия":"Ireland","Мадрид":"Madrid","Испания":"Spain","Барселона":"Barcelona","Валенсия":"Valencia","Лиссабон":"Lisbon","Португалия":"Portugal","Рим":"Rome","Италия":"Italy","Милан":"Milan","Венеция":"Venice","Неаполь":"Naples","Афины":"Athens","Греция":"Greece","Белград":"Belgrade","Сербия":"Serbia","София":"Sofia","Болгария":"Bulgaria","Бухарест":"Bucharest","Румыния":"Romania","Копенгаген":"Copenhagen","Дания":"Denmark","Стокгольм":"Stockholm","Швеция":"Sweden","Осло":"Oslo","Норвегия":"Norway","Хельсинки":"Helsinki","Финляндия":"Finland","Стамбул":"Istanbul","Турция":"Turkey","Анталья":"Antalya","Анкара":"Ankara","Тель-Авив":"Tel Aviv","Израиль":"Israel","Иерусалим":"Jerusalem","Дубай":"Dubai","ОАЭ":"UAE","Абу-Даби":"Abu Dhabi","Доха":"Doha","Катар":"Qatar","Эр-Рияд":"Riyadh","Саудовская Аравия":"Saudi Arabia","Тегеран":"Tehran","Иран":"Iran","Каир":"Cairo","Египет":"Egypt","Касабланка":"Casablanca","Марокко":"Morocco","Лагос":"Lagos","Нигерия":"Nigeria","Найроби":"Nairobi","Кения":"Kenya","Кейптаун":"Cape Town","ЮАР":"South Africa","Йоханнесбург":"Johannesburg","Дели":"Delhi","Индия":"India","Мумбаи":"Mumbai","Бангалор":"Bangalore","Гоа":"Goa","Пекин":"Beijing","Китай":"China","Шанхай":"Shanghai","Гуанчжоу":"Guangzhou","Шэньчжэнь":"Shenzhen","Гонконг":"Hong Kong","Тайбэй":"Taipei","Тайвань":"Taiwan","Токио":"Tokyo","Япония":"Japan","Осака":"Osaka","Сеул":"Seoul","Южная Корея":"South Korea","Пусан":"Busan","Улан-Батор":"Ulaanbaatar","Монголия":"Mongolia","Бангкок":"Bangkok","Таиланд":"Thailand","Пхукет":"Phuket","Паттайя":"Pattaya","Ханой":"Hanoi","Вьетнам":"Vietnam","Хошимин":"Ho Chi Minh City","Нячанг":"Nha Trang","Сингапур":"Singapore","Куала-Лумпур":"Kuala Lumpur","Малайзия":"Malaysia","Джакарта":"Jakarta","Индонезия":"Indonesia","Бали":"Bali","Манила":"Manila","Филиппины":"Philippines","Сидней":"Sydney","Австралия":"Australia","Мельбурн":"Melbourne","Окленд":"Auckland","Новая Зеландия":"New Zealand","Нью-Йорк":"New York","США":"USA","Лос-Анджелес":"Los Angeles","Сан-Франциско":"San Francisco","Чикаго":"Chicago","Майами":"Miami","Бостон":"Boston","Сиэтл":"Seattle","Лас-Вегас":"Las Vegas","Вашингтон":"Washington","Торонто":"Toronto","Канада":"Canada","Ванкувер":"Vancouver","Монреаль":"Montreal","Мехико":"Mexico City","Мексика":"Mexico","Канкун":"Cancún","Гавана":"Havana","Куба":"Cuba","Богота":"Bogotá","Колумбия":"Colombia","Лима":"Lima","Перу":"Peru","Сантьяго":"Santiago","Чили":"Chile","Буэнос-Айрес":"Buenos Aires","Аргентина":"Argentina","Сан-Паулу":"São Paulo","Бразилия":"Brazil","Рио-де-Жанейро":"Rio de Janeiro","совместимость":"compatibility","фото":"photos","Открыть анкету:":"Open profile:","Вашу анкету смотрели":"Your profile was viewed by","человек":"people","за":"for","Монет:":"Coins:","Вам поставили симпатию:":"People who liked you:","Поделиться результатом":"Share the result","Отправьте другу ссылку с вашими датами":"Send a friend a link with your dates","Дата рождения нужна для расчёта совместимости. В анкете другие видят возраст, знак и число судьбы, а возраст можно скрыть с VIP.":"Your date of birth is used to calculate compatibility. Others see your age, sign and life path number; with VIP you can hide your age.","Уже есть анкета?":"Already have a profile?","Ещё нет анкеты?":"No profile yet?","Войти по почте":"Sign in by email","Вход по почте":"Sign in by email","Почта для входа":"Email for signing in","Код из письма":"Code from the email","6 цифр":"6 digits","Мне есть 18 лет. Я принимаю":"I am 18 or older. I accept the","пользовательское соглашение":"terms of use","согласие на обработку персональных данных":"consent to the processing of personal data","политике конфиденциальности":"privacy policy","В анкете показываем возраст, знак и число судьбы. Сама дата нужна только для расчёта совместимости. С VIP можно скрыть и возраст.":"Profiles show your age, sign and life path number. The date itself is only used to calculate compatibility. With VIP you can hide your age too.","Не переводите деньги людям с сайта, не сообщайте коды из СМС и данные карты. Номера карт в переписке мы не пропускаем, а ссылки и телефоны — пока собеседник вам не ответил. Если кто-то просит деньги, нажмите в его анкете «Пожаловаться».":"Never send money to people from the site and never share SMS codes or card details. We block card numbers in chats, and links and phone numbers until the other person has replied. If someone asks for money, tap Report on their profile.","Как пожаловаться или заблокировать человека?":"How do I report or block someone?","Откройте анкету и нажмите «Пожаловаться» или «Заблокировать». Заблокированный человек пропадёт из поиска, сообщений и ленты. Снять блокировку можно в «Настройках».":"Open their profile and tap Report or Block. A blocked person disappears from search, messages and the feed. You can unblock them in Settings.","Что значит «фото проверено»?":"What does \"photo verified\" mean?","Человек прислал селфи с жестом, который мы попросили показать, и модератор сравнил его с фото в анкете. Подтвердить своё фото можно в разделе «Моя страница».":"The person sent a selfie with the gesture we asked for, and a moderator compared it with their profile photos. You can verify your photo on My page.","Можно ли позвонить или отправить голосовое?":"Can I call or send a voice message?","Да. В переписке есть кнопки видеозвонка, аудиозвонка и записи голосового сообщения. Звонить можно тем, кому можно писать.":"Yes. A chat has buttons for video calls, voice calls and voice messages. You can call anyone you can write to.","Как установить сайт на телефон?":"How do I install the site on my phone?","В Chrome и Яндекс Браузере откройте «Настройки» → «Приложение» → «Установить». На iPhone в Safari нажмите «Поделиться» → «На экран Домой».":"In Chrome or Yandex Browser open Settings → App → Install. On iPhone in Safari tap Share → Add to Home Screen.","Пользовательское соглашение":"Terms of use","Политика конфиденциальности":"Privacy policy","Согласие на обработку данных":"Consent to data processing","Знакомства по городам":"Dating by city","Только для совершеннолетних":"Adults only","Подтвердите, что на фото вы":"Confirm that it's you in the photos","Сделайте селфи с жестом ниже. Мы покажем его только модератору, а в анкете появится значок «фото проверено».":"Take a selfie with the gesture below. Only a moderator will see it, and a \"photo verified\" badge will appear on your profile.","Прошлое селфи не подошло: лицо должно быть хорошо видно, а жест — как в задании. Попробуйте ещё раз.":"Your last selfie didn't work: your face must be clearly visible and the gesture must match the task. Please try again.","Покажите знак «V» двумя пальцами у щеки":"Show a \"V\" sign with two fingers next to your cheek","Поднимите открытую ладонь рядом с лицом":"Raise an open palm next to your face","Покажите большой палец вверх":"Give a thumbs up","Прикоснитесь указательным пальцем к подбородку":"Touch your chin with your index finger","Покажите три пальца рядом с лицом":"Show three fingers next to your face","Сначала добавьте своё фото в анкету.":"Add your own photo to your profile first.","Сделать селфи":"Take a selfie","Селфи на проверке":"Selfie under review","Модератор сравнит его с фото в анкете. Обычно это занимает до суток":"A moderator will compare it with your profile photos. It usually takes up to a day","(в демо-версии — несколько секунд)":"(a few seconds in the demo)","Селфи отправлено на проверку.":"Selfie sent for review.","Фото подтверждено":"Photo verified","Фото подтверждено.":"Photo verified.","В анкете стоит значок «фото проверено». Таким анкетам доверяют больше и чаще отвечают.":"Your profile has a \"photo verified\" badge. People trust such profiles more and reply more often.","Фото подтверждено: в анкете появился значок «фото проверено».":"Photo verified: your profile now has a \"photo verified\" badge.","Не удалось открыть фото. Попробуйте ещё раз.":"Couldn't open the photo. Please try again.","Ваше число дня":"Your number of the day","Совпадение дня":"Match of the day","День начинаний: напишите первым тому, кто давно нравится.":"A day of beginnings: write first to someone you've liked for a while.","День партнёрства: хорошо отвечать на сообщения и договариваться о встрече.":"A day of partnership: good for answering messages and arranging a date.","День лёгкости: шутите, делитесь фото и историями.":"A day of lightness: joke, share photos and stories.","День порядка: обновите анкету и добавьте свежие фото.":"A day of order: update your profile and add fresh photos.","День перемен: загляните в анкеты из других городов.":"A day of change: look at profiles from other cities.","День заботы: тёплое слово или подарок сработают лучше всего.":"A day of care: a kind word or a gift works best.","День тишины: присмотритесь к тем, кто вам уже ответил.":"A quiet day: take a closer look at those who have already replied.","День решений: смело предлагайте встречу.":"A day of decisions: go ahead and suggest meeting.","День завершений: отпустите старое и освободите место новому.":"A day of endings: let go of the old and make room for the new.","Уведомления браузера, когда вкладка свёрнута":"Browser notifications when the tab is minimised","Уведомления на телефон и компьютер, даже когда сайт закрыт":"Notifications on your phone and computer, even when the site is closed","Письма на почту о взаимных симпатиях и новых сообщениях":"Emails about mutual likes and new messages","Заблокированные":"Blocked","Вы никого не блокировали.":"You haven't blocked anyone.","Сайт открыт как приложение.":"The site is open as an app.","Иконка «Любовь в цифрах» появится на экране телефона или компьютера, сайт будет открываться без адресной строки.":"A Love in Numbers icon will appear on your phone or computer, and the site will open without the address bar.","На iPhone и iPad: откройте сайт в Safari, нажмите «Поделиться» и выберите «На экран Домой».":"On iPhone and iPad: open the site in Safari, tap Share and choose Add to Home Screen.","Откройте сайт в Chrome, Яндекс Браузере или Edge и выберите в меню «Установить приложение» или «Добавить на главный экран».":"Open the site in Chrome, Yandex Browser or Edge and choose Install app or Add to Home screen in the menu.","Уведомления включены.":"Notifications on.","Уведомления запрещены в настройках браузера.":"Notifications are blocked in your browser settings.","Приложение установлено.":"App installed.","Блокировка снята.":"Unblocked.","Удалить анкету навсегда":"Delete profile permanently","Пожаловаться":"Report","Заблокировать":"Block","Разблокировать":"Unblock","Жалоба на анкету":"Report a profile","Модератор проверит анкету в течение суток, человек не узнает, кто пожаловался.":"A moderator will check the profile within a day; the person won't know who reported them.","Фейковая анкета или чужие фото":"Fake profile or someone else's photos","Просит деньги, мошенничество":"Asks for money, scam","Оскорбления, грубость":"Insults, rudeness","Непристойные фото":"Indecent photos","Похоже, что младше 18 лет":"Looks under 18","Подробности":"Details","Подробности (необязательно)":"Details (optional)","Заодно заблокировать":"Block them too","Отправить жалобу":"Send report","Спасибо! Жалоба отправлена модераторам.":"Thank you! The report has been sent to moderators.","? Анкета пропадёт из поиска, сообщений и ленты, а вы — у этого человека.":"? Their profile will disappear from your search, messages and feed, and yours from theirs.","заблокирован(а). Снять блокировку можно в «Настройках».":"is blocked. You can unblock them in Settings.","Вы и":"You and","понравились друг другу":"like each other","Совместимость":"Compatibility",". Самое время написать первым.":". Time to write first.","Продолжить":"Continue","Идёт запись. Нажмите ещё раз, чтобы отправить.":"Recording. Tap again to send.","Аудиозвонок":"Voice call","Видеозвонок":"Video call","Записать голосовое сообщение":"Record a voice message","Отправить голосовое сообщение":"Send voice message","Голосовое сообщение":"Voice message","Голосовое":"Voice message","Звонок":"Call","Звонок без ответа":"Missed call","Номера карт в переписке запрещены: так мы защищаем от мошенников.":"Card numbers aren't allowed in chats: this protects you from scammers.","Ссылки и телефоны можно отправить, когда собеседник вам ответит.":"You can send links and phone numbers once the other person replies.","Этот браузер не умеет записывать звук.":"This browser can't record audio.","Нет доступа к микрофону. Разрешите его в настройках браузера.":"No microphone access. Allow it in your browser settings.","Вызываем…":"Calling…","Выключить микрофон":"Mute microphone","Выключить камеру":"Turn off camera","Завершить звонок":"End call","Ответить":"Answer","Не отвечает. В демо-версии звонки не соединяются: они заработают, когда сайт будет работать на сервере.":"No answer. Calls don't connect in the demo version: they'll work once the site runs on a server.","Не отвечает.":"No answer.","Входящий видеозвонок":"Incoming video call","Входящий звонок":"Incoming call","Звонок от":"Call from","Соединяем…":"Connecting…","Связь прервалась.":"The connection dropped.","Занято.":"Busy.","Звонок отклонён.":"Call declined.","Звонок завершён.":"Call ended.","Этот браузер не поддерживает звонки.":"This browser doesn't support calls.","Нет доступа к камере или микрофону. Разрешите их в настройках браузера.":"No camera or microphone access. Allow them in your browser settings.","Укажите обе даты.":"Enter both dates.","Наша совместимость по дате рождения —":"Our birthday compatibility is",". Проверь свою пару в «Любовь в цифрах»":". Check your match on Love in Numbers","Ссылка скопирована: отправьте её другу.":"Link copied: send it to a friend.","Скопируйте ссылку и отправьте другу:":"Copy the link and send it to a friend:","Готово":"Done","Укажите почту: на неё придёт код для входа.":"Enter your email: we'll send a sign-in code to it.","Мы отправили код на":"We've sent a code to",". Введите его и нажмите кнопку ещё раз.":". Enter it and press the button again.","Введите 6 цифр из письма.":"Enter the 6 digits from the email.","Почта подтверждена. Осталось заполнить анкету.":"Email confirmed. Now fill in your profile.","Выйти из аккаунта? Анкета, фото и переписка сохранятся, войти можно по почте.":"Sign out? Your profile, photos and chats are kept; you can sign in again by email.","Удалить анкету навсегда? Фото, переписка, симпатии и покупки будут удалены без возможности восстановления.":"Delete your profile permanently? Photos, chats, likes and purchases will be deleted and can't be restored.","Удалить навсегда":"Delete permanently","Анкета удалена.":"Profile deleted.","Сессия закончилась, войдите снова.":"Your session has ended, please sign in again.","Написать можно после взаимной симпатии, друзьям или с VIP.":"You can write after a mutual like, to friends or with VIP.","симпатий. С VIP ограничений нет.":"likes. No limits with VIP.","Не хватает монет.":"Not enough coins.","Код уже отправлен. Новый можно запросить через минуту.":"The code has been sent. You can request a new one in a minute.","Неверный код. Проверьте письмо.":"Wrong code. Check the email.","Код устарел, запросите новый.":"The code has expired, request a new one.","Слишком много попыток. Запросите новый код.":"Too many attempts. Request a new code.","В имени можно использовать только буквы, пробел, дефис и апостроф.":"Names may contain only letters, spaces, hyphens and apostrophes.","В названии города можно использовать буквы, цифры, пробел и дефис.":"City names may contain letters, digits, spaces and hyphens.","Не удалось загрузить фото: выберите JPG или PNG.":"Couldn't upload the photo: choose a JPG or PNG.","Файл слишком большой.":"The file is too large.","Проверьте адрес почты.":"Check the email address.","Анкета заблокирована модератором. Если это ошибка, напишите по адресу из пользовательского соглашения.":"Your profile was blocked by a moderator. If this is a mistake, write to the address in the Terms of Use.","Нет связи с сервером. Проверьте интернет.":"Can't reach the server. Check your connection.","Не получилось. Попробуйте ещё раз.":"Something went wrong. Please try again.","Новое событие":"New event","Любовь в цифрах — знакомства по дате рождения.":"Love in Numbers: dating by date of birth.","сделал(а) вам подарок.":"sent you a gift.","Мы используем cookie и Яндекс Метрику, чтобы сайт работал и становился удобнее. Подробнее — в":"We use cookies and Yandex Metrica to keep the site working and improve it. Details in the","политике конфиденциальности.":"privacy policy.","Понятно":"Got it","на проверке":"under review","отклонено":"rejected","Оплата пока не подключена: владельцу сайта нужно указать данные магазина Т-Кассы.":"Payments aren't connected yet: the site owner needs to add the T-Kassa shop details.","Звезда ":"Star ","Даю":"I give my","политику конфиденциальности":"privacy policy","Чтобы создать анкету, нужно согласие на обработку персональных данных.":"To create a profile, we need your consent to the processing of personal data.","подарил(а) вам:":"gave you:","подарок":"a gift","Проверьте, правильно ли заполнены поля.":"Please check the fields.","Слишком часто. Подождите немного и попробуйте снова.":"Too often. Wait a little and try again.","Сначала заполните анкету.":"Fill in your profile first.","Не удалось отправить письмо. Попробуйте ещё раз через минуту.":"Couldn't send the email. Try again in a minute.","Не удалось отправить голосовое сообщение.":"Couldn't send the voice message.","Нет доступа.":"Access denied.","Разрешаю показывать мою анкету другим пользователям (":"I allow my profile to be shown to other users (","согласие на распространение":"consent to dissemination","Без разрешения показывать анкету другие пользователи не смогут её увидеть.":"Without permission to show your profile, other users won't be able to see it.","Откройте «Настройки», раздел «Аккаунт», и нажмите кнопку удаления анкеты.":"Open Settings, the Account section, and tap the delete profile button.","Мы используем cookie, чтобы вы оставались в аккаунте. С вашего разрешения включим ещё Яндекс Метрику — статистику посещений. Подробнее — в":"We use cookies to keep you signed in. With your permission we'll also enable Yandex Metrica visit statistics. Details in the","Только нужные":"Essential only","Мои данные":"My data","Можно скачать всё, что сайт хранит о вас: анкету, согласия, симпатии, переписку и покупки.":"You can download everything the site stores about you: profile, consents, likes, messages and purchases.","Скачать мои данные":"Download my data","Настройки cookie":"Cookie settings","Выбор cookie сброшен: спросим заново при следующем открытии сайта.":"Cookie choice reset: we'll ask again next time you open the site.","Файл с вашими данными скачан.":"Your data file has been downloaded.","Уведомления на телефон пока не включены на сайте.":"Phone notifications aren't enabled on the site yet.","С этой почтой пользоваться сайтом нельзя: анкета была заблокирована модератором. Если это ошибка, напишите по адресу из пользовательского соглашения.":"This email can't be used on the site: the profile was blocked by a moderator. If this is a mistake, write to the address in the Terms of Use.","Подробнее о расчёте":"More about the calculation","Свернуть":"Collapse","Фильтры":"Filters","Скрыть фильтры":"Hide filters","Возраст:":"Age:","Возраст до":"Age up to","Профиль":"Profile","Ещё":"More","Разделы":"Sections","Другие разделы":"Other sections","Анкета заполнена на":"Profile completed:","Анкеты с фото и рассказом о себе получают заметно больше симпатий и ответов.":"Profiles with photos and a few words about yourself get noticeably more likes and replies.","Добавьте главное фото":"Add a main photo","Добавить":"Add","Напишите пару слов о себе":"Write a few words about yourself","Добавьте ещё фото (лучше 3 и больше)":"Add more photos (3 or more is best)","Подтвердите фото селфи":"Verify your photo with a selfie","Подтвердить":"Verify","Дата рождения и город":"Date of birth and city","Позже":"Later","Вы среди первых на сайте":"You're one of the first on the site"," в городе":" in","Пока анкет немного. Пригласите друзей и подруг — чем больше людей, тем точнее подбор по дате рождения.":"There aren't many profiles yet. Invite your friends: the more people, the better the birthday matching.","Пригласить друзей":"Invite friends","Ссылка скопирована: отправьте её друзьям.":"Link copied: send it to your friends.","Отправьте друзьям ссылку:":"Send your friends the link:","Заполнить":"Fill in","Шаг":"Step","из 3":"of 3","Далее":"Next","Назад":"Back","Стихия":"Element","Восточный знак":"Chinese zodiac","Проверить совместимость":"Check compatibility","Как мы подбираем пару":"How we find your match","Любовь, которая совпала":"Love that matched","Когда числа сходятся, остальное приходит само: прогулки на закате, осень вдвоём и разговоры до утра.":"When the numbers align, the rest follows: sunset walks, autumn together and talks till dawn.","Закат на двоих":"Sunset for two","Число судьбы 2 и 6: «вода и огонь»":"Life path 2 and 6: “water and fire”","Притяжение":"Attraction","Аркан пары «Влюблённые»":"Couple's arcana: The Lovers","Осень вдвоём":"Autumn together","Стихии Земля и Вода":"Elements Earth and Water","Тепло рядом":"Warmth close by","Восточные знаки Кролик и Собака":"Chinese signs Rabbit and Dog","Фотографии — иллюстрации.":"Photos are illustrations.","Пара целуется на берегу моря на закате":"A couple kissing on the beach at sunset","Мужчина и девушка вот-вот поцелуются":"A man and a girl about to kiss","Мужчина держит девушку на руках в осеннем парке":"A man holding a woman in an autumn park","Девушка прижимается к мужчине в осеннем лесу":"A woman cuddling a man in an autumn forest","Знакомства, где дата рождения говорит первой. Мы сравниваем число судьбы, стихию, восточный знак и аркан пары и показываем людей по совместимости.":"Dating where your birthday speaks first. We compare life path numbers, elements, Chinese signs and the couple's arcana, then show people by compatibility.","Проверить две даты":"Check two dates","Две даты, один процент":"Two dates, one percentage","Введите свою дату рождения и дату человека, о котором думаете. Чем выше совместимость, тем сильнее пересекаются круги.":"Enter your birthday and the birthday of the person on your mind. The higher the compatibility, the more the circles overlap.","Процент на фото показывает совместимость с вашей датой из калькулятора.":"The percentage on each photo is the compatibility with your date from the calculator.","Четыре системы,":"Four systems,","одна цифра":"one number","Две даты":"Two dates","Ваша и человека напротив. Больше для расчёта ничего не нужно.":"Yours and the other person's. Nothing else is needed.","Четыре системы":"Four systems","Число судьбы, знак и стихия, восточный год, аркан пары.":"Life path number, sign and element, Chinese year, couple's arcana.","Один процент":"One percentage","По нему выстроены анкеты в поиске: сначала самые близкие.":"Search results are sorted by it, closest first.","Девять чисел судьбы, по которым мы ищем пару. Фотографии — иллюстрации.":"Nine life path numbers we match by. Photos are illustrations.","Лидер":"Leader","Дипломат":"Diplomat","Творец":"Creator","Строитель":"Builder","Искатель":"Seeker","Хранитель":"Keeper","Мыслитель":"Thinker","Стратег":"Strategist","Мудрец":"Sage","Выберите город, чтобы увидеть, кто там ищет пару. Сначала идут самые совместимые с вашей датой.":"Pick a city to see who is looking for a match there. The most compatible with your date come first.","Знакомиться, смотреть анкеты и считать совместимость можно бесплатно. VIP и монеты открывают дополнительные возможности.":"Meeting people, browsing profiles and checking compatibility are free. VIP and coins unlock extra features.","Для всех, кто пришёл знакомиться.":"For everyone who came to meet someone.","Для тех, кто не хочет ждать взаимности.":"For those who don't want to wait for a match.","Начать":"Start","от 3 дней":"from 3 days","Девушка в розовом платье с перьями у светлой стены":"A woman in a pink feathered dress by a light wall","Девушка в голубом на фоне неонового сердца":"A woman in blue in front of a neon heart","Девушка в жемчужном уборе у зеркала":"A woman in a pearl headpiece by a mirror","Любовь":"Love","в цифрах":"in numbers","Любовь в цифрах":"Love in numbers","Свайпайте анкеты, а мы покажем, насколько вы совпадаете по дате рождения.":"Swipe through profiles and we'll show how well your birthdays match.","Создать анкету":"Create profile","Войти":"Log in","Число судьбы, стихия, восточный знак и аркан пары — в одном проценте.":"Life path number, element, Chinese sign and the couple's arcana in one percentage.","Нет":"Nope","Предыдущее фото":"Previous photo","Следующее фото":"Next photo","Анкета сохранена.":"Profile saved.","Как это работает":"How it works","Цены":"Pricing","Совпали по цифрам":"Matched by numbers","Две даты рождения — один процент. Фото — иллюстрации, процент посчитан для примерных дат.":"Two birth dates, one percentage. Photos are illustrations; the percentage is calculated for sample dates.","Как мы считаем":"How we calculate","Знакомства по дате рождения":"Dating by date of birth","Ищете серьёзные отношения, новую дружбу или просто интересного собеседника? «Любовь в цифрах» показывает анкеты людей рядом с вами и сразу считает, насколько вы совпадаете: по числу судьбы, знаку зодиака и стихии, восточному году и аркану пары. Чем выше процент, тем раньше человек окажется в вашей ленте.":"Looking for a serious relationship, a new friendship or just someone interesting to talk to? Love in Numbers shows profiles of people near you and instantly calculates how well you match: by life path number, zodiac sign and element, Chinese year and the couple's arcanum. The higher the percentage, the sooner that person appears in your feed.","Создайте анкету за минуту, добавьте до 10 фото и свайпайте: вправо — симпатия, влево — дальше. Когда симпатия взаимная, откроется переписка, а в ней — голосовые сообщения и видеозвонки. Сайт для тех, кому есть 18 лет.":"Create a profile in a minute, add up to 10 photos and swipe: right to like, left to pass. When the like is mutual, a chat opens with voice messages and video calls. For adults 18+ only.","Правовая информация":"Legal","Сервис":"Service","Калькулятор совместимости":"Compatibility calculator","Написать нам":"Contact us","Правила общения":"Community rules","по числу судьбы":"by life path number","Бесплатный тариф":"Free plan","Анкеты по этим условиям закончились.":"No more profiles match these settings.","Выберите другой город, смягчите фильтры или зайдите завтра.":"Pick another city, loosen the filters or come back tomorrow.","Серьёзные отношения":"Serious relationship","Создать семью":"Start a family","Дружба":"Friendship","Общение":"Chatting","Детей нет":"No kids","Есть дети":"Have kids","Хочу детей":"Want kids","Не курю":"Don't smoke","Курю иногда":"Smoke sometimes","Курю":"Smoke","Цель знакомства":"Looking for","Рост, см":"Height, cm","Например, 170":"For example, 170","Дети":"Kids","Курение":"Smoking","Не указано":"Not specified","Интересы":"Interests","(до 8)":"(up to 8)","Любая":"Any","Сейчас в сети":"Online now","Только с фото":"With photos only","В сети":"Online","в сети":"online","Общие интересы:":"Shared interests:","см":"cm","Избранное":"Favourites","☆ В избранное":"☆ Add to favourites","★ В избранном":"★ In favourites","в избранном.":"is in your favourites.","убран(а) из избранного.":"removed from favourites.","В избранном пока никого.":"No favourites yet.","Откройте анкету и нажмите «В избранное», чтобы вернуться к ней позже.":"Open a profile and tap “Add to favourites” to come back to it later.","Укажите цель знакомства и 3 интереса":"Add what you are looking for and 3 interests","Стикеры":"Stickers","Стикер":"Sticker","Можно выбрать до":"You can pick up to","интересов.":"interests.","Путешествия":"Travel","Спорт":"Sport","Йога":"Yoga","Бег":"Running","Велосипед":"Cycling","Горы":"Mountains","Море":"Sea","Природа":"Nature","Кино":"Films","Сериалы":"TV series","Музыка":"Music","Концерты":"Concerts","Театр":"Theatre","Книги":"Books","Кулинария":"Cooking","Рестораны":"Restaurants","Фотография":"Photography","Рисование":"Drawing","Танцы":"Dancing","Игры":"Games","Психология":"Psychology","Астрология":"Astrology","Нумерология":"Numerology","Животные":"Animals","Автомобили":"Cars","Бизнес":"Business","Попасть сюда":"Get here","Вы здесь":"You're here","Вы в фотолинейке":"You're in the top strip","Попасть сюда за":"Get here for","Лучшие анкеты":"Top profiles","число судьбы":"life path number","Анкеты-примеры":"Sample profiles","Две даты рождения — один процент":"Two birthdays, one percentage","Двенадцать месяцев любви":"Twelve months of love","Каждый снимок —":"Every snapshot is","чья-то дата":"someone's birthday","Листайте, чтобы оторвать лист":"Scroll to tear off a page","Обезьяна + Дракон":"Monkey + Dragon","Огонь + воздух":"Fire + air","Он":"He","Она":"She","Отрывной":"Tear-off","календарь пары":"couple's calendar","Пара на носу лодки подплывает к причалу":"A couple on the bow of a boat approaching a pier","Пример:":"Example:","Сделайте снимок":"Take a snapshot","Сегодня":"Today","сегодня":"today","Совпадение":"Match","совпадение":"match","Союзники по восточному кругу":"Allies in the Chinese zodiac circle","Стихии усиливают друг друга":"The elements strengthen each other","Хороший день, чтобы познакомиться":"A good day to meet someone","Числа судьбы из одной семьи: ритм жизни совпадает":"Life path numbers from one family: your rhythms match","Щёлк!":"Click!","аркан «Влюблённые»":"arcanum «The Lovers»","совместимость пары":"couple compatibility","листопад":"falling leaves","закат у моря":"sunset by the sea","— радость, лёгкость, много общих друзей":"— joy, ease, lots of mutual friends","январь":"January","февраль":"February","март":"March","апрель":"April","май":"May","июнь":"June","июль":"July","август":"August","сентябрь":"September","октябрь":"October","ноябрь":"November","декабрь":"December","марта":"March","февраля":"February","октября":"October","вторник":"Tuesday","среда":"Wednesday","3 и 9":"3 and 9","Двенадцать":"Twelve","месяцев":"months of","любви":"love","понедельник":"Monday","четверг":"Thursday","пятница":"Friday","суббота":"Saturday","воскресенье":"Sunday","января":"January","апреля":"April","мая":"May","июня":"June","июля":"July","августа":"August","сентября":"September","ноября":"November","декабря":"December","Анкеты в моём городе":"Profiles in my city","@title":"Love in Numbers: dating by date of birth","@ice1":"Hi, {name}! Our compatibility is {pct}% — shall we check if the numbers are right?","@ice2":"We both have life path number {n} — they say such people understand each other without words. True?","@ice3":"I'm {me} and you're {you}. Do you think we'll get along?","@ice4":"Our couple arcana is \"{arc}\". Sounds intriguing 🙂 What do you think it means?","Не знаете, с чего начать? Нажмите на подсказку:":"Not sure how to start? Tap a suggestion:","Присоединяйся к «Любовь в цифрах» — знакомства по дате рождения":"Join me on Love in Numbers — dating by date of birth","Флирт и свидания":"Flirting and dates","Семейное положение":"Relationship status","Не в отношениях":"Single","В разводе":"Divorced","Вдовец / вдова":"Widowed","Всё сложно":"It’s complicated","Телосложение":"Body type","Стройное телосложение":"Slim build","Спортивное телосложение":"Athletic build","Обычное телосложение":"Average build","Несколько лишних кг":"A few extra pounds","Крупное телосложение":"Large build","Алкоголь":"Alcohol","Не пью":"Don’t drink","Пью в компании":"Drink socially","Образование":"Education","Среднее образование":"Secondary education","Среднее специальное":"Vocational education","Неоконченное высшее":"Some college","Высшее образование":"Higher education","Учёная степень":"Academic degree","Проживание":"Living situation","Своё жильё":"Own place","Снимаю жильё":"Renting","Живу с родителями":"Live with parents","Живу с соседями":"Live with flatmates","Материальное положение":"Financial situation","Непостоянный доход":"Irregular income","Небольшой стабильный доход":"Small steady income","Средний доход":"Average income","Высокий доход":"High income","Работа, профессия":"Job, profession","Например, инженер":"For example, engineer","Знание языков":"Languages","(до 5)":"(up to 5)","Можно выбрать до 5 языков.":"You can pick up to 5 languages.","Русский":"Russian","Английский":"English","Украинский":"Ukrainian","Казахский":"Kazakh","Узбекский":"Uzbek","Немецкий":"German","Испанский":"Spanish","Французский":"French","Итальянский":"Italian","Турецкий":"Turkish","Китайский":"Chinese","Арабский":"Arabic","Португальский":"Portuguese","Польский":"Polish","Номер телефона":"Phone number","Код из СМС":"Code from the text message","Войти по номеру телефона":"Sign in with phone number","Вход или регистрация":"Sign in or sign up","Получить код":"Get code","Укажите номер телефона: на него придёт СМС с кодом.":"Enter your phone number: we'll text you a code.","Мы отправили СМС с кодом на":"We've texted a code to","Номер подтверждён. Теперь заполните анкету, это займёт минуту.":"Number confirmed. Now fill in your profile, it takes a minute.","Вход по номеру":"Signed in with number","Проверьте номер телефона.":"Check the phone number.","На номера этой страны мы пока не отправляем СМС. Войдите по почте.":"We don't send text messages to this country yet. Sign in by email.","Не удалось отправить СМС. Проверьте номер и попробуйте ещё раз через минуту.":"Couldn't send the text message. Check the number and try again in a minute.","СМС сейчас не отправляются. Войдите по почте или попробуйте позже.":"Text messages aren't being sent right now. Sign in by email or try later.","Вход по телефону пока не работает. Войдите по почте.":"Phone sign-in isn't available yet. Sign in by email.","4 цифры":"4 digits","Введите 4 цифры из СМС.":"Enter the 4 digits from the SMS.","Отправляем код…":"Sending the code…","Проверяем код…":"Checking the code…","Войти через VK ID":"Sign in with VK ID","Войти с Яндекс ID":"Sign in with Yandex ID","Вход отменён. Можно войти по номеру телефона или почте.":"Sign-in cancelled. You can sign in with your phone number or email.","Ссылка для входа устарела. Нажмите кнопку входа ещё раз.":"The sign-in link has expired. Press the sign-in button again.","Вы вошли. Проверьте данные и заполните анкету, это займёт минуту.":"You are signed in. Check the details and fill in your profile, it takes a minute.","Войдите или зарегистрируйтесь через VK ID, Яндекс ID, Одноклассники или Mail.ru. Пароль не нужен.":"Sign in or sign up with VK ID, Yandex ID, Odnoklassniki or Mail.ru. No password needed.","Регистрация скоро откроется. Загляните чуть позже.":"Sign-up opens very soon. Please check back a little later.","Вход отменён. Нажмите кнопку VK ID или Яндекс ID ещё раз.":"Sign-in cancelled. Tap the VK ID or Yandex ID button again.","Не получилось войти через VK ID или Яндекс ID. Попробуйте ещё раз.":"Could not sign in with VK ID or Yandex ID. Please try again.","Вход по почте и телефону выключен. Войдите через VK ID или Яндекс ID.":"Sign-in by email and phone is turned off. Sign in with VK ID or Yandex ID.","Правила рекомендаций":"Recommendation rules","Правила сообщества":"Community rules","Как пожаловаться":"How to report","Поддержка: b1.u@bk.ru":"Support: b1.u@bk.ru","Ежедневно, 10:00–19:00 по Москве":"Daily, 10:00–19:00 Moscow time","Откройте анкету и нажмите «Пожаловаться» или «Заблокировать». На сообщения можно пожаловаться прямо из переписки: флажок ⚑ вверху окна. Модератор проверит жалобу в течение суток. Заблокированный человек пропадёт из поиска, сообщений и ленты. Снять блокировку можно в «Настройках». Что нельзя публиковать, написано в":"Open the profile and tap Report or Block. You can report messages right from the conversation: the ⚑ flag at the top of the window. A moderator reviews reports within a day. A blocked person disappears from search, messages and the feed. You can unblock them in Settings. What you can’t post is described in the","Как подбираются анкеты?":"How are profiles picked?","Сначала идут самые совместимые с вашей датой рождения, а в фотолинейке — поднятые и VIP-анкеты. Какие данные для этого используются, написано в":"The most compatible with your date of birth come first, and the photo strip starts with boosted and VIP profiles. Which data is used for this is described in the","правилах рекомендаций":"recommendation rules","правилах сообщества":"community rules","Не нашли ответ? Напишите в чат поддержки или на почту":"Didn’t find an answer? Write to the support chat or email","Отвечаем ежедневно с 10:00 до 19:00 по Москве.":"We reply daily from 10:00 to 19:00 Moscow time.","Сначала идут самые совместимые с вашей датой рождения.":"The most compatible with your date of birth come first.","Как мы подбираем анкеты":"How we pick profiles","Мы используем cookie и память браузера, чтобы сайт работал и вы оставались в аккаунте. Подробнее — в":"We use cookies and browser storage to keep the site working and you signed in. Learn more in our","Куда прислать чек об оплате? Укажите почту, банк отправит чек туда.":"Where should we send the receipt? Enter your email and the bank will send it there.","Проверьте почту: в адресе должен быть знак @ и домен.":"Check the email: the address needs an @ sign and a domain.","Перейти к оплате":"Go to payment","Совместимость знаков зодиака":"Zodiac sign compatibility","Совместимость чисел судьбы":"Life path number compatibility","Пригласите друзей — получите VIP":"Invite friends, get VIP","Когда друг зарегистрируется по вашей ссылке и добавит фото в анкету, вы оба получите 7 дней VIP.":"When a friend signs up with your link and adds a photo to their profile, you both get 7 days of VIP.","Ваша ссылка-приглашение":"Your invitation link","Поделиться":"Share","Скопировать ссылку":"Copy link","Пришли по ссылке:":"Joined via your link:","Получено бонусов:":"Bonuses received:","30 монет":"30 coins","Поднять анкету на сутки":"Boost profile for a day","сутки первой в поиске":"top of search for a day","Попробовать недорого":"Try it for less","Анкета первой в поиске на сутки — без монет":"Your profile at the top of search for a day, no coins needed","Маленький пакет монет на подарки":"A small coin pack for gifts","Можно поднять её и без монет — за":"You can also boost it without coins for","Поднять анкету без монет:":"Boost profile without coins:","Онлайн в вашем городе":"Online in your city","Показать всех":"Show all","Кто может мне писать":"Who can message me","Все: взаимные симпатии, друзья и VIP":"Everyone: mutual likes, friends and VIP","Только при взаимной симпатии и друзья":"Only mutual likes and friends","Без взаимности — только при совместимости от 70%":"Without a mutual like: only at 70%+ compatibility","Ответить на ваше сообщение может любой, кому вы написали первым.":"Anyone you message first can reply to you.","Писать вам могут все.":"Everyone can message you.","Писать вам смогут только при взаимной симпатии.":"Only mutual likes can message you.","Без взаимности вам смогут писать только при совместимости от 70%.":"Without a mutual like, only people with 70%+ compatibility can message you.","Этот человек принимает сообщения только при взаимной симпатии.":"This person only accepts messages after a mutual like.","Этот человек принимает сообщения без взаимной симпатии только при совместимости от 70%.":"Without a mutual like, this person only accepts messages at 70%+ compatibility.","Сообщение скрыто: похоже на рекламу или приглашение в другой мессенджер.":"Message hidden: looks like an ad or an invitation to another messenger.","Показать":"Show","Сообщение скрыто":"Message hidden","Жалоба отправлена. Модератор проверит переписку.":"Report sent. A moderator will review the conversation.","Любые":"Any","Любое":"Any","Отменить ответ":"Cancel reply","Это сообщение уже не в ленте переписки.":"This message is no longer in the chat history.","Добавьте фото":"Add a photo","Сейчас вместо фото у вас число судьбы. Анкеты с фото получают заметно больше симпатий и ответов.":"Right now your profile shows your life path number instead of a photo. Profiles with photos get noticeably more likes and replies.","Загрузите фото, где видно ваше лицо: в анкете можно только фото реальных людей, без картинок и рисунков.":"Upload a photo where your face is visible: profiles only allow photos of real people, no pictures or drawings.","Полный разбор пары":"Full couple report","Бесплатно вы видите общий процент. В полном разборе пара раскладывается по темам:":"For free you see the overall percentage. The full report breaks your couple down by topic:","Где вам легко":"Where it’s easy for you","Где будет искрить":"Where sparks will fly","Как говорить друг с другом":"How to talk to each other","Удачные даты для свидания":"Good dates for a date","Советы для пары":"Advice for the couple","Открыть полный разбор":"Open the full report","Войдите или создайте анкету, чтобы открыть полный разбор пары.":"Sign in or create a profile to open the full couple report.","Сначала укажите обе даты рождения в калькуляторе.":"First enter both birth dates in the calculator.","Разбор по четырём системам — число судьбы, знак и стихия, восточный год и аркан пары — и советы для вашей пары:":"A report on four systems — life path number, sign and element, Chinese year and the couple’s arcana — plus tips for your couple:","Разбор сохранится в профиле":"The report is saved in your profile","Оплата на защищённой странице Т-Кассы: карта, СБП, T-Pay, SberPay. Чек придёт на почту. Нажимая «Оплатить», вы принимаете":"Payment on the secure T-Kassa page: card, SBP, T-Pay, SberPay. The receipt is sent by email. By clicking “Pay” you accept","Расчёт носит развлекательный характер.":"The calculation is for entertainment only.","Полный разбор пока доступен только на русском языке.":"The full report is only available in Russian for now.","Разбор сохранён в профиле, в разделе «Мои разборы пар».":"The report is saved in your profile under “My couple reports”.","Мои разборы пар":"My couple reports","Ваша дата":"Your date","Полный разбор по дате рождения":"Full birth-date report","Введите свою дату рождения и получите личный разбор по пяти системам:":"Enter your birth date and get a personal report based on five systems:","Главное: сильные стороны и ловушки":"The essentials: strengths and pitfalls","Нумерология и число судьбы":"Numerology and life path number","Знак, стихия и восточный год":"Sign, element and Chinese year","Матрица судьбы: пять главных арканов":"Destiny matrix: the five main arcana","Вы в любви и кого искать":"You in love and who to look for","Личный год и удачные дни для свиданий":"Personal year and lucky days for dates","Войдите или создайте анкету, чтобы открыть полный разбор.":"Sign in or create a profile to open the full report.","Личный разбор по пяти системам — нумерология, знак и стихия, восточный год, матрица судьбы и личный год:":"A personal report based on five systems — numerology, sign and element, Chinese year, destiny matrix and personal year:","Разбор сохранён в профиле, в разделе «Мои разборы».":"The report is saved in your profile under “My reports”.","Мои разборы":"My reports","Оплатить полный разбор за":"Pay for the full report:","Число судьбы, детство и число дня рождения":"Life path number, childhood and birthday number","Квадрат Пифагора":"Pythagorean square","Знак, декада, стихия и восточный год":"Sign, decan, element and Chinese year","Матрица судьбы, род и предназначение":"Destiny matrix, family line and purpose","Любовь, работа и деньги":"Love, work and money","Периоды жизни, личный год и месяцы":"Life periods, personal year and months","Удачные дни для свиданий":"Lucky days for dates","Подробный личный разбор по пяти системам — нумерология, квадрат Пифагора, знак зодиака, восточный год и матрица судьбы. Шестнадцать разделов:":"A detailed personal report based on five systems — numerology, the Pythagorean square, zodiac sign, Chinese year and destiny matrix. Sixteen sections:","Подробный личный разбор по пяти системам — нумерология, квадрат Пифагора, знак зодиака, восточный год и матрица судьбы. Двадцать один раздел:":"A detailed personal report based on five systems — numerology, the Pythagorean square, zodiac sign, Chinese year and destiny matrix. Twenty-one sections:","Квадрат Пифагора и его линии":"Pythagorean square and its lines","Совместимость со всеми знаками и числами":"Compatibility with every sign and number","Этапы жизни, личный год и прогноз":"Life stages, personal year and forecast","Месяцы, неделя и удачные дни для свиданий":"Months, week and lucky days for dates","Полный доступ: все функции бесплатно":"Full access: all features free","Открыть бесплатно":"Open for free","Вы вошли. Посмотрите, кто уже на сайте. Чтобы ставить симпатии и писать, заполните анкету — это минута.":"You're signed in. See who is already here. To send likes and messages, fill in your profile — it takes a minute.","Заполнить анкету и познакомиться":"Fill in your profile and meet people","Заполнить анкету, чтобы познакомиться":"Fill in your profile to get acquainted","Заполнить анкету":"Fill in profile","Уже на сайте":"Already here","Смотреть все анкеты":"See all profiles","Войти и смотреть всех":"Sign in to see everyone","@liveCount":"Profiles in this city: {n}","@liveOnline":"online now: {n}","Одноклассники":"Odnoklassniki","Сайт получит только имя, пол, дату рождения и фото профиля. От вашего имени ничего не публикуем.":"The site only gets your name, gender, date of birth and profile photo. We never post anything on your behalf.","Ваша дата рождения — покажем совместимость с каждым, без регистрации":"Your date of birth — we'll show compatibility with everyone, no sign-up needed","Укажите дату рождения: так мы покажем совместимость с этим человеком.":"Enter your date of birth so we can show your compatibility with this person.","Сайт только для тех, кому есть 18 лет.":"The site is for people aged 18 and over.","или войдите по почте — пришлём код":"or sign in by email — we'll send a code","Вход администратора":"Admin sign-in","Посчитайте совместимость — без регистрации":"Check your couple's compatibility — no sign-up","Посчитать":"Calculate","Отправить разбор партнёру":"Send the reading to your partner","Скачать картинку для сторис":"Download a story image","Кто в вашем городе совпадает на 85%+":"Who in your city is an 85%+ match","Открыть разбор отдельной страницей":"Open the reading as a separate page","Посмотри наш разбор совместимости по датам рождения":"Look at our birth-date compatibility reading","Ссылка на разбор скопирована: отправьте её партнёру.":"Link to the reading copied: send it to your partner.","Скопируйте ссылку и отправьте партнёру":"Copy the link and send it to your partner","Фото — примеры":"Sample photos","Разбор по дате рождения":"Birth date reading","Открыть разбор":"Open the reading","Личный разбор · без регистрации":"Personal reading · no sign-up","Пять систем: нумерология, квадрат Пифагора, знак зодиака, восточный год и матрица судьбы. Двадцать один раздел о характере, любви, работе и деньгах.":"Five systems: numerology, the Pythagorean square, zodiac sign, Chinese year and the destiny matrix. Twenty-one sections on character, love, work and money.","Получить разбор · 99 ₽":"Get the reading · 99 ₽","Оплата картой или по СБП. Разбор откроется сразу, а ссылка на него придёт на почту.":"Pay by card or SBP. The reading opens right away, and a link to it is emailed to you.","Ваши разборы на этом устройстве:":"Your readings on this device:","Без регистрации: разбор откроется сразу после оплаты, ссылка придёт на почту":"No sign-up: the reading opens right after payment, the link is emailed to you","Разбор не найден. Откройте его по ссылке из письма.":"Reading not found. Open it from the link in the email.","Укажите дату рождения.":"Enter your date of birth.","Разбор пока доступен только на русском языке.":"The reading is only available in Russian for now.","Посчитайте совместимость":"Check your compatibility","Две даты рождения — процент и разбор пары по четырём системам. Без регистрации.":"Two birth dates — a percentage and a couple reading across four systems. No sign-up.","Получить полный разбор":"Get the full reading","Оплатить разбор пары за":"Pay for the couple reading:","Подробный разбор вашей пары по пяти системам — нумерология, квадрат Пифагора, знаки зодиака, восточный год и матрица судьбы. Пятнадцать разделов:":"A detailed reading of your couple across five systems — numerology, the Pythagorean square, zodiac signs, the Eastern year and the destiny matrix. Fifteen sections:","Пятнадцать разделов: портреты обоих в любви, матрица судьбы и квадраты Пифагора пары, быт и деньги, год и месяцы пары, удачные даты. Без регистрации.":"Fifteen sections: both of you in love, the couple’s destiny matrix and Pythagorean squares, home and money, the couple’s year and months, lucky dates. No sign-up.","Главное о паре: сила, ловушка и задача союза":"The essentials: strength, trap and purpose of the union","Портреты обоих в любви: язык любви, идеальное свидание, что разрушает":"Both of you in love: love language, ideal date, what destroys it","Где вам легко и где будет искрить":"Where it’s easy and where sparks will fly","Знаки и восточный год пары":"The couple’s signs and Eastern years","Матрица судьбы пары: любовь, деньги, предназначение":"The couple’s destiny matrix: love, money, purpose","Квадраты Пифагора рядом: в чём вы дополняете друг друга":"Pythagorean squares side by side: how you complement each other","Быт и деньги: кто за что отвечает":"Home and money: who takes care of what","Год пары и 12 месяцев вперёд":"The couple’s year and the next 12 months","Удачные даты для свиданий и советы":"Lucky dates for dates, and advice","Полный разбор пары · 99 ₽":"Full couple reading · 99 ₽","15 разделов: портреты обоих в любви, матрица судьбы и квадраты Пифагора пары, быт и деньги, год и месяцы пары, удачные даты. Без регистрации, оплата картой или по СБП.":"15 sections: both of you in love, the couple’s destiny matrix and Pythagorean squares, home and money, the couple’s year and months, lucky dates. No sign-up, pay by card or SBP.","Купить разбор пары":"Buy the couple reading","Укажите обе даты рождения.":"Enter both birth dates.","Разбор пары · без регистрации":"Couple reading · no sign-up","Пять систем для двоих: нумерология, квадрат Пифагора, знаки зодиака, восточный год и матрица судьбы. Пятнадцать разделов о любви, общении, быте и деньгах вашей пары.":"Five systems for two: numerology, the Pythagorean square, zodiac signs, the Eastern year and the destiny matrix. Fifteen sections on your couple’s love, communication, home and money.","Четыре системы совместимости с баллами":"Four compatibility systems with scores","Вы в любви: язык любви, свидание, что разрушает":"You in love: love language, dates, what destroys it","Партнёр в любви: как его покорить и чего избегать":"Your partner in love: how to win them and what to avoid","Знаки зодиака и восточный год пары":"The couple’s zodiac signs and Eastern years","Год пары: этот и следующий":"The couple’s year: this one and the next","Месяцы пары на год вперёд":"The couple’s months for the year ahead","Удачные даты для свиданий":"Lucky dates for going out","Получить разбор пары · 99 ₽":"Get the couple reading · 99 ₽","Полный разбор пары за 99 ₽ — пятнадцать разделов":"Full couple reading for 99 ₽ — fifteen sections","Мы совместимы на":"We are compatible at","Поделиться с друзьями":"Share with friends","Посмотри наш разбор по датам рождения":"See our reading by birth dates","Карточка сохранена, ссылка скопирована: отправьте их друзьям.":"Card saved and link copied: send them to your friends.","Карточка сохранена: отправьте её друзьям.":"Card saved: send it to your friends.","Отправить фото":"Send a photo","Открыть фото":"Open photo","Пожаловаться на фото":"Report this photo","Выберите картинку: JPG, PNG или WebP.":"Choose a picture: JPG, PNG or WebP.","Не удалось открыть эту картинку. Попробуйте другую.":"Couldn't open this picture. Try another one.","Отправлено":"Sent","Доставлено":"Delivered","Прочитано":"Read","Фото можно отправить, когда собеседник вам ответит.":"You can send a photo once the other person has replied.","Подбор на сегодня":"Today's picks","обновляется каждый день":"updated every day","Полный разбор вашей пары":"Full reading of your couple","15 разделов: сильные стороны, ссоры, деньги и быт, удачные месяцы":"15 sections: strengths, quarrels, money and home life, lucky months","Дата рождения партнёра в разборе скрыта: её знает только сайт, вы увидите знак, число и выводы.":"Your partner's date of birth is hidden in the reading: only the site knows it, you will see the sign, number and conclusions.","Почему «Любовь в цифрах»":"Why “Love in Numbers”","Знакомства, где сразу видно, подходите ли вы друг другу":"Dating where you can see right away whether you suit each other","Совместимость — бесплатно и сразу":"Compatibility — free and instant","Две даты рождения — процент по четырём системам: число судьбы, знак и стихия, восточный год, аркан. Без регистрации, время и место рождения не нужны.":"Two dates of birth give a percentage across four systems: life path number, sign and element, Eastern year, arcana. No sign-up, no birth time or place needed.","Писать первым — бесплатно":"Writing first is free","Без обязательной подписки: до 15 новых собеседников в день, отвечать — без ограничений. Каждый сам решает, кто может ему писать.":"No mandatory subscription: up to 15 new people a day, replies are unlimited. Everyone decides who may write to them.","Проверка фото":"Photo verification","Значок «фото проверено» в анкете и фильтр «Фото подтверждено» в поиске. Жалобы рассматривает модерация.":"A “photo verified” badge in the profile and a “Photo verified” filter in search. Moderators review reports.","Звонок до встречи":"A call before the date","Аудио- и видеозвонки прямо на сайте — без обмена номерами телефонов.":"Audio and video calls right on the site — no need to exchange phone numbers.","Сообщим, когда появится ваш человек":"We'll tell you when your person appears","Сайт новый, анкет пока немного. Нажмите «Сообщить мне» — напишем на почту, как только появится человек, совместимый с вами от 85%.":"The site is new and there are few profiles so far. Tap “Notify me” — we will email you as soon as someone 85%+ compatible with you joins.","Понятно, почему вы совпали":"Clear why you matched","В каждой анкете — разбивка по системам с пояснениями, а в переписке — подсказки для первого сообщения по вашей паре.":"Every profile shows the breakdown by system with explanations, and the chat suggests first messages for your couple.","Создать анкету бесплатно":"Create a profile for free","Советы о знакомствах":"Dating tips","Откройте анкету и нажмите «Написать». Первым можно бесплатно написать до 15 новым людям в день, с VIP — без ограничения; отвечать можно всегда. Если человек разрешил писать только при взаимной симпатии, сначала поставьте ему симпатию.":"Open the profile and tap “Write”. You can write first to up to 15 new people a day for free, unlimited with VIP; replying is always free. If the person only accepts messages after a mutual like, like them first.","Разборы":"Readings","Разборы по дате рождения":"Readings by date of birth","Разбор друзей":"Friends reading","Характер, любовь, работа и деньги — 21 раздел":"Character, love, work and money — 21 sections","Сильные стороны, ссоры, деньги и быт, удачные месяцы — 15 разделов":"Strengths, quarrels, money and home life, lucky months — 15 sections","Дружба, а в полном разборе — ещё работа и общее дело":"Friendship, and in the full reading also work and joint business","Как вы обращаетесь с деньгами, удачные годы, месяцы и дни":"How you handle money, lucky years, months and days","Открытка со ссылкой и кодом придёт на почту":"A card with a link and code will be emailed","от 99 ₽":"from 99 ₽","Укажите обе даты рождения: вашу и партнёра.":"Enter both dates of birth: yours and your partner's."};
  // короткие куски переводим только целиком, чтобы «по» не ломало «по городам»
  const EN_EXACT = {"день": "day", "месяц": "month", "год": "year", "или": "or", "Поделиться": "Share", "Сохранить": "Save", "по": "under the", "и даю": "and give my", "Войти": "Sign in", "Другое": "Other", "Приложение": "App", "Пью": "Drink", "Вы": "You", "Партнёр": "Partner", "скрыта": "hidden"};
  const CYR = /[А-Яа-яЁё]/;
  // Тексты блока «Кто на сайте подходит вам» (03.12.2026) — отдельной строкой, чтобы не переписывать длинный словарь.
  Object.assign(EN, {"Осталось заполнить анкету": "Your profile is almost ready", "Вы вошли, но анкеты пока нет, поэтому другие люди вас не видят. Имя, дата рождения и город — это одна минута.": "You are signed in but have no profile yet, so other people can't see you. Name, birth date and city take one minute.", "Заполнить анкету": "Fill in the profile", "Осталось добавить фото": "One thing left: add a photo", "С фото можно участвовать в «Паре недели»: каждую среду мы находим участникам по одному человеку, самому совместимому по дате рождения. Это бесплатно.": "With a photo you can take part in “Match of the week”: every Wednesday we find one person for everyone taking part, the most compatible by birth date. It's free.", "Добавить фото": "Add a photo", "Выберем вам пару недели": "We'll pick your match of the week", "Каждую среду в 17:00 по Москве мы находим участникам по одному человеку, самому совместимому по дате рождения. Это бесплатно, выйти можно в любой момент.": "Every Wednesday at 17:00 Moscow time we find one person for everyone taking part, the most compatible by birth date. It's free, and you can leave at any time.", "Участвовать": "Take part", "Не сейчас": "Not now"});
  // «Пара недели» (23.12.2026)
  Object.assign(EN, {"Пара недели": "Match of the week", "Мы выбрали вас друг для друга на эту неделю. Напишите первым — это бесплатно.": "We picked you for each other this week. Write first — it's free.", "Открыть анкету": "Open profile", "Каждую среду в 17:00 по Москве мы выбираем вам одного человека, самого совместимого среди участников. Это бесплатно.": "Every Wednesday at 17:00 Moscow time we pick one person for you, the most compatible among those taking part. It's free.", "Участвовать": "Take part", "Вы участвуете. Подбор — в среду в 17:00 по Москве. Если подходящего человека не найдётся, попробуем через неделю.": "You're in. The match comes on Wednesday at 17:00 Moscow time. If nobody suitable turns up, we'll try again next week.", "Добавьте фото: без него подбор вас пропустит.": "Add a photo: without it you'll be skipped.", "Позвать друга": "Invite a friend", "Вы участвуете. Ждите пару в среду.": "You're in. Expect your match on Wednesday.", "Участвовать в «Паре недели» (подбор по средам)": "Take part in “Match of the week” (every Wednesday)"});
  Object.assign(EN, { "Кто на сайте подходит вам": "Who on the site matches you", "Смотреть всех — бесплатно": "See them all — free",
    "Закончить анкету": "Finish your profile", "Остался один шаг": "One step left", "Прокрутите и выберите дату": "Scroll to choose your date" });
  // Первый экран регистрации и две галочки (29.12.2026)
  Object.assign(EN, {"Давайте знакомиться. Кто вы?": "Let’s get acquainted. Who are you?", "Я мужчина": "I’m a man", "Я девушка": "I’m a woman", "Отметьте два пункта, чтобы продолжить": "Tick both boxes to continue", "Продолжая, вы подтверждаете, что вам есть 18 лет, и принимаете": "By continuing, you confirm that you are at least 18 and accept the", "Укажите, кто вы и кого ищете.": "Tell us who you are and who you’re looking for."});
  // «Скрыть анкету» и скрытый возраст (29.12.2026)
  Object.assign(EN, {"Скрыть мою анкету": "Hide my profile", "Бесплатно. Вас не будет в поиске, на главной и в подборах. Анкету увидят только друзья и те, с кем у вас взаимная симпатия или переписка.": "Free. You won’t appear in search, on the home page or in selections. Only friends, matches and people you’ve messaged with will see your profile.", "Анкета скрыта.": "Your profile is hidden.", "Анкета снова видна.": "Your profile is visible again.", "Анкета скрыта": "Profile hidden", "Анкета скрыта, поднимать её нет смысла. Сначала покажите её в «Настройках».": "Your profile is hidden, so there’s no point boosting it. Make it visible in Settings first.", "Человек скрыл возраст, поэтому подробности расчёта не показываем.": "This person has hidden their age, so we don’t show the details."});
  const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Граница слова нужна только там, где ключ начинается или заканчивается буквой: «Одна стихия (» должно совпасть перед «вода».
  const L = 'А-Яа-яЁё';
  const rxOf = d => new RegExp(Object.keys(d).filter(k => k[0] !== '@').sort((a, b) => b.length - a.length)
    .map(k => (new RegExp(`^[${L}]`).test(k) ? `(?<![${L}])` : '') + reEsc(k) + (new RegExp(`[${L}]$`).test(k) ? `(?![${L}])` : '')).join('|'), 'g');
  // словарь текущего языка; у английского он встроен, остальные загружаются из i18n/ при первом выборе
  const DICTS = { en: { dict: EN, exact: EN_EXACT } };
  let DICT = EN, EXACT = EN_EXACT, RX = null;
  async function loadDict(l) {
    if (l === 'ru') return true;
    if (!DICTS[l]) {
      try {
        const r = await fetch(`i18n/${l}.json`); if (!r.ok) throw new Error(r.status);
        const d = await r.json(); DICTS[l] = { dict: d, exact: d['@exact'] || {} };
      } catch { return false; }
    }
    ({ dict: DICT, exact: EXACT } = DICTS[l]);
    RX = DICTS[l].rx || (DICTS[l].rx = rxOf(DICT));
    return true;
  }
  const tr = s => {
    if (LANG === 'ru' || !RX || !CYR.test(s)) return s;
    const t = s.trim();
    if (DICT[t] || EXACT[t]) return s.replace(t, DICT[t] || EXACT[t]);
    return s.replace(RX, m => DICT[m]);
  };
  // целая фраза с подстановками: по-русски — как в коде, на другом языке — шаблон «@ключ» из словаря (или английский)
  const phrase = (k, ru, vars) => LANG === 'ru' ? ru : (DICT['@' + k] || EN['@' + k]).replace(/\{(\w+)\}/g, (_, v) => vars[v]);
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'content'];
  const origText = new WeakMap(), origAttr = new WeakMap();
  const skip = el => !el || el.closest('[data-raw], script, style, textarea, [data-lang]');
  function trNode(n) {
    if (n.nodeType === 3) {
      if (skip(n.parentElement)) return;
      const rec = origText.get(n);
      if (rec && n.data === rec.out) return;
      const out = tr(n.data);
      if (out !== n.data) { origText.set(n, { ru: n.data, out }); n.data = out; }
    } else if (n.nodeType === 1) {
      if (skip(n)) return;
      trAttrs(n);
      n.querySelectorAll('*').forEach(trAttrs);
      const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
      for (let t; (t = w.nextNode());) trNode(t);
    }
  }
  function trAttrs(el) {
    if (el.closest('[data-raw], [data-lang]')) return;
    for (const a of ATTRS) {
      if (a === 'content' && el.tagName !== 'META') continue;
      const v = el.getAttribute(a); if (!v || !CYR.test(v)) continue;
      const map = origAttr.get(el) || {}; if (map[a] && map[a].out === v) continue;
      const out = tr(v); if (out === v) continue;
      map[a] = { ru: v, out }; origAttr.set(el, map); el.setAttribute(a, out);
    }
  }
  function restore(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode());) { const r = origText.get(t); if (r && t.data === r.out) t.data = r.ru; origText.delete(t); }
    root.querySelectorAll('*').forEach(el => {
      const map = origAttr.get(el); if (!map) return;
      for (const a in map) if (el.getAttribute(a) === map[a].out) el.setAttribute(a, map[a].ru);
      origAttr.delete(el);
    });
  }
  const obs = new MutationObserver(list => {
    if (LANG === 'ru') return;
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(trNode);
      else if (m.type === 'characterData') trNode(m.target);
      else if (m.type === 'attributes') trAttrs(m.target);
    }
  });
  const RU_TITLE = document.title;
  async function applyLang() {
    // словарь не загрузился (нет сети) — остаёмся на русском
    if (!await loadDict(LANG)) LANG = 'ru';
    document.documentElement.lang = LANG;
    $('#langSel').value = LANG;
    // надпись «Выгоднее» на тарифах рисует CSS, поэтому переводим её через переменную
    document.documentElement.style.setProperty('--hit-label', JSON.stringify(LANG === 'ru' ? 'Выгоднее' : (DICT['Выгоднее'] || EN['Выгоднее'])));
    obs.disconnect(); restore(document.head); restore(document.body);
    if (LANG === 'ru') { document.title = RU_TITLE; return; }
    document.title = DICT['@title'] || EN['@title'];
    trNode(document.head); trNode(document.body);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  async function setLang(l) {
    const city = normalizeCity($('#fCity').value);
    LANG = l; store.set('lang', LANG);
    if (LIVE.on && LIVE.authed) LIVE.settings({ lang: LANG });
    fillCityLists(); if (city) $('#fCity').value = cityName(city);
    await applyLang();
    // Перерисовываем то, где есть даты и время, чтобы они вышли в формате выбранного языка.
    if (document.body.classList.contains('in-app')) setView(view);
  }
  $('#langSel').addEventListener('change', e => setLang(e.target.value));
  applyLang();

  $('#home').addEventListener('click', e => { e.preventDefault(); showHome(); });

  /* ---------- амуры: летают по сайту и стреляют из лука по анкетам ---------- */
  // Амур в стиле присланной картинки: рыжие кудри, бирюзовые перьевые крылья, белая повязка, длинный бордовый лук.
  // Рисунок смотрит вправо; влево его разворачивает класс .left. Натянутый лук со стрелой (.aimed) показываем перед выстрелом.
  const CUPID_SVG = `<svg viewBox="0 0 160 140"><g class="flip"><g class="bob">
    <path class="wing back" d="M58 66C44 48 26 36 8 36c6 6 4 10 10 12-6 4-3 9 5 9-5 5-1 10 7 8-3 6 3 9 11 6 4 5 12 6 17-5z" fill="#2f8196" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <path class="wing" d="M62 62C48 42 30 28 10 26c6 7 4 11 11 13-7 4-4 9 4 9-6 5-2 10 6 9-4 5 2 10 10 7 4 5 13 6 21-2z" fill="#5db4c6" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <path class="wing" d="M24 33c8 2 16 8 24 18M20 42c9 1 17 6 25 13M27 51c7 1 13 4 19 9" stroke="#9bd6e0" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path class="wing" d="M33 58c4 4 10 5 16 2M44 63c4 3 10 3 14-1" stroke="#2f8196" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M56 100C50 110 40 114 32 106" stroke="#6b3b2e" stroke-width="12.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M56 100C50 110 40 114 32 106" stroke="#ffd3ba" stroke-width="9.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <ellipse cx="28" cy="102" rx="7" ry="5" transform="rotate(-50 28 102)" fill="#ffd3ba" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M72 104C70 114 68 122 72 130" stroke="#6b3b2e" stroke-width="12.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M72 104C70 114 68 122 72 130" stroke="#ffd3ba" stroke-width="9.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <ellipse cx="77" cy="132" rx="7" ry="4.6" fill="#ffd3ba" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <ellipse cx="73" cy="84" rx="19" ry="21" transform="rotate(-14 73 84)" fill="#ffd3ba" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M60 90c4 8 14 12 24 9" stroke="#f0b090" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>
    <path d="M50 92c12-6 26-6 40 0l-2 12c-3 5-6 1-8 0-3 5-6 3-8 1-3 4-6 4-8 0-3 4-7 3-8-1-3 3-6 1-6-4z" fill="#fbf8f2" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M58 95l-1 9M68 94v10M78 95l1 8" stroke="#d9d0c4" stroke-width="1.2" stroke-linecap="round"/>
    <g class="rest">
      <path d="M84 72C96 76 108 78 122 76" stroke="#6b3b2e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M84 72C96 76 108 78 122 76" stroke="#ffd3ba" stroke-width="7.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M116 26C132 40 134 60 126 76c8 18 4 34-10 46" stroke="#6b3b2e" stroke-width="5.6" fill="none" stroke-linecap="round"/>
      <path d="M116 26C132 40 134 60 126 76c8 18 4 34-10 46" stroke="#8a2f3a" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      <path d="M116 26v96" stroke="#5a3a33" stroke-width="1"/>
      <path d="M82 80C94 86 110 86 124 80" stroke="#6b3b2e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M82 80C94 86 110 86 124 80" stroke="#ffd3ba" stroke-width="7.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>
    <g class="aimed">
      <path d="M84 72C90 70 94 68 96 68" stroke="#6b3b2e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M84 72C90 70 94 68 96 68" stroke="#ffd3ba" stroke-width="7.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M112 20c18 14 20 34 12 52 8 18 6 36-10 52" stroke="#6b3b2e" stroke-width="5.6" fill="none" stroke-linecap="round"/>
      <path d="M112 20c18 14 20 34 12 52 8 18 6 36-10 52" stroke="#8a2f3a" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      <path d="M112 20 94 70l20 54" stroke="#5a3a33" stroke-width="1" fill="none"/>
      <path d="M90 70h58" stroke="#6b4a2e" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M158 70c-2-4-6-5-8-3-2-2-6-1-8 3 2 3 5 5 8 7 3-2 6-4 8-7z" fill="#e63b5c" stroke="#9e2440" stroke-width="1"/>
      <path d="M92 70l-5-5M92 70l-5 5M97 70l-5-5M97 70l-5 5" stroke="#5db4c6" stroke-width="2" stroke-linecap="round"/>
      <path d="M82 80C96 82 110 78 124 72" stroke="#6b3b2e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M82 80C96 82 110 78 124 72" stroke="#ffd3ba" stroke-width="7.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>
    <ellipse cx="60" cy="46" rx="5" ry="6.5" fill="#ffd3ba" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="82" cy="42" r="24" fill="#ffd3ba" stroke="#6b3b2e" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M52 50c-8-14-4-32 12-39 10-5 24-4 34 2 9 6 12 17 7 27-2-5-7-8-12-7 1 4-1 7-4 9-1-6-6-9-11-8 1 4-1 8-5 9-1-5-6-7-10-6 2 5 0 9-4 11-1-4-3-6-6-6 1 3 0 6-1 8z" fill="#f26a1b" stroke="#b8460c" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M64 13c-2-8 4-13 11-11-4 2-6 5-5 9zM80 9c4-8 13-8 16-2-4-1-8 0-11 4zM96 14c8-3 14 3 12 9-2-4-6-6-10-5zM55 22c-6-5-5-12 1-14-1 4 0 8 3 10zM104 30c6 0 9 6 6 11-1-4-4-7-8-7zM50 36c-6 1-7 8-3 12 0-4 1-8 4-10z" fill="#ff8a3d" stroke="#b8460c" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M66 20c4-4 10-5 15-3M84 16c5-2 11 0 14 4M60 30c2-4 6-6 10-6" stroke="#ffb06b" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M77 35q5-4 10-1M93 34q5-3 9 1" stroke="#a5481c" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="83" cy="44" rx="5.4" ry="6.6" fill="#fff" stroke="#6b3b2e" stroke-width="1"/>
    <ellipse cx="98" cy="43.5" rx="5" ry="6.3" fill="#fff" stroke="#6b3b2e" stroke-width="1"/>
    <circle cx="84.5" cy="45" r="4" fill="#2f7fc1"/><circle cx="99.3" cy="44.5" r="3.7" fill="#2f7fc1"/>
    <circle cx="85" cy="45.4" r="2" fill="#13233a"/><circle cx="99.7" cy="45" r="1.9" fill="#13233a"/>
    <circle cx="86.3" cy="43.4" r="1.3" fill="#fff"/><circle cx="100.9" cy="43" r="1.2" fill="#fff"/>
    <circle cx="76" cy="55" r="6.2" fill="#ff6b6b" opacity=".45"/><circle cx="105" cy="54" r="5" fill="#ff6b6b" opacity=".45"/>
    <path d="M92 50q2 2 4 0" stroke="#c97b62" stroke-width="1.2" fill="none" stroke-linecap="round"/>
    <path d="M85 56c3 9 13 10 17 0-6 2-11 2-17 0z" fill="#8a1f2b" stroke="#6b3b2e" stroke-width="1" stroke-linejoin="round"/>
    <ellipse cx="93.5" cy="61" rx="4" ry="2.2" fill="#ff7b8a"/>
    <path d="M87 56.6h13" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
  </g></g></svg>`;
  const ARROW_SVG = `<svg viewBox="0 0 64 14"><path d="M4 7h52" stroke="#8a5a33" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M64 7c-3-4-7-5-9-3-2-2-6-1-9 3 3 3 6 5 9 7 3-2 6-4 9-7z" fill="#d93a63" transform="translate(-6 0) scale(1 .7) translate(0 3)"/>
    <path d="M4 7 0 2M4 7 0 12M9 7 5 2M9 7 5 12" stroke="#7a4fd1" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const TARGETS = '.slide, .person, .game-card, .mini, .post';
  const cupidLayer = $('#cupids');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cupidsOn = store.get('cupids', false), cupids = [], cupidRaf = 0, lastT = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const vw = () => innerWidth, vh = () => innerHeight;
  const size = () => vw() < 560 ? [90, 79] : [132, 116];
  const randomPoint = () => { const [w, h] = size(); return { x: rnd(10, vw() - w - 10), y: rnd(70, vh() - h - 20) }; };
  function visibleTargets() {
    return [...document.querySelectorAll(TARGETS)].filter(el => {
      if (el.closest('[hidden], dialog') || !el.offsetParent) return false;
      const r = el.getBoundingClientRect();
      return r.width > 60 && r.top > 60 && r.bottom < vh() - 10 && r.left >= 0 && r.right <= vw();
    });
  }
  function makeCupid(i) {
    const el = document.createElement('div');
    el.className = 'cupid'; el.innerHTML = CUPID_SVG; cupidLayer.append(el);
    const start = randomPoint();
    return { el, x: i % 2 ? vw() + 40 : -150, y: start.y, vx: 0, vy: 0, wp: randomPoint(), state: 'fly', next: performance.now() + 2500 + i * 2600, face: 1 };
  }
  function burst(x, y) {
    for (let k = 0; k < 9; k++) {
      const h = document.createElement('span');
      h.className = 'heart-p'; h.textContent = k % 3 ? '♥' : '❤';
      h.style.left = x + 'px'; h.style.top = y + 'px';
      h.style.setProperty('--dx', rnd(-70, 70) + 'px'); h.style.setProperty('--dy', rnd(40, 120) + 'px'); h.style.setProperty('--s', rnd(12, 26) + 'px');
      h.style.animationDelay = rnd(0, .15) + 's';
      document.body.append(h); setTimeout(() => h.remove(), 1500);
    }
  }
  function shoot(c) {
    const card = c.target; c.target = null;
    if (!card || !card.isConnected || $('#dlg').open) return;
    const r = card.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh()) return;
    const [w, h] = size();
    // наконечник натянутой стрелы на рисунке: x≈156/160, y≈70/140
    const sx = c.x + (c.face > 0 ? w * .97 : w * .03), sy = c.y + h * .5;
    const ex = r.left + r.width * rnd(.3, .7), ey = r.top + r.height * rnd(.25, .6);
    const mx = (sx + ex) / 2, my = Math.min(sy, ey) - rnd(40, 90);
    const a = document.createElement('div'); a.className = 'arrow-fly'; a.innerHTML = ARROW_SVG; document.body.append(a);
    const t0 = performance.now(), dur = 520;
    const fly = now => {
      const t = Math.min(1, (now - t0) / dur), u = 1 - t;
      const x = u * u * sx + 2 * u * t * mx + t * t * ex, y = u * u * sy + 2 * u * t * my + t * t * ey;
      const dx = 2 * u * (mx - sx) + 2 * t * (ex - mx), dy = 2 * u * (my - sy) + 2 * t * (ey - my);
      a.style.transform = `translate(${x}px, ${y}px) rotate(${Math.atan2(dy, dx)}rad)`;
      if (t < 1) return requestAnimationFrame(fly);
      // попадание: карточка вздрагивает, вылетают сердечки, стрела торчит и исчезает
      card.classList.remove('cupid-hit'); void card.offsetWidth; card.classList.add('cupid-hit');
      setTimeout(() => card.classList.remove('cupid-hit'), 800);
      burst(ex, ey);
      setTimeout(() => { a.style.opacity = '0'; }, 500); setTimeout(() => a.remove(), 1100);
    };
    requestAnimationFrame(fly);
  }
  function stepCupid(c, dt, now) {
    const [w, h] = size();
    if (c.state === 'fly' && now > c.next && !$('#dlg').open) {
      const list = visibleTargets();
      if (list.length) {
        c.target = list[Math.floor(Math.random() * list.length)];
        const r = c.target.getBoundingClientRect(), fromLeft = r.left + r.width / 2 > vw() / 2 ? true : r.left > w + 40 && Math.random() < .5;
        c.wp = { x: Math.max(6, Math.min(vw() - w - 6, fromLeft ? r.left - w - rnd(60, 160) : r.right + rnd(60, 160))), y: Math.max(64, Math.min(vh() - h - 10, r.top + r.height / 2 - h / 2 - rnd(40, 120))) };
        c.state = 'approach'; c.until = now + 5000;
      } else c.next = now + 2500;
    }
    if (c.state === 'aim') {
      c.vx *= .85; c.vy *= .85;
      if (c.target) { const r = c.target.getBoundingClientRect(); c.face = r.left + r.width / 2 > c.x + w / 2 ? 1 : -1; }
      if (now > c.aimUntil) { shoot(c); c.el.classList.remove('aim'); c.state = 'fly'; c.next = now + rnd(3500, 7500); c.wp = randomPoint(); }
    } else {
      const dx = c.wp.x - c.x, dy = c.wp.y - c.y, dist = Math.hypot(dx, dy) || 1;
      const speed = (c.state === 'approach' ? 230 : 120) * (vw() < 560 ? .75 : 1);
      const k = Math.min(1, dt * 2.2);
      c.vx += (dx / dist * speed - c.vx) * k; c.vy += (dy / dist * speed - c.vy) * k;
      if (dist < 30) {
        if (c.state === 'approach') { c.state = 'aim'; c.aimUntil = now + 550; c.el.classList.add('aim'); }
        else c.wp = randomPoint();
      }
      if (c.state === 'approach' && now > c.until) { c.state = 'fly'; c.target = null; c.next = now + 3000; }
      if (Math.abs(c.vx) > 8) c.face = c.vx > 0 ? 1 : -1;
    }
    c.x += c.vx * dt; c.y += c.vy * dt;
    // шлейф из сердечек за летящим амуром
    if (c.state !== 'aim' && now > (c.trail || 0) && Math.hypot(c.vx, c.vy) > 40) {
      c.trail = now + 380;
      const t = document.createElement('span'); t.className = 'trail-h'; t.textContent = '♥';
      t.style.left = (c.x + w * (c.face > 0 ? .25 : .75)) + 'px'; t.style.top = (c.y + h * .62) + 'px';
      t.style.setProperty('--s', rnd(9, 16) + 'px'); t.style.setProperty('--dx', rnd(-14, 14) + 'px');
      t.style.setProperty('--c', ['#ff8fa8', '#e63b5c', '#ffb3c4', '#f26a8a'][Math.floor(Math.random() * 4)]);
      document.body.append(t); setTimeout(() => t.remove(), 1700);
    }
    c.el.classList.toggle('left', c.face < 0);
    c.el.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${Math.max(-12, Math.min(12, c.vy / 25))}deg)`;
  }
  function cupidLoop(now) {
    const dt = Math.min(.05, (now - (lastT || now)) / 1000); lastT = now;
    if (!document.body.classList.contains('in-app')) cupids.forEach(c => stepCupid(c, dt, now));
    cupidRaf = requestAnimationFrame(cupidLoop);
  }
  function setCupids(on, remember) {
    cupidsOn = on; if (remember) store.set('cupids', on);
    $('#cupidToggle').setAttribute('aria-pressed', on);
    $('#cupidToggle').setAttribute('aria-label', on ? 'Амуры: выключить' : 'Амуры: включить');
    cancelAnimationFrame(cupidRaf); cupidLayer.innerHTML = ''; cupids = []; lastT = 0;
    if (!on) return;
    cupids = Array.from({ length: vw() < 560 ? 1 : 2 }, (_, i) => makeCupid(i));
    cupidRaf = requestAnimationFrame(cupidLoop);
  }
  $('#cupidToggle').addEventListener('click', () => { setCupids(!cupidsOn, true); toast(cupidsOn ? 'Амуры снова летают.' : 'Амуры отдыхают. Включить можно той же кнопкой.'); });
  setCupids(cupidsOn);


  /* ---------- поделиться совместимостью и ссылки с параметрами ---------- */
  const pageUrl = () => location.href.split(/[?#]/)[0];
  // Карточка для сторис 1080×1920: процент, знаки, аркан пары и девиз. Дат рождения на ней нет.
  const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  function wrapLines(g, text, max) {
    const lines = [];
    for (const w of text.split(' ')) {
      const last = lines[lines.length - 1];
      if (last && g.measureText(last + ' ' + w).width <= max) lines[lines.length - 1] = last + ' ' + w; else lines.push(w);
    }
    return lines;
  }
  // Без логотипа: его сверху рисует storyVideo (вращается) или storyFrame (один кадр).
  // Плашка с адресом сайта на карточках «Поделиться»: адрес всегда настоящий, даже если страницу открыли с www или локально.
  const SITE_HOST = 'lyubovvcifrah.ru';
  function siteLabel(g, W, py, F) {
    const lead = `${tr('Проверь свою пару')}: `;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `500 36px ${F}`; const lw = g.measureText(lead).width;
    g.font = `800 44px ${F}`; const hw = g.measureText(SITE_HOST).width;
    const pw = Math.min(W - 80, lw + hw + 100), px = (W - pw) / 2, x0 = (W - lw - hw) / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(px, py, pw, 92, 46); g.fill();
    g.fillStyle = '#5c1027'; g.font = `500 36px ${F}`; g.fillText(lead, x0, py + 48);
    g.fillStyle = '#d42a64'; g.font = `800 44px ${F}`; g.fillText(SITE_HOST, x0 + lw, py + 48);
    g.textAlign = 'center';
  }
  async function storyCard(a, b) {
    const r = compat(a, b), fa = factsOf(a), fb = factsOf(b);
    const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = "'Golos Text', system-ui, sans-serif", HAND = "'Caveat', 'Golos Text', cursive";
    try { await Promise.all([document.fonts.load(`700 64px ${F}`, 'АаAa%'), document.fonts.load(`600 60px ${HAND}`, 'АаAa')]); } catch {}
    // фон: бордо, как на главной, с мягким светом за фото
    let bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#5c1027'); bg.addColorStop(1, '#22050e');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 845, 60, W / 2, 845, 620); glow.addColorStop(0, 'rgba(255,79,139,.28)'); glow.addColorStop(1, 'rgba(255,79,139,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.font = `700 60px ${F}`; g.fillText(tr('Любовь в цифрах'), W / 2, 470);
    // фото счастливой пары в круге, обод наполовину розовый (вы), наполовину синий (партнёр)
    const cy = 850, rad = 300, ring = 16, pair = await loadImg(`media/pair-${1 + r.total % 9}.webp`);
    g.lineWidth = ring;
    g.strokeStyle = '#FF4F8B'; g.beginPath(); g.arc(W / 2, cy, rad + ring / 2, Math.PI / 2, Math.PI * 1.5); g.stroke();
    g.strokeStyle = '#4F7CFF'; g.beginPath(); g.arc(W / 2, cy, rad + ring / 2, -Math.PI / 2, Math.PI / 2); g.stroke();
    if (pair) {
      const side = Math.min(pair.width, pair.height), sx = (pair.width - side) / 2, sy = (pair.height - side) * .35;
      g.save(); g.beginPath(); g.arc(W / 2, cy, rad, 0, 7); g.clip();
      g.drawImage(pair, sx, sy, side, side, W / 2 - rad, cy - rad, rad * 2, rad * 2); g.restore();
    }
    g.fillStyle = '#ffc2d4'; g.font = `500 44px ${F}`; g.fillText(tr('совместимость по дате рождения'), W / 2, 1205);
    g.fillStyle = '#fff'; g.font = `600 50px ${F}`; g.fillText(`${fa.z.glyph} ${tr(fa.z.name)}  +  ${tr(fb.z.name)} ${fb.z.glyph}`, W / 2, 1280);
    g.font = `500 42px ${F}`; g.fillText(`${tr('Аркан пары')}: ${tr(r.arc[0])}`, W / 2, 1347);
    g.fillStyle = '#ffc2d4'; g.font = `500 40px ${F}`;
    wrapLines(g, tr(verdictOf(r.total)), 900).forEach((l, i) => g.fillText(l, W / 2, 1410 + i * 50));
    g.fillStyle = '#fff'; g.font = `600 58px ${HAND}`;
    wrapLines(g, tr('В какой бы части Земли ты ни находился, мы найдём твою половинку!'), 880).forEach((l, i) => g.fillText(l, W / 2, 1505 + i * 62));
    siteLabel(g, W, 1640, F);
    return { base: cv, pct: r.total };
  }
  const LOGO = { x: 540 - 180, y: 110, s: 360 };  // шар со свечением над названием
  // Видео 6 с (один оборот шара, зацикливается) в mp4 — его принимают сторис Instagram, VK и Telegram.
  async function storyVideo(base) {
    // только H.264: VP9 в mp4 сторис не принимают. Просто «video/mp4» — это Safari, он пишет H.264, а webm не умеет.
    const ok = t => window.MediaRecorder?.isTypeSupported?.(t);
    const type = ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1'].find(ok) || (ok('video/mp4') && !ok('video/webm') ? 'video/mp4' : '');
    const logo = type && base.captureStream && window.LVCLogo?.(LOGO.s);
    if (!logo) return null;
    toast('Готовлю видео для сторис…');
    const cv = document.createElement('canvas'); cv.width = base.width; cv.height = base.height;
    const g = cv.getContext('2d'), draw = t => { g.drawImage(base, 0, 0); logo.draw(t); g.drawImage(logo.cv, LOGO.x, LOGO.y, LOGO.s, LOGO.s); };
    draw(0);
    const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [];
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    const stopped = new Promise(ok => (rec.onstop = ok));
    rec.start(500);
    const t0 = performance.now();
    await new Promise(ok => {
      const step = now => { const t = (now - t0) / 1000; draw(Math.min(t, 6)); if (t < 6) requestAnimationFrame(step); else ok(); };
      requestAnimationFrame(step);
    });
    rec.stop(); await stopped; stream.getTracks().forEach(t => t.stop());
    return parts.length ? new Blob(parts, { type: 'video/mp4' }) : null;
  }
  async function storyFrame(base) {
    const g = base.getContext('2d'), logo = window.LVCLogo?.(LOGO.s);
    if (logo) { logo.draw(0); g.drawImage(logo.cv, LOGO.x, LOGO.y, LOGO.s, LOGO.s); }
    else { const img = await loadImg('icons/logo-3d-256.png'); if (img) g.drawImage(img, 540 - 80, 210, 160, 160); }
    return new Promise(ok => base.toBlob(ok, 'image/png'));
  }
  let storyBusy = false;
  async function shareStory(a, b) {
    if (!valid(a) || !valid(b)) return toast('Укажите обе даты.');
    if (storyBusy) return; storyBusy = true;
    try {
      const { base, pct } = await storyCard(a, b);
      let blob = null;
      try { blob = await storyVideo(base); } catch {}
      const video = Boolean(blob);
      if (!blob) blob = await storyFrame(base);
      const url = `${location.origin}/?utm_source=share&utm_medium=story`;
      const text = tr(`Наша совместимость по дате рождения — ${pct}%. Проверь свою пару в «Любовь в цифрах»`);
      const file = blob && new File([blob], `lyubov-v-cifrah-${pct}.${video ? 'mp4' : 'png'}`, { type: video ? 'video/mp4' : 'image/png' });
      if (!file) {
        try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Ссылка скопирована: отправьте её другу.'); }
        catch { await ask(`Скопируйте ссылку и отправьте другу: ${url}`, 'Готово'); }
        return;
      }
      // запись идёт несколько секунд, разрешение браузера на «Поделиться» за это время истекает — спрашиваем ещё раз
      const canShare = navigator.canShare?.({ files: [file] });
      if (!(await ask(tr(video ? 'Видео для сторис готово.' : 'Картинка для сторис готова.'), tr(canShare ? 'Поделиться' : 'Сохранить')))) return;
      if (canShare) {
        try { await navigator.share({ files: [file], title: tr('Любовь в цифрах'), text: `${text}: ${url}` }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const href = URL.createObjectURL(file), link = Object.assign(document.createElement('a'), { href, download: file.name });
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(href), 4000);
      toast(video ? 'Видео сохранено: добавьте его в сторис.' : 'Картинка сохранена: добавьте её в сторис.');
    } finally { storyBusy = false; }
  }
  // Карточка «Мы совместимы на N%» (1080×1350) для пересылки друзьям: два круга бренда, процент в пересечении,
  // знаки, логотип и адрес сайта. Дат рождения на ней нет. Ссылка ведёт на страницу разбора пары /para/….
  async function pctCard(a, b) {
    const r = compat(a, b), fa = factsOf(a), fb = factsOf(b);
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = "'Golos Text', system-ui, sans-serif", HAND = "'Caveat', 'Golos Text', cursive";
    try { await Promise.all([document.fonts.load(`800 64px ${F}`, 'АаAa%'), document.fonts.load(`600 60px ${HAND}`, 'АаAa')]); } catch {}
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#5c1027'); bg.addColorStop(1, '#22050e');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // логотип и название
    const logo = window.LVCLogo?.(150);
    if (logo) { logo.draw(0); g.drawImage(logo.cv, 70, 52, 150, 150); }
    else { const img = await loadImg('icons/logo-3d-256.png'); if (img) g.drawImage(img, 80, 62, 130, 130); }
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.font = `700 52px ${F}`; g.fillText(tr('Любовь в цифрах'), 236, 112);
    g.fillStyle = '#ffc2d4'; g.font = `500 30px ${F}`; g.fillText(tr('совместимость по дате рождения'), 238, 162);
    // заголовок в одну строку
    g.textAlign = 'center';
    const head = `${tr('Мы совместимы на')} ${r.total}%`;
    let fs = 84; do { g.font = `800 ${fs}px ${F}`; fs -= 4; } while (g.measureText(head).width > 960 && fs > 40);
    g.fillStyle = '#fff'; g.fillText(head, W / 2, 315);
    // два круга, как на сайте: розовый — вы, синий — партнёр, белое пересечение с сердцем
    const cy = 670, rad = 230, off = 150, L = W / 2 - off, R = W / 2 + off;
    g.fillStyle = '#FF4F8B'; g.beginPath(); g.arc(L, cy, rad, 0, 7); g.fill();
    g.fillStyle = '#4F7CFF'; g.beginPath(); g.arc(R, cy, rad, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(L, cy, rad, 0, 7); g.clip(); g.fillStyle = '#fff'; g.beginPath(); g.arc(R, cy, rad, 0, 7); g.fill(); g.restore();
    const hg = g.createLinearGradient(W / 2 - 60, 0, W / 2 + 60, 0); hg.addColorStop(0, '#FF4F8B'); hg.addColorStop(1, '#4F7CFF');
    g.save(); g.translate(W / 2, cy - 18); g.scale(2.4, 2.4); g.fillStyle = hg; g.beginPath();
    g.moveTo(0, 12); g.bezierCurveTo(-26, -6, -18, -26, 0, -14); g.bezierCurveTo(18, -26, 26, -6, 0, 12); g.fill(); g.restore();
    g.fillStyle = '#5c1027'; g.font = `800 44px ${F}`; g.fillText(`${r.total}%`, W / 2, cy + 70);
    g.fillStyle = '#fff'; g.font = `600 40px ${F}`;
    g.fillText(tr('Вы'), L - 110, cy + 60); g.fillText(tr('Партнёр'), R + 100, cy + 60);
    g.font = `600 70px ${F}`; g.fillText(fa.z.glyph, L - 110, cy - 20); g.fillText(fb.z.glyph, R + 100, cy - 20);
    // знаки, аркан, вердикт
    g.fillStyle = '#fff'; g.font = `600 48px ${F}`; g.fillText(`${tr(fa.z.name)} + ${tr(fb.z.name)}`, W / 2, 990);
    g.fillStyle = '#ffc2d4'; g.font = `500 38px ${F}`; g.fillText(`${tr('Аркан пары')}: ${tr(r.arc[0])} · ${tr(fa.e.name)} + ${tr(fb.e.name)}`, W / 2, 1052);
    g.fillStyle = '#fff'; g.font = `600 52px ${HAND}`;
    wrapLines(g, tr(verdictOf(r.total)), 900).slice(0, 2).forEach((l, i) => g.fillText(l, W / 2, 1122 + i * 56));
    siteLabel(g, W, 1222, F);
    return { blob: await new Promise(ok => cv.toBlob(ok, 'image/png')), pct: r.total };
  }
  let cardBusy = false;
  async function sharePctCard(a, b) {
    if (!valid(a) || !valid(b) || cardBusy) return; cardBusy = true;
    try {
      const { blob, pct } = await pctCard(a, b);
      const url = `${pairUrl(a, b)}?utm_source=share&utm_medium=card`;
      const text = `${tr('Мы совместимы на')} ${pct}% 💖 ${tr('Посмотри наш разбор по датам рождения')}`;
      const file = blob && new File([blob], `my-sovmestimy-${pct}.png`, { type: 'image/png' });
      if (file && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: tr('Любовь в цифрах'), text: `${text}: ${url}` }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      if (file) {
        const href = URL.createObjectURL(file), link = Object.assign(document.createElement('a'), { href, download: file.name });
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(href), 4000);
      }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Карточка сохранена, ссылка скопирована: отправьте их друзьям.'); }
      catch { toast('Карточка сохранена: отправьте её друзьям.'); }
    } finally { cardBusy = false; }
  }
  $('#shareCalc').addEventListener('click', () => shareStory($('#d1').value, $('#d2').value));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-story]'); if (!b) return;
    goal('pair_share');
    const [d1, d2] = b.closest('section').querySelectorAll('input[type=date]');
    shareStory(d1?.value, d2?.value);
  });
  /* ---------- разбор пары: после процента — четыре системы, аркан и три шага дальше ---------- */
  // Адрес разбора /para/24-03-1992-i-17-02-1988 — его же сервер отдаёт как отдельную страницу (для ссылки и для поиска).
  const dmy = s => s.split('-').reverse().join('-');
  const pairPath = (a, b) => `/para/${dmy(a)}-i-${dmy(b)}`;
  const pairUrl = (a, b) => `${location.origin}${pairPath(a, b)}`;
  // Сразу после процента — настоящие люди с сайта и их совместимость с первой датой (анализ сайта, п. 3, 03.12.2026):
  // любопытство «кто подходит мне» — главный повод зарегистрироваться. Только анкеты с фото, 18+, подходящего пола
  // (если человек вошёл) и близкого возраста; свой город — выше. Нет подходящих — блока нет, остаётся прежняя кнопка.
  function matchPeople(a) {
    if (!valid(a) || ageOf(a) < 18) return '';
    const u = store.get('user'), seek = u?.seek, me = ageOf(a);
    const city = u?.city || store.get('liveCity') || tzCity();
    const base = PEOPLE.filter(p => visible(p) && p.hasPhoto && goodName(p.name) && ageOf(p.birth) >= 18 && (!seek || !['m', 'f'].includes(seek) || p.g === seek));
    const near = base.filter(p => { const d = ageOf(p.birth) - me; return d >= -15 && d <= 10; });
    const pool = near.length >= 4 ? near : base;
    const top = pool.map(p => ({ p, pct: pctOf(a, p) })).filter(x => x.pct !== null)
      .sort((x, y) => (y.pct + (y.p.city === city ? 6 : 0)) - (x.pct + (x.p.city === city ? 6 : 0))).slice(0, 4).sort((x, y) => y.pct - x.pct);
    if (top.length < 2) return '';
    return `<section class="pr-people"><h3>Кто на сайте подходит вам</h3>
      <div class="pr-faces">${top.map(({ p, pct }) => `<span class="pr-face"><img src="${esc(p.media[0].src)}" alt="" loading="lazy"><b>${pct}%</b>${p.verified ? '<i class="pr-ver" title="фото проверено" aria-label="фото проверено">✓</i>' : ''}<small>${esc(p.name)}${ageTxt(p)}</small></span>`).join('')}</div>
      <button class="btn rose g3 g3-brand" type="button" data-pr="match">Смотреть всех — бесплатно</button></section>`;
  }
  function pairReport(a, b) {
    const r = compat(a, b), fa = factsOf(a), fb = factsOf(b);
    const pts = p => Math.round(p.v * p.w), max = p => Math.round(p.w * 100);
    const head = {
      num: `${fa.life} и ${fb.life}`, zod: `${fa.z.name} и ${fb.z.name}`, east: `${fa.e.name} и ${fb.e.name}`, arc: `${r.pairArcanum}, ${r.arc[0]}`
    };
    const why = p => p.key === 'arc' ? r.arc[1] : p.why;
    const people = matchPeople(a);
    // Гостю проценты считает сервер, и к первому расчёту их ещё нет: люди появятся в этом же окне, как только ответ придёт (24.12.2026).
    if (!people && !store.get('user') && LIVE.on && ageOf(a) >= 18 && !GP[a]) {
      api('GET', '/api/people/compat?birth=' + encodeURIComponent(a)).then(x => {
        GP[a] = x.pct || {}; GPL.add(a);
        const d = $('#pairDlg'), html = d.open && d.dataset.a === a && d.dataset.b === b ? matchPeople(a) : '';
        if (html) { $('#prPeople').innerHTML = html; $('#pairDlg [data-alert]')?.remove(); $('#pairDlg .pr-alert-note')?.remove(); }
      }).catch(() => {});
    }
    $('#pairDlgBody').innerHTML = `
      <div class="head"><h2 id="pairDlgT">${a.split('-').reverse().join('.')} + ${b.split('-').reverse().join('.')}</h2><button class="x" type="button" data-close aria-label="Закрыть">×</button></div>
      <div class="pr-top"><b class="pr-pct">${r.total}<small>%</small></b><span>${esc(verdictOf(r.total))}</span></div>
      ${fromCheck && !store.get('user') ? '<a class="btn rose g3 g3-brand pr-card" href="#join" data-pr="join">Сохранить результат бесплатно</a>' : ''}
      <button class="btn rose g3 g3-brand pr-card pr-send" type="button" data-pr="send">Отправить ему / ей</button>
      <p class="pr-send-note">Человек откроет ваш общий разбор. Регистрация для этого не нужна.</p>
      <div id="prPeople">${people}</div>
      <ul class="pr-lines">${r.parts.map(p => `<li style="--c:${p.c}"><div><b>${esc(p.t)}</b><span class="pr-who">${esc(head[p.key] || '')}</span><span class="pr-pts">${pts(p)} / ${max(p)}</span></div><p>${esc(why(p))}</p></li>`).join('')}</ul>
      <section class="pr-full"><h3>Полный разбор пары <span>${rub(SHOP.pair_report.price)}</span></h3>
        <p>Пятнадцать разделов: портреты обоих в любви, матрица судьбы и квадраты Пифагора пары, быт и деньги, год и месяцы пары, удачные даты. Без регистрации.</p>
        <p class="pr-sys">В бесплатном расчёте — 4 системы, в полном разборе добавлен квадрат Пифагора.</p>
        <button class="btn rose g3 g3-brand" type="button" data-pr="full">Получить полный разбор</button></section>
      <div class="pr-btns">
        <button class="btn g3 g3-blue" type="button" data-pr="check">Проверь со мной: отправить ссылку</button>
        <button class="btn g3" type="button" data-pr="card">Поделиться с друзьями: «Мы совместимы на ${r.total}%»</button>
        <button class="btn g3" type="button" data-pr="story">Скачать картинку для сторис</button>
        <button class="btn g3" type="button" data-pr="friend">Это друг или коллега? Разбор дружбы и работы</button>
        ${people ? '' : '<button class="btn g3 g3-blue" type="button" data-pr="match" data-alert>Сообщить, когда появится человек на 85%+</button><p class="pr-alert-note">Анкет пока немного. Зарегистрируйтесь бесплатно — мы напишем на почту, как только на сайте появится человек, совместимый с вами от 85%.</p>'}
      </div>
      <p class="pr-more"><a href="${pairPath(a, b)}">Открыть разбор отдельной страницей</a></p>`;
    // Анализ сайта, п. 9 (03.12.2026): блок «Разбор пары · 99 ₽» на главной показываем только после бесплатного результата —
    // предложение купить до того, как человек что-то получил, отталкивает. Личный разбор остаётся один.
    document.body.classList.add('seen-result'); store.set('seenResult', 1);
    const d = $('#pairDlg'); d.dataset.a = a; d.dataset.b = b;
    if (!d.open) d.showModal();
    if (!calcGoalSent) { calcGoalSent = true; goal('calc_done'); }
  }
  // Вошедший делится со своей ссылкой-приглашением: новому и пригласившему — 7 дней VIP (server/referral.mjs).
  const inviteRef = () => LIVE.on && LIVE.authed && store.get('user') && /^[0-9a-f]{16}$/.test(LIVE.me?.id || '') ? `&ref=${LIVE.me.id}` : '';
  $('#pairDlg').addEventListener('click', async e => {
    const d = $('#pairDlg'), { a, b } = d.dataset;
    if (e.target === d || e.target.closest('[data-close]')) return d.close();
    const act = e.target.closest('[data-pr]')?.dataset.pr; if (!act) return;
    if (act === 'send') {
      goal('pair_share');
      const url = `${pairUrl(a, b)}?utm_source=share&utm_medium=pair${inviteRef()}`, text = `${tr('Посмотри наш разбор совместимости по датам рождения')} — ${compat(a, b).total}%`;
      if (navigator.share) { try { await navigator.share({ title: tr('Любовь в цифрах'), text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); $('#pairDlg [data-pr=send]').textContent = 'Ссылка скопирована — отправьте её'; toast('Ссылка на разбор скопирована: отправьте её партнёру.'); }
      catch { d.close(); await ask(`${tr('Скопируйте ссылку и отправьте партнёру')}: ${url}`, 'Готово'); }
    }
    if (act === 'check') {
      goal('check_share');
      const url = `${location.origin}/?check=${a}&utm_source=share&utm_medium=check${inviteRef()}`, text = tr('Проверь, насколько мы совместимы по датам рождения');
      if (navigator.share) { try { await navigator.share({ title: tr('Любовь в цифрах'), text, url }); return; } catch (err) { if (err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Ссылка скопирована: отправьте её партнёру или другу.'); }
      catch { d.close(); await ask(`${tr('Скопируйте ссылку и отправьте партнёру')}: ${url}`, 'Готово'); }
    }
    if (act === 'join') { goal('check_join'); if (ageOf(a) >= 18 && !store.get('user')) { store.set('guestBirth', a); if (!$('#fBirth').value) $('#fBirth').value = a; } d.close(); }
    if (act === 'story') { goal('pair_share'); d.close(); shareStory(a, b); }
    if (act === 'card') { goal('pair_share'); sharePctCard(a, b); }
    if (act === 'full') { goal('report_click'); d.close(); openPairBuy(a, b); }
    if (act === 'friend') { goal('friend_click'); d.close(); openFriendBuy(a, b); }
    if (act === 'match') {
      goal('pair_match');
      // «Сообщим, когда появится ваш человек»: подписка включится сразу после регистрации (или сейчас, если уже вошли).
      if (e.target.closest('[data-alert]')) { goal('alert_on'); if (LIVE.on && LIVE.authed) { LIVE.settings({ matchAlert: true }); toast('Готово: напишем на почту, когда появится человек на 85%+.'); } else store.set('wantAlert', 1); }
      if (ageOf(a) >= 18 && !store.get('user')) { store.set('guestBirth', a); if (!$('#fBirth').value) $('#fBirth').value = a; }
      d.close();
      if (store.get('user')) { renderLive(); if (!$('#live').hidden) return $('#live').scrollIntoView({ block: 'start' }); }
      location.hash = '#join';
    }
  });
  // Блок «Разбор совместимости друзей» на главной: Enter в форме — то же окно, что и кнопка.
  document.querySelector('[data-friend-form]')?.addEventListener('submit', e => {
    e.preventDefault(); goal('friend_click'); openFriendBuy(e.currentTarget.a.value, e.currentTarget.b.value);
  });
  // Блок «Полный разбор пары»: две даты — окно оплаты (без регистрации).
  document.querySelector('[data-rbp-form]')?.addEventListener('submit', e => {
    e.preventDefault();
    const [a, b] = [e.currentTarget.a.value, e.currentTarget.b.value];
    if (!valid(a) || !valid(b)) return toast(e.currentTarget.querySelector('.wd') ? 'Покрутите колёсики: выберите обе даты рождения.' : 'Укажите обе даты рождения.');
    goal('report_click'); openPairBuy(a, b);
  });
  /* Анализ сайта, п. 7 (03.12.2026): «Проверь со мной». После результата человек отправляет ссылку /?check=<своя дата>;
     у того, кто откроет, эта дата уже стоит в «Дата партнёра» — он крутит только свою и видит общий процент,
     а под процентом — «Зарегистрироваться, чтобы сохранить результат». Каждый пользователь бесплатно приводит ещё одного. */
  const CHECK = (() => { const v = new URLSearchParams(location.search).get('check') || ''; return valid(v) && ageOf(v) >= 14 ? v : ''; })();
  let fromCheck = !!CHECK;
  if (CHECK) {
    const q = new URLSearchParams(location.search); q.delete('check');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  // Калькулятор на первом экране: две даты — окно разбора с процентом, без регистрации.
  document.querySelectorAll('[data-hero-calc]').forEach(f => {
    const today = new Date().toISOString().slice(0, 10);
    f.querySelectorAll('input[type=date]').forEach(i => { i.max = today; });
    // Как в фотобудке: колёсики сразу стоят на датах-примерах, человек докручивает свои.
    if (!f.a.value) f.a.value = [store.get('user')?.birth, guestBirth()].find(valid) || '1992-03-24';
    if (!f.b.value) f.b.value = '1988-02-17';
    if (CHECK) f.b.value = CHECK;
    f.addEventListener('submit', e => {
      e.preventDefault();
      const [a, b] = [f.a.value, f.b.value];
      if (!valid(a) || !valid(b)) return toast(f.querySelector('.wd') ? 'Покрутите колёсики: выберите обе даты рождения.' : 'Укажите обе даты рождения.');
      syncDates(a, b);
      pairReport(a, b);
    });
  });
  if (CHECK) setTimeout(async () => {
    goal('check_open');
    // Вошедший человек сидит в кабинете, где калькулятора нет, а его дата известна из анкеты — сразу показываем общий процент.
    const mine = store.get('user')?.birth;
    if (valid(mine || '')) { pairReport(mine, CHECK); return; }
    await ask('Вас позвали проверить совместимость. Дата того, кто позвал, уже стоит. Выберите свою дату рождения и нажмите «Узнать совместимость».', 'Выбрать свою дату');
    const f = [...document.querySelectorAll('[data-hero-calc]')].find(x => x.offsetParent);
    f?.scrollIntoView({ block: 'center' }); f?.a?.focus?.({ preventScroll: true });
  }, 600);
  // Анализ сайта, п. 2 (03.12.2026): даты вводятся один раз. После расчёта те же даты встают в фотобудку
  // и в формы платных разборов, чтобы человеку не крутить колёсики заново.
  function syncDates(a, b) {
    const set = (i, v) => { if (i && valid(v) && i.value !== v) i.value = v; };
    // Анализ сайта, п. 4: первая дата калькулятора — дата человека; она же встаёт в регистрацию (если ему 18+ и анкеты ещё нет).
    if (!store.get('user') && valid(a) && ageOf(a) >= 18) { store.set('guestBirth', a); if (!editing) set($('#fBirth'), a); try { loadGuestPct(a); } catch {} }
    const booth = document.querySelectorAll('.mx-booth form[data-calc] input[type=date]');
    set(booth[0], a); set(booth[1], b);
    const rbp = document.querySelector('[data-rbp-form]'); set(rbp?.a, a); set(rbp?.b, b);
    const frf = document.querySelector('[data-friend-form]'); set(frf?.a, a); set(frf?.b, b);
    set(document.querySelector('[data-rb-form]')?.birth, a);
  }
  // Фотобудка: после «Щёлк!» вспышка, затем тот же разбор.
  document.querySelector('.mx-booth form[data-calc]')?.addEventListener('submit', e => {
    const [a, b] = [...e.currentTarget.querySelectorAll('input[type=date]')].map(i => i.value);
    if (valid(a) && valid(b)) syncDates(a, b);
    if (valid(a) && valid(b)) setTimeout(() => pairReport(a, b), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900);
  });
  // Блок «Разбор по дате рождения» на главной: дата → окно оплаты (вход не нужен).
  document.querySelector('[data-rb-form]')?.addEventListener('submit', e => {
    e.preventDefault();
    const b = e.currentTarget.birth.value;
    if (!valid(b)) return toast(e.currentTarget.querySelector('.wd') ? 'Покрутите колёсики: выберите дату рождения.' : 'Укажите дату рождения.');
    goal('report_click'); store.set('reportBirth', b); openBirthReport(b);
  });
  renderGuestReports();
  // Ссылка со страницы разбора: /#story=1992-03-24,1988-02-17 — сразу готовим картинку для сторис.
  {
    const m = /^#story=(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
    if (m && valid(m[1]) && valid(m[2])) { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => shareStory(m[1], m[2]), 600); }
    // /#parabuy=… — кнопка «Полный разбор пары» со страницы /para/
    const pb = /^#parabuy=(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
    if (pb && valid(pb[1]) && valid(pb[2])) { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => openPairBuy(pb[1], pb[2]), 300); }
    // /#podarit — окно «Подарить разбор или VIP» (ссылка для рекламы и соцсетей)
    if (location.hash === '#podarit') { history.replaceState(null, '', location.pathname + location.search); setTimeout(openGiftBuy, 300); }
    // /#razbory у вошедшего (в кабинете блока главной не видно) — раздел «Сервисы» со всеми разборами
    if (location.hash === '#razbory') setTimeout(() => { if (document.body.classList.contains('in-app')) { history.replaceState(null, '', location.pathname + location.search); setView('services'); } }, 300);
  }
  // Метки рекламы первого визита (utm_source и др.): уходят на сервер при регистрации, видны в админке.
  function rememberAdSource() {
    const q = new URLSearchParams(location.search);
    const s = q.get('utm_source'), ref = document.referrer && !document.referrer.startsWith(location.origin) ? new URL(document.referrer).hostname : '';
    if (!store.get('src') && (s || ref)) store.set('src', s ? { s, m: q.get('utm_medium') || '', c: q.get('utm_campaign') || '' } : { s: ref.replace(/^www\./, ''), m: 'referral' });
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(k => q.delete(k));
    // Ссылка-приглашение ?ref=<id>: запоминаем первого пригласившего, на сервер уходит при регистрации.
    const inv = q.get('ref');
    if (inv && /^[0-9a-f]{16}$/.test(inv) && !store.get('ref')) store.set('ref', inv);
    q.delete('ref');
    // переход из рекламного поста или клипа — сразу к калькулятору: две даты и процент на первом экране
    const toCalc = s && ['post', 'clip', 'cpc', 'ad'].includes(String(new URLSearchParams(location.search).get('utm_medium') || '').toLowerCase()) && !location.hash && !q.has('check') && !q.has('d1');
    if (s || inv) history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + (toCalc ? '#calc' : location.hash));
  }
  rememberAdSource();
  if (store.get('seenResult')) document.body.classList.add('seen-result');
  function applyUrlParams() {
    const q = new URLSearchParams(location.search);
    if (valid(q.get('d1') || '') && valid(q.get('d2') || '')) { $('#d1').value = q.get('d1'); $('#d2').value = q.get('d2'); if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#calc'); }
    if (q.get('city')) {
      const c = normalizeCity(q.get('city'));
      if (c) { homeCity = PEOPLE.some(p => p.city === c) ? c : ''; if (!store.get('user')) $('#fCity').value = cityName(c); }
    }
    ['d1', 'd2', 'city'].forEach(k => q.delete(k));
    if (location.search && !q.has('pay')) history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }


  /* ---------- живой режим: работа с сервером (docs/api.md) ---------- */
  const API_ERR = {
    oauth_cancel: 'Вход отменён. Нажмите кнопку VK ID или Яндекс ID ещё раз.', oauth_state: 'Ссылка для входа устарела. Нажмите кнопку входа ещё раз.',
    oauth_failed: 'Не получилось войти через VK ID или Яндекс ID. Попробуйте ещё раз.',
    code_login_off: 'Вход по почте и телефону выключен. Войдите через VK ID или Яндекс ID.',
    auth: 'Сессия закончилась, войдите снова.', not_allowed: 'Звонить можно после взаимной симпатии или когда человек вам написал.', limit_chats: 'Сегодня вы написали первым уже многим. Завтра лимит обновится, а с VIP ограничений нет.',
    policy_mutual: 'Этот человек принимает сообщения только при взаимной симпатии.', policy_compat: 'Этот человек принимает сообщения без взаимной симпатии только при совместимости от 70%.',
    limit: `Сегодня вы уже отправили ${FREE_LIKES} симпатий. С VIP ограничений нет.`, blocked_card: 'Номера карт в переписке запрещены: так мы защищаем от мошенников.',
    blocked_link: 'Ссылки и телефоны можно отправить, когда собеседник вам ответит.', blocked_photo: 'Фото можно отправить, когда собеседник вам ответит.', no_coins: 'Не хватает монет.', vip_required: 'Доступно с VIP-статусом.',
    too_often: 'Код уже отправлен. Новый можно запросить через минуту.', bad_code: 'Неверный код. Проверьте письмо.', code_expired: 'Код устарел, запросите новый.',
    too_many_attempts: 'Слишком много попыток. Запросите новый код.', under_18: 'Регистрация доступна с 18 лет.', consent_required: 'Подтвердите, что вам есть 18 лет и вы согласны с правилами.',
    no_face: 'Загрузите фото, где видно ваше лицо: в анкете можно только фото реальных людей, без картинок и рисунков.',
    too_many: `В анкете уже ${MAX_PHOTOS} фото. Удалите какое-нибудь, чтобы добавить новое.`, bad_name: 'В имени можно использовать только буквы, пробел, дефис и апостроф.',
    bad_city: 'В названии города можно использовать буквы, цифры, пробел и дефис.', bad_image: 'Не удалось загрузить фото: выберите JPG или PNG.', too_large: 'Файл слишком большой.',
    bad_email: 'Проверьте адрес почты.', bad_phone: 'Проверьте номер телефона.', phone_country: 'На номера этой страны мы пока не отправляем СМС. Войдите по почте.', sms_failed: 'Не удалось отправить СМС. Проверьте номер и попробуйте ещё раз через минуту.', sms_limit: 'СМС сейчас не отправляются. Войдите по почте или попробуйте позже.', sms_off: 'Вход по телефону пока не работает. Войдите по почте.', consent_public_required: 'Без разрешения показывать анкету другие пользователи не смогут её увидеть.', push_disabled: 'Уведомления на телефон пока не включены на сайте.', invalid: 'Проверьте, правильно ли заполнены поля.', rate_limited: 'Слишком часто. Подождите немного и попробуйте снова.',
    profile_required: 'Сначала заполните анкету.', mail_failed: 'Не удалось отправить письмо. Попробуйте ещё раз через минуту.', bad_audio: 'Не удалось отправить голосовое сообщение.', forbidden: 'Нет доступа.', banned: 'С этой почтой пользоваться сайтом нельзя: анкета была заблокирована модератором. Если это ошибка, напишите по адресу из пользовательского соглашения.'
  };
  async function api(method, url, body) {
    const r = await fetch(url, { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'lvc', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || 'http_' + r.status), { status: r.status, data });
    return data;
  }
  // Анкета без фото (24.12.2026, вместо серого силуэта): крупное число судьбы на цвете стихии. Цифры — контуры Oswald: шрифты внутри картинки не работают.
  // Гость не знает точной даты (synth), поэтому числа не показываем — ставим первую букву имени.
  const DIGITS = [[54,"M27 1Q20 1 15 -2Q10 -5 8 -10Q5 -15 5 -22V-58Q5 -65 8 -71Q10 -76 15 -79Q20 -82 27 -82Q35 -82 39 -79Q44 -76 46 -71Q49 -65 49 -58V-22Q49 -15 46 -10Q44 -5 39 -2Q34 1 27 1ZM27 -12Q30 -12 31 -14Q32 -16 33 -18Q33 -20 33 -22V-58Q33 -60 33 -63Q32 -65 31 -67Q30 -69 27 -69Q24 -69 23 -67Q22 -65 22 -63Q21 -60 21 -58V-22Q21 -20 22 -18Q22 -16 23 -14Q25 -12 27 -12Z"],[38,"M14 0V-65Q13 -65 12 -64Q10 -63 8 -63Q7 -62 5 -62Q3 -61 2 -61V-72Q4 -73 6 -74Q8 -75 10 -76Q12 -77 14 -78Q16 -80 17 -81H30V0Z"],[51,"M4 0V-11L24 -41Q26 -45 28 -48Q30 -51 31 -54Q32 -57 32 -61Q32 -65 31 -67Q29 -69 27 -69Q24 -69 22 -67Q20 -66 20 -63Q19 -60 19 -57V-53H4V-57Q4 -65 6 -70Q9 -76 13 -79Q18 -82 26 -82Q37 -82 42 -76Q48 -71 48 -61Q48 -56 46 -52Q45 -47 42 -44Q40 -40 37 -36L21 -12H46V0Z"],[51,"M26 1Q18 1 13 -2Q8 -5 6 -10Q4 -16 4 -23V-26H19Q19 -26 19 -25Q19 -24 19 -23Q19 -19 20 -17Q20 -14 22 -13Q23 -12 26 -12Q28 -12 30 -13Q31 -14 32 -17Q32 -20 32 -23Q32 -29 30 -33Q28 -36 23 -36Q23 -36 22 -36Q21 -36 20 -36V-48Q21 -48 22 -48Q22 -48 23 -48Q28 -48 30 -50Q32 -53 32 -60Q32 -64 31 -67Q29 -70 25 -70Q22 -70 20 -67Q19 -64 19 -59Q19 -58 19 -57Q19 -56 19 -55H4V-60Q4 -67 6 -72Q9 -77 14 -80Q19 -82 25 -82Q32 -82 37 -80Q42 -77 45 -72Q47 -67 47 -60Q47 -53 44 -49Q41 -44 37 -43Q40 -42 42 -39Q45 -37 46 -33Q47 -29 47 -24Q47 -16 45 -11Q43 -5 38 -2Q34 1 26 1Z"],[52,"M27 0V-19H3V-31L24 -81H42V-31H50V-19H42V0ZM15 -31H27V-65Z"],[50,"M25 1Q17 1 12 -2Q8 -5 6 -10Q4 -16 4 -23H19Q19 -19 20 -16Q20 -13 22 -12Q23 -10 26 -10Q29 -10 30 -12Q32 -15 32 -18Q32 -22 32 -28Q32 -32 32 -35Q31 -38 30 -40Q28 -42 25 -42Q23 -42 21 -40Q19 -39 18 -35H5L6 -81H44V-68H19L18 -50Q19 -51 22 -52Q25 -54 28 -54Q35 -54 39 -51Q43 -48 45 -42Q47 -37 47 -28Q47 -22 46 -16Q45 -11 43 -7Q41 -3 36 -1Q32 1 25 1Z"],[53,"M27 1Q19 1 15 -2Q10 -6 8 -12Q5 -18 5 -25V-54Q5 -62 7 -69Q9 -75 14 -78Q18 -82 27 -82Q35 -82 39 -80Q44 -77 46 -73Q48 -68 48 -61Q48 -61 48 -61Q48 -60 48 -60H33Q33 -65 32 -68Q31 -70 27 -70Q25 -70 23 -69Q22 -67 22 -64Q21 -60 21 -54V-46Q22 -48 25 -49Q28 -50 31 -50Q38 -50 42 -47Q46 -44 47 -39Q49 -34 49 -27Q49 -19 47 -12Q45 -6 40 -2Q35 1 27 1ZM27 -10Q30 -10 31 -12Q32 -14 33 -17Q33 -20 33 -24Q33 -29 33 -32Q33 -35 31 -37Q30 -39 27 -39Q26 -39 25 -38Q23 -37 22 -37Q21 -36 21 -35V-22Q21 -19 22 -16Q22 -14 23 -12Q25 -10 27 -10Z"],[43,"M7 0 24 -69H2V-81H39V-71L22 0Z"],[52,"M26 1Q18 1 13 -2Q8 -5 6 -11Q4 -16 4 -24Q4 -27 5 -30Q5 -33 6 -35Q8 -38 9 -40Q11 -41 14 -43Q10 -45 8 -49Q5 -54 5 -60Q5 -67 7 -72Q10 -77 14 -79Q19 -82 26 -82Q33 -82 37 -79Q42 -77 44 -72Q46 -67 46 -60Q46 -54 44 -49Q41 -45 38 -43Q40 -41 42 -40Q44 -38 45 -35Q46 -33 47 -30Q47 -27 47 -24Q48 -16 46 -11Q43 -5 39 -2Q34 1 26 1ZM26 -10Q29 -10 30 -12Q32 -14 32 -17Q32 -20 32 -23Q32 -26 32 -29Q31 -32 30 -34Q29 -36 26 -36Q23 -36 22 -34Q20 -32 20 -29Q19 -26 19 -23Q19 -20 20 -17Q20 -14 21 -12Q23 -10 26 -10ZM26 -48Q28 -48 29 -50Q30 -51 31 -54Q31 -57 31 -61Q31 -65 30 -68Q29 -70 26 -70Q23 -70 21 -68Q20 -65 20 -61Q20 -57 20 -54Q21 -51 22 -50Q24 -48 26 -48Z"],[53,"M26 1Q18 1 14 -1Q9 -4 7 -8Q5 -13 5 -20Q5 -20 5 -20Q5 -21 5 -21H20Q20 -16 21 -13Q22 -11 26 -11Q28 -11 30 -12Q31 -14 31 -17Q32 -21 32 -27V-35Q31 -33 28 -32Q25 -31 22 -31Q15 -31 11 -34Q7 -37 6 -42Q4 -48 4 -55Q4 -63 6 -69Q8 -75 13 -79Q18 -82 26 -82Q34 -82 38 -79Q43 -75 45 -70Q48 -64 48 -56V-27Q48 -19 46 -12Q44 -6 39 -2Q34 1 26 1ZM26 -42Q28 -42 30 -44Q31 -45 32 -46V-59Q32 -62 31 -65Q31 -67 30 -69Q28 -70 26 -70Q23 -70 22 -69Q21 -67 20 -64Q20 -61 20 -57Q20 -52 20 -49Q20 -46 22 -44Q23 -42 26 -42Z"]];
  const placeholder = p => {
    const b = parse(p.birth || synthBirth(p) || '1990-01-01'), w = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150"';
    let ink;
    if (p.birth) {
      const ds = String(lifePath(b)).split('').map(n => DIGITS[n]), W = ds.reduce((a, x) => a + x[0], 0), k = ds.length > 1 ? .66 : .72;
      let x = 0;
      ink = `<g transform="translate(${60 - W * k / 2} ${68 + 41 * k}) scale(${k})" fill="#fff">` + ds.map(([dw, d]) => { const t = `<path transform="translate(${x})" d="${d}"/>`; x += dw; return t; }).join('') + '</g>';
    } else ink = `<text x="60" y="92" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="70" fill="#fff">${esc((String(p.name || '').trim()[0] || '♥').toUpperCase())}</text>`;
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg ${w}><rect width="120" height="150" fill="${EL_COLOR[zodiac(b).el]}"/>${ink}</svg>`);
  };
  // Гостю сервер даёт возраст и знак, а не дату рождения. Из них собираем «дату-заглушку» (середина знака, нужный возраст):
  // по ней работают возраст и знак на карточках; проценты и разбор пары для заглушки приходят с сервера (pctOf, pairRes).
  function synthBirth(x) {
    if (!x.birth && x.hideAge) return '#' + (x.z ?? 0);
    if (x.birth || typeof x.age !== 'number') return x.birth;
    const m = String((x.z ?? 0) + 1).padStart(2, '0'), Y = new Date().getFullYear();
    let y = Y - x.age, b = `${y}-${m}-05`;
    if (ageOf(b) !== x.age) { y--; b = `${y}-${m}-05`; }
    return b;
  }
  var GP = {}, GPL = new Set();
  function loadGuestPct(b) {
    if (!valid(b) || GPL.has(b)) return;
    GPL.add(b);
    api('GET', '/api/people/compat?birth=' + encodeURIComponent(b)).then(r => { GP[b] = r.pct || {}; LIVE.rerender(); }).catch(() => { setTimeout(() => GPL.delete(b), 30000); });
  }
  const pctOf = (mine, p) => {
    if (!valid(mine)) return null;
    if (!p.synth) return resOf(mine, p).total;
    if (!GP[mine]) { loadGuestPct(mine); return null; }
    return GP[mine][p.id] ?? null;
  };
  const toPerson = x => ({ ...x, birth: synthBirth(x), synth: !x.birth && !x.hres, about: x.about || '', likesYou: 1, hasPhoto: Boolean(x.media?.length), media: x.media?.length ? x.media : [{ type: 'photo', src: placeholder(x) }] });
  const EV_TYPE = { like: 'like', match: 'match', visit: 'guest', friend_req: 'friend', friend_ok: 'friend', gift: 'gift', system: 'info' };
  const EV_TEXT = {
    like: n => `${n} поставил(а) вам симпатию.`, match: n => `Взаимная симпатия: ${n}. Можно написать первым.`, visit: n => `${n} посмотрел(а) вашу анкету.`,
    friend_req: n => `${n} хочет добавить вас в друзья.`, friend_ok: n => `${n} принял(а) вашу заявку в друзья.`, gift: n => `${n} сделал(а) вам подарок.`
  };
  Object.assign(LIVE, {
    authed: false, since: 0, timer: 0, admirers: [], guests: [], admirersCount: 0, guestsCount: 0, stubs: {}, codeFor: '',
    async call(method, url, body, errEl) {
      try { return await api(method, url, body); }
      catch (e) {
        const msg = API_ERR[e.message] || (e.message === 'Failed to fetch' ? 'Нет связи с сервером. Проверьте интернет.' : 'Не получилось. Попробуйте ещё раз.');
        if (errEl) errEl.textContent = msg; else toast(msg);
        if (e.status === 401 && LIVE.authed) LIVE.reset();
        return null;
      }
    },
    stub(id) {
      if (!LIVE.stubs[id]) {
        LIVE.stubs[id] = toPerson({ id, name: '…', birth: '1990-01-01', g: 'f', city: '', media: [] });
        api('GET', '/api/people/' + encodeURIComponent(id) + '?peek=1').then(r => { PEOPLE.push(toPerson(r.person)); delete LIVE.stubs[id]; LIVE.rerender(); }).catch(() => {});
      }
      return LIVE.stubs[id];
    },
    toMsg: m => ({ id: m.id, me: m.from === LIVE.me.id ? 1 : 0, t: m.t, kind: m.kind === 'text' ? undefined : m.kind, text: m.text || '', src: m.src, dur: m.dur, read: m.read, st: m.st, spam: m.spam || undefined, reply: m.reply ? { id: m.reply.id, me: m.reply.from === LIVE.me.id, text: m.reply.text } : undefined }),
    toEvent(ev) {
      const n = ev.who ? person(ev.who)?.name || '' : '';
      if (ev.kind === 'gift') { const g = GIFTS.find(x => x[0] === ev.text); return { t: ev.t, type: 'gift', id: ev.who || null, text: `${n} подарил(а) вам: ${g ? `${g[1]} ${g[2]}` : 'подарок'}.` }; }
      return { t: ev.t, type: EV_TYPE[ev.kind] || 'info', id: ev.who || null, text: ev.text || (EV_TEXT[ev.kind] ? EV_TEXT[ev.kind](n) : '') };
    },
    toPost: x => ({ id: x.id, author: x.author, t: x.t, text: x.text || '', img: x.img || null, likes: x.likes - (x.liked ? 1 : 0), liked: x.liked }),
    setWallet(w) {
      const cur = wallet();
      saveWallet({ ...cur, coins: w.coins, vipUntil: w.vipUntil, boostUntil: w.boostUntil, full: Boolean(w.full), invisible: Boolean(LIVE.me?.invisible), hideAge: Boolean(LIVE.me?.hideAge) });
    },
    setMe(u) {
      LIVE.me = u;
      if (!u) return;
      store.set('user', { name: u.name, birth: u.birth, city: u.city, about: u.about || '', g: u.g, seek: u.seek });
      store.set('verify', { ...verifyState(), status: u.verifyStatus || 'none' });
      if (u.lang && u.lang !== LANG && LANGS[u.lang]) { LANG = u.lang; store.set('lang', LANG); fillCityLists(); applyLang(); }
    },
    async loadPeople() {
      const r = await api('GET', '/api/people').catch(() => ({ people: [] }));
      const seen = new Set();
      PEOPLE.length = 0; PEOPLE.push(...r.people.filter(p => !seen.has(p.id) && seen.add(p.id)).map(toPerson));
      CAROUSEL.length = 0; CAROUSEL.push(...PEOPLE.filter(p => ageOf(p.birth) >= 18).slice(0, 16));
      fillCityLists();
      if (!LIVE.authed) { try { loadGuestPct(guestBirth()); } catch {} }
    },
    hydrate(st) {
      likes.clear(); st.likes.forEach(id => likes.add(id));
      passes.clear(); st.passes.forEach(id => passes.add(id));
      matches.clear(); st.matches.forEach(id => matches.add(id)); save();
      Object.assign(fr, { list: st.friends.list, in: st.friends.in, out: st.friends.out }); saveFr();
      blocked.clear(); st.blocked.forEach(id => blocked.add(id)); store.set('blocked', [...blocked]);
      for (const k in chats) delete chats[k]; for (const k in unread) delete unread[k];
      for (const [id, list] of Object.entries(st.chats)) {
        chats[id] = list.map(LIVE.toMsg);
        const n = list.filter(m => m.from !== LIVE.me.id && !m.read).length; if (n && !(view === 'messages' && thread === id)) unread[id] = n;
      }
      saveChats();
      events.length = 0; events.push(...st.events.map(LIVE.toEvent)); store.set('events', events);
      LIVE.admirers = st.admirers || []; LIVE.admirersCount = st.admirersCount ?? LIVE.admirers.length;
      LIVE.guests = (st.guests || []).map(g => g.id); LIVE.guestsCount = st.guestsCount ?? LIVE.guests.length;
      const posts = (st.posts || []).map(LIVE.toPost);
      myPosts = posts.filter(x => x.author === LIVE.me.id);
      DEMO_POSTS.length = 0; DEMO_POSTS.push(...posts.filter(x => x.author !== LIVE.me.id));
      postLikes.clear(); posts.filter(x => x.liked).forEach(x => postLikes.add(x.id));
      store.set('likesToday', { d: today(), n: st.likesToday || 0 });
      if (st.wallet) LIVE.setWallet(st.wallet);
    },
    async refresh() {
      const st = await api('GET', '/api/state').catch(() => null);
      if (st) { LIVE.hydrate(st); LIVE.rerender(); }
    },
    rerender() {
      if (document.body.classList.contains('in-app')) { renderMe(); renderWallet(); setView(view, { keepScroll: true, thread }); }
      else { renderCarousel(); renderCities(); renderLive(); if (document.body.classList.contains('join-open')) renderReg(); }
    },
    // вход: первое нажатие отправляет код (СМС или письмо), второе — проверяет его
    async auth() {
      const err = $('#err'), byPhone = LIVE.by === 'phone', input = byPhone ? $('#fPhone') : $('#fEmail');
      const login = byPhone ? input.value.trim() : input.value.trim().toLowerCase();
      if (byPhone ? login.replace(/\D/g, '').length < 10 : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) {
        err.textContent = byPhone ? 'Укажите номер телефона: на него придёт СМС с кодом.' : 'Укажите почту: на неё придёт код для входа.'; input.focus(); return false;
      }
      const key = byPhone ? { phone: login } : { email: login };
      if ($('#codeField').hidden || LIVE.codeFor !== login) {
        const r = await LIVE.call('POST', '/api/auth/start', { ...key, lang: LANG }, err); if (!r) return false;
        LIVE.codeFor = login; $('#codeField').hidden = false; $('#fCode').value = r.devCode || '';
        err.textContent = `${byPhone ? 'Мы отправили СМС с кодом на' : 'Мы отправили код на'} ${login}. Введите его и нажмите кнопку ещё раз.`;
        $('#fCode').focus();
        LIVE.authUi();
        return false;
      }
      const code = $('#fCode').value.trim();
      // В СМС код из 4 цифр, в письме — из 6.
      if (!(byPhone ? /^\d{4}$/ : /^\d{6}$/).test(code)) {
        err.textContent = byPhone ? 'Введите 4 цифры из СМС.' : 'Введите 6 цифр из письма.'; $('#fCode').focus(); return false;
      }
      const r = await LIVE.call('POST', '/api/auth/verify', { ...key, code, src: store.get('src'), ref: store.get('ref') }, err); if (!r) return false;
      LIVE.authed = true; LIVE.me = r.user; err.textContent = '';
      $('#codeField').hidden = true; LIVE.needAuth(false);
      return true;
    },
    // Сначала вход (номер и код), потом анкета: есть анкета — сразу в кабинет, нет — шаги регистрации.
    async authFirst() {
      // Пока ждём ответа (SMS.ru может отвечать несколько секунд), кнопка показывает, что идёт работа, и не нажимается второй раз.
      const btn = $('#regForm button[type=submit]');
      if (btn.disabled) return;
      btn.disabled = true; btn.textContent = $('#codeField').hidden ? 'Отправляем код…' : 'Проверяем код…';
      try {
        if (!await LIVE.auth()) return;
        if (location.hash === '#admin-login') { location.href = '/admin.html'; return; }
        const me = await LIVE.call('GET', '/api/me'); if (!me) return;
        if (me.user) return LIVE.start(me);
        if (await sendDraft()) return;
        setLoginMode(false); setNav(); fillDraft(me.hint); guessCity(); renderReg(); regGoal('reg_open');
        $('#err').textContent = LIVE.by === 'phone' ? 'Номер подтверждён. Теперь заполните анкету, это займёт минуту.' : 'Почта подтверждена. Осталось заполнить анкету.';
      } finally {
        btn.disabled = false;
        if (!LIVE.authed) LIVE.authUi();
      }
    },
    // Форма входа: телефон или почта, подписи и кнопка под текущий шаг.
    needAuth(on) {
      $('#regForm').classList.toggle('need-auth', on);
      $('#authStep').hidden = !on; $('#loginSwitch').hidden = true;
      if (on) LIVE.authUi();
      else if (!store.get('user')) { $('#regTitle').textContent = newTitle(); showStep(wStep); }
    },
    authUi() {
      const byPhone = LIVE.by === 'phone', sent = !$('#codeField').hidden;
      $('#phoneField').hidden = !byPhone; $('#emailField').hidden = byPhone;
      $('#codeLabel').textContent = byPhone ? 'Код из СМС' : 'Код из письма';
      $('#fCode').placeholder = byPhone ? '4 цифры' : '6 цифр'; $('#fCode').maxLength = byPhone ? 4 : 6;
      $('#authAlt').hidden = !LIVE.config?.phoneLogin;
      // Кнопки VK ID и Яндекс ID ведут на сервер, он — к провайдеру; язык и рекламная метка едут с ними.
      const oa = LIVE.config?.oauth || [], src = store.get('src') || {};
      const q = new URLSearchParams({ lang: LANG, ...(src.s ? { s: src.s, m: src.m || '', c: src.c || '' } : {}), ...(store.get('ref') ? { r: store.get('ref') } : {}) });
      // Без входа по коду (CODE_LOGIN) — только VK ID и Яндекс ID; админ входит по почте со страницы #admin-login.
      // Вход по почте (emailLogin) — запасной: кнопки VK ID и Яндекс ID стоят первыми, почта под ними.
      const admin = location.hash === '#admin-login';
      const only = !LIVE.config?.codeLogin && !LIVE.config?.emailLogin && !admin;
      $('#regForm').classList.toggle('oauth-only', only);
      $('#regForm').classList.toggle('oauth-first', !only && !admin && oa.length > 0 && !byPhone);
      $('#oauthOr').textContent = !only && !admin && oa.length && !byPhone ? 'или войдите по почте — пришлём код' : 'или';
      $('#oauthNote').hidden = !only;
      // Пришёл по ссылке-приглашению: напоминаем о подарке (бонус начисляет server/referral.mjs, когда появится фото).
      $('#regGift').hidden = !store.get('ref') || location.hash === '#admin-login';
      $('#oauthNote').textContent = oa.length ? 'Войдите или зарегистрируйтесь через VK ID, Яндекс ID, Одноклассники или Mail.ru. Пароль не нужен.' : 'Регистрация скоро откроется. Загляните чуть позже.';
      $('#oauthBox').hidden = !oa.length && !only;
      [['vk', '#oauthVk'], ['yandex', '#oauthYa']].forEach(([k, id]) => { $(id).hidden = !oa.includes(k); $(id).href = `/api/oauth/${k}?${q}`; });
      // Одноклассники и Mail.ru входят через тот же VK ID.
      $('#oauthVia').hidden = !oa.includes('vk');
      $('#oauthOk').href = `/api/oauth/vk?${q}&via=ok_ru`; $('#oauthMail').href = `/api/oauth/vk?${q}&via=mail_ru`;
      $('#oauthPrivacy').hidden = !oa.length;
      $('#authAlt').textContent = byPhone ? 'Войти по почте' : 'Войти по номеру телефона';
      $('#regTitle').textContent = location.hash === '#admin-login' ? 'Вход администратора' : 'Вход или регистрация';
      $('#regForm button[type=submit]').textContent = sent ? 'Войти' : 'Получить код';
      renderReg();
    },
    // /#admin-login всегда открывает вход по почте, даже если в браузере уже есть вход через VK ID или Яндекс ID.
    adminLogin() {
      if (document.body.classList.contains('in-app')) leaveApp();
      LIVE.authed = false; LIVE.by = 'email';
      // enterApp закрывает окно входа и убирает #admin-login из адреса, а по адресу решаем, что показывать.
      if (location.hash !== '#admin-login') history.replaceState(null, '', location.pathname + location.search + '#admin-login');
      $('#codeField').hidden = true; $('#err').textContent = '';
      LIVE.needAuth(true);
      // у вошедшего форма спрятана: без этого окно открывалось пустым
      $('#joined').hidden = true; $('.reg').hidden = false;
      $('#regTitle').textContent = 'Вход администратора';
      openJoin();
      $('#fEmail').focus({ preventScroll: true });
    },
    async login() {
      if (!LIVE.authed && !await LIVE.auth()) return;
      const me = await LIVE.call('GET', '/api/me'); if (!me) return;
      if (me.user) return LIVE.start(me);
      setLoginMode(false); setNav(); $('#err').textContent = 'Почта подтверждена. Осталось заполнить анкету.';
    },
    async register(user) {
      if (!LIVE.authed && !await LIVE.auth()) return;
      const isNew = !LIVE.me?.name;
      const u = await LIVE.call('PUT', '/api/profile', { ...user, lang: LANG, consent: true, consentPublic: true }, $('#err')); if (!u) return;
      if (isNew) { goal('signup'); store.del('regDraft'); }
      const me = await LIVE.call('GET', '/api/me'); if (!me) return;
      await LIVE.start(me, true);
    },
    async start(me, fresh) {
      store.del('regDraft');
      LIVE.authed = true; LIVE.ref = me.ref; LIVE.weeklyPair = me.weeklyPair || null; LIVE.setMe(me.user); LIVE.setWallet(me.wallet);
      myPhotos = me.photos || [];
      await LIVE.loadPeople();
      const st = await api('GET', '/api/state').catch(() => null); if (st) LIVE.hydrate(st);
      LIVE.since = Date.now();
      setLoginMode(false); LIVE.needAuth(false);
      if (fresh) afterRegister(store.get('user')); else enterApp();
      if (!fresh) LIVE.reconsent(me.user);
      const q = new URLSearchParams(location.search), go = q.get('go'), who = q.get('with') || q.get('from');
      if (go) {
        history.replaceState(null, '', location.pathname + location.hash);
        if (go === 'messages' || go === 'call') setView('messages', { thread: who || undefined });
        else if (go === 'matches') { tab = 'matches'; setView('likes'); }
        else if (go === 'friends') setView('friends');
        else if (go === 'search') setView('search');
      }
      if (store.get('giftCode')) setTimeout(redeemGift, 800);
      LIVE.poll();
      inviteSoon(fresh ? 25000 : 2500);
      if (bootDone) resumeReport();
      if (store.get('sysNotify') && LIVE.config.vapidPublicKey) LIVE.pushOn(true);
    },
    // Смена редакции документов (например, нового оператора данных): просим подтвердить оба согласия заново.
    // Окно можно закрыть — тогда оно появится при следующем входе.
    reconsent(u) {
      const v = LIVE.config?.consentVersion;
      if (!v || !u?.consentAt || u.consentVersion === v) return;
      const P = (k, ru) => esc(phrase(k, ru, {}));
      $('#dlgBody').innerHTML = `<div data-raw>
        <div class="head"><h3>${P('rcTitle', 'Мы обновили документы')}</h3><button class="x" type="button" aria-label="${P('rcLater', 'Позже')}" data-close>×</button></div>
        <p>${P('rcText', 'Сервис «Любовь в цифрах» теперь принадлежит компании ООО «ЦИФРА И РЕШЕНИЕ». Она стала оператором ваших персональных данных. Какие данные мы обрабатываем и зачем, не изменилось. Чтобы и дальше пользоваться анкетой, подтвердите согласие на обработку персональных данных и на показ анкеты другим пользователям.')}</p>
        <p><a href="consent.html" target="_blank" rel="noopener">${P('rcConsent', 'Текст согласий')}</a> · <a href="privacy.html" target="_blank" rel="noopener">${P('rcPolicy', 'Политика обработки данных')}</a></p>
        <div class="actions"><button class="btn" type="button" data-close>${P('rcLater', 'Позже')}</button><button class="btn rose" type="button" data-act="consent">${P('rcOk', 'Подтверждаю')}</button></div></div>`;
      showDialog(async act => {
        if (act !== 'consent') return;
        const r = await LIVE.call('POST', '/api/consent', { consent: true, consentPublic: true }); if (!r) return;
        LIVE.setMe(r.user); $('#dlg').close(); toast(phrase('rcDone', 'Спасибо! Согласие сохранено.', {}));
      });
    },
    reset() {
      store.del('regDraft'); regHint = null;
      clearTimeout(LIVE.timer); clearTimeout(callTimer); LIVE.authed = false; LIVE.me = null; LIVE.codeFor = '';
      ['user', 'likes', 'passes', 'matches', 'chats', 'unread', 'friends', 'friendIn', 'friendOut', 'events', 'eventsSeen', 'postLikes', 'view', 'blocked', 'verify', 'wallet', 'favs'].forEach(store.del);
      likes.clear(); passes.clear(); matches.clear(); blocked.clear(); favs.clear();
      for (const k in chats) delete chats[k]; for (const k in unread) delete unread[k];
      fr.list = []; fr.in = []; fr.out = []; events.length = 0; postLikes.clear(); myPosts = []; myPhotos = []; view = 'search'; thread = null;
      $('#fCode').value = ''; $('#codeField').hidden = true; LIVE.needAuth(true);
      leaveApp(); window.scrollTo(0, 0); renderCarousel(); renderCities();
    },
    async logout() { await LIVE.call('POST', '/api/auth/logout'); LIVE.pushOff(true); LIVE.reset(); },
    async deleteAccount() {
      if (!await ask('Удалить анкету навсегда? Фото, переписка, симпатии и покупки будут удалены без возможности восстановления.', 'Удалить навсегда')) return;
      if (await LIVE.call('DELETE', '/api/account')) { LIVE.reset(); toast('Анкета удалена.'); }
    },
    // опрос сервера: новые сообщения, события и сигналы звонков
    async poll() {
      clearTimeout(LIVE.timer);
      if (!LIVE.authed) return;
      try {
        const r = await api('GET', '/api/sync?since=' + LIVE.since);
        LIVE.since = r.now;
        let changed = false;
        for (const m of r.messages) {
          const other = m.from === LIVE.me.id ? m.to : m.from, list = chats[other] = chats[other] || [];
          const have = list.find(x => x.id === m.id);
          // уже есть: обновляем галочки (доставлено, прочитано)
          if (have) { if (m.st && have.st !== m.st) { have.st = m.st; have.read = m.read; changed = true; } continue; }
          list.push(LIVE.toMsg(m)); changed = true;
          if (m.from !== LIVE.me.id) {
            const watching = view === 'messages' && thread === other && document.body.classList.contains('in-app') && !document.hidden;
            if (watching) LIVE.call('POST', '/api/messages/read', { with: other });
            else { unread[other] = (unread[other] || 0) + 1; notice(`Новое сообщение от ${nameOf(other)}`); }
          }
        }
        if (changed) saveChats();
        for (const sg of r.signals) await onSignal(sg.from, sg.data);
        if (r.wallet) LIVE.setWallet(r.wallet);
        if (r.events.length) {
          for (const ev of r.events) {
            const n = ev.who ? person(ev.who)?.name : '';
            if (ev.kind === 'match' && ev.who) { const p = person(ev.who); if (p) celebrate(p, resOf(store.get('user').birth, p).total); }
            else if (ev.kind !== 'visit' || isVip()) notice(LIVE.toEvent(ev).text || 'Новое событие');
            void n;
          }
          await LIVE.refresh();
        } else if (changed) {
          if (view === 'messages' && document.body.classList.contains('in-app')) renderMessages(); else updateCounters();
        }
      } catch (e) { if (e.status === 401) return LIVE.reset(); }
      LIVE.timer = setTimeout(LIVE.poll, callSt.peer ? 1000 : document.hidden ? 15000 : 5000);
    },
    async sendText(id, text, reply) {
      const r = await LIVE.call('POST', '/api/messages', { to: id, text, ...(reply ? { replyTo: reply.id } : {}) }, $('#sendErr')); if (!r) return;
      $('#msgText').value = ''; if (reply) takeReply(id);
      if (!(chats[id] || []).some(x => x.id === r.message.id)) (chats[id] = chats[id] || []).push(LIVE.toMsg(r.message));
      saveChats(); renderMessages(); $('#msgText').focus();
    },
    async sendVoice(id, dataUrl, dur, reply) {
      const r = await LIVE.call('POST', '/api/messages/voice', { to: id, dataUrl, dur, ...(reply ? { replyTo: reply.id } : {}) }, $('#sendErr')); if (!r) return;
      (chats[id] = chats[id] || []).push(LIVE.toMsg(r.message)); saveChats(); if (thread === id) renderMessages();
    },
    async sendPhoto(id, dataUrl, text, reply) {
      const r = await LIVE.call('POST', '/api/messages/photo', { to: id, dataUrl, ...(text ? { text } : {}), ...(reply ? { replyTo: reply.id } : {}) }, $('#sendErr')); if (!r) return false;
      (chats[id] = chats[id] || []).push(LIVE.toMsg(r.message)); saveChats(); if (thread === id) renderMessages();
      return true;
    },
    signal: (to, data) => api('POST', '/api/call/signal', { to, data }).catch(() => {}),
    async like(p, res) {
      const r = await LIVE.call('POST', '/api/like', { id: p.id });
      if (!r) { likes.delete(p.id); save(); return render(); }
      store.set('likesToday', { d: today(), n: r.likesToday });
      if (r.match) { matches.add(p.id); save(); celebrate(p, res.total); LIVE.refresh(); }
      else toast(`Симпатия отправлена. Сообщим, когда ${p.name} ответит.`);
    },
    async friend(id, act) {
      const r = await LIVE.call('POST', '/api/friends', { id, action: act }); if (!r) return;
      Object.assign(fr, { list: r.friends.list, in: r.friends.in, out: r.friends.out }); saveFr(); updateCounters();
      if (act === 'add') toast(`Заявка в друзья отправлена: ${person(id).name}.`);
      if (act === 'accept') toast(`${person(id).name} теперь в друзьях.`);
      if (view === 'friends') renderFriends();
    },
    async gift(id, g, p) {
      const r = await LIVE.call('POST', '/api/gift', { to: id, kind: g[0] }); if (!r) return;
      LIVE.setWallet(r.wallet);
      (sentGifts[id] = sentGifts[id] || []).push(g[0]); store.set('gifts', sentGifts);
      toast(`Подарок «${g[2]}» отправлен. ${p.name} увидит его в своей анкете.`);
      openPerson(id); renderWallet();
    },
    async boost() {
      const r = await LIVE.call('POST', '/api/boost'); if (!r) return;
      LIVE.setWallet(r.wallet); toast('Анкета поднята: сутки она показывается первой в поиске.'); afterWalletChange();
    },
    async postLike(id) {
      const r = await LIVE.call('POST', `/api/posts/${encodeURIComponent(id)}/like`); if (!r) return;
      r.liked ? postLikes.add(id) : postLikes.delete(id);
      const x = [...myPosts, ...DEMO_POSTS].find(q => q.id === id); if (x) x.likes = r.likes - (r.liked ? 1 : 0);
      renderPosts();
    },
    async postDel(id) { if (await LIVE.call('DELETE', '/api/posts/' + encodeURIComponent(id))) { myPosts = myPosts.filter(x => x.id !== id); renderPosts(); } },
    visit(id) { if (id && id !== 'support') api('GET', '/api/people/' + encodeURIComponent(id)).catch(() => {}); },
    async settings(patch) {
      const r = await LIVE.call('PUT', '/api/settings', patch);
      if (r?.user) { LIVE.me = r.user; LIVE.setWallet({ ...wallet() }); }
      else if ('invisible' in patch || 'hideAge' in patch) { renderSettings(); }
    },
    async pushOn(quiet) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(LIVE.config.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((LIVE.config.vapidPublicKey.length + 3) % 4)), c => c.charCodeAt(0));
        const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await api('POST', '/api/push/subscribe', { subscription: sub.toJSON() });
        await api('PUT', '/api/settings', { notifyPush: true });
      } catch { if (!quiet) toast('Не удалось включить уведомления на этом устройстве.'); }
    },
    async pushOff() {
      try {
        const reg = await navigator.serviceWorker.getRegistration(), sub = await reg?.pushManager.getSubscription();
        if (sub) { await api('POST', '/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
      } catch {}
    }
  });
  function setLoginMode(on) {
    loginMode = on;
    $('#regForm').classList.toggle('login-mode', on);
    $('#loginQ').textContent = on ? 'Ещё нет анкеты?' : 'Уже есть анкета?';
    $('#loginLink').textContent = on ? 'Зарегистрироваться' : 'Войти по почте';
    $('#regForm button[type=submit]').textContent = on ? 'Войти' : store.get('user') ? 'Сохранить анкету' : 'Показать мои совпадения';
    $('#regTitle').textContent = on ? 'Вход по почте' : store.get('user') ? 'Изменить анкету' : newTitle();
    $('#err').textContent = '';
    showStep(1);
  }
  $('#loginLink').addEventListener('click', () => setLoginMode(!loginMode));
  $('#authAlt').addEventListener('click', () => {
    LIVE.by = LIVE.by === 'phone' ? 'email' : 'phone'; LIVE.codeFor = '';
    $('#codeField').hidden = true; $('#fCode').value = ''; $('#err').textContent = ''; LIVE.authUi();
    (LIVE.by === 'phone' ? $('#fPhone') : $('#fEmail')).focus();
  });
  // Уведомление о cookie показывается при первом входе всем. Метрика ставит cookie и передаёт Яндексу IP-адрес,
  // поэтому включается только после «Принять»; без Метрики остаётся одна кнопка «Понятно».
  function cookieConsent(id) {
    const ym = /^\d+$/.test(String(id || ''));
    const ok = store.get('cookieOk');
    if (ok === 'all') { if (ym) startMetrika(id); return; }
    if (ok === 'essential') return;
    const n = document.createElement('div'); n.className = 'cookie-note'; n.setAttribute('role', 'region'); n.setAttribute('aria-label', 'Cookie');
    n.innerHTML = ym
      ? '<b class="ck-h">Можно учитывать ваше посещение?</b><span class="ck-t">Яндекс Метрика покажет, что на сайте удобно, а что нет. Она ставит cookie и передаёт Яндексу IP-адрес. Экран и переписку не записываем. <a href="privacy.html#ru-10">Подробнее</a></span><span class="cookie-btns"><button class="btn" type="button" data-ck="essential">Только нужные</button><button class="btn rose" type="button" data-ck="all">Разрешить</button></span>'
      : '<span>Мы используем cookie и память браузера, чтобы сайт работал и вы оставались в аккаунте. Подробнее — в <a href="privacy.html#ru-10">политике конфиденциальности</a>.</span><span class="cookie-btns"><button class="btn rose" type="button" data-ck="essential">Понятно</button></span>';
    // Пока плашка открыта, первый экран сжимается на её высоту (--cookie-h), чтобы поля калькулятора не оказались под ней;
    // пока человек вводит что-то в форму, плашка уезжает вниз и не мешает (выбор при этом не запоминается).
    const root = document.documentElement, fit = () => root.style.setProperty('--cookie-h', n.offsetHeight + 'px');
    const typing = e => n.classList.toggle('away', e.type === 'focusin' && !n.contains(e.target) && e.target.matches('input, select, textarea'));
    n.onclick = e => {
      const b = e.target.closest('[data-ck]'); if (!b) return;
      store.set('cookieOk', b.dataset.ck); n.remove();
      root.classList.remove('cookie-open'); root.style.removeProperty('--cookie-h');
      removeEventListener('resize', fit); document.removeEventListener('focusin', typing); document.removeEventListener('focusout', typing);
      if (b.dataset.ck === 'all' && ym) startMetrika(id);
    };
    document.body.appendChild(n);
    root.classList.add('cookie-open'); fit(); addEventListener('resize', fit);
    document.addEventListener('focusin', typing); document.addEventListener('focusout', typing);
  }
  function startMetrika(id) {
    window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); }; window.ym.l = Date.now();
    const sc = document.createElement('script'); sc.async = true; sc.src = 'https://mc.yandex.ru/metrika/tag.js'; document.head.appendChild(sc);
    // Вебвизор выключен: он записывал бы экран, включая личную переписку.
    window.ym(+id, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: false });
    metrikaGoalId = +id;
    goalQueue.splice(0).forEach(goal);
  }
  // Запуск: если рядом есть сервер, работаем с настоящими анкетами, иначе — демо-режим в браузере.
  async function boot() {
    let cfg = null;
    // На настоящем сайте анкеты-примеры не показываем ни на миг: пока ждём ответа сервера, ряды пустые.
    const web = /^https?:$/.test(location.protocol), demo = { people: web ? PEOPLE.splice(0) : [], carousel: web ? CAROUSEL.splice(0) : [] };
    if (web) updateHero();
    if (web) {
      try { const r = await fetch('/api/config', { credentials: 'same-origin' }); if (r.ok && /json/.test(r.headers.get('content-type') || '')) cfg = await r.json(); } catch {}
    }
    if (!cfg?.live && web) {
      // Сервер недоступен (нет интернета или сайт обновляется): анкеты-примеры не показываем, честно пишем «Нет соединения».
      DEMO_POSTS.length = 0;
      showOffline();
      $('#offlineRetry').addEventListener('click', retryConnection);
      addEventListener('online', retryConnection);
      cookieConsent(null);
      bootDone = true;
      return;
    }
    if (!cfg?.live) {
      if (demo.people.length) { PEOPLE.push(...demo.people); CAROUSEL.push(...demo.carousel); updateHero(); }
      cookieConsent(null);
      handlePaymentReturn();
      bootDone = true; resumeReport();
      if (store.get('user')) Promise.all([idb.get('photos'), idb.get('posts')]).then(([ph, po]) => {
        myPhotos = Array.isArray(ph) ? ph : []; myPosts = Array.isArray(po) ? po : []; enterApp();
      });
      return;
    }
    LIVE.on = true; LIVE.config = cfg;
    PEOPLE.length = 0; CAROUSEL.length = 0; DEMO_POSTS.length = 0;
    LIVE.by = cfg.phoneLogin ? 'phone' : 'email'; LIVE.needAuth(true);
    // Возврат из VK ID или Яндекс ID с ошибкой: показываем её в окне входа и убираем из адреса.
    const authErr = new URLSearchParams(location.search).get('auth_err');
    if (authErr) {
      $('#err').textContent = API_ERR[authErr] || API_ERR.oauth_failed;
      const q = new URLSearchParams(location.search); q.delete('auth_err');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
    cookieConsent(cfg.metrikaId);
    const me = await api('GET', '/api/me').catch(() => null);
    const adminPage = location.hash === '#admin-login';
    if (me?.user) { await LIVE.start(me); if (adminPage) LIVE.adminLogin(); }
    else {
      ['user', 'wallet', 'chats', 'events', 'likes', 'matches', 'passes', 'blocked', 'verify'].forEach(store.del);
      if (me) {
        LIVE.authed = true; LIVE.me = null; LIVE.needAuth(false);
        // После входа через VK ID или Яндекс ID подставляем в анкету то, что человек разрешил передать.
        fillDraft(me.hint);
      }
      else {
        // незаконченная анкета гостя: возвращаем на тот шаг, где он остановился
        fillDraft(); const d = store.get('regDraft');
        if (d?.ready && pick('g')) preStage = 'save';
        // галочки человек уже поставил на этом шаге — после отменённого входа не просим их снова
        if (d?.ok) ['#fConsent', '#fPublic'].forEach(i => { $(i).checked = true; });
        if (location.hash === '#login') setLoginMode(true); else renderReg();
        if (authErr && preStage === 'save') { $('#err').textContent = 'Вход не завершён, анкета сохранена. Попробуйте ещё раз или войдите по почте.'; }
      }
      await LIVE.loadPeople(); setNav(); updateHero(); renderReg();
      if (authErr && !me && preStage === 'save') $('#err').scrollIntoView({ block: 'center' });
      if (adminPage) LIVE.adminLogin();
      else if (me && !await sendDraft()) startBrowse();
    }
    handlePaymentReturn();
    bootDone = true; resumeReport();
  }

  applyUrlParams();
  $('#calcReport').innerHTML = reportOfferHtml();
  route();
  updateHero();
  renderPricing();
  boot();
  dispatchEvent(new Event('lvc:app'));
})();
