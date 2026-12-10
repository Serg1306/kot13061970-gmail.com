// Бот в сообщениях сообщества ВКонтакте: человек пишет «ПАРА», бот спрашивает две даты рождения
// и присылает процент совместимости (тот же расчёт, что на сайте) со ссылкой на разбор и регистрацию.
// Работает через Bots Long Poll API: сервер сам забирает новые сообщения у ВК, входящий адрес не нужен.
// Настройки в .env (команда на сервере: bash /opt/lyubov/deploy/lyubov-vkbot.sh):
//   VK_BOT_TOKEN     — ключ доступа сообщества (права «Сообщения сообщества» и «Управление сообществом»)
//   VK_BOT_GROUP_ID  — ID сообщества (цифры)
//   VK_API_URL       — адрес API (меняется только в автотестах)
import { lvc } from './compat.mjs';
import { pairSlug } from './para.mjs';

const API_V = '5.199';
const DIALOG_TTL = 30 * 60e3;
const MAX_DIALOGS = 5000;
const utmOf = (source = 'vk') => `utm_source=${source}&utm_medium=bot&utm_campaign=para`;
// Маркировка рекламы (38-ФЗ, ст. 18.1) «с запасом»: ответ бота с расчётом зарегистрирован в ОРД Яндекса как креатив.
// Ответы в личке на запрос человека обычно рекламой не считаются, но владелец решил маркировать — штраф дороже строки.
export const ERID = 'CQH36pWzJqVMaC4HDXh4UJqQneNMyB3Eg49FxbVBnRda9G';
export const AD_MARK = `Реклама. ООО «ЦИФРА И РЕШЕНИЕ», ИНН 6684050640, erid: ${ERID}`;

export function vkBotConfig(env) {
  const token = String(env.VK_BOT_TOKEN || '').trim();
  const groupId = String(env.VK_BOT_GROUP_ID || '').replace(/\D/g, '');
  if (!token || !groupId) return null;
  return { token, groupId, api: String(env.VK_API_URL || 'https://api.vk.com').replace(/\/+$/, '') };
}

// ——— Даты из текста ———

const MONTHS = ['январ', 'феврал', 'март', 'апрел', 'ма[йяе]', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр']
  .map(w => new RegExp(`(?<![а-я])${w}[а-я]*\\.?`, 'g'));

function isoOf(d, m, y, now = Date.now()) {
  const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const t = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== iso) return null;
  if (+y < 1920 || t.getTime() > now) return null;
  return iso;
}

// Все даты рождения из сообщения: 13.06.1970, 13 06 1970, 13/06/70, 13-06-1970, 13 июня 1970, 1970-06-13, 13061970.
// Возвращает { dates: ['1970-06-13', …], bad: true, если что-то похожее на дату не разобрано }.
export function parseDates(text, now = Date.now()) {
  let s = ' ' + String(text || '').toLowerCase().replace(/ё/g, 'е') + ' ';
  MONTHS.forEach((re, i) => { s = s.replace(re, ` ${i + 1} `); });
  const found = [];
  let bad = false;
  const take = (idx, iso) => { if (iso) found.push([idx, iso]); else bad = true; };
  const curYY = new Date(now).getUTCFullYear() % 100;
  // Год-месяц-день
  s = s.replace(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, (all, y, m, d, idx) => { take(idx, isoOf(+d, +m, +y, now)); return ' '.repeat(all.length); });
  // День месяц год с любыми разделителями, и слитно ДДММГГГГ
  const dmy = (all, d, m, y, idx) => {
    let yy = +y;
    if (y.length === 2) yy += yy > curYY ? 1900 : 2000;
    take(idx, isoOf(+d, +m, yy, now));
    return ' '.repeat(all.length);
  };
  s = s.replace(/(?<!\d)(\d{1,2})[\s.\/\-,\\]+(\d{1,2})[\s.\/\-,\\]+(\d{4}|\d{2})(?!\d)/g, dmy);
  s = s.replace(/(?<!\d)(\d{2})(\d{2})(\d{4})(?!\d)/g, dmy);
  if (/\d{1,2}\s*[.\/-]\s*\d{1,2}/.test(s)) bad = true; // дата без года
  return { dates: found.sort((a, b) => a[0] - b[0]).map(x => x[1]), bad };
}

