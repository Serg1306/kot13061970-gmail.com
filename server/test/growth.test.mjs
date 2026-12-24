import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

test('пара дат: короткая ссылка без дат в адресе', async () => {
  const c = srv.client();
  const r = await c.post('/api/pair', { d1: '1990-06-13', d2: '1988-10-27' });
  assert.equal(r.status, 200);
  assert.match(r.body.id, /^[A-Za-z0-9_-]{10}$/);
  const g = await srv.client().get(`/api/pair/${r.body.id}`);
  assert.deepEqual(g.body, { d1: '1990-06-13', d2: '1988-10-27', ref: null });
  assert.equal((await c.post('/api/pair', { d1: '1990-13-45', d2: '1988-10-27' })).status, 400);
  assert.equal((await c.post('/api/pair', { d1: '2999-01-01', d2: '1988-10-27' })).status, 400);
  assert.equal((await c.get('/api/pair/nope')).status, 404);
  assert.equal((await c.get('/api/pair/AAAAAAAAAA')).status, 404);
});

test('ссылку пары от пользователя получает его ref', async () => {
  const u = await srv.user('pair-owner@example.ru');
  const r = await u.post('/api/pair', { d1: '1990-05-01', d2: '1991-02-03' });
  assert.equal(r.body.ref, u.id);
  assert.equal((await srv.client().get(`/api/pair/${r.body.id}`)).body.ref, u.id);
});

test('приглашение: ref_by, счётчик и 30 дней VIP за трёх друзей', async () => {
  const host = await srv.user('host@example.ru');
  const before = srv.app.db.get('SELECT vip_until FROM users WHERE id = ?', host.id).vip_until;
  for (let i = 1; i <= 3; i++) {
    const c = srv.client();
    const email = `friend${i}@example.ru`;
    const s = await c.post('/api/auth/start', { email });
    await c.post('/api/auth/verify', { email, code: s.body.devCode, src: { s: 'invite', r: host.id } });
    assert.equal(srv.app.db.get('SELECT ref_by FROM users WHERE email = ?', email).ref_by, host.id);
    const p = await c.put('/api/profile', { name: 'Друг', birth: '1992-03-04', g: 'm', seek: 'f', city: 'Москва', about: '', consent: true, consentPublic: true });
    assert.equal(p.status, 200);
  }
  const me = await host.get('/api/me');
  assert.equal(me.body.invited, 3);
  assert.equal(me.body.inviteStep, 3);
  const after = srv.app.db.get('SELECT vip_until FROM users WHERE id = ?', host.id).vip_until;
  assert.ok(after > Math.max(before, Date.now()) + 29 * 24 * 3600e3);
});

test('чужой или выдуманный ref не записывается', async () => {
  const c = srv.client();
  const s = await c.post('/api/auth/start', { email: 'noref@example.ru' });
  await c.post('/api/auth/verify', { email: 'noref@example.ru', code: s.body.devCode, src: { r: 'ffffffffffffffff' } });
  assert.equal(srv.app.db.get('SELECT ref_by FROM users WHERE email = ?', 'noref@example.ru').ref_by, null);
});

test('счётчик города: только заполненные анкеты за неделю', async () => {
  await srv.user('ekb1@example.ru', { city: 'Екатеринбург' });
  await srv.user('ekb2@example.ru', { city: 'Екатеринбург' });
  const r = await srv.client().get('/api/stats/city?c=' + encodeURIComponent('Екатеринбург'));
  assert.equal(r.status, 200);
  assert.equal(r.body.week, 2);
  assert.equal((await srv.client().get('/api/stats/city')).status, 400);
});
