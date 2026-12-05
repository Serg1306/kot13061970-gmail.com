// Бот Telegram: отвечает на /start (и любое сообщение) кнопкой «💞 Проверить совместимость», которая открывает /calc как Mini App.
// Токен бота (TG_BOT_TOKEN) и секрет вебхука (TG_WEBHOOK_SECRET) вводятся на сервере командой deploy/lyubov-telegram.sh,
// она же регистрирует вебхук https://<сайт>/api/tg/webhook и кнопку меню бота.
import crypto from 'node:crypto';
import { HttpError } from '../http.mjs';

export const TG_API = 'https://api.telegram.org';

const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function siteUrl(publicUrl) {
  // Прямая ссылка без меток (решение владельца): человек из бота сразу попадает на блок разборов.
  return `${publicUrl}/#razbor`;
}

// Текст приветствия (HTML-разметка Telegram): внизу прямая ссылка на сайт, не только кнопка.
// Решение владельца (5 декабря 2026): не писать «без регистрации», а звать на бесплатную регистрацию; бесплатный полный разбор не обещать.
export function startText(publicUrl) {
  return 'Привет! Это «Любовь в цифрах» 💞\n\n' +
    'Покрутите две даты рождения — вашу и партнёра — и узнайте процент совместимости пары. Калькулятор бесплатный.\n\n' +
    'Хотите узнать больше? Полный разбор — характер, любовь, деньги, быт, удачные годы — на сайте. Там же бесплатная регистрация: анкета, подбор пары по дате рождения и знакомства.\n\n' +
    'Нажмите «Полный разбор на сайте» 👇 или откройте сайт по ссылке:\n' +
    `👉 <a href="${esc(siteUrl(publicUrl))}">lyubovvcifrah.ru</a>`;
}

export function calcUrl(publicUrl, medium = 'bot') {
  return `${publicUrl}/calc?utm_source=telegram&utm_medium=${medium}`;
}

// Кнопка, открывающая калькулятор поверх Telegram (в личном чате с ботом).
export function calcKeyboard(publicUrl) {
  return { inline_keyboard: [
    [{ text: '💞 Проверить совместимость', web_app: { url: calcUrl(publicUrl) } }],
    // Обычная ссылка: откроется в браузере Telegram сразу на блоке «Разбор по дате рождения»
    // (личный разбор без регистрации; разбор пары человек выбирает там же после бесплатного процента).
    [{ text: '🌐 Полный разбор на сайте', url: siteUrl(publicUrl) }],
  ] };
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export default function telegramRoutes(route) {
  route('POST', '/api/tg/webhook', async ({ app, req, body }) => {
    const { token, secret, api } = app.config.telegram || {};
    // Без настроенного бота адреса как будто нет; чужие запросы без секрета Telegram отклоняем.
    if (!token || !secret) throw new HttpError(404, 'not_found');
    if (!safeEqual(req.headers['x-telegram-bot-api-secret-token'] || '', secret)) throw new HttpError(403, 'forbidden');
    const msg = body.message;
    // Отвечаем только в личке: в группах и каналах бот молчит.
    if (!msg || msg.chat?.type !== 'private' || !Number.isSafeInteger(msg.chat.id)) return { ok: true };
    const base = app.config.publicUrl;
    if (!base) return { ok: true };
    try {
      const res = await fetch(`${api || TG_API}/bot${token}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10e3),
        body: JSON.stringify({ chat_id: msg.chat.id, text: startText(base), parse_mode: 'HTML', reply_markup: calcKeyboard(base), link_preview_options: { is_disabled: true } }),
      });
      if (!res.ok) app.log.error(`telegram sendMessage: ответ ${res.status}`);
    } catch (e) { app.log.error(`telegram sendMessage: ${e.message}`); }
    return { ok: true };
  }, { auth: 'none', csrf: false });
}
