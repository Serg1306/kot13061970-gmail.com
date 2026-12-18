// «Полный разбор вашей пары» из анкеты человека (17.12.2026): вторая дата берётся на сервере по id анкеты
// и покупателю не показывается — ни в API, ни на странице /razbor/, ни в выгрузке данных.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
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

test('разбор пары из анкеты: дата партнёра с сервера и скрыта', async () => {
  const a = await srv.user('buyer@p.test', { name: 'Анна', birth: '1990-05-01', g: 'f', seek: 'm' });
  const b = await srv.user('partner@p.test', { name: 'Борис', birth: '1987-11-23', g: 'm', seek: 'f' });
  // partner — только у разбора пары, и только видимая анкета
  assert.equal((await a.post('/api/pay', { product: 'birth_report', birth: '1990-05-01', partner: b.id })).body.error, 'invalid');
  assert.equal((await a.post('/api/pay', { product: 'pair_report', partner: 'nope' })).body.error, 'invalid');
  assert.equal((await a.post('/api/pay', { product: 'pair_report', partner: a.id })).body.error, 'invalid');

  const r = await a.post('/api/pay', { product: 'pair_report', partner: b.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = srv.app.db.get('SELECT * FROM orders WHERE inv_id = ?', r.body.invId);
  assert.equal(o.pair_a, '1990-05-01');
  assert.equal(o.pair_b, '1987-11-23');
  assert.equal(o.partner_id, b.id);
  await notify(notification(o.inv_id, 9900));

  const rep = await a.get('/api/report?inv=' + o.inv_id);
  assert.equal(rep.status, 200);
  assert.equal(rep.body.report.b, null);
  assert.equal(rep.body.report.partnerHidden, true);
  assert.equal(rep.body.report.sections.length, 15);
  assert.doesNotMatch(JSON.stringify(rep.body), /1987|23\.11/);

  const list = (await a.get('/api/reports')).body.reports;
  assert.equal(list[0].b, null);
  assert.equal(list[0].partnerName, 'Борис');

  const html = await (await fetch(srv.base + rep.body.page)).text();
  assert.match(html, /дата партнёра скрыта/);
  assert.doesNotMatch(html, /23\.11\.1987|1987-11-23/);

  const exp = await a.get('/api/account/export');
  assert.equal(exp.status, 200);
  assert.match(exp.text, /1990-05-01/);
  assert.doesNotMatch(exp.text, /1987-11-23/);

  // Подбором дат обычной покупкой нельзя узнать, совпала ли дата партнёра.
  const guess = await a.post('/api/pay', { product: 'pair_report', pair: { a: '1990-05-01', b: '1987-11-23' } });
  assert.notEqual(guess.body.error, 'already_bought');
  // Повторная покупка того же разбора из анкеты открывает купленный.
  assert.equal((await a.post('/api/pay', { product: 'pair_report', partner: b.id })).body.error, 'already_bought');

  // Партнёр удалил аккаунт — его дата из чужого заказа удаляется.
  assert.equal((await b.del('/api/account')).status, 200);
  const after = srv.app.db.get('SELECT pair_b, partner_id FROM orders WHERE inv_id = ?', o.inv_id);
  assert.equal(after.pair_b, null);
  assert.equal(after.partner_id, null);
});