// ——— Разговор ———

const norm = t => String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9 ]+/g, ' ').trim();
const isTrigger = t => /(^| )(пара|пары|пару|para|pair|совместимост\S*)( |$)/.test(t);
const isStart = t => /^(начать|start|старт|меню)$/.test(t);
const isStop = t => /^(стоп|отмена|выход|stop|cancel)$/.test(t);
const dots = iso => iso.split('-').reverse().join('.');

export const TEXTS = {
  hello: 'Привет! Я посчитаю совместимость пары по датам рождения — по числу судьбы, знаку зодиака, восточному году и аркану, как на сайте «Любовь в цифрах».\n\nНапишите дату рождения первого человека, например 13.06.1990',
  askA: 'Напишите дату рождения первого человека, например 13.06.1990',
  askB: date => `Первая дата — ${dots(date)} ✅\nТеперь дату рождения второго человека, например 24.03.1992`,
  bad: 'Не получилось прочитать дату 🙈 Напишите день, месяц и год, например 13.06.1990 или 13 06 1990',
  stop: 'Хорошо. Чтобы проверить пару, напишите «ПАРА».',
};

function personLine(L, iso) {
  const p = L.parse(iso), z = L.zodiac(p);
  return `${dots(iso)}: ${z.name} ${z.glyph}, число судьбы ${L.lifePath(p)}, восточный год — ${L.eastern(p).name}`;
}

// Текст результата и ссылки.
// source — откуда человек (vk | ok): метка в ссылках, чтобы в «Откуда приходят» было видно площадку.
export function resultText(a, b, publicUrl, source = 'vk') {
  const L = lvc();
  const UTM = utmOf(source);
  const r = L.compat(a, b);
  const site = String(publicUrl || 'https://lyubovvcifrah.ru').replace(/\/+$/, '');
  const join = `${site}/?${UTM}&erid=${ERID}#join`;
  const text = [
    `💞 Совместимость пары — ${r.total}%`,
    `${L.verdictOf(r.total)}.`,
    '',
    personLine(L, a),
    personLine(L, b),
    `Аркан пары — ${r.pairArcanum}, «${r.arc[0]}»: ${r.arc[1]}`,
    '',
    `Разбор пары по четырём системам: ${site}/para/${pairSlug(a, b)}?${UTM}&erid=${ERID}`,
    '',
    `Подходящие вам люди — на сайте, регистрация бесплатная: ${join}`,
    '',
    'Проверить другую пару — напишите «ПАРА».',
    '',
    AD_MARK,
  ].join('\n');
  return { text, pct: r.total, join };
}

// Один шаг разговора. dialog — { a?: дата первого } или null. Возвращает { reply, dialog, result? } или null (молчать).
export function step(dialog, message, { now = Date.now(), publicUrl, source = 'vk' } = {}) {
  const t = norm(message.text);
  let cmd = null;
  try { cmd = message.payload ? JSON.parse(message.payload).command : null; } catch { cmd = null; }
  if (dialog && isStop(t)) return { reply: TEXTS.stop, dialog: null };
  const { dates, bad } = parseDates(message.text, now);
  const all = dialog?.a ? [dialog.a, ...dates] : dates;
  const engaged = !!dialog || isTrigger(t) || isStart(t) || cmd === 'start' || cmd === 'pair' || dates.length >= 2;
  if (!engaged) return null;
  if (all.length >= 2) {
    const res = resultText(all[0], all[1], publicUrl, source);
    return { reply: res.text, dialog: null, result: res };
  }
  if (all.length === 1) return { reply: TEXTS.askB(all[0]), dialog: { a: all[0] } };
  // Внутри разговора непонятный ответ: один раз переспрашиваем, второй раз молчим и выходим
  // (человек мог написать администратору сообщества о другом).
  if (dialog && !isTrigger(t) && !isStart(t) && !cmd) {
    if (bad || /\d/.test(t) || !dialog.miss) return { reply: TEXTS.bad, dialog: { ...dialog, miss: (dialog.miss || 0) + 1 } };
    return { reply: null, dialog: null };
  }
  return { reply: (isStart(t) || cmd === 'start') ? TEXTS.hello : (bad ? TEXTS.bad + '\n\n' + TEXTS.askA : TEXTS.askA), dialog: {} };
}

