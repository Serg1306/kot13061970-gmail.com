import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { startServer } from './helpers.mjs';

// Поддельный api.telegram.org: запоминает вызовы.
const calls = [];
let tgApi, tgBase, srv, off;
before(async () => {
  tgApi = http.createServer((req, res) => {
    let b = ''; req.on('data', c => { b += c; });
    req.on('end', () => { calls.push({ url: req.url, body: JSON.parse(b || '{}') }); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); });
  });
  await new Promise(r => tgApi.listen(0, '127.0.0.1', r));
  tgBase = `http://127.0.0.1:${tgApi.address().port}`;
  srv = await startServer({ PUBLIC_URL: 'https://lyubovvcifrah.ru', TG_BOT_TOKEN: '123456:TEST', TG_WEBHOOK_SECRET: 'sekret_1', TG_API_URL: tgBase });
  off = await startServer({ PUBLIC_URL: 'https://lyubovvcifrah.ru' });
});
after(async () => { await srv.close(); await off.close(); tgApi.close(); });

test('/calc отдаётся без перенаправления и разрешён во фрейме веб-версии Telegram', async () => {
  for (const p of ['/calc', '/calc/', '/calc.html']) {
    const r = await fetch(srv.base + p, { redirect: 'manual' });
    assert.equal(r.status, 200, p);
    assert.match(await r.text(), /Две даты рождения/);
    assert.equal(r.headers.get('x-frame-options'), null);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self' https:\/\/web\.telegram\.org/);
  }
  const home = await fetch(srv.base + '/');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('вебхук без настроенного бота — 404, с чужим секретом — 403', async () => {
  const upd = { message: { chat: { id: 5, type: 'private' }, text: '/start' } };
  const r1 = await fetch(off.base + '/api/tg/webhook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(upd) });
  assert.equal(r1.status, 404);
  const r2 = await fetch(srv.base + '/api/tg/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'wrong' }, body: JSON.stringify(upd) });
  assert.equal(r2.status, 403);
  assert.equal(calls.length, 0);
});

test('на /start бот присылает кнопку Mini App с калькулятором; в группах молчит', async () => {
  const send = upd => fetch(srv.base + '/api/tg/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'sekret_1' }, body: JSON.stringify(upd) });
  assert.equal((await send({ message: { chat: { id: -100, type: 'supergroup' }, text: '/start' } })).status, 200);
  assert.equal(calls.length, 0);
  assert.equal((await send({ message: { chat: { id: 42, type: 'private' }, text: '/start' } })).status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/bot123456:TEST/sendMessage');
  assert.equal(calls[0].body.chat_id, 42);
  const btn = calls[0].body.reply_markup.inline_keyboard[0][0];
  assert.equal(btn.text, '💞 Проверить совместимость');
  assert.equal(btn.web_app.url, 'https://lyubovvcifrah.ru/calc?utm_source=telegram&utm_medium=bot');
  assert.equal(calls[0].body.parse_mode, 'HTML');
  assert.match(calls[0].body.text, /<a href="https:\/\/lyubovvcifrah\.ru\/#razbor">lyubovvcifrah\.ru<\/a>/);
  const site = calls[0].body.reply_markup.inline_keyboard[1][0];
  assert.equal(site.url, 'https://lyubovvcifrah.ru/#razbor');
  assert.doesNotMatch(calls[0].body.text, /без регистрации|не обязательно|utm_/);
  assert.match(calls[0].body.text, /бесплатная регистрация/);
});
