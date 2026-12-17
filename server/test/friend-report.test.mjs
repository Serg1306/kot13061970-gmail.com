import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { friendReport } from '../friendReport.mjs';
import { reportPage } from '../reportPage.mjs';
import { startServer } from './helpers.mjs';
import { notification, startTkassaMock } from './tkassa-mock.mjs';

let srv, tk;
before(async () => {
  tk = await startTkassaMock();
  srv = await startServer(tk.env);
});
after(async () => { await srv.close(); await tk.close(); });

const notify = body => fetch(srv.base + '/api/tkassa-notify', {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
});
const PAIR = { a: '1988-02-17', b: '1992-03-24' };
const NOW = Date.parse('2026-12-17T12:00:00Z');
const BASIC = ['main', 'systems', 'easy', 'spark', 'you', 'friend', 'talk', 'time', 'pyth', 'dates', 'tips'];

test('разбор друзей: разделы, проценты дружбы и работы, без пустых мест', () => {
  const r = friendReport(PAIR.a, PAIR.b, { now: NOW });
  assert.deepEqual(r.sections.map(s => s.key), BASIC);
  assert.equal(r.work, undefined);
  assert.ok(r.friend >= 0 && r.friend <= 100);
  const f = friendReport(PAIR.a, PAIR.b, { full: true, now: NOW });
  assert.deepEqual(f.sections.map(s => s.key), [...BASIC, 'work', 'roles', 'money', 'workmatrix', 'business', 'workyear', 'workmonths', 'workdates']);
  assert.ok(f.work >= 0 && f.work <= 100);
  // Все числа судьбы и стихии: тексты на месте, без «undefined», и разбор не про любовь.
  for (let y = 1960; y < 2006; y += 3) for (const md of ['01-05', '04-11', '07-22', '10-29', '12-31']) {
    const x = friendReport(`${y}-${md}`, PAIR.b, { full: true, now: NOW });
    const s = JSON.stringify(x);
    assert.doesNotMatch(s, /undefined|NaN|null/, `${y}-${md}`);
    assert.doesNotMatch(s, /партн[её]р(?!ств|ов)/i, `${y}-${md}`);
    for (const sec of x.sections) assert.ok(JSON.stringify(sec).length > 80, sec.key);
  }
  assert.ok(JSON.stringify(f).length > JSON.stringify(r).length + 4000);
});

test('покупка разборов друзей без входа: две даты, цена, страница и письмо', async () => {
  const g = srv.client();
  assert.equal((await g.post('/api/pay/guest', { product: 'friend_report', pair: { a: PAIR.a }, email: 'f@example.ru' })).body.error, 'invalid');
  const r = await g.post('/api/pay/guest', { product: 'friend_full_report', pair: PAIR, email: 'f@example.ru' });
  assert.equal(r.status, 200);
  assert.equal(tk.hits.at(-1).body.Amount, 19900);
  const o = srv.app.db.get('SELECT * FROM orders WHERE inv_id = ?', r.body.invId);
  assert.equal(o.pair_b, PAIR.b);
  const url = `/api/report/guest?inv=${o.inv_id}&key=${o.guest_key}`;
  assert.equal((await g.get(url)).status, 402);
  await notify(notification(o.inv_id, 19900));
  const rep = await g.get(url);
  assert.equal(rep.status, 200);
  assert.equal(rep.body.kind, 'friend_full');
  assert.ok(rep.body.report.work >= 0);
  const page = await fetch(srv.base + rep.body.page);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Полный разбор друзей: дружба и работа/);
  assert.match(html, /в работе/);
  assert.match(reportPage({ ...o, product: 'friend_report' }), /Разбор совместимости друзей/);
});

test('разбор друзей после входа: 99 ₽ и в списке купленных', async () => {
  const a = await srv.user('friends@example.ru');
  const r = await a.post('/api/pay', { product: 'friend_report', pair: PAIR });
  assert.equal(r.status, 200);
  assert.equal(tk.hits.at(-1).body.Amount, 9900);
  await notify(notification(r.body.invId, 9900));
  const list = (await a.get('/api/reports')).body.reports;
  assert.equal(list[0].kind, 'friend');
  assert.equal((await a.get('/api/report?inv=' + r.body.invId)).body.report.sections.length, BASIC.length);
});
