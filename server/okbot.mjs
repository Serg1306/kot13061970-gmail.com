// Бот «ПАРА» в сообщениях группы Одноклассников: тот же разговор, что у бота ВК (server/vkbot.mjs) —
// человек пишет «ПАРА», бот спрашивает две даты рождения и присылает процент совместимости с маркировкой рекламы.
// Работает через Bot API ОК (https://apiok.ru/dev/graph_api/bot_api): ОК присылает новые сообщения
// на вебхук https://<сайт>/api/ok/webhook/<секрет>, бот отвечает методом POST /graph/me/messages/<chat>.
// Настройки в .env (команда на сервере: bash /opt/lyubov/deploy/lyubov-okbot.sh):
//   OK_BOT_TOKEN   — ключ доступа группы (Группа → Настройки → Сообщения → «Сгенерировать ключ доступа»)
//   OK_BOT_SECRET  — случайная строка в адресе вебхука, чтобы чужие запросы не доходили до бота
//   OK_API_URL     — адрес API (меняется только в автотестах)
import { step, TEXTS } from './vkbot.mjs';

const DIALOG_TTL = 30 * 60e3;
const MAX_DIALOGS = 5000;

export function okBotConfig(env) {
  const token = String(env.OK_BOT_TOKEN || '').trim();
  const secret = String(env.OK_BOT_SECRET || '').trim();
  if (!token || secret.length < 16) return null;
  return { token, secret, api: String(env.OK_API_URL || 'https://api.ok.ru').replace(/\/+$/, '') };
}

// Начала собственных ответов бота: если ОК пришлёт их обратно как новое сообщение, бот не отвечает сам себе
// (в ответе есть слово «ПАРА», иначе получилась бы петля).
const OWN = [TEXTS.hello, TEXTS.askA, TEXTS.bad, TEXTS.stop, '💞 Совместимость пары', 'Первая дата —'].map(t => t.slice(0, 24));
// Приветствие группы (Настройки → Сообщения → Приветственное сообщение) тоже зовёт написать «ПАРА» — его не считаем просьбой.
const WELCOME = /напишите слово пара/i;
const isOwn = text => OWN.some(p => String(text || '').startsWith(p)) || WELCOME.test(String(text || ''));

export function createOkBot(cfg, { log = console, publicUrl = '', fetchImpl = globalThis.fetch } = {}) {
  const dialogs = new Map();

  async function send(chatId, text, result) {
    const buttons = [[{ type: 'CALLBACK', text: '💞 ПАРА', intent: 'POSITIVE', payload: 'ПАРА' }]];
    if (result) buttons.unshift([{ type: 'LINK', text: 'Найти свою пару — бесплатно', intent: 'DEFAULT', url: result.join }]);
    const body = {
      recipient: { chat_id: chatId },
      message: { text, attachment: { type: 'INLINE_KEYBOARD', payload: { keyboard: { buttons } } } },
    };
    const url = `${cfg.api}/graph/me/messages/${encodeURIComponent(chatId)}?access_token=${encodeURIComponent(cfg.token)}`;
    const r = await fetchImpl(url, {
      method: 'POST', headers: { 'content-type': 'application/json;charset=utf-8' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15e3),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error_code || j.error_msg) throw new Error(`ответ ОК ${r.status} ${j.error_code || ''} ${j.error_msg || ''}`.trim());
  }

  function remember(chat, d) {
    dialogs.delete(chat);
    if (d) dialogs.set(chat, { ...d, at: Date.now() });
    while (dialogs.size > MAX_DIALOGS) dialogs.delete(dialogs.keys().next().value);
  }

  // Одно событие вебхука. Нас интересуют только новые сообщения в личных чатах с группой.
  async function onEvent(ev) {
    if (!ev || ev.webhookType !== 'MESSAGE_CREATED') return;
    const chat = ev.recipient?.chat_id;
    const text = ev.message?.text;
    if (!chat || typeof text !== 'string' || isOwn(text)) return;
    const now = Date.now();
    let d = dialogs.get(chat) || null;
    if (d && now - d.at > DIALOG_TTL) d = null;
    if (d) { const { at, ...rest } = d; d = rest; }
    const res = step(d, { text }, { now, publicUrl, source: 'ok' });
    if (!res) return;
    remember(chat, res.dialog);
    if (!res.reply) return;
    await send(chat, res.reply, res.result);
    if (res.result) log.info?.(`ok-бот: посчитана пара (${res.result.pct}%)`);
  }

  return { onEvent, dialogs };
}