// ——— Связь с ВК ———

export function createVkBot(cfg, { log = console, publicUrl = '', fetchImpl = globalThis.fetch } = {}) {
  const dialogs = new Map();
  let stopped = false, abort = null, rnd = Math.floor(Math.random() * 1e9);

  async function api(method, params) {
    const body = new URLSearchParams({ ...params, access_token: cfg.token, v: API_V });
    const r = await fetchImpl(`${cfg.api}/method/${method}`, { method: 'POST', body, signal: AbortSignal.timeout(20e3) });
    const j = await r.json();
    if (j.error) throw Object.assign(new Error(`${method}: ${j.error.error_code} ${j.error.error_msg}`), { code: j.error.error_code });
    return j.response;
  }

  const keyboard = JSON.stringify({ one_time: false, buttons: [[{ action: { type: 'text', label: '💞 ПАРА', payload: '{"command":"pair"}' }, color: 'primary' }]] });
  const linkKb = url => JSON.stringify({ inline: true, buttons: [[{ action: { type: 'open_link', link: url, label: 'Найти свою пару — бесплатно' } }]] });

  function remember(peer, d) {
    dialogs.delete(peer);
    if (d) dialogs.set(peer, { ...d, at: Date.now() });
    while (dialogs.size > MAX_DIALOGS) dialogs.delete(dialogs.keys().next().value);
  }

  async function onMessage(obj) {
    const m = obj?.message;
    if (!m || !m.peer_id || m.peer_id >= 2e9 || m.out) return; // только личные сообщения сообществу
    const now = Date.now();
    let d = dialogs.get(m.peer_id) || null;
    if (d && now - d.at > DIALOG_TTL) d = null;
    if (d) { const { at, ...rest } = d; d = rest; }
    const res = step(d, m, { now, publicUrl });
    if (!res) return;
    remember(m.peer_id, res.dialog);
    if (!res.reply) return;
    const ci = obj.client_info || {};
    const params = { peer_id: m.peer_id, random_id: ++rnd, message: res.reply, dont_parse_links: 1 };
    if (res.result && ci.inline_keyboard && (ci.button_actions || []).includes('open_link')) params.keyboard = linkKb(res.result.join);
    else if (ci.keyboard) params.keyboard = keyboard;
    await api('messages.send', params);
    if (res.result) log.info?.(`vk-бот: посчитана пара (${res.result.pct}%)`);
  }

  async function loop() {
    let srv = null, pause = 1000;
    while (!stopped) {
      try {
        if (!srv) srv = await api('groups.getLongPollServer', { group_id: cfg.groupId });
        abort = new AbortController();
        const q = new URLSearchParams({ act: 'a_check', key: srv.key, ts: srv.ts, wait: '25' });
        const r = await fetchImpl(`${srv.server}?${q}`, { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(40e3)]) });
        const j = await r.json();
        if (j.failed === 1) { srv.ts = j.ts; continue; }
        if (j.failed) { srv = null; continue; }
        srv.ts = j.ts;
        pause = 1000;
        for (const u of j.updates || []) {
          if (u.type !== 'message_new') continue;
          try { await onMessage(u.object); } catch (e) { log.warn?.(`vk-бот: ответ не отправлен: ${e.message}`); }
        }
      } catch (e) {
        if (stopped) break;
        log.warn?.(`vk-бот: ${e.message}`);
        if (e.code === 5 || e.code === 27) pause = 10 * 60e3; // ключ неверный или без прав — не долбим ВК
        srv = null;
        await new Promise(res => { const t = setTimeout(res, pause); t.unref?.(); });
        pause = Math.min(pause * 2, 10 * 60e3);
      }
    }
  }

  return {
    start() { loop(); return this; },
    stop() { stopped = true; abort?.abort(); },
    onMessage,
    dialogs,
  };
}
