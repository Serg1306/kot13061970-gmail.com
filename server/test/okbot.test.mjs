// Бот «ПАРА» в Одноклассниках: вебхук сайта принимает события ОК и бот отвечает через Bot API (с подставным ОК).
import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { okBotConfig } from '../okbot.mjs';
import { AD_MARK } from '../vkbot.mjs';
import { startServer } from './helpers.mjs';

const SECRET = 'okSecret0123456789abcdef';

test('настройки ОК-бота: без ключа или с коротким секретом бот выключен', () => {
  assert.equal(okBotConfig({}), null);
  assert.equal(okBotConfig({ OK_BOT_TOKEN: 't' }), null);
  assert.equal(okBotConfig({ OK_BOT_TOKEN: 't', OK_BOT_SECRET: 'short' }), null);
  assert.deepEqual(okBotConfig({ OK_BOT_TOKEN: ' t ', OK_BOT_SECRET: SECRET }), { token: 't', secret: SECRET, api: 'https://api.ok.ru' });
});

// Подставной ОК: запоминает отправленные сообщения.
async function fakeOk() {
  const sent = [], waiters = [];
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const c of req) body += c;
    if (req.method === 'POST' && url.pathname.startsWith('/graph/me/messages/')) {
      assert.equal(url.searchParams.get('access_token'), 'TOKEN');
      sent.push({ path: decodeURIComponent(url.pathname), ...JSON.parse(body) });
      waiters.splice(0).forEach(w => w());
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ success: true, message_id: 'mid:1' }));
    }
    res.statusCode = 404; res.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return {
    api: `http://127.0.0.1:${srv.address().port}`, sent,
    next: () => new Promise(r => waiters.push(r)),
    close: () => { srv.closeAllConnections(); return new Promise(r => srv.close(r)); },
  };
}

const event = text => ({ webhookType: 'MESSAGE_CREATED', sender: { user_id: 'user:555' }, recipient: { chat_id: 'chat:C1' }, message: { text, mid: 'mid:x' }, timestamp: Date.now() });

test('ОК: ПАРА → две даты → процент с маркировкой и меткой utm_source=ok', async () => {
  const ok = await fakeOk();
  const s = await startServer({ OK_BOT_TOKEN: 'TOKEN', OK_BOT_SECRET: SECRET, OK_API_URL: ok.api, PUBLIC_URL: 'https://lyubovvcifrah.ru' });
  const hook = (secret, body) => fetch(`${s.base}/api/ok/webhook/${secret}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    // чужой адрес без секрета — как будто вебхука нет
    assert.equal((await hook('wrong-secret-wrong-secret', event('пара'))).status, 404);
    let r = await hook(SECRET, event('ПАРА'));
    assert.equal(r.status, 200);
    await ok.next();
    assert.equal(ok.sent[0].path, '/graph/me/messages/chat:C1');
    assert.equal(ok.sent[0].recipient.chat_id, 'chat:C1');
    assert.match(ok.sent[0].message.text, /первого человека/);
    assert.equal(ok.sent[0].message.attachment.type, 'INLINE_KEYBOARD');
    await hook(SECRET, event('13.06.1970')); await ok.next();
    await hook(SECRET, event('24 марта 1992')); await ok.next();
    const res = ok.sent[2].message;
    assert.match(res.text, /Совместимость пары — \d+%/);
    assert.match(res.text, /utm_source=ok&utm_medium=bot/);
    assert.ok(res.text.endsWith(AD_MARK), 'строка маркировки — последняя');
    assert.equal(res.attachment.payload.keyboard.buttons[0][0].type, 'LINK');
    // собственный ответ бота, вернувшийся от ОК, не вызывает нового ответа (иначе петля из-за слова «ПАРА»)
    await hook(SECRET, event(res.text));
    await hook(SECRET, { webhookType: 'CHAT_SYSTEM' });
    // приветствие группы со словом «ПАРА» бот тоже пропускает
    await hook(SECRET, event('Здравствуйте, Анна! 💞\nХотите узнать совместимость пары? Напишите слово ПАРА — бот спросит две даты рождения.'));
    await new Promise(r => setTimeout(r, 150));
    assert.equal(ok.sent.length, 3);
  } finally {
    await s.close();
    await ok.close();
  }
});

test('ОК-бот не настроен — адреса вебхука нет', async () => {
  const s = await startServer({});
  try {
    const r = await fetch(`${s.base}/api/ok/webhook/${SECRET}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 404);
  } finally { await s.close(); }
});
