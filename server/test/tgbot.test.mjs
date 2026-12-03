// Telegram-бот «ПАРА»: настройки, /start с кнопкой калькулятора, разговор с датами, long polling (с подставным Telegram),
// страница /calc/ и разрешение показывать её внутри web.telegram.org.
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { lvc } from '../compat.mjs';
import { createTgBot, tgBotConfig } from '../tgbot.mjs';
import { startServer } from './helpers.mjs';

const TOKEN = '123456789:AAEhBOweik9ai2o4bp3zPuSsZ9XfgGHHlmU';
const SITE = 'https://lyubovvcifrah.ru';

test('настройки: без ключа или с кривым ключом бот выключен', () => {
  assert.equal(tgBotConfig({}), null);
  assert.equal(tgBotConfig({ TG_BOT_TOKEN: 'abc' }), null);
  assert.equal(tgBotConfig({ TG_BOT_TOKEN: ` ${TOKEN} ` }).token, TOKEN);
});

// Бот с подменённой отправкой: складываем всё, что он отправил бы в Telegram.
function fakeBot(publicUrl = SITE) {
  const sent = [];
  const fetchImpl = async (url, opts) => {
    const method = url.split('/').pop();
    sent.push({ method, ...JSON.parse(opts.body) });
    return { json: async () => ({ ok: true, result: method === 'getUpdates' ? [] : true }) };
  };
  return { sent, bot: createTgBot({ token: TOKEN, api: 'https://tg.test' }, { log: null, publicUrl, fetchImpl }) };
}
const msg = (text, chat = 42, type = 'private') => ({ chat: { id: chat, type }, text });

test('/start: приветствие и кнопка «Открыть калькулятор» (Mini App /calc/)', async () => {
  const { sent, bot } = fakeBot();
  await bot.onMessage(msg('/start'));
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Открыть калькулятор/);
  assert.deepEqual(sent[0].reply_markup.inline_keyboard[0][0], { text: '💞 Открыть калькулятор', web_app: { url: `${SITE}/calc/` } });
});

