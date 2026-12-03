// Telegram-бот «ПАРА» (03.12.2026): то же, что бот ВК (server/vkbot.mjs), плюс калькулятор прямо в Telegram (Mini App).
// /start — приветствие и кнопка «Открыть калькулятор»: страница /calc/ открывается внутри Telegram, без перехода на сайт.
// Можно и текстом: «ПАРА» → две даты → процент, ссылки на разбор и регистрацию (тот же разговор, что в ВК).
// Кнопка меню бота (слева от поля ввода) тоже открывает калькулятор — её бот ставит сам при запуске.
// Работает через getUpdates (long polling): входящий адрес и открытый порт не нужны.
// Настройки в .env (команда на сервере: lyubov-tgbot, подробно docs/tg-bot-setup.md):
//   TG_BOT_TOKEN  — ключ бота от @BotFather
//   TG_API_URL    — адрес API (меняется только в автотестах)
import { step, TEXTS } from './vkbot.mjs';

const DIALOG_TTL = 30 * 60e3;
const MAX_DIALOGS = 5000;
const UTM = 'utm_source=telegram&utm_medium=bot&utm_campaign=para';

export function tgBotConfig(env) {
  const token = String(env.TG_BOT_TOKEN || '').trim();
  if (!/^\d+:[\w-]{20,}$/.test(token)) return null;
  return { token, api: String(env.TG_API_URL || 'https://api.telegram.org').replace(/\/+$/, '') };
}

export const TG_TEXTS = {
  hello: 'Привет! Я посчитаю совместимость пары по датам рождения — по числу судьбы, знаку зодиака, восточному году и аркану. Это бесплатно.\n\n'
    + 'Нажмите «💞 Открыть калькулятор» — покрутите колёсики с двумя датами и сразу увидите процент.\n'
    + 'Или просто напишите две даты, например: 13.06.1990 и 24.03.1992',
  calc: '💞 Открыть калькулятор',
  again: '🔁 Посчитать в калькуляторе',
  join: 'Найти свою пару — бесплатно',
  para: '📖 Подробный разбор пары',
  links: 'Подробный разбор пары и люди, которые вам подходят, — по кнопкам ниже 👇',
};

export function createTgBot(cfg, { log = console, publicUrl = '', fetchImpl = globalThis.fetch } = {}) {
  const dialogs = new Map();
  const site = String(publicUrl || 'https://lyubovvcifrah.ru').replace(/\/+$/, '');
  // Mini App открывается только по https — на тестовом сервере без https кнопки калькулятора просто не показываем.
  const webApp = /^https:\/\//.test(site);
  let stopped = false, abort = null, offset = 0;

  async function api(method, params = {}, signal) {
    const r = await fetchImpl(`${cfg.api}/bot${cfg.token}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params),
      signal: signal || AbortSignal.timeout(20e3),
    });
    const j = await r.json();
    if (!j.ok) throw Object.assign(new Error(`${method}: ${j.error_code} ${j.description}`), { code: j.error_code });
    return j.result;
  }

  const calcUrl = (a, b) => `${site}/calc/${a && b ? `?a=${a}&b=${b}` : ''}`;
  const calcButton = (text, a, b) => ({ text, web_app: { url: calcUrl(a, b) } });

  function remember(chat, d) {
    dialogs.delete(chat);
    if (d) dialogs.set(chat, { ...d, at: Date.now() });
    while (dialogs.size > MAX_DIALOGS) dialogs.delete(dialogs.keys().next().value);
  }

  async function onMessage(m) {
    if (!m || m.chat?.type !== 'private' || typeof m.text !== 'string') return; // только личные сообщения боту
    const chat = m.chat.id, now = Date.now();
    const start = /^\/start(\s|$)/.test(m.text);
    if (start) {
      remember(chat, null);
      await api('sendMessage', {
        chat_id: chat, text: webApp ? TG_TEXTS.hello : TEXTS.hello, disable_web_page_preview: true,
        reply_markup: webApp ? { inline_keyboard: [[calcButton(TG_TEXTS.calc)]] } : undefined,
      });
      return;
    }
    let d = dialogs.get(chat) || null;
    if (d && now - d.at > DIALOG_TTL) d = null;
    if (d) { const { at, ...rest } = d; d = rest; }
    // /para, /pair — то же, что слово «ПАРА»
    const text = /^\/(para|pair)(@\w+)?(\s|$)/i.test(m.text) ? 'пара' + m.text.replace(/^\/\S+/, '') : m.text;
    // В личке боту отвечаем всегда: непонятное сообщение — подсказка, как начать.
    const res = step(d, { text }, { now, publicUrl: site, utm: UTM }) || step(null, { text: 'пара' }, { now, publicUrl: site, utm: UTM });
    remember(chat, res.dialog);
    if (!res.reply) return;
    const rows = [];
    let reply = res.reply;
    if (res.result) {
      // В Telegram длинные ссылки с метками прячем в кнопки: текст короче, нажать удобнее.
      const para = (reply.match(/https?:\/\/\S+\/para\/\S+/) || [])[0];
      reply = reply.split('\n').filter(l => !/https?:\/\//.test(l)).join('\n').replace(/\n{3,}/g, '\n\n')
        .replace(/\n*Проверить другую пару/, `\n\n${TG_TEXTS.links}\n\nПроверить другую пару`);
      rows.push([{ text: TG_TEXTS.join, url: res.result.join }]);
      if (para) rows.push([{ text: TG_TEXTS.para, url: para }]);
      if (webApp) rows.push([calcButton(TG_TEXTS.again)]);
    } else if (webApp && !d) rows.push([calcButton(TG_TEXTS.calc)]);
    await api('sendMessage', {
      chat_id: chat, text: reply, disable_web_page_preview: true,
      reply_markup: rows.length ? { inline_keyboard: rows } : undefined,
    });
    if (res.result) log?.info?.(`tg-бот: посчитана пара (${res.result.pct}%)`);
  }

  // Кнопка меню и подсказки команд — один раз при запуске; ошибка здесь бота не останавливает.
  async function setup() {
    try {
      await api('setMyCommands', { commands: [{ command: 'start', description: 'Калькулятор совместимости' }, { command: 'para', description: 'Проверить пару по двум датам' }] });
      if (webApp) await api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Калькулятор', web_app: { url: calcUrl() } } });
    } catch (e) { log?.warn?.(`tg-бот: меню не настроено: ${e.message}`); }
  }

  async function loop() {
    let pause = 1000;
    await setup();
    while (!stopped) {
      try {
        abort = new AbortController();
        const updates = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] },
          AbortSignal.any([abort.signal, AbortSignal.timeout(40e3)]));
        pause = 1000;
        for (const u of updates) {
          offset = Math.max(offset, u.update_id + 1);
          try { await onMessage(u.message); } catch (e) { log?.warn?.(`tg-бот: ответ не отправлен: ${e.message}`); }
        }
      } catch (e) {
        if (stopped) break;
        log?.warn?.(`tg-бот: ${e.message}`);
        if (e.code === 401 || e.code === 404) pause = 10 * 60e3; // ключ неверный — не долбим Telegram
        if (e.code === 409) pause = 60e3; // где-то запущен второй экземпляр бота или включён вебхук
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
