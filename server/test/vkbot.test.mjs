// Бот «ПАРА» в сообщениях сообщества ВК: разбор дат, шаги разговора и работа через Long Poll (с подставным ВК).
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { lvc } from '../compat.mjs';
import { createVkBot, parseDates, step, vkBotConfig } from '../vkbot.mjs';
import { startServer } from './helpers.mjs';

const NOW = Date.parse('2026-12-03T12:00:00Z');

test('даты в разных форматах', () => {
  const one = t => parseDates(t, NOW).dates;
  for (const t of ['13.06.1970', '13 06 1970', '13/06/1970', '13-06-1970', '13.6.1970', '13,06,1970', '13 июня 1970 г.', '13 Июнь 1970', '1970-06-13', '13061970', '13.06.70', 'я родилась 13. 06. 1970'])
    assert.deepEqual(one(t), ['1970-06-13'], t);
  assert.deepEqual(one('пара 13.06.1970 и 24.03.1992'), ['1970-06-13', '1992-03-24']);
  assert.deepEqual(one('13 06 1970 24 03 1992'), ['1970-06-13', '1992-03-24']);
  assert.deepEqual(one('01.02.05'), ['2005-02-01']);
  assert.deepEqual(one('31.02.1990').length, 0);
  assert.equal(parseDates('31.02.1990', NOW).bad, true);
  assert.equal(parseDates('13.06', NOW).bad, true);
  assert.deepEqual(one('13.06.2030'), []);
  assert.deepEqual(one('привет, как дела?'), []);
});

test('разговор: ПАРА → две даты → процент и ссылки', () => {
  const o = { now: NOW, publicUrl: 'https://lyubovvcifrah.ru' };
  assert.equal(step(null, { text: 'Здравствуйте, вопрос по оплате' }, o), null, 'обычное письмо сообществу бот не трогает');
  let r = step(null, { text: 'ПАРА' }, o);
  assert.match(r.reply, /первого человека/);
  r = step(r.dialog, { text: 'не знаю' }, o);
  assert.match(r.reply, /Не получилось/);
  r = step(r.dialog, { text: '13 06 1970' }, o);
  assert.match(r.reply, /13\.06\.1970.*\n.*второго/);
  r = step(r.dialog, { text: '24.03.1992' }, o);
  const pct = lvc().compat('1970-06-13', '1992-03-24').total;
  assert.equal(r.dialog, null);
  assert.match(r.reply, new RegExp(`Совместимость пары — ${pct}%`));
  assert.match(r.reply, /Близнецы/);
  assert.match(r.reply, /https:\/\/lyubovvcifrah\.ru\/para\/13-06-1970-i-24-03-1992\?utm_source=vk&utm_medium=bot/);
  assert.match(r.reply, /Подходящие вам люди — на сайте, регистрация бесплатная: https:\/\/lyubovvcifrah\.ru\/\?utm_source=vk.*erid=CQH36pWzJqVMaC4HDXh4UJqQneNMyB3Eg49FxbVBnRda9G#join/);
  // сразу две даты — сразу ответ, даже без слова «пара»
  assert.match(step(null, { text: '13.06.1970 24.03.1992' }, o).reply, /%/);
  // кнопка «Начать» и стоп
  assert.match(step(null, { text: 'Начать', payload: '{"command":"start"}' }, o).reply, /Привет/);
  assert.equal(step({}, { text: 'стоп' }, o).dialog, null);
  // второй непонятный ответ подряд — бот молча выходит из разговора
  r = step({ miss: 1 }, { text: 'а как оплатить?' }, o);
  assert.equal(r.reply, null);
  assert.equal(r.dialog, null);
});

test('настройки: без ключа бот выключен', () => {
  assert.equal(vkBotConfig({}), null);
  assert.equal(vkBotConfig({ VK_BOT_TOKEN: 'x' }), null);
  assert.deepEqual(vkBotConfig({ VK_BOT_TOKEN: ' t ', VK_BOT_GROUP_ID: 'club123' }), { token: 't', groupId: '123', api: 'https://api.vk.com' });
});

// Подставной ВК: выдаёт сервер Long Poll, отдаёт сообщения из очереди и запоминает отправленные ответы.
async function fakeVk() {
  const queue = [], sent = [], waiters = [];
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const c of req) body += c;
    const p = new URLSearchParams(body);
    const json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    if (url.pathname === '/method/groups.getLongPollServer') {
      assert.equal(p.get('access_token'), 'TOKEN');
      return json({ response: { key: 'k', server: `http://127.0.0.1:${srv.address().port}/lp`, ts: '1' } });
    }
    if (url.pathname === '/method/messages.send') {
      sent.push(Object.fromEntries(p));
      waiters.splice(0).forEach(w => w());
      return json({ response: sent.length });
    }
    if (url.pathname === '/lp') {
      const upd = queue.splice(0);
      if (upd.length) return json({ ts: String(+url.searchParams.get('ts') + 1), updates: upd });
      return setTimeout(() => json({ ts: url.searchParams.get('ts'), updates: [] }), 50);
    }
    res.statusCode = 404; res.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return {
    api: `http://127.0.0.1:${srv.address().port}`, sent,
    say(text, extra = {}) { queue.push({ type: 'message_new', object: { message: { peer_id: 77, from_id: 77, text, ...extra }, client_info: { keyboard: true, inline_keyboard: true, button_actions: ['text', 'open_link'] } } }); },
    next: () => new Promise(r => waiters.push(r)),
    close: () => { srv.closeAllConnections(); return new Promise(r => srv.close(r)); },
  };
}

