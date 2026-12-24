import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

test('счётчик города: только заполненные анкеты за неделю, без входа', async () => {
  await srv.user('ekb1@example.ru', { city: 'Екатеринбург' });
  await srv.user('ekb2@example.ru', { city: 'Екатеринбург' });
  await srv.user('msk1@example.ru', { city: 'Москва' });
  const r = await srv.client().get('/api/stats/city?c=' + encodeURIComponent('Екатеринбург'));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { city: 'Екатеринбург', week: 2 });
  assert.equal((await srv.client().get('/api/stats/city')).status, 400);
});
