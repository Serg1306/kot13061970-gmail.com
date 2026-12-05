// Настройка бота Telegram через Bot API. Запускает deploy/lyubov-telegram.sh; токен берётся из /opt/lyubov/.env и в консоль не выводится.
//   node deploy/tg-bot.mjs check                 — проверить токен, вывести имя бота
//   node deploy/tg-bot.mjs setup                 — вебхук, кнопка меню «💞 Совместимость», команды и описание бота
//   node deploy/tg-bot.mjs button <ссылка на пост> [текст кнопки] — добавить кнопку под пост канала
import fs from 'node:fs';

const ENV_FILE = process.env.ENV_FILE || '/opt/lyubov/.env';
const env = Object.fromEntries(fs.readFileSync(ENV_FILE, 'utf8').split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const TOKEN = env.TG_BOT_TOKEN, SITE = String(env.PUBLIC_URL || '').replace(/\/+$/, '');
if (!TOKEN) { console.error('Токен бота не задан: запустите lyubov-telegram без параметров.'); process.exit(1); }

async function api(method, params = {}) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(20e3),
  }).catch(e => ({ ok: false, json: async () => ({ description: 'нет связи с api.telegram.org: ' + e.message }) }));
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(`${method}: ${j.description || 'ошибка ' + res.status}`);
  return j.result;
}

const calc = medium => `${SITE}/calc?utm_source=telegram&utm_medium=${medium}`;
const [cmd, ...args] = process.argv.slice(2);

try {
  if (cmd === 'check') {
    const me = await api('getMe');
    console.log(me.username);
  } else if (cmd === 'setup') {
    if (!/^https:\/\//.test(SITE)) throw new Error('PUBLIC_URL в .env должен начинаться с https:// (Telegram открывает только HTTPS).');
    if (!env.TG_WEBHOOK_SECRET) throw new Error('нет TG_WEBHOOK_SECRET');
    await api('setWebhook', { url: `${SITE}/api/tg/webhook`, secret_token: env.TG_WEBHOOK_SECRET, allowed_updates: ['message'], drop_pending_updates: true });
    console.log('✓ Вебхук: бот отвечает на /start кнопкой «💞 Проверить совместимость»');
    await api('setChatMenuButton', { menu_button: { type: 'web_app', text: '💞 Совместимость', web_app: { url: calc('menu') } } });
    console.log('✓ Кнопка меню бота открывает калькулятор');
    await api('setMyCommands', { commands: [{ command: 'start', description: 'Проверить совместимость по датам рождения' }] });
    await api('setMyShortDescription', { short_description: 'Совместимость пары по датам рождения: две даты — один процент. Знакомства «Любовь в цифрах»: lyubovvcifrah.ru' });
    await api('setMyDescription', { description: 'Покрутите две даты рождения — вашу и партнёра — и узнайте процент совместимости. Калькулятор бесплатный.\n\nПолный разбор и люди, которые совпадают с вами на 85%+, — на сайте https://lyubovvcifrah.ru. Регистрация бесплатная. 18+' });
    console.log('✓ Описание бота и команда /start');
  } else if (cmd === 'button') {
    const link = String(args[0] || '').trim();
    const text = args[1] || '💞 Проверить совместимость';
    // https://t.me/kanal/123 или https://t.me/c/1234567890/123 (закрытый канал)
    let m = /^https?:\/\/t\.me\/c\/(\d+)\/(\d+)/.exec(link), chat, id;
    if (m) { chat = Number('-100' + m[1]); id = Number(m[2]); }
    else if ((m = /^https?:\/\/t\.me\/([A-Za-z0-9_]{4,})\/(\d+)/.exec(link))) { chat = '@' + m[1]; id = Number(m[2]); }
    else throw new Error('Нужна ссылка на пост вида https://t.me/kanal/123 (в Telegram: пост → «Копировать ссылку»).');
    // Ссылка t.me/бот?startapp открывает калькулятор сразу поверх Telegram (включён Main Mini App в @BotFather, TG_MAIN_APP=1);
    // без неё кнопка ведёт на сайт /calc — тоже быстро, но во встроенном браузере.
    const url = env.TG_MAIN_APP === '1' && env.TG_BOT_USERNAME ? `https://t.me/${env.TG_BOT_USERNAME}?startapp=post_${id}` : calc('channel');
    await api('editMessageReplyMarkup', { chat_id: chat, message_id: id, reply_markup: { inline_keyboard: [[{ text, url }]] } });
    console.log(`✓ Кнопка «${text}» добавлена под пост ${link}`);
  } else {
    console.log('Команды: check | setup | button <ссылка на пост> [текст кнопки]');
  }
} catch (e) {
  console.error('✗ ' + e.message);
  if (cmd === 'button' && /rights|not enough|CHAT_ADMIN_REQUIRED|message can't be edited|chat not found/i.test(e.message)) {
    console.error('Добавьте бота в администраторы канала с правом «Редактирование сообщений» и повторите.');
  }
  process.exit(1);
}