test('Long Poll: бот получает сообщения и отвечает через messages.send', async () => {
  const vk = await fakeVk();
  const bot = createVkBot({ token: 'TOKEN', groupId: '1', api: vk.api }, { log: { info() {}, warn() {} }, publicUrl: 'https://lyubovvcifrah.ru' }).start();
  try {
    vk.say('пара'); await vk.next();
    assert.match(vk.sent[0].message, /первого человека/);
    assert.equal(vk.sent[0].peer_id, '77');
    assert.match(vk.sent[0].keyboard, /ПАРА/);
    vk.say('13.06.1970'); await vk.next();
    vk.say('24 марта 1992'); await vk.next();
    assert.match(vk.sent[2].message, /Совместимость пары — \d+%/);
    assert.match(vk.sent[2].keyboard, /open_link/);
    assert.notEqual(vk.sent[1].random_id, vk.sent[2].random_id);
  } finally {
    bot.stop();
    await vk.close();
  }
});

test('сервер сайта запускает бота, когда он настроен', async () => {
  const vk = await fakeVk();
  const s = await startServer({ VK_BOT_TOKEN: 'TOKEN', VK_BOT_GROUP_ID: '1', VK_API_URL: vk.api });
  try {
    vk.say('13.06.1970 и 24.03.1992'); await vk.next();
    assert.match(vk.sent[0].message, /Совместимость пары/);
  } finally {
    await s.close();
    await vk.close();
  }
});

test('маркировка рекламы: в каждом ответе с расчётом пары — строка «Реклама…» с erid', async () => {
  const { resultText, AD_MARK, ERID } = await import('../vkbot.mjs');
  const { text } = resultText('1970-06-13', '1992-03-24', 'https://lyubovvcifrah.ru');
  assert.match(AD_MARK, /^Реклама\. ООО «ЦИФРА И РЕШЕНИЕ», ИНН 6684050640, erid: /);
  assert.ok(ERID.length > 20);
  assert.equal(text.trim().split('\n').pop(), AD_MARK, 'строка маркировки — последняя в ответе');
  const r = step(null, { text: 'пара 13.06.1970 и 24.03.1992' }, { now: NOW, publicUrl: 'https://lyubovvcifrah.ru' });
  assert.ok(r.reply.endsWith(AD_MARK));
});
