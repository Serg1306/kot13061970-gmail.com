import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { runWeekly, weekDue, weeklyOffUrl } from '../weekly.mjs';
import { JPEG, startServer } from './helpers.mjs';

let srv;
before(async () => { srv = await startServer(); });
after(() => srv.close());

const WED = Date.UTC(2026, 11, 30, 14, 5);   // среда 30.12.2026, 17:05 МСК
const WEEK = 7 * 864e5;
const mails = to => srv.app.mailer.outbox.filter(m => m.to === to && m.kind === 'weekly');
const member = async (email, p, { photo = true, weekly = true } = {}) => {
  const u = await srv.user(email, p);
  if (photo) await u.post('/api/photos', { dataUrl: JPEG });
  if (weekly) assert.equal((await u.put('/api/settings', { weekly: true })).body.user.weekly, true);
  return u;
};
const seen = t => srv.app.db.run('UPDATE users SET last_seen = ?', t);

test('время подбора: только среда 17:00–22:00 по Москве', () => {
  assert.equal(weekDue(WED), '2026-12-30');
  assert.equal(weekDue(WED - 6 * 60e3), null);
  assert.equal(weekDue(WED + 5 * 3600e3), null);
  assert.equal(weekDue(WED + 864e5), null);
});

test('«Пара недели»: одна пара каждому, раз в неделю, без повторов и чужих анкет', async () => {
  const f = { birth: '1988-02-17', g: 'f', seek: 'm' }, m = { birth: '1992-03-24', g: 'm', seek: 'f' };
  const a = await member('w-a@example.ru', f);
  const b = await member('w-b@example.ru', m);
  // Не участвуют или не подходят: без фото, не включил, ищет мужчин, слишком большая разница в возрасте.
  const c = await member('w-c@example.ru', m, { photo: false });
  await member('w-d@example.ru', m, { weekly: false });
  await member('w-e@example.ru', { ...m, seek: 'm' });
  await member('w-f@example.ru', { ...m, birth: '1960-03-24' });
  assert.equal((await a.put('/api/settings', { weekly: 'yes' })).status, 400);

  seen(WED);
  assert.equal(await runWeekly(srv.app, WED - 864e5), 0);
  assert.equal(await runWeekly(srv.app, WED), 1);
  assert.equal(await runWeekly(srv.app, WED + 600e3), 0, 'второй раз в ту же среду не подбираем');
  const pair = srv.app.db.get('SELECT * FROM weekly_pairs');
  assert.deepEqual([pair.a_id, pair.b_id].sort(), [a.id, b.id].sort());
  assert.equal(pair.pct, 93);
  assert.equal(mails('w-a@example.ru').length, 1);
  assert.equal(mails('w-b@example.ru').length, 1);
  assert.equal(mails('w-c@example.ru').length, 0);
  assert.equal(mails('w-a@example.ru')[0].pct, 93);
  assert.deepEqual((await a.get('/api/me')).body.weeklyPair, { id: b.id, pct: 93 });
  assert.equal((await c.get('/api/me')).body.weeklyPair, null);

  // Через неделю ту же пару не повторяем.
  seen(WED + WEEK);
  assert.equal(await runWeekly(srv.app, WED + WEEK), 0);

  // После блокировки пара скрыта у обоих.
  await a.post('/api/block', { id: b.id, on: true });
  srv.app.db.run('INSERT OR IGNORE INTO blocks (from_id, to_id, t) VALUES (?, ?, ?)', a.id, b.id, WED);
  assert.equal((await b.get('/api/me')).body.weeklyPair, null);
});

test('не попадают в подбор: давно не заходившие, заблокированные, уже переписывавшиеся', async () => {
  const { db } = srv.app;
  db.run('UPDATE users SET weekly = 0');
  const a = await member('w-g@example.ru', { birth: '1988-02-17', g: 'f', seek: 'm' });
  const b = await member('w-h@example.ru', { birth: '1992-03-24', g: 'm', seek: 'f' });
  const at = n => WED + n * WEEK;
  seen(at(2) - 40 * 864e5);
  assert.equal(await runWeekly(srv.app, at(2)), 0);
  seen(at(6));
  db.run('INSERT INTO blocks (from_id, to_id, t) VALUES (?, ?, 1)', b.id, a.id);
  assert.equal(await runWeekly(srv.app, at(3)), 0);
  db.run('DELETE FROM blocks');
  db.run("INSERT INTO messages (from_id, to_id, t, kind, text) VALUES (?, ?, 1, 'text', 'привет')", a.id, b.id);
  assert.equal(await runWeekly(srv.app, at(4)), 0);
  db.run('DELETE FROM messages');
  assert.equal(await runWeekly(srv.app, at(5)), 1);
});

test('выход ссылкой из письма и удаление аккаунта', async () => {
  const u = await member('w-off@example.ru', { birth: '1990-01-01' });
  assert.equal((await fetch(`${srv.base}/api/weekly/off?u=${u.id}&k=${'x'.repeat(22)}`)).status, 400);
  const off = new URL(weeklyOffUrl(srv.app, u.id), 'http://x');
  assert.equal((await fetch(srv.base + off.pathname + off.search)).status, 200);
  assert.equal(srv.app.db.get('SELECT weekly FROM users WHERE id = ?', u.id).weekly, 0);
  const id = srv.app.db.get('SELECT a_id FROM weekly_pairs LIMIT 1').a_id;
  srv.app.db.run('DELETE FROM users WHERE id = ?', id);
  assert.equal(srv.app.db.get('SELECT COUNT(*) AS n FROM weekly_pairs WHERE a_id = ? OR b_id = ?', id, id).n, 0);
});

test('сначала анкеты с лицом; без лица — тоже участвуют', async () => {
  const { db } = srv.app;
  db.run('UPDATE users SET weekly = 0');
  const at = WED + 10 * WEEK;
  const a = await member('w-p1@example.ru', { birth: '1988-02-17', g: 'f', seek: 'm' });
  const cat = await member('w-p2@example.ru', { birth: '1992-03-24', g: 'm', seek: 'f' });      // 93%, но без лица
  const man = await member('w-p3@example.ru', { birth: '1990-07-05', g: 'm', seek: 'f' });
  db.run('UPDATE photos SET face = 0 WHERE user_id = ?', cat.id);
  seen(at);
  assert.equal(await runWeekly(srv.app, at), 1);
  const p = db.get('SELECT * FROM weekly_pairs WHERE t = ?', at);
  assert.deepEqual([p.a_id, p.b_id].sort(), [a.id, man.id].sort());
  const seenCat = (await a.get('/api/people')).body.people.find(x => x.id === cat.id);
  assert.equal(seenCat.media[0].noFace, true);
  seen(at + WEEK);
  assert.equal(await runWeekly(srv.app, at + WEEK), 1, 'осталась только анкета без лица — её тоже берём');
});
