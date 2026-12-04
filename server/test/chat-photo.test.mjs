import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { FAKE_IMG, JPEG, mutualLike, startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

test('фото в переписке: только после ответа, проверка типа, удаление вместе с аккаунтом', async () => {
  const a = await srv.user('cp-a@example.ru');
  const b = await srv.user('cp-b@example.ru');
  await mutualLike(a, b);
  // Первое фото человеку, который ещё не ответил, не уходит.
  assert.equal((await a.post('/api/messages/photo', { to: b.id, dataUrl: JPEG })).body.error, 'blocked_photo');
  await a.post('/api/messages', { to: b.id, text: 'Привет!' });
  await b.post('/api/messages', { to: a.id, text: 'Привет, как дела?' });

  assert.equal((await a.post('/api/messages/photo', { to: b.id, dataUrl: FAKE_IMG })).body.error, 'bad_image');
  assert.equal((await a.post('/api/messages/photo', { to: b.id, dataUrl: JPEG, text: 'x'.repeat(501) })).body.field, 'text');
  assert.equal((await a.post('/api/messages/photo', { to: b.id, dataUrl: JPEG, text: 'карта 4276 1234 5678 9012' })).body.error, 'blocked_card');
  const big = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(4 * 1024 * 1024)]).toString('base64');
  assert.equal((await a.post('/api/messages/photo', { to: b.id, dataUrl: big })).status, 413);

  const r = await a.post('/api/messages/photo', { to: b.id, dataUrl: JPEG, text: 'Вот я' });
  assert.equal(r.status, 200);
  const m = r.body.message;
  assert.equal(m.kind, 'image');
  assert.equal(m.text, 'Вот я');
  assert.match(m.src, /^\/uploads\/[a-f0-9]{32}\.jpg$/);
  assert.equal(m.st, 'sent');
  assert.equal(m.read, false);

  // Ответ на фото: в цитате 📷.
  const rep = await b.post('/api/messages', { to: a.id, text: 'Красиво', replyTo: m.id });
  assert.equal(rep.body.message.reply.text, '📷');

  const sinceBefore = Date.now() - 1;
  await new Promise(res => setTimeout(res, 5));
  // Получатель открыл приложение: у отправителя появилось «доставлено».
  const sync = await b.get(`/api/sync?since=${sinceBefore - 60000}`);
  assert.ok(sync.body.messages.some(x => x.id === m.id));
  const mine = await a.get(`/api/sync?since=${sinceBefore}`);
  assert.equal(mine.body.messages.find(x => x.id === m.id).st, 'delivered');

  // Получатель прочитал: «прочитано», и статус приходит отправителю повторно.
  const since2 = (await a.get('/api/sync?since=0')).body.now;
  await new Promise(res => setTimeout(res, 5));
  await b.post('/api/messages/read', { with: a.id });
  const after = await a.get(`/api/sync?since=${since2}`);
  const got = after.body.messages.find(x => x.id === m.id);
  assert.equal(got.st, 'read');
  assert.equal(got.read, true);
  // Старые сообщения без изменений снова не приходят.
  const again = await a.get(`/api/sync?since=${after.body.now}`);
  assert.equal(again.body.messages.length, 0);

  const chat = (await a.get('/api/state')).body.chats[b.id];
  assert.equal(chat.find(x => x.id === m.id).st, 'read');

  const file = path.join(srv.app.config.uploadsDir, m.src.replace('/uploads/', ''));
  assert.ok(fs.existsSync(file));
  assert.equal((await a.del('/api/account')).status, 200);
  assert.equal(fs.existsSync(file), false);
});