test('разговор: даты текстом → процент, ссылки с меткой telegram и кнопки', async () => {
  const { sent, bot } = fakeBot();
  await bot.onMessage(msg('ПАРА'));
  assert.match(sent[0].text, /первого человека/);
  await bot.onMessage(msg('13.06.1970'));
  assert.match(sent[1].text, /второго/);
  await bot.onMessage(msg('24 марта 1992'));
  const pct = lvc().compat('1970-06-13', '1992-03-24').total;
  const r = sent[2];
  assert.match(r.text, new RegExp(`Совместимость пары — ${pct}%`));
  assert.doesNotMatch(r.text, /https?:\/\//, 'ссылки — в кнопках, а не в тексте');
  assert.match(r.text, /по кнопкам ниже/);
  const kb = r.reply_markup.inline_keyboard;
  assert.equal(kb[0][0].url, `${SITE}/?utm_source=telegram&utm_medium=bot&utm_campaign=para#join`);
  assert.match(kb[1][0].url, /\/para\/13-06-1970-i-24-03-1992\?utm_source=telegram&utm_medium=bot/);
  assert.equal(kb[2][0].web_app.url, `${SITE}/calc/`);
  assert.equal(bot.dialogs.has(42), false, 'после ответа разговор закончен');
  // Две даты сразу, без «ПАРА»
  await bot.onMessage(msg('13.06.1970 и 24.03.1992', 7));
  assert.match(sent[3].text, new RegExp(`${pct}%`));
  // /para — то же, что «ПАРА»
  await bot.onMessage(msg('/para', 8));
  assert.match(sent[4].text, /первого человека/);
});

test('непонятное сообщение в личке — подсказка; группы бот не трогает', async () => {
  const { sent, bot } = fakeBot();
  await bot.onMessage(msg('привет'));
  assert.match(sent[0].text, /первого человека/);
  assert.equal(sent[0].reply_markup.inline_keyboard[0][0].web_app.url, `${SITE}/calc/`);
  await bot.onMessage(msg('ПАРА 13.06.1970 24.03.1992', -100, 'supergroup'));
  assert.equal(sent.length, 1, 'в группах молчит');
  await bot.onMessage({ chat: { id: 5, type: 'private' }, sticker: {} });
  assert.equal(sent.length, 1, 'на стикеры молчит');
});

test('без https (тестовый сервер) кнопок Mini App нет', async () => {
  const { sent, bot } = fakeBot('http://127.0.0.1:8080');
  await bot.onMessage(msg('/start'));
  assert.equal(sent[0].reply_markup, undefined);
  await bot.onMessage(msg('13.06.1970 24.03.1992'));
  assert.equal(sent[1].reply_markup.inline_keyboard.length, 2, 'регистрация и разбор, без калькулятора');
  assert.ok(sent[1].reply_markup.inline_keyboard.every(r => r[0].url));
});

test('long polling: бот ставит меню, забирает сообщения и отвечает', async () => {
  const calls = [];
  let polled = 0;
  const tg = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const method = req.url.split('/').pop();
      calls.push({ method, url: req.url, ...JSON.parse(body || '{}') });
      let result = true;
      if (method === 'getUpdates') {
        polled++;
        result = polled === 1 ? [{ update_id: 10, message: msg('13.06.1970 24.03.1992', 99) }] : [];
        if (polled > 1) return setTimeout(() => res.end(JSON.stringify({ ok: true, result })), 200);
      }
      res.end(JSON.stringify({ ok: true, result }));
    });
  });
  await new Promise(r => tg.listen(0, '127.0.0.1', r));
  const api = `http://127.0.0.1:${tg.address().port}`;
  const bot = createTgBot({ token: TOKEN, api }, { log: null, publicUrl: SITE }).start();
  for (let i = 0; i < 50 && !calls.some(c => c.method === 'sendMessage'); i++) await new Promise(r => setTimeout(r, 50));
  bot.stop();
  await new Promise(r => tg.close(r));
  assert.ok(calls[0].url.startsWith(`/bot${TOKEN}/`), 'ключ в адресе API');
  assert.ok(calls.some(c => c.method === 'setChatMenuButton' && c.menu_button.web_app.url === `${SITE}/calc/`));
  const send = calls.find(c => c.method === 'sendMessage');
  assert.equal(send.chat_id, 99);
  assert.match(send.text, /Совместимость пары/);
  assert.equal(calls.filter(c => c.method === 'getUpdates')[1].offset, 11, 'следующий запрос — после обработанного сообщения');
});

test('страница /calc/: отдаётся, Telegram может показать её в рамке, остальные страницы — нет', async () => {
  const srv = await startServer();
  try {
    const c = await fetch(srv.base + '/calc/');
    assert.equal(c.status, 200);
    const html = await c.text();
    assert.match(html, /Две даты рождения — один процент/);
    assert.match(c.headers.get('content-security-policy'), /frame-ancestors https:\/\/web\.telegram\.org/);
    assert.equal(c.headers.get('x-frame-options'), null);
    const redirect = await fetch(srv.base + '/calc', { redirect: 'manual' });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), '/calc/');
    const home = await fetch(srv.base + '/');
    assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(home.headers.get('x-frame-options'), 'DENY');
    const js = await fetch(srv.base + '/calc/calc.js');
    assert.equal(js.status, 200);
  } finally { await srv.close(); }
});

test('сервер сайта запускает Telegram-бота, когда он настроен', async () => {
  const sent = [];
  let polled = 0;
  const tg = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const method = req.url.split('/').pop();
      if (method === 'sendMessage') sent.push(JSON.parse(body));
      if (method !== 'getUpdates') return res.end(JSON.stringify({ ok: true, result: true }));
      polled++;
      const result = polled === 1 ? [{ update_id: 1, message: msg('/start', 5) }] : [];
      setTimeout(() => res.end(JSON.stringify({ ok: true, result })), polled === 1 ? 0 : 200);
    });
  });
  await new Promise(r => tg.listen(0, '127.0.0.1', r));
  const srv = await startServer({ TG_BOT_TOKEN: TOKEN, TG_API_URL: `http://127.0.0.1:${tg.address().port}` });
  try {
    for (let i = 0; i < 60 && !sent.length; i++) await new Promise(r => setTimeout(r, 50));
    assert.equal(sent[0]?.chat_id, 5);
    assert.match(sent[0].text, /совместимость пары/i);
  } finally { await srv.close(); await new Promise(r => tg.close(r)); }
});
