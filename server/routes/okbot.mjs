// Вебхук бота «ПАРА» в Одноклассниках (server/okbot.mjs). ОК присылает сюда новые сообщения группы.
// Секрет — часть адреса: ОК не умеет подписывать запросы, а без секрета адрес отвечает «нет такой страницы».
import crypto from 'node:crypto';
import { HttpError } from '../http.mjs';

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export default function okBotRoutes(route) {
  route('POST', '/api/ok/webhook/:secret', async ({ app, params, body }) => {
    const bot = app.okBot;
    if (!bot || !safeEqual(params.secret, app.config.okBot.secret)) throw new HttpError(404, 'not_found');
    // ОК ждёт ответ 200 не дольше 5 секунд — отвечаем сразу, а сообщение человеку отправляем следом.
    bot.onEvent(body).catch(e => app.log.warn?.(`ok-бот: ответ не отправлен: ${e.message}`));
    return { ok: true };
  }, { auth: 'none', csrf: false });
}
